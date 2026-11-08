/* =====================================================================================
   Studio: his own side of the board. He works the problem alongside the person, all the time,
   in the open: scratch work, small figures, arrows between ideas, crossed-out attempts,
   rubbed-out ghosts that stay. The board becomes a picture of the thinking.
   Loaded after master.js; it extends act() and adds a quiet heartbeat in live mode.
   ===================================================================================== */
(function(){
const STYLES={
  gallery:{name:'Gallery',chalk:{white:'#efece6',blue:'#b6c3ec',yellow:'#e9c37a',pink:'#d9a6b6',green:'#a9c4a2',orange:'#dcae84',violet:'#b9addb'},coach:'#b6c3ec'},
  seminar:{name:'Seminar',chalk:{white:'#e6e2da',blue:'#a7b9d9',yellow:'#d8c690',pink:'#d4a3b2',green:'#a8bf9b',orange:'#d2a582',violet:'#b0a5d1'},coach:'#a7b9d9'},
  mono:{name:'Monochrome',chalk:{white:'#ece9e3',blue:'#d9d5cd',yellow:'#e6c27a',pink:'#cfcac1',green:'#c4bfb6',orange:'#e6c27a',violet:'#bdb8af'},coach:'#cfcac1'},
  lab:{name:'Lab',chalk:{white:'#e8e8e4',blue:'#7fc4d8',yellow:'#e3c46a',pink:'#e08f8f',green:'#8fcf9f',orange:'#e3a86a',violet:'#a99be0'},coach:'#7fc4d8'},
  modern:{name:'Modern',chalk:{white:'#f2f0eb',blue:'#9db4ff',yellow:'#ffd27a',pink:'#ff9ec0',green:'#8fe0b0',orange:'#ffb27a',violet:'#c4a8ff'},coach:'#9db4ff'}};
let STYLE='gallery';try{STYLE=localStorage.getItem('flutterStyle')||'gallery';}catch(_){}if(!STYLES[STYLE])STYLE='gallery';
const CHALK=STYLES[STYLE].chalk;window.STYLES=STYLES;window.STYLE=STYLE;
if(!window.NOTEBOOK){document.documentElement.dataset.style=STYLE;K.coach=STYLES[STYLE].coach;}
const chalkOf=c=>window.NOTEBOOK?null:(CHALK[c]||null);
// draw a figure in a chosen chalk: everything drawFigure inks in this one colour
async function inChalk(c,fn){const col=chalkOf(c);if(!col)return fn();const keep={chalk:K.chalk,coach:K.coach,soft:K.soft,a:K.a};Object.assign(K,{chalk:col,coach:col,soft:col,a:col});try{return await fn();}finally{Object.assign(K,keep);}}
const noteEl=id=>{if(id==='last'){const n=[...M.notes].reverse().find(x=>x.el&&x.el.isConnected&&!x.crossed);return n&&n.el;}
  const n=M.notes.find(x=>x.id===id);return n&&n.el&&n.el.isConnected?n.el:null;};
const noteByText=t=>{const n=[...M.notes].reverse().find(x=>x.el&&x.el.isConnected&&!x.crossed&&String(x.text).includes(t));return n;};
const findNote=a=>a.note?M.notes.find(x=>x.id===a.note||(a.note==='last'&&x.el===noteEl('last'))):(a.match?noteByText(a.match):null);

// a scratch: his own working, in his side of the board, beside the line it belongs to
const MIN_LANE=220;
const stacked=()=>{const r=board.querySelector('.row[data-bid]');return !!r&&getComputedStyle(r).gridTemplateColumns.split(' ').length<2;};
const laneOK=(row,k)=>!stacked()&&rel(row.children[k]).w>=MIN_LANE;
// where a new scratch beside this row would land in each margin: as close to the line as possible, so it moves least
function pickSide(b){packSide();const row=b.row,top=rel(row).y,fl=row._fl||[-1e9,-1e9];const cost=[0,2].map((k,i)=>{if(!laneOK(row,k))return Infinity;
    const own=row.children[k].scrollHeight&&row.children[k].textContent.trim()?row.children[k].scrollHeight+16:0;return Math.max(0,fl[i]+16-top)+own;});
  if(cost[0]===Infinity&&cost[1]===Infinity)return 'centre';return cost[0]+8<cost[1]?'left':'right';}
async function scratch(about,text,figure,side,chalk){const b=blk(about)||lastPerson()||M.blocks[M.blocks.length-1];if(!b)return;
  side=side==='left'||side==='right'?side:pickSide(b);if(side!=='centre'&&!laneOK(b.row,side==='left'?0:2))side=pickSide(b);
  const box=side==='centre'?cbox(b.row.M):cbox(side==='left'?b.row.Lt:b.row.Rt);box.classList.remove('aged');const wrap=document.createElement('div');wrap.className='scr';if(chalkOf(chalk)){wrap.style.color=chalkOf(chalk);wrap.dataset.chalk=chalk;}box.appendChild(wrap);
  nubTo(nubC,box.lastElementChild||box,true);await sleep(220);
  let p=null;if(text){p=document.createElement('p');addChars(p,text);wrap.appendChild(p);relayout();await inkWrite(p,26);}
  if(figure){await inChalk(chalk,()=>figureInto(wrap,figure,250));dust(rel(wrap).x+40,rel(wrap).b-6,8);}
  const id='n'+(++M.nseq);wrap.dataset.nid=id;M.notes.push({id,side,about:b.id,text:(text||'')+(figure?` [sketch: ${figure.alt||figure.kind}]`:''),el:wrap,scratch:true});
  M.lastNoteAt=performance.now();rest(box);save();return wrap;}

// cross out his own attempt: a chalk scribble through it, left on the board
async function cross(a){const n=findNote(a);if(!n||!n.el)return;const r=rel(n.el);await flyC(r.r+10,r.y+r.h/2,{show:true});
  const m=await mark(g=>{const R=rel(n.el),y0=R.y+Math.min(R.h,60)/2,steps=Math.max(4,Math.round(R.w/26));let d=`M${R.x-4} ${y0}`;
    for(let i=1;i<=steps;i++){const x=R.x-4+(R.w+8)*i/steps;d+=` L${x} ${y0+(i%2?-7:7)+(Math.random()-.5)*3}`;}P(g,d,K.coach,1.5);
    if(a.text){const t=T(g,R.x+R.w*.55,y0+22,String(a.text).slice(0,40),K.coach,15,'start','Newsreader',true);t.classList.add('hand');t.style.opacity=.85;}});
  n.el.classList.add('crossed');n.crossed=true;{const R=rel(n.el);wipe(R.x-20,R.y-6,R.w+40,R.h+12,{op:.045,ang:-4});}n.retracted=true;dust(r.x+r.w/2,r.y+r.h/2,10);pushUndo('his cross-out',()=>{unmark(m);n.el.classList.remove('crossed');n.crossed=false;});save();}

// eraser haze: broad soft wipes that stay on the board, under everything
function wipe(x,y,w,h,{ang=(Math.random()-.5)*24,op=.07,go=true}={}){if(window.NOTEBOOK)return;const d=document.createElement('div');d.className='wipe';
  Object.assign(d.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',transform:`rotate(${ang}deg)`,'--op':op});
  board.insertBefore(d,board.firstChild);if(go)requestAnimationFrame(()=>requestAnimationFrame(()=>d.classList.add('on')));else d.classList.add('on');return d;}
window.wipe=wipe;setTimeout(ghostHaze,0);
function ghostHaze(){if(window.NOTEBOOK)return;const W=board.clientWidth,H=Math.max(innerHeight*2.4,board.scrollHeight);let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  for(let i=0;i<14;i++){const w=180+rnd()*420,h=60+rnd()*170;wipe(rnd()*(W-w),rnd()*(H-h),w,h,{ang:(rnd()-.5)*40,op:.05+rnd()*.07,go:false});}}
// rub out a note of his: the chalk goes, a ghost and a smudge stay
async function rubOut(el){const r=rel(el);wipe(r.x-30,r.y-18,r.w+60,r.h+36,{op:.1});const sm=await erase(el);sm.classList.add('keep');return sm;}

// an arrow between two places on the board (their words, his scratch), with a few words on it
const shown=el=>!!el&&el.getClientRects().length>0;
function endPt(e){if(!e)return null;if(e.note){const el0=noteEl(e.note)||(noteByText(e.note)||{}).el;if(!shown(el0))return null;}if(e.block){const b0=blk(e.block);if(!b0||!shown(b0.el))return null;}if(e.note){const el=noteEl(e.note)||(e.note&&noteByText(e.note)||{}).el;if(!el)return null;const r=rel(el),left=!!el.closest('.side-l');return left?{x:r.r+6,y:r.y+Math.min(r.h,40)/2,dir:1}:{x:r.x-6,y:r.y+Math.min(r.h,40)/2,dir:-1};}
  const b=blk(e.block);if(!b)return null;const q=qBox(e.block,e.quote);const r=q?{x:q.r,y:q.y+q.h/2}:(()=>{const R=rel(b.el);return{x:R.r,y:R.y+Math.min(R.h,30)/2};})();return{x:r.x+6,y:r.y,dir:1,blockPt:true,lx:q?q.x:rel(b.el).x};}
function sideFix(P,Q){if(P&&Q&&P.blockPt&&Q.x<P.x-200){P.x=P.lx-6;P.dir=-1;}return P;}
async function link(a){const A=endPt(a.a),B=endPt(a.b);if(!A||!B)return;await flyC(Math.max(A.x,B.x)+30,(A.y+B.y)/2,{show:true});
  const m=await mark(g=>{let A=endPt(a.a),B=endPt(a.b);if(!A||!B)throw 0;A=sideFix(A,B);B=sideFix(B,A);const bend=Math.max(50,Math.abs(B.y-A.y)*.35);
    const col=chalkOf(a.chalk)||K.coach;const c1x=A.x+A.dir*bend,c2x=B.x+B.dir*bend;P(g,`M${A.x} ${A.y} C${c1x} ${A.y} ${c2x} ${B.y} ${B.x} ${B.y}`,col,1.9);
    const ang=Math.atan2(0,B.dir),hx=B.x,hy=B.y,s=8*B.dir;P(g,`M${hx+s} ${hy-5} L${hx} ${hy} L${hx+s} ${hy+5}`,col,1.9);
    if(a.text){const nth=(M.links||[]).findIndex(l=>l.a===a.a&&l.b===a.b);const mx=(A.x+B.x)/2+(A.dir+B.dir)/2*bend*.8,my=(A.y+B.y)/2+((nth<0?(M.links||[]).length:nth)%3-1)*18;const t=T(g,mx+6,my+4,String(a.text).slice(0,36),col,15,'start','Newsreader',true);t.classList.add('hand');t.style.opacity=.92;}});
  if(m)pushUndo('his arrow',()=>unmark(m));(M.links=M.links||[]).push({a:a.a,b:a.b,text:a.text});}

// a drawing across the whole board: its own row, full width
async function wideFigure(a,trig){const after=a.after&&blk(a.after)?a.after:(trig.block&&blk(trig.block)?trig.block:null);
  const b=addBlock({id:nextId(),owner:'coach',kind:'figure',alt:a.figure&&a.figure.alt,figure:a.figure,text:'',req:trig.kind==='ask',wide:true},{after});
  const row=b.row;row.classList.add('wide');row.dataset.span='centre';relayout();
  const top=rel(row).y,fl=row._fl||[-1e9,-1e9],free=[0,2].map((k,i)=>laneOK(row,k)&&fl[i]<=top+8);
  row.dataset.span=free[0]&&free[1]?'all':free[0]?'left':free[1]?'right':'centre';relayout();
  const r=rel(b.el);await flyC(r.x+r.w*.5,r.y+20,{show:true});
  await inChalk(a.chalk,()=>figureInto(b.el,a.figure||{},{all:760,left:620,right:620,centre:540}[row.dataset.span]));pushUndo('his drawing',()=>removeBlock(b));save();}
const _act=act;
act=async function(a,trig){const k=a&&a.do;
  if(k==='make'&&a.kind==='figure'&&(a.wide||a.place==='wide')){M.log.push({t:Date.now(),trig:trig.kind,act:a});logAct('coach','draws across the board · '+(a.figure&&a.figure.alt||''));return wideFigure(a,trig);}
  if(k==='scratch'){M.log.push({t:Date.now(),trig:trig.kind,act:a});logAct('coach','scratch · '+String(a.text||a.figure&&a.figure.alt||'').slice(0,80));return scratch(a.about||trig.block,String(a.text||'').slice(0,600),a.figure,a.side,a.chalk);}
  if(k==='cross'){M.log.push({t:Date.now(),trig:trig.kind,act:a});logAct('coach','crosses out '+(a.note||a.match||''));return cross(a);}
  if(k==='link'){M.log.push({t:Date.now(),trig:trig.kind,act:a});logAct('coach','arrow'+(a.text?' · '+a.text:''));return link(a);}
  if(k==='erase'&&(a.note||a.match)){const n=findNote(a);if(n&&n.el){M.log.push({t:Date.now(),trig:trig.kind,act:a});logAct('coach','rubs out '+n.id);await rubOut(n.el);n.retracted=true;n.erased=true;save();}return;}
  if(k==='erase'){const b=blk(a.block);if(b&&b.owner==='coach'){M.log.push({t:Date.now(),trig:trig.kind,act:a});logAct('coach','rubs out '+b.id);await rubOut(b.el);b.erased=true;save();}return;}
  return _act(a,trig);};

// the heartbeat: when they're quietly working and he hasn't touched his side for a while, he gets a moment to keep working there too
let lastKey=Date.now(),beats=0;addEventListener('keydown',()=>{lastKey=Date.now();beats=0;},true);addEventListener('pointerdown',()=>{lastKey=Date.now();},true);
setInterval(()=>{if(M.replay||!sample||M.busy||document.hidden)return;const lp=lastPerson();if(!lp)return;
  const now=Date.now(),idle=now-lastKey,since=performance.now()-(M.lastNoteAt||0);
  if(idle>14000&&since>16000&&beats<4){beats++;mThink({kind:'working',block:lp.id,secs:Math.round(idle/1000)});}},4000);

// the recorded studio session goes first in watch mode
// his side is one continuous column: it never stretches their page; each row's margin starts below the last one's
function packSide(){const rows=[...board.querySelectorAll('.row')];
  if(stacked()){rows.forEach(r=>{r.style.marginTop='';[0,2].forEach(k=>{const c=r.children[k];if(c){c.style.height='';c.style.overflow='';c.style.transform='';}});});return;}
  const fl=[-1e9,-1e9];let maxFloor=-1e9;
  for(const row of rows){row._fl=[fl[0],fl[1]];
    if(row.classList.contains('wide')){const span=row.dataset.span||'all';row.style.marginTop='';const top=rel(row).y;
      const used=span==='all'?[0,1]:span==='left'?[0]:span==='right'?[1]:[];const need=used.length?Math.max(...used.map(i=>fl[i]))+24-top:0;if(need>0)row.style.marginTop=need+'px';
      const R=rel(row);used.forEach(i=>fl[i]=R.b);maxFloor=Math.max(maxFloor,R.b);if(span==='all')continue;}
    [0,2].forEach((k,i)=>{const s=row.children[k];if(!s||getComputedStyle(s).display==='none')return;
      s.style.height='0px';s.style.overflow='visible';s.style.transform='';const h=s.scrollHeight;if(!h||!s.textContent.trim()&&!s.querySelector('svg,textarea'))return;
      const top=rel(s).y,shift=Math.max(0,fl[i]+16-top);if(shift)s.style.transform=`translateY(${shift}px)`;fl[i]=top+shift+h;maxFloor=Math.max(maxFloor,fl[i]);});}
  const need=maxFloor+120-board.scrollHeight;if(need>0)board.style.paddingBottom=(parseFloat(board.style.paddingBottom)||0)+need+'px';}
const _rl=relayout;relayout=function(){try{packSide();}catch(_){}return _rl();};
// they can write in the margins too: click anywhere outside the centre column
function centreBox(){const r=board.querySelector('.row[data-bid]');if(!r)return null;return r.children[1].getBoundingClientRect();}
function rowAt(y){const rows=[...board.querySelectorAll('.row[data-bid]')];let best=rows[0];for(const r of rows){if(r.getBoundingClientRect().top<=y+4)best=r;}return best;}
const blockOfRow=r=>M.blocks.find(b=>b.row===r);
async function theirMargin(about,side,text,animate){const b=blk(about)||lastPerson();if(!b||!text)return;if(side!=='centre'&&!laneOK(b.row,side==='left'?0:2))side='centre';const box=side==='centre'?cbox(b.row.M):cbox(side==='left'?b.row.Lt:b.row.Rt);box.classList.remove('aged');
  const d=document.createElement('div');d.className='theirs';box.appendChild(d);relayout();
  if(animate){d.textContent='';for(const ch of text){d.textContent+=ch;await sleep(22);}}else d.textContent=text;
  const id='n'+(++M.nseq);d.dataset.nid=id;M.notes.push({id,side,about:b.id,text,el:d,owner:'person'});relayout();save();
  logAct('board',`they wrote in the ${side} margin`);return d;}
window.theirMargin=theirMargin;
board.addEventListener('mousedown',e=>{if(M.replay)return;if(e.target.closest('textarea,button,a,.theirs,.scr p,.code,.fig,.sealed'))return;const c=centreBox();if(!c)return;
  const side=e.clientX<c.left-24?'left':e.clientX>c.right+24?'right':null;if(!side)return;e.preventDefault();e.stopImmediatePropagation();
  const r=rowAt(e.clientY),b=blockOfRow(r);if(!b)return;const bb=board.getBoundingClientRect();
  const t=document.createElement('textarea');t.className='mInput';t.rows=1;t.placeholder='write here';Object.assign(t.style,{left:Math.min(e.clientX-bb.left,bb.width-280)+'px',top:(e.clientY-bb.top-12)+'px'});board.appendChild(t);setTimeout(()=>t.focus(),0);
  let done=false;const fin=ok=>{if(done)return;done=true;const v=t.value.trim();if(t.isConnected)t.remove();if(ok&&v){theirMargin(b.id,side,v,false).then(()=>mThink({kind:'margin',block:b.id,side,text:v}));}};
  t.addEventListener('keydown',k=>{if(k.key==='Enter'&&!k.shiftKey){k.preventDefault();fin(true);}else if(k.key==='Escape')fin(false);k.stopPropagation();});
  t.addEventListener('input',()=>{t.style.height='auto';t.style.height=t.scrollHeight+'px';});t.addEventListener('blur',()=>fin(true));},true);
// (the studio session is added to REPLAY by studio-session.js, before the board starts)
})();
(function(){if(window.NOTEBOOK)return;const bar=document.createElement('div');bar.id='styleBar';bar.innerHTML='<span>style</span>'+Object.entries(STYLES).map(([k,v])=>`<button data-k="${k}"${k===STYLE?' class="on"':''}>${v.name}</button>`).join('');
  document.body.appendChild(bar);bar.querySelectorAll('button').forEach(b=>b.onclick=()=>{try{localStorage.setItem('flutterStyle',b.dataset.k);if(M.replay)sessionStorage.setItem('flutterWatch',(location.hash.match(/S\d/)||['S0'])[0]);}catch(_){}location.reload();});})();
(function(){const b=document.getElementById('themeBtn');if(!b)return;b.textContent=window.NOTEBOOK?'chalkboard':'notebook';b.onclick=()=>setTheme(window.NOTEBOOK?'chalkboard':'notebook');})();

