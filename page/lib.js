/* word differences, three-way merge and BibTeX reading; no page code here */
const DIFF = (() => {
  const words = (s) => s.match(/\s+|[^\s]+/g) || [];
  /* [['=' | '-' | '+', text], ..] that turns a into b */
  const runs = (a, b) => {
    const x = words(a), y = words(b), o = []; let p = 0, q = 0; const add = (k, t) => { if (!t) return; const l = o.at(-1); if (l && l[0] === k) l[1] += t; else o.push([k, t]); };
    while (p < x.length && x[p] === y[p]) p++; while (q < x.length - p && q < y.length - p && x[x.length - 1 - q] === y[y.length - 1 - q]) q++;
    add('=', x.slice(0, p).join('')); const m = x.slice(p, x.length - q), n = y.slice(p, y.length - q);
    if (m.length * n.length < 4e6) { const T = Array.from({ length: m.length + 1 }, () => new Uint16Array(n.length + 1)); for (let i = m.length - 1; i >= 0; i--) for (let j = n.length - 1; j >= 0; j--) T[i][j] = m[i] === n[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
      let i = 0, j = 0; while (i < m.length || j < n.length) { if (i < m.length && j < n.length && m[i] === n[j]) { add('=', m[i]); i++; j++; } else if (i < m.length && (j === n.length || T[i + 1][j] >= T[i][j + 1])) add('-', m[i++]); else add('+', n[j++]); } }
    else { add('-', m.join('')); add('+', n.join('')); }
    add('=', x.slice(x.length - q).join('')); return o;
  };
  /* changes as [first word, end word, new text] of a */
  const ops = (a, b) => { const o = []; let i = 0; for (const [k, t] of runs(a, b)) { const n = words(t).length; if (k === '=') { i += n; continue; } let l = o.at(-1); if (!l || l[1] !== i) o.push((l = [i, i, ''])); if (k === '-') { l[1] += n; i += n; } else l[2] += t; } return o; };
  /* both changes of one text together, or null where they touch the same words */
  const merge = (base, mine, theirs) => {
    if (base === mine) return theirs; if (base === theirs || mine === theirs) return mine; const A = ops(base, mine), C = ops(base, theirs), all = [...A];
    for (const c of C) { if (A.some((a) => a[0] === c[0] && a[1] === c[1] && a[2] === c[2])) continue; if (A.some((a) => a[0] <= c[1] && c[0] <= a[1])) return null; all.push(c); }
    const w = words(base); for (const [i, j, t] of all.sort((a, b) => b[0] - a[0])) w.splice(i, j - i, t); return w.join('');
  };
  /* write runs into an element; short = only some words around each change */
  const show = (el, r, short) => { const N = 16; r.forEach(([k, t], i) => { if (k !== '=') { const e = document.createElement(k === '-' ? 'del' : 'ins'); e.textContent = t; el.append(e); return; } const w = words(t); if (short && w.length > 2 * N + 4) t = (i ? w.slice(0, N).join('') : '') + ' … ' + (i < r.length - 1 ? w.slice(-N).join('') : ''); el.append(t); }); return el; };
  /* the changed stretch before and after, with some words around it, as plain text */
  const plain = (a, b) => { const r = runs(a, b); if (!r.some((x) => x[0] !== '=')) return ['', '']; const h = r[0][0] === '=' ? words(r.shift()[1]).slice(-N2).join('') : '', t = r.at(-1)[0] === '=' ? words(r.pop()[1]).slice(0, N2).join('') : '', f = (k) => (h + r.filter((x) => x[0] !== k).map((x) => x[1]).join('') + t).trim(); return [f('+'), f('-')]; }, N2 = 12;
  return { runs, merge, show, plain };
})();
/* BibTeX text -> [{key, raw, f: {field: value}}], or null where an entry is not closed */
const parseBib = (t) => {
  const out = [], re = /@(\w+)\s*\{\s*([^\s,{}]+)\s*,/g; let m;
  while ((m = re.exec(t))) {
    const e = TEX.end(t, t.indexOf('{', m.index)); if (e < 0) return null; const b = t.slice(re.lastIndex, e - 1), f = {}, q = /(\w+)\s*=\s*/g; let g;
    while ((g = q.exec(b))) { const k = q.lastIndex; let z, v; if (b[k] === '{') { z = TEX.end(b, k); if (z < 0) return null; v = b.slice(k + 1, z - 1); } else if (b[k] === '"') { z = b.indexOf('"', k + 1) + 1; if (!z) return null; v = b.slice(k + 1, z - 1); } else { v = b.slice(k).match(/^[^,\n]*/)[0]; z = k + v.length; } f[g[1].toLowerCase()] = v.trim().replace(/\s+/g, ' '); q.lastIndex = Math.max(z, k + 1); }
    out.push({ key: m[2], raw: t.slice(m.index, e), f }); re.lastIndex = e;
  }
  return out;
};
const bibRow = (e) => { const c = (s) => (s || '').replace(/[{}]/g, ''), n = (e.f.author || '').split(/\s+and\s+/).map((x) => x.trim()).filter(Boolean).map((x) => c(x.includes(',') ? x.split(',')[0] : x[0] === '{' ? x : x.replace(/^.*\s/, ''))); return [e.key, n.length === 1 ? n[0] : n.length === 2 && n[1] !== 'others' ? n.join(' and ') : n.length ? n[0] + ' et al.' : '', c(e.f.year), c(e.f.title), c(e.f.booktitle || e.f.journal || e.f.howpublished || e.f.publisher), c(e.f.author)]; };
/* {name: text or bytes} -> the bytes of a zip file (stored, not compressed) */
const ZIP = (files) => {
  const T = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; }), enc = new TextEncoder(), out = [], dir = []; let at = 0;
  for (const [name, v] of Object.entries(files)) {
    const n = enc.encode(name), d = typeof v === 'string' ? enc.encode(v) : v; let c = 0xffffffff; for (const b of d) c = (c >>> 8) ^ T[(c ^ b) & 255]; c = (c ^ 0xffffffff) >>> 0;
    const head = (sig, more) => { const h = new DataView(new ArrayBuffer(more ? 46 : 30)); let p = 0; const s = (x) => { h.setUint16(p, x, true); p += 2; }, l = (x) => { h.setUint32(p, x, true); p += 4; }; l(sig); if (more) s(20); s(20); s(0x800); s(0); s(0); s(0x5921); l(c); l(d.length); l(d.length); s(n.length); s(0); if (more) { s(0); s(0); s(0); l(0); l(at); } return new Uint8Array(h.buffer); };
    dir.push(head(0x02014b50, true), n); const h = head(0x04034b50); out.push(h, n, d); at += h.length + n.length + d.length;
  }
  const len = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, dir.length / 2, true); e.setUint16(10, dir.length / 2, true); e.setUint32(12, len, true); e.setUint32(16, at, true);
  const all = [...out, ...dir, new Uint8Array(e.buffer)], z = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of all) { z.set(x, p); p += x.length; } return z;
};
/* the order of the sections. main.tex = what stands before the first heading + parts: a heading with everything up to the next one (`b012`), and walls that stay where they are (`#0`: \bibliography, \appendix, \end{document}). An order is these names with spaces between them; S = segments as in app.js */
const ORDER = (() => {
  const WALL = /^[ \t]*\\(?:appendix|bibliography|printbibliography|maketitle|(?:begin|end)\{(?:document|abstract|appendices|thebibliography)\})(?![a-zA-Z])/, WITH = /^[ \t]*(?:$|%|\\(?:clearpage|cleardoublepage|newpage|onecolumn|twocolumn|bibliographystyle|balance)\b)/;
  const isBib = (x) => x.kind === 'raw' && /^\s*\\begin\{thebibliography\}/.test(x.tex), isWall = (x) => x[0] === '#';
  /* where the lines of a wall begin; the length of t when there is none. The first line belongs to the text before it */
  const wallAt = (t) => { const L = t.split('\n'); let k = L.findIndex((l, i) => (i || !t.indexOf('\\')) && WALL.test(l)); if (k < 0) return t.length; let j = k; while (j > 1 && WITH.test(L[j - 1])) j--; while (j < k && !L[j].trim()) j++; return L.slice(0, j).reduce((n, l) => n + l.length + 1, 0); };
  /* where a heading begins, with the comment lines right above it */
  const headAt = (t) => { let p = t.lastIndexOf('\n') + 1; for (;;) { const q = t.lastIndexOf('\n', p - 2) + 1; if (q <= 0 || q >= p || !/^[ \t]*%/.test(t.slice(q, p))) return p; p = q; } };
  const parts = (S) => {
    const seq = [], body = new Map(), pre = []; let cur = pre, k = 0; const start = (id) => { seq.push(id); body.set(id, (cur = [])); }, wall = () => { if (cur !== pre && !isWall(seq.at(-1))) start('#' + k++); }, push = (x, tex) => { if (tex) cur.push({ ...x, tex }); };
    S.forEach((x, i) => { if (x.kind !== 'gap') { if (isBib(x)) wall(); return push(x, x.tex); } const h = S[i + 1]?.kind === 'head' ? S[i + 1].id : null, p = h ? headAt(x.tex) : x.tex.length, t = x.tex.slice(0, p), q = wallAt(t); push(x, t.slice(0, q)); if (q < t.length) { wall(); push(x, t.slice(q)); } if (h) { start(h); push(x, x.tex.slice(p)); } });
    return { pre, seq, body };
  };
  /* an order made for other sections (somebody added or removed one since): new ones follow the one they follow now */
  const fit = (t, seq) => { const o = t.split(' ').filter((x, i, l) => seq.includes(x) && l.indexOf(x) === i); seq.forEach((x, i) => { if (!o.includes(x)) o.splice(i ? o.indexOf(seq[i - 1]) + 1 : 0, 0, x); }); const e = seq.at(-1); if (e && isWall(e) && o.at(-1) !== e) { o.splice(o.indexOf(e), 1); o.push(e); } return o; };
  const put = (P, o) => { const out = [...P.pre]; o.forEach((id, i) => { const l = P.body.get(id), t = l.map((x) => x.tex).join(''); out.push(...l); if (l.length && i < o.length - 1 && !/\n[ \t]*\n[ \t]*$/.test(t)) out.push({ id: l.at(-1).id, kind: 'gap', tex: /\n[ \t]*$/.test(t) ? '\n' : '\n\n' }); }); return out; };
  /* every \begin has its \end inside the part, so that it can go elsewhere */
  const whole = (l) => { const n = new Map(); for (const m of l.map((x) => x.tex).join('').replace(/(^|[^\\])%[^\n]*/g, '$1').replace(/\\begin\{(verbatim|lstlisting)\}[\s\S]*?\\end\{\1\}/g, '').matchAll(/\\(begin|end)\{([^}]*)\}/g)) n.set(m[2], (n.get(m[2]) || 0) + (m[1] === 'begin' ? 1 : -1)); return [...n.values()].every((v) => !v); };
  /* a section with its subsections; lev = the level of a heading, 0 for a wall */
  const unit = (o, id, lev) => { const i = o.indexOf(id); let j = i + 1; while (j < o.length && lev(o[j]) > lev(id)) j++; return o.slice(i, j); };
  /* the places [0 .. rest.length) a unit of level v may go to, each before rest[i]: a section never into another one, a subsection only below a heading that is at most one level higher */
  const spots = (rest, v, lev) => { const top = Math.min(...rest.filter((x) => !isWall(x)).map(lev), v); return rest.map((_, i) => i).filter((i) => lev(rest[i]) <= v && (v === top ? true : i > 0 && !isWall(rest[i - 1]) && lev(rest[i - 1]) >= v - 1)); };
  /* the headings that moved: those that were dragged (`by`) if that explains the new order, else all but the longest run that kept its order */
  const moved = (seq, o, by = []) => { const w = (l) => l.filter((x) => !by.includes(x)).join(); if (by.length && w(seq) === w(o)) return new Set(o.filter((x) => by.includes(x))); const at = o.map((x) => seq.indexOf(x)), n = at.map(() => 1), from = at.map(() => -1); let b = 0; at.forEach((v, i) => { for (let j = 0; j < i; j++) if (at[j] < v && n[j] + 1 > n[i]) { n[i] = n[j] + 1; from[i] = j; } if (n[i] > n[b]) b = i; }); const keep = new Set(); for (let i = o.length ? b : -1; i >= 0; i = from[i]) keep.add(o[i]); return new Set(o.filter((x) => !keep.has(x) && !isWall(x))); };
  return { parts, fit, put, whole, unit, spots, moved, isWall, isBib };
})();
/* The text of a version is one database document, at most 256 KB. Only a long one is stored compressed: {at, label, next, z} instead of {.., tex, blocks}, z = base64 of the gzipped JSON {tex, blocks} */
const LONG = { max: 2e5,
  put: async ({ tex, blocks, ...v }) => { const s = JSON.stringify({ tex, blocks }), b = new Blob([s]); if (b.size < LONG.max) return { ...v, tex, blocks }; const d = new Uint8Array(await new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let t = ''; for (let i = 0; i < d.length; i += 32768) t += String.fromCharCode(...d.subarray(i, i + 32768)); return { ...v, z: btoa(t) }; },
  get: async (v) => (v?.z ? { ...v, ...JSON.parse(await new Response(new Blob([Uint8Array.from(atob(v.z), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text()) } : v) };
