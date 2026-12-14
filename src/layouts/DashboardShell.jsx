import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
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
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Sun,
  Tv,
  Unlock,
  UserCircle,
  Users,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import JellyRadio from '../components/common/JellyRadio';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { useToast } from '../hooks/useToast';
import { useTvDisplayMode } from '../hooks/useTvDisplayMode';

const OWNER_NAV_LINKS = [
  { label: 'Live Analytics', to: '/owner/dashboard', icon: LayoutDashboard },
  { label: 'Live Market', to: '/owner/live-market', icon: Store },
  { label: 'Live TV', to: '/owner/tv', icon: Tv },
  { label: 'Products', to: '/owner/products', icon: Package },
  { label: 'Price & Trigger Manipulation', to: '/owner/price-manipulation', icon: SlidersHorizontal },
  { label: 'Product Stocks', to: '/owner/inventory', icon: Boxes },
  { label: 'SE POS', to: '/owner/pos', icon: ShoppingBag },
  { label: 'Helpers & Access', to: '/owner/team', icon: Users },
  { label: 'My Profile', to: '/owner/profile', icon: UserCircle },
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

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const ownerControls = (
    <>
      {isPrimaryOwner ? (
        <button
          type="button"
          disabled={analyticsToggling}
          onClick={() =>
            liveAnalyticsStopped
              ? startLiveAnalytics()
              : stopLiveAnalytics({ resetPricesToInitial: true })
          }
          title={
            liveAnalyticsStopped
              ? 'Live auto-pricing is stopped. Click to start live analytics again.'
              : 'Click to stop live analytics and keep prices steady while setting new-day Litres'
          }
          className={`w-full inline-flex items-center justify-start gap-2 px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${liveAnalyticsStopped
              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
              : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
        >
          {liveAnalyticsStopped ? (
            <>
              <PlayCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{analyticsToggling ? 'Starting...' : 'Start Live Analytics'}</span>
            </>
          ) : (
            <>
              <PauseCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{analyticsToggling ? 'Stopping...' : 'Stop Live Analytics'}</span>
            </>
          )}
        </button>
      ) : (
        <span
          className={`w-full inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap ${liveAnalyticsStopped
              ? 'bg-amber-50 text-amber-700 border-amber-200'
              : socketConnected
                ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/35'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
        >
          <Activity className="h-3.5 w-3.5 shrink-0" />
          <span>
            {liveAnalyticsStopped
              ? 'Analytics Stopped'
              : socketConnected
                ? 'Live Updates'
                : 'Auto Refresh'}
          </span>
        </span>
      )}

      {isPrimaryOwner && (
        <button
          type="button"
          disabled={counterAccessToggling}
          onClick={toggleCounterProductManipulation}
          className={`w-full inline-flex items-center justify-start gap-2 px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${allowCounterProductManipulation
              ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/40 hover:bg-[#D2F5C4]'
              : 'bg-white text-[#6B7280] border-[#E5E7EB] hover:border-[#4CBB17]/40 hover:text-[#113819]'
            }`}
        >
          {allowCounterProductManipulation ? (
            <>
              <Unlock className="h-3.5 w-3.5 shrink-0 text-[#4CBB17]" />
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

      <button
        type="button"
        onClick={() => {
          const next = toggleTvMode();
          toast.info(
            next === 'day'
              ? 'Live TV switched to Day Mode.'
              : 'Live TV switched to Night Mode.'
          );
        }}
        className={`w-full inline-flex items-center justify-start gap-2 px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer ${isDayMode
            ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
            : 'bg-[#0B121E] text-white border-[#1E293B] hover:bg-[#1E293B]'
          }`}
      >
        {isDayMode ? (
          <>
            <Sun className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>TV: Day Mode</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>TV: Night Mode</span>
          </>
        )}
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F4FCF5] text-[#113819] flex flex-col">
      {/* Desktop Hover-Expandable Side Panel (Nav + Collapsible Settings & Controls) */}
      <aside
        onMouseLeave={() => setSettingsOpen(false)}
        className="hidden lg:flex fixed left-0 top-0 bottom-0 z-40 w-16 hover:w-72 transition-all duration-200 ease-out group flex-col justify-between bg-white/95 backdrop-blur border-r border-[#E5E7EB] shadow-sm hover:shadow-xl overflow-hidden print:hidden"
      >
        <div className="flex flex-col min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {/* Brand */}
          <div className="h-16 px-3.5 flex items-center gap-3 border-b border-[#E5E7EB] shrink-0">
            <NavLink to="/owner/dashboard" className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-[#4CBB17] flex items-center justify-center shrink-0 shadow-sm">
                <LayoutDashboard className="h-4 w-4 text-[#113819]" />
              </div>
              <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
                <SnackExchangeLogo />
              </div>
            </NavLink>
          </div>

          {/* Navigation */}
          <nav className="p-2.5 space-y-1" aria-label="Shop Owner Navigation">
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#6B7280] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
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
                  className={`flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#4CBB17] font-semibold bg-transparent'
                      : 'text-[#64748B] font-medium hover:text-[#4CBB17] hover:bg-gray-50/70'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 truncate">
                    {item.label}
                  </span>
                </NavLink>
              );
            })}
          </nav>

          {/* Collapsible Settings & Controls */}
          <div className="px-2.5 pt-2 pb-3 border-t border-[#E5E7EB]/80 mt-1">
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              title="Settings & Controls"
              className={`w-full flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                settingsOpen
                  ? 'text-[#4CBB17] font-semibold'
                  : 'text-[#64748B] font-medium hover:text-[#4CBB17] hover:bg-gray-50/70'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                  Settings &amp; Controls
                </span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 opacity-0 group-hover:opacity-100 transition-transform duration-150 ${settingsOpen ? 'rotate-180' : ''
                  }`}
              />
            </button>
            {settingsOpen && (
              <div className="hidden group-hover:flex flex-col gap-2 px-1 pt-2 [&>*]:w-full [&_a]:w-full [&_button]:w-full [&>div]:flex-col [&>div]:items-stretch">
                {ownerControls}
                {actions}
              </div>
            )}
          </div>
        </div>

        {/* Bottom User Role + Logout */}
        <div className="p-2.5 border-t border-[#E5E7EB] space-y-2 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] whitespace-nowrap">
            {isPrimaryOwner ? (
              <Crown className="h-4 w-4 text-[#4CBB17] shrink-0" />
            ) : (
              <Eye className="h-4 w-4 text-amber-600 shrink-0" />
            )}
            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 min-w-0 flex-1 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#113819] truncate">
                {user?.name}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${isPrimaryOwner
                    ? 'bg-[#4CBB17] text-[#113819]'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
              >
                {isPrimaryOwner ? 'Owner' : 'View'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl bg-white hover:bg-red-50 border border-[#E5E7EB] hover:border-red-200 text-xs font-semibold text-[#113819] hover:text-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-4 w-4 text-[#EF4444] shrink-0" />
            <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150">
              Logout
            </span>
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Header */}
      <header className="lg:hidden sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur print:hidden shadow-sm">
        <div className="w-full px-4 h-14 flex items-center justify-between gap-3">
          <NavLink to="/owner/dashboard" className="shrink-0">
            <SnackExchangeLogo />
          </NavLink>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#113819] max-w-[110px] truncate">
              {user?.name}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-red-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Shop Owner Mobile Navigation"
          className="border-t border-[#E5E7EB]/80 bg-[#FAFAFC]/90 px-2 py-1 flex items-center overflow-x-auto no-scrollbar"
        >
          <JellyRadio
            items={navItems}
            value={navValue}
            animateValueChange
            onChange={handleNavChange}
            chipColor="#FFFFFF"
            activeColor="#4CBB17"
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
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#113819]">
              {title}
            </h1>
            {description && <p className="text-xs sm:text-sm text-[#6B7280] mt-0.5">{description}</p>}
          </div>
          {actions && (
            <div className="lg:hidden shrink-0 flex flex-wrap items-center gap-2">{actions}</div>
          )}
        </div>

        {children}
      </main>
    </div>
  );
}
