/* =====================================================================================
   Flutter: the final demo. Everything designed so far, in four parts:
   I Tuesday (one problem, start to finish) · II Thursday (memory, bets, sketches, transfer)
   III A month later (measuring, memory, modes) · IV Behind the board (how it works, what was cut)
   ===================================================================================== */

/* ---------- demo chrome: features shown, backstage log, chapters ---------- */
const FEATS=[
['0.1','Stillness while you write'],['0.2','hold and lift'],['0.3','weigh: odds on two places'],['0.4','Looking back over your moves'],['0.5','retract: “I was wrong”'],['0.6','A spotlight only while he points'],['0.7','Called and dismissed'],['0.8','Code runs when you pause'],
['1.1','Attention before speech'],['1.2','Orientation as a tiny signal'],['1.3','The guess lands in the distribution'],['1.4','The board finds the smallest failing case'],['1.5','Requests turn into the thing they ask for'],['1.6','Objects never redraw, they move'],['1.7','A held idea survives the night'],['1.8','He bets too'],['1.9','Restraint rules'],
['2.1','Guess first, with odds'],['2.2','Hint ladder with fading'],['2.3','Productive failure'],['2.4','The move library, in your words'],['2.5','Cold opens'],['2.6','“Which problem is this like?”'],['2.7','Transfer probes'],['2.8','A look-back worth doing'],['2.9','Telling whether you’re improving'],['2.10','Habits worth breaking'],
['3.1','The first character decides who you’re talking to'],['3.2','Coach notes age'],['3.3','Path view'],['3.4','Branches'],['3.5','The sticky unknown'],['3.6','Hand sketching, tidied on request'],['3.7','Colour only for meaning, type system B'],['3.8','Calm motion and screen readers'],['3.9','Removed on purpose'],
['4.1','Bring any problem'],['4.2','Verified specs and tests'],['4.3','Interview mode'],['4.4','Everything is an event log'],['4.5','Export'],['4.6','Research mode'],['4.7','Laptop, tablet and phone'],['4.8','Pair mode'],
['5.1','The action vocabulary'],['5.2','A figure language, not raw SVG'],['5.3','The architecture'],['5.4','Silence is a tool'],['5.5','Several agents, one voice'],['5.6','Guardrails: the idea stays yours'],['5.7','Memory you can read and edit'],['5.8','What “alive” means'],['5.9','The board knows it’s a tool'],['5.10','An evaluation harness'],
['cut','The cut list']];
const shown=new Set();let ftagT=0;
function feat(...codes){codes.forEach(c=>shown.add(c));const el=$('ftag');el.classList.remove('on');clearTimeout(ftagT);
  ftagT=setTimeout(()=>{el.innerHTML=codes.map(c=>{const f=FEATS.find(x=>x[0]===c);return `<span><b>${c==='cut'?'':c}</b>${f?f[1]:''}</span>`;}).join('');el.classList.add('on');},250);
  $('fcount').textContent=`${shown.size} of ${FEATS.length} shown`;}
const escH=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function bs(who,txt){const L=$('bslog');const d=document.createElement('div');d.className='bl';d.innerHTML=`<span class="who ${who}">${who}</span><span class="t">${escH(txt)}</span>`;L.appendChild(d);while(L.children.length>7)L.firstChild.remove();}
window.ariaSay=t=>{$('aria').textContent=t;if(window.showAria)bs('aria',t);};

const CH=[];const chap=(act,title,fn)=>CH.push({act,title,fn});let curCh=0;
const ACTS={1:'Tuesday',2:'Thursday',3:'A month later',4:'Behind the board'},RN={1:'I',2:'II',3:'III',4:'IV'};
function showChapter(i){const c=CH[i];$('chlabel').textContent=`${RN[c.act]} · ${ACTS[c.act]} · ${i+1}. ${c.title}`;[...$('menu').querySelectorAll('a')].forEach((a,k)=>a.classList.toggle('cur',k===i));}
function buildMenu(){let h='',last=0;CH.forEach((c,i)=>{if(c.act!==last){h+=`<div class="act">${RN[c.act]} · ${ACTS[c.act]}</div>`;last=c.act;}h+=`<a data-i="${i+1}"><i>${i+1}</i>${c.title}</a>`;});
  $('menu').innerHTML=h;$('menu').onclick=e=>{const a=e.target.closest('a');if(a)go(+a.dataset.i);};}
function go(n){n=Math.max(1,Math.min(CH.length,n));location.hash='ch'+n+['fast','clean'].filter(k=>location.hash.includes(k)).map(k=>'-'+k).join('');location.reload();}
function setPause(p){window.paused=p;$('bPause').textContent=p?'play':'pause';}
addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('[contenteditable]'))return;
  if(e.key==='ArrowRight'){e.preventDefault();go(curCh+2);}else if(e.key==='ArrowLeft'){e.preventDefault();go(curCh);}
  else if(e.key===' '){e.preventDefault();setPause(!window.paused);}
  else if(e.key==='b'||e.key==='B'){document.body.classList.toggle('bs-on');}
  else if(e.key==='m'||e.key==='M'){window.calm=!window.calm;bs('board',`calm motion ${window.calm?'on':'off'}`);}
  else if(e.key==='Escape'){$('menu').classList.remove('on');}});
$('bPrev').onclick=()=>go(curCh);$('bNext').onclick=()=>go(curCh+2);$('bPause').onclick=()=>setPause(!window.paused);$('bBs').onclick=()=>document.body.classList.toggle('bs-on');
$('chlabel').onclick=()=>$('menu').classList.toggle('on');
document.addEventListener('click',e=>{if(!e.target.closest('#menu')&&e.target.id!=='chlabel')$('menu').classList.remove('on');});

// fast-forward: when catching up to a chapter, text appears at once
const _write=write;write=async(el,ms,who)=>{if(speed>20){el.querySelectorAll('.c').forEach(c=>c.classList.add('on'));return;}return _write(el,ms,who);};

/* ---------- small pieces the chapters use ---------- */
const HANDB=document.createElement('div'); // the board's own hand: it writes without moving the butterfly
const PX=(n,svg)=>n*svg.viewBox.baseVal.width/680;
const REF={};
function cbox(parent){return parent.querySelector(':scope > .coach')||(()=>{const d=document.createElement('div');d.className='coach chalk';parent.appendChild(d);return d;})();}
// the board's voice: a small graphite caption
async function gsay(parent,src,cls=''){const d=document.createElement('div');d.className='gcap '+cls;addChars(d,src);parent.appendChild(d);relayout();await write(d,13,HANDB);return d;}
// "/ ..." is a request to the board; once the board acts, the words shrink into the caption of what they made
async function asked(parent,src){const d=you(parent,'/ '+src,'req');await write(d);bs('board',`request ← “${src}”`);await sleep(350);d.classList.add('shrunk');await sleep(700);relayout();return d;}
// "? ..." is for the coach
async function askC(parent,src){const d=you(parent,'? '+src,'ask');await write(d);bs('board','“?” at the start: this line is for the coach');return d;}
// a note he starts and abandons the moment you start typing
async function cutNote(parent,src){const box=cbox(parent);nubTo(nubC,box.lastElementChild||box,!!box.lastElementChild);await sleep(300);
  const p=document.createElement('p');addChars(p,src);box.appendChild(p);const cs=[...p.querySelectorAll('.c')],h={stop:false};
  h.done=(async()=>{nubC.classList.remove('still');nubC.classList.add('writing');let k=0;for(const c of cs){if(h.stop)break;c.classList.add('on');if(++k%4===0)nubTo(nubC,c);await sleep(48);}
    nubC.classList.remove('writing');p.style.transition='opacity .8s, filter .8s';p.style.opacity=0;p.style.filter='blur(2px)';await sleep(900);p.remove();relayout();rest(box);})();return h;}
