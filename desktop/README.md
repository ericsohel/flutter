# Flutter desktop

The chalkboard thinking-coach app (Electron + TypeScript). Apple Silicon Macs.

## Install the .dmg

Build it (`npm run dist`, about a minute) and install it:

```sh
open dist/Flutter-0.1.0-arm64.dmg
```

Drag Flutter into Applications, eject the disk image, then (the app is unsigned, so Gatekeeper blocks the first launch):

```sh
xattr -dr com.apple.quarantine /Applications/Flutter.app
```

Then open Flutter from Applications as usual. Boards live in `~/Library/Application Support/flutter-desktop` (the folder `npm run dev` uses too).

## Develop

- `npm run dev` runs the app from source; `npm run build` builds `out/`.
- `npm test` (unit tests, plus the store tests under Electron), `npm run typecheck`.
- `npm run e2e` runs the quiet end-to-end suite (test mode: a throwaway profile, no window ever takes focus).
- `npm run dist` builds `dist/Flutter-<version>-arm64.dmg` and `dist/mac-arm64/Flutter.app`; `npm run e2e:packaged` then checks that app (demo, save and reopen, fonts, Runner on python3, Brain status) with a bare Finder-style PATH.
- `npm run icon` regenerates `resources/icon.icns` from the butterfly sprite (macOS only).

The Coach needs the `claude` CLI signed in; the Runner needs `python3` (both found through your login shell, so Finder launches work).
