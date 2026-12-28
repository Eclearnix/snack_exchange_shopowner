import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IndianRupee,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import ExportDropdown from '../../components/common/ExportDropdown';
import DashboardShell from '../../layouts/DashboardShell';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  clearPurchaseCosts,
  deletePurchaseCost,
  getPurchaseCosts,
} from '../../services/sePos.service';
import {
  downloadCsvReport,
  downloadExcelReport,
  downloadPdfReport,
} from '../../utils/exportReport';
import { formatINR } from '../../utils/format';

const STATS_RESET_STORAGE_KEY = 'se_owner_purchase_stats_reset_at';

export default function OwnerPurchaseCostPage() {
  const { isPrimaryOwner } = useAuth();
  const { socket } = useSocket();
  const { toast } = useToast();

  const [statsResetAt, setStatsResetAt] = useState(() => {
    try {
      return localStorage.getItem(STATS_RESET_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [data, setData] = useState({
    entries: [],
    totalSpend: 0,
    ingredientSpend: 0,
    productSpend: 0,
    count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all'); // 'all' | 'ingredient' | 'product'
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadPurchaseCosts = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await getPurchaseCosts();
        if (res?.data) {
          setData(res.data);
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load purchase cost ledger.');
        }
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadPurchaseCosts();
  }, [loadPurchaseCosts]);

  useEffect(() => {
    if (!socket) return undefined;
    const onRefresh = () => loadPurchaseCosts({ silent: true });
    socket.on('local_inventory:updated', onRefresh);
    socket.on('inventory:updated', onRefresh);
    return () => {
      socket.off('local_inventory:updated', onRefresh);
      socket.off('inventory:updated', onRefresh);
    };
  }, [socket, loadPurchaseCosts]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.entries || []).filter((entry) => {
      if (filterType !== 'all' && entry.itemType !== filterType) return false;
      if (q) {
        const hay = `${entry.itemName || ''} ${entry.purchasedByName || ''} ${entry.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.entries, filterType, search]);

  const handleDeleteEntry = async (entryId) => {
    setBusyId(`del:${entryId}`);
    try {
      const res = await deletePurchaseCost(entryId);
      if (res?.data) setData(res.data);
      toast.success('Purchase cost entry deleted.');
    } catch (err) {
      toast.error(err?.message || 'Could not delete purchase entry.');
    } finally {
      setBusyId('');
    }
  };

  const statsTotals = useMemo(() => {
    if (!statsResetAt) {
      return {
        totalSpend: data.totalSpend || 0,
        ingredientSpend: data.ingredientSpend || 0,
        productSpend: data.productSpend || 0,
        count: data.count || 0,
      };
    }
    const cutoff = new Date(statsResetAt).getTime();
    let totalSpend = 0;
    let ingredientSpend = 0;
    let productSpend = 0;
    let count = 0;
    for (const entry of data.entries || []) {
      const ts = entry.createdAt ? new Date(entry.createdAt).getTime() : 0;
      if (ts > cutoff) {
        const cost = Number(entry.purchaseCost || 0);
        totalSpend += cost;
        if (entry.itemType === 'ingredient') ingredientSpend += cost;
        if (entry.itemType === 'product') productSpend += cost;
        count += 1;
      }
    }
    return {
      totalSpend: Math.round(totalSpend * 100) / 100,
      ingredientSpend: Math.round(ingredientSpend * 100) / 100,
      productSpend: Math.round(productSpend * 100) / 100,
      count,
    };
  }, [data, statsResetAt]);

  const handleDeleteStats = () => {
    const nowIso = new Date().toISOString();
    setStatsResetAt(nowIso);
    try {
      localStorage.setItem(STATS_RESET_STORAGE_KEY, nowIso);
    } catch {
      // ignore storage errors
    }
    toast.success('Purchase cost stats reset to ₹0.');
  };

  const handleClearAll = async () => {
    setBusyId('clear_all');
    try {
      const res = await clearPurchaseCosts();
      if (res?.data) setData(res.data);
      setStatsResetAt('');
      try {
        localStorage.removeItem(STATS_RESET_STORAGE_KEY);
      } catch {
        // ignore
      }
      toast.success('Deleted all purchase history entries.');
    } catch (err) {
      toast.error(err?.message || 'Could not delete purchase history.');
    } finally {
      setBusyId('');
    }
  };

  const buildExportPayload = () => {
    const headers = [
      'Date & Time',
      'Item Purchased',
      'Type',
      'Quantity',
      'Purchase Cost',
      'Purchased By',
      'Expiry',
      'Note',
    ];
    const rows = filteredEntries.map((entry) => [
      entry.createdAt
        ? new Date(entry.createdAt).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '—',
      entry.itemName || '—',
      String(entry.itemType || '').toUpperCase(),
      `${entry.quantity ?? 0} ${entry.unit || ''}`.trim(),
      formatINR(entry.purchaseCost || 0),
      entry.purchasedByName || 'Counter / Owner',
      entry.expiryDate ? new Date(entry.expiryDate).toLocaleDateString('en-IN') : '—',
      entry.note || '—',
    ]);
    const dateStamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `snack-exchange-purchase-cost-${dateStamp}`,
      title: 'Purchase Cost Ledger',
      subtitle: `${filteredEntries.length} recorded purchase(s)`,
      headers,
      rows,
    };
  };

  return (
    <DashboardShell
      title="Purchase Cost"
      description="Accountability log of all ingredient and product purchase costs added by Counter Staff or Owners."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadPurchaseCosts()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#047857] text-xs font-bold text-[#0F172A] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#047857]" />
            <span>Refresh</span>
          </button>
          <ExportDropdown
            disabled={filteredEntries.length === 0}
            onExportPdf={() => {
              const payload = buildExportPayload();
              downloadPdfReport({
                ...payload,
                summaryCards: [
                  { label: 'Total Purchase Cost', value: formatINR(statsTotals.totalSpend), color: '#047857' },
                  { label: 'Ingredient Purchases', value: formatINR(statsTotals.ingredientSpend), color: '#0F172A' },
                  { label: 'Product Purchases', value: formatINR(statsTotals.productSpend), color: '#0F172A' },
                ],
              });
            }}
            onExportExcel={() => {
              downloadExcelReport(buildExportPayload());
              toast.success('Excel (.xls) report downloaded.');
            }}
            onExportCsv={() => {
              downloadCsvReport(buildExportPayload());
              toast.success('CSV report downloaded.');
            }}
          />
          <button
            type="button"
            onClick={handleDeleteStats}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white shadow-sm cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Stats</span>
          </button>
          <button
            type="button"
            disabled={busyId === 'clear_all' || !(data.entries?.length > 0)}
            onClick={handleClearAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete History</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Total Purchase Cost
              </span>
              <Wallet className="h-4 w-4 text-[#047857]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#047857] font-mono">
              {formatINR(statsTotals.totalSpend)}
            </p>
            <p className="text-[11px] text-[#475569] mt-0.5">{statsTotals.count} recorded purchase(s)</p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Ingredient Purchases
              </span>
              <IndianRupee className="h-4 w-4 text-[#0F172A]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#0F172A] font-mono">
              {formatINR(statsTotals.ingredientSpend)}
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Product Purchases
              </span>
              <IndianRupee className="h-4 w-4 text-[#0F172A]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#0F172A] font-mono">
              {formatINR(statsTotals.productSpend)}
            </p>
          </div>
        </div>

        {/* Filters & Table */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="inline-flex rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-1">
              {[
                { key: 'all', label: 'All Purchases' },
                { key: 'ingredient', label: 'Ingredients' },
                { key: 'product', label: 'Products' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilterType(t.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    filterType === t.key
                      ? 'bg-[#047857] text-white'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item or staff..."
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-8 pr-3 text-xs text-[#0F172A]"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#475569]">Loading purchase costs...</div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#475569]">
              No purchase cost entries recorded yet. When Counter Staff or Owners add ingredients/products with a purchase cost, they will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-[#475569]">
                    <th className="py-2 pr-3">Date &amp; Time</th>
                    <th className="py-2 px-3">Item Purchased</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Quantity</th>
                    <th className="py-2 px-3">Purchase Cost</th>
                    <th className="py-2 px-3">Purchased By</th>
                    <th className="py-2 px-3">Expiry</th>
                    {isPrimaryOwner && <th className="py-2 pl-3 text-right">Delete</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70">
                  {filteredEntries.map((entry) => (
                    <tr key={entry._id}>
                      <td className="py-2.5 pr-3 text-[#475569] whitespace-nowrap">
                        {entry.createdAt
                          ? new Date(entry.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0F172A]">
                        <div>{entry.itemName}</div>
                        {entry.note && (
                          <div className="text-[10px] font-normal text-[#64748B]">{entry.note}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            entry.itemType === 'ingredient'
                              ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                              : 'bg-slate-100 text-[#0F172A] border-slate-200'
                          }`}
                        >
                          {entry.itemType}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0F172A]">
                        {entry.quantity} {entry.unit}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-extrabold text-[#047857]">
                        {formatINR(entry.purchaseCost || 0)}
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">
                        {entry.purchasedByName || 'Counter / Owner'}
                      </td>
                      <td className="py-2.5 px-3 text-[#475569]">
                        {entry.expiryDate
                          ? new Date(entry.expiryDate).toLocaleDateString('en-IN')
                          : '—'}
                      </td>
                      {isPrimaryOwner && (
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            disabled={busyId === `del:${entry._id}`}
                            onClick={() => handleDeleteEntry(entry._id)}
                            className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#DC2626] hover:bg-red-50 cursor-pointer disabled:opacity-50"
                            title="Delete entry"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
