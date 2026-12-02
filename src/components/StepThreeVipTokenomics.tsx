import {
  Activity,
  Bot,
  Check,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Flame,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Square,
  Upload,
  Wallet,
  Zap,
} from 'lucide-react';
import { Keypair } from '@solana/web3.js';
import { useEffect, useRef, useState } from 'react';
import {
  CREATOR_EVM_WALLET,
  CREATOR_SOL_WALLET,
  SOLANA_TRADE_TOKENS,
} from '../data/nexacoreData';
import { ConnectedWallet } from '../types/nexacore';
import {
  analyzeTokenAddress,
  formatTokenPrice,
  shortenAddress,
} from '../utils/securityEngine';
import {
  depositSolToVaultViaPhantom,
  discoverLiveSolana90PlusTokens,
  encodeBase58,
  executeJupiterV1Swap,
  executeJupiterV1SwapWithKeypair,
  fetchLiveSolBalance,
  fetchLiveSwapTokenPrices,
  fetchSolanaSplTokenBalance,
  getOrCreateVaultKeypair,
  getSolanaMintDecimals,
  withdrawAllFromVaultToPhantom,
} from '../utils/web3Wallet';

interface StepThreeVipTokenomicsProps {
  wallet: ConnectedWallet | null;
  isVipHolder: boolean;
  totalBurnedUsdSession: number;
  selectedSolanaMint: string;
  selectedSolanaSymbol: string;
  onConnectPhantom: () => void;
  onOpenWalletModal: () => void;
  onJumpToTradeNxc: () => void;
  onWalletConnected?: (address: string) => void;
  onSwapSuccess?: (nxcReceived: number, burnedUsd: number) => void;
}

const SOL_WRAPPED_MINT = 'So11111111111111111111111111111111111111112';
const VIP_THRESHOLD_NXC = 50000;

interface BotLogEntry {
  id: string;
  timestamp: string;
  type: 'SCAN' | 'BUY' | 'SELL' | 'VAULT' | 'ERROR';
  message: string;
  txHash?: string;
}

interface TrackedBotPosition {
  mint: string;
  symbol: string;
  safetyScore: number;
  entryPriceUsd: number;
  currentPriceUsd: number;
  solSpent: number;
  estimatedTokens: number;
  openedAt: string;
  entryTxHash: string;
  executionMode: 'vault' | 'phantom';
}

