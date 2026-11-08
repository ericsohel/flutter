# Trial 7 audit: why a pendulum's period doesn't depend on the bob's mass

Viewport 800x600 (browser pane). Call log lines from 520 on are this run.

## 1. Problem: "why doesnt a pendulum's period depend on the mass of the bob?"
- Helped: yes. Flutter (~6 s): "What's the unknown here? Say what would change if the bob got heavier." That's a good Pólya opener and it invites my wrong intuition without giving anything away.
- Board: just the problem card. The Scribe didn't fix "doesnt"; that's fine, it's my wording.
- UI: clean, the lead line from Flutter to the problem is clear. The Pen chip says IDEA.
- Liquid? Nothing to judge yet: one card.

## 2. Wrong turn: "heavier bob = gravity pulls harder (mg is bigger) so it should swing faster…"
- Scribe (10.8 s, line 521): kept my meaning, typeset `$mg$`, kind `conjecture` (right: it's a guess), on #P. Good.
- Flutter (7.5 s, 522): "A clear claim to test. Picture two bobs on one string: what would each do?" Useful, doesn't refute me for me. "two bobs on one string" is ambiguous though: side by side, or tied together (Galileo)? I read it as side by side.
- Picture (17.7 s, 523): two pendulums hung from one beam, light bob with short `mg` arrow, heavy bob with longer "mg, bigger" arrow. Correct physics for my guess and it makes the guess look concrete. Flaws: label "light" appears twice ("light bob" beside the string and "light" under the arrow); "heavy bob" floats beside the string, not the bob. It draws only the pull, not what resists, which is exactly the hole in my guess, so the picture honestly shows the conjecture as it stands. Good.
- Board: conjecture hangs below the problem, one line. Readable. Problem moved up/left, butterfly top left; Flutter's margin is fine.
- Liquid? One card on one line: no structure yet to judge.

## 3. "side by side the heavy one should pull ahead i guess. but every video ive seen they stay in sync. so what else is going on, is something fighting the bigger pull?"
- Scribe (9.4 s, 524): whole line became a question, `uses #u1`. Meaning kept (capitalised, punctuated). But my line is two things: an observation that contradicts #u1 ("they stay in sync") and a question. The fact that kills my guess is now buried inside a question card; #u1 has no mark and no "against" link. I didn't say "wrong" explicitly, so no red is right, but the board has no way to show "evidence in tension with" short of refutes.
- Placer: the question hangs from #u1 (trial 6's `from` fix works): problem → conjecture → question is one vertical chain. Correct: the question grew out of the guess.
- Flutter (9.4 s, 525): "WARMER. Warmer. The bigger pull is real. What else changes when the bob gets heavier?" Good rung, doesn't say inertia. The tone label "WARMER" plus "Warmer." is repeated.
- UI: the question card is italic with a ○; a stray "*" sits left of it (fresh marker?) and the butterfly sits on top of the card's right edge. The problem card is near the top bar.
- Liquid? It's a straight chain P → u1 → u2. The real relation is "u2's observation contradicts u1's prediction"; the board can only show "u2 grew from u1".

## 4. "different angle: what can T even depend on? length L (m), g (m/s^2), mass m (kg), maybe the starting angle (no units)"
- Scribe (14.5 s, 526): units typeset beautifully: "$g$ ($\mathrm{m/s^2}$)", "(kg)", "$T$", "$L$". Kind `reframing` (↻), on #u2, `uses #u2`. Meaning kept.
- Placer: debatable. This is really a new question ("what can T depend on?") that serves the problem, not the "something fighting the pull" question. It was filed as an idea under #u2, so the chain is now P → u1 → u2 → u3, four deep in a single line.
- Flutter (8.4 s, 527): "Listing what T could depend on is a sharp lens. Which of those inputs can make seconds?" Typeset T. Well-timed, but "make seconds" is the whole method of dimensional analysis handed to me. Slightly too leading; a nudge like "what are the units of T?" would leave me more to find.
- Picture: none on the reframing (fine, it's a list).
- UI: the camera follows the new card; the problem card is now off-screen at the top. The stray "*" by the question is still there.
- Liquid? Still a single vertical chain; depth stands for time, not for structure. Unit-analysis and the forces question are two separate lines of attack on the problem; the board shows them as one queue.

## 5. "T is seconds. only m has kg in it and nothing else has kg to cancel it, so m cant appear at all. L/g = m / (m/s^2) = s^2 so T has to be like sqrt(L/g) times some number"
- Scribe (18.9 s, 530): text kept, typeset `$\sqrt{L/g}$`. It chose kind **`attempt`** with `uses #u3`, `refutes #u1`. The board shows **"– OBSERVATION"**: the Scribe's `attempt` was refused again (recurring, trials 2–6). This is my main argument, not an observation.
- Units vs variables: "$L/g = m / (m/s^2) = s^2$" typesets metres as italic *m*, the same glyph as the mass *m* in the same sentence ("Only *m* has kg"). On the card it reads "L/g = m/(m/s²)", as if mass were involved. Physics needs upright units (\mathrm{m}); the Scribe did it right in #u3 and wrong here.
- `refutes #u1` was applied: the conjecture is now "(refuted)". Correct: units rule out any mass dependence. But the red refutes curve runs from #u4 up through the text of the #u2 question ("pull ahead, I guess. But every video…" has a red line through it). Crossing lines, recurring.
- Shape asked twice (529, 531), both `chain [u3,u4]`. Fine but wasteful (recurring trial 4).
- Flutter (10.7 s, 532): insight mark on #u4 + "Units rule out m cleanly. Which inputs could set that leftover number out front?" Good, not giving away. Phase set to exploring.
- **Picture under #u3 (23.1 s, 528) gives the answer away.** For my reframing (a list of variables), the Visualizer drew a pendulum with an arrow labelled "fights back: m (kg)" and the caption "Gravity's pull mg on the bob and the bob's own mass m pushing back both grow with m, so the heavier bob has more to move." That's the key insight (inertia grows with m too) that I haven't had; it answers my open question #u2. The per-card prompt has "never the answer" but neither the open question nor Flutter's note, so it doesn't know what the answer is. Recurring (trials 3, 5, 6).
- Picture under #u4 (16.2 s, 533): pendulum with L, g, m, "kg" struck, "T ∝ √(L/g)". Correct, my own result; readable but the struck "kg" is a tiny scribble.
- Liquid? Shape agent says chain u3→u4 ("u4 narrows u3's list") which is true. The refutation u4→u1 is the first cross-link: a long red curve across the chain rather than the refuted card moving to an "against" place.

## 6. Click "picture" on the reframing card (#u3)
- First click by coordinate missed: the camera had moved between screenshot and click (the board re-centres on its own while I read). Second click (on the button) opened it.
- What I see: a pendulum (angle θ, "L (m)", "g (m/s²)", arrow "mg" down) and an arrow from the bob labelled **"fights back: m (kg)"**, caption **"Gravity's pull mg on the bob and the bob's own mass m pushing back both grow with m, so the heavier bob has more to move."** As Eric: that spoils it. My open question was literally "is something fighting the bigger pull?" and the picture under a card that only lists variables answers it. I hadn't written anything about inertia.
- Readability: "g (m/s²)" sits on the bob's circle; the "fights back" arrow points down-left into nothing, not along the swing. The θ arc is fine.
- The red refutes curve (#u4 → #u1) runs vertically through the question text and right through this picture.
- Liquid? The picture is the only place the board shows "what fights the pull", and it's in the wrong place (under a list of variables) and too early.

## 7. Code (cmd+Enter): small-angle sim, `F = m*g*math.sin(th)`, `a = F/L` (my bug: I treat force as acceleration), print period for m = 1, 10, 100
- Placed as one code card (`attempt`, ▶ run) under #u2, no stray cards (the cmd+Enter path is clean). Shape (7.9 s, 535): chain [u3,u4,u5].
- Flutter (6.6 s, 534): "Before you run it: what do you expect it to print for each mass?" Trial 6's not-run gate works; great question because units said "no m" but my code will say otherwise.
- Flutter's note meta says `about "attempt"` rather than naming the card; minor.
- No picture yet for the code (fine: not run).
- Liquid? The chain is now u3 → u4 → u5, which reads as "the code builds on the units argument". It doesn't: the code is an independent test of the problem, closer to a check of #u4 than a step after it.

## 8. Click ▶ run → "1 2.011 / 10 0.636 / 100 0.201"
- Ran fast (Python). My bug shows: heavier = faster, period ∝ 1/√m. Exactly my wrong turn, now "confirmed" by my own code, against my own units argument #u4. A great moment for a coach.
- Flutter (5.5 s, 537) sent two moves:
  - a note, colder: "Mass changed nothing on its own, but the period still shrank. Your code: force scales with m, so the sim is wrong." The first sentence is false (mass changed everything) and the second hands me the diagnosis. It was immediately pushed into "earlier notes" by the red pen, so I mostly didn't see it.
  - **red pen on `F = m*g*math.sin(th)   # pull along the swing`**: that line is *correct physics*. The bug is the next line, `a = F/L` (force used as acceleration, no division by m). Red sits on the right idea (recurring: trials 3–5, "red only means wrong"). The red-pen text, "Run it with m=1 and m=10. Do the printed periods match what a real pendulum does?", asks me to run what I just ran with exactly those masses.
- Why: the board text Flutter got cuts the code's middle ("w -= a*dt; th += w … ), 3))"), and the red-pen move asks for "the exact wrong line" in one line; Flutter picked the line where m appears.
- Flutter's memory of his own notes is garbled again: "warmerWarmer. The bigger pull…", "what TT could depend on", "rule out mm cleanly" (KaTeX MathML text doubled; recurring trial 4).
- Picture under the code (31.4 s, 536): pendulum with "m g sin θ" along the swing and three bobs with arrows of growing length "m = 1, 10, 100", "a = F/L", caption "the pull m·g·sin θ grows with the mass and only L divides it, so each heavier bob gets a bigger push along the swing." Correct picture of my code, good physical diagram; "only L divides it" is a strong hint at the bug, but it's my code described honestly.
- Liquid? The run output contradicts #u4 (units say no m; the sim says 1/√m). The board shows no tension between them; they're neighbours in a chain.

## 9. "hm 0.2 s for a 1 m pendulum is nonsense, a real one is ~2 s whatever the bob. and it disagrees with my units thing. but the red line is F = mg sin(th), thats just gravity along the swing, isnt that right??"
- Scribe (15.1 s, 538): kind `question`, opened as a new question #u6 on #u2, `uses #u5`, `uses #u4`. Meaning kept, `$F = mg\sin(\mathrm{th})$` typeset. But the line's main content is a check that **refutes my code** ("0.2 s is nonsense") and a conflict with #u4; the board records only "uses". No mark on #u5.
- Flutter (11.3 s, 540): "That force is right. Your 0.2 s check was sharp. Acceleration equals F divided by what?" He owns the mistake (good, humble), but **the red underline stays on the correct `F = m*g*math.sin(th)` line**: there's no way to retract a red pen, so the board still says the right line is wrong. "Acceleration equals F divided by what?" is one step from saying F = ma; a bit too direct, but I was close.
- Board: the new question sits under the code's output, connected by a faint dashed line. A dashed lead line from Flutter curves into the question. Readable.
- Liquid? This is the moment two lines of evidence (units #u4, run output #u5) conflict, and I've noticed. The board shows a third card in a chain; the conflict itself has no geometry.

## 10. "oh. F = m a. so the bob's accel along the arc is F/m, and angular accel is F/(m L). i forgot the m on the bottom"
- Scribe (11.1 s, 541): text kept, `$F = ma$`, `$F/(mL)$` typeset; kind observation on #u6; `refutes #u5` → the code card is now "attempt code refuted". Right target: the code is the thing that was wrong. But it's the **whole** code card that's refuted while the red underline still sits on its one correct line.
- Shape (6.7 s, 542): `split`, against [u5]: "Dimensional reasoning holds; simulation attempt refuted." Good judgement: this is the first time the board reshaped because my understanding changed.
- Flutter (8.0 s, 543): "Right: acceleration is force over mass. Rerun all three masses. What changed?" Good next rung, lets me see the cancellation myself.
- Picture (21.7 s, 544): pendulum with θ, L, bob m, "mg" down, "F" along the arc, and "a = F / m", "α = F / (mL)", "F = mg sin θ" stacked. Correct and physically clear; my own content.
- **Layout after the split (positions at 800 px wide)**: problem at y −720 (off-screen), my units argument #u4 at x 976..1211 (off-screen right, behind the Flutter margin; a sliver "! – OBSE… T is seco" pokes out under the "Light" button), the refuted code at x 557..952, y −285..−1 (off-screen up). On screen: only #u6 and #u7. A red refutes curve (#u7 → #u5) slashes diagonally through the #u6 question text.
- Liquid? Yes, in one way: the code moved to the "against" side when it was refuted. But the move scattered the chain across 1,100 px: units (#u4) went far right, code far up-left, and my new question #u6 hangs between them. "My units argument and the fixed physics now agree" can't be shown; they're the two farthest-apart cards on the board.

## 11. Fixed code (cmd+Enter): `a = F/(m*L)   # fixed: divide by m too`, plus `print('2pi sqrt(L/g) =', …)`
- Placed as #u8 on #u6 (one card, no strays). Flutter (8.6 s, 546): "You divided by m too. What do you expect the three lines to show?" Good: the not-run gate again.
- Shape (6.7 s, 545): `fan` [u7, u8], "Two unlinked items; no links declared." The new code is the fix that #u7 describes and the next version of #u5, yet it has **no link to either** (code cards don't go through the Scribe, so they never get links). The board shows two versions of my simulation as strangers 600 px apart, one "against", one in a fan.
- Liquid? No: "v2 replaces v1 because of #u7" is the most obvious relation on the board and it has no line.

## 12. ▶ run on the fixed code → "1 2.011 / 10 2.011 / 100 2.011 / 2pi sqrt(L/g) = 2.006"
- The moment: all three masses identical, and they match the formula I half-remembered. Satisfying, and my own work did it.
- Flutter (10.8 s, 547): "All three masses land on the same period. Which m's did the force carry, and which did the inertia?" A great question, but it introduces the word **"inertia"**, which I never wrote (OWN_WORDS rule). Plus `suggest_close` on #u2 with claim **"F divided by mL: m cancels, all masses give 2.011."** I haven't said "m cancels"; the suggested claim is Flutter's words and it is the answer.
- **Picture under the run code (39.5 s, 548) answers Flutter's question**: a fraction "m g sin θ / m L", then **"m cancels"**, "a = g sin θ / L", caption "dividing by its own mass m cancels it, leaving a = g sin θ / L". Flutter asks "which m's…?", and the picture beside it says "m cancels". Same failure as the picture under #u3. The Visualizer prompt for automatic pictures doesn't know Flutter's open question (recurring trial 5 finding, still open).
- Layout: the open question #u6 sits under the Flutter margin (its text cut by the margin at x ≈ 590); the code is at the left edge (x 28). Two curves come in from off-screen top right; I can't tell what they connect.
- Liquid? The win (v2 output agrees with units #u4) has no line to #u4, which is still off-screen.

## 13. "the m in F = mg sin is gravity pulling more on a heavier bob. the m in a = F/m is the same bob being harder to speed up. same m both times so a = g sin(th)/L, no m left"
- This is my answer, in my words. Scribe (12.1 s, 550): kept it, typeset; kind observation on #u6, `uses #u6` only. It doesn't link to #u7 (F = ma) or #u8 (the run that showed it), which it is built from.
- Flutter (6.4 s, 551): "Same m in both places: a = g sin(th)/L. Does any m survive?" I literally wrote "no m left". He asks me to check what I just said (recurring trial 3: "Flutter reads the last line before asking for a check"). Mis-timed: the right move was "say it as your claim".
- The suggest-close chip from the previous turn is still on #u2: "close as: F divided by mL: m cancels, all masses give 2.011." It's in Flutter's words, not mine, and on #u2 although my work is under #u6.
- Picture (17.5 s, 552): a balance beam with a bob "m" on each pan, "mg sin θ / gravity along the arc" vs "m · a / harder to speed up", "a = g sin θ / L"; caption "Same m on both pans: the pull and the resistance balance, so m cancels." Lovely image of "same m twice", readable. Physically loose: the pull and the resistance don't *balance* (the bob does accelerate); it's that both scale with m. Fine as an analogy, wrong if read literally.
- Typesetting: `$mg\sin(\mathrm{th})$` renders "mgsin(th)" with no space; "th" for θ came from my code; fine.
- Liquid? Shape: chain u7 → u8 → u9 "each builds on the previous". True-ish. The card that is really the resolution of #u2 *and* the problem sits three levels deep under a sub-question.

## 14. "draw the bob at an angle with all the forces on it: gravity mg, string tension, and which piece actually swings it back"
- Drawing (29.1 s, 554): bob on a string at angle θ, length L, `mg` straight down, `T` along the string toward the pivot, and `mg sin θ` tangent to the arc pointing back toward the bottom, labelled "swings it back"; side notes "F = ma, F = mg sin θ, a = F/m, m / m = ?" and "a along the arc = ?". Physically correct: I checked the vectors; T is parallel to the string and the tangent arrow is perpendicular to it, toward equilibrium. The "?" rule from trial 3 holds ("m / m = ?"). Small: the three labels at the bottom ("mg sin θ", "swings it back", "a along the arc = ?") overlap each other, and the diagram is drawn small in the card.
- Flutter (2.1 s, 555): "Good: the forces are named. Which one actually changes the swing direction, and does it change m?" The second half is nonsense (nothing changes m); the first half asks what the drawing already labels ("swings it back").
- Shape (8.7 s, 553): **fan** [u7, u8, u9, u10], "No links; independent observations and tries." One message earlier it was chain [u7,u8,u9] "each builds on the previous". The Scribe's links all point to #u6 (the parent), never to siblings, so the Shape agent sees no structure and the layout flips chain → fan.
- **Layout breaks down at 11 cards**: the fan throws #u6's four ideas around it. The fixed code (x 110..576, y 548..868) is on top of the balance picture and under the Pen; the refuted code sits under the top bar ("for m in [1, 10, 100]: print…" behind "Replay demo / Your own problem"); the "fights back" picture's text pokes out at the top-right edge. The problem, the units argument and the conjecture are all off-screen.
- Liquid? This is the rigid moment: my understanding converged (forces, F = ma, units, sim all agree), and the board flew apart into a fan of strangers.

## 15. Toggle "Pictures"
- The board gets more compact and calmer: the diagram, the balance beam and the F = ma pendulum read as a little sequence of physical sketches. This is the nicest the board looks all session.
- But: both code cards collapse to a bare "→ ATTEMPT" / "→ ATTEMPT · REFUTED" label, so the run outputs (1/√m vs constant 2.011) vanish, and the "m cancels" picture of the fixed code isn't shown either. The two pictures that matter most for the units story (#u3's "fights back", #u4's "T ∝ √(L/g)") sit under the Flutter margin at x 662..868. The suggest-close chip "close as: F divided by mL: m cancels…" sits behind the top bar.
- Refuted guess: the conjecture's picture is dimmed and up off-screen; fine.
- Liquid? Pictures view shows the same scattered fan; nothing groups "forces" pictures together, which is how I'd think of them.

## 16. Back to Words; "does the number in front depend on the starting angle though? units cant see angles" (no "?" at the end: my typo)
- Scribe (13.3 s, 557): added the "?" ("…starting angle, though? Units can't see angles.") but kept kind `observation`, on #u6, `uses #u4`. It's a new question (does the constant depend on θ₀?) and should open one; the Scribe fixed the punctuation but not the kind.
- Flutter (8.1 s, 559): "Units can't see angles, so you've found the gap. Try th0 at 0.2 and 1.0; compare." Good rung; tells me the experiment rather than asking me to design it, slightly too much.
- **Shape (11.6 s, 560): `split`, against [u8], "Attempt u8 failed".** u8 is my *correct* fixed simulation that printed 2.011 for every mass. The Shape prompt shows code cut at 160 chars with **no run output** and the question text says "0.2 s is nonsense", so the agent guessed the wrong card failed. The correct code is now laid out on the "against" side of #u6 (no red, but the geometry says "failed"). Shape decides "against" without any refutes link (trial 3 removed guessed refutes from the Scribe but not from Shape).
- **The board flew apart.** After this split, the question #u6 and its five ideas ran away: within a minute #u6 was at (−14,017, −24,865) and then (−36,961, −47,809) in world units, moving ~500 px/s; #u11 stayed alone at the origin side. On screen I see only my last card and a few lines going nowhere. Positions: #u6 `vx = +3,244` (its spring pulls it back) yet x falls by 504 px every second: something pushes it harder than the spring. Its children's slots are on the far side of #u6 from its anchor (#u5), but the children were behind it, so each child pushes through the hung question, and the overlap rule gives a hung question the whole push (`wa = hung(a) ? 1 : 0`); the slots move with the question, so the chase never ends. That rule came in with trial 6's "a question hangs from its card".
- Liquid? The opposite: liquid in the sense of leaking off the page. The whole sub-question with my answer is unreachable.

## 17. HINT
- Flutter (8.4 s, 562): "Your code keeps sin θ. For a tiny angle, say 0.01 rad, what is sin θ close to?" A good rung for my angle question; doesn't say "sin θ ≈ θ". Attached to #u6 (which is ~100,000 px away by now: u6 at (−66,873, −77,721)), so the lead line from the margin goes nowhere visible.
- A Visualizer call for #u11 (25.4 s, 561): two balance-like triangles "T [s]" vs "√(L/g) [s]" with a box "× ?": units on a balance, "?" for the unknown factor. Correct, no reveal. It's under a card I can see, good.
- Liquid? The hint is about #u11 (angle) but is pinned to #u6; nothing on the board shows that the angle question is the remaining gap.

## 18. "sin(0.01) is basically 0.01. so for small swings a = -(g/L) th, … no th0 anywhere. small swings: number in front doesnt care about the angle. big swings it probably does"
- (The pane shrank to 800×537 between steps; the Pen moved; I had to re-aim.)
- Scribe (13.6 s, 564): good tidy, turned my "th" into `\theta`, `$\theta_0$`; observation on #u6, `uses #u9`. Should have opened/answered the angle question (#u11), not #u6; #u11 isn't linked.
- Flutter (12.3 s, 566): "Yes, for tiny swings the angle drops out. Now a big swing: is sin θ still about θ?" + insight on #u12. Correct, but it steers me into a side road (large amplitude) while the actual problem (mass) is answered and unclaimed. A better note: "You've answered the problem twice now; say it as your claim."
- Note meta reads `about "(0.01) is basically 0.01…"`: `plain()` deletes `\sin` (any `\word`) so the label lost "sin".
- Shape (563, 565): chain u7…u12, "builds toward the small-angle resolution". Now the correct code is no longer "against". Two Shape calls again.
- The board is still off in space: #u6 and all its ideas at about (−65,800, −102,500); the camera follows them, so the screen shows empty paper with two long lines. #u12 placed there too. I can't see a single card of my work.
- Liquid? Shape opinions flip chain → fan → chain → split → chain over 5 lines, each call re-laying the branch; the geometry never settles long enough to read.

### Layout regression: evidence and timeline (coordinator note: the main session is fixing it; not one of my top-2)
- First overlaps: interaction 14 (20:14:21 Shape → fan [u7..u10], 20:14:40 drawing). The fixed code (x 110..576, y 548..868) lay on top of the balance picture (#u9) and under the Pen; the refuted code sat under the top bar.
- Runaway: interaction 16 (20:16:21 Shape → split against [u8]). Within ~1 min #u6 and its kids were at (−14,017, −24,865); at 20:17 (−36,961, −47,809); at 20:18:30 (−66,873, −77,721); at 20:19:40 (−65,795, −102,577). #u6 `vx` was +3,244..+3,615 (spring pulling back) while x fell 504 px/s. Kids' slots were on the far side of #u6 from its anchor #u5 while the kids lagged behind it. Lines from the rest of the board stretch off-screen; the camera follows the selected question into empty space.

## 19. "claim: my sim was wrong bc i used the force as the acceleration. with a = F/m the m in mg and the m in ma cancel, every mass swings in 2.011 s, same as 2pi sqrt(L/g)"
- #u6 closed with my claim. **The claim is shown raw, not typeset**: "a = F/m … 2pi sqrt(L/g)" stays plain text with my lowercase "bc", while every idea card got `$…$` from the Scribe (recurring since FLT/trial 5: claims are never tidied).
- Flutter (10.0 s, 568): "Same m pulls and resists, so it cancels." Restates my claim warmly, fine, and `suggest_close` on #u2: "with a = F/m, the m's cancel; every mass swings alike". It doesn't nudge me to answer **the problem** (#P), which is what I've done; the trial 2/5 `subclosed` invitation didn't show up here.
- Picture under #u12 (34.5 s, 567): small pendulum "pull ∝ θ" plus a sin θ vs θ graph with a dot at 0.01. Correct, my content, no reveal.
- Camera came back to the problem: P, the struck "CONJECTURE · REFUTED", #u2 with its suggest chip; the closed #u6 branch is still somewhere far away; two long lines run off the top. The refuted code is half under the Pen.
- Liquid? Closing #u6 folded nothing I can see (its cards are off in space). Two open threads (#u2 and P) are both answered by the same closed claim; the board has no way to say "this claim answers those too".

## 20. Click the problem, then "claim: mass cancels. a heavier bob gets pulled harder (mg) but its exactly as much harder to speed up (ma), same m both sides, so a = g sin(th)/L and the swing only depends on L and g, like the units said"
- Became "● ANSWER · tidied" on #P (trial 4's answer card). Scribe (14.1 s, 569) typeset it ($mg$, $ma$, $a = g\sin(\theta)/L$) and linked `uses #u6`, `uses #u4`: the answer is the only card on the board whose links show "two lines of attack agree" (units + forces). That's the structure I wanted. Note the inconsistency: `claim:` on the problem gets typeset, `claim:` on a sub-question (#u6) doesn't.
- Phase → **Looking back** (correct: the problem is answered). Flutter (13.5 s, 571): "Mass cancels, yes. Your claim is L and g only. Is that true for a big swing?" plus insight on #u9. A fair look-back question that extends the result; it doesn't ask me "what was key?", which would be the Pólya look-back.
- Shape (570) re-split #u2 with the old buggy code against: right.
- UI: the answer sits right under the problem, readable. But the refuted conjecture is half off the left edge, the margin shows "listening / He speaks when there is something worth saying" a few seconds later although his look-back question had just arrived (the note went to "earlier notes" when the picture call started? the Pen says "Flutter is thinking…"). Two long lines (one red) run off the bottom-left and off the top to the runaway branch.
- Liquid? The answer's `uses` links to #u6 and #u4 are drawn as dashed lines to cards that are 100,000 px away, so the convergence is invisible.

## 21. Look-back reply: "big swing: sin th is less than th so the pull back is weaker …, it should take a bit longer. but mass still cancels at any angle, a = g sin(th)/L never had an m in it"
- Scribe (15.2 s, 572): conjecture on #P, `uses #u12`, `uses #u9`: a correct kind (it's a prediction) and correct links. It rewrote my "g sin(th)/L" as `\frac{g\sin\theta}{L}`, which renders as a tiny inline fraction ("a = ᵍˢⁱⁿᶿ⁄L") that I can barely read at this zoom.
- Flutter (9.0 s, 573): "Mass cancels at any angle, yes. Your big-swing claim is testable: what would the simulation show?" Good look-back move (test with my own code). Plus a *third* `suggest_close` on #u2, "Same m in mg and ma cancels, so a = g sinθ/L.", in Flutter's words; #u2 remains open, so the board still shows the first question as unanswered after the problem is answered.
- Note meta: `about "Big swing: is less than , so …"`: `plain()` drops `\sin\theta` entirely.
- UI: the camera zoomed out (small text); the answer and the new conjecture sit under the problem, readable-ish; the red refutes line from the far-away branch slices through the conjecture card. #u6's whole branch is still lost in space.
- Liquid? The answer + big-swing conjecture form a neat little local chain under P. But the arc of the session (guess → units → buggy sim → F = ma → cancel → answer) is spread over 100,000 px and can't be seen as one shape.
