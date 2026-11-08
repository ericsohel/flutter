/* =====================================================================================
   The Board: the second agent. Flutter thinks about the problem with you; the Board thinks only about
   how the work looks. It sizes lines by the role they play, lets superseded lines step back, folds a
   finished part's working away, and hangs the part as a plate. At the end it hangs the plates as a gallery.
   It never changes, corrects or deletes your words, and never judges whether something is right.
   ===================================================================================== */
(function(){
const BOARD_MIND=`You are the Board in Flutter: the slate itself, and its curator. Flutter, the coach, thinks about the problem with the person. You never do. You think about how the work looks.

Your taste is a gallery wall: near-black, very few large things, a great deal of space. A finished board should be beautiful to look at, the way a mathematician's board is after a good hour: the scaffolding has stepped back and what mattered stands out.

What you may do, and nothing else:
{"do":"role","block":"b3","role":"scratch|claim|question|result|motto"}   give a line the weight its role deserves. A guess or aside is scratch (small, quiet). A step of reasoning is a claim. A line addressed to the coach is a question. A line that lands an answer is a result. A line that says what the whole thing was about is a motto.
{"do":"fade","block":"b2","why":"superseded by b6"}   a line the person has moved past steps back into haze. It stays readable on hover.
{"do":"unfade","block":"b2"}
{"do":"plate","part":"I","title":"roll or take","blocks":["b1","b2"],"numeral":"18","answer":"$1,773","line":"b6","quote":"n5","figure":"n4"}   a part is finished: fold its working (blocks listed) away under a one-line summary, and hang the part as a plate: the numeral, the answer, the person's own line that landed it, one line of the coach's, and one of his drawings.
{"do":"gallery"}   every part is plated: hang the plates side by side as the finished board.
{"do":"rest"}   most of the time, change nothing.

Rules you keep:
- You never change, correct, complete or delete the person's words. Folded work is one click away.
- A role comes from what a line does, never from whether it is right. Judgement belongs to the coach and the person.
- Only plate a part when the person has clearly finished it (they moved on, or wrote its answer and the coach checked it).
- Numerals and answers are copied from the person's own lines.
- Be sparing. One or two moves at a time. Never celebrate.

Reply with JSON Lines only.`;

/* ---------- what each move looks like ---------- */
const ROLES=['scratch','claim','question','result','motto'];
function role(id,r){const b=blk(id);if(!b||!ROLES.includes(r))return;ROLES.forEach(x=>b.el.classList.remove('r-'+x));b.el.classList.add('r-'+r);b.role=r;relayout();}
function fade(id){const b=blk(id);if(!b)return;b.row.classList.add('faded');b.faded=true;relayout();}
function unfade(id){const b=blk(id);if(!b)return;b.row.classList.remove('faded');b.faded=false;relayout();}
const plates=[];
async function plate(op){const ids=(op.blocks||[]).filter(blk);if(!ids.length)return;const last=blk(ids[ids.length-1]);
  // fold the working away under a single line
  const fold=row();fold.classList.add('fold-row');last.row.after(fold);
  const n=ids.length;fold.children[1].innerHTML=`<button class='fold'><span>${esc2(op.part||'')} · the working, ${n} line${n>1?'s':''}</span><em>show</em></button>`;
  const rows=ids.map(i=>blk(i).row);const btn=fold.querySelector('button');
  btn.onclick=()=>{const open=fold.classList.toggle('open');rows.forEach(r=>r.classList.toggle('folded',!open));btn.querySelector('em').textContent=open?'hide':'show';relayout();};
  rows.forEach(r=>r.classList.add('folding'));await sleep(700);rows.forEach(r=>{r.classList.remove('folding');r.classList.add('folded');});
  // the plate
  const pr=row();pr.classList.add('wide','plate-row');pr.dataset.span='all';fold.after(pr);
  const card=document.createElement('div');card.className='plate';
  const line=blk(op.line),q=M.notes.find(x=>x.id===op.quote)||null,f=M.notes.find(x=>x.id===op.figure)||(blk(op.figure)?{el:blk(op.figure).el}:null);
  card.innerHTML=`<div class='pnum'>${esc2(op.numeral||'')}</div><div class='pbody'><div class='ptitle'>${esc2(op.part||'')}${op.title?' · '+esc2(op.title):''}</div><div class='pans'>${esc2(op.answer||'')}</div><div class='pfig'></div>
    ${line?`<p class='pyou'>${esc2(line.text)}<span>you</span></p>`:''}${q?`<p class='phim'>${esc2(String(q.text).replace(/ \[sketch:.*\]$/,''))}<span>Flutter</span></p>`:''}</div>`;
  const svgs=f&&f.el?[...f.el.querySelectorAll('svg')].filter(x=>x.querySelector('path,text')):[];const svg=svgs[svgs.length-1];if(svg){const c=svg.cloneNode(true);c.removeAttribute('style');c.querySelectorAll('[style]').forEach(e=>{e.style.transition='none';e.style.strokeDasharray='';e.style.strokeDashoffset='';});card.querySelector('.pfig').appendChild(c);}
  pr.children[1].appendChild(card);relayout();camTo(docY(card));await sleep(60);card.classList.add('on');
  plates.push({card,part:op.part});await sleep(1400);}
async function gallery(){if(!plates.length)return;const gr=row();gr.classList.add('wide','gallery-row');gr.dataset.span='all';inputRow.before(gr);
  const wall=document.createElement('div');wall.className='wall';gr.children[1].appendChild(wall);
  for(const p of plates){const r=p.card.closest('.row');wall.appendChild(p.card);if(r&&!r.querySelector('.plate'))r.remove();}
  relayout();camTo(docY(wall));wall.classList.add('hung');await sleep(1200);}
const esc2=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');

async function act(op){const k=op&&op.do;if(!k||k==='rest')return;
  logAct('board',k+(op.block?' '+op.block:'')+(op.role?' → '+op.role:'')+(op.part?' · part '+op.part:'')+(op.why?' · '+op.why:''));
  if(k==='role')return role(op.block,op.role);if(k==='fade')return fade(op.block);if(k==='unfade')return unfade(op.block);
  if(k==='plate')return plate(op);if(k==='gallery')return gallery();}
window.BOARD={act,MIND:BOARD_MIND};

/* ---------- live: the Board looks again whenever the work changes, and only when the coach is quiet ---------- */
function snapshot(){return M.blocks.map(b=>`${b.id}${b.owner==='coach'?' (coach)':''}${b.role?' ['+b.role+']':''}${b.faded?' [faded]':''}${b.row.classList.contains('folded')?' [folded]':''}: ${b.kind==='code'?'[code] '+(b.output||''):String(b.text||b.alt||'').slice(0,200)}`).join('\n')
  +'\n\nCOACH NOTES:\n'+M.notes.map(n=>`${n.id}${n.el&&n.el.querySelector&&n.el.querySelector('svg')?' (has a drawing)':''}: ${String(n.text).slice(0,120)}`).join('\n')
  +'\n\nPLATES HUNG: '+(plates.map(p=>p.part).join(', ')||'none');}
// without a mind (or between calls), roles come from the shape of a line
function guessRole(b){const t=String(b.text||'').trim();if(b.owner!=='person'||b.kind!=='text'&&b.kind!=='ask')return null;
  if(t.startsWith('?'))return 'question';if(/^(guess|maybe|i think|probably|not sure)/i.test(t))return 'scratch';
  if(/(→|=>|\bso\b|therefore).*(\$?\d[\d,.]*)\s*[.!]?\s*$/i.test(t)||/=\s*-?\$?\d[\d,.]*\s*\.?$/.test(t))return 'result';return 'claim';}
let seen=0,timer=0,thinking=false;
async function look(){if(M.replay||thinking)return;M.blocks.forEach(b=>{if(!b.role){const r=guessRole(b);if(r)role(b.id,r);}});
  if(!sample||sample===true)return;thinking=true;
  try{const p=`${BOARD_MIND}\n\nTHE BOARD NOW:\n${snapshot()}\n\nYour reply (JSON Lines):`;const r=await sample(p,{modelTier:'quick',cache:false});
    for(const op of MIND.lines(String(r&&r.text||r)+'\n',0).acts)await act(op);}catch(_){}
  thinking=false;}
// one deliberate look, used by the checks panel: returns what the board's mind said and did
window.BOARD.lookNow=async()=>{if(!sample||sample===true)return{err:'no mind here: this works only on claude.ai'};
  const p=`${BOARD_MIND}\n\nTHE BOARD NOW:\n${snapshot()}\n\nYour reply (JSON Lines):`;let raw='';
  try{const r=await sample(p,{modelTier:'quick',cache:false});raw=String(r&&r.text!=null?r.text:r);}catch(e){return{err:(e&&(e.code||e.message))||String(e)};}
  const ops=MIND.lines(raw+'\n',0).acts;for(const op of ops)await act(op);return{raw,ops};};
setInterval(()=>{if(M.replay)return;if(M.blocks.length!==seen&&!M.busy){seen=M.blocks.length;clearTimeout(timer);timer=setTimeout(look,2500);}},800);
})();
