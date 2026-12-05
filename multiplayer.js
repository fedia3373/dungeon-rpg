const remotePlayers = new Map();
let myPlayerId = null;
let myNickName = localStorage.getItem("rpg_nickname") || "";
let socket = null;
let pvpTargetPlayerId = null;

window.isMobHost = function() { return false; };

const loginModal = document.createElement("div");
loginModal.id = "login-modal";
loginModal.style.cssText = "display:flex;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:60;align-items:center;justify-content:center;";
loginModal.innerHTML = `<div class="modal-box" style="max-width:290px !important;text-align:center;">
  <div style="font-size:24px;margin-bottom:4px;">⚔️</div>
  <div style="font-size:16px;font-weight:bold;color:#ffe58f;margin-bottom:8px;">Вход в подземелье</div>
  <input id="nick-input" type="text" maxlength="14" placeholder="Имя героя..." style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1.5px solid #d4af37;background:#10141a;color:#fff;font-size:14px;text-align:center;margin-bottom:8px;outline:none;">
  <input id="srv-input" type="text" placeholder="ws://127.0.0.1:8000" style="width:100%;box-sizing:border-box;padding:7px;border-radius:8px;border:1px solid #485261;background:#0c0f14;color:#54a0ff;font-size:12px;text-align:center;margin-bottom:10px;outline:none;">
  <button id="enter-game-btn" style="width:100%;padding:9px;background:linear-gradient(180deg,#2ecc71,#27ae60);border:none;border-radius:8px;color:#fff;font-size:15px;font-weight:bold;cursor:pointer;">Войти в игру</button>
</div>`;
document.body.appendChild(loginModal);
isUiOpen = true;

const nickInput = document.getElementById("nick-input");
if (myNickName) nickInput.value = myNickName;
const srvInpEl = document.getElementById("srv-input");
if (srvInpEl) {
  srvInpEl.value = localStorage.getItem("rpg_server_url") || "ws://127.0.0.1:8000";
  if (location.port === "8000" || location.hostname.includes("loca.lt")) srvInpEl.style.display = "none";
}

function applyServerMobs(serverMobs) {
  if (!Array.isArray(serverMobs) || !Array.isArray(enemies)) return;
  for (let i = 0; i < serverMobs.length; i++) {
    const sm = serverMobs.at(i);
    const local = enemies.find(e => e.id === sm.id);
    if (local) {
      const wasDead = !local.alive && sm.alive;
      local.hp = sm.hp; local.maxHp = sm.maxHp; local.alive = sm.alive;
      if (!local.alive && hero.targetEnemy === local) hero.targetEnemy = null;
      local.gx = sm.gx; local.gy = sm.gy;
      local.targetX = sm.x; local.targetY = sm.y; if (typeof local.x !== "number" || Math.abs(sm.x - local.x) > 80 || Math.abs(sm.y - local.y) > 80) { local.x = sm.x; local.y = sm.y; }
      if (wasDead) { local.targetX = sm.x; local.targetY = sm.y; if (typeof local.x !== "number" || Math.abs(sm.x - local.x) > 80 || Math.abs(sm.y - local.y) > 80) { local.x = sm.x; local.y = sm.y; } }
      local.dir = sm.dir; local.lastFlip = sm.lastFlip;
      local.moving = sm.moving; local.isAttacking = sm.isAttacking;
    }
  }
}

