"use strict";
module.exports.install = function() {
  const g = globalThis;
  if (g.__RPG_CRYSTAL_MARKET_V1__) return;
  g.__RPG_CRYSTAL_MARKET_V1__ = true;

  const fs = require("fs");
  const path = require("path");
  const WS = require("ws");

  const cmFile = path.join(__dirname, "crystal_market_data.json");
  let cmState = { listings: [], pendingCrystals: {}, officialShop: [
    { id: "cshop_1", icon: "🧪", name: "Большой эликсир (100% HP)", type: "heal", val: 9999, price: 15 },
    { id: "cshop_2", icon: "📜", name: "Свиток Возвышения (+1 Ур.)", type: "lvl", val: 1, price: 50 },
    { id: "cshop_3", icon: "⚔️", name: "Клинок Астрала (+35 АТК)", type: "equip", slot: "weapon", rarity: "legendary", atk: 35, def: 5, hp: 50, price: 150 }
  ]};
  if (fs.existsSync(cmFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(cmFile, "utf8"));
      if (parsed && Array.isArray(parsed.listings)) cmState.listings = parsed.listings;
      if (parsed && parsed.pendingCrystals) cmState.pendingCrystals = parsed.pendingCrystals;
      if (parsed && Array.isArray(parsed.officialShop)) cmState.officialShop = parsed.officialShop;
    } catch (e) {}
  }

  function saveCm() {
    const tmp = cmFile + ".tmp";
    try {
      fs.writeFileSync(tmp, JSON.stringify(cmState, null, 2), "utf8");
      fs.renameSync(tmp, cmFile);
      return true;
    } catch (err) {
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (_) {}
      return false;
    }
  }

  function getPlayerByWs(ws) {
    if (!g.players) return null;
    for (const p of g.players.values()) if (p.ws === ws) return p;
    return null;
  }
  function sendJson(ws, obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
  function pKey(p) { return String((p && p.name) || "").trim().toLowerCase(); }

  function checkPendingCrystals(p) {
    const key = pKey(p), api = g.__RPG_PROFILE_API__;
    if (!key || !api || typeof api.transactMany !== "function") return;
    const amt = Math.max(0, Math.floor(Number(cmState.pendingCrystals[key]) || 0));
    if (amt <= 0) return;
    const tx = api.transactMany([key], d => { d[key].crystals = Math.max(0, Number(d[key].crystals) || 0) + amt; });
    if (tx.ok) {
      delete cmState.pendingCrystals[key]; saveCm(); api.flushNow();
      const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
      sendJson(p.ws, { type: "playerProfile", profile: fp });
      sendJson(p.ws, { type: "crystalNotice", text: "💎 Выручка с Премиум-рынка: +" + amt + " 💎!", color: "#38bdf8" });
    }
  }

  function broadcastCmSync() {
    if (!g.players) return;
    for (const p of g.players.values()) {
      sendJson(p.ws, { type: "crystalMarketSync", listings: cmState.listings, officialShop: cmState.officialShop });
    }
  }

  function handleCrystalMsg(ws, raw) {
    let msg; try { msg = JSON.parse(raw); } catch (e) { return false; }
    const p = getPlayerByWs(ws), api = g.__RPG_PROFILE_API__;
    if (!p || !api || typeof api.transactMany !== "function") return false;

    if (msg.type === "crystalMarketGet") {
      checkPendingCrystals(p);
      sendJson(ws, { type: "crystalMarketSync", listings: cmState.listings, officialShop: cmState.officialShop });
      return true;
    }

    if (msg.type === "crystalTopupStub") {
      const packRub = Math.max(10, Math.floor(Number(msg.rub) || 99));
      const packCryst = Math.max(1, Math.floor(Number(msg.crystals) || 50));
      sendJson(ws, {
        type: "crystalTopupStubResult",
        ok: false,
        title: "💳 Платёжный шлюз (Заглушка)",
        message: "Пакет: " + packCryst + " 💎 за " + packRub + " ₽.\nПриём платежей по картам РФ и СБП находится на стадии подключения. Скоро пополнение станет доступно!"
      });
      return true;
    }

    if (msg.type === "adminGrantCrystals" && p.isAdminAccount === true) {
      const add = Math.max(1, Math.min(100000, Math.floor(Number(msg.amount) || 500)));
      const key = pKey(p);
      const tx = api.transactMany([key], d => { d[key].crystals = Math.max(0, Number(d[key].crystals) || 0) + add; });
      if (tx.ok) {
        api.flushNow();
        const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
        sendJson(ws, { type: "playerProfile", profile: fp });
        sendJson(ws, { type: "crystalNotice", text: "💎 Тестовое начисление (Admin): +" + add + " 💎!", color: "#38bdf8" });
      }
      return true;
    }

    if (msg.type === "crystalShopBuy" && msg.shopId) {
      const offer = cmState.officialShop.find(x => x.id === msg.shopId);
      if (!offer) return true;
      const key = pKey(p), price = Math.max(1, Math.floor(Number(offer.price) || 10));
      const tx = api.transactMany([key], d => {
        const prof = d[key];
        prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
        if (prof.bag.length >= 12 || (Number(prof.crystals) || 0) < price) return false;
        prof.crystals -= price;
        const copy = JSON.parse(JSON.stringify(offer));
        delete copy.id; delete copy.price;
        prof.bag.push(copy);
      });
      if (!tx.ok) {
        sendJson(ws, { type: "crystalNotice", text: "⚠️ Недостаточно 💎 Кристаллов или нет места в рюкзаке!", color: "#ff7b72" });
        return true;
      }
      api.flushNow();
      const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
      sendJson(ws, { type: "playerProfile", profile: fp });
      sendJson(ws, { type: "crystalNotice", text: "💎 Куплено: " + offer.name + " за " + price + " 💎!", color: "#2ecc71" });
      return true;
    }

    if (msg.type === "crystalMarketList" && Number.isInteger(msg.bagIndex)) {
      const key = pKey(p), price = Math.max(1, Math.min(999999, Math.floor(Number(msg.price) || 10)));
      if (cmState.listings.length >= 120) { sendJson(ws, { type: "crystalNotice", text: "Рынок переполнен!", color: "#ff7b72" }); return true; }
      let listedItem = null;
      const tx = api.transactMany([key], d => {
        const bag = d[key].bag || [];
        if (msg.bagIndex < 0 || msg.bagIndex >= bag.length) return false;
        listedItem = JSON.parse(JSON.stringify(bag[msg.bagIndex]));
        bag.splice(msg.bagIndex, 1);
      });
      if (!tx.ok || !listedItem) { sendJson(ws, { type: "crystalNotice", text: "Предмет не найден в рюкзаке!", color: "#ff7b72" }); return true; }
      const lot = { id: "clot_" + Date.now() + "_" + Math.floor(Math.random() * 1000), sellerName: p.name, sellerKey: key, price, createdAt: Date.now(), item: listedItem };
      cmState.listings.unshift(lot);
      if (!saveCm()) {
        cmState.listings.shift();
        api.transactMany([key], d => { d[key].bag.push(listedItem); });
        api.flushNow();
        return true;
      }
      api.flushNow();
      const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
      sendJson(ws, { type: "playerProfile", profile: fp });
      sendJson(ws, { type: "crystalNotice", text: "💎 Лот «" + listedItem.name + "» выставлен за " + price + " 💎!", color: "#38bdf8" });
      broadcastCmSync();
      return true;
    }

    if (msg.type === "crystalMarketBuy" && msg.lotId) {
      const idx = cmState.listings.findIndex(x => x.id === msg.lotId);
      if (idx === -1) { sendJson(ws, { type: "crystalNotice", text: "Лот уже куплен!", color: "#ff7b72" }); broadcastCmSync(); return true; }
      const lot = cmState.listings[idx], buyerKey = pKey(p), sellerKey = String(lot.sellerKey || "").toLowerCase();
      if (!sellerKey || sellerKey === buyerKey) { sendJson(ws, { type: "crystalNotice", text: "Нельзя купить свой лот!", color: "#ff7b72" }); return true; }
      const tx = api.transactMany([buyerKey, sellerKey], d => {
        const buyer = d[buyerKey], seller = d[sellerKey];
        buyer.bag = Array.isArray(buyer.bag) ? buyer.bag : [];
        if (buyer.bag.length >= 12 || (Number(buyer.crystals) || 0) < lot.price) return false;
        buyer.crystals = (Number(buyer.crystals) || 0) - lot.price;
        buyer.bag.push(JSON.parse(JSON.stringify(lot.item)));
        seller.crystals = (Number(seller.crystals) || 0) + lot.price;
      });
      if (!tx.ok) { sendJson(ws, { type: "crystalNotice", text: "Недостаточно 💎 Кристаллов или нет места в рюкзаке!", color: "#ff7b72" }); return true; }
      cmState.listings.splice(idx, 1);
      saveCm();
      api.flushNow();
      const fpB = api.getByName(buyerKey); if (fpB) { delete fpB.gx; delete fpB.gy; delete fpB.mapId; }
      sendJson(ws, { type: "playerProfile", profile: fpB });
      sendJson(ws, { type: "crystalNotice", text: "💎 Куплено: " + lot.item.name + " за " + lot.price + " 💎!", color: "#2ecc71" });
      if (g.players) for (const pl of g.players.values()) if (pKey(pl) === sellerKey && pl.ws && pl.ws.readyState === 1) {
        const fpS = api.getByName(sellerKey); if (fpS) { delete fpS.gx; delete fpS.gy; delete fpS.mapId; }
        sendJson(pl.ws, { type: "playerProfile", profile: fpS });
        sendJson(pl.ws, { type: "crystalNotice", text: "💎 Игрок " + p.name + " купил ваш лот «" + lot.item.name + "» (+" + lot.price + " 💎)!", color: "#38bdf8" });
      }
      broadcastCmSync();
      return true;
    }

    if (msg.type === "crystalMarketCancel" && msg.lotId) {
      const idx = cmState.listings.findIndex(x => x.id === msg.lotId);
      if (idx === -1) return true;
      const lot = cmState.listings[idx], key = pKey(p);
      if (lot.sellerKey !== key) return true;
      const tx = api.transactMany([key], d => {
        if ((d[key].bag || []).length >= 12) return false;
        d[key].bag.push(JSON.parse(JSON.stringify(lot.item)));
      });
      if (!tx.ok) { sendJson(ws, { type: "crystalNotice", text: "Освободите место в рюкзаке!", color: "#ff7b72" }); return true; }
      cmState.listings.splice(idx, 1);
      saveCm();
      api.flushNow();
      const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
      sendJson(ws, { type: "playerProfile", profile: fp });
      sendJson(ws, { type: "crystalNotice", text: "↩️ Лот снят с Премиум-рынка и возвращён в рюкзак.", color: "#7dd3fc" });
      broadcastCmSync();
      return true;
    }

    return false;
  }

  const OrigServer = WS.Server;
  function patchedCmWSS(options) {
    const instance = new OrigServer(options);
    const origOn = instance.on.bind(instance);
    instance.on = function(evt, listener) {
      if (evt === "connection") {
        return origOn(evt, function(ws, req) {
          const origWsOn = ws.on.bind(ws);
          ws.on = function(e, fn) {
            if (e === "message") return origWsOn(e, function(raw, bin) { if (!handleCrystalMsg(ws, raw)) fn(raw, bin); });
            return origWsOn(e, fn);
          };
          listener(ws, req);
        });
      }
      return origOn(evt, listener);
    };
    return instance;
  }
  Object.setPrototypeOf(patchedCmWSS, OrigServer);
  Object.keys(OrigServer).forEach(k => { patchedCmWSS[k] = OrigServer[k]; });
  WS.Server = patchedCmWSS;
  console.log("[CRYSTALS] Premium Currency & Crystal Market installed.");
};
