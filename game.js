"use strict";
/* ECO BUS SLOVENIA (top-down edition) — an original canvas game for the SDG 12 gallery.
   You look down on the roof of an electric bus and drive it from Piran to Bohinj:
   steer in all four directions, avoid traffic and accidents, honk, collect passengers
   and watch the CO2 meter. CO2 numbers are simple, rounded estimates. */
(function(){
const DEBUG=/[?&]debug/.test(location.search);
const root=document.getElementById('game-root');
if(!root)return;
const $=id=>document.getElementById(id);
const canvas=$('game-canvas');
let ctx=canvas.getContext('2d',{alpha:false})||canvas.getContext('2d');
if(!ctx)return;
const mainCtx=ctx;
let SC=1,TS=1;   // SC = canvas pixels per world unit, TS = text scale (bigger on small screens)

/* ================= constants ================= */
const W=960,H=540;
const KM_PX=200;              // 1 km of route = 200 px
const START_X=1400;           // world x of the first stop sign
const CAP=16;                 // seats
const CAR_KG=0.097;           // kg CO2 per km for one new passenger car (EEA 2025: 96.7 g/km)
const BUS_KG=0.25;            // kg CO2 per km for the whole electric bus (estimate)
const HL=75,HW=20;            // half length / half width of the bus
const DOOR_OFF=38;            // door position in front of the bus centre
const ZONE_X=64;              // how close the door must be to the stop sign
const ROAD_N=156,ROAD_S=396;  // road edges (y): a wide road, four lanes of 60 px
const LANES=[186,246,306,366];// lane centres: 0,1 = westbound (oncoming), 2,3 = eastbound (ours)
const MID=276,EBY=336;        // the median, and the line between our two lanes
const BAY_D=60;               // depth of the bus bay
const BAY_FULL=170,BAY_TAPER=300; // the bay is full depth near the sign and opens gently (a shallow angle) towards the road
const PLAT_Y=464;             // y of the bus stop platform
const BUS_SX=300;             // bus is drawn at this screen x
const MAXV=560,ACC=250,BRK=700,DRAG=100,REV_ACC=190,REV_MAX=160;
const WHEELBASE=100;           // how sharply the bus can turn
const CLEAN_TARGET=150;       // kg CO2 saved that makes the air fully clear

const STOPS=[
 {name:'Piran',km:0,kind:'coast',fact:'Piran is a medieval port town on Slovenia’s short Adriatic coast. Salt has been made in the nearby Sečovlje salt pans for centuries.'},
 {name:'Koper',km:20,kind:'port',fact:'Koper is home to Slovenia’s only commercial seaport, which handles goods from all over the world.'},
 {name:'Divača',km:58,kind:'karst',fact:'Near Divača, the Škocjan Caves are a UNESCO World Heritage Site with a huge underground canyon.'},
 {name:'Postojna',km:88,kind:'cave',fact:'Postojna Cave is more than 20 km long. Visitors ride a little train deep inside it.'},
 {name:'Ljubljana',km:141,kind:'city',fact:'Ljubljana was European Green Capital in 2016 and has a large car-free city centre.'},
 {name:'Škofja Loka',km:161,kind:'medieval',fact:'Škofja Loka has one of the best-preserved medieval old towns in Slovenia.'},
 {name:'Kranj',km:175,kind:'town',fact:'Kranj’s old town stands on a rock above the point where the Sava and Kokra rivers meet.'},
 {name:'Bled',km:202,kind:'lake',fact:'Lake Bled’s island church is reached by a traditional rowing boat called a pletna.'},
 {name:'Bohinj',km:228,kind:'alps',fact:'Bohinj lies inside Triglav National Park, Slovenia’s only national park.'}
];
STOPS.forEach(s=>{s.x=START_X+s.km*KM_PX});
const LAST=STOPS.length-1;
const ROUTE_LEN=STOPS[LAST].x+1500;
const BOSS_END=STOPS[LAST].x+14500;   // the park gate where the boss fight ends
const WAIT_COUNT=[7,6,5,6,9,5,5,6,0];
const RAIN_ZONES=[{a:14600,b:17600},{a:23800,b:25800},{a:42800,b:45200}];
const FOG_ZONES=[{a:37400,b:40200}];
const RIVERS=[{x:6800,w:70},{x:12400,w:80},{x:21000,w:60},{x:29000,w:90},{x:32800,w:70},{x:35700,w:80},{x:43000,w:70}];
// scripted things that happen along the road
const CUT_INS=false;          // careless drivers who swerve in front of the bus (off: the game is friendlier)
const EVENTS=[
 {t:'works',x:2500,lane:3,len:700},
 {t:'cross',x:4300,kind:'fox'},
 {t:'crash',x:7600},
 {t:'cross',x:9800,kind:'deer'},
 {t:'accA',x:11800,lane:2},
 {t:'train',x:15600},
 {t:'cross',x:17900,kind:'deer'},
 {t:'bus',x:21200,lane:3},
 {t:'cross',x:22600,kind:'fox'},
 {t:'crash',x:26200},
 {t:'jam',x:28300,len:650},
 {t:'works',x:30700,lane:2,len:600},
 {t:'cross',x:32300,kind:'fox'},
 {t:'train',x:34900},
 {t:'accA',x:38900,lane:3},
 {t:'cross',x:40700,kind:'deer'},
 {t:'cross',x:43500,kind:'sheep'},
 {t:'cross',x:46100,kind:'deer'}
];

const SHIRTS=['#ff7a59','#45c1ff','#ffd166','#a78bfa','#2dd4a7','#f472b6','#fb923c','#e5e7eb'];
const SKINS=['#f1c9a5','#d9a273','#a8744a','#7a4b2a','#f6d7b8'];
const HAIRS=['#2b1b10','#5a3a1e','#d6a84a','#111111','#8a8a8a'];
const CAR_COLORS=['#c2410c','#64748b','#a16207','#7c3aed','#0f766e','#9f1239','#475569','#1d4ed8','#e5e7eb','#b91c1c','#065f46','#d97706'];

/* ================= helpers ================= */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const pick=a=>a[Math.floor(Math.random()*a.length)];
function rnd(n){const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}
function rnd2(a,b){return rnd(a*1.618+b*57.31+3.7)}
function noise1(x){const i=Math.floor(x),f=x-i;return lerp(rnd(i),rnd(i+1),f*f*(3-2*f))}
function hex(c){if(c.charAt(0)==='r'){const m=c.match(/\d+/g);return[+m[0],+m[1],+m[2]]}const n=parseInt(c.slice(1),16);return[(n>>16)&255,(n>>8)&255,n&255]}
function mix(a,b,t){const A=hex(a),B=hex(b);t=clamp(t,0,1);return 'rgb('+Math.round(A[0]+(B[0]-A[0])*t)+','+Math.round(A[1]+(B[1]-A[1])*t)+','+Math.round(A[2]+(B[2]-A[2])*t)+')'}
function rr(x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function fmtTime(s){s=Math.floor(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function makePassenger(dest,origin){return{dest,origin,boardX:0,shirt:pick(SHIRTS),skin:pick(SKINS),hair:pick(HAIRS)}}
function zoneAt(zs,x,f){let r=0;for(const z of zs)r=Math.max(r,clamp((x-(z.a-f))/f,0,1)*clamp((z.b+f-x)/f,0,1));return Math.sin(r*Math.PI/2)}
// part of the bay depth that is open at world x (0 = ordinary road, 1 = full bus bay)
function bayAmt(x){
  let best=0;
  for(const s of STOPS){const d=Math.abs(x-s.x);best=Math.max(best,d<=BAY_FULL?1:d<BAY_FULL+BAY_TAPER?1-(d-BAY_FULL)/BAY_TAPER:0)}
  return best;
}
function nearestStop(bx){
  const dx=bx+DOOR_OFF;let best=0,bd=1e9;
  for(let i=0;i<STOPS.length;i++){const d=Math.abs(dx-STOPS[i].x);if(d<bd){bd=d;best=i}}
  return{i:best,d:bd};
}

/* ================= state ================= */
let G=null,visible=true,lastT=0,demoX=0,hudTimer=0,wheelAngle=0;
const input={right:false,left:false,up:false,down:false};
let best=0;
try{best=parseInt(localStorage.getItem('eco-bus-best-v2'),10)||0}catch(e){best=0}
let boxes=[];                 // everything solid this frame

function addStatic(x,y,hw,hh,kind,extra){const b=Object.assign({x,y,hw,hh,vx:0,kind,static:true},extra||{});G.statics.push(b);return b}
// A turned car's bounding box is much bigger than the car itself, so the hit box is shrunk to the real body
const WRECK_HIT=.7;
function wreckBox(w){
  const c=Math.cos(w.ang),sn=Math.sin(w.ang);
  w.hw=(Math.abs(c)*w.bl+Math.abs(sn)*w.bw)*WRECK_HIT;
  w.hh=(Math.abs(sn)*w.bl+Math.abs(c)*w.bw)*WRECK_HIT;
}
function wreck(x,y,ang,color){
  const bl=38,bw=16;
  const w=addStatic(x,y,0,0,'wreck',{ang,color:color||pick(CAR_COLORS),smoke:true,bl,bw});
  wreckBox(w);
  return w;
}
function newGame(){
  const waiting=STOPS.map((s,i)=>{
    const list=[];
    for(let k=0;k<WAIT_COUNT[i];k++)list.push(makePassenger(i+1+Math.floor(Math.random()*(LAST-i)),i));
    return list;
  });
  G={
    mode:'intro',busX:STOPS[0].x-DOOR_OFF-560,busY:LANES[3],vx:0,vy:0,heading:0,steer:0,sp:0,ex:HL-3,ey:HW-2,cheats:false,
    battery:100,hull:100,t:0,score:0,delivered:0,tokensGot:0,carDelivered:0,carKg:0,busKg:0,
    onboard:[],waiting,doors:{busy:false,queue:[],timer:0,closeT:0,idx:-1},
    walkers:[],particles:[],floaters:[],rings:[],toast:null,tokens:[],
    clean:0,cleanShown:0,approached:new Set(),visited:new Set(),endT:0,
    rain:0,fog:0,tod:0,perfect:0,crashes:0,wild:0,honks:0,maxSeats:0,shake:0,
    crashCd:0,honkCd:0,lowBatteryWarned:false,rainWarned:false,fogWarned:false,
    npcs:[],statics:[],props:[],crossers:[],events:[],trains:[],hazards:[],pure:[],smoke:[],boss:null,bossLevel:false,bossDone:false,bossT:0,bossBanner:0,bossSmog:0,bossDefeated:false,charge:0,pureT:0,bumpCd:0,
    eastTimer:1,westTimer:.5,repaired:new Set(),endReason:'',invuln:false
  };
  buildWorld();
}

/* ================= world building ================= */
function buildWorld(){
  for(const e of EVENTS){
    const ev={t:e.t,x:e.x,lane:e.lane,len:e.len,kind:e.kind,state:'idle',tt:0};
    G.events.push(ev);
    if(e.t==='accA')buildAccidentA(ev);
    else if(e.t==='accB')buildAccidentB(ev);
    else if(e.t==='bus')buildBrokenBus(ev);
    else if(e.t==='works')buildWorks(ev);
    else if(e.t==='cross')buildCrossers(ev);
    else if(e.t==='train')buildTrain(ev);
  }
  // leaves to collect (never inside something solid)
  for(let x=START_X+700;x<STOPS[LAST].x-400;x+=420+Math.random()*260){
    if(STOPS.some(s=>Math.abs(x-s.x)<420))continue;
    const lane=pick([1,2,2,3,3]),y=LANES[lane]+(Math.random()-.5)*14;
    if(G.statics.some(b=>Math.abs(b.x-x)<b.hw+60&&Math.abs(b.y-y)<b.hh+40))continue;
    if(G.events.some(ev=>ev.t==='train'&&Math.abs(ev.x-x)<160))continue;
    G.tokens.push({x,y,got:false,ph:Math.random()*6});
  }
}
function cone(x,y){G.props.push({t:'cone',x,y})}
function taper(x0,x1,laneY,n){
  const yB=EBY;           // boundary between the two eastbound lanes
  for(let i=0;i<n;i++){const t=i/(n-1);cone(lerp(x0,x1,t),lerp(yB,laneY,t))}
}
function buildAccidentA(ev){
  const y=LANES[ev.lane],x=ev.x,s=ev.lane===2?-1:1;
  wreck(x,y+s*3,-.28*s);
  wreck(x+66,y-s*4,.34*s);
  addStatic(x+140,y,36,17,'police',{dw:40,dh:21});
  addStatic(x+222,y,42,18,'ambulance',{dw:46,dh:22});
  taper(x-560,x-110,y,9);
  G.props.push({t:'triangle',x:x-150,y:y},{t:'sign',x:x-700,y:ROAD_S+10,text:'ACCIDENT'},{t:'people',x:x+90,y:y+s*30,n:3});
  ev.zone=[x-40,x+270];
}
function buildAccidentB(ev){
  const x=ev.x;
  wreck(x,LANES[2],.3);
  wreck(x+38,LANES[3],-.4);
  wreck(x+86,EBY,1.2);
  for(let i=0;i<5;i++){cone(x-360+i*14,LANES[2]+(i%2?-8:8));cone(x-360+i*14,LANES[3]+(i%2?-8:8))}
  G.props.push({t:'triangle',x:x-140,y:LANES[2]},{t:'triangle',x:x-140,y:LANES[3]},{t:'sign',x:x-700,y:ROAD_S+10,text:'ACCIDENT'},{t:'people',x:x-60,y:EBY,n:3});
  ev.zone=[x-40,x+130];
}
function buildBrokenBus(ev){
  const y=LANES[ev.lane],x=ev.x;
  addStatic(x,y,70,17,'brokenbus',{color:'#2f6fe0',dw:75,dh:21});
  taper(x-500,x-110,y,8);
  G.props.push({t:'triangle',x:x-170,y},{t:'sign',x:x-700,y:ROAD_S+10,text:'BROKEN BUS'});
  ev.zone=[x-80,x+80];
}
function buildWorks(ev){
  const y=LANES[ev.lane],x=ev.x;
  addStatic(x+ev.len/2,y,ev.len/2,24,'works');
  taper(x-520,x-10,y,10);
  for(let i=0;i<=Math.floor(ev.len/90);i++){G.props.push({t:'barrier',x:x+i*90+20,y:y-24});G.props.push({t:'barrier',x:x+i*90+20,y:y+24})}
  G.props.push({t:'excavator',x:x+ev.len*.55,y},{t:'people',x:x+ev.len*.25,y:y+8,n:2,vest:true},{t:'arrow',x:x-300,y:ROAD_S+4},{t:'sign',x:x-760,y:ROAD_S+10,text:'ROADWORKS'});
  ev.zone=[x,x+ev.len];
}
function buildCrossers(ev){
  const n=ev.kind==='sheep'?6:1;
  for(let i=0;i<n;i++){
    G.crossers.push({ev,animal:ev.kind,kind:'crosser',vx:0,x:ev.x+(i-n/2)*(ev.kind==='sheep'?26:0)+(ev.kind==='sheep'?Math.random()*14:0),y:ROAD_N-44-(ev.kind==='sheep'?Math.random()*30:0),
      hw:ev.kind==='sheep'?13:ev.kind==='deer'?20:16,hh:ev.kind==='sheep'?11:14,speed:ev.kind==='sheep'?40:ev.kind==='deer'?74:90,
      state:'idle',t:0,pause:0,paused:false,hurry:0,hit:false,ph:Math.random()*6,delay:ev.kind==='sheep'?i*.5:0});
  }
  G.props.push({t:'sign',x:ev.x-1100,y:ROAD_S+10,text:ev.kind==='sheep'?'SHEEP':'WILDLIFE',icon:ev.kind});
}
function buildTrain(ev){
  ev.arms=0;ev.train=-420;ev.bellT=0;
  G.props.push({t:'sign',x:ev.x-900,y:ROAD_S+10,text:'RAIL CROSSING'});
}

/* ================= sound ================= */
let actx=null,soundOn=true,engine=null;
function ensureAudio(){
  if(actx||!soundOn)return;
  try{const A=window.AudioContext||window.webkitAudioContext;if(A)actx=new A()}catch(e){actx=null}
}
function beep(freq,dur,type,vol,delay){
  if(!actx||!soundOn)return;
  try{
    const t0=actx.currentTime+(delay||0),o=actx.createOscillator(),g=actx.createGain();
    o.type=type||'sine';o.frequency.value=freq;
    g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(vol||0.08,t0+0.015);g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g);g.connect(actx.destination);o.start(t0);o.stop(t0+dur+0.05);
  }catch(e){}
}
function noise(dur,vol){
  if(!actx||!soundOn)return;
  try{
    const n=Math.floor(actx.sampleRate*dur),buf=actx.createBuffer(1,n,actx.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
    const s=actx.createBufferSource(),g=actx.createGain();s.buffer=buf;g.gain.value=vol||.12;s.connect(g);g.connect(actx.destination);s.start();
  }catch(e){}
}
const sfx={
  ding(){beep(880,.25,'sine',.09);beep(1320,.3,'sine',.07,.12)},
  board(){beep(520,.09,'triangle',.07)},
  alight(){beep(700,.09,'triangle',.07);beep(900,.1,'triangle',.05,.06)},
  leaf(){beep(784,.08,'sine',.05);beep(1175,.12,'sine',.05,.06)},
  warn(){beep(220,.2,'square',.04)},
  rev(){beep(1000,.11,'square',.022)},
  horn(){beep(392,.42,'sawtooth',.05);beep(494,.42,'sawtooth',.045)},
  crash(){noise(.35,.2);beep(90,.3,'sawtooth',.09)},
  thanks(){beep(660,.1,'sine',.06);beep(990,.15,'sine',.06,.09)},
  perfect(){beep(988,.1,'triangle',.07);beep(1319,.18,'triangle',.07,.09)},
  bell(){beep(1500,.07,'square',.02)},
  train(){beep(180,.7,'sawtooth',.05);beep(240,.7,'sawtooth',.04)},
  boss(){beep(80,.6,'sawtooth',.09);noise(.4,.12);beep(60,.8,'square',.05,.15)},
  purify(){[392,523,659,784,1047].forEach((f,i)=>beep(f,.25,'sine',.07,i*.07))},
  win(){[523,659,784,1047].forEach((f,i)=>beep(f,.3,'sine',.08,i*.14))},
  lose(){[392,330,262].forEach((f,i)=>beep(f,.35,'triangle',.08,i*.2))}
};
function engineOn(){
  if(!actx||!soundOn||engine)return;
  try{
    const o=actx.createOscillator(),g=actx.createGain();o.type='sawtooth';o.frequency.value=50;g.gain.value=0;
    o.connect(g);g.connect(actx.destination);o.start();engine={o,g};
  }catch(e){engine=null}
}
function engineSet(speed,on){
  if(!engine||!actx)return;
  try{const k=clamp(Math.abs(speed)/MAXV,0,1);engine.o.frequency.setTargetAtTime(48+k*70,actx.currentTime,.1);engine.g.gain.setTargetAtTime(on&&soundOn?.012+k*.016:0,actx.currentTime,.1)}catch(e){}
}

/* ================= toast / floaters ================= */
const live=$('game-live');
function toast(text,time){G.toast={text,t:time||2.6};if(live)live.textContent=text}
function floater(x,y,text,color){G.floaters.push({x:x+(Math.random()-.5)*50,y:y-Math.random()*16,text,color,t:1.4})}
function sparks(x,y,n,col){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=60+Math.random()*180;G.particles.push({type:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,life:.4+Math.random()*.4,r:1.5+Math.random()*2,col:col||'#ffd166'})}}

newGame();
/* ================= doors ================= */
function tryDoors(){
  if(!G||G.mode!=='playing'||G.doors.busy)return;
  if(Math.hypot(G.vx,G.vy)>22){toast('Stop the bus first!');return}
  const n=nearestStop(G.busX);
  if(n.d>=ZONE_X||G.busY<ROAD_S+12||Math.abs(G.heading)>.3){toast(Math.abs(G.heading)>.3?'Straighten the bus before you open the doors.':'Park in the bus bay, with the door next to the stop sign.');return}
  const i=n.i,q=[];
  let outs=0;
  for(const p of G.onboard)if(p.dest<=i){q.push({type:'out',p});outs++}
  let free=CAP-(G.onboard.length-outs);
  const wait=G.waiting[i];
  for(let k=0;k<wait.length&&free>0;k++){q.push({type:'in',p:wait[k]});free--}
  if(!q.length&&i===LAST&&!G.bossLevel&&G.bossT<=0){
    // empty bus at the end of the line: the boss still appears
    G.vx=0;G.vy=0;G.visited.add(i);G.bossT=1.4;
    toast('End of the line, Bohinj! But something blocks the road...',2.6);
    return;
  }
  if(!q.length){
    toast(wait.length?'The bus is full! Passengers can’t get on.':'Nobody wants to get on or off here.');
    return;
  }
  G.vx=0;G.vy=0;
  if(n.d<22&&G.busY>=ROAD_S+30&&Math.abs(G.heading)<.12){G.perfect++;G.score+=50;floater(G.busX+DOOR_OFF,G.busY-30,'PERFECT PARK +50','#ffd166');sfx.perfect()}
  else if(n.d<42){G.score+=20;floater(G.busX+DOOR_OFF,G.busY-30,'Nice park +20','#d8f277')}
  G.doors={busy:true,queue:q,timer:0.2,closeT:-1,idx:i};
  G.visited.add(i);
  if(!G.repaired.has(i)&&G.hull<100){G.repaired.add(i);G.hull=Math.min(100,G.hull+15);floater(G.busX,G.busY-50,'+15% hull (mechanic)','#2dd4a7')}
  sfx.ding();
  toast('Doors open at '+STOPS[i].name);
}
function runDoors(dt){
  const d=G.doors;if(!d.busy)return;
  G.battery=Math.min(100,G.battery+12*dt);
  if(d.queue.length){
    d.timer-=dt;
    while(d.timer<=0&&d.queue.length){
      const a=d.queue.shift();d.timer+=0.3;
      const stop=STOPS[d.idx],doorX=G.busX+DOOR_OFF,doorY=G.busY+HW+3;
      if(a.type==='out'){
        const k=G.onboard.indexOf(a.p);if(k>=0)G.onboard.splice(k,1);
        G.delivered++;G.score+=100;G.carDelivered+=Math.max(0,G.busX-a.p.boardX)/KM_PX*CAR_KG;
        G.walkers.push({kind:'out',p:a.p,x0:doorX,y0:doorY,x1:doorX+(Math.random()*120-60),y1:PLAT_Y+14+Math.random()*16,t:0,dur:1.0});
        floater(doorX,doorY+10,'+100','#d8f277');sfx.alight();
      }else{
        const k=G.waiting[d.idx].indexOf(a.p);if(k>=0)G.waiting[d.idx].splice(k,1);
        a.p.boardX=G.busX;G.onboard.push(a.p);
        G.walkers.push({kind:'in',p:a.p,x0:stop.x+(Math.random()*90-30),y0:PLAT_Y+16,x1:doorX,y1:doorY,t:0,dur:.7});
        sfx.board();
      }
    }
    if(!d.queue.length)d.closeT=0.7;
  }else{
    d.closeT-=dt;
    if(d.closeT<=0){
      d.busy=false;
      const left=G.waiting[d.idx].length;
      sfx.ding();
      if(d.idx===LAST){G.bossT=1.4;toast('End of the line, Bohinj! But something blocks the road...',2.6)}
      else if(left>0&&G.onboard.length>=CAP)toast('Bus full! '+left+' still waiting at '+STOPS[d.idx].name+'.');
      else toast('Doors closed. Next stop: '+STOPS[d.idx+1].name);
    }
  }
}

/* ================= honk ================= */
function honk(){
  if(!G||G.mode!=='playing'||G.honkCd>0)return;
  G.honkCd=.9;G.honks++;sfx.horn();
  if(G.boss&&!G.boss.dead&&G.charge>=1){G.charge=0;ecoWave()}
  const fx=G.busX+HL,fy=G.busY;
  G.rings.push({x:fx,y:fy,t:0},{x:fx,y:fy,t:-.14},{x:fx,y:fy,t:-.28});
  for(const n of G.npcs){
    if(n.script)continue;
    const d=n.x-fx;
    if(n.dir>0&&d>-60&&d<560&&Math.abs(n.y-G.busY)<36){n.nudge=2;tryLaneChange(n,true)}
  }
  let moved=0;
  for(const c of G.crossers){
    if(c.state!=='done'&&Math.abs(c.x-G.busX)<900){c.hurry=3;c.pausedDone=true;c.paused=false;moved++}
  }
  if(moved)toast('The animals hurry off the road.',1.8);
}

/* ================= traffic ================= */
const NPC_TYPES={car:[36,17],van:[42,19],truck:[62,21],bus:[75,21]};
function spawnFree(x,y,hw,hh){
  for(const b of boxes){if(b.dead)continue;if(Math.abs(b.x-x)<b.hw+hw+70&&Math.abs(b.y-y)<b.hh+hh+4)return false}
  return true;
}
function spawnNpc(dir,x,lane,speed,type,stopped){
  const T=NPC_TYPES[type];
  if(!spawnFree(x,LANES[lane],T[0],T[1]))return null;
  const n={x,y:LANES[lane],hw:T[0],hh:T[1],dir,lane,vmax:speed,sp:stopped?0:speed,vx:stopped?0:speed*dir,color:pick(CAR_COLORS),type,kind:'car',
    lcCd:Math.random()*1.5,targetY:LANES[lane],nudge:0,brake:false,script:false};
  G.npcs.push(n);boxes.push(n);return n;
}
function randType(){const r=Math.random();return r<.68?'car':r<.84?'van':r<.95?'truck':'bus'}
function inJam(x){for(const ev of G.events)if(ev.t==='jam'&&x>ev.x-200&&x<ev.x+ev.len)return true;return false}
function spawnTraffic(dt){
  const g=G,camX=g.busX-BUS_SX;
  g.eastTimer-=dt;g.westTimer-=dt;
  const sx=camX+W+320;
  if(g.eastTimer<=0){
    const jam=inJam(sx);
    g.eastTimer=jam?1+Math.random()*.6:3.2+Math.random()*3.4;
    if(!g.boss)spawnNpc(1,sx,pick([2,3]),jam?90+Math.random()*30:120+Math.random()*120,randType());
  }
  if(g.westTimer<=0){
    g.westTimer=g.boss?3.5+Math.random()*3:2.6+Math.random()*3;
    spawnNpc(-1,sx,pick([0,1]),250+Math.random()*110,randType());
  }
  // keep the list short
  if(g.npcs.length>46)g.npcs.splice(0,g.npcs.length-46);
  g.npcs=g.npcs.filter(n=>n.x>camX-700&&n.x<camX+W+2600);
}
function laneFree(n,ty){
  for(const b of boxes){
    if(b===n||b.dead)continue;
    if(Math.abs(b.y-ty)>=b.hh+n.hh-1)continue;
    const rel=(b.x-n.x)*n.dir;
    if(rel>-(b.hw+n.hw+55)&&rel<(b.hw+n.hw+210))return false;
  }
  return true;
}
function tryLaneChange(n,force){
  if(n.script||(!force&&n.lcCd>0))return false;
  const other=n.dir>0?(n.lane===2?3:2):(n.lane===0?1:0);
  if(!laneFree(n,LANES[other]))return false;
  n.lane=other;n.targetY=LANES[other];n.lcCd=2.2;return true;
}
function laneFreeNoBus(n,ty){
  for(const b of boxes){
    if(b===n||b.dead||b.isBus)continue;
    if(Math.abs(b.y-ty)>=b.hh+n.hh-1)continue;
    const rel=(b.x-n.x)*n.dir;
    if(rel>-(b.hw+n.hw+55)&&rel<(b.hw+n.hw+210))return false;
  }
  return true;
}
function updateNpc(n,dt){
  n.lcCd-=dt;n.nudge-=dt;
  // careless drivers: they blink for a moment and then cut into the other lane, often right in front of the bus
  if(CUT_INS&&n.dir>0&&!G.boss&&n.type!=='truck'){
    if(n.blink>0){n.blink-=dt;if(n.blink<=0){const o=n.lane===2?3:2;n.lane=o;n.targetY=LANES[o];n.lcCd=3}}
    else{
      n.cutT=(n.cutT===undefined?4+Math.random()*8:n.cutT)-dt;
      if(n.cutT<=0){
        n.cutT=6+Math.random()*8;
        if(n.sp>30&&Math.abs(n.x-G.busX)<620&&n.lcCd<=0){
          const o=n.lane===2?3:2;
          if(laneFreeNoBus(n,LANES[o])){n.blink=.75;n.blinkDir=LANES[o]>n.y?1:-1}
        }
      }
    }
  }
  let gap=1e9,leader=null;
  for(const b of boxes){
    if(b===n||b.dead||b.kind==='crosser'&&false)continue;
    const rel=(b.x-n.x)*n.dir;if(rel<=0)continue;
    if(Math.abs(b.y-n.y)>=b.hh+n.hh-3)continue;
    const g2=rel-b.hw-n.hw;if(g2<gap){gap=g2;leader=b}
  }
  let vcap=n.vmax;
  if(n.dir>0&&inJam(n.x))vcap=Math.min(vcap,95);
  let target=vcap;
  if(leader){
    const lv=leader.vx*n.dir,safe=34+Math.max(0,n.sp)*.32;
    if(gap<safe*2.6&&lv<vcap-10)tryLaneChange(n);
    if(gap<safe*2.6){target=clamp(lv+(gap-safe)*1.4,0,vcap);if(gap<safe*.55)target=Math.min(target,Math.max(0,lv)*.5)}
  }
  const dv=target-n.sp;
  n.sp=Math.max(0,n.sp+clamp(dv,-520*dt,260*dt));
  n.brake=dv<-30;
  n.vx=n.sp*n.dir;n.x+=n.vx*dt;
  const dyv=clamp(n.targetY-n.y,-60*dt,60*dt);n.y+=dyv;n.vy=dt>0?dyv/dt:0;
}

/* ================= player ================= */
function buildBoxes(){
  const g=G;
  boxes.length=0;
  g.busBox=g.busBox||{kind:'bus',isBus:true,hw:HL-2,hh:HW};
  g.busBox.x=g.busX;g.busBox.y=g.busY;g.busBox.vx=g.vx;g.busBox.hw=(g.ex||HL-3)+2;g.busBox.hh=(g.ey||HW-2)+2;
  boxes.push(g.busBox);
  for(const s of g.statics)if(!s.dead)boxes.push(s);
  for(const n of g.npcs)boxes.push(n);
  for(const c of g.crossers)if(c.state==='walk'&&c.y>ROAD_N-30&&c.y<ROAD_S+30)boxes.push(c);
  if(g.boss&&!g.boss.dead)boxes.push(g.boss);
  for(const h of g.hazards)if(!h.dead)boxes.push(h);
  for(const ev of g.events){
    if(ev.t!=='train')continue;
    if(ev.arms>.55)boxes.push(ev.barrier=ev.barrier||{kind:'barrier',x:ev.x,y:MID,hw:22,hh:(ROAD_S-ROAD_N)/2+4,vx:0,static:true});
    if(ev.state==='closed')boxes.push(ev.trainBox=Object.assign(ev.trainBox||{kind:'train',x:ev.x,hw:20,hh:260,vx:0,static:true},{y:ev.train,vy:360}));
  }
}
function updatePlayer(dt){
  const g=G;
  const noPower=g.battery<=0;
  const maxV=noPower?110:MAXV,revMax=noPower?60:REV_MAX;
  const grip=1-.3*g.rain;
  const busy=g.doors.busy;
  const right=input.right&&!busy,left=input.left&&!busy;
  // speed along the direction the bus is pointing
  const c0=Math.cos(g.heading),s0=Math.sin(g.heading);
  let sp=g.vx*c0+g.vy*s0;
  if(busy){sp=0;g.vx=0;g.vy=0;g.steer=0}
  else{
    const sp0=sp;
    let a=0;
    if(right&&!left)a=sp<-1?BRK*grip:ACC*grip*(noPower?.4:1);
    else if(left&&!right)a=sp>1?-BRK*grip:-REV_ACC*(noPower?.5:1);
    if(a!==0)sp+=a*dt;
    else{const dec=DRAG*dt;if(Math.abs(sp)<=dec)sp=0;else sp-=Math.sign(sp)*dec}
    if(sp>maxV)sp=Math.max(maxV,sp-320*dt);
    if(sp<-revMax)sp=Math.min(-revMax,sp+320*dt);
    // engine and brakes push along the direction the bus points
    g.vx+=c0*(sp-sp0);g.vy+=s0*(sp-sp0);
    // The bus steers like a real vehicle: the front wheels turn, the nose swings round while it rolls,
    // and it cannot turn on the spot. Up / Down always move it towards the top / bottom of the screen,
    // also when reversing.
    const dir=(input.down?1:0)-(input.up?1:0);
    g.steer+=(dir-g.steer)*Math.min(1,dt*5.5);
    const maxSteer=.55/(1+Math.abs(sp)/300);
    g.heading+=sp/WHEELBASE*Math.tan(maxSteer*g.steer)*dt;
    // it straightens up by itself when you let go of the steering
    if(dir===0)g.heading-=g.heading*Math.min(1,(Math.abs(sp)>20?1.6:1.4)*dt);
    g.heading=clamp(g.heading,-.6,.6);
    // the tyres pull the bus's motion round to where it now points, but not instantly (looser in the rain)
    const c1=Math.cos(g.heading),s1=Math.sin(g.heading),side=-g.vx*s1+g.vy*c1,kg=Math.min(1,dt*(1.5+5.5*grip));
    g.vx+=s1*side*kg;g.vy-=c1*side*kg;
  }
  g.sp=g.vx*Math.cos(g.heading)+g.vy*Math.sin(g.heading);sp=g.sp;
  // move + keep on the road (the turned bus is a little taller and shorter, so use its real size)
  const ch=Math.abs(Math.cos(g.heading)),sh=Math.abs(Math.sin(g.heading));
  g.ex=(HL-3)*ch+(HW-2)*sh;g.ey=(HL-3)*sh+(HW-2)*ch;
  const startLimit=STOPS[0].x-DOOR_OFF-1100,endLimit=g.bossLevel?BOSS_END-70:STOPS[LAST].x-DOOR_OFF+520;
  const ox=g.busX;
  g.busX=clamp(g.busX+g.vx*dt,startLimit,endLimit);
  if(g.busX<=startLimit||g.busX>=endLimit)g.vx=0;
  g.busY+=g.vy*dt;
  const minY=ROAD_N+g.ey+3,maxY=ROAD_S-g.ey-2+BAY_D*bayAmt(g.busX);
  if(g.busY<minY){g.busY=minY;if(g.vy<0)g.vy=0}
  if(g.busY>maxY){g.busY=maxY;if(g.vy>0)g.vy=0}
  const move=g.busX-ox;
  wheelAngle+=sp*dt/21;
  const dkm=Math.abs(move)/KM_PX;
  // reversing beeper
  if(sp<-5){g.revBeep=(g.revBeep||0)-dt;if(g.revBeep<=0){g.revBeep=.45;sfx.rev()}}else g.revBeep=0;
  // battery
  const thr=right||(left&&sp<=0)?1:0;
  if(Math.abs(sp)>1||thr){g.battery-=(0.5+1.4*thr*(Math.abs(sp)/MAXV))*dt}
  if(left&&sp>50)g.battery+=0.004*sp*dt;
  g.battery=clamp(g.battery,0,100);
  if(g.battery<22&&!g.lowBatteryWarned){g.lowBatteryWarned=true;toast('Battery low! Collect leaves or park at a stop to recharge.',3);sfx.warn()}
  if(g.battery>50)g.lowBatteryWarned=false;
  // CO2: every passenger would have driven the distance from where they got on (net progress only)
  let liveKg=g.carDelivered;
  for(const p of g.onboard)liveKg+=Math.max(0,g.busX-p.boardX)/KM_PX*CAR_KG;
  g.carKg=liveKg;if(!g.bossLevel)g.busKg+=dkm*BUS_KG;
  g.clean=clamp((g.carKg-g.busKg)/CLEAN_TARGET,0,1);
  g.cleanShown+=(g.clean-g.cleanShown)*Math.min(1,dt*1.5);
  g.maxSeats=Math.max(g.maxSeats,g.onboard.length);
  g.busBox.x=g.busX;g.busBox.y=g.busY;g.busBox.vx=g.vx;g.busBox.hw=g.ex+2;g.busBox.hh=g.ey+2;
}

/* ================= collisions ================= */
function hitBus(dmg,b,px,py){
  const g=G;
  if(g.crashCd>0||g.invuln)return;
  g.hull=Math.max(0,g.hull-dmg);g.crashes++;g.crashCd=1;g.score=Math.max(0,g.score-Math.round(10+dmg*3));g.shake=.25+Math.min(.65,dmg/28);
  sparks(px,py,Math.round(6+dmg*1.4));sfx.crash();
  floater(px,py-30,'−'+(dmg<10?dmg.toFixed(1):Math.round(dmg))+'% hull','#ff7a59');
  toast('Crash! The bus lost '+(dmg<10?dmg.toFixed(1):Math.round(dmg))+'% of its hull.',2.6);
  if(g.hull<=0)finish('breakdown');
}
function collideBus(){
  const g=G;
  if(g.ghost)return;
  for(const b of boxes){
    if(b.isBus||b.dead||b.hw<=0)continue;
    const dx=g.busX-b.x,dy=g.busY-b.y;
    const ox=(g.ex||HL-3)+b.hw-Math.abs(dx),oy=(g.ey||HW-2)+b.hh-Math.abs(dy);
    if(ox<=0||oy<=0)continue;
    if(b.kind==='crosser'){
      if(!b.hit){
        b.hit=true;b.hurry=3;b.pausedDone=true;g.animalHits=(g.animalHits||0)+1;g.score=Math.max(0,g.score-60);g.shake=.3;
        floater(b.x,b.y-24,'−60','#ff7a59');sfx.crash();g.vx*=.5;
        toast('Careful! Slow down for wildlife.',2.6);
      }
      continue;
    }
    let rel;
    if(ox<oy){
      const sgn=dx>=0?1:-1;g.busX+=sgn*ox;
      rel=Math.abs(g.vx-b.vx);
      if((sgn<0&&g.vx>b.vx)||(sgn>0&&g.vx<b.vx))g.vx=b.vx-(g.vx-b.vx)*.22;
      if(!b.static&&b.dir>0&&sgn<0)b.sp=Math.max(b.sp,Math.max(0,g.vx)*.8+30);
      if(!b.static&&b.dir<0)b.sp*=.4;
    }else{
      const sgn=dy>=0?1:-1;g.busY+=sgn*oy;
      rel=Math.abs(g.vy-(b.vy||0))*1.1+Math.abs(g.vx-b.vx)*.25;
      if((sgn<0&&g.vy>0)||(sgn>0&&g.vy<0))g.vy=-g.vy*.2;
    }
    // damage grows with the impact speed: slow bumps are harmless, fast crashes really hurt
    let dmg=Math.max(0,(rel-60)*.02);
    if(b.kind==='train')dmg*=1.8;else if(b.kind==='boss')dmg*=1.25;else if(b.kind==='barrel')dmg*=.7;else if(b.kind==='barrier'||b.kind==='works')dmg*=1.1;
    dmg=Math.min(dmg,38);
    const px=g.busX+clamp(b.x-g.busX,-HL,HL),py=g.busY+clamp(b.y-g.busY,-HW,HW);
    if(dmg<.5){
      if(g.bumpCd<=0&&rel>8){g.bumpCd=.9;sparks(px,py,4,'#cfe9ff');toast('Bump! Driving slowly means no damage.',1.8)}
    }else hitBus(dmg,b,px,py);
    if(b.kind==='barrel'){b.dead=true;sparks(b.x,b.y,16,'#9be22b')}
  }
  g.busBox.x=g.busX;g.busBox.y=g.busY;
}

/* ================= events ================= */
function queueCars(ev){
  const g=G;
  if(ev.t==='accA'){
    const open=ev.lane===2?3:2;
    spawnNpc(1,ev.x-300,open,110,'car');spawnNpc(1,ev.x-640,open,100,'van');
  }else if(ev.t==='accB'){
    for(let k=0;k<4;k++)spawnNpc(1,ev.x-190-k*115,k%2?2:3,200,randType(),true);
  }else if(ev.t==='bus'){
    spawnNpc(1,ev.x-330,ev.lane===3?2:3,110,'car');
  }else if(ev.t==='works'){
    const open=ev.lane===2?3:2;
    spawnNpc(1,ev.x-300,open,110,'car');spawnNpc(1,ev.x+ev.len*.5,open,100,'truck');
  }else if(ev.t==='jam'){
    for(let x=ev.x;x<ev.x+ev.len;x+=210){spawnNpc(1,x+Math.random()*30,2,90,randType());spawnNpc(1,x+60+Math.random()*30,3,90,randType())}
    toast('Heavy traffic ahead in the city. Be patient.',2.6);
  }
}
function updateEvents(dt){
  const g=G,bx=g.busX;
  for(const ev of g.events){
    if(ev.t==='crash')updCrash(ev,dt);
    else if(ev.t==='train')updTrain(ev,dt);
    else if(ev.t==='cross'){/* crossers wake up by themselves */}
    else if(ev.state==='idle'&&bx>ev.x-1700&&bx<ev.x+400){ev.state='active';queueCars(ev)}
  }
  // smoke from wrecks that are close to the player
  for(const s of g.statics){
    if(!s.smoke||Math.abs(s.x-bx)>900)continue;
    if(Math.random()<dt*7)g.particles.push({type:'smoke',x:s.x+(Math.random()-.5)*30,y:s.y+(Math.random()-.5)*14,vx:25+Math.random()*25,vy:-10-Math.random()*16,t:0,life:2.2,r:7+Math.random()*7});
  }
}
function updCrash(ev,dt){
  const g=G;
  if(ev.state==='idle'){
    const d=ev.x-g.busX;
    if(d<700+Math.max(0,g.vx)*1.6&&d>300){
      ev.state='run';ev.tt=0;
      ev.A={x:ev.x-1000,y:LANES[2],hw:36,hh:17,dir:1,vx:260,sp:260,color:pick(CAR_COLORS),type:'car',kind:'car',script:true,brake:false,targetY:LANES[2],lcCd:0};
      ev.B={x:ev.x+1000,y:LANES[1],hw:36,hh:17,dir:-1,vx:-380,sp:380,color:pick(CAR_COLORS),type:'car',kind:'car',script:true,brake:false,targetY:LANES[1],lcCd:0};
      g.npcs.push(ev.A,ev.B);
      toast('Watch out! Two cars ahead!',2);
    }
    return;
  }
  if(ev.state==='run'){
    ev.tt+=dt;
    const Ti=1.9;
    if(ev.tt<Ti){
      const tau=Ti-ev.tt;
      ev.A.x=ev.x-36-260*tau;ev.A.y=LANES[2];
      ev.B.x=ev.x+36+380*tau;ev.B.y=lerp(LANES[1],LANES[2]-6,smooth((ev.tt-(Ti-1.3))/1.3));
    }else{
      // impact: both cars become wrecks and slide to rest
      g.npcs=g.npcs.filter(n=>n!==ev.A&&n!==ev.B);
      const wa=wreck(ev.x-36,LANES[2],0,ev.A.color),wb=wreck(ev.x+36,LANES[2]-6,0,ev.B.color);
      wa.from={x:wa.x,y:wa.y,ang:0};wa.to={x:ev.x-6,y:LANES[2]+4,ang:.55};
      wb.from={x:wb.x,y:wb.y,ang:0};wb.to={x:ev.x+58,y:LANES[2]-26,ang:-.75};
      ev.wrecks=[wa,wb];ev.state='slide';ev.tt=0;
      sparks(ev.x,302,30,'#ffd166');g.rings.push({x:ev.x,y:302,t:0,crash:true});
      const dist=Math.abs(ev.x-g.busX);
      if(dist<1400){sfx.crash();g.shake=Math.max(g.shake,.4)}
      toast('Crash ahead! Slow down and go around.',3);
    }
    return;
  }
  if(ev.state==='slide'){
    ev.tt+=dt;
    const k=clamp(ev.tt/1.1,0,1),e=1-(1-k)*(1-k);
    for(const w of ev.wrecks){
      w.x=lerp(w.from.x,w.to.x,e);w.y=lerp(w.from.y,w.to.y,e);w.ang=lerp(w.from.ang,w.to.ang,e);
      wreckBox(w);
    }
    if(k>=1)ev.state='done';
  }
}
function updTrain(ev,dt){
  const g=G,d=ev.x-g.busX;
  if(ev.state==='idle'){
    if(d<1300&&d>80){ev.state='warn';ev.tt=0;sfx.train();toast('Rail crossing! A train is coming.',2.4)}
    return;
  }
  ev.tt+=dt;
  if(ev.state==='warn'||ev.state==='closed'){ev.bellT-=dt;if(ev.bellT<=0){ev.bellT=.35;if(Math.abs(d)<1100)sfx.bell()}}
  if(ev.state==='warn'){
    ev.arms=clamp((ev.tt-1.2)/1.0,0,1);
    if(ev.tt>2.4){ev.state='closed';ev.tt=0;ev.train=-300}
  }else if(ev.state==='closed'){
    ev.arms=1;ev.train+=360*dt;
    if(ev.train>H+320){ev.state='clear';ev.tt=0}
  }else if(ev.state==='clear'){
    ev.arms=clamp(1-ev.tt/.9,0,1);
    if(ev.tt>.9){ev.state='done';ev.arms=0}
  }
}
function updateCrossers(dt){
  const g=G;
  for(const c of g.crossers){
    const d=c.x-g.busX;
    if(c.state==='idle'){
      if(d>-300&&d<1000){c.t+=dt;if(c.t>=c.delay){c.state='walk';c.t=0}}
      continue;
    }
    if(c.state!=='walk')continue;
    c.hurry=Math.max(0,c.hurry-dt);
    let sp=c.speed*(c.hurry>0?2.4:1);
    if(c.hurry<=0&&c.animal!=='sheep'&&!c.pausedDone&&c.y>MID-52&&c.y<MID+22){
      c.paused=true;c.pause+=dt;sp=0;
      if(c.pause>1.6){c.paused=false;c.pausedDone=true}
    }
    c.y+=sp*dt;c.ph+=dt*(sp>1?7:0);
    if(c.y>ROAD_S+50)c.state='done';
  }
  for(const ev of g.events){
    if(ev.t!=='cross'||ev.credited)continue;
    const cs=g.crossers.filter(c=>c.ev===ev);
    if(cs.length&&cs.every(c=>c.state==='done')){
      ev.credited=true;
      if(cs.every(c=>!c.hit)){g.wild++;g.score+=25;floater(ev.x,ROAD_S+10,'+25 crossed safely','#2dd4a7');sfx.thanks()}
    }
  }
}

/* ================= boss: the Smog Truck ================= */
function startBoss(){
  const g=G;
  g.bossLevel=true;g.bossT=0;
  g.boss={kind:'boss',x:g.busX+1050,y:EBY,hw:132,hh:36,vx:0,sp:0,static:false,hp:3,maxHp:3,t:0,stun:0,flash:0,
    state:'enter',tState:0,brakeT:6,barrelT:5,chargeT:10,warn:'',dead:false,deadT:0,aim:EBY,count:0,barrelAcc:0};
  g.charge=.5;g.bossBanner=4;g.pureT=0;
  g.eastTimer=99;
  sfx.boss();
  toast('BOSS LEVEL! The Smog Truck blocks the road to Triglav!',4);
}
function throwBarrel(){
  const B=G.boss;
  const y=clamp(B.y+(Math.random()-.5)*70,ROAD_N+18,ROAD_S-18);
  G.hazards.push({kind:'barrel',x:B.x-B.hw-16,y,hw:13,hh:13,vx:-150-Math.random()*40,vy:0,static:false,rot:0});
}
function ecoWave(){
  const g=G,B=g.boss,fx=g.busX+HL;
  g.rings.push({x:fx,y:g.busY,t:0,eco:true},{x:fx,y:g.busY,t:-.1,eco:true});
  sfx.purify();
  const dx=(B.x-B.hw)-fx;
  if(dx>-70&&dx<540&&Math.abs(B.y-g.busY)<B.hh+48)hitBoss();
  else toast('The eco wave missed! Line up right behind the truck.',2.2);
}
function hitBoss(){
  const g=G,B=g.boss;
  B.hp--;B.stun=2.8;B.flash=.6;B.warn='';B.state='drive';B.brakeT=7;B.barrelT=6;B.chargeT=11;
  g.score+=300;g.shake=.5;
  for(const h of g.hazards)h.dead=true;
  floater(B.x,B.y-60,'DIRECT HIT +300','#d8f277');
  sparks(B.x-B.hw,B.y,28,'#9be22b');
  for(let k=0;k<10;k++)g.particles.push({type:'leaf',x:B.x+(Math.random()-.5)*160,y:B.y+(Math.random()-.5)*60,vx:(Math.random()-.5)*220,vy:(Math.random()-.5)*220,t:0,life:1.1,r:3+Math.random()*3});
  g.rings.push({x:B.x,y:B.y,t:0,crash:true});
  if(B.hp<=0){
    B.dead=true;B.deadT=0;g.bossDefeated=true;g.score+=1000;
    toast('The Smog Truck is purified! The air is clearing.',4);
  }else toast('Direct hit! The Smog Truck is weakened ('+B.hp+' left).',2.8);
}
function updateHazards(dt){
  const g=G;
  for(const h of g.hazards){h.x+=h.vx*dt;h.rot+=h.vx*dt/13}
  g.hazards=g.hazards.filter(h=>!h.dead&&h.x>g.busX-800);
}
function updateBoss(dt){
  const g=G,B=g.boss;if(!B)return;
  if(g.bossBanner>0)g.bossBanner-=dt;
  B.t+=dt;B.flash=Math.max(0,B.flash-dt);
  if(B.dead){
    B.deadT+=dt;B.sp*=Math.pow(.2,dt);B.vx=B.sp;B.x+=B.vx*dt;
    if(Math.random()<dt*20)g.smoke.push({x:B.x+(Math.random()-.5)*220,y:B.y+(Math.random()-.5)*50,vx:-20,vy:-30,r:8+Math.random()*10,t:0,life:1.6,green:true});
    if(Math.random()<dt*14)g.particles.push({type:'leaf',x:B.x+(Math.random()-.5)*240,y:B.y+(Math.random()-.5)*60,vx:(Math.random()-.5)*120,vy:-40-Math.random()*60,t:0,life:1.4,r:3+Math.random()*3});
    if(B.deadT>3.6&&!g.bossDone){g.bossDone=true;finish('win')}
    return;
  }
  const phase=B.maxHp-B.hp;
  // the eco horn charges by itself and with the glowing leaves
  g.charge=clamp(g.charge+dt*.24,0,1);
  g.pureT-=dt;
  if(g.pureT<=0&&g.pure.length<3){g.pureT=2.4;g.pure.push({x:g.busX+620+Math.random()*340,y:LANES[pick([1,2,2,3,3])]+(Math.random()-.5)*10,ph:Math.random()*6})}
  for(const p of g.pure){
    if(Math.abs(p.x-g.busX)<HL+14&&Math.abs(p.y-g.busY)<HW+24){p.got=true;g.charge=clamp(g.charge+.34,0,1);sfx.leaf();floater(p.x,p.y-20,'+34% eco horn','#d8f277')}
  }
  g.pure=g.pure.filter(p=>!p.got&&p.x>g.busX-300);
  B.stun=Math.max(0,B.stun-dt);
  const baseSp=165+phase*22;
  let target=baseSp;
  if(g.busX>B.x+B.hw+60)target=470;   // if you slip past it, it chases you
  if(B.state==='enter'&&B.t>2.2)B.state='drive';
  // attacks (paused while the truck is stunned): they pile up as it gets weaker
  if(B.stun<=0&&B.state==='drive'){
    B.brakeT-=dt;B.barrelT-=dt;B.chargeT-=dt;
    if(B.brakeT<=0){B.state='brakewarn';B.tState=0;B.warn='BRAKE CHECK!';sfx.warn()}
    else if(phase>=1&&B.barrelT<=0){B.state='barrels';B.tState=0;B.count=0;B.barrelAcc=0;B.warn='TOXIC BARRELS!';sfx.warn()}
    else if(phase>=2&&B.chargeT<=0){B.state='chargewarn';B.tState=0;B.warn='REVERSE CHARGE!';B.aim=clamp(g.busY,ROAD_N+B.hh+4,ROAD_S-B.hh-4);sfx.warn()}
  }
  B.tState+=dt;
  const nb=2+phase;
  switch(B.state){
    case'brakewarn':target=baseSp*.6;if(B.tState>.9){B.state='braking';B.tState=0}break;
    case'braking':target=15;if(B.tState>1.5){B.state='drive';B.brakeT=Math.max(4,6.5-phase*.7);B.warn=''}break;
    case'barrels':
      target=baseSp*.8;B.barrelAcc+=dt;
      if(B.barrelAcc>.4&&B.count<nb){B.barrelAcc=0;B.count++;throwBarrel()}
      if(B.count>=nb&&B.tState>1.7+nb*.35){B.state='drive';B.barrelT=Math.max(4.5,7-phase*.6);B.warn=''}
      break;
    case'chargewarn':target=baseSp*.3;if(B.tState>1.8){B.state='charge';B.tState=0;sfx.boss()}break;
    case'charge':target=-440;if(B.tState>1.1){B.state='drive';B.chargeT=7.5;B.warn=''}break;
  }
  if(B.stun>0)target=Math.min(target,50);
  B.sp+=clamp(target-B.sp,-720*dt,420*dt);B.vx=B.sp;B.x+=B.vx*dt;
  B.x=Math.min(B.x,BOSS_END-260);   // cornered at the park gate
  let ty=EBY;
  if(phase>=2&&B.state!=='chargewarn'&&B.state!=='charge')ty=EBY+Math.sin(B.t*.8)*64;
  if(B.state==='chargewarn'||B.state==='charge')ty=B.aim;
  ty=clamp(ty,ROAD_N+B.hh+4,ROAD_S-B.hh-4);
  B.y+=clamp(ty-B.y,-130*dt,130*dt);
  // smoke from the two exhaust stacks (it thins out while the truck is stunned)
  if(Math.random()<dt*(B.stun>0?5:16)){
    const sd=Math.random()<.5?-1:1;
    g.smoke.push({x:B.x+B.hw*.42,y:B.y+sd*13,vx:-70-Math.random()*50+B.vx*.3,vy:(Math.random()-.5)*34,r:8+Math.random()*8,t:0,life:2.3,green:false});
  }
}

/* ================= master update ================= */
function update(dt){
  const g=G;
  g.t+=dt;
  g.rain=zoneAt(RAIN_ZONES,g.busX,1400);
  g.fog=zoneAt(FOG_ZONES,g.busX,1400);
  g.tod=clamp((g.busX-STOPS[0].x)/(STOPS[LAST].x-STOPS[0].x),0,1);
  g.crashCd=Math.max(0,g.crashCd-dt);g.honkCd=Math.max(0,g.honkCd-dt);
  buildBoxes();
  updatePlayer(dt);
  spawnTraffic(dt);
  for(const n of g.npcs)if(!n.script)updateNpc(n,dt);
  updateEvents(dt);
  updateCrossers(dt);
  if(g.bossT>0){g.bossT-=dt;if(g.bossT<=0)startBoss()}
  updateBoss(dt);updateHazards(dt);
  g.bumpCd=Math.max(0,g.bumpCd-dt);
  g.bossSmog+=((g.boss?(g.boss.dead?0:g.boss.hp/g.boss.maxHp):0)-g.bossSmog)*Math.min(1,dt*1.5);
  collideBus();
  runDoors(dt);
  // leaf tokens
  for(const t of g.tokens){
    if(!t.got&&Math.abs(t.x-g.busX)<HL+12&&Math.abs(t.y-g.busY)<HW+22){
      t.got=true;g.tokensGot++;g.score+=10;g.battery=Math.min(100,g.battery+4);
      floater(t.x,t.y-20,'+10','#2dd4a7');sfx.leaf();
      for(let k=0;k<8;k++)g.particles.push({type:'leaf',x:t.x,y:t.y,vx:(Math.random()-.5)*160,vy:(Math.random()-.5)*160,t:0,life:.8+Math.random()*.4,r:3+Math.random()*3});
    }
  }
  // weather notes
  if(g.rain>.3&&!g.rainWarned){g.rainWarned=true;toast('Rain! The road is wet. Brake earlier and steer gently.',3)}
  if(g.rain<.03)g.rainWarned=false;
  if(g.fog>.3&&!g.fogWarned){g.fogWarned=true;toast('Fog over the lake. You can see less. Slow down!',3)}
  if(g.fog<.03)g.fogWarned=false;
  if(g.hull<30&&!g.hullWarned){g.hullWarned=true;toast('Hull below 30%! Drive carefully. A stop repairs 15%.',3);sfx.warn()}
  if(g.hull>40)g.hullWarned=false;
  // approaching stops
  for(let i=0;i<STOPS.length;i++){
    const ahead=STOPS[i].x-(g.busX+DOOR_OFF);
    if(ahead>0&&ahead<1000&&!g.approached.has(i)){g.approached.add(i);if(g.mode==='playing'&&g.t>1)toast((i===LAST?'Final stop: ':'Approaching ')+STOPS[i].name+'. Pull into the bay on the right!',2.8)}
  }
  ambient(dt);
}
function ambient(dt){
  const g=G;
  // sparkles from the electric bus
  if(Math.abs(g.vx)>40&&Math.random()<dt*Math.abs(g.vx)/70){
    g.particles.push({type:'glow',x:g.busX-HL-6,y:g.busY+(Math.random()-.5)*20,vx:-30-Math.random()*40,vy:(Math.random()-.5)*40,t:0,life:.9,r:2+Math.random()*2});
  }
  for(const p of g.particles){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.type==='smoke'){p.r+=dt*7}}
  if(g.particles.length>420)g.particles.splice(0,g.particles.length-420);
  g.particles=g.particles.filter(p=>p.t<p.life);
  for(const p of g.smoke){p.t+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=dt*14}
  if(g.smoke.length>90)g.smoke.splice(0,g.smoke.length-90);
  g.smoke=g.smoke.filter(p=>p.t<p.life);
  for(const r of g.rings)r.t+=dt;
  g.rings=g.rings.filter(r=>r.t<1.1);
  for(const w of g.walkers)w.t+=dt;
  g.walkers=g.walkers.filter(w=>w.t<w.dur+.05);
  g.shake=Math.max(0,g.shake-dt);
  for(const f of g.floaters)f.t-=dt;
  g.floaters=g.floaters.filter(f=>f.t>0);
  if(g.toast){g.toast.t-=dt;if(g.toast.t<=0)g.toast=null}
}

/* ================= finish ================= */
function stars(saved,delivered,crashes,animalHits,boss){
  if(saved>=290&&delivered>=34&&crashes<=3&&animalHits<=1&&boss)return 3;
  if(saved>=160&&delivered>=22&&crashes<=5)return 2;
  return 1;
}
function finish(reason){
  const g=G;if(g.mode==='end')return;
  g.mode='end';g.endReason=reason;
  input.right=input.left=input.up=input.down=false;
  engineSet(0,false);
  const win=reason==='win';
  const saved=g.carKg-g.busKg;
  const timeBonus=win?Math.max(0,Math.round((600-g.t)*2)):0;
  const total=g.score+Math.max(0,Math.round(saved*2))+timeBonus;
  const st=win?stars(saved,g.delivered,g.crashes,g.animalHits||0,g.bossDefeated):0;
  const isBest=total>best&&!g.cheats;
  if(isBest){best=total;try{localStorage.setItem('eco-bus-best-v2',String(best))}catch(e){}}
  $('end-tag').textContent=win?'ROUTE COMPLETE':'BREAKDOWN';
  $('end-title').textContent=win?(g.bossDefeated?'Boss defeated! You reached Triglav!':'You reached Bohinj!'):(g.bossLevel?'The Smog Truck won this time!':'The bus broke down!');
  $('end-score').textContent=total.toLocaleString('en');
  $('end-stars').textContent='★'.repeat(st)+'☆'.repeat(3-st);
  $('end-stars').setAttribute('aria-label',st+' out of 3 stars');
  $('end-delivered').textContent=g.delivered;
  $('end-time').textContent=fmtTime(g.t);
  $('end-car').textContent=g.carKg.toFixed(1)+' kg';
  $('end-bus').textContent=g.busKg.toFixed(1)+' kg';
  $('end-saved').textContent=saved.toFixed(1)+' kg';
  $('end-percent').textContent=g.carKg>1?Math.round(saved/g.carKg*100)+'%':'–';
  const bl=$('end-badges');bl.replaceChildren();
  const badges=[];
  if(g.bossDefeated)badges.push('👑 Smog Truck defeated');
  if(win&&g.crashes===0)badges.push('🛡️ Smooth driver: no crashes');
  if(g.animalHits===undefined||g.animalHits===0)badges.push('🦌 Wildlife protector: no animals hit');
  if(g.wild>0)badges.push('🌲 '+g.wild+' animal group'+(g.wild>1?'s':'')+' crossed safely');
  if(g.perfect>0)badges.push('🅿️ Perfect parker ×'+g.perfect);
  if(g.maxSeats>=CAP)badges.push('🚌 Full house: every seat taken');
  if(g.tokensGot>=g.tokens.length*.7)badges.push('🍃 Leaf collector: '+g.tokensGot+' leaves');
  if(g.honks>=3)badges.push('📢 Honked '+g.honks+' times');
  if(!badges.length)badges.push('Play again to earn badges!');
  for(const b of badges){const li=document.createElement('li');li.textContent=b;bl.append(li)}
  $('end-best').textContent=g.cheats?'Console used: this score is not saved.':isBest?'New best score!':'Best score: '+best.toLocaleString('en');
  $('game-end').hidden=false;
  $('game-again').focus({preventScroll:true});
  root.classList.remove('is-playing');
  if(win)sfx.win();else sfx.lose();
  if(live)live.textContent=(win?'Route complete. ':'The bus broke down. ')+'You scored '+total+' points and saved about '+saved.toFixed(0)+' kilograms of CO2.';
}
/* ================= art: light + palette ================= */
const LT={sx:0,sy:8,sa:.25,night:0,dusk:0,clean:0,rain:0,fog:0,tod:0};
let PAL={},CAMX=0,TT=0;
function gc(c){return mix(c,'#a39a62',(1-LT.clean)*.34)}
function updateLight(tod,rain,fog,clean){
  LT.tod=tod;LT.rain=rain;LT.fog=fog;LT.clean=clean;
  LT.sx=(tod-.5)*34;LT.sy=9;
  LT.night=smooth((tod-.84)/.16);LT.dusk=smooth((tod-.6)/.3);
  LT.sa=.27*(1-rain*.55)*(1-LT.night*.45);
  PAL={grass:gc('#79b85a'),grass2:gc('#6aa84d'),meadow:gc('#92cc68'),forest:gc('#3f8c48'),forest2:gc('#33793d'),
    pineA:gc('#256a43'),pineB:gc('#3a8a5a'),oakA:gc('#4a9a4a'),oakB:gc('#6dbd58'),hedge:gc('#2f7a3c')};
}
function shadowEll(x,y,rx,ry,k){
  const f=k||1;
  ctx.fillStyle='rgba(8,28,14,'+(LT.sa*f)+')';
  ctx.beginPath();ctx.ellipse(x+LT.sx*rx/16,y+LT.sy*ry/10+1,rx,ry,0,0,6.283);ctx.fill();
}
function pine(x,y,r,tone){
  shadowEll(x,y,r*.95,r*.8);
  ctx.fillStyle=mix(PAL.pineA,PAL.pineB,tone);
  ctx.beginPath();
  for(let k=0;k<14;k++){const a=k/14*6.283,rr2=k%2?r*.58:r;ctx.lineTo(x+Math.cos(a)*rr2,y+Math.sin(a)*rr2)}
  ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.14)';ctx.beginPath();ctx.arc(x-r*.22,y-r*.22,r*.36,0,6.283);ctx.fill();
  ctx.fillStyle=mix(PAL.pineA,'#0b2a1a',.4);ctx.beginPath();ctx.arc(x,y,r*.14,0,6.283);ctx.fill();
}
function oak(x,y,r,tone,blossom){
  shadowEll(x+1,y+1,r*1.05,r*.9);
  ctx.fillStyle=mix(PAL.oakA,PAL.oakB,tone*.5);
  ctx.beginPath();ctx.arc(x,y,r,0,6.283);ctx.arc(x-r*.55,y+r*.25,r*.62,0,6.283);ctx.arc(x+r*.55,y+r*.15,r*.62,0,6.283);ctx.fill();
  ctx.fillStyle=mix(PAL.oakA,PAL.oakB,.7);ctx.beginPath();ctx.arc(x-r*.18,y-r*.2,r*.62,0,6.283);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.16)';ctx.beginPath();ctx.arc(x-r*.3,y-r*.34,r*.3,0,6.283);ctx.fill();
  if(blossom){ctx.fillStyle=blossom;for(let k=0;k<6;k++){ctx.beginPath();ctx.arc(x+Math.cos(k*1.7)*r*.55,y+Math.sin(k*2.3)*r*.5,1.6,0,6.283);ctx.fill()}}
}
function roofHouse(x,y,w,h,roof,seed){
  ctx.fillStyle='rgba(10,20,12,'+(LT.sa*1.15)+')';
  ctx.fillRect(x+LT.sx*.32+1,y+LT.sy*.5+1,w,h);
  ctx.fillStyle='#efe3c9';ctx.fillRect(x-1,y-1,w+2,h+2);
  const horizontal=w>=h;
  const c1=roof,c2=mix(roof,'#000000',.22);
  if(horizontal){ctx.fillStyle=c1;ctx.fillRect(x,y,w,h/2);ctx.fillStyle=c2;ctx.fillRect(x,y+h/2,w,h/2);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x,y+h/2-.8,w,1.6)}
  else{ctx.fillStyle=c1;ctx.fillRect(x,y,w/2,h);ctx.fillStyle=c2;ctx.fillRect(x+w/2,y,w/2,h);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x+w/2-.8,y,1.6,h)}
  ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=.8;
  if(horizontal){for(let k=1;k<5;k++){const yy=y+h*k/5;ctx.beginPath();ctx.moveTo(x,yy);ctx.lineTo(x+w,yy);ctx.stroke()}}
  else{for(let k=1;k<5;k++){const xx=x+w*k/5;ctx.beginPath();ctx.moveTo(xx,y);ctx.lineTo(xx,y+h);ctx.stroke()}}
  if(rnd(seed)>.55){ctx.fillStyle='#6b5a4e';ctx.fillRect(x+w*(.2+rnd(seed+1)*.5),y+h*.15,3.5,3.5)}
  if(LT.night>0){ctx.fillStyle='rgba(255,214,120,'+(LT.night*.18)+')';ctx.beginPath();ctx.arc(x+w/2,y+h/2,Math.max(w,h)*.9,0,6.283);ctx.fill()}
}
function churchTop(x,y,s,roof){
  // cross-shaped roof with a square tower
  ctx.fillStyle='rgba(10,20,12,'+(LT.sa*1.2)+')';ctx.fillRect(x+LT.sx*.4,y+LT.sy*.6,36*s,14*s);ctx.fillRect(x+LT.sx*.4+11*s,y+LT.sy*.6-8*s,14*s,30*s);
  ctx.fillStyle=roof;ctx.fillRect(x,y,36*s,14*s);ctx.fillStyle=mix(roof,'#000',.22);ctx.fillRect(x,y+7*s,36*s,7*s);
  ctx.fillStyle=roof;ctx.fillRect(x+11*s,y-8*s,14*s,30*s);ctx.fillStyle=mix(roof,'#000',.22);ctx.fillRect(x+18*s,y-8*s,7*s,30*s);
  // tower with pyramid roof seen from above
  const tx=x+36*s,ty=y-2*s;
  ctx.fillStyle='#d9ccb0';ctx.fillRect(tx,ty,13*s,13*s);
  ctx.fillStyle=roof;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(tx+13*s,ty);ctx.lineTo(tx+6.5*s,ty+6.5*s);ctx.closePath();ctx.fill();
  ctx.fillStyle=mix(roof,'#000',.25);ctx.beginPath();ctx.moveTo(tx,ty+13*s);ctx.lineTo(tx+13*s,ty+13*s);ctx.lineTo(tx+6.5*s,ty+6.5*s);ctx.closePath();ctx.fill();
  ctx.fillStyle=mix(roof,'#fff',.2);ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(tx,ty+13*s);ctx.lineTo(tx+6.5*s,ty+6.5*s);ctx.closePath();ctx.fill();
}
function personTop(x,y,p,s,alpha,vest){
  ctx.save();ctx.globalAlpha=alpha==null?1:alpha;
  ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(x+1,y+1,7*s,5*s,0,0,6.283);ctx.fill();
  ctx.fillStyle=vest?'#ff9f1c':p.shirt;ctx.beginPath();ctx.ellipse(x,y,7*s,4.8*s,0,0,6.283);ctx.fill();
  if(vest){ctx.fillStyle='rgba(255,255,255,.7)';ctx.fillRect(x-4*s,y-.6*s,8*s,1.2*s)}
  ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(x,y,3.9*s,0,6.283);ctx.fill();
  ctx.fillStyle=vest?'#f6f1e0':p.hair;ctx.beginPath();ctx.arc(x,y-.4*s,4*s,Math.PI*.95,Math.PI*2.05);ctx.fill();
  ctx.restore();
}

