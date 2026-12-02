import { Flame, Lock, RefreshCw, Shield, ShieldCheck, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CREATOR_EVM_WALLET, CREATOR_SOL_WALLET } from '../data/nexacoreData';
import { ConnectedWallet } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';
import { fetchLiveSolBalance } from '../utils/web3Wallet';

interface BuybackBurnTabProps {
  totalBurnedUsdSession: number;
  wallet: ConnectedWallet | null;
  onConnectPhantom: () => void;
}

export default function BuybackBurnTab({
  totalBurnedUsdSession,
  wallet,
  onConnectPhantom,
}: BuybackBurnTabProps) {
  const [dailyVolumeUsd, setDailyVolumeUsd] = useState(2500000);
  const [solBalance, setSolBalance] = useState<number>(0);
  const [isRefreshingBal, setIsRefreshingBal] = useState(false);

  const loadBalance = async () => {
    if (!wallet || wallet.provider !== 'phantom') {
      setSolBalance(0);
      return;
    }
    setIsRefreshingBal(true);
    try {
      const bal = await fetchLiveSolBalance(wallet.address);
      setSolBalance(bal);
    } finally {
      setIsRefreshingBal(false);
    }
  };

  useEffect(() => {
    void loadBalance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address]);

  const dailyProtocolFees = dailyVolumeUsd * 0.005;
  const dailyTeamWallet = dailyProtocolFees * 0.2;
  const dailyAiTreasury = dailyProtocolFees * 0.8;
  const dailyPermanentBurn = dailyAiTreasury * 0.99;
  const monthlyBurnNxc = Math.round((dailyPermanentBurn * 30) / 0.042);

  const liveTotalBurnedNxc = 18450200 + Math.round(totalBurnedUsdSession / 0.042);

  return (
    <div className="space-y-6">
      {/* Live Wallet Balance Bar (Displayed when Phantom Connected or Quick Connect) */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-mono font-semibold text-cyan-400">
              TOKEN NAME &amp; SYMBOL
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
              $NXC Token Supply &amp; Autonomous Burn Vault
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-400">
              NexaCore AI ($NXC) on Solana · Fixed 1,000,000,000 Supply
            </p>
          </div>

          {wallet ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="rounded-lg border border-slate-800 bg-[#070B13] px-3.5 py-2 font-mono text-xs tabular-nums">
                <div className="text-[10px] text-slate-400">
                  Connected ({shortenAddress(wallet.address, 4, 4)})
                </div>
                <div className="mt-0.5 flex items-center gap-3">
                  <span className="text-emerald-400 font-bold">{solBalance.toFixed(4)} SOL</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-cyan-300 font-bold">
                    {wallet.nxcBalance.toLocaleString()} $NXC
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={isRefreshingBal}
                onClick={() => void loadBalance()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-2.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingBal ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onConnectPhantom}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs sm:text-sm font-bold text-slate-950 hover:bg-cyan-400 cursor-pointer shrink-0 self-start sm:self-center"
            >
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Connect Phantom for Live Balance
            </button>
          )}
        </div>
      </div>

      {/* 4 Core Supply & Burn Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Shield className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Total Supply</span>
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-bold text-white">
            1,000,000,000 $NXC
          </div>
          <div className="mt-0.5 text-xs text-slate-400">NexaCore AI ($NXC) on Solana</div>
        </div>

        <div className="rounded-xl border border-cyan-500/30 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Liquidity Pool &amp; Fair Launch</span>
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-bold text-cyan-300">
            80% (800,000,000)
          </div>
          <div className="mt-0.5 text-xs text-slate-400">800,000,000 $NXC — Burned LP / Locked</div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Lock className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Creator &amp; Dev Allocation</span>
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-bold text-emerald-300">
            20% (200,000,000)
          </div>
          <div className="mt-0.5 text-xs text-slate-400">200,000,000 $NXC — 12-Month Vesting Lock</div>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-[#0B121F] p-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Flame className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Autonomous Daily Burn Engine</span>
          </div>
          <div className="mt-1.5 font-mono text-lg sm:text-xl font-bold tabular-nums text-emerald-400">
            {liveTotalBurnedNxc.toLocaleString()} $NXC
          </div>
          <div className="mt-0.5 text-xs text-slate-400">
            99% of daily buybacks burned on-chain
          </div>
        </div>
      </div>

      {/* Main Split: Token Allocation & Lock Proof + Burn Engine Simulator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              $NXC Allocation &amp; On-Chain Proof
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              Autonomous Daily Burn Engine: 99% of daily protocol buybacks are permanently burned on-chain to enforce strict deflationary supply.
            </p>
          </div>

          <div className="space-y-3.5">
            {[
              {
                label: 'Liquidity Pool & Public Fair Launch (80%)',
                pct: 80,
                amount: '800,000,000 $NXC — Burned LP / Locked',
                color: 'bg-cyan-400',
              },
              {
                label: 'Creator & Development Allocation (20%)',
                pct: 20,
                amount: '200,000,000 $NXC — 12-Month Vesting Lock',
                color: 'bg-emerald-400',
              },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs sm:text-sm">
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

        {/* Burn Engine Simulator */}
        <div className="lg:col-span-6 rounded-xl border border-slate-800/90 bg-[#0B121F] p-5 sm:p-6 space-y-5">
          <div>
            <h3 className="font-display text-xl font-bold text-white">
              Autonomous Daily Burn Simulator
            </h3>
            <p className="mt-1 text-sm text-slate-400">
              80% of every 0.5% protocol fee feeds the AI Treasury, with 99% of daily protocol buybacks permanently burned on-chain.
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
              <div className="text-[11px] text-slate-400">99% Daily Permanent Burn</div>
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
