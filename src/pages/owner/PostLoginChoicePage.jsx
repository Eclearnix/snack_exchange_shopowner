import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Boxes,
  ClipboardList,
  Crown,
  Eye,
  LogOut,
  Package,
  PlayCircle,
  SlidersHorizontal,
  Store,
  Tv,
} from 'lucide-react';
import SnackExchangeLogo from '../../components/common/SnackExchangeLogo';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';

const QUICK_ROUTES = [
  {
    to: '/owner/live-market',
    title: 'Live Market Board',
    description: 'Watch live soda prices on a counter display board just like customers see.',
    icon: Store,
    iconBg: 'bg-violet-50 text-[#6D3FE0] border-[#6D3FE0]/25',
  },
  {
    to: '/owner/inventory',
    title: 'Soda Stock & Refill',
    description: 'Fill morning Litres, drop old tank readings, and check low warnings.',
    icon: Boxes,
    iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    to: '/owner/price-manipulation',
    title: 'Price & Trigger Manipulation',
    description: 'Raise or lower drink prices by hand or set auto-raise counts.',
    icon: SlidersHorizontal,
    iconBg: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  },
  {
    to: '/owner/orders',
    title: 'Customer Orders',
    description: 'Watch new customer orders and mark counter pickups paid & ready.',
    icon: ClipboardList,
    iconBg: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    to: '/owner/products',
    title: 'Drinks Menu',
    description: 'Add new sodas, upload drink photos, or hide a drink from customers.',
    icon: Package,
    iconBg: 'bg-blue-50 text-blue-700 border-blue-200',
  },
];

export default function PostLoginChoicePage() {
  const {
    user,
    isPrimaryOwner,
    logout,
    dismissPostLoginMenu,
    autoOpenLiveDashboard,
    setAutoOpenLiveDashboard,
  } = useAuth();
  const {
    connected: socketConnected,
    liveAnalyticsStopped,
    analyticsToggling,
    startLiveAnalytics,
  } = useSocket();
  const navigate = useNavigate();

  const goToRoute = (target) => {
    dismissPostLoginMenu();
    navigate(target, { replace: true });
  };

  const handleStartAndOpenDashboard = async () => {
    const ok = await startLiveAnalytics();
    if (ok !== false) {
      goToRoute('/owner/dashboard');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] text-[#1E1B4B] flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[#E5E7EB] bg-white/95 backdrop-blur shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <SnackExchangeLogo badge="Owner" />

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB]">
              <span className="text-xs font-semibold text-[#1E1B4B] max-w-[160px] truncate">
                {user?.name}
              </span>
              {isPrimaryOwner ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#6D3FE0] text-white">
                  <Crown className="h-3 w-3" />
                  Main Owner
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
                  <Eye className="h-3 w-3" />
                  View Only
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-red-50 border border-[#E5E7EB] hover:border-red-200 text-xs font-semibold text-[#1E1B4B] hover:text-[#EF4444] transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-[#EF4444]" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Post-Login Hub */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0]">
            Signed In Successfully
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1E1B4B]">
            Welcome back{user?.name ? `, ${user.name}` : ''}!
          </h1>
          <p className="text-sm text-[#6B7280]">
            Choose whether you want to open the Live Analytics Dashboard right away or jump to
            stock, pricing, or orders.
          </p>
        </div>

        {/* Featured Primary Option: See Live Analytics Dashboard */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#5B2BD6] via-[#6D3FE0] to-[#7C4DFF] text-white p-6 sm:p-8 shadow-xl shadow-[#6D3FE0]/20">
          <div
            className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-white/10 blur-2xl pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    liveAnalyticsStopped
                      ? 'bg-amber-300'
                      : socketConnected
                        ? 'bg-[#22C55E] animate-pulse'
                        : 'bg-emerald-300'
                  }`}
                />
                <Activity className="h-3.5 w-3.5" />
                <span>
                  {liveAnalyticsStopped
                    ? 'Live Analytics Currently Paused'
                    : 'Live Analytics Active'}
                </span>
              </div>

              <div className="flex items-start gap-3.5">
                <div className="h-12 w-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <BarChart3 className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                    Live Analytics Dashboard
                  </h2>
                  <p className="mt-1 text-sm text-white/85 leading-relaxed">
                    Watch live drink prices, price up/down bars, soda tank Litres remaining, cash
                    collected today, and instant customer orders on one easy screen.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
              {liveAnalyticsStopped && isPrimaryOwner ? (
                <>
                  <button
                    type="button"
                    disabled={analyticsToggling}
                    onClick={handleStartAndOpenDashboard}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#22C55E] hover:brightness-95 text-white text-sm font-extrabold shadow-lg cursor-pointer disabled:opacity-60"
                  >
                    <PlayCircle className="h-4 w-4" />
                    <span>
                      {analyticsToggling
                        ? 'Starting Live Analytics...'
                        : 'Start Live Analytics & View Dashboard'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => goToRoute('/owner/dashboard')}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold cursor-pointer"
                  >
                    <span>See Dashboard (Keep Paused)</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => goToRoute('/owner/dashboard')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white text-[#5B2BD6] hover:bg-[#F3EEFF] text-sm font-extrabold shadow-lg transition-colors cursor-pointer"
                >
                  <span>See Live Analytics Dashboard</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => goToRoute('/owner/live-market')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Store className="h-3.5 w-3.5" />
                <span>See Live Market Board</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => goToRoute('/owner/tv')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B121E] hover:bg-[#1E293B] border border-white/20 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Tv className="h-3.5 w-3.5 text-[#22C55E]" />
                <span>Open Live TV Analytics Display</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Other Shop Workspace Shortcuts */}
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B7280]">
            Or Go Straight To
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {QUICK_ROUTES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => goToRoute(item.to)}
                  className="group text-left rounded-2xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0]/45 hover:shadow-md p-4 transition-all cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    <div
                      className={`h-10 w-10 rounded-xl border flex items-center justify-center ${item.iconBg}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-[#1E1B4B] group-hover:text-[#6D3FE0] transition-colors">
                        {item.title}
                      </h4>
                      <p className="mt-1 text-xs text-[#6B7280] leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6D3FE0]">
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Skip Option Preference */}
        <div className="pt-2 flex items-center justify-between flex-wrap gap-3">
          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-[#6B7280] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoOpenLiveDashboard}
              onChange={(e) => setAutoOpenLiveDashboard(e.target.checked)}
              className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
            />
            <span>Always open Live Analytics Dashboard automatically after login</span>
          </label>
        </div>
      </main>
    </div>
  );
}
