"use strict";
(function() {
  window.marketListings = window.marketListings || [];
  window._marketTab = "buy";
  window._activeTrade = null;
  window._myTradeSelectedIndices = [];
  window._myTradeGold = 0;

  function sendWs(obj) {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify(obj));
    } else {
      alert("Нет подключения к серверу!");
    }
  }

  function itemDescShort(it) {
    if (!it) return "";
    if (it.type === "equip") {
      const parts = [];
      if (it.atk) parts.push("+" + it.atk + " АТК");
      if (it.def) parts.push("+" + it.def + " ЗАЩ");
      if (it.hp) parts.push("+" + it.hp + " HP");
      return parts.join(" ") || "Снаряжение";
    }
    if (it.type === "heal") return "+" + (it.val || 30) + " HP";
    if (it.type === "atk") return "+" + (it.val || 10) + " Урон";
    if (it.type === "lvl") return "+" + (it.val || 1) + " Ур.";
    return "";
  }

  // === ОКНО ИГРОВОГО РЫНКА ===
  document.getElementById("market-modal")?.remove();
  const mModal = document.createElement("div");
  mModal.id = "market-modal";
  mModal.className = "modal-overlay";
  mModal.onclick = function(ev) { if (ev && ev.target === mModal && Date.now() - (window._lastModalOpenedAt || 0) > 350 && typeof closeAllModals === "function") closeAllModals(); };
  mModal.innerHTML = `
    <div class="modal-window" style="max-width:350px;max-height:86vh;overflow-y:auto;" onclick="event.stopPropagation()">
      <div class="modal-header">
        <span>⚖️ Игровой рынок</span>
        <span id="mkt-my-gold" style="font-size:12px;color:#ffd700;background:#0d1117;padding:2px 8px;border-radius:6px;border:1px solid #d4af37;">0 💰</span>
        <button class="close-btn" onclick="closeAllModals()">✕</button>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" id="mkt-tab-buy" onclick="window.switchMarketTab('buy')" style="flex:1;padding:7px;border-radius:7px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:12px;">🛒 Витрина</button>
        <button type="button" id="mkt-tab-sell" onclick="window.switchMarketTab('sell')" style="flex:1;padding:7px;border-radius:7px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:12px;">💰 Продать вещь</button>
      </div>
      <div id="mkt-body" style="display:flex;flex-direction:column;gap:6px;max-height:54vh;overflow-y:auto;"></div>
    </div>`;
  document.body.appendChild(mModal);

  window.switchMarketTab = function(tab) {
    window._marketTab = tab;
    const bBuy = document.getElementById("mkt-tab-buy");
    const bSell = document.getElementById("mkt-tab-sell");
    if (bBuy) { bBuy.style.background = tab === "buy" ? "#d4af37" : "#1c222b"; bBuy.style.color = tab === "buy" ? "#111" : "#fff"; }
    if (bSell) { bSell.style.background = tab === "sell" ? "#d4af37" : "#1c222b"; bSell.style.color = tab === "sell" ? "#111" : "#fff"; }
    window.renderMarketBody();
  };

  window.renderMarketBody = function() {
    const gLbl = document.getElementById("mkt-my-gold");
    if (gLbl && typeof window.getHeroGold === "function") gLbl.innerText = window.getHeroGold() + " 💰";
    const body = document.getElementById("mkt-body");
    if (!body) return;

    if (window._marketTab === "buy") {
      const list = window.marketListings || [];
      if (list.length === 0) {
        body.innerHTML = "<div style='text-align:center;color:#8b949e;padding:18px 0;font-size:12px;'>На рынке пока нет выставленных товаров.<br>Перейдите во вкладку «Продать вещь», чтобы создать первый лот!</div>";
        return;
      }
      const myKey = (typeof myNickName === "string" ? myNickName : "").trim().toLowerCase();
      body.innerHTML = "";
      list.forEach(lot => {
        const isMine = lot.sellerKey === myKey;
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:#0d1117;border:1px solid " + (isMine ? "#38bdf8" : "#30363d") + ";border-radius:8px;padding:6px 8px;gap:6px;";
        const vis = window.renderItemVisualHtml ? window.renderItemVisualHtml(lot.item, 26) : (lot.item.icon || "📦");
        row.innerHTML =
          "<div style='display:flex;align-items:center;gap:7px;min-width:0;'>" +
            vis +
            "<div style='min-width:0;'>" +
              "<div style='font-size:12px;font-weight:bold;color:#ffe58f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'>" + lot.item.name + "</div>" +
              "<div style='font-size:10px;color:#7ee787;'>" + itemDescShort(lot.item) + "</div>" +
              "<div style='font-size:9px;color:#8b949e;'>Продавец: " + lot.sellerName + "</div>" +
            "</div>" +
          "</div>";

        const btn = document.createElement("button");
        btn.type = "button";
        if (isMine) {
          btn.innerText = "Снять";
          btn.style.cssText = "padding:6px 10px;background:#7f1d1d;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;flex-shrink:0;";
          btn.onclick = function() {
            if (!Array.isArray(hero.bag) || hero.bag.length >= 12) { alert("Освободите место в рюкзаке!"); return; }
            sendWs({ type: "marketCancel", lotId: lot.id });
          };
        } else {
          btn.innerText = lot.price + " 💰";
          btn.style.cssText = "padding:6px 10px;background:#238636;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;flex-shrink:0;";
          btn.onclick = function() {
            const curGold = typeof window.getHeroGold === "function" ? window.getHeroGold() : 0;
            if (curGold < lot.price) { alert("Недостаточно золота!"); return; }
            if (!Array.isArray(hero.bag) || hero.bag.length >= 12) { alert("Рюкзак переполнен (макс. 12 вещей)!"); return; }
            sendWs({ type: "marketBuy", lotId: lot.id, buyerGold: curGold });
          };
        }
        row.appendChild(btn);
        body.appendChild(row);
      });
    } else {
      body.innerHTML = "";
      if (typeof hero === "undefined" || !Array.isArray(hero.bag) || hero.bag.length === 0) {
        body.innerHTML = "<div style='text-align:center;color:#8b949e;padding:18px 0;font-size:12px;'>Ваш рюкзак пуст — нечего выставить на продажу.</div>";
        return;
      }
      hero.bag.forEach((it, idx) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px 8px;gap:6px;";
        const vis = window.renderItemVisualHtml ? window.renderItemVisualHtml(it, 24) : (it.icon || "📦");
        row.innerHTML =
          "<div style='display:flex;align-items:center;gap:6px;min-width:0;'>" +
            vis +
            "<div style='min-width:0;'><div style='font-size:11px;font-weight:bold;color:#f0f6fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'>" + it.name + "</div>" +
            "<div style='font-size:9px;color:#7ee787;'>" + itemDescShort(it) + "</div></div>" +
          "</div>";

        const right = document.createElement("div");
        right.style.cssText = "display:flex;align-items:center;gap:4px;flex-shrink:0;";
        const inp = document.createElement("input");
        inp.type = "number";
        inp.min = "1";
        inp.value = String(it.price || 50);
        inp.style.cssText = "width:54px;padding:5px;background:#161b22;border:1px solid #d4af37;border-radius:6px;color:#ffd700;font-size:11px;font-weight:bold;text-align:center;";

        const sellBtn = document.createElement("button");
        sellBtn.type = "button";
        sellBtn.innerText = "Выставить";
        sellBtn.style.cssText = "padding:5px 8px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;";
        sellBtn.disabled = true;
        sellBtn.title = "Рынок временно отключён до завершения серверной защиты экономики";
        sellBtn.style.opacity = "0.55";
        sellBtn.style.cursor = "not-allowed";
        sellBtn.innerText = "Временно недоступно";
        sellBtn.onclick = function() {
          alert("Рынок временно отключён. Предметы и золото будут защищены сервером в следующем этапе.");
        };

        right.appendChild(inp);
        right.appendChild(sellBtn);
        row.appendChild(right);
        body.appendChild(row);
      });
    }
  };

  window.openMarketModal = function() {
    window._lastModalOpenedAt = Date.now();
    if (typeof closeAllModals === "function") closeAllModals();
    sendWs({ type: "marketGet" });
    window.switchMarketTab("buy");
    const el = document.getElementById("market-modal");
    if (el) { el.style.zIndex = "72"; el.style.display = "flex"; }
    isUiOpen = true;
  };

  // === ОКНО P2P-ОБМЕНА МЕЖДУ ИГРОКАМИ ===
  document.getElementById("p2p-trade-modal")?.remove();
  const trModal = document.createElement("div");
  trModal.id = "p2p-trade-modal";
  trModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:75;align-items:center;justify-content:center;";
  trModal.innerHTML = `
    <div style="background:linear-gradient(180deg,#232933 0%,#14181f 100%);border:2px solid #d4af37;border-radius:14px;padding:12px;width:92%;max-width:360px;max-height:88vh;overflow-y:auto;color:#f0e6d2;box-shadow:0 8px 28px rgba(0,0,0,0.9);font-size:11px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:6px;margin-bottom:8px;">
        <span style="font-size:14px;font-weight:bold;color:#ffe58f;">🤝 Обмен между игроками</span>
        <button type="button" onclick="window.cancelActiveTrade()" style="padding:3px 8px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">Отмена</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
        <div id="tr-col-me" style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px;"></div>
        <div id="tr-col-them" style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px;"></div>
      </div>
      <div style="font-size:10px;color:#8b949e;margin-bottom:4px;">🎒 Нажмите на предмет в рюкзаке, чтобы добавить в обмен:</div>
      <div id="tr-my-bag" style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-bottom:8px;"></div>
      <div style="display:flex;gap:6px;">
        <button type="button" id="tr-ready-btn" onclick="window.toggleTradeReady()" style="flex:2;padding:9px;background:#238636;border:none;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;">✅ Подтвердить обмен</button>
      </div>
    </div>`;
  document.body.appendChild(trModal);

  window.cancelActiveTrade = function() {
    sendWs({ type: "tradeCancel" });
    trModal.style.display = "none";
    window._activeTrade = null;
    isUiOpen = false;
  };

  window.toggleTradeReady = function() {
    if (!window._activeTrade) return;
    const isP1 = window._activeTrade.p1.id === myPlayerId;
    const me = isP1 ? window._activeTrade.p1 : window._activeTrade.p2;
    sendWs({ type: "tradeUpdate", ready: !me.ready });
  };

  window.renderTradeModal = function() {
    const tr = window._activeTrade;
    if (!tr) return;
    const isP1 = tr.p1.id === myPlayerId;
    const me = isP1 ? tr.p1 : tr.p2;
    const them = isP1 ? tr.p2 : tr.p1;

    const colMe = document.getElementById("tr-col-me");
    const colThem = document.getElementById("tr-col-them");
    if (colMe) {
      colMe.style.borderColor = me.ready ? "#2ecc71" : "#30363d";
      colMe.innerHTML =
        "<div style='font-weight:bold;color:#ffe58f;margin-bottom:4px;'>Вы " + (me.ready ? "✅" : "⏳") + "</div>" +
        "<div style='display:grid;grid-template-columns:repeat(3,1fr);gap:3px;min-height:46px;margin-bottom:5px;'>" +
          (me.items || new Array()).map((it, i) => "<div onclick='window.removeTradeItem(" + i + ")' style='background:#161b22;border:1px solid #d4af37;border-radius:5px;padding:3px;text-align:center;cursor:pointer;' title='Убрать'>" + (window.renderItemVisualHtml ? window.renderItemVisualHtml(it, 20) : (it.icon || "📦")) + "</div>").join("") +
        "</div>" +
        "<div style='display:flex;align-items:center;gap:3px;'><span>💰:</span><input id='tr-gold-inp' type='number' min='0' value='" + (me.gold || 0) + "' onchange='window.updateTradeGold(this.value)' style='width:100%;padding:3px;background:#161b22;border:1px solid #d4af37;border-radius:4px;color:#ffd700;font-weight:bold;'></div>";
    }
    if (colThem) {
      colThem.style.borderColor = them.ready ? "#2ecc71" : "#30363d";
      colThem.innerHTML =
        "<div style='font-weight:bold;color:#54a0ff;margin-bottom:4px;'>" + (them.name || "Игрок") + " " + (them.ready ? "✅" : "⏳") + "</div>" +
        "<div style='display:grid;grid-template-columns:repeat(3,1fr);gap:3px;min-height:46px;margin-bottom:5px;'>" +
          (them.items || new Array()).map(it => "<div style='background:#161b22;border:1px solid #484f58;border-radius:5px;padding:3px;text-align:center;'>" + (window.renderItemVisualHtml ? window.renderItemVisualHtml(it, 20) : (it.icon || "📦")) + "</div>").join("") +
        "</div>" +
        "<div style='padding:4px;background:#161b22;border-radius:4px;color:#ffd700;font-weight:bold;'>💰 " + (them.gold || 0) + "</div>";
    }

    const rBtn = document.getElementById("tr-ready-btn");
    if (rBtn) {
      rBtn.innerText = me.ready ? "⏳ Ожидание партнёра (Отменить)" : "✅ Подтвердить обмен";
      rBtn.style.background = me.ready ? "#9e6a03" : "#238636";
    }

    const bagBox = document.getElementById("tr-my-bag");
    if (bagBox && typeof hero !== "undefined" && Array.isArray(hero.bag)) {
      bagBox.innerHTML = "";
      hero.bag.forEach((it, bIdx) => {
        const used = window._myTradeSelectedIndices.includes(bIdx);
        const slot = document.createElement("div");
        slot.style.cssText = "background:#0d1117;border:1px solid " + (used ? "#2ecc71" : "#30363d") + ";border-radius:6px;padding:4px;text-align:center;opacity:" + (used ? "0.45" : "1") + ";cursor:pointer;";
        slot.innerHTML = window.renderItemVisualHtml ? window.renderItemVisualHtml(it, 20) : (it.icon || "📦");
        slot.onclick = function() {
          if (used || window._myTradeSelectedIndices.length >= 6) return;
          window._myTradeSelectedIndices.push(bIdx);
          const offered = window._myTradeSelectedIndices.map(i => hero.bag[i]).filter(Boolean);
          sendWs({ type: "tradeUpdate", items: offered });
        };
        bagBox.appendChild(slot);
      });
    }
  };

  window.removeTradeItem = function(offerIdx) {
    window._myTradeSelectedIndices.splice(offerIdx, 1);
    const offered = window._myTradeSelectedIndices.map(i => hero.bag[i]).filter(Boolean);
    sendWs({ type: "tradeUpdate", items: offered });
  };

  window.updateTradeGold = function(val) {
    const maxG = typeof window.getHeroGold === "function" ? window.getHeroGold() : 0;
    const g = Math.max(0, Math.min(maxG, Math.floor(Number(val) || 0)));
    window._myTradeGold = g;
    sendWs({ type: "tradeUpdate", gold: g });
  };

  // Плавающая кнопка "🤝 Обмен" при выделении другого игрока
  document.getElementById("p2p-trade-invite-btn")?.remove();
  const invBtn = document.createElement("button");
  invBtn.id = "p2p-trade-invite-btn";
  invBtn.type = "button";
  invBtn.style.cssText = "display:none;position:fixed;bottom:74px;right:12px;padding:8px 12px;background:linear-gradient(180deg,#f39c12,#d35400);border:1.5px solid #ffe58f;border-radius:10px;color:#fff;font-size:12px;font-weight:bold;z-index:46;box-shadow:0 4px 12px rgba(0,0,0,0.8);";
  invBtn.innerText = "🤝 Обмен";
  invBtn.onclick = function() {
    if (typeof pvpTargetPlayerId !== "undefined" && pvpTargetPlayerId) {
      sendWs({ type: "tradeRequest", targetId: pvpTargetPlayerId });
      if (typeof addChatLine === "function") addChatLine("", "🤝 Предложение обмена отправлено!", "#ffe58f");
    }
  };
  document.body.appendChild(invBtn);

  setInterval(function() {
    if (typeof pvpTargetPlayerId !== "undefined" && pvpTargetPlayerId && !isUiOpen) {
      const rp = typeof remotePlayers !== "undefined" ? remotePlayers.get(pvpTargetPlayerId) : null;
      invBtn.style.display = (rp && rp.hp > 0) ? "block" : "none";
    } else {
      invBtn.style.display = "none";
    }

    const win = document.querySelector("#main-menu-modal .modal-window");
    if (win && !document.getElementById("menu-market-btn")) {
      const grid = win.querySelector("div[style*='grid-template-columns']");
      if (grid) {
        const mb = document.createElement("button");
        mb.id = "menu-market-btn";
        mb.type = "button";
        mb.style.cssText = "grid-column:1/-1;padding:10px;background:linear-gradient(180deg,#2c3440 0%,#181d24 100%);border:1.5px solid #d4af37;border-radius:10px;color:#ffe58f;font-weight:bold;display:flex;align-items:center;justify-content:center;gap:8px;font-size:13px;";
        mb.innerHTML = "<span>⚖️</span><span>Игровой рынок</span>";
        mb.onclick = window.openMarketModal;
        grid.appendChild(mb);
      }
    }

    if (typeof socket !== "undefined" && socket && !socket._marketTradeHooked) {
      socket._marketTradeHooked = true;
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "marketSync") {
            window.marketListings = msg.listings || [];
            if (mModal.style.display === "flex") window.renderMarketBody();
          } else if (msg.type === "marketError") {
            alert(msg.text || "Ошибка операции");
          } else if (msg.type === "marketListedOk") {
            if (typeof addChatLine === "function") addChatLine("", "⚖️ Лот «" + msg.itemName + "» выставлен за " + msg.price + " 💰", "#ffe58f");
          } else if (msg.type === "marketBoughtOk" && msg.item) {
            if (typeof window.setHeroGold === "function") window.setHeroGold(window.getHeroGold() - msg.price);
            if (Array.isArray(hero.bag)) hero.bag.push(Object.assign({}, msg.item, { collected: false }));
            if (typeof renderBag === "function") renderBag();
            if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
            if (typeof addChatLine === "function") addChatLine("", "🛒 Куплено на рынке: " + msg.item.name + " за " + msg.price + " 💰", "#2ecc71");
          } else if (msg.type === "marketCancelledOk" && msg.item) {
            if (Array.isArray(hero.bag)) hero.bag.push(Object.assign({}, msg.item, { collected: false }));
            if (typeof renderBag === "function") renderBag();
            if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
            if (typeof addChatLine === "function") addChatLine("", "↩️ Лот «" + msg.item.name + "» снят с рынка и возвращён в рюкзак.", "#7dd3fc");
          } else if (msg.type === "marketSoldNotice") {
            if (typeof window.setHeroGold === "function") window.setHeroGold(window.getHeroGold() + (Number(msg.gold) || 0));
            if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
            if (typeof addChatLine === "function") addChatLine("", "💰 Игрок " + msg.buyerName + " купил ваш лот «" + msg.itemName + "» (+" + msg.gold + " 💰)!", "#ffd700");
          } else if (msg.type === "marketPayout") {
            if (typeof window.setHeroGold === "function") window.setHeroGold(window.getHeroGold() + (Number(msg.gold) || 0));
            if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
            if (typeof addChatLine === "function") addChatLine("", "💰 Выручка за проданные на рынке вещи: +" + msg.gold + " 💰!", "#ffd700");
          } else if (msg.type === "tradeIncoming") {
            const ok = confirm("🤝 Игрок " + msg.fromName + " предлагает обменяться вещами. Принять?");
            sendWs({ type: "tradeRespond", fromId: msg.fromId, accept: ok });
          } else if (msg.type === "tradeState") {
            if (!window._activeTrade) {
              window._myTradeSelectedIndices = [];
              window._myTradeGold = 0;
            }
            window._activeTrade = msg;
            if (typeof closeAllModals === "function") closeAllModals();
            trModal.style.display = "flex";
            isUiOpen = true;
            window.renderTradeModal();
          } else if (msg.type === "tradeCompleted") {
            const sortedIdx = [...window._myTradeSelectedIndices].sort((a, b) => b - a);
            sortedIdx.forEach(i => { if (Array.isArray(hero.bag)) hero.bag.splice(i, 1); });
            if (Array.isArray(msg.receiveItems) && Array.isArray(hero.bag)) {
              msg.receiveItems.forEach(it => { if (hero.bag.length < 12) hero.bag.push(Object.assign({}, it, { collected: false })); });
            }
            if (typeof window.setHeroGold === "function") {
              const delta = (Number(msg.receiveGold) || 0) - (Number(msg.giveGold) || 0);
              window.setHeroGold(window.getHeroGold() + delta);
            }
            if (typeof renderBag === "function") renderBag();
            if (typeof window.syncProfileToServer === "function") window.syncProfileToServer(true);
            trModal.style.display = "none";
            window._activeTrade = null;
            window._myTradeSelectedIndices = [];
            isUiOpen = false;
            if (typeof addChatLine === "function") addChatLine("", "✅ Обмен с игроком " + msg.partnerName + " успешно завершён!", "#2ecc71");
          } else if (msg.type === "tradeClosed") {
            trModal.style.display = "none";
            window._activeTrade = null;
            window._myTradeSelectedIndices = [];
            isUiOpen = false;
            if (typeof addChatLine === "function") addChatLine("", "⚠️ " + (msg.reason || "Обмен закрыт"), "#ff7b72");
          }
        } catch (e) {}
      });
    }
  }, 300);
})();
