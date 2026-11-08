#!/usr/bin/env python3
"""Local bridge for Lantern trials.

Serves /Users/ericsohel/flutter/app over HTTP and answers the page's Claude calls
(POST /__sample) through the `claude` CLI, so the page behaves like the real app on
claude.ai: coach, Scribe, Placer, Shape agent and Visualizer all run for real.
Every call is logged to trials/logs/calls.jsonl for the trial auditors.

Usage: python3 live_server.py [port]      (default 8777)
Open:  http://localhost:8777/lantern/lantern.html?live
"""
import json, os, subprocess, sys, time, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
LOG = os.path.join(os.path.dirname(__file__), 'logs', 'calls.jsonl')
MODEL = os.environ.get('LANTERN_MODEL', 'haiku')   # the page asks for the quick tier
lock = threading.Lock()
os.makedirs(os.path.dirname(LOG), exist_ok=True)


def to_prompt(inp):
    if isinstance(inp, str):
        return inp
    if isinstance(inp, list):
        return '\n\n'.join(f"{m.get('role','user').upper()}: {m.get('content','')}" for m in inp)
    return json.dumps(inp)


def ask(prompt):
    cmd = ['claude', '-p', '--model', MODEL, '--output-format', 'text', '--strict-mcp-config',
           '--disallowedTools', 'Bash,Edit,Write,Read,WebFetch,WebSearch,Glob,Grep,Task,NotebookEdit']
    r = subprocess.run(cmd, input=prompt, capture_output=True, text=True, timeout=90, cwd='/tmp')
    return r.stdout.strip()


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_POST(self):
        if self.path.startswith('/__save?f='):
            # save a recording into the trials folder only
            rel = self.path.split('=', 1)[1]
            dest = os.path.abspath(os.path.join(os.path.dirname(__file__), rel))
            if not dest.startswith(os.path.dirname(os.path.abspath(__file__)) + os.sep):
                self.send_error(403); return
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            n = int(self.headers.get('content-length', 0))
            open(dest, 'wb').write(self.rfile.read(n))
            self.send_response(200); self.send_header('content-length', '2'); self.end_headers(); self.wfile.write(b'ok')
            return
        if self.path != '/__sample':
            self.send_error(404); return
        n = int(self.headers.get('content-length', 0))
        body = json.loads(self.rfile.read(n) or b'{}')
        prompt = to_prompt(body.get('input', ''))
        t0 = time.time()
        try:
            text = ask(prompt); ok = True
        except Exception as e:
            text = ''; ok = False
        ms = int((time.time() - t0) * 1000)
        with lock:
            with open(LOG, 'a') as f:
                f.write(json.dumps({'ts': time.strftime('%H:%M:%S'), 'ms': ms, 'ok': ok,
                                    'prompt': prompt[:6000], 'text': text[:4000]}) + '\n')
        out = json.dumps({'text': text}).encode()
        self.send_response(200 if ok else 502)
        self.send_header('content-type', 'application/json')
        self.send_header('content-length', str(len(out)))
        self.end_headers()
        self.wfile.write(out)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8777
    print(f'Lantern live bridge on http://localhost:{port}/lantern/lantern.html?live  (model {MODEL})', flush=True)
    ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
