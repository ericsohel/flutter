// Prints a capture's event log with times since load. usage: node tools/events.js build/twosum
const d = require(require('path').resolve(process.argv[2], 'capture.json'));
for (const e of d.ev) if (!['typeEnd', 'rel', 'strike'].includes(e.fn))
  console.log((e.t - d.t0).toFixed(2).padStart(7), e.fn.padEnd(9), JSON.stringify(e.args.slice(0, 3)).slice(0, 120), e.rect ? e.rect.map(Math.round).join(',') : '');
console.log('frames', d.frames.length, 'last', (d.frames.at(-1).t - d.t0).toFixed(1));
