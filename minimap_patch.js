"use strict";
// Этот модуль содержит только логику рисования мини-карты
// Он будет вызываться из основного цикла game.js

(function() {
  if (window.__RPG_MINIMAP_V2__) return;
  window.__RPG_MINIMAP_V2__ = true;

  const MM_SIZE = 120;
  const mmCanvas = document.createElement("canvas");
  mmCanvas.width = MM_SIZE;
  mmCanvas.height = MM_SIZE;
  mmCanvas.style.cssText = "position:fixed;top:50px;right:10px;width:"+MM_SIZE+"px;height:"+MM_SIZE+"px;border:2px solid #d4af37;border-radius:8px;background:#0a0e14;z-index:40;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.8);opacity:0.9;";
  document.body.appendChild(mmCanvas);
  const mctx = mmCanvas.getContext("2d");

  // Экспортируем функцию в глобальную область
  window.renderMinimap = function() {
    if (!mctx || typeof hero === "undefined" || !hero) return;
    
    // Очистка
    mctx.fillStyle = "#0a0e14";
    mctx.fillRect(0, 0, MM_SIZE, MM_SIZE);

    // Определяем масштаб
    const cols = MAP_COLS || 25;
    const rows = MAP_ROWS || 25;
    const scale = Math.min(MM_SIZE / cols, MM_SIZE / rows);
    const offX = (MM_SIZE - cols * scale) / 2;
    const offY = (MM_SIZE - rows * scale) / 2;

    // Стены
    mctx.fillStyle = "#30363d";
    if (window.customWalls && window.customWalls.forEach) {
      window.customWalls.forEach(key => {
        const [gx, gy] = key.split(",").map(Number);
        mctx.fillRect(offX + gx * scale, offY + gy * scale, Math.ceil(scale), Math.ceil(scale));
      });
    }

    // Мобы (красные точки)
    mctx.fillStyle = "#ff5252";
    if (Array.isArray(enemies)) {
      enemies.forEach(e => {
        if (e.alive && !e.isNpc) {
          mctx.fillRect(offX + e.gx * scale, offY + e.gy * scale, Math.max(2, scale), Math.max(2, scale));
        }
      });
    }

    // NPC/Торговцы (желтые)
    mctx.fillStyle = "#ffe58f";
    if (Array.isArray(enemies)) {
      enemies.forEach(e => {
        if (e.alive && e.isNpc) {
          mctx.fillRect(offX + e.gx * scale, offY + e.gy * scale, Math.max(2, scale), Math.max(2, scale));
        }
      });
    }

    // Герой (зеленый + обводка)
    mctx.fillStyle = "#2ecc71";
    mctx.strokeStyle = "#fff";
    mctx.lineWidth = 1;
    const hx = offX + hero.gx * scale;
    const hy = offY + hero.gy * scale;
    mctx.fillRect(hx, hy, Math.max(3, scale), Math.max(3, scale));
    mctx.strokeRect(hx - 0.5, hy - 0.5, Math.max(3, scale) + 1, Math.max(3, scale) + 1);
  };

  console.log("[MINIMAP] Core module loaded.");
})();
