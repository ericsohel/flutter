export type Kind = 'answer' | 'example' | 'observation' | 'conjecture' | 'attempt' | 'check' | 'counter' | 'reframing' | 'diagram'
export type Shape = 'fan' | 'chain' | 'stack' | 'split'
export type LinkType = 'serves' | 'sub' | 'uses' | 'refutes' | 'corrects' | 'opens'

/** Figure elements, as drawn by the prototype's figSVG. */
interface FigStyle { hl?: boolean | number; red?: boolean | number; dim?: boolean | number; dash?: boolean | number }
export type FigEl =
  | ({ t: 'line'; x1: number; y1: number; x2: number; y2: number } & FigStyle)
  | ({ t: 'arrow'; x1: number; y1: number; x2: number; y2: number } & FigStyle)
  | ({ t: 'circle'; cx: number; cy: number; r: number } & FigStyle)
  | ({ t: 'ellipse'; cx: number; cy: number; rx: number; ry: number } & FigStyle)
  | ({ t: 'dot'; cx: number; cy: number } & FigStyle)
  | ({ t: 'rect'; x: number; y: number; w: number; h: number } & FigStyle)
  | ({ t: 'path'; d: string } & FigStyle)
  | ({
      t: 'text'; x: number; y: number; s: string | number
      anchor?: 'start' | 'middle' | 'end'; size?: number; mono?: boolean | number; italic?: boolean | number
    } & FigStyle)

/** `about`: what the picture is of (e.g. `array 2 7 11 15`, `the staircase`), never shown; a picture with the same
 *  `about` as a picture card already on the board is that picture, updated in place (Plan 3 Task 2) */
export interface Fig { w: number; h: number; els: FigEl[]; caption?: string; kind?: string; about?: string }

interface T { t: number }
export type Op =
  | ({ op: 'problem'; text: string } & T)
  | ({ op: 'restate'; text: string } & T)
  | ({ op: 'question'; id: string; parent: string; text: string } & T)
  | ({ op: 'idea'; id: string; on: string; kind: Kind; text: string; fig?: Fig | null } & T)
  | ({ op: 'rel'; a: string; b: string; t2: LinkType } & T)
  | ({ op: 'sig'; id: string; ch: string } & T)
  | ({ op: 'strike'; id: string } & T)
  | ({ op: 'close'; id: string; claim: string } & T)
  | ({ op: 'suggest'; id: string; claim: string } & T)
  | ({ op: 'think'; at: string; text: string; tone?: string | null; red?: boolean; fig?: Fig | null } & T)
  /** a red pen: the coach's (Plan 2: `line` and `text` only), or one of the learner's own checks that failed on their
   *  code (Plan 3 Task 3: `from` the check card, the `test` that ran and the `result` it gave, stored so a replay never
   *  runs it; `ok`: a later version passes it now, a plain note) */
  | ({ op: 'redpen'; id: string; line: string; text: string; from?: string; test?: string; result?: string; want?: string; ok?: boolean } & T)
  | ({ op: 'run'; id: string } & T)
  | ({ op: 'out'; id: string; out: string; err?: boolean } & T)
  | ({ op: 'text'; id: string; text: string } & T)
  | ({ op: 'move'; id: string; to: string } & T)
  | ({ op: 'kind'; id: string; kind: Kind } & T)
  | ({ op: 'shape'; q: string; shape: Shape; order?: string[] | null; against?: string[] | null; mine?: boolean } & T)
  | ({ op: 'fig'; id: string; fig: Fig } & T)
  | ({ op: 'livefig'; key: string; fig: Fig } & T)
  | ({ op: 'from'; q: string; from: string } & T)
  | ({ op: 'phase'; p: string } & T)

export interface BoardNode {
  id: string
  type: 'P' | 'q' | 'i'
  parent?: string
  from?: string
  kind?: Kind
  text: string
  src?: string
  out?: string
  err?: boolean
  open?: boolean
  claim?: string
  struck?: boolean
  refuted?: boolean
  /** a later line said it was wrong and gave the fixed version (`rel corrects`): a quiet mark, not red */
  corrected?: boolean
  redpen?: boolean
  /** the lines the coach's red pens underline (the op's `line`) */
  redl?: string[]
  /** the learner's own checks the red pen ran on this card, in time order (agents/redtest.ts says which are live) */
  reds?: Red[]
  shape?: Shape
  order?: string[]
  against?: string[]
  shapeMine?: boolean
  fig?: Fig
  orig?: string
  sig?: string
  folded?: string[]
  /** a code card's earlier versions, oldest first (Plan 3 Task 4a): a code card that `corrects` another folds it
   *  behind it (they are hidden; the card shows `N earlier versions`) */
  versions?: string[]
  /** this code card is an earlier version, folded behind that card */
  versionOf?: string
  /** when the card was written (its idea op's t) */
  t?: number
  /** when its latest run's output landed (its `out` op's t): the program column's last run (Plan 3 Task 4b) */
  ranAt?: number
  vis: boolean
}

/** a red pen from one of the learner's checks (Plan 3 Task 3): the check card, the call, what it gave, what the card
 *  says, the line underlined, when; `ok`: it passed (a red pen taken back) */
export interface Red { from: string; test: string; result: string; want?: string; line: string; t: number; ok?: boolean }

export interface Link { a: string; b: string; t: LinkType }
export interface Note { at: string; text: string; tone?: string; red?: boolean; fig?: Fig; t: number }

export interface BoardState {
  nodes: Map<string, BoardNode>
  order: string[]
  links: Link[]
  notes: Note[]
  phase: string
  liveFigs: Record<string, Fig>
  /** how many check red pens the board has had (Plan 3 Task 3): 0 or absent, and the red pen has nothing to scan */
  reds?: number
}

/** `dead`: the step was undone and then branched away from (a new step began); it can never be redone. Dead ops are also `undone`. */
export interface StoredOp { seq: number; step: number; undone: boolean; dead: boolean; op: Op }

/** `added`: a newly appended op. `flipped`: seqs whose `undone` or `dead` changed. */
export interface HistoryChange { added?: StoredOp; flipped?: number[] }
