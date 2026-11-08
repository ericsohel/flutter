# Trial 3 audit: Monty Hall (Eric's seat)

Live page `http://localhost:8777/lantern/lantern.html?live`, calls #118 onward in `trials/logs/calls.jsonl`. Viewport 800x600, dark theme.

## 0. Click "Your own problem"
- Board cleared, but the Pen still held **"What exactly am"**: the demo typer was mid-sentence and kept its text (third trial in a row: trial 1 and 2 "Next" lists). I had to select-all and overwrite. Annoying first impression; a less careful user would send "What exactly ammonty hall…".

## 1. Problem: "monty hall: 3 doors, car behind one. i pick a door, host opens another one with a goat. should i switch?"
- Problem card shows my words untidied (fine, it's mine). Flutter (#118, 4.9 s): "Three doors, one car. Let's see what you think before we count anything." Good: invites my belief, doesn't hint. Clear what to read.
- Wanted: nothing more. Good start.

## 2. "doesnt matter imo. after the goat door is open there are 2 doors left, one car one goat, so its 50/50"
- Scribe (#119, 7.7 s) kept my meaning: "Doesn't matter, IMO. After the goat door is open, there are 2 doors left, one car and one goat, so it's 50/50." kind `conjecture`, on #P. Correct.
- Flutter (#120, 7.6 s): "Clear claim. Before counting, what does the host's choice tell you, and why?" Well timed, no red pen (gathering). But it points straight at the crux (the host's choice is informative); a gentler first rung would have been "try it: play it a few times / list the cases". It's a hint at *where* the answer lies, which the prompt forbids. Still, as Eric I don't yet see why that matters, so it doesn't spoil it.
- Picture (#121, 15.4 s): three doors, "your pick", "goat", "?", "2 doors left: 50/50?" caption "…the two doors left that you call 50/50." Nice: it draws *my* belief and marks it with a question mark, not endorsing it. But the "goat" door is shown closed with a label, not as opened; the `hl` on my door is just a slightly thicker frame (dark theme, finding from trial 2 still there). Readable.
- Layout: problem, conjecture and picture stack under each other on the left; the margin is clear. Good.

## 3. "host just shows a goat, he always can. so it tells me nothing new, the car is still equally likely behind either closed door"
- Scribe (#122, 12.1 s) kept meaning, good tidy. It chose kind **`attempt`**, but the card shows **"observation"**: the page refuses `attempt` from the Scribe for prose (line 775, `res.kind!=='attempt'`; trial 2 finding 4 again). My reasoning toward the answer is labelled as a mere observation, and Flutter's event says "(observation)".
- Link `uses #u1`: right (it backs the 50/50 conjecture), drawn as a short dashed tick under the conjecture. Fine.
- Flutter (#123, 10.2 s): "Good, you pinned what the host does. Try one case: car behind your door. What can he open?" Exactly the right rung: a smaller case, no answer. "Good" on a wrong argument is slightly misleading but this is gathering.
- Visualizer (#124) drew "he always can… the two closed doors sit level on the scale": it pictured *my* belief (scale level). Fine, but it was folded straight away (only the "picture" toggle shows), so I never saw it.

## 4. "car behind my door: he can open either of the other two, both goats. switching loses here"
- Scribe (#125): verbatim tidy, kind `example`, uses #u2. Correct.
- Flutter (#126): phase → exploring, "Warmer. That case is real. What about one where the car sits behind a door you didn't pick?" Good next rung.
- Picture (#127, 11.8 s): three doors, car behind pick 1, goats at 2 and 3, "host can open 2 or 3", "switching loses here". Correct and readable, but it is laid out **under the Pen**: the bottom half of the picture and its caption ("…the host can open hide goats, so switching loses.") are covered by the Pen box and the hint line. I can't read it without panning.

## 5. "car behind 2: host has to open 3, switch wins. car behind 3: host opens 2, switch wins. but case 1 splits in two (host opens 2 or 3) so thats 2 lose outcomes vs 2 win outcomes. still 50/50"
- This is my wrong turn (counting branches as equally likely). Scribe (#128, 16.3 s) tidy correct; chose `attempt`, shown again as "observation".
- Placer put it on #P but the Shape layout threw the card to the far **left**, half off-screen at 1200 px, with a dashed lead to the example. Hard to see as "the next step of my chain".
- Flutter (#129): "Colder. Are all four outcomes equally likely? Check the odds of each." No red pen (phase exploring), which is right: it's a question, not a correction. But "Check the odds of each" is close to telling me where the flaw is. I'd have liked "Play it 30 times in your head / in code: how often does stay win?" (the brief's simulation route).
- Picture (#130, 21.4 s): four equal cells "car 1 host 2 / car 1 host 3 / car 2 host 3 / car 3 host 2", "2 lose · 2 win". That is a faithful picture of my *wrong* count and makes the hidden assumption (equal cells) visible. Good use of a picture for a wrong belief. Caption says "show the learner's count": "learner" leaks agent language into my board.

## 6. "are the 4 outcomes actually equally likely?"
- Opened as question #u5 (`opens` link from #u4). Right.
- The question was placed **above** the problem card with a long line, and the camera jumped there; the problem and my four ideas slid to the bottom/left, partly off-screen. I lose sight of the thing I'm questioning (#u4 is cut off at the left edge).
- Flutter (#132, 6.9 s): "Good question to ask. Before counting outcomes, list every way the car and the host's choice could fall." Fine, but I had just listed them; "list every way" repeats what I did. "Warmer" tone okay.
- (The browser pane was resized to 491x337 at this point; I set the viewport to 1200x800 for the rest.)

## 7. "draw a tree: first where the car is, then which door the host opens"
- **Slowest step: 66.9 s** for the draw call (#133); card said "drawing tree: …" for a minute.
- **The picture gave the answer away.** I asked for the *structure* (a tree), and got: 1/3 on each car branch, 1/2 on the host branches, "stay 1/6, stay 1/6, switch 1/3, switch 1/3", highlighted switch leaves, caption **"Switch wins 2 of 3: car starts behind 2 or 3"**. That is the answer to #u5 *and* to the problem, written by the board, not me. The draw prompt (`drawDiagram`) has the OWN_WORDS rule but no "never a reveal / draw only what they wrote" rule (Flutter's `sketch` has "never a reveal").
- Then Flutter (#134): "Warmer. Now check each branch: does every path carry the same weight?" — asking me to find what the picture right above already printed. The coach and the picture contradict each other's pedagogy.
- Readability: labels collide ("switch 1/3switch 1/3", "1/3" overlapping the car circles). Kind "diagram · tidied", text "drawing tree…" replaced by the figure. The Scribe tidy turned "draw a tree" into "Draw a tree" in boardText.
- As Eric: I now "know" 2/3 but not why. This is the worst moment of the session for the goal.

## 8. Simulation code (typed into the Pen, ⌘+Enter)
```
import random
stay=switch=0
for _ in range(10000):
    car=random.randint(1,3); pick=1
    opened=random.choice([d for d in (2,3) if d!=car])
    other=[d for d in (1,2,3) if d not in (pick,opened)][0]
    stay+= car==pick; switch+= car==other
print(stay, switch)
```
- Pen switched to code mode ("Code: Enter for a new line, ⌘/Ctrl+Enter to place it."), kept indentation. Nice. The Pen box grew over the question while typing, hiding #u5.
- Card placed on #u5 as `attempt`, with ▶ run. Shape (#135): `fan` "Two independent tries" (diagram + code). OK.
- Flutter (#136, 9.9 s): "Warmer. Simulating the host's real choices is a fair test of your 50/50 claim." Good, and it doesn't pretend the code ran (trial 1's complaint fixed in practice).

## 9. Click ▶ run
- Printed "3327 6673" instantly under the card. That's the moment: my strong belief meets data.
- Flutter (#138, 9.3 s): "Your counts: 3327 stay, 6673 switch. Does that match your 50/50?" Excellent: no answer, just confronts the belief with my own numbers. Best note of the session.
- The run did not move phase to `building`, and nothing on the board marks the 50/50 conjecture (#u1, now far away near the problem) as wrong. A visual "this was refuted by your run" would help a strongly held belief let go.
- Visualizer (#137, 30.8 s): doors 1/2/3 with "pick / other / opened" and a "switch" arrow. Readable but adds nothing to the counts.

## 10. "ok my 50/50 was wrong, sim says switching wins about 2/3 of the time"
- The page sniffed "wrong" → kind `counter` → auto-linked **`u8 refutes u7`** (the last attempt under the question = my *correct* simulation). The Scribe (#140) then said kind `check`, link `uses #u7`, but the stale red `refutes` link stayed (rec: `rel u8→u7 refutes`, then `rel u8→u7 uses`).
- Shape (#141): `split`, **against: ["u7"]**, "Simulation result refutes the earlier attempt". So the board now draws my correct simulation as the refuted side, with one red line into it (`[stroke="var(--red)"]` count 1). Red is supposed to mean wrong: here it marks the one thing that is right, while the actually wrong idea (#u1 "50/50") carries no mark at all.
- Scribe text: "OK, my 50/50 was wrong. Sim says switching wins about $\frac{2}{3}$ of the time." The tidy turned 2/3 into a fraction (renders fine as ⅔). Placed on #u5. OK.
- Flutter (#142, 10.4 s): "Good check, it tests your claim directly. Count how often each of the four outcomes appears." Good rung toward *why* (count the four cells in code).

## 11. "but why?? the host opening a goat door still feels like it gives no info"
- No trailing "?" (it ends "no info"), and it starts with "but", so the page sniffed **`counter`**: the card is printed **in red** as "COUNTER", and the page auto-linked **`u9 refutes u7`** — a second red line into my *correct* simulation. The Scribe (#144) said kind `question`, link `uses #u2`, but the page can't turn an idea into a question and keeps the stale refutes link.
- Shape (#143, #145): `split`, against ["u7"], "Simulation refuted by check and counter". The board's structure now says the opposite of the truth: the right thing is on the refuted side and drawn red, my honest confusion is drawn red as if wrong, and the 50/50 belief that *is* wrong has no mark.
- Flutter (#146, 9.1 s, told "(counter)"): "Colder on "no info". Take car behind door 1: which doors might the host open?" Good rung despite the mislabel.
- Camera: the red counter card is half off the left edge.

## 12. HINT
- Flutter (#147, 11.5 s): "In the car-behind-1 branch, is each host choice as likely as the whole car-behind-2 branch?" One rung, sharp, doesn't give it away. Attached to #u5 (the selected question). Very good.
- The margin still says "6 earlier notes" though notes were replaced twice since; the counter didn't move.

## 13. "no! car behind 1 is only 1/3 total, host's coin splits it into 1/6 + 1/6. car behind 2 is 1/3 by itself bc host is forced to open 3. so stay = 1/6+1/6 = 1/3, switch = 1/3+1/3 = 2/3. matches the sim"
- My breakthrough on the *weights*. Scribe (#149) tidied it into clean fractions ($\frac16+\frac16=\frac13$), meaning kept. Kind `attempt` again downgraded on the page — shown as **"example"**.
- Shape (#148/#150): `split`, against ["u8","u9"] "Simulation attempt refuted by check and counter" — the split now flips sides every call; it carries no stable meaning.
- Flutter (#151): "Clean accounting. Does your 2/3 for switching match the sim's switch count?" I had literally just written "matches the sim". Not reading my line. Plus `suggest_close` on #u5: "close as: No: car behind 1 gets 1/6 per branch; behind 2 or 3 gets 1/3." Correct and in my terms.
- The card itself landed off the left edge (cut at "ample tidied / ar behind 1 is only ⅓…").

## 14. "claim: no. the 2 stay outcomes are 1/6 each (they share my 1/3), the 2 switch outcomes are 1/3 each"
- #u5 closed, 5 ideas folded, claim shown as typed (lowercase "no.", raw "1/6", not tidied/typeset: trial 2 "Next").
- That was the only sub-question, the fold contained an attempt, so `worked` → phase `back`; Flutter (#153, 5.7 s): "Key idea: count outcomes by where the car is, not by doors left." plus an `insight` "!" on the problem. Two problems: (a) Flutter *states* the key idea instead of asking me for it ("what was key?"); (b) the problem itself ("should i switch?", and especially *why* the host's door tells me something) is not closed by me yet, and #u1 "50/50" still stands unmarked next to the problem.
- Layout after fold: claim floats above the problem with a long line; my original chain (#u1–#u4) is back on screen. Clean, but the wrong conjecture looks as valid as everything else.
- Visualizer (#152, 22 s) drew the weights "1/6 | 1/6 | 1/3 | 1/3, host's coin, stay: 1/6 + 1/6 = 1/3": correct and a genuinely good picture of my claim (bar split by the host's coin).

## 15. Pictures (view toggle)
- Works now (trial 2 said it did nothing): body gets `pmode`, button reads "Words", every card with a figure shows only the figure. Readable at 1200 px.
- But in Pictures view my chain reads as: three doors "2 doors left: 50/50?", a level scale "he always can", four equal cells "2 lose · 2 win". The three pictures of my *wrong* beliefs are the most prominent things on the board and nothing marks them as superseded. Pictures make wrong beliefs look authoritative unless the board says they were refuted.

## 16. Words (back)
- Back to text, no glitches.

## 17. "so what does the host's door actually tell me, in words?"
- Question #u12 on #P, opens-link to my red "counter" #u9. Placed to the right of the problem this time (good, visible).
- Flutter (#155, 8.1 s): "Good question. Pick one branch: if the host shows a goat at 3, which worlds vanish?" Lovely rung ("worlds" = cases), no answer.
- Phase stayed `back` after I opened a new question (Flutter's insight "!" still on the problem). Not harmful here.

## 18. "host never opens the car. if my first pick was a goat (2/3 of the time) he's forced to show the other goat, so the closed door IS the car. switching = betting my first pick was wrong"
- Scribe (#156) kept meaning, kind `reframing` (good, ↻ glyph), uses #u10. It lowercased my emphasis "IS" → "is" (lost a little voice).
- Flutter (#157): "Yes, that's the crux: the goat reveal tells you about your first pick." + suggest_close "Host's goat reveals my first pick was likely a goat; switch wins." Confirming after I found it is fine.

## 19. "claim: the host can't open the car, so his goat isnt random. switch wins exactly when my first pick was wrong, which is 2/3. always switch"
- #u12 closed, 1 idea folded, claim untidied ("isnt"). Flutter (#159): look back: "Your key: the host's forced move tells you about your first pick. Where else does that hold?" Good look-back question (though it restates my key for me).
- Visualizer (#158): goat | goat | car with "car elsewhere: 2/3" arc — correct, readable.
- The board after both claims: the problem in the middle, both claims as small dots off to the side, and the **largest, most central text is still my 50/50 conjecture and my "2 lose vs 2 win" count**, unmarked. Someone looking at this board would read the wrong answer first.

## 20. "100 doors version: i pick 1, host opens 98 goats. switching wins 99/100. same idea, way more obvious. my 50/50 was counting doors left not how we got there"
- Scribe (#160) proposed **`refutes #u1`** — exactly the link the board needed (my line explicitly retires the 50/50). The page dropped it because the kind is `example`, not `counter` (`L.rel==='refutes'&&n.kind==='counter'`). Red count after: 0. So the red pen never touched the one wrong idea in the whole session, but did touch the right one (steps 10–11).
- Flutter (#161): "Warmer. Your first pick keeps its 1/100. Where does the other 99/100 go once the host opens 98 goats?" I had just said it; repeats my own point as a question. Look-back would be better as "where else does a forced reveal carry information?".
- 100-doors picture: "Opening 98 goats funnels the other doors' 99/100 chance into the one door left closed." Correct, nice tall bar; the word "funnels" adds a mechanism I didn't write (mild).

## 21. Click "picture" on the 50/50 conjecture
- Toggle works ("hide picture"), picture slides in under the card, pushes the chain down so the example card goes under the Pen. The picture of a refuted belief has no mark that it was refuted.

## Overall (Eric)
- I got there: switch, 2/3, and *why* (host can't open the car; switching = betting my first pick was wrong; 100 doors). The path that worked: my own cases → Flutter's "are all four equally likely?" → simulation → "Does that match your 50/50?" → hint on branch weights → "which worlds vanish?".
- What hurt: (1) the `draw` picture printed the answer (stay 1/6, switch 1/3, "Switch wins 2 of 3") before I had it; (2) red ink landed on the right idea (my simulation) and on my honest "but why??", never on the wrong 50/50; (3) Scribe's `attempt` kind ignored three times; (4) cards off-screen left / under the Pen, question placed above the problem; (5) Flutter twice asked me to check what I'd just written; (6) Pen kept the demo's text.
