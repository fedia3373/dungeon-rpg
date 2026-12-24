"use strict";
(function() {
  if (window.__ECONOMY_SYNC_BRIDGE_V1__) return;
  window.__ECONOMY_SYNC_BRIDGE_V1__ = true;

  // 1. Синхронизация подбора предметов с земли с сервером (serverPickupItem)
  setInterval(function() {
    if (typeof hero === "undefined" || !hero || !Array.isArray(worldItems)) return;
    if (typeof socket === "undefined" || !socket || socket.readyState !== 1) return;
    for (let i = 0; i < worldItems.length; i++) {
      const it = worldItems[i];
      if (it && it.collected && !it._srvPickupSent) {
        it._srvPickupSent = true;
        socket.send(JSON.stringify({ type: "serverPickupItem", gx: it.gx, gy: it.gy }));
      }
    }
  }, 150);

  // 2. Перехват сдачи квеста: отправляем serverQuestComplete вместо локальной выдачи наград
  const origOpenNpcDlg = window.openNpcDialog;
  window.openNpcDialog = function(en) {
    if (typeof origOpenNpcDlg === "function") origOpenNpcDlg(en);
    if (!en || !en.npcData || en.npcData.isMerchant) return;
    const npc = en.npcData;
    const qid = npc.questId || ("q_" + en.id);
    const st = window.activeQuests && window.activeQuests[qid];
    const goal = Math.max(1, Number(npc.goalCount) || 1);
    const actBtn = document.getElementById("dlg-action-btn");
    if (actBtn && st && st.status === "active" && (st.progress || 0) >= goal) {
      actBtn.onclick = function() {
        if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
          socket.send(JSON.stringify({ type: "serverQuestComplete", questId: qid }));
        }
        const dlg = document.getElementById("npc-dialog-modal");
        if (dlg) dlg.style.display = "none";
        isUiOpen = false;
      };
    }
  };

  // 3. Разблокируем кнопку выставления лотов на рынке и привязываем к server bagIndex
  if (typeof window.renderMarketBody === "function") {
    const origRenderMkt = window.renderMarketBody;
    window.renderMarketBody = function() {
      origRenderMkt();
      if (window._marketTab !== "sell") return;
      const body = document.getElementById("mkt-body");
      if (!body) return;
      Array.from(body.children).forEach((row, idx) => {
        const inp = row.querySelector("input[type='number']");
        const btn = row.querySelector("button");
        if (btn && inp) {
          btn.disabled = false;
          btn.style.opacity = "1";
          btn.style.cursor = "pointer";
          btn.innerText = "Выставить";
          btn.onclick = function() {
            const price = Math.max(1, Math.floor(Number(inp.value) || 50));
            if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
              socket.send(JSON.stringify({ type: "marketList", bagIndex: idx, price }));
            }
          };
        }
      });
    };
  }

  // 4. Реакция на удаление подобранного предмета другим игроком и уведомления сервера
  setInterval(function() {
    if (typeof socket === "undefined" || !socket || socket._ecoBridgeHooked) return;
    socket._ecoBridgeHooked = true;
    socket.addEventListener("message", function(ev) {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "groundItemRemoved" && Array.isArray(worldItems)) {
          const it = worldItems.find(x => x && x.gx === msg.gx && x.gy === msg.gy);
          if (it) it.collected = true;
        } else if (msg.type === "questCompletedOk" && typeof addChatLine === "function") {
          addChatLine("", "🎁 Сервер подтвердил награду за квест «" + msg.title + "»!", "#2ecc71");
        } else if (msg.type === "questServerError") {
          alert(msg.message || "Ошибка завершения квеста");
        }
      } catch (e) {}
    });
  }, 250);
})();

