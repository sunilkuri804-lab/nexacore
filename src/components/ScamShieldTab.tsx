import {
  ArrowDownRight,
  Bot,
  Check,
  ExternalLink,
  Loader2,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NXC_LIVE_STATUS_TEXT, NXC_TOKEN_ADDRESS } from '../data/nexacoreData';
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
  isFeaturedLive?: boolean;
}> = [
  {
    label: '$NXC',
    badge: 'LIVE',
    chain: 'solana',
    address: NXC_TOKEN_ADDRESS,
    isFeaturedLive: true,
  },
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
  const [igCopiedNotice, setIgCopiedNotice] = useState(false);

  useEffect(() => {
    if (!isChartLoading && clickingPoolKey) {
      const timer = setTimeout(() => setClickingPoolKey(null), 200);
      return () => clearTimeout(timer);
    }
  }, [isChartLoading, clickingPoolKey]);

  useEffect(() => {
    if (!igCopiedNotice) return;
    const timer = setTimeout(() => setIgCopiedNotice(false), 4500);
    return () => clearTimeout(timer);
  }, [igCopiedNotice]);

  useEffect(() => {
    setIgCopiedNotice(false);
  }, [selectedReport?.address, selectedReport?.chainId]);

  const handlePoolClick = (item: TokenSecurityReport, poolKey: string) => {
    setClickingPoolKey(poolKey);
    onSelectToken(item);
    setTimeout(() => {
      setClickingPoolKey((prev) => (prev === poolKey ? null : prev));
    }, 1000);
  };

  const handleCopyForInstagram = async (shareText: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(shareText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setIgCopiedNotice(true);
    } catch {
      setIgCopiedNotice(true);
    }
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
                  : preset.isFeaturedLive
                  ? isCurrent
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400/50 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                    : 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200 hover:border-emerald-300 hover:bg-emerald-500/25 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                  : isCurrent
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-[#06090F] text-slate-300 hover:border-cyan-500/40 hover:text-white'
              }`}
            >
              {isPresetLoading ? (
                <Loader2 className="h-3 w-3 animate-spin text-cyan-300 shrink-0" aria-hidden="true" />
              ) : preset.isFeaturedLive ? (
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" aria-hidden="true" />
              ) : null}
              <span>{preset.label}</span>
              <span
                className={`text-[10px] ${
                  preset.isFeaturedLive ? 'text-emerald-300 font-extrabold' : 'text-cyan-300/90'
                }`}
              >
                {preset.isFeaturedLive ? '(LIVE)' : preset.badge}
              </span>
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

      {/* Compact Scan Result Card + Social Share Row Directly Below */}
      {!isLoading && selectedReport && (() => {
        const clampedScore = Math.max(0, Math.min(100, Math.round(selectedReport.safetyScore)));
        const safetyTone = getSafetyTone(clampedScore);
        const radius = 38;
        const circumference = 2 * Math.PI * radius;
        const strokeOffset = circumference * (1 - clampedScore / 100);
        const priceDisplay = formatTokenPrice(selectedReport.priceUsd);
        const liqDisplay = formatCompactUsd(selectedReport.liquidityUsd);
        const chainBadge = getDisplayChainBadge(selectedReport);

        const appShareUrl = 'https://nexacore-ten-omega.vercel.app/';
        const shareSummaryText = `${selectedReport.name} ($${selectedReport.symbol}) on ${chainBadge} — AI Safety Score: ${clampedScore}% ${safetyTone.label} | Scan live on NexaCore AI`;
        const fullShareMessage = `${shareSummaryText}\n${appShareUrl}`;

        const whatsappHref = `https://wa.me/?text=${encodeURIComponent(fullShareMessage)}`;
        const telegramHref = `https://t.me/share/url?url=${encodeURIComponent(
          appShareUrl
        )}&text=${encodeURIComponent(shareSummaryText)}`;
        const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
          shareSummaryText
        )}&url=${encodeURIComponent(appShareUrl)}`;
        const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
          appShareUrl
        )}&quote=${encodeURIComponent(shareSummaryText)}`;

        return (
          <div className="space-y-3">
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
                  {selectedReport.address === NXC_TOKEN_ADDRESS && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                      <span>{NXC_LIVE_STATUS_TEXT}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h2 className="font-display text-lg sm:text-2xl font-bold text-white truncate">
                      {selectedReport.name}
                    </h2>
                    <span className="font-mono text-sm font-bold text-cyan-400">
                      ${selectedReport.symbol}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 font-mono text-xs text-slate-400">
                    <span className="font-semibold text-cyan-300">{chainBadge}</span>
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

            {/* Compact Mobile Share Row Directly Below Scan Scorecard */}
            <div className="space-y-2 pt-0.5">
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-slate-400">
                <span>Share ${selectedReport.symbol} Safety Result</span>
                {igCopiedNotice && (
                  <span
                    role="status"
                    aria-live="polite"
                    className="inline-flex items-center gap-1 font-semibold text-fuchsia-300"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Copied for Instagram! Paste into Story, Post, or DM.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-[#06090F] px-3 py-2 font-mono text-xs font-bold text-emerald-300 hover:border-emerald-400 hover:bg-emerald-500/10 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.77 14.12c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.62-2.98-1.29-4.92-4.29-5.07-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.38.79-.38h.57c.18 0 .43-.07.67.51.25.6.84 2.07.91 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.13 1.01 2.09 1.32 2.39 1.47.3.15.48.12.66-.07.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.07.12.07.7-.17 1.38z" />
                  </svg>
                  <span>WhatsApp Share</span>
                </a>

                <a
                  href={telegramHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/35 bg-[#06090F] px-3 py-2 font-mono text-xs font-bold text-sky-300 hover:border-sky-400 hover:bg-sky-500/10 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                  </svg>
                  <span>Telegram Share</span>
                </a>

                <a
                  href={xHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#06090F] px-3 py-2 font-mono text-xs font-bold text-slate-200 hover:border-slate-500 hover:bg-slate-800/70 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span>X Share</span>
                </a>

                <a
                  href="https://www.instagram.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void handleCopyForInstagram(fullShareMessage)}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 font-mono text-xs font-bold active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 ${
                    igCopiedNotice
                      ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200'
                      : 'border-fuchsia-500/35 bg-[#06090F] text-fuchsia-300 hover:border-fuchsia-400 hover:bg-fuchsia-500/10'
                  }`}
                >
                  <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
                  </svg>
                  <span>{igCopiedNotice ? 'Copied for Instagram!' : 'Instagram Share'}</span>
                </a>

                <a
                  href={facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="col-span-2 sm:col-span-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-blue-500/35 bg-[#06090F] px-3 py-2 font-mono text-xs font-bold text-blue-300 hover:border-blue-400 hover:bg-blue-500/10 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <svg className="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z" />
                  </svg>
                  <span>Facebook Share</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
