# Pyrite palette notes

Study page: `palette-study.html`, in this folder. The preview server only shows the newest file, so open it directly with the `file://` path. It shows the current palette and four proposals on the same slice of a session. You can view them side by side or one at a time, and switch on colour-vision simulation (deuteranopia, protanopia, tritanopia, greyscale). Under each board it lists the hex value for each role, its WCAG 2 ratio and APCA Lc against that board's slate, and how far apart "correct" and "wrong" stay under each kind of colour blindness.

## What the research says

- **Riddled's dark theme**, read from riddled.ai's live CSS on 2026-11-05:
  - paper `#1a1a19`, ink `#e9e7e2`, graphite `#a9a69e`, faint `#7a776f`, rule `#33322f`
  - one accent, the "bulb" `#f2b84b`, used with a soft glow
  - tag colours that appear rarely: blue `#84afe3`, green `#8fc183`, red `#e8796e`, orange `#e59b5b`, purple `#bc98e4`
  - The coach ("riddle") writes in the same ink as the user. Only the serif face tells them apart.
  - Pyrite already uses Riddled's slate. The look the user loves comes from a warm neutral ramp plus one warm light.
- **Restraint in strong dark products.** Linear rebuilt its themes in LCH from three inputs (base, accent, contrast). The UI is almost entirely achromatic with one accent, and status colours appear only where they mean something. Pyrite should keep a neutral board and spend colour on meaning.
- **Real chalk.** White chalk on black slate is the original. Yellow chalk became the classroom accent because it is the most visible colour on a dark board. Colour comes from a little pigment in white gypsum, so real coloured chalk is always pale and pastel, never saturated. Every colour here is a light pastel (WCAG ≥ 6:1) for that reason.
- **Contrast on near-black.**
  - The usual APCA guidance is Lc 75 for body text, Lc 90 preferred, and Lc 60 as the floor for large or bold text.
  - Dark mode wants slightly more contrast, but pure white on near-black causes halation. Off-white body text near Lc 90 is the sweet spot, and every palette's "you" colour lands at Lc 91–93.
- **Colour blindness.** The current green `#a7dbb0` against rose `#f0a090` collapses under deuteranopia: ΔE 6, nearly the same beige. Moving "correct" toward teal/blue and "wrong" toward vermilion/orange puts the difference on the blue–yellow axis, which deutans and protans keep. Ticks and crosses must still differ in shape, never only in colour.

## Four proposals (plus the current one for reference)

| | Lamplight (recommended) | Riddled, verbatim | Pigment chalk | Single ember |
|---|---|---|---|---|
| Idea | Riddled neutrals, a moonlit coach, one amber lamp | Riddled's own tokens | the colours of a real chalk box | all chalk; one hot colour means "look" |
| Coach | periwinkle `#b6c3ec` | `#84afe3` | yellow chalk `#ead590` | ivory serif `#d3ccbe` |
| Attention | amber `#f2b84b` | `#f2b84b` | pink `#f1a8c3` | ember `#f59e4c` |
| Correct / wrong | `#93d6d0` / `#e47e5e` | `#8fc183` / `#e8796e` | `#8fd0dc` / `#f3a25f` | chalk / ember |
| Deutan separation (ΔE×100) | 16 | 5 ✗ | 16 | 20 |
| Weakness | coach Lc 69 is a little soft at small sizes | coach is dim (Lc 56); green/red fails CVD | pink plus yellow is busy, a little childlike | coach barely differs from you (ΔE 9); "wrong" and "attention" share a colour |

## Recommendation: Lamplight

It is the closest to Riddled: the same slate, the same neutral ramp and the same amber bulb. Three changes make it better than both Riddled and the current board:

