# Trial 7 findings: why a pendulum's period doesn't depend on the bob's mass

Eric did 21 interactions and reached the answer in his own words: "Mass cancels. A heavier bob gets pulled harder ($mg$), but it's exactly as much harder to speed up ($ma$). Same $m$ on both sides…, like the units said". It became an ANSWER card and the phase moved to Looking back. On the way:
- wrong turn: "heavier → faster";
- units argument: only $m$ carries kg, so $T \propto \sqrt{L/g}$;
- a buggy simulation (`a = F/L`) that "confirmed" the wrong turn (1/√m);
- his own sanity check: 0.2 s is nonsense;
- `F = ma`, then the fixed simulation (2.011 s for every mass);
- the two m's cancel;
- `draw` of the forces;
- a hint on small angles;
- a look-back conjecture about big swings.

## Is the graph liquid?

Only partly, and in one place destructively.
- **It did follow the ideas once.** When Eric's F = ma line refuted the buggy code, the Shape agent turned #u2 into a split and moved the code to the "against" side. The refuted conjecture was struck and dimmed. The answer card linked `uses #u6` and `uses #u4`: the only card that shows two lines of attack (units, forces) converging.
- **Relations it could not show:**
  - Contradictions in evidence that aren't refutations. "they stay in sync" against the heavier-is-faster guess; the buggy sim's output against the units argument. Both are only "uses".
  - Version-of. Fixed code v2 replaces v1 because of #u7; code cards never get links, so the Shape agent saw "Two unlinked items".
  - Agreement: units #u4 and the simulation #u8 say the same thing.
  - "This claim also answers that question": #u6's claim answers #u2 and the problem. #u2 stayed open with three suggest-close chips.
  - A new question asked in passing becomes an observation (#u3 "what can T depend on?", #u11 "does it depend on the angle?").
- **Where it stayed rigid, then broke:**
  - Rigid: the Shape agent re-laid #u6's branch 6 times in 7 lines (chain → fan → chain → split → chain), because the Scribe's links only point at the parent, never at siblings.
  - Broke: at the 4th relayout, a split put the *correct* code on the against side. #u6 and its whole branch then ran away to (−65,800, −102,500), and the board showed empty paper with lines leaving the screen. That runaway is a regression the main session is fixing; the evidence is in audit.md.

## Findings, ranked by harm to the goal

1. **(Board structure, regression, handled by the main session) The branch runs away.** A hung question is pushed by its own children, and their slots move with it. From interaction 14 on, cards overlap (the code lands on the balance picture and under the Pen). From interaction 16, #u6 and its 6 ideas fly off at about 500 px/s. Excluded from my top 2 on the coordinator's instruction.
2. **(Guidance) Automatic pictures give the answer away, twice.**
   - Under #u3, a mere list of variables: "fights back: m (kg)", caption "the bob's own mass m pushing back… the heavier bob has more to move". That answers Eric's open question "is something fighting the bigger pull?" 8 interactions before he found it.
   - Under the fixed code: "m g sin θ / m L … **m cancels**", next to Flutter asking "Which m's did the force carry, and which did the inertia?".
   - `askLead` never sees the open questions or Flutter's current question. Recurring: trials 3, 5, 6.
3. **(Board structure) The Shape agent marks a correct card "failed".** It returned split, against [u8], "Attempt u8 failed", for the code that printed 2.011 three times. Its prompt cuts code at 160 characters with no run output, and nothing checks `against` against the board's real refutations. Trial 3 stopped the Scribe guessing refutes; Shape still guesses.
4. **(Guidance) Red pen on the correct line, and it can't be retracted.**
   - Flutter underlined `F = m*g*math.sin(th)`; the bug is `a = F/L`.
   - The red-pen text asks Eric to run the very masses he had just run.
   - The colder note before it ("Your code: force scales with m, so the sim is wrong") is false and gives away the diagnosis.
   - Flutter later said "That force is right", but the red underline stays.
5. **(Guidance) Flutter's words become the claim.**
   - The suggest-close claims ("m cancels…") and the note "which did the **inertia**?" use words Eric never wrote.
   - Flutter asked "Does any m survive?" right after Eric wrote "no m left" (recurring trial 3).
   - After the sub-claim he steered into big swings instead of inviting the answer on the problem.
6. **(Scribe) `attempt` refused again.** The units argument came back as `attempt` and shows as OBSERVATION (trials 2–7). Questions without "?" become observations even when the Scribe adds the "?".
7. **(Physics notation) Units and variables share a glyph.** `$L/g = m/(m/s^2) = s^2$` typesets metres as italic *m*, the same as mass *m* in the same sentence. The Scribe used `\mathrm{m/s^2}` correctly once (#u3) and not in #u4.
8. **(Typesetting) Claims on sub-questions stay raw.** "2pi sqrt(L/g)" and "bc" stay as typed; `claim:` on #P is tidied. Inline `\frac{g\sin\theta}{L}` is unreadably small. `plain()` deletes `\sin`, giving note labels like "about '(0.01) is basically…'" and "Big swing: is less than ,". Flutter's memory of his notes is doubled ("warmerWarmer", "TT", "mm"; recurring trial 4).
9. **(Layout) Crossing red lines.** The long red refutes curves (#u4→#u1, #u7→#u5) cut through the #u2 question text and through a picture. The first `picture` click missed because the camera re-centred between screenshot and click.
10. **(Pictures view) Code cards collapse to a bare "→ ATTEMPT" label**, hiding both run outputs, which are the decisive evidence in this problem. Pictures of physical diagrams were otherwise excellent: correct force vectors (T along the string, mg sin θ tangent toward equilibrium), units labelled, "?" in requested drawings.
11. **(Polish)**
    - Duplicate labels ("light bob" and "light").
    - Overlapping labels in the force diagram.
    - The balance-beam caption "the pull and the resistance balance" is physically loose.
    - "WARMER / Warmer." doubled.
    - Note meta "about 'attempt'".
    - Shape asked twice per line.
    - Latencies: Scribe 9–19 s, Visualizer 16–39 s.

What worked well: the not-run gate ("Before you run it: what do you expect…?") twice; Flutter's ladder (what changes when heavier → which inputs make seconds → divided by what? → tiny angle sin θ); `refutes` targets; the answer card and the Looking back gate; DRAW_ASKED "?" slots; units typeset in #u3.

## Top 2 to fix now

1. **No-reveal for automatic pictures (finding 2).** `askLead` gets the open questions and Flutter's current question, and the rule: draw only what this idea states, never anything that answers those questions. This is high impact (it spoiled the key insight twice), recurring in 4 trials, and a prompt-only change in one function.
2. **Shape can't call a live card "failed" (finding 3).** Show the Shape agent each code card's run output. Keep an `against` id only when the board itself marks that card refuted, struck, red-penned or a counter. That way geometry never says "failed" about something that worked. It's deterministic, surgical, and consistent with trial 3's "no guessed refutes" and with "red only means wrong".

Not chosen: the runaway (finding 1; the main session is fixing it). Red pen on the wrong line (finding 4) is high harm, but the line choice is the model's judgement, and a retract mechanism is a bigger change; it should be next.
