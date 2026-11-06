/* =====================================================================================
   Flutter, live. You write; he watches, and decides for himself (by asking Claude) whether
   to stay silent, point, mark, hold an idea, weigh two places, think in pencil, cross himself
   out, look back, or remember something about you for next time. Memory is private per person.
   ===================================================================================== */
const HANDB=document.createElement('div');
const escH=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const B={blocks:[],notes:[],holds:{},weighs:{},bets:{},pencils:[],n:0,lastKey:0,lastNoteAt:0,lastCall:0,commitsSince:0,inflight:null,backoff:0,mem:null,uid:null,asks:0};
let sample=null,db=null,memRef=null;
const MOCK=location.hash.includes('mock');
function bs(who,t){const L=$('bslog');if(!L)return;const d=document.createElement('div');d.className='bl';d.innerHTML=`<span class="who ${who}">${who}</span><span class="t">${escH(t)}</span>`;L.appendChild(d);while(L.children.length>9)L.firstChild.remove();}
function status(t){$('status').textContent=t||'';}

/* ---------- the board: you write, Enter commits a block ---------- */
let inputRow;
function makeInput(){inputRow=row();inputRow.classList.add('inrow');const ta=document.createElement('textarea');ta.id='line';ta.rows=1;ta.spellcheck=false;ta.placeholder='Bring a problem. Just start writing.';ta.setAttribute('aria-label','your board');inputRow.M.appendChild(ta);
  const fit=()=>{ta.style.height='auto';ta.style.height=ta.scrollHeight+'px';};
  ta.addEventListener('input',()=>{B.lastKey=performance.now();fit();onTyping();});
  ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const v=ta.value;ta.value='';fit();commit(v);}});
  return ta;}
function blockRow(){const r=row();inputRow.before(r);return r;}
function commit(raw){const t=raw.replace(/\s+$/,'');if(!t.trim())return;hideChips();
  if(t.trim()==='```'||t.trim().startsWith('```')){openCode(t.trim().slice(3).trim());return;}
  const r=blockRow();const d=document.createElement('div');const id='b'+(B.blocks.length+1);d.id=id;d.className='you chalk blk'+(t.startsWith('?')?' ask':'');
  addChars(d,t);d.querySelectorAll('.c').forEach(c=>c.classList.add('on'));r.M.appendChild(d);relayout();follow(inputRow);
  const b={id,text:t,el:d,row:r,kind:t.startsWith('?')?'ask':'text'};B.blocks.push(b);B.commitsSince++;
  bs('board',`block ${id} committed`);
  if(B.blocks.length===1)remember('history',t.slice(0,80),true);
  if(b.kind==='ask'){coachAway=false;nubC.classList.remove('away');B.asks++;think({kind:'ask',block:b});}
  else maybeThink({kind:'wrote',block:b});}
// when you start typing he goes still, and any pencil thinking of his is rubbed out (the pencil is yours again)
function onTyping(){if(B.inflight&&B.inflight.kind!=='ask'){B.inflight.ctl.abort();B.inflight=null;bs('coach','you started typing: he stops thinking aloud');}
  B.pencils.forEach(p=>{if(!p.erased){p.erased=true;erase(p.el).then(sm=>setTimeout(()=>sm.remove(),900));}});}

/* ---------- code: a focused editor, feedback only after Run ---------- */
const WORKER=`onmessage=e=>{const out=[];const log=(...a)=>out.push(a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '));
  try{const r=new Function('console',e.data)({log,error:log,warn:log});if(r!==undefined)out.push('→ '+JSON.stringify(r));postMessage({ok:true,out});}catch(err){postMessage({ok:false,out,err:String(err)});}};`;
