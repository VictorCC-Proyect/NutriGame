"use strict";
/* =====================================================================
   mapa.js — mapa del hospital, colisiones, rutas (BFS), render en canvas
   y movimiento del personaje. Depende de juego.js (state, roomOpen, onZone).
   ===================================================================== */
const $=s=>document.querySelector(s);
/* ---------- 4. Mapa ---------- */
const TS=32,MW=40,MH=26,T={GRASS:0,WALL:1,FLOOR:2,PATH:3,OBST:5};
const grid=Array.from({length:MH},()=>Array(MW).fill(T.GRASS));
const setR=(x0,y0,x1,y1,v)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)grid[y][x]=v};
const box=(x0,y0,x1,y1)=>{setR(x0,y0,x1,y1,T.WALL);setR(x0+1,y0+1,x1-1,y1-1,T.FLOOR)};
setR(0,7,0,16,T.PATH);setR(0,15,9,16,T.PATH);setR(29,7,29,8,T.PATH);
box(1,1,28,14);setR(1,6,28,6,T.WALL);setR(1,9,28,9,T.WALL);
[8,15,22].forEach(x=>{setR(x,1,x,6,T.WALL);setR(x,9,x,14,T.WALL)});
[5,12,19,25].forEach(x=>{grid[6][x]=T.FLOOR;grid[9][x]=T.FLOOR});
setR(1,7,1,8,T.FLOOR);setR(28,7,28,8,T.FLOOR);
box(2,17,15,24);setR(8,17,9,17,T.FLOOR);
box(30,2,38,24);setR(30,7,30,8,T.FLOOR);

const ZONES=[
  {id:'gine',name:'Ginecología',x0:2,y0:2,x1:7,y1:5,tint:'#3a3450',area:'gine',door:[5,5],col:'#d58fd0'},
  {id:'pedi',name:'Pediatría',x0:9,y0:2,x1:14,y1:5,tint:'#2e4656',area:'pedi',door:[12,5],col:'#6fc3e8'},
  {id:'nefro',name:'Nefrología',x0:16,y0:2,x1:21,y1:5,tint:'#22484c',area:'nefro',door:[19,5],col:'#4fbfb0'},
  {id:'onco',name:'Oncología',x0:23,y0:2,x1:27,y1:5,tint:'#493a42',area:'onco',door:[25,5],col:'#e59a7b'},
  {id:'geri',name:'Geriatría',x0:2,y0:10,x1:7,y1:13,tint:'#3f4234',area:'geri',door:[5,10],col:'#b8c46a'},
  {id:'ncg',name:'Nutrición Clínica Gral.',x0:9,y0:10,x1:14,y1:13,tint:'#3b3f52',area:'ncg',door:[12,10],col:'#9aa7f2'},
  {id:'uci',name:'UCI',x0:16,y0:10,x1:21,y1:13,tint:'#4b2f33',area:'uci',door:[19,10],col:'#ee6b5c'},
  {id:'lab',name:'Laboratorio Central',x0:23,y0:10,x1:27,y1:13,tint:'#2f3d48',door:[25,10]},
  {id:'pasillo',name:'Pasillo central',x0:2,y0:7,x1:27,y1:8,tint:'#33444b',corridor:true},
  {id:'digest',name:'Pabellón Digestivo',x0:3,y0:18,x1:14,y1:23,tint:'#3f3a2c',area:'digest',door:[9,19],col:'#f0b54a'},
  {id:'car',name:'Alto Rendimiento',x0:31,y0:3,x1:37,y1:23,tint:'#263236',area:'car',door:[32,8],col:'#7aa7f0'}
];
const BEDS=[];
[['gine',3,2],['gine',6,2],['pedi',10,2],['pedi',13,2],['nefro',17,2],['nefro',20,2],['onco',24,2],['onco',26,2],
 ['geri',3,13],['geri',6,13],['ncg',10,13],['ncg',13,13],['uci',17,13],['uci',20,13],
 ['digest',4,23],['digest',6,23],['digest',11,23],['digest',13,23]].forEach(([z,x,y])=>{BEDS.push({x,y,z,patient:!BEDS.some(b=>b.z===z)});grid[y][x]=T.OBST});
