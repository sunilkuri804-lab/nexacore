import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Crown,
  ExternalLink,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  NXC_DEXSCREENER_URL,
  NXC_JUPITER_SWAP_URL,
  NXC_LIVE_STATUS_TEXT,
  NXC_TOKEN_ADDRESS,
  SOLANA_TRADE_TOKENS,
} from '../data/nexacoreData';
import { ConnectedWallet, TokenSecurityReport } from '../types/nexacore';
import { logUserActivity } from '../utils/activityLogger';
import {
  analyzeTokenAddress,
  formatTokenPrice,
  searchDexScreenerTokens,
  shortenAddress,
} from '../utils/securityEngine';
import {
  calculateFeeRoutingSplit,
  discoverMultiChainTokens,
  executeMultiChainSwap,
  FeeRoutingSplit,
  fetchEvmErc20DecimalsAndBalance,
  fetchLiveSwapTokenPrices,
  fetchSolanaSplTokenBalance,
  getMultiChainMeta,
} from '../utils/web3Wallet';

interface StepThreeVipTokenomicsProps {
  wallet: ConnectedWallet | null;
  isVipHolder: boolean;
  selectedReport: TokenSecurityReport | null;
  onConnectWalletClick: () => void;
  onBuyNxcClick: () => void;
  onWalletConnected?: (address: string, providerType?: 'phantom' | 'metamask') => void;
  onSwapSuccess?: (nxcReceived: number, burnedUsd: number) => void;
  onFeeApproved?: () => void;
  onBackToScanner?: () => void;
}

type BotChainFilter = 'ALL' | 'SOL' | 'ETH' | 'BSC' | 'BASE' | 'ARB' | 'POLY' | 'BTC';
type BotTargetMode = 'selected' | 'watchlist' | 'ai_scan';
type BotAmountUnit = 'USD' | 'SOL';

interface WatchlistEntry {
  address: string;
  chainId: string;
  chainBadge: string;
  symbol: string;
  name: string;
  safetyScore: number;
}

interface BotOpenPosition {
  address: string;
  chainId: string;
  chainBadge: string;
  symbol: string;
  name: string;
  safetyScore: number;
  entryPriceUsd: number;
  currentPriceUsd: number;
  tradeUsd: number;
  nativeAmount: number;
  entryTxHash: string;
  explorerUrl: string;
}

interface PendingBotTradeApproval {
  side: 'buy' | 'sell';
  noticeText: string;
  tokenAddress: string;
  chainId: string;
  chainBadge: string;
  symbol: string;
  name: string;
  safetyScore: number;
  tradeUsd: number;
  amountUi: number;
  netAmountUi: number;
  inputSymbol: string;
  protocolFeeUsd: number;
  aiProfitShareUsd: number;
  feeUsd: number;
  feeSplit: FeeRoutingSplit;
  pnlPct?: number;
}

const CHAIN_FILTER_OPTIONS: Array<{ key: BotChainFilter; label: string }> = [
  { key: 'ALL', label: 'All Chains (SOL, ETH, BSC, BASE, BTC)' },
  { key: 'SOL', label: 'SOL' },
  { key: 'ETH', label: 'ETH' },
  { key: 'BSC', label: 'BSC' },
  { key: 'BASE', label: 'BASE' },
  { key: 'ARB', label: 'ARB' },
  { key: 'POLY', label: 'POLY' },
  { key: 'BTC', label: 'BTC' },
];

const USD_AMOUNT_PRESETS = [100, 200, 300, 400];
const SOL_AMOUNT_PRESETS = [0.1, 0.5, 1.0, 2.0];

function defaultNativePrice(nativeSymbol: string): number {
  switch (nativeSymbol) {
    case 'SOL':
      return 185;
    case 'ETH':
      return 3120;
    case 'BNB':
      return 615;
    case 'POL':
      return 0.45;
    default:
      return 185;
  }
}

