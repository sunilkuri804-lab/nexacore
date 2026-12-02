import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { Language, TokenSecurityReport } from '../types/nexacore';
import {
  formatCompactUsd,
  formatTokenPrice,
  shortenAddress,
} from '../utils/securityEngine';

interface ScamShieldTabProps {
  queryInput: string;
  onQueryInputChange: (val: string) => void;
  onRunSearch: (queryOverride?: string) => void;
  searchResults: TokenSecurityReport[];
  selectedReport: TokenSecurityReport | null;
  onSelectToken: (report: TokenSecurityReport) => void;
  isLoading: boolean;
  errorMsg: string | null;
  language: Language;
}

const QUICK_SEARCH_PRESETS = ['BONK', 'TRUMP', 'PEPE', 'WIF'];

export default function ScamShieldTab({
  queryInput,
  onQueryInputChange,
  onRunSearch,
  searchResults,
  selectedReport,
  onSelectToken,
  isLoading,
  errorMsg,
  language,
}: ScamShieldTabProps) {
  const getScoreStyle = (score: number) => {
    if (score >= 75) return { stroke: '#10B981', text: 'text-emerald-400' };
    if (score >= 45) return { stroke: '#F59E0B', text: 'text-amber-400' };
    return { stroke: '#F43F5E', text: 'text-rose-400' };
  };

  const getVerdict = (verdict: TokenSecurityReport['entryVerdict']) => {
    if (verdict === 'STRONG_BUY') {
      return {
        label: language === 'hi' ? 'BUY · सुरक्षित एंट्री' : 'BUY · SAFE ENTRY',
        classes: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
      };
    }
    if (verdict === 'WAIT_WATCH') {
      return {
        label: language === 'hi' ? 'WAIT · सावधानी से देखें' : 'WAIT · WATCH CLOSELY',
        classes: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
      };
    }
    return {
      label: language === 'hi' ? 'AVOID · उच्च जोखिम' : 'AVOID · HIGH RISK',
      classes: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
    };
  };

  const getChainBadgeClass = (chainId: string) => {
    const c = chainId.toLowerCase();
    if (c.includes('solana')) return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300';
    if (c.includes('eth')) return 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300';
    if (c.includes('base')) return 'border-blue-400/40 bg-blue-500/15 text-blue-300';
    if (c.includes('bsc')) return 'border-amber-400/40 bg-amber-500/15 text-amber-300';
    return 'border-slate-700 bg-slate-800/80 text-slate-300';
  };

  const gaugeRadius = 40;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;

  return (
    <section aria-labelledby="step-1-heading" className="space-y-4">
      {/* Step 1 Search Box */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-xs font-semibold text-cyan-400">
              STEP 1 OF 3
            </div>
            <h1 id="step-1-heading" className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-white">
              {language === 'hi'
                ? 'यूनिवर्सल टोकन सर्च और AI सेफ्टी स्कोर'
                : 'Universal Token Search & AI Safety Score'}
            </h1>
          </div>
          <span className="font-mono text-xs font-semibold text-emerald-400">
            100% Free Scans • 0.5% Trade Fee
          </span>
        </div>

        {/* Universal Search Form (Name, Symbol, or Contract Address) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunSearch();
          }}
          className="mt-4 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => onQueryInputChange(e.target.value)}
              placeholder="Search Token Name, Symbol (BONK, TRUMP, PEPE), or Contract Address..."
              className="w-full rounded-xl border border-slate-700/90 bg-[#06090F] py-3.5 pl-11 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              aria-label="Search token by name, symbol, or contract address"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {isLoading ? 'Searching...' : 'Search & Scan'}
          </button>
        </form>

        {/* Quick Search Presets */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Popular Searches:</span>
          {QUICK_SEARCH_PRESETS.map((coin) => (
            <button
              key={coin}
              type="button"
              disabled={isLoading}
              onClick={() => {
                onQueryInputChange(coin);
                onRunSearch(coin);
              }}
              className="rounded-lg border border-slate-700/80 bg-[#070B13] px-3 py-1.5 font-mono text-xs font-semibold text-cyan-300 hover:border-cyan-400/60 hover:bg-cyan-500/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              {coin}
            </button>
          ))}
        </div>

        {/* Clickable List of Matching Tokens */}
        {!isLoading && searchResults.length > 0 && (
          <div className="mt-5 space-y-2 border-t border-slate-800 pt-4">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>Matching Tokens ({searchResults.length}) — Tap any token to inspect &amp; trade</span>
              <span>Sorted by Liquidity</span>
            </div>

            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {searchResults.map((item) => {
                const isSelected =
                  selectedReport &&
                  selectedReport.address.toLowerCase() === item.address.toLowerCase() &&
                  selectedReport.chainId.toLowerCase() === item.chainId.toLowerCase();

                return (
                  <button
                    key={`${item.chainId}-${item.address}-${item.pairAddress}`}
                    type="button"
                    onClick={() => onSelectToken(item)}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500/10 shadow-[0_0_16px_rgba(6,182,212,0.14)]'
                        : 'border-slate-800 bg-[#070B13] hover:border-cyan-500/40 hover:bg-[#0D1524]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-white truncate max-w-[140px]">
                          {item.name}
                        </span>
                        <span className="font-mono text-xs font-bold text-cyan-300">
                          ${item.symbol}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${getChainBadgeClass(
                            item.chainId
                          )}`}
                        >
                          {item.chainId}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {shortenAddress(item.address, 6, 4)} · Score{' '}
                        <span className={getScoreStyle(item.safetyScore).text}>
                          {item.safetyScore}/100
                        </span>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-xs sm:text-sm font-bold text-white">
                        {formatTokenPrice(item.priceUsd)}
                      </div>
                      <div className="text-[11px] text-emerald-400">
                        Liq: {formatCompactUsd(item.liquidityUsd)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-6 space-y-4 animate-pulse">
          <div className="h-6 w-52 rounded bg-slate-800" />
          <div className="h-28 rounded-lg bg-slate-800/60" />
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm text-rose-200">
            <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onQueryInputChange('BONK');
              onRunSearch('BONK');
            }}
            className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 shrink-0 cursor-pointer"
          >
            Load BONK
          </button>
        </div>
      )}

      {/* Selected Token AI Safety Score Card */}
      {!isLoading && selectedReport && (
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          {/* Header: Token Info + 0-100 Safety Ring */}
          <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-2xl font-bold text-white">
                  {selectedReport.name}{' '}
                  <span className="font-mono text-cyan-400">${selectedReport.symbol}</span>
                </h2>
                <span
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs font-extrabold ${
                    getVerdict(selectedReport.entryVerdict).classes
                  }`}
                >
                  {getVerdict(selectedReport.entryVerdict).label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono text-slate-400">
                <span>{selectedReport.chainId}</span>
                <span aria-hidden="true">·</span>
                <span>{shortenAddress(selectedReport.address, 6, 4)}</span>
                <span aria-hidden="true">·</span>
                <a
                  href={selectedReport.dexUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                >
                  DexScreener Pool <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 pt-1">
                {language === 'hi' ? selectedReport.summaryHi : selectedReport.summaryEn}
              </p>
            </div>

            {/* 0-100 Safety Score Ring */}
            <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-[#070B13] px-4 py-3 shrink-0 self-start sm:self-center">
              <div className="relative h-22 w-22 flex items-center justify-center">
                <svg className="h-22 w-22 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r={gaugeRadius} fill="none" stroke="#1E293B" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r={gaugeRadius}
                    fill="none"
                    stroke={getScoreStyle(selectedReport.safetyScore).stroke}
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={gaugeCircumference}
                    strokeDashoffset={
                      gaugeCircumference - (selectedReport.safetyScore / 100) * gaugeCircumference
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      getScoreStyle(selectedReport.safetyScore).text
                    }`}
                  >
                    {selectedReport.safetyScore}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">/ 100</span>
                </div>
              </div>
              <div className="text-xs font-mono">
                <div className="text-slate-400">AI Safety Score</div>
                <div className={`mt-0.5 font-bold ${getScoreStyle(selectedReport.safetyScore).text}`}>
                  {selectedReport.riskLevel} RISK
                </div>
              </div>
            </div>
          </div>

          {/* 4 Key Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-800/80 bg-[#070B13] p-4 font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-400">Spot Price</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                {formatTokenPrice(selectedReport.priceUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Liquidity</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold text-cyan-300">
                {formatCompactUsd(selectedReport.liquidityUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Market Cap</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                {formatCompactUsd(selectedReport.marketCapUsd)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">24h Buys / Sells</div>
              <div className="mt-0.5 text-sm sm:text-base font-bold">
                <span className="text-emerald-400">{selectedReport.buys24h.toLocaleString()}</span>
                <span className="text-slate-600 mx-1">/</span>
                <span className="text-rose-400">{selectedReport.sells24h.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Rug-Pull & Liquidity Audit Checks */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {selectedReport.checks.map((chk) => (
              <div
                key={chk.id}
                className="flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-[#070B13] p-3 text-xs"
              >
                {chk.status === 'pass' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                ) : chk.status === 'warn' ? (
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div>
                  <div className="font-semibold text-white">
                    {language === 'hi' ? chk.labelHi : chk.labelEn}
                  </div>
                  <div className="mt-0.5 text-slate-400 leading-relaxed">
                    {language === 'hi' ? chk.detailHi : chk.detailEn}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
