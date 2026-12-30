#!/usr/bin/env python3
"""Compare every entry of a .bib file with public records, to find references that were invented (by a language model, say) or that carry wrong details. Works for any paper. Python 3.8+, standard library.

  refcheck.py references.bib [more.bib] [--tex main.tex] [--out refcheck.json] [--again [KEY ..]]     --tex: only the cited entries
  refcheck.py references.bib --page OUT/site      also writes OUT/site/checks.json, which the page shows in its Checks window
  refcheck.py --get-dblp       DBLP's own file (1.1 GB, about 4 GB on disk once indexed) for looking computer science papers up on this machine

A verdict for each entry (s), the fields that differ (d), the record it was compared with (url, src):
  ok     a record with this title and these authors
  diff   the work exists; the named details differ (year, venue, a missing or an added author, a word of the title, a wrong DOI)
  bad    the title exists, but these are not its authors: typical of an invented reference
  none   no record has this title. sure = True: the places that list everything of the named venue were searched, so it was probably invented; sure = False: a book, a report, a web page or an old work that may just not be indexed
  error  a service did not answer, so nothing can be said
Every verdict is a lead for a person to look at, never a proof.

How it decides (ideas shared with RefChecker, Hallucinator, hallucite and citegate; no code of theirs):
- the title decides first. Letters must agree; a subtitle may be missing on one side; a spelling slip is forgiven, another word is not.
- authors are compared as names, not as surnames: "Weizhu Liu" is not "Xiaodong Liu". A cited author counts as added only if no record of the work lists that name, since single databases drop or garble names.
- a DOI or arXiv number is looked up on its own: one that belongs to another work is reported even when the work itself is found.
- no record means something only where the searched places are complete, hence `sure`.
Only titles, author names, DOIs, arXiv numbers and web addresses of the references are sent, never the paper."""
import argparse, collections, datetime, difflib, gzip, hashlib, html, http.client, json, os, re, sqlite3, sys, threading, time, unicodedata, urllib.error, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
VERSION = 2                                                              # a new number asks every entry again
HOME = Path(os.environ.get('REFCHECK_HOME') or Path(os.environ.get('XDG_CACHE_HOME') or Path.home() / '.cache') / 'paper-editor-refs'); HTTP = os.environ.get('REFCHECK_HTTP')      # HTTP: a folder that keeps the answers, for tests
GAP = {'export.arxiv.org': 3.0, 'api.crossref.org': 0.3, 'api.crossref.org/works?': 1.05, 'api.semanticscholar.org': 1.2, 'openlibrary.org': 0.5}; lock, last, gone, mk = {}, {}, collections.Counter(), threading.Lock()
class Down(Exception): pass
def ask(url, most, wait):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; reference-checker/2.0)'}), timeout=wait) as r: return 200, r.read(most).decode('utf8', 'replace')
    except urllib.error.HTTPError as e: return e.code, ''
    except (OSError, ValueError, http.client.HTTPException): return 0, ''
def get(url, tries=3, most=6_000_000, wait=25):
    """the text of an address; None when there is no such page; Down when the service does not answer"""
    h = urllib.parse.urlparse(url).netloc; h += '/works?' if h == 'api.crossref.org' and '/works?' in url else ''; c = Path(HTTP) / hashlib.sha1(url.encode()).hexdigest() if HTTP else None
    if c and c.exists(): t = c.read_text('utf8'); return None if t == '\0none' else t
    def keep(t):
        if c: c.parent.mkdir(parents=True, exist_ok=True); c.write_text('\0none' if t is None else t, 'utf8')
        return t
    with mk: l = lock.setdefault(h, threading.Lock())
    for n in range(tries):
        if gone[h] > 4: break                                             # a service that keeps failing is not waited for again
        with l:
            time.sleep(max(0, last.get(h, 0) + GAP.get(h, 0.15) - time.time())); last[h] = time.time()
            if '?' in h: code, t = ask(url, most, wait)                   # Crossref answers one search at a time, one a second
        if '?' not in h: code, t = ask(url, most, wait)
        if code == 200:
            with mk: gone[h] = max(0, gone[h] - 1)
            return keep(t)
        if code in (400, 404, 410): return keep(None)
        if code in (401, 403, 406, 418, 451): raise Down(h)
        if code == 429 and h == 'api.openalex.org': gone[h] = 9; break    # its limit for today
        if code == 429 and h == 'api.semanticscholar.org' and n: break    # shared by everybody: rarely free
        time.sleep(2 * (n + 1) + 3 * (code == 429))
    with mk: gone[h] += 1
    raise Down(h)
# ---- text
def tex(s):
    s = re.sub(r'\\(?:url|href)\s*\{[^{}]*\}', ' ', s); s = re.sub(r"\\([lLoOij]|ss|ae|AE|oe|OE|aa|AA)(?![a-zA-Z])\s*(?:\{\})?", lambda m: {'l': 'ł', 'L': 'Ł', 'o': 'ø', 'O': 'Ø', 'i': 'i', 'j': 'j', 'ss': 'ß', 'ae': 'æ', 'AE': 'Æ', 'oe': 'œ', 'OE': 'Œ', 'aa': 'å', 'AA': 'Å'}[m[1]], s)
    s = re.sub(r"\\(?:[`'^\"~=.]|[uvHckrdb](?![a-zA-Z]))\s*\{?\s*([a-zA-Z])\s*\}?", r'\1', s); s = re.sub(r'\\(?:text\w*|emph|mathrm|mathbf|mathcal|it|bf|sc|em)\b\s*', '', s); s = re.sub(r'\\([&%_#$])', r'\1', s); s = re.sub(r'\\[a-zA-Z]+\s*', ' ', s)
    return re.sub(r'\s+', ' ', s.replace('~', ' ').replace('$', '').replace('{', '').replace('}', '')).strip()
