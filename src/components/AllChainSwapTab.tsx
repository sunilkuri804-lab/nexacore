import { CheckCircle2, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SOLANA_TRADE_TOKENS, SwapTargetConfig } from '../data/nexacoreData';
import { ConnectedWallet, TokenSecurityReport } from '../types/nexacore';
import { analyzeTokenAddress, shortenAddress } from '../utils/securityEngine';
import {
  executeJupiterV1Swap,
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
  const [selectedMint, setSelectedMint] = useState<string>(SOLANA_TRADE_TOKENS[0].mint);
  const [selectedChainSlug, setSelectedChainSlug] = useState<string>('solana');
  const [tokenReport, setTokenReport] = useState<TokenSecurityReport | null>(null);
  const [solPriceUsd, setSolPriceUsd] = useState<number>(185);

  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amountInput, setAmountInput] = useState<string>('0.1');
  const [phantomSplBalance, setPhantomSplBalance] = useState<number>(0);
  const [isExecuting, setIsExecuting] = useState(false);
  const [swapError, setSwapError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const activePreset = SOLANA_TRADE_TOKENS.find((t) => t.mint === selectedMint);

  useEffect(() => {
    if (!selectedReport) return;
    const slug = mapToDexSlug(selectedReport.chainId);
    setSelectedChainSlug(slug);
    setSelectedMint(selectedReport.address);
    setTokenReport(selectedReport);
    setSwapError(null);
    setTxHash(null);
    if (slug === 'solana' && onActiveSolanaTokenChange) {
      onActiveSolanaTokenChange(selectedReport.address, selectedReport.symbol);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedReport]);

  useEffect(() => {
    void fetchLiveSwapTokenPrices().then((prices) => {
      if (prices.SOL && prices.SOL > 0) setSolPriceUsd(prices.SOL);
    });
  }, [selectedMint]);

  useEffect(() => {
    if (!prefillToken) return;
    if (prefillToken.chainType === 'solana' && prefillToken.contractAddress.length >= 32) {
      setSelectedChainSlug('solana');
      setSelectedMint(prefillToken.contractAddress);
      setSwapError(null);
      setTxHash(null);
      void analyzeTokenAddress(prefillToken.contractAddress, 'solana').then(setTokenReport).catch(() => {});
    }
  }, [prefillToken]);

  useEffect(() => {
    if (
      selectedChainSlug === 'solana' &&
      wallet &&
      !wallet.isDemo &&
      !wallet.address.startsWith('0x')
    ) {
      void fetchSolanaSplTokenBalance(wallet.address, selectedMint)
        .then((spl) => setPhantomSplBalance(spl.uiAmount))
        .catch(() => setPhantomSplBalance(0));
    } else {
      setPhantomSplBalance(0);
    }
  }, [selectedMint, selectedChainSlug, wallet]);

  const isSolanaToken = selectedChainSlug === 'solana';
  const tokenSymbol = tokenReport?.symbol || activePreset?.symbol || 'BONK';
  const numericAmount = Math.max(0, Number.parseFloat(amountInput) || 0);
  const tokenPriceUsd = tokenReport?.priceUsd ?? 0;

  const estimatedBurnUsd =
    (side === 'buy' ? numericAmount * solPriceUsd : numericAmount * tokenPriceUsd) *
    0.005 *
    0.8 *
    0.99;

  const handleSellPercentage = (pct: number) => {
    setSwapError(null);
    setTxHash(null);
    if (phantomSplBalance <= 0) {
      setSwapError(`No ${tokenSymbol} balance found in your connected Phantom wallet.`);
      return;
    }
    const amt = phantomSplBalance * pct;
    setAmountInput(amt >= 1 ? amt.toFixed(2) : amt.toFixed(6));
  };

  const handleExecuteSwap = async () => {
    if (numericAmount <= 0 || isExecuting || !isSolanaToken) return;
    setSwapError(null);
    setTxHash(null);
    setIsExecuting(true);

    const inputMint = side === 'buy' ? SOL_WRAPPED_MINT : selectedMint;
    const outputMint = side === 'buy' ? selectedMint : SOL_WRAPPED_MINT;

    try {
      const res = await executeJupiterV1Swap({
        inputMint,
        outputMint,
        amountUi: numericAmount,
        slippageBps: 100,
      });

      if (!wallet && onWalletConnected) {
        onWalletConnected(res.walletAddress);
      }

      setTxHash(res.txHash);
      onFeeApproved();
      onSwapSuccess(0, estimatedBurnUsd);
    } catch (err) {
      setSwapError(err instanceof Error ? err.message : 'Swap cancelled in Phantom wallet.');
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <section
      id="step-2-trade"
      aria-label="Live Chart and Simple Buy or Sell"
      className="rounded-2xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5"
    >
      {/* Compact DexScreener Live Chart */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#05080F]">
        <iframe
          key={`${selectedChainSlug}-${selectedMint}`}
          src={`https://dexscreener.com/${selectedChainSlug}/${encodeURIComponent(
            selectedMint
          )}?embed=1&theme=dark&trades=0&info=0`}
          title={`${tokenSymbol} DexScreener Live Chart`}
          className="h-[340px] sm:h-[380px] w-full border-0"
          loading="lazy"
        />
      </div>

      {!isSolanaToken && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/20 px-4 py-2.5 text-xs text-amber-200">
          <span>Phantom swaps run on Solana pools. Switch to Solana BONK to trade.</span>
          <button
            type="button"
            onClick={() => {
              setSelectedChainSlug('solana');
              setSelectedMint(SOLANA_TRADE_TOKENS[0].mint);
              setSwapError(null);
              setTxHash(null);
            }}
            className="rounded-lg bg-cyan-500 px-3 py-1 font-mono text-[11px] font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer"
          >
            Switch to BONK
          </button>
        </div>
      )}

      {/* Two Clean Tabs: 🟢 BUY and 🔴 SELL */}
      <div className="grid grid-cols-2 gap-2.5" role="tablist" aria-label="Buy or Sell">
        <button
          type="button"
          role="tab"
          aria-selected={side === 'buy'}
          onClick={() => {
            setSide('buy');
            setAmountInput('0.1');
            setSwapError(null);
            setTxHash(null);
          }}
          className={`rounded-xl py-3 text-sm font-extrabold transition-all cursor-pointer border ${
            side === 'buy'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
              : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
          }`}
        >
          🟢 BUY
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={side === 'sell'}
          onClick={() => {
            setSide('sell');
            setAmountInput(phantomSplBalance > 0 ? String(phantomSplBalance) : '');
            setSwapError(null);
            setTxHash(null);
          }}
          className={`rounded-xl py-3 text-sm font-extrabold transition-all cursor-pointer border ${
            side === 'sell'
              ? 'border-rose-400 bg-rose-500/20 text-rose-300'
              : 'border-slate-800 bg-[#06090F] text-slate-400 hover:text-white'
          }`}
        >
          🔴 SELL
        </button>
      </div>

      {/* One Amount Input + 3 Quick Buttons */}
      <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-lg border border-slate-700 bg-[#0F1726] px-3 py-1.5 font-mono text-xs sm:text-sm font-bold text-white shrink-0">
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
              setTxHash(null);
            }}
            placeholder={side === 'buy' ? '0.1' : '0.00'}
            className="w-full bg-transparent text-right font-mono text-2xl font-bold tabular-nums text-white focus:outline-none"
            aria-label={side === 'buy' ? 'SOL amount' : `${tokenSymbol} amount`}
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {side === 'buy'
            ? [0.1, 0.5, 1.0].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmountInput(preset.toFixed(1));
                    setSwapError(null);
                    setTxHash(null);
                  }}
                  className={`flex-1 rounded-lg border py-2 font-mono text-xs font-bold cursor-pointer transition-colors ${
                    Number(amountInput) === preset
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                      : 'border-slate-800 bg-[#0B121F] text-slate-300 hover:border-cyan-500/50 hover:text-white'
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
                  className="flex-1 rounded-lg border border-slate-800 bg-[#0B121F] py-2 font-mono text-xs font-bold text-rose-300 hover:border-rose-400/60 hover:bg-rose-500/15 cursor-pointer transition-colors"
                >
                  {btn.label}
                </button>
              ))}
        </div>
      </div>

      {/* One Big Action Button */}
      <button
        type="button"
        onClick={() => void handleExecuteSwap()}
        disabled={numericAmount <= 0 || isExecuting || !isSolanaToken}
        className={`w-full rounded-xl py-4 text-sm sm:text-base font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
          side === 'buy'
            ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.28)] hover:brightness-110'
            : 'bg-rose-500 text-white shadow-[0_0_24px_rgba(244,63,94,0.25)] hover:bg-rose-400'
        }`}
      >
        {isExecuting
          ? 'Confirm in Phantom...'
          : side === 'buy'
          ? `Buy ${tokenSymbol} (${numericAmount || 0} SOL · 0.5% Fee)`
          : `Sell ${numericAmount || 0} ${tokenSymbol} (0.5% Fee)`}
      </button>

      {swapError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 font-mono text-xs text-rose-300">
          {swapError}
        </div>
      )}

      {txHash && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-xs font-mono text-emerald-300">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Swap Confirmed on Solana
          </span>
          <a
            href={`https://solscan.io/tx/${txHash}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-cyan-300 underline"
          >
            Solscan: {shortenAddress(txHash, 6, 6)}
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      )}
    </section>
  );
}
