import { describe, it, expect } from 'vitest'
import { appMenuTemplate, type EditCommand } from '../../src/main/menu'

type Item = { id?: string; role?: string; accelerator?: string; click?: (...a: unknown[]) => void; submenu?: Item[] }
const flat = (items: Item[]): Item[] => items.flatMap((i) => [i, ...flat(i.submenu ?? [])])
const roles = (items: Item[]): string[] => flat(items).map((i) => i.role ?? '').filter(Boolean)

describe('app menu', () => {
  for (const platform of ['darwin', 'win32', 'linux'] as const) {
    it(`${platform}: keeps Edit and Quit, has no zoom roles (so ⌘0, ⌘+ and ⌘− reach the board)`, () => {
      const r = roles(appMenuTemplate(platform) as Item[]).map((x) => x.toLowerCase())
      for (const need of ['cut', 'copy', 'paste', 'selectall', 'quit']) expect(r).toContain(need)
      for (const bad of ['zoomin', 'zoomout', 'resetzoom', 'viewmenu', 'editmenu', 'appmenu']) expect(r).not.toContain(bad)
    })

    it(`${platform}: Undo and Redo are routed (not roles): ⌘Z / ⇧⌘Z call onEdit with the window`, () => {
      const calls: Array<[EditCommand, unknown]> = []
      const items = flat(appMenuTemplate(platform, (cmd, win) => calls.push([cmd, win])) as Item[])
      expect(roles(items).map((x) => x.toLowerCase())).not.toContain('undo')
      expect(roles(items).map((x) => x.toLowerCase())).not.toContain('redo')
      const undo = items.find((i) => i.id === 'undo')!
      const redo = items.find((i) => i.id === 'redo')!
      expect(undo.accelerator).toBe('CmdOrCtrl+Z')
      expect(redo.accelerator).toBe('Shift+CmdOrCtrl+Z')
      undo.click!({}, 'win')
      redo.click!({}, 'win')
      expect(calls).toEqual([['undo', 'win'], ['redo', 'win']])
    })

    it(`${platform}: View › Performance Overlay is ⌥⌘P and calls onView('perf')`, () => {
      const calls: unknown[] = []
      const items = flat(appMenuTemplate(platform, () => {}, (cmd, win) => calls.push([cmd, win])) as Item[])
      const perf = items.find((i) => i.id === 'perf')!
      expect(perf.accelerator).toBe('Alt+CmdOrCtrl+P')
      perf.click!({}, 'win')
      expect(calls).toEqual([['perf', 'win']])
    })

    it(`${platform}: View › Overview is ⌘\\ and calls onView('overview')`, () => {
      const calls: unknown[] = []
      const items = flat(appMenuTemplate(platform, () => {}, (cmd, win) => calls.push([cmd, win])) as Item[])
      const ov = items.find((i) => i.id === 'overview')!
      expect(ov.accelerator).toBe('CmdOrCtrl+\\')
      ov.click!({}, 'win')
      expect(calls).toEqual([['overview', 'win']])
    })

    it(`${platform}: File › Export Recording… (⇧⌘E) and Open Recording… (⌘O) call onFile`, () => {
      const calls: unknown[] = []
      const items = flat(appMenuTemplate(platform, () => {}, () => {}, (cmd, win) => calls.push([cmd, win])) as Item[])
      const ex = items.find((i) => i.id === 'export-recording')!
      const op = items.find((i) => i.id === 'open-recording')!
      expect(ex.accelerator).toBe('Shift+CmdOrCtrl+E')
      expect(op.accelerator).toBe('CmdOrCtrl+O')
      ex.click!({}, 'win')
      op.click!({}, 'win')
      expect(calls).toEqual([['export', 'win'], ['open', 'win']])
    })
  }
})
