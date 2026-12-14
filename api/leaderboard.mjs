const DEFAULT_SUPABASE_URL = 'https://zztkgwljeiazpkprylvy.supabase.co';

function getSupabaseConfig() {
  const url = String(
    process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, '');

  const key = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      ''
  ).trim();

  return { url, key };
}

function normalizePlayerRow(row) {
  const rawName =
    typeof row?.username === 'string' && row.username.trim().length > 0
      ? row.username.trim()
      : 'Anonymous Node';
  const rawPoints = Number(row?.points ?? 0);
  const points = Number.isFinite(rawPoints) && rawPoints >= 0 ? Math.floor(rawPoints) : 0;

  return {
    id: row?.id ?? row?.telegram_id ?? rawName,
    telegram_id: row?.telegram_id ?? null,
    username: rawName,
    points,
  };
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { url, key } = getSupabaseConfig();

  if (!key) {
    return res.status(500).json({
      ok: false,
      error:
        'Missing Supabase API key. Set VITE_SUPABASE_ANON_KEY or SUPABASE_ANON_KEY in environment variables.',
    });
  }

  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };

  if (req.method === 'GET') {
    try {
      const qPointsRaw = Array.isArray(req.query?.points)
        ? req.query.points[0]
        : req.query?.points;
      const qUsernameRaw = Array.isArray(req.query?.username)
        ? req.query.username[0]
        : req.query?.username;
      const qPlayerIdRaw = Array.isArray(req.query?.playerId)
        ? req.query.playerId[0]
        : req.query?.playerId;

      const playerPoints = Number.isFinite(Number(qPointsRaw))
        ? Math.max(0, Math.floor(Number(qPointsRaw)))
        : null;
      const playerUsername =
        typeof qUsernameRaw === 'string' ? qUsernameRaw.trim() : '';
      const playerId = typeof qPlayerIdRaw === 'string' ? qPlayerIdRaw.trim() : '';

      const topUrl = `${url}/rest/v1/players?select=*&order=points.desc&limit=10`;
      const topRes = await fetch(topUrl, { headers });

      if (!topRes.ok) {
        const errPayload = await topRes.json().catch(() => null);
        return res.status(topRes.status).json({
          ok: false,
          error:
            errPayload?.message ||
            errPayload?.hint ||
            `Supabase error (${topRes.status})`,
        });
      }

      const rawRows = await topRes.json();
      const players = Array.isArray(rawRows) ? rawRows.map(normalizePlayerRow) : [];

      let currentPlayerRank = null;
      let currentPlayerServerPoints = null;

      // Try to find exact match in top 10 first or lookup player's server score
      if (playerId || playerUsername) {
        const matchedTopIdx = players.findIndex((p) => {
          if (playerId && (String(p.id) === playerId || String(p.telegram_id) === playerId)) {
            return true;
          }
          if (
            playerUsername &&
            p.username.toLowerCase() === playerUsername.toLowerCase()
          ) {
            return true;
          }
          return false;
        });

        if (matchedTopIdx >= 0) {
          currentPlayerRank = matchedTopIdx + 1;
          currentPlayerServerPoints = players[matchedTopIdx].points;
        }
      }

      // Compute rank via exact count of players with strictly more points
      const effectivePoints =
        currentPlayerServerPoints !== null ? currentPlayerServerPoints : playerPoints;

      if (currentPlayerRank === null && effectivePoints !== null) {
        const rankUrl = `${url}/rest/v1/players?select=points&points=gt.${effectivePoints}`;
        const rankRes = await fetch(rankUrl, {
          headers: {
            ...headers,
            Prefer: 'count=exact',
            Range: '0-0',
          },
        });
        const contentRange = rankRes.headers.get('content-range') || '';
        const match = contentRange.match(/\/(\d+)$/);
        if (match) {
          currentPlayerRank = Number(match[1]) + 1;
        }
      }

      return res.status(200).json({
        ok: true,
        players,
        currentPlayerRank,
        currentPlayerServerPoints,
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to fetch leaderboard',
      });
    }
  }

  if (req.method === 'POST') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = {};
        }
      }

      const username =
        typeof body?.username === 'string' && body.username.trim()
          ? body.username.trim().slice(0, 64)
          : 'Anonymous Node';
      const points = Math.max(0, Math.floor(Number(body?.points ?? 0) || 0));
      const playerId =
        typeof body?.playerId === 'string' || typeof body?.playerId === 'number'
          ? String(body.playerId).trim()
          : '';

      // Try upserting cleanly if playerId is provided; fall back safely if schema differs
      const payload = playerId
        ? { id: /^\d+$/.test(playerId) ? Number(playerId) : playerId, username, points }
        : { username, points };

      const upsertRes = await fetch(`${url}/rest/v1/players`, {
        method: 'POST',
        headers: {
          ...headers,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(payload),
      });

      if (!upsertRes.ok) {
        const errData = await upsertRes.json().catch(() => null);
        return res.status(200).json({
          ok: false,
          synced: false,
          error: errData?.message || `Sync skipped (${upsertRes.status})`,
        });
      }

      const saved = await upsertRes.json().catch(() => null);
      return res.status(200).json({ ok: true, synced: true, player: saved });
    } catch (err) {
      return res.status(200).json({
        ok: false,
        synced: false,
        error: err instanceof Error ? err.message : 'Sync skipped',
      });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
