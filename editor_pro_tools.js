"use strict";
(function() {
  if (window.__editorProToolsV2) return;
  window.__editorProToolsV2 = true;
  window._edUndoStack = window._edUndoStack || [];
  window._edRedoStack = window._edRedoStack || [];
  window._tileDrawMode = window._tileDrawMode || "brush"; // "brush" | "rect" | "fill" | "picker"
  window._slicerDragSelectMode = Boolean(window._slicerDragSelectMode);
  window._rectStartCell = null;
  window._rectCurCell = null;
  window._editorRegionSelection = null;
  window._editorRegionAnchor = null;
  window._editorRegionClipboard = null;

  // Расширенная история: карта + размещённые объекты. Снимки ограничены по размеру и количеству.
  function cloneEditorValue(value, fallback) {
    try { return JSON.parse(JSON.stringify(value)); } catch (_) { return fallback; }
  }
  function captureEditorSnapshot() {
    return {
      tiles: cloneEditorValue(window.customTilesMap || {}, {}),
      decor: cloneEditorValue(window.customDecorMap || {}, {}),
      over: cloneEditorValue(window.customOverMap || {}, {}),
      walls: Array.from(window.customWalls || []),
      portals: cloneEditorValue(window.customPortals || [], []),
      spawn: cloneEditorValue(window.HERO_SPAWN || { gx: 9, gy: 17 }, { gx: 9, gy: 17 }),
      mobs: (typeof enemies !== "undefined" && Array.isArray(enemies)) ? cloneEditorValue(enemies, []) : null,
      items: (typeof worldItems !== "undefined" && Array.isArray(worldItems)) ? cloneEditorValue(worldItems, []) : null
    };
  }
  function restoreEditorSnapshot(snap) {
    if (!snap) return;
    window.customTilesMap = cloneEditorValue(snap.tiles, {});
    window.customDecorMap = cloneEditorValue(snap.decor, {});
    window.customOverMap = cloneEditorValue(snap.over, {});
    window.customWalls = new Set(snap.walls || []);
    window.customPortals = cloneEditorValue(snap.portals, []);
    window.HERO_SPAWN = cloneEditorValue(snap.spawn, { gx: 9, gy: 17 });
    if (snap.mobs && typeof enemies !== "undefined" && Array.isArray(enemies)) {
      enemies.length = 0; snap.mobs.forEach(m => enemies.push(m));
    }
    if (snap.items && typeof worldItems !== "undefined" && Array.isArray(worldItems)) {
      worldItems.length = 0; snap.items.forEach(it => worldItems.push(it));
    }
    window._mapCacheDirty = true;
    if (typeof window.rebuildMapCache === "function") window.rebuildMapCache();
  }
  window.pushEditorUndoSnapshot = function() {
    try {
      window._edUndoStack.push(captureEditorSnapshot());
      if (window._edUndoStack.length > 40) window._edUndoStack.shift();
      window._edRedoStack.length = 0;
      updateHistoryButtons();
    } catch (e) { if (typeof pushDevLog === "function") pushDevLog("EDITOR_HISTORY", String(e)); }
  };
  window.performEditorUndo = function() {
    if (!window._edUndoStack.length) {
      if (typeof addChatLine === "function") addChatLine("", "↩️ Нет действий для отмены", "#8b949e");
      return;
    }
    window._edRedoStack.push(captureEditorSnapshot());
    restoreEditorSnapshot(window._edUndoStack.pop());
    updateHistoryButtons();
    if (typeof addChatLine === "function") addChatLine("", "↩️ Действие отменено", "#7dd3fc");
  };
  window.performEditorRedo = function() {
    if (!window._edRedoStack.length) {
      if (typeof addChatLine === "function") addChatLine("", "↪️ Нет действий для повтора", "#8b949e");
      return;
    }
    window._edUndoStack.push(captureEditorSnapshot());
    restoreEditorSnapshot(window._edRedoStack.pop());
    updateHistoryButtons();
    if (typeof addChatLine === "function") addChatLine("", "↪️ Действие повторено", "#7dd3fc");
  };
  function updateHistoryButtons() {
    const undo = document.getElementById("ed-undo-btn");
    const redo = document.getElementById("ed-redo-btn");
    if (undo) { undo.disabled = !window._edUndoStack.length; undo.style.opacity = undo.disabled ? ".45" : "1"; }
    if (redo) { redo.disabled = !window._edRedoStack.length; redo.style.opacity = redo.disabled ? ".45" : "1"; }
  }

  // 2. Заливка замкнутой области (Flood Fill)
  window.floodFillTileArea = function(startGx, startGy) {
    const layer = window.selectedTileLayer || "floor";
    const targetMap = (layer === "over") ? window.customOverMap : ((layer === "decor") ? window.customDecorMap : window.customTilesMap);
    const cols = typeof MAP_COLS !== "undefined" ? MAP_COLS : 25;
    const rows = typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25;
    if (startGx < 0 || startGx >= cols || startGy < 0 || startGy >= rows) return;

    const startKey = startGx + "," + startGy;
    const origTileId = (targetMap[startKey] && targetMap[startKey].id) || "";
    const newTileId = window.selectedTileId || "builtin:stone";
    if (origTileId === newTileId) return;

    const queue = [[startGx, startGy]];
    const visited = new Set([startKey]);
    let filled = 0;

    while (queue.length > 0 && filled < 1600) {
      const [cx, cy] = queue.shift();
      const k = cx + "," + cy;
      targetMap[k] = { id: newTileId, solid: Boolean(window.selectedTileSolid) };
      if (window.selectedTileSolid) window.customWalls.add(k);
      else if (layer === "floor") window.customWalls.delete(k);
      filled++;

      const neighbors = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
      for (let i = 0; i < neighbors.length; i++) {
        const [nx, ny] = neighbors[i];
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nk = nx + "," + ny;
        if (visited.has(nk)) continue;
        visited.add(nk);
        const curId = (targetMap[nk] && targetMap[nk].id) || "";
        if (curId === origTileId) {
          queue.push([nx, ny]);
        }
      }
    }
    window._mapCacheDirty = true;
    if (typeof addChatLine === "function") addChatLine("", "🪣 Залито клеток: " + filled, "#7ee787");
  };

  // 3. Пипетка (копирование тайла и слоя с клетки карты)
  window.pickTileFromCell = function(cgx, cgy) {
    const key = cgx + "," + cgy;
    let found = null;
    let foundLayer = "floor";

    if (window.customOverMap && window.customOverMap[key]) {
      found = window.customOverMap[key]; foundLayer = "over";
    } else if (window.customDecorMap && window.customDecorMap[key]) {
      found = window.customDecorMap[key]; foundLayer = "decor";
    } else if (window.customTilesMap && window.customTilesMap[key]) {
      found = window.customTilesMap[key]; foundLayer = "floor";
    }

    if (!found || !found.id) {
      if (typeof addChatLine === "function") addChatLine("", "💉 Клетка (" + cgx + "," + cgy + ") пуста", "#8b949e");
      return;
    }

    window.selectedTileId = found.id;
    window.tileStampSize = { w: 1, h: 1 };
    if (typeof window.setTileLayer === "function") window.setTileLayer(foundLayer);
    window.selectedTileSolid = Boolean(found.solid);
    const solidCb = document.getElementById("ed-tile-solid");
    if (solidCb) solidCb.checked = window.selectedTileSolid;

    if (found.id.startsWith("atlas:")) {
      const fname = found.id.slice(6).split("|")[0];
      window.selectedTileSource = fname;
    } else if (found.id.startsWith("builtin:")) {
      window.selectedTileSource = "builtin";
    }

    window.setTileDrawMode("brush");
    if (typeof addChatLine === "function") addChatLine("", "💉 Скопирован тайл со слоя [" + foundLayer + "]", "#38bdf8");
  };

  // 4. Заливка прямоугольника от угла (x1,y1) до угла (x2,y2)
  window.fillTileRectangle = function(x1, y1, x2, y2) {
    const minX = Math.max(0, Math.min(x1, x2));
    const maxX = Math.min((typeof MAP_COLS !== "undefined" ? MAP_COLS : 25) - 1, Math.max(x1, x2));
    const minY = Math.max(0, Math.min(y1, y2));
    const maxY = Math.min((typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25) - 1, Math.max(y1, y2));

    const stW = Math.max(1, (window.tileStampSize && window.tileStampSize.w) || 1);
    const stH = Math.max(1, (window.tileStampSize && window.tileStampSize.h) || 1);

    for (let y = minY; y <= maxY; y += stH) {
      for (let x = minX; x <= maxX; x += stW) {
        if (typeof window.paintTileAtCell === "function") {
          window.paintTileAtCell(x, y);
        }
      }
    }
    window._mapCacheDirty = true;
  };

  // 5. Переключение режимов рисования (Кисть / Прямоугольник / Заливка / Пипетка)
  window.setTileDrawMode = function(mode) {
    window._tileDrawMode = mode;
    if (typeof window.setEditorBrush === "function") window.setEditorBrush("tile");
    ["brush", "rect", "fill", "picker"].forEach(m => {
      const btn = document.getElementById("tdm-" + m);
      if (btn) {
        const active = (m === mode);
        btn.style.background = active ? "#38bdf8" : "#1c222b";
        btn.style.color = active ? "#111" : "#fff";
        btn.style.borderColor = active ? "#38bdf8" : "#484f58";
      }
    });
  };

  // 6. Переключатель режима "Выделить объект пальцем" прямо на листе тайлов
  window.toggleSlicerDragSelect = function() {
    window._slicerDragSelectMode = !window._slicerDragSelectMode;
    const btn = document.getElementById("sl-drag-select-btn");
    if (btn) {
      btn.style.background = window._slicerDragSelectMode ? "#238636" : "#21262d";
      btn.style.borderColor = window._slicerDragSelectMode ? "#2ecc71" : "#484f58";
      btn.innerText = window._slicerDragSelectMode ? "✂️ Выделение: ВКЛ (тяните по листу)" : "✂️ Выделить объект";
    }
    const grid = document.getElementById("ed-tiles-palette-grid");
    if (grid) {
      grid.style.overflow = window._slicerDragSelectMode ? "hidden" : "auto";
      grid.style.touchAction = window._slicerDragSelectMode ? "none" : "auto";
    }
  };

  function attachPaletteDragSelect() {
    const box = document.getElementById("ed-tiles-palette-grid");
    if (!box || box._dragSelectBound) return;
    box._dragSelectBound = true;

    let startCell = null;

    function getAtlasCellAtTouch(touch) {
      const wrap = box.firstElementChild;
      if (!wrap) return null;
      const rect = wrap.getBoundingClientRect();
      const fname = window.selectedTileSource;
      if (!fname || fname === "builtin" || typeof window.getTilesetCfg !== "function") return null;
      const cfg = window.getTilesetCfg(fname);
      const z = window.slicerZoom || 1;
      const step = (cfg.size + cfg.gap) * z;
      const relX = touch.clientX - rect.left - cfg.offX * z;
      const relY = touch.clientY - rect.top - cfg.offY * z;
      const col = Math.max(0, Math.floor(relX / step));
      const row = Math.max(0, Math.floor(relY / step));
      return { col, row, cfg, fname };
    }

    function applyDragSelection(c1, c2) {
      if (!c1 || !c2) return;
      const minC = Math.min(c1.col, c2.col);
      const maxC = Math.max(c1.col, c2.col);
      const minR = Math.min(c1.row, c2.row);
      const maxR = Math.max(c1.row, c2.row);
      const w = Math.min(8, maxC - minC + 1);
      const h = Math.min(8, maxR - minR + 1);
      const cfg = c1.cfg;
      const step = cfg.size + cfg.gap;
      const sx = cfg.offX + minC * step;
      const sy = cfg.offY + minR * step;

      window.selectedTileId = "atlas:" + c1.fname + "|" + sx + "," + sy + "," + cfg.size + "," + cfg.size;
      window.tileStampSize = { w, h };
      const swInp = document.getElementById("sl-stamp-w");
      const shInp = document.getElementById("sl-stamp-h");
      if (swInp) swInp.value = w;
      if (shInp) shInp.value = h;
      if (typeof window.renderTilePaletteGrid === "function") window.renderTilePaletteGrid();
    }

    box.addEventListener("touchstart", function(e) {
      if (!window._slicerDragSelectMode || window.selectedTileSource === "builtin") return;
      e.preventDefault();
      e.stopPropagation();
      startCell = getAtlasCellAtTouch(e.touches[0]);
      if (startCell) applyDragSelection(startCell, startCell);
    }, { passive: false });

    box.addEventListener("touchmove", function(e) {
      if (!window._slicerDragSelectMode || !startCell) return;
      e.preventDefault();
      e.stopPropagation();
      const cur = getAtlasCellAtTouch(e.touches[0]);
      if (cur) applyDragSelection(startCell, cur);
    }, { passive: false });

    box.addEventListener("touchend", function() {
      if (startCell && window._slicerDragSelectMode) {
        if (typeof addChatLine === "function" && window.tileStampSize) {
          addChatLine("", "✂️ Выделен объект размером " + window.tileStampSize.w + "×" + window.tileStampSize.h + " кл.", "#2ecc71");
        }
      }
      startCell = null;
    });
  }

  // 7. Перехват тапов и протяжки по карте в режиме редактора для Прямоугольника, Заливки, Пипетки и Undo
  function getGridCoordsFromTouch(touch) {
    const wx = (touch.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
    const wy = (touch.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
    return { cgx: Math.floor(wx / TILE_SIZE), cgy: Math.floor(wy / TILE_SIZE) };
  }

  if (!window._proToolsCanvasBound && typeof canvas !== "undefined") {
    window._proToolsCanvasBound = true;

    canvas.addEventListener("touchstart", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      const { cgx, cgy } = getGridCoordsFromTouch(e.touches[0]);
      if (cgx < 0 || cgx >= MAP_COLS || cgy < 0 || cgy >= MAP_ROWS) return;

      if (window.editorBrush !== "move" && !(window.editorBrush === "tile" && window._tileDrawMode === "picker")) {
        window.pushEditorUndoSnapshot();
      }

      if (window.editorBrush === "tile") {
        const mode = window._tileDrawMode || "brush";
        if (mode === "fill") {
          e.stopImmediatePropagation();
          window.floodFillTileArea(cgx, cgy);
        } else if (mode === "picker") {
          e.stopImmediatePropagation();
          window.pickTileFromCell(cgx, cgy);
        } else if (mode === "rect") {
          e.stopImmediatePropagation();
          window._rectStartCell = { gx: cgx, gy: cgy };
          window._rectCurCell = { gx: cgx, gy: cgy };
        }
      }
    }, true);

    canvas.addEventListener("touchmove", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      if (window.editorBrush === "tile" && window._tileDrawMode === "rect" && window._rectStartCell) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const { cgx, cgy } = getGridCoordsFromTouch(e.touches[0]);
        window._rectCurCell = {
          gx: Math.max(0, Math.min(MAP_COLS - 1, cgx)),
          gy: Math.max(0, Math.min(MAP_ROWS - 1, cgy))
        };
      }
    }, { capture: true, passive: false });

    canvas.addEventListener("touchend", function() {
      if (window.isEditorMode && window.editorBrush === "tile" && window._tileDrawMode === "rect" && window._rectStartCell && window._rectCurCell) {
        window.fillTileRectangle(
          window._rectStartCell.gx, window._rectStartCell.gy,
          window._rectCurCell.gx, window._rectCurCell.gy
        );
        window._rectStartCell = null;
        window._rectCurCell = null;
      }
    }, true);
  }

  // Предпросмотр рамки прямоугольника на холсте при протяжке
  if (typeof window.drawAllObstacles === "function" && !window.drawAllObstacles._rectPreviewHooked) {
    const prevObsForRect = window.drawAllObstacles;
    const wrappedObsRect = function() {
      prevObsForRect();
      if (window.isEditorMode && window._rectStartCell && window._rectCurCell && typeof ctx !== "undefined") {
        const x1 = Math.min(window._rectStartCell.gx, window._rectCurCell.gx);
        const y1 = Math.min(window._rectStartCell.gy, window._rectCurCell.gy);
        const w = Math.abs(window._rectCurCell.gx - window._rectStartCell.gx) + 1;
        const h = Math.abs(window._rectCurCell.gy - window._rectStartCell.gy) + 1;

        ctx.save();
        ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
        ctx.fillRect(OX + x1 * TILE_SIZE, OY + y1 * TILE_SIZE, w * TILE_SIZE, h * TILE_SIZE);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        (ctx._rawStrokeRect || ctx.strokeRect.bind(ctx))(OX + x1 * TILE_SIZE, OY + y1 * TILE_SIZE, w * TILE_SIZE, h * TILE_SIZE);
        ctx.fillStyle = "#ffe58f";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText(w + "×" + h, OX + x1 * TILE_SIZE + 6, OY + y1 * TILE_SIZE + 14);
        ctx.restore();
      }
      if (window.isEditorMode && window._editorRegionSelection && typeof ctx !== "undefined") {
        const r = window._editorRegionSelection;
        const x = OX + r.x1 * TILE_SIZE, y = OY + r.y1 * TILE_SIZE;
        const w = (r.x2 - r.x1 + 1) * TILE_SIZE, h = (r.y2 - r.y1 + 1) * TILE_SIZE;
        ctx.save();
        ctx.fillStyle = "rgba(46, 204, 113, 0.18)";
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = "#2ecc71"; ctx.lineWidth = 2;
        (ctx._rawStrokeRect || ctx.strokeRect.bind(ctx))(x, y, w, h);
        ctx.fillStyle = "#7ee787"; ctx.font = "bold 11px sans-serif";
        ctx.fillText("ВЫДЕЛЕНО " + (r.x2-r.x1+1) + "×" + (r.y2-r.y1+1), x + 4, y + 13);
        ctx.restore();
      }
    };
    wrappedObsRect._rectPreviewHooked = true;
    window.drawAllObstacles = wrappedObsRect;
  }

  // Проверка целостности карты перед сохранением/публикацией.
  window.validateEditorMap = function(showResult) {
    const issues = [];
    const cols = Number(typeof MAP_COLS !== "undefined" ? MAP_COLS : 25) || 25;
    const rows = Number(typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25) || 25;
    const inBounds = (x, y) => Number.isInteger(Number(x)) && Number.isInteger(Number(y)) && Number(x) >= 0 && Number(y) >= 0 && Number(x) < cols && Number(y) < rows;
    const walls = window.customWalls || new Set();
    const spawn = window.HERO_SPAWN || { gx: 9, gy: 17 };
    if (!inBounds(spawn.gx, spawn.gy)) issues.push("Точка появления находится за границами карты.");
    if (walls.has(Number(spawn.gx) + "," + Number(spawn.gy))) issues.push("Точка появления находится в стене.");
    [ ["Пол", window.customTilesMap], ["Декор", window.customDecorMap], ["Верхний слой", window.customOverMap] ].forEach(([label, map]) => {
      Object.keys(map || {}).forEach(key => {
        const parts = key.split(",").map(Number);
        if (parts.length !== 2 || !inBounds(parts[0], parts[1])) issues.push(label + ": неверная координата " + key + ".");
        if (!map[key] || typeof map[key].id !== "string") issues.push(label + ": повреждённая запись " + key + ".");
      });
    });
    (window.customPortals || []).forEach((p, i) => {
      if (!inBounds(p.gx, p.gy)) issues.push("Портал №" + (i + 1) + " расположен за границами карты.");
      if (!p.targetMapId) issues.push("У портала №" + (i + 1) + " не указана целевая карта.");
    });
    if (typeof enemies !== "undefined" && Array.isArray(enemies)) enemies.forEach((m, i) => {
      if (!m || !inBounds(m.spawnGx ?? m.gx, m.spawnGy ?? m.gy)) issues.push("Объект/монстр №" + (i + 1) + " находится за границами карты.");
      if (m && Number(m.maxHp || m.hp) <= 0) issues.push("У монстра №" + (i + 1) + " некорректное HP.");
    });
    if (typeof worldItems !== "undefined" && Array.isArray(worldItems)) worldItems.filter(it => it && !it.collected).forEach((it, i) => {
      if (!inBounds(it.gx, it.gy)) issues.push("Предмет на земле №" + (i + 1) + " находится за границами карты.");
    });
    const unique = Array.from(new Set(issues));
    window._lastEditorValidation = { ok: unique.length === 0, issues: unique, checkedAt: Date.now() };
    if (showResult !== false && typeof addChatLine === "function") {
      addChatLine("", unique.length ? "⚠️ Проверка карты: найдено проблем — " + unique.length : "✅ Проверка карты пройдена: явных ошибок не найдено.", unique.length ? "#ffb454" : "#7ee787");
      unique.slice(0, 8).forEach(x => addChatLine("", "• " + x, "#ffb454"));
      if (unique.length > 8) addChatLine("", "…и ещё " + (unique.length - 8) + " замечаний.", "#8b949e");
    }
    return window._lastEditorValidation;
  };

  // Копирование и вставка прямоугольного фрагмента карты (тайлы, стены, порталы, NPC/мобы, предметы).
  window.editorRegionTap = function(gx, gy) {
    if (!window._editorRegionAnchor) {
      window._editorRegionAnchor = { gx, gy };
      window._editorRegionSelection = { x1: gx, y1: gy, x2: gx, y2: gy };
      if (typeof addChatLine === "function") addChatLine("", "Выбери второй угол области.", "#7dd3fc");
      return;
    }
    const a = window._editorRegionAnchor;
    window._editorRegionSelection = { x1: Math.min(a.gx, gx), y1: Math.min(a.gy, gy), x2: Math.max(a.gx, gx), y2: Math.max(a.gy, gy) };
    window._editorRegionAnchor = null;
    const r = window._editorRegionSelection;
    if (typeof addChatLine === "function") addChatLine("", "✂️ Выделена область " + (r.x2-r.x1+1) + "×" + (r.y2-r.y1+1) + ". Нажми «Копировать». ", "#7dd3fc");
  };
  window.copyEditorRegion = function() {
    const r = window._editorRegionSelection;
    if (!r) { if (typeof addChatLine === "function") addChatLine("", "Сначала выдели область двумя нажатиями по карте.", "#ffb454"); return; }
    const copyMap = map => {
      const out = {};
      Object.keys(map || {}).forEach(k => { const [x,y] = k.split(",").map(Number); if (x>=r.x1 && x<=r.x2 && y>=r.y1 && y<=r.y2) out[(x-r.x1)+","+(y-r.y1)] = cloneEditorValue(map[k], null); });
      return out;
    };
    window._editorRegionClipboard = {
      width: r.x2-r.x1+1, height: r.y2-r.y1+1,
      tiles: copyMap(window.customTilesMap), decor: copyMap(window.customDecorMap), over: copyMap(window.customOverMap),
      walls: Array.from(window.customWalls || []).filter(k => { const [x,y]=k.split(",").map(Number); return x>=r.x1&&x<=r.x2&&y>=r.y1&&y<=r.y2; }).map(k => { const [x,y]=k.split(",").map(Number); return (x-r.x1)+","+(y-r.y1); }),
      mobs: (typeof enemies !== "undefined" ? enemies : []).filter(m => { const x=m.spawnGx ?? m.gx, y=m.spawnGy ?? m.gy; return x>=r.x1&&x<=r.x2&&y>=r.y1&&y<=r.y2; }).map(m => cloneEditorValue(m, null)),
      items: (typeof worldItems !== "undefined" ? worldItems : []).filter(it => it && !it.collected && it.gx>=r.x1&&it.gx<=r.x2&&it.gy>=r.y1&&it.gy<=r.y2).map(it => cloneEditorValue(it, null)),
      portals: (window.customPortals || []).filter(p => p.gx>=r.x1&&p.gx<=r.x2&&p.gy>=r.y1&&p.gy<=r.y2).map(p => cloneEditorValue(p, null))
    };
    if (typeof addChatLine === "function") addChatLine("", "📋 Фрагмент скопирован: " + window._editorRegionClipboard.width + "×" + window._editorRegionClipboard.height + ". Выбери «Вставить» и место на карте.", "#7ee787");
  };
  window.pasteEditorRegionAt = function(gx, gy) {
    const c = window._editorRegionClipboard;
    if (!c) { if (typeof addChatLine === "function") addChatLine("", "Буфер редактора пуст.", "#ffb454"); return; }
    const cols = typeof MAP_COLS !== "undefined" ? MAP_COLS : 25, rows = typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25;
    if (gx + c.width > cols || gy + c.height > rows) { if (typeof addChatLine === "function") addChatLine("", "Фрагмент не помещается в границы карты.", "#ffb454"); return; }
    window.pushEditorUndoSnapshot();
    [[c.tiles,window.customTilesMap],[c.decor,window.customDecorMap],[c.over,window.customOverMap]].forEach(([src,dst]) => Object.keys(src).forEach(k => { const [x,y]=k.split(",").map(Number); dst[(gx+x)+","+(gy+y)] = cloneEditorValue(src[k], null); }));
    c.walls.forEach(k => { const [x,y]=k.split(",").map(Number); window.customWalls.add((gx+x)+","+(gy+y)); });
    if (typeof enemies !== "undefined") {
      let nextId = enemies.reduce((max, m) => Math.max(max, Number(m && m.id) || 0), 0) + 1;
      c.mobs.forEach(m => {
        const n=cloneEditorValue(m, null); if (!n) return;
        n.gx=(n.spawnGx ?? n.gx)-window._editorRegionSelection.x1+gx;
        n.gy=(n.spawnGy ?? n.gy)-window._editorRegionSelection.y1+gy;
        n.spawnGx=n.gx; n.spawnGy=n.gy; n.id=nextId++;
        n.x=n.gx*TILE_SIZE; n.y=n.gy*TILE_SIZE; n.nextGx=n.gx; n.nextGy=n.gy;
        n.alive=true; n.hp=Number(n.maxHp || n.hp) || 60; n.maxHp=n.hp; n.respawnTimer=0;
        delete n.attackers;
        enemies.push(n);
      });
    }
    if (typeof worldItems !== "undefined") c.items.forEach(it => { const n=cloneEditorValue(it,null); if(n){n.gx=n.gx-window._editorRegionSelection.x1+gx;n.gy=n.gy-window._editorRegionSelection.y1+gy;worldItems.push(n);} });
    c.portals.forEach(p => { const n=cloneEditorValue(p,null); if(n){n.gx=n.gx-window._editorRegionSelection.x1+gx;n.gy=n.gy-window._editorRegionSelection.y1+gy;window.customPortals.push(n);} });
    window._mapCacheDirty = true;
    window.editorBrush = "move";
    if (typeof addChatLine === "function") addChatLine("", "📌 Фрагмент вставлен. Не забудь сохранить карту.", "#7ee787");
  };

  // 8. Монтирование кнопок в интерфейс Редактора и Палитры тайлов
  setInterval(function() {
    attachPaletteDragSelect();

    const saveBtn = Array.from(document.querySelectorAll("#editor-toolbar button")).find(b => b.textContent && b.textContent.includes("Сохранить"));
    if (saveBtn && saveBtn.parentElement) {
      const parent = saveBtn.parentElement;
      function addEditorButton(id, label, title, action, color) {
        if (document.getElementById(id)) return;
        const b = document.createElement("button"); b.id=id; b.type="button"; b.innerText=label; b.title=title;
        b.style.cssText="padding:3px 7px;border-radius:6px;border:1px solid "+color+";background:#0f2537;color:"+color+";font-size:11px;font-weight:bold;";
        b.onclick=action; parent.insertBefore(b, saveBtn);
      }
      addEditorButton("ed-undo-btn", "↩️", "Отменить (Ctrl+Z)", window.performEditorUndo, "#7dd3fc");
      addEditorButton("ed-redo-btn", "↪️", "Повторить (Ctrl+Y)", window.performEditorRedo, "#7ee787");
      addEditorButton("ed-validate-btn", "✓", "Проверить карту", () => window.validateEditorMap(true), "#ffd479");
      updateHistoryButtons();
    }
    const toolGrid = document.getElementById("dev-tiles-grid");
    if (toolGrid && !document.getElementById("ed-region-select-btn")) {
      const region = document.createElement("button"); region.id="ed-region-select-btn"; region.type="button"; region.innerHTML="<span style='font-size:15px'>▧</span><span>Область</span>";
      region.style.cssText="padding:7px 4px;border-radius:8px;border:1px solid #38bdf8;background:#0f2537;color:#7dd3fc;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;";
      region.onclick=() => { window.editorBrush="region_select"; window._editorRegionAnchor=null; window._editorRegionSelection=null; if(typeof addChatLine==='function') addChatLine('', 'Выбери два угла области на карте.', '#7dd3fc'); };
      toolGrid.appendChild(region);
      const copy = document.createElement("button"); copy.id="ed-region-copy-btn"; copy.type="button"; copy.innerHTML="<span style='font-size:15px'>📋</span><span>Копировать</span>";
      copy.style.cssText=region.style.cssText; copy.onclick=window.copyEditorRegion; toolGrid.appendChild(copy);
      const paste = document.createElement("button"); paste.id="ed-region-paste-btn"; paste.type="button"; paste.innerHTML="<span style='font-size:15px'>📌</span><span>Вставить</span>";
      paste.style.cssText=region.style.cssText; paste.onclick=() => { if(!window._editorRegionClipboard){ if(typeof addChatLine==='function')addChatLine('', 'Сначала скопируй область.', '#ffb454'); return; } window.editorBrush="region_paste"; if(typeof addChatLine==='function')addChatLine('', 'Нажми на клетку, где должен начаться фрагмент.', '#7dd3fc'); }; toolGrid.appendChild(paste);
    }

    const slicerBar = document.getElementById("slicer-controls-bar");
    if (slicerBar && !document.getElementById("sl-drag-select-btn")) {
      const db = document.createElement("button");
      db.id = "sl-drag-select-btn";
      db.type = "button";
      db.innerText = "✂️ Выделить объект";
      db.style.cssText = "width:100%;padding:4px;margin-top:2px;background:#21262d;border:1px solid #484f58;border-radius:5px;color:#ffe58f;font-size:10px;font-weight:bold;";
      db.onclick = window.toggleSlicerDragSelect;
      slicerBar.appendChild(db);
    }

    const tileModal = document.getElementById("tile-palette-modal");
    if (tileModal && !document.getElementById("tile-draw-modes-row")) {
      const row = document.createElement("div");
      row.id = "tile-draw-modes-row";
      row.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:5px;";
      row.innerHTML =
        "<button type='button' id='tdm-brush' onclick=\"window.setTileDrawMode('brush')\" style='padding:4px 2px;border-radius:5px;border:1px solid #38bdf8;background:#38bdf8;color:#111;font-weight:bold;font-size:10px;'>🖌️ Кисть</button>" +
        "<button type='button' id='tdm-rect' onclick=\"window.setTileDrawMode('rect')\" style='padding:4px 2px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;'>⬜ Прямоуг.</button>" +
        "<button type='button' id='tdm-fill' onclick=\"window.setTileDrawMode('fill')\" style='padding:4px 2px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;'>🪣 Заливка</button>" +
        "<button type='button' id='tdm-picker' onclick=\"window.setTileDrawMode('picker')\" style='padding:4px 2px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;'>💉 Пипетка</button>";
      tileModal.insertBefore(row, tileModal.lastElementChild);
    }
  }, 400);
  // Горячие клавиши и интеграция выделения/вставки в существующий обработчик карты.
  if (!window._editorProKeyboardBound) {
    window._editorProKeyboardBound = true;
    document.addEventListener("keydown", function(e) {
      if (!window.isEditorMode || !(e.ctrlKey || e.metaKey)) return;
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (["input", "textarea", "select"].includes(tag) || (e.target && e.target.isContentEditable)) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); window.performEditorUndo(); }
      else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); window.performEditorRedo(); }
    });
  }
  if (!window._editorRegionTapWrapped && typeof window.handleEditorCanvasTap === "function") {
    window._editorRegionTapWrapped = true;
    const originalTap = window.handleEditorCanvasTap;
    window.handleEditorCanvasTap = function(e) {
      if (window.isEditorMode && (window.editorBrush === "region_select" || window.editorBrush === "region_paste" || (window.editorBrush === "tile" && ["fill", "picker", "rect"].includes(window._tileDrawMode || "brush")))) {
        const t = e && e.touches && e.touches.length ? e.touches.item(0) : null;
        if (!t) return;
        e.stopImmediatePropagation();
        const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
        const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
        const gx = Math.floor(wx / TILE_SIZE), gy = Math.floor(wy / TILE_SIZE);
        if (gx < 0 || gx >= MAP_COLS || gy < 0 || gy >= MAP_ROWS) return;
        if (window.editorBrush === "region_select") window.editorRegionTap(gx, gy);
        else if (window.editorBrush === "region_paste") window.pasteEditorRegionAt(gx, gy);
        else if (window._tileDrawMode === "fill") { window.pushEditorUndoSnapshot(); window.floodFillTileArea(gx, gy); }
        else if (window._tileDrawMode === "picker") window.pickTileFromCell(gx, gy);
        else if (window._tileDrawMode === "rect") { window.pushEditorUndoSnapshot(); window._rectStartCell={gx,gy}; window._rectCurCell={gx,gy}; }
        return;
      }
      if (window.isEditorMode && window.editorBrush !== "move" && !(window.editorBrush === "tile" && window._tileDrawMode === "picker")) {
        window.pushEditorUndoSnapshot();
      }
      return originalTap.apply(this, arguments);
    };
  }
})();

