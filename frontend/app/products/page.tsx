'use client';

import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { OwnerHeader, OwnerShell } from '@/components/OwnerShell';
import { RequireRole } from '@/components/RequireRole';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { confirmDialog } from '@/components/composite/ConfirmDialog';
import { productSchema, type ProductFormData } from '@/features/catalog/schemas';
import { toast } from 'sonner';

type Product = {
  id: string;
  name: string;
  sku?: string | null;
  price: number | string;
  cost?: number | string | null;
  lowStockThreshold?: number | string | null;
  isActive: boolean;
  attributes?: Record<string, unknown>;
  category?: { id: string; name: string } | null;
  unit?: { id: string; name: string; symbol?: string | null } | null;
};

type Category = { id: string; name: string };
type Unit = { id: string; name: string; symbol?: string | null; isFractionable: boolean };
type OrganizationSettings = { settings?: { currency?: string | null } };

type SchemaField = { type?: string; default?: unknown; options?: unknown[]; label?: string };

// Crear/editar catálogo: OWNER/ADMIN/INVENTARIO (espejo del OrgRolesGuard del backend)
const WRITE_ROLES = ['OWNER', 'ADMIN', 'INVENTARIO'];
// Eliminar productos: OWNER/ADMIN según el backend
const DELETE_ROLES = ['OWNER', 'ADMIN'];

