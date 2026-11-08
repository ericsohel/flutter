# Flutter Desktop: Plan 1, Foundation, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop app where you can open a board, write lines with the Pen, and watch them land on a calm, wide, 120 fps board with a smart camera. It saves automatically, supports undo and redo, and plays the Two Sum demo and the recorded trial sessions. There is no Claude yet; that's Plan 2.

**Architecture:**
- Electron. The main process owns SQLite storage behind a typed preload bridge.
- The renderer holds an event-sourced board model: an op log, plus derived state as a pure function of the log.
- A Web Worker solves the layout offscreen.
- A single `requestAnimationFrame` loop moves DOM cards by `transform` only, using critically damped springs, and draws links on one canvas.
- React renders only the chrome: the Pen, the board list and the top bar.

**Tech Stack:** Electron (current stable), electron-vite, TypeScript (strict), React 19, KaTeX, better-sqlite3, Vitest, Playwright (Electron).

**Spec:** `docs/superpowers/specs/2026-11-07-flutter-desktop-design.md`

**Reference implementation:** `app/lantern/lantern.html` (the prototype). Where a task says "port", reproduce that function's behaviour exactly. Its rules were tuned over eight trials (see `app/lantern/OPTIMIZATIONS.md`, `app/lantern/trials/LOG.md`). Recorded sessions to test against: `app/lantern/trials/run-{1..8}/session.json` and `app/lantern/trials/flt/session.json` (`{title, ops:[{t, op, ...}]}`).

**Later plans:**
- **Plan 2, agents:** the Brain service, streaming with guards, and the Scribe/Placer, Shape, coach, Visualizer and drawing roles, with models per role.
- **Plan 3, parity and polish:**
  - the code runner (local python3 / Node vm);
  - pictures under ideas, the Pictures view and the red pen;
  - Flutter's margin and sprite;
  - themes;
  - a `.dmg`.

## Global Constraints

