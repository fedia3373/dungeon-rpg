const SERVER_VERSION = "v2.1.0";
const path = require("path");
let customWallsSet = new Set();
const http = require("http");
const fs = require("fs");

const profilesFile = path.join(__dirname, "players_data.json");
let savedProfiles = {};
if (fs.existsSync(profilesFile)) {
  try { savedProfiles = JSON.parse(fs.readFileSync(profilesFile, "utf8")) || {}; } catch (e) {}
}
function getProfileForLogin(name) {
  const key = String(name || "").trim().toLowerCase();
  if (!key) return null;
  // Prefer the safe-patch cache, which is also used by saveProfile.
  if (globalThis.__RPG_PROFILE_API__ && typeof globalThis.__RPG_PROFILE_API__.getByName === "function") {
    return globalThis.__RPG_PROFILE_API__.getByName(key);
  }
  return savedProfiles[key] || null;
}
function getProfileCacheForAccounts() {
  if (globalThis.__RPG_PROFILE_API__ && typeof globalThis.__RPG_PROFILE_API__.getAllKeys === "function") {
    return globalThis.__RPG_PROFILE_API__.getAllKeys();
  }
  return savedProfiles;
}
function flushProfiles() {
  const tempFile = profilesFile + ".tmp";
  try {
    fs.writeFileSync(tempFile, JSON.stringify(savedProfiles, null, 2), "utf8");
    fs.renameSync(tempFile, profilesFile);
  } catch (e) {
    try {
      if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
    } catch (cleanupError) {}
    console.error("[ПРОФИЛИ] Ошибка сохранения:", e.message);
  }
}


const tilesDir = path.join(__dirname, "tiles");
if (!fs.existsSync(tilesDir)) fs.mkdirSync(tilesDir, { recursive: true });
function getTilesList() {
  try {
    return fs.readdirSync(tilesDir).filter(f => /.(png|jpg|jpeg|webp)$/i.test(f));
  } catch (e) { return []; }
}


const mapsDir = path.join(__dirname, "maps");
if (!fs.existsSync(mapsDir)) fs.mkdirSync(mapsDir, { recursive: true });
const mapsCache = {};

function getMapFileById(mapId) {
  const safe = String(mapId || "default").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!safe || safe === "default") return mapFile;
  return path.join(mapsDir, safe + ".json");
}

globalThis.loadMapById = loadMapById;
function loadMapById(mapId) {
  const safe = String(mapId || "default").replace(/[^a-zA-Z0-9_-]/g, "") || "default";
  if (safe === "default" && savedMapData) return savedMapData;
  if (mapsCache[safe]) return mapsCache[safe];
  const fp = getMapFileById(safe);
  if (fs.existsSync(fp)) {
    try {
      const md = JSON.parse(fs.readFileSync(fp, "utf8"));
      mapsCache[safe] = md;
      return md;
    } catch (e) {}
  }
  const fresh = { id: safe, title: safe, cols: 25, rows: 25, hideBg: true, spawn: { gx: 9, gy: 17 }, walls: [], tiles: {}, decor: {}, over: {}, portals: [], interactives: [], mobs: [], items: [], dropTable: [] };
  mapsCache[safe] = fresh;
  return fresh;
}


function rebuildMobsForMap(md) {
  sharedMobs.length = 0;
  if (md && Array.isArray(md.mobs)) {
    md.mobs.forEach((mb, idx) => {
      sharedMobs.push({
        id: mb.id || (idx + 1), spawnGx: mb.gx, spawnGy: mb.gy, gx: mb.gx, gy: mb.gy,
        x: mb.gx * TILE_SIZE, y: mb.gy * TILE_SIZE, nextGx: mb.gx, nextGy: mb.gy,
        hp: mb.hp || 60, maxHp: mb.hp || 60, isNpc: Boolean(mb.isNpc), npcData: mb.npcData || null,
        dmg: Number(mb.dmg) || 4, xp: Number(mb.xp ?? 40), scale: Number(mb.scale) || 1, aggroRadius: Number(mb.aggroRadius ?? 6), patrolRadius: Number(mb.patrolRadius) || 0, nextPatrolAt: 0, atkRange: Number(mb.atkRange) || 1, critChance: Number(mb.critChance ?? 5),
        skinId: mb.skinId || "", customDrop: Array.isArray(mb.customDrop) ? mb.customDrop : [], mobTag: mb.mobTag || "", mobName: mb.mobName || "", isBoss: Boolean(mb.isBoss), respawnSec: Number(mb.respawnSec) || 12,
        alive: true, dir: 0, lastFlip: false, moving: false, isAttacking: false,
        atkTimer: 0, respawnTimer: 0, speed: Math.max(0.1,Math.min(6,Number(mb.speed)||3.6))
      });
    });
  }
}

function getAllMapsList() {
  const list = [{ id: "default", title: (savedMapData && savedMapData.title) || "Площадь фонтана (default)" }];
  try {
    fs.readdirSync(mapsDir).forEach(f => {
      if (f.endsWith(".json")) {
        const id = f.slice(0, -5);
        const md = loadMapById(id);
        list.push({ id: id, title: md.title || id });
      }
    });
  } catch (e) {}
  return list;
}


const skillsCfgFile = path.join(__dirname, "skills_config.json");

const itemIconsDir = path.join(__dirname, "item_icons");
if (!fs.existsSync(itemIconsDir)) fs.mkdirSync(itemIconsDir, { recursive: true });
const itemsDbFile = path.join(__dirname, "items_db.json");
let savedItemsDb = [];
globalThis.bayCatalogue=()=>savedItemsDb;
if (fs.existsSync(itemsDbFile)) {
  try { savedItemsDb = JSON.parse(fs.readFileSync(itemsDbFile, "utf8")); } catch (e) {}
}

let savedSkillsConfig = null;
globalThis.baySkillConfig=()=>savedSkillsConfig;
if (fs.existsSync(skillsCfgFile)) {
  try { savedSkillsConfig = JSON.parse(fs.readFileSync(skillsCfgFile, "utf8")); } catch (e) {}
}

let savedMapData = null;
const mapFile = path.join(__dirname, "map_data.json");
if (fs.existsSync(mapFile)) {
  try { savedMapData = JSON.parse(fs.readFileSync(mapFile, "utf8"));
    if (Array.isArray(savedMapData.walls)) customWallsSet = new Set(savedMapData.walls); } catch (e) {}
}

