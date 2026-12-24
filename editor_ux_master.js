"use strict";
(function() {
  
setInterval(function() {
  if (window._edCategoryTab === "entities") {
    const b = document.getElementById("br-anim-studio");
    if (b) b.style.display = "flex";
  }
}, 250);


setInterval(function() {
  const grid = document.getElementById("dev-tiles-grid");
  if (grid && !document.getElementById("br-anim-studio")) {
    const btn = document.createElement("button");
    btn.id = "br-anim-studio"; btn.type = "button";
    btn.style.cssText = "padding:7px 4px;border-radius:8px;border:1px solid #f472b6;background:#2d1226;color:#fbcfe8;font-size:11px;display:none;flex-direction:column;align-items:center;gap:2px;";
    btn.innerHTML = "<span style='font-size:15px;'>🦴</span><span>Анимация</span>";
    btn.onclick = function() {
      if (typeof window.openAnimationStudio === "function") return window.openAnimationStudio();
      if (window.__LAST_OTA_FILES__ && window.__LAST_OTA_FILES__["animation_studio.js"]) {
        try { (0, eval)(window.__LAST_OTA_FILES__["animation_studio.js"]); } catch(e) { alert("Ошибка: " + e.message); }
        if (typeof window.openAnimationStudio === "function") window.openAnimationStudio();
      }
    };
    grid.appendChild(btn);
  }
  const b = document.getElementById("br-anim-studio");
  
}, 250);


window.switchEditorCategoryTab = function(cat) {
  window._edCategoryTab = cat;
  ["map", "entities", "content", "tools"].forEach(k => {
    const b = document.getElementById("ed-cat-" + k);
    if (b) { b.style.background = (k === cat) ? "#d4af37" : "#161b22"; b.style.color = (k === cat) ? "#111" : "#c9d1d9"; b.style.borderColor = (k === cat) ? "#d4af37" : "#30363d"; }
  });
  const groups = {
    map: ["br-tile", "br-portal", "br-atmosphere", "br-spawn"],
    entities: ["br-mob", "br-npc", "br-merchant", "br-mob-skins", "br-anim-studio"],
    content: ["br-interactive", "br-items-db", "br-loot", "br-skills-ed"],
    tools: ["br-move", "ed-region-select-btn", "ed-region-copy-btn", "ed-region-paste-btn", "br-erase", "br-gm-live"]
  };
  const grid = document.getElementById("dev-tiles-grid");
  if (!grid) return;
  const allowed = new Set(groups[cat] || []);
  Array.from(grid.children).forEach(btn => { btn.style.display = allowed.has(btn.id) ? "flex" : "none"; });
};

if (window.__EDITOR_UX_MASTER_V1__) return;
  window.__EDITOR_UX_MASTER_V1__ = true;

  window._edCategoryTab = "map";
  window._edMiniMode = false;

  // 1. Единый закрыватель всех окон редактора (чтобы не накладывались друг на друга)
  window.closeAllEditorSubWindows = function(exceptId) {
    const ids = [
      "char-spawn-modal", "tile-palette-modal", "portal-builder-modal",
      "skills-editor-modal", "items-db-modal", "forge-modal",
      "mob-builder-pro-modal", "quest-builder-pro-modal",
      "interactive-builder-modal", "gm-live-modal",
      "atmosphere-prefabs-modal", "sprite-manager-modal", "anim-studio-modal"
    ];
    ids.forEach(id => {
      if (id === exceptId) return;
      const el = document.getElementById(id);
      if (el) el.style.display = "none";
    });
    if (typeof isUiOpen !== "undefined") isUiOpen = false;
  };

  // Выносим встроенные окна (Вещи, Навыки, Порталы, Торговец) в самостоятельные плавающие модалки по центру
  function promoteEmbeddedModal(id) {
    const el = document.getElementById(id);
    if (!el || el._promotedToFloating) return;
    el._promotedToFloating = true;
    document.body.appendChild(el);
    el.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:360px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:9px 10px;z-index:64;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.94);max-height:78vh;overflow-y:auto;";
  }

  // 2. Компактная плавающая кнопка сворачивания всего редактора в угол экрана
  function mountMiniFloatingToggle() {
    if (document.getElementById("ed-mini-fab")) return;
    const fab = document.createElement("button");
    fab.id = "ed-mini-fab";
    fab.type = "button";
    fab.innerHTML = "🛠️";
    fab.title = "Развернуть панель редактора";
    fab.style.cssText = "display:none;position:fixed;top:12px;left:50%;transform:translateX(-50%);width:44px;height:44px;border-radius:50%;background:linear-gradient(180deg,#8e44ad,#5b2c6f);border:2px solid #d4af37;color:#ffe58f;font-size:20px;z-index:56;box-shadow:0 4px 16px rgba(0,0,0,0.85);align-items:center;justify-content:center;";
    fab.onclick = function() {
      window.setEditorMiniMode(false);
    };
    document.body.appendChild(fab);
  }

  window.setEditorMiniMode = function(mini) {
    window._edMiniMode = Boolean(mini);
    const bar = document.getElementById("editor-toolbar");
    const fab = document.getElementById("ed-mini-fab");
    if (!window.isEditorMode) {
      if (bar) bar.style.display = "none";
      if (fab) fab.style.display = "none";
      return;
    }
    if (window._edMiniMode) {
      if (bar) bar.style.display = "none";
      if (fab) fab.style.display = "flex";
    } else {
      if (bar) bar.style.display = "flex";
      if (fab) fab.style.display = "none";
    }
  };

  // 3. Зум карты щипком двумя пальцами (Pinch-to-Zoom)
  if (typeof canvas !== "undefined" && !window._pinchZoomBound) {
    window._pinchZoomBound = true;
    let initialPinchDist = 0;
    let initialZoom = 0.75;

    canvas.addEventListener("touchstart", function(e) {
      if (e.touches && e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        initialPinchDist = Math.hypot(dx, dy);
        initialZoom = (typeof ZOOM !== "undefined") ? ZOOM : 0.75;
      }
    }, { passive: true });

    canvas.addEventListener("touchmove", function(e) {
      if (e.touches && e.touches.length === 2 && initialPinchDist > 10) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const curDist = Math.hypot(dx, dy);
        const ratio = curDist / initialPinchDist;
        const nextZ = Math.round(Math.max(0.25, Math.min(1.6, initialZoom * ratio)) * 100) / 100;
        if (typeof ZOOM !== "undefined") ZOOM = nextZ;
        const lbl = document.getElementById("zoom-value-label");
        if (lbl) lbl.innerText = Math.round(nextZ * 100) + "%";
      }
    }, { passive: false });

    canvas.addEventListener("touchend", function(e) {
      if (!e.touches || e.touches.length < 2) initialPinchDist = 0;
    }, { passive: true });
  }

  // 4. Группировка кнопок панели разработчика по 4 вкладкам
  const TAB_GROUPS = {
    map: ["br-tile", "br-portal", "br-atmosphere", "br-spawn"],
    entities: ["br-mob", "br-npc", "br-merchant", "br-mob-skins", "br-anim-studio"],
    content: ["br-interactive", "br-items-db", "br-loot", "br-skills-ed"],
    tools: ["br-move", "ed-region-select-btn", "ed-region-copy-btn", "ed-region-paste-btn", "br-erase", "br-gm-live"]
  };

  window.switchEditorCategoryTab = function(cat) {
    window._edCategoryTab = cat;
    ["map", "entities", "content", "tools"].forEach(k => {
      const b = document.getElementById("ed-cat-" + k);
      if (b) {
        b.style.background = (k === cat) ? "#d4af37" : "#161b22";
        b.style.color = (k === cat) ? "#111" : "#c9d1d9";
        b.style.borderColor = (k === cat) ? "#d4af37" : "#30363d";
      }
    });
    const grid = document.getElementById("dev-tiles-grid");
    if (!grid) return;
    const allowed = new Set(TAB_GROUPS[cat] || []);
    Array.from(grid.children).forEach(btn => {
      btn.style.display = allowed.has(btn.id) ? "flex" : "none";
    });
  };

  // 5. Единый Инспектор по тапу (редактирование Торговца, Портала или Объекта по нажатию на карту)
  if (typeof canvas !== "undefined" && !window._uxInspectorTapBound) {
    window._uxInspectorTapBound = true;
    canvas.addEventListener("touchstart", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      if (window.editorBrush === "erase" || window.editorBrush === "region_select" || window.editorBrush === "region_paste") return;
      if (window.editorBrush === "tile" && window._tileDrawMode && window._tileDrawMode !== "picker") return;

      const t = e.touches && e.touches.item(0);
      if (!t) return;
      const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
      const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
      const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);

      // А) Тап по Торговцу
      const merch = Array.isArray(enemies) ? enemies.find(en => en && en.alive && en.isNpc && en.npcData && en.npcData.isMerchant && en.gx === cgx && en.gy === cgy) : null;
      if (merch) {
        e.stopImmediatePropagation();
        window.closeAllEditorSubWindows("char-spawn-modal");
        window.editorMerchantItems = JSON.parse(JSON.stringify(merch.npcData.shopItems || []));
        if (typeof window.openCharSetup === "function") window.openCharSetup("merchant");
        const nm = document.getElementById("ed-merch-name");
        if (nm) nm.value = merch.npcData.name || "Купец";
        window._editingMerchantObj = merch;
        const okBtn = document.querySelector("#char-spawn-modal button[onclick*='applyCharPresetAndReady']");
        if (okBtn) {
          okBtn.innerText = "💾 Обновить лавку торговца";
          okBtn.onclick = function() {
            merch.npcData.name = document.getElementById("ed-merch-name")?.value.trim() || "Купец";
            merch.npcData.shopItems = JSON.parse(JSON.stringify(window.editorMerchantItems || []));
            window._editingMerchantObj = null;
            okBtn.innerText = "✅ Готово (тапайте по карте)";
            okBtn.onclick = window.applyCharPresetAndReady;
            document.getElementById("char-spawn-modal").style.display = "none";
            if (typeof window.saveEditorMapToServer === "function") window.saveEditorMapToServer();
            if (typeof addChatLine === "function") addChatLine("", "✅ Лавка «" + merch.npcData.name + "» обновлена!", "#2ecc71");
          };
        }
        return;
      }

      // Б) Тап по Порталу / Полосе перехода
      const pt = Array.isArray(window.customPortals) ? window.customPortals.find(p => {
        const pw = Number(p.w) || 1, ph = Number(p.h) || 1;
        return cgx >= p.gx && cgx < (p.gx + pw) && cgy >= p.gy && cgy < (p.gy + ph);
      }) : null;
      if (pt && window.editorBrush === "move") {
        e.stopImmediatePropagation();
        window.closeAllEditorSubWindows("portal-builder-modal");
        if (typeof window.openPortalBuilder === "function") window.openPortalBuilder();
        if (document.getElementById("ed-pt-name")) document.getElementById("ed-pt-name").value = pt.name || "Портал";
        if (document.getElementById("ed-pt-target-map")) document.getElementById("ed-pt-target-map").value = pt.targetMapId || "default";
        if (document.getElementById("ed-pt-gx")) document.getElementById("ed-pt-gx").value = pt.targetGx ?? 9;
        if (document.getElementById("ed-pt-gy")) document.getElementById("ed-pt-gy").value = pt.targetGy ?? 17;
        if (typeof addChatLine === "function") addChatLine("", "🌀 Редактирование портала «" + (pt.name || "Портал") + "»", "#7dd3fc");
        return;
      }
    }, true);
  }

  // Перехват открытия под-окон, чтобы они всегда закрывали соседей
  ["openTilePalette", "openPortalBuilder", "openSkillsEditor", "openItemsDbModal", "openMobBuilderPro", "openQuestBuilderPro", "openInteractiveBuilder", "openGmLivePanel", "openAtmosphereModal", "openSpriteManagerModal"].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig === "function" && !orig._uxWrapped) {
      const wrapped = function(...args) {
        window.closeAllEditorSubWindows();
        return orig.apply(this, args);
      };
      wrapped._uxWrapped = true;
      window[fnName] = wrapped;
    }
  });

  setInterval(function() {
    mountMiniFloatingToggle();
    ["char-spawn-modal", "portal-builder-modal", "skills-editor-modal", "items-db-modal"].forEach(promoteEmbeddedModal);

    if (!window.isEditorMode && window._edMiniMode) {
      window._edMiniMode = false;
      const fab = document.getElementById("ed-mini-fab");
      if (fab) fab.style.display = "none";
    }

    const bar = document.getElementById("editor-toolbar");
    const grid = document.getElementById("dev-tiles-grid");
    if (bar && grid && !document.getElementById("ed-category-tabs")) {
      const topRow = bar.firstElementChild;
      if (topRow && topRow.lastElementChild) {
        const minBtn = document.createElement("button");
        minBtn.type = "button";
        minBtn.innerText = "👁️";
        minBtn.title = "Свернуть панель в иконку (освободить экран)";
        minBtn.style.cssText = "padding:3px 7px;border-radius:6px;border:1px solid #38bdf8;background:#0f2537;color:#7dd3fc;font-size:11px;font-weight:bold;";
        minBtn.onclick = function() { window.setEditorMiniMode(true); };
        topRow.lastElementChild.insertBefore(minBtn, topRow.lastElementChild.firstChild);
      }

      const tabs = document.createElement("div");
      tabs.id = "ed-category-tabs";
      tabs.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:4px;";
      tabs.innerHTML =
        '<button type="button" id="ed-cat-map" onclick="window.switchEditorCategoryTab(\'map\')" style="padding:4px 2px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:10px;">🏗️ Карта</button>' +
        '<button type="button" id="ed-cat-entities" onclick="window.switchEditorCategoryTab(\'entities\')" style="padding:4px 2px;border-radius:6px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:10px;">👥 Мобы/NPC</button>' +
        '<button type="button" id="ed-cat-content" onclick="window.switchEditorCategoryTab(\'content\')" style="padding:4px 2px;border-radius:6px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:10px;">🎒 Контент</button>' +
        '<button type="button" id="ed-cat-tools" onclick="window.switchEditorCategoryTab(\'tools\')" style="padding:4px 2px;border-radius:6px;border:1px solid #30363d;background:#161b22;color:#c9d1d9;font-weight:bold;font-size:10px;">🛠️ Инструм.</button>';
      bar.insertBefore(tabs, grid);
    }
    if (document.getElementById("ed-category-tabs")) {
      window.switchEditorCategoryTab(window._edCategoryTab || "map");
    }
  }, 350);
})();
