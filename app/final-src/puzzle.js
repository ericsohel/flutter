/* =====================================================================================
   Flutter: the problem as a puzzle. You play it by hand (drag a frame over the letters),
   the levels teach, a long one can't be done by hand, and then you teach the board your
   moves in code. The board plays the puzzle with your code, so a wrong rule shows up as the
   frame doing something you'd never do.
   ===================================================================================== */
const HANDB=document.createElement('div');
async function gsay(parent,src,cls=''){const d=document.createElement('div');d.className='gcap '+cls;addChars(d,src);parent.appendChild(d);relayout();await write(d,13,HANDB);return d;}
$('again2').onclick=()=>location.reload();
const solveLen=s=>{const seen=new Map();let l=0,b=0;for(let i=0;i<s.length;i++){if(seen.has(s[i]))l=Math.max(l,seen.get(s[i])+1);seen.set(s[i],i);b=Math.max(b,i-l+1);}return b;};
const distinct=t=>new Set(t).size===t.length;
// the long puzzle: 50,000 letters, the same every time
const LONG=(()=>{let x=7,o='';const al='abcdefghijklmnopqrstuvwxyz';for(let k=0;k<50000;k++){x=(x*16807)%2147483647;o+=al[x%26];}return o;})();

/* ---------- a puzzle row: tiles you drag a frame over ---------- */
function Puzzle(parent,s,{long=false,visible=s.length}={}){
  const el=document.createElement('div');el.className='strip pz'+(long?' long':'');
  const brk=document.createElement('div');brk.className='brk';el.appendChild(brk);
  const shown=s.slice(0,visible);
  const tiles=[...shown].map(ch=>{const t=document.createElement('div');t.className='tile';t.textContent=ch;el.appendChild(t);return t;});
  if(visible<s.length){const m=document.createElement('div');m.className='more';m.textContent=`…and ${(s.length-visible).toLocaleString()} more`;el.appendChild(m);}
  const cnt=document.createElement('div');cnt.className='cnt';el.appendChild(cnt);
  parent.appendChild(el);relayout();
  const best=solveLen(s);let mine=0,drag=null,solved=false,onSolve=()=>{},onTouch=()=>{};
  const api={el,tiles,s,best,
    frame(l,r,kind){if(l==null||r<l){brk.classList.remove('on');tiles.forEach(t=>t.classList.remove('in','rep'));return;}
      const a=tiles[l],b=tiles[r];brk.style.left=(a.offsetLeft-4)+'px';brk.style.width=(b.offsetLeft+b.offsetWidth-a.offsetLeft+8)+'px';brk.classList.add('on');
      const sub=shown.slice(l,r+1),dups=new Set([...sub].filter((c,k)=>sub.indexOf(c)!==k));const ok=dups.size===0;
      brk.classList.toggle('bad',!ok);brk.classList.toggle('good',kind==='good');
      tiles.forEach((t,k)=>{const inside=k>=l&&k<=r;t.classList.toggle('in',inside&&ok);t.classList.toggle('rep',inside&&dups.has(shown[k]));});return ok;},
    say(h){cnt.innerHTML=h;cnt.classList.toggle('on',!!h);},
    onSolve(f){onSolve=f;},onTouch(f){onTouch=f;},
    lock(){solved=true;el.classList.add('solved');}};
  const idx=x=>{let k=0,bd=1e9;tiles.forEach((t,i)=>{const r=t.getBoundingClientRect(),d=Math.abs(r.left+r.width/2-x);if(d<bd){bd=d;k=i;}});return k;};
  const update=()=>{const l=Math.min(drag.a,drag.b),r=Math.max(drag.a,drag.b);const ok=api.frame(l,r);const n=r-l+1;
    if(ok&&n>mine)mine=n;api.say(ok?`this stretch <b>${n}</b> · your best <b>${mine}</b>`:`<span class="bad">a letter repeats</span> · your best <b>${mine}</b>`);
    const q=rel(brk);BF.S.aim={x:q.x+q.w/2,y:q.y+q.h/2};return{l,r,ok,n};};
  el.addEventListener('pointerdown',e=>{if(solved||api.auto)return;const t=e.target.closest('.tile');if(!t)return;e.preventDefault();el.setPointerCapture(e.pointerId);const k=idx(e.clientX);drag={a:k,b:k};update();onTouch();});
  el.addEventListener('pointermove',e=>{if(!drag)return;const k=idx(e.clientX);if(k!==drag.b){drag.b=k;update();}});
  const end=()=>{if(!drag)return;const res=update();drag=null;setTimeout(()=>{if(!BF.S.beam)BF.S.aim=null;},900);
    if(!long&&res.ok&&res.n===best){solved=true;el.classList.add('solved');api.frame(res.l,res.r,'good');api.say(`longest <b class="ok">${best}</b> ✓`);onSolve();}};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  // keyboard: arrows grow and move the frame; Enter checks it
  el.tabIndex=0;let kf=null;
  el.addEventListener('keydown',e=>{if(solved)return;if(!kf)kf={a:0,b:0};
    if(e.key==='ArrowRight'){e.preventDefault();kf.b=Math.min(tiles.length-1,kf.b+1);if(e.shiftKey===false&&kf.b-kf.a<0)kf.a=kf.b;}
    else if(e.key==='ArrowLeft'){e.preventDefault();kf.b=Math.max(kf.a,kf.b-1);}
    else if(e.key==='ArrowUp'){e.preventDefault();kf.a=Math.min(kf.a+1,tiles.length-1);kf.b=Math.max(kf.b,kf.a);}
    else if(e.key==='ArrowDown'){e.preventDefault();kf.a=Math.max(0,kf.a-1);}
    else return;drag={a:kf.a,b:kf.b};update();end();});
  return api;}

