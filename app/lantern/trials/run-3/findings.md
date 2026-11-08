# Trial 3 findings: Monty Hall

Eric started from the usual wrong belief: "two doors left, so it's 50/50". In 21 interactions he got to the answer and the reason, in his own words. Switching wins 2/3 because the host's coin splits *my* 1/3 into 1/6 + 1/6, and "the host never opens the car… switching = betting my first pick was wrong", then the 100-doors look-back. The path that worked was: his own cases, then "Are all four outcomes equally likely?", then a 10,000-game simulation, then Flutter's "Does that match your 50/50?", then a hint about branch weights, then "which worlds vanish?". Evidence: `audit.md` and calls #118–#161 in `logs/calls.jsonl`.

Ranked by how much they hurt the goal (correctness of guidance and of the board's structure first).

## Correctness of guidance and of the board

1. **A requested drawing printed the answer.** Eric asked: "draw a tree: first where the car is, then which door the host opens". The picture (#133) showed 1/3 on each car branch, 1/2 on the host branches, "stay 1/6, stay 1/6, switch 1/3, switch 1/3", the switch leaves highlighted, and the caption "Switch wins 2 of 3: car starts behind 2 or 3". That answers both the open question and the problem before Eric did. Flutter then asked "does every path carry the same weight?" right under a picture that had already printed the weights. Cause: `drawDiagram` only gets `OWN_WORDS`. It doesn't get `DRAW_RULES` ("never the answer"), and it doesn't see the board, so it can't know what Eric has or hasn't written.
2. **Red landed on the right idea, never on the wrong one.** "ok my 50/50 was wrong, sim says switching wins about 2/3" was sniffed as a `counter` because it contains "wrong". The page then auto-linked it as `refutes` to the last attempt under the question, which was Eric's correct simulation. "but why?? … feels like it gives no info" starts with "but", so it became a red COUNTER card with a second `refutes` into the simulation. The Scribe disagreed both times (`check` with `uses #u7`; `question`), but the page never undoes the local guess. The Shape agent then drew `split` with **against: ["u7"]**: "Simulation refuted by check and counter". Meanwhile the Scribe's correct `refutes #u1` (the 50/50 conjecture), from the 100-doors line, was dropped because the page accepts `refutes` only from kind `counter`. At the end of the session there was no red mark on the 50/50 card at all.
3. **The wrong belief stays centre stage.** After both claims, the biggest and most central text is still "…so it's 50/50" and "2 lose outcomes vs 2 win outcomes. Still 50/50". In Pictures view the pictures of those beliefs (a level scale, four equal cells with "2 lose · 2 win") look authoritative. Nothing on the board says they were superseded. (Mostly a consequence of 2.)
4. **Flutter states the key instead of asking for it.** When the first sub-question closed, the board went to `back` and Flutter said "Key idea: count outcomes by where the car is, not by doors left." This came before Eric had said why the host's door matters. The look-back should ask "what was key?" (#153).
5. **The Scribe's `attempt` is ignored** (3 times: #122, #128, #149). Eric's reasoning toward the answer shows as "observation" or "example", and Flutter is told the same wrong kind. This is trial 2's finding 4 again.
6. **Flutter doesn't read the last line.** "Does your 2/3 for switching match the sim's switch count?" came right after "…= 2/3. matches the sim" (#151). "Where does the other 99/100 go?" came right after "switching wins 99/100" (#161).
7. Opening rungs point at the crux early: "what does the host's choice tell you, and why?" (#120). It's not a giveaway, but it says where the answer lies.

## Clarity

8. **Placement and camera.** The new question #u5 was placed *above* the problem with a long lead. Cards landed half off the left edge (#u4, #u9, #u10). Pictures sat under the Pen (#u3's caption, later the example card). After the fold, the claims float as small dots far from the problem.
9. The Pen still held the demo text after "Your own problem" ("What exactly am"). This is the third trial in a row.
10. Latency: the draw call took 66.9 s, Visualizer calls took 15–31 s, and Flutter and the Scribe took 5–16 s. During the draw the card said "drawing tree…" for a minute.
11. Claims aren't tidied or typeset ("no. the 2 stay outcomes are 1/6 each…", "isnt"). The Scribe lowercased Eric's emphasis "IS".
12. The "6 earlier notes" counter didn't change through the second half of the session.
13. Visualizer captions leak agent language ("show the learner's count…").

## What worked (keep)

- Scribe tidies kept meaning every time. Fractions were typeset well ($\frac16+\frac16=\frac13$).
- Flutter's best rungs: "Are all four outcomes equally likely?", "Does that match your 50/50?", the hint "is each host choice as likely as the whole car-behind-2 branch?", and "which worlds vanish?". No red pen in gathering or exploring, which is right for a belief.
- Code mode in the Pen, ▶ run, and "it ran and printed" are all excellent for probability. The simulation was the turning point.
- The Visualizer drew Eric's *wrong* count faithfully: four equal cells, "2 lose · 2 win". That made the hidden assumption visible. The later weight bar ("host's coin", 1/6 | 1/6 | 1/3 | 1/3) and the 100-doors bar were correct and helpful. Pictures do help with probability when they draw what the learner wrote.
- The Pictures view now works, and so does the per-card "picture" toggle.

## Top 2 to fix now

1. **Requested drawings give the structure, not the result** (finding 1). Give `drawDiagram` the board and a rule: every number, probability, winner or conclusion must already be on the board; otherwise draw "?"; the caption never states a result. This is high impact (the only real giveaway in the session), in one prompt, and consistent with "never give the answer" and with the Visualizer's existing `DRAW_RULES`.
2. **Red only means wrong** (findings 2 and 3). In live mode, don't draw the page's guessed `refutes` link: let the Scribe say what is refuted. Accept the Scribe's `refutes` from any idea line (a check, a run result or an example can show an idea wrong), not only from `counter`. A line the page guessed as `counter` that the Scribe reads as a question is not red. Tighten the Scribe's definition of `refutes`. This is high impact on the board's structure and on the brief's "red only means wrong". It's surgical, and the offline path is unchanged. Trial 1's "Next" list also asked for "red on the refuted idea, not on the learner's counter".

Not chosen now: Scribe `attempt` for prose (5) and Pen clearing (9) are smaller and already in the earlier "Next" lists. Layout (8) needs a bigger change. Look-back wording (4) and reading the last line (6) are prompt tweaks for next time.
