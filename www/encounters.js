"use strict";
(()=>{
 const w=window, actors=w.BayActors;
 const names={wolf:"Волк · Бросок",goblin:"Гоблин · Бомба",slime:"Слизень · Кислота",skeleton:"Скелет · Костяной крест",spider:"Паук · Паутина",orc:"Орк · Раскол земли"};
 w.baySkins=Object.entries(names).map(([id,name])=>({id:"rig:"+id,name}));
 const colors={wolf:"#ffb243",goblin:"#ff6b30",orc:"#ff4347",skeleton:"#78e1ff",spider:"#cc91ff",slime:"#adff50"};
 w.bayEffects=[];
 function text(u,v,name,tint){
   ctx.font="bold 13px sans-serif";ctx.textAlign="center";ctx.textBaseline="bottom";
   ctx.strokeStyle="#161523";ctx.lineWidth=3.6;ctx.strokeText(name,u,v);ctx.fillStyle=tint;ctx.fillText(name,u,v)
 }
 function web(x,y){
   ctx.save();ctx.translate(x,y);ctx.scale(1,.54);ctx.strokeStyle="#f1d8ff";ctx.lineWidth=1.6;
   for(let i=0;i<8;i++){ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(32,0);ctx.stroke();ctx.rotate(Math.PI/4)}
   for(let r=9;r<32;r+=9){ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.stroke()}ctx.restore()
 }
 // Move the support foot back by the distance covered, independent of display FPS.
 const progress=new WeakMap();
 function locomotion(c,kind,scale,now){
   const key=c.motionOwner||c;
   let p=progress.get(key);
   if(!p){p={x:c.x,y:c.y,distance:0};progress.set(key,p)}
   const dx=c.x-p.x,dy=c.y-p.y;
   p.x=c.x;p.y=c.y;
   if(!c.moving||c.cast||c.isAttacking)return Math.floor(now/170)%8;
   const stride=({goblin:44,orc:36,spider:27,slime:48}[kind]||40)*scale;
   const distance=Math.hypot(dx,dy);
   if(distance<44)p.distance=(p.distance+distance)%stride;
   return Math.floor(p.distance*16/stride)/2
 }
 w.drawAdventurer=function(c){
   const kind=c===hero?w.getHeroClassId():c.heroClass==="mage"?"mage":"warrior";
   const x=c.x+OX+22,y=c.y+OY+42,now=Date.now();
   const owner=c.motionOwner||c,elapsed=now-owner.spellAt,casting=elapsed>=0&&elapsed<520;
   const mode=casting||c.isAttacking?"attack":c.moving?"walk":"idle";
   const gait=locomotion(c,kind,1.68,now);
   const frame=casting?Math.floor(elapsed/32.5)/2:mode==="attack"?Math.min(7.5,(c.atkFrame||0)*2+Math.floor((c.atkTimer||0)*.4)/2):gait;
   if(c.webUntil>now)web(x,y);
   actors.draw(ctx,kind,x,y,(casting?owner.spellDir:c.dir)||0,mode,frame,1.68,c.equip);
 };
 const old=w.drawChar;
 w.drawChar=function(c){
   const kind=c.skinId?.startsWith("rig:")?c.skinId.slice(4):"";
   if(!c.isEnemy||c.isNpc||!names[kind])return old(c);
   if(!c.alive)return;
   if(!w.isEditorMode&&Number.isFinite(c.srvX)){
     c.x+=(c.srvX-c.x)*.42;c.y+=(c.srvY-c.y)*.42
   }
   const x=c.x+OX+22,y=c.y+OY+42,now=Date.now(),scale=1.48*(c.scale||1)*(c.isBoss?1.22:1);
   const gait=locomotion(c,kind,scale,now);
   const elapsed=now-(c.strikeAt||0);
   let mode=c.moving?"walk":"idle",f=gait;
   if(c.cast){
     mode="attack";
     f=Math.min(3.5,Math.floor(8*Math.max(0,now-c.castStart)/c.cast.duration)/2);
     c.releaseAt=0;c.pendingStrike=true
   }else if(c.rootedUntil>now){
     c.pendingStrike=false;c.releaseAt=0;c.strikeAt=0;mode="idle";f=0
   }else{
     if(c.pendingStrike){c.pendingStrike=false;c.releaseAt=now;c.strikeAt=0}
     if(c.releaseAt&&now-c.releaseAt<260){
       mode="attack";f=4+Math.floor((now-c.releaseAt)/32.5)/2
     }else if(c.strikeAt&&elapsed<520){
       mode="attack";f=Math.floor(elapsed/32.5)/2
     }
   }
   actors.draw(ctx,kind,x,y,c.dir||0,mode,f,scale);
   if(c.rootedUntil>now)web(x,y);
   const h=({slime:55,wolf:80,spider:56}[kind]||94)*scale;
   ctx.save();ctx.fillStyle="#221728";ctx.fillRect(x-23,y-h,46,6);ctx.fillStyle=c.isBoss?"#fc9e45":"#ff6165";
   ctx.fillRect(x-22,y-h+1,44*Math.min(1,c.hp/c.maxHp),4);
   text(x,y-h-2,c.cast?.label||c.mobName,c.cast?colors[kind]:"#fff3d4");ctx.restore()
 };
 w.drawEncounterZones=function(){
   if(w.isEditorMode)return;
   const now=Date.now();
   ctx.save();
   for(const c of enemies){
     if(!c.alive||!c.cast)continue;
     const pulse=(now-c.castStart)/c.cast.duration;
     ctx.fillStyle=ctx.strokeStyle=colors[c.cast.kind]||"#ff5555";
     for(const [gx,gy] of c.cast.cells){
       const x=OX+gx*44,y=OY+gy*44;
       ctx.globalAlpha=.24+.25*Math.min(1,pulse);ctx.fillRect(x,y,44,44);
       ctx.globalAlpha=.95;ctx.lineWidth=2;ctx.strokeRect(x+2,y+2,40,40);
       ctx.fillRect(x+2,y+38,40*Math.min(1,pulse),4)
     }
   }
   w.bayEffects=w.bayEffects.filter(o=>now-o.at<480&&o.mapId===w.currentMapId);
   for(const o of w.bayEffects){
     const t=(now-o.at)/480;ctx.globalAlpha=1-t;ctx.lineWidth=4;ctx.strokeStyle=colors[o.kind];
     for(const [x,y] of o.cells){
       ctx.beginPath();ctx.ellipse(x*44+22,y*44+22,8+21*t,5+17*t,0,0,Math.PI*2);ctx.stroke()
     }
   }
   ctx.restore()
 };
 // Landmarks are tied to the island's coordinates. The artwork supplies walls and roofs.
 function point(l){const n=w._lastMapData.regionIndex;return [(l.anchor[0]-240*(n%3))*44/6,(l.anchor[1]-240*Math.floor(n/3))*44/6]}
 const oldObs=w.drawAllObstacles;
 w.drawAllObstacles=function(){
   oldObs?.();
   const md=w._lastMapData;if(!md?.landmarks)return;
   ctx.save();
   for(const l of md.landmarks){
     const [x,y]=point(l);
     const dist=Math.max(Math.abs(hero.gx-l.gx),Math.abs(hero.gy-l.gy));
     if(w.isEditorMode||dist<=3)text(x,y-23,l.name,"#fff1c1");
     if(l.kind==="beacon"||l.kind==="inn"||l.kind==="cave"||l.kind==="temple"){
       const glow=l.kind==="temple"?"#85ffff":"#ffca50";
       ctx.save();ctx.globalAlpha=.35+Math.sin(Date.now()/440)*.16;ctx.shadowColor=glow;ctx.shadowBlur=14;ctx.fillStyle=glow;
       ctx.beginPath();ctx.arc(x,y-12,7,0,2*Math.PI);ctx.fill();ctx.restore()
     }
   }
   ctx.restore()
 };
 document.addEventListener("touchstart",e=>{
   const md=w._lastMapData,t=e.touches?.[0];
   if(e.target!==canvas||!t||w.isEditorMode||isUiOpen||!md?.landmarks||e.touches.length!==1)return;
   const n=md.regionIndex,x=((t.clientX-canvas.clientWidth / 2)/ZOOM+hero.x+22)*6/44+240*(n%3),y=((t.clientY-canvas.clientHeight / 2)/ZOOM+hero.y+22)*6/44+240*Math.floor(n/3);
   const l=md.landmarks.find(({rect:[a,b,c,d],kind})=>!["bridge","pier","fountain"].includes(kind)&&x>=a&&x<=c&&y>=b&&y<=d);
   if(!l)return;
   const gx=Math.floor(x/6)-40*(n%3),gy=Math.floor(y/6)-40*Math.floor(n/3);
   if(!isBlocked(gx,gy)||enemies.some(m=>m.alive&&m.gx===gx&&m.gy===gy))return;
   e.stopImmediatePropagation();hero.targetEnemy=null;hero.targetGx=l.gx;hero.targetGy=l.gy;
   w.spawnFloatingText?.(l.gx,l.gy,l.name,"#ffe7a4",1)
 },true)
})();
