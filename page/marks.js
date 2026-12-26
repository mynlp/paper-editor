/* The same words in the text of the page and in the PDF: for selecting in the PDF and for showing on both sides what a comment is about. Works word by word. No page code here. */
const MARK = (() => {
  const GAP = '\ufffc', norm = (w) => w.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  /* the characters of a paragraph on the page: s, and p[i] = [text node, place in it] or [formula, null]; a formula counts as one character */
  const text = (el) => { const p = []; let s = ''; const go = (n) => { for (const c of n.childNodes) if (c.nodeType === 3) { for (let i = 0; i < c.length; i++) if (c.data[i] !== '\u200b') { p.push([c, i]); s += c.data[i]; } } else if (c.classList?.contains('math')) { p.push([c, null]); s += GAP; } else go(c); }; if (el) go(el); return { s, p }; };
  const range = (T, s, e) => { const r = document.createRange(), [a, i] = T.p[s], [z, j] = T.p[e - 1]; if (i == null) r.setStartBefore(a); else r.setStart(a, i); if (j == null) r.setEndAfter(z); else r.setEnd(z, j + 1); return r; };
  const trim = (T, s, e) => { while (s < e && /\s/.test(T.s[s])) s++; while (e > s && /\s/.test(T.s[e - 1])) e--; return s < e ? [s, e] : null; };
  /* [start, end] of what a selection covers */
  const offsets = (T, r) => { let s = -1, e = -1; T.p.forEach(([n, i], k) => { if (i == null ? r.intersectsNode(n) : r.comparePoint(n, i) >= 0 && r.comparePoint(n, i + 1) <= 0) { if (s < 0) s = k; e = k + 1; } }); return s < 0 ? null : trim(T, s, e); };
  /* the printed words of a paragraph in reading order: {pg, r: [x0, y0, x1, y1] as parts of the page, line}; P from PAPER.words, areas of this paragraph */
  const words = (P, areas) => {
    const out = []; let line = 0;
    for (const a of areas) { const p = P[a[0] - 1]; if (!p) continue; const { W = 595.28, H = 841.89 } = p, mid = (w) => (w[1] + w[3]) / 2, rows = [];
      p.filter((w) => a[1] * W - 2 < (w[0] + w[2]) / 2 && (w[0] + w[2]) / 2 < a[3] * W + 2 && a[2] * H < mid(w) && mid(w) < a[4] * H).sort((u, v) => mid(u) - mid(v)).forEach((w) => { const z = rows.at(-1); if (z && mid(w) - z[0] < 6) z[1].push(w); else rows.push([mid(w), [w]]); });
      for (const [, l] of rows) { line++; l.sort((u, v) => u[0] - v[0]).forEach((w) => out.push({ pg: a[0], r: [w[0] / W, w[1] / H, w[2] / W, w[3] / H], t: w[4], line })); } }
    return out;
  };
  /* gives every printed word its place [a, z] in the text; words without a counterpart (formulas, changed words) get the gap between their neighbours */
  const align = (T, W) => {
    const S = [...T.s.matchAll(/[^\s\u00a0–—\ufffc]+/g)].map((m) => [norm(m[0]), m.index, m.index + m[0].length]).filter((x) => x[0]), Q = [], own = [];
    W.forEach((w, i) => { w.a = w.z = null; w.t.split(/[–—]+/).forEach((x, k) => { const t = norm(x), o = W[i - 1]; if (!t) return; if (!k && Q.length && o && o.line === w.line - 1 && o.t.endsWith('-') && own.at(-1).at(-1) === i - 1) { Q[Q.length - 1] += t; own.at(-1).push(i); } else { Q.push(t); own.push([i]); } }); });
    for (const [a, b, n] of PAPER.equal(S.map((x) => x[0]), Q)) for (let k = 0; k < n; k++) for (const i of own[b + k]) { const w = W[i], [, s, e] = S[a + k]; w.a = w.a == null ? s : Math.min(w.a, s); w.z = Math.max(w.z ?? 0, e); }
    let last = 0; W.forEach((w) => { w.fit = w.a != null; if (w.fit) last = w.z; else w.a = last; }); let next = T.s.length; for (let i = W.length - 1; i >= 0; i--) { const w = W[i]; if (w.fit) next = w.a; else w.z = Math.max(w.a, next); } return W;
  };
  const pick = (W, s, e) => W.filter((w) => w.a < e && w.z > s);
  /* words -> one box per line: [page, x0, y0, x1, y1] */
  const boxes = (l) => { const o = []; let q = null; for (const w of l) { const z = o.at(-1); if (z && q === w.line) { z[1] = Math.min(z[1], w.r[0]); z[2] = Math.min(z[2], w.r[1]); z[3] = Math.max(z[3], w.r[2]); z[4] = Math.max(z[4], w.r[3]); } else o.push([w.pg, ...w.r]); q = w.line; } return o; };
  /* a comment remembers where its words stood and a short check number of them, so they are found again after the text around them has changed */
  const hash = (s) => { let h = 0x811c9dc5; for (const c of s.replace(/\s/g, ' ')) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return h.toString(36); };
  const again = (T, s, n, h) => { for (let d = 0; d <= T.s.length; d++) for (const i of d ? [s - d, s + d] : [s]) if (i >= 0 && i + n <= T.s.length && hash(T.s.slice(i, i + n)) === h) return i; return -1; };
  return { text, range, trim, offsets, words, align, pick, boxes, hash, again };
})();
