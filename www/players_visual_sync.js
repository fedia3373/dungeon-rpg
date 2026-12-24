"use strict";
(function() {
  if (window.__PLAYERS_VISUAL_SYNC_V1__) return;
  window.__PLAYERS_VISUAL_SYNC_V1__ = true;

  // 1. Плавное обновление координат и защита от скачков при приёме пакетов update / init
  setInterval(function() {
    if (typeof socket === "undefined" || !socket || socket._rpSmoothHooked) return;
    socket._rpSmoothHooked = true;
    socket.addEventListener("message", function(ev) {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "update" && msg.player && typeof remotePlayers !== "undefined") {
          const rp = remotePlayers.get(msg.player.id);
          if (rp) {
            if (typeof msg.player.x === "number") rp.srvX = msg.player.x;
            if (typeof msg.player.y === "number") rp.srvY = msg.player.y;
          }
        } else if (msg.type === "init" && Array.isArray(msg.players) && typeof remotePlayers !== "undefined") {
          msg.players.forEach(p => {
            const rp = remotePlayers.get(p.id);
            if (rp) { rp.srvX = p.x; rp.srvY = p.y; }
          });
        }
      } catch (e) {}
    });
  }, 250);

  // 2. Переопределяем drawAllRemotePlayers с плавным lerping, честной 4-кадровой атакой и слоями Paper-Doll
  window.drawAllRemotePlayers = function() {
    if (typeof remotePlayers === "undefined" || !(remotePlayers instanceof Map) || typeof ctx === "undefined") return;
    const curMap = window.currentMapId || "default";
    const now = Date.now();

    remotePlayers.forEach(rp => {
      if ((rp.mapId || "default") !== curMap) return;

      // Плавная доводка координат (без рывков по сети)
      const tx = (typeof rp.srvX === "number") ? rp.srvX : (Number(rp.x) || 0);
      const ty = (typeof rp.srvY === "number") ? rp.srvY : (Number(rp.y) || 0);
      if (typeof rp.x !== "number" || Math.abs(tx - rp.x) > 110 || Math.abs(ty - rp.y) > 110) {
        rp.x = tx;
        rp.y = ty;
      } else {
        const dx = tx - rp.x;
        const dy = ty - rp.y;
        rp.x = Math.abs(dx) < 0.8 ? tx : (rp.x + dx * 0.28);
        rp.y = Math.abs(dy) < 0.8 ? ty : (rp.y + dy * 0.28);
      }

      const isMovingVisual = Boolean(rp.moving) || (Math.abs(tx - rp.x) > 1.2) || (Math.abs(ty - rp.y) > 1.2);

      // Стабильный 4-кадровый цикл удара по таймеру (0 -> 1 -> 2 -> 3)
      if (rp.isAttacking && (!rp._atkAnimUntil || now > rp._atkAnimUntil)) {
        rp._atkAnimStart = now;
        rp._atkAnimUntil = now + 520;
      }
      const inAttack = Boolean(rp._atkAnimUntil && now < rp._atkAnimUntil);
      const atkFrame = inAttack ? Math.min(3, Math.floor((now - rp._atkAnimStart) / 130)) : 0;
      const walkFrame = Math.floor((now + (String(rp.id).charCodeAt(2) || 0) * 90) / (isMovingVisual ? 160 : 480)) % 4;

      if (typeof pvpTargetPlayerId !== "undefined" && pvpTargetPlayerId === rp.id) {
        ctx.save();
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = 3;
        ctx.strokeRect(OX + Math.round(rp.x / TILE_SIZE) * TILE_SIZE + 2, OY + Math.round(rp.y / TILE_SIZE) * TILE_SIZE + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.restore();
      }

      const renderProxy = {
        id: rp.id, heroClass:rp.heroClass, motionOwner:rp,
        isEnemy: false,
        isNpc: false,
        alive: (rp.hp === undefined || rp.hp > 0),
        gx: rp.gx || Math.round(rp.x / TILE_SIZE),
        gy: rp.gy || Math.round(rp.y / TILE_SIZE),
        x: rp.x,
        y: rp.y,
        targetGx: isMovingVisual ? (rp.gx + 1) : rp.gx,
        targetGy: rp.gy,
        dir: Number(rp.dir) || 0,
        lastFlip: Boolean(rp.lastFlip),
        moving: isMovingVisual && !inAttack,
        isAttacking: inAttack,
        frame: walkFrame,
        atkFrame: atkFrame,
        atkTimer: inAttack ? Math.floor(((now-rp._atkAnimStart)%130)/13) : 0,
        hp: rp.hp,
        maxHp: rp.maxHp,
        equip: rp.equip || null,
        path: []
      };

      if (typeof window.drawChar === "function") {
        window.drawChar(renderProxy);
      }

      // Ник, уровень и полоска HP над головой
      const tagX = rp.x + OX + TILE_SIZE / 2;
      const tagY = rp.y + OY - 118;
      const label = (rp.name || "Игрок") + " [" + (rp.level || 1) + "]";
      ctx.save();
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "rgba(0,0,0,0.85)";
      ctx.strokeText(label, tagX, tagY);
      ctx.fillStyle = "#54a0ff";
      ctx.fillText(label, tagX, tagY);
      if (typeof rp.hp === "number" && typeof rp.maxHp === "number" && rp.maxHp > 0) {
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(tagX - 21, tagY + 4, 42, 6);
        ctx.fillStyle = "#2ecc71";
        ctx.fillRect(tagX - 20, tagY + 5, 40 * Math.max(0, Math.min(1, rp.hp / rp.maxHp)), 4);
      }
      ctx.restore();
    });
  };
})();
