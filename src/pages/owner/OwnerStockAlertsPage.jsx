import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PackageX,
  RefreshCw,
  Search,
} from 'lucide-react';
import ExportDropdown from '../../components/common/ExportDropdown';
import DashboardShell from '../../layouts/DashboardShell';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import { getPosIngredientsOverview } from '../../services/sePos.service';
import {
  downloadCsvReport,
  downloadExcelReport,
  downloadPdfReport,
} from '../../utils/exportReport';

const formatExpiryDate = (isoDate) => {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const STATUS_BADGE = {
  out_of_stock: 'bg-red-50 text-[#EF4444] border-red-200',
  low_stock: 'bg-amber-50 text-amber-700 border-amber-200',
};

const getEffectiveStockStatus = (ing) => {
  const stock = Number(ing?.currentStock ?? 0);
  const threshold = Number(ing?.lowStockThreshold ?? 0);
  if (ing?.stockStatus === 'out_of_stock' || stock <= 0) return 'out_of_stock';
  if (ing?.stockStatus === 'low_stock' || (threshold > 0 && stock <= threshold)) {
    return 'low_stock';
  }
  return 'in_stock';
};

export default function OwnerStockAlertsPage() {
  const { socket } = useSocket();
  const { toast } = useToast();

  const [ingredients, setIngredients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'out_of_stock' | 'low_stock'
  const [search, setSearch] = useState('');

  const loadIngredients = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await getPosIngredientsOverview();
        setIngredients(res?.data?.ingredients || []);
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load ingredient stock alerts.');
        }
      } finally {
        setLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadIngredients();
  }, [loadIngredients]);

  useEffect(() => {
    if (!socket) return undefined;
    const onRefresh = () => loadIngredients({ silent: true });
    socket.on('local_inventory:updated', onRefresh);
    socket.on('inventory:updated', onRefresh);
    return () => {
      socket.off('local_inventory:updated', onRefresh);
      socket.off('inventory:updated', onRefresh);
    };
  }, [socket, loadIngredients]);

  const alertIngredients = useMemo(() => {
    return ingredients
      .map((ing) => ({
        ...ing,
        effectiveStatus: getEffectiveStockStatus(ing),
      }))
      .filter((ing) => ing.effectiveStatus === 'out_of_stock' || ing.effectiveStatus === 'low_stock')
      .sort((a, b) => {
        if (a.effectiveStatus !== b.effectiveStatus) {
          return a.effectiveStatus === 'out_of_stock' ? -1 : 1;
        }
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
  }, [ingredients]);

  const counts = useMemo(() => {
    let outOfStock = 0;
    let lowStock = 0;
    for (const ing of alertIngredients) {
      if (ing.effectiveStatus === 'out_of_stock') outOfStock += 1;
      else if (ing.effectiveStatus === 'low_stock') lowStock += 1;
    }
    return {
      total: alertIngredients.length,
      outOfStock,
      lowStock,
    };
  }, [alertIngredients]);

  const filteredIngredients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alertIngredients.filter((ing) => {
      if (statusFilter !== 'all' && ing.effectiveStatus !== statusFilter) return false;
      if (q) {
        const hay = `${ing.name || ''} ${ing.unit || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alertIngredients, statusFilter, search]);

  const buildReportPayload = () => {
    const headers = [
      'Ingredient',
      'Status',
      'Available Stock',
      'Alert Threshold',
      'Recommended Restock',
      'Expiry Date',
    ];
    const rows = filteredIngredients.map((ing) => {
      const stock = Number(ing.currentStock ?? 0);
      const threshold = Number(ing.lowStockThreshold ?? 0);
      const deficit = Math.max(0, Math.round((threshold - stock) * 100) / 100);
      const unit = ing.unit || '';
      return [
        ing.name || '—',
        ing.effectiveStatus === 'out_of_stock' ? 'OUT OF STOCK' : 'LOW STOCK',
        `${stock} ${unit}`.trim(),
        `${threshold} ${unit}`.trim(),
        deficit > 0 ? `+${deficit} ${unit}`.trim() : 'Restock',
        ing.expiryDate ? formatExpiryDate(ing.expiryDate) : '—',
      ];
    });
    const filterLabel =
      statusFilter === 'out_of_stock'
        ? 'Out of Stock Only'
        : statusFilter === 'low_stock'
        ? 'Low Stock Only'
        : 'All Low & Out of Stock';
    const dateStamp = new Date().toISOString().slice(0, 10);
    return {
      filename: `snack-exchange-stock-alerts-${dateStamp}`,
      title: 'Low & Out of Stock Ingredients',
      subtitle: `Filter: ${filterLabel} (${filteredIngredients.length} item(s))`,
      headers,
      rows,
    };
  };

  const handleDownloadCsv = () => {
    if (filteredIngredients.length === 0) {
      toast.info('No low or out-of-stock ingredients to export.');
      return;
    }
    downloadCsvReport(buildReportPayload());
    toast.success('CSV report downloaded.');
  };

  const handleDownloadExcel = () => {
    if (filteredIngredients.length === 0) {
      toast.info('No low or out-of-stock ingredients to export.');
      return;
    }
    downloadExcelReport(buildReportPayload());
    toast.success('Excel (.xls) report downloaded.');
  };

  const handleDownloadPdf = () => {
    if (filteredIngredients.length === 0) {
      toast.info('No low or out-of-stock ingredients to export.');
      return;
    }
    const payload = buildReportPayload();
    downloadPdfReport({
      ...payload,
      summaryCards: [
        { label: 'Total Alerts', value: String(counts.total), color: '#0F172A' },
        { label: 'Out of Stock', value: String(counts.outOfStock), color: '#DC2626' },
        { label: 'Low Stock', value: String(counts.lowStock), color: '#D97706' },
      ],
    });
  };

  return (
    <DashboardShell
      title="Low & Out of Stock"
      description="All inventory ingredients that are currently out of stock or below their alert threshold."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadIngredients()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#047857] text-xs font-bold text-[#0F172A] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#047857]" />
            <span>Refresh</span>
          </button>
          <ExportDropdown
            disabled={filteredIngredients.length === 0}
            onExportPdf={handleDownloadPdf}
            onExportExcel={handleDownloadExcel}
            onExportCsv={handleDownloadCsv}
          />
        </div>
      }
    >
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Total Stock Alerts
              </span>
              <AlertTriangle className="h-4 w-4 text-[#047857]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#0F172A] font-mono">
              {counts.total}
            </p>
            <p className="text-[11px] text-[#475569] mt-0.5">
              Out of {ingredients.length} total ingredient(s)
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Out of Stock
              </span>
              <PackageX className="h-4 w-4 text-[#EF4444]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[#EF4444] font-mono">
              {counts.outOfStock}
            </p>
            <p className="text-[11px] text-[#475569] mt-0.5">Zero available stock</p>
          </div>

          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                Low Stock
              </span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-amber-600 font-mono">
              {counts.lowStock}
            </p>
            <p className="text-[11px] text-[#475569] mt-0.5">At or below alert threshold</p>
          </div>
        </div>

        {/* Filters & Table */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="inline-flex rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-1">
              {[
                { key: 'all', label: `All (${counts.total})` },
                { key: 'out_of_stock', label: `Out of Stock (${counts.outOfStock})` },
                { key: 'low_stock', label: `Low Stock (${counts.lowStock})` },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    statusFilter === t.key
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
                placeholder="Search ingredient..."
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-8 pr-3 text-xs text-[#0F172A]"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-[#475569]">
              Loading ingredient stock alerts...
            </div>
          ) : filteredIngredients.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-[#047857] mx-auto" />
              <p className="text-sm font-bold text-[#0F172A]">
                {alertIngredients.length === 0
                  ? 'All ingredients are well stocked!'
                  : 'No matching ingredients found.'}
              </p>
              <p className="text-xs text-[#475569]">
                {alertIngredients.length === 0
                  ? 'Out-of-stock and low-stock ingredients will appear here automatically.'
                  : 'Try clearing the search or switching filter tabs.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-[#475569]">
                    <th className="py-2.5 pr-3">Ingredient</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Available</th>
                    <th className="py-2.5 px-3">Alert Threshold</th>
                    <th className="py-2.5 px-3">Recommended Restock</th>
                    <th className="py-2.5 pl-3">Expiry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]/70">
                  {filteredIngredients.map((ing) => {
                    const stock = Number(ing.currentStock ?? 0);
                    const threshold = Number(ing.lowStockThreshold ?? 0);
                    const deficit = Math.max(0, Math.round((threshold - stock) * 100) / 100);
                    const isOut = ing.effectiveStatus === 'out_of_stock';
                    return (
                      <tr key={ing._id}>
                        <td className="py-3 pr-3 font-bold text-[#0F172A]">{ing.name}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              STATUS_BADGE[ing.effectiveStatus] || STATUS_BADGE.low_stock
                            }`}
                          >
                            {isOut ? 'OUT OF STOCK' : 'LOW STOCK'}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-3 font-mono font-bold ${
                            isOut ? 'text-[#EF4444]' : 'text-amber-600'
                          }`}
                        >
                          {stock} {ing.unit}
                        </td>
                        <td className="py-3 px-3 font-mono text-[#475569]">
                          {threshold} {ing.unit}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-[#047857]">
                          {deficit > 0 ? `+${deficit} ${ing.unit}` : 'Restock'}
                        </td>
                        <td className="py-3 pl-3 text-[#475569]">
                          {ing.expiryDate ? formatExpiryDate(ing.expiryDate) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  );
}
