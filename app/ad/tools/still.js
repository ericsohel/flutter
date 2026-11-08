// Renders stills of the composition for review. usage: node tools/still.js <fmt> <t1> [t2 ...]  -> build/stills/<fmt>-<t>.jpg
const { chromium } = require('playwright-core'), fs = require('fs');
(async () => { const [fmt, ...ts] = process.argv.slice(2); const E = require('../edl.js')(fmt);
  fs.mkdirSync('build/stills', { recursive: true });
  const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: E.w, height: E.h } });
  p.on('console', m => m.type() === 'error' && console.log('page:', m.text()));
  await p.goto(`http://localhost:8792/compose.html?fmt=${fmt}`, { waitUntil: 'load', timeout: 120000 }); await p.evaluate(() => window.ready);
  for (const t of ts) { await p.evaluate(t => window.renderAt(t), +t); await p.screenshot({ path: `build/stills/${fmt}-${t}.jpg`, quality: 85 }); }
  await b.close(); })();
