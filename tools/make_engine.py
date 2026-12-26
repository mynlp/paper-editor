#!/usr/bin/env python3
"""For the maintainer only: rebuild engine/tex.json and engine/tikz.json from the TeX Live on this machine. Everybody else uses the files as they are.
  make_engine.py [DIR ..]     DIR = folders with a compiled main.tex (made with pdflatex -recorder): every TeX Live file they used is added
Keeps what is in engine/tex.json already."""
import sys, re, json, base64, subprocess
from pathlib import Path
R = Path(__file__).resolve().parent.parent; E = R / 'engine'; b64 = lambda b: base64.b64encode(b).decode()
MORE = '''algorithm.sty algorithmic.sty eso-pic.sty forloop.sty silence.sty currfile.sty currfile-abspath.sty filehook.sty filehook-2020.sty cuted.sty midfloat.sty stfloats.sty environ.sty titletoc.sty lineno.sty enumitem.sty cleveref.sty todonotes.sty mathpazo.sty tgpagella.sty palatino.sty avant.sty bookman.sty newcent.sty charter.sty
 comment.sty url.sty natbib.sty bibentry.sty multicol.sty fontenc.sty textcase.sty blindtext.sty lipsum.sty lmodern.sty hypcap.sty doi.sty orcidlink.sty threeparttablex.sty tabto.sty xfrac.sty thmtools.sty thm-restate.sty thm-amsthm.sty thm-autoref.sty thm-kv.sty thm-listof.sty thm-patch.sty aliasctr.sty parseargs.sty nameref.sty varioref.sty wasysym.sty marvosym.sty fontawesome.sty subfigure.sty capt-of.sty caption2.sty subfloat.sty nth.sty csquotes.sty csquotes.def csquotes.cfg fp.sty minted.sty catchfile.sty kvoptions.sty ifplatform.sty framed.sty mdframed.sty fancybox.sty lastpage.sty totcount.sty csvsimple.sty pgffor.sty plain.bst plainnat.bst abbrv.bst abbrvnat.bst unsrt.bst unsrtnat.bst alpha.bst apalike.bst ieeetr.bst IEEEtran.bst IEEEtran.cls article.cls'''.split()
def find(n, *f): return subprocess.run(['kpsewhich', '--engine=pdftex', '--progname=pdflatex', *f, n], stdout=subprocess.PIPE, text=True).stdout.strip()
def get(n): return find(n) or next((p for k in {'.pfb': ['type1 fonts'], '.vf': ['vf'], '.enc': ['enc files'], '.map': ['map'], '.bst': ['bst']}.get(Path(n).suffix, []) if (p := find(n, '--format=' + k))), '')
tex = json.load(open(E / 'tex.json')); n0 = len(tex); tik = {}
for n in ('algorithm.sty', 'algorithmic.sty'):
    if n not in tex: tex[n] = b64((R / 'templates' / 'icml' / n).read_bytes())
is_tikz = lambda p: re.search(r'/(pgf|pgfplots|tcolorbox|forest|todonotes)/|/tikz|pgf', p)
todo = list(MORE); seen = set(tex)
for d in sys.argv[1:]:
    d = Path(d); L = (d / 'main.fls').read_text().split('\n'); log = (d / 'main.log').read_text('latin1').replace('\n', ''); P = {l[6:] for l in L if l.startswith('INPUT /')} | set(re.findall(r'<(/[^<>]+\.pfb)>', log)) | {x for x in re.findall(r'\{(/[^{}]+\.(?:enc|map))\}', log)}
    for p in P:
        n = Path(p).name
        if '/web2c/' in p or '/texmf-var/' in p or '/texmf.cnf' in p or n in tex or not Path(p).is_file(): continue
        (tik if is_tikz(p) else tex)[n] = b64(Path(p).read_bytes()); print(' +', n)
miss = []
while todo:
    n = todo.pop()
    if n in seen: continue
    seen.add(n); p = get(n)
    if not p: miss.append(n); continue
    b = Path(p).read_bytes(); (tik if is_tikz(p) else tex)[n] = b64(b)
    for m in re.finditer(r'\\(?:RequirePackage|usepackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', re.sub(r'(?m)%.*', '', b.decode('latin1'))): todo += [x.strip() + '.sty' for x in m[1].split(',') if re.fullmatch(r'[\w-]+', x.strip()) and not re.match(r'(expl3|xparse|pstricks|fontspec|unicode-math|l3|luatex|xe|showexpl|biblatex)', x.strip())]
for d in ('/usr/share/texlive/texmf-dist/tex/generic/pgf', '/usr/share/texlive/texmf-dist/tex/latex/pgf', '/usr/share/texlive/texmf-dist/tex/latex/tcolorbox', '/usr/share/texlive/texmf-dist/tex/latex/todonotes'):
    for f in Path(d).rglob('*'):
        if f.is_file() and f.suffix in ('.tex', '.sty', '.def', '.cfg', '.code') and not re.search(r'pgfsys-(dvi|lua|xet|vtex|tex4ht)|graphdrawing|/doc/', str(f)): tik[f.name] = b64(f.read_bytes())
for n in list(tik):
    if n in tex: del tik[n]
json.dump(tex, open(E / 'tex.json', 'w')); json.dump(tik, open(E / 'tikz.json', 'w')); print(n0, '->', len(tex), 'files,', len(tik), 'for tikz; not in this TeX Live:', ' '.join(miss)); print({f.name: round(f.stat().st_size / 1e6, 1) for f in E.glob('*.json')}, 'MB')