function connectToGameServer() {
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  socket = new WebSocket(proto + "//" + location.host);

  socket.onopen = function() {
    if (typeof addChatLine === "function") addChatLine("", "Подключено к серверу!", "#2ecc71");
    if (myNickName) socket.send(JSON.stringify({ type: "setName", name: myNickName }));
  };

  socket.onmessage = function(event) {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === "init") {
        myPlayerId = msg.id;
        remotePlayers.clear();
        for (let i = 0; i < msg.players.length; i++) {
          const p = msg.players.at(i);
          if (p.id !== myPlayerId) remotePlayers.set(p.id, p);
        }
        if (msg.mobs) applyServerMobs(msg.mobs);
      } else if (msg.type === "join" || msg.type === "update") {
        if (msg.player && msg.player.id !== myPlayerId) {
          let ex = remotePlayers.get(msg.player.id);
          if (!ex) remotePlayers.set(msg.player.id, msg.player);
          else Object.assign(ex, msg.player);
        }
      } else if (msg.type === "leave") {
        remotePlayers.delete(msg.id);
        if (pvpTargetPlayerId === msg.id) pvpTargetPlayerId = null;
      } else if (msg.type === "mobsSync") {
        applyServerMobs(msg.mobs);
      } else if (msg.type === "mobKilled") {
        if (typeof gainXp === "function") gainXp(msg.xp || 40);
      } else if (msg.type === "combatText") {
        if (typeof spawnFloatingText === "function") {
          spawnFloatingText(msg.gx, msg.gy, msg.text, msg.color, msg.scale);
        }
      } else if (msg.type === "mobHitPlayer") {
        if (msg.targetId === myPlayerId && hero.hp > 0) {
          hero.hp = Math.max(0, hero.hp - msg.dmg); updateStatusBar();
        }
      } else if (msg.type === "pvpDamage") {
        if (msg.targetId === myPlayerId && hero.hp > 0) {
          hero.hp = Math.max(0, hero.hp - msg.dmg);
          updateStatusBar();
          if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "PvP -" + msg.dmg, "#ff1744", 1.2);
        }
      }
    } catch (e) {}
  };

  socket.onclose = function() {
    if (typeof addChatLine === "function") addChatLine("", "Нет связи с сервером (повтор...)", "#e74c3c"); setTimeout(connectToGameServer, 2000); };
}

document.getElementById("enter-game-btn").onclick = function() {
  const val = nickInput.value.trim() || ("Герой" + Math.floor(10 + Math.random() * 89));
  myNickName = val;
  localStorage.setItem("rpg_nickname", val);
  updateStatusBar();
  loginModal.style.display = "none";
  isUiOpen = false;
  connectToGameServer();
};

const origStatusForNick = updateStatusBar;
window.updateStatusBar = function() {
  origStatusForNick();
  const titleEl = document.getElementById("lvl-text");
  if (titleEl && myNickName) titleEl.innerText = myNickName + " • " + hero.level + " ур.";
};
if (myNickName) updateStatusBar();

// Плавная интерполяция позиций и анимаций серверных мобов
setInterval(function() {
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies.at(i);
    if (!en.alive) continue;
    if (typeof en.targetX === "number" && typeof en.targetY === "number") { en.x += (en.targetX - en.x) * 0.35; en.y += (en.targetY - en.y) * 0.35; } if (false) {
      const dx = en.srvX - en.x, dy = en.srvY - en.y;
      if (Math.abs(dx) > 90 || Math.abs(dy) > 90) { en.x = en.srvX; en.y = en.srvY; }
      else {  }
    }
    en.animTimer++;
    if (en.animTimer >= (en.moving ? 14 : 45)) { en.frame = (en.frame + 1) % 4; en.animTimer = 0; }
    if (en.isAttacking) {
      if (en.animTimer % 8 === 0) en.atkFrame = (en.atkFrame + 1) % 4;
    } else { en.atkFrame = 0; }
  }
}, 20);

canvas.addEventListener("touchstart", function(e) {
  if (isUiOpen || e.target !== canvas) return;
  const t = e.touches.item(0);
  const wx = (t.clientX - canvas.width / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2) - OX;
  const wy = (t.clientY - canvas.height / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2) - OY;
  const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);
  let clickedPlayer = null;
  remotePlayers.forEach(rp => {
    if (rp.hp > 0 && Math.abs(cgx - rp.gx) <= 1 && (cgy === rp.gy || cgy === rp.gy - 1)) clickedPlayer = rp;
  });
  if (clickedPlayer) {
    pvpTargetPlayerId = clickedPlayer.id;
    hero.targetEnemy = null;
    hero.targetGx = clickedPlayer.gx; hero.targetGy = clickedPlayer.gy;
  } else { pvpTargetPlayerId = null; }
}, true);

