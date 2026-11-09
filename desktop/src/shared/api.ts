import type { BoardState, StoredOp } from './types'
import type { Recording } from './recording'

/** the app menu's commands the page carries out (main/menu.ts sends them as `menu:cmd`) */
export const MENU_COMMANDS = ['new', 'demo', 'boards', 'theme-light', 'theme-dark', 'theme-system', 'hint'] as const
export type MenuCommand = (typeof MENU_COMMANDS)[number]

/** a board's own theme; null: it follows the system */
export type Theme = 'light' | 'dark'
export interface BoardMeta { id: string; title: string; created: number; updated: number; theme: Theme | null }

/** The async mirror of the main-process Store, exposed on `window.flutter.store`. */
export interface FlutterStoreApi {
  listBoards(): Promise<BoardMeta[]>
  /** `id`: a new board's id, chosen by the renderer (a UUID); creating an existing board changes nothing */
  createBoard(title: string, id?: string): Promise<BoardMeta>
  appendOps(boardId: string, ops: StoredOp[]): Promise<void>
  setFlags(boardId: string, seqs: number[], flags: { undone: boolean; dead: boolean }): Promise<void>
  loadBoard(boardId: string): Promise<StoredOp[]>
  /** a restore's read: the full op list, the latest valid snapshot and the title, from one moment */
  openBoard(boardId: string): Promise<{ ops: StoredOp[]; snapshot: { seq: number; state: BoardState } | null; title: string; theme?: Theme | null }>
  /** Latest valid snapshot (derived live state up to and including `seq`), or null. */
  latestSnapshot(boardId: string): Promise<{ seq: number; state: BoardState } | null>
  renameBoard(id: string, title: string): Promise<void>
  /** the board's own theme (null: follow the system); not an edit, the list keeps its order */
  setTheme(id: string, theme: Theme | null): Promise<void>
  /** delete a board the person's way: it moves to the trash (off the list, kept whole) for 30 days */
  trashBoard(id: string): Promise<void>
  /** the boards in the trash, most recently deleted first, with when (ms) */
  listTrash(): Promise<Array<BoardMeta & { deleted: number }>>
  /** a board back from the trash, as it was */
  restoreBoard(id: string): Promise<void>
  /** every stored board's kept drafts (the Pen's words, tucked code: JSON the renderer wrote), by board id */
  listDrafts(): Promise<Record<string, string>>
  /** keep a board's drafts (JSON), or forget them (null); false: the board is not stored (nothing is kept) */
  setDrafts(boardId: string, json: string | null): Promise<boolean>
  /** keep writes the store rejected for good in `<userData>/recovery/<board>-<time>.json`; returns its path */
  writeRecovery(boardId: string, data: { writes: unknown[]; error?: string }): Promise<string>
}

/** the agents that ask Claude (Plan 2): the Scribe/Placer, the Shape agent, the coach, the Visualizer, drawings */
export type Role = 'scribe' | 'shape' | 'coach' | 'visual' | 'draw'
export const ROLES: readonly Role[] = ['scribe', 'shape', 'coach', 'visual', 'draw']

/** `board` and `step`: the call belongs to that step of that board, so an undo or a board switch can cancel it;
 *  `stream`: send the reply's text as it arrives (`onDelta`) */
export interface AskOpts { board: string; step: number; stream?: boolean }

export type AskFailure = 'unavailable' | 'timeout' | 'cancelled' | 'failed'
export type AskResult =
  | { ok: true; text: string; ms: number; cached: boolean }
  | { ok: false; code: AskFailure }

export interface BrainStatus { available: boolean; reason?: string }

/** Claude, through the person's own `claude` CLI login, run in the main process (`window.flutter.brain`) */
export interface FlutterBrainApi {
  /** `id`: the caller's name for this call (it names the call's deltas and can cancel it); never rejects */
  ask(id: string, role: Role, prompt: string, opts: AskOpts): Promise<AskResult>
  /** streamed text of calls asked with `stream`, in order; returns an unsubscribe */
  onDelta(fn: (id: string, delta: string) => void): () => void
  /** cancel the board's calls: all of them, those for steps >= `step`, or the one named `id`; a cancelled call
   *  resolves `{ok:false, code:'cancelled'}` and its process is killed */
  cancel(match: { board: string; step?: number; id?: string }): void
  status(): Promise<BrainStatus>
  /** the status when it changes; returns an unsubscribe */
  onStatus(fn: (s: BrainStatus) => void): () => void
  /** the model each role runs on */
  models(): Promise<Record<Role, string>>
  setModel(role: Role, model: string): Promise<void>
}

/** a code card's language: python3 or JavaScript */
export type RunLang = 'py' | 'js'
/** a run's result: what it printed (`out`), its error line (`err`: shown after the output, in red), or `cancelled`
 *  (stopped by `cancelRun`, or by a second run of the same card: nothing to show) */
export interface RunResult { out: string; err?: string; cancelled?: boolean }

