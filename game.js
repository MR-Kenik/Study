/* ================================================================
   Игровой движок обучалок ОГЭ.
   Каждая страница задаёт window.OGE_CONFIG = {prefix, subject, topics:[...]}
   и подключает этот файл. Тема (цвета) задаётся в :root самой страницы.
   topic: {id, title, tag, kind?, xp?, gen()->{q,a,sol,opts?,check?}}
================================================================ */
(function(){
"use strict";
const C = window.OGE_CONFIG;
const LS = C.prefix;
const store = {
  get:(k,d)=>{ try{const v=localStorage.getItem(LS+k); return v===null?d:v;}catch(e){return d;} },
  set:(k,v)=>{ try{localStorage.setItem(LS+k,String(v));}catch(e){} },
  int:(k,d)=>{ const v=parseInt(store.get(k,d)); return isNaN(v)?d:v; }
};
const $ = s=>document.querySelector(s);
const R = (a,b)=>Math.floor(Math.random()*(b-a+1))+a;
const pick = a=>a[Math.floor(Math.random()*a.length)];
const esc = s=>(s==null?'':String(s)).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function numEq(input,ans){
  const a=parseFloat(String(input).replace(',','.').replace(/\s/g,'').replace('+',''));
  const b=parseFloat(String(ans).replace(',','.'));
  if(isNaN(a)||isNaN(b))return false; return Math.abs(a-b)<1e-6;
}
function textEq(input,ans){return String(input).toLowerCase().replace(/\s+/g,'')===String(ans).toLowerCase().replace(/\s+/g,'');}
function checkAns(cur,val){ if(cur.kind==='mc'||cur.opts) return textEq(val,cur.a); return (cur.check||numEq)(val,cur.a); }

/* ---------------- СОСТОЯНИЕ ---------------- */
let xp = store.int('xp',0);
let totalSolved = store.int('totalSolved',0);
let maxCombo = store.int('maxCombo',0);
let blitzBest = store.int('blitzBest',0);
let noHintStreak = store.int('noHintStreak',0);
let soundOn = store.get('sound','1')==='1';
let combo = 0; // сессия

const RANKS = [
  {min:1,name:'🌱 Новичок'},{min:3,name:'📗 Ученик'},{min:5,name:'🎓 Знаток'},
  {min:8,name:'🛡️ Эксперт'},{min:12,name:'🏅 Магистр'},{min:16,name:'👑 Гуру ОГЭ'}
];
function rankFor(L){ let r=RANKS[0]; for(const x of RANKS) if(L>=x.min) r=x; return r.name; }
function levelInfo(x){
  let L=1; while(100*L*(L+1)/2 <= x) L++;
  const prev=100*(L-1)*L/2, next=100*L*(L+1)/2;
  return {level:L, inLevel:x-prev, need:next-prev};
}

/* ---------------- ЗВУК ---------------- */
let actx=null;
function tone(freq,dur,start,type,vol){
  if(!soundOn) return;
  try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); }catch(e){return;}
  const o=actx.createOscillator(), g=actx.createGain(), t0=actx.currentTime+(start||0);
  o.type=type||'sine'; o.frequency.value=freq;
  g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(vol||0.18,t0+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001,t0+(dur||0.15));
  o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0+(dur||0.15)+0.02);
}
const sCorrect=()=>{tone(660,.12,0,'triangle',.2);tone(880,.16,.09,'triangle',.2);};
const sWrong  =()=>{tone(200,.22,0,'sawtooth',.16);tone(150,.26,.08,'sawtooth',.14);};
const sLevel  =()=>{[523,659,784,1047].forEach((f,i)=>tone(f,.18,i*.1,'triangle',.2));};
const sTick    =()=>tone(440,.05,0,'square',.08);

