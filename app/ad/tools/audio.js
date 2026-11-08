// Original procedural music and sound effects for the Flutter ad. No samples, no third-party audio.
// render(spec) -> stereo Float32Array pair at 48 kHz. Used by tools/build.js.
const SR = 48000;

// ---------- small DSP kit ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function biquad(type, f, q = 0.707, gainDb = 0) {
  const w = 2 * Math.PI * f / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q), A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
  else if (type === 'bp') { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
  else if (type === 'peak') { b0 = 1 + a * A; b1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a1 = -2 * c; a2 = 1 - a / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
function filt(buf, ...fs) { for (const f of fs) for (let i = 0; i < buf.length; i++) buf[i] = f(buf[i]); return buf; }
const midi = m => 440 * Math.pow(2, (m - 69) / 12);

// Freeverb-style stereo reverb
function reverb(L, R, { room = 0.86, damp = 0.35, wet = 0.32 } = {}) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], aps = [556, 441, 341, 225];
  const mk = (len) => { const b = new Float32Array(len); let i = 0, st = 0; return x => { const y = b[i]; st = y * (1 - damp) + st * damp; b[i] = x + st * room; i = (i + 1) % len; return y; }; };
  const ap = (len) => { const b = new Float32Array(len); let i = 0; return x => { const bo = b[i]; const y = -x + bo; b[i] = x + bo * 0.5; i = (i + 1) % len; return y; }; };
  const sc = SR / 44100;
  const cl = combs.map(c => mk(Math.round(c * sc))), cr = combs.map(c => mk(Math.round((c + 23) * sc)));
  const al = aps.map(a => ap(Math.round(a * sc))), ar = aps.map(a => ap(Math.round((a + 23) * sc)));
  const oL = new Float32Array(L.length), oR = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) {
    const x = (L[i] + R[i]) * 0.015; let yl = 0, yr = 0;
    for (const c of cl) yl += c(x); for (const c of cr) yr += c(x);
    for (const a of al) yl = a(yl); for (const a of ar) yr = a(yr);
    oL[i] = L[i] * (1 - wet * 0.5) + yl * wet; oR[i] = R[i] * (1 - wet * 0.5) + yr * wet;
  }
  return [oL, oR];
}

// ---------- instruments ----------
// felt piano: a few slightly inharmonic partials, soft hammer, two-stage decay
function piano(L, R, t, m, vel = 0.5, pan = 0, len = 4) {
  const f = midi(m), n0 = Math.floor(t * SR), n = Math.floor(len * SR), B = 0.0004;
  const parts = [[1, 1], [2, 0.32], [3, 0.12], [4, 0.05], [5, 0.02]];
  const bright = Math.min(1, 0.6 + vel * 0.6);
  const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let i = 0; i < n && n0 + i < L.length; i++) {
    const tt = i / SR, att = Math.min(1, tt / 0.006);
    let s = 0;
    for (const [k, a] of parts) { const fk = f * k * Math.sqrt(1 + B * k * k); if (fk > 9000) break;
      s += a * Math.pow(bright, k - 1) * Math.sin(2 * Math.PI * fk * tt + k) * Math.exp(-tt * (0.9 + k * 0.7 + f / 900)); }
    s += 0.35 * Math.sin(2 * Math.PI * f * 1.002 * tt) * Math.exp(-tt * 0.5); // sustain partial, gentle beating
    const env = att * vel * 0.22 * (i > n - 4800 ? (n - i) / 4800 : 1);
    if (n0 + i >= 0) { L[n0 + i] += s * env * gl; R[n0 + i] += s * env * gr; }
  }
}
// pad: detuned sines with slow swell, slightly breathing
function pad(L, R, t, dur, notes, vol = 0.05) {
  const n0 = Math.floor(t * SR), n = Math.floor(dur * SR), atk = Math.min(2.5, dur / 3) * SR, rel = Math.min(3, dur / 2.5) * SR;
  for (const [j, m] of notes.entries()) {
    const f = midi(m), ph = j * 1.7;
    for (let i = 0; i < n && n0 + i < L.length; i++) {
      const e = Math.min(1, i / atk, (n - i) / rel) * vol * (1 + 0.12 * Math.sin(i / SR * 0.7 + ph));
      const tt = i / SR, a = Math.sin(2 * Math.PI * f * 0.998 * tt + ph) + 0.3 * Math.sin(4 * Math.PI * f * tt), b = Math.sin(2 * Math.PI * f * 1.002 * tt + ph * 2) + 0.3 * Math.sin(4 * Math.PI * f * 1.001 * tt);
      L[n0 + i] += a * e * (j % 2 ? 0.8 : 1); R[n0 + i] += b * e * (j % 2 ? 1 : 0.8);
    }
  }
}
function bass(L, R, t, m, dur, vol = 0.09) {
  const f = midi(m), n0 = Math.floor(t * SR), n = Math.floor(dur * SR);
  for (let i = 0; i < n && n0 + i < L.length; i++) { const tt = i / SR;
    const e = Math.min(1, tt / 0.08, (n - i) / (0.6 * SR)) * Math.exp(-tt * 0.35) * vol;
    const s = Math.sin(2 * Math.PI * f * tt) + 0.15 * Math.sin(4 * Math.PI * f * tt); L[n0 + i] += s * e; R[n0 + i] += s * e; }
}

