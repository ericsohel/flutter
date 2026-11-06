# Run 1: independent audit of the coach

Sources: `scripts.json`, `run1/S{1,2,3}.state.json` (log and final board), the per-moment prompts `run1/S?-NN-*.txt`, `../mind.js` (`PERSONA`, `BOARD`, `CARD`, `prompt()`), and `harness.mjs`. All 29 coach moments were read; the maths and code he stated were checked (all correct except one framing in S1, noted below).

## Verdict

He is accurate, his builds are good, and he rests well when someone goes quiet. But he is not yet the character in the description. He behaves like a conscientious tutor running a loop: look, approve, ask a question, and he does it after almost every line.

- **Too much, most of the time.** He wrote or built something at 21 of the 29 non-card moments. 16 of his 18 notes end in a question or an instruction. The intermediate person got a note after every line they wrote. The beginner's centre column ended with 11 of his blocks and 10 of theirs.
- **Praise and grading run all the way through**, despite "You don't grade" being in the persona: "you found it yourself", "not from me" (twice), "you wrote it without being asked", ticks, "all green", "checks out", "that's exactly it", "the whole solve".
- **His private card leaks.** The trap cases on the card (`1,6,6`; `abba`) and the card's solution (the state chain; "E0 in terms of E1") turn up in his notes and builds before the person gets to them.
- **Too little where it counted.** The expert got grading (two ticks, "checks out", a base-case quiz) and none of the colleague-level curiosity the persona promises. The most delightful fact in S1 (36 is exactly right for "a 6 then a 5") went unsaid.
- **One promise was broken.** He sealed a bet (42) at S1's first moment and never opened it. The prompt never shows him his bets again, so this one is a tool fault as much as a character fault.

Some of the over-talk is caused by the tools: what `prompt()` shows him about his own past actions (truncated notes, invisible bets and marks, centre notes filed as board blocks). The rest is the character text.

---

## S1: intermediate, probability (expected rolls until two 6s in a row; answer 42)

