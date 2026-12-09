"use strict";
/* Second Life: page behaviour. Photos and captions live in gallery-data.js. */
(function(){
const $=(id)=>document.getElementById(id);
const shuffle=(a)=>{const r=a.slice();for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]]}return r};
const fmt=(n)=>String(Math.round(n*10)/10);
const calm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- mobile menu ---------- */
const toggle=document.querySelector('.menu-toggle'),nav=$('navlinks');
toggle.addEventListener('click',()=>{const open=nav.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))});
for(const a of nav.querySelectorAll('a'))a.addEventListener('click',()=>{nav.classList.remove('open');toggle.setAttribute('aria-expanded','false')});

/* ---------- reveal on scroll + count-up numbers ---------- */
function countUp(el){
  const end=+el.dataset.count,suffix=el.dataset.suffix||'';
  if(calm){el.textContent=end+suffix;return}
  const t0=performance.now(),dur=1400;
  (function tick(now){
    const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,3);
    el.textContent=Math.round(end*e)+suffix;
    if(k<1)requestAnimationFrame(tick);
  })(t0);
}
if('IntersectionObserver' in window){
  document.documentElement.classList.add('js');
  const io=new IntersectionObserver((entries)=>{
    for(const e of entries)if(e.isIntersecting){
      e.target.classList.add('in');
      const n=e.target.querySelector('[data-count]');if(n)countUp(n);
      io.unobserve(e.target);
    }
  },{threshold:.12});
  document.querySelectorAll('.reveal').forEach(el=>io.observe(el));
}

/* ---------- life of a gadget ---------- */
const LIFE=[
  {t:'1. Made',x:'Before a phone reaches you, metals are mined and a factory uses energy and water. A big part of a device’s footprint is created right here.',tip:'So the greenest device is the one you already own.'},
  {t:'2. Used',x:'Software updates, a case, a screen protector and not letting the battery get hot can add years to a device.',tip:'Take care of it and it will last longer.'},
  {t:'3. Repaired',x:'A new battery or a new screen is often cheaper than a new device, and the rest of the materials stay in use.',tip:'Ask a repair shop before you replace.'},
  {t:'4. Shared',x:'A device that still works can be donated, swapped, sold or handed down to a younger sibling.',tip:'Someone else might need exactly this.'},
  {t:'5. Recycled',x:'When a device really cannot be used any more, take it to an e-waste collection point so metals and plastics can be recovered.',tip:'Never put electronics or batteries in the normal bin.'}
];
const lifeBtns=[...document.querySelectorAll('.life-step')];
function showLife(i){
  lifeBtns.forEach((b,k)=>{b.setAttribute('aria-selected',String(k===i));b.tabIndex=k===i?0:-1});
  $('life-title').textContent=LIFE[i].t;$('life-text').textContent=LIFE[i].x;$('life-tip').textContent=LIFE[i].tip;
  $('life-panel').setAttribute('aria-labelledby','ls-'+i);
}
lifeBtns.forEach((b,i)=>{
  b.addEventListener('click',()=>showLife(i));
  b.addEventListener('keydown',e=>{
    let n=-1;if(e.key==='ArrowRight')n=(i+1)%LIFE.length;else if(e.key==='ArrowLeft')n=(i+LIFE.length-1)%LIFE.length;
    if(n>=0){e.preventDefault();showLife(n);lifeBtns[n].focus()}
  });
});
showLife(0);