/* ---------- running your code: a worker, tests, and a trace of the frame ---------- */
const TESTS=[['abcabcbb',3],['pwwkew',3],['tmmzuxt',5],['',0],['abba',2],['50,000 letters',solveLen(LONG),LONG]];
const WORKER=`onmessage=e=>{const{code,tests,trace}=e.data;let fn;
  try{fn=new Function(code+'\\n;return typeof longest==="function"?longest:null;')();}catch(err){postMessage({error:'It doesn’t run yet: '+err.message});return;}
  if(!fn){postMessage({error:'I can’t find a function called longest.'});return;}
  const results=tests.map(([label,want,s])=>{const str=s??label;const t0=performance.now();let got;try{got=fn(str);}catch(err){got='error: '+err.message;}return{label,want,got,ok:got===want,ms:performance.now()-t0};});
  let snaps=null;if(e.data.inst){try{const S=[];const g=new Function('__snap',e.data.inst+'\\n;return longest;')((a,b)=>{if(S.length<3000&&typeof a==='number'&&typeof b==='number')S.push([a,b]);});g(trace);snaps=S;}catch(_){snaps=null;}}
  postMessage({results,snaps});};`;
const wURL=URL.createObjectURL(new Blob([WORKER],{type:'text/javascript'}));
// add a snapshot after each complete statement, using whichever names you used for the two ends of the frame
function instrument(code){const ids=code.match(/[A-Za-z_$][\w$]*/g)||[],has=n=>ids.includes(n);
  const L=['left','l','start','lo','low','begin','j'].find(has),R=['i','right','r','end','hi','high','k'].find(has);if(!L||!R)return null;
  return code.split('\n').map(line=>{const t=line.trim();
    if(!t||t.startsWith('//')||t.startsWith('}')||/^return\b/.test(t)||/^function\b/.test(t)||/^(const|let|var)\s+\w+\s*=\s*(function|\()/.test(t))return line;
    if(/[{,(\[+\-*\/=&|?:]$/.test(t))return line;
    if(/^(if|for|while|else\s+if)\b/.test(t)&&/\)$/.test(t))return line;if(/^else$/.test(t))return line;
    return line+` ;try{__snap(${L},${R})}catch(__e){}`;}).join('\n');}
function runCode(code,trace){return new Promise(res=>{const w=new Worker(wURL);const to=setTimeout(()=>{w.terminate();res({error:'It ran for more than 3 seconds, so I stopped it. Is there a loop that never ends?'});},3000);
  w.onmessage=e=>{clearTimeout(to);w.terminate();res(e.data);};w.postMessage({code,tests:TESTS,trace,inst:instrument(code)});});}
// play the trace on a puzzle: the frame moves the way your code moved it
async function replay(P,snaps,ms=420){const seen=[];let last='';for(const[a,b]of snaps){if(b<a||b>=P.tiles.length||a<0)continue;const k=a+','+b;if(k===last)continue;last=k;seen.push([a,b]);}
  P.auto=true;let wentBack=false,prev=-1;for(const[a,b]of seen.slice(0,60)){if(a<prev)wentBack=true;prev=Math.max(prev,a);const ok=P.frame(a,b);P.say(ok?`your code’s frame <b>${b-a+1}</b>`:`<span class="bad">your code’s frame has a repeat</span>`);await sleep(ms);if(!ok)await sleep(ms*1.5);}
  return{wentBack,steps:seen.length};}

/* ---------- the session ---------- */
const SAMPLE=`function longest(s) {
  const seen = new Map();
  let left = 0, best = 0;
  for (let i = 0; i < s.length; i++) {
    if (seen.has(s[i])) left = seen.get(s[i]) + 1;
    seen.set(s[i], i);
    best = Math.max(best, i - left + 1);
  }
  return best;
}`;
const STARTER=`function longest(s) {

}`;
let idleT=0;
function hintLater(P,parent,text){clearTimeout(idleT);idleT=setTimeout(()=>{if(!P.el.classList.contains('solved'))coach(parent,text);},22000);}
async function level(n,s,hint){const r=row();const lv=document.createElement('div');lv.className='lvl';lv.textContent=`${n}`;r.M.appendChild(lv);
  const P=Puzzle(r.M,s);P.el.classList.add('grow');relayout();follow(P.el);hintLater(P,r.Rt,hint);P.onTouch(()=>hintLater(P,r.Rt,hint));
  await new Promise(res=>P.onSolve(res));clearTimeout(idleT);bsTurn(P);await sleep(1100);return{r,P};}
function bsTurn(P){const q=rel(P.el);BF.S.aim={x:q.x+q.w/2,y:q.y+q.h/2};setTimeout(()=>{if(!BF.S.beam)BF.S.aim=null;},1200);}

async function session(){
  await sleep(700);const h=$('hint');if(h){h.style.opacity=0;setTimeout(()=>h.remove(),1200);}await sleep(400);
  let r=row();const t=you(r.M,'Longest run without repeats','title');await write(t,45);
  const g=document.createElement('div');g.className='goal';addChars(g,'Drag across the letters to frame the longest stretch where no letter repeats.');r.M.appendChild(g);await write(g,18,HANDB);
  $('keyhelp').style.opacity=1;
  await level('1','abcabcbb','Is that the only stretch of that length? Try one that starts somewhere else.');
  await level('2','pwwkew','The longest one doesn’t have to start at the front.');
  const L3=await level('3','tmmzuxt','There’s one longer than four.');
  // too long to do by hand
  r=row();const lv=document.createElement('div');lv.className='lvl';lv.textContent='4';r.M.appendChild(lv);
  const P4=Puzzle(r.M,LONG,{long:true,visible:18});P4.el.classList.add('grow');relayout();follow(P4.el);REF4=P4;
  await sleep(2600);
  await coach(r.Rt,'This one is fifty thousand letters long. How were you moving the frame on the short ones? Teach the board your moves.');
  const ob=document.createElement('button');ob.className='openEd';ob.textContent='write your moves as code';r.M.appendChild(ob);relayout();
  await new Promise(res=>ob.onclick=res);ob.remove();
  await editor(r);}
let REF4=null;

async function editor(pr){
  const r=row();r.classList.add('focusrow');
  const wrap=document.createElement('div');wrap.className='edwrap grow';
  wrap.innerHTML=`<div class="focuscap">focus · nothing runs until you run it · JavaScript</div><textarea class="pyed" id="code" spellcheck="false" aria-label="your code"></textarea>
    <div class="edbar"><button class="runb" id="run">Run</button><span>⌘ ↵</span><button class="sample" id="sample">or start from a sample attempt</button></div><div class="results" id="results"></div>`;
  r.M.appendChild(wrap);relayout();follow(wrap);const ta=$('code');ta.value=STARTER;
  const fit=()=>{ta.style.height='auto';ta.style.height=Math.max(150,ta.scrollHeight)+'px';relayout();};fit();
  ta.focus();ta.setSelectionRange(STARTER.indexOf('\n  ')+3,STARTER.indexOf('\n  ')+3);document.body.classList.add('focus');
  ta.addEventListener('focus',()=>document.body.classList.add('focus'));
  ta.addEventListener('input',fit);
  ta.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();const a=ta.selectionStart;ta.setRangeText('  ',a,ta.selectionEnd,'end');fit();}
    else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();go();}
    else if(e.key==='Enter'){e.preventDefault();const a=ta.selectionStart,line=ta.value.slice(0,a).split('\n').pop(),ind=line.match(/^\s*/)[0]+(/[{(\[]\s*$/.test(line)?'  ':'');ta.setRangeText('\n'+ind,a,ta.selectionEnd,'end');fit();}
    else if(e.key==='Escape'){document.body.classList.remove('focus');ta.blur();}});
  $('sample').onclick=()=>{ta.value=SAMPLE;fit();ta.focus();};
  let busy=false,runs=0;
  async function go(){if(busy)return;busy=true;$('run').disabled=true;runs++;
    document.body.classList.remove('focus');ta.blur();await sleep(500);
    const res=$('results');res.innerHTML='<span>running…</span>';
    const out=await runCode(ta.value,'abba');
    if(out.error){res.innerHTML=`<span class="f">${escH(out.error)}</span>`;busy=false;$('run').disabled=false;return;}
    const R=out.results;res.innerHTML=`<div class="dots">${R.map(()=>'<i></i>').join('')}</div><div id="rline"></div>`;const ds=[...res.querySelectorAll('.dots i')];
    for(let k=0;k<R.length;k++){ds[k].classList.add(R[k].ok?'ok':'no');await sleep(180);}
    const bad=R.find(x=>!x.ok);
    if(bad){$('rline').innerHTML=`<span class="f">${R.filter(x=>x.ok).length} of ${R.length}</span> · <code>longest("${escH(bad.label.length>20?bad.label.slice(0,20)+'…':bad.label)}")</code> returned <code>${escH(String(bad.got))}</code>, expected <code>${bad.want}</code>`;
      // the board plays that case with your code
      const s=bad.label==='50,000 letters'?LONG.slice(0,18):bad.label;
      let snaps=out.snaps;if(s!=='abba'){const o2=await runCode(ta.value,s);snaps=o2.snaps;}
      const host=document.createElement('div');res.appendChild(host);const P=Puzzle(host,s||' ');P.lock();relayout();follow(P.el);
      let rep=null;if(snaps&&snaps.length){await sleep(400);rep=await replay(P,snaps,520);}
      await sleep(300);
      const line=rep&&rep.wentBack?'The frame jumped backwards. Would your hand ever move it that way?':
        rep?'Watch where the frame ends up on that one. Is that where you would have put it?':'Play that one by hand and compare it with what your code returns.';
      await coach(r.Rt,line);busy=false;$('run').disabled=false;return;}
    // everything passes: the board plays the long puzzle with your moves
    const ms=R[R.length-1].ms;$('rline').innerHTML=`<span class="p">✓ ${R.length} of ${R.length}</span> · 50,000 letters in ${ms<1?ms.toFixed(2):Math.round(ms)} ms`;
    const o3=await runCode(ta.value,LONG.slice(0,18));
    if(REF4&&o3.snaps&&o3.snaps.length){REF4.auto=true;camTo(docY(REF4.el));await sleep(700);await replay(REF4,o3.snaps,260);REF4.say(`longest of all 50,000: <b class="ok">${solveLen(LONG)}</b> ✓`);REF4.frame(null);}
    await sleep(500);await coach(r.Rt,'That’s what your hands were doing on the short ones.');busy=false;$('run').disabled=false;}
  $('run').onclick=go;}
const escH=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

document.fonts.ready.then(()=>{sizeOv();nubC.style.left=perchX()+'px';nubC.style.top=(innerHeight*.3)+'px';session().catch(e=>console.error(e));});