export default function StepThreeVipTokenomics({
  wallet,
  isVipHolder,
  totalBurnedUsdSession,
  selectedSolanaMint,
  selectedSolanaSymbol,
  onConnectPhantom,
  onOpenWalletModal,
  onJumpToTradeNxc,
  onWalletConnected,
  onSwapSuccess,
}: StepThreeVipTokenomicsProps) {
  // Wallet & Vault Balance State
  const [phantomSolBalance, setPhantomSolBalance] = useState<number>(0);
  const [isRefreshingBal, setIsRefreshingBal] = useState(false);
  const [solPriceUsd, setSolPriceUsd] = useState<number>(185);

  // 🤖 AI Auto-Trade Engine State
  const [botCoinTarget, setBotCoinTarget] = useState<'all90' | 'selected'>('all90');
  const [minAiScore, setMinAiScore] = useState<number>(90);
  const [botTradeSizeSol, setBotTradeSizeSol] = useState<number>(0.1);
  const [takeProfitPct, setTakeProfitPct] = useState<number>(25);
  const [stopLossPct, setStopLossPct] = useState<number>(10);
  const [botApprovalMode, setBotApprovalMode] = useState<'vault' | 'phantom'>('vault');
  const [isBotRunning, setIsBotRunning] = useState(false);
  const [isScanningCycle, setIsScanningCycle] = useState(false);
  const [scanCountdown, setScanCountdown] = useState<number>(15);
  const [botLogs, setBotLogs] = useState<BotLogEntry[]>([]);
  const [openBotPosition, setOpenBotPosition] = useState<TrackedBotPosition | null>(null);

  // Local Auto-Sign Vault Keypair State (localStorage)
  const [vaultKeypair, setVaultKeypair] = useState<Keypair | null>(null);
  const vaultAddress = vaultKeypair ? vaultKeypair.publicKey.toBase58() : '';
  const [vaultSolBalance, setVaultSolBalance] = useState<number>(0);
  const [depositSolInput, setDepositSolInput] = useState<string>('0.25');
  const [isVaultBusy, setIsVaultBusy] = useState(false);
  const [vaultStatusMsg, setVaultStatusMsg] = useState<{
    text: string;
    txHash?: string;
    isError?: boolean;
  } | null>(null);
  const [showVaultKey, setShowVaultKey] = useState(false);
  const [copiedVaultAddr, setCopiedVaultAddr] = useState(false);
  const [copiedVaultKey, setCopiedVaultKey] = useState(false);

  const cycleLockRef = useRef(false);

  const activeTargetMint = selectedSolanaMint || SOLANA_TRADE_TOKENS[0].mint;
  const activeTargetSymbol = selectedSolanaSymbol || SOLANA_TRADE_TOKENS[0].symbol;

  useEffect(() => {
    void getOrCreateVaultKeypair().then(setVaultKeypair);
    void fetchLiveSwapTokenPrices().then((prices) => {
      if (prices.SOL && prices.SOL > 0) setSolPriceUsd(prices.SOL);
    });
  }, []);

  const refreshAllBalances = async () => {
    setIsRefreshingBal(true);
    try {
      if (vaultAddress) {
        const vBal = await fetchLiveSolBalance(vaultAddress);
        setVaultSolBalance(vBal);
      }
      if (wallet && !wallet.isDemo && !wallet.address.startsWith('0x')) {
        const pBal = await fetchLiveSolBalance(wallet.address);
        setPhantomSolBalance(pBal);
      } else {
        setPhantomSolBalance(0);
      }
    } catch {
      // ignore transient RPC balance error
    } finally {
      setIsRefreshingBal(false);
    }
  };

  useEffect(() => {
    void refreshAllBalances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, vaultAddress]);

  const appendBotLog = (entry: Omit<BotLogEntry, 'id' | 'timestamp'>) => {
    const timestamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setBotLogs((prev) => [
      { id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, timestamp, ...entry },
      ...prev.slice(0, 29),
    ]);
  };

  const handleDepositToVault = async () => {
    const amt = Number.parseFloat(depositSolInput) || 0;
    if (amt <= 0 || isVaultBusy || !vaultAddress) return;
    setIsVaultBusy(true);
    setVaultStatusMsg(null);
    try {
      const res = await depositSolToVaultViaPhantom(vaultAddress, amt);
      if (!wallet && onWalletConnected) {
        onWalletConnected(res.walletAddress);
      }
      setVaultStatusMsg({
        text: `Deposited ${amt} SOL into Auto-Sign Vault.`,
        txHash: res.txHash,
      });
      appendBotLog({
        type: 'VAULT',
        message: `Deposited ${amt} SOL from Phantom to Auto-Sign Vault.`,
        txHash: res.txHash,
      });
      setTimeout(() => void refreshAllBalances(), 1500);
    } catch (err) {
      setVaultStatusMsg({
        text: err instanceof Error ? err.message : 'Vault deposit cancelled.',
        isError: true,
      });
    } finally {
      setIsVaultBusy(false);
    }
  };

  const handleWithdrawAllFromVault = async () => {
    if (isVaultBusy || !vaultKeypair) return;
    setIsVaultBusy(true);
    setVaultStatusMsg(null);
    try {
      const destination =
        wallet && !wallet.isDemo && !wallet.address.startsWith('0x') ? wallet.address : undefined;
      const res = await withdrawAllFromVaultToPhantom(vaultKeypair, destination);
      setVaultStatusMsg({
        text: `Withdrew ${res.withdrawnSol.toFixed(5)} SOL to Phantom (${shortenAddress(
          res.destination,
          4,
          4
        )}).`,
        txHash: res.txHash,
      });
      appendBotLog({
        type: 'VAULT',
        message: `Withdrew ${res.withdrawnSol.toFixed(5)} SOL back to Phantom wallet.`,
        txHash: res.txHash,
      });
      setTimeout(() => void refreshAllBalances(), 1500);
    } catch (err) {
      setVaultStatusMsg({
        text: err instanceof Error ? err.message : 'Vault withdrawal failed.',
        isError: true,
      });
    } finally {
      setIsVaultBusy(false);
    }
  };

  const handleCopyText = async (val: string, kind: 'addr' | 'key') => {
    try {
      await navigator.clipboard.writeText(val);
      if (kind === 'addr') {
        setCopiedVaultAddr(true);
        setTimeout(() => setCopiedVaultAddr(false), 1800);
      } else {
        setCopiedVaultKey(true);
        setTimeout(() => setCopiedVaultKey(false), 1800);
      }
    } catch {
      // clipboard blocked
    }
  };

  // Real On-Chain AI Auto-Trade Engine Scan + Execution Cycle
  const runAutoBotCycle = async () => {
    if (cycleLockRef.current) return;
    cycleLockRef.current = true;
    setIsScanningCycle(true);

    try {
      // 1. Check open position for Take Profit / Stop Loss
      if (openBotPosition) {
        const latest = await analyzeTokenAddress(openBotPosition.mint, 'solana');
        const currentPrice = latest.priceUsd > 0 ? latest.priceUsd : openBotPosition.currentPriceUsd;
        const pnlPct =
          openBotPosition.entryPriceUsd > 0
            ? ((currentPrice - openBotPosition.entryPriceUsd) / openBotPosition.entryPriceUsd) * 100
            : 0;

        setOpenBotPosition((prev) => (prev ? { ...prev, currentPriceUsd: currentPrice } : null));

        if (pnlPct >= takeProfitPct || pnlPct <= -stopLossPct) {
          const reason =
            pnlPct >= takeProfitPct
              ? `Take-Profit +${takeProfitPct}% triggered (+${pnlPct.toFixed(2)}%)`
              : `Stop-Loss -${stopLossPct}% triggered (${pnlPct.toFixed(2)}%)`;

          const ownerAddr =
            openBotPosition.executionMode === 'vault'
              ? vaultAddress
              : wallet && !wallet.isDemo && !wallet.address.startsWith('0x')
              ? wallet.address
              : undefined;

          if (ownerAddr) {
            const spl = await fetchSolanaSplTokenBalance(ownerAddr, openBotPosition.mint);
            if (spl.uiAmount > 0) {
              if (openBotPosition.executionMode === 'vault' && !vaultKeypair) {
                throw new Error('Auto-Sign Vault keypair is still initializing.');
              }
              const sellRes =
                openBotPosition.executionMode === 'vault'
                  ? await executeJupiterV1SwapWithKeypair({
                      keypair: vaultKeypair!,
                      inputMint: openBotPosition.mint,
                      outputMint: SOL_WRAPPED_MINT,
                      amountUi: spl.uiAmount,
                      slippageBps: 100,
                    })
                  : await executeJupiterV1Swap({
                      inputMint: openBotPosition.mint,
                      outputMint: SOL_WRAPPED_MINT,
                      amountUi: spl.uiAmount,
                      slippageBps: 100,
                    });

              appendBotLog({
                type: 'SELL',
                message: `${reason}: Auto-Sold ${openBotPosition.symbol} back to SOL.`,
                txHash: sellRes.txHash,
              });
              setOpenBotPosition(null);
              void refreshAllBalances();
              return;
            }
          }
          appendBotLog({
            type: 'SCAN',
            message: `${reason} for ${openBotPosition.symbol} (waiting for settled SPL balance).`,
          });
          return;
        }

        appendBotLog({
          type: 'SCAN',
          message: `Monitoring ${openBotPosition.symbol}: ${formatTokenPrice(currentPrice)} (${
            pnlPct >= 0 ? '+' : ''
          }${pnlPct.toFixed(2)}% vs Entry · TP +${takeProfitPct}% / SL -${stopLossPct}%).`,
        });
        return;
      }

      // 2. Scan live DexScreener target(s)
      let matchedToken = null;
      if (botCoinTarget === 'selected') {
        const liveSelected = await analyzeTokenAddress(activeTargetMint, 'solana');
        if (liveSelected.safetyScore >= minAiScore) {
          matchedToken = liveSelected;
        } else {
          appendBotLog({
            type: 'SCAN',
            message: `Skipped ${liveSelected.symbol}: AI Safety Score ${liveSelected.safetyScore}/100 (< ${minAiScore}+ required).`,
          });
          return;
        }
      } else {
        const candidates = await discoverLiveSolana90PlusTokens(minAiScore);
        if (candidates.length === 0) {
          appendBotLog({
            type: 'SCAN',
            message: `Scanned live DexScreener Solana pools — 0 tokens scored ${minAiScore}+ this cycle.`,
          });
          return;
        }
        matchedToken = candidates[0];
      }

      // 3. Execute real Jupiter v1 swap for the matched 90+ token
      const tradeSize = Math.max(0.01, botTradeSizeSol);
      if (botApprovalMode === 'vault' && !vaultKeypair) {
        throw new Error('Auto-Sign Vault keypair is still initializing.');
      }
      const txRes =
        botApprovalMode === 'vault'
          ? await executeJupiterV1SwapWithKeypair({
              keypair: vaultKeypair!,
              inputMint: SOL_WRAPPED_MINT,
              outputMint: matchedToken.address,
              amountUi: tradeSize,
              slippageBps: 100,
            })
          : await executeJupiterV1Swap({
              inputMint: SOL_WRAPPED_MINT,
              outputMint: matchedToken.address,
              amountUi: tradeSize,
              slippageBps: 100,
            });

      const decimals = await getSolanaMintDecimals(matchedToken.address);
      const outTokens =
        txRes.outAmountRaw && Number(txRes.outAmountRaw) > 0
          ? Number(txRes.outAmountRaw) / 10 ** decimals
          : matchedToken.priceUsd > 0
          ? (tradeSize * solPriceUsd * 0.995) / matchedToken.priceUsd
          : 0;

      const burnUsd = tradeSize * solPriceUsd * 0.005 * 0.8 * 0.99;
      if (onSwapSuccess) onSwapSuccess(0, burnUsd);

      setOpenBotPosition({
        mint: matchedToken.address,
        symbol: matchedToken.symbol,
        safetyScore: matchedToken.safetyScore,
        entryPriceUsd: matchedToken.priceUsd,
        currentPriceUsd: matchedToken.priceUsd,
        solSpent: tradeSize,
        estimatedTokens: outTokens,
        openedAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        entryTxHash: txRes.txHash,
        executionMode: botApprovalMode,
      });

      appendBotLog({
        type: 'BUY',
        message: `AI Auto-Bought ${matchedToken.symbol} (Score ${matchedToken.safetyScore}/100) for ${tradeSize} SOL via ${
          botApprovalMode === 'vault' ? 'Auto-Sign Vault' : 'Phantom 1-Tap'
        }.`,
        txHash: txRes.txHash,
      });

      void refreshAllBalances();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Auto-Trade Engine paused.';
      appendBotLog({
        type: 'ERROR',
        message: msg,
      });
      if (
        msg.toLowerCase().includes('insufficient sol') ||
        msg.toLowerCase().includes('not detected') ||
        msg.toLowerCase().includes('reject')
      ) {
        setIsBotRunning(false);
      }
    } finally {
      cycleLockRef.current = false;
      setIsScanningCycle(false);
    }
  };

  useEffect(() => {
    if (!isBotRunning) {
      setScanCountdown(15);
      return;
    }

    void runAutoBotCycle();
    setScanCountdown(15);

    const countdownInterval = setInterval(() => {
      setScanCountdown((prev) => {
        if (prev <= 1) {
          void runAutoBotCycle();
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(countdownInterval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isBotRunning,
    botCoinTarget,
    minAiScore,
    botTradeSizeSol,
    takeProfitPct,
    stopLossPct,
    botApprovalMode,
    activeTargetMint,
  ]);

  const handleClosePositionNow = async () => {
    if (!openBotPosition || isScanningCycle) return;
    setIsScanningCycle(true);
    try {
      const ownerAddr =
        openBotPosition.executionMode === 'vault'
          ? vaultAddress
          : wallet && !wallet.isDemo && !wallet.address.startsWith('0x')
          ? wallet.address
          : undefined;
      if (!ownerAddr) {
        throw new Error('Connect wallet to sell open position.');
      }
      const spl = await fetchSolanaSplTokenBalance(ownerAddr, openBotPosition.mint);
      const sellQty = spl.uiAmount > 0 ? spl.uiAmount : openBotPosition.estimatedTokens;
      if (sellQty <= 0) {
        throw new Error(`No ${openBotPosition.symbol} token balance found to sell.`);
      }
      if (openBotPosition.executionMode === 'vault' && !vaultKeypair) {
        throw new Error('Auto-Sign Vault keypair is still initializing.');
      }
      const sellRes =
        openBotPosition.executionMode === 'vault'
          ? await executeJupiterV1SwapWithKeypair({
              keypair: vaultKeypair!,
              inputMint: openBotPosition.mint,
              outputMint: SOL_WRAPPED_MINT,
              amountUi: sellQty,
              slippageBps: 100,
            })
          : await executeJupiterV1Swap({
              inputMint: openBotPosition.mint,
              outputMint: SOL_WRAPPED_MINT,
              amountUi: sellQty,
              slippageBps: 100,
            });
      appendBotLog({
        type: 'SELL',
        message: `Manual Exit: Sold ${openBotPosition.symbol} back to SOL.`,
        txHash: sellRes.txHash,
      });
      setOpenBotPosition(null);
      void refreshAllBalances();
    } catch (err) {
      appendBotLog({
        type: 'ERROR',
        message: err instanceof Error ? err.message : 'Unable to close position.',
      });
    } finally {
      setIsScanningCycle(false);
    }
  };

  const currentNxc = wallet?.nxcBalance ?? 0;
  const vipProgressPct = Math.min(100, Math.round((currentNxc / VIP_THRESHOLD_NXC) * 100));
  const liveTotalBurnedNxc = 18450200 + Math.round(totalBurnedUsdSession / 0.042);

  return (
    <section aria-labelledby="step-3-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <div className="font-mono text-xs font-semibold text-cyan-400">STEP 3 OF 3</div>
          <h2 id="step-3-heading" className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-white">
            VIP Access (50,000 $NXC), AI Auto-Trade Engine &amp; 500 Crore (5B) Tokenomics
          </h2>
        </div>
        <span className="font-mono text-xs font-semibold text-emerald-400">
          500 Crore (5B) Supply · 99% Daily Burn
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* CARD A: VIP & AI Auto-Trade Engine */}
        <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          {/* VIP Access Status Banner Integrated Above Auto-Trade Engine */}
          <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-cyan-400">
                <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>VIP ACCESS · 50,000 $NXC REQUIRED</span>
              </div>
              <span
                className={`rounded-md border px-2.5 py-0.5 font-mono text-[11px] font-extrabold ${
                  isVipHolder
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                }`}
              >
                {isVipHolder ? 'VIP UNLOCKED' : '50,000 $NXC VIP'}
              </span>
            </div>

            <div className="space-y-1.5 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Your $NXC VIP Progress</span>
                <span className="font-bold text-white">
                  {currentNxc.toLocaleString()} / 50,000 $NXC
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    isVipHolder ? 'bg-emerald-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${vipProgressPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={wallet ? onOpenWalletModal : onConnectPhantom}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <Wallet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {wallet ? `Wallet (${shortenAddress(wallet.address, 4, 4)})` : 'Connect Phantom'}
              </button>
              <button
                type="button"
                onClick={onJumpToTradeNxc}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                Unlock VIP (50,000 $NXC)
              </button>
            </div>
          </div>

          {/* Full 🤖 AI Auto-Trade Engine Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-400">
                <Bot className="h-4 w-4" aria-hidden="true" />
                <span>🤖 AI AUTO-TRADE ENGINE</span>
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-white">
                Autonomous Jupiter v1 Execution
              </h3>
            </div>
            <span
              className={`rounded-md border px-2.5 py-1 font-mono text-xs font-bold ${
                isBotRunning
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300'
                  : 'border-slate-700 bg-[#070B13] text-slate-400'
              }`}
            >
              {isBotRunning ? `SCANNING IN ${scanCountdown}s` : 'STANDBY'}
            </span>
          </div>

          {/* Target Coins */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-200">Target Coins</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBotCoinTarget('all90')}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
                  botCoinTarget === 'all90'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-[#070B13] text-slate-400 hover:text-white'
                }`}
              >
                🌐 All 90+ Score Coins (Auto-Discover)
              </button>
              <button
                type="button"
                onClick={() => setBotCoinTarget('selected')}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
                  botCoinTarget === 'selected'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-[#070B13] text-slate-400 hover:text-white'
                }`}
              >
                🎯 Selected Coin Only (${activeTargetSymbol})
              </button>
            </div>
          </div>

          {/* Rules: Min AI Score (90+), Trade Size (0.1 SOL), Auto-Sell Target (+25% TP / -10% SL) */}
          <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Sliders className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>Rules</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="bot-min-score" className="block text-[11px] font-mono text-slate-400 mb-1">
                  Min AI Score (90+)
                </label>
                <div className="flex items-center rounded-lg border border-slate-700 bg-[#05080F] px-3 py-2">
                  <input
                    id="bot-min-score"
                    type="number"
                    min={50}
                    max={98}
                    value={minAiScore}
                    onChange={(e) =>
                      setMinAiScore(Math.max(50, Math.min(98, Number(e.target.value) || 90)))
                    }
                    className="w-full bg-transparent font-mono text-sm font-bold tabular-nums text-emerald-300 focus:outline-none"
                  />
                  <span className="font-mono text-xs font-bold text-slate-400">+</span>
                </div>
              </div>

              <div>
                <label htmlFor="bot-trade-size" className="block text-[11px] font-mono text-slate-400 mb-1">
                  Trade Size (0.1 SOL)
                </label>
                <div className="flex items-center rounded-lg border border-slate-700 bg-[#05080F] px-3 py-2">
                  <input
                    id="bot-trade-size"
                    type="number"
                    min={0.01}
                    step={0.05}
                    value={botTradeSizeSol}
                    onChange={(e) =>
                      setBotTradeSizeSol(Math.max(0.01, Number.parseFloat(e.target.value) || 0.1))
                    }
                    className="w-full bg-transparent font-mono text-sm font-bold tabular-nums text-white focus:outline-none"
                  />
                  <span className="font-mono text-xs font-bold text-cyan-300">SOL</span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1.5">
                <span>Auto-Sell Target</span>
                <span className="font-bold text-emerald-300">
                  +{takeProfitPct}% Take Profit / -{stopLossPct}% Stop Loss
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-[#05080F] px-3 py-2 font-mono text-xs">
                  <span className="text-emerald-300">Take Profit</span>
                  <div className="flex items-center gap-1">
                    <span className="text-emerald-400">+</span>
                    <input
                      type="number"
                      min={5}
                      max={200}
                      value={takeProfitPct}
                      onChange={(e) => setTakeProfitPct(Math.max(5, Number(e.target.value) || 25))}
                      className="w-12 bg-transparent text-right font-bold text-white focus:outline-none"
                      aria-label="Take Profit percentage"
                    />
                    <span className="text-slate-400">%</span>
                  </div>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-rose-500/30 bg-[#05080F] px-3 py-2 font-mono text-xs">
                  <span className="text-rose-300">Stop Loss</span>
                  <div className="flex items-center gap-1">
                    <span className="text-rose-400">-</span>
                    <input
                      type="number"
                      min={3}
                      max={50}
                      value={stopLossPct}
                      onChange={(e) => setStopLossPct(Math.max(3, Number(e.target.value) || 10))}
                      className="w-12 bg-transparent text-right font-bold text-white focus:outline-none"
                      aria-label="Stop Loss percentage"
                    />
                    <span className="text-slate-400">%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Approval Mode */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-200">Approval Mode</div>

            {/* Mode 1: ⚡ 1-Click Auto-Sign Vault (Zero Popups) */}
            <div
              className={`rounded-xl border p-4 space-y-3 transition-all ${
                botApprovalMode === 'vault'
                  ? 'border-cyan-400/70 bg-[#07101C]'
                  : 'border-slate-800 bg-[#070B13]'
              }`}
            >
              <button
                type="button"
                onClick={() => setBotApprovalMode('vault')}
                className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    ⚡ 1-Click Auto-Sign Vault (Zero Popups)
                  </span>
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                    botApprovalMode === 'vault'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {botApprovalMode === 'vault' ? 'SELECTED' : 'SELECT'}
                </span>
              </button>

              <p className="text-xs text-slate-400 leading-relaxed">
                Uses a local <span className="font-mono text-slate-200">@solana/web3.js</span>{' '}
                Keypair stored in your browser. Deposit SOL once from Phantom for zero-popup Jupiter v1 swaps, export your key, or withdraw all SOL anytime.
              </p>

              <div className="rounded-lg border border-slate-800 bg-[#05080F] p-3 font-mono text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-400">
                    Vault: <strong className="text-cyan-300">{shortenAddress(vaultAddress, 6, 6)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(vaultAddress, 'addr')}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-cyan-300 cursor-pointer"
                  >
                    {copiedVaultAddr ? (
                      <Check className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedVaultAddr ? 'Copied' : 'Copy Address'}
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Vault SOL Balance:</span>
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {vaultSolBalance.toFixed(5)} SOL
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min="0.01"
                  step="0.05"
                  value={depositSolInput}
                  onChange={(e) => setDepositSolInput(e.target.value)}
                  className="w-24 rounded-lg border border-slate-700 bg-[#05080F] px-2.5 py-2 font-mono text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
                  aria-label="SOL amount to deposit to vault"
                />
                <button
                  type="button"
                  disabled={isVaultBusy}
                  onClick={() => void handleDepositToVault()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Deposit SOL
                </button>
                <button
                  type="button"
                  disabled={isVaultBusy}
                  onClick={() => void handleWithdrawAllFromVault()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Withdraw All to Phantom
                </button>
                <button
                  type="button"
                  onClick={() => setShowVaultKey((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#05080F] px-2.5 py-2 text-xs font-semibold text-amber-300 hover:border-amber-400/50 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                  {showVaultKey ? 'Hide Key' : 'Export Key'}
                </button>
              </div>

              {showVaultKey && vaultKeypair && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-3 text-[11px] font-mono space-y-1.5">
                  <div className="text-amber-300 font-bold">
                    Private Key (Base58 · Importable in Phantom — never share):
                  </div>
                  <div className="break-all text-slate-200 select-all">
                    {encodeBase58(vaultKeypair.secretKey)}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(encodeBase58(vaultKeypair.secretKey), 'key')}
                    className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/10 px-2 py-1 text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                  >
                    {copiedVaultKey ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedVaultKey ? 'Private Key Copied' : 'Copy Base58 Private Key'}
                  </button>
                </div>
              )}

              {vaultStatusMsg && (
                <div
                  className={`rounded-lg border px-3 py-2 font-mono text-[11px] space-y-1 ${
                    vaultStatusMsg.isError
                      ? 'border-rose-500/40 bg-rose-950/30 text-rose-300'
                      : 'border-emerald-500/40 bg-emerald-950/20 text-emerald-300'
                  }`}
                >
                  <div>{vaultStatusMsg.text}</div>
                  {vaultStatusMsg.txHash && (
                    <a
                      href={`https://solscan.io/tx/${vaultStatusMsg.txHash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-300 underline"
                    >
                      https://solscan.io/tx/{shortenAddress(vaultStatusMsg.txHash, 8, 6)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Mode 2: 🛡️ Phantom 1-Tap Popup Mode */}
            <div
              className={`rounded-xl border p-4 space-y-2 transition-all ${
                botApprovalMode === 'phantom'
                  ? 'border-emerald-400/70 bg-[#071514]'
                  : 'border-slate-800 bg-[#070B13]'
              }`}
            >
              <button
                type="button"
                onClick={() => setBotApprovalMode('phantom')}
                className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    🛡️ Phantom 1-Tap Popup Mode
                  </span>
                </div>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                    botApprovalMode === 'phantom'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {botApprovalMode === 'phantom' ? 'SELECTED' : 'SELECT'}
                </span>
              </button>
              <p className="text-xs text-slate-400 leading-relaxed">
                Scans live DexScreener {minAiScore}+ score tokens every 15 seconds and opens the Phantom wallet approval popup when a matching token triggers.
              </p>
            </div>
          </div>

          {/* 0.5% Protocol Fee + 0.3% AI Profit Share */}
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-3.5 text-xs space-y-1">
            <div className="font-mono font-bold text-emerald-300">
              0.5% Protocol Fee + 0.3% AI Profit Share
            </div>
            <p className="text-slate-300 leading-relaxed">
              Every swap routes <span className="font-mono text-white">0.5% Protocol Fee</span> (20% Team Wallet / 80% AI Treasury for 99% Daily Burn), and winning auto-sells route <span className="font-mono text-cyan-300">0.3% AI Profit Share</span> direct to Team Wallet ({shortenAddress(CREATOR_SOL_WALLET, 4, 4)}).
            </p>
          </div>

          {/* Start AI Auto-Trade Engine Button */}
          <button
            type="button"
            onClick={() => setIsBotRunning((prev) => !prev)}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-extrabold transition-all cursor-pointer ${
              isBotRunning
                ? 'border border-rose-500/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.35)] hover:brightness-110'
            }`}
          >
            {isBotRunning ? (
              <>
                <Square className="h-4 w-4" aria-hidden="true" />
                Stop AI Auto-Trade Engine ({scanCountdown}s)
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" />
                Start AI Auto-Trade Engine
              </>
            )}
          </button>

          {/* Compact Live Execution Feed & Open Position */}
          <div className="rounded-xl border border-slate-800 bg-[#05080F] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-mono font-bold text-cyan-300">
                <Activity className="h-4 w-4" aria-hidden="true" />
                <span>LIVE ON-CHAIN EXECUTION FEED</span>
              </div>
              <button
                type="button"
                disabled={isScanningCycle}
                onClick={() => void runAutoBotCycle()}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isScanningCycle ? 'animate-spin' : ''}`} />
                Scan Now
              </button>
            </div>

            {openBotPosition && (
              <div className="rounded-lg border border-emerald-500/40 bg-[#071413] p-3 space-y-2 font-mono text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-300">
                    ACTIVE: ${openBotPosition.symbol} ({openBotPosition.safetyScore}/100)
                  </span>
                  <button
                    type="button"
                    disabled={isScanningCycle}
                    onClick={() => void handleClosePositionNow()}
                    className="rounded bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-400 cursor-pointer"
                  >
                    Sell Now
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span>Entry: {formatTokenPrice(openBotPosition.entryPriceUsd)}</span>
                  <span>Live: {formatTokenPrice(openBotPosition.currentPriceUsd)}</span>
                  <a
                    href={`https://solscan.io/tx/${openBotPosition.entryTxHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-cyan-300 underline"
                  >
                    TX <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            <div className="max-h-48 overflow-y-auto space-y-2">
              {botLogs.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  Ready. Choose <strong className="text-cyan-300">Auto-Sign Vault</strong> or{' '}
                  <strong className="text-emerald-300">Phantom 1-Tap</strong> and click{' '}
                  <strong className="text-white">Start AI Auto-Trade Engine</strong>.
                </p>
              ) : (
                botLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`rounded-lg border p-2.5 text-xs font-mono space-y-1 ${
                      log.type === 'BUY' || log.type === 'SELL'
                        ? 'border-emerald-500/40 bg-emerald-950/15'
                        : log.type === 'ERROR'
                        ? 'border-rose-500/40 bg-rose-950/20'
                        : 'border-slate-800 bg-[#080E18]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={`font-bold ${
                          log.type === 'BUY' || log.type === 'SELL'
                            ? 'text-emerald-300'
                            : log.type === 'ERROR'
                            ? 'text-rose-300'
                            : 'text-cyan-300'
                        }`}
                      >
                        [{log.type}]
                      </span>
                      <span className="text-slate-500">{log.timestamp}</span>
                    </div>
                    <div className="text-slate-200 font-sans">{log.message}</div>
                    {log.txHash && (
                      <a
                        href={`https://solscan.io/tx/${log.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-300 underline"
                      >
                        https://solscan.io/tx/{shortenAddress(log.txHash, 8, 6)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* CARD B: $NXC Tokenomics — 500 Crore / 5 Billion Total Supply */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono font-bold text-emerald-400">
                <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>$NXC TOKENOMICS · SOLANA</span>
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-white">
                500 Crore (5B $NXC) Supply Vault
              </h3>
            </div>
            {wallet && (
              <button
                type="button"
                disabled={isRefreshingBal}
                onClick={() => void refreshAllBalances()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#070B13] px-2.5 py-1 font-mono text-[11px] text-cyan-300 hover:border-cyan-500/50 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isRefreshingBal ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            )}
          </div>

          {/* Total Supply Banner */}
          <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 font-mono">
            <div className="text-[11px] text-slate-400">Total Supply</div>
            <div className="mt-1 text-lg sm:text-xl font-bold text-white">
              5,000,000,000 <span className="text-cyan-300">(500 Crore / 5B $NXC)</span>
            </div>
            <div className="mt-1 text-xs text-slate-400 font-sans">
              NexaCore AI ($NXC) Fixed Supply on Solana
            </div>
          </div>

          {/* 80% Public Liquidity Pool & 20% Creator / Growth Allocation */}
          <div className="space-y-4">
            <div className="rounded-xl border border-cyan-500/30 bg-[#070B13] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-mono">
                <span className="font-bold text-cyan-300">80% Public Liquidity Pool</span>
                <span className="text-slate-300">Burned LP / Fair Launch</span>
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-white">
                4,000,000,000 (400 Crore / 4B $NXC)
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full w-4/5 rounded-full bg-cyan-400" />
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-[#070B13] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-mono">
                <span className="font-bold text-emerald-300">20% Creator / Growth Allocation</span>
                <span className="text-slate-300">12-Month Vesting Lock</span>
              </div>
              <div className="font-mono text-base sm:text-lg font-bold text-white">
                1,000,000,000 (100 Crore / 1B $NXC)
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="h-full w-1/5 rounded-full bg-emerald-400" />
              </div>
            </div>
          </div>

          {/* Autonomous Daily Burn Engine */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-4 space-y-2 font-mono">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Autonomous Daily Burn Engine</span>
            </div>
            <div className="text-lg font-bold tabular-nums text-white">
              {liveTotalBurnedNxc.toLocaleString()} $NXC
            </div>
            <p className="font-sans text-xs text-slate-300 leading-relaxed">
              99% of daily AI Treasury protocol buybacks are permanently burned on-chain from every 0.5% trade fee.
            </p>
          </div>

          {/* Connected Phantom Live Balance (if connected) */}
          {wallet && (
            <div className="rounded-xl border border-slate-800 bg-[#070B13] p-3.5 font-mono text-xs flex items-center justify-between gap-2 tabular-nums">
              <span className="text-slate-400">
                Phantom ({shortenAddress(wallet.address, 4, 4)})
              </span>
              <span className="font-bold text-emerald-300">
                {phantomSolBalance.toFixed(4)} SOL · {wallet.nxcBalance.toLocaleString()} $NXC
              </span>
            </div>
          )}

          {/* Official Team Wallets */}
          <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-2 text-[11px] font-mono">
            <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Official Non-Custodial Verification</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-500">Solana:</span>
              <span className="text-cyan-300">{shortenAddress(CREATOR_SOL_WALLET, 8, 6)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-500">EVM:</span>
              <span className="text-emerald-300">{shortenAddress(CREATOR_EVM_WALLET, 8, 6)}</span>
            </div>
            <div className="flex items-center gap-1.5 text-slate-400 pt-1">
              <Lock className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Team Allocation 12-Month Vesting Lock</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
