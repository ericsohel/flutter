# Lantern trials log

Baseline: `app/lantern/master/lantern-master.html` (the version before the trials). Each trial appends a block below.

Problems, in order:
1. Longest substring without repeating characters (algorithms)
2. Why 1 + 2 + … + n = n(n+1)/2 (proof)
3. The Monty Hall problem (probability)
4. Search in a rotated sorted array (binary search)
5. Ways to climb n stairs taking 1 or 2 steps (recursion, DP)
6. Where e comes from: compounding more and more often (limits)
7. Why a pendulum's period doesn't depend on its mass (physics)
8. Detect a cycle in a linked list with O(1) memory (pointers)
9. Expected number of coin flips to get two heads in a row (expectation)
10. Rediscover gradient descent to fit a line (optimisation)

---

## Trial 1: Longest substring without repeating characters

Eric reached the full O(n) solution in his own words (left/right ends, last index, `left = max(left, last[c]+1)`, `right-left+1`) in ~20 interactions; Flutter's rungs (cost of brute force → what repeats → `abba` hint → final `a` vs left end → failing test `'ab'`) were excellent.

Key findings:
1. Agents named the method first: "window" in 22/46 replies (Visualizer caption under the first example: "A window slides over pwwkew…"; Flutter notes, suggested claims, Shape tooltip) before Eric had the idea.
2. Closing the first, definitional question fired `allclosed` → phase `back` and "Look back…" with the problem unsolved; `back` stuck for the whole session.
3. `draw abba …` drew "bba": the draw regex `(me|a|an|the)?` has no word boundary; Flutter praised the wrong picture.
4. Flutter claimed "every case you ran comes out right" for code that had not been run.
5. Camera/layout hides work: code cards placed under the Pen or off-screen, camera snaps back after run, problem card and first claim slide under the margin; "Your own problem" leaves demo text in the Pen (problem got garbled).

Fixes: (1) `OWN_WORDS` rule in Flutter, suggested claims, Visualizer, draw and Shape prompts (after: 0/15 replies say "window"); (2) look back only when the problem was worked, else a `subclosed` event asks for one rung toward the problem.

Next: `\b` in the draw regex; tell Flutter an attempt hasn't run yet; clear the Pen in `bNew`; keep new cards clear of the Pen/margin and don't snap back after run; red on the refuted idea, not on the learner's counter.

---

## Trial 2: Why 1 + 2 + … + n = n(n+1)/2

Eric reached the proof twice in his own words in 20 interactions: pairing (column k of 1..n over n..1 adds to n+1, so 2S = n(n+1)) and staircase + flipped copy = n × (n+1) rectangle, after a wrong turn (average n/2 → n²/2) fixed by his own check and Flutter's "Check it at n=4".

