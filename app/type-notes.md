# Pyrite type notes

Study page: `type-study.html`, in this folder. The shared preview at :57311 only shows the newest file. To open the study directly, use http://127.0.0.1:57390/type-study.html (the butterfly-lab server), or open the file itself. The page shows four systems on the same slice of the dice session, at real size and on the real three-column grid, all on the Lamplight palette:

- **Current**
- **A · Riddled**
- **B · Between** (recommended)
- **C · Notion-leaning**

Switch between them with the buttons or the keys 1–4. A readout measures characters per line at your window width, and a table under the board lists every value for the selected system. I checked the page at 1440px and at 1280px.

## What the research found

### Riddled, read from riddled.ai's live CSS on 2026-11-05

- **Faces.** `--font-sans: "Instrument Sans"` and `--font-voice: "Newsreader"`. Code uses the system mono (`ui-monospace, SF Mono, Menlo`). Weights are 400, 500, 550 and 600.
- **The coach's voice:**
  ```css
  .voice{font-family:Newsreader;font-variation-settings:"opsz" 14;font-weight:420;letter-spacing:.004em}
  ```
  The optical size is **pinned at 14** whatever the font size, and the weight is **420** rather than 400.
- **The voice is set larger than the user.** `.trail-riddled` is 19px/1.5 and `.trail-you` is 17px/1.55. Margin notes are 19px, and expert questions are 18.5px/1.45.
- **Notes.** The size is 16px on desktop (15px small, 18px large), with line-height **1.8**, letter-spacing −.004em, and `text-rendering: optimizeLegibility`.
- **Titles and headings.**
  - Title: 2.45× the note size (39px), weight **500**, −.032em, line-height 1.12.
  - h1: 1.65em, weight 550, −.022em.
  - h2: 1.3em, weight 550, −.015em.
- **Code blocks.** .74em of the surrounding text, line-height 1.55. Inline code is .88em.
- **Small text.** Captions are 15px/1.55 in graphite. Faint notes are 13–13.5px. There are no uppercase labels anywhere.

### How the x-heights compare (measured in the browser)

| Face | x-height (em) |
|---|---|
| Instrument Sans | 0.510 |
| Newsreader at opsz 14 | 0.455 |
| Newsreader at automatic opsz (17–19px) | 0.43 |
| Source Serif 4 at 16px | 0.486 |
| KaTeX_Main | 0.431 |
| Geist Mono | 0.530 |
| JetBrains Mono | 0.550 |

What follows from these numbers:

- **Riddled matches x-heights, not font sizes.** 19px Newsreader at opsz 14 has an x-height of 8.6px. 17px Instrument Sans has an x-height of 8.7px. That is why Riddled's serif voice looks exactly as big as the user's sans.
- **Pyrite's biggest type problem.** Today the coach is 15.5px at automatic opsz, which gives an x-height of 6.7px against the user's 8.7px. The coach reads at **77%** of the user's size. That is the "font size" complaint.
- **KaTeX needs 1.18em to match Instrument Sans** (0.510 / 0.431). The current 1.12em makes math about 5% small. In coach notes the match is 1.06em.

### Notion and Linear, for the "in between" target

- **Notion** (from general knowledge of its editor, not fetched this session):
  - Body 16px/1.5 in a system-sans stack.
  - Page title 40px at weight 700.
  - H1 1.875em, H2 1.5em, H3 1.25em, all at weight 600.
  - Inline code 85% in SFMono.
  - Its optional serif is Lyon Text.
