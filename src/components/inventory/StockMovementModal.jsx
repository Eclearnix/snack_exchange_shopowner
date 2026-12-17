import { useEffect, useState } from 'react';
import { History, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { getProductInventory } from '../../services/inventory.service';
import {
  applyDropBaseline,
  formatDateTime,
  formatPlainReason,
  formatStockEventLabel,
  formatVolume,
  formatVolumeChange,
} from '../../utils/format';

const EVENT_BADGE = {
  INITIAL_STOCK: 'bg-[#ECFDF5] text-[#047857] border-[#047857]/25',
  STOCK_IN: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ADJUSTMENT: 'bg-blue-50 text-blue-700 border-blue-200',
  DAMAGED: 'bg-red-50 text-red-700 border-red-200',
  EXPIRED: 'bg-red-50 text-red-700 border-red-200',
  RESERVED: 'bg-amber-50 text-amber-700 border-amber-200',
  RELEASED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  FULFILLED: 'bg-[#ECFDF5] text-[#047857] border-[#047857]/25',
};

export default function StockMovementModal({ productId, productName, onClose }) {
  const [inventory, setInventory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    getProductInventory(productId)
      .then((res) => {
        if (active) setInventory(res.data.inventory);
      })
      .catch((err) => {
        if (active) {
          setLoadFailed(true);
          toast.error(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  if (!productId) return null;

  const effective = applyDropBaseline(productId, inventory || {});
  const dropTimeMs = effective.droppedAt ? new Date(effective.droppedAt).getTime() : 0;
  const history = [...(inventory?.history || [])]
    .filter((entry) => {
      if (!dropTimeMs) return true;
      const entryMs = entry.createdAt ? new Date(entry.createdAt).getTime() : 0;
      return entryMs > dropTimeMs;
    })
    .reverse();

  return (
    <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] bg-[#FAFAFC]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#ECFDF5] text-[#047857] flex items-center justify-center">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Soda History — {productName}
              </h2>
              <p className="text-xs text-[#475569]">
                {effective.needsSetup
                  ? 'Cleared by Drop — enter new volume and Litres to start fresh.'
                  : `${effective.tankLitres} L tank capacity • ${effective.servingMl} ml per customer serving.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-gray-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <div className="py-10 text-center text-xs text-[#475569]">
              Loading soda history...
            </div>
          ) : loadFailed ? (
            <div className="py-10 text-center text-xs font-medium text-[#475569]">
              Unable to load stock readings right now.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5">
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#475569]">
                    In Tank
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#0F172A]">
                    {formatVolume(effective.availableStock, effective.servingMl)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#475569]">
                    Held
                  </span>
                  <span className="text-base font-extrabold font-mono text-amber-600">
                    {formatVolume(effective.reservedStock, effective.servingMl)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#475569]">
                    Served
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#047857]">
                    {formatVolume(effective.soldStock, effective.servingMl)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#475569]">
                    Wasted
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#EF4444]">
                    {formatVolume(effective.damagedStock, effective.servingMl)}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3">
                  <span className="block text-[10px] font-semibold uppercase text-[#475569]">
                    Spoiled
                  </span>
                  <span className="text-base font-extrabold font-mono text-[#EF4444]">
                    {formatVolume(effective.expiredStock, effective.servingMl)}
                  </span>
                </div>
              </div>

              {history.length === 0 ? (
                <p className="text-center text-xs text-[#475569] py-8">
                  No soda changes recorded yet for this drink.
                </p>
              ) : (
                <div className="space-y-2">
                  {history.map((entry, index) => (
                    <div
                      key={entry._id || index}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${EVENT_BADGE[entry.type] || 'bg-gray-100 text-[#0F172A] border-gray-200'
                              }`}
                          >
                            {formatStockEventLabel(entry.type)}
                          </span>
                          <span className="text-xs font-mono font-bold text-[#0F172A]">
                            {formatVolumeChange(entry.quantityChange, effective.servingMl)}{' '}
                            <span className="font-normal text-[#475569]">
                              ({Math.abs(entry.quantityChange)} × {effective.servingMl} ml)
                            </span>
                          </span>
                          <span className="text-[11px] font-mono text-[#475569]">
                            (was {formatVolume(entry.previousAvailable, effective.servingMl)} → now{' '}
                            {formatVolume(entry.newAvailable, effective.servingMl)} left)
                          </span>
                        </div>
                        {entry.reason && (
                          <p className="text-xs text-[#475569]">{formatPlainReason(entry.reason)}</p>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-[#475569] shrink-0">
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
