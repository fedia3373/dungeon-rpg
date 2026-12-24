"use strict";
(function() {
  window.__RPG_QUESTS_V2__ = true;

  function saveQ() {
    try { localStorage.setItem("rpg_active_quests", JSON.stringify(window.activeQuests || {})); } catch (e) {}
    if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
  }

  window.countHeroItemByName = function(itemName) {
    if (!itemName || typeof hero === "undefined" || !Array.isArray(hero.bag)) return 0;
    const target = itemName.trim().toLowerCase();
    return hero.bag.filter(it => it && it.name && it.name.trim().toLowerCase() === target).length;
  };

  window.consumeHeroItemByName = function(itemName, count) {
    if (!itemName || typeof hero === "undefined" || !Array.isArray(hero.bag)) return;
    const target = itemName.trim().toLowerCase();
    let left = count;
    for (let i = hero.bag.length - 1; i >= 0 && left > 0; i--) {
      if (hero.bag[i] && hero.bag[i].name && hero.bag[i].name.trim().toLowerCase() === target) {
        hero.bag.splice(i, 1);
        left--;
      }
    }
    if (typeof renderBag === "function") renderBag();
  };

  setInterval(function() {
    if (typeof hero === "undefined" || !hero || !Array.isArray(enemies)) return;
    const aq = window.activeQuests || {};
    let changed = false;

    enemies.forEach(en => {
      if (!en || !en.alive || !en.isNpc || !en.npcData) return;
      const n = en.npcData;
      const qid = n.questId || ("q_" + en.id);
      const st = aq[qid];
      if (!st || st.status !== "active") return;
      const qType = n.questType || "kill";
      const goal = Math.max(1, Number(n.goalCount) || 1);

      if (qType === "deliver" && n.targetItemName) {
        const have = window.countHeroItemByName(n.targetItemName);
        const clamped = Math.min(goal, have);
        if (st.progress !== clamped) {
          st.progress = clamped;
          changed = true;
        }
      } else if (qType === "visit") {
        const reqMap = (n.targetMapId || "").trim();
        const curMap = window.currentMapId || "default";
        const tx = Number(n.targetGx);
        const ty = Number(n.targetGy);
        if ((!reqMap || reqMap === curMap) && Math.abs(hero.gx - tx) <= 1 && Math.abs(hero.gy - ty) <= 1 && (st.progress || 0) < 1) {
          st.progress = 1;
          changed = true;
          if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "🧭 Точка разведана!", "#38bdf8", 1.15);
          if (typeof addChatLine === "function") addChatLine("", "✅ Точка по заданию «" + n.title + "» найдена! Вернитесь к " + n.name + ".", "#2ecc71");
        }
      }
    });

    if (changed) saveQ();
  }, 400);

  const origOpenNpc = window.openNpcDialog;
  window.openNpcDialog = function(en) {
    if (en && en.npcData && en.npcData.isMerchant) {
      return origOpenNpc ? origOpenNpc(en) : undefined;
    }

    const npc = (en && en.npcData) || {};
    const qid = npc.questId || ("q_" + en.id);
    const aq = window.activeQuests || (window.activeQuests = {});

    let talkAdvanced = false;
    Object.keys(aq).forEach(k => {
      const s = aq[k];
      if (s && s.status === "active" && s.meta && s.meta.questType === "talk" && (s.progress || 0) < 1) {
        const targetNpcName = (s.meta.targetNpcName || "").trim().toLowerCase();
        if (targetNpcName && (npc.name || "").trim().toLowerCase() === targetNpcName) {
          s.progress = 1;
          talkAdvanced = true;
          saveQ();
          if (typeof addChatLine === "function") addChatLine("", "💬 Послание передано персонажу «" + npc.name + "»!", "#2ecc71");
        }
      }
    });

    const dlg = document.getElementById("npc-dialog-modal");
    if (!dlg) return origOpenNpc ? origOpenNpc(en) : undefined;

    if (npc.reqQuestId && (!aq[npc.reqQuestId] || aq[npc.reqQuestId].status !== "completed")) {
      document.getElementById("dlg-npc-name").innerText = npc.name || "NPC";
      document.getElementById("dlg-quest-title").innerText = "🔒 Задание недоступно";
      document.getElementById("dlg-quest-desc").innerText = "Сначала завершите предыдущее задание цепочки (" + npc.reqQuestId + ").";
      document.getElementById("dlg-quest-goal").innerHTML = "<span style='color:#ff7b72;'>Требуется: <b>" + npc.reqQuestId + "</b></span>";
      document.getElementById("dlg-action-btn").style.display = "none";
      dlg.style.display = "flex";
      isUiOpen = true;
      return;
    }

    const st = aq[qid];
    const qType = npc.questType || "kill";
    const goal = Math.max(1, Number(npc.goalCount) || 1);
    let prog = st ? (st.progress || 0) : 0;
    if (qType === "deliver" && npc.targetItemName) {
      prog = Math.min(goal, window.countHeroItemByName(npc.targetItemName));
      if (st) st.progress = prog;
    }

    let goalText = "Победить мобов" + (npc.targetTag ? " [" + npc.targetTag + "]" : "") + ": " + prog + " / " + goal;
    if (qType === "collect") goalText = "Собрать трофеев: " + prog + " / " + goal;
    else if (qType === "deliver") goalText = "Принести «" + (npc.targetItemName || "Предмет") + "»: " + prog + " / " + goal;
    else if (qType === "visit") goalText = "Разведать точку (" + (npc.targetMapId || "текущая") + " " + (npc.targetGx || 0) + "," + (npc.targetGy || 0) + "): " + (prog >= 1 ? "Готово" : "В пути");
    else if (qType === "talk") goalText = "Поговорить с «" + (npc.targetNpcName || "NPC") + "»: " + (prog >= 1 ? "Готово" : "Не выполнено");

    const rewGold = Number(npc.rewardGold) || 0;
    const rewItemObj = npc.rewardDbItem || (npc.rewardName ? { icon: npc.rewardIcon || "🗡️", name: npc.rewardName, type: npc.rewardType || "atk", val: npc.rewardVal || 15 } : null);

    document.getElementById("dlg-npc-name").innerText = (npc.name || "NPC") + (npc.repeatable ? " 🔄" : "");
    document.getElementById("dlg-quest-title").innerText = "📜 " + (npc.title || "Задание");
    document.getElementById("dlg-quest-desc").innerText = (talkAdvanced ? "✅ Вы передали сообщение!\n\n" : "") + (npc.desc || "Помоги мне в подземелье!");

    let rewHtml = "<span style='color:#2ecc71;'>+" + (npc.rewardXp || 100) + " XP</span>";
    if (rewGold > 0) rewHtml += " • <span style='color:#ffd700;'>+" + rewGold + " 💰</span>";
    if (rewItemObj) rewHtml += " • " + (window.renderItemVisualHtml ? window.renderItemVisualHtml(rewItemObj, 18) : (rewItemObj.icon || "🎁")) + " " + rewItemObj.name;

    document.getElementById("dlg-quest-goal").innerHTML =
      "<div><b>Цель:</b> <span style='color:#ffe58f;'>" + goalText + "</span></div>" +
      "<div style='margin-top:4px;'><b>Награда:</b> " + rewHtml + "</div>";

    const actBtn = document.getElementById("dlg-action-btn");
    if (!st || (st.status === "completed" && npc.repeatable)) {
      actBtn.style.display = "block";
      actBtn.innerText = npc.repeatable && st ? "🔄 Взять повторно" : "Принять квест";
      actBtn.style.background = "linear-gradient(180deg,#2ecc71,#27ae60)";
      actBtn.onclick = function() {
        aq[qid] = {
          status: "active",
          progress: (qType === "deliver" && npc.targetItemName) ? Math.min(goal, window.countHeroItemByName(npc.targetItemName)) : 0,
          meta: {
            title: npc.title || "Задание",
            desc: npc.desc || "",
            npcName: npc.name || "NPC",
            npcGx: en.gx,
            npcGy: en.gy,
            mapId: window.currentMapId || "default",
            questType: qType,
            goalCount: goal,
            targetTag: npc.targetTag || "",
            targetItemName: npc.targetItemName || "",
            targetNpcName: npc.targetNpcName || "",
            targetMapId: npc.targetMapId || "",
            targetGx: Number(npc.targetGx) || 0,
            targetGy: Number(npc.targetGy) || 0
          }
        };
        saveQ();
        if (typeof addChatLine === "function") addChatLine("", "📜 Принято задание: «" + (npc.title || "Задание") + "»", "#ffe58f");
        dlg.style.display = "none";
        isUiOpen = false;
      };
    } else if (st.status === "active" && prog >= goal) {
      actBtn.style.display = "block";
      actBtn.innerText = "🎁 Забрать награду";
      actBtn.style.background = "linear-gradient(180deg,#f39c12,#d35400)";
      actBtn.onclick = function() {
        if (qType === "deliver" && npc.targetItemName) {
          if (window.countHeroItemByName(npc.targetItemName) < goal) {
            alert("Не хватает предметов в рюкзаке!");
            return;
          }
          window.consumeHeroItemByName(npc.targetItemName, goal);
        }
        st.status = "completed";
        saveQ();
        if (typeof gainXp === "function") gainXp(npc.rewardXp || 100);
        if (rewGold > 0 && typeof window.setHeroGold === "function" && typeof window.getHeroGold === "function") {
          window.setHeroGold(window.getHeroGold() + rewGold);
        }
        if (rewItemObj && Array.isArray(hero.bag) && hero.bag.length < 12) {
          hero.bag.push(Object.assign({}, JSON.parse(JSON.stringify(rewItemObj)), { collected: false }));
          if (typeof renderBag === "function") renderBag();
        }
        if (typeof addChatLine === "function") addChatLine("", "🎁 Задание «" + (npc.title || "Квест") + "» выполнено!", "#2ecc71");
        dlg.style.display = "none";
        isUiOpen = false;
      };
    } else if (st.status === "active") {
      actBtn.style.display = "none";
    } else {
      document.getElementById("dlg-quest-desc").innerText = "Спасибо за помощь, герой! Это задание уже выполнено.";
      actBtn.style.display = "none";
    }

    dlg.style.display = "flex";
    isUiOpen = true;
  };

  // === ЖУРНАЛ ЗАДАНИЙ ===
  document.getElementById("quest-journal-modal")?.remove();
  const jModal = document.createElement("div");
  jModal.id = "quest-journal-modal";
  jModal.className = "modal-overlay";
  jModal.onclick = function(ev) { if (ev && ev.target === jModal && Date.now() - (window._lastModalOpenedAt || 0) > 350 && typeof closeAllModals === "function") closeAllModals(); };
  jModal.innerHTML = '<div class="modal-window" style="max-width:330px;max-height:85vh;overflow-y:auto;" onclick="event.stopPropagation()"><div class="modal-header"><span>📜 Журнал заданий</span><button class="close-btn" onclick="closeAllModals()">✕</button></div><div id="quest-journal-list" style="display:flex;flex-direction:column;gap:7px;max-height:55vh;overflow-y:auto;"></div><button class="menu-action-btn" onclick="closeAllModals()">Закрыть</button></div>';
  document.body.appendChild(jModal);

  window.abandonQuest = function(qid) {
    if (!window.activeQuests || !window.activeQuests[qid]) return;
    if (confirm("Отказаться от этого задания?")) {
      delete window.activeQuests[qid];
      saveQ();
      window.renderQuestJournal();
    }
  };

  window.renderQuestJournal = function() {
    const box = document.getElementById("quest-journal-list");
    if (!box) return;
    const aq = window.activeQuests || {};
    const keys = Object.keys(aq);
    if (keys.length === 0) {
      box.innerHTML = "<div style='color:#8b949e;text-align:center;padding:12px;font-size:12px;'>У вас пока нет принятых заданий.<br>Поговорите с NPC (знак <b>!</b> над головой).</div>";
      return;
    }

    box.innerHTML = keys.map(qid => {
      const st = aq[qid];
      const m = st.meta || { title: qid, desc: "", npcName: "NPC", goalCount: 1 };
      const isDone = st.status === "completed";
      const goal = Math.max(1, Number(m.goalCount) || 1);
      const prog = Math.min(goal, Number(st.progress) || 0);
      const ready = !isDone && prog >= goal;

      return "<div style='background:#0d1117;border:1px solid " + (isDone ? "#238636" : (ready ? "#f39c12" : "#30363d")) + ";border-radius:8px;padding:8px;'>" +
        "<div style='display:flex;justify-content:space-between;align-items:center;'>" +
          "<b style='color:" + (isDone ? "#7ee787" : "#ffe58f") + ";font-size:12px;'>" + (isDone ? "✅ " : (ready ? "🎁 " : "📜 ")) + (m.title || qid) + "</b>" +
          "<span style='font-size:10px;color:#79c0ff;font-weight:bold;'>" + (isDone ? "Завершено" : (prog + " / " + goal)) + "</span>" +
        "</div>" +
        "<div style='font-size:10px;color:#8b949e;margin-top:2px;'>Заказчик: " + (m.npcName || "NPC") + "</div>" +
        (m.desc ? "<div style='font-size:11px;color:#c9d1d9;margin-top:4px;'>" + m.desc + "</div>" : "") +
        (!isDone ? "<button type='button' onclick='window.abandonQuest(\"" + qid + "\")' style='margin-top:6px;padding:3px 8px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-size:10px;cursor:pointer;'>Отказаться</button>" : "") +
      "</div>";
    }).join("");
  };

  window.openQuestJournal = function() {
    window._lastModalOpenedAt = Date.now();
    if (typeof closeAllModals === "function") closeAllModals();
    window.renderQuestJournal();
    const el = document.getElementById("quest-journal-modal");
    if (el) { el.style.zIndex = "72"; el.style.display = "flex"; }
    isUiOpen = true;
  };

  setInterval(function() {
    const win = document.querySelector("#main-menu-modal .modal-window");
    if (win && !document.getElementById("menu-journal-btn")) {
      const grid = win.querySelector("div[style*='grid-template-columns']");
      if (grid) {
        const jb = document.createElement("button");
        jb.id = "menu-journal-btn";
        jb.type = "button";
        jb.style.cssText = "grid-column:1/-1;padding:10px;background:linear-gradient(180deg,#2c3440 0%,#181d24 100%);border:1.5px solid #d4af37;border-radius:10px;color:#ffe58f;font-weight:bold;display:flex;align-items:center;justify-content:center;gap:8px;font-size:13px;";
        jb.innerHTML = "<span>📜</span><span>Журнал заданий</span>";
        jb.onclick = window.openQuestJournal;
        grid.appendChild(jb);
      }
    }
  }, 600);

  // === ЗОЛОТОЙ КОМПАС-УКАЗАТЕЛЬ К ЦЕЛИ АКТИВНОГО КВЕСТА ===
  const origDrawHeroHook = window.drawChar;
  window.drawChar = function(c) {
    origDrawHeroHook(c);
    if (c !== hero || typeof ctx === "undefined" || !hero) return;

    const aq = window.activeQuests || {};
    const activeIds = Object.keys(aq).filter(k => aq[k] && aq[k].status === "active");
    if (activeIds.length === 0) return;

    const st = aq[activeIds[0]];
    const m = st.meta || {};
    const goal = Math.max(1, Number(m.goalCount) || 1);
    const isReady = (st.progress || 0) >= goal;
    const curMap = window.currentMapId || "default";

    let tx = null, ty = null;
    if (isReady && (!m.mapId || m.mapId === curMap) && typeof m.npcGx === "number") {
      tx = m.npcGx; ty = m.npcGy;
    } else if (!isReady && m.questType === "visit" && (!m.targetMapId || m.targetMapId === curMap)) {
      tx = Number(m.targetGx); ty = Number(m.targetGy);
    } else if (!isReady && m.questType === "talk" && Array.isArray(enemies)) {
      const targetNpc = enemies.find(e => e && e.alive && e.isNpc && e.npcData && (e.npcData.name || "").toLowerCase() === (m.targetNpcName || "").toLowerCase());
      if (targetNpc) { tx = targetNpc.gx; ty = targetNpc.gy; }
    } else if (!isReady && m.questType === "kill" && Array.isArray(enemies)) {
      const reqTag = (m.targetTag || "").trim().toLowerCase();
      let bestDist = 999;
      enemies.forEach(e => {
        if (!e || !e.alive || e.isNpc) return;
        if (reqTag && (e.mobTag || "").toLowerCase() !== reqTag) return;
        const d = Math.hypot(e.gx - hero.gx, e.gy - hero.gy);
        if (d < bestDist) { bestDist = d; tx = e.gx; ty = e.gy; }
      });
    }

    if (typeof tx === "number" && typeof ty === "number") {
      const dx = (tx - hero.gx) * TILE_SIZE;
      const dy = (ty - hero.gy) * TILE_SIZE;
      const dist = Math.hypot(dx, dy);
      if (dist > TILE_SIZE * 1.2) {
        const ang = Math.atan2(dy, dx);
        const cx = hero.x + OX + TILE_SIZE / 2 + Math.cos(ang) * 28;
        const cy = hero.y + OY + TILE_SIZE * 0.75 + Math.sin(ang) * 28;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fillStyle = isReady ? "#2ecc71" : "#ffd700";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#000";
        ctx.stroke();
        ctx.restore();
      }
    }
  };
})();
