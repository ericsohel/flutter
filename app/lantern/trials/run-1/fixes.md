# Trial 1 fixes

Both in `app/lantern/lantern.html`. Recorder, `replay()`, the `?live` bridge hook and `window.LANTERN` are untouched.

## Fix 1: own words only, for every agent that writes on the board (finding 1)

**What changed.** A new constant `OWN_WORDS` (declared just above `DRAW_RULES`):
> Use the learner's own words for their method. Never name a technique, pattern or algorithm (for example sliding window, two pointers, hash map, dynamic programming, binary search, induction) unless the learner has already written that name on the board; describe only what they did, in their terms.

It is added to:
- Flutter's prompt `PROMPT(ev)`, right after "Never give the answer and never say where it lies."; the `suggest_close` claim spec now reads "their answer in <=14 words, in their own words".
- `DRAW_RULES` (prefix), so the Visualizer and the Pictures view inherit it.
- The `draw …` diagram prompt in `drawDiagram`.
- The Shape agent prompt in `tagShape` (its `why` shows as the shape tag's tooltip).

**Before (tested version, calls.jsonl 16:57–17:09).** Eric never wrote "window". 22 of 46 agent replies contained "window", e.g. the Visualizer caption under his first examples: "A window slides over pwwkew and covers the contiguous run wke…"; Flutter: "Look back: where else would a contiguous window with a no-repeat rule matter?", "Which part of the window must survive any rearrangement?"; suggested close "Slide a window: move left to max(left, last[c]+1) on repeats."; Shape why "sliding-window idea survives". Brute-force caption: "…one window s[i..j] is highlighted…".

**After (live re-test, calls.jsonl from 17:12, same lines typed).** 0 of 15 replies contain "window". Same example caption: "The contiguous run wke is boxed as 3, while pwke is rejected because its dashed jump skips a w." Brute force caption: "Each arc marks one substring s[i..j] of abcabcbb, and every pair gets its own letter-by-letter check." Flutter on the sorting conjecture: "Sorting makes repeats sit together. Does your answer still sit as one stretch of the original?" Shape tooltip: "Two independent tries, no links between them." The prompts were confirmed to carry the rule (the Flutter and Visualizer prompts in the log contain "own words for their method").

## Fix 2: look back only when the problem was really worked (finding 2)

**What changed.** In `closeQ`, when no question is left open:
- `worked = phase is building/back || this question folded an attempt or check || another closed question folded an attempt or check`.
- If worked: as before, `setPhase('back')` and `respond({type:'allclosed'})`.
- Otherwise: `respond({type:'subclosed', id})`, no phase change. `eventText` describes it: "The learner just closed #id. No question is open now, but the problem itself is not solved yet. Do not look back. Give one rung toward the problem: the next question worth asking, in a few words." The offline fallback (`habits`) says "That settles one part. What is the next question between you and the answer?"

**Before.** Closing "Substring = contiguous, right?" (examples only) → Flutter: "Look back: where else would a contiguous window with a no-repeat rule matter?"; phases recorded: gathering, gathering, exploring, back; `back` stayed for the whole solve.

**After (live).** Same question closed with `claim: substring means contiguous, so pwke doesnt count` → Flutter: "Take $abcabcbb$: how would you find its longest stretch with no repeats?"; phases: gathering, gathering, then exploring after the next lines (no `back`).

## Verification

- Syntax: the main script (the one containing `const $=s=>`) compiles with `new Function` (node).
- Two Sum demo (`lantern.html` after the fix, `window.__fast=14`) played to the end (19 nodes, "Your turn: …") with an error/unhandled-rejection listener and the console: no errors. The pane was hidden, so timers were throttled and it took a few minutes.
- `demo.html` (trial session on the tested version) replayed to the end (13 nodes, "That was a recorded session…") with no errors.
- Live re-test of both fixes on the trial-1 lines, above. (Harness note: before the re-test I cleared the Pen by script after "Your own problem", because of the still-open finding 5.)
- Snapshot: `trials/run-1/version-after.html`.