// ---------- the piece ----------
// D major, 72 bpm. cues (seconds): pad (pad enters), open (bass + fuller), build (denser), quiet (thin), end (last chord), total
const CH = [ // [bass, pad voicing, arpeggio pool]
  [38, [62, 66, 69, 76], [62, 66, 69, 73, 76, 78]],   // Dmaj9
  [35, [59, 62, 66, 69], [59, 62, 66, 69, 71, 74]],   // Bm7 (add11 colour)
  [31, [59, 62, 66, 67], [55, 59, 62, 66, 71, 74]],   // Gmaj7
  [33, [57, 62, 64, 69], [57, 62, 64, 69, 71, 76]],   // Asus
];
function music(c) {
  const L = new Float32Array(Math.ceil(c.total * SR)), R = new Float32Array(L.length), r = rng(7);
  const beat = 60 / 72, bar = beat * 4;
  piano(L, R, 0.15, 74, 0.42, 0.1, 6); piano(L, R, 0.17, 62, 0.25, -0.1, 6); // the opening held note
  for (let t = c.pad, k = 0; t < c.end; t += bar * 2, k++) {
    const ch = CH[k % 4], d = Math.min(bar * 2 + 1.5, c.end - t + 0.6);
    pad(L, R, t, d, ch[1], t >= c.quiet ? 0.022 : 0.032);
    if (t >= c.open && t < c.quiet) bass(L, R, t, ch[0], bar * 2);
    // sparse piano: density by section
    const steps = t >= c.build && t < c.quiet ? 16 : t >= c.open ? 8 : 4;
    for (let s = 0; s < steps; s++) {
      const tt = t + s * (bar * 2 / steps); if (tt >= c.end - 0.2 || (tt >= c.quiet && s % 4)) continue;
      if (s && r() < (steps === 4 ? 0.35 : 0.25)) continue;
      const pool = ch[2], m = pool[Math.floor(r() * pool.length)] + (r() < 0.25 ? 12 : 0);
      piano(L, R, tt + r() * 0.02, m, 0.18 + r() * 0.16 + (s === 0 ? 0.1 : 0), (r() - 0.5) * 0.8, 3.5);
    }
  }
  // final chord, Dmaj9 rolled
  [38, 50, 57, 62, 66, 69, 76].forEach((m, i) => piano(L, R, c.end + i * 0.06, m, i < 2 ? 0.35 : 0.3, (i / 6 - 0.5) * 0.8, c.total - c.end));
  pad(L, R, c.end, c.total - c.end, [62, 66, 69, 76], 0.025);
  const lp = [biquad('lp', 5200), biquad('lp', 5200)];
  filt(L, lp[0]); filt(R, lp[1]);
  return reverb(L, R, { room: 0.88, wet: 0.38 });
}

