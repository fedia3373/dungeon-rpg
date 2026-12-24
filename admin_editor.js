window.currentMapCols = window.currentMapCols || 23;
window.currentMapRows = window.currentMapRows || 23;
window.currentMapHideBg = Boolean(window.currentMapHideBg);

window.currentMapId = window.currentMapId || "default";
window.currentMapTitle = window.currentMapTitle || "Площадь фонтана";
window.serverMapsList = window.serverMapsList || [{ id: "default", title: "Площадь фонтана (default)" }];
window.customPortals = window.customPortals || [];
window.editorPortalPreset = window.editorPortalPreset || { name: "Портал", targetMapId: "default", targetGx: 9, targetGy: 17 };
window._lastPortalJumpAt = 0;


if (!window._portalRenderHooked) {
  window._portalRenderHooked = true;
  const origPortalDraw = ctx.drawImage.bind(ctx);
  ctx.drawImage = function(img, ...args) {
    origPortalDraw(img, ...args);
    if (img === window._cachedMapCanvas && Array.isArray(window.customPortals) && window.customPortals.length > 0) {
      const pulse = 0.75 + 0.25 * Math.sin(Date.now() / 240);
      for (let i = 0; i < window.customPortals.length; i++) {
        const pt = window.customPortals[i]; if(pt.edge&&!window.isEditorMode)continue;
        const cx = OX + pt.gx * TILE_SIZE + TILE_SIZE / 2;
        const cy = OY + pt.gy * TILE_SIZE + TILE_SIZE / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, TILE_SIZE * 0.42 * pulse, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(56, 189, 248, 0.28)";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#38bdf8";
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, TILE_SIZE * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 229, 143, 0.7)";
        ctx.fill();

        if (pt.name && !pt.edge) {
          ctx.font = "bold 10px sans-serif";
          ctx.textAlign = "center";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(0,0,0,0.9)";
          ctx.strokeText("🌀 " + pt.name, cx, cy - TILE_SIZE * 0.48);
          ctx.fillStyle = "#7dd3fc";
          ctx.fillText("🌀 " + pt.name, cx, cy - TILE_SIZE * 0.48);
        }
        ctx.restore();
      }
    }
  };

  setInterval(function() {
    if (window.isEditorMode || isUiOpen) return;
    if (typeof hero === "undefined" || !hero || hero.moving) return;
    if (!Array.isArray(window.customPortals) || window.customPortals.length === 0) return;
    if (Date.now() - window._lastPortalJumpAt < 1800) return;

    const pt = window.customPortals.find(p => !(p.w>1||p.h>1) && p.gx === hero.gx && p.gy === hero.gy);
    if (!pt) return;
    window._lastPortalJumpAt = Date.now();

    const destMap = pt.targetMapId || window.currentMapId || "default";
    const destGx = typeof pt.targetGx === "number" ? pt.targetGx : 9;
    const destGy = typeof pt.targetGy === "number" ? pt.targetGy : 17;

    if (typeof spawnFloatingText === "function") {
      spawnFloatingText(hero.gx, hero.gy, "🌀 Телепорт!", "#38bdf8", 1.2);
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
  }, 180);
}



window.customTilesMap = window.customTilesMap || {};
window.customDecorMap = window.customDecorMap || {};
window.customOverMap = window.customOverMap || {};
window.autoTreeSplit = Boolean(window.autoTreeSplit);
window.customTileImages = window.customTileImages || {};
window.serverTileFiles = window.serverTileFiles || [];
window.tilesetConfigs = window.tilesetConfigs || JSON.parse(localStorage.getItem("rpg_tileset_configs") || "{}");

window.selectedTileSource = window.selectedTileSource || "builtin";
window.selectedTileId = window.selectedTileId || "builtin:stone";
window.selectedTileLayer = window.selectedTileLayer || "floor";
window.selectedTileSolid = Boolean(window.selectedTileSolid);
window.tileStampSize = window.tileStampSize || { w: 1, h: 1 };
window.slicerZoom = window.slicerZoom || 1;

window.BUILTIN_TILES = [
  { id: "builtin:stone", name: "Камень", bg: "#4a515d", border: "#353b45", pat: "grid" },
  { id: "builtin:brick", name: "Кирпич", bg: "#3a2e2e", border: "#241b1b", pat: "brick" },
  { id: "builtin:grass", name: "Трава", bg: "#2e5a36", border: "#1f4025", pat: "dots" },
  { id: "builtin:water", name: "Вода", bg: "#1d5b8c", border: "#144266", pat: "waves" },
  { id: "builtin:lava", name: "Лава", bg: "#b83714", border: "#7d2209", pat: "waves" },
  { id: "builtin:wood", name: "Доски", bg: "#6e472b", border: "#4d301b", pat: "planks" },
  { id: "builtin:carpet", name: "Ковёр", bg: "#7a1c24", border: "#d4af37", pat: "carpet" },
  { id: "builtin:cobble", name: "Брусчатка", bg: "#5c626b", border: "#3c4047", pat: "cobble" }
];

window.getTilesetCfg = function(fname) {
  if (!window.tilesetConfigs[fname]) {
    window.tilesetConfigs[fname] = { size: 32, gap: 0, offX: 0, offY: 0 };
  }
  return window.tilesetConfigs[fname];
};

window.saveTilesetConfigs = function() {
  try { localStorage.setItem("rpg_tileset_configs", JSON.stringify(window.tilesetConfigs)); } catch (e) {}
};

window.getRawAtlasImage = function(fname) {
  const key = "raw:" + fname;
  if (window.customTileImages[key]) return window.customTileImages[key];
  const img = new Image();
  img.crossOrigin = "anonymous";
  const baseHttp = (typeof SERVER_URL !== "undefined" ? SERVER_URL : "http://127.0.0.1:8000").replace(/^ws/, "http");
  img.src = baseHttp + "/tiles/" + encodeURIComponent(fname);
  window.customTileImages[key] = img;
  return img;
};

window.drawSingleTileCell = function(targetCtx, tileId, dx, dy, dw, dh) {
  if (!tileId) return;
  if (tileId.startsWith("atlas:")) {
    const parts = tileId.slice(6).split("|");
    const fname = parts[0];
    const [sx, sy, sw, sh] = (parts[1] || "0,0,32,32").split(",").map(Number);
    const img = window.getRawAtlasImage(fname);
    if (img && img.complete && img.naturalWidth > 0) {
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.drawImage(img, sx + 0.5, sy + 0.5, Math.max(1, sw - 1), Math.max(1, sh - 1), dx, dy, dw, dh);
      targetCtx.imageSmoothingEnabled = true;
    }
    return;
  }
  if (tileId.startsWith("builtin:")) {
    const key = tileId;
    let c = window.customTileImages[key];
    if (!c) {
      const def = window.BUILTIN_TILES.find(t => t.id === tileId) || window.BUILTIN_TILES[0];
      c = document.createElement("canvas");
      c.width = TILE_SIZE; c.height = TILE_SIZE;
      const g = c.getContext("2d");
      g.fillStyle = def.bg; g.fillRect(0, 0, TILE_SIZE, TILE_SIZE);
      g.strokeStyle = def.border; g.lineWidth = 2; g.strokeRect(1, 1, TILE_SIZE - 2, TILE_SIZE - 2);
      if (def.pat === "brick") {
        g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, 21, TILE_SIZE, 2); g.fillRect(21, 0, 2, 22);
      } else if (def.pat === "dots") {
        g.fillStyle = "rgba(140,255,150,0.25)"; g.fillRect(8, 10, 3, 6); g.fillRect(26, 22, 3, 6);
      } else if (def.pat === "waves") {
        g.strokeStyle = "rgba(255,255,255,0.28)"; g.beginPath(); g.moveTo(6, 16); g.quadraticCurveTo(22, 10, 38, 16); g.stroke();
      } else if (def.pat === "planks") {
        g.fillStyle = "rgba(0,0,0,0.28)"; g.fillRect(0, 14, TILE_SIZE, 2); g.fillRect(0, 29, TILE_SIZE, 2);
      } else if (def.pat === "cobble") {
        g.strokeStyle = "rgba(0,0,0,0.3)"; g.strokeRect(4, 4, 16, 16); g.strokeRect(23, 6, 16, 14);
      }
      window.customTileImages[key] = c;
    }
    targetCtx.drawImage(c, dx, dy, dw, dh);
    return;
  }
  if (tileId.startsWith("file:")) {
    const img = window.getRawAtlasImage(tileId.slice(5));
    if (img && img.complete && img.naturalWidth > 0) {
      targetCtx.imageSmoothingEnabled = true;
      targetCtx.drawImage(img, dx, dy, dw, dh);
      targetCtx.imageSmoothingEnabled = true;
    }
  }
};

window._mapCacheDirty = true;
window._cachedMapCanvas = null;
window._cachedOverCanvas = null;


window._cleanDecorCache = window._cleanDecorCache || {};
window.drawDecorTileTransparent = function(mctx, tileId, dx, dy, dw, dh) {
  if (!tileId || !tileId.startsWith("atlas:")) {
    window.drawSingleTileCell(mctx, tileId, dx, dy, dw, dh);
    return;
  }
  if (window._cleanDecorCache[tileId]) {
    mctx.drawImage(window._cleanDecorCache[tileId], dx, dy, dw, dh);
    return;
  }
  const parts = tileId.slice(6).split("|");
  const fname = parts[0];
  const [sx, sy, sw, sh] = (parts[1] || "0,0,32,32").split(",").map(Number);
  const img = window.getRawAtlasImage(fname);
  if (!img || !img.complete || img.naturalWidth === 0) return;

  const tmp = document.createElement("canvas");
  tmp.width = sw; tmp.height = sh;
  const tctx = tmp.getContext("2d");
  tctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  try {
    const idata = tctx.getImageData(0, 0, sw, sh);
    const d = idata.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < 24 && d[i + 1] < 24 && d[i + 2] < 24) {
        d[i + 3] = 0;
      }
    }
    tctx.putImageData(idata, 0, 0);
  } catch (e) {
    window.drawSingleTileCell(mctx, tileId, dx, dy, dw, dh);
    return;
  }
  window._cleanDecorCache[tileId] = tmp;
  mctx.drawImage(tmp, dx, dy, dw, dh);
};

