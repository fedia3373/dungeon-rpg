const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;
canvas.style.width = "100vw";
canvas.style.height = "100vh";
canvas.style.display = "block";


const TILE_SIZE = 44;
const OX = 0;
const OY = 0;
const SPRITE_SCALE = 1.0;
const BG_SCALE = 1.0;
let ZOOM = 0.60;
let MAP_COLS = 35;
let MAP_ROWS = 35;
let isUiOpen = false;
let heroDamage = 10;

function openModal(id) {
  closeAllModals();
  if (id === "bag-modal") renderBag();
  document.getElementById(id).style.display = "flex";
  isUiOpen = true;
}

function openSubModal(id) {
  document.querySelectorAll(".modal-overlay").forEach(el => el.style.display = "none");
  document.getElementById(id).style.display = "flex";
  isUiOpen = true;
}

function closeAllModals() {
  document.querySelectorAll(".modal-overlay").forEach(el => el.style.display = "none");
  isUiOpen = false;
}

function changeZoom(delta) {
  ZOOM = Math.round(Math.max(0.15, Math.min(1.6, ZOOM + delta)) * 100) / 100;
  document.getElementById("zoom-value-label").innerText = Math.round(ZOOM * 100) + "%";
}

const bgImg = new Image();
bgImg.onload = function() { return;
  MAP_COLS = Math.floor((bgImg.naturalWidth * BG_SCALE) / TILE_SIZE);
  MAP_ROWS = Math.round((bgImg.naturalHeight * BG_SCALE) / TILE_SIZE);
  hero.gx = Math.min(hero.gx, MAP_COLS - 3);
  hero.gy = Math.min(hero.gy, MAP_ROWS - 3);
  hero.x = hero.gx * TILE_SIZE; hero.y = hero.gy * TILE_SIZE;
  hero.targetGx = hero.gx; hero.targetGy = hero.gy;
  for (let i = 0; i < enemies.length; i++) {
    let en = enemies.at(i);
    en.gx = Math.min(en.gx, MAP_COLS - 2);
    en.gy = Math.min(en.gy, MAP_ROWS - 2);
    en.x = en.gx * TILE_SIZE; en.y = en.gy * TILE_SIZE;
    en.nextGx = en.gx; en.nextGy = en.gy;
  }
  for (let i = 0; i < worldItems.length; i++) {
    let it = worldItems.at(i);
    it.gx = Math.min(it.gx, MAP_COLS - 2);
    it.gy = Math.min(it.gy, MAP_ROWS - 2);
  }
};
bgImg.src = "img/bg.jpg?v=46";

function loadAnim(folder) {
  const arr = new Array();
  for (let i = 1; i <= 4; i++) {
    const img = new Image();
    img.src = "img/" + folder + "/" + i + ".jpg";
    arr.push(img);
  }
  return arr;
}

const anims = {
  idle: loadAnim("idle"), down: loadAnim("down"), downLeft: loadAnim("down_left"),
  left: loadAnim("left"), upLeft: loadAnim("up_left"), up: loadAnim("up"),
  atkDown: loadAnim("attack_down"), atkDownLeft: loadAnim("attack_down_left"),
  atkLeft: loadAnim("attack_left"), atkUpLeft: loadAnim("attack_up_left"), atkUp: loadAnim("attack_up")
};

const dirConfig = new Array(
  { walk: anims.down, atk: anims.atkDown, flip: false },
  { walk: anims.downLeft, atk: anims.atkDownLeft, flip: true },
  { walk: anims.left, atk: anims.atkLeft, flip: false },
  { walk: anims.upLeft, atk: anims.atkUpLeft, flip: false },
  { walk: anims.up, atk: anims.atkUp, flip: false },
  { walk: anims.upLeft, atk: anims.atkUpLeft, flip: true },
  { walk: anims.left, atk: anims.atkLeft, flip: true },
  { walk: anims.downLeft, atk: anims.atkDownLeft, flip: false }
);

