import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Droplets,
  Flame,
  History,
  PackagePlus,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/common/ProductImage';
import ProductCardBackground from '../../components/common/ProductCardBackground';
import CategoryDietBrowser from '../../components/common/CategoryDietBrowser';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import StockMovementModal from '../../components/inventory/StockMovementModal';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  getOwnerInventory,
  stockInProduct,
  updateProductInventory,
} from '../../services/inventory.service';
import { getOwnerPricing, triggerPriceBreak } from '../../services/pricing.service';
import { getPosIngredientsOverview } from '../../services/sePos.service';
import {
  applyDropBaseline,
  formatINR,
  formatPlainReason,
  formatVolume,
  litresToServings,
  markDropSetupComplete,
  markProductDropped,
  reconcileDroppedItemsWithStock,
  saveJuiceSpec,
  servingsToLitres,
} from '../../utils/format';
import { FIXED_MIN_PRICE, clampWholeMarketPrice, isPlanetSodaCategory } from '../../utils/wholeRupees';
import { isNonVegProduct } from '../../utils/diet';
import { getPageCache, setPageCache } from '../../utils/pageCache';

export default function InventoryPage() {
  const cachedInv = useMemo(() => getPageCache('owner_inventory'), []);
  const { isPrimaryOwner, refreshUser } = useAuth();
  const {
    socket,
    liveAnalyticsStopped,
    analyticsToggling,
    stopLiveAnalytics,
    startLiveAnalytics,
  } = useSocket();
  const [summary, setSummary] = useState(() => cachedInv?.summary ?? null);
  const [items, setItems] = useState(() => cachedInv?.items ?? []);
  const [recipeByProductId, setRecipeByProductId] = useState(
    () => new Map(cachedInv?.recipeEntries ?? [])
  );
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [viewStep, setViewStep] = useState('categories'); // 'categories' | 'diet' | 'products'
  const [dietFilter, setDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [loading, setLoading] = useState(() => !cachedInv);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();

  // Refill state (litres) per product
  const [refillLitres, setRefillLitres] = useState({});
  const [stockInType, setStockInType] = useState({});
  const [stockInReason, setStockInReason] = useState({});

  // Fresh start form state per dropped product (starts blank until shop owner enters values)
  const [freshSetup, setFreshSetup] = useState({});

  const [actionModal, setActionModal] = useState(null); // { item, spec, mode }
  const [modalLitres, setModalLitres] = useState('');
  const [modalReason, setModalReason] = useState('');
  const [confirmDialog, setConfirmDialog] = useState(null); // { kind: 'drop' | 'reset', mode: 'single' | 'all', item?: inv }
  const [submitting, setSubmitting] = useState(false);

  const [ledgerTarget, setLedgerTarget] = useState(null); // { productId, productName }
  const [stockSearch, setStockSearch] = useState('');

  const notify = (msg) => {
    toast.success(formatPlainReason(msg));
  };

  const loadInventory = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    try {
      const [res, ingRes] = await Promise.all([
        getOwnerInventory(),
        getPosIngredientsOverview().catch(() => null),
      ]);
      const fetchedItems = res.data.items || [];
      reconcileDroppedItemsWithStock(fetchedItems);
      const nextSummary = res.data.summary || null;
      setSummary(nextSummary);
      setItems(fetchedItems);
      let recipeEntries = cachedInv?.recipeEntries ?? [];
      if (ingRes?.data?.products) {
        recipeEntries = ingRes.data.products.map((p) => [String(p._id || p.productId), p]);
        setRecipeByProductId(new Map(recipeEntries));
      }
      setPageCache('owner_inventory', {
        summary: nextSummary,
        items: fetchedItems,
        recipeEntries,
      });
    } catch (err) {
      if (!silent || showRefreshing) {
        toast.error(formatPlainReason(err.message));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadInventory({ silent: Boolean(cachedInv) });
  }, [loadInventory, cachedInv]);

  const pollInventory = useCallback(() => {
    loadInventory({ silent: true });
  }, [loadInventory]);
  useFallbackPoll(pollInventory, 4000, { pollWhilePaused: true });

  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdate = () => loadInventory({ silent: true });
    socket.on('inventoryUpdated', handleUpdate);
    socket.on('localInventoryUpdated', handleUpdate);
    socket.on('localInventoryAlert', handleUpdate);
    socket.on('newOrder', handleUpdate);
    socket.on('orderStatusUpdated', handleUpdate);
    socket.on('shopDataReset', handleUpdate);
    return () => {
      socket.off('inventoryUpdated', handleUpdate);
      socket.off('localInventoryUpdated', handleUpdate);
      socket.off('localInventoryAlert', handleUpdate);
      socket.off('newOrder', handleUpdate);
      socket.off('orderStatusUpdated', handleUpdate);
      socket.off('shopDataReset', handleUpdate);
    };
  }, [socket, loadInventory]);

  // Compute view state per item respecting Drop baseline & per-drink servingMl / tankLitres
  const viewItems = useMemo(() => {
    return items
      .filter((inv) => inv.productId)
      .map((inv) => {
        const pid = inv.productId._id;
        const effective = applyDropBaseline(pid, inv);
        const fullTankServings = effective.needsSetup
          ? 0
          : litresToServings(effective.tankLitres, effective.servingMl) || 64;
        return {
          inv,
          product: inv.productId,
          pid,
          effective,
          fullTankServings,
        };
      });
  }, [items]);

  // Top KPI totals calculated in true litres across all items (zeroed cleanly after Drop)
  const volumeSummary = useMemo(() => {
    let availableLitres = 0;
    let availableServings = 0;
    let reservedLitres = 0;
    let soldLitres = 0;
    let wastedLitres = 0;
    let spoiledLitres = 0;
    let lowCount = 0;

    for (const row of viewItems) {
      const { effective } = row;
      const stepMl = effective.servingMl;
      availableServings += effective.availableStock;
      availableLitres += (effective.availableStock * stepMl) / 1000;
      reservedLitres += (effective.reservedStock * stepMl) / 1000;
      soldLitres += (effective.soldStock * stepMl) / 1000;
      wastedLitres += (effective.damagedStock * stepMl) / 1000;
      spoiledLitres += (effective.expiredStock * stepMl) / 1000;
      if (!effective.needsSetup && effective.availableStock <= effective.lowStockThreshold) {
        lowCount += 1;
      }
    }

    const fmtL = (val) => {
      const n = Number(val || 0);
      if (n <= 0) return '0 L';
      if (n < 1) return `${Math.round(n * 1000)} ml`;
      return `${Number(n.toFixed(3))} L`;
    };

    return {
      availableLabel: fmtL(availableLitres),
      availableServings,
      reservedLabel: fmtL(reservedLitres),
      soldLabel: fmtL(soldLitres),
      wastedLabel: fmtL(wastedLitres),
      spoiledLabel: fmtL(spoiledLitres),
      lowCount,
    };
  }, [viewItems]);

  const submitJuiceRefill = async (
    productId,
    productName,
    qtyAmount,
    servingMl,
    typeOverride
  ) => {
    const targetRow = viewItems.find((r) => r.pid === productId);
    const isSodaTank =
      targetRow?.product?.inventoryMode === 'soda_tank' ||
      isPlanetSodaCategory(targetRow?.product?.category);

    if (isSodaTank) {
      if (!Number.isInteger(qtyAmount) || qtyAmount < 1) {
        toast.error(`Please enter Litres in steps of ${servingMl} ml (${servingMl / 1000} L).`);
        return;
      }

      if (targetRow && !targetRow.effective.needsSetup) {
        const remainingServings = Math.max(
          0,
          targetRow.fullTankServings - targetRow.effective.availableStock
        );
        if (qtyAmount > remainingServings) {
          toast.error(
            remainingServings === 0
              ? `${productName} tank is already full (${targetRow.effective.tankLitres} L limit). Increase Tank Size first to add more soda.`
              : `Cannot add ${formatVolume(qtyAmount, servingMl)}. Only ${formatVolume(remainingServings, servingMl)} space left in the ${targetRow.effective.tankLitres} L tank. Increase Tank Size first to exceed ${targetRow.effective.tankLitres} L.`
          );
          return;
        }
      }
    } else if (!Number.isInteger(qtyAmount) || qtyAmount < 1) {
      toast.error('Please enter a whole positive unit count (e.g. 10 pcs).');
      return;
    }

    setSubmitting(true);
    try {
      await stockInProduct({
        productId,
        quantity: qtyAmount,
        type: typeOverride || stockInType[productId] || 'STOCK_IN',
        reason:
          stockInReason[productId]?.trim() ||
          (isSodaTank ? 'Soda tank refill' : 'Unit stock refill'),
      });
      notify(
        isSodaTank
          ? `Added ${formatVolume(qtyAmount, servingMl)} to ${productName}.`
          : `Added ${qtyAmount} pcs to ${productName}.`
      );
      setRefillLitres((prev) => ({ ...prev, [productId]: '' }));
      setStockInReason((prev) => ({ ...prev, [productId]: '' }));
      await loadInventory({ silent: true });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStockIn = async (row) => {
    const isSodaTank =
      row.product?.inventoryMode === 'soda_tank' ||
      isPlanetSodaCategory(row.product?.category);
    const qty = isSodaTank
      ? litresToServings(refillLitres[row.pid], row.effective.servingMl)
      : Math.round(Number(refillLitres[row.pid] || 0));
    await submitJuiceRefill(row.pid, row.product.name, qty, row.effective.servingMl);
  };

  const handleFreshField = (productId, field, value) => {
    setFreshSetup((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] || {}),
        [field]: value,
      },
    }));
  };

  // Restore starting prices cleanly whenever tank Drop / fresh refill happens
  const restoreStartingPrices = useCallback(async (productIds) => {
    try {
      const res = await getOwnerPricing();
      const entries = res.data?.items || [];
      const idSet = new Set(productIds.map((id) => String(id)));
      await Promise.all(
        entries
          .filter((entry) => entry.product?._id && idSet.has(String(entry.product._id)))
          .map(async (entry) => {
            const cfg = entry.config || {};
            const startPrice = clampWholeMarketPrice(cfg.initialPrice, FIXED_MIN_PRICE);
            if (
              cfg.manualPriceBreak !== false &&
              Number(entry.product.currentPrice) !== startPrice
            ) {
              await triggerPriceBreak(entry.product._id, {
                targetPrice: startPrice,
                reason: 'New day starting price',
              }).catch(() => null);
            }
          })
      );
    } catch {
      // Ignore if pricing endpoint temporarily unavailable
    }
  }, []);

  const handleSaveFreshSetup = async (e, row) => {
    e.preventDefault();
    const pid = row.pid;
    const fields = freshSetup[pid] || {};
    const servingMl = Number(fields.servingMl);
    const tankLitres = Number(fields.tankLitres);
    const initialLitres = Number(fields.initialLitres);
    const lowAlertLitres = Number(fields.lowAlertLitres || 0);

    if (!Number.isInteger(servingMl) || servingMl < 50) {
      toast.error('Enter a valid customer serving size in ml (at least 50 ml, e.g. 250).');
      return;
    }
    if (!Number.isFinite(tankLitres) || tankLitres <= 0) {
      toast.error('Enter the full tank size in Litres (e.g. 16).');
      return;
    }
    const tankServingsCheck = litresToServings(tankLitres, servingMl);
    if (!Number.isInteger(tankServingsCheck) || tankServingsCheck < 1) {
      toast.error(
        `Full tank (${tankLitres} L) must divide evenly by ${servingMl} ml per customer.`
      );
      return;
    }

    const startServings = litresToServings(initialLitres, servingMl);
    if (!Number.isInteger(startServings) || startServings < 0) {
      toast.error(
        `Starting soda (${initialLitres} L) must divide evenly by ${servingMl} ml per customer.`
      );
      return;
    }
    if (startServings > tankServingsCheck) {
      toast.error(
        `Starting soda (${initialLitres} L) cannot exceed Full Tank (${tankLitres} L). Increase Full Tank size first.`
      );
      return;
    }

    const lowServings = litresToServings(lowAlertLitres, servingMl);
    if (!Number.isInteger(lowServings) || lowServings < 0) {
      toast.error(
        `Low warning (${lowAlertLitres} L) must divide evenly by ${servingMl} ml per customer.`
      );
      return;
    }

    setSubmitting(true);
    try {
      await updateProductInventory(pid, {
        action: 'threshold',
        lowStockThreshold: lowServings,
        tankCapacityLitres: tankLitres,
        servingSizeMl: servingMl,
        reason: `Setup fresh soda: ${tankLitres} L tank, ${servingMl} ml serving`,
      });

      if (startServings > 0) {
        await stockInProduct({
          productId: pid,
          quantity: startServings,
          type: 'INITIAL_STOCK',
          reason: `Starting fresh ${formatVolume(startServings, servingMl)} (${servingMl} ml serving)`,
        });
      } else {
        await updateProductInventory(pid, {
          action: 'adjust',
          availableStock: 0,
          reason: `Tank set at 0 L (${tankLitres} L capacity, ${servingMl} ml serving)`,
        });
      }

      // Ensure new-day starting price is not inflated by prior empty-tank high demand
      await restoreStartingPrices([pid]);

      markDropSetupComplete(pid, { servingMl, tankLitres });
      setFreshSetup((prev) => {
        const next = { ...prev };
        delete next[pid];
        return next;
      });
      notify(
        `${row.product.name} saved: ${tankLitres} L tank, ${servingMl} ml per customer, ${formatVolume(startServings, servingMl)} ready at starting price.`
      );
      await loadInventory({ silent: true });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const openActionModal = (row, mode) => {
    const isSodaTank =
      row.product?.inventoryMode === 'soda_tank' ||
      isPlanetSodaCategory(row.product?.category);
    setActionModal({ item: row.inv, effective: row.effective, mode, isSodaTank });
    setModalReason('');
    if (!isSodaTank) {
      if (mode === 'adjust') setModalLitres(String(row.effective.availableStock));
      else if (mode === 'threshold') setModalLitres(String(row.effective.lowStockThreshold));
      else setModalLitres('1');
      return;
    }
    const stepMl = row.effective.servingMl;
    if (mode === 'adjust') setModalLitres(String(servingsToLitres(row.effective.availableStock, stepMl)));
    else if (mode === 'threshold')
      setModalLitres(String(servingsToLitres(row.effective.lowStockThreshold, stepMl)));
    else if (mode === 'capacity') setModalLitres(String(row.effective.tankLitres));
    else setModalLitres(String(stepMl / 1000));
  };

  const handleActionSubmit = async (e) => {
    e.preventDefault();
    if (!actionModal) return;

    const { item, effective, mode, isSodaTank = true } = actionModal;
    const productId = item.productId._id;
    const stepMl = effective.servingMl;
    const qty = isSodaTank
      ? litresToServings(modalLitres, stepMl)
      : Math.round(Number(modalLitres));

    if (
      !Number.isInteger(qty) ||
      ((mode === 'damaged' || mode === 'expired' || mode === 'capacity') && qty < 1) ||
      qty < 0
    ) {
      toast.error(
        isSodaTank
          ? `Please enter Litres in steps of ${stepMl} ml (${stepMl / 1000} L).`
          : 'Please enter a valid whole unit quantity.'
      );
      return;
    }

    const fullCapacityServings = litresToServings(effective.tankLitres, stepMl) || 64;
    if (isSodaTank && mode === 'adjust' && qty > fullCapacityServings) {
      toast.error(
        `Cannot set tank amount above ${effective.tankLitres} L capacity. Increase Tank Size first.`
      );
      return;
    }
    if (isSodaTank && mode === 'capacity' && qty < effective.availableStock) {
      toast.error(
        `Tank capacity cannot be less than soda currently in tank (${formatVolume(effective.availableStock, stepMl)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = { action: mode, reason: modalReason.trim() };
      if (mode === 'damaged' || mode === 'expired') {
        payload.quantity = qty;
      } else if (mode === 'adjust') {
        payload.availableStock = qty;
      } else if (mode === 'threshold') {
        payload.lowStockThreshold = qty;
      } else if (mode === 'capacity') {
        payload.tankCapacityLitres = Number(modalLitres);
        payload.servingSizeMl = stepMl;
      }

      await updateProductInventory(productId, payload);
      if (isSodaTank && mode === 'capacity') {
        saveJuiceSpec(productId, { servingMl: stepMl, tankLitres: Number(modalLitres) });
      }
      notify(
        mode === 'capacity'
          ? `Tank capacity set to ${Number(modalLitres)} L for ${item.productId.name}.`
          : `Stock updated for ${item.productId.name}.`
      );
      setActionModal(null);
      await loadInventory({ silent: true });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickRemove = async (row, isSodaTank) => {
    const pid = row.pid;
    const raw = String(refillLitres[pid] ?? '').trim();
    if (!raw) {
      openActionModal(row, 'damaged');
      return;
    }
    const stepMl = row.effective.servingMl;
    const qty = isSodaTank ? litresToServings(raw, stepMl) : Math.round(Number(raw));
    if (!Number.isInteger(qty) || qty < 1) {
      toast.error(
        isSodaTank
          ? `Please enter Litres in steps of ${stepMl} ml (${stepMl / 1000} L).`
          : 'Please enter a valid whole unit quantity.'
      );
      return;
    }
    if (qty > row.effective.availableStock) {
      toast.error(
        isSodaTank
          ? `Cannot remove ${formatVolume(qty, stepMl)}; only ${formatVolume(row.effective.availableStock, stepMl)} left.`
          : `Cannot remove ${qty} pcs; only ${row.effective.availableStock} pcs left.`
      );
      return;
    }
    setSubmitting(true);
    try {
      await updateProductInventory(pid, {
        action: 'damaged',
        quantity: qty,
        reason: isSodaTank ? 'Owner removed litres' : 'Owner removed stock',
      });
      setRefillLitres((prev) => ({ ...prev, [pid]: '' }));
      notify(
        isSodaTank
          ? `Removed ${formatVolume(qty, stepMl)} from ${row.product.name}.`
          : `Removed ${qty} pcs from ${row.product.name}.`
      );
      await loadInventory({ silent: true });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDialog = async () => {
    if (!confirmDialog) return;
    setSubmitting(true);
    try {
      if (confirmDialog.kind === 'drop') {
        // Auto-stop live analytics first so dropping stock doesn't trigger continuous surge hikes
        if (!liveAnalyticsStopped) {
          await stopLiveAnalytics({ resetPricesToInitial: false });
        }

        if (confirmDialog.mode === 'all') {
          await Promise.all(
            viewItems.map(async (row) => {
              await updateProductInventory(row.pid, {
                action: 'adjust',
                availableStock: 0,
                lowStockThreshold: 0,
                reason: 'Drop — new day setup starting from 0 L',
              });
              markProductDropped(row.pid, row.inv);
            })
          );
          await restoreStartingPrices(viewItems.map((r) => r.pid));
          setRefillLitres({});
          setStockInReason({});
          setFreshSetup({});
          notify(
            'Drop complete & Live Analytics stopped! Fill your new-day Litres without price spikes, then click Start Live Analytics when ready.'
          );
        } else {
          const { row } = confirmDialog;
          await updateProductInventory(row.pid, {
            action: 'adjust',
            availableStock: 0,
            lowStockThreshold: 0,
            reason: 'Drop — new day setup starting from 0 L',
          });
          markProductDropped(row.pid, row.inv);
          await restoreStartingPrices([row.pid]);
          setRefillLitres((prev) => ({ ...prev, [row.pid]: '' }));
          setStockInReason((prev) => ({ ...prev, [row.pid]: '' }));
          setFreshSetup((prev) => {
            const next = { ...prev };
            delete next[row.pid];
            return next;
          });
          notify(
            `Drop complete for ${row.product.name} & Live Analytics stopped! Enter volume & Litres from start.`
          );
        }
      } else if (confirmDialog.kind === 'reset') {
        if (!liveAnalyticsStopped) {
          await stopLiveAnalytics({ resetPricesToInitial: false });
        }
        if (confirmDialog.mode === 'all') {
          const nonZeroRows = viewItems.filter((r) => r.effective.availableStock > 0);
          await Promise.all(
            nonZeroRows.map((row) =>
              updateProductInventory(row.pid, {
                action: 'adjust',
                availableStock: 0,
                reason: 'All soda tanks reset to 0 L for fresh refill',
              })
            )
          );
          await restoreStartingPrices(nonZeroRows.map((r) => r.pid));
          const nextTypes = {};
          for (const row of viewItems) nextTypes[row.pid] = 'INITIAL_STOCK';
          setStockInType((prev) => ({ ...prev, ...nextTypes }));
          setRefillLitres({});
          setStockInReason({});
          notify('All tanks restarted at 0 L & prices kept steady.');
        } else {
          const { row } = confirmDialog;
          await updateProductInventory(row.pid, {
            action: 'adjust',
            availableStock: 0,
            reason: 'Tank reset to 0 L for fresh refill',
          });
          await restoreStartingPrices([row.pid]);
          setStockInType((prev) => ({ ...prev, [row.pid]: 'INITIAL_STOCK' }));
          setRefillLitres((prev) => ({ ...prev, [row.pid]: '' }));
          setStockInReason((prev) => ({ ...prev, [row.pid]: '' }));
          notify(`${row.product.name} restarted at 0 L & price kept steady.`);
        }
      }

      setConfirmDialog(null);
      await loadInventory({ silent: true });
    } catch (err) {
      toast.error(formatPlainReason(err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const previewModalServings = actionModal
    ? litresToServings(modalLitres, actionModal.effective.servingMl)
    : NaN;
  const hasAnyJuiceInTanks = viewItems.some((r) => r.effective.availableStock > 0);

  return (
    <DashboardShell
      title="Soda Stock"
      description="Manage soda Litres and customer serving size (ml). Use Drop anytime to clear all readings and start entering volume and Litres fresh."
      actions={
        <>
          {isPrimaryOwner && viewItems.length > 0 && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmDialog({ kind: 'drop', mode: 'all' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Drop All</span>
              </button>
              <button
                type="button"
                disabled={submitting || !hasAnyJuiceInTanks}
                onClick={() => setConfirmDialog({ kind: 'reset', mode: 'all' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-xs font-bold text-[#EF4444] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset All to 0 L</span>
              </button>
            </>
          )}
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
        </>
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="View-Only Access: You can check remaining soda Litres and history. Only the Main Owner can refill soda, drop readings, or change low warnings." />
      )}

      {/* Concept + Drop Banner */}
      <div className="mb-6 rounded-2xl bg-[#ECFDF5] border border-[#047857]/25 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0">
            <Flame className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0F172A]">
              Soda Tank Capacity &amp; Serving Size (Default: 16 L Tank • 250 ml / Customer)
            </p>
            <p className="text-xs text-[#475569] mt-0.5">
              Need a completely clean slate? Click <strong>Drop All</strong> (or{' '}
              <strong>Drop</strong> on any drink) to clear all stock readings and Litres while keeping
              your drinks ready to set up from the start.
            </p>
          </div>
        </div>
        {volumeSummary.lowCount > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-bold shrink-0">
            <AlertTriangle className="h-3.5 w-3.5" />
            {volumeSummary.lowCount} Low Soda Warning{volumeSummary.lowCount === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 mb-6">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] uppercase">In Tanks</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#0F172A]">
              {volumeSummary.availableLabel}
            </p>
            <span className="text-[10px] text-[#475569]">
              {volumeSummary.availableServings} servings
            </span>
          </div>
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] uppercase">
              Held for Orders
            </span>
            <p className="mt-1 text-xl font-extrabold font-mono text-amber-600">
              {volumeSummary.reservedLabel}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] uppercase">Served</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#047857]">
              {volumeSummary.soldLabel}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] uppercase">Wasted</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#EF4444]">
              {volumeSummary.wastedLabel}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] uppercase">Spoiled</span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#EF4444]">
              {volumeSummary.spoiledLabel}
            </p>
          </div>
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
            <span className="text-[11px] font-semibold text-[#475569] uppercase">
              Low Warnings
            </span>
            <p className="mt-1 text-xl font-extrabold font-mono text-[#047857]">
              {volumeSummary.lowCount}
            </p>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="mb-4 relative">
        <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={stockSearch}
          onChange={(e) => {
            const val = e.target.value;
            setStockSearch(val);
            if (val.trim()) setViewStep('products');
          }}
          placeholder="Search product in inventory..."
          className="w-full h-10 rounded-2xl bg-white border border-[#E2E8F0] focus:border-[#047857] focus:outline-none pl-10 pr-4 text-xs text-[#0F172A] shadow-sm"
        />
      </div>

      {/* Category -> Veg/Non-Veg -> Per-Product Stock Cards */}
      <CategoryDietBrowser
        items={viewItems}
        getProduct={(row) => row.product}
        viewStep={viewStep}
        setViewStep={setViewStep}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        dietFilter={dietFilter}
        setDietFilter={setDietFilter}
        loading={loading}
        subtitle="Select a category first, then Veg or Non-Veg to view & refill stock."
      >
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {viewItems
            .filter((row) => {
              const q = stockSearch.trim().toLowerCase();
              if (q) {
                return `${row.product?.name || ''} ${row.product?.category || ''} ${row.product?.sku || ''}`
                  .toLowerCase()
                  .includes(q);
              }
              const catMatch =
                selectedCategory === 'All' ||
                String(row.product?.category || '').toLowerCase() ===
                  selectedCategory.toLowerCase() ||
                (selectedCategory.toLowerCase() === 'mrp items' &&
                  String(row.product?.parentCategory || '').toLowerCase() === 'mrp items');
              if (!catMatch) return false;
              if (dietFilter === 'veg') return !isNonVegProduct(row.product);
              if (dietFilter === 'non_veg') return isNonVegProduct(row.product);
              return true;
            })
            .map((row) => {
              const { inv, product, pid, effective, fullTankServings } = row;
              const isSodaTank =
                product?.inventoryMode === 'soda_tank' ||
                isPlanetSodaCategory(product?.category);
              const stepMl = effective.servingMl;
              const isDateExpired = (expiryDate) => {
                if (!expiryDate) return false;
                const d = new Date(expiryDate);
                if (Number.isNaN(d.getTime())) return false;
                const endOfDay = new Date(d);
                endOfDay.setUTCHours(23, 59, 59, 999);
                return Date.now() > endOfDay.getTime();
              };
              const recipeInfo = recipeByProductId.get(String(pid));
              const hasRecipe = Boolean(recipeInfo?.hasRecipe);
              const isProductExpired =
                isDateExpired(inv?.expiryDate) || Boolean(recipeInfo?.hasExpiredIngredient);
              const calcMakeable = hasRecipe ? Number(recipeInfo?.maxMakeableUnits ?? 0) : null;
              const solidAvailable = isProductExpired ? 0 : (calcMakeable ?? 0);
              const isOut = isProductExpired || (isSodaTank
                ? effective.availableStock === 0
                : hasRecipe && solidAvailable === 0);
              const isLow = !isProductExpired && (isSodaTank
                ? !effective.needsSetup && effective.availableStock <= effective.lowStockThreshold
                : hasRecipe && solidAvailable <= effective.lowStockThreshold);
              const tankPct =
                fullTankServings > 0
                  ? Math.min(
                    100,
                    Math.max(0, Math.round((effective.availableStock / fullTankServings) * 100))
                  )
                  : 0;
              const servingsNeededForFullTank = Math.max(
                0,
                fullTankServings - effective.availableStock
              );
              const fields = freshSetup[pid] || {};
              const oneLitreServings = litresToServings(1, stepMl);
              const fourLitreServings = litresToServings(4, stepMl);

              return (
                <div
                  key={inv._id}
                  className={`relative overflow-hidden rounded-2xl bg-white border p-4 shadow-sm flex flex-col gap-3 h-full ${effective.needsSetup
                      ? 'border-[#047857]/40'
                      : isOut
                        ? 'border-red-300'
                        : isLow
                          ? 'border-amber-300'
                          : 'border-[#E2E8F0]'
                    }`}
                >
                  <ProductCardBackground src={product.image} alt={product.name} />

                  {/* Header */}
                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImage src={product.image} alt={product.name} className="h-10 w-10 rounded-xl shrink-0" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-[#0F172A] truncate">{product.name}</h3>
                        <p className="text-xs font-mono font-bold text-[#047857]">
                          {formatINR(product.currentPrice)}
                          {isSodaTank && !effective.needsSetup ? ` / ${stepMl} ml` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setLedgerTarget({ productId: pid, productName: product.name })}
                        title={isSodaTank ? 'Soda History' : 'Stock History'}
                        className="p-1.5 rounded-lg bg-white/90 border border-[#E2E8F0] hover:border-[#047857] text-[#047857] cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      {isPrimaryOwner && isSodaTank && !effective.needsSetup && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmDialog({ kind: 'drop', mode: 'single', row })}
                          title="Drop soda readings and start fresh"
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-[#EF4444] cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isProductExpired ? (
                        <div className="flex items-center gap-1.5">
                          <span className="whitespace-nowrap px-3 py-1 rounded-full text-xs font-extrabold bg-red-600 text-white border border-red-700">
                            Product Expired
                          </span>
                          {isPrimaryOwner && isDateExpired(inv?.expiryDate) && (
                            <button
                              type="button"
                              onClick={async () => {
                                const curAvail = Math.max(0, Number(inv?.availableStock || 0));
                                await updateOwnerInventory(pid, {
                                  ...(curAvail > 0 ? { action: 'expired', quantity: curAvail } : {}),
                                  expiryDate: null,
                                  reason: 'Expired stock removed from inventory',
                                });
                                toast.success(`Removed expired stock for ${product.name}`);
                                loadInventory({ silent: true });
                              }}
                              className="whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] hover:bg-red-100 cursor-pointer"
                            >
                              Remove Expired
                            </button>
                          )}
                        </div>
                      ) : isSodaTank && effective.needsSetup ? (
                        <span className="whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold bg-[#ECFDF5] text-[#047857] border border-[#047857]/25">
                          Ready to Setup
                        </span>
                      ) : !isSodaTank && !hasRecipe ? (
                        <span className="whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold bg-slate-50 text-slate-600 border border-slate-200">
                          No Recipe Set
                        </span>
                      ) : isOut ? (
                        <span className="whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold bg-red-50 text-[#EF4444] border border-red-200">
                          {isSodaTank ? 'Tank Empty' : 'Out of Stock'}
                        </span>
                      ) : isLow ? (
                        <span className="whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          {isSodaTank
                            ? `Low (${formatVolume(effective.availableStock, stepMl)})`
                            : `Low (${solidAvailable} pcs)`}
                        </span>
                      ) : (
                        <span className="whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {isSodaTank
                            ? `${formatVolume(effective.availableStock, stepMl)} Left`
                            : `${solidAvailable} pcs Left`}
                        </span>
                      )}
                    </div>
                  </div>

                  {isSodaTank && effective.needsSetup ? (
                    isPrimaryOwner ? (
                      <form
                        onSubmit={(e) => handleSaveFreshSetup(e, row)}
                        className="relative z-10 rounded-xl bg-[#ECFDF5]/85 border border-[#047857]/30 p-4 space-y-3"
                      >
                        <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F172A]">
                          <Sparkles className="h-4 w-4 text-[#047857]" />
                          <span>Enter Volume &amp; Litres From Start</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                              Serving Size (ml)
                            </label>
                            <input
                              type="number"
                              required
                              min={50}
                              step={50}
                              placeholder="e.g. 250"
                              value={fields.servingMl ?? ''}
                              onChange={(e) => handleFreshField(pid, 'servingMl', e.target.value)}
                              className="w-full h-9 rounded-xl bg-white border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                              Full Tank (Litres)
                            </label>
                            <input
                              type="number"
                              required
                              min={0.25}
                              step={0.25}
                              placeholder="e.g. 16"
                              value={fields.tankLitres ?? ''}
                              onChange={(e) => handleFreshField(pid, 'tankLitres', e.target.value)}
                              className="w-full h-9 rounded-xl bg-white border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                              Add Soda Now (L)
                            </label>
                            <input
                              type="number"
                              required
                              min={0}
                              step={0.25}
                              placeholder="e.g. 16"
                              value={fields.initialLitres ?? ''}
                              onChange={(e) =>
                                handleFreshField(pid, 'initialLitres', e.target.value)
                              }
                              className="w-full h-9 rounded-xl bg-white border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-[#0F172A] mb-1">
                              Low Alert (Litres)
                            </label>
                            <input
                              type="number"
                              required
                              min={0}
                              step={0.25}
                              placeholder="e.g. 2.5"
                              value={fields.lowAlertLitres ?? ''}
                              onChange={(e) =>
                                handleFreshField(pid, 'lowAlertLitres', e.target.value)
                              }
                              className="w-full h-9 rounded-xl bg-white border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-medium text-[#047857]">
                            {Number(fields.servingMl) > 0 && Number(fields.initialLitres) >= 0
                              ? Number.isInteger(
                                litresToServings(fields.initialLitres, fields.servingMl)
                              )
                                ? `${fields.initialLitres || 0} L at ${fields.servingMl} ml = ${litresToServings(fields.initialLitres, fields.servingMl)} servings`
                                : `Make sure Litres divide evenly by ${fields.servingMl} ml`
                              : 'Fill volume (ml) and Litres to start tracking this soda'}
                          </span>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="h-9 px-4 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] hover:brightness-95 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                          >
                            {submitting ? 'Saving...' : 'Save & Start Soda'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="relative z-10 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] p-3.5 text-xs text-[#475569] text-center">
                        All soda readings were dropped. Main Owner needs to enter new volume &amp;
                        Litres.
                      </div>
                    )
                  ) : (
                    <>
                      {/* Limit / Alert Pills + Progress Bar */}
                      {isSodaTank ? (
                        <>
                          <div className="relative z-10 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={!isPrimaryOwner}
                                  onClick={() => openActionModal(row, 'capacity')}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ECFDF5]/80 border border-[#047857]/20 hover:border-[#047857] text-xs font-semibold text-[#0F172A] cursor-pointer disabled:cursor-default"
                                >
                                  <Boxes className="h-3.5 w-3.5 text-[#047857]" />
                                  <span>Limit: {effective.tankLitres} L</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={!isPrimaryOwner}
                                  onClick={() => openActionModal(row, 'threshold')}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200 hover:border-amber-400 text-xs font-semibold text-[#0F172A] cursor-pointer disabled:cursor-default"
                                >
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                  <span>Alert: {formatVolume(effective.lowStockThreshold, stepMl)}</span>
                                </button>
                              </div>
                              <span className="text-xs font-mono font-bold text-[#0F172A]">
                                {formatVolume(effective.availableStock, stepMl)} / {effective.tankLitres} L
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${isOut ? 'bg-[#EF4444]' : isLow ? 'bg-amber-500' : 'bg-[#047857]'
                                  }`}
                                style={{ width: `${tankPct}%` }}
                              />
                            </div>
                          </div>

                          {/* Compact Bottom Action Row (planet Sodas only) */}
                          {isPrimaryOwner && (
                            <div className="relative z-10 mt-auto flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="number"
                                  min={stepMl / 1000}
                                  step={stepMl / 1000}
                                  value={refillLitres[pid] ?? ''}
                                  onChange={(e) =>
                                    setRefillLitres((prev) => ({ ...prev, [pid]: e.target.value }))
                                  }
                                  placeholder="Litres"
                                  className="w-24 h-9 rounded-xl bg-white/95 border border-[#E2E8F0] px-3 text-xs font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
                                />
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleStockIn(row)}
                                  className="h-9 px-3 rounded-xl bg-[#ECFDF5] border border-[#047857]/20 hover:bg-[#047857] text-xs font-bold text-[#047857] hover:text-white transition-colors cursor-pointer disabled:opacity-45"
                                >
                                  + Fill
                                </button>
                                <button
                                  type="button"
                                  disabled={submitting || effective.availableStock === 0}
                                  onClick={() => handleQuickRemove(row, true)}
                                  className="h-9 px-3 rounded-xl bg-red-50/80 border border-red-200 hover:bg-red-100 text-xs font-bold text-[#EF4444] transition-colors cursor-pointer disabled:opacity-45"
                                >
                                  — Remove Litres
                                </button>
                              </div>

                              <button
                                type="button"
                                disabled={submitting || servingsNeededForFullTank === 0}
                                onClick={() =>
                                  submitJuiceRefill(
                                    pid,
                                    product.name,
                                    servingsNeededForFullTank,
                                    stepMl,
                                    effective.availableStock === 0 ? 'INITIAL_STOCK' : 'STOCK_IN'
                                  )
                                }
                                className="ml-auto h-9 px-4 rounded-xl bg-[#047857] hover:brightness-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                <PackagePlus className="h-3.5 w-3.5" />
                                <span>Fill Tank</span>
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="relative z-10 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={!isPrimaryOwner}
                              onClick={() => openActionModal(row, 'threshold')}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50/80 border border-amber-200 hover:border-amber-400 text-xs font-semibold text-[#0F172A] cursor-pointer disabled:cursor-default"
                            >
                              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                              <span>Alert: {effective.lowStockThreshold} pcs</span>
                            </button>
                            <div className="flex flex-wrap items-center gap-2">
                              {hasRecipe && (
                                <span
                                  className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-mono font-bold border ${
                                    solidAvailable < 5
                                      ? 'bg-red-50 text-[#EF4444] border-red-200'
                                      : 'bg-[#ECFDF5] text-[#047857] border-[#047857]/35'
                                  }`}
                                >
                                  Available: {solidAvailable} pcs
                                </span>
                              )}
                              <span className="text-xs font-mono font-bold text-[#0F172A]">
                                Sold: {effective.piecesSold} pcs
                              </span>
                            </div>
                          </div>

                          {hasRecipe ? (
                            <div className="rounded-xl bg-[#F1F5F9] border border-[#047857]/25 px-3 py-2 text-[11px] text-[#0F172A] flex flex-wrap gap-x-3 gap-y-1">
                              {recipeInfo.recipe.ingredients.map((line) => (
                                <span key={line.ingredientId} className="font-medium">
                                  {line.ingredientName}:{' '}
                                  <strong className="font-mono text-[#047857]">
                                    {line.quantityPerUnit} {line.unit}
                                  </strong>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <div className="rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3 py-2 text-[11px] text-[#475569]">
                              Stock is calculated automatically from recipe ingredients. Set a recipe in <strong>SE POS → Set Recipes</strong>.
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
        </div>
      </CategoryDietBrowser>

      {/* Stock Action Modal (Litres for planet Sodas, Units/pcs for all other products) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleActionSubmit}
            className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl p-6 space-y-4"
          >
            <h2 className="text-base font-extrabold text-[#0F172A]">
              {actionModal.mode === 'damaged' &&
                `${actionModal.isSodaTank ? 'Mark Wasted / Spilled' : 'Mark Damaged Stock'} — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'expired' &&
                `${actionModal.isSodaTank ? 'Mark Spoiled Soda' : 'Mark Expired Stock'} — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'adjust' &&
                `${actionModal.isSodaTank ? 'Fix Tank Level' : 'Fix Unit Stock'} — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'threshold' &&
                `${actionModal.isSodaTank ? 'Low Soda Warning' : 'Low Stock Alert'} — ${actionModal.item.productId.name}`}
              {actionModal.mode === 'capacity' &&
                `Tank Capacity Limit — ${actionModal.item.productId.name}`}
            </h2>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                {!actionModal.isSodaTank
                  ? actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                    ? `How many units (pcs) to remove? (In Stock: ${actionModal.effective.availableStock} pcs)`
                    : actionModal.mode === 'adjust'
                      ? 'Exact Units Currently in Stock (pcs)'
                      : 'Warn me when stock reaches (pcs)'
                  : actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                    ? `How many Litres to remove? (In Tank: ${formatVolume(
                      actionModal.effective.availableStock,
                      actionModal.effective.servingMl
                    )})`
                    : actionModal.mode === 'adjust'
                      ? `Exact Litres Currently in Tank (Max ${actionModal.effective.tankLitres} L)`
                      : actionModal.mode === 'capacity'
                        ? `Full Tank Capacity in Litres (In Tank: ${formatVolume(
                          actionModal.effective.availableStock,
                          actionModal.effective.servingMl
                        )})`
                        : 'Warn me when soda left reaches (Litres)'}
              </label>
              <input
                type="number"
                required
                min={
                  !actionModal.isSodaTank
                    ? actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                      ? 1
                      : 0
                    : actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                      ? actionModal.effective.servingMl / 1000
                      : actionModal.mode === 'capacity'
                        ? Math.max(
                          actionModal.effective.servingMl / 1000,
                          servingsToLitres(
                            actionModal.effective.availableStock,
                            actionModal.effective.servingMl
                          )
                        )
                        : 0
                }
                max={
                  !actionModal.isSodaTank
                    ? actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                      ? actionModal.effective.availableStock
                      : undefined
                    : actionModal.mode === 'damaged' || actionModal.mode === 'expired'
                      ? servingsToLitres(
                        actionModal.effective.availableStock,
                        actionModal.effective.servingMl
                      )
                      : actionModal.mode === 'adjust'
                        ? actionModal.effective.tankLitres
                        : undefined
                }
                step={actionModal.isSodaTank ? actionModal.effective.servingMl / 1000 : 1}
                value={modalLitres}
                onChange={(e) => setModalLitres(e.target.value)}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3.5 py-2 text-sm font-mono text-[#0F172A] focus:outline-none focus:border-[#047857]"
              />
              {actionModal.isSodaTank &&
                Number.isInteger(previewModalServings) &&
                previewModalServings >= 0 && (
                  <p className="mt-1 text-[11px] font-semibold text-[#047857]">
                    = {formatVolume(previewModalServings, actionModal.effective.servingMl)} (
                    {previewModalServings} × {actionModal.effective.servingMl} ml servings)
                  </p>
                )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Short Note (optional)
              </label>
              <input
                type="text"
                maxLength={250}
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
                placeholder="Write a short note (optional)..."
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#047857]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Confirm Update'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Drop / Reset Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-50 border border-red-200 text-[#EF4444] flex items-center justify-center shrink-0">
                {confirmDialog.kind === 'drop' ? (
                  <Trash2 className="h-5 w-5" />
                ) : (
                  <RotateCcw className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  {confirmDialog.kind === 'drop'
                    ? confirmDialog.mode === 'all'
                      ? 'Drop All Soda Readings & Litres?'
                      : `Drop ${confirmDialog.row.product.name} Readings & Litres?`
                    : confirmDialog.mode === 'all'
                      ? 'Restart All Soda Tanks from 0 L?'
                      : `Restart ${confirmDialog.row.product.name} from 0 L?`}
                </h2>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                  {confirmDialog.kind === 'drop'
                    ? confirmDialog.mode === 'all'
                      ? 'This clears all stock readings, litres, serving sizes, and tank levels for every drink so only your drinks remain, ready to enter fresh volume and litres from the start.'
                      : `This clears all stock readings, litres, serving size, and tank level for ${confirmDialog.row.product.name} while keeping the drink itself, so you can enter volume and litres from the start.`
                    : confirmDialog.mode === 'all'
                      ? 'This sets every drink tank back to 0 L so you can start adding fresh soda from 0 Litres.'
                      : `This clears the ${formatVolume(
                        confirmDialog.row.effective.availableStock,
                        confirmDialog.row.effective.servingMl
                      )} left in ${confirmDialog.row.product.name} back to 0 L so you can add fresh soda from 0 L.`}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDialog}
                className="px-4 py-2 rounded-xl bg-[#EF4444] hover:brightness-95 text-white text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {confirmDialog.kind === 'drop' ? (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{submitting ? 'Dropping...' : 'Yes, Drop All Details'}</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{submitting ? 'Resetting...' : 'Yes, Reset to 0 L'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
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
