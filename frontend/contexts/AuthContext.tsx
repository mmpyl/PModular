'use client';

import { createContext, ReactNode, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, Membership, ApiError, type SessionResponse, type AuthResponse } from '@/lib/api';

type Credentials = { email: string; password: string };
type RegisterPayload = Credentials & { name?: string };

type AuthContextValue = {
  token: string | null;
  user: AuthUser | null;
  organizationId: string | null;
  orgRole: string | null;
  platformRole: string | null;
  memberships: Membership[];
  updateUser: (updates: Partial<Pick<AuthUser, 'email' | 'name'>>) => void;
  isHydrated: boolean;
  isAuthenticated: boolean;
  login: (credentials: Credentials) => Promise<AuthResponse>;
  platformLogin: (credentials: Credentials) => Promise<void>;
  selectOrganization: (organizationId: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  createOrganization: (payload: { name: string; businessTypeId: string }) => Promise<void>;
  logout: () => void;
  hasOrgRole: (roles: string[]) => boolean;
  refreshMemberships: () => Promise<void>;
};

type AuthUser = {
  id: string;
  email: string;
  name?: string | null;
  platformRole?: string | null;
  imageUrl?: string | null;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * AuthProvider (Fase 2 - BFF).
 *
 * El estado en memoria NO contiene ningún JWT: solo datos seguros de sesión
 * (user, rol, memberships) que vienen de /api/auth/session y /api/auth/login.
 * La autenticación real vive en la cookie httpOnly; el navegador jamás ve el token.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [orgRole, setOrgRole] = useState<string | null>(null);
  const [platformRole, setPlatformRole] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [isHydrated, setIsHydrated] = useState(false);
  // La cookie httpOnly existe y su firma valida => hay sesión
  const [hasSession, setHasSession] = useState(false);

  const applySession = useCallback((data: Partial<SessionResponse> & { authenticated?: boolean }) => {
    setHasSession(data.authenticated !== false && Boolean(data.user));
    setUser((data.user as AuthUser) ?? null);
    setOrganizationId(data.organizationId ?? null);
    setOrgRole((data.orgRole as string) ?? null);
    setPlatformRole(data.platformRole ?? null);
    setMemberships(Array.isArray(data.memberships) ? data.memberships : []);
  }, []);

  const clearLocal = useCallback(() => {
    setHasSession(false);
    setUser(null);
    setOrganizationId(null);
    setOrgRole(null);
    setPlatformRole(null);
    setMemberships([]);
  }, []);

  const clearSession = clearLocal;

  const refreshMemberships = useCallback(async () => {
    if (!hasSession) return;
    const res = await fetch('/api/auth/session', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return;
    const session = await res.json().catch(() => ({}));
    applySession(session);
  }, [applySession, hasSession]);

  // Hidratar desde el BFF: GET /api/auth/session (devuelve la sesión SIN el token)
  useEffect(() => {
    let active = true;
    fetch('/api/auth/session', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.ok ? res.json() : { authenticated: false })
      .then((session) => { if (active) applySession(session); })
      .finally(() => { if (active) setIsHydrated(true); });

    const handleExpired = () => {
      clearSession();
      router.replace(platformRole === 'PLATFORM_ADMIN' ? '/platform/login' : '/login');
    };
    window.addEventListener('pymodular:session-expired', handleExpired);
    return () => {
      active = false;
      window.removeEventListener('pymodular:session-expired', handleExpired);
    };
  }, [applySession, clearSession, platformRole, router]);

  const value = useMemo<AuthContextValue>(() => ({
    // Compatibilidad solo para páginas antiguas: no contiene el JWT real.
    token: hasSession ? 'bff-session' : null,
    user,
    organizationId,
    orgRole,
    platformRole,
    memberships,
    updateUser: (updates) => {
      setUser((current) => current ? { ...current, ...updates } : current);
    },
    isHydrated,
    isAuthenticated: hasSession,
    login: async (credentials) => {
      // POST /api/auth/login (BFF): guarda el JWT en cookie httpOnly y devuelve
      // solo user, rol y memberships — nunca el token.
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(credentials),
      });
      const session = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(session?.message ?? 'No se pudo iniciar sesión', res.status, session);
      }
      applySession(session);
      return session as AuthResponse;
    },
    selectOrganization: async (orgId: string) => {
      if (!hasSession) throw new ApiError('La sesión ha expirado', 401);
      const res = await fetch('/api/auth/select-organization', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ organizationId: orgId }),
      });
      const session = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(session?.message ?? 'No se pudo seleccionar la organización', res.status, session);
      }
      applySession(session);
    },
    platformLogin: async (credentials) => {
      // Un solo paso visible para el cliente: el BFF hace login + intercambio a token de plataforma
      const res = await fetch('/api/auth/platform-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(credentials),
      });
      const session = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(session?.message ?? 'Acceso de plataforma denegado', res.status, session);
      }
      applySession(session);
    },
    register: async (payload) => {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const session = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(session?.message ?? 'No se pudo registrar', res.status, session);
      }
      applySession(session);
    },
    createOrganization: async (payload) => {
      if (!hasSession) throw new ApiError('La sesión ha expirado', 401);
      const organization = await apiFetch<{ id: string }>('/organizations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await value.selectOrganization(organization.id);
    },
    logout: () => {
      clearLocal();
      void fetch('/api/auth/logout', { method: 'DELETE', credentials: 'include' }).catch(() => {});
    },
    hasOrgRole: (roles: string[]) => {
      if (!orgRole) return false;
      return roles.includes(orgRole);
    },
    refreshMemberships,
  }), [user, organizationId, orgRole, platformRole, memberships, isHydrated, hasSession, applySession, clearLocal, refreshMemberships, router]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}