/* ---------------- КОНФЕТТИ ---------------- */
let cf=null,cctx=null,parts=[],cfRAF=null;
function initCf(){
  cf=document.createElement('canvas'); cf.id='confetti'; document.body.appendChild(cf);
  cctx=cf.getContext('2d'); resizeCf(); addEventListener('resize',resizeCf);
}
function resizeCf(){ if(!cf)return; cf.width=innerWidth; cf.height=innerHeight; }
function confetti(x,y,n,power){
  if(!cf)initCf();
  const cols=['#4cc9f0','#4ade80','#fbbf24','#c084fc','#f87171','#38bdf8'];
  for(let i=0;i<(n||60);i++){
    const a=Math.random()*Math.PI*2, sp=(power||1)*(2+Math.random()*7);
    parts.push({x:x||innerWidth/2,y:y||innerHeight/3,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-3,
      g:0.15+Math.random()*0.1,life:60+Math.random()*40,col:pick(cols),s:4+Math.random()*5,rot:Math.random()*6,vr:(Math.random()-.5)*.4});
  }
  if(!cfRAF) cfRAF=requestAnimationFrame(stepCf);
}
function stepCf(){
  cctx.clearRect(0,0,cf.width,cf.height);
  parts=parts.filter(p=>p.life>0);
  parts.forEach(p=>{ p.vy+=p.g; p.x+=p.vx; p.y+=p.vy; p.life--; p.rot+=p.vr;
    cctx.save(); cctx.translate(p.x,p.y); cctx.rotate(p.rot); cctx.fillStyle=p.col;
    cctx.globalAlpha=Math.min(1,p.life/30); cctx.fillRect(-p.s/2,-p.s/2,p.s,p.s); cctx.restore(); });
  if(parts.length) cfRAF=requestAnimationFrame(stepCf); else {cfRAF=null; cctx.clearRect(0,0,cf.width,cf.height);}
}

/* ---------------- ВСПЛЫВАЮЩИЙ XP ---------------- */
function xpPop(el,text,mx){
  const r=el.getBoundingClientRect();
  const d=document.createElement('div'); d.className='xp-pop';
  d.innerHTML=esc(text)+(mx?` <span class="mx">${esc(mx)}</span>`:'');
  d.style.left=(r.left+r.width/2-20)+'px'; d.style.top=(r.top-10)+'px';
  document.body.appendChild(d); setTimeout(()=>d.remove(),1000);
}

/* ---------------- HUD ---------------- */
function updateHUD(){
  const li=levelInfo(xp);
  $('#lvl-num').textContent=li.level;
  $('#lvl-rank').textContent=rankFor(li.level);
  $('#lvl-sub').textContent=`${xp} XP всего`;
  $('#xpfill').style.width=Math.round(li.inLevel/li.need*100)+'%';
  $('#xptext').textContent=`${li.inLevel} / ${li.need} XP до ${li.level+1} ур.`;
  const cEl=$('#combo');
  cEl.className='combo'+(combo===0?' zero':'')+(combo>=6?' hot':'');
  cEl.innerHTML = combo===0?'🔥 0' : `🔥 ${combo}${comboMult()>1?` <span style="font-size:12px">×${comboMult()}</span>`:''}`;
}
function comboMult(){ return combo>=10?4:combo>=6?3:combo>=3?2:1; }

