# Flutter Desktop: Plan 2, Agents and Flutter's Margin, Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Flutter is back. You write a line, and four things happen:
- the Scribe tidies it, places it and links it;
- the Shape agent arranges the question it belongs to;
- Flutter answers in his margin, sentence by sentence, never giving the answer away;
- the Visualizer draws a picture when one helps.

Everything runs on Eric's own Claude login, and the board stays usable without Claude.

**Architecture:**
- **Main process:** a `Brain` service runs the `claude` CLI, the same login and flags as the trial bridge. It has:
  - a priority queue, concurrency 3;
  - streaming through `--output-format stream-json`;
  - per-role models, timeouts, a cache, cancellation, and a JSONL call log.
- **Renderer, agents:** one pure module per role, with a request builder (board → prompt) and a reply validator (JSON → safe ops). The prompts and guards are ported verbatim from the prototype.
- **Renderer, coordinator:** an `Agents` coordinator wires the roles to the session. Agent ops are tagged with the step they belong to; a reply whose step was undone is dropped.
- **Renderer, UI:** a React `Margin` shows Flutter's notes, the idea picture and a small sprite in the 310 px right margin that Plan 1 already keeps clear.

**Tech Stack:** As Plan 1 (Electron, electron-vite, TypeScript strict, React 19, better-sqlite3, Vitest, Playwright), plus the `claude` CLI (2.1.x) on PATH. No new npm dependencies.

**Spec:** `docs/superpowers/specs/2026-11-07-flutter-desktop-design.md` (Agents; Constraints → Claude access; Goals 1 and 6; Testing).

**Reference implementation:** `app/lantern/lantern.html` (L = line numbers) and `app/lantern/trials/live_server.py` (S). The research map, with every line range, is `desktop/.superpowers/sdd/plan2-inventory.md`; each task names its rows. Recorded real replies: `app/lantern/trials/logs/calls.jsonl` (666 rows: coach 275, Scribe 163, Visualizer 119, Shape 99, drawings 10).

**Rulings made writing this plan:**
- **The `claude` CLI, not the Agent SDK.** The spec allows either. The CLI is what the eight trials ran on, it needs no new dependency, and it streams with `--include-partial-messages`. The Brain interface stays swappable.
- **Flutter's margin, note sprite and idea picture move up from Plan 3**, so the coach is visible (Eric: "let's add the coach back in"). Plan 3 keeps the sprite's free flight, pictures under ideas, the Pictures view, the code runner and the executable red pen.

