"use strict";
(function() {
  if (window.__ANIMATION_STUDIO_V1__) return;
  window.__ANIMATION_STUDIO_V1__ = true;

  window.customSkeletonAnims = window.customSkeletonAnims || [];
  window._skelSpriteCache = window._skelSpriteCache || {};
  window._studioPreviewState = "idle"; // "idle" | "walk" | "attack"

  // 1. Встроенные детали костей (если не загружены свои картинки)
  const DEFAULT_PARTS = {
    body: { label: "Торс", color: "#3b82f6", w: 20, h: 24, ox: 0, oy: -22 },
    head: { label: "Голова", color: "#fed7aa", w: 18, h: 18, ox: 0, oy: -40 },
    weapon: { label: "Оружие/Коготь", color: "#fbbf24", w: 8, h: 28, ox: 12, oy: -24 },
    shield: { label: "Вторая рука/Щит", color: "#94a3b8", w: 12, h: 16, ox: -12, oy: -22 },
    legs: { label: "Ноги/Лапы", color: "#1e293b", w: 16, h: 14, ox: 0, oy: -10 }
  };

  window.createDefaultSkeleton = function(name, presetType) {
    const presets = {
      warrior: { breath: 2, walkSwing: 22, walkSpeed: 1.0, atkWindup: -65, atkStrike: 75, atkSpeed: 1.0, wingMode: false },
      beast:   { breath: 3, walkSwing: 32, walkSpeed: 1.35, atkWindup: -35, atkStrike: 55, atkSpeed: 1.3, wingMode: false },
      flyer:   { breath: 5, walkSwing: 12, walkSpeed: 1.1, atkWindup: -50, atkStrike: 60, atkSpeed: 1.1, wingMode: true },
      mage:    { breath: 2, walkSwing: 14, walkSpeed: 0.9, atkWindup: -80, atkStrike: 30, atkSpeed: 0.9, wingMode: false }
    };
    const p = presets[presetType] || presets.warrior;
    return {
      id: "skel_" + Date.now(),
      name: name || "Новый скелет",
      preset: presetType || "warrior",
      scale: 1.0,
      parts: {
        body:   { imgUrl: "", pivX: 0.5, pivY: 0.5, offX: 0,   offY: -24, deg: 0 },
        head:   { imgUrl: "", pivX: 0.5, pivY: 0.85, offX: 0,  offY: -36, deg: 0 },
        weapon: { imgUrl: "", pivX: 0.5, pivY: 0.85, offX: 11, offY: -24, deg: -25 },
        shield: { imgUrl: "", pivX: 0.5, pivY: 0.5, offX: -11, offY: -22, deg: 0 },
        legs:   { imgUrl: "", pivX: 0.5, pivY: 0.2, offX: 0,   offY: -12, deg: 0 }
      },
      anim: p
    };
  };

  function getCleanPartCanvas(imgUrl) {
    if (!imgUrl) return null;
    if (window._skelSpriteCache[imgUrl]) return window._skelSpriteCache[imgUrl];
    const base = typeof window.getItemServerBase === "function" ? window.getItemServerBase() : location.origin;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const entry = { ready: false, cv: null };
    window._skelSpriteCache[imgUrl] = entry;
    img.onload = function() {
      const w = img.naturalWidth || 32, h = img.naturalHeight || 32;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, w, h);
      try {
        const idata = g.getImageData(0, 0, w, h);
        const d = idata.data;
        const tr = d[0], tg = d[1], tb = d[2];
        for (let i = 0; i < d.length; i += 4) {
          if ((Math.abs(d[i] - tr) < 28 && Math.abs(d[i + 1] - tg) < 28 && Math.abs(d[i + 2] - tb) < 28) || (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240)) {
            d[i + 3] = 0;
          }
        }
        g.putImageData(idata, 0, 0);
      } catch (e) {}
      entry.cv = c;
      entry.ready = true;
    };
    img.src = imgUrl.startsWith("http") ? imgUrl : (base + imgUrl);
    return entry;
  }

  // 2. Рендер скелетного персонажа в реальном времени (Покой / Ходьба / Атака)
  window.renderSkeletonCharacter = function(g, skel, rootX, rootY, stateMode, flipX, timeMs, extraScale) {
    if (!skel || !skel.parts) return;
    const a = skel.anim || { breath: 2, walkSwing: 22, walkSpeed: 1, atkWindup: -65, atkStrike: 75, atkSpeed: 1 };
    const sc = (Number(skel.scale) || 1) * (Number(extraScale) || 1);
    const t = (timeMs || Date.now()) / 1000;

    let bodyBob = Math.sin(t * 3.5) * (Number(a.breath) || 2);
    let headDeg = Math.sin(t * 2.5) * 4;
    let wpnDeg = Math.sin(t * 3.5) * 5;
    let shdDeg = -Math.sin(t * 3.5) * 4;
    let legSwing = 0;
    let bodyTilt = 0;

    if (stateMode === "walk") {
      const ws = t * 9 * (Number(a.walkSpeed) || 1);
      bodyBob = Math.abs(Math.sin(ws)) * -3.5;
      legSwing = Math.sin(ws) * (Number(a.walkSwing) || 22);
      wpnDeg = -legSwing * 0.85;
      shdDeg = legSwing * 0.75;
      bodyTilt = 6;
    } else if (stateMode === "attack") {
      const cycle = ((t * 1.9 * (Number(a.atkSpeed) || 1)) % 1);
      if (cycle < 0.35) {
        const k = cycle / 0.35;
        wpnDeg = (Number(a.atkWindup) || -65) * k;
        bodyTilt = -8 * k;
      } else if (cycle < 0.65) {
        const k = (cycle - 0.35) / 0.30;
        wpnDeg = (Number(a.atkWindup) || -65) + ((Number(a.atkStrike) || 75) - (Number(a.atkWindup) || -65)) * k;
        bodyTilt = 10 * k;
      } else {
        const k = 1 - (cycle - 0.65) / 0.35;
        wpnDeg = (Number(a.atkStrike) || 75) * k;
        bodyTilt = 10 * k;
      }
    }

    if (a.wingMode) {
      shdDeg = Math.sin(t * 11) * 38;
      bodyBob += Math.sin(t * 5.5) * 3;
    }

    g.save();
    g.translate(rootX, rootY);
    if (flipX) g.scale(-1, 1);
    g.scale(sc, sc);

    // Тень под ногами
    g.fillStyle = "rgba(0,0,0,0.38)";
    g.beginPath(); g.ellipse(0, -2, 15, 5, 0, 0, Math.PI * 2); g.fill();

    const drawBone = (key, addDeg, addY) => {
      const pt = skel.parts[key];
      const def = DEFAULT_PARTS[key];
      if (!pt || !def) return;
      g.save();
      g.translate(Number(pt.offX) || 0, (Number(pt.offY) || 0) + addY);
      g.rotate(((Number(pt.deg) || 0) + addDeg) * Math.PI / 180);

      const spr = pt.imgUrl ? getCleanPartCanvas(pt.imgUrl) : null;
      if (spr && spr.ready && spr.cv) {
        const bSc = Number(pt.scale) || 1; const w = spr.cv.width * bSc, h = spr.cv.height * bSc;
        g.drawImage(spr.cv, -w * (pt.pivX ?? 0.5), -h * (pt.pivY ?? 0.5), w, h);
      } else {
        g.fillStyle = def.color;
        const bSc = Number(pt.scale) || 1; g.fillRect((-def.w * bSc) / 2, (-def.h * bSc) / 2, def.w * bSc, def.h * bSc);
        g.strokeStyle = "#0f172a"; g.lineWidth = 1.5;
        g.strokeRect(-def.w / 2, -def.h / 2, def.w, def.h);
      }
      g.restore();
    };

    // Порядок слоёв костей: Дальняя рука -> Ноги -> Торс -> Голова -> Оружие
    drawBone("shield", shdDeg, bodyBob);
    drawBone("legs", legSwing, 0);
    drawBone("body", bodyTilt, bodyBob);
    drawBone("head", headDeg + bodyTilt * 0.5, bodyBob * 1.1);
    drawBone("weapon", wpnDeg, bodyBob);

    g.restore();
  };

  // 3. Отрисовка скелетного персонажа в мире
  const prevDrawCharSkel = window.drawChar;
  window.drawChar = function(c) {
    if (c && (c.isEnemy || c.isNpc) && c.skinId && String(c.skinId).startsWith("skel_") && typeof ctx !== "undefined") {
      const skel = (window.customSkeletonAnims || []).find(s => s && s.id === c.skinId);
      if (skel) {
        const mode = c.isAttacking ? "attack" : (c.moving ? "walk" : "idle");
        window.renderSkeletonCharacter(ctx, skel, c.x + OX + TILE_SIZE / 2, c.y + OY + TILE_SIZE, mode, Boolean(c.lastFlip), Date.now(), c.scale || 1);
        if (c.isEnemy && !c.isNpc) {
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
    if (typeof prevDrawCharSkel === "function") return prevDrawCharSkel(c);
  };

  // Добавляем скелеты в список скинов конструктора мобов
  const origRefreshMb = window.refreshMobBuilderDropdowns;
  window.refreshMobBuilderDropdowns = function() {
    if (typeof origRefreshMb === "function") origRefreshMb();
    const skSel = document.getElementById("mb-skin-sel");
    if (skSel && Array.isArray(window.customSkeletonAnims) && window.customSkeletonAnims.length > 0) {
      const skelOpts = window.customSkeletonAnims.map(s => '<option value="' + s.id + '">🦴 Скелет: ' + s.name + '</option>').join("");
      skSel.innerHTML += skelOpts;
      skSel.value = window.selectedMobSkinId || "";
    }
  };

  window._activeSkelIdx = 0;
  window._activeBoneKey = "weapon";

  window.getEditingSkeleton = function() {
    if (!Array.isArray(window.customSkeletonAnims) || window.customSkeletonAnims.length === 0) {
      window.customSkeletonAnims = [window.createDefaultSkeleton("Рыцарь Элверии", "warrior")];
    }
    const idx = Math.max(0, Math.min(window.customSkeletonAnims.length - 1, window._activeSkelIdx));
    return window.customSkeletonAnims[idx];
  };

  window.saveSkeletonsToServer = function() {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify({ type: "saveSkeletonAnims", anims: window.customSkeletonAnims }));
    }
  };

  
window.openAnimationStudio = function() {
  if (typeof window.closeAllEditorSubWindows === "function") window.closeAllEditorSubWindows("anim-studio-modal");
  let m = document.getElementById("anim-studio-modal");
  if (!m) {
    if (typeof mountAnimationStudioModal === "function") mountAnimationStudioModal();
    m = document.getElementById("anim-studio-modal");
  }
  if (m) m.style.display = "block";
  if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
    socket.send(JSON.stringify({ type: "getSkeletonAnims" }));
  }
  if (typeof window.renderAnimationStudioUI === "function") window.renderAnimationStudioUI();
  if (typeof window.renderSheetStudioUI === "function") window.renderSheetStudioUI();
};

window._oldOpenAnimStudio = function() {
    if (typeof window.closeAllEditorSubWindows === "function") window.closeAllEditorSubWindows();
    mountAnimationStudioModal();
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify({ type: "getSkeletonAnims" }));
    }
    window.renderAnimationStudioUI(); if (typeof window.renderSheetStudioUI === "function") window.renderSheetStudioUI(); if (typeof window.refreshMobBuilderDropdowns === "function") window.refreshMobBuilderDropdowns();
    document.getElementById("anim-studio-modal").style.display = "block";
  };

  window.applySkeletonPreset = function(presetKey) {
    const sk = window.getEditingSkeleton();
    const fresh = window.createDefaultSkeleton(sk.name, presetKey);
    sk.preset = presetKey;
    sk.anim = fresh.anim;
    window.saveSkeletonsToServer();
    window.renderAnimationStudioUI();
  };

  window.nudgeSelectedBone = function(dx, dy) {
    const sk = window.getEditingSkeleton();
    const pt = sk.parts[window._activeBoneKey];
    if (!pt) return;
    pt.offX = (Number(pt.offX) || 0) + dx;
    pt.offY = (Number(pt.offY) || 0) + dy;
    window.saveSkeletonsToServer();
  };

  window.uploadBoneSpriteFile = function(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const sk = window.getEditingSkeleton();
    const bKey = window._activeBoneKey;
    const reader = new FileReader();
    reader.onload = function(ev) {
      const safeFile = "bone_" + Date.now() + "_" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      sk.parts[bKey].imgUrl = "/mob_skins/" + safeFile;
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "uploadMobSkin", fileName: safeFile, dataUrl: ev.target.result, skinMeta: { id: "part_" + Date.now(), name: safeFile, imgUrl: "/mob_skins/" + safeFile, cols: 1, scale: 1 } }));
      }
      window.saveSkeletonsToServer();
      window.renderAnimationStudioUI();
    };
    reader.readAsDataURL(file);
    input.value = "";
  };

  function mountAnimationStudioModal() {
    if (document.getElementById("anim-studio-modal")) return;
    const m = document.createElement("div");
    m.id = "anim-studio-modal";
    m.style.cssText = "display:none;position:fixed;top:48px;left:50%;transform:translateX(-50%);width:93vw;max-width:365px;background:rgba(15,20,28,0.98);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:65;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.95);max-height:82vh;overflow-y:auto;";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">' +
        '<span style="font-weight:bold;color:#ffe58f;font-size:12px;">🦴 Студия скелетной анимации</span>' +
        '<button type="button" onclick="document.getElementById(\'anim-studio-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>' +
      '</div>' +
      '<div style="display:flex;gap:4px;margin-bottom:6px;">' +
        '<select id="as-skel-sel" onchange="window._activeSkelIdx=Number(this.value);window.renderAnimationStudioUI();" style="flex:1;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;font-weight:bold;"></select>' +
        '<button type="button" onclick="const nm=prompt(\'Имя скелета:\',\'Новый скелет\');if(nm){window.customSkeletonAnims.push(window.createDefaultSkeleton(nm.trim(),\'warrior\'));window._activeSkelIdx=window.customSkeletonAnims.length-1;window.saveSkeletonsToServer();window.renderAnimationStudioUI();}" style="padding:4px 8px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;">+</button>' +
      '</div>' +
      '<div style="display:flex;gap:8px;background:#090c10;border:1px solid #30363d;border-radius:8px;padding:6px;margin-bottom:6px;align-items:center;">' +
        '<canvas id="as-preview-cv" width="110" height="110" style="position:static !important;width:105px !important;height:105px !important;background:#14181f;border:1px solid #484f58;border-radius:6px;image-rendering:pixelated;flex-shrink:0;"></canvas>' +
        '<div style="flex:1;display:flex;flex-direction:column;gap:4px;">' +
          '<div style="font-size:10px;color:#7dd3fc;font-weight:bold;">🎬 Проверка движения:</div>' +
          '<button type="button" onclick="window._studioPreviewState=\'idle\'" style="padding:4px;background:#1c222b;border:1px solid #484f58;color:#fff;border-radius:5px;font-weight:bold;">🧍 Покой</button>' +
          '<button type="button" onclick="window._studioPreviewState=\'walk\'" style="padding:4px;background:#1c222b;border:1px solid #38bdf8;color:#7dd3fc;border-radius:5px;font-weight:bold;">🏃 Бег</button>' +
          '<button type="button" onclick="window._studioPreviewState=\'attack\'" style="padding:4px;background:#3a1c1c;border:1px solid #ef4444;color:#fca5a5;border-radius:5px;font-weight:bold;">⚔️ Атака</button>' +
        '</div>' +
      '</div>' +
      '<div style="font-size:10px;color:#ffe58f;font-weight:bold;margin-bottom:3px;">⚡ Стиль движения в 1 нажатие:</div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3px;margin-bottom:7px;">' +
        '<button type="button" onclick="window.applySkeletonPreset(\'warrior\')" style="padding:4px 2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;font-size:9px;">⚔️ Воин</button>' +
        '<button type="button" onclick="window.applySkeletonPreset(\'beast\')" style="padding:4px 2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;font-size:9px;">🐺 Зверь</button>' +
        '<button type="button" onclick="window.applySkeletonPreset(\'flyer\')" style="padding:4px 2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;font-size:9px;">🦇 Крылья</button>' +
        '<button type="button" onclick="window.applySkeletonPreset(\'mage\')" style="padding:4px 2px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;font-size:9px;">🔮 Маг</button>' +
      '</div>' +
      '<div style="background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:6px;margin-bottom:6px;">' +
        '<div style="display:flex;gap:4px;margin-bottom:5px;align-items:center;">' +
          '<select id="as-bone-sel" onchange="window._activeBoneKey=this.value;" style="flex:1;padding:4px;background:#161b22;border:1px solid #c084fc;color:#e9d5ff;border-radius:4px;font-weight:bold;">' +
            '<option value="weapon">🗡️ Кость: Оружие / Коготь</option>' +
            '<option value="head">🙂 Кость: Голова</option>' +
            '<option value="body">👕 Кость: Торс</option>' +
            '<option value="shield">🛡️ Кость: Щит / Крыло</option>' +
            '<option value="legs">🦵 Кость: Ноги / Лапы</option>' +
          '</select>' +
          '<label style="padding:4px 7px;background:#1f6feb;border-radius:4px;color:#fff;font-weight:bold;cursor:pointer;white-space:nowrap;">📤 PNG<input type="file" accept="image/*" style="display:none;" onchange="window.uploadBoneSpriteFile(this)"></label>' +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;">' +
          '<span style="color:#8b949e;font-size:10px;">Сдвиг кости (сустав):</span>' +
          '<div style="display:flex;gap:4px;">' +
            '<button type="button" onclick="window.nudgeSelectedBone(-2,0)" style="padding:3px 9px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">◀</button>' +
            '<button type="button" onclick="window.nudgeSelectedBone(2,0)" style="padding:3px 9px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">▶</button>' +
            '<button type="button" onclick="window.nudgeSelectedBone(0,-2)" style="padding:3px 9px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">▲</button>' +
            '<button type="button" onclick="window.nudgeSelectedBone(0,2)" style="padding:3px 9px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;">▼</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<button type="button" onclick="window.saveSkeletonsToServer();document.getElementById(\'anim-studio-modal\').style.display=\'none\';if(typeof addChatLine===\'function\')addChatLine(\'\',\'🦴 Скелет сохранён! Выберите его в конструкторе мобов.\',\'#2ecc71\');" style="width:100%;padding:7px;background:#238636;border:none;border-radius:7px;color:#fff;font-weight:bold;">✅ Сохранить и назначить мобам</button>';
    document.body.appendChild(m);
  }

  window.renderAnimationStudioUI = function() {
    const sel = document.getElementById("as-skel-sel");
    if (!sel) return;
    window.getEditingSkeleton();
    sel.innerHTML = window.customSkeletonAnims.map((s, i) => '<option value="' + i + '">🦴 ' + s.name + '</option>').join("");
    sel.value = String(window._activeSkelIdx);
  };

  setInterval(function() {
    const modal = document.getElementById("anim-studio-modal");
    if (modal && modal.style.display !== "none") {
      const cv = document.getElementById("as-preview-cv");
      if (cv) {
        const g = cv.getContext("2d");
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 110, 110);
        g.strokeStyle = "rgba(255,255,255,0.08)";
        g.strokeRect(10, 10, 90, 90);
        window.renderSkeletonCharacter(g, window.getEditingSkeleton(), 55, 92, window._studioPreviewState, false, Date.now(), 1.35);
      }
    }

    if (typeof socket !== "undefined" && socket && socket.readyState === 1 && !socket._skelNetBound) {
      socket._skelNetBound = true;
      socket.send(JSON.stringify({ type: "getSkeletonAnims" }));
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "skeletonAnimsSync" && Array.isArray(msg.anims)) {
            window.customSkeletonAnims = msg.anims;
            window.renderAnimationStudioUI();
          }
        } catch (e) {}
      });
    }

    const grid = document.getElementById("dev-tiles-grid");
    if (grid && !document.getElementById("br-anim-studio")) {
      const btn = document.createElement("button");
      btn.id = "br-anim-studio"; btn.type = "button";
      btn.style.cssText = "padding:7px 4px;border-radius:8px;border:1px solid #f472b6;background:#2d1226;color:#fbcfe8;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;";
      btn.innerHTML = "<span style='font-size:15px;'>🦴</span><span>Анимация</span>";
      btn.onclick = window.openAnimationStudio;
      grid.appendChild(btn);
    }
  }, 60);
})();


  window.toggleManualPanMode = function() {
    window._mpPanMode = !window._mpPanMode;
    const btn = document.getElementById("mp-pan-toggle-btn");
    const cv = document.getElementById("mp-sheet-cv");
    if (btn) {
      btn.style.background = window._mpPanMode ? "#0284c7" : "#238636";
      btn.innerText = window._mpPanMode ? "🖐️ Двигать" : "✂️ Рамка";
    }
    if (cv) cv.style.touchAction = window._mpPanMode ? "auto" : "none";
  };

  window.nudgeManualRect = function(dx, dy, dw, dh) {
    window._mpRect.x = Math.max(0, window._mpRect.x + dx);
    window._mpRect.y = Math.max(0, window._mpRect.y + dy);
    window._mpRect.w = Math.max(8, window._mpRect.w + dw);
    window._mpRect.h = Math.max(8, window._mpRect.h + dh);
    window.renderManualPickerCanvas();
  };

  setInterval(function() {
    const m = document.getElementById("manual-picker-modal");
    if (!m || m.style.display === "none") return;
    const topBtns = m.firstElementChild?.lastElementChild;
    if (topBtns && !document.getElementById("mp-pan-toggle-btn")) {
      const pb = document.createElement("button");
      pb.id = "mp-pan-toggle-btn"; pb.type = "button";
      pb.innerText = "✂️ Рамка";
      pb.style.cssText = "padding:2px 6px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:10px;";
      pb.onclick = window.toggleManualPanMode;
      topBtns.insertBefore(pb, topBtns.firstChild);
    }
    const strip = document.getElementById("mp-clip-strip");
    if (strip && !document.getElementById("mp-nudge-bar")) {
      const nb = document.createElement("div");
      nb.id = "mp-nudge-bar";
      nb.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:3px;background:#161b22;border:1px solid #30363d;border-radius:5px;padding:3px 5px;margin-bottom:5px;font-size:9px;";
      nb.innerHTML =
        "<span style='color:#8b949e;'>Точно:</span>" +
        "<div style='display:flex;gap:2px;'>" +
          "<button type='button' onclick='window.nudgeManualRect(-2,0,0,0)' style='padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>◀</button>" +
          "<button type='button' onclick='window.nudgeManualRect(2,0,0,0)' style='padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>▶</button>" +
          "<button type='button' onclick='window.nudgeManualRect(0,-2,0,0)' style='padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>▲</button>" +
          "<button type='button' onclick='window.nudgeManualRect(0,2,0,0)' style='padding:2px 6px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:3px;'>▼</button>" +
        "</div>" +
        "<div style='display:flex;gap:2px;'>" +
          "<button type='button' onclick='window.nudgeManualRect(0,0,-2,-2)' style='padding:2px 5px;background:#21262d;border:1px solid #d4af37;color:#ffe58f;border-radius:3px;'>Ш/В−</button>" +
          "<button type='button' onclick='window.nudgeManualRect(0,0,2,2)' style='padding:2px 5px;background:#21262d;border:1px solid #d4af37;color:#ffe58f;border-radius:3px;'>Ш/В+</button>" +
        "</div>";
      strip.parentElement.insertBefore(nb, strip);
    }
  }, 200);

