"use strict";
// Angles start south and advance clockwise on screen. Unit coordinates are anchored at the feet.
(function(root){
const TAU=Math.PI*2,ink="#221c31",gold="#ffc95c",ice="#80f6ff";
const types=["warrior","mage","goblin","orc","skeleton","wolf","spider","slime"];
const sheets=[],cache=new Map();
function attach(i,im){sheets[i]=im;cache.clear()}
if(typeof Image!=="undefined"){
 ["village_cast","village_beasts","armor","parts","armory"].forEach((name,i)=>{
  const im=new Image();im.onload=()=>attach(i,im);im.src="assets/"+name+".png"
 })
}
const boxes=[
[[69,12,158,231],[321,12,167,230],[549,12,160,230],[786,12,164,230],[1029,12,159,230]],
[[46,263,203,232],[302,262,199,232],[534,262,195,232],[770,262,193,232],[1010,260,191,235]],
[[46,517,202,208],[306,517,175,208],[549,518,155,206],[784,517,161,207],[1009,517,200,207]],
[[39,738,213,227],[304,739,186,226],[549,745,161,219],[776,739,163,225],[1008,739,200,224]],
[[73,991,152,223],[322,992,157,221],[547,995,159,218],[784,995,153,223],[1027,992,153,228]],
[[62,24,213,315],[358,57,247,276],[643,84,318,243],[989,75,277,243],[1367,69,207,265]],
[[48,398,242,213],[361,401,237,206],[664,409,266,190],[1002,412,240,188],[1342,410,229,202]],
[[46,693,245,239],[362,697,248,233],[686,699,241,233],[1007,704,244,228],[1328,701,246,229]]
];
const gear=[
[[32,11,224,211],[283,8,228,216],[549,11,168,210],[779,12,178,212],[1030,13,172,218]],
[[38,238,199,216],[292,237,201,218],[561,237,148,215],[799,236,157,218],[1041,241,150,220]],
[[48,472,178,218],[301,472,169,218],[563,472,145,217],[810,466,133,224],[1053,473,124,220]],
[[31,706,228,215],[283,706,229,212],[552,708,165,209],[780,709,187,211],[1027,710,180,216]],
[[79,931,121,287],[338,931,101,285],[564,950,114,242],[781,931,188,280],[1032,939,183,267]],
[[51,12,305,363],[469,10,270,365],[875,9,219,352],[1341,10,94,362],[1649,36,276,302]],
[[39,401,336,362],[447,398,311,358],[822,399,334,362],[1232,391,316,367],[1644,407,269,352]],

];
function piece(g,row,col,u,v,w,h,mirror=false,angle=0){
 const im=sheets[row<5?2:3];if(!im)return;
 const [x,y,sw,sh]=gear[row][col];
 g.save();g.translate(u,v);g.rotate(angle);if(mirror)g.scale(-1,1);
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";
 g.drawImage(im,x,y,sw,sh,-w/2,-h/2,w,h);g.restore()
}
function segment(g,col,start,finish,width){
 const x=finish[0]-start[0],y=finish[1]-start[1];
 piece(g,5,col,start[0]+x/2,start[1]+y/2,width,Math.hypot(x,y)+6,false,Math.atan2(y,x)-Math.PI/2)
}
function sprite(g,k,d,w,h,bottom){
 const i=types.indexOf(k),im=sheets[i<5?0:1];
 if(!im)return false;
 const j=d>4?8-d:d;
 const [x,y,sw,sh]=boxes[i][j];
 g.save();if(d>0&&d<4)g.scale(-1,1);
 g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";
 const width=Math.min(w,sw*h/sh);
 g.drawImage(im,x,y,sw,sh,-width/2,bottom-h,width,h);g.restore();return true
}
// Each track runs from ready through contact (4) to recovery (8).
// Travel is in local facing direction. Rise moves hips, not the planted foot.
const tracks={
 warrior:{travel:[0,-2,-5,-3,10,12,8,3,0],rise:[0,-1,-3,0,1,-2,-1,0,0],reach:[1,-3,-9,4,22,17,11,5,1],hand:[0,-5,-16,-23,-10,2,2,-1,0],blade:[0,-.48,-1.05,-.32,1.42,2.24,2.48,1.62,0]},
 mage:{travel:[0,-1,-3,-3,1,3,2,1,0],rise:[0,1,3,5,4,2,1,.5,0],reach:[13,9,5,11,20,19,17,14,13],hand:[0,-5,-12,-14,-9,-5,-2,0,0],blade:[.42,.09,-.24,.15,.98,1.05,.74,.56,.42]},
 goblin:{travel:[0,-2,-5,-4,7,9,6,2,0],rise:[0,-3,-4,-1,4,2,-3,-2,0],reach:[10,2,-10,-15,17,23,14,6,10],hand:[0,-6,-15,-22,-19,-7,0,2,0],blade:[.3,-.4,-1,-.8,1,1.6,1,.6,.3]},
 orc:{travel:[0,-2,-4,-2,6,8,7,3,0],rise:[0,-4,0,3,-5,-7,-5,-2,0],reach:[18,13,5,1,21,19,16,15,18],hand:[0,-7,-21,-28,3,6,4,1,0],blade:[.8,.28,-.45,-.84,1.98,2.15,1.96,1.38,.8]},
 skeleton:{travel:[0,-1,-5,-6,14,12,4,0,0],rise:[0,-1,-3,-3,-2,-3,-2,-1,0],reach:[13,9,2,0,25,24,12,9,13],hand:[0,-3,-6,-8,-7,-7,-5,-2,0],blade:[.5,.9,1.4,1.52,1.57,1.57,1.4,1,.5]},
 wolf:{travel:[0,-2,-7,-4,11,20,12,4,0],rise:[0,-3,-7,-3,9,6,-5,-2,0]},
 spider:{travel:[0,-1,-4,-6,6,4,2,1,0],rise:[0,1,4,7,-4,-2,-1,0,0]},
 slime:{travel:[0,0,-2,-3,5,6,2,1,0],rise:[0,0,0,0,4,2,0,0,0],shape:[0,-4,-12,-15,13,7,-6,2,0]}
};
function sample(values,f){
 const i=Math.min(7,Math.floor(f)),t=f-i;
 return values[i]+(values[i+1]-values[i])*t
}
// Constant backwards speed during contact, smooth return through the air.
function gait(t){
 const u=(t+2)%1;
 return u<.5?[1-4*u,0]:[-Math.cos((u-.5)*TAU),Math.sin((u-.5)*TAU)]
}
const dye=["#65d77f","#62bfff","#ff6736","#74efff","#c787ff","#ffdb69"];
const slotIndex=o=>Number.isInteger(o?.art)&&o.art>=0&&o.art<36?o.art:-1;
function gearColor(o){return dye[Math.floor(slotIndex(o)/6)]}
const atlasIcons=new Map();
function gearCell(i){
 const row=Math.floor(i/6),center=[122,317,523,734,940,1144][i%6];
 const top=[0,208,412,615,810,1009,1225],h=top[row+1]-top[row];
 return [Math.round(center-h/2),top[row],h,h];
}
function gearSprite(i){
 if(!sheets[4]||i<0)return null;
 if(atlasIcons.has(i))return atlasIcons.get(i);
 // Remove only the connected navy backdrop of this inventory cell.
 const c=document.createElement("canvas");c.width=c.height=209;
 const t=c.getContext("2d");t.drawImage(sheets[4],...gearCell(i),0,0,209,209);
 const pix=t.getImageData(0,0,209,209),a=pix.data,q=[0];
 for(let k=0;k<q.length;k++){
   const j=q[k],p=j*4;
   if(!a[p+3]||a[p]>21||a[p+1]>24||a[p+2]>56)continue;
   a[p+3]=0;q.push(j-209,j+209,j-1,j+1)
 }
 t.putImageData(pix,0,0);atlasIcons.set(i,c);return c
}
function render(g,kind,d,mode,frame,gear){
 const a=d*Math.PI/4,fx=-Math.sin(a),fy=Math.cos(a),side=Math.abs(fy)<.2,back=fy<-.2;
 const run=mode==="walk",hit=mode==="attack",cycle=frame*TAU/8,step=run?-Math.cos(cycle):0;
 const pose=k=>hit?sample(tracks[kind][k],frame):0;
 const travel=pose("travel"),strike=travel/11,swing=hit&&tracks[kind].blade?pose("blade"):0;
 const charge=hit?Math.sin(frame*Math.PI/8):0;
 const lift=hit?pose("rise"):run?1.4-Math.cos(2*cycle)*1.35+.3*Math.sin(cycle):Math.sin(cycle)*1.2;
 const x=fx*travel,y=fy*travel*.62-lift;
 function fill(c){if(Array.isArray(c)){const q=g.createLinearGradient(0,c[0],0,c[1]);q.addColorStop(0,c[2]);q.addColorStop(1,c[3]);return q}return c}
 function end(c,b=ink,w=1.9){if(c){g.fillStyle=fill(c);g.fill()}if(b){g.lineWidth=w;g.strokeStyle=b;g.stroke()}}
 function oval(u,v,r,s,c,b,w,rot=0){g.beginPath();g.ellipse(u,v,r,s,rot,0,TAU);end(c,b,w)}
 function line(c,w,...pts){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);end(null,c,w)}
 function poly(c,...pts){g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();end(c)}
 function gem(u,v,r,col=ice){poly(col,u,v-r,u+r*.74,v,u,v+r,u-r*.74,v);line("#fff",1.3,u-r*.35,v,u,v-r*.62)}
 function joint(u,v,b,fn){g.save();g.translate(u,v);g.rotate(b);fn();g.restore()}
 function limb(c,w,...pts){line(ink,w+3,...pts);line(c,w,...pts)}
 g.save();g.lineJoin=g.lineCap="round";
 const shadowX=kind==="wolf"?fx*travel:0,shadowY=kind==="wolf"?fy*travel*.62:0;
 const shadowScale=1-Math.max(0,lift)*.02;
 oval(shadowX,shadowY,26*shadowScale,7,"#100e2530",null);oval(shadowX,shadowY,18*shadowScale,5,"#160d215e",null);
 g.translate(x,y);
 if(kind==="slime"){
   const h=32+step*4+lift+pose('shape');
   g.translate(fx*strike*4,0);g.scale(1-(h-32)/92,h/32);
   if(!sprite(g,kind,d,51,42,3)){
   oval(0,-14,22,17,[-30,2,"#b5ffe7","#049bb9"]);
   oval(-7,-23,8,4,"#ecfff7",null,0,-.3);
   oval(7,-26,3,2,ice,null);oval(-11,-9,4,3,"#1390bd",null);
   if(!back)for(const z of [-1,1]){if(side&&z*fx<0)continue;oval(fx*13+z*6,-13+fy*3,2.4,4,ink,null)}
   gem(fx*13,-19+fy*4,4,"#ffd257");
   oval(-fx*12,-8-fy*4,4,3,"#59dff5",null);
 }
 }else if(kind==="spider"||kind==="wolf"){
   const spider=kind==="spider",grey="#7285a5",legs=spider?8:4;
   const pr=(across,front,h)=>[across*fy+front*fx,front*fy*.57-across*fx*.57-h];
   if(!spider&&!sheets[1]){
    const t=pr(0,-11,19),u=pr(6*step,-31,30+lift),v=pr(4*step,-40,32+lift);
    if(sheets[3])segment(g,1,v,t,16);
    else {limb("#48526c",11,...t,...u);limb("#b8cdea",8,...u,...v);line("#ecf5ff",3,...t,...u,...v)}
   }
   // Opposing diagonal pairs, with a folded hock on each hind leg.
   function wolfLeg(z,front){
     const phase=frame/8+(z===front?0:.5)+(front<0?.045:0);
     const [move,air]=run?gait(phase):[0,0];
     const spring=hit?sample([0,0,0,.2,1,.9,.15,0,0],frame):0;
     const tuck=hit?sample([0,1,4,2,0,0,3,1,0],frame):0;
     const forward=front*11+move*9+front*spring*7;
     const paw=pr(z*8,forward,air*6-lift+spring*11);
     const shoulder=pr(z*7,front*11,20);
     const knee=pr(z*8,front*11-front*(2+air*2+tuck*.5)+move*5,11+air*5+spring*3);
     const ankle=pr(z*8,forward-1.6-(front<0?2:0),5+air*6-lift+spring*11);
     const far=z*fx>0||(!side&&front*fy<0);
     const pelt=far?"#69657b":"#9d98b2",white=far?"#c5bfcd":"#fff7ec";
     limb(pelt,front<0?10:9,...shoulder,...knee);
     limb(pelt,7,...knee,...ankle);
     line(pelt,5,...shoulder,...knee,...ankle);
     line(white,3.8,knee[0]-1,knee[1]+1,ankle[0]-1,ankle[1]);
     joint(...ankle,fx*move*air*.36,()=>{
       const dx=paw[0]-ankle[0],dy=paw[1]-ankle[1];
       limb(white,5,0,0,dx,dy-2);
       oval(dx,dy-1.6,6,4.2,white,ink,1.6);
       line(white,3,0,0,dx,dy-3);
       for(const j of [-1,1])line("#81798d",1,dx+fx+j*1.5,dy-1.5,dx+fx+j*1.9,dy+.6)
     })
   }
   function feet(near){
    if(!spider){for(const z of [-1,1])for(const front of [-1,1])if((pr(z*8,front*12,0)[1]>0)===near)wolfLeg(z,front);return}
    for(let i=0;i<legs;i++){
      const z=i%2?1:-1,q=Math.floor(i/2);
      const f=spider?(q-1.5)*7:(q-.5)*23;
      const phase=cycle+q*.36,pair=(q%2?1:-1)*z;
      const k=run?Math.sin(phase)*pair:0,up=run?Math.max(0,Math.cos(phase)*pair):0;
      const lateral=spider?z*(35-Math.abs(q-1.5)*5):z*8;
      const ankle=pr(lateral,f*2+k*5+charge*Math.max(0,q-2)*6,up*6-lift+charge*Math.max(0,q-2)*14);
      if((pr(lateral,f,0)[1]>0)!==near)continue;
      if(spider){
        const hip=pr(z*7,f*.8,14),knee=pr(z*(24-Math.abs(q-1.5)*3),f*1.6+k*2,22+up*2);
        limb("#512665",3.7,...hip,...knee);
        line("#c885de",1.2,hip[0],hip[1]-1,knee[0],knee[1]-1);
        joint(...knee,Math.atan2(ankle[1]-knee[1],ankle[0]-knee[0])-Math.PI/2,()=>{
          const l=Math.hypot(ankle[1]-knee[1],ankle[0]-knee[0]);
          poly("#51245f",-2.5,0,2.5,0,1.6,l*.65,0,l,-1.7,l*.53);
          line("#d274df",1,-1,2,-.6,l*.52)
        });
        oval(...knee,3.2,3,"#892f79",ink,1.5);oval(knee[0]-1,knee[1]-1,1.2,1,"#ffcaee",null)
      }
    }
   }
   function body(){
    if(spider&&sheets[1])return;
    if(!spider&&sheets[3])return piece(g,5,0,...pr(0,-5,20),32+Math.abs(fx)*15,34,fx<0);
    oval(...pr(0,-6,20),15+Math.abs(fx)*6,14,spider?[-36,-6,"#9960b5","#392141"]:[-33,-7,"#adbcd6","#49506a"]);
    if(spider)gem(...pr(0,-9,30),7,"#fb565e")
   }
   function head(){
    const [u,v]=pr(0,16+strike*5,spider?16:27-strike*4);
    joint(u,v,0,()=>{
     if(spider&&sheets[1])return;
     if(!spider&&sprite(g,kind,d,46,41,15))return;
     if(!spider)for(const z of [-1,1]){poly(grey,4*z,-9,14*z,-22,14*z,-1);line("#ff9c9b",2,10*z,-9,12*z,-14)}
     oval(0,0,spider?12:15,12,spider?"#352240":grey);
     if(!spider){poly("#e1e6f4",-15,1,-17,9,-7,7,-4,13,5,11,12,6,17,8,14,1)}
     if(back)return;
     for(const z of [-1,1]){
      if(side&&z*fx<0)continue;
      oval(z*6+fx*7,-2,3.3,3.1,spider?"#ff465b":"#ffd859");
      if(spider){oval(z*3+fx*7,-6,2,1.8,"#ff9463");poly("#faf4ce",z*4,4,z*9,4,z*6,13+strike*5)}
     }
     if(!spider){oval(fx*14,5,8,5+Math.max(0,strike)*4,"#f8f3df");oval(fx*17,3,4,3,ink,null)}
    })
   }
   feet(false);
   if(sheets[1]&&!spider){
     feet(true);joint(fx*strike*2,-16+fy*strike*2,step*.04+fx*strike*.057,()=>sprite(g,kind,d,74,side?49:55,6));
   }else{
   if(spider&&sheets[1])joint(fx*strike*6,-15+fy*strike*6,step*.045,()=>sprite(g,kind,d,50,37,11));
   if(back){head();body()}else{body();head()}feet(true)
   }
 }else{
   const mage=kind==="mage",orc=kind==="orc",gob=kind==="goblin",bone=kind==="skeleton",human=mage||kind==="warrior";
   const skin=orc?"#799642":gob?"#83c75c":bone?"#f7e9be":"#ffcf99";
   const main=mage?"#7143be":gob?"#b55228":orc?"#8b3032":bone?"#647786":"#1960b2";
   const dark=mage?"#352166":human?"#132e61":"#493039",trim=mage?"#ffe588":gold;
   const hair=mage?"#dce4ff":"#75381d";
   const wide=orc?1.15:gob?.86:1;
   g.scale(wide,gob?.82:orc?1.08:1);
   const cx=-fx*10+step*2,cy=-11-fy*6;
   if(!sheets[2]&&human&&!back)poly(dark,-12,-43,12,-43,cx+17,cy,cx+6,cy-3,cx,cy+3,cx-18,cy);
   // Foot contact is opposite the passing leg. Cancel the torso bob at the sole.
   const nearSide=fx>0?-1:1;
   const sole=orc?"#493338":mage?"#362052":"#48292b";
   const leather=mage?"#8153c9":orc?"#8793a7":"#a9552f";
   const highlight=mage?"#d4abff":orc?"#e1edfc":"#f5ae60";
   const span=orc?10:gob?8:mage?7:8;
   function foot(z){
     const [phase,up]=run?gait(frame/8+(z<0?.5:0)):[0,0];
     const stride=phase*(gob?11:orc?9:10)+(!run&&side?z*3:0);
     const shift=hit?(z<0?.22:-.92)*travel:0;
     const px=fy*z*span+fx*(stride+shift),py=-fx*z*3+fy*(stride+shift)*.5+lift/(gob?.82:orc?1.08:1)-up*6-(hit&&z<0?Math.max(0,Math.sin((frame-1)*Math.PI/3))*3:0);
     const kneeX=z*6*fy+fx*((stride+shift)*.55+up*5+2);
     const kneeY=py*.52-13-up*1.5;
     const leg=bone?"#ffedc5":gob?"#88b541":mage?"#403366":orc?"#61363a":"#273959";
     limb(leg,bone?4:orc?10:7,z*6*fy,-25,kneeX,kneeY,px,py-5);
     if(bone){
       oval(kneeX,kneeY,3.8,3,"#ffe7b5",ink,1.3);
       line("#b79c72",1,kneeX+1,kneeY+2,px+1,py-4)
     }
     joint(px,py,fx*up*phase*.46,()=>{
       const toe=fx*4+z*fy*fy*1.4;
       if(gob||bone){
         if(gob){limb("#79402a",3,-3,-9,3,-9);line("#fed889",1,-3,-10,2,-10)}
         oval(toe*.5,-3,6+Math.abs(fx),3.7,leg);
         for(let j=-1;j<2;j++){
           const p=toe+j*3.1;
           if(!back)oval(p,-2.4,1.9,2.1,bone?leg:"#c7dd70",ink,1);
           else line(bone?"#b9986d":"#628939",1,p,-4,p,-2)
         }
         return
       }
       const w=orc?6.6:mage?4.7:5.4;
       poly([-15,-2,leather,sole],-w,-14,w,-14,w-1,-5,w+toe,-2,-w,-2);
       oval(toe,-3.3,w+1,3.9,[-7,1,leather,sole],ink,1.6);
       line(ink,1.8,toe-w,-1,toe,.2,toe+w,-1);
       line(highlight,1.2,toe-3,-4.7,toe,-5.7,toe+2,-5.3);
       poly(orc?"#606978":mage?"#573292":"#74351f",-w-1,-14,w+1,-14,w,-10,0,-9,-w,-10);
       line(orc?highlight:gold,1.3,-w,-13,0,-12,w,-13);
       if(orc){for(const k of [-3,3])oval(k,-11,1,1,gold,null)}
       else if(mage)gem(0,-10,2.6,ice);
       else line("#ebb969",1.5,-2,-10,-2,-12,1,-12,1,-10)
     })
   }
   foot(-nearSide);foot(nearSide);
   if(sheets[0]){
     // Palettes follow the jacket on each directional sprite.
     const [fabric,shade,edge]=gearColor(gear?.armor)?[gearColor(gear.armor),"#202338","#ffe8a6"]:mage?["#7545b8","#372053","#ffdb76"]:
       gob?["#996039","#4b2b23","#e1a05b"]:orc?["#a54239","#4b2027","#e8bc78"]:
       bone?["#47557a","#22243c","#96aaca"]:["#2373bf","#112d61","#b5e0ff"];
     function coat(){
       // The waist follows the body. The weighted hem trails the stride.
       const tail=(run?-Math.cos(cycle-.65)*2.1:0)-fx*(strike*4+(run?2:0));
       const length=(mage?14:bone?12:orc?10:gob?9:9)-Math.abs(step)*1.3;
       const seam=fx*(side?10:8);
       const waist=(side?10:orc?18:gob?13:14);
       const hem=waist+(mage?6:3);
       const cloth=[-3,length,fabric,shade];
       if(orc){
         for(const z of [-1,1]){
           const h=length-z*step*fy*1.6;
           joint(z*waist*.69,0,-z*.14+tail*.045,()=>{
             poly([-3,h,"#9d4342","#4c2226"],-7,-5,7,-5,7,h-1,0,h+1,-7,h-1);
             for(const v of [1,5])line("#da9066",1.3,-6,v,0,v+1,6,v);
             for(const k of [-5,5])oval(k,2,1,1,gold,null)
           })
         }
         poly(cloth,-6,-5,6,-5,tail+6,length-1,tail,length+2,tail-6,length-1);
         line(edge,1.3,tail-5,length-2,tail,length+1,tail+5,length-2)
       }else if(mage||back){
         g.beginPath();g.moveTo(-waist,-6);g.lineTo(waist,-6);
         g.quadraticCurveTo(waist+1,4,tail+hem,length-2);
         g.quadraticCurveTo(tail,length+3,tail-hem,length-2);
         g.quadraticCurveTo(-waist-1,4,-waist,-6);end(cloth);
         for(const z of [-1,1])line(shade,1.4,z*waist*.55,0,z*hem*.62+tail,length-3);
         if(!bone){
           g.beginPath();g.moveTo(tail-hem+2,length-3.5);
           g.quadraticCurveTo(tail,length+1,tail+hem-2,length-3.5);end(null,edge,1.3)
         }
         if(mage&&!back)line(gold,1.3,seam,-2,tail+seam,length-1)
       }else{
         poly(shade,-waist,-6,waist,-6,tail+hem-2,length-3,tail,length-1,tail-hem+2,length-3);
         for(const z of [-1,1]){
           const drop=length-z*step*fy*1.6;
           const outer=tail+z*hem,inner=tail+seam+z*(human?5:3);
           g.beginPath();g.moveTo(seam,-4);g.lineTo(z*waist,-6);
           g.quadraticCurveTo(z*waist+tail*.3,3,outer,drop-2);
           if(bone||gob){
             g.lineTo(outer-z*4,drop+1);g.lineTo(outer-z*6,drop-3)
           }
           g.lineTo(inner,drop);
           g.quadraticCurveTo(seam+z*2,4,seam,-4);g.closePath();end(cloth,ink,1.5);
           line(edge,1.3,seam+z*1.5,0,inner+z*.8,drop-1.6,outer-z*2,drop-3);
           if(human)line("#439be7",1.4,z*waist*.79,-1,tail+z*hem*.78,drop-4);
           if(bone)poly(shade,outer-z*2,drop-3,outer-z*5,drop+2,outer-z*8,drop-3)
         }
       }
     }
     // The elbow bends away from the torso. Hands and weapons share a wrist pivot.
     function sleeve(z){
       const weapon=z===-1,grip=weapon&&(hit||mage||orc||bone||gob||slotIndex(gear?.weapon)>=0);
       const shoulder=z*(orc?16:12)*fy+step*1.6+fx*strike*2,v=-35-z*fx*3+step*z*1.4;
       const drive=weapon?strike*12:-strike*6;
       const swingArm=run?-z*Math.cos(cycle-.18)*(grip?6:9):0;
       const forward=hit?(weapon?pose("reach"):mage?8+charge*12:orc?pose("reach")*.74:2-strike*8):(grip?(orc?18:13):2)+swingArm;
       const elevation=hit?(weapon?pose("hand"):mage?-charge*12:orc?pose("hand")*.77:-charge*6):0;
       const across=z*(orc?22:18)*fy+(hit&&weapon&&kind==="warrior"?fy*sample([0,-3,-4,0,10,21,15,5,0],frame):0);
       const palmX=across+fx*forward;
       const palmY=-18-fx*z*3+fy*forward*.36-(grip?5:0)-Math.abs(swingArm)*.29+elevation;
       const dx=palmX-shoulder,dy=palmY-v;
       const bend=Math.max(1,Math.min(6,10-Math.hypot(dx,dy)*.37));
       const mx=shoulder+dx*.49+(z*fy-fx)*bend,my=v+dy*.49+bend*.8;
       const armColor=orc?"#576473":fabric;
       const width=mage?11:orc?11:gob?8:bone?8:9;
       limb(armColor,width-2,shoulder,v,mx,my,palmX,palmY);
       line(edge,1.3,shoulder-z*2,v,mx-z*2,my);
       // Align the flared cuff with the forearm, leaving just the grip exposed.
       const wrist=Math.atan2(palmY-my,palmX-mx)-Math.PI/2;
       const cuff=()=>{
         const w=width*.51+(mage?1.4:0),h=Math.max(6,Math.hypot(palmY-my,palmX-mx)+2);
         const rim=orc?"#dce4ec":edge;
         g.beginPath();g.moveTo(-w*.68,-h);
         g.quadraticCurveTo(-w*.75,-4,-w,-1);
         g.quadraticCurveTo(0,1.4,w,-1);g.lineTo(w*.68,-h);
         g.quadraticCurveTo(0,-h+1,-w*.68,-h);
         end(orc?[-h,0,"#a4a4b2","#373d51"]:[-h,0,fabric,shade],ink,1.35);
         line(rim,1.4,-w+.9,-3,0,-2,w-.9,-3);
         if(kind==="warrior")line("#418add",1.2,-w+1,-5,0,-4,w-1,-5);
         if(orc||mage)oval(0,-4,1.35,1.35,mage?ice:gold,ink,.7)
       };
       if(grip&&!(gob&&hit&&frame>=4)){
         const rest=d===7?-.68:fx*(orc&&!hit?.78:.48)-fy*.39;
         const angle=hit?(Math.abs(fx)<.1?-fy:Math.sign(fx))*swing:rest+step*.09;
         joint(palmX,palmY,angle,()=>{
           const weaponArt=gearSprite(slotIndex(gear?.weapon));
           if(weaponArt)g.drawImage(weaponArt,-28,-46,56,56);
           else if(sheets[2])piece(g,4,mage?1:gob?2:orc?3:0,0,gob?-6:mage?-11:-15,mage?18:gob?14:orc?27:16,mage?54:gob?21:orc?41:46);
           else limb("#9bc4de",3,0,4,0,-34);
           if(mage&&hit)oval(0,-31,10+strike*5,10+strike*5,"#74eaff44",ice,1.4)
         })
       }
       joint(palmX,palmY,wrist*.45,()=>{
         g.scale(grip?.8:.66,grip?.85:.73);
         const palm=bone?"#ffedcd":gob?"#9ec44c":orc?"#899c45":mage?"#f6c297":"#382630";
         const w=orc?5.8:mage?3.7:4.3;
         oval(0,0,w,grip?4:4.6,palm,ink,1.6);
         for(let j=-1;j<2;j++){
           const p=j*w*.53;
           if(grip||bone)oval(p,1,w*.29,2.4,palm,ink,.85);
           else if(j!==1)line("#251527ac",.9,p+1,1,p+1,3)
         }
         oval(-z*(w-.9),-.9,1.8,2.5,palm,ink,1,z*.52);
         line(bone?"#fff":human&&!mage?"#dfa76c":"#fff6b8",1.1,-2,-2,1,-2.5)
       })
       joint(palmX,palmY,wrist,cuff);
       if(!weapon&&gearColor(gear?.ring))gem(palmX,palmY,2.7,gearColor(gear.ring));
     }
     const front=fx>0||fy>.99?-1:1;
     const tucked=hit&&side&&frame<3.5&&!bone;
     const both=fy>.99||(hit&&!back&&fx<0&&!tucked);
     if(!both)sleeve(-front);
     if(tucked&&front===-1)sleeve(front);
     joint(step*1.1,-20,step*.038+fx*strike*.13,()=>{
       coat();
       sprite(g,kind,d,orc?60:mage?56:gob?57:46,mage?68:64,0);
       if(human&&gear){
         const chest=gearSprite(slotIndex(gear.armor));
         if(chest&&!back){
           const w=side?18:26;
           g.drawImage(chest,fx*6-w/2,-21,w,25);
         }
         const hat=gearSprite(slotIndex(gear.helmet));
         if(hat){
           const color=gearColor(gear.helmet);
           if(!mage&&!side&&!back)g.drawImage(hat,-25,-76,58,50);
           else{
             const u=fx*12,h=mage?-46:-49;
             line(ink,4,-16,h-1,0,h+1,16,h-1);
             line(color,2,-16,h-1,0,h+1,16,h-1);
             gem(u,h,4,color)
           }
         }
       }

     });

     if(both)sleeve(-front);
     if(!tucked||front!==-1)sleeve(front);
   }else{
   function arm(z){
     const sword=z===-1,reach=sword?strike*19:0;
     const handX=sword&&d===7 ? 22+fx*(step*3+reach) : z*(orc?22:19)*fy+fx*((sword?16:6)-z*step*5+reach);
     const handY=-28-z*fx*6+fy*(reach*.38-step*z*3)+(sword?swing*6:0);
     if(sheets[3]){
       const u=z*11*fy,v=-38;
       limb(bone?"#b69c76":dark,5,u,v,handX,handY);
       line(bone?skin:main,3,u-1,v,handX-1,handY);
       piece(g,6,4,.65*u+.35*handX,.65*v+.35*handY,10,12,z<0,Math.atan2(handY-v,handX-u)-Math.PI/2);
     }else limb(bone?skin:main,8,z*10*fy,-39,handX,handY);
     if(!sheets[2])joint(z*13*fy,-38-z*fx*4,z*.22,()=>{
       poly([-8,6,mage?"#d5a5ff":"#e7fcff",mage?"#582692":"#354263"],-9,3,-7,-5,0,-8,7,-5,9,3,0,6);
       line(trim,1.6,-8,2,0,5,8,2);line("white",1.4,-5,-4,0,-6);
       if(orc)poly("#fff0bd",0,-6,z*10,-15,z*6,-2)
     });
     if(sword)joint(handX,handY,(d===7?.49:fx*.47-fy*.32)+(Math.abs(fx)<.1?-fy:fx)*swing*1.48,()=>{
       if(sheets[2]){
         piece(g,4,mage?1:gob?2:orc?3:0,0,gob?-8:mage?-13:-17,mage?21:gob?18:orc?33:15,mage?60:gob?28:orc?47:49);
         if(mage&&hit)oval(0,-36,11+strike*5,11+strike*5,"#74eaff44",ice,1.4);
         return
       }
       limb("#8e5029",3,0,6,0,mage?-35:-11);
       if(mage){
         oval(0,-34,8,8,"#372068",trim,3);
         gem(0,-36,8);line("#ffdf90",1.7,0,-7,0,-24);gem(0,-24,4,"#9f68ff");line("#ffe388",2,-3,-18,3,-23);
         if(hit)oval(0,-36,10+Math.abs(strike)*6,10+Math.abs(strike)*6,"#74eaff44",ice,1.4)
       }else{
         if(orc){poly([-38,-13,"#fff7dd","#637289"],0,-37,16,-34,14,-13,-1,-19,-13,-14,-16,-33);line("#58362f",3,-11,-29,0,-31,10,-29);gem(0,-27,5,"#fe5415")}
         else{poly([-40,-9,"#faffff","#5dabda"],-4,-9,-3,-31,0,-40,4,-31,4,-9);line("#3573ac",1.7,2,-12,0,-35);line("white",1.5,-2,-12,0,-35)}
         limb(trim,2.8,-7,-9,7,-9);gem(0,-9,3)
       }
     })
     if(sheets[3])piece(g,6,4,handX,handY,12,12,z<0);else oval(handX,handY,5,5,bone?skin:"#734333");
     if(!sword&&!mage&&!gob){
       const u=handX,v=handY;
       if(orc&&sheets[2])return;
       if(sheets[2])return piece(g,4,4,u,v,25,30);
       poly([-45,-10,"#fff8c0","#bc6928"],u-12,v-8,u,v-12,u+12,v-8,u+10,v+6,u,v+16,u-10,v+6);
       poly([-41,-15,orc?"#b32927":bone?"#688193":"#2b8dcc","#192039"],u-9,v-6,u,v-9,u+9,v-6,u+7,v+5,u,v+12,u-7,v+5);
       line("#ffffff88",1.7,u-7,v-5,u,v-7,u+5,v-6);
       gem(u,v,6,orc?"#ff552a":ice)
     }
   }
   const near=fx>0||fy>.99?-1:1;
   arm(-near);
   if(sheets[2]){
     piece(g,back?3:side?2:d===0?0:1,types.indexOf(kind),0,mage?-27:-30,side?30:orc?45:39,mage?43:36,fx<0,step*.055)
   }else{
   poly([-47,-14,main,dark],-11,-44,11,-44, mage?18:13,mage?-7:-17,0,mage?-3:-14,mage?-18:-13,mage?-7:-17);
   for(let z of [-1,1]){
     line("#11133077",2,z*5,-33,z*9,mage?-11:-20);
     if(mage)line(trim,1.5,z*15,-11,0,-6)
   }
   limb("#61351f",3.3,-11,-23,0,-21,11,-23);
   gem(0,-21,4,trim);
   line(trim,1.4,-11,-18,0,-15,11,-18);
   if(!back){line("#edcc87",3,-10,-40,fx*6,-30,10,-40);gem(fx*7,-31,5)}
   if(human&&back)poly(main,-13,-42,13,-42,cx+17,cy,cx,cy+4,cx-17,cy);
   if(human&&back)gem(cx*.5,-25,7,trim);
   limb(mage?"#b988ee":human?"#ba302e":"#7f4828",6,-13,-43,0,-40,13,-43);
   }
   const hx=fx*2;
   joint(hx,-57+strike*2,step*.04,()=>{
     if(sprite(g,kind,d,mage?64:gob?66:orc?50:49,mage?53:gob?40:orc?44:46,17))return;
     if(gob||orc)for(const z of [-1,1]){poly(skin,12*z,-3,31*z,-11,22*z,2,13*z,6);line("#b46c42",2,17*z,0,24*z,-6)}
     oval(0,0,19,17,skin);
     if(human){
       oval(-fx*4,-6,21,18,[-25,12,mage?"#ffffff":"#c26c32",hair]);
       if(!back)oval(fx*5,3,16,14,skin);
     }
     if(!back){
      const look=fx*10;
      for(const z of [-1,1]){
       if(side&&fx*z<0)continue;
       const ex=look+z*(side?2:7);
       oval(ex,4,bone?5:3.3,bone?5:5,ink,null);
       oval(ex,5,2,2.8,human?(mage?ice:"#5abaff"):"#ff7638",null);
       oval(ex-.7,2,1.1,1.1,"white",null);
       line(ink,2.1,ex-4*z,-1,ex+3*z,-3);
       if(orc||gob)poly("#fff9d6",ex-3,12,ex+2,12,ex+z*3,6)
      }
      line(ink,1.4,look-3,11,look,12,look+3,10);
      if(bone)for(const k of [-4,0,4])line(ink,1.6,look+k,10,look+k,14)
     }
     if(human){
      poly(hair,-21,5,-24,-10,-18,-9,-20,-18,-11,-16,-7,-27,-2,-19,10,-24,8,-19,20,-16,24,-6,19,-7,18,5,11,-6,4,2,5,-6,-5,2,-4,-7,-13,1,-14,-5);
      line(mage?"white":"#ec9943",2.3,-17,-11,-11,-15,-6,-13,1,-17);
      if(back){oval(0,3,18,13,hair,null);line(mage?"#abb8e6":"#54271d",2,-10,5,-6,10,-1,6,4,11,9,6)}
     }
     if(mage){
      poly([-39,-8,"#8660d3","#362563"],-22,-10,-9,-33,6,-41,18,-34,9,-32,22,-9);
      oval(0,-10,29,6,"#492a7d",ink,2,-.04);
      line(gold,2.5,-22,-12,-2,-9,21,-12);gem(fx*12,-11,6)
     }
     if(orc||bone){poly(bone?"#59748c":"#773236",-19,-2,-16,-14,0,-21,15,-14,19,-2,0,-5);
      line(trim,2,-17,-5,0,-8,17,-5);gem(fx*11,-10,4,"#ff7956")}
     if(gob)limb("#bf3733",4,-16,-10,3,-8,18,-10)
   });
   arm(near);
   }
 }
 g.restore()
 if(hit&&frame>=4&&frame<7.75){
   const t=(frame-4)/4;
   g.save();g.translate(0,kind==="slime"?-14:kind==="spider"?-20:kind==="wolf"?-24:-31);
   g.rotate(a);g.globalAlpha=Math.min(1,(1-t)*2);
   const r=27+32*t;
   if(kind==="warrior"){
     g.rotate((t-.35)*1.5);
     g.beginPath();g.arc(0,12,41,.63,2.52);g.arc(0,6,41,2.52,.63,true);end("#fff2b7",null);
     g.beginPath();g.arc(0,12,44,.85,2.45);end(null,"#fff",1.3)
   }else if(kind==="skeleton"){
     for(const z of [-1,1])line("#84ddff",1.7,6*z,r-12,2*z,r+7);
     line("#f6ffff",2,-8,r+3,8,r+3);line("#ccfaff",2,0,r-10,0,r+10)
   }else if(kind==="mage"){
     for(let j=0;j<3;j++){
       const q=t*6+j*TAU/3;
       oval(Math.sin(q)*10,r+Math.cos(q)*6,3,3,"#a887ff","#eeeaff",1)
     }
     oval(0,r,8,8,"#48cfff","#fff",2);gem(0,r,5,"white")
   }else if(kind==="goblin"){
     if(t<.54){
       joint(0,26+t*45,t*9,()=>piece(g,4,2,0,0,14,21))
     }else{
       for(let j=0;j<8;j++){
         const q=j*TAU/8,u=10+(t-.54)*30;
         line(j%2?"#ff822d":"#fff488",3,Math.sin(q)*5,49+Math.cos(q)*5,Math.sin(q)*u,49+Math.cos(q)*u)
       }
     }
   }else if(kind==="orc"){
     g.rotate(-a);g.translate(fx*29,28+fy*10);g.scale(1,.43);
     oval(0,0,13+t*34,13+t*34,null,"#ffbc51",3);
     for(let j=0;j<7;j++){
       g.rotate(TAU/7);line("#672622",4,0,4,-4,12,1,16,0,17+t*21);
       line("#ff9538",1.6,0,4,-4,12,1,16,0,17+t*21)
     }
   }else if(kind==="spider"){
     line("#ecdfff",1,0,16,0,r);
     joint(0,r,t,()=>{
       const s=6+14*t;
       for(let i=0;i<8;i++){
         g.rotate(TAU/8);line("#f5dfff",1.3,0,0,0,s);
         for(const k of [.45,.85])line("#e9ccff",1,0,s*k,-s*k*.71,s*k*.71)
       }
     })
   }else if(kind==="wolf"){
     g.rotate(-a);
     g.translate(fx*(travel+2*strike+39),fy*(travel*.62+strike*2+32)-lift-6);
     g.rotate(a);
     const spread=9*Math.abs(1-3*t)+1;
     for(const z of [-1,1]){
       line("#ffe5a0",2.1,spread*z,-4,(spread+2)*z,1,spread*z,5);
       line("#fffbda",1.3,1.35*spread*z,-3,spread*z,0,1.35*spread*z,4)
     }
   }else{
     for(let j=-2;j<=2;j++){
       const h=5-Math.abs(j);oval(j*(3+t*10),r-4*j*j,h,h,"#9cf642","#eaffc7",1.3)
     }
   }
   g.restore()
 }
}

function draw(g,kind,x,y,d,mode,frame,scale=1,gear){
 const density=Math.min(2,Math.max(1,Math.ceil(Math.abs(g.getTransform?.().a||1)*scale)));
 const id=[density,kind,d,mode,frame,...["weapon","armor","helmet","ring"].map(k=>slotIndex(gear?.[k]))].join("/");
 let cv=cache.get(id);
 if(!cv){
  cv=document.createElement("canvas");cv.width=240*density;cv.height=184*density;
  const c=cv.getContext("2d");c.scale(density,density);c.translate(120,124);render(c,kind,d,mode,frame,gear);
  if(cache.size>=48)cache.delete(cache.keys().next().value);
  cache.set(id,cv);
 }
 g.drawImage(cv,x-120*scale,y-124*scale,240*scale,184*scale)
}
root.BayActors={render,draw,types,attach,gearCell};
})(typeof window==="undefined"?module.exports:window);