FOLD = str.maketrans({'ø': 'o', 'ß': 'ss', 'ł': 'l', 'æ': 'ae', 'œ': 'oe', 'đ': 'd', 'ð': 'd', 'þ': 'th', 'ı': 'i', '&': ' and '})
def fold(s): return ''.join(c for c in unicodedata.normalize('NFKD', html.unescape(html.unescape(re.sub(r'<[^>]+>', '', s))).lower().translate(FOLD)) if not unicodedata.combining(c))
def norm(s): return re.sub(r'[^a-z0-9]+', ' ', re.sub(r"['’`]", '', fold(s))).strip()
def edits(a, b, most=2):
    """edit distance, a swap of neighbours counted once; most + 1 when it is larger than `most`"""
    if abs(len(a) - len(b)) > most: return most + 1
    p2, p = None, list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y), p2[j - 2] + 1 if p2 and j > 1 and i > 1 and x == b[j - 2] and a[i - 2] == y else 99))
        p2, p = p, q
        if min(p) > most: return most + 1
    return p[-1]
SMALL = set('a an the of for in on with and to from by at as is are via using towards toward into its their'.split())
def bare(t): return re.sub(r'^(position( paper)?|poster|demo|abstract|extended abstract|invited( talk| paper)?|short paper)\s*:\s*', '', re.sub(r'\s*[\[(](?:extended abstract|full version|extended version|preprint|poster|demo|abstract|\w+ ed(?:ition|\.)?|version [\d.]+|v?\d+\.\d+|[^()\[\]]+ version)[\])]\s*$', '', t.strip(), flags=re.I), flags=re.I)
def heads(t): return [norm(t[:m.start()]) for m in re.finditer(r'\s*(?::|\?|!|\.\s|\s[-–—]+\s|—|---?)\s*', t) if m.start() > 2]
def title(a, b):
    """how two titles relate: same; slip (spelling, an article, a plural); sub (one has a subtitle more); near (other words: another work, or a new title of the same one); '' """
    a, b = bare(a), bare(b); x, y = norm(a), norm(b)
    if not x or not y: return ''
    X, Y = x.replace(' ', ''), y.replace(' ', '')
    if X == Y: return 'same'
    s, l = sorted((x, y), key=len)
    if s in heads(a if s == y else b): return 'sub'
    if len(s) > 25 and len(s.split()) >= 4 and l.startswith(s + ' '): return 'sub'
    r = difflib.SequenceMatcher(None, X, Y, autojunk=False).ratio()
    if r < 0.6: return ''
    p, q = x.split(), y.split(); bad = 0
    for op, i, j, k, m in difflib.SequenceMatcher(None, p, q, autojunk=False).get_opcodes():
        if op == 'equal': continue
        u, v = ''.join(p[i:j]), ''.join(q[k:m]); cu, cv = [[w for w in z if w not in SMALL] for z in (p[i:j], q[k:m])]
        if u == v or not cu and not cv: continue
        if re.sub(r'\D', '', u) == re.sub(r'\D', '', v) and min(len(u), len(v)) >= 4 and edits(u, v, 2) <= (2 if min(len(u), len(v)) >= 8 else 1): continue
        bad += max(len(cu), len(cv))
    if not bad and r > 0.85: return 'slip'
    n = min(len([w for w in z if w not in SMALL]) for z in (p, q)); return 'near' if r >= 0.8 or n and bad <= 0.35 * n else ''
# ---- names
ORG = re.compile(r'\b(team|project|projects|workshop|consortium|group|inc|corp|corporation|company|foundation|institute|university|laborator\w+|labs?|research|commission|committee|association|organi[sz]ation|society|agency|ministry|department|council|collaboration|community|contributors|developers|center|centre|openai|anthropic|deepmind|google|meta|microsoft|nvidia|mistral|deepseek|qwen|ai|llm|gmbh|ltd|editors?|staff|union|nations|bank|office|bureau|network|initiative|alliance)\b')
FAKE = re.compile(r'\b(john|jane) (doe|smith)\b|\b(first ?name|last ?name|author ?(one|two|three|name|[a-c1-9])|another ?author|some ?one|anonymous author)\b|^author \w+$|\bfoo\b')
NICK = [set(x.split()) for x in 'bill william will|bob robert rob|dick richard rick|ted edward theodore ed|jim james|jack john|peggy margaret|betty elizabeth liz beth|tony anthony antonio|alex alexander aleksandr alexandre|kate katherine catherine katie|chuck charles|hank henry|ben benjamin|sasha alexander aleksandr|misha mikhail|kolya nikolai|vova vladimir|lenya leonid|dima dmitry dmitri|zhenya evgeny eugene|yura yuri|gosha george|hal harold|nan nancy|tina christina kristina|nick nikolaos nicholas|kostas konstantinos|yannis ioannis|manolis emmanouil|joe joseph|joey joseph'.split('|')]
def people(a):
    """[(family words, given words)] of a BibTeX author field, and whether it ends with "and others"."""
    a = re.sub(r',?\s*\bet\.? al\b\.?', ' and others', a); out = []; more = False; L = [x.strip() for x in re.split(r'\s+(?:and|AND|&)\s+|;\s*', a.strip()) if x.strip()]
    if len(L) == 1 and L[0].count(',') > 1 and L[0][0] != '{' or len(L) == 2 and L[0].count(',') > 1: L = [x.strip() for x in ', '.join(L).split(',') if x.strip()]      # "A. One, B. Two, C. Three"
    for x in L:
        if re.fullmatch(r'\{?(others|etc)\.?\}?', x, re.I): more = True; continue
        if x[0] == '{' and x[-1] == '}' and '{' not in x[1:-1]: out.append((norm(tex(x)).split(), None)); continue
        t = tex(x); p = [z.strip() for z in t.split(',')]
        if len(p) > 1 and re.fullmatch(r'(jr|sr|i{2,3}|iv)\.?', p[-1].lower()): p.pop()
        if len(p) > 1 and p[1]: f, g = p[0], p[-1]
        else:
            w = [z for z in p[0].split() if not re.fullmatch(r'\d{4}|jr\.?|sr\.?|i{2,3}|iv', z.lower())] or p[0].split(); i = next((i for i in range(1, len(w)) if re.match(r'(van|von|der|den|de|del|della|di|da|dos|du|la|le|el|al|bin|ibn|ter|ten)$', w[i], re.I)), len(w) - 1); i = min(i, len(w) - 1)
            if len(w) > 1 and re.fullmatch(r'[A-Z]{1,3}', w[-1]) and len(w[0]) > 2: f, g = ' '.join(w[:-1]), w[-1]      # "Wohlin C"
            else: f, g = ' '.join(w[i:]), ' '.join(w[:i])
        g = re.sub(r'\b([A-Z])([A-Z])([A-Z])?\b', lambda m: ' '.join(filter(None, m.groups())), g); f = norm(f.replace('-', ' ')).split(); g = norm(g.replace('-', ' ').replace('.', ' ')).split()
        if f or g: out.append((f, g))
    return out, more
