import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  IndianRupee,
  Package,
  ShoppingBag,
  SlidersHorizontal,
  TrendingUp,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import CombinedMarketChart from '../../components/charts/CombinedMarketChart';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { getOwnerAnalytics } from '../../services/analytics.service';
import { getMarketOverview } from '../../services/pricing.service';
import { formatINR, formatShortTime } from '../../utils/format';

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

export default function OwnerDashboard() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const { socket, connected: socketConnected, activityFeed } = useSocket();
  const [analytics, setAnalytics] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    setError('');
    try {
      const [analyticsRes, overviewRes] = await Promise.all([
        getOwnerAnalytics(),
        getMarketOverview(40),
      ]);
      setAnalytics(analyticsRes.data || null);
      setOverview(overviewRes.data || null);
    } catch (err) {
      if (!silent || showRefreshing) {
        setError(err.message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const pollDashboard = useCallback(() => {
    loadDashboard({ silent: true });
  }, [loadDashboard]);
  useFallbackPoll(pollDashboard, 15000);

  // Live Socket.IO updates
  useEffect(() => {
    if (!socket) return undefined;

    const handlePriceUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;
        const nextProducts = (prev.products || []).map((p) =>
          p._id === payload.productId
            ? {
                ...p,
                currentPrice: payload.newPrice,
                delta: payload.delta,
                direction: payload.direction,
                demandState: payload.demandState || p.demandState,
              }
            : p
        );

        const lastPoint = prev.combinedSeries?.[prev.combinedSeries.length - 1] || {};
        const dt = new Date(payload.createdAt || Date.now());
        const nextPoint = {
          ...lastPoint,
          timestamp: dt.toISOString(),
          time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          fullTime: dt.toLocaleString('en-IN'),
          [payload.name]: payload.newPrice,
        };

        return {
          ...prev,
          products: nextProducts,
          combinedSeries: [...(prev.combinedSeries || []), nextPoint].slice(-45),
        };
      });

      setAnalytics((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          productPerformance: (prev.productPerformance || []).map((p) =>
            String(p.productId) === String(payload.productId)
              ? {
                  ...p,
                  currentPrice: payload.newPrice,
                  demandState: payload.demandState || p.demandState,
                }
              : p
          ),
        };
      });
    };

    const handleInventoryOrOrder = () => {
      loadDashboard({ silent: true });
    };

    const handleDemandUpdated = (payload) => {
      setAnalytics((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          productPerformance: (prev.productPerformance || []).map((p) =>
            String(p.productId) === String(payload.productId)
              ? {
                  ...p,
                  demandState: payload.demandState,
                  availableStock: payload.availableInventory ?? p.availableStock,
                  piecesSold: payload.piecesSold ?? p.piecesSold,
                }
              : p
          ),
        };
      });
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('priceBreakTriggered', handlePriceUpdated);
    socket.on('demandUpdated', handleDemandUpdated);
    socket.on('inventoryUpdated', handleInventoryOrOrder);
    socket.on('newOrder', handleInventoryOrOrder);
    socket.on('orderStatusUpdated', handleInventoryOrOrder);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
      socket.off('inventoryUpdated', handleInventoryOrOrder);
      socket.off('newOrder', handleInventoryOrOrder);
      socket.off('orderStatusUpdated', handleInventoryOrOrder);
    };
  }, [socket, loadDashboard]);

  const summary = analytics?.summary || {};
  const productPerformance = analytics?.productPerformance || [];
  const totalPiecesSold = useMemo(
    () => productPerformance.reduce((sum, p) => sum + (p.piecesSold || 0), 0),
    [productPerformance]
  );
  const lowStockHighDemandProducts = useMemo(
    () => productPerformance.filter((p) => p.isLowStock && p.status === 'active'),
    [productPerformance]
  );

  // Merge live socket activity feed with initial recentMovements from overview
  const combinedFeed = useMemo(() => {
    if (activityFeed.length > 0) return activityFeed;
    return (overview?.recentMovements || []).map((m) => ({
      id: m._id,
      kind: m.changeType?.includes('BREAK') ? 'priceBreak' : 'price',
      direction: m.delta > 0 ? 'up' : m.delta < 0 ? 'down' : 'neutral',
      title: `${m.productName}: ${formatINR(m.previousPrice)} → ${formatINR(m.newPrice)}`,
      subtitle: m.reason || m.changeType,
      createdAt: m.createdAt,
    }));
  }, [activityFeed, overview]);

  return (
    <DashboardShell
      title="Shop Owner Command Center"
      description="Monitor revenue, bottle demand, live pricing curves, and incoming counter orders in real time."
      actions={
        <>
          <Link
            to="/owner/pricing"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white text-xs font-bold shadow-sm hover:brightness-95 transition-all"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Pricing &amp; Break Console</span>
          </Link>
          <RefreshButton
            refreshing={refreshing}
            onClick={async () => {
              await Promise.all([
                loadDashboard({ silent: true, showRefreshing: true }),
                refreshUser(),
              ]);
            }}
            label="Refresh"
            activeLabel="Refreshing..."
          />
        </>
      }
    >
      {!isPrimaryOwner && <ViewOnlyBanner />}

      {error && (
        <div className="mb-5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* Low Stock = High Demand Alert Banner */}
      {lowStockHighDemandProducts.length > 0 && (
        <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-950">
                Low Stock = High Demand Alert ({lowStockHighDemandProducts.length}{' '}
                {lowStockHighDemandProducts.length === 1 ? 'beverage' : 'beverages'})
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Low available bottle counts reflect high pieces sold and automatically classify demand
                as <span className="font-bold">HIGH</span>:{' '}
                {lowStockHighDemandProducts
                  .map((p) => `${p.name} (${p.availableStock} left, ${p.piecesSold} sold)`)
                  .join(' • ')}
              </p>
            </div>
          </div>
          <Link
            to="/owner/inventory"
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
          >
            Replenish Stock
          </Link>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Collected Revenue
                </span>
                <div className="h-8 w-8 rounded-lg bg-emerald-50 text-[#22C55E] flex items-center justify-center">
                  <IndianRupee className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {formatINR(summary.collectedRevenue || 0)}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                From {summary.completedOrders || 0} completed counter pickups
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Pending Revenue
                </span>
                <div className="h-8 w-8 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#6D3FE0]">
                {formatINR(summary.pendingRevenue || 0)}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {summary.pendingOrders || 0} orders awaiting counter collection
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Total Bottles Sold
                </span>
                <div className="h-8 w-8 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {totalPiecesSold}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {summary.totalBottlesOrdered || 0} total bottles ordered across {summary.totalOrders || 0} bills
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Engine &amp; Alerts
                </span>
                <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {analytics?.pricingBreakdown?.priceBreaks || 0} Breaks
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                +{analytics?.pricingBreakdown?.autoIncreases || 0} auto surges •{' '}
                {summary.lowStockCount || 0} low-stock alerts
              </p>
            </div>
          </div>

          {/* Chart + Live Activity Feed */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">
                    Live Multi-Beverage Exchange Chart
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Real-time price trajectory across all active drinks
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F3EEFF] text-[#6D3FE0]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      socketConnected ? 'bg-[#22C55E] animate-pulse' : 'bg-amber-500'
                    }`}
                  />
                  {socketConnected ? 'Streaming' : 'Polling'}
                </span>
              </div>

              <CombinedMarketChart
                products={overview?.products || []}
                combinedSeries={overview?.combinedSeries || []}
                height={320}
              />
            </div>

            {/* Live Activity Feed */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#6D3FE0]" />
                  <h2 className="text-base font-bold text-[#1E1B4B]">Live Activity Feed</h2>
                </div>
                <span className="text-[11px] font-semibold text-[#6B7280]">
                  {combinedFeed.length} events
                </span>
              </div>

              {combinedFeed.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-center text-xs text-[#6B7280] py-12">
                  Waiting for live order, inventory, or price events...
                </div>
              ) : (
                <div className="flex-1 max-h-[340px] overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
                  {combinedFeed.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3 flex items-start gap-2.5"
                    >
                      <div
                        className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          item.kind === 'order' || item.kind === 'orderStatus'
                            ? 'bg-[#F3EEFF] text-[#6D3FE0]'
                            : item.kind === 'priceBreak'
                              ? 'bg-amber-50 text-amber-600'
                              : item.direction === 'up'
                                ? 'bg-emerald-50 text-[#22C55E]'
                                : item.direction === 'down'
                                  ? 'bg-red-50 text-[#EF4444]'
                                  : 'bg-gray-100 text-[#6B7280]'
                        }`}
                      >
                        {item.kind === 'order' || item.kind === 'orderStatus' ? (
                          <ShoppingBag className="h-3.5 w-3.5" />
                        ) : item.kind === 'priceBreak' ? (
                          <Zap className="h-3.5 w-3.5" />
                        ) : item.direction === 'up' ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : item.direction === 'down' ? (
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        ) : (
                          <Activity className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[#1E1B4B] truncate">{item.title}</p>
                          <span className="text-[10px] font-mono text-[#6B7280] shrink-0">
                            {formatShortTime(item.createdAt)}
                          </span>
                        </div>
                        {item.subtitle && (
                          <p className="text-[11px] text-[#6B7280] mt-0.5 line-clamp-2">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Per-Beverage Performance Snapshot */}
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#1E1B4B]">
                  Beverage Market Performance
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Current price bounds, stock vs pieces sold, demand state, and order revenue
                </p>
              </div>
              <Link
                to="/owner/orders"
                className="text-xs font-bold text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline"
              >
                Open Counter Orders →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                    <th className="py-2.5 pr-4">Beverage</th>
                    <th className="py-2.5 px-3">Live Price</th>
                    <th className="py-2.5 px-3">Bounds</th>
                    <th className="py-2.5 px-3">Demand</th>
                    <th className="py-2.5 px-3">Available</th>
                    <th className="py-2.5 px-3">Pieces Sold</th>
                    <th className="py-2.5 pl-3 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB] text-xs">
                  {productPerformance.map((item) => (
                    <tr key={item.productId} className="hover:bg-[#FAFAFC]">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#1E1B4B]">{item.name}</span>
                          {item.status === 'inactive' && (
                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-[#6B7280] text-[10px] font-semibold">
                              Inactive
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#6B7280]">{item.category}</span>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-[#1E1B4B]">
                        {formatINR(item.currentPrice)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#6B7280]">
                        {formatINR(item.minPrice)} – {formatINR(item.maxPrice)}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            DEMAND_BADGE[item.demandState] || DEMAND_BADGE.NORMAL
                          }`}
                        >
                          {item.demandState}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold">
                        <span
                          className={
                            item.isLowStock ? 'text-[#EF4444] font-bold' : 'text-[#1E1B4B]'
                          }
                        >
                          {item.availableStock}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-[#1E1B4B]">
                        {item.piecesSold}
                      </td>
                      <td className="py-3 pl-3 text-right font-mono font-bold text-[#22C55E]">
                        {formatINR(item.revenue)}
                      </td>
                    </tr>
                  ))}
                  {productPerformance.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#6B7280]">
                        No beverages found yet. Add your first drink in Products Manager.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