function sealed(parent,label,v){const box=cbox(parent);const s=document.createElement('div');s.className='sealed';s.innerHTML=`<span>${label}</span><span class="v">${v}</span>`;box.appendChild(s);relayout();nubTo(nubC,s);
  requestAnimationFrame(()=>s.classList.add('on'));return{el:s,open(){s.classList.add('open');}};}
// a held guess leaves its word and settles inside the chart as a thin line
const histX=v=>60+(v-4+.5)*(840/29);
async function landGuess(fromEl,svg,vx,label,c,cls='',left=false){
  const b=board.getBoundingClientRect(),f=fromEl.getBoundingClientRect(),s=svg.getBoundingClientRect(),k=s.width/svg.viewBox.baseVal.width;
  const x0=f.left-b.left+f.width/2,y0=f.top-b.top+f.height/2,x1=s.left-b.left+vx*k,y1=s.top-b.top+70*k;
  camTo(s.top+scrollY+s.height*.4);fromEl.classList.remove('held');
  const d=document.createElement('div');d.className='flyer '+cls;d.style.left=x0+'px';d.style.top=y0+'px';board.appendChild(d);
  const t0=performance.now(),dur=1600/speed,cx=(x0+x1)/2+(x1>x0?-90:90),cy=Math.min(y0,y1)-140;
  for(;;){const u=Math.min(1,(performance.now()-t0)/dur),e=ease(u),q=1-e;d.style.left=(q*q*x0+2*q*e*cx+e*e*x1)+'px';d.style.top=(q*q*y0+2*q*e*cy+e*e*y1)+'px';if(u>=1)break;await new Promise(r=>setTimeout(r,16));}
  const g=G(svg,'chalkF');P(g,`M${vx} 70 L${vx} 270`,c,2.4);const t=T(g,left?vx-8:vx+8,62,label,c,PX(15,svg),left?'end':'start','Newsreader',true);halo(t);
  d.style.transition='opacity .7s';d.style.opacity=0;setTimeout(()=>d.remove(),800);await drawIn(g);}
function pastCard(parent,title,date,draw){const d=document.createElement('div');d.className='pcard';d.innerHTML=`<b>${title}</b>${date}`;
  if(draw){const sv=document.createElementNS(NS,'svg');d.appendChild(sv);draw(sv);sv.querySelectorAll('.dr').forEach(e=>{e.dataset.d=1;e.style.opacity=e.dataset.op||1;});}
  parent.appendChild(d);relayout();requestAnimationFrame(()=>d.classList.add('on'));return d;}
const faintLink=(a,b)=>mark(g=>{const p=rel(a),q=rel(b);
  if(Math.abs(p.x-q.x)<60){const x=Math.min(p.x,q.x)-12,y1=p.y+p.h/2,y2=q.y+14;P(g,`M${p.x-4} ${y1} C${x-26} ${y1} ${x-26} ${y2} ${q.x-4} ${y2}`,K.faint,1.2);return;}
  const toLeft=q.r<p.x,x1=toLeft?p.x-8:p.r+8,y1=p.y+Math.min(p.h,40)/2,x2=toLeft?q.r+8:q.x-8,y2=q.y+16;P(g,`M${x1} ${y1} C${(x1+x2)/2} ${y1} ${(x1+x2)/2} ${y2} ${x2} ${y2}`,K.faint,1.2);});
async function shelve(parent,txt){const c=document.createElement('div');c.className='mcard grow';c.innerHTML='<span class="k">a move, in your words</span>';const sp=document.createElement('span');sp.textContent=txt;c.appendChild(sp);parent.appendChild(c);relayout();await sleep(2000);
  const r=c.getBoundingClientRect(),sh=$('shelf');sh.classList.add('on');const sr=sh.getBoundingClientRect();
  c.style.transition='transform 1.3s cubic-bezier(.5,0,.2,1),opacity 1.3s';c.style.transformOrigin='0 50%';c.style.transform=`translate(${sr.left-r.left}px,${sr.top+sr.height/2-r.top-r.height/2}px) scale(.12)`;c.style.opacity=0;await sleep(1300);c.remove();relayout();
  REF.moves=(REF.moves||11)+1;sh.textContent=`moves · ${REF.moves}`;sh.classList.add('glow');setTimeout(()=>sh.classList.remove('glow'),1500);}
function selectEl(el){const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);}
// orientation: he turns to face something without flying
async function orient(el,ms=2200){const q=rel(el);BF.S.aim={x:q.x+q.w/2,y:q.y+q.h/2};BF.S.lastCmd=performance.now();await sleep(ms);if(!BF.S.beam)BF.S.aim=null;}
async function showKey(t){const k=$('keycap');k.textContent=t;k.classList.add('on');await sleep(1100);k.classList.remove('on');await sleep(300);}
async function skipNote(t){const k=$('skip');k.textContent=t;k.classList.add('on');await sleep(1500);k.classList.remove('on');await sleep(400);}
async function flickAway(){const x=parseFloat(nubC.style.left)+19,y=parseFloat(nubC.style.top);
  const m=await mark(g=>{P(g,`M${x-30} ${y+40} Q${x+10} ${y+16} ${x+80} ${y-26}`,K.faint,1.4);});
  coachAway=true;nubC.classList.add('away');await flyC(board.clientWidth-62,visTop()+innerHeight*.2);if(m)unmark(m);}
async function callBack(x,y){const rp=document.createElement('div');rp.className='ripple';rp.style.left=x+'px';rp.style.top=y+'px';board.appendChild(rp);setTimeout(()=>rp.remove(),1000);
  coachAway=false;nubC.classList.remove('away');await flyC(x+22,y-12);}
async function liftAt(e){const r=rel(e);await flyC(r.r+12,r.y+r.h/2);await beam(r.r,r.y+r.h/2,900);e.classList.remove('held');e.classList.add('glint');await sleep(1000);e.classList.remove('glint');}
// branch: the block slides over and the new attempt opens beside it (moved, never redrawn)
async function forkBeside(a,cap,src,dots){const r0=a.getBoundingClientRect();const grid=document.createElement('div');grid.className='split';a.before(grid);grid.appendChild(a);
  const b=codeBox(grid,cap,src,{dots});b.classList.add('grow');const r1=a.getBoundingClientRect();a.style.transition='none';a.style.transform=`translate(${r0.left-r1.left}px,${r0.top-r1.top}px)`;relayout();
  await new Promise(r=>setTimeout(r,40));a.style.transition='transform 1s cubic-bezier(.5,0,.2,1)';a.style.transform='none';await sleep(1100);a.style.transition='';a.style.transform='';relayout();return b;}
function htmlBlock(parent,cls,html){const d=document.createElement('div');d.className=cls;d.innerHTML=html;parent.appendChild(d);relayout();follow(d);return d;}
async function figRow(draw){const f=row();f.M.innerHTML='<div class="fig"><svg></svg></div>';const sv=f.M.querySelector('svg');const api=draw(sv);relayout();follow(f);await drawIn(sv);return{f,sv,api};}

/* coach notes age once you've moved past them (3.2) */
setInterval(()=>{const rs=[...board.querySelectorAll('.row')],n=rs.length;rs.forEach((r,i)=>r.querySelectorAll(':scope > .side-l > .coach, :scope > .side-r > .coach').forEach(c=>c.classList.toggle('aged',i<n-3)));},700);
/* the sticky unknown (3.5) */
setInterval(()=>{const el=REF.sticky,s=$('sticky');if(!el||!el.isConnected||document.body.classList.contains('pathview')){s.classList.remove('on');return;}s.classList.toggle('on',el.getBoundingClientRect().bottom<60);},250);

/* a new day: clear the board, show the date */
async function day(d,s){const rows=[...board.querySelectorAll('.row')];
  if(rows.length){rows.forEach(r=>{r.style.transition='opacity .8s';r.style.opacity=0;});marks.forEach(m=>{m.g.style.transition='opacity .8s';m.g.style.opacity=0;});await sleep(900);rows.forEach(r=>r.remove());marks.splice(0).forEach(m=>m.g.remove());}
  for(const k in embers)delete embers[k];REF.sticky=null;coachAway=false;nubC.classList.remove('away');window.calm=false;
  scrollTo(0,0);sizeOv();const dc=$('daycard');dc.querySelector('.d').textContent=d;dc.querySelector('.s').textContent=s||'';dc.classList.add('on');await sleep(2100);dc.classList.remove('on');await sleep(700);
  flyC(board.clientWidth*.72,innerHeight*.3);}