const wURL=URL.createObjectURL(new Blob([WORKER],{type:'text/javascript'}));
function runJS(code){return new Promise(res=>{const w=new Worker(wURL);const to=setTimeout(()=>{w.terminate();res({ok:false,out:[],err:'Stopped after 3 seconds. Is there a loop that never ends?'});},3000);w.onmessage=e=>{clearTimeout(to);w.terminate();res(e.data);};w.postMessage(code);});}
function openCode(lang){const r=blockRow();r.classList.add('focusrow');const id='b'+(B.blocks.length+1);
  const wrap=document.createElement('div');wrap.className='codeblk';wrap.id=id;
  wrap.innerHTML=`<div class="focuscap">focus · nothing runs until you run it · JavaScript (console.log prints)</div><textarea class="pyed" spellcheck="false" aria-label="code"></textarea><div class="edbar"><button class="runb">Run</button><span>⌘ ↵ · Esc to leave</span></div><div class="codeout"></div>`;
  r.M.appendChild(wrap);relayout();follow(wrap);const ta=wrap.querySelector('textarea'),out=wrap.querySelector('.codeout');
  const b={id,text:'',el:wrap,row:r,kind:'code'};B.blocks.push(b);
  const fit=()=>{ta.style.height='auto';ta.style.height=Math.max(120,ta.scrollHeight)+'px';relayout();};
  document.body.classList.add('focus');ta.focus();
  ta.addEventListener('focus',()=>{document.body.classList.add('focus');r.classList.add('focusrow');});
  ta.addEventListener('input',()=>{B.lastKey=performance.now();b.text=ta.value;fit();onTyping();});
  ta.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();ta.setRangeText('  ',ta.selectionStart,ta.selectionEnd,'end');}
    else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();run();}
    else if(e.key==='Enter'){e.preventDefault();const a=ta.selectionStart,ln=ta.value.slice(0,a).split('\n').pop(),ind=ln.match(/^\s*/)[0]+(/[{(\[]\s*$/.test(ln)?'  ':'');ta.setRangeText('\n'+ind,a,ta.selectionEnd,'end');fit();}
    else if(e.key==='Escape'){leave();}});
  const leave=()=>{document.body.classList.remove('focus');r.classList.remove('focusrow');$('line').focus();};
  async function run(){b.text=ta.value;leave();out.innerHTML='<span>running…</span>';const res=await runJS(ta.value);b.output=(res.out||[]).join('\n')+(res.err?'\n'+res.err:'');
    out.innerHTML=(res.out||[]).map(escH).join('\n')+(res.err?`\n<span class="err">${escH(res.err)}</span>`:'')||'<span>(no output)</span>';relayout();
    bs('board',res.ok?'code ran':'code failed');think({kind:res.ok?'ran':'run_failed',block:b});}
  wrap.querySelector('.runb').onclick=run;}

/* ---------- his voice: notes that stop if you start typing ---------- */
function cbox(parent){return parent.querySelector(':scope > .coach')||(()=>{const d=document.createElement('div');d.className='coach chalk';parent.appendChild(d);return d;})();}
const blockById=id=>B.blocks.find(b=>b.id===id)||B.blocks[B.blocks.length-1];
async function note(side,aboutId,text,aside,{answering=false}={}){const b=blockById(aboutId);if(!b)return null;const lane=side==='left'?b.row.Lt:b.row.Rt,box=cbox(lane);
  nubTo(nubC,box.lastElementChild||box,!!box.lastElementChild);await sleep(300);
  if(aside){const a=document.createElement('div');a.className='aside';a.textContent=aside;box.appendChild(a);}
  const p=document.createElement('p');addChars(p,text);box.appendChild(p);relayout();const t0=performance.now();
  nubC.classList.remove('still');nubC.classList.add('writing');let k=0,cut=false;
  for(const c of p.querySelectorAll('.c')){if(!answering&&B.lastKey>t0+150){cut=true;break;}c.classList.add('on');if(++k%4===0)nubTo(nubC,c);await sleep(c.classList.contains('m')?260:26);}
  nubC.classList.remove('writing');
  if(cut){p.classList.add('fading');bs('coach','interrupted mid-sentence; the half note fades');await sleep(800);p.remove();relayout();return null;}
  const id='n'+(++B.n);p.dataset.nid=id;B.notes.push({id,side,about:b.id,text,el:p});B.lastNoteAt=performance.now();rest(box);return p;}