/* ---------------- НАГРАДЫ ---------------- */
const ACH=[
  {id:'first',ico:'🎯',t:'Первый шаг',d:'Реши 1 задание',ok:s=>s.total>=1},
  {id:'s10',ico:'🔟',t:'Разогрелся',d:'Реши 10 заданий',ok:s=>s.total>=10},
  {id:'s50',ico:'💪',t:'Трудяга',d:'Реши 50 заданий',ok:s=>s.total>=50},
  {id:'s100',ico:'🏆',t:'Сотка',d:'Реши 100 заданий',ok:s=>s.total>=100},
  {id:'c5',ico:'🔥',t:'В ударе',d:'Серия из 5 подряд',ok:s=>s.maxCombo>=5},
  {id:'c10',ico:'⚡',t:'Неудержим',d:'Серия из 10 подряд',ok:s=>s.maxCombo>=10},
  {id:'sniper',ico:'🎯',t:'Снайпер',d:'10 верных подряд без подсказок',ok:s=>s.noHint>=10},
  {id:'lvl5',ico:'🎓',t:'Знаток',d:'Достигни 5 уровня',ok:s=>s.level>=5},
  {id:'lvl10',ico:'👑',t:'Мастер',d:'Достигни 10 уровня',ok:s=>s.level>=10},
  {id:'blitz15',ico:'⏱️',t:'Молниеносный',d:'15 очков в Блице',ok:s=>s.blitzBest>=15},
  {id:'master',ico:'🥇',t:'Гроссмейстер темы',d:'20 решений в одной теме',ok:s=>s.topMax>=20},
  {id:'explorer',ico:'🧭',t:'Исследователь',d:'Попробуй все темы',ok:s=>s.tried>=C.topics.length}
];
function achState(){
  const counts=C.topics.map(t=>store.int('solved:'+t.id,0));
  return {total:totalSolved, maxCombo, noHint:noHintStreak, level:levelInfo(xp).level,
    blitzBest, topMax:Math.max(0,...counts), tried:counts.filter(c=>c>0).length};
}
let toastQ=[],toastBusy=false;
function showToast(a){
  toastQ.push(a); if(toastBusy)return; toastBusy=true; nextToast();
}
function nextToast(){
  if(!toastQ.length){toastBusy=false;return;}
  const a=toastQ.shift(), el=$('#toast');
  el.innerHTML=`<div class="ico">${a.ico}</div><div><div class="tt">Награда получена!</div><div class="tn">${a.t}</div></div>`;
  el.classList.add('show'); sLevel(); confetti(innerWidth/2,90,40,1);
  setTimeout(()=>{el.classList.remove('show'); setTimeout(nextToast,400);},2300);
}
function checkAch(){
  const s=achState();
  ACH.forEach(a=>{ if(store.get('ach:'+a.id,'0')!=='1' && a.ok(s)){ store.set('ach:'+a.id,'1'); showToast(a); renderAch(); } });
}

/* ---------------- LEVEL UP ---------------- */
function levelUp(L){
  sLevel(); confetti(innerWidth/2,innerHeight/3,140,1.6);
  $('#lvl-badge').classList.add('bump'); setTimeout(()=>$('#lvl-badge').classList.remove('bump'),500);
  const ov=$('#lvlup-ov');
  ov.querySelector('.big').textContent='🎉';
  ov.querySelector('h2').textContent='Уровень '+L+'!';
  ov.querySelector('.rank').textContent=rankFor(L);
  ov.classList.add('show');
}

/* ---------------- НАЧИСЛЕНИЕ ---------------- */
function award(topic,anchorEl,hinted){
  combo++; if(combo>maxCombo){maxCombo=combo; store.set('maxCombo',maxCombo);}
  if(hinted){ noHintStreak=0; store.set('noHintStreak',0); }
  else { noHintStreak++; store.set('noHintStreak',noHintStreak); }
  const base=topic.xp||10, mult=comboMult(), gained=base*mult;
  const before=levelInfo(xp).level;
  xp+=gained; store.set('xp',xp);
  totalSolved++; store.set('totalSolved',totalSolved);
  store.set('solved:'+topic.id, store.int('solved:'+topic.id,0)+1);
  const after=levelInfo(xp).level;
  sCorrect(); if(anchorEl){ xpPop(anchorEl,'+'+gained+' XP', mult>1?'×'+mult:''); confetti(anchorEl.getBoundingClientRect().left+40, anchorEl.getBoundingClientRect().top, 26, .9); }
  updateHUD(); checkAch();
  if(after>before) levelUp(after);
}
function breakCombo(){ combo=0; noHintStreak=0; store.set('noHintStreak',0); updateHUD(); }

/* ---------------- МЕДАЛЬ ТЕМЫ ---------------- */
function medal(cnt){ return cnt>=30?'🥇':cnt>=15?'🥈':cnt>=5?'🥉':''; }

