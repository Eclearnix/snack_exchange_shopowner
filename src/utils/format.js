const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export const formatINR = (amount) => {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return '₹0';
  }
  return inrFormatter.format(numeric);
};

export const formatShortTime = (isoDate) => {
  if (!isoDate) return '—';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
};

export const formatDateTime = (isoDate) => {
  if (!isoDate) return '—';
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatDemandLabel = (demandState) => {
  switch (String(demandState || '').toUpperCase()) {
    case 'HIGH':
      return 'Selling Fast';
    case 'LOW':
      return 'Slow Sales';
    case 'NORMAL':
    default:
      return 'Normal Sales';
  }
};

export const formatPriceChangeLabel = (changeType) => {
  switch (String(changeType || '').toUpperCase()) {
    case 'INITIAL':
      return 'Starting Price';
    case 'AUTO_INCREASE':
      return 'Auto Raised (Busy)';
    case 'AUTO_DECREASE':
      return 'Auto Lowered (Slow)';
    case 'CONTINUOUS_SURGE':
    case 'SURGE':
      return 'Busy-Time Auto Rise';
    case 'MANUAL_INCREASE':
      return 'Raised by Owner';
    case 'MANUAL_DECREASE':
      return 'Lowered by Owner';
    case 'PRICE_BREAK':
    case 'AUTO_PRICE_BREAK':
    case 'MANUAL_PRICE_BREAK':
      return 'Quick Price Change';
    default:
      return 'Price Changed';
  }
};

export const formatOrderStatusLabel = (status) => {
  switch (status) {
    case 'confirmed':
      return 'New Order';
    case 'ready_for_collection':
      return 'Ready at Counter';
    case 'completed':
      return 'Picked Up & Paid';
    case 'cancelled':
      return 'Cancelled';
    default:
      return String(status || '').replace(/_/g, ' ');
  }
};

export const SERVING_SIZE_ML = 250;
export const DEFAULT_TANK_LITRES = 16;
export const DEFAULT_TANK_SERVINGS = 64; // 16 L / 250 ml = 64 servings
export const SERVINGS_PER_LITRE = 4; // 1000 ml / 250 ml = 4 servings

const JUICE_SPEC_STORAGE_KEY = 'snack_exchange_juice_specs_v1';
const DROP_STATE_STORAGE_KEY = 'snack_exchange_drop_state_v1';

const readJsonStorage = (key) => {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const writeJsonStorage = (key, data) => {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
};

export const getJuiceSpec = (productId) => {
  const pid = productId ? String(productId) : '';
  const all = readJsonStorage(JUICE_SPEC_STORAGE_KEY);
  const entry = pid && all[pid] ? all[pid] : null;
  if (entry && entry.servingMl > 0 && entry.tankLitres > 0) {
    return {
      servingMl: Number(entry.servingMl),
      tankLitres: Number(entry.tankLitres),
      isConfigured: entry.isConfigured !== false,
    };
  }
  return {
    servingMl: SERVING_SIZE_ML,
    tankLitres: DEFAULT_TANK_LITRES,
    isConfigured: entry ? entry.isConfigured !== false : true,
  };
};

export const saveJuiceSpec = (productId, { servingMl, tankLitres }) => {
  if (!productId) return;
  const all = readJsonStorage(JUICE_SPEC_STORAGE_KEY);
  all[String(productId)] = {
    servingMl: Number(servingMl),
    tankLitres: Number(tankLitres),
    isConfigured: true,
    updatedAt: new Date().toISOString(),
  };
  writeJsonStorage(JUICE_SPEC_STORAGE_KEY, all);
};

export const getDropEntry = (productId) => {
  if (!productId) return null;
  const all = readJsonStorage(DROP_STATE_STORAGE_KEY);
  return all[String(productId)] || null;
};

export const markProductDropped = (productId, inventorySnapshot = {}) => {
  if (!productId) return;
  const pid = String(productId);
  const dropMap = readJsonStorage(DROP_STATE_STORAGE_KEY);
  dropMap[pid] = {
    droppedAt: new Date().toISOString(),
    needsSetup: true,
    baselineSold: Number(inventorySnapshot.soldStock || 0),
    baselineDamaged: Number(inventorySnapshot.damagedStock || 0),
    baselineExpired: Number(inventorySnapshot.expiredStock || 0),
  };
  writeJsonStorage(DROP_STATE_STORAGE_KEY, dropMap);

  const specMap = readJsonStorage(JUICE_SPEC_STORAGE_KEY);
  specMap[pid] = {
    servingMl: 0,
    tankLitres: 0,
    isConfigured: false,
    updatedAt: new Date().toISOString(),
  };
  writeJsonStorage(JUICE_SPEC_STORAGE_KEY, specMap);
};

export const markDropSetupComplete = (productId, { servingMl, tankLitres }) => {
  if (!productId) return;
  const pid = String(productId);
  saveJuiceSpec(pid, { servingMl, tankLitres });

  const dropMap = readJsonStorage(DROP_STATE_STORAGE_KEY);
  if (dropMap[pid]) {
    dropMap[pid] = {
      ...dropMap[pid],
      needsSetup: false,
    };
    writeJsonStorage(DROP_STATE_STORAGE_KEY, dropMap);
  }
};

export const clearAllDropBaselines = () => {
  writeJsonStorage(DROP_STATE_STORAGE_KEY, {});
  writeJsonStorage(JUICE_SPEC_STORAGE_KEY, {});
};

/**
 * When stock is added outside this browser (e.g. Counter Portal refills a dropped drink),
 * clear local pending-setup state so tank progress bars and refill controls render immediately
 * and stay active even if the tank is later emptied back to 0 L.
 */
export const reconcileDroppedItemsWithStock = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) return;
  for (const raw of items) {
    const pid = raw?.productId?._id || raw?.productId;
    if (!pid) continue;
    const available = Number(raw?.availableStock ?? 0);
    const drop = getDropEntry(pid);
    const spec = getJuiceSpec(pid);
    const backendMl = Number(raw?.servingSizeMl) >= 50 ? Number(raw.servingSizeMl) : 0;
    const backendTank = Number(raw?.tankCapacityLitres) >= 0.25 ? Number(raw.tankCapacityLitres) : 0;

    if (available > 0 && (drop?.needsSetup || !spec.isConfigured)) {
      markDropSetupComplete(pid, {
        servingMl: backendMl || spec.servingMl || SERVING_SIZE_ML,
        tankLitres: backendTank || spec.tankLitres || DEFAULT_TANK_LITRES,
      });
    } else if (
      (!drop?.needsSetup || spec.isConfigured) &&
      ((backendMl && backendMl !== spec.servingMl) || (backendTank && backendTank !== spec.tankLitres))
    ) {
      saveJuiceSpec(pid, {
        servingMl: backendMl || spec.servingMl || SERVING_SIZE_ML,
        tankLitres: backendTank || spec.tankLitres || DEFAULT_TANK_LITRES,
      });
    }
  }
};

