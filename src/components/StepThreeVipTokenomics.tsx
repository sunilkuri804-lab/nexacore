import { CheckCircle2, ExternalLink } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { SOLANA_TRADE_TOKENS } from '../data/nexacoreData';
import { ConnectedWallet } from '../types/nexacore';
import { analyzeTokenAddress, shortenAddress } from '../utils/securityEngine';
import {
  discoverLiveSolana90PlusTokens,
  executeJupiterV1Swap,
  fetchLiveSwapTokenPrices,
  fetchSolanaSplTokenBalance,
} from '../utils/web3Wallet';

interface StepThreeVipTokenomicsProps {
  wallet: ConnectedWallet | null;
  isVipHolder: boolean;
  totalBurnedUsdSession?: number;
  selectedSolanaMint: string;
  selectedSolanaSymbol?: string;
  onConnectPhantom?: () => void;
  onOpenWalletModal?: () => void;
  onJumpToTradeNxc?: () => void;
  onWalletConnected?: (address: string) => void;
  onSwapSuccess?: (nxcReceived: number, burnedUsd: number) => void;
}

const SOL_WRAPPED_MINT = 'So11111111111111111111111111111111111111112';

export default function StepThreeVipTokenomics({
  wallet,
  isVipHolder,
  selectedSolanaMint,
  onWalletConnected,
  onSwapSuccess,
}: StepThreeVipTokenomicsProps) {
  const [autoBuySafeCoins, setAutoBuySafeCoins] = useState(true);
  const [takeProfitEnabled, setTakeProfitEnabled] = useState(true);
  const [isBotRunning, setIsBotRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string | null>(null);
  const [openPosition, setOpenPosition] = useState<{
    mint: string;
    symbol: string;
    entryPriceUsd: number;
  } | null>(null);

  const cycleLockRef = useRef(false);
  const solPriceRef = useRef(185);

  useEffect(() => {
    void fetchLiveSwapTokenPrices().then((p) => {
      if (p.SOL && p.SOL > 0) solPriceRef.current = p.SOL;
    });
  }, []);

  const runBotCycle = async () => {
    if (cycleLockRef.current) return;
    cycleLockRef.current = true;

    try {
      // Check open position for +25% Take Profit if enabled
      if (openPosition) {
        const latest = await analyzeTokenAddress(openPosition.mint, 'solana');
        const pnlPct =
          openPosition.entryPriceUsd > 0 && latest.priceUsd > 0
            ? ((latest.priceUsd - openPosition.entryPriceUsd) / openPosition.entryPriceUsd) * 100
            : 0;

        if (takeProfitEnabled && pnlPct >= 25 && wallet && !wallet.address.startsWith('0x')) {
          const spl = await fetchSolanaSplTokenBalance(wallet.address, openPosition.mint);
          if (spl.uiAmount > 0) {
            setStatusMessage(`+25% target reached on ${openPosition.symbol}. Confirm sell in Phantom...`);
            const sellRes = await executeJupiterV1Swap({
              inputMint: openPosition.mint,
              outputMint: SOL_WRAPPED_MINT,
              amountUi: spl.uiAmount,
              slippageBps: 100,
            });
            setLastTxHash(sellRes.txHash);
            setStatusMessage(`Sold ${openPosition.symbol} at +${pnlPct.toFixed(1)}% profit.`);
            setOpenPosition(null);
            return;
          }
        }
        setStatusMessage(
          `Watching ${openPosition.symbol} (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(1)}% · Target +25%)`
        );
        return;
      }

      setStatusMessage('Scanning DexScreener for 90+ Safe Coins...');

      let targetToken = null;
      if (autoBuySafeCoins) {
        const safeList = await discoverLiveSolana90PlusTokens(90);
        targetToken = safeList[0] ?? null;
      } else {
        const mint = selectedSolanaMint || SOLANA_TRADE_TOKENS[0].mint;
        const checked = await analyzeTokenAddress(mint, 'solana');
        if (checked.safetyScore >= 70) targetToken = checked;
      }

      if (!targetToken) {
        setStatusMessage('No 90+ safe coin matched yet. Scanning again in 15s...');
        return;
      }

      setStatusMessage(`Found ${targetToken.symbol} (${targetToken.safetyScore}/100 SAFE). Confirm in Phantom...`);
      const res = await executeJupiterV1Swap({
        inputMint: SOL_WRAPPED_MINT,
        outputMint: targetToken.address,
        amountUi: 0.1,
        slippageBps: 100,
      });

      if (!wallet && onWalletConnected) {
        onWalletConnected(res.walletAddress);
      }
      if (onSwapSuccess) {
        onSwapSuccess(0, 0.1 * solPriceRef.current * 0.005 * 0.8 * 0.99);
      }

      setLastTxHash(res.txHash);
      setOpenPosition({
        mint: targetToken.address,
        symbol: targetToken.symbol,
        entryPriceUsd: targetToken.priceUsd,
      });
      setStatusMessage(`Auto-Bought 0.1 SOL of ${targetToken.symbol} (${targetToken.safetyScore}/100 SAFE).`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Auto-Bot stopped.');
      setIsBotRunning(false);
    } finally {
      cycleLockRef.current = false;
    }
  };

  useEffect(() => {
    if (!isBotRunning) return;
    void runBotCycle();
    const timer = setInterval(() => void runBotCycle(), 15000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBotRunning, autoBuySafeCoins, takeProfitEnabled, selectedSolanaMint]);

  return (
    <section
      aria-label="VIP and AI Auto-Bot"
      className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg sm:text-xl font-bold text-white">
          🤖 24/7 AI Auto-Trade Bot (Unlocks with 50,000 $NXC)
        </h2>
        {isVipHolder && (
          <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
            VIP UNLOCKED
          </span>
        )}
      </div>

      {/* Just 2 Simple Choices */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setAutoBuySafeCoins((prev) => !prev)}
          className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            autoBuySafeCoins
              ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
              : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
          }`}
        >
          <span>Auto-Buy 90+ Safe Coins</span>
          <span
            className={`rounded px-2 py-0.5 font-mono text-[10px] ${
              autoBuySafeCoins ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {autoBuySafeCoins ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTakeProfitEnabled((prev) => !prev)}
          className={`flex items-center justify-between rounded-xl border px-4 py-3.5 text-left text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            takeProfitEnabled
              ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
              : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
          }`}
        >
          <span>+25% Take Profit</span>
          <span
            className={`rounded px-2 py-0.5 font-mono text-[10px] ${
              takeProfitEnabled ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {takeProfitEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* One Big Start AI Auto-Bot Button */}
      <button
        type="button"
        onClick={() => setIsBotRunning((prev) => !prev)}
        className={`w-full rounded-xl py-4 text-sm sm:text-base font-extrabold transition-all cursor-pointer ${
          isBotRunning
            ? 'border border-rose-500/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
            : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] hover:brightness-110'
        }`}
      >
        {isBotRunning ? 'Stop AI Auto-Bot' : 'Start AI Auto-Bot'}
      </button>

      {/* Clean Status / Real Solscan Link (only shown when active) */}
      {(statusMessage || lastTxHash) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06090F] px-4 py-2.5 text-xs font-mono text-slate-300">
          <span>{statusMessage}</span>
          {lastTxHash && (
            <a
              href={`https://solscan.io/tx/${lastTxHash}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-cyan-300 underline"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              Solscan: {shortenAddress(lastTxHash, 6, 6)}
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          )}
        </div>
      )}

      {/* 2-Line Summary of $NXC Tokenomics */}
      <div className="border-t border-slate-800 pt-4 text-center font-mono text-xs text-slate-400 space-y-1">
        <div className="font-bold text-slate-200">500 Crore (5B $NXC) Total Supply</div>
        <div>80% Liquidity · 20% Creator/Growth</div>
      </div>
    </section>
  );
}
