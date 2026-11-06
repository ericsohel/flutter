# Flutter: brainstorm (2026-11-06)

Written after reading `persona.md`, `body.md`, both feedback files, `changes-since-feedback.md`, and the `chalkboard.html` engine (`BF`, `weigh`/`hold`/`lift`/`lookBack`/`retract`, `uText`/`uCode`/`stageRules`/`runAll`, the dice session and `vision()`).

## The stance behind everything below

1. **Magic comes from the board understanding you, not from effects.** The best moment in the vision demo isn't the animation. It's a vague sentence turning into a spec with the `"pwwkew"` trap in it. Spend effort on understanding; keep motion as it is.
2. **Attention comes before speech.** A living mind looks before it talks. The butterfly should move the instant the model decides to attend, while the words are still being generated. That one rule hides latency and reads as life.
3. **One voice.** However many agents run behind the board, the person meets one coach and one tool. Extra agents work offstage.
4. **Guardrails go in the tool layer, not the prompt.** "The idea is theirs" has to be something the coach *can't* break, not something it's asked not to.
5. **Measure thinking, not usage.** Success is the coach saying less each month while the person spots more on their own.

Effort: **S** is up to a few days, **M** is one to two weeks, **L** is more than that.

## Top 10 overall

| # | Idea | Section | Effort |
|---|---|---|---|
| 1 | Real model loop: Opus 5.5 streaming board tools, with a silence gate | 5.3, 5.4 | L |
| 2 | Hard guardrails: tool permissions, a hidden reference solution, a leak check | 5.6 | M |
| 3 | Attention before speech: the body moves on intent, words follow | 1.1 | S |
| 4 | Guess first, held until the evidence lands in the distribution | 1.3, 2.1 | M |
| 5 | Smallest failing input, found by the board | 1.4 | M |
| 6 | Verified specs: tests checked against a brute-force oracle before you see them | 4.2 | M |
| 7 | An event-log store: persistence, replay, branches and metrics from one source | 4.4 | M |
| 8 | Move library in the person's own words, with spaced cold opens | 2.4, 2.5 | M |
| 9 | Hint ladder with fading, logged per problem | 2.2 | S |
| 10 | Transfer probes plus a silent month-end problem, to tell whether they're improving | 2.7, 2.9 | M |

---

## 1. Making the experience feel magical

### 1.1 ★ Attention before speech · S
**What.** As soon as the model starts a tool call (`point`, `write_note`), the butterfly sets off toward the anchor. Words start writing when the text tokens arrive. Flight takes about 600–900 ms, which is roughly the model's time to first token.
**Why.** Latency stops feeling like loading and starts feeling like someone turning their head. It's also honest: the gesture *is* the decision to attend.
**On the board.** You stop typing. Two seconds later the butterfly lifts, curves to the right lane beside your third line, and the question starts writing as it lands. There's no spinner anywhere, ever.

### 1.2 ★ Orientation as a tiny signal · S
**What.** The butterfly turns its head and body toward what you're doing (a selection, a running test, the line you're editing) without flying.
**Why.** Turning to look is the cheapest sign of life there is, and it doesn't interrupt. It also lets him stay still during flow while not looking dead.
**On the board.** You select `seen[ch]`. At the margin, the butterfly rotates 20° to face it. Nothing else moves.

### 1.3 ★ The guess lands in the distribution · M
**What.** A held guess (the `hold` glow) settles when a simulation or proof produces the real answer. The guess physically travels to that answer: your "20" flies down and becomes a vertical chalk tick on the histogram.
**Why.** This is the most memorable moment Flutter can offer, and it's pure calibration. Your number, inside reality's spread, with no verdict attached. The person sees whether they were surprised before anyone tells them.
**On the board.** The 10,000-run histogram draws. The glow on "20" lifts off the word, arcs into the chart, and settles as a thin warm line at x = 20, labelled "your guess, 60%". The coach adds one line: "Inside the bulk. Your 60% was underconfident." No burst.

