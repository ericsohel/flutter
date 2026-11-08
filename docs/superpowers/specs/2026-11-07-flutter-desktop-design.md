# Flutter desktop: design

Date: 2026-11-07. Status: draft for approval.

## Intent: why this exists

Flutter is a place to learn anything by rediscovering it. A person brings a problem and works it out themselves on a calm, ink-on-paper board, guided by Flutter, a small ink-butterfly coach (Pólya + Po-Shen Loh + von Neumann + a Jane Street quant: sharp, humble, brief, never hands over the answer).

The board's own agents keep the thinking organised:
- The **Scribe** tidies wording and typesets maths.
- The **Placer** connects each line to the question it serves.
- The **Shape agent** arranges a question's ideas as a fan, chain, stack or split.
- The **Visualizer** draws the idea under its card.

The prototype (`app/lantern/lantern.html`, one ~1,000-line HTML file published as a claude.ai artifact) proved the idea. In eight user-simulation trials, from Monty Hall to Fermat's Last Theorem, the simulated learner reached the solution in their own words every time. It also hit the limits of a single file running inside claude.ai:
- no control over performance;
- animation tied to a throttled iframe;
- Python in an in-browser imitation;
- no real persistence;
- slow, non-streamed agent replies.

This project rebuilds it as a real desktop app: the same product, rebuilt properly, with motion that is hyper-smooth (120 fps) and a camera that feels intelligent.

## Goals (v1)

1. **Full parity with the prototype**, rebuilt cleanly:
   - the board, questions, ideas with bullet-journal glyphs, claims and folding;
   - the Pen with kind detection;
   - the five Claude roles: coach, Scribe/Placer, Shape agent, Visualizer, drawings;
   - pictures under ideas and the Words/Pictures switch;
   - red pen and runnable code;
   - the calm layout with wide, balanced rows;
   - undo/redo, session recording and replay demos;
   - Flutter's margin, with one current note.
2. **120 fps, hyper-smooth motion:**
   - every glide, fold and camera move renders at the display's refresh rate (120 Hz on ProMotion Macs, 60 Hz elsewhere);
   - no dropped frames during layout changes, agent replies or code runs;
   - frame budget under 8 ms on the main thread.
