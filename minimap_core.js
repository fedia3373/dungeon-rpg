"use strict";
(function() {
  function ensureMinimapCanvas() {
    let mmCanvas = document.getElementById("rpg-minimap-canvas");
    if (!mmCanvas) {
      mmCanvas = document.createElement("canvas");
      mmCanvas.id = "rpg-minimap-canvas";
      mmCanvas.width = 112;
      mmCanvas.height = 112;
      mmCanvas.style.cssText = "position:fixed;top:78px;right:10px;width:112px;height:112px;border:2px solid #d4af37;border-radius:8px;background:rgba(10,14,20,0.92);z-index:99;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,0.85);display:block !important;";
      document.body.appendChild(mmCanvas);
    }
    return mmCanvas;
  }

  window.renderMinimap = function() {
    if (typeof hero === "undefined" || !hero) return;
    const mmCanvas = ensureMinimapCanvas();
    const mctx = mmCanvas.getContext("2d");
    if (!mctx) return;

    const MM_SIZE = 112;
    mctx.fillStyle = "#0a0e14";
    mctx.fillRect(0, 0, MM_SIZE, MM_SIZE);

    const cols = (typeof MAP_COLS !== "undefined" && MAP_COLS) ? MAP_COLS : 25;
    const rows = (typeof MAP_ROWS !== "undefined" && MAP_ROWS) ? MAP_ROWS : 25;
    const scale = Math.min((MM_SIZE - 8) / cols, (MM_SIZE - 8) / rows);
    const offX = (MM_SIZE - cols * scale) / 2;
    const offY = (MM_SIZE - rows * scale) / 2;

    mctx.strokeStyle = "rgba(212, 175, 55, 0.35)";
    mctx.lineWidth = 1;
    mctx.strokeRect(offX, offY, cols * scale, rows * scale);

    const art=window.regionBackground?.(window.currentMapCustomBgUrl);
    if(art?.naturalWidth)mctx.drawImage(art,offX,offY,cols*scale,rows*scale);
    mctx.fillStyle = "#485261";
    if (!art?.naturalWidth && window.customWalls && typeof window.customWalls.forEach === "function") {
      window.customWalls.forEach(key => {
        const [gx, gy] = key.split(",").map(Number);
        mctx.fillRect(offX + gx * scale, offY + gy * scale, Math.ceil(scale), Math.ceil(scale));
      });
    }

    mctx.fillStyle = "#38bdf8";
    if (Array.isArray(window.customPortals)) {
      window.customPortals.forEach(pt => {
        mctx.fillRect(offX + pt.gx * scale, offY + pt.gy * scale, Math.max(3, scale), Math.max(3, scale));
      });
    }

    if (Array.isArray(enemies)) {
      enemies.forEach(e => {
        if (!e || !e.alive) return;
        mctx.fillStyle = e.isNpc ? "#ffe58f" : "#ff5252";
        mctx.fillRect(offX + e.gx * scale, offY + e.gy * scale, Math.max(2.5, scale), Math.max(2.5, scale));
      });
    }

    if (typeof remotePlayers !== "undefined" && remotePlayers) {
      mctx.fillStyle = "#54a0ff";
      remotePlayers.forEach(rp => {
        if ((rp.mapId || "default") === (window.currentMapId || "default")) {
          mctx.fillRect(offX + rp.gx * scale, offY + rp.gy * scale, Math.max(3, scale), Math.max(3, scale));
        }
      });
    }

    const hx = offX + hero.gx * scale;
    const hy = offY + hero.gy * scale;
    const hs = Math.max(3.5, scale);
    mctx.fillStyle = "#2ecc71";
    mctx.fillRect(hx, hy, hs, hs);
    mctx.strokeStyle = "#ffffff";
    mctx.lineWidth = 1;
    mctx.strokeRect(hx - 0.5, hy - 0.5, hs + 1, hs + 1);
  };

  if (!window._minimapBackupTimer) {
    window._minimapBackupTimer = setInterval(window.renderMinimap, 120);
  }
  window.renderMinimap();
})();