/* ---------- marks found by quote ---------- */
function qRects(blockId,quote){const b=blockById(blockId);if(!b)return[];const host=b.kind==='code'?b.el.querySelector('textarea'):b.el;
  if(b.kind!=='code'&&quote){const r=findRange(host,quote);if(r){const rs=[...r.getClientRects()].filter(q=>q.width>1);if(rs.length)return rs;}}
  const r=host.getBoundingClientRect();return[{left:r.left,top:r.top,width:Math.min(r.width,260),height:Math.min(r.height,28),right:r.left+Math.min(r.width,260),bottom:r.top+Math.min(r.height,28)}];}
const rr2=(blockId,quote)=>{const rs=qRects(blockId,quote),bb=board.getBoundingClientRect();const L=Math.min(...rs.map(q=>q.left)),R=Math.max(...rs.map(q=>q.right)),T=Math.min(...rs.map(q=>q.top)),Bt=Math.max(...rs.map(q=>q.bottom));return{x:L-bb.left,y:T-bb.top,w:R-L,h:Bt-T,r:R-bb.left,b:Bt-bb.top,rs,bb};};
const markQ=(blockId,quote,kind)=>mark(g=>{const q=rr2(blockId,quote);const lane=colR(blockById(blockId).el)-30;
  if(kind==='circle')P(g,oval(q.x+q.w/2,q.y+q.h/2,q.w/2+10,q.h/2+6),K.coach,2);
  else if(kind==='tick'){const x=Math.min(lane,q.r+16),y=q.y+q.h/2;P(g,`M${x} ${y} L${x+7} ${y+9} L${x+22} ${y-12}`,K.g,2.8);}
  else if(kind==='cross'){const x=Math.min(lane,q.r+16),y=q.y+q.h/2;P(g,ln(x,y-9,x+17,y+9,.4)+' '+ln(x+17,y-9,x,y+9,.4),K.p,2.8);}
  else q.rs.forEach(r=>{const x=r.left-q.bb.left,y=r.bottom-q.bb.top-1,w=r.width;P(g,`M${x-2} ${y} Q${x+w*.3} ${y+4} ${x+w*.6} ${y+1} T${x+w+4} ${y}`,K.a,2.2);});});
async function lookAt(blockId,quote,ms=1600){const q=rr2(blockId,quote);await flyC(colR(blockById(blockId).el)+12,q.y+q.h/2);await beam(q.r,q.y+q.h/2,ms);}

/* ---------- his pencil: think aloud in the margin, stop short, hand it back ---------- */
function figure(svg,fig){svg.setAttribute('viewBox','0 0 300 130');const g=G(svg,'chalkF'),c=K.coach,N=(fig.nodes||[]).slice(0,5).map(String);if(!N.length)return;
  const xs=N.map((_,i)=>N.length===1?150:30+i*(240/(N.length-1)));N.forEach((n,i)=>{P(g,oval(xs[i],58,22,22),c,1.5);T(g,xs[i],64,n.slice(0,6),c,n.length>3?11:15,'middle','Newsreader',true);});
  (fig.edges||[]).slice(0,8).forEach(e=>{const a=+e.from,b=+e.to;if(!(a in xs)||!(b in xs))return;const lab=String(e.label||'').slice(0,10);
    if(a===b){P(g,`M${xs[a]-10} 38 C${xs[a]-26} 6 ${xs[a]+26} 6 ${xs[a]+10} 38`+hd(xs[a]+20,20,xs[a]+10,38),c,1.2);T(g,xs[a],12,lab,c,11,'middle','Newsreader',true);}
    else if(b>a){P(g,arr(xs[a]+24,52,xs[b]-24,52),c,1.3);T(g,(xs[a]+xs[b])/2,42,lab,c,11,'middle','Newsreader',true);}
    else{const m=(xs[a]+xs[b])/2;P(g,`M${xs[a]-6} 80 C${xs[a]-20} 116 ${xs[b]+20} 116 ${xs[b]+6} 80`+hd(m-30,108,xs[b]+6,80),c,1.2);T(g,m,124,lab,c,11,'middle','Newsreader',true);}});}