/* ---------- gallery ---------- */
const FALLBACK='assets/images/placeholder.svg';
const grid=$('photo-grid');
galleryPhotos.forEach((photo,index)=>{
  const card=document.createElement('article');card.className='photo-card';card.dataset.category=photo.category;
  const btn=document.createElement('button');btn.className='photo-open';btn.type='button';btn.style.aspectRatio=photo.ratio||'4/3';btn.setAttribute('aria-label','Open '+photo.title);
  const img=document.createElement('img');img.src=photo.src;img.alt=photo.description;img.loading='lazy';
  img.addEventListener('error',()=>{if(!img.src.endsWith(FALLBACK))img.src=FALLBACK});
  btn.append(img);btn.addEventListener('click',()=>openPhoto(index));
  const info=document.createElement('div');info.className='info';
  const author=document.createElement('span');author.textContent=photo.author;
  const heading=document.createElement('h3');heading.textContent=photo.title;
  const desc=document.createElement('p');desc.textContent=photo.description;
  info.append(author,heading,desc);card.append(btn,info);grid.append(card);
});
for(const filter of document.querySelectorAll('.filter'))filter.addEventListener('click',()=>{
  const choice=filter.dataset.filter;
  for(const f of document.querySelectorAll('.filter')){f.classList.toggle('active',f===filter);f.setAttribute('aria-pressed',String(f===filter))}
  for(const c of document.querySelectorAll('.photo-card'))c.hidden=choice!=='all'&&c.dataset.category!==choice;
});
const lightbox=$('lightbox'),lbImg=$('lightbox-image'),lbClose=$('lightbox-close'),lbPrev=$('lightbox-prev'),lbNext=$('lightbox-next');
let lbPrevFocus=null,lbCurrent=0;
lbImg.addEventListener('error',()=>{if(lbImg.getAttribute('src')&&!lbImg.src.endsWith(FALLBACK))lbImg.src=FALLBACK});
const visibleIdx=()=>[...document.querySelectorAll('.photo-card')].map((c,i)=>c.hidden?-1:i).filter(i=>i>=0);
function showPhoto(i){const p=galleryPhotos[i];lbCurrent=i;lbImg.src=p.src;lbImg.alt=p.description;$('lightbox-caption').textContent=p.title+' — '+p.description}
function openPhoto(i){lbPrevFocus=document.activeElement;showPhoto(i);lightbox.hidden=false;document.body.style.overflow='hidden';lbClose.focus()}
function stepPhoto(d){const l=visibleIdx();if(!l.length)return;const pos=l.indexOf(lbCurrent);showPhoto(l[(pos+d+l.length)%l.length])}
function closePhoto(){lightbox.hidden=true;lbImg.removeAttribute('src');document.body.style.overflow='';if(lbPrevFocus)lbPrevFocus.focus()}
lbClose.addEventListener('click',closePhoto);lbPrev.addEventListener('click',()=>stepPhoto(-1));lbNext.addEventListener('click',()=>stepPhoto(1));
lightbox.addEventListener('click',e=>{if(e.target===lightbox)closePhoto()});
document.addEventListener('keydown',e=>{
  if(lightbox.hidden)return;
  if(e.key==='Escape')closePhoto();else if(e.key==='ArrowLeft')stepPhoto(-1);else if(e.key==='ArrowRight')stepPhoto(1);
  else if(e.key==='Tab'){e.preventDefault();const o=[lbClose,lbPrev,lbNext],at=o.indexOf(document.activeElement);o[(at+(e.shiftKey?-1:1)+o.length)%o.length].focus()}
});