- All new code lives in `desktop/`. Do not modify `app/lantern/`; it is the read-only reference and test-data source.
- Node 26, npm (pnpm is not installed), macOS first.
- TypeScript `strict: true`. The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, and talks to the main process only through the preload bridge.
- The board is still unless meaning changes. No per-frame physics. Card motion is critically damped: ω = 9 s⁻¹, no overshoot, ~0.5 s settle. A retarget keeps velocity. Moves under 6 px are ignored. New cards appear at their place.
- Frame budget: under 8 ms of main-thread work per frame. Layout never runs on the main thread. The frame loop reads no layout: sizes come from `ResizeObserver` only.
- Camera minimum readable scale: 0.9, or 0.75 in the `back` phase. Keep-out zones: the Pen (bottom), the top bar, and the right margin (310 px when the window is wider than 760 px).
- Fonts are bundled locally: Newsreader, Instrument Sans, JetBrains Mono, plus KaTeX's fonts. No network at runtime.
- Undo never deletes. Undone ops stay stored with `undone = 1`.
- Glyphs (exact): `answer ●, example ◇, observation –, conjecture △, attempt →, check ✓, counter ×, reframing ↻, diagram ◫`.
- Colour tokens (exact, from the prototype's `:root`). Light: `--paper #f5f1e8 --ink #1b1916 --ink2 #5c5750 --ink3 #9a948a --rule #d9d2c4 --red #b3362c`. Dark: `--paper #171511 --ink #ece6da --ink2 #b3ab9d --ink3 #7a7366 --rule #3a352d --red #e0705f`.
- Red only means wrong. In this plan, red is used only for `counter` cards and the `refutes` / `corrects` / `opens` link styles.

## Review Focus

1. **A board with 0, 1 or 200+ cards.** An empty board shows the Pen and nothing else. One card is framed at scale ≤ 1. A 238-op session (Fermat) loads in under 1 s and keeps the frame budget. Tests are in Tasks 5 and 11.
2. **Undo to an empty board, then redo.** Undoing past the first step leaves an empty board without crashing. Redo restores it exactly. After undo, writing a new line starts a new branch, and the old ops stay in SQLite with `undone=1`. Tests are in Tasks 3 and 4.
3. **Quitting mid-glide or mid-solve.** Reopening restores every card, with positions re-solved and no op lost. Each op is written to SQLite before it is applied. Test is in Task 12.
4. **Huge or awkward card content.** A 2,000-character line, a 60-line code block, LaTeX that fails to parse, and RTL or emoji text. Cards cap at their max width, KaTeX failures fall back to the raw text in italics, and layout stays overlap-free. Tests are in Tasks 8 and 5.
5. **Window resizes and the 60 ↔ 120 Hz switch** (e.g. dragging between displays). Motion uses real frame timestamps (dt-based), so speed is identical at any refresh rate. Rows re-flow on resize, without a jump, in one glide. Tests are in Tasks 7 and 6.

---

## File structure

```
desktop/
  package.json  electron.vite.config.ts  tsconfig*.json  vitest.config.ts  playwright.config.ts
  resources/fonts/…  resources/demos/two-sum.json
  src/main/index.ts            window, app lifecycle
  src/main/store.ts            SQLite: boards, ops, snapshots
  src/main/ipc.ts              typed IPC handlers
  src/preload/index.ts         window.flutter bridge (typed)
  src/shared/types.ts          Op, BoardNode, Link, Kind, Shape, Fig: shared by every layer
  src/renderer/index.html  src/renderer/main.tsx  src/renderer/styles.css
  src/renderer/model/derive.ts      ops → BoardState (pure)
  src/renderer/model/history.ts     steps, undo/redo, branches (pure)
  src/renderer/model/session.ts     a board session: history + persistence + listeners
  src/renderer/layout/shapes.ts     localShape, slots (pure)
  src/renderer/layout/solve.ts      forces + solve to rest (pure)
  src/renderer/layout/worker.ts     Web Worker entry
  src/renderer/layout/client.ts     coalescing client for the worker
  src/renderer/motion/spring.ts     critically damped spring
  src/renderer/motion/camera.ts     smart camera (pure rules + spring)
  src/renderer/motion/loop.ts       the single rAF frame loop
  src/renderer/render/cards.ts      imperative DOM cards (create/update/transform)
  src/renderer/render/links.ts      link canvas
  src/renderer/render/rich.ts       text + KaTeX rendering
  src/renderer/pen/sniff.ts         kind detection, isCode, tidy, localPlace (pure)
  src/renderer/ui/App.tsx  ui/Pen.tsx  ui/TopBar.tsx  ui/BoardList.tsx
  src/renderer/replay/player.ts     paced replay with typing
  tests/unit/*.test.ts   tests/e2e/*.spec.ts   tests/fixtures/ (copies of the trial sessions)
```

---

### Task 1: Scaffold the app

**Files:** Create `desktop/` with `package.json`, the electron-vite config, the tsconfigs, `vitest.config.ts`, `playwright.config.ts`, `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/{index.html,main.tsx,styles.css}`, `src/renderer/ui/App.tsx`, `resources/fonts/` (download the woff2 files once into the repo), and `tests/e2e/launch.spec.ts`.

**Interfaces:**
- Produces: `npm run dev`, `npm run build`, `npm test` (Vitest), `npm run e2e` (Playwright against the built app); a window titled `Flutter` with `background: var(--paper)`; `window.flutter` (empty object for now).

- [ ] **Step 1: Write the failing e2e test** `tests/e2e/launch.spec.ts`: launch Electron with `_electron.launch`, assert `await page.title() === 'Flutter'`, assert the computed `body` background is `rgb(245, 241, 232)` in light mode, and assert there are no console errors.
- [ ] **Step 2: Run** `cd desktop && npm run build && npm run e2e`. Expected: FAIL (no app).
- [ ] **Step 3: Scaffold**
  - Use the electron-vite React + TS template, with the window at 1440×900 and min 900×600.
  - Copy the colour tokens and both theme blocks verbatim from Global Constraints.
  - Load the fonts with `@font-face` from `resources/fonts`.
  - Set the CSP to `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:`.
- [ ] **Step 4: Run** `npm run build && npm run e2e`. Expected: PASS.
- [ ] **Step 5: Commit** `git add desktop && git commit -m "desktop: scaffold Electron + React + TS app"`

### Task 2: Shared types and board derivation

**Files:** Create `src/shared/types.ts`, `src/renderer/model/derive.ts`, `tests/unit/derive.test.ts`. Copy `app/lantern/trials/run-*/session.json` and `flt/session.json` into `tests/fixtures/`.

**Interfaces:**
- Produces (in `types.ts`):
  - `type Kind = 'answer'|'example'|'observation'|'conjecture'|'attempt'|'check'|'counter'|'reframing'|'diagram'`
  - `type Shape = 'fan'|'chain'|'stack'|'split'`
  - `type LinkType = 'serves'|'sub'|'uses'|'refutes'|'corrects'|'opens'`
  - `interface Fig { w:number; h:number; els:FigEl[]; caption?:string; kind?:string }`, where `FigEl` is the prototype's figure element union (`line|arrow|circle|ellipse|dot|rect|path|text`, fields as in `figSVG`).
  - `type Op`: a discriminated union on `op` covering exactly the prototype's recorded ops: `problem{text}`, `restate{text}`, `question{id,parent,text}`, `idea{id,on,kind,text,fig?}`, `rel{a,b,t2}`, `sig{id,ch}`, `strike{id}`, `close{id,claim}`, `suggest{id,claim}`, `think{at,text,tone?,red?,fig?}`, `redpen{id,line,text}`, `run{id}`, `out{id,out,err}`, `text{id,text}`, `move{id,to}`, `kind{id,kind}`, `shape{q,shape,order?,against?,mine?}`, `fig{id,fig}`, `livefig{key,fig}`, `from{q,from}`, `phase{p}`. Every op also has `t:number`.
  - `interface BoardNode { id; type:'P'|'q'|'i'; parent?; from?; kind?:Kind; text; src?; out?; err?; open?:boolean; claim?; struck?; refuted?; redpen?; shape?:Shape; order?:string[]; against?:string[]; shapeMine?; fig?:Fig; orig?; sig?:string; folded?:string[]; vis:boolean }`
  - `interface Link { a:string; b:string; t:LinkType }`
  - `interface Note { at:string; text:string; tone?:string; red?:boolean; fig?:Fig; t:number }`
  - `interface BoardState { nodes:Map<string,BoardNode>; order:string[]; links:Link[]; notes:Note[]; phase:string; liveFigs:Record<string,Fig> }`
- Produces (in `derive.ts`): `derive(ops: Op[]): BoardState` (pure; never throws; skips an op that references a missing id).

- [ ] **Step 1: Write the failing tests** in `derive.test.ts`:
  - `derive([])` has 0 nodes and phase `'gathering'`.
  - For each fixture, `derive(ops)` doesn't throw. Its node count equals 1 + the number of `question` + `idea` ops, and the number of nodes with `open===false` equals the number of distinct `close` ids.
  - For run-3: the node targeted by any `rel{t2:'refutes'}` whose target is an idea has `refuted===true`.
  - After `close`, the closed question's descendant ideas have `vis===false` (port `closeQ`'s recursive fold).
  - `idea` ops on `P` get `parent:'P'`.
  - A `code`-kind `attempt` (multiline text) stores the text in `src`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/derive.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `derive`** by porting the state effects of the prototype's `applyOp` and the functions it calls: `problem`, `question`, `idea` (`code` detection via `isCode`), `rel` (`refutes` sets `refuted`, `serves`/`sub` links on creation), `strike`, `closeQ` (fold), `growFrom`, `moveTo`, `setText`, the kind change, the shape fields, `think` → notes, `phase`. Ignore DOM-only effects.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `git commit -am "desktop: shared types and op-log derivation"`

