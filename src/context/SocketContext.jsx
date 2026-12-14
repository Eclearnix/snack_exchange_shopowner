import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { io } from 'socket.io-client';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  getOwnerPricing,
  triggerPriceBreak,
  updateOwnerPricingConfig,
} from '../services/pricing.service';
import { getShopSettings, updateShopSettings } from '../services/settings.service';
import {
  clearPausedPricingRules,
  formatDemandLabel,
  formatINR,
  formatOrderStatusLabel,
  formatPlainReason,
  formatPriceChangeLabel,
  formatVolume,
  getJuiceSpec,
  getLiveAnalyticsStopped,
  getPausedPricingRules,
  saveLiveAnalyticsStopped,
  savePausedPricingRules,
} from '../utils/format';
import { resolveBackendOrigin, shouldConnectSocket } from '../utils/backendUrl';
import {
  FIXED_MAX_PRICE,
  FIXED_MIN_PRICE,
  buildWholeRupeeConfigPatch,
  clampWholeMarketPrice,
  healDecimalPricesAndConfigs,
  isPlanetSodaCategory,
} from '../utils/wholeRupees';

export const SocketContext = createContext(null);

const clampStartingPrice = (_product, config) =>
  clampWholeMarketPrice(config?.initialPrice, FIXED_MIN_PRICE);

