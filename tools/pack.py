#!/usr/bin/env python3
"""Turn a LaTeX paper, or a conference template, into the files of its own editing page. Python 3.8+, standard library only; no LaTeX is needed: the page compiles in the browser.

  pack.py templates                                             list the conference templates
  pack.py new OUT --template neurips [--title "My Paper"]       a new paper from a template
  pack.py import OUT --from PAPER_DIR [--main main.tex]         a paper you already have (a folder, e.g. the source of an Overleaf project)
  pack.py engine OUT wasm=/_blob/.. fmt=/_blob/.. tex=/_blob/.. [tikz=/_blob/..]     after the uploads: write site/engine.json

OUT/site = the files of the page, with the paper in site/paper; OUT/upload = the LaTeX engine, to store as assets first; OUT/source = the paper as the page will use it, figures in full quality.
--full-figures keeps large matplotlib figures as they are (otherwise smaller copies go on the page, slim.py). --paper-asset stores the paper as one more asset, paper.json, as before 0.20.0. Nothing is sent anywhere by this script."""
import sys, re, json, base64, shutil, hashlib, argparse, html
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
ROOT = Path(__file__).resolve().parent.parent
RAW = r'figure|table|wrapfigure|wraptable|sidewaysfigure|sidewaystable|longtable|algorithm|equation|align|alignat|flalign|gather|multline|eqnarray|displaymath|subequations|tabular|tabularx|algorithmic|verbatim|lstlisting|minted|tikzpicture|tcolorbox|strip|thebibliography|comment'
BEGIN = re.compile(r'\\begin\{(%s)(\*?)\}' % RAW); ANY = re.compile(r'\\begin\{([A-Za-z]+\*?)\}'); HEAD = re.compile(r'\\(?:section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\{')
PRINTS = re.compile(r'\\(text\w*|emph|underline|paragraph|subparagraph|cite\w*|[Cc]ref|autoref|ref|eqref|url|href|LaTeX|TeX|footnote|S)\b')
ORDER = re.compile(r'\\(?:def|let|gdef|edef|newcommand|renewcommand|providecommand|newif)\b.*$|\\[a-zA-Z@]+\*?(\s*(\[[^\]]*\]|\{([^{}]|\{[^{}]*\})*\}|=?-?[\d.]+\s*(pt|in|cm|mm|ex|em)(\s*(plus|minus)\s*[\d.]+\s*(pt|in|cm|mm|ex|em))*))*\s*(%.*)?$')
KEEP = {'.tex', '.sty', '.cls', '.bst', '.bib', '.bbx', '.cbx', '.def', '.cfg', '.clo', '.fd', '.pdf', '.png', '.jpg', '.jpeg', '.tfm', '.pfb', '.enc', '.map', '.vf'}
def end(s, i):
    """position after the brace that closes the one at i, or -1"""
    d = 0; j = i
    while j < len(s):
        c = s[j]
        if c == '\\': j += 2; continue
        if c == '%': j = s.find('\n', j); j = len(s) if j < 0 else j; continue
        if c == '{': d += 1
        elif c == '}':
            d -= 1
            if d == 0: return j + 1
        j += 1
    return -1
def depth(s):
    d = 0; j = 0
    while j < len(s):
        c = s[j]
        if c == '\\': j += 2; continue
        if c == '%': j = s.find('\n', j); j = len(s) if j < 0 else j; continue
        d += (c == '{') - (c == '}'); j += 1
    return d
def comment(s):
    m = re.search(r'(?<!\\)(?:\\\\)*%', s); return bool(m)
