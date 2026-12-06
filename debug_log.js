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

window.refreshDevPanel = function() {
  const infoEl = document.getElementById("dev-sys-info");
  const logEl = document.getElementById("dev-sys-logs");
  if (!infoEl || !logEl) return;

  const idle0 = (typeof anims !== "undefined" && anims.idle && anims.idle[0]) ? anims.idle[0] : null;
  
  let pxInfo = "";
  try {
    const p = ctx.getImageData(Math.floor(canvas.width/2), Math.floor(canvas.height/2), 1, 1).data;
    pxInfo = "rgba(" + p[0] + "," + p[1] + "," + p[2] + "," + p[3] + ")";
  } catch (e) { pxInfo = "err:" + e.message; }
  const cvsList = Array.from(document.querySelectorAll("canvas")).map(c => c.id + "[" + c.width + "x" + c.height + " z=" + getComputedStyle(c).zIndex + "]").join(", ");

  const wsState = (typeof socket !== "undefined" && socket) ? ["CONNECTING", "OPEN", "CLOSING", "CLOSED"][socket.readyState] : "NONE";

  infoEl.innerHTML = [
    "<b>URL:</b> " + location.href,
    "<b>WS:</b> " + wsState + " (" + (window.GAME_SERVER_URL || "local") + ")",
    "<b>BG:</b> " + (typeof bgImg !== "undefined" ? (bgImg.getAttribute("src") + " → complete=" + bgImg.complete + ", " + bgImg.naturalWidth + "x" + bgImg.naturalHeight) : "нет"),
    "<b>HERO:</b> " + (idle0 ? (idle0.getAttribute("src") + " → complete=" + idle0.complete + ", " + idle0.naturalWidth + "x" + idle0.naturalHeight) : "нет"),
    "<b>MAP:</b> " + (typeof MAP_COLS !== "undefined" ? (MAP_COLS + "x" + MAP_ROWS + " | ZOOM=" + ZOOM) : "?"),
    "<b>CENTER_PX:</b> " + pxInfo,
    "<b>CANVASES:</b> " + cvsList
  ].join("<br>");

  logEl.innerHTML = window._devLogs.length > 0
    ? window._devLogs.slice().reverse().join("<br>")
    : "<span style='color:#8b949e'>Ошибок не зафиксировано</span>";
};

window.copyDevLog = function() {
  const infoText = (document.getElementById("dev-sys-info")?.innerText || "");
  const logsText = window._devLogs.join("\n");
  const full = "--- SYSTEM ---\n" + infoText + "\n--- LOGS ---\n" + (logsText || "empty");
  if (navigator.clipboard) {
    navigator.clipboard.writeText(full).then(() => alert("Лог скопирован!"));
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
    <div style="font-size:11px;font-weight:bold;color:#ffe58f;margin-bottom:4px;">🛠️ Системный лог и диагностика</div>
    <div id="dev-sys-info" style="padding:6px;background:#0d1117;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:9px;color:#79c0ff;line-height:1.35;margin-bottom:5px;word-break:break-all;"></div>
    <div id="dev-sys-logs" style="padding:6px;background:#090c10;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:9px;color:#ff7b72;max-height:75px;overflow-y:auto;line-height:1.3;word-break:break-all;"></div>
    <div style="display:flex;gap:6px;margin-top:5px;">
      <button type="button" onclick="refreshDevPanel()" style="flex:1;padding:5px;background:#21262d;border:1px solid #484f58;border-radius:6px;color:#c9d1d9;font-size:11px;">🔄 Обновить</button>
      <button type="button" onclick="copyDevLog()" style="flex:1;padding:5px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;">📋 Скопировать</button>
    </div>
  `;
  backBtn.parentElement.insertBefore(wrap, backBtn);
  window.refreshDevPanel();
  setInterval(window.refreshDevPanel, 1200);
}
setInterval(mountDevPanel, 500);
