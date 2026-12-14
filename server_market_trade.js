"use strict";
module.exports.install = function() {
  const g = globalThis;
  if (g.__RPG_MARKET_TRADE_V1__) return;
  g.__RPG_MARKET_TRADE_V1__ = true;

  const fs = require("fs");
  const path = require("path");
  const WS = require("ws");

  // Temporary fail-closed protection: legacy market/trade messages are client-authoritative.
  // Keep transactions disabled until inventory and currency are moved to a server-owned API.
  const ECONOMY_TRANSACTIONS_ENABLED = false;

  const marketFile = path.join(__dirname, "market_data.json");
  let marketState = { listings: [], pendingGold: {} };
  if (fs.existsSync(marketFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(marketFile, "utf8"));
      if (parsed && Array.isArray(parsed.listings)) marketState.listings = parsed.listings;
      if (parsed && parsed.pendingGold) marketState.pendingGold = parsed.pendingGold;
    } catch (e) {}
  }

  function saveMarket() {
    const tmp = marketFile + ".tmp";
    try {
      // Synchronous atomic replace prevents overlapping writes from racing each other.
      fs.writeFileSync(tmp, JSON.stringify(marketState, null, 2), "utf8");
      fs.renameSync(tmp, marketFile);
      return true;
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch (cleanupError) {}
      console.error("[MARKET] Ошибка сохранения рынка:", err.message);
      return false;
    }
  }

  const activeTrades = new Map();
  const playerTradeMap = new Map();

  function getPlayerByWs(ws) {
    if (!g.players) return null;
    for (const p of g.players.values()) {
      if (p.ws === ws) return p;
    }
    return null;
  }

  function sendJson(ws, obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function checkPendingPayout(p) {
    // Pending payouts remain stored; never credit client-side gold from an unverified legacy flow.
    if (!ECONOMY_TRANSACTIONS_ENABLED) return;
    if (!p || !p.name) return;
    const key = p.name.trim().toLowerCase();
    const gold = Number(marketState.pendingGold[key]) || 0;
    if (gold > 0) {
      delete marketState.pendingGold[key];
      saveMarket();
      sendJson(p.ws, { type: "marketPayout", gold });
    }
  }

  function broadcastMarketSync() {
    if (!g.players) return;
    const msg = JSON.stringify({ type: "marketSync", listings: marketState.listings });
    for (const p of g.players.values()) {
      if (p.ws && p.ws.readyState === 1) p.ws.send(msg);
    }
  }

  function cancelPlayerTrade(pid, reason) {
    const tid = playerTradeMap.get(pid);
    if (!tid) return;
    const tr = activeTrades.get(tid);
    activeTrades.delete(tid);
    if (!tr) { playerTradeMap.delete(pid); return; }
    playerTradeMap.delete(tr.p1.id);
    playerTradeMap.delete(tr.p2.id);
    sendJson(tr.p1.ws, { type: "tradeClosed", reason: reason || "Обмен отменён" });
    sendJson(tr.p2.ws, { type: "tradeClosed", reason: reason || "Обмен отменён" });
  }

  function syncTradeState(tr) {
    const payload = {
      type: "tradeState",
      tradeId: tr.id,
      p1: { id: tr.p1.id, name: tr.p1.name, items: tr.offer1.items, gold: tr.offer1.gold, ready: tr.offer1.ready },
      p2: { id: tr.p2.id, name: tr.p2.name, items: tr.offer2.items, gold: tr.offer2.gold, ready: tr.offer2.ready }
    };
    sendJson(tr.p1.ws, payload);
    sendJson(tr.p2.ws, payload);
  }

  function handleMarketTradeMsg(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return false; }
    const p = getPlayerByWs(ws);
    if (!p) return false;

    const economyMessages = new Set([
      "marketList", "marketBuy", "marketCancel",
      "tradeRequest", "tradeRespond", "tradeUpdate", "tradeCancel"
    ]);
    if (!ECONOMY_TRANSACTIONS_ENABLED && economyMessages.has(msg.type)) {
      sendJson(ws, {
        type: "marketError",
        text: "Рынок и обмен временно отключены для защиты предметов и золота. Они вернутся после переноса экономики на сервер."
      });
      return true;
    }

    if (msg.type === "setName") {
      setTimeout(() => checkPendingPayout(p), 500);
      return false;
    }

    if (msg.type === "marketGet") {
      checkPendingPayout(p);
      sendJson(ws, { type: "marketSync", listings: marketState.listings });
      return true;
    }

    if (msg.type === "marketList" && msg.item) {
      const price = Math.max(1, Math.min(999999, Math.floor(Number(msg.price) || 10)));
      if (marketState.listings.length >= 120) {
        sendJson(ws, { type: "marketError", text: "Рынок переполнен (макс. 120 лотов)!" });
        return true;
      }
      const lot = {
        id: "lot_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
        sellerName: p.name,
        sellerKey: p.name.trim().toLowerCase(),
        price: price,
        createdAt: Date.now(),
        item: msg.item
      };
      marketState.listings.unshift(lot);
      saveMarket();
      broadcastMarketSync();
      sendJson(ws, { type: "marketListedOk", lotId: lot.id, itemName: msg.item.name, price });
      return true;
    }

    if (msg.type === "marketBuy" && msg.lotId) {
      const idx = marketState.listings.findIndex(x => x.id === msg.lotId);
      if (idx === -1) {
        sendJson(ws, { type: "marketError", text: "Этот лот уже куплен или снят!" });
        sendJson(ws, { type: "marketSync", listings: marketState.listings });
        return true;
      }
      const lot = marketState.listings[idx];
      if (lot.sellerKey === p.name.trim().toLowerCase()) {
        sendJson(ws, { type: "marketError", text: "Нельзя купить собственный лот!" });
        return true;
      }
      const buyerGold = Math.max(0, Number(msg.buyerGold) || 0);
      if (buyerGold < lot.price) {
        sendJson(ws, { type: "marketError", text: "Недостаточно золота!" });
        return true;
      }

      marketState.listings.splice(idx, 1);

      let sellerOnline = null;
      if (g.players) {
        for (const pl of g.players.values()) {
          if (pl.name && pl.name.trim().toLowerCase() === lot.sellerKey && pl.ws && pl.ws.readyState === 1) {
            sellerOnline = pl;
            break;
          }
        }
      }
      if (sellerOnline) {
        sendJson(sellerOnline.ws, { type: "marketSoldNotice", itemName: lot.item.name, gold: lot.price, buyerName: p.name });
      } else {
        marketState.pendingGold[lot.sellerKey] = (Number(marketState.pendingGold[lot.sellerKey]) || 0) + lot.price;
      }

      saveMarket();
      sendJson(ws, { type: "marketBoughtOk", item: lot.item, price: lot.price });
      broadcastMarketSync();
      return true;
    }

    if (msg.type === "marketCancel" && msg.lotId) {
      const idx = marketState.listings.findIndex(x => x.id === msg.lotId);
      if (idx === -1) return true;
      const lot = marketState.listings[idx];
      if (lot.sellerKey !== p.name.trim().toLowerCase()) return true;
      marketState.listings.splice(idx, 1);
      saveMarket();
      sendJson(ws, { type: "marketCancelledOk", item: lot.item });
      broadcastMarketSync();
      return true;
    }

    if (msg.type === "tradeRequest" && msg.targetId) {
      if (playerTradeMap.has(p.id)) {
        sendJson(ws, { type: "marketError", text: "Вы уже участвуете в обмене!" });
        return true;
      }
      const target = g.players ? g.players.get(msg.targetId) : null;
      if (!target || !target.ws || target.ws.readyState !== 1) {
        sendJson(ws, { type: "marketError", text: "Игрок не в сети!" });
        return true;
      }
      if (playerTradeMap.has(target.id)) {
        sendJson(ws, { type: "marketError", text: "Игрок сейчас занят другим обменом!" });
        return true;
      }
      sendJson(target.ws, { type: "tradeIncoming", fromId: p.id, fromName: p.name });
      return true;
    }

    if (msg.type === "tradeRespond" && msg.fromId) {
      const initiator = g.players ? g.players.get(msg.fromId) : null;
      if (!initiator || !initiator.ws || initiator.ws.readyState !== 1) return true;
      if (!msg.accept) {
        sendJson(initiator.ws, { type: "marketError", text: p.name + " отклонил предложение обмена." });
        return true;
      }
      if (playerTradeMap.has(p.id) || playerTradeMap.has(initiator.id)) return true;

      const tid = "tr_" + Date.now() + "_" + Math.floor(Math.random() * 999);
      const session = {
        id: tid, p1: initiator, p2: p,
        offer1: { items: [], gold: 0, ready: false },
        offer2: { items: [], gold: 0, ready: false }
      };
      activeTrades.set(tid, session);
      playerTradeMap.set(initiator.id, tid);
      playerTradeMap.set(p.id, tid);
      syncTradeState(session);
      return true;
    }

    if (msg.type === "tradeUpdate") {
      const tid = playerTradeMap.get(p.id);
      const tr = tid ? activeTrades.get(tid) : null;
      if (!tr) return true;
      const isP1 = (tr.p1.id === p.id);
      const myOffer = isP1 ? tr.offer1 : tr.offer2;
      const otherOffer = isP1 ? tr.offer2 : tr.offer1;

      if (Array.isArray(msg.items)) {
        myOffer.items = msg.items.slice(0, 6);
        myOffer.ready = false;
        otherOffer.ready = false;
      }
      if (typeof msg.gold === "number") {
        myOffer.gold = Math.max(0, Math.min(999999, Math.floor(msg.gold)));
        myOffer.ready = false;
        otherOffer.ready = false;
      }
      if (typeof msg.ready === "boolean") {
        myOffer.ready = msg.ready;
      }

      if (tr.offer1.ready && tr.offer2.ready) {
        activeTrades.delete(tid);
        playerTradeMap.delete(tr.p1.id);
        playerTradeMap.delete(tr.p2.id);

        sendJson(tr.p1.ws, {
          type: "tradeCompleted", giveItems: tr.offer1.items, giveGold: tr.offer1.gold,
          receiveItems: tr.offer2.items, receiveGold: tr.offer2.gold, partnerName: tr.p2.name
        });
        sendJson(tr.p2.ws, {
          type: "tradeCompleted", giveItems: tr.offer2.items, giveGold: tr.offer2.gold,
          receiveItems: tr.offer1.items, receiveGold: tr.offer1.gold, partnerName: tr.p1.name
        });
      } else {
        syncTradeState(tr);
      }
      return true;
    }

    if (msg.type === "tradeCancel") {
      cancelPlayerTrade(p.id, p.name + " прервал обмен.");
      return true;
    }

    return false;
  }

  const OrigServer = WS.Server;
  function patchedMarketWSS(options) {
    const instance = new OrigServer(options);
    const origOn = instance.on.bind(instance);
    instance.on = function(evt, listener) {
      if (evt === "connection") {
        return origOn(evt, function(ws, req) {
          const origWsOn = ws.on.bind(ws);
          ws.on = function(e, fn) {
            if (e === "message") {
              return origWsOn(e, function(raw, bin) {
                if (!handleMarketTradeMsg(ws, raw)) fn(raw, bin);
              });
            }
            if (e === "close") {
              return origWsOn(e, function(...a) {
                const p = getPlayerByWs(ws);
                if (p) cancelPlayerTrade(p.id, p.name + " вышел из игры.");
                fn(...a);
              });
            }
            return origWsOn(e, fn);
          };
          listener(ws, req);
        });
      }
      return origOn(evt, listener);
    };
    return instance;
  }
  Object.setPrototypeOf(patchedMarketWSS, OrigServer);
  Object.keys(OrigServer).forEach(k => { patchedMarketWSS[k] = OrigServer[k]; });
  WS.Server = patchedMarketWSS;
  console.log("[MARKET] Server Market & P2P Trade module installed.");
};