def org(p): return p[1] is None or not p[1] or bool(ORG.search(' '.join(p[0] + p[1])))
def close(a, b): return a == b or min(len(a), len(b)) >= 5 and edits(a, b, 1) <= 1 or re.sub('ae|oe|ue', lambda m: m[0][0], a) == re.sub('ae|oe|ue', lambda m: m[0][0], b)
def given(g, h):
    """1 = these given names can be one person's, 0 = they cannot"""
    if not g or not h: return 1
    if any(x[0] == y[0] for x in g for y in h if len(x) == 1 or len(y) == 1 or close(x, y) or len(x) > 1 and len(y) > 1 and (x.startswith(y[:3]) or y.startswith(x[:3]))): return 1
    if ''.join(g) == ''.join(h) or ''.join(sorted(g)) == ''.join(sorted(h)): return 1
    return int(any({x, y} <= n for n in NICK for x in g for y in h))
def person(c, r):
    """2 = the same person, 1 = only the family name agrees, 0 = nobody alike"""
    (cf, cg), (rf, rg) = [(p[0], p[1] or []) for p in (c, r)]; A, B = cf + cg, rf + rg
    if sorted(A) == sorted(B) or ''.join(sorted(''.join(A))) == ''.join(sorted(''.join(B))) and len(''.join(A)) > 5: return 2
    fam = lambda f, W: bool(f) and (all(any(close(x, w) for w in W) for x in f if len(x) > 1 and x not in ('van', 'von', 'der', 'den', 'de', 'del', 'di', 'da', 'dos', 'la', 'le', 'el', 'al')) or close(''.join(f), ''.join(W)))
    if fam(cf, rf) or fam(rf, cf) or cf and rf and close(cf[-1], rf[-1]) and len(cf[-1]) > 2: return 2 if given(cg, rg) else 1
    if len(cf) and len(rg) and fam(cf, rg) and (not cg or not rf or any(x[0] == y[0] and (len(x) == 1 or len(y) == 1 or close(x, y)) for x in cg for y in rf)): return 2     # family and given name swapped
    if len(cf) > 1 and rf and cf[-1] in B and given(cg + cf[:-1], rg): return 2
    if len(rf) > 1 and cf and rf[-1] in A and given(cg, rg + rf[:-1]): return 2
    return 2 if len(set(w for w in A if len(w) > 2) & set(w for w in B if len(w) > 2)) >= 2 else 0
def show(p): return ' '.join(w.capitalize() for w in (p[1] or []) + p[0])
# ---- records: dict(title, alt [other titles], who [people], years {..}, venue, url, src, whole = lists every author)
def rec(title, who, years, url, src, venue='', alt=(), whole=True, more=False): return dict(title=title or '', alt=[x for x in alt if x], who=who, years={str(y) for y in years if y}, venue=venue or '', url=(url or '').replace('http://', 'https://'), src=src, whole=whole and not more)
def names(l): return [p for x in l if x for p in people(re.sub(r'\s+(and|&)\s+', ' ', x))[0]]
ANTH = {}
def anthology():
    """the ACL Anthology's own file, fetched again when it is older than 30 days"""
    p = HOME / 'anthology.bib.gz'
    if not p.exists() or time.time() - p.stat().st_mtime > 30 * 86400:
        try:
            with urllib.request.urlopen('https://aclanthology.org/anthology.bib.gz', timeout=60) as r: b = r.read()
            gzip.decompress(b); p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(b)
        except (OSError, EOFError): pass
    if not ANTH and p.exists():
        for e in re.split(r'\n(?=@)', gzip.open(p, 'rt', encoding='utf8').read()):
            g = lambda k: re.sub(r'\s+', ' ', m[1]) if (m := re.search(r'^\s*' + k + r'\s*=\s*"(.*?)",?$', e, re.M | re.S)) else ''
            if g('title'): ANTH.setdefault(norm(tex(g('title'))), []).append((tex(g('title')), g('author'), g('year'), g('booktitle') or g('journal'), g('url')))
    return ANTH
loc = threading.local()
def dblp():
    p = HOME / 'dblp.db'
    if not p.exists(): return None
    if not getattr(loc, 'd', None): loc.d = sqlite3.connect('file:%s?mode=ro' % p, uri=True)
    return loc.d
def local(t):
    """records of the ACL Anthology and of DBLP, both kept on this machine"""
    out = []; n = norm(t)
    for x in ANTH.get(n, []): w, m = people(x[1]); out.append(rec(x[0], w, [x[2]], x[4], 'ACL Anthology', tex(x[3]), more=m))
    d = dblp()
    if d:
        dk = re.sub(r'[^a-z0-9]+', ' ', fold(t)).strip(); R = d.execute('select title,authors,year,venue,url,key from rec where n in (?,?,?) limit 40', (dk, n, norm(bare(t)))).fetchall()
        if not R:
            W = sorted({w for w in dk.split() if w not in SMALL and len(w) > 2}, key=lambda w: -len(w))[:7]
            for q in ([W, W[:4], W[1:5]] if len(W) > 4 else [W] if len(W) > 1 else []):
                R = d.execute('select r.title,r.authors,r.year,r.venue,r.url,r.key from fts f join rec r on r.id=f.rowid where fts match ? limit 60', (' '.join('"%s"' % w for w in q),)).fetchall(); R = [r for r in R if title(t, r[0])]
                if R: break
        for r in R: out.append(rec(html.unescape(r[0]), names(r[1].split('|')), [r[2]], r[4] or 'https://dblp.org/rec/' + r[5], 'DBLP', 'arXiv' if r[3] == 'CoRR' else r[3], whole=False))
    return out
