window.isEditorMode = false;
window.editorBrush = "move";
window.customWalls = new Set();
window.editorMobPreset = { hp: 70, dmg: 4, xp: 40 };
window.editorLootPreset = { icon: "🧪", name: "Зелье HP", type: "heal", val: 35 };
window.serverDropTable = [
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
      en.dmg = m.dmg || 4; en.xp = m.xp || 40;
      enemies.push(en);
    });
  }
  if (Array.isArray(md.items) && Array.isArray(worldItems)) {
    worldItems.length = 0;
    md.items.forEach(it => worldItems.push(Object.assign({ collected: false }, it)));
  }
};

setInterval(function() {
  if (socket && !socket._dropHooked) {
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

const _origIsBlocked = isBlocked;
window.isBlocked = function(gx, gy) {
  if (window.customWalls.has(gx + "," + gy)) return true;
  return _origIsBlocked(gx, gy);
};

const _origStrokeRect = ctx.strokeRect.bind(ctx);
ctx.strokeRect = function(x, y, w, h) {
  if (!window.isEditorMode && ctx.strokeStyle === "rgba(255, 255, 255, 0.12)") return;
  return _origStrokeRect(x, y, w, h);
};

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
      _origStrokeRect(OX + gx * TILE_SIZE + 2, OY + gy * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
    });
    ctx.restore();
  }
};

const edBar = document.createElement("div");
edBar.id = "editor-toolbar";
edBar.style.cssText = "display:none;position:fixed;top:48px;left:50%;transform:translateX(-50%);background:rgba(15,20,28,0.95);border:1.5px solid #d4af37;border-radius:10px;padding:6px 8px;z-index:55;gap:4px;flex-wrap:wrap;justify-content:center;max-width:96vw;box-shadow:0 4px 16px rgba(0,0,0,0.7);";
edBar.innerHTML =
  '<button type="button" id="br-move" onclick="setEditorBrush(\'move\')" style="padding:5px 7px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-size:11px;font-weight:bold;">⚡ Переход</button>' +
  '<button type="button" id="br-wall" onclick="setEditorBrush(\'wall\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧱 Стена</button>' +
  '<button type="button" id="br-mob" onclick="setEditorBrush(\'mob\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">👹 Моб</button>' +
  '<button type="button" id="br-loot" onclick="setEditorBrush(\'loot\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧪 Лут</button>' +
  '<button type="button" id="br-spawn" onclick="setEditorBrush(\'spawn\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">⛩️ Алтарь</button>' +
  '<button type="button" id="br-erase" onclick="setEditorBrush(\'erase\')" style="padding:5px 7px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧹 Ластик</button>' +
  '<button type="button" onclick="openForgeModal()" style="padding:5px 7px;border-radius:6px;border:1px solid #9b59b6;background:#4a235a;color:#fff;font-size:11px;font-weight:bold;">⚒️ Мастерская</button>' +
  '<button type="button" onclick="saveEditorMapToServer()" style="padding:5px 8px;border-radius:6px;border:none;background:#2ecc71;color:#fff;font-size:11px;font-weight:bold;">💾 Сохранить</button>' +
  '<button type="button" onclick="toggleEditorMode(false)" style="padding:5px 7px;border-radius:6px;border:none;background:#e74c3c;color:#fff;font-size:11px;font-weight:bold;">✖</button>';
document.body.appendChild(edBar);

const forgeModal = document.createElement("div");
forgeModal.id = "forge-modal";
forgeModal.style.cssText = "display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(10,14,20,0.88);z-index:65;align-items:center;justify-content:center;";
forgeModal.innerHTML =
  '<div style="background:#161b22;border:1.5px solid #d4af37;border-radius:12px;padding:14px;width:90%;max-width:360px;max-height:88vh;overflow-y:auto;color:#f0f6fc;font-size:12px;">' +
    '<div style="font-size:15px;font-weight:bold;color:#ffe58f;text-align:center;margin-bottom:10px;">⚒️ Мастерская мобов и предметов</div>' +
    '<div style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;margin-bottom:10px;">' +
      '<div style="font-weight:bold;color:#ff7b72;margin-bottom:6px;">👹 Параметры кисти «Моб»</div>' +
      '<div style="display:flex;gap:6px;">' +
        '<label style="flex:1;">HP:<input id="ed-mob-hp" type="number" value="70" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
        '<label style="flex:1;">Урон:<input id="ed-mob-dmg" type="number" value="4" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
        '<label style="flex:1;">Опыт XP:<input id="ed-mob-xp" type="number" value="40" style="width:100%;box-sizing:border-box;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>' +
      '</div>' +
      '<button type="button" onclick="applyMobPreset()" style="margin-top:6px;width:100%;padding:6px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;">✅ Применить к кисти «👹 Моб»</button>' +
    '</div>' +
    '<div style="background:#0d1117;border:1px solid #30363d;border-radius:8px;padding:8px;margin-bottom:10px;">' +
      '<div style="font-weight:bold;color:#79c0ff;margin-bottom:6px;">🧪 Конструктор предмета и дропа</div>' +
      '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
        '<select id="ed-item-icon" style="padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="🗡️">🗡️</option><option value="🛡️">🛡️</option><option value="🧪">🧪</option>' +
          '<option value="💍">💍</option><option value="📜">📜</option><option value="💰">💰</option><option value="👑">👑</option>' +
        '</select>' +
        '<input id="ed-item-name" type="text" placeholder="Название" value="Зелье HP" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
        '<select id="ed-item-type" style="flex:1;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<option value="heal">Лечение (+HP)</option><option value="atk">Атака (+Урон)</option>' +
          '<option value="lvl">Уровень (+Ур.)</option><option value="gold">Золото (+Монеты)</option>' +
        '</select>' +
        '<input id="ed-item-val" type="number" value="35" title="Сила бонуса" style="width:55px;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
        '<input id="ed-item-chance" type="number" value="35" title="Шанс дропа %" style="width:50px;padding:4px;background:#161b22;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
      '</div>' +
      '<div style="display:flex;gap:5px;">' +
        '<button type="button" onclick="selectItemForBrush()" style="flex:1;padding:6px;background:#1f6feb;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;">🎯 В кисть «🧪 Лут»</button>' +
        '<button type="button" onclick="addItemToDropTable()" style="flex:1;padding:6px;background:#8957e5;border:none;border-radius:6px;color:#fff;font-size:11px;font-weight:bold;">➕ В дроп с мобов</button>' +
      '</div>' +
      '<div id="drop-table-list" style="margin-top:8px;font-size:11px;color:#c9d1d9;line-height:1.4;"></div>' +
    '</div>' +
    '<button type="button" onclick="closeForgeModal()" style="width:100%;padding:7px;background:#30363d;border:none;border-radius:6px;color:#fff;font-weight:bold;">Закрыть мастерскую</button>' +
  '</div>';
