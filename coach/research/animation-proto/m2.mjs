import {open,png,lum} from './cdp.mjs';import {writeFileSync} from 'node:fs';
const P=await open('file:///Users/ericsohel/flutter/app/coach.html');
await P.ev(`commit('Every substring without repeats: slide a window and keep a set of what is inside it.');1`);
await new Promise(r=>setTimeout(r,800));
const box=await P.ev(`(()=>{const e=B.blocks[0].el,r=e.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};})()`);
console.log('text box',box);
const clip={x:box.x,y:box.y,width:Math.min(box.w,420),height:box.h};
const meas=async(tag)=>{const b=await P.shot(clip),im=png(b);writeFileSync(`shot-${tag}.png`,b);const L=lum(im);return {tag,mean:L.mean.toFixed(2),max:L.max.toFixed(0)};};
const park=async(x,y)=>{await P.ev(`(()=>{BF.S.plan=null;nubC.style.left='${x}px';nubC.style.top='${y}px';})()`);await new Promise(r=>setTimeout(r,900));};
const by=await P.ev(`rel(B.blocks[0].el).y`);
await park(1300,by+400);console.log(await meas('far'));
await park(box.x+Math.min(box.w,420)+30,by+10);console.log(await meas('near-right'));   // just right of the clip, not overlapping it
await park(box.x+200,by-60);console.log(await meas('near-above'));
await P.ev(`nubC.style.setProperty('filter','none','important');BF.S.filt='x';1`);
// freeze the per-frame filter writer
await P.ev(`(()=>{const d=Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype,'filter');window.__f=d;Object.defineProperty(nubC.style,'filter',{set(){},get(){return 'none'}});})()`);
await park(box.x+200,by-60);console.log(await meas('near-above-nofilter'));
await park(1300,by+400);console.log(await meas('far-nofilter'));
// layer reasons now
await P.send('LayerTree.enable');await new Promise(r=>setTimeout(r,500));
const lt=P.evs.filter(e=>e.method==='LayerTree.layerTreeDidChange').pop();
for(const L of lt.params.layers){const cr=await P.send('LayerTree.compositingReasons',{layerId:L.layerId});const nd=L.backendNodeId?await P.send('DOM.describeNode',{backendNodeId:L.backendNodeId}):null;console.log(' ',L.offsetX,L.offsetY,L.width+'x'+L.height,nd?.result?.node?.nodeName,nd?.result?.node?.attributes?.slice(0,4).join(' '),(cr.result?.compositingReasons||[]).join(','));}
P.close();
