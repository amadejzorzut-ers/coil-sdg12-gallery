"use strict";
/* ECO BUS SLOVENIA (vertical edition) — an original canvas game for the SDG 12 gallery.
   You look down on the green electric bus as it drives UP the screen in a straight line.
   Change lanes, dodge gas cars and accidents, grab boosts, stop at the bus bays and fight the
   Smog Truck at the end. CO2 numbers are simple, rounded estimates. */
(function(){
const DEBUG=/[?&]debug/.test(location.search);
const root=document.getElementById('game-root');
if(!root)return;
const $=id=>document.getElementById(id);
const canvas=$('game-canvas');
let ctx=canvas.getContext('2d',{alpha:false})||canvas.getContext('2d');
if(!ctx)return;
let TS=1;                         // text scale (bigger on small screens)

/* ================= constants ================= */
const W=720,H=800;
const LANES=6,LANE_W=80,ROAD_L=(W-LANES*LANE_W)/2,ROAD_R=ROAD_L+LANES*LANE_W;
const laneX=l=>ROAD_L+LANE_W*(l+.5);
const BUS_Y=610,BUS_HL=56,BUS_HW=22;
const START=2600,SEG=6000;
const CAP=16;
const CAR_KG=0.097;               // kg CO2 per km, one new passenger car (EEA 2025: 96.7 g/km)
const BUS_KG=0.25;                // kg CO2 per km, the whole electric bus (estimate)
const CLEAN_TARGET=120;           // kg CO2 saved that makes the air fully clear
const ONC=3;                     // lanes 0-2: oncoming traffic, lanes 3-5: our direction
const LAT_ACC=1800,LAT_MAX=360,REV_MAX=110;
const V_MIN=95,V_CRUISE=300,V_MAX=470,V_LOW=200,TRAFFIC_V=185;
const SPEED_K=3.2;                // world units per second -> km/h
const STOPS=[
 {name:'Piran',km:0,fact:'Piran is a medieval port town on Slovenia’s short Adriatic coast. Salt has been made in the nearby Sečovlje salt pans for centuries.'},
 {name:'Koper',km:20,fact:'Koper is home to Slovenia’s only commercial seaport, which handles goods from all over the world.'},
 {name:'Divača',km:58,fact:'Near Divača, the Škocjan Caves are a UNESCO World Heritage Site with a huge underground canyon.'},
 {name:'Postojna',km:88,fact:'Postojna Cave is more than 20 km long. Visitors ride a little train deep inside it.'},
 {name:'Ljubljana',km:141,fact:'Ljubljana was European Green Capital in 2016 and has a large car-free city centre.'},
 {name:'Škofja Loka',km:161,fact:'Škofja Loka has one of the best-preserved medieval old towns in Slovenia.'},
 {name:'Kranj',km:175,fact:'Kranj’s old town stands on a rock above the point where the Sava and Kokra rivers meet.'},
 {name:'Bled',km:202,fact:'Lake Bled’s island church is reached by a traditional rowing boat called a pletna.'},
 {name:'Bohinj',km:228,fact:'Bohinj lies inside Triglav National Park, Slovenia’s only national park.'}
];
STOPS.forEach((s,i)=>{s.d=START+i*SEG});
const LAST=STOPS.length-1;
const WAIT_COUNT=[6,5,6,5,8,5,5,6,0];
const BIO=['coast','coast','karst','karst','forest','city','meadow','lake','alps','alps']; // by segment, index = segment+1
const GROUND={coast:'#8fb86a',karst:'#a6a77a',forest:'#4f8a4c',city:'#8d9a7a',meadow:'#95c25f',lake:'#6fa860',alps:'#7ea06a'};
const RAIN_ZONES=[[START+SEG*2+3000,START+SEG*2+5600],[START+SEG*5+1500,START+SEG*5+4300]];
const FOG_ZONES=[[START+SEG*4+2200,START+SEG*4+4800]];
const RIVERS=[START+4200,START+SEG*2+700,START+SEG*3+2500,START+SEG*5+3000,START+SEG*6+1800];
const EVT=[ // [type, offset after the stop that starts the segment]
 [['fox',1900],['works',3700]],
 [['crash',1800],['deer',3600]],
 [['train',2400],['works',4200]],
 [['deer',1500],['jam',3300]],
 [['crash',2000],['sheep',3800]],
 [['train',2300],['fox',4100]],
 [['works',1800],['deer',3600]],
 [['crash',2100],['deer',3900]]
];
const BILLBOARDS=['62 million tonnes of e-waste in 2022','Repair first. Recycle second.','Only 22% of e-waste is recycled','Keep your phone 1 year longer','One full bus = 16 fewer cars','Old phones: give them a second life','Share, swap, repair','Electronics hide gold and copper'];
const CAR_COLORS=['#c2410c','#64748b','#a16207','#7c3aed','#0f766e','#9f1239','#475569','#1d4ed8','#e5e7eb','#b91c1c','#d97706','#0369a1'];
const SHIRTS=['#ff7a59','#45c1ff','#ffd166','#a78bfa','#2dd4a7','#f472b6','#fb923c','#e5e7eb'];

/* ================= helpers ================= */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
function rnd(n){const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}
function noise1(x){const i=Math.floor(x),f=x-i;return lerp(rnd(i),rnd(i+1),f*f*(3-2*f))}
const pick=a=>a[Math.floor(Math.random()*a.length)];
const R=(a,b)=>a+Math.random()*(b-a);
function hex(c){if(c.charAt(0)==='r'){const m=c.match(/\d+/g);return[+m[0],+m[1],+m[2]]}const n=parseInt(c.slice(1),16);return[n>>16&255,n>>8&255,n&255]}
function mix(a,b,t){const A=hex(a),B=hex(b);t=clamp(t,0,1);return 'rgb('+Math.round(A[0]+(B[0]-A[0])*t)+','+Math.round(A[1]+(B[1]-A[1])*t)+','+Math.round(A[2]+(B[2]-A[2])*t)+')'}
function rr(x,y,w,h,r){r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function fmtTime(s){s=Math.floor(s);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
const kmAt=d=>{
  const f=(d-START)/SEG,i=clamp(Math.floor(f),0,LAST-1);
  if(f<0)return STOPS[0].km+f*20;
  return lerp(STOPS[i].km,STOPS[i+1].km,clamp(f-i,0,1))+(f>LAST?(f-LAST)*20:0);
};
const sy=d=>BUS_Y-(d-G.d);   // world distance -> screen y

/* ================= state ================= */
const input={up:false,down:false,left:false,right:false};
const clearInput=()=>{input.up=input.down=input.left=input.right=false};
let best=0;
try{best=parseInt(localStorage.getItem('eco-bus-best-v3'),10)||0}catch(e){best=0}
let G=null,visible=true,lastT=0,hudTimer=0,TT=0,errNoted=false;
let actx=null,soundOn=true,engine=null;
const live=$('game-live');

function makePassenger(dest,boardKm){return{dest,boardKm:boardKm||0,shirt:pick(SHIRTS)}}
function newGame(mode){
  const events=[];
  EVT.forEach((seg,i)=>seg.forEach(([t,off])=>events.push({t,d:STOPS[i].d+off,len:t==='works'||t==='crash'?560:t==='jam'?700:t==='train'?260:200,done:false})));
  const waiting=STOPS.map((s,i)=>{const a=[];for(let k=0;k<WAIT_COUNT[i];k++)a.push(makePassenger(Math.min(LAST,i+1+Math.floor(Math.random()*Math.min(3,LAST-i))),0));return a});
  G={mode:mode||'intro',t:0,d:START-1500,v:V_CRUISE,bx:laneX(4),bvx:0,tilt:0,hull:100,battery:100,score:0,
     objs:[],parts:[],floaters:[],toast:null,spawnD:START-300,events,waiting,onboard:[],visited:new Set(),repaired:new Set(),
     delivered:0,carDelivered:0,busKg:0,carKg:0,crashes:0,animalHits:0,wild:0,perfect:0,honks:0,leaves:0,smashes:0,maxSeats:0,
     boost:null,shield:0,god:false,cheats:false,crashCd:0,dock:null,boss:null,bossFight:false,bossDefeated:false,
     clean:0,cleanShown:0,rain:0,fog:0,night:0,todOverride:null,rainForce:null,fogForce:null,slow:1,honkCd:0,hint:-1,
     billboardSeed:Math.floor(Math.random()*8),endReason:'',shake:0,flash:0,rings:[],limp:false,missed:new Set(),charge:0};
  return G;
}

/* ================= audio ================= */
function ensureAudio(){if(actx||!soundOn)return;try{const A=window.AudioContext||window.webkitAudioContext;if(A)actx=new A()}catch(e){actx=null}}
function beep(freq,dur,type,vol,delay){
  if(!actx||!soundOn)return;
  try{const t0=actx.currentTime+(delay||0),o=actx.createOscillator(),g=actx.createGain();
    o.type=type||'sine';o.frequency.value=freq;
    g.gain.setValueAtTime(0.0001,t0);g.gain.exponentialRampToValueAtTime(vol||0.08,t0+0.015);g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g);g.connect(actx.destination);o.start(t0);o.stop(t0+dur+0.05)}catch(e){}
}
function noise(dur,vol){
  if(!actx||!soundOn)return;
  try{const n=Math.floor(actx.sampleRate*dur),buf=actx.createBuffer(1,n,actx.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);
    const s=actx.createBufferSource(),g=actx.createGain();s.buffer=buf;g.gain.value=vol||.12;s.connect(g);g.connect(actx.destination);s.start()}catch(e){}
}
const sfx={
  ding(){beep(880,.25,'sine',.09);beep(1320,.3,'sine',.07,.12)},
  board(){beep(520,.09,'triangle',.07)},
  alight(){beep(700,.09,'triangle',.07);beep(900,.1,'triangle',.05,.06)},
  leaf(){beep(784,.08,'sine',.05);beep(1175,.12,'sine',.05,.06)},
  horn(){beep(392,.42,'sawtooth',.05);beep(494,.42,'sawtooth',.045)},
  crash(){noise(.35,.2);beep(90,.3,'sawtooth',.09)},
  smash(){noise(.25,.14);beep(180,.15,'square',.05)},
  boost(){[300,420,560,760].forEach((f,i)=>beep(f,.14,'sawtooth',.045,i*.05))},
  power(){beep(660,.1,'triangle',.07);beep(990,.14,'triangle',.07,.08)},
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
  try{const o=actx.createOscillator(),g=actx.createGain();o.type='sawtooth';o.frequency.value=50;g.gain.value=0;o.connect(g);g.connect(actx.destination);o.start();engine={o,g}}catch(e){engine=null}
}
function engineSet(v,on){
  if(!engine||!actx)return;
  try{const k=clamp(v/V_MAX,0,1.6);engine.o.frequency.setTargetAtTime(46+k*62,actx.currentTime,.1);engine.g.gain.setTargetAtTime(on&&soundOn?.012+k*.014:0,actx.currentTime,.1)}catch(e){}
}

/* ================= small helpers ================= */
function toast(text,time){G.toast={text,t:time||2.6};if(live)live.textContent=text}
function floater(x,y,text,color){G.floaters.push({x,y,text,color,t:1.3})}
function sparks(x,y,n,col){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=60+Math.random()*190;G.parts.push({k:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,life:.35+Math.random()*.4,r:1.5+Math.random()*2,col:col||'#ffd166'})}}
function puff(x,y,col,n){for(let k=0;k<(n||1);k++)G.parts.push({k:'puff',x:x+R(-6,6),y,vx:R(-12,12),vy:R(0,25),t:0,life:.6+Math.random()*.5,r:5+Math.random()*5,col:col||'#8a8f93'})}
function leafBurst(x,y,n){for(let k=0;k<n;k++){const a=Math.random()*6.283,v=50+Math.random()*120;G.parts.push({k:'leaf',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,life:.8+Math.random()*.5,r:4+Math.random()*3,rot:Math.random()*6})}}

/* ================= objects + spawning ================= */
function addObj(o){o.alive=true;o.alpha=1;G.objs.push(o);return o}
function gasCar(lane,d,v){
  const r=Math.random(),k=r<.68?'car':r<.85?'van':'truck';
  return addObj({k,gas:true,lane,d,v:v==null?TRAFFIC_V:v,hl:k==='car'?36:k==='van'?42:64,hw:k==='car'?18:20,col:pick(CAR_COLORS),dmg:k==='truck'?19:14});
}
function oncomingCar(lane,d){
  const r=Math.random(),k=r<.7?'car':r<.88?'van':'truck';
  return addObj({k,gas:true,onc:true,lane,d,v:-(230+lane*35+R(0,25)),hl:k==='car'?36:k==='van'?42:64,hw:k==='car'?18:20,col:pick(CAR_COLORS),dmg:k==='truck'?19:14});
}
function updateOncoming(dt){
  const g=G;if(!g.oncT)g.oncT=[0,0,0];
  for(let l=0;l<ONC;l++){
    g.oncT[l]-=dt;
    if(g.oncT[l]<=0){g.oncT[l]=R(1.05,2.3);oncomingCar(l,g.d+1750)}
  }
}
function leaf(lane,d){return addObj({k:'leaf',lane,d,v:0,hl:14,hw:14,pick:true})}
function powerup(kind,lane,d){return addObj({k:kind,lane,d,v:0,hl:20,hw:22,pick:true})}
function trafficZone(d){
  for(const s of STOPS)if(d>s.d-950&&d<s.d+550)return true;
  for(const e of G.events)if(d>e.d-500&&d<e.d+e.len+650)return true;
  return false;
}
function prog(){return clamp((G.d-START)/(SEG*LAST),0,1)}
function sideLane(){return ONC+Math.floor(Math.random()*(LANES-ONC))}
function anyLane(){return Math.random()<.15?Math.floor(Math.random()*ONC):sideLane()}
function placeRow(d){
  if(trafficZone(d))return;
  const p=prog(),r=Math.random();
  if(r<.68){
    // a row of gas cars going our way: always at least one free lane
    const n=1+Math.floor(Math.random()*(p<.1?1:2));
    const lanes=[3,4,5].sort(()=>Math.random()-.5).slice(0,n);
    for(const l of lanes)gasCar(l,d);
  }else if(r<.86){
    const l=anyLane(),n=4+Math.floor(Math.random()*3),zig=Math.random()<.35,l2=l<LANES-1?l+1:l-1;
    for(let i=0;i<n;i++)leaf(zig&&i%2?l2:l,d+i*70);
  }else if(r<.93){
    const q=Math.random();
    powerup(q<.3?'shield':q<.58?'boost15':q<.66?'boost2':q<.82?'repair':'battery',anyLane(),d);
  }else{
    const l=sideLane();gasCar(l,d);leaf(l===LANES-1?l-1:l+1,d+30);leaf(l===LANES-1?l-1:l+1,d+100);
  }
}
function spawnEvent(ev){
  ev.done=true;
  const d=ev.d;
  if(ev.t==='works'){
    const w=Math.random()<.35?1:2,st=3+Math.floor(Math.random()*(4-w)),lanes=[];for(let k=0;k<w;k++)lanes.push(st+k);
    for(let k=0;k<4;k++)for(const l of lanes)addObj({k:'works',lane:l,d:d+k*130,v:0,hl:22,hw:34,dmg:16});
  }else if(ev.t==='crash'){
    const l=3+Math.floor(Math.random()*2);
    addObj({k:'wreck',lane:l,d,v:0,hl:38,hw:20,dmg:18,col:pick(CAR_COLORS),rot:R(-.5,.5)});
    addObj({k:'wreck',lane:l,d:d+90,v:0,hl:36,hw:20,dmg:18,col:pick(CAR_COLORS),rot:R(-.4,.4)});
    if(Math.random()<.6)addObj({k:'wreck',lane:l+1,d:d+170,v:0,hl:30,hw:18,dmg:16,col:pick(CAR_COLORS),rot:R(-.3,.3)});
  }else if(ev.t==='jam'){
    let free=4;
    for(let k=0;k<4;k++){
      if(Math.random()<.5)free=clamp(free+(Math.random()<.5?-1:1),3,LANES-1);
      for(let l=3;l<LANES;l++)if(l!==free)gasCar(l,d+k*230,85);
    }
  }else if(ev.t==='train'){
    const dir=Math.random()<.5?1:-1;
    ev.train={t:-1,x:dir>0?-540:W+20,lights:false,dir,bell:0};
  }else{
    ev.pack={n:ev.t==='sheep'?3:ev.t==='deer'?2:1,started:false,list:[]};
  }
}
function updateSpawns(dt){
  updateOncoming(dt);
  while(G.spawnD<G.d+1500){
    placeRow(G.spawnD);
    G.spawnD+=R(210,350)-prog()*60;
  }
  for(const ev of G.events)if(!ev.done&&G.d+1500>ev.d)spawnEvent(ev);
}
function updateEvents(dt){
  for(const ev of G.events){
    if(!ev.done)continue;
    if(ev.train){
      const tr=ev.train,dd=ev.d-G.d;
      if(tr.t<0&&dd<860&&dd>-100){tr.t=0;tr.lights=true;sfx.train()}
      if(tr.t>=0&&tr.t<9){
        tr.t+=dt;tr.bell-=dt;
        if(tr.lights&&tr.bell<=0){tr.bell=.4;sfx.bell()}
        if(tr.t>1.1){tr.x+=tr.dir*520*dt;if(tr.dir>0?tr.x>W+30:tr.x<-560){tr.t=9;tr.lights=false}}
      }
    }
    if(ev.pack){
      const pk=ev.pack,dd=ev.d-G.d;
      if(!pk.started&&dd<720&&dd>-50){
        pk.started=true;
        const fromLeft=Math.random()<.5;
        for(let i=0;i<pk.n;i++)pk.list.push({kind:ev.t,x:fromLeft?ROAD_L-30-i*34:ROAD_R+30+i*34,dir:fromLeft?1:-1,d:ev.d+i*26,sp:ev.t==='deer'?95:ev.t==='fox'?125:70,hit:false,fx:0,hurry:false,gone:false});
      }
      if(pk.started)for(const a of pk.list){
        if(a.gone)continue;
        a.x+=a.dir*a.sp*(a.hurry?2.6:1)*dt;a.fx+=dt;
        if(a.x<-80||a.x>W+80){a.gone=true;if(!a.hit&&!pk.counted){pk.counted=true;G.wild++}}
      }
    }
  }
}

/* ================= stops + doors ================= */
function nearestStop(){let bi=0,bd=1e9;for(let i=0;i<STOPS.length;i++){const d=Math.abs(G.d-STOPS[i].d);if(d<bd){bd=d;bi=i}}return{i:bi,d:bd}}
function tryDoors(){
  if(!G||G.mode!=='playing'||G.dock||G.bossFight)return;
  const n=nearestStop(),s=STOPS[n.i];
  if(n.d>200){toast('No bus stop here. Look for the green bay on the right!');return}
  if(G.bx<ROAD_R-LANE_W){toast('Drive into the green bay on the right, next to the platform!');return}
  if(G.visited.has(n.i)){toast('You already stopped in '+s.name+'.');return}
  const i=n.i,q=[];let outs=0;
  for(const p of G.onboard)if(p.dest<=i){q.push({type:'out',p});outs++}
  let free=CAP-(G.onboard.length-outs);
  const wait=G.waiting[i];
  for(let k=0;k<wait.length&&free>0;k++){q.push({type:'in',p:wait[k]});free--}
  G.dock={idx:i,phase:'brake',queue:q,timer:0,closeT:-1};
  G.visited.add(i);
  if(n.d<60){G.perfect++;G.score+=50;floater(laneX(LANES-1),BUS_Y-90,'PERFECT STOP +50','#ffd166');sfx.perfect()}
  else if(n.d<120){G.score+=20;floater(laneX(LANES-1),BUS_Y-90,'Nice stop +20','#d8f277')}
  if(!G.repaired.has(i)&&G.hull<100){G.repaired.add(i);G.hull=Math.min(100,G.hull+15);floater(G.bx,BUS_Y-60,'+15% hull (mechanic)','#2dd4a7')}
  sfx.ding();toast('Stopping in '+s.name+'…');
}
function runDock(dt){
  const k=G.dock;if(!k)return;
  G.battery=Math.min(100,G.battery+14*dt);
  if(k.phase==='brake'){
    G.v=Math.max(0,G.v-520*dt);
    if(G.v<=1){k.phase='doors';k.timer=.25}
    return;
  }
  if(k.queue.length){
    k.timer-=dt;
    while(k.timer<=0&&k.queue.length){
      const a=k.queue.shift();k.timer+=.28;
      if(a.type==='out'){
        const i=G.onboard.indexOf(a.p);if(i>=0)G.onboard.splice(i,1);
        G.delivered++;G.score+=100;G.carDelivered+=Math.max(0,kmAt(G.d)-a.p.boardKm)*CAR_KG;
        floater(G.bx+34,BUS_Y-20,'+100','#d8f277');sfx.alight();
        G.parts.push({k:'walker',x:G.bx+26,y:BUS_Y,vx:50,vy:-14,t:0,life:1.1,col:a.p.shirt});
      }else{
        const i=G.waiting[k.idx].indexOf(a.p);if(i>=0)G.waiting[k.idx].splice(i,1);
        a.p.boardKm=kmAt(G.d);G.onboard.push(a.p);
        G.parts.push({k:'walker',x:ROAD_R+44,y:BUS_Y-18,vx:-46,vy:12,t:0,life:.9,col:a.p.shirt});sfx.board();
      }
      G.maxSeats=Math.max(G.maxSeats,G.onboard.length);
    }
    if(!k.queue.length)k.closeT=.7;
  }else{
    k.closeT-=dt;
    if(k.closeT<=0){
      const left=G.waiting[k.idx].length;
      G.dock=null;sfx.ding();
      if(k.idx===LAST)startBoss();
      else if(left>0&&G.onboard.length>=CAP)toast('Bus full! '+left+' still waiting.');
      else toast('Doors closed. Next stop: '+STOPS[k.idx+1].name);
    }
  }
}

/* ================= honk ================= */
function honk(){
  if(!G||G.mode!=='playing'||G.honkCd>0)return;
  G.honkCd=.8;G.honks++;sfx.horn();
  G.rings.push({t:0},{t:-.15},{t:-.3});
  let moved=0;
  for(const ev of G.events)if(ev.pack&&ev.pack.started)for(const a of ev.pack.list)if(!a.gone&&Math.abs(a.d-G.d)<800){a.hurry=true;moved++}
  if(moved)toast('The animals hurry off the road.',1.8);
  if(G.boss&&!G.boss.dead&&G.charge>=1)ecoWave();
}

/* ================= damage + power-ups ================= */
function boostMult(){return G.boost?G.boost.mult:1}
function setBoost(mult,secs){
  G.boost={mult,t:secs,max:secs};sfx.boost();
  toast((mult>=2?'TURBO ×2':'BOOST ×1.5')+' — unstoppable for '+Math.round(secs)+' s! Gas cars get smashed.',2.4);
  G.flash=.4;
}
function veff(){return G.v*boostMult()}
function hurt(base,what,x,y,rel){
  if(G.crashCd>0||G.god)return;
  const sp=rel!=null?rel:veff();
  if(G.shield>0){G.shield=0;G.crashCd=1;sfx.power();floater(G.bx,BUS_Y-60,'Shield saved you!','#7be3ff');G.flash=.3;return}
  const k=clamp((sp-110)/360,0,1);          // the faster you go, the more it hurts
  const dmg=Math.round(base*k*10)/10;
  G.crashCd=sp<130?.5:1.1;
  if(dmg<=0.2){floater(x,y,'soft bump','#d8f277');sfx.bell();return}
  G.hull=Math.max(0,G.hull-dmg);G.crashes++;G.shake=Math.min(14,4+dmg*.5);
  sparks(x,y,12,'#ffd166');sfx.crash();floater(x,y,'−'+dmg.toFixed(dmg<10?1:0)+'% '+(what||''),'#ff7a59');
  if(veff()>0)G.v=Math.max(V_MIN,G.v*.55);
  if(G.hull<=0)finish('wreck');
}
function smashCar(o){
  o.alive=false;G.smashes++;G.score+=40;
  const x=laneX(o.lane),y=sy(o.d);
  sparks(x,y,14,'#ffd166');leafBurst(x,y,4);puff(x,y,'#6b6f73',6);floater(x,y-10,'+40 gas car out!','#ffd166');sfx.smash();
  G.parts.push({k:'wreckfx',x,y,vx:R(-80,80),vy:R(-110,-30),t:0,life:.8,col:o.col||'#888'});
}
function killGasCars(){
  let n=0;
  for(const o of G.objs)if(o.alive&&o.gas&&o.d>G.d-300&&o.d<G.d+1800){smashCar(o);n++}
  return n;
}
function collide(){
  const bx=G.bx;
  for(const o of G.objs){
    if(!o.alive||o.alpha<.7||o.warn)continue;
    const dy=o.d-G.d;
    if(Math.abs(dy)>BUS_HL*.92+o.hl)continue;
    if(Math.abs(laneX(o.lane)-bx)>=BUS_HW+o.hw-3)continue;
    if(o.pick){collect(o);continue}
    if(G.boost&&G.boost.mult>1){if(o.gas)smashCar(o);else{o.alive=false;sparks(laneX(o.lane),sy(o.d),8);G.score+=15;sfx.smash()}continue}
    if(G.crashCd>0)continue;
    hurt(o.dmg||14,o.k==='works'?'barrier':o.k==='wreck'?'wreck':o.k==='barrel'?'barrel':'car',laneX(o.lane),sy(o.d),o.onc?veff()-o.v:undefined);
    o.alive=false;
    G.parts.push({k:'wreckfx',x:laneX(o.lane),y:sy(o.d),vx:R(-70,70),vy:R(-90,-20),t:0,life:.8,col:o.col||'#888'});
  }
  for(const ev of G.events){
    const tr=ev.train;
    if(tr&&tr.t>1.1&&tr.t<9&&Math.abs(ev.d-G.d)<BUS_HL+16&&tr.x+520>bx-BUS_HW&&tr.x<bx+BUS_HW&&!(G.boost&&G.boost.mult>1)&&G.crashCd<=0){hurt(42,'train',bx,sy(ev.d));G.v=0}
    if(ev.pack&&ev.pack.started)for(const a of ev.pack.list){
      if(a.gone||a.hit)continue;
      if(Math.abs(a.d-G.d)<BUS_HL+14&&Math.abs(a.x-bx)<BUS_HW+14){
        a.hit=true;G.animalHits++;G.score=Math.max(0,G.score-50);
        if(!(G.boost&&G.boost.mult>1))hurt(7,'animal!',a.x,sy(a.d));
        a.hurry=true;toast('Oh no! An animal was hit.',1.8);
      }
    }
  }
}
function collect(o){
  o.alive=false;const x=laneX(o.lane),y=sy(o.d);
  if(o.k==='leaf'){G.leaves++;G.score+=10;G.battery=Math.min(100,G.battery+2.5);leafBurst(x,y,3);sfx.leaf();floater(x,y-8,'+10','#d8f277')}
  else if(o.k==='orb'){G.charge=Math.min(3,G.charge+1);sfx.power();floater(x,y-8,'Eco charge '+G.charge+'/3','#7be3ff')}
  else if(o.k==='boost15')setBoost(1.5,6);
  else if(o.k==='boost2')setBoost(2,4.5);
  else if(o.k==='shield'){G.shield=14;sfx.power();floater(x,y-8,'Shield!','#7be3ff');toast('Shield: the next crash does nothing.')}
  else if(o.k==='repair'){G.hull=Math.min(100,G.hull+25);sfx.power();floater(x,y-8,'+25% hull','#2dd4a7')}
  else if(o.k==='battery'){G.battery=Math.min(100,G.battery+35);sfx.power();floater(x,y-8,'+35% battery','#d8f277')}
}

/* ================= boss ================= */
const BOSS_HP=6;
function startBoss(){
  if(G.boss)return;
  G.bossFight=true;G.objs.length=0;G.dock=null;
  G.boss={hp:BOSS_HP,max:BOSS_HP,target:2,x:laneX(2),y:-170,enter:0,t:0,shootT:2.6,orbT:1.4,stun:0,flash:0,dead:false,deadT:0,volley:[],gap:[],throwT:0,retarget:1.2,boomed:false,lastPhase:1,hitT:0};
  G.charge=1;G.visited.add(LAST);
  toast('BOSS: Smog Truck! Line up with it and honk with an eco charge!',3.6);sfx.boss();G.flash=.6;G.shake=12;
}
function bossPhase(b){return b.hp>4?1:b.hp>2?2:3}
function ecoWave(){
  const b=G.boss;if(!b||b.dead||G.charge<1||b.enter<1)return;
  G.charge--;G.rings.push({t:0,eco:true});
  const hit=Math.abs(b.x-G.bx)<54;
  G.beam={t:0,x:G.bx,hit};
  if(hit){
    b.hp--;b.stun=1;b.flash=.3;b.hitT=.5;G.score+=250;
    sparks(b.x,b.y+40,30,'#7be3ff');leafBurst(b.x,b.y+30,14);puff(b.x,b.y,'#e8fff4',6);
    floater(b.x,b.y+110,b.hp>0?'HIT!  '+b.hp+' left':'FINISHED!','#7be3ff');sfx.purify();G.shake=10;G.flash=.25;
    G.objs=G.objs.filter(o=>{if(o.k==='barrel'||o.warn){if(o.k==='barrel')leafBurst(laneX(o.lane),sy(o.d),4);return false}return true});
    if(b.hp<=0){
      b.dead=true;G.bossDefeated=true;G.clean=1;sfx.win();
      toast('The Smog Truck is purified! The road to Triglav is open!',3.4);
    }else if(bossPhase(b)!==b.lastPhase){b.lastPhase=bossPhase(b);toast(b.lastPhase===3?'The Smog Truck is ENRAGED!':'The Smog Truck is getting angry!',2.2)}
  }else floater(G.bx,BUS_Y-100,'Missed! Line up with the truck','#ffd166');
}
function throwVolley(b){
  const ph=bossPhase(b);let lanes=[];
  const wall=ph>=2&&Math.random()<(ph===3?.6:.4);
  if(wall){ // a smog wall: only a 2-lane gap is safe
    const g0=Math.floor(Math.random()*(LANES-1));b.gap=[g0,g0+1];
    for(let l=0;l<LANES;l++)if(l!==g0&&l!==g0+1)lanes.push(l);
  }else{
    b.gap=[];const n=ph===1?2:ph===2?3:4;
    while(lanes.length<n){const l=Math.floor(Math.random()*LANES);if(!lanes.includes(l))lanes.push(l)}
  }
  for(const l of lanes)G.objs.push({k:'warn',lane:l,d:G.d+780,v:0,hl:1,hw:1,alive:true,alpha:1,t:0,warn:true});
  b.volley=lanes;b.throwT=ph===3?.6:.8;b.shootT=ph===3?1.35:ph===2?1.8:2.3;
  sfx.warn&&sfx.warn();
}
function updateBoss(dt){
  const b=G.boss;
  b.t+=dt;b.flash=Math.max(0,b.flash-dt);b.hitT=Math.max(0,b.hitT-dt);
  if(b.enter<1){
    b.enter=Math.min(1,b.enter+dt/1.8);b.y=lerp(-170,165,smooth(b.enter));
    if(Math.random()<dt*20)puff(b.x+R(-30,30),b.y-60,'#3d4a2a',1);
    return;
  }
  b.y=165+Math.sin(b.t*2.2)*4;
  if(b.dead){
    b.deadT+=dt;
    if(b.deadT<1.7){
      if(Math.random()<dt*30){sparks(b.x+R(-34,34),b.y+R(-60,60),4,Math.random()<.5?'#ffd166':'#7be3ff');puff(b.x+R(-30,30),b.y+R(-50,50),Math.random()<.5?'#444a4f':'#e8fff4',2)}
      if(Math.random()<dt*14)leafBurst(b.x+R(-30,30),b.y+R(-40,40),3);
    }
    if(!b.boomed&&b.deadT>1.2){b.boomed=true;G.flash=.9;G.shake=16;sparks(b.x,b.y,60,'#ffd166');leafBurst(b.x,b.y,40);G.rings.push({t:0,eco:true},{t:-.1,eco:true},{t:-.2,eco:true});sfx.purify()}
    if(b.boomed&&Math.random()<dt*25)G.parts.push({k:'leaf',x:R(20,W-20),y:-10,vx:R(-30,30),vy:R(60,140),t:0,life:2.4,r:4+Math.random()*4,rot:Math.random()*6});
    if(b.deadT>4&&G.mode==='playing')finish('win');
    return;
  }
  const ph=bossPhase(b);
  b.stun=Math.max(0,b.stun-dt);
  b.retarget-=dt;if(b.retarget<=0){b.retarget=R(1,ph===3?1.5:2);b.target=Math.floor(Math.random()*LANES)}
  b.x+=(laneX(b.target)-b.x)*Math.min(1,dt*(ph===3?3.4:ph===2?2.6:2));
  if(!b.stun){
    b.shootT-=dt;
    if(b.shootT<=0&&b.throwT<=0)throwVolley(b);
    if(b.throwT>0){
      b.throwT-=dt;
      if(b.throwT<=0){
        for(const l of b.volley)addObj({k:'barrel',lane:l,d:G.d+560,v:0,hl:20,hw:22,dmg:18,born:TT,from:b.x});
        beep(140,.2,'square',.05);G.shake=Math.max(G.shake,4);
      }
    }
  }
  b.orbT-=dt;
  if(b.orbT<=0){b.orbT=2.2;if(G.charge<3&&!G.objs.some(o=>o.k==='orb'))powerup('orb',Math.floor(Math.random()*LANES),G.d+520)}
  // exhaust from the two smokestacks (green and black smog), more when angry
  if(Math.random()<dt*(10+ph*6)){
    const side=Math.random()<.5?-1:1;
    puff(b.x+side*30+R(-3,3),b.y-70,Math.random()<.5?'#2e3a22':(ph===3?'#b3422e':'#6e8a3a'),1);
  }
  if(b.hp<=3&&Math.random()<dt*8)sparks(b.x+R(-30,30),b.y+R(-60,60),2,'#ff9d4a');
}

function updateWorld(dt){
  const g=G;
  const rainA=RAIN_ZONES.some(z=>g.d>z[0]&&g.d<z[1])?1:0,fogA=FOG_ZONES.some(z=>g.d>z[0]&&g.d<z[1])?1:0;
  g.rain=lerp(g.rain,g.rainForce!=null?g.rainForce:rainA,Math.min(1,dt*1.2));
  g.fog=lerp(g.fog,g.fogForce!=null?g.fogForce:fogA,Math.min(1,dt*1.2));
  const tn=g.todOverride!=null?g.todOverride:smooth((prog()-.6)/.3)*.9;
  g.night=lerp(g.night,tn,Math.min(1,dt*.8));
  g.cleanShown=lerp(g.cleanShown,g.clean,Math.min(1,dt*2));
}
function update(dt0){
  const g=G,dt=dt0*g.slow;
  g.t+=dt;TT+=dt;
  g.honkCd=Math.max(0,g.honkCd-dt);g.crashCd=Math.max(0,g.crashCd-dt);g.flash=Math.max(0,g.flash-dt*1.5);g.shake=Math.max(0,g.shake-dt*30);
  if(g.shield>0)g.shield-=dt;
  if(g.boost){g.boost.t-=dt;if(g.boost.t<=0){g.boost=null;toast('Boost over.',1.2)}}
  updateWorld(dt);
  // throttle: Up = faster, Down = brake, nothing = cruise
  const vmax=g.battery<=0?V_LOW:V_MAX;g.limp=g.battery<=0;
  if(g.dock)runDock(dt);
  else{
    let tgt=V_CRUISE;if(input.up)tgt=vmax;else if(input.down)tgt=-REV_MAX;
    if(tgt>vmax)tgt=vmax;
    if(g.v<tgt)g.v=Math.min(tgt,g.v+(input.up?230:160)*dt);else g.v=Math.max(tgt,g.v-(input.down?520:130)*dt);
    if(g.limp&&g.v>V_LOW)g.v=Math.max(V_LOW,g.v-260*dt);
  }
  const sp=veff(),move=sp*dt;
  g.d+=move;
  // steering: hold left / right, the bus slides with a little momentum (slower on a wet road)
  const dir=(input.right?1:0)-(input.left?1:0);
  if(g.dock){g.bvx=0;g.bx+=(laneX(LANES-1)-g.bx)*Math.min(1,dt*8)}
  else{
    g.bvx+=dir*LAT_ACC*(g.rain>.3?.7:1)*dt;
    if(!dir)g.bvx*=Math.max(0,1-9*dt);
    g.bvx=clamp(g.bvx,-LAT_MAX,LAT_MAX);
    const lo=ROAD_L+BUS_HW+3,hi=ROAD_R-BUS_HW-3;
    g.bx+=g.bvx*dt;if(g.bx<lo){g.bx=lo;g.bvx=0}else if(g.bx>hi){g.bx=hi;g.bvx=0}
  }
  g.tilt=lerp(g.tilt,clamp(g.bvx/LAT_MAX*.13,-.16,.16),Math.min(1,dt*12));
  if(g.d<START-2200){g.d=START-2200;if(g.v<0)g.v=0}
  // battery + CO2
  if(!g.bossFight){
    g.battery=Math.max(0,g.battery-dt*(.22+Math.abs(sp)/V_MAX*.34)*(g.boost?1.5:1));
    if(move>0)g.busKg+=(kmAt(g.d)-kmAt(g.d-move))*BUS_KG;
  }
  let liveKg=0;for(const p of g.onboard)liveKg+=Math.max(0,kmAt(g.d)-p.boardKm)*CAR_KG;
  g.carKg=g.carDelivered+liveKg;
  if(!g.boss)g.clean=clamp((g.carKg-g.busKg)/CLEAN_TARGET,0,1);
  g.score+=Math.max(0,sp)*dt*.02;
  // objects
  for(const o of g.objs){
    if(!o.alive)continue;
    if(!o.warn)o.d+=o.v*dt;else{o.t+=dt;if(o.t>.9)o.alive=false}
    if(o.gas&&o.v===TRAFFIC_V)for(const z of g.events)if(z.done&&o.d>z.d-420&&o.d<z.d+z.len+600)o.alpha=Math.max(0,o.alpha-dt*2.2);
    if(o.gas&&Math.random()<dt*1.6&&o.d-g.d<900&&o.d-g.d>-300)puff(laneX(o.lane)+R(-4,4),sy(o.d)+(o.onc?-o.hl:o.hl),'#7f8488',1);
    if(o.gas&&o.v===TRAFFIC_V){
      o.cl=(o.cl==null?R(2,6):o.cl)-dt;
      if(o.cl<=0){o.cl=R(3,8);const t=Math.round(o.lane)+(Math.random()<.5?-1:1);
        if(o.tl==null&&t>=3&&t<=LANES-1&&!g.objs.some(q=>q!==o&&q.alive&&!q.pick&&!q.warn&&Math.abs(q.lane-t)<.9&&Math.abs(q.d-o.d)<170))o.tl=t}
      if(o.tl!=null){const dl=o.tl-o.lane,stp=1.5*dt;if(Math.abs(dl)<=stp){o.lane=o.tl;o.tl=null}else o.lane+=Math.sign(dl)*stp}
    }
    if(!o.warn&&(o.alpha<=0||o.d<g.d-900||o.d>g.d+2600))o.alive=false;
  }
  g.objs=g.objs.filter(o=>o.alive);
  if(!g.bossFight)updateSpawns(dt);
  updateEvents(dt);
  collide();
  if(g.boss)updateBoss(dt);
  // hints + missed stops
  for(let i=0;i<STOPS.length;i++){
    const s=STOPS[i];
    if(g.hint<i&&g.d>s.d-1250&&!g.visited.has(i)&&!g.bossFight){g.hint=i;toast(s.name+' bus stop ahead: drive into the green bay on the right, then press Space / Doors.',3.2)}
    if(!g.visited.has(i)&&!g.missed.has(i)&&g.d>s.d+260){g.missed.add(i);if(i===LAST)startBoss();else toast('You missed the stop in '+s.name+'. Those passengers will wait for the next bus.',2.8)}
  }
  if(g.battery<=0&&!g.warnedBatt){g.warnedBatt=true;toast('Battery empty! Grab leaves or ⚡ pickups, or stop at a bus bay.',2.8)}
  if(g.battery>15)g.warnedBatt=false;
  // particles (smoke and leaves stay on the ground, so they slide down the screen)
  for(const q of g.parts){q.t+=dt;q.x+=q.vx*dt;q.y+=q.vy*dt+(q.k==='walker'?0:sp*dt);if(q.k==='spark'){q.vx*=.96;q.vy*=.96}}
  g.parts=g.parts.filter(q=>q.t<q.life);
  for(const f of g.floaters){f.t-=dt;f.y-=28*dt}
  g.floaters=g.floaters.filter(f=>f.t>0);
  for(const r of g.rings)r.t+=dt;
  if(g.beam){g.beam.t+=dt;if(g.beam.t>.5)g.beam=null}
  g.rings=g.rings.filter(r=>r.t<.7);
  if(g.toast){g.toast.t-=dt;if(g.toast.t<=0)g.toast=null}
  if(g.boost&&Math.random()<dt*40)g.parts.push({k:'puff',x:g.bx+R(-10,10),y:BUS_Y+BUS_HL,vx:R(-20,20),vy:R(60,120),t:0,life:.3,r:4+Math.random()*4,col:g.boost.mult>=2?'#7be3ff':'#ffd166'});
  if(g.hull<35&&Math.random()<dt*10)puff(g.bx+R(-8,8),BUS_Y-BUS_HL+10,'#555',1);
  if(g.hull<=0)finish('wreck');
}

/* ================= finish ================= */
function stars(saved,delivered,crashes,animalHits,boss){
  if(saved>=130&&delivered>=24&&crashes<=4&&animalHits<=1&&boss)return 3;
  if(saved>=70&&delivered>=14&&crashes<=8)return 2;
  return 1;
}
function finish(reason){
  const g=G;if(g.mode==='end')return;
  g.mode='end';g.endReason=reason;clearInput();engineSet(0,false);
  const win=reason==='win',saved=g.carKg-g.busKg;
  const timeBonus=win?Math.max(0,Math.round((420-g.t)*2)):0;
  const total=Math.round(g.score)+Math.max(0,Math.round(saved*2))+timeBonus;
  const st=win?stars(saved,g.delivered,g.crashes,g.animalHits,g.bossDefeated):0;
  const isBest=total>best&&!g.cheats;
  if(isBest){best=total;try{localStorage.setItem('eco-bus-best-v3',String(best))}catch(e){}}
  $('end-tag').textContent=win?'ROUTE COMPLETE':'BREAKDOWN';
  $('end-title').textContent=win?'Boss defeated! You reached Triglav!':(g.bossFight?'The Smog Truck won this time!':'The bus broke down!');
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
  if(g.animalHits===0)badges.push('🦌 Wildlife protector: no animals hit');
  if(g.wild>0)badges.push('🌲 '+g.wild+' animal group'+(g.wild>1?'s':'')+' crossed safely');
  if(g.perfect>0)badges.push('🅿️ Perfect stops ×'+g.perfect);
  if(g.smashes>=5)badges.push('💥 Gas-car smasher ×'+g.smashes);
  if(g.maxSeats>=CAP)badges.push('🚌 Full house: every seat taken');
  if(g.leaves>=40)badges.push('🍃 Leaf collector: '+g.leaves+' leaves');
  if(g.honks>=3)badges.push('📢 Honked '+g.honks+' times');
  if(!badges.length)badges.push('Play again to earn badges!');
  for(const b of badges){const li=document.createElement('li');li.textContent=b;bl.append(li)}
  $('end-best').textContent=g.cheats?'Console used: this score is not saved.':isBest?'New best score!':'Best score: '+best.toLocaleString('en');
  $('game-end').hidden=false;$('game-again').focus({preventScroll:true});
  root.classList.remove('is-playing');
  if(win)sfx.win();else sfx.lose();
  if(live)live.textContent=(win?'Route complete. ':'The bus broke down. ')+'You scored '+total+' points and saved about '+saved.toFixed(0)+' kilograms of CO2.';
}

/* ================= drawing: scenery ================= */
let asphalt=null;
function makeAsphalt(){
  const c=document.createElement('canvas');c.width=ROAD_R-ROAD_L;c.height=256;const x=c.getContext('2d');
  x.fillStyle='#3b4147';x.fillRect(0,0,c.width,256);
  for(let i=0;i<900;i++){const v=rnd(i)*40;x.fillStyle='rgba('+Math.round(60+v)+','+Math.round(66+v)+','+Math.round(72+v)+','+(.25+rnd(i+9)*.25)+')';x.fillRect(rnd(i*3+1)*c.width,rnd(i*7+2)*256,1+rnd(i+5)*2,1+rnd(i+6)*2)}
  asphalt=c;
}
function kindAt(d){const s=Math.floor((d-START)/SEG);return BIO[clamp(s+1,0,BIO.length-1)]}
const seaAt=d=>clamp(1-(d-(START+SEG*1.15))/900,0,1);
const lakeAt=d=>Math.max(smooth(1-Math.abs(d-STOPS[7].d)/1500),smooth((d-(STOPS[8].d-1800))/900));
function waterEdge(d){const a=Math.max(seaAt(d),lakeAt(d));return a<=.01?0:a*(52+noise1(d/130)*34)}
function tree(x,y,r,pine,tone){
  ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(x+r*.35,y+r*.4,r,r*.85,0,0,6.283);ctx.fill();
  if(pine){
    for(let k=3;k>=0;k--){ctx.fillStyle=mix('#1f5a35','#3d8a52',(3-k)/3*.9+tone*.2);ctx.beginPath();ctx.arc(x,y,r*(.45+k*.18),0,6.283);ctx.fill()}
    ctx.fillStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.arc(x-r*.18,y-r*.2,r*.22,0,6.283);ctx.fill();
  }else{
    ctx.fillStyle=mix('#3f8a3a','#7bb34a',tone);ctx.beginPath();ctx.arc(x,y,r,0,6.283);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.14)';ctx.beginPath();ctx.arc(x-r*.28,y-r*.3,r*.5,0,6.283);ctx.fill();
    ctx.fillStyle='rgba(20,60,20,.18)';ctx.beginPath();ctx.arc(x+r*.3,y+r*.3,r*.55,0,6.283);ctx.fill();
  }
}
function house(x,y,w,h,roof,sd){
  ctx.fillStyle='rgba(0,0,0,.22)';rr(x-w/2+5,y-h/2+6,w,h,3);ctx.fill();
  ctx.fillStyle=roof;rr(x-w/2,y-h/2,w,h,3);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.16)';ctx.fillRect(x-w/2,y-h/2,w/2,h);
  ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(x-1,y-h/2,2,h);
  if(rnd(sd)<.4){ctx.fillStyle='#d9d4c4';ctx.fillRect(x+w/4,y-h/4,6,6)}
}
function rock(x,y,r){ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(x+3,y+4,r,r*.8,0,0,6.283);ctx.fill();ctx.fillStyle='#8c8a82';ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x-r*.3,y-r*.9);ctx.lineTo(x+r*.8,y-r*.5);ctx.lineTo(x+r,y+r*.3);ctx.lineTo(x,y+r*.9);ctx.closePath();ctx.fill();ctx.fillStyle='rgba(255,255,255,.22)';ctx.beginPath();ctx.moveTo(x-r*.3,y-r*.9);ctx.lineTo(x+r*.8,y-r*.5);ctx.lineTo(x,y);ctx.closePath();ctx.fill()}
function marginItem(kind,x,y,sd,left){
  const a=rnd(sd),b=rnd(sd+1),c=rnd(sd+2);
  switch(kind){
    case 'coast':if(left){if(a<.5)house(x,y,26+b*12,22+c*10,a<.25?'#c2410c':'#b4532a',sd);else tree(x,y,14,false,b)}else{if(a<.4)tree(x,y,13+b*5,false,b);else if(a<.7)house(x,y,24+b*14,22,'#c2552b',sd);else tree(x,y,10,true,b)}break;
    case 'karst':if(a<.4)rock(x,y,10+b*10);else if(a<.7)tree(x,y,10+b*5,true,b);else{ctx.strokeStyle='#6a8a3a';ctx.lineWidth=2;for(let k=0;k<4;k++){ctx.beginPath();ctx.moveTo(x-24,y-12+k*8);ctx.lineTo(x+24,y-12+k*8);ctx.stroke()}}break;
    case 'forest':tree(x,y,16+b*8,a<.7,b);if(c<.35)tree(x+(left?18:-18),y+22,11,true,a);break;
    case 'city':if(a<.7)house(x,y,32+b*30,26+c*22,a<.35?'#8a8f99':a<.55?'#b4532a':'#6f7a8a',sd);else tree(x,y,11,false,b);break;
    case 'meadow':if(a<.45){ctx.fillStyle=b<.5?'#d8c15a':'#b3d46a';ctx.fillRect(x-34,y-20,68,40);ctx.strokeStyle='rgba(60,90,20,.35)';ctx.lineWidth=1.5;for(let k=-3;k<=3;k++){ctx.beginPath();ctx.moveTo(x-34,y+k*6);ctx.lineTo(x+34,y+k*6);ctx.stroke()}}else if(a<.7)house(x,y,28,24,'#b4532a',sd);else tree(x,y,13,false,b);break;
    case 'lake':if(a<.6)tree(x,y,13+b*6,a<.3,b);else house(x,y,26,22,'#a3482b',sd);break;
    case 'alps':if(a<.55)tree(x,y,13+b*6,true,b);else if(a<.8)rock(x,y,12+b*10);else house(x,y,26,22,'#7a4a2a',sd);break;
  }
}
function nearStop(d,r){for(const s of STOPS)if(Math.abs(d-s.d)<r)return true;return false}
function drawGround(){
  const g=ctx.createLinearGradient(0,0,0,H);
  for(let i=0;i<=8;i++){const y=i*H/8,d=G.d+BUS_Y-y;g.addColorStop(i/8,mix(GROUND[kindAt(d-120)],GROUND[kindAt(d+120)],.5))}
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  const row=70,first=Math.floor((G.d-(H-BUS_Y)-100)/row),last=Math.ceil((G.d+BUS_Y+100)/row);
  // water on the left (sea until Koper, lake around Bled and Bohinj), anchored to the world
  const dMid=G.d+BUS_Y-H/2;
  if(seaAt(G.d+BUS_Y)>0||seaAt(G.d-200)>0||lakeAt(G.d+BUS_Y)>0||lakeAt(G.d-200)>0||lakeAt(dMid)>0||seaAt(dMid)>0){
    const lake=lakeAt(dMid)>seaAt(dMid);
    ctx.beginPath();ctx.moveTo(0,0);
    for(let y=0;y<=H;y+=14)ctx.lineTo(waterEdge(G.d+BUS_Y-y),y);
    ctx.lineTo(0,H);ctx.closePath();
    const wg=ctx.createLinearGradient(0,0,100,0);wg.addColorStop(0,lake?'#3c8fa3':'#2f86b3');wg.addColorStop(1,lake?'#62b4bf':'#58b4d6');
    ctx.fillStyle=wg;ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,.45)';ctx.lineWidth=2;ctx.beginPath();
    for(let y=0;y<=H;y+=14){const x=waterEdge(G.d+BUS_Y-y);y?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.28)';ctx.lineWidth=1.5;
    for(let i=0;i<8;i++){const wy=((i*113-G.d*.9+Math.sin(TT+i)*6)%H+H)%H,e=waterEdge(G.d+BUS_Y-wy);if(e>16){ctx.beginPath();ctx.arc(8+rnd(i)*(e-14),wy,5,3.4,6);ctx.stroke()}}
  }
  // roadside items
  for(let r=first;r<=last;r++){
    const d=r*row,y=sy(d)+row/2,kind=kindAt(d);
    for(let s=0;s<2;s++){
      const sd=r*31+s*977+5;
      if(rnd(sd+3)<.34)continue;
      const left=s===0;
      if(nearStop(d,left?170:190))continue;
      let x=left?10+rnd(sd+4)*(ROAD_L-40):ROAD_R+14+rnd(sd+4)*(ROAD_L-50);
      if(left){const e=waterEdge(d);if(e>8){if(e>ROAD_L-50)continue;x=Math.max(x,e+16)}}
      marginItem(kind,x,y+rnd(sd+6)*30-15,sd,left);
    }
  }
  // roadside billboards with e-waste facts
  const bi=Math.floor((G.d+300)/2900);
  for(let i=bi-1;i<=bi+1;i++){
    const d=i*2900+700;if(d<START-600||nearStop(d,1100))continue;
    const y=sy(d);if(y<-60||y>H+60)continue;
    drawBillboard(ROAD_R+6,y,BILLBOARDS[(i+G.billboardSeed+16)%BILLBOARDS.length]);
  }
}
function wrap(text,maxW){
  const words=text.split(' '),lines=[];let cur='';
  for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>maxW&&cur){lines.push(cur);cur=w}else cur=t}
  if(cur)lines.push(cur);return lines;
}
function drawBillboard(x,y,text){
  ctx.fillStyle='rgba(0,0,0,.25)';rr(x+4,y-26,86,56,6);ctx.fill();
  ctx.fillStyle='#fcf8f0';rr(x,y-30,86,56,6);ctx.fill();
  ctx.fillStyle='#2e4a38';ctx.fillRect(x,y-30,86,8);
  ctx.font='700 '+Math.round(10.5*TS)+'px Nunito,system-ui,sans-serif';ctx.textAlign='left';ctx.textBaseline='top';
  wrap(text,76).slice(0,3).forEach((l,i)=>ctx.fillText(l,x+5,y-19+i*12*TS));
}
function drawLandmark(i){
  const s=STOPS[i],y=sy(s.d);
  ctx.save();ctx.translate(0,y);
  if(i===0){
    house(36,-60,34,30,'#c2410c',1);house(70,10,28,24,'#b4532a',2);
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(18,-16,34,34);ctx.fillStyle='#e8d9bd';ctx.fillRect(14,-20,34,34);ctx.fillStyle='#c2410c';ctx.beginPath();ctx.moveTo(14,-20);ctx.lineTo(48,-20);ctx.lineTo(31,-3);ctx.closePath();ctx.fill();ctx.fillStyle='#9a3412';ctx.beginPath();ctx.moveTo(14,14);ctx.lineTo(48,14);ctx.lineTo(31,-3);ctx.closePath();ctx.fill();
  }else if(i===1){
    for(let c=0;c<3;c++){ctx.fillStyle='#d9a441';ctx.fillRect(6+c*30,-60+c*30,10,70);ctx.fillStyle='#7a8794';ctx.fillRect(2+c*30,-30+c*30,60,6)}
    ctx.fillStyle='#b8442c';ctx.fillRect(10,50,22,12);ctx.fillStyle='#2f6fb0';ctx.fillRect(36,50,22,12);ctx.fillStyle='#d4a017';ctx.fillRect(10,66,22,12);
  }else if(i===2){
    ctx.fillStyle='#8c8a82';ctx.beginPath();ctx.ellipse(46,0,52,64,0,0,6.283);ctx.fill();ctx.fillStyle='#2a2f2a';ctx.beginPath();ctx.ellipse(52,0,26,34,0,0,6.283);ctx.fill();ctx.fillStyle='rgba(255,255,255,.2)';ctx.beginPath();ctx.ellipse(34,-24,14,10,0,0,6.283);ctx.fill();
  }else if(i===3){
    ctx.fillStyle='#7f7a6e';ctx.beginPath();ctx.ellipse(40,-14,44,56,0,0,6.283);ctx.fill();ctx.fillStyle='#232823';ctx.beginPath();ctx.ellipse(46,-14,22,28,0,0,6.283);ctx.fill();
    ctx.fillStyle='#d4a017';ctx.fillRect(10,56,16,10);ctx.fillRect(28,56,16,10);ctx.fillRect(46,56,16,10);
  }else if(i===4){
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(14,-50,74,100);ctx.fillStyle='#d6c7a1';ctx.fillRect(8,-56,74,100);ctx.fillStyle='#b4532a';ctx.fillRect(8,-56,74,10);
    [[8,-56],[72,-56],[8,34],[72,34]].forEach(([a,b])=>{ctx.fillStyle='#e9dcba';ctx.fillRect(a-4,b-4,18,18);ctx.fillStyle='#b4532a';ctx.fillRect(a,b,10,10)});
    ctx.fillStyle='#6f7a8a';ctx.fillRect(30,-20,30,30);
  }else if(i===5){
    house(30,-50,40,30,'#b4532a',3);house(64,-10,34,30,'#c2410c',4);house(30,34,38,28,'#9a3412',5);ctx.fillStyle='#d6c7a1';ctx.fillRect(4,-12,34,6);
  }else if(i===6){
    rock(40,10,40);ctx.fillStyle='#e8d9bd';ctx.fillRect(26,-8,28,28);ctx.fillStyle='#c2410c';ctx.beginPath();ctx.moveTo(26,-8);ctx.lineTo(54,-8);ctx.lineTo(40,-26);ctx.closePath();ctx.fill();
  }else if(i===7){
    ctx.fillStyle='#6a9a4a';ctx.beginPath();ctx.ellipse(40,0,28,24,0,0,6.283);ctx.fill();ctx.fillStyle='#e8d9bd';ctx.fillRect(30,-8,20,18);ctx.fillStyle='#c2410c';ctx.beginPath();ctx.moveTo(28,-8);ctx.lineTo(52,-8);ctx.lineTo(40,-24);ctx.closePath();ctx.fill();
    ctx.fillStyle='#8b5a2b';rr(14,34,30,10,5);ctx.fill();
  }else{
    ctx.fillStyle='#7d8a8e';ctx.beginPath();ctx.moveTo(0,64);ctx.lineTo(46,-70);ctx.lineTo(96,64);ctx.closePath();ctx.fill();ctx.fillStyle='#f4f7f8';ctx.beginPath();ctx.moveTo(46,-70);ctx.lineTo(30,-22);ctx.lineTo(46,-34);ctx.lineTo(62,-18);ctx.closePath();ctx.fill();
  }
  ctx.restore();
}
function drawRoad(){
  ctx.fillStyle='#d8d2bf';ctx.fillRect(ROAD_L-8,0,ROAD_R-ROAD_L+16,H);
  const off=((G.d%256)+256)%256;
  for(let y=-256+off;y<H;y+=256)ctx.drawImage(asphalt,ROAD_L,y);
  ctx.fillStyle='#f4f1e4';ctx.fillRect(ROAD_L+3,0,3,H);ctx.fillRect(ROAD_R-6,0,3,H);
  if(G.boss&&!G.boss.dead){const so=((G.d*.6)%40+40)%40;for(let yy=-40+so;yy<H;yy+=40){ctx.fillStyle='#e8b84a';ctx.fillRect(ROAD_L-8,yy,8,20);ctx.fillRect(ROAD_R,yy,8,20);ctx.fillStyle='#1b1f22';ctx.fillRect(ROAD_L-8,yy+20,8,20);ctx.fillRect(ROAD_R,yy+20,8,20)}}
  ctx.fillStyle='rgba(244,241,228,.85)';
  const per=120,o2=((G.d%per)+per)%per;
  for(let l=1;l<LANES;l++){if(l===ONC){ctx.fillStyle='#e8b84a';ctx.fillRect(ROAD_L+l*LANE_W-5,0,3,H);ctx.fillRect(ROAD_L+l*LANE_W+2,0,3,H);ctx.fillStyle='rgba(244,241,228,.85)';continue}for(let y=-per+o2;y<H;y+=per)ctx.fillRect(ROAD_L+l*LANE_W-1.5,y,3,60)}
  for(const rd of RIVERS){
    const y=sy(rd);if(y<-130||y>H+130)continue;
    ctx.fillStyle='#4a9cc4';ctx.fillRect(0,y-45,W,90);
    ctx.fillStyle='rgba(255,255,255,.3)';for(let i=0;i<9;i++)ctx.fillRect((i*83+TT*18)%W,y-34+i%3*30,22,2);
    ctx.fillStyle='#7d8890';ctx.fillRect(ROAD_L-8,y-52,ROAD_R-ROAD_L+16,104);
    ctx.fillStyle='#3b4147';ctx.fillRect(ROAD_L,y-50,ROAD_R-ROAD_L,100);
    ctx.fillStyle='#c9d1d6';ctx.fillRect(ROAD_L-8,y-52,5,104);ctx.fillRect(ROAD_R+3,y-52,5,104);
    ctx.fillStyle='#f4f1e4';ctx.fillRect(ROAD_L+3,y-50,3,100);ctx.fillRect(ROAD_R-6,y-50,3,100);
    ctx.fillStyle='rgba(244,241,228,.85)';for(let l=1;l<LANES;l++)if(l!==ONC)for(let k=-50;k<50;k+=60)ctx.fillRect(ROAD_L+l*LANE_W-1.5,y+k,3,28);ctx.fillStyle='#e8b84a';ctx.fillRect(ROAD_L+ONC*LANE_W-5,y-50,3,100);ctx.fillRect(ROAD_L+ONC*LANE_W+2,y-50,3,100);
  }
  for(let i=0;i<STOPS.length;i++){
    const s=STOPS[i],y=sy(s.d);if(y<-300||y>H+300)continue;
    ctx.fillStyle='rgba(46,140,82,.5)';ctx.fillRect(ROAD_R-LANE_W+6,y-170,LANE_W-12,340);
    ctx.fillStyle='rgba(216,242,119,.9)';
    for(let k=-170;k<170;k+=26){ctx.fillRect(ROAD_R-LANE_W+6,y+k,3,14);ctx.fillRect(ROAD_R-9,y+k,3,14)}
    ctx.fillStyle='rgba(244,241,228,.9)';ctx.font='800 '+Math.round(22*TS)+'px Nunito,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.save();ctx.translate(laneX(LANES-1),y+110);ctx.rotate(-1.5708);ctx.fillText('BUS STOP',0,0);ctx.restore();
    ctx.fillStyle='#ffd166';ctx.fillRect(ROAD_R-LANE_W+6,y-3,LANE_W-12,5);
    ctx.fillStyle='#9ea6a8';rr(ROAD_R+4,y-110,44,220,8);ctx.fill();ctx.fillStyle='#b9c0c2';rr(ROAD_R+8,y-106,36,212,6);ctx.fill();
    ctx.fillStyle='#2e4a38';rr(ROAD_R+10,y-52,30,60,6);ctx.fill();ctx.fillStyle='#4f8a5a';rr(ROAD_R+13,y-49,24,54,4);ctx.fill();
    ctx.fillStyle='#2e4a38';ctx.fillRect(ROAD_R+34,y-76,3,20);
    ctx.fillStyle='#fcf8f0';rr(ROAD_R+8,y-96,62,22,6);ctx.fill();ctx.strokeStyle='#2e4a38';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='#2e4a38';ctx.font='800 '+Math.round(11*TS)+'px Nunito,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s.name,ROAD_R+39,y-85,56);
    const wn=G.waiting[i].length;
    for(let k=0;k<wn;k++){const px=ROAD_R+16+(k%3)*12,py=y+16+Math.floor(k/3)*14+Math.sin(TT*2+k)*1.2;ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(px+2,py+3,5,4,0,0,6.283);ctx.fill();ctx.fillStyle=G.waiting[i][k].shirt;ctx.beginPath();ctx.arc(px,py,5.5,0,6.283);ctx.fill();ctx.fillStyle='#e9c19a';ctx.beginPath();ctx.arc(px,py,2.8,0,6.283);ctx.fill()}
    drawLandmark(i);
  }
}
function drawRailCrossing(ev){
  const y=sy(ev.d);if(y<-120||y>H+120)return;
  const tr=ev.train;
  ctx.fillStyle='#6b5a46';ctx.fillRect(0,y-22,W,44);
  ctx.fillStyle='#5a4a3a';for(let x=0;x<W;x+=14)ctx.fillRect(x,y-20,6,40);
  ctx.fillStyle='#8c8c8c';ctx.fillRect(0,y-14,W,3);ctx.fillRect(0,y+11,W,3);
  ctx.fillStyle='#3b4147';ctx.fillRect(ROAD_L,y-22,ROAD_R-ROAD_L,44);ctx.fillStyle='#8c8c8c';ctx.fillRect(ROAD_L,y-14,ROAD_R-ROAD_L,3);ctx.fillRect(ROAD_L,y+11,ROAD_R-ROAD_L,3);
  const on=tr.lights&&Math.floor(TT*5)%2===0;
  for(const lx of[ROAD_L-14,ROAD_R+14]){ctx.fillStyle='#222';ctx.fillRect(lx-4,y-4,8,8);ctx.fillStyle=on?'#ff3b30':'#552';ctx.beginPath();ctx.arc(lx,y,3.4,0,6.283);ctx.fill();if(on){ctx.fillStyle='rgba(255,60,48,.3)';ctx.beginPath();ctx.arc(lx,y,13,0,6.283);ctx.fill()}}
  if(tr.lights){ctx.fillStyle='#fcf8f0';ctx.fillRect(ROAD_L,y-40,ROAD_R-ROAD_L,5);ctx.fillStyle='#d62828';for(let x=ROAD_L;x<ROAD_R;x+=24)ctx.fillRect(x,y-40,12,5)}
  if(tr.t>=1.1&&tr.t<9){
    const cars=5,cw=520/cars;
    for(let c=0;c<cars;c++){const cx=tr.x+c*cw;if(cx>W+10||cx+cw<-10)continue;ctx.fillStyle='rgba(0,0,0,.25)';ctx.fillRect(cx+3,y-15,cw-3,34);ctx.fillStyle=c===(tr.dir>0?cars-1:0)?'#d9d4c4':'#bb4430';rr(cx,y-18,cw-3,34,5);ctx.fill();ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(cx+4,y-14,cw-11,5);ctx.fillStyle='#2b3138';ctx.fillRect(cx+8,y-4,cw-19,10)}
  }
}
/* ================= drawing: vehicles + bus ================= */
function vehicle(x,y,hw,hl,col,type,o){
  o=o||{};
  ctx.save();ctx.translate(x,y);if(o.rot)ctx.rotate(o.rot);
  ctx.fillStyle='rgba(0,0,0,.26)';rr(-hw+4,-hl+6,hw*2,hl*2,hw*.5);ctx.fill();
  ctx.fillStyle=col;rr(-hw,-hl,hw*2,hl*2,hw*.45);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.17)';rr(-hw,-hl,hw,hl*2,hw*.45);ctx.fill();
  ctx.fillStyle='rgba(0,0,0,.18)';rr(-hw+2,hl-8,hw*2-4,6,2);ctx.fill();
  if(type==='truck'){ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(-hw+2,-hl+26,hw*2-4,hl*2-30);ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(-hw+4,-hl+30,hw-4,hl*2-38);ctx.fillStyle='#223';rr(-hw+3,-hl+5,hw*2-6,14,4);ctx.fill()}
  else if(type==='van'){ctx.fillStyle='#223';rr(-hw+3,-hl+6,hw*2-6,13,4);ctx.fill();ctx.fillStyle='rgba(0,0,0,.2)';ctx.fillRect(-hw+3,-hl+24,hw*2-6,hl*2-34)}
  else{ctx.fillStyle='#1d2630';rr(-hw+3,-hl*.42,hw*2-6,hl*.3,4);ctx.fill();rr(-hw+4,hl*.2,hw*2-8,hl*.26,3);ctx.fill();ctx.fillStyle='rgba(255,255,255,.2)';rr(-hw+5,-hl*.18,hw*2-10,hl*.36,5);ctx.fill()}
  if(!o.dead){ctx.fillStyle='#fff6c0';ctx.fillRect(-hw+3,-hl,5,3);ctx.fillRect(hw-8,-hl,5,3);ctx.fillStyle='#e0382d';ctx.fillRect(-hw+3,hl-3,6,3);ctx.fillRect(hw-9,hl-3,6,3)}
  ctx.restore();
}
function trefoil(x,y,r){ctx.beginPath();for(let k=0;k<3;k++){const a=k*2.094-1.5708;ctx.moveTo(x,y);ctx.arc(x+Math.cos(a)*r*.5,y+Math.sin(a)*r*.5,r*.5,0,6.283)}ctx.fill()}
function drawObj(o){
  const x=laneX(o.lane),y=sy(o.d);
  if(y<-130||y>H+130)return;
  ctx.globalAlpha=o.alpha;
  switch(o.k){
    case 'car':case 'van':case 'truck':
      vehicle(x,y,o.hw,o.hl,o.col,o.k,o.onc?{rot:Math.PI}:null);
      if(o.gas&&!o.onc){ctx.fillStyle='rgba(30,30,30,.55)';ctx.font='700 '+Math.round(9*TS)+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('GAS',x,y+2)}
      break;
    case 'wreck':
      vehicle(x,y,o.hw,o.hl,mix(o.col,'#222222',.45),'car',{rot:o.rot,dead:true});
      ctx.fillStyle='rgba(60,60,60,.5)';ctx.beginPath();ctx.arc(x+4,y-10-Math.sin(TT*3+o.d)*3,9+Math.sin(TT*2+o.d)*2,0,6.283);ctx.fill();break;
    case 'works':
      ctx.fillStyle='rgba(0,0,0,.2)';rr(x-30,y-9,64,22,4);ctx.fill();
      ctx.fillStyle='#fff';rr(x-32,y-12,64,22,4);ctx.fill();ctx.fillStyle='#f26a21';for(let k=-30;k<30;k+=16)ctx.fillRect(k+x,y-12,8,22);
      ctx.fillStyle='#ffcc00';ctx.beginPath();ctx.arc(x-26,y-12,4,0,6.283);ctx.fill();ctx.beginPath();ctx.arc(x+26,y-12,4,0,6.283);ctx.fill();break;
    case 'barrel':{
      let by=y,sc=1;
      if(o.born!=null){const t=clamp((TT-o.born)/.4,0,1);if(t<1&&G.boss){by=lerp(G.boss.y+60,y,t*t)-Math.sin(t*3.14)*50;sc=1+(1-t)*.45}}
      ctx.save();ctx.globalCompositeOperation='lighter';glow(x,by,44*sc,'150,230,60',.28+.1*Math.sin(TT*8+o.d));ctx.restore();
      ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(x+5,by+7,21*sc,17*sc,0,0,6.283);ctx.fill();
      ctx.save();ctx.translate(x,by);ctx.scale(sc,sc);ctx.rotate(TT*3+o.d);
      ctx.fillStyle='#4a5258';ctx.beginPath();ctx.arc(0,0,21,0,6.283);ctx.fill();
      ctx.strokeStyle='#8a979f';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,21,0,6.283);ctx.stroke();
      ctx.fillStyle='#2f3539';ctx.beginPath();ctx.arc(0,0,14,0,6.283);ctx.fill();
      ctx.fillStyle='#d8f277';trefoil(0,0,9);ctx.restore();break}
    case 'warn':{
      const x0=x-LANE_W/2+4,w=LANE_W-8,fl=Math.floor(o.t*10)%2?1:.55;
      ctx.globalAlpha=fl*.9;ctx.fillStyle='rgba(255,50,40,.2)';ctx.fillRect(x0,0,w,H);
      ctx.fillStyle='rgba(255,80,60,.55)';
      for(let yy=((TT*240)%70)-70;yy<H;yy+=70){ctx.beginPath();ctx.moveTo(x-18,yy);ctx.lineTo(x+18,yy);ctx.lineTo(x,yy+22);ctx.closePath();ctx.fill()}
      ctx.strokeStyle='rgba(255,70,50,.9)';ctx.lineWidth=2;ctx.strokeRect(x0,0,w,H);
      ctx.globalAlpha=1;ctx.fillStyle='#ff3b30';ctx.font='900 '+Math.round(28*TS)+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('!',x,G.boss?G.boss.y+104:300);break}
    case 'leaf':{
      const bob=Math.sin(TT*4+o.d)*2;ctx.fillStyle='rgba(0,0,0,.18)';ctx.beginPath();ctx.ellipse(x+3,y+5,9,6,0,0,6.283);ctx.fill();
      ctx.save();ctx.translate(x,y+bob);ctx.rotate(.6+Math.sin(TT*3+o.d)*.2);ctx.fillStyle='#8be04e';ctx.beginPath();ctx.ellipse(0,0,6,11,0,0,6.283);ctx.fill();ctx.strokeStyle='#2f7a2a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(0,9);ctx.stroke();ctx.restore();break}
    default:{
      const col={shield:'#7be3ff',boost15:'#ffd166',boost2:'#ff7a59',repair:'#2dd4a7',battery:'#d8f277',orb:'#7be3ff'}[o.k]||'#fff';
      const lab={shield:'🛡',boost15:'×1.5',boost2:'×2',repair:'+',battery:'⚡',orb:'✿'}[o.k]||'?';
      if(o.k==='orb'){ctx.save();ctx.globalCompositeOperation='lighter';glow(x,y,46,'123,227,255',.45+.15*Math.sin(TT*6));ctx.restore()}
      ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.arc(x+3,y+5,20,0,6.283);ctx.fill();
      ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,20+Math.sin(TT*6)*1.5,0,6.283);ctx.fill();
      ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,20,0,6.283);ctx.stroke();
      ctx.fillStyle='#17301f';ctx.font='800 '+Math.round(15*TS)+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lab,x,y+1);
    }
  }
  ctx.globalAlpha=1;
}
function drawAnimals(){
  for(const ev of G.events){
    if(!ev.pack)continue;
    if(ev.pack.started){
      for(const a of ev.pack.list){
        if(a.gone)continue;const y=sy(a.d);if(y<-40||y>H+40)continue;
        ctx.save();ctx.translate(a.x,y);ctx.rotate(a.dir>0?1.5708:-1.5708);
        const sz=a.kind==='deer'?1.15:a.kind==='sheep'?.9:.75,leg=Math.sin(a.fx*(a.hurry?20:11))*3;
        ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(3,5,11*sz,18*sz,0,0,6.283);ctx.fill();
        ctx.fillStyle=a.kind==='sheep'?'#f3efe6':a.kind==='fox'?'#d9722b':'#9a6a3a';ctx.beginPath();ctx.ellipse(0,0,8*sz,16*sz,0,0,6.283);ctx.fill();
        ctx.beginPath();ctx.arc(0,-17*sz,5.5*sz,0,6.283);ctx.fill();
        ctx.fillStyle='#222';ctx.fillRect(-7*sz+leg,-10*sz,2,6);ctx.fillRect(5*sz-leg,-10*sz,2,6);ctx.fillRect(-7*sz-leg,8*sz,2,6);ctx.fillRect(5*sz+leg,8*sz,2,6);
        if(a.kind==='deer'){ctx.strokeStyle='#5a3a1a';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-3,-21*sz);ctx.lineTo(-8,-28*sz);ctx.moveTo(3,-21*sz);ctx.lineTo(8,-28*sz);ctx.stroke()}
        if(a.kind==='fox'){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,17*sz,4,0,6.283);ctx.fill()}
        ctx.restore();
      }
    }else{
      const y=sy(ev.d+260);if(y>-40&&y<H+40){
        ctx.fillStyle='#fcf8f0';ctx.beginPath();ctx.moveTo(ROAD_R+34,y-20);ctx.lineTo(ROAD_R+58,y+18);ctx.lineTo(ROAD_R+10,y+18);ctx.closePath();ctx.fill();ctx.strokeStyle='#d62828';ctx.lineWidth=4;ctx.stroke();
        ctx.fillStyle='#222';ctx.font='700 '+Math.round(16*TS)+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(ev.t==='sheep'?'🐑':ev.t==='fox'?'🦊':'🦌',ROAD_R+34,y+5);
      }
    }
  }
}
function drawBus(){
  const x=G.bx,y=BUS_Y,hw=BUS_HW,hl=BUS_HL;
  const blink=G.crashCd>0&&Math.floor(TT*14)%2===0;
  ctx.save();ctx.translate(x,y);ctx.rotate(G.tilt);
  ctx.globalAlpha=blink?.55:1;
  ctx.fillStyle='rgba(0,0,0,.28)';rr(-hw+6,-hl+9,hw*2,hl*2,10);ctx.fill();
  ctx.fillStyle='rgba(0,0,0,.14)';rr(-hw+9,-hl+13,hw*2+2,hl*2+1,12);ctx.fill();
  ctx.fillStyle='#16191c';for(const wy of[-hl+16,hl-18]){ctx.fillRect(-hw-3,wy-8,5,16);ctx.fillRect(hw-2,wy-8,5,16)}
  const bg=ctx.createLinearGradient(-hw,0,hw,0);bg.addColorStop(0,'#3aa571');bg.addColorStop(.5,'#52c286');bg.addColorStop(1,'#2e8b5d');
  ctx.fillStyle=bg;rr(-hw,-hl,hw*2,hl*2,9);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=1.5;rr(-hw+1,-hl+1,hw*2-2,hl*2-2,8);ctx.stroke();
  ctx.fillStyle='#1b2b33';rr(-hw+3,-hl+4,hw*2-6,14,5);ctx.fill();ctx.fillStyle='rgba(160,220,255,.35)';rr(-hw+5,-hl+6,hw-6,4,2);ctx.fill();
  ctx.fillStyle='#24363f';rr(-hw+4,hl-13,hw*2-8,8,3);ctx.fill();
  ctx.fillStyle='#e9f6ee';rr(-hw+4,-hl+24,hw*2-8,hl*2-48,6);ctx.fill();
  ctx.fillStyle='#1f5f86';
  for(let k=0;k<3;k++){const py=-hl+28+k*29;rr(-hw+7,py,hw*2-14,25,3);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,py);ctx.lineTo(0,py+25);ctx.moveTo(-hw+7,py+12.5);ctx.lineTo(hw-7,py+12.5);ctx.stroke()}
  ctx.fillStyle='#fff6c0';ctx.fillRect(-hw+2,-hl-1,6,3);ctx.fillRect(hw-8,-hl-1,6,3);
  const braking=input.down||G.dock;ctx.fillStyle=G.v<-5?'#ffffff':braking?'#ff3b30':'#a02a2a';ctx.fillRect(-hw+2,hl-2,7,3);ctx.fillRect(hw-9,hl-2,7,3);
  if(braking){ctx.fillStyle='rgba(255,59,48,.35)';ctx.fillRect(-hw-2,hl,hw*2+4,8)}
  if(G.hull<45){ctx.strokeStyle='rgba(0,0,0,.55)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-hw+3,-hl+44);ctx.lineTo(-2,-hl+56);ctx.lineTo(6,-hl+50);ctx.moveTo(hw-4,hl-40);ctx.lineTo(4,hl-52);ctx.stroke()}
  ctx.restore();
  if(G.shield>0){ctx.strokeStyle='rgba(123,227,255,'+(.5+Math.sin(TT*8)*.2)+')';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y,hw+20,hl+14,0,0,6.283);ctx.stroke();ctx.fillStyle='rgba(123,227,255,.12)';ctx.fill()}
  if(G.boost){ctx.fillStyle=G.boost.mult>=2?'rgba(123,227,255,.18)':'rgba(255,209,102,.18)';ctx.beginPath();ctx.ellipse(x,y,hw+14,hl+10,0,0,6.283);ctx.fill()}
}
function drawParts(){
  for(const q of G.parts){
    const a=1-q.t/q.life;
    if(q.k==='puff'){ctx.globalAlpha=a*.5;ctx.fillStyle=q.col;ctx.beginPath();ctx.arc(q.x,q.y,q.r*(1+q.t*1.6),0,6.283);ctx.fill()}
    else if(q.k==='spark'){ctx.globalAlpha=a;ctx.fillStyle=q.col;ctx.beginPath();ctx.arc(q.x,q.y,q.r*a+.3,0,6.283);ctx.fill()}
    else if(q.k==='leaf'){ctx.globalAlpha=a;ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.rot+q.t*5);ctx.fillStyle='#8be04e';ctx.beginPath();ctx.ellipse(0,0,q.r*.6,q.r,0,0,6.283);ctx.fill();ctx.restore()}
    else if(q.k==='wreckfx'){ctx.globalAlpha=a;ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.t*9);ctx.fillStyle=q.col;ctx.fillRect(-14,-24,28,48);ctx.restore()}
    else if(q.k==='walker'){ctx.globalAlpha=a;ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.arc(q.x+2,q.y+3,5.5,0,6.283);ctx.fill();ctx.fillStyle=q.col;ctx.beginPath();ctx.arc(q.x,q.y,5.5,0,6.283);ctx.fill();ctx.fillStyle='#e9c19a';ctx.beginPath();ctx.arc(q.x,q.y,2.8,0,6.283);ctx.fill()}
  }
  ctx.globalAlpha=1;
  for(const r of G.rings){if(r.t<0)continue;ctx.strokeStyle=(r.eco?'rgba(123,227,255,':'rgba(255,209,102,')+(1-r.t/.7)+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(G.bx,BUS_Y-BUS_HL,10+r.t*260,-2.4,-.74);ctx.stroke()}
}
function glow(x,y,r,col,a){
  const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+col+','+a+')');g.addColorStop(1,'rgba('+col+',0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,6.283);ctx.fill();
}
function drawBossAtmos(){
  const b=G.boss;if(!b)return;
  const smog=b.dead?Math.max(0,1-b.deadT/2.4):.35+.65*b.hp/b.max;
  if(smog<.02)return;
  const ph=bossPhase(b);
  let g=ctx.createLinearGradient(0,0,0,H*.75);
  g.addColorStop(0,'rgba(50,16,64,'+(.6*smog)+')');g.addColorStop(.5,'rgba(70,90,30,'+(.22*smog)+')');g.addColorStop(1,'rgba(70,90,30,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  for(let i=0;i<10;i++){
    const x=((rnd(i)*W)+Math.sin(TT*.4+i)*40+W)%W,y=(((rnd(i+9)*H*1.4)+TT*55)%(H*1.4))-120,r=110+rnd(i+3)*90;
    glow(x,y,r,i%3?'120,150,60':'110,60,130',.16*smog);
  }
  if(ph===3&&!b.dead){
    const pulse=.5+.5*Math.sin(TT*6);
    g=ctx.createRadialGradient(W/2,H/2,H*.25,W/2,H/2,H*.75);g.addColorStop(0,'rgba(255,40,30,0)');g.addColorStop(1,'rgba(255,40,30,'+(.28*pulse)+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  }
}
function drawBossTruck(){
  const b=G.boss,ph=bossPhase(b);
  const x=b.x,y=b.y,hw=40,hl=80;
  // ground glow + enraged aura
  ctx.globalCompositeOperation='lighter';
  glow(x,y+10,130,ph===3?'255,60,40':'120,160,60',b.dead?.05:.28+.1*Math.sin(TT*5));
  ctx.globalCompositeOperation='source-over';
  ctx.save();ctx.translate(x,y);
  if(b.dead){const k=Math.min(1,b.deadT/1.3);ctx.globalAlpha=Math.max(0,1-Math.max(0,b.deadT-1)/.3);ctx.rotate(Math.sin(b.deadT*30)*.05*(1-k)+k*.5);ctx.scale(1-k*.25,1-k*.25)}
  if(b.stun>0)ctx.translate(Math.sin(TT*70)*3.5,0);
  // the truck faces the bus (front = down)
  ctx.fillStyle='rgba(0,0,0,.35)';rr(-hw+8,-hl+12,hw*2,hl*2,12);ctx.fill();
  ctx.fillStyle='#14171a';for(const wy of[-56,-8,40]){ctx.fillRect(-hw-5,wy,8,26);ctx.fillRect(hw-3,wy,8,26)}
  const bg=ctx.createLinearGradient(-hw,0,hw,0);bg.addColorStop(0,'#2b3136');bg.addColorStop(.5,'#4a535a');bg.addColorStop(1,'#262c31');
  ctx.fillStyle=bg;rr(-hw,-hl,hw*2,hl*2,12);ctx.fill();
  // hazard stripes along both sides
  ctx.save();rr(-hw,-hl,hw*2,hl*2,12);ctx.clip();
  for(let k=-hl;k<hl;k+=16){ctx.fillStyle='#e8b84a';ctx.beginPath();ctx.moveTo(-hw,k);ctx.lineTo(-hw+9,k-9);ctx.lineTo(-hw+9,k+1);ctx.lineTo(-hw,k+10);ctx.fill();ctx.beginPath();ctx.moveTo(hw,k);ctx.lineTo(hw-9,k-9);ctx.lineTo(hw-9,k+1);ctx.lineTo(hw,k+10);ctx.fill()}
  ctx.restore();
  // toxic tank (rear half)
  const tg=ctx.createLinearGradient(-hw+10,0,hw-10,0);tg.addColorStop(0,'#3d4a52');tg.addColorStop(.4,'#7d8c94');tg.addColorStop(1,'#34404a');
  ctx.fillStyle=tg;rr(-hw+10,-hl+8,hw*2-20,92,16);ctx.fill();
  ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=2;for(const ty of[-hl+30,-hl+56,-hl+82]){ctx.beginPath();ctx.moveTo(-hw+11,ty);ctx.lineTo(hw-11,ty);ctx.stroke()}
  // glowing biohazard-style leaf mark that spins
  ctx.save();ctx.translate(0,-hl+54);ctx.rotate(TT*(ph===3?2.4:1.1));
  ctx.globalCompositeOperation='lighter';glow(0,0,34,ph===3?'255,80,50':'160,230,70',.7);ctx.globalCompositeOperation='source-over';
  ctx.fillStyle=ph===3?'#ffb199':'#d8f277';trefoil(0,0,17);ctx.restore();
  // smokestacks
  for(const sx of[-30,30]){ctx.fillStyle='#1b1f22';ctx.beginPath();ctx.arc(sx,-hl+4,9,0,6.283);ctx.fill();ctx.fillStyle='#0a0c0d';ctx.beginPath();ctx.arc(sx,-hl+4,5.5,0,6.283);ctx.fill();ctx.strokeStyle='#6a737a';ctx.lineWidth=2;ctx.beginPath();ctx.arc(sx,-hl+4,9,0,6.283);ctx.stroke()}
  // cab (front)
  const cg=ctx.createLinearGradient(-hw,0,hw,0);cg.addColorStop(0,'#6b241c');cg.addColorStop(.5,'#a5392c');cg.addColorStop(1,'#5e1f18');
  ctx.fillStyle=cg;rr(-hw+3,22,hw*2-6,hl-22-2,14);ctx.fill();
  // angry windscreen with glowing eyes
  ctx.fillStyle='#10161a';rr(-hw+9,34,hw*2-18,22,6);ctx.fill();
  const ec=ph===3?'#ff3b30':'#ffd166',blink=b.stun>0?.3:1;
  ctx.save();ctx.globalCompositeOperation='lighter';glow(-17,45,18,ph===3?'255,60,40':'255,200,60',.7*blink);glow(17,45,18,ph===3?'255,60,40':'255,200,60',.7*blink);ctx.restore();
  ctx.fillStyle=ec;
  ctx.beginPath();ctx.moveTo(-27,39);ctx.lineTo(-8,43);ctx.lineTo(-10,51);ctx.lineTo(-25,50);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.moveTo(27,39);ctx.lineTo(8,43);ctx.lineTo(10,51);ctx.lineTo(25,50);ctx.closePath();ctx.fill();
  ctx.fillStyle='#10161a';ctx.beginPath();ctx.arc(-16,47,3.3,0,6.283);ctx.fill();ctx.beginPath();ctx.arc(16,47,3.3,0,6.283);ctx.fill();
  // grille with teeth
  ctx.fillStyle='#16191c';rr(-hw+8,hl-24,hw*2-16,16,4);ctx.fill();
  ctx.fillStyle='#e8e4d8';for(let k=-26;k<=26;k+=9){ctx.beginPath();ctx.moveTo(k-4,hl-24);ctx.lineTo(k+4,hl-24);ctx.lineTo(k,hl-14);ctx.closePath();ctx.fill()}
  // headlights
  ctx.save();ctx.globalCompositeOperation='lighter';glow(-27,hl-6,16,'255,240,170',.85);glow(27,hl-6,16,'255,240,170',.85);ctx.restore();
  ctx.fillStyle='#fff6c0';ctx.beginPath();ctx.arc(-27,hl-6,4.5,0,6.283);ctx.fill();ctx.beginPath();ctx.arc(27,hl-6,4.5,0,6.283);ctx.fill();
  // damage
  if(b.hp<=4){ctx.strokeStyle='rgba(0,0,0,.6)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-30,-30);ctx.lineTo(-14,-12);ctx.lineTo(-22,6);ctx.stroke()}
  if(b.hp<=2){ctx.beginPath();ctx.moveTo(24,-60);ctx.lineTo(10,-38);ctx.lineTo(20,-20);ctx.stroke()}
  if(b.flash>0){ctx.fillStyle='rgba(255,255,255,'+Math.min(1,b.flash*3.5)+')';rr(-hw,-hl,hw*2,hl*2,12);ctx.fill()}
  ctx.restore();
}
function drawBossHud(){
  const b=G.boss;if(!b)return;
  const ph=bossPhase(b);
  // name plate + segmented health
  if(!b.dead){
    const pw=268,px=(W-pw)/2,py=44,a=smooth(b.enter);
    ctx.globalAlpha=a;
    ctx.fillStyle='rgba(10,16,12,.78)';rr(px,py,pw,44,14);ctx.fill();
    ctx.strokeStyle=ph===3?'rgba(255,90,70,.9)':'rgba(216,242,119,.55)';ctx.lineWidth=2;rr(px,py,pw,44,14);ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='800 '+Math.round(13*TS)+'px Nunito,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
    ctx.fillText('☠ SMOG TRUCK',px+12,py+12);
    ctx.textAlign='right';ctx.fillStyle=ph===3?'#ff8a73':ph===2?'#ffd166':'#d8f277';ctx.fillText(ph===3?'ENRAGED':ph===2?'ANGRY':'PHASE 1',px+pw-12,py+12);
    const seg=(pw-24-(b.max-1)*4)/b.max;
    for(let i=0;i<b.max;i++){
      const sx=px+12+i*(seg+4);
      ctx.fillStyle='rgba(255,255,255,.14)';rr(sx,py+25,seg,10,3);ctx.fill();
      if(i<b.hp){ctx.fillStyle=ph===3?'#ff5a4a':ph===2?'#ffb347':'#8be04e';rr(sx,py+25,seg,10,3);ctx.fill();if(i===b.hp-1&&b.hitT>0){ctx.fillStyle='rgba(255,255,255,'+b.hitT*2+')';rr(sx,py+25,seg,10,3);ctx.fill()}}
    }
    ctx.globalAlpha=1;
  }
  // eco charges
  for(let i=0;i<3;i++){
    const cx=34+i*40,cy=H-40,on=i<G.charge;
    ctx.fillStyle='rgba(10,16,12,.7)';ctx.beginPath();ctx.arc(cx,cy,17,0,6.283);ctx.fill();
    ctx.strokeStyle=on?'#7be3ff':'rgba(255,255,255,.25)';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(cx,cy,17,0,6.283);ctx.stroke();
    if(on){ctx.save();ctx.globalCompositeOperation='lighter';glow(cx,cy,22,'123,227,255',.5+.2*Math.sin(TT*6+i));ctx.restore();ctx.fillStyle='#7be3ff';ctx.font='800 '+Math.round(16*TS)+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('✿',cx,cy+1)}
  }
  ctx.fillStyle='rgba(255,255,255,.85)';ctx.font='700 '+Math.round(11*TS)+'px Nunito,sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.fillText(G.charge?'Honk (H / 📢) to fire an eco wave':'Collect ✿ eco charges',152,H-40);
  // aim assist
  if(!b.dead&&b.enter>=1&&G.charge>0&&Math.abs(b.x-G.bx)<54){
    const pulse=.6+.4*Math.sin(TT*10);
    ctx.save();ctx.strokeStyle='rgba(123,227,255,'+(.55*pulse)+')';ctx.lineWidth=3;ctx.setLineDash([10,10]);ctx.lineDashOffset=-TT*80;
    ctx.beginPath();ctx.moveTo(G.bx,BUS_Y-BUS_HL-8);ctx.lineTo(b.x,b.y+90);ctx.stroke();ctx.restore();
    ctx.strokeStyle='rgba(123,227,255,'+pulse+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(b.x,b.y,58+pulse*4,0,6.283);ctx.stroke();
    ctx.fillStyle='#7be3ff';ctx.font='900 '+Math.round(16*TS)+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('LOCKED: HONK!',G.bx,BUS_Y-BUS_HL-30);
  }
  // beam
  if(G.beam){
    const m=G.beam,k=m.t/.45;
    if(k<1){
      const top=m.hit?b.y+90:40,w=(1-k)*46+6;
      const bg=ctx.createLinearGradient(0,BUS_Y,0,top);bg.addColorStop(0,'rgba(123,227,255,.9)');bg.addColorStop(1,'rgba(216,242,119,.5)');
      ctx.save();ctx.globalCompositeOperation='lighter';ctx.fillStyle=bg;ctx.fillRect(m.x-w/2,top,w,BUS_Y-BUS_HL-top);
      glow(m.x,BUS_Y-BUS_HL,50*(1-k)+10,'160,240,255',.8);ctx.restore();
    }
  }
  // entrance banner
  if(b.t<3){
    const t=b.t,a=t<.4?t/.4:t>2.2?Math.max(0,1-(t-2.2)/.8):1;
    ctx.globalAlpha=a;
    const f=Math.floor(TT*6)%2;
    for(const yy of[96,H-120]){ctx.fillStyle=f?'#e8b84a':'#1b1f22';for(let x=-40;x<W+40;x+=40){ctx.beginPath();ctx.moveTo(x+(TT*60%40),yy);ctx.lineTo(x+20+(TT*60%40),yy);ctx.lineTo(x+(TT*60%40)-8,yy+16);ctx.lineTo(x-20+(TT*60%40),yy+16);ctx.closePath();ctx.fill()}}
    ctx.textAlign='center';ctx.textBaseline='middle';
    const sc=1+.06*Math.sin(TT*10);
    ctx.save();ctx.translate(W/2,H*.4);ctx.scale(sc,sc);
    ctx.font='900 '+Math.round(26*TS)+'px Nunito,sans-serif';ctx.fillStyle='#ffd166';ctx.strokeStyle='rgba(0,0,0,.8)';ctx.lineWidth=6;ctx.strokeText('⚠ BOSS FIGHT ⚠',0,-34);ctx.fillText('⚠ BOSS FIGHT ⚠',0,-34);
    ctx.font='900 '+Math.round(46*TS)+'px Lora,Nunito,serif';ctx.fillStyle='#ff6a4a';ctx.lineWidth=8;ctx.strokeText('SMOG TRUCK',0,18);ctx.fillText('SMOG TRUCK',0,18);
    ctx.restore();ctx.globalAlpha=1;
  }
  // victory banner
  if(b.dead&&b.deadT>1.2){
    const a=Math.min(1,(b.deadT-1.2)/.5),sc=1+Math.max(0,.4-(b.deadT-1.2))*1.5;
    ctx.globalAlpha=a;ctx.save();ctx.translate(W/2,H*.38);ctx.scale(sc,sc);ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='900 '+Math.round(40*TS)+'px Lora,Nunito,serif';ctx.fillStyle='#d8f277';ctx.strokeStyle='rgba(10,40,20,.85)';ctx.lineWidth=8;ctx.strokeText('PURIFIED!',0,0);ctx.fillText('PURIFIED!',0,0);
    ctx.font='800 '+Math.round(15*TS)+'px Nunito,sans-serif';ctx.fillStyle='#fff';ctx.lineWidth=4;ctx.strokeText('The air over Triglav is clear again 🌿',0,38);ctx.fillText('The air over Triglav is clear again 🌿',0,38);
    ctx.restore();ctx.globalAlpha=1;
  }
}
/* ================= drawing: light + weather + HUD ================= */
function drawNight(){
  if(G.night<.04)return;
  ctx.fillStyle='rgba(8,14,36,'+(G.night*.6)+')';ctx.fillRect(0,0,W,H);
  ctx.globalCompositeOperation='lighter';
  const g=ctx.createLinearGradient(0,BUS_Y-BUS_HL,0,BUS_Y-BUS_HL-330);g.addColorStop(0,'rgba(255,240,170,'+(G.night*.5)+')');g.addColorStop(1,'rgba(255,240,170,0)');
  ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(G.bx-18,BUS_Y-BUS_HL);ctx.lineTo(G.bx-70,BUS_Y-BUS_HL-330);ctx.lineTo(G.bx+70,BUS_Y-BUS_HL-330);ctx.lineTo(G.bx+18,BUS_Y-BUS_HL);ctx.closePath();ctx.fill();
  ctx.globalCompositeOperation='source-over';
}
function drawRain(){
  if(G.rain<.05)return;
  ctx.fillStyle='rgba(40,60,80,'+(G.rain*.18)+')';ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='rgba(200,225,255,'+(G.rain*.5)+')';ctx.lineWidth=1.2;ctx.beginPath();
  for(let i=0;i<70;i++){const x=(rnd(i)*W+TT*60)%W,y=(rnd(i+50)*H+TT*900+i*33)%H;ctx.moveTo(x,y);ctx.lineTo(x-4,y+14)}
  ctx.stroke();
}
function drawFog(){
  if(G.fog<.05)return;
  const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(225,232,236,'+(G.fog*.92)+')');g.addColorStop(.55,'rgba(225,232,236,'+(G.fog*.5)+')');g.addColorStop(1,'rgba(225,232,236,'+(G.fog*.06)+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
}
function drawSmog(){
  const a=(1-G.cleanShown)*.16;
  if(a<.01)return;
  ctx.fillStyle='rgba(150,130,70,'+a+')';ctx.fillRect(0,0,W,H);
}
function drawSpeedLines(){
  if(!G.boost)return;
  ctx.strokeStyle='rgba(255,255,255,.35)';ctx.lineWidth=2;ctx.beginPath();
  for(let i=0;i<16;i++){const x=rnd(i*7)*W,y=(rnd(i+3)*H+TT*1400*G.boost.mult)%H;ctx.moveTo(x,y);ctx.lineTo(x,y+30+rnd(i)*40)}
  ctx.stroke();
}
function drawHud(){
  const p=clamp((G.d-STOPS[0].d)/(STOPS[LAST].d-STOPS[0].d),0,1);
  ctx.fillStyle='rgba(8,24,18,.55)';rr(8,8,W-16,26,13);ctx.fill();
  ctx.fillStyle='rgba(255,255,255,.18)';rr(18,19,W-36,4,2);ctx.fill();
  ctx.fillStyle='#d8f277';rr(18,19,(W-36)*p,4,2);ctx.fill();
  for(let i=0;i<STOPS.length;i++){ctx.fillStyle=G.visited.has(i)?'#d8f277':'#fff';ctx.beginPath();ctx.arc(18+(W-36)*i/LAST,21,3.2,0,6.283);ctx.fill()}
  ctx.font='700 14px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🚌',18+(W-36)*p,21);
  let y=(G.boss?72:44);
  const chip=(txt,col)=>{ctx.font='800 '+Math.round(12*TS)+'px Nunito,sans-serif';const w=ctx.measureText(txt).width+16;ctx.fillStyle='rgba(8,24,18,.6)';rr(10,y,w,22*TS,11*TS);ctx.fill();ctx.fillStyle=col;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(txt,18,y+11*TS);y+=26*TS};
  if(G.boost)chip('⚡ ×'+G.boost.mult+' BOOST '+Math.ceil(G.boost.t)+'s','#ffd166');
  if(G.shield>0)chip('🛡 Shield '+Math.ceil(G.shield)+'s','#7be3ff');
  if(G.limp)chip('🔋 Battery empty!','#ff7a59');
  if(G.god)chip('GOD MODE','#ff7ae6');
  if(G.slow!==1)chip('SLOW-MO ×'+G.slow,'#7be3ff');
  if(G.toast){
    const t=G.toast;ctx.font='700 '+Math.round(14*TS)+'px Nunito,sans-serif';
    const lines=wrap(t.text,W-76),h=lines.length*18*TS+14;
    ctx.globalAlpha=clamp(t.t*3,0,1);ctx.fillStyle='rgba(8,24,18,.82)';rr(24,H-64-h,W-48,h,12);ctx.fill();
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='top';lines.forEach((l,i)=>ctx.fillText(l,W/2,H-64-h+7+i*18*TS));ctx.globalAlpha=1;
  }
  for(const f of G.floaters){ctx.globalAlpha=clamp(f.t*2,0,1);ctx.font='800 '+Math.round(14*TS)+'px Nunito,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='rgba(0,0,0,.5)';ctx.fillText(f.text,f.x+1,f.y+1);ctx.fillStyle=f.color;ctx.fillText(f.text,f.x,f.y)}
  ctx.globalAlpha=1;
}
function noteError(e){if(!errNoted){errNoted=true;try{console.error('Eco Bus render error',e)}catch(x){}}}
function safe(fn,a){try{fn(a)}catch(e){noteError(e)}}
function render(){
  ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  ctx.save();
  if(G.shake>0)ctx.translate(R(-G.shake,G.shake)*.5,R(-G.shake,G.shake)*.5);
  safe(drawGround);safe(drawRoad);
  for(const ev of G.events)if(ev.train)safe(drawRailCrossing,ev);
  for(const o of G.objs)if(o.warn)safe(drawObj,o);
  safe(drawAnimals);
  for(const o of G.objs)if(o.pick)safe(drawObj,o);
  const veh=G.objs.filter(o=>!o.pick&&!o.warn).sort((a,b)=>b.d-a.d);
  for(const o of veh)safe(drawObj,o);
  safe(drawBus);safe(drawParts);
  safe(drawSmog);safe(drawNight);safe(drawRain);safe(drawFog);safe(drawSpeedLines);
  if(G.boss){safe(drawBossAtmos);safe(drawBossTruck)}
  ctx.restore();
  if(G.flash>0){ctx.fillStyle='rgba(255,255,255,'+G.flash*.45+')';ctx.fillRect(0,0,W,H)}
  safe(drawHud);
  if(G.boss)safe(drawBossHud);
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
  stopChips=STOPS.map(s=>{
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
  setText(el.speed,(g.v<-1?'R ':'')+Math.round(Math.abs(veff())/SPEED_K));
  const b=Math.round(g.battery);
  setText(el.batt,b+'%');el.battBar.style.width=b+'%';el.battBar.parentElement.dataset.low=b<25?'1':'0';
  const h=Math.round(g.hull);
  setText(el.hull,h+'%');el.hullBar.style.width=h+'%';el.hullBar.parentElement.dataset.low=h<30?'1':'0';
  setText(el.seats,g.onboard.length+' / '+CAP);
  setText(el.time,fmtTime(g.t));
  setText(el.score,Math.round(g.score).toLocaleString('en'));
  setText(el.road,g.rain>.25?'Wet 🌧️':g.fog>.25?'Fog 🌫️':g.night>.5?'Night 🌙':'Dry');
  const saved=g.carKg-g.busKg;
  setText(el.car,g.carKg.toFixed(1));setText(el.bus,g.busKg.toFixed(1));
  setText(el.saved,(saved>=0?'':'−')+Math.abs(saved).toFixed(1));el.saved.dataset.neg=saved<0?'1':'0';
  const mx=Math.max(g.carKg,g.busKg,1);
  el.carBar.style.width=(g.carKg/mx*100)+'%';el.busBar.style.width=(g.busKg/mx*100)+'%';
  setText(el.co2chip,(saved>=0?'':'−')+Math.abs(saved).toFixed(1)+' kg');
  setText(el.pct,g.carKg>0.5?Math.round(saved/g.carKg*100)+'%':'–');
  setText(el.clean,Math.round(g.cleanShown*100)+'%');el.cleanBar.style.width=(g.cleanShown*100)+'%';
  let ni=STOPS.findIndex((s,i)=>s.d>g.d-260&&!g.visited.has(i)&&!g.missed.has(i));
  if(ni<0)ni=LAST;
  const km=Math.max(0,kmAt(STOPS[ni].d)-kmAt(g.d));
  setText(el.next,g.boss?(g.boss.dead?'Smog Truck purified!':'BOSS: Smog Truck ('+g.boss.hp+' left)'):STOPS[ni].name+' · '+km.toFixed(1)+' km');
  root.dataset.dist=String(Math.round(STOPS[ni].d-g.d));root.dataset.mode=g.mode;
  const pct=(clamp((g.d-STOPS[0].d)/(STOPS[LAST].d-STOPS[0].d),0,1)*100).toFixed(1)+'%';
  el.prog.style.setProperty('--p',pct);root.style.setProperty('--p',pct);
  const near=nearestStop();
  stopChips.forEach((c,i)=>{
    c.li.classList.toggle('done',g.visited.has(i));c.li.classList.toggle('next',i===ni);
    c.w.textContent=i===LAST?'end of line':(g.visited.has(i)?'visited':(g.waiting[i].length?g.waiting[i].length+' waiting':'nobody waiting'));
  });
  const showIdx=near.d<900?near.i:ni;
  setText(el.fact,STOPS[showIdx].name+': '+STOPS[showIdx].fact);
  const counts={};for(const p of g.onboard)counts[p.dest]=(counts[p.dest]||0)+1;
  const parts=Object.keys(counts).map(k=>counts[k]+' → '+STOPS[k].name);
  setText(el.board,'On board: '+(parts.length?parts.join(', '):'nobody yet')+(near.d<400&&near.i<LAST&&!g.visited.has(near.i)?'  |  Waiting at '+STOPS[near.i].name+': '+g.waiting[near.i].length:''));
}

/* ================= loop ================= */
const PERF={n:0,sum:0,upd:0};
function frame(ts){
  const dt=Math.min(0.05,(ts-lastT)/1000||0);lastT=ts;
  if(visible&&G){
    const t0=DEBUG?performance.now():0;
    if(G.mode==='playing'){update(dt);engineSet(Math.abs(veff()),true)}
    else if(G.mode==='intro'||G.mode==='end'){G.d+=250*dt;TT+=dt;if(G.d>STOPS[3].d)G.d=START-1500;G.bx=laneX(4)}
    const t1=DEBUG?performance.now():0;
    render();
    if(DEBUG){PERF.n++;PERF.upd+=t1-t0;PERF.sum+=performance.now()-t1}
    hudTimer-=dt;if(hudTimer<=0){hudTimer=.1;updateHud()}
  }
  requestAnimationFrame(frame);
}

/* ================= console ================= */
const consoleBox=$('game-console'),consoleLog=$('console-log'),consoleInput=$('console-input'),consoleBtn=$('game-console-btn');
let consolePaused=false;
function consolePrint(msg,cls){
  const d=document.createElement('div');d.textContent=msg;if(cls)d.className=cls;
  consoleLog.append(d);while(consoleLog.children.length>8)consoleLog.firstChild.remove();
  consoleLog.scrollTop=consoleLog.scrollHeight;
}
function openConsole(prefill){
  if(!consoleBox.hidden){consoleInput.focus();return}
  consoleBox.hidden=false;consoleBtn.setAttribute('aria-expanded','true');
  if(G.mode==='playing'){pauseGame(true);consolePaused=true}
  consoleInput.value=prefill||'';consoleInput.focus();
}
function closeConsole(){
  if(consoleBox.hidden)return;
  consoleBox.hidden=true;consoleBtn.setAttribute('aria-expanded','false');consoleInput.blur();
  if(consolePaused){consolePaused=false;if(G.mode==='paused'&&$('game-pause').hidden)resumeGame()}
}
function ensurePlaying(){
  if(G.mode==='intro'||G.mode==='end')startGame();
  else if(G.mode==='paused'){consolePaused=false;resumeGame()}
}
function jumpToBoss(){
  consolePaused=false;consoleBox.hidden=true;consoleBtn.setAttribute('aria-expanded','false');
  ensurePlaying();
  const g=G;g.cheats=true;
  g.onboard.length=0;g.objs.length=0;g.parts.length=0;g.floaters.length=0;g.hull=100;g.battery=100;g.dock=null;g.v=V_CRUISE;g.bx=laneX(4);g.bvx=0;
  for(let i=0;i<STOPS.length;i++)g.visited.add(i);
  g.d=STOPS[LAST].d+700;g.spawnD=g.d+99999;g.bossFight=false;g.boss=null;
  startBoss();
  consolePrint('Boss fight started. Good luck!','ok');updateHud();
}
const HELP=[
 '/boss             jump to the boss fight',
 '/kill             destroy every gas car ahead',
 '/boost 1.5 | 2 [seconds]   speed boost  ·  /boost off',
 '/shield  /heal  /battery  /fill   free help',
 '/god              toggle invincibility',
 '/goto <1-9 | name>   teleport to a stop (e.g. /goto bled)',
 '/passengers [n]   fill the bus  ·  /clear   remove obstacles',
 '/rain  /fog  /dry    weather  ·  /night  /day    time',
 '/slowmo [0.3-1]   slower time  ·  /score <n>'
];
function runConsole(raw){
  const text=raw.trim();if(!text)return;
  consolePrint('> '+text,'cmd');
  const parts=text.toLowerCase().replace(/^\//,'').split(/\s+/),cmd=parts[0],arg=parts[1],arg2=parts[2];
  const g=G,cheat=()=>{G.cheats=true};
  switch(cmd){
    case '':case 'help':case '?':HELP.forEach(l=>consolePrint(l));break;
    case 'boss':jumpToBoss();break;
    case 'kill':case 'killall':{ensurePlaying();G.cheats=true;const n=killGasCars();consolePrint(n?'Destroyed '+n+' gas car'+(n>1?'s':'')+'! 💥':'No gas cars ahead.','ok');break}
    case 'boost':case 'speed':case 'nitro':{
      if(arg==='off'||arg==='0'||arg==='stop'){G.boost=null;consolePrint('Boost off.','ok');break}
      const m=parseFloat(arg),mult=arg?(m>=2?2:(m>1?1.5:NaN)):1.5;
      if(!isFinite(mult)){consolePrint('Use /boost 1.5, /boost 2 or /boost off','err');break}
      ensurePlaying();cheat();setBoost(mult,clamp(parseFloat(arg2)||8,1,60));consolePrint('Boost ×'+mult+' on!','ok');break}
    case 'shield':ensurePlaying();cheat();G.shield=30;consolePrint('Shield on (30 s).','ok');break;
    case 'heal':case 'repair':cheat();G.hull=100;consolePrint('Hull repaired.','ok');break;
    case 'battery':case 'charge':case 'fill':cheat();G.battery=100;if(cmd==='fill')G.hull=100;consolePrint(cmd==='fill'?'Battery and hull full.':'Battery full.','ok');break;
    case 'god':cheat();G.god=!G.god;consolePrint('God mode '+(G.god?'on':'off')+'.','ok');break;
    case 'clear':ensurePlaying();cheat();G.objs=G.objs.filter(o=>o.pick);for(const ev of G.events)if(ev.train){ev.train.lights=false;ev.train.t=9}consolePrint('Road cleared.','ok');break;
    case 'passengers':case 'fillbus':{cheat();const n=clamp(parseInt(arg,10)||CAP,0,CAP),near=nearestStop();G.onboard.length=0;for(let i=0;i<n;i++)G.onboard.push(makePassenger(Math.min(LAST,near.i+1+Math.floor(Math.random()*3)),kmAt(G.d)));G.maxSeats=Math.max(G.maxSeats,n);consolePrint(n+' passengers on board.','ok');break}
    case 'goto':case 'tp':{
      let i=parseInt(arg,10)-1;
      if(!(i>=0&&i<STOPS.length)){const q=parts.slice(1).join(' ');i=q?STOPS.findIndex(s=>s.name.toLowerCase().startsWith(q)):-1}
      if(!(i>=0&&i<STOPS.length)){consolePrint('Use /goto 1-9 or a stop name (for example /goto bled).','err');break}
      ensurePlaying();cheat();g.objs.length=0;g.dock=null;g.d=STOPS[i].d-1400;g.spawnD=g.d+800;g.hint=i-1;
      for(let k=0;k<i;k++)g.visited.add(k);for(const e of g.events)if(e.d<g.d+1500)e.done=true;
      consolePrint('Teleported near '+STOPS[i].name+'.','ok');break}
    case 'rain':G.rainForce=1;G.fogForce=0;consolePrint('It is raining.','ok');break;
    case 'fog':G.fogForce=1;G.rainForce=0;consolePrint('Fog rolls in.','ok');break;
    case 'dry':case 'sun':G.rainForce=0;G.fogForce=0;consolePrint('Dry weather.','ok');break;
    case 'night':G.todOverride=1;consolePrint('Night time. 🌙','ok');break;
    case 'day':G.todOverride=0;consolePrint('Day time. ☀️','ok');break;
    case 'slowmo':case 'slow':{const m=clamp(parseFloat(arg)||.5,.25,1);cheat();G.slow=m;consolePrint('Time ×'+m+(m===1?' (normal)':''),'ok');break}
    case 'score':cheat();G.score=Math.max(0,parseInt(arg,10)||0);consolePrint('Score set.','ok');break;
    default:consolePrint('Unknown command: '+text+'. Type /help.','err');
  }
  updateHud();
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
  if(r.top<70||r.bottom>window.innerHeight-6)root.scrollIntoView({block:'start',behavior:'instant'});
}
function startGame(){
  ensureAudio();if(actx&&actx.state==='suspended')actx.resume();
  newGame('playing');buildRoute();setPlaying();engineOn();
  clearInput();
  toast('Steer with ← → (or swipe). ↑ faster, ↓ brake and reverse. Dodge the gas cars, grab the leaves!',3.6);
  keepInView();updateHud();
}
function pauseGame(silent){
  if(!G||G.mode!=='playing')return;
  G.mode='paused';clearInput();engineSet(0,false);
  if(silent!==true){$('game-pause').hidden=false;$('game-resume').focus({preventScroll:true})}
  root.classList.remove('is-playing');
}
function resumeGame(){
  if(G.mode!=='paused')return;
  if(!consoleBox.hidden){consoleBox.hidden=true;consoleBtn.setAttribute('aria-expanded','false')}
  G.mode='playing';$('game-pause').hidden=true;root.classList.add('is-playing');
}
const THROTTLE={ArrowUp:'up',w:'up',W:'up',ArrowDown:'down',s:'down',S:'down',ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right'};
window.addEventListener('keydown',e=>{
  if(!G||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.target===consoleInput){if(e.key==='Escape'){e.preventDefault();closeConsole()}return}
  if((e.key==='/'||e.key==='`')&&visible&&!(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))){e.preventDefault();openConsole(e.key==='/'?'/':'');return}
  if(e.key==='Escape'&&fullActive()&&pseudoFull&&G.mode!=='playing'){exitFull();return}
  if(G.mode!=='playing'&&G.mode!=='paused')return;
  const t=THROTTLE[e.key];
  const special=e.key===' '||e.key==='Spacebar'||e.key==='p'||e.key==='P'||e.key==='Escape'||e.key==='h'||e.key==='H';
  if(t||special){if(visible||G.mode==='paused')e.preventDefault()}
  if(e.target&&e.target.tagName==='BUTTON'&&(e.key===' '||e.key==='Enter')&&G.mode==='paused')return;
  if(G.mode==='paused'){if(e.key==='p'||e.key==='P'||e.key==='Escape')resumeGame();return}
  if(t){input[t]=true;return}
  if(e.key===' '||e.key==='Spacebar'){if(!e.repeat)tryDoors()}
  else if(e.key==='h'||e.key==='H'){if(!e.repeat)honk()}
  else if(e.key==='p'||e.key==='P'||e.key==='Escape')pauseGame();
});
window.addEventListener('keyup',e=>{const t=THROTTLE[e.key];if(t)input[t]=false});
window.addEventListener('blur',()=>{clearInput();if(G&&G.mode==='playing')pauseGame()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&G&&G.mode==='playing')pauseGame()});
function holdButton(id,key){
  const b=$(id);if(!b)return;
  const on=e=>{e.preventDefault();input[key]=true;b.classList.add('down');try{b.setPointerCapture(e.pointerId)}catch(x){}};
  const off=()=>{input[key]=false;b.classList.remove('down')};
  b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('lostpointercapture',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());
}
function tapButton(id,fn){
  const b=$(id);if(!b)return;
  b.addEventListener('pointerdown',e=>{e.preventDefault();b.classList.add('down');fn()});
  const off=()=>b.classList.remove('down');b.addEventListener('pointerup',off);b.addEventListener('pointercancel',off);b.addEventListener('pointerleave',off);
  b.addEventListener('contextmenu',e=>e.preventDefault());
}
holdButton('touch-gas','up');holdButton('touch-brake','down');
holdButton('touch-left','left');holdButton('touch-right','right');
$('touch-doors').addEventListener('click',()=>tryDoors());
$('touch-honk').addEventListener('click',()=>honk());
// swipe on the road: left / right change lane
let sw=null;
canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')return;sw={x:e.clientX,y:e.clientY,id:e.pointerId}});
canvas.addEventListener('pointermove',e=>{
  if(!sw||sw.id!==e.pointerId)return;
  const dx=e.clientX-sw.x,dy=e.clientY-sw.y;
  if(G&&G.mode==='playing'&&Math.abs(dx)>6&&Math.abs(dx)>Math.abs(dy)*.8){G.bvx=clamp(G.bvx+dx*9,-LAT_MAX,LAT_MAX);sw.x=e.clientX;sw.y=e.clientY}
});
const swEnd=()=>{sw=null};canvas.addEventListener('pointerup',swEnd);canvas.addEventListener('pointercancel',swEnd);
$('game-start').addEventListener('click',startGame);
$('game-start-full').addEventListener('click',()=>{enterFull();startGame()});
$('game-again').addEventListener('click',startGame);
function restartGame(){if(!consoleBox.hidden){consoleBox.hidden=true;consoleBtn.setAttribute('aria-expanded','false')}consolePaused=false;startGame()}
$('game-restart-btn').addEventListener('click',restartGame);$('game-restart').addEventListener('click',restartGame);
$('game-resume').addEventListener('click',resumeGame);
$('game-pause-btn').addEventListener('click',()=>{if(G.mode==='playing')pauseGame();else if(G.mode==='paused')resumeGame()});
function setSoundLabel(){
  const b=$('game-sound'),full=root.classList.contains('is-full');
  b.setAttribute('aria-pressed',String(soundOn));b.setAttribute('aria-label',soundOn?'Sound on':'Sound off');
  b.textContent=soundOn?(full?'🔊':'🔊 Sound on'):(full?'🔇':'🔇 Sound off');
}
$('game-sound').addEventListener('click',()=>{
  soundOn=!soundOn;setSoundLabel();
  if(soundOn){ensureAudio();if(actx&&actx.state==='suspended')actx.resume();if(G.mode==='playing')engineOn()}else engineSet(0,false);
});

/* ================= full screen ================= */
const fullBtn=$('game-full-btn'),stage=$('game-stage');
let pseudoFull=false;
function fullActive(){return root.classList.contains('is-full')}
function layoutFull(){
  const hud=root.querySelector('.game-hud');
  if(hud)root.style.setProperty('--hudh',Math.ceil(hud.getBoundingClientRect().height)+'px');
  resize();
}
function syncFullUi(){
  const on=fullActive();
  fullBtn.textContent=on?'✕ Exit':'⛶ Full screen';setSoundLabel();
  fullBtn.setAttribute('aria-pressed',String(on));
  document.documentElement.classList.toggle('game-full',on);
  setTimeout(layoutFull,60);
}
function enterFull(){
  if(fullActive())return;
  root.classList.add('is-full');pseudoFull=true;
  const req=root.requestFullscreen||root.webkitRequestFullscreen;
  if(req){try{const r=req.call(root,{navigationUI:'hide'});if(r&&r.then)r.then(()=>{pseudoFull=false}).catch(()=>{})}catch(e){}}
  syncFullUi();
}
function exitFull(){
  if(!fullActive())return;
  root.classList.remove('is-full');pseudoFull=false;
  try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();else if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen()}catch(e){}
  syncFullUi();
  setTimeout(()=>{try{root.scrollIntoView({block:'start',behavior:'instant'})}catch(e){}},80);
}
function onFullChange(){if(!document.fullscreenElement&&!document.webkitFullscreenElement&&fullActive()&&!pseudoFull)exitFull()}
document.addEventListener('fullscreenchange',onFullChange);
document.addEventListener('webkitfullscreenchange',onFullChange);
fullBtn.addEventListener('click',()=>{if(fullActive())exitFull();else enterFull()});
window.addEventListener('orientationchange',()=>setTimeout(layoutFull,200));
if('ResizeObserver' in window){const hud=root.querySelector('.game-hud');if(hud)new ResizeObserver(()=>{if(fullActive())layoutFull()}).observe(hud)}

/* ================= sizing + visibility ================= */
function resize(){
  if(fullActive()){
    // fit the tall picture into whatever room is left
    canvas.style.width='1px';canvas.style.height='1px';
    const sr=stage.getBoundingClientRect();
    const w=Math.max(120,Math.min(sr.width,sr.height*W/H));
    canvas.style.width=Math.floor(w)+'px';canvas.style.height=Math.floor(w*H/W)+'px';
  }else{canvas.style.width='';canvas.style.height=''}
  const r=canvas.getBoundingClientRect();
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const cw=Math.max(1,Math.round(r.width*dpr)),chh=Math.max(1,Math.round(r.width*dpr*H/W));
  if(canvas.width!==cw||canvas.height!==chh){canvas.width=cw;canvas.height=chh}
  TS=clamp(720/(r.width||W),1,2.2);
}
canvas.addEventListener('contextlost',e=>{e.preventDefault()});
canvas.addEventListener('contextrestored',()=>{makeAsphalt();resize()});
window.addEventListener('resize',resize);
if('ResizeObserver' in window)new ResizeObserver(()=>{if(!fullActive())resize()}).observe(canvas);
if('IntersectionObserver' in window){
  let hideTimer=0;
  new IntersectionObserver(es=>{
    visible=es[es.length-1].isIntersecting;root.dataset.vis=String(visible);
    clearTimeout(hideTimer);
    if(!visible)hideTimer=setTimeout(()=>{if(!visible&&G&&G.mode==='playing')pauseGame()},900);
  },{threshold:0}).observe(stage);
}
if(DEBUG)window.__ECOBUS={startBoss,ecoWave,PERF,get G(){return G},input,tryDoors,honk,finish,STOPS,runConsole,gasCar,laneX,sy};

makeAsphalt();newGame('intro');buildRoute();resize();updateHud();
$('game-best').textContent=best?'Best score: '+best.toLocaleString('en'):'';
requestAnimationFrame(frame);
})();