3. **A smart camera** that frames what you're working on, follows new work, anticipates where the next card lands, and never fights you (details below).
4. **Real local Python** (the user's `python3`) and JavaScript execution for code cards.
5. **Boards saved automatically** and reopened from a list. Nothing is ever lost.
6. **Streamed agent replies:**
   - cards update as Claude's reply arrives instead of after 7–25 s;
   - independent agents run in parallel;
   - nothing blocks typing.
7. **The first user is Eric**, on his Mac, using his own Claude plan.

**What "parity" means** (decided after the builder check): the prototype as it stands today, with all eight trials' fixes, plus its known open bugs fixed during the port. New features from the trial lists still wait. The open bugs are listed under "Next" in `app/lantern/trials/LOG.md`, and include:
- kind decided by meaning, not by regex;
- a line that refutes and corrects becomes `corrects`, not red;
- the Shape agent asked once, after the Scribe's links;
- ids restored correctly after a replay;
- the coach's event queue not dropping events.

## Non-goals (v1)

- Accounts, cloud sync, sharing, collaboration.
- Mobile apps. Windows/Linux builds may work but are untested and unsupported.
- App-store distribution or signing for public release.
- The open trial findings (a proof-map overview for big boards, a "tell me" mode for named theorems, Flutter correcting himself). They come next, on this base.
- A server or backend of any kind.

## Anti-goals (a failure even if it works)

- **Motion that janks, shakes, bounces or snaps.** The board is still unless meaning changes; then cards glide once.
- **Agents that give away the answer or name the method before the learner does.**
- **Losing any part of a board.**
- **Feeling like a generic productivity app** rather than calm ink on paper, art-like and minimal. Every mark and motion carries meaning; red only means wrong.
- **A camera that moves when you didn't expect it, or fights your pan or zoom.**

## Constraints

- **Claude access.** Use the learner's own Claude plan through the Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`, Node) or the `claude` CLI, logged in as the user, exactly like the trial bridge (`app/lantern/trials/live_server.py`).
  - Anthropic does not allow third-party products to offer claude.ai login or plan limits to other people without approval.
  - So the Claude connection sits behind a swappable interface (the "Brain"), with an API-key implementation possible later. v1 ships only the plan-based one.
- **Platform.** macOS first, with Eric's toolchain: Node 26, npm (no pnpm), Python 3.14.
- **Reference behaviour.** The prototype is the reference. Its rules, tuned over the trials, are carried over deliberately, not reinvented. These include:
  - the agent prompts and guards (`OWN_WORDS`, `keepsMeaning`, `leakFree`, red-pen as an executable `{test, expect}`, refutes-only-when-wrong, look back only after an answer card);
  - the layout shapes, sticky sides and screen-sized rows;
  - the calm motion rules.

  `app/lantern/OPTIMIZATIONS.md` and `app/lantern/trials/LOG.md` record why each rule exists.
- **Fonts:** Newsreader (serif), Instrument Sans (sans) and JetBrains Mono, bundled locally (no network dependency), plus KaTeX for maths.
- **Look:** light ("paper") and dark themes, using the prototype's tokens.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | **Electron + TypeScript + React** | Node main process runs the Agent SDK/CLI natively; Chromium renders consistently, with GPU compositing and 120 Hz `requestAnimationFrame`; real `python3`; SQLite. Costs a ~100 MB download and is desktop-only. | **Chosen** (by Eric) |
| B | Tauri + the same front end | Tiny native shell, but the Agent SDK is Node-only, so it needs a bolted-on Node sidecar; WebKit on macOS has weaker 120 Hz and compositor behaviour. | Rejected: more moving parts, no felt gain |
| C | Browser web app + local helper server (as in the trials) | Fastest start, but two processes and no installer, and browsers throttle background tabs and animations. | Rejected: the throttling is exactly what hurt the prototype |

## The how (decided)

### Stack

- **Electron**, current stable, with `electron-vite` for dev and build, and `electron-builder` for a local `.dmg`.
- **TypeScript** everywhere, strict mode.
- **React 19** for the UI chrome (Pen, margin, menus, board list). The board itself is not React-rendered per frame (see Rendering).
- **CodeMirror 6** for code cards and the Pen in code mode; **KaTeX** for maths.
- **better-sqlite3** in the main process for storage.
- **Vitest** for unit tests; **Playwright** (Electron mode) for app tests.

### Process architecture

```
main process (Node)
  Brain service      Agent SDK / claude CLI, a queue, streaming, cancellation
  Runner service     local python3 / node subprocess with a timeout and output cap, per code card
  Store service      SQLite: boards, op logs, snapshots
  ── typed IPC (preload, contextIsolation on, no nodeIntegration in the renderer) ──
renderer (Chromium)
  Model              the board as an append-only op log + derived state (pure TS)
  Agents             prompts, request builders, reply validators/guards (pure TS)
  Layout worker      the shapes plus the offscreen solver (pure TS, in a Web Worker)
  Motion             per-card damped springs, the camera, the frame loop (rAF)
  Render             DOM cards, transform-only; one canvas/SVG layer for links; the Flutter sprite
  UI (React)         Pen, margin, board list, menus, Words/Pictures, key
```

### The board model: event-sourced

The prototype already records every board operation (`rec()` / `applyOp()`): problem, question, idea, rel, strike, close, think, redpen, run/out, text, move, kind, shape, fig, from, phase and so on. That becomes the core:
- **Model.** A board is its op log. Derived state (nodes, links, shapes) is a pure function of the log.
- **Saving.** Append each op to SQLite as it happens. Snapshot every N ops so loading is fast.
- **Undo/redo never delete** (decided after the builder check).
  - A step marker per user action. Undo marks that step's ops "undone" and re-derives; redo clears the mark. This is the prototype's `markStep`/`rebuildTo`, made first-class and non-destructive.
  - Writing something new after an undo starts a new branch. The undone ops (and any agent replies for them) stay in SQLite with their mark, so nothing is ever lost from disk.
  - `ops` therefore carries `step` and `undone` columns; derivation skips undone ops.
- **Replay demos** are a log played with pacing; the Two Sum demo is a bundled log.
- **Agents append ops too,** always tagged with the step they belong to. A reply that arrives after its step was undone is dropped.

### Rendering and 120 fps motion

- **Cards are DOM elements**, absolutely positioned and moved only with `transform: translate3d(...)` and `will-change: transform`. Their content (text, KaTeX, CodeMirror) re-renders only when it changes, never per frame.
- **One frame loop on `requestAnimationFrame`**, using real frame timestamps, so motion runs at the display's rate (120 Hz on ProMotion). The loop only:
  - integrates springs;
  - writes transforms;
  - redraws the link layer.

  It does no layout reads. All sizes are measured once, after a content change, with `ResizeObserver`, and cached.
- **Layout runs in a Web Worker.**
  - The main thread sends the structure plus measured sizes; the worker solves (shapes, slots, the force solve run to rest) and returns target positions.
  - Solves are coalesced: at most one in flight, plus the latest pending.
  - The main thread never blocks on layout.
- **Motion model.** Per card, a critically damped spring toward its target, as in the prototype (ω ≈ 9, ~0.5 s settle, no overshoot). It keeps velocity when the target changes mid-glide, so motion bends rather than restarts. Nudges under 6 px are ignored. New cards fade in at their place. Nothing moves when idle.
- **Links** are drawn each frame from the cards' current (drawn) positions on one canvas (or a single SVG path set), so they stay glued to gliding cards. Pictures under cards are static SVG inside the card.
- **Performance budget:**
  - under 8 ms of main-thread work per frame with 100 cards;
  - no long tasks over 50 ms during interaction;
  - measured with `performance.mark`/`measure` and a dev overlay (fps, frame time, solve time).

### The smart camera

The camera is its own damped spring (position and zoom) and follows these rules, in priority order:
1. **You win.** Any pan, scroll, trackpad pinch or zoom hands the camera to you. It doesn't move on its own again until you double-click empty space or press a "recentre" key, or until you add something and the new work would be off-screen.
2. **Frame the focus at a readable size.** The focus is the question you're on, with its ideas, plus its parent if it fits. The scale never drops below the readable minimum (0.9, or 0.75 in Looking back). The whole board is shown only if it fits at that size.
3. **Follow new work, and anticipate it.**
   - When you press Enter, the camera starts moving toward where the new card will land (the layout worker returns the target before the card appears), so the card arrives in view instead of the view chasing it.
   - The card you just wrote or ran stays in view, clear of the Pen and the margin, until a newer card arrives.
4. **Comfort.**
   - Velocity and zoom-rate limits, and ease-in/ease-out, so there are no lurches.
   - Small focus changes (within the visible area) don't move the camera at all.
   - Keep-out zones: the Pen, the top bar and Flutter's margin.
5. **Overview.** A key toggles an animated zoom-out to the whole board and back to where you were. A full proof-map overview is a later project.

Input: trackpad two-finger pan with momentum, pinch zoom around the cursor, mouse-wheel zoom, and space-drag to pan.

### Agents

- **Port the prompts and guards from the prototype verbatim first,** then refactor. One module per role, each with a request builder (board → prompt) and a reply validator (JSON → safe ops). Guards stay exactly as tuned:
  - `OWN_WORDS`;
  - `keepsMeaning`;
  - `leakFree`;
  - no-reveal in pictures;
  - refutes only when wrong;
  - an answer card before Looking back;
  - "code not run yet" honesty;
  - no internal ids in notes.
- **Brain service (main process):**
  - one interface: `ask(role, prompt, {stream, schema, signal}) → stream of partial text plus a final JSON`;
  - the plan-based implementation uses the Agent SDK (or the `claude` CLI as a fallback);
  - concurrency of about 3, with a priority order: Scribe/Placer, then coach, then Shape, then Visualizer;
  - cancellation on undo or new problem;
  - timeouts;
  - a per-prompt cache for identical requests;
  - every call logged to a local JSONL file (prompt, reply, ms) for debugging, like `trials/logs/calls.jsonl`.
- **Streaming never shows unchecked text** (decided after the builder check):
  - Flutter's note streams sentence by sentence; each sentence appears only after passing the local guards (no named method the learner hasn't written, no internal ids, no numbers or answers the board doesn't contain).
  - The Scribe's tidied wording and all structural ops (move, links, kind, shape) apply only when the whole reply validates.
  - While a card waits, it shows a quiet "tidying…" mark.
  - Streaming therefore means faster first words from Flutter and acting the moment a final reply validates. It never means showing text that may be retracted.
- **Models per role** (Eric's go-ahead with the recommended mix): Haiku 5.5 for Scribe/Placer and the Shape agent, where speed matters; Sonnet 5.5 for Flutter (coach), the Visualizer and drawings, where judgement and taste matter.
  - Each role's model is one setting.
  - The prompts were tuned on the fast tier, so the coach and Visualizer prompts get a re-tuning and live-guard pass (the opt-in live tests) before parity is claimed.
- **Offline / no-Claude fallback:** the prototype's local rules (`habits`, local tidy, word-overlap placement, local shapes, built-in pictures) keep the board usable.

### Code execution

- **Python:** the user's `python3`, run as a subprocess per run, with a 10 s timeout and a stdout/stderr cap. JavaScript runs in a sandboxed Node `vm`.
- **No network or filesystem sandbox in v1**, because it's Eric's own machine. Documented as a known limit before any public release.

### Storage

- A SQLite file in the app's data folder.
- Tables:
  - `boards` (id, title, created, updated, theme);
  - `ops` (board_id, seq, step, json);
  - `snapshots` (board_id, seq, json).
- A board list on launch, plus "new problem" and the bundled Two Sum demo.

## Testing

- **Unit (Vitest):**
  - model derivation from op logs;
  - undo/redo;
  - each agent's validator against recorded real replies;
  - the layout engine. Golden layouts from the trial sessions (`app/lantern/trials/run-*/session.json`) must give 0 overlaps, no runaways, wide-before-tall rows and stable positions.
- **App (Playwright + Electron):**
  - replay the recorded trial sessions end to end;
  - assert no console errors and 0 px idle motion;
  - assert a single speed peak per glide;
  - assert the camera keeps the newest card in view.
- **Performance:** an automated frame-time test that replays a 60-card session and asserts p95 frame time under 8.3 ms on Eric's Mac.
- **Live agent tests (opt-in, they cost plan usage):** a small set of scripted lines through the real Brain, checking the guards hold.

## Left to the builder

- Exact folder layout inside `desktop/`, file names and module boundaries beyond those above.
- State management for the React chrome. Keep it small; the board model is not React state.
- Canvas vs SVG for the link layer, whichever meets the frame budget.
- Spring constants and camera tuning, within the stated feel.
- The order of porting, provided parity is reached before new features.

## Where things live

- New code: `desktop/` in this repo.
- The prototype stays in `app/lantern/` as the reference and source of the prompts, guards and recorded sessions.
- This design: `docs/superpowers/specs/2026-11-07-flutter-desktop-design.md`.