**Execution order (Eric's go-ahead, 2026-11-08): coach first.**
- Run the tasks in this order: 1, 2, 3, 6, 8, 9, then 4, 5, 7, 10.
- Task 8 wires the coach and the local fallbacks only.
- Tasks 4, 5 and 7 each add their role's trigger to `agents.ts` and extend `agents.test.ts` with that role's ordering tests.
- After Task 9, send Eric a short recording of the real app with Flutter coaching, plus numbered things to check.

**Later:**
- **Plan 3:** the code runner, pictures under ideas and the Words/Pictures switch, the executable red pen `{test, expect}`, sprite flight, CodeMirror, themes, the `.dmg`.

## Global Constraints

- All new code lives in `desktop/`. `app/lantern/` is read-only reference.
- Port prompts and guards **verbatim first**, then refactor. Prompt text is copied from L exactly, with the prototype's ids and wording, into `src/renderer/agents/prompts.ts`. One exception: the event texts for coach events that the desktop renames.
- **Models per role** (one setting each, defaults):
  - Scribe/Placer and Shape: `claude-haiku-5-5`.
  - Coach, Visualizer and drawings: `claude-sonnet-5-5`.
- **Concurrency 3.** Priority order: Scribe/Placer, then coach, then Shape, then Visualizer and drawings.
- **Timeouts:** Scribe 20 s, Shape 20 s, Visualizer 25 s, drawings 60 s, coach 40 s. On timeout, kill the process.
- **Cancellation:** on undo, redo, new problem or board switch, cancel every in-flight call for that board and kill its process.
- **CLI flags** (from S30-34, plus streaming):
  - `claude -p --model <model> --output-format stream-json --verbose --include-partial-messages --strict-mcp-config --disallowedTools Bash,Edit,Write,Read,WebFetch,WebSearch,Glob,Grep,Task,NotebookEdit`;
  - the prompt on stdin, `cwd` = the OS temp dir;
  - no API key handling.
- **Streaming never shows unchecked text.**
  - A coach sentence appears only after it passes `noteGuard`.
  - Scribe text and all structural ops (move, rel, kind, shape, from) apply only when the whole reply validates.
  - A card waiting on the Scribe shows a quiet `tidying…` mark (`--ink3`, 10.5 px sans).
- **Agent ops** go through the session's `apply` with the originating step id. Replies for an undone or foreign step are dropped. Agents never run during replay or the demo.
- **Copy (exact):**
  - margin header: `Flutter`, with state `now` / `listening` / `thinking…`;
  - empty margin: `He speaks when there is something worth saying.`;
  - earlier toggle: `N earlier notes` / `hide earlier notes`;
  - tone labels: `warmer`, `colder`, `red pen`, `hint` (`plain` shows no label);
  - offline status: `Flutter is offline · local rules`.
- **Margin geometry:** 310 px total (250 px content, padding 8/20/8/40), from `top: 92px` to `bottom: 140px`.
  - Background: a gradient from transparent to `--paper` over 36 px.
  - One current note; at most 6 earlier notes.
  - Below 760 px the margin docks at the bottom (max 30vh, earlier notes hidden).
- Calm motion: notes fade (opacity .8 s); the sprite glides once to the new note (the Plan 1 spring) and its wings flap at 0.34 s, or 0.18 s while thinking. No flap under `prefers-reduced-motion`.
- Red only means wrong: red notes are red-pen notes only.
- **The camera makes sense after every change** (Eric, 2026-11-08; Task 0 sets the rule and its transition table).
  - Every task that adds a kind of change must add its row: the change's subject, and whether the camera glides once or stays still.
  - It must also add a step to `tests/e2e/camera.spec.ts`.
  - Agent changes (Scribe move, Shape, pictures, notes) never break the person's pan or zoom hold.
- Frame budget unchanged: under 8 ms per frame while replies stream (the perf e2e still passes).
- Commit only on `desktop-v1`. Stage only `desktop/` and this plan. No attribution lines.

## Review Focus

1. **Claude missing, logged out, rate-limited or slow.**
   - The board stays fully usable on local rules (habits, tidy, word-overlap placement, local shapes).
   - The top bar shows the offline status once; there is no error spam and no stuck `tidying…` mark.
   - Tests: Tasks 2 and 9.
2. **Undo, new problem or board switch while replies are in flight.**
   - Late replies are dropped, processes are killed, and nothing lands on the wrong board or a dead branch.
   - Tests: Tasks 2, 4 and 6.
3. **Malformed replies:**
   - empty stdout;
   - non-JSON text;
   - stray keys (`"}"`);
   - an invalid phase (`"look back"`);
   - unknown or internal ids;
   - links to self or parent.

   Each is ignored field by field or as a whole, as its validator says, and never throws. Tests in Tasks 3–7 run against the recorded rows plus these synthetic cases.
4. **Ten lines typed quickly.**
   - Calls queue by priority with at most 3 running.
   - The coach keeps one running and one queued event, and merges (does not drop) the events in between, a spec open bug.
   - The Shape agent runs once per question, after the Scribe's links (spec open bug).
   - Typing never blocks.
   - Tests: Tasks 2, 5 and 6.
5. **Flutter leaking:**
   - a method name the learner hasn't written;
   - an internal id (4 real leaks in calls.jsonl);
   - a number the board doesn't contain.

   The sentence is withheld, not shown and retracted. Tests: Tasks 3 and 6.

---

## File structure

```
desktop/src/main/brain/brain.ts        queue, priorities, cache, cancel, timeouts, log
desktop/src/main/brain/cli.ts          spawn `claude`, parse stream-json into text deltas and the final text
desktop/src/main/brain/fake.ts         FLUTTER_TEST runner: canned replies by role, scripted delays
desktop/src/main/ipc.ts                + brain:ask / brain:cancel / brain:status, stream events
desktop/src/shared/api.ts              + BrainApi types
desktop/src/renderer/agents/prompts.ts verbatim prompt constants (OWN_WORDS, FIGFMT, DRAW_ASKED, DRAW_RULES, …)
desktop/src/renderer/agents/board.ts   boardText, eventText, stillOpen (board → prompt text)
desktop/src/renderer/agents/guards.ts  parseReply, keepsMeaning, leakFree, noteGuard, figure guards
desktop/src/renderer/agents/scribe.ts  request + validate → ops
desktop/src/renderer/agents/shape.ts   request + validate → ops
desktop/src/renderer/agents/coach.ts   request + validate → ops, sentence streaming, habits fallback
desktop/src/renderer/agents/visual.ts  Visualizer + drawings: request + validate → ops
desktop/src/renderer/agents/agents.ts  coordinator: triggers, step tags, queues, debounce, drop-stale
desktop/src/renderer/ui/Margin.tsx     notes, earlier fold, idea picture, sprite, leader line
desktop/src/renderer/model/…           session.ts split (Task 1)
```

---

### Task 1: Split `session.ts` before it grows

The ledger deferred this to the start of Plan 2. `src/renderer/model/session.ts` holds the board session, the view (positions, camera hand-off, links canvas) and persistence glue.

**Files:**
- Modify: `src/renderer/model/session.ts`
- Create: `src/renderer/model/view.ts` (drawn positions, links canvas, keep-out), `src/renderer/model/persist.ts` (write queue, flush, lost-write hold)
- Test: the existing `tests/unit/session.test.ts`, `recovery.test.ts`, `quit.test.ts`

**Interfaces:**
- Produces: `BoardSession` keeps its public API unchanged. It gains `onApplied(fn: (ops: Op[], step: number) => void): () => void` and `currentStep(): number`; Task 8 uses both.

- [ ] **Step 1:** Move code without changing behaviour. No test changes except imports.
- [ ] **Step 2:** Add `onApplied` and `currentStep`. Test `session emits applied ops with their step, and not during replay`.
- [ ] **Step 3:** Run `npm test` and `npm run e2e`: all green. Commit `desktop: split session.ts into session, view and persist; onApplied hook for agents`.

### Task 2: The Brain service (main process)

**Files:**
- Create: `src/main/brain/brain.ts`, `src/main/brain/cli.ts`, `src/main/brain/fake.ts`
- Modify: `src/main/ipc.ts`, `src/preload/index.ts`, `src/shared/api.ts`, `src/main/index.ts` (test mode picks `fake`)
- Test: `tests/unit/brain.test.ts`, `tests/unit/cli.test.ts`

**Interfaces:**
- Produces, in `src/shared/api.ts`:
  - `type Role = 'scribe' | 'shape' | 'coach' | 'visual' | 'draw'`
  - `interface AskOpts { board: string; step: number; stream?: boolean }`
  - `window.flutter.brain.ask(id: string, role: Role, prompt: string, opts: AskOpts): Promise<{ ok: true; text: string; ms: number; cached: boolean } | { ok: false; code: 'unavailable' | 'timeout' | 'cancelled' | 'failed' }>`
  - `window.flutter.brain.onDelta(fn: (id: string, delta: string) => void): () => void`: streamed text, only when `stream`.
  - `window.flutter.brain.cancel(match: { board: string; step?: number; id?: string }): void`: `step` cancels calls for steps ≥ that step.
  - `window.flutter.brain.status(): Promise<{ available: boolean; reason?: string }>` and `onStatus(fn)`.
  - `window.flutter.brain.models(): Promise<Record<Role, string>>` and `setModel(role, model)`. Models are stored in a `settings` table in the existing SQLite store.
- `cli.ts`: `runClaude(prompt, model, signal, onDelta): Promise<string>`.
  - It parses stream-json lines and forwards each `stream_event` text delta.
  - It returns the final `result` text, or throws.
  - Empty output throws `failed`. The bridge's empty `ok` reply (inventory §0) is not repeated.
- `resolveBin(name: 'claude' | 'python3'): Promise<string | null>` in `src/main/brain/path.ts`:
  - It runs `zsh -ilc 'command -v <name>'` once and caches the result, because an app launched from Finder lacks the shell's PATH.
  - Plan 3's runner reuses it.

- [ ] **Step 1: Failing tests**, with an injected runner:
  - `runs at most 3 at once and starts the next by priority scribe > coach > shape > visual = draw`;
  - `identical (role, model, prompt) returns the cached text without a second run`;
  - `cancel(board, step) kills running and drops queued calls for steps >= step`;
  - `a call past its role timeout resolves {ok:false, code:'timeout'} and its process is killed`;
  - `appends {ts, ms, role, model, ok, prompt, text} to <userData>/logs/calls.jsonl`;
  - `status is unavailable with reason when 'claude' is not on PATH or exits with a login error, and checks once at start, then after each failure, no more than every 60 s`.
- [ ] **Step 2:** `cli.test.ts`: feed recorded stream-json lines (write a 10-line fixture by running `claude -p --output-format stream-json --verbose --include-partial-messages` once on "say hi"). Expect deltas in order and the final text.
- [ ] **Step 3:** Implement. `fake.ts` answers from `tests/fixtures/brain/*.json` (role → reply list, optional `delayMs`). It is selected when `FLUTTER_TEST=1`.
- [ ] **Step 4:** `npm test` green. Commit `desktop: the Brain — claude CLI runner, priority queue (3), per-role models and timeouts, cache, cancel, call log; fake runner for tests`.

### Task 3: Prompts, board text and guards (pure)

**Files:**
- Create: `src/renderer/agents/prompts.ts`, `src/renderer/agents/board.ts`, `src/renderer/agents/guards.ts`
- Create: `tests/fixtures/calls/` holding a script `extract.mjs` that copies the needed calls.jsonl rows (by the inventory's row indices, plus 20 per role) into per-role JSON fixtures.
- Test: `tests/unit/guards.test.ts`, `tests/unit/boardText.test.ts`

**Interfaces:**
- `prompts.ts`: `OWN_WORDS` (L846), `FIGFMT` (L707), `DRAW_ASKED` (L848), `DRAW_RULES` (L849), verbatim.
- `board.ts`:
  - `boardText(st: BoardState): string` (L696-697, including the "code, not run yet" wording);
  - `eventText(ev: CoachEvent, st: BoardState): string` (L698-706);
  - `stillOpen(st): string` (L885-888).
  - `type CoachEvent = { type: 'problem'|'placed'|'answered'|'ran'|'hint'|'closed'|'subclosed'|'allclosed'; id?: string }`
- `guards.ts`:
  - `parseReply(text: string): unknown | null`: greedy `[`/`{` to `]`/`}`; `null` on failure, never throws.
  - `keepsMeaning(orig: string, next: string): boolean` (L902-904).
  - `boardNumbers(st): Set<string>` and `leakFree(fig: Fig, st): Fig` (L833-834).
  - `noteGuard(sentence: string, st: BoardState): boolean`. It rejects:
    - `#id`, or any bare node id in `st.nodes`;
    - a digit run not in `boardNumbers`;
    - a method name from `METHOD_WORDS` absent from the board text.

    `METHOD_WORDS` = the names in OWN_WORDS (sliding window, two pointers, hash map, dynamic programming / DP, binary search, induction), plus recursion, memoization, greedy, backtracking, BFS, DFS, modular arithmetic, pigeonhole, contradiction, descent. Matching is case-insensitive, on whole words.
  - `normFig`, `figIssues`, `worthDrawing`, `leadIdea` (L277-279, L854-857, L831).

- [ ] **Step 1: Failing tests:**
  - `keepsMeaning` on every Scribe fixture row: compare the raw line from the prompt with the reply text; expect the same accept/reject as the prototype.
  - `noteGuard rejects the 4 recorded id leaks` (search calls.jsonl coach `text` for `#`).
  - `noteGuard rejects "try two pointers" unless the board says two pointers`.
  - `noteGuard rejects a number the board lacks`.
  - `noteGuard passes 95%+ of the other recorded coach notes` (list the ones it rejects in the report).
  - `parseReply returns null for "", "sorry", "{" and parses the row with the stray "}" key`.
  - `leakFree drops figure text with an off-board number`.
- [ ] **Step 2:** Implement. Run the tests and commit `desktop: agent prompts, board text and guards, ported verbatim; noteGuard adds the missing id guard`.

### Task 4: The Scribe/Placer

**Files:**
- Create: `src/renderer/agents/scribe.ts`
- Test: `tests/unit/scribe.test.ts`

**Interfaces:**
- `scribeRequest(st: BoardState, cardId: string, raw: string, localKind: Kind): string`: the prompt from L927-934, verbatim.
- `scribeOps(reply: unknown, st: BoardState, cardId: string, raw: string): Op[]`. All-or-nothing:
  - if the shape is wrong, return `[]`;
  - otherwise each field follows its rule (L937-951), as listed below, and fields that fail their rule are dropped. The ops come back together and apply together.
  - **text:** `keepsMeaning`, and different from the current text.
  - **kind:** in the allowed list. A `counter` re-kinded to `question` becomes `observation`. Code and question cards keep their kind.
  - **on:** `P` or an open question, not the current parent, not on an `answer` card, not a question onto itself.
  - **links:** at most 2. Ids must exist and must not be the card or its parent.
    - `refutes` only between two ideas, and only when the target is not struck.
    - A question's `uses`/`opens` emits `from`.
  - A line that both refutes and corrects becomes `corrects` (spec open bug).
- Spec open bug "kind decided by meaning": when the reply's kind is valid, it overrides `sniff`.

- [ ] **Step 1: Failing tests:**
  - `every recorded Scribe reply yields ops that derive without error`;
  - `a refutes link to a struck idea is dropped`;
  - `on to a closed question is dropped and the rest applies`;
  - `a reply with a wrong shape yields []`;
  - `refute + correct of the same target yields one corrects`.
- [ ] **Step 2:** Implement, run, and commit `desktop: the Scribe/Placer — verbatim prompt, whole-reply validation`.

### Task 5: The Shape agent

**Files:**
- Create: `src/renderer/agents/shape.ts`
- Test: `tests/unit/shapeAgent.test.ts`

**Interfaces:**
- `shapeRequest(st, qid): string` (L450-453 verbatim).
- `shapeOps(reply, st, qid): Op[]`, following L457-459:
  - `split` without a failed idea becomes `chain`;
  - `against` keeps only ids that are truly struck, refuted, red-penned or counter;
  - `order` is filtered to known ids;
  - an unknown shape yields `[]`.
- Eligible questions: at least 2 ideas, open, no `mine` shape.

- [ ] **Step 1: Failing tests:**
  - `all 99 recorded Shape replies validate or downgrade as L does`;
  - `split with no failed idea becomes chain`;
  - `against with a correct idea is filtered out`.
- [ ] **Step 2:** Implement, run, and commit `desktop: the Shape agent`.

### Task 6: The coach

**Files:**
- Create: `src/renderer/agents/coach.ts`
- Test: `tests/unit/coach.test.ts`

**Interfaces:**
- `coachRequest(ev: CoachEvent, st: BoardState, lastNotes: string[]): string` (`PROMPT` L708-714, verbatim, with the last 4 notes).
- `coachOps(reply: unknown, ev, st): Op[]` (`applyMove` L723-726, L718-719, `closable` L730-731):
  - **note** → `think`. `about` resolves to a named card, else the event target, else `P`. Text is cut to 18 words at a word boundary. Tone must be `warmer`, `colder` or `plain`. `picture:true` attaches the card's figure. The text must pass `noteGuard`, sentence by sentence; failing sentences are removed, and an empty note is dropped.
  - **redpen** → `redpen {id, line, text}`, only on a code card whose text contains `line`.
  - **sketch** → `think` with `fig` = `leakFree(normFig(fig))`.
  - **insight** → `sig {id, ch:'!'}`.
  - **suggest_close** → `suggest` via `closable`. A built-in `think` is added when there is no note.
  - **phase:** must be one of `gathering | exploring | building | resting | back`. `back` is accepted only when there is a non-struck `answer` card (the prototype's struck-included check is fixed).
- `class CoachStream`: built from the streamed deltas. It extracts the growing first `moves[*].text` string from partial JSON and emits each completed sentence (ending `. ? !` followed by space or a quote) once it passes `noteGuard`. `onSentence(fn)`. The final reply still goes through `coachOps`, and sentences already shown are not repeated.
- `habits(ev: CoachEvent, st, once: Set<string>): Op[]` (L733-760), the offline fallback, ported.
- **Queue** (lives in Task 8's coordinator, specified here): one running and one queued event. A newer event merges into the queued one: the latest event of the highest weight wins (`answered` > `allclosed` > `subclosed` > `closed` > `ran` > `hint` > `placed` > `problem`), and the targets of merged `placed` events are listed in `eventText`. Nothing is dropped silently.

- [ ] **Step 1: Failing tests:**
  - `every recorded coach reply yields ops that derive`;
  - `phase "look back" is ignored`;
  - `back before any answer card is refused`, and `back after a struck-only answer is refused`;
  - `a note with "#u6" loses that sentence`;
  - `CoachStream emits sentence 1 before the reply ends and never emits a guarded sentence`;
  - `habits gives the problem note once`;
  - `queue merges placed+ran into one queued ran listing both targets`.
- [ ] **Step 2:** Implement, run, and commit `desktop: the coach — verbatim prompt, validated moves, sentence streaming through noteGuard, habits fallback`.

### Task 7: The Visualizer and drawings

**Files:**
- Create: `src/renderer/agents/visual.ts`
- Test: `tests/unit/visual.test.ts`

**Interfaces:**
- `visualRequest(st, ideaId): string | null`: L889-892 plus `DRAW_RULES`, `stillOpen` and the skip clause L842. Returns `null` unless `worthDrawing` and `leadIdea` allow it, and there is no built-in picture and no existing `liveFigs` key.
- `visualOps(reply, st, ideaId): Op[]` → `livefig {key: 'i:<id>:<text>', fig}`. The figure goes through `leakFree` and `normFig`, and is rejected when `figIssues` is non-empty. `{skip:true}` → `[]`.
- `drawRequest(st, cardId, desc)` (L976) and `drawOps(reply, st, cardId)` → `fig {id, fig}`. They also apply `leakFree`, which the prototype lacked. On failure they fall back to `autoFig(desc)`.

- [ ] **Step 1: Failing tests:**
  - `all 119 Visualizer and 10 drawing replies parse to figures with no issues, or are rejected with a reason`;
  - `a figure label with an off-board number is removed`;
  - `skip yields no op`.
- [ ] **Step 2:** Implement, run, and commit `desktop: the Visualizer and drawings, with leakFree on every figure`.

### Task 8: The coordinator, wired into the Pen and the session

**Files:**
- Create: `src/renderer/agents/agents.ts`
- Modify: `src/renderer/pen/place.ts` (the Plan 2 hooks at L1-3), `src/renderer/render/cards.ts` (the `tidying…` mark), `src/renderer/model/session.ts`
- Test: `tests/unit/agents.test.ts` (a fake `brain` and a real `BoardSession` with an in-memory store)

**Interfaces:**
- `class Agents { constructor(session: BoardSession, brain: BrainApi); dispose(): void; hint(): void }`.
- Order after a line, following L953-971:
  1. The Scribe, for an idea or question that is not code, a diagram, the problem, a restate, or a closing claim.
  2. Then the coach (`placed`, or `answered` for an answer).
  3. Then the Visualizer: not awaited, and only for ideas.
  4. The Shape agent runs once per question, 1200 ms after that question's last Scribe reply applied. The prototype ran it on every reshape.
- `drawDiagram` runs for `diagram` cards. `closeQ` raises `closed`, `subclosed` or `allclosed` after 1200 ms. Idle for 150 s gives phase `resting`.
- **Step tags:**
  - every request carries `session.currentStep()`;
  - replies are applied with that step;
  - on undo, redo, new problem or board switch, call `brain.cancel({board, step})` and ignore replies for steps that are no longer live.
- **From Task 6 (coach):**
  - the queue uses `mergeCoachEvent(queued, next)`;
  - when the final reply's `about` or `tone` differs from what the stream assumed, re-anchor the streamed note (one glide of the leader line, no re-typing);
  - the habit that selects the question after a passing check calls the Pen's select.
- When the Brain is unavailable, use local fallbacks only.
  - Keep asking for status: call `brain.status()` every 60 s while it's offline, since main only re-checks on an ask. Claude must come back on his own once the user logs in.
  - Test: `offline → online after a status flip: the next line goes to the Brain`.
- A card waiting on the Scribe shows `tidying…` until its reply applies or fails.

- [ ] **Step 1: Failing tests:**
  - `a line runs Scribe then coach then Visualizer, and Shape once after 1200 ms`;
  - `undo while the Scribe runs cancels it and no ops land`;
  - `a reply for a step undone and redone is dropped`;
  - `switching boards cancels and nothing lands on the new board`;
  - `unavailable brain → habits note appears, no tidying mark stays`;
  - `replay and demo run no agents`;
  - `ten lines in 2 s: <=3 calls run, the coach has one running and one merged queued event`.
- [ ] **Step 2:** Implement, run, and commit `desktop: agents coordinator — triggers, step tags, cancel on undo/switch, tidying mark, local fallback`.

### Task 9: Flutter's margin

**Files:**
- Create: `src/renderer/ui/Margin.tsx`
- Modify: `src/renderer/ui/App.tsx`, `src/renderer/ui/TopBar.tsx` (the offline status, the hint button `?` calling `agents.hint()`), `src/renderer/styles.css`, `src/renderer/motion/loop.ts` (sprite and leader line per frame, transform only)
- Test: `tests/unit/margin.test.ts` (render with React test utils), e2e in Task 10

**Eric's choice (2026-11-08): the margin floats over the board's right edge.** It has a soft fade to `--paper` over 36 px.
- The camera's subject (and the newest card) is always kept clear of the 310 px margin.
- The rest of the board may run under the margin, which keeps the close-up look.
- Turn `BoardStage.marginShown` on with this behaviour: the keep-out applies to the subject only, not to the whole framed set.
- Add a camera.spec step: Eric's two Climbing stairs frames with the margin shown, where the subject is clear of the notes and the board is centred in the space left of them when it fits.

**Behaviour** (inventory §5, L54-77, L93, L111-116, L494-514, L561-566, L650-651):
- **Notes:**
  - The current note shows the tone label, rich text (KaTeX), an optional figure and the meta line `about “<30 chars>” · just now`, using the `ago()` wording.
  - A new note retires the current one to the top of the earlier fold (6 at most).
  - While a reply streams, its sentences append one at a time to a new current note; each fades in over .8 s.
- **Red notes:** red text and border, with the label `red pen`.
- **Clicking a note** pans the camera to its card, using the camera's existing focus API, centred in the area left of the margin.
- **Leader line:** dotted, 0.8 px (red for red notes, else `--ink3`), from the note's left edge to the card's right edge, with a 2 px dot at the card. It is drawn on the links canvas, follows the drawn positions, and is hidden when the card is not to the left of the note. It clears after 10 s, or 14 s with a figure.
- **Idea picture:** the newest valid `livefig` for the active idea, shown under the notes.
- **Sprite:**
  - the L485-488 SVG at 34×26;
  - it sits just left of the current note and glides once on a new note, using the Plan 1 spring;
  - it flaps while thinking;
  - with no note, it rests beside the header.
- **Header state:** `thinking…` while a coach call runs, `now` with a current note under 10 s old, else `listening`.

- [ ] **Step 1: Failing tests:**
  - `empty board shows the empty copy`;
  - `7 notes → 1 current + 6 earlier`;
  - `red pen note is red with label`;
  - `streamed sentences append in order`;
  - `ago() wording at 30 s, 60 s, 5 min, 2 h`.
- [ ] **Step 2:** Implement, run, and commit `desktop: Flutter's margin — notes, earlier fold, leader line, idea picture, sprite`.

### Task 10: End-to-end, perf and the opt-in live test

**Files:**
- Create: `tests/e2e/agents.spec.ts`, `tests/fixtures/brain/*.json`, `tests/live/live.spec.ts` (run only with `FLUTTER_LIVE=1`), `scripts/live.sh`
- Modify: `tests/e2e/perf.spec.ts`

- [ ] **Step 1: e2e** with the fake Brain:
  - write a problem, then the note appears in the margin;
  - write a line, then `tidying…` shows, the tidied text lands, the card moves to its question and the coach note streams sentence by sentence;
  - undo mid-reply, and nothing lands;
  - the offline Brain shows the status and a habits note;
  - no console errors.
- [ ] **Step 2: perf:** the 60-card replay with fake streaming replies every 300 ms keeps p95 frame time under 8.3 ms.
- [ ] **Step 3: live (opt-in, it uses plan usage):** `scripts/live.sh` runs 5 scripted lines from run-3 (Monty Hall) through the real Brain and asserts:
  - every reply validates;
  - no note fails `noteGuard`;
  - Scribe and coach latency are logged.

  Run it once and paste the call-log summary into the report.
- [ ] **Step 4:** `npm test`, `npm run e2e` (perf twice) and the live script once. Commit `desktop: agents e2e with a fake Brain, streaming perf gate, opt-in live check`.
