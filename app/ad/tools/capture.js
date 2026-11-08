// Records a demo page headlessly: CDP screencast frames + an event log (cards landing, typing, folds, notes).
// usage: node tools/capture.js <url> <outdir> <seconds>
const { chromium } = require('playwright-core');
const fs = require('fs'), path = require('path');
const [url, out, secs = '240'] = process.argv.slice(2);
fs.mkdirSync(path.join(out, 'frames'), { recursive: true });

const HOOK = `<script>
window.__ev=[];
function __log(fn,args,id){const e={t:Date.now()/1000,fn,args:args.map(a=>typeof a==='string'?a.slice(0,160):(a&&a.id)||null)};__ev.push(e);
  setTimeout(()=>{try{let el=null;if(id){const n=byId(id);el=n&&n.el}if(fn==='think')el=document.querySelector('#fnow');
    if(el){const r=el.getBoundingClientRect();e.rect=[r.x,r.y,r.width,r.height]}}catch(_){}},700)}
window.__w=function(name,f,idArg,byId){return function(...a){const id=idArg==null?null:(typeof a[idArg]==='string'?a[idArg]:a[idArg]&&a[idArg].id);
  const e={t:Date.now()/1000,fn:name,args:a.map(x=>typeof x==='string'?x.slice(0,160):(x&&x.id)||null)};__ev.push(e);
  setTimeout(()=>{try{let el=null;if(id){const n=byId(id);el=n&&n.el}if(name==='think')el=document.querySelector('#fnow');
    if(el){const r=el.getBoundingClientRect();e.rect=[r.x,r.y,r.width,r.height]}}catch(_){}},700);return f.apply(this,a)}};
window.__wt=function(f){return async function(text,kind,r){__ev.push({t:Date.now()/1000,fn:'typeStart',args:[text.slice(0,80),kind]});
  try{return await f.apply(this,arguments)}finally{__ev.push({t:Date.now()/1000,fn:'typeEnd',args:[kind]})}}};
</script>
<style>#bPlay,#bRe,#bNew{display:none!important}#hint{visibility:hidden}</style>`;

const INNER=[['problem',null],['question',0],['idea',0],['think',0],['closeQ',0],['restate',null],['redpen',0],['runCard',0],['strike',0]]
  .map(([n,i])=>`${n}=__w('${n}',${n},${i},byId);`).join('')+'type=__wt(type);';
let t0 = 0;
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--hide-scrollbars'] });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
  const p = await ctx.newPage();
  await p.route(/\.html(\?.*)?$/, async r => {
    const res = await r.fetch(); let body = await res.text();
    body = body.replace('<script>', HOOK + '<script>').replace(/\nstartDemo\(\);/, '\n'+INNER+'startDemo();');
    r.fulfill({ response: res, body, headers: { ...res.headers(), 'content-type': 'text/html' } });
  });
  p.on('crash', () => console.log('PAGE CRASH at', (Date.now() / 1000 - t0).toFixed(1)));
  p.on('console', m => m.type() === 'error' && console.log('console:', m.text().slice(0, 200)));
  b.on('disconnected', () => console.log('browser disconnected'));
  const cdp = await ctx.newCDPSession(p);
  const frames = []; let n = 0;
  cdp.on('Page.screencastFrame', async f => {
    const file = `f${String(n++).padStart(6, '0')}.jpg`;
    fs.writeFileSync(path.join(out, 'frames', file), Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 2880, maxHeight: 1620, everyNthFrame: 1 });
  t0 = Date.now() / 1000;
  await p.goto(url, { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(+secs * 1000);
  await cdp.send('Page.stopScreencast');
  const ev = await p.evaluate(() => window.__ev || []);
  fs.writeFileSync(path.join(out, 'capture.json'), JSON.stringify({ t0, frames, ev }, null, 1));
  console.log('frames', frames.length, 'fps', (frames.length / secs).toFixed(1), 'events', ev.length);
  await b.close();
})();
