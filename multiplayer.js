const remotePlayers = new Map();
let myPlayerId = null;
let myNickName = localStorage.getItem("rpg_nickname") || "";
let accountPassword = "";
let accountAuthMode = "login";
let socket = null;
let pvpTargetPlayerId = null;

window.isMobHost = function() { return false; };

const loginModal = document.createElement("div");
loginModal.id = "login-modal";
loginModal.style.cssText = "display:flex;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.9);z-index:60;align-items:center;justify-content:center;";
loginModal.innerHTML = '<div class="modal-box" style="max-width:320px !important;text-align:center;">' +
  '<div style="font-size:24px;margin-bottom:4px;">⚔️</div>' +
  '<div style="font-size:16px;font-weight:bold;color:#ffe58f;margin-bottom:8px;">Аккаунт игрока</div>' +
  '<input id="nick-input" type="text" maxlength="16" autocomplete="username" placeholder="Логин (3–16 символов)" style="width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1.5px solid #d4af37;background:#10141a;color:#fff;font-size:14px;text-align:center;margin-bottom:8px;outline:none;">' +
  '<input id="account-password" type="password" maxlength="128" autocomplete="current-password" placeholder="Пароль (минимум 12 символов)" style="width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid #485261;background:#10141a;color:#fff;font-size:14px;text-align:center;margin-bottom:8px;outline:none;">' +
  '<select id="account-mode" style="width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid #485261;background:#10141a;color:#fff;margin-bottom:8px;"><option value="login">Войти в аккаунт</option><option value="register">Создать аккаунт</option></select>' +
  '<input id="srv-input" type="text" placeholder="ws://127.0.0.1:8000" style="width:100%;box-sizing:border-box;padding:7px;border-radius:8px;border:1px solid #485261;background:#0c0f14;color:#54a0ff;font-size:12px;text-align:center;margin-bottom:8px;outline:none;">' +
  '<div id="auth-status" style="min-height:18px;color:#ffcc80;font-size:12px;margin-bottom:7px;"></div>' +
  '<button id="enter-game-btn" style="width:100%;padding:9px;background:linear-gradient(180deg,#2ecc71,#27ae60);border:none;border-radius:8px;color:#fff;font-size:15px;font-weight:bold;cursor:pointer;">Продолжить</button>' +
'</div>';
document.body.appendChild(loginModal);
isUiOpen = true;

const nickInput = document.getElementById("nick-input");
const passwordInput = document.getElementById("account-password");
const authModeInput = document.getElementById("account-mode");
const authStatus = document.getElementById("auth-status");
const srvInput = document.getElementById("srv-input");
if (myNickName) nickInput.value = myNickName;
srvInput.value = localStorage.getItem("rpg_server_url") || "ws://127.0.0.1:8000";
if (location.port === "8000" || location.hostname.includes("loca.lt")) {
  srvInput.style.display = "none";
}

