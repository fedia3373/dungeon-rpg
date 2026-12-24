const floatingTexts = new Array();

function spawnFloatingText(gx, gy, text, color, scale) {
  floatingTexts.push({
    x: OX + gx * TILE_SIZE + TILE_SIZE / 2,
    y: OY + gy * TILE_SIZE - 76,
    text: text,
    color: color || "#ffffff",
    scale: scale || 1.0,
    life: 65
  });
}

let xpHooked = false;
function ensureXpHook() {
  if (xpHooked || typeof gainXp !== "function") return;
  xpHooked = true;
  const origGainXp = gainXp;
  window.gainXp = function(amount) {
    spawnFloatingText(hero.gx, hero.gy - 0.3, "+" + amount + " XP", "#42a5f5", 1.1);
    const prevLvl = hero.level;
    origGainXp(amount);
    if (hero.level > prevLvl) {
      spawnFloatingText(hero.gx, hero.gy - 0.8, "LEVEL UP!", "#ffd700", 1.35);
    }
  };
}

function renderAllFloatingTexts() {
  ensureXpHook();
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts.at(i);
    ft.y -= 0.45;
    ft.life--;
    if (ft.life <= 0) {
      floatingTexts.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, ft.life / 20);
    ctx.font = "bold " + Math.round(14 * ft.scale) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#000000";
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}
