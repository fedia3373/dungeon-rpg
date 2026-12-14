"use strict";
module.exports.install = function() {
  const g = globalThis;
  if (g.__RPG_SAFE_PATCH_V1__) return;
  g.__RPG_SAFE_PATCH_V1__ = true;

  const fs = require("fs");
  const path = require("path");
  const { preserveProtectedEconomy } = require("./profile_economy_guard");
  const ROOT = __dirname;
  const TS = 44;

  const state = {
    rooms: new Map(),
    profiles: null,
    profilesFile: path.join(ROOT, "players_data.json"),
    profileTimer: null,
    profileDirty: false,
    lastCombat: new Map(),
    wssRef: null,
    isShuttingDown: false,
    adminSockets: new WeakSet(),
    adminFailures: new WeakMap()
  };

  function log(...a) { console.log("[SAFE]", ...a); }
  function normMapId(id) { return String(id || "default").replace(/[^a-zA-Z0-9_-]/g, "") || "default"; }
  function num(v, def) { const n = Number(v); return Number.isFinite(n) ? n : def; }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  const WS = require("ws");
  const OrigServer = WS.Server;
  function patchedWSSConstructor(options) {
    const instance = new OrigServer(options);
    state.wssRef = instance;
    installHooks(instance);
    return instance;
  }
  Object.setPrototypeOf(patchedWSSConstructor, OrigServer);
  Object.keys(OrigServer).forEach(k => { patchedWSSConstructor[k] = OrigServer[k]; });
  WS.Server = patchedWSSConstructor;

  function makeMob(mb, idx) {
    const gx = num(mb.gx, 9), gy = num(mb.gy, 17);
    return {
      id: mb.id || (idx + 1), spawnGx: gx, spawnGy: gy,
      gx: gx, gy: gy, x: gx * TS, y: gy * TS,
      nextGx: gx, nextGy: gy,
      hp: Math.max(1, num(mb.hp, 60)), maxHp: Math.max(1, num(mb.hp, 60)),
      isNpc: !!mb.isNpc, npcData: mb.npcData || null,
      dmg: num(mb.dmg, 4), xp: num(mb.xp, 40),
      scale: num(mb.scale, 1), aggroRadius: num(mb.aggroRadius, 6), patrolRadius: num(mb.patrolRadius, 0), nextPatrolAt: 0,
      atkRange: num(mb.atkRange, 1), critChance: num(mb.critChance, 5),
      mobTag: mb.mobTag || "", mobName: mb.mobName || "",
      isBoss: !!mb.isBoss, respawnSec: num(mb.respawnSec, 12),
      alive: true, dir: 0, lastFlip: false, moving: false,
      isAttacking: false, lastAttackAt: 0, respawnTimer: 0,
      speed: num(mb.speed, 3.4), attackers: new Set()
    };
  }

  function getRoom(mapId) {
    const id = normMapId(mapId);
    let room = state.rooms.get(id);
    if (!room) {
      const md = (typeof g.loadMapById === "function") ? g.loadMapById(id) : null;
      if (!md) {
        room = { id, md: { id, mobs: [], walls: [] }, mobs: [], walls: new Set() };
      } else {
        room = {
          id, md,
          mobs: (md.mobs || []).map((m, i) => makeMob(m, i)),
          walls: new Set(md.walls || [])
        };
      }
      state.rooms.set(id, room);
      log("Room created:", id, "mobs:", room.mobs.length);
    }
    return room;
  }

  function loadProfiles() {
    if (state.profiles) return state.profiles;
    try {
      state.profiles = fs.existsSync(state.profilesFile)
        ? JSON.parse(fs.readFileSync(state.profilesFile, "utf8")) : {};
    } catch (e) { state.profiles = {}; }
    return state.profiles;
  }

  // Read-only bridge for the main server: both modules now read the same
  // in-memory profile cache instead of keeping independent startup snapshots.
  function getProfileByName(name) {
    const key = String(name || "").trim().toLowerCase();
    if (!key) return null;
    const profiles = loadProfiles();
    const profile = profiles[key];
    if (!profile || typeof profile !== "object" || Array.isArray(profile)) return null;
    try { return JSON.parse(JSON.stringify(profile)); }
    catch (e) { return null; }
  }

  function getAllProfileKeys() {
    const profiles = loadProfiles();
    const keys = {};
    for (const key of Object.keys(profiles)) keys[String(key).toLowerCase()] = true;
    return keys;
  }

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  // Server-only atomic profile transaction. The mutator receives detached
  // drafts; nothing is committed unless every profile validates successfully.
  function transactProfiles(names, mutator) {
    if (!Array.isArray(names) || names.length < 1 || names.length > 8 ||
        typeof mutator !== "function") {
      return { ok: false, error: "invalid_arguments" };
    }

    const keys = [];
    for (const name of names) {
      const key = String(name || "").trim().toLowerCase();
      if (!/^[a-z0-9_-]{2,24}$/.test(key) || keys.includes(key)) {
        return { ok: false, error: "invalid_profile_name" };
      }
      keys.push(key);
    }

    const profiles = loadProfiles();
    const drafts = {};
    for (const key of keys) {
      const current = profiles[key];
      if (!current || typeof current !== "object" || Array.isArray(current)) {
        return { ok: false, error: "profile_not_found" };
      }
      try { drafts[key] = cloneJson(current); }
      catch (e) { return { ok: false, error: "profile_not_serializable" }; }
    }

    let result;
    try {
      result = mutator(drafts);
      if (result && typeof result.then === "function") {
        return { ok: false, error: "async_mutator_not_allowed" };
      }
      if (result === false) return { ok: false, error: "transaction_rejected" };
    } catch (e) {
      return { ok: false, error: "transaction_failed" };
    }

    const committed = {};
    for (const key of keys) {
      const draft = drafts[key];
      if (!draft || typeof draft !== "object" || Array.isArray(draft)) {
        return { ok: false, error: "invalid_profile_draft" };
      }
      let encoded;
      try { encoded = JSON.stringify(draft); }
      catch (e) { return { ok: false, error: "profile_not_serializable" }; }
      if (!encoded || encoded.length > 100000) {
        return { ok: false, error: "profile_too_large" };
      }
      draft.name = profiles[key].name || draft.name || key;
      draft.updatedAt = Date.now();
      committed[key] = draft;
    }

    // No await or callback occurs between these assignments: all profiles
    // become visible together within this Node.js event-loop turn.
    for (const key of keys) profiles[key] = committed[key];
    scheduleSave();
    const snapshots = {};
    for (const key of keys) snapshots[key] = cloneJson(committed[key]);
    return { ok: true, profiles: snapshots };
  }

  function grantExperience(name, amount) {
    const key = String(name || "").trim().toLowerCase();
    const reward = clamp(Math.floor(num(amount, 0)), 0, 100000);
    if (!key || reward <= 0) return { ok: false, error: "invalid_reward" };
    return transactProfiles([key], drafts => {
      const profile = drafts[key];
      let level = clamp(Math.floor(num(profile.level, 1)), 1, 25);
      let xp = Math.max(0, num(profile.xp, 0));
      let maxXp = Math.max(1, num(profile.maxXp, 100));
      let maxHp = Math.max(1, num(profile.maxHp, num(profile.hp, 100)));
      let hp = clamp(num(profile.hp, maxHp), 0, maxHp);
      let baseDamage = Math.max(1, num(profile.baseDamage, 10));
      xp += reward;
      let levelsGained = 0;
      while (xp >= maxXp && level < 25 && levelsGained < 25) {
        xp -= maxXp;
        level += 1;
        levelsGained += 1;
        maxXp = Math.round(maxXp * 1.4);
        maxHp += 25;
        hp = maxHp;
        baseDamage += 5;
      }
      if (level >= 25) xp = Math.min(xp, maxXp - 1);
      profile.level = level;
      profile.xp = xp;
      profile.maxXp = maxXp;
      profile.maxHp = maxHp;
      profile.hp = hp;
      profile.baseDamage = baseDamage;
      profile.lastXpRewardAt = Date.now();
    });
  }

  g.__RPG_PROFILE_API__ = Object.freeze({
    getByName: getProfileByName,
    getAllKeys: getAllProfileKeys,
    transactMany: transactProfiles,
    grantExperience,
    flushNow: flushProfilesNow
  });

  function scheduleSave() {
    state.profileDirty = true;
    if (state.profileTimer) return;

    state.profileTimer = setTimeout(() => {
      state.profileTimer = null;
      if (!state.profileDirty) return;

      state.profileDirty = false;
      const tmp = state.profilesFile + ".tmp";

      try {
        fs.writeFileSync(
          tmp,
          JSON.stringify(loadProfiles(), null, 2),
          "utf8"
        );
        fs.renameSync(tmp, state.profilesFile);
      } catch (err) {
        state.profileDirty = true;

        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch (cleanupError) {}

        console.error("[SAFE] Ошибка сохранения профилей:", err.message);
        scheduleSave();
      }
    }, 3000);
  }

  function flushProfilesNow() {
    const profiles = loadProfiles();
    const tmp = state.profilesFile + ".tmp";
    try {
      fs.writeFileSync(tmp, JSON.stringify(profiles, null, 2), "utf8");
      fs.renameSync(tmp, state.profilesFile);
      state.profileDirty = false;
      if (state.profileTimer) {
        clearTimeout(state.profileTimer);
        state.profileTimer = null;
      }
      return true;
    } catch (err) {
      state.profileDirty = true;
      try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch (cleanupError) {}
      console.error("[SAFE] Ошибка немедленного сохранения профилей:", err.message);
      return false;
    }
  }

  function rateOk(pid, key, ms) {
    const now = Date.now();
    const k = pid + ":" + key;
    const last = state.lastCombat.get(k) || 0;
    if (now - last < ms) return false;
    state.lastCombat.set(k, now);
    return true;
  }

  function sanitizeDmg(p, requestedDmg) {
    const st = p.combatStats || { totalAtk: 10 };
    const maxDmg = Math.ceil((st.totalAtk || 10) * 3.5 + 20);
    return clamp(num(requestedDmg, st.totalAtk), 1, maxDmg);
  }

  function getPlayerByWs(ws) {
    const players = g.players;
    if (!players) return null;
    for (const p of players.values()) {
      if (p.ws === ws) return p;
    }
    return null;
  }

  function awardMobExperience(player, mob) {
    if (!player || !player.name || !mob) return;
    const api = g.__RPG_PROFILE_API__;
    if (!api || typeof api.grantExperience !== "function") return;
    const reward = clamp(Math.floor(num(mob.xp, 40)), 0, 100000);
    const result = api.grantExperience(player.name, reward);
    if (!result.ok || !player.ws || player.ws.readyState !== 1) return;
    const profile = result.profiles[String(player.name).trim().toLowerCase()];
    if (profile) {
      try { player.ws.send(JSON.stringify({ type: "xpUpdate", profile, gained: reward, mobId: mob.id })); } catch (e) {}
    }
  }

  function patchIncoming(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return { skip: true }; }

    const p = getPlayerByWs(ws);
    if (!p) return { skip: false, raw };

    // Администраторская авторизация проверяется только на сервере.
    // Пароль задаётся владельцем через переменную окружения RPG_ADMIN_PASSWORD.
    if (msg.type === "adminAuth") {
      const crypto = require("crypto");
      const configured = process.env.RPG_ADMIN_PASSWORD || "";
      const supplied = (typeof msg.password === "string") ? msg.password : "";
      const failure = state.adminFailures.get(ws) || { count: 0, lockedUntil: 0 };
      let ok = false;
      if (Date.now() < failure.lockedUntil) {
        try { ws.send(JSON.stringify({ type: "adminAuthResult", ok: false, message: "Слишком много попыток. Попробуйте позже." })); } catch (e) {}
        return { skip: true };
      }
      if (p.isAdminAccount === true && configured.length >= 12 && supplied.length > 0 && supplied.length <= 256) {
        const a = crypto.createHash("sha256").update(configured, "utf8").digest();
        const b = crypto.createHash("sha256").update(supplied, "utf8").digest();
        ok = crypto.timingSafeEqual(a, b);
      }
      if (ok) {
        state.adminSockets.add(ws);
        state.adminFailures.delete(ws);
      } else {
        state.adminSockets.delete(ws);
        failure.count += 1;
        if (failure.count >= 5) {
          failure.count = 0;
          failure.lockedUntil = Date.now() + 5 * 60 * 1000;
        }
        state.adminFailures.set(ws, failure);
      }
      try { ws.send(JSON.stringify({ type: "adminAuthResult", ok, message: ok ? "Доступ администратора разрешён." : "Неверный пароль или пароль администратора ещё не настроен." })); } catch (e) {}
      return { skip: true };
    }

    const adminOnly = new Set([
      "uploadTile", "deleteMap", "saveItemsDb", "uploadItemIcon",
      "saveSkillsConfig", "saveMap"
    ]);
    if (adminOnly.has(msg.type) && !state.adminSockets.has(ws)) {
      try { ws.send(JSON.stringify({ type: "adminAuthRequired", message: "Для этого действия необходим вход администратора." })); } catch (e) {}
      return { skip: true };
    }

    if (msg.type === "saveProfile") {
      const profs = loadProfiles();
      const key = String(p.name || "").trim().toLowerCase();
      const src = msg.profile;

      if (!key || !src || typeof src !== "object" || Array.isArray(src)) {
        return { skip: true };
      }

      let raw;
      try {
        raw = JSON.stringify(src);
        if (raw.length > 100000) return { skip: true };
      } catch (e) {
        return { skip: true };
      }

      const clean = {
        name: p.name,
        updatedAt: Date.now()
      };

      const numberFields = {
        level: [1, 25],
        xp: [0, 1000000000],
        maxXp: [1, 1000000000],
        hp: [0, 100000],
        maxHp: [1, 100000],
        baseDamage: [1, 10000],
        gold: [0, 1000000000]
      };

      for (const [field, limits] of Object.entries(numberFields)) {
        const value = src[field];
        if (typeof value === "number" && Number.isFinite(value)) {
          clean[field] = clamp(value, limits[0], limits[1]);
        }
      }

      if (Array.isArray(src.bag) && src.bag.length <= 100) {
        clean.bag = src.bag;
      }

      const objectFields = ["equip", "statsAlloc", "quests"];
      for (const field of objectFields) {
        const value = src[field];
        if (value && typeof value === "object" && !Array.isArray(value)) {
          clean[field] = value;
        }
      }

      if (
        Number.isInteger(src.gx) && Number.isInteger(src.gy) &&
        src.gx >= 0 && src.gx <= 200 &&
        src.gy >= 0 && src.gy <= 200
      ) {
        clean.gx = src.gx;
        clean.gy = src.gy;
      }

      if (typeof src.mapId === "string" && src.mapId.length <= 64) {
        clean.mapId = normMapId(src.mapId);
      }

      // Economy is server-owned: ignore client-supplied gold, bag and equip.
      // Keep the last trusted values until server-side reward/inventory handlers
      // are migrated in a later stage.
      preserveProtectedEconomy(clean, profs[key]);
      const trusted = profs[key] && typeof profs[key] === "object" ? profs[key] : {};
      const progressionDefaults = { level: 1, xp: 0, maxXp: 100, maxHp: 100, baseDamage: 10 };
      for (const [field, fallback] of Object.entries(progressionDefaults)) {
        // Never keep a client value if this profile has no trusted value yet.
        clean[field] = Number.isFinite(trusted[field]) ? trusted[field] : fallback;
      }

      profs[key] = clean;
      scheduleSave();
      return { skip: true };
    }

    if (msg.type === "saveMap" && msg.mapData) {
      const saveId = normMapId(msg.mapId || msg.mapData.id || p.mapId || "default");
      const md = msg.mapData;
      const updatedRoom = {
        id: saveId,
        md: md,
        mobs: (md.mobs || []).map((m, i) => makeMob(m, i)),
        walls: new Set(md.walls || [])
      };
      state.rooms.set(saveId, updatedRoom);
      log("Room updated from saveMap:", saveId, "mobs:", updatedRoom.mobs.length);
    }

    if (msg.type === "switchMap") {
      const targetId = normMapId(msg.mapId);

      // Разрешаем только default и карты, реально существующие на диске.
      const mapFile = targetId === "default"
        ? path.join(ROOT, "map_data.json")
        : path.join(ROOT, "maps", targetId + ".json");

      if (!fs.existsSync(mapFile)) {
        ws.send(JSON.stringify({
          type: "mapSwitchError",
          message: "Карта не найдена."
        }));
        return { skip: true };
      }

      const md = (typeof g.loadMapById === "function")
        ? g.loadMapById(targetId) : null;

      if (!md || typeof md !== "object") {
        ws.send(JSON.stringify({
          type: "mapSwitchError",
          message: "Не удалось загрузить карту."
        }));
        return { skip: true };
      }

      const cols = Number.isInteger(md.cols) && md.cols > 0
        ? md.cols : 20;
      const rows = Number.isInteger(md.rows) && md.rows > 0
        ? md.rows : 20;

      const hasGx = msg.gx !== undefined;
      const hasGy = msg.gy !== undefined;

      // Если передана одна координата без второй — отклоняем запрос.
      if (hasGx !== hasGy) {
        return { skip: true };
      }

      if (hasGx && (
        !Number.isInteger(msg.gx) ||
        !Number.isInteger(msg.gy) ||
        msg.gx < 0 || msg.gx >= cols ||
        msg.gy < 0 || msg.gy >= rows
      )) {
        ws.send(JSON.stringify({
          type: "mapSwitchError",
          message: "Некорректные координаты перехода."
        }));
        return { skip: true };
      }

      // Меняем карту только после всех проверок.
      const room = getRoom(targetId);
      if (!room) return { skip: true };

      p.mapId = targetId;

      if (hasGx && hasGy) {
        p.gx = msg.gx;
        p.gy = msg.gy;
        p.x = msg.gx * TS;
        p.y = msg.gy * TS;
      }

      ws.send(JSON.stringify({
        type: "mapUpdated",
        mapId: targetId,
        mapData: room.md,
        forceSpawn: hasGx ? { gx: msg.gx, gy: msg.gy } : null
      }));

      ws.send(JSON.stringify({
        type: "mobsSync",
        mobs: room.mobs
      }));

      return { skip: true };
    }

    if (msg.type === "hitMob") {
      if (!rateOk(p.id, "hitMob", 200)) return { skip: true };
      const mapId = p.mapId || "default";
      if (mapId !== "default") {
        const room = getRoom(mapId);
        const m = room && room.mobs.find(x => String(x.id) === String(msg.mobId));
        if (!m || !m.alive || m.isNpc) return { skip: true };
        const dist = Math.max(Math.abs(p.gx - m.gx), Math.abs(p.gy - m.gy));
        if (dist > 5) return { skip: true };
        const finalDmg = sanitizeDmg(p, msg.dmg);
        m.provokedBy = p.id;
        m.provokedUntil = Date.now() + 10000;
        m.hp = Math.max(0, m.hp - finalDmg);
        const roomClients = Array.from(g.players.values()).filter(pl => (pl.mapId || "default") === mapId && pl.ws && pl.ws.readyState === 1);
        const txt = JSON.stringify({ type: "combatText", gx: m.gx, gy: m.gy, text: "-" + finalDmg, color: "#ffffff", scale: 1.05 });
        roomClients.forEach(pl => pl.ws.send(txt));
        if (m.hp <= 0) {
          m.alive = false;
          m.respawnTimer = Math.max(3, Number(m.respawnSec) || 12) * 25;
          awardMobExperience(p, m);
          if (p.ws && p.ws.readyState === 1) {
            p.ws.send(JSON.stringify({ type: "mobKilled", mobId: m.id, xp: 0, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) }));
          }
        }
        const sync = JSON.stringify({ type: "mobsSync", mobs: room.mobs });
        roomClients.forEach(pl => pl.ws.send(sync));
        return { skip: true };
      }
      msg.dmg = sanitizeDmg(p, msg.dmg);
    }

    if (msg.type === "aoeSkill") {
      if (!rateOk(p.id, "aoeSkill", 600)) return { skip: true };
      const mapId = p.mapId || "default";
      const radius = clamp(num(msg.radius, 2), 1, 4);
      const baseDmg = sanitizeDmg(p, msg.dmg);
      if (mapId !== "default") {
        const room = getRoom(mapId);
        if (!room) return { skip: true };
        const skillTitle = String(msg.title || "Вихрь").slice(0, 24);
        const roomClients = Array.from(g.players.values()).filter(pl => (pl.mapId || "default") === mapId && pl.ws && pl.ws.readyState === 1);
        let hitCount = 0;
        room.mobs.forEach(m => {
          if (!m.alive || m.isNpc) return;
          const dist = Math.max(Math.abs(m.gx - p.gx), Math.abs(m.gy - p.gy));
          if (dist <= radius) {
            hitCount++;
            m.provokedBy = p.id;
            m.provokedUntil = Date.now() + 10000;
            m.hp = Math.max(0, m.hp - baseDmg);
            const txt = JSON.stringify({ type: "combatText", gx: m.gx, gy: m.gy, text: skillTitle + " -" + baseDmg, color: "#ffe58f", scale: 1.2 });
            roomClients.forEach(pl => pl.ws.send(txt));
            if (m.hp <= 0) {
              m.alive = false;
              m.respawnTimer = Math.max(3, Number(m.respawnSec) || 12) * 25;
              awardMobExperience(p, m);
              if (p.ws && p.ws.readyState === 1) {
                p.ws.send(JSON.stringify({ type: "mobKilled", mobId: m.id, xp: 0, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) }));
              }
            }
          }
        });
        if (hitCount > 0) {
          const sync = JSON.stringify({ type: "mobsSync", mobs: room.mobs });
          roomClients.forEach(pl => pl.ws.send(sync));
        }
        return { skip: true };
      }
      msg.dmg = baseDmg;
      msg.radius = radius;
    }

    return { skip: false, raw: JSON.stringify(msg) };
  }

  function calcDir(dx, dy) {
    if (dx === 0 && dy === 1) return 0; if (dx === -1 && dy === 1) return 1;
    if (dx === -1 && dy === 0) return 2; if (dx === -1 && dy === -1) return 3;
    if (dx === 0 && dy === -1) return 4; if (dx === 1 && dy === -1) return 5;
    if (dx === 1 && dy === 0) return 6; if (dx === 1 && dy === 1) return 7;
    return 0;
  }

  function installHooks(wssInstance) {
    if (!wssInstance) return;

    const origOn = wssInstance.on.bind(wssInstance);
    wssInstance.on = function(evt, listener) {
      if (evt === "connection") {
        return origOn(evt, function(ws, req) {
          const origMsg = ws.on.bind(ws);
          ws.on = function(e, fn) {
            if (e === "message") {
              return origMsg(e, function(raw, bin) {
                const res = patchIncoming(ws, raw);
                if (!res.skip) fn(res.raw, bin);
              });
            }
            return origMsg(e, fn);
          };
          ws.on("close", () => state.adminSockets.delete(ws));
          listener(ws, req);
        });
      }
      return origOn(evt, listener);
    };

    const attachBroadcastProxy = () => {
      if (g.__broadcastHookInstalled || typeof g.broadcast !== "function") return;
      g.__broadcastHookInstalled = true;
      const origBcast = g.broadcast;
      g.broadcast = function(dataObj, excludeWs) {
        const type = dataObj && dataObj.type;
        if (type === "mobsSync" || type === "mobKilled" || type === "dropSpawned" ||
            type === "combatText" || type === "mobHitPlayer" || type === "pvpDamage") {
          let eventMapId = "default";
          if (excludeWs) {
            const exP = getPlayerByWs(excludeWs);
            if (exP) eventMapId = exP.mapId || "default";
          }
          const players = g.players;
          wssInstance.clients.forEach(c => {
            if (c.readyState === 1 && c !== excludeWs) {
              const cp = players ? Array.from(players.values()).find(pl => pl.ws === c) : null;
              if (cp && (cp.mapId || "default") === eventMapId) {
                c.send(JSON.stringify(dataObj));
              }
            }
          });
        } else {
          origBcast(dataObj, excludeWs);
        }
      };
    };
    setTimeout(attachBroadcastProxy, 30);

    setInterval(() => {
      const players = g.players;
      const wss = state.wssRef;
      if (!players || !wss || wss.clients.size === 0) return;
      const now = Date.now();

      for (const [mapId, room] of state.rooms.entries()) {
        if (mapId === "default") continue;
        const roomPlayers = Array.from(players.values()).filter(p => p.hp > 0 && (p.mapId || "default") === mapId);
        if (roomPlayers.length === 0) continue;

        const maxC = (room.md && room.md.cols) ? room.md.cols : 25;
        const maxR = (room.md && room.md.rows) ? room.md.rows : 25;

        for (let i = 0; i < room.mobs.length; i++) {
          const m = room.mobs[i];
          if (m.isNpc) continue;

          if (!m.alive) {
            if (m.respawnTimer > 0) {
              m.respawnTimer--;
              if (m.respawnTimer <= 0) {
                m.alive = true; m.hp = m.maxHp;
                if (m.attackers) m.attackers.clear();
                m.gx = m.spawnGx; m.gy = m.spawnGy;
                m.nextGx = m.gx; m.nextGy = m.gy;
                m.x = m.gx * TS; m.y = m.gy * TS;
                m.moving = false; m.isAttacking = false; m.lastAttackAt = 0;
              }
            }
            continue;
          }

          if (m.isAttacking && now - (m.lastAttackAt || 0) > 450) {
            m.isAttacking = false;
          }

          let targetP = null, minDist = 999;
          const maxChase = Math.max((Number(m.aggroRadius) || 6) + 4, (Number(m.patrolRadius) || 0) + 5);
          const distSpawn = Math.max(Math.abs(m.gx - m.spawnGx), Math.abs(m.gy - m.spawnGy));

          if (distSpawn > maxChase) {
            m.provokedBy = null;
            m.provokedUntil = 0;
            m.leashCooldownUntil = now + 3000;
            if (m.hp < m.maxHp) m.hp = m.maxHp;
          }

          if ((m.leashCooldownUntil || 0) <= now) {
            for (const p of roomPlayers) {
              const d = Math.max(Math.abs(p.gx - m.gx), Math.abs(p.gy - m.gy));
              const pFromSpawn = Math.max(Math.abs(p.gx - m.spawnGx), Math.abs(p.gy - m.spawnGy));
              const isProvoked = (m.provokedBy === p.id && (m.provokedUntil || 0) > now);
              if ((d <= (Number(m.aggroRadius) || 6) || isProvoked) && pFromSpawn <= maxChase && d < minDist) {
                minDist = d;
                targetP = p;
              }
            }
            if (!targetP && m.mobTag) {
              const ally = room.mobs.find(o => o.alive && o !== m && !o.isNpc && o.mobTag === m.mobTag && o._currentTargetId);
              if (ally) {
                const p = roomPlayers.find(pl => pl.id === ally._currentTargetId);
                if (p) {
                  const pFromSpawn = Math.max(Math.abs(p.gx - m.spawnGx), Math.abs(p.gy - m.spawnGy));
                  if (pFromSpawn <= maxChase + 2) {
                    targetP = p;
                    minDist = Math.max(Math.abs(p.gx - m.gx), Math.abs(p.gy - m.gy));
                  }
                }
              }
            }
          }
          m._currentTargetId = targetP ? targetP.id : null;

          if (m.moving) {
            const dx = m.nextGx * TS - m.x, dy = m.nextGy * TS - m.y;
            const spd = Math.max(2.0, Math.min(4.5, Number(m.speed) || 3.4));
            if (Math.abs(dx) <= spd && Math.abs(dy) <= spd) {
              m.x = m.nextGx * TS; m.y = m.nextGy * TS;
              m.gx = m.nextGx; m.gy = m.nextGy;
              m.moving = false;
            } else {
              m.x += Math.sign(dx) * spd;
              m.y += Math.sign(dy) * spd;
            }
          }

          if (!m.moving && targetP) {
            const ax = Math.sign(targetP.gx - m.gx);
            const ay = Math.sign(targetP.gy - m.gy);
            if (ax !== 0 || ay !== 0) {
              m.dir = calcDir(ax, ay);
              if (ax < 0) m.lastFlip = true; else if (ax > 0) m.lastFlip = false;
            }

            if (minDist <= (Number(m.atkRange) || 1)) {
              m.isAttacking = true;
              if (now - (m.lastAttackAt || 0) >= 1100) {
                m.lastAttackAt = now;
                m.isAttacking = true;
                const r = Math.random();
                if (r < 0.15) {
                  const dodMsg = JSON.stringify({ type: "combatText", gx: targetP.gx, gy: targetP.gy, text: "Уклонение!", color: "#4fc3f7", scale: 1.05 });
                  roomPlayers.forEach(rp => { if (rp.ws && rp.ws.readyState === 1) rp.ws.send(dodMsg); });
                } else {
                  const critPct = Math.min(80, Math.max(0, Number(m.critChance) || 5));
                  const isCrit = (Math.random() * 100) < critPct;
                  const baseDmg = Math.max(1, Number(m.dmg) || 4);
                  const dmg = isCrit ? baseDmg * 2 : baseDmg;
                  const hitMsg = JSON.stringify({ type: "mobHitPlayer", mobId: m.id, targetId: targetP.id, dmg, isCrit });
                  const txtMsg = JSON.stringify({ type: "combatText", gx: targetP.gx, gy: targetP.gy, text: isCrit ? ("КРИТ! -" + dmg) : ("-" + dmg), color: isCrit ? "#ff1744" : "#ff5252", scale: isCrit ? 1.25 : 1.05 });
                  roomPlayers.forEach(rp => { if (rp.ws && rp.ws.readyState === 1) { rp.ws.send(hitMsg); rp.ws.send(txtMsg); } });
                }
              }
            } else {
              m.isAttacking = false;
              const candidates = [
                { x: m.gx + ax, y: m.gy + ay },
                { x: m.gx + ax, y: m.gy },
                { x: m.gx, y: m.gy + ay }
              ];
              for (const cand of candidates) {
                if (cand.x === m.gx && cand.y === m.gy) continue;
                if (cand.x < 0 || cand.x >= maxC || cand.y < 0 || cand.y >= maxR) continue;
                if (room.walls.has(cand.x + "," + cand.y)) continue;
                const occPlayer = roomPlayers.some(pl => pl.gx === cand.x && pl.gy === cand.y);
                if (occPlayer) continue;
                const occMob = room.mobs.some(o => o.alive && o !== m && ((o.gx === cand.x && o.gy === cand.y) || (o.nextGx === cand.x && o.nextGy === cand.y)));
                if (occMob) continue;

                const sdx = cand.x - m.gx, sdy = cand.y - m.gy;
                m.nextGx = cand.x; m.nextGy = cand.y;
                m.dir = calcDir(sdx, sdy);
                if (sdx < 0) m.lastFlip = true; else if (sdx > 0) m.lastFlip = false;
                m.moving = true;
                break;
              }
            }
          }
        }

        const syncPayload = JSON.stringify({ type: "mobsSync", mobs: room.mobs });
        roomPlayers.forEach(rp => { if (rp.ws && rp.ws.readyState === 1) rp.ws.send(syncPayload); });
      }
    }, 40);

    
    // AUTO_GC_ROOMS_V1: очистка пустых комнат и устаревших таймеров античита раз в 60 сек
    setInterval(() => {
      const players = g.players;
      const now = Date.now();
      for (const [k, ts] of state.lastCombat.entries()) {
        if (now - ts > 60000) state.lastCombat.delete(k);
      }
      if (!players) return;
      const activeMaps = new Set(Array.from(players.values()).map(p => p.mapId || "default"));
      for (const mapId of state.rooms.keys()) {
        if (mapId !== "default" && !activeMaps.has(mapId)) {
          state.rooms.delete(mapId);
        }
      }
    }, 60000);

    log("Safe Patch V2 Installed: Clean Rooms & Timestamp Combat.");
  }

  function shutdown() {
    if (state.isShuttingDown) return;
    state.isShuttingDown = true;
    if (state.profileTimer) clearTimeout(state.profileTimer);
    state.profileTimer = null;
    if (state.profileDirty && state.profiles) {
      const saved = flushProfilesNow();
      if (!saved) console.error("[SAFE] ВНИМАНИЕ: профили не удалось сохранить при завершении.");
    }
    process.exit(0);
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};