export const applyDropBaseline = (productId, raw = {}) => {
  const drop = getDropEntry(productId);
  const spec = getJuiceSpec(productId);
  const sold = Math.max(0, Number(raw.soldStock ?? 0) - Number(drop?.baselineSold ?? 0));
  const damaged = Math.max(0, Number(raw.damagedStock ?? 0) - Number(drop?.baselineDamaged ?? 0));
  const expired = Math.max(0, Number(raw.expiredStock ?? 0) - Number(drop?.baselineExpired ?? 0));
  const reserved = Number(raw.reservedStock ?? 0);
  const available = Number(raw.availableStock ?? 0);
  const needsSetup = Boolean(drop?.needsSetup) && !spec.isConfigured && available <= 0;
  const backendMl = Number(raw.servingSizeMl) >= 50 ? Number(raw.servingSizeMl) : 0;
  const backendTank = Number(raw.tankCapacityLitres) >= 0.25 ? Number(raw.tankCapacityLitres) : 0;

  return {
    availableStock: available,
    reservedStock: reserved,
    soldStock: sold,
    damagedStock: damaged,
    expiredStock: expired,
    piecesSold: sold + reserved,
    lowStockThreshold: Number(raw.lowStockThreshold ?? 0),
    needsSetup,
    droppedAt: drop?.droppedAt || null,
    servingMl: (!needsSetup && backendMl) || spec.servingMl || SERVING_SIZE_ML,
    tankLitres: (!needsSetup && backendTank) || spec.tankLitres || DEFAULT_TANK_LITRES,
  };
};

