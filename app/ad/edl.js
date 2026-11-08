// Edit decision list for the Flutter ad. One source of truth for picture (compose.html) and sound (tools/render.js).
// fmt: 'yt' 16:9 1920x1080 | 'li' 4:5 1080x1350 with burned-in captions | 'teaser' 16:9 ~8 s
(function (root) {
function EDL(fmt) {
  const tall = fmt === 'li', W = tall ? 1080 : 1920, H = tall ? 1350 : 1080, fps = 30;
  const shots = [], overlays = [], cues = [];
  const S = fmt === 'li' ? 1.0 : 1.0;
  // ---------- type helpers ----------
  const headline = (at, dur, html, o = {}) => overlays.push({ at, dur, html, cls: 't serif' + (o.it ? ' it' : ''),
    style: { top: (o.top ?? (H / 2 - (o.size ?? 64) * 0.7)) + 'px', fontSize: (o.size ?? 64) + 'px', lineHeight: 1.18, color: o.color || 'var(--ink)', padding: '0 80px' }, fin: o.fin ?? .8, fout: o.fout ?? .6, rise: 8 });
  // captions over footage: lower-left on 16:9, top band on 4:5
  const caption = (at, dur, text, o = {}) => {
    if (tall) {
      overlays.push({ at, dur, cls: 'scrim', style: { top: 0, height: '330px', background: 'linear-gradient(var(--paper) 62%, rgba(245,241,232,0))' }, fin: .5, fout: .5, rise: 0 });
      overlays.push({ at: at + .1, dur: dur - .1, html: text, cls: 'cap serif' + (o.it ? ' it' : ''), style: { left: '72px', right: '72px', top: '92px', fontSize: '58px', lineHeight: 1.12, color: 'var(--ink)' }, fin: .7, fout: .5, rise: 8 });
    } else if (o.top) {
      overlays.push({ at, dur, cls: 'scrim', style: { top: 0, height: '300px', background: 'linear-gradient(rgba(245,241,232,.94) 42%, rgba(245,241,232,0))' }, fin: .5, fout: .5, rise: 0 });
      overlays.push({ at: at + .1, dur: dur - .1, html: text, cls: 'cap serif' + (o.it ? ' it' : ''), style: { left: '120px', top: '92px', fontSize: '50px', lineHeight: 1.15, color: 'var(--ink)', maxWidth: '1300px' }, fin: .7, fout: .5, rise: 8 });
    } else {
      overlays.push({ at, dur, cls: 'scrim', style: { bottom: 0, height: '300px', background: 'linear-gradient(rgba(245,241,232,0), rgba(245,241,232,.94) 58%)' }, fin: .5, fout: .5, rise: 0 });
      overlays.push({ at: at + .1, dur: dur - .1, html: text, cls: 'cap serif' + (o.it ? ' it' : ''), style: { left: '120px', bottom: '92px', fontSize: '50px', lineHeight: 1.15, color: 'var(--ink)', maxWidth: '1300px' }, fin: .7, fout: .5, rise: 8 });
    }
  };
  const label = (at, dur, text) => overlays.push({ at, dur, html: text, cls: 'cap label', style: tall ? { left: '72px', top: '1240px' } : { left: '120px', top: '84px' }, fin: .3, fout: .3, rise: 0 });
  const butterfly = (at, dur, size, path, settle) => overlays.push({ at, dur, bf: true, style: { width: size + 'px', height: size * 26 / 34 + 'px', left: 0, top: 0 }, path, settle, fin: .4, fout: .6 });
  const foot = (src, at, dur, inT, cam, o = {}) => shots.push({ kind: 'foot', src: `build/${src}.mp4`, srcName: src, at, dur, in: inT, speed: o.speed || 1, cam, xin: o.xin ?? .5, xout: o.xout ?? .5, sfx: o.sfx !== false });
  const K = (t, cx, cy, z) => ({ t, cx, cy, z });
  const flyTo = (x0, y0, x1, y1, d) => t => { const e = Math.min(1, t / d), s = e * e * (3 - 2 * e); return { x: x0 + (x1 - x0) * s, y: y0 + (y1 - y0) * s - Math.sin(Math.PI * s) * 60 + Math.sin(t * 2.1) * 3 * (1 - s) }; };
  const scene = root.SCENES ? root.SCENES : (typeof require !== 'undefined' ? require('./scenes.js') : null);

  let dur;
  if (fmt === 'teaser') dur = scene.teaser({ W, H, tall, headline, caption, label, butterfly, foot, K, flyTo, overlays, cues });
  else dur = scene.main({ W, H, tall, headline, caption, label, butterfly, foot, K, flyTo, overlays, cues });

  // sound cues from the recorded event log of each footage shot
  if (typeof require !== 'undefined') {
    const fs = require('fs'), path = require('path'), cache = {};
    const log = n => cache[n] || (cache[n] = JSON.parse(fs.readFileSync(path.join(__dirname, 'build', n, 'capture.json'))));
    for (const s of shots) { if (!s.sfx || !fs.existsSync(path.join(__dirname, 'build', s.srcName, 'capture.json'))) continue; const L = log(s.srcName), end = s.in + s.dur * s.speed;
      const map = tt => s.at + (tt - L.t0 - s.in) / s.speed, inside = tt => { const x = tt - L.t0; return x >= s.in + 0.15 && x <= end - 0.15; };
      let typing = null;
      for (const e of L.ev) {
        if (e.fn === 'typeStart') typing = e.t;
        if (e.fn === 'typeEnd' && typing != null) { const a = Math.max(typing - L.t0, s.in), b = Math.min(e.t - L.t0, end);
          if (b - a > 0.2) cues.push({ t: map(a + L.t0), type: 'scratch', dur: (b - a) / s.speed, cps: Math.min(40, 26 * s.speed), gain: 0.6 }); typing = null; }
        if (!inside(e.t)) continue;
        if (e.fn === 'idea' || e.fn === 'question') cues.push({ t: map(e.t), type: 'tick', gain: 0.9, pan: -0.1 });
        if (e.fn === 'think') cues.push({ t: map(e.t), type: 'tick', gain: 0.45, pan: 0.5 });
        if (e.fn === 'closeQ') cues.push({ t: map(e.t), type: 'rustle', gain: 1 });
        if ((e.fn === 'idea' && e.args[2] === 'counter') || e.fn === 'redpen') cues.push({ t: map(e.t), type: 'low', gain: 1 });
      }
    }
  }
  const mus = scene.music(fmt, dur);
  return { w: W, h: H, fps, dur, shots, overlays, cues, music: mus, zMul: tall ? 0.82 : 1, focusY: tall ? 0.6 : 0.5 };
}
if (typeof module !== 'undefined') module.exports = EDL; else root.EDL = EDL;
})(typeof window !== 'undefined' ? window : globalThis);