### 1.4 ★ The board finds the smallest failing case · M
**What.** When the person's code passes the visible tests, the board quietly fuzzes it against the hidden brute-force oracle (4.2). If it fails, it shrinks the input to the smallest failing case, in the style of Hypothesis, and writes that case as a single line under the code.
**Why.** "Name the smallest failing case, not the fix" is already in the persona. Having the board find it in seconds makes "check before you trust" tangible, and it feels like the board itself is clever.
**On the board.** Four green dots, then a pause, then a fifth dot appears hollow, with `longest("abba") → 3, expected 2` in graphite. The butterfly turns toward it but says nothing for 20 seconds.

### 1.5 Requests turn into the thing they ask for · M
**What.** When you type a request ("simulate 100 dice"), its words don't stay as a chat line. They shrink into the caption of the object they produced, and the code grows out of the space where they were.
**Why.** It removes the chatbot feel. You asked the board, and the board became the answer. Nothing is left over to scroll past.
**On the board.** "simulate rolling 100 dice; count the 5s" shrinks to 13px graphite above the code box: *simulate 100 dice*. The box draws itself in from that line.

### 1.6 Objects never redraw, they move · M
**What.** Every rearrangement is a FLIP transition of existing elements: grouping, splitting, branching, zooming. Generalise `glideTogether` into a single `arrange(ops)` that animates any layout change.
**Why.** Continuity of objects is what makes a surface feel physical. A redraw feels like a page reload.
**On the board.** "Put these side by side" makes the two figures slide into one row in 500 ms, with eased motion and no fade.

### 1.7 A held idea survives the night · S (once persistence exists)
**What.** An idea he `hold`s at the end of a session is still glowing faintly the next time the board opens.
**Why.** It's the clearest sign that the coach and board remember, and it sets up the session's first move.
**On the board.** You open Flutter on Thursday. Tuesday's "work backwards from the last roll?" sits at the left margin with its warm glow. The butterfly is resting beside it.

### 1.8 He bets too · S
**What.** When he asks you for a guess, he writes his own sealed guess (folded, unreadable) in the right lane, and reveals it alongside yours when the evidence lands.
**Why.** It turns calibration into a shared game between equals, which is the Jane Street habit, and puts his honesty on the line. Sometimes he'll be the one who's further off.
**On the board.** A small folded note marked "mine, 70%". After the histogram, it unfolds: "18". Then one line: "You were closer."

### 1.9 Restraint rules (write these down as a spec) · S
- At most one moving thing besides your caret.
- No coach motion within 1.5 s of a keystroke.
- Notes write at reading speed (about 30 characters per second), never a flourish.
- One surprise per session at most, and it comes from content (a counterexample, a link to last week), never from effects.
- Any diagram animation runs once, then rests. Replays are on request.

**Why.** Every pleasure the user has kept so far came from removing things. This turns that taste into a checklist the model's tool executor enforces.

---

## 2. Aiding learning

