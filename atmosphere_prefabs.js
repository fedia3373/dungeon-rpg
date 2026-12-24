"use strict";
(function() {
  if (window.__ATMOSPHERE_PREFABS_V1__) return;
  window.__ATMOSPHERE_PREFABS_V1__ = true;

  window.currentMapLighting = window.currentMapLighting || "day"; // "day" | "sunset" | "fog" | "night"
  window.savedPrefabsDb = JSON.parse(localStorage.getItem("elveria_prefabs_db_v1") || "[]");

  function savePrefabsLocal() {
    try { localStorage.setItem("elveria_prefabs_db_v1", JSON.stringify(window.savedPrefabsDb)); } catch (e) {}
  }

  // 1. Рендер атмосферы (Закат / Туман / Ночь с тёплым светом вокруг героя, порталов и объектов)
  if (!window._atmosphereRenderHooked && typeof ctx !== "undefined") {
    window._atmosphereRenderHooked = true;
    window.drawAtmosphere = function() {
      if (window._drawingAtmPass || typeof bgImg === "undefined") return;
      // Рисуем атмосферу поверх мира сразу после отрисовки всех персонажей
      if (window._needsAtmOverlay && !window.isEditorMode) {
        window._needsAtmOverlay = false;
        window._drawingAtmPass = true;
        const mode = window.currentMapLighting || "day";
        if (mode !== "day") {
          ctx.save();
          if (mode === "sunset") {
            ctx.fillStyle = "rgba(234, 88, 12, 0.22)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          } else if (mode === "fog") {
            ctx.fillStyle = "rgba(148, 163, 184, 0.34)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          } else if (mode === "night") {
            const darkCv = window._nightMask ||= document.createElement("canvas");
            if(darkCv.width!==canvas.width)darkCv.width = canvas.width;
            if(darkCv.height!==canvas.height)darkCv.height = canvas.height;
            const dg = darkCv.getContext("2d");
            dg.globalCompositeOperation="source-over";dg.clearRect(0,0,darkCv.width,darkCv.height);
            dg.fillStyle = "rgba(6, 10, 22, 0.74)";
            dg.fillRect(0, 0, darkCv.width, darkCv.height);

            dg.globalCompositeOperation = "destination-out";
            const addLight = (wx, wy, rad) => {
              const ratio=canvas.width/canvas.clientWidth;
              const sx = (wx - (hero.x + OX + TILE_SIZE / 2)) * ZOOM * ratio + canvas.width / 2;
              const sy = (wy - (hero.y + OY + TILE_SIZE / 2)) * ZOOM * ratio + canvas.height / 2;
              const sr = rad * ZOOM * ratio;
              const grad = dg.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr);
              grad.addColorStop(0, "rgba(0,0,0,1)");
              grad.addColorStop(1, "rgba(0,0,0,0)");
              dg.fillStyle = grad;
              dg.beginPath(); dg.arc(sx, sy, sr, 0, Math.PI * 2); dg.fill();
            };

            if (typeof hero !== "undefined" && hero) {
              addLight(hero.x + OX + TILE_SIZE / 2, hero.y + OY + TILE_SIZE / 2, TILE_SIZE * 3.4);
            }
            (window.customPortals || []).forEach(pt => {
              if(!pt.edge)addLight(OX + pt.gx * TILE_SIZE + TILE_SIZE / 2, OY + pt.gy * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE * 2.5);
            });
            (window.worldInteractives || []).forEach(ob => {
              if (ob.kind === "fountain" || ob.kind === "chest") {
                addLight(OX + ob.gx * TILE_SIZE + TILE_SIZE / 2, OY + ob.gy * TILE_SIZE + TILE_SIZE / 2, TILE_SIZE * 2.2);
              }
            });
            ctx.drawImage(darkCv, 0, 0);
          }
          ctx.restore();
        }
        window._drawingAtmPass = false;
      }
    };

    const origDrawImg = ctx.drawImage.bind(ctx);
    ctx.drawImage = function(img, ...args) {
      if (img === bgImg) window._needsAtmOverlay = true;
      return origDrawImg(img, ...args);
    };
  }

  // 2. Синхронизация освещения при загрузке/сохранении карты
  const prevApplyAtm = window.applyMapData;
  window.applyMapData = function(md) {
    if (typeof prevApplyAtm === "function") prevApplyAtm(md);
    window.currentMapLighting = (md && md.lighting) ? md.lighting : "day";
  };

  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._atmSaveHooked) {
      socket._atmSaveHooked = true;
      const origSend = socket.send.bind(socket);
      socket.send = function(raw) {
        if (typeof raw === "string" && raw.includes('"type":"saveMap"')) {
          try {
            const obj = JSON.parse(raw);
            if (obj && obj.mapData) {
              obj.mapData.lighting = window.currentMapLighting || "day";
              return origSend(JSON.stringify(obj));
            }
          } catch (e) {}
        }
        return origSend(raw);
      };
    }
  }, 300);

  // 3. Работа с Библиотекой Префабов
  window.saveCurrentClipAsPrefab = function() {
    if (!window._editorRegionClipboard) {
      alert("Сначала выделите фрагмент на карте (▧ Область -> 📋 Копировать)!");
      return;
    }
    const name = document.getElementById("atm-prefab-name")?.value.trim() || ("Шаблон #" + (window.savedPrefabsDb.length + 1));
    window.savedPrefabsDb.push({
      id: "pf_" + Date.now(),
      name: name,
      data: JSON.parse(JSON.stringify(window._editorRegionClipboard))
    });
    savePrefabsLocal();
    document.getElementById("atm-prefab-name").value = "";
    window.renderPrefabsListUI();
    if (typeof addChatLine === "function") addChatLine("", "💾 Префаб «" + name + "» сохранён в библиотеку!", "#2ecc71");
  };

  window.useSavedPrefab = function(idx) {
    const pf = window.savedPrefabsDb[idx];
    if (!pf || !pf.data) return;
    window._editorRegionClipboard = JSON.parse(JSON.stringify(pf.data));
    window._editorRegionSelection = { x1: 0, y1: 0, x2: pf.data.width - 1, y2: pf.data.height - 1 };
    window.editorBrush = "region_paste";
    document.getElementById("atmosphere-prefabs-modal").style.display = "none";
    if (typeof addChatLine === "function") addChatLine("", "📌 Выбран префаб «" + pf.name + "» (" + pf.data.width + "×" + pf.data.height + "). Тапните по карте для вставки!", "#7dd3fc");
  };

  window.deleteSavedPrefab = function(idx) {
    window.savedPrefabsDb.splice(idx, 1);
    savePrefabsLocal();
    window.renderPrefabsListUI();
  };

  function mountAtmosphereModal() {
    if (document.getElementById("atmosphere-prefabs-modal")) return;
    const m = document.createElement("div");
    m.id = "atmosphere-prefabs-modal";
    m.style.cssText = "display:none;position:fixed;top:52px;left:50%;transform:translateX(-50%);width:92vw;max-width:350px;background:rgba(15,20,28,0.97);border:2px solid #d4af37;border-radius:12px;padding:8px 10px;z-index:63;color:#f0f6fc;font-size:11px;box-shadow:0 8px 28px rgba(0,0,0,0.92);";
    m.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(212,175,55,0.35);padding-bottom:5px;margin-bottom:6px;">' +
        '<span style="font-weight:bold;color:#ffe58f;font-size:12px;">🌓 Освещение локации и Префабы</span>' +
        '<button type="button" onclick="document.getElementById(\'atmosphere-prefabs-modal\').style.display=\'none\'" style="padding:2px 7px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;">✕</button>' +
      '</div>' +
      '<div style="font-size:10px;color:#7dd3fc;font-weight:bold;margin-bottom:4px;">🌤️ Погода и время суток на текущей карте:</div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:8px;">' +
        '<button type="button" id="atm-btn-day" onclick="window.setMapLightingMode(\'day\')" style="padding:5px 2px;border-radius:5px;border:1px solid #d4af37;background:#d4af37;color:#111;font-weight:bold;font-size:10px;">☀️ День</button>' +
        '<button type="button" id="atm-btn-sunset" onclick="window.setMapLightingMode(\'sunset\')" style="padding:5px 2px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">🌅 Закат</button>' +
        '<button type="button" id="atm-btn-fog" onclick="window.setMapLightingMode(\'fog\')" style="padding:5px 2px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">🌫️ Туман</button>' +
        '<button type="button" id="atm-btn-night" onclick="window.setMapLightingMode(\'night\')" style="padding:5px 2px;border-radius:5px;border:1px solid #484f58;background:#1c222b;color:#fff;font-weight:bold;font-size:10px;">🌙 Ночь</button>' +
      '</div>' +
      '<div style="border-top:1px solid #30363d;padding-top:6px;">' +
        '<div style="font-size:10px;color:#ffe58f;font-weight:bold;margin-bottom:4px;">🏛️ Библиотека префабов (шаблонов построек):</div>' +
        '<div style="display:flex;gap:4px;margin-bottom:5px;">' +
          '<input id="atm-prefab-name" type="text" placeholder="Имя шаблона (из скопированной области)" style="flex:1;padding:4px;background:#0d1117;border:1px solid #484f58;color:#fff;border-radius:4px;">' +
          '<button type="button" onclick="window.saveCurrentClipAsPrefab()" style="padding:4px 8px;background:#238636;border:none;border-radius:4px;color:#fff;font-weight:bold;">💾</button>' +
        '</div>' +
        '<div id="atm-prefabs-list" style="display:flex;flex-direction:column;gap:4px;max-height:125px;overflow-y:auto;background:#0d1117;border:1px solid #30363d;border-radius:6px;padding:5px;"></div>' +
      '</div>';
    document.body.appendChild(m);
  }

  window.setMapLightingMode = function(mode) {
    window.currentMapLighting = mode;
    ["day", "sunset", "fog", "night"].forEach(k => {
      const b = document.getElementById("atm-btn-" + k);
      if (b) {
        b.style.background = (k === mode) ? "#d4af37" : "#1c222b";
        b.style.color = (k === mode) ? "#111" : "#fff";
        b.style.borderColor = (k === mode) ? "#d4af37" : "#484f58";
      }
    });
  };

  window.renderPrefabsListUI = function() {
    const box = document.getElementById("atm-prefabs-list");
    if (!box) return;
    if (!window.savedPrefabsDb.length) {
      box.innerHTML = "<div style='color:#8b949e;text-align:center;font-size:10px;'>Выделите постройку (▧ Область -> 📋 Копировать) и нажмите 💾</div>";
      return;
    }
    box.innerHTML = window.savedPrefabsDb.map((pf, i) =>
      "<div style='display:flex;justify-content:space-between;align-items:center;background:#161b22;border:1px solid #30363d;border-radius:4px;padding:4px 6px;'>" +
        "<span>🏛️ <b>" + pf.name + "</b> <span style='color:#8b949e;'>(" + pf.data.width + "×" + pf.data.height + ")</span></span>" +
        "<div style='display:flex;gap:4px;'>" +
          "<button type='button' onclick='window.useSavedPrefab(" + i + ")' style='padding:3px 7px;background:#0284c7;border:none;border-radius:4px;color:#fff;font-size:10px;font-weight:bold;'>📌 Вставить</button>" +
          "<button type='button' onclick='window.deleteSavedPrefab(" + i + ")' style='padding:3px 5px;background:#7f1d1d;border:none;border-radius:4px;color:#fff;font-size:10px;'>✕</button>" +
        "</div>" +
      "</div>"
    ).join("");
  };

  window.openAtmosphereModal = function() {
    mountAtmosphereModal();
    window.setMapLightingMode(window.currentMapLighting || "day");
    window.renderPrefabsListUI();
    document.getElementById("atmosphere-prefabs-modal").style.display = "block";
  };

  setInterval(function() {
    mountAtmosphereModal();
    const grid = document.getElementById("dev-tiles-grid");
    if (grid && !document.getElementById("br-atmosphere")) {
      const btn = document.createElement("button");
      btn.id = "br-atmosphere"; btn.type = "button";
      btn.style.cssText = "padding:7px 4px;border-radius:8px;border:1px solid #818cf8;background:#1e1b4b;color:#c7d2fe;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:2px;";
      btn.innerHTML = "<span style='font-size:15px;'>🌓</span><span>Мир</span>";
      btn.onclick = window.openAtmosphereModal;
      grid.appendChild(btn);
    }
  }, 400);
})();


