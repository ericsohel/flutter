# Trial 4 fixes

Both fixes are in `app/lantern/lantern.html`. The recorder (`rec`), `replay()`, the `?live` bridge hook and `window.LANTERN` are unchanged. There is one new idea kind, `answer`, recorded through the existing `idea` op, so replays need nothing new.

## How I verified

- **Syntax check** passes on the main script (the one with `const $=s=>`).
- **Two Sum demo** (`lantern.html`, `__fast=14`) plays to the end with no console errors. The result is identical on the tested and the fixed version: 42 board lines, last line "#q5 … Where else does "have I seen the complement?" work?", hint "Your turn: …".
- **`run-4/demo.html`** (built on the tested version) replays all 86 ops with no console errors.
- **Live re-test** (`?live`):
  - `run-4/retest.html` is my session up to just before the final answer, replayed. The ids were renamed `r1…`; see the note below.
  - Then I typed the final answer through real key events: `Input.insertText` + Enter.
  - The built-in browser pane was closed partway through this step and couldn't be reopened from my side, so the re-tests ran in headless Chrome over CDP at the same 1509x811 viewport against the same bridge server.
  - Screenshot: `run-4/retest-after.png`.

## Fix 1: the card you just wrote stays in view (finding 1)

**What changed.**
- New `let fresh=null` next to `userCam`.
- `add()` sets `fresh` to every new non-problem card.
- `runCard()` sets it to the card just run.
- A pointerdown on any card clears it, so a click hands the focus back to the question you chose. Clicking "▶ run" sets it again.
- At the end of `fit()`, after the existing framing and the clamp on the selected question, the centre is clamped so the `fresh` card lies inside the usable area:
  - the margin is excluded (`W`), and so are the Pen (`bot`) and the top bar (`top`);
  - there are 36 px and 16 px of inner padding;
  - a card taller than the area shows its top.
- Your own pan or zoom still pauses `fit()` for 9 s, as before.

**Before (live, trial 4, 1509x811).**
- Newest counter u7 at top −50 px.
- Both code cards at x 1099..1467, under Flutter's margin, with the margin text printed over the code.
- The rule's picture at 704..921, behind the Pen.
- The final answer at x 1490..1726, past the right edge.

**After (same board, replayed).**
- When the replay ends, the newest code card (with its picture) is fully in view at 132..675 px (usable area 64..691).
- The answer typed live lands at x 916..1163 after 4 s, and is at 958..1163 40 s later (the margin starts at 1199).
- Trade-off: when the newest card is far from the problem, the problem can leave the screen; it is a pan away. Before the fix, the thing you had just written was what left the screen.

## Fix 2: your answer to the problem is an answer, and Flutter leads the look-back (finding 2)

**What changed.**
- `place()`: `claim: …` (or `answer: …`) still closes an open question. When it is written on the problem, it now places an idea of kind **`answer`** on #P. The "claim:" prefix is stripped. The Scribe tidies it (it is sent the stripped line) and the `answered` event is fired.
- Display: new `GLYPH.answer='●'` (the same mark as a closed question), `RANK.answer=5`, and CSS `.card.answer`: weight 500 with a 2 px ink rule at the left. No red, no new colour.
- `scribe()`: never changes the kind of an `answer` card and never moves it.
- `eventText()`: new `answered` event. "The learner wrote #id as their answer to the whole problem. Read the board (their examples, counterexamples, checks and runs). If it truly answers the problem in general, say so in a few words, set phase "back" and ask ONE look-back question (what was the key move? where else would it work? could they get it another way?) without stating the key idea yourself. If it does not yet answer the problem, do not look back: name one gap as a question or a failing case."
- `habits()` (offline): "Your answer. Check it on your examples, then look back: what was the one move that made it work?"

**Before (live #356/#357).**
- "claim: at every step one half around mid is sorted…" was recorded as `conjecture` "Claim: at every step…".
- The phase stayed Building.
- Flutter said "Sorted half first, then check both ends of it. Clean idea, $O(\log n)$ holds." There was no look-back.

**After (live re-test, same line, same board).**
- Ops: `idea u1 answer`, `text u1` (tidied: "At every step one half around mid is sorted ($a[\mathrm{lo}] \le a[\mathrm{mid}]$ says which)…"), two `uses` links, `phase back`, `think u1`.
- The card reads "● ANSWER · tidied".
- Phase is "Looking back".
- Flutter: "Warmer. All nine cases match, and each step still halves. Now, what was the key move?" He judges the answer against the run, then asks for the look-back without telling.

## Note found while re-testing (not fixed)

After `replay()` hands a recorded board to the learner, `uid` is still 0. The next card gets id `u1` and collides with the replayed `u1`, so `byId` finds the old card. My first re-test showed it: Flutter's note attached to the old spec card. I avoided it in the retest by renaming the recorded ids. One line would fix it: restore `uid` from the replayed ids in `replay()`.
