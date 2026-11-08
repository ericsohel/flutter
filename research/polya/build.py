import json,pathlib
here=pathlib.Path(__file__).parent
data=json.load(open(here/'heuristics.json'))
src=(here/'page.src.html').read_text()
(here/'polya-for-flutter.html').write_text(src.replace('__DATA__',json.dumps(data,ensure_ascii=False).replace('</','<\\/')))
print('ok')