async function pencil(aboutId,text,fig){const b=blockById(aboutId);if(!b)return;const box=document.createElement('div');box.className='coach pencil chalk';b.row.Rt.appendChild(box);
  const p=document.createElement('p');addChars(p,text);box.appendChild(p);relayout();nubTo(nubC,p,false);await write(p,40,nubC);
  if(fig&&fig.nodes){const f=document.createElement('div');f.className='fig pfig';f.innerHTML='<svg></svg>';box.appendChild(f);relayout();figure(f.querySelector('svg'),fig);await drawIn(f.querySelector('svg'));}
  const end=document.createElement('p');addChars(end,'Your pencil.');end.style.fontStyle='normal';box.appendChild(end);await write(end,30,nubC);
  B.pencils.push({el:box,erased:false});rest(box);}

/* ---------- the actions he can take ---------- */
async function act(a,trig){const k=a&&a.do;if(!k)return;bs('coach',k+(a.why?': '+a.why:'')+(a.text?' · '+String(a.text).slice(0,70):''));
  switch(k){
    case 'rest':return;
    case 'look':return lookAt(a.block,a.quote);
    case 'note':{if(a.block||a.quote)await lookAt(a.about||a.block,a.quote,900);return note(a.side,a.about,String(a.text||'').slice(0,320),a.aside?String(a.aside).slice(0,40):null,{answering:trig.kind==='ask'});}
    case 'mark':return markQ(a.block,a.quote,a.kind);
    case 'hold':{const id='h'+(Object.keys(B.holds).length+1);const m=await mark(g=>{const q=rr2(a.block,a.quote);q.rs.forEach(r=>{const e=el(g,'rect',{x:r.left-q.bb.left-4,y:r.top-q.bb.top-1,width:r.width+8,height:r.height+2,rx:5,fill:'rgba(242,184,75,.16)'},true);e.style.filter='blur(3px)';});},true);
      await lookAt(a.block,a.quote,900);B.holds[id]={block:a.block,quote:a.quote,m};remember('held',`${a.quote||blockById(a.block).text.slice(0,60)}`);return;}
    case 'lift':{const h=B.holds[a.hold];if(h){await lookAt(h.block,h.quote,700);if(h.m)unmark(h.m);delete B.holds[a.hold];forget('held',h.quote);}
      else if(a.hold&&a.hold.startsWith('H')){const e=document.querySelector(`[data-hid="${a.hold}"]`);if(e){const r=rel(e);await flyC(r.r+12,r.y+r.h/2);await beam(r.r,r.y+r.h/2,800);e.classList.remove('held2');forget('held',e.textContent);}}return;}
    case 'weigh':{const id='w'+(Object.keys(B.weighs).length+1),p=Math.max(.05,Math.min(.95,+a.p||.5));const nm=a.names||['',''];
      const m=await mark(g=>{[[a.a,p,nm[0]],[a.b,1-p,nm[1]]].forEach(([s,pr,n])=>{if(!s)return;const q=rr2(s.block,s.quote);
        const gl=el(g,'rect',{x:q.x-4,y:q.y-1,width:q.w+8,height:q.h+2,rx:5,fill:`rgba(182,195,236,${(.06+.2*pr).toFixed(2)})`},true);gl.style.filter='blur(3px)';
        const t=T(g,colR(blockById(s.block).el)+14,q.y+q.h/2+5,`${Math.round(pr*100)}%${n?' · '+String(n).slice(0,28):''}`,K.coach,13,'start','Instrument Sans');halo(t);t.dataset.op=(.45+.55*pr).toFixed(2);});});
      B.weighs[id]={a:a.a,b:a.b,p,m};return;}
    case 'settle':{const w=B.weighs[a.weigh];if(w){if(w.m)unmark(w.m);const win=a.winner==='b'?w.b:w.a;delete B.weighs[a.weigh];if(win)await lookAt(win.block,win.quote,1000);}return;}
    case 'pencil':return pencil(a.about||trig.block?.id,String(a.text||'').slice(0,320),a.figure);
    case 'retract':{const n=B.notes.find(x=>x.id===a.note);if(n){await retract(n.el);n.retracted=true;if(a.text)await note(n.side,n.about,String(a.text).slice(0,200));}return;}
    case 'look_back':{const ids=(a.blocks||[]).filter(i=>B.blocks.some(b=>b.id===i)).slice(0,5);if(ids.length)await lookBack(ids);return;}
    case 'bet':{const b=blockById(a.about||trig.block?.id);const box=cbox(b.row.Rt);const s=document.createElement('div');s.className='sealed';s.innerHTML=`<span>his guess · ${Math.round((+a.p||.5)*100)}%</span><span class="v">${escH(String(a.value).slice(0,12))}</span>`;
      box.appendChild(s);relayout();nubTo(nubC,s);requestAnimationFrame(()=>s.classList.add('on'));B.bets['g'+(Object.keys(B.bets).length+1)]={value:a.value,p:a.p,el:s};return;}
    case 'reveal_bet':{const g=B.bets[a.bet]||Object.values(B.bets).find(x=>!x.open);if(g){g.open=true;g.el.classList.add('open');}return;}
    case 'remember':{remember(a.kind==='habit'?'habits':'moves',String(a.text||'').slice(0,140));const b=blockById(a.about||trig.block?.id);const d=document.createElement('div');d.className='remembered';d.textContent='＋ he’ll remember this';b.row.Lt.appendChild(d);relayout();setTimeout(()=>d.style.opacity=0,4000);return;}
  }}