/** code cards run on this Mac, in main (Plan 3 Task 1): python3 or a JavaScript process, 10 s, 64 KB of output */
export interface FlutterRunApi {
  /** run card `id`'s source on `board`; never rejects. A second run of the same card stops the first */
  run(id: string, src: string, lang: RunLang, board: string): Promise<RunResult>
  /** stop the board's runs (a board switch), or card `id`'s (its run was undone) */
  cancelRun(board: string, id?: string): void
}

export interface FlutterApi extends FlutterRunApi {
  store: FlutterStoreApi
  brain: FlutterBrainApi
  /** true only when the app was started with FLUTTER_TEST=1 (the e2e suite): the renderer then installs `window.__test` */
  test: boolean
  /** the theme now showing (a board's own; null: the system's): main sets the OS theme and the window's background */
  setWindowTheme(theme: Theme | null): void
  /** what the window shows (the board list, an own board, the demo): main enables the menu's board items for it */
  setMenuWhere(where: 'list' | 'own' | 'demo'): void
  /** File › New Problem / Open Two Sum Demo / Boards…, View › Theme, Help › Ask Flutter for a Hint; returns an unsubscribe */
  onMenu(fn: (cmd: MenuCommand) => void): () => void
  /** Edit › Undo / Redo (⌘Z / ⇧⌘Z) from the app menu; returns an unsubscribe */
  onEdit(fn: (cmd: 'undo' | 'redo') => void): () => void
  /** View › Performance Overlay (⌥⌘P); returns an unsubscribe */
  onTogglePerf(fn: () => void): () => void
  /** View › Overview (⌘\\): the whole board, and back; returns an unsubscribe */
  onToggleOverview(fn: () => void): () => void
  /** save a recording of the open board (File › Export Recording…): where it went, or null when the person cancelled */
  saveRecording(rec: Recording): Promise<string | null>
  /** File › Export Recording… was chosen; returns an unsubscribe */
  onExportRecording(fn: () => void): () => void
  /** File › Open Recording…: a checked recording to play onto a new board; returns an unsubscribe */
  onOpenRecording(fn: (rec: Recording) => void): () => void
  /** main asks before closing: `fn` resolves true when every write is stored */
  onFlushRequest(fn: () => Promise<boolean>): void
}

export interface CameraState {
  x: number
  y: number
  s: number
  target: { x: number; y: number; s: number }
  hold: boolean
  overview: boolean
  subject: string | null
  area: { x: number; y: number; w: number; h: number }
}

/** e2e hooks, present only in test mode */
export interface FlutterTestApi {
  /** create a new board, open it, and apply `ops` to it as one step (stored first, as always) */
  loadOps(ops: import('./types').Op[]): Promise<void>
  /** the replay's typing into the Pen (Task 10) */
  typeInto(
    text: string, kind: string, signal?: AbortSignal, sleep?: (ms: number, signal?: AbortSignal) => Promise<void>
  ): Promise<void>
  /** the speed "Replay demo" plays at (default 1) */
  demoSpeed?: number
  /** play only the first n ops of the demo (the motion checks run a slice at a slow pace) */
  demoOps?: number
  /** how often each card's layout target moved after its first place */
  retargets(): Record<string, number>
  /** where each placed card is heading (its layout target) */
  targets(): Record<string, [number, number]>
  /** play `ops` as the replay demo does (a fresh unsaved board, typed through the Pen) at `speed`; resolves at the end.
   *  The top bar names it `title` (default: its problem) */
  play(ops: import('./types').Op[], speed: number, title?: string): Promise<void>
  /** apply `ops` to the open board as one step of the person's (as the Pen's writes are) */
  apply(ops: import('./types').Op[]): void
  /** a card on the open board as the session derives it (null when it is not there) */
  card(id: string): { parent: string | null; text: string; kind: string | null; vis: boolean } | null
  /** the open board's notes (Flutter's `think` ops that landed), oldest first */
  notes(): Array<{ at: string; text: string; tone: string | null }>
  /** the keys of the board's live pictures (old recordings' `livefig`s: derived, never shown since Plan 3 Task 2) */
  liveFigs(): string[]
  /** the camera: where it is and is heading, whether the person holds it, overview, the card it frames (the
   *  subject) and the visible area (screen px: the window less the chrome) */
  camera(): CameraState
  /** overview on (the whole board) or off (back to the view before) */
  overview(on: boolean): void
  /** the frame meter: start (clears and enables it), read, stop */
  perf: {
    start(): void
    stop(): void
    stats(): import('../renderer/motion/meter').MeterStats
    samples(): { frame: number[]; tick: number[]; interval: number[] }
  }
  /** the seq of the snapshot the open board was restored from (null: derived from its ops alone) */
  restoredFrom(): number | null
  /** the layout's transport and counts; `mainSolves`: solves run on the main thread (must be 0) */
  layout(): { transport: string; requests: number; sent: number; answered: number; lastMs: number; mainSolves: number }
}

declare global {
  interface Window { flutter: FlutterApi; __test?: FlutterTestApi }
}
