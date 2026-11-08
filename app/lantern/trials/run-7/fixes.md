# Trial 7 fixes

Both are in `app/lantern/lantern.html`, applied on top of the main session's layout fix (`own()`, smoothed `rx/ry`, ±8000 guard, `tidyLabels`); none of it touched. Recorder, `replay()`, the `?live` bridge and `window.LANTERN` are unchanged.

## 1. Automatic pictures never answer what is still open

**Problem.** The automatic picture under an idea (`askLead`) saw the board but not what was still open, so it drew the answer twice:
- Under the reframing card, which only listed the variables, it drew "fights back: m (kg)" with the caption "the bob's own mass m pushing back… the heavier bob has more to move" (call 528). That answered Eric's open question "is something fighting the bigger pull?" before he had the idea.
- Beside Flutter's "Which m's did the force carry, and which did the inertia?", the picture under the fixed code said "m cancels" (call 548).

**Change.**
- New `stillOpen()` (just above `askLead`). It lists the problem (until there's an answer card), every open question, and Flutter's latest non-red note. It adds the rule: the picture and caption must not answer, hint at, or name what resists, cancels, balances, wins or follows, unless this idea already says it. For a list, draw only the things it names. For code, draw what it does and printed. Put "?" where an answer would go.
- `askLead`'s prompt appends `stillOpen()`.
- `think()` stores `text` on each thought object so the note can be quoted.

**Verified live** (fresh board, the same lines as the trial; calls 579–592):
- The prompt carries the block, e.g. "Flutter just asked them: 'Sharp catch. Which quantity does that bigger pull also have to move?'".
- The reframing card's picture (583) shows only "L (m)", "g (m/s²)", "m (kg)", "θ (no units)" and "T = ?". Caption: "Candidate inputs for the period T… T itself is still ?". Before, it said "fights back: m (kg)".
- The code card's picture (587) shows "m=1 → ?, m=10 → ?, m=100 → ?". The observation's picture (592) states only what Eric wrote ("÷ m"). Neither says "m cancels".

## 2. Shape sees run output; the failed side is for failed cards only

**Problem.** Shape returned split, against [u8], "Attempt u8 failed" (call 560) for the corrected simulation that printed 2.011 for every mass. Its prompt cut code at 160 characters and had no run output. Nothing checked `against` against the board, so the geometry said a correct card had failed.

**Change** (in `askShape`):
- Each code card's line in the prompt now ends with "it ran and printed: …" or "(not run yet)", plus "(red-penned)" where it applies.
- The split instruction now says "against" may only list cards marked refuted, struck out or red-penned, or counterexamples, never a card whose output is correct.
- An `against` id is kept only if `against(k)||k.redpen` holds on the board.
- A `split` when nothing under the question has failed becomes `chain`, and its reason is cleared so the tooltip doesn't keep "Attempt u4 failed".

**Verified live**:
- The Shape prompt (591) shows "it ran and printed: 1 2.011 | 10 2.011 | 100 2.011". With the trial's "0.2 s … nonsense" line under the same question, Shape chose chain (588, 591).
- Forced test: I wrapped `fetch` in the page so Shape's reply was exactly `{"shape":"split","against":["u4"],"why":"Attempt u4 failed"}`. Twice the page recorded `shape: chain, against: []`, and the question's `against` stayed null. `fetch` was restored afterwards.
- A truly refuted card can still go on the failed side, because `against(k)` includes `refuted`.

## Checks
- Syntax check of the main script: ok.
- Two Sum demo (`lantern.html`, `__fast=14`): plays to Looking back with 19 cards, max |coord| 1227, no console errors.
- The trial demo (`run-7/demo.html`, built on `version-tested.html`) replays all 15 cards headless; the only console line is the usual KaTeX quirks-mode warning.
- `version-after.html` saved.
