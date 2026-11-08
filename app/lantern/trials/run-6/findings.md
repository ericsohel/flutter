# Trial 6 findings: where e comes from (compounding more and more often)

Eric went the whole way in 22 interactions:
- hand cases (2, 2.25, 2.441, 2.613) and the formula (1+1/n)^n;
- the wrong turn "it blows up to infinity";
- code for n up to 10⁹, run: it levels off at 2.71828, the guess refuted;
- the question "why is there a ceiling?";
- the harmonic-series doubt, then a hint;
- expanding (1+1/3)^3, then the k-th term → 1/k! (sub-question closed);
- Σ1/k! in code, agreeing to six digits;
- `draw` of 1/k! against 1/2^(k−1), then the bound k! ≥ 2^(k−1), so the sum is < 3 (question closed);
- the answer "tops out at 1 + 1 + 1/2! + … = e, $1 compounded continuously", then Looking back.

Flutter's rungs were excellent throughout, with one give-away (below).

## Is the graph liquid?

**Not enough.** The board reshaped twice in ways that followed my thinking:
- refuting the blow-up guess flipped #P into a `split` (what holds up | what broke), with the guess struck on its side;
- closing each question folded its branch into one claim.

Everything else was a radial tree placed by free angle.

The relations that mattered most had no geometry:
- the "why does it stop?" question grew out of the "levels off" curve;
- the run output is the evidence that refuted the guess (the red line went from my sentence, not from the numbers);
- the two code cards compute the same number two ways ((1+1/n)^n vs Σ1/k!);
- the 1/k! claim explains the curve's ceiling;
- the answer is built from the two claims.

The Scribe *named* most of these (`#u6 uses #u5`, `#u16 uses #u6, #u10`; 12 links recorded), but links only draw lines. They never move anything, so they became ~15 lines crossing the screen at 13 cards.

**Rigid example:** the question "But why does it stop? … why is there a ceiling?" (Scribe: `uses #u5`, "building on the leveling-off") was placed above-left of the problem at the fixed 300 px question radius. That pushed the curve it came from, the run output and the refuted guess off the bottom of the screen. From then on I could never see the question next to the thing it asks about. Trial 5 saw the same.

A second rigidity found while fixing it: when a shape reorders its cards, two cards that must swap places lock against each other (the collision pass won't let them pass). A card sat at y=501 with its slot at y=131, forever.

## All findings, ranked

1. **Questions are placed by free space, not by meaning** (board structure). Every question orbits its parent at a fixed radius, at whatever angle is free. The idea it grew from is ignored even when the Scribe names it, and its sub-question went the same way (#u8 from my reframing). The board can't show "this question is about that curve". Recurring (trial 5).
2. **Flutter gave away the convergence before the code ran** (guidance). Right after I placed `for n in [...]: print(n,(1+1/n)**n)` and before ▶ run, he said: "Nice: you tested (1+1/n)^n at real n. What do the printed values settle toward?" Nothing had printed; "settle toward" answers my open "blows up" guess. The board text gave no sign that the code was unrun. Recurring (trial 1: "every case you ran comes out right" for unrun code).
3. **Reordered cards deadlock** (board structure): slotted siblings that must swap places block each other forever, so a shape the agent chose never shows.
4. **Visualizer draws the wrong card and repeats itself**: the n=2 half-year picture appeared three times. It sat under the blow-up guess, under the code card (asked before it ran), and under the n-times formula, so in Pictures view the refuted guess and the code show the n=2 example. The good pictures (convergence curve, term bars, number-line gains) were excellent.
5. **The Pen still holds demo text** ("What exactly am I being asked for?"), the sixth trial running. My click put the caret mid-text, and select-all plus Delete only removed one character. My problem was born as "What exactly am I beinwhere does e come from? … asked for?" and Flutter coached on it. (I first thought the typer was still running; the corruption is leftover text plus caret position.)
6. **Money signs break `rich()`**:
   - caption "turn 1into2.25";
   - my answer "That's e: \1at100e$ dollars in a year". The Scribe wrote `\$1`, which `rich()` doesn't understand.
7. **Claims are never typeset** (`C(n,k)/n^k`, `1/k!` raw in both closed claims) while the cards they fold are. Recurring.
8. **Hairball and off-screen work at 13 cards**:
   - the problem card under the top bar;
   - the refuted card under the margin;
   - the code card cut at the margin;
   - one red refutes line crossing the whole viewport;
   - unfold scatters cards at random ±40 px into other branches.
9. **A worked computation ending in "?" becomes a question**: my (1+1/3)^3 expansion was trapped in a sub-question's title, and Flutter confirmed "Yes, the first two are always 1 and 1" for me.
10. **The margin blanks while Flutter thinks**: "He speaks when there is something worth saying." for 20–40 s after every line, as if he had nothing to say.
11. The Scribe's `attempt` was refused again (#453: prose computation said `attempt`, shown as example).
12. Missed rung: "compounded continuously" in my answer wasn't picked up (no e^x, (1+x/n)^n). Acceptable for look-back.
13. Stale console errors `ms is not defined at respond` from earlier ?live loads in this tab; not reproducible on the current file.

## Top 2 to fix now

1. **A question hangs from the idea it grew out of** (findings 1 and 3). The Scribe's link from a question to a sibling idea (or the local counter that opened it) becomes the question's origin. The question sits just beyond that card, outward from the card's own question. Its line goes to the card, its own ideas grow outward from there, and it yields to the cards around it. Cards travelling to new slots pass through each other instead of locking. Meaning stays with the agent; geometry follows it.
2. **Flutter knows when code hasn't run** (finding 2). The board text marks unrun code "(code, not run yet: nobody has seen its output)". The `placed` event for unrun code tells him never to say or hint what it prints, what its values approach, or whether it works, and at most to ask what I expect it to print. Pólya's "predict before you run" becomes the default move.

Not picked, though cheap: clearing the Pen in `bNew` (finding 5). I gave it the next slot. It's a one-liner and should be done next; it's been open for six trials.