window.rebuildMapCacheCanvas = function() {
  const cols = (typeof MAP_COLS !== "undefined" ? MAP_COLS : 25);
  const rows = (typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25);
  const w = cols * TILE_SIZE;
  const h = rows * TILE_SIZE;
  if (!window._cachedMapCanvas) {
    window._cachedMapCanvas = document.createElement("canvas");
  }
  window._cachedMapCanvas.width = w;
  window._cachedMapCanvas.height = h;
  const mctx = window._cachedMapCanvas.getContext("2d"); mctx.imageSmoothingEnabled = true;
  mctx.clearRect(0, 0, w, h);

  if (window.customTilesMap) {
    const fKeys = Object.keys(window.customTilesMap);
    for (let i = 0; i < fKeys.length; i++) {
      const cell = window.customTilesMap[fKeys[i]];
      if (!cell || !cell.id) continue;
      const [gx, gy] = fKeys[i].split(",").map(Number);
      window.drawSingleTileCell(mctx, cell.id, gx * TILE_SIZE, gy * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
  }
  if (window.customDecorMap) {
    const dKeys = Object.keys(window.customDecorMap);
    for (let i = 0; i < dKeys.length; i++) {
      const cell = window.customDecorMap[dKeys[i]];
      if (!cell || !cell.id) continue;
      const [gx, gy] = dKeys[i].split(",").map(Number);
      window.drawDecorTileTransparent(mctx, cell.id, gx * TILE_SIZE, gy * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
  }
  if (!window._cachedOverCanvas) window._cachedOverCanvas = document.createElement("canvas");
  window._cachedOverCanvas.width = w;
  window._cachedOverCanvas.height = h;
  const octx = window._cachedOverCanvas.getContext("2d");
  octx.imageSmoothingEnabled = true;
  octx.clearRect(0, 0, w, h);
  if (window.customOverMap) {
    const oKeys = Object.keys(window.customOverMap);
    for (let i = 0; i < oKeys.length; i++) {
      const cell = window.customOverMap[oKeys[i]];
      if (!cell || !cell.id) continue;
      const [gx, gy] = oKeys[i].split(",").map(Number);
      window.drawDecorTileTransparent(octx, cell.id, gx * TILE_SIZE, gy * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }
  }
  window._mapCacheDirty = false;
};

window._overXrayAlpha = 1.0;
if (!window._overLayerRenderHookedV2) {
  window._overLayerRenderHookedV2 = true;
  
  window.drawCanopy = function() {
    if (window._drawingWorldScene && window._cachedOverCanvas) {
      window._drawingWorldScene = false;
      let underCanopy = false;
      if (typeof hero !== "undefined" && hero && window.customOverMap) {
        const hgX = Math.round(hero.x / TILE_SIZE);
        const hgY = Math.round(hero.y / TILE_SIZE);
        if (window.customOverMap[hgX + "," + hgY] || window.customOverMap[hgX + "," + (hgY - 1)]) {
          underCanopy = true;
        }
      }
      const targetAlpha = underCanopy ? 0.42 : 1.0;
      window._overXrayAlpha += (targetAlpha - window._overXrayAlpha) * 0.18;

      if (window._overXrayAlpha > 0.98 || typeof hero === "undefined" || !hero) {
        ctx.drawImage(window._cachedOverCanvas, OX, OY);
      } else {
        const hx = OX + hero.x + TILE_SIZE / 2;
        const hy = OY + hero.y + TILE_SIZE / 2;
        const rad = TILE_SIZE * 2.1;

        ctx.save();
        ctx.beginPath();
        ctx.rect(OX, OY, window._cachedOverCanvas.width, window._cachedOverCanvas.height);
        ctx.arc(hx, hy, rad, 0, Math.PI * 2, true);
        ctx.clip();
        ctx.drawImage(window._cachedOverCanvas, OX, OY);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(hx, hy, rad, 0, Math.PI * 2);
        ctx.clip();
        ctx.globalAlpha = window._overXrayAlpha;
        ctx.drawImage(window._cachedOverCanvas, OX, OY);
        ctx.restore();
      }
    }
  };
}

setInterval(function() {
  if (!window.customTileImages) return;
  const imgs = Object.values(window.customTileImages);
  for (let i = 0; i < imgs.length; i++) {
    const im = imgs[i];
    if (im && im.complete && im.naturalWidth > 0 && !im._cacheCounted) {
      im._cacheCounted = true;
      window._mapCacheDirty = true;
    }
  }
}, 400);

if (!window._tilesBgRenderHooked4) {
  window._tilesBgRenderHooked4 = true;
  const origDrawImgTiles = ctx.drawImage.bind(ctx);
  ctx.drawImage = function(img, ...args) {
    if(img!==bgImg)origDrawImgTiles(img, ...args);
    if (img === bgImg) {
      if (window._mapCacheDirty || !window._cachedMapCanvas) {
        window.rebuildMapCacheCanvas();
      }
      if (window._cachedMapCanvas) {
        origDrawImgTiles(window._cachedMapCanvas, OX, OY);
        window._drawingWorldScene = true;
      }
    }
  };
}

window.isEditorMode = Boolean(window.isEditorMode);
window.editorBrush = window.editorBrush || "move";
window.customWalls = window.customWalls || new Set();
window.HERO_SPAWN = window.HERO_SPAWN || { gx: 9, gy: 17 };

window.editorMobPreset = window.editorMobPreset || {
  isNpc: false, isBoss: false, scale: 1,
  mobName: "Страж", mobTag: "guard", hp: 70, dmg: 4, xp: 40, respawnSec: 12,
  name: "Старейшина", title: "Охота на Стража", desc: "Победи врага в зале, герой!",
  questType: "kill", targetTag: "", goalCount: 3, rewardXp: 120,
  rewardIcon: "🗡️", rewardName: "Клинок Стража", rewardType: "atk", rewardVal: 15
};
window.editorLootPreset = window.editorLootPreset || { icon: "🧪", name: "Зелье HP", type: "heal", val: 35 };
window.serverDropTable = window.serverDropTable || [
  { icon: "💰", name: "Золото", type: "gold", val: 25, chance: 50 },
  { icon: "🧪", name: "Зелье HP", type: "heal", val: 30, chance: 30 }
];

window.applyMapData = function(md) {
  if (!md) return;
  window._lastMapData = md; window.currentMapTitle=md.title||md.id;
  if (md.spawn && typeof md.spawn.gx === "number") {
    window.HERO_SPAWN = { gx: Math.min((md.cols || 25) - 2, Math.max(1, md.spawn.gx)), gy: Math.min((md.rows || 25) - 2, Math.max(1, md.spawn.gy)) };
    if (!window._initialSpawnApplied && typeof hero !== "undefined" && hero) {
      window._initialSpawnApplied = true;
      hero.gx = md.spawn.gx; hero.gy = md.spawn.gy;
      hero.x = hero.gx * TILE_SIZE; hero.y = hero.gy * TILE_SIZE;
      hero.targetGx = hero.gx; hero.targetGy = hero.gy;
      hero.nextGx = hero.gx; hero.nextGy = hero.gy;
      hero.path = []; hero.moving = false;
    }
  }
  if (Array.isArray(md.walls)) window.customWalls = new Set(md.walls);
  if (md.tiles && typeof md.tiles === "object") window.customTilesMap = md.tiles; window._mapCacheDirty = true;
  if (md.decor && typeof md.decor === "object") window.customDecorMap = md.decor;
  if (md.over && typeof md.over === "object") window.customOverMap = md.over;
  window.customPortals = Array.isArray(md.portals) ? md.portals : [];
  window.currentMapHideBg = md.hideBg!==false;
  if (typeof md.cols === "number" && md.cols >= 10) { window.currentMapCols = md.cols; if (typeof MAP_COLS !== "undefined") MAP_COLS = md.cols; }
  if (typeof md.rows === "number" && md.rows >= 10) { window.currentMapRows = md.rows; if (typeof MAP_ROWS !== "undefined") MAP_ROWS = md.rows; }
  const cIn = document.getElementById("ed-map-cols"); if (cIn) cIn.value = MAP_COLS;
  const rIn = document.getElementById("ed-map-rows"); if (rIn) rIn.value = MAP_ROWS;
  const hIn = document.getElementById("ed-map-hidebg"); if (hIn) hIn.checked = window.currentMapHideBg;
  if (Array.isArray(md.dropTable)) window.serverDropTable = md.dropTable;
  if (Array.isArray(md.mobs) && Array.isArray(enemies)) {
    enemies.length = 0;
    md.mobs.forEach((m, idx) => {
      const en = createEnemy(m.id || (idx + 1), m.gx, m.gy, m.hp || 60);
      en.spawnGx = m.gx; en.spawnGy = m.gy;
      en.speed=m.speed??3.6;en.critChance=m.critChance??5;en.atkRange=m.atkRange??1;en.dmg = m.dmg || 4; en.xp = m.xp ?? 40; en.aggroRadius = Number(m.aggroRadius ?? 6); en.patrolRadius = Number(m.patrolRadius) || 0;
      en.scale = m.scale || 1;
      en.mobTag = m.mobTag || "";
      en.mobName = m.mobName || "";
      en.isBoss = Boolean(m.isBoss);
      en.respawnSec = Number(m.respawnSec) || 12;
      en.isNpc = Boolean(m.isNpc);
      en.npcData = m.npcData || null;
      enemies.push(en);
    });
  }
  if (Array.isArray(md.items) && Array.isArray(worldItems)) {
    worldItems.length = 0;
    md.items.forEach(it => worldItems.push(Object.assign({ collected: false }, it)));
  }
};

if (!window._dropWatcherInstalled) {
  window._dropWatcherInstalled = true;
  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._dropHooked) {
      socket._dropHooked = true;
      const prevMsg = socket.onmessage;
      socket.onmessage = function(event) {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "dropSpawned" && msg.item && Array.isArray(worldItems)) {
            worldItems.push(Object.assign({ collected: false }, msg.item));
            if (typeof addChatLine === "function") {
              addChatLine("", "✨ Выпал трофей: " + msg.item.icon + " " + msg.item.name + "!", "#f1c40f");
            }
          }
        } catch (e) {}
        if (prevMsg) prevMsg.call(this, event);
      };
    }
  }, 500);
}

if (!window._editorIsBlockedHooked) {
  window._editorIsBlockedHooked = true;
  const _origIsBlocked = isBlocked;
  window.isBlocked = function(gx, gy) {
    if (gx < 0 || gx >= MAP_COLS || gy < 0 || gy >= MAP_ROWS) return true;
    if (window.customWalls && window.customWalls.has(gx + "," + gy)) return true;
    if (window.currentMapHideBg || (window.currentMapId && window.currentMapId !== "default")) {
      return false;
    }
    return _origIsBlocked(gx, gy);
  };
}

if (!ctx._editorStrokeHooked) {
  ctx._editorStrokeHooked = true;
  const _origStrokeRect = ctx.strokeRect.bind(ctx);
  ctx._rawStrokeRect = _origStrokeRect;
  ctx.strokeRect = function(x, y, w, h) {
    if (!window.isEditorMode && ctx.strokeStyle === "rgba(255, 255, 255, 0.12)") return;
    return _origStrokeRect(x, y, w, h);
  };
}

