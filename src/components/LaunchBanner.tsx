import { ExternalLink, Gamepad2, Rocket } from 'lucide-react';
import {
  NXC_DEXSCREENER_URL,
  NXC_JUPITER_SWAP_URL,
  NXC_LIVE_STATUS_TEXT,
  NXC_TOKEN_ADDRESS,
} from '../data/nexacoreData';
import { logUserActivity } from '../utils/activityLogger';

interface LaunchBannerProps {
  onBuyNxcClick: () => void;
  onPlayMiniAppClick: () => void;
}

export default function LaunchBanner({
  onBuyNxcClick,
  onPlayMiniAppClick,
}: LaunchBannerProps) {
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
          <button
            type="button"
            onClick={onBuyNxcClick}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.35)] hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            Buy $NXC
          </button>

          <a
            href="/game"
            onClick={(e) => {
              e.preventDefault();
              logUserActivity('Play Mini-App Clicked', { source: 'homepage_banner' });
              onPlayMiniAppClick();
            }}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-cyan-400/80 bg-[#071525] px-3.5 py-1.5 font-mono text-xs font-extrabold text-cyan-200 shadow-[0_0_20px_rgba(6,182,212,0.4)] hover:border-cyan-300 hover:bg-cyan-500/20 hover:text-white active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <Gamepad2 className="h-4 w-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <span>Play $NXC Mini-App</span>
          </a>

          <a
            href={NXC_DEXSCREENER_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              logUserActivity('DexScreener Link Clicked', {
                source: 'header_banner',
                token: 'NXC',
                address: NXC_TOKEN_ADDRESS,
              })
            }
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F]/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors whitespace-nowrap"
          >
            <span>DexScreener</span>
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </a>

          <a
            href={NXC_JUPITER_SWAP_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              logUserActivity('Swap on Jupiter Clicked', {
                source: 'header_banner',
                token: 'NXC',
                address: NXC_TOKEN_ADDRESS,
              })
            }
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-slate-700/80 bg-[#06090F]/80 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200 transition-colors whitespace-nowrap"
          >
            <span>Jupiter</span>
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