// === ИНДИВИДУАЛЬНЫЙ ФОН ДЛЯ ОТДЕЛЬНЫХ КАРТ (customBgUrl) ===
(function() {
  if (window.__CUSTOM_MAP_BG_V1__) return;
  window.__CUSTOM_MAP_BG_V1__ = true;

  window.currentMapCustomBgUrl = window.currentMapCustomBgUrl || "";
  window._customMapBgImages = window._customMapBgImages || {};

  function getCustomMapBgImg(url) {
    if (!url) return null;
    if (window._customMapBgImages[url]) return window._customMapBgImages[url];
    const base = typeof window.getItemServerBase === "function" ? window.getItemServerBase() : location.origin;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const path=url.startsWith("http")?url:base+url;
    const match=/^\/map_bgs\/bay(?:_([0-8]))?\.png$/.exec(url);
    if(match){
      img.onerror=()=>{img.onerror=null;img.src=path};
      img.src=base+"/map_bgs/hd_"+(match[1]||"overview")+".webp";
    }else img.src=path;
    const keys=Object.keys(window._customMapBgImages).filter(k=>k!=="/map_bgs/bay.png");
    if(url!=="/map_bgs/bay.png"&&keys.length>=4)delete window._customMapBgImages[keys[0]];
    window._customMapBgImages[url] = img;
    return img;
  }

  window.regionBackground=getCustomMapBgImg;
  window.drawRegion=function(g){
    window.nearbyViews=[];
    const id=window.currentMapId||"", i=id==="default"?4:/^bay_[0-8]$/.test(id)?Number(id.slice(-1)):-1;
    const url=window.currentMapCustomBgUrl;
    if(i>=0 && url==="/map_bgs/bay_"+i+".png" && MAP_COLS===40 && MAP_ROWS===40){
      const size=1760, cx=hero.x+22, cy=hero.y+22;
      const halfW=canvas.clientWidth/(2*ZOOM),halfH=canvas.clientHeight/(2*ZOOM);
      const visible=[];
      for(let j=0;j<9;j++){
        const x=(j%3-i%3)*size,y=(Math.floor(j/3)-Math.floor(i/3))*size;
        if(x>cx+halfW+44||x+size<cx-halfW-44||y>cy+halfH+44||y+size<cy-halfH-44) continue;
        visible.push({j,x,y,dist:(cx-x-880)**2+(cy-y-880)**2})
      }
      visible.sort((a,b)=>a.dist-b.dist);
      const high=visible.slice(0,4).map(({j})=>"/map_bgs/bay_"+j+".png");
      // Make room for incoming neighbours before loading any. Keep the active sector resident.
      for(const key of Object.keys(window._customMapBgImages)){
        if(key!=="/map_bgs/bay.png"&&!high.includes(key))delete window._customMapBgImages[key]
      }
      const art=high.map(getCustomMapBgImg);
      if(visible.length>4||art.some(im=>!im.naturalWidth)){
        const overview=getCustomMapBgImg("/map_bgs/bay.png");
        if(overview?.naturalWidth)g.drawImage(overview,-(i%3)*size,-Math.floor(i/3)*size,5280,5280);
      }
      for(let q=0;q<art.length;q++){
        if(art[q].naturalWidth){g.drawImage(art[q],visible[q].x,visible[q].y,size,size);if(visible[q].j!==i)window.nearbyViews.push(visible[q])}
      }
      return
    }
    const b=getCustomMapBgImg(window.currentMapCustomBgUrl);
    if(b?.naturalWidth)g.drawImage(b,OX,OY,MAP_COLS*TILE_SIZE,MAP_ROWS*TILE_SIZE);
    else if(!window.currentMapHideBg&&!window.currentMapCustomBgUrl&&bgImg.complete&&bgImg.naturalWidth)CanvasRenderingContext2D.prototype.drawImage.call(g,bgImg,OX,OY,MAP_COLS*TILE_SIZE,MAP_ROWS*TILE_SIZE);
  };

  // Синхронизируем customBgUrl при загрузке и сохранении карты
  const prevApplyBg = window.applyMapData;
  window.applyMapData = function(md) {
    if (typeof prevApplyBg === "function") prevApplyBg(md);
    window.currentMapCustomBgUrl = (md && md.customBgUrl) ? md.customBgUrl : "";
  };

  window.uploadCurrentMapBgFile = function(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
      const safeName = "bg_" + (window.currentMapId || "map") + "_" + Date.now() + "_" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      if (typeof socket !== "undefined" && socket && socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "uploadMapBg", fileName: safeName, dataUrl: ev.target.result }));
      }
      window.currentMapCustomBgUrl = "/map_bgs/" + safeName;
      if (typeof addChatLine === "function") addChatLine("", "🖼️ Фон карты загружен! Нажмите 💾 Сохранить наверху.", "#2ecc71");
    };
    reader.readAsDataURL(file);
    input.value = "";
  };

  window.clearCurrentMapCustomBg = function() {
    window.currentMapCustomBgUrl = "";
    if (typeof addChatLine === "function") addChatLine("", "🚫 Фон текущей карты убран (нажмите 💾 Сохранить).", "#ffe58f");
  };

  setInterval(function() {
    if (typeof socket !== "undefined" && socket && !socket._customBgSaveHooked) {
      socket._customBgSaveHooked = true;
      const origSend = socket.send.bind(socket);
      socket.send = function(raw) {
        if (typeof raw === "string" && raw.includes('"type":"saveMap"')) {
          try {
            const obj = JSON.parse(raw);
            if (obj && obj.mapData) {
              obj.mapData.customBgUrl = window.currentMapCustomBgUrl || "";
              return origSend(JSON.stringify(obj));
            }
          } catch (e) {}
        }
        return origSend(raw);
      };
      socket.addEventListener("message", function(ev) {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "mapBgUploaded" && msg.url) {
            window.currentMapCustomBgUrl = msg.url;
          }
        } catch (e) {}
      });
    }

    const modal = document.getElementById("atmosphere-prefabs-modal");
    if (modal && !document.getElementById("atm-custom-bg-box")) {
      const box = document.createElement("div");
      box.id = "atm-custom-bg-box";
      box.style.cssText = "border-top:1px solid #30363d;padding-top:6px;margin-top:6px;display:flex;flex-direction:column;gap:4px;";
      box.innerHTML =
        "<div style='font-size:10px;color:#7ee787;font-weight:bold;'>🖼️ Цельный фон текущей карты (40×40 = 1760×1760px):</div>" +
        "<div style='display:flex;gap:4px;'>" +
          "<label style='flex:1.6;text-align:center;padding:6px;background:#1f6feb;border-radius:5px;color:#fff;font-weight:bold;cursor:pointer;font-size:10px;'>📤 Загрузить фон карты<input type='file' accept='image/*' style='display:none;' onchange='window.uploadCurrentMapBgFile(this)'></label>" +
          "<button type='button' onclick='window.clearCurrentMapCustomBg()' style='flex:0.9;padding:6px;background:#7f1d1d;border:none;border-radius:5px;color:#fff;font-weight:bold;font-size:10px;'>🚫 Убрать</button>" +
          "<button type='button' onclick=\"if(typeof setEditorBrush==='function')setEditorBrush('wall');document.getElementById('atmosphere-prefabs-modal').style.display='none';if(typeof addChatLine==='function')addChatLine('','🧱 Кисть непроходимости (Стена) активна! Тапайте по карте.','#ff7b72');\" style='flex:1.1;padding:6px;background:#3a2222;border:1px solid #ff4d4f;border-radius:5px;color:#ffccc7;font-weight:bold;font-size:10px;'>🧱 Стены</button>" +
        "</div>";
      modal.appendChild(box);
    }
  }, 350);
})();
