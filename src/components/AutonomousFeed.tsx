import { ArrowUpRight, Lock, Pause, Play, ShieldAlert, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FEED_STREAM_TEMPLATES, INITIAL_LIVE_FEED } from '../data/nexacoreData';
import { Language, LiveFeedItem } from '../types/nexacore';
import { formatCompactUsd } from '../utils/securityEngine';

interface AutonomousFeedProps {
  language: Language;
  onInspectToken: (address: string, chain: string) => void;
}

export default function AutonomousFeed({ language, onInspectToken }: AutonomousFeedProps) {
  const [feedItems, setFeedItems] = useState<LiveFeedItem[]>(INITIAL_LIVE_FEED);
  const [filter, setFilter] = useState<'all' | 'scam' | 'opportunity'>('all');
  const [isStreaming, setIsStreaming] = useState(true);

  useEffect(() => {
    if (!isStreaming) return;
    let pointer = 0;
    const interval = setInterval(() => {
      const template = FEED_STREAM_TEMPLATES[pointer % FEED_STREAM_TEMPLATES.length];
      pointer += 1;
      const newItem: LiveFeedItem = {
        ...template,
        id: `feed-${Date.now()}-${pointer}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      };
      setFeedItems((prev) => [newItem, ...prev.slice(0, 5)]);
    }, 6500);

    return () => clearInterval(interval);
  }, [isStreaming]);

  const visibleItems =
    filter === 'all' ? feedItems : feedItems.filter((item) => item.type === filter);

  const buildTeaserLine = (item: LiveFeedItem) => {
    if (item.type === 'opportunity') {
      return language === 'hi'
        ? `WHALE ALERT: हाई-मोमेंटम ${item.chain} जेम मिला (स्कोर: ${item.safetyScore}/100) — पूरी रिपोर्ट अनलॉक करने के लिए टैप करें`
        : `WHALE ALERT: High-Momentum ${item.chain} Gem Detected (Score: ${item.safetyScore}/100) — Tap to Unlock Full Report`;
    }
    return language === 'hi'
      ? `RUG WARNING: ${item.chain} पर संदिग्ध कॉन्ट्रैक्ट/हनीपॉट का पता चला — जांचने के लिए टैप करें`
      : `RUG WARNING: Hidden Honeypot / Rug Pattern Detected on ${item.chain} — Tap to Inspect`;
  };

  return (
    <section aria-labelledby="autonomous-feed-heading" className="mt-10 border-t border-slate-800/90 pt-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="autonomous-feed-heading" className="font-display text-xl sm:text-2xl font-bold text-white">
            Autonomous AI 24/7 Live Feed
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Real-time cross-chain alerts scanned 24/7. Tap <span className="text-cyan-300 font-medium">Inspect Free</span> to run a 100% free deep audit in Scam Shield.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0B121F] p-1">
            {[
              { id: 'all', label: 'All Signals' },
              { id: 'scam', label: 'Scam Alerts' },
              { id: 'opportunity', label: 'Profit Opps' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as 'all' | 'scam' | 'opportunity')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsStreaming((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              isStreaming
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-800'
            }`}
          >
            {isStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Live Feed Active
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" /> Resume Feed
              </>
            )}
          </button>
        </div>
      </div>

      {/* Teaser-Locked Feed Rows */}
      <div className="mt-5 overflow-hidden rounded-xl border border-slate-800 bg-[#0B121F] divide-y divide-slate-800/80">
        {visibleItems.map((item) => {
          const isScam = item.type === 'scam';
          return (
            <div
              key={item.id}
              className="flex flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between hover:bg-slate-800/25 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`mt-0.5 rounded-lg p-2 shrink-0 ${
                    isScam ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'
                  }`}
                >
                  {isScam ? (
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-mono font-bold ${isScam ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {isScam ? 'RUG WARNING' : 'WHALE ALERT'}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono text-cyan-400">{item.chain}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono text-slate-500">{item.timestamp}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Contract Masked:
                      <span className="blur-[4px] select-none text-slate-300" aria-hidden="true">
                        {item.contractAddress.slice(0, 18)}
                      </span>
                    </span>
                  </div>

                  {/* High-Curiosity Teaser Headline */}
                  <p className="text-sm font-semibold text-white leading-relaxed">
                    {buildTeaserLine(item)}
                  </p>

                  {/* Blurred Full Audit Details */}
                  <p
                    className="text-xs text-slate-400 blur-[4px] select-none pointer-events-none"
                    aria-hidden="true"
                  >
                    {language === 'hi' ? item.headlineHi : item.headlineEn}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-5 lg:justify-end shrink-0 pt-1 lg:pt-0">
                <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
                  <div>
                    <div className="text-slate-500">Safety</div>
                    <div className={`font-bold ${isScam ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {item.safetyScore}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Liquidity</div>
                    <div className="font-semibold text-slate-200 blur-[3px] select-none" aria-hidden="true">
                      {formatCompactUsd(item.liquidityUsd)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onInspectToken(item.contractAddress, item.chain.toLowerCase())}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Inspect Free</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
