import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Clock,
  ExternalLink,
  IndianRupee,
  Maximize2,
  Minimize2,
  Package,
  PauseCircle,
  PlayCircle,
  SlidersHorizontal,
  Store,
  TrendingUp,
  Tv,
  Zap,
} from 'lucide-react';
import CombinedMarketChart from '../../components/charts/CombinedMarketChart';
import ProductCardBackground from '../../components/common/ProductCardBackground';
import ProductImage from '../../components/common/ProductImage';
import RefreshButton from '../../components/common/RefreshButton';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import DashboardShell from '../../layouts/DashboardShell';
import { getOwnerAnalytics } from '../../services/analytics.service';
import { getMarketOverview, getOwnerPricing } from '../../services/pricing.service';
import { getBeverageColor } from '../../utils/beverageColors';
import {
  applyDropBaseline,
  formatDemandLabel,
  formatINR,
  formatPlainReason,
  formatPriceChangeLabel,
  formatShortTime,
  formatVolume,
  reconcileDroppedItemsWithStock,
} from '../../utils/format';

const CUSTOMER_PORTAL_URL = (
  import.meta.env.VITE_CUSTOMER_PORTAL_URL || 'http://localhost:5173'
).replace(/\/+$/, '');

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

export default function LiveMarketPage() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const {
    socket,
    connected: socketConnected,
    activityFeed,
    liveAnalyticsStopped,
    analyticsToggling,
    stopLiveAnalytics,
    startLiveAnalytics,
  } = useSocket();
  const toast = useToast();

  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [pricingItems, setPricingItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [displayMode, setDisplayMode] = useState(false);

  const loadLiveMarket = useCallback(
    async ({ silent = false, showRefreshing = false } = {}) => {
      if (!silent) setLoading(true);
      else if (showRefreshing) setRefreshing(true);
      try {
        const [overviewRes, pricingRes, analyticsRes] = await Promise.all([
          getMarketOverview(40),
          getOwnerPricing(),
          getOwnerAnalytics(),
        ]);
        setOverview(overviewRes.data || null);
        reconcileDroppedItemsWithStock(analyticsRes.data?.productPerformance || []);
        setPricingItems(pricingRes.data?.items || []);
        setAnalytics(analyticsRes.data || null);
      } catch (err) {
        if (!silent || showRefreshing) {
          toast.error(formatPlainReason(err.message));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadLiveMarket();
  }, [loadLiveMarket]);

  const pollMarket = useCallback(() => {
    loadLiveMarket({ silent: true });
  }, [loadLiveMarket]);
  useFallbackPoll(pollMarket, 5000, { pollWhilePaused: true });

  // Always sync stock refills/removals and resets even while Live Analytics is stopped
  useEffect(() => {
    if (!socket) return undefined;
    const handleStockSync = () => {
      loadLiveMarket({ silent: true });
    };
    socket.on('inventoryUpdated', handleStockSync);
    socket.on('shopDataReset', handleStockSync);
    return () => {
      socket.off('inventoryUpdated', handleStockSync);
      socket.off('shopDataReset', handleStockSync);
    };
  }, [socket, loadLiveMarket]);

  // Sync fullscreen exit if user presses Esc
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setDisplayMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Real-time Socket.IO market updates
  useEffect(() => {
    if (!socket || liveAnalyticsStopped) return undefined;

    const handlePrice = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;
        const nextProducts = (prev.products || []).map((p) =>
          String(p._id || p.productId) === String(payload.productId)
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

      setPricingItems((prev) =>
        prev.map((entry) =>
          String(entry.product?._id) === String(payload.productId)
            ? {
                ...entry,
                product: {
                  ...entry.product,
                  currentPrice: payload.newPrice,
                  demandState: payload.demandState || entry.product?.demandState,
                },
              }
            : entry
        )
      );
    };

    const handleDemandOrInventory = () => {
      loadLiveMarket({ silent: true });
    };

    socket.on('priceUpdated', handlePrice);
    socket.on('priceBreakTriggered', handlePrice);
    socket.on('demandUpdated', handleDemandOrInventory);
    socket.on('inventoryUpdated', handleDemandOrInventory);
    socket.on('newOrder', handleDemandOrInventory);
    socket.on('shopDataReset', handleDemandOrInventory);

    return () => {
      socket.off('priceUpdated', handlePrice);
      socket.off('priceBreakTriggered', handlePrice);
      socket.off('demandUpdated', handleDemandOrInventory);
      socket.off('inventoryUpdated', handleDemandOrInventory);
      socket.off('newOrder', handleDemandOrInventory);
      socket.off('shopDataReset', handleDemandOrInventory);
    };
  }, [socket, liveAnalyticsStopped, loadLiveMarket]);

  const toggleDisplayMode = async () => {
    const next = !displayMode;
    setDisplayMode(next);
    try {
      if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Fallback to in-page display mode if browser blocks Fullscreen API
    }
  };

  const startPricesByName = useMemo(() => {
    const map = {};
    const series = overview?.combinedSeries || [];
    for (const product of overview?.products || []) {
      const firstPt = series.find((pt) => typeof pt[product.name] === 'number');
      if (firstPt) {
        map[product.name] = Number(firstPt[product.name]);
      }
    }
    return map;
  }, [overview]);

  const perfById = useMemo(() => {
    const map = new Map();
    for (const p of analytics?.productPerformance || []) {
      const eff = applyDropBaseline(p.productId, {
        availableStock: p.availableStock,
        soldStock: p.piecesSold,
      });
      map.set(String(p.productId), {
        ...p,
        effectivePiecesSold: eff.piecesSold,
        servingMl: eff.servingMl,
      });
    }
    return map;
  }, [analytics]);

  const analyticsSummary = analytics?.summary || {};
  const priceUpCount =
    (analytics?.pricingBreakdown?.autoIncreases || 0) +
    (analytics?.pricingBreakdown?.manualIncreases || 0);
  const priceDownCount =
    (analytics?.pricingBreakdown?.autoDecreases || 0) +
    (analytics?.pricingBreakdown?.manualDecreases || 0);
  const totalPiecesSold = useMemo(
    () => Array.from(perfById.values()).reduce((sum, p) => sum + (p.effectivePiecesSold || 0), 0),
    [perfById]
  );
  const totalServedLabel = useMemo(() => {
    const totalMl = Array.from(perfById.values()).reduce(
      (sum, p) => sum + (p.effectivePiecesSold || 0) * (p.servingMl || 250),
      0
    );
    if (totalMl <= 0) return '0 L';
    if (totalMl < 1000) return `${totalMl} ml`;
    return `${Number((totalMl / 1000).toFixed(3))} L`;
  }, [perfById]);

  const marketCards = useMemo(() => {
    const sourceList = pricingItems.length
      ? pricingItems
      : (overview?.products || []).map((p) => ({
          product: p,
          config: {},
          inventory: {},
        }));

    return sourceList
      .filter((entry) => entry.product && entry.product.status !== 'inactive')
      .map((entry, idx) => {
        const product = entry.product;
        const cfg = entry.config || {};
        const pid = String(product._id || product.productId || product.name);
        const perf = perfById.get(pid);
        const inv = applyDropBaseline(product._id || product.productId, entry.inventory || {});
        const color = getBeverageColor(product.name, idx);
        const currentPrice = Number(product.currentPrice ?? 0);
        const minPrice = Number(cfg.minPrice ?? product.minPrice ?? currentPrice);
        const maxPrice = Number(cfg.maxPrice ?? product.maxPrice ?? currentPrice);
        const startPrice =
          startPricesByName[product.name] ?? Number(cfg.initialPrice ?? product.minPrice ?? currentPrice);
        const changeToday = Number.isFinite(startPrice)
          ? Number((currentPrice - startPrice).toFixed(2))
          : 0;
        const range = Math.max(1, maxPrice - minPrice);
        const rangePct = Math.min(100, Math.max(0, Math.round(((currentPrice - minPrice) / range) * 100)));
        const stepMl = inv.servingMl || 250;
        const isOut = !inv.needsSetup && inv.availableStock <= 0;
        const isLow = !inv.needsSetup && !isOut && inv.availableStock <= inv.lowStockThreshold;

        return {
          id: pid,
          name: product.name,
          category: product.category || 'Fresh Soda',
          image: product.image || '',
          color,
          currentPrice,
          minPrice,
          maxPrice,
          startPrice,
          changeToday,
          rangePct,
          demandState: product.demandState || 'NORMAL',
          needsSetup: inv.needsSetup,
          availableStock: inv.availableStock,
          servingMl: stepMl,
          isOut,
          isLow,
          effectivePiecesSold: perf?.effectivePiecesSold || 0,
          revenue: perf?.revenue || 0,
          cooldownActive: Boolean(entry.cooldown?.active),
          cooldownSeconds: Number(entry.cooldown?.remainingSeconds || 0),
        };
      });
  }, [pricingItems, overview, startPricesByName, perfById]);

  const liveMovesFeed = useMemo(() => {
    if (activityFeed.length > 0) return activityFeed.slice(0, 12);
    return (overview?.recentMovements || []).slice(0, 12).map((m) => ({
      id: m._id,
      kind: m.changeType?.includes('BREAK') ? 'priceBreak' : 'price',
      direction: m.delta > 0 ? 'up' : m.delta < 0 ? 'down' : 'neutral',
      title: `${m.productName}: ${formatINR(m.previousPrice)} → ${formatINR(m.newPrice)}`,
      subtitle: formatPlainReason(m.reason) || formatPriceChangeLabel(m.changeType),
      createdAt: m.createdAt,
    }));
  }, [activityFeed, overview]);

  const chartPerformanceProxy = useMemo(
    () =>
      marketCards.map((c) => ({
        productId: c.id,
        name: c.name,
        currentPrice: c.currentPrice,
        minPrice: c.minPrice,
        maxPrice: c.maxPrice,
        demandState: c.demandState,
        needsSetup: c.needsSetup,
        availableStock: c.availableStock,
        servingMl: c.servingMl,
        effectivePiecesSold: c.effectivePiecesSold,
      })),
    [marketCards]
  );

  const boardContent = (
    <div className="space-y-6">
      {/* Live Scrolling / Strip Price Ticker */}
      <div className="rounded-2xl bg-[#1E1B4B] text-white px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              liveAnalyticsStopped
                ? 'bg-amber-400'
                : socketConnected
                  ? 'bg-[#22C55E] animate-pulse'
                  : 'bg-amber-400'
            }`}
          />
          <span className="text-xs font-extrabold uppercase tracking-wider text-white/90">
            {liveAnalyticsStopped ? 'Live Market Paused' : 'Live Soda Market Board'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {marketCards.map((card) => (
            <div
              key={card.id}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-xs"
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: card.color }}
              />
              <span className="font-bold">{card.name}</span>
              <span className="font-mono font-extrabold text-white">{formatINR(card.currentPrice)}</span>
              {card.changeToday > 0 ? (
                <span className="text-emerald-300 font-bold text-[11px]">
                  ▲ +{formatINR(card.changeToday)}
                </span>
              ) : card.changeToday < 0 ? (
                <span className="text-red-300 font-bold text-[11px]">
                  ▼ -{formatINR(Math.abs(card.changeToday))}
                </span>
              ) : (
                <span className="text-white/60 text-[11px]">● Same</span>
              )}
            </div>
          ))}
        </div>

        {displayMode && (
          <button
            type="button"
            onClick={toggleDisplayMode}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#1E1B4B] text-xs font-bold cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Exit Full Screen</span>
          </button>
        )}
      </div>

      {liveAnalyticsStopped && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <PauseCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-amber-950">
                Live Price Movement is Paused
              </p>
              <p className="text-xs text-amber-800 mt-0.5">
                Customers see steady starting prices right now. Click{' '}
                <strong>Start Live Analytics</strong> when you want prices to move automatically.
              </p>
            </div>
          </div>
          {isPrimaryOwner && (
            <button
              type="button"
              disabled={analyticsToggling}
              onClick={async () => {
                await startLiveAnalytics();
                await loadLiveMarket({ silent: true });
              }}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#22C55E] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <PlayCircle className="h-3.5 w-3.5" />
              <span>{analyticsToggling ? 'Starting...' : 'Start Live Analytics'}</span>
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Live Dashboard Analytics Summary Strip */}
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#6D3FE0]" />
                <h2 className="text-sm font-extrabold text-[#1E1B4B]">Live Dashboard Analytics</h2>
              </div>
              {!displayMode && (
                <Link
                  to="/owner/dashboard"
                  className="text-xs font-bold text-[#6D3FE0] hover:underline"
                >
                  Open Full Live Analytics Dashboard →
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B7280]">
                  <span>Cash Collected</span>
                  <IndianRupee className="h-3.5 w-3.5 text-[#22C55E]" />
                </div>
                <p className="mt-1 text-lg font-extrabold font-mono text-[#1E1B4B]">
                  {formatINR(analyticsSummary.collectedRevenue || 0)}
                </p>
                <p className="text-[10px] text-[#6B7280]">
                  {analyticsSummary.completedOrders || 0} completed orders
                </p>
              </div>

              <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B7280]">
                  <span>Waiting at Counter</span>
                  <Clock className="h-3.5 w-3.5 text-[#6D3FE0]" />
                </div>
                <p className="mt-1 text-lg font-extrabold font-mono text-[#6D3FE0]">
                  {formatINR(analyticsSummary.pendingRevenue || 0)}
                </p>
                <p className="text-[10px] text-[#6B7280]">
                  {analyticsSummary.pendingOrders || 0} orders pending
                </p>
              </div>

              <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B7280]">
                  <span>Soda Sold Today</span>
                  <Package className="h-3.5 w-3.5 text-[#6D3FE0]" />
                </div>
                <p className="mt-1 text-lg font-extrabold font-mono text-[#1E1B4B]">
                  {totalServedLabel}
                </p>
                <p className="text-[10px] text-[#6B7280]">
                  {totalPiecesSold} cups sold
                </p>
              </div>

              <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B7280]">
                  <span>Today&apos;s Price Moves</span>
                  <TrendingUp className="h-3.5 w-3.5 text-amber-600" />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-extrabold text-emerald-700">
                    ▲ {priceUpCount} Up
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-[11px] font-extrabold text-red-700">
                    ▼ {priceDownCount} Down
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Live Drink Market Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {marketCards.map((card) => (
              <div
                key={card.id}
                className="relative overflow-hidden rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <ProductCardBackground src={card.image} alt={card.name} />

                <div className="relative z-10 flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductImage src={card.image} alt={card.name} className="h-12 w-12" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: card.color }}
                        />
                        <h3 className="text-base font-extrabold text-[#1E1B4B] truncate">
                          {card.name}
                        </h3>
                      </div>
                      <p className="text-xs text-[#6B7280]">{card.category}</p>
                    </div>
                  </div>

                  <span
                    className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
                      card.needsSetup || liveAnalyticsStopped
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : DEMAND_BADGE[card.demandState] || DEMAND_BADGE.NORMAL
                    }`}
                  >
                    {card.needsSetup || liveAnalyticsStopped
                      ? 'Paused'
                      : formatDemandLabel(card.demandState)}
                  </span>
                </div>

                {/* Big Customer Price + Change */}
                <div className="relative z-10 rounded-xl bg-white/95 backdrop-blur-[1px] border border-[#E5E7EB] p-3.5 space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                        Customer Price ({card.servingMl} ml)
                      </span>
                      <p className="text-3xl font-extrabold font-mono text-[#1E1B4B]">
                        {formatINR(card.currentPrice)}
                      </p>
                    </div>

                    {card.changeToday > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        Up +{formatINR(card.changeToday)}
                      </span>
                    ) : card.changeToday < 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold bg-red-50 text-red-700 border border-red-200">
                        <ArrowDownRight className="h-3.5 w-3.5" />
                        Down -{formatINR(Math.abs(card.changeToday))}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-[#6B7280] border border-[#E5E7EB]">
                        Same price
                      </span>
                    )}
                  </div>

                  <div>
                    <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${card.rangePct}%`, backgroundColor: card.color }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-[#6B7280]">
                      <span>Lowest {formatINR(card.minPrice)}</span>
                      <span>Highest {formatINR(card.maxPrice)}</span>
                    </div>
                  </div>
                </div>

                {/* Stock Status & Quick Link */}
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold border ${
                      card.needsSetup
                        ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25'
                        : card.isOut
                          ? 'bg-red-50 text-[#EF4444] border-red-200'
                          : card.isLow
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {card.needsSetup
                      ? 'Needs Setup'
                      : card.isOut
                        ? 'Sold Out'
                        : card.isLow
                          ? `Low (${formatVolume(card.availableStock, card.servingMl)})`
                          : `Available (${formatVolume(card.availableStock, card.servingMl)})`}
                  </span>

                  <span className="font-mono font-bold text-[#1E1B4B]">
                    {card.effectivePiecesSold} sold • {formatINR(card.revenue)}
                  </span>

                  {!displayMode && (
                    <Link
                      to="/owner/price-manipulation"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#6D3FE0] hover:underline"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Adjust</span>
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Interactive Market Graph + Recent Live Ticker Feed */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-[#1E1B4B]">
                    Live Market Price Comparison
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    Compare current soda prices across all drinks or switch to Time Graph
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F3EEFF] text-[#6D3FE0]">
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>{marketCards.length} active sodas</span>
                </span>
              </div>

              <CombinedMarketChart
                products={overview?.products || []}
                combinedSeries={overview?.combinedSeries || []}
                productPerformance={chartPerformanceProxy}
                liveAnalyticsStopped={liveAnalyticsStopped}
                height={290}
              />
            </div>

            {/* Live Market Moves */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#6D3FE0]" />
                  <h2 className="text-base font-bold text-[#1E1B4B]">Recent Price Moves</h2>
                </div>
                <span className="text-[11px] font-semibold text-[#6B7280]">
                  {liveMovesFeed.length} moves
                </span>
              </div>

              {liveMovesFeed.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-center text-xs text-[#6B7280] py-12">
                  Live market price changes will appear here automatically.
                </div>
              ) : (
                <div className="flex-1 max-h-[420px] overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
                  {liveMovesFeed.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3 flex items-start gap-2.5"
                    >
                      <div
                        className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          item.kind === 'priceBreak'
                            ? 'bg-amber-50 text-amber-600'
                            : item.direction === 'up'
                              ? 'bg-emerald-50 text-[#22C55E]'
                              : item.direction === 'down'
                                ? 'bg-red-50 text-[#EF4444]'
                                : 'bg-[#F3EEFF] text-[#6D3FE0]'
                        }`}
                      >
                        {item.kind === 'priceBreak' ? (
                          <Zap className="h-3.5 w-3.5" />
                        ) : item.direction === 'up' ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : item.direction === 'down' ? (
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        ) : (
                          <Store className="h-3.5 w-3.5" />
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
        </>
      )}
    </div>
  );

  if (displayMode) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] text-[#1E1B4B] p-4 sm:p-6">
        {boardContent}
      </div>
    );
  }

  return (
    <DashboardShell
      title="Live Market"
      description="Watch real-time customer soda prices, up/down price movements, and availability right now."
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
                await loadLiveMarket({ silent: true });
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
            to="/owner/dashboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-bold text-[#1E1B4B] cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#6D3FE0]" />
            <span>Live Analytics Dashboard</span>
          </Link>
          <Link
            to="/owner/tv"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B121E] hover:bg-[#1E293B] text-white text-xs font-bold cursor-pointer shadow-sm"
          >
            <Tv className="h-3.5 w-3.5 text-[#22C55E]" />
            <span>Live TV Display</span>
          </Link>
          <button
            type="button"
            onClick={toggleDisplayMode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-bold text-[#1E1B4B] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[#6D3FE0]" />
            <span>Shop Screen Mode</span>
          </button>
          <a
            href={CUSTOMER_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white text-xs font-bold shadow-sm hover:brightness-95 transition-all"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open Counter Portal</span>
          </a>
          <RefreshButton
            refreshing={refreshing}
            onClick={async () => {
              await Promise.all([
                loadLiveMarket({ silent: true, showRefreshing: true }),
                refreshUser(),
              ]);
            }}
            label="Refresh"
            activeLabel="Refreshing..."
          />
        </>
      }
    >
      {boardContent}
    </DashboardShell>
  );
}