(function() {
  if (window.__STUDIO_SHEET_UI_V1__) return;
  window.__STUDIO_SHEET_UI_V1__ = true;
  window._studioPreviewDir = 0;

  window.getSheetAnimsList = function() {
    return (window.customSkeletonAnims || []).filter(s => s && String(s.id).startsWith("sheet_"));
  };

  window.getEditingSheet = function() {
    const list = window.getSheetAnimsList();
    if (!list.length) return null;
    const idx = Math.max(0, Math.min(list.length - 1, window._activeSheetIdx || 0));
    return list[idx];
  };

  window.switchStudioModeTab = function(tab) {
    window._studioMainTab = tab;
    const pSk = document.getElementById("as-pane-skel");
    const pSh = document.getElementById("as-pane-sheet");
    const bSk = document.getElementById("as-tab-skel");
    const bSh = document.getElementById("as-tab-sheet");
    if (pSk) pSk.style.display = (tab === "skel") ? "block" : "none";
    if (pSh) pSh.style.display = (tab === "sheet") ? "block" : "none";
    if (bSk) { bSk.style.background = (tab === "skel") ? "#d4af37" : "#1c222b"; bSk.style.color = (tab === "skel") ? "#111" : "#fff"; }
    if (bSh) { bSh.style.background = (tab === "sheet") ? "#38bdf8" : "#1c222b"; bSh.style.color = (tab === "sheet") ? "#111" : "#fff"; }
    window.renderSheetStudioUI();
  };

  window.uploadNewAnimSheet = function(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const name = prompt("Название набора анимации:", file.name.replace(/\.[^.]+$/, "")) || "Лист анимации";
    const reader = new FileReader();
    reader.onload = function(ev) {
      const safeFile = "sheet_" + Date.now() + "_" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const entry = {
        id: "sheet_" + Date.now(), name: name.trim(), imgUrl: "/mob_skins/" + safeFile,
        sheetMode: "dir8", cols: 4, rows: 10, fps: 8, atkFps: 10, scale: 1.0,
        rowIdle: 0, rowWalk: 1, rowAtk: 2, removeBg: true
      };
      window.customSkeletonAnims = window.customSkeletonAnims || [];
      window.customSkeletonAnims.push(entry);
      window._activeSheetIdx = window.getSheetAnimsList().length - 1;
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "uploadMobSkin", fileName: safeFile, dataUrl: ev.target.result, skinMeta: { id: entry.id, name: entry.name, imgUrl: entry.imgUrl, cols: 1, scale: 1 } }));
      }
      window.renderSheetStudioUI(); setTimeout(window.saveSkeletonsToServer, 300);
    };
    reader.readAsDataURL(file);
    input.value = "";
  };

  window.updateCurSheetProp = function(prop, val) {
    const sh = window.getEditingSheet();
    if (!sh) return;
    sh[prop] = val;
    window._sheetAnimCache = {};
    window.saveSkeletonsToServer();
    window.renderSheetStudioUI();
  };

  
  window.applySlimeSetPreset = function() {
    const sh = window.getEditingSheet();
    if (!sh) return;
    sh.sheetMode = "set8x2";
    sh.cols = 16;
    sh.rows = 6;
    if (!sh.offX) sh.offX = 140;
    if (!sh.offY) sh.offY = 85;
    if (!sh.scale || sh.scale === 1) sh.scale = 0.45;
    sh.removeBg = true;
    window._sheetAnimCache = {};
    window.saveSkeletonsToServer();
    window.renderSheetStudioUI();
    if (document.getElementById("sh-offx")) document.getElementById("sh-offx").value = sh.offX;
    if (document.getElementById("sh-offy")) document.getElementById("sh-offy").value = sh.offY;
  };

  window.renderSheetStudioUI = function() {
    const _s = window.getEditingSheet(); if (_s) { if (document.getElementById('sh-offx')) document.getElementById('sh-offx').value = _s.offX || 0; if (document.getElementById('sh-offy')) document.getElementById('sh-offy').value = _s.offY || 0; }
    const sel = document.getElementById("as-sheet-sel");
    const list = window.getSheetAnimsList();
    if (sel) {
      sel.innerHTML = list.length ? list.map((s, i) => '<option value="' + i + '">🎞️ ' + s.name + '</option>').join("") : '<option value="0">-- Загрузите лист спрайтов --</option>';
      sel.value = String(window._activeSheetIdx || 0);
    }
    const sh = window.getEditingSheet();
    if (!sh) return;
    if (document.getElementById("sh-mode")) document.getElementById("sh-mode").value = sh.sheetMode || "loop";
    if (document.getElementById("sh-cols")) document.getElementById("sh-cols").value = sh.cols || 4;
    if (document.getElementById("sh-rows")) document.getElementById("sh-rows").value = sh.rows || 1;
    if (document.getElementById("sh-fps")) document.getElementById("sh-fps").value = sh.fps || 8;
    if (document.getElementById("sh-atk-fps")) document.getElementById("sh-atk-fps").value = sh.atkFps || 10;
    if (document.getElementById("sh-scale")) document.getElementById("sh-scale").value = sh.scale || 1;
    if (document.getElementById("sh-bg")) document.getElementById("sh-bg").checked = Boolean(sh.removeBg);
    const s3 = document.getElementById("sh-states3-row");
    if (s3) s3.style.display = (sh.sheetMode === "states3") ? "flex" : "none";
  };

  setInterval(function() {
    const modal = document.getElementById("anim-studio-modal");
    if (!modal) return;
    if (!document.getElementById("as-main-tabs")) {
      const topSelRow = document.getElementById("as-skel-sel")?.parentElement;
      if (topSelRow) {
        const tabs = document.createElement("div");
        tabs.id = "as-main-tabs";
        tabs.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:6px;";
        tabs.innerHTML =
          '<button type="button" id="as-tab-skel" onclick="window.switchStudioModeTab(\'skel\')" style="padding:5px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:10px;">🦴 Скелет (Кости)</button>' +
          '<button type="button" id="as-tab-sheet" onclick="window.switchStudioModeTab(\'sheet\')" style="padding:5px;border-radius:6px;border:1px solid #38bdf8;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">🎞️ Лист кадров (FPS)</button>';
        topSelRow.parentElement.insertBefore(tabs, topSelRow);

        const skelWrap = document.createElement("div");
        skelWrap.id = "as-pane-skel";
        const spdRow = document.createElement("div");
        spdRow.style.cssText = "display:flex;align-items:center;gap:6px;background:#0d1117;border:1px solid #30363d;border-radius:5px;padding:4px 6px;margin-bottom:5px;";
        spdRow.innerHTML = "<span style='color:#7dd3fc;font-size:10px;white-space:nowrap;'>⚡ Скорость:</span><input type='range' min='0.4' max='2.5' step='0.1' value='1' oninput='const sk=window.getEditingSkeleton();if(sk&&sk.anim){sk.anim.walkSpeed=Number(this.value);sk.anim.atkSpeed=Number(this.value);}' style='flex:1;'>";

        const childrenAfterPreview = Array.from(modal.children).slice(3);
        topSelRow.parentElement.insertBefore(skelWrap, topSelRow);
        skelWrap.appendChild(topSelRow);
        childrenAfterPreview.forEach(ch => { if (ch.tagName === "BUTTON" && ch.textContent.includes("Сохранить")) return; skelWrap.appendChild(ch); });
        skelWrap.insertBefore(spdRow, skelWrap.lastElementChild);

        const sheetWrap = document.createElement("div");
        sheetWrap.id = "as-pane-sheet";
        sheetWrap.style.display = "none";
        sheetWrap.innerHTML =
          "<div style='display:flex;gap:4px;margin-bottom:5px;'>" +
            "<select id='as-sheet-sel' onchange='window._activeSheetIdx=Number(this.value);window.renderSheetStudioUI();' style='flex:1;padding:4px;background:#0d1117;border:1px solid #38bdf8;color:#7dd3fc;border-radius:5px;font-weight:bold;'></select>" +
            "<label style='padding:4px 8px;background:#1f6feb;border-radius:5px;color:#fff;font-weight:bold;cursor:pointer;white-space:nowrap;'>📤 Лист<input type='file' accept='image/*' style='display:none;' onchange='window.uploadNewAnimSheet(this)'></label>" +
          "</div>" +
          "<div style='display:flex;gap:4px;margin-bottom:5px;'>" +
            "<select id='sh-mode' onchange='window.updateCurSheetProp(\'sheetMode\',this.value)' style='flex:1.5;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;font-weight:bold;'>" +
              "<option value='set8x2'>💧 Сет 8×2 (6 состояний × 16 кадров)</option><option value='dir8'>🧭 8 направлений (как герой, 10 строк)</option>" +
              "<option value='states3'>⚔️ 3 состояния (Покой / Бег / Атака)</option>" +
              "<option value='loop'>🔄 1 цикл (весь лист по кругу)</option>" +
            "</select>" +
            "<button type='button' onclick='window._studioPreviewDir=((window._studioPreviewDir||0)+1)%8' style='padding:4px 7px;background:#21262d;border:1px solid #484f58;color:#fff;border-radius:4px;font-size:10px;'>🧭 Поворот</button>" +
          "</div>" +
          "<div style='display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:5px;'>" +
            "<label>Колон:<input id='sh-cols' type='number' min='1' max='24' value='4' onchange='window.updateCurSheetProp(\'cols\',Number(this.value))' style='width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
            "<label>Строк:<input id='sh-rows' type='number' min='1' max='24' value='10' onchange='window.updateCurSheetProp(\'rows\',Number(this.value))' style='width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
            "<label>FPS бег:<input id='sh-fps' type='number' min='1' max='30' value='8' onchange='window.updateCurSheetProp(\'fps\',Number(this.value))' style='width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;'></label>" +
            "<label>FPS удар:<input id='sh-atk-fps' type='number' min='1' max='30' value='10' onchange='window.updateCurSheetProp(\'atkFps\',Number(this.value))' style='width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #ef4444;color:#fca5a5;border-radius:4px;'></label>" +
            "<label>Масшт:<input id='sh-scale' type='number' step='0.1' min='0.3' max='3' value='1' onchange='window.updateCurSheetProp(\'scale\',Number(this.value))' style='width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;'></label>" +
          "</div>" +
          "<div id='sh-states3-row' style='display:none;gap:4px;margin-bottom:5px;'>" +
            "<label style='flex:1;'>Стр.Покой:<input type='number' min='0' max='20' value='0' onchange='window.updateCurSheetProp(\'rowIdle\',Number(this.value))' style='width:34px;background:#0d1117;border:1px solid #484f58;color:#fff;'></label>" +
            "<label style='flex:1;'>Стр.Бег:<input type='number' min='0' max='20' value='1' onchange='window.updateCurSheetProp(\'rowWalk\',Number(this.value))' style='width:34px;background:#0d1117;border:1px solid #484f58;color:#fff;'></label>" +
            "<label style='flex:1;'>Стр.Атака:<input type='number' min='0' max='20' value='2' onchange='window.updateCurSheetProp(\'rowAtk\',Number(this.value))' style='width:34px;background:#0d1117;border:1px solid #484f58;color:#fff;'></label>" +
          "</div>" +
          "<div style='display:flex;gap:4px;margin-bottom:5px;align-items:center;'><label style='flex:1;font-size:10px;'>Отступ X(px):<input id='sh-offx' type='number' min='0' max='1000' value='140' onchange='window.updateCurSheetProp(\'offX\',Number(this.value))' style='width:52px;padding:3px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;'></label><label style='flex:1;font-size:10px;'>Отступ Y(px):<input id='sh-offy' type='number' min='0' max='1000' value='85' onchange='window.updateCurSheetProp(\'offY\',Number(this.value))' style='width:52px;padding:3px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;'></label><button type='button' onclick='window.applySlimeSetPreset()' style='padding:4px 6px;background:#0284c7;border:none;border-radius:4px;color:#fff;font-weight:bold;font-size:9px;'>💧 Авто-сет 16×6</button></div><label style='display:flex;align-items:center;gap:4px;color:#7ee787;margin-bottom:5px;'><input id='sh-bg' type='checkbox' checked onchange='window.updateCurSheetProp(\'removeBg\',this.checked)'> 🪄 Авто-удаление фона листа</label>";
        skelWrap.parentElement.insertBefore(sheetWrap, skelWrap.nextSibling);

        const saveBtn = modal.lastElementChild;
        if (saveBtn && saveBtn.tagName === "BUTTON") {
          saveBtn.onclick = function() {
            if (window._studioMainTab === "sheet" && window.getEditingSheet()) window.selectedMobSkinId = window.getEditingSheet().id;
            else window.selectedMobSkinId = window.getEditingSkeleton().id;
            window.saveSkeletonsToServer();
            modal.style.display = "none";
            if (typeof addChatLine === "function") addChatLine("", "✅ Анимация сохранена и выбрана для конструктора мобов!", "#2ecc71");
          };
        }
      }
    }

    if (modal.style.display !== "none" && window._studioMainTab === "sheet") {
      const sh = window.getEditingSheet();
      const cv = document.getElementById("as-preview-cv");
      if (sh && cv && typeof window.renderAdvancedSheetCharacter === "function") {
        const g = cv.getContext("2d");
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 110, 110);
        g.strokeStyle = "rgba(255,255,255,0.08)";
        g.strokeRect(10, 10, 90, 90);
        window.renderAdvancedSheetCharacter(g, sh, 55, 92, window._studioPreviewState || "walk", window._studioPreviewDir || 0, false, Date.now(), 1.2);
      }
    }
  }, 60);
})();

