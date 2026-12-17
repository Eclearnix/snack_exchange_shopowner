import { useMemo, useState } from 'react';
import { formatINR } from '../../utils/format';

const DAYS = [
  { short: 'Sun', full: 'Sunday' },
  { short: 'Mon', full: 'Monday' },
  { short: 'Tue', full: 'Tuesday' },
  { short: 'Wed', full: 'Wednesday' },
  { short: 'Thu', full: 'Thursday' },
  { short: 'Fri', full: 'Friday' },
  { short: 'Sat', full: 'Saturday' },
];

// 24 hours starting at 06:00 -> 05:00 (matches Zoho POS Order Trends)
const HOURS = Array.from({ length: 24 }, (_, idx) => (idx + 6) % 24);

const formatHourLabel = (h) => String(h).padStart(2, '0');

const formatHourWindow = (h) => {
  const fmt = (hr) => {
    const period = hr >= 12 ? 'PM' : 'AM';
    const hour12 = hr % 12 === 0 ? 12 : hr % 12;
    return `${hour12}:00 ${period}`;
  };
  return `${fmt(h)} - ${fmt((h + 1) % 24)}`;
};

const getCellColor = (value, maxValue) => {
  if (!value || value <= 0 || !maxValue || maxValue <= 0) {
    return '#F1F5F9';
  }
  const ratio = value / maxValue;
  if (ratio <= 0.18) return '#D1FAE5';
  if (ratio <= 0.38) return '#6EE7B7';
  if (ratio <= 0.62) return '#34D399';
  if (ratio <= 0.82) return '#10B981';
  return '#047857';
};

