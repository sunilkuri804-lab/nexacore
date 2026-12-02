import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  KeyRound,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { Keypair } from '@solana/web3.js';
import { useEffect, useRef, useState } from 'react';
import {
  NXC_TOKEN_ADDRESS,
  SOLANA_TRADE_TOKENS,
  SwapTargetConfig,
} from '../data/nexacoreData';
import { ConnectedWallet, TokenSecurityReport } from '../types/nexacore';
import {
  analyzeTokenAddress,
  formatCompactUsd,
  formatTokenPrice,
  searchDexScreenerTokens,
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
  withdrawAllFromVaultToPhantom,
} from '../utils/web3Wallet';

interface DexTerminalProps {
  wallet: ConnectedWallet | null;
  isVipHolder: boolean;
  selectedReport: TokenSecurityReport | null;
  prefillToken?: SwapTargetConfig | null;
  onSelectTokenReport: (report: TokenSecurityReport) => void;
  onSwapSuccess: (nxcReceived: number, burnedUsd: number) => void;
  onWalletConnected: (address: string) => void;
  onConnectPhantomClick: () => void;
  onOpenWalletModal: () => void;
}

const SOL_WRAPPED_MINT = 'So11111111111111111111111111111111111111112';

const mapToDexSlug = (chainId?: string): string => {
  const c = (chainId || 'solana').toLowerCase();
  if (c.includes('solana')) return 'solana';
  if (c.includes('eth')) return 'ethereum';
  if (c.includes('bsc') || c.includes('bnb')) return 'bsc';
  if (c.includes('base')) return 'base';
  if (c.includes('arb')) return 'arbitrum';
  if (c.includes('poly')) return 'polygon';
  return 'solana';
};

interface WatchlistToken {
  mint: string;
  symbol: string;
  name: string;
  safetyScore: number;
  priceUsd: number;
}

interface BotActivePosition {
  mint: string;
  symbol: string;
  safetyScore: number;
  entryPriceUsd: number;
  currentPriceUsd: number;
  solSpent: number;
  entryTxHash: string;
  approvalMode: 'phantom' | 'vault';
}

