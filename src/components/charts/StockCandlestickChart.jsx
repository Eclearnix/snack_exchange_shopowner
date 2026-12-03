import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatINR } from '../../utils/format';

export const buildCandleSeries = (history = [], fallbackPrice = 25) => {
  const source =
    history.length >= 2
      ? history
      : [
          {
            previousPrice: fallbackPrice,
            newPrice: fallbackPrice,
            changeType: 'INITIAL',
            reason: 'Opening price',
            createdAt: new Date(Date.now() - 120000).toISOString(),
          },
          {
            previousPrice: fallbackPrice,
            newPrice: fallbackPrice,
            changeType: 'LIVE',
            reason: 'Current price',
            createdAt: new Date().toISOString(),
          },
        ];

  return source.map((entry, idx) => {
    const open = Number(entry.previousPrice ?? entry.newPrice ?? fallbackPrice);
    const close = Number(entry.newPrice ?? fallbackPrice);
    const isUp = close >= open;
    const bodyLow = Math.min(open, close);
    const bodyHigh = Math.max(open, close);
    const high = bodyHigh + (isUp ? 0.35 : 0.2);
    const low = Math.max(1, bodyLow - (isUp ? 0.2 : 0.35));

    const slice3 = source.slice(Math.max(0, idx - 2), idx + 1);
    const maFast =
      slice3.reduce((s, e) => s + Number(e.newPrice ?? fallbackPrice), 0) / slice3.length;

    const slice6 = source.slice(Math.max(0, idx - 5), idx + 1);
    const maSlow =
      slice6.reduce((s, e) => s + Number(e.newPrice ?? fallbackPrice), 0) / slice6.length;

    const delta = Math.abs(close - open);
    const volume = Math.max(2, Math.round(delta * 8 + (idx % 3) * 3 + 4));

    const dt = new Date(entry.createdAt || Date.now());
    return {
      time: dt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      fullTime: dt.toLocaleString('en-IN'),
      open,
      close,
      high: Math.round(high * 100) / 100,
      low: Math.round(low * 100) / 100,
      candleRange: [low, high],
      isUp,
      maFast: Math.round(maFast * 100) / 100,
      maSlow: Math.round(maSlow * 100) / 100,
      volume,
      changeType: entry.changeType || 'MARKET',
      reason: entry.reason || '',
    };
  });
};

function CandlestickShape(props) {
  const { x, y, width, height, payload } = props;
  if (!payload || width <= 0 || height <= 0) return null;

  const { open, close, high, low, isUp } = payload;
  const totalSpan = Math.max(high - low, 0.001);
  const scaleY = (val) => y + ((high - val) / totalSpan) * height;

  const yOpen = scaleY(open);
  const yClose = scaleY(close);
  const bodyTop = Math.min(yOpen, yClose);
  const bodyHeight = Math.max(3, Math.abs(yClose - yOpen));
  const centerX = x + width / 2;
  const candleWidth = Math.max(5, Math.min(14, width * 0.65));
  const color = isUp ? '#22C55E' : '#EF4444';

  return (
    <g>
      <line x1={centerX} y1={y} x2={centerX} y2={y + height} stroke={color} strokeWidth={1.6} />
      <rect
        x={centerX - candleWidth / 2}
        y={bodyTop}
        width={candleWidth}
        height={bodyHeight}
        fill={color}
        rx={1}
      />
    </g>
  );
}

