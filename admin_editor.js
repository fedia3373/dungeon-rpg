window.isEditorMode = Boolean(window.isEditorMode);
window.editorBrush = window.editorBrush || "move";
window.customWalls = window.customWalls || new Set();
window.pendingCharPos = null;
window.editorMobPreset = window.editorMobPreset || {
  isNpc: false, name: "Старейшина", hp: 70, dmg: 4, xp: 40,
  title: "Охота в подземелье", desc: "Очисти зал от монстров, герой!",
  questType: "kill", goalCount: 3, rewardXp: 120,
  rewardIcon: "🗡️", rewardName: "Клинок Стража", rewardType: "atk", rewardVal: 15
};
window.editorLootPreset = window.editorLootPreset || { icon: "🧪", name: "Зелье HP", type: "heal", val: 35 };
window.serverDropTable = window.serverDropTable || [
  { icon: "💰", name: "Золото", type: "gold", val: 25, chance: 50 },
  { icon: "🧪", name: "Зелье HP", type: "heal", val: 30, chance: 30 }
];

window.applyMapData = function(md) {
  if (!md) return;
  if (md.spawn && typeof md.spawn.gx === "number" && window.HERO_SPAWN) {
    window.HERO_SPAWN.gx = md.spawn.gx;
    window.HERO_SPAWN.gy = md.spawn.gy;
  }
  if (Array.isArray(md.walls)) window.customWalls = new Set(md.walls);
  if (Array.isArray(md.dropTable)) window.serverDropTable = md.dropTable;
  if (Array.isArray(md.mobs) && Array.isArray(enemies)) {
    enemies.length = 0;
    md.mobs.forEach((m, idx) => {
      const en = createEnemy(m.id || (idx + 1), m.gx, m.gy, m.hp || 60);
      en.spawnGx = m.gx; en.spawnGy = m.gy;
      en.dmg = m.dmg || 4; en.xp = m.xp || 40; en.scale = m.scale || 1; en.mobName = m.mobName || "";
      en.isNpc = Boolean(m.isNpc);
      en.npcData = m.npcData || null;
      enemies.push(en);
    });
  }
  if (Array.isArray(md.items) && Array.isArray(worldItems)) {
    worldItems.length = 0;
    md.items.forEach(it => worldItems.push(Object.assign({ collected: false }, it)));
  }
};

if (!window._dropWatcherInstalled) {
  window._dropWatcherInstalled = true;
  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._dropHooked) {
      socket._dropHooked = true;
      const prevMsg = socket.onmessage;
      socket.onmessage = function(event) {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "dropSpawned" && msg.item && Array.isArray(worldItems)) {
            worldItems.push(Object.assign({ collected: false }, msg.item));
            if (typeof addChatLine === "function") {
              addChatLine("", "✨ Выпал трофей: " + msg.item.icon + " " + msg.item.name + "!", "#f1c40f");
            }
          }
        } catch (e) {}
        if (prevMsg) prevMsg.call(this, event);
      };
    }
  }, 500);
}

if (!window._editorIsBlockedHooked) {
  window._editorIsBlockedHooked = true;
  const _origIsBlocked = isBlocked;
  window.isBlocked = function(gx, gy) {
    if (window.customWalls && window.customWalls.has(gx + "," + gy)) return true;
    return _origIsBlocked(gx, gy);
  };
}

if (!ctx._editorStrokeHooked) {
  ctx._editorStrokeHooked = true;
  const _origStrokeRect = ctx.strokeRect.bind(ctx);
  ctx._rawStrokeRect = _origStrokeRect;
  ctx.strokeRect = function(x, y, w, h) {
    if (!window.isEditorMode && ctx.strokeStyle === "rgba(255, 255, 255, 0.12)") return;
    return _origStrokeRect(x, y, w, h);
  };
}

