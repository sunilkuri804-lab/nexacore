import { Search } from 'lucide-react';
import { Language, TokenSecurityReport } from '../types/nexacore';
import { formatTokenPrice } from '../utils/securityEngine';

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
  const getSafetyBadge = (score: number) => {
    if (score >= 70) {
      return {
        label: `${score}/100 SAFE`,
        classes: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
      };
    }
    return {
      label: `${score}/100 RISKY`,
      classes: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
    };
  };

  return (
    <section
      aria-label="Search and AI Safety Score"
      className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5"
    >
      {/* Clean Search Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunSearch();
        }}
        className="flex flex-col gap-2.5 sm:flex-row"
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
            placeholder={
              language === 'hi'
                ? 'टोकन नाम या एड्रेस खोजें, जैसे BONK, SOL...'
                : 'Search token name or address, e.g. BONK, SOL...'
            }
            className="w-full rounded-xl border border-slate-700/90 bg-[#06090F] py-3.5 pl-11 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            aria-label="Search token name or address"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isLoading ? (language === 'hi' ? 'खोज रहे हैं...' : 'Searching...') : language === 'hi' ? 'खोजें' : 'Search'}
        </button>
      </form>

      {/* Compact Horizontal Match Selector (only shown if multiple matches exist) */}
      {!isLoading && searchResults.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {searchResults.slice(0, 6).map((item) => {
            const isSelected =
              selectedReport &&
              selectedReport.address.toLowerCase() === item.address.toLowerCase() &&
              selectedReport.chainId.toLowerCase() === item.chainId.toLowerCase();

            return (
              <button
                key={`${item.chainId}-${item.address}-${item.pairAddress}`}
                type="button"
                onClick={() => onSelectToken(item)}
                className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-[#06090F] text-slate-400 hover:border-slate-700 hover:text-white'
                }`}
              >
                ${item.symbol}{' '}
                <span className="text-[10px] uppercase text-slate-500">({item.chainId})</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 px-4 py-3 text-xs sm:text-sm text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="h-20 rounded-xl bg-slate-800/40 animate-pulse" />
      )}

      {/* Selected Token: Name, Live Price, and Big Clear AI Safety Score Badge */}
      {!isLoading && selectedReport && (
        <div className="flex flex-col gap-4 rounded-xl border border-slate-800/80 bg-[#06090F] p-4 sm:p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-baseline gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {selectedReport.name}
              </h1>
              <span className="font-mono text-sm font-bold text-cyan-400">
                ${selectedReport.symbol}
              </span>
            </div>
            <div className="mt-1 font-mono text-lg sm:text-xl font-bold tabular-nums text-slate-200">
              {formatTokenPrice(selectedReport.priceUsd)}
            </div>
          </div>

          <div
            className={`inline-flex items-center justify-center rounded-xl border px-5 py-3 font-mono text-lg sm:text-xl font-extrabold tracking-tight tabular-nums shrink-0 ${
              getSafetyBadge(selectedReport.safetyScore).classes
            }`}
          >
            {getSafetyBadge(selectedReport.safetyScore).label}
          </div>
        </div>
      )}
    </section>
  );
}
