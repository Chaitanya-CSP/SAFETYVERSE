import {
  BarChart3,
  BookOpen,
  ChevronRight,
  FileBadge,
  Globe,
  History,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAppContext } from '../hooks/useAppContext';
import { LOCALE_OPTIONS } from '../i18n/translations';
import { StatusBadge, ToastRegion } from '../components/ui';
import type { Locale } from '../types/domain';

interface NavItem {
  to: string;
  labelKey: keyof ReturnType<typeof useAppContext>['t']['nav'];
  icon: typeof LayoutDashboard;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'overview', icon: LayoutDashboard, end: true },
  { to: '/workers', labelKey: 'workers', icon: Users },
  { to: '/training', labelKey: 'training', icon: BookOpen },
  { to: '/certificates', labelKey: 'certificates', icon: FileBadge },
  { to: '/verify', labelKey: 'verify', icon: QrCode },
  { to: '/analytics', labelKey: 'analytics', icon: BarChart3 },
  { to: '/audit-logs', labelKey: 'auditLogs', icon: History },
  { to: '/settings', labelKey: 'settings', icon: Settings },
];

export function DashboardLayout() {
  const {
    t,
    locale,
    setLocale,
    isOnline,
    apiStatus,
    refreshApiHealth,
    user,
    signOut,
    toasts,
    dismissToast,
  } = useAppContext();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  const activeNav =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) ?? NAV_ITEMS[0];

  useEffect(() => {
    document.title = `${t.nav[activeNav.labelKey]} | ${t.appName}`;
  }, [activeNav.labelKey, t]);

  const sidebarContent = (
    <div className="sv-dark-surface flex h-full flex-col bg-[#171C22] text-[#E6EAEF]">
      <div className="flex h-15 items-center justify-between border-b border-[#252D35] px-4">
        <Link to="/" className="flex items-center gap-2.5 text-white no-underline">
          <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#F28C28] text-[#171C22]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="leading-tight">
            <span className="block text-sm font-bold tracking-wider">SAFETYVERSE</span>
            <span className="block text-[10px] font-medium uppercase tracking-widest text-[#9AA5B1]">
              Safety Admin
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close navigation menu"
          className="cursor-pointer rounded-[4px] p-1.5 text-[#C8D0D8] hover:bg-[#252D35] lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ to, labelKey, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-10 items-center gap-3 rounded-[4px] border-l-2 px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'border-[#F28C28] bg-[#252D35] text-white'
                      : 'border-transparent text-[#C8D0D8] hover:bg-[#20272F] hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.nav[labelKey]}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-[#252D35] p-3">
        {user ? (
          <div className="space-y-2">
            <div className="rounded-[4px] bg-[#252D35] px-3 py-2 text-xs">
              <p className="truncate font-semibold text-white">{user.fullName}</p>
              <p className="truncate text-[#9AA5B1]">{user.roleCode.replace('_', ' ')}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex min-h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-[4px] border border-[#3B4652] px-3 text-xs font-medium text-[#E6EAEF] hover:bg-[#252D35]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.nav.signOut}</span>
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex min-h-9 w-full items-center justify-center gap-2 rounded-[4px] border border-[#3B4652] bg-[#252D35] px-3 text-xs font-medium text-white no-underline hover:border-[#F28C28]"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.nav.signIn}</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#171C22]">
      <a href="#main-content" className="skip-link visually-hidden">
        {t.common.skipToContent}
      </a>

      {/* Desktop Fixed Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-[#171C22] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <button
            type="button"
            aria-label="Dismiss navigation overlay"
            className="fixed inset-0 cursor-default bg-[#171C22]/55"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 h-full w-64 max-w-[82vw] shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="no-print sticky top-0 z-20 flex h-15 items-center justify-between gap-3 border-b border-[#D9DEE2] bg-white px-4 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="cursor-pointer rounded-[4px] border border-[#D9DEE2] p-2 text-[#171C22] hover:bg-[#F5F4EF] lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs text-[#4C5661]">
              <Link to="/" className="hidden font-medium text-[#4C5661] hover:text-[#171C22] sm:inline">
                {t.appName}
              </Link>
              <ChevronRight className="hidden h-3.5 w-3.5 text-[#8A949E] sm:inline" aria-hidden="true" />
              <span className="truncate font-semibold text-[#171C22]">{t.nav[activeNav.labelKey]}</span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-2">
              <StatusBadge
                tone={isOnline ? 'success' : 'danger'}
                label={isOnline ? t.status.online : t.status.offline}
                iconOverride={isOnline ? Wifi : WifiOff}
              />
              <button
                type="button"
                onClick={() => void refreshApiHealth()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border border-[#D9DEE2] bg-[#FAF9F5] px-2 py-1 text-xs font-medium text-[#252D35] hover:bg-[#EFECE4]"
                aria-label="Check backend API status"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    apiStatus === 'connected'
                      ? 'bg-[#237A57]'
                      : apiStatus === 'checking'
                        ? 'bg-[#D9A441]'
                        : 'bg-[#C7473B]'
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">
                  {apiStatus === 'connected'
                    ? t.status.apiConnected
                    : apiStatus === 'checking'
                      ? 'Checking API...'
                      : t.status.apiUnreachable}
                </span>
                <RefreshCw
                  className={`h-3 w-3 text-[#4C5661] ${apiStatus === 'checking' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {!user && (
              <Link
                to="/login"
                className="inline-flex min-h-8 items-center gap-1.5 rounded-[4px] border border-[#D97719] bg-[#F28C28] px-3 text-xs font-semibold text-[#171C22] no-underline hover:bg-[#D97719] hover:text-white"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.nav.signIn}</span>
              </Link>
            )}

            <div className="flex items-center gap-1.5">
              <Globe className="hidden h-4 w-4 text-[#526C80] sm:inline" aria-hidden="true" />
              <label htmlFor="header-locale" className="sr-only">
                {t.common.language}
              </label>
              <select
                id="header-locale"
                value={locale}
                onChange={(e) => setLocale(e.target.value as Locale)}
                className="min-h-8 cursor-pointer rounded-[4px] border border-[#D9DEE2] bg-white px-2 text-xs font-medium text-[#171C22]"
              >
                {LOCALE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 px-4 py-6 lg:px-6">
          <div className="mx-auto w-full max-w-[1280px]">
            <Outlet />
          </div>
        </main>

        <footer className="no-print border-t border-[#D9DEE2] bg-white px-4 py-3 text-[11px] text-[#4C5661] lg:px-6">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2">
            <p className="max-w-3xl leading-relaxed">{t.common.disclaimer}</p>
            <span className="font-mono text-[10px] text-[#526C80]">Phase 2 Shell · No Synthetic Data</span>
          </div>
        </footer>
      </div>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