/* ================= art: ground ================= */
const PW=300;
const WN=[{orchard:2,forest:2,rocks:1},{urban:2,field:1,orchard:1},{rocks:4,forest:3,meadow:1,vine:1},{forest:5,meadow:2,rocks:2},{urban:5,meadow:1,forest:1,village:1},{field:3,village:2,forest:2,meadow:2},{field:3,forest:3,village:1,meadow:1},{forest:4,meadow:2},{forest:3,meadow:3}];
const WS=[{urban:4,orchard:2,salt:3},{urban:5,field:1,salt:1},{rocks:3,forest:3,meadow:2,vine:1,village:1},{forest:4,meadow:3,rocks:1,village:1},{urban:6,village:2,meadow:1},{village:3,field:3,meadow:2,orchard:1},{urban:2,village:3,field:3,orchard:1},{forest:3,meadow:3,village:2},{meadow:5,forest:2,village:1}];
const TYPE_KEYS=['forest','meadow','field','village','vine','orchard','rocks','urban','salt'];
function patchType(wx,south,far,idx){
  let i=0;while(i<LAST&&STOPS[i+1].x<=wx)i++;
  const j=Math.min(LAST,i+1),a=STOPS[i].x,b=STOPS[j].x;
  const t=j===i?0:smooth((wx-a)/(b-a));
  const T=south?WS:WN;
  if(!south&&far){const m=smooth((wx-STOPS[4].x)/(STOPS[7].x-STOPS[4].x));if(rnd2(idx,31)<m*.75)return'mount'}
  let total=0;const w={};
  for(const k of TYPE_KEYS){w[k]=lerp(T[i][k]||0,T[j][k]||0,t);total+=w[k]}
  let r=rnd2(idx,13)*total;
  for(const k of TYPE_KEYS){r-=w[k];if(r<=0)return k}
  return'meadow';
}
// Every ground patch is drawn once into its own small canvas and then simply copied each frame.
// A patch is redrawn (a couple per frame at most) only when the light or the air quality changes noticeably.
const patchCache=new Map();
let buildBudget=0,evictTimer=0;
const patchScale=()=>Math.min(SC,1.5);   // patch pictures never need to be sharper than this (saves memory on phones)
function patchKey(){return Math.round(LT.clean*8)+'|'+Math.round(LT.sx/5)+'|'+Math.round(LT.night*5)+'|'+Math.round(LT.sa*20)+'|'+patchScale()}
function buildPatch(id,type,px,w,h,idx,key,old){
  const c=old||{canvas:document.createElement('canvas'),x:px};
  const ps=patchScale(),cw=Math.ceil(w*ps),ch=Math.ceil(h*ps);
  c.fail=false;
  const prevCtx=ctx,prevCam=CAMX;
  try{
    if(c.canvas.width!==cw||c.canvas.height!==ch){c.canvas.width=cw;c.canvas.height=ch}
    const pctx=c.canvas.getContext('2d');
    if(!pctx)throw new Error('no canvas context');
    ctx=pctx;ctx.setTransform(ps,0,0,ps,0,0);ctx.clearRect(0,0,w,h);
    CAMX=px;
    drawPatch(type,0,0,w,h,idx);
  }catch(e){c.fail=true;noteError(e)}
  finally{ctx=prevCtx;CAMX=prevCam}
  c.key=key;c.x=px;patchCache.set(id,c);
  return c;
}
function drawGround(camX){
  ctx.fillStyle=PAL.grass;ctx.fillRect(0,0,W,H);
  const key=patchKey();
  buildBudget=2;
  if(++evictTimer>120||patchCache.size>70){evictTimer=0;for(const[k,c]of patchCache)if(c.x<camX-2500||c.x>camX+W+2500)patchCache.delete(k);if(patchCache.size>70)patchCache.clear()}
  const rows=[{y:0,h:ROAD_N/2,s:0,far:1},{y:ROAD_N/2,h:ROAD_N/2,s:0,far:0},{y:ROAD_S,h:(H-ROAD_S)/2,s:1,far:0},{y:ROAD_S+(H-ROAD_S)/2,h:(H-ROAD_S)/2,s:1,far:1}];
  for(const r of rows){
    const off=r.far?150:0,i0=Math.floor((camX-off)/PW)-1,i1=Math.floor((camX+W-off)/PW)+1;
    for(let i=i0;i<=i1;i++){
      const px=i*PW+off,idx=i*2+r.far+(r.s?5000:0),id=idx;
      let c=patchCache.get(id);
      if(!c)c=buildPatch(id,patchType(px+PW/2,r.s,r.far,idx),px,PW+1,r.h,idx,key,null);
      else if(c.key!==key&&buildBudget>0){buildBudget--;c=buildPatch(id,patchType(px+PW/2,r.s,r.far,idx),px,PW+1,r.h,idx,key,c)}
      if(c.fail){drawPatch(patchType(px+PW/2,r.s,r.far,idx),px-camX,r.y,PW+1,r.h,idx)}   // could not cache: draw it directly
      else ctx.drawImage(c.canvas,0,0,c.canvas.width,c.canvas.height,px-camX,r.y,PW+1,r.h);
    }
  }
}
function drawPatch(type,x,y,w,h,seed){
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  switch(type){
    case'forest':pForest(x,y,w,h,seed);break;
    case'meadow':pMeadow(x,y,w,h,seed);break;
    case'field':pField(x,y,w,h,seed);break;
    case'village':pVillage(x,y,w,h,seed);break;
    case'vine':pVine(x,y,w,h,seed);break;
    case'orchard':pOrchard(x,y,w,h,seed);break;
    case'rocks':pRocks(x,y,w,h,seed);break;
    case'urban':pUrban(x,y,w,h,seed);break;
    case'salt':pSalt(x,y,w,h,seed);break;
    case'mount':pMount(x,y,w,h,seed);break;
  }
  ctx.restore();
}
function pForest(x,y,w,h,seed){
  ctx.fillStyle=PAL.forest;ctx.fillRect(x,y,w,h);
  ctx.fillStyle=PAL.forest2;
  for(let k=0;k<6;k++){ctx.globalAlpha=.5;ctx.beginPath();ctx.ellipse(x+rnd2(seed,k)*w,y+rnd2(seed,k+9)*h,30+rnd2(seed,k+3)*30,16+rnd2(seed,k+5)*14,0,0,6.283);ctx.fill()}
  ctx.globalAlpha=1;
  const alp=clamp((x+CAMX-STOPS[5].x)/7000,.15,.9),n=Math.floor(w*h/430);
  const list=[];
  for(let k=0;k<n;k++)list.push({x:x+rnd2(seed,k+40)*w,y:y+rnd2(seed,k+80)*h,r:8+rnd2(seed,k+120)*7,p:rnd2(seed,k+160)<alp,t:rnd2(seed,k+200)});
  list.sort((a,b)=>a.y-b.y);
  for(const t of list){if(t.p)pine(t.x,t.y,t.r,t.t);else oak(t.x,t.y,t.r*.95,t.t)}
}
function pMeadow(x,y,w,h,seed){
  ctx.fillStyle=PAL.meadow;ctx.fillRect(x,y,w,h);
  ctx.fillStyle='rgba(255,255,255,.07)';
  for(let k=0;k<h;k+=10)if((k/10)%2<1)ctx.fillRect(x,y+k,w,5);
  const n=Math.floor(w*h/240),cols=['#ffffff','#ffe27a','#ff9db5','#c9a7ff'];
  for(let k=0;k<n;k++){ctx.fillStyle=cols[Math.floor(rnd2(seed,k+300)*4)];ctx.globalAlpha=.85;ctx.beginPath();ctx.arc(x+rnd2(seed,k)*w,y+rnd2(seed,k+999)*h,1.1+rnd2(seed,k+7)*.9,0,6.283);ctx.fill()}
  ctx.globalAlpha=1;
  const wx=x+CAMX;
  if(rnd2(seed,2)>.45){ // round hay bales
    for(let k=0;k<3;k++){const bx=x+30+rnd2(seed,k+50)*(w-60),by=y+14+rnd2(seed,k+60)*(h-28);shadowEll(bx,by,9,8);ctx.fillStyle='#e6c96b';ctx.beginPath();ctx.arc(bx,by,8,0,6.283);ctx.fill();ctx.strokeStyle='#b99a43';ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(bx,by,5,0,6.283);ctx.arc(bx,by,2,0,6.283);ctx.stroke()}
  }
  if(wx>STOPS[6].x){ // cows and a wooden hayrack in the alpine meadows
    for(let k=0;k<3;k++){
      const cx=x+20+rnd2(seed,k+70)*(w-40),cy=y+12+rnd2(seed,k+75)*(h-24),a=rnd2(seed,k+80)*6.283;
      ctx.save();ctx.translate(cx,cy);ctx.rotate(a);
      ctx.fillStyle='rgba(0,0,0,.18)';ctx.beginPath();ctx.ellipse(2,2,11,6,0,0,6.283);ctx.fill();
      ctx.fillStyle='#f4f1ea';ctx.beginPath();ctx.ellipse(0,0,10,5.5,0,0,6.283);ctx.fill();
      ctx.fillStyle='#33302c';ctx.beginPath();ctx.ellipse(-2,-1,4,2.6,0,0,6.283);ctx.ellipse(4,1.5,3,2,0,0,6.283);ctx.fill();
      ctx.fillStyle='#f0e6dc';ctx.beginPath();ctx.ellipse(10,0,4,3,0,0,6.283);ctx.fill();
      ctx.restore();
    }
    if(rnd2(seed,3)>.5){const hx=x+40+rnd2(seed,90)*(w-120),hy=y+16+rnd2(seed,91)*(h-48);
      ctx.fillStyle='rgba(0,0,0,.2)';ctx.fillRect(hx+3,hy+3,64,26);ctx.fillStyle='#8a5a36';ctx.fillRect(hx,hy,64,26);
      ctx.fillStyle='#b27547';ctx.fillRect(hx,hy,64,13);ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(hx,hy+12.4,64,1.6);
      ctx.strokeStyle='rgba(0,0,0,.2)';ctx.lineWidth=1;for(let q=1;q<8;q++){ctx.beginPath();ctx.moveTo(hx+q*8,hy);ctx.lineTo(hx+q*8,hy+26);ctx.stroke()}}
  }
}
function pField(x,y,w,h,seed){
  const cols=[['#e0c565','#caa94b'],['#8cc152','#74aa3e'],['#a67c52','#8d6641'],['#f0d44a','#d9bb2e'],['#b8d46a','#9fc04f']];
  const n=2+Math.floor(rnd2(seed,1)*2);
  for(let k=0;k<n;k++){
    const c=cols[Math.floor(rnd2(seed,k+4)*cols.length)],sx=x+k*w/n,sw=w/n;
    ctx.fillStyle=c[0];ctx.fillRect(sx,y,sw+1,h);
    ctx.strokeStyle=c[1];ctx.lineWidth=2;
    const ver=rnd2(seed,k+9)>.5;
    ctx.beginPath();
    if(ver){for(let q=sx+4;q<sx+sw;q+=6){ctx.moveTo(q,y);ctx.lineTo(q,y+h)}}
    else{for(let q=y+4;q<y+h;q+=6){ctx.moveTo(sx,q);ctx.lineTo(sx+sw,q)}}
    ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=1;ctx.strokeRect(sx+.5,y+.5,sw,h-1);
  }
  ctx.fillStyle=PAL.hedge;
  for(let q=x+6;q<x+w;q+=11){ctx.beginPath();ctx.arc(q,y+2,3.4+rnd2(seed,q+CAMX)*1.4,0,6.283);ctx.fill()}
}
function pVillage(x,y,w,h,seed){
  ctx.fillStyle=PAL.grass2;ctx.fillRect(x,y,w,h);
  ctx.fillStyle='#9a9a94';ctx.fillRect(x,y+h*.5-3,w,6);
  ctx.fillStyle='rgba(255,255,255,.4)';for(let q=x;q<x+w;q+=18)ctx.fillRect(q,y+h*.5-.5,9,1);
  const n=5+Math.floor(rnd2(seed,2)*3),roofs=['#c8553d','#d9733f','#a8482f','#b86a3d'];
  for(let k=0;k<n;k++){
    const hx=x+12+(k/n)*(w-40)+rnd2(seed,k)*10,top=k%2===0,hw=22+rnd2(seed,k+9)*14,hh=16+rnd2(seed,k+19)*9;
    const hy=top?y+6+rnd2(seed,k+29)*(h*.5-hh-14):y+h*.5+8+rnd2(seed,k+39)*(h*.5-hh-14);
    ctx.fillStyle=gc('#9bd06d');ctx.fillRect(hx-5,hy-5,hw+10,hh+10);
    roofHouse(hx,hy,hw,hh,roofs[k%4],seed*7+k);
  }
  if(rnd2(seed,5)>.62)churchTop(x+w*.55,y+8,.9,'#b4533b');
  for(let k=0;k<4;k++)oak(x+rnd2(seed,k+70)*w,y+(k%2?h-8:8),7,rnd2(seed,k+71));
}
function pVine(x,y,w,h,seed){
  ctx.fillStyle='#8f7a4e';ctx.fillRect(x,y,w,h);
  for(let q=y+3;q<y+h;q+=6){
    ctx.strokeStyle=gc('#5c8f3a');ctx.lineWidth=3.2;ctx.beginPath();ctx.moveTo(x,q);ctx.lineTo(x+w,q);ctx.stroke();
    ctx.strokeStyle='rgba(180,230,120,.5)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,q-1);ctx.lineTo(x+w,q-1);ctx.stroke();
  }
  ctx.fillStyle='#6b5a3a';for(let q=x+6;q<x+w;q+=24)for(let r=y+3;r<y+h;r+=24){ctx.fillRect(q,r-2,1.6,5)}
  if(rnd2(seed,3)>.5)roofHouse(x+w*.6,y+h*.35,26,18,'#b4533b',seed);
}
function pOrchard(x,y,w,h,seed){
  ctx.fillStyle=PAL.grass;ctx.fillRect(x,y,w,h);
  const blossom=rnd2(seed,5)>.5?'#ffd7e4':null;
  for(let ty=y+9;ty<y+h;ty+=17)for(let tx=x+9+((ty/17|0)%2)*8;tx<x+w;tx+=17)oak(tx,ty,5.6,rnd2(tx+CAMX,ty),blossom);
}
function pRocks(x,y,w,h,seed){
  ctx.fillStyle='#c9c1ac';ctx.fillRect(x,y,w,h);
  ctx.fillStyle='rgba(120,110,90,.12)';for(let k=0;k<7;k++){ctx.beginPath();ctx.ellipse(x+rnd2(seed,k)*w,y+rnd2(seed,k+9)*h,28,12,.3,0,6.283);ctx.fill()}
  if(rnd2(seed,3)>.4){const cx=x+40+rnd2(seed,11)*(w-80),cy=y+h/2,r=Math.min(30,h/2-4);
    const g=ctx.createRadialGradient(cx-3,cy-3,2,cx,cy,r);g.addColorStop(0,'#5d6b4e');g.addColorStop(.7,'#8a936a');g.addColorStop(1,'#d8d0bc');
    ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(cx,cy,r*1.25,r,0,0,6.283);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=1.5;ctx.stroke()}
  ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=1.6;ctx.beginPath();
  const wy=y+8+rnd2(seed,21)*(h-16);ctx.moveTo(x,wy);for(let q=x;q<x+w;q+=14)ctx.lineTo(q+14,wy+(rnd2(seed,q+CAMX)-.5)*5);ctx.stroke();
  for(let k=0;k<8;k++){const bx=x+rnd2(seed,k+40)*w,by=y+rnd2(seed,k+50)*h,r=3+rnd2(seed,k+60)*4;
    ctx.fillStyle='rgba(0,0,0,.15)';ctx.beginPath();ctx.ellipse(bx+1.5,by+1.5,r,r*.8,0,0,6.283);ctx.fill();ctx.fillStyle=mix('#b8b2a2','#e4ddca',rnd2(seed,k));ctx.beginPath();ctx.ellipse(bx,by,r,r*.82,.4,0,6.283);ctx.fill()}
  for(let k=0;k<6;k++)oak(x+rnd2(seed,k+80)*w,y+rnd2(seed,k+90)*h,5+rnd2(seed,k+100)*3,rnd2(seed,k),null);
}
function pUrban(x,y,w,h,seed){
  ctx.fillStyle='#b8b9a6';ctx.fillRect(x,y,w,h);
  const roofs=['#c8553d','#d9733f','#a8482f','#b86a3d','#8b8f99','#c9753f','#9b4a3a'];
  const bw=40,bh=h>=88?42:38;
  for(let bx=x+3;bx<x+w;bx+=bw+5)for(let by=y+4;by<y+h-6;by+=bh+5){
    const s2=rnd2(bx+CAMX,by);
    if(s2>.88){ctx.fillStyle=gc('#8fbf70');ctx.fillRect(bx,by,bw,bh);oak(bx+bw/2,by+bh/2,10,s2);continue}
    const k=Math.floor(rnd2(bx+CAMX,by+3)*roofs.length);
    if(s2<.5)roofHouse(bx,by,bw,bh,roofs[k],s2*50);
    else{roofHouse(bx,by,bw*.48,bh,roofs[k],s2*40);roofHouse(bx+bw*.52,by,bw*.48,bh,roofs[(k+2)%roofs.length],s2*60)}
  }
  ctx.fillStyle='rgba(60,60,60,.25)';ctx.fillRect(x,y+h-3,w,3);
}
function pSalt(x,y,w,h,seed){
  ctx.fillStyle='#e9e1cc';ctx.fillRect(x,y,w,h);
  const cols=['#f1d9d3','#e9b9b2','#d8e8ec','#f6f2ea','#e6c9c4'];
  for(let bx=x+4;bx<x+w;bx+=44)for(let by=y+4;by<y+h-4;by+=26){
    ctx.fillStyle=cols[Math.floor(rnd2(bx+CAMX,by)*cols.length)];ctx.fillRect(bx,by,38,20);
    ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=2;ctx.strokeRect(bx,by,38,20);
    ctx.fillStyle='rgba(255,255,255,.4)';ctx.fillRect(bx+3,by+3,14,2);
  }
  if(rnd2(seed,4)>.5)roofHouse(x+w*.6,y+h*.3,28,16,'#b4533b',seed);
}
function pMount(x,y,w,h,seed){
  ctx.fillStyle='#8d8f84';ctx.fillRect(x,y,w,h);
  const snow=clamp((x+CAMX-STOPS[5].x)/9000,.15,1);
  for(let k=0;k<5;k++){
    const cx=x+rnd2(seed,k)*w,cy=y+rnd2(seed,k+9)*h*.7+8,r=28+rnd2(seed,k+3)*36;
    const g=ctx.createRadialGradient(cx-r*.3,cy-r*.3,2,cx,cy,r);
    g.addColorStop(0,'#d7d9d2');g.addColorStop(.55,'#9a9c92');g.addColorStop(1,'#5f625d');
    ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(cx,cy,r*1.35,r*.9,.3,0,6.283);ctx.fill();
    if(rnd2(seed,k+13)<snow){ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.ellipse(cx-r*.15,cy-r*.15,r*.55,r*.38,.3,0,6.283);ctx.fill()}
    ctx.strokeStyle='rgba(60,62,58,.35)';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+r*1.1,cy+r*.55);ctx.moveTo(cx,cy);ctx.lineTo(cx-r*.9,cy+r*.6);ctx.stroke();
  }
  for(let q=x;q<x+w;q+=14)if(rnd2(seed,q+CAMX)>.3)pine(q+4,y+h-4,7,rnd2(seed,q));
}
/* sea / lakes / rivers */
function shoreY(wx){return lerp(128,-40,smooth((wx-(STOPS[1].x+1300))/3800))+(noise1(wx/170)-.5)*26+Math.sin(wx/85)*4}
function drawSea(camX){
  const pts=[];let any=false;
  for(let sx=-12;sx<=W+12;sx+=12){const sy=shoreY(sx+camX);pts.push([sx,sy]);if(sy>4)any=true}
  if(!any)return;
  ctx.save();ctx.beginPath();ctx.moveTo(-12,-10);
  for(const p of pts)ctx.lineTo(p[0],Math.max(-10,p[1]));
  ctx.lineTo(W+12,-10);ctx.closePath();
  const g=ctx.createLinearGradient(0,0,0,170);g.addColorStop(0,'#1a73a8');g.addColorStop(.6,'#2fa3c9');g.addColorStop(1,'#7edbe0');
  ctx.fillStyle=g;ctx.fill();ctx.clip();
  ctx.strokeStyle='rgba(255,255,255,.28)';ctx.lineWidth=1.6;
  for(let k=0;k<30;k++){
    const wy=((k*37+TT*8)%170),wx=((k*131-camX*.9+Math.sin(TT*.7+k)*10)%(W+160)+W+160)%(W+160)-80;
    ctx.beginPath();ctx.moveTo(wx,wy);ctx.quadraticCurveTo(wx+12,wy-4,wx+24,wy);ctx.stroke();
  }
  ctx.restore();
  // sand + foam
  ctx.fillStyle='#ead9a6';ctx.beginPath();
  let started=false;
  for(const p of pts){if(p[1]<=2)continue;if(!started){ctx.moveTo(p[0],p[1]);started=true}else ctx.lineTo(p[0],p[1])}
  for(let k=pts.length-1;k>=0;k--){const p=pts[k];if(p[1]<=2)continue;ctx.lineTo(p[0],p[1]+13)}
  ctx.closePath();ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=2.6;ctx.beginPath();started=false;
  for(const p of pts){const yy=p[1]+Math.sin(TT*2+p[0]*.05)*1.4;if(p[1]<=2){started=false;continue}if(!started){ctx.moveTo(p[0],yy);started=true}else ctx.lineTo(p[0],yy)}
  ctx.stroke();
}
function lakeShape(cx,cy,rx,ry,seed){
  ctx.beginPath();
  for(let a=0;a<=6.4;a+=.18){const r=1+(noise1(a*1.7+seed)-.5)*.22;const x=cx+Math.cos(a)*rx*r,y=cy+Math.sin(a)*ry*r;if(a===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}
  ctx.closePath();
}
function drawLake(cx,cy,rx,ry,seed,camX){
  const sx=cx-camX;if(sx+rx<-20||sx-rx>W+20)return;
  ctx.save();
  lakeShape(sx,cy,rx+7,ry+7,seed);ctx.fillStyle='#bfe3a0';ctx.fill();
  lakeShape(sx,cy,rx,ry,seed);
  const g=ctx.createLinearGradient(0,cy-ry,0,cy+ry);g.addColorStop(0,'#1f8fb0');g.addColorStop(.5,'#2cb4c4');g.addColorStop(1,'#69d6d0');
  ctx.fillStyle=g;ctx.fill();ctx.clip();
  ctx.strokeStyle='rgba(255,255,255,.3)';ctx.lineWidth=1.5;
  for(let k=0;k<26;k++){const wy=cy-ry+((k*29+TT*6)%(ry*2)),wx=sx-rx+((k*97+TT*10)%(rx*2));ctx.beginPath();ctx.moveTo(wx,wy);ctx.quadraticCurveTo(wx+10,wy-3,wx+20,wy);ctx.stroke()}
  ctx.restore();
  lakeShape(sx,cy,rx,ry,seed);ctx.strokeStyle='rgba(255,255,255,.7)';ctx.lineWidth=2.2;ctx.stroke();
}
function drawRiver(r,camX){
  const sx=r.x-camX;if(sx<-r.w-60||sx>W+r.w+60)return;
  const mx=y=>sx+Math.sin(y*.017+r.x)*20+Math.sin(y*.041)*6;
  ctx.beginPath();
  for(let y=-6;y<=H+6;y+=10)ctx.lineTo(mx(y)-r.w/2-9,y);
  for(let y=H+6;y>=-6;y-=10)ctx.lineTo(mx(y)+r.w/2+9,y);
  ctx.closePath();ctx.fillStyle='#d7cc9c';ctx.fill();
  ctx.beginPath();
  for(let y=-6;y<=H+6;y+=10)ctx.lineTo(mx(y)-r.w/2,y);
  for(let y=H+6;y>=-6;y-=10)ctx.lineTo(mx(y)+r.w/2,y);
  ctx.closePath();
  const g=ctx.createLinearGradient(sx-r.w/2,0,sx+r.w/2,0);g.addColorStop(0,'#2b9ec0');g.addColorStop(.5,'#47c0d2');g.addColorStop(1,'#2b9ec0');
  ctx.fillStyle=g;ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.42)';ctx.lineWidth=1.4;
  for(let y=((TT*40)%38)-38;y<H;y+=38){ctx.beginPath();ctx.moveTo(mx(y)-r.w*.2,y);ctx.lineTo(mx(y+14)+r.w*.1,y+14);ctx.stroke()}
  for(let k=0;k<7;k++){const y=k*84+20;oak(mx(y)-r.w/2-16,y,8,rnd(k+r.x));oak(mx(y+40)+r.w/2+16,y+40,8,rnd(k+r.x+9))}
}
function drawBridgeDeck(r,camX){
  const sx=r.x-camX;if(sx<-r.w-80||sx>W+r.w+80)return;
  const hw=r.w/2+34;
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(sx-hw+3,ROAD_N-6,hw*2,ROAD_S-ROAD_N+16);
  ctx.fillStyle='#4b525c';ctx.fillRect(sx-hw,ROAD_N,hw*2,ROAD_S-ROAD_N);
  ctx.fillStyle='#b9bcc1';ctx.fillRect(sx-hw,ROAD_N-9,hw*2,9);ctx.fillRect(sx-hw,ROAD_S,hw*2,9);
  ctx.fillStyle='#8f949b';ctx.fillRect(sx-hw,ROAD_N-9,hw*2,2.5);ctx.fillRect(sx-hw,ROAD_S+6.5,hw*2,2.5);
  ctx.fillStyle='#9ea3aa';for(let q=sx-hw;q<=sx+hw;q+=18){ctx.fillRect(q,ROAD_N-10,3,11);ctx.fillRect(q,ROAD_S-1,3,11)}
}

