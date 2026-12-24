"use strict";
(function() {
  if (window.__RPG_AUDIO_V1__) return;
  window.__RPG_AUDIO_V1__ = true;

  const SFX_POOL = {};
  const POOL_SIZE = 4; // Количество одновременных копий одного звука
  let masterVolume = parseFloat(localStorage.getItem("rpg_audio_vol") || "0.7");

  // Инициализация пула для каждого звука
  function initPool(name, url) {
    if (!SFX_POOL[name]) SFX_POOL[name] = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const a = new Audio(url);
      a.volume = masterVolume;
      a.preload = "auto";
      SFX_POOL[name].push(a);
    }
  }

  // Воспроизведение с ротацией по пулу
  window.playSfx = function(name) {
    if (masterVolume <= 0) return;
    const pool = SFX_POOL[name];
    if (!pool || !pool.length) return;
    
    // Находим свободный или самый старый звук
    let target = pool.find(a => a.paused || a.ended) || pool[0];
    target.currentTime = 0;
    target.play().catch(() => {}); // Игнорируем ошибки автовоспроизведения
  };

  window.setMasterVolume = function(vol) {
    masterVolume = Math.max(0, Math.min(1, vol));
    localStorage.setItem("rpg_audio_vol", String(masterVolume));
    Object.values(SFX_POOL).flat().forEach(a => a.volume = masterVolume);
  };

  // --- Автоматическая привязка к бою (безопасный хук) ---
  setInterval(function() { if (typeof socket !== "undefined" && socket && !socket._audioBoundV2) { socket._audioBoundV2 = true; socket.addEventListener("message", function(ev) { try { const msg = JSON.parse(ev.data); if (msg.type === "combatText") { if (msg.text.includes("КРИТ")) playSfx("crit"); else if (msg.text.startsWith("-")) playSfx("hit"); else if (msg.text === "Уклонение!") playSfx("dodge"); } if (msg.type === "mobKilled") playSfx("kill"); if (msg.type === "levelUp" || (msg.text && msg.text.includes("LEVEL UP"))) playSfx("levelup"); } catch(e) {} }); } }, 400); if (false) {
    const origMsg = socket.onmessage.bind(socket);
    socket.onmessage = function(ev) {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "combatText") {
          if (msg.text.includes("КРИТ")) playSfx("crit");
          else if (msg.text.startsWith("-")) playSfx("hit");
          else if (msg.text === "Уклонение!") playSfx("dodge");
        }
        if (msg.type === "mobKilled") playSfx("kill");
        if (msg.type === "levelUp" || (msg.text && msg.text.includes("LEVEL UP"))) playSfx("levelup");
      } catch(e) {}
      return origMsg(ev);
    };
  }

  // Загрузка дефолтных звуков (можно заменить на свои файлы в папке sfx/)
  setTimeout(() => {
    initPool("hit", "sfx/hit.mp3");
    initPool("crit", "sfx/crit.mp3");
    initPool("kill", "sfx/kill.mp3");
    initPool("dodge", "sfx/dodge.mp3");
    initPool("levelup", "sfx/levelup.mp3");
    console.log("[AUDIO] Engine ready. Vol:", masterVolume);
  }, 500);

})();
