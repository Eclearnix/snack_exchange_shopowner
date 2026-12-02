import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { formatINR, formatPriceChangeLabel, formatShortTime } from '../../utils/format';

function SparkTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  const prev = Number(pt.previousPrice);
  const next = Number(pt.newPrice);
  const delta = Number.isFinite(prev) && Number.isFinite(next) ? Number((next - prev).toFixed(2)) : Number(pt.delta || 0);

  return (
    <div className="rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 shadow-lg text-xs text-[#1E1B4B] space-y-0.5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-mono font-extrabold text-sm">{formatINR(pt.newPrice)}</span>
        {delta !== 0 && (
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
              delta > 0
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {delta > 0 ? `▲ Up +${formatINR(delta)}` : `▼ Down -${formatINR(Math.abs(delta))}`}
          </span>
        )}
      </div>
      <p className="text-[11px] font-medium text-[#6B7280]">
        {formatPriceChangeLabel(pt.changeType)} • {formatShortTime(pt.createdAt)}
      </p>
    </div>
  );
}

export default function PriceSparkline({ history = [], color = '#6D3FE0', minPrice, maxPrice }) {
  if (!history.length) {
    return (
      <div className="h-24 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] flex items-center justify-center text-xs text-[#6B7280]">
        No price movements yet today
      </div>
    );
  }

  const gradId = `spark-${color.replace('#', '')}-${history.length}`;
  const prices = history.map((h) => Number(h.newPrice)).filter(Number.isFinite);
  const low = Math.min(...prices, minPrice ?? Infinity);
  const high = Math.max(...prices, maxPrice ?? -Infinity);
  const firstPrice = prices[0];
  const lastPrice = prices[prices.length - 1];
  const netDiff =
    Number.isFinite(firstPrice) && Number.isFinite(lastPrice)
      ? Number((lastPrice - firstPrice).toFixed(2))
      : 0;

  return (
    <div className="rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] p-2 space-y-1">
      <div className="flex items-center justify-between text-[10px] font-semibold text-[#6B7280] px-1">
        <span>
          Lowest: <strong className="font-mono text-[#1E1B4B]">{formatINR(low)}</strong>
        </span>
        {netDiff !== 0 ? (
          <span className={netDiff > 0 ? 'font-bold text-emerald-700' : 'font-bold text-red-600'}>
            {netDiff > 0 ? `▲ Went Up +${formatINR(netDiff)}` : `▼ Went Down -${formatINR(Math.abs(netDiff))}`}
          </span>
        ) : (
          <span>No change yet</span>
        )}
        <span>
          Highest: <strong className="font-mono text-[#1E1B4B]">{formatINR(high)}</strong>
        </span>
      </div>

      <div className="h-16 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={history} margin={{ top: 4, right: 6, left: 6, bottom: 2 }}>
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.28} />
                <stop offset="95%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <YAxis hide domain={[Math.max(0, low - 1), high + 1]} />
            <Tooltip content={<SparkTooltip />} />
            <Area
              type="monotone"
              dataKey="newPrice"
              stroke={color}
              strokeWidth={2.5}
              fill={`url(#${gradId})`}
              dot={{ r: 2.5, fill: color }}
              activeDot={{ r: 5, fill: color, stroke: '#FFFFFF', strokeWidth: 1.5 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
