import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const DEFAULT_FORM = {
  name: '',
  category: 'Fresh Beverages',
  description: '',
  image: '',
  minPrice: 25,
  maxPrice: 35,
  currentPrice: 25,
  status: 'active',
};

export default function ProductFormModal({ open, product, onClose, onSave }) {
  const isEditing = Boolean(product?._id);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (product) {
      setForm({
        name: product.name || '',
        category: product.category || 'Fresh Beverages',
        description: product.description || '',
        image: product.image || '',
        minPrice: product.minPrice ?? 25,
        maxPrice: product.maxPrice ?? 35,
        currentPrice: product.currentPrice ?? product.minPrice ?? 25,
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const minP = Number(form.minPrice);
    const maxP = Number(form.maxPrice);
    const curP = Number(form.currentPrice);

    if (maxP < minP) {
      setError('Maximum price must be greater than or equal to minimum price.');
      return;
    }
    if (curP < minP || curP > maxP) {
      setError(`Current price (₹${curP}) must stay between ₹${minP} and ₹${maxP}.`);
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        category: form.category.trim(),
        description: form.description.trim(),
        image: form.image.trim(),
        minPrice: minP,
        maxPrice: maxP,
        currentPrice: curP,
        status: form.status,
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1E1B4B]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
          <div>
            <h2 className="text-base font-extrabold text-[#1E1B4B]">
              {isEditing ? `Edit ${product.name}` : 'Add New Beverage'}
            </h2>
            <p className="text-xs text-[#6B7280]">
              Configure drink details, exchange price floor/cap, and visibility status.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#1E1B4B] hover:bg-gray-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Beverage Name
              </label>
              <input
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Mango"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Category</label>
              <input
                name="category"
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={form.category}
                onChange={handleChange}
                placeholder="Fresh Beverages"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Description</label>
            <textarea
              name="description"
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={form.description}
              onChange={handleChange}
              placeholder="Freshly pressed tropical beverage served chilled..."
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
              Image URL (Optional)
            </label>
            <input
              name="image"
              type="text"
              maxLength={500}
              value={form.image}
              onChange={handleChange}
              placeholder="https://... or /images/mango.png"
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Min Price (₹)
              </label>
              <input
                name="minPrice"
                type="number"
                required
                min={1}
                step="0.5"
                value={form.minPrice}
                onChange={handleChange}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Current Price (₹)
              </label>
              <input
                name="currentPrice"
                type="number"
                required
                min={1}
                step="0.5"
                value={form.currentPrice}
                onChange={handleChange}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Max Price (₹)
              </label>
              <input
                name="maxPrice"
                type="number"
                required
                min={1}
                step="0.5"
                value={form.maxPrice}
                onChange={handleChange}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Market Status</label>
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#6D3FE0] focus:bg-white"
            >
              <option value="active">Active (Listed on Customer &amp; TV Exchange)</option>
              <option value="inactive">Inactive (Hidden from new orders)</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#1E1B4B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#6D3FE0] to-[#5B2BD6] text-white text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Beverage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
