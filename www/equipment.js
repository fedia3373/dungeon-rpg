const skinStyle = document.createElement("style");
skinStyle.id = "rpg-master-skin";
skinStyle.innerHTML = `
  :root {
    --rpg-bg: linear-gradient(180deg, #232933 0%, #14181f 100%);
    --rpg-slot: radial-gradient(circle, #1c222b 0%, #0f1318 100%);
    --rpg-gold: #d4af37;
    --rpg-gold-light: #ffe58f;
    --rpg-shadow: 0 8px 28px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 229, 143, 0.25);
  }
  html, body { overflow: hidden !important; }

  /* Оформление верхнего статус-бара и рамки аватара */
  #top-bar {
    background: var(--rpg-bg) !important;
    border-bottom: 2px solid var(--rpg-gold) !important;
    box-shadow: 0 4px 15px rgba(0,0,0,0.8) !important;
  }
  #avatar-box {
    background: var(--rpg-slot) !important;
    border: 2px solid var(--rpg-gold) !important;
    box-shadow: inset 0 0 10px rgba(0,0,0,0.9), 0 0 8px rgba(212,175,55,0.3) !important;
  }
  #hp-bar, #xp-container {
    border: 1px solid #8c734b !important;
    box-shadow: inset 0 2px 4px rgba(0,0,0,0.85) !important;
  }
  #hp-fill {
    background: linear-gradient(180deg, #ff6b6b 0%, #c0392b 55%, #96281b 100%) !important;
  }
  #xp-fill {
    background: linear-gradient(180deg, #54a0ff 0%, #2980b9 55%, #1b4f72 100%) !important;
  }

  /* Оформление нижней панели и всех кнопок в стиле Рюкзака */
  #bottom-bar {
    background: var(--rpg-bg) !important;
    border-top: 2px solid var(--rpg-gold) !important;
  }
  #bottom-bar button, .menu-action-btn, .zoom-step-btn {
    background: linear-gradient(180deg, #2c3440 0%, #181d24 100%) !important;
    border: 1.5px solid var(--rpg-gold) !important;
    border-radius: 10px !important;
    color: var(--rpg-gold-light) !important;
    font-weight: bold !important;
    box-shadow: 0 3px 8px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.12) !important;
    padding: 8px 14px !important;
  }

  /* Единое компактное оформление для ВСЕХ модальных окон */
  .modal-box {
    background: var(--rpg-bg) !important;
    border: 2px solid var(--rpg-gold) !important;
    border-radius: 14px !important;
    box-shadow: var(--rpg-shadow) !important;
    padding: 12px !important;
    width: 80% !important;
    max-width: 265px !important;
  }
  .modal-header {
    border-bottom: 1px solid rgba(212, 175, 55, 0.35) !important;
    padding-bottom: 6px !important;
    margin-bottom: 8px !important;
    color: var(--rpg-gold-light) !important;
  }
  .bag-slot, .rpg-eq-slot {
    background: var(--rpg-slot) !important;
    border: 1px solid #485261 !important;
    border-radius: 8px !important;
    box-shadow: inset 0 2px 6px rgba(0,0,0,0.8) !important;
  }
  .rpg-eq-slot.equipped {
    border-color: var(--rpg-gold) !important;
    box-shadow: inset 0 0 8px rgba(212,175,55,0.25) !important;
  }
`;
document.head.appendChild(skinStyle);

hero.equip = { weapon: null, armor: null, helmet: null, ring: null };
hero.baseDamage = heroDamage || 10;
hero.baseMaxHp = hero.maxHp || 100;
hero.armorDef = 0;

if (Array.isArray(worldItems)) {
  worldItems.push(
    { gx: 7,  gy: 6,  icon: "⚔️", name: "Меч +8",     type: "equip", slot: "weapon", atk: 8,  def: 0, hp: 0,  collected: false },
    { gx: 11, gy: 6,  icon: "🛡️", name: "Броня +3",   type: "equip", slot: "armor",  atk: 0,  def: 3, hp: 15, collected: false },
    { gx: 8,  gy: 14, icon: "🪖", name: "Шлем +20HP", type: "equip", slot: "helmet", atk: 0,  def: 1, hp: 20, collected: false },
    { gx: 11, gy: 14, icon: "💍", name: "Кольцо +5",  type: "equip", slot: "ring",   atk: 5,  def: 0, hp: 0,  collected: false }
  );
}

