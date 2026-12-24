"use strict";
(function() {
  if (window.__SHEET_ANIM_ADDON_V2__) return;
  window.__SHEET_ANIM_ADDON_V2__ = true;

  window._sheetAnimCache = window._sheetAnimCache || {};

  window.getParsedSheetPack = function(sheetObj) {
    if (!sheetObj || !sheetObj.imgUrl) return null;
    const ox = Math.max(0, Number(sheetObj.offX) || 0);
    const oy = Math.max(0, Number(sheetObj.offY) || 0);
    const cols = Math.max(1, Number(sheetObj.cols) || 16);
    const rows = Math.max(1, Number(sheetObj.rows) || 6);
    const key = [sheetObj.id, cols, rows, ox, oy, sheetObj.removeBg ? 1 : 0].join("|");
    if (window._sheetAnimCache[key]) return window._sheetAnimCache[key];

    const base = typeof window.getItemServerBase === "function" ? window.getItemServerBase() : location.origin;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const entry = { ready: false, frames: [], fw: 0, fh: 0, img };
    window._sheetAnimCache[key] = entry;

    img.onload = function() {
      const usableW = Math.max(16, img.naturalWidth - ox);
      const usableH = Math.max(16, img.naturalHeight - oy);
      const fw = Math.floor(usableW / cols);
      const fh = Math.floor(usableH / rows);
      entry.fw = fw; entry.fh = fh;
      if (fw < 4 || fh < 4) return;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cv = document.createElement("canvas");
          cv.width = fw; cv.height = fh;
          const g = cv.getContext("2d");
          g.imageSmoothingEnabled = false;
          g.drawImage(img, ox + c * fw, oy + r * fh, fw, fh, 0, 0, fw, fh);
          if (sheetObj.removeBg) {
            try {
              const idata = g.getImageData(0, 0, fw, fh);
              const d = idata.data;
              const tr = d[0], tg = d[1], tb = d[2];
              for (let i = 0; i < d.length; i += 4) {
                const dist = Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb);
                const isWhite = (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235);
                if (dist < 55 || isWhite) {
                  d[i + 3] = 0;
                } else if (dist < 85) {
                  d[i + 3] = Math.round(((dist - 55) / 30) * d[i + 3]);
                }
              }
              g.putImageData(idata, 0, 0);
            } catch (e) {}
          }
          entry.frames.push(cv);
        }
      }
      entry.ready = true;
    };
    img.src = sheetObj.imgUrl.startsWith("http") ? sheetObj.imgUrl : (base + sheetObj.imgUrl);
    return entry;
  };

  window.renderAdvancedSheetCharacter = function(g, sheetObj, rootX, rootY, stateMode, dir, flipX, timeMs, extraScale) {
    const pack = window.getParsedSheetPack(sheetObj);
    if (!pack || !pack.ready || !pack.frames.length) return false;

    const cols = Math.max(1, Number(sheetObj.cols) || 16);
    const rows = Math.max(1, Number(sheetObj.rows) || 6);
    const mode = sheetObj.sheetMode || "set8x2";
    const t = (timeMs || Date.now()) / 1000;

    const walkFps = Math.max(1, Math.min(30, Number(sheetObj.fps) || 6));
    const atkFps = Math.max(1, Math.min(30, Number(sheetObj.atkFps) || 8));
    const curFps = (stateMode === "attack") ? atkFps : (stateMode === "idle" ? Math.max(2, Math.round(walkFps * 0.6)) : walkFps);

    let targetRow = 0;
    let colOffset = 0;
    let framesPerAnim = cols;
    let mirror = Boolean(flipX);

    if (mode === "block6x6") {
      // Строки 6x6 блока: 0=Покой, 1=Ходьба, 2=Бег, 3=Атака, 4=Урон, 5=Смерть
      const rowMap = { idle: 0, walk: 1, run: 2, attack: 3, hurt: 4, death: 5 };
      targetRow = Math.min(rows - 1, rowMap[stateMode] !== undefined ? rowMap[stateMode] : 0);
      framesPerAnim = cols;
      colOffset = 0;
    } else if (mode === "set8x2") {
      // Строки: 0=Ходьба, 1=Бег, 2=Атака, 3=Урон, 4=Смерть, 5=Покой
      const rowMap = { walk: 0, run: 1, attack: 2, hurt: 3, death: 4, idle: 5 };
      targetRow = Math.min(rows - 1, rowMap[stateMode] !== undefined ? rowMap[stateMode] : 5);
      // Столбцы: 8 направлений × 2 кадра (0:Юг, 1:ЮЗ, 2:Запад, 3:СЗ, 4:Север, 5:СВ, 6:Восток, 7:ЮВ)
      const d = Math.max(0, Math.min(7, Number(dir) || 0));
      framesPerAnim = Math.max(1, Math.floor(cols / 8));
      colOffset = d * framesPerAnim;
      mirror = false; // Все 8 направлений уже нарисованы на листе!
    } else if (mode === "states3") {
      if (stateMode === "attack") targetRow = Math.min(rows - 1, Number(sheetObj.rowAtk) || 2);
      else if (stateMode === "walk" || stateMode === "run") targetRow = Math.min(rows - 1, Number(sheetObj.rowWalk) || 1);
      else targetRow = Math.min(rows - 1, Number(sheetObj.rowIdle) || 0);
    } else if (mode === "dir8") {
      const d = Number(dir) || 0;
      const dirTable = [
        { base: 0, flip: false }, { base: 1, flip: false }, { base: 2, flip: false }, { base: 3, flip: false },
        { base: 4, flip: false }, { base: 3, flip: true }, { base: 2, flip: true }, { base: 1, flip: true }
      ];
      const cfg = dirTable[d] || dirTable[0];
      mirror = cfg.flip;
      targetRow = Math.min(rows - 1, ((stateMode === "attack") ? 5 : 0) + cfg.base);
    } else {
      const flatIdx = Math.floor(t * curFps) % pack.frames.length;
      const cv = pack.frames[flatIdx];
      const sc = (Number(sheetObj.scale) || 1) * (Number(extraScale) || 1);
      g.save(); g.translate(rootX, rootY); if (mirror) g.scale(-1, 1);
      g.drawImage(cv, -(cv.width * sc) / 2, -(cv.height * sc), cv.width * sc, cv.height * sc);
      g.restore();
      return true;
    }

    const frameInSeq = Math.floor(t * curFps) % framesPerAnim;
    const flat = Math.min(pack.frames.length - 1, targetRow * cols + colOffset + frameInSeq);
    const cv = pack.frames[flat];
    if (!cv) return false;
    const sc = (Number(sheetObj.scale) || 1) * (Number(extraScale) || 1);
    g.save(); g.translate(rootX, rootY); if (mirror) g.scale(-1, 1);
    g.drawImage(cv, -(cv.width * sc) / 2, -(cv.height * sc), cv.width * sc, cv.height * sc);
    g.restore();
    return true;
  };

  // Поддержка анимации получения урона (hurt) и смерти (death) для sheet_ мобов в мире
  const prevDrawSheetWorld = window.drawChar;
  window.drawChar = function(c) {
    if (c && (c.isEnemy || c.isNpc) && c.skinId && String(c.skinId).startsWith("sheet_") && typeof ctx !== "undefined") {
      const sheetObj = (window.customSkeletonAnims || []).find(s => s && s.id === c.skinId);
      if (sheetObj) {
        if (typeof c._prevSheetHp === "number" && c.hp < c._prevSheetHp && c.hp > 0) {
          c._hurtAnimUntil = Date.now() + 450;
        }
        c._prevSheetHp = c.hp;

        let stMode = "idle";
        if (!c.alive || c.hp <= 0) stMode = "death";
        else if ((c._hurtAnimUntil || 0) > Date.now()) stMode = "hurt";
        else if (c.isAttacking) stMode = "attack";
        else if (c.moving) stMode = "walk";

        if (window.renderAdvancedSheetCharacter(ctx, sheetObj, c.x + OX + TILE_SIZE / 2, c.y + OY + TILE_SIZE, stMode, c.dir || 0, Boolean(c.lastFlip), Date.now(), c.scale || 1)) {
          if (c.isEnemy && !c.isNpc && c.alive) {
            const bx = c.x + OX + TILE_SIZE / 2 - 20, by = c.y + OY - 12;
            ctx.fillStyle = "rgba(0,0,0,0.7)"; ctx.fillRect(bx - 1, by - 1, 42, 7);
            ctx.fillStyle = c.isBoss ? "#ffae00" : "#e74c3c"; ctx.fillRect(bx, by, 40 * Math.max(0, c.hp / c.maxHp), 5);
            if (c.mobName) {
              ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 3;
              ctx.strokeStyle = "rgba(0,0,0,0.9)"; ctx.strokeText((c.isBoss ? "👑 " : "") + c.mobName, c.x + OX + TILE_SIZE / 2, by - 3);
              ctx.fillStyle = c.isBoss ? "#ffe58f" : "#ffccc7"; ctx.fillText((c.isBoss ? "👑 " : "") + c.mobName, c.x + OX + TILE_SIZE / 2, by - 3);
            }
          }
          return;
        }
      }
    }
    if (typeof prevDrawSheetWorld === "function") return prevDrawSheetWorld(c);
  };

  const prevRefMb2 = window.refreshMobBuilderDropdowns;
  window.refreshMobBuilderDropdowns = function() {
    if (typeof prevRefMb2 === "function") prevRefMb2();
    const skSel = document.getElementById("mb-skin-sel");
    if (skSel && Array.isArray(window.customSkeletonAnims)) {
      const sheets = window.customSkeletonAnims.filter(s => s && String(s.id).startsWith("sheet_"));
      if (sheets.length) {
        skSel.innerHTML += sheets.map(s => '<option value="' + s.id + '">🎞️ Сет: ' + s.name + '</option>').join("");
        skSel.value = window.selectedMobSkinId || "";
      }
    }
  };

  // Ручной покадровый рендер (когда пользователь сам отобрал кадры {x,y,w,h} для каждого состояния)
  window._manualFrameCanvasCache = window._manualFrameCanvasCache || {};
  function getManualCropCanvas(imgUrl, rect, removeBg) {
    const key = [imgUrl, rect.x, rect.y, rect.w, rect.h, removeBg ? 1 : 0].join("|");
    if (window._manualFrameCanvasCache[key]) return window._manualFrameCanvasCache[key];
    const base = typeof window.getItemServerBase === "function" ? window.getItemServerBase() : location.origin;
    const fullSrc = imgUrl.startsWith("http") ? imgUrl : (base + imgUrl);
    let img = window._manualFrameCanvasCache["img:" + fullSrc];
    if (!img) {
      img = new Image(); img.crossOrigin = "anonymous"; img.src = fullSrc;
      window._manualFrameCanvasCache["img:" + fullSrc] = img;
    }
    if (!img.complete || img.naturalWidth === 0) return null;

    const cv = document.createElement("canvas");
    cv.width = Math.max(4, rect.w); cv.height = Math.max(4, rect.h);
    const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
    g.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, cv.width, cv.height);
    if (removeBg) {
      try {
        const idata = g.getImageData(0, 0, cv.width, cv.height);
        const d = idata.data;
        const tr = d[0], tg = d[1], tb = d[2];
        for (let i = 0; i < d.length; i += 4) {
          const dist = Math.abs(d[i] - tr) + Math.abs(d[i + 1] - tg) + Math.abs(d[i + 2] - tb);
          if (dist < 55 || (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235)) d[i + 3] = 0;
        }
        g.putImageData(idata, 0, 0);
      } catch (e) {}
    }
    window._manualFrameCanvasCache[key] = cv;
    return cv;
  }

  const prevRenderAdv = window.renderAdvancedSheetCharacter;
  window.renderAdvancedSheetCharacter = function(g, sheetObj, rootX, rootY, stateMode, dir, flipX, timeMs, extraScale) {
    if (sheetObj && sheetObj.sheetMode === "manual" && sheetObj.clips) {
      const clips = sheetObj.clips;
      const d = Number(dir) || 0;
      const dirMap = [
        { k: "down", flip: false },
        { k: "down_left", flip: false },
        { k: "left", flip: false },
        { k: "up_left", flip: false },
        { k: "up", flip: false },
        { k: "up_left", flip: true },
        { k: "left", flip: true },
        { k: "down_left", flip: true }
      ];
      const dCfg = dirMap[d] || dirMap[0];
      const stData = clips[stateMode] || clips.idle || clips.walk;
      let list = [];
      let useFlip = Boolean(flipX);

      if (Array.isArray(stData)) {
        list = stData;
      } else if (stData && typeof stData === "object") {
        if (Array.isArray(stData[dCfg.k]) && stData[dCfg.k].length > 0) {
          list = stData[dCfg.k];
          useFlip = dCfg.flip;
        } else if (Array.isArray(stData.down) && stData.down.length > 0) {
          list = stData.down;
          useFlip = Boolean(flipX);
        } else {
          const anyDir = Object.values(stData).find(arr => Array.isArray(arr) && arr.length > 0);
          if (anyDir) list = anyDir;
        }
      }

      if (!list.length) return false;
      const t = (timeMs || Date.now()) / 1000;
      const fps = (stateMode === "attack") ? (Number(sheetObj.atkFps) || 8) : (Number(sheetObj.fps) || 6);
      const idx = Math.floor(t * fps) % list.length;
      const cv = getManualCropCanvas(sheetObj.imgUrl, list[idx], sheetObj.removeBg !== false);
      if (!cv) return false;
      const sc = (Number(sheetObj.scale) || 1) * (Number(extraScale) || 1);
      g.save(); g.translate(rootX, rootY); if (useFlip) g.scale(-1, 1);
      g.drawImage(cv, -(cv.width * sc) / 2, -(cv.height * sc), cv.width * sc, cv.height * sc);
      g.restore();
      return true;
    }
    return prevRenderAdv(g, sheetObj, rootX, rootY, stateMode, dir, flipX, timeMs, extraScale);
  };

})();