/* path view (3.3) and the replay scrubber (4.4) */
async function pathView(label){bs('board','zoom(session) · first lines only, dead ends faint, your moves marked, the branch split');
  const keep=scrollY;document.body.classList.add('pathview');scrollTo(0,0);await sleep(80);
  const H=board.scrollHeight,avail=innerHeight-140-(document.body.classList.contains('bs-on')?150:0),k=Math.max(.15,Math.min(.42,avail/H));
  board.style.transformOrigin='50% 0';board.style.transition='transform 1.3s cubic-bezier(.5,0,.2,1)';board.style.transform=`scale(${k.toFixed(3)})`;nubC.style.opacity=0;await sleep(1800);
  bs('log','replay from the event log: the board rebuilt in order');
  const sc=$('scrub'),fi=sc.querySelector('.fi'),dt=sc.querySelector('.dt');$('scR').textContent=label;sc.classList.add('on');
  const rows=[...board.querySelectorAll('.row')];rows.forEach(r=>{r.style.transition='opacity .3s';r.style.opacity=.06;});await sleep(600);
  for(let i=0;i<rows.length;i++){rows[i].style.opacity=1;const p=((i+1)/rows.length*100).toFixed(1)+'%';fi.style.width=p;dt.style.left=p;await sleep(330);}
  await sleep(1000);sc.classList.remove('on');board.style.transform='none';await sleep(1400);
  board.style.transition='';board.style.transform='';document.body.classList.remove('pathview');nubC.style.opacity='';rows.forEach(r=>{r.style.transition='';r.style.opacity='';});scrollTo(0,keep);relayout();}

/* ---------- figures new to this demo ---------- */
function monthFig(svg){svg.setAttribute('viewBox','0 0 940 330');const g=G(svg,'chalkF'),X0=70,Y0=262,W=300,H=210,xm=p=>X0+(p-.5)/.5*W,ym=v=>Y0-(v-.3)/.7*H,s=n=>PX(n,svg);
  P(g,ln(X0,Y0-H-6,X0,Y0,.3),K.faint,1.4);P(g,ln(X0,Y0,X0+W+8,Y0,.3),K.faint,1.4);
  const dg=P(g,`M${xm(.5)} ${ym(.5)} L${xm(1)} ${ym(1)}`,K.faint,1.3);dg.setAttribute('stroke-dasharray','4 8');
  T(g,X0,Y0-H-20,'how often you were right',K.soft,s(13),'start','Newsreader',true);T(g,X0+W/2,Y0+44,'how sure you said you were',K.soft,s(13),'middle','Newsreader',true);
  [[.5,'50%'],[.7,'70%'],[.9,'90%']].forEach(([p,t])=>T(g,xm(p),Y0+20,t,K.soft,s(12)));
  const last=[[.55,.41],[.65,.47],[.75,.55],[.85,.6],[.95,.69]],now=[[.55,.53],[.65,.62],[.75,.71],[.85,.8],[.95,.89]];
  P(g,last.map((q,i)=>(i?'L':'M')+xm(q[0])+' '+ym(q[1])).join(' '),K.faint,1.6);last.forEach(q=>{const c=el(g,'circle',{cx:xm(q[0]),cy:ym(q[1]),r:4,fill:K.faint});c.classList.add('dr');c.style.opacity=0;c.dataset.quick=1;});
  P(g,now.map((q,i)=>(i?'L':'M')+xm(q[0])+' '+ym(q[1])).join(' '),K.chalk,2.2);now.forEach(q=>{const c=el(g,'circle',{cx:xm(q[0]),cy:ym(q[1]),r:4.5,fill:K.chalk});c.classList.add('dr');c.style.opacity=0;c.dataset.quick=1;});
  T(g,xm(.95)+10,ym(.69)+4,'November',K.faint,s(12),'start','Newsreader',true);T(g,xm(.95)+10,ym(.89)+4,'December',K.chalk,s(12),'start','Newsreader',true);
  const RX=500;T(g,RX,40,'this month, against last',K.soft,s(13),'start','Newsreader',true);
  [['average hint rung','2.4','1.6'],['moves you made before he named them','3','7'],['time to your first example','6 min','2 min']].forEach(([l,a,b],i)=>{const y=96+i*62;
    T(g,RX,y,l,K.soft,s(13),'start');T(g,RX,y+30,a,K.faint,s(20),'start');T(g,RX+92,y+30,'→',K.faint,s(18),'start');T(g,RX+128,y+30,b,K.chalk,s(20),'start');});
  T(g,RX,300,'also: Brier 0.21 → 0.15 · transfer probes 2 of 2 · his notes per hour 14 → 9',K.soft,s(11.5),'start');}
function phaseFig(svg){svg.setAttribute('viewBox','0 0 940 220');const g=G(svg,'chalkF'),X0=40,X1=900,x=m=>X0+m/24.2*(X1-X0),s=n=>PX(n,svg);
  const ph=[['understanding',0,2,.12],['coding',2,13,.2],['checking',13,18,.07],['planning',18,20.5,.1],['coding',20.5,24.2,.2]];
  ph.forEach(([n,a,b,o])=>{wash(g,x(a)+2,92,x(b)-x(a)-4,56,'#ebe8e2',o,8);P(g,rr(x(a)+2,92,x(b)-x(a)-4,56,8),K.faint,1.2);if(x(b)-x(a)>110)T(g,(x(a)+x(b))/2,126,n,K.chalk,s(13),'middle','Newsreader',true);else T(g,(x(a)+x(b))/2,172,n,K.soft,s(11.5),'middle','Newsreader',true);});
  [0,5,10,15,20].forEach(m=>T(g,x(m),206,m+' min',K.faint,s(11)));
  const fe=P(g,`M${x(13)} 84 L${x(13)} 156`,K.a,2.2);T(g,x(13)+6,172,'first example',K.a,s(12),'start','Newsreader',true);
  P(g,`M${x(2)+4} 70 L${x(2)+4} 62 L${x(13)-4} 62 L${x(13)-4} 70`,K.soft,1.4);T(g,(x(2)+x(13))/2,50,'11 minutes of code before any example',K.soft,s(13),'middle','Newsreader',true);}
