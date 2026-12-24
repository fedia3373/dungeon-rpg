"use strict";
const assert=require("node:assert/strict");
const src=require("node:fs").readFileSync(require.resolve("../server_safe_rooms_patch"),"utf8");
const logic=src.slice(src.indexOf("  const powers="),src.indexOf("  function patchIncoming"));
const g={sharedMobs:[]},events=[];
new Function("g","TS","calcDir","validMapPosition","send","mitigate","persist",logic)(g,44,()=>6,()=>true,(_,e)=>events.push(e),(_,d)=>d,()=>{});
for(const k of require("../actors").BayActors.types.slice(2)){
 const m={gx:5,gy:5,skinId:"rig:"+k,dmg:10,alive:true};
 const p={hp:100,gx:6,gy:5,id:1},d={...p,id:2};
 const tick=t=>g.baySkill(m,p,[p,d],t,"default");
 events.length=0;
 assert(tick(1000),k);
 const t=m.cast.until;
 d.gx=12;
 assert(tick(t-1));assert.equal(p.hp,100);
 assert(tick(t));assert(p.hp<100,k);assert.equal(d.hp,100);
 assert.equal(events.some(e=>e.type==="bayWeb"),k==="spider");
 if(k==="wolf")assert.equal(m.gx,8);
 assert(!tick(t+1));assert(tick(12000));
 m.rootedUntil=14000;assert(!tick(13000));assert(!m.cast);
 assert(tick(24000));m.alive=false;assert(!tick(26000));assert(!m.cast);
}
console.log("6 skills: timing, dodge, cooldown, web, leap and interrupts OK");
