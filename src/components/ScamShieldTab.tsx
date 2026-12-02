import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { CREATOR_SOL_WALLET, DEMO_TOKENS } from '../data/nexacoreData';
import { ChainId, Language, QuickBuyReceipt, TokenSecurityReport } from '../types/nexacore';
import { formatCompactUsd, formatTokenPrice, shortenAddress } from '../utils/securityEngine';
import LivePriceChart from './LivePriceChart';

interface ScamShieldTabProps {
  addressInput: string;
  onAddressInputChange: (val: string) => void;
  onRunScan: (addressOverride?: string, chainOverride?: ChainId) => void;
  report: TokenSecurityReport | null;
  isLoading: boolean;
  errorMsg: string | null;
  language: Language;
  onQuickSwapToken: (report: TokenSecurityReport) => void;
  onQuickBuyAmount: (report: TokenSecurityReport, solAmount: number) => void;
  quickBuyLoadingAmount: number | null;
  quickBuyReceipt: QuickBuyReceipt | null;
  quickBuyError: string | null;
  isDirectBuyHighlight: boolean;
  onOpenVipSwapModal: () => void;
}

const QUICK_TEST_COINS = DEMO_TOKENS.filter((t) =>
  ['BONK', 'WIF', 'PEPE', 'BRETT'].includes(t.symbol)
);

