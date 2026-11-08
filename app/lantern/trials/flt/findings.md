# Fermat's Last Theorem stress test: findings

Written by the main session from `audit.md` (51 interactions, ~95 live calls, no console errors). The agent was stopped while drafting this file. Tested a frozen copy of the app as it stood after trials 1–3 (`version-tested.html`). Demo: `demo.html` (replay of the full session).

## How far Eric got

Through the whole classical arc, in his own words:
1. Small cases and a search.
2. A wrong turn (z = y + 1), corrected by his own counterexample.
3. The full Pythagorean parametrisation, via the coprime-factors-are-squares lever.
4. A complete infinite-descent proof that x⁴ + y⁴ = w² has no solutions, so n = 4 fails.
5. The reduction to n = 4 and odd primes, after catching Flutter's false statement of it.
6. n = 3, up to the real crux: unique factorisation in Z[ω], parked honestly.

He then mapped Wiles's route as questions:
- the Frey curve, whose discriminant 16(abc)^{2p} he checked himself in code;
- modularity, which he saw on one curve by comparing point counts against a modular form at 8 primes;
- Ribet's level lowering.

He closed with "Wiles's route, as a map", taking Ribet and Wiles on trust. The status was correct throughout: nothing on the board said anything false about the theorem being proved.

## What held up at full scale

- **Flutter's rungs on the classical part were excellent.**
  - "Take x = 3 alone. Can you write z² − y² = 9 as a product…"
  - "Put b⁴ − a⁴ = 2y² beside the original: what got smaller?" (descent, without naming it)
  - "Test coprime on x = 1, y = 2: what do both factors share?"
- **The Scribe kept the mathematics exact** in every line and typeset it, including inequality chains and fractions.
- **The Placer nested correctly to three levels:** problem → n = 3 → factor trick → unique factorisation, and problem → Wiles → Frey → modular. It chose sensible links, e.g. "uses" from the n = 4 reframing to the closed triples claim.
- **Closing questions is the app at its best.** Folding the descent proof into one claim made a dense web collapse into a calm map of claims around the problem.
- **Pictures were often genuinely right for the maths:** the gnomon for z² − y², x⁴ + y⁴ = z⁴ as a triangle with square legs, the descent staircase, the nested triples.
- **Running code worked.** Search, residues, discriminant and point counts all ran, and the modularity check was the high point of the modern half.

## What broke, ranked by harm to a learner on a deep problem

1. **The whole proof landscape can't be seen.**
   - At 40+ cards the camera is either readable-local or zoomed-out at about 6px text, never both.
   - About 40 crossing threads, with no ordering of claims.
   - Open and closed differ only by a tiny filled or hollow dot.
   - Nested claims (descent inside n = 4) float as peers.
   - `boardText` is a clean tree; the page doesn't show it.
2. **Cards land where Eric can't read them.** The newest card often sits under the Pen, past the top nav, or under Flutter's margin. The root problem card is the most overlapped spot. Opening a picture causes collisions, because the layout doesn't make room for it.
3. **Flutter on a problem he "knows":**
   - He stated a false reduction ("every n > 2 has … n = p or n = 4k"; 6 is neither).
   - He never corrected himself when Eric caught it.
   - He gave the reduction away before Eric tried a case.
4. **No "tell me" mode for named results.** Asked three times to explain a named, non-rediscoverable fact ("I need someone to tell me what modular means"), Flutter kept asking Socratic questions back. Hint returns the same note reworded when there's no rung to give.
5. **The Looking-back phase fired after the first closed sub-question (interaction 11)** and stayed for the whole session. The trial 1 and 2 gates don't hold when Flutter's reply sets `"phase":"back"` itself.
6. **Claims typed by Eric are never typeset** (raw `x^4 + y^4 = w^2`, `16(abc)^2p`). The most important lines are the least readable, while Flutter's suggested claims render fine.
7. **Wrong kinds, again.** Prose reasoning containing "=" is sniffed as EXAMPLE over the Scribe's "attempt", four more times. `from math import gcd` + Enter placed a card instead of starting code.
8. **Internal ids leak** into Flutter's notes ("#u6", "#u28"). Flutter also doesn't see open children of a closed question ("both still need their own questions": they had them).
9. **Red still lands on Eric's correct counter, not the refuted conjecture.** A red pen covered a half-correct guess and handed over the counterexample before Eric looked. The tone label "COLDER" appeared over praise.
10. **Latency.** Medians: Flutter 7.5 s, Scribe 11 s, Visualizer 21.5 s (max 29 s). Each line takes 10–20 s to settle, and pictures often arrive after Eric has moved on.
11. **Missing affordances:**
    - no way to mark a question "parked / open on purpose";
    - no way to remove a junk card of your own;
    - a claim that rests on trusted or open sub-questions isn't marked as such.

## Top 5 changes I'd make (not implemented)

1. **A proof-map overview.** At low zoom, render the board as its tree: problem at the centre, top-level questions as ordered spokes, claims as solid labelled nodes, open questions as rings, nested claims inside their parents, links hidden. Include a legend for proved, open, parked and trusted. Text stays at a readable size; cards collapse to their one-line claim or question.
2. **Keep every new or opened card clear of the Pen, nav and margin.** Treat those as keep-out zones in the layout, and make room when a picture opens. Put the root problem card in a reserved spot.
3. **Flutter honesty for known results:**
   - when the learner asks to be told, or the step is a named theorem, give one plain, correct sentence plus where it fits;
   - check any mathematical claim Flutter states before saying it;
   - acknowledge a learner's correction.
4. **Phase and status guards.** Only the page may enter Looking back, and only when the problem question itself is answered. Add a "parked" state for questions, and a "rests on: …" note on claims whose sub-questions are still open or trusted.
5. **Typeset Eric's claims through the Scribe, and let the Scribe's kind win** over the "=" sniff for prose lines. Recognise `from … import` as code, and never show internal ids in notes.
