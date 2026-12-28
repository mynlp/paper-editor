#!/usr/bin/env python3
"""Give the page of a paper something to read about the works it cites: the abstract of each one and, where a copy is openly available, its full text. "Explain" on the page reads them. Works for any paper: it goes by the paper's own .bib file. Python 3.8+, standard library; pdftotext (poppler), or PyMuPDF or pypdf, for the full texts.

  refs.py SITE --tex main.tex --bib references.bib [more.bib]     SITE = the folder with the page's files; writes SITE/refs/
          [--pdfs DIR]     PDFs you already have (e.g. of works that are not free); found by the title on their first pages
          [--again KEY ..] look for these once more; without it only new or changed entries are looked up
          [--wait]         a service that limits requests is asked again every hour, for a day at most
          [--all]          every entry of the .bib file, not only the cited ones

Asked for: arXiv, the ACL Anthology, OpenAlex, Europe PMC, the entry's own web page and the open copies these name. Only titles, DOIs and arXiv numbers of the references are sent, never the paper. A copy counts only when the title stands on its first two pages. Prints one line per work."""
import argparse, hashlib, html, json, os, re, shutil, subprocess, sys, tempfile, threading, time, difflib, unicodedata, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
CACHE = Path(os.environ.get('XDG_CACHE_HOME') or Path.home() / '.cache') / 'paper-editor-refs'
GAP = {'export.arxiv.org': 3.0, 'api.semanticscholar.org': 1.5, 'arxiv.org': 3.0}; lock, last, gone, mk = {}, {}, {}, threading.Lock()
class Down(Exception): pass
def get(url, most=80_000_000):
    """bytes; None when there is no such page; Down when the service does not answer"""
    h = urllib.parse.urlparse(url).netloc
    with mk: l = lock.setdefault(h, threading.Lock())
    for n in range(3):
        if gone.get(h, 0) > 2: break                                  # a service that keeps failing is not waited for again
        with l: time.sleep(max(0, last.get(h, 0) + GAP.get(h, 0.3) - time.time())); last[h] = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'reference-reader/1.0'}), timeout=25) as r: b = r.read(most); gone[h] = 0; return b
        except urllib.error.HTTPError as e:
            if e.code in (400, 401, 402, 403, 404, 406, 410, 418, 451): return None
            if e.code == 429 and (e.headers.get('Retry-After') or '0').isdigit() and int(e.headers.get('Retry-After') or 0) > 60: raise Down(h + ', its limit for today is reached')
        except (OSError, ValueError): pass
        gone[h] = gone.get(h, 0) + 1; time.sleep(2 * (n + 1))
    raise Down(h)
# ---- BibTeX
def entries(s):
    out = {}
    for m in re.finditer(r'@(\w+)\s*\{\s*([^\s,{}]+)\s*,', s):
        if m[1].lower() in ('comment', 'string', 'preamble'): continue
        i = m.end(); f = {}
        while True:
            q = re.compile(r'[\s,]*([\w-]+)\s*=\s*').match(s, i)
            if not q: break
            i = q.end(); v = ''
            while i < len(s):                                         # {..}, ".." or a word, joined with #
                if s[i] in '{"':
                    d, j, z = 0, i, s[i]
                    while j < len(s):
                        c = s[j]
                        if c == '\\': j += 2; continue
                        if z == '"' and c == '"' and j > i and d == 0: break
                        d += (c == '{') - (c == '}')
                        if z == '{' and d == 0: break
                        j += 1
                    v += s[i + 1:j]; i = j + 1
                else: w = re.compile(r'[^\s,}#]*').match(s, i); v += w[0]; i = w.end()
                g = re.compile(r'\s*#\s*').match(s, i)
                if not g: break
                i = g.end()
            f[q[1].lower()] = re.sub(r'\s+', ' ', v).strip()
        out.setdefault(m[2], f)
    return out
def tex(s):
    s = re.sub(r"\\[`'^\"~=.uvHckr]\s*\{?\\?([a-zA-Z])\}?", r'\1', s); s = re.sub(r'\\(?:text\w*|emph|mathrm|mathbf)\s*', '', s); return re.sub(r'\s+', ' ', re.sub(r'\\([&%_#$])', r'\1', s).replace('~', ' ').replace('$', '').replace('{', '').replace('}', '')).strip()
