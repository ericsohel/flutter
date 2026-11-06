# The chalkboard as a tool: research and recommendations (2026-11-06)

Scope: the board itself, not the coach. What would make it a better surface for one person working a hard problem, inside the artifact sandbox (single HTML file, scripts only from cdnjs / jsdelivr / unpkg, code in a blob Worker, `db` for per-user storage).

## Verdict

The live board (`final-src/coach.js` + `engine.js`, published as Flutter Live) is a good **notebook you can only append to**. You type a line, Enter commits it, and it is then frozen. You cannot edit, insert, move or undo. Code is JavaScript only, runs on demand in a Worker with a 3 s timeout, and has no tests or dots. Nothing on the board survives a reload: `db` keeps only the coach's memory. The scripted tour (`final.js`) and the older `live-paper.html` show more (Python via Pyodide, a dot per `assert`, erase traces), but none of that is on the live board.

So the highest-value work is not new features. It is making the **existing column editable without losing history**, then **persisting it**, then making **code checkable** (tests, values, Python). Those three turn a demo into a place you'd actually do a hard problem. Almost everything flashier (zoom-out maps, branches, hand sketching, live sliders) is worth less and costs more, and several of those items risk making the board busy or taking the lead.

The lesson from the tools surveyed is consistent. The tools people think in (paper, a real chalkboard, Desmos, Observable, Jupyter) give **direct manipulation of your own marks plus instant, factual feedback that you ask for**, and keep **old work visible**. The ones that drift into leading (Brilliant's guided steps, tldraw's Make Real, riddle and puzzle apps with streaks and gems) are exactly what this user rejected.

## What exists today (live board)

| Area | State |
|---|---|
| Writing | Single `textarea`; Enter commits a block; `?` prefix asks the coach. Committed blocks are static `div`s of chalk characters. |
| Editing | None after commit. No insert-between, move, delete or undo. |
| Erase trace | `erase()` in engine.js exists (smear + strike), used only for the coach's pencil. Deleting your own words leaves no trace. |
| Math | `$…$` / `$$…$$` render through KaTeX on commit (`addChars`). No evaluation. You can't see the rendering until you commit, and can't fix it after. |
| Code | ```` ``` ```` opens a focused editor; ⌘↵ runs JS in a blob Worker; 3 s timeout; `console.log` output and the last value shown. Tab = 2 spaces, auto-indent. No tests, no dots, no per-line values, no Python. |
| Marks | Found by quote (`findRange`), first match only; fall back to the block's box. |
| Sketching | None on the live board (the `/draw` tidy existed in the older chalkboard). |
| Persistence | Board content is lost on reload. Coach memory (`moves`, `habits`, `held`, `history`) persists in `db`. |
| Keyboard / a11y | Textareas have `aria-label`s. One `prefers-reduced-motion` rule (in final.css). Chalk characters are one `span` per letter, so a screen reader gets noisy or empty text. Diagrams are SVG with no text alternative. |
| Performance | `relayout()` rebuilds every mark on each layout change. |

## Ranked recommendations

Scoring: **Value** = how much it helps a person mid-problem. **Cost** = effort in this codebase (S ≈ hours, M ≈ a day, L ≈ several days). **Risk** = whether it makes the board busy or takes the lead. Ordered by value per cost.

### 1. Edit any block in place, with deleted words leaving a trace
- **What:** click a committed block (or ↑ from an empty line) to turn it back into a textarea. On re-commit, diff the old and new text by words. Removed words stay in the block, faint and struck through, in the same graphite as erase traces. Added words appear normally.
- **Why:** the board's own top complaint ("deleted words vanish"), and the first thing anyone does when thinking is revise. Real chalkboard practice keeps the false start visible beside the correction, so the path stays readable (Oldenburg lecture-board notes; Edinburgh "clean slate"). The trace is also the best signal the coach has: "you crossed out *sorted*. Why?"
- **How:** keep `b.history = [text0, text1, …]`. Do a word-level LCS diff (about 30 lines, inline; no library needed). Render with `<s class="gone">` spans. Marks re-resolve by quote after the edit, as they already do. Fire a `revised` trigger to the coach that includes the removed words. Add a "hide traces" toggle (key `H`) for when traces pile up, but default it to on.
- **Effort:** M. **Risk:** low. Traces must be quieter than live text (graphite at about 35% opacity) so the column does not get busy.

### 2. Persist the board itself
- **What:** the board you left is the board you come back to: blocks, history, code, outputs, marks, coach notes. Add a quiet "new board" control, and keep past boards as a plain list.
- **Why:** you can't work a genuinely hard problem in one sitting. Obsidian Canvas, Notion and Jupyter all treat the document as durable, and none of them makes you save. It is also the precondition for path view, branches, and the coach bringing a move back weeks later.
- **How:** `db` under `data/users/<id>/boards/<boardId>`: one doc for the board, debounced writes (about 800 ms after the last change). Use the same pattern as `saveMem()`. Store blocks as `{id, kind, history[], code, lastRun}`, plus notes and marks as `{block, quote, kind}`. Marks are quote-anchored, so they rebuild on load with no geometry stored. On load, render without the letter-by-letter animation. Wrap every call in try/catch so the page still works without `db`.
- **Effort:** M. **Risk:** none.

### 3. Insert between blocks, move, delete, undo
- **What:** a hairline "+" appears in the gap between two blocks only on hover or keyboard focus (Notion's pattern, Jupyter's `A`/`B`). Alt+↑/↓ moves a block. Deleting a block leaves a one-line faint stub ("struck: *first try with a heap*") that expands on click. A board-level undo (⌘Z outside a textarea) reverses commits, edits, moves and deletes.
- **Why:** problem solving is not linear. You go back to add a smallest case above your general attempt. Today you can only add at the end (the board's item 7).
- **How:** blocks are rows in `#board`, so insertion is `row.before()`. Keep an op log `[{op, blockId, before, after}]` for undo, and save it with the board. For undo inside code, replace the custom Tab/Enter handlers' `setRangeText` with `document.execCommand('insertText')`, which keeps the browser's native undo stack (the board's item 5: "undo is unreliable in code"). Alternatively use CodeMirror (#5).
- **Effort:** M. **Risk:** low if the controls are hidden until hover or focus.

