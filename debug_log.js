window._devLogs = [];
function pushDevLog(level, msg) {
  const t = new Date().toTimeString().slice(0, 8);
  window._devLogs.push("[" + t + "] " + level + ": " + msg);
  if (window._devLogs.length > 60) window._devLogs.shift();
}

const origConsoleErr = console.error;
console.error = function(...args) {
  pushDevLog("ERR", args.map(a => String(a)).join(" "));
  origConsoleErr.apply(console, args);
};

window.addEventListener("error", function(e) {
  const msg = e.message || (e.target && e.target.tagName ? ("LOAD_FAIL <" + e.target.tagName + "> src=" + e.target.src) : "Unknown error");
  pushDevLog("SYS", msg);
}, true);

window.addEventListener("unhandledrejection", function(e) {
  pushDevLog("PROMISE", String(e.reason));
});

window.refreshDevPanel = function() {
  const infoEl = document.getElementById("dev-sys-info");
  const logEl = document.getElementById("dev-sys-logs");
  if (!infoEl || !logEl) return;

  const idle0 = (typeof anims !== "undefined" && anims.idle && anims.idle[0]) ? anims.idle[0] : null;
  const wsState = (typeof socket !== "undefined" && socket) ? ["CONNECTING", "OPEN", "CLOSING", "CLOSED"][socket.readyState] : "NONE";

  infoEl.innerHTML = [
    "<b>URL:</b> " + location.href,
    "<b>WS:</b> " + wsState + " (" + (window.GAME_SERVER_URL || "local") + ")",
    "<b>BG:</b> " + (typeof bgImg !== "undefined" ? (bgImg.getAttribute("src") + " → complete=" + bgImg.complete + ", " + bgImg.naturalWidth + "x" + bgImg.naturalHeight) : "нет"),
    "<b>HERO:</b> " + (idle0 ? (idle0.getAttribute("src") + " → complete=" + idle0.complete + ", " + idle0.naturalWidth + "x" + idle0.naturalHeight) : "нет"),
    "<b>MAP:</b> " + (typeof MAP_COLS !== "undefined" ? (MAP_COLS + "x" + MAP_ROWS + " | ZOOM=" + ZOOM) : "?")
  ].join("<br>");

  logEl.innerHTML = window._devLogs.length > 0
    ? window._devLogs.slice().reverse().join("<br>")
    : "<span style='color:#8b949e'>Ошибок и сбоев не зафиксировано</span>";
};

window.copyDevLog = function() {
  const infoText = (document.getElementById("dev-sys-info")?.innerText || "");
  const logsText = window._devLogs.join("\n");
  const full = "--- SYSTEM ---\n" + infoText + "\n--- LOGS ---\n" + (logsText || "empty");
  if (navigator.clipboard) {
    navigator.clipboard.writeText(full).then(() => alert("Лог скопирован в буфер обмена!"));
  } else {
    prompt("Скопируйте лог:", full);
  }
};

// Встраиваем панель в существующее окно Настроек (#settings-modal)
setTimeout(function() {
  const modalBox = document.querySelector("#settings-modal .modal-box");
  if (!modalBox || document.getElementById("dev-panel-wrap")) return;

  const wrap = document.createElement("div");
  wrap.id = "dev-panel-wrap";
  wrap.style.cssText = "margin-top:12px;border-top:1px solid #30363d;padding-top:10px;text-align:left;";
  wrap.innerHTML = `
    <div style="font-size:12px;font-weight:bold;color:#ffe58f;margin-bottom:6px;">🛠️ Системный лог и диагностика</div>
    <div id="dev-sys-info" style="padding:7px;background:#0d1117;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:10px;color:#79c0ff;line-height:1.4;margin-bottom:6px;word-break:break-all;"></div>
    <div id="dev-sys-logs" style="padding:7px;background:#090c10;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:10px;color:#ff7b72;max-height:95px;overflow-y:auto;line-height:1.35;word-break:break-all;"></div>
    <div style="display:flex;gap:6px;margin-top:6px;">
      <button onclick="refreshDevPanel()" style="flex:1;padding:6px;background:#21262d;border:1px solid #484f58;border-radius:6px;color:#c9d1d9;font-size:11px;cursor:pointer;">🔄 Обновить</button>
      <button onclick="copyDevLog()" style="flex:1;padding:6px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;cursor:pointer;">📋 Скопировать лог</button>
    </div>
  `;
  modalBox.appendChild(wrap);
  window.refreshDevPanel();
  setInterval(window.refreshDevPanel, 1500);
}, 400);
