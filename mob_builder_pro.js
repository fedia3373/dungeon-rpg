"use strict";
(function() {
  if (window.__MOB_BUILDER_PRO_V1__) return;
  window.__MOB_BUILDER_PRO_V1__ = true;

  window._editingMobProId = null;
  window._mbActiveTab = "look";
  window._mbCustomDropList = [];

  window.openMobBuilderPro = function(existingMob) {
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
      socket.send(JSON.stringify({ type: "getItemsDb" }));
      socket.send(JSON.stringify({ type: "getMobSkins" }));
    }
    mountMobBuilderProModal();
    const modal = document.getElementById("mob-builder-pro-modal");
    if (!modal) return;

    window._editingMobProId = existingMob ? existingMob.id : null;
    const m = existingMob || {};

    document.getElementById("mb-header-title").innerText = existingMob
      ? ("✏️ Редактирование моба: " + (m.mobName || "Страж"))
      : "👹 Конструктор моба и босса";

    document.getElementById("mb-name").value = m.mobName || "Лесной Волк";
    document.getElementById("mb-tag").value = m.mobTag || "wolf";
    document.getElementById("mb-scale").value = String(m.scale || 1);
    document.getElementById("mb-boss").checked = Boolean(m.isBoss);
    if (existingMob) window.selectedMobSkinId = m.skinId || "";

    document.getElementById("mb-hp").value = m.maxHp || m.hp || 70;
    document.getElementById("mb-dmg").value = m.dmg || 4;
    document.getElementById("mb-xp").value = m.xp ?? 40;
    document.getElementById("mb-resp").value = m.respawnSec || 12;
    document.getElementById("mb-aggro").value = (typeof m.aggroRadius === "number") ? m.aggroRadius : 6;
    document.getElementById("mb-patrol").value = (typeof m.patrolRadius === "number") ? m.patrolRadius : 2;
    document.getElementById("mb-range").value = String(m.atkRange || 1);
    document.getElementById("mb-crit").value = (typeof m.critChance === "number") ? m.critChance : 5;
    document.getElementById("mb-speed").value = (m.speed && m.speed >= 0.1) ? m.speed : 3.6;

    window._mbCustomDropList = Array.isArray(m.customDrop) ? JSON.parse(JSON.stringify(m.customDrop)) : [];

    window.refreshMobBuilderDropdowns();
    window.renderMobBuilderDropList();
    window.switchMobBuilderTab("look");
    modal.style.display = "block";
    if (typeof setEditorBrush === "function") setEditorBrush("mob");
  };

  window.saveMobBuilderPro = function() {
    const preset = {
      isNpc: false,
      isMerchant: false,
      mobName: document.getElementById("mb-name").value.trim() || "Страж",
      mobTag: document.getElementById("mb-tag").value.trim(),
      skinId: document.getElementById("mb-skin-sel").value || "",
      scale: Number(document.getElementById("mb-scale").value) || 1,
      isBoss: Boolean(document.getElementById("mb-boss").checked),
      hp: Math.max(10, Number(document.getElementById("mb-hp").value) || 70),
      dmg: Math.max(1, Number(document.getElementById("mb-dmg").value) || 4),
      xp: Math.max(0, Number(document.getElementById("mb-xp").value)),
      respawnSec: Math.max(2, Number(document.getElementById("mb-resp").value) || 12),
      aggroRadius: Math.max(0, Number(document.getElementById("mb-aggro").value)),
      patrolRadius: Math.max(0, Number(document.getElementById("mb-patrol").value) || 0),
      atkRange: Math.max(1, Number(document.getElementById("mb-range").value) || 1),
      critChance: Math.max(0, Math.min(80, Number(document.getElementById("mb-crit").value || 0))),
      speed: Math.max(0.1, Math.min(6.0, Number(document.getElementById("mb-speed").value) || 3.6)),
      customDrop: JSON.parse(JSON.stringify(window._mbCustomDropList || []))
    };

    window.selectedMobSkinId = preset.skinId;
    window.editorMobPreset = Object.assign({}, window.editorMobPreset || {}, preset);
    window._proMobReadyPayload = preset;

    const modal = document.getElementById("mob-builder-pro-modal");
    if (window._editingMobProId && Array.isArray(enemies)) {
      const target = enemies.find(e => e && e.id === window._editingMobProId);
      if (target) {
        Object.assign(target, preset, { maxHp: preset.hp });
        window._editingMobProId = null;
        if (modal) modal.style.display = "none";
        if (typeof window.saveEditorMapToServer === "function") window.saveEditorMapToServer();
        if (typeof addChatLine === "function") addChatLine("", "✅ Моб «" + preset.mobName + "» обновлён и сохранён!", "#2ecc71");
        return;
      }
    }

    if (modal) modal.style.display = "none";
    if (typeof setEditorBrush === "function") setEditorBrush("mob");
    if (typeof addChatLine === "function") addChatLine("", "👹 Тапните по карте, чтобы поставить «" + preset.mobName + "»", "#ffe58f");
  };

  // Переносим customDrop и skinId при создании моба и сохранении карты
  const prevSpawnFn = window.spawnConfiguredCharacterAt;
  window.spawnConfiguredCharacterAt = function(cgx, cgy) {
    if (typeof prevSpawnFn === "function") prevSpawnFn(cgx, cgy);
    if (window.editorBrush === "mob" && window._proMobReadyPayload && Array.isArray(enemies) && enemies.length > 0) {
      const last = enemies[enemies.length - 1];
      if (last && !last.isNpc) {
        last.skinId = window._proMobReadyPayload.skinId || "";
        last.customDrop = JSON.parse(JSON.stringify(window._proMobReadyPayload.customDrop || []));
      }
    }
  };

  const prevApplyMd = window.applyMapData;
  window.applyMapData = function(md) {
    if (typeof prevApplyMd === "function") prevApplyMd(md);
    if (md && Array.isArray(md.mobs) && Array.isArray(enemies)) {
      md.mobs.forEach((m, i) => {
        if (m && enemies[i]) {
          if (m.skinId !== undefined) enemies[i].skinId = m.skinId;
          if (Array.isArray(m.customDrop)) enemies[i].customDrop = m.customDrop;
        }
      });
    }
  };

  // Гарантируем отправку customDrop и skinId в saveMap
  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._mbSaveHooked) {
      socket._mbSaveHooked = true;
      const origSend = socket.send.bind(socket);
      socket.send = function(raw) {
        if (typeof raw === "string" && raw.includes('"type":"saveMap"') && Array.isArray(enemies)) {
          try {
            const obj = JSON.parse(raw);
            if (obj && obj.mapData && Array.isArray(obj.mapData.mobs)) {
              obj.mapData.mobs.forEach((m, idx) => {
                const loc = enemies.find(e => e && e.id === m.id) || enemies[idx];
                if (loc) {
                  m.skinId = loc.skinId || "";
                  m.customDrop = Array.isArray(loc.customDrop) ? loc.customDrop : [];
                }
              });
              return origSend(JSON.stringify(obj));
            }
          } catch (e) {}
        }
        return origSend(raw);
      };
    }
  }, 300);

  // Редактирование моба по тапу на карте в режиме редактора
  if (typeof canvas !== "undefined" && !window._mbEditTapBound) {
    window._mbEditTapBound = true;
    canvas.addEventListener("touchstart", function(e) {
      if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
      if (window.editorBrush === "erase") return;
      const t = e.touches && e.touches.item(0);
      if (!t) return;
      const wx = (t.clientX - canvas.clientWidth / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
      const wy = (t.clientY - canvas.clientHeight / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
      const cgx = Math.floor(wx / TILE_SIZE), cgy = Math.floor(wy / TILE_SIZE);
      const clickedMob = Array.isArray(enemies) ? enemies.find(en => en && en.alive && !en.isNpc && en.gx === cgx && en.gy === cgy) : null;
      if (clickedMob) {
        e.stopImmediatePropagation();
        window.openMobBuilderPro(clickedMob);
      }
    }, true);
  }
  function mountMobBuilderProModal() {
    if (document.getElementById("mob-builder-pro-modal")) return;
    const m = document.createElement("div");
    m.id = "mob-builder-pro-modal";
    m.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:360px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:62;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.92);";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">' +
        '<span id="mb-header-title" style="font-weight:bold;color:#ffe58f;font-size:12px;">👹 Конструктор моба и босса</span>' +
        '<button type="button" onclick="document.getElementById(\'mob-builder-pro-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:7px;">' +
        '<button type="button" id="mb-tab-look" onclick="window.switchMobBuilderTab(\'look\')" style="padding:5px 2px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:10px;">1. Образ</button>' +
        '<button type="button" id="mb-tab-stat" onclick="window.switchMobBuilderTab(\'stat\')" style="padding:5px 2px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">2. Бой и ИИ</button>' +
        '<button type="button" id="mb-tab-drop" onclick="window.switchMobBuilderTab(\'drop\')" style="padding:5px 2px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">3. Дроп</button>' +
      '</div>' +
      '<div id="mb-pane-look" style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">' +
        '<div style="display:flex;gap:4px;">' +
          '<input id="mb-name" type="text" placeholder="Имя (напр. Лесной Волк)" style="flex:1.4;padding:5px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:5px;font-weight:bold;">' +
          '<input id="mb-tag" type="text" placeholder="Пачка/Тег (wolf)" style="flex:1;padding:5px;background:#0d1117;border:1px solid #484f58;color:#79c0ff;border-radius:5px;">' +
        '</div>' +
        '<div style="display:flex;gap:4px;align-items:center;">' +
          '<select id="mb-skin-sel" style="flex:1;padding:5px;background:#0d1117;border:1px solid #c084fc;color:#e9d5ff;border-radius:5px;"></select>' +
          '<button type="button" onclick="if(window.openSpriteManagerModal)window.openSpriteManagerModal()" style="padding:5px 8px;background:#6b21a8;border:none;border-radius:5px;color:#fff;font-weight:bold;">👾 Галерея</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;align-items:center;">' +
          '<select id="mb-scale" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:5px;">' +
            '<option value="0.8">Размер: Мелкий (0.8x)</option><option value="1">Размер: Обычный (1.0x)</option><option value="1.2">Размер: Крупный (1.2x)</option><option value="1.5">Размер: Гигант (1.5x)</option>' +
          '</select>' +
          '<label style="display:flex;align-items:center;gap:4px;color:#ff7b72;font-weight:bold;"><input id="mb-boss" type="checkbox"> 👑 Открытый Босс</label>' +
        '</div>' +
      '</div>' +
      '<div id="mb-pane-stat" style="display:none;flex-direction:column;gap:5px;margin-bottom:8px;">' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">' +
          '<label>HP:<input id="mb-hp" type="number" value="70" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
          '<label>Урон:<input id="mb-dmg" type="number" value="4" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
          '<label>XP:<input id="mb-xp" type="number" value="40" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
          '<label>Респ(с):<input id="mb-resp" type="number" value="12" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;">' +
          '<label>Агр:<input id="mb-aggro" type="number" value="6" min="0" max="20" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #ff4d4f;color:#ffccc7;border-radius:4px;"></label>' +
          '<label>Патруль:<input id="mb-patrol" type="number" value="2" min="0" max="15" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #ffd700;color:#ffe58f;border-radius:4px;"></label>' +
          '<label>Дальн:<select id="mb-range" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="1">1</option><option value="3">3</option><option value="5">5</option></select></label>' +
          '<label>Крит%:<input id="mb-crit" type="number" value="5" min="0" max="80" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
          '<label>Скор:<input id="mb-speed" type="number" step="0.05" value="3.6" min="0.1" max="6" style="width:100%;box-sizing:border-box;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
        '</div>' +
      '</div>' +
      '<div id="mb-pane-drop" style="display:none;flex-direction:column;gap:5px;margin-bottom:8px;">' +
        '<div style="display:flex;gap:3px;align-items:center;">' +
          '<select id="mb-drop-src" style="flex:1.6;padding:4px;background:#0d1117;border:1px solid #d4af37;color:#ffe58f;border-radius:4px;"><option value="gold:25">💰 Золото (25)</option></select>' +
          '<input id="mb-drop-chance" type="number" value="40" min="1" max="100" style="width:44px;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;text-align:center;">' +
          '<button type="button" onclick="window.addMobProDropItem()" style="padding:4px 8px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">+</button>' +
        '</div>' +
        '<div id="mb-drop-list-box" style="max-height:95px;overflow-y:auto;background:#0d1117;border:1px solid #30363d;border-radius:5px;padding:5px;display:flex;flex-direction:column;gap:3px;"></div>' +
      '</div>' +
      '<button type="button" onclick="window.saveMobBuilderPro()" style="width:100%;padding:7px;background:linear-gradient(180deg,#2ecc71,#27ae60);border:none;border-radius:7px;color:#fff;font-weight:bold;font-size:12px;">✅ Применить и поставить / сохранить</button>';
    document.body.appendChild(m);
  }
  window.switchMobBuilderTab = function(tab) {
    window._mbActiveTab = tab;
    ["look", "stat", "drop"].forEach(t => {
      const p = document.getElementById("mb-pane-" + t);
      const b = document.getElementById("mb-tab-" + t);
      if (p) p.style.display = (t === tab) ? "flex" : "none";
      if (b) {
        b.style.background = (t === tab) ? "#d4af37" : "#1c222b";
        b.style.color = (t === tab) ? "#111" : "#fff";
        b.style.borderColor = (t === tab) ? "#d4af37" : "#484f58";
      }
    });
  };

  window.refreshMobBuilderDropdowns = function() {
    const skSel = document.getElementById("mb-skin-sel");
    if (skSel) {
      const allSkins = [{ id: "", name: "Скин: Стандартный" }, ...(window.baySkins||[]), ...(window.BUILTIN_MOB_SKINS || []), ...(window.customMobSkinsDb || [])];
      skSel.innerHTML = allSkins.map(s => '<option value="' + s.id + '">' + s.name + '</option>').join("");
      skSel.value = window.selectedMobSkinId || "";
    }
    const dSel = document.getElementById("mb-drop-src");
    if (dSel) {
      const dbOpts = (window.gameItemsDb || []).map((it, i) => '<option value="db:' + i + '">' + (it.icon || "🎁") + ' ' + it.name + '</option>').join("");
      dSel.innerHTML = '<option value="gold:25">💰 Золото (25)</option><option value="gold:100">💰 Мешок золота (100)</option><option value="heal:40">🧪 Зелье HP (+40)</option>' + dbOpts;
    }
  };

  window.addMobProDropItem = function() {
    const val = document.getElementById("mb-drop-src")?.value || "gold:25";
    const chance = Math.max(1, Math.min(100, Number(document.getElementById("mb-drop-chance")?.value) || 40));
    let entry = null;
    if (val.startsWith("gold:")) entry = { icon: "💰", name: "Золото", type: "gold", val: Number(val.slice(5)) || 25, chance };
    else if (val.startsWith("heal:")) entry = { icon: "🧪", name: "Зелье HP", type: "heal", val: Number(val.slice(5)) || 40, chance };
    else if (val.startsWith("db:")) {
      const it = (window.gameItemsDb || [])[Number(val.slice(3))];
      if (it) entry = Object.assign({}, JSON.parse(JSON.stringify(it)), { chance });
    }
    if (entry) {
      window._mbCustomDropList.push(entry);
      window.renderMobBuilderDropList();
    }
  };

  window.renderMobBuilderDropList = function() {
    const box = document.getElementById("mb-drop-list-box");
    if (!box) return;
    if (!window._mbCustomDropList.length) {
      box.innerHTML = "<div style='color:#8b949e;text-align:center;font-size:10px;'>Используется общий дроп локации</div>";
      return;
    }
    box.innerHTML = window._mbCustomDropList.map((d, i) =>
      "<div style='display:flex;justify-content:space-between;align-items:center;background:#161b22;border:1px solid #30363d;border-radius:4px;padding:3px 6px;'>" +
        "<span>" + (d.icon || "🎁") + " <b>" + d.name + "</b> — " + d.chance + "%</span>" +
        "<button type='button' onclick='window._mbCustomDropList.splice(" + i + ",1);window.renderMobBuilderDropList();' style='background:#7f1d1d;border:none;border-radius:3px;color:#fff;padding:1px 5px;'>✕</button>" +
      "</div>"
    ).join("");
  };

  setInterval(function() {
    mountMobBuilderProModal();
    const mobBtn = document.getElementById("br-mob");
    if (mobBtn && !mobBtn._proMbBound) {
      mobBtn._proMbBound = true;
      mobBtn.onclick = function() { window.openMobBuilderPro(null); };
    }
  }, 400);
})();
