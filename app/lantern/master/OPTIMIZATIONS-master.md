# Lantern optimizations

A running list of design and engineering moves that make the Lantern faster, calmer, cheaper or safer. Each one does several jobs at once. Add new ones at the top of their section.

Status: **done** (in `lantern.html`), **planned** (agreed, not built), **idea** (proposed, not yet agreed).

## Claude calls

| Optimization | Why it pays | Status |
|---|---|---|
| **Scribe + Placer share one call (main).** Each line you send gets one `sample.json` call that returns tidied text, kind, the question it connects to and up to two links; a local tidy and a word-overlap placement run first. `keepsMeaning()` rejects any rewrite that changes numbers or length too much; a "tidied" chip shows your words; "put it back" undoes a move. | Two agents for the price of one round trip, instant feedback offline, and every automatic change is one click from undone. | done |
| **One placement call, local guess first (audit build).** `classify → fmtLocal → serveFor → relate` draws the card at once; one `PLACE` call may refine kind, format, serving question and links, applied under `guard()` with an undo chip. | One round trip per line, no waiting, and the local half works offline; every automatic change is one click from undone. | done in `app/lantern-audit/` |
| **Meaning guard on model text (audit build).** `guard(orig, next)` requires the same numbers, the same relational operators, and no added or dropped words except edit-distance-1 variants. | The model can tidy a line but cannot change what the learner said, add an answer, or fix a wrong idea. | done in `app/lantern-audit/` |
| **Executable red pen (audit build).** A red pen is `{test, expect}`: a call of a function the learner defined, with literal arguments; the page runs it on their code and shows the output. | Red only ever means wrong, and the evidence is on the board; a wrong red pen cannot happen. Also blocks any other code the model might name. | done in `app/lantern-audit/` |
| **Leak check on sketches (audit build).** `leaks(fig, board)` drops any figure whose numbers or words are not already on the board. | Flutter's pictures can only show what the learner wrote. | done in `app/lantern-audit/` |
| **Timeouts and run stamps on every call (audit build).** 20 s race; a reply is ignored when the board was reset meanwhile. | A hung call cannot silence Flutter; a stale reply cannot land on a new board. | done in `app/lantern-audit/` |
| **One call per placement.** A single Claude call returns everything about a new line: its formatting, kind, which question it serves, and its links to existing ideas. | One round trip instead of four. Lower latency and cost, and the answers agree with each other because one call decided them all. | planned |
| **Local first, refine later.** Show an instant local guess (regex kind, `$…$` maths, array diagram), then let Claude's answer replace it in place a moment later. | The board never waits on the network. Works offline and when Claude isn't available. | planned (the local half is done) |
| **The original is one click away.** Every automatic change (formatting, retyping, relinking) can be undone. | Makes aggressive automation safe and keeps the person driving. Without it, every automatic change would need a confirmation step. | planned |
| **Fallback habits.** Without Claude, about ten Pólya rules, most firing once, stand in for the coach. | The app works everywhere; the live coach is an upgrade, not a requirement. | done |
| **Strict JSON replies with a small move vocabulary** (note, redpen, sketch, insight, suggest_close). | Easy to validate, and the coach can't do anything the page didn't plan for. | done |

## Layout and motion

