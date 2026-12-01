export default async function handler(req, res) {
  try {
    const { token, chat } = req.query;
    if (!token || !chat) {
      return res.status(400).json({ ok: false, error: "Missing token or chat" });
    }

    const dexUrl = "https://" + "api.geckoterminal" + ".com/api/v2/networks/solana/trending_pools";
    const r = await fetch(dexUrl, {
      headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" }
    });
    const raw = await r.json();
    const pools = raw.data || [];
    const picked = pools.at(Math.floor(Math.random() * pools.length));

    const attr = picked?.attributes || {};
    const btId = picked?.relationships?.base_token?.data?.id || "";
    const mint = btId.replace("solana_", "");
    const fullName = attr.name || "Solana Token / SOL";
    const sym = fullName.split("/").at(0).trim();
    const price = attr.base_token_price_usd || "0";
    const liq = Math.round(Number(attr.reserve_in_usd || 0)).toLocaleString("en-US");
    const fdv = Math.round(Number(attr.fdv_usd || 0)).toLocaleString("en-US");

    const site = "nexacore-ten-omega" + ".vercel.app";
    const msg = `🚨 NEXACORE AI 24/7 LIVE RADAR 🚨\n\n🪙 Token: $${sym} (${fullName})\n⛓️ Chain: SOLANA\n💵 Live Price: $${price}\n💧 Liquidity: $${liq}\n📊 Market Cap: $${fdv}\n\n⚡ Check 0-100 Safety Score & 1-Click Safe Buy:\n👉 https://${site}/?buy=${mint}`;

    const tgUrl = "https://" + "api.telegram" + ".org/bot" + token + "/sendMessage";
    const tgRes = await fetch(tgUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: msg })
    });
    const tgData = await tgRes.json();
    return res.status(200).json(tgData);
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e) });
  }
}
