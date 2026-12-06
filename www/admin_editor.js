window.isEditorMode = false;
window.editorBrush = "move";
window.customWalls = new Set();

window.applyMapData = function(md) {
  if (!md) return;
  if (md.spawn && typeof md.spawn.gx === "number" && window.HERO_SPAWN) {
    window.HERO_SPAWN.gx = md.spawn.gx;
    window.HERO_SPAWN.gy = md.spawn.gy;
  }
  if (Array.isArray(md.walls)) window.customWalls = new Set(md.walls);
  if (Array.isArray(md.mobs) && Array.isArray(enemies)) {
    enemies.length = 0;
    md.mobs.forEach((m, idx) => {
      const en = createEnemy(m.id || (idx + 1), m.gx, m.gy, m.hp || 60);
      en.spawnGx = m.gx; en.spawnGy = m.gy;
      enemies.push(en);
    });
  }
  if (Array.isArray(md.items) && Array.isArray(worldItems)) {
    worldItems.length = 0;
    md.items.forEach(it => worldItems.push(Object.assign({ collected: false }, it)));
  }
};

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
edBar.style.cssText = "display:none;position:fixed;top:48px;left:50%;transform:translateX(-50%);background:rgba(15,20,28,0.95);border:1.5px solid #d4af37;border-radius:10px;padding:6px 8px;z-index:55;gap:5px;flex-wrap:wrap;justify-content:center;max-width:95vw;box-shadow:0 4px 16px rgba(0,0,0,0.7);";
edBar.innerHTML =
  '<button type="button" id="br-move" onclick="setEditorBrush(\'move\')" style="padding:5px 8px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-size:11px;font-weight:bold;">⚡ Переход</button>' +
  '<button type="button" id="br-wall" onclick="setEditorBrush(\'wall\')" style="padding:5px 8px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧱 Стена</button>' +
  '<button type="button" id="br-mob" onclick="setEditorBrush(\'mob\')" style="padding:5px 8px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">👹 Моб</button>' +
  '<button type="button" id="br-loot" onclick="setEditorBrush(\'loot\')" style="padding:5px 8px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧪 Лут</button>' +
  '<button type="button" id="br-spawn" onclick="setEditorBrush(\'spawn\')" style="padding:5px 8px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">⛩️ Алтарь</button>' +
  '<button type="button" id="br-erase" onclick="setEditorBrush(\'erase\')" style="padding:5px 8px;border-radius:6px;border:1px solid #485261;background:#1c222b;color:#fff;font-size:11px;">🧹 Ластик</button>' +
  '<button type="button" onclick="saveEditorMapToServer()" style="padding:5px 9px;border-radius:6px;border:none;background:#2ecc71;color:#fff;font-size:11px;font-weight:bold;">💾 Сохранить</button>' +
  '<button type="button" onclick="toggleEditorMode(false)" style="padding:5px 8px;border-radius:6px;border:none;background:#e74c3c;color:#fff;font-size:11px;font-weight:bold;">✖</button>';
document.body.appendChild(edBar);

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
    mobs: enemies.map(e => ({ id: e.id, gx: e.spawnGx || e.gx, gy: e.spawnGy || e.gy, hp: e.maxHp })),
    items: worldItems.filter(i => !i.collected).map(i => ({ gx: i.gx, gy: i.gy, icon: i.icon, name: i.name, type: i.type, val: i.val }))
  };
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "saveMap", mapData: payload }));
    if (typeof addChatLine === "function") addChatLine("", "✅ Карта, спавны и мобы сохранены!", "#2ecc71");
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
    const en = createEnemy(newId, cgx, cgy, 70);
    en.spawnGx = cgx; en.spawnGy = cgy;
    enemies.push(en);
  } else if (window.editorBrush === "loot") {
    const presets = [
      { icon: "🧪", name: "Зелье HP", type: "heal", val: 35 },
      { icon: "💰", name: "Золото", type: "gold", val: 50 },
      { icon: "🗡️", name: "Клинок", type: "atk", val: 10 }
    ];
    const p = presets[worldItems.length % presets.length];
    worldItems.push({ gx: cgx, gy: cgy, icon: p.icon, name: p.name, type: p.type, val: p.val, collected: false });
  } else if (window.editorBrush === "spawn") {
    window.HERO_SPAWN = { gx: cgx, gy: cgy };
  } else if (window.editorBrush === "erase") {
    window.customWalls.delete(key);
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].gx === cgx && enemies[i].gy === cgy) enemies.splice(i, 1);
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
