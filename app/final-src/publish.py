# Makes publish/flutter-final.html: final.html with KaTeX's CSS inlined (reused from the earlier publish copy) and no document skeleton.
import re,os
here=os.path.dirname(os.path.abspath(__file__))
import sys
SRC,OUT,TITLE=(sys.argv[1:4]+[None]*3)[:3] if len(sys.argv)>1 else ('final.html','flutter-final.html',None)
src=open(os.path.join(here,'..',SRC)).read()
old=open(os.path.join(here,'../publish/pyrite-dice.html')).read()
i=old.find('<style>');katex=old[i:old.find('</style>',i)+8]
s=src.replace('<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css">',katex)
assert katex in s
s=re.sub(r'<!DOCTYPE html>\s*<html[^>]*>\s*<head>\s*','',s,flags=re.I)
s=re.sub(r'<meta charset="utf-8">\s*<meta name="viewport"[^>]*>\s*','',s)
s=re.sub(r'</head>\s*<body>\s*','',s)
s=re.sub(r'</body>\s*</html>\s*$','',s)
s=s.replace(':root{\n  --slate:',':root{\n  color-scheme:dark;\n  --slate:',1)
assert '<body' not in s and '<head' not in s
open(os.path.join(here,'../publish',OUT),'w').write(s)
print('publish/'+OUT,len(s),'bytes')
