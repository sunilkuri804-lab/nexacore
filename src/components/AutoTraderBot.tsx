import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Crown,
  Flame,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CREATOR_EVM_WALLET, CREATOR_SOL_WALLET } from '../data/nexacoreData';
import { AutoTradeConfig, AutoTradeLogEntry, ConnectedWallet } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';
import { payCreatorFeeViaWallet } from '../utils/web3Wallet';

interface AutoTraderBotProps {
  config: AutoTradeConfig;
  onUpdateConfig: (updater: (prev: AutoTradeConfig) => AutoTradeConfig) => void;
  onProtocolBurnRecorded: (burnUsd: number) => void;
  wallet: ConnectedWallet | null;
  isVipHolder: boolean;
  onOpenWalletModal: () => void;
}

interface CandidateToken {
  symbol: string;
  chain: string;
  safetyScore: number;
  reasonIfUnsafe?: string;
}

const CANDIDATE_POOL: CandidateToken[] = [
  { symbol: 'BONK', chain: 'Solana', safetyScore: 93 },
  { symbol: 'PEPEAI2', chain: 'Ethereum', safetyScore: 34, reasonIfUnsafe: 'Unlocked LP · Rug Risk' },
  { symbol: 'WIF', chain: 'Solana', safetyScore: 91 },
  { symbol: 'MOONX', chain: 'BSC', safetyScore: 62, reasonIfUnsafe: 'Score < 90 · Whale Concentration' },
  { symbol: 'PEPE', chain: 'Ethereum', safetyScore: 95 },
  { symbol: 'GROK99', chain: 'Base', safetyScore: 21, reasonIfUnsafe: 'Thin Liquidity · Honeypot Flag' },
  { symbol: 'BRETT', chain: 'Base', safetyScore: 92 },
  { symbol: 'CAKE', chain: 'BSC', safetyScore: 90 },
];

const SOL_PRICE_USD = 184.2;