### 4. Tests with a dot each, and the actual value
- **What:** inside a code block, any top-level `check(expr, expected)` or `assert` line gets a small dot in the left gutter: graphite-green or chalk-red. A failure shows the value that came back (`got [1,3,2]`) right beside the line. Nothing runs until Run.
- **Why:** the fastest honest feedback loop there is. It checks the person's own guess without the coach saying anything, which is Pólya's "can you check the result?" made physical. Bret Victor's "show the data" applies: the person should see values, not only pass/fail. Already proven in `live-paper.html` and named "must stay" by the board.
- **How:** in the Worker, inject `check=(got,want,line)=>…` and rewrite `assert(x)` to carry line numbers. Easiest is to prepend `const __L=[];` and regex-tag each top-level `check(` with its line. Return `{line, ok, got}` per check. Render the dots in a gutter `div` beside the textarea. Pass the results to the coach prompt (`boardText()` already includes output).
- **Effort:** S–M. **Risk:** low. Do **not** auto-generate tests: the person writes them. A grey "no checks yet" caption is the most the board should say.

### 5. A real code editor, with Python
- **What:** CodeMirror 6 for the focused editor (line numbers, bracket matching, native undo, search, keyboard accessible). Python as well as JS, since LeetCode-style practice is mostly Python.
- **Why:** a textarea is fine for 10 lines and painful for 40. Python matters because people think in the language they interview in.
- **How:**
  - CodeMirror 6 loads as ES modules from `cdn.jsdelivr.net/npm/…/+esm`. Pin the versions. Theme it to the Lamplight palette, with no box, as now.
  - Python: Pyodide is out (its wasm and packages are fetched, which the CSP blocks). Two options run as plain JS from jsdelivr:
    - **Brython** (`brython@3.13.x`, plus `brython_stdlib.js`). Python 3 transpiled to JS, so it can run inside the same blob Worker through `importScripts`. Verify this in a throwaway prototype first: Brython assumes a DOM in places.
    - **Skulpt.** Smaller, but Python 2-ish semantics and uncertain maintenance.
  - Recommend Brython, behind a `python` tag on the fence (```` ```py ````), keeping JS as the default fallback.
  - Keep the 3 s timeout (`worker.terminate()`), but make the message factual rather than leading ("stopped at 3 s"). Show the last line reached if tracing is on.
- **Effort:** M for CodeMirror, M–L for Brython (risk: compatibility). **Risk:** low.

### 6. Live math preview and quick evaluation, on request
- **What:**
  - (a) While typing a line with `$…$`, render a small KaTeX preview just below the input in graphite, so malformed TeX shows up before you commit. It is the rendering of your own text and never a suggestion.
  - (b) A line ending in `=?` (for example `$\binom{10}{3}/2^{10} =?$`) gets a graphite caption with the value: `≈ 0.1172`. Exact where possible.
- **Why:** probability and math problems need fast sanity checks ("sanity-check it on n = 1"). Desmos's strength is exactly this: type and see. But here the person asks with `=?`, so the board never volunteers a number and never spoils a guess the coach asked for.
- **How:**
  - KaTeX is already loaded.
  - Evaluation: `math.js` from cdnjs (`mathjs@13.x`), with a tiny TeX-to-mathjs translation for `\frac`, `\binom`, `\cdot`, `^`, `\sqrt`, `!`. Or **Compute Engine** (`@cortex-js/compute-engine` on jsdelivr), which parses LaTeX directly. Recommend Compute Engine for TeX input, math.js as the fallback.
  - Evaluate in the Worker with a 1 s timeout.
  - **Guard:** if the coach has an open `bet` the person hasn't answered, hold the value back with "seal your guess first?". That is a fact about the board state, not an opinion.
- **Effort:** S (preview), M (evaluation). **Risk:** medium. Auto-evaluating every line would take the lead, so evaluate only on `=?`.
- **Not recommended:** MathLive's structured math field. It is excellent and accessible, but a WYSIWYG formula editor fights the "just write" chalk feel and adds a heavy dependency. Revisit only for touch devices.

### 7. Marks that anchor to the right occurrence
- **What:** a coach mark (or a person's own highlight) targets a specific occurrence and survives edits.
- **Why:** the board's item 4 ("marks land on the first match").
- **How:** store anchors as W3C-annotation-style `{exact, prefix, suffix}`, about 20 characters of context each side. Resolve with `findRange` by best prefix/suffix match. Ask the coach for `quote` plus an optional `before` hint. If an edit deletes the quoted words, the mark fades to the struck trace instead of vanishing.
- **Effort:** S. **Risk:** none.

### 8. Accessibility and keyboard
- **What:**
  - Render each committed block's plain text into an `aria-hidden=false` copy and hide the letter `span`s from assistive tech.
  - `role="log"` with `aria-live="polite"` for coach notes, so they are announced once, not letter by letter.
  - `prefers-reduced-motion` turns off letter-by-letter reveal, chalk stroke drawing and butterfly flight (he moves by fades instead).
  - Every diagram gets a `<title>` / `aria-label` description; the figure data is already structured.
  - Keyboard map, shown with `?` in an empty board area or `⌘/`:
    - ↑/↓ move between blocks
    - Enter edits a block
    - Esc leaves
    - Alt+↑/↓ moves a block
    - ⌘Z undoes
    - ⌘↵ runs
    - `B` shows the coach log (exists)
    - `Z` opens path view
- **Why:** tldraw shows the bar (selections announced in a live region, Tab/arrow navigation, a reduce-motion toggle). So does Desmos (Audio Trace, fully keyboard driven). Both are cheap here because the board is mostly text.
- **Effort:** M. **Risk:** none. It makes the board calmer for everyone.

### 9. Path view (zoom out)
- **What:** `Z` (or a pinch) shrinks the whole column into a one-screen overview. Each block becomes one line: its first few words, a dot if it holds a check, a stroke if it was struck. Coach notes show as faint ticks in the margins. Click a line to jump back.
- **Why:** after 40 minutes you lose the shape of your attempt. A real chalkboard keeps all the panels visible at once, which is why lecturers keep earlier boards up. It also gives the coach's `lookBack` a map, and the person sees their own path rather than the coach's summary.
- **How:** CSS `transform: scale()` on `#board`, plus a class that clamps each block to one line. No canvas or minimap library needed. Animate only if reduced motion is off.
- **Effort:** S–M. **Risk:** low if it opens only on request.

### 10. Hand sketching, tidied on request
- **What:**
  - A sketch block (```` ```draw ```` or `/sketch`): a pointer/pen area in the column.
  - Strokes render with **perfect-freehand** (smooth, pressure-aware, chalk-like).
  - "Tidy" (key `T`, or a small button) straightens near-lines, closes near-circles into ovals and snaps arrows to the boxes they touch. It never adds, removes or relabels anything. The original strokes stay underneath, so undo returns them.
  - Typed labels can be placed on the sketch.
- **Why:** "Draw it" is Pólya's most useful move, and typing `a -> b` is not drawing. Excalidraw's deliberately rough look is right: a sketch should stay a sketch. tldraw's "Make Real" (turning a sketch into an app) is the opposite of what we want, because the AI would be completing the work.
- **How:**
  - `perfect-freehand` from jsdelivr (`+esm`), drawn into the existing SVG overlay style.
  - Recognition: a $1/$P-style unistroke recognizer (about 100 lines inline) for line, circle, rectangle and arrow, plus endpoint snapping.
  - Store strokes as point arrays in the board doc.
  - The coach gets a structured summary ("3 circles, 2 arrows, labels: 0, 1, done"), so it can point at "the arrow from 1 to 0".
- **Effort:** L. **Risk:** medium. Tidy must stay a request, never automatic, and must not "correct" a wrong diagram. That is in the board's own Never list.

### 11. Branches: a second attempt beside the first
- **What:** "branch from here" on any block (`Alt+B`) forks the column below that point. The new attempt continues in the same column, and the old one collapses to a faint labelled stub ("attempt 1 · heap · 6 blocks"). It is not placed side by side: the side lanes belong to the coach.
- **Why:** trying a second approach without destroying the first is what a big board gives you physically. It also enables the coach's "you abandoned the DP idea at b4. Still dead?"
- **How:** blocks get a `branch` id; the board doc keeps a tree. Render only the active path, with stubs for siblings. Path view (#9) shows the tree.
- **Effort:** M–L. **Risk:** medium (complexity in the UI). Ship it after editing and persistence, and only if people actually ask for it.

### 12. Per-line values for code (opt-in "show values")
- **What:** after Run, `V` toggles graphite values at the end of each assignment line, for the last iteration or the first failing check (`i = 3   window = [2,5,1]`).
- **Why:** "showing actual values" is Bret Victor's core argument and the best debugging aid for small algorithms. Off by default, because a wall of values is busy.
- **How:** instrument assignments in the Worker by rewriting `x = …` lines to also call `__v(line, 'x', x)`. A regex is good enough for top-level lines and single-statement loops. Keep the last value per line, plus the values at the first failing check.
- **Effort:** M. **Risk:** medium if it is on by default, low as a toggle.

### 13. Performance hygiene
- **What:** relayout marks only for rows whose box changed (a `ResizeObserver` per row), and `requestAnimationFrame`-batch everything. Pause the butterfly's rAF while he is still.
- **Effort:** S. **Risk:** none. Do it alongside #1, because editing multiplies relayouts.

### Considered and rejected or deferred

| Idea | Why not (now) |
|---|---|
| Run code automatically on pause | Takes the lead and fights "nothing runs until you run it". The board was right to move to Run-only. |
| Observable / marimo-style reactive re-run across blocks | Great for data notebooks. Here it would re-run the person's code without their action and make output change under them. Keep run-on-demand. What to take from these tools is the *stale* marker: when an earlier block that a run depended on was edited, the output dims with a "stale" caption. That one is cheap and worth it (fold it into #4). |
| Desmos-style auto sliders for free variables | Lovely, but it turns a problem into a toy that plays itself. Possibly later as an explicit `/plot` block. |
| Hesitation underline, repeated-term links (from the older board) | The board's own feedback: these are opinions and belong to the coach. Remove them from the board. |
| Infinite canvas (tldraw, Obsidian Canvas) | Free placement means layout work, and it breaks the three lanes, which are the board's core metaphor. The column plus path view plus branches gets most of the benefit. |
| Templates or structured steps (Brilliant) | Brilliant is self-described as "guided bite-sized lessons" with a Check button. That is the AI driving. |
| Streaks, gems, hints economy (riddle apps such as *Riddled: Daily Brain Teasers*) | Gamification, explicitly rejected. Note: "Riddled" turned out to be a riddle app with tile spelling and gem rewards. Nothing to learn from it except what to avoid. |
| Real-time collaboration (`room`) | Out of scope for one person thinking. Maybe later for the coach-as-human or study-pair cases. |
| WYSIWYG math editor (MathLive) | See #6. |

## What each tool does well, and the piece to borrow

| Tool | Does well | Borrow |
|---|---|---|
| Real chalkboard teaching | Panels stay up, so the whole argument is visible. Errors are crossed out, not wiped. Space is planned (main work, side calculation). | Struck traces (#1), path view (#9), three lanes as already built. |
| Jupyter | Cells as units: insert above/below (`A`/`B`), run on demand, output under the code; command vs edit mode. | Insert/move/keyboard (#3, #8). Avoid its hidden-state trap by keeping one Worker per run (already true). |
| Observable / marimo / Pluto | Value shown with every cell; dependency-aware "stale" state. | Show values (#12), stale marker (above). |
| Desmos | Type and see instantly; superb keyboard and audio accessibility. | `=?` evaluation (#6); keyboard and a11y bar (#8). |
| tldraw | Smooth ink (perfect-freehand), a11y live region, reduce-motion toggle. | Ink library and a11y patterns (#10, #8). Not Make Real. |
| Excalidraw | Rough, honest hand-drawn look; a sketch stays a sketch. | The tidy-not-correct stance (#10). |
| Obsidian Canvas | Durable, local, zoomable map of notes. | Persistence (#2), zoom-out (#9). |
| Notion | Block handles and "+" between blocks appear only on hover; `/` commands. | Hidden-until-used insert and move (#3); `/` for sketch and plot blocks. |
| Brilliant | Polished, immediate feedback on a Check. | Only the speed of feedback, through checks the person writes (#4). Not the guided structure. |
| Bret Victor, *Learnable Programming* | "Show the data", and make state visible. | Dots plus actual values (#4, #12). |

## Addendum: building on request, and Python

The user later described Flutter as *"an interactive magical feeling problem solving environment with near zero unneeded friction and a coach that guides thinking"*. They added a requirement: **the person can ask the coach to make anything on the board** (move things, draw a diagram, run a Python script, explain a concept in writing), and he does it. Asked, he builds. Unasked, he still only guides. For the board this means it needs a small, complete **API of verbs** that both the person's keys and the coach's JSON call. The coach can then do anything the person could do by hand, and nothing they couldn't.

### The request path
1. **One way to ask, from anywhere.** Today you type `?` at the start of a new line. Extend it:
   - `?` plus text at the insertion point. Anything he builds lands **there**.
   - Select words in any block and press `?` to ask about that selection, which he receives as a quote anchor (#7).
   - In a code block, `⌘?` asks about the selected code.
   - No menus or modes. The board passes `{request, at: blockId/position, selection}` to the coach.
2. **Immediate acknowledgement, honest latency.**
   - Within about 100 ms of Enter, the butterfly flies to the insertion point, and a hairline placeholder opens where the build will appear. This is attention, not a pause for show.
   - Simple verbs (move, mark, insert a short line) go to the `quick` tier, about 1–2 s.
   - Diagrams, explanations and code go to `default`. The placeholder shows a graphite "building…" with Esc to cancel (the `AbortController` path exists).
   - If you start typing elsewhere, he keeps building, unlike unasked notes.
3. **The result is a normal board object, owned by the person.**
   - A requested build is a regular block (text, math, code, figure) in the coach's hand (sky-blue serif) with a tiny graphite caption: "made on request". The merge session should decide whether this is the one sanctioned exception to "the coach never writes in the centre". I recommend yes, because the person put the cursor there and asked.
   - It is editable, movable and deletable like any block. One ⌘Z removes the whole build, because each request is one entry in the op log (#3).
   - Once the person edits it, the caption drops and it renders in their hand: it is theirs now.
   - Edits leave traces (#1), so "what he made" against "what I changed" stays readable.
4. **The board stays opinion-free while doing this.** It executes verbs and reports facts (ran, `got …`, timed out). The coach chooses what to build. If the request is "solve it for me", the coach (not the board) applies the persona's "Sure? You were close." once, then does it.

### What he can build: the board's verb set
These are added to the coach's `TOOLS` list. Each one is also bound to a key or gesture so the person has the same power.

| Verb | Board side | Person's equivalent |
|---|---|---|
| `insert {at, kind: text/math/code/figure/plot, content}` | Inserts a block (#3). Math is KaTeX through `addChars`. | Typing |
| `move {block, after}` / `group {blocks}` | Reorders rows; animates only if reduced motion is off. | Alt+↑/↓ |
| `edit {block, find, replace}` | Applies the change with a struck trace (#1). Allowed **only** when asked, never unasked. | Edit in place |
| `run {block or code, lang: py/js}` | Runs in the Worker and shows output, check dots and values (#4, #12). Code he writes on request is a normal code block, so the person can tweak it and run it again. | ⌘↵ |
| `figure {nodes, edges, layout}` | Extends today's `figure()` kit beyond five nodes in a row: use **dagre** (cdnjs) or ELK for graph layout, drawn in the chalk style. Add trees, grids and arrays (for algorithm state) and number lines. Skip Mermaid: its look clashes with the chalk style and the result isn't editable. | `/sketch` with tidy (#10) |
| `plot {expr or data, x range}` | Small chalk plot, no sliders unless asked. Plain SVG; no chart library needed. | `/plot` |
| `explain {at, text}` | A written block of short paragraphs plus math. The persona keeps it brief. | Typing |
| `tidy {sketch}` | #10 | `T` |
| `zoom/path`, `branch` | #9, #11 | `Z`, Alt+B |

Unasked, the coach keeps only his current guide verbs (`note`, `mark`, `look`, `hold`, `weigh`, `pencil`, …). Write verbs (`insert`, `move`, `edit`, `run`) are accepted **only when the trigger is a request**. That check should live in code (`act()` rejects them unless `trig.kind==='ask'`), not just in the prompt. "Unasked, he only guides" then holds even if the model slips.

### Keeping friction near zero
- No setup and no modes. Code runs as soon as you press ⌘↵ (Python warmed in the background; see below). Math renders as you type (#6). The board restores itself on load (#2).
- One undo for everything, including his builds.
- Hidden-until-used controls. The only permanent chrome is the board.
- Latency hidden honestly: the flight to the spot plus a placeholder, quick tier where possible, and cancel with Esc.
- The keyboard reaches everything (#8). Asking is `?` wherever you are.

### Python: self-hosting Pyodide beside the page
**Assessment: likely workable, and the best route to real Python (CPython, standard library, optionally numpy or sympy). It needs one short probe before committing.** It beats Brython, which is fine for basics but slow, not CPython, and partial on the standard library.

**Why it should work.**
- The artifact `files` option serves `wasm` as a known web type (artifact.d.ts lists html, js, mjs, json, wasm, …), with up to 15 MB per binary file.
- Pyodide's core fits:
  - `pyodide.asm.wasm` is roughly 8–10 MB.
  - `pyodide.asm.js` is roughly 1 MB.
  - `python_stdlib.zip` is roughly 2–3 MB.
  - `pyodide.js`/`pyodide.mjs` and `pyodide-lock.json` are small.
- The current board already runs `new Function` inside a blob Worker, so the page's CSP evidently allows eval-like code there. In Chromium, `'unsafe-eval'` also permits WebAssembly compilation.

**Unknowns to probe, in order.** Each is one throwaway publish in `coach/research/chalkboard-proto/`:
1. **Same-origin fetch.** Can the page and a blob Worker `fetch()` a relative published file (`connect-src`)? Pass absolute URLs into the Worker with `new URL('py/…', location.href).href`, because relative URLs inside a blob Worker don't resolve against the page.
2. **Wasm compile.** Does `WebAssembly.instantiateStreaming` (or `instantiate` on an ArrayBuffer) succeed? This needs `'wasm-unsafe-eval'` or `'unsafe-eval'`. If `instantiateStreaming` fails on content type, fall back to an ArrayBuffer.
3. **Loading `pyodide.asm.js`.** It may be blocked by `script-src`, if `'self'` isn't listed. Fallback: `fetch` the text and run it through `new Function` / indirect eval, which already works.
4. **The `.zip` content type.** Not in the known list. Publish with an explicit `contentType: 'application/zip'`. If that's refused, publish under another name with `application/octet-stream` and point `loadPyodide({stdLibURL})` at it.
5. **Total size.** About 13–15 MB of files per version is well under the 256 MB cap. Each binary file is under 15 MB.

**How it would run on the board.**
- One long-lived Python Worker, **started on idle after page load**. Python is then warm (about 2–4 s to initialise, after a cached download) by the time anyone types ```` ```py ````.
- Runs reuse the interpreter. Clear user globals between runs (run in a fresh dict) to avoid Jupyter-style hidden state.
- **Timeout:** Pyodide's soft interrupt needs `SharedArrayBuffer`, which needs cross-origin isolation the artifact host almost certainly doesn't give. So the timeout is `worker.terminate()`, and the board keeps a **spare warm Worker** to swap in, so the next run isn't a 3 s cold start.
- Show "stopped at 3 s" plus the last line reached. Use `sys.settrace` for line tracking, but only when show-values (#12) is on, because tracing is slow.
- Checks and values: the AST-rewrite approach from `live-paper.html` (`asserts` with `line`, `ok`, `got`) ports over directly.
- Packages: self-host only what earns its weight.
  - `sympy` (plus `mpmath`, about 6–8 MB of wheels) would make `=?` exact and symbolic. It's tempting for probability work, but heavy, so load it lazily on first `import sympy`.
  - Skip numpy unless asked.
- Fallback: if the probe fails, JS stays the default and Brython is plan B (see #5).

**Effort:** S for the probe (half a day), M to integrate (worker pool, checks, timeout swap). This changes recommendation #5: try self-hosted Pyodide first, and fall back to Brython.

## Sources

- Board teaching practice: [Oldenburg, blackboard lecture technique](https://uol.de/en/icbm/mathematical-modelling/lectures/blackboard) · [Board technique (learning wiki)](https://learning.subwiki.org/wiki/Board_technique) · [Edinburgh Teaching Matters, "A clean slate"](https://blogs.ed.ac.uk/teaching-matters/a-clean-slate/) · [Warwick essay, "A dusty discipline"](https://homepages.warwick.ac.uk/staff/Samuel.Le-Fourn/contenu\Reflexions_mathematiques/Adustydiscipline.pdf) · [eChalk paper (ASEE)](https://peer.asee.org/774.pdf)
- Notebooks: [marimo vs Jupyter, reactive notebooks](https://www.refontelearning.com/blog/marimo-vs-jupyter-reactive-notebooks) · [LWN, An introduction to Pluto](https://lwn.net/Articles/836014) · [Deepnote, reactive notebooks](https://medium.com/deepnote/reactive-notebooks-in-deepnote-78df7b43d784)
- Desmos accessibility: [Desmos accessibility features](https://help.desmos.com/hc/en-us/articles/4404860698253) · [Desmos Audio Trace](https://help.desmos.com/hc/en-us/articles/37064105800333-Audio-Trace)
- tldraw: [accessibility](https://tldraw.dev/sdk-features/accessibility) · [screen reader example](https://tldraw.dev/examples/screen-reader-accessibility) · Make Real overview ([aitoolsatlas](https://aitoolsatlas.ai/tools/tldraw-make-real))
- Excalidraw: [Excalidraw for designers (hackdesign)](https://www.hackdesign.org/toolkit/excalidraw/)
- Python without wasm: [brython on npm](https://npmjs.com/package/brython) · [Skulpt](https://skulpt.org/)
- Math input: [MathLive (GitHub)](https://github.com/arnog/mathlive) · [mathlive on npm](https://npmjs.com/package/mathlive)
- Bret Victor: [Learnable Programming, summary by Ole Begemann](https://oleb.net/blog/2012/09/learnable-programming/) (original at worrydream.com/LearnableProgramming)
- Brilliant: [brilliant.org](https://brilliant.org/)
- Riddled: [Riddled: Daily Brain Teasers (App Store)](https://apps.apple.com/us/app/-/id6760156166)
- Not retrieved but referenced from working knowledge (verify versions before use): perfect-freehand (npm), CodeMirror 6 (`+esm` on jsdelivr), math.js (cdnjs), `@cortex-js/compute-engine` (npm), the $1/$P gesture recognizers (Wobbrock et al.), and the W3C Web Annotation TextQuoteSelector (exact, prefix, suffix).

## Open checks before building

1. Does Brython run inside a blob Worker via `importScripts` under the artifact CSP? Prototype in `coach/research/chalkboard-proto/` before committing to Python.
2. Does `+esm` from jsdelivr load under the artifact's `script-src`? It should (same host), but the module imports chain more jsdelivr URLs, so confirm.
3. How large can a `db` doc be? A long board with code and history could pass 100 KB, in which case split it into per-block docs.

## Picks for the master demo (in order)

1. **Edit in place with struck traces** (#1). The board's own first rule, made true for the person.
2. **Board persists across visits** (#2). Reload and your attempt is still there, traces and all.
3. **Insert between blocks, plus board undo** (#3). Hover "+" and ⌘Z.
4. **Checks with a dot each and the actual value** (#4). Folds in the "stale" marker.
5. **`=?` quick evaluation, plus a live KaTeX preview** (#6). Only when asked, held back while a guess is sealed.
6. **Path view on `Z`** (#9). Gives look-back a map the person can read.
7. **Keyboard map and reduced motion / screen-reader text** (#8). Cheap, and makes the board calmer.
8. **Quote anchors with prefix/suffix** (#7). Invisible, but every coach mark lands right.
9. **Ask him to build it** (addendum). `?` at the cursor or on a selection. He flies there, and the build appears as a normal, editable "made on request" block that one ⌘Z removes. Write verbs are gated in code to requests only.
10. **Python by self-hosted Pyodide** (addendum), warmed on idle, with a spare Worker for timeouts. Run the CSP probe first; if it fails, JS stays the default.

Next if there is room: CodeMirror (#5), and sketch-with-tidy (#10). Branches (#11) and show-values (#12) wait for real usage.

**Busy/leading flags to carry into the merge:** never auto-run, auto-evaluate, auto-tidy or auto-test. Every new control stays hidden until hover, focus or a typed trigger. Traces and captions are graphite, never coloured light. The board states facts (`got [1,3,2]`, `≈ 0.117`, `stale`) and never judgements (`wrong`, `almost`, `nice`).