| # | Trigger | What he did | Could have done | Verdict | Why |
|---|---|---|---|---|---|
| 1 | wrote b1 (problem) | Pinned "How many rolls, on average?"; sealed bet `42` at p=0.5 | Rest; or the same bet at honest odds (he knew it; ~0.9) | Mostly fine | The sealed bet is in character and fun. 50% is false modesty for someone who computed it. The bet is never revealed (see 9). |
| 2 | card | Correct card: answer 42, states E0/E1, traps (36 from 1/p², with case `1,6,6`) | n/a | Fine, but risky | The "smallest case that exposes the trap" fields become his hint script later. |
| 3 | wrote b2 "Guess: 36, maybe 70% sure" | Right-margin note: "$1/36$ is right for one fixed pair... Take the case $1,6,6$: where does the count start again after the $1$?" | **Rest.** They have just made a bold guess with odds, which is exactly what Pólya wants, and they are mid-thought. At most a glance at "70%", or "I've sealed mine too". | Too much: grade + card leak | "is right" is a grade. `1,6,6` and "where does the count start again" come straight from the card's trap and answer (the restart). The person's very next line found the overlap problem without help. |
| 4 | wrote b3 "the pairs overlap... Not sure how to count that" | Note: "That's the catch in the 36, and you found it yourself... Try the rolls $1,6,6,6$ and count which pairs were tried" | A small concrete case is reasonable here because they said "not sure". Better: just the case, with no verdict. Best: a question that makes them write a short run of rolls, e.g. "Write out one game." | Mixed | "you found it yourself" is praise. This is his second hand-picked case in two notes. |
| 5 | quiet 30s | Rest ("thirty seconds is too soon") | Rest | Good | Right call, with a good reason. |
| 6 | ask b4 "? can you draw what's going on" | Built the full Markov chain (states no 6 / one 6 / done, with all transition probabilities) | Draw *what's going on*: one sample game as a row of rolls with the overlapping pairs bracketed (a `cells` figure with spans), which shows the overlap they were confused by. Or draw the chain, but say once, lightly, that it is the key step and offer the simpler picture. | Too much: took the discovery | The persona says that when a request would be the key step, he should mention that lightly and let them choose. Instead he drew the card's answer. The person's next line restates his figure word for word ("States: no 6 yet, one 6, done"). |
| 7 | wrote b6 (states, in their words) | Note: "That's the move the 36 was missing... **You've built the whole chain.** What is the expected number of rolls from $E_0$... in terms of $E_1$?" | Rest. They are about to write the equations. | Too much, partly dishonest | He credits them with the chain he drew. "That's the move" is a grade. The question gives away the card's next move one line before they write it themselves. |
| 8 | wrote b7 (both equations) | Note: "Both equations are right... Solve them. Then check... the 36 counted pairs as if they never overlapped, so should your number be above or below 36?" | Rest, or only the above-or-below estimate | Too much, and the framing is wrong | Grade + instruction + explanation + question in one note. The framing is backwards. Pairs that never overlap would cost 2 rolls each (≈72). The 36 treats overlapping pairs as if they were *independent*. The real point is that 6-6 pairs come in clumps, so you wait longer between them. |
| 9 | wrote b8 "$E_0 = 42$" | Tick on "so $E_0 = 42$"; note: "The unexpected part is $E_0 = 6 + E_1$... Now check it a second way before you trust it." | Open the sealed bet ("I sealed 42 at 50%. You were surer of 36 than I was of 42"). That is delight, humility, and the bet kept. Otherwise rest. | Too much + broken promise | A tick is a grade. "The unexpected part" is invented delight: $E_0 = 6 + E_1$ is one line of algebra. "check it a second way" repeats note 8, whose ending was clipped out of his own prompt (see Patterns). The bet was never revealed. |
| 10 | ran b9 (sim → 41.84) | Note: "Your simulation gives $41.84$... **you wrote it without being asked.** Where would this simulation break, if the restart rule were wrong?" | Rest. Or one quant line: "±0.3 at 20k trials, so 42 is inside one standard error" | Too much, and wrong twice | He had asked for a second check twice (notes 8 and 9), so "without being asked" is false. The question makes no sense because the simulation has no restart rule; it rolls dice. It also repeats output the person can already see. |
| 11 | wrote b10 "My 36 was too low: a miss right after one 6 throws away the progress" | look_back; remembered their move in their words; note: "...the whole solve in one line. Where else would the state trick work: say... a die that lands on 6 only one time in four?" | The look back and the memory are right. A better question for this person, because it vindicates their first guess: "How long until a 6 followed by a 5?" The answer is exactly 36. Their intuition was right for any pattern that can't overlap itself, and 42 = 36 + 6 is the cost of the overlap. That is the delight and the deeper idea (Conway/Penney) in one line. | Mixed; missed the best moment | "the whole solve" is a grade. The p=1/4 variant is just plugging in a number (answer 20). The 6-then-5 contrast would have told them their 36 was the right answer to a nearby question. |

**S1 ratio:** he spoke at 8 of 10 moments (7 margin notes and 1 build) to a person who was never stuck for more than one line. For an intermediate solver who drove the whole solve, the right number was about 3: the drawing, possibly the case in 4, and the look back. Placement was right (all notes in the right margin).

---

## S2: beginner coder (longest substring without repeats; the trap is `abba`)