function CandleTooltip({ active, payload, isDay }) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  const diff = Math.round((d.close - d.open) * 100) / 100;

  return (
    <div
      className={`rounded-lg border px-3 py-2 text-[11px] shadow-2xl ${
        isDay
          ? 'bg-white border-[#E5E7EB] text-[#1E1B4B]'
          : 'bg-[#0B121E]/95 border-slate-700 text-slate-100'
      }`}
    >
      <p className={`mb-1 ${isDay ? 'text-[#6B7280]' : 'text-slate-400'}`}>{d.fullTime}</p>
      <div className="flex items-center justify-between gap-4 font-mono">
        <span>Before: {formatINR(d.open)}</span>
        <span className={d.isUp ? 'text-[#22C55E] font-bold' : 'text-[#EF4444] font-bold'}>
          After: {formatINR(d.close)}
        </span>
      </div>
      <p className={`mt-0.5 font-semibold ${d.isUp ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
        {diff > 0
          ? `▲ Went Up +${formatINR(diff)}`
          : diff < 0
            ? `▼ Dropped -${formatINR(Math.abs(diff))}`
            : 'No Change'}
      </p>
      {d.reason && (
        <p className={`mt-1 max-w-[200px] ${isDay ? 'text-[#6D3FE0]' : 'text-sky-300'}`}>
          {d.reason}
        </p>
      )}
    </div>
  );
}

export default function StockCandlestickChart({
  title,
  history = [],
  currentPrice = 25,
  height = 280,
  showVolume = true,
  accentColor = '#38BDF8',
  theme = 'night',
}) {
  const isDay = theme === 'day';
  const data = buildCandleSeries(history, currentPrice);
  const lows = data.map((d) => d.low);
  const highs = data.map((d) => d.high);
  const minVal = Math.min(...lows);
  const maxVal = Math.max(...highs);
  const pad = Math.max(0.8, (maxVal - minVal) * 0.2);

  const latest = data[data.length - 1];
  const first = data[0];
  const netDelta = Math.round((latest.close - first.open) * 100) / 100;
  const isPositive = netDelta >= 0;

  const mainHeight = showVolume ? Math.round(height * 0.68) : height;
  const volHeight = showVolume ? Math.max(56, height - mainHeight - 18) : 0;

  return (
    <div
      className={`flex flex-col h-full border rounded-xl p-3 transition-colors ${
        isDay
          ? 'bg-white border-[#E5E7EB] shadow-sm'
          : 'bg-[#0B1320] border-slate-800/90'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-2">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 font-bold text-xs ${
              isDay ? 'text-[#1E1B4B]' : 'text-slate-100'
            }`}
          >
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: accentColor }}
            />
            {title}
          </span>
          <span className={`font-mono ${isDay ? 'text-[#6B7280]' : 'text-slate-400'}`}>
            Start{' '}
            <strong className={isDay ? 'text-[#1E1B4B]' : 'text-slate-200'}>
              {formatINR(first.open)}
            </strong>
          </span>
          <span className={`font-mono ${isDay ? 'text-[#6B7280]' : 'text-slate-400'}`}>
            Low{' '}
            <strong className={isDay ? 'text-emerald-700' : 'text-[#22C55E]'}>
              {formatINR(Math.min(...data.map((d) => d.close)))}
            </strong>
          </span>
          <span className={`font-mono ${isDay ? 'text-[#6B7280]' : 'text-slate-400'}`}>
            High{' '}
            <strong className={isDay ? 'text-red-600' : 'text-[#EF4444]'}>
              {formatINR(Math.max(...data.map((d) => d.close)))}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono">
          <span className={`text-xs font-extrabold ${isDay ? 'text-[#1E1B4B]' : 'text-white'}`}>
            Now: {formatINR(latest.close)}
          </span>
          <span
            className={`px-2 py-0.5 rounded font-bold ${
              netDelta > 0
                ? isDay
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-[#22C55E]/15 text-[#22C55E]'
                : netDelta < 0
                  ? isDay
                    ? 'bg-red-100 text-red-700'
                    : 'bg-[#EF4444]/15 text-[#EF4444]'
                  : isDay
                    ? 'bg-gray-100 text-[#4B5563]'
                    : 'bg-slate-800 text-slate-300'
            }`}
          >
            {netDelta > 0
              ? `▲ +${formatINR(netDelta)}`
              : netDelta < 0
                ? `▼ -${formatINR(Math.abs(netDelta))}`
                : 'Same'}
          </span>
        </div>
      </div>

      <div style={{ width: '100%', height: mainHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 6, right: 4, left: -12, bottom: 0 }}>
            <CartesianGrid stroke={isDay ? '#E5E7EB' : '#172235'} strokeDasharray="3 3" />
            <XAxis
              dataKey="time"
              hide={showVolume}
              stroke={isDay ? '#9CA3AF' : '#475569'}
              tick={{ fill: isDay ? '#6B7280' : '#64748B', fontSize: 10 }}
              tickLine={false}
            />
            <YAxis
              orientation="right"
              domain={[Math.max(0, minVal - pad), maxVal + pad]}
              stroke={isDay ? '#D1D5DB' : '#334155'}
              tick={{ fill: isDay ? '#6B7280' : '#94A3B8', fontSize: 10 }}
              tickLine={false}
              tickFormatter={(v) => `₹${v.toFixed(0)}`}
              width={44}
            />
            <Tooltip content={<CandleTooltip isDay={isDay} />} />
            <ReferenceLine
              y={latest.close}
              stroke={isPositive ? '#22C55E' : '#EF4444'}
              strokeDasharray="3 3"
            />
            <Bar
              dataKey="candleRange"
              shape={<CandlestickShape />}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="maFast"
              stroke={accentColor}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="maSlow"
              stroke="#EAB308"
              strokeWidth={1.4}
              dot={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {showVolume && (
        <div
          className={`mt-1.5 pt-1 border-t ${isDay ? 'border-[#E5E7EB]' : 'border-slate-800/80'}`}
          style={{ width: '100%', height: volHeight }}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 2, right: 4, left: -12, bottom: 0 }}>
              <CartesianGrid
                stroke={isDay ? '#E5E7EB' : '#172235'}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="time"
                stroke={isDay ? '#9CA3AF' : '#475569'}
                tick={{ fill: isDay ? '#6B7280' : '#64748B', fontSize: 10 }}
                tickLine={false}
              />
              <YAxis orientation="right" hide width={44} />
              <Tooltip content={<CandleTooltip isDay={isDay} />} />
              <Bar dataKey="volume" radius={[2, 2, 0, 0]} isAnimationActive={false}>
                {data.map((entry, idx) => (
                  <Cell
                    key={`vol-${idx}`}
                    fill={entry.isUp ? '#22C55E' : '#EF4444'}
                    fillOpacity={0.65}
                  />
                ))}
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
