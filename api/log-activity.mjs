export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    let payload = req.body;
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        payload = {};
      }
    }

    const action =
      typeof payload?.action === 'string' ? payload.action.trim().slice(0, 120) : '';
    if (!action) {
      return res.status(400).json({ ok: false, error: 'Missing action' });
    }

    const rawDetails = payload?.details;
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

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const adminChatId = process.env.ADMIN_CHAT_ID;

    if (!botToken || !adminChatId) {
      return res.status(200).json({ ok: true, skipped: true });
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

    if (!tgRes.ok) {
      const errText = await tgRes.text().catch(() => '');
      return res.status(502).json({ ok: false, error: errText || 'Telegram API error' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected server error',
    });
  }
}
