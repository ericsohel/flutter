# Flutter: making it alive, visual, and fully powered (research, 2026-11-06)

Three linked questions:
1. How can the coach feel like *someone*, and the session feel alive, while the person drives?
2. How can thinking be made visual without spectacle?
3. How far can this sandbox go with every capability it allows?

Read before writing: `persona.md`, `body.md`, both feedback files, `board-persona.md`, `brainstorm.md`, `changes-since-feedback.md`, the "person drives" memory, `coach.js` (the live board), the `engine.js` API, and every capability type definition (`sample`, `db`, `room`, `artifact`, `assets`, `downloads`, `files`, `mcp`, `comments`, `user`, `permissions`).

One experiment was run (`coach/research/alive-proto/`): a figure language was drafted and tested on two model tiers (§4.3).

Effort: **S** is a day or two, **M** is about a week, **L** is more. **⚠ lead** marks anything that could take the lead from the person.

---

## 1. Verdict

**Aliveness is contingency plus continuity plus honesty, not motion.** People attribute a mind to a thing that:
- reacts *to them* quickly (contingency),
- is the same someone across time (continuity),
- visibly changes its beliefs for reasons (honesty).

Heider and Simmel's triangles were enough for a mind. Luxo Jr. has no face. What made both read as alive was *timing and reasons*, not detail. Flutter already has a good body. What it lacks is a nervous system:
- **Reflexes** that answer the person in under 200 ms without a model call.
- **A two-speed mind**: a quick glance, then a slow word.
- **A ledger of promises and beliefs** that he visibly keeps.

**Visual thinking should run on two rails, both pulled by the person.**
1. **The coach sketches in his margin** with a tiny figure language. It is semantic JSON with no coordinates; the board lays it out. Both model tiers emitted it correctly in a one-pass test (§4.3).
2. **The board shows the person's own code and maths on request**: values beside lines, a variable watched over steps, a distribution, a sweep up the ladder of abstraction.

Steps advance only when the person presses a key. Numbers in any figure come from the board running code, never from the model's head.

**The biggest unlock in the sandbox is `sample` with page `tools`.** It lets the coach call the board himself (run code, simulate, find the exact quote) *before* he speaks. That turns "check before you trust" from persona text into behaviour, and it enables the most alive moment available: changing his mind in public, with evidence.
- Next in value: `db` as an event log (memory, held ideas surviving the night, a promise ledger) and `sample` images (he can see a sketch the person draws).
- Then `downloads` (a look-back card).
- Everything else (`room`, `mcp`, `files`, `artifact`, `comments`, `assets`) is real but second-order. Pair mode is the best of those, and it comes later.

**New brief (2026-11-06): the board builds anything the person asks for.** The user describes Flutter as *"an interactive magical feeling problem solving environment with near zero unneeded friction and a coach that guides thinking."* The person can now ask the coach to build anything (move things, draw a diagram, run a Python script, explain a concept), and he does it. Asked, he builds. Unasked, he still only guides. §5.0 designs this:
- one small set of board tools, offered to `sample`;
- **two tool lists**, so that centre-column writes are physically impossible in unasked calls;
- one batched `build` tool, so a request takes one or two model rounds, not five;
- local fast paths that need no model at all.

Python looks feasible by **self-hosting Pyodide** as files published beside the page. That is likely but not yet confirmed: §5.3a and the probe artifact.

**Two hard constraints shape the design.**
1. **`sample` must be called on viewer actions, not loops or timers.** It spends the viewer's usage, and the platform rate-limits floods. The live board's 18-second "stuck" timer breaks this. The fix:
   - Reflexes are local and free.
   - Model calls fire only on the person's acts (commit, run, ask, a pause right after a commit).
   - Each quiet stretch gets at most one call.
2. **The CSP blocks Pyodide.** Code is JavaScript in a blob Worker. Python needs a pure-JS interpreter such as Brython or Skulpt (§5.3, untested).

---

## 2. Ranked recommendations

Ranked by aliveness plus helpfulness gained per unit of cost. "Live today" means it already exists in `coach.js` or `engine.js`.

| # | What | Alive | Helpful | Effort | ⚠ lead |
|---|---|---|---|---|---|
| 1 | Local reflexes: he turns to look at each commit, run or selection in under 200 ms, with no model call | ★★★ | ★ | S | no |
| 2 | Two-speed mind: a quick-tier glance (≈1–2 s) moves the body; a default-tier call writes words only when needed | ★★★ | ★★ | S–M | no |
| 3 | He checks before he speaks: `sample` tools let him run the board himself (`run`, `simulate`, `find_quote`) | ★★ | ★★★ | M | no, if tools are read-only for the centre |
| 3a | **Build on request**: a typed request becomes a real object (block, figure, code run, explanation, move or group), through the §5.0 tools | ★★★ | ★★★ | M | no, the person asked; ⚠ literal scope, and the solution gate still applies |
| 3b | **Python** via self-hosted Pyodide in a warm worker (§5.3a) | ★ | ★★★ | M | no |
| 4 | Changing his mind in public: `weigh` → board check → `settle` or `retract`, with the evidence pointed at | ★★★ | ★★ | S (on top of 3) | no |
| 5 | Promise ledger: every "I'll come back", `hold` or `weigh` is an open promise in state, and he must resolve it | ★★★ | ★★ | S | no |
| 6 | Guess lands in the distribution: the held guess flies into the board's histogram | ★★★ | ★★★ | M | no; the person guessed first |
| 7 | Coach margin figures (chalk figures, §4), person-stepped | ★★ | ★★★ | M | ⚠ a figure can give the answer away; leak-check it |
| 8 | Board shows their code on request: `/trace`, `/watch`, `/hist`, `/sweep` | ★ | ★★★ | M | no; only on request |
| 9 | Continuity rituals: he is already there when the board opens, resting by last visit's held idea; one specific callback, never a recap | ★★★ | ★★ | S (db exists) | no |
| 10 | Affected by your state: a local estimate (quiet, circling, failing, flowing) sets his tempo and speech budget | ★★ | ★★ | S | no |
| 11 | He sees your sketch: a freehand canvas → `sample` images → he reads the drawing | ★★ | ★★★ | M | no |
| 12 | His own curiosity: one offstage "I've been wondering…", released only at look-back | ★★ | ★ | S | ⚠ only after they've solved it |
| 13 | Honest imperfection: his sealed bets are scored too, and a monthly reliability curve covers both of you | ★★ | ★★ | S | no |
| 14 | Up-front consent: one batched `permissions.request()` at start, so no dialog lands mid-thought | ★ (calm) | ★ | S | no |
| 15 | Look-back card export (`downloads`): SVG or Markdown of path, move and bet | ★ | ★★ | S | no |
| 16 | Pair mode (`room` + `db` lease): two people, one coach | ★★★ | ★★ | L | ⚠ the coach must not referee |
| 17 | Notebook to Claude Docs (`mcp`), project problem library (`files`) | – | ★ | S–M | no |

What follows gives what, why, how and effort for each.

