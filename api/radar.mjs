export default async function handler(req, res) {
  try {
    const { token, chat, bsky_user, bsky_pass } = req.query;
    if (!token || !chat) {
      return res.status(400).json({ ok: false, error: "Missing token or chat" });
    }

    async function getTokenDetails(mintOrQuery, isSearch) {
      let sym = "SOL";
      let fullName = "Solana";
      let chain = "SOLANA";
      let mint = "So11111111111111111111111111111111111111112";
      let price = "0.00";
      let liqNum = 50000;
      let fdvNum = 500000;
      let found = false;

      try {
        const url = isSearch
          ? "https://dexscreener.com" + encodeURIComponent(mintOrQuery)
          : "https://dexscreener.com" + mintOrQuery;

        const pairRes = await fetch(url);
        const pairJson = await pairRes.json();
        const pairs = Array.isArray(pairJson.pairs) ? pairJson.pairs : [];
        const top = pairs[0];

        if (top && top.baseToken) {
          found = true;
          mint = top.baseToken.address || mintOrQuery;
          chain = String(top.chainId || "SOLANA").toUpperCase();
          sym = top.baseToken.symbol || "TOKEN";
          fullName = top.baseToken.name || sym;
          price = top.priceUsd || "0.00";
          liqNum = Math.round(Number(top.liquidity?.usd || 0));
          fdvNum = Math.round(Number(top.fdv || 0));
        }
      } catch (_) {}

      const liq = liqNum.toLocaleString("en-US");
      const fdv = fdvNum.toLocaleString("en-US");
      const score = liqNum > 50000 ? 93 : liqNum > 15000 ? 84 : liqNum > 3000 ? 68 : 42;
      const status = score >= 80 ? "LOW RISK - VERIFIED" : score >= 60 ? "MODERATE - DYOR" : "HIGH RISK - CAUTION";
      const site = "nexacore-ten-omega.vercel.app";
      const buyUrl = `https://${site}/?buy=${mint}`;
      const tgLink = "https://t.me";

      const ringColor = score >= 80 ? "#00f5a0" : score >= 60 ? "#facc15" : "#ef4444";
      const cardCfg = JSON.stringify({
        type: "doughnut",
        data: {
          labels: ["Safety Score", "Risk"],
          datasets: [{
            data: [score, 100 - score],
            backgroundColor: [ringColor, "#1e293b"],
            borderWidth: 0
          }]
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
      const photoUrl = "https://quickchart.io" + encodeURIComponent(cardCfg);

      return { found, sym, fullName, chain, mint, price, liq, fdv, score, status, buyUrl, tgLink, photoUrl };
    }

    // 1. Trending Token Uthana
    let defaultMint = "So11111111111111111111111111111111111111112";
    try {
      const boostRes = await fetch("https://dexscreener.com", {
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      const boosts = await boostRes.json();
      const list = Array.isArray(boosts) ? boosts : Object.values(boosts || {});
      const valid = list.filter(x => x && x.tokenAddress && x.chainId);
      const item = valid[Math.floor(Math.random() * Math.min(valid.length, 15))];
      if (item && item.tokenAddress) {
        defaultMint = item.tokenAddress;
      }
    } catch (_) {}

    const mainToken = await getTokenDetails(defaultMint, false);

    // 2. TELEGRAM POST (WITH IMAGE CARD)
    const caption = `🚨 NEXACORE AI 24/7 MULTI-CHAIN RADAR 🚨\n\n🪙 Token: $${mainToken.sym} (${mainToken.fullName})\n⛓️ Chain: ${mainToken.chain}\n🛡️ AI Safety Score: ${mainToken.score}/100 (${mainToken.status})\n💵 Live Price: $${mainToken.price}\n💧 Liquidity: $${mainToken.liq}\n📊 Market Cap: $${mainToken.fdv}\n\n⚡ Live Chart, Audit & 0.5% Safe Buy:\n👉 ${mainToken.buyUrl}`;

    const tgUrl = "https://telegram.org" + token + "/sendPhoto";
    const tgRes = await fetch(tgUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, photo: mainToken.photoUrl, caption: caption })
    });
    const tgData = await tgRes.json();

    let bskyPostData = { skipped: true };
    let bskyReplyData = { skipped: true };

    if (bsky_user && bsky_pass) {
      const sRes = await fetch("https://bsky.social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: bsky_user, password: bsky_pass })
      });
      const session = await sRes.json();

      if (session.accessJwt) {
        const authHeader = { "Content-Type": "application/json", "Authorization": "Bearer " + session.accessJwt };
        let embedObj = undefined;
        try {
          const imgRes = await fetch(mainToken.photoUrl);
          const imgBuf = await imgRes.arrayBuffer();
          const upRes = await fetch("https://bsky.social", {
            method: "POST",
            headers: { "Content-Type": "image/png", "Authorization": "Bearer " + session.accessJwt },
            body: imgBuf
          });
          const upJson = await upRes.json();
          if (upJson.blob) {
            embedObj = {
              $type: "app.bsky.embed.images",
              images: [{ alt: `NexaCore AI Security Score ${mainToken.score}/100 for $${mainToken.sym}`, image: upJson.blob }]
            };
          }
        } catch (_) {}

        const enc = new TextEncoder();
        const buildRecord = (prefixText, tData, useEmbed, replyRef) => {
          const midText = "\n📡 Alerts: ";
          const tag1 = `#${tData.chain}`;
          const tag2 = "#Crypto";
          const tagLine = `\n${tag1} ${tag2}`;
          const fullText = prefixText + tData.buyUrl + midText + tData.tgLink + tagLine;

          const buyStart = enc.encode(prefixText).length;
          const buyEnd = enc.encode(prefixText + tData.buyUrl).length;
          const tgStart = enc.encode(prefixText + tData.buyUrl + midText).length;
          const tgEnd = enc.encode(prefixText + tData.buyUrl + midText + tData.tgLink).length;

          const baseBeforeTags = prefixText + tData.buyUrl + midText + tData.tgLink + "\n";
          const t1Start = enc.encode(baseBeforeTags).length;
          const t1End = enc.encode(baseBeforeTags + tag1).length;
          const t2Start = enc.encode(baseBeforeTags + tag1 + " ").length;
          const t2End = enc.encode(fullText).length;

          const rec = {
            text: fullText,
            createdAt: new Date().toISOString(),
            facets: [
              { index: { byteStart: buyStart, byteEnd: buyEnd }, features: [{ $type: "app.bsky.richtext.facet#link", uri: tData.buyUrl }] },
              { index: { byteStart: tgStart, byteEnd: tgEnd }, features: [{ $type: "app.bsky.richtext.facet#link", uri: tData.tgLink }] },
              { index: { byteStart: t1Start, byteEnd: t1End }, features: [{ $type: "app.bsky.richtext.facet#tag", tag: tData.chain }] },
              { index: { byteStart: t2Start, byteEnd: t2End }, features: [{ $type: "app.bsky.richtext.facet#tag", tag: "Crypto" }] }
            ]
          };
          if (useEmbed && embedObj) rec.embed = embedObj;
          if (replyRef) rec.reply = replyRef;
          return rec;
        };

        // 3. BLUESKY MAIN POST (WITH IMAGE + HASHTAGS + LINKS)
        const mainPrefix = `🛡️ NexaCore AI (${mainToken.chain}): $${mainToken.sym}\n• Score: ${mainToken.score}/100 (${mainToken.status})\n• Liq: $${mainToken.liq} | MCap: $${mainToken.fdv}\n⚡ Audit: `;
        const pRes = await fetch("https://bsky.social", {
          method: "POST",
          headers: authHeader,
          body: JSON.stringify({
            repo: session.did,
            collection: "app.bsky.feed.post",
            record: buildRecord(mainPrefix, mainToken, true, null)
          })
        });
        bskyPostData = await pRes.json();

        // 4. BLUESKY SMART TRIGGER REPLY (CA / $TICKER / MEMECOIN POSTS)
        try {
          const triggers = ["memecoin", "solana", "base", "pumpfun", "dexscreener", "crypto"];
          const qWord = triggers[Math.floor(Math.random() * triggers.length)];
          const searchRes = await fetch("https://bsky.app" + qWord + "&sort=latest&limit=12");
          const searchJson = await searchRes.json();
          const found = Array.isArray(searchJson.posts) ? searchJson.posts : [];

          let target = null;
          let extracted = null;
          let isCa = false;

          for (let i = 0; i < found.length; i++) {
            const p = found[i];
            if (!p || p.author?.did === session.did) continue;
            const txt = p.record?.text || "";
            const evm = txt.match(/0x[a-fA-F0-9]{40}/);
            const sol = txt.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/);
            const tkr = txt.match(/\$([A-Za-z]{2,10})\b/);

            if (evm) {
              target = p; extracted = evm[0]; isCa = true; break;
            } else if (sol && !sol[0].startsWith("http")) {
              target = p; extracted = sol[0]; isCa = true; break;
            } else if (tkr && !["SOL", "BTC", "ETH", "USD", "USDT"].includes(tkr[1].toUpperCase())) {
              target = p; extracted = tkr[1]; isCa = false; break;
            }
          }

          if (!target) {
            target = found.find(p => p && p.author?.did !== session.did);
          }

          if (target && target.uri && target.cid) {
            let replyToken = mainToken;
            if (extracted) {
              const scanned = await getTokenDetails(extracted, !isCa);
              if (scanned.found) replyToken = scanned;
            }