function applyServerMobs(serverMobs) {
  if (window.isEditorMode || !Array.isArray(serverMobs) || !Array.isArray(enemies)) return;
  const srvIds = new Set(serverMobs.map(m => m.id));
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!srvIds.has(enemies[i].id)) enemies.splice(i, 1);
  }
  serverMobs.forEach(sm => {
    if (!enemies.find(e => e.id === sm.id) && typeof createEnemy === "function") {
      enemies.push(createEnemy(sm.id, sm.gx, sm.gy, sm.maxHp || 60));
    }
  });
  for (let i = 0; i < serverMobs.length; i++) {
    const sm = serverMobs.at(i);
    const local = enemies.find(e => e.id === sm.id);
    if (local) {
      const wasDead = !local.alive && sm.alive;
      local.hp = sm.hp; local.maxHp = sm.maxHp; local.alive = sm.alive;
      if (!local.alive && hero.targetEnemy === local) hero.targetEnemy = null;
      local.gx = sm.gx; local.gy = sm.gy;
      local.nextGx = sm.nextGx; local.nextGy = sm.nextGy;
      local.srvX = sm.x; local.srvY = sm.y;
      if (wasDead || typeof local.x !== "number" || Math.abs(sm.x - local.x) > 95 || Math.abs(sm.y - local.y) > 95) {
        local.x = sm.x; local.y = sm.y;
      }
      if (sm.moving) local._lastMoveAt = Date.now();
      local.dir = sm.dir; local.lastFlip = sm.lastFlip;
      local.moving = sm.moving || (!sm.isAttacking && (Date.now() - (local._lastMoveAt || 0) < 140));
      local.isAttacking = sm.isAttacking;
      if (sm.mobName !== undefined) local.mobName = sm.mobName;
      if (sm.mobTag !== undefined) local.mobTag = sm.mobTag;
      if (sm.scale !== undefined) local.scale = sm.scale;
      if (sm.isBoss !== undefined) local.isBoss = sm.isBoss;
      if (sm.isNpc !== undefined) local.isNpc = sm.isNpc;
      if (sm.npcData !== undefined) local.npcData = sm.npcData;
    }
  }
}

function connectToGameServer() {
  const wsTarget = (location.port === "8000" || location.hostname.includes("loca.lt"))
    ? ((location.protocol === "https:" ? "wss:" : "ws:") + "//" + location.host)
    : (window.GAME_SERVER_URL || "ws://127.0.0.1:8000");

  if (typeof addChatLine === "function") addChatLine("", "Связь с " + wsTarget + "...", "#9aa5b1");
  socket = new WebSocket(wsTarget);

  socket.onopen = function() {
    if (typeof addChatLine === "function") addChatLine("", "Подключено к серверу. Проверяем аккаунт...", "#2ecc71");
    const type = accountAuthMode === "register" ? "accountRegister" : "accountLogin";
    socket.send(JSON.stringify({ type, username: myNickName, password: accountPassword }));
  };

  socket.onmessage = function(event) {
    try {
      const msg = JSON.parse(event.data);
      if (msg.type === "authError") {
        if (authStatus) authStatus.textContent = msg.message || "Ошибка входа.";
        const enterBtn = document.getElementById("enter-game-btn");
        if (enterBtn) { enterBtn.disabled = false; enterBtn.textContent = "Продолжить"; }
      } else if (msg.type === "authSuccess") {
        if (msg.username) myNickName = msg.username;
        accountAuthMode = "login";
        if (authModeInput) authModeInput.value = "login";
        if (authStatus) authStatus.textContent = "Вход выполнен. Загружаем персонажа...";
      } else if (msg.type === "init") {
        if (msg.playerName) {
          myNickName = msg.playerName;
          localStorage.setItem("rpg_nickname", myNickName);
        }
        loginModal.style.display = "none";
        isUiOpen = false;
        if (authStatus) authStatus.textContent = "";
        const enterBtn = document.getElementById("enter-game-btn");
        if (enterBtn) { enterBtn.disabled = false; enterBtn.textContent = "Продолжить"; }
        updateStatusBar();
        myPlayerId = msg.id;
        remotePlayers.clear();
        for (let i = 0; i < msg.players.length; i++) {
          const p = msg.players.at(i);
          if (p.id !== myPlayerId) remotePlayers.set(p.id, p);
        }
        if (msg.mapData && typeof applyMapData === "function") applyMapData(msg.mapData);
        if (msg.mobs) applyServerMobs(msg.mobs);
      } else if (msg.type === "mapUpdated") {
        if (msg.mapData && typeof applyMapData === "function") applyMapData(msg.mapData);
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
      } else if (msg.type === "xpUpdate") {
        if (msg.profile && typeof msg.profile === "object") {
          hero.level = Number(msg.profile.level) || hero.level || 1;
          hero.xp = Number(msg.profile.xp) || 0;
          hero.maxXp = Number(msg.profile.maxXp) || hero.maxXp || 100;
          hero.hp = Number(msg.profile.hp) || hero.hp || 0;
          hero.maxHp = Number(msg.profile.maxHp) || hero.maxHp || 100;
          if (typeof heroDamage !== "undefined") heroDamage = Number(msg.profile.baseDamage) || heroDamage;
          if (typeof updateStatusBar === "function") updateStatusBar();
          if (typeof updateXpBar === "function") updateXpBar();
          if (typeof spawnFloatingText === "function" && msg.gained) spawnFloatingText(hero.gx, hero.gy - 0.5, "+" + msg.gained + " XP", "#42a5f5", 1.05);
        }
      } else if (msg.type === "mobKilled") {
      } else if (msg.type === "combatText") {
        if (typeof spawnFloatingText === "function") spawnFloatingText(msg.gx, msg.gy, msg.text, msg.color, msg.scale);
      } else if (msg.type === "mobHitPlayer") {
        if (msg.targetId === myPlayerId && hero.hp > 0) { hero.hp = Math.max(0, hero.hp - msg.dmg); updateStatusBar(); }
      } else if (msg.type === "pvpDamage") {
        if (msg.targetId === myPlayerId && hero.hp > 0) { hero.hp = Math.max(0, hero.hp - msg.dmg); updateStatusBar(); }
      }
    } catch (e) { if (typeof pushDevLog === "function") pushDevLog("CAUGHT_ERR", "multiplayer.js: " + e.message); }
  };

  socket.onclose = function() {
    if (typeof addChatLine === "function") addChatLine("", "Нет связи с сервером (повтор...)", "#e74c3c");
    if (myNickName && accountPassword) {
      if (authStatus) authStatus.textContent = "Связь потеряна. Повторное подключение...";
      loginModal.style.display = "flex";
      isUiOpen = true;
      setTimeout(connectToGameServer, 2500);
    }
  };
}

