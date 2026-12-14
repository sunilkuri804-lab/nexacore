import {
  ArrowLeft,
  Award,
  Check,
  Copy,
  Crown,
  ExternalLink,
  Gift,
  Loader2,
  Medal,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NXC_DEXSCREENER_URL, NXC_TOKEN_ADDRESS } from '../data/nexacoreData';
import { logUserActivity } from '../utils/activityLogger';
import {
  fetchTopLeaderboard,
  LeaderboardPlayer,
  syncPlayerScoreToSupabase,
} from '../utils/supabaseLeaderboard';

interface TelegramUser {
  id?: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramUser;
    start_param?: string;
  };
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

interface NexaCoreGamePageProps {
  onBackToHome: () => void;
}

interface TapFloatingParticle {
  id: number;
  x: number;
  y: number;
  amount: number;
}

interface PersistedNodeState {
  points: number;
  energy: number;
  maxEnergy: number;
  lastEnergyAt: number;
  totalTaps: number;
  claimedTasks: string[];
  starterBonusClaimed: boolean;
  invitesSent: number;
  soundEnabled: boolean;
}

const STORAGE_KEY = 'nexacore_ai_node_game_v1';
const MAX_ENERGY = 500;
const ENERGY_RECHARGE_PER_SEC = 2;
const TAP_POINT_REWARD = 1;
const TAP_ENERGY_COST = 1;
const STARTER_BONUS_POINTS = 5000;
const INVITE_BONUS_POINTS = 2500;
const MINI_APP_BOT_LINK = 'https://t.me/controller02898964bot/play';

interface SocialTaskItem {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  reward: number;
  accent: 'slate' | 'sky' | 'emerald';
}

const SOCIAL_TASKS: SocialTaskItem[] = [
  {
    id: 'follow_x',
    title: 'Follow NexaCore AI on X',
    subtitle: '@NexaCoreAI_ · Official Announcements',
    url: 'https://x.com/NexaCoreAI_',
    reward: 2000,
    accent: 'slate',
  },
  {
    id: 'join_tg_alerts',
    title: 'Join NexaCore Live Alerts on Telegram',
    subtitle: '@NexaCoreAlerts · Real-Time Token Feed',
    url: 'https://t.me/NexaCoreAlerts',
    reward: 2000,
    accent: 'sky',
  },
  {
    id: 'view_dexscreener',
    title: 'View $NXC Chart on DexScreener',
    subtitle: 'Live Solana Pool & Liquidity Metrics',
    url: NXC_DEXSCREENER_URL,
    reward: 3000,
    accent: 'emerald',
  },
];

function loadInitialGameState(): PersistedNodeState {
  const now = Date.now();
  const defaults: PersistedNodeState = {
    points: 0,
    energy: MAX_ENERGY,
    maxEnergy: MAX_ENERGY,
    lastEnergyAt: now,
    totalTaps: 0,
    claimedTasks: [],
    starterBonusClaimed: false,
    invitesSent: 0,
    soundEnabled: true,
  };

  if (typeof window === 'undefined') return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedNodeState>;

    const savedEnergy =
      typeof parsed.energy === 'number' && Number.isFinite(parsed.energy)
        ? Math.max(0, Math.min(MAX_ENERGY, parsed.energy))
        : MAX_ENERGY;
    const lastAt =
      typeof parsed.lastEnergyAt === 'number' && Number.isFinite(parsed.lastEnergyAt)
        ? parsed.lastEnergyAt
        : now;
    const elapsedSec = Math.max(0, Math.floor((now - lastAt) / 1000));
    const rechargedEnergy = Math.min(
      MAX_ENERGY,
      savedEnergy + elapsedSec * ENERGY_RECHARGE_PER_SEC
    );

    return {
      points:
        typeof parsed.points === 'number' && Number.isFinite(parsed.points) && parsed.points >= 0
          ? Math.floor(parsed.points)
          : 0,
      energy: rechargedEnergy,
      maxEnergy: MAX_ENERGY,
      lastEnergyAt: now,
      totalTaps:
        typeof parsed.totalTaps === 'number' &&
        Number.isFinite(parsed.totalTaps) &&
        parsed.totalTaps >= 0
          ? Math.floor(parsed.totalTaps)
          : 0,
      claimedTasks: Array.isArray(parsed.claimedTasks)
        ? parsed.claimedTasks.filter((t): t is string => typeof t === 'string')
        : [],
      starterBonusClaimed: Boolean(parsed.starterBonusClaimed),
      invitesSent:
        typeof parsed.invitesSent === 'number' &&
        Number.isFinite(parsed.invitesSent) &&
        parsed.invitesSent >= 0
          ? Math.floor(parsed.invitesSent)
          : 0,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
    };
  } catch {
    return defaults;
  }
}

