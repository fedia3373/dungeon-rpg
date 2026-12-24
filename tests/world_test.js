"use strict";
const fs=require("fs"),path=require("path"),assert=require("assert/strict"),os=require("os"),{spawn}=require("child_process"),WebSocket=require("ws");
const root=path.resolve(__dirname,".."), tmp=fs.mkdtempSync(path.join(os.tmpdir(),"elveria-"));
const maps={default:require("../map_data.json")};
for(const n of fs.readdirSync(path.join(root,"maps")).filter(x=>x.endsWith(".json")))maps[n.slice(0,-5)]=require("../maps/"+n);
function route(m,start,end){
 const q=[[start.gx,start.gy,[]]],seen=new Set(m.walls);
 for(const [x,y,a] of q){
   if(x<0||y<0||x>=m.cols||y>=m.rows||seen.has(x+","+y))continue;
   seen.add(x+","+y);
   if(x===end.gx&&y===end.gy)return a;
   if(a.length&&m.portals.some(p=>p.gx===x&&p.gy===y))continue;
   for(const [u,v] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]])q.push([u,v,[...a,[u,v]]]);
 }
}
let count=0,broken=[];
for(const m of Object.values(maps)){
 for(const o of [...m.landmarks,...m.mobs])assert(route(m,m.spawn,o),m.id+" "+(o.name||o.mobName));
 for(const p of m.portals){
  const n=maps[p.targetMapId];assert(n);
  const target={gx:p.targetGx,gy:p.targetGy};
  if(!route(m,m.spawn,p)||!route(n,target,n.spawn))broken.push([m.id,p.gx,p.gy,n.id,p.targetGx,p.targetGy]);
  count++;
 }
}
console.log("routes",count,"unreachable",broken.length,broken.slice(0,12));
assert.equal(broken.length,0);
for(const f of fs.readdirSync(root).filter(x=>x.endsWith(".js")||['index.html','maps','www','map_data.json','items_db.json','skills_config.json','custom_anims.json','terrain_sets.json'].includes(x)))fs.cpSync(path.join(root,f),path.join(tmp,f),{recursive:true});
const password="Test-"+require("crypto").randomUUID(),port=32000+Math.floor(Math.random()*20000);
fs.writeFileSync(path.join(tmp,'players_data.json'), JSON.stringify({admin:{name:'Admin',hp:0,maxHp:100,level:1,mapId:'default',gx:19,gy:27}}));
const child=spawn(process.execPath,["server.js"],{cwd:tmp,env:{...process.env,NODE_PATH:path.dirname(path.dirname(require.resolve("ws"))),PORT:String(port),RPG_ADMIN_PASSWORD:password},stdio:["ignore","pipe","inherit"]});
let log="";child.stdout.on("data",b=>log+=b);
const delay=n=>new Promise(r=>setTimeout(r,n)),all=[];
async function until(fn){for(let i=0;i<240;i++){const v=fn();if(v)return v;await delay(20)}throw Error("timeout "+log.slice(-600))}
async function user(username,type="accountRegister"){
 const s=new WebSocket("ws://127.0.0.1:"+port);all.push(s);
 const q=[];s.on("message",raw=>{const m=JSON.parse(raw);if(m.type!=="mobsSync")q.push(m)});
 s.read=t=>until(()=>{let i=q.findIndex(m=>m.type===t);if(i!==-1)return q.splice(i,1)[0]});
 s.put=(type,params={})=>s.send(JSON.stringify({type,...params}));
 await s.read("authReady");s.put(type,{username,password});s.init=await s.read("init");s.q=q;return s
}
async function cross(a,m,pos,p){
 for(const [gx,gy] of route(m,pos,p))a.put("state",{state:{gx,gy,x:gx*44,y:gy*44,mapId:m.id}});
 a.put("switchMap",{mapId:p.targetMapId,gx:p.targetGx,gy:p.targetGy});
 const j=await a.read("mapUpdated");assert.equal(j.mapId,p.targetMapId);assert.deepEqual(j.forceSpawn,{gx:p.targetGx,gy:p.targetGy});return j;
}
(async()=>{
 await until(()=>log.includes("порту"));
 const web=await fetch("http://127.0.0.1:"+port);assert.equal(web.status,200);
 for(const [,file] of (await web.text()).matchAll(/<script src="([^"]+)/g))assert.equal((await fetch("http://127.0.0.1:"+port+"/"+file)).status,200,file);
 let a=await user("Путник");const b=await user("Admin","accountLogin");
 assert.deepEqual(a.init.forceSpawn,maps.default.spawn);
 const j={mapData:maps.default,forceSpawn:maps.default.spawn};
 const edge=j.mapData.portals.find(p=>p.targetMapId==="bay_7"&&route(j.mapData,j.forceSpawn,p));
 const k=await cross(a,j.mapData,j.forceSpawn,edge);
 assert.equal(b.init.profile.hp,0);
 await delay(4600);b.put("loadProfile");assert.equal((await b.read("playerProfile")).profile.hp,0);
 b.put("serverRespawn");assert.deepEqual((await b.read("mapUpdated")).forceSpawn,maps.default.spawn);
 assert.equal((await b.read("playerProfile")).profile.hp,100);
 b.put("adminAuth",{password});assert((await b.read("adminAuthResult")).ok);
 b.put("gmGetOnline");assert.equal((await b.read("gmOnlineList")).players.length,2);
 b.put("saveMap",{mapData:maps.default});await b.read("mapsList");await b.read("mapUpdated");await delay(100);
 assert(!a.q.some(m=>m.type==="mapUpdated"));a.close();await b.read("leave");
 a=await user("Путник","accountLogin");assert.equal(a.init.mapId,"bay_7");assert.deepEqual(a.init.forceSpawn,k.forceSpawn);
 b.put("gmAction",{action:"goto",targetId:a.init.id});assert.equal((await b.read("mapUpdated")).mapId,"bay_7");
 b.put("switchMap",{mapId:"default"});assert.equal((await b.read("mapUpdated")).mapId,"default");
 b.put("gmAction",{action:"broadcast",text:"Проверка"});assert.equal((await a.read("chat")).text,"Проверка");
 b.put("gmAction",{action:"summon",targetId:a.init.id});assert.equal((await a.read("mapUpdated")).mapId,"default");
 b.put("gmAction",{action:"give",targetId:a.init.id,gold:25});assert.equal((await a.read("playerProfile")).profile.gold,25);
 b.put("gmAction",{action:"heal",targetId:a.init.id});assert.equal((await a.read("hpSync")).hp,100);
 a.q.length=0;
 a.put("getItemsDb");assert.equal((await a.read("itemsDbSync")).items.length,36);
 a.put("bayPurchase",{kit:true});let profile=(await a.read("playerProfile")).profile;
 assert.equal(profile.bag.length,4);assert(profile.bayKit);await a.read("forgeNote");
 a.put("serverEquipToggle",{action:"equip",bagIndex:0});profile=(await a.read("playerProfile")).profile;
 assert.equal(profile.equip.weapon.art,0);await delay(260);
 a.put("bayPurchase",{kit:true});assert.match((await a.read("forgeNote")).text,/уже/);await delay(260);
 a.put("bayPurchase",{itemId:"bay_0_5"});assert.equal((await a.read("playerProfile")).profile.gold,1);
 a.put("bayCast",{slot:"s3"});assert.equal((await a.read("bayCastFx")).kind,"guard");
 a.close();await delay(250);a=await user("Путник","accountLogin");
 assert.equal(a.init.profile.equip.weapon.art,0);assert.equal(a.init.profile.gold,1);assert.equal(a.init.profile.bag.length,4);
 console.log("OK · HTTP / login / portal / edge / isolation / reconnect / GM");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{for(const s of all)s.terminate();child.on("exit",()=>fs.rmSync(tmp,{recursive:true,force:true}));child.kill()})