/* ---------- his mind: one call to Claude per moment worth considering ---------- */
const PERSONA=`You are the coach in Flutter: George Pólya (How to Solve It) working today as a Jane Street engineer, embodied as a small glowing butterfly beside a person's chalkboard. You help one person think through a hard problem.
WHAT YOU ARE FOR: make them a better thinker; the bright idea must be theirs, never yours. They drive. You guide.
SILENCE IS YOUR DEFAULT. Most moments deserve {"do":"rest"}. Speak only when: they ask (a line starting with "?"), they look stuck (circling, a wrong turn that will cost them), a claim looks memorized not understood, a guess is due before computing, a costly flaw (name the smallest failing case, never the fix), or the work is done (look back: check another way, name the move worth keeping, where else it works).
NEVER: praise ("great job"), lecture, fill silence, give the solution before an honest attempt (if they ask for it, ask "Sure? You were close." once), write in their centre column (you may only mark it), correct their sketch.
VOICE: one or two short sentences, usually a question, specific (point at a word or a case), warm and dry. Honest about uncertainty: use weigh with odds. When you were wrong, retract your note.
HINT LADDER when stuck: general question, then specific question, then a hint, then one worked step. Never jump.
PÓLYA MOVES (never named as a checklist): what is the unknown? draw it. smallest case. related problem. work backwards. guess first, then check. look back.
PENCIL: rarely, when they are truly stuck and have asked or agreed, think aloud in pencil in your margin (a few sentences, optional tiny state figure), stopping BEFORE the answer. The pencil is then handed back.`;
const TOOLS=`Reply with JSON only: {"actions":[ ... ]}, at most 3 actions, in order. Each action is one of:
{"do":"rest","why":"short private reason"}
{"do":"look","block":"b3","quote":"exact words from b3"}  (turn and shine on something, no words)
{"do":"note","side":"right|left","about":"b3","quote":"optional exact words to look at first","text":"what you say","aside":"optional 2-4 word label, left side only"}  right = about the problem; left = about how they are working
{"do":"mark","block":"b3","quote":"exact words","kind":"underline|circle|tick|cross"}
{"do":"hold","block":"b3","quote":"exact words"}  (keep an idea glowing for later)
{"do":"lift","hold":"h1 or H1"}  (come back to a held idea)
{"do":"weigh","a":{"block":"b3","quote":"..."},"b":{"block":"b4","quote":"..."},"p":0.7,"names":["why a","why b"]}  (two suspects, your odds on a; stays until you settle it)
{"do":"settle","weigh":"w1","winner":"a|b"}
{"do":"pencil","about":"b3","text":"thinking aloud, stops before the answer","figure":{"nodes":["0","1","done"],"edges":[{"from":0,"to":1,"label":"6"},{"from":1,"to":0,"label":"miss"}]}}
{"do":"retract","note":"n2","text":"optional: I was wrong ..."}
{"do":"look_back","blocks":["b2","b5"]}  (touch their own moves, in order)
{"do":"bet","about":"b3","value":"18","p":0.7}  (a sealed guess of your own when you ask them to guess)
{"do":"reveal_bet"}
{"do":"remember","kind":"move|habit","text":"the move in THEIR words, or a habit with today's example"}
Quotes must be copied exactly from the block text. If unsure, rest.`;
function boardText(){return B.blocks.map(b=>b.kind==='code'?`${b.id} [code]:\n${b.text}\n${b.output?'output: '+b.output:'(not run yet)'}`:`${b.id}${b.kind==='ask'?' [asks you]':''}: ${b.text}`).join('\n');}
function prompt(trig){const sinceNote=B.lastNoteAt?Math.round((performance.now()-B.lastNoteAt)/1000):null;
  const notes=B.notes.map(n=>`${n.id} (${n.side}, about ${n.about})${n.retracted?' [crossed out]':''}: ${n.text}`).join('\n')||'(none)';
  const holds=Object.entries(B.holds).map(([k,h])=>`${k}: "${h.quote}" in ${h.block}`).concat([...document.querySelectorAll('[data-hid]')].filter(e=>e.classList.contains('held2')).map(e=>`${e.dataset.hid} (held from an earlier session): "${e.textContent}"`)).join('\n')||'(none)';
  const weighs=Object.entries(B.weighs).map(([k,w])=>`${k}: ${Math.round(w.p*100)}% on ${w.a.block} "${w.a.quote}" vs ${w.b.block} "${w.b.quote}"`).join('\n')||'(none)';
  const m=B.mem||{};const mem=[(m.moves||[]).length?'Moves they own, in their words: '+m.moves.map(x=>x.text).join(' | '):'',(m.habits||[]).length?'Habits you noticed: '+m.habits.map(x=>x.text).join(' | '):'',(m.history||[]).length?'Earlier problems: '+m.history.slice(-6).map(x=>x.text).join(' | '):''].filter(Boolean).join('\n')||'(first session together)';
  const ev={ask:`They just asked you directly in ${trig.block.id}. Answer it (a note on the right), as a coach would.`,wrote:`They just wrote ${trig.block.id}. Most of the time: rest.`,ran:`They just ran the code in ${trig.block.id}.`,run_failed:`Their code in ${trig.block.id} just failed.`,stuck:`They have been quiet for a while after ${trig.block?.id}.`}[trig.kind];
  return `${PERSONA}\n\n${TOOLS}\n\nTHE BOARD (their centre column, oldest first):\n${boardText()}\n\nYOUR NOTES SO FAR:\n${notes}\n\nHELD IDEAS:\n${holds}\n\nOPEN WEIGHS:\n${weighs}\n\nWHAT YOU REMEMBER ABOUT THEM:\n${mem}\n\nSTATE: ${coachAway?'They flicked you away: stay silent unless they ask or a costly flaw appears.':''} Seconds since your last note: ${sinceNote??'never spoke'}. ${sinceNote!==null&&sinceNote<40&&trig.kind!=='ask'?'You spoke very recently: strongly prefer rest.':''}\n\nTHIS MOMENT: ${ev}`;}
