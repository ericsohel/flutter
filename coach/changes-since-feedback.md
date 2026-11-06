# What changed since the coach and the board gave feedback (2026-11-06)

## For the coach (butterfly)

- **Stillness while you write.** While the person types, he rests with his wings open and nearly still, and dims. No folding, no idle flutters, no basking. He wakes about 1.8 s after typing stops.
- **The light.** The wandering lamp and the darkness are gone, and the board is evenly lit. A soft spotlight blooms only while he points, on the thing he points at.
- **Uncertainty: `weigh(a, b, p)`.** Two dotted beams to two places at once, labelled with his odds (for example 70% and 30%). The less likely beam is dimmer.
- **Holding an idea: `hold(id)` and `lift(id)`.** The held word keeps a faint, breathing warm glow until he comes back and releases it. This replaced a floating ember dot that read as a bug.
- **Looking back: `lookBack(ids)`.** He flies back up the column and touches each move.
- **"I was wrong": `retract(p)`.** He flies to his own note, draws one line through it, and the note dims.
- **Called and dismissed.** A double-click anywhere calls him. A flick on the butterfly sends him to the margin, dimmed.
- **No pause for show.** He no longer shivers before every note, only when he is actually weighing something.
- **Removed:** the dust motes around him and the sparks he dropped in flight. His glow and a faint light trail on fast flights remain.

## For the board

- **Writable.** `chalkboard.html` is now a live board.
  - Type in the centre column. Enter starts a new block. `$…$` math renders on blur.
  - ```` ``` ```` + Enter opens a code block with auto-indent.
  - `/draw a -> b` asks the coach to tidy a sketch.
- **Running code.** Code runs on pause with Pyodide, with a dot per test, a chalk ✗ on failing lines, and the value that was actually returned.
- **Noticing.** The board notices pauses, deletions (a deleted phrase is reported to the coach), hesitation words (a faint wavy underline) and repeated terms (a brief link).
- **Marks are found by phrase,** so they follow edits and disappear if the words are deleted.
- **Coach replies** are typed right under his note. Choice buttons appear for bets.
- **The coach reacts with keyword rules.** They understand any problem for the first question, and LRU in depth. They are not yet a real AI.
- **Spacing.** Lines with math have more space between them.
- **Removed:** the dot that followed the user's writing.
- **Still missing:** live math evaluation, hand sketching, zoom-out, branches, persistence between sessions, accessibility, and performance work.
