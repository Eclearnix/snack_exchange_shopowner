import { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import {
  formatVolume,
  getJuiceSpec,
  litresToServings,
  servingsToLitres,
} from '../../utils/format';
import {
  FIXED_MAX_PRICE,
  FIXED_MIN_PRICE,
  clampWholeMarketPrice,
} from '../../utils/wholeRupees';

export default function PricingRuleModal({ open, item, onClose, onSave }) {
  const product = item?.product;
  const config = item?.config;
  const servingMl = getJuiceSpec(product?._id).servingMl;

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open || !config || !product) return;
    setForm({
      initialPrice: clampWholeMarketPrice(config.initialPrice ?? product.currentPrice, FIXED_MIN_PRICE),
      minPrice: FIXED_MIN_PRICE,
      maxPrice: FIXED_MAX_PRICE,
      increaseAmount: Math.max(1, Math.round(config.increaseAmount ?? 2)),
      decreaseAmount: Math.max(1, Math.round(config.decreaseAmount ?? 1)),
      evaluationWindowMinutes: config.evaluationWindowMinutes ?? 15,
      salesThreshold: config.salesThreshold ?? 10,
      lowDemandThreshold: config.lowDemandThreshold ?? 2,
      lowStockThreshold: servingsToLitres(
        config.lowStockThreshold ?? item?.inventory?.lowStockThreshold ?? 10,
        servingMl
      ),
      cooldownMinutes: config.cooldownMinutes ?? 0,
      continuousPurchaseEnabled: Boolean(config.continuousPurchaseEnabled),
      continuousPurchaseAmount:
        config.continuousPurchaseAmount !== null && config.continuousPurchaseAmount !== undefined
          ? String(Math.max(1, Math.round(Number(config.continuousPurchaseAmount) || 1)))
          : '',
      continuousPurchaseOrderCount: config.continuousPurchaseOrderCount ?? 2,
      continuousPurchaseWindowMinutes: config.continuousPurchaseWindowMinutes ?? 10,
      autoPriceBreak: Boolean(config.autoPriceBreak),
      autoBreakOnMax: config.autoBreakOnMax ?? true,
      manualPriceBreak: config.manualPriceBreak ?? true,
      priceBreakTarget: clampWholeMarketPrice(config.priceBreakTarget, FIXED_MIN_PRICE),
    });
  }, [open, config, product, item, servingMl]);

  if (!open || !form || !product) return null;

  const handleField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const minPrice = FIXED_MIN_PRICE;
    const maxPrice = FIXED_MAX_PRICE;
    const initialPrice = Number(form.initialPrice);
    const increaseAmount = Number(form.increaseAmount);
    const decreaseAmount = Number(form.decreaseAmount);
    const continuousPurchaseAmount =
      form.continuousPurchaseAmount.trim() === ''
        ? null
        : Number(form.continuousPurchaseAmount);
    const priceBreakTarget = Number(form.priceBreakTarget);
    const salesThreshold = Number(form.salesThreshold);
    const lowDemandThreshold = Number(form.lowDemandThreshold);

    const lowStockServings = litresToServings(form.lowStockThreshold, servingMl);

    if (
      !Number.isInteger(initialPrice) ||
      !Number.isInteger(increaseAmount) ||
      increaseAmount < 1 ||
      !Number.isInteger(decreaseAmount) ||
      decreaseAmount < 1 ||
      !Number.isInteger(priceBreakTarget) ||
      (continuousPurchaseAmount !== null &&
        (!Number.isInteger(continuousPurchaseAmount) || continuousPurchaseAmount < 1))
    ) {
      toast.error('All prices and Rupee raise/lower steps must be whole Rupees (e.g. ₹1, ₹2, ₹25 — no decimals).');
      return;
    }
    if (initialPrice < minPrice || initialPrice > maxPrice) {
      toast.error(`Starting price must stay between constant ₹${minPrice} and ₹${maxPrice}.`);
      return;
    }
    if (priceBreakTarget < minPrice || priceBreakTarget > maxPrice) {
      toast.error(`Saved trigger price must stay between constant ₹${minPrice} and ₹${maxPrice}.`);
      return;
    }
    if (lowDemandThreshold >= salesThreshold) {
      toast.error('Slow orders count must be smaller than Raise After Orders count.');
      return;
    }
    if (!Number.isInteger(lowStockServings) || lowStockServings < 0) {
      toast.error(`Low soda alert must divide cleanly by ${servingMl} ml.`);
      return;
    }

    const payload = {
      initialPrice,
      minPrice,
      maxPrice,
      increaseAmount,
      decreaseAmount,
      evaluationWindowMinutes: Number(form.evaluationWindowMinutes),
      salesThreshold,
      lowDemandThreshold,
      lowStockThreshold: lowStockServings,
      cooldownMinutes: Number(form.cooldownMinutes),
      continuousPurchaseEnabled: Boolean(form.continuousPurchaseEnabled),
      continuousPurchaseAmount,
      continuousPurchaseOrderCount: Number(form.continuousPurchaseOrderCount),
      continuousPurchaseWindowMinutes: Number(form.continuousPurchaseWindowMinutes),
      autoPriceBreak: Boolean(form.autoPriceBreak),
      autoBreakOnMax: Boolean(form.autoBreakOnMax),
      manualPriceBreak: Boolean(form.manualPriceBreak),
      priceBreakTarget,
    };

    setSaving(true);
    try {
      await onSave(product._id, payload);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#1E1B4B]">
                Automatic Price Rules — {product.name}
              </h2>
              <p className="text-xs text-[#6B7280]">
                Choose how prices move by themselves when customers buy fast or slow.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1E1B4B] hover:bg-gray-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* 1. Price Limits & Steps */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0] mb-2.5">
              1. Lowest, Highest &amp; Change Amount
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Starting Price (₹)
                </label>
                <input
                  type="number"
                  min={FIXED_MIN_PRICE}
                  max={FIXED_MAX_PRICE}
                  step={1}
                  required
                  value={form.initialPrice}
                  onChange={(e) => handleField('initialPrice', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Base Price (Fixed)
                </label>
                <input
                  type="number"
                  readOnly
                  value={FIXED_MIN_PRICE}
                  title="Base price is constant at ₹25"
                  className="w-full rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] px-3 py-2 text-xs font-mono font-bold text-[#6B7280] cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Max Price (Fixed)
                </label>
                <input
                  type="number"
                  readOnly
                  value={FIXED_MAX_PRICE}
                  title="Max price is constant at ₹35"
                  className="w-full rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] px-3 py-2 text-xs font-mono font-bold text-[#6B7280] cursor-not-allowed"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#22C55E] mb-1">
                  + Raise By (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={form.increaseAmount}
                  onChange={(e) => handleField('increaseAmount', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#EF4444] mb-1">
                  - Lower By (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={form.decreaseAmount}
                  onChange={(e) => handleField('decreaseAmount', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
            </div>
          </div>

          {/* 2. Customer Buying Speed & Low Soda */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0] mb-2.5">
              2. Buying Speed &amp; Low Soda Alerts
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Check Every (mins)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.evaluationWindowMinutes}
                  onChange={(e) => handleField('evaluationWindowMinutes', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Raise After Orders
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.salesThreshold}
                  onChange={(e) => handleField('salesThreshold', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Slow Orders (count)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.lowDemandThreshold}
                  onChange={(e) => handleField('lowDemandThreshold', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Low Soda Alert (L)
                </label>
                <input
                  type="number"
                  min={0}
                  step={servingMl / 1000}
                  required
                  value={form.lowStockThreshold}
                  onChange={(e) => handleField('lowStockThreshold', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
                {Number.isInteger(litresToServings(form.lowStockThreshold, servingMl)) && (
                  <p className="mt-1 text-[10px] text-[#6B7280]">
                    {formatVolume(litresToServings(form.lowStockThreshold, servingMl), servingMl)}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Wait Time (mins)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.cooldownMinutes}
                  onChange={(e) => handleField('cooldownMinutes', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
            </div>
          </div>

          {/* 3. Sudden Order Burst (Keep Off to Avoid Frequent Jumps) */}
          <div className="rounded-xl bg-[#F8F7FC] border border-[#E5E7EB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0]">
                  3. Quick Order Burst Rise
                </h3>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  Leave <strong>Turn On</strong> unchecked so price rises strictly by your{' '}
                  <strong>Raise After Orders</strong> count (e.g. 5 or 10 customer orders).
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.continuousPurchaseEnabled}
                  onChange={(e) => handleField('continuousPurchaseEnabled', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Turn On</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Rise Amount (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  placeholder={`Same as Raise By (₹${form.increaseAmount})`}
                  value={form.continuousPurchaseAmount}
                  onChange={(e) => handleField('continuousPurchaseAmount', e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Orders Needed
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.continuousPurchaseOrderCount}
                  onChange={(e) => handleField('continuousPurchaseOrderCount', e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Within Minutes
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.continuousPurchaseWindowMinutes}
                  onChange={(e) => handleField('continuousPurchaseWindowMinutes', e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
            </div>
          </div>

          {/* 4. Trigger Manipulation Controls */}
          <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0]">
              4. Quick Price Triggers
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoBreakOnMax}
                  onChange={(e) => handleField('autoBreakOnMax', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Auto Reset to ₹{FIXED_MIN_PRICE} Above ₹{FIXED_MAX_PRICE}</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoPriceBreak}
                  onChange={(e) => handleField('autoPriceBreak', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Auto Lower When Quiet</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.manualPriceBreak}
                  onChange={(e) => handleField('manualPriceBreak', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Allow Quick Price Set</span>
              </label>

              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Saved Trigger Price (₹)
                </label>
                <input
                  type="number"
                  min={FIXED_MIN_PRICE}
                  max={FIXED_MAX_PRICE}
                  step={1}
                  required
                  value={form.priceBreakTarget}
                  onChange={(e) => handleField('priceBreakTarget', e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#1E1B4B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving Rules...' : 'Save Rules'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
