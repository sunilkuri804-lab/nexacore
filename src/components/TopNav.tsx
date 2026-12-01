import { ShieldCheck, Wallet } from 'lucide-react';
import { ConnectedWallet, ToolTab } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';

interface TopNavProps {
  activeTab: ToolTab;
  onSelectTab: (tab: ToolTab) => void;
  wallet: ConnectedWallet | null;
  onOpenWalletModal: () => void;
  isVipHolder: boolean;
  feeApprovedOnChain: boolean;
}

const NAV_ITEMS: { id: ToolTab; label: string }[] = [
  { id: 'shield', label: 'Scam Shield' },
  { id: 'pnl', label: 'Wallet PnL' },
  { id: 'swap', label: '0.5% Swap' },
  { id: 'burn', label: 'Burn Vault' },
];

export default function TopNav({
  activeTab,
  onSelectTab,
  wallet,
  onOpenWalletModal,
  isVipHolder,
  feeApprovedOnChain,
}: TopNavProps) {
  return (
    <div className="border-b border-slate-800/90 bg-[#080D16]/95 backdrop-blur-md">
      {/* 3-Zone Top Bar Contract */}
      <header className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('shield')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
        >
          <ShieldCheck className="h-6 w-6 text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-xl font-bold tracking-tight text-white">
            NexaCore AI
          </span>
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  isActive
                    ? 'border-cyan-400 text-cyan-300 font-semibold'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action Button + VIP / Fee Approved Badge */}
        <div className="flex items-center gap-2.5 shrink-0">
          {feeApprovedOnChain && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-[11px] font-bold text-emerald-300 whitespace-nowrap">
              ✅ 0.5% Fee Approved
            </span>
          )}
          <button
            type="button"
            onClick={onOpenWalletModal}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              wallet
                ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.25)]'
            }`}
          >
            <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
            {wallet ? (
              <span className="font-mono tabular-nums">
                {shortenAddress(wallet.address, wallet.address.startsWith('0x') ? 5 : 4, 4)}
                {wallet.isVipHolder ? ' · VIP Pro' : ''}
              </span>
            ) : (
              <span>Connect Wallet</span>
            )}
          </button>
        </div>
      </header>

      {/* Tokenomics & Simple Fee Ticker Bar */}
      <div className="border-t border-slate-800/70 bg-[#0B111C]">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-1.5 px-4 py-2 text-xs sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono font-semibold tracking-wider text-cyan-400">
              ALL-CHAIN AI PROTOCOL · $NXC
            </span>
            <span className="hidden sm:inline text-slate-600" aria-hidden="true">|</span>
            <span className="font-mono tabular-nums text-slate-300">
              Total Supply: 500 Cr $NXC (20% Team Wallet Locked 12M / 80% Public)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums text-xs shrink-0">
            {feeApprovedOnChain && (
              <span className="sm:hidden inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                ✅ 0.5% Fee Approved
              </span>
            )}
            <span className="text-emerald-400 font-semibold">
              100% Free Scans • Simple 0.5% Trade Fee
            </span>
            {isVipHolder && wallet && (
              <span className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                VIP $NXC · Auto-Trader Pro
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
