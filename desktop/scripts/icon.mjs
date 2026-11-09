// resources/icon.icns from the butterfly sprite (app/lantern/lantern.html, the #fl svg): ink on paper in a macOS
// icon tile. Needs macOS (sips, iconutil). Run: node scripts/icon.mjs
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'resources')
const PAPER = '#f5f1e8', INK = '#1b1916', RULE = '#d9d2c4'

// the sprite's paths (viewBox 0 0 34 26), scaled to sit in the middle of a 1024 tile
const k = 17
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<rect x="100" y="100" width="824" height="824" rx="185" fill="${PAPER}" stroke="${RULE}" stroke-width="4"/>
<g transform="translate(${512 - 17 * k} ${512 - 13 * k}) scale(${k})" color="${INK}">
<g fill="none" stroke="${INK}" stroke-width="1.15" stroke-linecap="round"><path d="M16 14 C11 3 1 2 2 10 C3 15 10 16 16 14 Z"/><path d="M18 14 C23 3 33 2 32 10 C31 15 24 16 18 14 Z"/><path d="M16 15 C12 20 6 22 7 18"/><path d="M18 15 C22 20 28 22 27 18"/></g>
<path d="M17 9 L17 21" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/></g></svg>`

const tmp = path.join(out, '.icon-tmp')
const set = path.join(tmp, 'icon.iconset')
rmSync(tmp, { recursive: true, force: true })
mkdirSync(set, { recursive: true })
writeFileSync(path.join(tmp, 'icon.svg'), svg)
const big = path.join(tmp, 'icon-1024.png')
execFileSync('sips', ['-s', 'format', 'png', path.join(tmp, 'icon.svg'), '--out', big], { stdio: 'ignore' })
for (const s of [16, 32, 128, 256, 512]) {
  for (const [n, px] of [[`icon_${s}x${s}.png`, s], [`icon_${s}x${s}@2x.png`, s * 2]]) {
    execFileSync('sips', ['-z', String(px), String(px), big, '--out', path.join(set, n)], { stdio: 'ignore' })
  }
}
execFileSync('iconutil', ['-c', 'icns', set, '-o', path.join(out, 'icon.icns')])
rmSync(tmp, { recursive: true, force: true })
console.log('wrote resources/icon.icns')
