// Contact sheet of a capture at given times. usage: node tools/sheet.js <name> t1 t2 ... -> build/stills/<name>-sheet.jpg
const fs = require('fs'), { execFileSync } = require('child_process'), FF = require('ffmpeg-static');
const [name, ...ts] = process.argv.slice(2), d = JSON.parse(fs.readFileSync(`build/${name}/capture.json`));
const pick = t => { let f = d.frames[0]; for (const x of d.frames) { if (x.t - d.t0 <= t) f = x; else break; } return `build/${name}/frames/${f.file}`; };
const ins = ts.flatMap(t => ['-i', pick(+t)]), n = ts.length, cols = n > 2 ? 2 : n;
const lab = ts.map((t, i) => `[${i}]scale=960:-1,drawtext=text='${t}s':x=10:y=10:fontsize=28:fontcolor=red[v${i}]`).join(';');
const layout = ts.map((_, i) => `${(i % cols) ? 'w0' : '0'}_${Math.floor(i / cols) ? Array(Math.floor(i / cols)).fill('h0').join('+') : '0'}`).join('|');
execFileSync(FF, ['-y', '-loglevel', 'error', ...ins, '-filter_complex', `${lab};${ts.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${n}:layout=${layout}:fill=white`, `build/stills/${name}-sheet.jpg`]);
console.log(`build/stills/${name}-sheet.jpg`);
