import { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, BarChart3, LineChart as LineChartIcon, Minus } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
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
import { formatDemandLabel, formatINR, formatVolume } from '../../utils/format';

function getDirectionMeta(diff) {
  if (diff > 0) {
    return {
      direction: 'up',
      label: `Up +${formatINR(diff)}`,
      shortLabel: `+${formatINR(diff)}`,
      pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      Icon: ArrowUpRight,
    };
  }
  if (diff < 0) {
    return {
      direction: 'down',
      label: `Down -${formatINR(Math.abs(diff))}`,
      shortLabel: `-${formatINR(Math.abs(diff))}`,
      pillClass: 'bg-red-50 text-red-700 border-red-200',
      Icon: ArrowDownRight,
    };
  }
  return {
    direction: 'same',
    label: 'Same price',
    shortLabel: 'No change',
    pillClass: 'bg-gray-100 text-[#6B7280] border-[#E5E7EB]',
    Icon: Minus,
  };
}

function BarPriceTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  const meta = getDirectionMeta(item.changeToday);
  const Icon = meta.Icon;

  return (
    <div className="rounded-2xl bg-white border border-[#E5E7EB] px-4 py-3 shadow-xl text-xs min-w-[220px] text-[#1E1B4B] space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 font-extrabold text-sm">
          <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
          {item.name}
        </span>
        <span className="font-mono font-extrabold text-base text-[#1E1B4B]">
          {formatINR(item.currentPrice)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E5E7EB]">
        <span className="text-[#6B7280]">Today&apos;s Change:</span>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.pillClass}`}
        >
          <Icon className="h-3 w-3" />
          {meta.label}
        </span>
      </div>

      {item.startPrice != null && (
        <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
          <span>Started Today:</span>
          <span className="font-mono font-semibold text-[#1E1B4B]">
            {formatINR(item.startPrice)} → {formatINR(item.currentPrice)}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
        <span>Allowed Limit:</span>
        <span className="font-mono font-semibold text-[#1E1B4B]">
          {formatINR(item.minPrice)} – {formatINR(item.maxPrice)}
        </span>
      </div>

      {item.stockLabel && (
        <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
          <span>Soda Left / Sold:</span>
          <span className="font-mono font-semibold text-[#1E1B4B]">
            {item.stockLabel} • {item.soldCups} cups sold
          </span>
        </div>
      )}
    </div>
  );
}

function TimeSeriesTooltip({ active, payload, startPricesByName }) {
  if (!active || !payload?.length) return null;
  const fullTime = payload[0]?.payload?.fullTime || payload[0]?.payload?.time;

  return (
    <div className="rounded-2xl bg-white border border-[#E5E7EB] px-4 py-3 shadow-xl text-xs min-w-[230px] text-[#1E1B4B]">
      <p className="text-[11px] font-semibold text-[#6B7280] mb-2 pb-1.5 border-b border-[#E5E7EB]">
        Time: {fullTime}
      </p>
      <div className="space-y-1.5">
        {payload.map((entry) => {
          const val = Number(entry.value);
          const startVal = startPricesByName[entry.dataKey];
          const diff =
            Number.isFinite(val) && Number.isFinite(startVal) ? Number((val - startVal).toFixed(2)) : 0;
          const meta = getDirectionMeta(diff);
          const Icon = meta.Icon;

          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 font-bold">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.dataKey}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-extrabold text-[#1E1B4B]">{formatINR(val)}</span>
                <span
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${meta.pillClass}`}
                >
                  <Icon className="h-2.5 w-2.5" />
                  {meta.shortLabel}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function CombinedMarketChart({
  products = [],
  combinedSeries = [],
  productPerformance = [],
  liveAnalyticsStopped = false,
  height = 290,
}) {
  const [viewMode, setViewMode] = useState('bars'); // 'bars' | 'timeline'
  const [selectedDrinkName, setSelectedDrinkName] = useState('ALL');

  const perfById = useMemo(() => {
    const map = new Map();
    for (const p of productPerformance) {
      map.set(String(p.productId), p);
    }
    return map;
  }, [productPerformance]);

  const startPricesByName = useMemo(() => {
    const map = {};
    for (const product of products) {
      const firstPt = combinedSeries.find((pt) => typeof pt[product.name] === 'number');
      if (firstPt) {
        map[product.name] = Number(firstPt[product.name]);
      }
    }
    return map;
  }, [products, combinedSeries]);

  const drinkCards = useMemo(() => {
    return products.map((product, index) => {
      const pid = String(product._id || product.productId || product.name);
      const perf = perfById.get(pid);
      const color = getBeverageColor(product.name, index);
      const currentPrice = Number(perf?.currentPrice ?? product.currentPrice ?? 0);
      const minPrice = Number(perf?.minPrice ?? product.minPrice ?? currentPrice);
      const maxPrice = Number(perf?.maxPrice ?? product.maxPrice ?? currentPrice);
      const startPrice = startPricesByName[product.name];
      const changeToday =
        Number.isFinite(startPrice) && startPrice > 0
          ? Number((currentPrice - startPrice).toFixed(2))
          : Number(product.delta ?? 0);

      const range = Math.max(1, maxPrice - minPrice);
      const rangePct = Math.min(100, Math.max(0, Math.round(((currentPrice - minPrice) / range) * 100)));

      return {
        id: pid,
        name: product.name,
        color,
        currentPrice,
        minPrice,
        maxPrice,
        startPrice: Number.isFinite(startPrice) ? startPrice : null,
        changeToday,
        rangePct,
        demandState: perf?.demandState || product.demandState || 'NORMAL',
        needsSetup: Boolean(perf?.needsSetup),
        stockLabel: perf ? formatVolume(perf.availableStock, perf.servingMl) : '',
        soldCups: perf ? perf.effectivePiecesSold ?? 0 : 0,
      };
    });
  }, [products, perfById, startPricesByName]);

  const effectiveSelected = useMemo(() => {
    if (selectedDrinkName === 'ALL') return 'ALL';
    return drinkCards.some((d) => d.name === selectedDrinkName) ? selectedDrinkName : 'ALL';
  }, [drinkCards, selectedDrinkName]);

  const activeBarData = useMemo(() => {
    if (effectiveSelected === 'ALL') return drinkCards;
    return drinkCards.filter((d) => d.name === effectiveSelected);
  }, [drinkCards, effectiveSelected]);

  const activeLineProducts = useMemo(() => {
    if (effectiveSelected === 'ALL') return drinkCards;
    return drinkCards.filter((d) => d.name === effectiveSelected);
  }, [drinkCards, effectiveSelected]);

  if (!products.length || !combinedSeries.length) {
    return (
      <div
        className="flex items-center justify-center rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] text-sm text-[#6B7280]"
        style={{ height }}
      >
        Waiting for drink prices to load...
      </div>
    );
  }

  const numericValues = [];
  for (const pt of combinedSeries) {
    for (const p of activeLineProducts) {
      if (typeof pt[p.name] === 'number') {
        numericValues.push(pt[p.name]);
      }
    }
  }
  const minLineVal = numericValues.length ? Math.min(...numericValues) : 20;
  const maxLineVal = numericValues.length ? Math.max(...numericValues) : 40;
  const linePad = Math.max(1, Math.ceil((maxLineVal - minLineVal) * 0.25));

  const barPrices = activeBarData.flatMap((d) => [d.currentPrice, d.minPrice, d.maxPrice]);
  const barMin = Math.max(0, Math.floor((Math.min(...barPrices, 20) || 20) * 0.8));
  const barMax = Math.ceil((Math.max(...barPrices, 35) || 35) + 4);

  const selectedDrinkObj =
    effectiveSelected === 'ALL' ? null : drinkCards.find((d) => d.name === effectiveSelected);

  return (
    <div className="space-y-4">
      {/* 1. Easy Drink Price Cards Strip — shows every value and Up/Down change immediately */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {drinkCards.map((drink) => {
          const meta = getDirectionMeta(drink.changeToday);
          const Icon = meta.Icon;
          const isFocused = effectiveSelected === drink.name;

          return (
            <button
              key={drink.id}
              type="button"
              onClick={() =>
                setSelectedDrinkName((prev) => (prev === drink.name ? 'ALL' : drink.name))
              }
              title="Click to view only this drink on the graph"
              className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                isFocused
                  ? 'bg-[#F3EEFF] border-[#6D3FE0] ring-2 ring-[#6D3FE0]/20 shadow-sm'
                  : 'bg-[#FAFAFC] hover:bg-white border-[#E5E7EB] hover:border-[#6D3FE0]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E1B4B] truncate">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: drink.color }}
                  />
                  {drink.name}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${meta.pillClass}`}
                >
                  <Icon className="h-3 w-3" />
                  {meta.shortLabel}
                </span>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-xl font-extrabold font-mono text-[#1E1B4B]">
                  {formatINR(drink.currentPrice)}
                </span>
                <span className="text-[10px] font-semibold text-[#6B7280]">
                  {drink.needsSetup || liveAnalyticsStopped
                    ? 'Paused'
                    : formatDemandLabel(drink.demandState)}
                </span>
              </div>

              {/* Simple Low -> High meter bar */}
              <div className="mt-2 space-y-1">
                <div className="h-1.5 w-full rounded-full bg-gray-200 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${drink.rangePct}%`, backgroundColor: drink.color }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[#6B7280]">
                  <span>Low {formatINR(drink.minPrice)}</span>
                  <span>High {formatINR(drink.maxPrice)}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2. Simple Controls: Pick Drink + Easy Bars vs Time Graph */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDrinkName('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              effectiveSelected === 'ALL'
                ? 'bg-[#1E1B4B] text-white'
                : 'bg-white border border-[#E5E7EB] text-[#6B7280] hover:text-[#1E1B4B]'
            }`}
          >
            All Drinks
          </button>
          {drinkCards.map((drink) => (
            <button
              key={drink.id}
              type="button"
              onClick={() => setSelectedDrinkName(drink.name)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                effectiveSelected === drink.name
                  ? 'bg-[#6D3FE0] text-white shadow-sm'
                  : 'bg-white border border-[#E5E7EB] text-[#1E1B4B] hover:border-[#6D3FE0]/40'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{
                  backgroundColor: effectiveSelected === drink.name ? '#FFFFFF' : drink.color,
                }}
              />
              {drink.name}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center rounded-lg bg-white border border-[#E5E7EB] p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('bars')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'bars'
                ? 'bg-[#6D3FE0] text-white'
                : 'text-[#6B7280] hover:text-[#1E1B4B]'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Price Bars (Easy)</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
              viewMode === 'timeline'
                ? 'bg-[#6D3FE0] text-white'
                : 'text-[#6B7280] hover:text-[#1E1B4B]'
            }`}
          >
            <LineChartIcon className="h-3.5 w-3.5" />
            <span>Time Graph</span>
          </button>
        </div>
      </div>

      {/* 3. Visual Chart Area */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
          {viewMode === 'bars' ? (
            <span>
              <strong className="text-[#1E1B4B]">How to read:</strong> Taller bar = higher price.
              Exact Rupee (₹) price is written above each drink bar.
            </span>
          ) : (
            <span>
              <strong className="text-[#1E1B4B]">How to read:</strong> Going{' '}
              <span className="font-bold text-emerald-700">UP ↑</span> = price increased • Going{' '}
              <span className="font-bold text-red-600">DOWN ↓</span> = price decreased
            </span>
          )}
          {selectedDrinkObj && (
            <span className="font-semibold text-[#6D3FE0]">
              Showing only {selectedDrinkObj.name} (Range {formatINR(selectedDrinkObj.minPrice)} –{' '}
              {formatINR(selectedDrinkObj.maxPrice)})
            </span>
          )}
        </div>

        <div style={{ width: '100%', height }}>
          <ResponsiveContainer width="100%" height="100%">
            {viewMode === 'bars' ? (
              <BarChart
                data={activeBarData}
                margin={{ top: 26, right: 16, left: -4, bottom: 4 }}
                barCategoryGap="24%"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis
                  dataKey="name"
                  stroke="#9CA3AF"
                  tick={{ fill: '#1E1B4B', fontSize: 12, fontWeight: 700 }}
                  tickLine={false}
                />
                <YAxis
                  domain={[barMin, barMax]}
                  stroke="#9CA3AF"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip content={<BarPriceTooltip />} cursor={{ fill: '#F3EEFF', opacity: 0.45 }} />
                {selectedDrinkObj && (
                  <>
                    <ReferenceLine
                      y={selectedDrinkObj.maxPrice}
                      stroke="#EF4444"
                      strokeDasharray="4 4"
                      label={{
                        value: `Max ₹${selectedDrinkObj.maxPrice}`,
                        position: 'insideTopRight',
                        fill: '#EF4444',
                        fontSize: 11,
                      }}
                    />
                    <ReferenceLine
                      y={selectedDrinkObj.minPrice}
                      stroke="#22C55E"
                      strokeDasharray="4 4"
                      label={{
                        value: `Min ₹${selectedDrinkObj.minPrice}`,
                        position: 'insideBottomRight',
                        fill: '#16A34A',
                        fontSize: 11,
                      }}
                    />
                  </>
                )}
                <Bar dataKey="currentPrice" radius={[10, 10, 0, 0]} maxBarSize={68} isAnimationActive={false}>
                  {activeBarData.map((entry) => (
                    <Cell key={entry.id} fill={entry.color} />
                  ))}
                  <LabelList
                    dataKey="currentPrice"
                    position="top"
                    formatter={(val) => `₹${val}`}
                    style={{ fill: '#1E1B4B', fontSize: 13, fontWeight: 800 }}
                  />
                </Bar>
              </BarChart>
            ) : selectedDrinkObj ? (
              <AreaChart data={combinedSeries} margin={{ top: 14, right: 18, left: -4, bottom: 4 }}>
                <defs>
                  <linearGradient id="singleDrinkFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={selectedDrinkObj.color} stopOpacity={0.28} />
                    <stop offset="95%" stopColor={selectedDrinkObj.color} stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="time"
                  stroke="#9CA3AF"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  domain={[
                    Math.max(0, Math.min(minLineVal, selectedDrinkObj.minPrice) - linePad),
                    Math.max(maxLineVal, selectedDrinkObj.maxPrice) + linePad,
                  ]}
                  stroke="#9CA3AF"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  content={<TimeSeriesTooltip startPricesByName={startPricesByName} />}
                  cursor={{ stroke: '#6D3FE0', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                <ReferenceLine
                  y={selectedDrinkObj.minPrice}
                  stroke="#22C55E"
                  strokeDasharray="4 4"
                  label={{
                    value: `Lowest ₹${selectedDrinkObj.minPrice}`,
                    position: 'insideBottomLeft',
                    fill: '#16A34A',
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  y={selectedDrinkObj.maxPrice}
                  stroke="#EF4444"
                  strokeDasharray="4 4"
                  label={{
                    value: `Highest ₹${selectedDrinkObj.maxPrice}`,
                    position: 'insideTopLeft',
                    fill: '#EF4444',
                    fontSize: 11,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={selectedDrinkObj.name}
                  stroke={selectedDrinkObj.color}
                  strokeWidth={3.5}
                  fill="url(#singleDrinkFill)"
                  dot={{ r: 4, fill: selectedDrinkObj.color, stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  activeDot={{ r: 6.5, strokeWidth: 2, stroke: '#FFFFFF', fill: selectedDrinkObj.color }}
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <LineChart data={combinedSeries} margin={{ top: 10, right: 16, left: -4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="time"
                  stroke="#9CA3AF"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  domain={[Math.max(0, minLineVal - linePad), maxLineVal + linePad]}
                  stroke="#9CA3AF"
                  tick={{ fill: '#6B7280', fontSize: 11 }}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  content={<TimeSeriesTooltip startPricesByName={startPricesByName} />}
                  cursor={{ stroke: '#6D3FE0', strokeWidth: 1, strokeDasharray: '4 4' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} iconType="circle" />
                {activeLineProducts.map((product) => (
                  <Line
                    key={product.id}
                    type="monotone"
                    dataKey={product.name}
                    stroke={product.color}
                    strokeWidth={3}
                    dot={{ r: 3.5, fill: product.color, stroke: '#FFFFFF', strokeWidth: 1.2 }}
                    activeDot={{ r: 6, strokeWidth: 2, stroke: '#FFFFFF', fill: product.color }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* 4. Plain-English Key */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <ArrowUpRight className="h-3.5 w-3.5" />
            Price went up (Busy sales)
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-red-600">
            <ArrowDownRight className="h-3.5 w-3.5" />
            Price went down (Slow sales)
          </span>
        </div>
        <span>Tap any drink box above to focus on just one drink.</span>
      </div>
    </div>
  );
}
