import type { StoredOp } from './types'

export interface BoardMeta { id: string; title: string; created: number; updated: number }

/** The async mirror of the main-process Store, exposed on `window.flutter.store`. */
export interface FlutterStoreApi {
  listBoards(): Promise<BoardMeta[]>
  createBoard(title: string): Promise<BoardMeta>
  appendOps(boardId: string, ops: StoredOp[]): Promise<void>
  setFlags(boardId: string, seqs: number[], flags: { undone: boolean; dead: boolean }): Promise<void>
  loadBoard(boardId: string): Promise<StoredOp[]>
  renameBoard(id: string, title: string): Promise<void>
  deleteBoard(id: string): Promise<void>
}

export interface FlutterApi { store: FlutterStoreApi }

declare global {
  interface Window { flutter: FlutterApi }
}