const hero = {
  isEnemy: false, gx: 9, gy: 8, x: 396, y: 352,
  targetGx: 9, targetGy: 8, nextGx: 9, nextGy: 8,
  moving: false, lastFlip: false, speed: 2,
  dir: 0, frame: 0, animTimer: 0, level: 1, hp: 100, maxHp: 100,
  targetEnemy: null, isAttacking: false, atkFrame: 0, atkTimer: 0, atkCooldown: 0,
  bag: new Array()
};

function createEnemy(id, gx, gy, hp) {
  return {
    id: id, isEnemy: true, alive: true, gx: gx, gy: gy,
    x: gx * TILE_SIZE, y: gy * TILE_SIZE, nextGx: gx, nextGy: gy,
    moving: false, lastFlip: false, speed: 0.65, dir: 0, frame: 0, animTimer: 0,
    hp: hp, maxHp: hp, aggroRadius: 6, isAttacking: false, atkFrame: 0, atkTimer: 0, atkCooldown: 0
  };
}

const enemies = new Array();

const worldItems = new Array();

function updateStatusBar() {
  document.getElementById("hero-lvl").innerText = hero.level;
  document.getElementById("lvl-text").innerText = hero.level + " ур.";
  document.getElementById("hp-val").innerText = hero.hp;
  document.getElementById("hp-max").innerText = hero.maxHp;
  document.getElementById("hp-fill").style.width = Math.max(0, (hero.hp / hero.maxHp) * 100) + "%";
}
updateStatusBar();

function renderBag() {
  const grid = document.querySelector(".bag-grid");
  grid.innerHTML = "";
  for (let i = 0; i < 12; i++) {
    const slot = document.createElement("div");
    slot.className = "bag-slot";
    slot.style.flexDirection = "column";
    slot.style.gap = "2px";
    const item = hero.bag.at(i);
    if (item) {
      slot.style.borderColor = "#c8a86b";
      slot.style.color = "#f0e6d2";
      slot.innerHTML = "<span style='font-size:20px'>" + (window.renderItemVisualHtml ? window.renderItemVisualHtml(item, 24) : (item.icon || "📦")) + "</span><span style='font-size:9px'>" + item.name + "</span>";
      slot.onclick = function() { useBagItem(i); };
    } else {
      slot.innerText = "Пусто";
    }
    grid.appendChild(slot);
  }
}

function useBagItem(index) {
  const item = hero.bag.at(index);
  if (!item) return;
  if (item.type === "heal") {
    hero.hp = Math.min(hero.maxHp, hero.hp + item.val);
    updateStatusBar();
    hero.bag.splice(index, 1);
  } else if (item.type === "lvl") {
    gainXp(hero.maxXp - hero.xp);
    hero.maxHp += 20;
    hero.hp = hero.maxHp;
    updateStatusBar();
    hero.bag.splice(index, 1);
  } else if (item.type === "atk") {
    heroDamage += item.val;
    hero.bag.splice(index, 1);
  }
  renderBag();
}


function isBlocked(gx, gy) {
  if (gx < 0 || gx >= MAP_COLS || gy < 0 || gy >= MAP_ROWS) return true;
  if (window.customWalls && window.customWalls.has(gx + "," + gy)) return true;
  return false;
}

function getEnemyAt(gx, gy, ignoreEnemy) {
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies.at(i);
    if (en.alive && en !== ignoreEnemy) {
      if ((en.gx === gx && en.gy === gy) || (en.nextGx === gx && en.nextGy === gy)) return en;
    }
  }
  return null;
}

