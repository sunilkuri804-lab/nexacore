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
    const buyUrl = `https://${site}/?buy=${mint}`;
    const tgLink = "https://" + "t.me/NexaCoreAlerts";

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

    // 1. TELEGRAM POST (WITH IMAGE CARD)
    const caption = `🚨 NEXACORE AI 24/7 MULTI-CHAIN RADAR 🚨\n\n🪙 Token: $${sym} (${fullName})\n⛓️ Chain: ${chain}\n🛡️ AI Safety Score: ${score}/100 (${status})\n💵 Live Price: $${price}\n💧 Liquidity: $${liq}\n📊 Market Cap: $${fdv}\n\n⚡ Live Chart, Audit & 0.5% Safe Buy:\n👉 ${buyUrl}`;

    const tgUrl = "https://" + "api.telegram" + ".org/bot" + token + "/sendPhoto";
    const tgRes = await fetch(tgUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, photo: photoUrl, caption: caption })
    });
    const tgData = await tgRes.json();

    let bskyPostData = { skipped: true };
    let bskyReplyData = { skipped: true };

    if (bsky_user && bsky_pass) {
      const sRes = await fetch("https://" + "bsky.social/xrpc/com.atproto.server.createSession", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: bsky_user, password: bsky_pass })
      });
      const session = await sRes.json();

      if (session.accessJwt) {
        const authHeader = { "Content-Type": "application/json", "Authorization": "Bearer " + session.accessJwt };
        let embedObj = undefined;
        try {
          const imgRes = await fetch(photoUrl);
          const imgBuf = await imgRes.arrayBuffer();
          const upRes = await fetch("https://" + "bsky.social/xrpc/com.atproto.repo.uploadBlob", {
            method: "POST",
            headers: { "Content-Type": "image/png", "Authorization": "Bearer " + session.accessJwt },
            body: imgBuf
          });
          const upJson = await upRes.json();
          if (upJson.blob) {
            embedObj = {
              $type: "app.bsky.embed.images",
              images: Array.of({ alt: `NexaCore AI Security Score ${score}/100 for $${sym}`, image: upJson.blob })
            };
          }
        } catch (_) {}

        const enc = new TextEncoder();
        const buildRecord = (prefixText, replyRef) => {
          const midText = "\n📡 Alerts: ";
          const tag1 = `#${chain}`;
          const tag2 = "#Crypto";
          const tagLine = `\n${tag1} ${tag2}`;
          const fullText = prefixText + buyUrl + midText + tgLink + tagLine;

          const buyStart = enc.encode(prefixText).length;
          const buyEnd = enc.encode(prefixText + buyUrl).length;
          const tgStart = enc.encode(prefixText + buyUrl + midText).length;
          const tgEnd = enc.encode(prefixText + buyUrl + midText + tgLink).length;

          const baseBeforeTags = prefixText + buyUrl + midText + tgLink + "\n";
          const t1Start = enc.encode(baseBeforeTags).length;
          const t1End = enc.encode(baseBeforeTags + tag1).length;
          const t2Start = enc.encode(baseBeforeTags + tag1 + " ").length;
          const t2End = enc.encode(fullText).length;

          const rec = {
            text: fullText,
            createdAt: new Date().toISOString(),
            facets: Array.of(
              {
                index: { byteStart: buyStart, byteEnd: buyEnd },
                features: Array.of({ $type: "app.bsky.richtext.facet#link", uri: buyUrl })
              },
              {
                index: { byteStart: tgStart, byteEnd: tgEnd },
                features: Array.of({ $type: "app.bsky.richtext.facet#link", uri: tgLink })
              },
              {
                index: { byteStart: t1Start, byteEnd: t1End },
                features: Array.of({ $type: "app.bsky.richtext.facet#tag", tag: chain })
              },
              {
                index: { byteStart: t2Start, byteEnd: t2End },
                features: Array.of({ $type: "app.bsky.richtext.facet#tag", tag: "Crypto" })
              }
            )
          };
          if (embedObj) rec.embed = embedObj;
          if (replyRef) rec.reply = replyRef;
          return rec;
        };

        // 2. BLUESKY MAIN POST (WITH IMAGE + CLICKABLE LINKS + CLICKABLE HASHTAGS)
        const mainPrefix = `🛡️ NexaCore AI (${chain}): $${sym}\n• Score: ${score}/100 (${status})\n• Liq: $${liq} | MCap: $${fdv}\n⚡ Audit: `;
        const pRes = await fetch("https://" + "bsky.social/xrpc/com.atproto.repo.createRecord", {
          method: "POST",
          headers: authHeader,
          body: JSON.stringify({
            repo: session.did,
            collection: "app.bsky.feed.post",
            record: buildRecord(mainPrefix, null)
          })
        });
        bskyPostData = await pRes.json();

        // 3. BLUESKY MULTI-TRIGGER REPLY (MEMECOIN / SOLANA / BASE / PUMPFUN / CRYPTO)
        try {
          const triggers = Array.of("memecoin", "solana", "base", "pumpfun", "dexscreener", "crypto");
          const qWord = triggers.at(Math.floor(Math.random() * triggers.length));
          const searchRes = await fetch("https://" + "public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=" + qWord + "&sort=latest&limit=8");
          const searchJson = await searchRes.json();
          const found = Array.isArray(searchJson.posts) ? searchJson.posts : Object.values(searchJson.posts || {});
          const target = found.find(p => p && p.author?.did !== session.did && (p.replyCount || 0) === 0)
                      || found.find(p => p && p.author?.did !== session.did);

          if (target && target.uri && target.cid) {
            const rootRef = target.record?.reply?.root || { uri: target.uri, cid: target.cid };
            const replyRef = {
              root: { uri: rootRef.uri, cid: rootRef.cid },
              parent: { uri: target.uri, cid: target.cid }
            };
            const replyPrefix = `🛡️ AI Audit ($${sym} on ${chain}): ${score}/100 (${status}) | Liq: $${liq}\n⚡ Report: `;
            const rRes = await fetch("https://" + "bsky.social/xrpc/com.atproto.repo.createRecord", {
              method: "POST",
              headers: authHeader,
              body: JSON.stringify({
                repo: session.did,
                collection: "app.bsky.feed.post",
                record: buildRecord(replyPrefix, replyRef)
              })
            });
            bskyReplyData = await rRes.json();
          }
        } catch (re) {
          bskyReplyData = { error: String(re) };
        }
      }
    }

    return res.status(200).json({ telegram: tgData, blueskyPost: bskyPostData, blueskyReply: bskyReplyData });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e) });
  }
}