/* ================= ТРЕНАЖЁР ================= */
function buildTrainer(){
  const wrap=$('#topics'); wrap.innerHTML='';
  C.topics.forEach(topic=>{
    const card=document.createElement('div'); card.className='task';
    let cnt=store.int('solved:'+topic.id,0);
    card.innerHTML=`<h3><span class="medal">${medal(cnt)}</span>${topic.title}<span class="badge">${topic.tag}</span><span class="streak">✓ <b class="cnt">${cnt}</b></span></h3>
      <div class="qbox"></div><div class="ansarea"></div><div class="controls"></div>
      <div class="verdict"></div><div class="solbox" style="display:none"></div>`;
    wrap.appendChild(card);
    const qbox=card.querySelector('.qbox'),ansarea=card.querySelector('.ansarea'),
      controls=card.querySelector('.controls'),verdict=card.querySelector('.verdict'),
      solbox=card.querySelector('.solbox'),cntEl=card.querySelector('.cnt'),medEl=card.querySelector('.medal');
    let cur=null,done=false,hinted=false;

    function refreshCnt(){ const c=store.int('solved:'+topic.id,0); cntEl.textContent=c; medEl.textContent=medal(c); }

    function neu(){
      cur=topic.gen(); cur.kind=topic.kind; done=false; hinted=false;
      qbox.innerHTML=cur.q; verdict.textContent=''; verdict.className='verdict';
      solbox.style.display='none'; solbox.innerHTML=''; card.classList.remove('lit');
      if(topic.kind==='mc'){
        ansarea.innerHTML=`<div class="mc-opts">${cur.opts.map(o=>`<button class="mc-opt">${esc(o)}</button>`).join('')}</div>`;
        controls.innerHTML=`<button class="ghost neu">🎲 Новое</button><button class="ghost sol">💡 Решение</button>`;
        ansarea.querySelectorAll('.mc-opt').forEach(b=>b.onclick=()=>{
          if(done)return; done=true;
          const ok=textEq(b.textContent,cur.a);
          ansarea.querySelectorAll('.mc-opt').forEach(x=>{ if(textEq(x.textContent,cur.a))x.classList.add('right'); else if(x===b)x.classList.add('wrong'); });
          if(ok){verdict.className='verdict ok';verdict.textContent='✓ Верно!';card.classList.add('lit');award(topic,b,hinted);refreshCnt();}
          else{verdict.className='verdict no';verdict.textContent='✗ Мимо. Зелёный — правильный.';sWrong();breakCombo();}
        });
      } else {
        ansarea.innerHTML=`<div class="lbl">✍️ Твой ответ</div><input class="ans" placeholder="введи ответ" autocomplete="off">`;
        controls.innerHTML=`<button class="check">Проверить</button><button class="ghost neu">🎲 Новое</button><button class="ghost sol">💡 Решение</button>`;
        const inp=ansarea.querySelector('.ans');
        const go=()=>{
          if(done){neu();return;}
          if(checkAns(cur,inp.value)){verdict.className='verdict ok';verdict.textContent='✓ Верно!';card.classList.add('lit');done=true;award(topic,card.querySelector('.check'),hinted);refreshCnt();}
          else{verdict.className='verdict no';verdict.textContent='✗ Пока неверно. Попробуй ещё или открой решение.';qbox.classList.remove('shake');void qbox.offsetWidth;qbox.classList.add('shake');sWrong();breakCombo();}
        };
        card.querySelector('.check').onclick=go;
        inp.addEventListener('keydown',e=>{if(e.key==='Enter')go();});
      }
      card.querySelector('.neu').onclick=neu;
      card.querySelector('.sol').onclick=()=>{ hinted=true; solbox.style.display='block';
        solbox.innerHTML=`<h4>💡 Разбор по шагам</h4>${cur.sol}<div class="step-formula">Ответ: <b>${esc(cur.a)}</b></div>`; };
    }
    neu();
  });
}

