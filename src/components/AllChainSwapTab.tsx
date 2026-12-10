import { ArrowLeft, CheckCircle2, ExternalLink, Loader2, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  NXC_DEXSCREENER_URL,
  NXC_JUPITER_SWAP_URL,
  NXC_LIVE_STATUS_TEXT,
  NXC_TOKEN_ADDRESS,
  SOLANA_TRADE_TOKENS,
  SwapTargetConfig,
} from '../data/nexacoreData';
import { ConnectedWallet, TokenSecurityReport } from '../types/nexacore';
import { logUserActivity } from '../utils/activityLogger';
import { formatTokenPrice, shortenAddress } from '../utils/securityEngine';
import {
  calculateFeeRoutingSplit,
  executeMultiChainSwap,
  FeeRoutingSplit,
  fetchEvmErc20DecimalsAndBalance,
  fetchEvmNativeBalance,
  fetchLiveSolBalance,
  fetchLiveSwapQuote,
  fetchLiveSwapTokenPrices,
  fetchSolanaSplTokenBalance,
  getMultiChainMeta,
  LiveSwapQuotePreview,
} from '../utils/web3Wallet';

type ChartTimeframe = '5m' | '15m' | '1h' | '4h' | '1D';

const CHART_TIMEFRAMES: Array<{ label: ChartTimeframe; interval: string }> = [
  { label: '5m', interval: '5' },
  { label: '15m', interval: '15' },
  { label: '1h', interval: '60' },
  { label: '4h', interval: '240' },
  { label: '1D', interval: '1D' },
];

interface AllChainSwapTabProps {
  wallet: ConnectedWallet | null;
  selectedReport: TokenSecurityReport | null;
  prefillToken?: SwapTargetConfig | null;
  requestedSide?: { side: 'buy' | 'sell'; nonce: number; focusSwap?: boolean } | null;
  onSwapSuccess: (nxcReceived: number, burnedUsd: number) => void;
  onFeeApproved: () => void;
  onWalletConnected?: (address: string, providerType?: 'phantom' | 'metamask') => void;
  onChartLoadingChange?: (loading: boolean) => void;
  onBackToScanner?: () => void;
}

interface PendingManualApproval {
  side: 'buy' | 'sell';
  chainId: string;
  chainBadge: string;
  chainLabel: string;
  tokenAddress: string;
  tokenSymbol: string;
  tokenName: string;
  amountUi: number;
  netAmountUi: number;
  feeAmountUi: number;
  inputSymbol: string;
  estimatedUsd: number;
  feeUsd: number;
  feeSplitUsd: FeeRoutingSplit;
  estimatedReceiveLabel?: string;
}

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

