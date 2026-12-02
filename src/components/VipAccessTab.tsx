import { CheckCircle2, Crown, Flame, ShieldCheck } from 'lucide-react';
import { AutoTradeConfig, ConnectedWallet } from '../types/nexacore';
import AutoTraderBot from './AutoTraderBot';

interface VipAccessTabProps {
  config: AutoTradeConfig;
  onUpdateConfig: (updater: (prev: AutoTradeConfig) => AutoTradeConfig) => void;
  onProtocolBurnRecorded: (burnUsd: number) => void;
  wallet: ConnectedWallet | null;
  isVipHolder: boolean;
  onOpenWalletModal: () => void;
  onSwapNxc: () => void;
}

export default function VipAccessTab({
  config,
  onUpdateConfig,
  onProtocolBurnRecorded,
  wallet,
  isVipHolder,
  onOpenWalletModal,
  onSwapNxc,
}: VipAccessTabProps) {
  return (
    <div className="space-y-6">
      {/* VIP Tiers Card */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-cyan-400">
              <Crown className="h-4 w-4" aria-hidden="true" />
              <span>NEXACORE AI ($NXC) VIP ACCESS</span>
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
              Unlock 24/7 AI Auto-Bot &amp; Whale Radar
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Scans remain 100% Free for all users. Hold 50,000 $NXC or choose a VIP tier to unlock autonomous 24/7 execution.
            </p>
          </div>
          <button
            type="button"
            onClick={onSwapNxc}
            className="rounded-lg bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-slate-950 hover:brightness-110 transition-all cursor-pointer shrink-0"
          >
            ⚡ Buy / Swap $NXC (0.5% Fee)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-[#070B13] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-white">Starter Radar</span>
              <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                FREE
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Unlimited AI Token Scanner, Live DexScreener chart, and 0.5% Jupiter Swap execution.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/45 bg-[#070B13] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-white">Pro AI Shield</span>
              <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-300">
                50,000 $NXC
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Unlocks 24/7 AI Auto-Bot (90+ Safety Gate + Break-Even Trailing Stop) &amp; Smart Whale Radar.
            </p>
          </div>

          <div className="rounded-xl border border-cyan-500/45 bg-[#070B13] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-display font-bold text-white">Institutional VIP</span>
              <span className="rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                WHALE TIER
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Zero-latency Telegram/X ?buy= alert routing &amp; priority Jupiter v1 execution.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-slate-800 pt-4 text-xs font-mono text-slate-300">
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> 100% Non-Custodial Phantom Signing
          </span>
          <span className="inline-flex items-center gap-1.5 text-cyan-300">
            <ShieldCheck className="h-3.5 w-3.5" /> 20% Team Wallet 12-Month Vesting Lock
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300">
            <Flame className="h-3.5 w-3.5" /> 99% Daily $NXC Burn
          </span>
        </div>
      </div>

      {/* 24/7 AI Auto-Trader Bot */}
      <AutoTraderBot
        config={config}
        onUpdateConfig={onUpdateConfig}
        onProtocolBurnRecorded={onProtocolBurnRecorded}
        wallet={wallet}
        isVipHolder={isVipHolder}
        onOpenWalletModal={onOpenWalletModal}
      />
    </div>
  );
}
