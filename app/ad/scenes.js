// The ad's scenes: timings, camera moves and words. Footage times are seconds since page load in build/<name>.mp4
// (see build/<name>/capture.json for the event log they were picked from).
(function (root) {
const T = {
  // Two Sum source times (seconds since load), filled from the capture log
  problem: 0.0,
};

// ---------- shared cards ----------
function hook(c, at) { // 0: "Most tutors give you the answer. This one won't."
  const { W, H, headline, butterfly, flyTo, tall } = c;
  const s = tall ? 0.8 : 1;
  butterfly(at + 0.0, 4.4, 62 * s, flyTo(-80, H * 0.36, W / 2 - 23 * s, H / 2 - (tall ? 260 : 190), 2.2), 2.0);
  headline(at + 0.7, 3.6, 'Most tutors give you the answer.', { top: H / 2 - 80, size: tall ? 64 : 66, fout: .5 });
  headline(at + 2.0, 2.3, '<span class="it">This one won’t.</span>', { top: H / 2 + (tall ? 70 : 20), size: tall ? 64 : 66, fout: .5 });
  c.cues.push({ t: at + 2.0, type: 'whoosh', gain: 0.6 });
}
function proof(c, at, d) {
  const { H, headline, tall } = c, sz = tall ? 70 : 76;
  headline(at, d, tall ? '8 problems.<br>8 simulated learners.' : '8 problems. 8 simulated learners.', { top: H / 2 - sz * (tall ? 2.5 : 1.3), size: sz, fout: .5 });
  headline(at + 1.0, d - 1.0, '<span class="it" style="color:var(--ink2)">Every one reached the answer<br>in their own words.</span>', { top: H / 2 + 10, size: tall ? 50 : 50, fout: .5 });
}
function endcard(c, at, d) {
  const { W, H, overlays, butterfly, flyTo, tall } = c, cy = H / 2;
  const bs = tall ? 74 : 84;
  butterfly(at, d, bs, flyTo(W / 2 + 260, cy - 330, W / 2 - bs / 2, cy - 200 - bs * 0.38, 1.6), 1.4);
  overlays.push({ at: at + 0.6, dur: d - 0.6, html: 'Flutter', cls: 't serif', style: { top: (cy - 120) + 'px', fontSize: (tall ? 132 : 150) + 'px', lineHeight: 1, letterSpacing: '-.02em', fontWeight: 380 }, fin: 1.0, fout: 0, rise: 6 });
  overlays.push({ at: at + 1.1, dur: d - 1.1, html: '<div class="rule" style="left:0;top:0;width:100%"></div>', cls: 'cap', style: { left: (W / 2 - 60) + 'px', top: (cy + 70) + 'px', width: '120px', height: '1px' }, fin: .3, fout: 0, rise: 0, draw: true });
  overlays.push({ at: at + 1.6, dur: d - 1.6, html: 'Learn anything by rediscovering it.', cls: 't serif it', style: { top: (cy + 104) + 'px', fontSize: (tall ? 44 : 46) + 'px', color: 'var(--ink2)', padding: '0 60px' }, fin: 1.0, fout: 0, rise: 6 });
}

// shot lengths per format (seconds)
const YT = { hook: 4.3, s2: 5.0, s3: 8.0, s4: 7.0, s5: 6.0, s6: 7.0, s7: 7.0, mont: 1.45, proof: 4.2, end: 6.2 };
const LI = { hook: 4.0, s2: 4.0, s3: 7.0, s4: 6.5, s5: 4.8, s6: 6.0, s7: 6.5, mont: 1.3, proof: 3.8, end: 5.2 };
// montage boards: source time, framing (footage CSS px), slow drift dx
const MONT = [
  { src: 'run-3', in: 168, cx: 800, cy: 500, z: 1.35, dx: -25, label: 'Monty Hall' },
  { src: 'run-6', in: 118, cx: 760, cy: 500, z: 1.3, dx: 25, label: 'Where <i style="text-transform:none">e</i> comes from' },
  { src: 'run-7', in: 98, cx: 800, cy: 470, z: 1.55, dx: -20, label: 'A pendulum\u2019s period' },
  { src: 'run-8', in: 236, cx: 1060, cy: 560, z: 1.35, dx: 20, label: 'Linked-list cycle' },
  { src: 'flt', in: 236, cx: 1000, cy: 430, z: 1.15, dx: -20, label: 'Fermat\u2019s Last Theorem' },
];
const SCENES = { T, hook, proof, endcard,
  main(c) {
    const { foot, K, caption, label, tall } = c, L = tall ? LI : YT;
    let t = 0;
    hook(c, 0); t = L.hook;
    // 2. the problem lands
    foot('twosum', t, L.s2, 0.0, [K(0, 720, 470, 1.45), K(L.s2, 720, 480, 1.7)], { xin: .7 });
    caption(t + .7, L.s2 - .9, 'Bring any problem.'); t += L.s2;
    // 3. the learner writes brute force, runs it, checks it (2x)
    foot('twosum', t - .4, L.s3 + .4, 36.0 - .8, [K(0, 960, 660, 1.3), K(.4 + 2.6, 960, 660, 1.3), K(.4 + 3.8, 520, 600, 1.45), K(.4 + 6.8, 520, 600, 1.45), K(.4 + 7.6, 560, 600, 1.4)], { speed: 2 });
    caption(t + .3, L.s3 - .5, 'You write. You run it. You check it.', { top: true }); t += L.s3;
    // 4. the sorting detour and the red counterexample (2x)
    foot('twosum', t - .4, L.s4 + .4, 64.0 - .8, [K(0, 560, 380, 1.25), K(.4 + 4.9, 640, 400, 1.35), K(.4 + 6.4, 720, 410, 1.85)], { speed: 2 });
    caption(t + .3, L.s4 - .5, 'Wrong turns are part of the map.<br><span style="font-size:.62em;color:var(--ink2)" class="it">Red only means wrong.</span>'); t += L.s4;
    // 5. Flutter's margin
    foot('twosum', t - .4, L.s5 + .4, 80.0 - .4, [K(0, 1300, 330, 1.5), K(1.6, 1440, 250, 2.05), K(L.s5 + .4, 1450, 240, 2.15)]);
    caption(t + .3, L.s5 - .5, '<span class="it">Flutter asks. He never tells.</span>'); t += L.s5;
    // 6. the reframing, and the Visualizer draws it
    foot('twosum', t - .4, L.s6 + .4, 88.4 - .4, [K(0, 860, 800, 1.35), K(.4 + 2.7, 860, 800, 1.35), K(.4 + 4.0, 600, 760, 1.95), K(L.s6 + .4, 600, 770, 2.05)]);
    caption(t + .3, L.s6 - .5, 'The board draws your idea.'); t += L.s6;
    // 7. the question folds into a claim; Flutter: "That one is yours now."
    foot('twosum', t - .4, L.s7 + .4, 104.0 - .4, [K(0, 1000, 560, 1.4), K(.4 + 4.6, 1000, 600, 1.45), K(.4 + 5.8, 1050, 660, 1.85)]);
    caption(t + .3, L.s7 - .5, 'Your words. Your proof.'); t += L.s7;
    // 8. montage
    const m0 = t, md = L.mont;
    MONT.forEach((m, i) => { foot(m.src, t - (i ? .25 : .4), md + (i ? .25 : .4), m.in, [K(0, m.cx, m.cy, m.z), K(md + .4, m.cx + m.dx, m.cy, m.z * 1.06)], { xin: i ? .25 : .4, xout: .25 });
      label(t + .15, md - .2, m.label); t += md; });
    caption(m0 + .3, t - m0 - .4, 'From Monty Hall to Fermat.');
    proof(c, t, L.proof); t += L.proof;
    endcard(c, t, L.end); t += L.end;
    return t;
  },
  teaser(c) {
    const { foot, K, headline, H } = c;
    headline(0.1, 2.3, 'Most tutors give you the answer.', { top: H / 2 - 80, size: 66, fout: .4 });
    headline(1.0, 1.4, '<span class="it">This one won\u2019t.</span>', { top: H / 2 + 20, size: 66, fout: .4 });
    c.cues.push({ t: 1.0, type: 'whoosh', gain: 0.6 });
    foot('twosum', 2.3, 2.3, 75.0, [K(0, 720, 410, 1.6), K(2.3, 730, 420, 1.9)], { xin: .4, xout: .3 });
    c.cues.push({ t: 2.5, type: 'low', gain: 1 });
    foot('twosum', 4.4, 2.4, 107.4, [K(0, 1000, 650, 1.55), K(1.4, 980, 650, 1.6), K(2.4, 1150, 520, 1.35)], { xin: .3, xout: .5 });
    endcard(c, 6.6, 3.4);
    return 10.0;
  },
  music(fmt, dur) {
    if (fmt === 'teaser') return { pad: 1.0, open: 2.3, build: 4.4, quiet: 6.4, end: 6.7 };
    const L = fmt === 'li' ? LI : YT, a = L.hook + L.s2 + L.s3 + L.s4, b = a + L.s5 + L.s6 + L.s7, q = b + L.mont * 5;
    return { pad: 3.4, open: a, build: b, quiet: q, end: q + L.proof + 0.3 };
  },
};
if (typeof module !== 'undefined') module.exports = SCENES; else root.SCENES = SCENES;
})(typeof window !== 'undefined' ? window : globalThis);