/* ================= БЛИЦ ================= */
let blitz={active:false};
function buildBlitzStart(){
  const v=$('#view-blitz');
  v.innerHTML=`<h1>⚡ Блиц</h1>
    <div class="blitz-start">
      <div class="big">⚡</div>
      <p class="lead">60 секунд. 3 жизни. Вопросы из всех тем вперемешку. Сколько успеешь?</p>
      <div class="blitz-best">🏅 Рекорд: ${blitzBest}</div>
      <button class="btn-big" id="blitz-go">▶ Поехали!</button>
    </div>`;
  $('#blitz-go').onclick=startBlitz;
}
function startBlitz(){
  blitz={active:true,score:0,lives:3,time:60};
  const v=$('#view-blitz');
  v.innerHTML=`<div class="blitz-hud">
      <span class="score-pill">⭐ <b id="b-score">0</b></span>
      <div class="timer-wrap"><div class="timer-bar"><div class="timer-fill" id="b-timer"></div></div></div>
      <span class="hearts" id="b-hearts">❤️❤️❤️</span>
    </div>
    <div class="task" style="margin-top:6px"><div class="qbox" id="b-q"></div><div id="b-ans"></div><div class="verdict" id="b-verdict"></div></div>`;
  blitz.timer=setInterval(()=>{
    blitz.time--; const f=$('#b-timer'); if(!f){clearInterval(blitz.timer);return;}
    f.style.width=(blitz.time/60*100)+'%'; if(blitz.time<=10){f.classList.add('low'); sTick();}
    if(blitz.time<=0) endBlitz();
  },1000);
  $('#b-timer').style.width='100%';
  nextBlitz();
}
function nextBlitz(){
  if(!blitz.active)return;
  const topic=pick(C.topics); const cur=topic.gen(); cur.kind=topic.kind;
  $('#b-q').innerHTML=cur.q; const ans=$('#b-ans'), vr=$('#b-verdict'); vr.textContent='';
  let locked=false;
  function correct(){ blitz.score++; $('#b-score').textContent=blitz.score; sCorrect();
    xp+=5; store.set('xp',xp); updateHUD(); confetti(innerWidth/2,innerHeight/2,24,1); setTimeout(nextBlitz,250); }
  function wrong(){ blitz.lives--; sWrong(); $('#b-hearts').textContent='❤️'.repeat(blitz.lives)+'🖤'.repeat(3-blitz.lives);
    vr.className='verdict no'; vr.innerHTML='✗ Правильно: <b>'+esc(cur.a)+'</b>';
    if(blitz.lives<=0){ setTimeout(endBlitz,900); } else setTimeout(nextBlitz,900); }
  if(topic.kind==='mc'){
    ans.innerHTML=`<div class="mc-opts">${cur.opts.map(o=>`<button class="mc-opt">${esc(o)}</button>`).join('')}</div>`;
    ans.querySelectorAll('.mc-opt').forEach(b=>b.onclick=()=>{ if(locked)return; locked=true;
      if(textEq(b.textContent,cur.a)){b.classList.add('right');correct();}
      else{b.classList.add('wrong');ans.querySelectorAll('.mc-opt').forEach(x=>{if(textEq(x.textContent,cur.a))x.classList.add('right');});wrong();} });
  } else {
    ans.innerHTML=`<div class="lbl">✍️ Ответ</div><input class="ans" autocomplete="off"><button class="check" style="margin-left:10px">OK</button>`;
    const inp=ans.querySelector('.ans'); inp.focus();
    const go=()=>{ if(locked)return; locked=true; if(checkAns(cur,inp.value))correct(); else wrong(); };
    ans.querySelector('.check').onclick=go; inp.addEventListener('keydown',e=>{if(e.key==='Enter')go();});
  }
}
function endBlitz(){
  if(!blitz.active)return; blitz.active=false; clearInterval(blitz.timer);
  const rec=blitz.score>blitzBest; if(rec){blitzBest=blitz.score; store.set('blitzBest',blitzBest);}
  checkAch();
  if(blitz.score>=5) confetti(innerWidth/2,innerHeight/3,120,1.5);
  $('#view-blitz').innerHTML=`<div class="blitz-end">
      <p class="lead" style="margin:0">Время вышло! Твой результат:</p>
      <div class="score-num">${blitz.score}</div>
      ${rec?'<div class="newrec">🎉 Новый рекорд!</div>':`<div class="blitz-best">🏅 Рекорд: ${blitzBest}</div>`}
      <button class="btn-big" id="blitz-again">↻ Ещё раз</button>
    </div>`;
  $('#blitz-again').onclick=startBlitz;
}
function stopBlitz(){ if(blitz.active){blitz.active=false; clearInterval(blitz.timer);} buildBlitzStart(); }