export const servingsToLitres = (servings, servingMl = SERVING_SIZE_ML) => {
  const count = Number(servings);
  const stepMl = Number(servingMl) || SERVING_SIZE_ML;
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Number(((count * stepMl) / 1000).toFixed(3));
};

export const litresToServings = (litres, servingMl = SERVING_SIZE_ML) => {
  const num = Number(litres);
  const stepMl = Number(servingMl) || SERVING_SIZE_ML;
  if (!Number.isFinite(num) || stepMl <= 0) return NaN;
  const raw = (num * 1000) / stepMl;
  const rounded = Math.round(raw);
  if (Math.abs(raw - rounded) > 1e-4) return NaN;
  return rounded;
};

export const formatVolume = (servings, servingMl = SERVING_SIZE_ML) => {
  const count = Number(servings);
  const stepMl = Number(servingMl) || SERVING_SIZE_ML;
  if (!Number.isFinite(count) || count === 0) return '0 L';
  const absMl = Math.round(Math.abs(count) * stepMl);
  const sign = count < 0 ? '-' : '';
  if (absMl < 1000) {
    return `${sign}${absMl} ml`;
  }
  const litres = Number((absMl / 1000).toFixed(3));
  return `${sign}${litres} L`;
};

export const formatVolumeChange = (servings, servingMl = SERVING_SIZE_ML) => {
  const count = Number(servings);
  if (!Number.isFinite(count) || count === 0) return '0 L';
  return count > 0 ? `+${formatVolume(count, servingMl)}` : formatVolume(count, servingMl);
};

export const formatStockEventLabel = (type) => {
  switch (String(type || '').toUpperCase()) {
    case 'INITIAL_STOCK':
      return 'Starting Tank Soda';
    case 'STOCK_IN':
      return 'Soda Refilled';
    case 'ADJUSTMENT':
      return 'Tank Level Fixed';
    case 'DAMAGED':
      return 'Wasted / Spilled';
    case 'EXPIRED':
      return 'Spoiled Soda';
    case 'RESERVED':
      return 'Held for Order';
    case 'RELEASED':
      return 'Returned to Tank';
    case 'FULFILLED':
      return 'Served to Customer';
    default:
      return 'Soda Updated';
  }
};

export const formatPlainReason = (text) => {
  if (!text) return '';
  return String(text)
    .replace(/(\d+)\s*bottles?/gi, (_, num) => formatVolume(Number(num)))
    .replace(/bottles?/gi, '250 ml servings')
    .replace(/price[-_\s]*breaks?/gi, 'quick price change')
    .replace(/market\s*reset/gi, 'quick price change')
    .replace(/cooldowns?/gi, 'wait time')
    .replace(/surge/gi, 'busy-time rise')
    .replace(/threshold/gi, 'limit')
    .replace(/low\s+demand/gi, 'slow sales')
    .replace(/high\s+demand/gi, 'fast sales')
    .replace(/evaluated?/gi, 'checked');
};

const ANALYTICS_STOPPED_STORAGE_KEY = 'snack_exchange_analytics_stopped_v1';
const PAUSED_PRICING_RULES_STORAGE_KEY = 'snack_exchange_paused_pricing_rules_v1';

export const getLiveAnalyticsStopped = () => {
  try {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(ANALYTICS_STOPPED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const saveLiveAnalyticsStopped = (stopped) => {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ANALYTICS_STOPPED_STORAGE_KEY, stopped ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
};

export const getPausedPricingRules = () => readJsonStorage(PAUSED_PRICING_RULES_STORAGE_KEY);

export const savePausedPricingRules = (rulesMap) =>
  writeJsonStorage(PAUSED_PRICING_RULES_STORAGE_KEY, rulesMap || {});

export const clearPausedPricingRules = () => writeJsonStorage(PAUSED_PRICING_RULES_STORAGE_KEY, {});
