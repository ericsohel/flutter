/* =====================================================================================
   Flutter, the master demo. A board you think on, and a coach who is a real mind with every
   tool on it. You drive; he guides, builds what you ask, and does whatever he judges right.
   Needs: engine.js (body, chalk, marks), mind.js (who he is, his prompt).
   ===================================================================================== */
const escH=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const HANDB=document.createElement('div');
const M={blocks:[],notes:[],holds:{},weighs:{},bets:{},pencils:[],seq:0,nseq:0,lastKey:0,lastNoteAt:null,t0:Date.now(),
  busy:false,pending:null,card:null,cardAsked:false,mem:null,uid:null,undo:[],log:[],askQuote:null,pin:null,recent:'',replay:false,quietT:0,figs:[]};
let sample=null,db=null,memRef=null,boardRef=null;
const MOCK=location.hash.includes('mock');
const blk=id=>M.blocks.find(b=>b.id===id);
const lastPerson=()=>[...M.blocks].reverse().find(b=>b.owner==='person');
function think$(t){const L=$('bslog');if(!L)return;const d=document.createElement('div');d.className='bl';d.innerHTML=t;L.appendChild(d);while(L.children.length>40)L.firstChild.remove();L.scrollTop=1e9;}
function logAct(who,t){think$(`<span class="who ${who}">${who}</span><span class="t">${escH(t)}</span>`);}
function edge(t){const s=$('edgeStatus');if(s)s.textContent=t||'';}

/* ---------- body: calmer, and the person owns the page ---------- */
BF.S.idleNext=1e12; // no idle flutter-offs while someone is thinking
flyC=function(x,y,{show=false}={}){const n=nubC;n._tx=x;n._ty=y;if(show)camTo(board.getBoundingClientRect().top+scrollY+y);
  if(window.calm)return new Promise(res=>{n.style.transition='opacity .2s';n.style.opacity=0;setTimeout(()=>{n.style.left=x+'px';n.style.top=y+'px';n.style.opacity='';setTimeout(()=>{n.style.transition='';res();},220);},200);});
  return BF.plan(x,y);};
try{window.calm=matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(_){}

/* ---------- the board ---------- */
let inputRow,ta;
function makeInput(){inputRow=row();inputRow.classList.add('inrow');ta=document.createElement('textarea');ta.id='line';ta.rows=1;ta.spellcheck=false;
  ta.placeholder='Bring a problem. Just start writing.';ta.setAttribute('aria-label','your board');inputRow.M.appendChild(ta);
  ta.addEventListener('input',()=>{M.lastKey=performance.now();fit(ta);typing();});
  ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();const v=ta.value;ta.value='';fit(ta);commit(v);}
    else if(e.key==='Escape'){M.askQuote=null;ta.blur();}
    else if(e.key==='ArrowUp'&&!ta.value&&e.altKey){e.preventDefault();wayBack(-1);}});}
const fit=t=>{t.style.height='auto';t.style.height=t.scrollHeight+'px';};
function typing(){document.body.classList.add('typing');clearTimeout(M.typT);M.typT=setTimeout(()=>document.body.classList.remove('typing'),1600);
  if(BF.S.beam)BF.S.beam.end();
  M.pencils.forEach(p=>{if(!p.erased){p.erased=true;erase(p.el).then(sm=>setTimeout(()=>sm.remove(),900));}});clearTimeout(M.quietT);}
function newRow(after){const r=row();if(after)after.row.after(r);else inputRow.before(r);return r;}
function renderText(el,text){el.innerHTML='';addChars(el,text);el.querySelectorAll('.c').forEach(c=>c.classList.add('on'));}
function addBlock(b,{after=null,animate=false}={}){M.blocks.push(b);const r=newRow(after?blk(after):null);b.row=r;r.dataset.bid=b.id;
  const d=document.createElement('div');d.id=b.id;b.el=d;
  if(b.kind==='code')buildCode(b,d);
  else if(b.kind==='figure'){d.className='fig cfig'+(b.owner==='coach'?' made':'');d.innerHTML='<svg></svg>';}
  else{d.className='you chalk blk'+(b.owner==='coach'?' coachink':'')+(b.kind==='ask'?' ask':'')+(b.kind==='explain'?' explain':'');if(!animate)renderText(d,b.text);else addChars(d,b.text);}
  r.M.appendChild(d);
  if(b.owner==='coach'&&b.kind!=='code'&&b.req){const cap=document.createElement('div');cap.className='madecap';cap.textContent='made on request';r.M.appendChild(cap);}
  if(b.was){const tr=document.createElement('div');tr.className='trace';tr.textContent=b.was;d.after(tr);}
  if(b.owner==='person'&&b.kind!=='code')d.addEventListener('click',e=>{if(getSelection().toString())return;editBlock(b);});
  relayout();reorder();return b;}
function reorder(){const ids=[...board.querySelectorAll('.row[data-bid]')].map(r=>r.dataset.bid);M.blocks.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));}
function nextId(){return 'b'+(++M.seq);}

function commit(raw){const t=raw.replace(/\s+$/,'');if(!t.trim())return;hideChips();
  const cmd=t.trim();
  if(cmd.startsWith('/')&&boardCommand(cmd))return;
  if(cmd.startsWith('```')){openCode(cmd.slice(3).trim().toLowerCase().startsWith('js')?'js':'python');return;}
  const after=inputAfter();
  const b=addBlock({id:nextId(),owner:'person',kind:cmd.startsWith('?')?'ask':'text',text:t},{after});
  if(after)moveInputAfter(b);
  pushUndo('your line',()=>removeBlock(b));save();
  logAct('board',`${b.id} committed`);
  if(b.kind==='ask'){const q=M.askQuote;M.askQuote=null;coachAway=false;nubC.classList.remove('away');mThink({kind:'ask',block:b.id,quote:q});return;}
  if(!M.cardAsked&&M.blocks.filter(x=>x.owner==='person'&&x.kind==='text').length===1)problemCard(b.text);
  mThink({kind:'wrote',block:b.id});
  clearTimeout(M.quietT);M.quietT=setTimeout(()=>{if(performance.now()-M.lastKey>19000)mThink({kind:'quiet',block:b.id,secs:20});},20000);}
// insert anywhere: click a gap between blocks and the line moves there
function inputAfter(){const prev=inputRow.previousElementSibling;const last=board.querySelector('.row[data-bid]:last-of-type');
  if(!prev||!prev.dataset.bid)return null;const rows=[...board.querySelectorAll('.row[data-bid]')];return rows[rows.length-1]===prev?null:prev.dataset.bid;}
function moveInputAfter(b){b.row.after(inputRow);ta.focus();relayout();}
board.addEventListener('mousedown',e=>{if(e.target.closest('textarea,button,.blk,.fig,.coach,.code,a,.trace'))return;
  const rows=[...board.querySelectorAll('.row[data-bid]')];if(!rows.length)return;let target=null;for(const r of rows){const q=r.getBoundingClientRect();if(e.clientY<q.top+q.height/2){target=r;break;}}
  e.preventDefault();if(target)target.before(inputRow);else rows[rows.length-1].after(inputRow);relayout();ta.focus();});
function removeBlock(b){b.row.remove();M.blocks=M.blocks.filter(x=>x!==b);relayout();save();}
// edit in place; removed words leave a faint trace
function editBlock(b){if(b.editing)return;b.editing=true;const ed=document.createElement('textarea');ed.className='edit';ed.value=b.text;b.el.replaceWith(ed);fit(ed);ed.focus();
  const done=keep=>{if(!b.editing)return;b.editing=false;const v=ed.value.replace(/\s+$/,'');ed.replaceWith(b.el);
    if(keep&&v&&v!==b.text){const old=b.text;b.was=old;b.text=v;renderText(b.el,v);let tr=b.row.M.querySelector('.trace');if(!tr){tr=document.createElement('div');tr.className='trace';b.el.after(tr);}tr.textContent=old;
      pushUndo('your edit',()=>{b.text=old;renderText(b.el,old);tr.remove();b.was=null;save();});M.recent=`they rewrote ${b.id} (it was: "${old.slice(0,60)}")`;save();mThink({kind:'edited',block:b.id});}
    relayout();};
  ed.addEventListener('input',()=>{M.lastKey=performance.now();fit(ed);typing();});
  ed.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();done(true);}else if(e.key==='Escape')done(false);});
  ed.addEventListener('blur',()=>done(true));}
