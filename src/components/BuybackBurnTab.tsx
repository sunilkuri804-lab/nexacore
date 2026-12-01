import { Flame, Lock, Shield } from 'lucide-react';
import { useState } from 'react';

interface BuybackBurnTabProps {
  totalBurnedUsdSession: number;
}

const TOKENOMICS_ALLOCATION = [
  { label: 'Public Market Liquidity & Circulation', pct: 80, amount: '400 Cr $NXC', color: 'bg-cyan-400' },
  { label: 'Team Allocation (Locked 12 Months)', pct: 20, amount: '100 Cr $NXC', color: 'bg-emerald-400' },
];

export default function BuybackBurnTab({ totalBurnedUsdSession }: BuybackBurnTabProps) {
  const [dailyVolumeUsd, setDailyVolumeUsd] = useState(2500000);

  const dailyProtocolFees = dailyVolumeUsd * 0.005; // 0.5% on swaps & auto-trades
  const dailyCreatorWallet = dailyProtocolFees * 0.2; // 20% Creator Wallet
  const dailyAiTreasury = dailyProtocolFees * 0.8; // 80% AI Treasury
  const dailyPermanentBurn = dailyAiTreasury * 0.99; // 99% Permanent Burn
  const dailyCreatorBonus = dailyAiTreasury * 0.01; // 1% Creator Bonus
  const monthlyBurnNxc = Math.round((dailyPermanentBurn * 30) / 0.042);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Supply & Allocation Breakdown */}
      <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-emerald-400">
            <Shield className="h-4 w-4" aria-hidden="true" />
            <span>DEFLATIONARY TOKENOMICS · 500 CR SUPPLY</span>
          </div>
          <h2 className="mt-2 font-display text-xl sm:text-2xl font-bold text-white">
            AI Buyback &amp; Burn Vault
          </h2>
          <p className="mt-1 text-sm text-slate-400 leading-relaxed">
            Fixed cap of 500 Crore (5,000,000,000) $NXC: 80% Public Market and 20% Team Allocation Locked for 12 Months. No community reward inflation—100% value accrues via deflationary burns.
          </p>

          <div className="mt-6 space-y-4">
            {TOKENOMICS_ALLOCATION.map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="text-slate-200 font-medium">{item.label}</span>
                  <span className="font-mono tabular-nums text-slate-300">
                    {item.pct}% · <span className="text-white font-semibold">{item.amount}</span>
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div className={`h-full rounded-full ${item.color}`} style={{ width: `${item.pct}%` }} />
                </div>
              </div>
            ))}
          </div>

          {/* Protocol Fee & Transfer Tax Rules */}
          <div className="mt-6 rounded-lg border border-slate-800 bg-[#070B13] p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Swaps &amp; Auto-Trades Protocol Fee</span>
              <span className="font-mono font-semibold text-white">0.5% (20% Team Wallet / 80% AI Treasury)</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">AI Daily Buyback (from 80% Treasury)</span>
              <span className="font-mono font-semibold text-emerald-400">99% Permanent Burn + 1% Team Wallet</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">$NXC Token Transfer Tax</span>
              <span className="font-mono font-semibold text-cyan-300">0.5% to Team Wallet</span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> Team Supply Lock
              </span>
              <span className="font-mono font-semibold text-emerald-300">100 Cr $NXC Locked 12 Months</span>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-800 pt-5">
          <div>
            <div className="text-xs text-slate-400">Cumulative Permanent Burn</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-400">
              {(18450200 + Math.round(totalBurnedUsdSession / 0.042)).toLocaleString()} $NXC
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Session Burn Contribution</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-cyan-300">
              ${totalBurnedUsdSession.toFixed(2)} USD
            </div>
          </div>
        </div>
      </div>

      {/* Right: Interactive Burn Impact Simulator */}
      <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono font-semibold text-cyan-400">
            <Flame className="h-4 w-4" aria-hidden="true" />
            <span>DAILY BUYBACK &amp; BURN SIMULATOR</span>
          </div>
          <h3 className="mt-2 font-display text-xl font-bold text-white">
            AI Treasury Buyback Calculator
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            100% Free Scans for all traders. Adjust projected daily swap &amp; auto-trade volume to inspect the 20% Team Wallet / 80% AI Treasury split and daily 99% Permanent Burn + 1% Team Wallet.
          </p>

          <div className="mt-6 rounded-lg border border-slate-800 bg-[#070B13] p-4">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <label htmlFor="daily-volume-range">Projected Daily Protocol Volume</label>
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
            <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-500">
              <span>$100K</span>
              <span>$12.5M</span>
              <span>$25M</span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4">
              <div className="text-xs text-slate-400">0.5% Protocol Fee / Day</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                ${dailyProtocolFees.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-1 text-[11px] font-mono text-slate-400">
                20% Team Wallet: ${dailyCreatorWallet.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4">
              <div className="text-xs text-slate-400">80% AI Treasury / Day</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-cyan-300">
                ${dailyAiTreasury.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
              <div className="mt-1 text-[11px] font-mono text-slate-400">
                1% Team Wallet: ${dailyCreatorBonus.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4">
              <div className="text-xs text-slate-400">99% Permanent Burn / Day</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-400">
                ${dailyPermanentBurn.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#070B13] p-4">
              <div className="text-xs text-slate-400">Est. 30-Day $NXC Burned</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-300">
                {monthlyBurnNxc.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