export default function OrderTrendsHeatmap({ orders = [] }) {
  const [metric, setMetric] = useState('count'); // 'count' | 'value'
  const [channel, setChannel] = useState('all'); // 'all' | 'walk_in' | 'online_delivery'
  const [period, setPeriod] = useState('today'); // 'today' | 'this_week' | 'this_month' | 'last_30' | 'all'
  const [compareWithinDay, setCompareWithinDay] = useState(false);
  const [hovered, setHovered] = useState(null); // { dayIdx, hour, x, y }

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() - now.getDay());
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    return (orders || []).filter((o) => {
      if (!o || o.orderStatus === 'cancelled') return false;
      const mode = String(o.fulfillmentMode || 'walk_in').toLowerCase();
      if (channel === 'walk_in' && mode === 'online_delivery') return false;
      if (channel === 'online_delivery' && mode !== 'online_delivery') return false;
      if (!o.createdAt) return false;
      const d = new Date(o.createdAt);
      if (Number.isNaN(d.getTime())) return false;
      if (period === 'today') return d >= startOfToday;
      if (period === 'this_month') return d >= startOfMonth;
      if (period === 'this_week') return d >= startOfWeek;
      if (period === 'last_30') return d >= thirtyDaysAgo;
      return true;
    });
  }, [orders, channel, period]);

  const { matrix, globalMax, rowMaxes } = useMemo(() => {
    const grid = Array.from({ length: 7 }, () =>
      Array.from({ length: 24 }, () => ({ count: 0, value: 0 }))
    );

    for (const order of filteredOrders) {
      const d = new Date(order.createdAt);
      const dayIdx = d.getDay();
      const hour = d.getHours();
      grid[dayIdx][hour].count += 1;
      grid[dayIdx][hour].value += Number(order.totalAmount || 0);
    }

    let gMax = 0;
    const rMaxes = Array.from({ length: 7 }, () => 0);
    for (let d = 0; d < 7; d += 1) {
      for (let h = 0; h < 24; h += 1) {
        const val = metric === 'value' ? grid[d][h].value : grid[d][h].count;
        if (val > gMax) gMax = val;
        if (val > rMaxes[d]) rMaxes[d] = val;
      }
    }

    return { matrix: grid, globalMax: gMax, rowMaxes: rMaxes };
  }, [filteredOrders, metric]);

  const hoveredCell = hovered ? matrix[hovered.dayIdx]?.[hovered.hour] : null;

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-sm space-y-4">
      {/* Top Header & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-bold text-[#0F172A]">Order Trends</h2>
          <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-[11px] font-bold">
            Live ({filteredOrders.length} orders)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#475569] font-medium">Sales Channel:</span>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2 font-bold text-[#047857] focus:outline-none focus:border-[#047857] cursor-pointer"
            >
              <option value="all">All</option>
              <option value="walk_in">Walk-in</option>
              <option value="online_delivery">Online Delivery</option>
            </select>
          </div>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="h-8 rounded-lg bg-[#FAFAFC] border border-[#E2E8F0] px-2.5 font-bold text-[#0F172A] focus:outline-none focus:border-[#047857] cursor-pointer"
          >
            <option value="today">Today</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
            <option value="last_30">Last 30 Days</option>
            <option value="all">All Time</option>
          </select>
        </div>
      </div>

      {/* Metric Toggle + Compare Within Day */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMetric('count')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
              metric === 'count'
                ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
                : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
            }`}
          >
            Order Count
          </button>
          <button
            type="button"
            onClick={() => setMetric('value')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
              metric === 'value'
                ? 'bg-[#047857] text-white border-[#047857] shadow-sm'
                : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#047857]/40'
            }`}
          >
            Order Value
          </button>
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[#475569] cursor-pointer select-none">
          <span className="border-b border-dashed border-[#CBD5E1]">Compare within day</span>
          <button
            type="button"
            role="switch"
            aria-checked={compareWithinDay}
            onClick={() => setCompareWithinDay((v) => !v)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
              compareWithinDay ? 'bg-[#047857]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                compareWithinDay ? 'translate-x-4.5' : 'translate-x-1'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Heatmap Matrix */}
      <div className="relative overflow-x-auto pb-1">
        <div className="min-w-[720px] space-y-1.5">
          {DAYS.map((day, dayIdx) => (
            <div key={day.short} className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-1">
              <span className="text-[11px] font-medium text-[#475569] text-right pr-2">
                {day.short}
              </span>
              {HOURS.map((hour) => {
                const cell = matrix[dayIdx][hour];
                const val = metric === 'value' ? cell.value : cell.count;
                const denom = compareWithinDay ? rowMaxes[dayIdx] : globalMax;
                const bg = getCellColor(val, denom);
                const isSelected = hovered?.dayIdx === dayIdx && hovered?.hour === hour;

                return (
                  <button
                    key={hour}
                    type="button"
                    onMouseEnter={(e) =>
                      setHovered({ dayIdx, hour, x: e.clientX, y: e.clientY })
                    }
                    onMouseMove={(e) =>
                      setHovered({ dayIdx, hour, x: e.clientX, y: e.clientY })
                    }
                    onMouseLeave={() => setHovered(null)}
                    onClick={(e) =>
                      setHovered({ dayIdx, hour, x: e.clientX, y: e.clientY })
                    }
                    aria-label={`${day.full} ${formatHourWindow(hour)}: ${cell.count} orders`}
                    style={{ backgroundColor: bg }}
                    className={`h-7 rounded-[4px] transition-all cursor-pointer ${
                      isSelected ? 'ring-2 ring-[#047857] scale-105 z-10' : 'hover:ring-1 hover:ring-[#047857]/60'
                    }`}
                  />
                );
              })}
            </div>
          ))}

          {/* X-Axis Hour Labels */}
          <div className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] items-center gap-1 pt-1">
            <span />
            {HOURS.map((hour) => (
              <span
                key={hour}
                className="text-[10px] font-mono font-medium text-[#475569] text-center"
              >
                {formatHourLabel(hour)}
              </span>
            ))}
          </div>

          <p className="text-center text-[11px] text-[#475569] pt-1">Time (24 Hours)</p>
        </div>

        {/* Floating Tooltip Near Mouse Pointer */}
        {hovered && hoveredCell && (
          <div
            style={{
              left:
                typeof window !== 'undefined'
                  ? Math.min(window.innerWidth - 190, Math.max(12, hovered.x + 14))
                  : hovered.x + 14,
              top: Math.max(12, hovered.y - 84),
            }}
            className="fixed z-50 pointer-events-none inline-flex flex-col rounded-xl bg-[#0F172A] text-white px-3.5 py-2.5 shadow-xl text-xs"
          >
            <span className="font-bold">{formatHourWindow(hovered.hour)}</span>
            <span className="text-slate-300 text-[11px]">{DAYS[hovered.dayIdx].full}</span>
            <span className="mt-1 font-mono font-bold text-[#6EE7B7]">
              {metric === 'value'
                ? `Order Value: ${formatINR(hoveredCell.value)}`
                : `Orders: ${hoveredCell.count}`}
            </span>
          </div>
        )}
      </div>

      {/* Color Scale Legend */}
      <div className="flex items-center gap-3 pt-1">
        <span className="text-[11px] font-bold text-[#0F172A] shrink-0">
          {metric === 'value' ? 'Low Order Value' : 'Low Order Count'}
        </span>
        <div
          className="h-2 flex-1 rounded-full"
          style={{
            background: 'linear-gradient(90deg, #ECFDF5 0%, #6EE7B7 35%, #10B981 70%, #047857 100%)',
          }}
        />
        <span className="text-[11px] font-bold text-[#0F172A] shrink-0">
          {metric === 'value' ? 'High Order Value' : 'High Order Count'}
        </span>
      </div>
    </div>
  );
}
