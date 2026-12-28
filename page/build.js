/* From main.tex, the .aux file and the finished PDF to the data of this page: blocks, their places in the PDF, sentences, labels, citations. A place is found by its words, for any page size, with one or two columns. No page code here. */
const PAPER = (() => {
  const end = (s, i) => { const e = TEX.end(s, i); if (e < 0) throw { code: 'braces', near: s.slice(i, i + 80) }; return e; };
  const RAW = /^\\begin\{(figure|table|wrapfigure|wraptable|sidewaysfigure|sidewaystable|longtable|algorithm|equation|align|alignat|flalign|gather|multline|eqnarray|displaymath|subequations|tabular|tabularx|algorithmic|verbatim|lstlisting|minted|tikzpicture|tcolorbox|strip|thebibliography|comment)(\*?)\}|^(\\\[|\$\$)/, MATH = /^(equation|align|alignat|flalign|gather|multline|eqnarray|displaymath|subequations)$/, HEAD = /^\\(section|subsection|subsubsection)(\*?)\s*(?:\[[^\]]*\])?\{/, LEVEL = { section: 1, subsection: 2, subsubsection: 3 };
  /* a line that only gives LaTeX an order: begin / end of an environment, a bracket, a comment, or a command that prints nothing itself */
  const PRINTS = /^\\(text\w*|emph|underline|paragraph|subparagraph|cite\w*|[Cc]ref|autoref|ref|eqref|url|href|LaTeX|TeX|footnote|citet|citep|S)\b/, order = (s) => !s.trim() || s[0] === '%' || /^\\(def|let|gdef|edef|newcommand|renewcommand|providecommand|newif|setcounter|addtocounter|makeatletter|makeatother)\b/.test(s) || /^\\(begin|end)\{/.test(s) || /^[\s{}\]]+$/.test(s) || /^\{\s*\\[a-zA-Z]+\s*$/.test(s) || (/^\\[a-zA-Z@]+\*?(\s*(\[[^\]]*\]|\{([^{}]|\{[^{}]*\})*\}|=?-?[\d.]+\s*(pt|in|cm|mm|ex|em)(\s*(plus|minus)\s*[\d.]+\s*(pt|in|cm|mm|ex|em))*))*\s*(%.*)?$/.test(s) && !PRINTS.test(s));
  const depth = (s) => { let d = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '\\') i++; else if (s[i] === '%') { i = s.indexOf('\n', i); if (i < 0) break; } else if (s[i] === '{') d++; else if (s[i] === '}') d--; } return d; };
  /* blocks whose pre + tex + post give main.tex back; `fixed` ones are never shown. tools/pack.py brings a paper into the form this expects: a paragraph is one line, environments and headings start a line */
  const parse = (t) => {
    const out = [], add = (kind, tex, pre = '', post = '', k = {}) => out.push({ kind, pre, tex, post, ...k }), fixed = (s) => s && add('fixed', '', s);
    const b = t.indexOf('\\begin{document}'); if (b < 0) throw { code: 'nodoc' }; let at = 0; const tm = /^[ \t]*\\(?:icml)?title\s*(?:\[[^\]]*\])?\{/m.exec(t);
    if (tm) { const i = tm.index + tm[0].length - 1, j = end(t, i); fixed(t.slice(0, i + 1)); add('title', t.slice(i + 1, j - 1)); at = j - 1; }
    /* the authors and everything else before the abstract stay LaTeX */
    const from = Math.max(at, b), rest = t.slice(from), a0 = rest.search(/^[ \t]*\\begin\{abstract\}/m), a1 = rest.search(/^[ \t]*\\maketitle/m), a2 = rest.search(/^[ \t]*\\section/m), nl0 = rest.indexOf('\n') + 1, go = from + (a0 >= 0 && (a2 < 0 || a0 < a2) ? a0 : a1 >= 0 ? a1 : nl0); fixed(t.slice(at, go));
    const L = t.slice(go).match(/[^\n]*\n|[^\n]+$/g) || []; let n = 0;
    while (n < L.length) {
      const line = L[n], s = line.replace(/\n$/, ''), nl = line.slice(s.length); let m = s.match(RAW);
      if (/^\\end\{document\}/.test(s)) { fixed(L.slice(n).join('')); break; }
      if (m) {
        let e = n; const z = m[3] ? (m[3] === '$$' ? '$$' : '\\]') : `\\end{${m[1]}${m[2]}}`; if (m[3] === '$$' ? !/\S.*\$\$/.test(s.slice(2)) : !s.includes(z)) { e++; while (e < L.length && !L[e].includes(z)) e++; } if (e === L.length) throw { code: 'noend', near: s };
        const k = L.slice(n, e + 1).join(''), body = k.replace(/\n+$/, ''); n = e + 1; if (m[1] === 'thebibliography' || m[1] === 'comment') { fixed(k); continue; } const env = m[3] || MATH.test(m[1]) ? 'equation' : /table|tabular/.test(m[1]) ? 'table' : /^algorithm/.test(m[1]) ? 'algorithm' : 'figure';
        const o = k.replace(/\\begin\{(sub(?:figure|table))\}[\s\S]*?\\end\{\1\}/g, (x) => ' '.repeat(x.length)); /* the parts of a figure have captions and labels of their own */
        const c = env === 'equation' ? null : /\\caption\s*(?:\[[^\]]*\])?\{/.exec(o); if (!c) { add('raw', body, '', k.slice(body.length), { env, wide: !!m[2], bare: env !== 'equation' }); continue; }
        const q = c.index + c[0].length - 1, ce = end(k, q), label = k.slice(ce).match(/\\label\{([^}]*)\}/)?.[1] || o.match(/\\label\{([^}]*)\}/)?.[1] || '';
        add('raw', k.slice(0, c.index), '', '', { env, wide: !!m[2] || m[1] === 'strip', label }); add('caption', k.slice(q + 1, ce - 1), k.slice(c.index, q + 1), k.slice(ce - 1), { env, label }); continue;
      }
      n++;
      if ((m = s.match(HEAD)) && depth(s) === 0) { const e = end(s, m[0].length - 1); add('head', s.slice(m[0].length, e - 1), m[0], s.slice(e - 1) + nl, { level: LEVEL[m[1]], star: !!m[2] }); continue; }
      if ((m = s.match(/^\\item(\[[^\]]*\])?\s+(?=\S)/))) { add('li', s.slice(m[0].length), m[0], nl); continue; }
      if (/^\s*\\begin\{abstract\}/.test(s)) { add('fixed', '', line, '', { mark: 'abstract' }); continue; } if (/^\s*\\appendix\b/.test(s)) { add('fixed', '', line, '', { mark: 'appendix' }); continue; }
      if (order(s)) { fixed(line); continue; }
      /* braces that close some lines further down: one piece of LaTeX */
      if (depth(s) > 0) { let e = n, k = line; while (e < L.length && depth(k) > 0) k += L[e++]; if (depth(k) !== 0) { fixed(line); continue; } n = e; const body = k.replace(/\n+$/, ''); add('raw', body, '', k.slice(body.length), { env: 'figure', bare: true }); continue; }
      const p = out.at(-1), q = out.findLast((x) => x.kind !== 'fixed' || x.mark || /^\\end\{abstract/.test(x.pre)); add('para', s, '', nl, { abstract: !!q && (q.mark === 'abstract' || !!q.abstract), join: p?.kind === 'para' && p.post === '\n' });
    }
    if (out.map((x) => x.pre + x.tex + x.post).join('') !== t) throw { code: 'roundtrip' }; return out;
  };
  /* Python's difflib (no junk): [start in a, start in b, length] of the equal runs */
  const equal = (a, b) => {
    const at = new Map(); for (let j = 0; j < b.length; j++) at.has(b[j]) ? at.get(b[j]).push(j) : at.set(b[j], [j]); const out = [], q = [[0, a.length, 0, b.length]];
    while (q.length) {
      const [al, ah, bl, bh] = q.pop(); let bi = al, bj = bl, bk = 0, J = new Map();
      for (let i = al; i < ah; i++) { const N = new Map(); for (const j of at.get(a[i]) || []) { if (j < bl) continue; if (j >= bh) break; const k = (J.get(j - 1) || 0) + 1; N.set(j, k); if (k > bk) [bi, bj, bk] = [i - k + 1, j - k + 1, k]; } J = N; }
      if (bk) { out.push([bi, bj, bk]); if (al < bi && bl < bj) q.push([al, bi, bl, bj]); if (bi + bk < ah && bj + bk < bh) q.push([bi + bk, ah, bj + bk, bh]); }
    }
    return out.sort((x, y) => x[0] - y[0]);
  };
  const ratio = (a, b) => (a.length + b.length ? (2 * equal(a, b).reduce((s, x) => s + x[2], 0)) / (a.length + b.length) : 1);
  /* a paragraph keeps its id: same text first, then the most similar text between the same neighbours; new text gets a new number, never one used before */
  const ids = (blocks, old, next) => {
    const N = blocks.filter((x) => x.kind !== 'fixed'), key = (x) => x.kind + '|' + x.tex, E = equal(old.map(key), N.map(key)); let a = 0, b = 0;
    /* the same text at another place: a section that was moved */ const ranO = new Set(E.flatMap(([i, , k]) => Array.from({ length: k }, (_, q) => i + q))), ranN = new Set(E.flatMap(([, j, k]) => Array.from({ length: k }, (_, q) => j + q))), left = old.filter((_, i) => !ranO.has(i)), used = new Set(); N.forEach((x, j) => { if (ranN.has(j) || !x.tex.trim()) return; const o = left.find((y) => !used.has(y) && key(y) === key(x)); if (o) { used.add(o); x.id = o.id; } });
    for (const [i, j, k] of [...E, [old.length, N.length, 0]]) {
      let free = old.slice(a, i).filter((o) => !used.has(o)); for (; b < j; b++) { if (N[b].id) continue; const c = free.filter((o) => o.kind === N[b].kind).map((o) => [ratio(o.tex, N[b].tex), o]).sort((x, y) => y[0] - x[0])[0]; if (c && c[0] > 0.45) { N[b].id = c[1].id; free = free.slice(free.indexOf(c[1]) + 1); } }
      for (let q = 0; q < k; q++) N[j + q].id = old[i + q].id; a = i + k; b = j + k;
    }
    for (const x of N) if (!x.id) x.id = 'b' + String(next++).padStart(3, '0'); return next;
  };
  const LATIN = [['\\o ', 'ø'], ['\\v ci', 'či'], ["\\'c", 'ć'], ['~', ' '], ['\\ ', ' '], ['\\&', '&'], ['\\"o', 'ö'], ['\\"u', 'ü'], ['\\"a', 'ä'], ["\\'e", 'é'], ["\\'a", 'á'], ["\\'o", 'ó'], ["\\'\\i", 'í'], ['\\c c', 'ç']];
  const clean = (s) => { s = s.replace(/\{\\o\}|\\o(?:\s+|\{\})/g, 'ø').replace(/\\v\s*\{?c\}?/g, 'č'); for (const [a, b] of LATIN) s = s.replaceAll(a, b); return s.replace(/[{}]/g, ''); };
  const short = (a) => { const l = a.split(/\s+and\s+/).map((x) => x.trim()).filter(Boolean).map((x) => clean(!x.includes(',') && x[0] !== '{' ? x.replace(/^.*\s/, '') : x.split(',')[0].trim())).filter((x) => x !== 'others'); if (/\band\s+others\b/.test(a)) l.push('others'); return l.length === 1 ? l[0] : !l.length ? '' : l.length === 2 && l[1] !== 'others' ? l.join(' and ') : l[0] + ' et al.'; };
  const bibList = (t) => { const E = parseBib(t); if (!E) throw { code: 'bib' }; return E.map(({ key, f }) => [key, short(f.author || ''), f.year || '', clean(f.title || ''), clean(f.booktitle || f.journal || f.howpublished || f.publisher || ''), clean(f.author || '')]); };
  /* numbers of the labels and texts of the citations */
  const aux = (a) => {
    const lab = {}, cite = {}; for (const m of a.matchAll(/\\newlabel\{([^}]+)\}\{\{([^{}]*)\}\{(\d+)\}/g)) lab[m[1]] = m[2];
    for (const m of a.matchAll(/\\bibcite\{([^}]+)\}\{/g)) { const i = m.index + m[0].length - 1, g = a.slice(i + 1, end(a, i) - 1), q = []; for (let k = 0; k < g.length; ) if (g[k] === '{') { const e = end(g, k); q.push(g.slice(k + 1, e - 1)); k = e; } else k++; cite[m[1]] = q.length > 2 ? [clean(q[2]), clean(q[1]), q[0]] : [g.replace(/[{}]/g, ''), '', g.replace(/[{}]/g, '')]; }
    const types = {}; for (const m of a.matchAll(/\\newlabel\{([^}]+)@cref\}\{\{\[([a-z]+)\]/g)) types[m[1]] = m[2][0].toUpperCase() + m[2].slice(1); return { lab, cite, types };
  };
  /* what the page shows, block by block */
  const show = (B, lab) => {
    const out = []; let heads = [0, 0, 0], app = false; const NAME = { figure: 'Figure ', table: 'Table ', algorithm: 'Algorithm ' };
    for (const x of B) {
      if (x.mark === 'abstract') out.push({ kind: 'label', text: 'Abstract' }); if (x.mark === 'appendix') { app = true; heads = [0, 0, 0]; } if (x.kind === 'fixed') continue; const y = { id: x.id, kind: x.kind, tex: x.tex };
      if (x.kind === 'head') { y.level = x.level; if (!x.star && !lab['@bare']?.has(x.level)) { heads = heads.map((v, i) => (i < x.level - 1 ? v : i === x.level - 1 ? v + 1 : 0)); y.num = [app ? String.fromCharCode(64 + heads[0]) : heads[0], ...heads.slice(1, x.level)].join('.'); } }
      if (x.abstract || x.join) y.cls = x.abstract ? 'abstract' : 'join'; if (x.env) y.env = x.env; if (x.kind === 'caption') y.num = (NAME[x.env] || 'Figure ') + (lab[x.label] ?? '');
      if (x.kind === 'raw' && x.env !== 'equation') y.wide = x.wide; if (x.kind === 'raw' && x.env === 'equation') { const l = x.tex.match(/\\label\{([^}]+)\}/); y.num = l ? lab[l[1]] ?? '' : ''; } if (x.bare) y.bare = true;
      out.push(y);
    }
    return out;
  };
  /* the labels of every block: {block id: [labels]}; a label outside a figure, table or formula belongs to the heading above it */
  const where = (B) => { const o = {}; let h = null; for (const x of B) { if (x.kind === 'head') h = x; const l = [...(x.pre + x.tex + x.post).replace(/(^|[^\\])%[^\n]*/g, '$1').matchAll(/\\label\{([^}]*)\}/g)].map((m) => m[1]); if (!l.length) continue; let y = x.kind === 'caption' || x.kind === 'raw' ? x : h; if (x.kind === 'raw' && x.env !== 'equation') { const c = B[B.indexOf(x) + 1]; if (c?.kind === 'caption' && c.label === x.label) y = c; } if (y) (o[y.id] ??= []).push(...l); } return o; };
  const norm = (w) => w.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const plain = (s, lab, cite) => s.replace(/\\[a-zA-Z]*cite([a-z]*)\*?(?:\[[^\]]*\])*\{([^}]*)\}/g, (_, k, l) => l.split(',').map((x) => (cite[x.trim()] || ['', '']).slice(0, 2).join(' ')).join(' ')).replace(/(^|[^\\])%[^\n]*/g, '$1').replace(/\\(?:eq|c|C|auto|page|name)?ref\{([^}]*)\}/g, (_, l) => lab[l] ?? '').replace(/\\[a-zA-Z]+\*?|[{}$]/g, ' ').replaceAll('\\', '').split(/[\s~]+|--+/).map(norm).filter(Boolean);
  /* the words of every page in the order LaTeX set them: [x0, y0, x1, y1, text, baseline] in points from the top left corner */
  const words = async (pdf) => {
    const cx = new OffscreenCanvas(8, 8).getContext('2d'); cx.font = '20px "Times New Roman",Times,"STIX Two Text",serif'; const wd = new Map(), width = (s) => { let v = wd.get(s); if (v == null) wd.set(s, (v = cx.measureText(s).width)); return v; };
    return Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => {
      const pg = await pdf.getPage(i + 1), h = pg.view[3], out = []; out.W = pg.view[2]; out.H = h; let glue = false;
      for (const it of (await pg.getTextContent()).items) {
        const [a, b, , , x, y] = it.transform, fs = Math.abs(a); if (!it.str) { if (it.hasEOL) glue = false; continue; } if (Math.abs(b) > 0.01 * fs || !fs) { glue = false; continue; }
        const all = width(it.str) || 1, k = it.width / all; let p = 0;
        for (const m of it.str.matchAll(/\S+/g)) { const u = x + width(it.str.slice(0, m.index)) * k, v = u + width(m[0]) * k, l = out.at(-1); if (glue && !m.index && l && Math.abs(l[5] - (h - y)) < 5 && u - l[2] < 0.12 * fs && u - l[2] > -2) { l[2] = v; l[4] += m[0]; l[1] = Math.min(l[1], h - y - 0.75 * fs); l[3] = Math.max(l[3], h - y + 0.22 * fs); } else out.push([u, h - y - 0.75 * fs, v, h - y + 0.22 * fs, m[0], h - y]); p = m.index + m[0].length; }
        glue = p === it.str.length && !it.hasEOL;
      }
      return out;
    })).then(frame);
  };
  /* heading levels that LaTeX prints without a number: their lines for the table of contents have no \numberline, or secnumdepth is lower (AAAI writes no such lines) */
  const bare = (a, tex, extra) => { const n = {}, d = [...tex.slice(0, tex.indexOf('\\begin{document}')).matchAll(/^[^%\n]*\\setcounter\s*\{secnumdepth\}\s*\{(-?\d)\}/gm)].at(-1) || extra.match(/^\s*\\setcounter\s*\{secnumdepth\}\s*\{(-?\d)\}/m); for (const m of a.matchAll(/\\contentsline \{((?:sub)*)section\}\{(\\numberline)?/g)) { const l = m[1].length / 3 + 1; n[l] ||= !!m[2]; } return new Set([1, 2, 3].filter((l) => n[l] === false || (n[l] === undefined && d && l > +d[1]))); };
  const quant = (l, q) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  /* the text area (l, r), the line between two columns (m), and which pages have two; the line numbers of a review version go away */
  const frame = (P) => {
    const num = (w) => /^\d{1,4}$/.test(w[4]), full = P.map((p) => p.filter((w) => !num(w))).filter((p) => p.length > 120), use = full.length ? full : P.map((p) => p.filter((w) => !num(w))).filter((p) => p.length), l = quant(use.map((p) => quant(p.map((w) => w[0]), 0.015)), 0.15) - 1, r = quant(use.map((p) => quant(p.map((w) => w[2]), 0.985)), 0.8) + 1, m = (l + r) / 2;
    const Q = P.map((p) => { const o = p.filter((w) => !(num(w) && ((w[0] + w[2]) / 2 < l - 2 || (w[0] + w[2]) / 2 > r + 2)) && w[3] < 0.955 * p.H && w[1] > 0.043 * p.H); o.W = p.W; o.H = p.H; o.l = l; o.r = r; o.m = m; return o; });
    for (const o of Q) {
      const rows = new Map(); for (const w of o) { const k = Math.round(w[5] / 2); (rows.get(k) || rows.set(k, []).get(k)).push(w); } let one = 0, two = 0;
      for (const ws of rows.values()) { if (ws.some((w) => w[0] < m - 1 && w[2] > m + 1)) { one++; continue; } const a = Math.max(-1, ...ws.filter((w) => w[2] <= m + 1).map((w) => w[2])), b = Math.min(1e9, ...ws.filter((w) => w[0] >= m - 1).map((w) => w[0])); if (a > 0 && b < 1e9) b - a > 9 ? two++ : one++; else if (a > m - 40 || (b < 1e9 && b < m + 40)) two++; }
      o.two = two > one; o.rows = rows.size;
    }
    const big = Q.filter((o) => o.two); const c0 = big.length ? quant(big.flatMap((o) => o.filter((w) => w[2] <= m + 1).map((w) => w[2])), 0.985) : m, c1 = big.length ? quant(big.flatMap((o) => o.filter((w) => w[0] >= m - 1).map((w) => w[0])), 0.015) : m; for (const o of Q) { o.c0 = Math.min(c0, m); o.c1 = Math.max(c1, m); } return Q;
  };
  const bounds = (L) => L.reduce((o, r) => [Math.min(o[0], r[0]), Math.min(o[1], r[1]), Math.max(o[2], r[2]), Math.max(o[3], r[3])], [1e9, 1e9, -1, -1]);
  /* [page, x0, y0, x1, y1, id] (parts of the page) of every block: each printed line belongs to the block that most of its runs of three words come from */
  const areas = (vis, num, P, lab, cite) => {
    const L = []; P.forEach((ws, pi) => { let l = null; for (const w of ws) { if (l && Math.abs(w[5] - l.y) < 5 && w[0] > l.x1 - 4 && w[0] - l.x1 < 60 && !(ws.two && l.x1 < ws.m && w[0] > ws.m)) { l.w.push(w); l.x1 = w[2]; } else L.push((l = { pg: pi + 1, y: w[5], x1: w[2], w: [w] })); } });
    const T = [], own = L.map(() => new Map()); L.forEach((l, i) => { l.t = []; l.w.forEach((w, wi) => w[4].split(/[–—]+/).forEach((s) => { const t = norm(s); if (!t) return; l.t.push(t); const z = T.at(-1), pr = L[i - 1]; if (!wi && z && pr && z.l.at(-1) === i - 1 && pr.w.at(-1)[4].endsWith('-')) { z.t += t; z.l.push(i); } else T.push({ t, l: [i] }); })); });
    const S = vis.map((x, i) => (x.kind === 'raw' ? [] : [...(num[i] ? num[i].split(' ').map(norm) : []), ...plain(x.tex, lab, cite)])), idx = new Map(); S.forEach((s, i) => { for (let j = 0; j + 2 < s.length; j++) { const k = s[j] + ' ' + s[j + 1] + ' ' + s[j + 2]; idx.has(k) ? idx.get(k).add(i) : idx.set(k, new Set([i])); } });
    const fixedTo = new Map(); vis.forEach((x, i) => { if (x.kind !== 'head' && (S[i].length > 3 || !['para', 'li', 'caption'].includes(x.kind))) return; const s = S[i].join(''); if (!s) return; for (let a = 0; a < L.length; a++) { let t = ''; for (let b = a; b < Math.min(a + 3, L.length); b++) { t += L[b].t.join(''); if ((t === s || (x.kind === 'li' && t.replace(/^\d+/, '') === s)) && !fixedTo.has(a)) { for (let c = a; c <= b; c++) fixedTo.set(c, i); return; } if (!s.startsWith(x.kind === 'li' ? t.replace(/^\d+/, '') : t)) break; } } });
    const cr = T.map(() => new Map()); for (let j = 0; j + 2 < T.length; j++) { const c = idx.get(T[j].t + ' ' + T[j + 1].t + ' ' + T[j + 2].t); if (c) for (const i of c) for (let k = 0; k < 3; k++) cr[j + k].set(i, (cr[j + k].get(i) || 0) + 1 / c.size); }
    T.forEach((t, j) => { for (const [i, v] of cr[j]) for (const l of t.l) own[l].set(i, (own[l].get(i) || 0) + v); });
    const top1 = L.map((l, i) => (fixedTo.has(i) ? [fixedTo.get(i), 9] : [...own[i]].sort((a, c) => c[1] - a[1])[0] || [-1, 0])), hit = L.map(() => 0); T.forEach((t, j) => t.l.forEach((l) => { if (cr[j].has(top1[l][0])) hit[l]++; }));
    /* a line that stands alone (a table row or a figure text that repeats words of the paper) has to match almost completely */
    const O = L.map((l, i) => { const [b] = top1[i]; if (b < 0 || fixedTo.has(i)) return b; const near = [i - 2, i - 1, i + 1, i + 2].filter((k) => L[k]?.pg === l.pg && top1[k][0] === b).length, q = hit[i] / Math.max(1, l.t.length); return q >= (near > 1 ? 0.3 : near ? 0.5 : 0.85) ? b : -1; });
    const box = L.map((l) => bounds(l.w)), col = box.map((r, i) => { const p = P[L[i].pg - 1]; return !p.two ? 2 : r[2] <= p.m + 2 ? 0 : r[0] >= p.m - 2 ? 1 : 2; }), X3 = (pg, c) => { const p = P[pg - 1]; return c == 2 ? [p.l, p.r] : c == 1 ? [p.c1, p.r] : [p.l, p.c0]; };
    for (let i = 0; i < L.length; i++) { if (O[i] < 0) continue; let j = i + 1; while (j < L.length && j - i <= 6 && O[j] < 0) j++; if (j > i + 1 && O[j] === O[i] && L[j].pg === L[i].pg && col[j] === col[i] && box[j][1] > box[i][1]) for (let k = i + 1; k < j; k++) O[k] = O[i]; }
    /* the same words twice: of the runs of lines of one block only the longest that shows a part of its text counts */
    const po = new Map(); S.forEach((q, i) => { for (let j = 0; j + 2 < q.length; j++) { const k = i + ' ' + q[j] + ' ' + q[j + 1] + ' ' + q[j + 2]; po.has(k) ? po.get(k).push(j) : po.set(k, [j]); } }); const see = L.map(() => new Set()); for (let j = 0; j + 2 < T.length; j++) { const w = T[j].t + ' ' + T[j + 1].t + ' ' + T[j + 2].t; for (let k = 0; k < 3; k++) for (const l of T[j + k].l) (po.get(O[l] + ' ' + w) || []).forEach((q) => see[l].add(q)); }
    const runs = new Map(); O.forEach((o, i) => { if (o < 0) return; const l = runs.get(o) || runs.set(o, []).get(o), z = l.at(-1); if (z && z.at(-1) === i - 1 && L[i - 1].pg === L[i].pg && (col[i] === col[i - 1] || ['title', 'caption'].includes(vis[o].kind))) z.push(i); else l.push([i]); });
    for (const l of runs.values()) { if (l.length < 2) continue; const got = new Set(); l.sort((a, b) => b.length - a.length).forEach((r, n) => { const q = new Set(r.flatMap((i) => [...see[i]])), old = [...q].filter((x) => got.has(x)).length; if (n && old >= 0.5 * q.size) r.forEach((i) => (O[i] = -1)); else q.forEach((x) => got.add(x)); }); }
    /* a wide block keeps one column number for its short last line */
    const by = new Map(); O.forEach((o, i) => { if (o >= 0) (by.get(o) || by.set(o, []).get(o)).push(i); }); const out = [];
    for (const [o, l] of by) {
      const cnt = {}; l.forEach((i) => (cnt[L[i].pg] = (cnt[L[i].pg] || 0) + 1)); const main = +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0], wide = new Set(l.filter((i) => col[i] === 2).map((i) => L[i].pg)), G = {};
      l.filter((i) => Math.abs(L[i].pg - main) < 4).forEach((i) => { const c = wide.has(L[i].pg) && ['title', 'caption'].includes(vis[o].kind) ? 2 : col[i]; (G[L[i].pg + '|' + c] ??= []).push(box[i]); });
      for (const [k, q] of Object.entries(G)) { const pg = +k.split('|')[0]; q.sort((a, b) => a[1] - b[1]); let cur = [...q[0]]; const c = k.split('|')[1], X = X3(pg, c), put = () => out.push([pg, Math.min(X[0], cur[0]), cur[1] - 1, Math.max(X[1], cur[2]), cur[3] + 1, o]); for (const a of q.slice(1)) { if (a[1] - cur[3] < 14) cur = bounds([cur, a]); else { put(); cur = [...a]; } } put(); }
    }
    const first = (i) => out.filter((r) => r[5] === i).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0], last = (i) => out.filter((r) => r[5] === i).sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[4] - a[4])[0], more = [];
    /* lines of no block that run over the middle of a page with two columns */
    const cross = L.flatMap((l, i) => { const p = P[l.pg - 1], n = L[i + 1]; return p.two && O[i] < 0 && (col[i] === 2 || (n && n.pg === l.pg && O[i + 1] < 0 && Math.abs(n.y - l.y) < 1 && col[i] === 0 && col[i + 1] === 1 && box[i + 1][0] - box[i][2] < 9)) ? [[l.pg, box[i][1], box[i][3]]] : []; });
    vis.forEach((x, i) => {
      if (x.kind !== 'raw') return;
      if (x.env === 'equation' || x.bare) { const a = last(i - 1), z = first(i + 1); if (a && z && a[0] === z[0] && z[2] - a[4] > 6 && Math.abs(a[1] - z[1]) < 60) more.push([a[0], Math.min(a[1], z[1]), a[4] + 1, Math.max(a[3], z[3]), z[2] - 1, i]); return; }
      const c = first(i + 1); if (!c) return; const [pg, a, b, z, bot] = c, p = P[pg - 1], X = x.wide || !p.two ? X3(pg, 2) : a < p.m ? X3(pg, 0) : X3(pg, 1); let top = 0.07 * p.H; for (const r of out) if (r[0] === pg && r[1] < z && r[3] > a && r[4] <= b + 3) top = Math.max(top, r[4]);
      if (!x.wide && p.two) for (const [q, y0, y1] of cross) if (q === pg && y0 < b) top = Math.max(top, y1); // the authors stand above both columns
      if (b - top <= 24) { let low = 0.93 * p.H; for (const r of out) if (r[0] === pg && r[1] < z && r[3] > a && r[2] >= bot - 3 && r[5] !== i + 1) low = Math.min(low, r[2]); if (low - bot > 24) { more.push([pg, X[0], bot + 3, X[1], low - 3, i]); return; } }        // the caption stands above
      if (b - top > 12) more.push([pg, X[0], top + 5, X[1], b - 2, i]);
    });
    /* a heading on the first line of its paragraph (level 3 in AAAI) */
    vis.forEach((x, i) => { const s = S[i].join(''), li = by.get(i + 1)?.[0]; x.runin = false; if (x.kind !== 'head' || by.has(i) || !s || li == null) return; let t = '', n = 0; while (n < L[li].w.length && t.length < s.length) t += norm(L[li].w[n++][4]); if (t !== s || n === L[li].w.length) return; const b = bounds(L[li].w.slice(0, n)); x.runin = true; more.push([L[li].pg, b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1, i]); });
    return [...out, ...more].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(([pg, a, b, c, d, i]) => { const { W, H } = P[pg - 1]; return [pg, +(a / W).toFixed(3), +(b / H).toFixed(3), +(c / W).toFixed(3), +(d / H).toFixed(3), vis[i].id]; });
  };
  /* [page, x0, y0, x1, y1, id, sentence]: the same as rects() in sentences.py */
  const sents = (vis, ar, P, lab, cite) => {
    const by = new Map(), out = []; ar.forEach((a) => (by.get(a[5]) || by.set(a[5], []).get(a[5])).push(a));
    for (const x of [...vis.filter((v) => !v.runin), ...vis.filter((v) => v.runin)]) {
      if (x.kind === 'raw' || !by.has(x.id)) continue; const cut = [...TEX.split(x.tex), x.tex.length], S = [], L = []; for (let k = 0; k + 1 < cut.length; k++) plain(x.tex.slice(cut[k], cut[k + 1]), lab, cite).forEach((w) => S.push([w, k]));
      for (const a of by.get(x.id)) { const { W: W0, H: H0 } = P[a[0] - 1], mid = (w) => (w[1] + w[3]) / 2, rows = []; P[a[0] - 1].filter((w) => a[1] * W0 - 2 < (w[0] + w[2]) / 2 && (w[0] + w[2]) / 2 < a[3] * W0 + 2 && a[2] * H0 < mid(w) && mid(w) < a[4] * H0).sort((u, v) => mid(u) - mid(v)).forEach((w) => { const z = rows.at(-1); if (z && mid(w) - z[0] < 6) z[1].push(w); else rows.push([mid(w), [w]]); }); rows.forEach((r) => L.push([a[0], a, r[1].sort((u, v) => u[0] - v[0])])); }
      const T = [], pos = []; L.forEach(([, , r], li) => r.forEach((w, wi) => w[4].split(/[–—]+/).forEach((p) => { const t = norm(p); if (!t) return; const z = pos.at(-1); if (z && z[0] === li - 1 && !wi && L[li - 1][2].at(-1)[4].endsWith('-') && z[1] === L[li - 1][2].length - 1) T[T.length - 1] += t; else T.push(t); pos.push([li, wi, T.length - 1]); })));
      const at = T.map(() => null); for (const [a, b, n] of equal(S.map((s) => s[0]), T)) for (let k = 0; k < n; k++) at[b + k] = S[a + k][1]; let last = 0; at.forEach((v, k) => { if (v == null) at[k] = last; last = at[k]; });
      const run = new Map(); pos.forEach(([li, wi, t]) => (run.get(li) || run.set(li, []).get(li)).push([wi, at[t]]));
      L.forEach(([pg, a, r], li) => { const seq = run.get(li); if (!seq) return; const parts = []; for (const [wi, k] of seq) { const z = parts.at(-1); if (z && z[0] === k) z[2] = r[wi][2]; else parts.push([k, r[wi][0], r[wi][2]]); }
        const { W: W0, H: H0 } = P[pg - 1]; parts[0][1] = a[1] * W0; parts.at(-1)[2] = Math.max(parts.at(-1)[2], a[3] * W0); for (let i = 0; i + 1 < parts.length; i++) parts[i][2] = parts[i + 1][1]; const y0 = Math.min(...r.map((w) => w[1])) - 0.5, y1 = Math.max(...r.map((w) => w[3])) + 0.5; parts.forEach((p) => out.push([pg, p[1], y0, p[2], y1, x.id, p[0]])); });
    }
    const M = [];
    for (let r of out) { const q = M.at(-1); if (q && q[0] === r[0] && q[5] === r[5] && q[6] === r[6] && Math.abs(q[1] - r[1]) < 1 && Math.abs(q[3] - r[3]) < 1 && r[2] >= q[2] && r[2] - q[4] < 8) { q[4] = r[4]; continue; } if (q && q[0] === r[0] && r[2] - q[4] > 0 && r[2] - q[4] < 6 && r[1] < q[3] && r[3] > q[1]) r = [r[0], r[1], q[4], ...r.slice(3)]; M.push([...r]); }
    return M.map((r) => { const { W, H } = P[r[0] - 1]; return [r[0], +(r[1] / W).toFixed(4), +(r[2] / H).toFixed(4), +(r[3] / W).toFixed(4), +(r[4] / H).toFixed(4), r[5], r[6]]; });
  };
  /* commands the paper defines, for the formulas on the page */
  const macros = (t, used) => {
    const M = {}, re = /\\(?:(?:re|provide)?newcommand|providecommand|DeclareMathOperator)(\*?)\s*\{?\s*\\([A-Za-z]+)\s*\}?\s*(?:\[(\d)\])?(\[[^\]]*\])?\s*(?=\{)|\\def\s*\\([A-Za-z]+)\s*(?:#\d)*(?=\{)/g; let m; t = t.replace(/(^|[^\\])%[^\n]*/g, '$1');
    while ((m = re.exec(t))) { const e = TEX.end(t, re.lastIndex); if (e < 0) continue; const v = t.slice(re.lastIndex + 1, e - 1), k = m[2] || m[5]; if (v.length < 300 && !m[4] && !/@/.test(v)) M['\\' + k] = m[0].startsWith('\\Decl') ? `\\operatorname{${v}}` : v; re.lastIndex = e; }
    const out = {}; let more = used; for (let n = 0; n < 4; n++) { const now = [...new Set(more.match(/\\[A-Za-z]+/g) || [])].filter((k) => k in M && !(k in out)); if (!now.length) break; now.forEach((k) => (out[k] = M[k])); more = now.map((k) => M[k]).join(' '); } return out;
  };
  const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 12);
  /* the main text ends before the first of these, the references or the appendix */
  let AFTER = /^(limitations?|ethic.*|reproducib.*|acknowledge?ments?|(broader )?impact statement|use of (generative ai|llms?|large language models?).*)$/i;
  /* everything together; old = the data the page shows now: pictures of unchanged figures and tables are kept, changed ones are drawn from the PDF (`crop`) */
  const data = async ({ tex, bib, auxText, log, pdf, old, now = {}, extra = '' }) => {
    const B = parse(tex), next = ids(B, old.blocks.filter((b) => b.id).map((b) => (now[b.id] ? { ...b, tex: now[b.id] } : b)), old.next), { lab, cite, types } = aux(auxText), blocks = show(B, { ...lab, '@bare': bare(auxText, tex, extra) }), vis = B.filter((x) => x.kind !== 'fixed'), shown = blocks.filter((b) => b.id), P = await words(pdf), ar = areas(vis, shown.map((b) => b.num), P, lab, cite), se = sents(vis, ar, P, lab, cite), prev = new Map(old.blocks.map((b) => [b.id, b]));
    const seen = (t) => [...t.matchAll(/\\(?:eq)?ref\{([^}]*)\}|\\cite[tp](?:\[[^\]]*\])*\{([^}]*)\}/g)].map((m) => (m[1] ? lab[m[1]] : m[2].split(',').map((k) => (cite[k.trim()] || []).join())) + '').join('|'), was = (t) => [...t.matchAll(/\\(?:eq)?ref\{([^}]*)\}|\\cite[tp](?:\[[^\]]*\])*\{([^}]*)\}/g)].map((m) => (m[1] ? old.labels[m[1]] : m[2].split(',').map((k) => (old.cites[k.trim()] || []).join())) + '').join('|');
    for (const b of shown) { const a = ar.find((r) => r[5] === b.id); b.pos = a ? [a[0], a[2], a[1]] : null; if (b.kind !== 'raw' || b.env === 'equation') continue; const o = prev.get(b.id); if (o?.img && o.tex === b.tex && seen(b.tex) === was(b.tex)) { b.img = o.img; if (o.wh) b.wh = o.wh; } else if (a) b.crop = a.slice(0, 5); }
    const flat = log.replace(/([^\n]{79})\n/g, '$1'), warnings = [...new Set([...flat.matchAll(/(?:Reference|Citation) `[^']+'[^\n]*undefined/g)].map((m) => m[0]))], lim = B.findIndex((x) => (x.kind === 'head' && AFTER.test(x.tex)) || x.mark === 'appendix' || (x.kind === 'fixed' && /\\bibliography\{|\\begin\{thebibliography/.test(x.pre))), stop = lim < 0 ? 1e9 : lim, place = new Map(B.map((x, i) => [x.id, i]));
    const main_end = Math.max(1, ...ar.filter((a) => { const i = place.get(a[5]); return i < stop && !['raw', 'caption'].includes(B[i].kind); }).map((a) => a[0]));
    let p = 0; const index = []; for (const x of B) { p += x.pre.length; if (x.kind !== 'fixed') index.push([x.id, x.kind, p, x.tex.length]); p += x.tex.length + x.post.length; }
    return { D: { size: [P[0]?.W || 612, P[0]?.H || 792], sha: await sha(tex), built: new Date().toISOString(), pages: pdf.numPages, main_end, warnings, next, macros: macros(extra + '\n' + tex.slice(0, tex.indexOf('\\begin{document}')), shown.map((b) => b.tex).join('\n')), labels: Object.fromEntries(Object.entries(lab).filter(([k]) => !k.includes('@'))), where: where(B), cites: cite, types, bib: bibList(bib), areas: ar, sents: se, blocks }, index };
  };
  return { after: (r) => (AFTER = new RegExp(r, 'i')), frame, parse, ids, data, words, areas, sents, aux, show, where, equal, sha };
})();