def split_glued(s):
    """environments, display formulas, headings and items that start in the middle of a line get a line of their own (outside braces, not behind a comment)"""
    out = ''; i = 0; d = 0
    while i < len(s):
        c = s[i]
        if c == '\\':
            if d == 0 and out.strip() and re.match(r'\\(begin\{(?!tabular)[a-zA-Z]+\*?\}|\[|item\b|(sub)*section\b)', s[i:]) and not out.endswith('\n'): out = out.rstrip(' \t') + '\n'
            m = re.match(r'\\end\{[a-zA-Z]+\*?\}|\\\]', s[i:])
            if d == 0 and m:
                if out.strip() and not out.endswith('\n'): out = out.rstrip(' \t') + '\n'
                out += m[0]; i += len(m[0]); rest = s[i:]
                if rest.strip() and not rest.lstrip().startswith('%'): out += '\n'; i += len(rest) - len(rest.lstrip())
                continue
            out += s[i:i + 2]; i += 2; continue
        if c == '%': return out + s[i:]
        d += (c == '{') - (c == '}'); out += c; i += 1
    return out
def tidy(body):
    """one paragraph = one line; environments, headings and items start a line. Only line breaks and indentation change, which LaTeX reads as the same text"""
    L = body.split('\n'); out = []; buf = []; n = 0
    def flush():
        if buf: out.append(' '.join(buf)); buf.clear()
    while n < len(L):
        s = L[n].strip()
        m = BEGIN.match(s)
        if m or s.startswith('\\[') or s.startswith('$$'):
            flush(); z = '\\end{%s%s}' % m.groups() if m else '\\]' if s[0] == '\\' else '$$'; k = [s]; q = s[2:] if not m else s
            while z not in q:
                n += 1
                if n >= len(L): sys.exit('not closed: ' + s[:80])
                q = L[n]; k.append(L[n] if not L[n].strip().startswith(z) else L[n].strip())
            i = k[-1].rindex(z) + len(z) if z != '$$' or len(k) > 1 else k[-1].index(z, 2) + 2; tail = k[-1][i:].strip(); k[-1] = k[-1][:i]
            if tail.startswith('%'): k[-1] += ' ' + tail; tail = ''
            out += k; L[n] = tail
            if not tail: n += 1
            continue
        n += 1
        if not s: flush(); out.append(''); continue
        if s[0] == '%': flush(); out.append(s); continue
        if '\n' not in s:
            t = split_glued(s)
            if '\n' in t: L[n - 1:n] = t.split('\n'); n -= 1; continue
        while depth(s) > 0 and n < len(L) and not re.fullmatch(r'\{|\{\s*\\[a-zA-Z]+|\\twocolumn\[', s):        # braces that close further down
            t = L[n]; n += 1
            if '\\begin{' in t or '\\begin{' in s or comment(s.split('\n')[-1]) or not t.strip() or t.strip()[0] == '%': s += '\n' + t
            else: s += ' ' + t.strip()
        m = HEAD.match(s)
        if m:
            flush(); e = end(s, m.end() - 1); r = s[e:]; q = re.match(r'\s*(\\label\{[^}]*\})?\s*(%.*)?', r); out.append(s[:e] + (q[1] or '') + (' ' + q[2] if q[2] else '')); r = r[q.end():].strip()
            if r: n -= 1; L[n] = r
            continue
        m = ANY.match(s)
        if m:
            flush(); i = m.end(); q = re.match(r'(\s*(\[[^\]]*\]|\{[^{}]*\}))*(\s*\\label\{[^}]*\})?', s[i:]); i += q.end(); out.append(s[:i] + (' ' + s[i:].strip() if s[i:].strip().startswith('%') else '')); r = s[i:].strip()
            if r and r[0] != '%': n -= 1; L[n] = r
            continue
        if s.startswith('\\end{') or re.fullmatch(r'[\s{}\]]+|\{\s*\\[a-zA-Z]+', s) or (ORDER.match(s) and not PRINTS.match(s) and not s.startswith('\\item')): flush(); out.append(s); continue
        if s.startswith('\\item'):
            flush(); s = re.sub(r'^\\item(\[[^\]]*\])?\s*', lambda q: '\\item' + (q[1] or '') + ' ', s)
        if '\n' in s: flush(); out.append(s); continue
        buf.append(s)
        if comment(s): flush()
    flush(); return re.sub(r'\n{4,}', '\n\n\n', '\n'.join(out))