export default function DexTerminal({
  wallet,
  isVipHolder,
  selectedReport,
  prefillToken,
  onSelectTokenReport,
  onSwapSuccess,
  onWalletConnected,
  onConnectPhantomClick,
  onOpenWalletModal,
}: DexTerminalProps) {
  // Active Selected Token on Chart
  const [selectedMint, setSelectedMint] = useState<string>(SOLANA_TRADE_TOKENS[0].mint);
  const [selectedChainSlug, setSelectedChainSlug] = useState<string>('solana');
  const [solPriceUsd, setSolPriceUsd] = useState<number>(185);

  // ONLY 2 TABS: "Buy / Sell" and "🤖 AI Auto-Bot [VIP]"
  const [activeTab, setActiveTab] = useState<'swap' | 'autobot'>('swap');

  // TAB 1: Buy / Sell State
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amountInput, setAmountInput] = useState<string>('0.1');
  const [phantomSolBalance, setPhantomSolBalance] = useState<number | null>(null);
  const [phantomSplBalance, setPhantomSplBalance] = useState<number>(0);
  const [isExecutingSwap, setIsExecutingSwap] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [swapTxHash, setSwapTxHash] = useState<string | null>(null);

  // TAB 2: 🤖 AI Auto-Bot [VIP] State
  const [botTokenMode, setBotTokenMode] = useState<'selected' | 'watchlist' | 'ai90'>('selected');
  const [watchlist, setWatchlist] = useState<WatchlistToken[]>([
    {
      mint: SOLANA_TRADE_TOKENS[0].mint,
      symbol: SOLANA_TRADE_TOKENS[0].symbol,
      name: SOLANA_TRADE_TOKENS[0].name,
      safetyScore: 94,
      priceUsd: 0,
    },
  ]);
  const [watchlistSearchQuery, setWatchlistSearchQuery] = useState('');
  const [watchlistSearchResults, setWatchlistSearchResults] = useState<TokenSecurityReport[]>([]);
  const [isSearchingWatchlist, setIsSearchingWatchlist] = useState(false);

  const [tradeSizeSol, setTradeSizeSol] = useState<string>('0.1');
  const [takeProfitPct, setTakeProfitPct] = useState<number>(25);
  const [stopLossPct, setStopLossPct] = useState<number>(10);
  const [approvalMode, setApprovalMode] = useState<'phantom' | 'vault'>('phantom');
  const [isBotRunning, setIsBotRunning] = useState(false);
  const [isScanningCycle, setIsScanningCycle] = useState(false);
  const [scanCountdown, setScanCountdown] = useState<number>(15);
  const [queuedCandidate, setQueuedCandidate] = useState<{
    symbol: string;
    name: string;
    score: number;
    priceUsd: number;
  } | null>(null);
  const [botStatusText, setBotStatusText] = useState<string>(
    'Ready · Select tokens, TP/SL & approval mode, then press Start AI Auto-Bot.'
  );
  const [botTxHash, setBotTxHash] = useState<string | null>(null);
  const [openPosition, setOpenPosition] = useState<BotActivePosition | null>(null);

  // Pre-Funded Auto-Vault Keypair State (localStorage)
  const [vaultKeypair, setVaultKeypair] = useState<Keypair | null>(null);
  const vaultAddress = vaultKeypair ? vaultKeypair.publicKey.toBase58() : '';
  const [vaultSolBalance, setVaultSolBalance] = useState<number>(0);
  const [depositSolInput, setDepositSolInput] = useState<string>('0.25');
  const [isVaultBusy, setIsVaultBusy] = useState(false);
  const [vaultMsg, setVaultMsg] = useState<{ text: string; txHash?: string; isErr?: boolean } | null>(
    null
  );
  const [showVaultKey, setShowVaultKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const cycleLockRef = useRef(false);

  useEffect(() => {
    void getOrCreateVaultKeypair().then(setVaultKeypair);
    void fetchLiveSwapTokenPrices().then((p) => {
      if (p.SOL && p.SOL > 0) setSolPriceUsd(p.SOL);
    });
  }, []);

  useEffect(() => {
    if (!selectedReport) return;
    setSelectedChainSlug(mapToDexSlug(selectedReport.chainId));
    setSelectedMint(selectedReport.address);
    setSwapError(null);
    setSwapTxHash(null);
  }, [selectedReport]);

  useEffect(() => {
    if (!prefillToken) return;
    if (prefillToken.chainType === 'solana' && prefillToken.contractAddress.length >= 32) {
      setSelectedChainSlug('solana');
      setSelectedMint(prefillToken.contractAddress);
      setActiveTab('swap');
    }
  }, [prefillToken]);

  const refreshBalances = async () => {
    if (vaultAddress) {
      try {
        const vBal = await fetchLiveSolBalance(vaultAddress);
        setVaultSolBalance(vBal);
      } catch {
        // ignore transient RPC issue
      }
    }
    if (wallet && !wallet.isDemo && !wallet.address.startsWith('0x')) {
      try {
        const [solBal, splBal] = await Promise.all([
          fetchLiveSolBalance(wallet.address),
          selectedChainSlug === 'solana'
            ? fetchSolanaSplTokenBalance(wallet.address, selectedMint)
            : Promise.resolve({ uiAmount: 0, rawAmount: '0', decimals: 6 }),
        ]);
        setPhantomSolBalance(solBal);
        setPhantomSplBalance(splBal.uiAmount);
      } catch {
        // ignore transient RPC issue
      }
    } else {
      setPhantomSolBalance(null);
      setPhantomSplBalance(0);
    }
  };

  useEffect(() => {
    void refreshBalances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, selectedMint, selectedChainSlug, vaultAddress]);

  const isSolanaToken = selectedChainSlug === 'solana';
  const tokenSymbol = selectedReport?.symbol || SOLANA_TRADE_TOKENS[0].symbol;
  const tokenName = selectedReport?.name || SOLANA_TRADE_TOKENS[0].name;
  const tokenPriceUsd = selectedReport?.priceUsd ?? 0;
  const tokenLiquidityUsd = selectedReport?.liquidityUsd ?? 0;
  const tokenMarketCapUsd = selectedReport?.marketCapUsd ?? 0;
  const safetyScore = selectedReport?.safetyScore ?? 76;
  const isSafe = safetyScore >= 70;
  const liquidityNote =
    tokenLiquidityUsd >= 100000
      ? 'Liquidity Verified'
      : tokenLiquidityUsd >= 25000
      ? 'Moderate Liquidity'
      : 'Low Liquidity';

  const numericAmount = Math.max(0, Number.parseFloat(amountInput) || 0);
  const grossTradeUsd =
    side === 'buy' ? numericAmount * solPriceUsd : numericAmount * tokenPriceUsd;
  const feeUsd = grossTradeUsd * 0.005;
  const burnUsd = feeUsd * 0.8 * 0.99;

  const handleSellPercentage = (pct: number) => {
    setSwapError(null);
    setSwapTxHash(null);
    if (phantomSplBalance <= 0) {
      setSwapError(`0 ${tokenSymbol} found in connected Phantom wallet.`);
      return;
    }
    const amt = phantomSplBalance * pct;
    setAmountInput(amt >= 1 ? amt.toFixed(2) : amt.toFixed(6));
  };

  const handleExecuteManualSwap = async () => {
    if (numericAmount <= 0 || isExecutingSwap || !isSolanaToken) return;
    setSwapError(null);
    setSwapTxHash(null);
    setIsExecutingSwap(true);

    try {
      const res = await executeJupiterV1Swap({
        inputMint: side === 'buy' ? SOL_WRAPPED_MINT : selectedMint,
        outputMint: side === 'buy' ? selectedMint : SOL_WRAPPED_MINT,
        amountUi: numericAmount,
        slippageBps: 100,
      });

      if (!wallet) {
        onWalletConnected(res.walletAddress);
      }
      setSwapTxHash(res.txHash);
      onSwapSuccess(0, burnUsd);
      void refreshBalances();
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Swap cancelled in Phantom wallet.');
    } finally {
      setIsExecutingSwap(false);
    }
  };

  // Watchlist Search Helper
  const handleSearchWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = watchlistSearchQuery.trim();
    if (!q) return;
    setIsSearchingWatchlist(true);
    try {
      const results = await searchDexScreenerTokens(q);
      setWatchlistSearchResults(
        results.filter((r) => r.chainId.toLowerCase().includes('solana')).slice(0, 5)
      );
    } catch {
      setWatchlistSearchResults([]);
    } finally {
      setIsSearchingWatchlist(false);
    }
  };

  const handleAddToWatchlist = (rep: TokenSecurityReport) => {
    setWatchlist((prev) => {
      if (prev.some((w) => w.mint === rep.address)) return prev;
      return [
        ...prev,
        {
          mint: rep.address,
          symbol: rep.symbol,
          name: rep.name,
          safetyScore: rep.safetyScore,
          priceUsd: rep.priceUsd,
        },
      ];
    });
    setWatchlistSearchResults([]);
    setWatchlistSearchQuery('');
  };

  // Pre-Funded Auto-Vault Deposit & Withdraw All
  const handleDepositVault = async () => {
    const amt = Number.parseFloat(depositSolInput) || 0;
    if (amt <= 0 || isVaultBusy || !vaultAddress) return;
    setIsVaultBusy(true);
    setVaultMsg(null);
    try {
      const res = await depositSolToVaultViaPhantom(vaultAddress, amt);
      if (!wallet) onWalletConnected(res.walletAddress);
      setVaultMsg({ text: `Deposited ${amt} SOL to Auto-Vault.`, txHash: res.txHash });
      setTimeout(() => void refreshBalances(), 1500);
    } catch (err) {
      setVaultMsg({
        text: err instanceof Error ? err.message : 'Deposit cancelled.',
        isErr: true,
      });
    } finally {
      setIsVaultBusy(false);
    }
  };

  const handleWithdrawAllVault = async () => {
    if (isVaultBusy || !vaultKeypair) return;
    setIsVaultBusy(true);
    setVaultMsg(null);
    try {
      const dest =
        wallet && !wallet.isDemo && !wallet.address.startsWith('0x') ? wallet.address : undefined;
      const res = await withdrawAllFromVaultToPhantom(vaultKeypair, dest);
      setVaultMsg({
        text: `Withdrew ${res.withdrawnSol.toFixed(5)} SOL to Phantom.`,
        txHash: res.txHash,
      });
      setTimeout(() => void refreshBalances(), 1500);
    } catch (err) {
      setVaultMsg({
        text: err instanceof Error ? err.message : 'Withdrawal failed.',
        isErr: true,
      });
    } finally {
      setIsVaultBusy(false);
    }
  };

  // Real AI Auto-Bot Cycle
  const runAutoTradeCycle = async () => {
    if (cycleLockRef.current) return;
    cycleLockRef.current = true;
    setIsScanningCycle(true);

    try {
      if (openPosition) {
        const latest = await analyzeTokenAddress(openPosition.mint, 'solana');
        const currentPrice = latest.priceUsd > 0 ? latest.priceUsd : openPosition.currentPriceUsd;
        const pnlPct =
          openPosition.entryPriceUsd > 0
            ? ((currentPrice - openPosition.entryPriceUsd) / openPosition.entryPriceUsd) * 100
            : 0;

        setOpenPosition((prev) => (prev ? { ...prev, currentPriceUsd: currentPrice } : null));

        if (pnlPct >= takeProfitPct || pnlPct <= -stopLossPct) {
          const triggerLabel =
            pnlPct >= takeProfitPct ? `TP +${takeProfitPct}%` : `SL -${stopLossPct}%`;
          const ownerAddr =
            openPosition.approvalMode === 'vault'
              ? vaultAddress
              : wallet && !wallet.isDemo && !wallet.address.startsWith('0x')
              ? wallet.address
              : undefined;

          if (ownerAddr) {
            const spl = await fetchSolanaSplTokenBalance(ownerAddr, openPosition.mint);
            if (spl.uiAmount > 0) {
              setBotStatusText(
                `${triggerLabel} hit on $${openPosition.symbol}. Executing Auto-Sell...`
              );
              const sellRes =
                openPosition.approvalMode === 'vault' && vaultKeypair
                  ? await executeJupiterV1SwapWithKeypair({
                      keypair: vaultKeypair,
                      inputMint: openPosition.mint,
                      outputMint: SOL_WRAPPED_MINT,
                      amountUi: spl.uiAmount,
                      slippageBps: 100,
                    })
                  : await executeJupiterV1Swap({
                      inputMint: openPosition.mint,
                      outputMint: SOL_WRAPPED_MINT,
                      amountUi: spl.uiAmount,
                      slippageBps: 100,
                    });
              setBotTxHash(sellRes.txHash);
              setBotStatusText(
                `${triggerLabel} Sold $${openPosition.symbol} back to SOL (${
                  pnlPct >= 0 ? '+' : ''
                }${pnlPct.toFixed(2)}%).`
              );
              setOpenPosition(null);
              void refreshBalances();
              return;
            }
          }
          setBotStatusText(
            `${triggerLabel} reached for $${openPosition.symbol} · awaiting settled SPL balance.`
          );
          return;
        }

        setBotStatusText(
          `Holding $${openPosition.symbol} · ${formatTokenPrice(currentPrice)} (${
            pnlPct >= 0 ? '+' : ''
          }${pnlPct.toFixed(2)}% | TP +${takeProfitPct}% / SL -${stopLossPct}%)`
        );
        return;
      }

      let target: TokenSecurityReport | null = null;
      if (botTokenMode === 'selected') {
        if (!isSolanaToken) {
          setBotStatusText('Selected chart token is non-Solana. Pick a Solana token to trade.');
          setIsBotRunning(false);
          return;
        }
        setBotStatusText(`Inspecting selected chart token $${tokenSymbol}...`);
        target = await analyzeTokenAddress(selectedMint, 'solana');
      } else if (botTokenMode === 'watchlist') {
        if (watchlist.length === 0) {
          setBotStatusText('Custom Watchlist is empty. Add at least 1 Solana token.');
          setIsBotRunning(false);
          return;
        }
        setBotStatusText(`Checking ${watchlist.length} Custom Watchlist token(s)...`);
        const reports = await Promise.all(
          watchlist.map((w) => analyzeTokenAddress(w.mint, 'solana').catch(() => null))
        );
        const valid = reports.filter((r): r is TokenSecurityReport => Boolean(r));
        valid.sort((a, b) => b.safetyScore - a.safetyScore);
        target = valid[0] ?? null;
      } else {
        setBotStatusText('Scanning live DexScreener pools for 90+ Safe Coins...');
        const safe90 = await discoverLiveSolana90PlusTokens(90);
        target = safe90[0] ?? null;
        if (!target) {
          setQueuedCandidate(null);
          setBotStatusText('No 90+ Safe Coins matched this cycle. Re-scanning in 15s...');
          return;
        }
      }

      if (!target) {
        setBotStatusText('Unable to resolve target token on DexScreener.');
        return;
      }

      setQueuedCandidate({
        symbol: target.symbol,
        name: target.name,
        score: target.safetyScore,
        priceUsd: target.priceUsd,
      });

      const sizeSol = Math.max(0.01, Number.parseFloat(tradeSizeSol) || 0.1);
      setBotStatusText(
        `Queued: ${target.name} ($${target.symbol}) · Score ${target.safetyScore}/100 · ${formatTokenPrice(
          target.priceUsd
        )} — ${
          approvalMode === 'phantom'
            ? 'Opening Phantom Wallet Approval...'
            : 'Executing via Pre-Funded Auto-Vault...'
        }`
      );

      if (approvalMode === 'vault' && !vaultKeypair) {
        throw new Error('Auto-Vault keypair still initializing.');
      }

      const buyRes =
        approvalMode === 'vault'
          ? await executeJupiterV1SwapWithKeypair({
              keypair: vaultKeypair!,
              inputMint: SOL_WRAPPED_MINT,
              outputMint: target.address,
              amountUi: sizeSol,
              slippageBps: 100,
            })
          : await executeJupiterV1Swap({
              inputMint: SOL_WRAPPED_MINT,
              outputMint: target.address,
              amountUi: sizeSol,
              slippageBps: 100,
            });

      if (!wallet && 'walletAddress' in buyRes && typeof buyRes.walletAddress === 'string') {
        onWalletConnected(buyRes.walletAddress);
      }

      const txBurnUsd = sizeSol * solPriceUsd * 0.005 * 0.8 * 0.99;
      onSwapSuccess(0, txBurnUsd);

      setBotTxHash(buyRes.txHash);
      setOpenPosition({
        mint: target.address,
        symbol: target.symbol,
        safetyScore: target.safetyScore,
        entryPriceUsd: target.priceUsd,
        currentPriceUsd: target.priceUsd,
        solSpent: sizeSol,
        entryTxHash: buyRes.txHash,
        approvalMode,
      });
      setBotStatusText(
        `Bought ${sizeSol} SOL of $${target.symbol} (${target.safetyScore}/100) · Monitoring TP +${takeProfitPct}% / SL -${stopLossPct}%.`
      );
      void refreshBalances();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Auto-Bot stopped.';
      setBotStatusText(msg);
      if (
        msg.toLowerCase().includes('insufficient sol') ||
        msg.toLowerCase().includes('not detected') ||
        msg.toLowerCase().includes('reject') ||
        msg.toLowerCase().includes('cancel')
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

    void runAutoTradeCycle();
    setScanCountdown(15);

    const timer = setInterval(() => {
      setScanCountdown((prev) => {
        if (prev <= 1) {
          void runAutoTradeCycle();
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isBotRunning,
    botTokenMode,
    selectedMint,
    tradeSizeSol,
    takeProfitPct,
    stopLossPct,
    approvalMode,
  ]);

  const handleCloseOpenPosition = async () => {
    if (!openPosition || isScanningCycle) return;
    setIsScanningCycle(true);
    try {
      const ownerAddr =
        openPosition.approvalMode === 'vault'
          ? vaultAddress
          : wallet && !wallet.isDemo && !wallet.address.startsWith('0x')
          ? wallet.address
          : undefined;
      if (!ownerAddr) throw new Error('Connect wallet to sell open position.');
      const spl = await fetchSolanaSplTokenBalance(ownerAddr, openPosition.mint);
      if (spl.uiAmount <= 0) throw new Error(`0 ${openPosition.symbol} balance to sell.`);

      const sellRes =
        openPosition.approvalMode === 'vault' && vaultKeypair
          ? await executeJupiterV1SwapWithKeypair({
              keypair: vaultKeypair,
              inputMint: openPosition.mint,
              outputMint: SOL_WRAPPED_MINT,
              amountUi: spl.uiAmount,
              slippageBps: 100,
            })
          : await executeJupiterV1Swap({
              inputMint: openPosition.mint,
              outputMint: SOL_WRAPPED_MINT,
              amountUi: spl.uiAmount,
              slippageBps: 100,
            });
      setBotTxHash(sellRes.txHash);
      setBotStatusText(`Sold $${openPosition.symbol} back to SOL.`);
      setOpenPosition(null);
      void refreshBalances();
    } catch (err) {
      setBotStatusText(err instanceof Error ? err.message : 'Manual sell cancelled.');
    } finally {
      setIsScanningCycle(false);
    }
  };

  const handleUnlockVipClick = () => {
    if (NXC_TOKEN_ADDRESS !== 'COMING_SOON_DEC_7') {
      void analyzeTokenAddress(NXC_TOKEN_ADDRESS, 'solana')
        .then((rep) => {
          onSelectTokenReport(rep);
          setActiveTab('swap');
        })
        .catch(() => {
          setSelectedChainSlug('solana');
          setSelectedMint(NXC_TOKEN_ADDRESS);
          setActiveTab('swap');
        });
      return;
    }
    if (!wallet) {
      onConnectPhantomClick();
    } else {
      onOpenWalletModal();
    }
  };

  const currentNxc = wallet?.nxcBalance ?? 0;

  return (
    <div className="space-y-3">
      {/* 1. SECOND ROW: Token Scan Summary */}
      <section
        aria-label="Token Scan Summary"
        className="flex flex-col gap-2.5 rounded-2xl border border-slate-800/90 bg-[#0B121F] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-lg sm:text-xl font-bold text-white">
                {tokenName}
              </span>
              <span className="font-mono text-xs font-bold text-cyan-400">${tokenSymbol}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
            <div>
              <span className="text-slate-400 mr-1.5">Price:</span>
              <strong className="text-sm text-white">
                {tokenPriceUsd > 0 ? formatTokenPrice(tokenPriceUsd) : '...'}
              </strong>
            </div>
            <div>
              <span className="text-slate-400 mr-1.5">Liquidity:</span>
              <strong className="text-cyan-300">{formatCompactUsd(tokenLiquidityUsd)}</strong>
            </div>
            <div>
              <span className="text-slate-400 mr-1.5">MCap:</span>
              <strong className="text-slate-200">{formatCompactUsd(tokenMarketCapUsd)}</strong>
            </div>
          </div>
        </div>

        {/* Prominent AI Safety Score Badge */}
        <div
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 font-mono text-xs sm:text-sm font-extrabold shrink-0 ${
            isSafe
              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
              : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
          }`}
        >
          <span>
            🛡️ AI Safety Score: {safetyScore}/100 {isSafe ? 'SAFE' : 'RISKY'} — {liquidityNote}
          </span>
        </div>
      </section>

      {/* 2. COMPACT LIVE CHART (240px height) */}
      <section
        aria-label="Live DexScreener Chart"
        className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-3 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5">
            {SOLANA_TRADE_TOKENS.slice(0, 4).map((t) => (
              <button
                key={t.mint}
                type="button"
                onClick={() => {
                  void analyzeTokenAddress(t.mint, 'solana')
                    .then(onSelectTokenReport)
                    .catch(() => {
                      setSelectedChainSlug('solana');
                      setSelectedMint(t.mint);
                    });
                }}
                className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-bold cursor-pointer transition-colors ${
                  t.mint === selectedMint && isSolanaToken
                    ? 'bg-cyan-500 text-slate-950'
                    : 'border border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                }`}
              >
                {t.symbol}
              </button>
            ))}
          </div>

          <a
            href={`https://dexscreener.com/${selectedChainSlug}/${encodeURIComponent(
              selectedMint
            )}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap"
          >
            Full Chart <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </a>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#05080F]">
          <iframe
            key={`${selectedChainSlug}-${selectedMint}`}
            src={`https://dexscreener.com/${selectedChainSlug}/${encodeURIComponent(
              selectedMint
            )}?embed=1&theme=dark&trades=0&info=0`}
            title={`${tokenSymbol} Live Candlestick Chart`}
            className="h-[240px] w-full border-0"
            loading="lazy"
          />
        </div>
      </section>

      {/* 3. SINGLE TRADE BOX WITH ONLY 2 TABS ("Buy / Sell" and "🤖 AI Auto-Bot [VIP]") */}
      <section
        aria-label="Trade Box"
        className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-3.5 sm:p-4 space-y-3.5"
      >
        <div
          className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#06090F] p-1"
          role="tablist"
          aria-label="Trade Mode Tabs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'swap'}
            onClick={() => setActiveTab('swap')}
            className={`rounded-lg py-2 px-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'swap'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Buy / Sell
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'autobot'}
            onClick={() => setActiveTab('autobot')}
            className={`rounded-lg py-2 px-3 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'autobot'
                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            🤖 AI Auto-Bot [VIP]
          </button>
        </div>

        {/* TAB 1: Buy / Sell */}
        {activeTab === 'swap' && (
          <div className="space-y-3">
            {!isSolanaToken && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
                <span>Jupiter v1 swaps execute on Solana SPL pools.</span>
                <button
                  type="button"
                  onClick={() => {
                    void analyzeTokenAddress(SOLANA_TRADE_TOKENS[0].mint, 'solana')
                      .then(onSelectTokenReport)
                      .catch(() => {
                        setSelectedChainSlug('solana');
                        setSelectedMint(SOLANA_TRADE_TOKENS[0].mint);
                      });
                  }}
                  className="rounded bg-cyan-500 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-950 cursor-pointer"
                >
                  Switch to BONK
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-center">
              {/* Left: BUY / SELL + Balance */}
              <div className="md:col-span-4 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSide('buy');
                      setAmountInput('0.1');
                      setSwapError(null);
                      setSwapTxHash(null);
                    }}
                    className={`rounded-lg py-2.5 text-xs font-extrabold border cursor-pointer ${
                      side === 'buy'
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                    }`}
                  >
                    🟢 BUY
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSide('sell');
                      setAmountInput(phantomSplBalance > 0 ? String(phantomSplBalance) : '');
                      setSwapError(null);
                      setSwapTxHash(null);
                    }}
                    className={`rounded-lg py-2.5 text-xs font-extrabold border cursor-pointer ${
                      side === 'sell'
                        ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                        : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                    }`}
                  >
                    🔴 SELL
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#06090F] px-3 py-2 font-mono text-[11px] text-slate-400">
                  <span>{side === 'buy' ? 'SOL Bal' : `${tokenSymbol} Bal`}</span>
                  <span className="font-bold text-slate-200 tabular-nums">
                    {side === 'buy'
                      ? phantomSolBalance !== null
                        ? `${phantomSolBalance.toFixed(4)} SOL`
                        : 'Not Connected'
                      : `${phantomSplBalance.toLocaleString(undefined, {
                          maximumFractionDigits: 2,
                        })}`}
                  </span>
                </div>
              </div>

              {/* Middle: Amount Input + Quick Presets */}
              <div className="md:col-span-5 rounded-xl border border-slate-800 bg-[#06090F] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#0F1726] px-2 py-1 font-mono text-xs font-bold text-cyan-300">
                    {side === 'buy' ? 'SOL' : `$${tokenSymbol}`}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value);
                      setSwapError(null);
                      setSwapTxHash(null);
                    }}
                    placeholder={side === 'buy' ? '0.1' : '0.00'}
                    className="w-full bg-transparent text-right font-mono text-xl font-bold tabular-nums text-white focus:outline-none"
                    aria-label="Swap amount"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {side === 'buy'
                    ? [0.1, 0.5, 1.0].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setAmountInput(preset.toFixed(1));
                            setSwapError(null);
                            setSwapTxHash(null);
                          }}
                          className={`rounded-md border py-1 font-mono text-[11px] font-bold cursor-pointer ${
                            Number(amountInput) === preset
                              ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                              : 'border-slate-800 bg-[#0B121F] text-slate-300 hover:text-white'
                          }`}
                        >
                          {preset.toFixed(1)} SOL
                        </button>
                      ))
                    : [
                        { label: '25%', pct: 0.25 },
                        { label: '50%', pct: 0.5 },
                        { label: '100%', pct: 1.0 },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => handleSellPercentage(btn.pct)}
                          className="rounded-md border border-slate-800 bg-[#0B121F] py-1 font-mono text-[11px] font-bold text-rose-300 hover:border-rose-400/60 cursor-pointer"
                        >
                          {btn.label}
                        </button>
                      ))}
                </div>
              </div>

              {/* Right: Execute CTA + 0.5% Protocol Fee */}
              <div className="md:col-span-3 space-y-1.5">
                <button
                  type="button"
                  onClick={() => void handleExecuteManualSwap()}
                  disabled={numericAmount <= 0 || isExecutingSwap || !isSolanaToken}
                  className={`w-full rounded-xl py-3.5 px-3 text-xs sm:text-sm font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
                    side === 'buy'
                      ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 hover:brightness-110'
                      : 'bg-rose-500 text-white hover:bg-rose-400'
                  }`}
                >
                  {isExecutingSwap
                    ? 'Confirm Phantom...'
                    : side === 'buy'
                    ? `🟢 Buy ${tokenSymbol}`
                    : `🔴 Sell ${tokenSymbol}`}
                </button>
                <div className="text-center font-mono text-[11px] text-slate-400">
                  0.5% protocol fee {feeUsd > 0 ? `(≈$${feeUsd.toFixed(3)})` : ''}
                </div>
              </div>
            </div>

            {swapError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 font-mono text-xs text-rose-300">
                {swapError}
              </div>
            )}

            {swapTxHash && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/20 px-3 py-2 font-mono text-xs text-emerald-300">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  Confirmed on Solana Mainnet
                </span>
                <a
                  href={`https://solscan.io/tx/${swapTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-300 underline"
                >
                  https://solscan.io/tx/{shortenAddress(swapTxHash, 6, 6)}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: 🤖 AI Auto-Bot [VIP] */}
        {activeTab === 'autobot' && (
          <div className="space-y-3">
            {/* Integrated VIP Access & 1-Line Tokenomics Banner at Top of Tab 2 */}
            <div className="rounded-xl border border-slate-800 bg-[#06090F] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-xs">
                  <Crown className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
                  <span className="font-bold text-white">VIP Status:</span>
                  <span
                    className={`font-bold tabular-nums ${
                      isVipHolder ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {currentNxc.toLocaleString()} / 50,000 $NXC
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleUnlockVipClick}
                  className="rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                >
                  {isVipHolder ? 'VIP Unlocked · Manage' : 'Buy 50,000 $NXC to Unlock VIP'}
                </button>
              </div>

              <div className="border-t border-slate-800/80 pt-1.5 font-mono text-[11px] text-slate-400">
                <strong className="text-slate-200">500 Crore / 5B $NXC Total Supply:</strong>{' '}
                <span className="text-cyan-300">80% Liquidity Pool [400 Cr]</span>,{' '}
                <span className="text-emerald-300">20% Creator/Growth [100 Cr]</span>
              </div>
            </div>

            {/* Token Selection for AI Bot */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono font-bold text-cyan-400">
                Token Selection for AI Bot
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setBotTokenMode('selected')}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                    botTokenMode === 'selected'
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                  }`}
                >
                  🎯 Selected Chart Token (${tokenSymbol})
                </button>
                <button
                  type="button"
                  onClick={() => setBotTokenMode('watchlist')}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                    botTokenMode === 'watchlist'
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                  }`}
                >
                  ✅ Custom Watchlist ({watchlist.length})
                </button>
                <button
                  type="button"
                  onClick={() => setBotTokenMode('ai90')}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                    botTokenMode === 'ai90'
                      ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                  }`}
                >
                  🌐 AI 90+ Safe Coins
                </button>
              </div>
            </div>

            {/* Inline Custom Watchlist Picker */}
            {botTokenMode === 'watchlist' && (
              <div className="rounded-xl border border-slate-800 bg-[#06090F] p-2.5 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {watchlist.map((item) => (
                    <span
                      key={item.mint}
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-200"
                    >
                      ${item.symbol} ({item.safetyScore})
                      <button
                        type="button"
                        onClick={() =>
                          setWatchlist((prev) => prev.filter((w) => w.mint !== item.mint))
                        }
                        className="text-slate-400 hover:text-rose-300 cursor-pointer"
                        aria-label={`Remove ${item.symbol}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>

                <form onSubmit={handleSearchWatchlist} className="relative flex gap-1.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={watchlistSearchQuery}
                      onChange={(e) => setWatchlistSearchQuery(e.target.value)}
                      placeholder="Add Solana token to watchlist (e.g. WIF, TRUMP)..."
                      className="w-full rounded-lg border border-slate-700 bg-[#0B121F] py-1.5 pl-7 pr-2 font-mono text-[11px] text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSearchingWatchlist}
                    className="rounded-lg bg-cyan-500/20 px-3 py-1 font-mono text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/30 cursor-pointer"
                  >
                    {isSearchingWatchlist ? '...' : 'Add'}
                  </button>
                </form>

                {watchlistSearchResults.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {watchlistSearchResults.map((res) => (
                      <button
                        key={res.address}
                        type="button"
                        onClick={() => handleAddToWatchlist(res)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B121F] px-2 py-1 font-mono text-[11px] text-slate-200 hover:border-emerald-400 cursor-pointer"
                      >
                        <Plus className="h-3 w-3 text-emerald-400" />
                        ${res.symbol} · {res.safetyScore}/100
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Trade Size, Fully Custom Take Profit (1%-500%) & Custom Stop Loss (1%-95%) */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-[#06090F] p-2.5 flex flex-col justify-between">
                <label htmlFor="ai-trade-size" className="block font-mono text-[10px] text-slate-400">
                  Trade Size (SOL)
                </label>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <input
                    id="ai-trade-size"
                    type="number"
                    min="0.001"
                    step="any"
                    value={tradeSizeSol}
                    onChange={(e) => setTradeSizeSol(e.target.value)}
                    className="w-full bg-transparent font-mono text-base font-bold text-white focus:outline-none"
                  />
                  <span className="font-mono text-xs font-bold text-cyan-300">SOL</span>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-[#06090F] p-2.5 space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <label htmlFor="ai-tp-input" className="text-emerald-300 font-semibold">
                    Take Profit (TP %)
                  </label>
                  <div className="flex items-center gap-0.5 rounded border border-emerald-500/30 bg-[#0B121F] px-1.5 py-0.5 font-bold text-white">
                    <span className="text-emerald-400">+</span>
                    <input
                      id="ai-tp-input"
                      type="number"
                      min={1}
                      max={500}
                      step="any"
                      value={takeProfitPct}
                      onChange={(e) => {
                        const val = Number.parseFloat(e.target.value);
                        if (!Number.isNaN(val)) {
                          setTakeProfitPct(Math.max(1, Math.min(500, val)));
                        }
                      }}
                      className="w-12 bg-transparent text-right text-xs focus:outline-none tabular-nums"
                    />
                    <span className="text-slate-400">%</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={500}
                  step={1}
                  value={Math.min(500, Math.max(1, takeProfitPct))}
                  onChange={(e) => setTakeProfitPct(Number(e.target.value))}
                  aria-label="Take Profit percentage slider"
                  className="w-full h-1.5 accent-emerald-400 cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[9px] text-slate-500">
                  <span>1%</span>
                  <span>250%</span>
                  <span>500%</span>
                </div>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-[#06090F] p-2.5 space-y-2">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <label htmlFor="ai-sl-input" className="text-rose-300 font-semibold">
                    Stop Loss (SL %)
                  </label>
                  <div className="flex items-center gap-0.5 rounded border border-rose-500/30 bg-[#0B121F] px-1.5 py-0.5 font-bold text-white">
                    <span className="text-rose-400">-</span>
                    <input
                      id="ai-sl-input"
                      type="number"
                      min={1}
                      max={95}
                      step="any"
                      value={stopLossPct}
                      onChange={(e) => {
                        const val = Number.parseFloat(e.target.value);
                        if (!Number.isNaN(val)) {
                          setStopLossPct(Math.max(1, Math.min(95, val)));
                        }
                      }}
                      className="w-12 bg-transparent text-right text-xs focus:outline-none tabular-nums"
                    />
                    <span className="text-slate-400">%</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={1}
                  max={95}
                  step={1}
                  value={Math.min(95, Math.max(1, stopLossPct))}
                  onChange={(e) => setStopLossPct(Number(e.target.value))}
                  aria-label="Stop Loss percentage slider"
                  className="w-full h-1.5 accent-rose-400 cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[9px] text-slate-500">
                  <span>1%</span>
                  <span>50%</span>
                  <span>95%</span>
                </div>
              </div>
            </div>

            {/* Payment Approval: Phantom Wallet Approval + Optional Pre-Funded Auto-Vault */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setApprovalMode('phantom')}
                className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                  approvalMode === 'phantom'
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                }`}
              >
                🛡️ Phantom Wallet Approval
              </button>
              <button
                type="button"
                onClick={() => setApprovalMode('vault')}
                className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all cursor-pointer ${
                  approvalMode === 'vault'
                    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
                }`}
              >
                ⚡ Pre-Funded Auto-Vault
              </button>
            </div>

            {/* Optional Pre-Funded Auto-Vault Controls */}
            {approvalMode === 'vault' && (
              <div className="rounded-xl border border-cyan-500/30 bg-[#06090F] p-2.5 space-y-2 text-[11px] font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-400">
                    Vault: <strong className="text-cyan-300">{shortenAddress(vaultAddress, 5, 5)}</strong>
                  </span>
                  <span className="font-bold text-emerald-300 tabular-nums">
                    {vaultSolBalance.toFixed(4)} SOL
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="number"
                    min="0.01"
                    step="0.05"
                    value={depositSolInput}
                    onChange={(e) => setDepositSolInput(e.target.value)}
                    className="w-20 rounded-md border border-slate-700 bg-[#0B121F] px-2 py-1 text-xs font-bold text-white focus:outline-none"
                    aria-label="Deposit SOL to Vault"
                  />
                  <button
                    type="button"
                    disabled={isVaultBusy}
                    onClick={() => void handleDepositVault()}
                    className="inline-flex items-center gap-1 rounded-md bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="h-3 w-3" /> Deposit
                  </button>
                  <button
                    type="button"
                    disabled={isVaultBusy}
                    onClick={() => void handleWithdrawAllVault()}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3 w-3" /> Withdraw All to Phantom
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowVaultKey((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#0B121F] px-2 py-1 text-[11px] text-amber-300 cursor-pointer"
                  >
                    <KeyRound className="h-3 w-3" /> {showVaultKey ? 'Hide' : 'Key'}
                  </button>
                </div>

                {showVaultKey && vaultKeypair && (
                  <div className="flex items-center justify-between gap-2 rounded bg-amber-950/20 p-2 text-[10px] text-amber-200">
                    <span className="truncate select-all">{encodeBase58(vaultKeypair.secretKey)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(encodeBase58(vaultKeypair.secretKey));
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 1500);
                      }}
                      className="inline-flex items-center gap-1 shrink-0 text-amber-300 cursor-pointer"
                    >
                      {copiedKey ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedKey ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}

                {vaultMsg && (
                  <div
                    className={`flex items-center justify-between gap-2 text-[11px] ${
                      vaultMsg.isErr ? 'text-rose-300' : 'text-emerald-300'
                    }`}
                  >
                    <span>{vaultMsg.text}</span>
                    {vaultMsg.txHash && (
                      <a
                        href={`https://solscan.io/tx/${vaultMsg.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-300 underline"
                      >
                        Solscan
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Main Action Button: Start AI Auto-Bot (0.5% Fee + 0.3% Profit Share) */}
            <div className="flex flex-wrap items-center gap-2">
              {openPosition && (
                <button
                  type="button"
                  disabled={isScanningCycle}
                  onClick={() => void handleCloseOpenPosition()}
                  className="rounded-xl bg-rose-500 px-3.5 py-3 text-xs font-extrabold text-white hover:bg-rose-400 cursor-pointer"
                >
                  Sell ${openPosition.symbol} Now
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsBotRunning((prev) => !prev)}
                className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                  isBotRunning
                    ? 'border border-rose-500/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                    : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.28)] hover:brightness-110'
                }`}
              >
                {isBotRunning ? (
                  <>
                    <Square className="h-3.5 w-3.5" />
                    Stop AI Auto-Bot ({scanCountdown}s)
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    Start AI Auto-Bot (0.5% Fee + 0.3% Profit Share)
                  </>
                )}
              </button>
            </div>

            {/* Compact Live Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06090F] px-3 py-2 font-mono text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <RefreshCw
                  className={`h-3 w-3 shrink-0 text-cyan-400 ${
                    isScanningCycle ? 'animate-spin' : ''
                  }`}
                />
                <span className="text-slate-200 truncate">{botStatusText}</span>
                {queuedCandidate && !openPosition && (
                  <span className="hidden md:inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                    ${queuedCandidate.symbol} ({queuedCandidate.score}/100)
                  </span>
                )}
              </div>

              {botTxHash && (
                <a
                  href={`https://solscan.io/tx/${botTxHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-300 underline shrink-0"
                >
                  https://solscan.io/tx/{shortenAddress(botTxHash, 5, 5)}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
