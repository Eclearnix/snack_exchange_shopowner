import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  Boxes,
  ChevronDown,
  Crown,
  Eye,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Package,
  PauseCircle,
  PlayCircle,
  Receipt,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Sun,
  Tv,
  Unlock,
  UserCircle,
  Users,
  Wallet,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import JellyRadio from '../components/common/JellyRadio';
import NotificationBell from '../components/common/NotificationBell';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { useToast } from '../hooks/useToast';
import { useTvDisplayMode } from '../hooks/useTvDisplayMode';

const OWNER_NAV_LINKS = [
  { label: 'Live Analytics', to: '/owner/dashboard', icon: LayoutDashboard },
  { label: 'Products', to: '/owner/products', icon: Package },
  { label: 'Menu Card', to: '/owner/menu-card', icon: BookOpen },
  { label: 'Product Stocks', to: '/owner/inventory', icon: Boxes },
  { label: 'Low & Out Stock', to: '/owner/stock-alerts', icon: AlertTriangle },
  { label: 'SE POS', to: '/owner/pos', icon: ShoppingBag },
  { label: 'Purchase Cost', to: '/owner/purchase-cost', icon: Wallet },
  { label: 'Bill History', to: '/owner/bills', icon: Receipt },
  { label: 'Helpers & Access', to: '/owner/team', icon: Users },
  { label: 'My Profile', to: '/owner/profile', icon: UserCircle },
  { label: 'Settings & Controls', to: '/owner/settings', icon: SlidersHorizontal },
];

let pendingNavTransition = null;

const resolveNavRoute = (pathname) => {
  if (pathname === '/owner/pricing') return '/owner/price-manipulation';
  const matched = OWNER_NAV_LINKS.find((item) => item.to === pathname);
  return matched ? matched.to : '/owner/dashboard';
};

