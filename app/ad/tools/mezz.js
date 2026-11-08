// Turns a screencast capture (VFR jpeg frames + timestamps) into a 30 fps CFR mezzanine MP4 whose t=0 is page load.
// usage: node tools/mezz.js build/twosum   -> build/twosum.mp4
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const FF = require('ffmpeg-static'), dir = process.argv[2];
const { t0, frames } = JSON.parse(fs.readFileSync(path.join(dir, 'capture.json')));
let list = 'ffconcat version 1.0\n';
frames.forEach((f, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].t : f.t + 0.5;
  const start = i === 0 ? t0 : f.t;
  list += `file 'frames/${f.file}'\nduration ${Math.max(0.001, next - start).toFixed(4)}\n`;
});
list += `file 'frames/${frames[frames.length - 1].file}'\n`;
fs.writeFileSync(path.join(dir, 'list.txt'), list);
execFileSync(FF, ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
  '-vf', 'fps=30,scale=2880:1620:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-g', '15', '-movflags', '+faststart', dir.replace(/\/$/, '') + '.mp4'], { stdio: 'inherit' });
console.log('wrote', dir.replace(/\/$/, '') + '.mp4');
