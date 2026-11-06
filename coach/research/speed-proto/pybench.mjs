// Throwaway: serve speed-proto over http and time Pyodide boot in a Worker. node pybench.mjs [cpuThrottle]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { spawn } from 'node:child_process';
const root = path.dirname(new URL(import.meta.url).pathname), rate = +(process.argv[2]||1), comp = process.argv[3]==='br';
const types = { '.html':'text/html', '.mjs':'text/javascript', '.js':'text/javascript', '.wasm':'application/wasm', '.zip':'application/zip', '.json':'application/json' };
let bytes = 0;
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  let b = fs.readFileSync(f); const h = { 'content-type': types[path.extname(f)] || 'application/octet-stream' };
  if (comp && /\.(wasm|mjs|json)$/.test(f)) { b = zlib.brotliCompressSync(b); h['content-encoding'] = 'br'; } bytes += b.length; s.writeHead(200, h); s.end(b); }).listen(0);
const hp = srv.address().port, port = 9800 + Math.floor(Math.random()*150);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${process.env.TMPDIR}/pyb-${port}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws;
for (let i = 0; i < 50; i++) { try { const p = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page'); if (p) { ws = new WebSocket(p.webSocketDebuggerUrl); break; } } catch {} await sleep(200); }
await new Promise(r => ws.onopen = r); let id = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
if (rate > 1) await send('Emulation.setCPUThrottlingRate', { rate });
const run = async (label) => { await send('Page.navigate', { url: `http://127.0.0.1:${hp}/py.html` }); await sleep(800); bytes = 0;
  const r = await send('Runtime.evaluate', { expression: 'bench()', awaitPromise: true, returnByValue: true }); console.log(label, 'bytes served', bytes, JSON.stringify(r.result.result.value ?? r.result)); };
await run('cold'); await run('warm (http cache)');
chrome.kill(); srv.close(); process.exit(0);