function archFig(svg){svg.setAttribute('viewBox','0 0 940 430');const g=G(svg,'chalkF'),s=n=>PX(n,svg);
  const N=(x,y,w,h,t,sub,c=K.chalk,dash=false)=>{const p=P(g,rr(x,y,w,h,12),c,dash?1.5:2);if(dash)p.setAttribute('stroke-dasharray','5 7');T(g,x+w/2,y+h/2-(sub?2:-6),t,c,s(15),'middle');if(sub)T(g,x+w/2,y+h/2+20,sub,K.soft,s(11.5),'middle','Newsreader',true);};
  N(20,170,150,74,'the board','sends events');N(240,170,170,74,'gate','Haiku 5.5 · cheap');N(480,170,190,74,'coach','Opus 5.5 · streamed',K.coach);
  N(480,40,190,60,'skeptic','hidden · checks each note',K.p,true);N(730,40,170,60,'librarian','hidden · memory',K.a,true);
  N(730,178,180,60,'worker','Pyodide · timeout');N(240,330,170,60,'event log','memory · replay · metrics');
  flow(g,170,207,240,207,K.soft);flow(g,410,207,480,207,K.soft);T(g,445,196,'wake',K.soft,s(11),'middle','Newsreader',true);
  P(g,arr(325,170,325,124),K.soft,1.6);T(g,325,112,'stay silent (most events)',K.soft,s(11.5),'middle','Newsreader',true);
  P(g,arr(560,170,560,104),K.soft,1.5);P(g,arr(590,104,590,170),K.soft,1.5);
  P(g,arr(760,100,672,180),K.soft,1.5);flow(g,670,207,730,207,K.soft);T(g,700,196,'run',K.soft,s(11),'middle','Newsreader',true);
  P(g,'M575 244 C575 302 95 302 95 248'+hd(95,290,95,248),K.coach,1.6);T(g,335,276,'tool calls, carried out as they stream',K.coach,s(11.5),'middle','Newsreader',true);
  P(g,'M50 244 C50 362 140 360 238 360'+hd(200,360,238,360),K.soft,1.5);
  const tg=document.createElementNS(NS,'g');svg.appendChild(tg);
  const toB=(x,y)=>{const b=board.getBoundingClientRect(),r=svg.getBoundingClientRect(),k=r.width/940;return[r.left-b.left+x*k,r.top-b.top+y*k];};
  const tok=c=>{const t=el(tg,'circle',{cx:95,cy:207,r:7,fill:c},true);glowOn(t,c);return t;};
  return{async quiet(){const t=tok('#fff');await moveTok(t,'M95 207 L325 207',900,tg);await moveTok(t,'M325 207 L325 128',700,tg);t.style.transition='opacity .6s';t.style.opacity=0;await sleep(700);t.remove();},
    async wake(){const t=tok('#fff');await moveTok(t,'M95 207 L325 207 L575 207',1400,tg);
      bs('coach','tool_use starts → the butterfly flies now');const[bx,by]=toB(575,150);flyC(bx-19,by-30);
      await moveTok(t,'M575 207 L560 170 L560 108',700,tg);bs('skeptic','note checked: true, and gives nothing away ✓');t.setAttribute('fill',K.g);glowOn(t,K.g);await moveTok(t,'M590 108 L590 207',700,tg);
      await moveTok(t,'M575 244 C575 302 95 302 95 248',1500,tg);t.style.transition='opacity .6s';t.style.opacity=0;await sleep(700);t.remove();}};}

/* ---------- text the chapters show ---------- */
const TESTS5=`assert longest("abcabcbb") == 3
assert longest("bbbbb") == 1
assert longest("pwwkew") == 3
assert longest("") == 0
[[assert longest("aA") == 2|t5]]`;
const SOL_BUG=`def longest(s):
    seen, left, best = {}, 0, 0
    for i, ch in enumerate(s):
        if ch in seen:
            [[left = seen[ch] + 1|bugL]]
        seen[ch] = i
        [[best = max(best, i - left + 1)|bestL]]
    return best`;
const BRUTE=`def longest(s):
    best = 0
    for i in range(len(s)):
        for j in range(i, len(s)):
            if len(set(s[i:j+1])) == j - i + 1:
                best = max(best, j - i + 1)
    return best`;
const MEMORY_HTML=`<h3>What he remembers</h3><div class="sub">You can read and edit all of it. Deleting a line deletes it.</div>
<h4>Moves, in your words</h4>
<div class="it"><span>Windows only move forward: on a repeat, jump left past the old copy.</span><span>next in 9 days</span></div>
<div class="it"><span>A condition changes which runs survive. Find the stopping set.</span><span>next in 21 days</span></div>
<div class="it"><span>Make it small and play it out.</span><span>next in 60 days</span></div>
<h4>Bets</h4><div class="it"><span>38 bets. When you say 70%, you’re right 71% of the time.</span><span>Brier 0.15</span></div>
<h4>Habits</h4><div class="it"><span>Code before an example</span><span>3 in October · 1 in November</span></div>
<div class="it" data-del><span>Gets tense when a timer is showing</span><span>noticed Oct 30</span></div>
<h4>Problem history</h4><div class="it"><span>LRU cache · Dice, conditioned · Longest run without repeats · Aisles · How many fives? · Retries · Every face</span><span>7 problems</span></div>`;
const VOCAB_HTML=`<h3>The action vocabulary</h3><div class="sub">Everything he does is a tool call the board carries out. Every call reports back, failures included (“timeout after 2 s”).</div>
<table><tr><th>Group</th><th>Tools</th><th>Who may call them</th></tr>
<tr><td>Speak</td><td><code>write_note · retract · ask_bet · seal_bet</code></td><td>coach</td></tr>
<tr><td>Attend</td><td><code>look · point · weigh · hold · lift · look_back · rest</code></td><td>coach</td></tr>
<tr><td>Mark</td><td><code>mark(underline | circle | tick | cross)</code></td><td>coach; in the centre column, marks only</td></tr>
<tr><td>Make</td><td><code>spawn_spec · spawn_editor · run · fuzz · simulate · chart</code></td><td>board, on request</td></tr>
<tr><td>Draw</td><td><code>figure · animate · tidy</code></td><td>board, on request</td></tr>
<tr><td>Arrange</td><td><code>arrange · branch · link · zoom</code></td><td>board, on request</td></tr></table>
<div class="sub" style="margin:12px 0 0">Anchors are a block id plus a quote, <code>{block: "b7", exact: "seen[ch]", prefix: "if ", suffix: " >= left"}</code>, so marks follow your edits.</div>`;
const EVAL_HTML=`<h3>Replaying 40 recorded sessions</h3><div class="sub">Every prompt or model change runs against real sessions before it ships.</div>
<table><tr><th>Score</th><th class="n">prompt v12</th><th class="n">v13</th></tr>
<tr><td>Ideas given away (the Skeptic missed them)</td><td class="n bad">2</td><td class="n ok">0</td></tr>
<tr><td>Notes written while you were in flow</td><td class="n">3</td><td class="n ok">1</td></tr>
<tr><td>Notes per minute</td><td class="n">0.31</td><td class="n">0.27</td></tr>
<tr><td>Average hint rung</td><td class="n">1.8</td><td class="n">1.6</td></tr>
<tr><td>Factual errors caught by the Skeptic</td><td class="n">5</td><td class="n">4</td></tr>
<tr><td>Silences chosen, each with a reason</td><td class="n">212</td><td class="n">240</td></tr></table>`;
const EXPORT_HTML=`<h3>Longest run without repeats</h3><div class="sub">Tuesday, November 3 · 34 minutes · a look-back card</div>
<h4>The path</h4><div class="it"><span>Brute force, O(n²) → a window → abba broke it → left must never move back</span><span>2 dead ends</span></div>
<h4>The move, in your words</h4><div class="it"><span>Windows only move forward: on a repeat, jump left past the old copy, never back.</span><span></span></div>
<h4>The bet</h4><div class="it"><span>He bet on the empty string. It was abba. He crossed it out.</span><span></span></div>
<div class="fmt"><span>Markdown, with math and code</span><span>figures as SVG</span><span>longest.py, with its tests</span><span>a replay link (later)</span></div>`;
const DEVICES_HTML=`<div><div class="dev lap"><div class="scr"><b>Longest run without repeats</b><br>def longest(s):<br>&nbsp;&nbsp;seen, left, best = {}, 0, 0<br>&nbsp;&nbsp;…<br><span class="cc">Two lines could do it. My odds:</span></div></div><div class="lbl">laptop · solving and code</div></div>
<div><div class="dev"><div class="scr"><b>Every face</b><svg viewBox="0 0 200 110"><path d="M14 30 Q40 22 70 31 Q74 55 66 74 Q40 80 16 72 Q10 50 14 30Z M110 28 Q140 24 168 30 Q172 52 166 72 Q140 78 112 70 Q106 50 110 28Z M72 50 Q90 46 108 50 M100 44 L108 50 L100 56" fill="none" stroke="#ebe8e2" stroke-width="2" stroke-linecap="round"/><text x="42" y="56" fill="#ebe8e2" font-size="13" text-anchor="middle" font-family="Instrument Sans">k seen</text><text x="139" y="56" fill="#ebe8e2" font-size="13" text-anchor="middle" font-family="Instrument Sans">k+1</text></svg></div></div><div class="lbl">tablet with a pen · sketch first</div></div>
<div><div class="dev ph"><div class="scr"><b>Today · 1 minute</b><br><br>A coin is flipped until two heads in a row. Expected flips?<div class="bet">~ 6, 60%</div><br><span class="cc">Sealed. See you tonight.</span></div></div><div class="lbl">phone · cold open, bets, cards</div></div>`;
const CUT=[['Praise, streaks, XP, badges, leaderboards','“Great job!” in another form'],['A chat sidebar','the board is the conversation'],['Autocomplete in the centre column','it takes the idea before you have it'],['A second visible agent','the Skeptic and the Librarian stay offstage'],
 ['A daily progress dashboard','once a month, after the silent problem'],['Sound effects','maybe one quiet chalk tick, off by default'],['A face on the butterfly','his meaning is where he goes and what he lights'],['Nagging notifications','at most one a day, only if you turn it on'],
 ['Voice conversation, for now','speaking aloud breaks the quiet board'],['Scraping paid problem sets','original specs in that style instead'],['Growing brighter as he’s needed less','he asked for the opposite'],
 ['The hesitation wavy underline','removed: the board must not hold opinions'],['The repeated-term flash','removed: noise; the Librarian keeps the data'],['Choice buttons for bets','removed: bets are typed inline, “~20, 60%”'],['The dashed line from a note to a word','removed: the beam does it'],['The light trail on fast flights','optional: a flight reads without it'],['Box captions after the first time','removed once you know the editor']];

