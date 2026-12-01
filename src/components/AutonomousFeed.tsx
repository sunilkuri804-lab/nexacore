import { ArrowUpRight, Lock, ShieldAlert, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FEED_STREAM_TEMPLATES, INITIAL_LIVE_FEED } from '../data/nexacoreData';
import { Language, LiveFeedItem } from '../types/nexacore';

interface AutonomousFeedProps {
  language: Language;
  onInspectToken: (address: string, chain: string) => void;
}

export default function AutonomousFeed({ language, onInspectToken }: AutonomousFeedProps) {
  const [feedItems, setFeedItems] = useState<LiveFeedItem[]>(INITIAL_LIVE_FEED.slice(0, 3));

  useEffect(() => {
    let pointer = 0;
    const interval = setInterval(() => {
      const template = FEED_STREAM_TEMPLATES[pointer % FEED_STREAM_TEMPLATES.length];
      pointer += 1;
      const newItem: LiveFeedItem = {
        ...template,
        id: `feed-${Date.now()}-${pointer}`,
        timestamp: 'Live',
      };
      setFeedItems((prev) => [newItem, ...prev.slice(0, 2)]);
    }, 8000);

    return () => clearInterval(interval);
  }, []);

  const buildCompactTeaser = (item: LiveFeedItem) => {
    if (item.type === 'opportunity') {
      return language === 'hi'
        ? `WHALE ALERT: ${item.chain} जेम (स्कोर ${item.safetyScore}/100) — जांचने के लिए टैप करें`
        : `WHALE ALERT: High-Momentum ${item.chain} Gem (Score ${item.safetyScore}/100)`;
    }
    return language === 'hi'
      ? `RUG WARNING: ${item.chain} पर संदिग्ध कॉन्ट्रैक्ट (स्कोर ${item.safetyScore}/100)`
      : `RUG WARNING: Suspicious ${item.chain} Contract Detected (Score ${item.safetyScore}/100)`;
  };

  return (
    <section aria-labelledby="autonomous-feed-heading" className="mt-8 border-t border-slate-800/80 pt-5">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 id="autonomous-feed-heading" className="font-display text-sm font-bold text-slate-200">
          24/7 AI Live Scanner Feed
        </h2>
        <span className="font-mono text-[11px] text-slate-500">Top 3 Real-Time Signals</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0B121F] divide-y divide-slate-800/80">
        {feedItems.slice(0, 3).map((item) => {
          const isScam = item.type === 'scam';
          return (
            <div
              key={item.id}
              className="flex flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-800/20 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isScam ? (
                  <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                ) : (
                  <TrendingUp className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                )}
                <span className="text-xs sm:text-sm font-medium text-slate-200 truncate">
                  {buildCompactTeaser(item)}
                </span>
                <span className="hidden md:inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 shrink-0">
                  <Lock className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  <span className="blur-[3px] select-none">{item.contractAddress.slice(0, 10)}</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => onInspectToken(item.contractAddress, item.chain.toLowerCase())}
                className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
              >
                <span>Inspect Free</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
