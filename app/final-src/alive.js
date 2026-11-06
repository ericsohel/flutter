/* =====================================================================================
   Flutter: the problem, alive. One session of "longest run without repeats".
   The example string is a live object: it lights up as you describe an idea, plays your
   rule out, pushes back with a case of its own, and replays your code when you run it.
   Coding is a focused mode; feedback comes only after you run.
   ===================================================================================== */
const HANDB=document.createElement('div'); // the board's own hand: writes without moving the butterfly
async function gsay(parent,src,cls=''){const d=document.createElement('div');d.className='gcap '+cls;addChars(d,src);parent.appendChild(d);relayout();await write(d,13,HANDB);return d;}
async function showKey(t){const k=$('keycap');k.textContent=t;k.classList.add('on');await sleep(1200);k.classList.remove('on');await sleep(300);}
addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();window.paused=!window.paused;}});
$('again2').onclick=()=>location.reload();

/* ---------- the live string ---------- */
function Strip(parent,s,cls=''){const el=document.createElement('div');el.className='strip '+cls;
  const brk=document.createElement('div');brk.className='brk';el.appendChild(brk);
  const tiles=[...s].map(ch=>{const t=document.createElement('div');t.className='tile';t.textContent=ch;el.appendChild(t);return t;});
  const ptr=document.createElement('div');ptr.className='ptr';ptr.textContent='i';el.appendChild(ptr);
  const cnt=document.createElement('div');cnt.className='cnt';el.appendChild(cnt);
  parent.appendChild(el);relayout();
  const api={el,tiles,s,
    win(l,r,kind=''){if(l>r){brk.classList.remove('on');return;}const a=tiles[l],b=tiles[r];brk.style.left=(a.offsetLeft-5)+'px';brk.style.width=(b.offsetLeft+b.offsetWidth-a.offsetLeft+10)+'px';
      brk.classList.add('on');brk.classList.toggle('bad',kind==='bad');brk.classList.toggle('good',kind==='good');
      tiles.forEach((t,k)=>{t.classList.toggle('in',k>=l&&k<=r&&kind!=='bad');t.classList.toggle('out',k<l);});},
    at(i){if(i<0){ptr.style.opacity=0;return;}const t=tiles[i];ptr.style.left=(t.offsetLeft+t.offsetWidth/2)+'px';ptr.style.opacity=1;},
    rep(...ks){tiles.forEach((t,k)=>t.classList.toggle('rep',ks.includes(k)));},
    say(html){cnt.innerHTML=html;cnt.classList.toggle('on',!!html);},
    rest(){brk.classList.remove('on','bad','good');ptr.style.opacity=0;cnt.classList.remove('on');tiles.forEach(t=>t.classList.remove('in','out','rep'));},
    // play a trace: each step {i, l, best, len, reps}
    async play(steps,ms=650,fmt){for(const st of steps){this.at(st.i);this.rep(...(st.reps||[]));this.win(st.l,st.i,st.kind||'');this.say(fmt?fmt(st):`window <b>${st.i-st.l+1}</b> · best <b>${st.best}</b>`);await sleep(ms);if(st.reps&&st.reps.length)await sleep(ms*.6);}this.rep();}};
  return api;}
// the person's rules and code, run for real on the string
function trace(s,{naive=false,plus1=true}={}){const seen={},out=[];let l=0,best=0;
  [...s].forEach((ch,i)=>{const reps=[];if(ch in seen){reps.push(seen[ch],i);l=naive?seen[ch]+1:Math.max(l,seen[ch]+1);}seen[ch]=i;best=Math.max(best,i-l+(plus1?1:0));
    const win=s.slice(l,i+1),dup=new Set(win).size!==win.length;out.push({i,l,best,reps:dup?[...win].map((c,k)=>win.indexOf(c)!==win.lastIndexOf(c)?l+k:-1).filter(k=>k>=0):reps,kind:dup?'bad':''});});return out;}
