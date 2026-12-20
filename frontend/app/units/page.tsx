'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { OwnerHeader, OwnerShell } from '@/components/OwnerShell';
import { RequireRole } from '@/components/RequireRole';
import { useAuth } from '@/contexts/AuthContext';
import { confirmDialog } from '@/components/composite/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useUnits, useCreateUnit, useUpdateUnit, useDeleteUnit, type Unit } from '@/features/catalog/hooks';
import { unitSchema, type UnitFormData } from '@/features/catalog/schemas';
import { CheckCircle2, XCircle } from 'lucide-react';

// Crear/editar: OWNER/ADMIN/INVENTARIO. Eliminar: solo OWNER/ADMIN (backend).
const WRITE_ROLES = ['OWNER', 'ADMIN', 'INVENTARIO'];
const DELETE_ROLES = ['OWNER', 'ADMIN'];

export default function UnitsPage() {
  const { organizationId, orgRole } = useAuth();
  const catalogOrganizationId = organizationId ?? undefined;
  const unitsQuery = useUnits(catalogOrganizationId);
  const createMutation = useCreateUnit(catalogOrganizationId);
  const updateMutation = useUpdateUnit(catalogOrganizationId);
  const deleteMutation = useDeleteUnit(catalogOrganizationId);
  const units = unitsQuery.data ?? [];
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [formDialogOpen, setFormDialogOpen] = useState(false);

  const form = useForm<UnitFormData & { id?: string }>({
    resolver: zodResolver(unitSchema) as any,
    defaultValues: { name: '', symbol: '', isFractionable: false },
  });

  const editingId = form.watch('id') as string | undefined;

  const canWrite = orgRole !== null && WRITE_ROLES.includes(orgRole);
  const canDelete = orgRole !== null && DELETE_ROLES.includes(orgRole);

  function resetForm() {
    form.reset({ name: '', symbol: '', isFractionable: false });
    setFormDialogOpen(false);
  }

  function startCreate() {
    setError('');
    setMessage('');
    form.reset({ name: '', symbol: '', isFractionable: false });
    setFormDialogOpen(true);
  }

  function startEdit(unit: Unit) {
    form.reset({ id: unit.id, name: unit.name, symbol: unit.symbol ?? '', isFractionable: unit.isFractionable });
    setError('');
    setMessage('');
    setFormDialogOpen(true);
  }

  async function onSubmit(data: UnitFormData & { id?: string }) {
    if (!organizationId) return;
    const { id: _id, ...submitData } = data;
    setError('');
    setMessage('');
    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, data: submitData });
        setMessage('Unidad actualizada correctamente');
      } else {
        await createMutation.mutateAsync(submitData);
        setMessage('Unidad creada correctamente');
      }
      setError('');
      resetForm();
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo guardar la unidad');
    }
  }

  async function remove(unit: Unit) {
    if (!organizationId) return;
    const confirmed = await confirmDialog({
      title: `¿Eliminar la unidad "${unit.name}"?`,
      description: 'Esta acción no se puede deshacer.',
      confirmLabel: 'Eliminar',
      destructive: true,
    });
    if (!confirmed) return;
    setError('');
    setMessage('');
    try {
      await deleteMutation.mutateAsync(unit.id);
      setMessage('Unidad eliminada correctamente.');
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'No se pudo eliminar la unidad.');
    }
  }
  const filteredUnits = units.filter((unit) => `${unit.name} ${unit.symbol ?? ''}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()));

  return (
    <OwnerShell active="units">
      <OwnerHeader eyebrow="Catálogo" title="Unidades de medida" />
      
      {/* Mensajes de error */}
      {error && (
        <Alert variant="destructive" className="mb-4" role="alert">
          <XCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      
      {/* Mensajes de éxito */}
      {message && (
        <Alert variant="default" className="mb-4 bg-green-50 border-green-200 text-green-800">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}

      <div className="catalog-layout">
      <RequireRole roles={WRITE_ROLES}>
        <Dialog open={formDialogOpen} onOpenChange={(open) => {
          setFormDialogOpen(open);
          if (!open) form.reset({ name: '', symbol: '', isFractionable: false });
        }}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingId ? 'Editar unidad' : 'Nueva unidad'}</DialogTitle>
              <DialogDescription>Define el nombre, símbolo y si se puede vender fraccionada.</DialogDescription>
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
                  name="symbol"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Símbolo</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="isFractionable"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center gap-2">
                        <FormControl>
                          <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                        </FormControl>
                        <FormLabel className="!mt-0 cursor-pointer">¿Vendible fraccionado?</FormLabel>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={resetForm}>Cancelar</Button>
                  <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                    {createMutation.isPending || updateMutation.isPending ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Agregar unidad'}
                  </Button>
                </div>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </RequireRole>

      <section className="panel">
        <div className="panel-heading">
          <div><span className="eyebrow">Catálogo</span><h2>Unidades disponibles</h2></div>
          <div className="flex items-center gap-2">
            <span className="role-badge">{units.length} unidades</span>
            {canWrite && <Button type="button" onClick={startCreate}>Nueva unidad</Button>}
          </div>
        </div>
        <div className="catalog-search-row"><input aria-label="Buscar unidades" placeholder="Buscar unidad o símbolo..." value={search} onChange={(event) => setSearch(event.target.value)} /></div>
        {filteredUnits.map((unit) => (
          <div className="list-row" key={unit.id}>
            <span>
              <strong>{unit.name}</strong>
              <small>{unit.symbol || 'Sin símbolo'}{unit.isFractionable ? ' · Fraccionable' : ''}</small>
            </span>
            <RequireRole roles={WRITE_ROLES}>
              <div className="row-actions">
                <button type="button" className="quiet-link" onClick={() => startEdit(unit)}>Editar</button>
              </div>
            </RequireRole>
            <RequireRole roles={DELETE_ROLES}>
              <div className="row-actions">
                <button type="button" className="danger" disabled={deleteMutation.isPending} onClick={() => void remove(unit)}>
                  {deleteMutation.isPending ? 'Eliminando...' : 'Eliminar'}
                </button>
              </div>
            </RequireRole>
          </div>
        ))}
        {!filteredUnits.length && <p className="muted">{units.length ? 'No hay unidades que coincidan con la búsqueda.' : 'No hay unidades registradas.'}</p>}
      </section>
      </div>
    </OwnerShell>
  );
}
