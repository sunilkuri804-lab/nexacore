import { Flame, Lock, Repeat, Shield, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { CREATOR_EVM_WALLET, CREATOR_SOL_WALLET } from '../data/nexacoreData';
import { shortenAddress } from '../utils/securityEngine';

interface BuybackBurnTabProps {
  totalBurnedUsdSession: number;
}

export default function BuybackBurnTab({ totalBurnedUsdSession }: BuybackBurnTabProps) {
  const [dailyVolumeUsd, setDailyVolumeUsd] = useState(2500000);

  const dailyProtocolFees = dailyVolumeUsd * 0.005;
  const dailyTeamWallet = dailyProtocolFees * 0.2;
  const dailyAiTreasury = dailyProtocolFees * 0.8;
  const dailyPermanentBurn = dailyAiTreasury * 0.99;
  const monthlyBurnNxc = Math.round((dailyPermanentBurn * 30) / 0.042);

  const liveTotalBurnedNxc = 18450200 + Math.round(totalBurnedUsdSession / 0.042);

  return (
    <div className="space-y-6">
      {/* 4 Clean Proof & Tokenomics Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Shield className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Total Fixed Supply</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-white">500 Cr $NXC</div>
          <div className="mt-0.5 text-xs text-slate-400">80% Public (400 Cr) / 20% Team</div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Lock className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>12-Month Team Lock</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-emerald-300">100 Cr (20%)</div>
          <div className="mt-0.5 text-xs text-slate-400">Meteora LP Lock Ready (Dec 7)</div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Repeat className="h-4 w-4 text-sky-400 shrink-0" aria-hidden="true" />
            <span>Transfer &amp; Trade Fee</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold text-cyan-300">0.5% Tax</div>
          <div className="mt-0.5 text-xs text-slate-400">20% Team Wallet / 80% AI Treasury</div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Flame className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>99% Daily Burn Counter</span>
          </div>
          <div className="mt-1.5 font-mono text-xl font-bold tabular-nums text-emerald-400">
            {liveTotalBurnedNxc.toLocaleString()} $NXC
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            Session Burn: ${totalBurnedUsdSession.toFixed(2)} USD
          </div>
        </div>
      </div>

      {/* Main Split: Verified On-Chain Proof + Burn Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              $NXC Tokenomics &amp; Team Lock Proof
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              100% Free Token Scans for all traders. Protocol revenue comes strictly from 0.5% Swap &amp; Auto-Trade fees plus 0.3% Profit-Share on winning Auto-Bot trades.
            </p>
          </div>

          <div className="space-y-3">
            {[
              { label: 'Public Market Liquidity (80%)', pct: 80, amount: '400 Cr $NXC', color: 'bg-cyan-400' },
              { label: 'Team Allocation Locked 12M (20%)', pct: 20, amount: '100 Cr $NXC', color: 'bg-emerald-400' },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-slate-200 font-medium">{item.label}</span>
                  <span className="font-mono font-semibold text-white">{item.amount}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4 space-y-2 text-xs font-mono">
            <div className="flex items-center gap-2 text-emerald-300 font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Official Team Wallet Addresses</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-500">Solana:</span>
              <span className="text-cyan-300 break-all">{shortenAddress(CREATOR_SOL_WALLET, 10, 8)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-300">
              <span className="text-slate-500">EVM:</span>
              <span className="text-emerald-300 break-all">{shortenAddress(CREATOR_EVM_WALLET, 10, 8)}</span>
            </div>
          </div>
        </div>

        {/* Burn Simulator */}
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              99% Daily Burn Simulator
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              80% of every 0.5% fee enters the AI Treasury (99% Daily Permanent Burn + 1% Team Wallet).
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <label htmlFor="daily-volume-range">Daily Protocol Volume</label>
              <span className="font-mono text-base font-bold tabular-nums text-cyan-300">
                ${dailyVolumeUsd.toLocaleString()} / day
              </span>
            </div>
            <input
              id="daily-volume-range"
              type="range"
              min={100000}
              max={25000000}
              step={100000}
              value={dailyVolumeUsd}
              onChange={(e) => setDailyVolumeUsd(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5 font-mono tabular-nums">
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-3.5">
              <div className="text-[11px] text-slate-400">0.5% Protocol Fee / Day</div>
              <div className="mt-1 text-lg font-bold text-white">
                ${dailyProtocolFees.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                20% Team: ${dailyTeamWallet.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-3.5">
              <div className="text-[11px] text-slate-400">99% Daily Burn</div>
              <div className="mt-1 text-lg font-bold text-emerald-400">
                ${dailyPermanentBurn.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                ~{monthlyBurnNxc.toLocaleString()} $NXC / 30d
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