export default function ScamShieldTab({
  addressInput,
  onAddressInputChange,
  onRunScan,
  report,
  isLoading,
  errorMsg,
  language,
  onQuickSwapToken,
  onQuickBuyAmount,
  quickBuyLoadingAmount,
  quickBuyReceipt,
  quickBuyError,
  isDirectBuyHighlight,
  onOpenVipSwapModal,
}: ScamShieldTabProps) {
  const [copiedCard, setCopiedCard] = useState(false);

  const buildShareText = (rep: TokenSecurityReport) => {
    const baseUrl =
      typeof window !== 'undefined' ? window.location.origin + window.location.pathname : 'https://nexacore.ai/';
    const buyDeepLink = `${baseUrl}?buy=${encodeURIComponent(rep.address)}`;
    if (language === 'hi') {
      return `NexaCore AI ($NXC)\n${rep.name} (${rep.symbol}) · स्कोर: ${rep.safetyScore}/100\nलिक्विडिटी: ${formatCompactUsd(rep.liquidityUsd)} | MCap: ${formatCompactUsd(rep.marketCapUsd)}\n1-क्लिक सुरक्षित खरीदें: ${buyDeepLink}`;
    }
    return `NexaCore AI ($NXC)\n${rep.name} (${rep.symbol}) · Score: ${rep.safetyScore}/100\nLiquidity: ${formatCompactUsd(rep.liquidityUsd)} | MCap: ${formatCompactUsd(rep.marketCapUsd)}\n1-Click Safe Buy: ${buyDeepLink}`;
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

  const gaugeRadius = 42;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;

  return (
    <div className="space-y-5">
      {/* Clean Search Panel */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            {language === 'hi' ? 'AI टोकन स्कैनर' : 'AI Token Scanner'}
          </h1>
          <span className="font-mono text-xs font-semibold text-emerald-400">
            100% Free Scans • 0.5% Trade Fee
          </span>
        </div>

        {/* Big Clean Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunScan();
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
              value={addressInput}
              onChange={(e) => onAddressInputChange(e.target.value)}
              placeholder="Paste Token Address (Solana, ETH, BSC, Base)..."
              className="w-full rounded-xl border border-slate-700/90 bg-[#06090F] py-3.5 pl-11 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              aria-label="Paste Token Address"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-6 py-3.5 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            {isLoading ? 'Scanning...' : 'Scan Token'}
          </button>
        </form>

        {/* 4 Quick-Test Coin Pills (BONK, WIF, PEPE, BRETT) */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Quick Test:</span>
          {QUICK_TEST_COINS.map((coin) => (
            <button
              key={coin.symbol}
              type="button"
              disabled={isLoading}
              onClick={() => {
                onAddressInputChange(coin.address);
                onRunScan(coin.address, coin.chain as ChainId);
              }}
              className="rounded-lg border border-slate-700/80 bg-[#070B13] px-3 py-1.5 font-mono text-xs font-semibold text-cyan-300 hover:border-cyan-400/60 hover:bg-cyan-500/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              {coin.symbol}
            </button>
          ))}
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-6 space-y-4 animate-pulse">
          <div className="h-6 w-48 rounded bg-slate-800" />
          <div className="h-40 rounded-lg bg-slate-800/60" />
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
              const first = QUICK_TEST_COINS[0];
              onAddressInputChange(first.address);
              onRunScan(first.address, first.chain as ChainId);
            }}
            className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 shrink-0 cursor-pointer"
          >
            Try {QUICK_TEST_COINS[0].symbol}
          </button>
        </div>
      )}

      {/* Clean Scan Result */}
      {!isLoading && report && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 space-y-5">
            {/* Top Summary: Token + Safety Score (0-100) + AI Verdict (BUY / WAIT / AVOID) */}
            <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-2xl font-bold text-white">
                    {report.name} <span className="font-mono text-cyan-400">${report.symbol}</span>
                  </h2>
                  <span
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs font-extrabold ${
                      getVerdict(report.entryVerdict).classes
                    }`}
                  >
                    {getVerdict(report.entryVerdict).label}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-400">
                  <span>{report.chainId}</span>
                  <span>·</span>
                  <span>{shortenAddress(report.address, 6, 4)}</span>
                  <span>·</span>
                  <a
                    href={report.dexUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300"
                  >
                    Pool <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 pt-1">
                  {language === 'hi' ? report.summaryHi : report.summaryEn}
                </p>
              </div>

              {/* Clean 0-100 Safety Score Ring */}
              <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-[#070B13] px-4 py-3 shrink-0 self-start sm:self-center">
                <div className="relative h-24 w-24 flex items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                    <circle cx="50" cy="50" r={gaugeRadius} fill="none" stroke="#1E293B" strokeWidth="8" />
                    <circle
                      cx="50"
                      cy="50"
                      r={gaugeRadius}
                      fill="none"
                      stroke={getScoreStyle(report.safetyScore).stroke}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={gaugeCircumference}
                      strokeDashoffset={
                        gaugeCircumference - (report.safetyScore / 100) * gaugeCircumference
                      }
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className={`font-mono text-2xl font-bold tabular-nums ${getScoreStyle(report.safetyScore).text}`}>
                      {report.safetyScore}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">/ 100</span>
                  </div>
                </div>
                <div className="text-xs font-mono">
                  <div className="text-slate-400">Safety Score</div>
                  <div className={`mt-0.5 font-bold ${getScoreStyle(report.safetyScore).text}`}>
                    {report.riskLevel} RISK
                  </div>
                </div>
              </div>
            </div>

            {/* 1-Click Quick-Buy Strip (0.5% Fee) */}
            <div
              id="quick-buy-strip"
              className={`rounded-xl border p-4 transition-all ${
                isDirectBuyHighlight
                  ? 'border-emerald-400 bg-gradient-to-r from-emerald-950/50 via-[#0A1A26] to-cyan-950/40 ring-2 ring-emerald-400/50'
                  : report.safetyScore >= 60
                  ? 'border-emerald-500/40 bg-emerald-950/15'
                  : 'border-amber-500/40 bg-amber-950/15'
              }`}
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-white">
                    <Zap className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    ⚡ 1-Click Safe Buy (Anti-MEV Protected • 0.5% Fee)
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    0.5% Fee → Team Wallet ({shortenAddress(CREATOR_SOL_WALLET, 4, 4)})
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[0.1, 0.5, 1].map((solAmt) => {
                    const isBusy = quickBuyLoadingAmount === solAmt;
                    const anyBusy = quickBuyLoadingAmount !== null;
                    return (
                      <button
                        key={solAmt}
                        type="button"
                        disabled={anyBusy}
                        onClick={() => onQuickBuyAmount(report, solAmt)}
                        className={`rounded-lg px-4 py-2.5 font-mono text-xs sm:text-sm font-extrabold transition-all whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                          report.safetyScore >= 60
                            ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.3)] hover:brightness-110'
                            : 'border border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                        }`}
                      >
                        {isBusy ? 'Confirming...' : `Buy ${solAmt} SOL`}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onQuickSwapToken(report)}
                    className="rounded-lg border border-slate-700 bg-[#070B13] px-3 py-2.5 text-xs font-semibold text-cyan-300 hover:border-cyan-500/50 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Custom Swap →
                  </button>
                </div>
              </div>

              {quickBuyError && (
                <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 font-mono text-xs text-rose-300">
                  {quickBuyError}
                </div>
              )}

              {quickBuyReceipt &&
                quickBuyReceipt.txHash &&
                quickBuyReceipt.tokenAddress.toLowerCase() === report.address.toLowerCase() && (
                  <div className="mt-3 rounded-lg border border-emerald-400/50 bg-[#061312] p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        Confirmed On-Chain · {quickBuyReceipt.solAmount} SOL → ~
                        {quickBuyReceipt.estimatedTokens.toLocaleString(undefined, { maximumFractionDigits: 2 })}{' '}
                        {quickBuyReceipt.tokenSymbol}
                      </span>
                      <a
                        href={`https://solscan.io/tx/${quickBuyReceipt.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-300 hover:text-cyan-200 underline"
                      >
                        Solscan TX: {shortenAddress(quickBuyReceipt.txHash, 8, 6)}
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}
            </div>

            {/* 4 Key Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg border border-slate-800/80 bg-[#070B13] p-4 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-400">Spot Price</div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                  {formatTokenPrice(report.priceUsd)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Liquidity</div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-cyan-300">
                  {formatCompactUsd(report.liquidityUsd)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Market Cap</div>
                <div className="mt-0.5 text-sm sm:text-base font-bold text-white">
                  {formatCompactUsd(report.marketCapUsd)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">24h Buys / Sells</div>
                <div className="mt-0.5 text-sm sm:text-base font-bold">
                  <span className="text-emerald-400">{report.buys24h.toLocaleString()}</span>
                  <span className="text-slate-600 mx-1">/</span>
                  <span className="text-rose-400">{report.sells24h.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Live Chart */}
            <LivePriceChart
              symbol={report.symbol}
              chainLabel={report.chainId}
              entryPrice={report.priceUsd > 0 ? report.priceUsd : 0.0001}
              currentPrice={report.priceUsd > 0 ? report.priceUsd : 0.0001}
              takeProfitPct={20}
              stopLossPrice={report.priceUsd > 0 ? report.priceUsd : 0.0001}
              stopLossLabel="Break-Even"
              dexChainId={report.chainId}
              pairAddress={report.pairAddress}
            />

            {/* Compact Share Row + Auto-Bot Prompt */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(buildShareText(report))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  WhatsApp
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(buildShareText(report))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Share X
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyShare(report)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#070B13] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  {copiedCard ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy ?buy= Link
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenVipSwapModal}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                🤖 Hold 50,000 $NXC to unlock 24/7 AI Auto-Bot →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