const PROPS=[{t:'counter',x:24,y:12},{t:'counter',x:26,y:12},{t:'counter',x:12,y:20},{t:'counter',x:13,y:20},{t:'rack',x:32,y:4},{t:'rack',x:33,y:4},{t:'rack',x:35,y:4},{t:'rack',x:36,y:4},{t:'bench',x:34,y:6}];
PROPS.forEach(p=>grid[p.y][p.x]=T.OBST);
const ATHLETE={x:35,y:10};
const walkable=(x,y)=>x>=0&&y>=0&&x<MW&&y<MH&&grid[y][x]!==T.WALL&&grid[y][x]!==T.OBST;
const zoneAt=(x,y)=>ZONES.find(z=>x>=z.x0&&x<=z.x1&&y>=z.y0&&y<=z.y1);

function findPath(sx,sy,tx,ty){
  if(!walkable(tx,ty)){let best=null,bd=1e9;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const nx=tx+dx,ny=ty+dy,d=dx*dx+dy*dy;if(walkable(nx,ny)&&d<bd){bd=d;best=[nx,ny]}}if(!best)return[];[tx,ty]=best}
  const prev=new Map(),key=(x,y)=>y*MW+x,q=[[sx,sy]];prev.set(key(sx,sy),null);
  while(q.length){const[x,y]=q.shift();if(x===tx&&y===ty)break;
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=key(nx,ny);if(walkable(nx,ny)&&!prev.has(k)){prev.set(k,[x,y]);q.push([nx,ny])}}}
  if(!prev.has(key(tx,ty)))return[];
  const out=[];let c=[tx,ty];while(c){out.unshift({x:c[0]*TS+TS/2,y:c[1]*TS+TS/2});c=prev.get(key(c[0],c[1]))}
  return out.slice(1);
}

