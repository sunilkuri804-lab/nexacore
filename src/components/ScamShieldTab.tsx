import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Languages,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { DEMO_TOKENS } from '../data/nexacoreData';
import { ChainId, Language, TokenSecurityReport } from '../types/nexacore';
import { formatCompactUsd, formatTokenPrice, shortenAddress } from '../utils/securityEngine';

interface ScamShieldTabProps {
  addressInput: string;
  onAddressInputChange: (val: string) => void;
  selectedChain: ChainId;
  onChainChange: (chain: ChainId) => void;
  onRunScan: (addressOverride?: string, chainOverride?: ChainId) => void;
  report: TokenSecurityReport | null;
  isLoading: boolean;
  errorMsg: string | null;
  language: Language;
  onToggleLanguage: (lang: Language) => void;
  onQuickSwapToken: (report: TokenSecurityReport) => void;
  onOpenVipSwapModal: () => void;
}

const CHAINS: { id: ChainId; label: string }[] = [
  { id: 'auto', label: 'All-Chain Auto' },
  { id: 'solana', label: 'Solana' },
  { id: 'ethereum', label: 'Ethereum' },
  { id: 'bsc', label: 'BSC' },
  { id: 'base', label: 'Base' },
];

export default function ScamShieldTab({
  addressInput,
  onAddressInputChange,
  selectedChain,
  onChainChange,
  onRunScan,
  report,
  isLoading,
  errorMsg,
  language,
  onToggleLanguage,
  onQuickSwapToken,
  onOpenVipSwapModal,
}: ScamShieldTabProps) {
  const [demoIndex, setDemoIndex] = useState(0);
  const [copiedCard, setCopiedCard] = useState(false);

  const handleTryDemo = () => {
    const preset = DEMO_TOKENS[demoIndex % DEMO_TOKENS.length];
    setDemoIndex((prev) => prev + 1);
    onAddressInputChange(preset.address);
    onChainChange(preset.chain as ChainId);
    onRunScan(preset.address, preset.chain as ChainId);
  };

  const buildShareText = (rep: TokenSecurityReport) => {
    const appUrl = typeof window !== 'undefined' ? window.location.href : 'https://nexacore.ai';
    if (language === 'hi') {
      return `NexaCore AI ($NXC) सुरक्षा रिपोर्ट\nटोकन: ${rep.name} (${rep.symbol}) [${rep.chainId}]\nसेफ्टी स्कोर: ${rep.safetyScore}/100\nरग-पुल जोखिम: ${rep.riskLevel === 'LOW' ? 'कम (Low Risk)' : rep.riskLevel === 'MEDIUM' ? 'मध्यम (Medium)' : 'अधिक (High Risk)'}\nलिक्विडिटी: ${formatCompactUsd(rep.liquidityUsd)} | MCap: ${formatCompactUsd(rep.marketCapUsd)}\n${rep.summaryHi}\nलाइव स्कैन करें: ${appUrl}`;
    }
    return `NexaCore AI ($NXC) Security Report\nToken: ${rep.name} (${rep.symbol}) [${rep.chainId}]\nSafety Score: ${rep.safetyScore}/100\nRug-Pull Risk: ${rep.riskLevel}\nLiquidity: ${formatCompactUsd(rep.liquidityUsd)} | MCap: ${formatCompactUsd(rep.marketCapUsd)}\n${rep.summaryEn}\nScan free at: ${appUrl}`;
  };

  const handleCopyShare = async (rep: TokenSecurityReport) => {
    try {
      await navigator.clipboard.writeText(buildShareText(rep));
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 1800);
    } catch {
      setCopiedCard(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 75) return { stroke: '#10B981', text: 'text-emerald-400', labelEn: 'LOW RUG RISK', labelHi: 'कम रग जोखिम' };
    if (score >= 45) return { stroke: '#F59E0B', text: 'text-amber-400', labelEn: 'MEDIUM RISK', labelHi: 'मध्यम जोखिम' };
    return { stroke: '#F43F5E', text: 'text-rose-400', labelEn: 'HIGH RUG RISK', labelHi: 'उच्च रग जोखिम' };
  };

  const getEntryVerdictDisplay = (verdict: TokenSecurityReport['entryVerdict']) => {
    if (verdict === 'STRONG_BUY') {
      return {
        labelEn: 'STRONG BUY / SAFE ENTRY',
        labelHi: 'मजबूत खरीद / सुरक्षित एंट्री',
        classes: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
      };
    }
    if (verdict === 'WAIT_WATCH') {
      return {
        labelEn: 'WAIT / WATCH',
        labelHi: 'प्रतीक्षा करें / निगरानी रखें',
        classes: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
      };
    }
    return {
      labelEn: 'AVOID / HIGH RUG RISK',
      labelHi: 'बचें / उच्च रग जोखिम',
      classes: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
    };
  };

  const gaugeRadius = 46;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;

  return (
    <div className="space-y-6">
      {/* Scanner Command Panel */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                All-Chain Scam &amp; Rug-Pull Shield
              </h2>
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                100% Free Scans • Simple 0.5% Trade Fee
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Live DexScreener pool inspection across Solana, Ethereum, BSC, and Base with instant bilingual audit reports.
            </p>
          </div>

          {/* Chain Segmented Selector */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-800 bg-[#070B12] p-1">
            {CHAINS.map((chain) => (
              <button
                key={chain.id}
                type="button"
                onClick={() => onChainChange(chain.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedChain === chain.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {chain.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search Input Row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunScan();
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="text"
              value={addressInput}
              onChange={(e) => onAddressInputChange(e.target.value)}
              placeholder="Paste token contract address (e.g. DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 or 0x6982...)"
              className="w-full rounded-lg border border-slate-700/90 bg-[#06090F] py-3 pl-10 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              aria-label="Token contract address"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {isLoading ? 'Scanning...' : 'Scan Token'}
            </button>
            <button
              type="button"
              onClick={handleTryDemo}
              disabled={isLoading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Try Demo Token
            </button>
          </div>
        </form>

        {/* Quick Preset Row */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span>Quick Live Contracts:</span>
          {DEMO_TOKENS.map((token) => (
            <button
              key={token.address}
              type="button"
              onClick={() => {
                onAddressInputChange(token.address);
                onChainChange(token.chain as ChainId);
                onRunScan(token.address, token.chain as ChainId);
              }}
              className="font-mono text-cyan-400 hover:text-cyan-300 underline underline-offset-4 cursor-pointer"
            >
              {token.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-6 space-y-4 animate-pulse">
          <div className="flex items-center justify-between">
            <div className="h-6 w-56 rounded bg-slate-800" />
            <div className="h-8 w-36 rounded bg-slate-800" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="h-36 rounded-lg bg-slate-800/60" />
            <div className="h-36 rounded-lg bg-slate-800/60 md:col-span-2" />
          </div>
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="font-semibold text-rose-200">Scan Could Not Complete</h3>
              <p className="mt-1 text-sm text-rose-300/90">{errorMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTryDemo}
            className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 shrink-0 cursor-pointer"
          >
            Run Live Demo Token
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !errorMsg && !report && (
        <div className="rounded-xl border border-slate-800/80 bg-[#0B121F]/60 p-8 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-cyan-400/80" aria-hidden="true" />
          <h3 className="mt-3 font-display text-lg font-semibold text-white">
            Ready to Audit Any Token Contract
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-400">
            Paste any Solana, Ethereum, BSC, or Base token address above—or click <span className="text-emerald-300 font-medium">Try Demo Token</span> to fetch real-time DexScreener liquidity, market cap ratio, and rug-pull telemetry.
          </p>
        </div>
      )}

      {/* Security Report Result */}
      {!isLoading && report && (
        <div className="space-y-6">
          {/* Primary Report Card */}
          <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6">
            {/* Top Bar inside Report: Token Identity + Prominent 1-Click Bilingual Toggle */}
            <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-2xl font-bold text-white">
                    {report.name} <span className="font-mono text-cyan-400">${report.symbol}</span>
                  </h3>
                  <span className="font-mono text-xs text-slate-400">
                    {report.chainId} · {report.dexId}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
                  <span className="text-emerald-400 font-semibold">Live DexScreener API</span>
                  <span aria-hidden="true">·</span>
                  <span>Contract: {shortenAddress(report.address, 8, 6)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Scanned at {report.scannedAt}</span>
                  <a
                    href={report.dexUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                  >
                    DexScreener <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              {/* Prominent 1-Click Hindi / English Toggle */}
              <div className="flex items-center gap-2 shrink-0">
                <Languages className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                <div className="inline-flex rounded-lg border border-slate-700 bg-[#06090F] p-1">
                  <button
                    type="button"
                    onClick={() => onToggleLanguage('en')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      language === 'en'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLanguage('hi')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      language === 'hi'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    हिंदी (Hindi)
                  </button>
                </div>
              </div>
            </div>

            {/* Gauge + Key Metrics Grid */}
            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left: 0-100 Safety Score Gauge */}
              <div className="lg:col-span-4 flex flex-col items-center justify-center rounded-lg border border-slate-800/80 bg-[#070B13] p-5 text-center">
                <div className="text-xs font-medium text-slate-400 mb-3">
                  {language === 'hi' ? 'AI सुरक्षा स्कोर (0–100)' : 'NexaCore AI Safety Score'}
                </div>

                <div className="relative h-32 w-32 flex items-center justify-center">
                  <svg className="h-32 w-32 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                    <circle
                      cx="56"
                      cy="56"
                      r={gaugeRadius}
                      fill="none"
                      stroke="#1E293B"
                      strokeWidth="10"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={gaugeRadius}
                      fill="none"
                      stroke={getScoreColor(report.safetyScore).stroke}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={gaugeCircumference}
                      strokeDashoffset={
                        gaugeCircumference - (report.safetyScore / 100) * gaugeCircumference
                      }
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className={`font-mono text-3xl font-bold tabular-nums ${getScoreColor(report.safetyScore).text}`}>
                      {report.safetyScore}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">/ 100</span>
                  </div>
                </div>

                <div className={`mt-3 font-mono text-sm font-bold tracking-wide ${getScoreColor(report.safetyScore).text}`}>
                  {language === 'hi'
                    ? getScoreColor(report.safetyScore).labelHi
                    : getScoreColor(report.safetyScore).labelEn}
                </div>

                {/* Prominent AI Entry Verdict Badge */}
                <div className="mt-3 w-full">
                  <div className="text-[11px] font-mono text-slate-400 mb-1">
                    {language === 'hi' ? 'AI एंट्री निर्णय' : 'AI Entry Verdict'}
                  </div>
                  <div
                    className={`rounded-lg border px-3 py-2 font-mono text-xs font-extrabold tracking-wide ${
                      getEntryVerdictDisplay(report.entryVerdict).classes
                    }`}
                  >
                    {language === 'hi'
                      ? getEntryVerdictDisplay(report.entryVerdict).labelHi
                      : getEntryVerdictDisplay(report.entryVerdict).labelEn}
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-300 leading-relaxed">
                  {language === 'hi' ? report.summaryHi : report.summaryEn}
                </p>
              </div>

              {/* Right: Market Telemetry & Liquidity vs MCap */}
              <div className="lg:col-span-8 flex flex-col justify-between gap-5">
                {/* 6-cell Tabular Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-b border-slate-800/80 pb-5">
                  <div>
                    <div className="text-xs text-slate-400">{language === 'hi' ? 'वर्तमान मूल्य' : 'Spot Price'}</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
                      {formatTokenPrice(report.priceUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{language === 'hi' ? '24 घंटे बदलाव' : '24h Price Change'}</div>
                    <div
                      className={`mt-1 font-mono text-lg font-bold tabular-nums ${
                        report.priceChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {report.priceChange24h >= 0 ? '+' : ''}
                      {report.priceChange24h.toFixed(2)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{language === 'hi' ? 'पूल लिक्विडिटी' : 'Pool Liquidity'}</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-cyan-300">
                      {formatCompactUsd(report.liquidityUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{language === 'hi' ? 'मार्केट कैप / FDV' : 'Market Cap / FDV'}</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
                      {formatCompactUsd(report.marketCapUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{language === 'hi' ? '24 घंटे वॉल्यूम' : '24h Volume'}</div>
                    <div className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-200">
                      {formatCompactUsd(report.volume24h)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">{language === 'hi' ? '24h बाय / सेल' : '24h Buys / Sells'}</div>
                    <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-200">
                      <span className="text-emerald-400">{report.buys24h.toLocaleString()}</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-rose-400">{report.sells24h.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Whale Buy/Sell Momentum Panel */}
                <div className="rounded-lg border border-slate-800/80 bg-[#070B13] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">
                      {language === 'hi' ? 'व्हेल बाय / सेल मोमेंटम' : 'Whale Buy / Sell Momentum'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-emerald-400">
                      {report.buySharePct}% Buy / {100 - report.buySharePct}% Sell
                    </span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-rose-500/70">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${Math.min(100, Math.max(5, report.buySharePct))}%` }}
                    />
                  </div>
                  <div className="text-xs text-slate-300">
                    {language === 'hi' ? report.whaleMomentumHi : report.whaleMomentumEn}
                  </div>
                </div>

                {/* Liquidity vs Market Cap Ratio Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-semibold text-slate-200">
                      {language === 'hi' ? 'लिक्विडिटी बनाम मार्केट कैप जांच' : 'Liquidity vs Market Cap Check'}
                    </span>
                    <span className="font-mono font-bold tabular-nums text-cyan-300">
                      {report.liquidityRatioPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full ${
                        report.liquidityRatioPct >= 3.5
                          ? 'bg-emerald-400'
                          : report.liquidityRatioPct >= 1.2
                          ? 'bg-amber-400'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(6, report.liquidityRatioPct * 4))}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-300">
                    {language === 'hi' ? report.liquidityVerdictHi : report.liquidityVerdictEn}
                  </p>
                </div>

                {/* 4 Audit Checks */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {report.checks.map((chk) => (
                    <div key={chk.id} className="flex items-start gap-2.5 border-t border-slate-800/80 pt-3">
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : chk.status === 'warn' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <div>
                        <div className="text-xs font-semibold text-slate-100">
                          {language === 'hi' ? chk.labelHi : chk.labelEn}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400 leading-relaxed">
                          {language === 'hi' ? chk.detailHi : chk.detailEn}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Direct Instant Swap / Buy Action Bar inside Scan Report */}
            <div
              className={`mt-6 flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                report.safetyScore >= 60
                  ? 'border-emerald-400/50 bg-emerald-950/20 shadow-[0_0_28px_rgba(16,185,129,0.16)]'
                  : 'border-amber-500/40 bg-amber-950/15'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold">
                  <span className={report.safetyScore >= 60 ? 'text-emerald-300' : 'text-amber-300'}>
                    {report.safetyScore >= 60
                      ? `✅ SAFETY VERIFIED (${report.safetyScore}/100) · READY FOR INSTANT TRADE`
                      : `⚠️ CAUTION (${report.safetyScore}/100) · VERIFY RISK BEFORE SWAPPING`}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Contract <span className="font-mono text-cyan-300">{shortenAddress(report.address, 8, 6)}</span> ({report.chainId}) · Pre-fills directly in 0.5% All-Chain Swap.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onQuickSwapToken(report)}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  report.safetyScore >= 60
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_26px_rgba(16,185,129,0.45)] hover:brightness-110'
                    : 'border border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                }`}
              >
                ⚡ Instant Swap / Buy {report.symbol} (0.5% Fee)
              </button>
            </div>
          </div>

          {/* 1-Click Viral AI Security Report Card */}
          <div className="rounded-xl border border-cyan-500/40 bg-gradient-to-br from-[#0B1726] via-[#09121E] to-[#081A18] p-5 sm:p-6 shadow-[0_0_35px_rgba(6,182,212,0.12)]">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-cyan-400">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>NEXACORE AI VERIFIED CARD</span>
                </div>
                <h4 className="font-display text-xl font-bold text-white">
                  {report.name} (${report.symbol}) · {language === 'hi' ? 'स्कोर' : 'Score'} {report.safetyScore}/100
                </h4>
                <p className="max-w-2xl text-sm text-slate-300">
                  {language === 'hi' ? report.summaryHi : report.summaryEn}
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs tabular-nums text-slate-300">
                  <span>Chain: {report.chainId}</span>
                  <span>Liquidity: {formatCompactUsd(report.liquidityUsd)}</span>
                  <span>MCap: {formatCompactUsd(report.marketCapUsd)}</span>
                  <span className={getScoreColor(report.safetyScore).text}>
                    Risk: {report.riskLevel}
                  </span>
                </div>
              </div>

              {/* 1-Click Viral Share Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(buildShareText(report))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  Share on WhatsApp
                </a>

                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(buildShareText(report))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  Share on X
                </a>

                <button
                  type="button"
                  onClick={() => handleCopyShare(report)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A1019] px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {copiedCard ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" /> Copy Card
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Auto-Trader Conversion Banner Below Scan Report */}
          <button
            type="button"
            onClick={onOpenVipSwapModal}
            className="w-full rounded-xl border border-cyan-500/35 bg-[#091321] px-5 py-4 text-left transition-all hover:border-emerald-400/60 hover:bg-[#0C1A2B] shadow-[0_0_25px_rgba(6,182,212,0.08)] cursor-pointer group"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm sm:text-base font-semibold text-slate-100 group-hover:text-white leading-snug">
                🤖 Want AI to auto-buy 90+ safe gems &amp; auto-sell at +20% profit while you sleep?{' '}
                <span className="text-emerald-400 font-bold">
                  Hold 10,000 $NXC to unlock 24/7 AI Auto-Trader →
                </span>
              </p>
              <span className="inline-flex items-center rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-bold text-emerald-300 shrink-0 self-start sm:self-center">
                Unlock VIP Pro
              </span>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
