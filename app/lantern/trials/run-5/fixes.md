# Trial 5 fixes

Both fixes are in `app/lantern/lantern.html`. The recorder (`rec`), `replay()`, the `?live` bridge hook and `window.LANTERN` are unchanged. There is no new op: the refuted state comes from the existing `rel` op, so old sessions replay with the new marks.

## How I verified

- **Syntax check:** passes on the main script (the one with `const $=s=>`).
- **Two Sum demo** (`lantern.html`, `__fast=14`):
  - plays to the end: 42 board lines, last line "#q5 … Where else does "have I seen the complement?" work?", hint "Your turn: …";
  - identical to trials 3 and 4;
  - no console errors on that page;
  - one demo card now shows the refuted mark.
- **`run-5/demo.html`** (built on the tested version) replays all 84 ops (16 cards) with no console errors.
- **Live re-test** (`?live`, built-in browser pane, real typing): the first 8 lines of my session again (log lines 431–450).
  - A first re-test run exposed a mistake of mine: a `//` comment swallowed `const ms=…` on the same line, so Flutter's moves were dropped (`ReferenceError: ms is not defined`).
  - I changed it to a `/* */` comment and re-ran the re-test from scratch. The results below are from that second run.
- `run-5/version-after.html` is saved.

## Fix 1: Looking back waits for your answer to the problem (finding 1)

**What changed.**
- `closeQ()`: the trial 1 `worked` gate stays. Entering Looking back with an `allclosed` event now also needs an `answer` card on #P (`claim:` written on the problem, trial 4). Otherwise it sends `subclosed`.
- `respond()`: Flutter's `phase:"back"` is applied only for `answered`/`allclosed` events, or once an answer card exists. Other phases are unchanged.
- `eventText('subclosed')`: the prompt is reworded.
  - Before: "…say so in a few words, set phase "back" and help them look back…"
  - Now: "Do not set phase "back" and do not look back yet: they have not written their answer to the problem. If the board already holds what the problem asks for (every part of it), say so in a few words and invite them to write it as their answer with "claim:" on the problem. If not, give one rung toward what the problem still asks, as a question."

**Before (live, trial 5, log #390).** Closing the recurrence question gave:
- `phase:"back"`, "Your first-step split is the whole argument… Look back.";
- phase Looking back for the next 11 interactions;
- look-back questions while the code was exponential: "Where else does that happen?" (#398), "Where else does this shape appear?" (#405).

**After (live re-test, same lines).**
- Closing the same question: `phase:null`, "The board holds the whole answer: recurrence, start values, Fibonacci. Write it as your claim on #P." (#447). The phase stayed **Exploring**.
- Writing `claim: ways(1)=1, ways(2)=2, …` on the problem: `phase:"back"`, "Holds for every $n$, base cases included. Look back: what move made it click?" (#450). The phase became **Looking back**.

**Remaining.** Flutter wrote "#P" in a note (internal id leak, FLT 5).

## Fix 2: a refuted idea is marked wrong; the counterexample stays ink (finding 3)

**What changed.**
- `rel(a,b,'refutes')` sets `refuted=true` and the class `refuted` on the target idea card.
- CSS:
  - `.card.refuted`: text at .6 opacity with a 1 px red line-through, red glyph, "· refuted" after the kind label, picture dimmed;
  - `.card.counter`: only the × glyph and the label are red; the text is ink.
- `against` (split sides): struck, refuted, or a counter that refutes nothing named. A counter that names its target is evidence and sits with what holds.
- `leadIdea()` and `askLead()` skip refuted cards, so a dead guess is never "the idea, as it stands".
- `boardText()` and the Shape prompt add "(refuted)", so Flutter and the Shape agent see it.

**Before (live, trial 5, step 4).**
- "$n=4$: 1111, 112, 121, 211, 22. That's 5, not 4." was all red on the left.
- "1, 2, 3... So is it just $n$ ways?" was plain ink in the centre.

**After (live re-test, same three lines, screenshot `run-5/retest-refuted.jpg`).**
- The guess reads "△ CONJECTURE · REFUTED", struck through in red and dimmed, on the left.
- The n=4 count is ink with a red "× COUNTER" label, in the column with the other examples.
- Board text: "#u2 conjecture on #P (refuted): …".
- Flutter: "Five climbs, all listed. The guess that the answer is $n$ is dead."

**Not covered.** A guess that refutes itself in its own line ("$2^{n-1}$… no that doesn't fit") has no `refutes` link, so it isn't marked.
