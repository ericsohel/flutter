# Trial 4 findings: search in a rotated sorted array

Eric started from ordinary binary search. In 22 interactions he got to the full O(log n) algorithm, ran it, and stated it as his answer to the problem. Wrong turns on the way:
- find the rotation point by walking the array (he costed it himself at O(n));
- "flip the rule after rotation" (broken by target 5);
- "left half sorted and target < a[mid] → go left", which checks only one end (broken by target 0).

He found the key idea ("a[lo] ≤ a[mid] says which half is clean") after one hint. His code printed `[0, 1, 2, 3, 4, 5, 6, -1, -1]`. Evidence is in `audit.md` (calls #194–#359, filtered to this session).

## Ranked findings

### Correctness of guidance and of the board's structure

1. **Eric's work slides off-screen, under the margin or under the Pen. This is recurring (trials 1 and 3, and now 4), and here it hid the solution itself.** The camera (`fit()`) frames the selected question and its family and clamps only on that question. Nothing keeps the card he just wrote in view. Measured at the 1509x811 viewport:
   - newest counter u7 at top −50 px;
   - the claim of #u4 at −50..49, later −584;
   - rule u11 at 704..805, with its picture behind the Pen;
   - both code cards at x 1099..1467, under Flutter's margin (margin text printed over the code);
   - the final answer u15 at x 1490..1726, past the right edge.

   At step 8 only 4 of 8 cards were visible, and not the new one. Causes: the radial layout put the sub-question above the problem (so its chain grew upward), and #P's `split` shape packs its "for" side two per column, so each pair of ideas moves the column further right.
2. **Eric's final answer to the problem is filed as a guess, and there is no look-back.** `claim:` only closes an open question. On #P it silently becomes `observation` (line 793), and the Scribe made it `conjecture` ("Claim: at every step one half…"). Phase stayed "Building". Flutter's reply (#357) confirmed it ("Clean idea, $O(\log n)$ holds") but asked no look-back question, and the board never shows the problem as answered. This is Pólya's fourth step, missing at the end of a successful session. (Trial 1's `worked` gate and trial 2's `subclosed` path only run when a *question* closes.)
3. **The page's regex decides the kind, not the meaning.** `sniff()` treats any line starting with `return `/`for `/`while ` as code. "return the index of target or -1. e.g. …" turned the Pen into code mode (Enter added a newline), then became an `attempt` code card with "▶ run". There was no Scribe call at all. This mirrors the recurring finding that the Scribe can't set `attempt` for prose (trials 2 and 3). In this run the Scribe never proposed `attempt`, so I couldn't confirm that half directly.
4. **Red lands on correct ideas.**
   - u12 ("…wrong!! … need both ends: a[lo] ≤ target < a[mid] → left") is Eric's corrected, right rule. The whole card is red `counter` ink because the same line also refutes u11.
   - The red refutes curve from counter u7 runs across the text of observation u5 ("→ 7. Target 0. Normally 0 < 7" looks struck through).
   - Refuted cards themselves (u2, u6, u11) get no mark. In Pictures view, the dead "walk the array" plan looks as authoritative as the final cliff plot. (Trial 3 "Next" said the same.)
5. **Shape flips.** The Shape agent is asked twice per line (once before the Scribe's links arrive):
   - #256 `fan` "independent, no links", then #260 `chain`;
   - #269 `split` against [u6] (right), then #273 `chain` against [u7] (the counter itself). The later call wins, even when it is the worse one.

### Clarity

6. Flutter narrates instead of coaching after a requested drawing. #323: "Diagram shows the climb, the cliff at 7→0, and where lo, mid, hi sit." That replaced his pending rung ("Given that half, what check on the target tells you where to search?").
7. Flutter's memory of his own notes is garbled in the prompt: `"warmerWarmer: … Try it on [4,5,6,7,0,1,2][4,5,6,7,0"` (the tone label is glued on and the KaTeX MathML text is doubled), because `t.el.innerText` is used.
8. A few hints edge toward the answer: "aiming at the middle is the right lever", "What's true of the half holding 7?". Each is still a question; Eric still had to see *why*.
9. The Scribe over-wraps identifiers: `$\mathrm{lo}=0$`, `$a[\mathrm{mid}]$`. It renders fine but is heavier than Eric's "lo=0".
10. The butterfly glyph sits on card text (the problem's "in a", the observation's "lo = 0").

### Polish

11. Picture text is small at board zoom (≈7 px labels in the bar chart), and some labels collide ("0 is on the right" / "7 → 0 drop"; "target 3 -> -1" over a rule). Visualizer latency was 13–29 s per picture.
12. "Your own problem" left the Pen empty this time, because the click came before the demo typer reached the Pen. That doesn't show the bug is fixed; `bNew` still neither clears the Pen nor stops the typer.

### What worked

- Flutter's rungs were consistently excellent and honest: "How many steps is that walk?", "Now try target 5 with this same mid", "Run your rule on target 0, then target 5", "all nine answers match. Now try a tiny two-item array".
- The hint was one rung.
- He read an IndentationError correctly.
- The Scribe kept Eric's meaning every time and picked the right `refutes` targets (trial 3's fix holds).
- `draw` gave the structure without a reveal (trial 3's fix holds).
- Closing #u4 folded four ideas into Eric's claim, and Flutter gave the next rung (trial 2's fix holds).

## Top 2 to fix now

1. **The card you just wrote (or ran) stays in view, clear of the margin, the Pen and the edges (finding 1).** This is the most damaging finding and it recurs in trials 1, 3 and 4. It can be fixed surgically in `fit()`: after the existing framing, clamp the camera so that the newest card is inside the usable area. The usable area is left of the margin, above the Pen and below the top bar. The clamp holds for 25 s, or until Eric clicks a card. Running a card counts as "just touched". It doesn't change the layout model, so it can't undo earlier fixes.
2. **`claim:` on the problem is Eric's answer: it is shown as his answer, and Flutter judges it and leads the look-back by asking (finding 2).** This completes the trial 1 and trial 2 work on the end of a session (look back only when the problem is really answered; Flutter speaks at turning points). It also covers trial 3's "look-back asks rather than tells". The change is small: a new idea kind `answer` on #P, kept from being re-kinded or moved by the Scribe, and an `answered` event for Flutter.

Not chosen now:
- Finding 3 (prose filed as code; Scribe can't set `attempt`) is recurring, but my evidence confirms only the code-sniff half. It is next.
- Finding 4 (red on correct ideas; no mark on refuted ones) needs a design decision about how a refuted card looks.