/* ---------- Myth or fact: every right answer grows a leaf ---------- */
const MF=[
  {s:'A phone that still works can be passed on or sold, so it keeps being useful.',a:'fact',w:'Reusing a working device is one of the best things you can do: nothing new has to be made.'},
  {s:'Most of the world’s electronic waste is collected and recycled properly.',a:'myth',w:'In 2022 only about 22% was documented as properly collected and recycled. A lot is stored at home, thrown away or handled informally.'},
  {s:'A broken phone is so small that it is fine to put it in the normal bin.',a:'myth',w:'Small devices still contain valuable and harmful materials. Take them to an e-waste collection point.'},
  {s:'Repairing a device usually saves more resources than recycling it.',a:'fact',w:'Repair keeps the whole device in use. Recycling comes after repair and reuse.'},
  {s:'Old batteries can go in the household bin.',a:'myth',w:'Batteries can catch fire and hold metals worth recovering. Use a battery collection box.'},
  {s:'Using a device for longer helps, because a large part of its footprint comes from making it.',a:'fact',w:'That is why keeping a phone a few extra years is such a strong action.'}
];
let mfOrder=[],mfI=0,mfScore=0,mfDone=false;
const mfQ=$('mf-question'),mfFb=$('mf-feedback'),mfNext=$('mf-next'),mfBtns=[$('mf-fact'),$('mf-myth')];
function mfShow(){
  mfDone=false;const q=MF[mfOrder[mfI]];
  $('mf-progress').textContent='Statement '+(mfI+1)+' of '+MF.length;$('mf-score').textContent='Leaves: '+mfScore;
  $('mf-bar').style.width=(mfI/MF.length*100)+'%';
  mfQ.textContent=q.s;mfFb.textContent='';mfNext.hidden=true;
  mfBtns.forEach(b=>{b.disabled=false;b.classList.remove('good','bad')});
}
function mfAnswer(ans){
  if(mfDone)return;mfDone=true;
  const q=MF[mfOrder[mfI]],ok=ans===q.a;
  if(ok){mfScore++;const leaf=$('lf'+mfScore);if(leaf)leaf.classList.add('on')}
  mfBtns.forEach(b=>{b.disabled=true;const v=b.id==='mf-fact'?'fact':'myth';if(v===q.a)b.classList.add('good');else if(v===ans)b.classList.add('bad')});
  mfFb.innerHTML='';const s=document.createElement('strong');s.textContent=ok?'Yes! ':'Not quite. ';mfFb.append(s,document.createTextNode(q.w));
  $('mf-score').textContent='Leaves: '+mfScore;
  mfNext.hidden=false;mfNext.textContent=mfI===MF.length-1?'See my tree →':'Next statement →';mfNext.focus({preventScroll:true});
}
function mfStart(){
  mfOrder=shuffle(MF.map((_,i)=>i));mfI=0;mfScore=0;
  document.querySelectorAll('#mf-tree .lf').forEach(l=>l.classList.remove('on'));
  $('mf-result').hidden=true;$('mf-box').hidden=false;mfShow();
}
mfBtns[0].addEventListener('click',()=>mfAnswer('fact'));mfBtns[1].addEventListener('click',()=>mfAnswer('myth'));
mfNext.addEventListener('click',()=>{
  mfI++;
  if(mfI<MF.length){mfShow();return}
  $('mf-box').hidden=true;$('mf-result').hidden=false;$('mf-bar').style.width='100%';
  const t=mfScore>=5?['A mighty oak 🌳','You know your e-waste facts. Share what you learned with a friend today.']:mfScore>=3?['A growing sapling 🌿','Good job! A few more facts and your tree will be huge.']:['A little seedling 🌱','Every tree starts small. Try again and watch it grow.'];
  $('mf-result-title').textContent=t[0]+' ('+mfScore+'/'+MF.length+')';$('mf-result-text').textContent=t[1];
  $('mf-restart').focus({preventScroll:true});
});
$('mf-restart').addEventListener('click',mfStart);
mfStart();

/* ---------- Sort it ---------- */
const SORT=[
  {n:'Phone with a cracked screen',b:'repair',w:'A new screen is often cheaper than a new phone.'},
  {n:'Laptop that works well, but you bought a new one',b:'share',w:'Donate or sell it so someone else can use it.'},
  {n:'Dead rechargeable battery',b:'collect',w:'Batteries need a special collection box or an e-waste point.'},
  {n:'Headphones with a loose wire',b:'repair',w:'A small repair can add years of use.'},
  {n:'Electric toothbrush that stopped working',b:'collect',w:'Broken electrical things belong at an e-waste collection point.'},
  {n:'Game console nobody plays any more',b:'share',w:'Swap it, sell it or give it to someone who will play with it.'},
  {n:'Old charger cable that no longer works',b:'collect',w:'Cables and chargers are electronic waste, too.'}
];
let soOrder=[],soI=0,soScore=0,soDone=false;
const soBins=[...document.querySelectorAll('.bin')],soNext=$('sort-next'),soFb=$('sort-feedback');
function soShow(){
  soDone=false;const it=SORT[soOrder[soI]];
  $('sort-progress').textContent='Item '+(soI+1)+' of '+SORT.length;$('sort-score').textContent='Correct: '+soScore;
  $('sort-bar').style.width=(soI/SORT.length*100)+'%';
  $('sort-item').textContent=it.n;soFb.textContent='';soNext.hidden=true;
  soBins.forEach(b=>{b.disabled=false;b.classList.remove('good','bad')});
}
function soPick(bin){
  if(soDone)return;soDone=true;
  const it=SORT[soOrder[soI]],ok=bin===it.b;if(ok)soScore++;
  soBins.forEach(b=>{b.disabled=true;if(b.dataset.bin===it.b)b.classList.add('good');else if(b.dataset.bin===bin)b.classList.add('bad')});
  soFb.innerHTML='';const s=document.createElement('strong');s.textContent=ok?'Right! ':'Not this one. ';soFb.append(s,document.createTextNode(it.w));
  $('sort-score').textContent='Correct: '+soScore;
  soNext.hidden=false;soNext.textContent=soI===SORT.length-1?'See my result →':'Next item →';soNext.focus({preventScroll:true});
}
function soStart(){soOrder=shuffle(SORT.map((_,i)=>i));soI=0;soScore=0;$('sort-result').hidden=true;$('sort-box').hidden=false;soShow()}
soBins.forEach(b=>b.addEventListener('click',()=>soPick(b.dataset.bin)));
soNext.addEventListener('click',()=>{
  soI++;
  if(soI<SORT.length){soShow();return}
  $('sort-box').hidden=true;$('sort-result').hidden=false;$('sort-bar').style.width='100%';
  const t=soScore>=6?['Sorting champion ⭐','Almost perfect. You know where everything belongs.']:soScore>=4?['Nicely sorted 👍','You know most of it. Check the ones you missed next time.']:['Keep practising 🔎','Remember: repair or share first, and take the rest to an e-waste point.'];
  $('sort-result-title').textContent=t[0]+' ('+soScore+'/'+SORT.length+')';$('sort-result-text').textContent=t[1];
  $('sort-restart').focus({preventScroll:true});
});
$('sort-restart').addEventListener('click',soStart);
soStart();