- **Linear** (read from linear.app's live CSS):
  - Inter Variable with `"cv01","ss03"` and `opsz auto`.
  - Weights 400, 510, 590 and 680.
  - Regular text 15px/1.6 at −.011em. Small text 14px at −.013em. Micro text 12px/1.4.
  - Titles 20, 24 and 32px at −.012 to −.022em.
  - Mono is Berkeley Mono.

Both are a step smaller and tighter than Riddled. Notion is bolder in headings.

### Other findings

- **Light text on near-black.** With `-webkit-font-smoothing: antialiased`, light-on-dark text renders thinner. That is likely why Riddled uses weight 420 for the serif, and why KaTeX's Computer Modern, which has hairline strokes, looks faint on the board. A 0.25px `-webkit-text-stroke` in `currentColor` restores the weight without making the math look bold. Keep the body text off pure white (Lamplight's `#ebe8e2` already does this) and give it a slightly looser line-height than you would on paper.
- **Line length.** At 17px, the 680px centre column holds about 94 characters per line, more than the usual comfortable 45–75. Riddled's notes run long too, and most lines on the board are short or full of math, so I kept 680px. If long prose starts to feel tiring, cap only the prose: `.you{max-width:36em}` gives about 85 characters, and figures and display math keep the full column.
- **Side columns.** They are 281px wide at 1440px but only **206–214px at 1280px**. A 19px serif (Riddled's literal size) gets about 28 characters per line there, which makes tall, ragged stacks. That is the reason to drop the coach by 1px below 1360px. Coach code overflowed the column at 1280px in every system, including Current, so it now wraps with a hanging indent.
- **Small labels.** On near-black, 11px uppercase text at 55% alpha (the current `.aside`, about APCA Lc 35) is below the readable floor. The rule I used: no text under 12px, and labels at 12px or larger need weight 550+ and at least about Lc 55. Sentence case is quieter and closer to Riddled than tracked uppercase.
- **Text inside SVG diagrams.** SVG text scales with the viewBox. A 900-unit viewBox drawn in 680px shrinks every label to 0.756×, so the sim chart's `15` labels render at 11.3px today. Size diagram text in **rendered pixels** and convert it to viewBox units (`px × viewBoxWidth / 680`). Then the type system holds inside figures, too.
- **Monospace.** Geist Mono is the closest free match to Riddled's SF Mono. It is narrow, grotesque and sober, and its x-height (0.53) is near Instrument Sans's. JetBrains Mono is good but taller and more "IDE". Code at about 0.82× the body size balances well (14px against 17px).

## The three proposals

| | A · Riddled | **B · Between** | C · Notion-leaning |
|---|---|---|---|
| You | 18 / 1.8 | **17 / 1.72** | 16 / 1.6, −.011em |
| Title | 44 / 500 | **36 / 560** | 30 / 650 |
| Coach | Newsreader 19, opsz 14, 420 | **Newsreader 18 (17 below 1360px), opsz 14, 430** | Source Serif 4, 16, opsz auto |
| Coach x-height ÷ yours | 0.94 | **0.94** | 0.89 |
| Label | 13.5 faint, sentence case | **12.5 / 550, coach at 72%, sentence case** | 11.5 / 600 UPPERCASE +.08em |
| Code | Geist Mono 14.5 / 13.5 | **Geist Mono 14 / 13** | JetBrains Mono 13.5 / 12.5 |
| KaTeX inline / display | 1.18 / 1.40 | **1.18 / 1.38, 0.25px stroke** | 1.18 / 1.32, 0.2px stroke |
| Coach ch/line at 1280 / 1440 | 28 / 38 | **31 / 41** | 30 / 40 |
| Feel | gorgeous, a page more than a board, scrolls a lot | Riddled warmth, board density | a tool; loses the warmth, and 16px feels small again |

## Recommendation: B · Between

B keeps everything that makes Riddled feel the way the user loves: the same two faces, the pinned opsz-14 serif voice, the 420-ish weight, the −.004em/+.004em tracking pair, and titles at medium weight with no uppercase. It uses a scale between Riddled and Notion, so the board stays dense enough for long sessions and the coach fits in the side columns at 1280px. The two changes that matter most:

1. **The coach becomes as legible as the user's writing**, at an x-height ratio of 0.94 instead of 0.77.
2. **Math is sized to match the text** around it (1.18em, 1.06em in coach notes) and gets a hairline stroke, so it reads as part of the same sentence on the dark board.

### Exact CSS for `chalkboard.html`

1. **Font link.** This replaces the current Google Fonts `<link>`. It adds the variable weight ranges for 430, 550 and 560, the opsz axis, and Geist Mono:

```html
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Geist+Mono:wght@400;500&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">
```

(JetBrains Mono can go once nothing else uses it.)

2. **Rules.** Replace the matching rules (current lines 16, 24, 28–36, 58, 61–63):

```css
html,body{margin:0;background:var(--slate);color:var(--chalk);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility;font-kerning:normal;overflow-x:hidden}

.row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,680px) minmax(0,1fr);gap:48px;margin-bottom:48px;align-items:start}

/* you */
.you{font-family:"Instrument Sans",ui-sans-serif,system-ui,sans-serif;font-size:17px;line-height:1.72;letter-spacing:-.006em;font-weight:400;color:var(--chalk);white-space:pre-wrap}
.you + .you{margin-top:.3em}
.title{font-size:36px;font-weight:560;letter-spacing:-.028em;line-height:1.12;margin-bottom:.45em}

/* coach: Riddled's voice — Newsreader pinned at opsz 14, weight 430 */
.coach{font-family:Newsreader,ui-serif,Georgia,serif;font-size:18px;line-height:1.5;letter-spacing:.004em;font-weight:430;font-variation-settings:"opsz" 14;color:var(--coach)}
@media (max-width:1360px){.coach:not(.code){font-size:17px}}
.coach p{margin:0 0 .45em}
.coach .reply{font-family:"Instrument Sans",sans-serif;font-variation-settings:normal;font-size:15px;line-height:1.55;letter-spacing:-.004em;font-weight:400;color:var(--chalk2);margin:.5em 0 .8em;padding-left:12px;border-left:1px solid #33322f}
.coach .aside{font-family:"Instrument Sans",sans-serif;font-variation-settings:normal;font-size:12.5px;font-weight:550;letter-spacing:.01em;text-transform:none;line-height:1.35;color:rgba(182,195,236,.72);margin-bottom:.4em}

/* code */
.code{font-family:"Geist Mono",ui-monospace,monospace;font-size:14px;line-height:1.7;color:var(--chalk);font-variant-ligatures:none}
.code .l{display:block;white-space:pre;min-height:1.7em}
.coach.code{font-family:"Geist Mono",ui-monospace,monospace;font-variation-settings:normal;font-size:13px;line-height:1.7;letter-spacing:0;font-weight:400;color:var(--coach)}
.coach.code .l{white-space:pre-wrap;padding-left:2ch;text-indent:-2ch} /* wraps with a hanging indent in a 206px column */

/* math: x-height matched to the text it sits in, plus a hairline so Computer Modern holds up on the dark board */
.katex{font-size:1.18em;-webkit-text-stroke:.25px currentColor}
.coach .katex{font-size:1.06em}
.m.disp{display:block;text-align:center;margin:.55em 0 .4em}
.m.disp .katex-display{margin:0}
.m.disp .katex{font-size:1.38em}
.fig .katex{font-size:1em} /* diagrams size their own math in rendered px; see below */
```

3. **Answers in display math.** Write `\frac32`, not `\tfrac32`, for the boxed or ticked result in a display formula. `\tfrac` inside a display formula comes out tiny. The amber highlight, ticks and crosses come from palette-notes.md.

### Diagram text: size in rendered pixels

Add one helper and pass every size through it:

```js
// target size in screen px → viewBox units, for a figure drawn in the 680px column
const PX=(n,svg)=>n*svg.viewBox.baseVal.width/680;
```

| Role in a figure | Rendered px | Face | In a 900-wide viewBox | In a 930/940-wide viewBox |
|---|---|---|---|---|
| Panel heading ("roll 1") | 16 | Newsreader italic 430, opsz 14 | 21.2 | 21.9 / 22.1 |
| Label ("keep rolling", "stop", "head") | 15.5 | Newsreader italic 430 | 20.5 | 21.2 / 21.4 |
| Small note ("the run is thrown away", "your guess", axis caption) | 14.5 | Newsreader italic 430 | 19.2 | 19.8 / 20.0 |
| Values in boxes (keys, numbers) | 18 | Instrument Sans 400 | 23.8 | 24.6 / 24.9 |
| Fractions and axis ticks (`fo`) | 17 | KaTeX | 22.5 | 23.3 / 23.5 |
| Caption formula under a figure | 16.5 | KaTeX | 21.8 | 22.6 / 22.8 |
| Floor for any word in a figure | 13 | | 17.2 | |

In code that means:

- `T(g,x,y,'stop',K.g,PX(15.5,svg),'start','Newsreader',true)`
- `fo(g,x,y,'\\dfrac16',K.g,PX(17,svg))`

For the labels to pick up the coach's optical size, add `t.style.fontVariationSettings='"opsz" 14';t.setAttribute('font-weight',430)` inside `T()` when `font==='Newsreader'`. Today the sim chart's `15`- and `16`-unit labels render at 11.3–12px. With `PX()` they render at 14.5px.

### Rules worth keeping

- **Match x-heights, not font sizes.** The serif coach is always set larger than the user's sans, by about 1.06× (17 → 18).
- **No text under 12px rendered**, anywhere. Labels sit at 12.5px or larger, in sentence case, at weight 550.
- **Four weights only:**
  - 400 for text
  - 430 for the coach serif
  - 550 for labels
  - 560 for titles
- **Tracking:** tight on the sans (−.006em), slightly open on the serif (+.004em), and tighter on titles (−.028em).
- **Math is text.** KaTeX always gets the x-height match for its context (1.18em next to Instrument Sans, 1.06em next to Newsreader at opsz 14). It never inherits a diagram's scaling by accident.

## Sources

- [riddled.ai](https://www.riddled.ai/) (live CSS, read 2026-11-05: `.voice`, `.note-body`, `.trail-*`, `.riddled-code`)
- [linear.app](https://linear.app/) (live CSS custom properties: `--font-size-*`, `--text-*-line-height`, `--title-*`)
- [Notion](https://www.notion.so/) editor scale, from general knowledge, not fetched
- [KaTeX font metrics](https://github.com/KaTeX/KaTeX) (KaTeX_Main x-height 0.431; KaTeX's own default `.katex{font-size:1.21em}`)
- [Newsreader on Google Fonts](https://fonts.google.com/specimen/Newsreader) (opsz axis 6–72)
- [APCA introduction (Myndex)](https://github.com/Myndex/apca-introduction) (contrast floors for small and spot text)
- x-heights measured in Chrome with canvas `measureText` (`actualBoundingBoxAscent`); characters per line measured on the study page.