The key principles: **generation** (you produce before you're shown), **retrieval at spaced intervals**, **productive failure** (struggle first, then the canonical idea), **calibration**, **fading** support, **interleaving** problem types, **self-explanation**, and **transfer** to disguised problems. Pólya's four phases are the coach's internal map, never a visible checklist.

### 2.1 ★ Guess first, always, with odds · S
**What.** Before any real computation or before running code, the coach asks for a number *and* a confidence. Every bet goes into a ledger: question, guess, confidence, outcome.
**Why.** Estimating first is the strongest calibration habit, and the ledger becomes a real measure of judgement over months (Brier score, a reliability curve).
**On the board.** "Guess first: a number, and how sure." You type `~20, 60%` inline. No buttons; the board parses it, and it gets the `hold` glow.

### 2.2 ★ Hint ladder with fading, logged · S
**What.** Make the persona's ladder explicit in the engine: rung 0 is waiting, then a general question, then a specific question, then a hint, then one worked step. The rung reached is logged per problem.
**Why.** "Not too much and not too little" becomes measurable. The average rung should fall over weeks; if it doesn't, the coach is helping too much.
**On the board.** Invisible to the person. In the monthly look-back (2.9) you see "rungs used: March avg 2.4, April 1.6".

### 2.3 Productive failure on new kinds of problem · S
**What.** When a problem needs a technique the person has never met, the coach withholds it until there's at least one honest attempt on the board. Only then does it offer a contrasting case.
**Why.** Research on productive failure finds that people who struggle first understand the canonical method better afterwards, even though the struggle looks wasteful.
**On the board.** The person tries brute force. The coach doesn't name "sliding window". He asks: "When the window breaks at `abca`, what do you already know about `bca`?"

### 2.4 ★ The move library, in their words · M
**What.** At the end of each problem, during look-back, the person writes one line: the move worth keeping, in their own words. That line becomes a card in their library, linked to the problem.
**Why.** Self-explanation is one of the most reliable learning effects there is, and their phrasing is far easier for them to retrieve than Pólya's. The library becomes their book, not his.
**On the board.** The coach asks, "What's the move you'd keep?" You write "if two windows overlap, reuse the overlap". It settles into the left lane, then drifts to a "moves" shelf off-screen.

### 2.5 ★ Cold opens: retrieval inside a fresh problem · M
**What.** Each session starts with a small problem chosen because it needs a move from the library that is due for review (spacing roughly 1, 3, 7, 21 and 60 days). The move isn't named.
**Why.** Spaced retrieval is the most robust finding in learning science. Doing it inside a problem, rather than with a flashcard, trains recognising *when* a move applies, which is the hard part.
**On the board.** A three-line puzzle waits on the board. If you solve it using the move, the card's interval doubles silently. If you don't, the coach waits, then asks "Have you seen this before in a different form?"

### 2.6 Interleaving and "what kind of problem is this?" · S
**What.** The problem queue mixes types (probability, DP, graphs, estimation). At the start the coach sometimes asks for a one-line classification before any work.
**Why.** Blocked practice feels good and transfers badly. Choosing the method is the skill interviews and research actually test.
**On the board.** "Before you start: which earlier problem is this most like?" A faint link line appears only after the person names one.

### 2.7 ★ Transfer probes · M
**What.** Weeks after a move is learned, the Librarian (5.5) picks an isomorphic problem in a different domain, such as dice rephrased as queues. It logs whether the person spots the move without help, and how long it took.
**Why.** Transfer is the actual goal of "a better thinker in six months", and the only honest test of it is a disguised problem.
**On the board.** Nothing special during the problem. Afterwards, during look-back, if they made the link the coach draws one faint line to the old problem's card: "Same move as the coupon problem in March."

### 2.8 Look-back that's worth doing · S
**What.** Look-back has four short parts: check the result another way, see it at a glance, name the move (2.4), and say where else it would work. It uses `lookBack` over the *person's* moves (the second body review flagged this), not the coach's diagram.
**Why.** It's the phase most people skip and the one where generalisation happens.
**On the board.** The butterfly flies slowly up your column and touches the three places you made a move. Then one question on the right: "Where else would this work?"

### 2.9 ★ Telling whether they're improving · M
**What.** A small set of signals, all derived from the event log:
- **Unprompted moves:** heuristics used before the coach mentioned them.
- **Hint rung:** the average rung reached per problem (2.2).
- **Calibration:** Brier score and a reliability curve from the bet ledger.
- **Time to first example:** how quickly they test a concrete case.
- **Transfer:** success on disguised probes (2.7).
- **Silent problem:** once a month, a problem solved with the coach fully dismissed, compared with last month's.
**Why.** These measure thinking rather than engagement. The silent problem is the cleanest: it is the person without the crutch.
**On the board.** Once a month, after the silent problem, the board draws one small chalk figure: the reliability curve, plus three numbers against last month. There's no daily dashboard.

### 2.10 Habits worth breaking, with evidence · S
**What.** The coach notices recurring patterns, such as writing code before any example or skipping the check, and keeps a count per habit with links to the moments.
**Why.** Naming a habit once, with three dated examples, works better than nagging every time.
**On the board.** On the left, once: "Third time this month the code came before an example. Here's March 4 and March 11." The two dates are links.

---

## 3. A better UI

### 3.1 ★ Who you're talking to is decided by the first character · S
**What.** A line starting with `?` addresses the coach. A line starting with `/` (or a plain imperative such as "simulate…") addresses the board. Everything else is your work, which nobody acts on, only notices.
**Why.** Clear ownership is the UI side of the guardrails. The model never has to guess whether "maybe sort first" is a request or a thought. It also replaces calling him by double-click (the body review asked for `?`).
**On the board.** `? why does this fail on abba` writes in faint italic, and the butterfly comes. `/ side by side` is graphite and takes effect at once.

### 3.2 Coach notes age · S
**What.** Once you've moved past a coach note (you've written two more blocks), it fades to about 45%. Your own work never fades.
**Why.** The brightest thing on the board stays your work, which was the coach's own request about the light. The margins stop accumulating clutter.
**On the board.** Old questions sit faint like pencil. Hovering over one brings it back to full.

