# Trial 5 findings: climbing stairs (1 or 2 steps)

Eric went from small cases to the full solution in 20 interactions. The steps:
- counts 1, 2, 3;
- wrong turn 1: "just n ways?", broken by his own n=4 = 5;
- wrong turn 2: "$2^{n-1}$?", broken by his own check;
- grouping by first step (3 + 2);
- the reason ("first step 1 leaves n−1, first step 2 leaves n−2, never overlap");
- the claim (recurrence, Fibonacci);
- a recursive version, run;
- a call counter (1,664,079 calls at n=30);
- a hint, then `draw` of the call tree;
- a memo version (ways(100) instantly);
- the answer, then the look-back.

Evidence: `audit.md` (per-step entries) and `logs/calls.jsonl` lines 370–412.

## Is the graph liquid?

**Not yet: the shape followed the order I typed, not the ideas.**
- All 15 cards hang off #P as one wide fan (2,000 px by the end), plus one chain that grew *upward* (question u6 → reason u7), away from the evidence it came from.
- Nothing regrouped, merged or moved when understanding changed:
  - when "just n" was refuted, the fact went red to the left and the wrong guess stayed centre, in ink. The structure moved, but the meaning got inverted;
  - three versions of `ways` (slow, slow + counter, memo) sat as siblings with no "next version of" relation;
  - the answer folded nothing.
- **Relations the board couldn't show:**
  - "this question came out of that grouping": the Scribe's `opens #u5` was dropped;
  - "this code is that claim written out": u9 was not linked to u6;
  - "this code fixes that one": `corrects` is only drawn after a red pen;
  - "this guess refuted itself": u4 has no state;
  - "the n=4 list is the data the pattern rests on".
- **One concrete rigid moment:** step 7. I asked "why is ways(n) = ways(n-1) + ways(n-2)?". The card it came from (u5, the first-step grouping) stayed on #P, unlinked. The question floated alone 350 px above the problem, and everything I'd written slid under the Pen or off the bottom.
- The fix chosen below (refuted state) is the smallest step toward a liquid board. Refutation now changes the card's state and its side of the split, which is the "chain becomes a split once something is refuted" case.

## All findings, ranked