/* ================= art: landmarks ================= */
function drawLandmarks(camX){
  for(let i=0;i<STOPS.length;i++){
    const s=STOPS[i],sx=s.x-camX;
    if(sx<-900||sx>W+900)continue;
    ctx.save();
    switch(s.kind){
      case'coast':lmPiran(sx);break;
      case'port':lmKoper(sx);break;
      case'karst':lmDivaca(sx);break;
      case'cave':lmPostojna(sx);break;
      case'city':lmLjubljana(sx);break;
      case'medieval':lmSkofja(sx);break;
      case'town':lmKranj(sx);break;
      case'lake':lmBled(sx);break;
      case'alps':lmBohinj(sx);break;
    }
    ctx.restore();
  }
}
function lmPiran(sx){
  // harbour mole + boats in the sea to the north
  ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(sx-52,96,44,76);
  ctx.fillStyle='#cfc8b4';ctx.fillRect(sx-56,92,40,80);ctx.fillStyle='#e6dfca';ctx.fillRect(sx-56,92,40,5);
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(sx-36,92,8,0,6.283);ctx.fill();ctx.fillStyle='#d9534f';ctx.beginPath();ctx.arc(sx-36,92,4,0,6.283);ctx.fill();
  for(let k=0;k<5;k++){
    const bx=sx+60+k*54,by=112+Math.sin(TT*1.2+k)*3+(k%2)*18;
    ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(bx+2,by+3,17,6,0,0,6.283);ctx.fill();
    ctx.fillStyle='#f6f6f2';ctx.beginPath();ctx.moveTo(bx-16,by);ctx.quadraticCurveTo(bx,by-8,bx+18,by);ctx.quadraticCurveTo(bx,by+8,bx-16,by);ctx.fill();
    ctx.fillStyle=['#e63946','#457b9d','#f4a261','#2a9d8f','#9b5de5'][k];ctx.beginPath();ctx.moveTo(bx-3,by);ctx.lineTo(bx+10,by-4);ctx.lineTo(bx+10,by+4);ctx.closePath();ctx.fill();
  }
  // old town on the south side: dense orange roofs, church and Tartini square
  const cols=['#c8553d','#d9733f','#b86a3d','#c9753f','#a8482f'];
  for(let k=0;k<30;k++){
    const hx=sx-420+(k%15)*58+rnd(k)*12,hy=k<15?492:516+rnd(k+3)*4,w=30+rnd(k+9)*20,h=18+rnd(k+19)*10;
    if(hx<sx-330+ -0&&false)continue;
    roofHouse(hx,hy,w,h,cols[k%5],k);
  }
  ctx.fillStyle='#e9e0c8';ctx.fillRect(sx+60,490,120,38);ctx.strokeStyle='rgba(0,0,0,.12)';ctx.strokeRect(sx+60.5,490.5,119,37);
  ctx.fillStyle='#9aa4ad';ctx.beginPath();ctx.arc(sx+120,509,5,0,6.283);ctx.fill();
  churchTop(sx-260,496,1.1,'#b4533b');
}
function lmKoper(sx){
  // container port in the north: quay, container stacks, cranes and a big cargo ship
  ctx.fillStyle='#9ba0a6';ctx.fillRect(sx-560,100,900,72);ctx.fillStyle='#b8bcc1';ctx.fillRect(sx-560,100,900,5);
  const cc=['#d1495b','#edae49','#00798c','#30638e','#66a182','#e07a5f'];
  for(let gx=0;gx<14;gx++)for(let gy=0;gy<3;gy++){
    const x=sx-540+gx*52,y=112+gy*18;
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(x+3,y+3,46,14);
    ctx.fillStyle=cc[Math.floor(rnd2(gx,gy)*cc.length)];ctx.fillRect(x,y,46,14);
    ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1;for(let q=4;q<46;q+=6){ctx.beginPath();ctx.moveTo(x+q,y);ctx.lineTo(x+q,y+14);ctx.stroke()}
  }
  for(const cx of[sx-180,sx+120]){
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(cx+4,40,10,100);ctx.fillStyle='#d9534f';ctx.fillRect(cx,36,10,96);ctx.fillStyle='#f3f3f3';ctx.fillRect(cx,36,10,8);
    ctx.fillStyle='#444';ctx.fillRect(cx-8,128,26,5);
  }
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(sx-226,24,400,44);
  const hg=ctx.createLinearGradient(0,18,0,60);hg.addColorStop(0,'#27425f');hg.addColorStop(1,'#16293d');
  ctx.fillStyle=hg;rr(sx-230,18,400,40,16);ctx.fill();
  for(let k=0;k<12;k++){ctx.fillStyle=cc[k%cc.length];ctx.fillRect(sx-210+k*28,24,24,12)}
  ctx.fillStyle='#e8e8e8';ctx.fillRect(sx+130,28,34,22);
  // tug boat
  ctx.fillStyle='#f4a261';rr(sx+230,70,40,16,7);ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(sx+246,73,12,10);
}
function lmDivaca(sx){
  const cx=sx+60,cy=498,g=ctx.createRadialGradient(cx,cy,6,cx,cy,78);
  g.addColorStop(0,'#1e3b2a');g.addColorStop(.45,'#3d6b45');g.addColorStop(.75,'#8a936a');g.addColorStop(1,'#d8d0bc');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(cx,cy,100,66,0,0,6.283);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.5)';ctx.lineWidth=2;ctx.stroke();
  for(let k=0;k<9;k++){const a=k/9*6.283;pine(cx+Math.cos(a)*38,cy+Math.sin(a)*24,7,rnd(k))}
  roofHouse(sx-250,486,60,30,'#8b8f99',3);roofHouse(sx-180,488,34,26,'#b4533b',4);
  ctx.fillStyle='#6f7176';ctx.fillRect(sx-262,520,170,16);
  for(let k=0;k<6;k++){ctx.fillStyle=CAR_COLORS[(k*3)%CAR_COLORS.length];rr(sx-256+k*27,523,22,10,3);ctx.fill()}
  ctx.strokeStyle='#8a5a36';ctx.lineWidth=2.4;ctx.setLineDash([6,4]);ctx.beginPath();ctx.ellipse(cx,cy,104,70,0,0,6.283);ctx.stroke();ctx.setLineDash([]);
}
function lmPostojna(sx){
  // limestone hill with the cave mouth, rails and the visitor centre
  const hx=sx+40,hy=500;
  const g=ctx.createRadialGradient(hx-20,hy-18,6,hx,hy,150);g.addColorStop(0,'#d8d2c0');g.addColorStop(.6,'#a9a391');g.addColorStop(1,'#6f6a5e');
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(hx,hy+10,170,62,0,Math.PI,0);ctx.fill();ctx.beginPath();ctx.ellipse(hx,hy+10,170,62,0,0,Math.PI);ctx.fill();
  for(let k=0;k<10;k++)pine(hx-140+k*30,hy-34+rnd(k)*14,8,rnd(k));
  ctx.fillStyle='#14171c';ctx.beginPath();ctx.ellipse(hx,hy+14,50,26,0,0,6.283);ctx.fill();
  ctx.fillStyle='rgba(255,210,120,.5)';ctx.beginPath();ctx.ellipse(hx,hy+16,30,12,0,0,6.283);ctx.fill();
  ctx.strokeStyle='#6a6a6a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(hx-60,hy+10);ctx.lineTo(hx-200,hy+10);ctx.moveTo(hx-60,hy+18);ctx.lineTo(hx-200,hy+18);ctx.stroke();
  ctx.fillStyle='#e04b4b';rr(hx-130,hy+6,34,16,4);ctx.fill();ctx.fillStyle='#f5f5f5';rr(hx-96,hy+7,22,14,4);ctx.fill();
  roofHouse(sx-300,488,70,34,'#8b8f99',9);roofHouse(sx-220,492,30,22,'#b4533b',10);
  // Predjama-like castle in a cliff to the north
  const cx=sx+260;
  ctx.fillStyle='#8b857a';ctx.beginPath();ctx.moveTo(cx-100,172);ctx.lineTo(cx-80,52);ctx.lineTo(cx+10,26);ctx.lineTo(cx+100,60);ctx.lineTo(cx+120,172);ctx.closePath();ctx.fill();
  ctx.fillStyle='#a8a398';ctx.beginPath();ctx.moveTo(cx-80,52);ctx.lineTo(cx+10,26);ctx.lineTo(cx+20,80);ctx.lineTo(cx-60,100);ctx.closePath();ctx.fill();
  roofHouse(cx-40,56,50,26,'#b4533b',12);roofHouse(cx+14,70,26,20,'#8b4a38',13);
  ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(cx-90,150);ctx.lineTo(cx-50,100);ctx.moveTo(cx+80,160);ctx.lineTo(cx+50,100);ctx.stroke();
}
function lmLjubljana(sx){
  // castle hill (round hill with contours) and the castle on top
  const cx=sx+210,cy=486,g=ctx.createRadialGradient(cx-24,cy-20,4,cx,cy,100);
  g.addColorStop(0,'#9fd08a');g.addColorStop(.6,gc('#6aa84d'));g.addColorStop(1,gc('#4d8a3c'));
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(cx,cy,110,60,0,0,6.283);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.18)';ctx.lineWidth=1.4;for(const r of[.78,.56,.34]){ctx.beginPath();ctx.ellipse(cx,cy,110*r,60*r,0,0,6.283);ctx.stroke()}
  for(let k=0;k<12;k++){const a=k/12*6.283;oak(cx+Math.cos(a)*90,cy+Math.sin(a)*48,7,rnd(k))}
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(cx-36+4,cy-24+4,72,44);
  ctx.fillStyle='#d8cdb6';ctx.fillRect(cx-36,cy-24,72,44);ctx.fillStyle='#8aa86a';ctx.fillRect(cx-24,cy-12,48,20);
  for(const[tx,ty]of[[-40,-28],[28,-28],[-40,14],[28,14]]){ctx.fillStyle='#cfc2a8';ctx.fillRect(cx+tx,cy+ty,16,16);ctx.fillStyle='#b4533b';ctx.fillRect(cx+tx+3,cy+ty+3,10,10)}
  // Tivoli park + cathedral to the north
  ctx.fillStyle=gc('#8fbf70');ctx.fillRect(sx-420,112,300,60);
  for(let k=0;k<14;k++)oak(sx-410+k*21,126+(k%3)*14,9,rnd(k));
  ctx.strokeStyle='#e9e0c8';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(sx-420,150);ctx.quadraticCurveTo(sx-270,120,sx-120,150);ctx.stroke();
  churchTop(sx-60,128,1.3,'#8b8f99');
  ctx.fillStyle='#3f9b6b';ctx.beginPath();ctx.arc(sx-60+18*1.3,128+7*1.3,7,0,6.283);ctx.fill();ctx.fillStyle='rgba(255,255,255,.3)';ctx.beginPath();ctx.arc(sx-62+18*1.3,126+7*1.3,3,0,6.283);ctx.fill();
}
function lmSkofja(sx){
  const cx=sx+180,cy=64,g=ctx.createRadialGradient(cx-18,cy-16,4,cx,cy,90);
  g.addColorStop(0,'#a4d58f');g.addColorStop(.6,gc('#6aa84d'));g.addColorStop(1,gc('#3f7f35'));
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(cx,cy,120,64,0,0,6.283);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.2)';ctx.lineWidth=1.3;for(const r of[.75,.5]){ctx.beginPath();ctx.ellipse(cx,cy,120*r,64*r,0,0,6.283);ctx.stroke()}
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(cx-30+4,cy-20+4,62,40);ctx.fillStyle='#d9ccb0';ctx.fillRect(cx-30,cy-20,62,40);
  roofHouse(cx-24,cy-14,24,28,'#b4533b',21);roofHouse(cx+4,cy-14,22,28,'#a8482f',22);
  for(const[tx,ty]of[[-34,-24],[24,-24],[24,10]]){ctx.fillStyle='#cfc2a8';ctx.fillRect(cx+tx,cy+ty,12,12);ctx.fillStyle='#8b4a38';ctx.fillRect(cx+tx+2,cy+ty+2,8,8)}
  // medieval square in the old town (south)
  ctx.fillStyle='#e6dcc2';ctx.fillRect(sx-140,488,200,40);ctx.strokeStyle='rgba(0,0,0,.14)';ctx.lineWidth=1;for(let q=0;q<200;q+=20){ctx.beginPath();ctx.moveTo(sx-140+q,488);ctx.lineTo(sx-140+q,528);ctx.stroke()}
  const cols=['#c8553d','#d9733f','#b86a3d','#a8482f'];
  for(let k=0;k<7;k++){roofHouse(sx-140+k*30,470+(k%2)*2,28,18,cols[k%4],k+30);roofHouse(sx-140+k*30,532,28,16,cols[(k+1)%4],k+40)}
  ctx.fillStyle='#9aa4ad';ctx.beginPath();ctx.arc(sx-40,508,5,0,6.283);ctx.fill();
}
function lmKranj(sx){
  // Sava gorge to the north
  ctx.fillStyle='#6f6a5e';ctx.beginPath();ctx.moveTo(sx-420,0);ctx.lineTo(sx+380,0);ctx.lineTo(sx+380,128);ctx.quadraticCurveTo(sx,150,sx-420,120);ctx.closePath();ctx.fill();
  ctx.fillStyle='#8d877a';ctx.beginPath();ctx.moveTo(sx-420,0);ctx.lineTo(sx+380,0);ctx.lineTo(sx+380,70);ctx.quadraticCurveTo(sx,90,sx-420,60);ctx.closePath();ctx.fill();
  const wg=ctx.createLinearGradient(0,30,0,70);wg.addColorStop(0,'#1f8fb0');wg.addColorStop(1,'#3fb4cf');
  ctx.fillStyle=wg;ctx.beginPath();ctx.moveTo(sx-420,22);ctx.quadraticCurveTo(sx-120,56,sx+130,24);ctx.quadraticCurveTo(sx+250,12,sx+380,40);ctx.lineTo(sx+380,56);ctx.quadraticCurveTo(sx+240,30,sx+130,44);ctx.quadraticCurveTo(sx-120,76,sx-420,44);ctx.closePath();ctx.fill();
  for(let k=0;k<18;k++)pine(sx-400+k*45,94+(k%3)*12,8,rnd(k));
  // old town roofs and a church with a spire
  const cols=['#c8553d','#d9733f','#b86a3d','#a8482f'];
  for(let k=0;k<12;k++)roofHouse(sx-250+(k%6)*48,488+Math.floor(k/6)*34,36,22,cols[k%4],k+50);
  churchTop(sx+70,492,1.2,'#8b4a38');
}
function lmBled(sx){
  // island with the pilgrimage church, boats, and the castle on the cliff
  const ix=sx-160,iy=104;
  ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(ix+4,iy+5,58,36,0,0,6.283);ctx.fill();
  ctx.fillStyle='#d8cfa0';ctx.beginPath();ctx.ellipse(ix,iy,58,36,0,0,6.283);ctx.fill();
  ctx.fillStyle=gc('#6aa84d');ctx.beginPath();ctx.ellipse(ix,iy,52,31,0,0,6.283);ctx.fill();
  for(let k=0;k<9;k++){const a=k/9*6.283;oak(ix+Math.cos(a)*38,iy+Math.sin(a)*21,8,rnd(k))}
  churchTop(ix-22,iy-8,.85,'#c8553d');
  for(let k=0;k<4;k++){
    const bx=ix+90+k*52,by=96+k*7+Math.sin(TT*1.1+k)*2;
    ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(bx+2,by+3,16,6,0,0,6.283);ctx.fill();
    ctx.fillStyle='#8a5a36';ctx.beginPath();ctx.moveTo(bx-16,by);ctx.quadraticCurveTo(bx,by-8,bx+18,by);ctx.quadraticCurveTo(bx,by+8,bx-16,by);ctx.fill();
    ctx.fillStyle=['#e63946','#f4a261','#2a9d8f','#9b5de5'][k];ctx.beginPath();ctx.ellipse(bx,by,9,5.5,0,0,6.283);ctx.fill();
  }
  const cx=sx-560;
  ctx.fillStyle='#8c887c';ctx.beginPath();ctx.moveTo(cx-60,172);ctx.lineTo(cx-50,86);ctx.lineTo(cx+10,66);ctx.lineTo(cx+60,92);ctx.lineTo(cx+70,172);ctx.closePath();ctx.fill();
  roofHouse(cx-30,80,40,22,'#b4533b',60);roofHouse(cx+14,88,24,18,'#8b4a38',61);
  // hotels south of the road
  const cols=['#c8553d','#d9733f','#b86a3d'];
  for(let k=0;k<7;k++){roofHouse(sx+80+k*54,492+(k%2)*20,42,26,cols[k%3],k+70);oak(sx+60+k*54,526,8,rnd(k))}
}
function lmBohinj(sx){
  const cx=sx-740;
  // wooden church + stone bridge at the end of the lake
  churchTop(sx+420,114,1,'#8b4a38');
  ctx.fillStyle='#bdb7a6';rr(sx+360,150,90,12,6);ctx.fill();ctx.strokeStyle='#8f8a7a';ctx.lineWidth=1.4;ctx.stroke();
  // hayracks (kozolec)
  for(let k=0;k<3;k++){
    const hx=sx-250+k*120,hy=486+(k%2)*18;
    ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(hx+4,hy+4,72,26);
    ctx.fillStyle='#8a5a36';ctx.fillRect(hx,hy,72,26);ctx.fillStyle='#b27547';ctx.fillRect(hx,hy,72,13);
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(hx,hy+12.4,72,1.6);
    ctx.strokeStyle='rgba(0,0,0,.2)';ctx.lineWidth=1;for(let q=1;q<9;q++){ctx.beginPath();ctx.moveTo(hx+q*8,hy);ctx.lineTo(hx+q*8,hy+26);ctx.stroke()}
  }
  // sheep on the meadow
  for(let k=0;k<7;k++){const px=sx+40+k*38+rnd(k)*14,py=500+rnd(k+9)*30;ctx.fillStyle='rgba(0,0,0,.15)';ctx.beginPath();ctx.ellipse(px+2,py+2,9,7,0,0,6.283);ctx.fill();ctx.fillStyle='#f6f4ee';ctx.beginPath();ctx.arc(px,py,7.5,0,6.283);ctx.fill();ctx.fillStyle='#3a3530';ctx.beginPath();ctx.arc(px+7,py,3,0,6.283);ctx.fill()}
}

