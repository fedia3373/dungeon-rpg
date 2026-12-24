"use strict";
(function() {
  window.HERO_CLASSES = {
    warrior: {
      id: "warrior",
      name: "Воин",
      icon: "⚔️",
      range: 1,
      bonusHp: 20,
      bonusDef: 2,
      bonusAtk: 0,
      desc: "Ближний бой (1 кл.) • +20 HP, +2 Защ."
    },
    mage: {
      id: "mage",
      name: "Маг",
      icon: "🔮",
      range: 4,
      bonusHp: 0,
      bonusDef: 0,
      bonusAtk: 4,
      desc: "Дальний бой (4 кл.) • +4 Сила магии"
    }
  };

  window.getHeroClassId = function() {
    const saved = localStorage.getItem("rpg_hero_class");
    return (saved === "mage") ? "mage" : "warrior";
  };

  window.getHeroClassData = function() {
    return window.HERO_CLASSES[window.getHeroClassId()] || window.HERO_CLASSES.warrior;
  };

  window.getHeroAttackRange = function() {
    return window.getHeroClassData().range || 1;
  };

  window.setHeroClass = function(clsId) {
    const clean = (clsId === "mage") ? "mage" : "warrior";
    localStorage.setItem("rpg_hero_class", clean);
    const portrait=document.getElementById("avatar-img");
    if(portrait)portrait.src=clean==="mage"?"assets/mage.png":"assets/avatar.png";
    if (typeof hero !== "undefined" && hero) {
      hero.heroClass = clean;
    }
    if (typeof window.recalcEquipStats === "function") window.recalcEquipStats();
    window.renderLoginClassSelector();
    const stBtn = document.getElementById("settings-class-toggle-btn");
    if (stBtn) {
      const cd = window.getHeroClassData();
      stBtn.innerText = cd.icon + " Класс: " + cd.name + " (Дальн. " + cd.range + " кл.)";
    }
  };

  // Добавляем бонусы класса в общий расчёт характеристик
  if (typeof window.getFullHeroCombatStats === "function" && !window.getFullHeroCombatStats._classWrapped) {
    const origStatsFn = window.getFullHeroCombatStats;
    const wrappedStatsFn = function() {
      const st = origStatsFn();
      const cd = window.getHeroClassData();
      st.totalAtk += (cd.bonusAtk || 0);
      st.totalDef += (cd.bonusDef || 0);
      st.totalMaxHp += (cd.bonusHp || 0);
      return st;
    };
    wrappedStatsFn._classWrapped = true;
    window.getFullHeroCombatStats = wrappedStatsFn;
  }

  // === МЕНЮ ВЫБОРА ПЕРСОНАЖА ПРИ ВХОДЕ ===
  window.renderLoginClassSelector = function() {
    const loginBox = document.querySelector("#login-modal .modal-box");
    if (!loginBox) return;

    let wrap = document.getElementById("login-class-selector");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "login-class-selector";
      wrap.style.cssText = "display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;text-align:center;";
      const enterBtn = document.getElementById("enter-game-btn");
      if (enterBtn) loginBox.insertBefore(wrap, enterBtn);
      else loginBox.appendChild(wrap);
    }

    const cur = window.getHeroClassId();
    wrap.innerHTML = ["warrior", "mage"].map(key => {
      const c = window.HERO_CLASSES[key];
      const active = (cur === key);
      return "<div onclick=\"window.setHeroClass('" + key + "')\" style=\"padding:7px 5px;border-radius:8px;border:1.5px solid " + (active ? "#2ecc71" : "#485261") + ";background:" + (active ? "rgba(46,204,113,0.16)" : "#10141a") + ";cursor:pointer;\">" +
        "<div style=\"font-size:20px;line-height:1.1;\">" + c.icon + "</div>" +
        "<div style=\"font-size:12px;font-weight:bold;color:" + (active ? "#7ee787" : "#ffe58f") + ";margin-top:2px;\">" + c.name + "</div>" +
        "<div style=\"font-size:9px;color:#9aa5b1;line-height:1.2;margin-top:2px;\">" + c.desc + "</div>" +
      "</div>";
    }).join("");
  };

  window.renderLoginClassSelector();

  // === МАГИЧЕСКИЕ СНАРЯДЫ ДЛЯ МАГА ===
  window.magicProjectiles = window.magicProjectiles || [];

  window.spawnMagicBolt = function(fromGx, fromGy, toGx, toGy) {
    window.magicProjectiles.push({
      sx: OX + fromGx * TILE_SIZE + TILE_SIZE / 2,
      sy: OY + fromGy * TILE_SIZE + TILE_SIZE / 2,
      ex: OX + toGx * TILE_SIZE + TILE_SIZE / 2,
      ey: OY + toGy * TILE_SIZE + TILE_SIZE / 2,
      t: 0
    });
  };

  // Отрисовка летящих магических снарядов поверх мира
  const origDrawCharForBolts = window.drawChar;
  window.drawChar = function(c) {
    origDrawCharForBolts(c);
    if (c === hero && Array.isArray(window.magicProjectiles) && window.magicProjectiles.length > 0 && typeof ctx !== "undefined") {
      for (let i = window.magicProjectiles.length - 1; i >= 0; i--) {
        const b = window.magicProjectiles[i];
        b.t += 0.14;
        if (b.t >= 1) {
          window.magicProjectiles.splice(i, 1);
          continue;
        }
        const px = b.sx + (b.ex - b.sx) * b.t;
        const py = b.sy + (b.ey - b.sy) * b.t - Math.sin(b.t * Math.PI) * 10;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 7, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(56, 189, 248, 0.35)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = "#e0f2fe";
        ctx.fill();
        ctx.restore();
      }
    }
  };

  // === ПЕРЕОПРЕДЕЛЕНИЕ updateHero С УЧЁТОМ ДАЛЬНОСТИ АТАКИ КЛАССА (1 ДЛЯ ВОИНА, 4 ДЛЯ МАГА) ===
  window.updateHero = function() {
    if (typeof hero === "undefined" || !hero) return;
    const atkRange = window.getHeroAttackRange();

    if (hero.atkCooldown > 0) hero.atkCooldown--;
    for (let i = 0; i < worldItems.length; i++) {
      const it = worldItems.at(i);
      if (!it.collected && it.gx === hero.gx && it.gy === hero.gy && hero.bag.length < 12) {
        it.collected = true;
        hero.bag.push(it);
      }
    }

    if (hero.isAttacking) {
      hero.atkTimer++;
      if (hero.atkTimer >= 10) {
        hero.atkTimer = 0;
        hero.atkFrame++;
        const trg = hero.targetEnemy;
        if (hero.atkFrame === 2 && trg && trg.alive && Math.max(Math.abs(hero.gx - trg.gx), Math.abs(hero.gy - trg.gy)) <= atkRange) {
          if (atkRange > 1) {
            window.spawnMagicBolt(hero.gx, hero.gy, trg.gx, trg.gy);
          }
          if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
            socket.send(JSON.stringify({ type: "hitMob", mobId: trg.id, dmg: heroDamage }));
          } else {
            trg.hp = Math.max(0, trg.hp - heroDamage);
            if (trg.hp <= 0) { trg.alive = false; hero.targetEnemy = null; }
          }
        }
        if (hero.atkFrame >= 4) {
          hero.isAttacking = false;
          hero.atkFrame = 0;
          hero.atkCooldown = 35;
        }
      }
      return;
    }

    if (hero.targetEnemy) {
      if (!hero.targetEnemy.alive) {
        hero.targetEnemy = null;
        hero.targetGx = hero.gx;
        hero.targetGy = hero.gy;
      } else {
        hero.targetGx = hero.targetEnemy.gx;
        hero.targetGy = hero.targetEnemy.gy;
      }
    }

    if (!hero.moving) {
      const trg = hero.targetEnemy;
      const distToTarget = trg ? Math.max(Math.abs(hero.gx - trg.gx), Math.abs(hero.gy - trg.gy)) : 99;
      if (trg && trg.alive && distToTarget <= atkRange) {
        // Останавливаемся и атакуем, как только подошли на дистанцию класса (1 для Воина, 4 для Мага)
        hero.targetGx = hero.gx;
        hero.targetGy = hero.gy;
        let hx = Math.sign(trg.gx - hero.gx);
        hero.dir = getDir(hx, Math.sign(trg.gy - hero.gy));
        if (hx < 0) hero.lastFlip = true; else if (hx > 0) hero.lastFlip = false;
        if (hero.atkCooldown === 0) {
          hero.isAttacking = true;
          hero.atkFrame = 0;
          hero.atkTimer = 0;
          return;
        }
      } else if (hero.gx !== hero.targetGx || hero.gy !== hero.targetGy) {
        let pHero = findPathAStar(hero.gx, hero.gy, hero.targetGx, hero.targetGy, null, Boolean(hero.targetEnemy));
        let sx = pHero.length > 0 ? Math.sign(pHero.at(0).x - hero.gx) : 0;
        let sy = pHero.length > 0 ? Math.sign(pHero.at(0).y - hero.gy) : 0;
        if (sx === 0 && sy === 0) { hero.targetGx = hero.gx; hero.targetGy = hero.gy; }
        let nx = hero.gx + sx;
        let ny = hero.gy + sy;
        if (isBlocked(nx, ny) || getEnemyAt(nx, ny, null)) {
          if (!hero.targetEnemy) {
            hero.targetGx = hero.gx;
            hero.targetGy = hero.gy;
          }
        } else {
          hero.nextGx = nx;
          hero.nextGy = ny;
          hero.dir = getDir(sx, sy);
          if (sx < 0) hero.lastFlip = true; else if (sx > 0) hero.lastFlip = false;
          hero.moving = true;
        }
      }
    }

    if (hero.moving) {
      let dx = hero.nextGx * TILE_SIZE - hero.x;
      let dy = hero.nextGy * TILE_SIZE - hero.y;
      if (Math.abs(dx) <= hero.speed && Math.abs(dy) <= hero.speed) {
        hero.x = hero.nextGx * TILE_SIZE;
        hero.y = hero.nextGy * TILE_SIZE;
        hero.gx = hero.nextGx;
        hero.gy = hero.nextGy;
        hero.moving = false;
        if (hero.gx === hero.targetGx && hero.gy === hero.targetGy) {
          hero.frame = 0;
          hero.animTimer = 0;
        }
      } else {
        hero.x += Math.sign(dx) * hero.speed;
        hero.y += Math.sign(dy) * hero.speed;
      }
    }

    hero.animTimer++;
    if (hero.animTimer >= (hero.moving ? 18 : 54)) {
      hero.frame = (hero.frame + 1) % 4;
      hero.animTimer = 0;
    }
  };

  // Расширяем дальность навыка s1 (Мощный удар / Магический разряд) для Мага до 4 клеток
  const origUseSkill = window.useHeroSkill;
  if (typeof origUseSkill === "function" && !origUseSkill._mageRangeWrapped) {
    const wrappedSkill = function(slotKey) {
      if (slotKey === "s1" && window.getHeroAttackRange() > 1 && typeof hero !== "undefined" && hero && Array.isArray(enemies)) {
        const rng = window.getHeroAttackRange();
        let trg = hero.targetEnemy;
        if (!trg || !trg.alive || Math.max(Math.abs(trg.gx - hero.gx), Math.abs(trg.gy - hero.gy)) > rng) {
          trg = enemies.find(e => e && e.alive && !e.isNpc && Math.max(Math.abs(e.gx - hero.gx), Math.abs(e.gy - hero.gy)) <= rng);
        }
        if (trg) {
          hero.targetEnemy = trg;
          window.spawnMagicBolt(hero.gx, hero.gy, trg.gx, trg.gy);
        }
      }
      return origUseSkill(slotKey);
    };
    wrappedSkill._mageRangeWrapped = true;
    window.useHeroSkill = wrappedSkill;
  }

  // Кнопка быстрого переключения класса в Настройках + автозагрузка classes_system.js в index.html
  setInterval(function() {
    window.renderLoginClassSelector();
    if (!document.getElementById("settings-class-toggle-btn")) {
      const btns = Array.from(document.querySelectorAll("button"));
      const backBtn = btns.find(b => b.textContent && b.textContent.includes("Назад в меню"));
      if (backBtn && backBtn.parentElement) {
        const cd = window.getHeroClassData();
        const cb = document.createElement("button");
        cb.id = "settings-class-toggle-btn";
        cb.type = "button";
        cb.innerText = cd.icon + " Класс: " + cd.name + " (Дальн. " + cd.range + " кл.)";
        cb.style.cssText = "width:100%;padding:8px;margin-top:8px;background:#1e293b;border:1px solid #38bdf8;border-radius:8px;color:#7dd3fc;font-size:13px;font-weight:bold;cursor:pointer;";
        cb.onclick = function() {
          const next = (window.getHeroClassId() === "warrior") ? "mage" : "warrior";
          window.setHeroClass(next);
          if (typeof addChatLine === "function") {
            const nd = window.getHeroClassData();
            addChatLine("", nd.icon + " Выбран класс: " + nd.name + " (дальность атаки: " + nd.range + " кл.)", "#38bdf8");
          }
        };
        backBtn.parentElement.insertBefore(cb, backBtn);
      }
    }
  }, 500);

  window.setHeroClass(window.getHeroClassId());
})();

