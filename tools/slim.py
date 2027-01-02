"""Smaller copies of matplotlib figures for the page: photos as JPEG at 300 dpi, line art with fewer colours, repeated shapes once, shorter numbers. Every sync stores a PDF with all figures in it, so this is what keeps a paper small.

  slim.py FIGURE.pdf OUT.pdf       one figure; `pack.py import` does it for all

Needs Pillow and poppler (pdfimages, pdftoppm). A figure is changed only if it is a large matplotlib PDF, becomes at least 15% smaller and, drawn at 150 dpi, still looks the same; otherwise it stays as it is. The figures of OUT/source are never changed: use those for a submission."""
import re, io, sys, zlib, shutil, struct, subprocess, tempfile
from pathlib import Path
try: from PIL import Image, ImageChops
except ImportError: Image = None
TOK = re.compile(rb'\((?:\\.|[^\\()])*\)|<<|>>|[\[\]]|<[0-9A-Fa-f\s]*>|[^\s()<>\[\]]+'); NUM = re.compile(rb'-?\d*\.?\d+$|-?\d+\.$')
def num(v, k): s = b'%.*f' % (k, v); s = s.rstrip(b'0').rstrip(b'.') if b'.' in s else s; return b'0' if s in (b'-0', b'') else s
def content(s, forms):
    """same drawing, fewer bytes: colours in steps of 1/255 and only where they change, closed shapes that occur 40 times or more once as a form ({name: stream} is added to forms)"""
    T = TOK.findall(s); assert re.sub(rb'\s', b'', b''.join(T)) == re.sub(rb'\s', b'', s); ops = []; arg = []
    for t in T:
        if arg and arg[0] == b'[' and b']' not in arg or NUM.match(t) or t[:1] in b'([<>]/' : arg.append(t)
        else: ops.append((t, arg)); arg = []
    assert not arg; shape = {}; use = {}; i = 0                                            # closed paths: m (l|c)+ h paint
    while i < len(ops):
        if ops[i][0] == b'm':
            j = i + 1
            while j < len(ops) and ops[j][0] in (b'l', b'c'): j += 1
            if j - i > 3 and j + 1 < len(ops) and ops[j][0] == b'h' and ops[j + 1][0] in (b'B', b'f', b'S'):
                P = [list(map(float, o[1])) for o in ops[i:j]]; x, y = P[0]; rel = [[v - (y if n % 2 else x) for n, v in enumerate(q)] for q in P]; k = (ops[j + 1][0], tuple(o[0] for o in ops[i:j]), tuple(round(v / 0.02) for q in rel for v in q)); shape.setdefault(k, []).append((i, x, y, rel)); i = j + 2; continue
        i += 1
    skip = {}
    for k, L in shape.items():
        if len(L) < 40: continue
        n = b'Slim%d' % len(forms); r = L[0][3]; v = [z for q in r for z in q]; xs, ys = v[::2], v[1::2]; forms[n] = ((min(xs) - 3, min(ys) - 3, max(xs) + 3, max(ys) + 3), b' '.join(b' '.join(num(z, 3) for z in q) + b' ' + o for q, o in zip(r, k[1])) + b' h ' + k[0])
        for i, x, y, _ in L: skip[i] = (len(k[1]) + 2, b'q 1 0 0 1 %s %s cm /%s Do Q' % (num(x, 2), num(y, 2), n))
    out = []; col = {}; st = []; i = 0
    while i < len(ops):
        if i in skip: n, t = skip[i]; out.append(t); i += n; continue
        o, a = ops[i]; i += 1
        if o in (b'rg', b'RG', b'g', b'G'):
            a = [num(round(float(v) * 255) / 255, 3) for v in a]; f = o.lower() == o
            if col.get(f) == (o, a): continue
            col[f] = (o, a)
        elif o in (b'cs', b'CS', b'sc', b'SC', b'scn', b'SCN', b'gs', b'k', b'K'): col = {}
        elif o == b'q': st.append(dict(col))
        elif o == b'Q': col = st.pop() if st else {}
        elif o in (b'm', b'l', b'c', b're', b'v', b'y'): a = [num(float(v), 2) for v in a]
        out.append(b' '.join([*a, o]))
    return b'\n'.join(out)
