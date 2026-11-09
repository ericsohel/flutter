/**
 * Recordings on disk (Plan 3 Task 7): File › Export Recording… writes the open board as `{title, ops}` (the renderer
 * builds it: shared/recording.ts), File › Open Recording… reads one and hands it to the renderer, which plays it onto a
 * new board. A file that is not a recording is refused with a word, never half-played.
 * In test mode no dialog is ever shown: FLUTTER_TEST_RECORDING_OUT / FLUTTER_TEST_RECORDING_IN name the files.
 */
import { app, dialog, type BrowserWindow } from 'electron'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkRecording, recordingName, RECORDING_MAX_BYTES, type Recording } from '../shared/recording'

const TEST = process.env['FLUTTER_TEST'] === '1'

/** say why a recording could not be read or written (in test mode, on stderr) */
async function warn(win: BrowserWindow, message: string, e: unknown): Promise<void> {
  const detail = e instanceof Error ? e.message : String(e)
  if (TEST || win.isDestroyed()) { console.error(message, detail); return }
  await dialog.showMessageBox(win, { type: 'warning', message, detail })
}

/** File › Open Recording…: the file the person picks, checked, sent to the window as `file:open` */
export async function openRecording(win: BrowserWindow): Promise<void> {
  let file: string | undefined
  if (TEST) file = process.env['FLUTTER_TEST_RECORDING_IN'] || undefined
  else {
    const r = await dialog.showOpenDialog(win, {
      title: 'Open a recording', properties: ['openFile'], filters: [{ name: 'Flutter recording', extensions: ['json'] }]
    })
    file = r.canceled ? undefined : r.filePaths[0]
  }
  if (!file || win.isDestroyed()) return
  let rec: Recording
  try {
    if (statSync(file).size > RECORDING_MAX_BYTES) throw new Error('not a Flutter recording: larger than 20 MB')
    rec = checkRecording(JSON.parse(readFileSync(file, 'utf8')))
  } catch (e) {
    return warn(win, 'Flutter could not open this recording.', e)
  }
  if (!win.isDestroyed()) win.webContents.send('file:open', rec)
}

/** File › Export Recording…: the renderer's recording of the open board, saved where the person says; the path, or
 *  null when they cancel */
export async function saveRecording(win: BrowserWindow | null, data: unknown): Promise<string | null> {
  const rec = checkRecording(data)
  let file: string | undefined
  if (TEST) file = process.env['FLUTTER_TEST_RECORDING_OUT'] || undefined
  else {
    const opts = { title: 'Export a recording', defaultPath: join(app.getPath('documents'), recordingName(rec.title)), filters: [{ name: 'Flutter recording', extensions: ['json'] }] }
    const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    file = r.canceled ? undefined : r.filePath
  }
  if (!file) return null
  try {
    writeFileSync(file, JSON.stringify({ title: rec.title, ops: rec.ops }))
  } catch (e) {
    if (win) await warn(win, 'Flutter could not save the recording.', e)
    return null
  }
  return file
}
