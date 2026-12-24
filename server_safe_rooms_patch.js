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
      skinId: mb.skinId || "", mobTag: mb.mobTag || "", mobName: mb.mobName || "",
      isBoss: !!mb.isBoss, respawnSec: num(mb.respawnSec, 12),
      alive: true, dir: 0, lastFlip: false, moving: false,
      isAttacking: false, lastAttackAt: 0, respawnTimer: 0,
      speed: clamp(num(mb.speed,3.6),0.1,6), customDrop:mb.customDrop||[], attackers: new Set()
    };
  }

  function collectSolidCells(md) {
    const cells = new Set(Array.isArray(md && md.walls) ? md.walls : []);
    for (const layer of [md && md.tiles, md && md.decor, md && md.over]) {
      if (!layer || typeof layer !== "object") continue;
      for (const [key, value] of Object.entries(layer)) if (value && value.solid === true) cells.add(key);
    }
    return cells;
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
          walls: collectSolidCells(md),
          groundItems: Array.isArray(md.items) ? md.items.map((it, idx) => Object.assign({ uid: "st_" + id + "_" + idx }, it)) : []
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
      if (!/^[\p{L}\p{N}_-]{2,24}$/u.test(key) || keys.includes(key)) {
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
    for (const key of keys) {
      profiles[key] = committed[key];
      const pl=g.players&&Array.from(g.players.values()).find(p=>p.name.toLowerCase()===key);
      if(pl)pl.equip=cloneJson(committed[key].equip||{});
      if(pl)for(const f of ["hp","maxHp","level"])if(Number.isFinite(committed[key][f]))pl[f]=committed[key][f];
    }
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

  g.__RPG_REGISTER_DROP__ = function(mapId, item) {
    const r = getRoom(mapId || "default");
    if (r) { r.groundItems = r.groundItems || []; r.groundItems.push(Object.assign({}, item)); }
  };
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

  function sanitizeDmg(p, _requestedDmg) {
    // Damage is derived from the trusted persisted profile, never from a
    // client-supplied dmg/critChance value.
    const api = g.__RPG_PROFILE_API__;
    const profile = api && typeof api.getByName === "function" ? api.getByName(p && p.name) : null;
    const equip = profile && profile.equip && typeof profile.equip === "object" ? profile.equip : {};
    const weapon = equip.weapon && typeof equip.weapon === "object" ? equip.weapon : {};
    const base = clamp(num(profile && profile.baseDamage, 10), 1, 1000);
    const weaponBonus = Object.values(equip).reduce((n,it)=>n+clamp(num(it?.atk,it===weapon?num(weapon.val,0):0),0,1000),0);
    const trustedBase = clamp(Math.floor((base+weaponBonus+5*(Math.max(1,num(profile?.level,1))-1)+2*num(profile?.statsAlloc?.str,0))*(p.rallyUntil>Date.now()?1.45:1)), 1, 2000);
    const req = num(_requestedDmg, trustedBase);
    if (req > trustedBase) {
      return clamp(Math.floor(req), trustedBase, Math.floor(trustedBase * 2.5));
    }
    return trustedBase;
  }

  function validMapPosition(mapId, gx, gy) {
    if (!Number.isInteger(gx) || !Number.isInteger(gy) || gx < 0 || gy < 0) return false;
    const md = typeof g.loadMapById === "function" ? g.loadMapById(mapId) : null;
    const cols = md && Number.isInteger(md.cols) && md.cols > 0 ? md.cols : 20;
    const rows = md && Number.isInteger(md.rows) && md.rows > 0 ? md.rows : 20;
    if (gx >= cols || gy >= rows) return false;
    const key = gx + "," + gy;
    const walls = getRoom(mapId).walls;
    if (walls.has(key)) return false;
    for (const layer of [md && md.tiles, md && md.decor, md && md.over]) {
      if (layer && layer[key] && layer[key].solid === true) return false;
    }
    return true;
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

  function recordKillProgress(player, mob) {
    if (!player || !player.name || !mob || mob.isNpc) return;
    const api = g.__RPG_PROFILE_API__;
    if (!api || typeof api.transactMany !== "function") return;
    const mapId = player.mapId || "default";
    const room = getRoom(mapId);
    const npcDefs = room && room.md && Array.isArray(room.md.mobs) ? room.md.mobs : [];
    const key = String(player.name).trim().toLowerCase();
    const qids = [];
    for (const def of npcDefs) {
      if (!def || !def.isNpc || !def.npcData) continue;
      const nd = def.npcData;
      if ((nd.questType || "kill") !== "kill") continue;
      const required = String(nd.targetTag || "").trim().toLowerCase();
      if (required && required !== String(mob.mobTag || "").trim().toLowerCase()) continue;
      qids.push({ id: String(nd.questId || ("q_" + (def.id || ""))).slice(0, 64), goal: Math.max(1, Math.floor(num(nd.goalCount, 1))) });
    }
    if(mob.skinId?.startsWith("rig:")){
      const coins=mob.isBoss?35:5+Math.floor(num(mob.xp,20)/8);
      const award=api.transactMany([key],ds=>{ds[key].gold=num(ds[key].gold,0)+coins});
      if(award.ok)send(player,{type:"playerProfile",profile:api.getByName(key)})
    }
    if (!qids.length) return;
    const tx = api.transactMany([key], drafts => {
      const prof = drafts[key];
      prof.quests = prof.quests && typeof prof.quests === "object" && !Array.isArray(prof.quests) ? prof.quests : {};
      for (const q of qids) {
        const st = prof.quests[q.id];
        if (!st || st.status !== "active") continue;
        st.progress = Math.min(q.goal, Math.max(0, Math.floor(num(st.progress, 0))) + 1);
      }
    });
    if (tx.ok) {
      api.flushNow();
      const profile = api.getByName(key);
      if (player.ws && player.ws.readyState === 1) player.ws.send(JSON.stringify({ type: "playerProfile", profile }));
    }
  }
  g.__RPG_RECORD_KILL_PROGRESS__ = recordKillProgress;

  function mitigate(p,damage){
    const profile=loadProfiles()[p.name.toLowerCase()];
    const armor=Object.values(profile?.equip||{}).reduce((v,item)=>v+Math.max(0,num(item?.def,0)),0);
    return Math.max(1,Math.round((damage-armor)*(p.wardUntil>Date.now()?p.wardFactor:1)));
  }
  g.mitigateDamage=mitigate;
  function send(p,obj){if(p?.ws?.readyState===1)p.ws.send(JSON.stringify(obj));}
  function persist(p){
    const key=p.name.toLowerCase(), profiles=loadProfiles();
    if(!profiles[key])profiles[key]={name:p.name,level:1,xp:0,maxXp:100,maxHp:p.maxHp,baseDamage:10,gold:0,bag:[],equip:{}};
    Object.assign(profiles[key],{worldVersion:"bay",mapId:p.mapId,gx:p.gx,gy:p.gy,hp:p.hp});
    scheduleSave();
  }
  function start(prof){
    if(prof?.mapId==="default"&&prof.worldVersion!=="bay")prof=null;
    let id=normMapId(prof?.mapId);
    if(id!=="default"&&!fs.existsSync(path.join(ROOT,"maps",id+".json")))id="default";
    const room=getRoom(id),md=room.md;
    let spawn=[prof?.mapId===id&&prof,md.spawn,{gx:9,gy:17}].find(v=>v&&validMapPosition(id,v.gx,v.gy));
    if(!spawn)for(let y=0;y<md.rows&&!spawn;y++)for(let x=0;x<md.cols;x++)if(validMapPosition(id,x,y)){spawn={gx:x,gy:y};break;}
    if(!spawn&&id!=="default")return start(null);
    return {id,md,mobs:id==="default"?g.sharedMobs:room.mobs,spawn:{gx:spawn?.gx??0,gy:spawn?.gy??0}};
  }
  function destination(p,pt,md,msg){
    if(!pt)return Number.isInteger(msg.gx)&&validMapPosition(msg.mapId,msg.gx,msg.gy)?msg:md.spawn||{gx:9,gy:17};
    const gx=clamp(p.gx,1,md.cols-2),gy=clamp(p.gy,1,md.rows-2);
    switch(pt.entrySide){
      case "top":return {gx,gy:2};
      case "bottom":return {gx,gy:md.rows-3};
      case "left":return {gx:2,gy};
      case "right":return {gx:md.cols-3,gy};
    }
    return {gx:pt.targetGx,gy:pt.targetGy};
  }
  function moveTo(p,id,gx,gy){
    if(!validMapPosition(id,gx,gy))return false;
    Object.assign(p,{mapId:id,gx,gy,x:gx*TS,y:gy*TS,moving:false,isAttacking:false});
    persist(p);
    const room=getRoom(id);
    send(p,{type:"mapUpdated",mapId:id,mapData:room.md,forceSpawn:{gx,gy}});
    send(p,{type:"mobsSync",mapId:id,mobs:id==="default"?g.sharedMobs:room.mobs});
    g.broadcast({type:"update",player:p},p.ws);
    return true;
  }
  g.worldSession={start,persist,moveTo,invalidate:id=>state.rooms.delete(id),refresh(id,md){
    state.rooms.delete(id);
    const r=getRoom(id);
    Object.assign(r,{md,walls:collectSolidCells(md),mobs:md.mobs.map(makeMob),groundItems:(md.items||[]).map((it,i)=>({...it,uid:"st_"+id+"_"+i}))});
  }};
  function gm(p,msg){
    const notice=text=>send(p,{type:"gmNotice",text});
    const list=()=>send(p,{type:"gmOnlineList",players:Array.from(g.players.values(),({id,name,mapId,gx,gy,hp,maxHp,level})=>({id,name,mapId,gx,gy,hp,maxHp,level}))});
    if(msg.type==="gmGetOnline")return list();
    if(msg.action==="broadcast"){
      const text=String(msg.text||"").trim().slice(0,240);
      if(text)g.broadcast({type:"chat",id:"sys",name:"Администрация",text});
      return;
    }
    const t=g.players.get(msg.targetId);
    if(!t)return notice("Игрок уже вышел");
    if(["goto","summon"].includes(msg.action)){
      const [a,b]=msg.action==="goto"?[p,t]:[t,p];
      if(!moveTo(a,b.mapId,b.gx,b.gy))return notice("Переход невозможен");
    }else if(["give","heal"].includes(msg.action)){
      persist(t);
      const key=t.name.toLowerCase();
      const tx=transactProfiles([key],d=>{
        const profile=d[key];
        if(msg.action==="heal"){profile.hp=t.maxHp;return;}
        const amount=Number(msg.gold||0);
        if(!Number.isSafeInteger(amount)||amount<0||amount>1000000000)return false;
        profile.gold=num(profile.gold,0)+amount;
        if(msg.item){
          const item=JSON.parse(fs.readFileSync(path.join(ROOT,"items_db.json"),"utf8")).find(x=>JSON.stringify(x)===JSON.stringify(msg.item));
          if(!item)return false;
          profile.bag ||= [];
          if(profile.bag.length>=100)return false;
          profile.bag.push(item);
        }
      });
      if(!tx.ok)return notice("Операция отклонена. Проверьте сумму, предмет и рюкзак.");
      if(msg.action==="heal"){t.hp=t.maxHp;send(t,{type:"hpSync",hp:t.hp,maxHp:t.maxHp});}
      flushProfilesNow();send(t,{type:"playerProfile",profile:getProfileByName(key)});
    }else return notice("Неизвестная команда");
    notice("Готово · "+t.name);list();
  }

  // Damage zones are fixed at wind-up. The server checks positions again at impact.
  function armory(p,msg){
    const key=p.name.toLowerCase(),api=g.__RPG_PROFILE_API__;
    const tell=text=>send(p,{type:"forgeNote",text});
    if(!rateOk(p.id,"forge",220)||p.hp<=0)return;
    const items=g.bayCatalogue().filter(o=>Number.isInteger(o.art)&&o.type==="equip");
    const kit=msg.kit===true, mage=p.heroClass==="mage";
    const grant=kit?[mage?1:0,mage?3:2,4,5].map(i=>items.find(o=>o.art===i)):[items.find(o=>o.id===msg.itemId)];
    if(grant.some(o=>!o))return tell("Вещь недоступна");
    const price=kit?0:Math.max(1,Math.floor(num(grant[0].price,100)));
    let reason="";
    const tx=api.transactMany([key],ds=>{
      const profile=ds[key];
      profile.bag ||= [];
      if(kit&&profile.bayKit){reason="Комплект уже получен";return false}
      if(profile.bag.length+grant.length>12){reason="Освободите место в рюкзаке";return false}
      if((profile.gold||0)<price){reason="Недостаточно золота";return false}
      profile.gold=(profile.gold||0)-price;
      if(kit)profile.bayKit=true;
      profile.bag.push(...cloneJson(grant))
    });
    if(!tx.ok)return tell(reason||"Покупка не выполнена");
    api.flushNow();
    send(p,{type:"playerProfile",profile:api.getByName(key)});
    tell(kit?"Комплект в рюкзаке":grant[0].name+" в рюкзаке")
  }
  function finishBayKill(p,m,room,roomClients){
          awardMobExperience(p, m);
          recordKillProgress(p, m); if (m && m.mobTag) { const rObj = getRoom(p.mapId || "default"); const iList = rObj && rObj.md && Array.isArray(rObj.md.interactives) ? rObj.md.interactives : []; let openedAny = false; iList.forEach(d => { if (d && d.kind === "door" && !d.opened && String(d.bossTag || "").trim().toLowerCase() === String(m.mobTag).trim().toLowerCase()) { d.opened = true; openedAny = true; } }); if (openedAny && g.players) { const sMsg = JSON.stringify({ type: "interactivesSync", interactives: iList }); for (const pl of g.players.values()) if ((pl.mapId || "default") === (p.mapId || "default") && pl.ws && pl.ws.readyState === 1) { pl.ws.send(sMsg); pl.ws.send(JSON.stringify({ type: "interactiveMsg", text: "🔓 Врата открылись после победы над боссом!", color: "#2ecc71" })); } } }
          if (p.ws && p.ws.readyState === 1) {
            p.ws.send(JSON.stringify({ type: "mobKilled", mobId: m.id, xp: 0, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) }));
          }
          const activeDrops = (Array.isArray(m.customDrop) && m.customDrop.length > 0) ? m.customDrop : (room.md && room.md.dropTable);
          if (Array.isArray(activeDrops) && activeDrops.length > 0) {
            for (let d = 0; d < activeDrops.length; d++) {
              const drop = activeDrops[d];
              if (Math.random() * 100 <= (drop.chance || 35)) {
                const droppedItem = { gx: m.gx, gy: m.gy, icon: drop.icon, name: drop.name, type: drop.type, val: drop.val };
                room.groundItems = room.groundItems || [];
                room.groundItems.push(Object.assign({}, droppedItem));
                const dropMsg = JSON.stringify({ type: "dropSpawned", item: droppedItem });
                roomClients.forEach(pl => pl.ws.send(dropMsg));
                break;
              }
            }
          }
  }
  function castBay(p,msg){
    if(p.hp<=0)return;
    const id=p.mapId||"default",mage=p.heroClass==="mage",now=Date.now();
    if(!["s1","s2","s3","s5","s6"].includes(msg.slot))return;
    let [kind,cd,radius,mult]=(mage?{
      s1:["comet",4500,4,2.4],s2:["frost",9000,3,0],s3:["heal",10000,0,0],s5:["bolt",11000,4,2],s6:["dome",18000,0,0]
    }:{
      s1:["cleave",5000,2,2.2],s2:["cyclone",8000,2,1.5],s3:["guard",12000,0,0],s5:["quake",10500,2,1.9],s6:["rally",16000,0,0]
    })[msg.slot];
    const cfg=!mage&&g.baySkillConfig?.()?.[msg.slot];
    let guardSeconds=5,guardFactor=.5;
    if(cfg){
      cd=1000*clamp(num(cfg.cd,cd/1000),1,120);
      if(kind==="cleave"||kind==="cyclone"){
        radius=clamp(num(cfg.radius,radius),1,6);
        mult=clamp(num(cfg.mult,mult),.1,10)
      }
      if(kind==="guard"){
        guardSeconds=clamp(num(cfg.radius,5),1,15);
        guardFactor=1-clamp(num(cfg.mult,50),10,90)/100
      }
    }
    const mobs=id==="default"?g.sharedMobs:getRoom(id).mobs;
    const distance=m=>Math.max(Math.abs(m.gx-p.gx),Math.abs(m.gy-p.gy));
    let targets=radius?mobs.filter(m=>m.alive&&!m.isNpc&&distance(m)<=radius):[];
    targets.sort((a,b)=>Number(b.id===msg.target)-Number(a.id===msg.target)||distance(a)-distance(b));
    if(msg.slot==="s1")targets=targets.slice(0,1);
    if(kind==="bolt")targets=targets.slice(0,3);
    const note=text=>send(p,{type:"forgeNote",text});
    if(radius&&!targets.length)return note("Нет цели в радиусе "+radius);
    if(kind==="heal"&&p.hp>=p.maxHp)return note("Здоровье полное");
    if(!rateOk(p.id,"cast",300)||!rateOk(p.id,"bay"+msg.slot,cd))return note("Умение перезаряжается");
    const group=Array.from(g.players.values()).filter(o=>(o.mapId||"default")===id);
    const emit=o=>group.forEach(other=>send(other,{mapId:id,...o}));
    const duration=kind==="dome"?4000:kind==="rally"?6500:kind==="guard"?guardSeconds*1000:1000;
    if(kind==="dome"||kind==="guard"){p.wardUntil=now+duration;p.wardFactor=mage ? .3 : guardFactor}
    if(kind==="rally")p.rallyUntil=now+duration;
    if(kind==="heal"){
      p.hp=Math.min(p.maxHp,p.hp+Math.ceil(p.maxHp*.35));persist(p);
      send(p,{type:"hpSync",hp:p.hp,maxHp:p.maxHp})
    }
    emit({type:"bayCastFx",kind,slot:msg.slot,cd,duration,owner:p.id,gx:p.gx,gy:p.gy,targets:targets.map(m=>[m.gx,m.gy])});
    if(!radius)return;
    p._lastCombatAt=now;
    const damage=Math.round(sanitizeDmg(p,0)*mult);
    for(const m of targets){
      if(kind==="frost"){
        m.rootedUntil=now+3500;delete m.cast;m.isAttacking=false;m.moving=false;
        m.nextGx=m.gx;m.nextGy=m.gy;m.x=m.gx*TS;m.y=m.gy*TS;continue
      }
      m.provokedBy=p.id;m.provokedUntil=now+10000;m.hp=Math.max(0,m.hp-damage);
      emit({type:"combatText",gx:m.gx,gy:m.gy,text:"−"+damage,color:"#ffe69f",scale:1.2});
      if(!m.hp){
        m.alive=false;delete m.cast;m.respawnTimer=Math.max(3,Number(m.respawnSec)||12)*25;
        if(id!=="default"){finishBayKill(p,m,getRoom(id),group);continue}
        awardMobExperience(p,m);recordKillProgress(p,m);
        send(p,{type:"mobKilled",mobId:m.id,xp:0,mobName:m.mobName,mobTag:m.mobTag,isBoss:!!m.isBoss})
      }
    }
    emit({type:"mobsSync",mobs})
  }

  const powers={
    wolf:["Бросок",4600,800,1.55],spider:["Паутина",6800,1100,1.2],
    orc:["Раскол земли",7500,1250,2.1],skeleton:["Костяной крест",6200,960,1.7],
    goblin:["Бомба",5700,1150,1.8],slime:["Кислотный всплеск",5200,950,1.35]
  };
  g.baySkill=function(m,target,party,now,id){
    const type=m.skinId?.startsWith("rig:")?m.skinId.slice(4):"";
    const def=powers[type];if(!def)return false;
    if(!m.alive||m.rootedUntil>now){delete m.cast;m.isAttacking=false;return false}
    const emit=o=>party.forEach(p=>send(p,{mapId:id,...o}));
    if(m.cast){
      const c=m.cast;
      if(now<c.until)return true;
      delete m.cast;m.lastAttackAt=now;m.atkTimer=23;m.isAttacking=true;
      emit({type:"bayImpact",cells:c.cells,kind:type});
      for(const p of party){
        if(p.hp<=0||!c.cells.some(([x,y])=>x===p.gx&&y===p.gy))continue;
        const dmg=mitigate(p,Math.round(m.dmg*def[3]));
        p.hp=Math.max(0,p.hp-dmg);p._lastCombatAt=now;
        if(type==="spider"){p.webUntil=now+1450;send(p,{type:"bayWeb",duration:1450,gx:p.gx,gy:p.gy})}
        persist(p);
        emit({type:"mobHitPlayer",mobId:m.id,targetId:p.id,dmg,hp:p.hp,isCrit:false});
        emit({type:"combatText",gx:p.gx,gy:p.gy,text:def[0]+" −"+dmg,color:"#ff856c",scale:1.05})
      }
      if(type==="wolf"){
        const dest=c.cells.filter(([x,y])=>!party.some(p=>p.gx===x&&p.gy===y)&&!(id==="default"?g.sharedMobs:getRoom(id).mobs).some(o=>o!==m&&o.alive&&o.gx===x&&o.gy===y)).pop();
        if(dest)Object.assign(m,{gx:dest[0],gy:dest[1],nextGx:dest[0],nextGy:dest[1],x:dest[0]*TS,y:dest[1]*TS})
      }
      return true
    }
    if(!target||target.hp<=0||m.moving||now<m.nextSkillAt)return false;
    const dx=Math.sign(target.gx-m.gx),dy=Math.sign(target.gy-m.gy);
    const dist=Math.max(Math.abs(target.gx-m.gx),Math.abs(target.gy-m.gy));
    if(dist>(type==="orc"?2:type==="wolf"?3:4))return false;
    const cells=[];
    if(type==="wolf"){
      for(let n=1;n<=3;n++){
        const x=m.gx+dx*n,y=m.gy+dy*n;
        if(!validMapPosition(id,x,y)||(dx&&dy&&(!validMapPosition(id,x-dx,y)||!validMapPosition(id,x,y-dy))))break;
        cells.push([x,y])
      }
    }else{
      const rad=type==="skeleton"||type==="orc"?2:1;
      for(let i=-rad;i<=rad;i++)for(let j=-rad;j<=rad;j++){
        if(type==="skeleton"&&i&&j)continue;
        if(type==="orc"&&i*i+j*j>5)continue;
        if(type==="slime"&&i*j)continue;
        if(type==="spider"&&Math.abs(i)+Math.abs(j)>1)continue;
        const x=(type==="orc"?m:target).gx+i,y=(type==="orc"?m:target).gy+j;
        if(validMapPosition(id,x,y))cells.push([x,y])
      }
    }
    if(!cells.length)return false;
    m.dir=calcDir(dx,dy);m.isAttacking=true;
    m.cast={kind:type,label:def[0],until:now+def[2],duration:def[2],cells};
    m.nextSkillAt=now+def[1];return true;
  };

  function patchIncoming(ws, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch (e) { return { skip: true }; }

    if(!msg||typeof msg!=="object")return {skip:true};
    const p = getPlayerByWs(ws);
    if (!p) return { skip: false, raw };

    if(msg.type==="bayCast"){castBay(p,msg);return {skip:true}}
    if(msg.type==="bayPurchase"){armory(p,msg);return {skip:true}}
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
      "saveSkeletonAnims","saveTerrainSets","uploadMapBg","uploadTile", "deleteMap", "saveItemsDb", "uploadItemIcon",
      "saveSkillsConfig", "saveMap", "uploadMobSkin", "gmGetOnline", "gmAction"
    ]);
    if (adminOnly.has(msg.type) && !state.adminSockets.has(ws)) {
      try { ws.send(JSON.stringify({ type: "adminAuthRequired", message: "Для этого действия необходим вход администратора." })); } catch (e) {}
      return { skip: true };
    }

    if(msg.type==="gmAction"||msg.type==="gmGetOnline"){gm(p,msg);return {skip:true};}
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
      // Quest completion and allocated combat stats are server-owned. A client
      // save must not overwrite progress or grant itself stat points.
      const trustedQuests = trusted.quests && typeof trusted.quests === "object" && !Array.isArray(trusted.quests) ? cloneJson(trusted.quests) : {};
      const incomingQuests = src.quests && typeof src.quests === "object" && !Array.isArray(src.quests) ? src.quests : {};
      for (const [qid, incoming] of Object.entries(incomingQuests).slice(0, 200)) {
        if (!incoming || incoming.status !== "active" || !/^[a-zA-Z0-9_-]{1,64}$/.test(qid)) continue;
        if (!trustedQuests[qid]) trustedQuests[qid] = { status: "active", progress: 0 };
      }
      clean.quests = trustedQuests;
      if (trusted.statsAlloc && typeof trusted.statsAlloc === "object") clean.statsAlloc = cloneJson(trusted.statsAlloc);
      else delete clean.statsAlloc;
      clean.gx = Number.isInteger(p.gx) ? p.gx : (Number.isInteger(trusted.gx) ? trusted.gx : 9);
      clean.gy = Number.isInteger(p.gy) ? p.gy : (Number.isInteger(trusted.gy) ? trusted.gy : 17);
      clean.mapId = normMapId(p.mapId || trusted.mapId || "default");
      clean.hp = clamp(num(p.hp, num(trusted.hp, 100)), 0, clamp(num(trusted.maxHp, 100), 1, 100000));
      const progressionDefaults = { level: 1, xp: 0, maxXp: 100, maxHp: 100, baseDamage: 10 };
      for (const [field, fallback] of Object.entries(progressionDefaults)) {
        // Never keep a client value if this profile has no trusted value yet.
        clean[field] = Number.isFinite(trusted[field]) ? trusted[field] : fallback;
      }

      profs[key] = {...trusted,...clean};
      scheduleSave();
      return { skip: true };
    }

    if (msg.type === "saveMap" && msg.mapData) {
      const md=msg.mapData;
      if(!Array.isArray(md.mobs)||!Array.isArray(md.walls)||![md.cols,md.rows].every(n=>Number.isInteger(n)&&n>=10&&n<=200)) {
        send(p,{type:"mapSwitchError",message:"Проверьте размер и данные карты."});return {skip:true};
      }
    }

    if (msg.type === "serverAllocateStat" && typeof msg.statKey === "string" && p && p.name && g.__RPG_PROFILE_API__) {
      const validStats = new Set(["str", "vit", "agi", "blk"]);
      if (!validStats.has(msg.statKey)) return { skip: true };
      const key = String(p.name).trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      const tx = api.transactMany([key], d => {
        const prof = d[key];
        const lvl = clamp(Math.floor(num(prof.level, 1)), 1, 25);
        const maxPts = Math.max(0, (lvl - 1) * 3);
        const sa = (prof.statsAlloc && typeof prof.statsAlloc === "object") ? prof.statsAlloc : { str: 0, vit: 0, agi: 0, blk: 0 };
        const spent = num(sa.str, 0) + num(sa.vit, 0) + num(sa.agi, 0) + num(sa.blk, 0);
        if (spent >= maxPts) return false;
        sa[msg.statKey] = num(sa[msg.statKey], 0) + 1;
        prof.statsAlloc = sa;
      });
      if (tx.ok) {

        api.flushNow();
        const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
      }
      return { skip: true };
    }

    if (msg.type === "serverRespawn" && p && p.name && g.__RPG_PROFILE_API__) {
      const key = String(p.name).trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      const room = getRoom(p.mapId || "default");
      if(p.hp>0) return {skip:true};
      const spwn = (room && room.md && room.md.spawn) || { gx: 9, gy: 17 };
      const tx = api.transactMany([key], d => {
        const mhp = Math.max(100, num(d[key].maxHp, 1000));
        d[key].hp = mhp;
        d[key].gx = spwn.gx;
        d[key].gy = spwn.gy;
        p.hp = mhp;
        p.gx = spwn.gx;
        p.gy = spwn.gy;
        p.x = spwn.gx * TS;
        p.y = spwn.gy * TS;
      });
      if (tx.ok) {
        if(msg.type==="serverRespawn") moveTo(p,p.mapId,p.gx,p.gy);
        api.flushNow();
        const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
      }
      return { skip: true };
    }

    if (msg.type === "rootMobs" && p) {
      if (p.hp<=0 || p.heroClass!=="mage" || !rateOk(p.id, "rootMobs", 9000)) return { skip: true };
      const rad = clamp(num(msg.radius, 3), 1, 5);
      const dur = clamp(num(msg.durationMs, 3500), 500, 6000);
      const until = Date.now() + dur;
      const mapId = p.mapId || "default";
      const list = (mapId === "default") ? (g.sharedMobs || []) : ((getRoom(mapId) && getRoom(mapId).mobs) || []);
      list.forEach(m => {
        if (m && m.alive && !m.isNpc && Math.max(Math.abs(m.gx - p.gx), Math.abs(m.gy - p.gy)) <= rad) {
          m.rootedUntil = until; delete m.cast; m.x=m.gx*TS;m.y=m.gy*TS;m.nextGx=m.gx;m.nextGy=m.gy;
          m.moving = false;
          m.isAttacking = false;
        }
      });
      return { skip: true };
    }

    if(p.hp<=0&&["useInteractive","healSelf","serverUseItem"].includes(msg.type))return {skip:true};
    if (msg.type === "useInteractive" && p && p.name && g.__RPG_PROFILE_API__) {
      const mapId = p.mapId || "default";
      const room = getRoom(mapId);
      const list = (room && room.md && Array.isArray(room.md.interactives)) ? room.md.interactives : [];
      const obj = list.find(o => o && (o.id === msg.id || (o.gx === Number(msg.gx) && o.gy === Number(msg.gy))));
      if (!obj) return { skip: true };
      if (Math.max(Math.abs(p.gx - obj.gx), Math.abs(p.gy - obj.gy)) > 2) return { skip: true };
      const now = Date.now();
      const key = String(p.name).trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;

      if (obj.kind === "fountain") {
        if (!rateOk(p.id, "fountain_" + obj.id, 25000)) {
          ws.send(JSON.stringify({ type: "interactiveMsg", text: "⏳ Источник восстанавливает силы (откат 25с).", color: "#7dd3fc" }));
          return { skip: true };
        }
        api.transactMany([key], d => {
          const mhp = num(d[key].maxHp, 1000);
          d[key].hp = mhp;
          p.hp = mhp;
        });
        api.flushNow();
        const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
        ws.send(JSON.stringify({ type: "playerProfile", profile: fp }));
        ws.send(JSON.stringify({ type: "combatText", gx: p.gx, gy: p.gy, text: "⛲ Полное исцеление!", color: "#38bdf8", scale: 1.2 }));
        return { skip: true };
      }

      if (obj.kind === "chest") {
        if ((obj.cooldownUntil || 0) > now) {
          const left = Math.ceil((obj.cooldownUntil - now) / 1000);
          ws.send(JSON.stringify({ type: "interactiveMsg", text: "📭 Сундук пуст. Появится через " + left + "с.", color: "#94a3b8" }));
          return { skip: true };
        }
        const goldAmt = Math.max(0, Math.floor(num(obj.gold, 0)));
        const rewIt = obj.rewardItem || null;
        const tx = api.transactMany([key], d => {
          d[key].bag = Array.isArray(d[key].bag) ? d[key].bag : [];
          if (rewIt && d[key].bag.length >= 12) return false;
          if (goldAmt > 0) d[key].gold = Math.max(0, num(d[key].gold, 0)) + goldAmt;
          if (rewIt) d[key].bag.push(cloneJson(rewIt));
        });
        if (!tx.ok) {
          ws.send(JSON.stringify({ type: "interactiveMsg", text: "🎒 Освободите место в рюкзаке!", color: "#ff7b72" }));
          return { skip: true };
        }
        obj.cooldownUntil = now + Math.max(5, num(obj.respawnSec, 60)) * 1000;
        api.flushNow();
        const fp = api.getByName(key); if (fp) { delete fp.gx; delete fp.gy; delete fp.mapId; }
        ws.send(JSON.stringify({ type: "playerProfile", profile: fp }));
        ws.send(JSON.stringify({ type: "combatText", gx: obj.gx, gy: obj.gy, text: "🧰 +" + goldAmt + " 💰" + (rewIt ? (" + " + rewIt.name) : ""), color: "#ffd700", scale: 1.2 }));
        const syncMsg = JSON.stringify({ type: "interactivesSync", interactives: list });
        for (const pl of g.players.values()) if ((pl.mapId || "default") === mapId && pl.ws && pl.ws.readyState === 1) pl.ws.send(syncMsg);
        return { skip: true };
      }

      if (obj.kind === "door") {
        ws.send(JSON.stringify({ type: "interactiveMsg", text: obj.opened ? "🔓 Врата открыты." : ("🚪 Закрыто! Победите босса" + (obj.bossTag ? (" [" + obj.bossTag + "]") : "") + "."), color: "#ffae00" }));
        return { skip: true };
      }
      return { skip: true };
    }

    if (msg.type === "healSelf" && p && p.name && g.__RPG_PROFILE_API__) {
      if (p.heroClass!=="mage" || !rateOk(p.id, "healSelf", 10000)) return { skip: true };
      const key = String(p.name).trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      api.transactMany([key], d => {
        const mhp = num(d[key].maxHp, 1000);
        const healAmt = Math.max(10, Math.round(mhp * 0.35));
        d[key].hp = Math.min(mhp, Math.max(1, num(d[key].hp, 0)) + healAmt);
        p.hp = d[key].hp;
      });
      api.flushNow();
      const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
      return { skip: true };
    }

    if (msg.type === "serverUseItem" && Number.isInteger(msg.bagIndex)) {
      const key = String(p.name || "").trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      if (!api || typeof api.transactMany !== "function") return { skip: true };
      let usedItem = null;
      const tx = api.transactMany([key], drafts => {
        const prof = drafts[key];
        prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
        if (msg.bagIndex < 0 || msg.bagIndex >= prof.bag.length) return false;
        const it = prof.bag[msg.bagIndex];
        if (!it || it.type === "equip") return false;
        usedItem = cloneJson(it);
        prof.bag.splice(msg.bagIndex, 1);
        if (usedItem.type === "heal") {
          const maxHp = clamp(num(prof.maxHp, 100), 1, 100000);
          prof.hp = Math.min(maxHp, Math.max(0, num(prof.hp, maxHp)) + clamp(num(usedItem.val, 0), 0, maxHp));
        } else if (usedItem.type === "atk") {
          prof.baseDamage = clamp(num(prof.baseDamage, 10) + clamp(num(usedItem.val, 0), 0, 1000), 1, 10000);
        }
      });
      if (!tx.ok || !usedItem) return { skip: true };
      if (usedItem.type === "lvl" && typeof api.grantExperience === "function") {
        const curP = api.getByName(key);
        const need = curP ? Math.max(1, num(curP.maxXp, 100) - num(curP.xp, 0)) : 100;
        api.grantExperience(p.name, need);
      }
      api.flushNow();
      const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
      return { skip: true };
    }

    if (msg.type === "serverEquipToggle") {
      const key = String(p.name || "").trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      if (!api || typeof api.transactMany !== "function") return { skip: true };
      const tx = api.transactMany([key], drafts => {
        const prof = drafts[key];
        prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
        prof.equip = (prof.equip && typeof prof.equip === "object") ? prof.equip : { weapon: null, armor: null, helmet: null, ring: null };
        if (msg.action === "equip" && Number.isInteger(msg.bagIndex)) {
          if (msg.bagIndex < 0 || msg.bagIndex >= prof.bag.length) return false;
          const it = prof.bag[msg.bagIndex];
          if (!it || it.type !== "equip") return false;
          const slot = ["weapon", "armor", "helmet", "ring"].includes(it.slot) ? it.slot : "weapon";
          const prev = prof.equip[slot];
          prof.equip[slot] = cloneJson(it);
          prof.bag.splice(msg.bagIndex, 1);
          if (prev) prof.bag.push(prev);
        } else if (msg.action === "unequip" && typeof msg.slot === "string") {
          const slot = ["weapon", "armor", "helmet", "ring"].includes(msg.slot) ? msg.slot : "";
          if (!slot || !prof.equip[slot] || prof.bag.length >= 12) return false;
          prof.bag.push(prof.equip[slot]);
          prof.equip[slot] = null;
        } else return false;
      });
      if (!tx.ok) return { skip: true };
      api.flushNow();
      const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
      return { skip: true };
    }

    if (msg.type === "serverNpcTrade") {
      const room = getRoom(p.mapId || "default");
      const merch = room && Array.isArray(room.mobs)
        ? room.mobs.find(m => m && m.isNpc && m.npcData && m.npcData.isMerchant && Math.max(Math.abs(p.gx - m.gx), Math.abs(p.gy - m.gy)) <= 6)
        : null;
      if (!merch) {
        ws.send(JSON.stringify({ type: "marketError", text: "Подойдите ближе к торговцу!" }));
        return { skip: true };
      }
      const key = String(p.name || "").trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      if (!api || typeof api.transactMany !== "function") return { skip: true };

      if (msg.action === "buy") {
        const shopItems = Array.isArray(merch.npcData.shopItems) && merch.npcData.shopItems.length > 0
          ? merch.npcData.shopItems
          : [{ icon: "🧪", name: "Эликсир", type: "heal", val: 50, price: 25 }, { icon: "🗡️", name: "Клинок", type: "atk", val: 12, price: 60 }, { icon: "📜", name: "Свиток", type: "lvl", val: 1, price: 100 }];
        const item = shopItems[Number(msg.itemIndex)];
        if (!item) return { skip: true };
        const price = Math.max(1, Math.floor(num(item.price, 25)));
        const tx = api.transactMany([key], drafts => {
          const prof = drafts[key];
          prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
          if (prof.bag.length >= 12) return false;
          if (num(prof.gold, 0) < price) return false;
          prof.gold -= price;
          const copy = cloneJson(item);
          delete copy.collected;
          prof.bag.push(copy);
        });
        if (!tx.ok) {
          ws.send(JSON.stringify({ type: "marketError", text: "Недостаточно золота или рюкзак переполнен!" }));
          return { skip: true };
        }
        api.flushNow();
        const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
        return { skip: true };
      } else if (msg.action === "sell") {
        const bagIdx = Number(msg.bagIndex);
        const tx = api.transactMany([key], drafts => {
          const prof = drafts[key];
          prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
          if (!Number.isInteger(bagIdx) || bagIdx < 0 || bagIdx >= prof.bag.length) return false;
          prof.bag.splice(bagIdx, 1);
          prof.gold = Math.max(0, num(prof.gold, 0)) + 15;
        });
        if (!tx.ok) return { skip: true };
        api.flushNow();
        const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
        return { skip: true };
      }
      return { skip: true };
    }

    if (msg.type === "serverPickupItem") {
      const room = getRoom(p.mapId || "default");
      if (!room) return { skip: true };
      room.groundItems = Array.isArray(room.groundItems) ? room.groundItems : [];
      const gx = Number(msg.gx), gy = Number(msg.gy);
      if (Math.max(Math.abs(p.gx - gx), Math.abs(p.gy - gy)) > 2) return { skip: true };
      const idx = room.groundItems.findIndex(it => it && it.gx === gx && it.gy === gy);
      if (idx === -1) return { skip: true };
      const item = room.groundItems[idx];
      const key = String(p.name || "").trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      if (!api || typeof api.transactMany !== "function") return { skip: true };

      const tx = api.transactMany([key], drafts => {
        const prof = drafts[key];
        prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
        if (item.type === "gold") {
          prof.gold = Math.max(0, num(prof.gold, 0)) + Math.max(1, num(item.val, 10));
        } else {
          if (prof.bag.length >= 12) return false;
          const cleanIt = cloneJson(item);
          delete cleanIt.uid; delete cleanIt.gx; delete cleanIt.gy; delete cleanIt.collected;
          prof.bag.push(cleanIt);
        }
      });
      if (!tx.ok) {
        ws.send(JSON.stringify({ type: "marketError", text: "Рюкзак переполнен (макс. 12 вещей)!" }));
        return { skip: true };
      }
      room.groundItems.splice(idx, 1);
      api.flushNow();
      const _fp = api.getByName(key); if (_fp) { _fp.gx = p.gx; _fp.gy = p.gy; _fp.mapId = p.mapId || "default"; } ws.send(JSON.stringify({ type: "playerProfile", profile: _fp }));
      const roomClients = Array.from(g.players.values()).filter(pl => (pl.mapId || "default") === (p.mapId || "default") && pl.ws && pl.ws.readyState === 1);
      const rmMsg = JSON.stringify({ type: "groundItemRemoved", gx, gy });
      roomClients.forEach(pl => pl.ws.send(rmMsg));
      return { skip: true };
    }

    if (msg.type === "serverQuestComplete" && msg.questId) {
      const qid = String(msg.questId).slice(0, 64);
      const room = getRoom(p.mapId || "default");
      const npcObj = room && Array.isArray(room.mobs)
        ? room.mobs.find(m => m && m.isNpc && m.npcData && (m.npcData.questId === qid || ("q_" + m.id) === qid))
        : null;
      if (!npcObj || !npcObj.npcData) {
        ws.send(JSON.stringify({ type: "questServerError", message: "Квестовый NPC не найден на текущей карте." }));
        return { skip: true };
      }
      const nd = npcObj.npcData;
      const dist = Math.max(Math.abs(p.gx - npcObj.gx), Math.abs(p.gy - npcObj.gy));
      if (dist > 6) {
        ws.send(JSON.stringify({ type: "questServerError", message: "Подойдите ближе к NPC для сдачи задания." }));
        return { skip: true };
      }
      const key = String(p.name || "").trim().toLowerCase();
      const api = g.__RPG_PROFILE_API__;
      if (!api || typeof api.transactMany !== "function") return { skip: true };

      const rewGold = clamp(Math.floor(num(nd.rewardGold, 0)), 0, 100000);
      const rewXp = clamp(Math.floor(num(nd.rewardXp, 0)), 0, 100000);
      const goal = Math.max(1, Math.floor(num(nd.goalCount, 1)));
      const qType = String(nd.questType || "kill");
      const rewItem = nd.rewardDbItem || (nd.rewardName ? {
        icon: nd.rewardIcon || "🗡️",
        name: String(nd.rewardName).slice(0, 48),
        type: String(nd.rewardType || "atk"),
        val: num(nd.rewardVal, 15)
      } : null);

      const txRes = api.transactMany([key], drafts => {
        const prof = drafts[key];
        prof.quests = (prof.quests && typeof prof.quests === "object") ? prof.quests : {};
        const prevQ = prof.quests[qid];
        if (prevQ && prevQ.status === "completed" && !nd.repeatable) return false;
        if (!prevQ || prevQ.status !== "active") return false;
        if (qType === "kill" && Math.max(0, Math.floor(num(prevQ.progress, 0))) < goal) return false;
        prof.bag = Array.isArray(prof.bag) ? prof.bag : [];
        if (qType === "deliver" && nd.targetItemName) {
          const tName = String(nd.targetItemName).trim().toLowerCase();
          let need = goal;
          for (let i = prof.bag.length - 1; i >= 0 && need > 0; i--) {
            if (prof.bag[i] && String(prof.bag[i].name || "").trim().toLowerCase() === tName) {
              prof.bag.splice(i, 1);
              need--;
            }
          }
          if (need > 0) return false;
        }
        if (rewItem && prof.bag.length >= 12) return false;
        if (rewItem) prof.bag.push(cloneJson(rewItem));
        prof.gold = Math.max(0, num(prof.gold, 0)) + rewGold;
        prof.quests[qid] = { status: "completed", progress: goal, completedAt: Date.now() };
      });

      if (!txRes.ok) {
        ws.send(JSON.stringify({ type: "questServerError", message: "Не удалось завершить квест (проверьте место в рюкзаке и условия)." }));
        return { skip: true };
      }
      if (rewXp > 0 && typeof api.grantExperience === "function") {
        api.grantExperience(p.name, rewXp);
      }
      api.flushNow();
      const freshProf = api.getByName(key);
      ws.send(JSON.stringify({ type: "playerProfile", profile: freshProf }));
      ws.send(JSON.stringify({ type: "questCompletedOk", questId: qid, title: nd.title || "Задание", rewardXp: rewXp, rewardGold: rewGold }));
      return { skip: true };
    }

    if (p.hp<=0 && ["state","switchMap","pvpHit","hitMob","aoeSkill"].includes(msg.type))return {skip:true};
    if (msg.type === "state") {
      const s = msg.state;
      if(p.webUntil>Date.now())return {skip:true};
      if (!s || typeof s !== "object" || Array.isArray(s)) return { skip: true };
      const mapId = p.mapId || "default";
      if(s.mapId && mapId!==s.mapId) return {skip:true};
      if (!validMapPosition(mapId, s.gx, s.gy) || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return { skip: true };
      const now = Date.now();
      const elapsed = clamp((now - (p._lastAcceptedStateAt || now - 100)) / 1000, 0.05, 0.6);
      const dx = Number(s.x) - num(p.x, Number(s.x));
      const dy = Number(s.y) - num(p.y, Number(s.y));
      // Allow normal client interpolation but reject abrupt position jumps.
      const maxTravel = 240 * elapsed + 10;
      if (!state.adminSockets.has(ws) && Math.hypot(dx, dy) > Math.max(70,maxTravel)) {
        send(p,{type:"positionSync",mapId:p.mapId,gx:p.gx,gy:p.gy});return {skip:true};
      }
      if (Math.abs(Number(s.x) - s.gx * TS) > TS * 1.25 || Math.abs(Number(s.y) - s.gy * TS) > TS * 1.25) return { skip: true };
      p._lastAcceptedStateAt = now;
      // HP, maxHP, level, equipment and map identity are server-owned.
      delete s.hp; delete s.maxHp; delete s.level; delete s.equip; delete s.mapId;
      return { skip: false, raw: JSON.stringify(msg) };
    }

    if (msg.type === "pvpHit") {
      if (!rateOk(p.id, "pvpHit", 500)) return { skip: true };
      const target = g.players && g.players.get(msg.targetId);
      if (!target || target === p || target.hp <= 0 || (target.mapId || "default") !== (p.mapId || "default")) return { skip: true };
      if (Math.max(Math.abs(p.gx - target.gx), Math.abs(p.gy - target.gy)) > 1) return { skip: true };
      const dmg = mitigate(target,sanitizeDmg(p, 0));
      target._lastCombatAt=p._lastCombatAt=Date.now(); target.hp = Math.max(0, num(target.hp, 100) - dmg);
      const api = g.__RPG_PROFILE_API__;
      if (api && typeof api.transactMany === "function") {
        const targetKey = String(target.name || "").trim().toLowerCase();
        const hpTx = api.transactMany([targetKey], drafts => { drafts[targetKey].hp = target.hp; });
        if (hpTx.ok) api.flushNow();
      }
      const event = { type: "pvpDamage", attackerId: p.id, attackerName: p.name, targetId: target.id, hp:target.hp,dmg };
      if (target.ws && target.ws.readyState === 1) target.ws.send(JSON.stringify(event));
      if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(event));
      return { skip: true };
    }

    if (msg.type === "switchMap") {
      const targetId = normMapId(msg.mapId);

      // Разрешаем только default и карты, реально существующие на диске.
      const mapFile = targetId === "default"
        ? path.join(ROOT, "map_data.json")
        : path.join(ROOT, "maps", targetId + ".json");

      if (!fs.existsSync(mapFile)) {
        ws.send(JSON.stringify({ type: "mapSwitchError", message: "Карта не найдена." }));
        return { skip: true };
      }

      const sourceMap = typeof g.loadMapById === "function" ? g.loadMapById(p.mapId || "default") : null;
      const portals = sourceMap && Array.isArray(sourceMap.portals) ? sourceMap.portals : [];
      const sourcePortal = portals.slice().sort((a,b)=>Math.hypot(a.gx-p.gx,a.gy-p.gy)-Math.hypot(b.gx-p.gx,b.gy-p.gy)).find(portal => {
        if (!portal || normMapId(portal.targetMapId) !== targetId) return false;
        const px1 = num(portal.gx, -999), py1 = num(portal.gy, -999);
        const px2 = px1 + Math.max(1, num(portal.w, 1)) - 1;
        const py2 = py1 + Math.max(1, num(portal.h, 1)) - 1;
        return p.gx >= (px1 - 1) && p.gx <= (px2 + 1) && p.gy >= (py1 - 1) && p.gy <= (py2 + 1);
      });
      if(!sourcePortal && !state.adminSockets.has(ws)) {
        send(p,{type:"mapSwitchError",message:"Подойдите к переходу."});return {skip:true};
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

      const {gx,gy}=destination(p,sourcePortal,md,msg);
      if(!moveTo(p,targetId,gx,gy)) send(p,{type:"mapSwitchError",message:"Точка выхода занята или вне карты."});
      return {skip:true};
    }

    if (msg.type === "hitMob") {
      p._lastCombatAt=Date.now();
      if (!rateOk(p.id, "hitMob", 200)) return { skip: true };
      const mapId = p.mapId || "default";
      if (mapId !== "default") {
        const room = getRoom(mapId);
        const m = room && room.mobs.find(x => String(x.id) === String(msg.mobId));
        if (!m || !m.alive || m.isNpc) return { skip: true };
        const dist = Math.max(Math.abs(p.gx - m.gx), Math.abs(p.gy - m.gy));
        if (dist > (p.heroClass==="mage"?4:2)) return { skip: true };
        const finalDmg = sanitizeDmg(p, msg.dmg)+(p.heroClass==="mage"?4:0);
        m.provokedBy = p.id;
        m.provokedUntil = Date.now() + 10000;
        m.hp = Math.max(0, m.hp - finalDmg);
        const roomClients = Array.from(g.players.values()).filter(pl => (pl.mapId || "default") === mapId && pl.ws && pl.ws.readyState === 1);
        const txt = JSON.stringify({ type: "combatText", gx: m.gx, gy: m.gy, text: "-" + finalDmg, color: "#ffffff", scale: 1.05 });
        roomClients.forEach(pl => pl.ws.send(txt));
        if (m.hp <= 0) {
          m.alive = false;
          m.respawnTimer = Math.max(3, Number(m.respawnSec) || 12) * 25;
          finishBayKill(p,m,room,roomClients);
        }
        const sync = JSON.stringify({ type: "mobsSync", mapId, mobs: room.mobs });
        roomClients.forEach(pl => pl.ws.send(sync));
        return { skip: true };
      }
      const mob = (g.sharedMobs || []).find(m => String(m.id) === String(msg.mobId));
      if (!mob || !mob.alive || mob.isNpc || Math.max(Math.abs(p.gx - mob.gx), Math.abs(p.gy - mob.gy)) > 5) return { skip: true };
      msg.dmg = sanitizeDmg(p, msg.dmg);
      delete msg.critChance;
    }

    if (msg.type === "aoeSkill") {
      p._lastCombatAt=Date.now();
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
              recordKillProgress(p, m);
              if (p.ws && p.ws.readyState === 1) {
                p.ws.send(JSON.stringify({ type: "mobKilled", mobId: m.id, xp: 0, mobTag: m.mobTag || "", mobName: m.mobName || "", isBoss: Boolean(m.isBoss) }));
              }
            }
          }
        });
        if (hitCount > 0) {
          const sync = JSON.stringify({ type: "mobsSync", mapId, mobs: room.mobs });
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
    const api = g.__RPG_PROFILE_API__;
    if (!api || !g.players) return;
    const now = Date.now();
    for (const pl of g.players.values()) {
      if (!pl || !pl.name || (pl._lastCombatAt && now - pl._lastCombatAt < 4000)) continue;
      const key = String(pl.name).trim().toLowerCase();
      const prof = api.getByName(key);
      if (pl.hp>0 && prof && num(prof.hp, 0) > 0 && num(prof.hp, 0) < num(prof.maxHp, 1000)) {
        api.transactMany([key], d => {
          const mhp = num(d[key].maxHp, 1000);
          d[key].hp = Math.min(mhp, num(d[key].hp, 0) + Math.max(10, Math.floor(mhp * 0.04)));
          pl.hp = d[key].hp;
        });
        send(pl,{type:"hpSync",hp:pl.hp,maxHp:prof.maxHp||pl.maxHp});
      }
    }
  }, 4500);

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
          if(!m.alive)delete m.cast;
          if ((m.rootedUntil || 0) > now) { delete m.cast; m.moving = false; m.isAttacking = false; continue; }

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
          if(g.baySkill(m,targetP,roomPlayers,now,mapId))continue;

          if (m.moving) {
            const dx = m.nextGx * TS - m.x, dy = m.nextGy * TS - m.y;
            const spd = m.speed;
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
              m.isAttacking = now-(m.lastAttackAt||0)<480;
              if (now - (m.lastAttackAt || 0) >= 1100) {
                m.lastAttackAt = now;
                m.isAttacking = true;
                const r = Math.random();
                if (r < 0.15) {
                  const dodMsg = JSON.stringify({ type: "combatText", gx: targetP.gx, gy: targetP.gy, text: "Уклонение!", color: "#4fc3f7", scale: 1.05 });
                  roomPlayers.forEach(rp => { if (rp.ws && rp.ws.readyState === 1) rp.ws.send(dodMsg); });
                } else {
                  const critPct = Math.min(80, Math.max(0, Number(m.critChance ?? 5)));
                  const isCrit = (Math.random() * 100) < critPct;
                  const baseDmg = Math.max(1, Number(m.dmg) || 4);
                  const dmg = mitigate(targetP,isCrit ? baseDmg * 2 : baseDmg);
                  targetP._lastCombatAt = now;
                  targetP.hp = Math.max(0, num(targetP.hp, 100) - dmg);
                  const hpApi = g.__RPG_PROFILE_API__;
                  const hpKey = String(targetP.name || "").trim().toLowerCase();
                  if (hpApi && hpKey && typeof hpApi.transactMany === "function") {
                    const hpTx = hpApi.transactMany([hpKey], drafts => { drafts[hpKey].hp = targetP.hp; });
                    if (hpTx.ok) hpApi.flushNow();
                  }
                  const hitMsg = JSON.stringify({ type: "mobHitPlayer", mobId: m.id, targetId: targetP.id,hp:targetP.hp, dmg, isCrit });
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
                if(cand.x!==m.gx&&cand.y!==m.gy&&(room.walls.has(cand.x+","+m.gy)||room.walls.has(m.gx+","+cand.y)))continue;
                if(room.md.portals?.some(pt=>pt.gx===cand.x&&pt.gy===cand.y))continue;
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

        const syncPayload = JSON.stringify({ type: "mobsSync", mapId, mobs: room.mobs });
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