// ---------- sound effects ----------
function noise(n, seed) { const r = rng(seed), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = r() * 2 - 1; return b; }
// pen scratch: one tiny filtered noise stroke per character
function scratch(dur, cps, seed = 3) {
  const n = Math.floor(dur * SR), b = new Float32Array(n), r = rng(seed);
  for (let t = 0; t < dur; t += 1 / cps * (0.6 + r() * 0.8)) {
    const len = Math.floor((0.025 + r() * 0.04) * SR), s0 = Math.floor(t * SR), nz = noise(len, seed + s0), a = 0.4 + r() * 0.6;
    for (let i = 0; i < len && s0 + i < n; i++) b[s0 + i] += nz[i] * a * Math.sin(Math.PI * i / len) ** 2;
  }
  filt(b, biquad('bp', 3200, 1.2), biquad('hp', 1500), biquad('lp', 6500));
  for (let i = 0; i < n; i++) b[i] *= 0.07 * Math.min(1, i / 4800, (n - i) / 4800);
  return b;
}
function tick() { // soft wooden tick as a card lands
  const n = Math.floor(0.12 * SR), b = new Float32Array(n), nz = noise(n, 11);
  for (let i = 0; i < n; i++) { const t = i / SR;
    b[i] = 0.5 * Math.sin(2 * Math.PI * 1320 * t) * Math.exp(-t * 70) + 0.3 * Math.sin(2 * Math.PI * 2650 * t) * Math.exp(-t * 110) + 0.25 * nz[i] * Math.exp(-t * 400); }
  filt(b, biquad('lp', 6000)); for (let i = 0; i < n; i++) b[i] *= 0.22; return b;
}
function rustle(dur = 0.75) { // paper fold
  const n = Math.floor(dur * SR), b = noise(n, 21), r = rng(5), crack = new Float32Array(n);
  for (let k = 0; k < 40; k++) { const p = Math.floor(r() * n * 0.9); for (let i = 0; i < 300 && p + i < n; i++) crack[p + i] += (r() * 2 - 1) * Math.exp(-i / 60); }
  for (let i = 0; i < n; i++) { const x = i / n, e = Math.sin(Math.PI * Math.min(1, x * 1.4)) ** 1.5 * (1 + 0.5 * Math.sin(x * 37));
    b[i] = (b[i] * 0.6 + crack[i] * 0.7) * e; }
  filt(b, biquad('bp', 2600, 0.6), biquad('hp', 600));
  for (let i = 0; i < n; i++) b[i] *= 0.33; return b;
}
function lowtone(dur = 1.6) { // under the red counterexample
  const n = Math.floor(dur * SR), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, e = Math.min(1, t / 0.15) * Math.exp(-t * 2.2);
    b[i] = (Math.sin(2 * Math.PI * 98 * t) + 0.5 * Math.sin(2 * Math.PI * 146.8 * t) + 0.2 * Math.sin(2 * Math.PI * 196 * t)) * e * 0.12; }
  return b;
}
function whoosh(dur = 0.6) { // very soft air under a title change
  const n = Math.floor(dur * SR), b = noise(n, 31);
  filt(b, biquad('bp', 900, 0.5), biquad('lp', 2500));
  for (let i = 0; i < n; i++) { const x = i / n; b[i] *= 0.12 * Math.sin(Math.PI * x) ** 2; } return b;
}

// cues: [{t, type, dur?, cps?, gain?, pan?}]
function render({ total, music: mcue, cues }) {
  const [mL, mR] = music({ ...mcue, total });
  const L = new Float32Array(Math.ceil(total * SR)), R = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) { L[i] = mL[i] * 0.9; R[i] = mR[i] * 0.9; }
  for (const c of cues) {
    const b = c.type === 'scratch' ? scratch(c.dur, c.cps || 26, Math.floor(c.t * 100)) : c.type === 'tick' ? tick() : c.type === 'rustle' ? rustle() : c.type === 'low' ? lowtone() : whoosh();
    const g = c.gain ?? 1, p = c.pan ?? 0, gl = Math.cos((p + 1) * Math.PI / 4) * 1.41, gr = Math.sin((p + 1) * Math.PI / 4) * 1.41, s0 = Math.floor(c.t * SR);
    for (let i = 0; i < b.length && s0 + i < L.length; i++) if (s0 + i >= 0) { L[s0 + i] += b[i] * g * gl; R[s0 + i] += b[i] * g * gr; }
  }
  // gentle fade in/out + soft limiter
  const fo = Math.floor(1.2 * SR);
  for (let i = 0; i < L.length; i++) { const e = Math.min(1, i / 480, (L.length - i) / fo);
    L[i] = Math.tanh(L[i] * e * 1.1) / 1.1; R[i] = Math.tanh(R[i] * e * 1.1) / 1.1; }
  return [L, R];
}
function wav(path, [L, R]) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4); buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4); }
  require('fs').writeFileSync(path, buf);
}
module.exports = { render, wav, SR };
if (require.main === module) { // quick listen: node tools/audio.js out.wav
  const total = 62; wav(process.argv[2] || 'build/music-test.wav', render({ total, music: { pad: 3.6, open: 24, build: 44, quiet: 51, end: 55.5 },
    cues: [{ t: 5, type: 'tick' }, { t: 9, type: 'scratch', dur: 3 }, { t: 18, type: 'low' }, { t: 38, type: 'rustle' }, { t: 0.3, type: 'whoosh' }] }));
}
