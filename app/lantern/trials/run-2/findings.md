# Trial 2 findings: Why 1 + 2 + … + n = n(n+1)/2

Eric (20 interactions) reached the full proof twice in his own words: the pairing argument (column k of 1..n over n..1 adds to n+1, so 2S = n(n+1)) and the staircase + flipped copy = n × (n+1) rectangle, after one wrong turn (average ≈ n/2 → S = n²/2) that his own check and Flutter's rungs corrected. Evidence: `audit.md`, calls #70–#105 in `logs/calls.jsonl`.

Ranked by harm to the goal (guidance and structure first, then clarity, then polish).

## Correctness of guidance and of the board's structure

1. **Flutter goes silent at the turning points.** (a) The proof line got only `insight` + `suggest_close` on `#P` (#96); `suggestClose()` ignores anything that is not an open question, so nothing showed and the margin went blank. (b) Closing #u4 with a claim while #u3 stayed open made **no call at all**: `closeQ()` only calls Flutter when no question is left open. (c) #103 again only `insight` + `suggest_close`: blank margin. (d) The opener once came back as the literal template `{"phase":null,"moves":[]}` (#70).
2. **The solved problem is announced as unsolved.** Closing the last question sent "the problem itself is not solved yet. Do not look back." (#105) after two complete proofs. Trial 1's `worked` test needs a folded `attempt`/`check` or phase building/back; here the phase stayed `exploring` and the proof was labelled `observation` (see 3).
3. **Prose attempts can never be labelled `attempt`.** `scribe()` refuses to set kind `attempt`. The Placer said `attempt` for the wrong n²/2 derivation (#74) and for the general proof (#94); both show as OBSERVATION, so a wrong guess reads like a fact, and the `worked` test and red pen can't see them.
4. **Hint ladder skips from echo to reveal.** Flutter echoed "why does that average hold exactly?" back (#80), then the first hint gave the whole trick: "write 1,2,3,4, then 4,3,2,1 beneath it. What does each column add to?" (#81). In the re-test he also leaked "a pair-sum idea, yet to be seen" unprompted.
5. **Flutter sometimes doesn't read the board.** "Now check: does the same hold for $n=6$?" (#91) one line after Eric wrote the n=6 case; "row" for column.

## Clarity

6. **Maths unreadable: raw dollar signs.** The Scribe wraps lone numbers (`$10$`, `$1, 3, 6, 10, 15$`) and `rich()`'s money guard refuses to render them: 9 of 11 lines and Flutter's key hint ("write $1,2,3,4$, then $4,3,2,1$") showed raw `$`.
7. **The Scribe's best tidy is thrown away.** `keepsMeaning()` demands identical digit multisets; "1..n" → `$1, 2, \dots, n$` adds a 2, so the proof line (#94) stayed raw ("Already did 6 lol. … 2*sum = n(n+1)"). Claims are never tidied or typeset.
8. **Layout hides the chain of reasons.** New questions are placed above their parent; the problem, the check and the wrong turn sink under the Pen; an open question under a closed claim went off-canvas; lead lines run through card text and the staircase picture; the camera snaps back after a pan.
9. **Pictures: right idea, weak execution.** Excellent pairing tables (#84, #92). But the n²/2 bar picture is labelled n/2 while drawn at (n+1)/2 (#76); the general-n proof got the n=4 table again (#97); in the `draw` staircase (#98, 29 s) the `hl` copy is indistinguishable from the plain copy in the dark theme; captions answer Flutter's question before the learner can; pictures arrive 15–29 s late, sometimes after the card is folded (#104).
10. **Pictures view does nothing here.** No call, no visible change (claims and open questions had no picture).

## Polish

11. "Your own problem" leaves the demo typer running: it keeps typing Two Sum into the Pen after the clear (cmd+A also doesn't select the Pen in the pane), garbling the first problem (trial 1 "Next").
12. Pen chip shows raw text, then LaTeX source (`on "Hm, $n=4$: $4 \cdot 4/2 = 8…"`); `\dots` vanished ("1, , …").
13. "WARMER" tag plus "Warmer:" in text; Placer links a card to its own parent.
14. `claim: …` typed while on the problem silently becomes an observation starting "Claim:".

## Top 2 fixed now

- **Fix 1 = findings 1, 2: Flutter speaks at turning points** (closeQ / eventText / respond / applyMove; refines trial 1's look-back gate on new evidence).
- **Fix 2 = findings 6, 7 (part), 12: maths that reads as maths** (`rich`, Scribe prompt, Pen chip via `plain`).

Not fixed now: 3 (attempt kind interacts with code-card and red pen paths), 4, 8, 9, 11.
