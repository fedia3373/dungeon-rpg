"use strict";
(function() {
  
if (window.__LAST_OTA_FILES__) {
  if (window.__LAST_OTA_FILES__["crystal_market_ui.js"] && !window.__CRYSTAL_MARKET_UI_V1__) { try { (0, eval)(window.__LAST_OTA_FILES__["crystal_market_ui.js"]); } catch(e){} }
  if (window.__LAST_OTA_FILES__["visual_atlas_cutter.js"] && !window.__VISUAL_ATLAS_CUTTER_V1__) { try { (0, eval)(window.__LAST_OTA_FILES__["visual_atlas_cutter.js"]); } catch(e){} }
  if (window.__LAST_OTA_FILES__["sheet_anim_addon.js"] ) { try { (0, eval)(window.__LAST_OTA_FILES__["sheet_anim_addon.js"]); } catch(e){} }
  if (window.__LAST_OTA_FILES__["animation_studio.js"] ) { try { (0, eval)(window.__LAST_OTA_FILES__["animation_studio.js"]); } catch(e){} }
  if (window.__LAST_OTA_FILES__["smart_terrain_brushes.js"] && !window.__SMART_TERRAIN_BRUSHES_V4__) { try { (0, eval)(window.__LAST_OTA_FILES__["smart_terrain_brushes.js"]); } catch(e){} }
}

if (window.__AUTOTILE_MASTER_V1__) return;
  window.__AUTOTILE_MASTER_V1__ = true;

  window._smartTilePaintMode = "normal"; // "normal" | "mix" | "autotile"
  window.autoTileSet = JSON.parse(localStorage.getItem("elveria_autotile_set") || '{"center":"","top":"","bottom":"","left":"","right":"","tl":"","tr":"","bl":"","br":""}');

  function saveAutoSet() {
    try { localStorage.setItem("elveria_autotile_set", JSON.stringify(window.autoTileSet)); } catch (e) {}
  }

  // 1. Микро-сдвиг нарезки на 1 пиксель + обновление live-превью 3x3
  window.nudgeSlicerOffset = function(dx, dy) {
    const fname = window.selectedTileSource;
    if (!fname || fname === "builtin" || typeof window.getTilesetCfg !== "function") return;
    const cfg = window.getTilesetCfg(fname);
    cfg.offX = Math.max(0, (cfg.offX || 0) + dx);
    cfg.offY = Math.max(0, (cfg.offY || 0) + dy);
    const oxInp = document.getElementById("sl-offx");
    const oyInp = document.getElementById("sl-offy");
    if (oxInp) oxInp.value = cfg.offX;
    if (oyInp) oyInp.value = cfg.offY;
    if (window.selectedTileId && window.selectedTileId.startsWith("atlas:")) {
      const parts = window.selectedTileId.slice(6).split("|");
      const [sx, sy, sw, sh] = parts[1].split(",").map(Number);
      window.selectedTileId = "atlas:" + fname + "|" + Math.max(0, sx + dx) + "," + Math.max(0, sy + dy) + "," + sw + "," + sh;
    }
    if (typeof window.saveTilesetConfigs === "function") window.saveTilesetConfigs();
    if (typeof window.renderTilePaletteGrid === "function") window.renderTilePaletteGrid();
    window.renderSeamlessPreview3x3();
  };

  window.renderSeamlessPreview3x3 = function() {
    const cv = document.getElementById("seamless-preview-3x3");
    if (!cv) return;
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, 72, 72);
    if (!window.selectedTileId || typeof window.drawSingleTileCell !== "function") return;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        window.drawSingleTileCell(g, window.selectedTileId, c * 24, r * 24, 24, 24);
      }
    }
  };

  // 2. Умный подбор тайла для микса травы (70% 1-й слот избранного, 30% остальные без повтора у соседей)
  function pickSmartMixTileId(gx, gy, targetMap) {
    const favs = (window.favoriteTilePresets || []).filter(p => p && p.id);
    if (favs.length === 0) return window.selectedTileId;
    if (favs.length === 1) return favs[0].id;
    const neighborIds = new Set([
      targetMap[(gx - 1) + "," + gy]?.id,
      targetMap[(gx + 1) + "," + gy]?.id,
      targetMap[gx + "," + (gy - 1)]?.id,
      targetMap[gx + "," + (gy + 1)]?.id
    ]);
    if (Math.random() < 0.72) return favs[0].id;
    const alts = favs.slice(1).filter(p => !neighborIds.has(p.id));
    const pool = alts.length > 0 ? alts : favs.slice(1);
    return pool[Math.floor(Math.random() * pool.length)].id;
  }

  // 3. Автотайлинг (вычисление краёв и углов по соседям одной группы)
  function getAutoTileGroupIds() {
    return new Set(Object.values(window.autoTileSet || {}).filter(Boolean));
  }

  function resolveAutoTileForCell(gx, gy, targetMap, groupIds) {
    const s = window.autoTileSet;
    const has = (x, y) => {
      const cell = targetMap[x + "," + y];
      return cell && groupIds.has(cell.id);
    };
    const t = has(gx, gy - 1), b = has(gx, gy + 1), l = has(gx - 1, gy), r = has(gx + 1, gy);
    if (!t && !l && s.tl) return s.tl;
    if (!t && !r && s.tr) return s.tr;
    if (!b && !l && s.bl) return s.bl;
    if (!b && !r && s.br) return s.br;
    if (!t && s.top) return s.top;
    if (!b && s.bottom) return s.bottom;
    if (!l && s.left) return s.left;
    if (!r && s.right) return s.right;
    return s.center || window.selectedTileId;
  }

  // 4. Перехватываем paintTileAtCell для поддержки режимов "Микс" и "Авто-переход"
  const origPaintCell = window.paintTileAtCell;
  window.paintTileAtCell = function(cgx, cgy) {
    const mode = window._smartTilePaintMode || "normal";
    if (mode === "normal") {
      if (typeof origPaintCell === "function") origPaintCell(cgx, cgy);
      return;
    }

    window._mapCacheDirty = true;
    const layer = window.selectedTileLayer || "floor";
    const targetMap = (layer === "over") ? window.customOverMap : ((layer === "decor") ? window.customDecorMap : window.customTilesMap);
    const solid = Boolean(window.selectedTileSolid);

    if (mode === "mix") {
      const chosenId = pickSmartMixTileId(cgx, cgy, targetMap);
      const key = cgx + "," + cgy;
      targetMap[key] = { id: chosenId, solid };
      if (solid) window.customWalls.add(key);
      else if (layer === "floor") window.customWalls.delete(key);
      return;
    }

    if (mode === "autotile") {
      const s = window.autoTileSet || {};
      if (!s.center) {
        if (typeof origPaintCell === "function") origPaintCell(cgx, cgy);
        return;
      }
      const key = cgx + "," + cgy;
      targetMap[key] = { id: s.center, solid };
      if (solid) window.customWalls.add(key);
      else if (layer === "floor") window.customWalls.delete(key);

      const groupIds = getAutoTileGroupIds();
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cgx + dx, ny = cgy + dy;
          const nk = nx + "," + ny;
          if (targetMap[nk] && groupIds.has(targetMap[nk].id)) {
            targetMap[nk].id = resolveAutoTileForCell(nx, ny, targetMap, groupIds);
          }
        }
      }
    }
  };

  window.assignAutoTileSlot = function(slotName) {
    if (!window.selectedTileId) return;
    window.autoTileSet[slotName] = window.selectedTileId;
    saveAutoSet();
    window.renderAutoTileSlotsUI();
  };
  window.setSmartTilePaintMode = function(mode) {
    window._smartTilePaintMode = mode;
    ["normal", "mix", "autotile"].forEach(m => {
      const b = document.getElementById("stm-btn-" + m);
      if (b) {
        b.style.background = (m === mode) ? "#238636" : "#1c222b";
        b.style.borderColor = (m === mode) ? "#2ecc71" : "#484f58";
      }
    });
  };

  window.renderAutoTileSlotsUI = function() {
    const grid = document.getElementById("autotile-9-grid");
    if (!grid) return;
    const layout = [
      { k: "tl", l: "↖ Угол" }, { k: "top", l: "⬆ Верх" }, { k: "tr", l: "↗ Угол" },
      { k: "left", l: "⬅ Лево" }, { k: "center", l: "🟦 Центр" }, { k: "right", l: "➡ Право" },
      { k: "bl", l: "↙ Угол" }, { k: "bottom", l: "⬇ Низ" }, { k: "br", l: "↘ Угол" }
    ];
    grid.innerHTML = "";
    layout.forEach(item => {
      const tid = window.autoTileSet[item.k];
      const cell = document.createElement("div");
      cell.style.cssText = "background:#0d1117;border:1px solid " + (tid ? "#d4af37" : "#30363d") + ";border-radius:4px;padding:2px;display:flex;flex-direction:column;align-items:center;cursor:pointer;";
      const cv = document.createElement("canvas");
      cv.width = 24; cv.height = 24;
      cv.style.cssText = "width:24px;height:24px;image-rendering:pixelated;background:#161b22;";
      if (tid && typeof window.drawSingleTileCell === "function") {
        window.drawSingleTileCell(cv.getContext("2d"), tid, 0, 0, 24, 24);
      }
      const lbl = document.createElement("span");
      lbl.style.cssText = "font-size:8px;color:#c9d1d9;margin-top:1px;";
      lbl.innerText = item.l;
      cell.appendChild(cv);
      cell.appendChild(lbl);
      cell.onclick = () => window.assignAutoTileSlot(item.k);
      grid.appendChild(cell);
    });
  };

  setInterval(function() {
    window.renderSeamlessPreview3x3();
    const bodyWrap = document.getElementById("tile-dock-body-wrap");
    if (!bodyWrap || document.getElementById("autotile-master-panel")) return;

    const panel = document.createElement("div");
    panel.id = "autotile-master-panel";
    panel.style.cssText = "background:#090c10;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:5px;display:flex;flex-direction:column;gap:4px;";
    panel.innerHTML =
      "<div style='display:flex;justify-content:space-between;align-items:center;gap:4px;'>" +
        "<div style='display:flex;align-items:center;gap:5px;'>" +
          "<canvas id='seamless-preview-3x3' width='72' height='72' style='width:38px;height:38px;border:1px solid #d4af37;border-radius:4px;image-rendering:pixelated;' title='Тест бесшовной стыковки 3x3'></canvas>" +
          "<div style='display:flex;flex-direction:column;gap:2px;'>" +
            "<span style='font-size:9px;color:#ffe58f;font-weight:bold;'>Сдвиг нарезки 1px:</span>" +
            "<div style='display:flex;gap:2px;'>" +
              "<button type='button' onclick='window.nudgeSlicerOffset(-1,0)' style='padding:1px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>◀</button>" +
              "<button type='button' onclick='window.nudgeSlicerOffset(1,0)' style='padding:1px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>▶</button>" +
              "<button type='button' onclick='window.nudgeSlicerOffset(0,-1)' style='padding:1px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>▲</button>" +
              "<button type='button' onclick='window.nudgeSlicerOffset(0,1)' style='padding:1px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>▼</button>" +
            "</div>" +
          "</div>" +
        "</div>" +
        "<button type='button' onclick=\"const b=document.getElementById('autotile-9-wrap');if(b)b.style.display=b.style.display==='none'?'block':'none';window.renderAutoTileSlotsUI();\" style='padding:4px 6px;background:#1f6feb;border:none;border-radius:5px;color:#fff;font-weight:bold;font-size:10px;'>🧩 Авто-стык</button>" +
      "</div>" +
      "<div style='display:grid;grid-template-columns:repeat(3,1fr);gap:3px;'>" +
        "<button type='button' id='stm-btn-normal' onclick=\"window.setSmartTilePaintMode('normal')\" style='padding:3px;border-radius:4px;border:1px solid #2ecc71;background:#238636;color:#fff;font-size:9px;font-weight:bold;'>1️⃣ Обычный</button>" +
        "<button type='button' id='stm-btn-mix' onclick=\"window.setSmartTilePaintMode('mix')\" style='padding:3px;border-radius:4px;border:1px solid #484f58;background:#1c222b;color:#fff;font-size:9px;font-weight:bold;'>🌱 Микс травы</button>" +
        "<button type='button' id='stm-btn-autotile' onclick=\"window.setSmartTilePaintMode('autotile')\" style='padding:3px;border-radius:4px;border:1px solid #484f58;background:#1c222b;color:#fff;font-size:9px;font-weight:bold;'>🏝️ Авто-берег</button>" +
      "</div>" +
      "<div id='autotile-9-wrap' style='display:none;border-top:1px solid #30363d;padding-top:4px;'>" +
        "<div style='font-size:9px;color:#8b949e;margin-bottom:3px;'>Выберите тайл на листе и нажмите на ячейку ниже, чтобы назначить край/угол:</div>" +
        "<div id='autotile-9-grid' style='display:grid;grid-template-columns:repeat(3,1fr);gap:3px;'></div>" +
      "</div>";

    const favBar = document.getElementById("fav-tiles-bar-wrap");
    if (favBar && favBar.nextSibling) bodyWrap.insertBefore(panel, favBar.nextSibling);
    else bodyWrap.appendChild(panel);
  }, 450);
})();


// Подхватываем smart_terrain_brushes.js из ответа сервера modulesCode
(function() {
  if (window.__STB_BRIDGE_FROM_ATM__) return;
  window.__STB_BRIDGE_FROM_ATM__ = true;
  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._stbBridgeBound) {
      socket._stbBridgeBound = true;
      socket.addEventListener("message", function(ev) {
        try {
          const m = JSON.parse(ev.data);
          if (m.type === "modulesCode" && m.files && m.files["animation_studio.js"] && !window.__ANIMATION_STUDIO_V1__) { (0, eval)(m.files["animation_studio.js"]); }
          if (m.type === "modulesCode" && m.files && m.files["editor_ux_master.js"]) { (0, eval)(m.files["editor_ux_master.js"]); }
          if (m.type === "modulesCode" && m.files && m.files["smart_terrain_brushes.js"] && !window.__SMART_TERRAIN_BRUSHES_V4__) {
            (0, eval)(m.files["smart_terrain_brushes.js"]);
          }
        } catch (e) {}
      });
    }
  }, 200);
})();