### Task 3: History: steps, undo and redo without deleting

**Files:** Create `src/renderer/model/history.ts`, `tests/unit/history.test.ts`.

**Interfaces:**
- Consumes: `Op`, `derive`.
- Produces: `class History { constructor(ops?: StoredOp[]); beginStep(): number; append(op: Op): StoredOp; undo(): boolean; redo(): boolean; canUndo:boolean; canRedo:boolean; live(): Op[]; all(): StoredOp[]; onChange(fn:()=>void): ()=>void }`, where `interface StoredOp { seq:number; step:number; undone:boolean; op:Op }`.
- Semantics:
  - `undo` marks every op of the latest live step `undone=true`; `redo` un-marks the most recently undone step.
  - `beginStep` after an undo starts a new branch: redo becomes impossible, and the undone ops stay in `all()`.
  - Ops appended by agents for a step that is now undone are stored as `undone=true` immediately.

- [ ] **Step 1: Write the failing tests:**
  - 2 steps → undo → `live()` equals step 1's ops;
  - redo restores both;
  - undo ×3 on 2 steps returns `false` the 3rd time with an empty `live()`;
  - after undo plus a new step, `canRedo===false` and `all().filter(o=>o.undone).length` equals the undone step's op count;
  - `append` with a step that is undone stores `undone:true`;
  - `seq` is strictly increasing.
