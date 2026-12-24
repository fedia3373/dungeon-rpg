"use strict";
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const code=fs.readFileSync('atmosphere_prefabs.js','utf8')
const world={location:{origin:"http://localhost"},Image:class{naturalWidth=1760},_customMapBgImages:{},canvas:{clientWidth:960,clientHeight:540},ZOOM:.75,hero:{x:0,y:0},MAP_COLS:40,MAP_ROWS:40,currentMapId:"default",currentMapCustomBgUrl:"/map_bgs/bay_4.png"}
world.window=world;vm.createContext(world)
vm.runInContext(code.slice(code.indexOf('  function getCustomMapBgImg'),code.indexOf('  // Синхронизируем customBgUrl')),world)
let calls=[]
world.drawRegion({drawImage(im){calls.push(im.src)}})
assert.equal(world.nearbyViews.length,3)
assert(calls.includes('http://localhost/map_bgs/hd_4.webp'))
assert.equal(new Set(calls).size,4)
world.hero={x:1700,y:1700};world.drawRegion({drawImage(){}})
assert.equal(Object.keys(world._customMapBgImages).length,4)
const g=fs.readFileSync('game.js','utf8')
for(const dpr of [1,1.5,2,3]){
 const c={window:{devicePixelRatio:dpr},canvas:{clientWidth:891,clientHeight:413},hero:{x:841,y:656},TILE_SIZE:44,OX:0,OY:0,ZOOM:.75,ctx:{fillRect(){},save(){},setTransform(...a){this.matrix=a}}}
 vm.runInNewContext(g.slice(g.indexOf("  const cw = canvas.clientWidth"),g.indexOf('ctx.fillStyle = "#10141c"')),c)
 const [sx,,,sy,x,y]=c.ctx.matrix
 assert(Math.abs((863*sx+x)-c.canvas.width/2)<=.5)
 assert(Math.abs((678*sy+y)-c.canvas.height/2)<=.5)
 assert.equal(c.canvas.width,Math.round(891*Math.min(dpr,2)))
}
let total=0,homes=0
for(let i=0;i<9;i++){
 const m=require(i===4?'../map_data.json':'../maps/bay_'+i+'.json')
 assert(fs.existsSync('map_bgs/hd_'+i+'.webp'))
 assert(m.scenery.length)
 for(const o of m.scenery){
   if(o.id<4)homes++
   if(o.id<12)assert(m.walls.includes(o.gx+','+o.gy))
   assert(!m.portals.some(p=>o.gx===p.gx&&o.gy===p.gy))
   total++
 }
}
assert.equal(homes,4);assert.equal(total,128)
console.log("128 objects, four houses, DPR 1–3, neighbour loading OK")