// === ХОТФИКС 4 БАГОВ: ЗЕЛЬЯ, ЭКИПИРОВКА, P2P-ОБМЕН, СЛОИ КАРТ И ИКОНКИ МАГА ===
(function() {
  if (window.__ELVERIA_BUGFIX_V2__) return;
  window.__ELVERIA_BUGFIX_V2__ = true;

  // 1. Отправка на сервер использования зелий/свитков и надевания/снятия вещей
  const origUseBag = window.useBagItem;
  if (typeof origUseBag === "function") {
    window.useBagItem = function(index) {
      const it = (typeof hero !== "undefined" && hero && Array.isArray(hero.bag)) ? hero.bag[index] : null;
      if (it && typeof socket !== "undefined" && socket && socket.readyState === 1) {
        if (it.type === "equip") {
          socket.send(JSON.stringify({ type: "serverEquipToggle", action: "equip", bagIndex: index }));
        } else {
          socket.send(JSON.stringify({ type: "serverUseItem", bagIndex: index }));
        }
      }
      return origUseBag.apply(this, arguments);
    };
  }

  const origUnequip = window.unequipItem;
  if (typeof origUnequip === "function") {
    window.unequipItem = function(slotKey) {
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "serverEquipToggle", action: "unequip", slot: slotKey }));
      }
      return origUnequip.apply(this, arguments);
    };
  }

  // 2. Исправляем отправку bagIndices в P2P-обмене (вместо старого items)
  const origWsSend = WebSocket.prototype.send;
  WebSocket.prototype.send = function(raw) {
    if (typeof raw === "string" && raw.includes('"type":"tradeUpdate"')) {
      try {
        const obj = JSON.parse(raw);
        if (obj && obj.type === "tradeUpdate" && Array.isArray(obj.items)) {
          delete obj.items;
          obj.bagIndices = Array.isArray(window._myTradeSelectedIndices) ? window._myTradeSelectedIndices : [];
          return origWsSend.call(this, JSON.stringify(obj));
        }
      } catch (e) {}
    }
    return origWsSend.apply(this, arguments);
  };

  // 3. Гарантированная очистка слоёв карты перед загрузкой новой локации
  const origApplyMap = window.applyMapData;
  if (typeof origApplyMap === "function") {
    window.applyMapData = function(md) {
      if (md) {
        window.customTilesMap = (md.tiles && typeof md.tiles === "object") ? md.tiles : {};
        window.customDecorMap = (md.decor && typeof md.decor === "object") ? md.decor : {};
        window.customOverMap = (md.over && typeof md.over === "object") ? md.over : {};
        window._mapCacheDirty = true;
      }
      return origApplyMap.apply(this, arguments);
    };
  }

  // 4. Динамические иконки заклинаний Мага (🔥 Огонь, ⛓️ Оковы, 💚 Лечение) в новом HUD
  const MAGE_SVGS = {
    s1: '<svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="4" fill="#7c2d12"/><circle cx="16" cy="17" r="9" fill="#f97316"/><circle cx="16" cy="18" r="5" fill="#fde047"/></svg>',
    s2: '<svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="4" fill="#3b0764"/><circle cx="16" cy="16" r="9" fill="none" stroke="#c084fc" stroke-width="3" stroke-dasharray="5 3"/></svg>',
    s3: '<svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="4" fill="#064e3b"/><path d="M14 7 H18 V14 H25 V18 H18 V25 H14 V18 H7 V14 H14 Z" fill="#34d399"/></svg>'
  };

  const origHotbar = window.renderElveriaHotbar;
  if (typeof origHotbar === "function") {
    window.renderElveriaHotbar = function() {
      origHotbar();
      if (typeof window.getHeroClassId === "function" && window.getHeroClassId() === "mage") {
        const rack = document.getElementById("proto-hotbar-rack");
        const now = Date.now();
        const cds = window._skillCooldowns || {};
        if (rack && rack.children.length >= 4) {
          ["s1", "s2", "s3"].forEach((k, idx) => {
            const btn = rack.children[idx + 1];
            const cdLeft = cds[k] ? Math.max(0, (cds[k] - now) / 1000) : 0;
            if (!window.skillTile && btn && cdLeft <= 0) btn.innerHTML = MAGE_SVGS[k];
          });
        }
      }
    };
  }
})();

