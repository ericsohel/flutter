#!/bin/bash
# Records every demo used in the ad, retrying a capture if Chrome dies mid-run.  usage: tools/capture-all.sh [names...]
cd "$(dirname "$0")/.."
cap() { name=$1 url=$2 secs=$3
  for try in 1 2 3 4; do
    [ -f build/$name/capture.json ] && return 0
    rm -rf build/$name; node tools/capture.js "$url" build/$name $secs > build/$name.log 2>&1
  done; }
H=http://localhost:8791/footage-src
for n in ${@:-twosum run-3 run-6 run-7 run-8 flt}; do
  case $n in twosum) cap twosum $H/two-sum.html 262;; flt) cap flt $H/trials/flt.html 240;; *) cap $n $H/trials/$n.html 210;; esac
  [ -f build/$n/capture.json ] && node tools/mezz.js build/$n
done
