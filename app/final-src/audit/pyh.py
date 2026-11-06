
import ast, sys, io, json
def __run(src):
    out=io.StringIO(); old=sys.stdout; sys.stdout=out; checks=[]; g={'__name__':'__main__'}; err=None; last=None
    try:
        tree=ast.parse(src)
        for i,node in enumerate(tree.body):
            if isinstance(node, ast.Assert):
                t=node.test
                try:
                    if isinstance(t, ast.Compare) and len(t.ops)==1 and isinstance(t.ops[0], ast.Eq):
                        a=eval(compile(ast.Expression(t.left),'<board>','eval'),g); b=eval(compile(ast.Expression(t.comparators[0]),'<board>','eval'),g)
                        checks.append({'line':node.lineno,'ok':a==b,'got':repr(a)[:80],'want':repr(b)[:80]})
                    else:
                        v=eval(compile(ast.Expression(t),'<board>','eval'),g); checks.append({'line':node.lineno,'ok':bool(v),'got':repr(v)[:80]})
                except Exception as e:
                    checks.append({'line':node.lineno,'ok':False,'got':type(e).__name__+': '+str(e)[:80]})
            elif i==len(tree.body)-1 and isinstance(node, ast.Expr):
                v=eval(compile(ast.Expression(node.value),'<board>','eval'),g)
                if v is not None: last=repr(v)[:400]
            else:
                exec(compile(ast.Module(body=[node],type_ignores=[]),'<board>','exec'),g)
    except Exception as e:
        import traceback; tb=traceback.format_exc().strip().split('\n'); err='\n'.join([l for l in tb if '<board>' in l or not l.startswith(' ')][-3:])
    finally:
        sys.stdout=old
    o=out.getvalue()
    if last is not None: o=(o+('\n' if o and not o.endswith('\n') else '')+'→ '+last)
    return json.dumps({'out':o[-3000:],'checks':checks,'err':err})

import sys
print(__run(sys.stdin.read()))