/* ================= art: road ================= */
let asphaltPattern=null;
function makeAsphalt(){
  try{
    const c=document.createElement('canvas');c.width=160;c.height=200;
    const k=c.getContext('2d');
    k.fillStyle='#464b55';k.fillRect(0,0,160,200);
    for(let i=0;i<900;i++){k.fillStyle='rgba('+(i%3?'255,255,255':'0,0,0')+','+(.035+rnd(i)*.05)+')';k.fillRect(rnd(i+3)*160,rnd(i+7)*200,1+rnd(i+11)*1.4,1+rnd(i+13)*1.4)}
    asphaltPattern=ctx.createPattern(c,'repeat');
  }catch(e){asphaltPattern=null}
}
function drawRoadBase(camX){
  ctx.fillStyle='#b9b5a8';ctx.fillRect(0,ROAD_N-10,W,12);
  ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(0,ROAD_N-10,W,2);
  ctx.fillStyle='#464b55';ctx.fillRect(0,ROAD_N,W,ROAD_S-ROAD_N);
  if(asphaltPattern){ctx.save();ctx.translate(-((camX%160)+160)%160,0);ctx.fillStyle=asphaltPattern;ctx.fillRect(0,ROAD_N,W+160,ROAD_S-ROAD_N);ctx.restore()}
  // darker tyre tracks in every lane
  ctx.fillStyle='rgba(0,0,0,.10)';
  for(const ly of LANES){ctx.fillRect(0,ly-14,W,8);ctx.fillRect(0,ly+6,W,8)}
  ctx.fillStyle='#c9c5b8';ctx.fillRect(0,ROAD_S-1,W,9);ctx.fillStyle='rgba(0,0,0,.2)';ctx.fillRect(0,ROAD_S+7,W,2);
}
function drawMarkings(camX){
  ctx.fillStyle='#f2c94c';ctx.fillRect(0,MID-3.5,W,2.5);ctx.fillRect(0,MID+1,W,2.5);
  ctx.fillStyle='rgba(255,255,255,.88)';
  ctx.fillRect(0,ROAD_N+6,W,2.5);ctx.fillRect(0,ROAD_S-8.5,W,2.5);
  const off=-((camX%80)+80)%80;
  for(let x=off-80;x<W+80;x+=80){ctx.fillRect(x,(LANES[0]+LANES[1])/2-1.1,40,2.2);ctx.fillRect(x,EBY-1.1,40,2.2)}
}
function drawRoadDecor(camX){
  // painted slow-down text before accidents / works
  ctx.save();ctx.fillStyle='rgba(255,255,255,.55)';ctx.font='800 20px Inter,Arial,sans-serif';ctx.textAlign='center';
  for(const ev of G.events){
    if(!(ev.t==='accA'||ev.t==='accB'||ev.t==='works'||ev.t==='bus'))continue;
    const x=ev.x-720-camX;if(x<-60||x>W+60)continue;
    for(const ly of[LANES[2],LANES[3]])ctx.fillText('SLOW',x,ly+7);
  }
  ctx.restore();
}
function drawBay(i,camX){
  const s=STOPS[i],sx=s.x-camX;
  if(sx<-BAY_FULL-BAY_TAPER-60||sx>W+BAY_FULL+BAY_TAPER+60)return;
  // pocket in the kerb
  ctx.fillStyle='#464b55';
  ctx.beginPath();ctx.moveTo(sx-BAY_FULL-BAY_TAPER,ROAD_S-1);ctx.lineTo(sx-BAY_FULL,ROAD_S+BAY_D);ctx.lineTo(sx+BAY_FULL,ROAD_S+BAY_D);ctx.lineTo(sx+BAY_FULL+BAY_TAPER,ROAD_S-1);ctx.closePath();ctx.fill();
  ctx.fillStyle='rgba(0,0,0,.1)';ctx.fillRect(sx-150,ROAD_S+8,300,10);
  ctx.strokeStyle='rgba(255,255,255,.85)';ctx.lineWidth=2.4;
  ctx.beginPath();ctx.moveTo(sx-BAY_FULL-BAY_TAPER,ROAD_S-1);ctx.lineTo(sx-BAY_FULL,ROAD_S+BAY_D);ctx.lineTo(sx+BAY_FULL,ROAD_S+BAY_D);ctx.lineTo(sx+BAY_FULL+BAY_TAPER,ROAD_S-1);ctx.stroke();
  
  // platform
  ctx.fillStyle='rgba(0,0,0,.2)';rr(sx-244,PLAT_Y-8+3,492,46,9);ctx.fill();
  ctx.fillStyle='#d4cfc1';rr(sx-246,PLAT_Y-10,492,46,9);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.08)';ctx.lineWidth=1;for(let q=-240;q<240;q+=24){ctx.beginPath();ctx.moveTo(sx+q,PLAT_Y-8);ctx.lineTo(sx+q,PLAT_Y+34);ctx.stroke()}
  ctx.fillStyle='#f2c94c';ctx.fillRect(sx-246,PLAT_Y-10,492,5);
  ctx.fillStyle='rgba(0,0,0,.25)';for(let q=-244;q<244;q+=10)ctx.fillRect(sx+q,PLAT_Y-10,4,5);
  // shelter (glass roof seen from above), bench and sign
  ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(sx+34,PLAT_Y+8,118,26);
  ctx.fillStyle='rgba(170,215,235,.7)';ctx.fillRect(sx+30,PLAT_Y+4,118,26);
  ctx.strokeStyle='#37424d';ctx.lineWidth=2;ctx.strokeRect(sx+30,PLAT_Y+4,118,26);ctx.beginPath();ctx.moveTo(sx+89,PLAT_Y+4);ctx.lineTo(sx+89,PLAT_Y+30);ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.35)';ctx.beginPath();ctx.moveTo(sx+34,PLAT_Y+6);ctx.lineTo(sx+70,PLAT_Y+6);ctx.lineTo(sx+44,PLAT_Y+28);ctx.lineTo(sx+34,PLAT_Y+28);ctx.fill();
  ctx.fillStyle='#2dd4a7';ctx.fillRect(sx+30,PLAT_Y+2,118,3);
  ctx.fillStyle='#8a5a36';ctx.fillRect(sx-96,PLAT_Y+24,40,8);ctx.fillStyle='#b27547';ctx.fillRect(sx-96,PLAT_Y+24,40,4);
  ctx.fillStyle='#4b5560';ctx.beginPath();ctx.arc(sx-130,PLAT_Y+22,5,0,6.283);ctx.fill();
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(sx+3,PLAT_Y+22,9,6,0,0,6.283);ctx.fill();
  ctx.fillStyle='#2563eb';ctx.beginPath();ctx.arc(sx,PLAT_Y+19,9,0,6.283);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=1.6;ctx.stroke();
  ctx.fillStyle='#fff';rr(sx-5,PLAT_Y+14,10,8,2);ctx.fill();
  // name plate under the platform
  ctx.font='700 15px Inter,Arial,sans-serif';ctx.textAlign='center';
  const tw=ctx.measureText(s.name).width+26;
  ctx.fillStyle='rgba(8,24,18,.9)';rr(sx-tw/2,PLAT_Y+44,tw,26,13);ctx.fill();ctx.strokeStyle='#d8f277';ctx.lineWidth=1.8;ctx.stroke();
  ctx.fillStyle='#fff';ctx.fillText(s.name,sx,PLAT_Y+62);
  // people waiting
  const wait=G.waiting[i];
  for(let k=0;k<wait.length;k++){
    const px=sx-56+k*14+(k%2)*3,py=PLAT_Y+8+(k%3)*7+Math.sin(TT*1.6+k*1.9)*.8;
    personTop(px,py,wait[k],1.25);
  }
}
function drawZone(camX){
  const n=nearestStop(G.busX);
  const s=STOPS[n.i],cx=s.x-DOOR_OFF-camX;
  if(cx<-250||cx>W+250)return;
  const aligned=n.d<ZONE_X&&G.busY>=ROAD_S+12,slow=Math.hypot(G.vx,G.vy)<22&&Math.abs(G.heading)<.3;
  const ok=aligned&&slow,pulse=.5+.5*Math.sin(TT*5);
  ctx.save();
  ctx.fillStyle=ok?'rgba(216,242,119,'+(.26+.12*pulse)+')':'rgba(45,212,167,.14)';
  rr(cx-86,ROAD_S+12,172,50,10);ctx.fill();
  ctx.strokeStyle=ok?'#d8f277':'#2dd4a7';ctx.lineWidth=3;ctx.setLineDash([12,8]);ctx.stroke();ctx.setLineDash([]);
  ctx.fillStyle=ok?'#0b1b14':'rgba(255,255,255,.9)';
  if(ok){ctx.fillStyle='rgba(8,24,18,.9)';rr(cx-62,ROAD_S+24,124,26,13);ctx.fill();ctx.fillStyle='#d8f277'}
  ctx.font='800 14px Inter,Arial,sans-serif';ctx.textAlign='center';
  ctx.fillText(ok?'PRESS SPACE':'PARK HERE',cx,ROAD_S+42);
  ctx.restore();
}

