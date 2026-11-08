# Credits and licences

## Music
**"Paper Light"**, original music composed procedurally for this ad. Written as code in `tools/audio.js` (felt-piano and pad synthesis, D major, 72 bpm, Freeverb-style reverb). No samples, loops or third-party recordings are used, so there is nothing to license. Owned by the Flutter project; free to reuse in any Flutter material.

## Sound effects
All generated in `tools/audio.js` from filtered noise and sine tones: pen scratch (typing), soft tick (a card lands), paper rustle (a question folds into a claim), low tone (the red counterexample and the red pen), soft air (title change). No third-party sounds.

## Footage
Real screen recordings of Flutter's own demo pages, recorded headlessly from copies in `footage-src/`:
- `two-sum.html`, the Two Sum demo (light mode)
- `trials/run-3.html` Monty Hall, `trials/run-6.html` where *e* comes from, `trials/run-7.html` pendulum, `trials/run-8.html` linked-list cycle, `trials/flt.html` Fermat's Last Theorem

The trial replays come from simulated-learner trials, and the ad says so ("8 simulated learners").

## Fonts
Newsreader, Instrument Sans and JetBrains Mono, all under the SIL Open Font License 1.1, served by Google Fonts. The same fonts the app uses.

## Tools
Google Chrome (headless) driven by Playwright (`playwright-core`, Apache-2.0); FFmpeg via `ffmpeg-static` (GPL build, used only as a tool to encode; nothing from it ships in the video).
