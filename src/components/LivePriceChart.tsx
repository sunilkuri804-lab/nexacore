import { Activity, ExternalLink, LineChart } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatTokenPrice } from '../utils/securityEngine';

export interface PricePoint {
  timeLabel: string;
  price: number;
}

interface LivePriceChartProps {
  symbol: string;
  chainLabel: string;
  entryPrice: number;
  currentPrice: number;
  takeProfitPct?: number;
  stopLossPrice?: number;
  stopLossLabel?: string;
  priceSeries?: PricePoint[];
  dexChainId?: string;
  pairAddress?: string;
  compact?: boolean;
}

function mapToDexScreenerSlug(chain: string): string {
  const lower = chain.toLowerCase();
  if (lower.includes('solana')) return 'solana';
  if (lower.includes('bsc') || lower.includes('bnb')) return 'bsc';
  if (lower.includes('base')) return 'base';
  if (lower.includes('arb')) return 'arbitrum';
  if (lower.includes('poly')) return 'polygon';
  return 'ethereum';
}

function generateDeterministicCurve(entry: number, current: number, pointsCount = 28): PricePoint[] {
  const safeEntry = entry > 0 ? entry : 0.0001;
  const safeCurrent = current > 0 ? current : safeEntry;
  const now = Date.now();
  const points: PricePoint[] = [];

  for (let i = 0; i < pointsCount; i++) {
    const progress = i / (pointsCount - 1);
    const t = new Date(now - (pointsCount - 1 - i) * 300_000);
    const timeLabel = t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (i < 6) {
      // Pre-entry consolidation leading into entry
      const wave = Math.sin(i * 1.15) * 0.018;
      const p = safeEntry * (0.97 + progress * 0.06 + wave);
      points.push({ timeLabel, price: Math.max(safeEntry * 0.85, p) });
    } else if (i === 6) {
      // Exact Entry / Buy Point
      points.push({ timeLabel, price: safeEntry });
    } else {
      const postProgress = (i - 6) / (pointsCount - 1 - 6);
      const wave = Math.sin(i * 0.85) * 0.015 + Math.cos(i * 0.45) * 0.008;
      const trendPrice = safeEntry + (safeCurrent - safeEntry) * postProgress;
      const p = i === pointsCount - 1 ? safeCurrent : trendPrice * (1 + wave);
      points.push({ timeLabel, price: Math.max(safeEntry * 0.82, p) });
    }
  }

  return points;
}

