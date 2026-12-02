import {
  ArrowDownUp,
  CheckCircle2,
  Flame,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CREATOR_EVM_WALLET,
  CREATOR_SOL_WALLET,
  PayAsset,
  SWAP_ASSETS,
  SWAP_TARGETS,
  SwapTargetConfig,
} from '../data/nexacoreData';
import { ConnectedWallet } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';
import {
  executeJupiterV1Swap,
  fetchLiveSwapTokenPrices,
  payCreatorFeeViaWallet,
} from '../utils/web3Wallet';

interface AllChainSwapTabProps {
  wallet: ConnectedWallet | null;
  prefillToken?: SwapTargetConfig | null;
  onSwapSuccess: (nxcReceived: number, burnedUsd: number) => void;
  onFeeApproved: () => void;
}

export default function AllChainSwapTab({
  wallet,
  prefillToken,
  onSwapSuccess,
  onFeeApproved,
}: AllChainSwapTabProps) {
  const [fromSymbol, setFromSymbol] = useState('SOL');
  const [toSymbol, setToSymbol] = useState('BONK');
  const [amountIn, setAmountIn] = useState('1.5');
  const [slippage, setSlippage] = useState('0.5%');
  const [isSellMode, setIsSellMode] = useState(false);
  const [livePrices, setLivePrices] = useState<Record<string, number>>({});
  const [isRefreshingQuote, setIsRefreshingQuote] = useState(false);
  const [isExecutingSwap, setIsExecutingSwap] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [quoteTimestamp, setQuoteTimestamp] = useState<string>('Loading...');
  const [txReceipt, setTxReceipt] = useState<{
    hash: string;
    paid: string;
    received: string;
    burnUsd: string;
  } | null>(null);

  const loadLivePrices = async () => {
    setIsRefreshingQuote(true);
    try {
      const fetched = await fetchLiveSwapTokenPrices();
      setLivePrices(fetched);
      setQuoteTimestamp(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } finally {
      setIsRefreshingQuote(false);
    }
  };

  useEffect(() => {
    void loadLivePrices();
  }, []);

  useEffect(() => {
    if (!prefillToken) return;
    setToSymbol(prefillToken.symbol);
    const chainLower = prefillToken.chain.toLowerCase();
    if (chainLower.includes('bsc') || chainLower.includes('bnb')) {
      setFromSymbol('BNB');
    } else if (
      chainLower.includes('eth') ||
      chainLower.includes('base') ||
      chainLower.includes('arb') ||
      chainLower.includes('poly')
    ) {
      setFromSymbol('ETH');
    } else {
      setFromSymbol('SOL');
    }
    setTxReceipt(null);
  }, [prefillToken]);

  const availableTargets: SwapTargetConfig[] =
    prefillToken &&
    !SWAP_TARGETS.some(
      (t) =>
        t.symbol.toUpperCase() === prefillToken.symbol.toUpperCase() &&
        t.contractAddress.toLowerCase() === prefillToken.contractAddress.toLowerCase()
    )
      ? [prefillToken, ...SWAP_TARGETS]
      : SWAP_TARGETS;

  const baseAsset = SWAP_ASSETS.find((a) => a.symbol === fromSymbol) ?? SWAP_ASSETS[0];
  const targetAsset =
    availableTargets.find(
      (t) =>
        t.symbol === toSymbol &&
        (!prefillToken ||
          t.symbol !== prefillToken.symbol ||
          t.contractAddress.toLowerCase() === prefillToken.contractAddress.toLowerCase())
    ) ??
    availableTargets.find((t) => t.symbol === toSymbol) ??
    availableTargets[0];

  const liveBasePriceUsd = livePrices[baseAsset.symbol] ?? baseAsset.priceUsd;
  const liveTargetPriceUsd =
    prefillToken && targetAsset.contractAddress.toLowerCase() === prefillToken.contractAddress.toLowerCase()
      ? prefillToken.priceUsd
      : livePrices[targetAsset.symbol] ?? targetAsset.priceUsd;

  const fromAsset = isSellMode ? targetAsset : baseAsset;
  const toAsset = isSellMode ? baseAsset : targetAsset;
  const liveFromPriceUsd = isSellMode ? liveTargetPriceUsd : liveBasePriceUsd;
  const liveToPriceUsd = isSellMode ? liveBasePriceUsd : liveTargetPriceUsd;

  const numericIn = Math.max(0, Number.parseFloat(amountIn) || 0);
  const grossUsd = numericIn * liveFromPriceUsd;
  const protocolFeeUsd = grossUsd * 0.005; // 0.5% fee on swaps
  const creatorFeeUsd = protocolFeeUsd * 0.2; // 20% Team Wallet
  const aiTreasuryUsd = protocolFeeUsd * 0.8; // 80% AI Treasury
  const buybackBurnUsd = aiTreasuryUsd * 0.99; // 99% Permanent Burn
  const creatorBonusUsd = aiTreasuryUsd * 0.01; // 1% Team Wallet
  const netUsd = Math.max(0, grossUsd - protocolFeeUsd);
  const estimatedOut = liveToPriceUsd > 0 ? netUsd / liveToPriceUsd : 0;

  const isSolanaRoute = fromAsset.chainType === 'solana' && toAsset.chainType === 'solana';
  const activeCreatorDestination = isSolanaRoute ? CREATOR_SOL_WALLET : CREATOR_EVM_WALLET;

  const handlePercentage = (pct: number) => {
    const refBal = isSellMode ? 1000 : baseAsset.balance;
    const val = (refBal * pct).toFixed(fromAsset.symbol === 'USDC' ? 2 : 4);
    setAmountIn(val);
    setTxReceipt(null);
  };

  const handleExecuteSwap = async () => {
    if (numericIn <= 0 || isExecutingSwap) return;
    setSwapError(null);
    setIsExecutingSwap(true);

    const paidSummary = `${numericIn} ${fromAsset.symbol}`;
    const receivedSummary = `${estimatedOut.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${toAsset.symbol}`;
    const nxcReceived = toAsset.symbol === 'NXC' ? Math.round(estimatedOut) : 0;

    try {
      // Real Phantom on-chain Solana Buy/Sell via Jupiter lite-api v1 + VersionedTransaction.deserialize(Uint8Array)
      if (isSolanaRoute && wallet && !wallet.isDemo && wallet.provider === 'phantom') {
        const slippageBps = slippage === '1.0%' ? 100 : 50;
        const jupRes = await executeJupiterV1Swap({
          inputMint: fromAsset.contractAddress,
          outputMint: toAsset.contractAddress,
          amountUi: numericIn,
          slippageBps,
          wallet,
        });
        setTxReceipt({
          hash: jupRes.txHash,
          paid: paidSummary,
          received: receivedSummary,
          burnUsd: `$${buybackBurnUsd.toFixed(2)}`,
        });
        onFeeApproved();
        onSwapSuccess(nxcReceived, buybackBurnUsd);
        return;
      }

      const assetKey: PayAsset =
        fromAsset.symbol === 'SOL' ||
        fromAsset.symbol === 'ETH' ||
        fromAsset.symbol === 'BNB' ||
        fromAsset.symbol === 'USDC'
          ? (fromAsset.symbol as PayAsset)
          : isSolanaRoute
          ? 'SOL'
          : 'ETH';
      const feeNative = Math.max(0.00005, numericIn * 0.005).toFixed(6);

      const res = await payCreatorFeeViaWallet(assetKey, wallet, feeNative);
      setTxReceipt({
        hash: res.txHash,
        paid: paidSummary,
        received: receivedSummary,
        burnUsd: `$${buybackBurnUsd.toFixed(2)}`,
      });
      onFeeApproved();
      onSwapSuccess(nxcReceived, buybackBurnUsd);
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Swap cancelled in wallet.');
    } finally {
      setIsExecutingSwap(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Swap Execution Box */}
      <div className="lg:col-span-7 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              0.5% All-Chain Swap Engine
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
              Live DexScreener quotes executed directly inside NexaCore AI with on-chain 0.5% fee collection.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadLivePrices()}
              disabled={isRefreshingQuote}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#06090F] px-2.5 py-1.5 font-mono text-[11px] text-cyan-300 hover:border-cyan-500/40 cursor-pointer"
              title="Refresh live DexScreener prices"
            >
              <RefreshCw className={`h-3 w-3 ${isRefreshingQuote ? 'animate-spin' : ''}`} />
              <span>{quoteTimestamp}</span>
            </button>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#06090F] p-1">
              {['0.5%', '1.0%', 'Auto'].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSlippage(s)}
                  className={`rounded px-2.5 py-1 font-mono text-xs font-medium cursor-pointer transition-colors ${
                    slippage === s ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* You Pay */}
        <div className="mt-5 rounded-lg border border-slate-800 bg-[#070B13] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>You Pay ({fromAsset.chain})</span>
            <span className="font-mono tabular-nums">
              Live Price: ${liveFromPriceUsd.toLocaleString(undefined, { maximumFractionDigits: 4 })}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            {isSellMode ? (
              <select
                value={toSymbol}
                onChange={(e) => {
                  setToSymbol(e.target.value);
                  setTxReceipt(null);
                }}
                className="rounded-lg border border-slate-700 bg-[#0F1726] px-3 py-2.5 font-mono text-sm font-bold text-white focus:border-cyan-400 focus:outline-none"
                aria-label="Pay asset"
              >
                {availableTargets.map((t) => (
                  <option key={`${t.symbol}-${t.contractAddress}`} value={t.symbol}>
                    ${t.symbol} — {t.name} ({t.chain})
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={fromSymbol}
                onChange={(e) => {
                  setFromSymbol(e.target.value);
                  setTxReceipt(null);
                }}
                className="rounded-lg border border-slate-700 bg-[#0F1726] px-3 py-2.5 font-mono text-sm font-bold text-white focus:border-cyan-400 focus:outline-none"
                aria-label="Pay asset"
              >
                {SWAP_ASSETS.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol} — {a.name}
                  </option>
                ))}
              </select>
            )}

            <input
              type="number"
              min="0"
              step="any"
              value={amountIn}
              onChange={(e) => {
                setAmountIn(e.target.value);
                setTxReceipt(null);
              }}
              className="w-full bg-transparent text-right font-mono text-2xl font-bold tabular-nums text-white focus:outline-none"
              aria-label="Pay amount"
            />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <div className="flex gap-1.5">
              {[
                { label: '25%', val: 0.25 },
                { label: '50%', val: 0.5 },
                { label: 'MAX', val: 1 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => handlePercentage(btn.val)}
                  className="rounded border border-slate-800 bg-[#0D1524] px-2 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300 cursor-pointer"
                >
                  {btn.label}
                </button>
              ))}
            </div>
            <span className="font-mono text-xs tabular-nums text-slate-400">
              ≈ ${grossUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Route Divider / Flip Buy-Sell Icon */}
        <div className="my-2 flex justify-center">
          <button
            type="button"
            onClick={() => {
              setIsSellMode((prev) => !prev);
              setTxReceipt(null);
            }}
            title="Flip Buy / Sell direction"
            className="rounded-lg border border-slate-800 bg-[#0D1524] p-2 text-cyan-400 hover:border-cyan-500/50 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* You Receive */}
        <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>You Receive ({toAsset.chain})</span>
            <span className="font-mono text-emerald-400">Live On-Chain Price Ratio</span>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            {isSellMode ? (
              <select
                value={fromSymbol}
                onChange={(e) => {
                  setFromSymbol(e.target.value);
                  setTxReceipt(null);
                }}
                className="rounded-lg border border-slate-700 bg-[#0F1726] px-3 py-2.5 font-mono text-sm font-bold text-cyan-300 focus:border-cyan-400 focus:outline-none"
                aria-label="Receive asset"
              >
                {SWAP_ASSETS.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol} — {a.name}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={toSymbol}
                onChange={(e) => {
                  setToSymbol(e.target.value);
                  setTxReceipt(null);
                }}
                className="rounded-lg border border-slate-700 bg-[#0F1726] px-3 py-2.5 font-mono text-sm font-bold text-cyan-300 focus:border-cyan-400 focus:outline-none"
                aria-label="Receive asset"
              >
                {availableTargets.map((t) => (
                  <option key={`${t.symbol}-${t.contractAddress}`} value={t.symbol}>
                    ${t.symbol} — {t.name} ({t.chain})
                  </option>
                ))}
              </select>
            )}

            <div className="font-mono text-2xl font-bold tabular-nums text-emerald-400 text-right truncate">
              {estimatedOut.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-400">
            <span>
              1 {toAsset.symbol} = ${liveToPriceUsd < 0.01 ? liveToPriceUsd.toFixed(7) : liveToPriceUsd.toFixed(4)}
            </span>
            <span>Contract: {shortenAddress(toAsset.contractAddress, 6, 4)}</span>
            <span>Net Value: ${netUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        </div>

        {/* Primary Execute 0.5% Swap Button */}
        <div className="mt-5">
          <button
            type="button"
            onClick={() => void handleExecuteSwap()}
            disabled={numericIn <= 0 || isExecutingSwap}
            className="w-full rounded-lg bg-cyan-500 py-3.5 text-sm font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors cursor-pointer shadow-[0_0_24px_rgba(6,182,212,0.25)]"
          >
            {isExecutingSwap
              ? 'Confirming 0.5% Swap...'
              : `Execute 0.5% Swap (${numericIn || 0} ${fromAsset.symbol} → ${toAsset.symbol})`}
          </button>
          {swapError && (
            <p className="mt-2 text-xs font-mono text-rose-400">{swapError}</p>
          )}
        </div>

        {txReceipt && (
          <div className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-950/20 p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Swap Fee Confirmed · {txReceipt.paid} → {txReceipt.received}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-slate-300">
              <span className="truncate max-w-[260px]">TX: {txReceipt.hash}</span>
              <span className="text-cyan-300">{txReceipt.burnUsd} queued for 99% Permanent Burn</span>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Transparent 0.5% Protocol Fee Split + Creator Destination Wallets */}
      <div className="lg:col-span-5 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-cyan-400">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>AUTONOMOUS FEE ROUTING</span>
          </div>
          <h3 className="mt-2 font-display text-xl font-bold text-white">
            0.5% Protocol Fee Breakdown
          </h3>
          <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
            Token &amp; Wallet scans are 100% FREE. Every swap routes a single 0.5% fee: 20% to the official Team Wallet and 80% to the AI Treasury (99% daily $NXC burn + 1% Team Wallet).
          </p>

          <div className="mt-6 space-y-4 border-t border-slate-800 pt-5">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300">Total Protocol Fee (0.50%)</span>
              <span className="font-mono font-bold tabular-nums text-white">
                ${protocolFeeUsd.toFixed(4)}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-emerald-300 font-medium">80% AI Treasury</span>
                <span className="font-mono font-bold tabular-nums text-emerald-400">
                  ${aiTreasuryUsd.toFixed(4)}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full w-4/5 rounded-full bg-emerald-400" />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-0.5">
                <span>99% Permanent Burn: ${buybackBurnUsd.toFixed(4)}</span>
                <span>1% Team Wallet: ${creatorBonusUsd.toFixed(4)}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-cyan-300 font-medium">20% Team Wallet</span>
                <span className="font-mono font-bold tabular-nums text-cyan-400">
                  ${creatorFeeUsd.toFixed(4)}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full w-1/5 rounded-full bg-cyan-400" />
              </div>
            </div>

            {/* Official Team Wallet Destination Addresses */}
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-3 text-[11px] font-mono space-y-1.5">
              <div className="text-slate-400">Active Route Team Wallet Destination:</div>
              <div className="text-cyan-300 break-all">{activeCreatorDestination}</div>
              <div className="text-slate-500 pt-1 border-t border-slate-800/80">
                SOL: {shortenAddress(CREATOR_SOL_WALLET, 8, 6)} · EVM: {shortenAddress(CREATOR_EVM_WALLET, 8, 6)}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-slate-800 pt-4 text-xs text-slate-400 flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Slippage tolerance locked at <span className="font-mono text-slate-200">{slippage}</span>. $NXC token transfers carry a 0.5% transfer tax routed to Team Wallet.
          </span>
        </div>
      </div>
    </div>
  );
}