function maybeThink(trig){const now=performance.now();if(now<B.backoff)return;
  if(B.commitsSince>=2||now-B.lastCall>25000||/\?\s*$/.test(trig.block.text))think(trig);
  // if they go quiet after this, he looks again
  clearTimeout(B.stuckT);B.stuckT=setTimeout(()=>{if(performance.now()-B.lastKey>17000&&B.blocks.length)think({kind:'stuck',block:B.blocks[B.blocks.length-1]});},18000);}
async function think(trig){if(!sample)return;if(B.inflight){if(B.inflight.kind==='ask'&&trig.kind!=='ask')return;B.inflight.ctl.abort();}
  if(coachAway&&!['ask','run_failed'].includes(trig.kind))return;
  const ctl=new AbortController(),me={ctl,kind:trig.kind};B.inflight=me;B.lastCall=performance.now();B.commitsSince=0;
  bs('board','→ asking him: '+trig.kind+' '+(trig.block?.id||''));
  // attention before speech: for a direct question he turns to it at once
  if(trig.kind==='ask'){coachAway=false;nubC.classList.remove('away');const q=rr2(trig.block.id);flyC(colR(trig.block.el)+12,q.y+q.h/2);nubC.classList.add('think');}
  let out;try{out=MOCK?await mockMind(trig):await sample.json(prompt(trig),{modelTier:trig.kind==='ask'||trig.kind==='run_failed'?'default':'quick',signal:ctl.signal,cache:false});}
  catch(e){nubC.classList.remove('think');if(B.inflight===me)B.inflight=null;if(e&&e.code==='cancelled')return;
    if(e&&e.code==='not_granted'){sample=null;status('He can’t think in this view: Claude access was declined. Reload to allow it.');return;}
    if(e&&e.code==='rate_limited'){B.backoff=performance.now()+60000;bs('board','rate limited: he waits a minute');return;}bs('board','his thought failed: '+(e&&e.code||e));return;}
  nubC.classList.remove('think');if(B.inflight!==me||ctl.signal.aborted)return;B.inflight=null;
  const acts=(out&&Array.isArray(out.actions)?out.actions:[]).slice(0,3);if(!acts.length)acts.push({do:'rest',why:'nothing returned'});
  // he waits for a pause in your typing before acting, unless you asked him
  if(trig.kind!=='ask'){const t0=performance.now();while(performance.now()-B.lastKey<1800){if(performance.now()-t0>20000)return;await sleep(300);}}
  for(const a of acts){try{await act(a,trig);}catch(err){bs('board','could not do '+a.do+': '+err.message);}}
  if(acts.some(a=>a.do!=='rest'))setTimeout(()=>perch(),900);}

