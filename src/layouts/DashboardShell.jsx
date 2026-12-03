import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Boxes,
  Crown,
  Eye,
  LayoutDashboard,
  Lock,
  LogOut,
  Moon,
  Package,
  PauseCircle,
  PlayCircle,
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
  { label: 'Drinks', to: '/owner/products', icon: Package },
  { label: 'Price & Trigger Manipulation', to: '/owner/price-manipulation', icon: SlidersHorizontal },
  { label: 'Soda Stock', to: '/owner/inventory', icon: Boxes },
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

  return (
    <div className="min-h-screen bg-[#F8F7FC] text-[#1E1B4B] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur print:hidden shadow-sm">
        {/* Top Brand & Status Bar */}
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <NavLink to="/owner/dashboard" className="shrink-0">
            <SnackExchangeLogo />
          </NavLink>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB]">
              <span className="text-xs font-semibold text-[#1E1B4B] max-w-[140px] truncate">
                {user?.name}
              </span>
              {isPrimaryOwner ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#6D3FE0] text-white whitespace-nowrap">
                  <Crown className="h-3 w-3" />
                  Main Owner
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                  <Eye className="h-3 w-3" />
                  View Only
                </span>
              )}
            </div>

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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${
                  liveAnalyticsStopped
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                    : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                }`}
              >
                {liveAnalyticsStopped ? (
                  <>
                    <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden md:inline">
                      {analyticsToggling ? 'Starting...' : 'Start Live Analytics'}
                    </span>
                  </>
                ) : (
                  <>
                    <PauseCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden md:inline">
                      {analyticsToggling ? 'Stopping...' : 'Stop Live Analytics'}
                    </span>
                  </>
                )}
              </button>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap ${
                  liveAnalyticsStopped
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : socketConnected
                      ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                <Activity className="h-3.5 w-3.5 shrink-0" />
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    liveAnalyticsStopped
                      ? 'bg-amber-500'
                      : socketConnected
                        ? 'bg-[#22C55E] animate-pulse'
                        : 'bg-amber-500'
                  }`}
                />
                <span className="hidden md:inline">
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
                title={
                  allowCounterProductManipulation
                    ? 'Counter Person can currently view & manage Drinks. Click to turn OFF.'
                    : 'Counter Person drink management is OFF. Click to enable on Counter Portal.'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer disabled:opacity-60 ${
                  allowCounterProductManipulation
                    ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/40 hover:bg-[#EAE1FF]'
                    : 'bg-white text-[#6B7280] border-[#E5E7EB] hover:border-[#6D3FE0]/40 hover:text-[#1E1B4B]'
                }`}
              >
                {allowCounterProductManipulation ? (
                  <>
                    <Unlock className="h-3.5 w-3.5 shrink-0 text-[#6D3FE0]" />
                    <span className="hidden lg:inline">
                      {counterAccessToggling ? 'Updating...' : 'Counter Drinks: ON'}
                    </span>
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden lg:inline">
                      {counterAccessToggling ? 'Updating...' : 'Counter Drinks: OFF'}
                    </span>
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
              title={
                isDayMode
                  ? 'TV Display is in Day Mode. Click to switch to Night Mode.'
                  : 'TV Display is in Night Mode. Click to switch to Day Mode.'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition-colors cursor-pointer ${
                isDayMode
                  ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                  : 'bg-[#0B121E] text-white border-[#1E293B] hover:bg-[#1E293B]'
              }`}
            >
              {isDayMode ? (
                <>
                  <Sun className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span className="hidden lg:inline">TV: Day Mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span className="hidden lg:inline">TV: Night Mode</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-red-50 border border-[#E5E7EB] hover:border-red-200 text-xs font-semibold text-[#1E1B4B] hover:text-[#EF4444] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 text-[#EF4444] shrink-0" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Dedicated Full-Width Navigation Strip (never overlaps top bar controls) */}
        <nav
          aria-label="Shop Owner Navigation"
          className="border-t border-[#E5E7EB]/80 bg-[#FAFAFC]/90 px-1 sm:px-3 lg:px-5 py-1 flex items-center overflow-x-auto no-scrollbar"
        >
          <JellyRadio
            items={navItems}
            value={navValue}
            animateValueChange
            onChange={handleNavChange}
            chipColor="#FFFFFF"
            activeColor="#6D3FE0"
            textColor="#4B5563"
            activeTextColor="#FFFFFF"
            size="md"
            gap={8}
            radius={12}
            swell={0.12}
            barge={4}
            shrink={0.04}
            jelly={1.1}
            bounce={0.26}
            stagger={20}
            stiffness={560}
            ariaLabel="Shop Owner Navigation"
          />
        </nav>
      </header>

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 print:hidden">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1E1B4B]">{title}</h1>
            {description && <p className="text-sm text-[#6B7280] mt-1">{description}</p>}
          </div>
          {actions && <div className="shrink-0 flex flex-wrap items-center gap-2">{actions}</div>}
        </div>

        {children}
      </main>
    </div>
  );
}