def rec_cr(m):
    y = {m[k]['date-parts'][0][0] for k in ('issued', 'published', 'published-print', 'published-online', 'posted') if (m.get(k) or {}).get('date-parts', [[None]])[0][0]} | {v['date-parts'][0][0] for v in (m.get('journal-issue') or {}).values() if isinstance(v, dict) and v.get('date-parts', [[None]])[0][0]}
    t, u = (m.get('title') or [''])[0], (m.get('subtitle') or [''])[0]; r = rec(t + ': ' + u if u else t, [(norm(a.get('family', '')).split(), norm(a.get('given', '').replace('.', ' ').replace('-', ' ')).split()) if a.get('family') else (norm(a.get('name', '')).split(), None) for a in m.get('author') or m.get('editor') or []], y, m.get('URL'), 'Crossref', (m.get('container-title') or m.get('institution') and [m['institution'][0].get('name')] or [''])[0], [t] + (m.get('original-title') or []))
    r['type'] = m.get('type', ''); r['retracted'] = any(x.get('type') in ('retraction', 'removal', 'withdrawal') for x in m.get('updated-by') or []); return r
def crossref(doi): r = get('https://api.crossref.org/works/' + urllib.parse.quote(doi)); return rec_cr(json.loads(r)['message']) if r else None
def datacite(doi):
    r = get('https://api.datacite.org/dois/' + urllib.parse.quote(doi))
    if not r: return None
    a = json.loads(r)['data']['attributes']; T = [x['title'] for x in a['titles']]; return rec(T[0], [(norm(c['familyName']).split(), norm(c.get('givenName') or '').split()) if c.get('familyName') else (people(c['name'])[0] or [([], [])])[0] for c in a['creators']], [a['publicationYear']] + [d.get('date', '')[:4] for d in a.get('dates') or []], 'https://doi.org/' + doi, 'DataCite', a.get('publisher') if isinstance(a.get('publisher'), str) else '', T[1:])
def handle(doi): r = get('https://doi.org/api/handles/' + urllib.parse.quote(doi)); return bool(r) and json.loads(r).get('responseCode') == 1
def arxiv(q):
    r = get('https://export.arxiv.org/api/query?' + q); N = {'a': 'http://www.w3.org/2005/Atom', 'x': 'http://arxiv.org/schemas/atom'}; out = []
    for e in ET.fromstring(r).findall('a:entry', N) if r else []:
        t = lambda k: re.sub(r'\s+', ' ', e.findtext('a:' + k, '', N)).strip()
        if t('title') and t('title') != 'Error': x = rec(t('title'), names([a.findtext('a:name', '', N) for a in e.findall('a:author', N)]), [t('published')[:4], t('updated')[:4]], t('id'), 'arXiv', 'arXiv'); x['id'] = re.sub(r'v\d+$', '', t('id').split('/abs/')[-1]); out.append(x)
    return out
def words(t): return re.sub(r'\s+', ' ', re.sub(r'[^\w\s]', ' ', t)).strip()
def s_crossref(t, who): r = get('https://api.crossref.org/works?rows=8&query.bibliographic=%s%s' % (urllib.parse.quote(t[:300]), '&query.author=' + urllib.parse.quote(who) if who else '')); return [rec_cr(m) for m in json.loads(r)['message']['items']] if r else []
def s_journal(t, who, where, year):
    """short titles drown among longer ones: ask again within the journal and the years around"""
    y = int(year); r = get('https://api.crossref.org/works?rows=8&filter=from-pub-date:%d,until-pub-date:%d&query.bibliographic=%s&query.container-title=%s' % (y - 1, y + 1, urllib.parse.quote(t[:300]), urllib.parse.quote(where[:150]))); return [rec_cr(m) for m in json.loads(r)['message']['items']] if r else []
def s_arxiv(t, who): return arxiv('max_results=5&search_query=' + urllib.parse.quote('ti:"%s"' % words(t)))
def s_openalex(t, who):
    r = get('https://api.openalex.org/works?per-page=8&select=id,doi,title,publication_year,authorships,primary_location,is_retracted&filter=title.search:' + urllib.parse.quote(words(t))); out = []
    for m in json.loads(r)['results'] if r else []: x = rec(m.get('title'), names([a['author'].get('display_name') for a in m['authorships']]), [m.get('publication_year')], m.get('doi') or m['id'], 'OpenAlex', ((m.get('primary_location') or {}).get('source') or {}).get('display_name'), whole=False); x['retracted'] = bool(m.get('is_retracted')); out.append(x)
    return out
def s_semantic(t, who):
    r = get('https://api.semanticscholar.org/graph/v1/paper/search/match?fields=title,authors,year,venue,externalIds&query=' + urllib.parse.quote(words(t))); L = json.loads(r).get('data') or [] if r else []
    return [rec(m.get('title'), names([a['name'] for a in m['authors']]), [m.get('year')], 'https://www.semanticscholar.org/paper/' + m['paperId'], 'Semantic Scholar', m.get('venue'), whole=False) for m in L]
def s_pmc(t, who):
    r = get('https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&pageSize=5&query=' + urllib.parse.quote('TITLE:"%s"' % words(t))); return [rec(m.get('title', '').rstrip('.'), names((m.get('authorString') or '').rstrip('.').split(', ')), [m.get('pubYear')], 'https://doi.org/' + m['doi'] if m.get('doi') else 'https://europepmc.org/article/%s/%s' % (m['source'], m['id']), 'Europe PMC', m.get('journalTitle'), whole=False) for m in json.loads(r)['resultList']['result']] if r else []
def s_books(t, who):
    r = get('https://openlibrary.org/search.json?limit=5&fields=title,subtitle,author_name,publish_year,key&title=%s%s' % (urllib.parse.quote(words(t.split(':')[0])), '&author=' + urllib.parse.quote(who) if who else '')); return [rec(m['title'] + (': ' + m['subtitle'] if m.get('subtitle') else ''), names(m.get('author_name') or []), m.get('publish_year') or [], 'https://openlibrary.org' + m['key'], 'Open Library', '', [m['title']], whole=False) for m in json.loads(r)['docs']] if r else []