def inline(t, base, seen=()):
    """\\input{..} and \\include{..} of the text itself become part of main.tex; those inside a table or figure stay files"""
    out = []; raw = None
    for line in t.split('\n'):
        s = line.strip(); m = BEGIN.search(s)
        if raw is None and m and not s.startswith('%') and '\\end{%s%s}' % m.groups() not in s: raw = '\\end{%s%s}' % m.groups()
        elif raw and raw in s: raw = None
        q = re.match(r'^\s*\\(input|include)\s*\{([^}]+)\}\s*(%.*)?$', line) if raw is None else None
        if q:
            f = next((p for p in (base / q[2].strip(), base / (q[2].strip() + '.tex')) if p.is_file()), None)
            if f and f not in seen: out.append(('\\clearpage\n' if q[1] == 'include' else '') + inline(read(f).rstrip('\n').replace('\\currfilebase', f.stem), base, seen + (f,))); continue
        out.append(line)
    return '\n'.join(out)
def read(p):
    b = p.read_bytes()
    try: t = b.decode('utf-8-sig')
    except UnicodeDecodeError: t = b.decode('latin-1')
    return t.replace('\r\n', '\n').replace('\r', '\n')
def prepare(src, main, extra):
    """-> main.tex, references.bib and the other files {name: bytes}"""
    t = read(src / main); i = t.find('\\begin{document}')
    if i < 0: sys.exit('%s has no \\begin{document}' % main)
    code = re.sub(r'(?m)(?<!\\)%.*', '', t)
    if re.search(r'\\usepackage(\[[^\]]*\])?\{[^}]*biblatex', code): sys.exit('This paper uses biblatex, which needs biber; the browser can run BibTeX only. Change it to natbib + \\bibliography first.')
    j = i + len('\\begin{document}'); k = t.rfind('\\end{document}'); k = len(t) if k < 0 else k
    body = tidy(inline(t[j:k], (src / main).parent)); tex = t[:j] + '\n' + body.strip('\n') + '\n\n\\end{document}\n'; bibs = []
    def one(m):  # examples in verbatim stay as they are
        if m[1]: return m[0]
        bibs.extend(x.strip() for x in m[3].split(',')); return m[2] + '\\bibliography{references}'
    tex = re.sub(r'(?ms)(\\begin\{(verbatim\*?|lstlisting|minted)\}.*?\\end\{\2\})|^([^%\n]*)\\bibliography\{([^}]*)\}', lambda m: one([m[0], m[1], m[3], m[4]]), tex)
    bib = ''
    for b in dict.fromkeys(bibs):
        f = src / (b if b.endswith('.bib') else b + '.bib')
        if f.is_file(): bib += read(f).strip('\n') + '\n\n'
        else: print('! bibliography file not found:', f.name)
    files = {}
    for f in sorted(src.rglob('*')):
        n = f.relative_to(src).as_posix()
        if f.is_file() and f.suffix.lower() in KEEP and not any(x.startswith('.') for x in f.parts[len(src.parts):]) and n not in (main, 'main.tex', 'references.bib', Path(main).stem + '.pdf') and f.suffix != '.bib': files[n] = f.read_bytes()
    used = tex + ''.join(b.decode('utf-8', 'replace') for n, b in files.items() if n.endswith(('.tex', '.sty', '.cls')))
    pics = ('.pdf', '.png', '.jpg', '.jpeg'); named = {x for m in re.finditer(r'\{([^{}\n]{1,200})\}', used) for x in (m[1].strip().lstrip('./'),)}; named |= {re.sub(r'\.(pdf|png|jpe?g)$', '', x, flags=re.I) for x in named}
    hit = lambda n: any(q in named for q in (n, n.rsplit('.', 1)[0], Path(n).name, Path(n).stem)); big = {n: b for n, b in files.items() if n.lower().endswith(pics) and not hit(n)}
    for n in big: del files[n]
    if big: print('left out, not used by the paper:', ' '.join(big))
    eps = sorted(set(re.findall(r'\\includegraphics(?:\[[^\]]*\])?\{([^}]+\.eps)\}', used)))
    eps = [x for x in eps if (src / x).is_file()]
    if eps: print('! eps figures cannot be used, convert them to pdf:', ' '.join(eps))
    return tex, bib or '% references\n', files