export default function StepThreeVipTokenomics({
  wallet,
  isVipHolder,
  selectedReport,
  onBuyNxcClick,
  onWalletConnected,
  onSwapSuccess,
  onFeeApproved,
  onBackToScanner,
}: StepThreeVipTokenomicsProps) {
  // User-configured Bot Rules
  const [chainFilter, setChainFilter] = useState<BotChainFilter>('ALL');
  const [targetMode, setTargetMode] = useState<BotTargetMode>('selected');
  const [amountUnit, setAmountUnit] = useState<BotAmountUnit>('USD');
  const [amountInput, setAmountInput] = useState<string>('200');
  const [minSafetyScore, setMinSafetyScore] = useState<number>(75);
  const [takeProfitPct, setTakeProfitPct] = useState<number>(25);
  const [stopLossPct, setStopLossPct] = useState<number>(10);

  // Custom Watchlist
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([
    {
      address: SOLANA_TRADE_TOKENS[0].mint,
      chainId: 'solana',
      chainBadge: 'SOL',
      symbol: 'BONK',
      name: 'Bonk',
      safetyScore: 92,
    },
    {
      address: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
      chainId: 'ethereum',
      chainBadge: 'BTC / ETH',
      symbol: 'WBTC',
      name: 'Wrapped BTC',
      safetyScore: 96,
    },
  ]);
  const [watchlistQuery, setWatchlistQuery] = useState('');
  const [watchlistResults, setWatchlistResults] = useState<TokenSecurityReport[]>([]);
  const [isSearchingWatchlist, setIsSearchingWatchlist] = useState(false);

  // Bot Execution State
  const [isBotRunning, setIsBotRunning] = useState(false);
  const [isVipModalOpen, setIsVipModalOpen] = useState(false);
  const [pendingBotTrade, setPendingBotTrade] = useState<PendingBotTradeApproval | null>(null);
  const [isExecutingApproval, setIsExecutingApproval] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string>(
    'Ready · Configure your rules above and click Start AI Auto-Bot.'
  );
  const [lastTx, setLastTx] = useState<{ hash: string; explorerUrl: string } | null>(null);
  const [openPosition, setOpenPosition] = useState<BotOpenPosition | null>(null);

  const cycleLockRef = useRef(false);
  const pricesRef = useRef<Record<string, number>>({ SOL: 185, ETH: 3120, BNB: 615, POL: 0.45 });

  useEffect(() => {
    void fetchLiveSwapTokenPrices().then((p) => {
      pricesRef.current = { ...pricesRef.current, ...p };
    });
  }, []);

  const currentNxcBalance = wallet?.nxcBalance ?? 0;
  const hasVipAccess = currentNxcBalance >= 50000 || isVipHolder;

  const numericAmount = Math.max(0, Number.parseFloat(amountInput) || 0);
  const solUsd = pricesRef.current.SOL || 185;
  const configuredTradeUsd = amountUnit === 'USD' ? numericAmount : numericAmount * solUsd;

  const activeChartChainMeta = getMultiChainMeta(selectedReport?.chainId || 'solana');
  const activeChartNativeUsd =
    pricesRef.current[activeChartChainMeta.nativeSymbol] ||
    defaultNativePrice(activeChartChainMeta.nativeSymbol);
  const previewNativeAmount =
    amountUnit === 'SOL' && activeChartChainMeta.isSolana
      ? numericAmount
      : activeChartNativeUsd > 0
      ? configuredTradeUsd / activeChartNativeUsd
      : 0;

  const activeChainIdForPreview =
    chainFilter === 'ALL'
      ? selectedReport?.chainId || 'solana'
      : chainFilter === 'BTC'
      ? 'ethereum'
      : chainFilter.toLowerCase();
  const botFeeSplitPreview = calculateFeeRoutingSplit({
    chainId: activeChainIdForPreview,
    amount: configuredTradeUsd,
    includeAiProfitShare: true,
  });

  const handleSearchWatchlist = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = watchlistQuery.trim();
    if (!q) return;
    setIsSearchingWatchlist(true);
    try {
      const results = await searchDexScreenerTokens(q);
      setWatchlistResults(results.slice(0, 6));
    } catch {
      setWatchlistResults([]);
    } finally {
      setIsSearchingWatchlist(false);
    }
  };

  const handleAddWatchlist = (rep: TokenSecurityReport) => {
    const badge =
      rep.symbol.toUpperCase() === 'WBTC'
        ? 'BTC / ETH'
        : getMultiChainMeta(rep.chainId).badge;

    setWatchlist((prev) => {
      if (
        prev.some(
          (item) =>
            item.address.toLowerCase() === rep.address.toLowerCase() &&
            item.chainId.toLowerCase() === rep.chainId.toLowerCase()
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          address: rep.address,
          chainId: rep.chainId,
          chainBadge: badge,
          symbol: rep.symbol,
          name: rep.name,
          safetyScore: rep.safetyScore,
        },
      ];
    });
    setWatchlistQuery('');
    setWatchlistResults([]);
  };

  const runBotCycle = async () => {
    if (cycleLockRef.current || pendingBotTrade || isExecutingApproval) return;
    cycleLockRef.current = true;

    try {
      // 1. Monitor open position for TP / SL
      if (openPosition) {
        const latest = await analyzeTokenAddress(
          openPosition.address,
          getMultiChainMeta(openPosition.chainId).key === 'solana' ? 'solana' : 'auto'
        );
        const currentPrice = latest.priceUsd > 0 ? latest.priceUsd : openPosition.currentPriceUsd;
        const pnlPct =
          openPosition.entryPriceUsd > 0
            ? ((currentPrice - openPosition.entryPriceUsd) / openPosition.entryPriceUsd) * 100
            : 0;

        setOpenPosition((prev) => (prev ? { ...prev, currentPriceUsd: currentPrice } : null));

        if (pnlPct >= takeProfitPct || pnlPct <= -stopLossPct) {
          const triggerLabel =
            pnlPct >= takeProfitPct ? `TP +${takeProfitPct}% Hit` : `SL -${stopLossPct}% Hit`;
          const meta = getMultiChainMeta(openPosition.chainId);

          let sellTokenBalance = 0;
          if (wallet && !wallet.isDemo) {
            if (meta.isSolana && !wallet.address.startsWith('0x')) {
              const spl = await fetchSolanaSplTokenBalance(wallet.address, openPosition.address);
              sellTokenBalance = spl.uiAmount;
            } else if (!meta.isSolana && wallet.address.startsWith('0x')) {
              const erc = await fetchEvmErc20DecimalsAndBalance(
                wallet.address,
                openPosition.address
              );
              sellTokenBalance = erc.uiAmount;
            }
          }

          const estimatedTokenQty =
            sellTokenBalance > 0
              ? sellTokenBalance
              : currentPrice > 0
              ? openPosition.tradeUsd / currentPrice
              : 1;

          const sellUsd = estimatedTokenQty * currentPrice;
          const sellFeeSplit = calculateFeeRoutingSplit({
            chainId: openPosition.chainId,
            amount: sellUsd,
            includeAiProfitShare: true,
          });
          const totalFeeUsd =
            sellFeeSplit.swapFeeAmount + sellFeeSplit.aiProfitShareAmount;
          const amtUi = Number(estimatedTokenQty.toFixed(6));
          const noticeText = `🤖 AI Bot Triggered (${triggerLabel}): SELLING $${sellUsd.toFixed(
            2
          )} of ${openPosition.name} ($${openPosition.symbol}) on ${openPosition.chainBadge} | PnL: ${
            pnlPct >= 0 ? '+' : ''
          }${pnlPct.toFixed(2)}%`;

          setStatusMessage(noticeText);
          setPendingBotTrade({
            side: 'sell',
            noticeText,
            tokenAddress: openPosition.address,
            chainId: openPosition.chainId,
            chainBadge: openPosition.chainBadge,
            symbol: openPosition.symbol,
            name: openPosition.name,
            safetyScore: openPosition.safetyScore,
            tradeUsd: sellUsd,
            amountUi: amtUi,
            netAmountUi: Number((amtUi * 0.992).toFixed(6)),
            inputSymbol: openPosition.symbol,
            protocolFeeUsd: sellFeeSplit.swapFeeAmount,
            aiProfitShareUsd: sellFeeSplit.aiProfitShareAmount,
            feeUsd: totalFeeUsd,
            feeSplit: sellFeeSplit,
            pnlPct,
          });
          return;
        }

        setStatusMessage(
          `Monitoring ${openPosition.name} ($${openPosition.symbol} · ${
            openPosition.chainBadge
          }) at ${formatTokenPrice(currentPrice)} | PnL: ${
            pnlPct >= 0 ? '+' : ''
          }${pnlPct.toFixed(2)}% (TP +${takeProfitPct}% / SL -${stopLossPct}%)`
        );
        return;
      }

      // 2. Discover candidate matching Chain Filter + Target Mode + Min Safety Score
      let candidate: TokenSecurityReport | null = null;

      if (targetMode === 'selected') {
        if (!selectedReport) {
          setStatusMessage('Select or search a token in Step 1 first.');
          setIsBotRunning(false);
          return;
        }
        const badge =
          selectedReport.symbol.toUpperCase() === 'WBTC'
            ? 'BTC'
            : getMultiChainMeta(selectedReport.chainId).badge;
        if (chainFilter !== 'ALL' && badge !== chainFilter) {
          setStatusMessage(
            `Selected token $${selectedReport.symbol} (${badge}) does not match Chain Filter (${chainFilter}).`
          );
          return;
        }
        const fresh = await analyzeTokenAddress(
          selectedReport.address,
          getMultiChainMeta(selectedReport.chainId).key === 'solana' ? 'solana' : 'auto'
        );
        if (fresh.safetyScore < minSafetyScore) {
          setStatusMessage(
            `Skipped $${fresh.symbol}: Score ${fresh.safetyScore}/100 is below Min Safety Score ${minSafetyScore}.`
          );
          return;
        }
        candidate = fresh;
      } else if (targetMode === 'watchlist') {
        const filteredWatchlist = watchlist.filter((w) => {
          if (chainFilter === 'ALL') return true;
          if (chainFilter === 'BTC') return w.symbol.toUpperCase() === 'WBTC';
          return getMultiChainMeta(w.chainId).badge === chainFilter;
        });
        if (filteredWatchlist.length === 0) {
          setStatusMessage('No watchlist tokens match your selected Chain Filter.');
          return;
        }
        setStatusMessage(`Scanning ${filteredWatchlist.length} watchlist token(s)...`);
        const reports = await Promise.all(
          filteredWatchlist.map((w) =>
            analyzeTokenAddress(
              w.address,
              getMultiChainMeta(w.chainId).key === 'solana' ? 'solana' : 'auto'
            ).catch(() => null)
          )
        );
        const passing = reports
          .filter((r): r is TokenSecurityReport => Boolean(r) && r!.safetyScore >= minSafetyScore)
          .sort((a, b) => b.safetyScore - a.safetyScore);
        candidate = passing[0] ?? null;
      } else {
        setStatusMessage(
          `Scanning live ${chainFilter === 'ALL' ? 'Multi-Chain' : chainFilter} tokens (Min Score ${minSafetyScore}/100)...`
        );
        const discovered = await discoverMultiChainTokens(chainFilter, minSafetyScore);
        candidate = discovered[0] ?? null;
      }

      if (!candidate) {
        setStatusMessage(
          `No live token met Min Safety Score ${minSafetyScore}/100 on ${chainFilter}. Re-scanning in 15s...`
        );
        return;
      }

      const meta = getMultiChainMeta(candidate.chainId);
      const displayBadge =
        candidate.symbol.toUpperCase() === 'WBTC' ? 'BTC / ETH' : meta.badge;
      const nativeUsd =
        pricesRef.current[meta.nativeSymbol] || defaultNativePrice(meta.nativeSymbol);

      const finalTradeUsd = Math.max(0.01, configuredTradeUsd);
      const nativeAmt =
        amountUnit === 'SOL' && meta.isSolana
          ? numericAmount
          : nativeUsd > 0
          ? finalTradeUsd / nativeUsd
          : 0.1;

      const amtUi = Number(nativeAmt.toFixed(6));
      const buyFeeSplit = calculateFeeRoutingSplit({
        chainId: candidate.chainId,
        amount: finalTradeUsd,
        includeAiProfitShare: true,
      });
      const totalFeeUsd = buyFeeSplit.swapFeeAmount + buyFeeSplit.aiProfitShareAmount;

      const noticeText = `🤖 AI Bot Triggered: BUYING $${finalTradeUsd.toFixed(
        2
      )} of ${candidate.name} ($${candidate.symbol}) on ${displayBadge} | Score: ${
        candidate.safetyScore
      }/100`;

      setStatusMessage(noticeText);
      setPendingBotTrade({
        side: 'buy',
        noticeText,
        tokenAddress: candidate.address,
        chainId: candidate.chainId,
        chainBadge: displayBadge,
        symbol: candidate.symbol,
        name: candidate.name,
        safetyScore: candidate.safetyScore,
        tradeUsd: finalTradeUsd,
        amountUi: amtUi,
        netAmountUi: Number((amtUi * 0.992).toFixed(6)),
        inputSymbol: meta.nativeSymbol,
        protocolFeeUsd: buyFeeSplit.swapFeeAmount,
        aiProfitShareUsd: buyFeeSplit.aiProfitShareAmount,
        feeUsd: totalFeeUsd,
        feeSplit: buyFeeSplit,
      });
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'AI Auto-Bot paused.');
      setIsBotRunning(false);
    } finally {
      cycleLockRef.current = false;
    }
  };

  useEffect(() => {
    if (!isBotRunning || pendingBotTrade) return;
    void runBotCycle();
    const timer = setInterval(() => void runBotCycle(), 15000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isBotRunning,
    pendingBotTrade,
    chainFilter,
    targetMode,
    minSafetyScore,
    takeProfitPct,
    stopLossPct,
    amountInput,
    amountUnit,
    selectedReport?.address,
  ]);

  const handleToggleBotClick = () => {
    if (isBotRunning) {
      setIsBotRunning(false);
      setPendingBotTrade(null);
      setStatusMessage('AI Auto-Bot stopped by user.');
      return;
    }

    if (numericAmount <= 0) {
      setStatusMessage('Enter a valid trade amount greater than 0 before starting.');
      return;
    }

    const botTargetToken =
      targetMode === 'selected'
        ? selectedReport?.symbol || selectedReport?.address || 'BONK'
        : targetMode === 'watchlist'
        ? watchlist.map((w) => w.symbol).join(',') || 'watchlist'
        : `ai_scan:${chainFilter}`;

    logUserActivity('Auto-Trade Clicked', {
      token: botTargetToken,
      chainFilter,
      targetMode,
      amount: `${numericAmount} ${amountUnit}`,
      minSafetyScore,
      takeProfitPct,
      stopLossPct,
    });

    // Strict 50,000 $NXC VIP Gate Check
    if (!hasVipAccess) {
      setIsVipModalOpen(true);
      return;
    }

    setIsBotRunning(true);
  };

  const handleApproveBotTrade = async () => {
    if (!pendingBotTrade || isExecutingApproval) return;
    setIsExecutingApproval(true);

    try {
      const meta = getMultiChainMeta(pendingBotTrade.chainId);
      const res = await executeMultiChainSwap({
        chainId: pendingBotTrade.chainId,
        tokenAddress: pendingBotTrade.tokenAddress,
        tokenSymbol: pendingBotTrade.symbol,
        side: pendingBotTrade.side,
        amountUi: pendingBotTrade.amountUi,
        feeBps: 80,
      });

      if (!wallet && onWalletConnected) {
        onWalletConnected(res.walletAddress, meta.isSolana ? 'phantom' : 'metamask');
      }

      if (onFeeApproved) onFeeApproved();
      if (onSwapSuccess) {
        onSwapSuccess(0, pendingBotTrade.feeUsd * 0.8 * 0.99);
      }

      setLastTx({ hash: res.txHash, explorerUrl: res.explorerUrl });

      if (pendingBotTrade.side === 'buy') {
        const latest = await analyzeTokenAddress(
          pendingBotTrade.tokenAddress,
          meta.isSolana ? 'solana' : 'auto'
        ).catch(() => null);
        const entryPrice = latest?.priceUsd || selectedReport?.priceUsd || 0.0001;
        setOpenPosition({
          address: pendingBotTrade.tokenAddress,
          chainId: pendingBotTrade.chainId,
          chainBadge: pendingBotTrade.chainBadge,
          symbol: pendingBotTrade.symbol,
          name: pendingBotTrade.name,
          safetyScore: pendingBotTrade.safetyScore,
          entryPriceUsd: entryPrice,
          currentPriceUsd: entryPrice,
          tradeUsd: pendingBotTrade.tradeUsd,
          nativeAmount: pendingBotTrade.amountUi,
          entryTxHash: res.txHash,
          explorerUrl: res.explorerUrl,
        });
        setStatusMessage(
          `Confirmed BUY of $${pendingBotTrade.tradeUsd.toFixed(2)} ${pendingBotTrade.symbol} on ${
            pendingBotTrade.chainBadge
          }. Monitoring TP +${takeProfitPct}% / SL -${stopLossPct}%.`
        );
      } else {
        setOpenPosition(null);
        setStatusMessage(
          `Confirmed SELL of ${pendingBotTrade.name} ($${pendingBotTrade.symbol}) on ${
            pendingBotTrade.chainBadge
          }.`
        );
      }

      setPendingBotTrade(null);
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : 'Trade declined or cancelled in wallet.'
      );
      setPendingBotTrade(null);
      setIsBotRunning(false);
    } finally {
      setIsExecutingApproval(false);
    }
  };

  const handleDeclineBotTrade = () => {
    if (!pendingBotTrade) return;
    setStatusMessage(
      `Declined ${pendingBotTrade.side.toUpperCase()} for $${pendingBotTrade.symbol}. Bot paused.`
    );
    setPendingBotTrade(null);
    setIsBotRunning(false);
  };

  return (
    <section
      id="step-3-autobot"
      aria-label="Dedicated AI Auto-Bot VIP View"
      className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-4 sm:p-6 space-y-5"
    >
      {/* Dedicated View Top Bar: Back to Scanner */}
      {onBackToScanner && (
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
          <button
            type="button"
            onClick={onBackToScanner}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-[#06090F] px-4 py-2 font-mono text-xs font-bold text-slate-100 hover:border-cyan-400 hover:text-cyan-200 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Scanner</span>
          </button>
          <span className="font-mono text-[11px] font-semibold text-emerald-300">
            VIP AI Auto-Bot
          </span>
        </div>
      )}

      {/* Header + VIP Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            VIP AI Auto-Bot Only (50,000 $NXC Required · Scans &amp; Charts Are Free)
          </span>
          <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <Bot className="h-5 w-5 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Autonomous Multi-Chain AI Auto-Bot</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-slate-800 bg-[#06090F] px-3 py-1.5 font-mono text-xs">
            <span className="text-slate-400 mr-1.5">Your Balance:</span>
            <strong className={hasVipAccess ? 'text-emerald-300' : 'text-amber-300'}>
              {currentNxcBalance.toLocaleString()} / 50,000 $NXC
            </strong>
          </div>
          {hasVipAccess ? (
            <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-bold text-emerald-300">
              <Crown className="h-3.5 w-3.5" aria-hidden="true" />
              VIP UNLOCKED
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onBuyNxcClick}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-3.5 py-1.5 font-mono text-xs font-extrabold text-slate-950 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                Buy 50,000 $NXC
              </button>
              <a
                href={NXC_DEXSCREENER_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logUserActivity('DexScreener Link Clicked', {
                    source: 'vip_header',
                    token: 'NXC',
                    address: NXC_TOKEN_ADDRESS,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
              >
                <span>DexScreener</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
              <a
                href={NXC_JUPITER_SWAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logUserActivity('Swap on Jupiter Clicked', {
                    source: 'vip_header',
                    token: 'NXC',
                    address: NXC_TOKEN_ADDRESS,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 whitespace-nowrap"
              >
                <span>Jupiter</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>
      </div>

      {/* 1. Chain Filter */}
      <div className="space-y-2">
        <div className="font-mono text-xs font-bold text-cyan-300">
          1. Chain Filter
        </div>
        <div className="flex flex-wrap gap-2">
          {CHAIN_FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setChainFilter(opt.key)}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-bold transition-colors cursor-pointer ${
                chainFilter === opt.key
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. Target Token Mode */}
      <div className="space-y-2">
        <div className="font-mono text-xs font-bold text-cyan-300">
          2. Target Token Mode
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setTargetMode('selected')}
            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
              targetMode === 'selected'
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
            }`}
          >
            🎯 Selected Chart Token (
            {selectedReport ? `$${selectedReport.symbol}` : '$NXC'})
          </button>
          <button
            type="button"
            onClick={() => setTargetMode('watchlist')}
            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
              targetMode === 'watchlist'
                ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
            }`}
          >
            ✅ Custom Watchlist ({watchlist.length})
          </button>
          <button
            type="button"
            onClick={() => setTargetMode('ai_scan')}
            className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
              targetMode === 'ai_scan'
                ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
            }`}
          >
            🌐 Live Multi-Chain AI Scan
          </button>
        </div>

        {/* Inline Watchlist Search & Editor */}
        {targetMode === 'watchlist' && (
          <div className="rounded-xl border border-slate-800 bg-[#06090F] p-3.5 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {watchlist.map((item) => (
                <span
                  key={`${item.chainId}-${item.address}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-bold text-cyan-200"
                >
                  ${item.symbol} ({item.chainBadge}) · {item.safetyScore}/100
                  <button
                    type="button"
                    onClick={() =>
                      setWatchlist((prev) =>
                        prev.filter(
                          (w) =>
                            !(
                              w.address.toLowerCase() === item.address.toLowerCase() &&
                              w.chainId.toLowerCase() === item.chainId.toLowerCase()
                            )
                        )
                      )
                    }
                    className="text-slate-400 hover:text-rose-300 cursor-pointer"
                    aria-label={`Remove ${item.symbol}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>

            <form onSubmit={handleSearchWatchlist} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={watchlistQuery}
                  onChange={(e) => setWatchlistQuery(e.target.value)}
                  placeholder="Add any chain token (e.g. PEPE, WBTC, BRETT, WIF)..."
                  className="w-full rounded-lg border border-slate-700 bg-[#0B121F] py-2 pl-9 pr-3 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isSearchingWatchlist}
                className="rounded-lg bg-cyan-500/20 px-3.5 py-2 font-mono text-xs font-bold text-cyan-300 hover:bg-cyan-500/30 cursor-pointer"
              >
                {isSearchingWatchlist ? '...' : 'Find'}
              </button>
            </form>

            {watchlistResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {watchlistResults.map((res) => (
                  <button
                    key={`${res.chainId}-${res.address}`}
                    type="button"
                    onClick={() => handleAddWatchlist(res)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#0B121F] px-2.5 py-1 font-mono text-xs text-slate-200 hover:border-emerald-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-emerald-400" />
                    ${res.symbol} ({getMultiChainMeta(res.chainId).badge}) · {res.safetyScore}/100
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Custom Trade Amount (USD / SOL) + 4. Min Safety Score + 5. TP / SL */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Custom Trade Amount */}
        <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-cyan-300">
              3. Custom Trade Amount (No Min Limit)
            </span>
            <div className="inline-flex rounded-lg border border-slate-800 bg-[#0B121F] p-0.5 font-mono text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setAmountUnit('USD');
                  setAmountInput('200');
                }}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  amountUnit === 'USD'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                USD ($)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAmountUnit('SOL');
                  setAmountInput('0.5');
                }}
                className={`rounded-md px-2.5 py-1 cursor-pointer ${
                  amountUnit === 'SOL'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                SOL
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0B121F] px-3 py-2">
            <span className="font-mono text-sm font-bold text-cyan-300">
              {amountUnit === 'USD' ? '$' : 'SOL'}
            </span>
            <input
              type="number"
              min="0"
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={amountUnit === 'USD' ? '200' : '0.5'}
              className="w-full bg-transparent text-right font-mono text-xl font-bold tabular-nums text-white focus:outline-none"
              aria-label="Custom AI Auto-Bot Trade Amount"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {(amountUnit === 'USD' ? USD_AMOUNT_PRESETS : SOL_AMOUNT_PRESETS).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmountInput(String(preset))}
                className={`rounded-lg border py-1.5 font-mono text-xs font-bold cursor-pointer transition-colors ${
                  Number(amountInput) === preset
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                    : 'border-slate-800 bg-[#0B121F] text-slate-300 hover:text-white'
                }`}
              >
                {amountUnit === 'USD' ? `$${preset}` : `${preset} SOL`}
              </button>
            ))}
          </div>

          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
            Converted Est.:{' '}
            <strong className="text-slate-200">
              ${configuredTradeUsd.toFixed(2)} USD
            </strong>{' '}
            (≈ {previewNativeAmount.toFixed(4)} {activeChartChainMeta.nativeSymbol} on{' '}
            {activeChartChainMeta.badge})
          </div>
        </div>

        {/* Custom Min AI Safety Score + TP / SL */}
        <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-3.5">
          {/* Min Safety Score */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 font-mono text-xs">
              <span className="font-bold text-cyan-300">
                4. Minimum AI Safety Score (1–100)
              </span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={minSafetyScore}
                  onChange={(e) =>
                    setMinSafetyScore(
                      Math.min(100, Math.max(1, Number(e.target.value) || 1))
                    )
                  }
                  className="w-16 rounded-md border border-slate-700 bg-[#0B121F] px-2 py-1 text-right font-mono text-xs font-bold text-white focus:border-cyan-400 focus:outline-none"
                  aria-label="Minimum AI Safety Score"
                />
                <span className="text-slate-400">/100</span>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={100}
              value={minSafetyScore}
              onChange={(e) => setMinSafetyScore(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
              aria-label="Minimum AI Safety Score Slider"
            />
          </div>

          {/* Custom TP & SL */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1 border-t border-slate-800/80">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-emerald-300">Take Profit (TP %)</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={takeProfitPct}
                  onChange={(e) =>
                    setTakeProfitPct(Math.min(500, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-16 rounded-md border border-slate-700 bg-[#0B121F] px-2 py-1 text-right font-mono text-xs font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none"
                  aria-label="Take Profit Percentage"
                />
              </div>
              <input
                type="range"
                min={1}
                max={500}
                value={takeProfitPct}
                onChange={(e) => setTakeProfitPct(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
                aria-label="Take Profit Slider"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-bold text-rose-300">Stop Loss (SL %)</span>
                <input
                  type="number"
                  min={1}
                  max={95}
                  value={stopLossPct}
                  onChange={(e) =>
                    setStopLossPct(Math.min(95, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-16 rounded-md border border-slate-700 bg-[#0B121F] px-2 py-1 text-right font-mono text-xs font-bold text-rose-300 focus:border-rose-400 focus:outline-none"
                  aria-label="Stop Loss Percentage"
                />
              </div>
              <input
                type="range"
                min={1}
                max={95}
                value={stopLossPct}
                onChange={(e) => setStopLossPct(Number(e.target.value))}
                className="w-full accent-rose-400 cursor-pointer"
                aria-label="Stop Loss Slider"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Fee Breakdown Banner inside AI Auto-Bot */}
      <div className="space-y-1.5 rounded-xl border border-cyan-500/30 bg-[#06090F] px-4 py-3 font-mono text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-slate-300">
            AI Auto-Bot Fee:{' '}
            <strong className="text-cyan-300">0.5% Protocol Fee + 0.3% AI Profit Share</strong>{' '}
            <span className="text-slate-400">(0.8% applied per bot trade)</span>
          </span>
          <span className="text-emerald-300 font-bold tabular-nums">
            Est. Fee on ${configuredTradeUsd.toFixed(2)}: $
            {botFeeSplitPreview.swapFeeAmount.toFixed(3)} + $
            {botFeeSplitPreview.aiProfitShareAmount.toFixed(3)} = $
            {(
              botFeeSplitPreview.swapFeeAmount + botFeeSplitPreview.aiProfitShareAmount
            ).toFixed(3)}
          </span>
        </div>
        <div className="border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Team Wallet ({shortenAddress(botFeeSplitPreview.teamWalletAddress, 6, 4)}): 20% of Swap
            Fee + 1% of Buyback + 100% of 0.3% AI Profit Share
          </span>
          <span className="text-emerald-300">
            Burn ({shortenAddress(botFeeSplitPreview.burnAddress, 6, 4)}): 99% of 80% Buyback
          </span>
        </div>
      </div>

      {/* Start / Stop AI Auto-Bot CTA */}
      <button
        type="button"
        onClick={handleToggleBotClick}
        className={`w-full rounded-xl py-4 text-sm sm:text-base font-extrabold transition-all cursor-pointer ${
          isBotRunning
            ? 'border border-rose-500/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
            : 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] hover:brightness-110'
        }`}
      >
        {isBotRunning ? 'Stop AI Auto-Bot' : 'Start AI Auto-Bot'}
      </button>

      {/* Active Trade Notice / Live Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06090F] px-4 py-3 text-xs font-mono text-slate-200">
        <span>{statusMessage}</span>
        {lastTx && (
          <a
            href={lastTx.explorerUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-cyan-300 underline"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            TX: {shortenAddress(lastTx.hash, 6, 6)}
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </a>
        )}
      </div>

      {/* VIP Required Modal (< 50,000 $NXC Gate) */}
      {isVipModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vip-required-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#0D1522] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" aria-hidden="true" />
                <h3 id="vip-required-title" className="font-display text-lg font-bold text-white">
                  VIP Access Required
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVipModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label="Close VIP popup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 text-sm text-amber-100 leading-relaxed space-y-2">
              <p>
                VIP Required: You need at least <strong>50,000 $NXC</strong> in your Solana wallet to
                unlock the VIP AI Auto-Bot.
              </p>
              <p className="font-mono text-[11px] text-emerald-300">
                {NXC_LIVE_STATUS_TEXT}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#06090F] px-4 py-3 font-mono text-xs">
              <span className="text-slate-400">On-Chain $NXC Balance</span>
              <span className="font-bold text-amber-300">
                {currentNxcBalance.toLocaleString()} / 50,000 $NXC
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIsVipModalOpen(false)}
                className="rounded-xl border border-slate-700 bg-[#06090F] py-3 text-sm font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsVipModalOpen(false);
                  onBuyNxcClick();
                }}
                className="rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 py-3 text-sm font-extrabold text-slate-950 hover:brightness-110 cursor-pointer"
              >
                Buy 50,000 $NXC
              </button>
            </div>

            <div className="flex items-center justify-center gap-3 pt-0.5 font-mono text-[11px] text-slate-400">
              <a
                href={NXC_DEXSCREENER_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logUserActivity('DexScreener Link Clicked', {
                    source: 'vip_modal',
                    token: 'NXC',
                    address: NXC_TOKEN_ADDRESS,
                  })
                }
                className="inline-flex items-center gap-1 hover:text-cyan-300"
              >
                <span>DexScreener</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
              <span aria-hidden="true">·</span>
              <a
                href={NXC_JUPITER_SWAP_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logUserActivity('Swap on Jupiter Clicked', {
                    source: 'vip_modal',
                    token: 'NXC',
                    address: NXC_TOKEN_ADDRESS,
                  })
                }
                className="inline-flex items-center gap-1 hover:text-emerald-300"
              >
                <span>Swap on Jupiter</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* AI Bot Trade Approval Modal (Separate BUY and SELL Approval Popups with Explicit Trade Notice) */}
      {pendingBotTrade && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bot-trade-approval-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-[#0D1522] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`h-5 w-5 ${
                    pendingBotTrade.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                  aria-hidden="true"
                />
                <h3 id="bot-trade-approval-title" className="font-display text-lg font-bold text-white">
                  {pendingBotTrade.side === 'buy'
                    ? '🤖 AI Bot BUY Approval'
                    : '🤖 AI Bot SELL Approval'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isExecutingApproval}
                onClick={handleDeclineBotTrade}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label="Decline AI Bot trade"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Clear Trade Notice */}
            <div
              className={`rounded-xl border p-3.5 text-xs sm:text-sm font-bold leading-relaxed ${
                pendingBotTrade.side === 'buy'
                  ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                  : 'border-rose-500/40 bg-rose-950/25 text-rose-200'
              }`}
            >
              {pendingBotTrade.noticeText}
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-2 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Token</span>
                <span className="font-bold text-white">
                  {pendingBotTrade.name} (${pendingBotTrade.symbol})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Chain</span>
                <span className="font-bold text-cyan-300">{pendingBotTrade.chainBadge}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">AI Safety Score</span>
                <span className="font-bold text-emerald-300">
                  {pendingBotTrade.safetyScore}/100
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Gross Order Size</span>
                <span className="font-bold text-white tabular-nums">
                  ${pendingBotTrade.tradeUsd.toFixed(2)} ({pendingBotTrade.amountUi}{' '}
                  {pendingBotTrade.inputSymbol})
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-400">0.5% Protocol Fee</span>
                <span className="font-bold text-cyan-300 tabular-nums">
                  -${pendingBotTrade.protocolFeeUsd.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>↳ 20% Team Wallet / 80% $NXC Buyback (1% Team · 99% Burn)</span>
                <span className="text-slate-200 tabular-nums">
                  ${pendingBotTrade.feeSplit.swapFeeTeamDirect.toFixed(4)} / $
                  {pendingBotTrade.feeSplit.swapFeeBuybackTreasury.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">0.3% AI Profit Share (100% Team Wallet)</span>
                <span className="font-bold text-emerald-300 tabular-nums">
                  -${pendingBotTrade.aiProfitShareUsd.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Team Wallet ({shortenAddress(pendingBotTrade.feeSplit.teamWalletAddress, 6, 4)})</span>
                <span className="text-cyan-300 tabular-nums font-bold">
                  +${pendingBotTrade.feeSplit.totalTeamWalletAmount.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>99% Permanent Burn ({shortenAddress(pendingBotTrade.feeSplit.burnAddress, 6, 4)})</span>
                <span className="text-emerald-300 tabular-nums font-bold">
                  ${pendingBotTrade.feeSplit.buybackBurnNinetyNinePct.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-400">Net Trade After 0.8% Fee</span>
                <span className="font-bold text-white tabular-nums">
                  {pendingBotTrade.netAmountUi} {pendingBotTrade.inputSymbol}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isExecutingApproval}
                onClick={handleDeclineBotTrade}
                className="rounded-xl border border-slate-700 bg-[#06090F] py-3 text-sm font-bold text-slate-300 hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                Decline
              </button>
              <button
                type="button"
                disabled={isExecutingApproval}
                onClick={() => void handleApproveBotTrade()}
                className={`rounded-xl py-3 text-sm font-extrabold cursor-pointer disabled:opacity-50 ${
                  pendingBotTrade.side === 'buy'
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'bg-rose-500 text-white hover:bg-rose-400'
                }`}
              >
                {isExecutingApproval ? 'Opening Wallet...' : 'Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
