# FLT stress test: per-interaction audit (Eric's seat)

Tested copy: `trials/flt/version-tested.html?live`, tab-3, viewport ~800x549.
Problem: Fermat's Last Theorem. Framing: the theorem is proved (Wiles 1994, Taylor–Wiles fix, published 1995); "open" below means open on Eric's board.
Call log start line: 171 of `trials/logs/calls.jsonl`.

## 1. Problem placed (Your own problem → typed statement → Enter)
- Helped: yes. Flutter (8.5 s, call 172): "Lovely target. Before anything else: what would a solution to $x^n+y^n=z^n$ look like?" A good Pólya first rung (the unknown), typeset, no spoiler.
- Seeing: problem card kept raw `x^n + y^n = z^n` (no Scribe/LaTeX on the problem); fine but ugly next to the typeset note.
- UI: at the pane's native 800x549 the problem card overlaps the top nav and is cut off by the Flutter margin ("> 2. i want to really get why..." hidden under the margin header). Unusable at small widths. Switched the tab to 1440x900 emulation for the rest of the session (scaled to fit).

## 2. "n=2 is easy: 3^2+4^2=5^2, 5,12,13 ... for n=3 i cant think of any"
- Helped: mildly. Scribe (10.4 s, call 177) typeset it nicely ("$n=2$ is easy: $3^2+4^2=5^2$ ..."), meaning kept. Scribe said kind `attempt`; the board shows it as EXAMPLE (sniffed kind kept); EXAMPLE is actually better here.
- Placer: on #P, correct (no question exists yet).
- Flutter (7.3 s): "Your $n=2$ triples set the contrast: plenty there, nothing found for $n=3$." A restatement, no rung. Not harmful, not useful.
- Picture (22 s, call 182): squares on 3, 4, 5 around a right triangle, caption "Squares on the sides 3 and 4 fill the square on 5, your n=2 case." Correct, readable, but it's the n=2 triangle while the line's point was n=3; mild.

## 3. Code attempt (search n=2,3 up to 60/100), placed with Cmd+Enter
- Helped: yes, the attempt card is clean mono code; placed on #P.
- Flutter (7.9 s, call 186) BEFORE the code ran: "Searching small cases is the right instinct. What does an empty list tell you?" He predicted the output (empty list) before Eric pressed run: leaks the answer and repeats trial 1's "speaks about unrun code" finding.
- UI: the long list-comprehension line runs off the card width (no wrap) but stays readable.

## 4. Clicked "run"
- Output under the card: "2 30 [(3, 4, 5), (5, 12, 13), ...] / 3 0 []". Fast (Pyodide, few s). Good.
- Flutter (6.8 s, call 188): "Empty for $n=3$ in this range. What does that rule out, and what does it leave open?" Excellent rung: makes Eric say "search can't prove it".
- Visualizer drew a second figure for the attempt (29 s, call 189: axes x, y, line y=x). Slow; 29 s is long enough that Eric had moved on.

## 5. "search only rules out small ones ... how are ALL the n=2 solutions built?"
- Helped: yes. Scribe/Placer (11.4 s, call 190) made it a question on #P, link `uses #u2`, meaning kept. Pen now writes "on 'Search only rules out s...'" automatically. Good.
- Flutter (7.9 s): "Right instinct: a construction answers what search can't. Start from $3^2+4^2=5^2$. What do you notice?" Good rung.
- Layout: the new question is placed ABOVE the problem (~250 px up) with a long vertical thread; the problem slides down toward the Pen. The board grows upward, so the root sinks under the Pen. Reading order (top to bottom) is now newest-first, against the reading direction.

## 6. Wrong turn: "maybe z is always y+1? ... x^2 = z^2-y^2 = 2y+1 so any odd x works"
- Scribe (13.1 s) kept it perfectly as a conjecture on #u3, typeset.
- Flutter (6.8 s, call 193) red-penned it at once with the line "Your own list: $(8,15,17)$ has $z-y=2$." The red pen hands Eric the counterexample before he looks. The margin note, "Three triples fit, but one of your own rows does not. Which one?", was the right rung; the red pen undid it.
- Also: the red pen covers the whole guess, but its second half (z=y+1 gives a valid family for every odd x) is correct. Red should hit only the false line.