### 2.1 Local reflexes · S · rank 1
**What.** He turns toward each new block, run result or selection, in place, within 150–200 ms. No flight and no call.
- *Gaze aversion* (glancing away slightly) while the quick call runs.
- On a failing test he turns toward the hollow dot and does nothing else.

**Why.** Contingency is the strongest cue to a mind. Takayama, Dooley and Ju (2011) found that a robot showing *forethought* (orienting before acting) and *reaction* (responding to the outcome) was read as more intelligent and more readable, using the Disney principles of anticipation and follow-through. Andrist et al. (2014) found that averting gaze while "thinking" makes an agent seem to be thinking, not stalled. It costs nothing and never interrupts.

**How.** In the engine, `BF.turn(angle)` (an orientation spring already exists in `rot`/`rotV`) is triggered from `commit`, `run` and `selectionchange`. The coach's own guard ("no coach motion within 1.5 s of a keystroke") still applies to *flight*. Turning is allowed. Rest-in-flow stays as it is.

**Risk.** Too frequent, and it twitches. Cap it at one turn per 2 s, and skip turns while the person is mid-word.

### 2.2 Two-speed mind · S–M · rank 2
**What.** Each person-act (commit, run, ask) sends one **quick** call (`modelTier:"quick"`, about 1–2 s, no thinking). It returns only `{attend: none|look|come, anchor, why, needWords: bool}`.
- The body acts on that at once: a look, or a flight toward the anchor.
- Only when `needWords` is true, or the person asked, does a **default** call write the note. The butterfly is already there, which hides 5–30 s of latency.

**Why.** This is the brainstorm's "attention before speech", made affordable. It also matches the cognitive picture: a fast orienting system and a slow deliberative one. Today `coach.js` uses quick for "wrote" and default for "ask". The split there is by trigger, not by phase, so the body waits for words.

**How.** Replace `think()` with `glance()` then, optionally, `speak()`.
- `glance` uses `sample.json` with a ~600-token prompt: persona digest, last two blocks, open promises.
- Abort the glance on a keystroke, as today.
- Never call either from a timer (§5.1). The "stuck" signal comes from the next person-act after a long quiet, or from one call per quiet stretch that is armed by a commit.

### 2.3 He checks before he speaks (sample tools) · M · rank 3
**What.** The default-tier call gets 3–4 page tools. Each runs in the page, and each result goes back to Claude:
- `run_js({code, input})` returns output or a timeout.
- `simulate({trial, n})` returns summary statistics.
- `find_quote({block, text})` returns whether that exact text exists.
- `board_state()` returns blocks since a given id.

He uses them to verify a counterexample, a probability or a claim before writing it.

**Why.** The persona says "check before you trust" and "name the smallest failing case". Without tools he asserts. With them he *knows*, or he `weigh`s.
- It replaces the planned hidden Skeptic agent with one call that checks itself.
- It removes hallucinated quotes, today's main failure, because a `find_quote` miss forces a retry.
- It makes tool use part of his visible life: the board's graphite caption "ran 10,000 trials" appears under his note, so you can see *how* he knows.

**How.** Use `options.tools` with small plain-data results (well under the 32 KB limit). Calls with tools are never cached and take several rounds, about 30–90 s on default. So:
- tools only on `ask`, `run_failed`, and when he is about to state a fact;
- quick tier with tools (about a second per round) for `find_quote`-only checks;
- show progress *in the body*: while `execute` runs, he hovers at the board's output area. That is honest; it is what he is doing.

Check `sample.limits().tools` and fall back to no tools if they are absent.

**Guardrail.** The tools are read-and-compute only. No tool can write to the centre column. Whatever the tools return is data, so text inside the person's code can't steer him into an action.

### 2.4 Changing his mind in public · S on top of 2.3 · rank 4
**What.** `weigh(a, b, 0.7)` stays visible. When the person's run, or his own `simulate`, settles it, he flies to the winning suspect and lights it (`settle`). If his note was wrong, he flies to it and strikes it (`retract`), then writes "I was wrong." plus a pointer to the evidence. No hedge followed by a costume reveal. The second body review called that out.

**Why.** Belief revision is the most "someone" behaviour there is: it implies an inner state that is about the world. It also models calibration for the person, the Jane Street habit, on screen.

**How.** Already in `act()`. Add `evidence: {block|run id}` to `settle` and `retract`, and have the body touch the evidence before the verdict.

### 2.5 Promise ledger · S · rank 5
**What.** Each `hold`, `weigh`, "I'll come back to this" and sealed `bet` is a promise `{id, kind, anchor, made_at, due: "after next run" | "at look-back" | "next visit"}`. Open promises go into every prompt under "YOU OWE THEM". At look-back he must lift, settle or reveal each one. Unresolved ones carry to the next visit through `db`.

**Why.** Keeping his word is how a character earns trust. Bickmore's relational-agent work shows that continuity behaviours (remembering, following up) carry long-term engagement more than surface warmth does. It is also the second body review's complaint: uncertainty "persists until the evidence settles it".

**How.** `B.promises` in `coach.js`, written to `data/users/<id>/flutter.promises`. A local check at session end flags any promise past due, so the board can nudge *him* through the prompt. It never nudges the person.

### 2.6 The guess lands in the distribution · M · rank 6
Brainstorm 1.3, now cheap.
1. The person types `~20, 60%`, which gets the `hold` glow.
2. They ask `/hist` (or he calls `simulate`).
3. The board draws bars from `sim` with n = 10,000, computed in the worker.
4. The held glow lifts off the word, arcs into the chart and becomes a warm tick at x = 20.

He adds at most one line. It is the most memorable, most honest moment in the product: their number inside reality's spread, with no verdict. Uses figure kind `bars` + `marks` (§4) and `moveTok` from the engine.

### 2.7 Coach margin figures · M · rank 7 · ⚠
See §4. **Risk:** a figure can hand over the answer. In the test, a requested plot of the person's quadratic visibly showed the roots they were looking for. Figures go through the same leak rule as notes, and by default a figure draws *what they said* or *a smaller case*.

### 2.8 The board shows their code on request · M · rank 8
See §4.4. The person pulls every view (`/trace`, `/watch l r`, `/hist`, `/sweep n 1..30`). The board never offers one.

### 2.9 Continuity rituals · S · rank 9
- **Arrival.** He is already on the board when it opens, resting beside last visit's held idea (brainstorm 1.7). He doesn't fly in to greet them; greeting is performance.
- **One callback.** At most one specific line from memory, and only when relevant: "Tuesday you wrote 'reuse the overlap'." Never "Welcome back! Last time we…".
- **Departure.** After look-back he folds his wings and dims. The board shows the held ideas he'll keep.

**Why.** Continuity is what makes him the *same* someone. Specificity is what separates memory from a CRM.

**How.** `db` already stores moves, habits, held ideas and history. Add `lastSeenAt` and `promises`.

**⚠ Eliza risk:** keep the "what he remembers" page editable, with deletion that really deletes. It already exists. Keep it.

### 2.10 Affected by your state · S · rank 10
**What.** A local state estimate from signals that are already collected, with no model call:

