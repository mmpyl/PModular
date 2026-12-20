'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { OwnerHeader, OwnerShell } from '@/components/OwnerShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiFetch } from '@/lib/api';
import { confirmDialog } from '@/components/composite/ConfirmDialog';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type OrgRole = 'OWNER' | 'ADMIN' | 'VENDEDOR' | 'INVENTARIO' | 'CAJA';
type Member = { id: string; organizationId: string; role: OrgRole; user: { id: string; name: string | null; email: string } };
const ROLES: OrgRole[] = ['OWNER', 'ADMIN', 'VENDEDOR', 'INVENTARIO', 'CAJA'];
const ROLE_LABELS: Record<OrgRole, string> = { OWNER: 'Propietario', ADMIN: 'Administrador', VENDEDOR: 'Vendedor', INVENTARIO: 'Inventario', CAJA: 'Caja' };

export default function TeamPage() {
  const { organizationId, orgRole } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [search, setSearch] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<OrgRole>('VENDEDOR');
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [roleMember, setRoleMember] = useState<Member | null>(null);
  const [roleDraft, setRoleDraft] = useState<OrgRole>('VENDEDOR');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!organizationId) return;
    try {
      const result = await apiFetch<Member[] | Member>(`/memberships/organization/${organizationId}`, { organizationId });
      setMembers(Array.isArray(result) ? result : [result]);
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo cargar el equipo');
    }
  }, [organizationId]);

  useEffect(() => { void load(); }, [load]);

  const visibleMembers = useMemo(() => members.filter((member) =>
    `${member.user.name ?? ''} ${member.user.email} ${ROLE_LABELS[member.role]}`.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
  ), [members, search]);
  const ownerCount = members.filter((member) => member.role === 'OWNER').length;

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch('/memberships/team', {
        method: 'POST', organizationId,
        body: JSON.stringify({ email, name: name || undefined, password: password || undefined, role }),
      });
      setEmail(''); setName(''); setPassword(''); setRole('VENDEDOR');
      setAddDialogOpen(false);
      setNotice('Miembro agregado al negocio.');
      await load();
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo agregar al miembro');
    } finally { setBusy(false); }
  }

  async function changeRole(member: Member, nextRole: OrgRole): Promise<boolean> {
    if (!organizationId || member.role === nextRole) return true;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiFetch(`/memberships/${member.user.id}/${organizationId}/role`, {
        method: 'PATCH', organizationId, body: JSON.stringify({ role: nextRole }),
      });
      setNotice(`Rol de ${member.user.name || member.user.email} actualizado.`);
      await load();
      return true;
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo cambiar el rol');
      return false;
    } finally { setBusy(false); }
  }

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleMember) return;
    if (await changeRole(roleMember, roleDraft)) setRoleMember(null);
  }

  async function removeMember(member: Member) {
    if (!organizationId) return;
    const confirmed = await confirmDialog({
      title: `¿Retirar el acceso de ${member.user.email}?`,
      description: 'Se eliminará su acceso a este negocio, pero su cuenta y los demás negocios permanecerán intactos.',
      confirmLabel: 'Retirar acceso',
      destructive: true,
    });
    if (!confirmed) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiFetch(`/memberships/${member.user.id}/${organizationId}`, { method: 'DELETE', organizationId });
      setNotice('Acceso retirado. La cuenta conserva sus otros negocios.');
      await load();
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo retirar el acceso');
    } finally { setBusy(false); }
  }

  const isOwner = orgRole === 'OWNER';

  return (
    <OwnerShell active="team">
      <OwnerHeader eyebrow="Equipo" title={isOwner ? 'Equipo y permisos' : 'Equipo'} />
      {error && <p className="error-message" role="alert">{error}</p>}
      {notice && <p className="success-message" role="status">{notice}</p>}

      <section className="metric-grid team-metrics">
        <article className="metric-card"><span>Miembros</span><strong>{members.length}</strong><small>Accesos a este negocio</small></article>
        <article className="metric-card"><span>Propietarios</span><strong>{ownerCount}</strong><small>Siempre debe permanecer al menos uno</small></article>
        <article className="metric-card"><span>Administradores</span><strong>{members.filter((member) => member.role === 'ADMIN').length}</strong><small>Gestión del negocio</small></article>
      </section>

      <div className="team-layout">
        <section className="panel team-directory">
          <div className="panel-heading">
            <div><span className="eyebrow">Accesos del negocio</span><h2>Miembros</h2></div>
            <div className="flex items-center gap-2">
              <span className="role-badge">{members.length} miembros</span>
              {isOwner && <button type="button" onClick={() => { setError(''); setAddDialogOpen(true); }}>Agregar miembro</button>}
            </div>
          </div>
          <div className="catalog-search-row"><input aria-label="Buscar equipo" placeholder="Buscar nombre, correo o rol..." value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          {visibleMembers.map((member) => <div className="list-row team-row" key={member.id}>
            <span><strong>{member.user.name || member.user.email}</strong><small>{member.user.email}</small></span>
            {isOwner ? <button type="button" className="btn-quiet" disabled={busy} onClick={() => {
              setError('');
              setRoleDraft(member.role);
              setRoleMember(member);
            }}>{ROLE_LABELS[member.role]} · Editar rol</button> : <span className="role-badge">{ROLE_LABELS[member.role]}</span>}
            {isOwner && <button type="button" className="btn-quiet danger-action" disabled={busy} onClick={() => void removeMember(member)}>Retirar</button>}
          </div>)}
          {!visibleMembers.length && <p className="muted">{members.length ? 'No hay miembros que coincidan con la búsqueda.' : 'Todavía no hay miembros en este negocio.'}</p>}
        </section>
      </div>

      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Agregar miembro</DialogTitle>
            <DialogDescription>Asigna acceso al negocio. Si el correo aún no tiene cuenta, define su nombre y contraseña inicial.</DialogDescription>
          </DialogHeader>
          {error && <p className="error-message" role="alert">{error}</p>}
          <form className="compact-form" onSubmit={addMember}>
            <label>Correo<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="persona@negocio.com" /></label>
            <label>Nombre (si es cuenta nueva)<input value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label>Contraseña inicial (si es cuenta nueva)<input minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
            <label>Rol inicial<select value={role} onChange={(event) => setRole(event.target.value as OrgRole)}>{ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}</select></label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-quiet" onClick={() => setAddDialogOpen(false)}>Cancelar</button>
              <button type="submit" disabled={busy}>{busy ? 'Agregando...' : 'Agregar al equipo'}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!roleMember} onOpenChange={(open) => { if (!open) setRoleMember(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Editar rol</DialogTitle>
            <DialogDescription>{roleMember?.user.name || roleMember?.user.email}</DialogDescription>
          </DialogHeader>
          {error && <p className="error-message" role="alert">{error}</p>}
          <form className="compact-form" onSubmit={saveRole}>
            <label>Rol del miembro
              <select value={roleDraft} onChange={(event) => setRoleDraft(event.target.value as OrgRole)}>
                {ROLES.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-quiet" onClick={() => setRoleMember(null)}>Cancelar</button>
              <button type="submit" disabled={busy}>{busy ? 'Guardando...' : 'Guardar rol'}</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </OwnerShell>
  );
}
