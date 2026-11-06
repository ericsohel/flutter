// Replay harness: feeds scripted sessions through the same prompt builder the page uses (mind.js),
// records every decision he makes, and applies its effects so the next moment sees them.
//   node harness.mjs init <run>          create fresh state for every script
//   node harness.mjs next <run> <S>      write the next prompt; prints {prompt, tier, kind} or {done:true}
//   node harness.mjs answer <run> <S> <file>   apply his reply (JSON Lines, or the card JSON)
import fs from 'fs';import path from 'path';import {execFileSync} from 'child_process';import {createRequire} from 'module';
const require=createRequire(import.meta.url);const here=path.dirname(new URL(import.meta.url).pathname);
const MIND=require(path.join(here,'..','mind.js'));const SCRIPTS=JSON.parse(fs.readFileSync(path.join(here,'scripts.json'),'utf8'));
const [cmd,run,S,file]=process.argv.slice(2);const dir=path.join(here,run);fs.mkdirSync(dir,{recursive:true});
const stFile=s=>path.join(dir,s+'.state.json');const load=s=>JSON.parse(fs.readFileSync(stFile(s),'utf8'));const store=(s,st)=>fs.writeFileSync(stFile(s),JSON.stringify(st,null,1));
function py(code){try{return JSON.parse(execFileSync('python3',[path.join(here,'pyh.py')],{input:code,timeout:10000}).toString());}catch(e){return{out:'',checks:[],err:'timeout or crash'};}}
const fmt=r=>(r.err?'error: '+r.err:'')+(r.out?' '+r.out:'')+((r.checks||[]).length?' asserts: '+r.checks.map(c=>c.ok?'✓':'✗ line '+c.line+' got '+c.got+(c.want?' want '+c.want:'')).join(', '):'');
function snapshot(st){return{blocks:st.blocks,notes:st.notes,holds:st.holds,weighs:st.weighs,bets:st.bets||[],marks:st.marks||[],pin:st.pin,card:st.card,memory:st.memory,sinceNote:st.lastNote==null?null:(st.clock-st.lastNote),quiet:false,minutes:Math.round(st.clock/60),recent:st.recent||''};}
if(cmd==='init'){for(const s of Object.keys(SCRIPTS)){store(s,{script:s,ev:0,clock:0,blocks:[],notes:[],holds:[],weighs:[],pin:null,card:null,memory:{moves:[],habits:[],history:[],held:[]},lastNote:null,seq:0,nseq:0,queue:[],log:[],moment:0});}console.log('ok');process.exit(0);}
let st=load(S);const script=SCRIPTS[S];
if(cmd==='next'){
  if(st.current){console.log(JSON.stringify({prompt:st.current.file,tier:st.current.tier,kind:st.current.kind,again:true}));process.exit(0);}
  let trig=st.queue.shift();
  while(!trig){const e=script.events[st.ev];if(!e){store(S,st);console.log(JSON.stringify({done:true}));process.exit(0);}st.ev++;st.clock+=e.secs||40;
    if(e.type==='line'){const id='b'+(++st.seq);const ask=e.text.trim().startsWith('?');st.blocks.push({id,owner:'person',kind:ask?'ask':'text',text:e.text});
      if(!st.card&&!ask&&st.blocks.filter(b=>b.owner==='person'&&b.kind==='text').length===1)st.queue.push({kind:'card',text:e.text});
      trig={kind:ask?'ask':'wrote',block:id};}
    else if(e.type==='code'){const id='b'+(++st.seq);st.blocks.push({id,owner:'person',kind:'code',lang:'python',text:e.text,output:null});}
    else if(e.type==='run'){const b=[...st.blocks].reverse().find(x=>x.kind==='code'&&x.owner==='person');const r=py(b.text);b.output=(r.err?'error: '+r.err:r.out);b.checks=r.checks;const failed=r.err||(r.checks||[]).some(c=>!c.ok);trig={kind:failed?'run_failed':'ran',block:b.id};}
    else if(e.type==='edit'){const b=st.blocks.find(x=>x.id===e.block);b.was=b.text;b.text=e.text;b.edited=true;st.recent=`they rewrote ${b.id}`;trig={kind:'edited',block:b.id};}
    else if(e.type==='quiet'){trig={kind:'quiet',block:st.blocks[st.blocks.length-1].id,secs:e.secs};}}
  if(trig.kind==='card'){const f=path.join(dir,`${S}-${String(++st.moment).padStart(2,'0')}-card.txt`);fs.writeFileSync(f,MIND.CARD+trig.text);st.current={file:f,tier:'default',kind:'card',trig};store(S,st);console.log(JSON.stringify({prompt:f,tier:'default',kind:'card'}));process.exit(0);}
  const snap=snapshot(st);const tier=MIND.tierFor(trig,snap);const p=MIND.prompt(snap,trig);const f=path.join(dir,`${S}-${String(++st.moment).padStart(2,'0')}-${trig.kind}.txt`);fs.writeFileSync(f,p);st.recent='';
  st.current={file:f,tier,kind:trig.kind,trig};store(S,st);console.log(JSON.stringify({prompt:f,tier,kind:trig.kind}));process.exit(0);}
