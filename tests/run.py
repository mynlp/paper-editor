#!/usr/bin/env python3
"""Open the page in headless Chrome with a stand-in for claude.ai and check it. Nothing is sent anywhere.

    python3 tests/run.py                  every template (about a minute)
    python3 tests/run.py iclr acl         some templates
    python3 tests/run.py --from DIR [--main main.tex]   your own paper folder

Needs Python 3.8+ and Google Chrome or Chromium (CHROME=/path/to/chrome when it is not found). Keeps results, with the PDF of every run, in tests/out/."""
import argparse, functools, http.server, json, os, platform, shutil, subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
T = Path(__file__).resolve().parent; P = T.parent; OUT = T / 'out'


def chrome():
    mac = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    c = os.environ.get('CHROME') or next((p for p in map(shutil.which, ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome')) if p), None) or (mac if os.path.exists(mac) else None)
    return c or sys.exit('Chrome was not found: set CHROME=/path/to/chrome')


def native():  # a Python for Intel on a Mac with Apple silicon would start Chrome for Intel too, which runs LaTeX many times slower
    if sys.platform != 'darwin' or platform.machine() != 'x86_64': return []
    return ['/usr/bin/arch', '-arm64'] if subprocess.run(['/usr/sbin/sysctl', '-n', 'hw.optional.arm64'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.strip() == b'1' else []


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

    def do_POST(self):  # assets go to site/_blob, results next to site/
        b = self.rfile.read(int(self.headers['Content-Length'])); n = os.path.basename(self.path); d = Path(self.directory)
        ((d / '_blob' if self.path.startswith('/_blob/') else d.parent) / n).write_bytes(b); self.send_response(200); self.send_header('Content-Length', '0'); self.end_headers()


class Server(http.server.ThreadingHTTPServer): request_queue_size = 128


def run(name, test, args, secs=80):
    o = OUT / f'{name}-{test}{"-asset" * ("--paper-asset" in args)}'; shutil.rmtree(o, ignore_errors=True); o.parent.mkdir(exist_ok=True)
    r = subprocess.run([sys.executable, str(P / 'tools/pack.py'), *args[:1], str(o), *args[1:]], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    if r.returncode: return name, test, ['FAIL pack.py: ' + r.stdout.strip()[-600:]]
    s = o / 'site'; (s / '_blob').mkdir(); (s / 'v').mkdir(); (s / 'v/log.json').write_text('[]'); shutil.copy(T / 'mock.js', s); shutil.move(str(o / 'upload'), str(s / '_e'))
    (s / 'engine.json').write_text(json.dumps({**({'paper': 'paper/index.json'} if (s / 'paper').exists() else {}), **{f.stem: '_e/' + f.name for f in (s / '_e').iterdir()}})); h = (s / 'index.html').read_text('utf8'); m = '<meta charset="utf-8">'; assert h.count(m) == 1 and '</body>' in h
    (s / 'test.html').write_text(h.replace(m, m + '<script src="mock.js"></script>').replace('</body>', '<script>' + (T / (test + '.js')).read_text('utf8') + '</script></body>'), 'utf8')
    srv = Server(('127.0.0.1', 0), functools.partial(Handler, directory=str(s))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    prof = tempfile.mkdtemp(); c = subprocess.Popen([*NATIVE, chrome(), '--headless=new', '--disable-gpu', *(['--no-sandbox'] if sys.platform == 'linux' else []), '--user-data-dir=' + prof, '--remote-debugging-port=0', '--window-size=1500,950', f'http://127.0.0.1:{srv.server_port}/test.html'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        end = time.time() + secs
        while time.time() < end and not (o / 'r.txt').exists(): time.sleep(0.3)
        time.sleep(0.2); res = (o / 'r.txt').read_text('utf8').strip().split('\n') if (o / 'r.txt').exists() else [f'FAIL no result after {secs} s']
    finally: c.terminate(); c.wait(); srv.shutdown(); shutil.rmtree(prof, ignore_errors=True); shutil.rmtree(s / '_e', ignore_errors=True)
    return name, test, res


a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('templates', nargs='*'); a.add_argument('--from', dest='src'); a.add_argument('--main'); a.add_argument('--only', help='one kind of test: build, files, check, edit, comment, split, refs, view, notes, grammar, para, enter, insert, footnote, explain, toolbar, move, cite, advice, records, together, saving, space, first, bar, keys or adds'); a.add_argument('-j', type=int, default=3, help='runs at the same time'); a = a.parse_args(); chrome(); NATIVE = native()
if a.src: jobs = [('paper', 'build', ['import', '--from', a.src] + (['--main', a.main] if a.main else []))]
else:
    names = a.templates or sorted(p.parent.name for p in (P / 'templates').glob('*/template.json')); jobs = [(n, 'build', ['new', '--template', n, '--title', 'A Test of ' + n]) for n in names] + [(names[0], 'files', ['new', '--template', names[0], '--title', 'Files'])] + [(n, 'check', ['new', '--template', n, '--title', 'Check']) for n in dict.fromkeys((names[0], names[-1]))] + [(names[len(names) // 2], 'edit', ['new', '--template', names[len(names) // 2], '--title', 'Edit'])] + [(names[-1], 'comment', ['new', '--template', names[-1], '--title', 'Comment'])] + [(names[len(names) // 3], 'split', ['new', '--template', names[len(names) // 3], '--title', 'Split'])] + [(names[len(names) // 4], 'refs', ['new', '--template', names[len(names) // 4], '--title', 'References'])] + [(names[len(names) // 5], 'view', ['new', '--template', names[len(names) // 5], '--title', 'View'])] + [(names[len(names) // 6 * 3 % len(names)], 'notes', ['new', '--template', names[len(names) // 6 * 3 % len(names)], '--title', 'Comments'])] + [(names[len(names) // 2], 'grammar', ['new', '--template', names[len(names) // 2], '--title', 'Grammar'])] + [('acl' if 'acl' in names else names[0], t, ['new', '--template', 'acl' if 'acl' in names else names[0], '--title', t.title()]) for t in ('footnote', 'explain', 'toolbar', 'move', 'records', 'together', 'saving', 'space', 'first', 'bar', 'keys', 'adds')] + [('acl' if 'acl' in names else names[0], 'insert', ['new', '--template', 'acl' if 'acl' in names else names[0], '--title', 'Insert'])] + [(names[1 % len(names)], 'para', ['new', '--template', names[1 % len(names)], '--title', 'Paragraphs'])] + [(names[1 % len(names)], 'enter', ['new', '--template', names[1 % len(names)], '--title', 'Enter'])] + [(names[0], 'cite', ['new', '--template', names[0], '--title', 'Citations'])] + [(names[0], 'files', ['new', '--template', names[0], '--title', 'Files', '--paper-asset'])] + [(names[2 % len(names)], 'advice', ['new', '--template', names[2 % len(names)], '--title', 'Advice'])]
if a.only: jobs = [j for j in jobs if j[1] == a.only]
bad = 0
with ThreadPoolExecutor(a.j) as ex:
    for name, test, res in ex.map(lambda j: run(*j), jobs):
        f = [l for l in res if l.startswith(('FAIL', 'ERR', 'REJ'))]; bad += bool(f); print(f"{'FAILED' if f else 'ok    '} {name} {test}: {sum(l.startswith('PASS') for l in res)} checks passed"); print('\n'.join('         ' + l[:900] for l in (res if f else [l for l in res if l.startswith(('msg', 'sentences', 'blocks', 'formula'))])), flush=True)
sys.exit(bool(bad))
