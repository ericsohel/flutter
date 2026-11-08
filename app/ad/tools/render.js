// Renders compose.html?fmt=<fmt> frame by frame, mixes the generated audio, encodes the MP4.
// usage: node tools/render.js <fmt> <out.mp4> [--from s --to s --step n]   (needs the static server on :8791)
const { chromium } = require('playwright-core'), { spawn } = require('child_process'), fs = require('fs');
const FF = require('ffmpeg-static'), audio = require('./audio'), EDL = require('../edl.js');
const fmt = process.argv[2] || 'yt', out = process.argv[3] || `out/flutter-${fmt}.mp4`;
const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : null; };
(async () => {
  const E = EDL(fmt), fps = E.fps, from = arg('from') ?? 0, to = arg('to') ?? E.dur, step = arg('step') ?? 1;
  fs.mkdirSync('build', { recursive: true }); fs.mkdirSync(require('path').dirname(out), { recursive: true });
  const wavPath = `build/audio-${fmt}.wav`;
  audio.wav(wavPath, audio.render({ total: E.dur, music: E.music, cues: E.cues }));
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'] });
  const p = await b.newPage({ viewport: { width: E.w, height: E.h }, deviceScaleFactor: 1 });
  p.on('console', m => m.type() === 'error' && console.log('page:', m.text()));
  await p.goto(`http://localhost:8792/compose.html?fmt=${fmt}`, { waitUntil: 'load', timeout: 120000 });
  await p.evaluate(() => window.ready);
  const ff = spawn(FF, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps / step), '-i', '-',
    '-ss', String(from), '-t', String(to - from), '-i', wavPath,
    '-vf', `fps=${fps},format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high',
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=9', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps);
  for (let i = 0; i < n; i += step) {
    const t = from + i / fps;
    await p.evaluate(t => window.renderAt(t), t);
    const img = await p.screenshot({ type: 'jpeg', quality: 94 });
    if (!ff.stdin.write(img)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % (fps * 5) === 0) process.stdout.write(`\r${fmt} ${t.toFixed(1)}s / ${to}s   `);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.close();
  console.log('\nwrote', out);
})();
