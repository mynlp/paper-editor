/* Find and replace in the text a reader sees, done on the LaTeX behind it: commands, formulas, citations, labels and comments are never matched, so they cannot be broken. No page code here. */
const FIND = (() => {
  const CMD = /^(textit|emph|textbf|texttt|underline|paragraph)$/, GROUP = /^\{\\(bf|bfseries|em|it|itshape|tt|ttfamily|sl)\s+/, GAP = '\ufffc';
  /* commands whose last argument is text that is printed */
  const LAST = /^(footnote|multicolumn|multirow|makecell|shortstack|textsc|textsf|textnormal|textrm|text|rotatebox|resizebox|scalebox|textcolor|colorbox|parbox|raisebox|mbox|fbox)$/;
  const same = (c) => (c === '\u00a0' ? ' ' : c === '“' || c === '”' ? '"' : c === '‘' || c === '’' ? "'" : c), low = (c) => { const l = c.toLowerCase(); return l.length === 1 ? l : c; }, WORD = /[\p{L}\p{N}_]/u;
  /* the printed characters of a LaTeX text and where each one stands: c[i] comes from tex.slice(a[i], z[i]); k[i] = number of the chip (a command the page shows as one piece) it is inside, or -1. Follows TEX.render; raw = figures and tables, which the page does not show as text */
  const flat = (tex, raw) => {
    const U = { c: [], a: [], z: [], k: [] }; let chips = 0; const add = (c, a, z, k) => { U.c.push(c); U.a.push(a); U.z.push(z); U.k.push(k); };
    const go = (i, n, chip) => {
      const piece = (at) => { const k = chip >= 0 ? chip : chips++; add(GAP, at, at, k); return k; };
      while (i < n) {
        const c = tex[i];
        if (c === '\\') {
          if ('%&_#'.includes(tex[i + 1])) { add(tex[i + 1], i, i + 2, chip); i += 2; continue; }
          const m = /^\\([a-zA-Z]+)\*?/.exec(tex.slice(i, i + 60)); if (!m) { piece(i); i += 2; if (raw && tex[i] === '[') i = tex.indexOf(']', i) + 1 || i; continue; }
          let j = i + m[0].length, arg = null; if (CMD.test(m[1]) && tex[j] === '{') { const e = TEX.end(tex, j); if (e > 0) { go(j + 1, e - 1, chip); i = e; continue; } }
          if (raw && tex[j] === '(') j = tex.indexOf(')', j) + 1 || j;
          while (tex[j] === '[' || tex[j] === '{') { const e = tex[j] === '[' ? tex.indexOf(']', j) + 1 : TEX.end(tex, j); if (e <= 0) break; if (tex[j] === '{') arg = [j + 1, e - 1]; j = e; }
          const k = piece(i); if (arg && LAST.test(m[1])) go(...arg, k); i = Math.max(j, i + 1); continue;
        }
        if (c === '{') { const m = GROUP.exec(tex.slice(i, i + 20)), e = m ? TEX.end(tex, i) : -1; if (e > 0) { go(i + m[0].length, e - 1, chip); i = e; continue; } }
        if (c === '$') { let j = i + 1; while (j < n && tex[j] !== '$') j += tex[j] === '\\' ? 2 : 1; if (j < n) { piece(i); i = j + 1; continue; } }
        if (raw) { if (c === '%') { piece(i); i = tex.indexOf('\n', i); if (i < 0) return; continue; } if ('&{}'.includes(c)) { piece(i); i++; continue; } if (/\s/.test(c)) { let j = i; while (j < n && /\s/.test(tex[j])) j++; add(' ', i, j, chip); i = j; continue; } }
        const t = tex.startsWith('---', i) ? ['—', 3] : tex.startsWith('--', i) ? ['–', 2] : tex.startsWith('``', i) ? ['“', 2] : tex.startsWith("''", i) ? ['”', 2] : [c === '~' ? '\u00a0' : c, 1]; add(t[0], i, i + t[1], chip); i += t[1];
      }
    };
    go(0, tex.length, -1); U.s = U.c.map(same).join(''); U.l = U.c.map((c) => low(same(c))).join(''); return U;
  };
  /* what is typed in the find box means the same as in the text */
  const query = (q) => q.replace(/---/g, '—').replace(/--/g, '–').replace(/\s+/g, ' ').split('').map(same).join('');
  /* [{s, e: characters of flat(), a: place in the LaTeX, at: [start, end] of every character there, k}] */
  const pieces = (at) => { const o = []; for (const [a, z] of at) { const r = o.at(-1); if (r && r[1] === a) r[1] = z; else o.push([a, z]); } return o; }, PLAIN = /[\p{L}\p{N} ,.;:()-]/u;
  const find = (U, q, { cs, word } = {}) => {
    q = query(q); const out = [], T = cs ? U.s : U.l; if (!cs) q = q.split('').map(low).join(''); if (!q) return out;
    for (let i = T.indexOf(q); i >= 0; i = T.indexOf(q, i)) {
      const e = i + q.length; if (word && ((WORD.test(q[0]) && i && WORD.test(T[i - 1])) || (WORD.test(q.at(-1)) && e < T.length && WORD.test(T[e])))) { i++; continue; }
      const at = []; for (let j = i; j < e; j++) at.push([U.a[j], U.z[j]]); out.push({ s: i, e, a: U.a[i], at, k: U.k[i], was: U.c.slice(i, e).join('') }); i = e;
    }
    return out;
  };
  /* “Concept map” found with “concept map” keeps its capital */
  const shape = (was, q, to, cs) => (!cs && /^\p{Lu}/u.test(was) && /^\p{Ll}/u.test(q) && was !== was.toUpperCase() ? to.replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : to);
  const replace = (tex, l, q, to, { cs } = {}) => {
    let across = false; for (const m of [...l].sort((x, y) => y.a - x.a)) {
      let t = shape(m.was, q, to, cs), at = m.at, w = m.was; if (pieces(at).length > 1) { across = true;        // part of it is bold or in a heading: what stays the same stays where it is
        let n = 0; while (n < w.length && n < t.length && w.at(-1 - n) === t.at(-1 - n) && PLAIN.test(w.at(-1 - n))) n++; let p = 0; while (p < w.length - n && p < t.length - n && w[p] === t[p] && PLAIN.test(w[p])) p++; t = t.slice(p, t.length - n); at = p + n < w.length ? at.slice(p, w.length - n) : [p ? [at[p - 1][1], at[p - 1][1]] : [at[0][0], at[0][0]]]; }
      pieces(at).reverse().forEach(([a, z], i, R) => { tex = tex.slice(0, a) + (i === R.length - 1 ? glue(tex.slice(0, a), TEX.esc(t)) : '') + tex.slice(z); }); }
    return across ? tex.replace(/\\(textit|emph|textbf|texttt|underline)\{\}/g, '') : tex;
  };
  /* a word right behind a command without braces would become part of its name */
  const glue = (before, s) => (/\\[a-zA-Z]+$/.test(before) && /^[a-zA-Z]/.test(s) ? '{}' + s : s);
  return { flat, find, replace };
})();
