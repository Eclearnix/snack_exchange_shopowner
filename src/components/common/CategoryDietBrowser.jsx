import { useMemo } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import ProductImage from './ProductImage';
import { isNonVegProduct } from '../../utils/diet';
import { isPlanetSodaCategory } from '../../utils/wholeRupees';

export default function CategoryDietBrowser({
  items = [],
  getProduct = (item) => item,
  viewStep,
  setViewStep,
  selectedCategory,
  setSelectedCategory,
  dietFilter,
  setDietFilter,
  loading = false,
  subtitle = 'Select a category to browse Veg & Non-Veg products.',
  children,
}) {
  const categoryList = useMemo(() => {
    const counts = new Map();
    const images = new Map();
    for (const item of items) {
      const p = getProduct(item);
      if (!p) continue;
      if (p.category) {
        counts.set(p.category, (counts.get(p.category) || 0) + 1);
        if (!images.has(p.category) && p.image) images.set(p.category, p.image);
      }
      if (p.parentCategory) {
        counts.set(p.parentCategory, (counts.get(p.parentCategory) || 0) + 1);
        if (!images.has(p.parentCategory) && p.image) images.set(p.parentCategory, p.image);
      }
    }
    const unique = Array.from(counts.keys());
    unique.sort((a, b) => {
      const aSoda = isPlanetSodaCategory(a);
      const bSoda = isPlanetSodaCategory(b);
      if (aSoda && !bSoda) return -1;
      if (!aSoda && bSoda) return 1;
      return a.localeCompare(b);
    });
    return unique.map((name) => ({
      name,
      count: counts.get(name) || 0,
      sampleImage: images.get(name) || '',
    }));
  }, [items, getProduct]);

  const categoryItems = useMemo(() => {
    if (!selectedCategory || selectedCategory === 'All') return items;
    return items.filter((item) => {
      const p = getProduct(item);
      if (!p) return false;
      const direct = String(p.category || '').toLowerCase() === selectedCategory.toLowerCase();
      const mrp =
        selectedCategory.toLowerCase() === 'mrp items' &&
        String(p.parentCategory || '').toLowerCase() === 'mrp items';
      return direct || mrp;
    });
  }, [items, getProduct, selectedCategory]);

  const vegCount = useMemo(
    () => categoryItems.filter((item) => !isNonVegProduct(getProduct(item))).length,
    [categoryItems, getProduct]
  );
  const nonVegCount = useMemo(
    () => categoryItems.filter((item) => isNonVegProduct(getProduct(item))).length,
    [categoryItems, getProduct]
  );

  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <div key={i} className="h-24 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
        ))}
      </div>
    );
  }

  if (viewStep === 'categories') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
          <h2 className="text-base font-extrabold text-[#0F172A]">Select Category</h2>
          <p className="text-xs text-[#475569] mt-0.5">{subtitle}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {categoryList.map(({ name, count, sampleImage }) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                const catOnly = items.filter((item) => {
                  const p = getProduct(item);
                  if (!p) return false;
                  return (
                    String(p.category || '').toLowerCase() === name.toLowerCase() ||
                    (name.toLowerCase() === 'mrp items' &&
                      String(p.parentCategory || '').toLowerCase() === 'mrp items')
                  );
                });
                const hasVeg = catOnly.some((item) => !isNonVegProduct(getProduct(item)));
                const hasNonVeg = catOnly.some((item) => isNonVegProduct(getProduct(item)));
                setSelectedCategory(name);
                if (hasVeg && hasNonVeg) {
                  setDietFilter('all');
                  setViewStep('diet');
                } else {
                  setDietFilter(hasNonVeg ? 'non_veg' : 'veg');
                  setViewStep('products');
                }
              }}
              className="rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] active:scale-[0.98] p-4 text-left shadow-sm transition-all flex flex-col justify-between gap-2.5 min-h-[116px] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="h-12 w-12 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E2E8F0] shrink-0">
                  <ProductImage src={sampleImage} alt={name} className="h-full w-full" />
                </div>
                <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 mt-0.5" />
              </div>
              <div>
                <span className="block text-sm font-extrabold text-[#0F172A] leading-snug">{name}</span>
                <span className="inline-flex items-center mt-1.5 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F172A] text-[11px] font-bold">
                  {count} {count === 1 ? 'item' : 'items'}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (viewStep === 'diet') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setViewStep('categories')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-bold text-[#0F172A] hover:border-[#047857] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Categories</span>
          </button>
          <span className="text-sm font-extrabold text-[#0F172A] truncate">{selectedCategory}</span>
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm">
          <h2 className="text-base font-extrabold text-[#0F172A]">Select Type</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Choose Veg or Non-Veg in {selectedCategory}.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
          <button
            type="button"
            onClick={() => {
              setDietFilter('veg');
              setViewStep('products');
            }}
            className="rounded-2xl bg-white border-2 border-[#16A34A]/30 hover:border-[#16A34A] active:scale-[0.98] p-6 text-left shadow-sm flex flex-col justify-between min-h-[130px] cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="h-6 w-6 rounded-md border-2 border-[#16A34A] flex items-center justify-center bg-white">
                <span className="h-3 w-3 rounded-full bg-[#16A34A]" />
              </span>
              <ChevronRight className="h-4 w-4 text-[#16A34A]" />
            </div>
            <div>
              <p className="text-base font-extrabold text-[#0F172A]">Veg</p>
              <p className="text-xs font-bold text-[#16A34A] mt-0.5">
                {vegCount} {vegCount === 1 ? 'item' : 'items'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setDietFilter('non_veg');
              setViewStep('products');
            }}
            className="rounded-2xl bg-white border-2 border-red-500/30 hover:border-red-600 active:scale-[0.98] p-6 text-left shadow-sm flex flex-col justify-between min-h-[130px] cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <span className="h-6 w-6 rounded-md border-2 border-red-600 flex items-center justify-center bg-white">
                <span className="h-3 w-3 rounded-full bg-red-600" />
              </span>
              <ChevronRight className="h-4 w-4 text-red-600" />
            </div>
            <div>
              <p className="text-base font-extrabold text-[#0F172A]">Non-Veg</p>
              <p className="text-xs font-bold text-red-600 mt-0.5">
                {nonVegCount} {nonVegCount === 1 ? 'item' : 'items'}
              </p>
            </div>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewStep('categories')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] text-xs font-bold text-[#0F172A] hover:border-[#047857] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Categories</span>
          </button>
          <span className="text-sm font-extrabold text-[#0F172A]">{selectedCategory}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDietFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              dietFilter === 'all'
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
            }`}
          >
            All ({categoryItems.length})
          </button>
          {vegCount > 0 && (
            <button
              type="button"
              onClick={() => setDietFilter('veg')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                dietFilter === 'veg'
                  ? 'bg-[#047857] text-white border-[#047857]'
                  : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
              </span>
              <span>Veg ({vegCount})</span>
            </button>
          )}
          {nonVegCount > 0 && (
            <button
              type="button"
              onClick={() => setDietFilter('non_veg')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                dietFilter === 'non_veg'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-[#FAFAFC] text-[#0F172A] border-[#E2E8F0]'
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-sm border border-current flex items-center justify-center bg-white">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
              </span>
              <span>Non-Veg ({nonVegCount})</span>
            </button>
          )}
        </div>
      </div>

      {children}
    </div>
  );
}
