"use strict";
(function() {
  if (window.__CRYSTAL_MARKET_UI_V1__) return;
  window.__CRYSTAL_MARKET_UI_V1__ = true;

  window.crystalMarketListings = window.crystalMarketListings || [];
  window.crystalOfficialShop = window.crystalOfficialShop || [];
  window._cmActiveTab = "shop";

  window.getHeroCrystals = function() {
    if (typeof hero !== "undefined" && hero && typeof hero.crystals === "number") return hero.crystals;
    return Number(localStorage.getItem("rpg_hero_crystals") || 0);
  };

  window.setHeroCrystals = function(val) {
    const clean = Math.max(0, Math.floor(Number(val) || 0));
    if (typeof hero !== "undefined" && hero) hero.crystals = clean;
    try { localStorage.setItem("rpg_hero_crystals", String(clean)); } catch (e) {}
    const lbl = document.getElementById("cm-my-crystals");
    if (lbl) lbl.innerText = clean + " 💎";
    const bagLbl = document.getElementById("bag-gold-label");
    if (bagLbl && typeof window.getHeroGold === "function") {
      bagLbl.innerText = "💰 Золото: " + window.getHeroGold() + "  |  💎 Кристаллы: " + clean;
    }
  };

  const prevApplyProfCm = window.applyPlayerProfile;
  if (typeof prevApplyProfCm === "function") {
    window.applyPlayerProfile = function(prof) {
      const res = prevApplyProfCm.apply(this, arguments);
      if (prof && typeof prof.crystals === "number") {
        window.setHeroCrystals(prof.crystals);
      }
      return res;
    };
  }

  function sendCmWs(obj) {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify(obj));
    } else {
      alert("Нет подключения к серверу!");
    }
  }

  function itemStatsHint(it) {
    if (!it) return "";
    if (it.type === "equip") {
      const p = [];
      if (it.atk) p.push("+" + it.atk + " АТК");
      if (it.def) p.push("+" + it.def + " ЗАЩ");
      if (it.hp) p.push("+" + it.hp + " HP");
      return p.join(" ") || "Снаряжение";
    }
    if (it.type === "heal") return (it.val >= 9000 ? "100% HP" : ("+" + it.val + " HP"));
    if (it.type === "lvl") return "+" + (it.val || 1) + " Ур.";
    return "";
  }

  document.getElementById("crystal-market-modal")?.remove();
  const cmModal = document.createElement("div");
  cmModal.id = "crystal-market-modal";
  cmModal.className = "modal-overlay";
  cmModal.onclick = function(ev) {
    if (ev && ev.target === cmModal && Date.now() - (window._lastModalOpenedAt || 0) > 350 && typeof closeAllModals === "function") closeAllModals();
  };
  cmModal.innerHTML =
    '<div class="modal-window" style="max-width:355px;max-height:87vh;overflow-y:auto;" onclick="event.stopPropagation()">' +
      '<div class="modal-header">' +
        '<span style="color:#7dd3fc;">💎 Рынок кристаллов</span>' +
        '<span id="cm-my-crystals" style="font-size:12px;color:#38bdf8;background:#0d1117;padding:2px 8px;border-radius:6px;border:1px solid #38bdf8;">0 💎</span>' +
        '<button class="close-btn" onclick="closeAllModals()">✕</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">' +
        '<button type="button" id="cm-tab-shop" onclick="window.switchCrystalTab(\'shop\')" style="padding:6px 2px;border-radius:6px;border:1px solid #38bdf8;background:#38bdf8;color:#111;font-weight:bold;font-size:10px;">🏛️ Лавка</button>' +
        '<button type="button" id="cm-tab-players" onclick="window.switchCrystalTab(\'players\')" style="padding:6px 2px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">🛒 Игроки</button>' +
        '<button type="button" id="cm-tab-sell" onclick="window.switchCrystalTab(\'sell\')" style="padding:6px 2px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">💎 Продать</button>' +
        '<button type="button" id="cm-tab-topup" onclick="window.switchCrystalTab(\'topup\')" style="padding:6px 2px;border-radius:6px;border:1px solid #2ecc71;background:#143321;color:#7ee787;font-weight:bold;font-size:10px;">💳 Купить 💎</button>' +
      '</div>' +
      '<div id="cm-body" style="display:flex;flex-direction:column;gap:6px;max-height:56vh;overflow-y:auto;"></div>' +
    '</div>';
  document.body.appendChild(cmModal);

  window.switchCrystalTab = function(tab) {
    window._cmActiveTab = tab;
    ["shop", "players", "sell", "topup"].forEach(k => {
      const b = document.getElementById("cm-tab-" + k);
      if (b) {
        const active = (k === tab);
        b.style.background = active ? (k === "topup" ? "#2ecc71" : "#38bdf8") : (k === "topup" ? "#143321" : "#1c222b");
        b.style.color = active ? "#111" : (k === "topup" ? "#7ee787" : "#fff");
      }
    });
    window.renderCrystalMarketBody();
  };

  window.renderCrystalMarketBody = function() {
    const lbl = document.getElementById("cm-my-crystals");
    if (lbl) lbl.innerText = window.getHeroCrystals() + " 💎";
    const body = document.getElementById("cm-body");
    if (!body) return;
    body.innerHTML = "";

    if (window._cmActiveTab === "shop") {
      const offers = window.crystalOfficialShop || [];
      if (!offers.length) {
        body.innerHTML = "<div style='text-align:center;color:#8b949e;padding:14px;'>Загрузка ассортимента лавки...</div>";
        return;
      }
      offers.forEach(off => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:#0d1117;border:1px solid #1e3a5f;border-radius:8px;padding:7px 8px;gap:6px;";
        const vis = window.renderItemVisualHtml ? window.renderItemVisualHtml(off, 26) : (off.icon || "💎");
        row.innerHTML =
          "<div style='display:flex;align-items:center;gap:7px;min-width:0;'>" + vis +
            "<div style='min-width:0;'><div style='font-size:12px;font-weight:bold;color:#7dd3fc;'>" + off.name + "</div>" +
            "<div style='font-size:10px;color:#7ee787;'>" + itemStatsHint(off) + "</div></div>" +
          "</div>";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.innerText = off.price + " 💎";
        btn.style.cssText = "padding:6px 10px;background:#0284c7;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;flex-shrink:0;";
        btn.onclick = function() {
          if (window.getHeroCrystals() < off.price) { alert("Недостаточно 💎 Кристаллов! Пополните баланс во вкладке «💳 Купить 💎»."); return; }
          sendCmWs({ type: "crystalShopBuy", shopId: off.id });
        };
        row.appendChild(btn);
        body.appendChild(row);
      });
      return;
    }

    if (window._cmActiveTab === "players") {
      const list = window.crystalMarketListings || [];
      if (!list.length) {
        body.innerHTML = "<div style='text-align:center;color:#8b949e;padding:16px 0;font-size:12px;'>На рынке кристаллов пока нет лотов от игроков.<br>Выставите редкую вещь во вкладке «💎 Продать»!</div>";
        return;
      }
      const myKey = (typeof myNickName === "string" ? myNickName : "").trim().toLowerCase();
      list.forEach(lot => {
        const isMine = lot.sellerKey === myKey;
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:#0d1117;border:1px solid " + (isMine ? "#d4af37" : "#30363d") + ";border-radius:8px;padding:6px 8px;gap:6px;";
        const vis = window.renderItemVisualHtml ? window.renderItemVisualHtml(lot.item, 26) : (lot.item.icon || "📦");
        row.innerHTML =
          "<div style='display:flex;align-items:center;gap:7px;min-width:0;'>" + vis +
            "<div style='min-width:0;'><div style='font-size:12px;font-weight:bold;color:#ffe58f;'>" + lot.item.name + "</div>" +
            "<div style='font-size:10px;color:#7ee787;'>" + itemStatsHint(lot.item) + "</div>" +
            "<div style='font-size:9px;color:#8b949e;'>Продавец: " + lot.sellerName + "</div></div>" +
          "</div>";
        const btn = document.createElement("button");
        btn.type = "button";
        if (isMine) {
          btn.innerText = "Снять";
          btn.style.cssText = "padding:6px 10px;background:#7f1d1d;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;flex-shrink:0;";
          btn.onclick = () => sendCmWs({ type: "crystalMarketCancel", lotId: lot.id });
        } else {
          btn.innerText = lot.price + " 💎";
          btn.style.cssText = "padding:6px 10px;background:#0284c7;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;flex-shrink:0;";
          btn.onclick = () => {
            if (window.getHeroCrystals() < lot.price) { alert("Недостаточно 💎 Кристаллов!"); return; }
            sendCmWs({ type: "crystalMarketBuy", lotId: lot.id });
          };
        }
        row.appendChild(btn);
        body.appendChild(row);
      });
      return;
    }

    if (window._cmActiveTab === "sell") {
      if (typeof hero === "undefined" || !Array.isArray(hero.bag) || hero.bag.length === 0) {
        body.innerHTML = "<div style='text-align:center;color:#8b949e;padding:18px 0;font-size:12px;'>Ваш рюкзак пуст.</div>";
        return;
      }
      hero.bag.forEach((it, idx) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:6px 8px;gap:6px;";
        const vis = window.renderItemVisualHtml ? window.renderItemVisualHtml(it, 24) : (it.icon || "📦");
        row.innerHTML =
          "<div style='display:flex;align-items:center;gap:6px;min-width:0;'>" + vis +
            "<div style='min-width:0;'><div style='font-size:11px;font-weight:bold;color:#f0f6fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;'>" + it.name + "</div>" +
            "<div style='font-size:9px;color:#7ee787;'>" + itemStatsHint(it) + "</div></div>" +
          "</div>";
        const right = document.createElement("div");
        right.style.cssText = "display:flex;align-items:center;gap:4px;flex-shrink:0;";
        const inp = document.createElement("input");
        inp.type = "number"; inp.min = "1"; inp.value = "25";
        inp.style.cssText = "width:50px;padding:5px;background:#161b22;border:1px solid #38bdf8;border-radius:6px;color:#7dd3fc;font-size:11px;font-weight:bold;text-align:center;";
        const sBtn = document.createElement("button");
        sBtn.type = "button"; sBtn.innerText = "За 💎";
        sBtn.style.cssText = "padding:5px 8px;background:#0284c7;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;";
        sBtn.onclick = () => sendCmWs({ type: "crystalMarketList", bagIndex: idx, price: Math.max(1, Math.floor(Number(inp.value) || 25)) });
        right.appendChild(inp); right.appendChild(sBtn);
        row.appendChild(right);
        body.appendChild(row);
      });
      return;
    }

    if (window._cmActiveTab === "topup") {
      const info = document.createElement("div");
      info.style.cssText = "background:#142233;border:1px solid #38bdf8;border-radius:8px;padding:7px;font-size:11px;color:#bae6fd;line-height:1.35;";
      info.innerHTML = "<b>💳 Пополнение счёта (Скоро открытие)</b><br>Выберите пакет кристаллов. Подключение приёма карт РФ и СБП в процессе.";
      body.appendChild(info);

      const packs = [
        { crystals: 50, bonus: "", rub: 99, tag: "Старт" },
        { crystals: 250, bonus: "+25 💎 бонус", rub: 449, tag: "Выгодно" },
        { crystals: 600, bonus: "+100 💎 бонус", rub: 990, tag: "Хит" },
        { crystals: 1500, bonus: "+350 💎 бонус", rub: 2290, tag: "Магнат" }
      ];
      packs.forEach(pk => {
        const card = document.createElement("div");
        card.style.cssText = "display:flex;justify-content:space-between;align-items:center;background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:7px 9px;";
        card.innerHTML =
          "<div><div style='font-size:12px;font-weight:bold;color:#7dd3fc;'>💎 " + pk.crystals + " Кристаллов <span style='font-size:9px;background:#1e3a5f;padding:1px 5px;border-radius:4px;color:#ffe58f;'>" + pk.tag + "</span></div>" +
          (pk.bonus ? "<div style='font-size:10px;color:#7ee787;'>" + pk.bonus + "</div>" : "") + "</div>";
        const buyBtn = document.createElement("button");
        buyBtn.type = "button";
        buyBtn.innerText = pk.rub + " ₽";
        buyBtn.style.cssText = "padding:6px 12px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;font-size:12px;";
        buyBtn.onclick = () => sendCmWs({ type: "crystalTopupStub", crystals: pk.crystals, rub: pk.rub });
        card.appendChild(buyBtn);
        body.appendChild(card);
      });

      if (window.isEditorMode || (typeof myNickName === "string" && myNickName.toLowerCase() === "admin")) {
        const admBtn = document.createElement("button");
        admBtn.type = "button";
        admBtn.innerText = "👑 [Тест Admin] Начислить +500 💎 бесплатно";
        admBtn.style.cssText = "margin-top:4px;padding:7px;background:#6b21a8;border:1px solid #d4af37;border-radius:7px;color:#ffe58f;font-weight:bold;font-size:11px;";
        admBtn.onclick = () => sendCmWs({ type: "adminGrantCrystals", amount: 500 });
        body.appendChild(admBtn);
      }
    }
  };

  window.openCrystalMarketModal = function() {
    window._lastModalOpenedAt = Date.now();
    if (typeof closeAllModals === "function") closeAllModals();
    sendCmWs({ type: "crystalMarketGet" });
    window.switchCrystalTab("shop");
    const el = document.getElementById("crystal-market-modal");
    if (el) { el.style.zIndex = "73"; el.style.display = "flex"; }
    isUiOpen = true;
  };

  setInterval(function() {
    const win = document.querySelector("#main-menu-modal .modal-window");
    if (win && !document.getElementById("menu-crystal-market-btn")) {
      const grid = win.querySelector("div[style*='grid-template-columns']");
      if (grid) {
        const cb = document.createElement("button");
        cb.id = "menu-crystal-market-btn";
        cb.type = "button";
        cb.style.cssText = "grid-column:1/-1;padding:10px;background:linear-gradient(180deg,#1e3a5f 0%,#0f172a 100%);border:1.5px solid #38bdf8;border-radius:10px;color:#7dd3fc;font-weight:bold;display:flex;align-items:center;justify-content:center;gap:8px;font-size:13px;";
        cb.innerHTML = "<span>💎</span><span>Рынок кристаллов</span>";
        cb.onclick = window.openCrystalMarketModal;
        grid.appendChild(cb);
      }
    }

    if (typeof socket !== "undefined" && socket && !socket._crystalNetBound) {
      socket._crystalNetBound = true;
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "crystalMarketSync") {
            window.crystalMarketListings = msg.listings || [];
            window.crystalOfficialShop = msg.officialShop || [];
            if (cmModal.style.display === "flex") window.renderCrystalMarketBody();
          } else if (msg.type === "crystalTopupStubResult") {
            alert((msg.title || "Оплата") + "\n\n" + (msg.message || ""));
          } else if (msg.type === "crystalNotice" && typeof addChatLine === "function") {
            addChatLine("", msg.text, msg.color || "#38bdf8");
          }
        } catch (e) {}
      });
    }
  }, 300);
})();
