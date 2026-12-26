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
