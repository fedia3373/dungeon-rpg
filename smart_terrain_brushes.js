"use strict";
(function() {
  if (window.__SMART_TERRAIN_BRUSHES_V4__) return;
  window.__SMART_TERRAIN_BRUSHES_V4__ = true;

  const STORAGE_KEY = "elveria_terrain_sets_v2";
  window.terrainBrushSets = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  window.activeTerrainSetIdx = Number(localStorage.getItem("elveria_active_terrain_idx") || 0);
  window._smartTerrainBrushEnabled = false;

  window.saveTerrainSets = function() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(window.terrainBrushSets));
      localStorage.setItem("elveria_active_terrain_idx", String(window.activeTerrainSetIdx));
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "saveTerrainSets", sets: window.terrainBrushSets }));
      }
    } catch (e) {}
  };

  window.renameCurrentTerrainSet = function() {
    const cur = window.getActiveTerrainSet();
    if (!cur) return;
    const next = prompt("Новое название набора:", cur.name);
    if (next && next.trim()) {
      cur.name = next.trim();
      window.saveTerrainSets();
      window.renderSmartTerrainUI();
    }
  };

  window.duplicateCurrentTerrainSet = function() {
    const cur = window.getActiveTerrainSet();
    if (!cur) return;
    const copy = JSON.parse(JSON.stringify(cur));
    copy.id = "ts_" + Date.now();
    copy.name = cur.name + " (копия)";
    window.terrainBrushSets.push(copy);
    window.activeTerrainSetIdx = window.terrainBrushSets.length - 1;
    window.saveTerrainSets();
    window.renderSmartTerrainUI();
  };

  window.clearCurrentTerrainSlots = function() {
    const cur = window.getActiveTerrainSet();
    if (!cur) return;
    if (confirm("Очистить все 13 слотов и подложку в наборе «" + cur.name + "»?")) {
      cur.slots = {};
      cur.underTile = "";
      window.saveTerrainSets();
      window.renderSmartTerrainUI();
    }
  };

  if (!Array.isArray(window.terrainBrushSets) || window.terrainBrushSets.length === 0) {
    window.terrainBrushSets = [
      { id: "ts_shore", name: "🏝️ Остров / Берег", solid: false, underTile: "", slots: {} },
      { id: "ts_road", name: "🛤️ Дорога / Тропа", solid: false, underTile: "", slots: {} }
    ];
    window.saveTerrainSets();
  }

  window.getActiveTerrainSet = function() {
    if (!window.terrainBrushSets.length) return null;
    const idx = Math.max(0, Math.min(window.terrainBrushSets.length - 1, window.activeTerrainSetIdx));
    return window.terrainBrushSets[idx];
  };

  function getSetTileIds(setObj) {
    const ids = new Set();
    if (setObj && setObj.slots) {
      Object.values(setObj.slots).forEach(v => { if (v) ids.add(v); });
    }
    return ids;
  }

  function computeBitmaskTile(gx, gy, mapObj, setObj, groupIds) {
    const s = setObj.slots || {};
    const has = (x, y) => {
      const c = mapObj[x + "," + y];
      return !!c && (c.terrain ? c.terrain === setObj.id : groupIds.has(c.id));
    };

    const n = has(gx, gy - 1);
    const so = has(gx, gy + 1);
    const w = has(gx - 1, gy);
    const e = has(gx + 1, gy);

    // 1. Одиночная клетка (вокруг нет ни одного тайла этого набора)
    if (!n && !so && !w && !e) {
      return s.dot || s.center || s.top || window.selectedTileId;
    }

    // 2. Узкие дорожки и тупики толщиной в 1 клетку
    if (!n && !so && (w || e)) {
      return s.hline || s.center || s.top || s.bottom;
    }
    if (!w && !e && (n || so)) {
      return s.vline || s.center || s.left || s.right;
    }

    // 3. Внешние углы (2 смежные стороны пусты)
    if (!n && !w) return s.tl || s.top || s.left || s.center;
    if (!n && !e) return s.tr || s.top || s.right || s.center;
    if (!so && !w) return s.bl || s.bottom || s.left || s.center;
    if (!so && !e) return s.br || s.bottom || s.right || s.center;

    // 4. Прямые края (1 сторона пуста)
    if (!n) return s.top || s.center;
    if (!so) return s.bottom || s.center;
    if (!w) return s.left || s.center;
    if (!e) return s.right || s.center;

    // 5. Внутренние углы (все 4 прямых соседа есть, но диагональный пуст)
    if (n && w && !has(gx - 1, gy - 1) && s.itl) return s.itl;
    if (n && e && !has(gx + 1, gy - 1) && s.itr) return s.itr;
    if (so && w && !has(gx - 1, gy + 1) && s.ibl) return s.ibl;
    if (so && e && !has(gx + 1, gy + 1) && s.ibr) return s.ibr;

    return s.center || s.top || window.selectedTileId;
  }

  window.recalcTerrainNeighbors = function(cgx, cgy, targetMap, setObj) {
    const groupIds = getSetTileIds(setObj);
    if (groupIds.size === 0) return;
    const cols = typeof MAP_COLS !== "undefined" ? MAP_COLS : 25;
    const rows = typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = cgx + dx, ny = cgy + dy;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nk = nx + "," + ny;
        if (targetMap[nk] && (targetMap[nk].terrain ? targetMap[nk].terrain===setObj.id : groupIds.has(targetMap[nk].id))) {
          targetMap[nk].terrain=setObj.id;
          targetMap[nk].id = computeBitmaskTile(nx, ny, targetMap, setObj, groupIds);
        }
      }
    }
  };

  window.paintSmartTerrainAt = function(cgx, cgy) {
    const setObj = window.getActiveTerrainSet();
    if (!setObj || !setObj.slots || !setObj.slots.center) {
      if (typeof addChatLine === "function") addChatLine("", "⚠️ Сначала заполните слоты набора (нажмите ⚙️ Набор)!", "#ffae00");
      return true;
    }

    window._mapCacheDirty = true;
    const useDecorOverlay = Boolean(setObj.underTile);
    const layer = useDecorOverlay ? "decor" : (window.selectedTileLayer || "floor");
    const targetMap = (layer === "over") ? window.customOverMap : ((layer === "decor") ? window.customDecorMap : window.customTilesMap);
    const solid = Boolean(setObj.solid);
    const key = cgx + "," + cgy;

    if (useDecorOverlay && window.customTilesMap) {
      window.customTilesMap[key] = { id: setObj.underTile, solid: false };
    }

    targetMap[key] = { id: setObj.slots.center, solid, terrain:setObj.id };
    if (solid) window.customWalls.add(key);
    else if (layer === "floor") window.customWalls.delete(key);

    window.recalcTerrainNeighbors(cgx, cgy, targetMap, setObj);
    return true;
  };

  window.autoGrab3x3FromAtlas = function() {
    if (!window.selectedTileId || !window.selectedTileId.startsWith("atlas:")) {
      alert("Сначала тапните на листе тайлов по ВЕРХНЕМУ ЛЕВОМУ углу блока 3×3!");
      return;
    }
    const setObj = window.getActiveTerrainSet();
    if (!setObj) return;
    const parts = window.selectedTileId.slice(6).split("|");
    const fname = parts[0];
    const [bx, by, sw, sh] = parts[1].split(",").map(Number);
    const cfg = typeof window.getTilesetCfg === "function" ? window.getTilesetCfg(fname) : { size: sw, gap: 0 };
    const step = (cfg.size || sw) + (cfg.gap || 0);

    const makeId = (c, r) => "atlas:" + fname + "|" + (bx + c * step) + "," + (by + r * step) + "," + sw + "," + sh;
    setObj.slots.tl = makeId(0, 0);     setObj.slots.top = makeId(1, 0);    setObj.slots.tr = makeId(2, 0);
    setObj.slots.left = makeId(0, 1);   setObj.slots.center = makeId(1, 1); setObj.slots.right = makeId(2, 1);
    setObj.slots.bl = makeId(0, 2);     setObj.slots.bottom = makeId(1, 2); setObj.slots.br = makeId(2, 2);

    window.saveTerrainSets();
    window.renderSmartTerrainUI();
    if (typeof addChatLine === "function") addChatLine("", "⚡ Блок 3×3 загружен в набор «" + setObj.name + "»!", "#2ecc71");
  };

  setTimeout(function() {
    const prevPaint = window.paintTileAtCell;
    window.paintTileAtCell = function(cgx, cgy) {
      if (window._smartTerrainBrushEnabled) {
        return window.paintSmartTerrainAt(cgx, cgy);
      }
      if (typeof prevPaint === "function") return prevPaint(cgx, cgy);
    };

    const prevTap = window.handleEditorCanvasTap;
    window.handleEditorCanvasTap = function(e) {
      const res = prevTap ? prevTap.apply(this, arguments) : undefined;
      if (window.isEditorMode && window.editorBrush === "erase" && window._smartTerrainBrushEnabled && e && e.touches && e.touches[0]) {
        const t = e.touches[0];
        const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
        const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
        const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);
        const cur = window.getActiveTerrainSet();
        if (cur) {
          const targetMap = cur.underTile ? window.customDecorMap : ((window.selectedTileLayer === "decor") ? window.customDecorMap : window.customTilesMap);
          window.recalcTerrainNeighbors(cgx, cgy, targetMap, cur);
          window._mapCacheDirty = true;
        }
      }
      return res;
    };
  }, 700);

  window.createNewTerrainSet = function() {
    const name = prompt("Название набора (напр. Вода с берегом):", "Новый набор");
    if (!name || !name.trim()) return;
    window.terrainBrushSets.push({ id: "ts_" + Date.now(), name: name.trim(), solid: false, underTile: "", slots: {} });
    window.activeTerrainSetIdx = window.terrainBrushSets.length - 1;
    window.saveTerrainSets();
    window.renderSmartTerrainUI();
  };

  window.deleteCurrentTerrainSet = function() {
    if (window.terrainBrushSets.length <= 1) return;
    const cur = window.getActiveTerrainSet();
    if (cur && confirm("Удалить набор «" + cur.name + "»?")) {
      window.terrainBrushSets.splice(window.activeTerrainSetIdx, 1);
      window.activeTerrainSetIdx = 0;
      window.saveTerrainSets();
      window.renderSmartTerrainUI();
    }
  };

  window.assignTerrainSlot = function(slotKey) {
    const cur = window.getActiveTerrainSet();
    if (!cur || !window.selectedTileId) return;
    cur.slots[slotKey] = window.selectedTileId;
    window.saveTerrainSets();
    window.renderSmartTerrainUI();
  };

  window.assignTerrainUnderTile = function() {
    const cur = window.getActiveTerrainSet();
    if (!cur) return;
    cur.underTile = cur.underTile ? "" : (window.selectedTileId || "");
    window.saveTerrainSets();
    window.renderSmartTerrainUI();
  };

  window.toggleSmartTerrainMode = function() {
    window._smartTerrainBrushEnabled = !window._smartTerrainBrushEnabled;
    if (window._smartTerrainBrushEnabled && typeof window.setTileDrawMode === "function") {
      window.setTileDrawMode("brush");
    }
    window.renderSmartTerrainUI();
  };

  window.renderSmartTerrainUI = function() {
    const cur = window.getActiveTerrainSet();
    const sel = document.getElementById("stb-set-select");
    if (sel) {
      sel.innerHTML = window.terrainBrushSets.map((s, i) => '<option value="' + i + '">' + s.name + '</option>').join("");
      sel.value = String(window.activeTerrainSetIdx);
    }
    const modeBtn = document.getElementById("stb-active-toggle");
    if (modeBtn) {
      modeBtn.style.background = window._smartTerrainBrushEnabled ? "#238636" : "#1c222b";
      modeBtn.style.borderColor = window._smartTerrainBrushEnabled ? "#2ecc71" : "#484f58";
      modeBtn.innerText = window._smartTerrainBrushEnabled ? "✅ Авто-стык набора: ВКЛ (рисуйте по карте)" : "🖌️ Включить рисование набором";
    }
    const solidCb = document.getElementById("stb-solid-cb");
    if (solidCb && cur) solidCb.checked = Boolean(cur.solid);

    const underBtn = document.getElementById("stb-under-btn");
    if (underBtn && cur) {
      underBtn.innerText = cur.underTile ? "🌊 Подложка: ВКЛ (сброс)" : "🌊 Подложка: НЕТ (взять тайл)";
      underBtn.style.borderColor = cur.underTile ? "#38bdf8" : "#484f58";
    }

    const grid = document.getElementById("stb-slots-grid");
    if (!grid || !cur) return;
    const defs = [
      { k: "tl", l: "↖ Угол" }, { k: "top", l: "⬆ Верх" }, { k: "tr", l: "↗ Угол" }, { k: "itl", l: "◤ Внутр" }, { k: "itr", l: "◥ Внутр" },
      { k: "left", l: "⬅ Лево" }, { k: "center", l: "🟦 Центр" }, { k: "right", l: "➡ Право" }, { k: "ibl", l: "◣ Внутр" }, { k: "ibr", l: "◢ Внутр" },
      { k: "bl", l: "↙ Угол" }, { k: "bottom", l: "⬇ Низ" }, { k: "br", l: "↘ Угол" }, { k: "hline", l: "═ Гориз" }, { k: "vline", l: "║ Вертик" }, { k: "dot", l: "• Точка" }
    ];
    grid.innerHTML = "";
    defs.forEach(d => {
      const tid = cur.slots[d.k];
      const cell = document.createElement("div");
      cell.style.cssText = "background:#0d1117;border:1.5px solid " + (tid ? "#2ecc71" : "#30363d") + ";border-radius:4px;padding:2px;display:flex;flex-direction:column;align-items:center;cursor:pointer;";
      const cv = document.createElement("canvas");
      cv.width = 22; cv.height = 22; cv.style.cssText = "width:22px;height:22px;image-rendering:pixelated;background:#161b22;";
      if (tid && typeof window.drawSingleTileCell === "function") {
        window.drawSingleTileCell(cv.getContext("2d"), tid, 0, 0, 22, 22);
        if (tid.startsWith("atlas:") && typeof window.getRawAtlasImage === "function") {
          const im = window.getRawAtlasImage(tid.slice(6).split("|")[0]);
          if (im && !im.complete && !im._stbSlotHooked) {
            im._stbSlotHooked = true;
            im.addEventListener("load", () => { if (typeof window.renderSmartTerrainUI === "function") window.renderSmartTerrainUI(); }, { once: true });
          }
        }
      }
      const sp = document.createElement("span");
      sp.style.cssText = "font-size:7px;color:#c9d1d9;margin-top:1px;white-space:nowrap;";
      sp.innerText = d.l;
      cell.appendChild(cv); cell.appendChild(sp);
      cell.onclick = () => window.assignTerrainSlot(d.k);
      grid.appendChild(cell);
    });
  };

  setInterval(function() {
    const oldPanel = document.getElementById("autotile-master-panel");
    if (oldPanel) { const b1 = document.getElementById("stm-btn-autotile"); const w1 = document.getElementById("autotile-9-wrap"); if (b1) b1.style.display = "none"; if (w1) w1.style.display = "none"; }

    const host = document.getElementById("tile-dock-body-wrap") || document.getElementById("tile-palette-modal");
    if (host && !document.getElementById("smart-terrain-builder-box")) {
      const box = document.createElement("div");
      box.id = "smart-terrain-builder-box";
      box.style.cssText = "background:#090c10;border:1.5px solid #38bdf8;border-radius:6px;padding:5px;margin-top:5px;display:flex;flex-direction:column;gap:4px;";
      box.innerHTML =
        "<div style='display:flex;gap:3px;align-items:center;'>" +
          "<select id='stb-set-select' onchange='window.activeTerrainSetIdx=Number(this.value);window.saveTerrainSets();window.renderSmartTerrainUI();' style='flex:1;padding:4px;background:#161b22;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;font-weight:bold;font-size:10px;'></select>" +
          "<button type='button' onclick='window.createNewTerrainSet()' style='padding:4px 7px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:10px;'>+</button>" +
          "<button type='button' onclick='window.deleteCurrentTerrainSet()' style='padding:4px 6px;background:#7f1d1d;border:none;border-radius:4px;color:#fff;font-size:10px;'>✕</button>" +
          "<button type='button' onclick=\"const w=document.getElementById('stb-cfg-wrap');if(w)w.style.display=w.style.display==='none'?'flex':'none';window.renderSmartTerrainUI();\" style='padding:4px 7px;background:#1f6feb;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:10px;'>⚙️ Набор</button>" +
        "</div>" +
        "<button type='button' id='stb-active-toggle' onclick='window.toggleSmartTerrainMode()' style='width:100%;padding:5px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;'>🖌️ Включить рисование набором</button>" +
        "<div id='stb-cfg-wrap' style='display:none;flex-direction:column;gap:4px;border-top:1px solid #30363d;padding-top:4px;'>" +
          "<div style='display:flex;gap:4px;align-items:center;justify-content:space-between;'>" +
            "<button type='button' onclick='window.autoGrab3x3FromAtlas()' style='flex:1.4;padding:4px;background:#8957e5;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:9px;'>⚡ Взять блок 3×3 с листа</button>" +
            "<button type='button' id='stb-under-btn' onclick='window.assignTerrainUnderTile()' style='flex:1.2;padding:4px;background:#161b22;border:1px solid #484f58;border-radius:4px;color:#ffe58f;font-size:9px;'>🌊 Подложка</button>" +
            "<label style='display:flex;align-items:center;gap:2px;color:#ff7b72;font-size:9px;'><input type='checkbox' id='stb-solid-cb' onchange='const c=window.getActiveTerrainSet();if(c){c.solid=this.checked;window.saveTerrainSets();}'> Стена</label>" +
          "</div>" +
          "<div id='stb-slots-grid' style='display:grid;grid-template-columns:repeat(5,1fr);gap:3px;'></div>" +
        "</div>";
      host.insertBefore(box, host.firstChild);
      window.renderSmartTerrainUI();
    }
  }, 400);

  setInterval(function() {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1 && !socket._terrainSetsSynced) {
      socket._terrainSetsSynced = true;
      socket.send(JSON.stringify({ type: "getTerrainSets" }));
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "terrainSetsSync" && Array.isArray(msg.sets)) {
            if (msg.sets.length > 0) {
              window.terrainBrushSets = msg.sets;
              localStorage.setItem(STORAGE_KEY, JSON.stringify(msg.sets));
              window.renderSmartTerrainUI();
            } else if (Array.isArray(window.terrainBrushSets) && window.terrainBrushSets.length > 0) {
              window.saveTerrainSets();
            }
          }
        } catch (e) {}
      });
    }
  }, 400);


  setInterval(function() {
    if (typeof window.paintTileAtCell === "function" && !window.paintTileAtCell._smartLocked) {
      const basePaint = window.paintTileAtCell;
      const locked = function(cgx, cgy) {
        if (window._smartTerrainBrushEnabled) return window.paintSmartTerrainAt(cgx, cgy);
        return basePaint(cgx, cgy);
      };
      locked._smartLocked = true;
      window.paintTileAtCell = locked;
    }
  }, 500);

})();
