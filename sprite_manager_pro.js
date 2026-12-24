"use strict";
(function() {
  if (window.__SPRITE_MANAGER_PRO_V1__) return;
  window.__SPRITE_MANAGER_PRO_V1__ = true;

  window.customMobSkinsDb = window.customMobSkinsDb || [];
  window._mobSkinCanvasCache = window._mobSkinCanvasCache || {};
  window.selectedMobSkinId = window.selectedMobSkinId || "";

  // 1. Встроенные пиксель-арт образы существ (готовы к работе без загрузки файлов)
  const BUILTIN_SKINS = [
    { id: "builtin:wolf", name: "Лесной Волк", role: "enemy", draw: (g, f) => {
      const bob = (f % 2 === 1) ? -2 : 0;
      g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.ellipse(32, 58, 18, 6, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = "#525866"; g.fillRect(16, 36 + bob, 32, 16); // тело
      g.fillStyle = "#3c414d"; g.fillRect(18, 50, 5, 10 - bob); g.fillRect(40, 50, 5, 10 + bob); // лапы
      g.fillStyle = "#6c7385"; g.fillRect(38, 26 + bob, 16, 15); // голова
      g.fillStyle = "#3c414d"; g.fillRect(40, 20 + bob, 4, 6); g.fillRect(48, 20 + bob, 4, 6); // уши
      g.fillStyle = "#ef4444"; g.fillRect(49, 31 + bob, 3, 3); // глаз
      g.fillStyle = "#e2e8f0"; g.fillRect(51, 38 + bob, 4, 3); // клык
    }},
    { id: "builtin:skeleton", name: "Скелет-воин", role: "enemy", draw: (g, f) => {
      const bob = (f % 2 === 1) ? -2 : 0;
      g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.ellipse(32, 58, 14, 5, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = "#e2e8f0"; g.fillRect(24, 14 + bob, 16, 15); // череп
      g.fillStyle = "#0f172a"; g.fillRect(27, 19 + bob, 3, 4); g.fillRect(34, 19 + bob, 3, 4); // глазницы
      g.fillStyle = "#cbd5e1"; g.fillRect(25, 30 + bob, 14, 16); // рёбра
      g.fillStyle = "#64748b"; g.fillRect(27, 34 + bob, 10, 2); g.fillRect(27, 39 + bob, 10, 2);
      g.fillStyle = "#e2e8f0"; g.fillRect(26, 46, 4, 13 - bob); g.fillRect(34, 46, 4, 13 + bob); // ноги
      g.fillStyle = "#94a3b8"; g.fillRect(44, 18 + bob, 4, 28); g.fillStyle = "#d97706"; g.fillRect(41, 38 + bob, 10, 3); // меч
    }},
    { id: "builtin:elemental", name: "Огненный дух", role: "enemy", draw: (g, f) => {
      const bob = Math.round(Math.sin(f * 1.5) * 3);
      g.fillStyle = "rgba(249,115,22,0.28)"; g.beginPath(); g.ellipse(32, 58, 16, 6, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = "#dc2626"; g.beginPath(); g.arc(32, 34 + bob, 17, 0, Math.PI*2); g.fill();
      g.fillStyle = "#f97316"; g.beginPath(); g.arc(32, 32 + bob, 13, 0, Math.PI*2); g.fill();
      g.fillStyle = "#fde047"; g.beginPath(); g.arc(32, 30 + bob, 8, 0, Math.PI*2); g.fill();
      g.fillStyle = "#ffffff"; g.fillRect(26, 28 + bob, 4, 4); g.fillRect(34, 28 + bob, 4, 4);
    }},
    { id: "builtin:golem", name: "Каменный голем", role: "enemy", draw: (g, f) => {
      const bob = (f % 2 === 1) ? -1 : 0;
      g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.ellipse(32, 59, 20, 7, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = "#475569"; g.fillRect(16, 20 + bob, 32, 28); // торс
      g.fillStyle = "#64748b"; g.fillRect(22, 10 + bob, 20, 12); // голова
      g.fillStyle = "#38bdf8"; g.fillRect(26, 15 + bob, 12, 3); // рунический визор
      g.fillStyle = "#334155"; g.fillRect(10, 24 + bob, 6, 24); g.fillRect(48, 24 + bob, 6, 24); // руки
      g.fillStyle = "#334155"; g.fillRect(20, 48, 9, 12); g.fillRect(35, 48, 9, 12); // ноги
    }},
    { id: "builtin:merchant", name: "Купец в плаще", role: "npc", draw: (g, f) => {
      const bob = (f % 2 === 1) ? -1 : 0;
      g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.ellipse(32, 58, 15, 5, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = "#15803d"; g.fillRect(20, 26 + bob, 24, 30); // зелёный плащ
      g.fillStyle = "#fed7aa"; g.fillRect(24, 13 + bob, 16, 14); // лицо
      g.fillStyle = "#b45309"; g.fillRect(21, 9 + bob, 22, 6); // шляпа
      g.fillStyle = "#fbbf24"; g.fillRect(29, 32 + bob, 6, 6); // пряжка
    }},
    { id: "builtin:elder", name: "Старейшина", role: "npc", draw: (g, f) => {
      const bob = (f % 2 === 1) ? -1 : 0;
      g.fillStyle = "rgba(0,0,0,0.4)"; g.beginPath(); g.ellipse(32, 58, 15, 5, 0, 0, Math.PI*2); g.fill();
      g.fillStyle = "#1e3a8a"; g.fillRect(20, 26 + bob, 24, 30); // мантия
      g.fillStyle = "#fed7aa"; g.fillRect(24, 13 + bob, 16, 14); // голова
      g.fillStyle = "#f8fafc"; g.fillRect(25, 22 + bob, 14, 12); // седая борода
      g.fillStyle = "#d97706"; g.fillRect(46, 14 + bob, 3, 44); // посох
      g.fillStyle = "#38bdf8"; g.beginPath(); g.arc(47.5, 13 + bob, 4, 0, Math.PI*2); g.fill();
    }}
  ];
  window.BUILTIN_MOB_SKINS = BUILTIN_SKINS;

  // 2. Рендер кадра любого скина (встроенного или загруженного с очисткой фона)
  window.getMobSkinFrameCanvas = function(skinId, frameIdx) {
    if (!skinId) return null;
    const f = (Number(frameIdx) || 0) % 4;
    const cacheKey = skinId + "|" + f;
    if (window._mobSkinCanvasCache[cacheKey]) return window._mobSkinCanvasCache[cacheKey];

    if (skinId.startsWith("builtin:")) {
      const def = BUILTIN_SKINS.find(s => s.id === skinId);
      if (!def) return null;
      const c = document.createElement("canvas");
      c.width = 64; c.height = 64;
      const g = c.getContext("2d");
      g.imageSmoothingEnabled = false;
      def.draw(g, f);
      window._mobSkinCanvasCache[cacheKey] = c;
      return c;
    }

    const custom = (window.customMobSkinsDb || []).find(s => s && s.id === skinId);
    if (!custom || !custom.imgUrl) return null;
    if (!custom._imgObj) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      const base = (typeof window.getItemServerBase === "function") ? window.getItemServerBase() : location.origin;
      img.src = custom.imgUrl.startsWith("http") ? custom.imgUrl : (base + custom.imgUrl);
      custom._imgObj = img;
    }
    const img = custom._imgObj;
    if (!img.complete || img.naturalWidth === 0) return null;

    const cols = Math.max(1, Number(custom.cols) || 1);
    const fw = Math.floor(img.naturalWidth / cols);
    const fh = img.naturalHeight;
    const sx = (f % cols) * fw;

    const c = document.createElement("canvas");
    c.width = fw; c.height = fh;
    const g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(img, sx, 0, fw, fh, 0, 0, fw, fh);

    // Очистка фона (хромакей по заданному цвету или углу)
    const bgMode = custom.bgRemove || "none";
    if (bgMode !== "none") {
      try {
        const idata = g.getImageData(0, 0, fw, fh);
        const d = idata.data;
        let tr = 0, tg = 0, tb = 0;
        if (bgMode === "white") { tr = 255; tg = 255; tb = 255; }
        else if (bgMode === "corner") { tr = d[0]; tg = d[1]; tb = d[2]; }
        const tol = Number(custom.tolerance) || 32;
        for (let i = 0; i < d.length; i += 4) {
          if (Math.abs(d[i] - tr) <= tol && Math.abs(d[i + 1] - tg) <= tol && Math.abs(d[i + 2] - tb) <= tol) {
            d[i + 3] = 0;
          }
        }
        g.putImageData(idata, 0, 0);
      } catch (e) {}
    }

    window._mobSkinCanvasCache[cacheKey] = c;
    return c;
  };

  // 3. Отрисовка кастомного скина у мобов и NPC вместо стандартного спрайта героя
  const prevDrawCharForSkins = window.drawChar;
  window.drawChar = function(c) {
    if (c && (c.isEnemy || c.isNpc) && c.skinId && typeof ctx !== "undefined") {
      const fIdx = c.isAttacking ? (c.atkFrame || 0) : (c.frame || 0);
      const frameCv = window.getMobSkinFrameCanvas(c.skinId, fIdx);
      if (frameCv) {
        const customMeta = (window.customMobSkinsDb || []).find(s => s && s.id === c.skinId);
        const sMult = customMeta ? (Number(customMeta.scale) || 1) : 1;
        const w = frameCv.width * sMult;
        const h = frameCv.height * sMult;
        ctx.save();
        ctx.translate(c.x + OX + TILE_SIZE / 2, c.y + OY + TILE_SIZE);
        if (c.lastFlip) ctx.scale(-1, 1);
        if (c.isAttacking) ctx.translate(3, -2);
        ctx.drawImage(frameCv, -w / 2, -h, w, h);
        ctx.restore();

        if (c.isEnemy && !c.isNpc) {
          const bx = c.x + OX + TILE_SIZE / 2 - 20;
          const by = c.y + OY + TILE_SIZE - h - 10;
          ctx.fillStyle = "rgba(0,0,0,0.7)";
          ctx.fillRect(bx - 1, by - 1, 42, 7);
          ctx.fillStyle = c.isBoss ? "#ffae00" : "#e74c3c";
          ctx.fillRect(bx, by, 40 * Math.max(0, (c.hp / c.maxHp)), 5);
          if (c.mobName) {
            ctx.font = "bold 10px sans-serif";
            ctx.textAlign = "center";
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgba(0,0,0,0.9)";
            ctx.strokeText((c.isBoss ? "👑 " : "") + c.mobName, c.x + OX + TILE_SIZE / 2, by - 3);
            ctx.fillStyle = c.isBoss ? "#ffe58f" : "#ffccc7";
            ctx.fillText((c.isBoss ? "👑 " : "") + c.mobName, c.x + OX + TILE_SIZE / 2, by - 3);
          }
        } else if (c.isNpc) {
          const info = c.npcData || { questId: "q_" + c.id, name: "NPC", goalCount: 3 };
          const qid = info.questId || ("q_" + c.id);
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
          ctx.fillText((info.isMerchant ? "💰 " : "🧙 ") + (info.name || "NPC"), tx, ty);
          const st = window.activeQuests && window.activeQuests[qid];
          const locked = info.reqQuestId && (!window.activeQuests || !window.activeQuests[info.reqQuestId] || window.activeQuests[info.reqQuestId].status !== "completed");
          const mark = info.isMerchant ? "" : (locked ? "🔒" : ((st && st.status === "completed") ? "" : (st && st.status === "active" ? "?" : "!")));
          if (mark) {
            ctx.font = "bold 16px sans-serif";
            ctx.strokeText(mark, tx, ty - 14);
            ctx.fillStyle = (st && (st.progress || 0) >= (info.goalCount || 1)) ? "#2ecc71" : "#ffd700";
            ctx.fillText(mark, tx, ty - 14);
          }
          ctx.restore();
        }
        return;
      }
    }
    if (typeof prevDrawCharForSkins === "function") return prevDrawCharForSkins(c);
  };

  // 4. Передача skinId при спавне мобов/NPC, загрузке карты и синхронизации по сети
  const origSpawnAt = window.spawnConfiguredCharacterAt;
  window.spawnConfiguredCharacterAt = function(cgx, cgy) {
    if (typeof origSpawnAt === "function") origSpawnAt(cgx, cgy);
    if (window.selectedMobSkinId && Array.isArray(enemies) && enemies.length > 0) {
      enemies[enemies.length - 1].skinId = window.selectedMobSkinId;
    }
  };

  const origApplyMapSkins = window.applyMapData;
  window.applyMapData = function(md) {
    if (typeof origApplyMapSkins === "function") origApplyMapSkins(md);
    if (md && Array.isArray(md.mobs) && Array.isArray(enemies)) {
      md.mobs.forEach((m, i) => {
        if (m && m.skinId && enemies[i]) enemies[i].skinId = m.skinId;
      });
    }
  };

  // Гарантируем сохранение skinId в saveEditorMapToServer и приём из mobsSync
  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._mobSkinsNetHooked) {
      socket._mobSkinsNetHooked = true;
      const origSend = socket.send.bind(socket);
      socket.send = function(raw) {
        if (typeof raw === "string" && raw.includes('"type":"saveMap"') && Array.isArray(enemies)) {
          try {
            const obj = JSON.parse(raw);
            if (obj && obj.mapData && Array.isArray(obj.mapData.mobs)) {
              obj.mapData.mobs.forEach((m, idx) => {
                const local = enemies.find(e => e && e.id === m.id) || enemies[idx];
                if (local && local.skinId) m.skinId = local.skinId;
              });
              return origSend(JSON.stringify(obj));
            }
          } catch (e) {}
        }
        return origSend(raw);
      };

      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "mobsSync" && Array.isArray(msg.mobs) && Array.isArray(enemies)) {
            msg.mobs.forEach(sm => {
              if (sm && sm.skinId) {
                const loc = enemies.find(e => e && e.id === sm.id);
                if (loc) loc.skinId = sm.skinId;
              }
            });
          } else if (msg.type === "mobSkinsSync" && Array.isArray(msg.skins)) {
            window.customMobSkinsDb = msg.skins;
            window._mobSkinCanvasCache = {};
            if (typeof window.renderMobSkinsGallery === "function") window.renderMobSkinsGallery();
          }
        } catch (e) {}
      });
    }
  }, 300);

  function mountSpriteManagerModal() {
    if (document.getElementById("sprite-manager-modal")) return;
    const m = document.createElement("div");
    m.id = "sprite-manager-modal";
    m.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:360px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:63;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.92);";
    m.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">
        <span style="font-weight:bold;color:#ffe58f;font-size:12px;">👾 Менеджер спрайтов мобов и NPC</span>
        <button type="button" onclick="document.getElementById('sprite-manager-modal').style.display='none'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:7px;">
        <button type="button" id="sm-tab-gal" onclick="window.switchSpriteMgrTab('gal')" style="padding:5px;border-radius:6px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:10px;">🎭 Галерея скинов</button>
        <button type="button" id="sm-tab-up" onclick="window.switchSpriteMgrTab('up')" style="padding:5px;border-radius:6px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">📤 Загрузить + Фон</button>
      </div>
      <div id="sm-pane-gal" style="display:flex;flex-direction:column;gap:5px;">
        <div id="sm-skins-grid" style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;max-height:210px;overflow-y:auto;background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;"></div>
        <button type="button" onclick="document.getElementById('sprite-manager-modal').style.display='none'" style="width:100%;padding:6px;background:#238636;border:none;border-radius:6px;color:#fff;font-weight:bold;">✅ Использовать выбранный скин</button>
      </div>
      <div id="sm-pane-up" style="display:none;flex-direction:column;gap:5px;">
        <input id="sm-new-name" type="text" placeholder="Название существа (напр. Гоблин)" style="width:100%;box-sizing:border-box;padding:5px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:5px;">
        <div style="display:flex;gap:4px;align-items:center;">
          <label style="flex:1;">Кадров в ряд: <input id="sm-new-cols" type="number" min="1" max="8" value="1" style="width:36px;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
          <label style="flex:1;">Масштаб: <input id="sm-new-scale" type="number" step="0.1" min="0.4" max="3" value="1.0" style="width:42px;padding:3px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;"></label>
        </div>
        <div style="display:flex;gap:4px;align-items:center;">
          <span>Убрать фон:</span>
          <select id="sm-new-bg" style="flex:1;padding:4px;background:#0d1117;border:1px solid #38bdf8;color:#7dd3fc;border-radius:4px;">
            <option value="corner">🪄 Авто (по углу картинки)</option>
            <option value="black">⬛ Чёрный фон</option>
            <option value="white">⬜ Белый фон</option>
            <option value="none">🚫 Не трогать (уже PNG)</option>
          </select>
        </div>
        <label style="display:block;text-align:center;padding:8px;background:#1f6feb;border-radius:6px;color:#fff;font-weight:bold;cursor:pointer;">
          📁 Выбрать картинку с телефона и сохранить
          <input type="file" accept="image/*" style="display:none;" onchange="window.uploadNewMobSkinFile(this)">
        </label>
      </div>
    `;
    document.body.appendChild(m);
  }
  window.switchSpriteMgrTab = function(tab) {
    document.getElementById("sm-pane-gal").style.display = tab === "gal" ? "flex" : "none";
    document.getElementById("sm-pane-up").style.display = tab === "up" ? "flex" : "none";
    const bG = document.getElementById("sm-tab-gal"), bU = document.getElementById("sm-tab-up");
    if (bG) { bG.style.background = tab === "gal" ? "#d4af37" : "#1c222b"; bG.style.color = tab === "gal" ? "#111" : "#fff"; }
    if (bU) { bU.style.background = tab === "up" ? "#d4af37" : "#1c222b"; bU.style.color = tab === "up" ? "#111" : "#fff"; }
  };

  window.openSpriteManagerModal = function() {
    mountSpriteManagerModal();
    if (typeof socket !== "undefined" && socket && socket.readyState === 1) socket.send(JSON.stringify({ type: "getMobSkins" }));
    window.switchSpriteMgrTab("gal");
    window.renderMobSkinsGallery();
    document.getElementById("sprite-manager-modal").style.display = "block";
  };

  window.renderMobSkinsGallery = function() {
    const grid = document.getElementById("sm-skins-grid");
    if (!grid) return;
    const all = [{ id: "", name: "Стандарт (Герой)" }, ...(window.BUILTIN_MOB_SKINS || []), ...(window.customMobSkinsDb || [])];
    grid.innerHTML = "";
    all.forEach(sk => {
      const active = (window.selectedMobSkinId || "") === sk.id;
      const card = document.createElement("div");
      card.style.cssText = "background:#161b22;border:1.5px solid " + (active ? "#2ecc71" : "#30363d") + ";border-radius:6px;padding:4px;display:flex;flex-direction:column;align-items:center;text-align:center;cursor:pointer;";
      const cv = document.createElement("canvas");
      cv.width = 48; cv.height = 48; cv.style.cssText = "width:44px;height:44px;image-rendering:pixelated;";
      const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
      if (!sk.id && typeof anims !== "undefined" && anims.idle && anims.idle[0] && anims.idle[0].complete) g.drawImage(anims.idle[0], 4, 0, 40, 48);
      else if (sk.id) { const fr = window.getMobSkinFrameCanvas(sk.id, 0); if (fr) g.drawImage(fr, 0, 0, 48, 48); }
      const lbl = document.createElement("div");
      lbl.style.cssText = "font-size:9px;color:#f0f6fc;margin-top:2px;line-height:1.1;"; lbl.innerText = sk.name;
      card.appendChild(cv); card.appendChild(lbl);
      card.onclick = function() {
        window.selectedMobSkinId = sk.id;
        window.renderMobSkinsGallery();
        if (typeof addChatLine === "function") addChatLine("", "👾 Выбран скин: " + sk.name, "#ffe58f");
      };
      grid.appendChild(card);
    });
  };

  window.uploadNewMobSkinFile = function(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const name = document.getElementById("sm-new-name")?.value.trim() || file.name.replace(/\.[^.]+$/, "");
    const cols = Math.max(1, Math.min(8, Number(document.getElementById("sm-new-cols")?.value) || 1));
    const scale = Math.max(0.4, Math.min(3, Number(document.getElementById("sm-new-scale")?.value) || 1));
    const bgRemove = document.getElementById("sm-new-bg")?.value || "corner";
    const reader = new FileReader();
    reader.onload = function(ev) {
      const safeFile = "mob_" + Date.now() + "_" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const newEntry = { id: "skin_" + Date.now(), name, imgUrl: "/mob_skins/" + safeFile, cols, scale, bgRemove, tolerance: 34 };
      window.customMobSkinsDb.push(newEntry);
      window.selectedMobSkinId = newEntry.id;
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "uploadMobSkin", fileName: safeFile, dataUrl: ev.target.result, skinMeta: newEntry }));
      }
      document.getElementById("sm-new-name").value = "";
      window.switchSpriteMgrTab("gal");
      window.renderMobSkinsGallery();
    };
    reader.readAsDataURL(file);
    input.value = "";
  };

  setInterval(function() {
    mountSpriteManagerModal();
    const grid = document.getElementById("dev-tiles-grid");
    if (grid && !document.getElementById("br-mob-skins")) {
      const btn = document.createElement("button");
      btn.id = "br-mob-skins"; btn.type = "button";
      btn.style.cssText = "padding:7px 4px;border-radius:8px;border:1px solid #c084fc;background:#241438;color:#e9d5ff;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;";
      btn.innerHTML = "<span style='font-size:15px;'>👾</span><span>Скины</span>";
      btn.onclick = window.openSpriteManagerModal;
      grid.appendChild(btn);
    }
  }, 400);
})();
