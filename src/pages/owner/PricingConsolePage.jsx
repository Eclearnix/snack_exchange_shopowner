import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Clock,
  Minus,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/common/ProductImage';
import ProductCardBackground from '../../components/common/ProductCardBackground';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import PriceSparkline from '../../components/charts/PriceSparkline';
import PricingRuleModal from '../../components/pricing/PricingRuleModal';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  evaluateProductPricing,
  getOwnerPricing,
  getPriceHistory,
  manualAdjustPrice,
  triggerPriceBreak,
  updateOwnerPricingConfig,
} from '../../services/pricing.service';
import { getBeverageColor } from '../../utils/beverageColors';
import {
  applyDropBaseline,
  formatDemandLabel,
  formatINR,
  formatPlainReason,
  formatPriceChangeLabel,
  formatVolume,
  getPausedPricingRules,
  savePausedPricingRules,
} from '../../utils/format';
import {
  FIXED_MAX_PRICE,
  FIXED_MIN_PRICE,
  clampWholeMarketPrice,
  healDecimalPricesAndConfigs,
} from '../../utils/wholeRupees';

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

function formatWaitTime(seconds) {
  if (!seconds || seconds <= 0) return 'Ready Now';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function PricingConsolePage() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const {
    socket,
    liveAnalyticsStopped,
    analyticsToggling,
    stopLiveAnalytics,
    startLiveAnalytics,
  } = useSocket();
  const [items, setItems] = useState([]);
  const [histories, setHistories] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Two clear sub-modules under Price & Trigger Manipulation
  const [activeTab, setActiveTab] = useState('prices'); // 'prices' | 'triggers'

  // Per-card control states keyed by productId
  const [customSteps, setCustomSteps] = useState({});
  const [manualReasons, setManualReasons] = useState({});
  const [salesCountTargets, setSalesCountTargets] = useState({});
  const [raiseAmounts, setRaiseAmounts] = useState({});
  const [targetPrices, setTargetPrices] = useState({});
  const [targetReasons, setTargetReasons] = useState({});
  const [skipWaitTimers, setSkipWaitTimers] = useState({});
  const [busyAction, setBusyAction] = useState('');
  const [ruleModalItem, setRuleModalItem] = useState(null);

  const toast = useToast();

  const notify = useCallback(
    (msg) => {
      toast.success(formatPlainReason(msg));
    },
    [toast]
  );

  const loadPricingData = useCallback(
    async ({
      silent = false,
      showRefreshing = false,
      includeHistory = true,
      syncTargets = false,
    } = {}) => {
      if (!silent) setLoading(true);
      else if (showRefreshing) setRefreshing(true);
      try {
        const res = await getOwnerPricing();
        let list = res.data.items || [];
        if (isPrimaryOwner) {
          const healed = await healDecimalPricesAndConfigs(list, {
            updateOwnerPricingConfig,
            triggerPriceBreak,
          });
          if (healed) {
            const freshRes = await getOwnerPricing();
            list = freshRes.data.items || list;
          }
        }
        setItems(list);

        setTargetPrices((prev) => {
          const next = { ...prev };
          for (const entry of list) {
            const pid = entry.product._id;
            if (syncTargets || next[pid] === undefined) {
              next[pid] = String(
                Math.max(1, Math.round(Number(entry.config.priceBreakTarget ?? entry.product.minPrice)))
              );
            }
          }
          return next;
        });

        setSalesCountTargets((prev) => {
          const next = { ...prev };
          for (const entry of list) {
            const pid = entry.product._id;
            if (syncTargets || next[pid] === undefined) {
              const rawCount = Number(entry.config.salesThreshold);
              next[pid] = String(rawCount > 0 && rawCount < 90000 ? rawCount : 5);
            }
          }
          return next;
        });

        setRaiseAmounts((prev) => {
          const next = { ...prev };
          for (const entry of list) {
            const pid = entry.product._id;
            if (syncTargets || next[pid] === undefined) {
              next[pid] = String(Math.max(1, Math.round(Number(entry.config.increaseAmount ?? 2))));
            }
          }
          return next;
        });

        if (includeHistory) {
          const histEntries = await Promise.all(
            list.map(async (entry) => {
              try {
                const hRes = await getPriceHistory(entry.product._id, 25);
                return [entry.product._id, hRes.data.history || []];
              } catch {
                return [entry.product._id, []];
              }
            })
          );
          setHistories(Object.fromEntries(histEntries));
        }
      } catch (err) {
        if (!silent || showRefreshing) {
          toast.error(formatPlainReason(err.message));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isPrimaryOwner, toast]
  );

  useEffect(() => {
    loadPricingData();
  }, [loadPricingData]);

  const pollPricing = useCallback(() => {
    loadPricingData({ silent: true, includeHistory: true });
  }, [loadPricingData]);
  useFallbackPoll(pollPricing, 15000);

  // Tick active wait timers every second
  useEffect(() => {
    const hasTimer = items.some((it) => it.cooldown?.active && it.cooldown?.remainingSeconds > 0);
    if (!hasTimer) return undefined;

    const timer = setInterval(() => {
      setItems((prev) =>
        prev.map((it) => {
          if (!it.cooldown?.active) return it;
          const nextRem = Math.max(0, (it.cooldown.remainingSeconds || 0) - 1);
          return {
            ...it,
            cooldown: {
              ...it.cooldown,
              active: nextRem > 0,
              remainingSeconds: nextRem,
            },
          };
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, [items]);

  // Live updates when connected (skip when live analytics are stopped)
  useEffect(() => {
    if (!socket || liveAnalyticsStopped) return undefined;

    const handlePrice = (payload) => {
      setItems((prev) =>
        prev.map((it) =>
          it.product._id === payload.productId
            ? {
                ...it,
                product: { ...it.product, currentPrice: payload.newPrice },
                config: {
                  ...it.config,
                  currentDemandState: payload.demandState || it.config.currentDemandState,
                },
                cooldown:
                  it.config.cooldownMinutes > 0
                    ? {
                        active: true,
                        remainingSeconds: it.config.cooldownMinutes * 60,
                        nextEligibleAt: new Date(
                          Date.now() + it.config.cooldownMinutes * 60 * 1000
                        ).toISOString(),
                      }
                    : it.cooldown,
                latestHistory: {
                  previousPrice: payload.previousPrice,
                  newPrice: payload.newPrice,
                  changeType: payload.changeType,
                  reason: payload.reason,
                  createdAt: payload.createdAt,
                },
              }
            : it
        )
      );

      setHistories((prev) => {
        const list = prev[payload.productId] || [];
        return {
          ...prev,
          [payload.productId]: [
            ...list,
            {
              _id: `live-${Date.now()}`,
              previousPrice: payload.previousPrice,
              newPrice: payload.newPrice,
              changeType: payload.changeType,
              createdAt: payload.createdAt || new Date().toISOString(),
            },
          ].slice(-25),
        };
      });
    };

    const handleDemand = (payload) => {
      setItems((prev) =>
        prev.map((it) =>
          it.product._id === payload.productId
            ? {
                ...it,
                config: { ...it.config, currentDemandState: payload.demandState },
                inventory: {
                  ...it.inventory,
                  availableStock: payload.availableInventory ?? it.inventory.availableStock,
                },
              }
            : it
        )
      );
    };

    const handleInventory = () => {
      loadPricingData({ silent: true, includeHistory: false });
    };

    socket.on('priceUpdated', handlePrice);
    socket.on('priceBreakTriggered', handlePrice);
    socket.on('demandUpdated', handleDemand);
    socket.on('inventoryUpdated', handleInventory);

    return () => {
      socket.off('priceUpdated', handlePrice);
      socket.off('priceBreakTriggered', handlePrice);
      socket.off('demandUpdated', handleDemand);
      socket.off('inventoryUpdated', handleInventory);
    };
  }, [socket, liveAnalyticsStopped, loadPricingData]);

  const handleManualAdjust = async (productId, direction) => {
    const rawStep = String(customSteps[productId] ?? '').trim();
    if (rawStep !== '') {
      const parsed = Number(rawStep);
      if (!Number.isInteger(parsed) || parsed < 1) {
        toast.error('Please enter whole Rupees only (no decimal points, e.g. ₹1, ₹2, ₹5).');
        return;
      }
    }

    setBusyAction(`${productId}-${direction}`);
    try {
      const entry = items.find((it) => it.product?._id === productId);
      const cfgStep =
        direction === 'increase' ? entry?.config?.increaseAmount : entry?.config?.decreaseAmount;
      const wholeStep = Math.max(
        1,
        Math.round(rawStep !== '' ? Number(rawStep) : Number(cfgStep ?? 1))
      );
      const reason = manualReasons[productId] || '';
      const currentPrice = Number(entry?.product?.currentPrice);

      // If a drink sits on a decimal price or outside ₹25–₹35, snap cleanly to a whole Rupee within [25, 35]
      if (
        entry?.product &&
        Number.isFinite(currentPrice) &&
        (!Number.isInteger(currentPrice) ||
          currentPrice < FIXED_MIN_PRICE ||
          currentPrice > FIXED_MAX_PRICE) &&
        entry?.config?.manualPriceBreak !== false
      ) {
        const rawTarget =
          direction === 'increase' ? currentPrice + wholeStep : currentPrice - wholeStep;
        const snappedTarget = clampWholeMarketPrice(rawTarget, FIXED_MIN_PRICE);
        await triggerPriceBreak(productId, {
          targetPrice: snappedTarget,
          reason:
            reason ||
            (direction === 'increase'
              ? `Raised to whole Rupee (₹${snappedTarget})`
              : `Lowered to whole Rupee (₹${snappedTarget})`),
        });
        notify(`Drink price updated to ${formatINR(snappedTarget)}.`);
      } else {
        const res = await manualAdjustPrice(productId, {
          direction,
          amount: wholeStep,
          reason,
        });
        notify(res.message || 'Drink price updated.');
      }

      setManualReasons((prev) => ({ ...prev, [productId]: '' }));
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setBusyAction('');
    }
  };

  const handleAutoCheckNow = async (productId) => {
    setBusyAction(`${productId}-check`);
    try {
      const res = await evaluateProductPricing(productId, {
        ignoreCooldown: Boolean(skipWaitTimers[productId]),
      });
      notify(res.message || 'Buying speed checked and price updated.');
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setBusyAction('');
    }
  };

  const handleApplyDirectPrice = async (productId, targetOverride) => {
    setBusyAction(`${productId}-trigger`);
    try {
      const targetPrice = Number(targetOverride ?? targetPrices[productId]);
      if (
        !Number.isInteger(targetPrice) ||
        targetPrice < FIXED_MIN_PRICE ||
        targetPrice > FIXED_MAX_PRICE
      ) {
        throw new Error(
          `Please enter whole Rupees between constant ₹${FIXED_MIN_PRICE} and ₹${FIXED_MAX_PRICE} (no decimal points).`
        );
      }
      const reason = targetReasons[productId] || '';
      await triggerPriceBreak(productId, { targetPrice, reason });
      notify(`Price set to ${formatINR(targetPrice)} right away.`);
      setTargetReasons((prev) => ({ ...prev, [productId]: '' }));
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveRules = async (productId, payload, { applyToAll = false } = {}) => {
    const targetIds = applyToAll
      ? items.map((entry) => entry.product?._id).filter(Boolean)
      : [productId];

    await Promise.all(targetIds.map((id) => updateOwnerPricingConfig(id, payload)));

    if (liveAnalyticsStopped) {
      const paused = getPausedPricingRules();
      for (const id of targetIds) {
        paused[id] = {
          continuousPurchaseEnabled: false,
          salesThreshold: payload.salesThreshold,
          lowDemandThreshold: payload.lowDemandThreshold,
          cooldownMinutes: payload.cooldownMinutes,
          autoPriceBreak: payload.autoPriceBreak,
        };
      }
      savePausedPricingRules(paused);
    }

    notify(
      applyToAll
        ? `Saved +₹${payload.increaseAmount} per ${payload.salesThreshold} order(s) for all ${targetIds.length} drinks.`
        : 'Automatic price rules saved.'
    );
    setTargetPrices((prev) => {
      const next = { ...prev };
      for (const id of targetIds) next[id] = String(payload.priceBreakTarget);
      return next;
    });
    setSalesCountTargets((prev) => {
      const next = { ...prev };
      for (const id of targetIds) next[id] = String(payload.salesThreshold);
      return next;
    });
    setRaiseAmounts((prev) => {
      const next = { ...prev };
      for (const id of targetIds) next[id] = String(payload.increaseAmount);
      return next;
    });
    await loadPricingData({ silent: true, includeHistory: false });
  };

  const handleSaveCountRule = async (entry) => {
    const pid = entry.product._id;
    const cfg = entry.config || {};
    const countVal = Number(salesCountTargets[pid]);
    const raiseVal = Number(raiseAmounts[pid]);

    if (!Number.isInteger(countVal) || countVal < 1) {
      toast.error('Enter a whole number for order count (at least 1, e.g. 5).');
      return;
    }
    if (!Number.isInteger(raiseVal) || raiseVal < 1) {
      toast.error('Enter a whole Rupee increase amount (at least ₹1, e.g. 1, 2, 5 — no decimals).');
      return;
    }

    const nextLowDemand = Math.min(Number(cfg.lowDemandThreshold ?? 2), Math.max(0, countVal - 1));
    const nextCooldown = 0;

    setBusyAction(`${pid}-count-rule`);
    try {
      await updateOwnerPricingConfig(pid, {
        minPrice: FIXED_MIN_PRICE,
        maxPrice: FIXED_MAX_PRICE,
        salesThreshold: countVal,
        lowDemandThreshold: nextLowDemand,
        increaseAmount: raiseVal,
        decreaseAmount: Math.max(1, Math.round(Number(cfg.decreaseAmount ?? 1))),
        continuousPurchaseEnabled: false,
        autoBreakOnMax: cfg.autoBreakOnMax ?? true,
        cooldownMinutes: nextCooldown,
      });

      if (liveAnalyticsStopped) {
        const paused = getPausedPricingRules();
        paused[pid] = {
          ...(paused[pid] || {}),
          continuousPurchaseEnabled: false,
          salesThreshold: countVal,
          lowDemandThreshold: nextLowDemand,
          cooldownMinutes: nextCooldown,
        };
        savePausedPricingRules(paused);
      }

      notify(
        `${entry.product.name} will increase by +₹${raiseVal} every ${countVal} customer order(s) (auto-resets to ₹${FIXED_MIN_PRICE} if exceeding ₹${FIXED_MAX_PRICE}).`
      );
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setBusyAction('');
    }
  };

  return (
    <DashboardShell
      title="Price & Trigger Manipulation"
      description="Make drink prices higher or lower in one tap, check buying speed, and manage automatic price triggers easily."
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
                await loadPricingData({ silent: true, includeHistory: true });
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
          <RefreshButton
            refreshing={refreshing}
            onClick={async () => {
              await Promise.all([
                loadPricingData({
                  silent: true,
                  showRefreshing: true,
                  includeHistory: true,
                  syncTargets: true,
                }),
                refreshUser(),
              ]);
              notify('All drink prices and rules refreshed.');
            }}
            label="Refresh Prices"
            activeLabel="Refreshing..."
          />
        </>
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="View-Only Access: You can see live drink prices and sales speed. Only the Main Owner can change prices or edit automatic rules." />
      )}

      {/* Simple Sub-Module Switcher */}
      <div className="mb-5 rounded-2xl bg-white border border-[#E5E7EB] p-2 shadow-sm inline-flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('prices')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'prices'
              ? 'bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white shadow-sm'
              : 'text-[#6B7280] hover:text-[#1E1B4B] hover:bg-[#FAFAFC]'
          }`}
        >
          <Activity className="h-4 w-4" />
          <span>Change Drink Prices</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('triggers')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
            activeTab === 'triggers'
              ? 'bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white shadow-sm'
              : 'text-[#6B7280] hover:text-[#1E1B4B] hover:bg-[#FAFAFC]'
          }`}
        >
          <Zap className="h-4 w-4" />
          <span>Trigger Manipulation</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-96 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : activeTab === 'prices' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {items.map((entry, idx) => {
            const { product, config, inventory, cooldown, latestHistory } = entry;
            const pid = product._id;
            const eff = applyDropBaseline(pid, {
              availableStock: inventory?.availableStock ?? 0,
              soldStock: inventory?.soldStock ?? 0,
              reservedStock: inventory?.reservedStock ?? 0,
              lowStockThreshold: inventory?.lowStockThreshold ?? config.lowStockThreshold ?? 10,
            });
            const availableStock = eff.availableStock;
            const lowStockThreshold = eff.lowStockThreshold;
            const piecesSold = eff.piecesSold;
            const isLowStock = availableStock <= lowStockThreshold;
            const effectiveDemand =
              eff.needsSetup || liveAnalyticsStopped
                ? 'PAUSED'
                : isLowStock
                  ? 'HIGH'
                  : config.currentDemandState || 'NORMAL';
            const color = getBeverageColor(product.name, idx);
            const wholeIncrease = Math.max(1, Math.round(Number(config.increaseAmount ?? 2)));
            const wholeDecrease = Math.max(1, Math.round(Number(config.decreaseAmount ?? 1)));

            const span = Math.max(FIXED_MAX_PRICE - FIXED_MIN_PRICE, 1);
            const pct = Math.min(
              100,
              Math.max(0, ((product.currentPrice - FIXED_MIN_PRICE) / span) * 100)
            );

            return (
              <div
                key={pid}
                className="relative overflow-hidden rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col gap-4"
              >
                <ProductCardBackground src={product.image} alt={product.name} />
                {/* Card Header */}
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-extrabold text-[#1E1B4B]">{product.name}</h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            effectiveDemand === 'PAUSED'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : DEMAND_BADGE[effectiveDemand] || DEMAND_BADGE.NORMAL
                          }`}
                        >
                          {effectiveDemand === 'PAUSED'
                            ? 'New Day (Paused)'
                            : formatDemandLabel(effectiveDemand)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#6B7280]">
                        <span>
                          Left:{' '}
                          <strong
                            className={`font-mono ${
                              isLowStock ? 'text-[#EF4444]' : 'text-[#1E1B4B]'
                            }`}
                          >
                            {formatVolume(availableStock, eff.servingMl)}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          Served:{' '}
                          <strong className="font-mono text-[#1E1B4B]">
                            {formatVolume(piecesSold, eff.servingMl)}
                          </strong>
                        </span>
                        <span>•</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            liveAnalyticsStopped || Number(config.cooldownMinutes) >= 720
                              ? 'text-[#6B7280]'
                              : cooldown?.active
                                ? 'text-amber-600'
                                : 'text-[#22C55E]'
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          {liveAnalyticsStopped || Number(config.cooldownMinutes) >= 720
                            ? 'Auto Paused'
                            : cooldown?.active
                              ? `Wait ${formatWaitTime(cooldown.remainingSeconds)}`
                              : 'Ready Now'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-3xl font-extrabold font-mono text-[#1E1B4B]">
                      {formatINR(product.currentPrice)}
                    </p>
                    <p className="text-xs font-medium text-[#6B7280]">
                      Fixed Range: {formatINR(FIXED_MIN_PRICE)} – {formatINR(FIXED_MAX_PRICE)}
                    </p>
                  </div>
                </div>

                {/* Price Bar + Simple Line Chart */}
                <div className="relative z-10 space-y-2">
                  <div className="h-2.5 w-full rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: color }}
                    />
                  </div>
                  <PriceSparkline
                    history={histories[pid] || []}
                    color={color}
                    minPrice={FIXED_MIN_PRICE}
                    maxPrice={FIXED_MAX_PRICE}
                  />
                  {latestHistory && (
                    <p className="text-xs text-[#6B7280] truncate">
                      Last change:{' '}
                      <span className="font-semibold text-[#1E1B4B]">
                        {formatPriceChangeLabel(latestHistory.changeType)}
                      </span>
                      {latestHistory.reason
                        ? ` — ${formatPlainReason(latestHistory.reason)}`
                        : ''}
                    </p>
                  )}
                </div>

                {/* Big, Simple Daily Price Buttons */}
                <div className="relative z-10 rounded-xl bg-[#F8F7FC]/95 backdrop-blur-[1px] border border-[#E5E7EB] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#1E1B4B] flex items-center gap-1.5">
                      <Activity className="h-4 w-4 text-[#6D3FE0]" />
                      Change Price Now
                    </span>

                    <button
                      type="button"
                      disabled={!isPrimaryOwner}
                      onClick={() => setRuleModalItem(entry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-bold text-[#6D3FE0] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Automatic Rules</span>
                    </button>
                  </div>

                  {/* Huge Everyday Up / Down Buttons */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={
                        !isPrimaryOwner ||
                        busyAction === `${pid}-increase` ||
                        product.currentPrice >= FIXED_MAX_PRICE
                      }
                      onClick={() => handleManualAdjust(pid, 'increase')}
                      className="h-11 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#22C55E] hover:brightness-95 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      <span>
                        Make Higher (
                        {customSteps[pid] ? `+₹${customSteps[pid]}` : `+₹${wholeIncrease}`}
                        )
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        !isPrimaryOwner ||
                        busyAction === `${pid}-decrease` ||
                        product.currentPrice <= FIXED_MIN_PRICE
                      }
                      onClick={() => handleManualAdjust(pid, 'decrease')}
                      className="h-11 inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-[#EF4444] hover:brightness-95 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      <Minus className="h-4 w-4" />
                      <span>
                        Make Lower (
                        {customSteps[pid] ? `-₹${customSteps[pid]}` : `-₹${wholeDecrease}`}
                        )
                      </span>
                    </button>
                  </div>

                  {/* Simple Optional Amount & Note */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      disabled={!isPrimaryOwner}
                      value={customSteps[pid] ?? ''}
                      onChange={(e) =>
                        setCustomSteps((prev) => ({ ...prev, [pid]: e.target.value }))
                      }
                      placeholder={`Change by whole ₹ (normal +₹${wholeIncrease} / -₹${wholeDecrease})`}
                      className="h-10 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={!isPrimaryOwner}
                      value={manualReasons[pid] ?? ''}
                      onChange={(e) =>
                        setManualReasons((prev) => ({ ...prev, [pid]: e.target.value }))
                      }
                      placeholder="Short note (optional, e.g. Busy crowd)"
                      className="h-10 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                    />
                  </div>

                  {/* Raise Price Only After X Customer Orders (Any Bottle Count) */}
                  <div className="rounded-xl bg-white border border-[#6D3FE0]/25 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1E1B4B]">
                        Auto Raise After How Many Orders?
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          Number(config.salesThreshold) < 90000
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {Number(config.salesThreshold) < 90000
                          ? `Active: +₹${wholeIncrease} every ${config.salesThreshold} orders (${config.ordersSinceLastStep || 0}/${config.salesThreshold} bills)`
                          : 'Paused (New Day)'}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div className="flex-1">
                        <label className="block text-[10px] font-semibold text-[#6B7280] mb-0.5">
                          Orders Needed (e.g. 5 or 10)
                        </label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          disabled={!isPrimaryOwner}
                          value={salesCountTargets[pid] ?? '5'}
                          onChange={(e) =>
                            setSalesCountTargets((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          className="w-full h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs font-mono font-bold text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                        />
                      </div>

                      <div className="flex-1">
                        <label className="block text-[10px] font-semibold text-[#6B7280] mb-0.5">
                          Raise Price By (₹)
                        </label>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          disabled={!isPrimaryOwner}
                          value={raiseAmounts[pid] ?? String(wholeIncrease)}
                          onChange={(e) =>
                            setRaiseAmounts((prev) => ({ ...prev, [pid]: e.target.value }))
                          }
                          className="w-full h-9 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs font-mono font-bold text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={!isPrimaryOwner || busyAction === `${pid}-count-rule`}
                        onClick={() => handleSaveCountRule(entry)}
                        className="sm:mt-4 h-9 px-3.5 rounded-lg bg-[#6D3FE0] hover:bg-[#5B2BD6] text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {busyAction === `${pid}-count-rule` ? 'Saving...' : 'Save Rule'}
                      </button>
                    </div>
                  </div>

                  {/* Check Sales Speed Automatically */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E5E7EB]">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isPrimaryOwner}
                        checked={Boolean(skipWaitTimers[pid])}
                        onChange={(e) =>
                          setSkipWaitTimers((prev) => ({ ...prev, [pid]: e.target.checked }))
                        }
                        className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                      />
                      <span>Change now (skip wait time)</span>
                    </label>

                    <button
                      type="button"
                      disabled={!isPrimaryOwner || busyAction === `${pid}-check`}
                      onClick={() => handleAutoCheckNow(pid)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#6D3FE0] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Check Sales &amp; Update Price</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Trigger Manipulation Tab — Instant Price Controls & Auto Triggers */
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#F3EEFF] border border-[#6D3FE0]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-[#6D3FE0] text-white flex items-center justify-center shrink-0">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-[#1E1B4B]">
                  Quick Price &amp; Trigger Manipulation
                </p>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Tap a preset amount or type any Rupee price to change what customers see right
                  away. Use Automatic Rules on any drink to turn on busy-time or quiet-time triggers.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {items.map((entry) => {
              const { product, config, inventory } = entry;
              const pid = product._id;
              const eff = applyDropBaseline(pid, {
                availableStock: inventory?.availableStock ?? 0,
              });
              const availableStock = eff.availableStock;
              const midpoint = Math.round((FIXED_MIN_PRICE + FIXED_MAX_PRICE) / 2);

              return (
                <div
                  key={pid}
                  className="relative overflow-hidden rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col gap-4"
                >
                  <ProductCardBackground src={product.image} alt={product.name} />

                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                      <div>
                        <h3 className="text-lg font-extrabold text-[#1E1B4B]">{product.name}</h3>
                        <p className="text-xs text-[#6B7280]">
                          Left:{' '}
                          <strong className="text-[#1E1B4B]">
                            {formatVolume(availableStock, eff.servingMl)}
                          </strong>{' '}
                          • Fixed Range:{' '}
                          <strong className="font-mono text-[#1E1B4B]">
                            {formatINR(FIXED_MIN_PRICE)} – {formatINR(FIXED_MAX_PRICE)}
                          </strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="block text-[10px] font-bold uppercase text-[#6B7280]">
                          Price Now
                        </span>
                        <span className="text-2xl font-extrabold font-mono text-[#1E1B4B]">
                          {formatINR(product.currentPrice)}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() => setRuleModalItem(entry)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-bold text-[#6D3FE0] cursor-pointer disabled:opacity-50"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>Automatic Rules</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Tap Preset Prices */}
                  <div className="relative z-10 rounded-xl bg-[#F3EEFF]/80 border border-[#6D3FE0]/25 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1E1B4B]">
                        Pick Quick Price or Type Any Amount
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!isPrimaryOwner}
                          onClick={() =>
                            setTargetPrices((prev) => ({
                              ...prev,
                              [pid]: String(FIXED_MIN_PRICE),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-50"
                        >
                          Base {formatINR(FIXED_MIN_PRICE)}
                        </button>
                        <button
                          type="button"
                          disabled={!isPrimaryOwner}
                          onClick={() =>
                            setTargetPrices((prev) => ({ ...prev, [pid]: String(midpoint) }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-50"
                        >
                          Middle {formatINR(midpoint)}
                        </button>
                        <button
                          type="button"
                          disabled={!isPrimaryOwner}
                          onClick={() =>
                            setTargetPrices((prev) => ({
                              ...prev,
                              [pid]: String(FIXED_MAX_PRICE),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-50"
                        >
                          Max {formatINR(FIXED_MAX_PRICE)}
                        </button>
                        <button
                          type="button"
                          disabled={!isPrimaryOwner}
                          onClick={() =>
                            setTargetPrices((prev) => ({
                              ...prev,
                              [pid]: String(
                                clampWholeMarketPrice(config.priceBreakTarget, FIXED_MIN_PRICE)
                              ),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-xs font-mono font-bold text-[#6D3FE0] cursor-pointer disabled:opacity-50"
                        >
                          Saved {formatINR(clampWholeMarketPrice(config.priceBreakTarget, FIXED_MIN_PRICE))}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        min={FIXED_MIN_PRICE}
                        max={FIXED_MAX_PRICE}
                        step={1}
                        disabled={!isPrimaryOwner}
                        value={targetPrices[pid] ?? ''}
                        onChange={(e) =>
                          setTargetPrices((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        placeholder={`Price (${product.minPrice}–${product.maxPrice})`}
                        className="sm:w-32 h-10 rounded-xl bg-white border border-[#E5E7EB] px-3 text-sm font-mono font-bold text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                      />
                      <input
                        type="text"
                        disabled={!isPrimaryOwner}
                        value={targetReasons[pid] ?? ''}
                        onChange={(e) =>
                          setTargetReasons((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        placeholder="Short note (optional, e.g. Afternoon offer)"
                        className="flex-1 h-10 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                      />
                      <button
                        type="button"
                        disabled={
                          !isPrimaryOwner ||
                          !config.manualPriceBreak ||
                          busyAction === `${pid}-trigger`
                        }
                        onClick={() => handleApplyDirectPrice(pid)}
                        className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>Set Price Now</span>
                      </button>
                    </div>

                    {!config.manualPriceBreak && (
                      <p className="text-xs font-semibold text-amber-700">
                        Quick price set is turned off right now — click &quot;Automatic Rules&quot;
                        to turn it on.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <PricingRuleModal
        open={Boolean(ruleModalItem)}
        item={ruleModalItem}
        onClose={() => setRuleModalItem(null)}
        onSave={handleSaveRules}
      />
    </DashboardShell>
  );
}
