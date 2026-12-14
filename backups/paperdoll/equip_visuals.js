"use strict";
(function() {
  window._weaponSpriteCache = window._weaponSpriteCache || {};

  // Загрузка картинки оружия с автоматическим вырезанием белого и чёрного фона
  window.getCleanWeaponSprite = function(imgUrl) {
    if (!imgUrl) return null;
    if (window._weaponSpriteCache[imgUrl]) return window._weaponSpriteCache[imgUrl];

    const fullSrc = imgUrl.startsWith("http")
      ? imgUrl
      : ((typeof window.getItemServerBase === "function" ? window.getItemServerBase() : "http://127.0.0.1:8000") + imgUrl);

    const img = new Image();
    img.crossOrigin = "anonymous";
    const entry = { ready: false, canvas: null, img: img };
    window._weaponSpriteCache[imgUrl] = entry;

    img.onload = function() {
      const w = img.naturalWidth || 32;
      const h = img.naturalHeight || 32;
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, w, h);
      try {
        const idata = g.getImageData(0, 0, w, h);
        const d = idata.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gr = d[i + 1], b = d[i + 2];
          // Убираем тёмный/чёрный и почти белый фон по краям спрайта
          if ((r < 26 && gr < 26 && b < 26) || (r > 238 && gr > 238 && b > 238)) {
            d[i + 3] = 0;
          }
        }
        g.putImageData(idata, 0, 0);
      } catch (e) {}
      entry.canvas = c;
      entry.ready = true;
    };
    img.src = fullSrc;
    return entry;
  };

  const RARITY_GLOW = {
    rare: "#38bdf8",
    epic: "#c084fc",
    legendary: "#ffae00"
  };

  // Отрисовка оружия в руке героя (или удалённого игрока) с авто-расчётом по 8 направлениям и 4 кадрам удара
  window.drawEquippedWeaponLayer = function(c, isBehindPass) {
    if (!c || c.isEnemy || c.isNpc) return;
    const eq = (c === hero && hero && hero.equip) ? hero.equip : c.equip;
    const wpn = eq && eq.weapon;
    if (!wpn) return;

    const dir = Number(c.dir) || 0;
    const facingUp = (dir === 3 || dir === 4 || dir === 5);
    if (isBehindPass !== facingUp) return;

    // 1. Базовая точка кисти руки относительно ног героя (OX + c.x + 22, OY + c.y + 44)
    const dirAnchors = [
      { x: 11,  y: -18, baseDeg: -35, flipX: false }, // 0: вниз
      { x: -11, y: -18, baseDeg: -35, flipX: true  }, // 1: вниз-влево (зеркало)
      { x: -12, y: -19, baseDeg: -45, flipX: true  }, // 2: влево
      { x: -10, y: -22, baseDeg: -25, flipX: true  }, // 3: вверх-влево (за спиной)
      { x: 10,  y: -22, baseDeg: 25,  flipX: false }, // 4: вверх (за спиной)
      { x: 10,  y: -22, baseDeg: 25,  flipX: false }, // 5: вверх-вправо (за спиной)
      { x: 12,  y: -19, baseDeg: -45, flipX: false }, // 6: вправо
      { x: 11,  y: -18, baseDeg: -35, flipX: false }  // 7: вниз-вправо
    ];
    const anc = dirAnchors[dir] || dirAnchors[0];

    // Пользовательская подстройка из Базы вещей (1 раз на предмет)
    const uOffX = Number(wpn.visOffX) || 0;
    const uOffY = Number(wpn.visOffY) || 0;
    const uDeg  = Number(wpn.visAngle) || 0;
    const uScale = Math.max(0.4, Math.min(2.5, Number(wpn.visScale) || 1.0));

    // 2. Автоматическая дуга взмаха по 4 кадрам атаки (atkFrame: 0 -> 1 -> 2 -> 3)
    let swingDeg = 0;
    let thrustX = 0;
    let thrustY = 0;
    if (c.isAttacking || window._previewWeaponSwing) {
      const f = window._previewWeaponSwing ? (Math.floor(Date.now() / 160) % 4) : (Number(c.atkFrame) || 0);
      const swingTable = [
        { deg: -65, dx: -3, dy: -4 }, // Кадр 1: замах назад
        { deg: -15, dx: 2,  dy: -1 }, // Кадр 2: начало удара
        { deg: 62,  dx: 7,  dy: 3  }, // Кадр 3: пик удара (хит)
        { deg: 28,  dx: 4,  dy: 1  }  // Кадр 4: завершение взмаха
      ];
      const st = swingTable[f] || swingTable[0];
      swingDeg = st.deg;
      thrustX = st.dx;
      thrustY = st.dy;
    } else if (c.moving) {
      // Лёгкое покачивание оружия при беге
      const bob = Math.sin(Date.now() / 90);
      thrustY = bob * 1.5;
      swingDeg = bob * 5;
    }

    const px = c.x + OX + TILE_SIZE / 2 + anc.x + (anc.flipX ? -(uOffX + thrustX) : (uOffX + thrustX));
    const py = c.y + OY + TILE_SIZE + anc.y + uOffY + thrustY;
    const totalRad = ((anc.baseDeg + uDeg + swingDeg) * Math.PI) / 180;

    ctx.save();
    ctx.translate(px, py);
    if (anc.flipX) ctx.scale(-1, 1);
    ctx.rotate(totalRad);
    ctx.scale(uScale, uScale);

    // Подсветка по редкости вещи
    const glowColor = wpn.visGlow || RARITY_GLOW[wpn.rarity] || "";
    if (glowColor) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 8;
    }

    const spr = wpn.imgUrl ? window.getCleanWeaponSprite(wpn.imgUrl) : null;
    if (spr && spr.ready && spr.canvas) {
      const drawSz = 28;
      // Рукоять находится в левом нижнем углу картинки, клинок направлен вверх-вправо
      ctx.drawImage(spr.canvas, -4, -drawSz + 4, drawSz, drawSz);
    } else {
      ctx.font = "20px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(wpn.icon || "🗡️", 8, -8);
    }
    ctx.restore();
  };

  // Подключаем двупроходный рендер оружия (за спиной при движении вверх / поверх при движении вниз и вбок)
  if (typeof window.drawChar === "function" && !window.drawChar._weaponVisualsHooked) {
    const prevDrawCharWpn = window.drawChar;
    const wrappedDrawCharWpn = function(c) {
      window.drawEquippedWeaponLayer(c, true);  // Слой за спиной (если смотрит вверх)
      prevDrawCharWpn(c);
      window.drawEquippedWeaponLayer(c, false); // Слой в передней руке (остальные направления)
    };
    wrappedDrawCharWpn._weaponVisualsHooked = true;
    window.drawChar = wrappedDrawCharWpn;
  }

  // Передача надетого оружия в пакет state (чтобы другие игроки видели ваше оружие)
  if (!window._equipStateSyncBound) {
    window._equipStateSyncBound = true;
    const origSendEq = WebSocket.prototype.send;
    WebSocket.prototype.send = function(raw) {
      if (typeof raw === "string" && raw.includes('"type":"state"') && typeof hero !== "undefined" && hero && hero.equip) {
        try {
          const obj = JSON.parse(raw);
          if (obj && obj.type === "state" && obj.state) {
            obj.state.equip = { weapon: hero.equip.weapon || null };
            return origSendEq.call(this, JSON.stringify(obj));
          }
        } catch (e) {}
      }
      return origSendEq.apply(this, arguments);
    };
  }

  // === ВИЗУАЛЬНЫЙ НАСТРОЙЩИК ПОЗИЦИИ ОРУЖИЯ В РУКЕ (В БАЗЕ ВЕЩЕЙ) ===
  window.openWeaponPositionTuner = function(dbIdx) {
    const it = (window.gameItemsDb || [])[dbIdx];
    if (!it) return;
    // Если вещь не надета — временно надеваем её на героя для наглядного предпросмотра на карте
    if (typeof hero !== "undefined" && hero && hero.equip) {
      hero.equip.weapon = it;
      if (typeof window.recalcEquipStats === "function") window.recalcEquipStats();
    }

    document.getElementById("wpn-tuner-modal")?.remove();
    const box = document.createElement("div");
    box.id = "wpn-tuner-modal";
    box.style.cssText = "position:fixed;bottom:74px;left:50%;transform:translateX(-50%);width:92%;max-width:340px;background:rgba(15,20,28,0.96);border:2px solid #d4af37;border-radius:12px;padding:10px;z-index:99;color:#f0f6fc;font-size:11px;box-shadow:0 8px 25px rgba(0,0,0,0.9);";

    const ox = Number(it.visOffX) || 0;
    const oy = Number(it.visOffY) || 0;
    const ang = Number(it.visAngle) || 0;
    const sc = Number(it.visScale) || 1.0;

    box.innerHTML =
      "<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;'>" +
        "<b style='color:#ffe58f;'>🎯 Позиция в руке: " + it.name + "</b>" +
        "<label style='display:flex;align-items:center;gap:3px;color:#7dd3fc;'><input type='checkbox' onchange='window._previewWeaponSwing=this.checked'> ⚔️ Тест удара</label>" +
      "</div>" +
      "<div style='display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;'>" +
        "<label>Сдвиг X (<span id='wt-ox-v'>" + ox + "</span>):<input id='wt-ox' type='range' min='-20' max='20' value='" + ox + "' style='width:100%;'></label>" +
        "<label>Сдвиг Y (<span id='wt-oy-v'>" + oy + "</span>):<input id='wt-oy' type='range' min='-20' max='20' value='" + oy + "' style='width:100%;'></label>" +
        "<label>Угол (<span id='wt-ang-v'>" + ang + "°</span>):<input id='wt-ang' type='range' min='-180' max='180' value='" + ang + "' style='width:100%;'></label>" +
        "<label>Размер (<span id='wt-sc-v'>" + sc + "x</span>):<input id='wt-sc' type='range' min='0.5' max='2.2' step='0.1' value='" + sc + "' style='width:100%;'></label>" +
      "</div>" +
      "<div style='display:flex;gap:6px;'>" +
        "<button type='button' id='wt-save-btn' style='flex:2;padding:6px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;'>💾 Сохранить в Базу</button>" +
        "<button type='button' id='wt-close-btn' style='flex:1;padding:6px;background:#30363d;border:none;border-radius:6px;color:#fff;'>Закрыть</button>" +
      "</div>";
    document.body.appendChild(box);

    const updateLive = () => {
      it.visOffX = Number(document.getElementById("wt-ox").value);
      it.visOffY = Number(document.getElementById("wt-oy").value);
      it.visAngle = Number(document.getElementById("wt-ang").value);
      it.visScale = Number(document.getElementById("wt-sc").value);
      document.getElementById("wt-ox-v").innerText = it.visOffX;
      document.getElementById("wt-oy-v").innerText = it.visOffY;
      document.getElementById("wt-ang-v").innerText = it.visAngle + "°";
      document.getElementById("wt-sc-v").innerText = it.visScale + "x";
    };
    ["wt-ox", "wt-oy", "wt-ang", "wt-sc"].forEach(id => {
      document.getElementById(id).oninput = updateLive;
    });

    document.getElementById("wt-save-btn").onclick = function() {
      window._previewWeaponSwing = false;
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "saveItemsDb", items: window.gameItemsDb }));
      }
      box.remove();
      if (typeof addChatLine === "function") addChatLine("", "🎯 Позиция оружия «" + it.name + "» сохранена!", "#2ecc71");
    };
    document.getElementById("wt-close-btn").onclick = function() {
      window._previewWeaponSwing = false;
      box.remove();
    };
  };

  // Добавляем кнопку "🎯" напротив каждого оружия в списке Базы вещей
  if (typeof window.renderGameItemsDbList === "function" && !window.renderGameItemsDbList._tunerHooked) {
    const origRenderDb = window.renderGameItemsDbList;
    const hookedRenderDb = function() {
      origRenderDb();
      const box = document.getElementById("db-items-list-box");
      if (!box || !Array.isArray(window.gameItemsDb)) return;
      const rows = Array.from(box.children);
      rows.forEach((row, idx) => {
        const it = window.gameItemsDb[idx];
        if (it && it.slot === "weapon" && !row.querySelector(".wpn-tune-btn")) {
          const btnWrap = row.lastElementChild;
          if (btnWrap) {
            const tb = document.createElement("button");
            tb.type = "button";
            tb.className = "wpn-tune-btn";
            tb.innerText = "🎯";
            tb.title = "Настроить позицию в руке";
            tb.style.cssText = "padding:3px 6px;background:#0284c7;border:none;border-radius:4px;color:#fff;font-size:10px;";
            tb.onclick = function() {
              document.getElementById("items-db-modal").style.display = "none";
              window.openWeaponPositionTuner(idx);
            };
            btnWrap.insertBefore(tb, btnWrap.firstChild);
          }
        }
      });
    };
    hookedRenderDb._tunerHooked = true;
    window.renderGameItemsDbList = hookedRenderDb;
  }
})();