function pushUndo(label,fn){M.undo.push({label,fn});if(M.undo.length>60)M.undo.shift();}
addEventListener('keydown',e=>{const inText=e.target.closest&&e.target.closest('textarea,input');
  if((e.metaKey||e.ctrlKey)&&e.key==='z'&&!inText){const u=M.undo.pop();if(u){e.preventDefault();u.fn();edgeFlash('undid '+u.label);}}
  else if(e.key==='?'&&!inText){const s=getSelection(),q=s.toString().trim();const host=s.anchorNode&&s.anchorNode.parentElement&&s.anchorNode.parentElement.closest('.blk,.code');
    if(q&&host){e.preventDefault();const b=blk(host.id);if(b){b.row.after(inputRow);M.askQuote=q;ta.value='? ';ta.focus();ta.setSelectionRange(2,2);relayout();}}}
  else if(e.key==='u'&&!inText){const q=getSelection().toString().trim();if(q){e.preventDefault();setPin(q);}}
  else if(e.key==='Escape'){$('mem').classList.remove('on');}
  else if(e.key==='ArrowRight'&&!inText){stepFigure(1);} else if(e.key==='ArrowLeft'&&!inText){stepFigure(-1);}});
function wayBack(dir){const mine=M.blocks.filter(b=>b.owner==='person');if(!mine.length)return;M.wb=(M.wb??mine.length)+dir;M.wb=Math.max(0,Math.min(mine.length-1,M.wb));const b=mine[M.wb];camTo(docY(b.el));b.el.classList.add('glint');setTimeout(()=>b.el.classList.remove('glint'),900);}

/* ---------- board commands and quiet chrome ---------- */
function boardCommand(c){const w=c.slice(1).split(/\s+/)[0];
  if(w==='new'){if(M.blocks.length&&!M.newArmed){M.newArmed=true;edgeFlash('type /new again for a fresh board (this one is kept in his memory)');setTimeout(()=>M.newArmed=false,6000);return true;}
    M.newArmed=false;const first=M.blocks.find(b=>b.owner==='person');if(first)remember('history',first.text.slice(0,80),true);clearBoard();save();return true;}
  if(w==='time'){edgeFlash(`${Math.max(1,Math.round((Date.now()-M.t0)/60000))} min on this board`);return true;}
  if(w==='memory'){renderMem();$('mem').classList.add('on');return true;}
  if(w==='help'){edgeFlash('Enter writes · click a line to edit it · click a gap to write there · ``` opens code (```js for JavaScript) · ? asks him · select words then ? asks about them · select then u pins the unknown · ⌘Z undoes · /new · /time · /memory',9000);return true;}
  if(w==='py'||w==='python'){openCode('python');return true;} if(w==='js'){openCode('js');return true;}
  return false;}
function edgeFlash(t,ms=4200){const f=$('flash');f.textContent=t;f.classList.add('on');clearTimeout(f._t);f._t=setTimeout(()=>f.classList.remove('on'),ms);}
function setPin(text){M.pin=text;const p=$('pin');p.textContent=text;p.classList.add('on');save();}
$('pin').onclick=()=>{const b=M.blocks.find(x=>x.text&&x.text.includes(M.pin));if(b)camTo(docY(b.el));};
function clearBoard(){[...board.querySelectorAll('.row[data-bid]')].forEach(r=>r.remove());marks.splice(0).forEach(m=>m.g.remove());M.blocks=[];M.notes=[];M.holds={};M.weighs={};M.pin=null;$('pin').classList.remove('on');M.card=null;M.cardAsked=false;M.seq=0;M.nseq=0;M.undo=[];M.t0=Date.now();relayout();showChips();}

/* ---------- code: a focused editor; nothing runs until you run it ---------- */
function openCode(lang,{text='',owner='person',after=null}={}){const b=addBlock({id:nextId(),owner,kind:'code',lang,text},{after});if(owner==='person'){focusCode(b);pushUndo('code block',()=>removeBlock(b));}save();return b;}
function buildCode(b,d){d.className='code chalk codeblk'+(b.owner==='coach'?' made':'');
  d.innerHTML=`<div class="ccap">${b.lang==='js'?'JavaScript':'Python'}${b.owner==='coach'?' · his':''}</div><textarea class="pyed" spellcheck="false" aria-label="code"></textarea><div class="cbar"><button class="runb">run</button><span class="kbd">⌘↵</span><span class="dots"></span></div><div class="codeout"></div>`;
  const t=d.querySelector('textarea');t.value=b.text||'';setTimeout(()=>fitCode(t),0);
  t.addEventListener('focus',()=>focusCode(b));t.addEventListener('input',()=>{M.lastKey=performance.now();b.text=t.value;fitCode(t);typing();d.classList.add('stale');save();if(b.lang==='python')warmPython();});
  t.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();t.setRangeText('    ',t.selectionStart,t.selectionEnd,'end');}
    else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();runBlock(b,{by:'person'});}
    else if(e.key==='Enter'){e.preventDefault();const a=t.selectionStart,lnx=t.value.slice(0,a).split('\n').pop(),ind=lnx.match(/^\s*/)[0]+(/[:{(\[]\s*$/.test(lnx)?'    ':'');t.setRangeText('\n'+ind,a,t.selectionEnd,'end');fitCode(t);}
    else if(e.key==='Escape'){leaveFocus();ta.focus();}});
  d.querySelector('.runb').onclick=()=>runBlock(b,{by:'person'});
  if(b.output!=null)showOutput(b,{out:b.output,checks:b.checks||[],err:b.err});}
const fitCode=t=>{t.style.height='auto';t.style.height=Math.max(60,t.scrollHeight)+'px';relayout();};
function focusCode(b){document.body.classList.add('focus');board.querySelectorAll('.focusrow').forEach(r=>r.classList.remove('focusrow'));b.row.classList.add('focusrow');const t=b.el.querySelector('textarea');if(document.activeElement!==t)t.focus();if(b.lang==='python')warmPython();}
function leaveFocus(){document.body.classList.remove('focus');}
async function runBlock(b,{by}){const t=b.el.querySelector('textarea');b.text=t.value;leaveFocus();b.el.classList.remove('stale');const out=b.el.querySelector('.codeout');out.innerHTML='<span class="g">running…</span>';
  const res=await runCode(b.lang,b.text);showOutput(b,res);b.output=res.out||'';b.checks=res.checks||[];b.err=res.err||null;save();
  logAct('board',`${b.id} ran (${b.lang}) ${res.err?'with an error':''}`);
  if(by==='person'){const failed=res.err||(res.checks||[]).some(c=>!c.ok);mThink({kind:failed?'run_failed':'ran',block:b.id});}
  return res;}
function showOutput(b,res){const out=b.el.querySelector('.codeout'),dots=b.el.querySelector('.dots');
  dots.innerHTML=(res.checks||[]).map(c=>`<i class="${c.ok?'ok':'no'}" title="line ${c.line}: ${escH(c.ok?'passed':'got '+c.got+(c.want?', want '+c.want:''))}"></i>`).join('');
  const failed=(res.checks||[]).filter(c=>!c.ok).map(c=>`line ${c.line}: got <code>${escH(c.got)}</code>${c.want?`, want <code>${escH(c.want)}</code>`:''}`);
  out.innerHTML=(res.out?escH(res.out):'')+(failed.length?`<div class="f">${failed.join('<br>')}</div>`:'')+(res.err?`<div class="f">${escH(res.err)}</div>`:'')+(res.note?`<div class="g">${escH(res.note)}</div>`:'')||'<span class="g">(no output)</span>';relayout();}