/* ---------- 5. Render ---------- */
const cv=$('#cv'),ctx=cv.getContext('2d');
let VW=480,VH=352,camX=0,camY=0,paused=false;
const player={x:14.5*TS,y:7.5*TS,dir:'down',anim:0,moving:false,path:[]};
const keys=new Set();
function resize(){const w=$('#stage').clientWidth||380;const cols=w<520?12:w<760?17:22,rows=w<520?11:12;VW=cols*TS;VH=rows*TS;cv.width=VW*2;cv.height=VH*2;ctx.setTransform(2,0,0,2,0,0)}
const hash=(x,y)=>((x*73856093)^(y*19349663))>>>0;
function drawTile(x,y){
  const t=grid[y][x],px=x*TS-camX,py=y*TS-camY;
  if(t===T.GRASS){ctx.fillStyle=(hash(x,y)%7===0)?'#1d3a29':'#20402c';ctx.fillRect(px,py,TS,TS);if(hash(x,y)%5===0){ctx.fillStyle='#2c5a3b';ctx.fillRect(px+8+(hash(x,y)%12),py+10,2,5);ctx.fillRect(px+12+(hash(x,y)%9),py+18,2,4)}return}
  if(t===T.PATH){ctx.fillStyle='#4a473b';ctx.fillRect(px,py,TS,TS);ctx.fillStyle='#545042';ctx.fillRect(px+4+(hash(x,y)%20),py+6+(hash(x,y)%18),5,3);return}
  if(t===T.WALL){ctx.fillStyle='#24333a';ctx.fillRect(px,py,TS,TS);ctx.fillStyle='#3a525c';ctx.fillRect(px,py,TS,5);ctx.fillStyle='#1a252a';ctx.fillRect(px,py+TS-3,TS,3);return}
  const z=zoneAt(x,y);ctx.fillStyle=z?z.tint:'#33444b';ctx.fillRect(px,py,TS,TS);
  if((x+y)%2===0){ctx.fillStyle='rgba(255,255,255,.035)';ctx.fillRect(px,py,TS,TS)}
  ctx.strokeStyle='rgba(0,0,0,.18)';ctx.strokeRect(px+.5,py+.5,TS-1,TS-1);
}
function bubble(x,y){const yy=y+Math.sin(performance.now()/300)*2;ctx.fillStyle='#f0b54a';ctx.beginPath();ctx.arc(x,yy,7,0,7);ctx.fill();ctx.fillStyle='#2a1b00';ctx.font='bold 11px "IBM Plex Mono",monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('!',x,yy+.5)}
function drawBed(b){
  const px=b.x*TS-camX,py=b.y*TS-camY,z=ZONES.find(q=>q.id===b.z);
  ctx.fillStyle='#8aa0a8';ctx.fillRect(px+4,py+2,24,29);ctx.fillStyle='#e8eef0';ctx.fillRect(px+5,py+3,22,27);ctx.fillStyle='#fff';ctx.fillRect(px+8,py+5,16,7);
  ctx.fillStyle=z&&z.col?z.col:'#7d8f96';ctx.fillRect(px+5,py+15,22,15);
  if(b.patient&&roomOpen(z)){ctx.fillStyle='#c98f68';ctx.beginPath();ctx.arc(px+16,py+10,4.5,0,7);ctx.fill();ctx.fillStyle='#3b2a20';ctx.fillRect(px+11.5,py+5,9,3);bubble(px+16,py-6)}
}
function drawProp(p){
  const px=p.x*TS-camX,py=p.y*TS-camY;
  if(p.t==='counter'){ctx.fillStyle='#55656c';ctx.fillRect(px+1,py+6,30,22);ctx.fillStyle='#7e9098';ctx.fillRect(px+1,py+6,30,5);ctx.fillStyle='#4fbfb0';ctx.fillRect(px+6,py+14,6,8);ctx.fillStyle='#e3ecee';ctx.fillRect(px+18,py+14,8,6)}
  if(p.t==='rack'){ctx.fillStyle='#1b2226';ctx.fillRect(px+3,py+4,26,24);ctx.fillStyle='#8c99a0';ctx.fillRect(px+3,py+10,26,3);ctx.fillRect(px+3,py+20,26,3);ctx.fillStyle='#d0533f';ctx.fillRect(px+5,py+6,6,9);ctx.fillRect(px+21,py+6,6,9);ctx.fillStyle='#3a6ea8';ctx.fillRect(px+5,py+16,6,9);ctx.fillRect(px+21,py+16,6,9)}
  if(p.t==='bench'){ctx.fillStyle='#2b3438';ctx.fillRect(px+4,py+12,24,9);ctx.fillStyle='#c4cdd1';ctx.fillRect(px+2,py+8,28,3)}
}
function drawTrack(){
  const x=31.5*TS-camX,y=12.6*TS-camY,w=6*TS,h=10*TS;ctx.save();
  const rr=(ox,oy,ow,oh,r)=>{ctx.beginPath();ctx.moveTo(ox+r,oy);ctx.arcTo(ox+ow,oy,ox+ow,oy+oh,r);ctx.arcTo(ox+ow,oy+oh,ox,oy+oh,r);ctx.arcTo(ox,oy+oh,ox,oy,r);ctx.arcTo(ox,oy,ox+ow,oy,r);ctx.closePath()};
  ctx.lineWidth=18;ctx.strokeStyle='#9a4c38';rr(x+10,y+10,w-20,h-20,60);ctx.stroke();
  ctx.lineWidth=1;ctx.strokeStyle='rgba(255,255,255,.55)';rr(x+10,y+10,w-20,h-20,60);ctx.stroke();rr(x+4,y+4,w-8,h-8,64);ctx.stroke();rr(x+16,y+16,w-32,h-32,54);ctx.stroke();
  ctx.fillStyle='#2f5a3a';rr(x+22,y+22,w-44,h-44,46);ctx.fill();ctx.restore();
}
function drawPerson(x,y,o){
  const bob=o.moving?Math.sin(o.anim*12)*1.5:0;
  ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(x,y+11,9,4,0,0,7);ctx.fill();
  ctx.fillStyle=o.pants;ctx.fillRect(x-6,y+2+bob*.3,4,9-bob*.5);ctx.fillRect(x+2,y+2-bob*.3,4,9+bob*.5);
  ctx.fillStyle=o.coat;ctx.fillRect(x-8,y-8+bob*.2,16,13);
  if(o.steth){ctx.strokeStyle='#4fbfb0';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y-5,4,0,Math.PI);ctx.stroke()}
  ctx.fillStyle=o.skin;ctx.beginPath();ctx.arc(x,y-13+bob*.2,6,0,7);ctx.fill();
  ctx.fillStyle=o.hair;if(o.dir==='up')ctx.fillRect(x-6,y-19+bob*.2,12,8);else ctx.fillRect(x-6,y-19+bob*.2,12,4);
  if(o.dir!=='up'){ctx.fillStyle='#1a1a1a';const ox=o.dir==='left'?-2:o.dir==='right'?2:0;ctx.fillRect(x-3+ox,y-13,2,2);ctx.fillRect(x+1+ox,y-13,2,2)}
}
function drawLabel(z){
  if(z.corridor)return;
  const cx=((z.x0+z.x1+1)/2)*TS-camX,cy=z.y0*TS-camY+(z.id==='car'?TS*3.4:TS*1.55),locked=z.area&&!roomOpen(z);
  ctx.font='600 10px "IBM Plex Sans",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(z.name).width+(locked?22:12);
  ctx.fillStyle='rgba(10,16,18,.8)';ctx.fillRect(cx-w/2,cy-8,w,16);
  ctx.fillStyle=z.col||'#a9bcc1';ctx.fillText(z.name,cx+(locked?6:0),cy+.5);
  if(locked){const lx=cx-w/2+8;ctx.strokeStyle='#a9bcc1';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(lx,cy-2,2.5,Math.PI,0);ctx.stroke();ctx.fillStyle='#a9bcc1';ctx.fillRect(lx-3.5,cy-1.5,7,5)}
}
function render(){
  camX=Math.max(0,Math.min(MW*TS-VW,player.x-VW/2));camY=Math.max(0,Math.min(MH*TS-VH,player.y-VH/2));
  ctx.fillStyle='#0a1012';ctx.fillRect(0,0,VW,VH);
  const x0=Math.floor(camX/TS),y0=Math.floor(camY/TS),x1=Math.min(MW-1,x0+Math.ceil(VW/TS)+1),y1=Math.min(MH-1,y0+Math.ceil(VH/TS)+1);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)drawTile(x,y);
  drawTrack();
  ZONES.forEach(z=>{if(z.area&&!roomOpen(z)){ctx.fillStyle='rgba(6,10,12,.4)';ctx.fillRect(z.x0*TS-camX,z.y0*TS-camY,(z.x1-z.x0+1)*TS,(z.y1-z.y0+1)*TS)}});
  PROPS.forEach(drawProp);BEDS.forEach(drawBed);
  if(roomOpen(ZONES.find(z=>z.id==='car'))){const ax=ATHLETE.x*TS+16-camX,ay=ATHLETE.y*TS+16-camY;drawPerson(ax,ay,{coat:'#3a6ea8',pants:'#1b2226',skin:'#b98058',hair:'#1c1410',dir:'down'});bubble(ax,ay-30)}
  if(player.path.length){const p=player.path[player.path.length-1];ctx.strokeStyle='rgba(79,191,176,.8)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(p.x-camX,p.y-camY,7+Math.sin(performance.now()/150)*1.5,0,7);ctx.stroke()}
  drawPerson(player.x-camX,player.y-camY,{coat:'#f2f6f7',pants:'#2f6f66',skin:'#d6a07a',hair:'#2b1d14',dir:player.dir,moving:player.moving,anim:player.anim,steth:true});
  ZONES.forEach(drawLabel);
}
function tryMove(nx,ny){const r=9,ok=(x,y)=>walkable(Math.floor(x/TS),Math.floor(y/TS)),fits=(x,y)=>ok(x-r,y-r)&&ok(x+r,y-r)&&ok(x-r,y+r)&&ok(x+r,y+r);let m=false;if(fits(nx,player.y)){player.x=nx;m=true}if(fits(player.x,ny)){player.y=ny;m=true}return m}
let lastZone=null;
function update(dt){
  let vx=0,vy=0;if(keys.has('left'))vx-=1;if(keys.has('right'))vx+=1;if(keys.has('up'))vy-=1;if(keys.has('down'))vy+=1;
  if(vx||vy)player.path=[];
  else if(player.path.length){const t=player.path[0],dx=t.x-player.x,dy=t.y-player.y,d=Math.hypot(dx,dy);if(d<3){player.x=t.x;player.y=t.y;player.path.shift()}else{vx=dx/d;vy=dy/d}}
  player.moving=!!(vx||vy);
  if(player.moving){const n=Math.hypot(vx,vy),sp=140*dt;if(!tryMove(player.x+vx/n*sp,player.y+vy/n*sp))player.path=[];player.dir=Math.abs(vx)>Math.abs(vy)?(vx<0?'left':'right'):(vy<0?'up':'down');player.anim+=dt}
  const z=zoneAt(Math.floor(player.x/TS),Math.floor(player.y/TS));if(z!==lastZone){lastZone=z;onZone(z)}
}
let last=performance.now();
function loop(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(!paused)update(dt);render();requestAnimationFrame(loop)}

