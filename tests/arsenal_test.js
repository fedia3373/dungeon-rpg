"use strict";
const vm=require("vm"),fs=require("fs"),assert=require("node:assert/strict"),src=fs.readFileSync("server_safe_rooms_patch.js","utf8");
const {BayActors}=require("../actors"),db=require("../items_db.json");
assert.equal(new Set(db.map(i=>i.art)).size,36);
let panel,box;
class Element{
 constructor(){this.children=[];this.dataset={};this.style={}}
 set innerHTML(t){this.html=t;if(t.includes("<section>")){panel=new Element();this.append(panel);if(t.includes("<button>"))panel.append(new Element())}}
 get firstChild(){return this.children[0]}
 append(...x){this.children.push(...x)}
 appendChild(o){this.append(o)}
 replaceChildren(){this.children=[]}
 remove(){panel=null}
}
const requests=[],document={createElement:()=>new Element(),head:new Element(),body:new Element(),querySelector:()=>panel,getElementById:()=>panel};
const w={document,BayActors,closeAllModals(){},isUiOpen:false,gameItemsDb:db,hero:{hp:50},getHeroClassId:()=>"warrior",getHeroGold:()=>24,socket:{readyState:1,send:s=>requests.push(JSON.parse(s))}};
w.window=w;vm.runInNewContext(fs.readFileSync("arsenal.js","utf8"),w);
w.openForge();assert.equal(panel.children[4].children.length,6);
panel.children[2].onclick();assert(requests.pop().kit);
panel.children[3].children[5].onclick();panel.children[4].children[5].onclick();assert.equal(requests.pop().itemId,"bay_5_5");
panel.firstChild.onclick();w.openSpellBook();assert.equal(panel.children.length,7);panel.firstChild.onclick();
for(const [mage,kinds] of [[false,["cleave","cyclone","guard","quake","rally"]],[true,["comet","frost","heal","bolt","dome"]]]){
 for(const [i,slot] of ["s1","s2","s3","s5","s6"].entries()){
  const p={id:1,gx:5,gy:5,heroClass:mage?"mage":"warrior",hp:50,maxHp:100},events=[];
  const g={players:new Map([[1,p],[2,{mapId:"elsewhere"}]]),sharedMobs:[6,6,6,6,13].map((gx,id)=>({gx,gy:5,id,alive:true,hp:100}))};
  const c={g,TS:44,state:{lastCombat:new Map()},persist(){},send:(pl,msg)=>{assert.equal(pl,p);events.push(msg)},sanitizeDmg:()=>10};
  vm.runInNewContext(src.slice(src.indexOf('  function rateOk'),src.indexOf('  function sanitizeDmg'))+src.slice(src.indexOf('  function castBay'),src.indexOf('  const powers=')),c);
  w.useHeroSkill(slot);const req=requests.pop();c.castBay(p,req);c.castBay(p,req);
  const hits=events.filter(m=>m.type==="bayCastFx");assert.equal(hits.length,1);assert.equal(hits[0].kind,kinds[i]);
  assert.equal(hits[0].targets.length,[1,4,0,mage?3:4,0][i]);assert.equal(g.sharedMobs[4].hp,100);
  if(kinds[i]==="heal")assert.equal(p.hp,85);
  if(kinds[i]==="frost")assert(g.sharedMobs[0].rootedUntil>Date.now());
  if(kinds[i]==="rally")assert(p.rallyUntil>Date.now());
  if(p.wardUntil)assert.equal(p.wardFactor,mage?.3:.5);
 }
}
console.log("OK · forge selections / book / 10 hero abilities / cooldown / range / room isolation");