/* ================= art: vehicles ================= */
// Draw this inside the vehicle's own (possibly rotated) frame and pass its rotation in 'ang':
// the shadow then turns with the vehicle but still falls away from the sun.
function softShadow(x,y,hw,hh,r,k,ang){
  let ox=LT.sx*.35+2,oy=LT.sy*.5+2;
  if(ang){const c=Math.cos(-ang),sn=Math.sin(-ang),rx=ox*c-oy*sn;oy=ox*sn+oy*c;ox=rx}
  ctx.fillStyle='rgba(6,16,10,'+(LT.sa*.5*k)+')';rr(x-hw+ox-3,y-hh+oy-2,hw*2+6,hh*2+5,r+3);ctx.fill();
  ctx.fillStyle='rgba(6,16,10,'+(LT.sa*.62*k)+')';rr(x-hw+ox,y-hh+oy,hw*2,hh*2,r);ctx.fill();
  ctx.fillStyle='rgba(0,0,0,'+(.2*k)+')';rr(x-hw+1,y-hh+1.5,hw*2-2,hh*2-.5,r);ctx.fill();
}
function dentMarks(hw,hh){
  ctx.strokeStyle='rgba(0,0,0,.45)';ctx.lineWidth=1.6;ctx.beginPath();
  ctx.moveTo(-hw*.7,-hh*.5);ctx.lineTo(-hw*.4,hh*.2);ctx.lineTo(-hw*.1,-hh*.3);ctx.moveTo(hw*.2,hh*.6);ctx.lineTo(hw*.55,0);ctx.lineTo(hw*.8,hh*.5);ctx.stroke();
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(hw*.5,-hh*.2,hw*.2,hh*.35,.4,0,6.283);ctx.fill();
}
function vehicle(x,y,hw,hh,dir,color,type,o){
  o=o||{};
  ctx.save();ctx.translate(x,y);
  if(o.ang)ctx.rotate(o.ang);
  softShadow(0,0,hw,hh,hh*.5,1,o.ang||0);
  if(dir<0)ctx.scale(-1,1);
  const body=color,dark=mix(color,'#000',.35),light=mix(color,'#fff',.35);
  if(type==='truck'){
    ctx.fillStyle='#e8eaed';rr(-hw,-hh+1,hw*1.35,hh*2-2,3);ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,.15)';ctx.lineWidth=1;for(let q=-hw+8;q<hw*.35;q+=9){ctx.beginPath();ctx.moveTo(q,-hh+2);ctx.lineTo(q,hh-2);ctx.stroke()}
    ctx.fillStyle=body;rr(hw*.38,-hh+2,hw*.62,hh*2-4,6);ctx.fill();
    ctx.fillStyle='#1d2733';rr(hw*.76,-hh+5,hw*.2,hh*2-10,4);ctx.fill();
    ctx.fillStyle=light;ctx.fillRect(hw*.42,-hh+4,hw*.28,hh*2-8);
  }else if(type==='bus'){
    ctx.fillStyle=body;rr(-hw,-hh,hw*2,hh*2,8);ctx.fill();ctx.fillStyle='rgba(255,255,255,.2)';rr(-hw+2,-hh+1,hw*2-4,hh*.7,5);ctx.fill();ctx.fillStyle='rgba(0,0,0,.2)';rr(-hw+2,hh*.35,hw*2-4,hh*.62,5);ctx.fill();
    ctx.fillStyle='#e8eef5';rr(-hw+5,-hh+4,hw*2-12,hh*2-8,5);ctx.fill();
    ctx.fillStyle='#c4ccd6';ctx.fillRect(-hw+16,-6,28,12);ctx.fillRect(-hw+54,-6,28,12);
    ctx.fillStyle='#1d2733';rr(hw-12,-hh+3,9,hh*2-6,3);ctx.fill();
  }else{
    ctx.fillStyle=body;rr(-hw,-hh,hw*2,hh*2,hh*.55);ctx.fill();ctx.fillStyle='rgba(255,255,255,.18)';rr(-hw+3,-hh+1.5,hw*2-6,hh*.75,hh*.35);ctx.fill();ctx.fillStyle='rgba(0,0,0,.2)';rr(-hw+3,hh*.3,hw*2-6,hh*.66,hh*.35);ctx.fill();
    ctx.fillStyle='#1d2733';
    if(type==='van'){rr(hw*.62,-hh+3,hw*.28,hh*2-6,4);ctx.fill();ctx.fillStyle=mix(body,'#fff',.15);rr(-hw*.9,-hh+3,hw*1.45,hh*2-6,5);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.14)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-hw*.2,-hh+3);ctx.lineTo(-hw*.2,hh-3);ctx.stroke()}
    else{
      ctx.beginPath();ctx.moveTo(hw*.2,-hh+3);ctx.lineTo(hw*.55,-hh+5);ctx.lineTo(hw*.55,hh-5);ctx.lineTo(hw*.2,hh-3);ctx.closePath();ctx.fill();
      rr(-hw*.62,-hh+4,hw*.17,hh*2-8,3);ctx.fill();
      ctx.fillStyle=mix(body,'#fff',.2);rr(-hw*.42,-hh+3,hw*.6,hh*2-6,6);ctx.fill();
      ctx.fillStyle='rgba(255,255,255,.2)';ctx.fillRect(-hw*.36,-hh+5,hw*.45,3);
    }
  }
  ctx.fillStyle='#14171c';
  ctx.fillRect(-hw*.62,-hh-1.6,10,3);ctx.fillRect(-hw*.62,hh-1.4,10,3);ctx.fillRect(hw*.42,-hh-1.6,10,3);ctx.fillRect(hw*.42,hh-1.4,10,3);
  ctx.fillStyle=body;ctx.fillRect(hw*.32,-hh-3,5,3);ctx.fillRect(hw*.32,hh,5,3);
  ctx.fillStyle=o.dim?'#c8c2a0':'#fff6c2';ctx.fillRect(hw-3,-hh*.62,3.4,hh*.45);ctx.fillRect(hw-3,hh*.17,3.4,hh*.45);
  const bright=o.brake||o.hazard;
  ctx.fillStyle=bright?'#ff3030':'#9a2828';ctx.fillRect(-hw,-hh*.62,3.2,hh*.45);ctx.fillRect(-hw,hh*.17,3.2,hh*.45);
  if(o.brake){ctx.fillStyle='rgba(255,50,50,.28)';ctx.beginPath();ctx.arc(-hw-3,0,11,0,6.283);ctx.fill()}
  if(o.hazard&&Math.floor(TT*2.6)%2===0){
    ctx.fillStyle='#ffb300';for(const[px,py]of[[hw-2,-hh+1],[hw-2,hh-1],[-hw+2,-hh+1],[-hw+2,hh-1]]){ctx.beginPath();ctx.arc(px,py,3.2,0,6.283);ctx.fill()}
    ctx.fillStyle='rgba(255,179,0,.25)';ctx.beginPath();ctx.arc(0,0,Math.max(hw,hh)*1.05,0,6.283);ctx.fill();
  }
  if(o.blink&&Math.floor(TT*5)%2===0){
    const by=o.blink*(hh-1);ctx.fillStyle='#ffa31a';ctx.beginPath();ctx.arc(hw-3,by,3.2,0,6.283);ctx.arc(-hw+3,by,3.2,0,6.283);ctx.fill();
    ctx.fillStyle='rgba(255,163,26,.3)';ctx.beginPath();ctx.arc(hw-3,by,9,0,6.283);ctx.arc(-hw+3,by,9,0,6.283);ctx.fill();
  }
  if(o.dent)dentMarks(hw,hh);
  if(o.lights){ctx.fillStyle='#ff2d2d';ctx.fillRect(-hw*.3,-hh+2,hw*.25,4);ctx.fillStyle='#2d6bff';ctx.fillRect(hw*.05,-hh+2,hw*.25,4);
    const ph=Math.floor(TT*5)%2===0;ctx.fillStyle=ph?'rgba(255,40,40,.35)':'rgba(40,100,255,.35)';ctx.beginPath();ctx.arc(0,0,hw*1.1,0,6.283);ctx.fill()}
  ctx.restore();
}
function drawWreck(b,camX){
  const sx=b.x-camX;if(sx<-120||sx>W+120)return;
  vehicle(sx,b.y,b.bl,b.bw,1,b.color,'car',{ang:b.ang,dent:true,hazard:true,dim:true});
  // glass and debris
  ctx.fillStyle='rgba(190,230,245,.6)';
  for(let k=0;k<8;k++)ctx.fillRect(sx+(rnd2(b.x,k)-.5)*110,b.y+(rnd2(b.x,k+9)-.5)*40,2,2);
}
function drawStaticBox(b,camX){
  const sx=b.x-camX;
  if(sx<-b.hw-130||sx>W+b.hw+130)return;
  if(b.kind==='wreck')drawWreck(b,camX);
  else if(b.kind==='police'){vehicle(sx,b.y,b.dw,b.dh,-1,'#f4f6fa','car',{lights:true});ctx.fillStyle='#2d6bff';ctx.fillRect(sx-b.dw*.2,b.y-2,b.dw*.9,4)}
  else if(b.kind==='ambulance'){vehicle(sx,b.y,b.dw,b.dh,-1,'#f6f6f2','van',{lights:true});ctx.fillStyle='#e63946';ctx.fillRect(sx-b.dw*.6,b.y-2.5,b.dw*1.2,5);ctx.fillRect(sx-3,b.y-8,6,16)}
  else if(b.kind==='brokenbus')vehicle(sx,b.y,b.dw,b.dh,1,b.color,'bus',{hazard:true});
  // roadworks core is drawn by props
}
function drawNpc(n,camX){
  const sx=n.x-camX;if(sx<-120||sx>W+160)return;
  vehicle(sx,n.y,n.hw,n.hh,n.dir,n.color,n.type,{brake:n.brake,dim:LT.night>.2,blink:n.blink>0?n.blinkDir:0});
}

