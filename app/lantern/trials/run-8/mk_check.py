#!/usr/bin/env python3
"""Make a layout-check page: <lantern.html> <out.html>. Inserts layout-check.js inside the app's IIFE so it can call
the board functions directly (no beats), and stops the Two Sum demo from auto-playing."""
import sys, os
src, out = sys.argv[1:3]
h = open(src).read(); js = open(os.path.join(os.path.dirname(__file__), 'layout-check.js')).read()
i = h.rfind('\n})();')
h = h[:i] + '\n' + js + h[i:]
open(out, 'w').write(h); print('wrote', out)