canvas.addEventListener("touchstart", (e) => {
  if (window.isEditorMode || isUiOpen || e.target !== canvas) return;
  const t = e.touches.item(0);
  const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
  const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
  const cgx = Math.floor(wx / TILE_SIZE);
  const cgy = Math.floor(wy / TILE_SIZE);

  if (cgx >= 0 && cgx < MAP_COLS && cgy >= 0 && cgy < MAP_ROWS) {
    // Prefer a footprint, then the frontmost visible body above it.
    const target=enemies.find(en=>en.alive&&cgx===en.gx&&cgy===en.gy)||
      enemies.filter(en=>{
        if(!en.alive||!en.skinId?.startsWith("rig:"))return false;
        const kind=en.skinId.slice(4),scale=1.48*(en.scale||1)*(en.isBoss?1.22:1);
        const h=({slime:48,spider:50,wolf:67}[kind]||83)*scale;
        const w=({slime:26,spider:38,wolf:40}[kind]||24)*scale;
        const dy=en.y+42-wy;
        return dy>=0&&dy<=h&&Math.abs(wx-en.x-22)<=w;
      }).sort((a,b)=>b.y-a.y)[0];
    if(target){
      hero.targetEnemy=target;hero.targetGx=target.gx;hero.targetGy=target.gy;
      return;
    }
    hero.targetEnemy = null;
    if (!isBlocked(cgx, cgy)) { hero.targetGx = cgx; hero.targetGy = cgy; }
  }
});

function getDir(dx, dy) {
  if (dx === 0 && dy === 1) return 0;
  if (dx === -1 && dy === 1) return 1;
  if (dx === -1 && dy === 0) return 2;
  if (dx === -1 && dy === -1) return 3;
  if (dx === 0 && dy === -1) return 4;
  if (dx === 1 && dy === -1) return 5;
  if (dx === 1 && dy === 0) return 6;
  if (dx === 1 && dy === 1) return 7;
  return 0;
}

function updateHero() {
  if (hero.atkCooldown > 0) hero.atkCooldown--;
  for (let i = 0; i < worldItems.length; i++) {
    const it = worldItems.at(i);
    if (!it.collected && it.gx === hero.gx && it.gy === hero.gy && hero.bag.length < 12) {
      it.collected = true;
      hero.bag.push(it);
    }
  }
  if (hero.isAttacking) {
    hero.atkTimer++;
    if (hero.atkTimer >= 10) {
      hero.atkTimer = 0;
      hero.atkFrame++;
      const trg = hero.targetEnemy;
      if (hero.atkFrame === 2 && trg && trg.alive && Math.max(Math.abs(hero.gx - trg.gx), Math.abs(hero.gy - trg.gy)) <= 1) {
        if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
          socket.send(JSON.stringify({ type: "hitMob", mobId: trg.id, dmg: heroDamage }));
        } else {
          trg.hp = Math.max(0, trg.hp - heroDamage);
          if (trg.hp <= 0) { trg.alive = false; hero.targetEnemy = null; }
        }
      }
      if (hero.atkFrame >= 4) {
        hero.isAttacking = false;
        hero.atkFrame = 0;
        hero.atkCooldown = 35;
      }
    }
    return;
  }
  if (hero.targetEnemy) {
    if (!hero.targetEnemy.alive) {
      hero.targetEnemy = null;
      hero.targetGx = hero.gx;
      hero.targetGy = hero.gy;
    } else {
      hero.targetGx = hero.targetEnemy.gx;
      hero.targetGy = hero.targetEnemy.gy;
    }
  }
  if (!hero.moving) {
    const trg = hero.targetEnemy;
    const distToTarget = trg ? Math.max(Math.abs(hero.gx - trg.gx), Math.abs(hero.gy - trg.gy)) : 99;
    if (trg && trg.alive && distToTarget === 1) {
      let hx = Math.sign(trg.gx - hero.gx);
      hero.dir = getDir(hx, Math.sign(trg.gy - hero.gy));
      if (hx < 0) hero.lastFlip = true; else if (hx > 0) hero.lastFlip = false;
      if (hero.atkCooldown === 0) {
        hero.isAttacking = true;
        hero.atkFrame = 0;
        hero.atkTimer = 0;
        return;
      }
    } else if (hero.gx !== hero.targetGx || hero.gy !== hero.targetGy) {
      let pHero = findPathAStar(hero.gx, hero.gy, hero.targetGx, hero.targetGy, null, Boolean(hero.targetEnemy));
      let sx = pHero.length > 0 ? Math.sign(pHero.at(0).x - hero.gx) : 0;
      let sy = pHero.length > 0 ? Math.sign(pHero.at(0).y - hero.gy) : 0;
      if (sx === 0 && sy === 0) { hero.targetGx = hero.gx; hero.targetGy = hero.gy; }
      let nx = hero.gx + sx;
      let ny = hero.gy + sy;
      if (isBlocked(nx, ny) || getEnemyAt(nx, ny, null)) {
        if (!hero.targetEnemy) {
          hero.targetGx = hero.gx;
          hero.targetGy = hero.gy;
        }
      } else {
        hero.nextGx = nx;
        hero.nextGy = ny;
        hero.dir = getDir(sx, sy);
        if (sx < 0) hero.lastFlip = true; else if (sx > 0) hero.lastFlip = false;
        hero.moving = true;
      }
    }
  }
  if (hero.moving) {
    let dx = hero.nextGx * TILE_SIZE - hero.x;
    let dy = hero.nextGy * TILE_SIZE - hero.y;
    if (Math.abs(dx) <= hero.speed && Math.abs(dy) <= hero.speed) {
      hero.x = hero.nextGx * TILE_SIZE;
      hero.y = hero.nextGy * TILE_SIZE;
      hero.gx = hero.nextGx;
      hero.gy = hero.nextGy;
      hero.moving = false;
      if (hero.gx === hero.targetGx && hero.gy === hero.targetGy) {
        hero.frame = 0;
        hero.animTimer = 0;
      }
    } else {
      hero.x += Math.sign(dx) * hero.speed;
      hero.y += Math.sign(dy) * hero.speed;
    }
  }
  hero.animTimer++;
  if (hero.animTimer >= (hero.moving ? 18 : 54)) {
    hero.frame = (hero.frame + 1) % 4;
    hero.animTimer = 0;
  }
}

