export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    let rawAction = '';
    let rawDetails = undefined;

    if (req.method === 'GET') {
      const qAction = Array.isArray(req.query?.action) ? req.query.action[0] : req.query?.action;
      const qDetails = Array.isArray(req.query?.details) ? req.query.details[0] : req.query?.details;
      rawAction = typeof qAction === 'string' ? qAction : '';
      if (typeof qDetails === 'string') {
        const trimmedDetails = qDetails.trim();
        if (trimmedDetails.startsWith('{') || trimmedDetails.startsWith('[')) {
          try {
            rawDetails = JSON.parse(trimmedDetails);
          } catch {
            rawDetails = trimmedDetails;
          }
        } else {
          rawDetails = trimmedDetails;
        }
      }
    } else {
      let payload = req.body;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          payload = {};
        }
      }
      rawAction = typeof payload?.action === 'string' ? payload.action : '';
      rawDetails = payload?.details;
    }

    const action = rawAction.trim().slice(0, 120);
    if (!action) {
      return res.status(400).json({ ok: false, error: 'Missing action' });
    }

    let formattedDetails = '';
    if (typeof rawDetails === 'string') {
      formattedDetails = rawDetails.trim().slice(0, 1500);
    } else if (rawDetails && typeof rawDetails === 'object') {
      formattedDetails = Object.entries(rawDetails)
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([key, value]) => `• ${key}: ${String(value)}`)
        .join('\n')
        .slice(0, 1500);
    }

    const botToken = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const adminChatId = String(process.env.ADMIN_CHAT_ID || '').trim();

    if (!botToken || !adminChatId) {
      return res.status(500).json({
        ok: false,
        error: 'Missing TELEGRAM_BOT_TOKEN or ADMIN_CHAT_ID environment variable',
      });
    }

    const timestamp = new Date().toISOString();
    const lines = [
      `📡 NexaCore AI ($NXC) Activity`,
      `Action: ${action}`,
      formattedDetails ? `Details:\n${formattedDetails}` : null,
      `Time: ${timestamp}`,
    ].filter(Boolean);

    const tgUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const tgRes = await fetch(tgUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: adminChatId,
        text: lines.join('\n\n'),
        disable_web_page_preview: true,
      }),
    });

    const data = await tgRes.json().catch(() => null);

    if (!tgRes.ok || !data?.ok) {
      return res.status(tgRes.status || 502).json({
        ok: false,
        telegram: data,
        error: data?.description || 'Telegram API error',
      });
    }

    return res.status(200).json({ ok: true, telegram: data });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