/* ---------- runners: Python (self-hosted Pyodide, in a worker) and JavaScript ---------- */
const PYH=`
import ast, sys, io, json
def __run(src):
    out=io.StringIO(); old=sys.stdout; sys.stdout=out; checks=[]; g={'__name__':'__main__'}; err=None; last=None
    try:
        tree=ast.parse(src)
        for i,node in enumerate(tree.body):
            if isinstance(node, ast.Assert):
                t=node.test
                try:
                    if isinstance(t, ast.Compare) and len(t.ops)==1 and isinstance(t.ops[0], ast.Eq):
                        a=eval(compile(ast.Expression(t.left),'<board>','eval'),g); b=eval(compile(ast.Expression(t.comparators[0]),'<board>','eval'),g)
                        checks.append({'line':node.lineno,'ok':a==b,'got':repr(a)[:80],'want':repr(b)[:80]})
                    else:
                        v=eval(compile(ast.Expression(t),'<board>','eval'),g); checks.append({'line':node.lineno,'ok':bool(v),'got':repr(v)[:80]})
                except Exception as e:
                    checks.append({'line':node.lineno,'ok':False,'got':type(e).__name__+': '+str(e)[:80]})
            elif i==len(tree.body)-1 and isinstance(node, ast.Expr):
                v=eval(compile(ast.Expression(node.value),'<board>','eval'),g)
                if v is not None: last=repr(v)[:400]
            else:
                exec(compile(ast.Module(body=[node],type_ignores=[]),'<board>','exec'),g)
    except Exception as e:
        import traceback; tb=traceback.format_exc().strip().split('\\n'); err='\\n'.join([l for l in tb if '<board>' in l or not l.startswith(' ')][-3:])
    finally:
        sys.stdout=old
    o=out.getvalue()
    if last is not None: o=(o+('\\n' if o and not o.endswith('\\n') else '')+'→ '+last)
    return json.dumps({'out':o[-3000:],'checks':checks,'err':err})
`;
const PYW=`let py=null,ready=null;self.onmessage=async e=>{const{id,kind,base,code,h}=e.data;
  try{if(!ready)ready=(async()=>{const m=await import(base+'pyodide.mjs');py=await m.loadPyodide({indexURL:base,stdLibURL:base+'python_stdlib.wasm'});py.runPython(h);})();await ready;
    if(kind==='warm'){postMessage({id,ok:true});return;}
    try{await py.loadPackagesFromImports(code);}catch(_){}
    postMessage({id,ok:true,res:JSON.parse(py.globals.get('__run')(code))});}
  catch(err){postMessage({id,ok:false,err:String(err&&err.message||err).split('\\n').slice(-4).join('\\n')});}};`;
const PY={w:null,seq:0,wait:{},state:'cold',base:new URL('pyodide/',location.href).href};
function pyWorker(){if(PY.w)return PY.w;try{PY.w=new Worker(URL.createObjectURL(new Blob([PYW],{type:'text/javascript'})),{type:'module'});}catch(e){PY.state='broken';return null;}
  PY.w.onmessage=e=>{const f=PY.wait[e.data.id];if(f){delete PY.wait[e.data.id];f(e.data);}};PY.w.onerror=()=>{PY.state='broken';};return PY.w;}
function pyCall(kind,code,ms){return new Promise(res=>{const w=pyWorker();if(!w)return res({ok:false,err:'no worker'});const id=++PY.seq;PY.wait[id]=res;w.postMessage({id,kind,base:PY.base,code,h:PYH});
  if(ms)setTimeout(()=>{if(PY.wait[id]){delete PY.wait[id];w.terminate();PY.w=null;PY.state='cold';res({ok:false,timeout:true});warmPython();}},ms);});}
function warmPython(){if(PY.state!=='cold')return;PY.state='warming';pyCall('warm','',60000).then(r=>{PY.state=r.ok?'ready':'broken';if(!r.ok)logAct('board','Python could not start here: '+(r.err||'timeout'));});}
const JSW=`self.onmessage=e=>{const out=[],checks=[];const fmt=x=>typeof x==='string'?x:(()=>{try{return JSON.stringify(x)}catch(_){return String(x)}})();
  self.console={log:(...a)=>out.push(a.map(fmt).join(' ')),error:(...a)=>out.push(a.map(fmt).join(' ')),warn:(...a)=>out.push(a.map(fmt).join(' '))};
  self.assert=(c,msg)=>checks.push({line:checks.length+1,ok:!!c,got:msg?String(msg):String(c)});
  self.__done=v=>postMessage({ok:true,out:out.join('\\n')+(v!==undefined?(out.length?'\\n':'')+'→ '+fmt(v):''),checks});
  try{const u=URL.createObjectURL(new Blob(['self.__done((function(){\\n'+e.data+'\\n})());'],{type:'text/javascript'}));try{importScripts(u);}catch(err){if(String(err).includes('SyntaxError')||err.name==='SyntaxError')throw err;self.__done(new Function(e.data)());}}
  catch(err){postMessage({ok:false,out:out.join('\\n'),checks,err:String(err)});}};`;
function runJS(code,ms=4000){return new Promise(res=>{let w;try{w=new Worker(URL.createObjectURL(new Blob([JSW],{type:'text/javascript'})));}catch(e){return res({err:'This view cannot run code: '+e.message});}
  const to=setTimeout(()=>{w.terminate();res({out:'',err:`Stopped after ${ms/1000} seconds. Is there a loop that never ends?`});},ms);
  w.onmessage=e=>{clearTimeout(to);w.terminate();res(e.data);};w.onerror=e=>{clearTimeout(to);w.terminate();res({err:e.message||'error'});};w.postMessage(code);});}
async function runCode(lang,code){if(lang==='js')return runJS(code);
  if(PY.state==='broken')return{err:'Python can’t run in this view. Ask him to translate it to JavaScript (or write ```js).'};
  if(PY.state!=='ready'){edge('Python warming up…');warmPython();for(let i=0;i<120&&PY.state==='warming';i++)await sleep(250);edge('');if(PY.state!=='ready')return{err:'Python can’t run in this view. Ask him to translate it to JavaScript (or write ```js).'};}
  const r=await pyCall('run',code,8000);if(r.timeout)return{err:'Stopped after 8 seconds; Python is restarting. Is there a loop that never ends?'};if(!r.ok)return{err:r.err};return r.res;}

/* ---------- marks found by quote ---------- */
function hostOf(id){const b=blk(id);if(!b)return null;return b.kind==='code'?b.el.querySelector('textarea'):b.el;}
function qRects(id,quote){const host=hostOf(id);if(!host)return[];const b=blk(id);
  if(b.kind!=='code'&&quote){const r=findRange(host,quote);if(r){const rs=[...r.getClientRects()].filter(q=>q.width>1);if(rs.length)return rs;}}
  const r=host.getBoundingClientRect();return[{left:r.left,top:r.top,width:Math.min(r.width,260),height:Math.min(r.height,28),right:r.left+Math.min(r.width,260),bottom:r.top+Math.min(r.height,28)}];}
function qBox(id,quote){const rs=qRects(id,quote),bb=board.getBoundingClientRect();if(!rs.length)return null;const L=Math.min(...rs.map(q=>q.left)),R=Math.max(...rs.map(q=>q.right)),T=Math.min(...rs.map(q=>q.top)),Bt=Math.max(...rs.map(q=>q.bottom));return{x:L-bb.left,y:T-bb.top,w:R-L,h:Bt-T,r:R-bb.left,b:Bt-bb.top,rs,bb};}
const markQ=(id,quote,kind)=>mark(g=>{const q=qBox(id,quote);if(!q)throw 0;const lane=colR(blk(id).el)-30;
  if(kind==='circle')P(g,oval(q.x+q.w/2,q.y+q.h/2,q.w/2+10,q.h/2+6),K.coach,2);
  else if(kind==='tick'){const x=Math.min(lane,q.r+16),y=q.y+q.h/2;P(g,`M${x} ${y} L${x+7} ${y+9} L${x+22} ${y-12}`,K.g,2.8);}
  else if(kind==='cross'){const x=Math.min(lane,q.r+16),y=q.y+q.h/2;P(g,ln(x,y-9,x+17,y+9,.4)+' '+ln(x+17,y-9,x,y+9,.4),K.p,2.8);}
  else q.rs.forEach(r=>{const x=r.left-q.bb.left,y=r.bottom-q.bb.top-1,w=r.width;P(g,`M${x-2} ${y} Q${x+w*.3} ${y+4} ${x+w*.6} ${y+1} T${x+w+4} ${y}`,K.a,2.2);});});
async function lookAt(id,quote,ms=1500){const b=blk(id);if(!b)return;const q=qBox(id,quote);if(!q)return;await flyC(colR(b.el)+14,q.y+q.h/2);await beam(q.r,q.y+q.h/2,ms);}