if (!window._editorObstaclesHooked) {
  window._editorObstaclesHooked = true;
  const _origDrawObstacles = typeof drawAllObstacles === "function" ? drawAllObstacles : function() {};
  window.drawAllObstacles = function() {
    _origDrawObstacles();
    if (window.isEditorMode) {
      ctx.save();
      window.customWalls.forEach(key => {
        const [gx, gy] = key.split(",").map(Number);
        ctx.fillStyle = "rgba(231, 76, 60, 0.45)";
        ctx.fillRect(OX + gx * TILE_SIZE + 2, OY + gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.strokeStyle = "#ff4d4f";
        ctx.lineWidth = 2;
        (ctx._rawStrokeRect || ctx.strokeRect)(OX + gx * TILE_SIZE + 2, OY + gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      });
      ctx.restore();
    }
  };
}
document.getElementById("editor-toolbar")?.remove();
const edBar = document.createElement("div");
edBar.id = "editor-toolbar";
edBar.style.cssText = "display:" + (window.isEditorMode ? "flex" : "none") + ";position:fixed;top:48px;left:50%;transform:translateX(-50%);background:rgba(15,20,28,0.95);border:1.5px solid #d4af37;border-radius:10px;padding:6px 8px;z-index:55;gap:4px;flex-wrap:wrap;justify-content:center;max-width:96vw;box-shadow:0 4px 16px rgba(0,0,0,0.7);";
edBar.innerHTML =
  '<button type="button" id="br-move" onclick="setEditorBrush(\'move\')" style="padding:5px 7px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-size:11px;font-weight:bold;">⚡ Переход</button>' +
  '<button type="button" id="br-wall" onclick="setEditorBrush(\'wall\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧱 Стена</button>' +
  '<button type="button" id="br-mob" onclick="setEditorBrush(\'mob\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">👹 Моб / NPC</button>' +
  '<button type="button" id="br-loot" onclick="setEditorBrush(\'loot\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧪 Лут</button>' +
  '<button type="button" id="br-spawn" onclick="setEditorBrush(\'spawn\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">⛩️ Алтарь</button>' +
  '<button type="button" id="br-erase" onclick="setEditorBrush(\'erase\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧹 Ластик</button>' +
  '<button type="button" onclick="openForgeModal()" style="padding:5px 7px;border-radius:6px;border:1px solid #9b59b6;background:#4a235a;color:#fff;font-size:11px;font-weight:bold;">🎒 Дроп</button>' +
  '<button type="button" onclick="saveEditorMapToServer()" style="padding:5px 8px;border-radius:6px;border:none;background:#2ecc71;color:#fff;font-size:11px;font-weight:bold;">💾 Сохранить</button>' +
  '<button type="button" onclick="toggleEditorMode(false)" style="padding:5px 7px;border-radius:6px;border:none;background:#e74c3c;color:#fff;font-size:11px;font-weight:bold;">✖</button>';
document.body.appendChild(edBar);

document.getElementById("char-spawn-modal")?.remove();
const charModal = document.createElement("div");
  edBar.style.flexDirection = "column";
charModal.id = "char-spawn-modal";
charModal.style.cssText = "display:none;width:100%;margin-top:6px;border-top:1px solid #d4af37;padding-top:6px;";
charModal.innerHTML =
  '<div style="background:#161b22;border:2px solid #d4af37;border-radius:12px;padding:14px;width:90%;max-width:350px;max-height:88vh;overflow-y:auto;color:#f0f6fc;font-size:12px;">' +
    '<div id="char-modal-title" style="font-size:15px;font-weight:bold;color:#ffe58f;text-align:center;margin-bottom:8px;">🎭 Создание персонажа</div>' +
    '<label style="display:block;margin-bottom:8px;">Кто это будет:' +
      '<select id="ed-char-role" onchange="toggleNpcFieldsUI()" style="width:100%;padding:6px;margin-top:4px;background:#0d1117;border:1.5px solid #d4af37;color:#ffe58f;border-radius:6px;font-weight:bold;">' +
        '<option value="enemy">👹 Враждебный моб (атакует)</option>' +
        '<option value="npc">🧙 Нейтральный NPC (квестовый)</option>' +
      '</select>' +
    '</label>' +
    '<div style="display:flex;gap:6px;margin-bottom:6px;"><label style="flex:1;">Размер модели:<select id="ed-char-scale" style="width:100%;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"><option value="1">Обычный (1.0x)</option><option value="1.2">Крупный (1.2x)</option><option value="1.4">Босс (1.4x)</option></select></label></div><div id="ed-enemy-fields" style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;display:flex;gap:6px;margin-bottom:10px;">' +
      '<label style="flex:1;">HP:<input id="ed-mob-hp" type="number" value="70" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
      '<label style="flex:1;">Урон:<input id="ed-mob-dmg" type="number" value="4" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
      '<label style="flex:1;">XP:<input id="ed-mob-xp" type="number" value="40" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
    '</div>' +
    '<div id="ed-npc-fields" style="display:none;background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;margin-bottom:10px;">' +
      '<input id="ed-npc-name" type="text" placeholder="Имя NPC" value="Старейшина" style="width:100%;box-sizing:border-box;padding:5px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;margin-bottom:5px;">' +
      '<input id="ed-npc-title" type="text" placeholder="Название квеста" value="Охота в зале" style="width:100%;box-sizing:border-box;padding:5px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;margin-bottom:5px;">' +
      '<textarea id="ed-npc-desc" rows="2" placeholder="Речь NPC..." style="width:100%;box-sizing:border-box;padding:5px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;margin-bottom:5px;">Очисти зал от монстров, герой!</textarea>' +
      '<div style="display:flex;gap:5px;margin-bottom:5px;">' +
        '<select id="ed-npc-qtype" style="flex:2;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="kill">⚔️ Убить мобов (шт.)</option>' +
          '<option value="collect">🎒 Собрать трофеи (шт.)</option>' +
        '</select>' +
        '<input id="ed-npc-goal" type="number" min="1" value="3" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;margin-bottom:5px;">' +
        '<label style="flex:1;">Награда XP:<input id="ed-npc-xp" type="number" value="120" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
        '<label style="flex:1;">Бонус вещи:<input id="ed-npc-rval" type="number" value="15" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
      '</div>' +
      '<div style="display:flex;gap:5px;">' +
        '<select id="ed-npc-ricon" style="padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="🗡️">🗡️</option><option value="🛡️">🛡️</option><option value="🧪">🧪</option><option value="💍">💍</option><option value="👑">👑</option>' +
        '</select>' +
        '<input id="ed-npc-rname" type="text" value="Клинок Стража" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
        '<select id="ed-npc-rtype" style="padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="atk">+Атака</option><option value="heal">+HP</option><option value="lvl">+Ур.</option>' +
        '</select>' +
      '</div>' +
    '</div>' +
    '<div style="display:flex;gap:6px;">' +
      '<button type="button" onclick="confirmSpawnCharacter()" style="flex:2;padding:8px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;">✅ Поставить на клетку</button>' +
      '<button type="button" onclick="closeCharSpawnModal()" style="flex:1;padding:8px;background:#30363d;border:none;border-radius:6px;color:#fff;font-weight:bold;">Отмена</button>' +
    '</div>' +
  '</div>';
edBar.appendChild(charModal);
document.getElementById("forge-modal")?.remove();
const forgeModal = document.createElement("div");
forgeModal.id = "forge-modal";
forgeModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:98;align-items:center;justify-content:center;";
forgeModal.innerHTML =
  '<div style="background:#161b22;border:1.5px solid #d4af37;border-radius:12px;padding:14px;width:90%;max-width:360px;max-height:88vh;overflow-y:auto;color:#f0f6fc;font-size:12px;">' +
    '<div style="font-size:15px;font-weight:bold;color:#ffe58f;text-align:center;margin-bottom:10px;">🎒 Конструктор предметов и дропа</div>' +
    '<div style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;margin-bottom:10px;">' +
      '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
        '<select id="ed-item-icon" style="padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="🗡️">🗡️</option><option value="🛡️">🛡️</option><option value="🧪">🧪</option><option value="💍">💍</option><option value="💰">💰</option>' +
        '</select>' +
        '<input id="ed-item-name" type="text" placeholder="Название" value="Зелье HP" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
        '<select id="ed-item-type" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="heal">Лечение (+HP)</option><option value="atk">Атака (+Урон)</option><option value="lvl">Уровень (+Ур.)</option><option value="gold">Золото (+Монеты)</option>' +
        '</select>' +
        '<input id="ed-item-val" type="number" value="35" style="width:55px;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
        '<input id="ed-item-chance" type="number" value="35" style="width:50px;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;">' +
        '<button type="button" onclick="selectItemForBrush()" style="flex:1;padding:6px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;">🎯 В кисть «Лут»</button>' +
        '<button type="button" onclick="addItemToDropTable()" style="flex:1;padding:6px;background:#8957e5;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;">➕ В дроп</button>' +
      '</div>' +
      '<div id="drop-table-list" style="margin-top:8px;font-size:11px;color:#c9d1d9;line-height:1.4;"></div>' +
    '</div>' +
    '<button type="button" onclick="closeForgeModal()" style="width:100%;padding:7px;background:#30363d;border:none;border-radius:6px;color:#fff;font-weight:bold;">Закрыть</button>' +
  '</div>';
document.body.appendChild(forgeModal);
window.toggleNpcFieldsUI = function() {
  const roleEl = document.getElementById("ed-char-role");
  const isNpc = roleEl && roleEl.value === "npc";
  const ef = document.getElementById("ed-enemy-fields");
  const nf = document.getElementById("ed-npc-fields");
  if (ef) ef.style.display = isNpc ? "none" : "flex";
  if (nf) nf.style.display = isNpc ? "block" : "none";
};

window.openCharSpawnModal = function(gx, gy) {
  window.pendingCharPos = { gx: gx, gy: gy };
  const modal = document.getElementById("char-spawn-modal");
  if (modal) {
    modal.style.display = "block";
  }
  const titleEl = document.getElementById("char-modal-title");
  if (titleEl) titleEl.innerText = "🎭 Персонаж на клетке (" + gx + ", " + gy + ")";
  toggleNpcFieldsUI();
};

window.closeCharSpawnModal = function() {
  const modal = document.getElementById("char-spawn-modal");
  if (modal) modal.style.display = "none";
};

window.confirmSpawnCharacter = function() {
  const isNpc = document.getElementById("ed-char-role")?.value === "npc";
  const p = {
    isNpc: isNpc,
    hp: Math.max(10, Number(document.getElementById("ed-mob-hp")?.value) || 70),
    dmg: Math.max(1, Number(document.getElementById("ed-mob-dmg")?.value) || 4),
    xp: Math.max(5, Number(document.getElementById("ed-mob-xp")?.value) || 40),
    name: document.getElementById("ed-npc-name")?.value.trim() || "Старейшина",
    title: document.getElementById("ed-npc-title")?.value.trim() || "Задание",
    desc: document.getElementById("ed-npc-desc")?.value.trim() || "Помоги мне с заданием!",
    questType: document.getElementById("ed-npc-qtype")?.value || "kill",
    goalCount: Math.max(1, Number(document.getElementById("ed-npc-goal")?.value) || 3),
    rewardXp: Math.max(10, Number(document.getElementById("ed-npc-xp")?.value) || 120),
    rewardIcon: document.getElementById("ed-npc-ricon")?.value || "🗡️",
    rewardName: document.getElementById("ed-npc-rname")?.value.trim() || "Награда",
    rewardType: document.getElementById("ed-npc-rtype")?.value || "atk",
    rewardVal: Math.max(1, Number(document.getElementById("ed-npc-rval")?.value) || 15)
  };
  window.editorMobPreset = p;
  if (window.pendingCharPos) {
    const cgx = window.pendingCharPos.gx;
    const cgy = window.pendingCharPos.gy;
    const newId = enemies.reduce((m, x) => Math.max(m, x.id), 0) + 1;
    const en = createEnemy(newId, cgx, cgy, isNpc ? 9999 : p.hp);
    en.spawnGx = cgx; en.spawnGy = cgy;
    en.dmg = p.dmg;
    en.xp = p.xp;
    en.scale = Number(document.getElementById("ed-char-scale")?.value) || 1;
    en.isNpc = isNpc;
    if (isNpc) {
      en.npcData = {
        questId: "q_" + newId + "_" + Date.now(),
        name: p.name, title: p.title, desc: p.desc,
        questType: p.questType, goalCount: p.goalCount, rewardXp: p.rewardXp,
        rewardIcon: p.rewardIcon, rewardName: p.rewardName, rewardType: p.rewardType, rewardVal: p.rewardVal
      };
    }
    enemies.push(en);
    if (typeof addChatLine === "function") {
      addChatLine("", isNpc ? ("🧙 Установлен квестовый NPC: " + p.name) : ("👹 Установлен враг (HP: " + p.hp + ")"), "#2ecc71");
    }
  }
  closeCharSpawnModal();
};

window.renderDropTableUI = function() {
  const box = document.getElementById("drop-table-list");
  if (!box) return;
  box.innerHTML = "<b>Текущий дроп с мобов:</b><br>" + window.serverDropTable.map((d, i) =>
    d.icon + " " + d.name + " (+" + d.val + ", шанс " + d.chance + "%) <span onclick='removeDropItem(" + i + ")' style='color:#ff7b72;cursor:pointer;'>[✖]</span>"
  ).join("<br>");
};

window.removeDropItem = function(idx) {
  window.serverDropTable.splice(idx, 1);
  renderDropTableUI();
};

window.openForgeModal = function() {
  renderDropTableUI();
  document.getElementById("forge-modal").style.display = "flex";
  isUiOpen = true;
};

window.closeForgeModal = function() {
  document.getElementById("forge-modal").style.display = "none";
  isUiOpen = false;
};

window.selectItemForBrush = function() {
  window.editorLootPreset = {
    icon: document.getElementById("ed-item-icon").value,
    name: document.getElementById("ed-item-name").value.trim() || "Трофей",
    type: document.getElementById("ed-item-type").value,
    val: Math.max(1, Number(document.getElementById("ed-item-val").value) || 20)
  };
  setEditorBrush("loot");
  closeForgeModal();
};

window.addItemToDropTable = function() {
  window.serverDropTable.push({
    icon: document.getElementById("ed-item-icon").value,
    name: document.getElementById("ed-item-name").value.trim() || "Трофей",
    type: document.getElementById("ed-item-type").value,
    val: Math.max(1, Number(document.getElementById("ed-item-val").value) || 20),
    chance: Math.max(1, Math.min(100, Number(document.getElementById("ed-item-chance").value) || 35))
  });
  renderDropTableUI();
};

window.setEditorBrush = function(b) {
  window.editorBrush = b;
  const bar = document.getElementById("editor-toolbar");
  if (!bar) return;
  if (b === "mob") { const m = document.getElementById("char-spawn-modal"); if (m) m.style.display = "block"; }
  bar.querySelectorAll("button").forEach(el => {
    if (el.id && el.id.startsWith("br-")) {
      const isSelected = (el.id === "br-" + b);
      el.style.background = isSelected ? "#d4af37" : "#1c222b";
      el.style.color = isSelected ? "#111" : "#fff";
    }
  });

};

const mobBtnEl = document.getElementById("br-mob");
if (mobBtnEl) {
  mobBtnEl.onclick = function() { window.setEditorBrush("mob"); };
}

window.toggleEditorMode = function(state) {
  window.isEditorMode = state;
  const bar = document.getElementById("editor-toolbar");
  if (bar) bar.style.display = state ? "flex" : "none";
  if (state && typeof closeAllModals === "function") closeAllModals();
  if (typeof addChatLine === "function") {
    addChatLine("", state ? "🛠️ Режим редактора карты ВКЛЮЧЕН" : "Редактор карты закрыт", "#f1c40f");
  }
};

window.saveEditorMapToServer = function() {
  const payload = {
    spawn: window.HERO_SPAWN || { gx: 9, gy: 17 },
    walls: Array.from(window.customWalls || []),
    dropTable: window.serverDropTable || [],
    mobs: enemies.map(e => ({
      id: e.id, gx: e.spawnGx || e.gx, gy: e.spawnGy || e.gy,
      hp: e.maxHp, dmg: e.dmg || 4, xp: e.xp || 40, scale: e.scale || 1, mobName: e.mobName || "",
      isNpc: Boolean(e.isNpc), npcData: e.npcData || null
    })),
    items: worldItems.filter(i => !i.collected).map(i => ({ gx: i.gx, gy: i.gy, icon: i.icon, name: i.name, type: i.type, val: i.val }))
  };
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "saveMap", mapData: payload }));
    if (typeof addChatLine === "function") addChatLine("", "✅ Карта, персонажи и квесты сохранены!", "#2ecc71");
  }
};