| Optimization | Why it pays | Status |
|---|---|---|
| **Shape agent: meaning by agent, geometry by algorithm (main).** Each question gets a shape (fan, chain, stack, split) from local rules, refined live by one debounced call that may also give order and sides; `slots()` packs cards in short rows snapped to the page axes; physics only glides cards to their slots. Your click on the shape tag wins. | Structure becomes visible (what builds on what, what broke), layout is deterministic and testable, and Claude stays out of the frame loop. | done |
| **A tad larger type (main).** Every CSS font size ×1.06, cards widened to 262px to keep line length. | Easier on the eyes with no layout change. | done |
| **Readable focus, not a shrinking map (main).** The camera never scales the area you're on below 0.9 (0.75 in Looking back): it shows the whole board only if that fits at this size, otherwise it frames your question with its ideas (dropping the parent if needed), and the margin softly covers what's behind the notes. | Eyes never strain on the work at hand, with no zoom control to fiddle with; the rest of the board is a pan away. | done |
| **Diagrams live in one place: the board (main).** The lead idea's picture sits under its own card ("the idea, as it stands"); any other card with a picture has a small "picture" toggle; the Pictures switch shows them all. The margin is Flutter's alone; he may bring a card's picture into his note (`picture: true` on a note move). Live, Claude draws only the latest idea the page can't, once. | One home for every diagram, next to the words it explains; the margin stays a voice, not a second board. | done |
| **Pictures view: the same board as pictures (main).** A Words / Pictures switch re-renders each card as its idea's picture (same rules as the Visualizer, so a code card with nested loops becomes a pairs grid), keeps your own diagrams, and shrinks cards with no picture to their bullet. Nothing moves; it's one graph either way. | A second way to see your thinking with no second graph to keep in sync; pictures re-render only when their HTML changes. | done |
| **Idea film strip.** Tried in the margin, then removed when diagrams moved to the board. | Kept here as an idea for Looking back. | idea |
| **A margin that reads top to bottom (main).** Two labelled sections: FLUTTER ("now" or "listening") with his one current note, what it is about and how long ago, (the idea section later moved onto the board). A note is retired to "earlier notes" the moment you add a card, so nothing shown is advice you've already moved past. | You always know what to read first and what is current, and Flutter's voice is never a wall of text. | done |
| **Notes in the margin (main).** Flutter's notes live in a column beside the board (above the Pen on phones) with a dotted leader to their card; the camera leaves room for the column. | Nothing ever covers the work, and the fit no longer has to chase floating thoughts. | done |
| **No fog (main).** The fog canvas is no longer drawn. | Removes the most expensive draw each frame and every card is always readable. | done |
| **Calm board: suggestions behind a dot, lines on demand (audit build).** No chips, whispers or ghost thoughts on the board; a card's suggestions sit in its … menu behind a faint margin dot; undo is one line under the Pen; cards never change question on their own; only refutes, corrects, opens and detour lines are always drawn, and "uses" lines appear only around the selected question or on hover. | One change removes the popups, the line clutter and unexpected moves together, and keeps the person driving. | done in `app/lantern-audit/` |
| **Lines yield to nearness (audit build).** No line from an idea to its question, none from a question to the problem, and a detour's sub-line only when its "opens" line would cross a card; remaining lines pick the port orientation with fewer crossings. | Crossings in the sampled demo fell from 36 to 21 of 82 samples with no new layout algorithm. | done in `app/lantern-audit/` |
| **Camera follows the question (audit build).** `fit()` frames the selected question's subtree at 0.6 to 1, the whole map in Looking back, and never undoes the person's pan or zoom. | Text stays readable at any board size; the rest of the world is a pan away. | done in `app/lantern-audit/` |
| **Freeze when settled, drag to pin, perch (audit build).** Physics stops at low energy and wakes on any change; a dragged card is pinned; Flutter perches by the selected question and flies only to speak. | Still board while thinking, stable anchors, motion only with meaning. | done in `app/lantern-audit/` |
| **Meaning by agent, geometry by algorithm.** The Graph agent emits small structural intents (group, re-parent, contradict, split, emphasise, fold); a deterministic layout turns graph + intents + your pins into positions. | Claude stays out of the 60 fps loop. The layout is stable, testable and tunable, so the same board always looks the same. Your pins always win. | planned |
| **Hide redundant lines.** Nearness already shows that an idea serves its question, so that line isn't drawn. Lines carry only relations you can't see from position. | Removes most crossings without a new layout algorithm, and gives every remaining line a meaning. | planned |
| **Folding removes nodes from the physics.** A closed question's ideas leave the simulation. | The pairwise repulsion costs n², so finished work stops costing anything. | done |
| **Freeze when settled.** Stop the simulation once the total energy is near zero; wake it on any change. | Saves CPU and battery, and the board is truly still while you think. | planned |
| **Drag to pin.** A card you place stays where you put it and becomes a fixed anchor. | The person drives, and pinned anchors make the layout more stable for free. | planned |
| **The camera yields to you.** Your pan or zoom pauses the auto-fit for 9 s; a double-click hands it back. | No fighting the user, and no extra mode or toggle. | done |
| **Redraw fog only on change.** Repaint the fog canvas only when a node moves or a light radius changes. | The fog is the most expensive draw each frame. | idea |

## Rendering and safety

| Optimization | Why it pays | Status |
|---|---|---|
| **One size rule for every diagram (main).** Built-in figures are designed at natural size within 230 × 150 (arrays shrink their cells, the memo table sits under its array, the mirror labels sit below the line); CSS never stretches a diagram and only scales oversized ones (e.g. Claude's) down into the same box; one label scale (12.5 serif, 12 mono, 10 sans) and one caption style. | Every picture reads at the same size on the board, in Flutter's notes and in the Pictures view, with no per-figure tuning. | done |
| **One figure spec for every drawing.** Built-in diagrams and Claude's drawings use the same small element list and the same renderer. | One code path to style, animate and secure. Coordinates are clamped, paths are character-checked and text is escaped, so a drawing can't run code. | done |
| **Python: Pyodide, falling back to Brython.** A 4 s reachability check decides which; Brython loads from cdnjs, which claude.ai allows. | Real CPython where possible; still works where downloads are blocked. | done |
| **Glyphs instead of words.** Bullet-journal glyphs mark each idea's kind; the word appears on hover. | Less ink per card, faster to scan, smaller cards. | planned |

## Coaching

| Optimization | Why it pays | Status |
|---|---|---|
| **Evidence with every tone (audit build).** `think(at, text, {tone, because})` shows warmer/colder only with a `because`; the fallback habits derive it from outputs, counters and counts. | A signal the learner can check is a signal they can trust. | done in `app/lantern-audit/` |
| **Hint ladders from the board (audit build).** `hintFor(q)` picks a Pólya heuristic from the question's state (no example yet, conjecture without check, …) and gives its next unused rung. | One rung at a time, never one the board already satisfies, no repeats. | done in `app/lantern-audit/` |
| **Graph agent as proposals (audit build).** `agentTick()` (local rules, or `GRAPH` call) emits re-parent, contradict, uses, split, fold, emphasise as chips with whispers; the learner accepts or dismisses. | Structure improves without the agent ever placing coordinates or adding words. | done in `app/lantern-audit/` |
| **One thought at a time.** A new thought fades the previous one. | No pile-up; Flutter's voice stays quiet and readable. | done |
| **Flutter moves only to say something.** He perches by default and flies once per thought. | Motion always means something, and nothing pulls the eye for no reason. | planned |

## Process

| Optimization | Why it pays | Status |
|---|---|---|
| **The demo uses the same functions as the user.** The scripted Two Sum demo calls the same `idea()`, `question()` and `closeQ()` that the Pen uses. | Watching the demo also tests the real code. | done |
| **Independent audits on a stronger model.** Audits run in a separate session on Fable 5.1, not in the session that wrote the code. | Fresh eyes that aren't anchored on the author's choices. | done |
| **Parallel research sessions.** Pólya and Rubin are researched side by side, each writing to its own folder (`research/polya/`, `research/rubin/`). | Faster, and no conflicts between sessions. | done |
