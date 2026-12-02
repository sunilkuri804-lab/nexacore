import { ShieldCheck, Wallet } from 'lucide-react';
import { ConnectedWallet } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';

interface TopNavProps {
  onSelectHome: () => void;
  wallet: ConnectedWallet | null;
  onConnectWalletClick: () => void;
}

export default function TopNav({
  onSelectHome,
  wallet,
  onConnectWalletClick,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#06090F]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={onSelectHome}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
        >
          <ShieldCheck className="h-6 w-6 text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            NexaCore AI <span className="font-mono text-cyan-400 text-sm">($NXC)</span>
          </span>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0B121F] px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
            Multi-Chain: SOL · ETH · BSC · BASE · BTC
          </span>

          <button
            type="button"
            onClick={onConnectWalletClick}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              wallet
                ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 shadow-[0_0_18px_rgba(6,182,212,0.24)]'
            }`}
          >
            <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
            {wallet ? (
              <span className="font-mono tabular-nums">
                {shortenAddress(wallet.address, 4, 4)}
                {wallet.nxcBalance >= 50000 || wallet.isVipHolder ? ' · VIP' : ''}
              </span>
            ) : (
              <span>Connect Wallet</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