if(cmd==='answer'){const raw=fs.readFileSync(file,'utf8');const cur=st.current;if(!cur){console.log('no current moment');process.exit(1);}
  if(cur.kind==='card'){try{const s=raw.indexOf('{');st.card=JSON.parse(raw.slice(s,raw.lastIndexOf('}')+1));}catch(e){st.card={note:'card did not parse'};}st.log.push({moment:st.moment,kind:'card',tier:'default',raw});st.current=null;store(S,st);console.log('card stored');process.exit(0);}
  const r=MIND.lines(raw+'\n',0);let acts=r.acts;const trig=cur.trig;const effects=[];
  if(acts.length&&acts[0].do==='rest')acts=[acts[0]]; // the page stops reading after a first-line rest
  for(const a of acts){const k=a.do;
    if(k==='note'){if(a.side==='centre'){const id='b'+(++st.seq);st.blocks.push({id,owner:'coach',kind:'text',text:a.text});effects.push('wrote in the centre '+id);}else{const id='n'+(++st.nseq);st.notes.push({id,side:a.side||'right',about:a.about||trig.block,text:a.text});effects.push('note '+id);}st.lastNote=st.clock;}
    else if(k==='make'){const id='b'+(++st.seq);if(a.kind==='code')st.blocks.push({id,owner:'coach',kind:'code',lang:a.lang||'python',text:a.content||'',output:null});else if(a.kind==='figure')st.blocks.push({id,owner:'coach',kind:'figure',alt:(a.figure&&a.figure.alt)||'a figure',text:''});else st.blocks.push({id,owner:'coach',kind:a.kind==='explain'?'explain':'text',text:a.content||''});st.lastNote=st.clock;effects.push('made '+(a.kind||'text')+' '+id);}
    else if(k==='run'){let b=st.blocks.find(x=>x.id===a.block);if(!b||b.kind!=='code')b=[...st.blocks].reverse().find(x=>x.kind==='code'&&(a.block?true:x.owner==='coach'));if(b){if((b.lang||'python')==='python'){const r=py(b.text);b.output=r.err?'error: '+r.err:r.out;b.checks=r.checks;}else b.output='(js not run in harness)';effects.push('ran '+b.id+' → '+String(b.output).slice(0,80));}}
    else if(k==='pin'){st.pin=a.text;effects.push('pinned');}
    else if(k==='hold'){st.holds.push({id:'h'+(st.holds.length+1),block:a.block,quote:a.quote});}
    else if(k==='lift'){st.holds=st.holds.filter(h=>h.id!==a.hold);}
    else if(k==='weigh'){st.weighs.push({id:'w'+(st.weighs.length+1),a:a.a,b:a.b,p:a.p});}
    else if(k==='mark'){st.marks=st.marks||[];st.marks.push({kind:a.kind,block:a.block,quote:a.quote});}
    else if(k==='bet'){st.bets=st.bets||[];st.bets.push({id:'g'+(st.bets.length+1),value:a.value,p:a.p,open:false});}
    else if(k==='reveal_bet'){const g=(st.bets||[]).find(x=>!x.open);if(g)g.open=true;}
    else if(k==='settle'){st.weighs=st.weighs.filter(w=>w.id!==a.weigh);}
    else if(k==='retract'){const n=st.notes.find(x=>x.id===a.note);if(n)n.retracted=true;if(a.text){const id='n'+(++st.nseq);st.notes.push({id,side:n?n.side:'right',about:n?n.about:trig.block,text:a.text});}}
    else if(k==='pencil'){const id='n'+(++st.nseq);st.notes.push({id,side:'right',about:a.about||trig.block,text:'(pencil) '+a.text});st.lastNote=st.clock;}
    else if(k==='remember'){(st.memory[a.kind==='habit'?'habits':'moves']).push({text:a.text});}
    else if(k==='check'&&(trig.depth||0)<2){const r=a.lang==='js'?{out:'(js not run in harness)'}:py(a.code||'');st.queue.unshift({kind:'checked',block:trig.block,result:`(${a.why||'check'}) ${fmt(r)}`,depth:(trig.depth||0)+1,tier:trig.tier});effects.push('check → '+fmt(r).slice(0,80));}
    else if(k==='defer'&&(trig.depth||0)<2){st.queue.unshift({...trig,kind:trig.kind==='ask'?'deferred':trig.kind,tier:'default',depth:(trig.depth||0)+1});effects.push('deferred to the deep mind');}}
  st.log.push({moment:st.moment,kind:cur.kind,tier:cur.tier,block:trig.block,event:script.events[st.ev-1],acts,effects,raw});st.current=null;store(S,st);
  console.log(JSON.stringify({applied:acts.map(a=>a.do),effects}));process.exit(0);}
