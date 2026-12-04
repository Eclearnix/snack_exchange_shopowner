import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Sun,
} from 'lucide-react';
import StockCandlestickChart from '../../components/charts/StockCandlestickChart';
import OscillatorChart from '../../components/charts/OscillatorChart';
import {
  SimpleAllDrinksPriceChart,
  SimpleSelectedDrinkCard,
  SimpleSodasSoldChart,
} from '../../components/charts/SimpleMarketBoardCharts';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { useTvDisplayMode } from '../../hooks/useTvDisplayMode';
import { getMarketOverview } from '../../services/pricing.service';
import { getBeverageColor } from '../../utils/beverageColors';
import { applyDropBaseline, formatINR, formatPlainReason, formatVolume } from '../../utils/format';

const SOCKET_SAFETY_REFRESH_SEC = 30;
const POLL_REFRESH_INTERVAL_SEC = 5;
const SPOTLIGHT_INTERVAL_SEC = 6;

export default function MarketTvPage() {
  const navigate = useNavigate();
  const { socket, connected: socketConnected, liveAnalyticsStopped } = useSocket();
  const toast = useToast();
  const { tvMode, isDayMode, toggleTvMode } = useTvDisplayMode();
  const refreshIntervalSec = socketConnected
    ? SOCKET_SAFETY_REFRESH_SEC
    : POLL_REFRESH_INTERVAL_SEC;

  const [overview, setOverview] = useState(null);
  const [selectedId, setSelectedId] = useState('');
  const [viewMode, setViewMode] = useState('simple');
  const [autoRotate, setAutoRotate] = useState(true);
  const [spotlightSec, setSpotlightSec] = useState(SPOTLIGHT_INTERVAL_SEC);
  const [loading, setLoading] = useState(true);
  const [countdown, setCountdown] = useState(refreshIntervalSec);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const loadMarket = useCallback(
    async ({ silent = false } = {}) => {
      try {
        const response = await getMarketOverview(40);
        const data = response.data;
        setOverview(data);
        setSelectedId((curr) =>
          curr && data?.products?.some((p) => p._id === curr)
            ? curr
            : data?.products?.[0]?._id || ''
        );
      } catch (err) {
        if (!silent) {
          toast.error(formatPlainReason(err.message));
        }
      } finally {
        setLoading(false);
        setCountdown(refreshIntervalSec);
      }
    },
    [toast, refreshIntervalSec]
  );

  useEffect(() => {
    loadMarket();
    const secTimer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          loadMarket({ silent: true });
          return refreshIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(secTimer);
  }, [loadMarket, refreshIntervalSec]);

  useEffect(() => {
    if (!socket || liveAnalyticsStopped) return undefined;

    const handlePriceUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;

        const nextProducts = (prev.products || []).map((p) => {
          if (p._id !== payload.productId) return p;
          const nextHist = [
            ...(p.history || []),
            {
              _id: `tv-${Date.now()}`,
              previousPrice: payload.previousPrice,
              newPrice: payload.newPrice,
              changeType: payload.changeType,
              reason: payload.reason,
              createdAt: payload.createdAt || new Date().toISOString(),
            },
          ].slice(-30);

          return {
            ...p,
            currentPrice: payload.newPrice,
            delta: payload.delta,
            direction: payload.direction,
            demandState: payload.demandState || p.demandState,
            history: nextHist,
          };
        });

        const lastPoint = prev.combinedSeries?.[prev.combinedSeries.length - 1] || {};
        const dt = new Date(payload.createdAt || Date.now());
        const nextPoint = {
          ...lastPoint,
          timestamp: dt.toISOString(),
          time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          fullTime: dt.toLocaleString('en-IN'),
          [payload.name]: payload.newPrice,
        };

        const movementEntry = {
          _id: `mov-${Date.now()}`,
          productId: payload.productId,
          productName: payload.name,
          previousPrice: payload.previousPrice,
          newPrice: payload.newPrice,
          delta: payload.delta,
          changeType: payload.changeType,
          reason: payload.reason,
          createdAt: payload.createdAt || new Date().toISOString(),
        };

        return {
          ...prev,
          products: nextProducts,
          combinedSeries: [...(prev.combinedSeries || []), nextPoint].slice(-45),
          recentMovements: [movementEntry, ...(prev.recentMovements || [])].slice(0, 12),
        };
      });
    };

    const handlePriceBreak = (payload) => {
      toast.info(
        `${payload.name}: ${formatINR(payload.previousPrice)} → ${formatINR(payload.newPrice)}`,
        { title: 'Price Update' }
      );
    };

    const handleInventoryUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          products: (prev.products || []).map((p) =>
            p._id === payload.productId
              ? {
                  ...p,
                  availableStock: payload.availableStock,
                  piecesSold: payload.piecesSold ?? p.piecesSold ?? 0,
                  isLowStock: payload.isLowStock || payload.isOutOfStock,
                  demandState:
                    payload.isLowStock || payload.isOutOfStock ? 'HIGH' : p.demandState,
                }
              : p
          ),
        };
      });
    };

    const handleDemandUpdated = (payload) => {
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          products: (prev.products || []).map((p) =>
            p._id === payload.productId
              ? {
                  ...p,
                  demandState: payload.demandState,
                  piecesSold: payload.piecesSold ?? p.piecesSold ?? 0,
                }
              : p
          ),
        };
      });
    };

    const handleShopDataReset = () => {
      loadMarket({ silent: true });
    };

    socket.on('priceUpdated', handlePriceUpdated);
    socket.on('priceBreakTriggered', handlePriceBreak);
    socket.on('inventoryUpdated', handleInventoryUpdated);
    socket.on('demandUpdated', handleDemandUpdated);
    socket.on('shopDataReset', handleShopDataReset);

    return () => {
      socket.off('priceUpdated', handlePriceUpdated);
      socket.off('priceBreakTriggered', handlePriceBreak);
      socket.off('inventoryUpdated', handleInventoryUpdated);
      socket.off('demandUpdated', handleDemandUpdated);
      socket.off('shopDataReset', handleShopDataReset);
    };
  }, [socket, liveAnalyticsStopped, toast, loadMarket]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const products = useMemo(() => {
    const raw = overview?.products || [];
    return raw.map((p) => {
      const eff = applyDropBaseline(p._id, {
        availableStock: p.availableStock ?? 0,
        soldStock: p.piecesSold ?? 0,
      });
      return {
        ...p,
        availableStock: eff.availableStock,
        piecesSold: eff.piecesSold,
        servingMl: eff.servingMl,
        needsSetup: eff.needsSetup,
      };
    });
  }, [overview]);

  const combinedSeries = overview?.combinedSeries || [];
  const recentMovements = overview?.recentMovements || [];

  const focusedProduct =
    products.find((p) => p._id === selectedId) || products[0] || null;
  const displayedProducts = focusedProduct ? [focusedProduct] : [];

  useEffect(() => {
    if (!autoRotate || products.length <= 1) {
      return undefined;
    }

    const timer = setInterval(() => {
      setSpotlightSec((prev) => {
        if (prev <= 1) {
          setSelectedId((curr) => {
            const idx = products.findIndex((p) => p._id === curr);
            const nextIdx = idx >= 0 ? (idx + 1) % products.length : 0;
            return products[nextIdx]?._id || '';
          });
          return SPOTLIGHT_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRotate, products]);

  const handleManualSelect = (productId) => {
    setSelectedId(productId);
    setSpotlightSec(SPOTLIGHT_INTERVAL_SEC);
  };

  const sectorCards = useMemo(() => {
    if (!focusedProduct) return [];

    const focusedMovements = recentMovements.filter(
      (m) =>
        String(m.productId) === String(focusedProduct._id) ||
        m.productName === focusedProduct.name
    );

    if (focusedMovements.length > 0) {
      return focusedMovements.slice(0, 4).map((m) => {
        const movedUp = m.delta >= 0;
        return {
          id: m._id,
          headline: movedUp
            ? `${m.productName}: Price went up ${formatINR(m.delta)} → Now ${formatINR(m.newPrice)}`
            : `${m.productName}: Price dropped ${formatINR(Math.abs(m.delta))} → Now ${formatINR(m.newPrice)}`,
          subtext: movedUp
            ? 'More customers are buying this soda'
            : 'Lower price right now due to slower sales',
          positive: movedUp,
        };
      });
    }

    return [
      {
        id: focusedProduct._id,
        headline: `${focusedProduct.name} — Price Now: ${formatINR(focusedProduct.currentPrice)}`,
        subtext: `${focusedProduct.piecesSold ?? 0} cups sold • ${
          focusedProduct.availableStock === 0
            ? 'Empty Tank'
            : focusedProduct.isLowStock || focusedProduct.demandState === 'HIGH'
              ? 'Selling Fast'
              : focusedProduct.demandState === 'LOW'
                ? 'Slow Sales'
                : 'Steady Sales'
        }`,
        positive: focusedProduct.direction !== 'down',
      },
    ];
  }, [recentMovements, focusedProduct]);

  return (
    <div
      className={`min-h-screen flex flex-col select-none transition-colors ${
        isDayMode ? 'bg-[#F8F7FC] text-[#1E1B4B]' : 'bg-[#070D17] text-slate-100'
      }`}
    >
      {/* Top Broadcast Header */}
      <header
        className={`border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          isDayMode ? 'bg-white border-[#E5E7EB]' : 'bg-[#0B121E] border-slate-800'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (window.history.state?.idx > 0) {
                navigate(-1);
                return;
              }
              navigate('/owner/dashboard');
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors cursor-pointer ${
              isDayMode
                ? 'bg-[#FAFAFC] hover:bg-gray-100 border-[#E5E7EB] text-[#1E1B4B]'
                : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <ArrowLeft className={`h-3.5 w-3.5 ${isDayMode ? 'text-[#6B7280]' : 'text-slate-300'}`} />
            Back
          </button>
          <span
            className={`text-base sm:text-xl font-extrabold tracking-wide uppercase ${
              isDayMode ? 'text-[#1E1B4B]' : 'text-white'
            }`}
          >
            Beverage Sector Dashboard
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded border text-[11px] font-bold uppercase tracking-wider ${
              liveAnalyticsStopped
                ? isDayMode
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                : isDayMode
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                liveAnalyticsStopped
                  ? 'bg-amber-400'
                  : socketConnected
                    ? 'bg-[#22C55E] animate-pulse'
                    : 'bg-amber-400'
              }`}
            />
            {liveAnalyticsStopped ? 'Market Paused' : 'Market Open'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className={`hidden sm:inline text-xs font-mono ${isDayMode ? 'text-[#6B7280]' : 'text-slate-400'}`}>
            Sync in <strong className={isDayMode ? 'text-[#1E1B4B]' : 'text-white'}>00:{String(countdown).padStart(2, '0')}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              const next = toggleTvMode();
              toast.info(
                next === 'day' ? 'Switched Live TV to Day Mode.' : 'Switched Live TV to Night Mode.'
              );
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-bold transition-colors cursor-pointer ${
              isDayMode
                ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-amber-300'
            }`}
            title={isDayMode ? 'Switch to Night Mode' : 'Switch to Day Mode'}
          >
            {isDayMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{isDayMode ? 'Day Mode' : 'Night Mode'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Fullscreen TV Mode"
            className={`p-1.5 rounded border cursor-pointer ${
              isDayMode
                ? 'bg-[#FAFAFC] hover:bg-gray-100 border-[#E5E7EB] text-[#1E1B4B]'
                : 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-300'
            }`}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <Link
            to="/owner/dashboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#6D3FE0] hover:bg-[#5B2BD6] text-xs font-bold text-white"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Owner Dashboard</span>
          </Link>
        </div>
      </header>

      {/* Main Terminal Body */}
      <div className="flex-1 flex overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0">
          {/* Sub-Title & Toolbar */}
          <div
            className={`border-b px-4 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
              isDayMode ? 'bg-[#FAFAFC] border-[#E5E7EB]' : 'bg-[#0B121E] border-slate-800'
            }`}
          >
            <div className="flex items-center gap-3">
              <h2
                className={`text-sm sm:text-base font-bold tracking-wide ${
                  isDayMode ? 'text-[#1E1B4B]' : 'text-slate-100'
                }`}
              >
                Snack Exchange Live Soda Prices &amp; Analytics
              </h2>
              <span
                className={`hidden lg:inline text-[11px] font-medium px-2 py-0.5 rounded ${
                  isDayMode ? 'bg-white border border-[#E5E7EB] text-[#6B7280]' : 'bg-slate-800 text-slate-300'
                }`}
              >
                All prices in Indian Rupees (₹)
              </span>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              {/* Simple vs Pro Stock Chart Mode Toggle */}
              <div
                className={`inline-flex rounded-lg border p-0.5 mr-1 ${
                  isDayMode ? 'bg-white border-[#E5E7EB]' : 'bg-slate-900 border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('simple')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    viewMode === 'simple'
                      ? 'bg-[#22C55E] text-white'
                      : isDayMode
                        ? 'text-[#6B7280] hover:text-[#1E1B4B]'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Easy View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('pro')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    viewMode === 'pro'
                      ? 'bg-[#6D3FE0] text-white'
                      : isDayMode
                        ? 'text-[#6B7280] hover:text-[#1E1B4B]'
                        : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Stock Chart
                </button>
              </div>

              {/* Auto-Rotate Spotlight Control */}
              <button
                type="button"
                onClick={() => {
                  setAutoRotate((prev) => !prev);
                  setSpotlightSec(SPOTLIGHT_INTERVAL_SEC);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  autoRotate
                    ? isDayMode
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-emerald-500/15 border-emerald-500/40 text-[#22C55E]'
                    : isDayMode
                      ? 'bg-white border-[#E5E7EB] text-[#6B7280]'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
                title={autoRotate ? 'Pause auto-switch' : 'Resume auto-switch'}
              >
                {autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {autoRotate ? `Auto ${spotlightSec}s` : 'Paused'}
              </button>

              {products.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => handleManualSelect(p._id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors cursor-pointer ${
                    focusedProduct?._id === p._id
                      ? 'bg-[#6D3FE0] text-white'
                      : isDayMode
                        ? 'bg-white border border-[#E5E7EB] text-[#1E1B4B] hover:border-[#6D3FE0]/40'
                        : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>

          {loading && !overview ? (
            <div className={`flex-1 flex items-center justify-center text-sm ${isDayMode ? 'text-[#6B7280]' : 'text-slate-400'}`}>
              Loading Beverage Sector Dashboard...
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-2.5 p-2.5">
              {/* Left Primary Chart (6 cols) */}
              <div className="xl:col-span-6 min-h-[360px]">
                {viewMode === 'simple' ? (
                  <SimpleAllDrinksPriceChart
                    products={products}
                    combinedSeries={combinedSeries}
                    selectedId={focusedProduct?._id || ''}
                    onSelectProduct={handleManualSelect}
                    theme={tvMode}
                  />
                ) : (
                  <StockCandlestickChart
                    title={
                      focusedProduct
                        ? `${focusedProduct.name} — Detailed Price Bars`
                        : 'Selected Drink'
                    }
                    history={focusedProduct?.history || []}
                    currentPrice={focusedProduct?.currentPrice || 25}
                    height={370}
                    showVolume
                    accentColor={getBeverageColor(focusedProduct?.name)}
                    theme={tvMode}
                  />
                )}
              </div>

              {/* Center Stacked Charts (3 cols) */}
              <div className="xl:col-span-3 flex flex-col gap-2.5">
                {viewMode === 'simple' ? (
                  <>
                    <div className="flex-1 min-h-[210px]">
                      <SimpleSelectedDrinkCard product={focusedProduct} theme={tvMode} />
                    </div>
                    <div className="flex-1 min-h-[180px]">
                      <SimpleSodasSoldChart
                        products={products}
                        selectedId={focusedProduct?._id || ''}
                        theme={tvMode}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex-1 min-h-[195px]">
                      <StockCandlestickChart
                        title={
                          focusedProduct
                            ? `${focusedProduct.name} — Live Price`
                            : 'Selected Drink'
                        }
                        history={focusedProduct?.history || []}
                        currentPrice={focusedProduct?.currentPrice || 25}
                        height={195}
                        showVolume={false}
                        accentColor={getBeverageColor(focusedProduct?.name)}
                        theme={tvMode}
                      />
                    </div>
                    <div className="flex-1 min-h-[175px]">
                      <OscillatorChart
                        products={displayedProducts}
                        combinedSeries={combinedSeries}
                        height={160}
                        theme={tvMode}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Right All-Products Live Stats Sidebar (3 cols) */}
              <div className="xl:col-span-3 flex flex-col gap-2.5">
                <div
                  className={`border rounded-xl p-3 flex-1 transition-colors ${
                    isDayMode
                      ? 'bg-white border-[#E5E7EB] shadow-sm'
                      : 'bg-[#0B1320] border-slate-800/90'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between border-b pb-2 mb-2 ${
                      isDayMode ? 'border-[#E5E7EB]' : 'border-slate-800'
                    }`}
                  >
                    <h3
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isDayMode ? 'text-[#1E1B4B]' : 'text-slate-100'
                      }`}
                    >
                      Today&apos;s Drink Prices
                    </h3>
                    <span className={`text-[10px] font-bold ${isDayMode ? 'text-emerald-700' : 'text-[#22C55E]'}`}>
                      LIVE NOW
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-12 text-[10px] font-semibold uppercase pb-1.5 ${
                      isDayMode ? 'text-[#6B7280]' : 'text-slate-400'
                    }`}
                  >
                    <span className="col-span-5">Drink</span>
                    <span className="col-span-3 text-right">Price</span>
                    <span className="col-span-4 text-right">Status</span>
                  </div>

                  <div className="space-y-1">
                    {products.map((p) => {
                      const isActive = focusedProduct?._id === p._id;
                      const isUp = p.direction === 'up';
                      const isDown = p.direction === 'down';
                      const bevColor = getBeverageColor(p.name);
                      const delta = Number(p.delta || 0);
                      const color = isUp
                        ? isDayMode
                          ? 'text-emerald-700'
                          : 'text-[#22C55E]'
                        : isDown
                          ? isDayMode
                            ? 'text-red-600'
                            : 'text-[#EF4444]'
                          : isDayMode
                            ? 'text-[#1E1B4B]'
                            : 'text-slate-200';

                      return (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => handleManualSelect(p._id)}
                          className={`w-full grid grid-cols-12 items-center py-2.5 px-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                            isActive
                              ? isDayMode
                                ? 'bg-[#F3EEFF] border border-[#6D3FE0]/30'
                                : 'bg-slate-800/60 border border-slate-700/70'
                              : isDayMode
                                ? 'border border-transparent hover:bg-[#FAFAFC]'
                                : 'border border-transparent hover:bg-slate-800/35'
                          }`}
                        >
                          <div className="col-span-5 flex items-center gap-2 min-w-0">
                            <span
                              className="h-3 w-3 rounded-full shrink-0"
                              style={{ backgroundColor: bevColor }}
                            />
                            <p
                              className={`text-sm truncate ${
                                isActive
                                  ? isDayMode
                                    ? 'font-extrabold text-[#1E1B4B]'
                                    : 'font-extrabold text-white'
                                  : isDayMode
                                    ? 'font-bold text-[#374151]'
                                    : 'font-bold text-slate-200'
                              }`}
                            >
                              {p.name}
                            </p>
                          </div>
                          <span
                            className={`col-span-3 text-right font-mono text-sm font-extrabold ${color}`}
                          >
                            {formatINR(p.currentPrice)}
                          </span>
                          <span className={`col-span-4 text-right text-xs font-bold ${color}`}>
                            {delta > 0
                              ? `▲ Up ${formatINR(delta)}`
                              : delta < 0
                                ? `▼ Down ${formatINR(Math.abs(delta))}`
                                : 'Normal'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* All Drinks Sales & Demand Stats */}
                <div
                  className={`border rounded-xl p-3 transition-colors ${
                    isDayMode
                      ? 'bg-white border-[#E5E7EB] shadow-sm'
                      : 'bg-[#0B1320] border-slate-800/90'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between border-b pb-2 mb-2 ${
                      isDayMode ? 'border-[#E5E7EB]' : 'border-slate-800'
                    }`}
                  >
                    <h3
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isDayMode ? 'text-[#1E1B4B]' : 'text-slate-100'
                      }`}
                    >
                      Demand &amp; Sales
                    </h3>
                    <span className={`text-[10px] font-medium ${isDayMode ? 'text-[#6B7280]' : 'text-slate-400'}`}>
                      ALL SODAS
                    </span>
                  </div>

                  <div
                    className={`grid grid-cols-12 text-[10px] font-semibold uppercase pb-1.5 ${
                      isDayMode ? 'text-[#6B7280]' : 'text-slate-400'
                    }`}
                  >
                    <span className="col-span-5">Drink</span>
                    <span className="col-span-3 text-right">Tank</span>
                    <span className="col-span-4 text-right">Demand</span>
                  </div>

                  <div className="space-y-1">
                    {products.map((p) => {
                      const isActive = focusedProduct?._id === p._id;
                      const bevColor = getBeverageColor(p.name);
                      const effectiveDemand =
                        p.isLowStock || p.availableStock === 0 ? 'HIGH' : p.demandState;
                      const demandColor =
                        effectiveDemand === 'HIGH'
                          ? isDayMode
                            ? 'text-emerald-700'
                            : 'text-[#22C55E]'
                          : effectiveDemand === 'LOW'
                            ? isDayMode
                              ? 'text-red-600'
                              : 'text-[#EF4444]'
                            : isDayMode
                              ? 'text-[#6D3FE0]'
                              : 'text-sky-400';
                      const demandLabel =
                        p.needsSetup || liveAnalyticsStopped
                          ? 'Paused'
                          : p.availableStock === 0
                            ? 'Empty Tank'
                            : p.isLowStock
                              ? 'Selling Fast'
                              : effectiveDemand === 'HIGH'
                                ? 'Selling Fast'
                                : effectiveDemand === 'LOW'
                                  ? 'Slow Sales'
                                  : 'Steady';
                      const availabilityLabel = p.needsSetup
                        ? 'Setup'
                        : p.availableStock === 0
                          ? '0 L'
                          : formatVolume(p.availableStock, p.servingMl);

                      return (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => handleManualSelect(p._id)}
                          className={`w-full grid grid-cols-12 items-center py-2 px-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                            isActive
                              ? isDayMode
                                ? 'bg-[#F3EEFF] border border-[#6D3FE0]/30'
                                : 'bg-slate-800/60 border border-slate-700/70'
                              : isDayMode
                                ? 'border border-transparent hover:bg-[#FAFAFC]'
                                : 'border border-transparent hover:bg-slate-800/35'
                          }`}
                        >
                          <div className="col-span-5 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: bevColor }}
                              />
                              <p
                                className={`truncate ${
                                  isActive
                                    ? isDayMode
                                      ? 'font-bold text-[#1E1B4B]'
                                      : 'font-bold text-white'
                                    : isDayMode
                                      ? 'font-semibold text-[#374151]'
                                      : 'font-semibold text-slate-200'
                                }`}
                              >
                                {p.name}
                              </p>
                            </div>
                            <p className={`text-[10px] pl-4 font-mono ${isDayMode ? 'text-[#6B7280]' : 'text-slate-400'}`}>
                              {p.piecesSold ?? 0} cups sold
                            </p>
                          </div>
                          <span
                            className={`col-span-3 text-right text-[11px] font-semibold font-mono ${
                              isDayMode ? 'text-[#1E1B4B]' : 'text-slate-300'
                            }`}
                          >
                            {availabilityLabel}
                          </span>
                          <span className={`col-span-4 text-right text-[11px] font-bold ${demandColor}`}>
                            {demandLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Live Price Alerts Strip */}
          <footer
            className={`border-t px-3 py-2.5 transition-colors ${
              isDayMode ? 'bg-white border-[#E5E7EB]' : 'bg-[#0B121E] border-slate-800'
            }`}
          >
            <p
              className={`text-[11px] font-bold uppercase tracking-wider mb-2 px-1 ${
                isDayMode ? 'text-[#6B7280]' : 'text-slate-400'
              }`}
            >
              {focusedProduct
                ? `${focusedProduct.name} — Latest Updates`
                : 'Latest Price Changes & Deals'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {sectorCards.map((card) => (
                <div
                  key={card.id}
                  className={`rounded-lg border px-3 py-2 border-l-2 ${
                    isDayMode
                      ? 'bg-[#FAFAFC] border-[#E5E7EB]'
                      : 'bg-[#0F1928] border-slate-800'
                  }`}
                  style={{
                    borderLeftColor: card.positive ? '#22C55E' : '#EF4444',
                  }}
                >
                  <p
                    className={`text-[11px] font-extrabold tracking-wide truncate ${
                      isDayMode ? 'text-[#1E1B4B]' : 'text-white'
                    }`}
                  >
                    {card.headline}
                  </p>
                  <p className={`text-[10px] mt-0.5 truncate ${isDayMode ? 'text-[#6B7280]' : 'text-slate-400'}`}>
                    {card.subtext}
                  </p>
                </div>
              ))}
            </div>
          </footer>
        </div>
      </div>
    </div>
  );
}
