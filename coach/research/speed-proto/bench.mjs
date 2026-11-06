// Throwaway: drive headless Chrome over CDP and measure the live board. node bench.mjs <file.html> [cpuThrottle]
import { spawn } from 'node:child_process';
const file = process.argv[2], rate = +(process.argv[3]||1), port = 9300 + Math.floor(Math.random()*500);
const dir = process.env.TMPDIR + '/flutter-bench-' + port;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--window-size=1440,900', '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ws; for (let i = 0; i < 50; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch {} await sleep(200); }
await new Promise(r => ws.onopen = r);
let id = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
const metrics = async () => Object.fromEntries((await send('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
await send('Performance.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
if (rate > 1) await send('Emulation.setCPUThrottlingRate', { rate });
const t0 = Date.now();
await send('Page.navigate', { url: 'file://' + file + '#mock' });
await sleep(4000);
const out = { file: file.split('/').pop(), cpuThrottle: rate };
out.load = await ev(`(()=>{const n=performance.getEntriesByType('navigation')[0];const p=Object.fromEntries(performance.getEntriesByType('paint').map(x=>[x.name,Math.round(x.startTime)]));return {dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd),...p,bytes:document.documentElement.outerHTML.length}})()`);
const window = async (label, ms, setup = '') => { if (setup) await ev(setup); const a = await metrics(); await sleep(ms); const b = await metrics(); const d = k => +((b[k] - a[k]) * 1000 / (ms / 1000)).toFixed(1); out[label] = { taskMsPerSec: d('TaskDuration'), scriptMsPerSec: d('ScriptDuration'), layoutMsPerSec: d('LayoutDuration'), styleMsPerSec: d('RecalcStyleDuration'), layouts: b.LayoutCount - a.LayoutCount, styleRecalcs: b.RecalcStyleCount - a.RecalcStyleCount }; };
await sleep(1000);await window('idleEmpty', 3000);
// fill: 30 committed blocks, 12 marks
out.fill = await ev(`(async()=>{const t=[];for(let i=0;i<30;i++){const s=performance.now();commit('Roll a fair die until two sixes in a row; let $E_0$ be expected rolls, try the smallest case n='+i);void document.body.offsetHeight;t.push(performance.now()-s);}
 for(let i=0;i<12;i++)await mark(g=>{const q=rr2(B.blocks[i].id,'smallest case');P(g,oval(q.x+q.w/2,q.y+q.h/2,q.w/2+10,q.h/2+6),K.coach,2);},true);
 const r=[];for(let i=0;i<15;i++){const s=performance.now();relayout();void document.body.offsetHeight;r.push(performance.now()-s);}
 const med=a=>+[...a].sort((x,y)=>x-y)[a.length>>1].toFixed(2);
 return {commitMed:med(t),commitMax:+Math.max(...t).toFixed(1),relayoutMed:med(r),relayoutMax:+Math.max(...r).toFixed(1),nodes:document.getElementsByTagName('*').length,charSpans:document.querySelectorAll('.c').length,ovViewBox:ov.getAttribute('viewBox')}})()`);
await sleep(2500);
await window('idleFull', 3000);
await window('flying', 3000, `(async()=>{for(let i=0;i<5;i++)setTimeout(()=>flyC(i%2?120:900,300+i*200),i*600);})()`);
await sleep(1500);
await window('typingLine', 3000, `(()=>{const ta=document.getElementById('line');let n=0;const iv=setInterval(()=>{ta.value+='x';ta.dispatchEvent(new Event('input'));if(++n>25)clearInterval(iv);},110);})()`);
await ev(`document.getElementById('line').value=''`);
// code editor: keystrokes call fit()->relayout()
await ev(`(()=>{const ta=document.getElementById('line');ta.value='\`\`\`';ta.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));})()`);
await sleep(500);
await window('typingCode', 3000, `(()=>{const ta=document.querySelector('.pyed');let n=0;const iv=setInterval(()=>{ta.value+='x';ta.dispatchEvent(new Event('input'));if(++n>25)clearInterval(iv);},110);})()`);
// note with mock ask: a direct ask, time to first stroke
out.askToFirstChar = await ev(`(async()=>{document.querySelector('.pyed')?.blur();document.body.classList.remove('focus');const s=performance.now();commit('? what should I try first');for(;;){await new Promise(r=>setTimeout(r,10));const c=document.querySelector('.coach p .c.on');if(c)return Math.round(performance.now()-s);if(performance.now()-s>8000)return -1;}})()`);
out.wallMs = Date.now() - t0;
console.log(JSON.stringify(out, null, 1));
chrome.kill(); process.exit(0);
