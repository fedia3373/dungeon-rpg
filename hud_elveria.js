"use strict";
(function() {
  if (window.__ELVERIA_HUD_V1__) return;
  window.__ELVERIA_HUD_V1__ = true;

  const SVG_ICONS = {
    hpPot: '<svg viewBox="0 0 32 32" width="26" height="26"><rect x="13" y="4" width="6" height="4" rx="1" fill="#d4af37"/><rect x="12" y="8" width="8" height="3" fill="#8b949e"/><path d="M10 12 L22 12 L25 22 Q25 28 16 28 Q7 28 7 22 Z" fill="#dc2626" stroke="#fca5a5" stroke-width="1.5"/><ellipse cx="13" cy="18" rx="2" ry="4" fill="rgba(255,255,255,0.4)"/></svg>',
    slash: '<svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="4" fill="#7c2d12"/><path d="M6 26 Q14 10 27 5 Q22 18 10 27 Z" fill="#f97316"/><path d="M9 24 Q16 12 25 7 Q20 16 12 24 Z" fill="#fde047"/></svg>',
    whirl: '<svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="4" fill="#1e3a8a"/><path d="M16 4 L19 14 L28 16 L19 19 L16 28 L13 19 L4 16 L13 14 Z" fill="#38bdf8"/><circle cx="16" cy="16" r="4" fill="#e0f2fe"/></svg>',
    shield: '<svg viewBox="0 0 32 32" width="26" height="26"><rect width="32" height="32" rx="4" fill="#14532d"/><path d="M16 4 L26 8 V16 C26 22 21 26 16 28 C11 26 6 22 6 16 V8 Z" fill="#22c55e" stroke="#bbf7d0" stroke-width="1.5"/><path d="M14 10 H18 V14 H22 V18 H18 V22 H14 V18 H10 V14 H14 Z" fill="#ffffff"/></svg>',
    bag: '<svg viewBox="0 0 32 32" width="24" height="24"><path d="M11 9 Q16 4 21 9 L25 14 V25 Q25 28 21 28 H11 Q7 28 7 25 V14 Z" fill="#92400e" stroke="#f59e0b" stroke-width="1.5"/><rect x="13" y="15" width="6" height="5" rx="1" fill="#fbbf24"/></svg>',
    equip: '<svg viewBox="0 0 32 32" width="24" height="24"><path d="M16 4 L25 8 V16 C25 22 20 26 16 28 C12 26 7 22 7 16 V8 Z" fill="#334155" stroke="#d4af37" stroke-width="2"/><path d="M16 7 V24" stroke="#94a3b8" stroke-width="1.5"/></svg>',
    chat: '<svg viewBox="0 0 32 32" width="24" height="24"><path d="M5 7 H27 V21 H14 L8 26 V21 H5 Z" fill="#fde68a" stroke="#78350f" stroke-width="2"/><circle cx="11" cy="14" r="1.5" fill="#78350f"/><circle cx="16" cy="14" r="1.5" fill="#78350f"/><circle cx="21" cy="14" r="1.5" fill="#78350f"/></svg>',
    gear: '<svg viewBox="0 0 32 32" width="24" height="24"><circle cx="16" cy="16" r="6" fill="none" stroke="#fde68a" stroke-width="3"/><path d="M16 3 V7 M16 25 V29 M3 16 H7 M25 16 H29 M7 7 L10 10 M22 22 L25 25 M25 7 L22 10 M10 22 L7 25" stroke="#fde68a" stroke-width="3" stroke-linecap="round"/></svg>',
    heroPortrait: '<svg viewBox="0 0 64 64" width="100%" height="100%"><rect width="64" height="64" fill="#1e293b"/><circle cx="32" cy="36" r="16" fill="#fed7aa"/><path d="M15 30 Q18 12 32 12 Q46 12 49 30 Q43 22 32 24 Q21 22 15 30 Z" fill="#78350f"/><circle cx="26" cy="35" r="2.5" fill="#1e3a8a"/><circle cx="38" cy="35" r="2.5" fill="#1e3a8a"/><path d="M29 43 Q32 45 35 43" stroke="#9a3412" stroke-width="2" fill="none"/><path d="M16 58 Q32 48 48 58" fill="#1d4ed8"/></svg>'
  };

  document.getElementById("elveria-proto-css")?.remove();
  const st = document.createElement("style");
  st.id = "elveria-proto-css";
  st.innerHTML = `
    #status-bar { background: transparent !important; border: none !important; box-shadow: none !important; pointer-events: none !important; padding: 10px 12px !important; width: auto !important; gap: 10px !important; }
    #avatar-box { pointer-events: auto !important; width: 58px !important; height: 58px !important; border-radius: 50% !important; border: 3px solid #d4af37 !important; box-shadow: 0 0 0 2px #291d0e, 0 4px 12px rgba(0,0,0,0.85) !important; overflow: visible !important; background: #1a202c !important; }
    #avatar-inner-clip { width: 100%; height: 100%; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    #avatar-img { width: 100% !important; height: 100% !important; object-fit: cover !important; border-radius: 50% !important; }
    #level-badge { bottom: -3px !important; right: -3px !important; width: 22px !important; height: 22px !important; padding: 0 !important; border-radius: 50% !important; background: linear-gradient(180deg, #374151, #111827) !important; border: 2px solid #d4af37 !important; color: #ffe58f !important; font-size: 11px !important; display: flex !important; align-items: center !important; justify-content: center !important; box-shadow: 0 2px 5px rgba(0,0,0,0.9) !important; }
    #stats-info { min-width: 155px !important; gap: 5px !important; }
    #hero-title { font-size: 12px !important; color: #ffe58f !important; text-shadow: 1px 1px 2px #000, -1px -1px 2px #000 !important; margin-bottom: 1px !important; }
    #hp-container, #xp-container { height: 16px !important; border: 2px solid #d4af37 !important; border-radius: 5px !important; background: #14181f !important; box-shadow: 0 2px 6px rgba(0,0,0,0.85), inset 0 1px 3px rgba(0,0,0,0.9) !important; }
    #hp-fill { background: linear-gradient(180deg, #ef4444 0%, #b91c1c 60%, #7f1d1d 100%) !important; }
    #xp-fill { background: linear-gradient(180deg, #3b82f6 0%, #1d4ed8 60%, #1e3a8a 100%) !important; }
    #hp-text, #xp-text { font-size: 10px !important; font-weight: bold !important; text-shadow: 1px 1px 1px #000, -1px -1px 1px #000 !important; }
    #bottom-bar { background: transparent !important; border: none !important; box-shadow: none !important; pointer-events: none !important; height: auto !important; padding: 8px 10px !important; align-items: flex-end !important; }
    #bottom-bar > * { pointer-events: auto !important; }
    .proto-corner-btn { width: 48px !important; height: 48px !important; padding: 0 !important; border-radius: 10px !important; border: 2.5px solid #d4af37 !important; background: linear-gradient(180deg, #2d3748 0%, #1a202c 100%) !important; box-shadow: 0 0 0 2px #1c1409, 0 4px 12px rgba(0,0,0,0.85) !important; display: flex !important; align-items: center !important; justify-content: center !important; flex-shrink: 0 !important; }
    .proto-corner-btn:active { transform: scale(0.93) !important; }
    #proto-hotbar-rack { display: flex !important; align-items: center !important; gap: 4px !important; padding: 4px !important; background: linear-gradient(180deg, #2c2216 0%, #17120c 100%) !important; border: 2.5px solid #d4af37 !important; border-radius: 10px !important; box-shadow: 0 0 0 2px #120d07, 0 6px 16px rgba(0,0,0,0.9) !important; }
    .proto-slot { position: relative !important; width: 42px !important; height: 42px !important; padding: 0 !important; border-radius: 6px !important; border: 1.5px solid #6b532e !important; background: radial-gradient(circle, #1f2630 0%, #0f1318 100%) !important; box-shadow: inset 0 2px 5px rgba(0,0,0,0.85) !important; display: flex !important; align-items: center !important; justify-content: center !important; color: #ffe58f !important; cursor: pointer !important; }
    .proto-slot:active { transform: scale(0.93) !important; }
    .proto-slot-badge { position: absolute; bottom: 1px; right: 3px; font-size: 10px; font-weight: bold; color: #fff; text-shadow: 1px 1px 1px #000; }
    #online-chat-box { bottom: 66px !important; left: 10px !important; }
    #rpg-minimap-canvas { top: 10px !important; right: 10px !important; border: 2.5px solid #d4af37 !important; box-shadow: 0 0 0 2px #1c1409, 0 4px 14px rgba(0,0,0,0.9) !important; }
  `;
  document.head.appendChild(st);
  function enhanceTopAvatar() {
    const avBox = document.getElementById("avatar-box");
    const badge = document.getElementById("level-badge");
    if (badge && typeof hero !== "undefined" && hero) {
      badge.innerHTML = '<span id="hero-lvl">' + (hero.level || 1) + '</span>';
    }
    if (avBox && !document.getElementById("avatar-inner-clip")) {
      const clip = document.createElement("div");
      clip.id = "avatar-inner-clip";
      const img = document.getElementById("avatar-img");
      const ph = document.getElementById("avatar-placeholder");
      if (ph) { ph.innerHTML = SVG_ICONS.heroPortrait; ph.style.width = "100%"; ph.style.height = "100%"; }
      if (img) clip.appendChild(img);
      if (ph) clip.appendChild(ph);
      avBox.insertBefore(clip, avBox.firstChild);
    }
  }

  function enhanceMinimapCornerBtn() {
    const mm = document.getElementById("rpg-minimap-canvas");
    if (!mm) return;
    let btn = document.getElementById("proto-mm-toggle-btn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "proto-mm-toggle-btn";
      btn.type = "button";
      btn.style.cssText = "position:fixed;top:8px;right:8px;width:20px;height:20px;padding:0;background:#1f2937;border:1.5px solid #d4af37;border-radius:4px;color:#ffe58f;font-size:13px;font-weight:bold;line-height:1;z-index:101;display:flex;align-items:center;justify-content:center;cursor:pointer;";
      btn.onclick = function() { if (typeof window.toggleMinimapVisibility === "function") window.toggleMinimapVisibility(); };
      document.body.appendChild(btn);
    }
    btn.innerText = window._minimapHidden ? "+" : "−";
  }

  window.renderElveriaHotbar = function() {
    enhanceTopAvatar();
    enhanceMinimapCornerBtn();
    const bar = document.getElementById("bottom-bar");
    if (!bar) return;
    Array.from(bar.children).forEach(ch => {
      if (ch.id !== "proto-chat-btn" && ch.id !== "proto-hotbar-rack" && ch.id !== "proto-menu-btn") ch.style.display = "none";
    });
    let chatBtn = document.getElementById("proto-chat-btn");
    if (!chatBtn) {
      chatBtn = document.createElement("button");
      chatBtn.id = "proto-chat-btn"; chatBtn.type = "button"; chatBtn.className = "proto-corner-btn"; chatBtn.innerHTML = SVG_ICONS.chat;
      chatBtn.onclick = function() { const oldChat = document.getElementById("btn-chat-nav"); if (oldChat) oldChat.click(); };
      bar.appendChild(chatBtn);
    }
    let rack = document.getElementById("proto-hotbar-rack");
    if (!rack) { rack = document.createElement("div"); rack.id = "proto-hotbar-rack"; bar.appendChild(rack); }
    const now = Date.now(), cds = window._skillCooldowns || {};
    const potionsCount = (typeof hero !== "undefined" && hero && Array.isArray(hero.bag)) ? hero.bag.filter(it => it && it.type === "heal").length : 0;
    const slots = [
      { id: "s4", icon: SVG_ICONS.hpPot, badge: String(potionsCount), action: () => window.useHeroSkill && window.useHeroSkill("s4") },
      { id: "s1", icon: SVG_ICONS.slash, badge: "", action: () => window.useHeroSkill && window.useHeroSkill("s1") },
      { id: "s2", icon: SVG_ICONS.whirl, badge: "", action: () => window.useHeroSkill && window.useHeroSkill("s2") },
      { id: "s3", icon: SVG_ICONS.shield, badge: "", action: () => window.useHeroSkill && window.useHeroSkill("s3") },
      ...["s5","s6"].map(id=>({id,action:()=>window.useHeroSkill(id)})),
      { id: "bag", icon: SVG_ICONS.bag, badge: "", action: () => typeof openModal === "function" && openModal("bag-modal") },
      { id: "eq", icon: SVG_ICONS.equip, badge: "", action: () => window.openSafeEquipModal ? window.openSafeEquipModal() : (typeof openModal === "function" && openModal("equip-modal")) }
    ];
    while(rack.children.length>slots.length)rack.lastChild.remove();
    slots.forEach((sl,i) => {
      const b = rack.children[i]||document.createElement("button");
      b.style.opacity="1";
      b.type = "button"; b.className = "proto-slot";
      const cdLeft = cds[sl.id] ? Math.max(0, (cds[sl.id] - now) / 1000) : 0;
      if (cdLeft > 0) { b.style.opacity = "0.6"; b.innerHTML = "<span style='font-size:11px;font-weight:bold;color:#ffae00;'>" + cdLeft.toFixed(1) + "с</span>"; }
      else { b.innerHTML = (window.skillTile?.(sl.id,b)||sl.icon) + (sl.badge ? "<span class='proto-slot-badge'>" + sl.badge + "</span>" : ""); }
      b.onclick = sl.action;
      if(!b.parentNode)rack.appendChild(b);
    });
    let menuBtn = document.getElementById("proto-menu-btn");
    if (!menuBtn) {
      menuBtn = document.createElement("button");
      menuBtn.id = "proto-menu-btn"; menuBtn.type = "button"; menuBtn.className = "proto-corner-btn"; menuBtn.innerHTML = SVG_ICONS.gear;
      menuBtn.onclick = function() { if (typeof openModal === "function") openModal("main-menu-modal"); };
      bar.appendChild(menuBtn);
    }
  };
  setInterval(window.renderElveriaHotbar, 250);
  setTimeout(window.renderElveriaHotbar, 100);
})();