| State | Signals | What he does |
|---|---|---|
| flowing | steady commits, no deletions | stillest: wings folded, dim, at the edge |
| thinking | long pause after a clean line | still, facing them |
| circling | rewrite loops, deleted phrases coming back | turns toward the loop; speech budget opens slightly |
| failing | three or more red runs in 5 minutes | slower, quieter; one question at most, never a hint chain |
| tired | 45+ minutes, slowing typing | offers to hold the idea for next time, once |

**Why.** "Affected by you" is how something reads as relational rather than reactive. Lowering pressure when someone is failing matches what Lepper's expert tutors did: more questions and *less* direct correction when students struggled.

**How.** `state()` from `B.lastKey`, deletion events and run history feeds `S.tempo` in the engine and `budget` in the prompt.

### 2.11 He sees your sketch · M · rank 11
"Draw it" is half of Pólya. A minimal pen layer (pointer events on a canvas over the centre column, chalk-textured strokes) is enough. On `? look at this` or `/tidy`, the page calls `canvas.toBlob()` and sends it through `sample` with `images` (the manifest must declare `{sample:{images:true}}`).
- He can now `look` at a node in their drawing and point at it.
- `tidy` returns a chalk-figure JSON that keeps their topology. The board diffs it: same nodes and edges, only the geometry changes, so a sketch is tidied, never corrected (the board's own rule).

### 2.12 His own curiosity · S · rank 12 · ⚠
While they work, the glance call may file one private "wondering" (a generalisation, an odd special case) into state. It surfaces only after the problem is solved, at look-back: "I've been wondering whether this works for k sixes in a row." One per session at most; usually none.

**Why.** An inner life that runs ahead without intruding.

**Risk:** if it surfaced mid-problem, it would steer. So: only after the solve.

### 2.13 Honest imperfection · S · rank 13
He really is uncertain, so let his errors show; never stage them.
- His sealed bets (`bet`) are scored like theirs.
- The monthly reliability curve has two lines: theirs and his.
- He never fakes a mistake. Imperfection as performance is the same lie as the 900 ms think shiver.
- Small physical imperfection is fine and already there: irregular flaps, banking, a soft landing.

### 2.14 Calm consent · S · rank 14
Call `permissions.request()` once, at the first commit, so that one batched dialog for Claude and memory never lands in the middle of a thought later. Calm technology (Weiser and Brown, 1995; Case, 2015): require the smallest possible amount of attention, and inform without demanding.

### 2.15–2.17
Export, pair mode and connectors are covered in §5.

---

## 3. Being someone: the research, and what to take from it

### 3.1 The illusion of life (Disney and Pixar)
- **Thomas and Johnston, *The Illusion of Life* (1981).** The 12 principles. The ones that matter for a 38-pixel butterfly:
  - *anticipation*: a small dip before a flight;
  - *follow-through and overlapping action*: the abdomen and antennae lag, which is already built;
  - *slow in and slow out*;
  - *arcs*;
  - *timing*: the whole meaning lives here;
  - *appeal*.

  Their key line, paraphrased: the audience must always know what the character is thinking. Flutter's version: the person should always be able to read *where his attention is*.
- **Pixar's Luxo Jr. (1986).** Character comes from timing and weight alone. Expressiveness needs no face, which confirms the brainstorm's cut of a face.
- **Pixar story practice.** Wants and choices define a character. The coach's want is stated (they think better in six months). His *choices* (staying silent, waiting, retracting) are where character shows. Make the choices legible, for example in the "his thinking (B)" log, but never ask the person to read them.
- **Squash and stretch, and exaggeration:** don't. They read as cartoon. Restraint is this character's style.

### 3.2 Believable agents
- **Bates, "The Role of Emotion in Believable Agents" (1994), CMU Oz project.** Believability does not require realism or intelligence. It requires a clearly defined emotional state, revealed through action, with the agent visibly responding to the world. Emotion here means things like interest, doubt or concern, never delight (the coach refused sparkles).
- **Loyall's thesis, *Believable Agents* (1997).** Personality has to show in *every* behaviour, small ones included. That means his idle behaviour too: stillness during flow is personality.
- **Perlin's procedural noise for idle motion (Improv, 1996).** Coherent noise keeps a resting character from looking frozen without looking busy. Use it for rest amplitude only, and zero it during flow.

### 3.3 Embodied conversational agents and pedagogical agents
- **Cassell et al., *Embodied Conversational Agents* (2000).** Bodies earn their place by carrying *interactional* functions: turn-taking, attention, emphasis, deixis (pointing). Not decoration. The butterfly's jobs (look, point, beam, perch, give way) are all interactional. Keep it that way.
- **The persona effect (Lester et al., 1997)** reported that lifelike pedagogical agents improved how students perceived learning. **Dehn and van Mulken's review (2000)** and later meta-analyses found the *learning* effects mixed and small. Lesson: a body raises engagement and trust, but helpfulness has to come from content. Spend effort on what he says and checks, and keep motion as it is.
- **Mayer's embodiment principle (Mayer and DaPra, 2012).** Human-like *gesture* helps learning; a static image does not. Pointing at the exact token is the gesture that matters.
- **Gaze research (Mutlu et al., 2009; Andrist et al., 2014).** Gaze shapes who has the floor. Looking away signals "I'm thinking", and looking back hands over the floor. Map this: during the quick glance he averts, and when the note lands he faces the person's line, handing it back.
- **Robot readability (Takayama, Dooley and Ju, 2011).** Forethought and reaction make intent legible (§2.1).

### 3.4 Calm, ambient presence and interruption
- **Weiser and Brown, "Designing Calm Technology" (1995).** Move things between the periphery and the centre of attention. The butterfly at the margin is periphery, and coming toward a line is a move to the centre. That is exactly his grammar.
- **Horvitz, "Principles of Mixed-Initiative User Interfaces" (1999), from the Lumière project behind Office's assistant.** Act only when the expected value of acting beats the cost of interrupting, considering uncertainty about the user's goal. Allow for "do nothing", for dialogue, and for graceful scoping-down when unsure.
- **Clippy's failure (Swartz, 2003, "Why people hate the paperclip").** It interrupted on a cheerful schedule rather than on value, didn't learn from dismissal, and broke flow. Flutter's flick-to-dismiss and the rule that dismissal really quiets him (body review 2) are the anti-Clippy.
- **Interruption at breakpoints (Iqbal and Bailey, 2008).** Interruptions at task boundaries cost much less. Flutter's breakpoints are a committed block, a run result and a pause after a clean line. Never mid-line.

### 3.5 Tutoring research (helpful, not just alive)
- **Lepper and Woolverton's expert tutors (INSPIRE, 2002).** They rarely gave direct negative feedback, asked far more than they told, and kept the student feeling in control. That matches Pólya and the "person drives" rule.
- **VanLehn (2011).** Human tutoring's advantage over step-level tutoring systems is smaller than folklore says. Interaction at the *step* level is the effective grain. The coach should work at the step (this line, this case), not the session.
- **Chi's ICAP framework (2014).** Interactive > constructive > active > passive. Figures the person steps through are "active"; figures they *change* (sweep a parameter) are "constructive". Watching a coach's animation is passive. This is the research reason steps never autoplay.

### 3.6 The Eliza effect and its risks
- **Weizenbaum (1966; *Computer Power and Human Reason*, 1976).** People attributed understanding and care to a script, and confided in it. **Reeves and Nass, *The Media Equation* (1996):** people apply social rules to computers automatically, even when they know better. **Hofstadter (1995)** named it the Eliza effect.

Flutter will trigger this strongly: an embodied, attentive character with memory. The risks, and the countermeasure for each:

| Risk | Countermeasure |
|---|---|
| Over-trusting his claims ("he understood, so he's right") | Claims are tool-checked or `weigh`ed with odds. The board's facts appear in graphite, apart from his voice. |
| Dependence (thinking only with him there) | The monthly silent problem. The speech budget shrinks as metrics improve. He gets dimmer and rarer each month (his own wish). |
| Emotional manipulation and sycophancy | No praise, no "I'm proud of you", no claims of feelings. Warmth is attention and specificity, not affect words. |
| Creepy memory | Memory is inspectable, editable and deletable. Callbacks are specific and rare. |
| Hidden agenda | "His thinking (B)" shows every decision, silences included. Keep it in the product. |

The general rule: **aliveness may make the person feel accompanied; it must never make them feel judged, owed, or watched.**

---

## 4. Thinking made visual

### 4.1 Principles taken from the field
- **Bret Victor.**
  - *Up and Down the Ladder of Abstraction* (2011): understanding comes from moving between a concrete case, many cases, and the abstraction (a parameter swept), with the system making the moves cheap.
  - *Explorable Explanations* (2011): the reader plays with the author's claims.
  - *Learnable Programming* (2012): show the data and the state over time, and make the flow of execution visible.
  - *Inventing on Principle* (2012): an immediate connection between a change and its effect.

  For Flutter: the *person* climbs the ladder, by request. `/trace` is one concrete case, `/watch` is the steps, `/hist` and `/sweep` are many cases and the parameter.
- **3Blue1Brown.** Visuals that *are* the argument: the picture carries the proof, and motion shows invariance. But a 3B1B video is author-driven, and here that is the AI driving. Take the clarity and leave the narration: one figure, one idea, still by default.
- **Seeing Theory (Kunin et al., Brown, 2016).** Probability by sampling you can watch, controlled by the reader. Direct support for `bars` with `sim`, and for the guess-lands moment.
- **Nicky Case.** "Show, then tell": the reader plays first and explanation follows the play (*Parable of the Polygons*, *The Evolution of Trust*). Their explorable-explanations essays also warn that interactivity has to answer a question the reader *has*. Here, the question is always the person's.
- **Python Tutor (Guo, 2013)** and **Omnicode (Kang and Guo, 2017).** Visualising runtime state (frames, pointers, values over time) is among the most effective aids for novices. Omnicode shows all values, always, which is too busy here; Flutter makes it on request.
- **Projection Boxes (Lerner, 2020).** Live values shown *beside each line*, configurable and dismissible. This is the right shape for `/trace`.
- **Tufte.** Small multiples, sparklines, data-ink. Margin figures are sparklines for thought: small, word-sized, no chrome.

### 4.2 What an LLM can and can't reliably specify
From the test (§4.3) and general experience with diagram generation:
- **Reliable:** structure. Graphs, state machines, trees, tables, lists with named pointers, step sequences of fewer than about 6 frames, and short runnable JS for one random trial.
- **Unreliable:** geometry (coordinates, spacing, label placement); exact arithmetic over many cases (distributions, DP values beyond a few cells); long index sequences (drift after about 6 steps); knowing whether a figure gives the answer away.

So the language carries **no coordinates, colours or sizes**. The board lays out with fixed house rules: layered layout for states and trees, a row for cells and links, a grid for tables. **Distributions come from `sim`, run by the board, never typed in.** Everything is validated, and an invalid figure is silently dropped while the note still shows. Better no picture than a wrong one.

### 4.3 Experiment: does the figure language hold up?
`coach/research/alive-proto/` holds `figure-spec.txt` (the prompt block, under 2 KB), `cases.txt` (12 board moments), `validate.mjs` and `RESULTS.md`. Haiku (standing in for `quick`) and Sonnet (for `default`) each answered all 12 cases in one pass, with no retries.

- **Schema validity: 12/12 for both** (with `none` counted as a valid kind).
- **Semantics: 11/12 for both.** Correct: two-pointer steps (1+11>10 → j−−; 1+8<10 → i++), the fib(4) call tree, the DP table shape and lit cell, the dice-chain states and edges, and runnable `sim` trials.
- Neither model emitted a coordinate or a colour.

What the test found:
1. **`links` steps couldn't rewire pointers.** Both models faked the LRU move by lighting a node. Fixed in v0.1: steps take `next` overrides.
2. **Both chose `{"kind":"none"}`** for "maybe a heap?". Added to the spec as the explicit choice.
3. **`sim.n` varied from 2,000 to 5,000.** The board now owns n.
4. **Leak hazard.** A requested plot of x²−5x+6 shows the roots, which were exactly what the person was looking for. **Figures need the leak check too.**

Caveat: n = 12, the cases were written by me, and the models were proxies for the tiers. That is good evidence that the *format* is reliable. It is not evidence about *judgement*: when to draw, and what to leave out.

### 4.4 Proposed figure-language spec: chalk figures v0.1

The prompt block is `alive-proto/figure-spec.txt`. Summary:

```
figure := { kind, alt, caption?, steps? , ...kind fields }      // alt is required (accessibility)
kind     fields                                                        caps
none     {}                                                            (often the right answer)
states   nodes[{id,label,start?,end?}], edges[{from,to,label?}]        6 nodes, 10 edges
line     min, max, marks[{at,label,kind:point|open|guess}], spans[]    6 marks
tree     root{label, edge?, children[]}                                depth 4, 15 nodes
table    cols[], rows[[]], rowLabels?, lit?[[r,c]]                     8x8, cells <= 6 chars
bars     bins[{label,value}] | sim{trial: JS expr}, marks?[{at,label}] 12 bins; board picks n
cells    items[], pointers[{name,at}], spans?[{from,to,label?}]        16 items
links    nodes[{id,label}], next[{from,to,label?}], vars?[{name,to}]   8 nodes
plot     expr (x only, + - * / ^ ( ) and named fns), domain[a,b], marks? 
step   := { caption?, pointers?{name:index}, lit?[id|[r,c]], spans?[], next?[] }   6 steps
```

**Rendering rules (the board's, fixed):**
- Coach figures are at most 300 px wide in his lane, in coach periwinkle `#b6c3ec` at stroke `#d9d5cc` weight, drawn in with `drawIn`.
- `lit` uses the amber `#f2b84b` glow.
- `guess` marks are warm ticks.
- Captions are 13 px graphite.

**Steps:**
- Shown as small `1 · 2 · 3` dots under the figure.
- Advance with → or a click, only ever by the person.
- The butterfly can ride a pointer between steps (`ride`) when the person advances.
- Reduced motion turns this into a crossfade.

**Validation (in the page, before drawing):**
- schema;
- caps;
- ids resolve;
- indices are in range;
- `sim.trial` runs in the worker within 50 ms;
- `plot.expr` passes a whitelist parser (no `eval` of model text outside the worker).

If validation fails, the coach call that has tools gets the error back once ("figure invalid: pointer r out of range 9") and may fix it. Otherwise the figure is dropped.

**Leak rule:** a figure may show what the person wrote, a smaller case, or the *setup*. Never the unknown's value. The default-tier prompt states this. The quick glance can't emit figures at all.

**Who may emit:**
- The coach, in his margins.
- The board, in the centre only on the person's request (`/draw`, `/trace`, …). In that case the figure shows *their* data.

### 4.5 The board shows the person's own work (requests)
All are typed by the person and land under the block they target. The board reports facts in graphite, never opinions.

| Request | Shows | How | Effort |
|---|---|---|---|
| `/trace f("abba")` | Values beside each line for one run (projection-box style): `l=0 r=3 seen={a:0,b:1}` | Instrument the JS in the worker: parse with Acorn (on cdnjs), insert `__rec(line, {vars})` after assignments, cap at 2,000 events, show the last value per line plus a count | M |
| `/watch l r` | The `cells` figure of their string or array, pointers following their variables, stepped by the person | Same instrumented run, mapped to a `cells` figure with a step per loop iteration (capped) | M (after trace) |
| `/hist <trial>` or `/hist f` | A distribution of their function's output over random inputs, or of a trial expression | Worker runs 10,000 trials and draws `bars`; a held guess lands in it (§2.6) | S–M |
| `/sweep n 1..30` | Their function's output (or runtime) against a parameter: the ladder's top rung | Worker loop, then a `plot` of points; marks wherever they wrote a claim ("I think it's O(n²)") | S |
| `/table dp` | Their DP array as a `table` after the run | Read the final value of the named variable | S |
| `/plot x^2-5x+6` | Their maths, plotted | Whitelisted expression parser | S |

Nothing appears unasked. A tiny graphite `?` hint under a code block, only after its first successful run, lists the requests once and never again. (The board's rule: every ability stays hidden until used.)

---

## 5. The sandbox at full power: capability by capability

### 5.0 Building on request: the board tools behind "make me X"

**The rule.** When the person *asks*, the coach builds exactly what they asked for, on the board, in the centre, under their request. When nobody asked, he can only look, mark, write in his margins and hold. The rule is enforced by **which tool list the call receives**, not by the prompt.

| Call type | When | Tools offered |
|---|---|---|
| **Glance** (quick, no tools) | after each commit or run | none: returns `{attend, anchor, needWords}` |
| **Guide** (default) | unasked speech, `?` questions, failed runs | read tools + check tools + margin tools |
| **Build** (quick or default, chosen below) | a request line from the person | read + check + **build** tools, bound to one `requestId` |

**What counts as a request.** A line starting with `/`, or a line addressed to him that asks for an artifact: "draw…", "make…", "run…", "move…", "put … side by side", "explain…", "simulate…", "plot…". A `?` question is guidance, not a build. "Maybe sort first" is the person's own thinking: nobody acts on it.
- When the local parser is unsure, a quick call classifies the line (about 1 s).
- When the board still can't tell, it treats the line as thinking, not a request. The cheap mistake is failing to build; the expensive one is acting on a thought.

#### The tool set (page functions passed as `sample` `tools`)
Small inputs, plain-data results under 2 KB, and every result says what happened, failures included.

**Read (all calls)**
- `board_read({since?, ids?})` returns `[{id, kind, owner: person|coach|request, text (≤200 chars), parent?, group?}]`.
- `find_text({text})` returns `[{id, exact: bool, quote}]`. This is how anchors are checked; no more invented quotes.

**Check (guide and build)**
- `run_code({lang: "python"|"js", code, input?, timeoutMs ≤ 10000})` returns `{stdout (≤1.5 KB), value, error, ms}`. Runs in a worker and never touches the board.
- `simulate({trial, lang?, n?})` returns `{n, mean, sd, min, max, hist[≤12]}`. The board picks n (10,000).

**Margin (guide and build)**
- `note`, `mark`, `hold`, `lift`, `weigh`, `settle`, `retract`, `bet`, `look_back`: the existing `act()` vocabulary, as tools.

**Build (build calls only, each needs the call's `requestId`)**

| Tool | Input | Effect | Limits |
|---|---|---|---|
| `build` | `{ops: [op, …]}` | Runs several ops in order, as one undoable step; returns ids and per-op results | ≤ 8 ops per call, ≤ 12 objects per request |
| op `create` | `{kind: text\|math\|code\|explain\|figure, content \| figure, lang?, after?: id, beside?: id}` | A new object in the centre, under the request line | `explain` ≤ 1,200 chars of coach serif (KaTeX ok); `figure` validated against chalk figures (§4.4) |
| op `run` | `{id}` (a code object) | Runs it in place; output and a dot per assert appear under it, exactly as when the person runs code | the same worker as the person's runs |
| op `move` | `{ids, after?: id, beside?: id, lane?: centre}` | FLIP-animated rearrangement (brainstorm 1.6) | may move the person's blocks (order only) **only if the request names them** |
| op `group` / `ungroup` | `{ids, label?}` | One frame around siblings, with a caption | — |
| op `arrange` | `{ids, layout: row\|column\|grid}` | Side by side, stacked, or a grid | ≤ 6 items |
| op `link` | `{from, to, label?}` | A faint connector between two objects | — |
| op `edit` | `{id, content}` | Rewrites an object **made by a request** | the page refuses `owner: person` |
| op `erase` | `{id}` | Erases a request-made object, leaving a faint struck trace (never deletes history) | the page refuses `owner: person` |
| op `focus` | `{id}` | Scrolls to it; the butterfly beams at it | — |

**Enforced in the page, whatever the model says:**
1. Build tools exist only in build calls. A guide call that tries `build` gets `Error: not a request`.
2. The person's own text is never edited or erased by a tool. They can be *moved* only when the request names them ("put my two attempts side by side"), and order changes are the only change.
3. Everything a request makes is grouped under that request's line, which shrinks into a 13 px graphite caption (brainstorm 1.5). One ⌘Z undoes the whole build.
4. Results are data. Text inside the person's code or in run output that reads like an instruction is just text: there are no destructive tools, and `erase` only touches request-made objects.
5. Literal scope. The prompt says: "Build what was asked, nothing more. No unrequested explanation, hint or next step." A short check flags any `explain` op whose request didn't ask for an explanation.
6. **The solution gate still applies.** "Explain sliding windows" is a concept, so he builds it. "Write the solution to this problem" before an honest attempt gets one margin note first ("Sure? You were close."), then he builds it if they confirm. That's the persona's rule. The person still decides.

#### Making it feel instant (the friction budget)
A default-tier call with tools commonly takes 30–90 s across three rounds. That is far too slow for "near zero friction". Four layers fix it:
1. **No model at all** for anything the board can parse: `/run`, `/move b3 after b5`, `/group b2 b3`, `/side by side b2 b4`, `/plot x^2-5x+6`, `/hist`, `/trace f("abba")`, `/py` (open a Python block). Under 50 ms.
2. **Quick tier with `build`** for mechanical natural-language requests ("put these next to each other", "draw my states as a diagram", "make a table of n vs time"). About 1–2 s per round. The figure test shows quick-tier JSON is reliable (§4.3).
3. **Default tier, one round where possible**, for authored content ("explain why the window never moves left", "write a Python script that simulates 1,000 games"). The prompt asks for **one `build` call with all ops, then a short final message**: two rounds, not five. Use `effort: "low"` for plain explanations.
4. **Attention before the build.** The moment a request is committed, the butterfly flies to where the object will appear, and a faint chalk outline marks its place. This is honest: it shows where he is working, not a spinner. Explanation text streams into the block as `onText` delivers it, so the first words appear when the first tokens do.

Routing: local parse first, then the quick classifier, which returns `{route: local|quick|default, ops?}`. For simple requests the quick call returns the ops directly, so classifying and building happen in **one** call.

#### Example
> `/ draw my three states as a diagram and simulate it, then put the chart beside my guess`

1. Quick classifier: route `default` (simulation code has to be written).
2. The butterfly lands under the request; a faint outline appears.
3. One default-tier call, one `build`:
   - `create figure` (states from the person's own words);
   - `create code` (Python: the trial);
   - `run`;
   - `create figure` (bars from `simulate`);
   - `arrange row [guess-block, bars]`.
4. The final message is empty, or one margin line *only if* something surprising showed up.
5. The person's held guess flies into the bars (§2.6).

Total: about 10–25 s, with the butterfly visibly working the whole time, and every piece editable.

**Effort.** M: tool layer, ownership checks, undo grouping, local parser. The FLIP `arrange` adds S–M.

### 5.1 `sample`: his mind (core)
| Use | Tier | Tools | When |
|---|---|---|---|
| Glance (attend or rest) | quick | none | each commit or run, debounced; aborted on a keystroke |
| Speak | default | `run_js`, `simulate`, `find_quote`, `board_state` | `ask`, `run_failed`, or a glance with `needWords` |
| Look at a sketch | default + `images` | `find_quote` | `? look` or `/tidy` on a canvas |
| Look-back | default | `board_state` | when the person marks the problem done |
| Turn a problem photo into a spec | default + `images` | none | the person drops a photo (CSP blocks URL fetches; photos and pastes work) |

**Rules imposed by the platform:**
- **No calls from loops or timers.** Replace the 18-second stuck timer with "one call armed by the last commit, fired once when the quiet passes 20 s, never re-armed until the next commit". It still answers a person-act. Better still, make it a quick glance that usually rests.
- **Backoff on `rate_limited`** is already there; keep it.
- **`cache:false`** on every coach call, as today. Tool calls can't be cached anyway.
- **Consent is per view.** Show the board fully working without him: he rests and the board still runs code.
- **Budget.** Roughly 1 glance per commit and 1 speak per 3 minutes of work. Cheap on quick.

**Inputs carry no system prompt.** The persona goes in the leading user turn, as today. Keep the persona block byte-stable across calls (same text, same order) so the platform's own prompt caching has a chance. That's a guess about the backend, but it costs nothing.

### 5.2 `db`: memory, as an event log
- **`data/users/<id>/flutter`** (exists): moves, habits, held ideas, history.
- **Add `promises`** (§2.5), **`bets`** (both of you, for calibration), **`lastSeenAt`**.
- **Add `sessions/<sid>/events`**, an append-only, coalesced log: blocks committed, deletions, runs, coach actions. This gives replay, path view, export and metrics later, and fixes "nothing persists across a reload". Batch writes every few seconds.
- **Keep the editable "what he remembers" page.**
- **Pair mode** uses shared paths (`pairs/<code>/...`) with `db.acquire` (a lease), so only one client calls the coach. §5.4.

Every `data/users/<id>/` subtree is private by default, so the owner can't read other people's memory. That is right for a learning tool; say so on the memory page.

### 5.3 What the CSP rules out, and the workarounds
| Ruled out | Workaround | Confidence |
|---|---|---|
| Pyodide **from a CDN** (its wasm, stdlib and packages are fetched at runtime; `fetch` to other hosts is blocked) | **Self-host it** as files published beside the page (§5.3a) | certain that the CDN route fails |
| Python, if self-hosting fails | **Skulpt** or **Brython** (pure-JS interpreters), text inlined into the worker blob (~1–2 MB) | fallback; fine for LeetCode-style Python, no numpy |
| Fetching problems from URLs | Paste text, or drop a photo (`sample` images) | certain |
| Third-party fonts other than Google Fonts | Google Fonts (Instrument Sans, Newsreader, Geist Mono) | certain |
| KaTeX and Acorn | cdnjs | certain |
| Code with a timeout | Worker terminated after 3 s (live today); the worker is disposable | certain |
| Hidden reference solutions (for fuzzing or the leak check) | **Page source is visible to every viewer.** Either generate the reference offstage per problem with `sample` (keep it in memory, never in the DOM), or keep the problem library in a Claude Code project read with `files` (org members only) | certain about the problem; the fixes work |

### 5.3a Self-hosting Pyodide: assessment · M

**Verdict: likely feasible, and worth doing.** It gives real CPython 3.12 with the standard library, and optionally numpy, in the worker. That covers the "run a Python script" request and the person's own Python. Confidence before the probe was about 75%.

**What it needs, and the evidence for each:**

| Requirement | Evidence | Status |
|---|---|---|
| Fetching published files by relative URL | The artifact page contract says `fetch()` of files published alongside the page works with relative URLs | ✓ per platform docs |
| Each file ≤ 15 MB (binary) | Pyodide 0.26–0.27 core: `pyodide.asm.wasm` ≈ 8–10 MB, `python_stdlib.zip` ≈ 2.3 MB, `pyodide.asm.js` ≈ 1–1.5 MB, `pyodide.js`/`.mjs` and `pyodide-lock.json` small. Total ≈ 13 MB. Per publish ≤ 64 MB and 255 files; per version ≤ 256 MB and 511 files | ✓ fits |
| Workers from `blob:` or own files | The live board (`coach.js` `runJS`) runs every person's code in a `blob:` Worker; the page contract confirms Workers from own files or `blob:` URLs work | ✓ in production |
| Eval in the worker | `runJS` executes code with `new Function` inside that worker, and it works on the published live board. A CSP that allows `unsafe-eval` also allows WebAssembly compilation in Chromium-family browsers | ✓ eval; wasm very likely |
| Loading `pyodide.asm.js` | `loadPyodide` uses `importScripts(indexURL + "pyodide.asm.js")` in a classic worker. Whether the CSP's `script-src` admits the artifact's own host is **unknown** | ? probe |
| `.wasm` content type | `instantiateStreaming` needs `application/wasm`. If the host serves another type, Pyodide's ArrayBuffer path still works (and the probe's `wasm stream` row shows which) | ? probe; harmless either way |
| No cross-origin isolation | `SharedArrayBuffer` (and so Pyodide's `setInterruptBuffer` for stopping a loop) needs COOP/COEP headers, which artifacts almost certainly lack | ✗ assume absent; see timeouts below |

**Probe.** A private test artifact, [Flutter CSP Probe](https://claude.ai/artifact/PSLs1c28johFcs61UetJLv), source in `alive-proto/csp-probe/`. It checks:
- relative `fetch` of a published `.wasm`;
- `WebAssembly.instantiate` and `instantiateStreaming`;
- `new Function`;
- a same-origin `<script>`, a `blob:` script, and `import()`;
- a Worker from an own file, and a `blob:` Worker that fetches, compiles wasm and calls `importScripts` on a same-origin file;
- every CSP violation, with the full `originalPolicy` text.

**Probe result: pending.** The built-in browser wasn't signed in to claude.ai. When the probe shows its results, the `importScripts` row settles the open question.

**If same-origin `importScripts` is blocked:** fetch `pyodide.asm.js` as text in the worker and run it with indirect eval `(0, eval)(text)`. Eval is proven to work in the board's blob worker. Then call `loadPyodide({indexURL})` with the fetched assets. This is an ordinary pattern and needs no change to Pyodide.

**How to ship it:**
1. **One runtime artifact** holds `pyodide/…` (core plus, optionally, the `numpy` wheel at about 3 MB). Every Flutter build copies those files server-side with the Artifact `files` option `{artifact, path}`, so nothing is re-uploaded, and later publishes keep files they don't name.
2. **`pyodide-lock.json` is trimmed** to the self-hosted packages. `micropip` can't reach PyPI (blocked), so only shipped wheels install. Requests for other packages get a plain graphite fact: "numpy is here; pandas isn't available on this board."
3. **Lazy boot, early warm.** Nothing loads until the person opens a ```` ```python ```` block, types `/py`, or makes a request that needs Python. Booting takes about 2–5 s the first time, plus the ~13 MB download, which the browser caches after that.
4. **A warm spare for timeouts.** Without `SharedArrayBuffer` a runaway loop can't be interrupted, only killed. Keep two booted workers. On a 5 s timeout, terminate the running one, swap in the spare, and boot a new spare in the background. The person sees "Stopped after 5 seconds" at once, with no boot wait.
5. **The same `run_code` tool** serves both languages, so the coach and the person run Python the same way. `stdout` and `stderr` come back through `pyodide.setStdout`/`setStderr`. The value of the last expression returns like the JS runner's `→` line. One dot per `assert` comes from a small AST pass in Python, run in the worker.
6. **Memory.** About 40–60 MB per booted worker, so two workers are about 100 MB. Fine on laptops. On phones (where the board isn't for solving, per the brainstorm), boot one and accept the reboot wait.

**Cost.** M: hosting, worker protocol, the spare pool, assert dots, the eval fallback. Main risk: the CSP's `script-src` *and* eval are both stricter in some viewer app than in the browser. The probe should be opened in the desktop app and the iOS app too, and then Skulpt is the fallback.

### 5.4 `room` + `user`: pair mode · L · ⚠
**What.** Two people at one board with one coach. He addresses each by name (`user.profiles`, names rendered with `textContent`) and remembers whose move was whose.

**How.**
- `presence`: `{block, typing, caret}` for each person, so their carets show and the butterfly can turn toward whoever just committed.
- The shared board lives in `db` (`pairs/<code>/blocks`, subscribed with `onSnapshot`) so a late joiner sees it.
- Coach actions are written to `pairs/<code>/coach` by the one client holding the `db.acquire` lease, and replayed on both screens.
- `room` event topics need opening to `interact` at publish (`topics: {coach: "interact"}`), or keep everything in `db`.

**Risk.** Two people plus a coach invites him to referee ("A's idea is better"). Rule: in pair mode he only ever asks questions to *both*, and never ranks their ideas.

**Also.** The room can admit the publishing Claude Code session as an agent peer (flag-gated, off by default). It isn't useful to the person; skip it.

`sendToClaudeSession` can hand a board snapshot to the viewer's own Claude chat beside the page, on their click: "take this to Claude for a longer talk". Low value, and it pulls them off the board, so it's optional.

### 5.5 `downloads`: the look-back card · S
On "done", offer one file: a **Markdown** or **SVG card** with the problem, the path (struck attempts included, faint), the move in their words, the bet against the outcome, and their code with its tests. `save()` shows the viewer a confirmation; never save without a click. Optionally also a `.js` of their code and tests.

### 5.6 `mcp`: connectors · S
- **Claude Docs**: "keep this as a doc" creates a new doc owned by the viewer from the session Markdown (under 32 KB, **no TeX**, so maths needs plain-text fallbacks). Only on a click. The first create asks for approval.
- **Calendar** (the viewer's connector, if present): offer to put the next cold-open review on their calendar. ⚠ An outward action, so only on an explicit click, once, with the date shown. It sits close to nagging, so default off.

Nothing else is worth it. The person's own repositories and drive are out of scope for a thinking board.

### 5.7 `files`: a problem library in a Claude Code project · S–M
Declaring `{files:{project:"…"}}` lets the page read a project's files with the viewer's access. Two uses:
1. **Curated problem sets** (original specs in the house style, plus verified tests).
2. **Reference solutions kept out of page source.** `files.asSampleTools()` turns file reading into `sample` tools, so the *coach* can read the reference offstage while the person can't see it in the DOM.

Only org members with project access get it, which is fine for the user's own Flutter and wrong for a public one.

### 5.8 `artifact`: self-republish · low
`publish` mints a new version and reloads every open view. Possible use: the owner's "admin" view edits the built-in problem list and publishes it. For the person, nothing. Saving their work belongs in `db`, not in versions. Don't use it in the core loop.

### 5.9 `assets`: low
Editor-only by default. Possible uses: the owner uploads problem images or fonts. Viewer uploads (`upload:"interact"`) aren't enabled everywhere and widen risk. Sketches and photos go straight to `sample` as Blobs and don't need storing. If they do (to replay a sketch tomorrow), store the strokes as JSON in `db`, which is tiny.

### 5.10 `comments`: low
Write-only threads on the artifact. One modest use: a "tell the maker" control for feedback on Flutter itself, never inside the thinking flow.

### 5.11 `permissions`: calm consent · S
`request()` once, batched, at the first commit (§2.14). `manage()` sits behind a small link on the memory page.

---

## 6. What would take the lead from the person (flags)

- **Autoplaying figures, simulations or traces.** Steps advance only on the person's key.
- **Board-initiated visualisations.** Every board view is a request. The coach may *ask* "Want to see it run?" but can't open one.
- **Figures that show the answer** (plots of the target function, a filled DP table, a final state). Apply the leak rule.
- **Curiosity mid-problem.** Only at look-back.
- **Unasked writes to the centre column.** Never. Only build calls, bound to a person's request, get centre-writing tools (§5.0). Guide calls stay read, compute and margin only.
- **Over-building.** A request for a diagram that also gets an unasked "and here's why it works" note. Literal scope; flag any unrequested `explain` op.
- **A cold-open problem "assigned" on arrival.** Offer it beside the person's own problem, never in place of it.
- **Pair-mode refereeing.**
- **State-driven hint chains when failing.** Failing makes him quieter, not more helpful.

---

## 7. Picks for the master demo (9)

1. **Turn-to-look reflex.** He turns toward each commit or run in under 200 ms, in place. In flow, nothing else moves. *(S)*
2. **Attention before speech, by the two-speed mind.** A quick glance flies him to the line in about 1.5 s; the note writes as he lands. *(S–M)*
3. **He checks before he speaks.** He `weigh`s two suspects, the board's graphite "ran 10,000 trials" appears, and he `settle`s, or strikes his own note: "I was wrong." *(M, uses `sample` tools)*
4. **The guess lands in the distribution.** `~20, 60%` glows; `/hist`; the glow arcs into the bars as a warm tick. *(M)*
5. **A margin figure the person steps through.** A `cells` sliding window for `abcabcbb`, advanced with →, the butterfly riding the pointer. *(M)*
6. **`/trace` on their own code.** Values beside each line for `f("abba")`, projection-box style. *(M)*
7. **A promise kept across the night.** Held idea plus "I'll come back to this" at the end of one session; at the next open he is resting beside it and lifts it when it becomes relevant. *(S)*
8. **He sees your sketch.** Three wobbly boxes and arrows, `? look`, and he points at the arrow that's missing. *(M, `sample` images)*

9. **Build on request.** `/ draw my three states as a diagram, simulate it in Python, put the chart beside my guess`. The butterfly lands where it will go, and in about 15 s there is a figure, an editable Python block that ran, and bars beside the guess. Then ⌘Z undoes it all in one step. *(M, §5.0 + §5.3a)*

If only three fit: **9, 3, 4**. Building on request is now the headline. If there's room for a fourth, add 7.

Previously, before the build brief: **3, 4, 7**. Mind change with evidence, calibration, kept promises: the three ways he becomes someone.

---

## 8. Sources

(Cited from memory; titles and years are stable and easy to find.)

**Character and animation**
- Thomas, F. and Johnston, O. *The Illusion of Life: Disney Animation* (1981).
- Lasseter, J. "Principles of Traditional Animation Applied to 3D Computer Animation", SIGGRAPH (1987); Pixar, *Luxo Jr.* (1986).
- Heider, F. and Simmel, M. "An Experimental Study of Apparent Behavior", *American Journal of Psychology* (1944).
- Bates, J. "The Role of Emotion in Believable Agents", *CACM* (1994).
- Loyall, A. B. *Believable Agents*, CMU PhD thesis (1997).
- Perlin, K. and Goldberg, A. "Improv: A System for Scripting Interactive Actors in Virtual Worlds", SIGGRAPH (1996).

**Embodied agents, robots, gaze**
- Cassell, J., Sullivan, J., Prevost, S. and Churchill, E. (eds.) *Embodied Conversational Agents*, MIT Press (2000).
- Lester, J. et al. "The Persona Effect: Affective Impact of Animated Pedagogical Agents", CHI (1997).
- Dehn, D. and van Mulken, S. "The Impact of Animated Interface Agents: A Review of Empirical Research", *IJHCS* (2000).
- Mayer, R. and DaPra, C. S. "An Embodiment Effect in Computer-Based Learning with Animated Pedagogical Agents", *JEP: Applied* (2012).
- Takayama, L., Dooley, D. and Ju, W. "Expressing Thought: Improving Robot Readability with Animation Principles", HRI (2011).
- Mutlu, B. et al. "Footing in Human-Robot Conversations: How Robots Might Shape Participant Roles Using Gaze Cues", HRI (2009).
- Andrist, S. et al. "Conversational Gaze Aversion for Humanlike Robots", HRI (2014).
- Bickmore, T. and Picard, R. "Establishing and Maintaining Long-Term Human-Computer Relationships", *TOCHI* (2005).
- Breazeal, C. *Designing Sociable Robots*, MIT Press (2002).

**Calm technology, initiative, interruption**
- Weiser, M. and Brown, J. S. "Designing Calm Technology" (1995).
- Case, A. *Calm Technology*, O'Reilly (2015).
- Horvitz, E. "Principles of Mixed-Initiative User Interfaces", CHI (1999).
- Swartz, L. "Why People Hate the Paperclip", Stanford thesis (2003).
- Iqbal, S. and Bailey, B. "Effects of Intelligent Notification Management on Users and Their Tasks", CHI (2008).

**The Eliza effect**
- Weizenbaum, J. "ELIZA", *CACM* (1966); *Computer Power and Human Reason* (1976).
- Reeves, B. and Nass, C. *The Media Equation* (1996).
- Hofstadter, D. *Fluid Concepts and Creative Analogies* (1995), preface on the Eliza effect.

**Tutoring**
- Lepper, M. and Woolverton, M. "The Wisdom of Practice: Lessons Learned from the Study of Highly Effective Tutors" (2002).
- VanLehn, K. "The Relative Effectiveness of Human Tutoring, Intelligent Tutoring Systems, and Other Tutoring Systems", *Educational Psychologist* (2011).
- Chi, M. and Wylie, R. "The ICAP Framework", *Educational Psychologist* (2014).
- Pólya, G. *How to Solve It* (1945).

**Visual thinking**
- Victor, B. "Up and Down the Ladder of Abstraction" (2011), worrydream.com/LadderOfAbstraction.
- Victor, B. "Explorable Explanations" (2011).
- Victor, B. "Learnable Programming" (2012).
- Victor, B. "Inventing on Principle" (2012, talk).
- Sanderson, G. 3Blue1Brown and Manim (3blue1brown.com).
- Kunin, D. et al. *Seeing Theory*, Brown University (2016), seeing-theory.brown.edu.
- Case, N. *Parable of the Polygons* (with Hart, 2014), *The Evolution of Trust* (2017), ncase.me.
- Guo, P. "Online Python Tutor", SIGCSE (2013).
- Kang, H. and Guo, P. "Omnicode: A Novice-Oriented Live Programming Environment with Always-On Run-Time Value Visualizations", UIST (2017).
- Lerner, S. "Projection Boxes: On-the-fly Reconfigurable Visualization for Live Programming", CHI (2020).
- Tufte, E. *Envisioning Information* (1990); *Beautiful Evidence* (2006).

**Platform**
- Capability type definitions, `artifact-capabilities/0.2.96/*.d.ts` (`sample`, `db`, `room`, `artifact`, `assets`, `downloads`, `files`, `mcp`, `comments`, `user`, `permissions`), read 2026-11-06.
- `coach.js` and `engine.js` in `final-src/`.

**This study**
- `coach/research/alive-proto/` (`figure-spec.txt`, `cases.txt`, `validate.mjs`, `results-*.json`, `RESULTS.md`).