Key findings:
1. Flutter silent at the turning points: `suggest_close` on `#P` dropped, replies without a note blank the margin, closing a sub-question while others are open made no call; one opener returned empty moves.
2. Closing the last question told Flutter "the problem is not solved yet" after two full proofs (trial 1's `worked` gate misses prose proofs).
3. Raw `$` everywhere: Scribe wraps lone numbers, `rich()`'s money guard won't render `$10$`; Flutter's key hint was unreadable; `keepsMeaning()` rejected the tidy of the proof line (digits changed by `\dots`).
4. Scribe can't set kind `attempt`: wrong guess and proof both shown as "observation".
5. Pictures: pairing tables excellent; but dark-theme `hl` invisible (two staircases look like one grid), general case drawn as n=4, captions answer Flutter's question, 15–29 s latency; Pictures view did nothing.

Fixes: (1) Flutter speaks at turning points: `closed` event for sub-closes, `subclosed` lets Flutter judge if the problem is answered (→ back), `closable()` retargets `suggest_close`, no-note fallback, opener asks for one note; (2) maths reads as maths: `rich()` renders `$number$` lists, Scribe leaves lone numbers plain and adds no digits, Pen chip uses `plain()`.

Next: let prose lines be `attempt` (and count them in `worked`); stop the demo typer and clear the Pen in `bNew` (twice now); a middle hint rung before the reveal; tidy/typeset claims; visible fill for `hl` cells in dark theme and captions that don't answer the coach; keep the problem on screen as the chain grows (questions below parents, lead lines around text).

---

## Trial 3: The Monty Hall problem

Eric started at "2 doors left, so it's 50/50" and held it through his first case count ("2 lose outcomes vs 2 win outcomes. Still 50/50"). In 21 interactions he reached switch = 2/3 and the reason, in his own words. The steps were: Flutter's "Are all four outcomes equally likely?", a 10,000-game simulation (3327 / 6673), "Does that match your 50/50?", a hint on branch weights, "the host's coin splits my 1/3 into 1/6 + 1/6", "which worlds vanish?", "host never opens the car… switching = betting my first pick was wrong", and then 100 doors.

Key findings:
1. `draw a tree…` printed the answer: "stay 1/6 … switch 1/3" and "Switch wins 2 of 3". `drawDiagram` had neither the board nor any no-reveal rule.
2. Red went on the right idea. "my 50/50 was wrong…" (sniffed `counter` because of "wrong") and "but why??" (because of "but") auto-refuted the correct simulation, and the Shape agent put it on the "against" side. The Scribe's correct `refutes #u1` was dropped because the line wasn't a `counter`, so the 50/50 card never got a mark.
3. Look-back: Flutter *stated* "Key idea: count outcomes by where the car is". Twice he also asked Eric to check what Eric had just written ("matches the sim", "99/100").
4. The Scribe's `attempt` was ignored three more times (prose shows as "observation"/"example"). The Pen kept the demo text ("What exactly am") for the third trial running.
5. Pictures: drawing Eric's wrong count as four equal cells made the hidden assumption visible, and the later weight bar and 100-doors bar were correct. But in Pictures view the wrong beliefs look authoritative. Layout: a question placed above the problem, cards off the left edge and under the Pen. Draw latency was 67 s.

Fixes: (1) a requested drawing gets the board plus `DRAW_ASKED`: draw the structure, put "?" for any number or result not on the board, and the caption never states a result (re-test: "chance per path: ?"); (2) red only means wrong: live, no guessed `refutes`, the Scribe names the refuted idea from any line kind, and a guessed counter that is really a question becomes an observation (re-test: `refutes u1` (the 50/50), Shape against []).

Next: let the Scribe set `attempt` for prose; clear the Pen and stop the demo typer in `bNew`; look-back asks "what was key?" rather than telling, and Flutter reads the last line before asking for a check; mark refuted cards themselves (not only the link) so Pictures view shows what was retired; place new questions below or beside their parent and keep cards clear of the Pen and the left edge.

## Stress test (not a numbered trial): Fermat's Last Theorem, 51 interactions, audit only

Eric covered the classical arc and mapped Wiles's route (see `flt/findings.md`, `flt/demo.html`). The status stayed correct throughout. Findings most relevant to later trials:
1. At 40+ cards the landscape can't be seen: either readable-local or a 6px hairball; nested claims float as peers.
2. New and opened cards land under the Pen, nav or margin; opening a picture collides with neighbours; the root card is the most overlapped spot.
3. Flutter stated a false reduction, never corrected himself, and has no "tell me" mode for named results.
4. Flutter's reply can set `phase: back` after the first sub-close, which bypasses the trial 1–2 gates.
5. Eric's typed claims are never typeset; the "=" sniff beats the Scribe's kind; `from x import y` isn't recognised as code; internal ids (#u6) leak into notes.

---

## Trial 4: Search in a rotated sorted array

Eric started from ordinary binary search. In 22 interactions he reached the full O(log n) algorithm, ran it (`[0, 1, 2, 3, 4, 5, 6, -1, -1]`), and stated it as his answer. Wrong turns on the way:
- walk the array to find the drop (he costed it himself at O(n));
- "flip the rule after rotation" (broken by target 5);
- "left half sorted and target < a[mid] → left", which checks one end only (broken by target 0).

One hint ("which half is still in ascending order?") led to "a[lo] ≤ a[mid] says which half is clean". Flutter's rungs were excellent throughout. The Scribe kept Eric's meaning and picked the right `refutes` targets every time (trial 3's fix holds), and `draw` gave structure only.

Key findings:
1. His work slid out of view (recurring, trials 1, 3, 4). `fit()` framed only the selected question: newest counter at −50 px, code cards under the margin (x 1099..1467 at 1509 px), the final answer past the right edge (x 1490..1726). The sub-question grew above the problem, and #P's split column marches right.
2. His final answer was filed as a guess: `claim:` on the problem became observation → `conjecture`, the phase stayed Building, and there was no look-back.
3. The regex decides the kind: "return the index of target or -1…" became a code `attempt` card with ▶ run and no Scribe call (prose starting with return/for/while). This mirrors the recurring "the Scribe can't set `attempt`".
4. Red lands on right ideas: the corrected rule (a[lo] ≤ target < a[mid]) is red because the same line refutes the old rule; a red refutes curve crosses a correct card's text; refuted cards get no mark (in Pictures view the dead O(n) plan looks authoritative).
5. Shape is asked twice per line and the later call wins even when worse (`split` against [u6] → `chain` against [u7]). Flutter narrates a requested drawing instead of coaching, and his memory of his own notes is garbled (`warmerWarmer…[4,5,6,7,0,1,2][4,5,6,7,0`).

Fixes:
1. The card you just wrote (or ran) stays in view: `fit()` clamps the camera so the `fresh` card sits left of the margin, above the Pen and below the top bar, until a newer card arrives or you click a card. Re-test: the answer is at x 958..1163 40 s later (margin at 1199); before, it was at 1490..1726.
2. `claim:` on the problem places an `answer` card (● ANSWER) that the Scribe can't re-kind or move. An `answered` event lets Flutter judge it and, if it really answers the problem, set Looking back and ask one look-back question. Re-test: phase back, "All nine cases match, and each step still halves. Now, what was the key move?"

Next:
- Kind by meaning, not regex: code only when it parses as code, and let the Scribe set `attempt` for prose.
- A line that refutes and corrects becomes `corrects` (ink) plus a mark on the refuted card, not a red counter.
- Restore `uid` after `replay()` (ids collide when you continue a replayed board).
- Ask Shape once, after the Scribe's links.
- Use `plain()` text for Flutter's "already said".
- Clear the Pen and stop the demo typer in `bNew` (still open).

---

## Trial 5: Ways to climb n stairs taking 1 or 2 steps

In 20 interactions Eric went from counts 1, 2, 3 through two wrong turns, both broken by his own checks: "just n?" (n=4 gives 5) and "$2^{n-1}$?". Then:
- grouping by first step (3 + 2);
- the reason in his words (first step 1 leaves n−1, first step 2 leaves n−2, no overlap);
- the claim (recurrence, Fibonacci);
- recursive code, run;
- a call counter (1.66 M calls at n=30);
- a hint, then `draw` of the call tree;
- a memo version (ways(100) instantly);
- the answer, then the look-back.

Key findings:
1. Flutter set Looking back after the first sub-claim (`subclosed` → `phase:"back"`). For 11 interactions he asked look-back questions and handed over next steps ("Now time it at n=40") while the code was still exponential. Recurring: trial 1, trial 3, FLT.
2. The automatic lead picture answered Flutter's question: a call tree "ways(2) is called twice" appeared under the timing code as he asked "Which subproblems is it solving again and again?". `askLead` lacks the `DRAW_ASKED` rule, and the same tree was drawn three times.
3. Refuted ideas had no mark and red sat on the true fact: the n=4 count was all red on the "against" side, while the dead "just n" guess stayed ink. The self-refuted $2^{n-1}$ guess became "the idea, as it stands" and dominated Pictures view.
4. Kind by regex, still: the Scribe's `attempt` was refused three times, and `memo = {}` + Enter placed a stray observation card mid-function.
5. Not liquid: a 2,000 px flat fan off #P plus an upward chain. Questions are placed above the problem and away from the card they came from (`opens` dropped). Three versions of `ways` are unrelated siblings, and the answer folds nothing.

Fixes:
1. Looking back waits for an `answer` on #P: a gate in `closeQ` and on Flutter's `phase:"back"`, and `subclosed` now invites `claim:` on the problem. Re-test: phase Exploring and "Write it as your claim…"; then the answer gave Looking back plus one look-back question.
2. `refutes` marks its target refuted (red strike, "· refuted", dimmed picture, out of lead/Visualizer, "(refuted)" in prompts). The counter's text is ink, and split sides are corrected. Re-test: "△ CONJECTURE · REFUTED" struck through, and the n=4 count in ink among the examples.

Next:
- The Visualizer's no-reveal rule for automatic pictures: `DRAW_ASKED` plus Flutter's open question in `askLead`; no duplicate trees; raise or remove the 25 s drop.
- Let the Scribe set `attempt` for prose, and recognise assignments (`x = …`) as code in the Pen.
- Keep `opens` links on questions, and place a new question beside the card it came from, below #P.
- Link a new code version to the old one (`corrects`/next version) without needing a red pen.
- Mark self-refuted guesses (Scribe: "refutes itself").
- Typeset claims; keep the "Flutter is thinking" state in the margin; clear the Pen in `bNew` (still open).

---

## Trial 6: Where e comes from (compounding more and more often)

In 22 interactions Eric went the whole way:
- hand cases (2, 2.25, 2.441, 2.613), then the formula (1+1/n)^n;
- wrong turn "it blows up to infinity";
- code to n=10⁹, ▶ run: it levels off at 2.71828, the guess refuted;
- "why is there a ceiling?", the harmonic-series doubt, a hint;
- expanding (1+1/3)^3, then the k-th term → 1/k! (claim);
- Σ1/k! in code (agrees to six digits), `draw` of 1/k! against 1/2^(k−1);
- the bound k! ≥ 2^(k−1), so the sum is < 3 (claim);
- the answer (tops out at 1 + 1 + 1/2! + … = e, continuous compounding), then Looking back.

Flutter's rungs were excellent, with one give-away.

Key findings:
1. Not liquid: questions are placed by free angle at a fixed radius, not by the card they grew from. "Why is there a ceiling?" (Scribe: `uses #u5`) landed above the problem and pushed its curve off-screen. 12 recorded links only drew ~15 crossing lines. A shape reorder deadlocked two cards.
2. Flutter, before the code ran: "What do the printed values settle toward?" Nothing had printed, and it answered the open blow-up guess. Recurring (trial 1).
3. The Visualizer drew the n=2 example three times: under the blow-up guess, under unrun code, and under the formula. So Pictures view shows the refuted guess and the code as n=2 bars. The convergence curve itself was excellent.
4. The Pen kept the demo text for the sixth time. A click mid-text plus Delete made the problem "What exactly am I beinwhere does e come from? … asked for?"
5. `\$` money breaks `rich()` ("That's e: \1at100e$ dollars", "turn 1into2.25"). Claims are still untyped (raw `C(n,k)/n^k`). At 13 cards: a hairball, the problem under the top bar, unfold scatters cards at random.

Fixes:
1. A question hangs from the idea it grew out of: `from`, `anchorOf`, `hangAt`, `growFrom`, a replayed `from` op. Its line and shape go from that card, and reordering cards pass each other. Re-test live: the question sits right under the "levels off" card and its curve, and both siblings reach their slots.
2. Flutter knows when code hasn't run: "(code, not run yet…)" in the board text, plus a no-hint rule on `placed`. Re-test: "Before you run it: what do you expect each line to print?"

Next:
- Clear the Pen in `bNew` (one line; six trials).
- Teach `rich()` and the Scribe `\$`.
- Visualizer: draw the card asked for, no duplicate pictures, redraw code after it runs.
- Typeset claims.
- Link the answer to the claims it uses.
- Unfold in the branch's shape, not at random.
- Restore `uid` after `replay()` (ids collide when you continue a replayed board; seen again here).

## Between trials 6 and 7 (main session)

Fixed the six-times-recurring Pen leftover: "Your own problem" now clears the Pen (`pen.value=''; kindManual=null` in the `bNew` handler). Verified: the demo's half-typed "nums = [2,7,11,15], target …" is gone after the click. Don't spend a trial slot on it.

## During trial 7 (main session): layout regression + diagram tidy

The user saw cards overlapping, branches running away to ~55,000 px, and a card shaking. All three came from trial 6's layout change. Fixed in `lantern.html`:
- **Runaway:** a card never pushes its own question, or a question hung from it (`own()`). A question hung on a card had been pushed by its own ideas, which brought the drift loop back. A guard also resets any node that goes non-finite or past ±8000.
- **Overlap:** removed the "travelling cards pass through each other" exception (`moving()`). Blocked cards never arrived, so they overlapped forever.
- **Shaking:** a card pushed apart loses half its velocity, and cards are drawn at smoothed positions (`n.rx/ry`, 0.25 per frame).
- **Diagrams:**
  - Claude's FIG prompt now has layout rules: ≤6 short labels in clear space, formulas in the caption, a 10px margin.
  - `tidyLabels()` moves labels off other labels, lines, arrows and circles, and keeps them inside the figure.
  - Cards sit on paper, so link lines pass behind them.

Verified by replaying trial 7's exact session (`regress/run7-partial.json`): max |coord| 1190 (was 55,210), 0 overlaps, 0 px/frame of motion once settled, no console errors. The Two Sum demo is clean (18 cards, 0 overlaps).

---

## Trial 7: Why a pendulum's period doesn't depend on the bob's mass

In 21 interactions Eric reached the answer in his own words: "Mass cancels. A heavier bob gets pulled harder ($mg$), but it's exactly as much harder to speed up ($ma$)… like the units said". It became an answer card, and Looking back followed. The path:
- wrong turn "heavier → faster";
- units (only $m$ has kg, so $T \propto \sqrt{L/g}$);
- a buggy sim (`a = F/L`, period ∝ 1/√m), broken by his own "0.2 s is nonsense";
- `F = ma`, then the fixed sim (2.011 s for every mass);
- "same m both sides";
- a force diagram via `draw` (correct vectors: T along the string, mg sin θ tangent);
- a hint on small angles;
- a big-swing conjecture.

Key findings:
1. Layout regression (handled by the main session during this trial): from interaction 14 cards overlapped; from 16 the #u6 branch ran away to (−65,800, −102,500), pushed by its own ideas.
2. Automatic pictures gave the answer away twice: "fights back: m (kg)" under a list of variables, and "m cancels" beside Flutter's "which m's…?". `askLead` didn't know what was open.
3. Shape put the correct, run code on the "against" side ("Attempt u8 failed"): it never saw run output, and nothing checked `against`.
4. Flutter red-penned the correct line `F = m*g*math.sin(th)` (the bug was `a = F/L`). The red underline can't be retracted after "That force is right". Suggest-close claims and "inertia" were Flutter's words, not Eric's.
5. Recurring: the Scribe's `attempt` refused (units argument shown as an observation); sub-question claims not typeset; metres typeset as italic *m* next to mass *m*; `plain()` drops `\sin`; code cards' outputs hidden in Pictures view; Shape flips chain/fan/split on every line because the Scribe never links siblings.

Fixes:
1. Automatic pictures never answer what is still open: `stillOpen()` gives `askLead` the open questions, Flutter's latest note and a no-reveal rule. Re-test: the variable list's picture says "T = ?"; the code's picture shows "m=1 → ?…".
2. Shape sees run output, and the failed side is for failed cards only: an `against` id must be refuted, struck, red-penned or a counter on the board, and a split with nothing failed becomes chain. Re-test: a forced split against [u4] (correct code) was recorded as chain, against [].

Next:
- Red pen: a way to retract (Flutter's "that force is right" should lift the underline), and give Flutter the full code so he marks the wrong line.
- Let the Scribe set `attempt` for prose (seven trials).
- Typeset claims on sub-questions; units upright (`\mathrm{m}`).
- Link code versions (v2 corrects v1), and let the Scribe link siblings so Shape stops flipping.
- Show run output in Pictures view.
- Invite `claim:` on the problem after a sub-claim that answers it, instead of a side road.

## Before trial 8 (main session): calm board

The user decided the board must be still. It moves only when its meaning changes, with one smooth glide and no bounce or snap. Implemented: no physics runs between changes. When the board's structure or a card's size changes (`sigOf()`), `solve()` runs the same forces to rest offscreen. Then only cards whose place changed glide there once (`glide()`, ease-out cubic, 550 ms, no overshoot). Nudges under 6 px are ignored, new cards appear at their place, and lines, the leader and Flutter follow the drawn positions.

Verified:
- Two Sum: 0 px idle motion, 0 overlaps. Adding a card moved only that question's sibling ideas, re-flowing its shape.
- Trial 7 replay: 0 px idle motion, 0 overlaps, max |coord| 1190, no errors.

Do NOT reintroduce continuous physics or per-frame springs.

---

## Trial 8: Detect a cycle in a linked list with O(1) memory

In 22 interactions Eric reached the full answer in his own words, including where the cycle starts. He went:
- visited set; he noticed the O(n) memory himself, since Flutter never raised it;
- marking nodes, then counting to n, each refuted by Eric himself;
- a hint, then slow/fast and "lapping on a track";
- a 5-step `draw`, then "the gap shrinks by exactly 1, so it can't skip 0" (claim);
- where does it start? He traced his old list (2 = 2), then the general proof: k is a multiple of L, so a steps from the meeting point = a steps from the head;
- code, ▶ run (False/True), then the answer.

Flutter's look-back was lost: the bridge was saturated and his reply came 465 s late.

Key findings:
1. Layout said false things. The question hung from a chain card took the next chain slot, which pushed the set attempt across the problem; it sat clipped at the top for 15 interactions. A split kept the refuted card on the holding side: the cards had to swap and `solve()` can't pass them. The harness found the same in runs 1, 3, 4, 6, 8 (130 per-op errors).
2. The Scribe's `attempt` was refused 7 more times (eighth trial running). `from x import y` + Enter placed a stray card, which got the lead picture and Flutter's note.
3. Flutter named the method: the hint said "track only two pointers… how fast?", the next note "fast gains one step per turn", and the re-test's opener "how the two pointers move?". `OWN_WORDS` doesn't cover Flutter's notes and hints.
4. 5 of 9 automatic pictures were dropped by the 25 s race in `askFig`, including the two best: one loop with slow/fast/gap, and head–a–start–meet showing the equal legs. Pictures view was mostly bullets.
5. Flutter echoed instead of coaching. Tones were inverted: "Warmer" on the wrong marking idea, "Colder" on Eric's correct refutation. Shape was asked before the Scribe's links, so the last reply won (split → fan). The `draw` was correct but five 28 px thumbnails.

Fixes:
1. Cards reach their shape's places (`solve()` seeds from slots and hang points; one glide as before). A question grown from a chain/split card branches sideways (`hangAt`). Another question steps aside for an overlapping shape card unless it is fixed, the card's own, or its ancestor (`yields`, `upOf`). Verified:
   - `run-8/layout-check.js` on all nine sessions: 130 wrong-side errors → 0, 0 overlaps, max coordinate 1913;
   - live: the memory question sits beside the set attempt, and after the same Shape race the counter and the refuted card are on the right sides;
   - Two Sum clean.
2. Kind by meaning: the Scribe may set `attempt` for prose. One `CODE_START` regex (`from x import`, `class X:`, `@decorator`) is shared by the Pen, `isCode` and `idea`. Live: "→ ATTEMPT" on the set method; the import line + Enter gives a new line, no card.

Next:
- Put `OWN_WORDS` and a "don't state the key fact" rule into Flutter's notes and hints.
- Raise or remove the 25 s picture race (keep a late picture if its card still exists).
- Ask Shape once, after the Scribe's links.
- Fix Flutter's tone: warmer/colder means closer to the goal, never "you refuted something".
- Typeset sub-claims.
- Render `code` in `rich()`.
- One big loop for pointer drawings.
- Accept a late `answered` reply (phase back).
- Clear space under the Pen (pictures bleed through).

## After trial 8 (main session): end of trials

Trials 9 and 10 were not run; the user ended the trials after trial 8. Final changes:
- **Wide before tall.** A question's ideas grow sideways in rows sized to the screen (2–4 across), and the side is sticky. New questions prefer left and right. 8 ideas at 1440 px: 3 balanced rows, all readable.
- **Undo / redo (⌘Z / ⇧⌘Z, Ctrl on other systems).** Each user action is a step. The board is rebuilt instantly from the recording via `applyOp`, code output is restored from `out` ops, and in-flight replies are dropped. The demo and replays are now recorded too. Verified: two undos and two redos restore the exact boards, with no errors.
- **The Visualizer only draws ideas** (`worthDrawing`): no imports or setup lines and no bare facts; Claude may reply `{"skip":true}`.