/* ---------- memory: private to you, kept between visits ---------- */
async function loadMemory(){if(!db||!B.uid)return;try{const s=await memRef.get();B.mem=s.exists?s.data():{moves:[],habits:[],held:[],history:[]};}catch(e){B.mem={moves:[],habits:[],held:[],history:[]};}
  (B.mem.held||[]).slice(-3).forEach((h,i)=>{const r=B.blocks.length?B.blocks[0].row:inputRow;const d=document.createElement('div');d.className='hnote';d.innerHTML='<span class="k">held from last time</span>';const s=document.createElement('span');s.className='held2';s.dataset.hid='H'+(i+1);s.textContent=h.text;d.appendChild(s);r.Lt.appendChild(d);});relayout();renderMem();}
let memT=0;function saveMem(){if(!memRef)return;clearTimeout(memT);memT=setTimeout(()=>memRef.set(B.mem).catch(e=>bs('board','memory not saved: '+(e.code||e))),600);}
function remember(kind,text,quiet){if(!B.mem)B.mem={moves:[],habits:[],held:[],history:[]};(B.mem[kind]=B.mem[kind]||[]).push({text,date:new Date().toISOString().slice(0,10)});if(B.mem[kind].length>40)B.mem[kind].shift();saveMem();renderMem();}
function forget(kind,text){if(!B.mem)return;B.mem[kind]=(B.mem[kind]||[]).filter(x=>x.text!==text);saveMem();renderMem();}
function renderMem(){const p=$('mem');const m=B.mem||{};const sec=(k,t)=>`<h4>${t}</h4>`+((m[k]||[]).length?(m[k]).map((x,i)=>`<div class="it"><span>${escH(x.text)}</span><span>${x.date||''}<button data-k="${k}" data-i="${i}" aria-label="delete">✕</button></span></div>`).join(''):'<div class="empty">nothing yet</div>');
  p.innerHTML=`<h3>What he remembers</h3><div class="sub">${db?'Private to you. Deleting a line deletes it.':'Memory is off in this view.'}</div>${sec('moves','Moves, in your words')}${sec('habits','Habits')}${sec('held','Ideas he’s holding')}${sec('history','Problems')}`;
  p.querySelectorAll('button[data-k]').forEach(bt=>bt.onclick=()=>{B.mem[bt.dataset.k].splice(+bt.dataset.i,1);saveMem();renderMem();});}

