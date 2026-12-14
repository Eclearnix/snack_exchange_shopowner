export const FIXED_MIN_PRICE = 25;
export const FIXED_MAX_PRICE = 35;

export const SE_POS_CATEGORIES = [
  'planet Sodas',
  'Mojitos',
  'Popcorn',
  'Burgers',
  'Pizza',
  'Campa Bottles',
  'French Fries',
  'Crunchies & Fries Corner',
  'Gourmet & Bespoke Foods',
  'MRP Items',
  'Package items',
  'Cookies',
];

export const isPlanetSodaCategory = (category = '') => {
  const norm = String(category || '').trim().toLowerCase();
  return norm === 'planet sodas' || norm === 'planet soda';
};

const isWholeNumber = (val) => {
  const num = Number(val);
  return Number.isFinite(num) && Number.isInteger(num);
};

const toWholePositive = (val, fallback = 1) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.round(num));
};

export const clampWholeMarketPrice = (val, fallback = FIXED_MIN_PRICE) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(FIXED_MAX_PRICE, Math.max(FIXED_MIN_PRICE, Math.round(num)));
};

const isOutOfBoundsOrDecimal = (val) => {
  if (!isWholeNumber(val)) return true;
  const num = Number(val);
  return num < FIXED_MIN_PRICE || num > FIXED_MAX_PRICE;
};

export const buildWholeRupeeConfigPatch = (product = {}, config = {}) => {
  const minRaw = config.minPrice ?? product.minPrice ?? FIXED_MIN_PRICE;
  const maxRaw = config.maxPrice ?? product.maxPrice ?? FIXED_MAX_PRICE;
  const initRaw = config.initialPrice ?? product.currentPrice ?? FIXED_MIN_PRICE;
  const breakRaw = config.priceBreakTarget ?? FIXED_MIN_PRICE;
  const incRaw = config.increaseAmount ?? 2;
  const decRaw = config.decreaseAmount ?? 1;
  const contRaw = config.continuousPurchaseAmount;

  const needsSync =
    Number(minRaw) !== FIXED_MIN_PRICE ||
    Number(maxRaw) !== FIXED_MAX_PRICE ||
    Number(product.minPrice ?? minRaw) !== FIXED_MIN_PRICE ||
    Number(product.maxPrice ?? maxRaw) !== FIXED_MAX_PRICE ||
    isOutOfBoundsOrDecimal(initRaw) ||
    isOutOfBoundsOrDecimal(breakRaw) ||
    !isWholeNumber(incRaw) ||
    Number(incRaw) < 1 ||
    !isWholeNumber(decRaw) ||
    Number(decRaw) < 1 ||
    Boolean(config.continuousPurchaseEnabled) ||
    (contRaw !== null && contRaw !== undefined && (!isWholeNumber(contRaw) || Number(contRaw) < 1));

  if (!needsSync) {
    return null;
  }

  const initialPrice = clampWholeMarketPrice(initRaw, FIXED_MIN_PRICE);
  const priceBreakTarget = clampWholeMarketPrice(breakRaw, FIXED_MIN_PRICE);
  const increaseAmount = toWholePositive(incRaw, 2);
  const decreaseAmount = toWholePositive(decRaw, 1);

  return {
    minPrice: FIXED_MIN_PRICE,
    maxPrice: FIXED_MAX_PRICE,
    initialPrice,
    priceBreakTarget,
    increaseAmount,
    decreaseAmount,
    continuousPurchaseEnabled: false,
    ...(contRaw !== null && contRaw !== undefined
      ? { continuousPurchaseAmount: toWholePositive(contRaw, increaseAmount) }
      : {}),
  };
};

/**
 * Automatically scrubs any legacy decimal prices/steps and enforces fixed ₹25–₹35
 * price limits across backend PriceConfig & Product so every change stays strictly
 * whole Rupees between ₹25 and ₹35 across both portals.
 */
export const healDecimalPricesAndConfigs = async (
  entries = [],
  { updateOwnerPricingConfig, triggerPriceBreak }
) => {
  if (!Array.isArray(entries) || !entries.length) return false;

  let healedAny = false;

  await Promise.all(
    entries.map(async (entry) => {
      const product = entry?.product;
      const cfg = entry?.config || {};
      const pid = product?._id;
      if (!pid) return;
      if (product?.pricingMode === 'fixed_pos' || !isPlanetSodaCategory(product?.category)) {
        return;
      }

      const patch = buildWholeRupeeConfigPatch(product, cfg);

      if (patch && updateOwnerPricingConfig) {
        try {
          await updateOwnerPricingConfig(pid, patch);
          healedAny = true;
        } catch {
          // Ignore transient sync error; next load/save will retry
        }
      }

      const curPrice = Number(product.currentPrice);
      const needsPriceSnap =
        Number.isFinite(curPrice) &&
        (!Number.isInteger(curPrice) ||
          curPrice < FIXED_MIN_PRICE ||
          curPrice > FIXED_MAX_PRICE);

      if (needsPriceSnap && cfg.manualPriceBreak !== false && triggerPriceBreak) {
        const snapped = clampWholeMarketPrice(curPrice, FIXED_MIN_PRICE);
        if (snapped !== curPrice) {
          try {
            await triggerPriceBreak(pid, {
              targetPrice: snapped,
              reason: `Adjusted to whole Rupee within ₹${FIXED_MIN_PRICE}–₹${FIXED_MAX_PRICE} (₹${snapped})`,
            });
            healedAny = true;
          } catch {
            // Ignore transient sync error
          }
        }
      }
    })
  );

  return healedAny;
};
