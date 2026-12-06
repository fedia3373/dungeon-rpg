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

  if (typeof window.updateSingleEnemy === "function" && !window.updateSingleEnemy._npcWrapped) {
    const origUpdateEnemy = window.updateSingleEnemy;
    const wrappedUpdate = function(en) {
      if (en && en.isNpc) {
        en.alive = true;
        en.hp = en.maxHp || 9999;
        en.moving = false;
        en.isAttacking = false;
        en.dir = 0;
        if (typeof en.spawnGx === "number") {
          en.gx = en.spawnGx;
          en.gy = en.spawnGy;
          en.x = en.spawnGx * TILE_SIZE;
          en.y = en.spawnGy * TILE_SIZE;
        }
        return;
      }
      return origUpdateEnemy(en);
    };
    wrappedUpdate._npcWrapped = true;
    window.updateSingleEnemy = wrappedUpdate;
  }

  if (typeof window.drawChar === "function" && !window.drawChar._npcWrapped) {
    const origDrawChar = window.drawChar;
    const wrappedDrawChar = function(c) {
      if (c && c.isNpc) {
        const prevIsEnemy = c.isEnemy;
        c.isEnemy = false;
        c.targetGx = c.gx;
        c.targetGy = c.gy;
        c.moving = false;
        c.isAttacking = false;
        origDrawChar(c);
        c.isEnemy = prevIsEnemy;

        const info = c.npcData || { questId: "q_" + c.id, name: "NPC", goalCount: 3 };
        const qid = info.questId || ("q_" + c.id);
        let h = TILE_SIZE * 1.6;
        if (typeof anims !== "undefined" && anims.idle && anims.idle[0] && anims.idle[0].naturalHeight > 0) {
          h = anims.idle[0].naturalHeight * (typeof SPRITE_SCALE !== "undefined" ? SPRITE_SCALE : 1);
        }
        const tx = c.x + OX + TILE_SIZE / 2;
        const ty = c.y + OY + TILE_SIZE - h - 10;

        ctx.save();
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,0.9)";
        ctx.strokeText((info.isMerchant ? "💰 " : "🧙 ") + (info.name || "NPC"), tx, ty);
        ctx.fillStyle = "#ffe58f";
        ctx.fillText("🧙 " + (info.name || "NPC"), tx, ty);

        const st = window.activeQuests[qid];

        const locked = info.reqQuestId && (!window.activeQuests[info.reqQuestId] || window.activeQuests[info.reqQuestId].status !== "completed");
        const mark = info.isMerchant ? "" : (locked ? "🔒" : ((st && st.status === "completed") ? "" : (st && st.status === "active" ? "?" : "!")));
        if (mark) {
          ctx.font = "bold 16px sans-serif";
          ctx.strokeText(mark, tx, ty - 14);
          ctx.fillStyle = (st && (st.progress || 0) >= (info.goalCount || 1)) ? "#2ecc71" : "#ffd700";
          ctx.fillText(mark, tx, ty - 14);
        }
        ctx.restore();
        return;
      }
      return origDrawChar(c);
    };
    wrappedDrawChar._npcWrapped = true;
    window.drawChar = wrappedDrawChar;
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

  
  window.getHeroGold = function() {
    if (typeof hero !== "undefined" && typeof hero.gold === "number") return hero.gold;
    const saved = Number(localStorage.getItem("rpg_hero_gold") || 50);
    if (typeof hero !== "undefined") hero.gold = saved;
    return saved;
  };
  window.setHeroGold = function(val) {
    const clean = Math.max(0, Math.floor(val));
    if (typeof hero !== "undefined") hero.gold = clean;
    try { localStorage.setItem("rpg_hero_gold", String(clean)); } catch (e) {}
    const lbl = document.getElementById("bag-gold-label");
    if (lbl) lbl.innerText = "💰 Золото: " + clean;
    const shopLbl = document.getElementById("shop-gold-val");
    if (shopLbl) shopLbl.innerText = clean + " 💰";
  };
  window.getHeroGold();

  setInterval(function() {
    if (typeof hero === "undefined" || !Array.isArray(hero.bag)) return;
    let added = 0;
    for (let i = hero.bag.length - 1; i >= 0; i--) {
      if (hero.bag[i] && hero.bag[i].type === "gold") {
        added += (Number(hero.bag[i].val) || 10);
        hero.bag.splice(i, 1);
      }
    }
    if (added > 0) {
      window.setHeroGold(window.getHeroGold() + added);
      if (typeof renderBag === "function") renderBag();
      if (typeof addChatLine === "function") addChatLine("", "💰 Получено золота: +" + added + " (Всего: " + window.getHeroGold() + ")", "#ffd700");
    }
    const bagModal = document.getElementById("bag-modal");
    if (bagModal && !document.getElementById("bag-gold-label")) {
      const gDiv = document.createElement("div");
      gDiv.id = "bag-gold-label";
      gDiv.style.cssText = "text-align:center;color:#ffd700;font-weight:bold;font-size:13px;margin-bottom:6px;";
      gDiv.innerText = "💰 Золото: " + window.getHeroGold();
      const grid = bagModal.querySelector(".bag-grid");
      if (grid && grid.parentElement) grid.parentElement.insertBefore(gDiv, grid);
    }
  }, 250);

  document.getElementById("merchant-shop-modal")?.remove();
  const shopModal = document.createElement("div");
  shopModal.id = "merchant-shop-modal";
  shopModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:69;align-items:center;justify-content:center;";
  shopModal.innerHTML = `
    <div style="background:linear-gradient(180deg,#232933 0%,#14181f 100%);border:2px solid #d4af37;border-radius:14px;padding:14px;width:92%;max-width:350px;max-height:88vh;overflow-y:auto;color:#f0e6d2;box-shadow:0 8px 28px rgba(0,0,0,0.9);">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:8px;margin-bottom:10px;">
        <div style="font-size:15px;font-weight:bold;color:#ffe58f;" id="shop-title">💰 Лавка торговца</div>
        
      </div>
      <div style="font-size:11px;color:#79c0ff;font-weight:bold;margin-bottom:6px;text-transform:uppercase;letter-spacing:0.4px;">🛒 Купить у торговца:</div>
      <div id="shop-buy-list" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:12px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;border-top:1px solid rgba(255,255,255,0.1);padding-top:8px;"><span style="font-size:11px;color:#a5d6ff;font-weight:bold;text-transform:uppercase;letter-spacing:0.4px;">🎒 Продать из рюкзака:</span><span id="shop-gold-val" style="background:#0d1117;border:1.5px solid #d4af37;border-radius:8px;padding:3px 9px;color:#ffd700;font-weight:bold;font-size:12px;">💰 50</span></div>
      <div id="shop-sell-list" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-height:165px;overflow-y:auto;margin-bottom:12px;"></div>
      <button type="button" id="shop-close-btn" style="width:100%;padding:9px;background:#30363d;border:1px solid #484f58;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;">Закрыть лавку</button>
    </div>`;
  document.body.appendChild(shopModal);
  document.getElementById("shop-close-btn").onclick = function() { shopModal.style.display = "none"; isUiOpen = false; };

  window.openMerchantShop = function(en) {
    const data = en.npcData || {};
    const items = Array.isArray(data.shopItems) && data.shopItems.length > 0 ? data.shopItems : [
      { icon: "🧪", name: "Эликсир", type: "heal", val: 50, price: 25 },
      { icon: "🗡️", name: "Клинок", type: "atk", val: 12, price: 60 },
      { icon: "📜", name: "Свиток", type: "lvl", val: 1, price: 100 }
    ];
    document.getElementById("shop-title").innerText = "💰 " + (data.name || "Торговец");

    const renderShopLists = function() {
      document.getElementById("shop-gold-val").innerText = "💰 " + window.getHeroGold();
      const buyBox = document.getElementById("shop-buy-list");
      buyBox.innerHTML = "";
      items.forEach(it => {
        const card = document.createElement("div");
        card.style.cssText = "background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px 4px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3px;";
        card.innerHTML =
          "<div style='font-size:22px;line-height:1.1;'>" + it.icon + "</div>" +
          "<div style='font-size:10px;font-weight:bold;color:#f0f6fc;line-height:1.15;height:22px;overflow:hidden;'>" + it.name + "</div>" +
          "<div style='font-size:9px;color:#8b949e;'>+" + it.val + "</div>";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.innerText = it.price + " 💰";
        btn.style.cssText = "width:100%;padding:4px 2px;margin-top:2px;background:#238636;border:none;border-radius:5px;color:#fff;font-weight:bold;font-size:10px;cursor:pointer;";
        btn.onclick = function() {
          if (window.getHeroGold() < it.price) { alert("Недостаточно золота!"); return; }
          if (!Array.isArray(hero.bag) || hero.bag.length >= 12) { alert("Рюкзак переполнен!"); return; }
          window.setHeroGold(window.getHeroGold() - it.price);
          hero.bag.push({ icon: it.icon, name: it.name, type: it.type, val: it.val });
          if (typeof renderBag === "function") renderBag();
          if (typeof addChatLine === "function") addChatLine("", "🛍️ Куплено: " + it.icon + " " + it.name + " за " + it.price + " 💰", "#2ecc71");
          renderShopLists();
        };
        card.appendChild(btn);
        buyBox.appendChild(card);
      });

      const sellBox = document.getElementById("shop-sell-list");
      sellBox.innerHTML = "";
      if (!Array.isArray(hero.bag) || hero.bag.length === 0) {
        sellBox.innerHTML = "<div style='grid-column:1/-1;color:#8b949e;font-size:11px;text-align:center;padding:12px 0;'>В рюкзаке нет вещей для продажи</div>";
      } else {
        hero.bag.forEach((bit, bIdx) => {
          const sCard = document.createElement("div");
          sCard.style.cssText = "background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px 4px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:3px;";
          sCard.innerHTML =
            "<div style='font-size:20px;line-height:1.1;'>" + bit.icon + "</div>" +
            "<div style='font-size:10px;color:#c9d1d9;line-height:1.15;height:22px;overflow:hidden;'>" + bit.name + "</div>";
          const sBtn = document.createElement("button");
          sBtn.type = "button";
          sBtn.innerText = "+15 💰";
          sBtn.style.cssText = "width:100%;padding:4px 2px;margin-top:2px;background:#9e6a03;border:none;border-radius:5px;color:#fff;font-size:10px;font-weight:bold;cursor:pointer;";
          sBtn.onclick = function() {
            hero.bag.splice(bIdx, 1);
            window.setHeroGold(window.getHeroGold() + 15);
            if (typeof renderBag === "function") renderBag();
            if (typeof addChatLine === "function") addChatLine("", "💰 Продано: " + bit.icon + " " + bit.name + " (+15 💰)", "#ffd700");
            renderShopLists();
          };
          sCard.appendChild(sBtn);
          sellBox.appendChild(sCard);
        });
      }
    };

    renderShopLists();
    shopModal.style.display = "flex";
    isUiOpen = true;
  };

  window.openNpcDialog = function(en) {
    if (en && en.npcData && en.npcData.isMerchant) { return window.openMerchantShop(en); }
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

  window.handleNpcTap = function(e) {
    if (window.isEditorMode || isUiOpen || e.target !== canvas) return;
    const t = e.touches.item(0);
    const wx = (t.clientX - canvas.width / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
    const wy = (t.clientY - canvas.height / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
    const cgx = Math.floor(wx / TILE_SIZE);
    const cgy = Math.floor(wy / TILE_SIZE);

    const npcChar = Array.isArray(enemies) && enemies.find(en => en.alive && en.isNpc && cgx === en.gx && cgy === en.gy);
    if (npcChar) {
      e.stopImmediatePropagation();
      hero.targetEnemy = null;
      window.openNpcDialog(npcChar);
    }
  };

  if (window._npcTapBound === undefined) {
    window._npcTapBound = true;
    canvas.addEventListener("touchstart", function(e) { if (window.handleNpcTap) window.handleNpcTap(e); }, true);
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

  if (!window._npcSyncWatcher) {
    window._npcSyncWatcher = setInterval(function() {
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
  }

  if (typeof window.drawChar === "function" && !window.drawChar._scaleWrapped) {
    const prevDC = window.drawChar;
    const wDC = function(c) {
      if (c && c.scale && c.scale !== 1 && typeof SPRITE_SCALE !== "undefined") {
        const oldS = SPRITE_SCALE;
        window.SPRITE_SCALE = oldS * c.scale;
        prevDC(c);
        window.SPRITE_SCALE = oldS;
        return;
      }
      return prevDC(c);
    };
    wDC._scaleWrapped = true;
    window.drawChar = wDC;
  }


  
  window.getHeroStatsAlloc = function() {
    if (typeof hero === "undefined" || !hero) return { str: 0, vit: 0, agi: 0, blk: 0 };
    if (!hero.statsAlloc) {
      try {
        hero.statsAlloc = JSON.parse(localStorage.getItem("rpg_hero_stats") || '{"str":0,"vit":0,"agi":0,"blk":0}');
      } catch (e) {
        hero.statsAlloc = { str: 0, vit: 0, agi: 0, blk: 0 };
      }
    }
    return hero.statsAlloc;
  };

  window.getFreeStatPoints = function() {
    const lvl = (typeof hero !== "undefined" && hero.level) ? hero.level : 1;
    const total = Math.max(0, (lvl - 1) * 3);
    const a = window.getHeroStatsAlloc();
    const spent = (a.str || 0) + (a.vit || 0) + (a.agi || 0) + (a.blk || 0);
    return Math.max(0, total - spent);
  };

  window.getFullHeroCombatStats = function() {
    const a = window.getHeroStatsAlloc();
    let eqAtk = 0, eqDef = 0, eqHp = 0;
    if (typeof hero !== "undefined" && hero && hero.equip) {
      ["weapon", "armor", "helmet", "ring"].forEach(s => {
        const it = hero.equip[s];
        if (it) { eqAtk += (it.atk || 0); eqDef += (it.def || 0); eqHp += (it.hp || 0); }
      });
    }
    const lvl = (typeof hero !== "undefined" && hero.level) ? hero.level : 1;
    const baseDmg = (typeof hero !== "undefined" && typeof hero.baseDamage === "number") ? hero.baseDamage : 10;
    const baseHp = (typeof hero !== "undefined" && typeof hero.baseMaxHp === "number") ? hero.baseMaxHp : 100;

    return {
      alloc: a,
      freePoints: window.getFreeStatPoints(),
      totalAtk: baseDmg + (lvl - 1) * 5 + eqAtk + (a.str || 0) * 2,
      totalDef: eqDef + (a.vit || 0) * 1,
      totalMaxHp: baseHp + (lvl - 1) * 25 + eqHp + (a.vit || 0) * 15,
      blockChance: Math.min(65, 5 + (a.blk || 0) * 2 + Math.floor((eqDef + (a.vit || 0)) * 0.5)),
      blockPower: Math.max(2, eqDef + (a.vit || 0) + (a.blk || 0) * 2),
      critChance: Math.min(60, 5 + Math.floor((a.agi || 0) * 1.5)),
      dodgeChance: Math.min(50, 5 + (a.agi || 0) * 2)
    };
  };

  if (typeof window.recalcEquipStats === "function" && !window.recalcEquipStats._statsWrapped) {
    const origRecalc = window.recalcEquipStats;
    const wrappedRecalc = function() {
      origRecalc();
      const st = window.getFullHeroCombatStats();
      if (typeof heroDamage !== "undefined") heroDamage = st.totalAtk;
      if (typeof hero !== "undefined" && hero) {
        hero.armorDef = st.totalDef;
        hero.maxHp = st.totalMaxHp;
        if (hero.hp > hero.maxHp) hero.hp = hero.maxHp;
      }
      if (typeof updateStatusBar === "function") updateStatusBar();
    };
    wrappedRecalc._statsWrapped = true;
    window.recalcEquipStats = wrappedRecalc;
  }

  document.getElementById("hero-stats-modal")?.remove();
  const statsModal = document.createElement("div");
  statsModal.id = "hero-stats-modal";
  statsModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:70;align-items:center;justify-content:center;";
  statsModal.innerHTML = `
    <div style="background:linear-gradient(180deg,#232933 0%,#14181f 100%);border:2px solid #d4af37;border-radius:14px;padding:14px;width:90%;max-width:340px;max-height:88vh;overflow-y:auto;color:#f0e6d2;box-shadow:0 8px 28px rgba(0,0,0,0.9);">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:8px;margin-bottom:10px;">
        <div style="font-size:15px;font-weight:bold;color:#ffe58f;">📊 Характеристики героя</div>
        <div id="stats-free-badge" style="background:#0d1117;border:1px solid #2ecc71;border-radius:6px;padding:2px 8px;color:#2ecc71;font-weight:bold;font-size:11px;">Очки: 0</div>
      </div>
      <div id="stats-summary-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;font-size:11px;"></div>
      <div style="font-size:11px;color:#79c0ff;font-weight:bold;margin-bottom:6px;text-transform:uppercase;border-top:1px solid rgba(255,255,255,0.1);padding-top:8px;">⚡ Развитие параметров:</div>
      <div id="stats-alloc-list" style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px;"></div>
      <button type="button" id="stats-close-btn" style="width:100%;padding:9px;background:#30363d;border:1px solid #484f58;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;">Закрыть</button>
    </div>`;
  document.body.appendChild(statsModal);
  document.getElementById("stats-close-btn").onclick = function() { statsModal.style.display = "none"; isUiOpen = false; };


  window.allocateHeroStat = function(key) {
    if (window.getFreeStatPoints() <= 0) return;
    const a = window.getHeroStatsAlloc();
    a[key] = (a[key] || 0) + 1;
    try { localStorage.setItem("rpg_hero_stats", JSON.stringify(a)); } catch (e) {}
    if (typeof window.recalcEquipStats === "function") window.recalcEquipStats();
    if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
    window.renderHeroStatsModal();
  };

  window.renderHeroStatsModal = function() {
    if (typeof window.recalcEquipStats === "function") window.recalcEquipStats();
    const st = window.getFullHeroCombatStats();
    const lvl = (typeof hero !== "undefined" && hero.level) ? hero.level : 1;
    const xp = (typeof hero !== "undefined" && hero.xp) ? hero.xp : 0;
    const maxXp = (typeof hero !== "undefined" && hero.maxXp) ? hero.maxXp : 100;
    const hp = (typeof hero !== "undefined" && hero.hp) ? hero.hp : 100;
    const doneQuests = Object.values(window.activeQuests || {}).filter(x => x && x.status === "completed").length;

    const badge = document.getElementById("stats-free-badge");
    badge.innerText = "Свободные очки: " + st.freePoints;
    badge.style.borderColor = st.freePoints > 0 ? "#2ecc71" : "#484f58";
    badge.style.color = st.freePoints > 0 ? "#2ecc71" : "#8b949e";

    const cells = [
      { icon: "⚔️", label: "Атака (Урон)", val: st.totalAtk + " ед.", color: "#ffae00" },
      { icon: "🛡️", label: "Защита (Броня)", val: st.totalDef + " ед.", color: "#4fc3f7" },
      { icon: "🔰", label: "Шанс блока", val: st.blockChance + "% (-" + st.blockPower + ")", color: "#a5d6ff" },
      { icon: "💥", label: "Шанс крита", val: st.critChance + "% (x2)", color: "#ff7b72" },
      { icon: "💨", label: "Уклонение", val: st.dodgeChance + "%", color: "#7ee787" },
      { icon: "❤️", label: "Здоровье", val: hp + " / " + st.totalMaxHp, color: "#ff6b6b" },
      { icon: "⭐", label: "Уровень / Опыт", val: lvl + " ур. (" + xp + "/" + maxXp + ")", color: "#ffe58f" },
      { icon: "💰", label: "Золото / Квесты", val: window.getHeroGold() + " 💰 | 📜 " + doneQuests, color: "#ffd700" }
    ];

    document.getElementById("stats-summary-grid").innerHTML = cells.map(c =>
      "<div style='background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px 8px;'>" +
        "<div style='font-size:10px;color:#8b949e;'>" + c.icon + " " + c.label + "</div>" +
        "<div style='font-size:12px;font-weight:bold;color:" + c.color + ";margin-top:2px;'>" + c.val + "</div>" +
      "</div>"
    ).join("");

    const rows = [
      { key: "str", icon: "💪", name: "Сила", desc: "+2 к урону" },
      { key: "vit", icon: "🛡️", name: "Стойкость", desc: "+15 HP и +1 защита" },
      { key: "agi", icon: "⚡", name: "Ловкость", desc: "+2% уклон и +1.5% крит" },
      { key: "blk", icon: "🔰", name: "Мастер щита", desc: "+2% блок и +2 поглощ." }
    ];

    const allocBox = document.getElementById("stats-alloc-list");
    allocBox.innerHTML = "";
    rows.forEach(r => {
      const val = st.alloc[r.key] || 0;
      const row = document.createElement("div");
      row.style.cssText = "display:flex;justify-content:space-between;align-items:center;background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px 8px;";
      row.innerHTML = "<div><b style='color:#f0f6fc;font-size:12px;'>" + r.icon + " " + r.name + ": <span style='color:#ffe58f;'>" + val + "</span></b><div style='font-size:10px;color:#8b949e;'>" + r.desc + "</div></div>";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerText = "+";
      btn.disabled = st.freePoints <= 0;
      btn.style.cssText = "width:28px;height:28px;border-radius:6px;border:none;font-weight:bold;font-size:16px;cursor:pointer;background:" + (st.freePoints > 0 ? "#238636" : "#21262d") + ";color:" + (st.freePoints > 0 ? "#fff" : "#484f58") + ";";
      btn.onclick = function() { window.allocateHeroStat(r.key); };
      row.appendChild(btn);
      allocBox.appendChild(row);
    });
  };

  
  if (!window._combatStatsBridgeBound) {
    window._combatStatsBridgeBound = true;
    const origSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function(raw) {
      if (typeof raw === "string" && typeof window.getFullHeroCombatStats === "function") {
        try {
          if (raw.includes('"hitMob"') || raw.includes('"state"')) {
            const obj = JSON.parse(raw);
            const st = window.getFullHeroCombatStats();
            if (obj.type === "hitMob") {
              obj.dmg = st.totalAtk;
              obj.critChance = st.critChance;
              return origSend.call(this, JSON.stringify(obj));
            } else if (obj.type === "state") {
              obj.combatStats = {
                totalDef: st.totalDef,
                blockChance: st.blockChance,
                blockPower: st.blockPower,
                critChance: st.critChance,
                dodgeChance: st.dodgeChance
              };
              return origSend.call(this, JSON.stringify(obj));
            }
          }
        } catch (e) {}
      }
      return origSend.apply(this, arguments);
    };
  }

  
  window.MAX_HERO_LEVEL = 25;

  if (typeof window.gainXp === "function" && !window.gainXp._capWrapped) {
    const origGainXp = window.gainXp;
    const wrappedGainXp = function(amount) {
      if (typeof hero === "undefined" || !hero) return origGainXp(amount);
      if (hero.level >= window.MAX_HERO_LEVEL) {
        hero.level = window.MAX_HERO_LEVEL;
        hero.xp = hero.maxXp || 100;
        if (typeof updateStatusBar === "function") updateStatusBar();
        return;
      }
      origGainXp(amount);
      if (hero.level >= window.MAX_HERO_LEVEL) {
        hero.level = window.MAX_HERO_LEVEL;
        hero.xp = hero.maxXp || 100;
        if (typeof window.recalcEquipStats === "function") window.recalcEquipStats();
        if (typeof updateStatusBar === "function") updateStatusBar();
      }
    };
    wrappedGainXp._capWrapped = true;
    window.gainXp = wrappedGainXp;
  }

  window.devLevelUp = function() {
    if (typeof hero === "undefined" || !hero) return;
    if (hero.level >= window.MAX_HERO_LEVEL) {
      if (typeof addChatLine === "function") addChatLine("", "⭐ Достигнут максимальный уровень (25 ур.)!", "#ffe58f");
      return;
    }
    const needXp = Math.max(1, (hero.maxXp || 100) - (hero.xp || 0));
    if (typeof window.gainXp === "function") {
      window.gainXp(needXp);
    } else {
      hero.level = Math.min(window.MAX_HERO_LEVEL, (hero.level || 1) + 1);
      hero.xp = 0;
    }
    if (typeof window.recalcEquipStats === "function") window.recalcEquipStats();
    hero.hp = hero.maxHp;
    if (typeof updateStatusBar === "function") updateStatusBar();
    if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
    if (typeof addChatLine === "function") {
      addChatLine("", "⬆️ Уровень повышен до " + hero.level + " ур.! (Доступно очков статов: " + window.getFreeStatPoints() + ")", "#2ecc71");
    }
  };

  window.openHeroStatsModal = function() {
    if (typeof closeAllModals === "function") closeAllModals();
    window.renderHeroStatsModal();
    statsModal.style.display = "flex";
    isUiOpen = true;
  };

  const bBar = document.getElementById("bottom-bar");
  document.getElementById("btn-stats-nav")?.remove();
  if (bBar) {
    const sBtn = document.createElement("button");
    sBtn.id = "btn-stats-nav";
    sBtn.innerHTML = "📊 Статы";
    sBtn.onclick = window.openHeroStatsModal;
    bBar.insertBefore(sBtn, bBar.firstChild);
  }
  const avBox = document.getElementById("avatar-box");
  if (avBox) {
    avBox.style.cursor = "pointer";
    avBox.onclick = window.openHeroStatsModal;
  }

  window.collectPlayerProfile = function() {
    if (typeof hero === "undefined" || !hero) return null;
    return {
      level: hero.level || 1,
      xp: hero.xp || 0,
      maxXp: hero.maxXp || 100,
      hp: hero.hp || 100,
      maxHp: hero.maxHp || 100,
      baseDamage: typeof heroDamage !== "undefined" ? heroDamage : 10,
      gold: typeof window.getHeroGold === "function" ? window.getHeroGold() : 50,
      bag: Array.isArray(hero.bag) ? hero.bag : [],
      equip: hero.equip || {}, statsAlloc: window.getHeroStatsAlloc(),
      quests: window.activeQuests || {}
    };
  };

  window.applyPlayerProfile = function(prof) {
    if (!prof || typeof hero === "undefined" || !hero) return;
    if (typeof prof.level === "number") hero.level = Math.min(window.MAX_HERO_LEVEL || 25, Math.max(1, prof.level));
    if (typeof prof.xp === "number") hero.xp = prof.xp;
    if (typeof prof.maxXp === "number") hero.maxXp = prof.maxXp;
    if (typeof prof.maxHp === "number") hero.maxHp = prof.maxHp;
    if (typeof prof.hp === "number") hero.hp = Math.max(1, Math.min(hero.maxHp, prof.hp));
    if (typeof prof.baseDamage === "number" && typeof heroDamage !== "undefined") heroDamage = prof.baseDamage;
    if (typeof prof.gold === "number" && typeof window.setHeroGold === "function") window.setHeroGold(prof.gold);
    if (Array.isArray(prof.bag)) hero.bag = prof.bag;
    if (prof.equip && typeof prof.equip === "object") hero.equip = prof.equip;
    if (prof.statsAlloc && typeof prof.statsAlloc === "object") { hero.statsAlloc = prof.statsAlloc; try { localStorage.setItem("rpg_hero_stats", JSON.stringify(prof.statsAlloc)); } catch (e) {} }
    if (prof.quests && typeof prof.quests === "object") {
      window.activeQuests = prof.quests;
      saveQuestProgress();
    }
    if (typeof recalcEquipStats === "function") recalcEquipStats();
    if (typeof gainXp === "function") gainXp(0);
    if (typeof updateStatusBar === "function") updateStatusBar();
    if (typeof renderBag === "function") renderBag();
    if (typeof addChatLine === "function") {
      addChatLine("", "💾 Прогресс героя загружен (Ур. " + hero.level + ", 💰 " + window.getHeroGold() + ")", "#2ecc71");
    }
  };

  window._profileLoadedFromServer = false;

  window.syncProfileToServer = function(force) {
    if (!window._profileLoadedFromServer) return;
    if (typeof socket === "undefined" || !socket || socket.readyState !== WebSocket.OPEN) return;
    const data = window.collectPlayerProfile();
    if (!data) return;
    const raw = JSON.stringify(data);
    if (!force && window._lastSavedProfileJson === raw) return;
    window._lastSavedProfileJson = raw;
    socket.send(JSON.stringify({ type: "saveProfile", profile: data }));
  };

  if (!window._profileSyncWatcher) {
    window._profileSyncWatcher = setInterval(function() {
      if (typeof socket !== "undefined" && socket && socket.readyState === WebSocket.OPEN) {
        if (!socket._profileEvtAttached) {
          socket._profileEvtAttached = true;
          socket.addEventListener("message", function(ev) {
            try {
              const msg = JSON.parse(ev.data);
              if (msg.type === "playerProfile") {
                window._profileLoadedFromServer = true;
                if (msg.profile) {
                  window._lastSavedProfileJson = JSON.stringify(msg.profile);
                  window.applyPlayerProfile(msg.profile);
                }
              }
            } catch (e) {}
          });
        }
        if (!window._profileLoadedFromServer && !window._profileRequested) {
          window._profileRequested = true;
          socket.send(JSON.stringify({ type: "loadProfile" }));
        }
      }
      window.syncProfileToServer(false);
    }, 1000);
  }


  if (typeof window.updateStatusBar === "function" && !window.updateStatusBar._nickWrapped) {
    const origStatus = window.updateStatusBar;
    const wrappedStatus = function() {
      origStatus();
      const el = document.getElementById("lvl-text");
      const nick = (typeof myNickName !== "undefined" && myNickName) ? myNickName : localStorage.getItem("rpg_nick");
      if (el && nick && !el.innerText.includes(nick)) {
        el.innerText = nick + " • " + (hero ? hero.level : 1) + " ур.";
      }
    };
    wrappedStatus._nickWrapped = true;
    window.updateStatusBar = wrappedStatus;
    window.updateStatusBar();
  }


  if (!window._lvlTextObserverBound) {
    window._lvlTextObserverBound = true;
    const lvlEl = document.getElementById("lvl-text");
    if (lvlEl) {
      const fixText = () => {
        const nick = (typeof myNickName !== "undefined" && myNickName) ? myNickName : localStorage.getItem("rpg_nick");
        if (nick && !lvlEl.innerText.includes(nick)) {
          lvlEl.innerText = nick + " • " + (typeof hero !== "undefined" && hero ? hero.level : 1) + " ур.";
        }
      };
      fixText();
      new MutationObserver(fixText).observe(lvlEl, { childList: true, characterData: true, subtree: true });
    }
  }


  if (!window._autoRegenInstalled) {
    window._autoRegenInstalled = true;
    window._lastCombatAt = Date.now();
    let _lastTrackedHp = (typeof hero !== "undefined" && hero) ? hero.hp : 100;

    setInterval(function() {
      if (typeof hero === "undefined" || !hero || hero.hp <= 0) return;
      if (hero.hp < _lastTrackedHp || hero.isAttacking || hero.targetEnemy) {
        window._lastCombatAt = Date.now();
      }
      _lastTrackedHp = hero.hp;
    }, 200);

    setInterval(function() {
      if (typeof hero === "undefined" || !hero) return;
      if (hero.hp <= 0 || hero.hp >= hero.maxHp) return;
      if (hero.targetEnemy || hero.isAttacking) return;
      if (Date.now() - (window._lastCombatAt || 0) < 4000) return;

      const healAmt = Math.max(1, Math.ceil(hero.maxHp * 0.04));
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      _lastTrackedHp = hero.hp;
      if (typeof updateStatusBar === "function") updateStatusBar();
      if (typeof spawnFloatingText === "function") {
        spawnFloatingText(hero.gx, hero.gy, "+" + healAmt + " ❤️", "#2ecc71", 0.95);
      }
    }, 4500);
  }

})();