document.body.appendChild(forgeModal);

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
  document.getElementById("ed-mob-hp").value = window.editorMobPreset.hp;
  document.getElementById("ed-mob-dmg").value = window.editorMobPreset.dmg;
  document.getElementById("ed-mob-xp").value = window.editorMobPreset.xp;
  renderDropTableUI();
  forgeModal.style.display = "flex";
  isUiOpen = true;
};

window.closeForgeModal = function() {
  forgeModal.style.display = "none";
  isUiOpen = false;
};

window.applyMobPreset = function() {
  window.editorMobPreset = {
    hp: Math.max(10, Number(document.getElementById("ed-mob-hp").value) || 70),
    dmg: Math.max(1, Number(document.getElementById("ed-mob-dmg").value) || 4),
    xp: Math.max(5, Number(document.getElementById("ed-mob-xp").value) || 40)
  };
  setEditorBrush("mob");
  closeForgeModal();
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
  ["move", "wall", "mob", "loot", "spawn", "erase"].forEach(k => {
    const el = document.getElementById("br-" + k);
    if (el) {
      el.style.background = (k === b) ? "#d4af37" : "#1c222b";
      el.style.color = (k === b) ? "#111" : "#fff";
    }
  });
};

window.toggleEditorMode = function(state) {
  if (!state && window.isEditorMode && typeof saveEditorMapToServer === "function") saveEditorMapToServer();
  window.isEditorMode = state;
  edBar.style.display = state ? "flex" : "none";
  if (state && typeof closeAllModals === "function") closeAllModals();
  if (typeof addChatLine === "function") {
    addChatLine("", state ? "🛠️ Режим редактора карты ВКЛЮЧЕН" : "Редактор карты закрыт", "#f1c40f");
  }
};

window.saveEditorMapToServer = function() {
  const payload = {
    spawn: window.HERO_SPAWN || { gx: 9, gy: 17 },
    walls: Array.from(window.customWalls),
    dropTable: window.serverDropTable,
    mobs: enemies.map(e => ({ id: e.id, gx: e.spawnGx || e.gx, gy: e.spawnGy || e.gy, hp: e.maxHp, dmg: e.dmg || 4, xp: e.xp || 40 })),
    items: worldItems.filter(i => !i.collected).map(i => ({ gx: i.gx, gy: i.gy, icon: i.icon, name: i.name, type: i.type, val: i.val }))
  };
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "saveMap", mapData: payload }));
    if (typeof addChatLine === "function") addChatLine("", "✅ Карта, мобы и таблица дропа сохранены!", "#2ecc71");
  }
};

canvas.addEventListener("touchstart", function(e) {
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
    const newId = enemies.reduce((m, x) => Math.max(m, x.id), 0) + 1;
    const en = createEnemy(newId, cgx, cgy, window.editorMobPreset.hp);
    en.spawnGx = cgx; en.spawnGy = cgy;
    en.dmg = window.editorMobPreset.dmg;
    en.xp = window.editorMobPreset.xp;
    enemies.push(en);
  } else if (window.editorBrush === "loot") {
    worldItems.push(Object.assign({ gx: cgx, gy: cgy, collected: false }, window.editorLootPreset));
  } else if (window.editorBrush === "spawn") {
    window.HERO_SPAWN = { gx: cgx, gy: cgy };
  } else if (window.editorBrush === "erase") {
    window.customWalls.delete(key);
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (Math.abs(cgx - enemies[i].gx) <= 1 && (cgy === enemies[i].gy || cgy === enemies[i].gy - 1)) enemies.splice(i, 1);
    }
    for (let i = worldItems.length - 1; i >= 0; i--) {
      if (worldItems[i].gx === cgx && worldItems[i].gy === cgy) worldItems.splice(i, 1);
    }
  }
}, true);

setInterval(function() {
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