### 3.3 ★ Path view (zoom out) · M
**What.** A semantic zoom: at about 30% scale, blocks shrink to their first line, struck-through attempts stay visible as faint lines, moves show as small marks, and branches show as splits.
**Why.** It gives the look-back a map and makes the path, not just the answer, the thing you see.
**On the board.** Pinch or press `Esc`, and the session becomes one tall chalk strip: problem, two dead ends, branch, solution, held guess. Click anywhere to dive back in.

### 3.4 Branches · M
**What.** "Try another way" forks a block. The new attempt sits beside the old one, and the abandoned one dims but never disappears.
**Why.** Comparing two approaches is how good engineers decide. The vision demo's side-by-side editors show the value.
**On the board.** Two columns under one heading, each with its own test dots and timing line.

### 3.5 Sticky unknown · S
**What.** When the problem statement scrolls off the top, one faint line stays pinned there: the unknown, as the person underlined it.
**Why.** "What is the unknown?" is Pólya's first question. Keeping the answer visible prevents solving the wrong problem.
**On the board.** At the top, in 13px graphite: *length of the longest substring with no repeats*.

### 3.6 Hand sketching with a pen or trackpad · L
**What.** Freehand chalk strokes in the centre. The board recognises boxes, arrows and trees, and tidies them into the diagram kit *only on request*, keeping the person's layout.
**Why.** "Draw it" is half of Pólya. Today `/draw a -> b` is text standing in for a pen.
**On the board.** You draw three wobbly boxes and arrows. `/tidy` makes them straighten in place: same positions, same order, cleaner strokes.

### 3.7 Colour only for meaning · S
Adopt the palette study: one warm accent for held ideas and the coach's light. Correct is teal and wrong is vermilion (green against rose collapses under deuteranopia). Ticks and crosses always differ in shape. Adopt type system B with Newsreader pinned at `opsz 14`, weight 420, matched by x-height to Instrument Sans.

### 3.8 Accessibility and calm motion · S–M
`prefers-reduced-motion` turns flights into 200 ms crossfades and beams into underlines. Every gesture gets a text equivalent for screen readers ("coach points at line 3: `seen[ch]`"). Full keyboard use. And stop the butterfly's render loop while he's still: the board review asked for this, and it saves battery.

### 3.9 Remove
- **The hesitation wavy underline.** It's the board holding an opinion, which the board says it must never do. Pass the signal to the coach, who usually ignores it.
- **The repeated-term flash link.** Noise. Keep the data for the Librarian.
- **Choice buttons for bets.** They look like app UI. Parse the bet inline (`~20, 60%`).
- **The dashed `mark` line from the coach to a word.** The beam replaces it.
- **The hint overlay and the "again" button** in the real product.
- **The light trail on fast flights.** Keep it only if you want it; a flight already reads without it.
- **Box captions** such as "your solution" once the person knows the editor. Show them only the first time.