def flat(im, k):
    """line art: k colours (or grey levels), no loss of sharpness -> (Flate data with PNG predictors, colour space and decode parameters)"""
    if im.mode == 'L': im = im.point(lambda v: round(round(v / 255 * (k - 1)) * 255 / (k - 1))); bits, cs = 8, b'/DeviceGray'
    else: im = im.quantize(k, dither=Image.Dither.NONE); P = bytes(im.getpalette()[:3 * k]); bits = 8; cs = b'[ /Indexed /DeviceRGB %d <%s> ]' % (len(P) // 3 - 1, P.hex().encode())
    raw = im.tobytes(); W, H = im.size; up = bytearray()
    for y in range(H):
        r = raw[y * W:y * W + W]; p = raw[y * W - W:y * W] if y else bytes(W); up += (b'\0' + r if im.mode == 'P' else b'\2' + bytes((a - b) & 255 for a, b in zip(r, p)))
    c = min((zlib.compress(bytes(up), 9), b'/DecodeParms << /Predictor 15 /Colors 1 /Columns %d /BitsPerComponent 8 >>' % W), (zlib.compress(raw, 9), b''), key=lambda x: len(x[0])); return c[0], b'/ColorSpace %s /BitsPerComponent 8 %s' % (cs, c[1])
def jpeg(im, q): b = io.BytesIO(); im.save(b, 'JPEG', quality=q, subsampling=0, optimize=True); return b.getvalue()
def objects(d):
    x = int(re.findall(rb'startxref\s+(\d+)', d)[-1]); m = re.compile(rb'xref\s+0 (\d+)\s').match(d, x); n = int(m[1]); O = {}
    for i in range(n):
        o, _, t = d[m.end() + 20 * i:m.end() + 20 * i + 20].split()[:3]
        if t == b'n': O[i] = int(o)
    return O, re.search(rb'trailer\s*(<<.*?>>)\s*startxref', d[x:], re.S)[1], n
def shrink(d, ppi):
    O, trailer, n = objects(d); body = lambda i: re.compile(rb'\d+ 0 obj\s*').match(d, O[i]).end(); R = {}
    for i in O:
        a = body(i); e = d.index(b'endobj', a); s = re.compile(rb'\s*stream\r?\n').search(d, a)
        if not s or s.start() > e: R[i] = [d[a:e].rstrip(), None]; continue
        h = d[a:s.start()]; L = re.search(rb'/Length (\d+)( 0 R)?', h); k = int(L[1]); k = int(re.match(rb'\d+', d[body(k):])[0]) if L[2] else k; R[i] = [re.sub(rb'/Length \d+( 0 R)?', b'/Length @', h), d[s.end():s.end() + k]]
    w = {int(m) for h, b in R.values() if b is not None for m in re.findall(rb'/SMask (\d+) 0 R', h)}
    N = {}
    for i, (h, b) in R.items():
        if b is None: continue
        img = b'/Subtype /Image' in h; fl = b'/FlateDecode' in h
        if not img:
            if fl and not re.search(rb'/Length[123]|/FontFile|/FunctionType|/Type /(XRef|ObjStm)', h):
                s = zlib.decompress(b); forms = {}; page = b'/Type /XObject' not in h
                if len(s) < 20_000 or b'/Pattern' in h or not page: continue
                R[i][1] = zlib.compress(content(s, forms), 9)
                if forms:
                    X = next(int(m) for hh, bb in R.values() if bb is None and b'/ProcSet' in hh for m in re.findall(rb'/XObject (\d+) 0 R', hh)); assert R[X][0].rstrip().endswith(b'>>'); add = b''
                    for name, (box, f) in forms.items(): N[n] = [b'<< /Type /XObject /Subtype /Form /BBox [ %s ] /Length @ >>' % b' '.join(num(v, 2) for v in box), f]; add += b' /%s %d 0 R' % (name, n); n += 1
                    R[X][0] = R[X][0].rstrip()[:-2] + add + b' >>'
            continue
        if len(b) < 60_000 or not fl: continue
        W, H = (int(re.search(rb'/' + q + rb' (\d+)', h)[1]) for q in (b'Width', b'Height')); raw = zlib.decompress(b); pal = re.search(rb'/Indexed\s*/DeviceRGB (\d+)', h); ch = 3 if b'/ColorSpace /DeviceRGB' in h else 1
        if pal:                                                  # palette: a string object with escapes
            z = h.index(b'(', pal.end()); P = bytearray(); j = z + 1
            while h[j] != 41:
                if h[j] == 92:
                    q = re.compile(rb'\\([0-7]{1,3})').match(h, j)
                    if q: P.append(int(q[1], 8)); j = q.end()
                    else: P.append({110: 10, 114: 13, 116: 9, 98: 8, 102: 12}.get(h[j + 1], h[j + 1])); j += 2
                else: P.append(h[j]); j += 1
            assert len(P) == 3 * (int(pal[1]) + 1)
        rows = bytearray(); bpp = ch; st = W * ch; prev = bytes(st); p = 0; assert b'/BitsPerComponent 8' in h and len(raw) == H * (st + 1), (W, H, ch, len(raw))
        png = b'\x89PNG\r\n\x1a\n'; 
        ck = lambda t, x: struct.pack('>I', len(x)) + t + x + struct.pack('>I', zlib.crc32(t + x)); im = Image.open(io.BytesIO(png + ck(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 3 if pal else 2 if ch == 3 else 0, 0, 0, 0)) + (ck(b'PLTE', bytes(P)) if pal else b'') + ck(b'IDAT', b) + ck(b'IEND', b'')))
        im = im.convert('RGB' if pal or ch == 3 else 'L'); f = min(1, (300 if pal else 400) / ppi(W)); im = im.resize((round(W * f), round(H * f)), Image.LANCZOS) if f < 0.95 else im; art = i in w or b'/SMask' in h; c, dec = flat(im, 16 if i in w else 64) if art else (jpeg(im, 90), None)
        if len(c) > 0.8 * len(b): continue
        s = re.search(rb'/SMask \d+ 0 R', h)
        if dec: R[i] = [b'<< /Type /XObject /Subtype /Image /Width %d /Height %d %s /Filter /FlateDecode %s /Length @ >>' % (*im.size, dec, s[0] if s else b''), c]; continue
        R[i] = [b'<< /Type /XObject /Subtype /Image /Width %d /Height %d /ColorSpace /%s /BitsPerComponent 8 /Filter /DCTDecode %s /Length @ >>' % (*im.size, b'DeviceGray' if im.mode == 'L' else b'DeviceRGB', s[0] if s else b''), c]
    R.update(N); trailer = re.sub(rb'/Size \d+', b'/Size %d' % n, trailer); out = bytearray(d[:d.index(b'\n') + 1] + b'%\xac\xdc\xab\xba\n'); at = {}
    for i, (h, b) in sorted(R.items()): at[i] = len(out); out += b'%d 0 obj\n' % i + (h if b is None else h.replace(b'/Length @', b'/Length %d' % len(b)) + b'\nstream\n' + b + b'\nendstream') + b'\nendobj\n'
    x = len(out); out += b'xref\n0 %d\n' % n + b''.join(b'%010d 00000 n \n' % at[i] if i in at else b'0000000000 65535 f \n' for i in range(n)) + b'trailer\n' + trailer + b'\nstartxref\n%d\n%%%%EOF\n' % x; return bytes(out)
