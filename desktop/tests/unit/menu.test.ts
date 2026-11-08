import { describe, it, expect } from 'vitest'
import { appMenuTemplate } from '../../src/main/menu'

type Item = { role?: string; submenu?: Item[] }
const roles = (items: Item[]): string[] => items.flatMap((i) => [i.role ?? '', ...roles(i.submenu ?? [])]).filter(Boolean)

describe('app menu', () => {
  for (const platform of ['darwin', 'win32', 'linux'] as const) {
    it(`${platform}: keeps Edit and Quit, has no zoom roles (so ⌘0, ⌘+ and ⌘− reach the board)`, () => {
      const r = roles(appMenuTemplate(platform) as Item[]).map((x) => x.toLowerCase())
      for (const need of ['undo', 'redo', 'cut', 'copy', 'paste', 'selectall', 'quit']) expect(r).toContain(need)
      for (const bad of ['zoomin', 'zoomout', 'resetzoom', 'viewmenu', 'editmenu', 'appmenu']) expect(r).not.toContain(bad)
    })
  }
})