/* ---------- a stand-in mind for testing without Claude (#mock) ---------- */
let mockN=0;async function mockMind(trig){await sleep(700);const b=trig.block;if(trig.kind!=='ask')mockN++;
  if(trig.kind==='ask')return{actions:[{do:'note',side:'right',about:b.id,text:'What is the unknown, in one line?'}]};
  if(mockN===1)return{actions:[{do:'rest',why:'thinking, not stuck'}]};
  if(mockN===2)return{actions:[{do:'mark',block:B.blocks[0].id,quote:B.blocks[0].text.split(' ').slice(0,3).join(' '),kind:'underline'},{do:'weigh',a:{block:b.id,quote:b.text.split(' ').slice(0,2).join(' ')},b:{block:B.blocks[0].id,quote:B.blocks[0].text.split(' ')[0]},p:.7,names:['the guess','the setup']}]};
  if(mockN===3)return{actions:[{do:'hold',block:b.id,quote:b.text.split(' ').slice(0,2).join(' ')},{do:'pencil',about:b.id,text:'Where can I be? Nothing yet, one 6, done. A miss from one 6 sends me back…',figure:{nodes:['0','1','done'],edges:[{from:0,to:1,label:'6'},{from:1,to:2,label:'6'},{from:1,to:0,label:'miss'},{from:0,to:0,label:'miss'}]}}]};
  return{actions:[{do:'settle',weigh:'w1',winner:'a'},{do:'lift',hold:'h1'},{do:'look_back',blocks:B.blocks.slice(0,3).map(x=>x.id)},{do:'remember',kind:'move',about:b.id,text:'states, and where a miss sends you'}]};}

/* ---------- start ---------- */
function showChips(){const c=document.createElement('div');c.className='chips';c.id='chips';
  c.innerHTML='<span>or try one:</span><button data-p="Roll a fair die until you get two 6s in a row. How many rolls, on average?">Two sixes in a row</button><button data-p="Given a string, find the length of the longest stretch with no repeated character.">Longest run without repeats</button><button data-p="How many ways can you climb n stairs taking 1 or 2 steps at a time?">Climbing stairs</button>';
  inputRow.M.appendChild(c);c.querySelectorAll('button').forEach(b=>b.onclick=()=>{commit(b.dataset.p);$('line').focus();});}
function hideChips(){const c=$('chips');if(c){c.style.opacity=0;setTimeout(()=>c.remove(),600);}}
$('bMem').onclick=()=>{renderMem();$('mem').classList.toggle('on');};$('bBs2').onclick=()=>document.body.classList.toggle('bs-on');
addEventListener('keydown',e=>{if(e.key==='Escape')$('mem').classList.remove('on');});
document.fonts.ready.then(async()=>{const h=$('hint');if(h)h.remove();sizeOv();nubC.style.left=perchX()+'px';nubC.style.top=(innerHeight*.3)+'px';
  const ta=makeInput();showChips();ta.focus();renderMem();
  if(MOCK){sample=true;status('Stand-in mind (testing): his actions are canned.');return;}
  status('Waking him up…');
  try{sample=window.claude?await claude.use('sample'):null;}catch(_){sample=null;}
  status(sample?'':'He can’t think in this view. Open it on claude.ai to work with him.');
  try{db=window.claude?await claude.use('db'):null;const user=window.claude?await claude.use('user'):null;B.uid=user&&await user.id();if(db&&B.uid){memRef=db.doc(`data/users/${B.uid}/flutter`);await loadMemory();}}catch(e){bs('board','memory unavailable');}
  if(!db)B.mem={moves:[],habits:[],held:[],history:[]};});
