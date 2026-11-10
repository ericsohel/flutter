# Flutter

A calm, ink-on-paper board for working problems out yourself, with Flutter, a small butterfly coach who never hands you the answer.

## Try it (Mac app)

1. **Download** `Flutter-0.1.0-arm64.dmg` from this repo's **Releases** page. It needs an Apple Silicon Mac.
2. **Install:** open the `.dmg`, drag **Flutter** into **Applications**, then eject the disk image.
3. **Allow the unsigned app.** The app isn't signed yet, so run this once in Terminal before the first launch:
   ```bash
   xattr -dr com.apple.quarantine /Applications/Flutter.app
   ```
4. **Open Flutter** from Applications. Start a **New problem** (⌘N), or open the **Two Sum demo** from the File menu.

**For Flutter's coaching:** install Claude Code and sign in with your own Claude plan (`npm install -g @anthropic-ai/claude-code`, then run `claude` once to log in). Without it the board still works, on local rules, and the top bar says *Flutter is offline · local rules*.

**For running code cards:** `python3` must be installed (macOS ships one with the Xcode command-line tools: `xcode-select --install`).

**Keys:**
- **Enter** places a line.
- **⌘/** asks Flutter for a hint.
- **⌘Z** undoes.
- **⌘\** shows the whole board.
- **Esc** goes back to your boards.

Your boards are saved automatically in `~/Library/Application Support/flutter-desktop`.

The app's source is in [`desktop/`](desktop/README.md).

## The earlier prototype

An interactive, magical-feeling problem-solving environment with near-zero unneeded friction, and a coach that guides thinking.

You work a problem on a dark chalkboard. Flutter, the coach, is a small glowing butterfly whose mind is Claude. His personality blends George Pólya, Po-Shen Loh, John von Neumann and a Jane Street engineer: super smart, humble and helpful. You drive. He works the problem beside you across the whole board: small cases by hand, figures in coloured chalk, arrows between ideas, crossed-out attempts and eraser haze that never gets cleaned up. He speaks on your page rarely. Ask him for anything ("draw what's going on", "run a simulation", "explain sliding windows") and he builds it.

## Run it

The board is a single HTML file built from the sources in `app/final-src/`.

```bash
cd app/final-src && sh build-master.sh                     # builds app/master.html
cd app && python3 -m http.server 8765                      # then open http://localhost:8765/master.html
```

Locally there's no Claude, so he can't think live. Use **▶ watch him paint a session** (top left) to see a recorded session, or add `#mock` to the URL for a stand-in mind. His real mind runs when the page is published as a claude.ai artifact, which grants the page the `sample`, `db` and `user` capabilities:

```bash
cd app/final-src && python3 publish.py master.html flutter-master.html   # writes app/publish/flutter-master.html
```

Python on the board runs in Pyodide, self-hosted from `app/pyodide/`. Those files are published next to the page.

## What's where

| Path | What it is |
|---|---|
| `app/final-src/mind.js` | Who he is (persona), what he can do on the board, and the prompt he sees at each moment |
| `app/final-src/master.js`, `master.css` | The board: writing, editing, code blocks, figures, his actions, memory, watch mode |
| `app/final-src/studio.js`, `studio.css` | His side of the board: scratch work, cross-outs, arrows, eraser haze, margin writing, adaptive placement, wide drawings |
| `app/final-src/styles.css` | Four type-and-colour styles: Modern (default), Seminar, Monochrome, Lab |
| `app/final-src/notebook.js`, `notebook.css` | An optional parchment notebook theme |
| `app/final-src/engine.js` | The butterfly, chalk drawing and animation engine |
| `app/final-src/studio-session.js` | The recorded "painted" session shown in watch mode |
| `app/final-src/audit/` | Replay harness that audits every decision he makes on scripted sessions |
| `app/*.html` | Earlier demos and studies (vision tour, puzzle, pencil, alive problem, …) |
| `coach/` | Design notes, research reports (`coach/research/`) and the overnight summary (`coach/MORNING.md`) |
