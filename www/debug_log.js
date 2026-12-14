window.CLIENT_VERSION = "v1.4.0";
window.SERVER_VERSION_REMOTE = "ожидание...";
window._devLogs = [];

function pushDevLog(level, msg) {
  const t = new Date().toTimeString().slice(0, 8);
  window._devLogs.push("[" + t + "] " + level + ": " + msg);
  if (window._devLogs.length > 120) window._devLogs.shift();
}

pushDevLog("BOOT", "Запуск клиента " + window.CLIENT_VERSION + " | URL=" + location.href);

const origConsoleErr = console.error;
console.error = function(...args) {
  pushDevLog("ERR", args.map(a => String(a)).join(" "));
  origConsoleErr.apply(console, args);
};

window.addEventListener("error", function(e) {
  const msg = e.message || (e.target && e.target.tagName ? ("LOAD_FAIL <" + e.target.tagName + "> src=" + e.target.src) : "Unknown error");
  pushDevLog("SYS_ERR", msg);
}, true);

window.addEventListener("unhandledrejection", function(e) {
  pushDevLog("PROMISE_ERR", String(e.reason));
});

// Глобальный трекер всех нажатий (кнопки, поля ввода, тапы по карте)
document.addEventListener("touchstart", function(e) {
  const el = e.target;
  if (!el) return;
  if (el.id === "game") {
    const t = e.touches.item(0);
    if (t && typeof ZOOM !== "undefined" && typeof hero !== "undefined") {
      const wx = (t.clientX - canvas.width / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
      const wy = (t.clientY - canvas.height / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
      const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);
      pushDevLog("TAP_MAP", "Клетка (" + cgx + "," + cgy + ") | Редактор=" + !!window.isEditorMode + " | Кисть=" + (window.editorBrush || "none"));
    }
  } else {
    const label = (el.innerText || el.value || el.placeholder || "").trim().slice(0, 24);
    pushDevLog("TAP_UI", "<" + el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + "> \"" + label + "\"");
  }
}, true);

// Перехватчик WebSocket: логируем открытие, закрытие, все исходящие и ключевые входящие пакеты
setInterval(function() {
  if (typeof socket !== "undefined" && socket && !socket._fullDiagHooked) {
    socket._fullDiagHooked = true;
    pushDevLog("WS", "Инициализация WebSocket -> " + (window.GAME_SERVER_URL || location.host));

    const origSend = socket.send.bind(socket);
    socket.send = function(data) {
      try {
        const parsed = JSON.parse(data);
        if (parsed.type !== "state") {
          pushDevLog("NET_OUT", parsed.type + " -> " + JSON.stringify(parsed).slice(0, 110));
        }
      } catch (e) {}
      return origSend(data);
    };

    const origOpen = socket.onopen;
    socket.onopen = function(ev) {
      pushDevLog("WS_OPEN", "Соединение открыто! Отправка версии " + window.CLIENT_VERSION);
      origSend(JSON.stringify({ type: "hello", version: window.CLIENT_VERSION }));
      if (origOpen) origOpen.call(this, ev);
    };

    const origClose = socket.onclose;
    socket.onclose = function(ev) {
      pushDevLog("WS_CLOSE", "Соединение закрыто (code=" + ev.code + ")");
      if (origClose) origClose.call(this, ev);
    };

    const origMsg = socket.onmessage;
    socket.onmessage = function(ev) {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "serverInfo") {
          window.SERVER_VERSION_REMOTE = msg.serverVersion || "?";
          pushDevLog("VER", "Сервер ответил: версия " + window.SERVER_VERSION_REMOTE);
        } else if (msg.type !== "mobsSync" && msg.type !== "update") {
          pushDevLog("NET_IN", msg.type + " -> " + JSON.stringify(msg).slice(0, 110));
        }
      } catch (e) {}
      if (origMsg) origMsg.call(this, ev);
    };
  }
}, 250);


// Автоотправка критических ошибок на сервер в реальном времени
const _origPush = pushDevLog;
window.pushDevLog = function(level, msg) {
  _origPush(level, msg);
  if ((level.includes("ERR") || level.includes("FAIL")) && typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    try { socket.send(JSON.stringify({ type: "liveError", error: level + ": " + msg })); } catch (e) {}
  }
};

// Проверка, не уехал ли чат или холст за границы экрана
window.checkUiBounds = function() {
  const issues = [];
  const cb = document.getElementById("online-chat-box");
  if (cb) {
    const r = cb.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight || r.width === 0) {
      issues.push("Чат вне экрана: top=" + Math.round(r.top) + " bottom=" + Math.round(r.bottom) + " winH=" + window.innerHeight);
    }
  }
  return issues;
};

// Горячая загрузка свежих JS-модулей с сервера без пересборки APK!
window.hotReloadModules = function() {
  if (typeof socket === "undefined" || !socket || socket.readyState !== WebSocket.OPEN) {
    alert("Нет подключения к серверу!");
    return;
  }
  const mods = ["chat.js", "admin_editor.js", "respawn_system.js", "minimap.js"];
  const onceHandler = function(ev) {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === "modulesCode" && msg.files) {
        socket.removeEventListener("message", onceHandler);
        let ok = 0;
        for (const [name, code] of Object.entries(msg.files)) {
          try {
            (0, eval)(code);
            ok++;
            pushDevLog("HOT_RELOAD", "Применен модуль: " + name);
          } catch (err) {
            pushDevLog("HOT_ERR", name + ": " + err.message);
          }
        }
        alert("Горячее обновление завершено (" + ok + "/" + mods.length + " модулей применено)!");
      }
    } catch (e) {}
  };
  socket.addEventListener("message", onceHandler);
  socket.send(JSON.stringify({ type: "getModules", modules: mods }));
};