window.handleEditorCanvasTap = function(e) {
  if (!window.isEditorMode || isUiOpen || e.target !== canvas) return;
  e.stopImmediatePropagation();
  const t = e.touches.item(0);
  const wx = (t.clientX - canvas.width / 2) / ZOOM + (hero.x + OX + TILE_SIZE / 2);
  const wy = (t.clientY - canvas.height / 2) / ZOOM + (hero.y + OY + TILE_SIZE / 2);
  const cgx = Math.floor(wx / TILE_SIZE);
  const cgy = Math.floor(wy / TILE_SIZE);
  if (cgx < 0 || cgx >= MAP_COLS || cgy < 0 || cgy >= MAP_ROWS) return;

  const key = cgx + "," + cgy;
  if (window.editorBrush === "move") {
    hero.gx = cgx; hero.gy = cgy;
    hero.x = cgx * TILE_SIZE; hero.y = cgy * TILE_SIZE;
    hero.targetGx = cgx; hero.targetGy = cgy;
    hero.nextGx = cgx; hero.nextGy = cgy;
    hero.path = new Array();
    hero.moving = false;
    hero.targetEnemy = null;
  } else if (window.editorBrush === "wall") {
    if (window.customWalls.has(key)) window.customWalls.delete(key);
    else window.customWalls.add(key);
  } else if (window.editorBrush === "mob") {
    window.pendingCharPos = { gx: cgx, gy: cgy }; window.confirmSpawnCharacter();
  } else if (window.editorBrush === "loot") {
    worldItems.push(Object.assign({ gx: cgx, gy: cgy, collected: false }, window.editorLootPreset));
  } else if (window.editorBrush === "spawn") {
    window.HERO_SPAWN = { gx: cgx, gy: cgy };
  } else if (window.editorBrush === "erase") {
    window.customWalls.delete(key);
    for (let i = enemies.length - 1; i >= 0; i--) { if (cgx === enemies[i].gx && cgy === enemies[i].gy) enemies.splice(i, 1); }
    for (let i = worldItems.length - 1; i >= 0; i--) {
      if (worldItems[i].gx === cgx && worldItems[i].gy === cgy) worldItems.splice(i, 1);
    }
  }
};

