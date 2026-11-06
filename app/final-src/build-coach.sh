#!/bin/sh
# Builds ../coach.html: the live board, where the coach thinks for real (Claude) and remembers you (db).
cd "$(dirname "$0")"
V=../vision.html
{
  sed -n '1,5p' $V
  echo '<title>Flutter Live</title>'
  sed -n '7,9p' $V
  echo '<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Geist+Mono:wght@400;500&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">'
  sed -n '11,136p' $V
  cat final.css alive.css puzzle.css pencil.css coach.css
  sed -n '137,180p' $V
  echo '<div id="status"></div><div id="top2"><button id="bMem">what he remembers</button><button id="bBs2">his thinking (B)</button></div><div id="mem" class="page"></div><div id="vig"></div>'
  echo '<div id="bs"><div class="hd">his thinking<small>What he decided at each moment, including when he chose to stay silent.</small></div><div id="bslog"></div></div>'
  echo '<script>'
  cat engine.js coach.js
  echo 'addEventListener("keydown",e=>{if((e.key==="b"||e.key==="B")&&!e.target.closest("textarea"))document.body.classList.toggle("bs-on");});'
  echo '</script></body></html>'
} > ../coach.html
echo "built ../coach.html ($(wc -c < ../coach.html) bytes)"
