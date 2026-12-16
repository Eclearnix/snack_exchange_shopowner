const NON_VEG_REGEX =
  /\b(non[\s\-–—/]*veg|chicken|egg|eggs|mutton|fish|prawn|prawns|shrimp|crab|lobster|squid|calamari|meat|beef|pork|bacon|ham|salami|sausage|pepperoni|keema|omelette|omlet|wings|drumstick|lollipop|lollypop|tuna|salmon|anchovy|turkey|duck|lamb)\b/i;

export const isNonVegProduct = (product) => {
  if (product?.isVeg === false) return true;
  const diet = String(product?.dietType || '').trim().toLowerCase();
  if (diet.includes('non')) return true;
  const text = `${product?.name || ''} ${product?.description || ''}`.toLowerCase();
  if (NON_VEG_REGEX.test(text)) return true;
  if (product?.isVeg === true || diet === 'veg') return false;
  return false;
};