def norm(s): return re.sub(r'[^a-z0-9]+', ' ', ''.join(c for c in unicodedata.normalize('NFKD', html.unescape(re.sub(r'<[^>]+>', '', s)).lower().replace('ø', 'o').replace('ß', 'ss').replace('ł', 'l').replace('æ', 'ae')) if not unicodedata.combining(c))).strip()
def same(a, b):
    a, b = norm(a), norm(b)
    if not a or not b: return False
    s, l = sorted((a, b), key=len); return difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() >= 0.93 or (len(s) > 25 and len(s.split()) >= 4 and l.startswith(s + ' '))
def first(a):
    x = re.split(r'\s+and\s+', a)[0].strip(); return '' if not x else norm(tex(x if x[0] == '{' else x.split(',')[0] if ',' in x else x.split()[-1]))
def near(title, other):
    """a preprint of the same first author whose title was changed a little for the final version"""
    if sorted(set(re.findall(r'\d+', title))) != sorted(set(re.findall(r'\d+', other))): return False            # Qwen3.5 is not Qwen3.8
    p, q = [norm(x.split(':')[0]) if ':' in x else '' for x in (title, other)]
    if p and q and p != q: return False
    a, b = [[w for w in norm(x).split() if len(w) > 2] for x in (title, other)]; n = min(len(set(a)), len(set(b))); s, l = sorted((norm(title), norm(other)), key=len)
    return n >= 5 and len(set(a) & set(b)) >= 0.8 * n or n >= 2 and l.startswith(s + ' ')
