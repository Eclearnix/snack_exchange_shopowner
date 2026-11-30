import { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import { getProductInventory } from '../../services/inventory.service';
import { formatDateTime } from '../../utils/format';

const EVENT_BADGE = {
  INITIAL_STOCK: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  STOCK_IN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ADJUSTMENT: 'bg-blue-50 text-blue-700 border-blue-200',
  DAMAGED: 'bg-red-50 text-red-700 border-red-200',
  EXPIRED: 'bg-red-50 text-red-700 border-red-200',
  RESERVED: 'bg-amber-50 text-amber-700 border-amber-200',
  RELEASED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FULFILLED: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
};

export default function StockMovementModal({ productId, productName, onClose }) {
  const [inventory, setInventory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setLoading(true);
    setError('');
    getProductInventory(productId)
      .then((res) => {
        if (active) setInventory(res.data.inventory);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  if (!productId) return null;

  const history = [...(inventory?.history || [])].reverse();

  return (
    <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#F3EEFF] text-[#6D3FE0] flex items-center justify-center">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#1E1B4B]">
                Stock Movement Ledger — {productName}
              </h2>
              <p className="text-xs text-[#6B7280]">
                Chronological audit of stock-ins, reservations, releases, fulfillments, and write-offs.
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

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <div className="py-10 text-center text-xs text-[#6B7280]">
              Loading movement ledger...
            </div>
          ) : error ? (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-semibold text-red-700">
              {error}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5">
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#6B7280]">
                    Available
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#1E1B4B]">
                    {inventory?.availableStock ?? 0}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#6B7280]">
                    Reserved
                  </span>
                  <span className="text-base font-extrabold font-mono text-amber-600">
                    {inventory?.reservedStock ?? 0}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#6B7280]">
                    Sold
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#22C55E]">
                    {inventory?.soldStock ?? 0}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#6B7280]">
                    Damaged
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#EF4444]">
                    {inventory?.damagedStock ?? 0}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#6B7280]">
                    Expired
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#EF4444]">
                    {inventory?.expiredStock ?? 0}
                  </span>
                </div>
              </div>

              {history.length === 0 ? (
                <p className="text-center text-xs text-[#6B7280] py-8">
                  No stock movements recorded yet for this beverage.
                </p>
              ) : (
                <div className="space-y-2">
                  {history.map((entry, index) => (
                    <div
                      key={entry._id || index}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              EVENT_BADGE[entry.type] || 'bg-gray-100 text-[#1E1B4B] border-gray-200'
                            }`}
                          >
                            {entry.type}
                          </span>
                          <span className="text-xs font-mono font-bold text-[#1E1B4B]">
                            {entry.quantityChange > 0
                              ? `+${entry.quantityChange}`
                              : entry.quantityChange}{' '}
                            bottles
                          </span>
                          <span className="text-[11px] font-mono text-[#6B7280]">
                            ({entry.previousAvailable} → {entry.newAvailable} avail)
                          </span>
                        </div>
                        {entry.reason && (
                          <p className="text-xs text-[#6B7280]">{entry.reason}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-[#6B7280] shrink-0">
                        {formatDateTime(entry.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