function updateSingleEnemy(en) {
  if (!en || !en.alive) return;
  if (typeof en.srvX === "number" && typeof en.srvY === "number") {
    const dx = en.srvX - en.x;
    const dy = en.srvY - en.y;
    const step = Math.max(2.5, en.speed || 3.8);
    if (Math.abs(dx) <= step && Math.abs(dy) <= step) {
      en.x = en.srvX;
      en.y = en.srvY;
    } else {
      en.x += Math.sign(dx) * Math.min(Math.abs(dx), step);
      en.y += Math.sign(dy) * Math.min(Math.abs(dy), step);
    }
  }
  en.animTimer = (en.animTimer || 0) + 1;
  if (en.isAttacking) {
    if (en.animTimer >= 10) {
      en.atkFrame = ((en.atkFrame || 0) + 1) % 4;
      en.animTimer = 0;
    }
  } else {
    en.atkFrame = 0;
    if (en.animTimer >= (en.moving ? 16 : 54)) {
      en.frame = ((en.frame || 0) + 1) % 4;
      en.animTimer = 0;
    }
  }
}

function drawChar(c) {
  if(!c.isEnemy&&!c.isNpc&&window.drawAdventurer){
    if(c===hero&&typeof renderAllFloatingTexts==="function")renderAllFloatingTexts();
    return window.drawAdventurer(c);
  }
  if (c === hero && typeof renderAllFloatingTexts === "function") renderAllFloatingTexts();
const cfg = dirConfig.at(c.dir);
let img;
let flip;
if (c.isAttacking) {
img = cfg.atk.at(c.atkFrame);
flip = cfg.flip;
} else if (c.moving || (!c.isEnemy && (c.gx !== c.targetGx || c.gy !== c.targetGy))) {
img = cfg.walk.at(c.frame);
flip = cfg.flip;
} else {
img = anims.idle.at(c.frame);
flip = c.lastFlip;
}
if (img && img.complete && img.naturalWidth > 0) {
const w = img.naturalWidth * SPRITE_SCALE;
const h = img.naturalHeight * SPRITE_SCALE;
ctx.save();
ctx.translate(c.x + OX + TILE_SIZE / 2, c.y + OY + TILE_SIZE);
if (flip) ctx.scale(-1, 1);
ctx.drawImage(img, -w / 2, -h, w, h);
ctx.restore();
if (c.isEnemy) {
const bx = c.x + OX + TILE_SIZE / 2 - 20;
const by = c.y + OY + TILE_SIZE - h - 10;
ctx.fillStyle = "rgba(0,0,0,0.7)";
ctx.fillRect(bx - 1, by - 1, 42, 7);
ctx.fillStyle = "#e74c3c";
ctx.fillRect(bx, by, 40 * (c.hp / c.maxHp), 5);
}
}
}
function draw() {
  requestAnimationFrame(draw);
  const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
  const density = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3200000/(cw*ch)));
  const bw=Math.round(cw*density), bh=Math.round(ch*density);
  if(canvas.width!==bw || canvas.height!==bh){
    canvas.width=bw;canvas.height=bh;
    if(typeof applyResponsiveLayout==="function")applyResponsiveLayout();
  }
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  ctx.fillStyle="#14181d";
  ctx.fillRect(0,0,bw,bh);
  ctx.save();
  const sx=bw/cw*ZOOM,sy=bh/ch*ZOOM;
  ctx.setTransform(sx,0,0,sy,Math.round(bw/2-(hero.x+OX+TILE_SIZE/2)*sx),Math.round(bh/2-(hero.y+OY+TILE_SIZE/2)*sy));