def mark(f): return norm(tex(f.get('title', '')))
def fname(k): return re.sub(r'[^A-Za-z0-9_-]+', '-', k)[:60].strip('-') + '-' + hashlib.sha1(k.encode()).hexdigest()[:6] + '.json'
# ---- PDF
def pdf_pages(p):
    if shutil.which('pdftotext'): t = subprocess.run(['pdftotext', '-enc', 'UTF-8', str(p), '-'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=180).stdout.decode('utf8', 'replace').split('\f')
    else:
        try:
            import fitz; t = [q.get_text() for q in fitz.open(p)]
        except ImportError:
            from pypdf import PdfReader; t = [q.extract_text() or '' for q in PdfReader(p).pages]
    out = []
    for x in t:
        x = re.sub(r'(?<=[a-z])-\n(?=[a-z])', '', ''.join(c for c in x if c in '\n\t' or c >= ' ' and not '\ud800' <= c <= '\udfff')); x = re.sub(r'[ \t]+', ' ', x); x = re.sub(r'(?<![\n.:?!])\n(?!\n)', ' ', x); out.append(re.sub(r'\n{3,}', '\n\n', x).strip())
    while out and not out[-1]: out.pop()
    return out if sum(map(len, out)) > 3000 else None
def readable():
    if shutil.which('pdftotext'): return True
    for m in ('fitz', 'pypdf'):
        try: __import__(m); return True
        except ImportError: pass
    return False
def titled(pg, f):
    """the title stands on the first two pages; or nearly all its words stand together there, and the first author's name too"""
    t, who = mark(f), first(f.get('author', '')); T = norm(' '.join(pg[:2])).split(); a = ''.join(T)
    if t and len(t) > 12 and t.replace(' ', '') in a: return True
    w = [x for x in t.split() if len(x) > 2]; n = 2 * len(t.split()) + 6
    return len(w) > 1 and bool(who) and who.replace(' ', '') in a and any(sum(x in T[i:i + n] for x in w) >= 0.85 * len(w) for i in range(0, max(1, len(T) - 5), 5))
def fetch_pdf(url, key):
    c = CACHE / (hashlib.sha1(url.encode()).hexdigest()[:16] + '.pdf')
    if not c.exists():
        b = get(url)
        if not b or b[:1024].find(b'%PDF') < 0: return None
        t = c.with_suffix('.%d.tmp' % threading.get_ident()); t.write_bytes(b); t.replace(c)
    try: return pdf_pages(c)
    except Exception as e: print('! %s: the PDF cannot be read (%s)' % (key, type(e).__name__)); return None
# ---- services
NS = {'a': 'http://www.w3.org/2005/Atom'}
def arxiv(q):
    r = get('https://export.arxiv.org/api/query?' + q); out = []
    for e in ET.fromstring(r).findall('a:entry', NS) if r else []:
        t = lambda k: re.sub(r'\s+', ' ', e.findtext('a:' + k, '', NS)).strip(); i = re.sub(r'v\d+$', '', t('id').split('/abs/')[-1])
        if t('title') and t('title') != 'Error': out.append((i, t('title'), t('summary'), norm(e.findtext('a:author/a:name', '', NS))))
    return out
AX = re.compile(r'(?:arxiv\.org/(?:abs|pdf|html)/|arxiv[.:]\s*|arXiv preprint arXiv:)((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?/\d{7}))', re.I)
def arxiv_id(f):
    if 'arxiv' in (f.get('archiveprefix', '') + f.get('eprinttype', '')).lower() or re.fullmatch(r'\d{4}\.\d{4,5}(v\d+)?', f.get('eprint', '')):
        m = re.match(r'(?:arxiv:)?(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?/\d{7})', f.get('eprint', ''), re.I)
        if m: return m[1]
    m = AX.search(' '.join(f.get(k, '') for k in ('journal', 'url', 'doi', 'note', 'howpublished', 'eprint', 'volume'))); return m[1] if m else None
def openalex(title, doi=None):
    """by DOI, which is free, or by title, of which it allows about a hundred a day"""
    S = 'select=title,abstract_inverted_index,best_oa_location,locations'
    if doi: r = get('https://api.openalex.org/works/doi:%s?%s' % (urllib.parse.quote(doi), S)); L = [json.loads(r)] if r else []
    else: r = get('https://api.openalex.org/works?per-page=5&%s&filter=title.search:%s' % (S, urllib.parse.quote(re.sub(r'[^\w\s-]', ' ', title)))); L = json.loads(r)['results'] if r else []
    ab, urls, ax = '', [], None
    for m in L:
        if not same(m.get('title') or '', title): continue
        i = m.get('abstract_inverted_index')
        if i and not ab: ab = ' '.join(w for _, w in sorted((p, w) for w, ps in i.items() for p in ps))
        for l in [m.get('best_oa_location') or {}] + (m.get('locations') or []):
            g = AX.search(' '.join(filter(None, (l.get('pdf_url'), l.get('landing_page_url'))))); ax = ax or (g and g[1])
            if l.get('is_oa') and l.get('pdf_url'): urls.append(l['pdf_url'])
    return ab, urls, ax
def semantic(doi):
    r = get('https://api.semanticscholar.org/graph/v1/paper/DOI:%s?fields=abstract,openAccessPdf,externalIds' % urllib.parse.quote(doi)); m = json.loads(r) if r else {}; u = (m.get('openAccessPdf') or {}).get('url')
    return m.get('abstract') or '', [u] if u else [], (m.get('externalIds') or {}).get('ArXiv')
def europepmc(doi):
    """(abstract, pages) from Europe PMC, for medicine, biology and psychology"""
    r = get('https://www.ebi.ac.uk/europepmc/webservices/rest/search?resultType=core&format=json&query=' + urllib.parse.quote('DOI:"%s"' % doi)); L = json.loads(r)['resultList']['result'] if r else []
    if not L: return '', None
    x = get('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=' + L[0]['pmcid'][3:]) if L[0].get('pmcid') else None; pg = None
    if x and (b := re.search(r'<body\b.*?</body>', x.decode('utf8', 'replace'), re.S)): pg = chunks(plain(b[0]))
    return L[0].get('abstractText') or '', pg
def plain(h):
    """the words of a web page"""
    h = re.sub(r'(?is)<(script|style|noscript|svg|nav|footer|header|template|annotation)\b.*?</\1>|<!--.*?-->', ' ', h); h = re.sub(r'(?i)</?(p|div|h\d|li|tr|br|sec|title|section|table|pre)\b[^>]*>', '\n', h); h = html.unescape(re.sub(r'<[^>]+>', ' ', h)); return re.sub(r'\s*\n\s*', '\n', re.sub(r'[ \t\xa0]+', ' ', h)).strip()
def chunks(t, n=5000):
    out = ['']
    for l in t.split('\n'):
        if len(out[-1]) + len(l) > n and out[-1]: out.append('')
        out[-1] += l + '\n'
    return out if len(t) > 1500 else None
def look(k, f, meta, own, full):
    title = tex(f.get('title', '')); ax = arxiv_id(f); doi = re.sub(r'^(https?://(dx\.)?doi\.org/|doi:)\s*', '', f.get('doi', '')); url = f.get('url', ''); down = []; src = []; ab = tex(f.get('abstract', ''))
    if ax and ax in meta and not same(meta[ax][0], title) and not near(title, meta[ax][0]): print('! %s: arXiv %s is "%s"' % (k, ax, meta[ax][0])); ax = None
    if (g := re.match(r'10\.18653/(?:v1/)?(.+)|10\.3115/(?:v1/)?([A-Z]\d\d-\d{4})', doi)): src.append('https://aclanthology.org/%s.pdf' % (g[1] or g[2]))
    if (g := re.search(r'aclanthology\.org/([\w.-]+?)/?(?:\.pdf)?$', url)): src.append('https://aclanthology.org/%s.pdf' % g[1])
    if (g := re.search(r'openreview\.net/(?:forum|pdf)\?id=([\w-]+)', url)): src.append('https://openreview.net/pdf?id=' + g[1])
    if re.match(r'https?://\S+\.pdf$', url): src.append(url)
    web = next(iter(re.findall(r'https?://[^\s{}\\]+', ' '.join(f.get(x, '') for x in ('url', 'howpublished', 'note')))), '')
    web = '' if doi or AX.search(web) else web
    ab = ab or (meta[ax][1] if ax and ax in meta else ''); more = []
    def oa(service, *q):
        nonlocal ab, more, ax
        try: a, u, x = service(*q); ab = ab or a; more += u; ax = ax or x
        except (Down, ValueError, KeyError) as e: down.append(str(e))
    if doi and (not ab or not (ax or src)): oa(openalex, title, doi)
    if doi and (not ab or not (ax or src or more)): oa(semantic, doi)
    if not ax and title:
        try:
            W = re.sub(r'[^\w\s-]', ' ', title).split()
            for q in ('ti:"%s"' % ' '.join(W), ' AND '.join('ti:' + w for w in [w for w in W if len(w) > 3 and w.isalnum()][:7])):
                m = next((x for x in arxiv('max_results=5&search_query=' + urllib.parse.quote(q)) if same(x[1], title)), None) if q else None
                if m: break
            who = first(f.get('author', '')); two = [w for w in W if len(w) > 3 and w.isalnum()][:8]
            if not m and who and two and not web: m = next((x for x in arxiv('max_results=20&search_query=' + urllib.parse.quote('au:"%s" AND (%s)' % (who, ' OR '.join('ti:' + w for w in two)))) if near(title, x[1]) and x[3].endswith(who)), None)
            if m: ax = m[0]; meta[ax] = m[1:]; ab = ab or m[2]
        except (Down, ET.ParseError) as e: down.append(str(e))
    if ax and ax not in meta:
        try: meta.update({x[0]: x[1:] for x in arxiv('id_list=' + ax)}); ab = ab or meta.get(ax, ('', ''))[1]
        except (Down, ET.ParseError) as e: down.append(str(e))
    if ax: src.append('https://arxiv.org/pdf/' + ax)
    if title and not ab and not src and not more: oa(openalex, title)
    pg = None; used = ''
    for p, t in own:
        if titled(t, f): pg, used = t, 'file: ' + p.name; break
    for s in dict.fromkeys(src + more) if full and not pg else ():
        try: t = fetch_pdf(s, k)
        except Down as e: down.append(str(e)); continue
        if t and (titled(t, f) or s.endswith('/' + str(ax)) and ax in meta and (same(meta[ax][0], title) or near(title, meta[ax][0]))): pg, used = t, s; break
        if t: print('! %s: another work at %s' % (k, s))
    if doi and not (pg and ab):
        try: a, t = europepmc(doi); ab = ab or a; pg, used = (pg, used) if pg or not t else (t, 'https://doi.org/' + doi)
        except (Down, ValueError, KeyError) as e: down.append(str(e))
    if not pg and not ab and web:                  # software, model pages, blog posts: the page itself
        try: h = plain((get(web, 5_000_000) or b'').decode('utf8', 'replace')); T = chunks(h); w = [x for x in mark(f).split() if len(x) > 2]; pg, used = (T, web) if T and sum(x in norm(h) for x in w) >= 0.8 * len(w) else (None, '')
        except Down as e: down.append(str(e))
    url = web or url; page = 'https://arxiv.org/abs/' + ax if used.startswith('https://arxiv.org') else re.sub(r'\.pdf$', '/', used) if 'aclanthology' in used else used if used.startswith('https://') else 'https://doi.org/' + doi if doi else 'https://arxiv.org/abs/' + ax if ax else url if url.startswith('https://') else ''
    return dict(t=title, m=mark(f), a=re.sub(r'^abstract[.:\s]+', '', html.unescape(re.sub(r'<[^>]+>', ' ', ab)), flags=re.I).strip()[:6000], u=page, s=used if used.startswith('file') else '', v=meta[ax][0] if used.startswith('https://arxiv.org') and ax in meta and not same(meta[ax][0], title) else ''), pg, sorted(set(down))
def main():
    if '--wait' in sys.argv:                                              # again and again, until no service is left that did not answer
        rest = [x for x in sys.argv if x != '--wait']; end = time.time() + 26 * 3600
        while subprocess.run([sys.executable] + rest).returncode == 3 and time.time() < end:
            print('waiting an hour for the services that did not answer', flush=True); time.sleep(3600)
            if '--again' in rest: i = rest.index('--again'); j = next((n for n in range(i + 1, len(rest)) if rest[n].startswith('--')), len(rest)); del rest[i:j]      # from here on only what is still missing
        return
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('site', type=Path); a.add_argument('--tex', type=Path, nargs='+'); a.add_argument('--bib', type=Path, nargs='+', required=True); a.add_argument('--pdfs', type=Path); a.add_argument('--again', nargs='*', default=[]); a.add_argument('--all', action='store_true'); o = a.parse_args()
    if not o.tex and not o.all: a.error('--tex main.tex is needed to see what is cited (or --all)')
    F = {}
    for b in o.bib: F = {**entries(b.read_text('utf8', 'replace')), **F}
    cited = {k.strip() for p in o.tex or () for m in re.finditer(r'\\[a-zA-Z]*cite[a-zA-Z]*\*?\s*(?:\[[^\]]*\]\s*)*\{([^{}]*)\}', re.sub(r'(?m)(?<!\\)%.*', '', p.read_text('utf8', 'replace'))) for k in m[1].split(',')}
    K = list(F) if o.all or '*' in cited else [k for k in F if k in cited]; full = readable(); D = o.site / 'refs'; D.mkdir(parents=True, exist_ok=True); CACHE.mkdir(parents=True, exist_ok=True); I = D / 'index.json'; old = json.loads(I.read_text('utf8')) if I.exists() else {}
    if not full: print('! no PDF reader found, so only abstracts: install poppler (pdftotext) or "pip install pypdf", then run this again')
    for k in sorted(cited - set(F) - {'*', ''}): print('! %s is cited but not in the .bib file' % k)
    own = []
    for p in sorted(o.pdfs.rglob('*.pdf')) if o.pdfs and full else ():
        try: t = pdf_pages(p)
        except Exception: t = None
        if t: own.append((p, t))
        else: print('! no text in %s' % p.name)
    keep = {k: old[k] for k in K if k in old and old[k]['m'] == mark(F[k]) and k not in o.again and not old[k].get('down') and (old[k].get('f') or not own) and not (full and old[k].get('nopdf'))}; todo = [k for k in K if k not in keep]; meta = {}; ids = [i for k in todo if (i := arxiv_id(F[k]))]
    try:
        for n in range(0, len(ids), 50): meta.update({x[0]: x[1:] for x in arxiv('max_results=50&id_list=' + ','.join(ids[n:n + 50]))})
    except (Down, ET.ParseError): print('! arXiv does not answer; run this again later')
    def one(k):
        r, pg, down = look(k, F[k], meta, own, full); r['down'] = bool(down and not pg); o_ = old.get(k) or {}
        if r['down'] and o_.get('m') == r['m'] and not o_.get('v'): return k, {**r, **{x: o_[x] for x in ('a', 'f', 'n', 's') if o_.get(x)}}, down      # nothing that was found before gets lost
        if pg: r['f'], r['n'] = fname(k), len(pg); (D / r['f']).write_text(json.dumps(pg, ensure_ascii=False), 'utf8')
        if not full: r['nopdf'] = True
        return k, r, down
    new = dict(keep); save = lambda: I.write_text(json.dumps({k: new[k] for k in K if k in new}, ensure_ascii=False), 'utf8')
    with ThreadPoolExecutor(8) as ex:
        for k, r, down in (q.result() for q in as_completed([ex.submit(one, k) for k in todo])): new[k] = r; r.get('v') and print('~ %s: check that "%s" is the same work as "%s"' % (k, r['v'], r['t'])); print('%-12s %s %s%s' % ('full %3d p.' % r['n'] if r.get('f') else 'abstract' if r['a'] else 'nothing', k, r['s'] or r['u'], ' (no answer: %s)' % ', '.join(down) if r['down'] else ''), flush=True); save()
    save(); live = {r.get('f') for r in new.values()}
    for p in D.glob('*.json'):
        if p != I and p.name not in live: p.unlink(); print('removed refs/' + p.name)
    n = sum('f' in r for r in new.values()); b = sum(not r.get('f') and bool(r['a']) for r in new.values()); print('%d works: %d with full text, %d with the abstract only, %d with nothing; %.1f MB in %s' % (len(K), n, b, len(K) - n - b, sum(p.stat().st_size for p in D.glob('*.json')) / 1e6, D)); lost = [k for k in K if new[k].get('down')]
    if lost: print('! some services did not answer; run this again later (or with --wait) for: ' + ' '.join(lost)); sys.exit(3)
if __name__ == '__main__': main()
