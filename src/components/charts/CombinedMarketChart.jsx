import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getBeverageColor } from '../../utils/beverageColors';
import { formatINR } from '../../utils/format';

function CombinedTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const fullTime = payload[0]?.payload?.fullTime;

  return (
    <div className="rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2.5 shadow-xl text-xs min-w-[190px] text-[#1E1B4B]">
      <p className="text-[11px] text-[#6B7280] mb-2">{fullTime}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 font-semibold">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.dataKey}
            </span>
            <span className="font-mono font-bold">{formatINR(entry.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CombinedMarketChart({
  products = [],
  combinedSeries = [],
  height = 310,
}) {
  if (!products.length || !combinedSeries.length) {
    return (
      <div
        className="flex items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-sm text-[#6B7280]"
        style={{ height }}
      >
        Waiting for live drink price history...
      </div>
    );
  }

  const numericValues = [];
  for (const pt of combinedSeries) {
    for (const p of products) {
      if (typeof pt[p.name] === 'number') {
        numericValues.push(pt[p.name]);
      }
    }
  }
  const minVal = numericValues.length ? Math.min(...numericValues) : 25;
  const maxVal = numericValues.length ? Math.max(...numericValues) : 35;
  const pad = Math.max(1, Math.ceil((maxVal - minVal) * 0.25));

  return (
    <div className="space-y-2">
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={combinedSeries} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
            <XAxis
              dataKey="time"
              stroke="#9CA3AF"
              tick={{ fill: '#6B7280', fontSize: 11 }}
              tickLine={false}
            />
            <YAxis
              domain={[Math.max(0, minVal - pad), maxVal + pad]}
              stroke="#9CA3AF"
              tick={{ fill: '#6B7280', fontSize: 11 }}
              tickLine={false}
              tickFormatter={(v) => `₹${v}`}
            />
            <Tooltip
              content={<CombinedTooltip />}
              cursor={{ stroke: '#6D3FE0', strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" />
            <ReferenceLine y={minVal} stroke="#CBD5E1" strokeDasharray="4 4" />
            {products.map((product, index) => {
              const color = getBeverageColor(product.name, index);
              return (
                <Line
                  key={product._id || product.productId || product.name}
                  type="linear"
                  dataKey={product.name}
                  stroke={color}
                  strokeWidth={3}
                  dot={{ r: 3.5, fill: color, stroke: '#FFFFFF', strokeWidth: 1.2 }}
                  activeDot={{ r: 6, strokeWidth: 2, stroke: '#FFFFFF', fill: color }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[11px] text-[#6B7280]">
        Live exchange price lines across all active beverages in Rupees (₹). Updates immediately on
        orders, stock shifts, and manual price breaks.
      </p>
    </div>
  );
}
