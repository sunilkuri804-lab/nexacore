import {
  CheckCircle2,
  ExternalLink,
  Flame,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
  executeJupiterV1Swap,
  fetchLiveSolBalance,
  fetchLiveSwapTokenPrices,
  fetchSolanaSplTokenBalance,
} from '../utils/web3Wallet';

interface AllChainSwapTabProps {
  wallet: ConnectedWallet | null;
  selectedReport?: TokenSecurityReport | null;
  prefillToken?: SwapTargetConfig | null;
  onSwapSuccess: (nxcReceived: number, burnedUsd: number) => void;
  onFeeApproved: () => void;
  onWalletConnected?: (address: string) => void;
  onActiveSolanaTokenChange?: (mint: string, symbol: string) => void;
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

export default function AllChainSwapTab({
  wallet,
  selectedReport,
  prefillToken,
  onSwapSuccess,
  onFeeApproved,
  onWalletConnected,
  onActiveSolanaTokenChange,
}: AllChainSwapTabProps) {
  // Chart & Token Selection State
  const [selectedMint, setSelectedMint] = useState<string>(SOLANA_TRADE_TOKENS[0].mint);
  const [selectedChainSlug, setSelectedChainSlug] = useState<string>('solana');
  const [customMintInput, setCustomMintInput] = useState('');
  const [tokenReport, setTokenReport] = useState<TokenSecurityReport | null>(null);
  const [isLoadingToken, setIsLoadingToken] = useState(false);
  const [tokenLoadError, setTokenLoadError] = useState<string | null>(null);
  const [solPriceUsd, setSolPriceUsd] = useState<number>(185);

  // Manual Buy / Sell State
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

  const activePreset = SOLANA_TRADE_TOKENS.find((t) => t.mint === selectedMint);

  const loadTokenMarketData = async (mint: string, chainSlug = selectedChainSlug) => {
    setIsLoadingToken(true);
    setTokenLoadError(null);
    try {
      const chainHint =
        chainSlug === 'ethereum' ||
        chainSlug === 'bsc' ||
        chainSlug === 'base' ||
        chainSlug === 'solana'
          ? chainSlug
          : 'auto';
      const [report, prices] = await Promise.all([
        analyzeTokenAddress(mint, chainHint),
        fetchLiveSwapTokenPrices(),
      ]);
      setTokenReport(report);
      if (prices.SOL && prices.SOL > 0) setSolPriceUsd(prices.SOL);
      if (chainSlug === 'solana' && onActiveSolanaTokenChange) {
        onActiveSolanaTokenChange(mint, report.symbol);
      }
    } catch (err) {
      setTokenLoadError(
        err instanceof Error ? err.message : 'Unable to load live DexScreener market data.'
      );
    } finally {
      setIsLoadingToken(false);
    }
  };

  const refreshBalances = async () => {
    if (
      selectedChainSlug === 'solana' &&
      wallet &&
      !wallet.isDemo &&
      !wallet.address.startsWith('0x')
    ) {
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
    } else if (wallet && !wallet.isDemo && !wallet.address.startsWith('0x')) {
      try {
        const solBal = await fetchLiveSolBalance(wallet.address);
        setPhantomSolBalance(solBal);
        setPhantomSplBalance(0);
      } catch {
        // ignore transient RPC error
      }
    } else {
      setPhantomSolBalance(null);
      setPhantomSplBalance(0);
    }
  };

  // Sync whenever user selects a token in Step 1 Universal Search
  useEffect(() => {
    if (!selectedReport) return;
    const slug = mapToDexSlug(selectedReport.chainId);
    setSelectedChainSlug(slug);
    setSelectedMint(selectedReport.address);
    setTokenReport(selectedReport);
    setTokenLoadError(null);
    setManualReceipt(null);
    setManualError(null);
    if (slug === 'solana' && onActiveSolanaTokenChange) {
      onActiveSolanaTokenChange(selectedReport.address, selectedReport.symbol);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedReport]);

  useEffect(() => {
    if (
      selectedReport &&
      selectedReport.address.toLowerCase() === selectedMint.toLowerCase() &&
      mapToDexSlug(selectedReport.chainId) === selectedChainSlug
    ) {
      void fetchLiveSwapTokenPrices().then((prices) => {
        if (prices.SOL && prices.SOL > 0) setSolPriceUsd(prices.SOL);
      });
      return;
    }
    void loadTokenMarketData(selectedMint, selectedChainSlug);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMint, selectedChainSlug]);

  useEffect(() => {
    void refreshBalances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMint, selectedChainSlug, wallet?.address]);

  useEffect(() => {
    if (!prefillToken) return;
    if (prefillToken.chainType === 'solana' && prefillToken.contractAddress.length >= 32) {
      setSelectedChainSlug('solana');
      setSelectedMint(prefillToken.contractAddress);
      setManualReceipt(null);
      setManualError(null);
    }
  }, [prefillToken]);

  const isSolanaToken = selectedChainSlug === 'solana';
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
    setSelectedChainSlug('solana');
    setSelectedMint(cleaned);
    setCustomMintInput('');
    setManualReceipt(null);
    setManualError(null);
  };

  const handleSellPercentage = (pct: number) => {
    setManualError(null);
    if (phantomSplBalance <= 0) {
      setManualError(`Your connected Phantom wallet has 0 ${tokenSymbol} on Solana Mainnet.`);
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

  const scoreBadge = getScoreBadge(safetyScore);
  const priceChange24h = tokenReport?.priceChange24h ?? 0;

  return (
    <section id="step-2-trade" aria-labelledby="step-2-heading" className="space-y-5">
      {/* Live Token Header + Responsive DexScreener Live Candlestick Chart */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div>
            <div className="font-mono text-xs font-semibold text-cyan-400">STEP 2 OF 3</div>
            <h2
              id="step-2-heading"
              className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-white"
            >
              Live Candlestick Chart &amp; Manual Buy / Sell (0.5% Fee)
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
            LIVE CHART &amp; JUPITER V1
          </span>
        </div>

        {/* Token Switcher & Custom Mint Loader */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-800 pb-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {SOLANA_TRADE_TOKENS.map((t) => {
              const isSelected = t.mint === selectedMint && isSolanaToken;
              return (
                <button
                  key={t.mint}
                  type="button"
                  onClick={() => {
                    setSelectedChainSlug('solana');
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
              <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                {tokenName} <span className="font-mono text-cyan-400">${tokenSymbol}</span>
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 font-mono text-xs font-extrabold ${scoreBadge.classes}`}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isLoadingToken ? 'SCORING...' : scoreBadge.label}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
              <span className="uppercase">{selectedChainSlug}</span>
              <span aria-hidden="true">·</span>
              <span>Contract: {shortenAddress(selectedMint, 6, 6)}</span>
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
              onClick={() => void loadTokenMarketData(selectedMint, selectedChainSlug)}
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
            key={`${selectedChainSlug}-${selectedMint}`}
            src={`https://dexscreener.com/${selectedChainSlug}/${encodeURIComponent(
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
            href={`https://dexscreener.com/${selectedChainSlug}/${encodeURIComponent(selectedMint)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs sm:text-sm font-bold text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0"
          >
            <span>📊 Open Full Chart</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Directly below the chart: Manual Buy / Sell (0.5% Fee) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          {!isSolanaToken && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                Currently viewing <strong className="uppercase">{selectedChainSlug}</strong> chart for{' '}
                <strong>${tokenSymbol}</strong>. On-chain Phantom Jupiter v1 swaps execute on Solana SPL pools.
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelectedChainSlug('solana');
                  setSelectedMint(SOLANA_TRADE_TOKENS[0].mint);
                  setManualError(null);
                  setManualReceipt(null);
                }}
                className="rounded-lg bg-cyan-500 px-3 py-1.5 font-mono text-[11px] font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer shrink-0"
              >
                Switch to Solana BONK
              </button>
            </div>
          )}

          {/* Clean 🟢 BUY TOKEN and 🔴 SELL TOKEN Tabs */}
          <div className="grid grid-cols-2 gap-2.5" role="tablist" aria-label="Buy or Sell Token">
            <button
              type="button"
              role="tab"
              aria-selected={manualSide === 'buy'}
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
              role="tab"
              aria-selected={manualSide === 'sell'}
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
                    {phantomSolBalance !== null
                      ? `${phantomSolBalance.toFixed(4)} SOL`
                      : 'Connect Phantom'}
                  </strong>
                </span>
              ) : (
                <span>
                  Phantom {tokenSymbol} Balance:{' '}
                  <strong className="text-rose-300 tabular-nums">
                    {wallet
                      ? `${phantomSplBalance.toLocaleString(undefined, {
                          maximumFractionDigits: 4,
                        })} ${tokenSymbol}`
                      : 'Connect Phantom'}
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
                    slippage === s
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Amount Input & Quick Presets */}
          <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                {manualSide === 'buy'
                  ? `Pay Amount (SOL → ${tokenSymbol})`
                  : `Sell Amount (${tokenSymbol} → SOL)`}
              </span>
              <span className="font-mono tabular-nums">≈ ${grossManualUsd.toFixed(2)} USD</span>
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
                    ? `${estimatedReceiveUi.toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })} ${tokenSymbol}`
                    : `${estimatedReceiveUi.toFixed(4)} SOL`}
                </strong>
              </div>
            </div>
          </div>

          {/* Real On-Chain Execute Button */}
          <button
            type="button"
            onClick={() => void handleManualSwap()}
            disabled={numericManualAmount <= 0 || isExecutingManual || !isSolanaToken}
            className={`w-full rounded-xl py-3.5 text-sm font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
              manualSide === 'buy'
                ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.3)] hover:brightness-110'
                : 'bg-rose-500 text-white shadow-[0_0_24px_rgba(244,63,94,0.28)] hover:bg-rose-400'
            }`}
          >
            {isExecutingManual
              ? 'Awaiting Phantom Approval...'
              : !isSolanaToken
              ? 'Select a Solana Token in Step 1 or Above to Swap'
              : manualSide === 'buy'
              ? `🟢 BUY ${tokenSymbol} (${numericManualAmount || 0} SOL · 0.5% Fee)`
              : `🔴 SELL ${numericManualAmount || 0} ${tokenSymbol} for SOL (0.5% Fee)`}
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
                  Confirmed On Solana Mainnet · {manualReceipt.paidLabel} →{' '}
                  {manualReceipt.receivedLabel}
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
              Every Jupiter v1 swap checks live SOL Mainnet balance, signs via Phantom, and routes a
              simple 0.5% fee: 20% Team Wallet and 80% AI Treasury (99% Daily $NXC Burn + 1% Team
              Wallet).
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
    </section>
  );
}
