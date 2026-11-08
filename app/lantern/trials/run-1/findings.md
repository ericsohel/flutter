# Trial 1 findings: Longest substring without repeating characters

Eric reached the full O(n) solution in his own words (left/right ends, last index per char, `left = max(left, last[c]+1)`, `best = max(best, right-left+1)`): brute force, then a wrong turn (sorting), the `abba` hint, the stale-index trap, an off-by-one caught by the red pen, passing code, and `claim:`. Flutter's rungs were mostly excellent. What got in the way is below, ranked by harm to "the learner discovers it themselves". Evidence: `audit.md` (entry numbers in brackets) and `trials/logs/calls.jsonl` (16:57–17:09).

## A. Correctness of guidance and of the board

1. **The agents name the method before the learner does** [5, 6, 9, 10, 15, 16]. Eric never wrote "window". Yet the Visualizer captioned his very first example "A window slides over pwwkew…", Flutter's notes said "contiguous window with a no-repeat rule", "Which part of the window…", "how you measure the window's size", suggested closes said "Slide a window: …", and the Shape agent's tooltip said "sliding-window idea survives". Sliding window *is* the answer; the board handed over its name and image at turn 3. Nothing in the Visualizer / Flutter / Shape prompts forbids naming techniques; DRAW_RULES even suggests "pointers moving".
2. **Closing the first (definitional) question ends the session** [6, 7]. `closeQ` fires `allclosed` and `setPhase('back')` whenever no question is open, so closing "Substring = contiguous?" made Flutter say "Look back: where else would …" with the problem untouched. The phase then stayed `back` through the real work (recorded phases: gathering, gathering, exploring, back), so Flutter's prompt said "back: what was key" while Eric was starting brute force.
3. **`draw abba …` drew "bba"** [15]. `drawDiagram` strips `/^(draw|sketch|diagram|picture)\s*(me|a|an|the)?\s*/i` with no word boundary, so the leading "a" of "abba" was eaten (prompt: `Draw: "bba with left and right pointers…"`). Flutter then said "Good picture." Any description starting with a/an/the/me is mangled.
4. **Flutter claimed results of a run that never happened** [19]: on placing the fixed code he said "Every case you ran comes out right, including the tricky pwwkew." before Eric pressed run. The `placed` event for an unrun attempt doesn't say it hasn't run.
5. **"Your own problem" leaves the demo's half-typed text in the Pen** [1, 2]; Eric's problem became "What exactly am I being asgiven a string … charsked for". The problem line is never tidied and can't be edited; the only recovery is starting over.
6. **Red marks the right idea** [10]: Eric's *counter* ("sorting wrecks the order") is drawn in red while the wrong sorting conjecture stays plain and unstruck. "Red only means wrong" is inverted.
7. **Flutter didn't answer a definitional question** [4] ("substring = contiguous, right?"); he praised it and moved on. A fact about the problem statement isn't the solution; a plain "yes" was wanted.

## B. Clarity

8. **Camera hides new work** [17–20]: code cards were placed under the Pen or off-screen left (run button at x = −132); after every run the camera snapped back and undid Eric's pan; the problem card and the first claim slid under the Flutter margin and once into the top bar. Dragging the board selects code text.
9. **Kind loses "attempt"** [8, 12]: the page refuses the Scribe's `attempt` for non-code lines, so the brute-force cost analysis shows as ◇ EXAMPLE.
10. **Numbers in `$…$` render with literal dollars** [16]: the Scribe writes `$0$`, `$2$`; `rich()` refuses all-digit maths (currency guard), so the card shows "$0$".
11. **Claims and the problem bypass the Scribe** [3, 21]: the final claim (the best line on the board) stays lowercase with plain "O(n)".
12. **Three examples merged into one run-on card** [5].
13. **Pictures view hides text-only cards** [13]: the counter shrinks to "× COUNTER tidied" with no content.
14. **"!" (insight) has no in-place meaning** [12, 16]; after the hardest step Flutter only placed "!" and went silent.

## C. Polish

15. Tone tag and text repeat ("WARMER / Warmer: …", "COLDER / Colder: …") [7, 9].
16. "1 ideas folded" [6]. Margin refers to code cards as "about “attempt”" [17]. Visualizer captions say "Their brute-force idea…" (third person) [9]. Scribe capitalised the string "abba" to "Abba" [12]. Picture labels overlap ("pwwkew" over the first cell) [5]. Pen chip shows untidied question text [4].
17. Latency: Scribe 8–15 s, Flutter 5–13 s, Visualizer 16–28 s per line. Pictures arrive a turn or two late; mostly fine (in [10] it kept the sorting picture from spoiling), but sometimes lands under a card the learner has moved past.

## The 2 fixes chosen now

1. **Own-words rule for every agent that writes on the board (finding 1).** One `OWN_WORDS` sentence added to Flutter's prompt, the suggest-close claim spec, DRAW_RULES (Visualizer), the `draw` diagram prompt and the Shape agent prompt: never name a technique/pattern unless the learner already wrote it; use their terms. Highest harm, directly against the product's goal, prompt-only.
2. **Look back only when the problem was really worked (finding 2).** In `closeQ`, when no question is open, go to `back` + `allclosed` only if the phase is building/back or a closed question folded an attempt or check; otherwise send a new `subclosed` event ("the problem is not solved yet; one rung toward it; don't look back"), with a local-habit fallback.

Next in line: finding 3 (`\b` in the draw regex), finding 4 (tell Flutter an attempt hasn't run), finding 5 (clear the Pen in `bNew`), finding 8 (camera keeps new cards clear of the Pen and margin).
