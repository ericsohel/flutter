# Trial 2 fixes

Both in `app/lantern/lantern.html`. Recorder (`rec`), `replay()`, the `?live` bridge hook and `window.LANTERN` are untouched. Syntax check passes; the Two Sum demo (`lantern.html`, `__fast=14`) plays to the end (31 board lines, last "print(two_sum([3, 3], 6)) / it ran and printed: [0, 0]") with no console errors.

## Fix 1: Flutter speaks at turning points (findings 1, 2)

**What changed.**
- `closeQ`: when questions are still open after a close, `respond({type:'closed',id})` (1.2 s later, not in demo). Before, closing a sub-question was a non-event.
- `eventText`:
  - new `closed`: "The learner just closed #id with the claim "…". Still open: #… In a few words: if this claim already answers the problem, say so and suggest closing what is left; otherwise give one rung that connects it to what is still open."
  - `subclosed` (trial 1's gate, kept): no longer asserts "the problem itself is not solved yet"; it asks Flutter to read the board: if it already holds a general argument, say so, set phase `back` and look back; if not, don't look back and give one rung. The local `worked` fast path is unchanged.
  - `problem`: "Open the session with one short note." (the opener once returned empty moves).
- Flutter prompt: `suggest_close` "#id must be an open question, never #P; also write a note".
- `applyMove` + new `closable(id, about)`: a `suggest_close` lands on the named question if open, else the card's question, else the one you're on, else the newest open question (it was silently dropped for `#P`).
- `respond`: if a reply suggests closing but has no note, Flutter writes "That answers "…". Close it in your words, or take the suggestion under it." so the margin is never blank at that moment.

**Before (tested version).** #96: `{"moves":[{"do":"insight","about":"#u8"},{"do":"suggest_close","q":"#P",…}]}` → nothing visible, blank margin. Closing #u4 with `claim:` → no call for 2+ minutes. #105 event: "…the problem itself is not solved yet. Do not look back." after two complete proofs.

**After (live re-test, calls #106–#117).** Opener (#106): "Good. What is the unknown, and which small cases could you check first?" Closing #u2 while #u3 was open → call #113 with event "The learner just closed #u2 with the claim "pair k with n+1-k…". Still open: #u3…", reply "Pairs summing to $n+1$ is the heart. Picture a row of $n$ dots and its mirror: what shape?". Closing the last question (#u3) with no folded attempt/check → `subclosed` (#117) → `"phase":"back"`, "Your pairs and your rectangle already answer it. Where else could a sum fold into a shape?". The `closable()` retarget and the no-note fallback were not triggered by the model in the re-test (it wrote notes each time); verified by reading the code path only.

## Fix 2: maths that reads as maths (findings 6, 7, 12)

**What changed.**
- `rich()`: a `$…$` span that is a number or a comma list of numbers (`NUMS = /^\$-?\d[\d.]*(?:,\s?-?\d[\d.]*)*\$$/`) is rendered with KaTeX. Money stays raw: "$5, $10" splits as "$5, $", which has a space before the closing `$` and so fails `NUMS`, and the old guard still applies.
- Scribe prompt: "leave a lone number or a list of numbers as plain text (10, not $10$; 1, 3, 6, not $1, 3, 6$). Never add a number that is not in the line (write 1..n as $1, \dots, n$)", which also stops `keepsMeaning()` from rejecting the tidy.
- Pen chip (`select`) uses `plain()`; `plain()` now maps `\dots`/`\ldots`/`\cdots` to "…" and `\frac{a}{b}` to "(a)/(b)".

**Before.** Card: "n = 1: $1$, n = 2: $3$, … Formula gives $1, 3, 6, 10, 15$ too, OK."; hint: "write $1,2,3,4$, then $4,3,2,1$ beneath it"; chip `on "Hm, $n=4$: $4 \cdot 4/2 = 8…"`.

**After.** Same line typed live (#107): Scribe "$n=1$: 1, $n=2$: 3, … Formula gives 1, 3, 6, 10, 15 too. OK."; page text has no `$` (`rawDollar:false`); Flutter's "$n=1$ to $5$" renders. Scribe wrote "Why is the average of $1, \dots, n$ equal to $\frac{n+1}{2}$?" (no added digits). Replaying this trial's `session.json` on the fixed page: 0 raw `$` in board and margin (it was 9 of 11 lines before).
