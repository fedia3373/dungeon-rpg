"use strict";
(function() {
  if (window.__GM_LIVE_PANEL_V1__) return;
  window.__GM_LIVE_PANEL_V1__ = true;

  window._gmOnlinePlayers = window._gmOnlinePlayers || [];

  window.openGmLivePanel = function() {
    mountGmLiveModal();
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify({ type: "gmGetOnline" }));
      socket.send(JSON.stringify({ type: "getItemsDb" }));
    }
    const sel = document.getElementById("gm-give-item-sel");
    if (sel && Array.isArray(window.gameItemsDb)) {
      sel.innerHTML = '<option value="-1">-- Только золото --</option>' +
        window.gameItemsDb.map((it, i) => '<option value="' + i + '">' + (it.icon || "🎁") + ' ' + it.name + '</option>').join("");
    }
    document.getElementById("gm-live-modal").style.display = "block";
  };

  window.sendGmCommand = function(payload) {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify(payload));
    }
  };

  window.renderGmOnlineList = function() {
    const box = document.getElementById("gm-players-list");
    const targetSel = document.getElementById("gm-target-player");
    if (!box) return;
    const list = window._gmOnlinePlayers || [];

    if (targetSel) {
      const prev = targetSel.value;
      targetSel.innerHTML = list.map(p => '<option value="' + p.id + '">' + p.name + ' (' + p.level + ' ур.)</option>').join("");
      if (list.some(p => p.id === prev)) targetSel.value = prev;
    }

    if (!list.length) {
      box.innerHTML = "<div style='color:#8b949e;text-align:center;padding:8px;'>Нет данных об игроках</div>";
      return;
    }

    box.innerHTML = list.map(p =>
      "<div style='display:flex;justify-content:space-between;align-items:center;background:#161b22;border:1px solid #30363d;border-radius:6px;padding:5px 6px;gap:4px;'>" +
        "<div style='min-width:0;'>" +
          "<div style='font-weight:bold;color:#ffe58f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'>" + p.name + " <span style='color:#79c0ff;'>[" + p.level + " ур.]</span></div>" +
          "<div style='font-size:9px;color:#8b949e;'>🗺️ " + (p.mapId || "default") + " (" + p.gx + "," + p.gy + ") • ❤️ " + p.hp + "/" + p.maxHp + "</div>" +
        "</div>" +
        "<div style='display:flex;gap:3px;flex-shrink:0;'>" +
          "<button type='button' onclick='window.sendGmCommand({type:\"gmAction\",action:\"goto\",targetId:\"" + p.id + "\"})' title='Телепорт к игроку' style='padding:4px 6px;background:#0284c7;border:none;border-radius:4px;color:#fff;font-size:10px;'>🚀</button>" +
          "<button type='button' onclick='window.sendGmCommand({type:\"gmAction\",action:\"summon\",targetId:\"" + p.id + "\"})' title='Призвать к себе' style='padding:4px 6px;background:#8957e5;border:none;border-radius:4px;color:#fff;font-size:10px;'>🧲</button>" +
          "<button type='button' onclick='window.sendGmCommand({type:\"gmAction\",action:\"heal\",targetId:\"" + p.id + "\"})' title='Вылечить 100%' style='padding:4px 6px;background:#238636;border:none;border-radius:4px;color:#fff;font-size:10px;'>💚</button>" +
        "</div>" +
      "</div>"
    ).join("");
  };

  window.gmGiveRewardToSelected = function() {
    const targetId = document.getElementById("gm-target-player")?.value;
    if (!targetId) return;
    const gold = Math.max(0, Number(document.getElementById("gm-give-gold")?.value) || 0);
    const itemIdx = Number(document.getElementById("gm-give-item-sel")?.value ?? -1);
    const item = (itemIdx >= 0 && window.gameItemsDb) ? window.gameItemsDb[itemIdx] : null;
    window.sendGmCommand({ type: "gmAction", action: "give", targetId, gold, item });
  };

  window.gmSendWorldBroadcast = function() {
    const inp = document.getElementById("gm-broadcast-txt");
    const text = inp ? inp.value.trim() : "";
    if (!text) return;
    window.sendGmCommand({ type: "gmAction", action: "broadcast", text });
    inp.value = "";
  };

  function mountGmLiveModal() {
    if (document.getElementById("gm-live-modal")) return;
    const m = document.createElement("div");
    m.id = "gm-live-modal";
    m.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:360px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:63;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.92);";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">' +
        '<span style="font-weight:bold;color:#ffe58f;font-size:12px;">📡 GM-панель: Игроки и события</span>' +
        '<div style="display:flex;gap:4px;">' +
          '<button type="button" onclick="window.sendGmCommand({type:\'gmGetOnline\'})" style="padding:2px 6px;background:#1f6feb;border:none;border-radius:5px;color:#fff;font-size:10px;">🔄</button>' +
          '<button type="button" onclick="document.getElementById(\'gm-live-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>' +
        '</div>' +
      '</div>' +
      '<div id="gm-players-list" style="display:flex;flex-direction:column;gap:4px;max-height:130px;overflow-y:auto;background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:6px;"></div>' +
      '<div style="background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;margin-bottom:6px;display:flex;flex-direction:column;gap:4px;">' +
        '<div style="font-size:10px;color:#7ee787;font-weight:bold;">🎁 Выдать награду игроку (через сервер):</div>' +
        '<div style="display:flex;gap:4px;">' +
          '<select id="gm-target-player" style="flex:1.2;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></select>' +
          '<input id="gm-give-gold" type="number" value="100" min="0" placeholder="Золото" style="width:58px;padding:4px;background:#161b22;border:1px solid #d4af37;color:#ffd700;border-radius:4px;">' +
        '</div>' +
        '<div style="display:flex;gap:4px;">' +
          '<select id="gm-give-item-sel" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#ffe58f;border-radius:4px;"><option value="-1">-- Только золото --</option></select>' +
          '<button type="button" onclick="window.gmGiveRewardToSelected()" style="padding:4px 10px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">Выдать</button>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;gap:4px;">' +
        '<input id="gm-broadcast-txt" type="text" placeholder="📢 Объявление на весь сервер..." style="flex:1;padding:5px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;">' +
        '<button type="button" onclick="window.gmSendWorldBroadcast()" style="padding:5px 9px;background:#d97706;border:none;border-radius:5px;color:#fff;font-weight:bold;">📢</button>' +
      '</div>';
    document.body.appendChild(m);
  }

  setInterval(function() {
    mountGmLiveModal();
    if (typeof socket !== "undefined" && socket && !socket._gmPanelHooked) {
      socket._gmPanelHooked = true;
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "gmOnlineList" && Array.isArray(msg.players)) {
            window._gmOnlinePlayers = msg.players;
            window.renderGmOnlineList();
          } else if (msg.type === "gmNotice" && typeof addChatLine === "function") {
            addChatLine("", msg.text, msg.color || "#2ecc71");
          }
        } catch (e) {}
      });
    }
    const grid = document.getElementById("dev-tiles-grid");
    if (grid && !document.getElementById("br-gm-live")) {
      const btn = document.createElement("button");
      btn.id = "br-gm-live"; btn.type = "button";
      btn.style.cssText = "padding:7px 4px;border-radius:8px;border:1px solid #38bdf8;background:#0c2233;color:#7dd3fc;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;";
      btn.innerHTML = "<span style='font-size:15px;'>📡</span><span>Игроки</span>";
      btn.onclick = window.openGmLivePanel;
      grid.appendChild(btn);
    }
  }, 400);
})();