/* ---------- chalk figures ---------- */
function drawFigure(svg,f,W,step){svg.innerHTML='';const s=step!=null&&f.steps?f.steps[step]||{}:{};const ink=W>400?K.chalk:K.coach,soft=W>400?K.soft:K.coach,g=G(svg,'chalkF');
  const lit=new Set((s.lit||f.lit||[]).map(x=>Array.isArray(x)?x.join(','):String(x)));const txt=(x,y,t,c=ink,sz=13,a='middle',it=true)=>T(g,x,y,String(t).slice(0,14),c,sz,a,'Newsreader',it);
  let H=140;const k=f.kind;
  if(k==='states'){const N=(f.nodes||[]).slice(0,6),xs=N.map((_,i)=>N.length===1?W/2:30+i*((W-60)/(N.length-1))),idx={};N.forEach((n,i)=>idx[n.id]=i);H=150;
    N.forEach((n,i)=>{P(g,oval(xs[i],70,22,22),lit.has(n.id)?K.a:ink,1.6);if(n.end)P(g,oval(xs[i],70,17,17),ink,1);txt(xs[i],75,n.label,ink,n.label.length>3?11:15);if(n.start)P(g,arr(xs[i]-44,70,xs[i]-24,70),soft,1.2);});
    (f.edges||[]).slice(0,10).forEach(e=>{const a=idx[e.from],b=idx[e.to];if(a==null||b==null)return;const lab=e.label||'';
      if(a===b){P(g,`M${xs[a]-10} 50 C${xs[a]-26} 18 ${xs[a]+26} 18 ${xs[a]+10} 50`+hd(xs[a]+20,32,xs[a]+10,50),soft,1.2);txt(xs[a],16,lab,soft,11);}
      else if(b>a){P(g,arr(xs[a]+24,64,xs[b]-24,64),soft,1.3);txt((xs[a]+xs[b])/2,56,lab,soft,11);}
      else{const m=(xs[a]+xs[b])/2;P(g,`M${xs[a]-6} 92 C${xs[a]-20} 132 ${xs[b]+20} 132 ${xs[b]+6} 92`+hd(m-30,124,xs[b]+6,92),soft,1.2);txt(m,144,lab,soft,11);}});}
  else if(k==='line'){const a=+f.min||0,b=+f.max||10,X=v=>30+(v-a)/(b-a||1)*(W-60);H=100;P(g,ln(20,60,W-20,60,.3),soft,1.4);[a,b].forEach(v=>txt(X(v),82,v,soft,11));
    (f.spans||[]).forEach(sp=>{P(g,`M${X(+sp.from)} 60 L${X(+sp.to)} 60`,K.a,4).setAttribute('opacity',.6);if(sp.label)txt((X(+sp.from)+X(+sp.to))/2,46,sp.label,K.a,11);});
    (f.marks||[]).slice(0,6).forEach(mk=>{const x=X(+mk.at);if(mk.kind==='guess'){P(g,`M${x} 44 L${x} 72`,K.a,2.2);}else{const c=el(g,'circle',{cx:x,cy:60,r:4.5,fill:mk.kind==='open'?'none':ink,stroke:ink,'stroke-width':1.4});c.classList.add('dr');c.style.opacity=0;c.dataset.quick=1;}txt(x,mk.kind==='guess'?36:44,mk.label||mk.at,mk.kind==='guess'?K.a:ink,11);});}
  else if(k==='tree'){const lv=[];const walk=(n,d)=>{if(!n||d>4)return 0;(lv[d]=lv[d]||[]).push(n);n._d=d;(n.children||[]).forEach(c=>walk(c,d+1));};walk(f.root,0);
    let leaf=0;const place=n=>{const ch=(n.children||[]).filter(c=>c._d!=null);if(!ch.length){n._x=leaf++;}else{ch.forEach(place);n._x=(ch[0]._x+ch[ch.length-1]._x)/2;}};place(f.root);
    const L=Math.max(1,leaf),X=v=>30+(L===1?(W-60)/2:v*(W-60)/(L-1)),Y=d=>26+d*44;H=Y(lv.length-1)+30;
    const draw=n=>{(n.children||[]).filter(c=>c._d!=null).forEach(c=>{P(g,ln(X(n._x),Y(n._d)+10,X(c._x),Y(c._d)-12,.4),soft,1.2);if(c.edge)txt((X(n._x)+X(c._x))/2-6,(Y(n._d)+Y(c._d))/2,c.edge,soft,10);draw(c);});
      txt(X(n._x),Y(n._d)+4,n.label,lit.has(n.label)?K.a:ink,12,'middle',false);};draw(f.root);}
  else if(k==='table'){const C=(f.cols||[]).slice(0,8),R=(f.rows||[]).slice(0,8),rl=f.rowLabels||[],off=rl.length?40:0,cw=Math.min(60,(W-20-off)/Math.max(1,C.length)),rh=24;H=34+R.length*rh+10;
    C.forEach((c,i)=>txt(10+off+i*cw+cw/2,20,c,soft,11));R.forEach((r,j)=>{if(rl[j]!=null)txt(10+off/2,34+j*rh+16,rl[j],soft,11);(r||[]).slice(0,8).forEach((v,i)=>{const on=lit.has(j+','+i);if(on)wash(g,10+off+i*cw+2,34+j*rh+2,cw-4,rh-4,'#f2b84b',.18,4);txt(10+off+i*cw+cw/2,34+j*rh+16,v,on?K.a:ink,12,'middle',false);});});
    P(g,ln(10+off,28,10+off+C.length*cw,28,.2),soft,1);}
  else if(k==='bars'){const B=(f.bins||[]).slice(0,12),mx=Math.max(1,...B.map(b=>+b.value||0)),bw=(W-40)/Math.max(1,B.length);H=150;P(g,ln(18,120,W-18,120,.2),soft,1.2);
    B.forEach((b,i)=>{const h=(+b.value||0)/mx*90;const r=el(g,'rect',{x:22+i*bw+3,y:120-h,width:Math.max(2,bw-6),height:h,rx:3,fill:'rgba(235,232,226,.14)',stroke:ink,'stroke-width':1},true);r.classList.add('dr');r.style.opacity=0;r.dataset.quick=1;txt(22+i*bw+bw/2,136,b.label,soft,10,'middle',false);});
    (f.marks||[]).forEach(mk=>{const i=B.findIndex(b=>String(b.label)===String(mk.at));if(i<0)return;const x=22+i*bw+bw/2;P(g,`M${x} 24 L${x} 120`,K.a,2);txt(x,18,mk.label||'',K.a,11);});}
  else if(k==='cells'){const I=(f.items||[]).slice(0,16).map(String),cw=Math.min(W>400?60:40,(W-20)/Math.max(1,I.length)),x0=(W-cw*I.length)/2;H=110;const ptr=s.pointers||Object.fromEntries((f.pointers||[]).map(p=>[p.name,p.at]));
    I.forEach((v,i)=>{P(g,rr(x0+i*cw+2,36,cw-4,32,6),lit.has(String(i))?K.a:ink,1.3);txt(x0+i*cw+cw/2,57,v,ink,13,'middle',false);});
    (s.spans||f.spans||[]).forEach(sp=>{const a=x0+(+sp.from)*cw+4,b=x0+(+sp.to+1)*cw-4;P(g,`M${a} 30 L${a} 24 L${b} 24 L${b} 30`,K.a,1.6);if(sp.label)txt((a+b)/2,16,sp.label,K.a,11);});
    Object.entries(ptr).forEach(([nm,at],j)=>{const x=x0+(+at)*cw+cw/2;P(g,arr(x,96-j*0,x,72),K.coach,1.4);txt(x,106,nm,K.coach,12);});}
  else if(k==='links'){const N=(f.nodes||[]).slice(0,8),xs=N.map((_,i)=>30+i*((W-60)/Math.max(1,N.length-1))),idx={};N.forEach((n,i)=>idx[n.id]=i);H=110;
    N.forEach((n,i)=>{P(g,rr(xs[i]-22,40,44,30,6),ink,1.3);txt(xs[i],60,n.label,ink,12,'middle',false);});
    (s.next||f.next||[]).forEach(e=>{const a=idx[e.from],b=idx[e.to];if(a==null||b==null)return;if(b>a)P(g,arr(xs[a]+22,55,xs[b]-22,55),soft,1.2);else P(g,`M${xs[a]} 70 C${xs[a]} 98 ${xs[b]} 98 ${xs[b]} 72`+hd(xs[b]+8,90,xs[b],72),soft,1.2);});
    (f.vars||[]).forEach(v=>{const i=idx[v.to];if(i==null)return;P(g,arr(xs[i],16,xs[i],38),K.coach,1.2);txt(xs[i]+14,14,v.name,K.coach,11,'start');});}
  else{H=30;txt(W/2,20,f.alt||'',soft,12);}
  if(f.caption)T(g,W/2,H+16,String(f.caption).slice(0,40),soft,12,'middle','Newsreader',true),H+=22;
  svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('role','img');svg.setAttribute('aria-label',f.alt||'a figure');return g;}