/* ================= НАГРАДЫ (вкладка) ================= */
function renderAch(){
  const v=$('#view-ach'); if(!v)return;
  const got=ACH.filter(a=>store.get('ach:'+a.id,'0')==='1').length;
  v.innerHTML=`<h1>🏆 Награды</h1>
    <p class="progress">Открыто: <b>${got}</b> из ${ACH.length}. Решай задания и проходи Блиц — награды откроются сами.</p>
    <div class="ach-grid">${ACH.map(a=>{const on=store.get('ach:'+a.id,'0')==='1';
      return `<div class="ach ${on?'got':''}"><div class="ico">${on?a.ico:'🔒'}</div><div class="t">${a.t}</div><div class="d">${a.d}</div></div>`;}).join('')}</div>`;
}

/* ================= ВКЛАДКИ / HUD-СБОРКА ================= */
function buildHUD(){
  const host=$('#hud');
  host.innerHTML=`
    <div class="lvl"><div class="lvl-badge" id="lvl-badge"><span id="lvl-num">1</span></div>
      <div class="lvl-meta"><span class="lvl-rank" id="lvl-rank"></span><span class="lvl-sub" id="lvl-sub"></span></div></div>
    <div class="xpwrap"><div class="xpbar"><div class="xpfill" id="xpfill"></div></div><div class="xptext" id="xptext"></div></div>
    <div class="combo" id="combo">🔥 0</div>
    <button class="sound-btn" id="sound-btn" title="Звук">${soundOn?'🔊':'🔇'}</button>`;
  $('#sound-btn').onclick=()=>{ soundOn=!soundOn; store.set('sound',soundOn?'1':'0'); $('#sound-btn').textContent=soundOn?'🔊':'🔇'; if(soundOn)sCorrect(); };
}
function switchView(name){
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.dataset.view===name));
  document.querySelectorAll('.view').forEach(x=>x.classList.remove('active'));
  const v=$('#view-'+name); if(v)v.classList.add('active');
  store.set('lastView',name); window.scrollTo(0,0);
  if(name!=='blitz') stopBlitz();
  if(name==='ach') renderAch();
}

function init(){
  buildHUD(); updateHUD(); buildTrainer(); buildBlitzStart(); renderAch();
  // вкладки
  document.querySelectorAll('.tab').forEach(t=>t.onclick=()=>switchView(t.dataset.view));
  // обновить счётчик заданий на вкладке тренажёра
  // шторка
  const drawer=$('#drawer'),overlay=$('#overlay');
  if(drawer){ $('#open-ref').onclick=()=>{drawer.classList.add('open');overlay.classList.add('open');};
    const close=()=>{drawer.classList.remove('open');overlay.classList.remove('open');};
    $('#close-ref').onclick=close; overlay.onclick=close; }
  // level-up закрытие
  const ov=$('#lvlup-ov'); ov.querySelector('button').onclick=()=>ov.classList.remove('show');
  ov.onclick=e=>{if(e.target===ov)ov.classList.remove('show');};
  document.addEventListener('keydown',e=>{ if(e.key==='Escape'){ if(drawer)drawer.classList.remove('open'); if(overlay)overlay.classList.remove('open'); ov.classList.remove('show'); }});
  // восстановить вкладку
  switchView(store.get('lastView','learn'));
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
})();