# ---- venues: only those whose papers DBLP or the ACL Anthology list completely
VEN = [(k, re.compile(p, re.I)) for k, p in [('NeurIPS', r'neural information processing|\bneurips\b|\bnips\b'), ('ICLR', r'learning representations|\biclr\b'), ('ICML', r'(international conference|proceedings).{0,20} machine learning(?! and)(?! research)|\bicml\b'), ('NAACL', r'north american chapter|\bnaacl\b'), ('EACL', r'european chapter of the (association|acl)|\beacl\b'), ('AACL', r'asia[- ]pacific chapter|\baacl\b'), ('EMNLP', r'empirical methods in natural|\bemnlp\b'), ('ACL', r'meeting of the association for computational ling|\bacl\b(?!.{0,4}anthology)'), ('COLING', r'conference on computational linguistics|\bcoling\b'), ('CoNLL', r'computational natural language learning|\bconll\b'), ('LREC', r'language resources and evaluation|\blrec\b'), ('TACL', r'transactions of the association for computational|\btacl\b|trans\. assoc\. comput'), ('CVPR', r'computer vision and pattern recognition|\bcvpr\b'), ('ICCV', r'(international conference on|\bconf\.? on) computer vision(?! and)|\biccv\b'), ('ECCV', r'european conference on computer vision|\beccv\b'), ('WACV', r'applications of computer vision|\bwacv\b'), ('AAAI', r'\baaai\b'), ('IJCAI', r'joint conference on artificial intelligence|\bijcai\b'), ('KDD', r'knowledge discovery (and|&) data mining|\bkdd\b'), ('SIGIR', r'\bsigir\b'), ('ICASSP', r'acoustics, speech,? and signal|\bicassp\b'), ('Interspeech', r'\binterspeech\b'), ('TPAMI', r'pattern anal\w*\.?( and|,)? mach|\btpami\b|\bpami\b'), ('JMLR', r'j(ournal|\.) (of )?mach\w*\.? learn|\bjmlr\b'), ('UAI', r'uncertainty in artificial intelligence|\buai\b'), ('AISTATS', r'artificial intelligence and statistics|\baistats\b'), ('arXiv', r'\barxiv\b|\bcorr\b')]]
def venue(s, alone=False):
    """the known venue a name stands for; a workshop is not its conference"""
    s = tex(s); hit = [k for k, p in VEN if p.search(s)]
    if re.search(r'workshop|companion|tutorial|demonstration|\bdemos?\b|challenge', s, re.I): return 'other'
    if 'ACL' in hit and re.search(r'findings', s, re.I): m = re.search(r'findings.{0,60}?\b(emnlp|naacl|eacl|aacl|acl)\b\W*\d{4}', s, re.I); return {'emnlp': 'EMNLP', 'naacl': 'NAACL', 'eacl': 'EACL', 'aacl': 'AACL', 'acl': 'ACL'}[m[1].lower()] if m else ''
    return hit[0] if hit else ''
# ---- one entry against its records
def authors(f, R):
    """the cited authors against the records of the same work: (share that is right, [cited names no record has], [only the family name fits], number missing)"""
    who, more = f['who']; mine = [p for p in who if not org(p)]; R = [r for r in R if [p for p in r['who'] if not org(p)]]
    if not mine or not R: return None
    best = lambda c: max((person(c, p) for r in R for p in r['who'] if p[0]), default=0); g = [best(c) for c in mine]; gone_ = [c for c, x in zip(mine, g) if x == 0]; half = [c for c, x in zip(mine, g) if x == 1]
    full = [r for r in R if r['whole']] or R; miss = 0 if more or len(mine) < len(who) else min(sum(max((person(c, p) for c in mine), default=0) == 0 for p in r['who'] if not org(p)) for r in full); return sum(x == 2 for x in g) / len(g), gone_, half, miss
def firstname(f, r):
    """whether the first cited author is among the first ones of a record"""
    w = [p for p in f['who'][0] if not org(p)][:1]; return bool(w) and any(person(w[0], p) == 2 for p in r['who'][:3])
WEAK = ('Semantic Scholar', 'OpenAlex', 'Open Library', 'Europe PMC')               # their author lists are often cut or garbled: never the only ground for saying a name is wrong
RANK = {'same': 0, 'slip': 1, 'sub': 2, 'near': 3}
def judge(f, R, ids):
    """the verdict from all records found so far"""
    T = []
    for r in R:
        k = min((title(f['title'], x) for x in [r['title']] + r['alt']), key=lambda x: RANK.get(x, 9), default='')
        if not k: continue
        a = authors(f, [r]); s = a[0] if a else None
        if not f['who'][0] and (len(norm(f['title']).split()) < 4 or k == 'near' or f['web']) and (not r['years'] or f['year'] not in r['years']): continue      # a product name proves nothing
        if k == 'near' and not (s is not None and s >= 0.6 and firstname(f, r)): continue           # other words and other people: another work
        if k == 'sub' and len(min(norm(f['title']), norm(r['title']), key=len).split()) < 3 and not (s or 0) >= 0.5: continue
        if re.search(r'review of|book review|^reply to|^comment on|^erratum|^correction|^corrigendum', r['title'], re.I) and not re.search(r'review of|reply|comment|erratum|correct|corrig', f['title'], re.I): continue
        T.append((k, s, r))
    d = [x for x in ids]
    if not T: return None
    top = max((s for _, s, _ in T if s is not None), default=None); same = [(k, s, r) for k, s, r in T if top is None or s is None or s >= min(top, 0.5) and s > 0 or top == 0]; core = [r for k, s, r in same if k != 'near'] or [r for _, _, r in same]
    a = authors(f, core); k, s, r = min(same, key=lambda x: (RANK[x[0]], -(x[1] if x[1] is not None else 0.4), x[2]['src'] in ('Semantic Scholar', 'OpenAlex'), abs(int(min(x[2]['years'] or {'0'})) - int(f['year'] or 0))))
    if k == 'near': d.append(['title', r['title']])
    elif k == 'slip' and not any(title(f['title'], x['title']) == 'same' for x in core): d.append(['title', r['title']])
    bad = False
    if a:
        share, no, half, miss = a; n = len([p for p in f['who'][0] if not org(p)]); full = max(core, key=lambda x: (x['whole'], len(x['who']))); names_ = ', '.join(show(p) for p in full['who'][:4]) + (' …' if len(full['who']) > 4 else '')
        bad = share < 0.5 and len(no) >= max(1, 0.5 * n) and any(len(x['who']) for x in core)
        if bad: d.append(['author', names_])
        elif (no or half) and not (share >= 0.5 and all(x['src'] in WEAK for x in core)): d.append(['author', 'not in the record: %s (it has %s)' % (', '.join(show(p) for p in no + half), names_)])
        elif miss: d.append(['author', '%d authors, the entry has %d' % (len(full['who']), len(f['who'][0]))])
    Y = sorted(int(y) for x in core for y in x['years'] if y.isdigit()); y = int(f['year']) if f['year'] else None
    if y and Y and not Y[0] <= y <= Y[-1] and not (y < 2000 and y < Y[0] - 2):     # a reprint or a late scan of an old work is not an error
        d.append(['year', '/'.join(map(str, sorted(set(Y))))])
    v = f['ven']; V = {venue(x['venue']) for x in core}; H = V - {'', 'arXiv', 'other'}
    if v and v not in ('arXiv', 'other') and v not in V and not bad and (H or f['db'] and V & {'arXiv'} and y and y < datetime.date.today().year and all(x['venue'] for x in core)):
        d.append(['venue', next((x['venue'] for x in core if venue(x['venue']) in H), 'arXiv')])
    if any(x.get('retracted') for x in core): d.append(['retracted', 'this work was withdrawn'])
    return dict(s='bad' if bad else 'diff' if d else 'ok', d=d, url=r['url'], src=r['src'])