---

## 4. A more useful app

### 4.1 ★ Bring any problem · M
**What.** Paste text, a screenshot or a URL, and the board turns it into a spec (statement, examples, constraints) using the vision flow. Curated starting sets: the Jane Street monthly puzzles archive, Project Euler, Mosteller's *Fifty Challenging Problems in Probability*, Putnam problems, and estimation drills. Don't scrape LeetCode. Write original specs in that style instead.
**Why.** The person's real problems (interview prep, coursework, work) are what they'll come back for.
**On the board.** A photo of a probability puzzle becomes typed text with its unknown underlined, plus a faint "is this what it asks?" for the person to confirm before anything else happens.

### 4.2 ★ Verified specs and tests · M
**What.** For every problem the system writes, offstage, a reference solution and a brute-force oracle. Tests are shown only after the reference and oracle agree on them and on about 1,000 random inputs. The reference stays hidden.
**Why.** A wrong test is the fastest way to destroy trust in the board. The hidden reference also powers fuzzing (1.4) and the leak check (5.6).
**On the board.** Nothing visible, except that tests are always right. If verification fails, the board says plainly: "I couldn't verify test 3. It's marked unverified."

### 4.3 Interview mode · M
**What.** A timed session where the coach plays a quiet interviewer, asking only what a good interviewer would. Afterwards, a replay annotated with time spent per phase: understanding, planning, coding, checking.
**Why.** The most common real-world use, and the replay shows habits ("eleven minutes coding before any example") better than any advice.
**On the board.** A faint timer at the top edge. Afterwards the path view (3.3) shows each phase as a coloured band in the left margin.

### 4.4 ★ Everything is an event log · M
**What.** Store the session as an append-only log of events (keystrokes coalesced into blocks, deletions, runs, coach actions, bets) in local-first storage such as IndexedDB with Yjs or Automerge, synced when signed in.
**Why.** One source gives you persistence, undo, branches, replay, export, metrics (2.9) and memory (5.7). It also fixes "deleted words vanish" and "nothing survives a reload".
**On the board.** Reloading changes nothing. A timeline scrubber in path view replays how the board was built.

### 4.5 Export · S
Markdown with math and code, figures as SVG, code as a `.py` file with its tests, and a one-page "look-back card" (problem, path, the move, the bet against the outcome). Later, a shareable read-only replay link.

### 4.6 Research mode · L
**What.** For open problems lasting several sessions: a conjecture log (open, evidence for, refuted, proved), experiments stored with their code, and the Librarian finding related papers and known results on request.
**Why.** The same habits (special cases, guess and check, look-back) carry over to real research, and the board already holds the right objects.
**On the board.** A pinned list on the left: "C1: holds for n ≤ 12 (sim) · C2: refuted by n = 7". Each entry links to its evidence.

### 4.7 Laptop, tablet and phone do different jobs · M
- **Laptop:** the main surface for solving and code.
- **Tablet with a pen:** sketch-first solving (3.6) for probability and geometry.
- **Phone:** not a solving surface. It's for the day's cold open (2.5) as a one-minute puzzle, placing bets, and reading look-back cards.

### 4.8 Pair mode · L (later)
Two people at one board with one coach, who keeps track of whose move was whose and addresses them by name. Useful for study partners and mock interviews. Build it only after the single-person loop is excellent.

---

## 5. Fully alive agents with bodies

### 5.1 ★ The action vocabulary · M
All of these are model tools, executed by the board. Anchors are stable block IDs plus a text-quote selector (`{block, exact, prefix, suffix}`, as in W3C Web Annotation), which fixes "marks land on the first match".

