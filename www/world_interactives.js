"use strict";
(function() {
  if (window.__WORLD_INTERACTIVES_V1__) return;
  window.__WORLD_INTERACTIVES_V1__ = true;

  window.worldInteractives = window.worldInteractives || [];
  window.interactivePreset = window.interactivePreset || {
    kind: "chest", // "chest" | "fountain" | "door"
    name: "Сундук с добром",
    gold: 75,
    dbItemIdx: -1,
    respawnSec: 60,
    bossTag: ""
  };

  // 1. Отрисовка сундуков, фонтанов и дверей-триггеров на карте
  const prevDrawObs = window.drawAllObstacles;
  window.drawAllObstacles = function() {
    if (typeof prevDrawObs === "function") prevDrawObs();
    if (!Array.isArray(window.worldInteractives) || typeof ctx === "undefined") return;

    const now = Date.now();
    window.worldInteractives.forEach(obj => {
      if (!obj) return;
      const cx = OX + obj.gx * TILE_SIZE + TILE_SIZE / 2;
      const cy = OY + obj.gy * TILE_SIZE + TILE_SIZE / 2;
      const isClosed = (obj.cooldownUntil && obj.cooldownUntil > now) || (obj.kind === "door" && !obj.opened);

      ctx.save();
      if (obj.kind === "chest") {
        const opened = Boolean(obj.cooldownUntil && obj.cooldownUntil > now);
        ctx.fillStyle = opened ? "rgba(100,116,139,0.25)" : "rgba(255,215,0,0.22)";
        ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill();
        ctx.font = "22px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(opened ? "📭" : "🧰", cx, cy);
        if (opened) {
          const left = Math.ceil((obj.cooldownUntil - now) / 1000);
          ctx.font = "bold 9px sans-serif"; ctx.fillStyle = "#94a3b8";
          ctx.fillText(left + "с", cx, cy + 16);
        }
      } else if (obj.kind === "fountain") {
        const pulse = 0.75 + 0.25 * Math.sin(now / 260);
        ctx.fillStyle = "rgba(56,189,248," + (0.28 * pulse).toFixed(2) + ")";
        ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fill();
        ctx.font = "22px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("⛲", cx, cy);
      } else if (obj.kind === "door") {
        const rx = OX + obj.gx * TILE_SIZE + 2;
        const ry = OY + obj.gy * TILE_SIZE + 2;
        if (!obj.opened) {
          ctx.fillStyle = "rgba(127,29,29,0.75)";
          ctx.fillRect(rx, ry, TILE_SIZE - 4, TILE_SIZE - 4);
          ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2;
          (ctx._rawStrokeRect || ctx.strokeRect.bind(ctx))(rx, ry, TILE_SIZE - 4, TILE_SIZE - 4);
          ctx.font = "20px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("🚪", cx, cy);
        } else if (window.isEditorMode) {
          ctx.strokeStyle = "#2ecc71"; ctx.lineWidth = 1.5;
          (ctx._rawStrokeRect || ctx.strokeRect.bind(ctx))(rx, ry, TILE_SIZE - 4, TILE_SIZE - 4);
          ctx.font = "16px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("🔓", cx, cy);
        }
      }
      if (obj.name && (!isClosed || obj.kind === "door" || window.isEditorMode)) {
        ctx.font = "bold 9px sans-serif"; ctx.textAlign = "center"; ctx.lineWidth = 2.5;
        ctx.strokeStyle = "rgba(0,0,0,0.9)";
        ctx.strokeText(obj.name, cx, cy - 16);
        ctx.fillStyle = "#ffe58f";
        ctx.fillText(obj.name, cx, cy - 16);
      }
      ctx.restore();
    });
  };

  // 2. Блокируем проход через закрытые двери на клиенте
  const prevIsBlocked = window.isBlocked;
  window.isBlocked = function(gx, gy) {
    if (Array.isArray(window.worldInteractives)) {
      const door = window.worldInteractives.find(o => o && o.kind === "door" && !o.opened && o.gx === gx && o.gy === gy);
      if (door) return true;
    }
    return typeof prevIsBlocked === "function" ? prevIsBlocked(gx, gy) : false;
  };

  // 3. Обработка тапа по сундуку/фонтану в игре и установка/удаление в редакторе
  if (typeof canvas !== "undefined" && !window._interactivesCanvasBound) {
    window._interactivesCanvasBound = true;
    canvas.addEventListener("touchstart", function(e) {
      if (isUiOpen || e.target !== canvas) return;
      const t = e.touches && e.touches.item(0);
      if (!t) return;
      const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
      const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
      const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);

      if (window.isEditorMode) {
        if (window.editorBrush === "interactive") {
          e.stopImmediatePropagation();
          window.worldInteractives = window.worldInteractives.filter(o => !(o.gx === cgx && o.gy === cgy));
          const p = window.interactivePreset;
          const dbIt = (p.dbItemIdx >= 0 && window.gameItemsDb) ? window.gameItemsDb[p.dbItemIdx] : null;
          window.worldInteractives.push({
            id: "int_" + Date.now(),
            gx: cgx, gy: cgy,
            kind: p.kind,
            name: p.name,
            gold: Number(p.gold) || 0,
            rewardItem: dbIt ? JSON.parse(JSON.stringify(dbIt)) : null,
            respawnSec: Math.max(5, Number(p.respawnSec) || 60),
            bossTag: p.bossTag || "",
            opened: false,
            cooldownUntil: 0
          });
          if (typeof addChatLine === "function") addChatLine("", "🧰 Установлен объект «" + p.name + "» (" + cgx + "," + cgy + ")", "#2ecc71");
        } else if (window.editorBrush === "erase") {
          window.worldInteractives = window.worldInteractives.filter(o => !(o.gx === cgx && o.gy === cgy));
        }
        return;
      }

      // В обычном режиме игры: активация сундука/фонтана/двери по тапу
      const obj = window.worldInteractives.find(o => o && o.gx === cgx && o.gy === cgy);
      if (obj) {
        e.stopImmediatePropagation();
        const dist = Math.max(Math.abs(hero.gx - obj.gx), Math.abs(hero.gy - obj.gy));
        if (dist > 2) {
          hero.targetEnemy = null;
          hero.targetGx = obj.gx;
          hero.targetGy = obj.gy;
          if (typeof spawnFloatingText === "function") spawnFloatingText(obj.gx, obj.gy, "Подойдите ближе!", "#ffe58f", 0.95);
          return;
        }
        if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
          socket.send(JSON.stringify({ type: "useInteractive", id: obj.id, gx: obj.gx, gy: obj.gy }));
        }
      }
    }, true);
  }

  // 4. Синхронизация interactives при загрузке/сохранении карты и приёме событий с сервера
  const prevApplyMdInt = window.applyMapData;
  window.applyMapData = function(md) {
    if (typeof prevApplyMdInt === "function") prevApplyMdInt(md);
    window.worldInteractives = (md && Array.isArray(md.interactives)) ? JSON.parse(JSON.stringify(md.interactives)) : [];
  };

  setInterval(function() {
    if (typeof socket === "undefined" || !socket) return;
    if (!socket._interactivesHooked) {
      socket._interactivesHooked = true;
      const origSend = socket.send.bind(socket);
      socket.send = function(raw) {
        if (typeof raw === "string" && raw.includes('"type":"saveMap"')) {
          try {
            const obj = JSON.parse(raw);
            if (obj && obj.mapData) {
              obj.mapData.interactives = (window.worldInteractives || []).map(x => ({
                id: x.id, gx: x.gx, gy: x.gy, kind: x.kind, name: x.name,
                gold: Number(x.gold) || 0, rewardItem: x.rewardItem || null,
                respawnSec: Number(x.respawnSec) || 60, bossTag: x.bossTag || "", opened: false
              }));
              return origSend(JSON.stringify(obj));
            }
          } catch (e) {}
        }
        return origSend(raw);
      };

      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "interactivesSync" && Array.isArray(msg.interactives)) {
            window.worldInteractives = msg.interactives;
          } else if (msg.type === "interactiveMsg" && typeof addChatLine === "function") {
            addChatLine("", msg.text, msg.color || "#ffe58f");
          }
        } catch (e) {}
      });
    }
  }, 300);

  // 5. Плавающее окно настройки кисти "🧰 Объекты"
  function mountInteractiveBuilderModal() {
    if (document.getElementById("interactive-builder-modal")) return;
    const m = document.createElement("div");
    m.id = "interactive-builder-modal";
    m.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:350px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:62;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.92);";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">' +
        '<span style="font-weight:bold;color:#ffe58f;font-size:12px;">🧰 Интерактивные объекты карты</span>' +
        '<button type="button" onclick="document.getElementById(\'interactive-builder-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">' +
        '<select id="ib-kind" onchange="window.onInteractiveKindChange(this.value)" style="width:100%;padding:5px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;font-weight:bold;">' +
          '<option value="chest">🧰 Сундук с сокровищами</option>' +
          '<option value="fountain">⛲ Лечащий фонтан (100% HP)</option>' +
          '<option value="door">🚪 Дверь-триггер (после босса)</option>' +
        '</select>' +
        '<input id="ib-name" type="text" value="Сундук с добром" placeholder="Подпись объекта" style="width:100%;box-sizing:border-box;padding:5px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:5px;">' +
        '<div id="ib-chest-row" style="display:flex;flex-direction:column;gap:4px;">' +
          '<div style="display:flex;gap:4px;">' +
            '<label style="flex:1;">💰 Золото:<input id="ib-gold" type="number" value="75" min="0" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffd700;border-radius:4px;"></label>' +
            '<label style="flex:1;">⏱️ Откат(с):<input id="ib-resp" type="number" value="60" min="5" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
          '</div>' +
          '<select id="ib-item-sel" style="width:100%;padding:4px;background:#0d1117;border:1px solid #484f58;color:#ffe58f;border-radius:4px;"><option value="-1">-- Без предмета (только золото) --</option></select>' +
        '</div>' +
        '<div id="ib-door-row" style="display:none;">' +
          '<input id="ib-boss-tag" type="text" placeholder="Тег босса для открытия (напр. boss1)" style="width:100%;box-sizing:border-box;padding:5px;background:#0d1117;border:1px solid #ff7b72;color:#ffccc7;border-radius:5px;">' +
        '</div>' +
      '</div>' +
      '<button type="button" onclick="window.applyInteractiveBrush()" style="width:100%;padding:7px;background:#238636;border:none;border-radius:7px;color:#fff;font-weight:bold;">✅ Выбрать кисть и ставить на карту</button>';
    document.body.appendChild(m);
  }

  window.onInteractiveKindChange = function(k) {
    document.getElementById("ib-chest-row").style.display = (k === "chest") ? "flex" : "none";
    document.getElementById("ib-door-row").style.display = (k === "door") ? "block" : "none";
    const nm = document.getElementById("ib-name");
    if (nm) nm.value = k === "chest" ? "Сундук с добром" : (k === "fountain" ? "Источник жизни" : "Врата стража");
  };

  window.openInteractiveBuilder = function() {
    mountInteractiveBuilderModal();
    const sel = document.getElementById("ib-item-sel");
    if (sel && Array.isArray(window.gameItemsDb)) {
      sel.innerHTML = '<option value="-1">-- Без предмета (только золото) --</option>' +
        window.gameItemsDb.map((it, i) => '<option value="' + i + '">' + (it.icon || "🎁") + ' ' + it.name + '</option>').join("");
    }
    document.getElementById("interactive-builder-modal").style.display = "block";
    if (typeof setEditorBrush === "function") setEditorBrush("interactive");
  };

  window.applyInteractiveBrush = function() {
    window.interactivePreset = {
      kind: document.getElementById("ib-kind")?.value || "chest",
      name: document.getElementById("ib-name")?.value.trim() || "Объект",
      gold: Math.max(0, Number(document.getElementById("ib-gold")?.value) || 0),
      respawnSec: Math.max(5, Number(document.getElementById("ib-resp")?.value) || 60),
      dbItemIdx: Number(document.getElementById("ib-item-sel")?.value ?? -1),
      bossTag: document.getElementById("ib-boss-tag")?.value.trim() || ""
    };
    document.getElementById("interactive-builder-modal").style.display = "none";
    if (typeof setEditorBrush === "function") setEditorBrush("interactive");
    if (typeof addChatLine === "function") addChatLine("", "🧰 Тапните по клетке карты, чтобы поставить «" + window.interactivePreset.name + "»", "#ffe58f");
  };

  setInterval(function() {
    mountInteractiveBuilderModal();
    const grid = document.getElementById("dev-tiles-grid");
    if (grid && !document.getElementById("br-interactive")) {
      const btn = document.createElement("button");
      btn.id = "br-interactive"; btn.type = "button";
      btn.style.cssText = "padding:7px 4px;border-radius:8px;border:1px solid #f59e0b;background:#2b1d07;color:#fde68a;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;";
      btn.innerHTML = "<span style='font-size:15px;'>🧰</span><span>Объекты</span>";
      btn.onclick = window.openInteractiveBuilder;
      grid.appendChild(btn);
    }
  }, 400);
})();