PICS = ('.pdf', '.png', '.jpg', '.jpeg')
def small(files):
    """smaller copies of the large matplotlib figures"""
    sys.path.insert(0, str(Path(__file__).resolve().parent)); import slim; big = [n for n, b in files.items() if n.lower().endswith('.pdf') and len(b) > 60_000 and b'Matplotlib pdf backend' in b]
    if not big: return files
    if not slim.ready(): print('figures stay as they are: Pillow, pdfimages and pdftoppm would make smaller copies for the page'); return files
    with ThreadPoolExecutor(8) as ex: new = {n: s for n, s in zip(big, ex.map(lambda n: slim.slim(files[n]), big)) if s}
    if new: print('figures on the page: %.1f MB instead of %.1f MB (OUT/source keeps the originals)' % tuple(sum(len(f[n]) for n in new) / 1e6 for f in (new, files)))
    return {**files, **new}
def pages(site, files):
    """the paper as files of the page: each figure one file, all text in paper/index.json. Only what changed has to be published again"""
    d = site / 'paper'; at = {}; text = {}
    for n, b in files.items():
        if not n.lower().endswith(PICS): text[n] = base64.b64encode(b).decode(); continue
        p = 'paper/' + re.sub(r'[^A-Za-z0-9_./-]', '_', n); k = 1
        while p in at.values(): k += 1; p = 'paper/%d/%s' % (k, re.sub(r'[^A-Za-z0-9_./-]', '_', n))
        at[n] = p; (site / p).parent.mkdir(parents=True, exist_ok=True); (site / p).write_bytes(b)
    d.mkdir(exist_ok=True); stamp = hashlib.sha256(b''.join(n.encode() + hashlib.sha256(b).digest() for n, b in sorted(files.items()))).hexdigest()[:16]; (d / 'index.json').write_text(json.dumps(dict(stamp=stamp, text=text, files=at)))
    if len(at) > 200: print('! %d figures: publish OUT/site in several calls, at most 256 files each' % len(at))
def write(out, tex, bib, files, title, short, conf, full=False, asset=False):
    if out.exists() and any(out.iterdir()): sys.exit('%s is not empty; choose a new folder' % out)
    (out / 'upload').mkdir(parents=True); (out / 'source').mkdir(); files = {**files, 'main.tex': tex.encode(), 'references.bib': bib.encode()}
    for n, b in files.items(): p = out / 'source' / n; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(b)
    shutil.copytree(ROOT / 'page', out / 'site'); page = out / 'site' / 'index.html'; h = page.read_text('utf-8'); page.write_text(h.replace('{{title}}', html.escape(title)), 'utf-8')
    (out / 'site' / 'content.json').write_text(json.dumps(dict(first=True, file=short, **conf)))
    page = files if full else small(files); total = sum(map(len, page.values())); names = ['wasm', 'fmt', 'tex']
    if asset: (out / 'upload' / 'paper.json').write_text(json.dumps({n: base64.b64encode(b).decode() for n, b in page.items()}))
    else: pages(out / 'site', page)
    if re.search(r'tikz|pgfplots|todonotes|tcolorbox|forest', re.sub(r'(?m)(?<!\\)%.*', '', tex) + ''.join(b.decode('utf-8', 'replace') for n, b in files.items() if n.endswith(('.tex', '.sty')))) and (ROOT / 'engine' / 'tikz.json').exists(): names.append('tikz')
    for n in names: shutil.copy2(ROOT / 'engine' / (n + '.json'), out / 'upload' / (n + '.json'))
    print('TITLE', title); print('SITE', out / 'site'); print('UPLOAD', ' '.join('%s=%s' % (n, out / 'upload' / (n + '.json')) for n in names + ['paper'] * asset)); print('%.1f MB of the paper, %d files' % (total / 1e6, len(files)))
