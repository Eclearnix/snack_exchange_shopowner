import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Edit3,
  Lock,
  Plus,
  Power,
  Search,
  Trash2,
  Unlock,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/common/ProductImage';
import ProductCardBackground from '../../components/common/ProductCardBackground';
import CategoryDietBrowser from '../../components/common/CategoryDietBrowser';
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
  deleteOwnerProductPermanently,
  getOwnerProducts,
  updateOwnerProduct,
} from '../../services/product.service';
import { stockInProduct, updateProductInventory } from '../../services/inventory.service';
import { applyDropBaseline, formatINR, formatVolume } from '../../utils/format';
import { isPlanetSodaCategory } from '../../utils/wholeRupees';
import { isNonVegProduct } from '../../utils/diet';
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
  const [viewStep, setViewStep] = useState('categories'); // 'categories' | 'diet' | 'products'
  const [dietFilter, setDietFilter] = useState('all'); // 'all' | 'veg' | 'non_veg'
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState(null);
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
      if (dietFilter === 'veg' && isNonVegProduct(p)) return false;
      if (dietFilter === 'non_veg' && !isNonVegProduct(p)) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.category} ${p.sku || ''} ${p.zohoItemId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, search, statusFilter, categoryFilter, dietFilter]);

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

  const handleDeleteProductPermanently = async (product) => {
    setBusyId(`del:${product._id}`);
    try {
      await deleteOwnerProductPermanently(product._id);
      setProducts((prev) => prev.filter((p) => p._id !== product._id));
      toast.success(`Deleted ${product.name} completely.`);
    } catch (err) {
      toast.error(err?.message || 'Could not delete product.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <DashboardShell
      title="My Products"
      description="Add new products, update photos and prices, or show/hide products on the Counter Portal."
      actions={
        <>
          {isPrimaryOwner && (
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#047857] to-[#047857] text-white text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add a Product</span>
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
              ? 'bg-[#ECFDF5]/80 border-[#047857]/30'
              : 'bg-white border-[#E2E8F0]'
            }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${allowCounterProductManipulation
                  ? 'bg-[#047857] text-white border-[#047857]'
                  : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0]'
                }`}
            >
              {allowCounterProductManipulation ? (
                <Unlock className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </div>
            <div>
              <p className="text-sm font-extrabold text-[#0F172A]">
                Counter Person Drink Management:{' '}
                <span className={allowCounterProductManipulation ? 'text-[#047857]' : 'text-[#475569]'}>
                  {allowCounterProductManipulation ? 'Enabled' : 'Disabled'}
                </span>
              </p>
              <p className="text-xs text-[#475569] mt-0.5">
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
                ? 'bg-[#047857] hover:bg-[#047857] text-white'
                : 'bg-[#0F172A] hover:bg-[#047857] text-white'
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
      <div className="mb-6 rounded-2xl bg-white border border-[#E2E8F0] p-4 shadow-sm flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search drink name, SKU, or type..."
            className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E2E8F0] pl-9 pr-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#047857] focus:bg-white"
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
                  ? 'bg-[#ECFDF5] text-[#047857] border-[#047857]/30'
                  : 'bg-[#FAFAFC] text-[#475569] border-[#E2E8F0] hover:text-[#0F172A]'
                }`}
            >
              {st.label}
            </button>
          ))}

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#047857]"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <CategoryDietBrowser
        items={products}
        getProduct={(p) => p}
        viewStep={search.trim() ? 'products' : viewStep}
        setViewStep={setViewStep}
        selectedCategory={categoryFilter}
        setSelectedCategory={setCategoryFilter}
        dietFilter={dietFilter}
        setDietFilter={setDietFilter}
        loading={loading}
        subtitle="Select a category first, then Veg or Non-Veg to manage products."
      >
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-12 text-center">
          <p className="text-sm font-bold text-[#0F172A]">No matching products</p>
          <p className="text-xs text-[#475569] mt-1">
            Adjust your filters or add a new product to the market catalogue.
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
                className={`relative overflow-hidden rounded-2xl bg-white border p-5 shadow-sm flex flex-col justify-between transition-all ${isActive ? 'border-[#E2E8F0]' : 'border-gray-200 opacity-85'
                  }`}
              >
                <ProductCardBackground src={product.image} alt={product.name} />
                <div className="relative z-10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <ProductImage src={product.image} alt={product.name} className="h-12 w-12" />
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#0F172A] truncate">
                          {product.name}
                        </h3>
                        <p className="text-xs text-[#475569] truncate">{product.category}</p>
                        {product.sku && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-[#FAFAFC] border border-[#E2E8F0] text-[10px] font-mono font-semibold text-[#0F172A]">
                              SKU: {product.sku}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border shrink-0 ${isActive
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-gray-100 text-[#475569] border-gray-200'
                        }`}
                    >
                      {isActive ? 'Selling Now' : 'Hidden'}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-[#475569] line-clamp-2 leading-relaxed">
                    {product.description}
                  </p>

                  <div className="mt-4 rounded-xl bg-white/85 backdrop-blur-[1px] border border-[#E2E8F0] p-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-semibold text-[#475569]">
                        {product.pricingMode === 'fixed_pos' || !isPlanetSodaCategory(product.category)
                          ? 'SE POS Fixed Price'
                          : 'Price Now'}
                      </span>
                      <span className="text-lg font-extrabold font-mono text-[#0F172A]">
                        {formatINR(product.currentPrice)}
                      </span>
                    </div>

                    {isPlanetSodaCategory(product.category) && product.pricingMode !== 'fixed_pos' ? (
                      <>
                        <div className="mt-2 h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#047857] to-[#047857]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-[#475569]">
                          <span>Lowest {formatINR(product.minPrice)}</span>
                          <span>Highest {formatINR(product.maxPrice)}</span>
                        </div>

                        <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px]">
                          <span className="text-[#475569]">
                            Soda Left:{' '}
                            <strong className="font-mono text-[#0F172A]">
                              {formatVolume(eff.availableStock, eff.servingMl)}
                            </strong>
                          </span>
                          <span className="text-[#475569]">
                            Served:{' '}
                            <strong className="font-mono text-[#0F172A]">
                              {formatVolume(eff.piecesSold, eff.servingMl)}
                            </strong>{' '}
                            <span className="text-[10px]">
                              ({eff.piecesSold} × {eff.servingMl} ml)
                            </span>
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between text-[11px]">
                        <span className="text-[#475569]">
                          Stock:{' '}
                          <strong className="font-mono text-[#0F172A]">
                            {product.stock?.availableStock ?? 0} pcs
                          </strong>
                        </span>
                        <span className="text-[#475569]">
                          Sold:{' '}
                          <strong className="font-mono text-[#0F172A]">
                            {product.stock?.piecesSold ?? 0} pcs
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {isPrimaryOwner && (
                  <div className="relative z-10 mt-4 pt-3 border-t border-[#E2E8F0] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProduct(product);
                        setModalOpen(true);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#ECFDF5] hover:bg-[#047857] text-[#047857] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit Product</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyId === product._id || busyId === `del:${product._id}`}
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

                    <button
                      type="button"
                      disabled={busyId === product._id || busyId === `del:${product._id}`}
                      onClick={() => setDeleteConfirmProduct(product)}
                      title="Delete product permanently"
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{busyId === `del:${product._id}` ? '...' : 'Delete'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </CategoryDietBrowser>

      <ProductFormModal
        open={modalOpen}
        product={editingProduct}
        categories={categories}
        defaultCategory={categoryFilter}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveModal}
      />

      {deleteConfirmProduct && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-5 py-4 border-b border-[#E2E8F0] bg-[#FEF2F2]">
              <div className="h-9 w-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0F172A]">Delete Product Permanently?</h3>
                <p className="text-xs text-[#DC2626] font-semibold">This action cannot be undone</p>
              </div>
            </div>
            <div className="p-5 space-y-4 text-xs text-[#475569]">
              <p>
                Are you sure you want to permanently delete{' '}
                <span className="font-extrabold text-[#0F172A]">{deleteConfirmProduct.name}</span>?
                This will remove the product along with its stock, pricing config, and recipe from the system.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  disabled={busyId === `del:${deleteConfirmProduct._id}`}
                  onClick={() => setDeleteConfirmProduct(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === `del:${deleteConfirmProduct._id}`}
                  onClick={async () => {
                    const target = deleteConfirmProduct;
                    await handleDeleteProductPermanently(target);
                    setDeleteConfirmProduct(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {busyId === `del:${deleteConfirmProduct._id}` ? 'Deleting...' : 'Yes, Delete Product'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