if (!window._editorObstaclesHooked) {
  window._editorObstaclesHooked = true;
  const _origDrawObstacles = typeof drawAllObstacles === "function" ? drawAllObstacles : function() {};
  window.drawAllObstacles = function() {
    if (!window.currentMapHideBg && (!window.currentMapId || window.currentMapId === "default")) _origDrawObstacles();
    if (window.isEditorMode) {
      ctx.save();
      window.customWalls.forEach(key => {
        const [gx, gy] = key.split(",").map(Number);
        ctx.fillStyle = "rgba(231, 76, 60, 0.45)";
        ctx.fillRect(OX + gx * TILE_SIZE + 2, OY + gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.strokeStyle = "#ff4d4f";
        ctx.lineWidth = 2;
        (ctx._rawStrokeRect || ctx.strokeRect)(OX + gx * TILE_SIZE + 2, OY + gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      });
      ctx.restore();
    }
  };
}
document.getElementById("editor-toolbar")?.remove();
const edBar = document.createElement("div");
edBar.id = "editor-toolbar";
edBar.style.cssText = "display:" + (window.isEditorMode ? "flex" : "none") + ";position:fixed;top:46px;left:50%;transform:translateX(-50%);background:rgba(15,20,28,0.96);border:1.5px solid #d4af37;border-radius:12px;padding:8px;z-index:55;flex-direction:column;gap:6px;width:94vw;max-width:380px;max-height:72vh;overflow-y:auto;overscroll-behavior:contain;box-shadow:0 6px 22px rgba(0,0,0,0.8);";
edBar.innerHTML =
  '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.3);padding-bottom:4px;">' +
    '<span style="font-size:12px;font-weight:bold;color:#ffe58f;">🛠️ Панель разработчика</span>' +
    '<div style="display:flex;gap:5px;">' +
      '<button type="button" onclick="if(window.devLevelUp)window.devLevelUp()" style="padding:3px 7px;border-radius:6px;border:1px solid #2ecc71;background:#143321;color:#7ee787;font-size:11px;font-weight:bold;">⬆️ +1 Ур.</button><button type="button" onclick="toggleDevTilesGrid()" id="dev-grid-toggle" style="padding:3px 7px;border-radius:6px;border:1px solid #d4af37;background:#232933;color:#ffe58f;font-size:11px;">Свернуть</button>' +
      '<button type="button" onclick="saveEditorMapToServer()" style="padding:3px 8px;border-radius:6px;border:none;background:#2ecc71;color:#fff;font-size:11px;font-weight:bold;">💾 Сохранить</button>' +
      '<button type="button" onclick="toggleEditorMode(false)" style="padding:3px 7px;border-radius:6px;border:none;background:#e74c3c;color:#fff;font-size:11px;font-weight:bold;">✖</button>' +
    '</div>' +
  '</div>' +
  '<div id="dev-tiles-grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;">' +
    '<button type="button" id="br-move" onclick="setEditorBrush(\'move\')" style="padding:7px 4px;border-radius:8px;border:1px solid #d4af37;background:#d4af37;color:#111;font-size:11px;font-weight:bold;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">⚡</span><span>Переход</span></button>' +
    '<button type="button" id="br-tile" onclick="openTilePalette()" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">🗺️</span><span>Тайлы</span></button>' +
    '<button type="button" id="br-mob" onclick="openCharSetup(\'enemy\')" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">👹</span><span>Моб/Босс</span></button>' +
    '<button type="button" id="br-npc" onclick="openCharSetup(\'npc\')" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">🧙</span><span>Квест NPC</span></button>' +
    '<button type="button" id="br-loot" onclick="openForgeModal()" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">🧪</span><span>Лут/Дроп</span></button>' +
    '<button type="button" id="br-spawn" onclick="setEditorBrush(\'spawn\')" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">⛩️</span><span>Алтарь</span></button>' +
    '<button type="button" id="br-erase" onclick="setEditorBrush(\'erase\')" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">🧹</span><span>Ластик</span></button>' +
    '<button type="button" id="br-portal" onclick="openPortalBuilder()" style="padding:7px 4px;border-radius:8px;border:1px solid #38bdf8;background:#0f2537;color:#7dd3fc;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">🌀</span><span>Порталы</span></button><button type="button" id="br-items-db" onclick="openItemsDbModal()" style="padding:7px 4px;border-radius:8px;border:1px solid #d4af37;background:#2b2100;color:#ffe58f;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">⚔️</span><span>Вещи</span></button><button type="button" id="br-skills-ed" onclick="openSkillsEditor()" style="padding:7px 4px;border-radius:8px;border:1px solid #ffae00;background:#2b2110;color:#ffe58f;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">⚡</span><span>Навыки</span></button><button type="button" id="br-merchant" onclick="openCharSetup(\'merchant\')" style="padding:7px 4px;border-radius:8px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;"><span style="font-size:15px;">💰</span><span>Торговец</span></button>' +
  '</div>';
document.body.appendChild(edBar);

const charModal = document.createElement("div");
charModal.id = "char-spawn-modal";
charModal.style.cssText = "display:none;width:100%;border-top:1px solid #d4af37;padding-top:6px;color:#f0f6fc;font-size:11px;";
charModal.innerHTML = `
    <input type="hidden" id="ed-char-role" value="enemy">
    <div id="ed-enemy-fields">
      <div style="display:flex;gap:4px;margin-bottom:4px;">
        <input id="ed-mob-name" type="text" placeholder="Имя (напр. Страж)" value="Страж" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
        <input id="ed-mob-tag" type="text" placeholder="Пачка/Тег (напр. pack1)" value="guard" style="flex:1;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
      </div>
      <div style="display:flex;gap:4px;margin-bottom:4px;">
        <label style="flex:1;">HP:<input id="ed-mob-hp" type="number" value="70" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
        <label style="flex:1;">Урон:<input id="ed-mob-dmg" type="number" value="4" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
        <label style="flex:1;">XP:<input id="ed-mob-xp" type="number" value="40" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
        <label style="flex:1;">Респ(с):<input id="ed-mob-resp" type="number" value="12" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
      </div>
      
      <div style="display:flex;gap:4px;margin-bottom:4px;">
        <label style="flex:1;">Агр(кл):<input id="ed-mob-aggro" type="number" value="6" min="0" max="20" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #ff4d4f;color:#ffccc7;border-radius:4px;"></label>
        <label style="flex:1;">Патруль:<input id="ed-mob-patrol" type="number" value="0" min="0" max="15" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #ffd700;color:#ffe58f;border-radius:4px;"></label>
        <label style="flex:1;">Дальн.:<select id="ed-mob-range" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="1">1 (Ближ)</option><option value="3">3 (Лук/Маг)</option><option value="5">5 (Дальн)</option></select></label>
        <label style="flex:1;">Крит%:<input id="ed-mob-crit" type="number" value="5" min="0" max="80" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
        <label style="flex:1;">Скор.:<input id="ed-mob-speed" type="number" value="3.6" step="0.05" min="0.1" max="6" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
      </div>
      <input type="hidden" id="ed-editing-mob-id" value="">
<div style="display:flex;gap:6px;align-items:center;margin-bottom:5px;">
        <select id="ed-char-scale" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="1">Размер: 1.0x</option><option value="1.2">Крупный: 1.2x</option><option value="1.4">Гигант: 1.4x</option></select>
        <label style="display:flex;align-items:center;gap:4px;color:#ff7b72;font-weight:bold;"><input id="ed-mob-boss" type="checkbox"> 👑 Открытый Босс</label>
      </div>
    </div>
    <div id="ed-merchant-fields" style="display:none;">
      <div style="display:flex;gap:4px;margin-bottom:4px;"><input id="ed-merch-name" type="text" placeholder="Уникальное имя торговца..." value="Купец Марк" style="flex:1;padding:5px;background:#0d1117;border:1.5px solid #d4af37;color:#ffe58f;border-radius:4px;font-weight:bold;"><button type="button" onclick="const el=document.getElementById('ed-merch-name');el.value='';el.focus();" style="padding:4px 8px;background:#30363d;border:none;border-radius:4px;color:#fff;">✖</button></div>
      <div style="display:flex;gap:3px;margin-bottom:4px;">
        <select id="ed-mitem-icon" style="padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="🧪">🧪</option><option value="🗡️">🗡️</option><option value="🛡️">🛡️</option><option value="📜">📜</option><option value="💍">💍</option></select>
        <input id="ed-mitem-name" type="text" placeholder="Товар" value="Эликсир жизни" style="flex:1;min-width:0;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
        <select id="ed-mitem-type" style="padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="heal">+HP</option><option value="atk">+АТК</option><option value="lvl">+Ур</option></select>
        <input id="ed-mitem-val" type="number" value="50" style="width:38px;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
        <input id="ed-mitem-price" type="number" value="30" style="width:42px;padding:3px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
        <button type="button" onclick="addMerchantShopItem()" style="padding:3px 7px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">+</button>
      </div>
      <div id="ed-merch-items-list" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;max-height:118px;overflow-y:auto;background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:5px;"></div>
    </div>
    <div id="ed-npc-fields" style="display:none;">
      <div style="display:flex;gap:4px;margin-bottom:4px;">
        <input id="ed-npc-qid" type="text" placeholder="ID квеста (q1)" value="" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#79c0ff;border-radius:4px;">
        <input id="ed-npc-req-qid" type="text" placeholder="После ID (цепь)" value="" style="flex:1;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
        <label style="display:flex;align-items:center;gap:3px;color:#7ee787;white-space:nowrap;"><input id="ed-npc-repeat" type="checkbox"> 🔄 Повтор</label>
      </div>
      <div style="display:flex;gap:4px;margin-bottom:4px;">
        <input id="ed-npc-name" type="text" placeholder="Имя NPC" value="Старейшина" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
        <input id="ed-npc-title" type="text" placeholder="Название квеста" value="Охота в зале" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
      </div>
      <input id="ed-npc-desc" type="text" placeholder="Речь NPC..." value="Помоги нам в подземелье, герой!" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;margin-bottom:4px;">
      <div style="display:flex;gap:4px;margin-bottom:4px;">
        <select id="ed-npc-qtype" onchange="window.onNpcQuestTypeChange && window.onNpcQuestTypeChange(this.value)" style="flex:1.4;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
          <option value="kill">⚔️ Убить мобов</option>
          <option value="deliver">📦 Принести вещь</option>
          <option value="visit">🧭 Разведка точки</option>
          <option value="talk">💬 Поговорить с NPC</option>
          <option value="collect">🎒 Собрать любой лут</option>
        </select>
        <input id="ed-npc-target-tag" type="text" placeholder="Тег моба / Имя вещи / Имя NPC" value="" style="flex:1.6;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
        <input id="ed-npc-goal" type="number" min="1" value="3" style="width:42px;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
      </div>
      <div id="ed-npc-visit-row" style="display:none;gap:4px;margin-bottom:4px;align-items:center;">
        <input id="ed-npc-tmap" type="text" placeholder="ID карты (напр. forest)" value="" style="flex:1.5;padding:3px;background:#0d1117;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;">
        <span>X:</span><input id="ed-npc-tgx" type="number" value="10" style="width:40px;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
        <span>Y:</span><input id="ed-npc-tgy" type="number" value="10" style="width:40px;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
      </div>
      <div style="display:flex;gap:4px;margin-bottom:5px;align-items:center;">
        <label style="display:flex;align-items:center;gap:2px;">XP:<input id="ed-npc-xp" type="number" value="120" style="width:46px;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
        <label style="display:flex;align-items:center;gap:2px;">💰:<input id="ed-npc-gold" type="number" value="50" style="width:46px;padding:3px;background:#0d1117;border:1px solid #d4af37;color:#ffd700;border-radius:4px;"></label>
        <select id="ed-npc-db-rew" style="flex:1;padding:3px;background:#0d1117;border:1px solid #484f58;color:#ffe58f;border-radius:4px;">
          <option value="">-- Награда из Базы вещей --</option>
        </select>
      </div>
    </div>
    <div style="display:flex;gap:5px;">
      <button type="button" onclick="applyCharPresetAndReady()" style="flex:2;padding:6px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;">✅ Готово (тапайте по карте)</button>
      <button type="button" onclick="document.getElementById('char-spawn-modal').style.display='none'" style="flex:1;padding:6px;background:#30363d;border:none;border-radius:6px;color:#fff;">Скрыть</button>
    </div>`;
edBar.appendChild(charModal);
document.getElementById("forge-modal")?.remove();
const forgeModal = document.createElement("div");
forgeModal.id = "forge-modal";
forgeModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:98;align-items:center;justify-content:center;";
forgeModal.innerHTML =
  '<div style="background:#161b22;border:1.5px solid #d4af37;border-radius:12px;padding:14px;width:90%;max-width:360px;max-height:88vh;overflow-y:auto;color:#f0f6fc;font-size:12px;">' +
    '<div style="font-size:15px;font-weight:bold;color:#ffe58f;text-align:center;margin-bottom:10px;">🎒 Конструктор предметов и дропа</div>' +
    '<div style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;margin-bottom:10px;">' +
      '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
        '<select id="ed-item-icon" style="padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="🗡️">🗡️</option><option value="🛡️">🛡️</option><option value="🧪">🧪</option><option value="💍">💍</option><option value="💰">💰</option></select>' +
        '<input id="ed-item-name" type="text" placeholder="Название" value="Зелье HP" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
        '<select id="ed-item-type" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="heal">Лечение (+HP)</option><option value="atk">Атака (+Урон)</option><option value="lvl">Уровень (+Ур.)</option><option value="gold">Золото (+Монеты)</option></select>' +
        '<input id="ed-item-val" type="number" value="35" style="width:55px;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
        '<input id="ed-item-chance" type="number" value="35" style="width:50px;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;">' +
        '<button type="button" onclick="selectItemForBrush()" style="flex:1;padding:6px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;">🎯 В кисть «Лут»</button>' +
        '<button type="button" onclick="addItemToDropTable()" style="flex:1;padding:6px;background:#8957e5;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;">➕ В дроп</button>' +
      '</div>' +
      '<div id="drop-table-list" style="margin-top:8px;font-size:11px;color:#c9d1d9;line-height:1.4;"></div>' +
    '</div>' +
    '<button type="button" onclick="closeForgeModal()" style="width:100%;padding:7px;background:#30363d;border:none;border-radius:6px;color:#fff;font-weight:bold;">Закрыть</button>' +
  '</div>';


document.getElementById("tile-palette-modal")?.remove();
const tileModal = document.createElement("div");
tileModal.id = "tile-palette-modal";
tileModal.style.cssText = "display:none;width:100%;border-top:1px solid #d4af37;padding-top:6px;color:#f0f6fc;font-size:11px;";
tileModal.innerHTML = `
  <div style="display:flex;gap:4px;margin-bottom:5px;align-items:center;">
    <select id="ed-tileset-select" onchange="onTilesetSourceChange(this.value)" style="flex:1;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;font-weight:bold;">
      <option value="builtin">🎨 Базовые плитки (8)</option>
    </select>
    <label style="padding:4px 8px;background:#1f6feb;border-radius:5px;color:#fff;font-weight:bold;cursor:pointer;white-space:nowrap;">
      📤 Загрузить лист
      <input type="file" id="ed-tile-upload" accept="image/*" multiple style="display:none;" onchange="handleTileFileUpload(this)">
    </label>
    <button type="button" onclick="clearAllCustomTiles()" style="padding:4px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;">🗑️</button>
  </div>

  <div id="slicer-controls-bar" style="display:none;background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:5px;flex-direction:column;gap:4px;">
    <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
      <span>Сетка:</span>
      <button type="button" onclick="setSlicerPresetSize(16)" style="padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">16</button>
      <button type="button" onclick="setSlicerPresetSize(32)" style="padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">32</button>
      <button type="button" onclick="setSlicerPresetSize(48)" style="padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">48</button>
      <input id="sl-size" type="number" value="32" min="4" max="512" onchange="updateSlicerCfg()" style="width:42px;padding:2px;background:#161b22;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
      <span>Отступ:</span>
      <input id="sl-gap" type="number" value="0" min="0" max="32" onchange="updateSlicerCfg()" style="width:34px;padding:2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
      <span>X/Y:</span>
      <input id="sl-offx" type="number" value="0" min="0" max="256" onchange="updateSlicerCfg()" style="width:34px;padding:2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
      <input id="sl-offy" type="number" value="0" min="0" max="256" onchange="updateSlicerCfg()" style="width:34px;padding:2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
    </div>
    <div style="display:flex;gap:6px;align-items:center;justify-content:space-between;">
      <div style="display:flex;gap:3px;align-items:center;">
        <span>Объект (Ш×В):</span>
        <input id="sl-stamp-w" type="number" value="1" min="1" max="8" onchange="updateSlicerStamp()" style="width:34px;padding:2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
        <span>×</span>
        <input id="sl-stamp-h" type="number" value="1" min="1" max="8" onchange="updateSlicerStamp()" style="width:34px;padding:2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
      </div>
      <div style="display:flex;gap:3px;align-items:center;">
        <span>Лупа:</span>
        <button type="button" onclick="changeSlicerZoom(-0.25)" style="padding:1px 7px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">-</button>
        <span id="sl-zoom-lbl">100%</span>
        <button type="button" onclick="changeSlicerZoom(0.25)" style="padding:1px 7px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">+</button>
      </div>
    </div>
  </div>

  <div id="ed-tiles-palette-grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:5px;max-height:165px;overflow:auto;background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:5px;"></div>

  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;gap:6px;">
    <div style="display:flex;gap:4px;">
      <button type="button" id="layer-floor-btn" onclick="setTileLayer('floor')" style="padding:4px 8px;border-radius:5px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;">🟫 Пол</button>
      <button type="button" id="layer-decor-btn" onclick="setTileLayer('decor')" style="padding:4px 8px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;">🌿 Декор</button>
      <button type="button" id="layer-over-btn" onclick="setTileLayer('over')" style="padding:4px 8px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;">🌳 Над героем</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:2px;"><label style="display:flex;align-items:center;gap:4px;color:#ffae00;font-weight:bold;"><input type="checkbox" id="ed-tile-solid" onchange="window.selectedTileSolid=this.checked"> 🧱 Стена</label><label style="display:flex;align-items:center;gap:4px;color:#7ee787;font-size:10px;"><input type="checkbox" id="ed-auto-tree" onchange="window.autoTreeSplit=this.checked"> 🌲 Авто-дерево</label></div>
  </div>

  <button type="button" onclick="document.getElementById('tile-palette-modal').style.display='none'" style="width:100%;padding:6px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;">✅ Рисовать выбранным тайлом</button>
`;
edBar.appendChild(tileModal);


window.openTilePalette = function() {
  const cm = document.getElementById("char-spawn-modal");
  if (cm) cm.style.display = "none";
  const tm = document.getElementById("tile-palette-modal");
  if (tm) tm.style.display = "block";
  if (typeof setEditorBrush === "function") setEditorBrush("tile");
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "getTilesList" }));
  }
  if (typeof window.renderTilePaletteGrid === "function") window.renderTilePaletteGrid();
};

window.setTileLayer = function(layer) {
  window.selectedTileLayer = layer;
  const fBtn = document.getElementById("layer-floor-btn");
  const dBtn = document.getElementById("layer-decor-btn");
  if (fBtn) { fBtn.style.background = layer === "floor" ? "#d4af37" : "#1c222b"; fBtn.style.color = layer === "floor" ? "#111" : "#fff"; }
  if (dBtn) { dBtn.style.background = layer === "decor" ? "#d4af37" : "#1c222b"; dBtn.style.color = layer === "decor" ? "#111" : "#fff"; }
  const oBtn = document.getElementById("layer-over-btn");
  if (oBtn) { oBtn.style.background = layer === "over" ? "#d4af37" : "#1c222b"; oBtn.style.color = layer === "over" ? "#111" : "#fff"; }
};

window.onTilesetSourceChange = function(val) {
  window.selectedTileSource = val;
  const bar = document.getElementById("slicer-controls-bar");
  if (val === "builtin") {
    if (bar) bar.style.display = "none";
    window.tileStampSize = { w: 1, h: 1 };
  } else {
    if (bar) bar.style.display = "flex";
    const cfg = window.getTilesetCfg(val);
    document.getElementById("sl-size").value = cfg.size;
    document.getElementById("sl-gap").value = cfg.gap;
    document.getElementById("sl-offx").value = cfg.offX;
    document.getElementById("sl-offy").value = cfg.offY;
  }
  window.renderTilePaletteGrid();
};

window.setSlicerPresetSize = function(sz) {
  document.getElementById("sl-size").value = sz;
  window.updateSlicerCfg();
};

window.updateSlicerCfg = function() {
  const fname = window.selectedTileSource;
  if (!fname || fname === "builtin") return;
  const cfg = window.getTilesetCfg(fname);
  cfg.size = Math.max(4, Number(document.getElementById("sl-size").value) || 32);
  cfg.gap = Math.max(0, Number(document.getElementById("sl-gap").value) || 0);
  cfg.offX = Math.max(0, Number(document.getElementById("sl-offx").value) || 0);
  cfg.offY = Math.max(0, Number(document.getElementById("sl-offy").value) || 0);
  window.saveTilesetConfigs();
  window.renderTilePaletteGrid();
};

window.updateSlicerStamp = function() {
  window.tileStampSize = {
    w: Math.max(1, Math.min(8, Number(document.getElementById("sl-stamp-w").value) || 1)),
    h: Math.max(1, Math.min(8, Number(document.getElementById("sl-stamp-h").value) || 1))
  };
  window.renderTilePaletteGrid();
};