def ready(): return bool(Image and shutil.which('pdfimages') and shutil.which('pdftoppm'))
def same(a, b):
    """both PDFs, drawn at 150 dpi, look the same"""
    with tempfile.TemporaryDirectory() as t:
        im = []
        for n, d in (('a', a), ('b', b)):
            p = Path(t) / (n + '.pdf'); p.write_bytes(d); subprocess.run(['pdftoppm', '-r', '150', '-png', str(p), str(Path(t) / n)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); im.append([Image.open(f).convert('L') for f in sorted(Path(t).glob(n + '-*.png'))])
        if not im[0] or len(im[0]) != len(im[1]): return False
        for x, y in zip(*im):
            if x.size != y.size: return False
            h = ImageChops.difference(x, y).histogram(); n = sum(h)
            if sum(v * c for v, c in enumerate(h)) / n > 1.5 or sum(h[64:]) / n > 0.003: return False
    return True
def slim(d):
    """the smaller figure, or None when it should stay as it is"""
    if len(d) < 60_000 or b'Matplotlib pdf backend' not in d or not ready(): return None
    try:
        with tempfile.NamedTemporaryFile(suffix='.pdf') as f:
            f.write(d); f.flush(); T = [l.split() for l in subprocess.run(['pdfimages', '-list', f.name], stdout=subprocess.PIPE, universal_newlines=True, check=True).stdout.splitlines()[2:]]
        ppi = {int(t[3]): int(t[12]) for t in T}; s = shrink(d, lambda W: ppi.get(W, 1)); return s if len(s) < 0.85 * len(d) and same(d, s) else None
    except Exception: return None
if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    if not ready(): sys.exit('needs Pillow, pdfimages and pdftoppm')
    d = Path(sys.argv[1]).read_bytes(); s = slim(d); Path(sys.argv[2]).write_bytes(s or d); print(len(d), '->', len(s or d), '' if s else '(unchanged)')
