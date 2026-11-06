import {open,png,lum} from './cdp.mjs';import {writeFileSync} from 'node:fs';
const P=await open('file:///Users/ericsohel/flutter/app/coach.html');
await P.ev(`commit('Every substring without repeats: slide a window and keep a set of what is inside it.');commit('Second line of chalk text to watch for dimming while things move.');1`);
await new Promise(r=>setTimeout(r,800));
const b=await P.ev(`(()=>{const e=B.blocks[1].el,r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};})()`);
const clip={x:b.x,y:b.y,width:400,height:b.h};
const m=async(tag)=>{const s=await P.shot(clip);writeFileSync(`g-${tag}.png`,s);const L=lum(png(s));console.log(tag.padEnd(34),L.mean.toFixed(2),L.max);return L.mean;};
await P.ev(`(()=>{BF.S.plan=null;nubC.style.left='1300px';nubC.style.top='900px';})()`);await new Promise(r=>setTimeout(r,700));
await m('baseline');
// a. element with a running transform transition, placed beside (not over) the text, in the board
const mk=(css,anim)=>P.ev(`(()=>{const d=document.createElement('div');d.id='probe';d.style.cssText='position:absolute;width:60px;height:40px;border:2px solid #ebe8e2;border-radius:8px;${css}';board.appendChild(d);d.getBoundingClientRect();${anim};return 1;})()`);
const rm=()=>P.ev(`document.getElementById('probe')?.remove();1`);
const top=b.y-(await P.ev('board.getBoundingClientRect().top'));
await mk(`left:${b.x+100}px;top:${top+60}px;transition:transform 3s linear`,`d.style.transform='translateX(300px)'`);await new Promise(r=>setTimeout(r,600));await m('transform-transition below');await rm();
await mk(`left:${b.x+100}px;top:${top-60}px;transition:transform 3s linear`,`d.style.transform='translateX(300px)'`);await new Promise(r=>setTimeout(r,600));await m('transform-transition above');await rm();
await mk(`left:${b.x+100}px;top:${top-60}px;transition:opacity 3s linear;opacity:1`,`d.style.opacity=.2`);await new Promise(r=>setTimeout(r,600));await m('opacity-transition above');await rm();
await mk(`left:${b.x+100}px;top:${top-60}px;will-change:transform`,``);await new Promise(r=>setTimeout(r,300));await m('will-change above');await rm();
// b. overlapping the text box area (behind text in paint order?) 
await mk(`left:${b.x+300}px;top:${top-4}px;transition:transform 3s linear;z-index:0`,`d.style.transform='translateX(200px)'`);await new Promise(r=>setTimeout(r,600));await m('transform overlapping text');await rm();
// c. the butterfly's own opacity transition (still/away toggles), near the text
await P.ev(`(()=>{BF.S.plan=null;nubC.style.left='${b.x+420}px';nubC.style.top='${top+10}px';})()`);await new Promise(r=>setTimeout(r,700));
await m('bf near');await P.ev(`nubC.classList.add('away');1`);await new Promise(r=>setTimeout(r,200));await m('bf near, opacity transition');
await new Promise(r=>setTimeout(r,800));await m('bf near, after transition');
// d. a char-level write in progress (opacity transitions on .c spans)
await P.ev(`(()=>{const d=you(B.blocks[1].row.M,'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');write(d,30);return 1})()`);await new Promise(r=>setTimeout(r,300));await m('while next block writes');
// e. board zoom (focus/path view) uses transform on #board
await P.ev(`board.style.transition='transform 2s';board.style.transformOrigin='50% 0';board.style.transform='scale(.999)';1`);await new Promise(r=>setTimeout(r,300));await m('board scale transition');
P.close();
