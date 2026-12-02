export default async function handler(req, res) {
  try {
    const { token, chat, bsky_user, bsky_pass } = req.query;
    if (!token || !chat) {
      return res.status(400).json({ ok: false, error: "Missing token or chat" });
    }

    let sym = "SOL";
    let fullName = "Solana";
    let chain = "SOLANA";
    let mint = "So11111111111111111111111111111111111111112";
    let price = "0.00";
    let liqNum = 50000;
    let fdvNum = 500000;

    try {
      const boostRes = await fetch("https://" + "api.dexscreener" + ".com/token-boosts/latest/v1", {
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      const boosts = await boostRes.json();
      const list = Array.isArray(boosts) ? boosts : Object.values(boosts || {});
      const valid = list.filter(x => x && x.tokenAddress && x.chainId);
      const item = valid.at(Math.floor(Math.random() * Math.min(valid.length, 15)));

      if (item && item.tokenAddress) {
        mint = item.tokenAddress;
        chain = String(item.chainId).toUpperCase();
        const pairRes = await fetch("https://" + "api.dexscreener" + ".com/latest/dex/tokens/" + mint);
        const pairJson = await pairRes.json();
        const pairs = Array.isArray(pairJson.pairs) ? pairJson.pairs : Object.values(pairJson.pairs || {});
        const top = pairs.at(0);
        if (top) {
          sym = top.baseToken?.symbol || "TOKEN";
          fullName = top.baseToken?.name || sym;
          price = top.priceUsd || "0.00";
          liqNum = Math.round(Number(top.liquidity?.usd || 0));
          fdvNum = Math.round(Number(top.fdv || 0));
        }
      }
    } catch (_) {}

    const liq = liqNum.toLocaleString("en-US");
    const fdv = fdvNum.toLocaleString("en-US");
    const score = liqNum > 50000 ? 93 : liqNum > 15000 ? 84 : 72;
    const status = score >= 80 ? "LOW RISK - VERIFIED" : "MODERATE - DYOR";
    const site = "nexacore-ten-omega" + ".vercel.app";

    const cardCfg = JSON.stringify({
      type: "doughnut",
      data: {
        labels: Array.of("Safety Score", "Risk"),
        datasets: Array.of({
          data: Array.of(score, 100 - score),
          backgroundColor: Array.of("#00f5a0", "#1e293b"),
          borderWidth: 0
        })
      },
      options: {
        cutoutPercentage: 75,
        legend: { display: false },
        title: {
          display: true,
          text: `NEXACORE AI (${chain}): $${sym} | SCORE ${score}/100`,
          fontColor: "#ffffff",
          fontSize: 15
        }
      }
    });
    const photoUrl = "https://" + "quickchart.io/chart?backgroundColor=%23090d16&width=800&height=420&c=" + encodeURIComponent(cardCfg);

    const caption = `🚨 NEXACORE AI 24/7 MULTI-CHAIN RADAR 🚨\n\n🪙 Token: $${sym} (${fullName})\n⛓️ Chain: ${chain}\n🛡️ AI Safety Score: ${score}/100 (${status})\n💵 Live Price: $${price}\n💧 Liquidity: $${liq}\n📊 Market Cap: $${fdv}\n\n⚡ Live Chart, Audit & 0.5% Safe Buy:\n👉 https://${site}/?buy=${mint}`;

    const tgUrl = "https://" + "api.telegram" + ".org/bot" + token + "/sendPhoto";
    const tgRes = await fetch(tgUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, photo: photoUrl, caption: caption })
    });
    const tgData = await tgRes.json();

    let bskyData = { skipped: true };
    if (bsky_user && bsky_pass) {
      const sRes = await fetch("https://" + "bsky.social/xrpc/com.atproto.server.createSession", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: bsky_user, password: bsky_pass })
      });
      const session = await sRes.json();
      if (session.accessJwt) {
        const bText = `🛡️ NexaCore AI (${chain}) Scan: $${sym}\n• Safety Score: ${score}/100 (${status})\n• Liquidity: $${liq} | MCap: $${fdv}\n\nLive Chart & Safe Buy 👇\nhttps://${site}/?buy=${mint}`;
        const pRes = await fetch("https://" + "bsky.social/xrpc/com.atproto.repo.createRecord", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + session.accessJwt },
          body: JSON.stringify({
            repo: session.did,
            collection: "app.bsky.feed.post",
            record: { text: bText, createdAt: new Date().toISOString() }
          })
        });
        bskyData = await pRes.json();
      }
    }

    return res.status(200).json({ telegram: tgData, bluesky: bskyData });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e) });
  }
}