- [ ] **Step 2: Run** `npx vitest run tests/unit/history.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `History`.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 4: Storage in the main process

**Files:** Create `src/main/store.ts`, `src/main/ipc.ts`; modify `src/preload/index.ts`; create `tests/unit/store.test.ts` (run under Node in Vitest).

**Interfaces:**
- Consumes: `StoredOp`.
- Produces:
  - `class Store { constructor(file:string); listBoards(): BoardMeta[]; createBoard(title:string): BoardMeta; appendOps(boardId:string, ops:StoredOp[]): void; setUndone(boardId:string, seqs:number[], undone:boolean): void; loadBoard(boardId:string): StoredOp[]; renameBoard(id,title); deleteBoard(id) }`, where `interface BoardMeta { id:string; title:string; created:number; updated:number }`.
  - Snapshots every 200 ops, as derived `BoardState` JSON, used to speed up `loadBoard`.
  - Preload bridge: `window.flutter.store` with the same methods, async, via `ipcRenderer.invoke`.
  - Schema (exact): `boards(id TEXT PK, title TEXT, created INT, updated INT)`; `ops(board_id TEXT, seq INT, step INT, undone INT, json TEXT, PRIMARY KEY(board_id, seq))`; `snapshots(board_id TEXT, seq INT, json TEXT)`.
  - The database file is `app.getPath('userData')/flutter.db`, in WAL mode.

- [ ] **Step 1: Write the failing tests** against a temp file:
  - create/list/rename/delete;
  - append 500 ops and reload them in seq order;
  - `setUndone` survives a reload;
  - the run-8 fixture round-trips byte-identically (JSON compare);
  - two boards don't mix.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the store, IPC handlers and preload bridge. Rebuild better-sqlite3 for Electron with `electron-builder install-app-deps` in `postinstall`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 5: The layout engine (pure)

**Files:** Create `src/renderer/layout/shapes.ts`, `src/renderer/layout/solve.ts`, `tests/unit/layout.test.ts`.

**Interfaces:**
- Consumes: `BoardState`.
- Produces:
  - `interface LayoutInput { nodes: LNode[]; viewport:{w:number;h:number;margin:number} }`, where `interface LNode { id; type; parent?; from?; kind?; struck?; refuted?; open?; vis; shape?; order?; against?; side?:1|-1; w:number; h:number; x?:number; y?:number; pinned?:boolean }`.
  - `localShape(q, ideas, links): Shape`, a port of the prototype's `localShape`.
  - `solve(input: LayoutInput, prev: Map<string,{x:number,y:number}>): Map<string,{x:number,y:number,side?:1|-1}>`.

  `solve` ports the prototype's layout:
  - `slots` (wide before tall; sticky side; `per = max(2, min(perMax, ceil(sqrt(n·1.6))))`, with `perMax = clamp(floor((viewport.w − margin − 160)/(270·0.9)), 2, 4)`; chain/stack/split/fan exactly as the prototype);
  - `hangAt` / `anchorOf` for questions grown from cards;
  - `freeAngle`, with the horizontal bias `−|sin a|·0.6`;
  - `step`'s forces, with the `own()` rule (a card never pushes its own question, or a question hung from it), box separation with velocity halving, the non-finite / ±8000 guard;
  - seeding from slots, then running up to 500 iterations to rest.

  It returns targets. Moves under 6 px versus `prev` keep the `prev` position.
- Test helper: `sizeOf(node)`, which estimates `w = min(262, 7.4·chars + 24)` and `h = 23·ceil(7.4·chars/238) + 30` (code: 19 px per line + 40), so tests run without a DOM.

- [ ] **Step 1: Write the failing tests.** For every fixture, derive the state, size it with `sizeOf`, `solve` with viewport 1440×900, and assert:
  - **0 overlaps:** every pair of visible boxes overlaps by ≤ 20 px in x or y;
  - **bounded:** all |coord| < 8000;
  - **wide before tall:** for each question with ≥ 4 visible ideas, the bounding box of its ideas has width ≥ height;
  - **stable:** solving the same input twice with `prev` gives identical positions;
  - **local:** adding one idea to a question moves (> 6 px) only that question's ideas, plus questions hung from them;
  - **edge cases:** an empty input returns an empty map; 1 node gives P at (0,0); a 2,000-char node and a 60-line code node (via `sizeOf`) produce no overlaps.
- [ ] **Step 2: Run** `npx vitest run tests/unit/layout.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `shapes.ts` and `solve.ts` as above. The geometry must reproduce the prototype's; any constant you change must be justified by a failing assertion.
- [ ] **Step 4: Run.** Expected: PASS for all 9 fixtures.
- [ ] **Step 5: Commit.**

