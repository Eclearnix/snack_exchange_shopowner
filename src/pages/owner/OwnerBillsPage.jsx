import { useCallback, useEffect, useMemo, useState } from 'react';
import { Receipt, RefreshCw, Search, Trash2 } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  deleteAllOwnerOrders,
  deleteOwnerOrder,
  getOwnerOrders,
} from '../../services/order.service';
import { formatINR } from '../../utils/format';

export default function OwnerBillsPage() {
  const { isPrimaryOwner } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [deletingAll, setDeletingAll] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState(null); // { kind: 'single', order } | { kind: 'all' }

  const loadOrders = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const res = await getOwnerOrders('all');
        setOrders(res?.data?.orders || []);
      } catch (err) {
        if (!silent) toast.error(err.message || 'Unable to load bills.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (!socket) return undefined;
    const sync = () => loadOrders({ silent: true });
    socket.on('newOrder', sync);
    socket.on('orderStatusUpdated', sync);
    socket.on('shopDataReset', sync);
    return () => {
      socket.off('newOrder', sync);
      socket.off('orderStatusUpdated', sync);
      socket.off('shopDataReset', sync);
    };
  }, [socket, loadOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const hay = `${o.billNumber || ''} ${o.tokenNumber || ''} ${o.customerName || ''} ${
        o.customerId?.name || ''
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [orders, search]);

  const handleConfirmDelete = async () => {
    if (!isPrimaryOwner || !deleteDialog) return;
    if (deleteDialog.kind === 'single') {
      const order = deleteDialog.order;
      setBusyId(order._id);
      try {
        await deleteOwnerOrder(order._id);
        setOrders((prev) => prev.filter((o) => o._id !== order._id));
        toast.success(`Deleted bill ${order.billNumber || ''}.`);
        setDeleteDialog(null);
      } catch (err) {
        toast.error(err.message || 'Failed to delete bill.');
      } finally {
        setBusyId('');
      }
    } else {
      setDeletingAll(true);
      try {
        await deleteAllOwnerOrders();
        setOrders([]);
        toast.success('All shop bills deleted.');
        setDeleteDialog(null);
      } catch (err) {
        toast.error(err.message || 'Failed to delete all bills.');
      } finally {
        setDeletingAll(false);
      }
    }
  };

  return (
    <DashboardShell
      title="Billing History"
      description="View all counter bills and delete individual or all bills."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isPrimaryOwner && orders.length > 0 && (
            <button
              type="button"
              disabled={deletingAll}
              onClick={() => setDeleteDialog({ kind: 'all' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-[#EF4444] shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{deletingAll ? 'Deleting...' : 'Delete All Bills'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadOrders({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-gray-50 border border-[#E5E7EB] text-xs font-semibold text-[#113819] shadow-sm cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#4CBB17] ${loading || refreshing ? 'animate-spin' : ''}`}
            />
            <span>Refresh Bills</span>
          </button>
        </div>
      }
    >
      {!isPrimaryOwner && <ViewOnlyBanner />}

      <div className="mb-5 rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
        <div className="relative max-w-md">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bill no., token, or customer..."
            className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-xs text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
          />
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse" />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-12 text-center shadow-sm">
          <Receipt className="h-10 w-10 text-[#4CBB17] mx-auto mb-3" />
          <p className="text-base font-bold text-[#113819]">No bills found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => (
            <div
              key={order._id}
              className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold font-mono text-[#113819]">
                      {order.billNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#EAFCE2] text-[#4CBB17] text-[11px] font-bold">
                      #{order.tokenNumber}
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    {new Date(order.createdAt).toLocaleString('en-IN')} •{' '}
                    {order.customerName || order.customerId?.name || 'Walk-in Customer'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-lg font-extrabold font-mono text-[#4CBB17]">
                    {formatINR(order.totalAmount)}
                  </span>
                  {isPrimaryOwner && (
                    <button
                      type="button"
                      disabled={busyId === order._id}
                      onClick={() => setDeleteDialog({ kind: 'single', order })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-xs font-bold text-[#EF4444] cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{busyId === order._id ? 'Deleting...' : 'Delete'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {(order.items || []).map((item, idx) => (
                  <div
                    key={item.productId || idx}
                    className="rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-[#113819] truncate">{item.productName}</span>
                    <span className="font-mono text-[#6B7280] shrink-0 ml-2">
                      {item.quantity} × {formatINR(item.unitPrice)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {deleteDialog && (
        <div className="fixed inset-0 z-50 bg-[#113819]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 text-[#EF4444] flex items-center justify-center shrink-0">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#113819]">
                    {deleteDialog.kind === 'all'
                      ? 'Delete All Bills?'
                      : `Delete Bill ${deleteDialog.order?.billNumber || ''}?`}
                  </h3>
                  <p className="text-xs text-[#6B7280] mt-1 leading-relaxed">
                    {deleteDialog.kind === 'all'
                      ? `This will permanently remove all ${orders.length} bills from Shop Billing History.`
                      : 'This will permanently remove this bill from Shop Billing History.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  disabled={Boolean(busyId) || deletingAll}
                  onClick={() => setDeleteDialog(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-[#E5E7EB] text-xs font-bold text-[#113819] hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyId) || deletingAll}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EF4444] hover:bg-red-600 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {Boolean(busyId) || deletingAll
                      ? 'Deleting...'
                      : deleteDialog.kind === 'all'
                        ? 'Yes, Delete All'
                        : 'Yes, Delete Bill'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
