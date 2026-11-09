# Flutter Desktop: Plan 3, Parity and Polish, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eric can install Flutter and use it every day:
- code runs on his own `python3`, and the red pen runs a real failing test;
- pictures sit under ideas, with a Words/Pictures switch;
- the Pen is an empty box that grows into a quiet code editor;
- Flutter flies;
- light/dark themes, an overview key, and a `.dmg`.

**Architecture:**
- **Main process:** a `Runner` service beside the Brain runs `python3` and JavaScript. It uses Plan 2's `resolveBin`.
- **Renderer:**
  - built-in figures come from the prototype's family;
  - CodeMirror 6 replaces the Pen's textarea in code mode;
  - the sprite flies in the frame loop on a spring.
- **Storage:** gains a per-board theme (schema version 3).
- **Packaging:** `electron-builder`, unsigned.

**Tech Stack:** As Plans 1–2, plus `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/lang-python`, `@codemirror/lang-javascript` and `electron-builder` (dev).

**Spec:** `docs/superpowers/specs/2026-11-07-flutter-desktop-design.md` (Goals 1, 4; Code execution; Storage; camera rule 5).

**Research map with every line range:** `desktop/.superpowers/sdd/plan3-inventory.md` (L = `app/lantern/lantern.html`, A = `app/lantern-audit/lantern.html`, P1 = the Plan 1 ledger at `.superpowers/sdd/2026-11-07-flutter-desktop-1-foundation/progress.md`). Each task names its sections.

**Rulings made writing this plan:**
- **The executable red pen follows A** (`runTest`, `LITARGS`), not L, which has no test. A test whose result matches what the learner's code should do is shown as a plain note, not red, because red only means wrong.
- **`prefers-reduced-motion` stops the sprite's flight and bob too**, not only the flap. He sits still beside the note.
- **The empty-box Pen keeps no hint line.** Kind and place are decided after Enter. `⌘/` asks Flutter for a hint.
- **Code becomes a card only after a clean run**, with Eric's approved code rules (P1 L119-121). `⌘⇧↵` places a failing version on purpose.

**Review sheets for Eric** (his request, 2026-11-08): when a task needs his feedback, render a single PNG in the style of `app/living/pen/pen-states.png` (builder: `app/living/pen/build.js`).
- One row per state or option, at true size in the real ink style.
- Each row has a number, a short title and a 2–3 line plain description on the left.
- Send it with SendUserFile.

**Task 4 input:** the spike's Pen and editor states (`app/living/pen/pen-states.png`) are a design proposal for the empty-box Pen and the code editor. Use what Eric approves from it.

## Living-board amendments (Eric, 2026-11-08) — these override the task text below

