"use strict";
(function() {
  if (window.__TILES_FAST_LOADER_V1__) return;
  window.__TILES_FAST_LOADER_V1__ = true;

  function resolveHttpBase() {
    if(typeof socket!=="undefined"&&socket?.url)return window.getItemServerBase();
    if (location.port === "8000" || location.protocol === "https:") {
      return location.origin;
    }
    const ws = window.GAME_SERVER_URL || localStorage.getItem("rpg_server_url") || "ws://127.0.0.1:8000";
    return ws.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:").replace(/\/$/, "");
  }

  // 1. Исправляем загрузку атласов с правильного адреса сервера + обработка ошибок
  window.getRawAtlasImage = function(fname) {
    const key = "raw:" + fname;
    if (window.customTileImages && window.customTileImages[key]) {
      return window.customTileImages[key];
    }
    window.customTileImages = window.customTileImages || {};
    const img = new Image();
    img.crossOrigin = "anonymous";
    const src = resolveHttpBase() + "/tiles/" + encodeURIComponent(fname);
    img.onerror = function() {
      img._loadFailed = true;
      const box = document.getElementById("ed-tiles-palette-grid");
      if (box && window.selectedTileSource === fname) {
        box.innerHTML = "<div style='color:#ff7b72;padding:10px;text-align:center;'>⚠️ Не удалось загрузить лист " + fname + ". Проверьте связь или перезалейте файл.</div>";
      }
    };
    img.src = src;
    window.customTileImages[key] = img;
    return img;
  };

  // 2. Быстрая отправка тайлсета на сервер с мгновенным локальным предпросмотром
  window.handleTileFileUpload = function(input) {
    const files = Array.from(input.files || []);
    if (!files.length) return;
    const box = document.getElementById("ed-tiles-palette-grid");
    if (box) box.innerHTML = "<div style='color:#7dd3fc;padding:10px;text-align:center;'>⏳ Оптимизация и отправка листа (" + files.length + ")...</div>";

    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = function(ev) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const tempImg = new Image();
        tempImg.onload = function() {
          // Кэшируем картинку сразу в памяти браузера, чтобы не ждать повторного скачивания
          window.customTileImages = window.customTileImages || {};
          window.customTileImages["raw:" + safeName] = tempImg;

          let dataUrl = ev.target.result;
          // Если файл больше 1.5 МБ и это не мелкий пиксель-арт, сжимаем для быстрой передачи
          if (file.size > 1500000 && (tempImg.naturalWidth > 2048 || tempImg.naturalHeight > 2048)) {
            const c = document.createElement("canvas");
            const scale = 2048 / Math.max(tempImg.naturalWidth, tempImg.naturalHeight);
            c.width = Math.round(tempImg.naturalWidth * scale);
            c.height = Math.round(tempImg.naturalHeight * scale);
            const g = c.getContext("2d");
            g.imageSmoothingEnabled = false;
            g.drawImage(tempImg, 0, 0, c.width, c.height);
            dataUrl = c.toDataURL("image/png");
          }

          if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "uploadTile", name: safeName, dataUrl: dataUrl }));
            window.selectedTileSource = safeName;
            window.selectedTileId = "file:" + safeName;
            if (typeof window.onTilesetSourceChange === "function") {
              setTimeout(() => window.onTilesetSourceChange(safeName), 150);
            }
          }
        };
        tempImg.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
    input.value = "";
  };
})();