async function simBars(f){if(!f.sim||!f.sim.trial)return f;const res=await runJS(`const v=[];for(let i=0;i<10000;i++){const x=Number((${f.sim.trial}));if(isFinite(x))v.push(x);}v.sort((a,b)=>a-b);
  const uniq=[...new Set(v)];let bins;if(uniq.length<=12)bins=uniq.map(u=>({label:String(u),value:v.filter(x=>x===u).length}));else{const lo=v[0],hi=v[v.length-1],k=12,w=(hi-lo)/k||1;bins=[...Array(k)].map((_,i)=>({label:(lo+i*w).toFixed(1),value:0}));v.forEach(x=>bins[Math.min(k-1,Math.floor((x-lo)/w))].value++);}
  const mean=v.reduce((a,b)=>a+b,0)/v.length;return JSON.stringify({bins,mean});`,3000);
  try{const r=JSON.parse(res.out.replace(/^→ /,'').split('\n').pop().replace(/^→ /,''));return{...f,bins:r.bins,caption:f.caption||`10,000 runs · mean ${r.mean.toFixed(2)}`};}catch(_){return{...f,kind:'none',alt:'the simulation could not run'};}}
async function figureInto(host,f,W){if(!f||!f.kind||f.kind==='none')return null;if(f.kind==='bars'&&f.sim)f=await simBars(f);
  const wrap=document.createElement('div');wrap.className='figwrap';const svg=document.createElementNS(NS,'svg');wrap.appendChild(svg);host.appendChild(wrap);
  drawFigure(svg,f,W,f.steps?0:null);relayout();await drawIn(svg);
  if(f.steps&&f.steps.length){const st={f,svg,W,i:0,dots:document.createElement('div')};st.dots.className='steps';wrap.appendChild(st.dots);M.figs.push(st);renderSteps(st);svg.style.cursor='pointer';svg.onclick=()=>{M.activeFig=st;stepFigure(1);};}
  return wrap;}
function renderSteps(st){st.dots.innerHTML=st.f.steps.map((s,i)=>`<i class="${i===st.i?'on':''}"></i>`).join('')+(st.f.steps[st.i]&&st.f.steps[st.i].caption?`<span>${escH(st.f.steps[st.i].caption)}</span>`:'')+'<em>→</em>';}
function stepFigure(d){const st=M.activeFig||M.figs[M.figs.length-1];if(!st)return;st.i=Math.max(0,Math.min(st.f.steps.length-1,st.i+d));drawFigure(st.svg,st.f,st.W,st.i);st.svg.querySelectorAll('.dr').forEach(e=>{e.dataset.d=1;e.style.opacity=e.dataset.op||1;});renderSteps(st);}

/* ---------- his ink ---------- */
function cbox(parent){return parent.querySelector(':scope > .coach')||(()=>{const d=document.createElement('div');d.className='coach chalk';parent.appendChild(d);return d;})();}
async function inkWrite(el,speed=24){nubC.classList.remove('still');nubC.classList.add('writing');let k=0;for(const c of el.querySelectorAll('.c')){c.classList.add('on');if(++k%5===0)nubTo(nubC,c);await sleep(c.classList.contains('m')?240:speed);}nubC.classList.remove('writing');}
async function note(side,about,text,aside,{figure,instant}={}){const b=blk(about)||lastPerson()||M.blocks[M.blocks.length-1];
  if(side==='centre'||!b){const nb=addBlock({id:nextId(),owner:'coach',kind:'text',text},{after:b?b.id:null,animate:!instant});if(!instant){nubTo(nubC,nb.el,false);await inkWrite(nb.el);}save();return nb;}
  const lane=side==='left'?b.row.Lt:b.row.Rt,box=cbox(lane);if(!instant){nubTo(nubC,box.lastElementChild||box,!!box.lastElementChild);await sleep(260);}
  if(aside){const a=document.createElement('div');a.className='aside';a.textContent=aside;box.appendChild(a);}
  const p=document.createElement('p');addChars(p,text);box.appendChild(p);relayout();if(instant)p.querySelectorAll('.c').forEach(c=>c.classList.add('on'));else await inkWrite(p);
  if(figure)await figureInto(box,figure,300);
  const id='n'+(++M.nseq);p.dataset.nid=id;M.notes.push({id,side,about:b.id,text,el:p,aside});M.lastNoteAt=performance.now();if(!instant)rest(box);save();return p;}
async function pencil(about,text,fig){const b=blk(about)||lastPerson();if(!b)return;const box=document.createElement('div');box.className='coach pencil chalk';b.row.Rt.appendChild(box);
  const p=document.createElement('p');addChars(p,text);box.appendChild(p);relayout();nubTo(nubC,p,false);await inkWrite(p,38);
  if(fig)await figureInto(box,fig,300);
  const end=document.createElement('p');addChars(end,'Your pencil.');end.style.fontStyle='normal';box.appendChild(end);await inkWrite(end,30);M.pencils.push({el:box,erased:false});rest(box);}