export default function AllChainSwapTab({
  wallet,
  selectedReport,
  prefillToken,
  requestedSide,
  onSwapSuccess,
  onFeeApproved,
  onWalletConnected,
  onChartLoadingChange,
  onBackToScanner,
}: AllChainSwapTabProps) {
  const [side, setSide] = useState<'buy' | 'sell'>(requestedSide?.side ?? 'buy');
  const [amountInput, setAmountInput] = useState<string>('0.1');
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('15m');
  const [isChartLoading, setIsChartLoading] = useState<boolean>(true);
  const [nativePrices, setNativePrices] = useState<Record<string, number>>({});
  const [nativeBalance, setNativeBalance] = useState<number | null>(null);
  const [tokenBalance, setTokenBalance] = useState<number>(0);

  const [pendingApproval, setPendingApproval] = useState<PendingManualApproval | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [quotePreview, setQuotePreview] = useState<LiveSwapQuotePreview | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [confirmedTx, setConfirmedTx] = useState<{
    txHash: string;
    explorerUrl: string;
    routeLabel: string;
    chainLabel: string;
  } | null>(null);

  const swapBoxRef = useRef<HTMLDivElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  const activeChainId = selectedReport?.chainId || 'solana';
  const chainMeta = getMultiChainMeta(activeChainId);
  const tokenAddress = selectedReport?.address || SOLANA_TRADE_TOKENS[0].mint;
  const pairOrAddress = selectedReport?.pairAddress || tokenAddress;
  const tokenSymbol = selectedReport?.symbol || SOLANA_TRADE_TOKENS[0].symbol;
  const tokenName = selectedReport?.name || SOLANA_TRADE_TOKENS[0].name;
  const displayChainBadge =
    tokenSymbol.toUpperCase() === 'WBTC' ? 'BTC / ETH' : chainMeta.badge;
  const tokenPriceUsd = selectedReport?.priceUsd ?? 0;

  useEffect(() => {
    setSwapError(null);
    setConfirmedTx(null);
    const nextSide = requestedSide?.side ?? 'buy';
    setSide(nextSide);
    setAmountInput(
      nextSide === 'buy'
        ? chainMeta.isSolana
          ? '0.1'
          : '0.05'
        : tokenBalance > 0
        ? String(tokenBalance)
        : ''
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenAddress, chainMeta.key, chainMeta.isSolana]);

  useEffect(() => {
    if (!requestedSide) return;
    setSide(requestedSide.side);
    setSwapError(null);
    setConfirmedTx(null);
    if (requestedSide.side === 'buy') {
      setAmountInput(chainMeta.isSolana ? '0.1' : '0.05');
    } else {
      setAmountInput(tokenBalance > 0 ? String(tokenBalance) : '');
    }
    if (requestedSide.focusSwap) {
      const timer = setTimeout(() => {
        swapBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        amountInputRef.current?.focus({ preventScroll: true });
      }, 90);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedSide?.nonce]);

  useEffect(() => {
    setIsChartLoading(true);
    const fallbackTimer = setTimeout(() => {
      setIsChartLoading(false);
    }, 2200);
    return () => clearTimeout(fallbackTimer);
  }, [chainMeta.dexSlug, pairOrAddress, timeframe]);

  useEffect(() => {
    onChartLoadingChange?.(isChartLoading);
  }, [isChartLoading, onChartLoadingChange]);

  useEffect(() => {
    if (!prefillToken) return;
    setSide('buy');
    setAmountInput('0.1');
    setSwapError(null);
  }, [prefillToken]);

  useEffect(() => {
    void fetchLiveSwapTokenPrices().then((prices) => setNativePrices(prices));
  }, [tokenAddress]);

  const refreshChainBalances = async () => {
    if (!wallet || wallet.isDemo) {
      setNativeBalance(null);
      setTokenBalance(0);
      return;
    }

    if (chainMeta.isSolana && !wallet.address.startsWith('0x')) {
      try {
        const [solBal, splBal] = await Promise.all([
          fetchLiveSolBalance(wallet.address),
          fetchSolanaSplTokenBalance(wallet.address, tokenAddress),
        ]);
        setNativeBalance(solBal);
        setTokenBalance(splBal.uiAmount);
      } catch {
        setNativeBalance(null);
        setTokenBalance(0);
      }
    } else if (!chainMeta.isSolana && wallet.address.startsWith('0x')) {
      try {
        const [evmBal, erc20] = await Promise.all([
          fetchEvmNativeBalance(wallet.address),
          fetchEvmErc20DecimalsAndBalance(wallet.address, tokenAddress),
        ]);
        setNativeBalance(evmBal);
        setTokenBalance(erc20.uiAmount);
      } catch {
        setNativeBalance(null);
        setTokenBalance(0);
      }
    } else {
      setNativeBalance(null);
      setTokenBalance(0);
    }
  };

  useEffect(() => {
    void refreshChainBalances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, tokenAddress, chainMeta.key]);

  const numericAmount = Math.max(0, Number.parseFloat(amountInput) || 0);
  const feeAmountUi = numericAmount * 0.005;
  const netSwapAmountUi = Math.max(0, numericAmount - feeAmountUi);
  const nativeUsdPrice =
    nativePrices[chainMeta.nativeSymbol] || defaultNativePrice(chainMeta.nativeSymbol);
  const grossTradeUsd =
    side === 'buy' ? numericAmount * nativeUsdPrice : numericAmount * tokenPriceUsd;
  const protocolFeeUsd = grossTradeUsd * 0.005;
  const manualFeeSplitUsd = calculateFeeRoutingSplit({
    chainId: activeChainId,
    amount: grossTradeUsd,
    includeAiProfitShare: false,
  });
  const estimatedBurnUsd = manualFeeSplitUsd.buybackBurnNinetyNinePct;

  useEffect(() => {
    if (numericAmount <= 0) {
      setQuotePreview(null);
      setIsQuoteLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsQuoteLoading(true);

    const timer = setTimeout(() => {
      void fetchLiveSwapQuote({
        chainId: activeChainId,
        tokenAddress,
        tokenSymbol,
        side,
        amountUi: numericAmount,
        nativeSymbol: chainMeta.nativeSymbol,
        nativeUsdPrice,
        tokenPriceUsd,
        signal: controller.signal,
      })
        .then((res) => {
          if (!controller.signal.aborted) {
            setQuotePreview(res);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsQuoteLoading(false);
          }
        });
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    numericAmount,
    activeChainId,
    tokenAddress,
    tokenSymbol,
    side,
    chainMeta.nativeSymbol,
    nativeUsdPrice,
    tokenPriceUsd,
  ]);

  const formatQuoteTokenAmount = (val: number): string => {
    if (!Number.isFinite(val) || val <= 0) return '0';
    if (val >= 1000) {
      return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
    }
    if (val >= 1) {
      return val.toLocaleString('en-US', { maximumFractionDigits: 4 });
    }
    return val.toFixed(6);
  };

  const buyPresets = chainMeta.isSolana ? [0.1, 0.5, 1.0] : [0.02, 0.05, 0.25];

  const handleSellPercentage = (pct: number) => {
    setSwapError(null);
    setConfirmedTx(null);
    if (tokenBalance <= 0) {
      setSwapError(
        `No ${tokenSymbol} balance detected in your connected ${chainMeta.label} wallet.`
      );
      return;
    }
    const amt = tokenBalance * pct;
    setAmountInput(amt >= 1 ? amt.toFixed(2) : amt.toFixed(6));
  };

  const handleOpenApprovalModal = () => {
    if (numericAmount <= 0 || isExecuting) return;
    logUserActivity('Swap Clicked', {
      side: side.toUpperCase(),
      token: tokenSymbol || tokenAddress,
      chain: displayChainBadge,
      amount: numericAmount,
      inputSymbol: side === 'buy' ? chainMeta.nativeSymbol : tokenSymbol,
      estimatedUsd: Number(grossTradeUsd.toFixed(2)),
    });
    setSwapError(null);
    setConfirmedTx(null);
    setPendingApproval({
      side,
      chainId: activeChainId,
      chainBadge: displayChainBadge,
      chainLabel: chainMeta.label,
      tokenAddress,
      tokenSymbol,
      tokenName,
      amountUi: numericAmount,
      netAmountUi: netSwapAmountUi,
      feeAmountUi,
      inputSymbol: side === 'buy' ? chainMeta.nativeSymbol : tokenSymbol,
      estimatedUsd: grossTradeUsd,
      feeUsd: protocolFeeUsd,
      feeSplitUsd: manualFeeSplitUsd,
      estimatedReceiveLabel: quotePreview
        ? `${formatQuoteTokenAmount(quotePreview.estimatedNetOutputUi)} ${quotePreview.outputSymbol}`
        : undefined,
    });
  };

  const handleConfirmApproval = async () => {
    if (!pendingApproval || isExecuting) return;
    setIsExecuting(true);
    setSwapError(null);

    try {
      const res = await executeMultiChainSwap({
        chainId: pendingApproval.chainId,
        tokenAddress: pendingApproval.tokenAddress,
        tokenSymbol: pendingApproval.tokenSymbol,
        side: pendingApproval.side,
        amountUi: pendingApproval.amountUi,
        feeBps: 50,
      });

      if (!wallet && onWalletConnected) {
        onWalletConnected(res.walletAddress, chainMeta.isSolana ? 'phantom' : 'metamask');
      }

      setConfirmedTx({
        txHash: res.txHash,
        explorerUrl: res.explorerUrl,
        routeLabel: res.routeLabel,
        chainLabel: pendingApproval.chainLabel,
      });
      setPendingApproval(null);
      onFeeApproved();
      onSwapSuccess(0, estimatedBurnUsd);
      void refreshChainBalances();
    } catch (err) {
      setSwapError(
        err instanceof Error ? err.message : 'Transaction declined or rejected in wallet.'
      );
      setPendingApproval(null);
    } finally {
      setIsExecuting(false);
    }
  };

  const activeTimeframeInterval =
    CHART_TIMEFRAMES.find((tf) => tf.label === timeframe)?.interval ?? '15';
  const chartSrc = `https://dexscreener.com/${chainMeta.dexSlug}/${encodeURIComponent(
    pairOrAddress
  )}?embed=1&theme=dark&trades=0&info=0&interval=${activeTimeframeInterval}`;
  const fullChartUrl = `https://dexscreener.com/${chainMeta.dexSlug}/${encodeURIComponent(
    pairOrAddress
  )}`;

  return (
    <section
      id="step-2-trade"
      aria-label="Dedicated Trade and Live Chart View"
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
          <span className="font-mono text-[11px] font-semibold text-cyan-300">
            Trade &amp; Chart
          </span>
        </div>
      )}

      {/* Header + Timeframe Controls + Open Full Chart */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-cyan-400">
              Live Multi-Chain Chart &amp; Instant Trade
            </span>
            {selectedReport && (
              <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                AI Safety: {Math.round(selectedReport.safetyScore)}%
              </span>
            )}
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-white">
            {tokenName} (${tokenSymbol}) ·{' '}
            <span className="font-mono text-sm text-cyan-300">{displayChainBadge}</span>
          </h2>
          {tokenAddress === NXC_TOKEN_ADDRESS && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                {NXC_LIVE_STATUS_TEXT}
              </span>
              <a
                href={NXC_DEXSCREENER_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  logUserActivity('DexScreener Link Clicked', {
                    source: 'trade_header',
                    token: 'NXC',
                    address: NXC_TOKEN_ADDRESS,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F] px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 whitespace-nowrap"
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
                    source: 'trade_header',
                    token: 'NXC',
                    address: NXC_TOKEN_ADDRESS,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F] px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 whitespace-nowrap"
              >
                <span>Jupiter</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {/* Interactive Chart Timeframe Selector */}
          <div
            className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#06090F] p-1"
            role="group"
            aria-label="Chart timeframe selector"
          >
            {CHART_TIMEFRAMES.map((tf) => {
              const isSelectedTf = timeframe === tf.label;
              const isLoadingThisTf = isSelectedTf && isChartLoading;
              return (
                <button
                  key={tf.label}
                  type="button"
                  onClick={() => {
                    setIsChartLoading(true);
                    setTimeframe(tf.label);
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-[11px] font-bold transition-all cursor-pointer active:scale-95 ${
                    isSelectedTf
                      ? 'bg-cyan-500/25 text-cyan-200 ring-1 ring-cyan-400/60'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  {isLoadingThisTf && (
                    <Loader2 className="h-3 w-3 animate-spin text-cyan-300 shrink-0" aria-hidden="true" />
                  )}
                  <span>{tf.label}</span>
                </button>
              );
            })}
          </div>

          <a
            href={fullChartUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap"
          >
            Open Full Chart
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Dynamic Multi-Chain DexScreener Live Candlestick Chart (Fixed Height, Zero Layout Shift) */}
      <div className="relative h-[300px] sm:h-[380px] overflow-hidden rounded-xl border border-slate-800 bg-[#05080F]">
        {isChartLoading && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#05080F]/80 backdrop-blur-[2px]">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-300" aria-hidden="true" />
            <span className="font-mono text-xs font-bold text-cyan-200">
              Loading {tokenSymbol} ({timeframe}) chart...
            </span>
          </div>
        )}
        <iframe
          key={`${chainMeta.dexSlug}-${pairOrAddress}-${activeTimeframeInterval}`}
          src={chartSrc}
          title={`${tokenSymbol} on ${chainMeta.label} DexScreener Live Chart`}
          className="h-full w-full border-0"
          onLoad={() => setIsChartLoading(false)}
        />
      </div>

      {/* Multi-Chain Manual Buy / Sell Panel */}
      <div
        id="step-2-manual-trade"
        ref={swapBoxRef}
        className="scroll-mt-20 rounded-xl border border-slate-800 bg-[#06090F] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-300">
            <span>
              Router:{' '}
              <strong className="text-cyan-300">
                {chainMeta.isSolana
                  ? 'Solana Mainnet (Jupiter v1 + Phantom)'
                  : `${chainMeta.label} (${displayChainBadge} · EVM Web3 / Phantom Multi-Chain)`}
              </strong>
            </span>
            {tokenAddress === NXC_TOKEN_ADDRESS && side === 'buy' && (
              <span className="rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                Buy $NXC with SOL
              </span>
            )}
          </div>
          <div className="font-mono text-xs text-slate-400 tabular-nums">
            {side === 'buy'
              ? `Balance: ${
                  nativeBalance !== null
                    ? `${nativeBalance.toFixed(4)} ${chainMeta.nativeSymbol}`
                    : 'Connect Wallet'
                }`
              : `Balance: ${tokenBalance.toLocaleString(undefined, {
                  maximumFractionDigits: 4,
                })} ${tokenSymbol}`}
          </div>
        </div>

        {/* Clean BUY / SELL Switcher */}
        <div className="grid grid-cols-2 gap-2.5" role="tablist" aria-label="Buy or Sell">
          <button
            type="button"
            role="tab"
            aria-selected={side === 'buy'}
            onClick={() => {
              setSide('buy');
              setAmountInput(chainMeta.isSolana ? '0.1' : '0.05');
              setSwapError(null);
              setConfirmedTx(null);
              logUserActivity('Buy Clicked', {
                token: tokenSymbol || tokenAddress,
                chain: displayChainBadge,
              });
            }}
            className={`rounded-xl py-3 text-sm font-extrabold transition-all cursor-pointer border ${
              side === 'buy'
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                : 'border-slate-800 bg-[#0B121F] text-slate-400 hover:text-white'
            }`}
          >
            🟢 BUY {tokenSymbol}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={side === 'sell'}
            onClick={() => {
              setSide('sell');
              setAmountInput(tokenBalance > 0 ? String(tokenBalance) : '');
              setSwapError(null);
              setConfirmedTx(null);
              logUserActivity('Sell Clicked', {
                token: tokenSymbol || tokenAddress,
                chain: displayChainBadge,
              });
            }}
            className={`rounded-xl py-3 text-sm font-extrabold transition-all cursor-pointer border ${
              side === 'sell'
                ? 'border-rose-400 bg-rose-500/20 text-rose-300'
                : 'border-slate-800 bg-[#0B121F] text-slate-400 hover:text-white'
            }`}
          >
            🔴 SELL {tokenSymbol}
          </button>
        </div>

        {/* Amount Input + Quick Presets */}
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-lg border border-slate-700 bg-[#06090F] px-3 py-1.5 font-mono text-xs sm:text-sm font-bold text-cyan-300 shrink-0">
              {side === 'buy' ? chainMeta.nativeSymbol : `$${tokenSymbol}`}
            </span>
            <input
              ref={amountInputRef}
              type="number"
              min="0"
              step="any"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setSwapError(null);
                setConfirmedTx(null);
              }}
              placeholder={side === 'buy' ? '0.1' : '0.00'}
              className="w-full bg-transparent text-right font-mono text-2xl font-bold tabular-nums text-white focus:outline-none"
              aria-label={side === 'buy' ? `${chainMeta.nativeSymbol} amount` : `${tokenSymbol} amount`}
            />
          </div>

          {/* Live Real-Time Quote & Fee Breakdown Box */}
          <div className="space-y-2.5 rounded-xl border border-cyan-500/35 bg-[#06090F] p-3.5 font-mono text-xs text-slate-300">
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                Live Quote &amp; Fee Breakdown
              </span>
              {isQuoteLoading ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Fetching live quote...</span>
                </span>
              ) : quotePreview ? (
                <span className="text-[10px] font-semibold text-emerald-300">
                  {quotePreview.routeLabel}
                </span>
              ) : (
                <span className="text-[10px] text-slate-500">Enter amount for live quote</span>
              )}
            </div>

            {numericAmount > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-400">Live Rate</span>
                  <strong className="text-white tabular-nums">
                    {isQuoteLoading && !quotePreview
                      ? 'Calculating...'
                      : quotePreview && quotePreview.liveRatePerOneInput > 0
                      ? `1 ${quotePreview.inputSymbol} ≈ ${formatQuoteTokenAmount(
                          quotePreview.liveRatePerOneInput
                        )} ${quotePreview.outputSymbol}`
                      : 'N/A (No active route yet)'}
                  </strong>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-400">Protocol Swap Fee (0.5%)</span>
                  <strong className="text-cyan-300 tabular-nums">
                    -{feeAmountUi.toFixed(6)} {side === 'buy' ? chainMeta.nativeSymbol : tokenSymbol} ($
                    {protocolFeeUsd.toFixed(3)})
                  </strong>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
                  <span className="font-bold text-emerald-200">
                    Estimated Receive (Net After Fees)
                  </span>
                  <strong className="text-sm sm:text-base font-extrabold text-emerald-300 tabular-nums">
                    {isQuoteLoading && !quotePreview
                      ? '...'
                      : quotePreview
                      ? `${formatQuoteTokenAmount(quotePreview.estimatedNetOutputUi)} ${
                          quotePreview.outputSymbol
                        }`
                      : 'N/A'}
                  </strong>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">
                    Minimum Received (1% Slippage):{' '}
                    <strong className="text-slate-200 tabular-nums">
                      {quotePreview
                        ? `${formatQuoteTokenAmount(quotePreview.minReceivedUi)} ${
                            quotePreview.outputSymbol
                          }`
                        : '—'}
                    </strong>
                  </span>
                  <span className="text-slate-400">
                    Price Impact:{' '}
                    <strong
                      className={`tabular-nums ${
                        quotePreview && quotePreview.priceImpactPct >= 3
                          ? 'text-rose-300'
                          : quotePreview && quotePreview.priceImpactPct >= 1
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                      }`}
                    >
                      {quotePreview
                        ? quotePreview.priceImpactPct > 0 && quotePreview.priceImpactPct < 0.01
                          ? '< 0.01%'
                          : `${quotePreview.priceImpactPct.toFixed(2)}%`
                        : '—'}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            <div className="border-t border-slate-800/80 pt-2 text-[10px] text-slate-400 flex flex-wrap items-center justify-between gap-1">
              <span>
                Est. Value:{' '}
                <strong className="text-slate-200 tabular-nums">
                  {side === 'sell' && tokenPriceUsd <= 0
                    ? 'N/A'
                    : `$${grossTradeUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}`}
                </strong>
              </span>
              <span>
                Split: <strong className="text-cyan-300">20% Team</strong> ·{' '}
                <strong className="text-emerald-300">80% $NXC Buyback</strong> (99% Burn{' '}
                {shortenAddress(manualFeeSplitUsd.burnAddress, 4, 4)})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {side === 'buy'
              ? buyPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setAmountInput(String(preset));
                      setSwapError(null);
                      setConfirmedTx(null);
                    }}
                    className={`flex-1 rounded-lg border py-2 font-mono text-xs font-bold cursor-pointer transition-colors ${
                      Number(amountInput) === preset
                        ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                        : 'border-slate-800 bg-[#06090F] text-slate-300 hover:border-cyan-500/50 hover:text-white'
                    }`}
                  >
                    {preset} {chainMeta.nativeSymbol}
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
                    className="flex-1 rounded-lg border border-slate-800 bg-[#06090F] py-2 font-mono text-xs font-bold text-rose-300 hover:border-rose-400/60 hover:bg-rose-500/15 cursor-pointer transition-colors"
                  >
                    {btn.label}
                  </button>
                ))}
          </div>
        </div>

        {/* Action Button -> Opens Clear Approval Popup */}
        <button
          type="button"
          onClick={handleOpenApprovalModal}
          disabled={numericAmount <= 0 || isExecuting}
          className={`w-full rounded-xl py-4 text-sm sm:text-base font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
            side === 'buy'
              ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] hover:brightness-110'
              : 'bg-rose-500 text-white shadow-[0_0_24px_rgba(244,63,94,0.25)] hover:bg-rose-400'
          }`}
        >
          {isExecuting
            ? 'Waiting for Wallet Approval...'
            : side === 'buy'
            ? tokenAddress === NXC_TOKEN_ADDRESS
              ? `🟢 Buy $NXC with SOL (${numericAmount || 0} SOL)`
              : `🟢 Review & Buy ${tokenSymbol} (${numericAmount || 0} ${chainMeta.nativeSymbol})`
            : `🔴 Review & Sell ${numericAmount || 0} ${tokenSymbol}`}
        </button>

        {swapError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 font-mono text-xs text-rose-300">
            {swapError}
          </div>
        )}

        {confirmedTx && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-xs font-mono text-emerald-300">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              Confirmed on {confirmedTx.chainLabel} ({confirmedTx.routeLabel})
            </span>
            <a
              href={confirmedTx.explorerUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-cyan-300 underline"
            >
              Explorer: {shortenAddress(confirmedTx.txHash, 6, 6)}
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      {/* Separate Manual Trade Approval Modal (Approve or Decline) */}
      {pendingApproval && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="manual-approval-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0D1522] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`h-5 w-5 ${
                    pendingApproval.side === 'buy' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                  aria-hidden="true"
                />
                <h3 id="manual-approval-title" className="font-display text-lg font-bold text-white">
                  {pendingApproval.side === 'buy'
                    ? '🟢 Confirm BUY Approval'
                    : '🔴 Confirm SELL Approval'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => setPendingApproval(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                aria-label="Close trade approval dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Order Action</span>
                <span
                  className={`font-extrabold ${
                    pendingApproval.side === 'buy' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {pendingApproval.side === 'buy' ? 'MANUAL BUY' : 'MANUAL SELL'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Token</span>
                <span className="font-bold text-white">
                  {pendingApproval.tokenName} (${pendingApproval.tokenSymbol})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Network / Chain</span>
                <span className="font-bold text-cyan-300">
                  {pendingApproval.chainLabel} ({pendingApproval.chainBadge})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Gross Amount</span>
                <span className="font-bold text-white tabular-nums">
                  {pendingApproval.amountUi} {pendingApproval.inputSymbol} (
                  {formatTokenPrice(pendingApproval.estimatedUsd)})
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-400">0.5% Protocol Fee (Deducted)</span>
                <span className="font-bold text-cyan-300 tabular-nums">
                  -{pendingApproval.feeAmountUi.toFixed(6)} {pendingApproval.inputSymbol} ($
                  {pendingApproval.feeUsd.toFixed(4)})
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>↳ 20% to Team Wallet ({shortenAddress(pendingApproval.feeSplitUsd.teamWalletAddress, 5, 4)})</span>
                <span className="text-cyan-200 tabular-nums">
                  ${pendingApproval.feeSplitUsd.swapFeeTeamDirect.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>↳ 80% $NXC Buyback (1% Team · 99% Burn)</span>
                <span className="text-emerald-300 tabular-nums">
                  ${pendingApproval.feeSplitUsd.swapFeeBuybackTreasury.toFixed(4)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-400">Net Swap Amount</span>
                <span className="font-bold text-emerald-300 tabular-nums">
                  {pendingApproval.netAmountUi.toFixed(6)} {pendingApproval.inputSymbol}
                </span>
              </div>
              {pendingApproval.estimatedReceiveLabel && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5">
                  <span className="text-emerald-200 font-bold">Est. Receive (Net)</span>
                  <span className="font-extrabold text-emerald-300 tabular-nums">
                    {pendingApproval.estimatedReceiveLabel}
                  </span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Clicking <strong className="text-white">Approve</strong> opens your connected wallet to
              sign and broadcast this real on-chain swap.
            </p>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => setPendingApproval(null)}
                className="rounded-xl border border-slate-700 bg-[#06090F] py-3 text-sm font-bold text-slate-300 hover:bg-slate-800 cursor-pointer disabled:opacity-50"
              >
                Decline
              </button>
              <button
                type="button"
                disabled={isExecuting}
                onClick={() => void handleConfirmApproval()}
                className={`rounded-xl py-3 text-sm font-extrabold cursor-pointer disabled:opacity-50 ${
                  pendingApproval.side === 'buy'
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'bg-rose-500 text-white hover:bg-rose-400'
                }`}
              >
                {isExecuting ? 'Signing...' : 'Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
