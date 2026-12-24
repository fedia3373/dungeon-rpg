"use strict";
module.exports.install = function() {
  const g = globalThis;
  if (g.__RPG_MARKET_TRADE_V1__) return;
  g.__RPG_MARKET_TRADE_V1__ = true;

  const fs = require("fs");
  const path = require("path");
  const WS = require("ws");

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
      fs.writeFileSync(tmp, JSON.stringify(marketState, null, 2), "utf8");
      fs.renameSync(tmp, marketFile);
      return true;
    } catch (err) {
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (_) {}
      return false;
    }
  }

  const activeTrades = new Map();
  const playerTradeMap = new Map();
  const pendingTradeRequests = new Map();
  function getPlayerByWs(ws) {
    if (!g.players) return null;
    for (const p of g.players.values()) if (p.ws === ws) return p;
    return null;
  }
  function sendJson(ws, obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
  function pKey(p) { return String((p && p.name) || "").trim().toLowerCase(); }

  function checkPendingPayout(p) {
    const key = pKey(p), api = g.__RPG_PROFILE_API__;
    if (!key || !api || typeof api.transactMany !== "function") return;
    const gold = Math.max(0, Math.floor(Number(marketState.pendingGold[key]) || 0));
    if (gold <= 0) return;
    const tx = api.transactMany([key], drafts => { drafts[key].gold = Math.max(0, Number(drafts[key].gold) || 0) + gold; });
    if (tx.ok) {
      delete marketState.pendingGold[key]; saveMarket(); api.flushNow();
      sendJson(p.ws, { type: "playerProfile", profile: api.getByName(key) });
      sendJson(p.ws, { type: "marketPayout", gold });
    }
  }

  function broadcastMarketSync() {
    if (!g.players) return;
    for (const p of g.players.values()) sendJson(p.ws, { type: "marketSync", listings: marketState.listings });
  }

  function cancelPlayerTrade(pid, reason) {
    const tid = playerTradeMap.get(pid);
    if (!tid) return;
    const tr = activeTrades.get(tid);
    activeTrades.delete(tid);
    if (!tr) { playerTradeMap.delete(pid); return; }
    playerTradeMap.delete(tr.p1.id); playerTradeMap.delete(tr.p2.id);
    sendJson(tr.p1.ws, { type: "tradeClosed", reason: reason || "Обмен отменён" });
    sendJson(tr.p2.ws, { type: "tradeClosed", reason: reason || "Обмен отменён" });
  }

  function syncTradeState(tr) {
    const p1 = { id: tr.p1.id, name: tr.p1.name, items: tr.offer1.items, gold: tr.offer1.gold, ready: tr.offer1.ready };
    const p2 = { id: tr.p2.id, name: tr.p2.name, items: tr.offer2.items, gold: tr.offer2.gold, ready: tr.offer2.ready };
    sendJson(tr.p1.ws, { type: "tradeState", tradeId: tr.id, p1, p2 });
    sendJson(tr.p2.ws, { type: "tradeState", tradeId: tr.id, p1, p2 });
  }

  function handleMarketTradeMsg(ws, raw) {
    let msg; try { msg = JSON.parse(raw); } catch (e) { return false; }
    const p = getPlayerByWs(ws), api = g.__RPG_PROFILE_API__;
    if (!p || !api || typeof api.transactMany !== "function") return false;

    if (msg.type === "marketGet") { checkPendingPayout(p); sendJson(ws, { type: "marketSync", listings: marketState.listings }); return true; }

    if (msg.type === "marketList" && Number.isInteger(msg.bagIndex)) {
      const key = pKey(p), price = Math.max(1, Math.min(999999, Math.floor(Number(msg.price) || 10)));
      if (marketState.listings.length >= 120) { sendJson(ws, { type: "marketError", text: "Рынок переполнен!" }); return true; }
      let listedItem = null;
      const tx = api.transactMany([key], drafts => {
        const bag = drafts[key].bag || [];
        if (msg.bagIndex < 0 || msg.bagIndex >= bag.length) return false;
        listedItem = JSON.parse(JSON.stringify(bag[msg.bagIndex]));
        bag.splice(msg.bagIndex, 1);
      });
      if (!tx.ok || !listedItem) { sendJson(ws, { type: "marketError", text: "Предмет не найден в рюкзаке!" }); return true; }
      const lot = { id: "lot_" + Date.now() + "_" + Math.floor(Math.random() * 1000), sellerName: p.name, sellerKey: key, price, createdAt: Date.now(), item: listedItem };
      marketState.listings.unshift(lot);
      if (!saveMarket()) {
        marketState.listings.shift();
        api.transactMany([key], drafts => { drafts[key].bag = Array.isArray(drafts[key].bag) ? drafts[key].bag : []; drafts[key].bag.push(JSON.parse(JSON.stringify(listedItem))); });
        api.flushNow();
        sendJson(ws, { type: "marketError", text: "Не удалось сохранить лот. Предмет возвращён в рюкзак." });
        return true;
      }
      api.flushNow();
      sendJson(ws, { type: "playerProfile", profile: api.getByName(key) });
      sendJson(ws, { type: "marketListedOk", lotId: lot.id, itemName: listedItem.name, price });
      broadcastMarketSync(); return true;
    }

    if (msg.type === "marketBuy" && msg.lotId) {
      const idx = marketState.listings.findIndex(x => x.id === msg.lotId);
      if (idx === -1) { sendJson(ws, { type: "marketError", text: "Лот уже куплен!" }); broadcastMarketSync(); return true; }
      const lot = marketState.listings[idx], buyerKey = pKey(p), sellerKey = String(lot.sellerKey || "").toLowerCase();
      if (!sellerKey || sellerKey === buyerKey) { sendJson(ws, { type: "marketError", text: "Нельзя купить свой лот!" }); return true; }
      // Debit buyer and credit seller in one profile transaction.
      const tx = api.transactMany([buyerKey, sellerKey], drafts => {
        const buyer = drafts[buyerKey], seller = drafts[sellerKey];
        buyer.bag = Array.isArray(buyer.bag) ? buyer.bag : [];
        if (buyer.bag.length >= 12 || (Number(buyer.gold) || 0) < lot.price) return false;
        buyer.gold = (Number(buyer.gold) || 0) - lot.price;
        buyer.bag.push(JSON.parse(JSON.stringify(lot.item)));
        seller.gold = (Number(seller.gold) || 0) + lot.price;
      });
      if (!tx.ok) { sendJson(ws, { type: "marketError", text: "Недостаточно золота, нет места или продавец недоступен!" }); return true; }
      marketState.listings.splice(idx, 1);
      if (!saveMarket()) {
        marketState.listings.splice(idx, 0, lot);
        // Compensating transaction restores both profiles if market persistence fails.
        api.transactMany([buyerKey, sellerKey], drafts => {
          const buyer = drafts[buyerKey], seller = drafts[sellerKey];
          buyer.gold = (Number(buyer.gold) || 0) + lot.price;
          const itemIndex = buyer.bag.findIndex(x => JSON.stringify(x) === JSON.stringify(lot.item));
          if (itemIndex >= 0) buyer.bag.splice(itemIndex, 1);
          seller.gold = Math.max(0, (Number(seller.gold) || 0) - lot.price);
        });
        api.flushNow();
        sendJson(ws, { type: "marketError", text: "Не удалось сохранить покупку. Операция отменена." });
        return true;
      }
      api.flushNow();
      sendJson(ws, { type: "playerProfile", profile: api.getByName(buyerKey) });
      sendJson(ws, { type: "marketBoughtOk", item: lot.item, price: lot.price });
      if (g.players) for (const pl of g.players.values()) if (pKey(pl) === sellerKey && pl.ws && pl.ws.readyState === 1) {
        sendJson(pl.ws, { type: "playerProfile", profile: api.getByName(sellerKey) });
        sendJson(pl.ws, { type: "marketSoldNotice", itemName: lot.item.name, gold: lot.price, buyerName: p.name });
      }
      broadcastMarketSync(); return true;
    }
    if (msg.type === "marketCancel" && msg.lotId) {
      const idx = marketState.listings.findIndex(x => x.id === msg.lotId);
      if (idx === -1) return true;
      const lot = marketState.listings[idx], key = pKey(p);
      if (lot.sellerKey !== key) return true;
      const tx = api.transactMany([key], drafts => {
        const bag = drafts[key].bag || [];
        if (bag.length >= 12) return false;
        bag.push(JSON.parse(JSON.stringify(lot.item)));
      });
      if (!tx.ok) { sendJson(ws, { type: "marketError", text: "Освободите место в рюкзаке!" }); return true; }
      marketState.listings.splice(idx, 1);
      if (!saveMarket()) {
        marketState.listings.splice(idx, 0, lot);
        api.transactMany([key], drafts => { const bag = Array.isArray(drafts[key].bag) ? drafts[key].bag : []; const at = bag.findIndex(x => JSON.stringify(x) === JSON.stringify(lot.item)); if (at >= 0) bag.splice(at, 1); });
        api.flushNow();
        sendJson(ws, { type: "marketError", text: "Не удалось сохранить отмену лота. Операция отменена." });
        return true;
      }
      api.flushNow();
      sendJson(ws, { type: "playerProfile", profile: api.getByName(key) });
      sendJson(ws, { type: "marketCancelledOk", item: lot.item });
      broadcastMarketSync(); return true;
    }

    if (msg.type === "tradeRequest" && msg.targetId) {
      if (playerTradeMap.has(p.id)) return true;
      const target = g.players ? g.players.get(msg.targetId) : null;
      if (!target || !target.ws || target.ws.readyState !== 1 || playerTradeMap.has(target.id) ||
          (target.mapId || "default") !== (p.mapId || "default") ||
          Math.max(Math.abs(target.gx - p.gx), Math.abs(target.gy - p.gy)) > 3) return true;
      pendingTradeRequests.set(target.id, { fromId: p.id, expiresAt: Date.now() + 30000 });
      sendJson(target.ws, { type: "tradeIncoming", fromId: p.id, fromName: p.name });
      return true;
    }

    if (msg.type === "tradeRespond" && msg.fromId) {
      const pending = pendingTradeRequests.get(p.id);
      pendingTradeRequests.delete(p.id);
      if (!pending || pending.fromId !== msg.fromId || pending.expiresAt < Date.now()) return true;
      const initiator = g.players ? g.players.get(msg.fromId) : null;
      if (!initiator || !initiator.ws || initiator.ws.readyState !== 1 ||
          (initiator.mapId || "default") !== (p.mapId || "default") ||
          Math.max(Math.abs(initiator.gx - p.gx), Math.abs(initiator.gy - p.gy)) > 3) return true;
      if (!msg.accept) { sendJson(initiator.ws, { type: "marketError", text: p.name + " отклонил обмен." }); return true; }
      if (playerTradeMap.has(p.id) || playerTradeMap.has(initiator.id)) return true;
      const tid = "tr_" + Date.now() + "_" + Math.floor(Math.random() * 999);
      const session = { id: tid, p1: initiator, p2: p, offer1: { indices: [], items: [], gold: 0, ready: false }, offer2: { indices: [], items: [], gold: 0, ready: false } };
      activeTrades.set(tid, session); playerTradeMap.set(initiator.id, tid); playerTradeMap.set(p.id, tid);
      syncTradeState(session); return true;
    }

    if (msg.type === "tradeUpdate") {
      const tid = playerTradeMap.get(p.id), tr = tid ? activeTrades.get(tid) : null;
      if (!tr) return true;
      const isP1 = (tr.p1.id === p.id), myOffer = isP1 ? tr.offer1 : tr.offer2, otherOffer = isP1 ? tr.offer2 : tr.offer1;
      const prof = api.getByName(pKey(p));
      if (!prof) return true;
      if (Array.isArray(msg.bagIndices)) {
        const uniq = Array.from(new Set(msg.bagIndices.map(Number))).filter(i => Number.isInteger(i) && i >= 0 && i < (prof.bag || []).length).slice(0, 6);
        myOffer.indices = uniq; myOffer.items = uniq.map(i => prof.bag[i]);
        myOffer.ready = false; otherOffer.ready = false;
      }
      if (typeof msg.gold === "number") {
        myOffer.gold = Math.max(0, Math.min(Number(prof.gold) || 0, Math.floor(msg.gold)));
        myOffer.ready = false; otherOffer.ready = false;
      }
      if (typeof msg.ready === "boolean") myOffer.ready = msg.ready;

      if (tr.offer1.ready && tr.offer2.ready) {
        const k1 = pKey(tr.p1), k2 = pKey(tr.p2);
        if ((tr.p1.mapId || "default") !== (tr.p2.mapId || "default") || Math.max(Math.abs(tr.p1.gx - tr.p2.gx), Math.abs(tr.p1.gy - tr.p2.gy)) > 3) {
          cancelPlayerTrade(p.id, "Игроки слишком далеко друг от друга."); return true;
        }
        const tx = api.transactMany([k1, k2], drafts => {
          const d1 = drafts[k1], d2 = drafts[k2];
          if ((Number(d1.gold) || 0) < tr.offer1.gold || (Number(d2.gold) || 0) < tr.offer2.gold) return false;
          const items1 = tr.offer1.indices.map(i => d1.bag[i]), items2 = tr.offer2.indices.map(i => d2.bag[i]);
          if (items1.some((x, i) => !x || JSON.stringify(x) !== JSON.stringify(tr.offer1.items[i])) ||
              items2.some((x, i) => !x || JSON.stringify(x) !== JSON.stringify(tr.offer2.items[i]))) return false;
          if (d1.bag.length - items1.length + items2.length > 12 || d2.bag.length - items2.length + items1.length > 12) return false;
          [...tr.offer1.indices].sort((a, b) => b - a).forEach(i => d1.bag.splice(i, 1));
          [...tr.offer2.indices].sort((a, b) => b - a).forEach(i => d2.bag.splice(i, 1));
          items2.forEach(it => d1.bag.push(JSON.parse(JSON.stringify(it))));
          items1.forEach(it => d2.bag.push(JSON.parse(JSON.stringify(it))));
          d1.gold = (Number(d1.gold) || 0) - tr.offer1.gold + tr.offer2.gold;
          d2.gold = (Number(d2.gold) || 0) - tr.offer2.gold + tr.offer1.gold;
        });
        activeTrades.delete(tid); playerTradeMap.delete(tr.p1.id); playerTradeMap.delete(tr.p2.id);
        if (!tx.ok) {
          sendJson(tr.p1.ws, { type: "tradeClosed", reason: "Ошибка проверки предметов/золота" });
          sendJson(tr.p2.ws, { type: "tradeClosed", reason: "Ошибка проверки предметов/золота" });
          return true;
        }
        api.flushNow();
        sendJson(tr.p1.ws, { type: "playerProfile", profile: api.getByName(k1) });
        sendJson(tr.p2.ws, { type: "playerProfile", profile: api.getByName(k2) });
        sendJson(tr.p1.ws, { type: "tradeClosed", reason: "✅ Обмен успешно завершён!" });
        sendJson(tr.p2.ws, { type: "tradeClosed", reason: "✅ Обмен успешно завершён!" });
      } else syncTradeState(tr);
      return true;
    }
    if (msg.type === "tradeCancel") { cancelPlayerTrade(p.id, p.name + " прервал обмен."); return true; }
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
            if (e === "message") return origWsOn(e, function(raw, bin) { if (!handleMarketTradeMsg(ws, raw)) fn(raw, bin); });
            if (e === "close") return origWsOn(e, function(...a) { const p = getPlayerByWs(ws); if (p) cancelPlayerTrade(p.id, p.name + " вышел из игры."); fn(...a); });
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
  console.log("[MARKET] Atomic Server Market & P2P Trade installed.");
};