| Group | Tools | Who may call them |
|---|---|---|
| Speak | `write_note(lane, anchor, text)`, `retract(note)`, `ask_bet(question)`, `seal_bet(value, p)` | coach |
| Attend | `look(anchor)`, `point(anchor)`, `weigh(a, b, p)`, `hold(anchor)`, `lift(anchor)`, `look_back(anchors)`, `rest()` | coach |
| Mark | `mark(anchor, kind: underline/circle/tick/cross)` | coach (centre column: marks only) |
| Make | `spawn_spec(problem)`, `spawn_editor(spec, tests)`, `run(code, inputs, timeout)`, `fuzz(fn, oracle)`, `simulate(code, n, reduce)`, `chart(data, kind)` | board, on request |
| Draw | `figure(scene)`, `animate(figure, steps)`, `tidy(sketch)` | board, on request; coach for his own figures in the right lane |
| Arrange | `arrange(ops)`, `branch(block)`, `link(a, b)`, `zoom(region)` | board, on request |

Every tool returns a result, including failures ("timeout after 2 s"), so the model sees the world as it is.

### 5.2 ★ A figure description language, not SVG · L
**What.** The model writes a small declarative scene (nodes, edges, cards, dice, axes, tokens, and steps for animation). The board renders it in chalk with `drawIn`, and token steps with `ride`.
**Why.** Generating raw SVG produces inconsistent, cluttered pictures. A small grammar keeps every figure in the house style and makes "moving diagrams" one tool call instead of hand-written code like `flowFig`.
**On the board.** "Draw how `get(key)` flows through an LRU" becomes `{nodes: [...], edges: [...], steps: [{token: "k", path: [...]}]}`. The board draws it stroke by stroke and the butterfly rides the token.

### 5.3 ★ Architecture · L
1. **The board emits semantic events,** not keystrokes: `block_committed`, `paused(ms)`, `deleted(text)`, `test_result`, `request`, `bet`, `selection`.
2. **A cheap gate model** (Haiku 5.5) reads each event with a compact state and decides: stay silent, update notes privately, or wake the coach. Most events stop here.
3. **The coach** (Opus 5.5, streamed) receives a cached prefix (persona, problem, hidden reference, learner digest) and the recent board state, and replies with tool calls. The board executes them *as they stream*: flight starts at `tool_use` start (1.1), and text writes as tokens arrive.
4. **Code runs in a disposable worker** (Pyodide). The worker is killed on timeout and respawned, fixing "one infinite loop freezes everything".
5. **Interruption:** a keystroke in the centre cancels any in-flight coach stream. The half-written note fades out, and the butterfly returns to rest (5.8).

### 5.4 ★ When he speaks and when he stays silent · S
**What.** Silence is a real tool (`rest(reason)`) that the model must choose explicitly; the reason is logged, never shown. Speaking has a budget (for example, at most one unprompted note per three minutes of work), and the budget is waived only for the person asking or for a costly flaw.
**Why.** Without an explicit silent option, models fill space. A budget makes "silence is the default" a property of the system.
**On the board.** Mostly nothing. That's the point.

### 5.5 ★ Several agents, one voice · M
- **Coach** (visible): the only voice on the board.
- **Board** (visible, but no opinions): executes requests and reports facts in graphite ("ran in 9 ms", "couldn't verify"). It never comments on the work.
- **Skeptic** (hidden): checks each coach note before it's shown. Is the claim true (it runs code to check)? Does it give away the key idea? If it's unsure, the coach uses `weigh` instead of stating the claim.
- **Librarian** (hidden): reads the learner's memory and problem history, and hands the coach one related past problem or due move at the right moment. It never speaks.

**Why.** The extra agents raise quality without making the room crowded. A visible skeptic would be a second butterfly, and that's a cut.

### 5.6 ★ Guardrails: the idea stays theirs · M
- **Permissions:** coach tools can't insert text into the centre column, only marks. `tidy` is checked by a diff (same nodes, same edges, only geometry changes), so a sketch can never be corrected.
- **Leak check:** each problem has a hidden list of key insights. The Skeptic scores each outgoing note against it. A note that reveals an insight above the current hint rung (2.2) is sent back for rewriting.
- **Solutions only on request:** a full solution requires an explicit `? show me the solution` after an honest attempt, and even then he asks "Sure? You were close." once.
- **Board requests are literal:** "simulate this" never adds "and here's the fix".