export default function DashboardShell({ title, description, actions = null, children }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { user, isPrimaryOwner, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const {
    connected: socketConnected,
    liveAnalyticsStopped,
    analyticsToggling,
    stopLiveAnalytics,
    startLiveAnalytics,
    allowCounterProductManipulation,
    counterAccessToggling,
    toggleCounterProductManipulation,
  } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { isDayMode, toggleTvMode } = useTvDisplayMode();
  const activeRoute = resolveNavRoute(location.pathname);

  const [navValue, setNavValue] = useState(() => {
    if (
      pendingNavTransition &&
      pendingNavTransition.to === activeRoute &&
      Date.now() - pendingNavTransition.at < 1500
    ) {
      return pendingNavTransition.from;
    }
    return activeRoute;
  });

  useEffect(() => {
    if (navValue === activeRoute) return undefined;
    const frame = requestAnimationFrame(() => {
      pendingNavTransition = null;
      setNavValue(activeRoute);
    });
    return () => cancelAnimationFrame(frame);
  }, [navValue, activeRoute]);

  const navItems = useMemo(
    () =>
      OWNER_NAV_LINKS.map((item) => {
        const Icon = item.icon;
        return {
          value: item.to,
          icon: <Icon className="h-3.5 w-3.5 shrink-0" />,
          label: item.label,
        };
      }),
    []
  );

  const handleNavChange = (nextRoute) => {
    if (nextRoute === activeRoute) return;
    pendingNavTransition = {
      from: activeRoute,
      to: nextRoute,
      at: Date.now(),
    };
    navigate(nextRoute);
  };

  const userInitial = (user?.name || 'S').trim().slice(0, 1).toUpperCase();
  const [avatarErr, setAvatarErr] = useState(false);

  const renderOwnerAvatar = (sizeClass = 'h-6 w-6 text-[11px]') => (
    <span
      className={`inline-flex items-center justify-center rounded-lg bg-[#047857] text-white font-extrabold overflow-hidden shrink-0 shadow-xs ${sizeClass}`}
    >
      {user?.avatar && !avatarErr ? (
        <img
          src={user.avatar}
          alt={user?.name || 'Profile'}
          referrerPolicy="no-referrer"
          onError={() => setAvatarErr(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{userInitial}</span>
      )}
    </span>
  );

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const ownerControls = (
    <>
      {isPrimaryOwner && (
        <button
          type="button"
          disabled={counterAccessToggling}
          onClick={toggleCounterProductManipulation}
          className={`w-full inline-flex items-center justify-start gap-2 px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${allowCounterProductManipulation
              ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/40 hover:bg-[#A7F3D0]'
              : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#047857]/40 hover:text-[#0F172A]'
            }`}
        >
          {allowCounterProductManipulation ? (
            <>
              <Unlock className="h-3.5 w-3.5 shrink-0 text-[#047857]" />
              <span>{counterAccessToggling ? 'Updating...' : 'Counter Drinks: ON'}</span>
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>{counterAccessToggling ? 'Updating...' : 'Counter Drinks: OFF'}</span>
            </>
          )}
        </button>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex flex-col">
      {/* Desktop Hover-Expandable Side Panel (Nav + Collapsible Settings & Controls) */}
      <aside
        className="hidden lg:flex fixed left-0 top-0 bottom-0 z-40 w-16 hover:w-72 transition-all duration-200 ease-out group flex-col justify-between bg-white/95 backdrop-blur border-r border-[#E2E8F0] shadow-sm hover:shadow-xl overflow-hidden print:hidden"
      >
        <div className="flex flex-col min-h-0 flex-1 overflow-y-auto overflow-x-hidden no-scrollbar">
          {/* Brand */}
          <div className="h-14 px-3.5 flex items-center gap-3 border-b border-[#E2E8F0] shrink-0">
            <NavLink to="/owner/dashboard" className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 rounded-xl bg-[#047857] flex items-center justify-center shrink-0 shadow-sm">
                <LayoutDashboard className="h-4 w-4 text-[#0F172A]" />
              </div>
              <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
                <SnackExchangeLogo badge="" />
              </div>
            </NavLink>
          </div>

          {/* Navigation */}
          <nav className="px-2.5 py-1.5 space-y-0.5" aria-label="Shop Owner Navigation">
            <p className="px-2.5 pb-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#475569] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
              Navigation
            </p>
            {OWNER_NAV_LINKS.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={`flex items-center gap-3 px-2.5 py-1.5 rounded-xl text-[12.5px] transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#047857] font-semibold bg-transparent'
                      : 'text-[#64748B] font-medium hover:text-[#047857] hover:bg-gray-50/70'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 truncate">
                    {item.label}
                  </span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom User Role + Logout */}
        <div className="p-2 border-t border-[#E2E8F0] space-y-1.5 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] whitespace-nowrap">
            {renderOwnerAvatar('h-6 w-6 text-[11px]')}
            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 min-w-0 flex-1 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0F172A] truncate">
                {user?.name}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${isPrimaryOwner
                    ? 'bg-[#047857] text-white'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
              >
                {isPrimaryOwner ? 'Owner' : 'View'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="w-full flex items-center gap-3 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#ECFDF5] border border-[#E2E8F0] hover:border-[#047857]/40 text-xs font-semibold text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-500 shrink-0" />
            ) : (
              <Moon className="h-4 w-4 text-[#047857] shrink-0" />
            )}
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="w-full flex items-center gap-3 px-2.5 py-1.5 rounded-xl bg-white hover:bg-red-50 border border-[#E2E8F0] hover:border-red-200 text-xs font-semibold text-[#0F172A] hover:text-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 text-[#EF4444] shrink-0" />
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              Logout
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Header */}
      <header className="lg:hidden sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur print:hidden shadow-sm">
        <div className="w-full px-4 h-14 flex items-center justify-between gap-3">
          <NavLink to="/owner/dashboard" className="shrink-0">
            <SnackExchangeLogo />
          </NavLink>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Light Mode' : 'Dark Mode'}
              className="inline-flex items-center justify-center h-8 w-8 rounded-xl bg-white border border-[#E2E8F0] text-[#0F172A] cursor-pointer"
            >
              {isDark ? <Sun className="h-3.5 w-3.5 text-amber-500" /> : <Moon className="h-3.5 w-3.5 text-[#047857]" />}
            </button>
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] max-w-[140px]">
              {renderOwnerAvatar('h-5 w-5 text-[10px]')}
              <span className="truncate">{user?.name}</span>
            </span>
            <NotificationBell />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-red-50 border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Shop Owner Mobile Navigation"
          className="border-t border-[#E2E8F0]/80 bg-[#FAFAFC]/90 px-2 py-1 flex items-center overflow-x-auto no-scrollbar"
        >
          <JellyRadio
            items={navItems}
            value={navValue}
            animateValueChange
            onChange={handleNavChange}
            chipColor="#FFFFFF"
            activeColor="#047857"
            textColor="#4B5563"
            activeTextColor="#FFFFFF"
            size="sm"
            gap={6}
            radius={12}
            swell={0.12}
            barge={4}
            shrink={0.04}
            jelly={1.1}
            bounce={0.26}
            stagger={20}
            stiffness={560}
            ariaLabel="Shop Owner Mobile Navigation"
          />
        </nav>
      </header>

      <main className="flex-1 w-full lg:pl-20 px-4 sm:px-6 lg:pr-8 py-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 print:hidden">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
              {title}
            </h1>
            {description && <p className="text-xs sm:text-sm text-[#475569] mt-0.5">{description}</p>}
          </div>
          <div className="shrink-0 flex flex-wrap items-center gap-2">
            {actions}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white hover:bg-[#ECFDF5] border border-[#E2E8F0] hover:border-[#047857]/40 text-xs font-bold text-[#0F172A] shadow-xs transition-colors cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#047857]" />
                  <span>Dark</span>
                </>
              )}
            </button>
            <NotificationBell className="hidden lg:inline-flex" />
          </div>
        </div>

        {children}
      </main>
    </div>
  );
}