document.getElementById("enter-game-btn").onclick = async function() {
  const btn = document.getElementById("enter-game-btn");
  const username = nickInput.value.trim();
  const password = passwordInput.value;
  if (!username || !password) {
    authStatus.textContent = "Введите логин и пароль.";
    return;
  }
  if (password.length < 12 || password.length > 128) {
    authStatus.textContent = "Пароль должен содержать от 12 до 128 символов.";
    return;
  }
  myNickName = username;
  accountPassword = password; // Только в памяти вкладки; пароль не записывается в localStorage.
  accountAuthMode = authModeInput.value === "register" ? "register" : "login";
  localStorage.setItem("rpg_nickname", username);
  if (srvInput.value.trim()) {
    window.GAME_SERVER_URL = srvInput.value.trim();
    localStorage.setItem("rpg_server_url", window.GAME_SERVER_URL);
  }
  if (typeof checkAndDownloadUpdates === "function" && !location.port) {
    btn.disabled = true;
    btn.innerText = "Проверка обновлений...";
    try {
      const updated = await checkAndDownloadUpdates(window.GAME_SERVER_URL, (st) => { btn.innerText = st; });
      if (updated) { btn.innerText = "Обновление..."; setTimeout(() => location.reload(), 300); return; }
    } catch (e) {}
  }
  btn.disabled = true;
  btn.innerText = "Подключение...";
  authStatus.textContent = "Подключаемся к серверу...";
  loginModal.style.display = "flex";
  isUiOpen = true;
  if (socket && socket.readyState === WebSocket.OPEN) {
    const type = accountAuthMode === "register" ? "accountRegister" : "accountLogin";
    socket.send(JSON.stringify({ type, username: myNickName, password: accountPassword }));
  } else {
    connectToGameServer();
  }
};

const origStatusForNick = updateStatusBar;
window.updateStatusBar = function() {
  origStatusForNick();
  const titleEl = document.getElementById("lvl-text");
  if (titleEl && myNickName) titleEl.innerText = myNickName + " • " + hero.level + " ур.";
};
if (myNickName) updateStatusBar();

