"use strict";
(function() {
  if (window.__QUEST_BUILDER_PRO_V1__) return;
  window.__QUEST_BUILDER_PRO_V1__ = true;

  window._editingNpcId = null;
  window._qbActiveTab = "npc";

  window.getQuestBuilderHelpers = function() {
    const mobTags = new Set();
    const npcNames = new Set();
    if (Array.isArray(enemies)) {
      enemies.forEach(e => {
        if (!e) return;
        if (e.isNpc && e.npcData && e.npcData.name && !e.npcData.isMerchant) {
          npcNames.add(e.npcData.name.trim());
        } else if (!e.isNpc && e.mobTag) {
          mobTags.add(e.mobTag.trim());
        }
      });
    }
    const items = (window.gameItemsDb || []).map(it => ({ name: it.name, icon: it.icon || "📦" }));
    (window.serverDropTable || []).forEach(d => {
      if (d && d.name && !items.some(x => x.name === d.name)) items.push({ name: d.name, icon: d.icon || "📦" });
    });
    const maps = window.serverMapsList || [{ id: "default", title: "Главный зал" }];
    return {
      mobTags: Array.from(mobTags),
      npcNames: Array.from(npcNames),
      items,
      maps
    };
  };

  window.openQuestBuilderPro = function(existingNpc) {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify({ type: "getItemsDb" }));
      socket.send(JSON.stringify({ type: "listMaps" }));
    }
    const modal = document.getElementById("quest-builder-pro-modal");
    if (!modal) return;

    window._editingNpcId = existingNpc ? existingNpc.id : null;
    const d = (existingNpc && existingNpc.npcData) || {};

    document.getElementById("qb-header-title").innerText = existingNpc
      ? ("✏️ Редактирование NPC: " + (d.name || "NPC"))
      : "🧙 Конструктор квестового NPC";

    document.getElementById("qb-npc-name").value = d.name || "Старейшина";
    document.getElementById("qb-quest-id").value = d.questId || ("q_" + Math.floor(Date.now() / 1000));
    document.getElementById("qb-req-qid").value = d.reqQuestId || "";
    document.getElementById("qb-repeat").checked = Boolean(d.repeatable);
    document.getElementById("qb-title").value = d.title || "Новое поручение";
    document.getElementById("qb-desc").value = d.desc || "Помоги нам в Элверии, путник!";

    const qType = d.questType || "kill";
    document.getElementById("qb-qtype").value = qType;
    document.getElementById("qb-goal").value = d.goalCount || 3;
    document.getElementById("qb-tmap").value = d.targetMapId || (window.currentMapId || "default");
    document.getElementById("qb-tgx").value = (typeof d.targetGx === "number") ? d.targetGx : (typeof hero !== "undefined" ? hero.gx : 10);
    document.getElementById("qb-tgy").value = (typeof d.targetGy === "number") ? d.targetGy : (typeof hero !== "undefined" ? hero.gy : 10);

    let targetVal = "";
    if (qType === "kill") targetVal = d.targetTag || "";
    else if (qType === "deliver") targetVal = d.targetItemName || "";
    else if (qType === "talk") targetVal = d.targetNpcName || "";
    document.getElementById("qb-target-val").value = targetVal;

    document.getElementById("qb-rew-xp").value = d.rewardXp || 120;
    document.getElementById("qb-rew-gold").value = d.rewardGold || 50;

    window.refreshQuestBuilderDropdowns();
    window.switchQuestBuilderTab("npc");
    modal.style.display = "block";
    if (typeof setEditorBrush === "function") setEditorBrush("npc");
  };

  window.saveQuestBuilderPro = function() {
    const qType = document.getElementById("qb-qtype").value || "kill";
    const rawTarget = document.getElementById("qb-target-val").value.trim();
    const dbIdx = document.getElementById("qb-rew-db").value;
    const dbItem = (dbIdx !== "" && window.gameItemsDb) ? window.gameItemsDb[Number(dbIdx)] : null;

    const npcPayload = {
      questId: document.getElementById("qb-quest-id").value.trim() || ("q_" + Date.now()),
      reqQuestId: document.getElementById("qb-req-qid").value.trim(),
      repeatable: Boolean(document.getElementById("qb-repeat").checked),
      name: document.getElementById("qb-npc-name").value.trim() || "Старейшина",
      title: document.getElementById("qb-title").value.trim() || "Задание",
      desc: document.getElementById("qb-desc").value.trim() || "Помоги мне, герой!",
      questType: qType,
      targetTag: qType === "kill" ? rawTarget : "",
      targetItemName: qType === "deliver" ? rawTarget : "",
      targetNpcName: qType === "talk" ? rawTarget : "",
      targetMapId: document.getElementById("qb-tmap").value.trim() || (window.currentMapId || "default"),
      targetGx: Math.max(0, Number(document.getElementById("qb-tgx").value) || 10),
      targetGy: Math.max(0, Number(document.getElementById("qb-tgy").value) || 10),
      goalCount: Math.max(1, Number(document.getElementById("qb-goal").value) || 1),
      rewardXp: Math.max(0, Number(document.getElementById("qb-rew-xp").value) || 100),
      rewardGold: Math.max(0, Number(document.getElementById("qb-rew-gold").value) || 0),
      rewardDbItem: dbItem ? JSON.parse(JSON.stringify(dbItem)) : null,
      rewardIcon: dbItem ? (dbItem.icon || "🗡️") : "🗡️",
      rewardName: dbItem ? dbItem.name : "Награда",
      rewardType: dbItem ? dbItem.type : "atk",
      rewardVal: dbItem ? (dbItem.val || dbItem.atk || 15) : 15
    };

    window.editorMobPreset = Object.assign({}, window.editorMobPreset || {}, {
      isNpc: true,
      isMerchant: false,
      name: npcPayload.name,
      title: npcPayload.title,
      desc: npcPayload.desc,
      qType: npcPayload.questType,
      targetTag: npcPayload.targetTag,
      goal: npcPayload.goalCount,
      rewardXp: npcPayload.rewardXp,
      customQuestId: npcPayload.questId,
      reqQuestId: npcPayload.reqQuestId
    });
    window._proNpcReadyPayload = npcPayload;

    const modal = document.getElementById("quest-builder-pro-modal");
    if (window._editingNpcId && Array.isArray(enemies)) {
      const targetNpc = enemies.find(e => e && e.id === window._editingNpcId);
      if (targetNpc) {
        targetNpc.npcData = npcPayload;
        window._editingNpcId = null;
        if (modal) modal.style.display = "none";
        if (typeof window.saveEditorMapToServer === "function") window.saveEditorMapToServer();
        if (typeof addChatLine === "function") addChatLine("", "✅ Квест NPC «" + npcPayload.name + "» обновлён!", "#2ecc71");
        return;
      }
    }

    if (modal) modal.style.display = "none";
    if (typeof setEditorBrush === "function") setEditorBrush("npc");
    if (typeof addChatLine === "function") addChatLine("", "🧙 Тапните по свободной клетке карты, чтобы поставить «" + npcPayload.name + "»", "#ffe58f");
  };

  const origSpawnChar = window.spawnConfiguredCharacterAt;
  window.spawnConfiguredCharacterAt = function(cgx, cgy) {
    if (typeof origSpawnChar === "function") origSpawnChar(cgx, cgy);
    if (window.editorBrush === "npc" && window._proNpcReadyPayload && Array.isArray(enemies) && enemies.length > 0) {
      const last = enemies[enemies.length - 1];
      if (last && last.isNpc) {
        last.npcData = JSON.parse(JSON.stringify(window._proNpcReadyPayload));
      }
    }
  };

  if (typeof canvas !== "undefined" && !window._qbEditNpcTapBound) {
    window._qbEditNpcTapBound = true;
    canvas.addEventListener("touchstart", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      if (window.editorBrush === "erase") return;
      const t = e.touches && e.touches.item(0);
      if (!t) return;
      const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
      const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
      const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);
      const clickedNpc = Array.isArray(enemies) ? enemies.find(en => en && en.alive && en.isNpc && (!en.npcData || !en.npcData.isMerchant) && en.gx === cgx && en.gy === cgy) : null;
      if (clickedNpc) {
        e.stopImmediatePropagation();
        window.openQuestBuilderPro(clickedNpc);
      }
    }, true);
  }
  function mountQuestBuilderModal() {
    if (document.getElementById("quest-builder-pro-modal")) return;
    const m = document.createElement("div");
    m.id = "quest-builder-pro-modal";
    m.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:360px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:62;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.92);";
    m.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">
        <span id="qb-header-title" style="font-weight:bold;color:#ffe58f;font-size:12px;">🧙 Конструктор квестового NPC</span>
        <button type="button" onclick="document.getElementById('quest-builder-pro-modal').style.display='none'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:7px;">
        <button type="button" id="qb-tab-npc" onclick="window.switchQuestBuilderTab('npc')" style="padding:5px 2px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:10px;">1. Диалог</button>
        <button type="button" id="qb-tab-goal" onclick="window.switchQuestBuilderTab('goal')" style="padding:5px 2px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">2. Цель</button>
        <button type="button" id="qb-tab-rew" onclick="window.switchQuestBuilderTab('rew')" style="padding:5px 2px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">3. Награда</button>
      </div>
      <div id="qb-pane-npc" style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">
        <div style="display:flex;gap:4px;">
          <input id="qb-npc-name" type="text" placeholder="Имя NPC" style="flex:1.2;padding:5px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;font-weight:bold;">
          <input id="qb-title" type="text" placeholder="Название квеста" style="flex:1.5;padding:5px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:5px;">
        </div>
        <textarea id="qb-desc" rows="2" placeholder="Текст речи NPC..." style="width:100%;box-sizing:border-box;padding:5px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:5px;resize:none;font-family:sans-serif;"></textarea>
        <div style="display:flex;gap:4px;align-items:center;">
          <input id="qb-quest-id" type="text" placeholder="ID (q_island_1)" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#79c0ff;border-radius:5px;">
          <input id="qb-req-qid" type="text" placeholder="После ID (цепь)" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#c9d1d9;border-radius:5px;">
          <label style="display:flex;align-items:center;gap:3px;color:#7ee787;white-space:nowrap;"><input id="qb-repeat" type="checkbox"> 🔄 Повтор</label>
        </div>
      </div>
      <div id="qb-pane-goal" style="display:none;flex-direction:column;gap:5px;margin-bottom:8px;">
        <div style="display:flex;gap:4px;">
          <select id="qb-qtype" onchange="window.refreshQuestBuilderDropdowns()" style="flex:1.6;padding:5px;background:#0d1117;border:1px solid #38bdf8;color:#7dd3fc;border-radius:5px;font-weight:bold;">
            <option value="kill">⚔️ Убить мобов (по тегу)</option>
            <option value="deliver">📦 Принести предмет</option>
            <option value="visit">🧭 Разведка точки</option>
            <option value="talk">💬 Поговорить с NPC</option>
            <option value="collect">🎒 Собрать любой лут</option>
          </select>
          <label style="display:flex;align-items:center;gap:3px;background:#0d1117;border:1px solid #484f58;padding:0 6px;border-radius:5px;">Кол-во:<input id="qb-goal" type="number" min="1" value="3" style="width:38px;background:transparent;border:none;color:#ffe58f;font-weight:bold;text-align:center;"></label>
        </div>
        <div id="qb-target-select-row" style="display:flex;gap:4px;">
          <select id="qb-target-preset" onchange="if(this.value)document.getElementById('qb-target-val').value=this.value" style="flex:1;padding:5px;background:#161b22;border:1px solid #484f58;color:#ffe58f;border-radius:5px;"></select>
          <input id="qb-target-val" type="text" placeholder="Значение цели..." style="flex:1;padding:5px;background:#0d1117;border:1px solid #d4af37;color:#fff;border-radius:5px;">
        </div>
        <div id="qb-visit-coords-row" style="display:none;gap:4px;align-items:center;background:#0d1117;border:1px solid #30363d;padding:5px;border-radius:5px;">
          <select id="qb-tmap" style="flex:1.5;padding:4px;background:#161b22;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;"></select>
          <span>X:</span><input id="qb-tgx" type="number" value="10" style="width:38px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
          <span>Y:</span><input id="qb-tgy" type="number" value="10" style="width:38px;padding:3px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">
          <button type="button" onclick="if(typeof hero!=='undefined'){document.getElementById('qb-tgx').value=hero.gx;document.getElementById('qb-tgy').value=hero.gy;document.getElementById('qb-tmap').value=window.currentMapId||'default';}" style="padding:4px 6px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">📍 Здесь</button>
        </div>
      </div>
      <div id="qb-pane-rew" style="display:none;flex-direction:column;gap:5px;margin-bottom:8px;">
        <div style="display:flex;gap:6px;">
          <label style="flex:1;background:#0d1117;border:1px solid #484f58;padding:5px;border-radius:5px;display:flex;justify-content:space-between;align-items:center;"><span>⭐ Опыт:</span><input id="qb-rew-xp" type="number" value="120" style="width:55px;background:#161b22;border:1px solid #484f58;color:#79c0ff;padding:3px;border-radius:4px;text-align:center;"></label>
          <label style="flex:1;background:#0d1117;border:1px solid #d4af37;padding:5px;border-radius:5px;display:flex;justify-content:space-between;align-items:center;"><span>💰 Золото:</span><input id="qb-rew-gold" type="number" value="50" style="width:55px;background:#161b22;border:1px solid #d4af37;color:#ffd700;padding:3px;border-radius:4px;text-align:center;"></label>
        </div>
        <select id="qb-rew-db" style="width:100%;padding:5px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;">
          <option value="">-- Без предметной награды --</option>
        </select>
      </div>
      <button type="button" onclick="window.saveQuestBuilderPro()" style="width:100%;padding:7px;background:linear-gradient(180deg,#2ecc71,#27ae60);border:none;border-radius:7px;color:#fff;font-weight:bold;font-size:12px;">✅ Применить и поставить / сохранить</button>
    `;
    document.body.appendChild(m);
  }
  window.switchQuestBuilderTab = function(tab) {
    window._qbActiveTab = tab;
    ["npc", "goal", "rew"].forEach(t => {
      const p = document.getElementById("qb-pane-" + t);
      const b = document.getElementById("qb-tab-" + t);
      if (p) p.style.display = (t === tab) ? "flex" : "none";
      if (b) {
        b.style.background = (t === tab) ? "#d4af37" : "#1c222b";
        b.style.color = (t === tab) ? "#111" : "#fff";
        b.style.borderColor = (t === tab) ? "#d4af37" : "#484f58";
      }
    });
  };

  window.refreshQuestBuilderDropdowns = function() {
    const h = window.getQuestBuilderHelpers();
    const qType = document.getElementById("qb-qtype")?.value || "kill";
    const selRow = document.getElementById("qb-target-select-row");
    const visRow = document.getElementById("qb-visit-coords-row");
    const presetSel = document.getElementById("qb-target-preset");
    if (visRow) visRow.style.display = (qType === "visit") ? "flex" : "none";
    if (selRow) selRow.style.display = (qType === "visit" || qType === "collect") ? "none" : "flex";
    if (presetSel) {
      if (qType === "kill") presetSel.innerHTML = '<option value="">-- Тег моба --</option>' + h.mobTags.map(t => '<option value="' + t + '">👹 ' + t + '</option>').join("");
      else if (qType === "deliver") presetSel.innerHTML = '<option value="">-- Предмет --</option>' + h.items.map(it => '<option value="' + it.name + '">' + it.icon + ' ' + it.name + '</option>').join("");
      else if (qType === "talk") presetSel.innerHTML = '<option value="">-- Имя NPC --</option>' + h.npcNames.map(n => '<option value="' + n + '">🧙 ' + n + '</option>').join("");
    }
    const mapSel = document.getElementById("qb-tmap");
    if (mapSel) {
      const cur = mapSel.value || (window.currentMapId || "default");
      mapSel.innerHTML = h.maps.map(mp => '<option value="' + mp.id + '">' + mp.title + '</option>').join("");
      mapSel.value = cur;
    }
    const rewSel = document.getElementById("qb-rew-db");
    if (rewSel && Array.isArray(window.gameItemsDb)) {
      const curIdx = rewSel.value;
      rewSel.innerHTML = '<option value="">-- Без предметной награды --</option>' + window.gameItemsDb.map((it, i) => '<option value="' + i + '">' + (it.icon || "🎁") + ' ' + it.name + '</option>').join("");
      rewSel.value = curIdx;
    }
  };

  setInterval(function() {
    mountQuestBuilderModal();
    const npcBtn = document.getElementById("br-npc");
    if (npcBtn && !npcBtn._proQbBound) {
      npcBtn._proQbBound = true;
      npcBtn.onclick = function() { window.openQuestBuilderPro(null); };
    }
  }, 400);
})();
