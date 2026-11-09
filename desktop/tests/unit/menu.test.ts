import { describe, it, expect } from 'vitest'
import { appMenuTemplate, menuState, type EditCommand } from '../../src/main/menu'

type Item = { id?: string; role?: string; label?: string; type?: string; checked?: boolean; enabled?: boolean; registerAccelerator?: boolean; accelerator?: string; click?: (...a: unknown[]) => void; submenu?: Item[] }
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

    it(`${platform}: File › New Problem (⌘N), Open Two Sum Demo, Boards… (⇧⌘B); View › Theme › Light, Dark, Match System; Help › hint (⌘/ shown, the page's key) call onMenu`, () => {
      const calls: unknown[] = []
      const items = flat(appMenuTemplate(platform, () => {}, () => {}, () => {}, (cmd, win) => calls.push([cmd, win])) as Item[])
      const by = (id: string) => items.find((i) => i.id === id)!
      expect(by('new-problem').accelerator).toBe('CmdOrCtrl+N')
      expect(by('boards').accelerator).toBe('Shift+CmdOrCtrl+B')
      expect(by('hint').accelerator).toBe('CmdOrCtrl+/')
      expect(by('hint').registerAccelerator).toBe(false)
      for (const id of ['theme-light', 'theme-dark', 'theme-system']) expect(by(id).type).toBe('radio')
      expect(['theme-light', 'theme-dark', 'theme-system'].map((id) => by(id).label)).toEqual(['Light', 'Dark', 'Match System'])
      for (const id of ['new-problem', 'open-demo', 'boards', 'theme-light', 'theme-dark', 'theme-system', 'hint']) by(id).click!({}, 'w')
      expect(calls.map((c) => (c as unknown[])[0])).toEqual(['new', 'demo', 'boards', 'theme-light', 'theme-dark', 'theme-system', 'hint'])
      // every accelerator is used once
      const acc = items.map((i) => i.accelerator).filter(Boolean)
      expect(new Set(acc).size).toBe(acc.length)
    })
  }

  it("the menu's state: the board's items only on a board, the hint only on the person's own, the board's theme checked", () => {
    const list = menuState('list', null)
    expect(list.boards.enabled).toBe(false)
    expect(list['theme-dark'].enabled).toBe(false)
    expect(list.hint.enabled).toBe(false)
    const own = menuState('own', 'dark')
    expect(own.boards.enabled).toBe(true)
    expect(own.hint.enabled).toBe(true)
    expect([own['theme-light'].checked, own['theme-dark'].checked, own['theme-system'].checked]).toEqual([false, true, false])
    const demo = menuState('demo', null)
    expect(demo.hint.enabled).toBe(false)
    expect(demo['theme-system'].checked).toBe(true)
    expect(demo['theme-light'].enabled).toBe(true)
  })
})