1. **Flutter put me in Looking back after the first sub-claim, and kept looking back while the problem was half-solved.** (Recurring: trial 1 #2, trial 3 #3, FLT #4.)
   - Closing u6 sent `subclosed`. Flutter replied with `phase:"back"` and "Your first-step split is the whole argument… Look back." (log #390).
   - From then on his notes pulled me toward wrapping up instead of the next discovery:
     - "Check it: how long does n=40 take?" (#391) and "Now time it at n=40" (#393) handed me the slowness step;
     - "Where else does that happen?" (#398) and "Where else does this shape appear?" (#405) were asked while my code still made 1.6 M calls.
   - The phase badge said "Looking back" for 11 interactions before I had an answer.
2. **The automatic picture answered Flutter's question before I could.** New.
   - Under my timing code, the Visualizer's lead picture showed the ways(4) call tree, with "ways(2) is called twice" and the caption "for n=4 the ways(2) call happens twice" (#396).
   - At the same moment Flutter asked "Which subproblems is it solving again and again?"
   - `askLead` uses `DRAW_RULES` ("draw the mechanism so it feels obvious") without trial 3's `DRAW_ASKED` no-result rule, and `leakFree` checks only digits.
   - It drew the same tree again under u11 (#399), so three near-identical trees ended up stacked.
3. **Refuted ideas carry no mark; red lands on the true fact.** (Recurring: trials 3, 4.)
   - "n=4: 1111, 112, 121, 211, 22. 5 not 4" was all red and on the left (against), while "So is it just n ways?" stayed white and central.
   - The self-refuted $2^{n-1}$ guess became "THE IDEA, AS IT STANDS" with the session's first picture, and in Pictures view it was the most prominent drawing.
4. **The Scribe's `attempt` is thrown away, and the regex decides code vs prose.** (Recurring: trials 2, 3, 4, FLT.)
   - The Scribe said `attempt` for the grouping (#382), the reason (#387) and `memo = {}` (#403); the page refused all three (`res.kind!=='attempt'`).
   - From the other side: `memo = {}` + Enter wasn't recognised as code, so the Pen placed it as a stray observation card in the middle of writing a function.
5. **Work slides out of view; the board grows in all directions.** (Recurring: trials 1, 3, 4, FLT.)
   - Questions are placed above the problem: u6 at y 122 with #P at 477, and its reason above that at −303.
   - By the end the problem was at x −986, the claim and proof off the top-left, and the answer at x 1839 after the look-back reframed.
   - Trial 4's `fresh` clamp keeps the newest card visible (it worked every time), but nothing keeps the problem or the claim in view.
6. **Pictures dropped or late.**
   - The first two Visualizer calls took 27 s and 30 s and were silently dropped by `askFig`'s 25 s race, so no picture appeared until step 6.
   - A text tidy changes the key, so the same card is drawn twice.
   - `draw` took 46.7 s.
   - Tree pictures render text at ~7 px.
7. **Flutter tells the next step instead of asking.**
   - "Now time it at n=40", "Which of those could you compute once and reuse?" (≈ the fix) and "the whole argument" (states the key idea).
   - Mostly caused by #1 (phase back).
8. **Claims not typeset.** u6's claim shows raw `ways(n) = ways(n-1) + ways(n-2)` while the question above it is typeset. Answers are typeset (trial 4). (Recurring: FLT.)
9. **Links the Scribe proposed are lost.** `opens #u5` on the new question (#385) never became a rel. Questions can't carry the link to the card they came from.
10. **The margin goes blank while Flutter thinks.** During 13–47 s waits it shows the empty-state text "He speaks when there is something worth saying.", which reads as "nothing to say".
11. **Two notes per reply hide the first.** "Colder: $2^{n-1}$ gives 4 at n=3…" was folded into "earlier notes" instantly by the second note (#380).
12. **Pen friction.**
    - The demo text was left in the Pen after "Your own problem" (fifth trial running).
    - Auto-indent plus typed spaces gives double-indented Python with no warning.
    - A look-back statement ending in "?" became a question card titled with my key-move statement.
13. **Small Scribe slips.** `$2+1 = 3$` reads as arithmetic. Internal ids leak into notes ("Write it as your claim on #P", re-test).

What worked well:
- Flutter's rungs early on: "Does n=4 keep it?", "What would you group by?", "After a first step of 1, how many steps remain?"
- The Placer's targets (u7 on u6, `refutes #u2`).
- Trial 3's no-reveal rule on `draw` ("calls: ?").
- Trial 4's answer card and fresh-card clamp.
- The run output feeding Flutter's notes.

## Top 2 to fix now

1. **Looking back waits for the learner's answer to the problem (finding 1).**
   - It's recurring and the highest-impact guidance error: it changed what Flutter said for half the session.
   - It's doable surgically: one gate in `closeQ`, one gate on `r.phase` in `respond()`, and a reworded `subclosed` prompt.
   - It builds on trial 4's `answer` card instead of undoing trials 1–2 (their gates stay; an answer is now also required).
2. **Refuted ideas are marked wrong; the counterexample stays ink (finding 3).**
   - It's recurring (trials 3, 4, and the coordinator's "red landing on correct ideas") and it's the clearest liquid failure.
   - It's one state derived from the existing `refutes` rel, so replay needs no change.
   - It keeps red meaning "wrong" and moves the split to the right side.

Not chosen, next in line: finding 2 (the Visualizer reveal). It's new this trial and very damaging. The fix is to give `askLead` the `DRAW_ASKED`-style rule plus Flutter's current note ("never draw the answer to his open question"), and to skip pictures for cards whose idea is the coach's pending question.
