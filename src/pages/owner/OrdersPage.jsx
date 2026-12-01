import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Search,
  Wallet,
  XCircle,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { getOwnerOrders, updateOwnerOrderStatus } from '../../services/order.service';
import {
  formatDateTime,
  formatINR,
  formatOrderStatusLabel,
  formatVolume,
  getJuiceSpec,
} from '../../utils/format';

const STATUS_TABS = [
  { key: 'all', label: 'All Orders' },
  { key: 'confirmed', label: 'New Orders' },
  { key: 'ready_for_collection', label: 'Ready at Counter' },
  { key: 'completed', label: 'Picked Up' },
  { key: 'cancelled', label: 'Cancelled' },
];

const STATUS_BADGE = {
  confirmed: 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/25',
  ready_for_collection: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-red-50 text-[#EF4444] border-red-200',
};

export default function OrdersPage() {
  const { isPrimaryOwner, refreshUser } = useAuth();
  const { socket, clearNewOrderCount } = useSocket();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [paymentChoice, setPaymentChoice] = useState({});
  const [busyId, setBusyId] = useState('');
  const [liveToast, setLiveToast] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    clearNewOrderCount();
  }, [clearNewOrderCount]);

  const loadOrders = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    setError('');
    try {
      const res = await getOwnerOrders();
      setOrders(res.data.orders || []);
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
    loadOrders();
  }, [loadOrders]);

  const pollOrders = useCallback(() => {
    loadOrders({ silent: true });
  }, [loadOrders]);
  useFallbackPoll(pollOrders, 15000);

  useEffect(() => {
    if (!socket) return undefined;

    const handleNewOrder = ({ order }) => {
      if (!order) return;
      setOrders((prev) => [order, ...prev.filter((o) => o._id !== order._id)]);
      setLiveToast(
        `New Order ${order.billNumber} (${formatINR(order.totalAmount)}) — Collection Code ${order.collectionCode}`
      );
      clearNewOrderCount();
      setTimeout(() => setLiveToast(''), 9000);
    };

    const handleOrderStatus = (payload) => {
      if (!payload?.order) return;
      setOrders((prev) =>
        prev.map((o) => (o._id === payload.order._id ? payload.order : o))
      );
    };

    socket.on('newOrder', handleNewOrder);
    socket.on('orderStatusUpdated', handleOrderStatus);

    return () => {
      socket.off('newOrder', handleNewOrder);
      socket.off('orderStatusUpdated', handleOrderStatus);
    };
  }, [socket, clearNewOrderCount]);

  const countsByStatus = useMemo(() => {
    const map = {
      all: orders.length,
      confirmed: 0,
      ready_for_collection: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const o of orders) {
      if (map[o.orderStatus] !== undefined) {
        map[o.orderStatus] += 1;
      }
    }
    return map;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.orderStatus !== statusFilter) return false;
      if (q) {
        const hay = `${o.billNumber} ${o.collectionCode} ${o.customerId?.name || ''} ${o.customerId?.email || ''} ${o.customerId?.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, search]);

  const handleStatusChange = async (order, nextStatus) => {
    setBusyId(order._id);
    setError('');
    try {
      const payload = { orderStatus: nextStatus };
      if (nextStatus === 'completed') {
        payload.paymentMethod = paymentChoice[order._id] || 'counter_cash';
      } else if (nextStatus === 'cancelled') {
        payload.reason = 'Cancelled at shop counter';
      }

      const res = await updateOwnerOrderStatus(order._id, payload);
      setOrders((prev) => prev.map((o) => (o._id === order._id ? res.data.order : o)));
      setFeedback(res.message || `Order ${order.billNumber} updated.`);
      setTimeout(() => setFeedback(''), 5000);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title="Customer Orders"
      description="See new customer orders, check their pickup code, and finish Cash or UPI payment at your counter."
      actions={
        <RefreshButton
          refreshing={refreshing}
          onClick={async () => {
            await Promise.all([
              loadOrders({ silent: true, showRefreshing: true }),
              refreshUser(),
            ]);
          }}
          label="Refresh Orders"
          activeLabel="Refreshing..."
        />
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="View-Only Access: You can watch incoming customer orders. Only the Main Owner can mark orders ready or complete pickup." />
      )}

      {liveToast && (
        <div className="mb-4 flex items-center gap-2.5 rounded-2xl bg-[#F3EEFF] border border-[#6D3FE0]/30 px-4 py-3 text-xs font-bold text-[#5B2BD6] shadow-sm">
          <BellRing className="h-4 w-4 text-[#6D3FE0] shrink-0 animate-bounce" />
          <span>{liveToast}</span>
        </div>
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

      {/* Filter Tabs + Search */}
      <div className="mb-6 rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                statusFilter === tab.key
                  ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/30'
                  : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB] hover:text-[#1E1B4B]'
              }`}
            >
              <span>{tab.label}</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-white border border-[#E5E7EB] text-[#1E1B4B]">
                {countsByStatus[tab.key] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by bill number, pickup code, or customer name..."
            className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-xs text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
          />
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-12 text-center">
          <p className="text-sm font-bold text-[#1E1B4B]">No orders found</p>
          <p className="text-xs text-[#6B7280] mt-1">
            When customers order drinks from their phone, new orders will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const isActionable =
              order.orderStatus === 'confirmed' || order.orderStatus === 'ready_for_collection';
            const selectedPay = paymentChoice[order._id] || 'counter_cash';

            return (
              <div
                key={order._id}
                className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-sm font-extrabold text-[#1E1B4B]">
                      {order.billNumber}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-[#1E1B4B] text-white font-mono text-xs font-bold tracking-wider">
                      PICKUP CODE: {order.collectionCode}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                        STATUS_BADGE[order.orderStatus] || 'bg-gray-100 text-[#6B7280] border-gray-200'
                      }`}
                    >
                      {formatOrderStatusLabel(order.orderStatus)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        order.paymentStatus === 'paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {order.paymentStatus === 'paid' ? 'Paid' : 'Pay at Counter'}
                    </span>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[#6B7280]">
                    <span>{formatDateTime(order.createdAt)}</span>
                    <span className="text-base font-extrabold font-mono text-[#1E1B4B]">
                      {formatINR(order.totalAmount)}
                    </span>
                  </div>
                </div>

                {/* Customer + Items */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-[#E5E7EB]">
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-[#1E1B4B]">
                      {order.customerId?.name || 'Customer'}
                    </p>
                    <p className="text-[#6B7280]">{order.customerId?.email}</p>
                    {order.customerId?.phone && (
                      <p className="text-[#6B7280] font-mono">{order.customerId.phone}</p>
                    )}
                    {order.notes && (
                      <p className="text-[11px] text-[#6D3FE0] font-semibold mt-1">
                        Note: {order.notes}
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-2 flex flex-wrap gap-2">
                    {(order.items || []).map((item, idx) => {
                      const stepMl = getJuiceSpec(item.productId?._id || item.productId).servingMl;
                      return (
                        <div
                          key={`${order._id}-${idx}`}
                          className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-xs flex items-center gap-3"
                        >
                          <span className="font-bold text-[#1E1B4B]">{item.productName}</span>
                          <span className="font-mono text-[#6B7280]">
                            {item.quantity} × {stepMl} ml ({formatVolume(item.quantity, stepMl)}) @{' '}
                            {formatINR(item.unitPrice)}
                          </span>
                          <span className="font-mono font-bold text-[#6D3FE0]">
                            {formatINR(item.lineTotal)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Counter Fulfillment Actions */}
                {isActionable && isPrimaryOwner && (
                  <div className="pt-3 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#6B7280]">
                        Customer Paid By:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentChoice((prev) => ({ ...prev, [order._id]: 'counter_cash' }))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          selectedPay === 'counter_cash'
                            ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/30'
                            : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                        }`}
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>Cash</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentChoice((prev) => ({ ...prev, [order._id]: 'counter_upi' }))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                          selectedPay === 'counter_upi'
                            ? 'bg-[#F3EEFF] text-[#6D3FE0] border-[#6D3FE0]/30'
                            : 'bg-white text-[#6B7280] border-[#E5E7EB]'
                        }`}
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>UPI</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.orderStatus === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === order._id}
                          onClick={() => handleStatusChange(order, 'ready_for_collection')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          <span>Ready for Pickup</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === order._id}
                        onClick={() => handleStatusChange(order, 'completed')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#22C55E] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          Picked Up ({selectedPay === 'counter_upi' ? 'UPI' : 'Cash'})
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === order._id}
                        onClick={() => handleStatusChange(order, 'cancelled')}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-[#EF4444] text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </DashboardShell>
  );
}
