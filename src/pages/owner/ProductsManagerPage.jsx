import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Edit3,
  Lock,
  Plus,
  Power,
  Search,
  Unlock,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/common/ProductImage';
import ProductCardBackground from '../../components/common/ProductCardBackground';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import ProductFormModal from '../../components/products/ProductFormModal';
import { useAuth } from '../../hooks/useAuth';
import { useFallbackPoll } from '../../hooks/useFallbackPoll';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  createOwnerProduct,
  deactivateOwnerProduct,
  getOwnerProducts,
  updateOwnerProduct,
} from '../../services/product.service';
import { stockInProduct, updateProductInventory } from '../../services/inventory.service';
import { applyDropBaseline, formatINR, formatVolume } from '../../utils/format';
import { isPlanetSodaCategory } from '../../utils/wholeRupees';
import { getPageCache, setPageCache } from '../../utils/pageCache';

export default function ProductsManagerPage() {
  const cachedProducts = useMemo(() => getPageCache('owner_products'), []);
  const { isPrimaryOwner, refreshUser } = useAuth();
  const {
    socket,
    allowCounterProductManipulation,
    counterAccessToggling,
    toggleCounterProductManipulation,
  } = useSocket();
  const [products, setProducts] = useState(() => cachedProducts ?? []);
  const [loading, setLoading] = useState(() => !cachedProducts);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [busyId, setBusyId] = useState('');
  const toast = useToast();

  const loadProducts = useCallback(async ({ silent = false, showRefreshing = false } = {}) => {
    if (!silent) setLoading(true);
    else if (showRefreshing) setRefreshing(true);
    try {
      const res = await getOwnerProducts();
      const nextProducts = res.data.products || [];
      setProducts(nextProducts);
      setPageCache('owner_products', nextProducts);
    } catch (err) {
      if (!silent || showRefreshing) {
        toast.error(err.message);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProducts({ silent: Boolean(cachedProducts) });
  }, [loadProducts, cachedProducts]);

  const pollProducts = useCallback(() => {
    loadProducts({ silent: true });
  }, [loadProducts]);
  useFallbackPoll(pollProducts, 5000, { pollWhilePaused: true });

  useEffect(() => {
    if (!socket) return undefined;

    const handlePrice = (payload) => {
      setProducts((prev) =>
        prev.map((p) =>
          p._id === payload.productId
            ? {
              ...p,
              currentPrice: payload.newPrice,
              pricing: {
                ...p.pricing,
                demandState: payload.demandState || p.pricing?.demandState,
                delta: payload.delta,
                direction: payload.direction,
              },
            }
            : p
        )
      );
    };

    const handleStock = (payload) => {
      setProducts((prev) =>
        prev.map((p) =>
          p._id === payload.productId
            ? {
              ...p,
              stock: {
                ...p.stock,
                availableStock: payload.availableStock ?? p.stock?.availableStock,
                piecesSold: payload.piecesSold ?? p.stock?.piecesSold,
                isLowStock: payload.isLowStock,
              },
            }
            : p
        )
      );
    };

    const handleProductsSync = () => {
      loadProducts({ silent: true });
    };

    socket.on('priceUpdated', handlePrice);
    socket.on('inventoryUpdated', handleStock);
    socket.on('productsUpdated', handleProductsSync);
    return () => {
      socket.off('priceUpdated', handlePrice);
      socket.off('inventoryUpdated', handleStock);
      socket.off('productsUpdated', handleProductsSync);
    };
  }, [socket, loadProducts]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));
    const sorted = unique.sort((a, b) => {
      const aSoda = isPlanetSodaCategory(a);
      const bSoda = isPlanetSodaCategory(b);
      if (aSoda && !bSoda) return -1;
      if (!aSoda && bSoda) return 1;
      return a.localeCompare(b);
    });
    return ['All', ...sorted];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'All') {
        const directMatch =
          String(p.category || '').toLowerCase() === categoryFilter.toLowerCase();
        const parentMatch =
          categoryFilter.toLowerCase() === 'mrp items' &&
          String(p.parentCategory || '').toLowerCase() === 'mrp items';
        if (!directMatch && !parentMatch) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.description} ${p.category} ${p.sku || ''} ${p.zohoItemId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, statusFilter, categoryFilter]);

  const notify = (msg) => {
    toast.success(msg);
  };

  const handleSaveModal = async (payload) => {
    const { initialStock, lowStockThreshold, ...productPayload } = payload;

    if (editingProduct) {
      const res = await updateOwnerProduct(editingProduct._id, productPayload);
      notify(res.message || `${productPayload.name} updated successfully.`);
    } else {
      const res = await createOwnerProduct(productPayload);
      const createdId = res.data?.product?._id;
      if (createdId) {
        if (lowStockThreshold !== undefined && lowStockThreshold !== 10) {
          await updateProductInventory(createdId, {
            action: 'threshold',
            lowStockThreshold,
            reason: 'Initial low-stock threshold from product creation',
          });
        }
        if (initialStock > 0) {
          await stockInProduct({
            productId: createdId,
            quantity: initialStock,
            type: 'INITIAL_STOCK',
            reason: 'Initial soda tank stock on drink creation',
          });
        }
      }
      notify(res.message || `${productPayload.name} added to the exchange.`);
    }
    await loadProducts({ silent: true });
  };

  const handleToggleStatus = async (product) => {
    const nextStatus = product.status === 'active' ? 'inactive' : 'active';
    setBusyId(product._id);
    try {
      if (nextStatus === 'inactive') {
        await deactivateOwnerProduct(product._id);
      } else {
        await updateOwnerProduct(product._id, { status: 'active' });
      }
      notify(
        `${product.name} is now ${nextStatus === 'active' ? 'shown on the Counter Portal' : 'hidden from the Counter Portal'}.`
      );
      await loadProducts({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title="My Drinks"
      description="Add new drinks, update photos and prices, or show/hide drinks on the Counter Portal."
      actions={
        <>
          {isPrimaryOwner && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] text-[#113819] text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add New Drink</span>
            </button>
          )}
          <RefreshButton
            refreshing={refreshing}
            onClick={async () => {
              await Promise.all([
                loadProducts({ silent: true, showRefreshing: true }),
                refreshUser(),
              ]);
            }}
            label="Refresh"
            activeLabel="Refreshing..."
          />
        </>
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="View-Only Access: Only the Main Owner can add, edit, upload photos for, or hide drinks." />
      )}

      {isPrimaryOwner && (
        <div
          className={`mb-5 rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${allowCounterProductManipulation
              ? 'bg-[#EAFCE2]/80 border-[#4CBB17]/30'
              : 'bg-white border-[#E5E7EB]'
            }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${allowCounterProductManipulation
                  ? 'bg-[#4CBB17] text-[#113819] border-[#4CBB17]'
                  : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB]'
                }`}
            >
              {allowCounterProductManipulation ? (
                <Unlock className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#113819]">
                Counter Person Drink Management:{' '}
                <span className={allowCounterProductManipulation ? 'text-[#4CBB17]' : 'text-[#6B7280]'}>
                  {allowCounterProductManipulation ? 'Enabled' : 'Disabled'}
                </span>
              </p>
              <p className="text-xs text-[#6B7280] mt-0.5">
                {allowCounterProductManipulation
                  ? 'Manage Drinks and Soda Stock (Refill) are visible and accessible inside the Counter Portal right now.'
                  : 'Turn this ON to show Manage Drinks and Soda Stock (Refill) inside the Counter Portal for your counter person.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={counterAccessToggling}
            onClick={toggleCounterProductManipulation}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60 shrink-0 transition-colors ${allowCounterProductManipulation
                ? 'bg-[#4CBB17] hover:bg-[#4CBB17] text-[#113819]'
                : 'bg-[#113819] hover:bg-[#4CBB17] text-white'
              }`}
          >
            {allowCounterProductManipulation ? (
              <>
                <Unlock className="h-3.5 w-3.5" />
                <span>{counterAccessToggling ? 'Updating...' : 'Enabled — Click to Turn OFF'}</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span>{counterAccessToggling ? 'Updating...' : 'Disabled — Click to Enable'}</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="mb-6 rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search drink name, SKU, or type..."
            className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-9 pr-3 text-xs text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'all', label: 'All' },
            { key: 'active', label: 'Selling Now' },
            { key: 'inactive', label: 'Hidden' },
          ].map((st) => (
            <button
              key={st.key}
              type="button"
              onClick={() => setStatusFilter(st.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border transition-colors ${statusFilter === st.key
                  ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]/30'
                  : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB] hover:text-[#113819]'
                }`}
            >
              {st.label}
            </button>
          ))}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2.5 text-xs font-semibold text-[#113819] focus:outline-none focus:border-[#4CBB17]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Tabs */}
      {categories.length > 1 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${categoryFilter === cat
                  ? 'bg-[#4CBB17] text-[#113819] border-[#4CBB17] shadow-sm'
                  : 'bg-white text-[#113819] border-[#E5E7EB] hover:border-[#4CBB17]/40'
                }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse"
            />
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-12 text-center">
          <p className="text-sm font-bold text-[#113819]">No matching beverages</p>
          <p className="text-xs text-[#6B7280] mt-1">
            Adjust your filters or add a new beverage to the market catalogue.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredProducts.map((product) => {
            const span = Math.max(product.maxPrice - product.minPrice, 1);
            const pct = Math.min(
              100,
              Math.max(0, ((product.currentPrice - product.minPrice) / span) * 100)
            );
            const isActive = product.status === 'active';
            const eff = applyDropBaseline(product._id, {
              availableStock: product.stock?.availableStock ?? 0,
              soldStock: product.stock?.piecesSold ?? 0,
            });

            return (
              <div
                key={product._id}
                className={`relative overflow-hidden rounded-2xl bg-white border p-5 shadow-sm flex flex-col justify-between transition-all ${isActive ? 'border-[#E5E7EB]' : 'border-gray-200 opacity-85'
                  }`}
              >
                <ProductCardBackground src={product.image} alt={product.name} />
                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#113819] truncate">
                          {product.name}
                        </h3>
                        <p className="text-xs text-[#6B7280] truncate">{product.category}</p>
                        {product.sku && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-[#FAFAFC] border border-[#E5E7EB] text-[10px] font-mono font-semibold text-[#113819]">
                              SKU: {product.sku}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border shrink-0 ${isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-gray-100 text-[#6B7280] border-gray-200'
                        }`}
                    >
                      {isActive ? 'Selling Now' : 'Hidden'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-[#6B7280] line-clamp-2 leading-relaxed">
                    {product.description}
                  </p>

                  <div className="mt-4 rounded-xl bg-white/85 backdrop-blur-[1px] border border-[#E5E7EB] p-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-semibold text-[#6B7280]">
                        {product.pricingMode === 'fixed_pos' || !isPlanetSodaCategory(product.category)
                          ? 'SE POS Fixed Price'
                          : 'Price Now'}
                      </span>
                      <span className="text-lg font-extrabold font-mono text-[#113819]">
                        {formatINR(product.currentPrice)}
                      </span>
                    </div>

                    {isPlanetSodaCategory(product.category) && product.pricingMode !== 'fixed_pos' ? (
                      <>
                        <div className="mt-2 h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#4CBB17] to-[#4CBB17]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-[#6B7280]">
                          <span>Lowest {formatINR(product.minPrice)}</span>
                          <span>Highest {formatINR(product.maxPrice)}</span>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[#E5E7EB] flex items-center justify-between text-[11px]">
                          <span className="text-[#6B7280]">
                            Soda Left:{' '}
                            <strong className="font-mono text-[#113819]">
                              {formatVolume(eff.availableStock, eff.servingMl)}
                            </strong>
                          </span>
                          <span className="text-[#6B7280]">
                            Served:{' '}
                            <strong className="font-mono text-[#113819]">
                              {formatVolume(eff.piecesSold, eff.servingMl)}
                            </strong>{' '}
                            <span className="text-[10px]">
                              ({eff.piecesSold} × {eff.servingMl} ml)
                            </span>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-3 pt-2.5 border-t border-[#E5E7EB] flex items-center justify-between text-[11px]">
                        <span className="text-[#6B7280]">
                          Stock:{' '}
                          <strong className="font-mono text-[#113819]">
                            {product.stock?.availableStock ?? 0} pcs
                          </strong>
                        </span>
                        <span className="text-[#6B7280]">
                          Sold:{' '}
                          <strong className="font-mono text-[#113819]">
                            {product.stock?.piecesSold ?? 0} pcs
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {isPrimaryOwner && (
                  <div className="relative z-10 mt-4 pt-3 border-t border-[#E5E7EB] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(product);
                        setModalOpen(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#EAFCE2] hover:bg-[#4CBB17] text-[#4CBB17] hover:text-[#113819] text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit Drink</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === product._id}
                      onClick={() => handleToggleStatus(product)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${isActive
                          ? 'bg-white border-red-200 text-[#EF4444] hover:bg-red-50'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                        }`}
                    >
                      {isActive ? (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          <span>Hide</span>
                        </>
                      ) : (
                        <>
                          <Power className="h-3.5 w-3.5" />
                          <span>Show</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ProductFormModal
        open={modalOpen}
        product={editingProduct}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveModal}
      />
    </DashboardShell>
  );
}
