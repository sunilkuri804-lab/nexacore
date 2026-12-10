import { ExternalLink, Rocket } from 'lucide-react';
import {
  NXC_DEXSCREENER_URL,
  NXC_JUPITER_SWAP_URL,
  NXC_LIVE_STATUS_TEXT,
  NXC_TOKEN_ADDRESS,
} from '../data/nexacoreData';
import { logUserActivity } from '../utils/activityLogger';

interface LaunchBannerProps {
  onBuyNxcClick?: () => void;
}

export default function LaunchBanner({ onBuyNxcClick }: LaunchBannerProps) {
  return (
    <div className="border-b border-emerald-500/40 bg-gradient-to-r from-[#07181E] via-[#0B1F26] to-[#07181E] shadow-[0_0_28px_rgba(16,185,129,0.18)]">
      <div className="mx-auto flex max-w-[1080px] flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm font-bold text-emerald-100">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/20 text-emerald-300 shrink-0 shadow-[0_0_12px_rgba(16,185,129,0.35)]">
            <Rocket className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="leading-snug">
            <span className="font-mono text-emerald-300 font-extrabold">
              $NXC · {NXC_LIVE_STATUS_TEXT}
            </span>
            <span className="block text-[11px] sm:inline sm:ml-2 sm:text-xs font-medium text-slate-300">
              Free Scans &amp; Charts active · Hold 50,000 $NXC for VIP AI Auto-Bot
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={NXC_DEXSCREENER_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              logUserActivity('Buy $NXC Clicked', {
                source: 'header_banner',
                target: 'dexscreener',
                token: 'NXC',
                address: NXC_TOKEN_ADDRESS,
              })
            }
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <span>Buy $NXC</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>

          <a
            href={NXC_JUPITER_SWAP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              logUserActivity('Swap on Jupiter Clicked', {
                source: 'header_banner',
                target: 'jupiter',
                token: 'NXC',
                address: NXC_TOKEN_ADDRESS,
              })
            }
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-cyan-400/50 bg-[#06090F] px-3 py-1.5 font-mono text-xs font-bold text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <span>Swap on Jupiter</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
