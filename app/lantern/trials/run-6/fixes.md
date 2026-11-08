# Trial 6 fixes

Both fixes are in `app/lantern/lantern.html` (snapshot: `trials/run-6/version-after.html`; tested version: `version-tested.html`). The recorder, `replay()`, the `?live` hook and `window.LANTERN` are unchanged, except for one new recorded op, `from`, which `replay()` handles.

## 1. A question hangs from the idea it grew out of (liquidity)

**Problem.** Every question orbited its parent at a fixed radius, at whatever angle `freeAngle` found free. The Scribe named the card a question grew from (`#u6 uses #u5`: "Asks why growth stops, building on the leveling-off"), but links only draw lines. So "why is there a ceiling?" landed above-left of the problem, and the convergence curve it asks about went off the bottom of the screen.

**Change.**
- `anchorOf(n)`: a question's anchor is its origin card (`n.from`) when that card is visible; otherwise it is its parent, as before.
- `growFrom(q, fid)`: sets the origin only if the card is an idea serving the same question. It records `{op:'from'}`, moves the question at once to `hangAt(q, card)` (just beyond the card, outward from the card's own question), and drops the now-redundant `uses`/`opens` line between them.
- Who sets the origin:
  - the Scribe: the first `uses`/`opens` link from a question line to such a card. The prompt now also says: "If the line is a question, link "uses" to the idea it grows out of, if there is one."
  - the local rule: a counter that opened a question. This replaces the red dashed `opens` line, so red stays for wrong.
- Physics: a hung question springs to `hangAt`. It yields to the cards around it (`hung()` in both the repulsion and the overlap passes).
- Shape: `slots()` and `idea()` orient the question's own shape outward from its anchor.
- Drawing: the question's `sub` line and its open stub go to the anchor.
- Found while testing: two slotted cards swapping places in a reorder locked against each other (a card at y=501 with its slot at y=131). Now `moving(a,b)` lets cards more than 40 px from their slots pass through each other.
- `replay()`: `case'from'`.

**Verified.**
- Live (`?live`): problem, the example "n times a year: 2, 2.25, 2.44, 2.61", then "with n = a million it's 2.71828. it levels off around 2.718", then "why does it level off instead of growing forever?".
  - The Scribe linked `uses u2`, which recorded `{op:'from', q:'u3', from:'u2'}`.
  - Before the deadlock fix, the stack was frozen mid-swap and the question overlapped the example. After it, replaying the same recording (`retest-session2.json`): u1 and u2 sit at their slots (y 131, 341), and the question sits directly under the levels-off card and its curve (y 566; the card ends at 493).
  - Two ideas typed on the question grow below it (y 678).
- Counter path (`retest-session.json`): the question hangs under "Huh, it levels off around 2.718, so my blows up guess is wrong" at (362, 798), below the counter at (271, 598). Before, it sat at (−166, −120), above the problem.
- Before/after in this session: the question was at the top-left, with the stack under the Pen. After, the question sits under its card in the stack.

## 2. Flutter knows when code hasn't run (guidance)

**Problem.** Right after a code card was placed and before ▶ run, Flutter said "Nice: you tested (1+1/n)^n at real n. What do the printed values settle toward?" Nothing had printed, and "settle toward" answers the open "blows up" guess. The board text showed no sign that the code was unrun.

**Change.**
- `boardText()` adds "(code, not run yet: nobody has seen its output)" under any code card without output. All agents see it: Flutter, the Visualizer, Shape and the Scribe.
- `eventText()` for `placed` on unrun code adds: "never say or hint what it prints, what its values do or approach, or whether it works; at most ask what they expect it to print."

**Verified.** Live, with the same code line: "Before you run it: what do you expect each line to print?" The Visualizer drew the unrun values as "?" ("the dashed stretch marks the larger n in the code that nobody has run yet"). After ▶ run, notes use the real output as before.

## Checks

- The syntax check (main script, the one containing `const $=s=>`) passes.
- The Two Sum demo (`lantern.html`, `__fast=14`) plays to "Your turn…" with 19 cards and no errors or unhandled rejections.
- The trial demo (`trials/run-6/demo.html`, built on the tested version) replays all 90 ops to "That was a recorded session…" with no errors.
- The console in this tab shows `ms is not defined at respond (lantern.html?live:592)` from earlier loads. That line in the current file is unrelated, and the error doesn't recur on fresh loads.
