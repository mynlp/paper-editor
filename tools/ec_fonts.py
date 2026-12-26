"""For the maintainer: the T1 / TS1 Computer Modern fonts (ecrm1000, ectt1000, ..) exist only as bitmaps in this TeX Live; draw them with the outlines of Latin Modern, which has the same shapes. Metrics stay those of the original fonts."""
import json, base64, re, subprocess
from pathlib import Path
E = Path(__file__).resolve().parent.parent / 'engine'; t = json.load(open(E / 'tex.json')); b64 = lambda b: base64.b64encode(b).decode(); find = lambda n: subprocess.run(['kpsewhich', n], stdout=subprocess.PIPE, text=True).stdout.strip()
LM = {l.split()[0]: l.split() for l in open(find('lm.map')) if l.strip() and l[0] != '%'}
F = {'rm': ('lmr', (5, 6, 7, 8, 9, 10, 12, 17)), 'bx': ('lmbx', (5, 7, 8, 9, 10, 12)), 'ti': ('lmri', (7, 8, 9, 10, 12)), 'sl': ('lmro', (8, 10, 12)), 'tt': ('lmtt', (8, 9, 10, 12)), 'ss': ('lmss', (8, 10, 12)), 'sx': ('lmssbx', (10,)), 'cc': ('lmcsc', (10,)), 'bi': ('lmbxi', (10,))}
out = []; use = set()
for p in sorted(Path('/usr/share/texlive/texmf-dist/fonts/tfm/jknappen/ec').glob('*.tfm')):
    m = re.fullmatch(r'(ec|tc)([a-z]{2})(\d{4})', p.stem)
    if not m or m[2] not in F: continue
    name, sizes = F[m[2]]; z = min(sizes, key=lambda s: abs(s - int(m[3]) / 100)); l = LM.get(('ec-' if m[1] == 'ec' else 'ts1-') + name + str(z))
    if not l: print('no', p.stem); continue
    t[p.name] = b64(p.read_bytes()); out.append(' '.join([p.stem] + l[1:])); use |= {x.lstrip('<') for x in l if x.endswith(('.enc', '.pfb'))}
for u in use: t[u] = b64(Path(find(u)).read_bytes())
mp = base64.b64decode(t['pdftex.map']).decode('latin1'); have = {l.split()[0] for l in mp.split('\n') if l.strip()}; add = [l for l in out if l.split()[0] not in have]; t['pdftex.map'] = b64((mp.rstrip('\n') + '\n' + '\n'.join(add) + '\n').encode('latin1')); json.dump(t, open(E / 'tex.json', 'w')); print(len(add), 'fonts,', len(use), 'outline files;', len(t), 'files', round((E / 'tex.json').stat().st_size / 1e6, 1), 'MB')
