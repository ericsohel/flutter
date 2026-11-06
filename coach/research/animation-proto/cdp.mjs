// tiny Chrome DevTools Protocol driver (no deps): launch headless Chrome, load a page, evaluate, screenshot
import {spawn} from 'node:child_process';import {inflateSync} from 'node:zlib';
const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export async function open(url,{w=1440,h=900,port=9333+Math.floor(Math.random()*500)}={}){
  const p=spawn(CHROME,[...(process.env.HEADED?['--window-position=-4000,-4000']:['--headless=new']),`--remote-debugging-port=${port}`,`--window-size=${w},${h}`,'--user-data-dir=/private/tmp/claude-501/-Users-ericsohel-flutter/78b34f81-fe14-451d-b182-bb5bc817cab5/scratchpad/chr'+port,'--no-first-run','--hide-scrollbars','--force-device-scale-factor=2',...(process.env.GPU?['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist','--enable-gpu-rasterization']:[]),'about:blank'],{stdio:'ignore'});
  let tabs;for(let i=0;i<50;i++){try{tabs=await (await fetch(`http://127.0.0.1:${port}/json`)).json();break;}catch{await new Promise(r=>setTimeout(r,200));}}
  const t=tabs.find(x=>x.type==='page');const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend={},evs=[];ws.onmessage=m=>{const o=JSON.parse(m.data);if(o.id&&pend[o.id]){pend[o.id](o);delete pend[o.id];}else evs.push(o);};
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}));});
  await send('Page.enable');await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:2,mobile:false});
  await send('Page.navigate',{url});await new Promise(r=>setTimeout(r,2500));
  const ev=async(expr)=>{const o=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(o.result?.exceptionDetails)throw new Error(JSON.stringify(o.result.exceptionDetails).slice(0,500));return o.result?.result?.value;};
  const shot=async(clip)=>{const o=await send('Page.captureScreenshot',{format:'png',clip:clip?{...clip,scale:1}:undefined});return Buffer.from(o.result.data,'base64');};
  return {send,ev,shot,evs,close(){ws.close();p.kill();}};}
// minimal PNG decoder (8-bit RGB/RGBA, non-interlaced) -> {w,h,px:Uint8Array RGBA}
export function png(buf){let o=8,w,h,ct,idat=[];while(o<buf.length){const len=buf.readUInt32BE(o),type=buf.toString('ascii',o+4,o+8),d=buf.subarray(o+8,o+8+len);
  if(type==='IHDR'){w=d.readUInt32BE(0);h=d.readUInt32BE(4);ct=d[9];}else if(type==='IDAT')idat.push(d);else if(type==='IEND')break;o+=12+len;}
  const raw=inflateSync(Buffer.concat(idat)),bpp=ct===6?4:3,st=w*bpp,out=new Uint8Array(w*h*4);let prev=new Uint8Array(st);
  for(let y=0;y<h;y++){const f=raw[y*(st+1)],line=raw.subarray(y*(st+1)+1,(y+1)*(st+1)),cur=new Uint8Array(st);
    for(let i=0;i<st;i++){const a=i>=bpp?cur[i-bpp]:0,b=prev[i],c=i>=bpp?prev[i-bpp]:0;let v=line[i];
      if(f===1)v+=a;else if(f===2)v+=b;else if(f===3)v+=(a+b)>>1;else if(f===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}cur[i]=v&255;}
    for(let x=0;x<w;x++){out[(y*w+x)*4]=cur[x*bpp];out[(y*w+x)*4+1]=cur[x*bpp+1];out[(y*w+x)*4+2]=cur[x*bpp+2];out[(y*w+x)*4+3]=bpp===4?cur[x*bpp+3]:255;}prev=cur;}
  return {w,h,px:out};}
export const lum=(im,x0=0,y0=0,x1=im.w,y1=im.h)=>{let s=0,n=0,mx=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*im.w+x)*4,l=.2126*im.px[i]+.7152*im.px[i+1]+.0722*im.px[i+2];s+=l;n++;if(l>mx)mx=l;}return{mean:s/n,max:mx};};
