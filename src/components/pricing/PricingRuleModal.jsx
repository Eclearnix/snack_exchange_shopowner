import { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

export default function PricingRuleModal({ open, item, onClose, onSave }) {
  const product = item?.product;
  const config = item?.config;

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !config || !product) return;
    setError('');
    setForm({
      initialPrice: config.initialPrice ?? product.currentPrice,
      minPrice: config.minPrice ?? product.minPrice,
      maxPrice: config.maxPrice ?? product.maxPrice,
      increaseAmount: config.increaseAmount ?? 2,
      decreaseAmount: config.decreaseAmount ?? 1,
      evaluationWindowMinutes: config.evaluationWindowMinutes ?? 15,
      salesThreshold: config.salesThreshold ?? 10,
      lowDemandThreshold: config.lowDemandThreshold ?? 2,
      lowStockThreshold: config.lowStockThreshold ?? item?.inventory?.lowStockThreshold ?? 10,
      cooldownMinutes: config.cooldownMinutes ?? 5,
      continuousPurchaseEnabled: config.continuousPurchaseEnabled ?? true,
      continuousPurchaseAmount:
        config.continuousPurchaseAmount !== null && config.continuousPurchaseAmount !== undefined
          ? String(config.continuousPurchaseAmount)
          : '',
      continuousPurchaseOrderCount: config.continuousPurchaseOrderCount ?? 2,
      continuousPurchaseWindowMinutes: config.continuousPurchaseWindowMinutes ?? 10,
      autoPriceBreak: Boolean(config.autoPriceBreak),
      manualPriceBreak: config.manualPriceBreak ?? true,
      priceBreakTarget: config.priceBreakTarget ?? product.minPrice,
    });
  }, [open, config, product, item]);

  if (!open || !form || !product) return null;

  const handleField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const minPrice = Number(form.minPrice);
    const maxPrice = Number(form.maxPrice);
    const initialPrice = Number(form.initialPrice);
    const priceBreakTarget = Number(form.priceBreakTarget);
    const salesThreshold = Number(form.salesThreshold);
    const lowDemandThreshold = Number(form.lowDemandThreshold);

    if (maxPrice < minPrice) {
      setError('Max price must be >= Min price.');
      return;
    }
    if (initialPrice < minPrice || initialPrice > maxPrice) {
      setError(`Initial price must be between ₹${minPrice} and ₹${maxPrice}.`);
      return;
    }
    if (priceBreakTarget < minPrice || priceBreakTarget > maxPrice) {
      setError(`Price break target must be between ₹${minPrice} and ₹${maxPrice}.`);
      return;
    }
    if (lowDemandThreshold >= salesThreshold) {
      setError('Low demand threshold must be strictly less than Sales threshold.');
      return;
    }

    const payload = {
      initialPrice,
      minPrice,
      maxPrice,
      increaseAmount: Number(form.increaseAmount),
      decreaseAmount: Number(form.decreaseAmount),
      evaluationWindowMinutes: Number(form.evaluationWindowMinutes),
      salesThreshold,
      lowDemandThreshold,
      lowStockThreshold: Number(form.lowStockThreshold),
      cooldownMinutes: Number(form.cooldownMinutes),
      continuousPurchaseEnabled: Boolean(form.continuousPurchaseEnabled),
      continuousPurchaseAmount:
        form.continuousPurchaseAmount.trim() === ''
          ? null
          : Number(form.continuousPurchaseAmount),
      continuousPurchaseOrderCount: Number(form.continuousPurchaseOrderCount),
      continuousPurchaseWindowMinutes: Number(form.continuousPurchaseWindowMinutes),
      autoPriceBreak: Boolean(form.autoPriceBreak),
      manualPriceBreak: Boolean(form.manualPriceBreak),
      priceBreakTarget,
    };

    setSaving(true);
    try {
      await onSave(product._id, payload);
      onClose();
    } catch (err) {
      setError(err.message);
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
                Dynamic Pricing Rules — {product.name}
              </h2>
              <p className="text-xs text-[#6B7280]">
                Tune step amounts, demand thresholds, continuous-purchase surge, and break points.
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
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          {/* Price Bounds & Step Sizes */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0] mb-2.5">
              1. Price Bounds &amp; Adjustment Steps
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Initial (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={form.initialPrice}
                  onChange={(e) => handleField('initialPrice', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Min Floor (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={form.minPrice}
                  onChange={(e) => handleField('minPrice', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Max Cap (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
                  required
                  value={form.maxPrice}
                  onChange={(e) => handleField('maxPrice', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#22C55E] mb-1">
                  + Increase (₹)
                </label>
                <input
                  type="number"
                  min={0.5}
                  step="0.5"
                  required
                  value={form.increaseAmount}
                  onChange={(e) => handleField('increaseAmount', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#EF4444] mb-1">
                  - Decrease (₹)
                </label>
                <input
                  type="number"
                  min={0.5}
                  step="0.5"
                  required
                  value={form.decreaseAmount}
                  onChange={(e) => handleField('decreaseAmount', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
            </div>
          </div>

          {/* Demand & Inventory Thresholds */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0] mb-2.5">
              2. Demand &amp; Stock Thresholds
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Window (min)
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
                  High Sales ≥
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
                  Low Demand ≤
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
                  Low Stock ≤
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.lowStockThreshold}
                  onChange={(e) => handleField('lowStockThreshold', e.target.value)}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Cooldown (min)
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

          {/* Continuous Purchase Surge Controls */}
          <div className="rounded-xl bg-[#F8F7FC] border border-[#E5E7EB] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0]">
                  3. Continuous-Purchase Surge Controls
                </h3>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  Automatically step price up when multiple orders land in a short burst.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.continuousPurchaseEnabled}
                  onChange={(e) => handleField('continuousPurchaseEnabled', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Surge Amount (₹, blank = inherit)
                </label>
                <input
                  type="number"
                  min={0.5}
                  step="0.5"
                  placeholder={`Inherit (₹${form.increaseAmount})`}
                  value={form.continuousPurchaseAmount}
                  onChange={(e) => handleField('continuousPurchaseAmount', e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#6D3FE0]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Min Orders in Burst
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
                  Burst Window (min)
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

          {/* Break-Point Controls */}
          <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6D3FE0]">
              4. Price Break Controls
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.autoPriceBreak}
                  onChange={(e) => handleField('autoPriceBreak', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Auto Price Break</span>
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E1B4B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.manualPriceBreak}
                  onChange={(e) => handleField('manualPriceBreak', e.target.checked)}
                  className="h-4 w-4 rounded accent-[#6D3FE0] cursor-pointer"
                />
                <span>Allow Manual Price Break</span>
              </label>

              <div>
                <label className="block text-[11px] font-semibold text-[#1E1B4B] mb-1">
                  Default Break Target (₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step="0.5"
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
              {saving ? 'Saving Rules...' : 'Save Pricing Rules'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