export default function LivePriceChart({
  symbol,
  chainLabel,
  entryPrice,
  currentPrice,
  takeProfitPct = 20,
  stopLossPrice,
  stopLossLabel = 'Break-Even',
  priceSeries,
  dexChainId,
  pairAddress,
  compact = false,
}: LivePriceChartProps) {
  const [chartMode, setChartMode] = useState<'ai_markers' | 'dex_embed'>('ai_markers');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const safeEntry = entryPrice > 0 ? entryPrice : 0.0001;
  const safeCurrent = currentPrice > 0 ? currentPrice : safeEntry;
  const targetSellPrice = safeEntry * (1 + takeProfitPct / 100);
  const effectiveStopLoss = stopLossPrice && stopLossPrice > 0 ? stopLossPrice : safeEntry;

  const series = useMemo(() => {
    if (priceSeries && priceSeries.length >= 6) return priceSeries;
    return generateDeterministicCurve(safeEntry, safeCurrent);
  }, [priceSeries, safeEntry, safeCurrent]);

  const entryIndex = Math.min(6, Math.max(0, Math.floor(series.length * 0.22)));

  // SVG coordinate space
  const width = 680;
  const height = compact ? 200 : 240;
  const padLeft = 14;
  const padRight = 104;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues = [
    ...series.map((d) => d.price),
    safeEntry,
    targetSellPrice,
    effectiveStopLoss * 0.96,
  ];
  const minVal = Math.min(...allValues) * 0.985;
  const maxVal = Math.max(...allValues) * 1.02;
  const span = Math.max(maxVal - minVal, safeEntry * 0.05);

  const getX = (idx: number) =>
    padLeft + (idx / Math.max(1, series.length - 1)) * plotW;

  const getY = (price: number) =>
    padTop + ((maxVal - price) / span) * plotH;

  const linePath = series
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)} ${getY(pt.price).toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${getX(series.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const entryX = getX(entryIndex);
  const entryY = getY(safeEntry);
  const tpY = getY(targetSellPrice);
  const slY = getY(effectiveStopLoss);
  const lastX = getX(series.length - 1);
  const lastY = getY(safeCurrent);

  const pnlPct = ((safeCurrent - safeEntry) / safeEntry) * 100;
  const isPositive = pnlPct >= 0;

  const activePoint = hoverIdx !== null ? series[hoverIdx] : series[series.length - 1];
  const activePnlPct = ((activePoint.price - safeEntry) / safeEntry) * 100;

  const canShowDexEmbed = Boolean(dexChainId && pairAddress && pairAddress.length > 8);
  const dexEmbedUrl = canShowDexEmbed
    ? `https://dexscreener.com/${mapToDexScreenerSlug(dexChainId!)}/${encodeURIComponent(
        pairAddress!
      )}?embed=1&theme=dark&trades=0&info=0`
    : '';

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#060A12] p-4 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <LineChart className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-sm font-bold text-white">
            {symbol}/USD Live Price &amp; Trade Targets
          </span>
          <span className="font-mono text-[11px] text-slate-400">({chainLabel})</span>
          <span
            className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
              isPositive
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
            }`}
          >
            {isPositive ? '+' : ''}
            {pnlPct.toFixed(2)}% vs Entry
          </span>
        </div>

        {canShowDexEmbed && (
          <div className="inline-flex rounded-lg border border-slate-800 bg-[#0A111D] p-0.5 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setChartMode('ai_markers')}
              className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                chartMode === 'ai_markers'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              AI Target Chart
            </button>
            <button
              type="button"
              onClick={() => setChartMode('dex_embed')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                chartMode === 'dex_embed'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              DexScreener Live
            </button>
          </div>
        )}
      </div>

      {/* Explicit Buy / Target Sell / Trailing Stop Marker Legend */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 font-mono text-[11px] tabular-nums">
        <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-2.5 py-1.5">
          <span className="text-cyan-300 font-semibold">🟢 Entry / Buy Price</span>
          <span className="font-bold text-white">{formatTokenPrice(safeEntry)}</span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1.5">
          <span className="text-emerald-300 font-semibold">🎯 Take-Profit (+{takeProfitPct}%)</span>
          <span className="font-bold text-emerald-300">{formatTokenPrice(targetSellPrice)}</span>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-950/20 px-2.5 py-1.5">
          <span className="text-amber-300 font-semibold">🛡️ Stop-Loss ({stopLossLabel})</span>
          <span className="font-bold text-amber-300">{formatTokenPrice(effectiveStopLoss)}</span>
        </div>
      </div>

      {/* Chart Canvas or DexScreener Live Embed */}
      {chartMode === 'dex_embed' && canShowDexEmbed ? (
        <div className="space-y-2">
          <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#05080F]">
            <iframe
              src={dexEmbedUrl}
              title={`${symbol} DexScreener Live Chart`}
              className="h-[340px] w-full border-0"
              loading="lazy"
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>Embedded DexScreener dark chart · {pairAddress}</span>
            <a
              href={`https://dexscreener.com/${mapToDexScreenerSlug(dexChainId!)}/${pairAddress}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
            >
              Open Full Pool <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      ) : (
        <div className="relative rounded-lg border border-slate-800/80 bg-[#04070D] p-2">
          {/* Live Hover / Spot Readout Bar */}
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1 font-mono text-[11px] tabular-nums">
            <div className="flex items-center gap-1.5 text-slate-300">
              <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>
                {hoverIdx !== null ? `Tick ${activePoint.timeLabel}` : 'Live Spot'}:{' '}
                <strong className="text-white">{formatTokenPrice(activePoint.price)}</strong>
              </span>
            </div>
            <span className={activePnlPct >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
              {activePnlPct >= 0 ? '+' : ''}
              {activePnlPct.toFixed(2)}% from Buy
            </span>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto select-none overflow-visible"
            role="img"
            aria-label={`${symbol} interactive price chart with entry, take-profit, and stop-loss markers`}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={`area-${symbol.replace(/[^a-zA-Z0-9]/g, '')}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isPositive ? '#10B981' : '#06B6D4'} stopOpacity="0.32" />
                <stop offset="100%" stopColor={isPositive ? '#10B981' : '#06B6D4'} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal background gridlines */}
            {[0.2, 0.5, 0.8].map((ratio) => {
              const y = padTop + plotH * ratio;
              return (
                <line
                  key={ratio}
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="#1E293B"
                  strokeOpacity="0.45"
                  strokeDasharray="2 4"
                />
              );
            })}

            {/* Take-Profit Target Line (+TP%) */}
            <line
              x1={padLeft}
              y1={tpY}
              x2={padLeft + plotW}
              y2={tpY}
              stroke="#10B981"
              strokeWidth="1.4"
              strokeDasharray="5 4"
            />
            <rect
              x={padLeft + plotW + 4}
              y={tpY - 9}
              width="96"
              height="18"
              rx="4"
              fill="#064E3B"
              stroke="#10B981"
              strokeOpacity="0.7"
            />
            <text
              x={padLeft + plotW + 52}
              y={tpY + 3.5}
              textAnchor="middle"
              fill="#6EE7B7"
              fontSize="9.5"
              fontFamily="monospace"
              fontWeight="bold"
            >
              🎯 TP +{takeProfitPct}%
            </text>

            {/* Trailing Stop-Loss Line (Break-Even) */}
            <line
              x1={padLeft}
              y1={slY + (Math.abs(slY - entryY) < 4 ? 4 : 0)}
              x2={padLeft + plotW}
              y2={slY + (Math.abs(slY - entryY) < 4 ? 4 : 0)}
              stroke="#F59E0B"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
            <rect
              x={padLeft + plotW + 4}
              y={slY + (Math.abs(slY - entryY) < 16 ? 10 : -9)}
              width="96"
              height="18"
              rx="4"
              fill="#451A03"
              stroke="#F59E0B"
              strokeOpacity="0.7"
            />
            <text
              x={padLeft + plotW + 52}
              y={slY + (Math.abs(slY - entryY) < 16 ? 22.5 : 3.5)}
              textAnchor="middle"
              fill="#FCD34D"
              fontSize="9.5"
              fontFamily="monospace"
              fontWeight="bold"
            >
              🛡️ SL {stopLossLabel}
            </text>

            {/* Entry / Buy Horizontal Line */}
            <line
              x1={padLeft}
              y1={entryY}
              x2={padLeft + plotW}
              y2={entryY}
              stroke="#06B6D4"
              strokeWidth="1.3"
              strokeDasharray="4 4"
            />
            <rect
              x={padLeft + plotW + 4}
              y={entryY - 9}
              width="96"
              height="18"
              rx="4"
              fill="#083344"
              stroke="#06B6D4"
              strokeOpacity="0.75"
            />
            <text
              x={padLeft + plotW + 52}
              y={entryY + 3.5}
              textAnchor="middle"
              fill="#67E8F9"
              fontSize="9.5"
              fontFamily="monospace"
              fontWeight="bold"
            >
              🟢 BUY ENTRY
            </text>

            {/* Price Curve Area & Line */}
            <path
              d={areaPath}
              fill={`url(#area-${symbol.replace(/[^a-zA-Z0-9]/g, '')})`}
            />
            <path
              d={linePath}
              fill="none"
              stroke={isPositive ? '#10B981' : '#38BDF8'}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Buy Entry Point Marker */}
            <circle cx={entryX} cy={entryY} r="5" fill="#10B981" stroke="#060A12" strokeWidth="2" />
            <text
              x={entryX}
              y={entryY - 9}
              textAnchor="middle"
              fill="#34D399"
              fontSize="9"
              fontFamily="monospace"
              fontWeight="bold"
            >
              BUY
            </text>

            {/* Current Price Dot */}
            <circle cx={lastX} cy={lastY} r="4.5" fill="#22D3EE" stroke="#060A12" strokeWidth="2" />

            {/* Interactive Hover Crosshair */}
            {hoverIdx !== null && (
              <>
                <line
                  x1={getX(hoverIdx)}
                  y1={padTop}
                  x2={getX(hoverIdx)}
                  y2={padTop + plotH}
                  stroke="#94A3B8"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <circle
                  cx={getX(hoverIdx)}
                  cy={getY(series[hoverIdx].price)}
                  r="4.5"
                  fill="#F8FAFC"
                  stroke="#06B6D4"
                  strokeWidth="2"
                />
              </>
            )}

            {/* Invisible Hover Hit Slices */}
            {series.map((pt, idx) => {
              const sliceW = plotW / series.length;
              return (
                <rect
                  key={`${pt.timeLabel}-${idx}`}
                  x={getX(idx) - sliceW / 2}
                  y={padTop}
                  width={sliceW}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(idx)}
                />
              );
            })}

            {/* X-Axis Timestamps */}
            <text x={padLeft} y={height - 6} fill="#64748B" fontSize="9.5" fontFamily="monospace">
              {series[0]?.timeLabel}
            </text>
            <text
              x={padLeft + plotW / 2}
              y={height - 6}
              textAnchor="middle"
              fill="#64748B"
              fontSize="9.5"
              fontFamily="monospace"
            >
              {series[Math.floor(series.length / 2)]?.timeLabel}
            </text>
            <text
              x={padLeft + plotW}
              y={height - 6}
              textAnchor="end"
              fill="#64748B"
              fontSize="9.5"
              fontFamily="monospace"
            >
              {series[series.length - 1]?.timeLabel}
            </text>
          </svg>
        </div>
      )}
    </div>
  );
}
