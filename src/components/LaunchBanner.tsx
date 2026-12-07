import { ExternalLink, Flame, Rocket, Send } from 'lucide-react';
import { useEffect, useState } from 'react';

interface LaunchBannerProps {
  onBuyNxcClick: () => void;
}

// December 7, 2026 00:00:00 UTC
const LAUNCH_TARGET_MS = Date.UTC(2026, 11, 7, 0, 0, 0);

interface CountdownState {
  isLive: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function getCountdownState(nowMs: number): CountdownState {
  const diff = LAUNCH_TARGET_MS - nowMs;
  if (diff <= 0) {
    return { isLive: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { isLive: false, days, hours, minutes, seconds };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export default function LaunchBanner({ onBuyNxcClick }: LaunchBannerProps) {
  const [countdown, setCountdown] = useState<CountdownState>(() =>
    getCountdownState(Date.now())
  );

  useEffect(() => {
    const tick = () => setCountdown(getCountdownState(Date.now()));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);

  if (countdown.isLive) {
    return (
      <div className="border-b border-emerald-500/40 bg-gradient-to-r from-[#07181E] via-[#0B1F26] to-[#07181E] shadow-[0_0_28px_rgba(16,185,129,0.22)]">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-emerald-100">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/20 text-emerald-300 shrink-0 shadow-[0_0_12px_rgba(16,185,129,0.35)]">
              <Rocket className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              🚀 $NXC IS LIVE ON METEORA! Free Scans &amp; Charts work immediately · Buy &amp; Hold
              50,000 $NXC to unlock VIP AI Auto-Bot
            </span>
          </div>

          <button
            type="button"
            onClick={onBuyNxcClick}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 px-4 py-2 text-xs sm:text-sm font-extrabold text-slate-950 shadow-[0_0_20px_rgba(16,185,129,0.4)] hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buy $NXC Now
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-cyan-500/40 bg-gradient-to-r from-[#07111F] via-[#0B192B] to-[#07111F] shadow-[0_0_28px_rgba(6,182,212,0.18)]">
      <div className="mx-auto flex max-w-[1080px] flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between sm:px-6">
        <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm font-bold text-cyan-100">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-cyan-400/50 bg-cyan-500/15 text-cyan-300 shrink-0 shadow-[0_0_12px_rgba(6,182,212,0.35)]">
            <Flame className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="leading-snug">
            🔥 $NXC Official Meteora Launch: December 7, 2026 —{' '}
            <strong className="text-emerald-300">Free Scans &amp; Charts work immediately</strong> ·
            Hold 50,000 $NXC for VIP AI Auto-Bot
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Live Countdown Timer */}
          <div
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-[#06090F]/90 px-3 py-1.5 font-mono text-xs font-extrabold tabular-nums text-white shadow-[0_0_14px_rgba(6,182,212,0.2)]"
            aria-label="Countdown to December 7 Meteora Launch"
          >
            <span className="text-cyan-300">{pad2(countdown.days)}d</span>
            <span className="text-slate-500">:</span>
            <span className="text-cyan-300">{pad2(countdown.hours)}h</span>
            <span className="text-slate-500">:</span>
            <span className="text-emerald-300">{pad2(countdown.minutes)}m</span>
            <span className="text-slate-500">:</span>
            <span className="text-emerald-300">{pad2(countdown.seconds)}s</span>
          </div>

          {/* Join Telegram Button */}
          <a
            href="https://t.me/NexaCoreAlerts"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-[0_0_18px_rgba(6,182,212,0.35)] hover:brightness-110 transition-all whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Join Telegram</span>
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}
