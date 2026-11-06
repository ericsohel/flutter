// Turns a harness run into ../replay.js: the person's steps interleaved with every decision he made.
//   node make-replay.mjs <run> [audit-notes.json]
import fs from 'fs';import path from 'path';
const here=path.dirname(new URL(import.meta.url).pathname);const [run,notesFile]=process.argv.slice(2);
const SCRIPTS=JSON.parse(fs.readFileSync(path.join(here,'scripts.json'),'utf8'));
const notes=notesFile&&fs.existsSync(notesFile)?JSON.parse(fs.readFileSync(notesFile,'utf8')):{};
const titles={S1:'Two sixes in a row',S2:'Longest run without repeats',S3:'Climbing stairs'};
const sessions=[];
const runFor=S=>{const m=String(run).split(',').map(x=>x.split('='));const hit=m.find(x=>x[0]===S);return hit?hit[1]:(m.find(x=>x.length===1)||[])[0];};
for(const S of Object.keys(SCRIPTS)){const r=runFor(S);if(!r)continue;const f=path.join(here,r,S+'.state.json');if(!fs.existsSync(f))continue;const st=JSON.parse(fs.readFileSync(f,'utf8'));
  const ev=SCRIPTS[S].events,steps=[];let p=0;
  const emitTo=i=>{while(p<=i&&p<ev.length){steps.push({...ev[p]});p++;}};
  for(const e of st.log){if(e.kind==='card'){steps.push({type:'card'});continue;}
    const key=JSON.stringify(e.event);let i=-1;for(let k=p;k<ev.length;k++)if(JSON.stringify(ev[k])===key){i=k;break;}
    if(i>=0)emitTo(i);
    steps.push({type:'coach',kind:e.kind,tier:e.tier,block:e.block,acts:e.acts,note:(notes[S]||{})[e.moment]||null,moment:e.moment});}
  emitTo(ev.length-1);
  sessions.push({id:S,title:titles[S]||S,who:SCRIPTS[S].who,steps});}
fs.writeFileSync(path.join(here,'..','replay.js'),'window.REPLAY='+JSON.stringify({run,sessions})+';\n');
console.log('replay.js written:',sessions.map(s=>s.id+' '+s.steps.length+' steps').join(', '));