/* ---------- everything he can do ---------- */
async function act(a,trig){const k=a&&a.do;if(!k)return;M.log.push({t:Date.now(),trig:trig.kind,act:a});
  logAct('coach',k+(a.why?' · '+a.why:'')+(a.text?' · '+String(a.text).slice(0,80):'')+(a.content?' · '+String(a.content).slice(0,60):''));
  switch(k){
  case 'rest':return;
  case 'look':return lookAt(a.block,a.quote);
  case 'note':return note(a.side||'right',a.about||trig.block,String(a.text||'').slice(0,1600),a.aside?String(a.aside).slice(0,40):null,{figure:a.figure});
  case 'mark':{const m=await markQ(a.block,a.quote,a.kind);if(m){pushUndo('his mark',()=>unmark(m));(M.marksLog=M.marksLog||[]).push({kind:a.kind,block:a.block,quote:a.quote});}return;}
  case 'pin':return setPin(String(a.text||'').slice(0,160));
  case 'hold':{const id='h'+(Object.keys(M.holds).length+1);const m=await mark(g=>{const q=qBox(a.block,a.quote);if(!q)throw 0;q.rs.forEach(r=>{const e=el(g,'rect',{x:r.left-q.bb.left-4,y:r.top-q.bb.top-1,width:r.width+8,height:r.height+2,rx:5,fill:'rgba(242,184,75,.16)'},true);e.style.filter='blur(3px)';});},true);
    await lookAt(a.block,a.quote,800);M.holds[id]={id,block:a.block,quote:a.quote,m};remember('held',a.quote||'');return;}
  case 'lift':{const h=M.holds[a.hold];if(h){await lookAt(h.block,h.quote,700);if(h.m)unmark(h.m);delete M.holds[a.hold];forget('held',h.quote);}
    else{const e=document.querySelector(`[data-hid="${a.hold}"]`);if(e){const r=rel(e);await flyC(r.r+12,r.y+r.h/2);await beam(r.r,r.y+r.h/2,800);e.classList.remove('held2');forget('held',e.textContent);}}return;}
  case 'weigh':{const id='w'+(Object.keys(M.weighs).length+1),p=Math.max(.05,Math.min(.95,+a.p||.5)),nm=a.names||['',''];
    const m=await mark(g=>{[[a.a,p,nm[0]],[a.b,1-p,nm[1]]].forEach(([s,pr,n])=>{if(!s||!blk(s.block))return;const q=qBox(s.block,s.quote);if(!q)return;
      const gl=el(g,'rect',{x:q.x-4,y:q.y-1,width:q.w+8,height:q.h+2,rx:5,fill:`rgba(182,195,236,${(.06+.2*pr).toFixed(2)})`},true);gl.style.filter='blur(3px)';
      const t=T(g,colR(blk(s.block).el)+14,q.y+q.h/2+5,`${Math.round(pr*100)}%${n?' · '+String(n).slice(0,28):''}`,K.coach,13,'start','Instrument Sans');halo(t);t.dataset.op=(.45+.55*pr).toFixed(2);});});
    M.weighs[id]={id,a:a.a,b:a.b,p,m};return;}
  case 'settle':{const w=M.weighs[a.weigh];if(w){if(w.m)unmark(w.m);delete M.weighs[a.weigh];const win=a.winner==='b'?w.b:w.a;if(win)await lookAt(win.block,win.quote,900);}return;}
  case 'pencil':return pencil(a.about||trig.block,String(a.text||'').slice(0,900),a.figure);
  case 'retract':{const n=M.notes.find(x=>x.id===a.note);if(n&&n.el.isConnected){await retract(n.el);n.retracted=true;save();if(a.text)await note(n.side,n.about,String(a.text).slice(0,300));}return;}
  case 'look_back':{const ids=(a.blocks||[]).filter(i=>blk(i)).slice(0,6);if(ids.length)await lookBack(ids);return;}
  case 'bet':{const b=blk(a.about||trig.block)||lastPerson();if(!b)return;const box=cbox(b.row.Rt);const s=document.createElement('div');s.className='sealed';s.innerHTML=`<span>his guess · ${Math.round((+a.p||.5)*100)}%</span><span class="v">${escH(String(a.value).slice(0,14))}</span>`;
    box.appendChild(s);relayout();nubTo(nubC,s);requestAnimationFrame(()=>s.classList.add('on'));M.bets['g'+(Object.keys(M.bets).length+1)]={el:s,value:a.value,p:a.p};return;}
  case 'reveal_bet':{const g=M.bets[a.bet]||Object.values(M.bets).find(x=>!x.open);if(g){g.open=true;g.el.classList.add('open');}return;}
  case 'remember':{remember(a.kind==='habit'?'habits':'moves',String(a.text||'').slice(0,160));const b=blk(trig.block)||lastPerson();if(b){const d=document.createElement('div');d.className='noted';d.innerHTML=`noted · “${escH(String(a.text).slice(0,60))}”<button>undo</button>`;d.querySelector('button').onclick=()=>{forget(a.kind==='habit'?'habits':'moves',String(a.text).slice(0,160));d.remove();};b.row.Lt.appendChild(d);relayout();setTimeout(()=>{d.style.opacity=0;setTimeout(()=>d.remove(),1600);},6000);}return;}
  case 'make':return make(a,trig);
  case 'run':{let b=blk(a.block);if(!b||b.kind!=='code')b=[...M.blocks].reverse().find(x=>x.kind==='code'&&(a.block?true:x.owner==='coach'));if(b&&b.kind==='code'){await flyC(colR(b.el)+14,rel(b.el).y+10,{show:true});await runBlock(b,{by:'coach'});}return;}
  case 'move':{const b=blk(a.block),t=blk(a.after);if(b&&t&&b!==t){const order=b.row.previousElementSibling;await flip([b.row],()=>{t.row.after(b.row);});reorder();pushUndo('his move',()=>{order?order.after(b.row):board.prepend(b.row);reorder();relayout();});save();}return;}
  case 'arrange':{const bs=(a.blocks||[]).map(blk).filter(Boolean).slice(0,3);if(bs.length<2)return;const host=bs[0].row;await flip(bs.map(b=>b.el),()=>{const grid=document.createElement('div');grid.className='sbs';host.M.prepend(grid);bs.forEach(b=>{grid.appendChild(b.el);if(b.row!==host)b.row.classList.add('emptied');});});save();return;}
  case 'erase':{const b=blk(a.block);if(b&&b.owner==='coach'){const sm=await erase(b.el);setTimeout(()=>sm.remove(),900);b.erased=true;save();}return;}
  case 'check':{if((trig.depth||0)>=2)return;await flyC(nubC._tx||perchX(),nubC._ty||200);nubC.classList.add('think');const res=await runCode(a.lang==='js'?'js':'python',String(a.code||''));nubC.classList.remove('think');
    const summary=(res.err?'error: '+res.err:'')+(res.out?' output: '+res.out:'')+(res.checks&&res.checks.length?' asserts: '+res.checks.map(c=>c.ok?'✓':'✗ got '+c.got).join(', '):'');
    logAct('board','his check: '+summary.slice(0,140));M.after=()=>mThink({...trig,kind:'checked',result:`(${a.why||'check'}) ${summary||'(no output)'}`,depth:(trig.depth||0)+1});return;}
  case 'defer':{M.after=()=>mThink({...trig,kind:trig.kind==='ask'?'deferred':trig.kind,tier:'default',depth:(trig.depth||0)+1});nubC.classList.add('think');return;}
  }}
async function make(a,trig){const after=a.after&&blk(a.after)?a.after:(trig.block&&blk(trig.block)?trig.block:null);const kind=a.kind||'text';const req=trig.kind==='ask'||trig.kind==='deferred';
  const place=after?blk(after):null;if(place)await flyC(colR(place.el)+14,rel(place.el).b+10,{show:true});
  if(kind==='code'){const b=openCode(a.lang==='js'?'js':'python',{text:String(a.content||''),owner:'coach',after});b.req=req;pushUndo('his code',()=>removeBlock(b));return;}
  if(kind==='figure'){const b=addBlock({id:nextId(),owner:'coach',kind:'figure',alt:a.figure&&a.figure.alt,figure:a.figure,text:'',req},{after});await figureInto(b.el,a.figure||{},640);pushUndo('his figure',()=>removeBlock(b));save();return;}
  const b=addBlock({id:nextId(),owner:'coach',kind:kind==='explain'?'explain':'text',text:String(a.content||'').slice(0,4000),req},{after,animate:true});camTo(docY(b.el));await inkWrite(b.el,kind==='explain'?12:20);pushUndo('his writing',()=>removeBlock(b));save();}
// objects never redraw: they move (FLIP with left/top, which keeps nearby chalk text crisp)
async function flip(els,mutate){const r0=els.map(e=>e.getBoundingClientRect());mutate();relayout();const r1=els.map(e=>e.getBoundingClientRect());
  els.forEach((e,i)=>{e.style.position='relative';e.style.transition='none';e.style.left=(r0[i].left-r1[i].left)+'px';e.style.top=(r0[i].top-r1[i].top)+'px';});
  await new Promise(r=>setTimeout(r,30));els.forEach(e=>{e.style.transition='left .45s cubic-bezier(.4,0,.2,1),top .45s cubic-bezier(.4,0,.2,1)';e.style.left='0px';e.style.top='0px';});
  await sleep(480);els.forEach(e=>{e.style.transition='';e.style.left='';e.style.top='';e.style.position='';});relayout();}

/* ---------- his mind: streamed, one call at a time, acting line by line ---------- */
function snapshot(){return{blocks:M.blocks.filter(b=>!b.erased).map(b=>({id:b.id,owner:b.owner,kind:b.kind,text:b.kind==='code'?(b.el&&b.el.querySelector('textarea')?b.el.querySelector('textarea').value:b.text):b.text,lang:b.lang,output:b.err?('error: '+b.err):b.output,checks:b.checks,edited:!!b.was,was:b.was,alt:b.alt})),
  notes:M.notes.map(n=>({id:n.id,side:n.side,about:n.about,text:n.text,retracted:n.retracted,owner:n.owner})),holds:Object.values(M.holds).map(h=>({id:h.id,block:h.block,quote:h.quote})).concat([...document.querySelectorAll('[data-hid]')].filter(e=>e.classList.contains('held2')).map(e=>({id:e.dataset.hid,quote:e.textContent}))),
  weighs:Object.values(M.weighs).map(w=>({id:w.id,a:w.a,b:w.b,p:w.p})),marks:M.marksLog||[],bets:Object.entries(M.bets).map(([id,g])=>({id,value:g.value,p:g.p,open:!!g.open})),pin:M.pin,card:M.card,memory:M.mem,sinceNote:M.lastNoteAt?Math.round((performance.now()-M.lastNoteAt)/1000):null,quiet:coachAway,minutes:Math.round((Date.now()-M.t0)/60000),recent:M.recent};}
