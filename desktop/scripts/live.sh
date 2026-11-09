#!/bin/sh
# The opt-in live check (Plan 2, Task 10): run-3's Monty Hall lines through the real Brain, on the person's own
# Claude login. It uses plan usage, so it never runs in `npm test` or `npm run e2e`.
# Writes test-results/live/summary.json (the call-log summary) and test-results/live/calls.jsonl.
set -e
cd "$(dirname "$0")/.."
npm run build
FLUTTER_LIVE=1 npx playwright test --config playwright.live.config.ts "$@"