/* ================= art: props, animals, rail, bus ================= */
function drawProps(camX){
  for(const p of G.props){
    const sx=p.x-camX;if(sx<-140||sx>W+140)continue;
    const y=p.y;
    switch(p.t){
      case'cone':
        ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(sx+2,y+2,5.5,5,0,0,6.283);ctx.fill();
        ctx.fillStyle='#ff7a1a';ctx.beginPath();ctx.arc(sx,y,5.5,0,6.283);ctx.fill();
        ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(sx,y,3.5,0,6.283);ctx.fill();ctx.fillStyle='#ff5a00';ctx.beginPath();ctx.arc(sx,y,1.8,0,6.283);ctx.fill();break;
      case'triangle':
        ctx.save();ctx.translate(sx,y);
        ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.moveTo(2,-8);ctx.lineTo(12,10);ctx.lineTo(-8,10);ctx.fill();
        ctx.strokeStyle='#e63946';ctx.lineWidth=3.4;ctx.fillStyle='rgba(255,255,255,.65)';
        ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(10,7);ctx.lineTo(-10,7);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();break;
      case'barrier':
        ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(sx-17+2,y-3+2,34,7);
        ctx.fillStyle='#fff';ctx.fillRect(sx-17,y-3.5,34,7);
        ctx.save();ctx.beginPath();ctx.rect(sx-17,y-3.5,34,7);ctx.clip();ctx.fillStyle='#e63946';
        for(let q=-26;q<26;q+=10){ctx.beginPath();ctx.moveTo(sx+q,y+4);ctx.lineTo(sx+q+5,y+4);ctx.lineTo(sx+q+10,y-4);ctx.lineTo(sx+q+5,y-4);ctx.fill()}
        ctx.restore();break;
      case'sign':{
        const T=p.text,col=T==='ACCIDENT'?'#e63946':T==='BROKEN BUS'?'#f4a261':T==='ROADWORKS'?'#ffb300':T==='RAIL CROSSING'?'#ffffff':'#ffd23f';
        ctx.fillStyle='rgba(0,0,0,.22)';rr(sx-39+3,y+3,78,22,4);ctx.fill();
        ctx.fillStyle='#37424d';ctx.fillRect(sx-30,y+20,3,8);ctx.fillRect(sx+27,y+20,3,8);
        ctx.fillStyle=col;rr(sx-39,y,78,22,4);ctx.fill();
        ctx.strokeStyle=T==='RAIL CROSSING'?'#e63946':'#1c1c1c';ctx.lineWidth=2;ctx.stroke();
        ctx.fillStyle='#14171c';ctx.font='800 9.5px Inter,Arial,sans-serif';ctx.textAlign='center';ctx.fillText(T,sx,y+14.5);
        break}
      case'people':
        for(let k=0;k<p.n;k++)personTop(sx+(k-p.n/2)*13,y+((k%2)*6-3),{shirt:'#2d6bff',skin:SKINS[k%5],hair:HAIRS[k%5]},1,1,p.vest||k===0||k===1);
        break;
      case'excavator':
        ctx.save();ctx.translate(sx,y);
        ctx.fillStyle='rgba(0,0,0,.25)';rr(-34+4,-15+4,60,30,6);ctx.fill();
        ctx.fillStyle='#2b2b2b';ctx.fillRect(-34,-16,60,7);ctx.fillRect(-34,9,60,7);
        ctx.fillStyle='#ffc21a';rr(-30,-12,52,24,6);ctx.fill();ctx.fillStyle='#e0a400';ctx.fillRect(-30,0,52,2);
        ctx.fillStyle='#1d2733';rr(2,-8,16,16,3);ctx.fill();ctx.fillStyle='rgba(255,255,255,.3)';ctx.fillRect(4,-6,5,6);
        ctx.strokeStyle='#e0a400';ctx.lineWidth=7;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(20,0);ctx.lineTo(48,-10);ctx.stroke();
        ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(48,-10);ctx.lineTo(62,8);ctx.stroke();
        ctx.fillStyle='#555';ctx.beginPath();ctx.moveTo(60,4);ctx.lineTo(74,10);ctx.lineTo(62,16);ctx.closePath();ctx.fill();
        ctx.restore();break;
      case'arrow':{
        ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(sx-22+3,y-12+3,44,24);
        ctx.fillStyle='#ffc21a';ctx.fillRect(sx-22,y-12,44,24);ctx.strokeStyle='#14171c';ctx.lineWidth=1.6;ctx.strokeRect(sx-22,y-12,44,24);
        const on=Math.floor(TT*3)%2===0;ctx.fillStyle=on?'#14171c':'#7a6215';
        ctx.beginPath();ctx.moveTo(sx-14,y);ctx.lineTo(sx-2,y-8);ctx.lineTo(sx-2,y-3);ctx.lineTo(sx+14,y-3);ctx.lineTo(sx+14,y+3);ctx.lineTo(sx-2,y+3);ctx.lineTo(sx-2,y+8);ctx.closePath();ctx.fill();break}
    }
  }
}
function drawCrossers(camX){
  for(const c of G.crossers){
    if(c.state==='idle'&&c.y<=0)continue;
    if(c.state==='done')continue;
    const sx=c.x-camX;if(sx<-60||sx>W+60)continue;
    const y=c.y,swing=Math.sin(c.ph)*3;
    ctx.save();ctx.translate(sx,y);
    if(c.animal==='deer'){
      ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(3,3,12,21,0,0,6.283);ctx.fill();
      ctx.fillStyle='#6a4220';for(const[lx,ly]of[[-8,-12],[8,-12],[-8,12],[8,12]]){ctx.beginPath();ctx.ellipse(lx,ly+(lx<0?swing:-swing)*(ly<0?1:-1),2.6,4,0,0,6.283);ctx.fill()}
      ctx.fillStyle='#a8703a';ctx.beginPath();ctx.ellipse(0,0,10.5,19,0,0,6.283);ctx.fill();
      ctx.fillStyle='#c18a4e';ctx.beginPath();ctx.ellipse(0,-1,5,14,0,0,6.283);ctx.fill();
      ctx.fillStyle='#f6efe0';ctx.beginPath();ctx.ellipse(0,-20,3.5,3,0,0,6.283);ctx.fill();
      ctx.fillStyle='#a8703a';ctx.beginPath();ctx.ellipse(0,21,5.4,7,0,0,6.283);ctx.fill();
      ctx.fillStyle='#8a5a2e';ctx.beginPath();ctx.ellipse(-5.5,19,2.2,4,.5,0,6.283);ctx.ellipse(5.5,19,2.2,4,-.5,0,6.283);ctx.fill();
      ctx.fillStyle='#3a2a1a';ctx.beginPath();ctx.arc(0,26,2,0,6.283);ctx.fill();
      ctx.strokeStyle='#e0d2ae';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-3,19);ctx.lineTo(-9,28);ctx.lineTo(-7,34);ctx.moveTo(-8,26);ctx.lineTo(-14,25);ctx.moveTo(3,19);ctx.lineTo(9,28);ctx.lineTo(7,34);ctx.moveTo(8,26);ctx.lineTo(14,25);ctx.stroke();
    }else if(c.animal==='fox'){
      ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(3,3,8,17,0,0,6.283);ctx.fill();
      ctx.fillStyle='#e0702a';ctx.beginPath();ctx.ellipse(swing*.6,-16,6.5,12,swing*.04,0,6.283);ctx.fill();
      ctx.fillStyle='#f6efe4';ctx.beginPath();ctx.ellipse(swing*.9,-26,3.4,4,0,0,6.283);ctx.fill();
      ctx.fillStyle='#e0702a';ctx.beginPath();ctx.ellipse(0,0,7,11,0,0,6.283);ctx.fill();
      ctx.fillStyle='#2a1a10';for(const[lx,ly]of[[-5,-6],[5,-6],[-5,7],[5,7]]){ctx.beginPath();ctx.ellipse(lx,ly+(lx<0?swing:-swing)*.6,1.8,3,0,0,6.283);ctx.fill()}
      ctx.fillStyle='#e0702a';ctx.beginPath();ctx.ellipse(0,13,5.4,5.6,0,0,6.283);ctx.fill();
      ctx.beginPath();ctx.moveTo(-5,10);ctx.lineTo(-4,4);ctx.lineTo(-1,10);ctx.fill();ctx.beginPath();ctx.moveTo(5,10);ctx.lineTo(4,4);ctx.lineTo(1,10);ctx.fill();
      ctx.fillStyle='#f6efe4';ctx.beginPath();ctx.ellipse(0,17,2.4,2,0,0,6.283);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(0,19,1.2,0,6.283);ctx.fill();
    }else{
      ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(2,3,11,10,0,0,6.283);ctx.fill();
      ctx.fillStyle='#3a3530';for(const[lx,ly]of[[-6,-6],[6,-6],[-6,7],[6,7]]){ctx.beginPath();ctx.ellipse(lx,ly+(lx<0?swing:-swing)*.5,2,2.6,0,0,6.283);ctx.fill()}
      ctx.fillStyle='#f6f4ee';ctx.beginPath();ctx.arc(0,0,9.5,0,6.283);ctx.arc(-6,-4,6,0,6.283);ctx.arc(6,-3,6,0,6.283);ctx.arc(-4,6,6,0,6.283);ctx.arc(5,6,6,0,6.283);ctx.fill();
      ctx.fillStyle='#3a3530';ctx.beginPath();ctx.ellipse(0,10,3.6,4.4,0,0,6.283);ctx.fill();
    }
    ctx.restore();
  }
}
function drawRailGround(ev,camX){
  const sx=ev.x-camX;if(sx<-80||sx>W+80)return;
  // ballast + sleepers on the grass
  ctx.fillStyle='#8f8a7f';ctx.fillRect(sx-22,0,44,ROAD_N-10);ctx.fillRect(sx-22,ROAD_S+9,44,H-ROAD_S-9);
  ctx.fillStyle='#6b5a46';
  for(let y=4;y<H;y+=9){if(y>ROAD_N-12&&y<ROAD_S+10)continue;ctx.fillRect(sx-17,y,34,3)}
  // level crossing planks over the road
  ctx.fillStyle='#7a5c3d';ctx.fillRect(sx-19,ROAD_N-10,38,ROAD_S-ROAD_N+19);
  ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=1;for(let y=ROAD_N-10;y<ROAD_S+9;y+=7){ctx.beginPath();ctx.moveTo(sx-19,y);ctx.lineTo(sx+19,y);ctx.stroke()}
  ctx.fillStyle='#b8bcc1';ctx.fillRect(sx-9,0,3,H);ctx.fillRect(sx+6,0,3,H);
  ctx.fillStyle='rgba(255,255,255,.5)';ctx.fillRect(sx-9,0,1,H);ctx.fillRect(sx+6,0,1,H);
}
function drawRailTop(ev,camX){
  const sx=ev.x-camX;if(sx<-120||sx>W+120)return;
  // barrier arms
  if(ev.arms>0){
    const L=ev.arms*100;
    for(const side of[{x:sx-24,y0:ROAD_S+4,dy:-1},{x:sx+24,y0:ROAD_N-4,dy:1}]){
      const y1=side.y0+side.dy*L;
      ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(side.x-2,Math.min(side.y0,y1)+2,6,Math.abs(y1-side.y0));
      ctx.save();ctx.beginPath();ctx.rect(side.x-3,Math.min(side.y0,y1),6,Math.abs(y1-side.y0));ctx.clip();
      ctx.fillStyle='#fff';ctx.fillRect(side.x-3,Math.min(side.y0,y1),6,L);ctx.fillStyle='#e63946';
      for(let q=0;q<L+14;q+=14){const yy=side.y0+side.dy*q;ctx.fillRect(side.x-3,yy-(side.dy>0?0:7),6,7)}
      ctx.restore();
    }
  }
  // warning lamps
  const active=ev.state==='warn'||ev.state==='closed'||ev.state==='clear';
  const ph=Math.floor(TT*3.4)%2===0;
  for(const[lx,ly,k]of[[sx-24,ROAD_S+10,0],[sx+24,ROAD_N-10,1]]){
    ctx.fillStyle='#37424d';ctx.beginPath();ctx.arc(lx,ly,6,0,6.283);ctx.fill();
    const on=active&&(ph===(k===0));
    ctx.fillStyle=on?'#ff2d2d':'#5a1d1d';ctx.beginPath();ctx.arc(lx,ly,3.8,0,6.283);ctx.fill();
    if(on){ctx.fillStyle='rgba(255,40,40,.28)';ctx.beginPath();ctx.arc(lx,ly,15,0,6.283);ctx.fill()}
  }
  // the train
  if(ev.state==='closed'){
    const y=ev.train;
    ctx.fillStyle='rgba(0,0,0,.25)';rr(sx-18+LT.sx*.3+4,y-234+4,40,468,6);ctx.fill();
    const cars=[{len:122,c:'#1f6fd1',loco:true},{len:112,c:'#e8eef3'},{len:112,c:'#e8eef3'},{len:112,c:'#e8eef3'}];
    let cy=y+234;
    for(const car of cars){
      const top=cy-car.len;
      ctx.fillStyle=car.c;rr(sx-17,top,34,car.len-4,6);ctx.fill();
      ctx.fillStyle=car.loco?'#e8eef3':'#1f6fd1';ctx.fillRect(sx-17,top+car.len*.45,34,5);
      ctx.fillStyle='#94a3b0';ctx.fillRect(sx-9,top+8,18,car.len-22);
      ctx.fillStyle='rgba(255,255,255,.55)';for(let q=top+12;q<top+car.len-14;q+=16)ctx.fillRect(sx-6,q,12,8);
      if(car.loco){ctx.fillStyle='#1d2733';rr(sx-13,cy-14,26,9,3);ctx.fill();ctx.fillStyle='#fff6c2';ctx.fillRect(sx-12,cy-4,6,3);ctx.fillRect(sx+6,cy-4,6,3)}
      cy=top-4;
    }
  }
}
function drawBus(sx,lit){
  const g=G,moving=clamp(Math.abs(g.vx)/MAXV,0,1),bob=Math.sin(TT*(9+moving*10))*moving*.5;
  ctx.save();
  ctx.translate(sx,g.busY+bob);
  // soft shadow that falls away from the sun, plus a dark contact shadow under the chassis
  ctx.rotate(g.heading);
  softShadow(0,0,HL,HW,11,1.1,g.heading);
  // tyres bulging out of the wheel arches
  for(const wx of[-50,48])for(const sd of[-1,1]){
    const yy=sd*(HW+1.1);
    ctx.save();ctx.translate(wx,yy);
    if(wx>0)ctx.rotate((g.steer||0)*.5);   // the front wheels turn with the steering
    ctx.fillStyle='#0b1611';rr(-15,-3.7,30,7.4,3.5);ctx.fill();
    ctx.fillStyle='#262e2a';rr(-12.5,-2.2,25,4.4,2);ctx.fill();
    ctx.fillStyle='#8c9a93';ctx.fillRect(-3,-1,6,2);
    ctx.restore();
  }
  // body
  const bg=ctx.createLinearGradient(0,-HW,0,HW);bg.addColorStop(0,'#5af0a4');bg.addColorStop(.45,'#2fbf71');bg.addColorStop(1,'#16774a');
  ctx.fillStyle=bg;rr(-HL,-HW,HL*2,HW*2,11);ctx.fill();
  ctx.strokeStyle='#0d5f38';ctx.lineWidth=1.4;rr(-HL+.7,-HW+.7,HL*2-1.4,HW*2-1.4,10.5);ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(-HL+12,-HW+1.1);ctx.lineTo(HL-14,-HW+1.1);ctx.stroke();
  // side windows with the passengers sitting inside (north row and south row)
  for(const sd of[-1,1]){
    const by=sd<0?-HW+2.3:HW-7.1;
    ctx.fillStyle='#173f4f';rr(-HL+9,by,HL*2-24,4.8,2.2);ctx.fill();
    ctx.fillStyle=lit?'rgba(255,226,140,.5)':'rgba(120,190,215,.22)';rr(-HL+9,by,HL*2-24,4.8,2.2);ctx.fill();
  }
  for(let k=0;k<g.onboard.length&&k<16;k++){
    const p=g.onboard[k],sd=k%2?1:-1,slot=Math.floor(k/2),px=-HL+17+slot*15.2,py=sd<0?-HW+4.7:HW-4.7;
    ctx.fillStyle=p.shirt;ctx.beginPath();ctx.ellipse(px,py,3.3,2.2,0,0,6.283);ctx.fill();
    ctx.fillStyle=p.skin;ctx.beginPath();ctx.arc(px,py,1.9,0,6.283);ctx.fill();
    ctx.fillStyle=p.hair;ctx.beginPath();ctx.arc(px,py-.2,2,Math.PI*.95,Math.PI*2.05);ctx.fill();
  }
  // lime accent lines
  ctx.fillStyle='#d8f277';ctx.fillRect(-HL+10,-HW+7.9,HL*2-26,1.2);ctx.fillRect(-HL+10,HW-9.1,HL*2-26,1.2);
  // roof
  const rg=ctx.createLinearGradient(0,-HW+9,0,HW-9);rg.addColorStop(0,'#a6f8cd');rg.addColorStop(.5,'#6ee8a7');rg.addColorStop(1,'#3bd38a');
  ctx.fillStyle=rg;rr(-HL+7,-HW+9.2,HL*2-20,HW*2-18.4,6);ctx.fill();
  ctx.strokeStyle='rgba(8,90,52,.26)';ctx.lineWidth=1;for(let q=-62;q<=56;q+=22){ctx.beginPath();ctx.moveTo(q,-HW+10);ctx.lineTo(q,HW-10);ctx.stroke()}
  ctx.fillStyle='rgba(255,255,255,.28)';ctx.beginPath();ctx.moveTo(-HL+10,-HW+10);ctx.lineTo(HL-40,-HW+10);ctx.lineTo(HL-62,-HW+14);ctx.lineTo(-HL+10,-HW+14);ctx.closePath();ctx.fill();
  // air-conditioning pods with spinning fans + pantograph
  for(const px of[-64,-30]){
    ctx.fillStyle='rgba(0,0,0,.18)';rr(px+1.5,-6.5,31,14,5);ctx.fill();
    ctx.fillStyle='#eef7f2';rr(px,-8,31,15,5);ctx.fill();ctx.strokeStyle='#9bb5a8';ctx.lineWidth=1;ctx.stroke();
    ctx.strokeStyle='#8aa497';ctx.beginPath();ctx.arc(px+9,-.5,4.6,0,6.283);ctx.arc(px+22,-.5,4.6,0,6.283);ctx.stroke();
    for(let k=0;k<3;k++){const a=wheelAngle*2+k*2.094;ctx.beginPath();ctx.moveTo(px+9,-.5);ctx.lineTo(px+9+Math.cos(a)*4,-.5+Math.sin(a)*4);ctx.moveTo(px+22,-.5);ctx.lineTo(px+22+Math.cos(-a)*4,-.5+Math.sin(-a)*4);ctx.stroke()}
  }
  ctx.fillStyle='#6b7280';ctx.fillRect(2,-7,5,14);ctx.strokeStyle='#4b5563';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(7,-5);ctx.lineTo(14,-2.5);ctx.moveTo(7,5);ctx.lineTo(14,2.5);ctx.stroke();
  ctx.fillStyle='#0d5a37';ctx.font='800 9px Inter,Arial,sans-serif';ctx.textAlign='center';ctx.fillText('ECO BUS',39,3.3);
  // front windscreen with a reflection, driver and the amber destination board
  const wg=ctx.createLinearGradient(HL-16,0,HL-2,0);wg.addColorStop(0,'#2b556a');wg.addColorStop(1,'#10252f');
  ctx.fillStyle=wg;rr(HL-16,-HW+3.2,14,HW*2-6.4,5);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.28)';ctx.beginPath();ctx.moveTo(HL-15,-HW+5);ctx.lineTo(HL-7,-HW+5);ctx.lineTo(HL-15,-HW+19);ctx.closePath();ctx.fill();
  ctx.fillStyle='#e8b98f';ctx.beginPath();ctx.arc(HL-8.5,-6,3.2,0,6.283);ctx.fill();ctx.fillStyle='#2b6cb0';ctx.beginPath();ctx.ellipse(HL-8.5,-6,2.8,4.6,0,Math.PI*.5,Math.PI*1.5);ctx.fill();
  ctx.fillStyle='#ffb02e';rr(HL-19,-5,2.4,10,1);ctx.fill();
  // rear
  ctx.fillStyle='#14683f';rr(-HL+3,-HW+6,5,HW*2-12,2);ctx.fill();
  // mirrors
  ctx.fillStyle='#14341f';rr(HL-21,-HW-6,8,6,2.5);ctx.fill();rr(HL-21,HW,8,6,2.5);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.3)';ctx.fillRect(HL-19,-HW-5,3,1.4);ctx.fillRect(HL-19,HW+1,3,1.4);
  // doors on the right (south) side
  const open=g.doors.busy;
  ctx.fillStyle='#0d5f38';ctx.fillRect(DOOR_OFF-15,HW-6,30,6);
  if(open){
    const lg=ctx.createLinearGradient(0,HW,0,HW+32);lg.addColorStop(0,'rgba(255,232,150,.8)');lg.addColorStop(1,'rgba(255,232,150,0)');
    ctx.fillStyle=lg;ctx.fillRect(DOOR_OFF-14,HW,28,32);
    ctx.fillStyle='#1f9d5a';rr(DOOR_OFF-16.5,HW-.5,3.2,14,1.4);ctx.fill();rr(DOOR_OFF+13.3,HW-.5,3.2,14,1.4);ctx.fill();
    ctx.fillStyle='#07150d';ctx.fillRect(DOOR_OFF-13,HW-6,26,6);
    ctx.fillStyle='#ffe9a8';ctx.fillRect(DOOR_OFF-12,HW-5,24,1.6);
  }else{
    ctx.fillStyle='#1f9d5a';rr(DOOR_OFF-13.6,HW-5.2,13,5,1.4);ctx.fill();rr(DOOR_OFF+.6,HW-5.2,13,5,1.4);ctx.fill();
    ctx.fillStyle='#27495a';ctx.fillRect(DOOR_OFF-11.4,HW-4.4,9,2.6);ctx.fillRect(DOOR_OFF+2.4,HW-4.4,9,2.6);
  }
  // lights
  ctx.fillStyle=lit?'#ffffff':'#fff7c2';rr(HL-3.4,-HW+3.4,4,7.6,1.6);ctx.fill();rr(HL-3.4,HW-11,4,7.6,1.6);ctx.fill();
  if(lit){ctx.fillStyle='rgba(255,255,255,.3)';ctx.beginPath();ctx.arc(HL,-HW+7.2,9,0,6.283);ctx.arc(HL,HW-7.2,9,0,6.283);ctx.fill()}
  const braking=input.left&&g.sp>20;
  ctx.fillStyle=braking?'#ff2a2a':'#a82525';rr(-HL-.4,-HW+3.4,3.6,7.6,1.5);ctx.fill();rr(-HL-.4,HW-11,3.6,7.6,1.5);ctx.fill();
  if(braking){ctx.fillStyle='rgba(255,60,60,.3)';ctx.beginPath();ctx.arc(-HL-3,-HW+7.2,14,0,6.283);ctx.arc(-HL-3,HW-7.2,14,0,6.283);ctx.fill()}
  if(g.sp<-5){ctx.fillStyle='#ffffff';ctx.fillRect(-HL-.4,-3,3.6,6);ctx.fillStyle='rgba(255,255,255,.3)';ctx.beginPath();ctx.arc(-HL-4,0,13,0,6.283);ctx.fill()}
  if(Math.abs(g.steer||0)>.55&&Math.floor(TT*4)%2===0){
    const ys=g.steer>0?HW-1:-HW+1;ctx.fillStyle='#ffa31a';
    ctx.beginPath();ctx.arc(HL-3,ys,3,0,6.283);ctx.arc(-HL+3,ys,3,0,6.283);ctx.fill();
    ctx.fillStyle='rgba(255,163,26,.3)';ctx.beginPath();ctx.arc(HL-3,ys,9,0,6.283);ctx.arc(-HL+3,ys,9,0,6.283);ctx.fill();
  }
  ctx.restore();
}
function drawWalkers(camX){
  for(const w of G.walkers){
    const k=clamp(w.t/w.dur,0,1),e=smooth(k);
    const x=lerp(w.x0,w.x1,e)-camX,y=lerp(w.y0,w.y1,e);
    const alpha=w.kind==='in'?(k>.8?1-(k-.8)/.2:1):(k<.12?k/.12:(k>.75?1-(k-.75)/.25:1));
    personTop(x,y+Math.sin(k*18)*.8,w.p,1.15,clamp(alpha,0,1));
  }
}
function drawTokens(camX){
  for(const k of G.tokens){
    if(k.got)continue;
    const sx=k.x-camX;if(sx<-40||sx>W+40)continue;
    const bob=Math.sin(TT*3+k.ph)*2;
    ctx.save();ctx.translate(sx,k.y);
    ctx.fillStyle='rgba(216,242,119,.22)';ctx.beginPath();ctx.arc(0,0,19+bob,0,6.283);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(3,6,10,5,0,0,6.283);ctx.fill();
    ctx.rotate(-.6+Math.sin(TT*2+k.ph)*.2);
    ctx.fillStyle='#2dd4a7';ctx.beginPath();ctx.moveTo(-11,6);ctx.quadraticCurveTo(-8,-14,12,-12);ctx.quadraticCurveTo(12,8,-11,6);ctx.fill();
    ctx.strokeStyle='#0f6b4f';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-10,6);ctx.lineTo(8,-8);ctx.stroke();
    ctx.restore();
  }
}
function drawParticles(camX){
  for(const p of G.particles){
    const sx=p.x-camX,a=1-p.t/p.life;
    if(sx<-40||sx>W+40)continue;
    if(p.type==='smoke'){ctx.fillStyle='rgba(90,90,96,'+(a*.42)+')';ctx.beginPath();ctx.arc(sx,p.y,p.r,0,6.283);ctx.fill()}
    else if(p.type==='spark'){ctx.fillStyle=p.col||'#ffd166';ctx.globalAlpha=a;ctx.beginPath();ctx.arc(sx,p.y,p.r,0,6.283);ctx.fill();ctx.globalAlpha=1}
    else if(p.type==='glow'){ctx.fillStyle='rgba(216,242,119,'+(a*.7)+')';ctx.beginPath();ctx.arc(sx,p.y,p.r*a+.6,0,6.283);ctx.fill()}
    else{ctx.fillStyle='rgba(45,212,167,'+a+')';ctx.beginPath();ctx.ellipse(sx,p.y,p.r*1.6,p.r,p.t*6,0,6.283);ctx.fill()}
  }
  for(const r of G.rings){
    if(r.t<0)continue;
    const k=r.t/1.1,sx=r.x-camX;
    ctx.lineWidth=r.crash?5:3;
    if(r.crash){ctx.strokeStyle='rgba(255,170,60,'+(1-k)+')';ctx.beginPath();ctx.arc(sx,r.y,k*160,0,6.283);ctx.stroke()}
    else if(r.eco){ctx.lineWidth=7;ctx.strokeStyle='rgba(216,242,119,'+(.9*(1-k))+')';ctx.beginPath();ctx.arc(sx,r.y,24+k*520,-1.15,1.15);ctx.stroke();ctx.lineWidth=3;ctx.strokeStyle='rgba(255,255,255,'+(.7*(1-k))+')';ctx.beginPath();ctx.arc(sx,r.y,10+k*470,-1.0,1.0);ctx.stroke()}
    else{ctx.strokeStyle='rgba(255,255,255,'+(.7*(1-k))+')';ctx.beginPath();ctx.arc(sx,r.y,18+k*300,-1.0,1.0);ctx.stroke();
      ctx.strokeStyle='rgba(216,242,119,'+(.4*(1-k))+')';ctx.beginPath();ctx.arc(sx,r.y,10+k*260,-.8,.8);ctx.stroke()}
  }
}

