if (typeof hero.xp !== "number" || isNaN(hero.xp)) hero.xp = 0;
if (typeof hero.maxXp !== "number" || isNaN(hero.maxXp) || hero.maxXp <= 0) hero.maxXp = 100;

const statsBox = document.getElementById("stats-info");
if (statsBox && !document.getElementById("xp-container")) {
  const xpBox = document.createElement("div");
  xpBox.id = "xp-container";
  xpBox.style.cssText = "position:relative;width:100%;height:12px;background:#141e2b;border:1px solid #2b4c7e;border-radius:5px;overflow:hidden;";
  xpBox.innerHTML = '<div id="xp-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#2980b9,#3498db);transition:width 0.25s ease;"></div><div id="xp-text" style="position:absolute;top:0;left:0;width:100%;height:100%;display:flex;align-items:center;justify-content:center;color:#fff;font-size:9px;font-weight:bold;text-shadow:1px 1px 1px #000;">XP: 0 / 100</div>';
  statsBox.appendChild(xpBox);
}

function updateXpBar() {
  const fill = document.getElementById("xp-fill");
  const txt = document.getElementById("xp-text");
  if (fill && txt) {
    fill.style.width = Math.min(100, Math.max(0, (hero.xp / hero.maxXp) * 100)) + "%";
    txt.innerText = "XP: " + hero.xp + " / " + hero.maxXp;
  }
}

function gainXp(amount) {
  hero.xp = (Number(hero.xp) || 0) + (Number(amount) || 0);
  if (hero.maxXp <= 0) hero.maxXp = 100;
  let guard = 0;
  while (hero.xp >= hero.maxXp && guard < 20) {
    guard++;
    hero.xp -= hero.maxXp;
    hero.level++; if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy - 1, "LEVEL UP!", "#ffd700", 1.3);
    hero.maxXp = Math.round(hero.maxXp * 1.4);
    hero.maxHp += 25;
    hero.hp = hero.maxHp;
    heroDamage += 5;
  }
  updateStatusBar();
  updateXpBar();
}

function processXpAndRespawn() {
  if (typeof socket !== "undefined" && socket && socket.readyState === 1) return;
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies.at(i);
    if (!en.alive) {
      if (!en.xpRewarded) {
        en.xpRewarded = true;
        en.respawnTimer = 360;
        gainXp(40); if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy - 0.5, "+40 XP", "#42a5f5", 1.05);
      } else if (en.respawnTimer > 0) {
        en.respawnTimer--;
        if (en.respawnTimer === 0) {
          en.alive = true;
          en.xpRewarded = false;
          en.hp = en.maxHp;
          en.isAttacking = false;
          en.moving = false;
        }
      }
    }
  }
}
