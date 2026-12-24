"use strict";
const vm=require('vm'),fs=require('fs'),assert=require('assert/strict'),path=require('path');
process.chdir(path.join(__dirname,'..'));
const files=Array.from(fs.readFileSync('index.html','utf8').matchAll(/<script src="([^"?]+)/g),m=>m[1]);
const read=f=>fs.readFileSync(f,'utf8');
for(const f of ['index.html',...files])assert.equal(read(f)===read('www/'+f),true,f);
const script=files.map(read).join('\n;\n');new vm.Script(script);
for(const f of fs.readdirSync('.').filter(f=>f.endsWith('.js')))new vm.Script(read(f),{filename:f});
const c={console,localStorage:{getItem(){return null},setItem(){}},setInterval(){},setTimeout(){},customWalls:new Set(),customTilesMap:{},customDecorMap:{},customOverMap:{},getEnemyAt(){return null},isBlocked(x,y){return x<0||y<0||x>=40||y>=40||c.customWalls.has(x+','+y)}};
c.window=c;vm.createContext(c);
for(const f of ['astar.js','smart_terrain_brushes.js','sheet_anim_addon.js'])vm.runInContext(read(f),c,{filename:f});
for(let i=0;i<9;i++){
 const m=i===4?require('../map_data.json'):require('../maps/bay_'+i+'.json'),im=fs.readFileSync('map_bgs/bay_'+i+'.png');
 assert.equal(im.readUInt32BE(16),1760);assert.equal(im.readUInt32BE(20),1760);
 c.customWalls=new Set(m.walls);
 for(const p of [...m.portals,...m.interactives])assert(c.findPathAStar(m.spawn.gx,m.spawn.gy,p.gx,p.gy,null,false).length>0,m.id);
}
const set={id:"road",slots:{center:"c",dot:"d",hline:"h",vline:"v",tl:"tl"}};
c.terrainBrushSets=[set];c.paintSmartTerrainAt(2,2);assert.equal(c.customTilesMap['2,2'].id,"d");
c.paintSmartTerrainAt(3,2);assert.equal(c.customTilesMap['2,2'].id,"h");
c.paintSmartTerrainAt(2,3);assert.equal(c.customTilesMap['2,2'].id,"tl");
delete c.customTilesMap['3,2'];c.recalcTerrainNeighbors(3,2,c.customTilesMap,set);assert.equal(c.customTilesMap['2,2'].id,"v");
const frames=Array.from({length:96},(_,n)=>({width:16,height:16,n}));c.getParsedSheetPack=()=>({frames,ready:true});
let drawn,flip;
const g={save(){flip=false},restore(){},translate(){},scale(x){flip=x<0},drawImage(cv){drawn=cv.n}};
for(const state of ['walk','attack'])for(let dir=0;dir<8;dir++){
 c.renderAdvancedSheetCharacter(g,{sheetMode:'set8x2',rows:6,cols:16},0,0,state,dir,false,1,1);
 assert.equal(drawn,dir*2+(state==='attack'?32:0));
 c.renderAdvancedSheetCharacter(g,{sheetMode:'dir8',rows:10,cols:4},0,0,state,dir,false,1,1);
 assert.equal(drawn,(Math.min(dir,8-dir)+(state==='attack'?5:0))*4);assert.equal(flip,dir>4)
}
console.log("OK ·",files.length,"scripts, Android mirrors, nine maps, A*, terrain joins, 32 motion cases");