setInterval(function() {
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies.at(i);
    if (!en.alive) continue;
    en.animTimer++;
    if (en.animTimer >= (en.moving ? 14 : 45)) { en.frame = (en.frame + 1) % 4; en.animTimer = 0; }
    if (en.isAttacking) {
      if (en.animTimer % 8 === 0) en.atkFrame = (en.atkFrame + 1) % 4;
    } else { en.atkFrame = 0; }
  }
}, 20);

const origDrawCharSmooth = drawChar;
window.drawChar = function(c) {
  if (c && c.isEnemy && c.alive) {
    if (c.moving && typeof c.nextGx === "number") {
      const dx = c.nextGx * TILE_SIZE - c.x, dy = c.nextGy * TILE_SIZE - c.y;
      if (Math.abs(dx) > 1.2) c.x += Math.sign(dx) * 1.45;
      if (Math.abs(dy) > 1.2) c.y += Math.sign(dy) * 1.45;
    } else if (typeof c.srvX === "number") {
      c.x += (c.srvX - c.x) * 0.25; c.y += (c.srvY - c.y) * 0.25;
    }
  }
  origDrawCharSmooth(c);
};

canvas.addEventListener("touchstart", function(e) {
  if (isUiOpen || e.target !== canvas) return;
  const t = e.touches.item(0);
  const wx = (t.clientX - canvas.width / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2) - OX;
  const wy = (t.clientY - canvas.height / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2) - OY;
  const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);
  let clickedPlayer = null;
  remotePlayers.forEach(rp => {
    if ((rp.mapId || 'default') !== (window.currentMapId || 'default')) return;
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
    }
  } else if (!hero.moving) {
    hero.targetGx = targetRp.gx; hero.targetGy = targetRp.gy;
    if (typeof findPathAStar === "function") hero.path = findPathAStar(hero.gx, hero.gy, targetRp.gx, targetRp.gy, null, true);
  }
}, 80);

setInterval(function() {
  if (socket && socket.readyState === WebSocket.OPEN && myNickName) {
    socket.send(JSON.stringify({
      type: "state",
      state: {
        name: myNickName, level: hero.level,
        gx: hero.gx, gy: hero.gy, x: hero.x, y: hero.y,
        dir: hero.dir, lastFlip: hero.lastFlip,
        moving: hero.moving || (Array.isArray(hero.path) && hero.path.length > 0),
        isAttacking: hero.isAttacking, hp: hero.hp, maxHp: hero.maxHp, mapId: window.currentMapId || 'default'
      }
    }));
  }
}, 65);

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
    if ((rp.mapId || 'default') !== (window.currentMapId || 'default')) return;
    if (typeof rp.frame !== "number") { rp.frame = 0; rp.animTimer = 0; }
    rp.animTimer++;
    if (rp.animTimer >= (rp.moving ? 18 : 54)) { rp.frame = (rp.frame + 1) % 4; rp.animTimer = 0; }
    rp.atkFrame = rp.isAttacking ? (Math.floor(rp.animTimer / 8) % 4) : 0;
    if (pvpTargetPlayerId === rp.id) {
      ctx.save(); ctx.strokeStyle = "#ff3b30"; ctx.lineWidth = 3;
      ctx.strokeRect(OX + rp.gx * TILE_SIZE + 2, OY + rp.gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      ctx.restore();
    }
    const fakeChar = { isEnemy: false, x: rp.x, y: rp.y, dir: rp.dir || 0, lastFlip: rp.lastFlip || false, moving: rp.moving || false, isAttacking: rp.isAttacking || false, frame: rp.frame, atkFrame: rp.atkFrame, path: new Array() };
    origDrawCharSmooth(fakeChar);
    drawPlayerTag(rp.x, rp.y, (rp.name || "Игрок") + " [" + (rp.level || 1) + "]", "#54a0ff", rp.hp, rp.maxHp);
  });
}
