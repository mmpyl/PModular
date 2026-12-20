'use client';

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import { OwnerHeader, OwnerShell } from '@/components/OwnerShell';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiAssetUrl, apiFetch, UserProfile } from '@/lib/api';

const roleLabels: Record<string, string> = {
  VENDEDOR: 'Vendedor',
  INVENTARIO: 'Inventario',
  CAJA: 'Caja',
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'U';
}

function applyTheme(theme: UserProfile['theme']) {
  if (theme === 'system') {
    localStorage.removeItem('theme');
    document.documentElement.classList.toggle(
      'dark',
      window.matchMedia('(prefers-color-scheme: dark)').matches,
    );
    return;
  }
  localStorage.setItem('theme', theme);
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export default function ProfilePage() {
  const { user, organizationId, selectOrganization, updateUser } = useAuth();
  const avatarInput = useRef<HTMLInputElement>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [theme, setTheme] = useState<UserProfile['theme']>('system');
  const [email, setEmail] = useState(user?.email ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingCredentials, setSavingCredentials] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!organizationId) return;
    let active = true;
    setLoading(true);
    apiFetch<UserProfile>('/users/me', { organizationId })
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setDisplayName(result.displayName);
        setTheme(result.theme);
        setEmail(result.email);
        applyTheme(result.theme);
      })
      .catch((caughtError: unknown) => {
        if (!active) return;
        setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo cargar el perfil');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [organizationId]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;
    setSavingProfile(true);
    setError('');
    setNotice('');
    try {
      const updated = await apiFetch<UserProfile>('/users/me', {
        method: 'PATCH',
        organizationId,
        body: JSON.stringify({ displayName, theme }),
      });
      setProfile(updated);
      setDisplayName(updated.displayName);
      setTheme(updated.theme);
      applyTheme(updated.theme);
      setNotice('Tu perfil para esta organización se guardó correctamente.');
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo guardar el perfil');
    } finally {
      setSavingProfile(false);
    }
  }

  async function changeAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !organizationId) return;
    setUploadingAvatar(true);
    setError('');
    setNotice('');
    try {
      const body = new FormData();
      body.append('file', file);
      const updated = await apiFetch<UserProfile>('/users/me/avatar', {
        method: 'POST',
        organizationId,
        body,
      });
      setProfile(updated);
      setNotice('Foto de perfil actualizada.');
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo actualizar la foto');
    } finally {
      setUploadingAvatar(false);
      event.target.value = '';
    }
  }

  async function removeAvatar() {
    if (!organizationId) return;
    setUploadingAvatar(true);
    setError('');
    setNotice('');
    try {
      setProfile(await apiFetch<UserProfile>('/users/me/avatar', {
        method: 'DELETE',
        organizationId,
      }));
      setNotice('Se quitó la foto de esta organización.');
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudo quitar la foto');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function saveCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId) return;
    setSavingCredentials(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        currentPassword,
        ...(email.trim() !== user?.email ? { email: email.trim() } : {}),
        ...(newPassword ? { newPassword } : {}),
      };
      const updated = await apiFetch<{ email: string }>('/users/me/credentials', {
        method: 'PATCH',
        organizationId,
        body: JSON.stringify(payload),
      });
      updateUser({ email: updated.email });
      setEmail(updated.email);
      setCurrentPassword('');
      setNewPassword('');
      try {
        await selectOrganization(organizationId);
        setNotice('Tus credenciales se actualizaron correctamente.');
      } catch {
        setError('Las credenciales se guardaron, pero no se pudo renovar la sesión. Cierra sesión e inicia sesión de nuevo con tus datos nuevos.');
      }
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudieron actualizar las credenciales');
    } finally {
      setSavingCredentials(false);
    }
  }

  const profileName = profile?.displayName || user?.name || user?.email || 'Usuario';
  const isLowRank = profile?.role && ['VENDEDOR', 'INVENTARIO', 'CAJA'].includes(profile.role);

  return (
    <OwnerShell active="profile">
      <OwnerHeader eyebrow="Cuenta" title="Mi perfil" />
      <div className="mx-auto grid w-full max-w-4xl gap-5 p-4 md:p-6">
        {error && <p className="error-message" role="alert">{error}</p>}
        {notice && <p className="success-message" role="status">{notice}</p>}

        {loading ? (
          <p className="muted" role="status">Cargando perfil...</p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Perfil de la organización</CardTitle>
                <CardDescription>Nombre, foto y apariencia asociados a este negocio.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="flex flex-wrap items-center gap-4">
                  <Avatar className="h-20 w-20">
                    {profile?.avatarUrl && <AvatarImage src={apiAssetUrl(profile.avatarUrl)} alt={`Foto de ${profileName}`} />}
                    <AvatarFallback className="text-xl">{initials(profileName)}</AvatarFallback>
                  </Avatar>
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={avatarInput}
                      type="file"
                      accept="image/png,image/jpeg"
                      className="sr-only"
                      aria-label="Seleccionar foto de perfil"
                      onChange={changeAvatar}
                    />
                    <Button type="button" variant="outline" disabled={uploadingAvatar} onClick={() => avatarInput.current?.click()}>
                      {uploadingAvatar ? 'Actualizando...' : 'Cambiar foto'}
                    </Button>
                    {profile?.avatarUrl && (
                      <Button type="button" variant="ghost" disabled={uploadingAvatar} onClick={removeAvatar}>
                        Quitar foto
                      </Button>
                    )}
                  </div>
                  <span className="w-full text-sm text-muted-foreground">PNG o JPG, máximo 2 MB. La foto solo se usa en esta organización.</span>
                </div>

                {isLowRank && (
                  <p className="inline-flex rounded-full bg-muted px-3 py-1 text-sm font-medium text-foreground">
                    Nivel de usuario: {roleLabels[profile.role]}
                  </p>
                )}

                <form className="space-y-5" onSubmit={saveProfile}>
                  <label>
                    Nombre visible
                    <input
                      autoComplete="name"
                      maxLength={100}
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      placeholder="Cómo quieres aparecer en este negocio"
                    />
                  </label>

                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-foreground">Apariencia</legend>
                    <p className="text-sm text-muted-foreground">Esta preferencia se guarda por organización.</p>
                    <div className="flex flex-wrap gap-2">
                      {([
                        ['system', 'Automático'],
                        ['light', 'Claro'],
                        ['dark', 'Oscuro'],
                      ] as const).map(([value, label]) => (
                        <Button
                          key={value}
                          type="button"
                          variant={theme === value ? 'default' : 'outline'}
                          aria-pressed={theme === value}
                          onClick={() => setTheme(value)}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </fieldset>

                  <Button type="submit" disabled={savingProfile}>
                    {savingProfile ? 'Guardando...' : 'Guardar perfil'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Acceso y seguridad</CardTitle>
                <CardDescription>El correo y la contraseña son de tu cuenta y se comparten entre organizaciones. Confirma tu contraseña actual para guardar cambios.</CardDescription>
              </CardHeader>
              <CardContent>
                <form className="space-y-5" onSubmit={saveCredentials}>
                  <label>
                    Correo electrónico
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </label>
                  <label>
                    Contraseña actual
                    <input
                      type="password"
                      autoComplete="current-password"
                      required
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                    />
                  </label>
                  <label>
                    Nueva contraseña
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      maxLength={128}
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Déjala vacía si no quieres cambiarla"
                    />
                    <span className="text-xs font-normal text-muted-foreground">Debe tener al menos 8 caracteres.</span>
                  </label>
                  <Button type="submit" disabled={savingCredentials}>
                    {savingCredentials ? 'Guardando...' : 'Actualizar credenciales'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </OwnerShell>
  );
}
