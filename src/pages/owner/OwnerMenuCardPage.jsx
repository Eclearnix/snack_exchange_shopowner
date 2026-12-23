import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, Search } from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import { useSocket } from '../../hooks/useSocket';
import { getOwnerProducts } from '../../services/product.service';
import { isNonVegProduct } from '../../utils/diet';
import { formatINR } from '../../utils/format';
import { getDefaultProductImage, resolveProductImageUrl } from '../../utils/image';

const isSodaAddonOrReorderVariant = (product) => {
  const isSoda =
    product?.inventoryMode === 'soda_tank' ||
    String(product?.category || '').trim().toLowerCase() === 'planet sodas';
  if (!isSoda) return false;
  return /[-\s]*(add[-\s]*on|re[-\s]*order|reorder)\s*$/i.test(String(product?.name || ''));
};

const stripVariantSuffix = (name = '') =>
  String(name)
    .replace(/[-\s]*(regular|add[-\s]*on|re[-\s]*order|reorder)\s*$/i, '')
    .trim()
    .toLowerCase();

export default function OwnerMenuCardPage() {
  const { socket } = useSocket();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [dietFilter, setDietFilter] = useState('all');

  const loadProducts = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const res = await getOwnerProducts({ includeInactive: 'false' });
      const list = Array.isArray(res?.data?.products)
        ? res.data.products
        : Array.isArray(res?.data)
          ? res.data
          : [];
      setProducts(list.filter((p) => p && p.isActive !== false));
    } catch {
      // Keep current list on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (!socket) return undefined;
    const onPriceOrProduct = () => loadProducts({ silent: true });
    socket.on('pricing:update', onPriceOrProduct);
    socket.on('product:created', onPriceOrProduct);
    socket.on('product:updated', onPriceOrProduct);
    socket.on('product:deleted', onPriceOrProduct);
    return () => {
      socket.off('pricing:update', onPriceOrProduct);
      socket.off('product:created', onPriceOrProduct);
      socket.off('product:updated', onPriceOrProduct);
      socket.off('product:deleted', onPriceOrProduct);
    };
  }, [socket, loadProducts]);

  const sodaVariantMap = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      if (!isSodaAddonOrReorderVariant(p)) return;
      const base = stripVariantSuffix(p.name);
      const entry = map.get(base) || {};
      if (/add[-\s]*on/i.test(p.name)) {
        entry.addonPrice = Number(p.currentPrice || 0);
      } else {
        entry.reorderPrice = Number(p.currentPrice || 0);
      }
      map.set(base, entry);
    });
    return map;
  }, [products]);

  const servingProducts = useMemo(
    () => products.filter((p) => !isSodaAddonOrReorderVariant(p)),
    [products]
  );

  const categoryCards = useMemo(() => {
    const map = new Map();
    servingProducts.forEach((p) => {
      const cat = String(p.category || 'Menu Items').trim() || 'Menu Items';
      if (!map.has(cat)) {
        const img =
          resolveProductImageUrl(p.image) || getDefaultProductImage(p.name, cat);
        map.set(cat, { name: cat, count: 0, vegCount: 0, nonVegCount: 0, image: img });
      }
      const entry = map.get(cat);
      entry.count += 1;
      if (isNonVegProduct(p)) {
        entry.nonVegCount += 1;
      } else {
        entry.vegCount += 1;
      }
      if (p.image && entry.image.startsWith('/images/')) {
        entry.image = resolveProductImageUrl(p.image);
      }
    });
    return Array.from(map.values());
  }, [servingProducts]);

  const isSearching = Boolean(search.trim());
  const showingDishes = Boolean(selectedCategory) || isSearching;

  const visibleDishes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return servingProducts.filter((p) => {
      const cat = String(p.category || 'Menu Items').trim() || 'Menu Items';
      if (!isSearching && selectedCategory && cat !== selectedCategory) return false;
      const nonVeg = isNonVegProduct(p);
      if (dietFilter === 'veg' && nonVeg) return false;
      if (dietFilter === 'non_veg' && !nonVeg) return false;
      if (!q) return true;
      return `${p.name || ''} ${p.description || ''} ${cat}`.toLowerCase().includes(q);
    });
  }, [servingProducts, selectedCategory, isSearching, dietFilter, search]);

  const vegDishes = useMemo(
    () => visibleDishes.filter((p) => !isNonVegProduct(p)),
    [visibleDishes]
  );
  const nonVegDishes = useMemo(
    () => visibleDishes.filter((p) => isNonVegProduct(p)),
    [visibleDishes]
  );

  const renderDishCard = (product) => {
    const nonVeg = isNonVegProduct(product);
    const imgSrc =
      resolveProductImageUrl(product.image) ||
      getDefaultProductImage(product.name, product.category);
    const variants = sodaVariantMap.get(stripVariantSuffix(product.name));

    return (
      <article
        key={product._id}
        className="rounded-2xl bg-[#FAFAFC] hover:bg-white border border-[#E2E8F0] hover:border-[#047857]/40 p-3.5 transition-all flex gap-3.5 items-start shadow-2xs"
      >
        <div className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-xl overflow-hidden bg-white border border-[#E2E8F0] p-1 shrink-0 flex items-center justify-center">
          <img
            src={imgSrc}
            alt={product.name}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = getDefaultProductImage(product.name, product.category);
            }}
            className="h-full w-full object-contain"
            loading="lazy"
          />
          <span
            title={nonVeg ? 'Non-Veg' : 'Veg'}
            className={`absolute top-1.5 left-1.5 h-4 w-4 rounded bg-white/95 border flex items-center justify-center shadow-xs ${
              nonVeg ? 'border-red-600' : 'border-emerald-600'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                nonVeg ? 'bg-red-600' : 'bg-emerald-600'
              }`}
            />
          </span>
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-between min-h-[96px]">
          <div>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#0F172A] leading-snug">
                {product.name}
              </h3>
              <span className="shrink-0 font-mono text-sm font-extrabold text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-lg">
                {formatINR(product.currentPrice || 0)}
              </span>
            </div>
            <p className="text-xs text-[#475569] mt-1.5 line-clamp-3 leading-relaxed">
              {product.description?.trim() ||
                'Freshly prepared and served at Snack Exchange.'}
            </p>
          </div>

          {variants && (variants.addonPrice != null || variants.reorderPrice != null) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {variants.addonPrice != null && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-[#475569]">
                  Add-on: {formatINR(variants.addonPrice)}
                </span>
              )}
              {variants.reorderPrice != null && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-[#475569]">
                  Re-order: {formatINR(variants.reorderPrice)}
                </span>
              )}
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <DashboardShell
      title="Menu Card"
      description="Digital menu booklet displaying serving products, full photos, descriptions, and live prices."
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes, sodas, burgers, pizzas..."
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] pl-10 pr-3.5 text-sm text-[#0F172A] placeholder:text-gray-400 focus:bg-white focus:border-[#047857] focus:outline-none"
              />
            </div>

            {showingDishes && (
              <div className="inline-flex items-center gap-1.5 bg-[#F1F5F9] p-1 rounded-xl border border-[#E2E8F0] shrink-0">
                {[
                  { key: 'all', label: 'All' },
                  { key: 'veg', label: 'Veg' },
                  { key: 'non_veg', label: 'Non-Veg' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDietFilter(opt.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      dietFilter === opt.key
                        ? 'bg-[#047857] text-white shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="h-40 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse"
              />
            ))}
          </div>
        ) : !showingDishes ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#475569]">
                Select Category
              </h2>
              <span className="text-xs font-semibold text-[#64748B]">
                {categoryCards.length} categories
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-3.5">
              {categoryCards.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat.name);
                    setDietFilter('all');
                  }}
                  className="group rounded-2xl bg-white border border-[#E2E8F0] hover:border-[#047857] overflow-hidden text-left shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col"
                >
                  <div className="relative h-28 sm:h-40 w-full bg-white border-b border-[#F1F5F9] p-2 overflow-hidden flex items-center justify-center">
                    <img
                      src={cat.image}
                      alt={cat.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getDefaultProductImage('', cat.name);
                      }}
                      className="h-full w-full object-contain group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#ECFDF5]/95 text-[#065F46] border border-[#A7F3D0] shadow-xs">
                      {cat.count} {cat.count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="p-2.5 sm:p-3 flex items-center justify-between gap-1.5">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-extrabold text-[#0F172A] truncate">
                        {cat.name}
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-[#475569] mt-0.5">
                        {cat.vegCount > 0 ? `${cat.vegCount} Veg` : ''}
                        {cat.vegCount > 0 && cat.nonVegCount > 0 ? ' • ' : ''}
                        {cat.nonVegCount > 0 ? `${cat.nonVegCount} Non-Veg` : ''}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-[#047857] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {!isSearching ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('');
                    setDietFilter('all');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back to Categories
                </button>
              ) : (
                <span className="text-sm font-extrabold text-[#0F172A]">
                  Search results for &ldquo;{search}&rdquo;
                </span>
              )}

              {selectedCategory && !isSearching && (
                <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                  {selectedCategory} • {visibleDishes.length}{' '}
                  {visibleDishes.length === 1 ? 'dish' : 'dishes'}
                </span>
              )}
            </div>

            {visibleDishes.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E2E8F0] p-10 text-center">
                <BookOpen className="h-10 w-10 text-[#94A3B8] mx-auto mb-2" />
                <p className="text-sm font-bold text-[#0F172A]">No matching dishes</p>
                <p className="text-xs text-[#475569] mt-1">
                  Try switching Veg/Non-Veg filter or clearing your search.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {vegDishes.length > 0 && (
                  <section className="rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                      <div className="flex items-center gap-2">
                        <span className="h-4 w-4 rounded border border-emerald-600 bg-white flex items-center justify-center">
                          <span className="h-2 w-2 rounded-full bg-emerald-600" />
                        </span>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                          Veg
                        </h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
                        {vegDishes.length} {vegDishes.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      {vegDishes.map(renderDishCard)}
                    </div>
                  </section>
                )}

                {nonVegDishes.length > 0 && (
                  <section className="rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 shadow-xs space-y-3.5">
                    <div className="flex items-center justify-between pb-2 border-b border-[#E2E8F0]">
                      <div className="flex items-center gap-2">
                        <span className="h-4 w-4 rounded border border-red-600 bg-white flex items-center justify-center">
                          <span className="h-2 w-2 rounded-full bg-red-600" />
                        </span>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                          Non-Veg
                        </h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                        {nonVegDishes.length} {nonVegDishes.length === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      {nonVegDishes.map(renderDishCard)}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