async function waitForPause(trig){if(['ask','deferred','checked'].includes(trig.kind))return true;const t0=performance.now();while(performance.now()-M.lastKey<1500){if(performance.now()-t0>25000)return false;await sleep(250);}return true;}
async function mThink(trig){if(M.replay)return;if(!sample){return;}
  if(M.busy){if(!M.pending||trig.kind==='ask'||M.pending.kind!=='ask')M.pending=trig;return;}
  M.busy=true;const snap=snapshot();const tier=MIND.tierFor(trig,snap);const p=MIND.prompt(snap,trig);M.recent='';
  if(trig.kind==='ask'){const b=blk(trig.block);if(b){const q=qBox(b.id,trig.quote);if(q)flyC(colR(b.el)+14,q.y+q.h/2);}nubC.classList.add('think');}
  logAct('board',`→ his ${tier} mind: ${trig.kind} ${trig.block||''}`);
  const ctl=new AbortController();let text='',from=0,n=0,chain=Promise.resolve(),stop=false;
  const push=a=>{if(stop)return;n++;if(n===1&&a.do==='rest'){stop=true;ctl.abort();logAct('coach','rest'+(a.why?' · '+a.why:''));M.log.push({t:Date.now(),trig:trig.kind,act:a});return;}
    chain=chain.then(async()=>{nubC.classList.remove('think');if(!(await waitForPause(trig)))return;try{await act(a,trig);}catch(err){logAct('board',`couldn't ${a.do}: ${err&&err.message||err}`);}});};
  try{if(MOCK)text=await mockMind(trig);else await sample(p,{modelTier:tier,signal:ctl.signal,cache:false,onText:({text:t})=>{text=t;const r=MIND.lines(text,from);from=r.next;r.acts.forEach(push);}});
    if(MOCK){const r=MIND.lines(text+'\n',0);r.acts.forEach(push);}else MIND.tail(text,from).forEach(push);}
  catch(e){const code=e&&e.code;if(code==='cancelled'||stop){}else if(code==='not_granted'){sample=null;edge('He can’t think in this view: access to Claude was declined. Reload to allow it.');}
    else if(code==='rate_limited'){edge('He’s pausing for a minute (too many requests).');setTimeout(()=>edge(''),60000);}else logAct('board','his thought failed: '+(code||e));}
  await chain;nubC.classList.remove('think');M.busy=false;
  if(M.after){const f=M.after;M.after=null;f();return;}
  if(M.pending){const t=M.pending;M.pending=null;mThink(t);}}
async function problemCard(text){if(!sample||MOCK||M.cardAsked)return;M.cardAsked=true;logAct('board','→ his private notes on the problem (deep mind)');
  try{const c=await sample.json(MIND.CARD+text,{modelTier:'default'});if(c&&typeof c==='object'){M.card=c;save();logAct('coach','notes ready: '+String(c.unknown||'').slice(0,90));}}catch(e){logAct('board','notes failed: '+(e&&e.code||e));}}

/* ---------- memory and the board, kept privately between visits ---------- */
async function loadAll(){if(!db||!M.uid){M.mem=M.mem||{moves:[],habits:[],held:[],history:[]};return;}
  try{const s=await memRef.get();M.mem=s.exists?s.data():{moves:[],habits:[],held:[],history:[]};}catch(_){M.mem={moves:[],habits:[],held:[],history:[]};}
  try{const s=await boardRef.get();if(s.exists){const d=s.data();restoreBoard(d.board||{});}}catch(_){}
  (M.mem.held||[]).slice(-3).forEach((h,i)=>{const host=(M.blocks[0]&&M.blocks[0].row)||inputRow;const d=document.createElement('div');d.className='hnote';d.innerHTML='<span class="k">held from last time</span>';const s=document.createElement('span');s.className='held2';s.dataset.hid='H'+(i+1);s.textContent=h.text;d.appendChild(s);host.Lt.appendChild(d);});relayout();renderMem();}
let saveT=0;function save(){if(M.replay||!boardRef)return;clearTimeout(saveT);saveT=setTimeout(()=>{const board_={seq:M.seq,nseq:M.nseq,pin:M.pin,card:M.card,t0:M.t0,
  blocks:M.blocks.filter(b=>!b.erased).map(b=>({id:b.id,owner:b.owner,kind:b.kind,text:b.kind==='code'&&b.el?b.el.querySelector('textarea').value:b.text,lang:b.lang,output:b.output,checks:b.checks,err:b.err,was:b.was,figure:b.figure,alt:b.alt,req:b.req})),
  notes:M.notes.filter(n=>n.el&&n.el.isConnected).map(n=>({id:n.id,side:n.side,about:n.about,text:n.text,aside:n.aside,retracted:n.retracted})),log:M.log.slice(-200)};
  boardRef.set({board:JSON.parse(JSON.stringify(board_)),savedAt:new Date().toISOString()}).catch(e=>logAct('board','board not saved: '+(e.code||e)));},1500);}
function restoreBoard(d){if(!d.blocks||!d.blocks.length)return;hideChips(true);M.seq=d.seq||d.blocks.length;M.nseq=d.nseq||0;M.card=d.card||null;M.cardAsked=!!d.card;M.t0=d.t0||Date.now();M.log=d.log||[];
  d.blocks.forEach(b=>{const nb=addBlock({...b});if(nb.kind==='figure'&&nb.figure){const svg=nb.el.querySelector('svg');nb.el.innerHTML='';figureInto(nb.el,nb.figure,640);}});
  (d.notes||[]).forEach(n=>{note(n.side,n.about,n.text,n.aside,{instant:true}).then(p=>{if(p&&n.retracted&&p.style){p.style.opacity=.45;p.style.textDecoration='line-through';}});});
  if(d.pin)setPin(d.pin);ta.placeholder='';}
let memT=0;function saveMem(){if(!memRef)return;clearTimeout(memT);memT=setTimeout(()=>memRef.set(M.mem).catch(e=>logAct('board','memory not saved: '+(e.code||e))),700);}
function remember(kind,text,quiet){if(!text)return;M.mem=M.mem||{moves:[],habits:[],held:[],history:[]};(M.mem[kind]=M.mem[kind]||[]).push({text,date:new Date().toISOString().slice(0,10)});if(M.mem[kind].length>40)M.mem[kind].shift();saveMem();renderMem();}
function forget(kind,text){if(!M.mem)return;M.mem[kind]=(M.mem[kind]||[]).filter(x=>x.text!==text);saveMem();renderMem();}
function renderMem(){const p=$('mem');const m=M.mem||{};const sec=(k,t)=>`<h4>${t}</h4>`+((m[k]||[]).length?m[k].map((x,i)=>`<div class="it"><span>${escH(x.text)}</span><span>${x.date||''}<button data-k="${k}" data-i="${i}" aria-label="delete">✕</button></span></div>`).join(''):'<div class="empty">nothing yet</div>');
  p.innerHTML=`<h3>What he remembers</h3><div class="sub">${db?'Private to you. Deleting a line deletes it.':'Memory is off in this view.'}</div>${sec('moves','Moves, in your words')}${sec('habits','Habits')}${sec('held','Ideas he’s holding')}${sec('history','Problems')}`;
  p.querySelectorAll('button[data-k]').forEach(bt=>bt.onclick=()=>{M.mem[bt.dataset.k].splice(+bt.dataset.i,1);saveMem();renderMem();});}

/* ---------- empty state ---------- */
function showChips(){if($('chips'))return;const c=document.createElement('div');c.className='chips';c.id='chips';
  c.innerHTML='<button data-p="Roll a fair die until you get two 6s in a row. How many rolls, on average?">two sixes in a row</button><button data-p="Given a string, find the length of the longest stretch with no repeated character.">longest run without repeats</button><button data-p="How many ways can you climb n stairs taking 1 or 2 steps at a time?">climbing stairs</button>';
  inputRow.M.appendChild(c);c.querySelectorAll('button').forEach(b=>b.onclick=()=>{commit(b.dataset.p);ta.focus();});}
function hideChips(now){const c=$('chips');if(c){c.style.opacity=0;setTimeout(()=>c.remove(),now?0:500);}ta.placeholder='';}