/* ---------- How long do you keep it? ---------- */
const cp=$('calc-phone'),cl=$('calc-laptop');
function calc(){
  const py=+cp.value,ly=+cl.value;
  $('calc-phone-out').textContent=py+(py===1?' year':' years');$('calc-laptop-out').textContent=ly+(ly===1?' year':' years');
  const phones=10/py,laptops=10/ly,kg=phones*0.2+laptops*2,less=phones-10/(py+2);
  $('calc-phones').textContent=fmt(phones);$('calc-laptops').textContent=fmt(laptops);$('calc-kg').textContent=fmt(kg);$('calc-less').textContent=fmt(less);
  $('calc-note').textContent=py<=2?'Keeping your phone just 2 years longer would save about '+fmt(less)+' phones in 10 years.':py>=5?'Wonderful! A long life for your phone means far fewer new devices.':'Good! Every extra year keeps one more device out of the waste.';
}
cp.addEventListener('input',calc);cl.addEventListener('input',calc);calc();

/* ---------- quick poll (saved only in this browser) ---------- */
const POLL_KEY='second-life-poll-v1',CHOICES=['Repair','Share','Collect','Wait'],LABELS={Repair:'Repair a device',Share:'Pass it on',Collect:'Collection point',Wait:'Think before buying'};
let votes;
try{votes=JSON.parse(localStorage.getItem(POLL_KEY))||{}}catch(e){votes={}}
for(const c of CHOICES)if(!Number.isFinite(votes[c])||votes[c]<0)votes[c]=0;
function drawVotes(){
  const total=CHOICES.reduce((s,c)=>s+votes[c],0),target=$('poll-bars');target.replaceChildren();
  for(const c of CHOICES){
    const pct=total?Math.round(votes[c]/total*100):0,row=document.createElement('div');row.className='poll-row';
    const top=document.createElement('div');top.className='poll-row-top';
    const a=document.createElement('span');a.textContent=LABELS[c];const b=document.createElement('span');b.textContent=votes[c]+' vote'+(votes[c]===1?'':'s')+' · '+pct+'%';top.append(a,b);
    const tr=document.createElement('div');tr.className='poll-track';const f=document.createElement('div');f.className='poll-fill';f.style.width=pct+'%';tr.append(f);
    row.append(top,tr);target.append(row);
  }
}
$('poll-vote').addEventListener('click',()=>{
  const sel=document.querySelector('input[name="poll"]:checked');
  if(!sel){alert('Please choose one answer first.');return}
  votes[sel.value]++;try{localStorage.setItem(POLL_KEY,JSON.stringify(votes))}catch(e){}
  $('poll').hidden=true;$('poll-results').hidden=false;drawVotes();
});
$('poll-reset').addEventListener('click',()=>{
  votes={Repair:0,Share:0,Collect:0,Wait:0};try{localStorage.removeItem(POLL_KEY)}catch(e){}
  $('poll').hidden=false;$('poll-results').hidden=true;document.querySelectorAll('input[name="poll"]').forEach(x=>x.checked=false);
});
})();
