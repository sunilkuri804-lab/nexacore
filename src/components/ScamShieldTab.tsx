import {
  ArrowDownRight,
  Bot,
  ExternalLink,
  Loader2,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { TokenSecurityReport } from '../types/nexacore';
import {
  formatCompactUsd,
  formatTokenPrice,
  shortenAddress,
} from '../utils/securityEngine';
import { getMultiChainMeta } from '../utils/web3Wallet';

interface ScamShieldTabProps {
  queryInput: string;
  onQueryInputChange: (val: string) => void;
  onRunSearch: (queryOverride?: string) => void;
  onSelectQuickPreset: (
    address: string,
    chain: 'solana' | 'ethereum' | 'bsc' | 'base' | 'auto',
    label: string,
    presetKey?: string
  ) => void;
  searchResults: TokenSecurityReport[];
  selectedReport: TokenSecurityReport | null;
  onSelectToken: (report: TokenSecurityReport) => void;
  isLoading: boolean;
  loadingPresetKey?: string | null;
  isChartLoading?: boolean;
  onBuyAction?: () => void;
  onSellAction?: () => void;
  onJumpToTrade?: () => void;
  onJumpToAiBot?: () => void;
  errorMsg: string | null;
}

const QUICK_MULTICHAIN_PRESETS: Array<{
  label: string;
  badge: string;
  chain: 'solana' | 'ethereum' | 'bsc' | 'base' | 'auto';
  address: string;
}> = [
  {
    label: 'BONK',
    badge: 'SOL',
    chain: 'solana',
    address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  },
  {
    label: 'WBTC',
    badge: 'BTC',
    chain: 'ethereum',
    address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
  },
  {
    label: 'PEPE',
    badge: 'ETH',
    chain: 'ethereum',
    address: '0x6982508145454Ce325dDbE47a25d4ec3d2311933',
  },
  {
    label: 'CAKE',
    badge: 'BSC',
    chain: 'bsc',
    address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82',
  },
  {
    label: 'BRETT',
    badge: 'BASE',
    chain: 'base',
    address: '0x532f27101965dd16442E59d40670FaF5eBB142E4',
  },
  {
    label: 'ARB',
    badge: 'ARB',
    chain: 'auto',
    address: '0x912CE59144191C1204E64559FE8253a0e49E6548',
  },
];

export function getDisplayChainBadge(report: TokenSecurityReport): string {
  if (report.symbol.toUpperCase() === 'WBTC') return 'BTC / ETH';
  return getMultiChainMeta(report.chainId).badge;
}

export default function ScamShieldTab({
  queryInput,
  onQueryInputChange,
  onRunSearch,
  onSelectQuickPreset,
  searchResults,
  selectedReport,
  onSelectToken,
  isLoading,
  loadingPresetKey,
  isChartLoading = false,
  onBuyAction,
  onSellAction,
  onJumpToTrade,
  onJumpToAiBot,
  errorMsg,
}: ScamShieldTabProps) {
  const [clickingPoolKey, setClickingPoolKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isChartLoading && clickingPoolKey) {
      const timer = setTimeout(() => setClickingPoolKey(null), 200);
      return () => clearTimeout(timer);
    }
  }, [isChartLoading, clickingPoolKey]);

  const handlePoolClick = (item: TokenSecurityReport, poolKey: string) => {
    setClickingPoolKey(poolKey);
    onSelectToken(item);
    setTimeout(() => {
      setClickingPoolKey((prev) => (prev === poolKey ? null : prev));
    }, 1000);
  };

  const getSafetyTone = (score: number) => {
    if (score >= 75) {
      return {
        label: 'SAFE',
        strokeColor: '#10b981',
        textClass: 'text-emerald-300',
      };
    }
    if (score >= 45) {
      return {
        label: 'CAUTION',
        strokeColor: '#f59e0b',
        textClass: 'text-amber-300',
      };
    }
    return {
      label: 'RISKY',
      strokeColor: '#f43f5e',
      textClass: 'text-rose-300',
    };
  };

  return (
    <section
      aria-label="Universal Multi-Chain Token Search and AI Scanner"
      className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold">
            <span className="text-cyan-400">Multi-Chain AI Scanner</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-emerald-300">Free Instant Scans</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5 text-balance">
            Search &amp; Scan Any Token Across All Chains
          </h1>
        </div>
        <span className="font-mono text-[11px] sm:text-xs text-slate-400">
          SOL · ETH · BSC · BASE · ARB · POLY · BTC
        </span>
      </div>

      {/* Search Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunSearch();
        }}
        className="flex flex-col gap-2.5 sm:flex-row"
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => onQueryInputChange(e.target.value)}
            placeholder="Search token name, symbol (BONK, WBTC, PEPE), or address..."
            className="w-full min-h-[46px] rounded-xl border border-slate-700/90 bg-[#06090F] py-3 pl-11 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            aria-label="Search token name, symbol, or contract address"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          {isLoading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
          <span>{isLoading ? 'Scanning...' : 'Scan Token'}</span>
        </button>
      </form>

      {/* Multi-Chain Quick Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-semibold text-slate-400 mr-0.5">
          Quick Chains:
        </span>
        {QUICK_MULTICHAIN_PRESETS.map((preset) => {
          const presetKey = `${preset.badge}-${preset.label}`;
          const isPresetLoading = loadingPresetKey === presetKey;
          const isCurrent =
            selectedReport?.address.toLowerCase() === preset.address.toLowerCase();
          return (
            <button
              key={presetKey}
              type="button"
              disabled={isPresetLoading}
              onClick={() =>
                onSelectQuickPreset(preset.address, preset.chain, preset.label, presetKey)
              }
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isPresetLoading
                  ? 'border-cyan-300 bg-cyan-500/25 text-white ring-1 ring-cyan-400/50'
                  : isCurrent
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-[#06090F] text-slate-300 hover:border-cyan-500/40 hover:text-white'
              }`}
            >
              {isPresetLoading && (
                <Loader2 className="h-3 w-3 animate-spin text-cyan-300 shrink-0" aria-hidden="true" />
              )}
              <span>{preset.label}</span>
              <span className="text-[10px] text-cyan-300/90">{preset.badge}</span>
            </button>
          );
        })}
      </div>

      {/* Clickable Matching Results List */}
      {!isLoading && searchResults.length > 1 && (
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] text-slate-400">
            Matching Live Pools ({searchResults.length}) · liquid pools sorted first:
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-44 overflow-y-auto pr-1">
            {searchResults.map((item) => {
              const poolKey = `${item.chainId}-${item.address}-${item.pairAddress}`;
              const isSelected =
                selectedReport &&
                selectedReport.address.toLowerCase() === item.address.toLowerCase() &&
                selectedReport.chainId.toLowerCase() === item.chainId.toLowerCase() &&
                selectedReport.pairAddress.toLowerCase() === item.pairAddress.toLowerCase();
              const isPoolLoading =
                clickingPoolKey === poolKey || (Boolean(isSelected) && isChartLoading);
              const chainBadge = getDisplayChainBadge(item);
              const priceLabel = formatTokenPrice(item.priceUsd);
              const liqLabel = formatCompactUsd(item.liquidityUsd);
              const volLabel = formatCompactUsd(item.volume24h);
              const isLiquidPool = item.liquidityUsd >= 10_000 && item.priceUsd > 0;

              return (
                <button
                  key={poolKey}
                  type="button"
                  onClick={() => handlePoolClick(item, poolKey)}
                  className={`flex min-h-[52px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isPoolLoading
                      ? 'border-cyan-300 bg-cyan-500/20 ring-1 ring-cyan-400/50'
                      : isSelected
                      ? 'border-cyan-400 bg-cyan-500/15'
                      : 'border-slate-800 bg-[#06090F] hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="truncate font-bold text-white">{item.name}</span>
                      <span className="font-mono text-[11px] font-bold text-cyan-300 shrink-0">
                        ${item.symbol}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        · {chainBadge}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
                      <span>Liq {liqLabel}</span>
                      <span>·</span>
                      <span>Vol {volLabel}</span>
                      <span>·</span>
                      <span>{item.safetyScore}%</span>
                      {isLiquidPool ? (
                        <span className="text-emerald-400 font-semibold">· Liquid</span>
                      ) : item.liquidityUsd <= 0 ? (
                        <span className="text-slate-500">· No Liq</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-0.5 shrink-0">
                    <div
                      className={`font-mono text-xs font-bold tabular-nums ${
                        priceLabel === 'N/A' ? 'text-slate-500' : 'text-white'
                      }`}
                    >
                      {priceLabel}
                    </div>
                    {isPoolLoading && (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-cyan-300">
                        <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                        Loading...
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 px-4 py-3 text-xs sm:text-sm text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Non-Shifting Loading Skeleton */}
      {isLoading && (
        <div className="rounded-xl border border-cyan-500/30 bg-[#06090F] p-4 sm:p-5 min-h-[200px] flex flex-col justify-between space-y-4">
          <div className="inline-flex items-center gap-2 font-mono text-xs font-bold text-cyan-300">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            <span>Scanning token &amp; computing AI safety score...</span>
          </div>
          <div className="flex items-center gap-4 animate-pulse">
            <div className="h-22 w-22 rounded-full bg-slate-800/80 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-40 rounded bg-slate-800/80" />
              <div className="h-4 w-56 rounded bg-slate-800/60" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 animate-pulse">
            <div className="h-11 rounded-xl bg-slate-800/60" />
            <div className="h-11 rounded-xl bg-slate-800/60" />
            <div className="h-11 rounded-xl bg-slate-800/60" />
            <div className="h-11 rounded-xl bg-slate-800/60" />
          </div>
        </div>
      )}

      {/* Compact Scan Result Card: Circular AI Safety Gauge + Minimal Header + 4 Clean Action Buttons */}
      {!isLoading && selectedReport && (() => {
        const clampedScore = Math.max(0, Math.min(100, Math.round(selectedReport.safetyScore)));
        const safetyTone = getSafetyTone(clampedScore);
        const radius = 38;
        const circumference = 2 * Math.PI * radius;
        const strokeOffset = circumference * (1 - clampedScore / 100);
        const priceDisplay = formatTokenPrice(selectedReport.priceUsd);
        const liqDisplay = formatCompactUsd(selectedReport.liquidityUsd);

        return (
          <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 sm:p-5 space-y-4">
            {/* Circular Progress Gauge + Minimal Token Header Info */}
            <div className="flex items-center gap-4 sm:gap-5">
              {/* Circular Progress Ring */}
              <div
                className="relative h-24 w-24 shrink-0 flex items-center justify-center"
                role="img"
                aria-label={`AI Safety Score ${clampedScore} percent (${safetyTone.label})`}
              >
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
                  <circle
                    cx="46"
                    cy="46"
                    r={radius}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="7"
                  />
                  <circle
                    cx="46"
                    cy="46"
                    r={radius}
                    fill="none"
                    stroke={safetyTone.strokeColor}
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                    className="transition-[stroke-dashoffset] duration-500 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-extrabold leading-none tabular-nums text-white">
                    {clampedScore}%
                  </span>
                  <span className={`mt-1 font-mono text-[10px] font-bold tracking-wider ${safetyTone.textClass}`}>
                    {safetyTone.label}
                  </span>
                </div>
              </div>

              {/* Minimal Token Header Info */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <h2 className="font-display text-lg sm:text-2xl font-bold text-white truncate">
                    {selectedReport.name}
                  </h2>
                  <span className="font-mono text-sm font-bold text-cyan-400">
                    ${selectedReport.symbol}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-slate-400">
                  <span className="font-semibold text-cyan-300">
                    {getDisplayChainBadge(selectedReport)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <a
                    href={selectedReport.dexUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 hover:text-cyan-300"
                  >
                    {shortenAddress(selectedReport.address, 5, 4)}
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                  <span>
                    <span className="text-slate-400 mr-1">Price</span>
                    <strong className={priceDisplay === 'N/A' ? 'text-slate-500' : 'text-white'}>
                      {priceDisplay}
                    </strong>
                  </span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span>
                    <span className="text-slate-400 mr-1">Liq</span>
                    <strong className={liqDisplay === 'N/A' ? 'text-slate-500' : 'text-cyan-300'}>
                      {liqDisplay}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Strictly 4 Clean Action Buttons Below the Circular Score Gauge */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={onBuyAction}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                Buy
              </button>

              <button
                type="button"
                onClick={onSellAction}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-rose-500/60 bg-rose-500/20 px-4 py-2.5 text-sm font-extrabold text-rose-200 hover:bg-rose-500/30 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                Sell
              </button>

              <button
                type="button"
                onClick={onJumpToTrade}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-cyan-500/50 bg-cyan-500/15 px-4 py-2.5 font-mono text-xs font-extrabold text-cyan-200 hover:bg-cyan-500/25 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <ArrowDownRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Jump to Trade</span>
              </button>

              <button
                type="button"
                onClick={onJumpToAiBot}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-[#0B121F] px-4 py-2.5 font-mono text-xs font-extrabold text-emerald-300 hover:border-emerald-400/70 hover:bg-emerald-500/10 active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Jump to AI Bot</span>
              </button>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
