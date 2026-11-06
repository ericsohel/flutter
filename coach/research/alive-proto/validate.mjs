// Throwaway validator for CHALK FIGURES v0. Usage: node validate.mjs results.json
// results.json: [{"case": "...", "tier": "...", "out": <figure object or string>}]
import fs from 'node:fs';

const isStr = v => typeof v === 'string' && v.length > 0;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const KINDS = ['none', 'states', 'line', 'tree', 'table', 'bars', 'cells', 'links', 'plot'];
const BANNED = ['x', 'y', 'cx', 'cy', 'width', 'height', 'color', 'colour', 'style', 'fill', 'stroke', 'pos', 'position', 'coords'];

function walkBanned(o, path, errs) {
  if (Array.isArray(o)) return o.forEach((v, i) => walkBanned(v, path + '[' + i + ']', errs));
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
    if (BANNED.includes(k)) errs.push('layout/style key "' + k + '" at ' + path);
    walkBanned(v, path + '.' + k, errs);
  }
}
function countTree(n, d = 1) {
  if (!n || typeof n !== 'object' || !isStr(String(n.label ?? ''))) return { n: 0, d, bad: true };
  let tot = 1, dep = d, bad = false;
  for (const c of n.children || []) { const r = countTree(c, d + 1); tot += r.n; dep = Math.max(dep, r.d); bad ||= r.bad; }
  return { n: tot, d: dep, bad };
}
function safeExpr(s) { return /^[0-9x+\-*/^().\s,a-z]*$/i.test(s) && !/[;{}=\[\]`'"]/.test(s); }

export function validate(f) {
  const e = [];
  if (!f || typeof f !== 'object') return ['not an object'];
  if (!KINDS.includes(f.kind)) return ['unknown kind ' + f.kind];
  if (!isStr(f.alt)) e.push('missing alt');
  if (f.caption && f.caption.split(/\s+/).length > 6) e.push('caption > 6 words');
  walkBanned(f, 'fig', e);
  const ids = new Set();
  switch (f.kind) {
    case 'states':
      if (!Array.isArray(f.nodes) || !f.nodes.length) { e.push('no nodes'); break; }
      if (f.nodes.length > 6) e.push('> 6 nodes');
      f.nodes.forEach(n => { if (!isStr(n.id)) e.push('node without id'); ids.add(n.id); });
      (f.edges || []).forEach(ed => { if (!ids.has(ed.from) || !ids.has(ed.to)) e.push('edge to unknown node ' + ed.from + '->' + ed.to); });
      if ((f.edges || []).length > 10) e.push('> 10 edges');
      break;
    case 'line':
      if (!isNum(f.min) || !isNum(f.max) || f.min >= f.max) { e.push('bad min/max'); break; }
      (f.marks || []).forEach(m => { if (!isNum(m.at) || m.at < f.min || m.at > f.max) e.push('mark off the line ' + m.at); });
      (f.spans || []).forEach(s => { if (!isNum(s.from) || !isNum(s.to)) e.push('bad span'); });
      if ((f.marks || []).length > 6) e.push('> 6 marks');
      break;
    case 'tree': {
      const r = countTree(f.root);
      if (r.bad) e.push('tree node without label');
      if (r.n > 15) e.push('> 15 tree nodes (' + r.n + ')');
      if (r.d > 4) e.push('depth > 4 (' + r.d + ')');
      break;
    }
    case 'table':
      if (!Array.isArray(f.cols) || !Array.isArray(f.rows)) { e.push('cols/rows missing'); break; }
      if (f.cols.length > 8 || f.rows.length > 8) e.push('> 8x8');
      f.rows.forEach((r, i) => { if (!Array.isArray(r) || r.length !== f.cols.length) e.push('row ' + i + ' width != cols'); else r.forEach(c => { if (String(c).length > 6) e.push('cell > 6 chars "' + c + '"'); }); });
      (f.lit || []).forEach(([r, c]) => { if (!(r < f.rows.length && c < f.cols.length)) e.push('lit cell out of range ' + r + ',' + c); });
      break;
    case 'bars':
      if (f.sim) {
        if (!isStr(f.sim.trial)) e.push('sim.trial missing');
        else { try { const v = new Function('return (' + f.sim.trial + ')')(); if (!isNum(v)) e.push('sim.trial returned ' + v); } catch (x) { e.push('sim.trial throws: ' + x.message); } }
        if (!Number.isInteger(f.sim.n) || f.sim.n < 1) e.push('sim.n not int');
      } else if (Array.isArray(f.bins)) {
        if (f.bins.length > 12) e.push('> 12 bins');
        f.bins.forEach(b => { if (!isNum(b.value)) e.push('bin value not number'); });
        const labels = new Set(f.bins.map(b => String(b.label)));
        (f.marks || []).forEach(m => { if (!labels.has(String(m.at))) e.push('mark at unknown bin ' + m.at); });
      } else e.push('bars needs bins or sim');
      break;
    case 'cells':
      if (!Array.isArray(f.items) || !f.items.length) { e.push('no items'); break; }
      if (f.items.length > 16) e.push('> 16 items');
      (f.pointers || []).forEach(p => { if (!Number.isInteger(p.at) || p.at < 0 || p.at > f.items.length) e.push('pointer ' + p.name + ' out of range ' + p.at); });
      (f.spans || []).forEach(s => { if (!(s.from >= 0 && s.to < f.items.length && s.from <= s.to)) e.push('span out of range'); });
      (f.steps || []).forEach((st, i) => Object.entries(st.pointers || {}).forEach(([k, v]) => { if (!Number.isInteger(v) || v < 0 || v > f.items.length) e.push('step ' + i + ' pointer ' + k + ' out of range ' + v); }));
      break;
    case 'links':
      if (!Array.isArray(f.nodes) || !f.nodes.length) { e.push('no nodes'); break; }
      if (f.nodes.length > 8) e.push('> 8 nodes');
      f.nodes.forEach(n => ids.add(n.id));
      (f.next || []).forEach(l => { if (!ids.has(l.from) || !(ids.has(l.to) || l.to === null || l.to === 'null')) e.push('link to unknown ' + l.to); });
      (f.vars || []).forEach(v => { if (!ids.has(v.to) && v.to !== null && v.to !== 'null') e.push('var to unknown ' + v.to); });
      break;
    case 'plot':
      if (!isStr(f.expr) || !safeExpr(f.expr)) e.push('expr unsafe or missing: ' + f.expr);
      if (!Array.isArray(f.domain) || f.domain.length !== 2 || !(f.domain[0] < f.domain[1])) e.push('bad domain');
      break;
  }
  if (f.steps) { if (!Array.isArray(f.steps)) e.push('steps not array'); else if (f.steps.length > 6) e.push('> 6 steps'); }
  return e;
}

if (process.argv[2]) {
  const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  let ok = 0;
  for (const r of rows) {
    let f = r.out;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch { console.log(`✗ ${r.tier} ${r.case}: not JSON`); continue; } }
    const errs = validate(f);
    if (!errs.length) ok++;
    console.log(`${errs.length ? '✗' : '✓'} ${r.tier.padEnd(8)} ${r.case.padEnd(26)} ${f?.kind ?? ''} ${errs.join('; ')}`);
  }
  console.log(`\n${ok}/${rows.length} valid`);
}