ctx.fillStyle = "#10141c";
ctx.fillRect(0, 0, MAP_COLS * TILE_SIZE, MAP_ROWS * TILE_SIZE);
if(window.drawRegion)window.drawRegion(ctx);
if(window.drawVillage)window.drawVillage(ctx);
ctx.drawImage(bgImg, 0, 0, 0, 0);
ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
ctx.lineWidth = 1;
if(window.isEditorMode && window.gridVisible!==false) for (let r = 0; r < MAP_ROWS; r++) {
for (let c = 0; c < MAP_COLS; c++) {
ctx.strokeRect(OX + c * TILE_SIZE, OY + r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
}
}
ctx.font = "20px sans-serif";
ctx.textAlign = "center";
ctx.textBaseline = "middle";
for (let i = 0; i < worldItems.length; i++) {
const it = worldItems.at(i);
if (!it.collected) {
ctx.fillStyle = "rgba(255, 215, 0, 0.25)";
ctx.beginPath();
ctx.arc(OX + it.gx * TILE_SIZE + TILE_SIZE / 2, OY + it.gy * TILE_SIZE + TILE_SIZE / 2, 12, 0, Math.PI * 2);
ctx.fill();
ctx.fillText(it.icon, OX + it.gx * TILE_SIZE + TILE_SIZE / 2, OY + it.gy * TILE_SIZE + TILE_SIZE / 2 + 1);
}
}
for (let i = 0; i < enemies.length; i++) {
const en = enemies.at(i);
if (en.alive) {
const isSelected = hero.targetEnemy === en;
ctx.strokeStyle = isSelected ? "#ff3b30" : "rgba(231, 76, 60, 0.7)";
ctx.lineWidth = isSelected ? 3 : 2;
ctx.strokeRect(OX + en.gx * TILE_SIZE + 2, OY + en.gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
}
}
if (!hero.targetEnemy && (hero.gx !== hero.targetGx || hero.gy !== hero.targetGy)) {
ctx.strokeStyle = "#ffd700";
ctx.lineWidth = 2;
ctx.strokeRect(OX + hero.targetGx * TILE_SIZE + 2, OY + hero.targetGy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
}
if (typeof drawAllObstacles === "function") drawAllObstacles();
  if(window.drawEncounterZones)window.drawEncounterZones();
  const list = new Array(hero);
for (let i = 0; i < enemies.length; i++) {
if (enemies.at(i).alive) list.push(enemies.at(i));
}
if (typeof drawAllRemotePlayers === "function") drawAllRemotePlayers();
list.sort((a, b) => a.y - b.y);
list.forEach(obj => drawChar(obj));
if(window.drawCanopy)window.drawCanopy();
window.drawBayMagic?.(ctx);
ctx.restore();
if(window.drawAtmosphere)window.drawAtmosphere();
if(!(hero.webUntil>Date.now()))updateHero();
for (let i = 0; i < enemies.length; i++) {
if (typeof isMobHost !== "function" || isMobHost()) updateSingleEnemy(enemies.at(i));
}

  if (typeof processXpAndRespawn === "function") processXpAndRespawn();
  if (typeof renderMinimap === "function") renderMinimap();
}
draw();


function makeWebViewSafeImage(img) {
  if (!img || img._wvSafe) return;
  const convert = () => {
    if (img._wvSafe || !img.complete || img.naturalWidth === 0) return;
    img._wvSafe = true;
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      img._safeCanvas = c;
    } catch (e) {}
  };
  if (img.complete && img.naturalWidth > 0) convert();
  else img.addEventListener("load", convert, { once: true });
}

makeWebViewSafeImage(bgImg);
if (typeof anims !== "undefined") {
  Object.values(anims).forEach(arr => { if (Array.isArray(arr)) arr.forEach(makeWebViewSafeImage); });
}

const _safeDrawOrig = ctx.drawImage.bind(ctx);
ctx.drawImage = function(img, ...args) {
  if (img && img._safeCanvas) return _safeDrawOrig(img._safeCanvas, ...args);
  return _safeDrawOrig(img, ...args);
};

window._screenMode = localStorage.getItem("rpg_screen_mode") || "auto";

window.applyResponsiveLayout = function() {
  const isPortrait = window.innerHeight > window.innerWidth;
  const chatBox = document.getElementById("online-chat-box");
  const bottomBar = document.querySelector(".bottom-bar") || document.getElementById("bottom-bar");
  if (chatBox) {
    if (isPortrait) {
      chatBox.style.width = "calc(100% - 24px)";
      chatBox.style.maxWidth = "340px";
      chatBox.style.bottom = "68px";
      chatBox.style.left = "12px";
    } else {
      chatBox.style.width = "260px";
      chatBox.style.maxWidth = "260px";
      chatBox.style.bottom = "62px";
      chatBox.style.left = "12px";
    }
  }
  document.querySelectorAll(".bottom-btn, .nav-btn").forEach(btn => {
    btn.style.padding = isPortrait ? "7px 8px" : "8px 14px";
    btn.style.fontSize = isPortrait ? "12px" : "13px";
  });
};

window.cycleScreenOrientation = async function() {
  const modes = ["auto", "portrait", "landscape"];
  const next = modes[(modes.indexOf(window._screenMode) + 1) % modes.length];
  window._screenMode = next;
  localStorage.setItem("rpg_screen_mode", next);
  const btn = document.getElementById("orient-toggle-btn");
  const labels = { auto: "🔄 Экран: Автоповорот", portrait: "📱 Экран: Портретный", landscape: "🖥️ Экран: Альбомный" };
  if (btn) btn.innerText = labels[next];
  try {
    if (screen.orientation && screen.orientation.lock) {
      if (next === "auto") screen.orientation.unlock();
      else await screen.orientation.lock(next);
    }
  } catch (e) {}
  setTimeout(window.applyResponsiveLayout, 150);
};

setTimeout(function() {
  window.applyResponsiveLayout();
  const btns = Array.from(document.querySelectorAll("button"));
  const backBtn = btns.find(b => b.textContent && b.textContent.includes("Назад в меню"));
  if (backBtn && backBtn.parentElement && !document.getElementById("orient-toggle-btn")) {
    const ob = document.createElement("button");
    ob.id = "orient-toggle-btn";
    ob.type = "button";
    const labels = { auto: "🔄 Экран: Автоповорот", portrait: "📱 Экран: Портретный", landscape: "🖥️ Экран: Альбомный" };
    ob.innerText = labels[window._screenMode] || labels.auto;
    ob.style.cssText = "width:100%;padding:8px;margin-top:8px;background:#2b323c;border:1px solid #d4af37;border-radius:8px;color:#ffe58f;font-size:13px;font-weight:bold;cursor:pointer;";
    ob.onclick = window.cycleScreenOrientation;
    backBtn.parentElement.insertBefore(ob, backBtn);
  }
}, 600);

window.addEventListener("resize", window.applyResponsiveLayout);
window.addEventListener("orientationchange", () => setTimeout(window.applyResponsiveLayout, 250));