/* =====================================================================================
   I · TUESDAY: one problem, start to finish
   ===================================================================================== */
chap(1,'Bring a problem',async()=>{
  await day('Tuesday, November 3','a new problem');
  feat('3.7');bs('board','palette: Lamplight · type: system B · colour only where it means something');
  let r=row();const t=you(r.M,'Longest run without repeats','title');await write(t,55);
  const p0=you(r.M,'given a string, find the longest stretch where no character repeats');await write(p0);
  feat('3.1','1.5');await asked(r.M,'make this a proper problem, with tests');
  feat('4.1');bs('board','spawn_spec · first a hidden reference solution and a brute-force oracle, offstage');
  const spec=card(r.M,'spec grow');
  line(spec,'Longest substring without repeating characters','spec-t');
  line(spec,'Given a string $s$, return [[the length of the longest substring of $s$ that contains no repeated character|unk]].','spec-p');
  line(spec,'Examples','spec-h');
  [['"abcabcbb"','3','"abc"'],['"bbbbb"','1','"b"'],['"pwwkew"','3','"wke"; "pwke" is not a substring']].forEach(([i,o,w])=>line(spec,`s = ${i}  →  ${o}    ${w}`,'spec-ex'));
  line(spec,'Constraints','spec-h');line(spec,'$0 \\le |s| \\le 5 \\cdot 10^4$; letters, digits, symbols and spaces','spec-p');
  relayout();await outline(spec);await write(spec,5,HANDB);
  feat('4.2');const tr=row();const tests=codeBox(tr.M,'tests',TESTS5,{dots:5});tests.classList.add('grow');relayout();await write(tests,7,HANDB);
  bs('board','reference = oracle on the 4 examples and on 1,000 random strings ✓');
  bs('board','test 5 depends on something the statement doesn’t say → marked unverified');
  tests.querySelector('.res').innerHTML='<span class="g">4 verified · test 5 unverified</span>';
  await gsay(tr.M,'I couldn’t verify test 5: the statement doesn’t say whether “a” and “A” are the same character. Is that what it asks?','q');
  await sleep(700);const yes=you(tr.M,'Yes, and case matters: “a” and “A” are different.');await write(yes);
  tests.querySelector('.res').innerHTML='<span class="p">✓ 5 tests, each checked against a brute-force oracle</span>';bs('board','test 5 verified ✓ · the reference stays hidden');
  await sleep(400);camTo(docY($('unk')));await underline('unk',K.a);bs('board','event · you underlined the unknown');
  REF.sticky=$('unk');$('sticky').innerHTML='<b>the unknown</b>the length of the longest substring with no repeated character';feat('3.5');
  feat('2.6');await coach(tr.Rt,'Before you start: which earlier problem is this most like?');
  await sleep(500);const an=await answer(tr.Rt,'The LRU cache? It also keeps a window of recent things.');
  const pc=pastCard(tr.Rt,'LRU cache','October 21');await sleep(400);await faintLink(an,pc);
  bs('librarian','linked to “LRU cache” (Oct 21) · shown only because you named it');
});

chap(1,'He waits',async()=>{
  let r=row();
  const b1=you(r.M,'Brute force: try every start, extend until a repeat. $O(n^2)$, too slow for $5 \\cdot 10^4$.');await write(b1);
  feat('0.1','5.4');bs('board','event · block_committed');await sleep(900);bs('board','event · paused(2.4 s) after a clean line');
  bs('gate','stay silent · a long pause after a clean line means thinking, not stuck');await sleep(1900);
  const b2=you(r.M,'Faster: keep a [[window|win]] of distinct characters. When a repeat comes in, ');b2.classList.add('mv');await write(b2);
  const seg=document.createElement('span');addChars(seg,'clear it and start again');b2.appendChild(seg);await write(seg,42);
  await sleep(1100);await erase(seg);bs('board','event · deleted(“clear it and start again”)');await sleep(1500);
  bs('board','event · paused(6.1 s)');bs('gate','wake the coach · a long pause, a deletion, circling back: stuck');
  feat('1.1','5.3');bs('coach','tool_use: point(window) · the body leaves now, before any words exist');
  const q=rel($('win'));const go_=flyC(colR(b2)+9,q.y+q.h/2);await sleep(750);bs('coach','first text token at 720 ms · the note writes as he lands');await go_;
  feat('2.3','2.2');await coach(r.Rt,'When the window breaks at $\\texttt{abca}$, what do you already know about $\\texttt{bca}$?');
  bs('coach','hint ladder · rung 1 → 2, a specific question · “sliding window” stays unnamed');await sleep(1300);
  feat('1.2');selectEl($('win'));bs('board','event · selection(“window”)');bs('coach','look(window) · he turns to face it, without flying');
  await orient($('win'),2500);getSelection().removeAllRanges();
  feat('5.8','1.9');r=row();
  const h=await cutNote(r.Rt,'Here’s another way to see it: for each character you could keep the last index where it appeared, and then');
  await sleep(1700);
  const b3=you(r.M,'[[bca has no repeats. So when the second a arrives, the window can start right after the first a.|ins1]]');b3.classList.add('mv');
  h.stop=true;bs('board','event · keystroke in the centre');bs('coach','stream cancelled mid-sentence · the half-written note fades');bs('rule','no coach motion within 1.5 s of a keystroke');
  await write(b3);await h.done;
});