// === УНИКАЛЬНЫЕ ЗАКЛИНАНИЯ МАГА (ОГНЕННЫЙ ШАР, ОКОВЫ, ЛЕЧЕНИЕ) ===
(function() {
  window.MAGE_SKILLS_CFG = {
    s1: { icon: "🔥", label: "Огонь", mult: 2.4, cd: 4.5, radius: 4 },
    s2: { icon: "⛓️", label: "Оковы", mult: 1.0, cd: 9, radius: 3 },
    s3: { icon: "💚", label: "Лечение", mult: 0.35, cd: 10, radius: 1 },
    s4: { icon: "🧪", label: "Зелье", mult: 1.0, cd: 4, radius: 1 }
  };

  // Подменяем конфиг нижней панели ТОЛЬКО когда выбран Маг; у Воина остаётся его родной конфиг
  if (typeof window.getActiveSkillsConfig === "function" && !window.getActiveSkillsConfig._mageSplitWrapped) {
    const origGetSkills = window.getActiveSkillsConfig;
    const splitSkillsCfg = function() {
      if (typeof window.getHeroClassId === "function" && window.getHeroClassId() === "mage") {
        return window.MAGE_SKILLS_CFG;
      }
      return origGetSkills();
    };
    splitSkillsCfg._mageSplitWrapped = true;
    window.getActiveSkillsConfig = splitSkillsCfg;
  }

  // Огненный шар (оранжево-красный снаряд) + отрисовка оков вокруг скованных мобов
  const origSpawnBolt = window.spawnMagicBolt;
  window.spawnMagicBolt = function(fromGx, fromGy, toGx, toGy, isFireball) {
    window.magicProjectiles = window.magicProjectiles || [];
    window.magicProjectiles.push({
      sx: OX + fromGx * TILE_SIZE + TILE_SIZE / 2,
      sy: OY + fromGy * TILE_SIZE + TILE_SIZE / 2,
      ex: OX + toGx * TILE_SIZE + TILE_SIZE / 2,
      ey: OY + toGy * TILE_SIZE + TILE_SIZE / 2,
      t: 0,
      fire: Boolean(isFireball)
    });
  };

  const prevDrawForMageEffects = window.drawChar;
  window.drawChar = function(c) {
    prevDrawForMageEffects(c);
    if (!c || typeof ctx === "undefined") return;

    // 1. Визуал магических оков у ног скованного моба
    if (c.isEnemy && !c.isNpc && c.alive && (c.rootedUntil || 0) > Date.now()) {
      const cx = c.x + OX + TILE_SIZE / 2;
      const cy = c.y + OY + TILE_SIZE * 0.85;
      ctx.save();
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 16, 8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Отрисовка огненных шаров (поверх обычных синих сфер)
    if (c === hero && Array.isArray(window.magicProjectiles)) {
      for (let i = 0; i < window.magicProjectiles.length; i++) {
        const b = window.magicProjectiles[i];
        if (!b.fire) continue;
        const px = b.sx + (b.ex - b.sx) * b.t;
        const py = b.sy + (b.ey - b.sy) * b.t - Math.sin(b.t * Math.PI) * 12;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 87, 34, 0.42)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffd54f";
        ctx.fill();
        ctx.restore();
      }
    }
  };

  // Реализация 3 заклинаний Мага; для Воина вызывается оригинальный useHeroSkill
  const prevUseHeroSkill = window.useHeroSkill;
  window.useHeroSkill = function(slotKey) {
    if (typeof window.getHeroClassId !== "function" || window.getHeroClassId() !== "mage") {
      return prevUseHeroSkill(slotKey);
    }
    if (typeof hero === "undefined" || !hero || hero.hp <= 0) return;
    const now = Date.now();
    window._skillCooldowns = window._skillCooldowns || { s1: 0, s2: 0, s3: 0, s4: 0 };
    if ((window._skillCooldowns[slotKey] || 0) > now) return;

    const st = typeof window.getFullHeroCombatStats === "function" ? window.getFullHeroCombatStats() : { totalAtk: heroDamage || 10 };

    if (slotKey === "s1") {
      // 🔥 ОГНЕННЫЙ ШАР (дистанция до 4 клеток)
      let trg = hero.targetEnemy;
      if (!trg || !trg.alive || trg.isNpc || Math.max(Math.abs(trg.gx - hero.gx), Math.abs(trg.gy - hero.gy)) > 4) {
        trg = Array.isArray(enemies) ? enemies.find(e => e && e.alive && !e.isNpc && Math.max(Math.abs(e.gx - hero.gx), Math.abs(e.gy - hero.gy)) <= 4) : null;
      }
      if (!trg) {
        if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "Нет цели в 4 кл.!", "#ff7b72", 0.95);
        return;
      }
      hero.targetEnemy = trg;
      hero.dir=getDir(Math.sign(trg.gx-hero.gx),Math.sign(trg.gy-hero.gy));
      hero.isAttacking = true;
      window._lastCombatAt = now;
      window._skillCooldowns.s1 = now + 4500;
      const dmg = Math.round(st.totalAtk * 2.4);
      window.spawnMagicBolt(hero.gx, hero.gy, trg.gx, trg.gy, true);
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "hitMob", mobId: trg.id, dmg: dmg, critChance: 100 }));
      }
      if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "🔥 Огненный шар!", "#ff7043", 1.15);
    } else if (slotKey === "s2") {
      // ⛓️ ОКОВЫ (обездвиживание врагов в радиусе 3 клеток на 3.5 сек)
      window._lastCombatAt = now;
      window._skillCooldowns.s2 = now + 9000;
      hero.isAttacking = true;
      if (Array.isArray(enemies)) {
        enemies.forEach(e => {
          if (e && e.alive && !e.isNpc && Math.max(Math.abs(e.gx - hero.gx), Math.abs(e.gy - hero.gy)) <= 3) {
            e.rootedUntil = now + 3500;
            e.moving = false;
            e.isAttacking = false;
          }
        });
      }
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "rootMobs", radius: 3, durationMs: 3500 }));
      }
      if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "⛓️ Магические оковы!", "#c084fc", 1.15);
    } else if (slotKey === "s3") {
      // 💚 ЛЕЧЕНИЕ (восстанавливает 35% от максимального HP)
      window._skillCooldowns.s3 = now + 10000;
      const healAmt = Math.max(15, Math.round(hero.maxHp * 0.35));
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) socket.send(JSON.stringify({ type: "healSelf" }));
      if (typeof updateStatusBar === "function") updateStatusBar();
      if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "💚 +" + healAmt + " HP", "#2ecc71", 1.2);
    } else if (slotKey === "s4") {
      return prevUseHeroSkill("s4");
    }

    if (typeof window.renderSkillsBottomBar === "function") window.renderSkillsBottomBar();
  };

  if (typeof window.renderSkillsBottomBar === "function") window.renderSkillsBottomBar();
})();