window.changeSlicerZoom = function(delta) {
  window.slicerZoom = Math.max(0.5, Math.min(3, Math.round((window.slicerZoom + delta) * 100) / 100));
  const lbl = document.getElementById("sl-zoom-lbl");
  if (lbl) lbl.innerText = Math.round(window.slicerZoom * 100) + "%";
  window.renderTilePaletteGrid();
};
window.renderTilePaletteGrid = function() {
  const sel = document.getElementById("ed-tileset-select");
  if (sel) {
    const cur = window.selectedTileSource;
    sel.innerHTML = '<option value="builtin">🎨 Базовые плитки (8)</option>' +
      (window.serverTileFiles || []).map(f => '<option value="' + f + '">🖼️ Лист: ' + f + '</option>').join("");
    sel.value = cur;
  }

  const box = document.getElementById("ed-tiles-palette-grid");
  if (!box) return;
  box.innerHTML = "";

  if (window.selectedTileSource === "builtin") {
    box.style.display = "grid";
    window.BUILTIN_TILES.forEach(item => {
      const card = document.createElement("div");
      const isSel = window.selectedTileId === item.id;
      card.style.cssText = "position:static;background:#161b22;border:1.5px solid " + (isSel ? "#2ecc71" : "#30363d") + ";border-radius:6px;padding:4px;display:flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;";
      const swatch = document.createElement("div");
      swatch.style.cssText = "position:static;width:28px;height:28px;border-radius:4px;background:" + item.bg + ";border:1.5px solid " + item.border + ";box-sizing:border-box;";
      card.appendChild(swatch);
      const lbl = document.createElement("div");
      lbl.style.cssText = "font-size:9px;color:#f0f6fc;";
      lbl.innerText = item.name;
      card.appendChild(lbl);
      card.onclick = function() {
        window.selectedTileId = item.id;
        window.tileStampSize = { w: 1, h: 1 };
        window.renderTilePaletteGrid();
      };
      box.appendChild(card);
    });
    return;
  }

  box.style.display = "block";
  const fname = window.selectedTileSource;
  const cfg = window.getTilesetCfg(fname);
  const img = window.getRawAtlasImage(fname);

  const buildSlicerOverlay = () => {
    box.innerHTML = "";
    const z = window.slicerZoom || 1;
    const natW = img.naturalWidth || 256;
    const natH = img.naturalHeight || 256;
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:relative;width:" + (natW * z) + "px;height:" + (natH * z) + "px;user-select:none;";

    const imEl = document.createElement("img");
    imEl.src = img.src;
    imEl.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;image-rendering:pixelated;pointer-events:none;";
    wrap.appendChild(imEl);

    const step = cfg.size + cfg.gap;
    const cols = Math.max(1, Math.floor((natW - cfg.offX + cfg.gap) / step));
    const rows = Math.max(1, Math.floor((natH - cfg.offY + cfg.gap) / step));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = cfg.offX + c * step;
        const sy = cfg.offY + r * step;
        const cellDiv = document.createElement("div");
        const candId = "atlas:" + fname + "|" + sx + "," + sy + "," + cfg.size + "," + cfg.size;
        const isSel = window.selectedTileId === candId;
        const stW = isSel ? (window.tileStampSize.w || 1) : 1;
        const stH = isSel ? (window.tileStampSize.h || 1) : 1;
        const boxW = (cfg.size * stW + cfg.gap * (stW - 1)) * z;
        const boxH = (cfg.size * stH + cfg.gap * (stH - 1)) * z;

        cellDiv.style.cssText = "position:absolute;left:" + (sx * z) + "px;top:" + (sy * z) + "px;width:" + boxW + "px;height:" + boxH + "px;box-sizing:border-box;border:" + (isSel ? "2px solid #2ecc71" : "1px solid rgba(255,255,255,0.22)") + ";background:" + (isSel ? "rgba(46,204,113,0.22)" : "transparent") + ";z-index:" + (isSel ? "5" : "2") + ";cursor:pointer;";
        cellDiv.onclick = function() {
          window.selectedTileId = candId;
          window.renderTilePaletteGrid();
        };
        wrap.appendChild(cellDiv);
      }
    }
    box.appendChild(wrap);
  };

  if (img.complete && img.naturalWidth > 0) buildSlicerOverlay();
  else {
    box.innerHTML = "Загрузка тайлсета...";
    img.addEventListener("load", buildSlicerOverlay, { once: true });
  }
};

window.paintTileAtCell = function(cgx, cgy) {
  if (window._smartTerrainBrushEnabled && typeof window.paintSmartTerrainAt === "function") { return window.paintSmartTerrainAt(cgx, cgy); }
  window._mapCacheDirty = true;
  const layer = window.selectedTileLayer || "floor";
  const targetMap = (layer === "over") ? window.customOverMap : ((layer === "decor") ? window.customDecorMap : window.customTilesMap);

  if (window.selectedTileId && window.selectedTileId.startsWith("atlas:") && (window.tileStampSize.w > 1 || window.tileStampSize.h > 1)) {
    const parts = window.selectedTileId.slice(6).split("|");
    const fname = parts[0];
    const [baseSx, baseSy, sw, sh] = parts[1].split(",").map(Number);
    const cfg = window.getTilesetCfg(fname);
    const step = cfg.size + cfg.gap;
    const hRows = window.tileStampSize.h;
    for (let dy = 0; dy < hRows; dy++) {
      for (let dx = 0; dx < window.tileStampSize.w; dx++) {
        const tx = cgx + dx;
        const ty = cgy + dy;
        if (tx >= MAP_COLS || ty >= MAP_ROWS) continue;
        const k = tx + "," + ty;
        const subId = "atlas:" + fname + "|" + (baseSx + dx * step) + "," + (baseSy + dy * step) + "," + sw + "," + sh;
        if (window.autoTreeSplit && hRows > 1) {
          const isTrunkRow = (dy === hRows - 1);
          if (isTrunkRow) {
            window.customDecorMap[k] = { id: subId, solid: true };
            window.customWalls.add(k);
          } else {
            window.customOverMap[k] = { id: subId, solid: false };
          }
        } else {
          targetMap[k] = { id: subId, solid: Boolean(window.selectedTileSolid) };
          if (window.selectedTileSolid) window.customWalls.add(k);
          else if (layer === "floor") window.customWalls.delete(k);
        }
      }
    }
    return;
  }

  const key = cgx + "," + cgy;
  targetMap[key] = { id: window.selectedTileId, solid: Boolean(window.selectedTileSolid) };
  if (window.selectedTileSolid) window.customWalls.add(key);
  else if (layer === "floor") { window.customWalls.delete(key); if (window.customDecorMap[key]) window.customDecorMap[key].solid = false; }
};

window.clearAllCustomTiles = function() {
  if (confirm("Очистить все нарисованные тайлы (пол и декор)?")) {
    window.customTilesMap = {}; window._mapCacheDirty = true;
    window.customDecorMap = {}; window.customOverMap = {}; window._mapCacheDirty = true;
    window.customOverMap = {};
    window._mapCacheDirty = true;
  }
};

window.handleTileFileUpload = function(input) {
  const files = Array.from(input.files || []);
  if (!files.length) return;
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = function(ev) {
      if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: "uploadTile", name: file.name, dataUrl: ev.target.result }));
        window.selectedTileId = "file:" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      }
    };
    reader.readAsDataURL(file);
  });
  input.value = "";
};



if (!window._tileTouchMoveBound) {
  window._tileTouchMoveBound = true;
  canvas.addEventListener("touchmove", function(e) {
    if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
    if (window.editorBrush !== "tile" && window.editorBrush !== "erase" && window.editorBrush !== "wall") return;
    if (window.editorBrush === "tile" && window._tileDrawMode && window._tileDrawMode !== "brush") return;
    e.preventDefault();
    const t = e.touches.item(0);
    const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
    const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
    const cgx = Math.floor(wx / TILE_SIZE);
    const cgy = Math.floor(wy / TILE_SIZE);
    if (cgx < 0 || cgx >= MAP_COLS || cgy < 0 || cgy >= MAP_ROWS) return;
    const key = cgx + "," + cgy;
    if (window.editorBrush === "tile") window.paintTileAtCell(cgx, cgy);
    else if (window.editorBrush === "wall") window.customWalls.add(key);
    else if (window.editorBrush === "erase") {
      delete window.customTilesMap[key]; window._mapCacheDirty = true;
      delete window.customDecorMap[key]; delete window.customOverMap[key]; window.customWalls.delete(key); window._mapCacheDirty = true;
    }
  }, { passive: false });

  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._tilesEvtAttached) {
      socket._tilesEvtAttached = true;
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "tilesList" && Array.isArray(msg.files)) {
            window.serverTileFiles = msg.files;
            window.renderTilePaletteGrid();
          }
        } catch (e) {}
      });
    }
  }, 300);
}


document.getElementById("portal-builder-modal")?.remove();
const portalModal = document.createElement("div");
portalModal.id = "portal-builder-modal";
portalModal.style.cssText = "display:none;width:100%;border-top:1px solid #38bdf8;padding-top:6px;color:#f0f6fc;font-size:11px;";
portalModal.innerHTML = `
  <div style="background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:6px;margin-bottom:5px;">
    <div style="font-size:10px;color:#7dd3fc;font-weight:bold;margin-bottom:4px;">🗺️ Текущая локация (комната):</div>
    <div style="display:flex;gap:4px;margin-bottom:4px;">
      <select id="ed-current-map-sel" onchange="switchEditorLocation(this.value)" style="flex:1;padding:4px;background:#161b22;border:1px solid #38bdf8;color:#fff;border-radius:4px;font-weight:bold;">
        <option value="default">Площадь фонтана (default)</option>
      </select>
      <button type="button" onclick="const r=document.getElementById('new-loc-row');if(r)r.style.display=r.style.display==='none'?'flex':'none';" style="padding:4px 8px;background:#1f6feb;border:none;border-radius:4px;color:#fff;font-weight:bold;white-space:nowrap;">➕ Локация</button>
    </div>
  </div>

  
    
    <div id="ed-maps-cards-list" style="display:flex;flex-direction:column;gap:4px;max-height:115px;overflow-y:auto;margin-bottom:5px;"></div>
    <div id="new-loc-row" style="display:none;gap:4px;margin-top:4px;margin-bottom:4px;">
      <input id="ed-new-loc-id" type="text" placeholder="ID (напр. forest)" style="flex:1;min-width:0;padding:4px;background:#161b22;border:1px solid #1f6feb;color:#fff;border-radius:4px;">
      <input id="ed-new-loc-title" type="text" placeholder="Название" style="flex:1.2;min-width:0;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
      <button type="button" onclick="createNewEditorLocation()" style="padding:4px 8px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">Создать</button>
    </div>
<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin-top:4px;">
      <span>Сетка:</span>
      <input id="ed-map-cols" type="number" min="10" max="100" value="25" style="width:40px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
      <span>×</span>
      <input id="ed-map-rows" type="number" min="10" max="100" value="25" style="width:40px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
      <button type="button" onclick="applyMapGridSize()" style="padding:3px 7px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">Ок</button>
      <label style="display:flex;align-items:center;gap:3px;color:#ffe58f;margin-left:auto;">
        <input type="checkbox" id="ed-map-hidebg" onchange="toggleMapHideBg(this.checked)"> ⬛ Без bg.png
      </label>
    </div>
  </div>

  <div style="background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:6px;margin-bottom:5px;">
    <div style="font-size:10px;color:#ffe58f;font-weight:bold;margin-bottom:4px;">🌀 Настройка нового портала:</div>
    <div style="display:flex;gap:4px;margin-bottom:4px;">
      <input id="ed-pt-name" type="text" placeholder="Название (напр. В Тронный зал)" value="Портал" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
    </div>
    <div style="display:flex;gap:4px;align-items:center;">
      <select id="ed-pt-target-map" style="flex:1.5;padding:4px;background:#161b22;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
        <option value="default">Куда: Площадь фонтана</option>
      </select>
      <label style="display:flex;align-items:center;gap:2px;">X:<input id="ed-pt-gx" type="number" value="9" min="0" max="40" style="width:36px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
      <label style="display:flex;align-items:center;gap:2px;">Y:<input id="ed-pt-gy" type="number" value="17" min="0" max="40" style="width:36px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
    </div>
  </div>

  <div style="display:flex;gap:5px;">
    <button type="button" onclick="applyPortalPresetAndReady()" style="flex:2;padding:6px;background:#0284c7;border:none;border-radius:5px;color:#fff;font-weight:bold;">✅ Поставить портал на клетку</button>
    <button type="button" onclick="document.getElementById('portal-builder-modal').style.display='none'" style="flex:1;padding:6px;background:#30363d;border:none;border-radius:5px;color:#fff;">Скрыть</button>
  </div>
`;
edBar.appendChild(portalModal);


window.applyMapGridSize = function() {
  const oldC = Number(typeof MAP_COLS !== "undefined" ? MAP_COLS : window.currentMapCols) || 25;
  const oldR = Number(typeof MAP_ROWS !== "undefined" ? MAP_ROWS : window.currentMapRows) || 25;
  const c = Math.max(10, Math.min(100, Number(document.getElementById("ed-map-cols")?.value) || oldC));
  const r = Math.max(10, Math.min(100, Number(document.getElementById("ed-map-rows")?.value) || oldR));

  let offX = 0, offY = 0;
  if ((c > oldC || r > oldR) && confirm("Сдвинуть уже построенную карту в ЦЕНТР нового поля (" + c + "×" + r + ")?\n\n[ОК] — сдвинуть в центр (место появится со всех сторон)\n[Отмена] — расширить только вправо и вниз")) {
    offX = Math.floor((c - oldC) / 2);
    offY = Math.floor((r - oldR) / 2);
  }

  if (offX !== 0 || offY !== 0) {
    const shiftLayer = (obj) => {
      const next = {};
      Object.keys(obj || {}).forEach(k => {
        const [gx, gy] = k.split(",").map(Number);
        const nx = gx + offX, ny = gy + offY;
        if (nx >= 0 && nx < c && ny >= 0 && ny < r) next[nx + "," + ny] = obj[k];
      });
      return next;
    };
    window.customTilesMap = shiftLayer(window.customTilesMap);
    window.customDecorMap = shiftLayer(window.customDecorMap);
    window.customOverMap = shiftLayer(window.customOverMap);

    const nextWalls = new Set();
    (window.customWalls || []).forEach(k => {
      const [gx, gy] = k.split(",").map(Number);
      const nx = gx + offX, ny = gy + offY;
      if (nx >= 0 && nx < c && ny >= 0 && ny < r) nextWalls.add(nx + "," + ny);
    });
    window.customWalls = nextWalls;

    (window.customPortals || []).forEach(pt => { pt.gx += offX; pt.gy += offY; });
    (window.worldInteractives || []).forEach(ob => { ob.gx += offX; ob.gy += offY; });
    if (Array.isArray(enemies)) {
      enemies.forEach(en => {
        en.gx += offX; en.gy += offY;
        if (typeof en.spawnGx === "number") en.spawnGx += offX;
        if (typeof en.spawnGy === "number") en.spawnGy += offY;
        en.x = en.gx * TILE_SIZE; en.y = en.gy * TILE_SIZE;
      });
    }
    if (window.HERO_SPAWN) { window.HERO_SPAWN.gx += offX; window.HERO_SPAWN.gy += offY; }
    if (typeof hero !== "undefined" && hero) {
      hero.gx += offX; hero.gy += offY;
      hero.x = hero.gx * TILE_SIZE; hero.y = hero.gy * TILE_SIZE;
      hero.targetGx = hero.gx; hero.targetGy = hero.gy;
    }
  }

  window.currentMapCols = c;
  window.currentMapRows = r;
  if (typeof MAP_COLS !== "undefined") MAP_COLS = c;
  if (typeof MAP_ROWS !== "undefined") MAP_ROWS = r;
  window._mapCacheDirty = true;
  if (typeof addChatLine === "function") addChatLine("", "📐 Размер локации изменён на " + c + "×" + r + ". Нажмите 💾 Сохранить!", "#7dd3fc");
};

window.toggleMapHideBg = function(val) {
  window.currentMapHideBg = Boolean(val);
};

window.openPortalBuilder = function() {
  const cIn = document.getElementById('ed-map-cols'); if (cIn) cIn.value = MAP_COLS;
  const rIn = document.getElementById('ed-map-rows'); if (rIn) rIn.value = MAP_ROWS;
  const hIn = document.getElementById('ed-map-hidebg'); if (hIn) hIn.checked = Boolean(window.currentMapHideBg);

  document.getElementById("char-spawn-modal").style.display = "none";
  document.getElementById("tile-palette-modal").style.display = "none";
  portalModal.style.display = "block";
  setEditorBrush("portal");
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "listMaps" }));
  }
  window.renderPortalMapsDropdowns();
};