AX = re.compile(r'(?:arxiv\.org/(?:abs|pdf|html)/|arxiv[.:\s]\s*|arXiv preprint arXiv:|10\.48550/arxiv\.)((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?/\d{7}))', re.I)
def arxiv_id(f):
    e = re.sub(r'^arxiv:\s*', '', f.get('eprint', '').strip(), flags=re.I); m = re.fullmatch(r'(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?/\d{7})(v\d+)?', e)
    if m: return m[1]
    m = AX.search(' '.join(f.get(k, '') for k in ('journal', 'url', 'doi', 'note', 'howpublished', 'volume', 'booktitle', 'number'))) or re.search(r'\babs/(\d{4}\.\d{4,5})', f.get('volume', '') + ' ' + f.get('journal', '')); return m[1] if m else None
def ready(F):
    f = dict(title=tex(F.get('title', '')), who=people(F.get('author', '') or F.get('editor', '')), year=(re.findall(r'\b(1[5-9]\d\d|20\d\d)\b', F.get('year', '') + ' ' + F.get('date', '')) or [''])[0], doi=re.sub(r'^(https?://(dx\.)?doi\.org/|doi:?)\s*', '', tex(F.get('doi', '')).strip(), flags=re.I), ax=arxiv_id(F), ty=F.get('_type', ''), db=bool(dblp()))
    w = ' '.join(F.get(k, '') for k in ('booktitle', 'journal', 'journaltitle')); f['ven'] = venue(w) if w.strip() else ''; f['where'] = tex(w)
    if not f['doi'] and (m := re.search(r'doi\.org/(10\.\d{4,}/[^\s{}\\]+)', F.get('url', '') + ' ' + F.get('note', ''))): f['doi'] = m[1]
    if f['doi'].lower().startswith('10.48550/arxiv.'): f['ax'] = f['doi'][15:]; f['doi'] = ''
    u = re.search(r'https?://[^\s{}\\]+(?:\\[_%&#][^\s{}\\]*)*', ' '.join(F.get(k, '') for k in ('url', 'howpublished', 'note'))); f['web'] = re.sub(r'\\([_%&#])', r'\1', u[0]) if u else ''; f['raw'] = ' '.join(str(v) for v in F.values()); return f
def page(f):
    """software, model pages, blog posts, reports: the page must carry the title. Returns (what to say, a verdict when it does)"""
    u, t = f['web'], f['title']
    if not u or u.startswith('https://doi') or AX.search(u): return [], None
    def has(p): h = set(norm(re.sub(r'(?is)<(script|style)\b.*?</\1>', ' ', p)).split()) | set(norm(re.sub(r'[/._-]+', ' ', u)).split()); W = [x for x in norm(t).split() if len(x) > 2] or norm(t).split(); return bool(W) and sum(x in h for x in W) >= 0.8 * len(W)
    def ask(u):
        try: return get(u, 1, wait=12)
        except (Down, ValueError): return None
    p = ask(u); note = 'the page opens, but its text does not show this title'
    if p and '%PDF' in p[:20]: return [['url', 'the PDF opens; its text was not read']], None
    if p and has(p): return [], dict(s='ok', d=[], url=u, src='web page')
    if not p:                                                             # gone or closed to programs: the Internet Archive may have kept it
        note = 'this address does not open'; a = ask('https://archive.org/wayback/available?url=' + urllib.parse.quote(u, safe='') + ('&timestamp=' + f['year'] if f['year'] else '')); a = ((json.loads(a) if a else {}).get('archived_snapshots') or {}).get('closest') or {}
        if a.get('available'):
            q = a['url'].replace('http://web', 'https://web'); p = ask(q); note = 'this address does not open any more; a copy is at ' + q
            if p and has(p): return [], dict(s='ok', d=[], url=q, src='Internet Archive')
    return [['url', note]], None
def journal(f):
    """whether Crossref lists papers of this journal in this year, so that a missing one means something"""
    if not f['where'] or not f['year'] or f['ty'] != 'article' or re.search(r'to appear|submitted|in press|preprint|unpublished|blog|working paper|discussion paper|technical report|mimeo|manuscript|thesis', f['where'], re.I): return False
    try: r = get('https://api.crossref.org/works?rows=5&select=container-title&filter=from-pub-date:%s,until-pub-date:%s&query.container-title=%s' % (f['year'], f['year'], urllib.parse.quote(f['where'])), 2)
    except (Down, ValueError): return False
    return any(norm(x) == norm(f['where']) for m in (json.loads(r)['message']['items'] if r else []) for x in m.get('container-title') or [])