if (!window._editorTouchBound) {
  window._editorTouchBound = true;
  canvas.addEventListener("touchstart", function(e) {
    if (window.handleEditorCanvasTap) window.handleEditorCanvasTap(e);
  }, true);
}

if (!window._adminBtnWatcher) {
  window._adminBtnWatcher = setInterval(function() {
    if (document.getElementById("admin-open-btn")) return;
    const btns = Array.from(document.querySelectorAll("button"));
    const backBtn = btns.find(b => b.textContent && b.textContent.includes("Назад в меню"));
    if (!backBtn || !backBtn.parentElement) return;
    const ab = document.createElement("button");
    ab.id = "admin-open-btn";
    ab.type = "button";
    ab.innerText = "👑 Админ-панель (Редактор)";
    ab.style.cssText = "width:100%;padding:8px;margin-top:8px;background:linear-gradient(180deg,#8e44ad,#6c3483);border:1px solid #d4af37;border-radius:8px;color:#fff;font-size:13px;font-weight:bold;cursor:pointer;";
    ab.onclick = function() {
      if (localStorage.getItem("rpg_admin_unlocked") === "1") {
        toggleEditorMode(true);
      } else {
        const pin = prompt("Введите пин-код мастера (по умолчанию 1234):");
        if (pin === "1234") {
          localStorage.setItem("rpg_admin_unlocked", "1");
          toggleEditorMode(true);
        } else if (pin !== null) {
          alert("Неверный пин-код!");
        }
      }
    };
    backBtn.parentElement.insertBefore(ab, backBtn);
  }, 600);
}
