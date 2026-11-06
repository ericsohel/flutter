#!/bin/sh
# Builds ../alive-problem.html: shared engine + final palette/type + the alive-problem session.
cd "$(dirname "$0")"
V=../vision.html
{
  sed -n '1,5p' $V
  echo '<title>Flutter Alive Problem</title>'
  sed -n '7,9p' $V
  echo '<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Geist+Mono:wght@400;500&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">'
  sed -n '11,136p' $V
  cat final.css alive.css
  sed -n '137,180p' $V
  echo '<div id="sticky"></div><div class="keycap" id="keycap"></div><div id="vig"></div><button id="again2">↻ again</button>'
  echo '<script>'
  cat engine.js alive.js
  echo '</script></body></html>'
} > ../alive-problem.html
echo "built ../alive-problem.html ($(wc -c < ../alive-problem.html) bytes)"