def check(F, ax):
    f = ready(F); ids = []; fails = []; R = []; tried = set(); t = f['title']
    if not t: return dict(s='none', sure=False, d=[['title', 'the entry has no title']], url='', src='')
    hold = [show(p) for p in f['who'][0] if FAKE.search(' '.join((p[1] or []) + p[0]))]; blank = re.search(r'\d{4}\.(x{3,}|\?{3,}|0{4,5}\b)', f['raw'], re.I)
    def done(x):
        if hold and x['s'] != 'ok': x['d'].insert(0, ['author', 'a placeholder, not a person: ' + ', '.join(hold)])
        return x
    if f['doi']:
        try:
            r = crossref(f['doi']) or datacite(f['doi'])
            if r:
                k = min((title(t, x) for x in [r['title']] + r['alt']), key=lambda x: RANK.get(x, 9)); a = authors(f, [r])
                if k in ('same', 'slip', 'sub') or a and a[0] >= 0.6 and (k or f['year'] in r['years']): R.append(r)
                else: ids.append(['doi', 'belongs to "%s"' % r['title']])
            elif not handle(f['doi']): ids.append(['doi', 'does not exist'])
        except (Down, ValueError, KeyError, TypeError) as e: fails.append(str(e))
    if f['ax']:
        r = ax.get(f['ax'])
        if r is None and ax.get('failed'): fails.append('export.arxiv.org')
        elif r is None: ids.append(['arXiv', 'this number does not exist'])
        else:
            k = title(t, r['title']); a = authors(f, [r])
            if k in ('same', 'slip', 'sub') or a and a[0] >= 0.6 and firstname(f, r): R.append(r)
            else: ids.append(['arXiv', 'belongs to "%s"' % r['title']])
    elif blank: ids.append(['arXiv', 'a placeholder, not a number'])
    kept = [r for r in R if not title(t, r['title'])]                                       # its number is right and so are its authors, but it is called something else now
    R += local(t); w = next((p for p in f['who'][0] if not org(p)), None); who = ' '.join(w[0]) if w else ''
    v = judge(f, R, ids); fine = lambda v: v and v['s'] == 'ok'
    book = f['ty'] in ('book', 'inbook', 'incollection', 'phdthesis', 'mastersthesis', 'techreport', 'report', 'manual', 'booklet', 'thesis'); web = bool(f['web']) and not f['doi'] and not f['ax'] and not re.search(r'aclanthology|openreview|proceedings|doi\.org|arxiv|ieee|acm\.org|springer|sciencedirect|jstor|nature\.com', f['web'])
    site = page(f) if web and not f['who'][0] and not v else None
    if site and site[1]: return done(site[1])
    if not fine(v):
        for s in [s_crossref] + ([lambda t, who: s_journal(t, who, f['where'], f['year'])] if f['where'] and f['year'] and f['ven'] != 'arXiv' and len(norm(t).split()) < 9 else []) + ([s_books] if book else []) + [s_arxiv, s_openalex, s_semantic, s_pmc] + ([] if book else [s_books]):
            if v and v['s'] == 'diff' and s in (s_pmc, s_books): break
            if v and v['s'] == 'diff' and all(x[0] in ('doi', 'arXiv', 'year') or x[0] == 'author' and 'the entry has' in x[1] for x in v['d']) and len(tried) >= 2: break
            if web and not v and s is s_openalex: break                                       # software and pages: the page itself answers below
            try: R += [r for r in s(t, who) if r['title']]; tried.add(s.__name__)
            except (Down, ValueError, KeyError, TypeError, ET.ParseError) as e: fails.append(str(e) or type(e).__name__); continue
            v = judge(f, R, ids)
            if fine(v): break
    if v and v['s'] in ('ok', 'diff'): return done(v)
    if kept and not v: r = kept[0]; return done(dict(s='diff', d=ids + [['title', r['title']]], url=r['url'], src=r['src']))
    note, seen = page(f) if not site else site
    if seen and not v: return done(seen)
    if v and not weak(v, R, f): v['d'] = v['d'] + note; return done(v)
    if v and 's_crossref' in tried: return done(dict(v, s='none', sure=False, d=v['d'] + note))
    near = max(R, key=lambda r: difflib.SequenceMatcher(None, norm(t), norm(r['title'])).ratio(), default=None); r_ = difflib.SequenceMatcher(None, norm(t), norm(near['title'])).ratio() if near else 0
    listed = f['ven'] not in ('', 'other') and (f['db'] or 's_openalex' in tried) and f['year'] >= '1995'; sure = bool(hold or ids or listed or f['ven'] == '' and not book and 's_crossref' in tried and journal(f))
    if not sure and ('s_crossref' not in tried or len(fails) > len(tried) + 1): return dict(s='error', d=ids, url='', src=', '.join(sorted(set(fails))))
    return done(dict(s='none', sure=sure, d=ids + note + ([['closest', near['title']]] if near and r_ >= 0.6 else []), url=near['url'] if near and r_ >= 0.6 else f['web'], src=near['src'] if near and r_ >= 0.6 else ''))
# ---- a whole file
def read(text):
    """{key: fields} of a .bib text, with _type; @string names are filled in"""
    S = {m[1].lower(): m[2] or m[3] for m in re.finditer(r'@string\s*[{(]\s*([\w-]+)\s*=\s*(?:\{([^{}]*)\}|"([^"]*)")', text, re.I)}; out = {}
    for m in re.finditer(r'@(\w+)\s*[{(]\s*([^\s,{}]+)\s*,', text):
        if m[1].lower() in ('comment', 'string', 'preamble'): continue
        i = m.end(); f = {'_type': m[1].lower()}
        while True:
            q = re.compile(r'[\s,]*([\w-]+)\s*=\s*').match(text, i)
            if not q: break
            i = q.end(); v = ''
            while i < len(text):
                if text[i] in '{"':
                    d, j, z = 0, i, text[i]
                    while j < len(text):
                        c = text[j]
                        if c == '\\': j += 2; continue
                        if z == '"' and c == '"' and j > i and d == 0: break
                        d += (c == '{') - (c == '}')
                        if z == '{' and d == 0: break
                        j += 1
                    v += text[i + 1:j]; i = j + 1
                else: w = re.compile(r'[^\s,}#]*').match(text, i); v += S.get(w[0].lower(), w[0]); i = w.end()
                g = re.compile(r'\s*#\s*').match(text, i)
                if not g: break
                i = g.end()
            f[q[1].lower()] = re.sub(r'\s+', ' ', v).strip()
        out.setdefault(m[2], f)
    return out
