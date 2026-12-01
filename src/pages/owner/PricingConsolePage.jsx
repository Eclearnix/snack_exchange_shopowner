import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Flame,
  Minus,
  Play,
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
import {
  evaluateProductPricing,
  getOwnerPricing,
  getPriceHistory,
  manualAdjustPrice,
  triggerPriceBreak,
  updateOwnerPricingConfig,
} from '../../services/pricing.service';
import { getBeverageColor } from '../../utils/beverageColors';
import { formatINR } from '../../utils/format';

const DEMAND_BADGE = {
  HIGH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NORMAL: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  LOW: 'bg-red-50 text-red-700 border-red-200',
};

function formatCooldown(seconds) {
  if (!seconds || seconds <= 0) return 'Ready';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function PricingConsolePage() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const { socket } = useSocket();
  const [items, setItems] = useState([]);
  const [histories, setHistories] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Per-card control states keyed by productId
  const [customSteps, setCustomSteps] = useState({});
  const [manualReasons, setManualReasons] = useState({});
  const [breakTargets, setBreakTargets] = useState({});
  const [breakReasons, setBreakReasons] = useState({});
  const [ignoreCooldowns, setIgnoreCooldowns] = useState({});
  const [busyAction, setBusyAction] = useState('');
  const [ruleModalItem, setRuleModalItem] = useState(null);

  const notify = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 6000);
  };

  const loadPricingData = useCallback(
    async ({
      silent = false,
      showRefreshing = false,
      includeHistory = true,
      syncBreakTargets = false,
    } = {}) => {
      if (!silent) setLoading(true);
      else if (showRefreshing) setRefreshing(true);
      setError('');
      try {
        const res = await getOwnerPricing();
        const list = res.data.items || [];
        setItems(list);

        setBreakTargets((prev) => {
          const next = { ...prev };
          for (const entry of list) {
            const pid = entry.product._id;
            if (syncBreakTargets || next[pid] === undefined) {
              next[pid] = String(entry.config.priceBreakTarget ?? entry.product.minPrice);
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
          setError(err.message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    loadPricingData();
  }, [loadPricingData]);

  const pollPricing = useCallback(() => {
    loadPricingData({ silent: true, includeHistory: true });
  }, [loadPricingData]);
  useFallbackPoll(pollPricing, 15000);

  // Tick active cooldown timers every second
  useEffect(() => {
    const hasCooldown = items.some((it) => it.cooldown?.active && it.cooldown?.remainingSeconds > 0);
    if (!hasCooldown) return undefined;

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

  // Live Socket.IO updates
  useEffect(() => {
    if (!socket) return undefined;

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
  }, [socket, loadPricingData]);

  const handleManualAdjust = async (productId, direction) => {
    setBusyAction(`${productId}-${direction}`);
    setError('');
    try {
      const rawStep = customSteps[productId];
      const amount = rawStep && Number(rawStep) > 0 ? Number(rawStep) : undefined;
      const reason = manualReasons[productId] || '';
      const res = await manualAdjustPrice(productId, { direction, amount, reason });
      notify(res.message);
      setManualReasons((prev) => ({ ...prev, [productId]: '' }));
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleEvaluateNow = async (productId) => {
    setBusyAction(`${productId}-evaluate`);
    setError('');
    try {
      const res = await evaluateProductPricing(productId, {
        ignoreCooldown: Boolean(ignoreCooldowns[productId]),
      });
      notify(res.message);
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleTriggerPriceBreak = async (productId, targetOverride) => {
    setBusyAction(`${productId}-break`);
    setError('');
    try {
      const targetPrice = Number(targetOverride ?? breakTargets[productId]);
      if (!Number.isFinite(targetPrice) || targetPrice < 1) {
        throw new Error('Enter a valid price break target.');
      }
      const reason = breakReasons[productId] || '';
      const res = await triggerPriceBreak(productId, { targetPrice, reason });
      notify(res.message);
      setBreakReasons((prev) => ({ ...prev, [productId]: '' }));
      await loadPricingData({ silent: true, includeHistory: false });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveRules = async (productId, payload) => {
    const res = await updateOwnerPricingConfig(productId, payload);
    notify(res.message || 'Pricing configuration saved.');
    setBreakTargets((prev) => ({ ...prev, [productId]: String(payload.priceBreakTarget) }));
    await loadPricingData({ silent: true, includeHistory: false });
  };

  return (
    <DashboardShell
      title="Pricing & Price-Break Console"
      description="Control live market prices, trigger instant Price Breaks, evaluate demand, and configure continuous-purchase rules."
      actions={
        <RefreshButton
          refreshing={refreshing}
          onClick={async () => {
            await Promise.all([
              loadPricingData({
                silent: true,
                showRefreshing: true,
                includeHistory: true,
                syncBreakTargets: true,
              }),
              refreshUser(),
            ]);
            notify('Market prices, rules, and history synced.');
          }}
          label="Sync Market"
          activeLabel="Syncing..."
        />
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="Normal Owner (View-Only): You can monitor live prices, demand states, and price history charts. Only the Primary Owner can adjust prices, edit rules, or trigger Price Breaks." />
      )}

      {feedback && (
        <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-96 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {items.map((entry, idx) => {
            const { product, config, inventory, cooldown, latestHistory } = entry;
            const pid = product._id;
            const availableStock = inventory?.availableStock ?? 0;
            const lowStockThreshold = inventory?.lowStockThreshold ?? config.lowStockThreshold ?? 10;
            const piecesSold = (inventory?.soldStock ?? 0) + (inventory?.reservedStock ?? 0);
            const isLowStock = availableStock <= lowStockThreshold;
            const effectiveDemand = isLowStock ? 'HIGH' : config.currentDemandState || 'NORMAL';
            const color = getBeverageColor(product.name, idx);
            const midpoint = Math.round(((product.minPrice + product.maxPrice) / 2) * 2) / 2;

            const span = Math.max(product.maxPrice - product.minPrice, 1);
            const pct = Math.min(
              100,
              Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100)
            );

            return (
              <div
                key={pid}
                className="relative overflow-hidden rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm flex flex-col gap-4"
              >
                <ProductCardBackground src={product.image} alt={product.name} />
                {/* Header */}
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-extrabold text-[#1E1B4B]">{product.name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            DEMAND_BADGE[effectiveDemand] || DEMAND_BADGE.NORMAL
                          }`}
                        >
                          {effectiveDemand} DEMAND
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[#6B7280]">
                        <span>
                          Available:{' '}
                          <strong
                            className={`font-mono ${
                              isLowStock ? 'text-[#EF4444]' : 'text-[#1E1B4B]'
                            }`}
                          >
                            {availableStock}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          Pieces Sold:{' '}
                          <strong className="font-mono text-[#1E1B4B]">{piecesSold}</strong>
                        </span>
                        <span>•</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            cooldown?.active ? 'text-amber-600' : 'text-[#22C55E]'
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {cooldown?.active
                            ? `Cooldown: ${formatCooldown(cooldown.remainingSeconds)}`
                            : 'Cooldown: Ready'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-extrabold font-mono text-[#1E1B4B]">
                      {formatINR(product.currentPrice)}
                    </p>
                    <p className="text-[11px] font-mono text-[#6B7280]">
                      Bounds {formatINR(product.minPrice)} – {formatINR(product.maxPrice)}
                    </p>
                  </div>
                </div>

                {/* Bounds Bar + Mini Chart */}
                <div className="relative z-10 space-y-2">
                  <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: color }}
                    />
                  </div>
                  <PriceSparkline
                    history={histories[pid] || []}
                    color={color}
                    minPrice={product.minPrice}
                    maxPrice={product.maxPrice}
                  />
                  {latestHistory && (
                    <p className="text-[11px] text-[#6B7280] truncate">
                      Last move: <span className="font-semibold text-[#1E1B4B]">{latestHistory.changeType}</span> —{' '}
                      {latestHistory.reason}
                    </p>
                  )}
                </div>

                {/* Quick Manual Step Controls + Evaluate */}
                <div className="relative z-10 rounded-xl bg-[#F8F7FC]/90 backdrop-blur-[1px] border border-[#E5E7EB] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1E1B4B] flex items-center gap-1.5">
                      <Activity className="h-3.5 w-3.5 text-[#6D3FE0]" />
                      Manual Adjustment &amp; Demand Eval
                    </span>

                    <div className="flex items-center gap-2">
                      {config.continuousPurchaseEnabled && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F3EEFF] text-[#6D3FE0] text-[10px] font-bold">
                          <Flame className="h-3 w-3" />
                          Surge +{formatINR(config.continuousPurchaseAmount ?? config.increaseAmount)}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() => setRuleModalItem(entry)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-[11px] font-bold text-[#6D3FE0] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <SlidersHorizontal className="h-3 w-3" />
                        <span>Edit Rules</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0.5}
                      step="0.5"
                      disabled={!isPrimaryOwner}
                      value={customSteps[pid] ?? ''}
                      onChange={(e) =>
                        setCustomSteps((prev) => ({ ...prev, [pid]: e.target.value }))
                      }
                      placeholder={`Custom step (default +₹${config.increaseAmount} / -₹${config.decreaseAmount})`}
                      className="h-9 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={!isPrimaryOwner}
                      value={manualReasons[pid] ?? ''}
                      onChange={(e) =>
                        setManualReasons((prev) => ({ ...prev, [pid]: e.target.value }))
                      }
                      placeholder="Optional adjustment note..."
                      className="h-9 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        !isPrimaryOwner ||
                        busyAction === `${pid}-increase` ||
                        product.currentPrice >= product.maxPrice
                      }
                      onClick={() => handleManualAdjust(pid, 'increase')}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#22C55E] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        Increase (
                        {customSteps[pid] ? `+₹${customSteps[pid]}` : `+₹${config.increaseAmount}`})
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        !isPrimaryOwner ||
                        busyAction === `${pid}-decrease` ||
                        product.currentPrice <= product.minPrice
                      }
                      onClick={() => handleManualAdjust(pid, 'decrease')}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#EF4444] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Minus className="h-3.5 w-3.5" />
                      <span>
                        Decrease (
                        {customSteps[pid] ? `-₹${customSteps[pid]}` : `-₹${config.decreaseAmount}`})
                      </span>
                    </button>

                    <div className="ml-auto flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B7280] cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isPrimaryOwner}
                          checked={Boolean(ignoreCooldowns[pid])}
                          onChange={(e) =>
                            setIgnoreCooldowns((prev) => ({ ...prev, [pid]: e.target.checked }))
                          }
                          className="h-3.5 w-3.5 rounded accent-[#6D3FE0] cursor-pointer"
                        />
                        <span>Ignore cooldown</span>
                      </label>

                      <button
                        type="button"
                        disabled={!isPrimaryOwner || busyAction === `${pid}-evaluate`}
                        onClick={() => handleEvaluateNow(pid)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1E1B4B] hover:bg-[#6D3FE0] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" />
                        <span>Evaluate Now</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Dedicated Manual Price Break Control */}
                <div className="relative z-10 rounded-xl bg-[#F3EEFF]/80 backdrop-blur-[1px] border border-[#6D3FE0]/25 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Zap className="h-4 w-4 text-[#6D3FE0]" />
                      <span className="text-xs font-extrabold text-[#1E1B4B]">
                        Manual Price Break Trigger
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() =>
                          setBreakTargets((prev) => ({ ...prev, [pid]: String(product.minPrice) }))
                        }
                        className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-[10px] font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-50"
                      >
                        Min {formatINR(product.minPrice)}
                      </button>
                      <button
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() =>
                          setBreakTargets((prev) => ({ ...prev, [pid]: String(midpoint) }))
                        }
                        className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-[10px] font-mono font-bold text-[#1E1B4B] cursor-pointer disabled:opacity-50"
                      >
                        Mid {formatINR(midpoint)}
                      </button>
                      <button
                        type="button"
                        disabled={!isPrimaryOwner}
                        onClick={() =>
                          setBreakTargets((prev) => ({
                            ...prev,
                            [pid]: String(config.priceBreakTarget),
                          }))
                        }
                        className="px-2 py-0.5 rounded-md bg-white border border-[#E5E7EB] hover:border-[#6D3FE0] text-[10px] font-mono font-bold text-[#6D3FE0] cursor-pointer disabled:opacity-50"
                      >
                        Rule {formatINR(config.priceBreakTarget)}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="number"
                      min={product.minPrice}
                      max={product.maxPrice}
                      step="0.5"
                      disabled={!isPrimaryOwner}
                      value={breakTargets[pid] ?? ''}
                      onChange={(e) =>
                        setBreakTargets((prev) => ({ ...prev, [pid]: e.target.value }))
                      }
                      placeholder={`Target (${product.minPrice}–${product.maxPrice})`}
                      className="sm:w-32 h-9 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-mono font-bold text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                    />
                    <input
                      type="text"
                      disabled={!isPrimaryOwner}
                      value={breakReasons[pid] ?? ''}
                      onChange={(e) =>
                        setBreakReasons((prev) => ({ ...prev, [pid]: e.target.value }))
                      }
                      placeholder="Price break reason (e.g. Happy hour market reset)..."
                      className="flex-1 h-9 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={
                        !isPrimaryOwner ||
                        !config.manualPriceBreak ||
                        busyAction === `${pid}-break`
                      }
                      onClick={() => handleTriggerPriceBreak(pid)}
                      className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>Trigger Price Break</span>
                    </button>
                  </div>

                  {!config.manualPriceBreak && (
                    <p className="text-[11px] font-semibold text-amber-700">
                      Manual price break is disabled in rules — click &quot;Edit Rules&quot; to enable it.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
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