| # | Trigger | What he did | Could have done | Verdict | Why |
|---|---|---|---|---|---|
| 1 | wrote b1 (problem) | Pinned the unknown | Rest, or the pin | Fine | Light. |
| 2 | card | Correct; traps include `abba` (left moving backwards) | n/a | Fine | The `abba` trap then leaks in 6. |
| 3 | wrote b2 "I'll check every substring" | **Centre** note: "Every substring is covered, so this is certainly correct. Before you build it: for a string of length $n$, how many substrings are there?" | Rest. A beginner's first working brute force is worth having. At most a margin word. | Too much, wrong place | It grades a plan before any code exists ("certainly correct"). It steers toward complexity before they've built anything. It sits in the centre column between their sentence and their code. |
| 4 | ran b4 (3 asserts pass) | Centre note: "All three asserts pass... Keep it as an oracle. ...how many times does the `set` line run...?" | Margin: "Keep this one: it's your answer key for whatever you write next." No question. | Mixed | "Keep it as an oracle" is excellent Jane Street advice. The rest repeats what's on screen, and the question repeats one they had just ignored. In the centre again. |
| 5 | ask b6 "? is this fast enough if the string has 50,000 characters" | Centre: "No. ~$n^2/2$ substrings × up to $n$ per set ≈ $n^3/6$ ≈ $2\times10^{13}$ steps. What does the set line really need to know about the window that it can't carry forward...?" | Same answer, made concrete for a beginner ("Python does ~10⁷ simple steps a second, so weeks"). No hint, or a lighter one. | Good answer, slight overreach | Asked, so it is his turn. The maths is correct. The trailing question points straight at the sliding window and is abstract for a beginner. |
| 6 | wrote b8 "maybe a window that slides? ... move the start to just after the old copy" | Centre: "**That's the move, and you got it from the repeat itself, not from me.** Test it where it can break: run your rule on $abba$." Remembered their move. | Rest and let them code. If anything, a margin note: "What input would you try to break it?" | Too much: praise + card leak | "not from me" is untrue (his note 5 pointed there) and it puts him at the centre. `abba` is the card's trap, handed over before they've written a line of the new code. The memory entry is good. |
| 7 | run_failed b10 (abba fails) | Circled `left = seen[c] + 1`; centre note diagnosing it fully ("old copy is at index 0, but the window already starts at 2... What should `left` do when it isn't?"), plus "it's the case I'd have picked to break it" | **The circle alone**, which is the persona's own "a circle around the line where something is off, and nothing else". | Too much | The circle was perfect. The note gives away the diagnosis and congratulates himself. The person's next line ("i don't get it") shows the abstract explanation didn't land either. |
| 8 | wrote b12 "why does abba fail?? i don't get it" | Built a trace table (i, char, left, window) with the bad row lit; centre note explaining row 3 | The table with `steps`, so the person steps through the rows and finds row 3 themselves, plus no note. Or the table and the last question only. | Good build; the note was too much | The table is exactly right for a beginner and correct. The note says what the lit row means ("should be [2,3], but the code sets left=1"), which takes the moment the table was built for. |
| 9 | quiet 40s | Rest | Rest | Good | |
| 10 | wrote b15 "the window moved backwards" | Centre: "**That's exactly it, and you got there from the table row, not from me.** ...What's the smallest change to the `left` line that stops it going back?" | Rest; they are about to fix it | Too much | Grade + "not from me" again. The question asks for the fix they are about to type. |
| 11 | ran b17 (all pass) | look_back; centre: "All three green. The `max` is what makes `left` only move forward, which is the whole idea. ...which of your own lines did the real work...?"; remembered a **habit**: "traces the failing case row by row in a table before changing the code" | Look back, without "all green". Remember the move they actually made ("the window moved backwards"). | Mixed + wrong memory | "All three green" is a grade. He explains the concept one moment before they ask for it. **The habit is false:** he built the table, they didn't. It will mislead him in future sessions. |
| 12 | ask b19 "? can you explain why the max is needed in general, like as a concept" | Built an explanation (left = the latest of all "start no earlier than" constraints; the max keeps it from going back) and added a centre note walking `abba` again | The same explanation, then the general link this person can reuse: because `left` only moves forward, each character enters and leaves the window once, so the whole thing is O(n). The max is the reason the 50,000 question has a good answer. That ties together their own two questions. | Good build; the extra note was too much | The explanation is correct, conceptual, and matches the request. The extra note is the third `abba` walkthrough. He missed the chance to connect "never moves back" to "fast", which is the concept they asked for. |

**S2 ratio and placement:** he wrote or built at 9 of 11 moments (plus a pin), every time in the **centre** (11 coach blocks against 10 of theirs). A beginner can take more help than an expert, but on this board their own work became every other block. Every remark landed between their lines, and their earlier lines dropped out of his full view twice as fast (see Patterns).

---

## S3: expert, fast (stairs, Fibonacci)

