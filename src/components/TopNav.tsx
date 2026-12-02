import { ShieldCheck, Wallet } from 'lucide-react';
import { ConnectedWallet, Language } from '../types/nexacore';
import { shortenAddress } from '../utils/securityEngine';

interface TopNavProps {
  onSelectHome: () => void;
  language: Language;
  onToggleLanguage: (lang: Language) => void;
  wallet: ConnectedWallet | null;
  onConnectPhantomClick: () => void;
}

export default function TopNav({
  onSelectHome,
  language,
  onToggleLanguage,
  wallet,
  onConnectPhantomClick,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#06090F]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        {/* Item 1: NexaCore AI ($NXC) Logo */}
        <button
          type="button"
          onClick={onSelectHome}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-md"
        >
          <ShieldCheck className="h-6 w-6 text-cyan-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
            NexaCore AI <span className="font-mono text-cyan-400 text-sm sm:text-base">($NXC)</span>{' '}
            <span className="font-mono text-xs font-semibold text-slate-400">v2.1</span>
          </span>
        </button>

        {/* Item 2 & 3: EN / हिंदी Toggle + Connect Phantom Button */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="inline-flex rounded-lg border border-slate-800 bg-[#0B121F] p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Language toggle"
          >
            <button
              type="button"
              onClick={() => onToggleLanguage('en')}
              className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer ${
                language === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => onToggleLanguage('hi')}
              className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer ${
                language === 'hi' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              हिंदी
            </button>
          </div>

          <button
            type="button"
            onClick={onConnectPhantomClick}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              wallet
                ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 shadow-[0_0_18px_rgba(6,182,212,0.25)]'
            }`}
          >
            <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
            {wallet ? (
              <span className="font-mono tabular-nums">
                {shortenAddress(wallet.address, wallet.address.startsWith('0x') ? 5 : 4, 4)}
                {wallet.isVipHolder ? ' · VIP' : ''}
              </span>
            ) : (
              <span>Connect Phantom</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