window.renderPortalMapsDropdowns = function() {
  const curSel = document.getElementById("ed-current-map-sel");
  const tgtSel = document.getElementById("ed-pt-target-map");
  const list = window.serverMapsList || [{ id: "default", title: "Площадь фонтана (default)" }];
  if (curSel) {
    curSel.innerHTML = list.map(m => '<option value="' + m.id + '">' + m.title + '</option>').join("");
    curSel.value = window.currentMapId || "default";
  }
  if (tgtSel) {
    const prevTgt = tgtSel.value || window.currentMapId || "default";
    tgtSel.innerHTML = list.map(m => '<option value="' + m.id + '">Куда: ' + m.title + '</option>').join("");
    if (list.some(m => m.id === prevTgt)) tgtSel.value = prevTgt;
  }

  const cardsBox = document.getElementById("ed-maps-cards-list");
  if (cardsBox) {
    cardsBox.innerHTML = "";
    list.forEach(m => {
      const isCur = (m.id === (window.currentMapId || "default"));
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;background:" + (isCur ? "#14293d" : "#161b22") + ";border:1px solid " + (isCur ? "#38bdf8" : "#30363d") + ";border-radius:5px;padding:4px 6px;font-size:11px;";
      row.innerHTML = "<div style='overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'><b>" + (isCur ? "📍 " : "🗺️ ") + m.title + "</b> <span style='color:#8b949e;font-size:10px;'>[" + m.id + "]</span></div>";
      const btns = document.createElement("div");
      btns.style.cssText = "display:flex;gap:4px;flex-shrink:0;";
      if (!isCur) {
        const goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.innerText = "🚀 Перейти";
        goBtn.style.cssText = "padding:3px 7px;background:#0284c7;border:none;border-radius:4px;color:#fff;font-size:10px;font-weight:bold;cursor:pointer;";
        goBtn.onclick = function() {
          if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "switchMap", mapId: m.id }));
          }
        };
        btns.appendChild(goBtn);
        if (m.id !== "default") {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.innerText = "🗑️";
          delBtn.style.cssText = "padding:3px 6px;background:#7f1d1d;border:none;border-radius:4px;color:#fff;font-size:10px;cursor:pointer;";
          delBtn.onclick = function() {
            if (confirm("Удалить карту «" + m.title + "»?")) {
              socket.send(JSON.stringify({ type: "deleteMap", mapId: m.id }));
            }
          };
          btns.appendChild(delBtn);
        }
      } else {
        const tag = document.createElement("span");
        tag.innerText = "Вы здесь";
        tag.style.cssText = "color:#38bdf8;font-size:10px;font-weight:bold;padding:2px 4px;";
        btns.appendChild(tag);
      }
      row.appendChild(btns);
      cardsBox.appendChild(row);
    });
  }

};

window.createNewEditorLocation = function() {
  const idEl = document.getElementById("ed-new-loc-id");
  const titleEl = document.getElementById("ed-new-loc-title");
  const rawId = (idEl && idEl.value.trim()) ? idEl.value.trim() : ("map_" + Math.floor(Date.now() / 1000));
  const cleanId = rawId.replace(/[^a-zA-Z0-9_-]/g, "") || ("map_" + Math.floor(Date.now() / 1000));
  const title = (titleEl && titleEl.value.trim()) ? titleEl.value.trim() : cleanId;

  window.currentMapId = cleanId;
  window.currentMapTitle = title;window.currentMapCustomBgUrl="";
  window.customWalls = new Set();
  window.customTilesMap = {};
  window.customDecorMap = {};
  window.customPortals = []; window.worldInteractives = []; window.currentMapLighting = 'day';
  window.currentMapHideBg = true;
  window.currentMapCols = 25;
  window.currentMapRows = 25;
  if (typeof MAP_COLS !== "undefined") MAP_COLS = 25;
  if (typeof MAP_ROWS !== "undefined") MAP_ROWS = 25;
  if (Array.isArray(enemies)) enemies.length = 0;
  if (Array.isArray(worldItems)) worldItems.length = 0;

  const row = document.getElementById("new-loc-row");
  if (row) row.style.display = "none";
  if (idEl) idEl.value = "";
  if (titleEl) titleEl.value = "";

  window.saveEditorMapToServer();
  if (typeof addChatLine === "function") addChatLine("", "🗺️ Создана новая чистая карта: " + title + " [" + cleanId + "]", "#38bdf8");
};

window.switchEditorLocation = function(mapId) {
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "switchMap", mapId: mapId }));
  }
};

window.applyPortalPresetAndReady = function() {
  const newIdInput = document.getElementById("ed-new-loc-id");
  const newTitleInput = document.getElementById("ed-new-loc-title");
  let targetId = document.getElementById("ed-pt-target-map")?.value || "default";

  if (newIdInput && newIdInput.value.trim()) {
    const cleanNewId = newIdInput.value.trim().replace(/[^a-zA-Z0-9_-]/g, "");
    const cleanTitle = (newTitleInput && newTitleInput.value.trim()) ? newTitleInput.value.trim() : cleanNewId;
    if (cleanNewId && typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
      const freshMap = {
        id: cleanNewId, title: cleanTitle, cols: 25, rows: 25, hideBg: true,
        spawn: { gx: 9, gy: 17 }, walls: [], tiles: {}, decor: {}, portals: [], mobs: [], items: [], dropTable: []
      };
      socket.send(JSON.stringify({ type: "saveMap", mapId: cleanNewId, mapData: freshMap }));
      targetId = cleanNewId;
      newIdInput.value = "";
      if (newTitleInput) newTitleInput.value = "";
      const row = document.getElementById("new-loc-row");
      if (row) row.style.display = "none";
      if (typeof addChatLine === "function") addChatLine("", "🗺️ Автоматически создана новая локация: " + cleanTitle + " [" + cleanNewId + "]", "#38bdf8");
    }
  }

  window.editorPortalPreset = {
    name: document.getElementById("ed-pt-name")?.value.trim() || "Портал",
    targetMapId: targetId,
    targetGx: Math.max(0, Number(document.getElementById("ed-pt-gx")?.value) || 9),
    targetGy: Math.max(0, Number(document.getElementById("ed-pt-gy")?.value) || 17)
  };
  portalModal.style.display = "none";
  setEditorBrush("portal");
  if (typeof addChatLine === "function") {
    addChatLine("", "🌀 Нажмите на клетку, чтобы поставить портал в [" + targetId + "]", "#38bdf8");
  }
};

if (!window._portalNetListenerBound) {
  window._portalNetListenerBound = true;
  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._portalEvtAttached) {
      socket._portalEvtAttached = true;
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "mapsList" && Array.isArray(msg.maps)) {
            window.serverMapsList = msg.maps;
            if (msg.currentMapId) window.currentMapId = msg.currentMapId;
            window.renderPortalMapsDropdowns();
          } else if (msg.type === "mapUpdated" && msg.mapData) {
            if (msg.mapId) window.currentMapId = msg.mapId;
            if (msg.mapData.title) window.currentMapTitle = msg.mapData.title;
            if (msg.forceSpawn && typeof hero !== "undefined" && hero) {
              hero.gx = msg.forceSpawn.gx; hero.gy = msg.forceSpawn.gy;
              hero.x = hero.gx * TILE_SIZE; hero.y = hero.gy * TILE_SIZE;
              hero.targetGx = hero.gx; hero.targetGy = hero.gy;
              hero.nextGx = hero.gx; hero.nextGy = hero.gy;
              hero.path = []; hero.moving = false; hero.targetEnemy = null;
            }
          }
        } catch (e) {}
      });
    }
  }, 300);
}


document.getElementById("skills-editor-modal")?.remove(); document.getElementById("items-db-modal")?.remove();
const skillsEdModal = document.createElement("div");
skillsEdModal.id = "skills-editor-modal";
skillsEdModal.style.cssText = "display:none;width:100%;border-top:1px solid #ffae00;padding-top:6px;color:#f0f6fc;font-size:11px;";
skillsEdModal.innerHTML = `
  <div style="font-weight:bold;color:#ffe58f;margin-bottom:5px;">⚡ Редактор 4 боевых навыков игрока:</div>
  <div id="ed-skills-rows" style="display:flex;flex-direction:column;gap:5px;max-height:190px;overflow-y:auto;margin-bottom:6px;"></div>
  <div style="display:flex;gap:5px;">
    <button type="button" onclick="saveEditorSkillsConfig()" style="flex:2;padding:6px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;">💾 Сохранить навыки</button>
    <button type="button" onclick="document.getElementById('skills-editor-modal').style.display='none'" style="flex:1;padding:6px;background:#30363d;border:none;border-radius:5px;color:#fff;">Скрыть</button>
  </div>
`;
edBar.appendChild(skillsEdModal);

window.defaultSkillsCfg = {
  s1: { icon: "⚔️", label: "Удар", mult: 2.2, cd: 5, radius: 2 },
  s2: { icon: "🌪️", label: "Вихрь", mult: 1.5, cd: 8, radius: 2 },
  s3: { icon: "🛡️", label: "Щит", mult: 50, cd: 12, radius: 5 },
  s4: { icon: "🧪", label: "Зелье", mult: 1.0, cd: 4, radius: 1 }
};

window.openSkillsEditor = function() {
  document.getElementById("char-spawn-modal").style.display = "none";
  document.getElementById("tile-palette-modal").style.display = "none";
  document.getElementById("portal-builder-modal").style.display = "none";
  skillsEdModal.style.display = "block";
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "getSkillsConfig" }));
  }
  window.renderSkillsEditorRows();
};

window.renderSkillsEditorRows = function() {
  const box = document.getElementById("ed-skills-rows");
  if (!box) return;
  const cfg = Object.assign({}, window.defaultSkillsCfg, window.activeSkillsConfig || {});
  const meta = [
    { key: "s1", desc: "Слот 1 (Одиночный удар — множ. урона)" },
    { key: "s2", desc: "Слот 2 (Массовый удар — множ. урона и радиус)" },
    { key: "s3", desc: "Слот 3 (Защитный бафф — +защита % и длит. сек)" },
    { key: "s4", desc: "Слот 4 (Быстрое зелье — множ. лечения)" }
  ];
  box.innerHTML = meta.map(m => {
    const s = cfg[m.key] || window.defaultSkillsCfg[m.key];
    return "<div style='background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;'>" +
      "<div style='font-size:10px;color:#8b949e;margin-bottom:3px;'>" + m.desc + "</div>" +
      "<div style='display:flex;gap:3px;align-items:center;'>" +
        "<input id='sk-ic-" + m.key + "' type='text' value='" + s.icon + "' style='width:28px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;text-align:center;'>" +
        "<input id='sk-lb-" + m.key + "' type='text' value='" + s.label + "' style='flex:1;min-width:0;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;'>" +
        "<label style='font-size:10px;'>Сила:<input id='sk-ml-" + m.key + "' type='number' step='0.1' value='" + s.mult + "' style='width:40px;padding:3px;background:#161b22;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;'></label>" +
        "<label style='font-size:10px;'>КД(с):<input id='sk-cd-" + m.key + "' type='number' step='0.5' value='" + s.cd + "' style='width:38px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
        "<label style='font-size:10px;'>Рад/Сек:<input id='sk-rd-" + m.key + "' type='number' value='" + s.radius + "' style='width:34px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
      "</div>" +
    "</div>";
  }).join("");
};

window.saveEditorSkillsConfig = function() {
  const newCfg = {};
  ["s1", "s2", "s3", "s4"].forEach(k => {
    newCfg[k] = {
      icon: document.getElementById("sk-ic-" + k)?.value.trim() || "⚔️",
      label: document.getElementById("sk-lb-" + k)?.value.trim() || "Навык",
      mult: Math.max(0.1, Number(document.getElementById("sk-ml-" + k)?.value) || 1),
      cd: Math.max(0.5, Number(document.getElementById("sk-cd-" + k)?.value) || 5),
      radius: Math.max(1, Number(document.getElementById("sk-rd-" + k)?.value) || 2)
    };
  });
  window.activeSkillsConfig = newCfg;
  try { localStorage.setItem("rpg_skills_cfg", JSON.stringify(newCfg)); } catch (e) {}
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "saveSkillsConfig", config: newCfg }));
  }
  skillsEdModal.style.display = "none";
  if (typeof addChatLine === "function") addChatLine("", "⚡ Параметры боевых навыков сохранены!", "#ffae00");
};


window.gameItemsDb = window.gameItemsDb || [];
window.serverItemIcons = window.serverItemIcons || [];
window.selectedNewItemIcon = { icon: "🗡️", imgUrl: "" };

window.getItemServerBase = function() {
  if(typeof socket!=="undefined"&&socket?.url)return new URL(socket.url).origin.replace(/^ws/,"http");
  return (typeof srvInput !== "undefined" && srvInput && srvInput.value)
    ? srvInput.value.replace(/^ws:/, "http:").replace(/^wss:/, "https:").replace(/\/$/, "")
    : "http://127.0.0.1:8000";
};

window.renderItemVisualHtml = function(it, px) {
  const sz = px || 26;
  if (it && it.imgUrl) {
    const fullSrc = it.imgUrl.startsWith("http") ? it.imgUrl : (window.getItemServerBase() + it.imgUrl);
    return "<img src='" + fullSrc + "' style='width:" + sz + "px;height:" + sz + "px;object-fit:contain;border-radius:4px;vertical-align:middle;'>";
  }
  return "<span style='font-size:" + Math.round(sz * 0.78) + "px;line-height:1;'>" + ((it && it.icon) || "📦") + "</span>";
};

document.getElementById("items-db-modal")?.remove();
const itemsDbModal = document.createElement("div");
itemsDbModal.id = "items-db-modal";
itemsDbModal.style.cssText = "display:none;width:100%;border-top:1px solid #d4af37;padding-top:6px;color:#f0f6fc;font-size:11px;";
itemsDbModal.innerHTML = `
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
    <span style="font-weight:bold;color:#ffe58f;">⚔️ База игровых предметов</span>
    <label style="padding:3px 7px;background:#1f6feb;border-radius:5px;color:#fff;font-weight:bold;cursor:pointer;">
      📤 Картинка <input type="file" accept="image/*" style="display:none;" onchange="uploadNewItemIconFile(this)">
    </label>
  </div>
  <div id="ed-item-icons-gallery" style="display:flex;gap:4px;overflow-x:auto;padding-bottom:4px;margin-bottom:5px;"></div>
  <div style="display:flex;gap:4px;margin-bottom:4px;">
    <input id="db-it-name" type="text" placeholder="Название вещи" style="flex:1.5;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
    <select id="db-it-slot" style="flex:1;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;">
      <option value="weapon">🗡️ Оружие</option><option value="armor">👕 Броня</option>
      <option value="helmet">🪖 Шлем</option><option value="ring">💍 Кольцо</option>
      <option value="heal">🧪 Зелье HP</option><option value="lvl">📜 Свиток Ур.</option>
    </select>
  </div>
  <div style="display:flex;gap:4px;margin-bottom:5px;">
    <select id="db-it-rarity" style="flex:1;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">
      <option value="common">Обычный</option><option value="rare">Редкий</option>
      <option value="epic">Эпический</option><option value="legendary">Легендарный</option>
    </select>
    <label style="flex:0.8;">+АТК:<input id="db-it-atk" type="number" value="10" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
    <label style="flex:0.8;">+ЗАЩ:<input id="db-it-def" type="number" value="0" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
    <label style="flex:0.9;">+HP/Вал:<input id="db-it-hp" type="number" value="0" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
    <label style="flex:0.9;">Цена💰:<input id="db-it-price" type="number" value="50" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;"></label>
  </div>
  <div style="display:flex;gap:5px;margin-bottom:6px;">
    <button type="button" onclick="addNewItemToDb()" style="flex:2;padding:5px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;">➕ Создать предмет в базу</button>
    <button type="button" onclick="document.getElementById('items-db-modal').style.display='none'" style="flex:1;padding:5px;background:#30363d;border:none;border-radius:5px;color:#fff;">Скрыть</button>
  </div>
  <div id="db-items-list-box" style="max-height:115px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;"></div>
`;
edBar.appendChild(itemsDbModal);