def sha(f): return hashlib.sha256(json.dumps([VERSION, {k: v for k, v in sorted(f.items()) if k not in ('abstract', 'file', 'keywords')}]).encode()).hexdigest()[:12]
def weak(v, R, f): return v['s'] == 'bad' and all(x['src'] in WEAK for x in R if title(f['title'], x['title']) in ('same', 'slip', 'sub'))
def run(E, old=None, again=(), say=None, workers=6):
    """{key: verdict} for the entries E; what is in `old` and did not change is not asked again. `again`: True, or keys. Returns (verdicts, number asked)"""
    old = old or {}; today = time.strftime('%Y-%m-%d'); todo = [k for k, f in E.items() if again is True or k in (again or ()) or old.get(k, {}).get('h') != sha(f) or old[k]['s'] == 'error']; new = {k: old[k] for k in E if k in old and k not in todo}
    if todo: anthology()
    ids = sorted({i for k in todo if (i := ready(E[k])['ax'])}); ax = {}
    for n in range(0, len(ids), 50):
        try: ax.update({r['id']: r for r in arxiv('max_results=50&id_list=' + ','.join(ids[n:n + 50]))})
        except (Down, ET.ParseError): ax['failed'] = True
    def one(k):
        try: v = check(E[k], ax)
        except Exception as e: v = dict(s='error', d=[], url='', src=repr(e)[:160])
        v.update(h=sha(E[k]), at=today); say and say(k, v); return k, v
    with ThreadPoolExecutor(workers) as ex: new.update(ex.map(one, todo))
    gone.clear(); new.update(one(k) for k in todo if new[k]['s'] == 'error'); return {k: new[k] for k in E}, len(todo)
def get_dblp():
    """download DBLP's file and make dblp.db of it"""
    HOME.mkdir(parents=True, exist_ok=True); g = HOME / 'dblp.xml.gz'; T = 'article inproceedings incollection book phdthesis mastersthesis proceedings data'.split(); S = re.compile(r'<(%s)\b[^>]*key="([^"]+)"' % '|'.join(T)); cut = re.compile(r'(?<=>)(?=<(?:%s) )' % '|'.join(T)); t0 = time.time()
    if not g.exists() or time.time() - g.stat().st_mtime > 30 * 86400: print('downloading 1.1 GB from dblp.org'); urllib.request.urlretrieve('https://dblp.org/xml/dblp.xml.gz', str(g) + '.part'); os.replace(str(g) + '.part', g)
    n_ = HOME / 'dblp.new'; n_.unlink() if n_.exists() else None; d = sqlite3.connect(n_); d.executescript('pragma journal_mode=off; pragma synchronous=off; create table rec(id integer primary key, n text, title text, authors text, year text, venue text, url text, key text); create virtual table fts using fts5(n, content="", tokenize="ascii");'); b = []; i = 0; buf = None
    def put(): d.executemany('insert into rec values(?,?,?,?,?,?,?,?)', b); d.executemany('insert into fts(rowid,n) values(?,?)', [r[:2] for r in b]); b.clear()
    for line in gzip.open(g, 'rt', encoding='latin1'):
        for l in cut.split(line):
            m = S.search(l)
            if m: buf = [l]; ty, k = m[1], m[2]
            elif buf is not None: buf.append(l)
            if buf is None or '</%s>' % ty not in l: continue
            x = ' '.join(buf); buf = None; q = lambda z: [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', v))).strip() for v in re.findall(r'<%s\b[^>]*>(.*?)</%s>' % (z, z), x, re.S)]; t = (q('title') or [''])[0].rstrip('.')
            if not t: continue
            i += 1; b.append((i, re.sub(r'[^a-z0-9]+', ' ', fold(t)).strip(), t, '|'.join(re.sub(r' \d{4}$', '', a) for a in q('author') or q('editor')), (q('year') or [''])[0], (q('journal') or q('booktitle') or q('publisher') or [''])[0], (q('ee') or [''])[0], k))
            if len(b) == 50000: put(); i % 1000000 == 0 and print(i, 'records, %.0f s' % (time.time() - t0), flush=True)
    put(); d.execute('create index i on rec(n)'); d.commit(); d.close(); os.replace(n_, HOME / 'dblp.db'); g.unlink(); print(i, 'records in', HOME / 'dblp.db')
def line(k, v): return '%-5s %s  %s  %s' % (v['s'] + ('!' if v.get('sure') else ''), k, '; '.join('%s: %s' % tuple(x) for x in v['d']), v['url'] or v['src'])
def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('bib', nargs='*', type=Path); a.add_argument('--tex', type=Path, nargs='+'); a.add_argument('--out', type=Path); a.add_argument('--page', type=Path); a.add_argument('--again', nargs='*'); a.add_argument('--get-dblp', action='store_true'); o = a.parse_args()
    if o.get_dblp: return get_dblp()
    if not o.bib: a.error('which .bib file?')
    E = {}
    for b in o.bib: E = {**read(b.read_text('utf8', 'replace')), **E}
    if o.tex:
        c = {k.strip() for p in o.tex for m in re.finditer(r'\\[a-zA-Z]*cite[a-zA-Z]*\*?\s*(?:\[[^\]]*\]\s*)*\{([^{}]*)\}', re.sub(r'(?m)(?<!\\)%.*', '', p.read_text('utf8', 'replace'))) for k in m[1].split(',')}; [print('!     %s is cited but not in the .bib file' % k) for k in sorted(c - set(E) - {'*', ''})]; E = E if '*' in c else {k: f for k, f in E.items() if k in c}
    out = o.out or o.bib[0].with_suffix('.refcheck.json'); old = json.loads(out.read_text('utf8')) if out.exists() else {}; t0 = time.time(); R, n = run(E, old, True if o.again == [] else o.again or ()); out.write_text(json.dumps(R, ensure_ascii=False, indent=0), 'utf8')
    if o.page: (o.page / 'checks.json').write_text(json.dumps(dict(at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'), refs={k: {x: y for x, y in dict(v, url=v['url'] if v['url'].startswith('https://') else '').items() if x != 'h'} for k, v in R.items()}), ensure_ascii=False), 'utf8')
    for s in ('none', 'bad', 'diff', 'error'): [print(line(k, v)) for k, v in sorted(R.items(), key=lambda x: not x[1].get('sure')) if v['s'] == s]
    print('%d entries, %d asked now in %.0f s: %s%s' % (len(R), n, time.time() - t0, dict(collections.Counter(v['s'] for v in R.values())), '' if dblp() else '; without DBLP (--get-dblp), so `none` is less certain in computer science'))
if __name__ == '__main__': main()
