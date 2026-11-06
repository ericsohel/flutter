import {open} from './cdp.mjs';
const P=await open('file:///Users/ericsohel/flutter/app/coach.html');
const r=await P.ev(`(()=>{const out={};const mk=()=>{const f=document.createElement('div');f.className='fig';f.innerHTML='<svg></svg>';board.appendChild(f);return f.querySelector('svg');};
 const est=svg=>{let t=0,n=0,txt=0,Ls=[];svg.querySelectorAll('.dr').forEach(e=>{if(e.tagName==='path'){const L=e.getTotalLength()||1;Ls.push(Math.round(L));t+=Math.max(140,Math.min(700,L*1.6))*.85;n++;}else{t+=e.dataset.quick?40:110;txt++;}});Ls.sort((a,b)=>a-b);return {strokes:n,others:txt,totalMs:Math.round(t),medianLen:Ls[Ls.length>>1],minLen:Ls[0],maxLen:Ls[Ls.length-1]};};
 let s=mk();figure(s,{nodes:['0','1','done'],edges:[{from:0,to:1,label:'6'},{from:1,to:2,label:'6'},{from:1,to:0,label:'miss'},{from:0,to:0,label:'miss'}]});out.pencilFigure=est(s);
 s=mk();frames(s);out.lruFrames=est(s);s=mk();lru(s);out.lruDiagram=est(s);
 const sx=document.querySelector('.fig svg');out.scale=(sx.getBoundingClientRect().width/300).toFixed(2);
 return out;})()`);
console.log(JSON.stringify(r,null,1));
// text write timing: coach note of 120 chars at ms=22 and person at 34
const w=await P.ev(`(()=>{const s='Where can I be? Nothing yet, one 6, done. A miss from one 6 sends me back. What is the unknown here, exactly?';let t=0;for(const ch of s)t+=ch===' '?22*.7:/[.,:?]/.test(ch)?22*4:22;return {chars:s.length,coachMs:Math.round(t),cps:(s.length/t*1000).toFixed(1)}})()`);
console.log(w);P.close();