window.openItemsDbModal = function() {
  if (typeof window.hideAllEditorSubModals === "function") window.hideAllEditorSubModals();
  itemsDbModal.style.display = "block";
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "getItemsDb" }));
  }
  window.renderItemIconsGallery();
  window.renderGameItemsDbList();
};

window.uploadNewItemIconFile = function(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(ev) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "uploadItemIcon", name: safeName, dataUrl: ev.target.result }));
    }
    window.selectedNewItemIcon = { icon: "🗡️", imgUrl: "/item_icons/" + safeName };
    setTimeout(window.renderItemIconsGallery, 250);
  };
  reader.readAsDataURL(file);
  input.value = "";
};

window.renderItemIconsGallery = function() {
  const gal = document.getElementById("ed-item-icons-gallery");
  if (!gal) return;
  gal.innerHTML = "";
  const emojis = ["🗡️", "⚔️", "🪓", "🏹", "🪄", "🛡️", "👕", "🪖", "👑", "💍", "🧪", "📜"];
  (window.serverItemIcons || []).forEach(fn => {
    const url = "/item_icons/" + fn;
    const active = window.selectedNewItemIcon.imgUrl === url;
    const d = document.createElement("div");
    d.style.cssText = "min-width:32px;height:32px;border-radius:6px;border:1.5px solid " + (active ? "#2ecc71" : "#484f58") + ";background:#0d1117;display:flex;align-items:center;justify-content:center;cursor:pointer;";
    d.innerHTML = window.renderItemVisualHtml({ imgUrl: url }, 24);
    d.onclick = () => { window.selectedNewItemIcon = { icon: "🗡️", imgUrl: url }; window.renderItemIconsGallery(); };
    gal.appendChild(d);
  });
  emojis.forEach(em => {
    const active = !window.selectedNewItemIcon.imgUrl && window.selectedNewItemIcon.icon === em;
    const d = document.createElement("div");
    d.style.cssText = "min-width:32px;height:32px;border-radius:6px;border:1.5px solid " + (active ? "#2ecc71" : "#484f58") + ";background:#0d1117;display:flex;align-items:center;justify-content:center;font-size:17px;cursor:pointer;";
    d.textContent = em;
    d.onclick = () => { window.selectedNewItemIcon = { icon: em, imgUrl: "" }; window.renderItemIconsGallery(); };
    gal.appendChild(d);
  });
};


window.addNewItemToDb = function() {
  const name = document.getElementById("db-it-name")?.value.trim();
  if (!name) return;
  const slotVal = document.getElementById("db-it-slot")?.value || "weapon";
  const isConsumable = (slotVal === "heal" || slotVal === "lvl");
  const hpOrVal = Number(document.getElementById("db-it-hp")?.value) || 0;
  const newItem = {
    id: "item_" + Date.now(), name: name,
    icon: window.selectedNewItemIcon.icon || "🗡️",
    imgUrl: window.selectedNewItemIcon.imgUrl || "",
    type: isConsumable ? slotVal : "equip",
    slot: isConsumable ? "" : slotVal,
    rarity: document.getElementById("db-it-rarity")?.value || "common",
    atk: Number(document.getElementById("db-it-atk")?.value) || 0,
    def: Number(document.getElementById("db-it-def")?.value) || 0,
    hp: isConsumable ? 0 : hpOrVal,
    val: isConsumable ? Math.max(1, hpOrVal || 35) : 0,
    price: Math.max(1, Number(document.getElementById("db-it-price")?.value) || 50)
  };
  window.gameItemsDb.push(newItem);
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "saveItemsDb", items: window.gameItemsDb }));
  }
  document.getElementById("db-it-name").value = "";
  window.renderGameItemsDbList();
  if (typeof window.refreshMerchantDbDropdown === "function") window.refreshMerchantDbDropdown();
};

window.renderGameItemsDbList = function() {
  const box = document.getElementById("db-items-list-box");
  if (!box) return;
  const rColors = { common: "#8b949e", rare: "#38bdf8", epic: "#c084fc", legendary: "#ffae00" };
  if (!window.gameItemsDb.length) {
    box.innerHTML = "<div style='color:#8b949e;text-align:center;padding:6px;'>База пуста — создайте первый предмет выше</div>";
    return;
  }
  box.innerHTML = window.gameItemsDb.map((it, idx) => {
    const col = rColors[it.rarity] || "#d4af37";
    const statsTxt = it.type === "equip"
      ? ("+" + it.atk + "АТК +" + it.def + "ЗАЩ +" + it.hp + "HP")
      : (it.type === "heal" ? ("+" + it.val + " HP") : ("+" + it.val + " Ур."));
    return "<div style='display:flex;align-items:center;justify-content:space-between;background:#0d1117;border:1px solid " + col + ";border-radius:6px;padding:4px 6px;'>" +
      "<div style='display:flex;align-items:center;gap:6px;'>" +
        window.renderItemVisualHtml(it, 24) +
        "<div><div style='font-weight:bold;color:" + col + ";'>" + it.name + "</div><div style='font-size:9px;color:#8b949e;'>" + statsTxt + " • 💰" + it.price + "</div></div>" +
      "</div>" +
      "<div style='display:flex;gap:4px;'>" +
        "<button type='button' onclick='giveDbItemToHero(" + idx + ")' style='padding:3px 6px;background:#238636;border:none;border-radius:4px;color:#fff;font-size:10px;'>🎒</button>" +
        "<button type='button' onclick='deleteDbItem(" + idx + ")' style='padding:3px 6px;background:#da3633;border:none;border-radius:4px;color:#fff;font-size:10px;'>✕</button>" +
      "</div>" +
    "</div>";
  }).join("");
};

window.giveDbItemToHero = function(idx) {
  const it = window.gameItemsDb[idx];
  if (!it || typeof hero === "undefined" || !hero || hero.bag.length >= 12) return;
  hero.bag.push(JSON.parse(JSON.stringify(it)));
  if (typeof renderBag === "function") renderBag();
  if (typeof addChatLine === "function") addChatLine("", "🎒 Предмет «" + it.name + "» добавлен в рюкзак!", "#2ecc71");
};

window.deleteDbItem = function(idx) {
  window.gameItemsDb.splice(idx, 1);
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "saveItemsDb", items: window.gameItemsDb }));
  }
  window.renderGameItemsDbList();
  if (typeof window.refreshMerchantDbDropdown === "function") window.refreshMerchantDbDropdown();
};

window.refreshMerchantDbDropdown = function() {
  const sel = document.getElementById("ed-merch-db-select");
  if (!sel) return;
  const list = window.gameItemsDb || [];
  sel.innerHTML = '<option value="">-- Выбрать из Базы вещей (' + list.length + ') --</option>' +
    list.map((it, i) => '<option value="' + i + '">' + it.icon + ' ' + it.name + ' (💰' + it.price + ')</option>').join("");
};

window.addDbItemToMerchant = function() {
  const sel = document.getElementById("ed-merch-db-select");
  if (!sel || sel.value === "") return;
  const it = (window.gameItemsDb || [])[Number(sel.value)];
  if (!it) return;
  const customPrice = Math.max(1, Number(document.getElementById("ed-merch-db-price")?.value) || it.price || 50);
  const copy = JSON.parse(JSON.stringify(it));
  copy.price = customPrice;
  window.editorMerchantItems.push(copy);
  if (typeof renderEditorMerchantList === "function") renderEditorMerchantList();
};

document.body.appendChild(forgeModal);
window.toggleDevTilesGrid = function() {
  const g = document.getElementById("dev-tiles-grid");
  const btn = document.getElementById("dev-grid-toggle");
  if (!g) return;
  const hidden = g.style.display === "none";
  g.style.display = hidden ? "grid" : "none";
  if (btn) btn.innerText = hidden ? "Свернуть" : "Плитки";
};


window.editorMerchantItems = window.editorMerchantItems || [
  { icon: "🧪", name: "Эликсир жизни", type: "heal", val: 50, price: 25 },
  { icon: "🗡️", name: "Стальной клинок", type: "atk", val: 12, price: 60 },
  { icon: "📜", name: "Свиток мудрости", type: "lvl", val: 1, price: 100 }
];
window.renderEditorMerchantList = function() {
  const box = document.getElementById("ed-merch-items-list");
  if (!box) return;
  box.innerHTML = window.editorMerchantItems.map((it, idx) =>
    "<div style='position:relative;background:#161b22;border:1px solid #30363d;border-radius:6px;padding:5px 3px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:2px;'>" +
      "<span onclick='window.editorMerchantItems.splice(" + idx + ",1);renderEditorMerchantList();' style='position:absolute;top:2px;right:4px;color:#ff7b72;font-weight:bold;font-size:10px;cursor:pointer;'>✖</span>" +
      "<div style='font-size:18px;line-height:1.1;'>" + it.icon + "</div>" +
      "<div style='font-size:9px;font-weight:bold;color:#f0f6fc;line-height:1.1;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'>" + it.name + "</div>" +
      "<div style='font-size:9px;color:#ffd700;font-weight:bold;'>+" + it.val + " | " + it.price + " 💰</div>" +
    "</div>"
  ).join("");
};
window.addMerchantShopItem = function() {
  window.editorMerchantItems.push({
    icon: document.getElementById("ed-mitem-icon").value,
    name: document.getElementById("ed-mitem-name").value.trim() || "Товар",
    type: document.getElementById("ed-mitem-type").value,
    val: Math.max(1, Number(document.getElementById("ed-mitem-val").value) || 20),
    price: Math.max(1, Number(document.getElementById("ed-mitem-price").value) || 10)
  });
  renderEditorMerchantList();
};

window.openCharSetup = function(role) {
  document.getElementById("ed-char-role").value = role;
  document.getElementById("ed-enemy-fields").style.display = (role === "enemy") ? "block" : "none";
  document.getElementById("ed-npc-fields").style.display = (role === "npc") ? "block" : "none";
  const mf = document.getElementById("ed-merchant-fields");
  if (mf) mf.style.display = (role === "merchant") ? "block" : "none";
  if (role === "merchant") { if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "getItemsDb" })); window.refreshMerchantDbDropdown(); renderEditorMerchantList(); }
  if (role === "enemy") { const eid = document.getElementById("ed-editing-mob-id"); if (eid) eid.value = ""; }
  document.getElementById("char-spawn-modal").style.display = "block";
  setEditorBrush("setup");
};

window.applyCharPresetAndReady = function() {
  const role = document.getElementById("ed-char-role").value;
  const newDmg = Math.max(1, Number(document.getElementById("ed-mob-dmg")?.value) || 4);
  const newHp = Math.max(10, Number(document.getElementById("ed-mob-hp")?.value) || 70);
  const newSpeed = Math.min(6,Math.max(0.1,Number(document.getElementById("ed-mob-speed")?.value)||3.6));

  window.editorMobPreset = {
    isNpc: (role === "npc" || role === "merchant"),
    isMerchant: (role === "merchant"),
    merchName: document.getElementById("ed-merch-name")?.value.trim() || "Купец",
    shopItems: JSON.parse(JSON.stringify(window.editorMerchantItems || [])),
    isBoss: Boolean(document.getElementById("ed-mob-boss")?.checked),
    scale: Number(document.getElementById("ed-char-scale")?.value) || 1,
    mobName: document.getElementById("ed-mob-name")?.value.trim() || "Страж",
    mobTag: document.getElementById("ed-mob-tag")?.value.trim() || "",
    hp: newHp,
    dmg: newDmg,
    xp: Math.max(5, Number(document.getElementById("ed-mob-xp")?.value) || 40),
    respawnSec: Math.max(3, Number(document.getElementById("ed-mob-resp")?.value) || 12),
    aggroRadius: Math.max(0, Number(Array.from(document.querySelectorAll("#ed-mob-aggro")).pop()?.value) || 6), patrolRadius: Math.max(0, Number(Array.from(document.querySelectorAll("#ed-mob-patrol")).pop()?.value) || 0),
    atkRange: Math.max(1, Number(document.getElementById("ed-mob-range")?.value) || 1),
    critChance: Math.max(0, Number(document.getElementById("ed-mob-crit")?.value ?? 5)),
    speed: newSpeed,
    customQuestId: document.getElementById("ed-npc-qid")?.value.trim() || "",
    reqQuestId: document.getElementById("ed-npc-req-qid")?.value.trim() || "",
    name: document.getElementById("ed-npc-name")?.value.trim() || "Старейшина",
    title: document.getElementById("ed-npc-title")?.value.trim() || "Охота в зале",
    desc: document.getElementById("ed-npc-desc")?.value.trim() || "Помоги залу, герой!",
    qType: document.getElementById("ed-npc-qtype")?.value || "kill",
    targetTag: document.getElementById("ed-npc-target-tag")?.value.trim() || "",
    goal: Math.max(1, Number(document.getElementById("ed-npc-goal")?.value) || 3),
    rewardXp: Math.max(10, Number(document.getElementById("ed-npc-xp")?.value) || 120),
    rewardIcon: document.getElementById("ed-npc-ricon")?.value || "🗡️",
    rewardName: document.getElementById("ed-npc-rname")?.value.trim() || "Клинок Стража",
    rewardType: document.getElementById("ed-npc-rtype")?.value || "atk",
    rewardVal: Math.max(1, Number(document.getElementById("ed-npc-rval")?.value) || 15)
  };

  const editingMobId = Number(document.getElementById("ed-editing-mob-id")?.value || 0);
  if (editingMobId && Array.isArray(enemies)) {
    const existing = enemies.find(x => x.id === editingMobId);
    if (existing) {
      Object.assign(existing, {
        mobName: window.editorMobPreset.mobName,
        mobTag: window.editorMobPreset.mobTag,
        hp: newHp,
        maxHp: newHp,
        dmg: newDmg,
        xp: window.editorMobPreset.xp,
        respawnSec: window.editorMobPreset.respawnSec,
        aggroRadius: window.editorMobPreset.aggroRadius, patrolRadius: window.editorMobPreset.patrolRadius,
        atkRange: window.editorMobPreset.atkRange,
        critChance: window.editorMobPreset.critChance,
        speed: newSpeed,
        scale: window.editorMobPreset.scale,
        isBoss: window.editorMobPreset.isBoss
      });
      document.getElementById("ed-editing-mob-id").value = "";
      document.getElementById("char-spawn-modal").style.display = "none";
      window.saveEditorMapToServer();
      if (typeof addChatLine === "function") addChatLine("", "✅ Моб «" + existing.mobName + "» обновлён (Урон: " + newDmg + ", HP: " + newHp + ")!", "#2ecc71");
      return;
    }
  }

  document.getElementById("char-spawn-modal").style.display = "none";
  setEditorBrush(role === "merchant" ? "merchant" : (role === "npc" ? "npc" : "mob"));
  if (typeof addChatLine === "function") {
    const label = role === "merchant" ? window.editorMobPreset.merchName : (role === "npc" ? window.editorMobPreset.name : window.editorMobPreset.mobName);
    addChatLine("", (role === "merchant" ? "💰" : (role === "npc" ? "🧙" : "👹")) + " Нажмите на клетку, чтобы поставить «" + label + "»", "#ffe58f");
  }
};