1. **One warm light that means "look here".** Amber `#f2b84b` replaces green as the highlight for underlines, highlighted nodes and the key result in a formula. Today green does two jobs, "highlight" and "correct", and that muddies both.
2. **A coach that reads as moonlight, not as a link.** The coach moves from `#a9c4f2` to periwinkle `#b6c3ec`, which is greyer and slightly violet. It sits next to the white butterfly instead of looking like a hyperlink, and it stays clearly apart from the user's warm chalk (ΔE 13).
3. **Colour-blind-safe right and wrong.** Mint-teal `#93d6d0` against terracotta `#e47e5e`. Separation under deuteranopia rises from ΔE 6 to ΔE 16, and the luminance ratio is 1.8, so they differ even in greyscale.

Diagram strokes go slightly dimmer than text (`#d9d5cc`), so drawn shapes recede behind the words. The butterfly's glow gets a faint warm tint (`#fff3dc`) to match the lamp.

### Exact values for `chalkboard.html`

| Role | Hex | WCAG vs slate | APCA Lc | Where it goes |
|---|---|---|---|---|
| Slate | `#1a1a19` | — | — | `--slate`, the `surface()` fill (unchanged) |
| You | `#ebe8e2` | 14.2:1 | 92 | `--chalk`, `K.chalk` |
| Soft | `#aba79f` | 7.3:1 | 53 | `--chalk2` (replies), `K.soft` |
| Faint | `#7a776f` | 3.9:1 | 29 | `K.faint`: erased text and captions only; not for anything that must be read |
| Rule | `#33322f` | 1.4:1 | — | the reply border (instead of `rgba(236,233,226,.14)`) |
| Coach | `#b6c3ec` | 10.0:1 | 69 | `--coach`, `K.coach`; also swap `rgba(169,196,242,…)` for `rgba(182,195,236,…)` in `.aside` and `@keyframes pulse` |
| Attention | `#f2b84b` | 9.7:1 | 68 | new `--attn` / `K.a`: underlines, highlighted nodes, the key term in a formula (instead of `K.g` in those places) |
| Correct | `#93d6d0` | 10.6:1 | 73 | `--green`, `K.g`: ticks and "kept" outcomes only |
| Wrong | `#e47e5e` | 6.2:1 | 47 | `--pink`, `K.p`: crosses, evicted or discarded items. Text in this colour should be ≥ 15px |
| Diagram stroke | `#d9d5cc` | 11.9:1 | 80 | default stroke in `P()` (instead of `K.chalk`) |
| Butterfly glow | `#fff3dc` | — | — | the `drop-shadow` colours on `#nubCoach` (`rgba(255,243,220,…)`); the wing gradient can stay white |

Drop-in `:root` and `K`:

```css
--slate:#1a1a19; --chalk:#ebe8e2; --chalk2:#aba79f; --coach:#b6c3ec; --attn:#f2b84b; --green:#93d6d0; --pink:#e47e5e;
```

```js
const K={chalk:'#ebe8e2',soft:'#aba79f',faint:'#7a776f',coach:'#b6c3ec',a:'#f2b84b',g:'#93d6d0',p:'#e47e5e',stroke:'#d9d5cc'};
```

Rules worth keeping:
- Amber appears at most once or twice on the board at a time. If everything glows, nothing does.
- Correct and wrong always come with a shape: a tick or a cross, a solid or a struck-through mark.
- The coach is the only cool colour on the board. Nothing else is blue.

## Sources

- [riddled.ai](https://www.riddled.ai/) (live CSS tokens)
- [Linear: How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui)
- [The Three-Variable Theme: Deconstructing Linear's System](https://astro-thedjpetersen-com.pages.dev/thoughts/linear-theme)
- [APCA introduction (Myndex)](https://github.com/Myndex/apca-introduction)
- [APCA in Chrome DevTools](https://custodydesign.com/blog/apca-chrome-devtools-color-contrast-wcag/)
- [Chalk (encyclopedia.com)](https://encyclopedia.com/arts/culture-magazines/chalk)
- [Chalk: blackboards and beyond (Quartz)](https://qz.com/emails/quartz-obsession/1851639859/chalk-blackboards-and-beyond)
- CVD simulation: Machado, Oliveira and Fernandes (2009) matrices at severity 1.0; separation measured in OKLab.
