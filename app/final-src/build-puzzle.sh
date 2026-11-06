#!/bin/sh
# Builds ../puzzle.html: shared engine + final palette/type + the puzzle session.
cd "$(dirname "$0")"
V=../vision.html
{
  sed -n '1,5p' $V
  echo '<title>Flutter Puzzle</title>'
  sed -n '7,9p' $V
  echo '<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Geist+Mono:wght@400;500&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">'
  sed -n '11,136p' $V
  cat final.css alive.css puzzle.css
  sed -n '137,180p' $V
  echo '<div id="sticky"></div><div class="keycap" id="keycap"></div><div id="vig"></div><button id="again2">↻ start over</button><div id="keyhelp" style="opacity:0;transition:opacity 1s">drag across letters · or use the arrow keys</div>'
  echo '<script>'
  cat engine.js puzzle.js
  echo '</script></body></html>'
} > ../puzzle.html
echo "built ../puzzle.html ($(wc -c < ../puzzle.html) bytes)"