// === ДИНАМИЧЕСКАЯ ПОДСТАНОВКА НАСТРОЕК ЗАКЛИНАНИЙ МАГА ИЗ РЕДАКТОРА ===
(function() {
  if (window._dynamicMageSkillsV2) return;
  window._dynamicMageSkillsV2 = true;

  window.getMageSkillsConfig = function() {
    const def = {
      s1: { icon: "🔥", label: "Огонь", mult: 2.4, cd: 4.5, radius: 4 },
      s2: { icon: "⛓️", label: "Оковы", mult: 3.5, cd: 9, radius: 3 },
      s3: { icon: "💚", label: "Лечение", mult: 0.35, cd: 10, radius: 1 },
      s4: { icon: "🧪", label: "Зелье", mult: 1.0, cd: 4, radius: 1 }
    };
    let saved = null;
    if (window.activeSkillsConfig && window.activeSkillsConfig.mage) saved = window.activeSkillsConfig.mage;
    else {
      try {
        const raw = JSON.parse(localStorage.getItem("rpg_skills_cfg") || "null");
        if (raw && raw.mage) saved = raw.mage;
      } catch (e) {}
    }
    return Object.assign({}, def, saved || {});
  };

  const prevGetCfg = window.getActiveSkillsConfig;
  window.getActiveSkillsConfig = function() {
    if (typeof window.getHeroClassId === "function" && window.getHeroClassId() === "mage") {
      return window.getMageSkillsConfig();
    }
    return prevGetCfg();
  };

  const prevSkillHandler = window.useHeroSkill;
  window.useHeroSkill = function(slotKey) {
    if (typeof window.getHeroClassId !== "function" || window.getHeroClassId() !== "mage") {
      return prevSkillHandler(slotKey);
    }
    if (typeof hero === "undefined" || !hero || hero.hp <= 0) return;
    const now = Date.now();
    window._skillCooldowns = window._skillCooldowns || { s1: 0, s2: 0, s3: 0, s4: 0 };
    if ((window._skillCooldowns[slotKey] || 0) > now) return;

    const mCfg = window.getMageSkillsConfig();
    const st = typeof window.getFullHeroCombatStats === "function" ? window.getFullHeroCombatStats() : { totalAtk: heroDamage || 10 };

    if (slotKey === "s1") {
      const s1 = mCfg.s1 || { icon: "🔥", label: "Огонь", mult: 2.4, cd: 4.5, radius: 4 };
      const rng = Math.max(1, Number(s1.radius) || 4);
      let trg = hero.targetEnemy;
      if (!trg || !trg.alive || trg.isNpc || Math.max(Math.abs(trg.gx - hero.gx), Math.abs(trg.gy - hero.gy)) > rng) {
        trg = Array.isArray(enemies) ? enemies.find(e => e && e.alive && !e.isNpc && Math.max(Math.abs(e.gx - hero.gx), Math.abs(e.gy - hero.gy)) <= rng) : null;
      }
      if (!trg) {
        if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, "Нет цели в " + rng + " кл.!", "#ff7b72", 0.95);
        return;
      }
      hero.targetEnemy = trg;
      hero.dir=getDir(Math.sign(trg.gx-hero.gx),Math.sign(trg.gy-hero.gy));
      hero.isAttacking = true;
      window._lastCombatAt = now;
      window._skillCooldowns.s1 = now + (Number(s1.cd) || 4.5) * 1000;
      const dmg = Math.round(st.totalAtk * (Number(s1.mult) || 2.4));
      window.spawnMagicBolt(hero.gx, hero.gy, trg.gx, trg.gy, true);
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "hitMob", mobId: trg.id, dmg: dmg, critChance: 100 }));
      }
      if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, s1.icon + " " + s1.label + "!", "#ff7043", 1.15);
    } else if (slotKey === "s2") {
      const s2 = mCfg.s2 || { icon: "⛓️", label: "Оковы", mult: 3.5, cd: 9, radius: 3 };
      const rad = Math.max(1, Number(s2.radius) || 3);
      const durMs = Math.max(1000, Math.round((Number(s2.mult) || 3.5) * 1000));
      window._lastCombatAt = now;
      window._skillCooldowns.s2 = now + (Number(s2.cd) || 9) * 1000;
      hero.isAttacking = true;
      if (Array.isArray(enemies)) {
        enemies.forEach(e => {
          if (e && e.alive && !e.isNpc && Math.max(Math.abs(e.gx - hero.gx), Math.abs(e.gy - hero.gy)) <= rad) {
            e.rootedUntil = now + durMs;
            e.moving = false;
            e.isAttacking = false;
          }
        });
      }
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "rootMobs", radius: rad, durationMs: durMs }));
      }
      if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, s2.icon + " " + s2.label + "!", "#c084fc", 1.15);
    } else if (slotKey === "s3") {
      const s3 = mCfg.s3 || { icon: "💚", label: "Лечение", mult: 0.35, cd: 10, radius: 1 };
      window._skillCooldowns.s3 = now + (Number(s3.cd) || 10) * 1000;
      const pct = Math.max(0.05, Math.min(1.0, Number(s3.mult) || 0.35));
      const healAmt = Math.max(10, Math.round(hero.maxHp * pct));
      if(typeof socket!=="undefined"&&socket?.readyState===1)socket.send(JSON.stringify({type:"healSelf"}));else hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      if (typeof updateStatusBar === "function") updateStatusBar();
      if (typeof spawnFloatingText === "function") spawnFloatingText(hero.gx, hero.gy, s3.icon + " +" + healAmt + " HP", "#2ecc71", 1.2);
    } else if (slotKey === "s4") {
      return prevSkillHandler("s4");
    }

    if (typeof window.renderSkillsBottomBar === "function") window.renderSkillsBottomBar();
  };
})();
