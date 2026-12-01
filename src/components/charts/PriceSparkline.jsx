import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { formatINR, formatPriceChangeLabel, formatShortTime } from '../../utils/format';

function SparkTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  return (
    <div className="rounded-lg bg-white border border-[#E5E7EB] px-2.5 py-1.5 shadow-md text-[11px] text-[#1E1B4B]">
      <p className="font-mono font-bold">{formatINR(pt.newPrice)}</p>
      <p className="text-[#6B7280]">
        {formatPriceChangeLabel(pt.changeType)} • {formatShortTime(pt.createdAt)}
      </p>
    </div>
  );
}

export default function PriceSparkline({ history = [], color = '#6D3FE0', minPrice, maxPrice }) {
  if (!history.length) {
    return (
      <div className="h-20 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] flex items-center justify-center text-[11px] text-[#6B7280]">
        No price movements yet
      </div>
    );
  }

  const gradId = `spark-${color.replace('#', '')}-${history.length}`;
  const prices = history.map((h) => h.newPrice);
  const low = Math.min(...prices, minPrice ?? Infinity);
  const high = Math.max(...prices, maxPrice ?? -Infinity);

  return (
    <div className="h-20 w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-1 pt-1">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={history} margin={{ top: 4, right: 4, left: 4, bottom: 2 }}>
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
            strokeWidth={2}
            fill={`url(#${gradId})`}
            dot={{ r: 2, fill: color }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