Source: `app/living/DECISIONS.md` (Eric's decisions), `app/living/INTEGRATION.md` (task-by-task audit), reference video `app/living/wordle/wordle-in-play.mp4` (page `app/living/wordle/play.html`), discovery rules `app/living/wordle/DISCOVERY.md`. Sheets: `app/living/pen/words-states.png`, `app/living/layout/code-handoff.png`, `app/living/real/column-states.png`.

**Execution order:** Task 0 (new, the dock), 1, 4 (with the program column), 2 (rewritten), 3 (amended), 6, 7 (+ lines), 8. **Task 5 is dropped** (Eric, 2026-11-08: "i dont want the flutter to fly around anymore"): the butterfly stays perched at the start of the note line; it may flap while thinking, and it never flies or orbits.

**Task 0 (new): Flutter by the Pen (the dock).** Replaces Plan 2's right margin.
- `ui/Margin.tsx` → a dock: the current note is one line just above the Pen; earlier notes open upward. Keep the tone label, KaTeX, the 25-word cap, noteGuard and streaming. Drop the margin column, the leader line and "the idea, as it stands".
- A note may carry a small sketch thumbnail (`think.fig`) where the butterfly sits; a click opens it. It shows Flutter's question, never the answer (leakFree as now).
- `model/view.ts` `keepOut`: no right keep-out; the bottom keep-out grows to Pen + one note line. `marginShown` becomes the dock. `camera.spec.ts`: the margin rows become dock rows (the subject clears the Pen and the note line).
- The sprite rests at the start of the note line.
- Review sheet for Eric (pen-states style) before merging.

**Task 1 (runner):** as written.

**Task 4 (Pen and editor), amended:**
- Keep a slim line under the words: "lands as ◇ example under How do I score a guess? · Enter ↵" (sheet `pen/words-states.png`). It replaces the kind chip, the `on "…"` label and the hint line. No side panel for words; side panels only for code (the run) and "draw …" (the sketch from the learner's words).
- Only the newest code version opens; older versions fold to one line.
- **The program column (new):** code is written in the Pen-as-editor until the pieces make a program (trigger: a third code piece, or one piece calling another — open question (a)). Before placing that piece the editor says it will make a program and its code moves to the left. Then a left column, 320 px wide, holds every piece (newest version open, versions one click away, the last run drawn as the thing being built); board code cards fold to one line each. From then on, code typed in the Pen hands off to the column, which widens to half the screen while writing — never an editor in both places. Closed, the column is a rail of piece names; with no code there is no rail. `keepOut` gains left 320 px (48 px for the rail). Camera rows for open/close/rail.
- Checks shown in the run panel come only from the learner's own cards. The editor shows errors and never fixes code.

**Task 2, rewritten: drawings are cards.**
- Drop the margin lead picture ("the idea, as it stands") and per-idea pictures in the margin.
- Drawings are ◫ diagram cards on the board, made only from the learner's lines, with boxes fitted to their content (no spare white space; `render/figs.ts`). A new picture is a new card; the same picture updates in place (a `fig` op on that card) with one glide.
- The Visualizer (`agents/visual.ts`) stops writing margin `livefig`s; it proposes a figure for a diagram card instead. Taste rule (`app/living/taste/`): draw only when a line has a shape (a count, an arrangement, a structure); stay quiet otherwise.
- Keep the built-in figure family and `figIssues = 0`. The Words/Pictures switch is open question (b); build nothing for it until Eric answers.
- Living morphs between figure states are a later plan (`app/living/NOTES.md`).

**Task 3, amended (Eric: the red pen runs only the learner's own examples):** `parseTest` accepts only calls built from the learner's example and counter cards and the checks they wrote; never a test Flutter picks. Remove the coach prompt line from A L680. When one fails on their code, the red pen underlines the line and names the card it came from (e.g. "your counter: SPEED vs ABIDE gives ..YYY"). Add the test `a test not taken from the learner's cards is dropped`.

**Task 5 (Flutter flies): DROPPED.** Eric no longer wants Flutter to fly. He stays perched at the start of the note line (Task 0).

**Task 7, add — lines in two weights (`render/links.ts`):** `serves` stays solid; `uses` and other side links go faint or show on hover; `refutes` stays red and always shows.

**Open with Eric:** (a) is "a third piece, or one piece calling another" the right trigger for the column? (b) should the Words/Pictures switch survive now that drawings are their own cards?

## Global Constraints

- Everything from Plans 1–2 holds:
  - calm motion (one glide per meaning change; no bounce, jiggle or snap);
  - 8 ms frame budget;
  - undo never deletes;
  - agents never run during replay;
  - red only means wrong;
  - stage only `desktop/` plus the plan; no attribution lines.
- **Camera after every change** (Plan 2 Task 0's rule):
  - Each new kind of change adds its row and a `camera.spec.ts` step: a run's output growing a card, Words/Pictures, a code version, the theme switch, overview, opening a recording.
- **Runner:**
  - `python3` (via `resolveBin`), a new process per run, source on stdin;
  - a 10 s timeout, then SIGKILL and the message `stopped: ran over 10 s`;
  - stdout+stderr capped at 64 KB, then `…output cut`;
  - JavaScript runs in a `utilityProcess` with `vm` and captured `console`, killed at 10 s;
  - a Python error shows only the last non-empty traceback line (L667);
  - missing python prints `python3 not found`;
  - no sandbox in v1. This is documented in the runner header as a known limit before any public release.
- **Copy (exact):**
  - run link: `▶ run`; while running: `running…`; empty output: `(no output)`;
  - Words/Pictures button: `Pictures` / `Words` (it names the other mode);
  - per-card picture toggle: `picture` / `hide picture`;
  - lead picture label: `the idea, as it stands`;
  - theme button: `Dark` / `Light`;
  - code versions: `N earlier versions`.
- **Editor:** the same paper, ink and fonts (JetBrains Mono 14/1.55), with no IDE chrome.
  - Keyword, comment and number colours come from the gallery mockups (L1148-1164, `c-kw/c-cm/c-num`), as tokens.
- **Figures:** every built-in and Claude-drawn figure passes `tidyLabels` and `figIssues` = 0. Desktop visuals match `lantern.html` exactly.
- **Packaging:** appId `com.ericsohel.flutter`, productName `Flutter`, mac dmg, arm64, `identity: null`.

## Review Focus

1. **Code that hangs, floods or crashes:** `while True: pass`, `print('x'*10**7)`, `import os; os._exit(1)`, a JS `for(;;){}` and an `await` that never settles.
   - Each one stops within 10 s with the exact message.
   - The app never freezes.
   - Tests: Task 1.
2. **Launched from Finder,** not a terminal: `python3` and `claude` are still found. Task 8 has a packaged-app e2e for this.
3. **Old boards and recordings:** the Plan 1–2 SQLite file, the 8 trial fixtures and the Two Sum bundle use the old `redpen {id,line,text}` shape and schema versions 1–2. They open, replay and migrate without loss. Tests: Tasks 3 and 6.
4. **Switching Words/Pictures, the theme, or the overview mid-glide.**
   - One smooth glide, no jump.
   - Pinching out after the overview works (the P1 T7 bug).
   - Tests: Tasks 2 and 7.
5. **A red pen test that isn't runnable** (not a single call, or a function not defined in the card): the move is dropped and no red appears. Tests: Task 3.

---

### Task 1: The Runner and running code cards

Inventory §1.

**Files:**
- Create: `src/main/runner.ts`, `src/main/runjs.ts` (the utilityProcess entry)
- Modify: `src/main/ipc.ts`, `src/main/validate.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/renderer/render/cards.ts`, `src/renderer/styles.css`, `src/renderer/agents/agents.ts` (the `ran` event), `src/shared/derive.ts` (the `running` state is UI only)
- Test: `tests/unit/runner.test.ts`, `tests/e2e/run.spec.ts`

**Interfaces:**
- `window.flutter.run(id: string, src: string, lang: 'py' | 'js', board: string): Promise<{ out: string; err?: string }>`.
- `window.flutter.cancelRun(board)`.
- `langOf(src): 'py' | 'js'` ports `isJs` (L678).

**Steps:**
- [ ] **Failing tests:**
  - `python prints`;
  - `python error → last traceback line`;
  - `while True → stopped: ran over 10 s within 11 s`;
  - `10^7 chars → capped with …output cut`;
  - `js console.log objects as JSON`;
  - `js for(;;) killed`;
  - `python3 missing → python3 not found`;
  - `cancelRun on board switch`.
- [ ] **Implement.** Clicking `▶ run`:
  - appends `run`, then `out` in the same step;
  - shows `running…`;
  - colours `err` red;
  - re-measures the card;
  - raises the coach's `ran` event and a Visualizer redraw.

  Replay never executes code.
- [ ] **e2e:** write a code attempt, run it, see the output, and the coach note mentions the run (fake Brain).
- [ ] Commit `desktop: the Runner — local python3 and sandboxed-process JS, 10 s limit, 64 KB cap; run links on code cards`.

### Task 2: Pictures under ideas and Words/Pictures (AMENDED — see Living-board amendments)

Inventory §2, §7.

**Files:**
- Modify: `src/renderer/render/figs.ts` (port `gridFig`, `permFig`, `mirrorFig`, `memoFig`, `sortedFig`, `pairsFig`, `dictFig`, `shiftEls`, `exampleData`, `ideaFig`), `src/renderer/render/cards.ts` (`.pv`, the lead label, the per-card toggle, `haspic`), `src/renderer/ui/TopBar.tsx` (`Pictures`/`Words`), `src/renderer/styles.css` (L78-83)
- Create: `src/renderer/render/figof.ts` (`figOf(st, n)` = `worthDrawing ? ideaFig || liveFigs[key] : null`; it shares Plan 2's guards)
- Test: `tests/unit/figs.test.ts`, `tests/unit/figlint.test.ts`

**Steps:**
- [ ] **Failing tests:**
  - `each family function matches the prototype's output for the Two Sum example` (golden JSON produced by running L's functions in Playwright once; the generator script lives in `scripts/`);
  - `figIssues is 0 for every figure in app/review-sheet/allfigs.json and every fig/livefig/think.fig in tests/fixtures/run-*.json`;
  - `memoFig centred, highlighted cells inset`.
- [ ] **Implement:**
  - the pictures under cards;
  - the per-card toggle (UI state, not an op);
  - Pictures mode: following L80-83, run output stays visible on code cards;
  - the switch re-measures, and layout re-solves in one glide.
- [ ] **e2e:** the Two Sum demo in Pictures mode has no overlaps and one glide per switch, and the screenshots are added to `__screens__`.
- [ ] Commit `desktop: pictures under ideas, the built-in figure family, Words/Pictures, figure lint at zero`.

### Task 3: The executable red pen (AMENDED — see Living-board amendments)

Inventory §3; A L656-662, L680-684, L710-714.

**Files:**
- Modify: `src/shared/types.ts` (`redpen {id, line?, text?, test?, expect?, result?}`), `src/shared/derive.ts`, `src/renderer/agents/coach.ts` (prompt line from A L680; move `{do:'redpen', about, test, expect}`), `src/renderer/render/cards.ts` (the `redl` wavy line)
- Create: `src/renderer/agents/redtest.ts`
- Test: `tests/unit/redtest.test.ts`

**Interfaces:**
- `parseTest(expr: string, src: string, lang): { fn: string; harness: string } | null`:
  - `^([A-Za-z_]\w*)\((.*)\)$`, on one line, at most 160 characters;
  - the arguments match `LITARGS`;
  - `fn` is defined in the card.
- The coach move runs the harness through the Runner, then stores `result` in the op, so replay is deterministic and never re-runs.
- **Note:** `<code>test</code> → <code>result</code>. expect?`.
  - It is red only when `result` differs from what the learner's own claim or comment says. Otherwise it is a plain note.
  - The underlined line is the code line that defines `fn`, or the matched `line`.

**Steps:**
- [ ] **Failing tests:**
  - `two_sum([3, 3], 6) runs and stores the result` (A `_tests.js` L161-164);
  - `a test calling an undefined function is dropped`;
  - `os.system("x") is not LITARGS → dropped`;
  - `the old {id,line,text} redpen still derives and renders` (run-1 and run-7 fixtures);
  - `replay never runs a red pen test`.
- [ ] **Implement,** then commit `desktop: the red pen runs a real test on the learner's code, result stored in the op`.

### Task 4: The empty-box Pen and the code editor (AMENDED — see Living-board amendments)

Inventory §6, §7.

**Files:**
- Modify: `src/renderer/ui/Pen.tsx` (remove the kind chip, the `on "…"` label and the hint line; `⌘/` → `agents.hint()`; an internal kind override for replay only)
- Create: `src/renderer/pen/editor.ts` (CodeMirror 6 setup, theme from tokens)
- Modify: `src/renderer/render/cards.ts` (code cards: highlighted, compact first lines plus output; `N earlier versions` fold), `src/shared/types.ts` + `derive.ts` (a new version = an `idea` with `rel corrects` to the old one, plus a `fold` on the old one; no new op type)
- Test: `tests/unit/editor.test.ts`, `tests/e2e/code.spec.ts`

**Behaviour** (P1 L119-121, mockups L1148-1164):
- **Opening the editor:** the Pen grows into the editor when code is detected or on `⌘E`.
- **Keys:**
  - Tab inserts 4 spaces.
  - Enter keeps the indent, adding 4 spaces after `:`.
  - Enter on an empty last line runs the code.
  - `⌘↵` runs it in place.
  - A clean run places the card. An error stays inline: the line is underlined and one message shows, for example `line 4 · NameError: …`.
  - `⌘⇧↵` places the code anyway.
  - `Esc` leaves the editor.
- **Editing a code card** opens it in the editor. A clean run makes a new version, and earlier versions fold behind it.
- Flutter sees failed runs (added to `boardText`) and never writes the fix.
- `typeInto` still types into the editor during replays.

**Steps:**
- [ ] **Failing tests:**
  - `indent rules`;
  - `an error keeps the code in the Pen with the line underlined`;
  - `a clean run places one card with its output`;
  - `⌘⇧↵ places a failing card`;
  - `editing makes a version and folds 1 earlier`;
  - `the Pen shows only the text box`.
- [ ] **Implement,** then commit `desktop: the Pen as an empty box; a quiet CodeMirror editor that runs before placing; code versions`.

### Task 5: Flutter flies (DROPPED — Eric, 2026-11-08)

Inventory §4; L485-489, L650-655.

**Files:**
- Modify: the Plan 2 sprite in `src/renderer/ui/Margin.tsx` and `src/renderer/motion/loop.ts`
- Create: `src/renderer/motion/flight.ts` (pure: goal from state and time)
- Test: `tests/unit/flight.test.ts`

**Behaviour:**
- **With a live note,** he sits 30 px left of it, 2 px above its top, or centred 26 px above it when narrow.
- **Without one, he orbits the active card:**
  - `gx = x + cos(φ)(w/2+60)`, `gy = y + sin(1.3φ)(h/2+40)`, with `φ` advancing 0.6 rad/s;
  - a 0.3 px bob at a 300 ms period.
- **In the `resting` phase,** he stays still.
- **Motion:** the Plan 1 critically damped spring on drawn positions, frame-rate independent.
- **Reduced motion:** still beside the note, no flap.
- He never covers the Pen or the margin text.

**Steps:**
- [ ] **Failing tests:**
  - `same path at 60 and 120 Hz`;
  - `0 px motion when resting or reduced-motion`;
  - `one glide to a new note`;
  - `stays out of the Pen and margin keep-out`.
- [ ] **Implement,** then commit `desktop: Flutter flies — orbit, note perch, reduced-motion stillness`.

### Task 6: Themes, per board

Inventory §5.

**Files:**
- Modify: `src/main/store.ts` (`user_version` 2 → 3 (Plan 2 took version 2 for `settings`): add migration step 3, `ALTER TABLE boards ADD COLUMN theme TEXT`), `src/shared/api.ts` (`BoardMeta.theme: 'light'|'dark'|null`, `setTheme`), `src/main/ipc.ts`, `src/main/index.ts` (window `backgroundColor` before first paint; `nativeTheme.themeSource`), `src/renderer/ui/TopBar.tsx` (`Dark`/`Light`), `src/renderer/render/figs.ts` (a visible `hl` fill in dark)
- Create: `resources/fonts/OFL-*.txt` (the font licences)
- Test: `tests/unit/store.test.ts` (migration of v1 and v2 files, round trip), `tests/e2e/theme.spec.ts` (both themes' screenshots, no white flash: the first frame's background equals `--paper`)

**Steps:**
- [ ] Failing tests, then implement, then commit `desktop: light/dark per board, migration to v3, no white flash, font licences`.

### Task 7: The overview key, recordings and the user-facing leftovers

Inventory §9, §10.

**Files:** `src/main/menu.ts` (View → `Overview` with `⌘\`, and `Export recording…` / `Open recording…`), `src/renderer/motion/camera.ts`, `src/renderer/ui/App.tsx`, `src/renderer/ui/BoardList.tsx`, `src/main/store.ts`.

**Steps:**
- [ ] **Overview:** `⌘\` toggles an animated zoom-out to the whole board and back to where you were. Regression test: `pinch out after the overview continues from the current scale` (P1 L81).
- [ ] **Recordings:** export a board as `{title, ops}`, without undone ops, in the `tests/fixtures/run-*.json` format. Open a recording as a new board, replayed with pacing.
- [ ] **Regression tests:**
  - `replay run-8, then type: no id collision`;
  - `My board after a demo from an unsaved board opens a fresh board, not the list` (P1 L132);
  - `redo does not count as new for the camera hold` (final review minor);
  - `delete a board asks first and moves it to a 30-day trash` (P1 L51, anti-goal "losing a board").
- [ ] **Fix the rest of the open-bug rows** in inventory §9: inline `code` and `\$` in `rich()`; the TopBar title shows the board title; the refuted card gets the grey strike, not red.
- [ ] Commit per item, each with its test.

### Task 8: The `.dmg`

Inventory §8.

**Files:** `package.json` (`electron-builder` dev dep; `"dist": "electron-vite build && electron-builder --mac dmg --arm64 --publish never"`), `electron-builder.yml`, `resources/icon.icns` (from the sprite SVG L486-488, generated by `scripts/icon.mjs`), `src/main/index.ts` (resources and demo paths via `app.isPackaged`), `desktop/README.md` (install, plus `xattr -dr com.apple.quarantine /Applications/Flutter.app`), `tests/e2e/packaged.spec.ts`.

**Steps:**
- [ ] **Build** the dmg. The packaged-app e2e launches `dist/mac-arm64/Flutter.app` and checks:
  - the Two Sum demo plays;
  - a board saves and reopens;
  - fonts load offline;
  - the Runner finds `python3`;
  - the Brain status is available.
- [ ] Commit `desktop: unsigned arm64 .dmg with icon; packaged-app e2e`.
- [ ] **Send Eric:** the `.dmg` path, the one install command, and a numbered checklist for his first session.


## After Plan 3 (Eric, 2026-11-08)

- Export a finished board as short discovery videos, with on-screen text only. See `app/linkedin/PLAN.md` §8 and `app/linkedin/VIDEO-AUDIT.md`.