(function() {
  if (window.__MANUAL_FRAME_PICKER_V1__) return;
  window.__MANUAL_FRAME_PICKER_V1__ = true;

  window._mpClipState = "idle";
  window._mpZoom = 1.0; window._mpPanMode = false;
  window._mpRect = { x: 10, y: 10, w: 64, h: 64 };
  window._mpDragStart = null;
  window._mpImgObj = null;

  window.openManualFramePicker = function() {
    const sh = typeof window.getEditingSheet === "function" ? window.getEditingSheet() : null;
    if (!sh || !sh.imgUrl) {
      alert("Сначала выберите или загрузите картинку листа!");
      return;
    }
    sh.sheetMode = "manual";
    sh.clips = sh.clips || { idle: [], walk: [], attack: [], hurt: [], death: [] };
    mountManualPickerModal();

    const modal = document.getElementById("manual-picker-modal");
    modal.style.display = "block";
    document.getElementById("mp-mob-name").value = sh.name || "Новый моб";

    const img = new Image();
    img.crossOrigin = "anonymous";
    const base = typeof window.getItemServerBase === "function" ? window.getItemServerBase() : location.origin;
    img.onload = function() {
      window._mpImgObj = img;
      window.renderManualPickerCanvas();
      window.renderManualClipStrip();
    };
    img.src = sh.imgUrl.startsWith("http") ? sh.imgUrl : (base + sh.imgUrl);
  };

  window.setManualPickerClip = function(st) {
    window._mpClipState = st;
    ["idle", "walk", "attack", "hurt", "death"].forEach(k => {
      const b = document.getElementById("mp-st-" + k);
      if (b) {
        b.style.background = (k === st) ? "#d4af37" : "#1c222b";
        b.style.color = (k === st) ? "#111" : "#fff";
      }
    });
    window.renderManualClipStrip();
  };

  window.addCurrentRectToManualClip = function() {
    const sh = window.getEditingSheet();
    if (!sh) return;
    sh.sheetMode = "manual";
    sh.clips = sh.clips || { idle: [], walk: [], attack: [], hurt: [], death: [] };
    const st = window._mpClipState || "idle";
    sh.clips[st] = sh.clips[st] || [];
    sh.clips[st].push({
      x: Math.round(window._mpRect.x),
      y: Math.round(window._mpRect.y),
      w: Math.max(4, Math.round(window._mpRect.w)),
      h: Math.max(4, Math.round(window._mpRect.h))
    });
    window._manualFrameCanvasCache = {};
    window.saveSkeletonsToServer();
    window.renderManualClipStrip();
  };

  window.removeManualClipFrame = function(idx) {
    const sh = window.getEditingSheet();
    const st = window._mpClipState || "idle";
    if (sh && sh.clips && Array.isArray(sh.clips[st])) {
      sh.clips[st].splice(idx, 1);
      window.saveSkeletonsToServer();
      window.renderManualClipStrip();
    }
  };

  window.renderManualClipStrip = function() {
    const box = document.getElementById("mp-clip-strip");
    const sh = window.getEditingSheet();
    const img = window._mpImgObj;
    if (!box || !sh) return;
    const st = window._mpClipState || "idle";
    const list = (sh.clips && sh.clips[st]) ? sh.clips[st] : [];
    if (!list.length) {
      box.innerHTML = "<div style='color:#8b949e;font-size:10px;padding:6px;'>Кадров пока нет. Выделите кадр пальцем выше и нажмите «➕ Добавить кадр»</div>";
      return;
    }
    box.innerHTML = "";
    list.forEach((r, idx) => {
      const card = document.createElement("div");
      card.style.cssText = "position:relative;background:#161b22;border:1px solid #d4af37;border-radius:5px;padding:3px;display:flex;flex-direction:column;align-items:center;flex-shrink:0;";
      const cv = document.createElement("canvas");
      cv.width = 40; cv.height = 40;
      cv.style.cssText = "position:static !important;width:38px !important;height:38px !important;image-rendering:pixelated;";
      if (img && img.complete) {
        const g = cv.getContext("2d");
        g.imageSmoothingEnabled = false;
        g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, 40, 40);
      }
      const del = document.createElement("button");
      del.type = "button"; del.innerText = "✕";
      del.style.cssText = "position:absolute;top:-4px;right:-4px;background:#7f1d1d;border:none;border-radius:50%;color:#fff;width:15px;height:15px;font-size:9px;padding:0;";
      del.onclick = () => window.removeManualClipFrame(idx);
      const lbl = document.createElement("span");
      lbl.style.cssText = "font-size:8px;color:#ffe58f;"; lbl.innerText = "#" + (idx + 1);
      card.appendChild(cv); card.appendChild(del); card.appendChild(lbl);
      box.appendChild(card);
    });
  };

  window.renderManualPickerCanvas = function() {
    const cv = document.getElementById("mp-sheet-cv");
    const img = window._mpImgObj;
    if (!cv || !img) return;
    const z = window._mpZoom || 1.0;
    const baseSc = Math.min(340, window.innerWidth - 34) / img.naturalWidth;
    const sc = baseSc * z;

    cv.width = Math.round(img.naturalWidth * sc);
    cv.height = Math.round(img.naturalHeight * sc);
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);

    const r = window._mpRect;
    g.strokeStyle = "#2ecc71";
    g.lineWidth = 2;
    g.strokeRect(r.x * sc, r.y * sc, r.w * sc, r.h * sc);
    g.fillStyle = "rgba(46, 204, 113, 0.22)";
    g.fillRect(r.x * sc, r.y * sc, r.w * sc, r.h * sc);
  };

  function mountManualPickerModal() {
    if (document.getElementById("manual-picker-modal")) return;
    const m = document.createElement("div");
    m.id = "manual-picker-modal";
    m.style.cssText = "display:none;position:fixed;top:40px;left:50%;transform:translateX(-50%);width:95vw;max-width:380px;background:rgba(13,17,23,0.99);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:70;color:#f0f6fc;font-size:11px;box-shadow:0 8px 32px rgba(0,0,0,0.97);max-height:88vh;overflow-y:auto;";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:4px;margin-bottom:5px;">' +
        '<span style="font-weight:bold;color:#ffe58f;">🎞️ Ручной отбор кадров</span>' +
        '<div style="display:flex;gap:4px;">' +
          '<button type="button" onclick="window._mpZoom=Math.max(0.5,(window._mpZoom||1)-0.25);window.renderManualPickerCanvas();" style="padding:2px 7px;background:#21262d;border:1px solid #484f58;border-radius:4px;color:#fff;">−</button>' +
          '<button type="button" onclick="window._mpZoom=Math.min(6,(window._mpZoom||1)+0.4);window.renderManualPickerCanvas();" style="padding:2px 7px;background:#21262d;border:1px solid #484f58;border-radius:4px;color:#fff;">+</button>' +
          '<button type="button" onclick="document.getElementById(\'manual-picker-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:4px;color:#fff;font-weight:bold;">✕</button>' +
        '</div>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:5px;">' +
        '<button type="button" id="mp-st-idle" onclick="window.setManualPickerClip(\'idle\')" style="padding:4px 1px;border-radius:4px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:9px;">🧍 Покой</button>' +
        '<button type="button" id="mp-st-walk" onclick="window.setManualPickerClip(\'walk\')" style="padding:4px 1px;border-radius:4px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:9px;">🏃 Бег</button>' +
        '<button type="button" id="mp-st-attack" onclick="window.setManualPickerClip(\'attack\')" style="padding:4px 1px;border-radius:4px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:9px;">⚔️ Атака</button>' +
        '<button type="button" id="mp-st-hurt" onclick="window.setManualPickerClip(\'hurt\')" style="padding:4px 1px;border-radius:4px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:9px;">💥 Урон</button>' +
        '<button type="button" id="mp-st-death" onclick="window.setManualPickerClip(\'death\')" style="padding:4px 1px;border-radius:4px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:9px;">💀 Смерть</button>' +
      '</div>' +
      '<div style="max-height:195px;overflow:auto;background:#090c10;border:1px solid #30363d;border-radius:6px;margin-bottom:5px;text-align:center;">' +
        '<canvas id="mp-sheet-cv" style="position:static !important;display:inline-block;touch-action:none;"></canvas>' +
      '</div>' +
      '<div style="display:flex;gap:5px;margin-bottom:5px;align-items:center;">' +
        '<canvas id="mp-live-test-cv" width="54" height="54" style="position:static !important;width:52px !important;height:52px !important;background:#14181f;border:1px solid #2ecc71;border-radius:5px;image-rendering:pixelated;flex-shrink:0;"></canvas>' +
        '<button type="button" onclick="window.addCurrentRectToManualClip()" style="flex:1;padding:8px 6px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-weight:bold;font-size:11px;">➕ Добавить выделенный кадр в клип</button>' +
      '</div>' +
      '<div id="mp-clip-strip" style="display:flex;gap:5px;overflow-x:auto;background:#090c10;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:6px;min-height:46px;"></div>' +
      '<div style="display:flex;gap:5px;">' +
        '<input id="mp-mob-name" type="text" placeholder="Имя существа" style="flex:1;padding:5px;background:#161b22;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;font-weight:bold;">' +
        '<button type="button" onclick="const sh=window.getEditingSheet();if(sh){sh.name=document.getElementById(\'mp-mob-name\').value.trim()||sh.name;window.selectedMobSkinId=sh.id;window.saveSkeletonsToServer();window.renderSheetStudioUI();}document.getElementById(\'manual-picker-modal\').style.display=\'none\';if(typeof addChatLine===\'function\')addChatLine(\'\',\'✅ Кадры моба сохранены!\',\'#2ecc71\');" style="padding:5px 10px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;">✅ Готово</button>' +
      '</div>';
    document.body.appendChild(m);

    const cv = document.getElementById("mp-sheet-cv");
    const toImgPt = (touch) => {
      const rect = cv.getBoundingClientRect();
      const img = window._mpImgObj;
      if (!img || !rect.width) return { x: 0, y: 0 };
      return {
        x: Math.max(0, Math.min(img.naturalWidth, Math.round((touch.clientX - rect.left) * (img.naturalWidth / rect.width)))),
        y: Math.max(0, Math.min(img.naturalHeight, Math.round((touch.clientY - rect.top) * (img.naturalHeight / rect.height))))
      };
    };

    cv.addEventListener("touchstart", e => {
      if (window._mpPanMode || (e.touches && e.touches.length >= 2)) return;
      e.preventDefault();
      const pt = toImgPt(e.touches[0]);
      window._mpDragStart = pt;
      // Переносим центр текущей рамки в точку тапа (сохраняя её ширину и высоту!)
      window._mpRect.x = Math.max(0, Math.round(pt.x - window._mpRect.w / 2));
      window._mpRect.y = Math.max(0, Math.round(pt.y - window._mpRect.h / 2));
      window.renderManualPickerCanvas();
    }, { passive: false });
    cv.addEventListener("touchmove", e => {
      if (!window._mpDragStart || window._mpPanMode || (e.touches && e.touches.length >= 2)) return;
      e.preventDefault();
      const p = toImgPt(e.touches[0]);
      window._mpRect = {
        x: Math.min(window._mpDragStart.x, p.x),
        y: Math.min(window._mpDragStart.y, p.y),
        w: Math.max(8, Math.abs(p.x - window._mpDragStart.x)),
        h: Math.max(8, Math.abs(p.y - window._mpDragStart.y))
      };
      window.renderManualPickerCanvas();
    }, { passive: false });
    cv.addEventListener("touchend", () => { window._mpDragStart = null; });
  }

  setInterval(function() {
    const paneSheet = document.getElementById("as-pane-sheet");
    if (paneSheet && !document.getElementById("mp-open-manual-btn")) {
      const btn = document.createElement("button");
      btn.id = "mp-open-manual-btn"; btn.type = "button";
      btn.innerText = "🎞️ Собрать вручную по кадрам (без авто-каши)";
      btn.style.cssText = "width:100%;padding:6px;margin-bottom:5px;background:linear-gradient(180deg,#8957e5,#6e40c9);border:1px solid #d2a8ff;border-radius:6px;color:#fff;font-weight:bold;font-size:11px;";
      btn.onclick = window.openManualFramePicker;
      paneSheet.insertBefore(btn, paneSheet.firstChild);
    }

    const mpModal = document.getElementById("manual-picker-modal");
    if (mpModal && mpModal.style.display !== "none") {
      const cv = document.getElementById("mp-live-test-cv");
      const sh = typeof window.getEditingSheet === "function" ? window.getEditingSheet() : null;
      if (cv && sh && typeof window.renderAdvancedSheetCharacter === "function") {
        const g = cv.getContext("2d");
        g.imageSmoothingEnabled = false;
        g.clearRect(0, 0, 54, 54);
        window.renderAdvancedSheetCharacter(g, sh, 27, 50, window._mpClipState || "idle", 0, false, Date.now(), 0.55);
      }
    }
  }, 80);
})();


  window.syncSkeletonSlidersUI = function() {
    const sk = window.getEditingSkeleton();
    if (!sk) return;
    const pt = sk.parts[window._activeBoneKey || "weapon"] || {};
    const a = sk.anim || {};
    if (document.getElementById("sk-sl-bscale")) document.getElementById("sk-sl-bscale").value = pt.scale || 1;
    if (document.getElementById("sk-sl-bdeg")) document.getElementById("sk-sl-bdeg").value = pt.deg || 0;
    if (document.getElementById("sk-sl-walk")) document.getElementById("sk-sl-walk").value = a.walkSwing || 22;
    if (document.getElementById("sk-sl-atk")) document.getElementById("sk-sl-atk").value = a.atkStrike || 75;
    if (document.getElementById("sk-sl-spd")) document.getElementById("sk-sl-spd").value = a.walkSpeed || 1;
  };

  setInterval(function() {
    const paneSkel = document.getElementById("as-pane-skel");
    if (!paneSkel || document.getElementById("sk-fine-sliders-box")) return;

    const box = document.createElement("div");
    box.id = "sk-fine-sliders-box";
    box.style.cssText = "display:flex;flex-direction:column;gap:4px;background:#090c10;border:1px solid #30363d;border-radius:6px;padding:6px;margin-bottom:5px;font-size:10px;";
    box.innerHTML =
      "<div style='display:grid;grid-template-columns:1fr 1fr;gap:6px;'>" +
        "<label style='color:#e9d5ff;'>🔍 Размер кости:<input id='sk-sl-bscale' type='range' min='0.3' max='2.5' step='0.05' value='1' oninput='const sk=window.getEditingSkeleton();const pt=sk.parts[window._activeBoneKey];if(pt){pt.scale=Number(this.value);}' style='width:100%;'></label>" +
        "<label style='color:#e9d5ff;'>🔄 Угол кости:<input id='sk-sl-bdeg' type='range' min='-180' max='180' step='5' value='0' oninput='const sk=window.getEditingSkeleton();const pt=sk.parts[window._activeBoneKey];if(pt){pt.deg=Number(this.value);}' style='width:100%;'></label>" +
      "</div>" +
      "<div style='display:grid;grid-template-columns:1fr 1fr;gap:6px;'>" +
        "<label style='color:#7dd3fc;'>🏃 Размах бега:<input id='sk-sl-walk' type='range' min='0' max='60' step='2' value='22' oninput='const sk=window.getEditingSkeleton();if(sk&&sk.anim){sk.anim.walkSwing=Number(this.value);}' style='width:100%;'></label>" +
        "<label style='color:#fca5a5;'>⚔️ Удар (дуга):<input id='sk-sl-atk' type='range' min='15' max='130' step='5' value='75' oninput='const sk=window.getEditingSkeleton();if(sk&&sk.anim){sk.anim.atkStrike=Number(this.value);sk.anim.atkWindup=-Math.round(Number(this.value)*0.8);}' style='width:100%;'></label>" +
      "</div>" +
      "<div style='display:flex;align-items:center;gap:6px;'>" +
        "<span style='color:#ffe58f;white-space:nowrap;'>⚡ Скорость:</span>" +
        "<input id='sk-sl-spd' type='range' min='0.4' max='2.5' step='0.1' value='1' oninput='const sk=window.getEditingSkeleton();if(sk&&sk.anim){sk.anim.walkSpeed=Number(this.value);sk.anim.atkSpeed=Number(this.value);}' style='flex:1;'>" +
        "<button type='button' onclick='if(window.customSkeletonAnims.length>1&&confirm(\"Удалить этот скелет?\")){window.customSkeletonAnims.splice(window._activeSkelIdx,1);window._activeSkelIdx=0;window.saveSkeletonsToServer();window.renderAnimationStudioUI();}' style='padding:2px 6px;background:#7f1d1d;border:none;border-radius:4px;color:#fff;font-size:9px;'>🗑️</button>" +
      "</div>";

    paneSkel.appendChild(box);
    window.syncSkeletonSlidersUI();

    const bSel = document.getElementById("as-bone-sel");
    if (bSel && !bSel._slSyncBound) {
      bSel._slSyncBound = true;
      bSel.addEventListener("change", window.syncSkeletonSlidersUI);
    }
  }, 250);