// === ГАРАНТИРОВАННОЕ ПОДКЛЮЧЕНИЕ КНОПКИ НАСТРОЙЩИКА В БАЗЕ ВЕЩЕЙ ПОСЛЕ ПАТЧА ===
(function() {
  setInterval(function() {
    const box = document.getElementById("db-items-list-box");
    if (!box || !Array.isArray(window.gameItemsDb)) return;
    const rows = Array.from(box.children);
    rows.forEach((row, idx) => {
      const it = window.gameItemsDb[idx];
      if (it && (it.slot === "weapon" || it.type === "equip") && !row.querySelector(".wpn-tune-btn")) {
        const btnWrap = row.lastElementChild;
        if (btnWrap) {
          const tb = document.createElement("button");
          tb.type = "button";
          tb.className = "wpn-tune-btn";
          tb.innerText = "🎯";
          tb.title = "Настроить позицию в руке";
          tb.style.cssText = "padding:3px 6px;background:#0284c7;border:none;border-radius:4px;color:#fff;font-size:10px;";
          tb.onclick = function() {
            document.getElementById("items-db-modal").style.display = "none";
            window.openWeaponPositionTuner(idx);
          };
          btnWrap.insertBefore(tb, btnWrap.firstChild);
        }
      }
    });
  }, 400);
})();
