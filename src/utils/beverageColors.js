const BEVERAGE_COLOR_MAP = {
  mango: '#F59E0B',
  orange: '#F97316',
  grapes: '#9333EA',
  pineapple: '#22C55E',
};

const FALLBACK_COLORS = ['#6D3FE0', '#06B6D4', '#EC4899', '#3B82F6', '#84CC16', '#EAB308'];

export const getBeverageColor = (name = '', index = 0) => {
  const key = String(name).trim().toLowerCase();
  if (BEVERAGE_COLOR_MAP[key]) {
    return BEVERAGE_COLOR_MAP[key];
  }
  return FALLBACK_COLORS[index % FALLBACK_COLORS.length];
};