// === ФИКС ОТБРАСЫВАНИЯ НА 1 КЛЕТКУ ПРИ ПОЛУЧЕНИИ playerProfile (ЛУТ / КИЛЛ / ЗЕЛЬЕ) ===
(function() {
  if (window.__NO_SNAPBACK_ON_PROFILE_V1__) return;
  window.__NO_SNAPBACK_ON_PROFILE_V1__ = true;

  const origApplyProf = window.applyPlayerProfile;
  if (typeof origApplyProf === "function") {
    window.applyPlayerProfile = function(prof) {
      const hasHero = (typeof hero !== "undefined" && hero && typeof hero.x === "number" && window._initialProfileApplied);
      const keepGx = hasHero ? hero.gx : null;
      const keepGy = hasHero ? hero.gy : null;
      const keepX = hasHero ? hero.x : null;
      const keepY = hasHero ? hero.y : null;
      const keepPath = hasHero && Array.isArray(hero.path) ? hero.path.slice() : null;

      const res = origApplyProf.apply(this, arguments);
      window._initialProfileApplied = true;

      if (hasHero && keepGx !== null) {
        hero.gx = keepGx;
        hero.gy = keepGy;
        hero.x = keepX;
        hero.y = keepY;
        if (keepPath) hero.path = keepPath;
      }
      return res;
    };
  }
})();

// === СИНХРО-ПАТЧ V3: СТАТЫ, РЕСПАВН, SOLID-ТАЙЛЫ И СОГЛАСОВАНИЕ MAX_HP ===
(function() {
  if (window.__ELVERIA_FULL_SYNC_V3__) return;
  window.__ELVERIA_FULL_SYNC_V3__ = true;

  // 1. Отправка распределения очков характеристик на сервер
  const origAlloc = window.allocateHeroStat;
  if (typeof origAlloc === "function") {
    window.allocateHeroStat = function(key) {
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "serverAllocateStat", statKey: key }));
      }
      return origAlloc.apply(this, arguments);
    };
  }

  // 2. Синхронизация возрождения (кнопка "Возродиться") с сервером
  setInterval(function() {
    const rBtn = document.getElementById("respawn-btn");
    if (rBtn && !rBtn._srvRespawnBound) {
      rBtn._srvRespawnBound = true;
      const origClick = rBtn.onclick;
      rBtn.onclick = function() {
        if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
          socket.send(JSON.stringify({ type: "serverRespawn" }));
        }
        if (typeof origClick === "function") origClick.apply(this, arguments);
      };
    }
  }, 400);

  // 3. Добавляем все solid:true тайлы из слоёв (tiles/decor/over) в customWalls для A*
  const prevApplyMapSync = window.applyMapData;
  if (typeof prevApplyMapSync === "function") {
    window.applyMapData = function(md) {
      const res = prevApplyMapSync.apply(this, arguments);
      if (md && window.customWalls) {
        [md.tiles, md.decor, md.over].forEach(layer => {
          if (!layer || typeof layer !== "object") return;
          Object.entries(layer).forEach(([k, cell]) => {
            if (cell && cell.solid === true) window.customWalls.add(k);
          });
        });
      }
      return res;
    };
  }

  // 4. Синхронизируем maxHp при приёме профиля, чтобы не было скачков 1020 <-> 1000
  const prevApplyProfSync = window.applyPlayerProfile;
  if (typeof prevApplyProfSync === "function") {
    window.applyPlayerProfile = function(prof) {
      const res = prevApplyProfSync.apply(this, arguments);
      if (prof && typeof prof.maxHp === "number" && typeof hero !== "undefined" && hero) {
        hero.maxHp = prof.maxHp;
        if (typeof prof.hp === "number") hero.hp = Math.min(hero.maxHp, prof.hp);
        if (typeof updateStatusBar === "function") updateStatusBar();
      }
      return res;
    };
  }
})();