### Task 6: The layout worker and client

**Files:** Create `src/renderer/layout/worker.ts`, `src/renderer/layout/client.ts`, `tests/unit/layoutClient.test.ts`.

**Interfaces:**
- Consumes: `solve`, `LayoutInput`.
- Produces: `class LayoutClient { request(input: LayoutInput): void; onResult(fn:(targets:Map<string,{x:number,y:number}>, seq:number)=>void) }`.
  - Coalescing: at most one solve in flight. While one runs, only the latest pending request is kept.
  - Results for a request superseded before it started are discarded.
  - `prev` is the client's last result.
  - A viewport resize is just another request.

- [ ] **Step 1: Write the failing tests** with a fake worker (inject a `post` function):
  - 5 rapid requests cause exactly 2 solves (the first and the last);
  - a result's `seq` is monotonic;
  - a resize request re-flows the rows, so the row count changes when width drops from 1440 to 900.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** using a module Worker (`new Worker(new URL('./worker.ts', import.meta.url), {type:'module'})`).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 7: Motion: springs, the smart camera, the frame loop

**Files:** Create `src/renderer/motion/spring.ts`, `src/renderer/motion/camera.ts`, `src/renderer/motion/loop.ts`, `tests/unit/motion.test.ts`.

**Interfaces:**
- Produces:
  - `class Spring2 { x; y; vx; vy; tx; ty; constructor(x,y,omega=9); setTarget(x,y); step(dtSec:number): boolean /* true while moving */ }`. Critically damped (`a = ω²(t−p) − 2ωv`), integrated with 2 substeps; it snaps when |d| < 0.3 px and |v| < 3 px/s.
  - `class Camera { x; y; s; userHold:boolean; focus(box:Box, opts:{minScale:number; keepOut:KeepOut; newest?:Box}): void; userPan(dx,dy): void; userZoom(factor, cx, cy): void; recentre(): void; overview(on:boolean): void; step(dtSec): boolean }`. Here `Box={x,y,w,h}` and `KeepOut={top:number;bottom:number;right:number}`. The camera rules (port and extend the prototype's `fit`):
    - **You win:** `userPan`/`userZoom` set `userHold`, and `focus()` is ignored while it's held. It's released by `recentre()` (double-click empty space or `⌘0`), or when a `newest` box falls outside the visible area.
    - **Framing:** frame the focus at `scale = clamp(fitScale, minScale, 1)`, inside the keep-out zones. The whole board is shown only if it fits at ≥ `minScale`.
    - **Anticipation:** `focus` accepts the `newest` target box before the card is drawn.
    - **Comfort:** no camera move if the focus box is already fully visible with 40 px of margin; pan speed ≤ 2,400 px/s, zoom rate ≤ 1.5×/s; position and zoom move on their own critically damped springs (ω = 7).
    - **Overview:** `overview(true)` animates to fit the whole board, and `overview(false)` returns to the previous view.
  - `startLoop(tick:(dtSec:number, now:number)=>void): stop()`, on `requestAnimationFrame` with real timestamps; dt is clamped to ≤ 50 ms.
- Determinism: everything takes `dtSec`, so the motion is identical at 60 and 120 Hz.

- [ ] **Step 1: Write the failing tests:**
  - **One smooth move:** a spring from 0 to 400 px gives a single speed peak, never overshoots (position ≤ 400 at every step), and is at rest within 0.75 s, both at dt = 1/60 and dt = 1/120. Final positions are equal within 0.5 px.
  - **Retarget keeps speed:** retargeting mid-glide keeps velocity continuous (|Δv| between steps is under 5% of the peak).
  - **You win:** after `userPan`, `focus()` doesn't move the camera; after `recentre()` it does.
  - **Newest stays visible:** a `newest` box outside the visible area moves the camera even while it's held.
  - **No needless moves:** a focus already visible doesn't move the camera.
  - **Readable scale:** the scale never drops below `minScale`.
  - **Speed limits:** pan speed ≤ 2,400 px/s across a 10,000 px jump.
- [ ] **Step 2: Run** `npx vitest run tests/unit/motion.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 8: Rendering: cards, links and rich text

**Files:** Create `src/renderer/render/cards.ts`, `src/renderer/render/links.ts`, `src/renderer/render/rich.ts`, `src/renderer/model/session.ts`, `tests/unit/rich.test.ts`, `tests/e2e/board.spec.ts`. Modify `ui/App.tsx`.

**Interfaces:**
- Consumes: `History`, `derive`, `LayoutClient`, `Spring2`, `Camera`, `startLoop`, `window.flutter.store`.
- Produces:
  - `rich(text:string): string`: a port of the prototype's `rich`/`tex`, using KaTeX with `throwOnError:false`; a KaTeX failure falls back to escaped italic text; `$…$` with digits only stays plain.
  - `class BoardView { constructor(root:HTMLElement); render(state:BoardState): void; setTargets(t:Map<…>): void; tick(dt:number): boolean; cardBox(id): Box }`. One DOM element per node, with markup and classes ported from the prototype's `problem` / `question` / `idea` (card `.k` label with glyph, `.tx`, `pre` for code, `.dg` for figures; question `.ring` / `.qt` / `.sub`; `struck`, `refuted`, `counter` styles). Content is re-rendered only when a node's content fields change. Sizes come from a `ResizeObserver`, which triggers a layout request. Motion is `transform: translate3d()` from each card's `Spring2`. New cards start at their target and fade in.
  - `drawLinks(ctx, state, positions)`: link styles ported from the prototype's `LST`; it draws from the drawn (spring) positions; the `serves` line goes to the chain predecessor; there's a split divider. Hidden or struck rules are as in the prototype.
  - `class BoardSession { open(boardId):Promise<void>; apply(op:Op):void; beginStep():void; undo():void; redo():void; state:BoardState; onChange(fn) }`. It writes each op to the store before applying it.

- [ ] **Step 1: Write the failing tests:**
  - **`rich.test.ts`:** `rich('$O(n)$')` contains `<math`; `rich('$\\frac{1}{$')` contains no `<math` and contains the raw text; `rich('<b>')` is escaped; `rich('$5$')` is plain `5`.
  - **`board.spec.ts`:** in the built app, load the run-8 fixture into a new board through a test hook (`window.__test.loadOps(ops)`), wait for rest, and assert:
    - the number of `.n` elements equals the visible nodes;
    - 0 DOM box overlaps above 20 px;
    - no console errors;
    - idle motion: a card's `transform` doesn't change over 2 s;
    - a 2,000-char card's width ≤ 262 px.
- [ ] **Step 2: Run** `npx vitest run tests/unit/rich.test.ts && npm run build && npm run e2e -- board`. Expected: FAIL.
- [ ] **Step 3: Implement** the four modules and wire them into `App.tsx`. Port the card CSS from the prototype's `<style>` (card, question, problem, `.k`, glyphs, struck/refuted, `pre`, `.dg`, `svg.ink`). The `.card` has a paper background, so links pass behind it.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 9: The Pen with local intelligence

**Files:** Create `src/renderer/pen/sniff.ts`, `src/renderer/ui/Pen.tsx`, `tests/unit/sniff.test.ts`, `tests/e2e/pen.spec.ts`.

**Interfaces:**
- Consumes: `BoardSession`.
- Produces:
  - `sniff(text:string, hasProblem:boolean): Kind|'question'|'problem'|'claim'|'restate'`
  - `isCode(text:string): boolean`
  - `tidy(text:string): string`
  - `keepsMeaning(orig:string, next:string): boolean`
  - `localPlace(text:string, on:string, state:BoardState): string`

  All are ports of the prototype's functions of the same names, including trial 8's code test (`from x import y`, `class X:`, decorators).

  `Pen.tsx` is ported from the prototype's Pen:
  - the textarea grows to at most 180 px and is one line when empty;
  - the kind chip cycles on click;
  - Enter places; Shift+Enter makes a new line;
  - in code mode Enter makes a new line and ⌘Enter places;
  - Tab inserts 4 spaces;
  - the `on "…"` label shows the target question.

  `place(raw, kind, on)` ports the prototype's `place` without the Claude parts: `beginStep`, the tidy, the question / claim / answer / attempt-corrects / counter-refutes rules and `localPlace`. Claude hooks are added in Plan 2.
- Keyboard: `⌘Z` / `⇧⌘Z` call `session.undo()` / `redo()` unless the Pen has focus and text, in which case the native textarea undo runs.

- [ ] **Step 1: Write the failing tests:**
  - **`sniff.test.ts`:**
    - `sniff('why?',true)==='question'`;
    - `sniff('claim: x',true)==='claim'`;
    - `isCode('from math import gcd')===true`;
    - `isCode('def f():\n  return 1')===true`;
    - `tidy('can i keep the original indices while sorting?')==='Can I keep the original indices while sorting?'`;
    - `tidy('for each i in range, check j > i')` is unchanged;
    - `keepsMeaning('a 3 b','A 3 b.')===true`;
    - `keepsMeaning('a 3 b','a 4 b')===false`;
    - `localPlace` moves a line written on P to the open question sharing ≥ 2 content words.
  - **`pen.spec.ts`:**
    - typing a problem and Enter makes a problem card;
    - typing `what am i asked?` and Enter makes a question selected as target;
    - ⌘Z removes it and ⇧⌘Z restores it;
    - ⌘Z while the Pen has text undoes text, not the board;
    - after the step, the camera shows the new card within the visible area outside the keep-out zones.
- [ ] **Step 2: Run** `npx vitest run tests/unit/sniff.test.ts && npm run e2e -- pen`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 10: Replay and the bundled Two Sum demo

**Files:** Create `src/renderer/replay/player.ts`, `resources/demos/two-sum.json`, `tests/e2e/replay.spec.ts`. Modify `ui/TopBar.tsx` (Replay demo, Pause/Play).

**Interfaces:**
- Consumes: `BoardSession`, the Pen's `typeInto(text, kind)`.
- Produces: `playOps(session, ops:Op[], opts:{speed:number; signal:AbortSignal}): Promise<void>`. It ports the prototype's `replay`: inter-op delay `clamp(Δt, 500, 3500)/speed`; `problem` / `question` / `idea` are typed into the Pen first (11–22 ms per char); the other ops apply directly; it's pausable.
- `two-sum.json`: generate it by opening `app/lantern/lantern.html` in a browser, letting the Two Sum demo finish, and saving `JSON.stringify(window.LANTERN.recording())`. The prototype now records during its demo.

- [ ] **Step 1: Write the failing test** `replay.spec.ts`:
  - "Replay demo" at `speed:20` finishes with no console errors;
  - the final board has the same visible node count as `derive(two-sum ops)`;
  - during playback every card's speed profile has one peak (sample transforms each frame);
  - Pause stops new ops within 200 ms.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, and generate `two-sum.json`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 11: The 120 fps performance gate

**Files:** Create `tests/e2e/perf.spec.ts` and a dev overlay in `src/renderer/ui/PerfOverlay.tsx` (toggled by `⌥⌘P`: fps, p95 frame time, last solve ms).

**Interfaces:**
- Consumes: the `window.__test.loadOps` hook and `playOps`.

- [ ] **Step 1: Write the failing test.** Play the Fermat fixture (238 ops, ~40 cards) at `speed:8` while recording `PerformanceObserver` `longtask` entries and per-frame deltas from a rAF probe. Assert:
  - p95 main-thread frame time ≤ 8.3 ms;
  - no long task over 50 ms;
  - the layout solve never runs on the main thread (no `solve` frames in a CPU profile, or an assertion that the worker handled every request).
- [ ] **Step 2: Run** `npm run e2e -- perf`. Expected: FAIL (or a baseline report).
- [ ] **Step 3: Optimise until it passes:**
  - batch DOM writes;
  - cache the link paths per frame;
  - make the canvas DPR-aware;
  - skip offscreen cards' transforms.
- [ ] **Step 4: Run.** Expected: PASS on Eric's Mac (ProMotion).
- [ ] **Step 5: Commit.**

### Task 12: Board list, autosave and restore

**Files:** Create `src/renderer/ui/BoardList.tsx`, `tests/e2e/persist.spec.ts`. Modify `ui/App.tsx`, `ui/TopBar.tsx` ("Your own problem" → new board).

**Interfaces:**
- Consumes: `window.flutter.store`, `BoardSession`.
- Produces: on launch, the board list (title = the problem text, updated time) with "New problem" and "Two Sum demo"; opening a board restores it (positions re-solved; the camera frames the last target); a board's title is set from its `problem` op.

- [ ] **Step 1: Write the failing test** `persist.spec.ts`:
  - create a board and write 3 lines, then undo one;
  - quit the app mid-glide (call `app.quit()` within 100 ms of the third Enter);
  - relaunch: the board appears in the list, opening it shows exactly 2 lines plus the problem, and the database still holds the undone op with `undone=1`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit**, and tag `desktop-foundation`.

---

## Self-review notes

- **Spec coverage in this plan:**
  - parity of the board, Pen, layout, undo, replay and demo;
  - 120 fps (Tasks 7, 8, 11);
  - the smart camera (Task 7, wired in 8 and 9);
  - storage and non-destructive undo (Tasks 3, 4, 12).
- **Deferred:**
  - Plan 2: agents, streaming and guards, models per role.
  - Plan 3: the code runner, pictures and the Pictures view, red pen, Flutter's margin and sprite, themes, the `.dmg`.