// === ПЛАВАЮЩЕЕ ПЕРЕТАСКИВАЕМОЕ ОКНО ПАЛИТРЫ ТАЙЛОВ ===
(function() {
  if (window.__FLOATING_TILE_DOCK_V1__) return;
  window.__FLOATING_TILE_DOCK_V1__ = true;

  function setupFloatingTileDock() {
    const tm = document.getElementById("tile-palette-modal");
    const edBar = document.getElementById("editor-toolbar");
    if (!tm || !edBar || tm._dockedAsFloating) return;
    tm._dockedAsFloating = true;

    // Выносим палитру из основного тулбара в самостоятельное плавающее окно
    document.body.appendChild(tm);
    tm.style.cssText = "display:none;position:fixed;bottom:70px;left:50%;transform:translateX(-50%);width:92vw;max-width:360px;background:rgba(15,20,28,0.95);border:2px solid #d4af37;border-radius:12px;padding:6px 8px 8px 8px;z-index:58;color:#f0f6fc;font-size:11px;box-shadow:0 8px 26px rgba(0,0,0,0.92);backdrop-filter:blur(3px);max-height:82vh;overflow-y:auto;";

    // Добавляем верхнюю панель перетаскивания и сворачивания
    const header = document.createElement("div");
    header.id = "tile-dock-drag-handle";
    header.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:3px 4px 5px 4px;margin-bottom:5px;border-bottom:1px solid rgba(212,175,55,0.35);cursor:move;touch-action:none;user-select:none;";
    header.innerHTML =
      "<span style='font-weight:bold;color:#ffe58f;font-size:11px;'>⠿ 🎨 Палитра тайлов (тяни за шапку)</span>" +
      "<div style='display:flex;gap:4px;'>" +
        "<button type='button' id='tile-dock-min-btn' style='padding:2px 8px;background:#232933;border:1px solid #d4af37;border-radius:5px;color:#ffe58f;font-weight:bold;font-size:11px;'>—</button>" +
        "<button type='button' id='tile-dock-close-btn' style='padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;font-size:11px;'>✕</button>" +
      "</div>";
    tm.insertBefore(header, tm.firstChild);

    // Оборачиваем внутренности палитры в сворачиваемый контейнер
    const bodyWrap = document.createElement("div");
    bodyWrap.id = "tile-dock-body-wrap";
    while (tm.children.length > 1) {
      const ch = tm.children[1];
      // Нижнюю кнопку закрытия меняем на "Свернуть в полоску", чтобы палитра не терялась
      if (ch.tagName === "BUTTON" && ch.textContent && ch.textContent.includes("Рисовать выбранным")) {
        ch.innerText = "🔽 Свернуть палитру (рисовать на карте)";
        ch.style.background = "#1f6feb";
        ch.onclick = function() { toggleMinimizeDock(true); };
      }
      bodyWrap.appendChild(ch);
    }
    tm.appendChild(bodyWrap);

    function toggleMinimizeDock(forceMin) {
      const isMin = (typeof forceMin === "boolean") ? forceMin : (bodyWrap.style.display !== "none");
      bodyWrap.style.display = isMin ? "none" : "block";
      const minBtn = document.getElementById("tile-dock-min-btn");
      if (minBtn) minBtn.innerText = isMin ? "▢" : "—";
    }

    document.getElementById("tile-dock-min-btn").onclick = function(e) {
      e.stopPropagation();
      toggleMinimizeDock();
    };
    document.getElementById("tile-dock-close-btn").onclick = function(e) {
      e.stopPropagation();
      tm.style.display = "none";
    };

    // Логика перетаскивания пальцем и мышкой по экрану
    let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

    function onDragStart(cx, cy) {
      dragging = true;
      const r = tm.getBoundingClientRect();
      tm.style.transform = "none";
      tm.style.bottom = "auto";
      tm.style.left = r.left + "px";
      tm.style.top = r.top + "px";
      startX = cx; startY = cy;
      origLeft = r.left; origTop = r.top;
    }

    function onDragMove(cx, cy) {
      if (!dragging) return;
      const maxL = Math.max(0, window.innerWidth - tm.offsetWidth);
      const maxT = Math.max(0, window.innerHeight - 40);
      tm.style.left = Math.max(0, Math.min(maxL, origLeft + (cx - startX))) + "px";
      tm.style.top = Math.max(0, Math.min(maxT, origTop + (cy - startY))) + "px";
    }

    header.addEventListener("touchstart", function(e) {
      if (e.target.tagName === "BUTTON") return;
      const t = e.touches[0];
      onDragStart(t.clientX, t.clientY);
    }, { passive: true });

    window.addEventListener("touchmove", function(e) {
      if (!dragging) return;
      const t = e.touches[0];
      onDragMove(t.clientX, t.clientY);
    }, { passive: true });

    window.addEventListener("touchend", function() { dragging = false; });

    header.addEventListener("mousedown", function(e) {
      if (e.target.tagName === "BUTTON") return;
      onDragStart(e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", function(e) { if (dragging) onDragMove(e.clientX, e.clientY); });
    window.addEventListener("mouseup", function() { dragging = false; });

    // Автоматически сворачиваем верхний тулбар при открытии палитры тайлов, чтобы освободить обзор карты
    const origOpenPalette = window.openTilePalette;
    window.openTilePalette = function() {
      if (typeof origOpenPalette === "function") origOpenPalette();
      toggleMinimizeDock(false);
      const grid = document.getElementById("dev-tiles-grid");
      const gBtn = document.getElementById("dev-grid-toggle");
      if (grid && grid.style.display !== "none") {
        grid.style.display = "none";
        if (gBtn) gBtn.innerText = "Плитки";
      }
    };
  }

  setInterval(setupFloatingTileDock, 300);
})();

// === РЕЗКИЙ ПИКСЕЛЬНЫЙ РЕНДЕР (УБИРАЕМ МЫЛО И РАЗМЫТИЕ ТАЙЛОВ) ===
(function() {
  if (window.__CRISP_PIXEL_RENDER_V1__) return;
  window.__CRISP_PIXEL_RENDER_V1__ = true;

  // 3. Отрисовка тайлов из атласа без мыльного сдвига на 0.5px
  const origDrawCell = window.drawSingleTileCell;
  window.drawSingleTileCell = function(targetCtx, tileId, dx, dy, dw, dh) {
    if (targetCtx) targetCtx.imageSmoothingEnabled = false;
    if (tileId && tileId.startsWith("atlas:") && typeof window.getRawAtlasImage === "function") {
      const parts = tileId.slice(6).split("|");
      const fname = parts[0];
      const [sx, sy, sw, sh] = (parts[1] || "0,0,32,32").split(",").map(Number);
      const img = window.getRawAtlasImage(fname);
      if (img && img.complete && img.naturalWidth > 0 && sx>=0 && sy>=0 && sw>0 && sh>0 && sx+sw<=img.naturalWidth && sy+sh<=img.naturalHeight) {
        targetCtx.drawImage(img, sx, sy, sw, sh, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
      }
      return;
    }
    if (typeof origDrawCell === "function") origDrawCell(targetCtx, tileId, dx, dy, dw, dh);
  };

  // Пересобираем кэш текущей карты сразу с резкими пикселями
  window._mapCacheDirty = true;
})();
