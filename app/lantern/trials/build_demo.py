#!/usr/bin/env python3
"""Bake a recorded session into a standalone demo page.
usage: build_demo.py <lantern.html> <session.json> <out.html> [title]"""
import json, sys
src, sess, out = sys.argv[1:4]
title = sys.argv[4] if len(sys.argv) > 4 else None
html = open(src).read(); S = json.load(open(sess))
marker = "<script>\nconst $=s=>"
i = html.find(marker)
if i < 0:
    i = html.find("const $=s=>"); i = html.rfind("<script", 0, i)
inj = "<script>window.LANTERN_SCRIPT=" + json.dumps(S).replace("</", "<\\/") + ";</script>\n"
html = html[:i] + inj + html[i:]
if title:
    html = html.replace("<title>Flutter Lantern</title>", "<title>" + title + "</title>", 1)
open(out, "w").write(html)
print("wrote", out, len(S.get("ops", [])), "ops")