const result=(s,o)=>{const t=trace(s,o);return t.length?t[t.length-1].best:0;};
// an object never jumps: it moves to where it's needed
async function moveTo(el,parent,before=null){const r0=el.getBoundingClientRect();before?parent.insertBefore(el,before):parent.appendChild(el);const r1=el.getBoundingClientRect();
  // moved with relative offsets rather than a transform: a transformed layer makes the chalk text around it render dim
  el.style.position='relative';el.style.transition='none';el.style.left=(r0.left-r1.left)+'px';el.style.top=(r0.top-r1.top)+'px';relayout();await new Promise(r=>setTimeout(r,30));
  el.style.transition='left 1.1s cubic-bezier(.5,0,.2,1),top 1.1s cubic-bezier(.5,0,.2,1)';el.style.left='0px';el.style.top='0px';follow(el);await sleep(1150);el.style.transition='';el.style.left='';el.style.top='';relayout();}
// the unknown you underline lifts off and stays pinned above your work
async function pinUnknown(el,text){const r=el.getBoundingClientRect(),f=document.createElement('div');f.className='flyword';f.textContent=text;f.style.left=r.left+'px';f.style.top=r.top+'px';f.style.fontSize='17px';document.body.appendChild(f);
  const st=$('sticky');st.innerHTML='<b>the unknown</b>'+text;st.style.visibility='hidden';st.classList.add('on');const t=st.getBoundingClientRect();
  await new Promise(r=>setTimeout(r,40));f.style.left=(t.left+t.width/2-f.offsetWidth*13/34)+'px';f.style.top=(t.top+6)+'px';f.style.fontSize='13px';await sleep(1200);st.style.visibility='';f.style.opacity=0;setTimeout(()=>f.remove(),500);}

