document.getElementById("death-modal")?.remove();
window.HERO_SPAWN = window.HERO_SPAWN || { gx: 9, gy: 17 };
let isHeroDead = false;

const deathModal = document.createElement("div");
deathModal.id = "death-modal";
deathModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,5,5,0.82);z-index:50;align-items:center;justify-content:center;flex-direction:column;";
deathModal.innerHTML = '<div style="background:#1c1414;border:2px solid #e74c3c;border-radius:14px;padding:24px 20px;width:82%;max-width:320px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,0.8);"><div style="font-size:36px;margin-bottom:8px;">💀</div><div style="color:#ff5252;font-size:20px;font-weight:bold;margin-bottom:8px;">Вы пали в бою</div><div style="color:#ccc;font-size:13px;margin-bottom:18px;">Ваш герой потерял все очки здоровья. Возродитесь у алтаря, чтобы продолжить.</div><button id="respawn-btn" style="width:100%;padding:12px;background:linear-gradient(180deg,#2ecc71,#27ae60);border:none;border-radius:8px;color:#fff;font-size:16px;font-weight:bold;cursor:pointer;">✨ Возродиться</button></div>';
document.body.appendChild(deathModal);

document.getElementById("respawn-btn").onclick = function() {
  let sgx = (window.HERO_SPAWN && typeof window.HERO_SPAWN.gx === "number") ? window.HERO_SPAWN.gx : 9;
  let sgy = (window.HERO_SPAWN && typeof window.HERO_SPAWN.gy === "number") ? window.HERO_SPAWN.gy : 17;
  if (typeof isBlocked === "function" && isBlocked(sgx, sgy)) {
    for (let r = 1; r <= 4; r++) {
      let found = false;
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          if (!isBlocked(sgx + dx, sgy + dy)) { sgx += dx; sgy += dy; found = true; }
        }
      }
      if (found) break;
    }
  }
  window.HERO_SPAWN = { gx: sgx, gy: sgy };
  window._ironShieldUntil = Math.max(window._ironShieldUntil || 0, Date.now() + 2500);
  hero.hp = hero.maxHp;
  hero.gx = window.HERO_SPAWN.gx;
  hero.gy = window.HERO_SPAWN.gy;
  hero.x = window.HERO_SPAWN.gx * TILE_SIZE;
  hero.y = window.HERO_SPAWN.gy * TILE_SIZE;
  hero.targetGx = window.HERO_SPAWN.gx;
  hero.targetGy = window.HERO_SPAWN.gy;
  hero.nextGx = window.HERO_SPAWN.gx;
  hero.nextGy = window.HERO_SPAWN.gy;
  hero.moving = false;
  hero.isAttacking = false;
  hero.targetEnemy = null;
  if (Array.isArray(hero.path)) hero.path = new Array();
  isHeroDead = false;
  isUiOpen = false;
  deathModal.style.display = "none";
  updateStatusBar();
  if (typeof spawnFloatingText === "function") {
    spawnFloatingText(hero.gx, hero.gy, "ВОЗРОЖДЕНИЕ!", "#2ecc71", 1.2);
  }
};

setInterval(function() {
  if (hero.hp <= 0 && !isHeroDead) {
    isHeroDead = true;
    isUiOpen = true;
    hero.moving = false;
    hero.isAttacking = false;
    hero.targetEnemy = null;
    hero.targetGx = hero.gx;
    hero.targetGy = hero.gy;
    deathModal.style.display = "flex";
  }
}, 100);

const origBgDraw = ctx.drawImage.bind(ctx);
ctx.drawImage = function(img, ...args) {
  origBgDraw(img, ...args);
  if (img === bgImg) {
    const cx = OX + window.HERO_SPAWN.gx * TILE_SIZE + TILE_SIZE / 2;
    const cy = OY + window.HERO_SPAWN.gy * TILE_SIZE + TILE_SIZE / 2;
    ctx.save();
    ctx.strokeStyle = "rgba(46, 204, 113, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, TILE_SIZE * 0.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(46, 204, 113, 0.14)";
    ctx.fill();
    ctx.restore();
  }
};
