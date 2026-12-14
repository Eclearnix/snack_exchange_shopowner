import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  ChefHat,
  CreditCard,
  Layers,
  Minus,
  PackageCheck,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import DashboardShell from '../../layouts/DashboardShell';
import ProductImage from '../../components/common/ProductImage';
import RefreshButton from '../../components/common/RefreshButton';
import ViewOnlyBanner from '../../components/common/ViewOnlyBanner';
import { useAuth } from '../../hooks/useAuth';
import { useSocket } from '../../hooks/useSocket';
import { useToast } from '../../hooks/useToast';
import {
  checkoutSePos,
  createPosIngredient,
  deletePosIngredient,
  getPosIngredientsOverview,
  getSePosCatalog,
  removeLegacySodas,
  savePosProductRecipe,
  updatePosIngredient,
  voidSePosBill,
} from '../../services/sePos.service';
import { formatDateTime, formatINR, formatVolume } from '../../utils/format';
import { getPageCache, setPageCache } from '../../utils/pageCache';

const UNITS = ['g', 'kg', 'ml', 'l', 'pcs'];

const COMPATIBLE_UNITS = {
  g: ['g', 'kg'],
  kg: ['g', 'kg'],
  ml: ['ml', 'l'],
  l: ['ml', 'l'],
  pcs: ['pcs'],
};

const ING_STATUS_BADGE = {
  in_stock: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  low_stock: 'bg-amber-50 text-amber-700 border-amber-200',
  out_of_stock: 'bg-red-50 text-[#EF4444] border-red-200',
};

const PAYMENT_OPTIONS = [
  { key: 'counter_cash', label: 'Cash', icon: Banknote },
  { key: 'upi', label: 'UPI', icon: Smartphone },
  { key: 'card', label: 'Card', icon: CreditCard },
];