/* ================= art: light, weather, overlays ================= */
const TINT=[[0,255,175,115,.17],[.22,255,236,205,.04],[.6,255,226,178,.04],[.82,255,138,70,.17],[1,16,24,92,.48]];
function tintAt(t){
  for(let i=1;i<TINT.length;i++)if(t<=TINT[i][0]){
    const a=TINT[i-1],b=TINT[i],k=(t-a[0])/(b[0]-a[0]);
    return'rgba('+Math.round(lerp(a[1],b[1],k))+','+Math.round(lerp(a[2],b[2],k))+','+Math.round(lerp(a[3],b[3],k))+','+lerp(a[4],b[4],k).toFixed(3)+')';
  }
  const l=TINT[TINT.length-1];return'rgba('+l[1]+','+l[2]+','+l[3]+','+l[4]+')';
}
function beam(x,y,dir,len,spread,alpha){
  const g=ctx.createLinearGradient(x,0,x+dir*len,0);
  g.addColorStop(0,'rgba(255,244,190,'+alpha+')');g.addColorStop(1,'rgba(255,244,190,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+dir*len,y-spread);ctx.lineTo(x+dir*len,y+spread);ctx.lineTo(x,y+4);ctx.closePath();ctx.fill();
}
function drawLights(camX,lit){
  if(!lit)return;
  const a=clamp(.18+LT.night*.28+LT.rain*.14+LT.fog*.12,0,.55);
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const n of G.npcs){
    const sx=n.x-camX;if(sx<-200||sx>W+260)continue;
    beam(sx+n.dir*(n.hw-2),n.y-n.hh*.4,n.dir,170,32,a*.8);beam(sx+n.dir*(n.hw-2),n.y+n.hh*.4,n.dir,170,32,a*.8);
  }
  const bx=BUS_SX+HL-3;
  beam(bx,G.busY-12,1,360,50,a*1.5);beam(bx,G.busY+12,1,360,50,a*1.5);
  ctx.restore();
}
function drawCloudShadows(camX){
  ctx.fillStyle='rgba(10,30,20,'+(.07*(1-LT.night))+')';
  for(let k=0;k<5;k++){
    const x=(((k*410-camX*.42-TT*16)%2000)+2000)%2000-300,y=40+rnd(k+5)*460;
    ctx.beginPath();ctx.ellipse(x,y,200+rnd(k)*80,90+rnd(k+3)*40,.2,0,6.283);ctx.fill();
  }
}
function drawRainOverlay(rain){
  if(rain<.03)return;
  // wet road shine + drops + ripples
  const g=ctx.createLinearGradient(0,ROAD_N,0,ROAD_S);
  g.addColorStop(0,'rgba(170,195,225,'+(.12*rain)+')');g.addColorStop(1,'rgba(200,220,240,'+(.2*rain)+')');
  ctx.fillStyle=g;ctx.fillRect(0,ROAD_N,W,ROAD_S-ROAD_N);
  ctx.strokeStyle='rgba(210,228,246,'+(.2+.35*rain)+')';ctx.lineWidth=1.3;ctx.beginPath();
  const n=Math.floor(240*rain);
  for(let k=0;k<n;k++){
    const x=(((rnd(k*1.7)*(W+260)-TT*180)%(W+260))+(W+260))%(W+260)-130,y=(((rnd(k*2.9+5)*H+TT*900)%H)+H)%H;
    ctx.moveTo(x,y);ctx.lineTo(x-9,y+20);
  }
  ctx.stroke();
  ctx.strokeStyle='rgba(235,245,255,'+(.35*rain)+')';ctx.lineWidth=1;
  for(let k=0;k<Math.floor(26*rain);k++){
    const ph=(TT*1.4+k*.37)%1,x=rnd(k+11)*W,y=ROAD_N+4+rnd(k+21)*(ROAD_S-ROAD_N-8);
    ctx.beginPath();ctx.ellipse(x,y,2+ph*8,1+ph*3.5,0,0,6.283);ctx.globalAlpha=1-ph;ctx.stroke();ctx.globalAlpha=1;
  }
  ctx.fillStyle='rgba(60,80,100,'+(.2*rain)+')';ctx.fillRect(0,0,W,H);
}
function drawFog(fog,camX){
  if(fog<.02)return;
  // you can see well near the bus, but far ahead everything fades into the mist
  const g=ctx.createLinearGradient(0,0,W,0);
  g.addColorStop(0,'rgba(226,233,239,'+(fog*.55)+')');g.addColorStop(.18,'rgba(226,233,239,'+(fog*.1)+')');
  g.addColorStop(.34,'rgba(226,233,239,'+(fog*.12)+')');g.addColorStop(.62,'rgba(226,233,239,'+(fog*.78)+')');g.addColorStop(1,'rgba(226,233,239,'+(fog*.95)+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.fillStyle='rgba(255,255,255,'+(fog*.12)+')';
  for(let k=0;k<9;k++){const x=(((k*230-camX*.5-TT*12)%1500)+1500)%1500-250,y=rnd(k+30)*H;ctx.beginPath();ctx.ellipse(x,y,170,50,0,0,6.283);ctx.fill()}
}
function drawVignette(haze){
  if(haze>.02){
    const g=ctx.createLinearGradient(0,0,0,H);
    g.addColorStop(0,'rgba(150,140,115,'+(haze*.15)+')');g.addColorStop(1,'rgba(130,118,92,'+(haze*.15)+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  }
  const v=ctx.createRadialGradient(W/2,H/2,H*.5,W/2,H/2,H*.98);
  v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.32)');
  ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
}
function drawTexts(camX){
  ctx.textAlign='center';
  for(const f of G.floaters){
    const a=clamp(f.t/.5,0,1),y=f.y-(1.4-f.t)*38;
    ctx.globalAlpha=a;ctx.font='800 '+Math.round(20*Math.min(TS,1.7))+'px Inter,Arial,sans-serif';ctx.fillStyle='#0b1b14';ctx.fillText(f.text,f.x-camX+1,y+2);
    ctx.fillStyle=f.color;ctx.fillText(f.text,f.x-camX,y);ctx.globalAlpha=1;
  }
  if(G.toast){
    const a=clamp(Math.min(G.toast.t,.4)/.4,0,1),fs=Math.round(21*TS);
    ctx.font='700 '+fs+'px Inter,Arial,sans-serif';
    const lines=wrapLines(G.toast.text,W-96),lw=Math.max(...lines.map(l=>ctx.measureText(l).width)),tw=Math.min(W-30,lw+44*Math.min(TS,1.6)),th=lines.length*fs*1.25+fs*.9;
    ctx.globalAlpha=a;ctx.fillStyle='rgba(8,24,18,.92)';rr(W/2-tw/2,14,tw,th,Math.min(th/2,26));ctx.fill();
    ctx.strokeStyle='rgba(216,242,119,.8)';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='#fff';lines.forEach((l,i)=>ctx.fillText(l,W/2,14+fs*.45+(i+1)*fs*1.25-fs*.25));ctx.globalAlpha=1;
  }
}

/* ================= art: boss ================= */
function trefoil(x,y,r){
  ctx.fillStyle='#e8d44d';ctx.beginPath();ctx.arc(x,y,r,0,6.283);ctx.fill();
  ctx.fillStyle='#1b1b1b';
  for(let k=0;k<3;k++){const a=k*2.094+.5;ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r*.82,a,a+1.05);ctx.closePath();ctx.fill()}
  ctx.fillStyle='#e8d44d';ctx.beginPath();ctx.arc(x,y,r*.22,0,6.283);ctx.fill();
}
function drawBossTruck(sx,B){
  const hw=B.hw,hh=B.hh;
  ctx.save();
  if(B.dead)ctx.globalAlpha=Math.max(0,1-B.deadT/3.4);
  softShadow(sx,B.y,hw,hh,12,1.4);
  ctx.translate(sx,B.y);
  ctx.fillStyle='#0b1611';
  for(const wx of[-hw+30,-hw+84,-hw+138,hw*.52]){ctx.fillRect(wx-17,-hh-3,34,7);ctx.fillRect(wx-17,hh-4,34,7)}
  // rusty tank trailer
  const tw=hw*1.22;
  ctx.fillStyle='#6b4a37';rr(-hw,-hh+3,tw,hh*2-6,9);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.13)';rr(-hw+3,-hh+5,tw-6,hh*.58,6);ctx.fill();
  ctx.fillStyle='rgba(0,0,0,.25)';rr(-hw+3,hh*.3,tw-6,hh*.64,6);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=2;
  for(let q=-hw+34;q<hw*.2;q+=36){ctx.beginPath();ctx.moveTo(q,-hh+4);ctx.lineTo(q,hh-4);ctx.stroke()}
  ctx.fillStyle='rgba(120,200,60,.35)';
  for(let k=0;k<5;k++){ctx.beginPath();ctx.ellipse(-hw+40+k*46,-hh+10+(k%2)*(hh*2-26),9,4,0,0,6.283);ctx.fill()}
  // hazard stripes on the back
  ctx.save();ctx.beginPath();ctx.rect(-hw,-hh+3,16,hh*2-6);ctx.clip();
  ctx.fillStyle='#f4c20d';ctx.fillRect(-hw,-hh+3,16,hh*2-6);ctx.fillStyle='#1b1b1b';
  for(let q=-hh;q<hh+20;q+=14){ctx.beginPath();ctx.moveTo(-hw,q);ctx.lineTo(-hw+16,q+16);ctx.lineTo(-hw+16,q+26);ctx.lineTo(-hw,q+10);ctx.fill()}
  ctx.restore();
  for(const bx of[-hw*.55,-hw*.15,hw*.1])trefoil(bx,0,13);
  ctx.strokeStyle='#8c9399';ctx.lineWidth=5;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(-hw+24,-hh+10);ctx.lineTo(hw*.2,-hh+10);ctx.moveTo(-hw+24,hh-10);ctx.lineTo(hw*.2,hh-10);ctx.stroke();
  // cab
  const cx=hw*.3;
  ctx.fillStyle='#2b3036';rr(cx,-hh+7,hw*.7,hh*2-14,11);ctx.fill();
  ctx.fillStyle='#434b54';rr(cx+5,-hh+11,hw*.36,hh*2-22,8);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.12)';rr(cx+8,-hh+13,hw*.3,hh*.5,5);ctx.fill();
  const pulse=.55+.45*Math.sin(TT*8);
  ctx.fillStyle='rgba(255,40,30,'+(.75+.25*pulse)+')';rr(cx+hw*.46,-hh+11,hw*.17,hh*2-22,6);ctx.fill();
  ctx.fillStyle='rgba(255,60,40,'+(.22*pulse)+')';ctx.beginPath();ctx.arc(cx+hw*.56,0,34,0,6.283);ctx.fill();
  // spiked bumper + angry headlights
  ctx.fillStyle='#51585f';rr(hw-6,-hh+6,10,hh*2-12,4);ctx.fill();
  ctx.fillStyle='#9aa3aa';
  for(let k=0;k<5;k++){const yy=-hh+10+k*((hh*2-20)/4);ctx.beginPath();ctx.moveTo(hw+3,yy-5);ctx.lineTo(hw+16,yy);ctx.lineTo(hw+3,yy+5);ctx.closePath();ctx.fill()}
  for(const sd of[-1,1]){ctx.fillStyle='#ff5a2a';ctx.beginPath();ctx.arc(hw-3,sd*(hh-9),5.5,0,6.283);ctx.fill();ctx.fillStyle='rgba(255,90,40,.28)';ctx.beginPath();ctx.arc(hw-3,sd*(hh-9),14,0,6.283);ctx.fill()}
  // exhaust stacks
  for(const sd of[-1,1]){ctx.fillStyle='#16191c';ctx.beginPath();ctx.arc(hw*.42,sd*13,7,0,6.283);ctx.fill();ctx.fillStyle='#4a5158';ctx.beginPath();ctx.arc(hw*.42,sd*13,4.4,0,6.283);ctx.fill()}
  // warning beacon
  if(B.warn&&Math.floor(TT*6)%2===0){ctx.fillStyle='#ffb02e';ctx.beginPath();ctx.arc(hw*.62,0,6,0,6.283);ctx.fill();ctx.fillStyle='rgba(255,176,46,.35)';ctx.beginPath();ctx.arc(hw*.62,0,24,0,6.283);ctx.fill()}
  if(B.state==='braking'||B.state==='brakewarn'){ctx.fillStyle='rgba(255,40,40,.4)';ctx.fillRect(-hw-6,-hh+3,8,hh*2-6)}
  if(B.flash>0&&Math.floor(B.flash*18)%2===0){ctx.fillStyle='rgba(255,255,255,.6)';rr(-hw,-hh+3,hw*2,hh*2-6,10);ctx.fill()}
  ctx.restore();
}
function drawBossWorld(camX){
  const g=G,B=g.boss;
  for(const h of g.hazards){
    const sx=h.x-camX;if(sx<-40||sx>W+40)continue;
    ctx.save();ctx.translate(sx,h.y);
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(3,3,14,14,0,0,6.283);ctx.fill();
    ctx.fillStyle='#6fbf2a';ctx.beginPath();ctx.arc(0,0,13,0,6.283);ctx.fill();
    ctx.rotate(h.rot);ctx.strokeStyle='#3d7a14';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,9,0,6.283);ctx.moveTo(-13,0);ctx.lineTo(13,0);ctx.stroke();
    ctx.restore();ctx.save();ctx.translate(sx,h.y);trefoil(0,0,5.5);ctx.restore();
  }
  for(const p of g.pure){
    const sx=p.x-camX;if(sx<-40||sx>W+40)continue;
    const bob=Math.sin(TT*3+p.ph)*2;
    ctx.save();ctx.translate(sx,p.y);
    ctx.fillStyle='rgba(216,242,119,.28)';ctx.beginPath();ctx.arc(0,0,26+bob,0,6.283);ctx.fill();
    ctx.fillStyle='rgba(216,242,119,.18)';ctx.beginPath();ctx.arc(0,0,38+bob,0,6.283);ctx.fill();
    ctx.rotate(-.6+Math.sin(TT*2+p.ph)*.2);ctx.scale(1.35,1.35);
    ctx.fillStyle='#b9f06a';ctx.beginPath();ctx.moveTo(-11,6);ctx.quadraticCurveTo(-8,-14,12,-12);ctx.quadraticCurveTo(12,8,-11,6);ctx.fill();
    ctx.strokeStyle='#4f8f1f';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-10,6);ctx.lineTo(8,-8);ctx.stroke();
    ctx.restore();
  }
  if(!B)return;
  const sx=B.x-camX;
  if(sx<-300||sx>W+330)return;
  if(B.state==='chargewarn'||B.state==='charge'){
    const pl=.5+.5*Math.sin(TT*14);
    ctx.fillStyle='rgba(255,40,30,'+(.14+.14*pl)+')';ctx.fillRect(sx-B.hw-640,B.aim-B.hh,640,B.hh*2);
    ctx.fillStyle='rgba(255,90,60,.8)';ctx.font='900 26px Inter,Arial,sans-serif';ctx.textAlign='center';
    for(let k=0;k<6;k++)ctx.fillText('◀',sx-B.hw-60-k*100-((TT*160)%100),B.aim+9);
  }
  drawBossTruck(sx,B);
  if(B.warn&&!B.dead){
    ctx.font='900 '+Math.round(17*TS)+'px Inter,Arial,sans-serif';ctx.textAlign='center';
    ctx.fillStyle='#0b1b14';ctx.fillText('⚠ '+B.warn,sx+1,B.y-B.hh-17);ctx.fillStyle='#ff9f1c';ctx.fillText('⚠ '+B.warn,sx,B.y-B.hh-19);
  }
}
function drawSmoke(camX){
  for(const p of G.smoke){
    const sx=p.x-camX;if(sx<-80||sx>W+80)continue;
    const a=1-p.t/p.life;
    ctx.fillStyle=p.green?'rgba(150,235,140,'+(a*.38)+')':'rgba(34,32,36,'+(a*.58)+')';
    ctx.beginPath();ctx.arc(sx,p.y,p.r,0,6.283);ctx.fill();
  }
}
function drawGate(camX){
  const gx=BOSS_END-camX;if(gx<-120||gx>W+120)return;
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(gx-4,ROAD_N-30,14,ROAD_S-ROAD_N+66);
  ctx.fillStyle='#7a5230';ctx.fillRect(gx-7,ROAD_N-36,14,ROAD_S-ROAD_N+68);
  ctx.fillStyle='#9a6a40';ctx.fillRect(gx-7,ROAD_N-36,6,ROAD_S-ROAD_N+68);
  for(const py of[ROAD_N-62,ROAD_S+30]){
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(gx-20,py+5,44,40);
    ctx.fillStyle='#a8a698';ctx.fillRect(gx-22,py,44,40);ctx.fillStyle='#c4c2b4';ctx.fillRect(gx-22,py,44,10);
    ctx.fillStyle='#6a8a52';ctx.fillRect(gx-22,py+30,30,10);
  }
  ctx.save();ctx.translate(gx,MID);ctx.rotate(-Math.PI/2);ctx.fillStyle='#f4ecd0';ctx.font='800 13px Inter,Arial,sans-serif';ctx.textAlign='center';ctx.fillText('TRIGLAV NATIONAL PARK',0,4);ctx.restore();
}
function wrapLines(text,maxW){
  const words=text.split(' '),lines=[];let cur='';
  for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>maxW&&cur){lines.push(cur);cur=w}else cur=t}
  if(cur)lines.push(cur);
  return lines.slice(0,3);
}
function drawBossHud(){
  const g=G,B=g.boss;if(!B)return;
  ctx.save();ctx.textAlign='center';
  // title banner when the boss level starts
  if(g.bossBanner>0){
    const a=clamp(Math.min(g.bossBanner,.6)/.6,0,1)*clamp((4-g.bossBanner)/.3,0,1);
    ctx.globalAlpha=a;
    ctx.fillStyle='rgba(20,4,4,.62)';ctx.fillRect(0,H/2-96*Math.min(TS,1.5),W,192*Math.min(TS,1.5));
    ctx.fillStyle='#ff4d3a';ctx.font='900 '+Math.round(64*Math.min(TS,1.5))+'px Inter,Arial,sans-serif';ctx.fillText('BOSS LEVEL',W/2,H/2-6);
    ctx.fillStyle='#ffe0d6';ctx.font='700 '+Math.round(22*TS)+'px Inter,Arial,sans-serif';ctx.fillText('THE SMOG TRUCK',W/2,H/2+34*Math.min(TS,1.5));
    ctx.fillStyle='#d8f277';ctx.font='600 '+Math.round(16*TS)+'px Inter,Arial,sans-serif';
    const ls=wrapLines('Line up behind it, collect the glowing leaves and fire the ECO HORN (H) when it is charged!',W-140);
    ls.forEach((l,i)=>ctx.fillText(l,W/2,H/2+60*Math.min(TS,1.5)+i*18*TS));
    ctx.globalAlpha=1;
  }
  // boss health bar
  const k=Math.min(TS,1.6),bw=330*k,bx=W/2-bw/2,by=70;
  ctx.fillStyle='rgba(8,24,18,.9)';rr(bx-10,by-6,bw+20,(34+6)*k,12*k);ctx.fill();
  ctx.strokeStyle=B.dead?'#2dd4a7':'#ff7a59';ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle=B.dead?'#d8f277':'#ffd7c9';ctx.font='800 '+Math.round(11*k)+'px Inter,Arial,sans-serif';
  ctx.fillText(B.dead?'SMOG TRUCK PURIFIED!':'SMOG TRUCK',W/2,by+9*k);
  const seg=(bw-9)/B.maxHp;
  for(let i=0;i<B.maxHp;i++){ctx.fillStyle=i<B.hp?'#e63946':B.dead?'#2dd4a7':'rgba(255,255,255,.14)';rr(bx+i*(seg+3),by+15*k,seg,12*k,5);ctx.fill()}
  // eco horn charge
  if(!B.dead){
    const cw=250*k,cx=W/2-cw/2,cy=H-34*k,full=g.charge>=1,pl=.5+.5*Math.sin(TT*8);
    ctx.fillStyle='rgba(8,24,18,.9)';rr(cx-8,cy-20*k,cw+16,42*k,12*k);ctx.fill();
    ctx.strokeStyle=full?'#d8f277':'rgba(216,242,119,.4)';ctx.lineWidth=full?3:1.5;ctx.stroke();
    ctx.fillStyle=full?'rgba(216,242,119,'+(.7+.3*pl)+')':'#9fb3a8';ctx.font='800 '+Math.round(11*k)+'px Inter,Arial,sans-serif';
    ctx.fillText(full?'ECO HORN READY: PRESS H / HONK!':'ECO HORN CHARGING…',W/2,cy-6*k);
    ctx.fillStyle='rgba(255,255,255,.14)';rr(cx,cy+2*k,cw,10*k,5*k);ctx.fill();
    ctx.fillStyle=full?'#d8f277':'#2dd4a7';rr(cx,cy+2*k,Math.max(8*k,cw*g.charge),10*k,5*k);ctx.fill();
  }
  ctx.restore();
}

