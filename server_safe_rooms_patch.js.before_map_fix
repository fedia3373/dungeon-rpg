"use strict";
module.exports.install = function() {
  const g = globalThis;
  if (g.__RPG_SAFE_PATCH_V1__) return;
  g.__RPG_SAFE_PATCH_V1__ = true;

  const fs = require("fs");
  const path = require("path");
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
    isShuttingDown: false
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

  function scheduleSave() {
    state.profileDirty = true;
    if (state.profileTimer) return;
    state.profileTimer = setTimeout(() => {
      state.profileTimer = null;
      if (!state.profileDirty) return;
      state.profileDirty = false;
      const tmp = state.profilesFile + ".tmp";
      fs.writeFile(tmp, JSON.stringify(loadProfiles(), null, 2), "utf8", (err) => {
        if (!err) fs.rename(tmp, state.profilesFile, () => {});
      });
    }, 3000);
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

  function patchIncoming(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return { skip: true }; }

    const p = getPlayerByWs(ws);
    if (!p) return { skip: false, raw };

    if (msg.type === "saveProfile") {
      const profs = loadProfiles();
      const key = p.name.trim().toLowerCase();
      if (key) {
        profs[key] = Object.assign({ name: p.name, updatedAt: Date.now() }, msg.profile);
        scheduleSave();
      }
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
      p.mapId = targetId;
      if (typeof msg.gx === "number") p.gx = msg.gx;
      if (typeof msg.gy === "number") p.gy = msg.gy;
      const room = getRoom(targetId);
      if (room) {
        ws.send(JSON.stringify({
          type: "mapUpdated", mapId: targetId, mapData: room.md,
          forceSpawn: typeof msg.gx === "number" ? { gx: msg.gx, gy: msg.gy } : null
        }));
        ws.send(JSON.stringify({ type: "mobsSync", mobs: room.mobs }));
      }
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
          if (p.ws && p.ws.readyState === 1) {
            p.ws.send(JSON.stringify({ type: "mobKilled", mobId: m.id, xp: m.xp || 40, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) }));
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
              if (p.ws && p.ws.readyState === 1) {
                p.ws.send(JSON.stringify({ type: "mobKilled", mobId: m.id, xp: m.xp || 40, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) }));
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
    if (state.profileDirty && state.profiles) {
      try { fs.writeFileSync(state.profilesFile, JSON.stringify(state.profiles, null, 2)); } catch (e) {}
    }
    process.exit(0);
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
};