export default function NexaCoreGamePage({ onBackToHome }: NexaCoreGamePageProps) {
  const [gameState, setGameState] = useState<PersistedNodeState>(() => loadInitialGameState());
  const [activeTab, setActiveTab] = useState<'mine' | 'leaderboard' | 'tasks'>('mine');
  const [tgUser, setTgUser] = useState<TelegramUser | null>(null);
  const [isTelegramContext, setIsTelegramContext] = useState(false);
  const [particles, setParticles] = useState<TapFloatingParticle[]>([]);
  const [isPressingTap, setIsPressingTap] = useState(false);
  const [caCopiedToast, setCaCopiedToast] = useState(false);
  const [rewardToast, setRewardToast] = useState<string | null>(null);

  // Supabase Top 10 Global Leaderboard State
  const [leaderboardPlayers, setLeaderboardPlayers] = useState<LeaderboardPlayer[]>([]);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [leaderboardUpdatedAt, setLeaderboardUpdatedAt] = useState<string | null>(null);

  const particleIdRef = useRef(1);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const tapButtonRef = useRef<HTMLButtonElement | null>(null);

  const displayTelegramIdentity = tgUser?.username
    ? `@${tgUser.username}`
    : tgUser?.first_name
    ? `${tgUser.first_name}${tgUser.last_name ? ` ${tgUser.last_name}` : ''}`
    : 'Anonymous Node';

  const playerSyncId = tgUser?.id ? String(tgUser.id) : undefined;

  const refreshLeaderboard = useCallback(
    async (syncFirst = false) => {
      setLeaderboardLoading(true);
      setLeaderboardError(null);
      try {
        if (syncFirst && (playerSyncId || tgUser?.username)) {
          await syncPlayerScoreToSupabase({
            playerId: playerSyncId,
            username: displayTelegramIdentity,
            points: gameState.points,
          });
        }
        const result = await fetchTopLeaderboard({
          playerId: playerSyncId,
          username: displayTelegramIdentity,
          points: gameState.points,
        });
        setLeaderboardPlayers(result.players);
        setPlayerRank(result.currentPlayerRank);
        setLeaderboardUpdatedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      } catch (err) {
        setLeaderboardError(
          err instanceof Error ? err.message : 'Unable to fetch global rankings from Supabase.'
        );
      } finally {
        setLeaderboardLoading(false);
      }
    },
    [displayTelegramIdentity, gameState.points, playerSyncId, tgUser?.username]
  );

  // Initialize Telegram WebApp SDK cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tg = window.Telegram?.WebApp;
    if (tg) {
      setIsTelegramContext(Boolean(tg.initData || tg.initDataUnsafe?.user));
      try {
        tg.ready?.();
        tg.expand?.();
        tg.setHeaderColor?.('#06090F');
        tg.setBackgroundColor?.('#06090F');
      } catch {
        // Ignore outside Telegram
      }
      if (tg.initDataUnsafe?.user) {
        setTgUser(tg.initDataUnsafe.user);
      }
    }

    logUserActivity('Mini-App Opened', {
      route: '/game',
      telegramUser:
        tg?.initDataUnsafe?.user?.username || tg?.initDataUnsafe?.user?.first_name || 'guest',
    });
  }, []);

  // Persist game state to localStorage whenever updated
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(gameState));
    } catch {
      // Ignore quota errors
    }
  }, [gameState]);

  // Passive energy recharge (+2 energy/sec up to 500/500)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setGameState((prev) => {
        if (prev.energy >= prev.maxEnergy) return prev;
        return {
          ...prev,
          energy: Math.min(prev.maxEnergy, prev.energy + ENERGY_RECHARGE_PER_SEC),
          lastEnergyAt: Date.now(),
        };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Load & poll real-time Top 10 Global Leaderboard when Leaderboard tab is active (or on mount)
  useEffect(() => {
    void refreshLeaderboard(activeTab === 'leaderboard');
    if (activeTab !== 'leaderboard') return;
    const pollTimer = window.setInterval(() => {
      void refreshLeaderboard(false);
    }, 15000);
    return () => window.clearInterval(pollTimer);
  }, [activeTab, refreshLeaderboard]);

  // Debounced score sync to Supabase while mining/playing
  useEffect(() => {
    if (!playerSyncId && !tgUser?.username) return;
    const timer = window.setTimeout(() => {
      void syncPlayerScoreToSupabase({
        playerId: playerSyncId,
        username: displayTelegramIdentity,
        points: gameState.points,
      });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [displayTelegramIdentity, gameState.points, playerSyncId, tgUser?.username]);

  // Auto-clear toast banners
  useEffect(() => {
    if (!caCopiedToast) return;
    const timer = window.setTimeout(() => setCaCopiedToast(false), 3000);
    return () => window.clearTimeout(timer);
  }, [caCopiedToast]);

  useEffect(() => {
    if (!rewardToast) return;
    const timer = window.setTimeout(() => setRewardToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [rewardToast]);

  const playCyberTapSound = (pitch: 'tap' | 'reward') => {
    if (!gameState.soundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = pitch === 'tap' ? 'triangle' : 'sine';
      const now = ctx.currentTime;

      if (pitch === 'tap') {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.055);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.065);
      } else {
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(880, now + 0.07);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    } catch {
      // Audio playback skipped cleanly
    }
  };

  const handleMineTap = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (gameState.energy < TAP_ENERGY_COST) {
      setRewardToast('Energy depleted — recharging +2/sec...');
      return;
    }

    setIsPressingTap(true);
    window.setTimeout(() => setIsPressingTap(false), 90);

    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light');
    } catch {
      // Ignore outside Telegram
    }

    playCyberTapSound('tap');

    const rect = tapButtonRef.current?.getBoundingClientRect();
    let x = 110;
    let y = 90;
    if (rect) {
      if (e.clientX > 0 && e.clientY > 0) {
        x = Math.max(36, Math.min(rect.width - 36, e.clientX - rect.left));
        y = Math.max(36, Math.min(rect.height - 36, e.clientY - rect.top));
      } else {
        x = rect.width / 2;
        y = rect.height / 2;
      }
    }

    const nextId = particleIdRef.current++;
    setParticles((prev) => [...prev.slice(-10), { id: nextId, x, y, amount: TAP_POINT_REWARD }]);
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((item) => item.id !== nextId));
    }, 660);

    setGameState((prev) => {
      if (prev.energy < TAP_ENERGY_COST) return prev;
      return {
        ...prev,
        points: prev.points + TAP_POINT_REWARD,
        energy: Math.max(0, prev.energy - TAP_ENERGY_COST),
        lastEnergyAt: Date.now(),
        totalTaps: prev.totalTaps + 1,
      };
    });
  };

  const handleClaimStarterBonus = () => {
    if (gameState.starterBonusClaimed) return;
    try {
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success');
    } catch {
      // Ignore
    }
    playCyberTapSound('reward');
    setGameState((prev) => {
      if (prev.starterBonusClaimed) return prev;
      return {
        ...prev,
        points: prev.points + STARTER_BONUS_POINTS,
        starterBonusClaimed: true,
      };
    });
    setRewardToast(`+${STARTER_BONUS_POINTS.toLocaleString()} Points Starter Bonus Credited!`);
    logUserActivity('Mini-App Starter Bonus Claimed', { reward: STARTER_BONUS_POINTS });
  };

  const handleTaskClick = (task: SocialTaskItem) => {
    if (gameState.claimedTasks.includes(task.id)) return;
    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('medium');
    } catch {
      // Ignore
    }
    playCyberTapSound('reward');
    setGameState((prev) => {
      if (prev.claimedTasks.includes(task.id)) return prev;
      return {
        ...prev,
        points: prev.points + task.reward,
        claimedTasks: [...prev.claimedTasks, task.id],
      };
    });
    setRewardToast(`+${task.reward.toLocaleString()} Points earned for "${task.title}"`);
    logUserActivity('Mini-App Task Completed', { task: task.id, reward: task.reward });
  };

  const handleCopyNxcAddress = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(NXC_TOKEN_ADDRESS);
      } else {
        const ta = document.createElement('textarea');
        ta.value = NXC_TOKEN_ADDRESS;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
    } catch {
      // Still surface toast feedback cleanly
    }

    try {
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success');
    } catch {
      // Ignore
    }
    setCaCopiedToast(true);
    setRewardToast('Copied! $NXC Contract Address copied to clipboard.');
  };

  const referralShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
    MINI_APP_BOT_LINK
  )}&text=${encodeURIComponent(
    'Join NexaCore AI Node and compete on the Global Leaderboard! Play now:'
  )}`;

  const handleInviteFriendClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('medium');
    } catch {
      // Ignore
    }

    playCyberTapSound('reward');
    setGameState((prev) => ({
      ...prev,
      points: prev.points + INVITE_BONUS_POINTS,
      invitesSent: prev.invitesSent + 1,
    }));
    setRewardToast(`+${INVITE_BONUS_POINTS.toLocaleString()} Points Invite Bonus Added!`);
    logUserActivity('Mini-App Invite Friend Clicked', {
      invitesSent: gameState.invitesSent + 1,
      reward: INVITE_BONUS_POINTS,
    });

    const openTg = window.Telegram?.WebApp?.openTelegramLink;
    if (typeof openTg === 'function' && isTelegramContext) {
      e.preventDefault();
      openTg(referralShareUrl);
    }
  };

  const energyPct = Math.max(0, Math.min(100, (gameState.energy / gameState.maxEnergy) * 100));
  const pendingTasksCount =
    SOCIAL_TASKS.filter((t) => !gameState.claimedTasks.includes(t.id)).length +
    (gameState.starterBonusClaimed ? 0 : 1);

  const nodeTier =
    gameState.points >= 25000
      ? 'Tier 3 · Quantum Validator'
      : gameState.points >= 10000
      ? 'Tier 2 · Neural Relay'
      : 'Tier 1 · Genesis Miner';

  const getRankBadgeStyle = (rank: number) => {
    if (rank === 1) {
      return {
        rowClass:
          'border-amber-400/60 bg-gradient-to-r from-amber-500/15 via-[#0B121F] to-[#06090F] shadow-[0_0_24px_rgba(245,158,11,0.16)]',
        badgeClass: 'border-amber-300/70 bg-amber-400/20 text-amber-200',
        label: '#1 · GOLD',
        Icon: Crown,
      };
    }
    if (rank === 2) {
      return {
        rowClass:
          'border-slate-300/45 bg-gradient-to-r from-slate-300/10 via-[#0B121F] to-[#06090F]',
        badgeClass: 'border-slate-300/60 bg-slate-300/15 text-slate-100',
        label: '#2 · SILVER',
        Icon: Medal,
      };
    }
    if (rank === 3) {
      return {
        rowClass:
          'border-orange-400/45 bg-gradient-to-r from-orange-500/10 via-[#0B121F] to-[#06090F]',
        badgeClass: 'border-orange-400/60 bg-orange-500/15 text-orange-200',
        label: '#3 · BRONZE',
        Icon: Award,
      };
    }
    return {
      rowClass: 'border-slate-800 bg-[#06090F]',
      badgeClass: 'border-slate-700 bg-[#0B121F] text-slate-300',
      label: `#${rank}`,
      Icon: null,
    };
  };

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-100 flex flex-col">
      {/* Compact Sticky Mini-App Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#06090F]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onBackToHome();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0B121F] px-3 py-1.5 font-mono text-xs font-bold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Scanner</span>
            </a>

            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-5 w-5 text-cyan-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white truncate">
                NexaCore AI Node
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="font-mono text-xs font-semibold text-cyan-300 truncate max-w-[140px] sm:max-w-[200px]"
              title={
                tgUser
                  ? `Telegram User: ${displayTelegramIdentity}`
                  : 'Open in Telegram Mini App to sync @username'
              }
            >
              {displayTelegramIdentity}
            </span>

            <button
              type="button"
              onClick={() =>
                setGameState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              aria-label={gameState.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-[#0B121F] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {gameState.soundEnabled ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-4 sm:px-6 sm:py-6 space-y-5">
        {/* Global Reward / Copied Toast */}
        {(rewardToast || caCopiedToast) && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-200 shadow-[0_0_24px_rgba(16,185,129,0.2)]"
          >
            <span className="inline-flex items-center gap-2">
              <Check className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>{rewardToast || 'Copied!'}</span>
            </span>
          </div>
        )}

        {/* Top Balance & Energy HUD */}
        <section
          aria-label="Node Balance and Energy"
          className="rounded-2xl border border-slate-800 bg-[#0B121F] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-400">
                <span className="text-cyan-300 font-semibold">$NXC Points Balance</span>
                <span aria-hidden="true">·</span>
                <span>{nodeTier}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums">
                  {gameState.points.toLocaleString()}
                </span>
                <span className="font-mono text-base sm:text-lg font-extrabold text-cyan-400">
                  PTS
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
              <span>
                Global Rank:{' '}
                <strong className="text-amber-300">
                  {playerRank !== null ? `#${playerRank}` : 'Unranked'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Taps: <strong className="text-slate-200">{gameState.totalTaps.toLocaleString()}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Invites: <strong className="text-emerald-300">{gameState.invitesSent}</strong>
              </span>
            </div>
          </div>

          {/* Recharging Energy Bar (500/500) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                <Zap className="h-3.5 w-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <span>
                  Energy: <strong className="text-white">{gameState.energy}</strong> /{' '}
                  {gameState.maxEnergy}
                </span>
              </span>
              <span
                className={
                  gameState.energy === 0
                    ? 'text-amber-300 font-semibold'
                    : gameState.energy < gameState.maxEnergy
                    ? 'text-cyan-300'
                    : 'text-emerald-300'
                }
              >
                {gameState.energy === 0
                  ? 'DEPLETED · +2/s'
                  : gameState.energy < gameState.maxEnergy
                  ? 'RECHARGING · +2/s'
                  : 'FULL · READY'}
              </span>
            </div>
            <div
              className="h-3 w-full overflow-hidden rounded-full border border-slate-800 bg-[#06090F]"
              role="progressbar"
              aria-valuenow={gameState.energy}
              aria-valuemin={0}
              aria-valuemax={gameState.maxEnergy}
              aria-label="Node mining energy"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-[width] duration-300 ease-out"
                style={{ width: `${energyPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* 3-Tab Switcher: Mine Node | Leaderboard | Tasks */}
        <div
          role="tablist"
          aria-label="NexaCore AI Node Sections"
          className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-[#0B121F] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mine'}
            onClick={() => setActiveTab('mine')}
            className={`min-h-[44px] rounded-lg px-2 sm:px-4 py-2 font-mono text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              activeTab === 'mine'
                ? 'bg-cyan-500 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Mine Node
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'leaderboard'}
            onClick={() => setActiveTab('leaderboard')}
            className={`min-h-[44px] rounded-lg px-2 sm:px-4 py-2 font-mono text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
              activeTab === 'leaderboard'
                ? 'bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 shadow-sm'
                : 'text-amber-300 hover:text-amber-200'
            }`}
          >
            Leaderboard
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tasks'}
            onClick={() => setActiveTab('tasks')}
            className={`min-h-[44px] rounded-lg px-2 sm:px-4 py-2 font-mono text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              activeTab === 'tasks'
                ? 'bg-emerald-400 text-slate-950 shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Tasks {pendingTasksCount > 0 ? `(${pendingTasksCount})` : '· Done'}
          </button>
        </div>

        {/* TAB 1: MINE NODE */}
        {activeTab === 'mine' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch animate-reveal">
            <section
              aria-label="Tap to Mine $NXC"
              className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 flex flex-col items-center justify-between gap-6"
            >
              <div className="w-full flex items-center justify-between font-mono text-xs text-slate-400">
                <span className="text-cyan-300 font-semibold">Core Tap Reactor</span>
                <span className="tabular-nums">+{TAP_POINT_REWARD} PT / tap</span>
              </div>

              {/* Central Glowing 'MINE $NXC' Button */}
              <div className="relative my-2 flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-full bg-radial from-cyan-500/20 via-emerald-500/10 to-transparent blur-xl"
                />

                <button
                  ref={tapButtonRef}
                  type="button"
                  onClick={handleMineTap}
                  style={{ touchAction: 'manipulation' }}
                  aria-label="Mine $NXC points"
                  className={`relative flex h-56 w-56 sm:h-64 sm:w-64 select-none flex-col items-center justify-center rounded-full border-2 transition-transform duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-cyan-400/60 ${
                    gameState.energy <= 0
                      ? 'border-slate-700 bg-[#06090F] text-slate-500'
                      : isPressingTap
                      ? 'scale-[0.95] border-emerald-300 bg-gradient-to-b from-[#0E2438] via-[#091827] to-[#060D18] shadow-[0_0_52px_rgba(6,182,212,0.5)]'
                      : 'border-cyan-400/80 bg-gradient-to-b from-[#0C2134] via-[#081523] to-[#060B14] shadow-[0_0_40px_rgba(6,182,212,0.34)] hover:border-cyan-300 hover:shadow-[0_0_50px_rgba(16,185,129,0.38)]'
                  }`}
                >
                  <svg
                    className="pointer-events-none absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)]"
                    viewBox="0 0 200 200"
                    aria-hidden="true"
                  >
                    <circle
                      cx="100"
                      cy="100"
                      r="92"
                      fill="none"
                      stroke="rgba(34,211,238,0.28)"
                      strokeWidth="1.5"
                      strokeDasharray="8 6"
                    />
                    <circle
                      cx="100"
                      cy="100"
                      r="76"
                      fill="none"
                      stroke="rgba(16,185,129,0.28)"
                      strokeWidth="1.5"
                    />
                  </svg>

                  <ShieldCheck
                    className={`h-12 w-12 sm:h-14 sm:w-14 mb-2 ${
                      gameState.energy <= 0 ? 'text-slate-600' : 'text-cyan-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                    MINE $NXC
                  </span>
                  <span className="mt-1 font-mono text-xs font-semibold text-emerald-300">
                    {gameState.energy > 0 ? 'TAP TO HARVEST' : 'RECHARGING...'}
                  </span>

                  {particles.map((particle) => (
                    <span
                      key={particle.id}
                      aria-hidden="true"
                      style={{ left: `${particle.x}px`, top: `${particle.y}px` }}
                      className="pointer-events-none absolute font-mono text-lg font-extrabold text-emerald-300 drop-shadow-[0_0_8px_rgba(16,185,129,0.85)] animate-tap-float"
                    >
                      +{particle.amount}
                    </span>
                  ))}
                </button>
              </div>

              <div className="w-full space-y-2.5 border-t border-slate-800/80 pt-4">
                <div className="flex items-center justify-between font-mono text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 text-slate-200 font-semibold">
                    <Users className="h-3.5 w-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                    <span>Climb the Leaderboard Together</span>
                  </span>
                  <span className="text-emerald-300 font-bold tabular-nums">+2,500 Points</span>
                </div>

                <a
                  href={referralShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleInviteFriendClick}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-3 font-mono text-xs sm:text-sm font-extrabold text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.32)] hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                >
                  <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Invite Friend (+2,500 Points)</span>
                </a>
              </div>
            </section>

            {/* Quick Global Leaderboard Snapshot on Mine Tab */}
            <aside className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-amber-300">
                    Top 10 Global Standings
                  </span>
                  <span className="font-mono text-xs font-bold text-cyan-300 tabular-nums">
                    {playerRank !== null ? `Rank #${playerRank}` : 'Live Rankings'}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-2.5">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="text-slate-400">Your Score</span>
                    <strong className="text-white tabular-nums">
                      {gameState.points.toLocaleString()} Points
                    </strong>
                  </div>

                  {leaderboardPlayers.length > 0 ? (
                    <div className="space-y-1.5 border-t border-slate-800/80 pt-2.5">
                      {leaderboardPlayers.slice(0, 3).map((player, index) => (
                        <div
                          key={`${player.id}-${index}`}
                          className="flex items-center justify-between gap-2 font-mono text-xs"
                        >
                          <span className="truncate text-slate-200">
                            <strong className="text-amber-300 mr-1.5">#{index + 1}</strong>
                            {player.username || 'Anonymous Node'}
                          </span>
                          <span className="text-emerald-300 font-bold tabular-nums shrink-0">
                            {player.points.toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Mine points, complete social tasks, and invite friends to climb into the
                      Top 10 Global Leaderboard.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('leaderboard')}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/15 px-4 py-2.5 font-mono text-xs font-extrabold text-amber-200 hover:bg-amber-500/25 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>View Top 10 Leaderboard</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tasks')}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#06090F] px-4 py-2 font-mono text-xs font-bold text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <Gift className="h-4 w-4 text-cyan-300 shrink-0" aria-hidden="true" />
                  <span>Earn Bonus Points via Tasks</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: TOP 10 GLOBAL LEADERBOARD (POWERED BY SUPABASE) */}
        {activeTab === 'leaderboard' && (
          <section
            aria-label="Top 10 Global Leaderboard"
            className="rounded-2xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 space-y-5 animate-reveal"
          >
            {/* Current Player Rank & Points Banner + Refresh Rankings Button */}
            <div className="rounded-xl border border-cyan-500/40 bg-[#06090F] p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-slate-400">
                  <span className="text-cyan-300 font-bold">Your Current Standing</span>
                  <span aria-hidden="true">·</span>
                  <span>{displayTelegramIdentity}</span>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
                  <div>
                    <span className="font-mono text-xs text-slate-400 mr-2">Rank</span>
                    <span className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 tabular-nums">
                      {playerRank !== null ? `#${playerRank}` : 'Unranked'}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-xs text-slate-400 mr-2">Total Points</span>
                    <span className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                      {gameState.points.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={leaderboardLoading}
                  onClick={() => void refreshLeaderboard(true)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 font-mono text-xs font-extrabold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                >
                  <RefreshCw
                    className={`h-4 w-4 shrink-0 ${leaderboardLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{leaderboardLoading ? 'Refreshing...' : 'Refresh Rankings'}</span>
                </button>
                {leaderboardUpdatedAt && (
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    Updated {leaderboardUpdatedAt}
                  </span>
                )}
              </div>
            </div>

            {/* Leaderboard Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shrink-0">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                    Top 10 Global Leaderboard
                  </h2>
                  <p className="text-xs text-slate-400">
                    Real-time standings ordered by total mined &amp; earned points.
                  </p>
                </div>
              </div>
            </div>

            {/* Error State */}
            {leaderboardError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/20 px-4 py-3 text-xs sm:text-sm text-rose-200 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <span>{leaderboardError}</span>
                <button
                  type="button"
                  onClick={() => void refreshLeaderboard(true)}
                  className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-rose-400/50 px-3 py-1 font-mono text-xs font-bold text-rose-100 hover:bg-rose-500/20 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Loading State */}
            {leaderboardLoading && leaderboardPlayers.length === 0 && (
              <div className="space-y-2.5 py-2">
                <div className="inline-flex items-center gap-2 font-mono text-xs text-cyan-300">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Loading Top 10 players...</span>
                </div>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-14 w-full rounded-xl border border-slate-800 bg-[#06090F] animate-pulse"
                  />
                ))}
              </div>
            )}

            {/* Empty State */}
            {!leaderboardLoading && !leaderboardError && leaderboardPlayers.length === 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#06090F] px-4 py-8 text-center space-y-2">
                <Trophy className="h-8 w-8 text-slate-600 mx-auto" aria-hidden="true" />
                <div className="font-display text-base font-bold text-white">
                  No Players Ranked Yet
                </div>
                <p className="text-xs text-slate-400">
                  Start mining points or complete tasks to claim the #1 Gold rank!
                </p>
              </div>
            )}

            {/* Top 10 Players List */}
            {leaderboardPlayers.length > 0 && (
              <div className="space-y-2">
                {leaderboardPlayers.slice(0, 10).map((player, index) => {
                  const rank = index + 1;
                  const style = getRankBadgeStyle(rank);
                  const BadgeIcon = style.Icon;
                  const displayName = player.username.trim() || 'Anonymous Node';
                  const isCurrentUser =
                    (playerSyncId &&
                      (String(player.id) === playerSyncId ||
                        String(player.telegram_id) === playerSyncId)) ||
                    (displayName !== 'Anonymous Node' &&
                      displayName.toLowerCase() === displayTelegramIdentity.toLowerCase());

                  return (
                    <div
                      key={`${player.id}-${rank}`}
                      className={`flex min-h-[58px] items-center justify-between gap-3 rounded-xl border px-3.5 sm:px-4 py-2.5 transition-colors ${
                        style.rowClass
                      } ${isCurrentUser ? 'ring-1 ring-cyan-400/60' : ''}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex min-w-[78px] sm:min-w-[88px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-extrabold tabular-nums shrink-0 ${style.badgeClass}`}
                        >
                          {BadgeIcon && <BadgeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                          <span>{style.label}</span>
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-bold text-white">
                              {displayName}
                            </span>
                            {isCurrentUser && (
                              <span className="font-mono text-[10px] font-extrabold text-cyan-300 shrink-0">
                                (You)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <span className="text-sm sm:text-base font-extrabold text-emerald-300">
                          {player.points.toLocaleString()}
                        </span>
                        <span className="ml-1.5 text-[11px] font-semibold text-slate-400">
                          PTS
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Invite CTA inside Leaderboard to help players climb */}
            <div className="border-t border-slate-800 pt-4">
              <a
                href={referralShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleInviteFriendClick}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-3 font-mono text-xs sm:text-sm font-extrabold text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.3)] hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Invite Friend (+2,500 Points)</span>
              </a>
            </div>
          </section>
        )}

        {/* TAB 3: SOCIAL & TOKEN TASKS */}
        {activeTab === 'tasks' && (
          <section
            aria-label="Social and Token Tasks"
            className="rounded-2xl border border-slate-800 bg-[#0B121F] p-5 sm:p-6 space-y-5 animate-reveal"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  Social &amp; Token Tasks
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Instant points credited as soon as you complete each action to climb the
                  leaderboard.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-emerald-300 shrink-0 tabular-nums">
                +12,000 Points Available
              </span>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              {/* Clickable Social & Chart Tasks */}
              <div className="lg:col-span-7 space-y-2.5">
                {SOCIAL_TASKS.map((task) => {
                  const isDone = gameState.claimedTasks.includes(task.id);
                  const borderHover =
                    task.accent === 'sky'
                      ? 'hover:border-sky-400/60'
                      : task.accent === 'emerald'
                      ? 'hover:border-emerald-400/60'
                      : 'hover:border-cyan-400/60';

                  return (
                    <a
                      key={task.id}
                      href={task.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleTaskClick(task)}
                      className={`flex min-h-[60px] items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        isDone
                          ? 'border-emerald-500/35 bg-emerald-500/10'
                          : `border-slate-800 bg-[#06090F] ${borderHover}`
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{task.title}</div>
                        <div className="font-mono text-[11px] text-slate-400 truncate mt-0.5">
                          {task.subtitle}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono text-xs font-extrabold tabular-nums whitespace-nowrap ${
                            isDone ? 'text-emerald-300' : 'text-cyan-300'
                          }`}
                        >
                          {isDone ? 'Claimed' : `+${task.reward.toLocaleString()} PTS`}
                        </span>
                        {isDone ? (
                          <Check className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
                        ) : (
                          <ExternalLink className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                    </a>
                  );
                })}
              </div>

              {/* Starter Drop + Copy CA + Viral Invite */}
              <div className="lg:col-span-5 space-y-3.5">
                <div className="rounded-xl border border-emerald-500/40 bg-[#06090F] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300 shrink-0">
                      <Gift className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <div className="font-display text-sm font-bold text-white">
                        Instant Node Starter Drop
                      </div>
                      <div className="font-mono text-xs text-emerald-300 font-semibold tabular-nums">
                        +5,000 Instant Points Reward
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={gameState.starterBonusClaimed}
                    onClick={handleClaimStarterBonus}
                    className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-mono text-xs font-extrabold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                      gameState.starterBonusClaimed
                        ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 cursor-default'
                        : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300 active:scale-[0.98] cursor-pointer shadow-[0_0_18px_rgba(16,185,129,0.3)]'
                    }`}
                  >
                    {gameState.starterBonusClaimed ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Claimed +5,000 Points</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Claim +5,000 Points</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Copy $NXC Contract Address Button with 'Copied!' Toast */}
                <div className="rounded-xl border border-slate-800 bg-[#06090F] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                    <span className="text-slate-400">$NXC Solana Contract Address</span>
                    {caCopiedToast && (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Copied!
                      </span>
                    )}
                  </div>

                  <code className="block truncate rounded-lg border border-slate-800 bg-[#0B121F] px-3 py-2 font-mono text-[11px] text-cyan-200 select-all">
                    {NXC_TOKEN_ADDRESS}
                  </code>

                  <button
                    type="button"
                    onClick={() => void handleCopyNxcAddress()}
                    className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-4 py-2 font-mono text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      caCopiedToast
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        : 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                    }`}
                  >
                    {caCopiedToast ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Copy $NXC Contract Address</span>
                      </>
                    )}
                  </button>
                </div>

                <a
                  href={referralShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleInviteFriendClick}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-3 font-mono text-xs font-extrabold text-slate-950 shadow-[0_0_24px_rgba(6,182,212,0.3)] hover:brightness-110 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                >
                  <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Invite Friend (+2,500 Points)</span>
                </a>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