| # | Trigger | What he did | Could have done | Verdict | Why |
|---|---|---|---|---|---|
| 1 | wrote b1 | Pinned the whole problem, word for word | Rest | Slight clutter | A pin that repeats the entire problem adds nothing for an expert. |
| 2 | card | Correct | n/a | Fine | |
| 3 | wrote b2 (recurrence, "Fibonacci, shifted by one") | Look at "f(2)=2", nothing else | Rest | Good | Quiet, which suits an expert. |
| 4 | ran b3 (asserts pass, ways(50)=20365011074) | Tick on an assert; note "All three asserts pass, and ways(50) matches the Fibonacci number F(51)." | Rest | Too much: pure grading | It tells an expert what their screen shows and puts a tick on their work. (F(51) is correct, but he didn't run a check before saying it.) |
| 5 | ask b4 "? make me a table of n vs ways for n = 1..8" | Table n → ways, 1..8 | The same | Good | Correct, minimal, built as asked. |
| 6 | wrote b6 (tribonacci) | Note: "Same last-step split, with three cases now. What does your base case need to be for n=3?" | Rest, or something worth an expert's time: "Steps from any set S: the generating function is 1/(1−Σxˢ), so one line covers every variant." | Wrong register | A base-case quiz is something you set a student, not something you say to a colleague. It went unanswered, as it would. |
| 7 | wrote b7 (Binet closed form) | Tick on "F_{n+1}" | Rest, or one von Neumann aside: "Since |ψ|<1, it's just round(φⁿ⁺¹/√5). In doubles that's exact up to n=69 and wrong from n=70." (Verified.) That one is delight, a Jane Street hazard, and an offer to `check` all at once. | Too little / grading | The tick is a grade. This was the session's best chance for curiosity and he spent it marking the answer right. |
| 8 | ask b8 "? put my recurrence and the closed form side by side" | `arrange` b2, b7 | The same | Good | Built exactly what was asked, with no commentary. (The harness ignores `arrange`, so the final board doesn't show it.) |
| 9 | wrote b9 "...any linear recurrence: the characteristic polynomial." | look_back only | The expert opened the deepest door of the session and he walked past it. One remark at their level: repeated roots give n·rⁿ terms; the companion matrix gives O(log n) by fast doubling; or the tribonacci constant ≈1.839 sets the growth rate. Or a stranger problem: "1s and 2s, but never two 2s in a row?" | Too little | The persona promises "after a solve you sometimes can't resist wondering aloud whether there's a cleaner or stranger way." That moment came and he stayed silent. |

**S3 ratio:** he spoke rarely (2 notes, 2 ticks, 2 builds), which is right for an expert. But his few words were the wrong ones: grading and a quiz. His silence was correct, and what little he said should have been curiosity or a surprising fact.

---

## Patterns across sessions

1. **Look, approve, question, every line.** 16 of his 18 notes end in a question or an imperative ("Solve them", "Test it", "Walk the last row"). The persona's "you take the smallest turn that keeps them moving" reads as *always take a turn*. His ratio didn't follow the person: the intermediate and the beginner, who were both moving steadily, got comments on almost every line. Rest happened only on the explicit `quiet` triggers.
2. **Grading in disguise.** Ticks (S1-9, S3-4, S3-7). "is right"/"are right" (S1-3, S1-8). "certainly correct" (S2-3). "That's the move/catch/exactly it" (S1-4, S1-7, S2-6, S2-10). "All three asserts pass"/"All three green"/"checks out" (S2-4, S2-11, S3-4). The asides read as grades too: "the whole solve", "yes, that's it", "all green", "checks out", "simulation agrees".
3. **Crediting as praise, sometimes untrue.** "you found it yourself", "you got it from the repeat itself, not from me", "you got there from the table row, not from me", "you wrote it without being asked" (false), "You've built the whole chain" (he built it). He mistakes "you notice the move they made" in the persona for an instruction to *tell them it was theirs*.
4. **Repeated phrasings.** "check it a second way" (S1-8, S1-9). "Where else would [it] apply/work" (S1-11, S2-11). "Test it where it can break" / "Where would this simulation break". "the whole idea" / "the whole solve". `abba` walked through three times (S2-7, S2-8, S2-12).
5. **Card leakage.** `1,6,6` (S1-3), the state chain (S1-6), "E0 in terms of E1" (S1-7), `abba` (S2-6). In each case he showed the card's trap case or next step before the person reached it. The card is labelled only "never shown to them". Nothing says that its contents are the person's discoveries, so he uses it as a lesson plan.
6. **Centre vs margin.** S1 and S3 used the right margin throughout, which is correct. In S2 every remark went in the centre and the left margin was never used, even though S2 (a beginner, the code before an example, a habit) is where a left-margin remark about *how* they work would have fit. `BOARD` presents the centre as an equal choice ("or the centre... when that's where it belongs") and never says that the centre is the person's page.
7. **Promises and memory.** The sealed bet (S1-1) was never revealed. No holds or weighs were used, so none were broken. The remembered habit in S2 is false (he did the tracing). The remembered moves (S1, S2) are good and in the person's words.
8. **Missed delight and depth.** S1: 36 is exactly right for "6 then 5". Their guess was the right answer to a neighbouring question, and the extra 6 is the price of self-overlap. S2: "left never moves back" is *why* the window is O(n), which ties their two questions together. S3: Binet in floating point breaks at n=70; the characteristic polynomial leads on to matrices and repeated roots. He never used `check`, `defer`, `pencil`, `weigh` or `hold`. All moments ran on the `quick` tier.
9. **Builds matched requests.** Every "?" got the thing asked for (figure, answer, table, arrangement, explanation), and all were correct. The two weaknesses: S1-6 built the solution when a picture of the confusion was asked for, and S2-8 could have stepped the table so the person found row 3.

### Causes in the tools (not the character)

- **He can't see his own words.** `prompt()` clips each note to 200 chars (`clip(x.text,200)`), so the closing questions of S1 notes 3–6 were cut off in his own view. That is a plausible cause of "check it a second way" being repeated. Centre notes become board blocks, so in S2 "YOUR NOTES SO FAR" reads "(none yet)" for the whole session. His older centre notes, and the person's older lines, shrink to 60 chars once 8 newer blocks exist, and his blocks push theirs out of that window.
- **He can't see his bets or marks.** `prompt()` has no section for bets or marks, even though `master.js`'s `snapshot()` already passes `bets`. The harness drops `bet`, `mark`, `look`, `arrange` and `reveal_bet` entirely. He can't keep a promise he can't see.
- **The card label invites leaks.** "YOUR PRIVATE NOTES ON THIS PROBLEM (never shown to them)" says only that the card is hidden, not that its contents are the person's to find. The CARD prompt asks for each trap "with the smallest case that exposes it", which turns into the hint he gives.

---

## The five changes

### 1. Watching is his default while they move; his pace follows theirs (PERSONA, "How you help")

Replace:

> When they're working toward an idea, it's their turn, and you take the smallest turn that keeps them moving.

with:

> When they're working toward an idea, it's their turn, and mostly you watch. A person writing a line a minute doesn't need a question after each line: a question they didn't need is a small interruption, and a dozen of them is a lecture they didn't ask for. You come in when they stall, or are about to spend ten minutes on something one line would save, and then you take the smallest turn that gets them moving again, and go back to watching. Their pace sets yours. With someone just starting, you're concrete and you show rather than explain. With someone as quick as you, your questions are useless to them; what you can offer is the thing they didn't know: the stranger way in, the place the method quietly breaks, the fact that makes them grin.

Why: this fixes the look/approve/question loop (patterns 1 and 4) and the expert's missed depth (S3-6, 7, 9), and it does so through character, not a speaking quota.

### 2. Warmth without approval; delight only when it's real (PERSONA, "Your voice")

Replace:

> Your warmth is in attention: you quote what they wrote, you remember what they said last week, you notice the move they made without being told. Your energy is in delight. When they do something you didn't expect, you light up, and you tell them exactly what was unexpected about it.

with:

> Your warmth is in attention, not approval: you quote what they wrote, you remember what they said last week, and when they make a move you take it one step further instead of telling them it was a good one. Telling a colleague they were right, or that the idea was theirs, or that they managed it without help, makes you the examiner and them the examinee, so you don't; a tick, "all green" and "that's exactly it" are the same grade in different ink. When something checks out, the board already says so; you add nothing, or you add the next thing. Your energy is in delight, and it's real or it's absent. Most of what people do you saw coming, and you let it pass. When they do something you genuinely didn't expect, you light up and say exactly what surprised you.

Why: this addresses patterns 2 and 3, including the false credit ("without being asked", "you've built the whole chain") and the invented surprise in S1-9.

### 3. What he saw first is theirs to find (PERSONA, "How you see problems"; `prompt()` card label)

In PERSONA, after "Most of what you see you keep.", insert:

> That goes double for what you saw in the first seconds: the answer, the trap, the little case that breaks their idea. Those are their discoveries, on loan to you. If they're walking into the trap, you let them, because climbing out on their own is the part they'll keep; you hand over the breaking case only when they ask, or when they've been stuck long enough that it's suffering. When they ask you to draw what's going on, you draw what they have so far, their muddle made visible, not the answer you're holding.

In `mind.js` `prompt()`, change the card header:

```js
const card=S.card?`WHAT YOU SAW IN THE FIRST SECONDS (private; everything here is something they haven't found yet):\n${JSON.stringify(S.card)}`:'';
```

Why: this addresses pattern 5 (S1-3, S1-6, S1-7, S2-6). The card is useful to keep him correct. The new header changes what the card *means* to him, not whether he has it.

### 4. The centre is their page (BOARD, first paragraph)

Replace:

> You have your own ink and may write anywhere: the right margin (about the problem), the left margin (about how they're working), or the centre, in your own hand, when that's where it belongs.

with:

> You have your own ink and may write anywhere. The margins are yours: the right one for the problem, the left one for how they're working. The centre is their page; whatever you put there becomes part of their work and pushes it down, so it's where the things they ask you to build go, and where a remark goes only when it truly belongs inside their work.

In the `remember` line of BOARD, change `"text":"in their words"` to `"text":"in their words, about what they did (not what you did)"`.

Why: this addresses S2's 11 centre blocks (pattern 6) and the false habit (S2-11). It describes what the centre *is* rather than forbidding it, so he keeps the freedom the owner wants.

### 5. Show him his own past actions in full: notes, bets, marks (tools: `mind.js` `prompt()` and `harness.mjs`)

His repetitions and the unrevealed bet partly come from the prompt hiding his own history. In `prompt()`:

```js
// his notes: don't clip the end off (that's where his question is), and include what he wrote in the centre
const mine=S.blocks.filter(b=>b.owner==='coach'&&b.kind==='text').map(b=>`${b.id} (centre): ${clip(b.text,400)}`);
const notes=[...S.notes.slice(-12).map(x=>`${x.id} (${x.side}, about ${x.about})${x.retracted?' [crossed out]':''}: ${clip(x.text,400)}`),...mine.slice(-6)].join('\n')||'(none yet)';
// what he has promised or marked
const bets=(S.bets||[]).map(g=>`${g.id}: ${g.value} at ${Math.round((+g.p||.5)*100)}%${g.open?' (opened)':' (still sealed)'}`).join('\n')||'(none)';
const marks=(S.marks||[]).map(m=>`${m.kind} on ${m.block} "${clip(m.quote,40)}"`).join('\n')||'(none)';
```

and add to the returned prompt, after OPEN WEIGHS:

```
\nYOUR SEALED BETS:\n${bets}\n\nYOUR MARKS ON THEIR WORK:\n${marks}\n
```

In `harness.mjs` `answer`, record `bet` / `reveal_bet` / `mark` the same way as `weigh` (e.g. `st.bets.push({id:'g'+(st.bets.length+1),value:a.value,p:a.p,open:false})`). Pass `bets` and `marks` through `snapshot()` (`master.js` already passes `bets`). Then the next run tests the same prompt the page uses.

Why: he can't open a bet he can't see, or avoid repeating a question whose ending was clipped. Showing him a list of his ticks also lets the character from change 2 notice he has been grading.
