# Trial 3 fixes

Both fixes are in `app/lantern/lantern.html`. The recorder (`rec`), `replay()`, the `?live` bridge hook and `window.LANTERN` are untouched. No new op types: a link that is never drawn is never recorded, so replays need nothing new.

Checks:
- The syntax check passes on the main script (the one with `const $=s=>`).
- The Two Sum demo (`lantern.html`, `__fast=14`) plays to the end with no console errors: 31 board lines, last line "…print(two_sum([3, 3], 6)) / it ran and printed: [0, 0]", the same as after trial 2.
- `run-3/demo.html` (built on the tested version) replays all 84 ops to #u15 with no console errors.
- Both fixes were re-tested live on the line that exposed them: calls #163–#185 (the log also contains other agents' calls interleaved).

## Fix 1: requested drawings give the structure, not the result (finding 1)

**What changed.**
- New `DRAW_ASKED` constant, next to `DRAW_RULES`: "Draw the structure they asked for (the cases, branches, objects, labels they named). Every number, probability, count, total, winner or conclusion in the picture must already be written on the board above; where the drawing has a slot for one they have not written, put "?" there for them to fill. The caption says what is drawn, never a result or which option wins."
- `drawDiagram`'s prompt now says the learner discovers the answer themselves. It now includes `OWN_WORDS` + `DRAW_ASKED` and the **board** (without the diagram's own line), so the drawer can tell what has and hasn't been written.

**Before (#133, 66.9 s).** The input "draw a tree: first where the car is, then which door the host opens" gave labels "1/3, 1/3, 1/3, 1/2, 1/2, stay 1/6, stay 1/6, switch 1/3, switch 1/3" with the switch leaves highlighted. The caption was "Switch wins 2 of 3: car starts behind 2 or 3". Flutter then asked "does every path carry the same weight?" under it.

**After (#169, 21.9 s).** Same line, same board state (conjecture "50/50" plus the question "Are the outcomes really equally likely?"). The labels are "you pick door 1, car behind?, car 1, car 2, car 3, 2: goat, 3: goat, 3: goat, 2: goat, **chance per path: ?**". The caption is "tree: where the car is, then which door the host opens". Flutter (#170): "Warmer. Now put a probability on each branch. What is the first one?" The picture is now a scaffold Eric fills in.

## Fix 2: red only means wrong (findings 2, 3)

**What changed.**
- `place()`: the local guess "a `counter` refutes the last conjecture/attempt under this question" now runs only when there is no live Scribe (`!(sample&&!demo)`). Live, the Scribe names the refuted idea.
- `scribe()`:
  - A line the page sniffed as `counter` (it starts with "but" or contains "wrong") that the Scribe reads as a `question` becomes an `observation`, so it isn't printed red.
  - The Scribe's `refutes` is accepted from any idea line, not only `counter`: a check, a run result or an example can show an idea wrong. The target must be an idea, not a question and not already struck.
- Scribe prompt: "refutes" now reads "only if this line shows that idea is wrong: a counterexample, a check or a run that contradicts it, or the learner saying it was wrong; never for a doubt or a question, never to an idea this line agrees with".

**Before (trial session).**
- "ok my 50/50 was wrong, sim says switching wins about 2/3" was recorded as `rel u8→u7 refutes`, where u7 is the correct simulation.
- "but why?? … no info" became a red COUNTER card with `rel u9→u7 refutes`.
- Shape `split` with against ["u7"]: "Simulation refuted by check and counter".
- From the 100-doors line, the Scribe's `refutes #u1` was dropped (kind `example`).
- End of session: no red on the 50/50 conjecture.

**After (live re-test).**
- Scribe (#178) gave kind `counter` with links `refutes #u1`, `uses #u4`. The recording shows `rel u5→u1 refutes` (into the 50/50 conjecture) and `rel u5→u4 uses` (into the simulation). There is exactly 1 red line on the board.
- Shape (#176/#180/#183): `chain` "Diagram, simulation, then revised belief", against [].
- "but why?? …": Scribe (#184) said `question`, recorded as `kind u6 observation`. It is a plain card with no red link. Flutter (#185): "Colder on 'no info'. What does the host know that you don't?"
- The line that retracts the 50/50 is still a `counter` card, so its text is red. Under the existing design a counter card is the learner's "this is wrong" line, and its red link now points at the wrong idea.
- In the re-test the code card's ▶ run was triggered with `element.click()` from `javascript_tool`, because the pane had shrunk under the batch. Every other step was typed into the Pen.