chap(1,'The case the board found',async()=>{
  feat('3.2');let r=row();
  const ed=codeBox(r.M,'your solution',SOL_BUG,{dots:5});REF.ed=ed;relayout();await write(ed,12);
  feat('0.8');bs('board','event · paused(1.1 s) in code → run(longest, tests) in a worker');await sleep(700);
  for(const d of ed.querySelectorAll('.dots i')){d.classList.add('ok');await sleep(170);}
  ed.querySelector('.res').innerHTML='<span class="p">✓ 5 of 5 · 0.3 ms</span>';
  const myG=await coach(r.Lt,'If anything breaks, my bet is the empty string.',{aside:'a guess of mine'});
  feat('1.4');bs('board','fuzz(longest, oracle) · 1,000 random strings');await sleep(1700);
  bs('board','1 failure · shrinking “kqbwbqkxa…” (22 chars) → “abba” (4 chars)');
  const hd_=document.createElement('i');hd_.className='hol';ed.querySelector('.dots').appendChild(hd_);await sleep(500);
  await gsay(r.M,'[[longest("abba") → 3, expected 2|abba]] · found by fuzzing, shrunk from 22 characters');
  bs('gate','stay silent for 20 s · let them see it first');await orient($('abba'),2000);await skipNote('20 seconds later');
  feat('0.5');await retract(myG);await coach(r.Lt,'I was wrong about the empty string. It’s abba.');
  r=row();feat('5.6');await askC(r.M,'show me the solution');
  await coach(r.Rt,'Sure? You were close.');bs('coach','a full solution only on request, and he asks once');
  await sleep(500);await answer(r.Rt,'No. Which line, though?');
  bs('coach','draft: “use max(left, seen[ch] + 1) there”');await sleep(600);
  feat('5.5');bs('skeptic','leak check · gives away key insight #2, above the current rung → sent back');await sleep(600);
  bs('coach','rewritten: weigh two lines, 70 / 30 · hint rung 2 → 3');
  feat('0.3');await coach(r.Rt,'Two lines could do it. My odds:');await weigh('bugL','bestL',.7,['where left moves','how best is counted']);
  bs('rule','his tools can’t put text in the centre column, only marks');
  const tr1=you(r.M,'abba: at i = 2, b repeats, so left = 2. At i = 3, a repeats, so left = seen[a] + 1 = 1. [[left went backwards.|back]]');tr1.classList.add('mv');await write(tr1);
  await underline('back',K.a);
  const old=$('bugL');camTo(docY(old));await sleep(500);const sm=await erase(old);await sleep(200);old.style.display='none';sm.remove();
  const fx=document.createElement('span');fx.id='fixL';addChars(fx,'left = max(left, seen[ch] + 1)');old.after(fx);relayout();await write(fx,34);
  bs('board','event · paused → run · tests and 1,000 fuzzed strings all agree');
  hd_.className='ok';ed.querySelector('.res').innerHTML='<span class="p">✓ 6 of 6, abba included · 1,000 fuzzed strings agree · 50,000 chars in 9 ms</span>';
  feat('5.9');bs('gate','stay silent · they fixed it themselves; no praise');await tick('back',K.g);
});

chap(1,'Two ways, side by side',async()=>{
  let r=row();await asked(r.M,'try another way: every substring');
  feat('3.4','1.6');const ed=REF.ed,er=ed.closest('.row');ed.querySelector('.cap span').textContent='A · window';camTo(docY(ed));await sleep(700);
  const B=await forkBeside(ed,'B · every substring',BRUTE,6);bs('board','branch(solution) · the old block slides over; nothing is redrawn');
  await write(B,6);bs('worker','B on 50,000 chars · hit the 4 s timeout · worker killed and respawned');
  B.querySelectorAll('.dots i').forEach(i=>i.classList.add('ok'));
  B.querySelector('.res').innerHTML='<span class="p">✓ 6 of 6</span> <span class="f">· 50,000 chars: stopped after 4 s</span>';
  ed.querySelector('.res').innerHTML='<span class="p">✓ 6 of 6 · 50,000 chars in 9 ms</span>';
  await gsay(er.M,'B ran past 4 s on 50,000 characters, so I stopped it.');
  await coach(er.Rt,'Both are correct. Only one survives the constraint.');
  await sleep(600);B.classList.add('dim');bs('board','the abandoned branch dims; it never disappears');
});

chap(1,'Looking back',async()=>{
  let r=row();feat('2.8','0.4');
  const lb=await coach(r.Lt,'Before we stop: look at the path you took.',{aside:'looking back'});
  bs('coach','look_back(the unknown, window, bca, left went backwards) · your moves, not his drawings');
  await lookBack(['unk','win','ins1','back']);follow(lb);await sleep(400);
  await coach(r.Rt,'Where else would this work?');await sleep(400);
  const w=you(r.M,'Anywhere a window has to stay valid: at most k distinct characters, a sum under a target.');await write(w);
  feat('2.4');await coach(r.Rt,'What’s the move you’d keep, in your own words?');await sleep(300);
  const MV='Windows only move forward: on a repeat, jump left past the old copy, never back.';
  const mv=you(r.M,`[[${MV}|mv1]]`);mv.classList.add('mv');await write(mv);
  await shelve(r.Lt,MV);bs('librarian','move card saved, in your words · first review in 2 days');
  feat('2.10');await coach(r.Lt,'Third time this month the code came before an example. Here are [[October 21|h1]] and [[October 30|h2]].',{aside:'a habit, named once'});
  ['h1','h2'].forEach(i=>$(i)&&$(i).classList.add('dlink'));bs('coach','habit “code before an example” · count 3 · named once, with dates');
  r=row();await askC(r.M,'[[does this still work if each character may appear twice?|hq]]');
  await coach(r.Rt,'That one is for Thursday. I’ll hold it.');feat('0.2','0.6');await hold('hq');
  bs('log','held: “does this still work if each character may appear twice?” · kept for the next session');await sleep(900);
  feat('3.3','4.4');await showKey('Esc');await pathView('Tuesday · 34 min · 412 events');
  await gsay(r.M,'Saved: 412 events in the log. Reloading changes nothing.');
});

/* =====================================================================================
   II · THURSDAY: memory, bets, sketches, a problem in disguise
   ===================================================================================== */
chap(2,'Kept overnight',async()=>{
  await day('Thursday, November 5','two days later');
  let r=row();
  const hn=document.createElement('div');hn.className='hnote';hn.innerHTML='<span class="k">from Tuesday</span>';const hs=document.createElement('span');hs.id='hq2';hs.className='held';hs.textContent='does this still work if each character may appear twice?';hn.appendChild(hs);r.Lt.appendChild(hn);embers.hq2=hs;relayout();
  const q=rel(hn);await flyC(q.r+12,q.y+q.h-6);
  feat('1.7','4.4');bs('log','board restored from the event log · 1 held idea, still glowing');await sleep(1700);
  feat('2.5','5.5');bs('librarian','“windows only move forward” is due (2 days) → a cold open that needs it; the move isn’t named');
  const co=card(r.M,'cold grow');line(co,'Cold open','spec-h');line(co,'A shop logs the aisle of each visit, in order. Find the longest run of visits that touches at most two aisles.','spec-p');line(co,'visits = "aabcbbca"   →   ?','spec-ex');relayout();await write(co,8,HANDB);
  await sleep(1500);
  const s1=you(r.M,'Grow to the right. When a third aisle comes in, move left forward until only two remain. Never back.');s1.classList.add('mv');await write(s1);
  const s2=you(r.M,'aabcbbca → [[bcbbc, length 5|co1]]');await write(s2);await tick('co1');
  bs('librarian','used without a hint · its review interval doubles: 2 days → 4');await sleep(700);
  await liftAt(hs);await coach(r.Lt,'That answers Tuesday’s question too. “Twice allowed” is the same move, with a count instead of a set.',{aside:'a held idea, let go'});
});