window.runFullAssetAudit = function() {
  const report = [];
  report.push("ВЕРСИЯ КЛИЕНТА: " + window.CLIENT_VERSION + " | СЕРВЕР: " + window.SERVER_VERSION_REMOTE);
  if (typeof bgImg !== "undefined") {
    report.push("ФОН: " + bgImg.getAttribute("src") + " | OK=" + bgImg.complete + " | " + bgImg.naturalWidth + "x" + bgImg.naturalHeight);
  }
  if (typeof anims !== "undefined") {
    let okCount = 0, totalCount = 0;
    for (const frames of Object.values(anims)) {
      if (!Array.isArray(frames)) continue;
      frames.forEach(im => { totalCount++; if (im && im.complete && im.naturalWidth > 0) okCount++; });
    }
    report.push("СПРАЙТЫ: " + okCount + "/" + totalCount + " | МОБЫ: " + (typeof enemies !== "undefined" ? enemies.length : 0) + " | ВЕЩИ: " + (typeof worldItems !== "undefined" ? worldItems.length : 0));
  }
  return report;
};

window.refreshDevPanel = function() {
  const infoEl = document.getElementById("dev-sys-info");
  const logEl = document.getElementById("dev-sys-logs");
  if (!infoEl || !logEl) return;

  const wsState = (typeof socket !== "undefined" && socket) ? ["CONNECTING", "OPEN", "CLOSING", "CLOSED"][socket.readyState] : "NONE";
  const auditLines = window.runFullAssetAudit();

  infoEl.innerHTML = [
    "<b>WS:</b> " + wsState + " (" + (window.GAME_SERVER_URL || "local") + ")",
    ...auditLines.map(l => l.replace(/^([^:]+):/, "<b>$1:</b>"))
  ].join("<br>");

  logEl.innerHTML = window._devLogs.length > 0
    ? window._devLogs.slice(-35).reverse().join("<br>")
    : "<span style='color:#8b949e'>Журнал событий пуст</span>";
};

window.sendLogToServer = function() {
  const full = "--- AUDIT ---\n" + window.runFullAssetAudit().join("\n") + "\n--- EVENTS ---\n" + window._devLogs.join("\n");
  if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "clientLog", logText: full }));
    alert("Полный лог отправлен на сервер (файл client_debug.log)!");
  } else {
    alert("Нет связи с сервером для отправки лога!");
  }
};

window.copyDevLog = function() {
  const full = "--- AUDIT ---\n" + window.runFullAssetAudit().join("\n") + "\n--- EVENTS ---\n" + window._devLogs.join("\n");
  if (navigator.clipboard) {
    navigator.clipboard.writeText(full).then(() => alert("Полный лог скопирован!"));
  } else {
    prompt("Скопируйте лог:", full);
  }
};

function mountDevPanel() {
  if (document.getElementById("dev-panel-wrap")) return;
  const btns = Array.from(document.querySelectorAll("button"));
  const backBtn = btns.find(b => b.textContent && b.textContent.includes("Назад в меню"));
  if (!backBtn || !backBtn.parentElement) return;

  const wrap = document.createElement("div");
  wrap.id = "dev-panel-wrap";
  wrap.style.cssText = "margin:10px 0;border-top:1px solid #30363d;padding-top:8px;text-align:left;";
  wrap.innerHTML = `
    <div style="font-size:11px;font-weight:bold;color:#ffe58f;margin-bottom:4px;">🔍 Версия ${window.CLIENT_VERSION} и Журнал событий</div>
    <div id="dev-sys-info" style="padding:6px;background:#0d1117;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:9px;color:#79c0ff;line-height:1.35;margin-bottom:5px;word-break:break-all;"></div>
    <div id="dev-sys-logs" style="padding:6px;background:#090c10;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:9px;color:#a5d6ff;max-height:105px;overflow-y:auto;line-height:1.3;word-break:break-all;"></div>
    <div style="display:flex;gap:5px;margin-top:5px;">
      <button type="button" onclick="refreshDevPanel()" style="flex:1;padding:5px;background:#21262d;border:1px solid #484f58;border-radius:6px;color:#c9d1d9;font-size:10px;">🔄 Обновить</button>
      <button type="button" onclick="sendLogToServer()" style="flex:1;padding:5px;background:#238636;border:none;border-radius:6px;color:#fff;font-size:10px;font-weight:bold;">📤 На сервер</button>
      <button type="button" onclick="copyDevLog()" style="flex:1;padding:5px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:10px;">📋 Копия</button><button type="button" onclick="hotReloadModules()" style="flex:1;padding:5px;background:#8957e5;border:none;border-radius:6px;color:#fff;font-size:10px;font-weight:bold;">⚡ Патч</button>
    </div>
  `;
  backBtn.parentElement.insertBefore(wrap, backBtn);
  window.refreshDevPanel();
  setInterval(window.refreshDevPanel, 1200);
}
setInterval(mountDevPanel, 500);
