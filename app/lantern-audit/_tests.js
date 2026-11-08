// Browser probe suite for the Lantern audit build. Load into the page, then `await __T.run()`.
// Not part of the artifact. Each test returns true on pass.
window.__T = (() => {
  const L = () => window.LANTERN;
  const tests = [];
  const t = (name, fn, o = {}) => tests.push({ name, fn, ...o });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const txt = el => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
  async function fresh() { L().reset(); await sleep(60); }
  async function setupOdd() {
    await fresh();
    await L().place('Why is the sum of the first n odd numbers always a square?');
    const q1 = await L().place('What does it look like for small n?');
    const e1 = await L().place('1 = 1, 1 + 3 = 4, 1 + 3 + 5 = 9, 1 + 3 + 5 + 7 = 16');
    const q2 = await L().place('Why does adding 2n+1 to n^2 give (n+1)^2?');
    const c = await L().place('Maybe the next odd number 2n+1 is the L-shaped border that grows an n by n square into (n+1) by (n+1)');
    return { q1, e1, q2, c };
  }
  const thoughts = () => $$('.thought:not(.gone)').map(txt);
  const linksOf = () => L().links();
  const hasLink = (a, b, type, prop) => linksOf().some(l => l.a === a && l.b === b && l.t === type && (prop === undefined || !!l.prop === prop));

  // ---- Task 2: text
  t('classify_code_line', () => { const r = L().classify('total = 0'); return r.kind === 'attempt' && r.code === true; });
  t('classify_counter_with_question_mark', () => L().classify('But for n = 1 the border is a single dot, is that an L?').kind === 'counter');
  t('classify_i_think_is_conjecture', () => L().classify('I think the answer is $n^2$?').kind === 'conjecture');
  t('classify_string_example', () => L().classify('"abcabcbb" → "abc", length 3').kind === 'example');
  t('classify_check_prefix', () => L().classify('Check: $1 + 3 + 5 = 9 = 3^2$').kind === 'check');
  t('classify_idea_is_conjecture', () => L().classify('Idea: pair the numbers from the two ends, 1+7 and 3+5').kind === 'conjecture');
  t('classify_question', () => L().classify('What does it look like for small n?').kind === 'question');
  t('classify_example_equals', () => L().classify('For n = 5 the sum is 25, still a square').kind === 'example');
  t('classify_prose_two_lines_not_code', () => { const r = L().classify('first line of a plain observation\nsecond line of it'); return r.kind === 'observation' && !r.code; });
  t('classify_python_block', () => L().classify('def f(xs):\n    return sum(xs)').code === true);
  t('classify_reframing_with_question_mark', () => L().classify('It’s really asking, for each x: have I already seen target − x?').kind === 'reframing');
  t('fmt_caret_math', () => L().fmtLocal('x^2 + y^2 = r^2', 'observation').html.includes('<math'));
  t('fmt_prose_with_math_tail', () => { const h = L().fmtLocal('sum of first n odd numbers = n^2', 'observation').html; return h.includes('<math') && h.includes('sum of first'); });
  t('rich_dollar_digits_typeset', () => { const h = L().rich('The sums are $1, 4, 9, 16$: squares'); return h.includes('<math') && !h.includes('$1'); });
  t('rich_money_stays_literal', () => { const h = L().rich('it costs $5 and $7 more'); return h.includes('$5') && !h.includes('<math'); });
  t('fmt_semicolon_list', () => L().fmtLocal('cases: n = 1 gives 1; n = 2 gives 4; n = 3 gives 9', 'observation').html.includes('<li'));
  t('guard_rejects_changed_number', () => L().guard('n^2 = 25', 'n^2 = 26') === false);
  t('guard_allows_typo_fix', () => L().guard('teh sum is 25', 'the sum is 25') === true);
  t('guard_rejects_new_words', () => L().guard('the sum is 25', 'the sum is 25 because squares grow') === false);
  t('plain_label_has_no_latex', () => !L().plain('Why does adding $2n + 1$ to $n^2$?').includes('$'));

  // ---- Task 3: figures
  t('fig_zero_labels_drawn', () => (L().figSVG(L().arrFig(['0', '4'], {})).match(/>0</g) || []).length >= 2);
  t('fig_null_element_tolerated', () => typeof L().figSVG({ w: 50, h: 30, els: [null, { t: 'line', x1: 0, y1: 0, x2: 9, y2: 9 }] }) === 'string');
  t('fig_path_numbers_clamped', () => !L().figSVG({ w: 50, h: 30, els: [{ t: 'path', d: 'M0 0 L9999 9999' }] }).includes('9999'));
  t('strfig_cells', () => { const s = L().figSVG(L().strFig('abc', [0, 1])); return s.includes('>a<') && s.includes('>b<') && s.includes('>c<'); });
  t('autofig_string_example', () => !!L().autoFig('"abcabcbb" → "abc", length 3'));
  t('strokes_become_path_figure', () => L().strokesFig([[[0, 0], [10, 10], [20, 0]]]).els[0].t === 'path');
  t('leak_check_flags_new_number', () => L().leaks({ els: [{ t: 'text', s: '42' }] }, 'the board has 7 and 9') === true);
  t('leak_check_passes_board_number', () => L().leaks({ els: [{ t: 'text', s: '7' }] }, 'the board has 7') === false);

  // ---- Task 4: nodes
  t('unfold_restores_positions_no_column', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    for (let i = 0; i < 9; i++) await L().place('idea number ' + i + ' about the how', 'observation', q.id);
    await sleep(2500);
    L().closeQ(q.id, 'done'); await sleep(1200);
    L().unfold(q.id); await sleep(2500);
    const ns = L().nodes().filter(n => n.vis); const ys = ns.map(n => n.y);
    const h = Math.max(...ys) - Math.min(...ys);
    return h < 900 && ns.length === 11;
  });
  t('soft_delete_has_undo', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const n = await L().place('an idea', 'observation', q.id);
    L().removeNode(n.id); await sleep(50);
    const chip = $('#hint .undo'); if (n.vis || !chip) return false;
    chip.click(); await sleep(50); return n.vis === true;
  });
  t('reopen_closed_question', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const n = await L().place('an idea', 'observation', q.id);
    L().closeQ(q.id, 'claim here'); await sleep(1200); L().reopenQ(q.id); await sleep(50);
    return q.open === true && n.vis === true;
  });
  t('move_to_reparents', async () => {
    const { q1, q2, c } = await setupOdd(); L().moveTo(c.id, q1.id); await sleep(50);
    return c.parent === q1.id && hasLink(c.id, q1.id, 'serves') && !hasLink(c.id, q2.id, 'serves');
  });
  t('as_written_restores_raw', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const n = await L().place('x^2 + y^2 = r^2', 'observation', q.id);
    if (!n.el.querySelector('math')) return false; L().asWritten(n.id); return !n.el.querySelector('math') && n.el.innerText.includes('x^2');
  });
  t('signifiers_compose', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const q2 = await L().place('Why?');
    L().sig(q.id, '!', true); L().select(q.id); const a = txt(q.el.querySelector('.sig')); L().select(q2.id); const b = txt(q.el.querySelector('.sig'));
    return a.includes('!') && a.includes('*') && b.includes('!') && !b.includes('*');
  });
  t('pin_fixes_node', async () => { await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); L().pin(q.id, true); return q.fixed === true; });

  // ---- Task 5: physics and camera
  t('physics_freezes_when_settled', async () => { await fresh(); await L().place('P: a problem'); await L().place('How?'); await sleep(4500); return L().frozen() === true; });
  t('camera_keeps_user_zoom', async () => {
    await fresh(); await L().place('P: a problem'); await sleep(1500); const s0 = L().cam().ts;
    $('#stage').dispatchEvent(new WheelEvent('wheel', { deltaY: -600, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true, cancelable: true }));
    const s1 = L().cam().ts; L().fit(); await sleep(50); return s1 > s0 && Math.abs(L().cam().ts - s1) < 1e-6;
  });
  t('camera_scale_floor_with_many_cards', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    for (let i = 0; i < 20; i++) await L().place('a fairly long observation number ' + i + ' to fill the board with text', 'observation', q.id);
    await sleep(3000); L().select(q.id); await sleep(200); return L().cam().ts >= 0.6 - 1e-6;
  });

  // ---- Task 6: placement
  t('serve_by_content_when_problem_selected', async () => {
    const { q1 } = await setupOdd(); L().select('P'); const n = await L().place('For n = 5 the sum is 25, still a square');
    return n.parent === q1.id && !!$('#hint .undo');
  });
  t('suggest_when_other_question_selected', async () => {
    const { q1, q2 } = await setupOdd(); L().select(q2.id); const n = await L().place('For n = 5 the sum is 25, still a square');
    return n.parent === q2.id && L().props(n.id).some(p => p.text.includes('small'));
  });
  t('counter_refutes_across_questions_and_stays', async () => {
    const { q1, q2, c } = await setupOdd(); L().select(q1.id); const n = await L().place('wrong: the border has 2n+1 dots, not 2n');
    return n.kind === 'counter' && hasLink(n.id, c.id, 'refutes', false) && n.parent === q1.id;
  });
  t('uses_link_from_shared_numbers', async () => {
    const { q1, e1 } = await setupOdd(); L().select(q1.id); const n = await L().place('Using the sums 1, 4, 9, 16 from before: the differences are 3, 5, 7');
    return linksOf().some(l => l.a === n.id && l.b === e1.id && l.t === 'uses');
  });
  t('guard_blocks_fake_reply_text', async () => {
    const { q1 } = await setupOdd(); const n = await L().place('n^2 = 25 for n = 5', 'example', q1.id);
    L().applyPlace(n, { format: { text: 'n^2 = 26 for n = 5', changed: true } }); return n.text === 'n^2 = 25 for n = 5';
  });
  t('reply_reparent_is_a_suggestion_with_undo', async () => {
    const { q1, q2 } = await setupOdd(); const n = await L().place('n^2 = 25 for n = 5', 'example', q2.id);
    L().applyPlace(n, { serves: { q: '#' + q1.id, confidence: 0.9 } }); await sleep(50);
    if (n.parent !== q2.id || !L().props(n.id).some(p => p.do === 'reparent')) return false;
    L().acceptProp(n.id, 0); await sleep(50); if (n.parent !== q1.id) return false;
    const u = $('#hint .undo'); if (!u) return false; u.click(); await sleep(50); return n.parent === q2.id;
  });
  t('reply_latex_renders', async () => {
    const { q1 } = await setupOdd(); const n = await L().place('x squared plus y squared is r squared', 'observation', q1.id);
    L().applyPlace(n, { format: { latex: 'x^2 + y^2 = r^2', changed: true } }); return !!n.el.querySelector('math');
  });
  t('reply_low_confidence_link_is_suggestion_with_reason', async () => {
    const { q1, c } = await setupOdd(); const n = await L().place('the border again', 'observation', q1.id);
    L().applyPlace(n, { links: [{ to: '#' + c.id, rel: 'uses', confidence: 0.6, why: 'same border idea' }] }); await sleep(50);
    return !hasLink(n.id, c.id, 'uses') && L().props(n.id).some(p => p.rel === 'uses' && (p.why || '').includes('same border idea'));
  });
  t('claim_on_problem_closes_latest_open_question', async () => {
    const { q2 } = await setupOdd(); L().select('P'); await L().place('claim: it is the border'); return q2.open === false;
  });

  // ---- Task 7: coach
  t('thought_shows_because', async () => { await fresh(); await L().place('P: a problem'); L().think('P', 'a note', { tone: 'colder', because: 'three tries, none checked' }); return thoughts().some(s => s.includes('three tries')); });
  t('no_tone_without_because', async () => { await fresh(); await L().place('P: a problem'); L().think('P', 'a note', { tone: 'warmer' }); return !thoughts().some(s => /WARMER/i.test(s)); });
  t('hint_skips_satisfied_rung', async () => { const { q1 } = await setupOdd(); L().select(q1.id); return L().hintFor(q1.id).id !== 'specialization'; });
  t('hints_are_distinct', async () => {
    const { q1 } = await setupOdd(); L().select(q1.id); const seen = new Set();
    for (let i = 0; i < 3; i++) { $('#hintB').click(); await sleep(150); seen.add(thoughts().join('|')); } return seen.size === 3;
  });
  t('reframing_gets_no_warmer', async () => { const { q1 } = await setupOdd(); L().select(q1.id); await L().place("so it's really about how squares grow"); return !thoughts().some(s => /WARMER/i.test(s)); });
  t('all_closed_then_new_question_leaves_back', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); await L().place('claim: like this'); await sleep(1600);
    const a = L().phase(); await L().place('And why?'); return a === 'back' && L().phase() === 'exploring';
  });
  t('redpen_runs_test_and_shows_output', async () => {
    await fresh(); await L().place('P: two sum'); const q = await L().place('How do I find the pair?');
    const n = await L().place('def two_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        seen[x] = i\n        if target - x in seen:\n            return [seen[target - x], i]\n\nprint(two_sum([3, 3], 6))', 'attempt', q.id);
    await L().runCard(n, true); await L().redpen(n.id, { test: 'two_sum([3, 3], 6)', expect: 'two different indices' });
    return thoughts().some(s => s.includes('[0, 0]')) && !!$('.thought.red');
  }, { slow: true });

  // ---- Task 8: ink
  t('ink_strokes_become_pinned_diagram', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    L().ink.start(); L().ink.stroke([[100, 100], [140, 120], [180, 100]]); L().ink.stroke([[100, 140], [180, 140]]); const n = L().ink.done(); await sleep(50);
    return n && n.kind === 'diagram' && n.fixed === true && !!n.el.querySelector('svg path');
  });

  // ---- Task 9: code
  t('two_quick_runs_keep_their_outputs', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    const a = await L().place('print("A")', 'attempt', q.id); const b = await L().place('print("B")', 'attempt', q.id);
    const pa = L().runCard(a, true), pb = L().runCard(b, true); await pa; await pb;
    return a.out === 'A' && b.out === 'B';
  }, { slow: true });
  t('one_line_js_is_runnable', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const n = await L().place('console.log([1,2,3].length)', 'attempt', q.id);
    if (!n.el.querySelector('.run')) return false; await L().runCard(n, true); return n.out === '3';
  });

  // ---- Task 10: graph agent
  t('agent_suggests_refutes_for_unlinked_counter', async () => {
    const { q1, c } = await setupOdd(); const n = L().idea(null, q1.id, 'counter', 'wrong: the border has 2n+1 dots, not 2n'); await sleep(50);
    L().agentTick(); await sleep(100); return L().props(n.id).some(p => p.rel === 'refutes' && p.to === c.id);
  });
  t('agent_suggests_split_for_overloaded_question', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    for (let i = 0; i < 8; i++) await L().place('idea ' + i + ' about things', 'observation', q.id);
    L().agentTick(); await sleep(100); return L().props(q.id).some(p => p.do === 'split');
  });
  t('agent_suggests_fold_when_check_matches_output', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    const a = await L().place('print(6)', 'attempt', q.id); await L().runCard(a, true); await L().place('prints 6 ✓', 'check', q.id);
    L().agentTick(); await sleep(100); return L().props(q.id).some(p => p.do === 'fold');
  }, { slow: true });

  // ---- Review fixes and calm pass
  t('as_written_on_question_keeps_card', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('is x^2 + y^2 = r^2 always?');
    L().setText(q.id, 'is x^2 + y^2 = r^2 always?'); L().asWritten(q.id);
    return !!q.el.querySelector('.qt') && !!q.el.querySelector('.sub');
  });
  t('red_pen_rejects_foreign_calls', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?');
    const n = await L().place('def f(xs):\n    return sum(xs)\n\nprint(f([1]))', 'attempt', q.id);
    const a = await L().runTest(n, 'fetch("//x")'); const b = await L().runTest(n, 'g(1)'); const c = await L().runTest(n, 'f(1)),(len(');
    return a.err === 'not a runnable test' && b.err === 'not a runnable test' && c.err === 'not a runnable test';
  });
  t('guard_rejects_negation_and_operator_flip', () => L().guard('n^2 is 25', 'n^2 is not 25') === false && L().guard('x = 5', 'x \\neq 5', { latex: true }) === false && L().guard('x squared plus y squared is r squared', 'x^2 + y^2 = r^2', { latex: true }) === true);
  t('remove_question_hides_its_ideas', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const n = await L().place('an idea', 'observation', q.id);
    L().removeNode(q.id); await sleep(50); const hidden = !n.vis && !q.vis; $('#hint .undo').click(); await sleep(50); return hidden && n.vis && q.vis;
  });
  t('blank_claim_keeps_pen_text', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const r = await L().place('claim: '); return r === null && q.open === true && $('#pen').value.startsWith('claim:');
  });
  t('reparent_refuses_cycles_and_ideas', async () => {
    await fresh(); await L().place('P: a problem'); const q = await L().place('How?'); const sub = await L().place('And why?'); const n = await L().place('an idea', 'observation', sub.id);
    L().moveTo(q.id, sub.id); L().moveTo(n.id, sub.id); const c = L().propose({ do: 'reparent', id: sub.id, to: n.id });
    return q.parent === 'P' && c === null && sub.parent === q.id;
  });
  t('no_chips_or_whispers_on_the_board', async () => {
    const { q1 } = await setupOdd(); L().select(q1.id); await L().place('wrong: the border has 2n+1 dots, not 2n'); L().agentTick(); await sleep(100);
    return $$('.chip').length === 0 && $$('.whisper').length === 0;
  });
  t('one_thought_no_ghosts', async () => {
    await fresh(); await L().place('P: a problem'); L().think('P', 'one'); L().think('P', 'two'); await sleep(50);
    return $$('.thought.ghost').length === 0 && $$('.thought:not(.gone)').length === 1;
  });
  t('uses_lines_hidden_away_from_the_question', async () => {
    const { q1, e1 } = await setupOdd(); L().select(q1.id); const n = await L().place('Using the sums 1, 4, 9, 16 from before: the differences are 3, 5, 7');
    await sleep(100); const before = $$('#links path').length; L().select('P'); await sleep(100); const after = $$('#links path').length;
    return linksOf().some(l => l.a === n.id && l.t === 'uses') && before > after;
  });

  // ---- Task 12: pen state
  t('clear_all_resets_pen', async () => { $('#pen').value = 'half typed'; L().reset(); return $('#pen').value === '' && $('#kind').textContent === 'problem'; });

  async function run(o = {}) {
    const out = []; let pass = 0, fail = 0;
    for (const x of tests) {
      if (x.slow && !o.slow) continue; if (o.only && !x.name.includes(o.only)) continue;
      let ok = false, got = '';
      try { ok = await x.fn(); } catch (e) { got = String(e && e.message || e).slice(0, 120); }
      if (ok) pass++; else fail++;
      out.push((ok ? 'PASS ' : 'FAIL ') + x.name + (got ? ' :: ' + got : ''));
    }
    out.push('TOTAL pass ' + pass + ' fail ' + fail);
    return out;
  }
  return { run, tests };
})();
