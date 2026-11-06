import {open} from './cdp.mjs';
const P=await open('file:///Users/ericsohel/flutter/coach/research/animation-proto/coach-patched.html');
const o=await P.ev(`new Promise(async res=>{nubC.classList.add('still');await new Promise(r=>setTimeout(r,2500));const x0=BF.S.x;const t0=performance.now();await flyC(x0-500,BF.S.y+100);
 const T=performance.now()-t0;nubC.classList.remove('still');await new Promise(r=>setTimeout(r,1200));let w=0;const o=Element.prototype.setAttribute;Element.prototype.setAttribute=function(...a){w++;return o.apply(this,a)};await new Promise(r=>setTimeout(r,1000));Element.prototype.setAttribute=o;
 res({moved:(x0-BF.S.x).toFixed(0),T:T.toFixed(0),restWritesPerSec:w});})`);
console.log(o);
// a beam wakes it too
const b=await P.ev(`new Promise(async res=>{nubC.classList.add('still');await new Promise(r=>setTimeout(r,2000));const t=performance.now();await beam(BF.S.x-200,BF.S.y,800);res({beamMs:Math.round(performance.now()-t)});})`);console.log(b);
P.close();