def conf(d): return {k: v for k, v in json.loads((d / 'template.json').read_text('utf-8')).items() if k in ('after', 'limit', 'total', 'need', 'forbid')}
def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); s = a.add_subparsers(dest='cmd', required=True); s.add_parser('templates')
    n = s.add_parser('new'); n.add_argument('out', type=Path); n.add_argument('--template', required=True); n.add_argument('--title')
    i = s.add_parser('import'); i.add_argument('out', type=Path); i.add_argument('--from', dest='src', type=Path, required=True); i.add_argument('--main'); i.add_argument('--title'); i.add_argument('--venue', help='a template whose page limit rules apply')
    for q in (n, i): q.add_argument('--full-figures', action='store_true'); q.add_argument('--paper-asset', action='store_true')
    e = s.add_parser('engine'); e.add_argument('out', type=Path); e.add_argument('urls', nargs='+'); o = a.parse_args(); T = ROOT / 'templates'
    if o.cmd == 'templates':
        for d in sorted(T.iterdir()): j = json.loads((d / 'template.json').read_text('utf-8')); print('%-8s %s; %s' % (d.name, j['name'], j['note']))
    elif o.cmd == 'engine':
        j = dict(u.split('=', 1) for u in o.urls)
        if (o.out / 'site/paper/index.json').exists(): j.setdefault('paper', 'paper/index.json')
        miss = {'wasm', 'fmt', 'tex', 'paper'} - set(j)
        if miss: sys.exit('missing: ' + ' '.join(sorted(miss)))
        (o.out / 'site' / 'engine.json').write_text(json.dumps(j)); print('site/engine.json written')
    else:
        if o.cmd == 'new':
            src = T / o.template
            if not src.is_dir(): sys.exit('no such template; there are: ' + ' '.join(sorted(d.name for d in T.iterdir())))
            tex, bib, files = prepare(src, 'main.tex', {}); venue = src
            if o.title: tex = re.sub(r'(?m)^(\s*\\(?:icml)?title\{)[^\n]*(\}\s*)$', lambda m: m[1] + re.sub(r'([%&_#])', r'\\\1', o.title) + m[2], tex, count=1)
        else:
            src = o.src.resolve(); main_ = o.main or next((f.name for f in [src / 'main.tex'] + sorted(src.glob('*.tex')) if f.is_file() and re.search(r'(?m)^[^%\n]*\\begin\{document\}', read(f))), None)
            if not main_: sys.exit('no .tex file with \\begin{document} in %s; name it with --main' % src)
            tex, bib, files = prepare(src, main_, {}); venue = T / o.venue if o.venue else None
        m = re.search(r'(?m)^[ \t]*\\(?:icml)?title\s*(?:\[[^\]]*\])?\{', tex); title = o.title or (re.sub(r'\\\\|\s+', ' ', re.sub(r'\\[a-zA-Z]+\s*|[{}]', ' ', tex[m.end():end(tex, m.end() - 1) - 1])).strip() if m else '') or 'Paper'; title = re.sub(r'\s+', ' ', title)
        write(o.out, tex, bib, files, title[:90], re.sub(r'[^a-z0-9]+', '-', title.lower()).strip('-')[:40] or 'paper', conf(venue) if venue else {}, o.full_figures, o.paper_asset)
if __name__ == '__main__': main()