function recalcEquipStats() {
  let bAtk = 0, bDef = 0, bHp = 0;
  const slots = new Array("weapon", "armor", "helmet", "ring");
  for (let i = 0; i < slots.length; i++) {
    const it = hero.equip[slots.at(i)];
    if (it) { bAtk += (it.atk || 0); bDef += (it.def || 0); bHp += (it.hp || 0); }
  }
  heroDamage = hero.baseDamage + (hero.level - 1) * 5 + bAtk;
  hero.armorDef = bDef;
  hero.maxHp = hero.baseMaxHp + (hero.level - 1) * 25 + bHp;
  if (hero.hp > hero.maxHp) hero.hp = hero.maxHp;
  updateStatusBar();
}

const origUpdSt = updateStatusBar;
let prevHpArm = hero.hp;
setInterval(function() {
  if (!(typeof socket!=="undefined"&&socket?.readyState===1) && hero.hp < prevHpArm && hero.armorDef > 0 && hero.hp > 0) {
    const blk = Math.min(hero.armorDef, prevHpArm - hero.hp - 1);
    if (blk > 0) { hero.hp += blk; origUpdSt(); }
  }
  prevHpArm = hero.hp;
}, 50);

// Компактное окно Снаряжения (меньше Рюкзака — 235px)
const equipModal = document.createElement("div");
equipModal.id = "equip-modal";
equipModal.className = "modal-overlay";
equipModal.innerHTML = '<div class="modal-box" style="max-width:235px !important;"><div class="modal-header"><span style="font-size:14px;">🛡️ Снаряжение</span><button class="close-btn" onclick="closeAllModals()">✕</button></div><div id="equip-stats-bar" style="display:flex;justify-content:space-around;background:#10141a;padding:4px;border-radius:6px;margin-bottom:8px;font-size:11px;border:1px solid #3a424e;"></div><div id="equip-slots-box" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;"></div></div>';
document.body.appendChild(equipModal);

function renderEquipModal() {
  recalcEquipStats();
  document.getElementById("equip-stats-bar").innerHTML = '<span>⚔️<b style="color:#ffae00">' + heroDamage + '</b></span><span>🛡️<b style="color:#4fc3f7">' + hero.armorDef + '</b></span><span>❤️<b style="color:#2ecc71">' + hero.maxHp + '</b></span>';
  const box = document.getElementById("equip-slots-box");
  box.innerHTML = "";
  const defs = new Array(
    { key: "weapon", label: "Оружие", icon: "🗡️" },
    { key: "armor",  label: "Броня",  icon: "👕" },
    { key: "helmet", label: "Шлем",   icon: "🪖" },
    { key: "ring",   label: "Кольцо", icon: "💍" }
  );
  for (let i = 0; i < defs.length; i++) {
    const d = defs.at(i), eq = hero.equip[d.key];
    const c = document.createElement("div");
    c.className = "rpg-eq-slot" + (eq ? " equipped" : "");
    c.style.cssText = "padding:6px 2px;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:54px;cursor:pointer;";
    if (eq) {
      c.innerHTML = '<span style="font-size:9px;color:#9aa5b1;">' + d.label + '</span><span style="font-size:17px;">' + (window.renderItemVisualHtml ? window.renderItemVisualHtml(eq, 24) : (eq.icon || "📦")) + '</span><span style="font-size:10px;font-weight:bold;color:#ffe58f;">' + eq.name + '</span>';
      c.onclick = function() { unequipItem(d.key); };
    } else {
      c.innerHTML = '<span style="font-size:9px;color:#6c757d;">' + d.label + '</span><span style="font-size:15px;opacity:0.25;">' + (window.renderItemVisualHtml ? window.renderItemVisualHtml(d, 24) : (d.icon || "📦")) + '</span><span style="font-size:9px;color:#6c757d;">Пусто</span>';
    }
    box.appendChild(c);
  }
}

function unequipItem(slotKey) {
  const it = hero.equip[slotKey];
  if (!it || hero.bag.length >= 12) return;
  hero.bag.push(it);
  hero.equip[slotKey] = null;
  recalcEquipStats();
  renderEquipModal();
}

const origUseBag = useBagItem;
window.useBagItem = function(index) {
  const it = hero.bag.at(index);
  if (it && it.type === "equip") {
    const sk = it.slot || "weapon", old = hero.equip[sk];
    hero.equip[sk] = it;
    hero.bag.splice(index, 1);
    if (old) hero.bag.push(old);
    recalcEquipStats();
    renderBag();
    return;
  }
  origUseBag(index);
  recalcEquipStats();
};

const bottomBar = document.getElementById("bottom-bar");
if (bottomBar && !document.getElementById("btn-equip-nav")) {
  const btn = document.createElement("button");
  btn.id = "btn-equip-nav";
  btn.innerHTML = "🛡️ Снаряж.";
  btn.onclick = function() {
    closeAllModals();
    renderEquipModal();
    document.getElementById("equip-modal").style.display = "flex";
    isUiOpen = true;
  };
  bottomBar.insertBefore(btn, bottomBar.firstChild);
}