// === ПОДДЕРЖКА 5 НАПРАВЛЕНИЙ В РУЧНОМ СБОРЩИКЕ КАДРОВ ===
(function() {
  if (window.__MANUAL_PICKER_DIRS_UI__) return;
  window.__MANUAL_PICKER_DIRS_UI__ = true;
  window._mpClipDir = "down"; // "down" | "down_left" | "left" | "up_left" | "up"

  const DIR_TO_CODE = { down: 0, down_left: 7, left: 2, up_left: 3, up: 4 };

  function ensureClipDirBucket(sh, st, dk) {
    sh.clips = sh.clips || {};
    if (Array.isArray(sh.clips[st])) {
      sh.clips[st] = { down: sh.clips[st].slice() };
    }
    if (!sh.clips[st] || typeof sh.clips[st] !== "object") {
      sh.clips[st] = {};
    }
    if (!Array.isArray(sh.clips[st][dk])) {
      sh.clips[st][dk] = [];
    }
    return sh.clips[st][dk];
  }

  window.setManualPickerDir = function(dk) {
    window._mpClipDir = dk;
    ["down", "down_left", "left", "up_left", "up"].forEach(k => {
      const b = document.getElementById("mp-dir-" + k);
      if (b) {
        b.style.background = (k === dk) ? "#38bdf8" : "#161b22";
        b.style.color = (k === dk) ? "#111" : "#c9d1d9";
        b.style.borderColor = (k === dk) ? "#38bdf8" : "#30363d";
      }
    });
    window.renderManualClipStrip();
  };

  window.addCurrentRectToManualClip = function() {
    const sh = window.getEditingSheet();
    if (!sh) return;
    sh.sheetMode = "manual";
    const st = window._mpClipState || "idle";
    const dk = window._mpClipDir || "down";
    const bucket = ensureClipDirBucket(sh, st, dk);
    bucket.push({
      x: Math.round(window._mpRect.x),
      y: Math.round(window._mpRect.y),
      w: Math.max(4, Math.round(window._mpRect.w)),
      h: Math.max(4, Math.round(window._mpRect.h))
    });
    window._manualFrameCanvasCache = {};
    window.saveSkeletonsToServer();
    window.renderManualClipStrip();
  };

  window.removeManualClipFrame = function(idx) {
    const sh = window.getEditingSheet();
    const st = window._mpClipState || "idle";
    const dk = window._mpClipDir || "down";
    if (!sh || !sh.clips) return;
    const bucket = ensureClipDirBucket(sh, st, dk);
    bucket.splice(idx, 1);
    window.saveSkeletonsToServer();
    window.renderManualClipStrip();
  };

  window.renderManualClipStrip = function() {
    const box = document.getElementById("mp-clip-strip");
    const sh = window.getEditingSheet();
    const img = window._mpImgObj;
    if (!box || !sh) return;
    const st = window._mpClipState || "idle";
    const dk = window._mpClipDir || "down";
    const list = ensureClipDirBucket(sh, st, dk);
    if (!list.length) {
      box.innerHTML = "<div style='color:#8b949e;font-size:10px;padding:6px;'>Нет кадров для направления [" + dk + "]. Выделите и нажмите «➕ Добавить»</div>";
      return;
    }
    box.innerHTML = "";
    list.forEach((r, idx) => {
      const card = document.createElement("div");
      card.style.cssText = "position:relative;background:#161b22;border:1px solid #38bdf8;border-radius:5px;padding:3px;display:flex;flex-direction:column;align-items:center;flex-shrink:0;";
      const cv = document.createElement("canvas");
      cv.width = 40; cv.height = 40;
      cv.style.cssText = "position:static !important;width:38px !important;height:38px !important;image-rendering:pixelated;";
      if (img && img.complete) {
        const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
        g.drawImage(img, r.x, r.y, r.w, r.h, 0, 0, 40, 40);
      }
      const del = document.createElement("button");
      del.type = "button"; del.innerText = "✕";
      del.style.cssText = "position:absolute;top:-4px;right:-4px;background:#7f1d1d;border:none;border-radius:50%;color:#fff;width:15px;height:15px;font-size:9px;padding:0;";
      del.onclick = () => window.removeManualClipFrame(idx);
      const lbl = document.createElement("span");
      lbl.style.cssText = "font-size:8px;color:#7dd3fc;"; lbl.innerText = "#" + (idx + 1);
      card.appendChild(cv); card.appendChild(del); card.appendChild(lbl);
      box.appendChild(card);
    });
  };

  setInterval(function() {
    const m = document.getElementById("manual-picker-modal");
    if (!m || m.style.display === "none") return;

    if (!document.getElementById("mp-dirs-bar")) {
      const stateRow = document.getElementById("mp-st-idle")?.parentElement;
      if (stateRow) {
        const dBar = document.createElement("div");
        dBar.id = "mp-dirs-bar";
        dBar.style.cssText = "display:grid;grid-template-columns:repeat(5,1fr);gap:3px;margin-bottom:5px;";
        dBar.innerHTML =
          '<button type="button" id="mp-dir-down" onclick="window.setManualPickerDir(\'down\')" style="padding:3px 1px;border-radius:4px;border:1px solid #38bdf8;background:#38bdf8;color:#111;font-weight:bold;font-size:9px;">⬇️ Вниз</button>' +
          '<button type="button" id="mp-dir-down_left" onclick="window.setManualPickerDir(\'down_left\')" style="padding:3px 1px;border-radius:4px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:9px;">↙️ Диаг.⬇</button>' +
          '<button type="button" id="mp-dir-left" onclick="window.setManualPickerDir(\'left\')" style="padding:3px 1px;border-radius:4px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:9px;">⬅️ Бок</button>' +
          '<button type="button" id="mp-dir-up_left" onclick="window.setManualPickerDir(\'up_left\')" style="padding:3px 1px;border-radius:4px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:9px;">↖️ Диаг.⬆</button>' +
          '<button type="button" id="mp-dir-up" onclick="window.setManualPickerDir(\'up\')" style="padding:3px 1px;border-radius:4px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:9px;">⬆️ Вверх</button>';
        stateRow.parentElement.insertBefore(dBar, stateRow.nextSibling);
      }
    }

    const cv = document.getElementById("mp-live-test-cv");
    const sh = typeof window.getEditingSheet === "function" ? window.getEditingSheet() : null;
    if (cv && sh && typeof window.renderAdvancedSheetCharacter === "function") {
      const g = cv.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, 54, 54);
      const dCode = DIR_TO_CODE[window._mpClipDir || "down"] ?? 0;
      window.renderAdvancedSheetCharacter(g, sh, 27, 52, window._mpClipState || "idle", dCode, false, Date.now(), 1.15);
    }
  }, 85);
})();
