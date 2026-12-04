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
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Trash2,
  TrendingUp,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import CombinedMarketChart from '../../components/charts/CombinedMarketChart';
import ProductImage from '../../components/common/ProductImage';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getOwnerAnalytics, resetDayAnalytics } from '../../services/analytics.service';
import { getMarketOverview } from '../../services/pricing.service';
import { getBeverageColor } from '../../utils/beverageColors';
import {
  applyDropBaseline,
  clearAllDropBaselines,
  formatDemandLabel,
  formatINR,
  formatPlainReason,
  formatPriceChangeLabel,
  formatShortTime,
  formatVolume,
  litresToServings,
  reconcileDroppedItemsWithStock,
} from '../../utils/format';

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

export default function OwnerDashboard() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const {
    socket,
    connected: socketConnected,
    activityFeed,
    clearActivityFeed,
    liveAnalyticsStopped,
    analyticsToggling,
    stopLiveAnalytics,
    startLiveAnalytics,
  } = useSocket();
  const [analytics, setAnalytics] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetTanksToZero, setResetTanksToZero] = useState(false);
  const [resettingDay, setResettingDay] = useState(false);
  const toast = useToast();

  const loadDashboard = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    try {
      const [analyticsRes, overviewRes] = await Promise.all([
        getOwnerAnalytics(),
        getMarketOverview(40),
      ]);
      reconcileDroppedItemsWithStock(analyticsRes.data?.productPerformance || []);
      setAnalytics(analyticsRes.data || null);
      setOverview(overviewRes.data || null);
    } catch (err) {
      if (!silent || showRefreshing) {
        toast.error(err.message);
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
  useFallbackPoll(pollDashboard, 5000, { pollWhilePaused: true });

  // Always sync stock additions/removals and New Day resets even while Live Analytics is stopped
  useEffect(() => {
    if (!socket) return undefined;
    const handleStockSync = () => {
      loadDashboard({ silent: true });
    };
    socket.on('inventoryUpdated', handleStockSync);
    socket.on('shopDataReset', handleStockSync);
    return () => {
      socket.off('inventoryUpdated', handleStockSync);
      socket.off('shopDataReset', handleStockSync);
    };
  }, [socket, loadDashboard]);

  // Live Socket.IO updates (skip when live analytics are stopped)
  useEffect(() => {
    if (!socket || liveAnalyticsStopped) return undefined;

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
    socket.on('shopDataReset', handleInventoryOrOrder);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
      socket.off('inventoryUpdated', handleInventoryOrOrder);
      socket.off('newOrder', handleInventoryOrOrder);
      socket.off('orderStatusUpdated', handleInventoryOrOrder);
      socket.off('shopDataReset', handleInventoryOrOrder);
    };
  }, [socket, liveAnalyticsStopped, loadDashboard]);

  const handleConfirmResetNewDay = async () => {
    setResettingDay(true);
    try {
      await resetDayAnalytics({ resetTanksToZero });
      clearAllDropBaselines();
      clearActivityFeed();
      setResetModalOpen(false);
      setResetTanksToZero(false);
      toast.success('All past analytics, orders & price logs cleared for the new day.');
      await loadDashboard({ silent: false });
    } catch (err) {
      toast.error(err?.message || 'Could not clear data right now.');
    } finally {
      setResettingDay(false);
    }
  };

  const summary = analytics?.summary || {};
  const rawProductPerformance = analytics?.productPerformance || [];
  const productPerformance = useMemo(
    () =>
      rawProductPerformance.map((p) => {
        const eff = applyDropBaseline(p.productId, {
          availableStock: p.availableStock,
          soldStock: p.piecesSold,
          servingSizeMl: p.servingSizeMl,
          tankCapacityLitres: p.tankCapacityLitres,
        });
        return {
          ...p,
          effectivePiecesSold: eff.piecesSold,
          servingMl: eff.servingMl,
          tankLitres: eff.tankLitres,
          needsSetup: eff.needsSetup,
        };
      }),
    [rawProductPerformance]
  );

  const totalServedLitresLabel = useMemo(() => {
    const totalMl = productPerformance.reduce(
      (sum, p) => sum + (p.effectivePiecesSold || 0) * (p.servingMl || 250),
      0
    );
    if (totalMl <= 0) return '0 L';
    if (totalMl < 1000) return `${totalMl} ml`;
    return `${Number((totalMl / 1000).toFixed(3))} L`;
  }, [productPerformance]);

  const totalPiecesSold = useMemo(
    () => productPerformance.reduce((sum, p) => sum + (p.effectivePiecesSold || 0), 0),
    [productPerformance]
  );
  const lowStockHighDemandProducts = useMemo(() => {
    if (liveAnalyticsStopped) return [];
    return productPerformance.filter(
      (p) => p.isLowStock && !p.needsSetup && p.status === 'active'
    );
  }, [productPerformance, liveAnalyticsStopped]);

  // Merge live socket activity feed with initial recentMovements from overview
  const combinedFeed = useMemo(() => {
    if (activityFeed.length > 0) return activityFeed;
    return (overview?.recentMovements || []).map((m) => ({
      id: m._id,
      kind: m.changeType?.includes('BREAK') ? 'priceBreak' : 'price',
      direction: m.delta > 0 ? 'up' : m.delta < 0 ? 'down' : 'neutral',
      delta: Number(m.delta || 0),
      title: `${m.productName}: ${formatINR(m.previousPrice)} → ${formatINR(m.newPrice)}`,
      subtitle:
        formatPlainReason(m.reason) || formatPriceChangeLabel(m.changeType),
      createdAt: m.createdAt,
    }));
  }, [activityFeed, overview]);

  const startPricesByName = useMemo(() => {
    const map = {};
    const series = overview?.combinedSeries || [];
    for (const p of productPerformance) {
      const firstPt = series.find((pt) => typeof pt[p.name] === 'number');
      if (firstPt) {
        map[p.name] = Number(firstPt[p.name]);
      }
    }
    return map;
  }, [overview, productPerformance]);

  const imagesById = useMemo(() => {
    const map = new Map();
    for (const p of overview?.products || []) {
      map.set(String(p._id || p.productId), p.image || '');
    }
    return map;
  }, [overview]);

  const priceUpCount =
    (analytics?.pricingBreakdown?.autoIncreases || 0) +
    (analytics?.pricingBreakdown?.manualIncreases || 0);
  const priceDownCount =
    (analytics?.pricingBreakdown?.autoDecreases || 0) +
    (analytics?.pricingBreakdown?.manualDecreases || 0);

  return (
    <DashboardShell
      title="Live Analytics Dashboard"
      description="Watch live cash collected, soda sold (250 ml servings), drink price moves, tank levels, and orders in real time."
      actions={
        <>
          {isPrimaryOwner && (
            <button
              type="button"
              disabled={analyticsToggling}
              onClick={async () => {
                if (liveAnalyticsStopped) {
                  await startLiveAnalytics();
                } else {
                  await stopLiveAnalytics({ resetPricesToInitial: true });
                }
                await loadDashboard({ silent: true });
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border shadow-sm transition-colors cursor-pointer disabled:opacity-50 ${
                liveAnalyticsStopped
                  ? 'bg-[#22C55E] border-[#22C55E] text-white hover:brightness-95'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
            >
              {liveAnalyticsStopped ? (
                <>
                  <PlayCircle className="h-3.5 w-3.5" />
                  <span>{analyticsToggling ? 'Starting...' : 'Start Live Analytics'}</span>
                </>
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5" />
                  <span>{analyticsToggling ? 'Stopping...' : 'Stop Live Analytics'}</span>
                </>
              )}
            </button>
          )}
          <Link
            to="/owner/live-market"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-bold text-[#1E1B4B] shadow-sm transition-all"
          >
            <Store className="h-3.5 w-3.5 text-[#6D3FE0]" />
            <span>Live Market</span>
          </Link>
          <Link
            to="/owner/tv"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B121E] hover:bg-[#1E293B] text-white text-xs font-bold shadow-sm transition-all"
          >
            <Tv className="h-3.5 w-3.5 text-[#22C55E]" />
            <span>Live TV Display</span>
          </Link>
          <Link
            to="/owner/price-manipulation"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white text-xs font-bold shadow-sm hover:brightness-95 transition-all"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Price &amp; Trigger Manipulation</span>
          </Link>
          {isPrimaryOwner && (
            <button
              type="button"
              disabled={resettingDay}
              onClick={() => {
                setResetTanksToZero(false);
                setResetModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-bold text-[#EF4444] shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>New Day Reset</span>
            </button>
          )}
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

      {liveAnalyticsStopped && (
        <div className="mb-5 rounded-2xl bg-[#F3EEFF] border border-[#6D3FE0]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#6D3FE0] text-white flex items-center justify-center shrink-0">
              <PauseCircle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#1E1B4B]">
                Live Analytics Stopped — New Day Setup Mode
              </p>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Prices stay steady at their starting rate while you fill initial soda Litres.
                Click <strong>Start Live Analytics</strong> when your shop is ready for customers.
              </p>
            </div>
          </div>
          {isPrimaryOwner && (
            <button
              type="button"
              disabled={analyticsToggling}
              onClick={async () => {
                await startLiveAnalytics();
                await loadDashboard({ silent: true });
              }}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#22C55E] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>{analyticsToggling ? 'Starting...' : 'Start Live Analytics'}</span>
            </button>
          )}
        </div>
      )}

      {/* Low Soda Banner */}
      {lowStockHighDemandProducts.length > 0 && (
        <div className="mb-6 rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-amber-950">
                Low Soda Alert ({lowStockHighDemandProducts.length}{' '}
                {lowStockHighDemandProducts.length === 1 ? 'drink' : 'drinks'})
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                These drinks are running low because customers are buying them fast:{' '}
                {lowStockHighDemandProducts
                  .map(
                    (p) =>
                      `${p.name} (${formatVolume(p.availableStock, p.servingMl)} left, ${formatVolume(p.effectivePiecesSold, p.servingMl)} sold)`
                  )
                  .join(' • ')}
              </p>
            </div>
          </div>
          <Link
            to="/owner/inventory"
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
          >
            Refill Soda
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
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Cash Collected Today
                </span>
                <div className="h-8 w-8 rounded-lg bg-emerald-50 text-[#22C55E] flex items-center justify-center">
                  <IndianRupee className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {formatINR(summary.collectedRevenue || 0)}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                From {summary.completedOrders || 0} completed orders
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Cash Waiting at Counter
                </span>
                <div className="h-8 w-8 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#6D3FE0]">
                {formatINR(summary.pendingRevenue || 0)}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {summary.pendingOrders || 0} orders not picked up yet
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Total Soda Sold Today
                </span>
                <div className="h-8 w-8 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center">
                  <Package className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 text-2xl font-extrabold font-mono text-[#1E1B4B]">
                {totalServedLitresLabel}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {totalPiecesSold} cups sold across {summary.totalOrders || 0} orders
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280] uppercase tracking-wider">
                  Price Moves &amp; Tank Alerts
                </span>
                <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-700">
                  <ArrowUpRight className="h-3.5 w-3.5" />
                  {priceUpCount} Went Up
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-xs font-extrabold text-red-700">
                  <ArrowDownRight className="h-3.5 w-3.5" />
                  {priceDownCount} Went Down
                </span>
              </div>
              <p className="mt-2 text-xs font-medium text-[#6B7280]">
                {summary.lowStockCount > 0 ? (
                  <span className="font-bold text-amber-700">
                    {summary.lowStockCount} {summary.lowStockCount === 1 ? 'tank needs' : 'tanks need'} refill
                  </span>
                ) : (
                  <span className="font-semibold text-emerald-700">All soda tanks are healthy</span>
                )}
              </p>
            </div>
          </div>

          {/* Chart + Latest Updates */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">
                    Drink Prices &amp; Movement Today
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    See each drink&apos;s current Rupee price, whether it went up or down, and switch between Price Bars or Time Graph
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F3EEFF] text-[#6D3FE0]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      liveAnalyticsStopped
                        ? 'bg-amber-500'
                        : socketConnected
                          ? 'bg-[#22C55E] animate-pulse'
                          : 'bg-amber-500'
                    }`}
                  />
                  {liveAnalyticsStopped
                    ? 'Analytics Stopped'
                    : socketConnected
                      ? 'Live Updates'
                      : 'Auto Refresh'}
                </span>
              </div>

              <CombinedMarketChart
                products={overview?.products || []}
                combinedSeries={overview?.combinedSeries || []}
                productPerformance={productPerformance}
                liveAnalyticsStopped={liveAnalyticsStopped}
                height={290}
              />
            </div>

            {/* Latest Shop Updates */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#6D3FE0]" />
                  <h2 className="text-base font-bold text-[#1E1B4B]">What Just Happened</h2>
                </div>
                <span className="text-[11px] font-semibold text-[#6B7280]">
                  {combinedFeed.length} updates
                </span>
              </div>

              {combinedFeed.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-center text-xs text-[#6B7280] py-12">
                  New orders, soda refills, and price rises/drops will appear here in plain words.
                </div>
              ) : (
                <div className="flex-1 max-h-[430px] overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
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
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {(item.direction === 'up' || item.direction === 'down') && (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                item.direction === 'up'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {item.direction === 'up' ? 'PRICE UP ▲' : 'PRICE DOWN ▼'}
                            </span>
                          )}
                          {item.subtitle && (
                            <p className="text-[11px] text-[#6B7280] line-clamp-2">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Visual Drink-by-Drink Shop Board */}
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#1E1B4B]">
                  Each Drink Today (Prices, Tank Left &amp; Cash Earned)
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Easy summary card for every drink — see today&apos;s price, how much soda is left in
                  the tank, cups served, and money earned.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Link
                  to="/owner/inventory"
                  className="text-xs font-bold text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline"
                >
                  Refill Tanks →
                </Link>
                <Link
                  to="/owner/price-manipulation"
                  className="text-xs font-bold text-[#6D3FE0] hover:text-[#5B2BD6] hover:underline"
                >
                  Change Prices →
                </Link>
              </div>
            </div>

            {productPerformance.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6B7280] rounded-xl bg-[#FAFAFC] border border-[#E5E7EB]">
                No drinks added yet. Add your first drink in the Drinks page.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {productPerformance.map((item, idx) => {
                  const color = getBeverageColor(item.name, idx);
                  const stepMl = item.servingMl || 250;
                  const fullTankServings = litresToServings(item.tankLitres || 16, stepMl) || 64;
                  const tankPct = Math.min(
                    100,
                    Math.max(0, Math.round(((item.availableStock || 0) / fullTankServings) * 100))
                  );
                  const startPrice = startPricesByName[item.name];
                  const priceDiff =
                    Number.isFinite(startPrice) && startPrice > 0
                      ? Number((item.currentPrice - startPrice).toFixed(2))
                      : 0;
                  const priceRange = Math.max(1, (item.maxPrice || 1) - (item.minPrice || 0));
                  const pricePct = Math.min(
                    100,
                    Math.max(0, Math.round(((item.currentPrice - item.minPrice) / priceRange) * 100))
                  );
                  const isEmpty = !item.needsSetup && item.availableStock <= 0;
                  const isLow = !item.needsSetup && item.isLowStock;

                  return (
                    <div
                      key={item.productId}
                      className="rounded-2xl bg-[#FAFAFC] border border-[#E5E7EB] p-4 flex flex-col justify-between gap-3.5"
                    >
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <ProductImage
                            src={imagesById.get(String(item.productId)) || item.image}
                            alt={item.name}
                            className="h-11 w-11"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: color }}
                              />
                              <h3 className="text-sm font-extrabold text-[#1E1B4B] truncate">
                                {item.name}
                              </h3>
                              {item.status === 'inactive' && (
                                <span className="px-1.5 py-0.5 rounded bg-gray-200 text-[#6B7280] text-[10px] font-semibold">
                                  Hidden
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#6B7280] truncate">{item.category}</p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
                            item.needsSetup || liveAnalyticsStopped
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : DEMAND_BADGE[item.demandState] || DEMAND_BADGE.NORMAL
                          }`}
                        >
                          {item.needsSetup || liveAnalyticsStopped
                            ? 'Paused'
                            : formatDemandLabel(item.demandState)}
                        </span>
                      </div>

                      {/* Price Today + Up/Down Indicator */}
                      <div className="rounded-xl bg-white border border-[#E5E7EB] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                              Price Per {stepMl} ml
                            </span>
                            <p className="text-2xl font-extrabold font-mono text-[#1E1B4B]">
                              {formatINR(item.currentPrice)}
                            </p>
                          </div>

                          {priceDiff > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <ArrowUpRight className="h-3.5 w-3.5" />
                              Up +{formatINR(priceDiff)}
                            </span>
                          ) : priceDiff < 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-red-50 text-red-700 border border-red-200">
                              <ArrowDownRight className="h-3.5 w-3.5" />
                              Down -{formatINR(Math.abs(priceDiff))}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-[#6B7280] border border-[#E5E7EB]">
                              Same price
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pricePct}%`, backgroundColor: color }}
                            />
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[#6B7280]">
                            <span>Lowest {formatINR(item.minPrice)}</span>
                            <span>Highest {formatINR(item.maxPrice)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Tank Remaining Bar */}
                      <div className="rounded-xl bg-white border border-[#E5E7EB] p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#1E1B4B]">Soda Left in Tank</span>
                          <span
                            className={`font-mono font-extrabold ${
                              isEmpty
                                ? 'text-[#EF4444]'
                                : isLow
                                  ? 'text-amber-600'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {item.needsSetup
                              ? 'Needs Setup'
                              : `${formatVolume(item.availableStock, stepMl)} (${item.availableStock || 0} cups)`}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isEmpty
                                ? 'bg-[#EF4444]'
                                : isLow
                                  ? 'bg-amber-500'
                                  : 'bg-[#22C55E]'
                            }`}
                            style={{ width: `${item.needsSetup ? 0 : tankPct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#6B7280]">
                          <span>
                            {isEmpty
                              ? 'Empty! Refill needed'
                              : isLow
                                ? 'Running low — refill soon'
                                : 'Tank level healthy'}
                          </span>
                          <span className="font-mono">{tankPct}% of {item.tankLitres || 16} L tank</span>
                        </div>
                      </div>

                      {/* Sales & Money Earned */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-white border border-[#E5E7EB] px-3 py-2">
                          <span className="text-[10px] font-bold uppercase text-[#6B7280]">
                            Sold Today
                          </span>
                          <p className="text-sm font-extrabold font-mono text-[#1E1B4B]">
                            {item.effectivePiecesSold} cups
                          </p>
                          <span className="text-[10px] font-mono text-[#6B7280]">
                            {formatVolume(item.effectivePiecesSold, stepMl)}
                          </span>
                        </div>
                        <div className="rounded-xl bg-white border border-[#E5E7EB] px-3 py-2">
                          <span className="text-[10px] font-bold uppercase text-[#6B7280]">
                            Money Earned
                          </span>
                          <p className="text-sm font-extrabold font-mono text-[#22C55E]">
                            {formatINR(item.revenue)}
                          </p>
                          <span className="text-[10px] text-[#6B7280]">Today&apos;s sales</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {resetModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-red-50 text-[#EF4444] border border-red-200 flex items-center justify-center">
                  <RotateCcw className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#1E1B4B]">
                    Start New Day (Clear All Data)
                  </h3>
                  <p className="text-[11px] text-[#6B7280]">
                    Resets analytics dashboard to zero for fresh daily tracking
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resettingDay}
                onClick={() => setResetModalOpen(false)}
                className="p-1.5 rounded-lg text-[#6B7280] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-red-50/70 border border-red-200 p-3.5 text-xs text-[#1E1B4B] space-y-1.5">
                <p className="font-bold text-[#EF4444]">This will permanently delete:</p>
                <ul className="list-disc pl-4 space-y-1 text-[#4B5563]">
                  <li>All past orders, bills, and revenue totals (Cash Collected &amp; Held)</li>
                  <li>All Live Analytics charts, Up/Down move counts, and activity feed</li>
                  <li>Yesterday&apos;s Served, Held, Wasted, and Spoiled soda counters</li>
                </ul>
                <p className="pt-1 text-[11px] text-[#6B7280]">
                  Your Drinks menu, photos, price rules, and team accounts stay safe, and drink
                  prices reset to their starting rate.
                </p>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={resetTanksToZero}
                  onChange={(e) => setResetTanksToZero(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#EF4444] cursor-pointer"
                />
                <span>Also empty all remaining soda tanks to 0 L (refill from scratch)</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  disabled={resettingDay}
                  onClick={() => setResetModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#1E1B4B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={resettingDay}
                  onClick={handleConfirmResetNewDay}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EF4444] hover:brightness-95 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{resettingDay ? 'Clearing Data...' : 'Yes, Clear All & Start New Day'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
