'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { useAuth } from '@/contexts/AuthContext';
import { apiFetch, ApiError, Membership } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { Button } from '@/components/ui/button';
import {
  LayoutDashboard,
  Package,
  Tags,
  ClipboardList,
  ShoppingCart,
  Building2,
  Users,
  FileBarChart,
  Settings,
  LogOut,
} from 'lucide-react';

type DashboardMetrics = {
  sales: { today: number; thisMonth: number };
  revenue: { today: number; thisMonth: number };
  inventory: { totalValue: number; lowStockAlerts: number };
  customers: { total: number; activeThisMonth: number };
  topProducts: { productName: string; totalQuantity: number; totalRevenue: number }[];
};

type InventorySummary = { totalProducts: number; totalValue: number; lowStockItems: number; expiringSoonItems: number };
type OrganizationSettings = { settings?: { currency?: string | null } };

export default function DashboardPage() {
  const { organizationId, orgRole, user, logout, memberships } = useAuth();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [inventory, setInventory] = useState<InventorySummary | null>(null);
  const [currency, setCurrency] = useState('PEN');
  const [error, setError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Obtener membresía activa y módulos habilitados
  const activeMembership = memberships.find((m) => m.organizationId === organizationId) ?? null;
  const enabledModules = (() => {
    const configured = activeMembership?.organization?.enabledModules;
    const defaults = activeMembership?.organization?.businessType?.defaultModules;
    const modules = Array.isArray(configured) ? configured : defaults;
    return Array.isArray(modules) ? modules.filter((m): m is string => typeof m === 'string') : [];
  })();
  const canManageBusiness = orgRole === 'OWNER' || orgRole === 'ADMIN';
  const hasDashboardModule = orgRole === 'INVENTARIO'
    ? enabledModules.includes('inventario')
    : enabledModules.length > 0;

  useEffect(() => {
    if (!organizationId) return;
    if (!hasDashboardModule) {
      setMetrics(null);
      setInventory(null);
      setError('');
      return;
    }
    const load = async () => {
      try {
        setError('');
        const organization = await apiFetch<OrganizationSettings>(`/organizations/${organizationId}`, { organizationId });
        setCurrency(organization.settings?.currency || 'PEN');
        if (orgRole === 'INVENTARIO') {
          setInventory(await apiFetch<InventorySummary>('/reports/inventory/summary', { organizationId }));
        } else {
          setMetrics(await apiFetch<DashboardMetrics>('/reports/dashboard/metrics', { organizationId }));
        }
      } catch (caughtError) {
        setError(caughtError instanceof ApiError ? caughtError.message : 'No se pudieron cargar las métricas');
      }
    };
    void load();
  }, [organizationId, orgRole, hasDashboardModule]);

  const navigationItems = [
    { href: '/dashboard', label: 'Resumen', icon: LayoutDashboard, active: true },
    ...(orgRole !== 'OWNER' && enabledModules.includes('inventario') ? [
      { href: '/products', label: 'Productos', icon: Package },
      { href: '/categories', label: 'Categorías', icon: Tags },
      { href: '/inventory', label: 'Inventario', icon: ClipboardList },
    ] : []),
    ...(orgRole !== 'OWNER' && enabledModules.includes('ventas') ? [
      { href: '/sales', label: 'Ventas', icon: ShoppingCart },
    ] : []),
    ...(orgRole !== 'OWNER' && enabledModules.includes('caja') ? [
      { href: '/cash-registers', label: 'Caja', icon: Building2 },
    ] : []),
    ...((orgRole === 'OWNER' || orgRole === 'ADMIN') ? [
      { href: '/team', label: 'Equipo', icon: Users },
      { href: '/reports', label: 'Reportes', icon: FileBarChart },
    ] : []),
    ...(orgRole === 'OWNER' ? [
      { href: '/business-settings', label: 'Configuración', icon: Settings },
    ] : []),
  ];

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-muted/50 border-r">
      <div className="p-4 border-b">
        <div className="font-semibold text-lg">PModular</div>
        <div className="text-sm text-muted-foreground">Gestión empresarial</div>
      </div>
      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {navigationItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              item.active
                ? 'bg-muted text-foreground'
                : 'text-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="p-4 border-t">
        <Button variant="ghost" className="w-full justify-start gap-2" onClick={logout}>
          <LogOut className="h-4 w-4" />
          Cerrar sesión
        </Button>
      </div>
    </div>
  );

  return (
    <ProtectedRoute>
      <div className="app-shell">
        <aside className="sidebar">
          <div><strong>PModular</strong><span>Gestión empresarial</span></div>
          <nav>
            <Link className="active" href="/dashboard">Resumen</Link>
            {orgRole !== 'OWNER' && enabledModules.includes('inventario') && (
              <>
                <Link href="/products">Productos</Link>
                <Link href="/categories">Categorías</Link>
                <Link href="/inventory">Inventario</Link>
              </>
            )}
            {orgRole !== 'OWNER' && enabledModules.includes('ventas') && (
              <Link href="/sales">Ventas</Link>
            )}
            {orgRole !== 'OWNER' && enabledModules.includes('caja') && (
              <Link href="/cash-registers">Caja</Link>
            )}
            {(orgRole === 'OWNER' || orgRole === 'ADMIN') && (
              <>
                <Link href="/team">Equipo</Link>
                <Link href="/reports">Reportes</Link>
              </>
            )}
            {canManageBusiness && (
              <Link href="/business-settings">Configuración</Link>
            )}
          </nav>
          <button type="button" className="quiet-button" onClick={logout}>Cerrar sesión</button>
        </aside>
        <main className="workspace">
          <header className="topbar">
            <div>
              <span className="eyebrow">{activeMembership?.organization?.businessType?.name || 'Negocio'} · Panel de control</span>
              <h1>Buenos días, {user?.name || user?.email}</h1>
              <p className="muted">{activeMembership?.organization?.name}</p>
            </div>
            <span className="role-badge">{orgRole === 'OWNER' ? 'Propietario' : orgRole}</span>
          </header>
          {error && <p className="error-message" role="alert">{error}</p>}
          {!hasDashboardModule && <p className="muted">No hay módulos activos para este negocio o perfil. Solicita a Plataforma que los habilite.</p>}
          {hasDashboardModule && !metrics && !inventory && !error && <p className="loading-message">Cargando actividad...</p>}
          {metrics && (
            <>
              <section className="metric-grid">
                <article className="metric-card">
                  <span>Ventas de hoy</span>
                  <strong>{metrics.sales.today}</strong>
                  <small>{formatMoney(metrics.revenue.today, currency)}</small>
                </article>
                <article className="metric-card">
                  <span>Ventas del mes</span>
                  <strong>{metrics.sales.thisMonth}</strong>
                  <small>{formatMoney(metrics.revenue.thisMonth, currency)}</small>
                </article>
                <article className="metric-card">
                  <span>Valor del inventario</span>
                  <strong>{formatMoney(metrics.inventory.totalValue, currency)}</strong>
                  <small>{metrics.inventory.lowStockAlerts} alertas de stock</small>
                </article>
                <article className="metric-card">
                  <span>Clientes activos</span>
                  <strong>{metrics.customers.activeThisMonth}</strong>
                  <small>{metrics.customers.total} registrados</small>
                </article>
              </section>
              <section className="content-grid">
                <article className="panel">
                  <div className="panel-heading">
                    <div>
                      <span className="eyebrow">Rendimiento</span>
                      <h2>Productos más vendidos</h2>
                    </div>
                    {orgRole !== 'OWNER' && <Link href="/products">Ver catálogo</Link>}
                  </div>
                  {metrics.topProducts.length ? (
                    metrics.topProducts.map((product) => (
                      <div className="list-row" key={product.productName}>
                        <span>{product.productName}</span>
                        <strong>{product.totalQuantity} uds. · {formatMoney(product.totalRevenue, currency)}</strong>
                      </div>
                    ))
                  ) : (
                    <p className="muted">Todavía no hay ventas registradas.</p>
                  )}
                </article>
                <article className="panel accent-panel">
                  <span className="eyebrow">Administración</span>
                  <h2>Control del negocio</h2>
                  <p>Consulta resultados, permisos y configuración de tu organización.</p>
                  <Link className="primary-link" href="/reports">Abrir reportes</Link>
                </article>
              </section>
            </>
          )}
          {inventory && (
            <section className="metric-grid">
              <article className="metric-card"><span>Productos</span><strong>{inventory.totalProducts}</strong></article>
              <article className="metric-card"><span>Valor total</span><strong>{formatMoney(inventory.totalValue, currency)}</strong></article>
              <article className="metric-card"><span>Stock bajo</span><strong>{inventory.lowStockItems}</strong></article>
              <article className="metric-card"><span>Próximos a vencer</span><strong>{inventory.expiringSoonItems}</strong></article>
            </section>
          )}
          <section className="panel module-strip">
            <span className="eyebrow">Configuración del negocio</span>
            <h2>Módulos activos</h2>
            <div className="module-list">
              {enabledModules.map((module) => (
                <span className="module-chip" key={module}>{module}</span>
              ))}
            </div>
            <p className="muted">
              {canManageBusiness
                ? 'Los módulos se administran desde Plataforma; aquí puedes consultar los que están activos.'
                : 'Aquí puedes consultar los módulos activos para este negocio.'}
            </p>
          </section>
        </main>
      </div>
    </ProtectedRoute>
  );
}