/* ---------- the session ---------- */
async function session(){
  await sleep(900);const h=$('hint');if(h){h.style.opacity=0;setTimeout(()=>h.remove(),1200);}await sleep(500);
  // the problem arrives
  let r=row();const t=you(r.M,'Longest run without repeats','title');await write(t,50);
  const st=you(r.M,'Given a string, find [[the length of the longest stretch with no repeated character|unk]].');await write(st);
  const ex=you(r.M,'For example:');await write(ex);
  const S=Strip(r.M,'abcabcbb');S.el.style.opacity=0;S.el.style.transition='opacity .8s';await sleep(60);S.el.style.opacity=1;await sleep(900);
  // you underline the unknown; it lifts and stays with you
  await underline('unk',K.a);await sleep(300);await pinUnknown($('unk'),'the length of the longest stretch with no repeated character');

  // your first idea: the string answers as you write it
  r=row();const a1=you(r.M,'Keep a [[window|win]] of distinct characters and grow it to the right.');await write(a1);
  await moveTo(S.el,r.M);
  for(let k=0;k<3;k++){S.at(k);S.win(0,k);S.say(`window <b>${k+1}</b>`);await sleep(520);}
  await sleep(500);
  const a2=you(r.M,'When a repeat comes in, start the window right after the earlier copy.');await write(a2);
  await S.play(trace('abcabcbb',{naive:true}),620);S.at(-1);
  S.say('best <b>3</b>');await sleep(900);
  const a3=you(r.M,'So the answer is 3.');await write(a3);
  bsQuiet();

  // the problem pushes back with a case of its own
  r=row();await sleep(1200);
  const P=Strip(r.M,'abba','small');P.el.style.opacity=0;P.el.style.transition='opacity 1s';await sleep(50);P.el.style.opacity=1;
  const pc=await gsay(r.M,'the problem has one more case for your rule');
  await sleep(700);const q=rel(P.el);BF.S.aim={x:q.x+q.w/2,y:q.y+q.h/2};
  await P.play(trace('abba',{naive:true}),900);await sleep(1200);BF.S.aim=null;
  const b1=you(r.M,'It slid [[backwards|bk]]: at the last a the window jumped back to after the first a, and now both b’s are inside.');await write(b1);
  const b2=you(r.M,'The start of the window should only ever move forward.');await write(b2);
  await underline('bk',K.a);
  P.rest();await sleep(400);await P.play(trace('abba'),800,st=>`window <b>${st.i-st.l+1}</b> · best <b>${st.best}</b>`);P.win(2,3,'good');P.say('best <b class="ok">2</b> ✓');
  await sleep(900);

  // focus coding
  r=row();r.classList.add('focusrow');const open=you(r.M,'```');open.style.fontFamily='"Geist Mono",monospace';await write(open,60);await sleep(300);open.remove();
  document.body.classList.add('focus');const fc=document.createElement('div');fc.className='focuscap';fc.textContent='focus · nothing runs until you do';r.M.appendChild(fc);
  const ed=codeBox(r.M,'',`def longest(s):
    seen, left, best = {}, 0, 0
    for i, ch in enumerate(s):
        if ch in seen:
            left = max(left, seen[ch] + 1)
        seen[ch] = i
        best = max(best, [[i - left|bl]])
    return best`,{dots:5});ed.classList.add('editor','grow');ed.querySelector('.cap').style.visibility='hidden';relayout();follow(ed);
  await write(ed,26);await sleep(1400);
  // run
  await showKey('⌘ ↵  run');fc.style.opacity=0;document.body.classList.remove('focus');ed.querySelector('.cap').style.visibility='';await sleep(700);
  const tests=[['abcabcbb',3],['bbbbb',1],['pwwkew',3],['',0],['abba',2]];
  const dots=[...ed.querySelectorAll('.dots i')];
  for(let k=0;k<tests.length;k++){const[s,want]=tests[k],got=result(s,{plus1:false});dots[k].classList.add(got===want?'ok':'no');await sleep(260);}
  ed.querySelector('.res').innerHTML='<span class="f">1 of 5 · longest("abcabcbb") returned 2, expected 3</span>';
  // the string comes down to the code and replays what your code actually did
  await moveTo(S.el,r.M,ed);S.rest();await sleep(300);
  await S.play(trace('abcabcbb',{plus1:false}),520,st=>`window <b>${st.i-st.l+1}</b> · your best <b class="${st.i-st.l+1!==st.i-st.l?'bad':''}">${st.best}</b>`);
  S.win(0,2);S.at(2);S.say('window <b>3</b> · your best <b class="bad">2</b>');
  await sleep(600);
  // only now does feedback come in
  const c=await coach(r.Rt,'The window holds three. Your best says two. Which one is the length?');
  await sleep(1300);
  const old=$('bl');const fix=document.createElement('span');addChars(fix,'i - left + 1');old.after(fix);old.style.display='none';relayout();await write(fix,60);
  await showKey('⌘ ↵  run');
  dots.forEach(d=>d.className='');await sleep(300);for(const d of dots){d.classList.add('ok');await sleep(200);}
  ed.querySelector('.res').innerHTML='<span class="p">✓ 5 of 5 · 50,000 characters in 9 ms</span>';
  S.rest();await sleep(200);await S.play(trace('abcabcbb'),300,st=>`window <b>${st.i-st.l+1}</b> · best <b>${st.best}</b>`);S.win(0,2,'good');S.at(-1);S.say('best <b class="ok">3</b> ✓');
  $('sticky').innerHTML='<b>the unknown</b>the length of the longest stretch with no repeated character <span style="color:#93d6d0;font-style:normal;margin-left:8px">= 3</span>';
  await sleep(1500);
  r=row();await coach(r.Lt,'Look at what you used: a window that only moves forward. That move will come back.',{aside:'looking back'});
  await lookBack(['win','bk']);
}
function bsQuiet(){} // the coach says nothing during the first idea: the problem answers instead

document.fonts.ready.then(()=>{if(location.hash.includes('fast'))speed=8;sizeOv();nubC.style.left=perchX()+'px';nubC.style.top=(innerHeight*.3)+'px';session().catch(e=>console.error(e));});
