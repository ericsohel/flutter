# Trial 8 fixes

Both fixes are in `app/lantern/lantern.html` (snapshot: `trials/run-8/version-after.html`; tested version: `version-tested.html`). The recorder, `replay()`, the `?live` bridge hook and `window.LANTERN` are untouched. No continuous physics was added: the layout fix runs only inside `solve()`.

## Fix 1: cards reach their shape's places; a question grown from a card in a line branches sideways

**What changed**
- `solve()` (calm board): before running the forces, three seeding passes put every card at its slot in its question's shape (`slots()`) and every hung question at its hang point (`hangAt()`). The same forces then settle what's left. Drawn positions still glide once from where each card was (`glide()` unchanged), so a swap reads as one smooth pass, not a jump.
- `hangAt(n,p)`: when `p` sits in a chain or split (`p.slot`), the question hangs perpendicular to the shape's axis. For a chain it goes away from the side where the chain wraps; for a split it goes outward from the divide. Before, it hung along parent→p, which in a chain is exactly the next card's place. Fans and stacks keep the old radial hang.
- Overlap resolution in `step()`: a new `yields(q,c)` / `upOf(c)` rule. When a shape card overlaps another question, the question steps aside unless it is fixed (the problem), the card's own (`own()`), or above the card in its branch. The ancestor guard stops the old drift loop (a card pushing its own ancestor drags itself along). Hung questions behaved this way already; free questions now do too. This only acts while cards overlap.

**Why**
- In the live session, "is my set even allowed?" (hung from the set attempt) took the chain's next slot. The solver pushed the set attempt across the problem (world y −127, the question at +130). It stayed clipped under the top bar for 15 interactions.
- The memory question's split kept the refuted marking card on the holding side (x +157) and the counter on the failed side (−127). The first Shape reply had them the other way round, and the cards couldn't pass each other in the solver.

**Verification**
- Syntax: the main script compiles (`new Function`).
- `trials/run-8/layout-check.js` and `mk_check.py` build a page with a harness inside the app's IIFE. It applies a session's ops synchronously, runs `solve()` after each op the way `frame()` does, and checks (a) every split card is on its slot's side of the divide and (b) every hung question is on the same side of its card's question as the card. At the end it counts overlaps and max coordinate.

| session | before: wrong-side errors / overlaps / max | after |
|---|---|---|
| run-8 | 15 / 0 / 1199 | 0 / 0 / 1050 |
| run-7 | 0 / 0 / 2436 | 0 / 0 / 1039 |
| run7-partial | 0 / 0 / 2436 | 0 / 0 / 1039 |
| run-6 | 29 / 0 / 981 | 0 / 0 / 982 |
| run-5 | 0 / 0 / 1913 | 0 / 0 / 1913 |
| run-4 | 53 / 0 / 1573 | 0 / 0 / 1573 |
| run-3 | 31 / 0 / 655 | 0 / 0 / 663 |
| run-2 | 0 / 0 / 1181 | 0 / 0 / 1205 |
| run-1 | 2 / 0 / 1359 | 0 / 0 / 1075 |

- The first version (seeding plus sideways hang only) left 2 overlaps in run-6: a slotted card stuck against a free question it wasn't allowed to move. The `yields()` rule removed them.
- Motion per op (glides > 6 px), run-8: 50 glides / 10,030 px before → 34 / 5,498 px after. Run-7: 68 / 26,412 → 57 / 27,089.
- Live re-test (`?live`, same opening lines):
  - the memory question sits right of the set attempt (310, 141), and the attempt (0, 141) and its example (0, 269) stay under the problem;
  - then the same split race happened (Shape first said against [u5], the correct counter; then against [u4]). Final: counter at (607, 71), above the divide; refuted marking at (607, 211), below it. Both are at their slots, drawn = slot.
- Two Sum demo (`__fast=14`): plays to the end (19 cards), no console errors, 0 overlaps, 0 px of idle motion over 3 s.

## Fix 2: kind by meaning (the Scribe may say `attempt`; code is code by its shape)

**What changed**
- The Scribe's re-kind no longer refuses `attempt` (`&&res.kind!=='attempt'` removed). Code cards still keep their kind (`n.kind!=='attempt'`).
- The Scribe prompt defines it: "attempt (a method or algorithm they propose to solve it, in code or in words)".
- `CODE_START` is one regex used by `sniff()`, `isCode()` and `idea()`: `def`, `class X:` / `class X(`, `for`, `while`, `print(`, `return`, `import`, `from x import`, `@decorator`, `let`, `const`, `function`. Before, the three places had three slightly different lists.
- The Key reads "attempt (a method; code runs)".

**Why**
- The Scribe's `attempt` was refused in trials 2–8; seven times in this session (set method, marking, counting, gap argument, start proof, …), so every proposal looked like a remark.
- `from dataclasses import dataclass` + Enter placed a stray observation card. It took the lead picture and Flutter's note.

**Verification**
- Regex unit check: `from dataclasses import dataclass`, `class Node:`, `print(x)`, `@cache`, `def f():`, `import math` → code; `class of problems is big`, `from the head I walk`, `gap = how many steps` → prose.
- Live re-test:
  - the set method came back from the Scribe as `attempt` (line 652) and the card reads "→ ATTEMPT · tidied";
  - the marking idea reads "→ ATTEMPT · REFUTED";
  - typing `from dataclasses import dataclass` shows the ATTEMPT chip and the hint "Code: Enter for a new line…", and Enter added a new line (still 6 cards, no stray card).
- The trial-8 demo (`demo.html`, built on the tested version) replays all 17 cards; the only console errors are `ERR_NETWORK_IO_SUSPENDED` resource loads from the hidden pane.
