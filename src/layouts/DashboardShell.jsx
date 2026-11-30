import {
  Activity,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
  SlidersHorizontal,
  UserCircle,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import SnackExchangeLogo from '../components/common/SnackExchangeLogo';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';

const OWNER_NAV_LINKS = [
  { label: 'Dashboard', to: '/owner/dashboard', icon: LayoutDashboard },
  { label: 'Products', to: '/owner/products', icon: Package },
  { label: 'Pricing & Breaks', to: '/owner/pricing', icon: SlidersHorizontal },
  { label: 'Inventory', to: '/owner/inventory', icon: Boxes },
  { label: 'Orders', to: '/owner/orders', icon: ClipboardList, showOrderBadge: true },
  { label: 'Profile', to: '/owner/profile', icon: UserCircle },
];

export default function DashboardShell({ title, description, actions = null, children }) {
  const { user, logout } = useAuth();
  const { connected: socketConnected, newOrderCount } = useSocket();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F8F7FC] text-[#1E1B4B] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur print:hidden">
        <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <NavLink to="/owner/dashboard" className="shrink-0">
              <SnackExchangeLogo />
            </NavLink>

            <nav className="hidden lg:flex items-center gap-1">
              {OWNER_NAV_LINKS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#F3EEFF] text-[#6D3FE0] border border-[#6D3FE0]/25'
                          : 'text-[#6B7280] hover:text-[#1E1B4B] hover:bg-gray-100'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                    {item.showOrderBadge && newOrderCount > 0 && (
                      <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-[#6D3FE0] text-white">
                        {newOrderCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB]">
              <span className="text-xs font-semibold text-[#1E1B4B]">{user?.name}</span>
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#F3EEFF] text-[#6D3FE0]">
                {user?.role || 'owner'}
              </span>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                socketConnected
                  ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
              title={
                socketConnected
                  ? 'Connected to owner:shop and market:public Socket.IO rooms'
                  : 'Connecting to live Socket.IO stream...'
              }
            >
              <Activity className="h-3.5 w-3.5" />
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-[#22C55E] animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span className="hidden sm:inline">{socketConnected ? 'Live Sync' : 'Connecting'}</span>
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-[#E5E7EB] hover:border-red-200 text-xs font-semibold text-[#1E1B4B] hover:text-[#EF4444] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 text-[#EF4444]" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Tablet & Mobile Navigation */}
        <div className="lg:hidden border-t border-[#E5E7EB] px-4 py-2 flex items-center gap-2 overflow-x-auto bg-white">
          {OWNER_NAV_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    isActive
                      ? 'bg-[#F3EEFF] text-[#6D3FE0] border border-[#6D3FE0]/25'
                      : 'text-[#6B7280] bg-gray-50'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.showOrderBadge && newOrderCount > 0 && (
                  <span className="px-1.5 rounded-full text-[10px] font-mono font-bold bg-[#6D3FE0] text-white">
                    {newOrderCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </div>
      </header>

      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 print:hidden">
          <div>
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
