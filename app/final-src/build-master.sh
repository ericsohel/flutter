#!/bin/sh
# Builds ../master.html: the master demo (engine + mind + board), plus an optional recorded session (replay.js) for watch mode.
cd "$(dirname "$0")"
V=../vision.html
{
  sed -n '1,5p' $V
  echo '<title>Flutter</title>'
  sed -n '7,9p' $V
  echo '<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Geist+Mono:wght@400;500&family=IM+Fell+English:ital@0;1&display=swap" rel="stylesheet">'
  sed -n '11,136p' $V
  cat final.css pencil.css master.css studio.css styles.css compose.css notebook.css
  sed -n '137,180p' $V
  cat <<'HTML'
<div id="pin" role="button" tabindex="0" aria-label="the unknown"></div>
<div id="edge"><span id="edgeStatus"></span><span id="tm">1 min</span><button id="bMem">what he remembers</button><button id="bThink">his thinking</button><button id="bNew">new board</button><button id="bHelp">help</button><button id="themeBtn">chalkboard</button></div>
<div id="flash" aria-live="polite"></div>
<div id="mem" class="page"></div>
<div id="watchbar"><span id="watchcap">a recorded session</span><button id="wPause">pause</button><button id="wLive">use it yourself</button></div>
<div id="bs"><div class="hd">his thinking<small>Every moment he considered, what he chose, and why, including when he chose to stay quiet.</small></div><div id="bslog"></div></div>
HTML
  echo '<script>'
  cat engine.js notebook.js mind.js
  [ -f replay.js ] && cat replay.js
  cat studio-session.js
  cat dice-session.js
  cat master.js
  cat studio.js
  cat chalk.js
  cat compose.js
  cat verify.js
  echo '</script></body></html>'
} > ../master.html
echo "built ../master.html ($(wc -c < ../master.html) bytes)"
