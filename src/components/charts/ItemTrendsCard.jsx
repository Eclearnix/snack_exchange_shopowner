import { useMemo, useState } from 'react';
import ProductImage from '../common/ProductImage';
import SnackSelect from '../common/SnackSelect';
import { formatINR } from '../../utils/format';

const getUnitLabel = (name = '', category = '') => {
  const hay = `${name} ${category}`.toLowerCase();
  if (hay.includes('water bottle') || hay.includes('goli soda')) return 'bottle';
  if (hay.includes('mojito') || hay.includes('planet soda') || hay.includes('exchange soda')) {
    return 'glass';
  }
  return 'pcs';
};

export default function ItemTrendsCard({ orders = [], products = [] }) {
  const [mode, setMode] = useState('most'); // 'most' | 'least'
  const [period, setPeriod] = useState('this_week'); // 'today' | 'this_week' | 'this_month' | 'all'

  const productLookup = useMemo(() => {
    const byId = new Map();
    const byName = new Map();
    for (const p of products || []) {
      if (p.productId) byId.set(String(p.productId), p);
      if (p.name) byName.set(String(p.name).trim().toLowerCase(), p);
    }
    return { byId, byName };
  }, [products]);

  const rankedItems = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const agg = new Map();

    for (const order of orders || []) {
      if (!order || order.orderStatus === 'cancelled' || !order.createdAt) continue;
      const d = new Date(order.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      if (period === 'today' && d < startOfToday) continue;
      if (period === 'this_week' && d < startOfWeek) continue;
      if (period === 'this_month' && d < startOfMonth) continue;

      for (const item of order.items || []) {
        const key = String(item.productId || item.productName || '').trim();
        if (!key) continue;
        const matched =
          productLookup.byId.get(String(item.productId)) ||
          productLookup.byName.get(String(item.productName || '').trim().toLowerCase());
        const qty = Number(item.quantity || 0);
        const rev = Number(item.lineTotal ?? Number(item.unitPrice || 0) * qty);
        const existing = agg.get(key);
        if (existing) {
          existing.quantity += qty;
          existing.revenue += rev;
        } else {
          agg.set(key, {
            key,
            name: item.productName || matched?.name || 'Item',
            image: matched?.image || '',
            unit: getUnitLabel(item.productName || matched?.name, item.category || matched?.category),
            quantity: qty,
            revenue: rev,
          });
        }
      }
    }

    const list = Array.from(agg.values());
    list.sort((a, b) =>
      mode === 'most' ? b.quantity - a.quantity || b.revenue - a.revenue : a.quantity - b.quantity || a.revenue - b.revenue
    );
    return list;
  }, [orders, period, mode, productLookup]);

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[#0F172A]">Item Trends</h2>

        <div className="w-36">
          <SnackSelect
            value={period}
            onChange={setPeriod}
            size="sm"
            searchable={false}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'this_week', label: 'This Week' },
              { value: 'this_month', label: 'This Month' },
              { value: 'all', label: 'All Time' },
            ]}
          />
        </div>
      </div>

      <div className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={() => setMode('most')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
            mode === 'most'
              ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
              : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
          }`}
        >
          Most Ordered Items
        </button>
        <button
          type="button"
          onClick={() => setMode('least')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
            mode === 'least'
              ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
              : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
          }`}
        >
          Least Ordered Items
        </button>
      </div>

      {rankedItems.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#475569] rounded-xl bg-[#FAFAFC] border border-[#E2E8F0]">
          No ordered items found for this period yet.
        </div>
      ) : (
        <div className="max-h-[340px] overflow-y-auto divide-y divide-[#E2E8F0]/80 pr-1">
          {rankedItems.map((item) => (
            <div key={item.key} className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ProductImage
                  src={item.image}
                  alt={item.name}
                  className="h-11 w-11 rounded-xl shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A] truncate">{item.name}</p>
                  <p className="text-xs font-mono text-[#475569] mt-0.5">
                    {formatINR(item.revenue)}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-base font-extrabold font-mono text-[#0F172A]">
                  {item.quantity}
                </span>
                <span className="ml-1 text-xs text-[#475569]">{item.unit}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