### 5.7 Memory across sessions · M
**What.** A structured learner model, not chat logs: moves (in their words, with evidence and spacing schedule), the bet ledger, habits with dated examples, problem history, and held ideas. The coach reads a one-page digest at session start.
**Why.** Memory makes him a person rather than a feature. A structured store keeps it small, inspectable and correctable.
**On the board.** A "what he remembers" page the person can read and edit. Deleting a line really deletes it.

### 5.8 ★ What "alive" means in behaviour · S–M
- **He keeps his word.** "I'll come back to this" means a `hold`, and he does come back.
- **He changes his mind in public.** `weigh` stays visible until evidence settles it, then he either confirms or `retract`s.
- **He has his own curiosity.** While you're in flow he may work a side calculation offstage, kept ready but never shown unless it becomes useful.
- **He gets interrupted like a person.** You start typing, he stops mid-sentence, and the partial note fades.
- **He's affected by your state, not a timer.** Long pause plus deletions plus circling means stuck. A long pause after a clean line means thinking.
- **He gets quieter over the months.** The speech budget shrinks as the metrics in 2.9 improve.

### 5.9 The board knows it's a tool · S
It acts only on requests, reports facts, says "can't" plainly ("Charts of more than 50,000 points are too slow; sampling 5,000."), and keeps history. Its only voice is small graphite captions under objects it made.

### 5.10 An evaluation harness · M
**What.** Record real sessions as event logs and replay them against any new prompt or model. Score: leaks, interruptions during flow, notes per minute, rung used, factual errors caught by the Skeptic.
**Why.** Without it every prompt tweak is a guess, and restraint is the first thing to break.

---

## The next three builds

1. **The real coach loop.** Semantic events → Haiku gate → Opus 5.5 with the Speak, Attend and Mark tools and `run` → streamed execution with attention before speech, `rest` as a tool and interruption. Include the worker timeout and quote anchors. Done when a fresh problem (not LRU, not dice) gets sensible questions, long silences, and a correct `weigh` on a real uncertainty. *(5.1 partly, 5.3, 5.4, 1.1, 1.2, 3.1)*
2. **Verified problems and a board that finds things.** Bring a problem → spec → reference and oracle offstage → verified tests → editor → fuzz for the smallest failing case. Add the leak check, which needs the hidden reference. Done when a pasted interview problem gets correct tests and `abba` turns up on its own. *(4.1, 4.2, 1.4, 5.6, 5.5 Skeptic)*
3. **Memory and the long game.** Event-log storage, held ideas surviving the night, the bet ledger with the guess-lands-in-the-distribution moment, the move library in their words, and cold opens. Done when Thursday's session opens with Tuesday's idea and a problem that quietly needs Tuesday's move. *(4.4, 1.7, 1.3, 2.1, 2.4, 2.5)*

The figure description language (5.2) comes fourth. Until then, keep the hand-written figures from the vision demo for simulations.

## Cut or refuse

- **Praise, celebration, streaks, XP, badges, leaderboards.** It's "Great job!" in another form.
- **A chat sidebar.** The board is the conversation.
- **Autocomplete or inline suggestions in the centre column.** It takes the idea before they have it.
- **More than one visible agent.** The Skeptic and Librarian stay offstage.
- **A daily progress dashboard.** Monthly, after the silent problem, and nothing more.
- **Sound effects.** Possibly one optional, very quiet chalk tick, off by default. Nothing else.
- **A face or expressions on the butterfly.** His meaning is in where he goes and what he lights.
- **Push notifications that nag.** At most one a day for the cold open, and only if the person turns it on.
- **Voice conversation for now.** Interesting later; speaking aloud breaks the quiet board and makes interruption awkward.
- **Scraping LeetCode or other paid problem sets.** Write original specs in that style.
- **Growing brighter as he's needed less.** He asked for the opposite, and he was right.