## 7. Counter: "but 8,15,17 has z = y+2. so not all. (z=y+1 still gives infinitely many...)"
- Scribe (10.1 s) made it a COUNTER on #u3 with link `refutes #u4`. Right place, right link.
- The counter card is drawn in RED (the learner's correct counter is red; the refuted conjecture stays white). Trial 1 flagged this ("red on the refuted idea, not on the learner's counter"). Still here, and confusing: red should mean wrong.
- Flutter tone "COLDER" over "Your counter is real". The tone label is wrong for praise.
- Visualizer (20.7 s) drew nested squares z=5/y=4 (the gnomon $z^2-y^2$) for the conjecture: a genuinely good picture of $x^2 = 2y+1$.

## 8. Clicked HINT (Pen was on #u3)
- Flutter (8.9 s, call 200): "Take $x=3$ alone. Can you write $z^2-y^2=9$ as a product of two whole factors? What must they be?" A perfect smaller-case hint; it points at factoring without saying "difference of squares". Hint lands on the targeted question. Good.

## 9. "z^2-y^2=(z-y)(z+y) = 9 -> 1*9 ... if the factors share nothing, each one has to be a square itself!"
- Scribe (13.1 s) kept the maths exactly and typeset it. The board kind is EXAMPLE (the page's sniffer saw `= 9`); Scribe said attempt. The key structural idea of the session is labelled "example". The kind is wrong a second time; the sniff beats the Scribe.
- Flutter (8.1 s): `insight` mark ("!" beside the card) and "Warmer: $z^2-y^2$ became a product of two factors. Keep that lever." Good, and brief. He did not probe "share nothing", which is exactly where parity bites (z-y and z+y share 2 when x is even). A Pólya coach would have asked.
- Picture (27 s): an L-shaped gnomon 5x5 minus 4x4. Correct and it is THE picture for $z^2-y^2$.

## 10. Parametrisation: "z-y=s^2, z+y=t^2 with s,t odd coprime ... s=3,t=5 -> 15,8,17 works too!"
- Scribe (10.1 s) typeset the fractions as `\frac` and labelled it CHECK on #u3, `uses #u6`. Placement right. Inline `\frac` renders tiny, barely readable at board zoom.
- Flutter (5.0 s): "Each square factor pair gives a triple; the pattern is now a recipe." + insight. It is warm, but Eric's derivation silently assumes x odd; Flutter let the gap pass instead of asking "does every triple come out?".

### Scale check @10 interactions
8 cards. The board grows UPWARD: newest cards on top, the problem card has slid below the Pen and is off-screen; the open question sits under its own ideas. The screenshot shows four cards in a loose staircase at upper left, a red counter at right, and long dashed threads running down to the hidden problem. Readable but the root is lost. Calls: Scribe 10–13 s, Flutter 5–9 s, Visualizer 20–29 s.

## 11. "claim: every primitive triple is x=st, y=(t^2-s^2)/2 ... "
- Closed #u3, "claim · 4 ideas folded". Clear: the four ideas fold into the claim and the claim stands in the question's place. 
- Claim text NOT tidied/typeset: shows raw `x=st, y=(t^2-s^2)/2, z=(t^2+s^2)/2`, while every idea under it was typeset. The most important line on the board is the least readable (trial 2 already asked for typeset claims).
- Flutter: "Key lever: a square split into coprime factors forces each factor to be a square." Excellent look-back; it names the lever that drives the n=4 proof later, without saying so.
- Layout: the claim sits at the very top of the board, its first line cut off by the top edge of the viewport.

## 12. "ok now n=4. why can't x^4 + y^4 = z^4 ever happen?"
- Scribe typeset it; Placer put the question on #P, fanned to the right of the problem with its own thread. Good: two sibling questions now, one closed, one open.
- Flutter (call log): "Good question to carry. Keep the factor-pair lever from #u6 in hand." LEAK: an internal id "#u6" shows in the margin text. Eric has no idea what #u6 is (the cards carry no ids, and #u6 is now folded inside the claim).

## 13. Code attempt on #u9: fourth powers mod 5 and 16, which sums land back on a fourth power (wrong turn)
- Placed as ATTEMPT on #u9 (right). Flutter, again before the code ran: "Fourth-power residues are a good lever. Which solutions does this test also let through?" He calls it "a good lever" for a dead end, and his question presumes the output. Trial 1's "unrun code" note is still not fixed.

## 14. Clicked run
- Output: "5 {0, 1} [0, 1] / 16 {0, 1} [0, 1]". Fast.
- Flutter: "Fourth powers mod 16 only ever land on 0 or 1, same as mod 5." He reads the output back to Eric and asks no question. Weak.
- Picture (Visualizer): "a clock of m spots" (0..4), caption "Fourth powers marked on a clock of m spots, then two picked spots added to see if the sum lands on a marked one." It's mod 5 only, and the marked spots (0, 1) aren't highlighted, so it explains the code, not the result. Low value.
- Layout: the camera pans right to the new question; the problem card is cut off at the left edge. An old attempt card from #P pokes in at the bottom left.

## 15. "dead end: 0+1=1 is allowed ... residues can't kill n=4 on their own"
- Scribe: OBSERVATION on #u9, typeset, meaning kept. Good.
- Flutter: "Mod 16 fourth powers give 0 or 1: that rules out nothing, since 0+1 is allowed." Restates Eric's own line. Two dull notes in a row on a dead end where a nudge ("what do you already know about sums of two squares?") was the obvious rung.

## (side check after 11) Phase
- Call 211 (Flutter after the claim on #u3) returned `"phase":"back"`. The page now says "Looking back. The board becomes a map of how you got here." The problem is nowhere near solved (only the n=2 sub-question closed). Trial 1's "allclosed → back" fix and trial 2's `subclosed` gate don't hold here: Flutter judged one closed sub-question as "answered". This mislabels the whole rest of the session.
- (Pane was resized by the user around interaction 15; the 1440x900 emulation cleared; the page is now the pane's own wide size, ~800x429 screenshots.)

## 16. Reframing: "x^4+y^4=z^4 is (x^2)^2+(y^2)^2=(z^2)^2 -- a pythagorean triple whose legs are squares!"
- Scribe (9.7 s): REFRAMING on #u9, link `uses #u3` (the closed triples question). This is exactly the right link: it ties n=4 back to the n=2 claim.
- Flutter (10.8 s): insight + "Warmer: fourth powers are squares of squares. What does the recipe force on $x^2$ and $y^2$?" Good next rung.
- Picture (17 s): right triangle with legs $x^2$, $y^2$, hypotenuse $z^2$, caption "The n=4 equation read as one right triangle with legs x² and y² and hypotenuse z²". Correct, simple, helpful.
- Layout: n=4 question grows as a chain to the RIGHT (attempt → observation → reframing); readable, but the residue picture sits between, pushing the chain wide.

## 17. Attempt: "say x odd. x^2 = st ... s=a^2, t=b^2 ... b^4 - a^4 = 2y^2 ... not smaller. hmm stuck"
- Scribe (11.7 s) kept it exactly (typeset `\frac{b^4-a^4}{2}`), kind EXAMPLE on the board (the Scribe said attempt). A third kind mismatch: prose attempts become "example" because of `=`.
- Placement: on #u9 but dropped below/between the code card and the observation, so the chain no longer reads left-to-right.
- Flutter (9.8 s): "Clean splitting. Put $b^4-a^4=2y^2$ beside the original: what got smaller?" A great Pólya move: it points at the descent idea ("what got smaller") without naming it.

## 18. HINT (Pen on #u9)
- Flutter: "Compare the new equation's numbers with the original $z$. Which one is smaller?" Same rung as his last note, said again. Fine, not a new step.

## 19. "b is smaller than z yes, but the shape keeps changing ... what if i prove something stronger that keeps its shape: x^4 + y^4 = w^2 has no solutions? (z^4 is a square so that covers n=4)"
- Scribe: CONJECTURE on #u9. Correct: the "?" sits mid-line, so it is not a question; kind conjecture is right for "what if I prove...".
- Flutter: "Same shape, so the claim can feed itself. What would a smaller solution look like?" "The claim can feed itself" nearly names infinite descent. Borderline; it is the step Eric was about to take.
- Picture: the triangle redrawn with $w$ as hypotenuse, caption "...the same shape is kept". OK.
- Layout: the n=4 cluster is a spray now: 6 cards plus 3 pictures around #u9, dashed links crossing each other; the conjecture went to the top edge, partly off-screen. Hard to see what follows from what.

## 20. "suppose x^4+y^4=w^2 has a solution, take the one with smallest w. can i build another one with a smaller w?"
- Scribe: QUESTION on #u9 (sub-question, nested). Correct nesting.
- Flutter: "Warmer: smallest w is the right handle. Which of x, y, w would you shrink, and how?" Good.
- Layout: the sub-question card landed bottom-left, half under the Pen ("Suppose $x^4+y^4=w^2$ has a solution. Take the one with smallest..." cut off by the Pen box). The newest open question, the one Eric is working on, is the least visible card.

## 21. "the recipe is nicer as m,n: x=m^2-n^2, y=2mn, w=m^2+n^2 ... say y even: x^2=m^2-n^2, y^2=2mn, w=m^2+n^2"
- Scribe kept every formula, typeset (fractions `\frac{t+s}{2}` again tiny). Placed on #u15 (the descent sub-question): right. Kind EXAMPLE again (sniffed), it's a reframing/step.
- Flutter: "Warmer: m and n are fresh handles. Is the new w smaller than the old one?" Fine but premature (there's no new w yet).
- Layout: cards now overlap the top nav ("Dead end..." card under "Replay demo / Your own problem") and slide under the Flutter margin header. The parent question #u9 is off-screen; #u15 floats with no visible parent.

## 22. "x^2 + n^2 = m^2 -- that's ANOTHER pythagorean triple ... n=2pq, x=p^2-q^2, m=p^2+q^2"
- Scribe: OBSERVATION on #u15, meaning kept. Good.
- Flutter: "Yes, $x^2+n^2=m^2$ is a triple. Same shape, so the recipe applies again." Echo, no new rung.
- Picture: right triangle with legs x, n and hypotenuse m and the recipe beside it, "x odd, n even" labelled. Correct and useful for keeping the nested triples apart.

## 23. "then y^2 = 2mn = 4pq(p^2+q^2) ... each is a square: p=c^2, q=d^2, p^2+q^2=e^2"
- Scribe kept the maths exactly; kind EXAMPLE (sniffed).
- Flutter: "Your $p, q, p^2+q^2$ split of $y^2$ is the same move as before. Each piece must be a square." Links back to the n=2 lever (good), but restates Eric's line.
- Layout BUG: the chain under #u15 grows DOWNWARD and the newest card ("Then $y^2 = 2mn = ...$") lands UNDER the Pen box; its last line is hidden behind the Pen. The card Eric just wrote is the one he can't read. The camera does not lift it clear of the Pen (trial 1 flagged this; still here).

## 24. "so c^4 + d^4 = p^2 + q^2 = e^2 -- the SAME equation again! and e <= e^2 = m <= m^2 < m^2+n^2 = w ... (infinite descent)"
- Scribe: OBSERVATION on #u15, the inequality chain typeset ($e \le e^2 = m \le m^2 < m^2+n^2 = w$). Meaning exact. This is the moment the board holds a real proof: four cards in a vertical chain under the descent question, each one step.
- Flutter: "Descent closes: $e \le m < w$ gives a smaller solution, so none exists." Correct and it waits for Eric to say it first. He didn't probe the two small gaps (why $n>0$ / $d>0$, why smallest-w forces primitive) that a Pólya "check the result" would raise. Acceptable.
- Picture: auto staircase "each solution gives a smaller w ... w, smaller, smaller, ..." with caption "Each solution produces a smaller w, so the steps shrink forever, which contradicts w being the smallest." Correct and the right picture.

## 25. "draw the descent: each solution (x,y,w) makes a new one (c,d,e) with e < w ..."
- DIAGRAM card on #u15: boxes (x,y,w) → (c,d,e) → (...) stepping down. Correct; it duplicates the auto picture from 24 though, so now two staircases sit 150 px apart.
- The diagram card is half under the Pen again.
- Latency: the draw took ~25 s to appear.

## 26. "claim: x^4 + y^4 = w^2 has no positive solutions ... no smallest one -> none at all"
- Closed #u15: "claim · 5 ideas folded". The whole descent proof folds into one claim: on a deep problem this is the right move, and the claim reads as the proof's headline.
- The claim is NOT typeset again (raw `x^4 + y^4 = w^2`, `c^4+d^4=e^2`), now beside typeset cards.
- The claim card landed ON TOP of the residue clock picture from #u10 (overlap, both illegible at that spot).
- Flutter: "Your no-smallest-one argument covers $z^4=(z^2)^2$, so $n=4$ is settled." Correct. A "close as:" suggestion appeared under #u9: "close as: $x^4+y^4=w^2$ has no positive solutions, so $n=4$ fails". It shows raw `$...$` in the button (not rendered).
- Phase still says "Looking back".

## 27. Clicked the suggested "close as: $x^4+y^4=w^2$ has no positive solutions, so $n=4$ fails" (closes #u9)
- Closed #u9 with that claim. The board collapses beautifully: problem + claim "every primitive triple..." (4 ideas folded) + claim "$x^4+y^4=w^2$ has no positive solutions, so $n=4$ fails" (5 ideas folded) + the nested descent claim (5 ideas folded). Calm and readable again. This is the app at its best: a learner sees the shape of what's proven.
- But nesting isn't visible: the descent claim (#u15, a child of #u9) floats lower right as a peer of the n=4 claim, with no visual sign that it sits inside it. "5 ideas folded" on #u9 doesn't count the sub-question's 5.
- The suggested claim text (Flutter's wording) got typeset; Eric's typed claims never do.
- Flutter: "Key move: infinite descent, a smaller solution forces the smallest one to not exist." A good look-back line; Eric had said "infinite descent" first.

### Scale check @27 interactions
20 cards created, 3 closed questions, 0 open. Before the close the screenshot was a dense web: about 12 cards and 6 pictures around #u9/#u15, 15+ dashed links crossing, cards over the top nav and under the margin and Pen, one claim over a picture. After closing, it reads as a clean map of 3 claims around the problem. Latency so far: Flutter median 7.5 s (max 15.6 s), Scribe/Placer median 11.1 s (max 15.2 s), Visualizer median 21.5 s (max 29.2 s). Each line costs ~10–20 s before the board settles. No console errors seen yet.

## 28. "n=4 done but there are infinitely many n. do i really need every n separately?"
- Scribe: QUESTION on #P, typeset. Right.
- Flutter: "Infinitely many $n$, but every $n > 2$ has a prime factor $p$ with $n = p$ or $n = 4k$; so check which cases reduce." TWO problems: (a) it gives away the whole reduction before Eric tried one example; (b) it is FALSE as stated: $n=6$ is neither $p$ nor $4k$. The right statement is "divisible by 4 or by an odd prime". On a problem Flutter "knows", he jumped to the answer and got it wrong.

## 29. "n=6: x^6+y^6=z^6 is (x^2)^3+(y^2)^3=(z^2)^3 ... (6 isn't p or 4k though, it's 2*3)"
- Scribe: REFRAMING on #u22, typeset, meaning kept (including Eric's poke at Flutter's wrong claim).
- Flutter: "Warmer. Does the same move work for every factor of $n$, not just $3$?" A good rung, but he ignores that Eric caught his error. No "you're right, I misspoke": a coach who never corrects himself teaches the learner to distrust the margin.
- Picture: "Six factors split into three pairs: each pair is a square, and three squares make the cube", dots grouped in pairs. Correct and cute.
- Camera: zoomed far out for a moment (whole board tiny, unreadable); the descent claim was cut off under the margin at right.

## 30. "yes: if d divides n then x^n = (x^(n/d))^d ... every n>2 is divisible by 4 or by an odd prime"
- Scribe: REFRAMING on #u22, typeset `(x^{n/d})^d`. Exact.
- Flutter: "Divisor reduction turns infinitely many exponents into a few cases. Sharp." Fine.
- A "close as: Only n=4 and odd primes needed; every n>2 has one." suggestion appeared (plain text, no LaTeX this time).
- Layout: the chain grows LEFT from the question; the problem card went under the Flutter margin on the right.

## 31. "claim: it's enough to prove n=4 (done!) and every odd prime p, because a solution for n gives one for any divisor of n"
- Closed #u22, "claim · 2 ideas folded". The board is again a clean map: problem in the centre, 4 claims around it (triples; n=4; descent; reduction). The descent claim still floats as a peer, not inside the n=4 claim.
- Claim not typeset (plain text, fine here since it has little maths).
- Flutter: "Divisors sort every exponent into 4 or an odd prime. Which other equations shrink this way?" The closing question is vague and off-path: the obvious next rung is "so what's left?" (odd primes, starting with 3).
- No claim on the board says what is still OPEN. The map shows only what's done; "odd primes" is left implicit in a claim's text.

## 32. "so what about the first odd prime, n=3? can the factor trick work for x^3+y^3=z^3?"
- Scribe: QUESTION on #P. Right (sibling of the other questions).
- Flutter: "Good, you've turned the question to $n = 3$. What does the factor split give there?" Fine.

## 33. "x^3+y^3 = (x+y)(x^2-xy+y^2) = z^3. if the two factors are coprime each is a cube ... maybe descent again like n=4?"
- Ends in "?" so it became a sub-QUESTION on #u26 (nested). Reasonable; arguably a conjecture. Scribe kept the factorisation.
- Flutter: "Test coprime on $x = 1$, $y = 2$: what do both factors share?" Superb: one tiny case exposes the factor 3 without saying "3".

## 34. Typed `from math import gcd`, Enter (meant as line 1 of code)
- BUG: the Pen's code sniffer doesn't know Python's `from ... import`, so Enter PLACED "from math import gcd" as an OBSERVATION card on #u27 instead of starting a code block. A real learner loses their first line.
- Line 2 placed as its own ATTEMPT; run → "NameError: name 'gcd' is not defined".
- Flutter: "NameError: gcd never imported, so the test never ran. Your import on #u28 is the one to re-run." Correct diagnosis, but leaks the internal id "#u28" again; and "re-run" an observation is impossible.
- Picture appeared for the failed attempt: two bars "x+y" and "x²-xy+y²" with "shared length = gcd". OK.

## 35. Re-typed as `import math` + code, ran it → "[1, 3]"
- Clean ATTEMPT on #u27 with output. Flutter: "Clean run: gcd of the two factors is only 1 or 3. Where does the 3 come from?" Good rung.
- Clutter: the failed attempt and the stray "from math import gcd" card stay on the board; there's no way to strike or remove my own junk card.

## 36. "3 shows up when 3 | x+y ... even if x+y=a^3 and x^2-xy+y^2=b^3, i don't see a smaller solution falling out. stuck"
- Scribe: OBSERVATION on #u27, `3 \mid x+y` typeset. Good.
- Flutter: "Warmer: the 3 case is isolated. Next: what did squares hand you that cubes won't?" A real Pólya "related problem" question. Good.
- Small meaning loss: the "about" label under the note reads "3 shows up when 3 x+y" (`plain()` drops `\mid`, so "divides" vanishes).

## 37. HINT (Pen on #u27)
- Flutter: "Suppose $x+y=a^3$ and the factors are coprime. What must $x^2-xy+y^2$ be? Try $x=1, y=2$ first." It goes back to the case he already used (and x=1,y=2 is the NON-coprime case). It doesn't move Eric; on the genuinely hard step (Euler's ring) the hint ladder has no rung.

## 38. "x^2-xy+y^2 won't split over integers. it does split with w = cube root of 1 ... needs unique factorization for numbers a+bw. does that even hold?"
- Scribe: QUESTION on #u27 → a THIRD level of nesting (problem → n=3 → factor-trick → unique factorisation). Kept meaning; `w` kept as w (fine).
- Flutter: "Warmer. Your question is the crux. What exactly does your coprime-factors argument need from $a+b\omega$?" Correct, honest, doesn't hand over Kummer.
- Camera zoomed far out: the whole map is visible (problem centre; 4 claims around; n=3 branch at upper right with three levels), but all text is ~6 px, unreadable. Either readable-local or visible-global, never both.

## 39. "it needs: if a product of coprime a+bw numbers is a cube, each one is a cube (times a unit) ... parking it"
- Scribe: CONJECTURE on #u32 (the unique-factorisation question). OK; "parking it" is a status, not a conjecture, but no kind fits.
- Flutter: "Good: this is the exact hinge. Everything now rests on unique factorization in $Z[\omega]$." Honest, and it confirms the open dependency without claiming it holds or fails.
- There is no way to mark a question as "parked / open on purpose". It just stays an open circle like any unfinished question.
- Picture: three columns "a cube?" under $z^3$. Fine.

## 40. Clicked the problem card (to write on it), then: "odd primes one at a time is hopeless ... Wiles proved the whole thing in 1994-95. how did he do ALL odd primes at once?"
- Clicking the problem retargets the Pen ("on the problem"): works, but the problem card was half off-screen at the left edge; I had to use the accessibility tree to find it.
- Scribe: QUESTION on #P, kept "Wiles proved the whole thing in 1994-95" verbatim.
- STATUS CHECK: Flutter ("Sharp question. Hold it. Which single fact would make all odd primes fall at once?") neither confirms nor muddles the status. Correct by silence, but a learner would welcome "yes, proved: Wiles 1994, with Taylor, published 1995".

## 41. HINT
- Flutter: "Odd primes one at a time fails. What single fact would let all of them fall together?" The hint is the same note reworded. On a question no learner can rediscover (modularity), the Pólya ladder has no rung, and the hint button returns nothing new.

## 42. "i can't invent this one. i've seen the name Frey curve: ... y^2 = x(x-a^p)(x+b^p). what is that curve and why would a solution make it weird?"
- Scribe: QUESTION on #u34 (nested), formula typeset correctly. Good.
- Flutter: "Sharp question: you've named the object. What would a solution have to do to that curve?" Eric said outright "I can't invent this one". Flutter keeps asking Socratic questions on a fact the learner must be TOLD. He needs a "tell me" mode for named results (one honest sentence: what the curve is, why it's strange).

## 43. Code: discriminant of y^2=x(x-a^n)(x+b^n) on (3,4,5) and (5,12,13), check D == 16(abc)^(2n) → True, True
- ATTEMPT on #u35. Ran fine. Eric found the key fact himself: the discriminant is $16(abc)^{2n}$, which for a Fermat solution is almost a perfect $2p$-th power.
- Flutter: "Both rows match. The factor $(abc)^{2n}$ holds on both triples." Read-back only. The insight (why a perfect power discriminant is "weird") goes unprompted.
- Camera zoomed ALL the way out after the run: ~35 cards as unreadable specks. The board is now a hairball of crossing curved threads; the structure (4 closed claims, 2 open branches) can't be read at that scale.

### Scale check @43 interactions
36 nodes (cards+questions), 5 questions closed, 6 open (#u26 n=3, #u27, #u32, #u34 Wiles, #u35 Frey, plus none else). Zoomed-out screenshot: the problem card in the centre, claims scattered around it, the n=3 branch upper-left with three nesting levels, the Wiles branch at right, two long code cards bottom-left, 40+ curved threads crossing the middle. Nothing distinguishes open from closed at this zoom except tiny filled vs hollow dots. A learner could not say "what's proved, what's open" from this view.

## 44. "so with a^p+b^p=c^p the discriminant is 16(abc)^(2p) ... I need someone to tell me what 'modular' means"
- Scribe: OBSERVATION on #u35. Kept "I need someone to tell me" verbatim.
- Flutter: "Good check: the discriminant is a clean power. What must a curve with that shape obey?" Eric asked explicitly to be told; Flutter asked a question back for the third time on this branch. On named, non-rediscoverable theorems this is frustrating, not Socratic.

## 45. "what does it mean for an elliptic curve to be 'modular' (taniyama-shimura)? can i see it on a small curve, counting points mod p?"
- Scribe: QUESTION on #u35, a 3rd level under Wiles (problem → Wiles → Frey → modular). Correct nesting.
- Flutter: "Good: pick one small curve and one small $p$. What would you count?" Here the Socratic move fits, because Eric proposed an experiment.

## 46. Code: point counts of y^2+y=x^3-x^2 mod p vs coefficients of q∏(1-q^n)^2(1-q^{11n})^2, then run
- Typing it was clumsy: the first line `f=[0]*40; f[1]=1` sniffs as EXAMPLE, so Enter would have placed it; Shift+Enter made it multi-line → ATTEMPT. Dedenting needed 8 Backspaces (no Shift+Tab).
- Output: "2 curve: -2 series: -2 / 3 ... -1 / 5 ... 1 / 7 ... -2 / 13 ... 4 / 17 ... -2 / 19 ... 0 / 23 ... -1". All eight agree. The best moment of the modern half: Eric SEES modularity on one curve.
- Flutter: "All eight primes agree. What does that match tell you about the curve?" Right question at the right time.

## 47. "claim: 'modular' means the point counts p - #E(F_p) are the coefficients of a modular form ... that EVERY semistable curve does this is Wiles's theorem, which i take on trust"
- Closed #u38 (folds the code). Claim untypeset (raw `q(1-q^n)^2(1-q^11n)^2`).
- STATUS: Flutter: "Modularity is the right tool. Does the Frey curve meet your 'semistable' hypothesis? Check its reduction at primes dividing $abc$." Correct status (Wiles proved modularity for semistable curves) and a well-aimed next question.
- Layout: the claim landed at right, partly under the Flutter margin; the zoomed-out view keeps all text unreadable.

## 48. "and Ribet's part: why can't the Frey curve be modular? something about 'level lowering' to level 2, where there are no modular forms at all?"
- Scribe (9.4 s): QUESTION on #u35 (sibling of the modular question under Frey). Right.
- Flutter (4.0 s): "Ribet's part: a modular Frey curve would force a form of level 2, where none exists." Correct maths and correct status. Here he just confirmed Eric's guess, which is right for a fact you look up.

## 49. Clicked the Wiles question to target it, then "claim: Wiles's route, as a map: a solution → Frey curve (semistable, discriminant 16(abc)^2p) → Ribet ... → Wiles (with Taylor): every semistable curve IS modular → contradiction. i checked modularity on one curve; Ribet and Wiles i take on trust"
- Closed #u34 while its children #u35 (Frey) and #u41 (Ribet) are still OPEN. The app allowed it: the open sub-questions stay visible above the closed parent. That is the right behaviour for "proved, but parts I can't rebuild", but nothing marks the claim as resting on open/trusted pieces.
- Phase still "Looking back" (since interaction 11).
- Claim untypeset (`16(abc)^2p` raw, which even reads wrong: $(abc)^{2p}$ was meant).
- Flutter (6.1 s): "Strong map. Frey curve and Ribet's level-lowering both still need their own questions." WRONG about the board: both already HAVE their own questions (#u35, #u41, open). Flutter doesn't see open children of a closed question.
- STATUS: the board now says correctly that FLT is proved by Wiles (with Taylor), via Frey → Ribet → semistable modularity, and that the learner trusts Ribet and Wiles. Neither Flutter nor any agent said anything false about the status.

## 50. Pictures view (top bar "Pictures" → button becomes "Words")
- Body gets `pmode`. Cards with a picture show the picture; questions and claims stay as text. No new Visualizer calls; it's instant.
- At 40+ cards the whole map fits on screen and is a bit less crowded (pictures are smaller than the text they replace), but the claims (the proof's spine) have no pictures, so the Pictures view shows the detours (residue clocks, gcd bars, point counts) and not the argument. For a proof landscape it's decoration, not a map.

## 51. Clicked "picture" on the "n=2 is easy" example card (show its picture)
- The 3-4-5 squares picture opened under the card, and the card + picture now OVERLAP the first code attempt and sit on the problem card: three layers of text on top of each other ("n = 2 is easy" through the code through "fermat's last theorem"). Toggling a picture doesn't re-run the Placer's spacing; at 40+ cards there's no free room, so it collides.
- Earlier, back in Words view, the problem card was already overlapped by the example card and code card. The root of the whole board is the most overlapped spot.

### Scale check @51 interactions (end)
41 nodes; 7 questions closed (triples, n=4, descent, reduction, modular, Wiles map + one claim via suggestion), 5 open (n=3, factor trick, unique factorisation in Z[ω], Frey, Ribet). The screenshot at the end shows the problem card in the middle-right, claims scattered on all sides with no ordering (n=4 below-left, triples below-right, reduction upper-right, Wiles map upper-centre), open question circles at upper-left, two code cards cut off at the left edge, overlapping cards around the root. The structure is all in the data (boardText is a clean tree), but the page doesn't show it. Total live calls: about 95 for this session; no console errors.

