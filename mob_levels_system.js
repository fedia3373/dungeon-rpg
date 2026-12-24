"use strict";
(function() {
  if (window.__MOB_LEVELS_SYSTEM_V1__) return;
  window.__MOB_LEVELS_SYSTEM_V1__ = true;

  window.calcAutoMobStatsByLevel = function(lvl, isBoss) {
    const L = Math.max(1, Math.min(25, Math.floor(Number(lvl) || 1)));
    const mult = isBoss ? 4.2 : 1;
    const hp = Math.round((45 + L * 22 + Math.pow(L, 1.85) * 8) * mult);
    const dmg = Math.max(2, Math.round((3 + L * 2.4 + Math.pow(L, 1.35) * 0.9) * (isBoss ? 1.65 : 1)));
    const xp = Math.round((15 + L * 12 + Math.pow(L, 2.25) * 4.5) * (isBoss ? 4.0 : 1));
    return { level: L, hp, dmg, xp };
  };

  setInterval(function() {
    const paneLook = document.getElementById("mb-pane-look");
    if (!paneLook || document.getElementById("mb-level-row")) return;
    const row = document.createElement("div");
    row.id = "mb-level-row";
    row.style.cssText = "display:flex;gap:5px;align-items:center;background:#0d1117;border:1px solid #30363d;border-radius:5px;padding:4px 6px;";
    row.innerHTML =
      '<label style="display:flex;align-items:center;gap:4px;color:#7ee787;font-weight:bold;">⭐ Ур.: ' +
        '<input id="mb-level" type="number" min="1" max="25" value="1" style="width:42px;padding:3px;background:#161b22;border:1px solid #2ecc71;color:#7ee787;border-radius:4px;text-align:center;font-weight:bold;">' +
      '</label>' +
      '<button type="button" id="mb-auto-balance-btn" style="flex:1;padding:4px 6px;background:#1f6feb;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:10px;">⚡ Авто-статы (HP/Урон/XP)</button>';
    paneLook.appendChild(row);
    document.getElementById("mb-auto-balance-btn").onclick = function() {
      const lvl = Number(document.getElementById("mb-level")?.value) || 1;
      const boss = Boolean(document.getElementById("mb-boss")?.checked);
      const st = window.calcAutoMobStatsByLevel(lvl, boss);
      document.getElementById("mb-hp").value = st.hp;
      document.getElementById("mb-dmg").value = st.dmg;
      document.getElementById("mb-xp").value = st.xp;
    };
  }, 350);

  const origOpenMb = window.openMobBuilderPro;
  if (typeof origOpenMb === "function") {
    window.openMobBuilderPro = function(existingMob) {
      origOpenMb(existingMob);
      const lvlInp = document.getElementById("mb-level");
      if (lvlInp) lvlInp.value = (existingMob && existingMob.level) ? existingMob.level : 1;
    };
  }

  const origSaveMb = window.saveMobBuilderPro;
  if (typeof origSaveMb === "function") {
    window.saveMobBuilderPro = function() {
      const lvl = Math.max(1, Math.min(25, Number(document.getElementById("mb-level")?.value) || 1));
      const editId = window._editingMobProId;
      origSaveMb();
      if (window._proMobReadyPayload) window._proMobReadyPayload.level = lvl;
      if (editId && Array.isArray(enemies)) {
        const trg = enemies.find(e => e && e.id === editId);
        if (trg) trg.level = lvl;
      }
    };
  }

  const prevDrawCharLvl = window.drawChar;
  window.drawChar = function(c) {
    prevDrawCharLvl(c);
    if (c && c.isEnemy && !c.isNpc && c.alive && !c.skinId && typeof ctx !== "undefined") {
      const mLvl = Number(c.level) || 1;
      const hLvl = (typeof hero !== "undefined" && hero && hero.level) ? hero.level : 1;
      const diff = mLvl - hLvl;
      const col = diff <= -5 ? "#94a3b8" : (diff <= -2 ? "#7ee787" : (diff >= 4 ? "#ff5252" : (diff >= 2 ? "#ffa657" : "#ffe58f")));
      const title = (c.isBoss ? "👑 " : "") + (c.mobName || "Страж") + " [" + mLvl + " ур.]";
      const tx = c.x + OX + TILE_SIZE / 2, ty = c.y + OY - 16;
      ctx.save();
      ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.9)"; ctx.strokeText(title, tx, ty);
      ctx.fillStyle = col; ctx.fillText(title, tx, ty);
      ctx.restore();
    }
  };
})();
