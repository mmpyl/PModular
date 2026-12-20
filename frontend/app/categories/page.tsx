'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { OwnerHeader, OwnerShell } from '@/components/OwnerShell';
import { RequireRole } from '@/components/RequireRole';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { confirmDialog } from '@/components/composite/ConfirmDialog';
import { useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory, type Category } from '@/features/catalog/hooks';
import { categorySchema, type CategoryFormData } from '@/features/catalog/schemas';
import { XCircle } from 'lucide-react';
import { toast } from 'sonner';

// Crear/editar: OWNER/ADMIN/INVENTARIO. Eliminar: solo OWNER/ADMIN (backend).
const WRITE_ROLES = ['OWNER', 'ADMIN', 'INVENTARIO'];
const DELETE_ROLES = ['OWNER', 'ADMIN'];

export default function CategoriesPage() {
  const { organizationId, orgRole } = useAuth();
  const catalogOrganizationId = organizationId ?? undefined;
  const categoriesQuery = useCategories(catalogOrganizationId);
  const createMutation = useCreateCategory(catalogOrganizationId);
  const updateMutation = useUpdateCategory(catalogOrganizationId);
  const deleteMutation = useDeleteCategory(catalogOrganizationId);
  const categories = categoriesQuery.data ?? [];
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [formDialogOpen, setFormDialogOpen] = useState(false);

  const form = useForm<CategoryFormData & { id?: string }>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: '', parentId: null },
  });

  const editingId = form.watch('id') as string | undefined;

  const canWrite = orgRole !== null && WRITE_ROLES.includes(orgRole);
  const canDelete = orgRole !== null && DELETE_ROLES.includes(orgRole);

  function resetForm() {
    form.reset({ name: '', parentId: null });
    setFormDialogOpen(false);
  }

  function startCreate() {
    setError('');
    form.reset({ name: '', parentId: null });
    setFormDialogOpen(true);
  }

  function startEdit(category: Category) {
    form.reset({ id: category.id, name: category.name, parentId: category.parentId ?? null });
    setError('');
    setFormDialogOpen(true);
  }

  async function onSubmit(data: CategoryFormData & { id?: string }) {
    if (!organizationId) return;
    const { id: _id, ...submitData } = data;
    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, data: submitData });
        toast.success('Categoría actualizada correctamente');
      } else {
        await createMutation.mutateAsync(submitData);
        toast.success('Categoría creada correctamente');
      }
      setError('');
      resetForm();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo guardar la categoría');
    }
  }

  async function deleteCategory(categoryV: Category) {
    if (!organizationId) return;
    const confirmed = await confirmDialog({
      title: `¿Eliminar la categoría "${categoryV.name}"?`,
      description: 'Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(categoryV.id);
      setError('');
      toast.success('Categoría eliminada correctamente');
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo eliminar la categoría');
    }
  }

  const roots = categories.filter((c) => !c.parentId);
  const childrenOf = (id: string) => categories.filter((c) => c.parentId === id);
  const filteredCategories = categories.filter((category) =>
    category.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()) ||
    category.parent?.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  );
  const displayError = error || (categoriesQuery.error instanceof Error ? categoriesQuery.error.message : '');

  return (
    <OwnerShell active="categories">
      <OwnerHeader eyebrow="Catálogo" title="Categorías" />
      {displayError && (
        <Alert variant="destructive" className="mb-4" role="alert">
          <XCircle className="h-4 w-4" />
          <AlertDescription>{displayError}</AlertDescription>
        </Alert>
      )}

      <div className="catalog-layout">
      <RequireRole roles={WRITE_ROLES}>
        <Dialog open={formDialogOpen} onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) form.reset({ name: '', parentId: null });
        }}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Editar categoría' : 'Nueva categoría'}</DialogTitle>
              <DialogDescription>Completa los datos para organizar el catálogo.</DialogDescription>
            </DialogHeader>
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Form {...form}>
            <form className="compact-form" onSubmit={form.handleSubmit(onSubmit)}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="parentId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoría padre</FormLabel>
                    <Select onValueChange={(value) => field.onChange(value || null)} value={field.value ?? ''}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="Sin padre (nivel superior)" /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="">Sin padre (nivel superior)</SelectItem>
                        {categories.filter((category) => category.id !== editingId).map((category) => (
                          <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                  {createMutation.isPending || updateMutation.isPending
                    ? 'Guardando...'
                    : editingId ? 'Guardar cambios' : 'Agregar categoría'}
                </Button>
              </div>
            </form>
          </Form>
          </DialogContent>
        </Dialog>
      </RequireRole>

      <section className="panel">
        <div className="panel-heading">
          <div><span className="eyebrow">Estructura</span><h2>Categorías activas</h2></div>
          <div className="flex items-center gap-2">
            <span className="role-badge">{categories.length} categorías</span>
            {canWrite && <Button type="button" onClick={startCreate}>Nueva categoría</Button>}
          </div>
        </div>
        <div className="catalog-search-row">
          <input aria-label="Buscar categorías" placeholder="Buscar categoría..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        {search ? filteredCategories.map((category) => (
          <div className="list-row" key={category.id}>
            <span><strong>{category.name}</strong><small>{category.parent ? `Subcategoría de ${category.parent.name}` : 'Nivel superior'} · {category._count?.products ?? 0} productos</small></span>
            <RequireRole roles={WRITE_ROLES}><button type="button" className="quiet-link" onClick={() => startEdit(category)}>Editar</button></RequireRole>
            <RequireRole roles={DELETE_ROLES}>
              <button type="button" className="danger" disabled={deleteMutation.isPending} onClick={() => void deleteCategory(category)}>
                {deleteMutation.isPending ? 'Eliminando...' : 'Eliminar'}
              </button>
            </RequireRole>
          </div>
        )) : roots.map((category) => (
          <div key={category.id}>
            <div className="list-row">
              <span><strong>{category.name}</strong><small>{category._count?.products ?? 0} productos</small></span>
              <RequireRole roles={WRITE_ROLES}>
                <div className="row-actions">
                  <button type="button" className="quiet-link" onClick={() => startEdit(category)}>Editar</button>
                </div>
              </RequireRole>
              <RequireRole roles={DELETE_ROLES}>
                <div className="row-actions">
                  <button type="button" className="danger" disabled={deleteMutation.isPending} onClick={() => void deleteCategory(category)}>
                    {deleteMutation.isPending ? 'Eliminando...' : 'Eliminar'}
                  </button>
                </div>
              </RequireRole>
            </div>
            <Badge variant="secondary">{categories.length} categorías</Badge>
          </div>
        ))}
        {search && !filteredCategories.length && <p className="muted">No hay categorías que coincidan con la búsqueda.</p>}
        {!search && !roots.length && !error && <p className="muted">No hay categorías para mostrar.</p>}
      </section>
      </div>
    </OwnerShell>
  );
}