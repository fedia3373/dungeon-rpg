"use strict";
(function(w){
 const fx=[];
 const names=["Дубрава","Прилив","Угли","Ледник","Бездна","Рассвет"];
 const skillNames=["Мощный удар","Вихрь","Железный щит","Зелье","Комета","Ледяные оковы","Исцеление","","Раскол","Боевой клич","Цепная молния","Купол"];
 function tile(file,n,x,y,size){
   if(file==="armory"){
     const [sx,sy,h]=w.BayActors.gearCell(n),s=size/h;
     return '<span style="display:inline-block;vertical-align:middle;border-radius:4px;width:'+size+'px;height:'+size+'px;background:url(assets/armory.png) '+(-sx*s)+'px '+(-sy*s)+'px / '+(1254*s)+'px auto no-repeat"></span>'
   }
   return '<span style="display:inline-block;vertical-align:middle;border-radius:4px;width:'+size+'px;height:'+size+'px;background:url(assets/'+file+'.png) '+(n%x*100/(x-1))+'% '+(Math.floor(n/x)*100/(y-1))+'% / '+x*100+'% '+y*100+'%"></span>'
 }
 const old=w.renderItemVisualHtml;
 w.renderItemVisualHtml=(it,size=26)=>Number.isInteger(it?.art)?tile("armory",it.art,6,6,size):old(it,size);
 w.skillTile=(slot,btn)=>{
   const mage=w.getHeroClassId()==="mage";
   const n=({s1:mage?4:0,s2:mage?5:1,s3:mage?6:2,s4:3,s5:mage?10:8,s6:mage?11:9})[slot];
   if(n==null)return "";
   btn.title=skillNames[n];btn.setAttribute("aria-label",skillNames[n]);
   return tile("spells",n,4,3,Math.max(19,Math.min(38,(innerWidth-159)/8)));
 };
 function note(text){w.spawnFloatingText?.(hero.gx,hero.gy,text,"#ffeab3",1);w.addChatLine?.("",text,"#ffeab3")}
 function request(msg){
   if(typeof socket==="undefined"||socket?.readyState!==1){note("Нет соединения");return}
   socket.send(JSON.stringify(msg))
 }
 const original=w.useHeroSkill;
 w.useHeroSkill=k=>{
   if(k==="s4")return original(k);
   if(hero.hp>0&&!(w._skillCooldowns?.[k]>Date.now()))request({type:"bayCast",slot:k,target:hero.targetEnemy?.id})
 };
 const style=document.createElement("style");
 style.textContent=`
 #proto-hotbar-rack .proto-slot{width:clamp(23px,calc((100vw - 130px)/8),42px)!important;height:clamp(23px,calc((100vw - 130px)/8),42px)!important;overflow:hidden}
 #proto-hotbar-rack .proto-slot svg{max-width:90%;max-height:90%}
 @media(max-width:500px){#proto-hotbar-rack{gap:1px!important}.proto-corner-btn{width:33px!important;height:33px!important}}
 #forge{position:fixed;inset:0;z-index:999999;background:#060813be;color:#ffefc5;display:flex;align-items:center;justify-content:center}
 #forge section{background:#122030;border:2px solid #d5ad64;border-radius:14px;width:min(620px,93vw);max-height:88dvh;overflow:auto;padding:12px;box-sizing:border-box}
 #forge button{color:#ffdc91;background:#233950;border:1px solid #886d47;border-radius:7px;padding:8px;margin:2px;font:600 13px sans-serif}
 #forge button.chosen{background:#79552e;color:#fff}
 #forge .wares{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
 #forge small{display:block;color:#9be2e2;margin:5px 0}
 #forge .wares button{display:flex;flex-direction:column;align-items:center;justify-content:center}
 @media(max-width:410px){#forge .wares{grid-template-columns:repeat(2,1fr)}}
 `;
 document.head.appendChild(style);
 let page=0,kit=false;
 w.openSpellBook=()=>{
   closeAllModals();isUiOpen=true;
   const box=document.createElement("div");box.id="forge";box.innerHTML="<section><button>Закрыть</button></section>";document.body.appendChild(box);
   const panel=box.firstChild;panel.dataset.book="1";
   panel.firstChild.onclick=()=>{box.remove();isUiOpen=false};
   const mage=w.getHeroClassId()==="mage",cfg=w.getActiveSkillsConfig?.()||{};
   panel.append(mage?" Умения мага":" Умения воина");
   const skills=mage?[
     [4,"Урон ×2,4 по одной цели в пределах 4 клеток",4.5],[5,"Останавливает врагов в радиусе 3 клеток на 3,5 с",9],
     [6,"Восстанавливает 35% максимального здоровья",10],[10,"Бьёт до трёх врагов в пределах 4 клеток с уроном ×2",11],[11,"Снижает входящий урон на 70% на 4 с",18]
   ]:[
     [0,"Урон ×"+(cfg.s1?.mult??2.2)+" по одной цели",cfg.s1?.cd??5],[1,"Урон ×"+(cfg.s2?.mult??1.5)+" вокруг героя",cfg.s2?.cd??8],
     [2,"Снижает урон на "+(cfg.s3?.mult??50)+"% на "+(cfg.s3?.radius??5)+" с",cfg.s3?.cd??12],[8,"Урон ×1,9 всем врагам в радиусе 2 клеток",10.5],[9,"Увеличивает атаку на 45% на 6,5 с",16]
   ];
   for(const [n,desc,cd] of skills){
     const row=document.createElement("div");row.style.cssText="border-top:1px solid #405060;padding:8px 0";
     row.innerHTML=tile("spells",n,4,3,36);row.append(" "+skillNames[n]+" · "+String(cd).replace(".",",")+" с");
     const detail=document.createElement("small");detail.textContent=desc;row.append(detail);panel.append(row)
   }
 };
 function drawShop(){
   const panel=document.querySelector("#forge section");if(!panel||panel.dataset.book)return;
   panel.replaceChildren();
   function button(parent,text,fn){
     const el=document.createElement("button");el.textContent=text;el.onclick=fn;parent.appendChild(el);return el
   }
   button(panel,"Закрыть",()=>{document.getElementById("forge").remove();isUiOpen=false});
   panel.append(" Оружейная · "+w.getHeroGold()+" зол.");
   if(!kit)button(panel,"Взять стартовый набор",()=>request({type:"bayPurchase",kit:true}));
   const bar=document.createElement("div");panel.append(bar);
   names.forEach((v,i)=>{if(page===i)button(bar,v,()=>{}).className="chosen";else button(bar,v,()=>{page=i;drawShop()})});
   const grid=document.createElement("div");grid.className="wares";panel.append(grid);
   for(const it of (w.gameItemsDb||[]).filter(o=>Math.floor(o.art/6)===page)){
     const el=button(grid,"",()=>request({type:"bayPurchase",itemId:it.id}));
     el.innerHTML=tile("armory",it.art,6,6,54);el.append(it.name);
     const stat=document.createElement("small");
     stat.textContent=[it.atk?"Атака +"+it.atk:"",it.def?"Защита +"+it.def:""].filter(Boolean).join(" · ");
     el.append(stat,"Купить · "+it.price)
   }
   const hint=document.createElement("small");hint.id="forge-hint";hint.textContent="Надевайте вещи нажатием в рюкзаке. За победы над монстрами начисляется золото.";panel.append(hint)
 }
 w.openForge=()=>{
   closeAllModals();isUiOpen=true;
   const box=document.createElement("div");box.id="forge";box.innerHTML="<section></section>";document.body.appendChild(box);
   drawShop();request({type:"getItemsDb"})
 };
 w.bayMessage=msg=>{
   if(msg.type==="itemsDbSync"){w.gameItemsDb=msg.items||[];drawShop()}
   if(msg.type==="init"){fx.length=0;w._skillCooldowns={}}
   if((msg.type==="init"||msg.type==="playerProfile")&&msg.profile){
     kit=!!msg.profile.bayKit;
     if(msg.type==="playerProfile"){
       if(Number.isFinite(msg.profile.gold))w.setHeroGold(msg.profile.gold);
       if(msg.profile.equip)hero.equip=msg.profile.equip;
       if(Array.isArray(msg.profile.bag))hero.bag=msg.profile.bag
     }
     setTimeout(()=>{drawShop();if(document.getElementById("bag-modal")?.style.display==="flex")renderBag()},0)
   }
   if(msg.type==="forgeNote"){
     const hint=document.getElementById("forge-hint");
     if(hint)hint.textContent=msg.text;else note(msg.text)
   }
   if(msg.type!=="bayCastFx"||msg.mapId!==w.currentMapId)return;
   const owner=msg.owner===myPlayerId?hero:remotePlayers.get(msg.owner);
   if(owner){
     owner.spellAt=Date.now();
     const target=msg.targets[0];
     owner.spellDir=target?getDir(Math.sign(target[0]-msg.gx),Math.sign(target[1]-msg.gy)):owner.dir;
   }
   fx.push({...msg,at:Date.now()});
   if(msg.owner===myPlayerId){
     w._skillCooldowns ||= {}; w._skillCooldowns[msg.slot]=Date.now()+msg.cd;
     w._lastCombatAt=Date.now();w.renderElveriaHotbar()
   }
 };
 w.drawBayMagic=g=>{
   const now=Date.now();
   for(let i=fx.length-1;i>=0;i--){
     const o=fx[i],t=(now-o.at)/o.duration;
     if(t>=1||o.mapId!==w.currentMapId){fx.splice(i,1);continue}
     const owner=o.owner===myPlayerId?hero:remotePlayers.get(o.owner);
     paint(g,o,t,owner)
   }
 };
 function paint(g,o,t,owner){
   const kind=o.kind,homeX=o.gx*44+22,homeY=o.gy*44+38;
   const follow=["rally","guard","dome","heal"].includes(kind);
   const cx=follow&&owner?owner.x+22:homeX,cy=follow&&owner?owner.y+38:homeY;
   const tau=2*Math.PI;
   g.save();g.translate(cx,cy);g.globalAlpha=Math.min(1,(1-t)*5);g.lineCap="round";
   function line(c,width,...points){g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);g.stroke()}
   function ring(x,y,r,h,c,width=3,start=0,end=tau){g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.ellipse(x,y,r,h,0,start,end);g.stroke()}
   function light(x,y,r,c){const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,"#ffffff");q.addColorStop(.24,c);q.addColorStop(1,c+"00");g.fillStyle=q;g.fillRect(x-r,y-r,2*r,2*r)}
   if(follow){
     const c={guard:"#ffc851",dome:"#a781ff",heal:"#61ff95",rally:"#ff8044"}[kind];
     ring(0,0,50,17,c);ring(0,0,44,14,"#fff9c9",1.3);
     if(kind==="guard"||kind==="dome"){
       const r=64+3*Math.sin(t*35);
       const q=g.createRadialGradient(0,-65,20,0,-65,84);q.addColorStop(0,c+"00");q.addColorStop(1,c+"66");
       ring(0,-65,r,84,c);g.fillStyle=q;g.fill();
       ring(0,-65,r-5,78,"#ffffff",2,3.55,4.52)
     }
     for(let j=0;j<9;j++){
       const a=t*7+j*tau/9,x=Math.cos(a)*49,y=-((j*37+t*(kind==="heal"?120:490))%116);
       light(x,y,10,c);if(kind==="heal"){line(c,3,x-5,y,x+5,y);line(c,3,x,y-5,x,y+5)}
       if(kind==="rally")line(c,2,x-4,y,x,y-6,x+4,y)
     }
   }else if(kind==="cyclone"||kind==="quake"){
     for(let j=0;j<4;j++){
       const r=25+((t*103+j*24)%94),a=t*9+j*tau/4;
       if(kind==="cyclone"){ring(0,-r*.45,r,.46*r,"#53cfff",7,a,a+3);ring(0,-r*.45,r+3,.46*r,"#e5ffff",2,a,a+3)}
       else ring(0,0,r,r*.75,"#ffa63d",3)
     }
     if(kind==="quake")for(let j=0;j<10;j++){g.rotate(tau/10);line("#ff803c",6,0,20,8,39,-6,53,0,95*t+12);line("#ffef9e",2,0,20,8,39,-6,53,0,95*t+12)}
   }else{
     let last=[0,-74];
     for(const [gx,gy] of o.targets){
       const x=gx*44+22-cx,y=gy*44+38-cy;
       if(kind==="bolt"){
         const pts=[...last];
         for(let j=1;j<10;j++)pts.push(last[0]+(x-last[0])*j/10+Math.sin(j*31+t*40)*10,last[1]+(y-42-last[1])*j/10+Math.cos(j*7+t*34)*13);
         pts.push(x,y-42);line("#276bff",10,...pts);line("#f5ffff",3,...pts);light(x,y-42,39,"#48cfff");last=[x,y-42]
       }else if(kind==="comet"){
         for(let j=9;j>=0;j--){const u=Math.max(0,Math.min(1,t*1.6-j*.034));light(x*u,-74+(y+32)*u-28*Math.sin(u*Math.PI),24-j*2,"#b349ff")}
         if(t>.55)ring(x,y-42,80*(t-.55),65*(t-.55),"#ffdfff")
       }else if(kind==="frost"){
         ring(x,y,34,11,"#55eaff");
         for(let j=-2;j<=2;j++){
           const h=(46-6*Math.abs(j))*Math.min(1,t*6);
           g.beginPath();g.moveTo(x+j*12-7,y);g.lineTo(x+j*16,y-h);g.lineTo(x+j*12+6,y);
           g.fillStyle="#49cfffcc";g.fill();g.strokeStyle="#d5ffff";g.lineWidth=2;g.stroke()
         }
       }else{
         const a=t*2;ring(x,y-46,49,47,"#ff6431",12,a,a+2.6);ring(x,y-46,52,49,"#fff6b0",4,a,a+2.6);light(x,y-46,38,"#ff9322")
       }
     }
   }
   g.restore()
 }
 w.paintBaySkill=paint;
})(window);
