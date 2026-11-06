import {open} from './cdp.mjs';
for(const f of ['/Users/ericsohel/flutter/app/coach.html','/Users/ericsohel/flutter/coach/research/animation-proto/coach-patched.html']){
 const P=await open('file://'+f);
 for(const mode of ['rest','still']){
  const o=await P.ev(`new Promise(res=>{${mode==='still'?"nubC.classList.add('still');":"nubC.classList.remove('still');"}setTimeout(()=>{let k=0,st=0;const o=Element.prototype.setAttribute;Element.prototype.setAttribute=function(...a){k++;return o.apply(this,a);};
   const d=Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype,'transform');
   const ts=[];const mo=new MutationObserver(()=>ts.push(performance.now()));mo.observe(nubC.querySelector('.tilt'),{attributes:true});
   setTimeout(()=>{Element.prototype.setAttribute=o;mo.disconnect();res({mode:'${mode}',setAttrPerSec:Math.round(k/3),tiltWritesPerSec:Math.round(ts.length/3)});},3000);},2500);})`);
  console.log(f.split('/').pop(),o);}
 P.close();}
