export const SUPABASE_PLAYERS_URL = (
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
  'https://zztkgwljeiazpkprylvy.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');

const CLIENT_SUPABASE_KEY = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ||
  (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ||
  ''
).trim();

export interface LeaderboardPlayer {
  id: string | number;
  telegram_id?: string | number | null;
  username: string;
  points: number;
}

export interface LeaderboardFetchResult {
  players: LeaderboardPlayer[];
  currentPlayerRank: number | null;
  currentPlayerServerPoints: number | null;
}

function normalizePlayerRow(row: Record<string, unknown>): LeaderboardPlayer {
  const rawUsername =
    typeof row.username === 'string' && row.username.trim().length > 0
      ? row.username.trim()
      : 'Anonymous Node';
  const rawPoints = Number(row.points ?? 0);
  const points = Number.isFinite(rawPoints) && rawPoints >= 0 ? Math.floor(rawPoints) : 0;

  return {
    id: (row.id as string | number | undefined) ?? (row.telegram_id as string | number | undefined) ?? rawUsername,
    telegram_id: (row.telegram_id as string | number | null | undefined) ?? null,
    username: rawUsername,
    points,
  };
}

export async function fetchTopLeaderboard(params: {
  playerId?: string;
  username?: string;
  points?: number;
}): Promise<LeaderboardFetchResult> {
  const playerId = params.playerId?.trim() || '';
  const username = params.username?.trim() || '';
  const localPoints =
    typeof params.points === 'number' && Number.isFinite(params.points)
      ? Math.max(0, Math.floor(params.points))
      : null;

  // 1. Direct Supabase REST query when client anon key is configured
  if (CLIENT_SUPABASE_KEY) {
    const headers: Record<string, string> = {
      apikey: CLIENT_SUPABASE_KEY,
      Authorization: `Bearer ${CLIENT_SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    };

    const topRes = await fetch(
      `${SUPABASE_PLAYERS_URL}/rest/v1/players?select=*&order=points.desc&limit=10`,
      { headers }
    );

    if (!topRes.ok) {
      const errBody = (await topRes.json().catch(() => null)) as { message?: string } | null;
      throw new Error(errBody?.message || `Supabase error (${topRes.status})`);
    }

    const rawRows = (await topRes.json()) as Record<string, unknown>[];
    const players = Array.isArray(rawRows) ? rawRows.map(normalizePlayerRow) : [];

    let currentPlayerRank: number | null = null;
    let currentPlayerServerPoints: number | null = null;

    if (playerId || username) {
      const matchedIdx = players.findIndex((p) => {
        if (playerId && (String(p.id) === playerId || String(p.telegram_id) === playerId)) {
          return true;
        }
        if (username && p.username.toLowerCase() === username.toLowerCase()) {
          return true;
        }
        return false;
      });
      if (matchedIdx >= 0) {
        currentPlayerRank = matchedIdx + 1;
        currentPlayerServerPoints = players[matchedIdx].points;
      }
    }

    const effectivePoints =
      currentPlayerServerPoints !== null ? currentPlayerServerPoints : localPoints;

    if (currentPlayerRank === null && effectivePoints !== null) {
      try {
        const rankRes = await fetch(
          `${SUPABASE_PLAYERS_URL}/rest/v1/players?select=points&points=gt.${effectivePoints}`,
          {
            headers: {
              ...headers,
              Prefer: 'count=exact',
              Range: '0-0',
            },
          }
        );
        const contentRange = rankRes.headers.get('content-range') || '';
        const match = contentRange.match(/\/(\d+)$/);
        if (match) {
          currentPlayerRank = Number(match[1]) + 1;
        }
      } catch {
        // Ignore rank count error cleanly
      }
    }

    return {
      players,
      currentPlayerRank,
      currentPlayerServerPoints,
    };
  }

  // 2. Fallback to serverless proxy /api/leaderboard (uses server SUPABASE_ANON_KEY / SERVICE_ROLE_KEY)
  const search = new URLSearchParams();
  if (playerId) search.set('playerId', playerId);
  if (username) search.set('username', username);
  if (localPoints !== null) search.set('points', String(localPoints));

  const apiRes = await fetch(`/api/leaderboard?${search.toString()}`);
  const contentType = apiRes.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Supabase API key not configured. Set VITE_SUPABASE_ANON_KEY or SUPABASE_ANON_KEY.'
    );
  }

  const data = (await apiRes.json()) as {
    ok?: boolean;
    players?: LeaderboardPlayer[];
    currentPlayerRank?: number | null;
    currentPlayerServerPoints?: number | null;
    error?: string;
  };

  if (!apiRes.ok || !data.ok) {
    throw new Error(data.error || `Failed to load leaderboard (${apiRes.status})`);
  }

  return {
    players: Array.isArray(data.players) ? data.players : [],
    currentPlayerRank:
      typeof data.currentPlayerRank === 'number' ? data.currentPlayerRank : null,
    currentPlayerServerPoints:
      typeof data.currentPlayerServerPoints === 'number'
        ? data.currentPlayerServerPoints
        : null,
  };
}

export async function syncPlayerScoreToSupabase(params: {
  playerId?: string;
  username: string;
  points: number;
}): Promise<void> {
  const points = Math.max(0, Math.floor(params.points));
  const username = params.username.trim() || 'Anonymous Node';
  const playerId = params.playerId?.trim() || '';

  if (CLIENT_SUPABASE_KEY) {
    try {
      const payload = playerId
        ? { id: /^\d+$/.test(playerId) ? Number(playerId) : playerId, username, points }
        : { username, points };
      await fetch(`${SUPABASE_PLAYERS_URL}/rest/v1/players`, {
        method: 'POST',
        headers: {
          apikey: CLIENT_SUPABASE_KEY,
          Authorization: `Bearer ${CLIENT_SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(payload),
      });
    } catch {
      // Never block gameplay on background score sync
    }
    return;
  }

  try {
    await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId, username, points }),
      keepalive: true,
    });
  } catch {
    // Never block gameplay on background score sync
  }
}
