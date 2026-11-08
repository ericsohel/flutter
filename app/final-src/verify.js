/* =====================================================================================
   The checks panel: only the things that can't be checked from the build machine.
   Opened from "◇ run the checks" (top left). Nothing here is saved to your board or his memory.
   ===================================================================================== */
(function(){
const P='Roll a d20 that starts on 1. 100 turns: each turn roll, or take the face in dollars. How do I play?';
const DP='faces = range(1, 21)\nV = {f: 0.0 for f in faces}          # 0 turns left\nfor turn in range(100):\n    roll = sum(V.values()) / 20\n    V = {f: max(f + V[f], roll) for f in faces}\nprint(round(V[1], 1))\nassert round(V[1]) == 1773';
const live=()=>!!sample&&sample!==true;
const CHECKS=[
 {id:'sound',title:'Chalk sound and dust, only when he draws',
  look:'You should hear chalk scratching and see a little dust while the diagram draws, and nothing at all while you type in the box below it.',
  run:async(out)=>{const b=lastPerson()||(commit(P),lastPerson());await act({do:'make',kind:'figure',after:b&&b.id,figure:{kind:'tree',alt:'One roll: 18 or more with chance 3/20, otherwise roll again.',caption:'one roll',root:{label:'roll',children:[{label:'18+ take',edge:'3/20'},{label:'roll again',edge:'17/20'}]}}},{kind:'ask',block:b&&b.id});
    ta.focus();out('Drawn. Now type a few letters in the line below it: that should be silent.');}},
 {id:'python',title:'Python runs on the published page',
  look:'The first run takes a few seconds while Python loads. You should see 1773.3 printed, with a green dot for the assert.',
  run:async(out)=>{out('Loading Python…');const b=openCode('python',{text:DP,owner:'person'});leaveFocus();await runBlock(b,{by:'person'});out(b.err?'Error: '+b.err:'Printed: '+String(b.output||'').trim()+(b.checks&&b.checks.length?(b.checks.every(c=>c.ok)?' · assert ✓':' · assert ✗'):''));}},
 {id:'coach',title:'Flutter’s real mind',
  look:'claude.ai asks once to let the page use Claude. Then he responds to your guess in his own way: maybe a circle, a question, a sealed guess, or nothing at all. Check that it feels like him and stays out of your column.',
  run:async(out)=>{if(!live())return out('This only works on claude.ai.');out('Writing the problem and a guess…');commit(P);await sleep(5000);commit('Guess: roll until about 15, then take every turn.');out('Done. Watch the board for 15–20 seconds. “his thinking” on the bottom edge shows every decision.');}},
 {id:'board',title:'The board’s real judgement',
  look:'After an answer line, the board (not Flutter) should give it weight and let the old guess fade. Its moves are listed here. It should never change your words.',
  run:async(out)=>{if(!live())return out('This only works on claude.ai.');if(!M.blocks.some(b=>/15/.test(b.text||'')))commit(P),await sleep(800),commit('Guess: roll until about 15, then take every turn.'),await sleep(800);
    commit('k = 18 → about $1,773. Roll to 18, then take forever.');out('Asking the board…');await sleep(2500);const r=await window.BOARD.lookNow();
    out(r.err?'Could not ask: '+r.err:(r.ops.length?'Its moves: '+r.ops.map(o=>o.do+(o.block?' '+o.block:'')+(o.role?' → '+o.role:'')).join(' · '):'It chose to change nothing.'));}}];
let res={};try{res=JSON.parse(sessionStorage.getItem('flutterChecks')||'{}');}catch(_){}
const keep=()=>{try{sessionStorage.setItem('flutterChecks',JSON.stringify(res));}catch(_){}};
function open(){if(document.getElementById('checks'))return;
  // a scratch board: nothing saved, no recorded session
  boardRef=null;memRef=null;M.replay=false;try{clearBoard();}catch(_){}hideChips(true);
  const p=document.createElement('aside');p.id='checks';p.setAttribute('aria-label','Checks');
  p.innerHTML=`<div class='ch-hd'><b>Four checks</b><span>Run each, then mark it. Nothing here is saved.</span><button class='ch-x' aria-label='Close'>close</button></div>`+CHECKS.map((c,i)=>`<section data-id='${c.id}'>
    <div class='ch-t'><i>${i+1}</i>${c.title}</div><p class='ch-l'>${c.look}</p>
    <div class='ch-row'><button class='ch-run'>Run</button><button class='ch-ok' aria-pressed='${res[c.id]==='ok'}'>✓ works</button><button class='ch-no' aria-pressed='${res[c.id]==='no'}'>✗ doesn’t</button></div>
    <p class='ch-out' aria-live='polite'></p></section>`).join('')+`<div class='ch-ft'><button class='ch-copy'>Copy my results</button><span class='ch-cp' aria-live='polite'></span></div>`;
  document.body.appendChild(p);document.body.classList.add('checking');
  p.querySelector('.ch-x').onclick=()=>{p.remove();document.body.classList.remove('checking');};
  p.querySelectorAll('section').forEach(sec=>{const c=CHECKS.find(x=>x.id===sec.dataset.id),o=sec.querySelector('.ch-out');const out=t=>o.textContent=t;
    sec.querySelector('.ch-run').onclick=async e=>{e.target.disabled=true;try{await c.run(out);}catch(err){out('Something broke: '+(err&&err.message||err));}e.target.disabled=false;};
    const mark=v=>{res[c.id]=v;keep();sec.querySelector('.ch-ok').setAttribute('aria-pressed',v==='ok');sec.querySelector('.ch-no').setAttribute('aria-pressed',v==='no');};
    sec.querySelector('.ch-ok').onclick=()=>mark('ok');sec.querySelector('.ch-no').onclick=()=>mark('no');});
  p.querySelector('.ch-copy').onclick=async()=>{const t=CHECKS.map((c,i)=>`${i+1}. ${c.title}: ${res[c.id]==='ok'?'✓ works':res[c.id]==='no'?'✗ doesn’t':'not checked'}`).join('\n');const s=p.querySelector('.ch-cp');
    try{await navigator.clipboard.writeText(t);s.textContent='Copied. Paste it into the chat.';}catch(_){s.textContent=t;}};}
const go=()=>{const b=document.createElement('button');b.id='checksBtn';b.textContent='◇ run the checks';b.onclick=open;document.body.appendChild(b);};
setTimeout(go,0);
})();
