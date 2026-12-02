import { Activity, Languages, RefreshCw, Search, TrendingUp, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEMO_WALLETS } from '../data/nexacoreData';
import { ConnectedWallet, Language, WalletPnlReport } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';
import { fetchLiveSolBalance } from '../utils/web3Wallet';

interface WalletPnlTabProps {
  walletInput: string;
  onWalletInputChange: (val: string) => void;
  onAnalyzeWallet: (addressOverride?: string) => void;
  pnlReport: WalletPnlReport | null;
  connectedWallet: ConnectedWallet | null;
  language: Language;
  onToggleLanguage: (lang: Language) => void;
  onConnectPhantom: () => void;
}

export default function WalletPnlTab({
  walletInput,
  onWalletInputChange,
  onAnalyzeWallet,
  pnlReport,
  connectedWallet,
  language,
  onToggleLanguage,
  onConnectPhantom,
}: WalletPnlTabProps) {
  const [solBalance, setSolBalance] = useState<number>(0);
  const [isRefreshingBal, setIsRefreshingBal] = useState(false);

  const loadBalance = async () => {
    if (!connectedWallet || connectedWallet.provider !== 'phantom') {
      setSolBalance(0);
      return;
    }
    setIsRefreshingBal(true);
    try {
      const bal = await fetchLiveSolBalance(connectedWallet.address);
      setSolBalance(bal);
    } finally {
      setIsRefreshingBal(false);
    }
  };

  useEffect(() => {
    void loadBalance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectedWallet?.address]);

  return (
    <div className="space-y-6">
      {/* Live Solana Portfolio Balance Card */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {language === 'hi' ? 'लाइव Solana वॉलेट बैलेंस' : 'Live Solana Wallet Balance'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-400">
              {language === 'hi'
                ? 'असली SOL बैलेंस और AI पोर्टफोलियो स्वास्थ्य देखने के लिए Phantom कनेक्ट करें।'
                : 'Connect Phantom to inspect your real-time on-chain SOL balance and portfolio PnL.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg border border-slate-800 bg-[#06090F] px-4 py-2 font-mono text-xs tabular-nums">
              <span className="text-slate-400 mr-2">SOL Balance:</span>
              <span className="text-emerald-400 font-bold">{solBalance.toFixed(4)} SOL</span>
            </div>
            {connectedWallet ? (
              <button
                type="button"
                disabled={isRefreshingBal}
                onClick={() => void loadBalance()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingBal ? 'animate-spin' : ''}`} />
                Refresh Live Balance
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectPhantom}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5" />
                Connect Phantom
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                Wallet Profit/Loss (PnL) AI Analyzer
              </h2>
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                100% Free Scans
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-400">
              Evaluate past trade win-rate, realized PnL performance, and Smart Money conviction across Solana &amp; EVM chains.
            </p>
          </div>
          {connectedWallet && (
            <button
              type="button"
              onClick={() => {
                onWalletInputChange(connectedWallet.address);
                onAnalyzeWallet(connectedWallet.address);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 shrink-0 cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" /> Scan My Connected Wallet
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAnalyzeWallet();
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              type="text"
              value={walletInput}
              onChange={(e) => onWalletInputChange(e.target.value)}
              placeholder="Enter any Solana or Ethereum/Base/BSC wallet address..."
              className="w-full rounded-lg border border-slate-700/90 bg-[#06090F] py-3 pl-10 pr-4 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-1 focus:ring-cyan-400"
              aria-label="Wallet address"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            Analyze Wallet PnL
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span>Demo Whale Addresses:</span>
          {DEMO_WALLETS.map((w) => (
            <button
              key={w.address}
              type="button"
              onClick={() => {
                onWalletInputChange(w.address);
                onAnalyzeWallet(w.address);
              }}
              className="font-mono text-emerald-400 hover:text-emerald-300 underline underline-offset-4 cursor-pointer"
            >
              {w.label}
            </button>
          ))}
        </div>
      </div>

      {!pnlReport ? (
        <div className="rounded-xl border border-slate-800/80 bg-[#0B121F]/60 p-8 text-center">
          <TrendingUp className="mx-auto h-10 w-10 text-emerald-400/80" aria-hidden="true" />
          <h3 className="mt-3 font-display text-lg font-semibold text-white">
            Track Smart Money &amp; Realized PnL
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-400">
            Enter a trader wallet address above or pick one of the Demo Whale Addresses to inspect 30-day win rate, Smart Money score, and top closed positions.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 space-y-6">
          <div className="flex flex-col gap-4 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-mono text-cyan-400">{pnlReport.chainType}</div>
              <h3 className="mt-1 font-mono text-lg font-bold text-white break-all">
                {shortenAddress(pnlReport.address, 10, 8)}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {language === 'hi' ? pnlReport.archetypeHi : pnlReport.archetypeEn} · Scanned at {pnlReport.scannedAt}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Languages className="h-4 w-4 text-cyan-400" aria-hidden="true" />
              <div className="inline-flex rounded-lg border border-slate-700 bg-[#06090F] p-1">
                <button
                  type="button"
                  onClick={() => onToggleLanguage('en')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    language === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => onToggleLanguage('hi')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    language === 'hi' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  हिंदी (Hindi)
                </button>
              </div>
            </div>
          </div>

          {/* 4 KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 border-b border-slate-800/80 pb-5">
            <div>
              <div className="text-xs text-slate-400">{language === 'hi' ? 'ट्रेड विन-रेट' : 'Trade Win-Rate'}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-400">
                {pnlReport.winRatePct}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{language === 'hi' ? 'अनुमानित 30d PnL' : 'Estimated 30d PnL'}</div>
              <div
                className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                  pnlReport.estimatedPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {pnlReport.estimatedPnlUsd >= 0 ? '+' : '-'}${Math.abs(pnlReport.estimatedPnlUsd).toLocaleString()}
                <span className="ml-1.5 text-xs font-medium">
                  ({pnlReport.estimatedPnlPct >= 0 ? '+' : ''}{pnlReport.estimatedPnlPct}%)
                </span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{language === 'hi' ? 'स्मार्ट मनी स्कोर' : 'Smart Money Score'}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-300">
                {pnlReport.smartMoneyScore} <span className="text-sm text-slate-500">/ 100</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">{language === 'hi' ? '30d ट्रेड / औसत होल्ड' : '30d Trades · Avg Hold'}</div>
              <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                {pnlReport.totalTrades30d} <span className="text-sm text-slate-400">· {pnlReport.avgHoldTime}</span>
              </div>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            {language === 'hi' ? pnlReport.verdictHi : pnlReport.verdictEn}
          </p>

          {/* Compact Trade Ledger Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">{language === 'hi' ? 'टोकन' : 'Token'}</th>
                  <th className="py-2.5 pr-4 font-medium">{language === 'hi' ? 'नेटवर्क' : 'Chain'}</th>
                  <th className="py-2.5 pr-4 font-medium text-right">{language === 'hi' ? 'एंट्री' : 'Entry'}</th>
                  <th className="py-2.5 pr-4 font-medium text-right">{language === 'hi' ? 'एग्जिट' : 'Exit'}</th>
                  <th className="py-2.5 pr-4 font-medium text-right">{language === 'hi' ? 'रियलाइज्ड PnL' : 'Realized PnL'}</th>
                  <th className="py-2.5 font-medium text-right">{language === 'hi' ? 'होल्ड समय' : 'Hold'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                {pnlReport.topTrades.map((trade, idx) => (
                  <tr key={`${trade.token}-${idx}`} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 pr-4 font-semibold text-white">${trade.token}</td>
                    <td className="py-3 pr-4 font-sans text-slate-300">{trade.chain}</td>
                    <td className="py-3 pr-4 text-right text-slate-300">${trade.entryUsd.toLocaleString()}</td>
                    <td className="py-3 pr-4 text-right text-slate-300">${trade.exitUsd.toLocaleString()}</td>
                    <td className={`py-3 pr-4 text-right font-semibold ${trade.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {trade.pnlUsd >= 0 ? '+' : '-'}${Math.abs(trade.pnlUsd).toLocaleString()} ({trade.roiPct >= 0 ? '+' : ''}{trade.roiPct}%)
                    </td>
                    <td className="py-3 text-right text-slate-400">{trade.holdDuration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
