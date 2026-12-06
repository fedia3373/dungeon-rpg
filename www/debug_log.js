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

window.runFullAssetAudit = function() {
  const report = [];
  // 1. Проверка фона и его реальных пикселей
  if (typeof bgImg !== "undefined") {
    let px = "нет данных";
    try {
      const tc = document.createElement("canvas"); tc.width = 4; tc.height = 4;
      const tctx = tc.getContext("2d"); tctx.drawImage(bgImg, 0, 0, 4, 4);
      const d = tctx.getImageData(2, 2, 1, 1).data;
      px = "rgba(" + d[0] + "," + d[1] + "," + d[2] + "," + d[3] + ")";
    } catch (e) { px = "err:" + e.message; }
    report.push("ФОН: " + bgImg.getAttribute("src") + " | OK=" + bgImg.complete + " | " + bgImg.naturalWidth + "x" + bgImg.naturalHeight + " | Пиксель=" + px);
  }

  // 2. Проверка всех 11 папок анимаций (44 кадра)
  if (typeof anims !== "undefined") {
    let okCount = 0, totalCount = 0;
    const broken = [];
    for (const [animName, frames] of Object.entries(anims)) {
      if (!Array.isArray(frames)) continue;
      frames.forEach((im, idx) => {
        totalCount++;
        if (im && im.complete && im.naturalWidth > 0) okCount++;
        else broken.push(animName + "[" + (idx + 1) + "](" + (im ? im.getAttribute("src") : "null") + ")");
      });
    }
    report.push("СПРАЙТЫ АНИМАЦИЙ: загружено " + okCount + " из " + totalCount);
    if (broken.length > 0) report.push("БИТЫЕ КАДРЫ: " + broken.join(", "));
  }

  // 3. Проверка состояния героя, врагов и отрисовки холста
  if (typeof hero !== "undefined") {
    report.push("ГЕРОЙ: pos=(" + hero.gx + "," + hero.gy + ") dir=" + hero.dir + " frame=" + hero.frame + " moving=" + hero.moving);
  }
  if (typeof enemies !== "undefined") {
    const aliveCnt = enemies.filter(e => e.alive).length;
    report.push("МОБЫ: живых " + aliveCnt + "/" + enemies.length + " | удаленных игроков: " + (typeof remotePlayers !== "undefined" ? remotePlayers.size : 0));
  }
  try {
    const cp = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
    report.push("ЦЕНТР ЭКРАНА: rgba(" + cp[0] + "," + cp[1] + "," + cp[2] + "," + cp[3] + ")");
  } catch (e) {}

  return report;
};

window.refreshDevPanel = function() {
  const infoEl = document.getElementById("dev-sys-info");
  const logEl = document.getElementById("dev-sys-logs");
  if (!infoEl || !logEl) return;

  const wsState = (typeof socket !== "undefined" && socket) ? ["CONNECTING", "OPEN", "CLOSING", "CLOSED"][socket.readyState] : "NONE";
  const auditLines = window.runFullAssetAudit();

  infoEl.innerHTML = [
    "<b>Среда:</b> " + location.href + " | <b>WS:</b> " + wsState,
    ...auditLines.map(l => l.replace(/^([^:]+):/, "<b>$1:</b>"))
  ].join("<br>");

  logEl.innerHTML = window._devLogs.length > 0
    ? window._devLogs.slice().reverse().join("<br>")
    : "<span style='color:#8b949e'>Ошибок JS и загрузки не зафиксировано</span>";
};

window.copyDevLog = function() {
  const audit = window.runFullAssetAudit().join("\n");
  const logsText = window._devLogs.join("\n");
  const full = "--- FULL AUDIT ---\nURL: " + location.href + "\n" + audit + "\n--- ERRORS ---\n" + (logsText || "none");
  if (navigator.clipboard) {
    navigator.clipboard.writeText(full).then(() => alert("Полный отчёт аудита скопирован!"));
  } else {
    prompt("Скопируйте отчёт:", full);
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
    <div style="font-size:11px;font-weight:bold;color:#ffe58f;margin-bottom:4px;">🔍 Аудит графики, анимаций и ошибок</div>
    <div id="dev-sys-info" style="padding:6px;background:#0d1117;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:9px;color:#79c0ff;line-height:1.35;margin-bottom:5px;max-height:110px;overflow-y:auto;word-break:break-all;"></div>
    <div id="dev-sys-logs" style="padding:6px;background:#090c10;border:1px solid #30363d;border-radius:6px;font-family:monospace;font-size:9px;color:#ff7b72;max-height:60px;overflow-y:auto;line-height:1.3;word-break:break-all;"></div>
    <div style="display:flex;gap:6px;margin-top:5px;">
      <button type="button" onclick="refreshDevPanel()" style="flex:1;padding:5px;background:#21262d;border:1px solid #484f58;border-radius:6px;color:#c9d1d9;font-size:11px;">🔍 Проверить всё</button>
      <button type="button" onclick="copyDevLog()" style="flex:1;padding:5px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;">📋 Скопировать</button>
    </div>
  `;
  backBtn.parentElement.insertBefore(wrap, backBtn);
  window.refreshDevPanel();
  setInterval(window.refreshDevPanel, 1500);
}
setInterval(mountDevPanel, 500);