setInterval(function() {
  if (!socket || socket.readyState !== WebSocket.OPEN || !pvpTargetPlayerId) return;
  const targetRp = remotePlayers.get(pvpTargetPlayerId);
  if (!targetRp || targetRp.hp <= 0) { pvpTargetPlayerId = null; return; }
  const dist = Math.max(Math.abs(hero.gx - targetRp.gx), Math.abs(hero.gy - targetRp.gy));
  if (dist <= 1 && !hero.moving) {
    hero.targetGx = hero.gx; hero.targetGy = hero.gy;
    let hx = Math.sign(targetRp.gx - hero.gx);
    hero.dir = getDir(hx, Math.sign(targetRp.gy - hero.gy));
    if (hx < 0) hero.lastFlip = true; else if (hx > 0) hero.lastFlip = false;
    if (!hero.isAttacking && hero.atkCooldown === 0) {
      hero.isAttacking = true; hero.atkFrame = 0; hero.atkTimer = 0;
      const isCrit = Math.random() > 0.95;
      const dmg = isCrit ? heroDamage * 2 : heroDamage;
      socket.send(JSON.stringify({ type: "pvpHit", targetId: targetRp.id, dmg: dmg }));
      if (typeof spawnFloatingText === "function") spawnFloatingText(targetRp.gx, targetRp.gy, isCrit ? ("КРИТ PvP! -" + dmg) : ("-" + dmg), "#ffae00", isCrit ? 1.25 : 1.05);
    }
  } else if (!hero.moving) {
    hero.targetGx = targetRp.gx; hero.targetGy = targetRp.gy;
    if (typeof findPathAStar === "function") hero.path = findPathAStar(hero.gx, hero.gy, targetRp.gx, targetRp.gy, null, true);
  }
}, 80);

let prevMobHps = new Map(); if (false)
setInterval(function() {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies.at(i);
    const oldHp = prevMobHps.has(en.id) ? prevMobHps.get(en.id) : en.hp;
    if (en.hp < oldHp) {
      const diff = oldHp - en.hp;
      en.hp = oldHp; en.alive = true;
      socket.send(JSON.stringify({ type: "hitMob", mobId: en.id, dmg: diff }));
    }
    prevMobHps.set(en.id, en.hp);
  }
}, 40);

setInterval(function() {
  if (socket && socket.readyState === WebSocket.OPEN && myNickName) {
    socket.send(JSON.stringify({
      type: "state",
      state: {
        name: myNickName, level: hero.level,
        gx: hero.gx, gy: hero.gy, x: hero.x, y: hero.y,
        dir: hero.dir, lastFlip: hero.lastFlip,
        moving: hero.moving || (Array.isArray(hero.path) && hero.path.length > 0),
        isAttacking: hero.isAttacking, hp: hero.hp, maxHp: hero.maxHp
      }
    }));
  }
}, 65);

const origCharDraw = drawChar;
function drawPlayerTag(px, py, label, color, hp, maxHp) {
  const tx = px + OX + TILE_SIZE / 2, ty = py + OY - 48;
  ctx.save();
  ctx.font = "bold 11px sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.strokeText(label, tx, ty);
  ctx.fillStyle = color; ctx.fillText(label, tx, ty);
  if (typeof hp === "number" && typeof maxHp === "number" && maxHp > 0) {
    ctx.fillStyle = "rgba(0,0,0,0.75)"; ctx.fillRect(tx - 21, ty + 4, 42, 6);
    ctx.fillStyle = "#2ecc71"; ctx.fillRect(tx - 20, ty + 5, 40 * Math.max(0, Math.min(1, hp / maxHp)), 4);
  }
  ctx.restore();
}


function drawAllRemotePlayers() {
  remotePlayers.forEach(rp => {
    if (typeof rp.frame !== "number") { rp.frame = 0; rp.animTimer = 0; }
    rp.animTimer++;
    if (rp.animTimer >= (rp.moving ? 18 : 54)) { rp.frame = (rp.frame + 1) % 4; rp.animTimer = 0; }
    rp.atkFrame = rp.isAttacking ? (Math.floor(rp.animTimer / 8) % 4) : 0;

    if (pvpTargetPlayerId === rp.id) {
      ctx.save(); ctx.strokeStyle = "#ff3b30"; ctx.lineWidth = 3;
      ctx.strokeRect(OX + rp.gx * TILE_SIZE + 2, OY + rp.gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.restore();
    }

    const fakeChar = {
      isEnemy: false,
      x: rp.x, y: rp.y,
      dir: rp.dir || 0,
      lastFlip: rp.lastFlip || false,
      moving: rp.moving || false,
      isAttacking: rp.isAttacking || false,
      frame: rp.frame,
      atkFrame: rp.atkFrame,
      path: new Array()
    };
    origCharDraw(fakeChar);
    drawPlayerTag(rp.x, rp.y, (rp.name || "Игрок") + " [" + (rp.level || 1) + "]", "#54a0ff", rp.hp, rp.maxHp);
  });
}