window.spawnConfiguredCharacterAt = function(cgx, cgy) {
  const p = window.editorMobPreset;
  const newId = enemies.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const en = createEnemy(newId, cgx, cgy, p.isNpc ? 9999 : p.hp);
  en.spawnGx = cgx; en.spawnGy = cgy;
  en.speed=p.speed??3.6;en.critChance=p.critChance??5;en.atkRange=p.atkRange??1;en.dmg = p.dmg; en.xp = p.xp; en.aggroRadius = p.aggroRadius ?? 6; en.patrolRadius = p.patrolRadius || 0;
  en.scale = p.isNpc ? 1 : (p.scale || 1);
  en.mobTag = p.mobTag || "";
  en.mobName = p.mobName || "";
  en.isBoss = Boolean(p.isBoss);
  en.respawnSec = p.respawnSec || 12;
  en.isNpc = Boolean(p.isNpc);
  if (p.isMerchant) {
    en.npcData = { isMerchant: true, name: p.merchName || "Купец", shopItems: p.shopItems || [] };
  } else if (en.isNpc) {
    const dbRewIdx = document.getElementById("ed-npc-db-rew")?.value;
    const dbRewObj = (dbRewIdx !== "" && dbRewIdx !== undefined && window.gameItemsDb) ? window.gameItemsDb[Number(dbRewIdx)] : null;
    const rawTarget = document.getElementById("ed-npc-target-tag")?.value.trim() || "";
    en.npcData = {
      questId: p.customQuestId || ("q_" + newId + "_" + Date.now()),
      reqQuestId: p.reqQuestId || "",
      repeatable: Boolean(document.getElementById("ed-npc-repeat")?.checked),
      name: p.name, title: p.title, desc: p.desc,
      questType: (document.getElementById("ed-npc-qtype")?.value || p.qType || "kill"),
      targetTag: ((document.getElementById("ed-npc-qtype")?.value || "kill") === "kill") ? rawTarget : "",
      targetItemName: ((document.getElementById("ed-npc-qtype")?.value) === "deliver") ? rawTarget : "",
      targetNpcName: ((document.getElementById("ed-npc-qtype")?.value) === "talk") ? rawTarget : "",
      targetMapId: document.getElementById("ed-npc-tmap")?.value.trim() || "",
      targetGx: Number(document.getElementById("ed-npc-tgx")?.value) || 0,
      targetGy: Number(document.getElementById("ed-npc-tgy")?.value) || 0,
      goalCount: p.goalCount, rewardXp: p.rewardXp,
      rewardGold: Math.max(0, Number(document.getElementById("ed-npc-gold")?.value) || 0),
      rewardDbItem: dbRewObj ? JSON.parse(JSON.stringify(dbRewObj)) : null,
      rewardIcon: dbRewObj ? dbRewObj.icon : "🗡️",
      rewardName: dbRewObj ? dbRewObj.name : "Награда",
      rewardType: dbRewObj ? dbRewObj.type : "atk",
      rewardVal: dbRewObj ? (dbRewObj.val || dbRewObj.atk || 15) : 15
    };
  }
  enemies.push(en);
};

window.clearAllEnemiesConfirm = function() {
  if (confirm("Удалить всех мобов и NPC с карты?")) {
    enemies.length = 0;
    if (typeof addChatLine === "function") addChatLine("", "🗑️ Все персонажи удалены (нажмите Сохранить)", "#ff7b72");
  }
};

window.renderDropTableUI = function() {
  const box = document.getElementById("drop-table-list");
  if (!box) return;
  box.innerHTML = "<b>Текущий дроп с мобов:</b><br>" + window.serverDropTable.map((d, i) =>
    d.icon + " " + d.name + " (+" + d.val + ", шанс " + d.chance + "%) <span onclick='removeDropItem(" + i + ")' style='color:#ff7b72;cursor:pointer;'>[✖]</span>"
  ).join("<br>");
};
window.removeDropItem = function(idx) { window.serverDropTable.splice(idx, 1); renderDropTableUI(); };
window.openForgeModal = function() { renderDropTableUI(); document.getElementById("forge-modal").style.display = "flex"; isUiOpen = true; };
window.closeForgeModal = function() { document.getElementById("forge-modal").style.display = "none"; isUiOpen = false; };
window.selectItemForBrush = function() {
  window.editorLootPreset = { icon: document.getElementById("ed-item-icon").value, name: document.getElementById("ed-item-name").value.trim() || "Трофей", type: document.getElementById("ed-item-type").value, val: Math.max(1, Number(document.getElementById("ed-item-val").value) || 20) };
  setEditorBrush("loot"); closeForgeModal();
};
window.addItemToDropTable = function() {
  window.serverDropTable.push({ icon: document.getElementById("ed-item-icon").value, name: document.getElementById("ed-item-name").value.trim() || "Трофей", type: document.getElementById("ed-item-type").value, val: Math.max(1, Number(document.getElementById("ed-item-val").value) || 20), chance: Math.max(1, Math.min(100, Number(document.getElementById("ed-item-chance").value) || 35)) });
  renderDropTableUI();
};
window.setEditorBrush = function(b) {
  window.editorBrush = b;
  const bar = document.getElementById("editor-toolbar");
  if (!bar) return;
  bar.querySelectorAll("button").forEach(el => {
    if (el.id && el.id.startsWith("br-")) {
      const sel = (el.id === "br-" + b);
      el.style.background = sel ? "#d4af37" : "#1c222b";
      el.style.color = sel ? "#111" : "#fff";
    }
  });
};

window.toggleEditorMode = function(state) {
  window.isEditorMode = state;
  const bar = document.getElementById("editor-toolbar");
  if (bar) bar.style.display = state ? "flex" : "none";
  if (state && typeof closeAllModals === "function") closeAllModals();
};

window.saveEditorMapToServer = function() {
  if (typeof window.validateEditorMap === "function") {
    const check = window.validateEditorMap(false);
    if (check && !check.ok) {
      const proceed = confirm("Проверка нашла " + check.issues.length + " замечаний. Всё равно сохранить карту?");
      if (!proceed) { window.validateEditorMap(true); return; }
    }
  }
  const payload = {
    id: window.currentMapId || "default",
    title: window.currentMapTitle || "Площадь фонтана",
    cols: MAP_COLS || 25,
    rows: MAP_ROWS || 25,
    scenery:window._lastMapData?.id===window.currentMapId?window._lastMapData.scenery:[],
    landmarks:window._lastMapData?.id===window.currentMapId?window._lastMapData.landmarks:[],regionIndex:window._lastMapData?.id===window.currentMapId?window._lastMapData.regionIndex:undefined,
    customBgUrl:window.currentMapCustomBgUrl||"", lighting:window.currentMapLighting||"day",
    interactives:window.worldInteractives||[],
    hideBg: Boolean(window.currentMapHideBg),
    spawn: window.HERO_SPAWN || { gx: 9, gy: 17 },
    walls: Array.from(window.customWalls || []),
    tiles: window.customTilesMap || {},
    decor: window.customDecorMap || {},
    over: window.customOverMap || {},
    portals: window.customPortals || [],
    dropTable: window.serverDropTable || [],
    mobs: enemies.map(e => ({
      skinId:e.skinId||"",customDrop:e.customDrop||[],id: e.id, gx: e.spawnGx ?? e.gx, gy: e.spawnGy ?? e.gy,
      hp: e.maxHp, dmg: Number(e.dmg) || 4, xp: Number(e.xp ?? 40), scale: Number(e.scale) || 1,
      aggroRadius: Number(e.aggroRadius ?? 6), patrolRadius: Number(e.patrolRadius) || 0, atkRange: Number(e.atkRange) || 1, critChance: Number(e.critChance ?? 5), speed: Number(e.speed) || 3.6,
      mobTag: e.mobTag || "", mobName: e.mobName || "", isBoss: Boolean(e.isBoss), respawnSec: Number(e.respawnSec) || 12,
      isNpc: Boolean(e.isNpc), npcData: e.npcData || null
    })),
    items: worldItems.filter(i => !i.collected).map(i => ({ gx: i.gx, gy: i.gy, icon: i.icon, name: i.name, type: i.type, val: i.val }))
  };
  if (socket && socket.readyState === WebSocket.OPEN) {
    let finished = false;
    const finish = function(ok, message) {
      if (finished) return;
      finished = true;
      socket.removeEventListener("message", onSaveResult);
      clearTimeout(saveTimer);
      if (typeof addChatLine === "function") addChatLine("", message, ok ? "#2ecc71" : "#ffb454");
    };
    const onSaveResult = function(ev) {
      let msg; try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.type === "adminAuthRequired") finish(false, "⛔ Сохранение отклонено: нужен вход администратора.");
      else if (msg.type === "mapsList" && msg.savedId === payload.id) finish(true, "✅ Сервер подтвердил сохранение карты «" + payload.title + "».");
    };
    socket.addEventListener("message", onSaveResult);
    const saveTimer = setTimeout(function() { finish(false, "⚠️ Сервер не подтвердил сохранение. Проверь соединение и права администратора."); }, 10000);
    try { socket.send(JSON.stringify({ type: "saveMap", enter:true, mapData: payload })); }
    catch (err) { finish(false, "❌ Не удалось отправить карту: " + (err && err.message ? err.message : "ошибка соединения")); }
  } else if (typeof addChatLine === "function") {
    addChatLine("", "❌ Нет соединения с сервером. Карта не отправлена.", "#ff7b72");
  }
};

window.handleEditorCanvasTap = function(e) {
  if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
  e.stopImmediatePropagation();
  const t = e.touches.item(0);
  const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
  const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
  const cgx = Math.floor(wx / TILE_SIZE);
  const cgy = Math.floor(wy / TILE_SIZE);
  if (cgx < 0 || cgx >= MAP_COLS || cgy < 0 || cgy >= MAP_ROWS) return;

  const key = cgx + "," + cgy;

  if (Array.isArray(enemies)) {
    const clickedMob = enemies.find(e => e && e.alive && !e.isNpc && e.gx === cgx && e.gy === cgy);
    if (clickedMob && window.editorBrush !== "erase") {
      if(window.openMobBuilderPro)return window.openMobBuilderPro(clickedMob);
      openCharSetup("enemy");
      document.getElementById("ed-editing-mob-id").value = clickedMob.id;
      document.getElementById("ed-mob-name").value = clickedMob.mobName || "Страж";
      document.getElementById("ed-mob-tag").value = clickedMob.mobTag || "";
      document.getElementById("ed-mob-hp").value = clickedMob.maxHp || clickedMob.hp || 70;
      document.getElementById("ed-mob-dmg").value = clickedMob.dmg || 4;
      document.getElementById("ed-mob-xp").value = clickedMob.xp || 40;
      document.getElementById("ed-mob-resp").value = clickedMob.respawnSec || 12;
      document.querySelectorAll("#ed-mob-aggro").forEach(el => el.value = clickedMob.aggroRadius || 6); document.querySelectorAll("#ed-mob-patrol").forEach(el => el.value = clickedMob.patrolRadius || 0);
      document.getElementById("ed-mob-range").value = clickedMob.atkRange || 1;
      document.getElementById("ed-mob-crit").value = clickedMob.critChance ?? 5;
      document.getElementById("ed-mob-speed").value = (clickedMob.speed && clickedMob.speed >= 0.1) ? clickedMob.speed : 3.8;
      document.getElementById("ed-char-scale").value = String(clickedMob.scale || 1);
      document.getElementById("ed-mob-boss").checked = Boolean(clickedMob.isBoss);
      if (typeof addChatLine === "function") addChatLine("", "✏️ Редактирование моба: " + (clickedMob.mobName || "Страж"), "#ffe58f");
      return;
    }
  }

  if (window.editorBrush === "move") {
    hero.gx = cgx; hero.gy = cgy; hero.x = cgx * TILE_SIZE; hero.y = cgy * TILE_SIZE;
    hero.targetGx = cgx; hero.targetGy = cgy; hero.nextGx = cgx; hero.nextGy = cgy;
    hero.path = []; hero.moving = false; hero.targetEnemy = null;
  } else if (window.editorBrush === "tile") {
    window.paintTileAtCell(cgx, cgy);
  } else if (window.editorBrush === "wall") {
    if (window.customWalls.has(key)) window.customWalls.delete(key);
    else window.customWalls.add(key);
  } else if (window.editorBrush === "mob" || window.editorBrush === "npc" || window.editorBrush === "merchant") {
    if (window.customWalls && window.customWalls.has(key)) {
      if (typeof addChatLine === "function") addChatLine("", "⚠️ Нельзя ставить персонажа внутрь стены!", "#ff7b72");
      return;
    }
    if (Array.isArray(enemies) && enemies.some(en => en && en.alive && en.gx === cgx && en.gy === cgy)) {
      if (typeof addChatLine === "function") addChatLine("", "⚠️ Эта клетка уже занята другим персонажем!", "#ff7b72");
      return;
    }
    window.spawnConfiguredCharacterAt(cgx, cgy);
  } else if (window.editorBrush === "loot") {
    worldItems.push(Object.assign({ gx: cgx, gy: cgy, collected: false }, window.editorLootPreset));
  } else if (window.editorBrush === "portal") {
    window.customPortals = window.customPortals.filter(p => !(p.gx === cgx && p.gy === cgy));
    window.customPortals.push(Object.assign({ gx: cgx, gy: cgy }, window.editorPortalPreset));
  } else if (window.editorBrush === "spawn") {
    if (window.customWalls && window.customWalls.has(key)) {
      if (typeof addChatLine === "function") addChatLine("", "⚠️ Нельзя ставить Алтарь в стену!", "#ff7b72");
      return;
    }
    window.HERO_SPAWN = { gx: cgx, gy: cgy };
    if (typeof addChatLine === "function") addChatLine("", "⛩️ Точка Алтаря перенесена на (" + cgx + ", " + cgy + ")", "#ffe58f");
  } else if (window.editorBrush === "erase") {
    delete window.customTilesMap[key];
    delete window.customDecorMap[key]; delete window.customOverMap[key]; window.customWalls.delete(key); window._mapCacheDirty = true;
    for (let i = enemies.length - 1; i >= 0; i--) { if (cgx === enemies[i].gx && cgy === enemies[i].gy) enemies.splice(i, 1); }
    for (let i = worldItems.length - 1; i >= 0; i--) { if (worldItems[i].gx === cgx && worldItems[i].gy === cgy) worldItems.splice(i, 1); }
    window.customPortals = window.customPortals.filter(p => !(p.gx === cgx && p.gy === cgy));
  }
};