/* ---------- a stand-in mind for testing without Claude (#mock) ---------- */
let mockN=0;async function mockMind(trig){await sleep(500);const b=blk(trig.block)||lastPerson();const L=x=>JSON.stringify(x);mockN++;
  if(trig.kind==='ask'&&/draw|diagram|picture/i.test(b.text))return[L({do:'look',block:b.id,quote:b.text.slice(2,12)}),L({do:'make',kind:'figure',after:b.id,figure:{kind:'states',alt:'three states',caption:'where a miss sends you',nodes:[{id:'s0',label:'0',start:true},{id:'s1',label:'1'},{id:'s2',label:'done',end:true}],edges:[{from:'s0',to:'s1',label:'6'},{from:'s1',to:'s2',label:'6'},{from:'s1',to:'s0',label:'miss'},{from:'s0',to:'s0',label:'miss'}]}})].join('\n');
  if(trig.kind==='ask'&&/run|simulat|python|code/i.test(b.text))return[L({do:'make',kind:'code',after:b.id,lang:'python',content:'import random\ndef trial():\n    n, prev = 0, 0\n    while True:\n        n += 1\n        r = random.randint(1, 6)\n        if r == 6 and prev == 6:\n            return n\n        prev = r\nsum(trial() for _ in range(20000)) / 20000'}),L({do:'run'})].join('\n');
  if(trig.kind==='ask')return[L({do:'look',block:b.id}),L({do:'note',side:'right',about:b.id,text:'What would a miss right after one 6 cost you? Try it with only two rolls left.'})].join('\n');
  if(mockN===1)return L({do:'rest',why:'they are just reading it'});
  if(mockN===2)return[L({do:'pin',text:'the expected number of rolls until two 6s in a row'}),L({do:'weigh',a:{block:b.id,quote:b.text.split(' ').slice(0,2).join(' ')},b:{block:M.blocks[0].id,quote:M.blocks[0].text.split(' ').slice(0,2).join(' ')},p:.7,names:['the guess','the setup']})].join('\n');
  if(mockN===3)return[L({do:'check',lang:'python',code:'1/36',why:'size of their guess'})].join('\n');
  if(trig.kind==='checked')return[L({do:'pencil',about:b.id,text:'Where can I be? Nothing yet, one 6, done. A miss from one 6 sends me all the way back…',figure:{kind:'states',alt:'three states',nodes:[{id:'a',label:'0'},{id:'b',label:'1'},{id:'c',label:'done'}],edges:[{from:'a',to:'b',label:'6'},{from:'b',to:'c',label:'6'},{from:'b',to:'a',label:'miss'},{from:'a',to:'a',label:'miss'}]}})].join('\n');
  return[L({do:'note',side:'left',about:b.id,aside:'a move',text:'You split it by what you’ve already seen. That move travels.'}),L({do:'remember',kind:'move',text:'split by what you have already seen'})].join('\n');}

/* ---------- watch mode: a recorded session, replayed on the real board ---------- */
async function typeInto(t,text,ms){t.focus();for(const ch of text){t.value+=ch;t.dispatchEvent(new Event('input'));await sleep(ms*(.5+Math.random()));}}
async function startReplay(){M.replay=true;document.body.classList.add('watching','bs-on');sample=null;const R=window.REPLAY;
  const pick=(location.hash.match(/watch=?(S\d)/)||[])[1]||R.sessions[0].id;const ses=R.sessions.find(s=>s.id===pick)||R.sessions[0];
  $('watchcap').innerHTML=`recorded: <b>${escH(ses.title)}</b> · ${escH(ses.who)} · `+R.sessions.map(s=>`<a href="#watch=${s.id}" ${s.id===ses.id?'style="color:var(--chalk)"':''}>${s.id}</a>`).join(' ');
  document.querySelectorAll('#watchcap a').forEach(a=>a.onclick=e=>{e.preventDefault();location.hash=a.getAttribute('href');location.reload();});
  $('wPause').onclick=()=>{window.paused=!window.paused;$('wPause').textContent=window.paused?'play':'pause';};
  $('wLive').onclick=()=>{location.hash='';location.reload();};
  hideChips(true);think$(`<span class="who board">board</span><span class="t">A recorded session. Every moment he was asked about is shown here, with what he chose. Quiet moments are choices too.</span>`);
  await sleep(1200);
  for(const st of ses.steps){
    if(st.type==='line'){await typeInto(ta,st.text,st.text.startsWith('?')?40:24);await sleep(350);const v=ta.value;ta.value='';fit(ta);commit(v);await sleep(900);}
    else if(st.type==='code'){const b=openCode('python');const t=b.el.querySelector('textarea');await typeInto(t,st.text,9);await sleep(400);leaveFocus();}
    else if(st.type==='run'){const b=[...M.blocks].reverse().find(x=>x.kind==='code'&&x.owner==='person');if(b)await runBlock(b,{by:'person'});await sleep(800);}
    else if(st.type==='board'){think$(`<span class="who board">board</span><span class="t">${escH(st.note||'the board composes')}</span>`);for(const op of st.ops||[]){await window.BOARD.act(op);await sleep(500);}await sleep(600);}
    else if(st.type==='margin'){await window.theirMargin(st.block,st.side||'left',st.text,true);await sleep(900);}
    else if(st.type==='quiet'){edgeFlash(`${st.secs} seconds with nothing written`,2400);await sleep(2600);}
    else if(st.type==='card'){think$(`<span class="who coach">coach</span><span class="t">wrote himself private notes on the problem (never shown)</span>`);}
    else if(st.type==='coach'){const acts=st.acts||[];const what=acts.map(a=>a.do).join(', ')||'nothing';
      think$(`<span class="who board">moment</span><span class="t">${escH(st.kind)}${st.block?' '+escH(st.block):''} · ${st.tier} mind → ${escH(what)}</span>`);
      if(st.note)think$(`<span class="who rule">audit</span><span class="t">${escH(st.note)}</span>`);
      if(acts.length===1&&acts[0].do==='rest'){logAct('coach','stays quiet'+(acts[0].why?' · '+acts[0].why:''));await sleep(900);continue;}
      for(const a of acts){if(a.do==='defer'||a.do==='check'&&false)continue;try{await act(a,{kind:st.kind,block:st.block});}catch(e){logAct('board',`couldn't ${a.do}`);}M.after=null;await sleep(350);}
      nubC.classList.remove('think');await sleep(1200);}}
  edgeFlash('End of the recorded session. “use it yourself” (top right) opens a fresh board.',8000);}

/* ---------- start ---------- */
$('bMem').onclick=()=>{renderMem();$('mem').classList.toggle('on');};$('bThink').onclick=()=>document.body.classList.toggle('bs-on');$('bNew').onclick=()=>boardCommand('/new');$('bHelp').onclick=()=>boardCommand('/help');
addEventListener('mousemove',e=>{document.body.classList.toggle('edge',innerHeight-e.clientY<56);});
addEventListener('keydown',e=>{if((e.key==='b'||e.key==='B')&&!(e.target.closest&&e.target.closest('textarea,input'))&&!getSelection().toString())document.body.classList.toggle('bs-on');});
setInterval(()=>{const rs=[...board.querySelectorAll('.row')],n=rs.length;rs.forEach((r,i)=>r.querySelectorAll(':scope > .side-l > .coach, :scope > .side-r > .coach').forEach(c=>c.classList.toggle('aged',i<n-4)));$('tm').textContent=Math.max(1,Math.round((Date.now()-M.t0)/60000))+' min';},1000);
(async function start(){const h=$('hint');if(h)h.remove();makeInput();sizeOv();nubC.style.left=perchX()+'px';nubC.style.top=(innerHeight*.3)+'px';ta.focus();setTimeout(()=>{if(!M.blocks.length)showChips();},6000);renderMem();
  if(location.hash.includes('watch')&&window.REPLAY){M.mem={moves:[],habits:[],held:[],history:[]};startReplay();return;}
  if(MOCK){sample=true;edge('stand-in mind (testing)');M.mem={moves:[],habits:[],held:[],history:[]};return;}
  try{sample=window.claude?await claude.use('sample'):null;}catch(_){sample=null;}
  if(!sample)edge('He can’t think in this view: open it on claude.ai.');
  try{db=window.claude?await claude.use('db'):null;const user=window.claude?await claude.use('user'):null;M.uid=user&&await user.id();
    if(db&&M.uid){memRef=db.doc(`data/users/${M.uid}/flutter`);boardRef=db.doc(`data/users/${M.uid}/flutterBoard`);}}catch(_){}
  await loadAll();if(M.blocks.length&&sample)mThink({kind:'open',block:lastPerson()?lastPerson().id:null});})();
