import { CheckCircle2, ExternalLink, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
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
  onSelectQuickPreset: (address: string, chain: 'solana' | 'ethereum' | 'bsc' | 'base' | 'auto', label: string) => void;
  searchResults: TokenSecurityReport[];
  selectedReport: TokenSecurityReport | null;
  onSelectToken: (report: TokenSecurityReport) => void;
  isLoading: boolean;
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
  errorMsg,
}: ScamShieldTabProps) {
  const getSafetyBadge = (score: number) => {
    if (score >= 75) {
      return {
        label: `${score}/100 SAFE`,
        classes: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
      };
    }
    if (score >= 45) {
      return {
        label: `${score}/100 CAUTION`,
        classes: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
      };
    }
    return {
      label: `${score}/100 RISKY`,
      classes: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
    };
  };

  return (
    <section
      aria-label="Universal Multi-Chain Token Search and AI Scanner"
      className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-400">
            Step 1 · Universal Multi-Chain AI Scanner
          </span>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            Search &amp; Scan Any Token Across All Chains
          </h1>
        </div>
        <span className="font-mono text-xs text-slate-400">
          Solana · Ethereum · BSC · Base · Arbitrum · Polygon · Bitcoin (WBTC)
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
            placeholder="Search by Token Name, Symbol (BONK, WBTC, PEPE, CAKE, BRETT), or Contract Address..."
            className="w-full rounded-xl border border-slate-700/90 bg-[#06090F] py-3.5 pl-11 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            aria-label="Search token name, symbol, or contract address"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isLoading ? 'Scanning...' : 'Scan Token'}
        </button>
      </form>

      {/* Multi-Chain Quick Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[11px] font-semibold text-slate-400 mr-1">
          Quick Chains:
        </span>
        {QUICK_MULTICHAIN_PRESETS.map((preset) => {
          const isCurrent =
            selectedReport?.address.toLowerCase() === preset.address.toLowerCase();
          return (
            <button
              key={`${preset.badge}-${preset.label}`}
              type="button"
              onClick={() => onSelectQuickPreset(preset.address, preset.chain, preset.label)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-[#06090F] text-slate-300 hover:border-cyan-500/40 hover:text-white'
              }`}
            >
              <span>{preset.label}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300">
                {preset.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Clickable Matching Results List */}
      {!isLoading && searchResults.length > 0 && (
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] text-slate-400">
            Matching Live Pools ({searchResults.length}) — click any token to load chart &amp; trade:
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 max-h-56 overflow-y-auto pr-1">
            {searchResults.map((item) => {
              const isSelected =
                selectedReport &&
                selectedReport.address.toLowerCase() === item.address.toLowerCase() &&
                selectedReport.chainId.toLowerCase() === item.chainId.toLowerCase();
              const chainBadge = getDisplayChainBadge(item);

              return (
                <button
                  key={`${item.chainId}-${item.address}-${item.pairAddress}`}
                  type="button"
                  onClick={() => onSelectToken(item)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-cyan-400 bg-cyan-500/15'
                      : 'border-slate-800 bg-[#06090F] hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-white">
                        {item.name}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-cyan-300">
                        ${item.symbol}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300 shrink-0">
                        {chainBadge}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                      Liq {formatCompactUsd(item.liquidityUsd)} · Score {item.safetyScore}/100
                    </div>
                  </div>
                  <div className="font-mono text-xs font-bold tabular-nums text-white shrink-0">
                    {formatTokenPrice(item.priceUsd)}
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

      {/* Loading Skeleton */}
      {isLoading && <div className="h-28 rounded-xl bg-slate-800/40 animate-pulse" />}

      {/* Selected Token AI Scanner Summary Card */}
      {!isLoading && selectedReport && (
        <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-bold text-white">
                  {selectedReport.name}
                </h2>
                <span className="font-mono text-sm font-bold text-cyan-400">
                  ${selectedReport.symbol}
                </span>
                <span className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-xs font-bold text-cyan-300">
                  {getDisplayChainBadge(selectedReport)}
                </span>
                <a
                  href={selectedReport.dexUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 hover:text-cyan-300"
                >
                  {shortenAddress(selectedReport.address, 6, 4)}
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 font-mono text-xs tabular-nums">
                <div>
                  <span className="text-slate-400 mr-1.5">Price:</span>
                  <strong className="text-base text-white">
                    {formatTokenPrice(selectedReport.priceUsd)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 mr-1.5">Liquidity:</span>
                  <strong className="text-cyan-300">
                    {formatCompactUsd(selectedReport.liquidityUsd)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 mr-1.5">Market Cap:</span>
                  <strong className="text-slate-200">
                    {formatCompactUsd(selectedReport.marketCapUsd)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 mr-1.5">24h Vol:</span>
                  <strong className="text-slate-200">
                    {formatCompactUsd(selectedReport.volume24h)}
                  </strong>
                </div>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-mono text-base sm:text-lg font-extrabold tabular-nums shrink-0 ${
                getSafetyBadge(selectedReport.safetyScore).classes
              }`}
            >
              {selectedReport.safetyScore >= 75 ? (
                <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
              )}
              <span>AI Safety: {getSafetyBadge(selectedReport.safetyScore).label}</span>
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-300">
            <p className="leading-relaxed">{selectedReport.summaryEn}</p>
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300 shrink-0">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {selectedReport.liquidityVerdictEn}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
