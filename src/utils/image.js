import { resolveBackendOrigin } from './backendUrl';

const PRODUCT_IMAGE_RULES = [
  { pattern: /goli\s*soda/i, image: '/images/products/goli-soda.jpg' },
  { pattern: /kulfi/i, image: '/images/products/kulfi.jpg' },
  { pattern: /water\s*bottle|campa/i, image: '/images/products/water-bottle.jpg' },
  { pattern: /mojito|mocktail/i, image: '/images/products/mojito.jpg' },
  { pattern: /pizza/i, image: '/images/products/pizza.jpg' },
  { pattern: /chicken.*burger/i, image: '/images/products/chicken-burger.jpg' },
  { pattern: /egg.*burger/i, image: '/images/products/egg-burger.jpg' },
  { pattern: /burger/i, image: '/images/products/burger.jpg' },
  { pattern: /sandwich/i, image: '/images/products/sandwich.jpg' },
  { pattern: /fries/i, image: '/images/products/fries.jpg' },
  { pattern: /pasta/i, image: '/images/products/pasta.jpg' },
  { pattern: /popcorn/i, image: '/images/products/popcorn.jpg' },
  {
    pattern: /nugget|crunchies|mozzarella|spring\s*roll|smiley|garlic\s*finger|fried\s*chicken|cookies/i,
    image: '/images/products/crunchies.jpg',
  },
  { pattern: /soda/i, image: '/images/products/planet-soda.jpg' },
];

export const getDefaultProductImage = (name = '', category = '') => {
  const haystack = `${name} ${category}`.trim();
  const matched = PRODUCT_IMAGE_RULES.find((rule) => rule.pattern.test(haystack));
  return matched ? matched.image : '/images/products/planet-soda.jpg';
};

export const resolveProductImageUrl = (src) => {
  if (!src) return '';
  const trimmed = String(src).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/')) {
    return `${resolveBackendOrigin()}${trimmed}`;
  }
  return trimmed;
};
