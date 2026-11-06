import {open} from './cdp.mjs';
const P=await open('file:///Users/ericsohel/flutter/app/coach.html');
// 1) loop cadence and per-tick cost
const r=await P.ev(`new Promise(res=>{const n=nubC,ts=[];const mo=new MutationObserver(()=>ts.push(performance.now()));mo.observe(n.querySelector('.tilt'),{attributes:true});
  setTimeout(()=>{mo.disconnect();const d=ts.slice(1).map((t,i)=>t-ts[i]);d.sort((a,b)=>a-b);res({ticks:ts.length,perSec:ts.length/3,median:d[d.length>>1],p95:d[Math.floor(d.length*.95)],max:d[d.length-1]});},3000);})`);
console.log('cadence (rest mood)',r);
// per-tick JS + style cost: time the work between ticks with a wrapped setAttribute counter
const c=await P.ev(`new Promise(res=>{let k=0;const o=Element.prototype.setAttribute;Element.prototype.setAttribute=function(...a){k++;return o.apply(this,a);};
  let sf=0;const st=CSSStyleDeclaration.prototype;setTimeout(()=>{Element.prototype.setAttribute=o;res({setAttrPerSec:k/2});},2000);})`);
console.log(c);
// 2) flights: sample trajectory for several distances
const W=await P.ev('board.clientWidth');console.log('board width',W,'perchX',await P.ev('perchX()'),'centre col',await P.ev('JSON.stringify(rel(document.querySelector(".row").children[1]))'));
for(const [dx,dy] of [[40,0],[200,0],[-600,120],[-1000,0],[0,400]]){
  const o=await P.ev(`new Promise(async res=>{await new Promise(r=>setTimeout(r,1500));const S=BF.S,x0=S.x,y0=S.y,pts=[];let on=true;const t0=performance.now();
    (function f(){pts.push([performance.now()-t0,S.x,S.y,Math.hypot(S.vx,S.vy),S.rot]);if(on)requestAnimationFrame(f);})();
    await flyC(x0+${dx},y0+${dy});on=false;const T=performance.now()-t0;let L=0,minY=1e9,vmax=0,rmax=0;for(let i=1;i<pts.length;i++){L+=Math.hypot(pts[i][1]-pts[i-1][1],pts[i][2]-pts[i-1][2]);minY=Math.min(minY,pts[i][2]);vmax=Math.max(vmax,pts[i][3]);rmax=Math.max(rmax,Math.abs(pts[i][4]));}
    const tv=pts.findIndex(p=>p[3]>=vmax*.999);res({d:Math.hypot(${dx},${dy}).toFixed(0),T:T.toFixed(0),path:L.toFixed(0),lift:(Math.min(y0,y0+${dy})-minY).toFixed(0),vmax:vmax.toFixed(0),tPeak:(pts[tv][0]/T).toFixed(2),bankMax:rmax.toFixed(1)});})`);
  console.log('flight',o);}
// 3) wing angles per mood: sample class change -> rate
for(const cls of ['','still','writing','think']){const o=await P.ev(`new Promise(res=>{nubC.classList.remove('still','writing','think');${cls?`nubC.classList.add('${cls}');`:''}setTimeout(()=>{const a=[];const t0=performance.now();(function f(){a.push(BF.S.rate);if(performance.now()-t0<2000)requestAnimationFrame(f);else{nubC.classList.remove('${cls||'x'}');res({cls:'${cls||'rest'}',hz:(a.reduce((x,y)=>x+y,0)/a.length/6.283).toFixed(2),glow:BF.S.G.toFixed(2),drift:BF.S.p.drift.toFixed(2)});}})();},1500);})`);console.log('mood',o);}
// 4) layers
await P.send('LayerTree.enable');await new Promise(r=>setTimeout(r,800));
const lt=P.evs.filter(e=>e.method==='LayerTree.layerTreeDidChange').pop();
const layers=lt?.params?.layers||[];console.log('layers',layers.length);
for(const L of layers){const cr=await P.send('LayerTree.compositingReasons',{layerId:L.layerId});console.log(' ',L.width+'x'+L.height,L.drawsContent?'draws':'',(cr.result?.compositingReasons||[]).join(','));}
P.close();
