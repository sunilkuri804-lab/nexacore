import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Flame,
  KeyRound,
  Play,
  RefreshCw,
  ShieldAlert,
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
  CREATOR_SOL_WALLET,
  SOLANA_TRADE_TOKENS,
  SwapTargetConfig,
} from '../data/nexacoreData';
import { ConnectedWallet, TokenSecurityReport } from '../types/nexacore';
import {
  analyzeTokenAddress,
  formatCompactUsd,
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

interface AllChainSwapTabProps {
  wallet: ConnectedWallet | null;
  prefillToken?: SwapTargetConfig | null;
  onSwapSuccess: (nxcReceived: number, burnedUsd: number) => void;
  onFeeApproved: () => void;
  onWalletConnected?: (address: string) => void;
}

const SOL_WRAPPED_MINT = 'So11111111111111111111111111111111111111112';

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

export default function AllChainSwapTab({
  wallet,
  prefillToken,
  onSwapSuccess,
  onFeeApproved,
  onWalletConnected,
}: AllChainSwapTabProps) {
  // Top Chart & Token Selection State
  const [selectedMint, setSelectedMint] = useState<string>(SOLANA_TRADE_TOKENS[0].mint);
  const [customMintInput, setCustomMintInput] = useState('');
  const [tokenReport, setTokenReport] = useState<TokenSecurityReport | null>(null);
  const [isLoadingToken, setIsLoadingToken] = useState(false);
  const [tokenLoadError, setTokenLoadError] = useState<string | null>(null);
  const [solPriceUsd, setSolPriceUsd] = useState<number>(185);

  // Dual-Mode Switch: Manual Buy/Sell vs AI Auto-Bot
  const [tradeMode, setTradeMode] = useState<'manual' | 'autobot'>('manual');

  // Mode A: Manual Buy / Sell State
  const [manualSide, setManualSide] = useState<'buy' | 'sell'>('buy');
  const [manualAmount, setManualAmount] = useState<string>('0.1');
  const [slippage, setSlippage] = useState<'0.5%' | '1.0%' | '2.0%'>('1.0%');
  const [phantomSolBalance, setPhantomSolBalance] = useState<number | null>(null);
  const [phantomSplBalance, setPhantomSplBalance] = useState<number>(0);
  const [isExecutingManual, setIsExecutingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualReceipt, setManualReceipt] = useState<{
    txHash: string;
    side: 'buy' | 'sell';
    paidLabel: string;
    receivedLabel: string;
    routeLabel: string;
    burnUsd: number;
  } | null>(null);

  // Mode B: AI Auto-Bot State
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
  const activePreset = SOLANA_TRADE_TOKENS.find((t) => t.mint === selectedMint);

  useEffect(() => {
    void getOrCreateVaultKeypair().then(setVaultKeypair);
  }, []);

  const loadTokenMarketData = async (mint: string) => {
    setIsLoadingToken(true);
    setTokenLoadError(null);
    try {
      const [report, prices] = await Promise.all([
        analyzeTokenAddress(mint, 'solana'),
        fetchLiveSwapTokenPrices(),
      ]);
      setTokenReport(report);
      if (prices.SOL && prices.SOL > 0) setSolPriceUsd(prices.SOL);
    } catch (err) {
      setTokenLoadError(
        err instanceof Error ? err.message : 'Unable to load live DexScreener market data.'
      );
    } finally {
      setIsLoadingToken(false);
    }
  };

  const refreshBalances = async () => {
    if (vaultAddress) {
      try {
        const vBal = await fetchLiveSolBalance(vaultAddress);
        setVaultSolBalance(vBal);
      } catch {
        // ignore transient RPC balance error
      }
    }

    if (wallet && !wallet.isDemo && !wallet.address.startsWith('0x')) {
      try {
        const [solBal, spl] = await Promise.all([
          fetchLiveSolBalance(wallet.address),
          fetchSolanaSplTokenBalance(wallet.address, selectedMint),
        ]);
        setPhantomSolBalance(solBal);
        setPhantomSplBalance(spl.uiAmount);
      } catch {
        // ignore transient RPC error
      }
    } else {
      setPhantomSolBalance(null);
      setPhantomSplBalance(0);
    }
  };

  useEffect(() => {
    void loadTokenMarketData(selectedMint);
  }, [selectedMint]);

  useEffect(() => {
    void refreshBalances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMint, wallet?.address, vaultAddress]);

  useEffect(() => {
    if (!prefillToken) return;
    if (prefillToken.chainType === 'solana' && prefillToken.contractAddress.length >= 32) {
      setSelectedMint(prefillToken.contractAddress);
      setManualReceipt(null);
      setManualError(null);
    }
  }, [prefillToken]);

  const tokenSymbol = tokenReport?.symbol || activePreset?.symbol || 'TOKEN';
  const tokenName = tokenReport?.name || activePreset?.name || 'Solana Token';
  const tokenPriceUsd = tokenReport?.priceUsd ?? 0;
  const safetyScore = tokenReport?.safetyScore ?? 0;

  const getScoreBadge = (score: number) => {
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
      label: `${score}/100 HIGH RISK`,
      classes: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
    };
  };

  // Manual Buy / Sell calculations
  const numericManualAmount = Math.max(0, Number.parseFloat(manualAmount) || 0);
  const grossManualUsd =
    manualSide === 'buy'
      ? numericManualAmount * solPriceUsd
      : numericManualAmount * tokenPriceUsd;
  const manualFeeUsd = grossManualUsd * 0.005;
  const manualTeamUsd = manualFeeUsd * 0.2;
  const manualTreasuryUsd = manualFeeUsd * 0.8;
  const manualBurnUsd = manualTreasuryUsd * 0.99;
  const manualNetUsd = Math.max(0, grossManualUsd - manualFeeUsd);
  const estimatedReceiveUi =
    manualSide === 'buy'
      ? tokenPriceUsd > 0
        ? manualNetUsd / tokenPriceUsd
        : 0
      : solPriceUsd > 0
      ? manualNetUsd / solPriceUsd
      : 0;

  const handleLoadCustomMint = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customMintInput.trim();
    if (cleaned.length < 32) {
      setTokenLoadError('Enter a valid Solana SPL mint address (at least 32 characters).');
      return;
    }
    setSelectedMint(cleaned);
    setCustomMintInput('');
    setManualReceipt(null);
    setManualError(null);
  };

  const handleSellPercentage = (pct: number) => {
    setManualError(null);
    if (phantomSplBalance <= 0) {
      setManualError(
        `Your connected Phantom wallet has 0 ${tokenSymbol} on Solana Mainnet.`
      );
      return;
    }
    const amt = phantomSplBalance * pct;
    setManualAmount(amt >= 1 ? amt.toFixed(2) : amt.toFixed(6));
    setManualReceipt(null);
  };

  const handleManualSwap = async () => {
    if (numericManualAmount <= 0 || isExecutingManual) return;
    setManualError(null);
    setManualReceipt(null);
    setIsExecutingManual(true);

    const slippageBps = slippage === '0.5%' ? 50 : slippage === '2.0%' ? 200 : 100;
    const inputMint = manualSide === 'buy' ? SOL_WRAPPED_MINT : selectedMint;
    const outputMint = manualSide === 'buy' ? selectedMint : SOL_WRAPPED_MINT;

    const paidLabel =
      manualSide === 'buy'
        ? `${numericManualAmount} SOL`
        : `${numericManualAmount.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${tokenSymbol}`;
    const receivedLabel =
      manualSide === 'buy'
        ? `~${estimatedReceiveUi.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${tokenSymbol}`
        : `~${estimatedReceiveUi.toFixed(4)} SOL`;

    try {
      const res = await executeJupiterV1Swap({
        inputMint,
        outputMint,
        amountUi: numericManualAmount,
        slippageBps,
      });

      if (!wallet && onWalletConnected) {
        onWalletConnected(res.walletAddress);
      }

      setManualReceipt({
        txHash: res.txHash,
        side: manualSide,
        paidLabel,
        receivedLabel,
        routeLabel: res.routeLabel,
        burnUsd: manualBurnUsd,
      });

      onFeeApproved();
      onSwapSuccess(0, manualBurnUsd);
      void refreshBalances();
    } catch (err) {
      setManualError(err instanceof Error ? err.message : 'Swap cancelled in Phantom wallet.');
    } finally {
      setIsExecutingManual(false);
    }
  };

  // Vault Deposit / Withdraw / Export Handlers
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
      setTimeout(() => void refreshBalances(), 1500);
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
        text: `Withdrew ${res.withdrawnSol.toFixed(5)} SOL to Phantom (${shortenAddress(res.destination, 4, 4)}).`,
        txHash: res.txHash,
      });
      appendBotLog({
        type: 'VAULT',
        message: `Withdrew ${res.withdrawnSol.toFixed(5)} SOL back to Phantom wallet.`,
        txHash: res.txHash,
      });
      setTimeout(() => void refreshBalances(), 1500);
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

  // Real On-Chain AI Auto-Bot Scan + Execution Cycle
  const runAutoBotCycle = async () => {
    if (cycleLockRef.current) return;
    cycleLockRef.current = true;
    setIsScanningCycle(true);

    try {
      // 1. If there is an open position, check live DexScreener price for Take Profit / Stop Loss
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
              void refreshBalances();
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

      // 2. Otherwise scan live DexScreener target(s)
      let matchedToken: TokenSecurityReport | null = null;
      if (botCoinTarget === 'selected') {
        const liveSelected = await analyzeTokenAddress(selectedMint, 'solana');
        setTokenReport(liveSelected);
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
      onSwapSuccess(0, burnUsd);
      onFeeApproved();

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

      void refreshBalances();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auto-Bot execution paused.';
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

    // Trigger immediate scan when started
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
  }, [isBotRunning, botCoinTarget, minAiScore, botTradeSizeSol, takeProfitPct, stopLossPct, botApprovalMode, selectedMint]);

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
      void refreshBalances();
    } catch (err) {
      appendBotLog({
        type: 'ERROR',
        message: err instanceof Error ? err.message : 'Unable to close position.',
      });
    } finally {
      setIsScanningCycle(false);
    }
  };

  const scoreBadge = getScoreBadge(safetyScore);
  const priceChange24h = tokenReport?.priceChange24h ?? 0;

  return (
    <div className="space-y-5">
      {/* 1. TOP OF TAB 2: Live Token Header + Responsive DexScreener Live Candlestick Chart */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-4">
        {/* Token Switcher & Custom Mint Loader */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {SOLANA_TRADE_TOKENS.map((t) => {
              const isSelected = t.mint === selectedMint;
              return (
                <button
                  key={t.mint}
                  type="button"
                  onClick={() => {
                    setSelectedMint(t.mint);
                    setManualReceipt(null);
                    setManualError(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-cyan-500 text-slate-950'
                      : 'border border-slate-800 bg-[#070B13] text-slate-300 hover:border-cyan-500/40 hover:text-white'
                  }`}
                >
                  {t.symbol}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleLoadCustomMint} className="flex items-center gap-2 w-full lg:w-auto">
            <input
              type="text"
              value={customMintInput}
              onChange={(e) => setCustomMintInput(e.target.value)}
              placeholder="Paste Solana Mint Address..."
              className="w-full lg:w-72 rounded-lg border border-slate-700 bg-[#06090F] px-3 py-1.5 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              aria-label="Custom Solana token mint address"
            />
            <button
              type="submit"
              className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 font-mono text-xs font-bold text-cyan-300 hover:bg-cyan-500/25 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Load Mint
            </button>
          </form>
        </div>

        {/* Live Token Header: Price + AI Safety Score Badge */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                {tokenName}{' '}
                <span className="font-mono text-cyan-400">${tokenSymbol}</span>
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 font-mono text-xs font-extrabold ${scoreBadge.classes}`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isLoadingToken ? 'SCORING...' : scoreBadge.label}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
              <span>Solana Mainnet</span>
              <span aria-hidden="true">·</span>
              <span>Mint: {shortenAddress(selectedMint, 6, 6)}</span>
              {tokenReport && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Liq: {formatCompactUsd(tokenReport.liquidityUsd)}</span>
                  <span aria-hidden="true">·</span>
                  <span>MCap: {formatCompactUsd(tokenReport.marketCapUsd)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono tabular-nums">
            <div className="text-left sm:text-right">
              <div className="text-[11px] text-slate-400">Live Spot Price</div>
              <div className="flex items-center gap-2">
                <span className="text-xl sm:text-2xl font-bold text-white">
                  {tokenPriceUsd > 0 ? formatTokenPrice(tokenPriceUsd) : 'Loading...'}
                </span>
                {tokenReport && (
                  <span
                    className={`text-xs font-bold ${
                      priceChange24h >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {priceChange24h >= 0 ? '+' : ''}
                    {priceChange24h.toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadTokenMarketData(selectedMint)}
              disabled={isLoadingToken}
              className="rounded-lg border border-slate-700 bg-[#06090F] p-2.5 text-cyan-300 hover:border-cyan-500/50 cursor-pointer disabled:opacity-50"
              title="Refresh live DexScreener metrics"
              aria-label="Refresh live DexScreener metrics"
            >
              <RefreshCw className={`h-4 w-4 ${isLoadingToken ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {tokenLoadError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/20 px-3 py-2 text-xs font-mono text-rose-300 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tokenLoadError}</span>
          </div>
        )}

        {/* Responsive DexScreener Live Candlestick Chart Iframe */}
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#05080F]">
          <iframe
            key={selectedMint}
            src={`https://dexscreener.com/solana/${encodeURIComponent(
              selectedMint
            )}?embed=1&theme=dark&trades=0&info=0`}
            title={`${tokenSymbol} DexScreener Live Candlestick Chart`}
            className="h-[380px] sm:h-[440px] w-full border-0"
            loading="lazy"
          />
        </div>

        {/* Direct "📊 Open Full Chart" button underneath */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono text-slate-400">
            Live DexScreener Candlestick Feed · {shortenAddress(selectedMint, 8, 6)}
          </span>
          <a
            href={`https://dexscreener.com/solana/${encodeURIComponent(selectedMint)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs sm:text-sm font-bold text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0"
          >
            <span>📊 Open Full Chart</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* 2. DUAL-MODE TOGGLE SWITCH RIGHT BELOW THE CHART */}
      <div
        className="grid grid-cols-2 gap-2 rounded-xl border border-slate-800 bg-[#0B121F] p-1.5"
        role="tablist"
        aria-label="Trade Execution Mode"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tradeMode === 'manual'}
          onClick={() => setTradeMode('manual')}
          className={`rounded-lg py-3 px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap ${
            tradeMode === 'manual'
              ? 'bg-cyan-500 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.3)]'
              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
          }`}
        >
          Manual Buy / Sell
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tradeMode === 'autobot'}
          onClick={() => setTradeMode('autobot')}
          className={`rounded-lg py-3 px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap ${
            tradeMode === 'autobot'
              ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
              : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
          }`}
        >
          🤖 AI Auto-Bot
        </button>
      </div>

      {/* 3. MODE A: MANUAL BUY / SELL */}
      {tradeMode === 'manual' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
            {/* Green BUY TOKEN / Red SELL TOKEN Selector */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setManualSide('buy');
                  setManualAmount('0.1');
                  setManualError(null);
                  setManualReceipt(null);
                }}
                className={`rounded-xl py-3 px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer border ${
                  manualSide === 'buy'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.2)]'
                    : 'border-slate-800 bg-[#070B13] text-slate-400 hover:text-white'
                }`}
              >
                🟢 BUY TOKEN
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualSide('sell');
                  setManualAmount(phantomSplBalance > 0 ? String(phantomSplBalance) : '');
                  setManualError(null);
                  setManualReceipt(null);
                }}
                className={`rounded-xl py-3 px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer border ${
                  manualSide === 'sell'
                    ? 'border-rose-400 bg-rose-500/20 text-rose-300 shadow-[0_0_20px_rgba(244,63,94,0.2)]'
                    : 'border-slate-800 bg-[#070B13] text-slate-400 hover:text-white'
                }`}
              >
                🔴 SELL TOKEN
              </button>
            </div>

            {/* Balance & Slippage Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
              <div className="text-slate-300">
                {manualSide === 'buy' ? (
                  <span>
                    Phantom SOL Balance:{' '}
                    <strong className="text-cyan-300 tabular-nums">
                      {phantomSolBalance !== null ? `${phantomSolBalance.toFixed(4)} SOL` : 'Connect Phantom'}
                    </strong>
                  </span>
                ) : (
                  <span>
                    Phantom {tokenSymbol} Balance:{' '}
                    <strong className="text-rose-300 tabular-nums">
                      {wallet ? `${phantomSplBalance.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${tokenSymbol}` : 'Connect Phantom'}
                    </strong>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#06090F] p-1">
                <span className="px-1.5 text-[11px] text-slate-400">Slippage:</span>
                {(['0.5%', '1.0%', '2.0%'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlippage(s)}
                    className={`rounded px-2 py-1 text-[11px] font-bold cursor-pointer ${
                      slippage === s ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Amount Input & Preset Buttons */}
            <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {manualSide === 'buy'
                    ? `Pay Amount (SOL → ${tokenSymbol})`
                    : `Sell Amount (${tokenSymbol} → SOL)`}
                </span>
                <span className="font-mono tabular-nums">
                  ≈ ${grossManualUsd.toFixed(2)} USD
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="rounded-lg border border-slate-700 bg-[#0F1726] px-3 py-2 font-mono text-sm font-bold text-white shrink-0">
                  {manualSide === 'buy' ? 'SOL' : `$${tokenSymbol}`}
                </span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={manualAmount}
                  onChange={(e) => {
                    setManualAmount(e.target.value);
                    setManualError(null);
                    setManualReceipt(null);
                  }}
                  placeholder={manualSide === 'buy' ? '0.1' : '0.00'}
                  className="w-full bg-transparent text-right font-mono text-2xl font-bold tabular-nums text-white focus:outline-none"
                  aria-label={manualSide === 'buy' ? 'SOL buy amount' : `${tokenSymbol} sell amount`}
                />
              </div>

              {/* Quick Presets: 0.1, 0.5, 1.0 SOL for Buy / 25%, 50%, 100% for Sell */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {manualSide === 'buy' ? (
                  <div className="flex flex-wrap gap-2">
                    {[0.1, 0.5, 1.0].map((solPreset) => (
                      <button
                        key={solPreset}
                        type="button"
                        onClick={() => {
                          setManualAmount(solPreset.toFixed(1));
                          setManualError(null);
                          setManualReceipt(null);
                        }}
                        className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-bold cursor-pointer transition-colors ${
                          Number(manualAmount) === solPreset
                            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                            : 'border-slate-800 bg-[#0D1524] text-slate-300 hover:border-cyan-500/50 hover:text-white'
                        }`}
                      >
                        {solPreset.toFixed(1)} SOL
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: '25%', pct: 0.25 },
                      { label: '50%', pct: 0.5 },
                      { label: '100%', pct: 1.0 },
                    ].map((btn) => (
                      <button
                        key={btn.label}
                        type="button"
                        onClick={() => handleSellPercentage(btn.pct)}
                        className="rounded-lg border border-slate-800 bg-[#0D1524] px-3 py-1.5 font-mono text-xs font-bold text-rose-300 hover:border-rose-400/60 hover:bg-rose-500/15 cursor-pointer transition-colors"
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="font-mono text-xs tabular-nums text-emerald-400">
                  Est. Receive:{' '}
                  <strong>
                    {manualSide === 'buy'
                      ? `${estimatedReceiveUi.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${tokenSymbol}`
                      : `${estimatedReceiveUi.toFixed(4)} SOL`}
                  </strong>
                </div>
              </div>
            </div>

            {/* Real On-Chain Execute Button */}
            <button
              type="button"
              onClick={() => void handleManualSwap()}
              disabled={numericManualAmount <= 0 || isExecutingManual}
              className={`w-full rounded-xl py-3.5 text-sm font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
                manualSide === 'buy'
                  ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] hover:brightness-110'
                  : 'bg-rose-500 text-white shadow-[0_0_24px_rgba(244,63,94,0.28)] hover:bg-rose-400'
              }`}
            >
              {isExecutingManual
                ? 'Awaiting Phantom Approval...'
                : manualSide === 'buy'
                ? `🟢 Buy ${tokenSymbol} (${numericManualAmount || 0} SOL · Jupiter v1)`
                : `🔴 Sell ${numericManualAmount || 0} ${tokenSymbol} for SOL`}
            </button>

            {manualError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2.5 font-mono text-xs text-rose-300">
                {manualError}
              </div>
            )}

            {manualReceipt && manualReceipt.txHash && (
              <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/20 p-4 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Confirmed On Solana Mainnet · {manualReceipt.paidLabel} → {manualReceipt.receivedLabel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <a
                    href={`https://solscan.io/tx/${manualReceipt.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 underline"
                  >
                    https://solscan.io/tx/{shortenAddress(manualReceipt.txHash, 8, 6)}
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                  <span className="text-slate-400">{manualReceipt.routeLabel}</span>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Transparent 0.5% Protocol Fee Breakdown */}
          <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono font-semibold text-cyan-400">
                <Flame className="h-4 w-4" aria-hidden="true" />
                <span>SOLANA MAINNET ON-CHAIN ROUTER</span>
              </div>
              <h3 className="mt-2 font-display text-xl font-bold text-white">
                0.5% Protocol Fee Breakdown
              </h3>
              <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                Every Jupiter v1 swap checks live SOL Mainnet balance, signs via Phantom, and routes a simple 0.5% fee: 20% Team Wallet and 80% AI Treasury (99% Daily $NXC Burn + 1% Team Wallet).
              </p>

              <div className="mt-5 space-y-4 border-t border-slate-800 pt-4 font-mono tabular-nums">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-300">0.5% Protocol Fee</span>
                  <span className="font-bold text-white">${manualFeeUsd.toFixed(4)}</span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-300 font-semibold">80% AI Treasury</span>
                    <span className="font-bold text-emerald-400">${manualTreasuryUsd.toFixed(4)}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full w-4/5 rounded-full bg-emerald-400" />
                  </div>
                  <div className="text-[11px] text-slate-400">
                    99% Daily Burn: ${manualBurnUsd.toFixed(4)}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cyan-300 font-semibold">20% Team Wallet</span>
                    <span className="font-bold text-cyan-400">${manualTeamUsd.toFixed(4)}</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full w-1/5 rounded-full bg-cyan-400" />
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#070B13] p-3 text-[11px] space-y-1">
                  <div className="text-slate-400">Team Wallet Solana Destination:</div>
                  <div className="text-cyan-300 break-all">{CREATOR_SOL_WALLET}</div>
                </div>
              </div>
            </div>

            <div className="mt-5 border-t border-slate-800 pt-4 text-xs text-slate-400 flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Real Jupiter v1 quotes (`lite-api.jup.ag`) · Zero simulated swaps or fake TX hashes.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODE B: 🤖 AI AUTO-BOT */}
      {tradeMode === 'autobot' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Coin Target, Rules, 2 Execution Modes, Fee Breakdown & Start CTA */}
          <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-400">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                  <span>AUTONOMOUS JUPITER V1 ENGINE</span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-white">
                  NexaCore AI Auto-Bot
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

            {/* Coin Target Selector */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-200">Coin Target</div>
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
                  🎯 Selected Coin Only (${tokenSymbol})
                </button>
              </div>
            </div>

            {/* Rules Inputs: Min AI Score (90+), Trade Size (0.1 SOL), Auto-Sell Target (+25% TP / -10% SL) */}
            <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Sliders className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                <span>Auto-Trade Rules</span>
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
                      onChange={(e) => setMinAiScore(Math.max(50, Math.min(98, Number(e.target.value) || 90)))}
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
                      onChange={(e) => setBotTradeSizeSol(Math.max(0.01, Number.parseFloat(e.target.value) || 0.1))}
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

            {/* Two Execution / Approval Modes */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-200">
                Execution / Approval Mode
              </div>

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
                  Uses a local <span className="font-mono text-slate-200">@solana/web3.js</span> Keypair stored in your browser. Deposit SOL once from Phantom for zero-popup Jupiter v1 execution, export your key, or withdraw all SOL anytime.
                </p>

                <div className="rounded-lg border border-slate-800 bg-[#05080F] p-3 font-mono text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-400">
                      Vault:{' '}
                      <strong className="text-cyan-300">{shortenAddress(vaultAddress, 6, 6)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(vaultAddress, 'addr')}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-cyan-300 cursor-pointer"
                    >
                      {copiedVaultAddr ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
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

                {/* Deposit from Phantom + Withdraw All + Export Key */}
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
                  Scans live DexScreener {minAiScore}+ score tokens every 15 seconds and automatically opens the Phantom wallet approval popup whenever a matching token triggers.
                </p>
              </div>
            </div>

            {/* 0.5% Protocol Fee + 0.3% AI Profit Share Breakdown */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-3.5 text-xs space-y-1">
              <div className="font-mono font-bold text-emerald-300">
                0.5% Protocol Fee + 0.3% AI Profit Share
              </div>
              <p className="text-slate-300 leading-relaxed">
                Every executed swap routes <span className="font-mono text-white">0.5% Protocol Fee</span> (20% Team Wallet / 80% AI Treasury for 99% Daily Burn), and winning auto-sells route <span className="font-mono text-cyan-300">0.3% AI Profit Share</span> 100% direct to Team Wallet ({shortenAddress(CREATOR_SOL_WALLET, 4, 4)}).
              </p>
            </div>

            {/* Glowing Start NexaCore AI Auto-Bot Button */}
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
                  Stop NexaCore AI Auto-Bot ({scanCountdown}s)
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Start NexaCore AI Auto-Bot
                </>
              )}
            </button>
          </div>

          {/* Right Column: Live Scanner Feed & Active On-Chain Position */}
          <div className="lg:col-span-6 flex flex-col rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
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
                Run Scan Now
              </button>
            </div>

            {/* Active On-Chain Position Card (when opened via Vault or Phantom) */}
            {openBotPosition && (
              <div className="rounded-xl border border-emerald-500/40 bg-[#071413] p-4 space-y-3 font-mono text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-emerald-300">
                    ACTIVE POSITION: ${openBotPosition.symbol} ({openBotPosition.safetyScore}/100)
                  </span>
                  <button
                    type="button"
                    disabled={isScanningCycle}
                    onClick={() => void handleClosePositionNow()}
                    className="rounded-md bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-400 disabled:opacity-50 cursor-pointer"
                  >
                    Sell Now
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">Entry Price</div>
                    <div className="font-bold text-white">{formatTokenPrice(openBotPosition.entryPriceUsd)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Live Price</div>
                    <div className="font-bold text-cyan-300">{formatTokenPrice(openBotPosition.currentPriceUsd)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Size / Mode</div>
                    <div className="text-slate-200">
                      {openBotPosition.solSpent} SOL · {openBotPosition.executionMode === 'vault' ? 'Vault' : 'Phantom'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Auto-Sell Triggers</div>
                    <div className="text-emerald-300">
                      +{takeProfitPct}% / -{stopLossPct}%
                    </div>
                  </div>
                </div>
                <a
                  href={`https://solscan.io/tx/${openBotPosition.entryTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-300 underline"
                >
                  Entry TX: https://solscan.io/tx/{shortenAddress(openBotPosition.entryTxHash, 8, 6)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}

            {/* Real Scan & Execution Logs */}
            <div className="flex-1 min-h-[340px] max-h-[540px] overflow-y-auto space-y-2.5 rounded-xl border border-slate-800 bg-[#05080F] p-3">
              {botLogs.length === 0 ? (
                <div className="flex h-72 flex-col items-center justify-center text-center px-4">
                  <Bot className="h-9 w-9 text-cyan-400/70" aria-hidden="true" />
                  <p className="mt-3 text-sm font-bold text-white">
                    AI Auto-Bot Ready
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-slate-400 leading-relaxed">
                    Choose <strong className="text-cyan-300">Auto-Sign Vault</strong> (deposit SOL once) or <strong className="text-emerald-300">Phantom 1-Tap Popup</strong>, then click <strong className="text-white">Start NexaCore AI Auto-Bot</strong> to scan DexScreener every 15s and execute real Jupiter v1 swaps.
                  </p>
                </div>
              ) : (
                botLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`rounded-lg border p-3 text-xs font-mono space-y-1 ${
                      log.type === 'BUY' || log.type === 'SELL'
                        ? 'border-emerald-500/40 bg-emerald-950/15'
                        : log.type === 'ERROR'
                        ? 'border-rose-500/40 bg-rose-950/20'
                        : 'border-slate-800 bg-[#080E18]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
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
                    <div className="text-slate-200 leading-relaxed font-sans">{log.message}</div>
                    {log.txHash && (
                      <a
                        href={`https://solscan.io/tx/${log.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200 underline"
                      >
                        https://solscan.io/tx/{shortenAddress(log.txHash, 8, 6)}
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