/* ================= render ================= */
let renderErrors=0,needReset=false,ctxLost=false;
function noteError(e){
  renderErrors++;needReset=true;ctx=mainCtx;
  window.__ecoLastError=String(e&&e.stack||e);
  if(renderErrors<=3)console.error('Eco Bus drawing problem:',e);
  if(renderErrors===12&&G&&G.mode!=='intro')toast('Something went wrong while drawing the game. Reload the page if it looks broken.',4);
}
function layer(fn,a1,a2,a3){
  try{fn(a1,a2,a3)}catch(e){noteError(e)}
}
function render(){
  if(ctxLost)return;
  ctx=mainCtx;
  if(needReset){needReset=false;try{if(ctx.reset)ctx.reset()}catch(e){}}
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  const intro=G.mode==='intro';
  const camX=intro?demoX:G.busX-BUS_SX;
  CAMX=camX;TT=performance.now()/1000;
  const tod=intro?.28:G.tod,rain=intro?0:G.rain,fog=intro?0:G.fog;
  const clean=intro?.4:(G.boss?Math.min(G.cleanShown,1-G.bossSmog*.8):G.cleanShown);
  updateLight(tod,rain,fog,clean);
  const lit=tod>.62||rain>.4||fog>.25;
  if(G.shake>0)ctx.translate((Math.random()-.5)*G.shake*18,(Math.random()-.5)*G.shake*12);
  ctx.clearRect(-20,-20,W+40,H+40);
  layer(drawGround,camX);layer(drawSea,camX);
  layer(()=>{drawLake(STOPS[7].x-250,104,820,44,3,camX);drawLake(STOPS[8].x-500,102,1250,46,7,camX)});
  layer(()=>{for(const r of RIVERS)drawRiver(r,camX)});
  layer(drawLandmarks,camX);
  layer(drawRoadBase,camX);
  layer(()=>{for(const r of RIVERS)drawBridgeDeck(r,camX);for(const ev of G.events)if(ev.t==='train')drawRailGround(ev,camX)});
  layer(drawRoadDecor,camX);layer(drawMarkings,camX);
  layer(()=>{for(let i=0;i<STOPS.length;i++)drawBay(i,camX)});
  if(!intro)layer(drawZone,camX);
  layer(drawCloudShadows,camX);
  layer(drawGate,camX);layer(drawProps,camX);layer(drawTokens,camX);
  layer(()=>{for(const b of G.statics)drawStaticBox(b,camX)});
  layer(()=>{for(const n of G.npcs)drawNpc(n,camX)});
  layer(drawBossWorld,camX);layer(drawCrossers,camX);
  layer(()=>{for(const ev of G.events)if(ev.t==='train')drawRailTop(ev,camX)});
  layer(()=>{ctx.fillStyle=tintAt(tod);ctx.fillRect(0,0,W,H)});
  layer(drawLights,camX,lit);
  layer(drawBus,BUS_SX,lit);
  layer(drawSmoke,camX);layer(drawWalkers,camX);layer(drawParticles,camX);
  layer(drawRainOverlay,rain);layer(drawFog,fog,camX);
  layer(drawVignette,intro?.3:1-clean);
  layer(drawTexts,camX);layer(drawBossHud);
  if(DEBUG&&/hitbox/.test(location.search)){
    ctx.lineWidth=1.5;
    for(const b of boxes){ctx.strokeStyle=b.isBus?'#00e5ff':'#ff2bd6';ctx.strokeRect(b.x-camX-b.hw,b.y-b.hh,b.hw*2,b.hh*2)}
  }
}
/* ================= HUD (DOM) ================= */
const el={
  speed:$('hud-speed'),batt:$('hud-batt'),battBar:$('hud-batt-bar'),hull:$('hud-hull'),hullBar:$('hud-hull-bar'),
  seats:$('hud-seats'),time:$('hud-time'),score:$('hud-score'),road:$('hud-road'),next:$('hud-next'),co2chip:$('hud-co2'),
  car:$('co2-car'),bus:$('co2-bus'),saved:$('co2-saved'),carBar:$('co2-car-bar'),busBar:$('co2-bus-bar'),pct:$('co2-pct'),
  clean:$('clean-pct'),cleanBar:$('clean-bar'),
  prog:$('route-progress'),stops:$('route-stops'),fact:$('route-fact'),board:$('board-info')
};
let stopChips=[];
function buildRoute(){
  el.stops.replaceChildren();
  stopChips=STOPS.map((s,i)=>{
    const li=document.createElement('li');
    const name=document.createElement('strong');name.textContent=s.name;
    const km=document.createElement('span');km.className='km';km.textContent=s.km+' km';
    const w=document.createElement('span');w.className='wait';
    li.append(name,km,w);el.stops.append(li);
    return{li,w};
  });
}
function setText(node,v){if(node._v!==v){node._v=v;node.textContent=v}}
function updateHud(){
  const g=G;
  setText(el.speed,(g.sp<-1?'R ':'')+Math.round(Math.hypot(g.vx,g.vy)/6.5));
  const b=Math.round(g.battery);
  setText(el.batt,b+'%');el.battBar.style.width=b+'%';
  el.battBar.parentElement.dataset.low=b<25?'1':'0';
  const h=Math.round(g.hull);
  setText(el.hull,h+'%');el.hullBar.style.width=h+'%';
  el.hullBar.parentElement.dataset.low=h<30?'1':'0';
  setText(el.seats,g.onboard.length+' / '+CAP);
  setText(el.time,fmtTime(g.t));
  setText(el.score,g.score.toLocaleString('en'));
  setText(el.road,g.rain>.25?'Wet 🌧️':g.fog>.25?'Fog 🌫️':'Dry');
  const saved=g.carKg-g.busKg;
  setText(el.car,g.carKg.toFixed(1));
  setText(el.bus,g.busKg.toFixed(1));
  setText(el.saved,(saved>=0?'':'−')+Math.abs(saved).toFixed(1));
  el.saved.dataset.neg=saved<0?'1':'0';
  const mx=Math.max(g.carKg,g.busKg,1);
  el.carBar.style.width=(g.carKg/mx*100)+'%';
  el.busBar.style.width=(g.busKg/mx*100)+'%';
  setText(el.co2chip,(saved>=0?'':'−')+Math.abs(saved).toFixed(1)+' kg');
  setText(el.pct,g.carKg>0.5?Math.round(saved/g.carKg*100)+'%':'–');
  setText(el.clean,Math.round(g.cleanShown*100)+'%');
  el.cleanBar.style.width=(g.cleanShown*100)+'%';
  // next stop
  const doorX=g.busX+DOOR_OFF;
  let ni=STOPS.findIndex(s=>s.x>doorX+30);
  if(g.doors.busy)ni=Math.min(g.doors.idx+1,LAST);
  if(ni<0)ni=LAST;
  const dist=Math.max(0,STOPS[ni].x-doorX);
  setText(el.next,g.boss?(g.boss.dead?'Smog Truck purified!':'BOSS: Smog Truck ('+g.boss.hp+' left)'):STOPS[ni].name+' · '+(dist/KM_PX).toFixed(1)+' km');
  root.dataset.dist=String(Math.round(STOPS[ni].x-DOOR_OFF-g.busX));
  root.dataset.v=String(Math.round(g.vx));
  root.dataset.mode=g.mode;
  const first=STOPS[0].x-DOOR_OFF,last=STOPS[LAST].x-DOOR_OFF;
  const pct=(clamp((g.busX-first)/(last-first),0,1)*100).toFixed(1)+'%';
  el.prog.style.setProperty('--p',pct);root.style.setProperty('--p',pct);
  const near=nearestStop(g.busX);
  stopChips.forEach((c,i)=>{
    c.li.classList.toggle('done',g.visited.has(i));
    c.li.classList.toggle('next',i===ni);
    c.w.textContent=i===LAST?'end of line':(g.waiting[i].length?g.waiting[i].length+' waiting':'nobody waiting');
  });
  const showIdx=near.d<900?near.i:ni;
  setText(el.fact,STOPS[showIdx].name+': '+STOPS[showIdx].fact);
  const counts={};
  for(const p of g.onboard)counts[p.dest]=(counts[p.dest]||0)+1;
  const parts=Object.keys(counts).map(k=>counts[k]+' → '+STOPS[k].name);
  let txt='On board: '+(parts.length?parts.join(', '):'nobody yet');
  if(near.d<ZONE_X+300&&near.i<LAST){
    const wc={};for(const p of g.waiting[near.i])wc[p.dest]=(wc[p.dest]||0)+1;
    const wp=Object.keys(wc).map(k=>wc[k]+' → '+STOPS[k].name);
    txt+='  |  Waiting at '+STOPS[near.i].name+': '+(wp.length?wp.join(', '):'nobody');
  }
  setText(el.board,txt);
}

/* ================= loop ================= */
const PERF={n:0,sum:0,upd:0};
function frame(ts){
  const dt=Math.min(0.05,(ts-lastT)/1000||0);lastT=ts;
  if(visible){
    const t0=DEBUG?performance.now():0;
    if(G.mode==='playing'){update(dt);engineSet(G.vx,true)}
    else if(G.mode==='intro'){demoX+=190*dt;if(demoX>STOPS[3].x)demoX=STOPS[0].x-900;wheelAngle+=190*dt/21}
    const t1=DEBUG?performance.now():0;
    render();
    if(DEBUG){PERF.n++;PERF.upd+=t1-t0;PERF.sum+=performance.now()-t1}
    hudTimer-=dt;
    if(hudTimer<=0){hudTimer=0.1;updateHud()}
  }
  requestAnimationFrame(frame);
}

/* ================= console ================= */
const consoleBox=$('game-console'),consoleLog=$('console-log'),consoleInput=$('console-input'),consoleBtn=$('game-console-btn');
let consolePaused=false;
function consolePrint(msg,cls){
  const d=document.createElement('div');d.textContent=msg;if(cls)d.className=cls;
  consoleLog.append(d);while(consoleLog.children.length>7)consoleLog.firstChild.remove();
  consoleLog.scrollTop=consoleLog.scrollHeight;
}
function openConsole(prefill){
  if(!consoleBox.hidden){consoleInput.focus();return}
  consoleBox.hidden=false;consoleBtn.setAttribute('aria-expanded','true');
  if(G.mode==='playing'){pauseGame(true);consolePaused=true}   // the game waits while you type
  consoleInput.value=prefill||'';
  consoleInput.focus();
}
function closeConsole(){
  if(consoleBox.hidden)return;
  consoleBox.hidden=true;consoleBtn.setAttribute('aria-expanded','false');consoleInput.blur();
  if(consolePaused){consolePaused=false;if(G.mode==='paused'&&$('game-pause').hidden)resumeGame()}
}
function jumpToBoss(){
  consolePaused=false;consoleBox.hidden=true;consoleBtn.setAttribute('aria-expanded','false');
  if(G.mode==='intro'||G.mode==='end')startGame();else if(G.mode==='paused')resumeGame();
  const g=G;
  g.cheats=true;
  g.onboard.length=0;g.walkers.length=0;g.npcs.length=0;g.hazards.length=0;g.floaters.length=0;g.particles.length=0;
  g.hull=100;g.battery=100;
  g.vx=g.vy=g.sp=0;g.heading=0;g.steer=0;
  g.doors={busy:false,queue:[],timer:0,closeT:0,idx:-1};
  g.busX=STOPS[LAST].x+300;g.busY=LANES[3];
  for(let i=0;i<STOPS.length;i++)g.visited.add(i);
  g.bossT=0;g.boss=null;g.bossLevel=false;g.bossDone=false;g.bossDefeated=false;
  startBoss();
  consolePrint('Boss fight started. Good luck!','ok');
  keepInView();updateHud();
}
function runConsole(raw){
  const text=raw.trim();if(!text)return;
  consolePrint('> '+text,'cmd');
  const cmd=text.toLowerCase();
  if(cmd==='/boss')jumpToBoss();
  else if(cmd==='/help'||cmd==='help'||cmd==='/')consolePrint('/boss  jump straight to the boss fight (the score is not saved)');
  else consolePrint('Unknown command: '+text+'. Type /help.','err');
}
$('console-form').addEventListener('submit',e=>{e.preventDefault();const v=consoleInput.value;consoleInput.value='';runConsole(v)});
$('console-close').addEventListener('click',closeConsole);
consoleBtn.addEventListener('click',()=>{if(consoleBox.hidden)openConsole('');else closeConsole()});

/* ================= controls ================= */
function setPlaying(){
  G.mode='playing';
  $('game-intro').hidden=true;$('game-pause').hidden=true;$('game-end').hidden=true;
  root.classList.add('is-playing');
}
function keepInView(){
  if(root.classList.contains('is-full'))return;
  const r=canvas.getBoundingClientRect();
  if(r.top<80||r.bottom>window.innerHeight-10)root.scrollIntoView({block:'start',behavior:'instant'});
}
function startGame(){
  ensureAudio();
  if(actx&&actx.state==='suspended')actx.resume();
  newGame();buildRoute();setPlaying();engineOn();
  toast('Drive to the green bus bay in Piran. '+(matchMedia('(pointer:coarse)').matches?'Use the on-screen buttons!':'Use the arrow keys!'),3.4);
  keepInView();updateHud();
}
function pauseGame(silent){
  if(!G||G.mode!=='playing')return;
  G.mode='paused';input.right=input.left=input.up=input.down=false;engineSet(0,false);
  if(silent!==true){$('game-pause').hidden=false;$('game-resume').focus({preventScroll:true})}
  root.classList.remove('is-playing');
}
function resumeGame(){
  if(G.mode!=='paused')return;
  if(!$('game-console').hidden){$('game-console').hidden=true;$('game-console-btn').setAttribute('aria-expanded','false')}
  G.mode='playing';$('game-pause').hidden=true;root.classList.add('is-playing');
}
// Up = forward, Down = brake / reverse, Left / Right = steer (WASD works the same way)
const KEYS={ArrowUp:'right',w:'right',W:'right',ArrowDown:'left',s:'left',S:'left',ArrowLeft:'up',a:'up',A:'up',ArrowRight:'down',d:'down',D:'down'};
window.addEventListener('keydown',e=>{
  if(!G||e.ctrlKey||e.metaKey||e.altKey)return;
  // while you type in the console, the game keys do nothing
  if(e.target===consoleInput){if(e.key==='Escape'){e.preventDefault();closeConsole()}return}
  if((e.key==='/'||e.key==='`')&&visible&&!(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))){e.preventDefault();openConsole(e.key==='/'?'/':'');return}
  if(e.key==='Escape'&&fullActive()&&pseudoFull&&G.mode!=='playing'){exitFull();return}
  if(G.mode!=='playing'&&G.mode!=='paused')return;
  const k=KEYS[e.key];
  const special=e.key===' '||e.key==='Spacebar'||e.key==='p'||e.key==='P'||e.key==='Escape'||e.key==='h'||e.key==='H';
  if(k||special){if(visible||G.mode==='paused')e.preventDefault()}
  if(e.target&&e.target.tagName==='BUTTON'&&(e.key===' '||e.key==='Enter')&&G.mode==='paused')return;
  if(G.mode==='paused'){if(e.key==='p'||e.key==='P'||e.key==='Escape')resumeGame();return}
  if(k){input[k]=true;return}
  if(e.key===' '||e.key==='Spacebar'){if(!e.repeat)tryDoors()}
  else if(e.key==='h'||e.key==='H'){if(!e.repeat)honk()}
  else if(e.key==='p'||e.key==='P'||e.key==='Escape')pauseGame();
});
window.addEventListener('keyup',e=>{const k=KEYS[e.key];if(k)input[k]=false});
window.addEventListener('blur',()=>{input.right=input.left=input.up=input.down=false;if(G&&G.mode==='playing')pauseGame()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G&&G.mode==='playing')pauseGame()});
function holdButton(id,key){
  const b=$(id);if(!b)return;
  const on=e=>{e.preventDefault();input[key]=true;b.classList.add('down');try{b.setPointerCapture(e.pointerId)}catch(x){}};
  const off=()=>{input[key]=false;b.classList.remove('down')};
  b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());
}
holdButton('touch-gas','right');holdButton('touch-brake','left');holdButton('touch-up','up');holdButton('touch-down','down');
$('touch-doors').addEventListener('click',()=>tryDoors());
$('touch-honk').addEventListener('click',()=>honk());
$('game-start').addEventListener('click',startGame);
$('game-start-full').addEventListener('click',()=>{enterFull();startGame()});
$('game-again').addEventListener('click',startGame);
$('game-resume').addEventListener('click',resumeGame);
$('game-pause-btn').addEventListener('click',()=>{if(G.mode==='playing')pauseGame();else if(G.mode==='paused')resumeGame()});
function setSoundLabel(){
  const b=$('game-sound'),full=root.classList.contains('is-full');
  b.setAttribute('aria-pressed',String(soundOn));b.setAttribute('aria-label',soundOn?'Sound on':'Sound off');
  b.textContent=soundOn?(full?'🔊':'🔊 Sound on'):(full?'🔇':'🔇 Sound off');
}
$('game-sound').addEventListener('click',e=>{
  soundOn=!soundOn;setSoundLabel();
  if(soundOn){ensureAudio();if(actx&&actx.state==='suspended')actx.resume();if(G.mode==='playing')engineOn()}else engineSet(0,false);
});

/* ================= full screen ================= */
const fullBtn=$('game-full-btn');
let pseudoFull=false;
function fullActive(){return root.classList.contains('is-full')}
function layoutFull(){
  const hud=root.querySelector('.game-hud');
  if(hud)root.style.setProperty('--hudh',Math.ceil(hud.getBoundingClientRect().height)+'px');
  resize();
}
function syncFullUi(){
  const on=fullActive();
  fullBtn.textContent=on?'✕ Exit':'⛶ Full screen';
  setSoundLabel();
  fullBtn.setAttribute('aria-pressed',String(on));
  document.documentElement.classList.toggle('game-full',on);
  setTimeout(layoutFull,60);
}
function enterFull(){
  if(fullActive())return;
  root.classList.add('is-full');
  pseudoFull=true;
  const req=root.requestFullscreen||root.webkitRequestFullscreen;
  if(req){
    try{
      const r=req.call(root,{navigationUI:'hide'});
      if(r&&r.then)r.then(()=>{pseudoFull=false;try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock('landscape').catch(()=>{})}catch(e){}}).catch(()=>{});
    }catch(e){}
  }
  syncFullUi();
}
function exitFull(){
  if(!fullActive())return;
  root.classList.remove('is-full');pseudoFull=false;
  try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();else if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen()}catch(e){}
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock()}catch(e){}
  syncFullUi();
  setTimeout(()=>{try{root.scrollIntoView({block:'start',behavior:'instant'})}catch(e){}},80);
}
function onFullChange(){
  // the browser left real full screen (for example the Esc key): leave our full-screen layout too
  if(!document.fullscreenElement&&!document.webkitFullscreenElement&&fullActive()&&!pseudoFull)exitFull();
}
document.addEventListener('fullscreenchange',onFullChange);
document.addEventListener('webkitfullscreenchange',onFullChange);
fullBtn.addEventListener('click',()=>{if(fullActive())exitFull();else enterFull()});
window.addEventListener('orientationchange',()=>setTimeout(layoutFull,200));
if('ResizeObserver' in window){const hud=root.querySelector('.game-hud');if(hud)new ResizeObserver(()=>{if(fullActive())layoutFull()}).observe(hud)}

/* ================= sizing + visibility ================= */
function resize(){
  const r=canvas.getBoundingClientRect();
  const dpr=Math.min(window.devicePixelRatio||1,r.width>700?1.5:2);
  const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.width*dpr*H/W));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  SC=Math.round(canvas.width/W*100)/100;
  TS=clamp(700/(r.width||W),1,2.4);
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
}
// if the phone takes the graphics memory away, wait quietly and rebuild everything when it comes back
canvas.addEventListener('contextlost',e=>{e.preventDefault();ctxLost=true});
canvas.addEventListener('contextrestored',()=>{ctxLost=false;patchCache.clear();makeAsphalt();needReset=true;resize()});
window.addEventListener('resize',resize);
if('ResizeObserver' in window)new ResizeObserver(resize).observe(canvas);
if('IntersectionObserver' in window){
  let hideTimer=0;
  new IntersectionObserver(es=>{
    visible=es[es.length-1].isIntersecting;
    root.dataset.vis=String(visible);
    clearTimeout(hideTimer);
    if(!visible)hideTimer=setTimeout(()=>{if(!visible&&G&&G.mode==='playing')pauseGame()},900);
  },{threshold:0}).observe($('game-stage'));
}
if(DEBUG)window.__ECOBUS={startBoss,hitBoss,PERF,get G(){return G},input,tryDoors,honk,finish,STOPS};

makeAsphalt();
demoX=STOPS[0].x-900;
buildRoute();resize();updateHud();
$('game-best').textContent=best?'Best score: '+best.toLocaleString('en'):'';
requestAnimationFrame(frame);
})();