chap(2,'Guess first',async()=>{
  let r=row();const t=you(r.M,'How many fives?','title');await write(t,55);
  const p=you(r.M,'Roll a fair die 100 times and count the 5s. What does that count look like?');await write(p);
  feat('2.1','1.8');await coach(r.Rt,'Guess first: a number, and how sure you are.');
  const sb=sealed(r.Rt,'his guess · 70%','18');bs('coach','seal_bet(18, 0.7) · folded until the evidence lands');await sleep(1000);
  const g=you(r.M,'[[~20|gv]], 60%');await write(g);bs('board','bet parsed inline: {guess: 20, sure: 60%} → ledger #31 · no buttons');
  await hold('gv');feat('5.8');bs('coach','offstage: side calculation, P(count ≥ 20) ≈ 0.22 · kept ready, not shown');
  r=row();await asked(r.M,'simulate rolling 100 dice; count the 5s');
  const sim=codeBox(r.M,'',`import random
rolls = [random.randint(1, 6) for _ in range(100)]
print(rolls.count(5))`,{dots:1});sim.classList.add('grow');relayout();await write(sim,9,HANDB);
  const Rn=rng(23),rolls=Array.from({length:100},()=>1+Math.floor(Rn()*6)),fives=rolls.filter(x=>x===5).length;
  sim.querySelector('.res').innerHTML=`<span class="p">→ ${fives}</span>`;sim.querySelector('.dots i').classList.add('ok');
  const F1=await figRow(sv=>diceGrid(sv,rolls));await F1.api.roll();await gsay(F1.f.M,`${fives} fives in one run · 2 ms`);
  const rq=row();await asked(rq.M,'now 10,000 times; show how the count is spread');
  const F3=await figRow(sv=>countHist(sv));await F3.api.fill();
  feat('5.2','5.9');bs('board','figure({kind: "histogram", x: "count of 5s", runs: 10000, overlay: "binomial(100, 1/6)"}) → drawn in chalk');
  await gsay(F3.f.M,'10,000 runs · 41 ms');
  feat('1.3');await landGuess($('gv'),F3.sv,histX(20),'yours · 60%',K.a);
  sb.open();await sleep(1000);await landGuess(sb.el,F3.sv,histX(18),'his · 70%',K.coach,'c',true);
  await coach(rq.Rt,'Both inside the bulk. Mine was closer this time. About a fifth of runs reach 20, so yours wasn’t a long shot.');
  bs('log','ledger #31: you 20 at 60%, him 18 at 70% · mean 16.7, σ 3.7');
  feat('1.6');r=row();await asked(r.M,'side by side: the one run and the 10,000');
  await glideTogether(F1.f,F3.f,'one experiment, two scales');bs('board','arrange · the figures moved; nothing was redrawn');
});

chap(2,'Sketch, tidy, animate',async()=>{
  let r=row();const t=you(r.M,'Why is get O(1) in an LRU cache? Let me draw it.');await write(t);
  feat('3.6');const f=row();f.M.innerHTML='<div class="fig"><svg></svg></div>';const svg=f.M.querySelector('svg');svg.setAttribute('viewBox','0 0 930 262');relayout();follow(f);
  const sg=G(svg,'chalkF');
  [[40,140,150,64],[300,140,110,64],[520,140,110,64],[740,140,150,64],[390,22,150,52]].forEach(([x,y,w,h])=>P(sg,scrib(x,y,w,h),K.chalk,2));
  P(sg,[ln(196,160,296,155,6),ln(296,188,196,186,6),ln(416,158,516,163,6),ln(516,186,416,190,6),ln(636,160,736,155,6),ln(736,186,636,190,6),ln(440,80,370,134,6),ln(492,80,568,134,6)].join(' '),K.chalk,2);
  [['head',115,182],['b',355,182],['a',575,182],['tail',815,182],['map',465,57]].forEach(([s,x,y])=>T(sg,x,y,s,K.chalk,24));
  await drawIn(svg);bs('board','event · freehand strokes: 5 shapes, 8 lines, 5 labels');
  r=row();await asked(r.M,'tidy');bs('board','tidy(sketch) · diff check: same 5 nodes, same 8 edges, only the geometry changes ✓');
  sg.style.transition='opacity .9s';sg.style.opacity=0;const api=lru(svg);await drawIn(svg);sg.remove();
  feat('5.2');r=row();await asked(r.M,'animate get(a)');
  bs('board','figure.steps: [{token: "a", path: ["map", "unlink", "front"]}] · the butterfly rides the token');
  await api.getA();await coach(r.Rt,'Which pointer did that move need?');
});

chap(2,'A problem in disguise',async()=>{
  let r=row();feat('4.1');
  const ph=htmlBlock(r.M,'photo','Each attempt succeeds 1 time in 6, fails slowly 1 time in 2, and fails fast otherwise. You retry until it succeeds. The logs show no slow failure. What is the expected number of attempts?<small>IMG_2231.jpg · pasted</small>');
  await sleep(100);ph.classList.add('on');bs('board','pasted image → text · underlining the unknown · asking before anything else');await sleep(1700);
  const sp=card(r.M,'spec grow');line(sp,'Retries','spec-t');line(sp,'Each attempt succeeds with probability $\\tfrac16$, fails slowly with $\\tfrac12$ and fails fast with $\\tfrac13$. You retry until success. Given that no attempt failed slowly, find [[the expected number of attempts|unk3]].','spec-p');
  relayout();await write(sp,6,HANDB);ph.style.transition='opacity .9s';ph.style.opacity=.25;
  await underline('unk3',K.a);await gsay(r.M,'Is this what it asks?','q');await sleep(500);const y=you(r.M,'Yes.');await write(y);
  feat('2.7');bs('librarian','transfer probe · the same structure as “Dice, conditioned” (Oct 14): 6 = success, odd = slow, 2 and 4 = fast');
  r=row();const s=you(r.M,'Guess: [[$\\tfrac32$|g2]], 70%. A slow failure ends the run, and then the run is thrown away. So the attempts stop at the first success or slow failure: $p = \\tfrac23$, and $E = \\tfrac32$.');s.classList.add('mv');await write(s);await tick('g2');
  await gsay(r.M,'seen in 1 min 40 s, with no hint');bs('librarian','transfer: spotted without help in 1 m 40 s');
  const oc=pastCard(r.Lt,'Dice, conditioned','October 14',sv=>diceTree(sv));await sleep(500);await faintLink(s,oc);
  await coach(r.Lt,'Same move as the dice problem in October.',{aside:'looking back'});
});

/* =====================================================================================
   III · A MONTH LATER: measuring, memory, modes
   ===================================================================================== */
chap(3,'The silent problem',async()=>{
  await day('Thursday, December 3','a month later');
  let r=row();await gsay(r.M,'Silent problem · once a month, with the coach dismissed');
  feat('0.7');await flickAway();bs('board','coach flicked away · the gate allows no wakes until he’s called back');
  const t=you(r.M,'Every face','title');await write(t,55);
  const p=you(r.M,'Roll a die until every face has appeared. What is the expected number of rolls?');await write(p);
  const g=you(r.M,'Guess: about 15, 70% sure.');await write(g);
  const w=you(r.M,'With $k$ faces seen, a new face comes with probability $\\tfrac{6-k}{6}$, so it takes $\\tfrac{6}{6-k}$ rolls on average.\n$E = 6\\left(1+\\tfrac12+\\tfrac13+\\tfrac14+\\tfrac15+\\tfrac16\\right) = $[[$14.7$|cc]]');await write(w,30);await tick('cc');
  await gsay(r.M,'sim: 14.70 over 10,000 runs · solved in 11 min; last month’s silent problem took 19');
  feat('2.9','2.2');const F=await figRow(sv=>monthFig(sv));
  bs('log','all from the event log · no daily dashboard; this figure, once a month, is the only one');
  const fr=rel(F.f.M);await sleep(700);await callBack(fr.r+60,fr.y+30);bs('board','event · double-click → coach called back');
  await coach(F.f.Rt,'I said less this month. Four times you reached for an example before I asked.',{aside:'the month'});
});

chap(3,'What he remembers',async()=>{
  let r=row();feat('5.7');await asked(r.M,'show me what you remember');
  const pg=htmlBlock(r.M,'page grow',MEMORY_HTML);bs('librarian','the learner model: moves, bets, habits, history · he reads a one-page digest of it at the start of each session');
  await sleep(2800);const it=pg.querySelector('[data-del]');camTo(docY(it));await sleep(400);const sm=await erase(it);await sleep(300);sm.remove();it.classList.add('gone');
  bs('log','deleted from the learner model · not hidden: gone');await sleep(900);relayout();
  await gsay(r.M,'Deleted. It’s gone from his memory, not hidden.');
});