const WebSocket = require("ws");
const accounts = require("./accounts");
require("./server_safe_rooms_patch").install();
require("./server_market_trade").install();
require("./server_crystal_market").install();

const PORT = process.env.PORT || 8000;
const TILE_SIZE = 44;
const MAP_COLS = 20;
const MAP_ROWS = 20;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png", ".webp":"image/webp", ".mp3":"audio/mpeg", ".wav":"audio/wav"
};

const server = http.createServer((req, res) => {
  const cleanUrl = req.url.split("?")[0];
  if (cleanUrl === "/manifest.json") {
    res.writeHead(200, {"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"*"});
    return res.end(JSON.stringify({version:"2.1.0", files:{}}));
  }
  // Public static files only: prevent path traversal and direct access to server-side data/code.
  let decodedUrl;
  try {
    decodedUrl = decodeURIComponent(cleanUrl);
  } catch (e) {
    res.writeHead(400, { "Cache-Control": "no-store" });
    res.end("Bad Request");
    return;
  }

  if (
    decodedUrl.includes("\\") ||
    decodedUrl.split("/").some(part => part === "." || part === ".." || part.startsWith(".")) ||
    decodedUrl.split("/").some(part => /^(?:server(?:_.*)?\.js|accounts\.js|players_data\.json|market_data\.json|accounts\.json(?:\.tmp)?|players_data\.json\.tmp|market_data\.json\.tmp|package(?:-lock)?\.json)$/i.test(part)) ||
    decodedUrl.split("/").includes("backups") ||
    decodedUrl.split("/").includes("node_modules")
  ) {
    res.writeHead(404, { "Cache-Control": "no-store" });
    res.end("Not Found");
    return;
  }

  const asset = /^\/(?:img|assets|equip_sprites|mob_skins|item_icons|tiles|map_bgs|sfx)\/.+\.(?:png|webp|jpe?g|gif|mp3|wav|ogg)$/i.test(decodedUrl);
  const client = /^\/[\w-]+\.js$/.test(decodedUrl) && fs.existsSync(path.join(__dirname,"www",decodedUrl));
  if (!asset && !client && !["/", "/index.html"].includes(decodedUrl)) {
    res.writeHead(404); return res.end();
  }
  const filePath = path.resolve(__dirname, "." + (decodedUrl === "/" ? "/index.html" : decodedUrl));
  const rootPrefix = path.resolve(__dirname) + path.sep;
  if (filePath !== path.resolve(__dirname, "index.html") && !filePath.startsWith(rootPrefix)) {
    res.writeHead(404, { "Cache-Control": "no-store" });
    res.end("Not Found");
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  fs.readFile(filePath, (err, content) => {
    if (err) { res.writeHead(404, { "Cache-Control": "no-store" }); res.end("Not Found"); }
    else {
      res.writeHead(200, {
        "Content-Type": mimeTypes[ext] || "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin"
      });
      res.end(content);
    }
  });
});

const wss = new WebSocket.Server({ server });
const players = new Map();
globalThis.players = players;
let nextPlayerId = 1;
const authRateLimits = new Map();
function allowAuthAttempt(ip) {
  const now = Date.now();
  const key = String(ip || "unknown").slice(0, 100);
  let record = authRateLimits.get(key) || { attempts: [], blockedUntil: 0 };
  if (record.blockedUntil > now) return false;
  record.attempts = record.attempts.filter(t => now - t < 15 * 60 * 1000);
  if (record.attempts.length >= 12) {
    record.blockedUntil = now + 15 * 60 * 1000;
    authRateLimits.set(key, record);
    return false;
  }
  record.attempts.push(now);
  authRateLimits.set(key, record);
  if (authRateLimits.size > 5000) {
    for (const [k, v] of authRateLimits) {
      if (v.blockedUntil < now && (!v.attempts.length || now - v.attempts[v.attempts.length - 1] > 30 * 60 * 1000)) authRateLimits.delete(k);
    }
  }
  return true;
}

const obstacles = [
  { gx: 6, gy: 7 }, { gx: 13, gy: 7 }, { gx: 6, gy: 13 }, { gx: 13, gy: 13 },
  { gx: 3, gy: 5 }, { gx: 16, gy: 5 }, { gx: 9, gy: 10 }, { gx: 10, gy: 10 }
];

function isBlockedServer(gx, gy) {
  const maxC = (savedMapData && savedMapData.cols) ? savedMapData.cols : 25;
  const maxR = (savedMapData && savedMapData.rows) ? savedMapData.rows : 25;
  if (gx < 0 || gx >= maxC || gy < 0 || gy >= maxR) return true;
  const key = gx + "," + gy;
  if (customWallsSet && customWallsSet.has(key)) return true;
  for (const layer of [savedMapData && savedMapData.tiles, savedMapData && savedMapData.decor, savedMapData && savedMapData.over]) {
    if (layer && layer[key] && layer[key].solid === true) return true;
  }
  return false;
}


function findPathServer(sx, sy, ex, ey, selfMob) {
  if (sx === ex && sy === ey) return [];
  const open = [{ x: sx, y: sy, g: 0, f: Math.abs(ex - sx) + Math.abs(ey - sy), p: null }];
  const closed = new Set();
  const dirs = [{dx:0,dy:1,c:1},{dx:-1,dy:0,c:1},{dx:1,dy:0,c:1},{dx:0,dy:-1,c:1},{dx:-1,dy:1,c:1.4},{dx:-1,dy:-1,c:1.4},{dx:1,dy:-1,c:1.4},{dx:1,dy:1,c:1.4}];
  let steps = 0;
  while (open.length > 0 && steps < 250) {
    steps++;
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    const key = cur.x + "," + cur.y;
    if (closed.has(key)) continue;
    closed.add(key);
    if (cur.x === ex && cur.y === ey) {
      const res = [];
      let n = cur;
      while (n.p) { res.unshift({ x: n.x, y: n.y }); n = n.p; }
      return res;
    }
    for (let d = 0; d < dirs.length; d++) {
      const dir = dirs[d], nx = cur.x + dir.dx, ny = cur.y + dir.dy;
      if (closed.has(nx + "," + ny) || isBlockedServer(nx, ny)) continue;
      if (dir.dx !== 0 && dir.dy !== 0 && (isBlockedServer(cur.x + dir.dx, cur.y) || isBlockedServer(cur.x, cur.y + dir.dy))) continue;
      const isEnd = (nx === ex && ny === ey);
      if (!isEnd) {
        const occMob = sharedMobs.some(o => o.alive && o !== selfMob && ((o.gx === nx && o.gy === ny) || (o.nextGx === nx && o.nextGy === ny)));
        if (occMob) continue;
      }
      const ng = cur.g + dir.c;
      open.push({ x: nx, y: ny, g: ng, f: ng + Math.max(Math.abs(ex - nx), Math.abs(ey - ny)), p: cur });
    }
  }
  return [];
}

function getDirServer(dx, dy) {
  if (dx === 0 && dy === 1) return 0; if (dx === -1 && dy === 1) return 1;
  if (dx === -1 && dy === 0) return 2; if (dx === -1 && dy === -1) return 3;
  if (dx === 0 && dy === -1) return 4; if (dx === 1 && dy === -1) return 5;
  if (dx === 1 && dy === 0) return 6; if (dx === 1 && dy === 1) return 7;
  return 0;
}

const sharedMobs = [];
globalThis.sharedMobs = sharedMobs;

if (savedMapData && Array.isArray(savedMapData.mobs)) { rebuildMobsForMap(savedMapData); }

const defaultItems = [
  { gx: 8, gy: 5, icon: "🧪", name: "Зелье HP", type: "heal", val: 30 },
  { gx: 5, gy: 8, icon: "💰", name: "Золото", type: "gold", val: 50 },
  { gx: 9, gy: 9, icon: "🧪", name: "Зелье HP", type: "heal", val: 30 },
  { gx: 10, gy: 7, icon: "📜", name: "Свиток Ур.", type: "lvl", val: 1 },
  { gx: 7, gy: 11, icon: "🗡️", name: "Клинок", type: "atk", val: 10 }
];
if (!savedMapData) {
  savedMapData = {
    spawn: { gx: 9, gy: 17 },
    walls: [],
    mobs: sharedMobs.map(m => ({ id: m.id, gx: m.spawnGx, gy: m.spawnGy, hp: m.maxHp })),
    items: defaultItems
  };
}

globalThis.broadcast = broadcast;
function broadcast(dataObj, excludeWs) {
  const local = ["mapUpdated","mobsSync","dropSpawned","mobKilled","combatText","mobHitPlayer","pvpDamage"].includes(dataObj.type);
  if(local) dataObj.mapId ||= "default";
  const msg = JSON.stringify(dataObj);
  wss.clients.forEach(client => {
    if (client.authenticated && (!local || players.get(client.pid)?.mapId === dataObj.mapId) && client !== excludeWs && client.readyState === WebSocket.OPEN) client.send(msg);
  });
}

setInterval(() => {
  const now = Date.now();
  // Игроки удаляются только при реальном разрыве WebSocket
  const activePlayers = Array.from(players.values()).filter(p => p.hp > 0 && (p.mapId || "default") === "default");

  for (let i = 0; i < sharedMobs.length; i++) {
    const m = sharedMobs[i];
    if (m.isNpc) continue;
    if(!m.alive)delete m.cast;
    if ((m.rootedUntil || 0) > now) { delete m.cast; m.moving = false; m.isAttacking = false; continue; }
    if (!m.alive) {
      if (m.respawnTimer > 0) {
        m.respawnTimer--;
        if (m.respawnTimer <= 0) {
          m.alive = true; m.hp = m.maxHp; if (m.attackers) m.attackers.clear(); if (m.isBoss) broadcast({ type: "chat", id: "sys", name: "⚔️ МИР", text: "🔥 В зале пробудился босс: " + (m.mobName || "Страж") + "!" });
          m.gx = m.spawnGx; m.gy = m.spawnGy;
          m.nextGx = m.gx; m.nextGy = m.gy;
          m.x = m.gx * TILE_SIZE; m.y = m.gy * TILE_SIZE;
          m.moving = false; m.isAttacking = false; m.atkTimer = 0;
        }
      }
      continue;
    }

    if (m.atkTimer > 0) m.atkTimer--;
    if (m.atkTimer <= 18 && !m._stayInCombatPose) m.isAttacking = false;

    let targetP = null;
    let minDist = 999;
    const maxChase = Math.max((Number(m.aggroRadius) || 6) + 4, (Number(m.patrolRadius) || 0) + 5);
    const distSpawn = Math.max(Math.abs(m.gx - m.spawnGx), Math.abs(m.gy - m.spawnGy));

    if (distSpawn > maxChase) {
      m.provokedBy = null;
      m.provokedUntil = 0;
      m.leashCooldownUntil = now + 3000;
      if (m.hp < m.maxHp) m.hp = m.maxHp;
    }

    if ((m.leashCooldownUntil || 0) <= now) {
      // 1) Личный обзор или ответ на дальнюю атаку
      for (let j = 0; j < activePlayers.length; j++) {
        const p = activePlayers[j];
        const d = Math.max(Math.abs(p.gx - m.gx), Math.abs(p.gy - m.gy));
        const pFromSpawn = Math.max(Math.abs(p.gx - m.spawnGx), Math.abs(p.gy - m.spawnGy));
        const isProvoked = (m.provokedBy === p.id && (m.provokedUntil || 0) > now);
        if ((d <= (Number(m.aggroRadius) || 6) || isProvoked) && pFromSpawn <= maxChase && d < minDist) {
          minDist = d;
          targetP = p;
        }
      }
      // 2) Связка пачки по общему mobTag (если союзник из пачки в бою — бежим на помощь)
      if (!targetP && m.mobTag) {
        const ally = sharedMobs.find(o => o.alive && o !== m && !o.isNpc && o.mobTag === m.mobTag && o._currentTargetId);
        if (ally) {
          const p = activePlayers.find(pl => pl.id === ally._currentTargetId);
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
    if(globalThis.baySkill(m,targetP,activePlayers,now,"default"))continue;

    if (m.moving) {
      const dx = m.nextGx * TILE_SIZE - m.x;
      const dy = m.nextGy * TILE_SIZE - m.y;
      if (Math.abs(dx) <= m.speed && Math.abs(dy) <= m.speed) {
        m.x = m.nextGx * TILE_SIZE; m.y = m.nextGy * TILE_SIZE;
        m.gx = m.nextGx; m.gy = m.nextGy;
        m.moving = false;
      } else {
        m.x += Math.sign(dx) * m.speed;
        m.y += Math.sign(dy) * m.speed;
      }
    }

    m._stayInCombatPose = false;
      if (!m.moving) {
      if (!targetP) {
        const pRad = Number(m.patrolRadius) || 0;
        const distHome = Math.max(Math.abs(m.gx - m.spawnGx), Math.abs(m.gy - m.spawnGy));
        if (distHome > pRad) {
          const pHome = findPathServer(m.gx, m.gy, m.spawnGx, m.spawnGy, m);
          if (pHome.length > 0) {
            const st = pHome[0];
            const occ = sharedMobs.some(o => o.alive && o !== m && ((o.gx === st.x && o.gy === st.y) || (o.nextGx === st.x && o.nextGy === st.y)));
            if (!occ) {
              const dx = Math.sign(st.x - m.gx), dy = Math.sign(st.y - m.gy);
              m.nextGx = st.x; m.nextGy = st.y; m.dir = getDirServer(dx, dy);
              if (dx < 0) m.lastFlip = true; else if (dx > 0) m.lastFlip = false;
              m.moving = true;
            }
          }
        } else if (pRad > 0 && now >= (m.nextPatrolAt || 0)) {
          m.nextPatrolAt = now + 2000 + Math.floor(Math.random() * 1800);
          for (let tries = 0; tries < 6; tries++) {
            const rx = m.spawnGx + Math.floor(Math.random() * (pRad * 2 + 1)) - pRad;
            const ry = m.spawnGy + Math.floor(Math.random() * (pRad * 2 + 1)) - pRad;
            if ((rx === m.gx && ry === m.gy) || isBlockedServer(rx, ry)) continue;
            const pWalk = findPathServer(m.gx, m.gy, rx, ry, m);
            if (pWalk.length > 0) {
              const st = pWalk[0];
              const occ = sharedMobs.some(o => o.alive && o !== m && ((o.gx === st.x && o.gy === st.y) || (o.nextGx === st.x && o.nextGy === st.y)));
              if (!occ) {
                const dx = Math.sign(st.x - m.gx), dy = Math.sign(st.y - m.gy);
                m.nextGx = st.x; m.nextGy = st.y; m.dir = getDirServer(dx, dy);
                if (dx < 0) m.lastFlip = true; else if (dx > 0) m.lastFlip = false;
                m.moving = true;
                break;
              }
            }
          }
        }
      } else if (targetP && minDist <= (Number(m.atkRange) || 1)) {
        m.moving = false;
        m.isAttacking = true;
        m._stayInCombatPose = true;
        const ax = Math.sign(targetP.gx - m.gx);
        m.dir = getDirServer(ax, Math.sign(targetP.gy - m.gy));
        if (ax < 0) m.lastFlip = true; else if (ax > 0) m.lastFlip = false;
        if (m.atkTimer === 0 && targetP && minDist <= (Number(m.atkRange) || 1)) {
          m.isAttacking = true;
          m.atkTimer = 30;
        }
        if (m.atkTimer === 1 && targetP && minDist <= (Number(m.atkRange) || 1)) {
          const r = Math.random();
          if (r < 0.20) {
            broadcast({ type: "combatText", gx: targetP.gx, gy: targetP.gy, text: "Уклонение!", color: "#4fc3f7", scale: 1.05 }, null);
          } else {
            const mobCritPct = Math.min(80, Math.max(0, Number(m.critChance ?? 5)));
            const isCrit = (Math.random() * 100) < mobCritPct;
            const baseMobDmg = Math.max(1, Number(m.dmg) || 4);
            const dmg = globalThis.mitigateDamage(targetP,isCrit ? baseMobDmg * 2 : baseMobDmg);
            targetP._lastCombatAt = now;
            targetP.hp = Math.max(0, Number(targetP.hp || 100) - dmg);
            const hpApi = globalThis.__RPG_PROFILE_API__;
            const hpKey = String(targetP.name || "").trim().toLowerCase();
            if (hpApi && hpKey && typeof hpApi.transactMany === "function") {
              const hpTx = hpApi.transactMany([hpKey], drafts => { drafts[hpKey].hp = targetP.hp; });
              if (hpTx.ok) hpApi.flushNow();
            }
            broadcast({ type: "mobHitPlayer", mobId: m.id, targetId: targetP.id, hp:targetP.hp, dmg: dmg, isCrit: isCrit }, null);
            broadcast({ type: "combatText", gx: targetP.gx, gy: targetP.gy, text: isCrit ? ("КРИТ! -" + dmg) : ("-" + dmg), color: isCrit ? "#ff1744" : "#ff5252", scale: isCrit ? 1.25 : 1.05 }, null);
          }
        }
      } else if (targetP && minDist > (Number(m.atkRange) || 1)) {
        const fl = [{ox:0,oy:-1},{ox:1,oy:0},{ox:0,oy:1},{ox:-1,oy:0}][m.id % 4];
        let gx = targetP.gx + fl.ox, gy = targetP.gy + fl.oy;
        const slotBusy = sharedMobs.some(o => o.alive && o !== m && o.gx === gx && o.gy === gy);
        if (isBlockedServer(gx, gy) || slotBusy) { gx = targetP.gx; gy = targetP.gy; }

        const path = findPathServer(m.gx, m.gy, gx, gy, m);
        if (path.length > 0) {
          const step = path[0];
          const occMob = sharedMobs.some(o => o.alive && o !== m && ((o.gx === step.x && o.gy === step.y) || (o.nextGx === step.x && o.nextGy === step.y)));
          const occPl = activePlayers.some(pl => pl.gx === step.x && pl.gy === step.y);
          if (!occMob && !occPl) {
            const dx = Math.sign(step.x - m.gx), dy = Math.sign(step.y - m.gy);
            m.nextGx = step.x; m.nextGy = step.y;
            m.dir = getDirServer(dx, dy);
            if (dx < 0) m.lastFlip = true; else if (dx > 0) m.lastFlip = false;
            m.moving = true;
          }
        }
      }
    }

  }

  if (wss.clients.size > 0) {
    const defSync = JSON.stringify({ type: "mobsSync",mapId:"default", mobs: sharedMobs });
    wss.clients.forEach(cl => {
      const cp = cl.pid ? players.get(cl.pid) : null;
      if (cl.readyState === 1 && cp && (cp.mapId || "default") === "default") cl.send(defSync);
    });
  }
}, 40);

wss.on("connection", (ws, req) => {
  const _origWsSend = ws.send.bind(ws);
  ws.send = function(data) {
    try {
      const out = JSON.parse(data);
      const noisy = new Set(["update", "pong", "modulesCode", "tileData", "mobsSync"]);
      if (out && out.type === "playerProfile" && out.profile) {
        delete out.profile.gx; delete out.profile.gy; delete out.profile.mapId; data = JSON.stringify(out);
      }
      if (out && out.type && !noisy.has(out.type)) {
        const ts = new Date().toLocaleTimeString("ru-RU");
        const detail = out.message || out.text || out.reason || (out.type === "mobsSync" ? ("mobs:" + (out.mobs ? out.mobs.length : 0)) : "");
        console.log("[" + ts + "] [SRV -> CLI] " + out.type, detail);
      }
    } catch (e) {}
    return _origWsSend(data);
  };
  const clientIp = req && req.socket ? req.socket.remoteAddress : "unknown";
  const pid = "p_" + (nextPlayerId++);
  ws.pid = pid;
  ws.authenticated = false;
  ws.accountName = null;
  ws.send(JSON.stringify({ type: "authReady", registerEnabled: true }));

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw);
      let p = players.get(pid);

      // Only registration/login are accepted before an authenticated player exists.
      if (!p) {
        if (!msg || (msg.type !== "accountRegister" && msg.type !== "accountLogin")) {
          ws.send(JSON.stringify({ type: "authError", message: "Сначала войдите или зарегистрируйтесь." }));
          return;
        }
        if (!allowAuthAttempt(clientIp)) {
          ws.send(JSON.stringify({ type: "authError", message: "Слишком много попыток. Попробуйте через 15 минут." }));
          return;
        }
        const result = msg.type === "accountRegister"
          ? accounts.register(msg.username, msg.password, getProfileCacheForAccounts())
          : accounts.login(msg.username, msg.password);
        if (!result.ok) {
          ws.send(JSON.stringify({ type: "authError", message: result.error || "Не удалось выполнить вход." }));
          return;
        }
        const playerName = result.username;
        const alreadyOnline = Array.from(players.values()).some(pl => String(pl.accountName || pl.name).toLowerCase() === String(playerName).toLowerCase());
        if (alreadyOnline) {
          ws.send(JSON.stringify({ type: "authError", message: "Этот аккаунт уже находится в игре." }));
          return;
        }
        const profile = getProfileForLogin(playerName);
        const initial = globalThis.worldSession.start(profile);
        const start = initial.spawn;
        p = {
          id: pid, name: playerName, equip:profile?.equip||{}, heroClass:msg.heroClass==="mage"?"mage":"warrior",
          level: profile && Number.isFinite(profile.level) ? profile.level : 1,
          gx: start.gx, gy: start.gy, x: start.gx * TILE_SIZE, y: start.gy * TILE_SIZE,
          dir: 0, lastFlip: false, moving: false, isAttacking: false,
          hp: profile && Number.isFinite(profile.hp) ? profile.hp : 100,
          maxHp: profile && Number.isFinite(profile.maxHp) ? profile.maxHp : 100,
          mapId: initial.id,
          ws: ws, toJSON() { const { ws, ...rest } = this; return rest; }, lastSeen: Date.now(),
          accountName: result.username, isAdminAccount: !!result.isAdmin
        };
        players.set(pid, p); globalThis.worldSession.persist(p);
        ws.authenticated = true;
        ws.accountName = result.username;
        ws.send(JSON.stringify({ type: "authSuccess", username: result.username, isAdmin: !!result.isAdmin }));
        ws.send(JSON.stringify({ type: "init", id: pid, playerName: p.name, players: Array.from(players.values()).filter(pl => pl.id !== pid), mobs: initial.mobs, mapData: initial.md, mapId: initial.id, forceSpawn:start, profile: {...getProfileForLogin(playerName),...start,mapId:initial.id} }));
        broadcast({ type: "join", player: p }, ws);
        
        try { const aFp = path.join(__dirname, "custom_anims.json"); if (fs.existsSync(aFp)) ws.send(JSON.stringify({ type: "skeletonAnimsSync", anims: JSON.parse(fs.readFileSync(aFp, "utf8")) })); } catch (e) {}
        return;
      }

      if (!ws.authenticated) return;
      if (msg.type === "getModules") {
        ws.send(JSON.stringify({type:"modulesCode",files:{},version:"2.1.0"}));
      } else if (msg.type === "hello") {
        p.clientVersion = String(msg.version || "?");
        console.log("[ВХОД] " + p.name + " | Клиент: " + p.clientVersion);
        ws.send(JSON.stringify({ type: "serverInfo", serverVersion: SERVER_VERSION }));
      } else if (msg.type === "setName") {
        // Account identity is fixed at authentication; clients cannot rename/impersonate profiles.
        if (String(msg.name || "").trim().toLowerCase() !== String(p.accountName || p.name).trim().toLowerCase()) {
          ws.send(JSON.stringify({ type: "authError", message: "Имя персонажа закреплено за аккаунтом." }));
          return;
        }
        p.lastSeen = Date.now();
        broadcast({ type: "update", player: p }, ws);
      } else if (msg.type === "loadProfile" && p.name) {
        const profKey = p.name.trim().toLowerCase();
        ws.send(JSON.stringify({ type: "playerProfile", profile: getProfileForLogin(profKey) }));
      } else if (msg.type === "saveProfile" && msg.profile && p.name) {
        const profKey = p.name.trim().toLowerCase();
        if (profKey) {
          savedProfiles[profKey] = Object.assign({ name: p.name, updatedAt: Date.now() }, msg.profile);
          flushProfiles();
        }
      } else if (msg.type === "getSkeletonAnims") {
        const aFile = path.join(__dirname, "custom_anims.json");
        let list = [];
        if (fs.existsSync(aFile)) { try { list = JSON.parse(fs.readFileSync(aFile, "utf8")); } catch (e) {} }
        const sDir = path.join(__dirname, "mob_skins");
        if (fs.existsSync(sDir)) {
          fs.readdirSync(sDir).filter(f => /.(png|jpg|jpeg|webp)$/i.test(f)).forEach(fn => {
            const url = "/mob_skins/" + fn;
            if (!list.some(x => x && x.imgUrl === url)) {
              list.push({ id: "sheet_srv_" + fn, name: fn, imgUrl: url, sheetMode: "block6x6", cols: 6, rows: 6, fps: 8, atkFps: 10, scale: 0.6, removeBg: true });
            }
          });
        }
        ws.send(JSON.stringify({ type: "skeletonAnimsSync", anims: list }));
      } else if (msg.type === "saveSkeletonAnims" && Array.isArray(msg.anims)) { const aFile = path.join(__dirname, "custom_anims.json"); fs.writeFileSync(aFile, JSON.stringify(msg.anims, null, 2), "utf8"); broadcast({ type: "skeletonAnimsSync", anims: msg.anims }, ws); } else if (msg.type === "getMobSkins") {
        const sFile = path.join(__dirname, "mob_skins.json");
        let list = []; if (fs.existsSync(sFile)) { try { list = JSON.parse(fs.readFileSync(sFile, "utf8")); } catch (e) {} }
        ws.send(JSON.stringify({ type: "mobSkinsSync", skins: list }));
      } else if (msg.type === "uploadMobSkin" && msg.fileName && msg.dataUrl && msg.skinMeta) {
        const sDir = path.join(__dirname, "mob_skins"); if (!fs.existsSync(sDir)) fs.mkdirSync(sDir, { recursive: true });
        const safeFn = path.basename(String(msg.fileName)).replace(/[^a-zA-Z0-9._-]/g, "_");
        const rawU = String(msg.dataUrl), b64 = rawU.includes(",") ? rawU.slice(rawU.indexOf(",") + 1) : rawU;
        fs.writeFileSync(path.join(sDir, safeFn), Buffer.from(b64, "base64"));
        const sFile = path.join(__dirname, "mob_skins.json");
        let list = []; if (fs.existsSync(sFile)) { try { list = JSON.parse(fs.readFileSync(sFile, "utf8")); } catch (e) {} }
        list.push(msg.skinMeta); fs.writeFileSync(sFile, JSON.stringify(list, null, 2));
        broadcast({ type: "mobSkinsSync", skins: list }, null);
      } else if (msg.type === "getTerrainSets") {
        const tsFile = path.join(__dirname, "terrain_sets.json");
        let list = [];
        if (fs.existsSync(tsFile)) { try { list = JSON.parse(fs.readFileSync(tsFile, "utf8")); } catch (e) {} }
        ws.send(JSON.stringify({ type: "terrainSetsSync", sets: list }));
      } else if (msg.type === "saveTerrainSets" && Array.isArray(msg.sets)) {
        const tsFile = path.join(__dirname, "terrain_sets.json");
        fs.writeFileSync(tsFile, JSON.stringify(msg.sets, null, 2), "utf8");
        broadcast({ type: "terrainSetsSync", sets: msg.sets }, ws);
      } else if (msg.type === "getTilesList") {
        ws.send(JSON.stringify({ type: "tilesList", files: getTilesList() }));
      } else if (msg.type === "uploadMapBg" && msg.fileName && msg.dataUrl) {
        const bgDir = path.join(__dirname, "map_bgs");
        if (!fs.existsSync(bgDir)) fs.mkdirSync(bgDir, { recursive: true });
        const safeFn = path.basename(String(msg.fileName)).replace(/[^a-zA-Z0-9._-]/g, "_");
        const rawU = String(msg.dataUrl);
        const b64 = rawU.includes(",") ? rawU.slice(rawU.indexOf(",") + 1) : rawU;
        fs.writeFileSync(path.join(bgDir, safeFn), Buffer.from(b64, "base64"));
        ws.send(JSON.stringify({ type: "mapBgUploaded", url: "/map_bgs/" + safeFn }));
      } else if (msg.type === "uploadTile" && msg.name && msg.dataUrl) {
        const cleanName = path.basename(String(msg.name)).replace(/[^a-zA-Z0-9._-]/g, "_");
        const commaIdx = String(msg.dataUrl).indexOf(","); const m = commaIdx !== -1 ? [null, String(msg.dataUrl).slice(commaIdx + 1)] : null;
        if (m && cleanName) {
          fs.writeFileSync(path.join(tilesDir, cleanName), Buffer.from(m[1], "base64"));
          console.log("[ТАЙЛ] Загружен новый тайл:", cleanName);
          broadcast({ type: "tilesList", files: getTilesList() }, null);
        }
      } else if (msg.type === "deleteMap" && msg.mapId) {
        const delId = String(msg.mapId).replace(/[^a-zA-Z0-9_-]/g, "");
        if (delId && delId !== "default" && !Array.from(players.values()).some(pl=>pl.mapId===delId)) {
          globalThis.worldSession.invalidate(delId);
          const fp = getMapFileById(delId);
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
          delete mapsCache[delId];
          ws.send(JSON.stringify({ type: "mapsList", maps: getAllMapsList(), currentMapId: p.mapId || "default" }));
        }
      
      } else if (msg.type === "getEquipSpriteSets") {
        const eqDir = path.join(__dirname, "equip_sprites");
        if (!fs.existsSync(eqDir)) fs.mkdirSync(eqDir, { recursive: true });
        const sets = fs.readdirSync(eqDir).filter(f => {
          try { return fs.statSync(path.join(eqDir, f)).isDirectory(); } catch (e) { return false; }
        });
        ws.send(JSON.stringify({ type: "equipSpriteSets", sets }));
      } else if (msg.type === "getItemsDb") {
        const iconFiles = fs.readdirSync(itemIconsDir).filter(f => f.endsWith(".png") || f.endsWith(".jpg") || f.endsWith(".jpeg") || f.endsWith(".webp"));
        ws.send(JSON.stringify({ type: "itemsDbSync", items: savedItemsDb, icons: iconFiles }));
      } else if (msg.type === "saveItemsDb" && Array.isArray(msg.items)) {
        savedItemsDb = msg.items;
        fs.writeFileSync(itemsDbFile, JSON.stringify(savedItemsDb, null, 2));
        const iconFiles = fs.readdirSync(itemIconsDir).filter(f => f.endsWith(".png") || f.endsWith(".jpg") || f.endsWith(".jpeg") || f.endsWith(".webp"));
        broadcast({ type: "itemsDbSync", items: savedItemsDb, icons: iconFiles }, null);
      } else if (msg.type === "uploadItemIcon" && msg.name && msg.dataUrl) {
        const safeName = String(msg.name).replace(/[^a-zA-Z0-9._-]/g, "_");
        const rawU = String(msg.dataUrl); const b64 = rawU.includes(",") ? rawU.slice(rawU.indexOf(",") + 1) : rawU;
        fs.writeFileSync(path.join(itemIconsDir, safeName), Buffer.from(b64, "base64"));
        const iconFiles = fs.readdirSync(itemIconsDir).filter(f => f.endsWith(".png") || f.endsWith(".jpg") || f.endsWith(".jpeg") || f.endsWith(".webp"));
        broadcast({ type: "itemsDbSync", items: savedItemsDb, icons: iconFiles }, null);
      } else if (msg.type === "getSkillsConfig") {
        ws.send(JSON.stringify({ type: "skillsConfig", config: savedSkillsConfig }));
      } else if (msg.type === "saveSkillsConfig" && msg.config) {
        savedSkillsConfig = msg.config;
        fs.writeFileSync(skillsCfgFile, JSON.stringify(savedSkillsConfig, null, 2));
        broadcast({ type: "skillsConfig", config: savedSkillsConfig }, null);
        console.log("[НАВЫКИ] Конфигурация навыков сохранена!");
      } else if (msg.type === "listMaps") {
        ws.send(JSON.stringify({ type: "mapsList", maps: getAllMapsList(), currentMapId: p.mapId || "default" }));
      } else if (msg.type === "saveMap" && msg.mapData) {
        const targetId = String(msg.mapId || (msg.mapData && msg.mapData.id) || p.mapId || "default").replace(/[^a-zA-Z0-9_-]/g, "") || "default";
        const fp = getMapFileById(targetId);
        fs.writeFileSync(fp+".tmp", JSON.stringify(msg.mapData, null, 2));
        fs.renameSync(fp+".tmp",fp);
        globalThis.worldSession.refresh(targetId,msg.mapData);
        if (targetId === "default") {
          savedMapData = msg.mapData;
          customWallsSet = new Set(Array.isArray(savedMapData.walls) ? savedMapData.walls : []);
          rebuildMobsForMap(savedMapData);
          broadcast({ type: "mapUpdated", mapId: "default", mapData: savedMapData });
          broadcast({ type: "mobsSync", mobs: sharedMobs });
        } else {
          mapsCache[targetId] = msg.mapData;
          wss.clients.forEach(c => {
            const cp = c.pid ? players.get(c.pid) : null;
            if (c.readyState === WebSocket.OPEN && cp && cp.mapId === targetId) {
              c.send(JSON.stringify({ type: "mapUpdated", mapId: targetId, mapData: msg.mapData }));
              if (Array.isArray(msg.mapData.interactives)) c.send(JSON.stringify({ type: "interactivesSync", interactives: msg.mapData.interactives }));
            }
          });
        }
        ws.send(JSON.stringify({ type: "mapsList", maps: getAllMapsList(), currentMapId: p.mapId, savedId:targetId }));
        if(msg.enter && p.mapId!==targetId){const a=globalThis.worldSession.start({mapId:targetId});globalThis.worldSession.moveTo(p,a.id,a.spawn.gx,a.spawn.gy);}
        console.log("Карта [" + targetId + "] сохранена!");
      } else if (msg.type === "state") {
        const s = msg.state;

        if (!s || typeof s !== "object" || Array.isArray(s)) return;

        const validNumber = (v) => typeof v === "number" && Number.isFinite(v);

        const activeMapData = loadMapById(p.mapId || "default");

        const mapCols =
          Number.isInteger(activeMapData.cols) && activeMapData.cols > 0
            ? activeMapData.cols : MAP_COLS;

        const mapRows =
          Number.isInteger(activeMapData.rows) && activeMapData.rows > 0
            ? activeMapData.rows : MAP_ROWS;

        if (
          !validNumber(s.gx) || !validNumber(s.gy) ||
          !validNumber(s.x) || !validNumber(s.y) ||
          !Number.isInteger(s.gx) || !Number.isInteger(s.gy) ||
          s.gx < 0 || s.gx >= mapCols ||
          s.gy < 0 || s.gy >= mapRows ||
          s.x < 0 || s.x >= mapCols * TILE_SIZE ||
          s.y < 0 || s.y >= mapRows * TILE_SIZE
        ) return;

        if(["mage","warrior"].includes(s.heroClass))p.heroClass=s.heroClass;
        p.gx = s.gx;
        p.gy = s.gy;
        p.x = s.x;
        p.y = s.y;

        if (Number.isInteger(s.dir) && s.dir >= 0 && s.dir <= 7) p.dir = s.dir;
        if (typeof s.lastFlip === "boolean") p.lastFlip = s.lastFlip;
        if (typeof s.moving === "boolean") p.moving = s.moving;
        if (typeof s.isAttacking === "boolean") p.isAttacking = s.isAttacking;
        // HP, progression and equipment are loaded from trusted server profiles.

        p.lastSeen = Date.now();
        broadcast({ type: "update", player: p }, ws);
      } else if (msg.type === "chat") {
        const cleanText = String(msg.text || "").trim().slice(0, 120);
        if (cleanText) { console.log("[ЧАТ] " + p.name + ": " + cleanText); broadcast({ type: "chat", id: pid, name: p.name, text: cleanText }, null); }
      } else if (msg.type === "aoeSkill") {
        const radius = Math.max(1, Math.min(4, Number(msg.radius) || 2));
        const baseDmg = Math.max(1, Number(msg.dmg) || 20);
        const skillTitle = String(msg.title || "Удар").slice(0, 24);
        let hitCount = 0;
        sharedMobs.forEach(m => {
          if (!m.alive || m.isNpc) return;
          const dist = Math.max(Math.abs(m.gx - p.gx), Math.abs(m.gy - p.gy));
          if (dist <= radius) {
            hitCount++;
            if (!m.attackers) m.attackers = new Set();
            m.attackers.add(pid);
            m.provokedBy = pid;
            m.provokedUntil = Date.now() + 10000;
            m.hp = Math.max(0, m.hp - baseDmg);
            broadcast({ type: "combatText", gx: m.gx, gy: m.gy, text: skillTitle + " -" + baseDmg, color: "#ffe58f", scale: 1.2 }, null);
            if (m.hp <= 0) {
              m.alive = false;
              m.respawnTimer = Math.max(3, Number(m.respawnSec) || 12) * 25;
              if (globalThis.__RPG_RECORD_KILL_PROGRESS__) globalThis.__RPG_RECORD_KILL_PROGRESS__(p, m);
              const killPayload = JSON.stringify({ type: "mobKilled", mobId: m.id, xp: 0, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) });
              wss.clients.forEach(c => {
                if (c.readyState === WebSocket.OPEN && (c === ws || (c.pid && m.attackers.has(c.pid)))) {
                  const contributor = players.get(c.pid);
                  const api = globalThis.__RPG_PROFILE_API__;
                  if (contributor && contributor.name && api && typeof api.grantExperience === "function") {
                    const reward = Math.max(0, Math.min(100000, Math.floor(Number(m.xp) || 40)));
                    const result = api.grantExperience(contributor.name, reward);
                    const key = String(contributor.name).trim().toLowerCase();
                    if (result.ok && result.profiles[key]) c.send(JSON.stringify({ type: "xpUpdate", profile: result.profiles[key], gained: reward, mobId: m.id }));
                  }
                  c.send(killPayload);
                }
              });
              m.attackers.clear();
            }
          }
        });
        if (hitCount > 0) broadcast({ type: "mobsSync", mobs: sharedMobs }, null);
      } else if (msg.type === "hitMob") {
        const m = sharedMobs.find(x => x.id === msg.mobId);
        if (m && m.alive && !m.isNpc) {
          const r = Math.random();
          if (r < 0.15) {
            broadcast({ type: "combatText", gx: m.gx, gy: m.gy, text: "Промах!", color: "#cccccc", scale: 0.95 }, null);
            return;
          }
          const critPct = Math.min(75, Math.max(5, Number(msg.critChance) || (p.combatStats && p.combatStats.critChance) || 5));
          const isCrit = (r * 100) < critPct;
          const baseDmg = Math.max(1, Number(msg.dmg) || 10);
          const finalDmg = isCrit ? baseDmg * 2 : baseDmg;
          if (!m.attackers) m.attackers = new Set();
          m.attackers.add(pid);
          m.provokedBy = pid;
          m.provokedUntil = Date.now() + 10000;
          m.hp = Math.max(0, m.hp - finalDmg);
          broadcast({ type: "combatText", gx: m.gx, gy: m.gy, text: isCrit ? ("КРИТ! -" + finalDmg) : ("-" + finalDmg), color: isCrit ? "#ffae00" : "#ffffff", scale: isCrit ? 1.25 : 1.05 }, null);
          if (m.hp <= 0) {
            m.alive = false;
            m.respawnTimer = Math.max(3, Number(m.respawnSec) || 12) * 25;
            if (globalThis.__RPG_RECORD_KILL_PROGRESS__) globalThis.__RPG_RECORD_KILL_PROGRESS__(p, m);
            const killPayload = JSON.stringify({ type: "mobKilled", mobId: m.id, xp: 0, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) });
            wss.clients.forEach(c => {
              if (c.readyState === WebSocket.OPEN && (c === ws || (c.pid && m.attackers.has(c.pid)))) {
                const contributor = players.get(c.pid);
                const api = globalThis.__RPG_PROFILE_API__;
                if (contributor && contributor.name && api && typeof api.grantExperience === "function") {
                  const reward = Math.max(0, Math.min(100000, Math.floor(Number(m.xp) || 40)));
                  const result = api.grantExperience(contributor.name, reward);
                  const key = String(contributor.name).trim().toLowerCase();
                  if (result.ok && result.profiles[key]) c.send(JSON.stringify({ type: "xpUpdate", profile: result.profiles[key], gained: reward, mobId: m.id }));
                }
                c.send(killPayload);
              }
            });
            m.attackers.clear();
            if (m.isBoss) {
              broadcast({ type: "chat", id: "sys", name: "🏆 ПОБЕДА", text: "Босс «" + (m.mobName || "Страж") + "» повержен общими силами!" });
            }
            const activeDropList = (Array.isArray(m.customDrop) && m.customDrop.length > 0) ? m.customDrop : (savedMapData && savedMapData.dropTable);
            if (Array.isArray(activeDropList) && activeDropList.length > 0) {
              for (let d = 0; d < activeDropList.length; d++) {
                const drop = activeDropList[d];
                if (Math.random() * 100 <= (drop.chance || 35)) {
                  const droppedItem = { gx: m.gx, gy: m.gy, icon: drop.icon, name: drop.name, type: drop.type, val: drop.val };
                  if (globalThis.__RPG_REGISTER_DROP__) globalThis.__RPG_REGISTER_DROP__("default", droppedItem);
                  broadcast({ type: "dropSpawned", item: droppedItem }, null);
                  break;
                }
              }
            }
          }
          broadcast({ type: "mobsSync", mobs: sharedMobs }, null);
        }
      } else if (msg.type === "pvpHit") {
        const target = players.get(msg.targetId);
        if (target && target.hp > 0 && (target.mapId || "default") === (p.mapId || "default") && Math.max(Math.abs(p.gx - target.gx), Math.abs(p.gy - target.gy)) <= 5) {
          const dmg = Math.max(1, Math.min(2000, Number(p.combatStats && p.combatStats.totalAtk) || 10));
          target.hp = Math.max(0, Number(target.hp || 100) - dmg);
          broadcast({ type: "pvpDamage", attackerId: pid, attackerName: p.name, targetId: target.id, dmg: dmg }, null);
          broadcast({ type: "combatText", gx: target.gx, gy: target.gy, text: "PvP -" + dmg, color: "#ff1744", scale: 1.2 }, null);
        }
      }
    } catch (e) {}
  });

  ws.on("close", () => {
    if(players.has(pid)) globalThis.worldSession.persist(players.get(pid));
    if (globalThis.__RPG_PROFILE_API__ && typeof globalThis.__RPG_PROFILE_API__.flushNow === "function") { try { globalThis.__RPG_PROFILE_API__.flushNow(); } catch (e) {} }
    
    const existed = players.has(pid);
    players.delete(pid);
    ws.authenticated = false;
    if (existed) broadcast({ type: "leave", id: pid }, null);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("Сервер (единая логика боя) запущен на порту " + PORT);
});

