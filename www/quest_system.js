(function() {
  document.querySelectorAll(".npc-brush-btn").forEach(el => el.remove());

  try {
    window.activeQuests = window.activeQuests || JSON.parse(localStorage.getItem("rpg_active_quests") || "{}");
  } catch (e) {
    window.activeQuests = {};
  }

  function saveQuestProgress() {
    try { localStorage.setItem("rpg_active_quests", JSON.stringify(window.activeQuests)); } catch (e) {}
  }

  if (!ctx._npcStrokeHooked) {
    ctx._npcStrokeHooked = true;
    const prevStroke = ctx.strokeRect.bind(ctx);
    ctx.strokeRect = function(x, y, w, h) {
      if (ctx.strokeStyle === "rgba(231, 76, 60, 0.7)" || ctx.strokeStyle === "#ff3b30") {
        const gx = Math.round((x - 2 - OX) / TILE_SIZE);
        const gy = Math.round((y - 2 - OY) / TILE_SIZE);
        const isNeutral = Array.isArray(enemies) && enemies.some(e => e.alive && e.isNpc && e.gx === gx && e.gy === gy);
        if (isNeutral) {
          ctx.strokeStyle = "rgba(46, 204, 113, 0.9)";
        }
      }
      return prevStroke(x, y, w, h);
    };
  }

  function drawNpcLabelsOverChars() {
    if (!Array.isArray(enemies)) return;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (!en.alive || !en.isNpc) continue;
      const info = en.npcData || { questId: "q_" + en.id, name: "NPC", goalCount: 3 };
      const qid = info.questId || ("q_" + en.id);
      const tx = en.x + OX + TILE_SIZE / 2;
      const ty = en.y + OY - 12;

      ctx.save();
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.9)";
      ctx.strokeText("🧙 " + (info.name || "NPC"), tx, ty);
      ctx.fillStyle = "#ffe58f";
      ctx.fillText("🧙 " + (info.name || "NPC"), tx, ty);

      const st = window.activeQuests[qid];
      const mark = (st && st.status === "completed") ? "" : (st && st.status === "active" ? "?" : "!");
      if (mark) {
        ctx.font = "bold 16px sans-serif";
        ctx.strokeText(mark, tx, ty - 15);
        ctx.fillStyle = (st && (st.progress || 0) >= (info.goalCount || 1)) ? "#2ecc71" : "#ffd700";
        ctx.fillText(mark, tx, ty - 15);
      }
      ctx.restore();
    }
  }

  function hookDrawAllObstaclesForNpcLabels() {
    if (typeof window.drawAllObstacles === "function" && !window.drawAllObstacles._npcLabelWrapped) {
      const prevObs = window.drawAllObstacles;
      const wrapped = function() {
        prevObs();
        drawNpcLabelsOverChars();
      };
      wrapped._npcLabelWrapped = true;
      window.drawAllObstacles = wrapped;
    }
  }
  hookDrawAllObstaclesForNpcLabels();
  if (!window._npcLabelWatcher) {
    window._npcLabelWatcher = setInterval(hookDrawAllObstaclesForNpcLabels, 400);
  }
  document.getElementById("npc-dialog-modal")?.remove();
  const dlg = document.createElement("div");
  dlg.id = "npc-dialog-modal";
  dlg.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.85);z-index:68;align-items:center;justify-content:center;";
  dlg.innerHTML =
    '<div style="background:linear-gradient(180deg,#232933 0%,#14181f 100%);border:2px solid #d4af37;border-radius:14px;padding:16px;width:86%;max-width:310px;color:#f0e6d2;box-shadow:0 8px 28px rgba(0,0,0,0.9);">' +
      '<div style="display:flex;align-items:center;gap:10px;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:8px;margin-bottom:10px;">' +
        '<div style="font-size:30px;">🧙</div>' +
        '<div><div id="dlg-npc-name" style="font-size:15px;font-weight:bold;color:#ffe58f;">Старейшина</div>' +
        '<div id="dlg-quest-title" style="font-size:12px;color:#79c0ff;">Задание</div></div>' +
      '</div>' +
      '<div id="dlg-quest-desc" style="font-size:12px;line-height:1.4;margin-bottom:10px;color:#d0d7de;"></div>' +
      '<div id="dlg-quest-goal" style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;font-size:11px;margin-bottom:12px;"></div>' +
      '<div style="display:flex;gap:8px;">' +
        '<button type="button" id="dlg-action-btn" style="flex:2;padding:9px;background:linear-gradient(180deg,#2ecc71,#27ae60);border:none;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;">Принять</button>' +
        '<button type="button" id="dlg-close-btn" style="flex:1;padding:9px;background:#30363d;border:none;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;">Закрыть</button>' +
      '</div>' +
    '</div>';
  document.body.appendChild(dlg);

  document.getElementById("dlg-close-btn").onclick = function() {
    dlg.style.display = "none";
    isUiOpen = false;
  };

  window.openNpcDialog = function(en) {
    const npc = en.npcData || {
      questId: "q_" + en.id, name: "Старейшина", title: "Охота в зале",
      desc: "Помоги очистить подземелье!", questType: "kill", goalCount: 3,
      rewardXp: 120, rewardIcon: "🗡️", rewardName: "Клинок Стража", rewardType: "atk", rewardVal: 15
    };
    const qid = npc.questId || ("q_" + en.id);
    const st = window.activeQuests[qid];
    const typeLabel = (npc.questType === "collect") ? "Собрать трофеев" : "Победить мобов";

    document.getElementById("dlg-npc-name").innerText = npc.name || "NPC";
    document.getElementById("dlg-quest-title").innerText = "📜 " + (npc.title || "Задание");
    document.getElementById("dlg-quest-desc").innerText = npc.desc || "Помоги мне в подземелье!";

    const prog = st ? (st.progress || 0) : 0;
    document.getElementById("dlg-quest-goal").innerHTML =
      "<div><b>Цель:</b> " + typeLabel + ": <span style='color:#ffe58f;'>" + prog + " / " + npc.goalCount + "</span></div>" +
      "<div style='margin-top:4px;'><b>Награда:</b> <span style='color:#2ecc71;'>+" + (npc.rewardXp || 100) + " XP</span> и " + (npc.rewardIcon || "🗡️") + " " + (npc.rewardName || "Награда") + "</div>";

    const actBtn = document.getElementById("dlg-action-btn");
    if (!st) {
      actBtn.style.display = "block";
      actBtn.innerText = "Принять квест";
      actBtn.style.background = "linear-gradient(180deg,#2ecc71,#27ae60)";
      actBtn.onclick = function() {
        window.activeQuests[qid] = { status: "active", progress: 0 };
        saveQuestProgress();
        if (typeof addChatLine === "function") addChatLine("", "📜 Принято задание: «" + npc.title + "» (0/" + npc.goalCount + ")", "#ffe58f");
        dlg.style.display = "none";
        isUiOpen = false;
      };
    } else if (st.status === "active" && prog >= npc.goalCount) {
      actBtn.style.display = "block";
      actBtn.innerText = "🎁 Забрать награду";
      actBtn.style.background = "linear-gradient(180deg,#f39c12,#d35400)";
      actBtn.onclick = function() {
        st.status = "completed";
        saveQuestProgress();
        if (typeof gainXp === "function") gainXp(npc.rewardXp || 100);
        if (Array.isArray(hero.bag) && hero.bag.length < 12) {
          hero.bag.push({
            icon: npc.rewardIcon || "🗡️",
            name: npc.rewardName || "Награда",
            type: npc.rewardType || "atk",
            val: npc.rewardVal || 15
          });
          if (typeof renderBag === "function") renderBag();
        }
        if (typeof addChatLine === "function") addChatLine("", "🎁 Квест «" + npc.title + "» выполнен! Получено +" + npc.rewardXp + " XP!", "#2ecc71");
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

  if (window._npcTapBound === undefined) {
    window._npcTapBound = true;
    canvas.addEventListener("touchstart", function(e) {
      if (window.isEditorMode || isUiOpen || e.target !== canvas) return;
      const t = e.touches.item(0);
      const wx = (t.clientX - canvas.width / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
      const wy = (t.clientY - canvas.height / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
      const cgx = Math.floor(wx / TILE_SIZE);
      const cgy = Math.floor(wy / TILE_SIZE);

      const npcChar = Array.isArray(enemies) && enemies.find(en => en.alive && en.isNpc && Math.abs(cgx - en.gx) <= 1 && (cgy === en.gy || cgy === en.gy - 1));
      if (npcChar) {
        e.stopImmediatePropagation();
        hero.targetEnemy = null;
        window.openNpcDialog(npcChar);
      }
    }, true);
  }

  function advanceQuestProgress(qType) {
    if (!Array.isArray(enemies)) return;
    let changed = false;
    enemies.forEach(en => {
      if (!en.alive || !en.isNpc || !en.npcData) return;
      const n = en.npcData;
      const qid = n.questId || ("q_" + en.id);
      const nType = n.questType || "kill";
      const st = window.activeQuests[qid];
      if (nType === qType && st && st.status === "active" && (st.progress || 0) < n.goalCount) {
        st.progress = (st.progress || 0) + 1;
        changed = true;
        if (typeof addChatLine === "function") {
          addChatLine("", st.progress >= n.goalCount ? ("✅ Квест «" + n.title + "» выполнен! Вернитесь к " + n.name + ".") : ("📜 Прогресс «" + n.title + "»: " + st.progress + "/" + n.goalCount), "#ffe58f");
        }
      }
    });
    if (changed) saveQuestProgress();
  }

  if (!window._npcKillWatcher) {
    window._npcKillWatcher = setInterval(function() {
      if (hero && hero.targetEnemy && hero.targetEnemy.isNpc) {
        hero.targetEnemy = null;
      }
      if (typeof socket !== "undefined" && socket && socket._npcKillHook === undefined) {
        socket._npcKillHook = true;
        const prevM = socket.onmessage;
        socket.onmessage = function(ev) {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === "mobKilled") advanceQuestProgress("kill");
          } catch (e) {}
          if (prevM) prevM.call(this, ev);
        };
      }
      if (typeof hero !== "undefined" && Array.isArray(hero.bag)) {
        if (typeof window._lastBagCount === "number" && hero.bag.length > window._lastBagCount) {
          advanceQuestProgress("collect");
        }
        window._lastBagCount = hero.bag.length;
      }
    }, 300);
  }

  setInterval(function() {
    if (!Array.isArray(enemies)) return;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en && en.isNpc) {
        en.alive = true;
        en.hp = en.maxHp || 9999;
        en.moving = false;
        en.state = "idle";
        if (typeof en.spawnGx === "number") {
          en.gx = en.spawnGx;
          en.gy = en.spawnGy;
          en.x = en.spawnGx * TILE_SIZE;
          en.y = en.spawnGy * TILE_SIZE;
        }
      }
    }
    if (typeof hero !== "undefined" && hero && hero.targetEnemy && hero.targetEnemy.isNpc) {
      hero.targetEnemy = null;
    }
  }, 100);


  setInterval(function() {
    if (!Array.isArray(enemies)) return;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en && en.isNpc) {
        en.alive = true;
        en.hp = en.maxHp || 9999;
        en.moving = false;
        en.state = "idle";
        if (typeof en.spawnGx === "number") {
          en.gx = en.spawnGx;
          en.gy = en.spawnGy;
          en.x = en.spawnGx * TILE_SIZE;
          en.y = en.spawnGy * TILE_SIZE;
        }
      }
    }
    if (typeof hero !== "undefined" && hero && hero.targetEnemy && hero.targetEnemy.isNpc) {
      hero.targetEnemy = null;
    }
  }, 100);


  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._npcSyncHooked) {
      socket._npcSyncHooked = true;
      const origOnMsg = socket.onmessage;
      socket.onmessage = function(ev) {
        if (origOnMsg) origOnMsg.call(this, ev);
        try {
          const msg = JSON.parse(ev.data);
          const list = (msg.mapData && msg.mapData.mobs) || msg.mobs;
          if (Array.isArray(list) && Array.isArray(enemies)) {
            list.forEach(sm => {
              if (sm.isNpc) {
                const local = enemies.find(e => e.id === sm.id);
                if (local) {
                  local.isNpc = true;
                  local.npcData = sm.npcData || local.npcData;
                  local.spawnGx = sm.gx;
                  local.spawnGy = sm.gy;
                }
              }
            });
          }
        } catch (e) {}
      };
    }
  }, 250);

})();