chap(3,'Interview mode',async()=>{
  let r=row();feat('4.3');await asked(r.M,'interview mode, 25 minutes: merge intervals');
  bs('coach','plays a quiet interviewer: asks only what a good interviewer would');
  const tm=$('timer');tm.classList.add('on');for(let s=0;s<=24*60+10;s+=23){tm.textContent=`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;await sleep(40);}
  tm.textContent='24:10';await sleep(700);tm.classList.remove('on');
  await gsay(r.M,'Merge intervals · 24 min 10 s · the replay, by phase:');
  const F=await figRow(sv=>phaseFig(sv));
  await coach(F.f.Lt,'Eleven minutes of code before the first example. The replay says it better than I could.',{aside:'the replay'});
});

chap(3,'Research mode',async()=>{
  let r=row();feat('4.6');const t=you(r.M,'Open question: the longest run of heads','title');await write(t,55);
  const p=you(r.M,'In $n$ fair coin flips, how does the longest run of heads grow? This is session 4 of this one.');await write(p);
  const log=htmlBlock(r.Lt,'page clog','<h4 style="margin-top:0">Conjectures</h4><div class="it"><span>C1 · it grows like log₂ n</span><span>holds to n = 10⁶ · sim 3</span></div><div class="it"><span>C2 · its spread grows with n</span><span style="color:#e47e5e">refuted · sim 4</span></div><div class="it"><span>C3 · an exact formula for the mean</span><span>open</span></div>');
  log.style.padding='14px 16px';log.classList.add('grow');bs('board','conjecture log, pinned · each entry links to its evidence');
  const ex=codeBox(r.M,'sim 4 · spread of the longest run',`for n in [10**3, 10**4, 10**5, 10**6]:
    runs = [longest_heads(flips(n)) for _ in range(2000)]
    print(n, round(stdev(runs), 2))`,{dots:0});relayout();await write(ex,8);
  ex.querySelector('.res').innerHTML='<span class="g">10³ 1.87 · 10⁴ 1.88 · 10⁵ 1.86 · 10⁶ 1.87 · stored with its code</span>';
  const a=await askC(r.M,'is any of this known?');
  bs('librarian','search on request · known result found, with the paper');
  await coach(r.Rt,'Yes. Erdős and Rényi (1970) show the longest run is about $\\log_2 n$. Your C1 is a theorem. C3 is where the open work is.');
});

chap(3,'Laptop, tablet, phone',async()=>{
  let r=row();feat('4.7');await gsay(r.M,'Each device does a different job.');
  htmlBlock(r.M,'devices grow',DEVICES_HTML);await sleep(3600);
});

chap(3,'Export',async()=>{
  let r=row();feat('4.5');await asked(r.M,'export Tuesday');
  htmlBlock(r.M,'page grow',EXPORT_HTML);bs('board','export · Markdown + SVG + .py with tests · one look-back card');await sleep(3400);
});

chap(3,'Pair mode, later',async()=>{
  let r=row();feat('4.8');await gsay(r.M,'Later, once one person with one coach is excellent: two people, one board, one coach.');
  const tag=(e,n)=>{const s=document.createElement('span');s.textContent=n;s.style.cssText='font:550 12px "Instrument Sans";color:#7a776f;margin-right:12px';e.prepend(s);};
  const a=you(r.M,'Try three intervals first: [1,3], [2,6], [8,10].');tag(a,'Ana');await write(a);
  const b=you(r.M,'Sort by start, then merge while the next start is at most the current end.');tag(b,'Ben');await write(b);
  bs('coach','keeps track of whose move was whose');
  await coach(r.Rt,'Ben, that came out of Ana’s example. Can you say why sorting by start is enough?');
});

/* =====================================================================================
   IV · BEHIND THE BOARD
   ===================================================================================== */
chap(4,'Calm motion, screen readers',async()=>{
  await day('Behind the board','what the person never sees');
  let r=row();feat('3.8');const t=you(r.M,'Calm motion','title');await write(t,55);
  const p=you(r.M,'With reduced motion on, his flights become short crossfades. Every gesture also has words, for screen readers.');await write(p);
  window.calm=true;window.showAria=true;bs('board','prefers-reduced-motion: reduce → calm motion on');
  const q=you(r.M,'Here [[seen[ch]|sc]] is the last index where ch appeared.');await write(q);
  ariaSay('coach points at line 3: “seen[ch]”');await flyC(colR(q)+9,rel($('sc')).y+10);await underline('sc',K.a);
  ariaSay('coach note, right margin: “And before ch has appeared?”');await coach(r.Rt,'And before ch has appeared?');
  await sleep(900);bs('board','while he’s still, his render loop stops · it saves battery');
  window.calm=false;window.showAria=false;await sleep(400);
});

chap(4,'How it works',async()=>{
  let r=row();feat('5.3','5.5');const t=you(r.M,'How it works','title');await write(t,55);
  const F=await figRow(sv=>archFig(sv));
  bs('board','event · paused(2.1 s)');await F.api.quiet();bs('gate','silent · most events stop here');await sleep(500);
  bs('board','event · deleted(“…”) + paused(6 s)');bs('gate','wake');await F.api.wake();
  feat('5.1');const r2=row();htmlBlock(r2.M,'page grow',VOCAB_HTML);await sleep(3200);
});

chap(4,'Testing the coach',async()=>{
  let r=row();feat('5.10');htmlBlock(r.M,'page grow',EVAL_HTML);bs('log','replay 40 sessions × 2 prompts · scored by the harness');await sleep(1500);
  await gsay(r.M,'v13 ships: nothing given away. A prompt change is checked against real sessions, never by feel.');
});

chap(4,'Cut on purpose',async()=>{
  let r=row();feat('cut','3.9');const t=you(r.M,'Cut, on purpose','title');await write(t,55);
  const d=htmlBlock(r.M,'cutlist grow',CUT.map(([a,b])=>`<div><s>${a}</s><small>${b}</small></div>`).join(''));
  for(const it of d.children){it.classList.add('x');await sleep(260);}await sleep(1500);
});

chap(4,'Everything, at a glance',async()=>{
  let r=row();const t=you(r.M,'Everything so far','title');await write(t,55);
  const miss=FEATS.filter(f=>!shown.has(f[0]));
  await gsay(r.M,miss.length?`${shown.size} of ${FEATS.length} shown. Not shown in this run: ${miss.map(f=>f[0]).join(', ')}. Play from the start to see them all.`:`All ${FEATS.length} shown.`);
  htmlBlock(r.M,'cover grow',FEATS.map(([c,n])=>`<div class="${shown.has(c)?'':'no'}"><b>${c==='cut'?'—':c}</b>${n}</div>`).join(''));
  const ag=document.createElement('div');ag.className='again chalk';ag.textContent='↻ from the start';board.appendChild(ag);ag.style.position='relative';ag.style.marginTop='6vh';requestAnimationFrame(()=>ag.style.opacity=1);ag.onclick=()=>go(1);
});

/* ---------- run ---------- */
async function play(){const m=location.hash.match(/ch=?(\d+)/),want=Math.max(1,Math.min(CH.length,m?+m[1]:1));let start=want-1;while(start>0&&CH[start-1].act===CH[want-1].act)start--;
  const base=location.hash.includes('turbo')?30:location.hash.includes('fast')?8:1;speed=base;
  if(start<want-1){speed=60;$('veil').classList.add('on');}
  for(let i=start;i<CH.length;i++){
    if(i===want-1&&speed!==base){speed=base;await new Promise(r=>setTimeout(r,300));relayout();$('veil').classList.remove('on');}
    curCh=i;showChapter(i);await CH[i].fn();if(location.hash.includes('only')&&i===want-1){window.doneCh=true;break;}await sleep(600);}}
document.fonts.ready.then(()=>{try{if(matchMedia('(prefers-reduced-motion: reduce)').matches)window.calm=true;}catch(_){}const h=$('hint');if(h)h.remove();buildMenu();if(!location.hash.includes('clean'))document.body.classList.add('bs-on');
  sizeOv();nubC.style.left=(board.clientWidth*.72)+'px';nubC.style.top=(innerHeight*.3)+'px';
  play().catch(e=>{console.error(e);bs('log','error: '+e.message);});});