export default function SePosPage() {
  const cachedPos = useMemo(() => getPageCache('owner_se_pos'), []);
  const { isPrimaryOwner } = useAuth();
  const { socket } = useSocket();
  const toast = useToast();

  const [catalogData, setCatalogData] = useState(() => cachedPos?.catalogData ?? null);
  const [ingData, setIngData] = useState(() => cachedPos?.ingData ?? null);
  const [posTab, setPosTab] = useState('billing'); // 'billing' | 'ingredients'
  const [loading, setLoading] = useState(() => !cachedPos);
  const [refreshing, setRefreshing] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [recipeCategory, setRecipeCategory] = useState('All');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [cart, setCart] = useState([]); // [{ product, quantity }]
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('counter_cash');
  const [fulfillmentMode, setFulfillmentMode] = useState('walk_in');
  const [notes, setNotes] = useState('');
  const [receiptBill, setReceiptBill] = useState(null);

  const [newIngForm, setNewIngForm] = useState({
    name: '',
    unit: 'g',
    currentStock: '',
    lowStockThreshold: '100',
  });
  const [restockInputs, setRestockInputs] = useState({});
  const [recipeModal, setRecipeModal] = useState(null);
  const [inlineIngForm, setInlineIngForm] = useState({
    open: false,
    name: '',
    unit: 'g',
    currentStock: '1000',
    lowStockThreshold: '150',
  });

  const loadCatalog = useCallback(
    async ({ silent = false, showRefreshing = false } = {}) => {
      if (!silent) setLoading(true);
      else if (showRefreshing) setRefreshing(true);
      try {
        const [posRes, ingRes] = await Promise.all([
          getSePosCatalog(),
          getPosIngredientsOverview().catch(() => null),
        ]);
        const nextCatalog = posRes.data || null;
        const nextIng = ingRes?.data || null;
        setCatalogData(nextCatalog);
        if (nextIng) setIngData(nextIng);
        setPageCache('owner_se_pos', {
          catalogData: nextCatalog,
          ingData: nextIng ?? cachedPos?.ingData ?? null,
        });
      } catch (err) {
        if (!silent || showRefreshing) {
          toast.error(err.message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadCatalog({ silent: Boolean(cachedPos) });
  }, [loadCatalog, cachedPos]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleSync = () => loadCatalog({ silent: true });
    socket.on('inventoryUpdated', handleSync);
    socket.on('priceUpdated', handleSync);
    socket.on('localInventoryUpdated', handleSync);
    socket.on('productsUpdated', handleSync);
    socket.on('newOrder', handleSync);
    return () => {
      socket.off('inventoryUpdated', handleSync);
      socket.off('priceUpdated', handleSync);
      socket.off('localInventoryUpdated', handleSync);
      socket.off('productsUpdated', handleSync);
      socket.off('newOrder', handleSync);
    };
  }, [socket, loadCatalog]);

  const handleRemoveLegacySodas = async () => {
    setBusyAction('remove_legacy_sodas');
    try {
      const res = await removeLegacySodas();
      toast.success(res.message || 'Removed old seeded sodas.');
      if (res.data?.products) {
        setCatalogData(res.data);
      } else {
        await loadCatalog({ silent: true });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const addToCart = (product) => {
    if (product.status !== 'active') {
      toast.error(`${product.name} is currently hidden/inactive.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product._id === product._id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.product._id === productId
            ? { ...c, quantity: c.quantity + delta }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (cart.length === 0) return;

    setBusyAction('checkout');
    try {
      const res = await checkoutSePos({
        items: cart.map((c) => ({
          productId: c.product._id,
          quantity: c.quantity,
        })),
        paymentMethod,
        fulfillmentMode,
        customerName:
          customerName.trim() ||
          (fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in Customer'),
        customerPhone: customerPhone.trim(),
        discountAmount: Math.max(0, Number(discountAmount || 0)),
        notes: notes.trim(),
      });

      toast.success(res.message || 'SE POS bill completed.');
      if (res.data?.catalog) {
        setCatalogData(res.data.catalog);
      } else {
        await loadCatalog({ silent: true });
      }
      setReceiptBill(res.data?.bill || null);
      setCart([]);
      setDiscountAmount('0');
      setNotes('');
      setCustomerPhone('');
      setCustomerName('Walk-in Customer');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleVoidBill = async (bill) => {
    setBusyAction(`void:${bill._id}`);
    try {
      const res = await voidSePosBill(bill._id, 'Voided by Shop Owner at SE POS');
      toast.success(res.message || `Voided ${bill.billNumber}`);
      if (res.data?.catalog) {
        setCatalogData(res.data.catalog);
      } else {
        await loadCatalog({ silent: true });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const categories = catalogData?.categories || [];
  const products = catalogData?.products || [];
  const alerts = catalogData?.alerts || { totalAlertsCount: 0 };
  const todaySummary = catalogData?.todaySummary || {
    billCount: 0,
    revenue: 0,
    itemsSold: 0,
  };
  const recentBills = catalogData?.recentBills || [];

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All') {
        const matchesDirect =
          String(p.category || '').toLowerCase() === selectedCategory.toLowerCase();
        const matchesParent =
          selectedCategory.toLowerCase() === 'mrp items' &&
          String(p.parentCategory || '').toLowerCase() === 'mrp items';
        if (!matchesDirect && !matchesParent) return false;
      }
      if (!q) return true;
      return `${p.name} ${p.sku || ''} ${p.category || ''}`.toLowerCase().includes(q);
    });
  }, [products, selectedCategory, search]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, c) => sum + Number(c.product.currentPrice || 0) * Number(c.quantity || 0),
        0
      ),
    [cart]
  );
  const numericDiscount = Math.min(subtotal, Math.max(0, Number(discountAmount || 0)));
  const grandTotal = Math.max(0, Math.round((subtotal - numericDiscount) * 100) / 100);

  const ingredients = ingData?.ingredients || [];
  const recipeProducts = ingData?.products || [];
  const ingredientById = useMemo(
    () => new Map(ingredients.map((i) => [String(i._id), i])),
    [ingredients]
  );

  const handleCreateIngredient = async (e) => {
    e.preventDefault();
    if (!newIngForm.name.trim()) return;
    setBusyAction('create_ing');
    try {
      const res = await createPosIngredient({
        name: newIngForm.name.trim(),
        unit: newIngForm.unit,
        currentStock: Number(newIngForm.currentStock || 0),
        lowStockThreshold: Number(newIngForm.lowStockThreshold || 0),
      });
      if (res.data?.summary) setIngData(res.data);
      setNewIngForm({ name: '', unit: 'g', currentStock: '', lowStockThreshold: '100' });
      toast.success(res.message || 'Ingredient added.');
      await loadCatalog({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleRestockIngredient = async (ing) => {
    const qty = Number(restockInputs[ing._id]);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error('Enter a positive restock amount.');
      return;
    }
    setBusyAction(`restock:${ing._id}`);
    try {
      const res = await updatePosIngredient(ing._id, {
        restockAmount: qty,
        note: `Restocked +${qty} ${ing.unit}`,
      });
      if (res.data?.summary) setIngData(res.data);
      setRestockInputs((p) => ({ ...p, [ing._id]: '' }));
      toast.success(`Added +${qty} ${ing.unit} to ${ing.name}`);
      await loadCatalog({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleDeleteIngredient = async (ing) => {
    setBusyAction(`del_ing:${ing._id}`);
    try {
      const res = await deletePosIngredient(ing._id);
      if (res.data?.summary) setIngData(res.data);
      toast.success(`Removed "${ing.name}"`);
      await loadCatalog({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const openRecipeEditor = (product) => {
    setInlineIngForm({
      open: false,
      name: '',
      unit: 'g',
      currentStock: '1000',
      lowStockThreshold: '150',
    });
    setRecipeModal({
      product,
      notes: product.recipe?.notes || '',
      lines: (product.recipe?.ingredients || []).map((line) => ({
        ingredientId: line.ingredientId,
        quantityPerUnit: String(line.quantityPerUnit),
        unit: line.unit,
      })),
    });
  };

  const handleInlineCreateForRecipe = async () => {
    if (!inlineIngForm.name.trim()) {
      toast.error('Enter an ingredient name first.');
      return;
    }
    setBusyAction('inline_ing');
    try {
      const res = await createPosIngredient({
        name: inlineIngForm.name.trim(),
        unit: inlineIngForm.unit,
        currentStock: Number(inlineIngForm.currentStock || 0),
        lowStockThreshold: Number(inlineIngForm.lowStockThreshold || 0),
      });
      if (res.data?.summary) setIngData(res.data);
      const created = res.data?.ingredient;
      if (created?._id) {
        setRecipeModal((prev) =>
          prev
            ? {
              ...prev,
              lines: [
                ...prev.lines,
                { ingredientId: created._id, quantityPerUnit: '', unit: created.unit },
              ],
            }
            : null
        );
      }
      setInlineIngForm({
        open: false,
        name: '',
        unit: 'g',
        currentStock: '1000',
        lowStockThreshold: '150',
      });
      toast.success(`Added "${created?.name}"`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleSaveRecipe = async (e) => {
    e.preventDefault();
    if (!recipeModal) return;
    const cleanLines = recipeModal.lines
      .filter((l) => l.ingredientId && Number(l.quantityPerUnit) > 0)
      .map((l) => ({
        ingredientId: l.ingredientId,
        quantityPerUnit: Number(l.quantityPerUnit),
        unit: l.unit,
      }));
    setBusyAction(`save_recipe:${recipeModal.product.productId}`);
    try {
      const res = await savePosProductRecipe(recipeModal.product.productId, {
        ingredients: cleanLines,
        notes: recipeModal.notes || '',
      });
      if (res.data?.summary) setIngData(res.data);
      toast.success(`Saved recipe for ${recipeModal.product.name}`);
      setRecipeModal(null);
      await loadCatalog({ silent: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyAction('');
    }
  };

  return (
    <DashboardShell
      title="SE POS (Snack Exchange POS)"
      description="In-house POS terminal with category billing, 16 L tank controls for planet Sodas, whole-unit stock deduction, and automatic Local Inventory ingredient deduction."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isPrimaryOwner && (
            <button
              type="button"
              disabled={Boolean(busyAction)}
              onClick={handleRemoveLegacySodas}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-[#EF4444] border border-red-200 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>
                {busyAction === 'remove_legacy_sodas'
                  ? 'Removing...'
                  : 'Remove Old Sodas'}
              </span>
            </button>
          )}

          <RefreshButton
            refreshing={refreshing}
            onClick={() => loadCatalog({ silent: true, showRefreshing: true })}
            label="Refresh POS"
            activeLabel="Refreshing..."
          />
        </div>
      }
    >
      {!isPrimaryOwner && (
        <ViewOnlyBanner message="View-Only Access: Only the Main Owner can complete SE POS bills or void receipts." />
      )}

      {/* Today's SE POS Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase text-[#6B7280]">Today&apos;s POS Bills</p>
          <p className="text-xl font-extrabold text-[#113819] mt-1">{todaySummary.billCount}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase text-[#6B7280]">Today&apos;s POS Sales</p>
          <p className="text-xl font-extrabold text-emerald-700 mt-1">
            {formatINR(todaySummary.revenue)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase text-[#6B7280]">Items Billed Today</p>
          <p className="text-xl font-extrabold text-[#4CBB17] mt-1">{todaySummary.itemsSold}</p>
        </div>
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm">
          <p className="text-[10px] font-bold uppercase text-[#6B7280]">Ingredient Alerts</p>
          <p className="text-xl font-extrabold text-[#EF4444] mt-1">
            {alerts.totalAlertsCount || 0}
          </p>
        </div>
      </div>

      {/* SE POS Mode Switcher: Billing vs Ingredients & Recipes */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl bg-white border border-[#E5E7EB] p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setPosTab('billing')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${posTab === 'billing' ? 'bg-[#4CBB17] text-white' : 'text-[#113819]'
              }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>POS Billing &amp; Catalog</span>
          </button>
          <button
            type="button"
            onClick={() => setPosTab('recipes')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${posTab === 'recipes' ? 'bg-[#4CBB17] text-white' : 'text-[#113819]'
              }`}
          >
            <ChefHat className="h-3.5 w-3.5" />
            <span>Set Recipes</span>
          </button>
          <button
            type="button"
            onClick={() => setPosTab('inventory')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${posTab === 'inventory' ? 'bg-[#4CBB17] text-white' : 'text-[#113819]'
              }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Inventory ({ingredients.length})</span>
          </button>
        </div>

        {(alerts.totalAlertsCount || 0) > 0 && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-[#991B1B]">
            <AlertTriangle className="h-3.5 w-3.5 text-[#EF4444]" />
            <span>
              {(alerts.ingredients || []).length} ingredient(s) low/out of stock
            </span>
          </div>
        )}
      </div>

      {posTab === 'recipes' ? (
        <div className="space-y-6">
          {isPrimaryOwner && (
            <form
              onSubmit={handleCreateIngredient}
              className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-[11px] font-bold text-[#113819] mb-1">
                  Ingredient Name
                </label>
                <input
                  type="text"
                  required
                  value={newIngForm.name}
                  onChange={(e) => setNewIngForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Chicken, Diced Cheese"
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs text-[#113819]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#113819] mb-1">Unit</label>
                <select
                  value={newIngForm.unit}
                  onChange={(e) => setNewIngForm((p) => ({ ...p, unit: e.target.value }))}
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs text-[#113819]"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#113819] mb-1">
                  Starting Stock
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={newIngForm.currentStock}
                  onChange={(e) => setNewIngForm((p) => ({ ...p, currentStock: e.target.value }))}
                  placeholder="e.g. 2000"
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#113819] mb-1">
                  Low Alert Threshold
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={newIngForm.lowStockThreshold}
                  onChange={(e) =>
                    setNewIngForm((p) => ({ ...p, lowStockThreshold: e.target.value }))
                  }
                  placeholder="e.g. 300"
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={Boolean(busyAction)}
                className="h-9 px-4 rounded-xl bg-[#4CBB17] hover:bg-[#4CBB17] text-[#113819] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Ingredient</span>
              </button>
            </form>
          )}

          {/* Product Recipes */}
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#E5E7EB] pb-3">
              <div className="flex items-center gap-2">
                <ChefHat className="h-4 w-4 text-[#4CBB17]" />
                <h2 className="text-base font-bold text-[#113819]">
                  Product Recipes (Component Deduction per Unit Ordered)
                </h2>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder="Search product for recipe..."
                  className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] focus:border-[#4CBB17] focus:outline-none pl-8 pr-3 text-xs text-[#113819]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setRecipeCategory('All')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  recipeCategory === 'All'
                    ? 'bg-[#4CBB17] text-white border-[#4CBB17]'
                    : 'bg-[#FAFAFC] text-[#113819] border-[#E5E7EB]'
                }`}
              >
                All ({recipeProducts.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => setRecipeCategory(cat.name)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    recipeCategory === cat.name
                      ? 'bg-[#4CBB17] text-white border-[#4CBB17]'
                      : 'bg-[#FAFAFC] text-[#113819] border-[#E5E7EB]'
                  }`}
                >
                  {cat.parentCategory ? `↳ ${cat.name}` : cat.name}
                </button>
              ))}
            </div>

            {ingredients.length === 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-semibold text-amber-800 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Inventory has no ingredients yet. Please add ingredients in Inventory first — recipes can only be set using ingredients available in your inventory.
                </span>
                <button
                  type="button"
                  onClick={() => setPosTab('inventory')}
                  className="px-3 py-1 rounded-lg bg-[#4CBB17] text-white text-xs font-bold cursor-pointer"
                >
                  Go to Inventory
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {recipeProducts
                .filter((rp) => {
                  if (recipeCategory !== 'All') {
                    const direct = String(rp.category || '').toLowerCase() === recipeCategory.toLowerCase();
                    if (!direct) return false;
                  }
                  const q = recipeSearch.trim().toLowerCase();
                  if (q) {
                    const hay = `${rp.name} ${rp.category || ''}`.toLowerCase();
                    if (!hay.includes(q)) return false;
                  }
                  return true;
                })
                .map((rp) => (
                <div
                  key={rp.productId}
                  className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-[#113819]">{rp.name}</p>
                        <p className="text-[11px] text-[#6B7280]">{rp.category}</p>
                      </div>
                      {rp.hasRecipe && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-white text-[#113819] border-[#E5E7EB]">
                          Makeable: {rp.maxMakeableUnits}
                        </span>
                      )}
                    </div>
                    <div className="mt-2.5 space-y-1 text-xs">
                      {!rp.recipe?.ingredients?.length ? (
                        <p className="text-[11px] text-[#6B7280]">No recipe configured yet.</p>
                      ) : (
                        rp.recipe.ingredients.map((line) => (
                          <div key={line.ingredientId} className="flex justify-between">
                            <span>{line.ingredientName}</span>
                            <span className="font-mono font-bold text-[#4CBB17]">
                              {line.quantityPerUnit} {line.unit}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  {isPrimaryOwner && (
                    <button
                      type="button"
                      disabled={ingredients.length === 0 && !rp.hasRecipe}
                      title={
                        ingredients.length === 0 && !rp.hasRecipe
                          ? 'Add ingredients to inventory first'
                          : 'Set recipe from inventory ingredients'
                      }
                      onClick={() => openRecipeEditor(rp)}
                      className="h-8 rounded-lg bg-[#113819] hover:bg-[#4CBB17] text-white text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {rp.hasRecipe ? 'Edit Recipe' : '+ Set Recipe'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : posTab === 'inventory' ? (
        <div className="space-y-6">

          {/* Raw Ingredients Stockroom */}
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm overflow-x-auto">
            <div className="flex items-center gap-2 border-b border-[#E5E7EB] pb-3 mb-3">
              <Layers className="h-4 w-4 text-[#4CBB17]" />
              <h2 className="text-base font-bold text-[#113819]">Raw Ingredients Stockroom</h2>
            </div>
            {ingredients.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#6B7280]">No ingredients added yet.</p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[10px] font-bold uppercase text-[#6B7280]">
                    <th className="py-2 pr-3">Ingredient</th>
                    <th className="py-2 px-3">Available</th>
                    <th className="py-2 px-3">Status</th>
                    {isPrimaryOwner && <th className="py-2 px-3">Restock</th>}
                    {isPrimaryOwner && <th className="py-2 pl-3 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]/70">
                  {ingredients.map((ing) => (
                    <tr key={ing._id}>
                      <td className="py-2.5 pr-3 font-bold text-[#113819]">{ing.name}</td>
                      <td className="py-2.5 px-3 font-mono font-bold">
                        {ing.currentStock} {ing.unit}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${ING_STATUS_BADGE[ing.stockStatus] || ING_STATUS_BADGE.in_stock
                            }`}
                        >
                          {ing.stockStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                      {isPrimaryOwner && (
                        <td className="py-2.5 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={restockInputs[ing._id] ?? ''}
                              onChange={(e) =>
                                setRestockInputs((p) => ({ ...p, [ing._id]: e.target.value }))
                              }
                              placeholder={`+ ${ing.unit}`}
                              className="w-24 h-8 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2 font-mono text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleRestockIngredient(ing)}
                              className="h-8 px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                            >
                              + Add
                            </button>
                          </div>
                        </td>
                      )}
                      {isPrimaryOwner && (
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteIngredient(ing)}
                            className="h-8 px-2 rounded-lg border border-red-200 text-[#EF4444] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        /* Main POS Grid: Catalog Left (2 cols) + Bill Cart Right (1 col) */
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Catalog Browser */}
          <div className="xl:col-span-2 space-y-4">
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 shadow-sm space-y-3">
              <div className="relative">
                <Search className="h-4 w-4 text-[#9CA3AF] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search item name, SKU, or category..."
                  className="w-full h-10 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] pl-10 pr-3 text-xs text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('All')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${selectedCategory === 'All'
                      ? 'bg-[#4CBB17] text-[#113819] border-[#4CBB17]'
                      : 'bg-[#FAFAFC] text-[#113819] border-[#E5E7EB]'
                    }`}
                >
                  All ({products.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${selectedCategory === cat.name
                        ? 'bg-[#4CBB17] text-[#113819] border-[#4CBB17]'
                        : 'bg-[#FAFAFC] text-[#113819] border-[#E5E7EB]'
                      }`}
                  >
                    {cat.parentCategory ? `↳ ${cat.name}` : cat.name}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="h-64 rounded-2xl bg-white border border-[#E5E7EB] animate-pulse" />
            ) : filteredProducts.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#E5E7EB] p-10 text-center text-xs text-[#6B7280]">
                No items in <strong>{selectedCategory}</strong> yet. Add items in Products.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredProducts.map((product) => {
                  const isSoda = product.isSodaTank;
                  const avail = product.stock?.availableStock ?? 0;
                  const cartEntry = cart.find((c) => c.product._id === product._id);
                  const qtyInCart = cartEntry?.quantity || 0;
                  const isIngOut = product.hasRecipe && product.recipeStatus === 'out_of_stock';
                  const isIngLow = product.hasRecipe && product.recipeStatus === 'low_stock';

                  return (
                    <div
                      key={product._id}
                      className={`rounded-2xl bg-white border p-2.5 shadow-sm flex items-center gap-3 transition-all ${qtyInCart > 0
                          ? 'border-[#4CBB17] ring-1 ring-[#4CBB17]/20'
                          : 'border-[#E5E7EB] hover:border-[#4CBB17]/50'
                        }`}
                    >
                      {/* Left: Product Image */}
                      <div className="h-20 w-20 rounded-xl overflow-hidden bg-[#FAFAFC] border border-[#E5E7EB] shrink-0">
                        <ProductImage
                          src={product.image}
                          alt={product.name}
                          className="h-full w-full"
                        />
                      </div>

                      {/* Right: Name, Cost & Stock, + / - Stepper */}
                      <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5">
                        <div>
                          <h3 className="text-xs font-extrabold text-[#113819] leading-snug line-clamp-2">
                            {product.name}
                          </h3>
                          <div className="flex items-center justify-between gap-1.5 mt-0.5">
                            <span className="text-sm font-mono font-extrabold text-[#4CBB17]">
                              {formatINR(product.currentPrice)}
                            </span>
                            <span className="text-[10px] font-mono text-[#6B7280] truncate">
                              {isSoda ? `Avail: ${avail}` : `${avail} pcs`}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-1.5">
                          <div className="inline-flex items-center rounded-lg border border-[#E5E7EB] bg-[#FAFAFC]">
                            <button
                              type="button"
                              disabled={!isPrimaryOwner || qtyInCart <= 0}
                              onClick={() => updateCartQty(product._id, -1)}
                              className="p-1 text-[#6B7280] hover:text-[#113819] disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2 text-xs font-mono font-extrabold text-[#113819] min-w-[1.4rem] text-center">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              disabled={
                                !isPrimaryOwner ||
                                product.status !== 'active' ||
                                (isSoda && qtyInCart >= avail)
                              }
                              onClick={() => addToCart(product)}
                              className="p-1 text-[#4CBB17] hover:text-[#4CBB17] disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          {isIngOut ? (
                            <span className="px-1.5 py-0.5 rounded bg-red-50 text-[#EF4444] text-[9px] font-bold">
                              Ing. Out
                            </span>
                          ) : isIngLow ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-bold">
                              Ing. Low
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Current SE POS Bill */}
          <div className="space-y-6">
            <form
              onSubmit={handleCheckout}
              className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-[#4CBB17]" />
                  <h2 className="text-base font-bold text-[#113819]">Current SE POS Bill</h2>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-[11px] font-bold text-[#EF4444] cursor-pointer"
                  >
                    Clear Cart
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Customer Name"
                  className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs text-[#113819]"
                />
                <input
                  type="text"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (Optional)"
                  className="h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs text-[#113819]"
                />
              </div>

              {cart.length === 0 ? (
                <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-6 text-center text-xs text-[#6B7280]">
                  Click any item on the left to add it to this bill.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {cart.map(({ product, quantity }) => (
                    <div
                      key={product._id}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#113819] truncate">{product.name}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {formatINR(product.currentPrice)} × {quantity} ={' '}
                          <strong className="text-[#113819]">
                            {formatINR(product.currentPrice * quantity)}
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product._id, -1)}
                          className="h-7 w-7 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-6 text-center font-mono font-bold">{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product._id, 1)}
                          className="h-7 w-7 rounded-lg bg-white border border-[#E5E7EB] flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#6B7280]">Subtotal</span>
                  <span className="font-mono font-bold text-[#113819]">{formatINR(subtotal)}</span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#6B7280]">Discount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-24 h-8 rounded-lg bg-[#FAFAFC] border border-[#E5E7EB] px-2 text-right font-mono text-xs"
                  />
                </div>

                <div className="flex items-center justify-between text-base font-extrabold text-[#113819] pt-1">
                  <span>Total</span>
                  <span className="font-mono text-[#4CBB17]">{formatINR(grandTotal)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'walk_in', label: 'Walk-in Customer' },
                  { key: 'online_delivery', label: 'Online Delivery' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setFulfillmentMode(m.key)}
                    className={`h-8 rounded-xl border text-xs font-bold cursor-pointer ${fulfillmentMode === m.key
                        ? 'bg-[#4CBB17] text-[#113819] border-[#4CBB17]'
                        : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB]'
                      }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {PAYMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPaymentMethod(opt.key)}
                      className={`h-9 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${paymentMethod === opt.key
                          ? 'bg-[#EAFCE2] text-[#4CBB17] border-[#4CBB17]'
                          : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB]'
                        }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Bill note (Optional)"
                className="w-full h-9 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 text-xs"
              />

              <button
                type="submit"
                disabled={!isPrimaryOwner || cart.length === 0 || Boolean(busyAction)}
                className="w-full h-11 rounded-xl bg-[#4CBB17] hover:bg-[#4CBB17] text-[#113819] text-sm font-extrabold shadow-sm cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {busyAction === 'checkout'
                    ? 'Processing Bill...'
                    : `Complete Bill (${formatINR(grandTotal)})`}
                </span>
              </button>
            </form>

            {/* Recent SE POS Bills */}
            <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 shadow-sm space-y-3">
              <div className="flex items-center gap-2 border-b border-[#E5E7EB] pb-2.5">
                <Receipt className="h-4 w-4 text-[#4CBB17]" />
                <h2 className="text-sm font-bold text-[#113819]">Recent SE POS Bills</h2>
              </div>

              {recentBills.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-4 text-center">No SE POS bills yet.</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {recentBills.map((bill) => (
                    <div
                      key={bill._id}
                      className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-[#113819] truncate">
                          {bill.billNumber}{' '}
                          <span className="ml-1 px-1.5 py-0.5 rounded bg-[#EAFCE2] text-[#4CBB17] text-[10px] font-sans uppercase">
                            {bill.orderSource === 'counter' ? 'Counter' : 'SE POS'}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#6B7280]">
                          {bill.customerName || 'Walk-in'} •{' '}
                          {bill.fulfillmentMode === 'online_delivery' ? 'Online Delivery' : 'Walk-in'} •{' '}
                          {bill.paymentMethod === 'upi'
                            ? 'UPI'
                            : bill.paymentMethod === 'card'
                              ? 'Card'
                              : 'Cash'}{' '}
                          • {bill.totalQuantity} items • {formatDateTime(bill.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono font-bold ${bill.orderStatus === 'cancelled'
                              ? 'line-through text-[#9CA3AF]'
                              : 'text-[#113819]'
                            }`}
                        >
                          {formatINR(bill.totalAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setReceiptBill(bill)}
                          title="View Receipt"
                          className="p-1.5 rounded-lg bg-white border border-[#E5E7EB] text-[#113819] cursor-pointer"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        {isPrimaryOwner && bill.orderStatus !== 'cancelled' && (
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() => handleVoidBill(bill)}
                            title="Void Bill & Restore Stock"
                            className="p-1.5 rounded-lg bg-white border border-red-200 text-[#EF4444] cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recipe Builder Modal */}
      {recipeModal && (
        <div className="fixed inset-0 z-50 bg-[#113819]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
              <div>
                <h2 className="text-base font-extrabold text-[#113819]">
                  Recipe Ingredients — {recipeModal.product.name}
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Set exact ingredient quantities consumed per 1 unit ordered.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecipeModal(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRecipe} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="space-y-2.5">
                {recipeModal.lines.map((line, idx) => {
                  const selectedIng = ingredientById.get(String(line.ingredientId));
                  const allowedUnits = selectedIng
                    ? COMPATIBLE_UNITS[selectedIng.unit] || [selectedIng.unit]
                    : UNITS;
                  return (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 items-center bg-[#FAFAFC] border border-[#E5E7EB] rounded-xl p-2.5"
                    >
                      <select
                        required
                        value={line.ingredientId}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          const nextIng = ingredientById.get(String(nextId));
                          setRecipeModal((prev) => {
                            if (!prev) return null;
                            const nextLines = [...prev.lines];
                            nextLines[idx] = {
                              ...nextLines[idx],
                              ingredientId: nextId,
                              unit: nextIng?.unit || 'g',
                            };
                            return { ...prev, lines: nextLines };
                          });
                        }}
                        className="col-span-5 h-9 rounded-lg bg-white border border-[#E5E7EB] px-2.5 text-xs font-semibold"
                      >
                        <option value="">-- Select Ingredient --</option>
                        {ingredients.map((ing) => (
                          <option key={ing._id} value={ing._id}>
                            {ing.name} ({ing.currentStock} {ing.unit})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0.001"
                        step="any"
                        required
                        value={line.quantityPerUnit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setRecipeModal((prev) => {
                            if (!prev) return null;
                            const nextLines = [...prev.lines];
                            nextLines[idx] = { ...nextLines[idx], quantityPerUnit: val };
                            return { ...prev, lines: nextLines };
                          });
                        }}
                        placeholder="Qty e.g. 150"
                        className="col-span-3 h-9 rounded-lg bg-white border border-[#E5E7EB] px-2.5 text-xs font-mono"
                      />
                      <select
                        value={line.unit}
                        onChange={(e) => {
                          const nextUnit = e.target.value;
                          setRecipeModal((prev) => {
                            if (!prev) return null;
                            const nextLines = [...prev.lines];
                            nextLines[idx] = { ...nextLines[idx], unit: nextUnit };
                            return { ...prev, lines: nextLines };
                          });
                        }}
                        className="col-span-3 h-9 rounded-lg bg-white border border-[#E5E7EB] px-2 text-xs"
                      >
                        {allowedUnits.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setRecipeModal((prev) =>
                            prev ? { ...prev, lines: prev.lines.filter((_, i) => i !== idx) } : null
                          )
                        }
                        className="col-span-1 h-9 rounded-lg bg-white border border-red-200 text-[#EF4444] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={ingredients.length === 0}
                  onClick={() =>
                    setRecipeModal((prev) =>
                      prev
                        ? {
                          ...prev,
                          lines: [
                            ...prev.lines,
                            {
                              ingredientId: ingredients[0]?._id || '',
                              quantityPerUnit: '',
                              unit: ingredients[0]?.unit || 'g',
                            },
                          ],
                        }
                        : null
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-[#EAFCE2] text-[#4CBB17] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  + Add Ingredient Row
                </button>
                <button
                  type="button"
                  onClick={() => setInlineIngForm((p) => ({ ...p, open: !p.open }))}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#E5E7EB] text-[#113819] text-xs font-bold cursor-pointer"
                >
                  {inlineIngForm.open ? 'Hide Quick Add' : '+ Quick New Ingredient'}
                </button>
              </div>

              {inlineIngForm.open && (
                <div className="rounded-xl bg-[#F4FCF5] border border-[#4CBB17]/25 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-bold mb-1">Ingredient Name</label>
                    <input
                      type="text"
                      value={inlineIngForm.name}
                      onChange={(e) => setInlineIngForm((p) => ({ ...p, name: e.target.value }))}
                      placeholder="e.g. Chicken"
                      className="w-full h-8 rounded-lg bg-white border border-[#E5E7EB] px-2.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold mb-1">Unit</label>
                    <select
                      value={inlineIngForm.unit}
                      onChange={(e) => setInlineIngForm((p) => ({ ...p, unit: e.target.value }))}
                      className="w-full h-8 rounded-lg bg-white border border-[#E5E7EB] px-2 text-xs"
                    >
                      {UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold mb-1">Stock</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={inlineIngForm.currentStock}
                      onChange={(e) =>
                        setInlineIngForm((p) => ({ ...p, currentStock: e.target.value }))
                      }
                      className="w-full h-8 rounded-lg bg-white border border-[#E5E7EB] px-2 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleInlineCreateForRecipe}
                    className="h-8 px-3 rounded-lg bg-[#4CBB17] text-[#113819] text-xs font-bold cursor-pointer"
                  >
                    Create &amp; Add
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => setRecipeModal(null)}
                  className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-bold text-[#6B7280] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#4CBB17] text-[#113819] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  <span>Save Recipe</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {receiptBill && (
        <div className="fixed inset-0 z-50 bg-[#113819]/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
              <h2 className="text-base font-extrabold text-[#113819]">
                SE POS Receipt — {receiptBill.billNumber}
              </h2>
              <button
                type="button"
                onClick={() => setReceiptBill(null)}
                className="p-1.5 rounded-lg text-[#6B7280] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="flex justify-between text-[#6B7280]">
                <span>Customer: {receiptBill.customerName || 'Walk-in Customer'}</span>
                <span>{formatDateTime(receiptBill.createdAt)}</span>
              </div>
              <div className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] py-2">
                {(receiptBill.items || []).map((item, idx) => (
                  <div key={idx} className="py-1.5 flex justify-between">
                    <span>
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-mono font-bold">{formatINR(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-base font-extrabold text-[#113819]">
                <span>Total Paid ({receiptBill.paymentMethod})</span>
                <span className="font-mono text-[#4CBB17]">
                  {formatINR(receiptBill.totalAmount)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full h-10 rounded-xl bg-[#113819] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Print Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