export default function ProductsPage() {
  const { organizationId, orgRole, memberships } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [currency, setCurrency] = useState('PEN');
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formDialogOpen, setFormDialogOpen] = useState(false);

  // productSchema del BusinessType de la membresía activa
  const activeMembership = memberships.find((m) => m.organizationId === organizationId) ?? null;
  const productSchemaDef = activeMembership?.organization?.businessType?.productSchema ?? {} as Record<string, SchemaField>;
  const schemaFields = Object.entries(productSchemaDef);

  const form = useForm<ProductFormData & { id?: string }>({
    resolver: zodResolver(productSchema) as any,
    defaultValues: {
      name: '',
      sku: '',
      price: 0,
      cost: undefined,
      categoryId: null,
      unitId: null,
      attributes: {},
      lowStockThreshold: 10,
    },
  });

  const editingId = form.watch('id') as string | undefined;

  const canWrite = orgRole !== null && WRITE_ROLES.includes(orgRole);
  const canDelete = orgRole !== null && DELETE_ROLES.includes(orgRole);

  const loadProducts = useCallback(async () => {
    if (!organizationId) return;
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (filterCategory) params.set('categoryId', filterCategory);
      const qs = params.toString();
      setProducts(await apiFetch<Product[]>(`/products${qs ? `?${qs}` : ''}`, { organizationId }));
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudieron cargar los productos');
    }
  }, [organizationId, search, filterCategory]);

  const loadReferences = useCallback(async () => {
    if (!organizationId) return;
    try {
      const [catRows, unitRows, organization] = await Promise.all([
        apiFetch<Category[]>('/categories', { organizationId }),
        apiFetch<Unit[]>('/units-of-measure', { organizationId }),
        apiFetch<OrganizationSettings>(`/organizations/${organizationId}`, { organizationId }),
      ]);
      setCategories(catRows);
      setUnits(unitRows);
      setCurrency(organization.settings?.currency || 'PEN');
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudieron cargar categorías y unidades');
    }
  }, [organizationId]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);
  useEffect(() => { void loadReferences(); }, [loadReferences]);

  function resetForm() {
    form.reset({
      id: undefined,
      name: '',
      sku: '',
      price: 0,
      cost: undefined,
      categoryId: null,
      unitId: null,
      attributes: {},
      lowStockThreshold: 10,
    });
    setFormDialogOpen(false);
  }

  function startCreate() {
    setError('');
    form.reset({
      name: '',
      sku: '',
      price: 0,
      cost: undefined,
      categoryId: null,
      unitId: null,
      attributes: {},
      lowStockThreshold: 10,
    });
    setFormDialogOpen(true);
  }

  function startEdit(product: Product) {
    form.reset({
      id: product.id,
      name: product.name,
      sku: product.sku ?? '',
      price: Number(product.price) || 0,
      cost: product.cost != null ? Number(product.cost) : undefined,
      categoryId: product.category?.id ?? null,
      unitId: product.unit?.id ?? null,
      attributes: (product.attributes ?? {}) as Record<string, unknown>,
      lowStockThreshold: product.lowStockThreshold != null ? Number(product.lowStockThreshold) : 10,
    });
    setError('');
    setFormDialogOpen(true);
  }

  async function onSubmit(data: ProductFormData & { id?: string }) {
    if (!organizationId) return;
    const { id: _id, ...submitData } = data;
    const payload = {
      ...submitData,
      sku: submitData.sku || undefined,
      cost: submitData.cost,
      attributes: submitData.attributes ?? {},
    };
    try {
      let successMessage: string;
      if (editingId) {
        await apiFetch(`/products/${editingId}`, { method: 'PATCH', organizationId, body: JSON.stringify(payload) });
        successMessage = 'Producto actualizado correctamente';
      } else {
        await apiFetch('/products', { method: 'POST', organizationId, body: JSON.stringify(payload) });
        successMessage = 'Producto creado correctamente';
      }
      setError('');
      resetForm();
      toast.success(successMessage);
      await loadProducts();
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo guardar el producto');
    }
  }

  async function deleteProduct(product: Product) {
    if (!organizationId) return;
    const confirmed = await confirmDialog({
      title: `¿Eliminar el producto "${product.name}"?`,
      description: 'Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setDeletingId(product.id);
    try {
      await apiFetch(`/products/${product.id}`, { method: 'DELETE', organizationId });
      setError('');
      toast.success('Producto eliminado correctamente');
      await loadProducts();
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo eliminar el producto');
    } finally {
      setDeletingId(null);
    }
  }

  const filteredProducts = products.filter((p) => {
    const matchesSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || (p.sku ?? '').toLowerCase().includes(search.toLowerCase());
    const matchesCategory = !filterCategory || p.category?.id === filterCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <OwnerShell active="products">
      <OwnerHeader eyebrow="Catálogo" title="Productos" />
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <RequireRole roles={WRITE_ROLES}>
        <Dialog open={formDialogOpen} onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) {
            form.reset({
              name: '',
              sku: '',
              price: 0,
              cost: undefined,
              categoryId: null,
              unitId: null,
              attributes: {},
              lowStockThreshold: 10,
            });
          }
        }}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Editar producto' : 'Nuevo producto'}</DialogTitle>
              <DialogDescription>Completa la información del producto y sus atributos.</DialogDescription>
            </DialogHeader>
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Form {...form}>
              <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="sku"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>SKU</FormLabel>
                    <FormControl>
                      <Input {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Precio</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="0.01" {...field} onChange={(e) => field.onChange(parseFloat(e.target.value) || 0)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="cost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Costo</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="0.01" {...field} value={field.value ?? ''} onChange={(e) => field.onChange(e.target.value ? parseFloat(e.target.value) : undefined)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoría</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin categoría" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="">Sin categoría</SelectItem>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="unitId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unidad</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? ''}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin unidad" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="">Sin unidad</SelectItem>
                        {units.map((unit) => (
                          <SelectItem key={unit.id} value={unit.id}>
                            {unit.name}{unit.symbol ? ` (${unit.symbol})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="lowStockThreshold"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Umbral de stock bajo</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" step="1" {...field} onChange={(e) => field.onChange(e.target.value ? parseInt(e.target.value, 10) : 0)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {schemaFields.map(([key, definition]) => {
                  const def = definition as SchemaField;
                  return (
                <FormField
                  key={key}
                  control={form.control}
                  name={`attributes.${key}` as any}
                  render={({ field }) => {
                    const type = def.type ?? 'string';
                    const label = def.label ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
                    if (type === 'boolean') {
                      return (
                        <FormItem>
                          <div className="flex items-center gap-2">
                            <FormControl>
                              <Checkbox checked={Boolean(field.value)} onCheckedChange={field.onChange} />
                            </FormControl>
                            <FormLabel className="!mt-0 cursor-pointer">{label}</FormLabel>
                          </div>
                          <FormMessage />
                        </FormItem>
                      );
                    }
                    if (type === 'number') {
                      return (
                        <FormItem>
                          <FormLabel>{label}</FormLabel>
                          <FormControl>
                            <Input type="number" step="any" {...field} value={field.value == null ? '' : String(field.value)} onChange={(e) => field.onChange(e.target.value)} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      );
                    }
                    if (type === 'date') {
                      return (
                        <FormItem>
                          <FormLabel>{label}</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} value={typeof field.value === 'string' ? field.value : ''} onChange={(e) => field.onChange(e.target.value)} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      );
                    }
                    return (
                      <FormItem>
                        <FormLabel>{label}</FormLabel>
                        <FormControl>
                          <Input type="text" {...field} value={field.value ? String(field.value) : String(def.default ?? '')} onChange={(e) => field.onChange(e.target.value)} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />
              );})}
              {editingId && (
                <Button type="button" variant="ghost" onClick={resetForm}>
                  Cancelar edición
                </Button>
              )}
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting
                  ? 'Guardando...'
                  : editingId ? 'Guardar cambios' : 'Agregar producto'}
              </Button>
            </form>
          </Form>
          </DialogContent>
        </Dialog>
      </RequireRole>

      <section className="panel">
        <div className="panel-heading">
          <div><span className="eyebrow">Catálogo</span><h2>Catálogo actual</h2></div>
          <div className="flex items-center gap-2">
            <span className="role-badge">{products.length} productos</span>
            {canWrite && <Button type="button" onClick={startCreate}>Nuevo producto</Button>}
          </div>
        </div>
        <div className="field-actions">
          <input aria-label="Buscar productos" placeholder="Buscar por nombre o SKU..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label="Filtrar por categoría" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
            <option value="">Todas las categorías</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </div>
        {products.length ? <div className="platform-table-wrap">
          <table className="platform-table products-table">
            <thead><tr><th>Producto</th><th>SKU</th><th>Categoría</th><th>Unidad</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>{products.map((product) => <tr key={product.id}>
              <td><strong>{product.name}</strong></td>
              <td>{product.sku || '-'}</td>
              <td>{product.category?.name || '-'}</td>
              <td>{product.unit?.name || '-'}</td>
              <td><strong>{formatMoney(product.price, currency)}</strong></td>
              <td><span className="role-badge">{product.isActive ? 'Activo' : 'Inactivo'}</span></td>
              <td><div className="platform-actions">
                <RequireRole roles={WRITE_ROLES}>
                  <button type="button" className="quiet-link" onClick={() => startEdit(product)}>Editar</button>
                </RequireRole>
                {canDelete && (
                  <button
                    type="button"
                    className="danger"
                    disabled={deletingId === product.id}
                    onClick={() => void deleteProduct(product)}
                  >
                    {deletingId === product.id ? 'Eliminando...' : 'Eliminar'}
                  </button>
                )}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="muted">No hay productos para mostrar.</p>}
      </section>
    </OwnerShell>
  );
}
