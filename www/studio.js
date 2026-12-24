"use strict";
(()=>{
 const w=window,$=id=>document.getElementById(id);
 const css=document.createElement("style");
 css.textContent=`
 #studio{position:fixed;left:8px;bottom:calc(68px + env(safe-area-inset-bottom));z-index:210;max-width:min(360px,94vw);max-height:58dvh;overflow:auto;background:linear-gradient(135deg,#10242ced,#101922fa);color:#e8e4d3;border:1px solid #bc9960;box-shadow:0 6px 26px #02091377;border-radius:14px;padding:6px;font:13px system-ui}
 #studio summary{cursor:pointer;color:#ffdc92;padding:7px;font-weight:700}
 #studio section{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:6px 0}
 #studio button,#studio select,#motion select{min-height:37px;min-width:0;font:600 12px system-ui;border-radius:8px;padding:5px;background:#203943;color:#edf5ee;border:1px solid #47616b;touch-action:manipulation}
 #studio button.on,#studio button:active,#studio .save{background:#e5b969;color:#112630;border-color:#ffe8a2}
 #studio output{display:block;color:#a6e2d4;padding:4px;line-height:1.4}
 #studio select{width:100%}#motion{border-radius:8px;padding:6px;background:#0d1922;display:grid;grid-template-columns:1fr 1fr;gap:4px}
 #motion canvas,#motion small{grid-column:span 2;justify-self:center;color:#e5c282}
 #motion canvas{max-width:100%;height:100px}
 #rpg-minimap-canvas{box-shadow:0 0 0 2px #331e12,0 0 0 4px #b78843,0 4px 13px #0009!important}
 @media(max-width:480px){#rpg-minimap-canvas{width:78px!important;height:78px!important}#studio{max-width:87vw}}
 `;
 document.head.append(css);
 const box=document.createElement("details");box.id="studio";box.hidden=true;
 box.innerHTML='<summary>Мастерская</summary><select aria-label="Поверхность"></select><section></section><output></output>';
 document.body.append(box);
 const sets=box.querySelector("select"),info=box.querySelector("output");
 let width=1,last=null,signature="",lastMap="",status="";
 const modes={block:"Стена",free:"Проход",ground:"Рельеф",paint:"Плитка",clear:"Стереть слой"};
 const layers={floor:"Земля",decor:"Декор",over:"Кроны"};
 const layer=()=>w.selectedTileLayer||"floor";
 const grid=()=>({floor:w.customTilesMap,decor:w.customDecorMap,over:w.customOverMap}[layer()]);
 function button(label,fn,active){
   const b=document.createElement("button");b.type="button";b.textContent=label;
   b.onclick=()=>{status="";fn(b);update()};b.active=active;
   box.querySelector("section").append(b);
 }
 function update(){
   box.hidden=!w.isEditorMode||isUiOpen;
   if(box.hidden)return;
   if(lastMap!==w.currentMapId){lastMap=w.currentMapId;last=null;status="";w._edUndoStack=[];w._edRedoStack=[]}
   const names=w.terrainBrushSets.map(t=>t.name+(t.slots?.center?"":" · нет центра"));
   if(signature!==JSON.stringify(names)){
    signature=JSON.stringify(names);sets.replaceChildren(...names.map((n,i)=>new Option(n,i)));
   }
   sets.value=w.activeTerrainSetIdx;
   box.querySelector("summary").textContent="Мастерская · "+(w.currentMapTitle||w.currentMapId);
   info.textContent=status||"Кисть "+width+"×"+width+" · "+layers[layer()]+" · "+w.customWalls.size+" стен";
   for(const b of box.querySelectorAll("button"))b.classList.toggle("on",!!b.active?.());
 }
 function choose(k){w.setEditorBrush(k);w._smartTerrainBrushEnabled=k==="ground"}
 sets.onchange=()=>{w.activeTerrainSetIdx=+sets.value;choose("ground");update()};
 for(const [k,v] of Object.entries(layers))button(v,()=>w.setTileLayer(k),()=>layer()===k);
 for(const [k,v] of Object.entries(modes))button(v,()=>choose(k),()=>w.editorBrush===k);
 button("Размер 1×1",b=>{width=width===1?3:width===3?5:1;b.textContent="Размер "+width+"×"+width});
 button("Палитра",()=>{choose("tile");box.open=false;w.openTilePalette()});
 button("Сетка",()=>w.gridVisible=w.gridVisible===false,()=>w.gridVisible!==false);
 button("Моб",()=>{box.open=false;w.openMobBuilderPro(null)});
 button("Отменить",()=>w.performEditorUndo());
 button("Повторить",()=>w.performEditorRedo());
 button("Камера",()=>{choose("move");box.open=false});
 button("Стыковка",()=>{w.pushEditorUndoSnapshot();let n=0;
   for(const m of [w.customTilesMap,w.customDecorMap,w.customOverMap])for(const key of Object.keys(m)){
     if(m[key]?.terrain){retile(m,key);n++}
   }
   w._mapCacheDirty=true;status="Проверено клеток рельефа · "+n;
 });
 button("Проверить",()=>w.validateEditorMap(true));
 button("Сохранить",()=>w.saveEditorMapToServer());box.querySelector("section").lastChild.className="save";
 function retile(m,key){
   const t=w.terrainBrushSets.find(t=>t.id===m[key]?.terrain);
   if(t?.slots?.center)w.recalcTerrainNeighbors(...key.split(",").map(Number),m,t);
 }
 function paint(x,y){
   const b=w.editorBrush, key=x+","+y;
   if(x<0||y<0||x>=MAP_COLS||y>=MAP_ROWS)return;
   const layers=[w.customTilesMap,w.customDecorMap,w.customOverMap];
   if(b==="block"){
     if(w.customPortals.some(p=>p.gx===x&&p.gy===y)||(x===w.HERO_SPAWN.gx&&y===w.HERO_SPAWN.gy))return;
     w.customWalls.add(key);
   }else if(b==="free"){
     w.customWalls.delete(key);for(const l of layers)if(l[key])l[key].solid=false;
   }else{
     let m=grid(),wasSolid=m[key]?.solid;
     if(b==="clear"){delete m[key];if(wasSolid&&!layers.some(l=>l[key]?.solid))w.customWalls.delete(key)}
     if(b==="paint"){
       if(!w.selectedTileId){status="Выбери плитку в палитре";return}
       m[key]={id:w.selectedTileId,solid:!!w.selectedTileSolid};
       if(m[key].solid)w.customWalls.add(key);
     }
     if(b==="ground"){
       const t=w.getActiveTerrainSet();
       if(!t?.slots?.center){status="Нужен набор с центральной плиткой";return}
       if(t.underTile)m=w.customDecorMap;
       w.paintSmartTerrainAt(x,y);
     }
     for(let v=y-1;v<=y+1;v++)for(let u=x-1;u<=x+1;u++)retile(m,u+","+v);
     if(layers.some(l=>l[key]?.solid))w.customWalls.add(key);
   }
   w._mapCacheDirty=true;
 }
 function stamp(e){
   if(!w.isEditorMode||isUiOpen||e.target!==canvas||e.touches.length!==1||!Object.hasOwn(modes,w.editorBrush))return;
   e.stopImmediatePropagation();e.preventDefault();
   const t=e.touches[0],r=canvas.getBoundingClientRect();
   const x=Math.floor(((t.clientX-r.left-r.width/2)/ZOOM+hero.x+TILE_SIZE/2)/TILE_SIZE);
   const y=Math.floor(((t.clientY-r.top-r.height/2)/ZOOM+hero.y+TILE_SIZE/2)/TILE_SIZE);
   if(e.type==="touchstart"){w.pushEditorUndoSnapshot();last=null;status=""}
   if(last&&x===last.x&&y===last.y)return;
   const a=last||{x,y},n=Math.max(1,Math.abs(a.x-x),Math.abs(a.y-y)),d=(width-1)/2;
   for(let j=1;j<=n;j++)for(let i=-d;i<=d;i++)for(let k=-d;k<=d;k++)
    paint(Math.round(a.x+(x-a.x)*j/n)+i,Math.round(a.y+(y-a.y)*j/n)+k);
   last={x,y};if(!status)info.textContent="Клетка "+x+", "+y;
 }
 for(const evt of ["touchstart","touchmove"])document.addEventListener(evt,stamp,{capture:true,passive:false});
 setInterval(update,250);
 function preview(){
   const pane=$("mb-pane-look");if(!pane||!pane.offsetWidth)return;
   if(!$("motion")){
     const panel=document.createElement("div");panel.id="motion";
     panel.innerHTML='<select aria-label="Действие"><option value="walk">Ходьба</option><option value="attack">Атака</option><option value="idle">Покой</option></select><select aria-label="Направление">'+["↓ Юг","↙ Юго-запад","← Запад","↖ Северо-запад","↑ Север","↗ Северо-восток","→ Восток","↘ Юго-восток"].map((n,i)=>'<option value="'+i+'">'+n+'</option>').join("")+'</select><canvas width="248" height="120"></canvas><small></small>';
     pane.append(panel);
   }
   const panel=$("motion"),[mode,dir]=panel.querySelectorAll("select"),d=+dir.value,cv=panel.querySelector("canvas"),g=cv.getContext("2d");
   const id=$("mb-skin-sel").value,skin=w.customSkeletonAnims?.find(s=>s.id===id),now=Date.now(),flip=d>4;
   g.clearRect(0,0,248,120);g.save();
   let note="Образ без направленных кадров";
   try{
    if(id.startsWith("rig:")){
      w.BayActors.draw(g,id.slice(4),124,98,d,mode.value,Math.floor(now/47)%16/2,.86);
      note="8 направлений · "+dir.selectedOptions[0].textContent;
    }else if(skin&&id.startsWith("sheet_")){
     const ok=w.renderAdvancedSheetCharacter(g,skin,124,105,mode.value,d,flip,now,1);
     note=ok?"Лист кадров · "+dir.selectedOptions[0].textContent:"Кадры не загружены";
    }else if(skin){
     w.renderSkeletonCharacter(g,skin,124,105,mode.value,flip,now,1);note="Скелет · отражение по горизонтали";
    }else{
     const fr=w.getMobSkinFrameCanvas(id,mode.value==="idle"?0:Math.floor(now/150)%4);
     if(fr){g.translate(124,0);if(d>0&&d<=3)g.scale(-1,1);g.drawImage(fr,-48,8,96,96)}
     else note="Выбери образ";
    }
   }finally{g.restore()}
   panel.querySelector("small").textContent=note;
 }
 setInterval(preview,90);
})();