if (!window._editorTouchBound) {
  window._editorTouchBound = true;
  canvas.addEventListener("touchstart", function(e) { if (window.handleEditorCanvasTap) window.handleEditorCanvasTap(e); }, true);
}

if (!window._adminBtnWatcher) {
  window._adminBtnWatcher = setInterval(function() {
    if (document.getElementById("admin-open-btn")) return;
    const btns = Array.from(document.querySelectorAll("button"));
    const backBtn = btns.find(b => b.textContent && b.textContent.includes("Назад в меню"));
    if (!backBtn || !backBtn.parentElement) return;
    const ab = document.createElement("button");
    ab.id = "admin-open-btn"; ab.type = "button"; ab.innerText = "👑 Панель разработчика";
    ab.style.cssText = "width:100%;padding:8px;margin-top:8px;background:linear-gradient(180deg,#8e44ad,#6c3483);border:1px solid #d4af37;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;cursor:pointer;";
    ab.onclick = function() {
      if (typeof socket === "undefined" || !socket || socket.readyState !== WebSocket.OPEN) {
        alert("Нет соединения с сервером.");
        return;
      }
      const password = prompt("Введите пароль администратора:");
      if (!password) return;
      const onResult = function(ev) {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (msg.type !== "adminAuthResult") return;
        socket.removeEventListener("message", onResult);
        if (msg.ok) {
          toggleEditorMode(true);
          alert("Вход администратора выполнен.");
        } else {
          alert(msg.message || "Доступ запрещён.");
        }
      };
      socket.addEventListener("message", onResult);
      socket.send(JSON.stringify({ type: "adminAuth", password: password }));
    };
    backBtn.parentElement.insertBefore(ab, backBtn);
  }, 600);
}
if (window._lastMapData) window.applyMapData(window._lastMapData);

if (!window._mobZonesRenderHookedV1) {
  window._mobZonesRenderHookedV1 = true;
  const origDrawObsForZones = window.drawAllObstacles;
  window.drawAllObstacles = function() {
    if (typeof origDrawObsForZones === "function") origDrawObsForZones();
    if (window.isEditorMode && Array.isArray(enemies)) {
      ctx.save();
      const rawStroke = ctx._rawStrokeRect || ctx.strokeRect.bind(ctx);
      enemies.forEach(en => {
        if (!en || !en.alive || en.isNpc) return;
        const sgx = (typeof en.spawnGx === "number") ? en.spawnGx : en.gx;
        const sgy = (typeof en.spawnGy === "number") ? en.spawnGy : en.gy;
        const agr = Number(en.aggroRadius) || 6;
        const pat = Number(en.patrolRadius) || 0;

        if (agr > 0) {
          const ax = OX + (en.gx - agr) * TILE_SIZE;
          const ay = OY + (en.gy - agr) * TILE_SIZE;
          const aw = (agr * 2 + 1) * TILE_SIZE;
          ctx.fillStyle = "rgba(255, 77, 79, 0.06)";
          ctx.fillRect(ax, ay, aw, aw);
          ctx.strokeStyle = "rgba(255, 77, 79, 0.55)";
          ctx.lineWidth = 1.5;
          rawStroke(ax, ay, aw, aw);
        }

        if (pat > 0) {
          const px = OX + (sgx - pat) * TILE_SIZE;
          const py = OY + (sgy - pat) * TILE_SIZE;
          const pw = (pat * 2 + 1) * TILE_SIZE;
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = "rgba(255, 215, 0, 0.85)";
          ctx.lineWidth = 1.5;
          rawStroke(px, py, pw, pw);
          ctx.setLineDash([]);
        }
      });
      ctx.restore();
    }
  };
}

// === РАСШИРЕНИЕ РЕДАКТОРА НАВЫКОВ: ВКЛАДКИ ВОИН / МАГ ===
(function() {
  window._skillsEditClassTab = window._skillsEditClassTab || "warrior";
  window.defaultMageSkillsCfg = {
    s1: { icon: "🔥", label: "Огонь", mult: 2.4, cd: 4.5, radius: 4 },
    s2: { icon: "⛓️", label: "Оковы", mult: 3.5, cd: 9, radius: 3 },
    s3: { icon: "💚", label: "Лечение", mult: 0.35, cd: 10, radius: 1 },
    s4: { icon: "🧪", label: "Зелье", mult: 1.0, cd: 4, radius: 1 }
  };

  window.switchSkillsEditorTab = function(cls) {
    window._skillsEditClassTab = (cls === "mage") ? "mage" : "warrior";
    const bW = document.getElementById("sk-tab-warrior");
    const bM = document.getElementById("sk-tab-mage");
    if (bW) { bW.style.background = window._skillsEditClassTab === "warrior" ? "#d4af37" : "#1c222b"; bW.style.color = window._skillsEditClassTab === "warrior" ? "#111" : "#fff"; }
    if (bM) { bM.style.background = window._skillsEditClassTab === "mage" ? "#38bdf8" : "#1c222b"; bM.style.color = window._skillsEditClassTab === "mage" ? "#111" : "#fff"; }
    window.renderSkillsEditorRows();
  };

  const origRenderRows = window.renderSkillsEditorRows;
  window.renderSkillsEditorRows = function() {
    const modal = document.getElementById("skills-editor-modal");
    if (modal && !document.getElementById("sk-class-tabs-row")) {
      const tabs = document.createElement("div");
      tabs.id = "sk-class-tabs-row";
      tabs.style.cssText = "display:flex;gap:5px;margin-bottom:5px;";
      tabs.innerHTML =
        "<button type='button' id='sk-tab-warrior' onclick=\"window.switchSkillsEditorTab('warrior')\" style='flex:1;padding:4px;border-radius:5px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:11px;'>⚔️ Воин</button>" +
        "<button type='button' id='sk-tab-mage' onclick=\"window.switchSkillsEditorTab('mage')\" style='flex:1;padding:4px;border-radius:5px;border:1px solid #38bdf8;background:#1c222b;color:#fff;font-weight:bold;font-size:11px;'>🔮 Маг</button>";
      const rowsEl = document.getElementById("ed-skills-rows");
      if (rowsEl && rowsEl.parentElement) rowsEl.parentElement.insertBefore(tabs, rowsEl);
    }

    if (window._skillsEditClassTab !== "mage") {
      return origRenderRows();
    }

    const box = document.getElementById("ed-skills-rows");
    if (!box) return;
    const savedMage = (window.activeSkillsConfig && window.activeSkillsConfig.mage) ? window.activeSkillsConfig.mage : {};
    const cfg = Object.assign({}, window.defaultMageSkillsCfg, savedMage);
    const meta = [
      { key: "s1", desc: "Слот 1 (🔥 Огненный шар — множ. урона и дальность)" },
      { key: "s2", desc: "Слот 2 (⛓️ Оковы — Сила = длит. сек, Рад = клетки)" },
      { key: "s3", desc: "Слот 3 (💚 Лечение — Сила = доля от макс. HP, напр. 0.35)" },
      { key: "s4", desc: "Слот 4 (🧪 Зелье — множ. лечения)" }
    ];
    box.innerHTML = meta.map(m => {
      const s = cfg[m.key] || window.defaultMageSkillsCfg[m.key];
      return "<div style='background:#0d1117;border:1px solid #1e3a5f;border-radius:6px;padding:5px;'>" +
        "<div style='font-size:10px;color:#7dd3fc;margin-bottom:3px;'>" + m.desc + "</div>" +
        "<div style='display:flex;gap:3px;align-items:center;'>" +
          "<input id='sk-ic-" + m.key + "' type='text' value='" + s.icon + "' style='width:28px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;text-align:center;'>" +
          "<input id='sk-lb-" + m.key + "' type='text' value='" + s.label + "' style='flex:1;min-width:0;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;'>" +
          "<label style='font-size:10px;'>Сила:<input id='sk-ml-" + m.key + "' type='number' step='0.05' value='" + s.mult + "' style='width:44px;padding:3px;background:#161b22;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;'></label>" +
          "<label style='font-size:10px;'>КД(с):<input id='sk-cd-" + m.key + "' type='number' step='0.5' value='" + s.cd + "' style='width:38px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
          "<label style='font-size:10px;'>Рад/Сек:<input id='sk-rd-" + m.key + "' type='number' value='" + s.radius + "' style='width:34px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
        "</div>" +
      "</div>";
    }).join("");
  };

  const origSaveSkills = window.saveEditorSkillsConfig;
  window.saveEditorSkillsConfig = function() {
    if (window._skillsEditClassTab !== "mage") {
      const prevMage = (window.activeSkillsConfig && window.activeSkillsConfig.mage) ? window.activeSkillsConfig.mage : null;
      origSaveSkills();
      if (prevMage && window.activeSkillsConfig) {
        window.activeSkillsConfig.mage = prevMage;
        try { localStorage.setItem("rpg_skills_cfg", JSON.stringify(window.activeSkillsConfig)); } catch (e) {}
        if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: "saveSkillsConfig", config: window.activeSkillsConfig }));
        }
      }
      return;
    }

    const baseCfg = Object.assign({}, window.defaultSkillsCfg, window.activeSkillsConfig || {});
    const mageCfg = {};
    ["s1", "s2", "s3", "s4"].forEach(k => {
      const icEls = document.querySelectorAll("#sk-ic-" + k);
      const ic = icEls.length ? icEls[icEls.length - 1].value.trim() : "🔥";
      const lbEls = document.querySelectorAll("#sk-lb-" + k);
      const lb = lbEls.length ? lbEls[lbEls.length - 1].value.trim() : "Навык";
      const mlEls = document.querySelectorAll("#sk-ml-" + k);
      const ml = mlEls.length ? Number(mlEls[mlEls.length - 1].value) : 1;
      const cdEls = document.querySelectorAll("#sk-cd-" + k);
      const cd = cdEls.length ? Number(cdEls[cdEls.length - 1].value) : 5;
      const rdEls = document.querySelectorAll("#sk-rd-" + k);
      const rd = rdEls.length ? Number(rdEls[rdEls.length - 1].value) : 3;

      mageCfg[k] = {
        icon: ic || "🔥",
        label: lb || "Навык",
        mult: Math.max(0.05, ml || 1),
        cd: Math.max(0.5, cd || 5),
        radius: Math.max(1, rd || 3)
      };
    });
    baseCfg.mage = mageCfg;
    window.activeSkillsConfig = baseCfg;
    try { localStorage.setItem("rpg_skills_cfg", JSON.stringify(baseCfg)); } catch (e) {}
    if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: "saveSkillsConfig", config: baseCfg }));
    }
    const modal = document.getElementById("skills-editor-modal");
    if (modal) modal.style.display = "none";
    if (typeof window.renderSkillsBottomBar === "function") window.renderSkillsBottomBar();
    if (typeof addChatLine === "function") addChatLine("", "🔮 Параметры заклинаний Мага сохранены!", "#38bdf8");
  };
})();

if (!window._packLinkRenderHookedV1) {
  window._packLinkRenderHookedV1 = true;
  const prevDrawZonesFn = window.drawAllObstacles;
  window.drawAllObstacles = function() {
    if (typeof prevDrawZonesFn === "function") prevDrawZonesFn();
    if (window.isEditorMode && Array.isArray(enemies) && typeof ctx !== "undefined") {
      const byTag = {};
      enemies.forEach(en => {
        if (!en || !en.alive || en.isNpc || !en.mobTag) return;
        const k = String(en.mobTag).trim().toLowerCase();
        if (!k) return;
        if (!byTag[k]) byTag[k] = [];
        byTag[k].push(en);
      });

      ctx.save();
      ctx.strokeStyle = "rgba(255, 165, 0, 0.78)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      Object.keys(byTag).forEach(tag => {
        const pack = byTag[tag];
        if (pack.length < 2) return;
        for (let i = 0; i < pack.length - 1; i++) {
          const a = pack[i];
          const b = pack[i + 1];
          ctx.beginPath();
          ctx.moveTo(OX + a.gx * TILE_SIZE + TILE_SIZE / 2, OY + a.gy * TILE_SIZE + TILE_SIZE / 2);
          ctx.lineTo(OX + b.gx * TILE_SIZE + TILE_SIZE / 2, OY + b.gy * TILE_SIZE + TILE_SIZE / 2);
          ctx.stroke();
        }
      });
      ctx.setLineDash([]);
      ctx.restore();
    }
  };
}


// === ГАРАНТИРОВАННАЯ ПОДСВЕТКА НЕПРОХОДИМЫХ ЗОН НА ВСЕХ КАРТАХ В РЕДАКТОРЕ ===
if (!window._guaranteedWallsHighlightV2) {
  window._guaranteedWallsHighlightV2 = true;
  const origDrawCached = ctx.drawImage.bind(ctx);
  ctx.drawImage = function(img, ...args) {
    origDrawCached(img, ...args);
    if (window.isEditorMode && img && img === window._cachedMapCanvas) {
      const cols = typeof MAP_COLS !== "undefined" ? MAP_COLS : 25;
      const rows = typeof MAP_ROWS !== "undefined" ? MAP_ROWS : 25;
      const rawStroke = ctx._rawStrokeRect || ctx.strokeRect.bind(ctx);
      ctx.save();
      for (let gy = 0; gy < rows; gy++) {
        for (let gx = 0; gx < cols; gx++) {
          const k = gx + "," + gy;
          const isSolid = (window.customWalls && window.customWalls.has(k)) ||
            (window.customTilesMap && window.customTilesMap[k] && window.customTilesMap[k].solid) ||
            (window.customDecorMap && window.customDecorMap[k] && window.customDecorMap[k].solid);
          if (!isSolid) continue;
          const rx = OX + gx * TILE_SIZE + 2;
          const ry = OY + gy * TILE_SIZE + 2;
          const rw = TILE_SIZE - 4;
          ctx.fillStyle = "rgba(239, 68, 68, 0.36)";
          ctx.fillRect(rx, ry, rw, rw);
          ctx.strokeStyle = "#ff4d4f";
          ctx.lineWidth = 1.5;
          rawStroke(rx, ry, rw, rw);
        }
      }
      ctx.restore();
    }
  };
}