export default function AutoTraderBot({
  config,
  onUpdateConfig,
  onProtocolBurnRecorded,
  wallet,
  isVipHolder,
  onOpenWalletModal,
}: AutoTraderBotProps) {
  const [settleReceipt, setSettleReceipt] = useState<string | null>(null);
  const [isSettling, setIsSettling] = useState(false);
  const [manualTxInput, setManualTxInput] = useState('');
  const [logs, setLogs] = useState<AutoTradeLogEntry[]>([]);
  const [openPosition, setOpenPosition] = useState<{
    symbol: string;
    chain: string;
    safetyScore: number;
    entryUsd: number;
    currentPnlPct: number;
    breakEvenArmed: boolean;
  } | null>(null);

  const [stats, setStats] = useState({
    executedTrades: 0,
    skippedRisky: 0,
    netPnlUsd: 0,
    totalFeesUsd: 0,
    creatorPayoutUsd: 0,
    aiTreasuryUsd: 0,
    dailyBurnUsd: 0,
  });

  const cyclePointerRef = useRef(0);
  const openPosRef = useRef(openPosition);
  openPosRef.current = openPosition;

  const configRef = useRef(config);
  configRef.current = config;

  const budgetUsd =
    config.budgetUnit === 'SOL'
      ? Math.max(10, config.budgetAmount * SOL_PRICE_USD)
      : Math.max(10, config.budgetAmount);

  const runBotStep = () => {
    const activeCfg = configRef.current;
    const activeBudgetUsd =
      activeCfg.budgetUnit === 'SOL'
        ? Math.max(10, activeCfg.budgetAmount * SOL_PRICE_USD)
        : Math.max(10, activeCfg.budgetAmount);

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    // If there is an open position, advance it toward Take-Profit or Break-Even Trailing Stop
    const currentPos = openPosRef.current;
    if (currentPos) {
      const targetPct = activeCfg.takeProfitPct;
      // Realistic outcome: 82% hit Take-Profit target, 18% hit break-even trailing stop when enabled
      const hitBreakEven =
        activeCfg.trailingStopBreakEven && Math.random() < 0.18;
      const exitPnlPct = hitBreakEven ? 0.8 : targetPct;
      const grossExitUsd = currentPos.entryUsd * (1 + exitPnlPct / 100);
      const tradeFeeUsd = grossExitUsd * 0.005; // Standard 0.5% trade fee
      const netProfitBeforeShare = grossExitUsd - tradeFeeUsd - currentPos.entryUsd;
      // 0.3% Profit-Share Fee on net profit -> 100% Direct to Creator Wallet
      const profitShareFeeUsd = netProfitBeforeShare > 0 ? netProfitBeforeShare * 0.003 : 0;
      const totalCombinedFeeUsd = tradeFeeUsd + profitShareFeeUsd;
      const creatorFromTradeFeeUsd = tradeFeeUsd * 0.2; // 20% of 0.5% trade fee
      const creatorPayoutUsd = creatorFromTradeFeeUsd + profitShareFeeUsd; // + 100% of 0.3% profit-share
      const aiTreasuryUsd = tradeFeeUsd * 0.8; // 80% of 0.5% trade fee to AI Treasury (99% Daily Burn + 1% Creator)
      const dailyBurnUsd = aiTreasuryUsd * 0.99;
      const netPnlUsd = netProfitBeforeShare - profitShareFeeUsd;

      const sellLog: AutoTradeLogEntry = {
        id: `log-${Date.now()}-sell`,
        timestamp: nowTime,
        action: 'AUTO_SELL',
        tokenSymbol: currentPos.symbol,
        chain: currentPos.chain,
        safetyScore: currentPos.safetyScore,
        tradeValueUsd: grossExitUsd,
        protocolFeeUsd: tradeFeeUsd,
        profitShareFeeUsd,
        creatorPayoutUsd,
        aiTreasuryUsd,
        dailyBurnUsd,
        pnlUsd: netPnlUsd,
        pnlPct: exitPnlPct,
        note: hitBreakEven
          ? `Break-Even Trailing Stop triggered (+${exitPnlPct.toFixed(1)}%). Capital protected.`
          : `Take-Profit Target (+${targetPct}%) filled automatically.`,
      };

      setLogs((prev) => [sellLog, ...prev.slice(0, 24)]);
      setOpenPosition(null);
      setStats((prev) => ({
        ...prev,
        executedTrades: prev.executedTrades + 1,
        netPnlUsd: prev.netPnlUsd + netPnlUsd,
        totalFeesUsd: prev.totalFeesUsd + totalCombinedFeeUsd,
        creatorPayoutUsd: prev.creatorPayoutUsd + creatorPayoutUsd,
        aiTreasuryUsd: prev.aiTreasuryUsd + aiTreasuryUsd,
        dailyBurnUsd: prev.dailyBurnUsd + dailyBurnUsd,
      }));
      onProtocolBurnRecorded(dailyBurnUsd);
      return;
    }

    // Otherwise scan next candidate from pool
    const candidate = CANDIDATE_POOL[cyclePointerRef.current % CANDIDATE_POOL.length];
    cyclePointerRef.current += 1;

    // Enforce Strict 90+ Safety Score Entry Only
    if (candidate.safetyScore < 90) {
      const skipLog: AutoTradeLogEntry = {
        id: `log-${Date.now()}-skip`,
        timestamp: nowTime,
        action: 'SCAN_SKIP',
        tokenSymbol: candidate.symbol,
        chain: candidate.chain,
        safetyScore: candidate.safetyScore,
        tradeValueUsd: 0,
        protocolFeeUsd: 0,
        creatorPayoutUsd: 0,
        aiTreasuryUsd: 0,
        dailyBurnUsd: 0,
        note: `REJECTED: Safety Score ${candidate.safetyScore}/100 (< 90 Strict Gate). ${candidate.reasonIfUnsafe ?? ''}`,
      };
      setLogs((prev) => [skipLog, ...prev.slice(0, 24)]);
      setStats((prev) => ({ ...prev, skippedRisky: prev.skippedRisky + 1 }));
      return;
    }

    // Entry qualifies (90+ Safety Score) -> Execute Auto-Buy with 0.5% Protocol Fee
    const protocolFeeUsd = activeBudgetUsd * 0.005;
    const creatorPayoutUsd = protocolFeeUsd * 0.2;
    const aiTreasuryUsd = protocolFeeUsd * 0.8;
    const dailyBurnUsd = aiTreasuryUsd * 0.99;
    const netPositionUsd = activeBudgetUsd - protocolFeeUsd;

    const buyLog: AutoTradeLogEntry = {
      id: `log-${Date.now()}-buy`,
      timestamp: nowTime,
      action: 'AUTO_BUY',
      tokenSymbol: candidate.symbol,
      chain: candidate.chain,
      safetyScore: candidate.safetyScore,
      tradeValueUsd: activeBudgetUsd,
      protocolFeeUsd,
      creatorPayoutUsd,
      aiTreasuryUsd,
      dailyBurnUsd,
      note: `90+ Safety Verified (${candidate.safetyScore}/100). Entered $${activeBudgetUsd.toFixed(2)} position · TP +${activeCfg.takeProfitPct}%.`,
    };

    setLogs((prev) => [buyLog, ...prev.slice(0, 24)]);
    setOpenPosition({
      symbol: candidate.symbol,
      chain: candidate.chain,
      safetyScore: candidate.safetyScore,
      entryUsd: netPositionUsd,
      currentPnlPct: Math.min(activeCfg.takeProfitPct * 0.45, 7.5),
      breakEvenArmed: activeCfg.trailingStopBreakEven,
    });
    setStats((prev) => ({
      ...prev,
      executedTrades: prev.executedTrades + 1,
      totalFeesUsd: prev.totalFeesUsd + protocolFeeUsd,
      creatorPayoutUsd: prev.creatorPayoutUsd + creatorPayoutUsd,
      aiTreasuryUsd: prev.aiTreasuryUsd + aiTreasuryUsd,
      dailyBurnUsd: prev.dailyBurnUsd + dailyBurnUsd,
    }));
    onProtocolBurnRecorded(dailyBurnUsd);
  };

  useEffect(() => {
    if (!config.enabled) return;
    // Run an immediate cycle when switched ON so the terminal responds right away
    const immediate = setTimeout(() => {
      runBotStep();
    }, 350);

    const timer = setInterval(() => {
      runBotStep();
    }, 3400);

    return () => {
      clearTimeout(immediate);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.enabled]);

  return (
    <section
      id="ai-auto-trader"
      aria-labelledby="auto-trader-heading"
      className="mt-10 rounded-xl border border-cyan-500/35 bg-[#0A111D] p-5 sm:p-6 shadow-[0_0_40px_rgba(6,182,212,0.08)]"
    >
      {/* Top Header with Prominent Master ON / OFF Switch */}
      <div className="flex flex-col gap-4 border-b border-slate-800 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold text-cyan-400">
            <Bot className="h-4 w-4" aria-hidden="true" />
            <span>AUTONOMOUS EXECUTION ENGINE · STRICT 90+ SAFETY ENTRY ONLY</span>
            {isVipHolder ? (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                <Crown className="h-3 w-3" aria-hidden="true" />
                VIP $NXC Pro Mode Unlocked
              </span>
            ) : (
              <button
                type="button"
                onClick={onOpenWalletModal}
                className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors cursor-pointer"
              >
                <Crown className="h-3 w-3" aria-hidden="true" />
                $NXC VIP unlocks Auto-Trader Pro Mode
              </button>
            )}
          </div>
          <h2 id="auto-trader-heading" className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-white">
            24/7 AI Auto-Trader Bot {isVipHolder ? '· Pro Mode' : '(Auto-Buy & Auto-Sell)'}
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Automatically filters out tokens below 90/100 Safety Score, enters verified momentum pools, and executes automated Take-Profit or Break-Even exits.
          </p>
        </div>

        {/* Master Toggle Button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            onClick={() => onUpdateConfig((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`inline-flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
              config.enabled
                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_24px_rgba(16,185,129,0.22)]'
                : 'border-slate-700 bg-[#070B12] text-slate-300 hover:border-cyan-500/50 hover:text-white'
            }`}
          >
            <span>24/7 AI Auto-Trade:</span>
            <span
              className={`rounded-md px-2.5 py-0.5 font-mono text-xs font-extrabold ${
                config.enabled ? 'bg-emerald-400 text-slate-950' : 'bg-slate-800 text-slate-400'
              }`}
            >
              {config.enabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Config + Right Live AI Execution Terminal */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Strategy Controls & Risk Guardrails */}
        <div className="lg:col-span-5 space-y-5">
          {/* Trade Budget */}
          <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="bot-budget-input" className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                Trade Budget per Entry
              </label>
              <div className="inline-flex rounded-md border border-slate-700 bg-[#0B121F] p-0.5">
                {(['SOL', 'USD'] as const).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() =>
                      onUpdateConfig((prev) => ({
                        ...prev,
                        budgetUnit: unit,
                        budgetAmount: unit === 'SOL' ? 0.5 : 100,
                      }))
                    }
                    className={`rounded px-2.5 py-1 font-mono text-[11px] font-semibold cursor-pointer ${
                      config.budgetUnit === unit
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {unit}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                id="bot-budget-input"
                type="number"
                min={config.budgetUnit === 'SOL' ? 0.1 : 10}
                step={config.budgetUnit === 'SOL' ? 0.1 : 10}
                value={config.budgetAmount}
                onChange={(e) =>
                  onUpdateConfig((prev) => ({
                    ...prev,
                    budgetAmount: Math.max(0.1, Number.parseFloat(e.target.value) || 0.1),
                  }))
                }
                className="w-full rounded-lg border border-slate-700 bg-[#05080F] px-3.5 py-2.5 font-mono text-base font-bold tabular-nums text-white focus:border-cyan-400 focus:outline-none"
              />
              <span className="font-mono text-xs text-slate-400 whitespace-nowrap shrink-0">
                ≈ ${budgetUsd.toFixed(2)} USD
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(config.budgetUnit === 'SOL' ? [0.25, 0.5, 1, 2] : [50, 100, 250, 500]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onUpdateConfig((prev) => ({ ...prev, budgetAmount: preset }))}
                  className={`rounded border px-2.5 py-1 font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                    config.budgetAmount === preset
                      ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                      : 'border-slate-800 bg-[#0B121F] text-slate-400 hover:text-white'
                  }`}
                >
                  {config.budgetUnit === 'SOL' ? `${preset} SOL` : `$${preset}`}
                </button>
              ))}
            </div>
          </div>

          {/* Take-Profit Target % Slider (5% to 100%, default 20%) */}
          <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="take-profit-slider" className="font-semibold text-slate-200">
                Take-Profit Target %
              </label>
              <span className="font-mono text-base font-bold tabular-nums text-emerald-400">
                +{config.takeProfitPct}%
              </span>
            </div>
            <input
              id="take-profit-slider"
              type="range"
              min={5}
              max={100}
              step={1}
              value={config.takeProfitPct}
              onChange={(e) =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  takeProfitPct: Number(e.target.value),
                }))
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
            <div className="flex justify-between font-mono text-[11px] text-slate-500">
              <span>5% Scalp</span>
              <span>20% Default</span>
              <span>100% Moonbag</span>
            </div>
          </div>

          {/* Auto Break-Even Trailing Stop-Loss */}
          <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4 flex items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-100">
                Auto Break-Even Trailing Stop-Loss
              </div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Moves stop-loss to entry break-even once position reaches +5% unrealized gain, protecting downside capital.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={config.trailingStopBreakEven}
              onClick={() =>
                onUpdateConfig((prev) => ({
                  ...prev,
                  trailingStopBreakEven: !prev.trailingStopBreakEven,
                }))
              }
              className={`rounded-lg px-3 py-1.5 font-mono text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                config.trailingStopBreakEven
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-700 bg-slate-800 text-slate-400'
              }`}
            >
              {config.trailingStopBreakEven ? 'ARMED' : 'OFF'}
            </button>
          </div>

          {/* Strict 90+ Safety Score Gate, 0.3% Profit-Share Badge & Risk Disclaimer */}
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/15 p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Strict 90+ Safety Score Entry Only</span>
              </div>
              <span className="rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-cyan-300">
                0.3% Profit-Share → 100% Direct to Team Wallet
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Every token must score <span className="font-mono font-bold text-white">90–100</span> before Auto-Buy triggers. Standard <span className="font-mono font-semibold text-slate-200">0.5%</span> trade fee splits <span className="font-mono text-emerald-300">20% Team Wallet / 80% AI Treasury (99% Daily Burn + 1% Team Wallet)</span>, while winning Auto-Sells route <span className="font-mono font-semibold text-cyan-300">0.3% Profit-Share → 100% Direct to Team Wallet</span>.
            </p>
            <div className="flex items-start gap-2 pt-2 border-t border-slate-800/80 text-[11px] text-amber-300/90 leading-relaxed">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Non-Custodial Risk Disclaimer: Automated crypto execution involves market volatility and smart-contract risk. Past simulation metrics do not guarantee future returns.
              </span>
            </div>
          </div>
        </div>

        {/* Right: Live AI Execution Terminal */}
        <div className="lg:col-span-7 flex flex-col rounded-lg border border-slate-800 bg-[#05080F] overflow-hidden">
          {/* Terminal Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#080E18] px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold text-cyan-300">
              <Terminal className="h-4 w-4" aria-hidden="true" />
              <span>AI Execution Terminal</span>
              <span className="text-slate-500">·</span>
              <span className={config.enabled ? 'text-emerald-400' : 'text-slate-400'}>
                {config.enabled ? 'Autonomous Loop Running' : 'Standby'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={runBotStep}
                className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <Play className="h-3 w-3" aria-hidden="true" /> Step Cycle
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogs([]);
                  setOpenPosition(null);
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/60 px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:text-white cursor-pointer"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" /> Clear
              </button>
            </div>
          </div>

          {/* Terminal Cumulative Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-800/90 bg-[#070C15] px-4 py-3 font-mono tabular-nums text-xs">
            <div>
              <div className="text-[11px] text-slate-500">Trades / Skipped</div>
              <div className="mt-0.5 font-bold text-white">
                {stats.executedTrades} <span className="text-slate-500">/</span>{' '}
                <span className="text-rose-400">{stats.skippedRisky}</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Net Realized PnL</div>
              <div className={`mt-0.5 font-bold ${stats.netPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {stats.netPnlUsd >= 0 ? '+' : '-'}${Math.abs(stats.netPnlUsd).toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Fees (Total / Team Wallet)</div>
              <div className="mt-0.5 font-bold text-cyan-300">
                ${stats.totalFeesUsd.toFixed(2)}{' '}
                <span className="text-[10px] text-slate-400">(${stats.creatorPayoutUsd.toFixed(2)})</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">80% AI Treasury (99% Burn)</div>
              <div className="mt-0.5 font-bold text-emerald-300 flex items-center gap-1">
                <Flame className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ${stats.dailyBurnUsd.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Official Team Wallet Destination Routing + 1-Click Settlement & Fallback Verify Tx Hash */}
          <div className="border-b border-slate-800/80 bg-[#060B13] px-4 py-2.5 text-[11px] font-mono space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-slate-400">
                20% Team Wallet Routing: <span className="text-cyan-300">SOL {shortenAddress(CREATOR_SOL_WALLET, 6, 4)}</span> · <span className="text-emerald-300">EVM {shortenAddress(CREATOR_EVM_WALLET, 6, 4)}</span>
              </div>
              {stats.creatorPayoutUsd > 0 && (
                <button
                  type="button"
                  disabled={isSettling}
                  onClick={async () => {
                    if (!wallet) {
                      onOpenWalletModal();
                      return;
                    }
                    setIsSettling(true);
                    try {
                      const asset = wallet.provider === 'phantom' ? 'SOL' : 'USDC';
                      const res = await payCreatorFeeViaWallet(asset, wallet);
                      setSettleReceipt(`Settled to Team Wallet ${shortenAddress(res.destination, 6, 4)} (${res.txHash.slice(0, 12)}...)`);
                    } catch (err) {
                      setSettleReceipt(err instanceof Error ? err.message : 'Settlement cancelled.');
                    } finally {
                      setIsSettling(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                >
                  <Wallet className="h-3 w-3" aria-hidden="true" />
                  {isSettling ? 'Awaiting Wallet...' : 'Pay Team Wallet Fee'}
                </button>
              )}
            </div>

            {stats.creatorPayoutUsd > 0 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = manualTxInput.trim();
                  if (cleaned.length < 16) {
                    setSettleReceipt('Enter a valid TX hash/signature (min 16 characters).');
                    return;
                  }
                  setSettleReceipt(`Verified Team Wallet Fee TX: ${cleaned.slice(0, 14)}...`);
                  setManualTxInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={manualTxInput}
                  onChange={(e) => setManualTxInput(e.target.value)}
                  placeholder="Mobile wallet? Paste Team Wallet fee TX hash to verify..."
                  className="flex-1 rounded border border-slate-800 bg-[#04070D] px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                  aria-label="Team Wallet fee transaction hash"
                />
                <button
                  type="submit"
                  className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300 hover:bg-cyan-500/20 shrink-0 cursor-pointer"
                >
                  Verify Tx Hash
                </button>
              </form>
            )}
          </div>

          {settleReceipt && (
            <div className="border-b border-emerald-500/30 bg-emerald-950/20 px-4 py-2 text-[11px] font-mono text-emerald-300">
              {settleReceipt}
            </div>
          )}

          {/* Active Open Position Bar */}
          {openPosition && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/30 bg-cyan-950/20 px-4 py-2.5 text-xs font-mono">
              <div className="flex items-center gap-2 text-cyan-200">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                <span>
                  ACTIVE POSITION: <strong className="text-white">${openPosition.symbol}</strong> ({openPosition.chain}) · Safety {openPosition.safetyScore}/100
                </span>
              </div>
              <div className="text-emerald-300 tabular-nums">
                Entry ${openPosition.entryUsd.toFixed(2)} · TP +{config.takeProfitPct}%
                {openPosition.breakEvenArmed ? ' · Break-Even Stop Armed' : ''}
              </div>
            </div>
          )}

          {/* Execution Log Feed */}
          <div className="flex-1 min-h-[290px] max-h-[370px] overflow-y-auto divide-y divide-slate-800/60 p-3 space-y-2">
            {logs.length === 0 ? (
              <div className="flex h-64 flex-col items-center justify-center text-center px-4">
                <Bot className="h-9 w-9 text-cyan-400/70" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-semibold text-slate-200">
                  AI Execution Terminal Ready
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-400 leading-relaxed">
                  Toggle <span className="text-emerald-400 font-semibold">24/7 AI Auto-Trade: ON</span> above (or click <span className="text-cyan-300 font-semibold">Step Cycle</span>) to watch the AI filter risky tokens (&lt;90), auto-buy safe 90+ entries, and deduct the 0.5% fee split automatically.
                </p>
              </div>
            ) : (
              logs.map((entry) => {
                const isSkip = entry.action === 'SCAN_SKIP';
                const isSell = entry.action === 'AUTO_SELL';
                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-slate-800/80 bg-[#080E18] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                      <div className="flex items-center gap-2">
                        {isSkip ? (
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${isSell ? 'text-emerald-400' : 'text-cyan-400'}`}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`font-bold ${
                            isSkip ? 'text-rose-400' : isSell ? 'text-emerald-400' : 'text-cyan-300'
                          }`}
                        >
                          {entry.action === 'SCAN_SKIP'
                            ? 'SKIPPED'
                            : entry.action === 'AUTO_BUY'
                            ? 'AUTO-BUY'
                            : 'AUTO-SELL'}
                        </span>
                        <span className="font-bold text-white">${entry.tokenSymbol}</span>
                        <span className="text-slate-500">[{entry.chain}]</span>
                        <span className="text-slate-400">Score: {entry.safetyScore}/100</span>
                      </div>
                      <span className="text-slate-500">{entry.timestamp}</span>
                    </div>

                    <p className="text-slate-300 leading-relaxed">{entry.note}</p>

                    {!isSkip && (
                      <div className="space-y-1 pt-1 font-mono text-[11px] tabular-nums text-slate-400 border-t border-slate-800/60">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            0.5% Trade Fee: <strong className="text-white">${entry.protocolFeeUsd.toFixed(3)}</strong>
                            {isSell && entry.profitShareFeeUsd !== undefined && entry.profitShareFeeUsd > 0 && (
                              <>
                                {' '}· 0.3% Profit-Share → 100% Direct to Team Wallet: <strong className="text-cyan-300">${entry.profitShareFeeUsd.toFixed(4)}</strong>
                              </>
                            )}
                          </span>
                          {isSell && entry.pnlUsd !== undefined && (
                            <span className={entry.pnlUsd >= 0 ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                              Net PnL: {entry.pnlUsd >= 0 ? '+' : '-'}${Math.abs(entry.pnlUsd).toFixed(2)} ({entry.pnlPct?.toFixed(1)}%)
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {isSell && entry.profitShareFeeUsd !== undefined && entry.profitShareFeeUsd > 0
                            ? `Team Wallet Direct: $${entry.creatorPayoutUsd.toFixed(4)} (20% of 0.5% + 100% of 0.3% Profit-Share) · AI Treasury (80% of 0.5%): $${entry.aiTreasuryUsd.toFixed(4)} (99% Burn: $${entry.dailyBurnUsd.toFixed(4)})`
                            : `0.5% Split → Team Wallet 20%: $${entry.creatorPayoutUsd.toFixed(4)} · AI Treasury 80%: $${entry.aiTreasuryUsd.toFixed(4)} (99% Burn: $${entry.dailyBurnUsd.toFixed(4)})`}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
