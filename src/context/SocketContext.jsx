import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';
import {
  formatDemandLabel,
  formatINR,
  formatOrderStatusLabel,
  formatPlainReason,
  formatPriceChangeLabel,
  formatVolume,
  getJuiceSpec,
} from '../utils/format';

export const SocketContext = createContext(null);

const resolveSocketUrl = () => {
  const configured = (import.meta.env.VITE_SOCKET_URL || '').trim();
  if (configured) return configured;

  const apiUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (apiUrl.startsWith('http://') || apiUrl.startsWith('https://')) {
    return apiUrl.replace(/\/api\/?$/, '');
  }

  return 'http://localhost:5000';
};

export function SocketProvider({ children }) {
  const { token, isAuthenticated, refreshUser } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [activityFeed, setActivityFeed] = useState([]);
  const [newOrderCount, setNewOrderCount] = useState(0);

  const pushActivity = useCallback((item) => {
    setActivityFeed((prev) => [item, ...prev].slice(0, 30));
  }, []);

  const clearNewOrderCount = useCallback(() => {
    setNewOrderCount(0);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const socketUrl = resolveSocketUrl();
    const client = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    client.on('connect', () => {
      setConnected(true);
      refreshUser();
    });

    client.on('disconnect', () => {
      setConnected(false);
    });

    client.on('connect_error', () => {
      setConnected(false);
    });

    client.on('priceUpdated', (payload) => {
      pushActivity({
        id: `price-${payload.productId}-${Date.now()}`,
        kind: 'price',
        direction: payload.direction,
        title: `${payload.name} ${payload.direction === 'up' ? 'went up' : payload.direction === 'down' ? 'went down' : 'updated'} to ${formatINR(payload.newPrice)}`,
        subtitle:
          formatPlainReason(payload.reason) || formatPriceChangeLabel(payload.changeType),
        createdAt: payload.createdAt || new Date().toISOString(),
      });
    });

    client.on('priceBreakTriggered', (payload) => {
      pushActivity({
        id: `break-${payload.productId}-${Date.now()}`,
        kind: 'priceBreak',
        direction: 'down',
        title: `Quick Price Change on ${payload.name}: ${formatINR(payload.previousPrice)} → ${formatINR(payload.newPrice)}`,
        subtitle:
          formatPlainReason(payload.reason) || formatPriceChangeLabel(payload.changeType),
        createdAt: payload.createdAt || new Date().toISOString(),
      });
    });

    client.on('demandUpdated', (payload) => {
      const stepMl = getJuiceSpec(payload.productId).servingMl;
      pushActivity({
        id: `demand-${payload.productId}-${Date.now()}`,
        kind: 'demand',
        title: `${payload.name}: ${formatDemandLabel(payload.demandState)}`,
        subtitle: `${formatVolume(payload.bottlesSold ?? 0, stepMl)} sold recently • ${formatVolume(payload.availableInventory ?? 0, stepMl)} left`,
        createdAt: payload.evaluatedAt || new Date().toISOString(),
      });
    });

    client.on('inventoryUpdated', (payload) => {
      const stepMl = getJuiceSpec(payload.productId).servingMl;
      const label = payload.isOutOfStock
        ? 'Tank Empty! (Selling Fast)'
        : payload.isLowStock
          ? `Running Low (${formatVolume(payload.availableStock, stepMl)} left)`
          : `${formatVolume(payload.availableStock, stepMl)} left`;
      pushActivity({
        id: `inv-${payload.productId}-${Date.now()}`,
        kind: 'inventory',
        title: `Juice update${payload.productName ? `: ${payload.productName}` : ''}`,
        subtitle: label,
        createdAt: payload.updatedAt || new Date().toISOString(),
      });
    });

    client.on('newOrder', ({ order }) => {
      if (!order) return;
      setNewOrderCount((c) => c + 1);
      pushActivity({
        id: `order-${order._id}-${Date.now()}`,
        kind: 'order',
        title: `New Order ${order.billNumber} (${formatINR(order.totalAmount)})`,
        subtitle: `${order.totalQuantity} customer servings • Pickup ${order.collectionCode} • ${order.customerId?.name || 'Customer'}`,
        createdAt: order.createdAt || new Date().toISOString(),
      });
    });

    client.on('orderStatusUpdated', (payload) => {
      pushActivity({
        id: `order-status-${payload.orderId}-${Date.now()}`,
        kind: 'orderStatus',
        title: `Order ${payload.billNumber} → ${formatOrderStatusLabel(payload.orderStatus)}`,
        subtitle: `${payload.paymentStatus === 'paid' ? 'Paid' : 'Pay at Counter'}`,
        createdAt: new Date().toISOString(),
      });
    });

    client.on('ownerTeamUpdated', (payload) => {
      refreshUser();
      if (payload?.action === 'primary_assigned') {
        pushActivity({
          id: `team-${Date.now()}`,
          kind: 'team',
          title: `Main Owner changed to ${payload.primaryOwnerEmail}`,
          subtitle: 'Access updated for all open screens',
          createdAt: payload.updatedAt || new Date().toISOString(),
        });
      }
    });

    setSocket(client);

    return () => {
      setConnected(false);
      client.disconnect();
    };
  }, [token, isAuthenticated, pushActivity, refreshUser]);

  // Keep owner role/permission state synced via fallback polling when Socket.IO is offline
  useEffect(() => {
    if (!isAuthenticated || connected) return undefined;
    const rolePoll = setInterval(() => {
      refreshUser();
    }, 20000);
    return () => clearInterval(rolePoll);
  }, [isAuthenticated, connected, refreshUser]);

  const value = useMemo(
    () => ({
      socket,
      connected,
      activityFeed,
      newOrderCount,
      clearNewOrderCount,
    }),
    [socket, connected, activityFeed, newOrderCount, clearNewOrderCount]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
