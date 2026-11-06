#!/bin/sh
# Builds ../final.html from vision.html's head and markup, the shared engine, and the final demo's own CSS, chrome and script.
cd "$(dirname "$0")"
V=../vision.html
OUT=../final.html
{
  sed -n '1,5p' $V
  echo '<title>Flutter Final Demo</title>'
  echo '<link rel="preconnect" href="https://fonts.googleapis.com">'
  sed -n '8,9p' $V
  echo '<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400..700&family=Newsreader:ital,opsz,wght@0,6..72,200..800;1,6..72,200..800&family=Geist+Mono:wght@400;500&family=JetBrains+Mono:wght@400&display=swap" rel="stylesheet">'
  sed -n '11,136p' $V
  cat final.css
  sed -n '137,180p' $V
  cat chrome.html
  echo '<script>'
  cat engine.js
  cat final.js
  echo '</script>'
  echo '</body>'
  echo '</html>'
} > $OUT
echo "built $OUT ($(wc -c < $OUT) bytes)"