export function SocketProvider({ children }) {
  const { token, isAuthenticated, isPrimaryOwner, refreshUser } = useAuth();
  const toast = useToast();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [activityFeed, setActivityFeed] = useState([]);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [liveAnalyticsStopped, setLiveAnalyticsStopped] = useState(() => getLiveAnalyticsStopped());
  const [analyticsToggling, setAnalyticsToggling] = useState(false);
  const [allowCounterProductManipulation, setAllowCounterProductManipulation] = useState(false);
  const [counterAccessToggling, setCounterAccessToggling] = useState(false);

  const analyticsStoppedRef = useRef(liveAnalyticsStopped);
  const toastRef = useRef(toast);
  const healedSessionRef = useRef('');

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    if (!isAuthenticated || !token || !isPrimaryOwner) {
      healedSessionRef.current = '';
      return;
    }
    if (healedSessionRef.current === token) return;
    healedSessionRef.current = token;

    getOwnerPricing()
      .then((res) =>
        healDecimalPricesAndConfigs(res.data?.items || [], {
          updateOwnerPricingConfig,
          triggerPriceBreak,
        })
      )
      .catch(() => null);
  }, [isAuthenticated, token, isPrimaryOwner]);

  const refreshShopSettings = useCallback(async () => {
    if (!isAuthenticated || !token) return;
    try {
      const res = await getShopSettings();
      setAllowCounterProductManipulation(
        Boolean(res.data?.settings?.allowCounterProductManipulation)
      );
    } catch {
      // Ignore transient settings read errors
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setAllowCounterProductManipulation(false);
      return;
    }
    refreshShopSettings();
  }, [isAuthenticated, token, refreshShopSettings]);

  const toggleCounterProductManipulation = useCallback(async () => {
    if (!isPrimaryOwner || counterAccessToggling) return false;
    const nextValue = !allowCounterProductManipulation;
    setCounterAccessToggling(true);
    try {
      const res = await updateShopSettings({
        allowCounterProductManipulation: nextValue,
      });
      const saved = Boolean(res.data?.settings?.allowCounterProductManipulation ?? nextValue);
      setAllowCounterProductManipulation(saved);
      toast.info(
        saved
          ? 'Counter Person can now see & manage Drinks in the Counter Portal.'
          : 'Counter Person drink management turned OFF.'
      );
      return true;
    } catch (err) {
      toast.error(err?.message || 'Could not update Counter Person drink access.');
      return false;
    } finally {
      setCounterAccessToggling(false);
    }
  }, [isPrimaryOwner, counterAccessToggling, allowCounterProductManipulation, toast]);

  useEffect(() => {
    analyticsStoppedRef.current = liveAnalyticsStopped;
  }, [liveAnalyticsStopped]);

  const pushActivity = useCallback((item) => {
    setActivityFeed((prev) => [item, ...prev].slice(0, 30));
  }, []);

  const clearNewOrderCount = useCallback(() => {
    setNewOrderCount(0);
  }, []);

  const clearActivityFeed = useCallback(() => {
    setActivityFeed([]);
    setNewOrderCount(0);
  }, []);

  const stopLiveAnalytics = useCallback(
    async ({ resetPricesToInitial = true } = {}) => {
      setAnalyticsToggling(true);
      try {
        if (isPrimaryOwner) {
          const res = await getOwnerPricing();
          const list = res.data?.items || [];
          const existingPaused = getPausedPricingRules();
          const nextPaused = { ...existingPaused };

          await Promise.all(
            list.map(async (entry) => {
              const pid = entry.product?._id;
              const cfg = entry.config || {};
              if (!pid) return;

              // Save original rules only if not already holding a paused override
              if (!nextPaused[pid] && Number(cfg.salesThreshold) < 90000) {
                nextPaused[pid] = {
                  continuousPurchaseEnabled: Boolean(cfg.continuousPurchaseEnabled),
                  salesThreshold: cfg.salesThreshold ?? 10,
                  lowDemandThreshold: cfg.lowDemandThreshold ?? 2,
                  cooldownMinutes: cfg.cooldownMinutes ?? 0,
                  autoPriceBreak: Boolean(cfg.autoPriceBreak),
                  autoBreakOnMax: cfg.autoBreakOnMax ?? true,
                };
              }

              await updateOwnerPricingConfig(pid, {
                ...(buildWholeRupeeConfigPatch(entry.product, cfg) || {}),
                continuousPurchaseEnabled: false,
                salesThreshold: 99999,
                lowDemandThreshold: 0,
                cooldownMinutes: 1440,
                autoPriceBreak: false,
              });

              if (resetPricesToInitial) {
                const startPrice = clampStartingPrice(entry.product, cfg);
                if (
                  cfg.manualPriceBreak !== false &&
                  Number(entry.product?.currentPrice) !== startPrice
                ) {
                  await triggerPriceBreak(pid, {
                    targetPrice: startPrice,
                    reason: 'New day starting price (live analytics stopped)',
                  }).catch(() => null);
                }
              }
            })
          );

          savePausedPricingRules(nextPaused);
        }

        saveLiveAnalyticsStopped(true);
        analyticsStoppedRef.current = true;
        setLiveAnalyticsStopped(true);
        setActivityFeed([]);
        toast.info(
          resetPricesToInitial
            ? 'Live analytics stopped. Soda prices reset to starting rates.'
            : 'Live analytics stopped.'
        );
        return true;
      } catch (err) {
        toast.error(err?.message || 'Could not stop live analytics right now.');
        return false;
      } finally {
        setAnalyticsToggling(false);
      }
    },
    [isPrimaryOwner, toast]
  );

  const startLiveAnalytics = useCallback(async () => {
    setAnalyticsToggling(true);
    try {
      if (isPrimaryOwner) {
        const res = await getOwnerPricing();
        const list = res.data?.items || [];
        const savedMap = getPausedPricingRules();

        await Promise.all(
          list.map(async (entry) => {
            const pid = entry.product?._id;
            const cfg = entry.config || {};
            if (!pid) return;
            if (
              entry.product?.pricingMode === 'fixed_pos' ||
              !isPlanetSodaCategory(entry.product?.category)
            ) {
              return;
            }

            const saved = savedMap[pid];
            const restoredSalesThreshold =
              saved?.salesThreshold && saved.salesThreshold < 90000
                ? saved.salesThreshold
                : Number(cfg.salesThreshold) < 90000
                  ? cfg.salesThreshold
                  : 10;
            const restoredLowDemand =
              saved?.lowDemandThreshold !== undefined
                ? saved.lowDemandThreshold
                : cfg.lowDemandThreshold < restoredSalesThreshold
                  ? cfg.lowDemandThreshold
                  : 2;

            const wholePatch = buildWholeRupeeConfigPatch(entry.product, cfg);
            await updateOwnerPricingConfig(pid, {
              ...(wholePatch || {}),
              continuousPurchaseEnabled: saved?.continuousPurchaseEnabled ?? false,
              salesThreshold: restoredSalesThreshold,
              lowDemandThreshold: restoredLowDemand,
              cooldownMinutes: saved?.cooldownMinutes ?? 0,
              autoPriceBreak: saved?.autoPriceBreak ?? false,
              autoBreakOnMax: saved?.autoBreakOnMax ?? true,
            });

            const curPrice = Number(entry.product?.currentPrice);
            if (
              Number.isFinite(curPrice) &&
              (!Number.isInteger(curPrice) ||
                curPrice < FIXED_MIN_PRICE ||
                curPrice > FIXED_MAX_PRICE) &&
              cfg.manualPriceBreak !== false
            ) {
              const snapped = clampWholeMarketPrice(curPrice, FIXED_MIN_PRICE);
              if (snapped !== curPrice) {
                await triggerPriceBreak(pid, {
                  targetPrice: snapped,
                  reason: `Adjusted to whole Rupee within ₹${FIXED_MIN_PRICE}–₹${FIXED_MAX_PRICE} (₹${snapped})`,
                }).catch(() => null);
              }
            }
          })
        );

        clearPausedPricingRules();
      }

      saveLiveAnalyticsStopped(false);
      analyticsStoppedRef.current = false;
      setLiveAnalyticsStopped(false);
      toast.success('Live analytics started. Auto price updates are running.');
      return true;
    } catch (err) {
      toast.error(err?.message || 'Could not start live analytics right now.');
      return false;
    } finally {
      setAnalyticsToggling(false);
    }
  }, [isPrimaryOwner, toast]);

  useEffect(() => {
    if (!isAuthenticated || !token) {
      setConnected(false);
      setSocket(null);
      return undefined;
    }

    const socketOrigin = resolveBackendOrigin();
    if (!shouldConnectSocket(socketOrigin)) {
      setConnected(false);
      setSocket(null);
      return undefined;
    }

    const client = io(socketOrigin, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
    });

    client.on('connect', () => {
      setConnected(true);
    });

    client.on('disconnect', () => {
      setConnected(false);
    });

    client.on('connect_error', () => {
      setConnected(false);
    });

    client.on('priceUpdated', (payload) => {
      if (analyticsStoppedRef.current) return;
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
      if (analyticsStoppedRef.current) return;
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
      if (analyticsStoppedRef.current) return;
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
      if (analyticsStoppedRef.current) return;
      const stepMl = getJuiceSpec(payload.productId).servingMl;
      const label = payload.isOutOfStock
        ? 'Tank Empty! (Selling Fast)'
        : payload.isLowStock
          ? `Running Low (${formatVolume(payload.availableStock, stepMl)} left)`
          : `${formatVolume(payload.availableStock, stepMl)} left`;
      pushActivity({
        id: `inv-${payload.productId}-${Date.now()}`,
        kind: 'inventory',
        title: `Soda update${payload.productName ? `: ${payload.productName}` : ''}`,
        subtitle: label,
        createdAt: payload.updatedAt || new Date().toISOString(),
      });
    });

    client.on('newOrder', ({ order }) => {
      if (!order) return;
      setNewOrderCount((c) => c + 1);
      if (analyticsStoppedRef.current) return;
      pushActivity({
        id: `order-${order._id}-${Date.now()}`,
        kind: 'order',
        title: `New Order ${order.billNumber} (${formatINR(order.totalAmount)})`,
        subtitle: `${order.totalQuantity} customer servings • Pickup ${order.collectionCode} • ${order.customerId?.name || 'Customer'}`,
        createdAt: order.createdAt || new Date().toISOString(),
      });
    });

    client.on('orderStatusUpdated', (payload) => {
      if (analyticsStoppedRef.current) return;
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

    client.on('shopSettingsUpdated', (payload) => {
      if (payload?.allowCounterProductManipulation !== undefined) {
        setAllowCounterProductManipulation(Boolean(payload.allowCounterProductManipulation));
      }
    });

    client.on('shopDataReset', () => {
      setActivityFeed([]);
      setNewOrderCount(0);
    });

    client.on('localInventoryAlert', (payload) => {
      const msg = payload?.message || 'SE POS ingredient stock is low or out of stock.';
      pushActivity({
        id: `se-pos-ing-alert-${Date.now()}`,
        kind: 'inventoryAlert',
        title: 'SE POS Ingredient Alert',
        subtitle: msg,
        createdAt: payload?.alertedAt || new Date().toISOString(),
      });
      toastRef.current?.error(msg);
    });

    setSocket(client);

    return () => {
      setConnected(false);
      client.disconnect();
    };
  }, [token, isAuthenticated, pushActivity, refreshUser]);

  // Keep owner role/permission & settings synced via fallback polling when Socket.IO is offline
  useEffect(() => {
    if (!isAuthenticated || connected) return undefined;
    const rolePoll = setInterval(() => {
      refreshUser();
      refreshShopSettings();
    }, 6000);
    return () => clearInterval(rolePoll);
  }, [isAuthenticated, connected, refreshUser, refreshShopSettings]);

  const value = useMemo(
    () => ({
      socket,
      connected,
      activityFeed,
      newOrderCount,
      clearNewOrderCount,
      clearActivityFeed,
      liveAnalyticsStopped,
      analyticsToggling,
      stopLiveAnalytics,
      startLiveAnalytics,
      allowCounterProductManipulation,
      counterAccessToggling,
      toggleCounterProductManipulation,
    }),
    [
      socket,
      connected,
      activityFeed,
      newOrderCount,
      clearNewOrderCount,
      clearActivityFeed,
      liveAnalyticsStopped,
      analyticsToggling,
      stopLiveAnalytics,
      startLiveAnalytics,
      allowCounterProductManipulation,
      counterAccessToggling,
      toggleCounterProductManipulation,
    ]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}