// === УМНЫЕ ПОЛОСЫ ПЕРЕХОДА (ПРОТЯЖКОЙ ПАЛЬЦА) И АВТОВЫХОД ПО СТОРОНАМ КАРТЫ ===
(function() {
  if (window.__editorPortalStripTools) return;
  window.__editorPortalStripTools = true;
  window._portalZoneDragMode = false;
  window._ptZoneStart = null;
  window._ptZoneCur = null;

  window.startPortalStripBrush = function() {
    const targetId = document.getElementById("ed-pt-target-map")?.value || "default";
    const entrySide = document.getElementById("ed-pt-entry-side")?.value || "coords";
    window.editorPortalPreset = {
      name: document.getElementById("ed-pt-name")?.value.trim() || "Переход",
      targetMapId: targetId,
      entrySide: entrySide,
      targetGx: Math.max(0, Number(document.getElementById("ed-pt-gx")?.value) || 9),
      targetGy: Math.max(0, Number(document.getElementById("ed-pt-gy")?.value) || 17)
    };
    window._portalZoneDragMode = true;
    const pm = document.getElementById("portal-builder-modal");
    if (pm) pm.style.display = "none";
    if (typeof setEditorBrush === "function") setEditorBrush("portal_strip");
    if (typeof addChatLine === "function") {
      addChatLine("", "🛣️ Проведите пальцем по карте, чтобы нарисовать полосу перехода в [" + targetId + "]", "#38bdf8");
    }
  };

  if (typeof window.setEditorBrush === "function" && !window.setEditorBrush._stripResetWrapped) {
    const origSetBr = window.setEditorBrush;
    const wrappedSetBr = function(b) {
      if (b !== "portal_strip") window._portalZoneDragMode = false;
      return origSetBr(b);
    };
    wrappedSetBr._stripResetWrapped = true;
    window.setEditorBrush = wrappedSetBr;
  }

  function getCellFromTouch(touch) {
    const wx = (touch.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
    const wy = (touch.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
    return {
      gx: Math.max(0, Math.min((typeof MAP_COLS !== "undefined" ? MAP_COLS : 25) - 1, Math.floor(wx / TILE_SIZE))),
      gy: Math.max(0, Math.min((typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25) - 1, Math.floor(wy / TILE_SIZE)))
    };
  }

  if (typeof canvas !== "undefined" && !window._portalStripCanvasBound) {
    window._portalStripCanvasBound = true;

    canvas.addEventListener("touchstart", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      if (window.editorBrush !== "portal_strip") return;
      e.stopImmediatePropagation();
      const cell = getCellFromTouch(e.touches[0]);
      window._ptZoneStart = cell;
      window._ptZoneCur = cell;
    }, true);

    canvas.addEventListener("touchmove", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      if (window.editorBrush === "portal_strip" && window._ptZoneStart) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window._ptZoneCur = getCellFromTouch(e.touches[0]);
      }
    }, { capture: true, passive: false });

    canvas.addEventListener("touchend", function() {
      if (window.isEditorMode && window.editorBrush === "portal_strip" && window._ptZoneStart && window._ptZoneCur) {
        const x1 = Math.min(window._ptZoneStart.gx, window._ptZoneCur.gx);
        const y1 = Math.min(window._ptZoneStart.gy, window._ptZoneCur.gy);
        const w = Math.abs(window._ptZoneCur.gx - window._ptZoneStart.gx) + 1;
        const h = Math.abs(window._ptZoneCur.gy - window._ptZoneStart.gy) + 1;

        window.customPortals = window.customPortals || [];
        window.customPortals.push(Object.assign({ gx: x1, gy: y1, w: w, h: h }, window.editorPortalPreset));
        if (typeof addChatLine === "function") {
          addChatLine("", "🛣️ Создана полоса перехода (" + w + "×" + h + " кл.) -> [" + window.editorPortalPreset.targetMapId + "]", "#2ecc71");
        }
        window._ptZoneStart = null;
        window._ptZoneCur = null;
      }
    }, true);
  }

  if (typeof window.drawAllObstacles === "function" && !window.drawAllObstacles._portalStripsHooked) {
    const prevDrawForStrips = window.drawAllObstacles;
    const wrappedDrawStrips = function() {
      prevDrawForStrips();
      if (typeof ctx === "undefined") return;
      const rawStroke = ctx._rawStrokeRect || ctx.strokeRect.bind(ctx);

      if (Array.isArray(window.customPortals)) {
        const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 260);
        window.customPortals.forEach(pt => {
          const pw = Number(pt.w) || 1;
          const ph = Number(pt.h) || 1;
          if (pw <= 1 && ph <= 1) return;
          const rx = OX + pt.gx * TILE_SIZE;
          const ry = OY + pt.gy * TILE_SIZE;
          const rw = pw * TILE_SIZE;
          const rh = ph * TILE_SIZE;

          ctx.save();
          ctx.fillStyle = "rgba(56, 189, 248, " + (0.18 * pulse).toFixed(2) + ")";
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeStyle = "#38bdf8";
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          rawStroke(rx + 1, ry + 1, rw - 2, rh - 2);
          ctx.setLineDash([]);
          if (pt.name) {
            ctx.font = "bold 11px sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgba(0,0,0,0.9)";
            ctx.strokeText("🛣️ " + pt.name, rx + rw / 2, ry + rh / 2 + 4);
            ctx.fillStyle = "#7dd3fc";
            ctx.fillText("🛣️ " + pt.name, rx + rw / 2, ry + rh / 2 + 4);
          }
          ctx.restore();
        });
      }

      if (window.isEditorMode && window._ptZoneStart && window._ptZoneCur) {
        const x1 = Math.min(window._ptZoneStart.gx, window._ptZoneCur.gx);
        const y1 = Math.min(window._ptZoneStart.gy, window._ptZoneCur.gy);
        const w = Math.abs(window._ptZoneCur.gx - window._ptZoneStart.gx) + 1;
        const h = Math.abs(window._ptZoneCur.gy - window._ptZoneStart.gy) + 1;
        ctx.save();
        ctx.fillStyle = "rgba(46, 204, 113, 0.28)";
        ctx.fillRect(OX + x1 * TILE_SIZE, OY + y1 * TILE_SIZE, w * TILE_SIZE, h * TILE_SIZE);
        ctx.strokeStyle = "#2ecc71";
        ctx.lineWidth = 2.5;
        rawStroke(OX + x1 * TILE_SIZE, OY + y1 * TILE_SIZE, w * TILE_SIZE, h * TILE_SIZE);
        ctx.restore();
      }
    };
    wrappedDrawStrips._portalStripsHooked = true;
    window.drawAllObstacles = wrappedDrawStrips;
  }

  // 4. Срабатывание полос перехода при ходьбе героя + авто-расчёт выхода по стороне карты
  setInterval(function() {
    if (window.isEditorMode || isUiOpen) return;
    if (typeof hero === "undefined" || !hero || hero.moving) return;
    if (!Array.isArray(window.customPortals) || window.customPortals.length === 0) return;
    if (Date.now() - (window._lastPortalJumpAt || 0) < 1800) return;

    const pt = window.customPortals.find(p => {
      const pw = Number(p.w) || 1;
      const ph = Number(p.h) || 1;
      if (pw <= 1 && ph <= 1) return false;
      return hero.gx >= p.gx && hero.gx < (p.gx + pw) && hero.gy >= p.gy && hero.gy < (p.gy + ph);
    });
    if (!pt) return;

    window._lastPortalJumpAt = Date.now();
    const destMap = pt.targetMapId || window.currentMapId || "default";
    const side = pt.entrySide || "coords";
    const maxC = typeof MAP_COLS !== "undefined" ? MAP_COLS : 25;
    const maxR = typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25;

    let destGx = typeof pt.targetGx === "number" ? pt.targetGx : 9;
    let destGy = typeof pt.targetGy === "number" ? pt.targetGy : 17;

    if (side === "top") {
      destGx = Math.max(1, Math.min(maxC - 2, hero.gx));
      destGy = 2;
    } else if (side === "bottom") {
      destGx = Math.max(1, Math.min(maxC - 2, hero.gx));
      destGy = Math.max(2, maxR - 3);
    } else if (side === "left") {
      destGx = 2;
      destGy = Math.max(1, Math.min(maxR - 2, hero.gy));
    } else if (side === "right") {
      destGx = Math.max(2, maxC - 3);
      destGy = Math.max(1, Math.min(maxR - 2, hero.gy));
    }

    if (typeof spawnFloatingText === "function") {
      spawnFloatingText(hero.gx, hero.gy, "🛣️ Переход!", "#38bdf8", 1.15);
    }

    if (destMap === window.currentMapId) {
      hero.gx = destGx; hero.gy = destGy;
      hero.x = destGx * TILE_SIZE; hero.y = destGy * TILE_SIZE;
      hero.targetGx = destGx; hero.targetGy = destGy;
      hero.nextGx = destGx; hero.nextGy = destGy;
      hero.path = []; hero.moving = false; hero.targetEnemy = null;
    } else if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "switchMap", mapId: destMap, gx: destGx, gy: destGy }));
    }
  }, 160);

  // 5. Добавляем в окно Порталов выбор стороны выхода, кнопку "📍 Здесь" и кнопку "🛣️ Протянуть полосу"
  setInterval(function() {
    const pm = document.getElementById("portal-builder-modal");
    if (!pm || document.getElementById("ed-pt-strip-controls")) return;

    const gxInp = document.getElementById("ed-pt-gx");
    if (gxInp && gxInp.parentElement && gxInp.parentElement.parentElement) {
      const row = gxInp.parentElement.parentElement;

      const hereBtn = document.createElement("button");
      hereBtn.type = "button";
      hereBtn.innerText = "📍 Здесь";
      hereBtn.title = "Подставить текущие координаты героя";
      hereBtn.style.cssText = "padding:3px 6px;background:#238636;border:none;border-radius:4px;color:#fff;font-size:10px;font-weight:bold;white-space:nowrap;";
      hereBtn.onclick = function() {
        if (typeof hero !== "undefined" && hero) {
          document.getElementById("ed-pt-gx").value = hero.gx;
          document.getElementById("ed-pt-gy").value = hero.gy;
        }
      };
      row.appendChild(hereBtn);

      const extra = document.createElement("div");
      extra.id = "ed-pt-strip-controls";
      extra.style.cssText = "display:flex;gap:4px;margin-top:5px;align-items:center;";
      extra.innerHTML =
        "<select id='ed-pt-entry-side' style='flex:1.3;padding:4px;background:#161b22;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;font-size:10px;'>" +
          "<option value='coords'>Выход: По X, Y</option>" +
          "<option value='bottom'>Выход: ⬇️ Снизу карты</option>" +
          "<option value='top'>Выход: ⬆️ Сверху карты</option>" +
          "<option value='left'>Выход: ⬅️ Слева карты</option>" +
          "<option value='right'>Выход: ➡️ Справа карты</option>" +
        "</select>" +
        "<button type='button' onclick='window.startPortalStripBrush()' style='flex:1.2;padding:4px 6px;background:#8957e5;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:10px;'>🛣️ Протянуть полосу</button>";
      row.parentElement.appendChild(extra);
    }
  }, 400);
})();


// === ГАРАНТИРОВАННЫЙ ПЕРЕХВАТ ЗАЛИВКИ И ПИПЕТКИ ===
(function() {
  if (window.__FILL_TOOL_DIRECT_FIX__) return;
  window.__FILL_TOOL_DIRECT_FIX__ = true;
  setTimeout(function() {
    const prevPaint = window.paintTileAtCell;
    window.paintTileAtCell = function(cgx, cgy) {
      const m = window._tileDrawMode || "brush";
      if (m === "fill" && typeof window.floodFillTileArea === "function") {
        return window.floodFillTileArea(cgx, cgy);
      }
      if (m === "picker" && typeof window.pickTileFromCell === "function") {
        return window.pickTileFromCell(cgx, cgy);
      }
      if (m === "rect") return;
      if (typeof prevPaint === "function") return prevPaint(cgx, cgy);
    };
  }, 500);
})();
