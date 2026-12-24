"use strict";
(function() {
  if (window.__VISUAL_ATLAS_CUTTER_V1__) return;
  window.__VISUAL_ATLAS_CUTTER_V1__ = true;

  window._cutterZoom = 1.0;
  window._cutterDragStart = null;
  window._cutterImgObj = null;

  window.openVisualAtlasCutter = function() {
    const sh = (typeof window.getEditingSheet === "function") ? window.getEditingSheet() : null;
    if (!sh || !sh.imgUrl) {
      alert("Сначала загрузите картинку атласа кнопкой «📤 Лист»!");
      return;
    }
    mountVisualCutterModal();
    const modal = document.getElementById("visual-cutter-modal");
    modal.style.display = "block";

    const img = new Image();
    img.crossOrigin = "anonymous";
    const base = typeof window.getItemServerBase === "function" ? window.getItemServerBase() : location.origin;
    img.onload = function() {
      window._cutterImgObj = img;
      if (!sh.cropW || sh.cropW <= 0) {
        sh.cropX = 0; sh.cropY = 0;
        sh.cropW = img.naturalWidth; sh.cropH = img.naturalHeight;
      }
      window.syncCutterInputsFromSheet(sh);
      window.renderVisualCutterCanvas();
    };
    img.src = sh.imgUrl.startsWith("http") ? sh.imgUrl : (base + sh.imgUrl);
  };

  window.syncCutterInputsFromSheet = function(sh) {
    if (!sh) return;
    document.getElementById("vc-name").value = sh.name || "Монстр";
    document.getElementById("vc-cx").value = sh.cropX || 0;
    document.getElementById("vc-cy").value = sh.cropY || 0;
    document.getElementById("vc-cw").value = sh.cropW || 100;
    document.getElementById("vc-ch").value = sh.cropH || 100;
    document.getElementById("vc-cols").value = sh.cols || 6;
    document.getElementById("vc-rows").value = sh.rows || 6;
    document.getElementById("vc-mode").value = sh.sheetMode || "block6x6";
  };

  window.applyCutterInputsToSheet = function() {
    const sh = window.getEditingSheet();
    if (!sh) return;
    sh.name = document.getElementById("vc-name").value.trim() || sh.name;
    sh.cropX = Math.max(0, Number(document.getElementById("vc-cx").value) || 0);
    sh.cropY = Math.max(0, Number(document.getElementById("vc-cy").value) || 0);
    sh.cropW = Math.max(8, Number(document.getElementById("vc-cw").value) || 64);
    sh.cropH = Math.max(8, Number(document.getElementById("vc-ch").value) || 64);
    sh.offX = 0; sh.offY = 0;
    sh.cols = Math.max(1, Math.min(32, Number(document.getElementById("vc-cols").value) || 6));
    sh.rows = Math.max(1, Math.min(32, Number(document.getElementById("vc-rows").value) || 6));
    sh.sheetMode = document.getElementById("vc-mode").value || "block6x6";
    window._sheetAnimCache = {};
    window.renderVisualCutterCanvas();
  };

  window.saveCutBlockAsNewMob = function() {
    const cur = window.getEditingSheet();
    if (!cur) return;
    window.applyCutterInputsToSheet();
    const copy = JSON.parse(JSON.stringify(cur));
    copy.id = "sheet_" + Date.now();
    copy.name = document.getElementById("vc-name").value.trim() || ("Вырезка #" + Date.now());
    window.customSkeletonAnims.push(copy);
    window._activeSheetIdx = window.getSheetAnimsList().length - 1;
    window._sheetAnimCache = {};
    if (typeof window.saveSkeletonsToServer === "function") window.saveSkeletonsToServer();
    if (typeof window.renderSheetStudioUI === "function") window.renderSheetStudioUI();
    if (typeof addChatLine === "function") addChatLine("", "✂️ Вырезан и добавлен моб «" + copy.name + "»!", "#2ecc71");
  };

  window.renderVisualCutterCanvas = function() {
    const cv = document.getElementById("vc-atlas-canvas");
    const img = window._cutterImgObj;
    const sh = window.getEditingSheet();
    if (!cv || !img || !sh) return;

    const z = window._cutterZoom || 1.0;
    const maxPreviewW = Math.min(340, window.innerWidth - 36);
    const baseScale = maxPreviewW / img.naturalWidth;
    const sc = baseScale * z;

    cv.width = Math.round(img.naturalWidth * sc);
    cv.height = Math.round(img.naturalHeight * sc);
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);

    // Затемняем всё вокруг выбранной рамки
    const rx = (sh.cropX || 0) * sc;
    const ry = (sh.cropY || 0) * sc;
    const rw = (sh.cropW || img.naturalWidth) * sc;
    const rh = (sh.cropH || img.naturalHeight) * sc;

    g.fillStyle = "rgba(0, 0, 0, 0.58)";
    g.fillRect(0, 0, cv.width, ry);
    g.fillRect(0, ry + rh, cv.width, cv.height - (ry + rh));
    g.fillRect(0, ry, rx, rh);
    g.fillRect(rx + rw, ry, cv.width - (rx + rw), rh);

    // Рисуем внутреннюю сетку нарезки (Колонки x Строки)
    const cols = Math.max(1, Number(sh.cols) || 6);
    const rows = Math.max(1, Number(sh.rows) || 6);
    const cellW = rw / cols;
    const cellH = rh / rows;

    g.strokeStyle = "rgba(56, 189, 248, 0.75)";
    g.lineWidth = 1;
    for (let c = 1; c < cols; c++) {
      g.beginPath(); g.moveTo(rx + c * cellW, ry); g.lineTo(rx + c * cellW, ry + rh); g.stroke();
    }
    for (let r = 1; r < rows; r++) {
      g.beginPath(); g.moveTo(rx, ry + r * cellH); g.lineTo(rx + rw, ry + r * cellH); g.stroke();
    }

    // Внешняя зелёная рамка выделения
    g.strokeStyle = "#2ecc71";
    g.lineWidth = 2;
    g.strokeRect(rx, ry, rw, rh);
  };

  function mountVisualCutterModal() {
    if (document.getElementById("visual-cutter-modal")) return;
    const m = document.createElement("div");
    m.id = "visual-cutter-modal";
    m.style.cssText = "display:none;position:fixed;top:44px;left:50%;transform:translateX(-50%);width:94vw;max-width:375px;background:rgba(15,20,28,0.99);border:2px solid #2ecc71;border-radius:12px;padding:8px 10px;z-index:68;color:#f0f6fc;font-size:11px;box-shadow:0 8px 32px rgba(0,0,0,0.96);max-height:86vh;overflow-y:auto;";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(46,204,113,0.35);padding-bottom:5px;margin-bottom:5px;">' +
        '<span style="font-weight:bold;color:#7ee787;font-size:12px;">✂️ Вырезка существа из атласа</span>' +
        '<div style="display:flex;gap:4px;">' +
          '<button type="button" onclick="window._cutterZoom=Math.max(0.5,(window._cutterZoom||1)-0.25);window.renderVisualCutterCanvas();" style="padding:2px 7px;background:#21262d;border:1px solid #484f58;border-radius:4px;color:#fff;">−</button>' +
          '<button type="button" onclick="window._cutterZoom=Math.min(3,(window._cutterZoom||1)+0.25);window.renderVisualCutterCanvas();" style="padding:2px 7px;background:#21262d;border:1px solid #484f58;border-radius:4px;color:#fff;">+</button>' +
          '<button type="button" onclick="document.getElementById(\'visual-cutter-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>' +
        '</div>' +
      '</div>' +
      '<div style="font-size:10px;color:#7dd3fc;margin-bottom:4px;">👆 Проведите пальцем по нужной области на картинке ниже:</div>' +
      '<div id="vc-scroll-box" style="max-height:210px;overflow:auto;background:#090c10;border:1px solid #30363d;border-radius:6px;margin-bottom:6px;text-align:center;">' +
        '<canvas id="vc-atlas-canvas" style="position:static !important;display:inline-block;touch-action:none;"></canvas>' +
      '</div>' +
      '<div style="display:flex;gap:4px;margin-bottom:5px;">' +
        '<input id="vc-name" type="text" placeholder="Имя (напр. Лесной Волк)" style="flex:1.3;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;font-weight:bold;">' +
        '<select id="vc-mode" onchange="window.applyCutterInputsToSheet()" style="flex:1.2;padding:4px;background:#0d1117;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;">' +
          '<option value="block6x6">6 строк (Покой/Шаг/Бег/Удар/Урон/Смерть)</option>' +
          '<option value="set8x2">Сет 8×2 (16×6 направлений)</option>' +
          '<option value="states3">3 строки (Покой/Бег/Атака)</option>' +
          '<option value="loop">1 цикл (все кадры подряд)</option>' +
        '</select>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:3px;margin-bottom:6px;font-size:9px;">' +
        '<label>X:<input id="vc-cx" type="number" onchange="window.applyCutterInputsToSheet()" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:3px;"></label>' +
        '<label>Y:<input id="vc-cy" type="number" onchange="window.applyCutterInputsToSheet()" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:3px;"></label>' +
        '<label>Шир:<input id="vc-cw" type="number" onchange="window.applyCutterInputsToSheet()" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:3px;"></label>' +
        '<label>Выс:<input id="vc-ch" type="number" onchange="window.applyCutterInputsToSheet()" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:3px;"></label>' +
        '<label>Кол:<input id="vc-cols" type="number" min="1" max="32" onchange="window.applyCutterInputsToSheet()" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #2ecc71;color:#7ee787;border-radius:3px;"></label>' +
        '<label>Стр:<input id="vc-rows" type="number" min="1" max="32" onchange="window.applyCutterInputsToSheet()" style="width:100%;box-sizing:border-box;padding:3px;background:#0d1117;border:1px solid #2ecc71;color:#7ee787;border-radius:3px;"></label>' +
      '</div>' +
      '<div style="display:flex;gap:5px;">' +
        '<button type="button" onclick="window.saveCutBlockAsNewMob()" style="flex:1.4;padding:6px;background:#8957e5;border:none;border-radius:6px;color:#fff;font-weight:bold;">➕ Сохранить как нового моба</button>' +
        '<button type="button" onclick="window.applyCutterInputsToSheet();window.saveSkeletonsToServer();document.getElementById(\'visual-cutter-modal\').style.display=\'none\';" style="flex:1;padding:6px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;">✅ Обновить текущий</button>' +
      '</div>';
    document.body.appendChild(m);

    const cv = document.getElementById("vc-atlas-canvas");
    const getAtlasCoords = (touch) => {
      const rect = cv.getBoundingClientRect();
      const img = window._cutterImgObj;
      if (!img || !rect.width) return { x: 0, y: 0 };
      const sx = img.naturalWidth / rect.width;
      const sy = img.naturalHeight / rect.height;
      return {
        x: Math.max(0, Math.min(img.naturalWidth, Math.round((touch.clientX - rect.left) * sx))),
        y: Math.max(0, Math.min(img.naturalHeight, Math.round((touch.clientY - rect.top) * sy)))
      };
    };

    cv.addEventListener("touchstart", function(e) {
      e.preventDefault();
      window._cutterDragStart = getAtlasCoords(e.touches[0]);
    }, { passive: false });

    cv.addEventListener("touchmove", function(e) {
      if (!window._cutterDragStart) return;
      e.preventDefault();
      const cur = getAtlasCoords(e.touches[0]);
      const sh = window.getEditingSheet();
      if (!sh) return;
      sh.cropX = Math.min(window._cutterDragStart.x, cur.x);
      sh.cropY = Math.min(window._cutterDragStart.y, cur.y);
      sh.cropW = Math.max(12, Math.abs(cur.x - window._cutterDragStart.x));
      sh.cropH = Math.max(12, Math.abs(cur.y - window._cutterDragStart.y));
      sh.offX = 0; sh.offY = 0;
      window.syncCutterInputsFromSheet(sh);
      window.renderVisualCutterCanvas();
    }, { passive: false });

    cv.addEventListener("touchend", function() {
      window._cutterDragStart = null;
      window._sheetAnimCache = {};
    });
  }

  window.deleteCurrentAnimSheet = function() {
    const sh = window.getEditingSheet();
    if (!sh) return;
    if (confirm("Удалить анимацию «" + sh.name + "» из базы?")) {
      window.customSkeletonAnims = window.customSkeletonAnims.filter(x => x.id !== sh.id);
      window._activeSheetIdx = 0;
      if (typeof window.saveSkeletonsToServer === "function") window.saveSkeletonsToServer();
      if (typeof window.renderSheetStudioUI === "function") window.renderSheetStudioUI();
    }
  };

  setInterval(function() {
    const sel = document.getElementById("as-sheet-sel");
    if (sel && sel.parentElement && !document.getElementById("vc-open-btn")) {
      const cutBtn = document.createElement("button");
      cutBtn.id = "vc-open-btn"; cutBtn.type = "button";
      cutBtn.innerText = "✂️ Вырезать";
      cutBtn.style.cssText = "padding:4px 7px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;font-size:10px;white-space:nowrap;";
      cutBtn.onclick = window.openVisualAtlasCutter;

      const delBtn = document.createElement("button");
      delBtn.id = "vc-del-btn"; delBtn.type = "button";
      delBtn.innerText = "🗑️";
      delBtn.style.cssText = "padding:4px 6px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-size:10px;";
      delBtn.onclick = window.deleteCurrentAnimSheet;

      sel.parentElement.appendChild(cutBtn);
      sel.parentElement.appendChild(delBtn);
    }
  }, 350);

  setInterval(function() {
    const m = document.getElementById("visual-cutter-modal");
    if (!m || m.style.display === "none") return;
    let pBox = document.getElementById("vc-live-preview-row");
    if (!pBox) {
      pBox = document.createElement("div");
      pBox.id = "vc-live-preview-row";
      pBox.style.cssText = "display:flex;align-items:center;gap:8px;background:#090c10;border:1px solid #30363d;border-radius:6px;padding:4px 6px;margin-bottom:5px;";
      pBox.innerHTML =
        "<canvas id='vc-live-cv' width='64' height='64' style='position:static !important;width:58px !important;height:58px !important;background:#14181f;border:1px solid #2ecc71;border-radius:4px;image-rendering:pixelated;flex-shrink:0;'></canvas>" +
        "<div style='display:flex;gap:4px;flex:1;flex-wrap:wrap;'>" +
          "<button type='button' onclick=\"window._studioPreviewState='idle'\" style='flex:1;padding:4px;background:#1c222b;border:1px solid #484f58;color:#fff;border-radius:4px;font-size:10px;'>🧍 Покой</button>" +
          "<button type='button' onclick=\"window._studioPreviewState='walk'\" style='flex:1;padding:4px;background:#1c222b;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;font-size:10px;'>🏃 Бег</button>" +
          "<button type='button' onclick=\"window._studioPreviewState='attack'\" style='flex:1;padding:4px;background:#3a1c1c;border:1px solid #ef4444;color:#fca5a5;border-radius:4px;font-size:10px;'>⚔️ Атака</button>" +
        "</div>";
      m.insertBefore(pBox, m.lastElementChild);
    }
    const cv = document.getElementById("vc-live-cv");
    const sh = typeof window.getEditingSheet === "function" ? window.getEditingSheet() : null;
    if (cv && sh && typeof window.renderAdvancedSheetCharacter === "function") {
      const g = cv.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, 64, 64);
      window.renderAdvancedSheetCharacter(g, sh, 32, 58, window._studioPreviewState || "walk", 0, false, Date.now(), 0.55);
    }
  }, 70);

})();
