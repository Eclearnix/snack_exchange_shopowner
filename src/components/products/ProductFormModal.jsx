import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { uploadOwnerProductImage } from '../../services/product.service';
import {
  DEFAULT_TANK_LITRES,
  formatVolume,
  litresToServings,
  servingsToLitres,
} from '../../utils/format';
import { resolveProductImageUrl } from '../../utils/image';
import {
  FIXED_MAX_PRICE,
  FIXED_MIN_PRICE,
  SE_POS_CATEGORIES,
  clampWholeMarketPrice,
  isPlanetSodaCategory,
} from '../../utils/wholeRupees';

const DEFAULT_FORM = {
  name: '',
  sku: '',
  category: 'planet Sodas',
  description: '',
  image: '',
  minPrice: FIXED_MIN_PRICE,
  maxPrice: FIXED_MAX_PRICE,
  currentPrice: FIXED_MIN_PRICE,
  initialStock: DEFAULT_TANK_LITRES, // 16 L = 64 servings of 250 ml
  lowStockThreshold: 2.5, // 2.5 L = 10 servings of 250 ml
  status: 'active',
};

const CATEGORY_PRESETS = SE_POS_CATEGORIES;

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

const compressRasterDataUrl = (rawDataUrl, mimeType) =>
  new Promise((resolve) => {
    if (!mimeType || mimeType === 'image/svg+xml' || typeof Image === 'undefined') {
      resolve(rawDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const maxDim = 560;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || maxDim) * scale));
      const h = Math.max(1, Math.round((img.height || maxDim) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

export default function ProductFormModal({ open, product, onClose, onSave }) {
  const isEditing = Boolean(product?._id);
  const fileInputRef = useRef(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    setUploadingImage(false);
    if (product) {
      const soda = isPlanetSodaCategory(product.category);
      setForm({
        name: product.name || '',
        sku: product.sku || '',
        category: product.category || 'planet Sodas',
        description: product.description || '',
        image: product.image || '',
        minPrice: soda ? FIXED_MIN_PRICE : Number(product.currentPrice || 25),
        maxPrice: soda ? FIXED_MAX_PRICE : Number(product.currentPrice || 25),
        currentPrice: soda
          ? clampWholeMarketPrice(product.currentPrice, FIXED_MIN_PRICE)
          : Number(product.currentPrice || 25),
        initialStock: soda
          ? servingsToLitres(product.stock?.availableStock ?? 0)
          : Number(product.stock?.availableStock ?? 0),
        lowStockThreshold: soda
          ? servingsToLitres(product.stock?.lowStockThreshold ?? 10)
          : Number(product.stock?.lowStockThreshold ?? 5),
        status: product.status || 'active',
      });
    } else {
      setForm(DEFAULT_FORM);
    }
  }, [open, product]);

  if (!open) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image file (PNG, JPG, WEBP, GIF, or SVG).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be 5 MB or smaller.');
      return;
    }

    setUploadingImage(true);

    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      const compactDataUrl = await compressRasterDataUrl(rawDataUrl, file.type);
      const res = await uploadOwnerProductImage({
        dataUrl: compactDataUrl,
        fileName: file.name,
      });
      setForm((prev) => ({ ...prev, image: res.data.imageUrl }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const isSoda = isPlanetSodaCategory(form.category);
    const curP = Number(form.currentPrice);
    const minP = isSoda ? FIXED_MIN_PRICE : curP;
    const maxP = isSoda ? FIXED_MAX_PRICE : curP;
    const initQty = isSoda
      ? litresToServings(form.initialStock)
      : Math.max(0, Math.round(Number(form.initialStock || 0)));
    const lowQty = isSoda
      ? litresToServings(form.lowStockThreshold)
      : Math.max(0, Math.round(Number(form.lowStockThreshold || 0)));

    if (!Number.isFinite(curP) || curP < 1) {
      toast.error('Please enter a valid selling price of at least ₹1.');
      return;
    }
    if (isSoda && (!Number.isInteger(curP) || curP < minP || curP > maxP)) {
      toast.error(`planet Sodas price must be whole Rupees between ₹${minP} and ₹${maxP}.`);
      return;
    }
    if (!isEditing && isSoda && (!Number.isInteger(initQty) || initQty < 0)) {
      toast.error('Starting soda must be entered in 0.25 L (250 ml) steps, e.g. 16 L.');
      return;
    }
    if (!isEditing && isSoda && (!Number.isInteger(lowQty) || lowQty < 0)) {
      toast.error('Low soda alert must be entered in 0.25 L (250 ml) steps, e.g. 2.5 L.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        category: form.category.trim(),
        description: form.description.trim(),
        image: form.image.trim(),
        minPrice: minP,
        maxPrice: maxP,
        currentPrice: curP,
        pricingMode: isSoda ? 'dynamic_soda' : 'fixed_pos',
        inventoryMode: isSoda ? 'soda_tank' : 'retail_unit',
        status: form.status,
        ...(!isEditing ? { initialStock: initQty, lowStockThreshold: lowQty } : {}),
      });
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = resolveProductImageUrl(form.image);

  return (
    <div className="fixed inset-0 z-50 bg-[#113819]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
          <div>
            <h2 className="text-base font-extrabold text-[#113819]">
              {isEditing ? `Edit ${product.name}` : 'Add New Drink'}
            </h2>
            <p className="text-xs text-[#6B7280]">
              Choose a drink photo and enter the name, price range, and 16 L starting soda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#113819] hover:bg-gray-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Drink Photo Upload */}
          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1.5">
              Drink Photo
            </label>

            <div className="relative rounded-2xl border border-dashed border-[#4CBB17]/40 bg-[#F4FCF5] overflow-hidden p-4">
              {previewUrl && (
                <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                  <img
                    src={previewUrl}
                    alt={form.name || 'Beverage preview'}
                    className="h-full w-full object-cover opacity-35"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/75 to-white/90" />
                </div>
              )}

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[#4CBB17]" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#113819]">
                      {uploadingImage
                        ? 'Adding photo...'
                        : previewUrl
                          ? 'Photo ready — shown on Owner, Counter & Live TV screens'
                          : 'Choose a photo from your phone or computer'}
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      Appears lightly in the background of each drink card.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#4CBB17] hover:bg-[#4CBB17] text-[#113819] text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{previewUrl ? 'Replace Pic' : 'Upload Pic'}</span>
                  </button>
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, image: '' }))}
                      title="Remove picture"
                      className="p-2 rounded-xl bg-white border border-red-200 text-[#EF4444] hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <input
              name="image"
              type="text"
              maxLength={500000}
              value={form.image}
              onChange={handleChange}
              placeholder="Or paste a photo web link (optional)"
              className="mt-2 w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-xs text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#113819] mb-1">
                Drink Name
              </label>
              <input
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Mango Soda"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#113819] mb-1">Drink Group</label>
              <input
                name="category"
                type="text"
                list="beverage-categories"
                required
                minLength={2}
                maxLength={50}
                value={form.category}
                onChange={handleChange}
                placeholder="Fresh Drinks"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
              <datalist id="beverage-categories">
                {CATEGORY_PRESETS.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1">
              SKU Code <span className="text-[#6B7280] font-normal">(Optional — SE POS Item SKU)</span>
            </label>
            <input
              name="sku"
              type="text"
              maxLength={80}
              value={form.sku}
              onChange={handleChange}
              placeholder="e.g. SX-MANGO-250"
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm font-mono uppercase text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1">
              About This Drink
            </label>
            <textarea
              name="description"
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={form.description}
              onChange={handleChange}
              placeholder="Write a short line about taste or ingredients..."
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            />
          </div>

          {isPlanetSodaCategory(form.category) ? (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#113819] mb-1">
                  Base Price (Fixed)
                </label>
                <input
                  name="minPrice"
                  type="number"
                  readOnly
                  value={FIXED_MIN_PRICE}
                  title="Base price is constant at ₹25"
                  className="w-full rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] px-3 py-2 text-sm font-mono font-bold text-[#6B7280] cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#113819] mb-1">
                  Today&apos;s Price (₹)
                </label>
                <input
                  name="currentPrice"
                  type="number"
                  required
                  min={FIXED_MIN_PRICE}
                  max={FIXED_MAX_PRICE}
                  step={1}
                  value={form.currentPrice}
                  onChange={handleChange}
                  className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#113819] mb-1">
                  Max Price (Fixed)
                </label>
                <input
                  name="maxPrice"
                  type="number"
                  readOnly
                  value={FIXED_MAX_PRICE}
                  title="Max price is constant at ₹35"
                  className="w-full rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] px-3 py-2 text-sm font-mono font-bold text-[#6B7280] cursor-not-allowed"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-[#113819] mb-1">
                SE POS Selling Price (₹ Fixed)
              </label>
              <input
                name="currentPrice"
                type="number"
                required
                min={1}
                step="any"
                value={form.currentPrice}
                onChange={handleChange}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
            </div>
          )}

          {!isEditing && (
            isPlanetSodaCategory(form.category) ? (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-3">
                <div>
                  <label className="block text-xs font-semibold text-[#113819] mb-1">
                    Starting Soda (Litres)
                  </label>
                  <input
                    name="initialStock"
                    type="number"
                    min={0}
                    step={0.25}
                    required
                    value={form.initialStock}
                    onChange={handleChange}
                    className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
                  />
                  {Number.isInteger(litresToServings(form.initialStock)) && (
                    <p className="mt-1 text-[10px] font-semibold text-[#4CBB17]">
                      {formatVolume(litresToServings(form.initialStock))} ={' '}
                      {litresToServings(form.initialStock)} × 250 ml servings
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#113819] mb-1">
                    Low Soda Alert (Litres)
                  </label>
                  <input
                    name="lowStockThreshold"
                    type="number"
                    min={0}
                    step={0.25}
                    required
                    value={form.lowStockThreshold}
                    onChange={handleChange}
                    className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
                  />
                  {Number.isInteger(litresToServings(form.lowStockThreshold)) && (
                    <p className="mt-1 text-[10px] font-semibold text-[#6B7280]">
                      {formatVolume(litresToServings(form.lowStockThreshold))} ={' '}
                      {litresToServings(form.lowStockThreshold)} × 250 ml
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-3">
                <div>
                  <label className="block text-xs font-semibold text-[#113819] mb-1">
                    Opening Stock (Units / pcs)
                  </label>
                  <input
                    name="initialStock"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.initialStock}
                    onChange={handleChange}
                    className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#113819] mb-1">
                    Low Stock Alert (Units)
                  </label>
                  <input
                    name="lowStockThreshold"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={form.lowStockThreshold}
                    onChange={handleChange}
                    className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
                  />
                </div>
              </div>
            )
          )}

          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1">
              Show on Counter Portal?
            </label>
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            >
              <option value="active">Yes — Show to Counter Person</option>
              <option value="inactive">No — Hide from Counter Portal</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#113819] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] text-[#113819] text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Drink'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
