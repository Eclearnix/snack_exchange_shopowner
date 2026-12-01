import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Flame,
  History,
  PackagePlus,
  Sliders,
  Trash2,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/common/ProductImage';
import ProductCardBackground from '../../components/common/ProductCardBackground';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import StockMovementModal from '../../components/inventory/StockMovementModal';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import {
  getOwnerInventory,
  stockInProduct,
  updateProductInventory,
} from '../../services/inventory.service';
import { formatINR } from '../../utils/format';

export default function InventoryPage() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const { socket } = useSocket();
  const [summary, setSummary] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Quick action states per product
  const [stockInQty, setStockInQty] = useState({});
  const [stockInType, setStockInType] = useState({});
  const [stockInReason, setStockInReason] = useState({});

  const [actionModal, setActionModal] = useState(null); // { item, mode: 'damaged' | 'expired' | 'adjust' | 'threshold' }
  const [modalValue, setModalValue] = useState('');
  const [modalReason, setModalReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [ledgerTarget, setLedgerTarget] = useState(null); // { productId, productName }

  const notify = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 5500);
  };

  const loadInventory = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    setError('');
    try {
      const res = await getOwnerInventory();
      setSummary(res.data.summary || null);
      setAlerts(res.data.alerts || []);
      setItems(res.data.items || []);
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
    loadInventory();
  }, [loadInventory]);

  const pollInventory = useCallback(() => {
    loadInventory({ silent: true });
  }, [loadInventory]);
  useFallbackPoll(pollInventory, 15000);

  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdate = () => loadInventory({ silent: true });
    socket.on('inventoryUpdated', handleUpdate);
    socket.on('newOrder', handleUpdate);
    socket.on('orderStatusUpdated', handleUpdate);
    return () => {
      socket.off('inventoryUpdated', handleUpdate);
      socket.off('newOrder', handleUpdate);
      socket.off('orderStatusUpdated', handleUpdate);
    };
  }, [socket, loadInventory]);

  const handleStockIn = async (productId, productName) => {
    const qty = Number(stockInQty[productId] || 0);
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Enter a valid whole number of bottles (>= 1) to stock in.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await stockInProduct({
        productId,
        quantity: qty,
        type: stockInType[productId] || 'STOCK_IN',
        reason: stockInReason[productId]?.trim() || 'Incoming stock replenishment',
      });
      notify(`Added ${qty} bottle(s) to ${productName}.`);
      setStockInQty((prev) => ({ ...prev, [productId]: '' }));
      setStockInReason((prev) => ({ ...prev, [productId]: '' }));
      await loadInventory({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openActionModal = (item, mode) => {
    setActionModal({ item, mode });
    setModalReason('');
    if (mode === 'adjust') setModalValue(String(item.availableStock ?? 0));
    else if (mode === 'threshold') setModalValue(String(item.lowStockThreshold ?? 10));
    else setModalValue('1');
  };

  const handleActionSubmit = async (e) => {
    e.preventDefault();
    if (!actionModal) return;

    const { item, mode } = actionModal;
    const productId = item.productId._id;
    const val = Number(modalValue);

    setSubmitting(true);
    setError('');
    try {
      const payload = { action: mode, reason: modalReason.trim() };
      if (mode === 'damaged' || mode === 'expired') {
        payload.quantity = val;
      } else if (mode === 'adjust') {
        payload.availableStock = val;
      } else if (mode === 'threshold') {
        payload.lowStockThreshold = val;
      }

      await updateProductInventory(productId, payload);
      notify(`Inventory updated for ${item.productId.name}.`);
      setActionModal(null);
      await loadInventory({ silent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell
      title="Inventory & Stock-In Control"
      description="Replenish incoming bottles, record damaged or expired stock, set low-stock thresholds, and inspect movement ledgers."
      actions={
        <RefreshButton
          refreshing={refreshing}
          onClick={async () => {
            await Promise.all([
              loadInventory({ silent: true, showRefreshing: true }),
              refreshUser(),
            ]);
          }}
          label="Refresh Stock"
          activeLabel="Refreshing..."
        />
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="Normal Owner (View-Only): You can inspect bottle stock levels and movement ledgers. Only the Primary Owner can add incoming stock, record damaged/expired bottles, or adjust thresholds." />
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

      {/* Demand Rule Banner */}
      <div className="mb-6 rounded-2xl bg-[#F3EEFF] border border-[#6D3FE0]/25 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#6D3FE0] text-white flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#1E1B4B]">
              Low Stock = High Pieces Sold = High Demand
            </p>
            <p className="text-xs text-[#6B7280] mt-0.5">
              Whenever available bottles fall at or below a drink&apos;s{' '}
              <span className="font-mono font-semibold text-[#1E1B4B]">lowStockThreshold</span>, the
              exchange immediately marks demand as <strong className="text-[#22C55E]">HIGH</strong>{' '}
              and syncs dynamic prices.
            </p>
          </div>
        </div>
        {alerts.length > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold shrink-0">
            <AlertTriangle className="h-3.5 w-3.5" />
            {alerts.length} Low/Out-of-Stock Alert{alerts.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {/* Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 mb-6">
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase">Available</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#1E1B4B]">
              {summary.totalAvailable}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase">Reserved</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-amber-600">
              {summary.totalReserved}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase">Sold</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#22C55E]">
              {summary.totalSold}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase">Damaged</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#EF4444]">
              {summary.totalDamaged}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase">Expired</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#EF4444]">
              {summary.totalExpired}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase">Low Alerts</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#6D3FE0]">
              {summary.lowStockCount}
            </p>
          </div>
        </div>
      )}

      {/* Per-Product Inventory Cards */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-64 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {items.map((inv) => {
            const product = inv.productId;
            if (!product) return null;
            const pid = product._id;
            const piecesSold = (inv.soldStock ?? 0) + (inv.reservedStock ?? 0);
            const isOut = inv.availableStock === 0;
            const isLow = inv.availableStock <= inv.lowStockThreshold;

            return (
              <div
                key={inv._id}
                className={`relative overflow-hidden rounded-2xl bg-white border p-5 shadow-sm space-y-4 ${
                  isOut
                    ? 'border-red-300'
                    : isLow
                      ? 'border-amber-300'
                      : 'border-[#E5E7EB]'
                }`}
              >
                <ProductCardBackground src={product.image} alt={product.name} />
                <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold text-[#1E1B4B]">{product.name}</h3>
                        <span className="text-xs font-mono font-bold text-[#6D3FE0]">
                          {formatINR(product.currentPrice)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280]">
                        {product.category} • Low Threshold:{' '}
                        <span className="font-mono font-bold text-[#1E1B4B]">
                          {inv.lowStockThreshold}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isOut ? (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-50 text-[#EF4444] border border-red-200">
                        Out of Stock • HIGH DEMAND
                      </span>
                    ) : isLow ? (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        Low Stock ({inv.availableStock}) • HIGH DEMAND
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Healthy ({inv.availableStock} Avail)
                      </span>
                    )}
                  </div>
                </div>

                {/* Stock Counters */}
                <div className="relative z-10 grid grid-cols-5 gap-2 rounded-xl bg-white/85 backdrop-blur-[1px] border border-[#E5E7EB] p-3 text-center">
                  <div>
                    <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                      Available
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#1E1B4B]">
                      {inv.availableStock}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                      Pieces Sold
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#22C55E]">
                      {piecesSold}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                      Reserved
                    </span>
                    <span className="text-sm font-extrabold font-mono text-amber-600">
                      {inv.reservedStock}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                      Damaged
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#EF4444]">
                      {inv.damagedStock}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-semibold text-[#6B7280] uppercase">
                      Expired
                    </span>
                    <span className="text-sm font-extrabold font-mono text-[#EF4444]">
                      {inv.expiredStock}
                    </span>
                  </div>
                </div>

                {/* Quick Stock-In Row */}
                {isPrimaryOwner && (
                  <div className="relative z-10 rounded-xl bg-[#F8F7FC]/90 backdrop-blur-[1px] border border-[#E5E7EB] p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1E1B4B]">
                      <PackagePlus className="h-3.5 w-3.5 text-[#6D3FE0]" />
                      <span>Stock-In Bottles</span>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={stockInQty[pid] ?? ''}
                        onChange={(e) =>
                          setStockInQty((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        placeholder="Qty"
                        className="sm:w-20 h-9 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0]"
                      />
                      <select
                        value={stockInType[pid] || 'STOCK_IN'}
                        onChange={(e) =>
                          setStockInType((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        className="h-9 rounded-xl bg-white border border-[#E5E7EB] px-2.5 text-xs font-semibold text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0]"
                      >
                        <option value="STOCK_IN">STOCK_IN</option>
                        <option value="INITIAL_STOCK">INITIAL_STOCK</option>
                      </select>
                      <input
                        type="text"
                        value={stockInReason[pid] ?? ''}
                        onChange={(e) =>
                          setStockInReason((prev) => ({ ...prev, [pid]: e.target.value }))
                        }
                        placeholder="Replenishment note..."
                        className="flex-1 h-9 rounded-xl bg-white border border-[#E5E7EB] px-3 text-xs text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0]"
                      />
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleStockIn(pid, product.name)}
                        className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        + Add Stock
                      </button>
                    </div>
                  </div>
                )}

                {/* Secondary Inventory Controls */}
                <div className="relative z-10 flex flex-wrap items-center gap-2 pt-1">
                  {isPrimaryOwner && (
                    <>
                      <button
                        type="button"
                        onClick={() => openActionModal(inv, 'damaged')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Damaged</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(inv, 'expired')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-semibold text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Expired</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(inv, 'adjust')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FAFAFC] hover:bg-gray-100 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] cursor-pointer"
                      >
                        <Boxes className="h-3.5 w-3.5 text-[#6D3FE0]" />
                        <span>Adjust Stock</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openActionModal(inv, 'threshold')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FAFAFC] hover:bg-gray-100 border border-[#E5E7EB] text-xs font-semibold text-[#1E1B4B] cursor-pointer"
                      >
                        <Sliders className="h-3.5 w-3.5 text-[#6D3FE0]" />
                        <span>Threshold ({inv.lowStockThreshold})</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setLedgerTarget({ productId: pid, productName: product.name })
                    }
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3EEFF] hover:bg-[#6D3FE0] text-[#6D3FE0] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>View Ledger</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inventory Action Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleActionSubmit}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-extrabold text-[#1E1B4B] capitalize">
              {actionModal.mode === 'damaged' && `Record Damaged — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'expired' && `Record Expired — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'adjust' &&
                `Adjust Available Stock — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'threshold' &&
                `Set Low-Stock Threshold — ${actionModal.item.productId.name}`}
            </h2>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                {actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                  ? `Quantity to deduct (Available: ${actionModal.item.availableStock})`
                  : actionModal.mode === 'adjust'
                    ? 'New Available Stock Count'
                    : 'Low Stock Threshold (triggers High Demand)'}
              </label>
              <input
                type="number"
                required
                min={actionModal.mode === 'damaged' || actionModal.mode === 'expired' ? 1 : 0}
                max={
                  actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                    ? actionModal.item.availableStock
                    : undefined
                }
                step={1}
                value={modalValue}
                onChange={(e) => setModalValue(e.target.value)}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Reason / Audit Note
              </label>
              <input
                type="text"
                maxLength={250}
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
                placeholder="Optional note for stock movement ledger..."
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Confirm Update'}
              </button>
            </div>
          </form>
        </div>
      )}

      <StockMovementModal
        productId={ledgerTarget?.productId}
        productName={ledgerTarget?.productName}
        onClose={() => setLedgerTarget(null)}
      />
    </DashboardShell>
  );
}
