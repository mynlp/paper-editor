/* Checks before a submission, all in this browser: from main.tex, references.bib, the log of LaTeX and the PDF. Returns [{level: 'fix' | 'hint', k: text in i18n.js, a: its values, id: block, at: places in the PDF}].
   m = {tex, bib, log, T: pieces of main.tex with their ids, N: data of the page (build.js), page1: words of the first page}; C = content.json (limit, total, forbid, need: from the conference template) */
const CHECK = (() => {
  const LOOSE = /\b(?:TODO|FIXME|TBD|TBA|XXX)\b|\\todo\b|\\(?:answer|justification)TODO|\?\?\?|[Ll]orem ipsum|Title of Your Paper/g, FLOAT = /\\begin\{(figure|table|algorithm|wrapfigure|wraptable|sidewaysfigure|sidewaystable)(\*?)\}[\s\S]*?\\end\{\1\2\}/g;
  /* comments and verbatim become blanks, so that every position stays */
  const blank = (s) => s.replace(/[^\n]/g, ' '), bare = (t) => t.replace(/\\begin\{(verbatim\*?|lstlisting|minted|comment)\}[\s\S]*?\\end\{\1\}/g, blank).replace(/(^|[^\\])%[^\n]*/g, (x, p) => p + blank(x.slice(p.length)));
  const names = (pre) => {
    const out = []; for (const x of pre.matchAll(/\\(?:icml)?author\s*(?:\[[^\]]*\])?\{/g)) { const i = x.index + x[0].length - 1, e = TEX.end(pre, i); if (e < 0) continue; for (const p of pre.slice(i + 1, e - 1).split(/\\\\|\\(?:and|And|AND|quad|qquad)\b|[,&\n]/)) { const n = p.replace(/\$[^$]*\$|\\(?:thanks|footnotemark|textsuperscript|email|texttt)\s*(?:\[[^\]]*\])?(?:\{[^}]*\})?/g, ' ').replace(/\\[a-zA-Z]+|[{}*]/g, ' ').replace(/[\s~]+/g, ' ').trim(); if (/^\p{Lu}[\p{L}.'’-]*(?: \p{L}[\p{L}.'’-]*){1,4}$/u.test(n) && !/\b(author|affiliation|name|institution|lastname\d*|university|department|institute|anonymous|college|school|inc)\b/i.test(n)) out.push(n); } }
    return [...new Set(out)];
  };
  const run = (m, C) => {
    const out = [], tex = bare(m.tex), b0 = tex.indexOf('\\begin{document}'), pre = tex.slice(0, b0), flat = m.log.replace(/([^\n]{79})\n/g, '$1'), start = [0]; for (let i = 0; i < m.tex.length; i++) if (m.tex[i] === '\n') start.push(i + 1);
    const ends = []; let n = 0; for (const x of m.T) ends.push([(n += x.tex.length), x.id, x.kind]); const block = (p) => { let i = ends.findIndex((e) => p < e[0]); if (i < 0) return null; if (ends[i][2] === 'gap') { let j = i; while (j >= 0 && ends[j][2] === 'gap') j--; i = j; } return i < 0 ? null : ends[i][1]; };
    const place = (id) => { const l = m.N.areas.filter((a) => a[5] === id); return l.length ? l.map((a) => a.slice(0, 5)) : undefined; }, add = (level, k, a = [], id = null, at) => out.push({ level, k, a, id, at: at || (id ? place(id) : undefined) }), each = (re, f, from = b0) => { for (const x of tex.matchAll(re)) if (x.index >= from) f(x, block(x.index)); }, once = (l) => { const s = new Set(); return l.filter((x) => !s.has(x) && s.add(x)); };
    /* length */
    if (C.limit && m.N.main_end > C.limit) { const a = m.N.areas.filter((r) => r[0] > C.limit && r[0] <= m.N.main_end && m.N.blocks.find((b) => b.id === r[5] && !['raw', 'caption'].includes(b.kind))); add('fix', 'qlim', [m.N.main_end, C.limit], a[0]?.[5] || null, a.slice(0, 1).map((r) => r.slice(0, 5))); }
    if (C.total && m.N.pages > C.total) add('fix', 'qtot', [m.N.pages, C.total]);
    /* what the conference asks for or forbids */
    for (const [re, name] of C.need || []) if (!new RegExp(re, 'i').test(tex)) add('fix', 'qneed', [name]);
    const pk = [...pre.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)].flatMap((x) => x[1].split(',').map((s) => s.trim())), ban = pk.filter((p) => (C.forbid || []).includes(p)); if (ban.length) add('fix', 'qban', [once(ban).join(', ')]);
    const lay = pk.filter((p) => /^(geometry|fullpage|savetrees|layout|a4wide)$/.test(p) && !ban.includes(p)), len = [...tex.matchAll(/\\(?:setlength|addtolength)\s*\{?\s*\\(textwidth|textheight|columnsep|topmargin|oddsidemargin|evensidemargin|baselineskip)|\\(?:renewcommand|def|linespread)\s*\{?\s*\\?(baselinestretch)/g)].map((x) => '\\' + (x[1] || x[2])); if (lay.length || len.length) add('hint', 'qlay', [once([...lay, ...len]).join(', ')]);
    const neg = []; each(/\\vspace\*?\s*\{\s*-|\\vskip\s*-/g, (x, id) => neg.push(id)); if (neg.length) add('hint', 'qneg', [neg.length], neg.find(Boolean) || null, once(neg.filter(Boolean)).flatMap((id) => place(id) || []));
    /* text over the edge: [points, block] */
    const wide = new Map(), over = [...flat.matchAll(/Overfull \\hbox \(([\d.]+)pt too wide\) (?:in paragraph|in alignment|detected) at lines? (\d+)(?:--(\d+))?([^\n]*(?:\n[^\n]+)?)/g)], b1 = flat.search(/\(\S*main\.bbl/), refs = [];
    for (const x of over) { const pt = +x[1]; if (pt < 3) continue; const a = +x[2], z = +(x[3] || x[2]), src = m.tex.slice(start[a - 1], start[z] ?? m.tex.length).toLowerCase(), w = x[4].replace(/\\\S+/g, ' ').match(/\p{L}{4,}/gu) || []; if (!start[a - 1] && a > 1) continue; if ((w.length && !w.some((v) => src.includes(v.toLowerCase()))) || (!w.length && b1 >= 0 && x.index > b1 && !/\\(begin|end)|&/.test(src))) { refs.push(pt); continue; } let p = start[a - 1]; while (/\s/.test(m.tex[p])) p++; const id = block(p); wide.set(id, Math.max(pt, wide.get(id) || 0)); }
    for (const [id, pt] of [...wide].sort((a, b) => b[1] - a[1])) add(pt > 10 ? 'fix' : 'hint', 'qwide', [(pt * 0.3515).toFixed(1)], id); if (refs.length) add('hint', 'qwref', [refs.length, (Math.max(...refs) * 0.3515).toFixed(1)]);
    for (const x of flat.matchAll(/Float too large for page by ([\d.]+)pt on input line (\d+)/g)) add('fix', 'qbig', [(x[1] * 0.3515).toFixed(1)], block(Math.max(0, start[x[2] - 1] - 2)));
    /* references that lead nowhere */
    const miss = new Map(); for (const x of flat.matchAll(/(Reference|Citation) [`']([^']+)'[^\n]*undefined/g)) miss.set(x[2], x[1]);
    for (const [k, t] of miss) { let id = null; each(/\\[a-zA-Z]*(?:ref|cite[a-z]*)\*?\s*(?:\[[^\]]*\]\s*)*\{([^}]*)\}/g, (x, b) => { if (!id && x[1].split(',').some((s) => s.trim() === k)) id = b; }); add('fix', t === 'Citation' ? 'qcite' : 'qref', [k], id); }
    for (const k of once([...flat.matchAll(/Label [`']([^']+)' multiply defined/g)].map((x) => x[1]))) { let id = null; each(/\\label\{([^}]*)\}/g, (x, b) => { if (x[1] === k) id = b; }); add('fix', 'qdup', [k], id); }
    /* things left over from writing */
    const left = new Map(); each(LOOSE, (x, id) => { left.has(x[0]) ? left.get(x[0]).push(id) : left.set(x[0], [id]); }); for (const [t, l] of left) add('fix', 'qtodo', [t + (l.length > 1 ? ' ×' + l.length : '')], l.find(Boolean) || null, once(l.filter(Boolean)).flatMap((id) => place(id) || []));
    const H = m.N.blocks.filter((b) => b.id); H.forEach((b, i) => { const z = H[i + 1]; if (b.kind === 'head' && (z ? z.kind === 'head' && z.level <= b.level : !/checklist|reference/i.test(b.tex) && false)) add('hint', 'qempty', [b.tex], b.id); });
    /* figures and tables that the text never mentions */
    const used = new Set([...tex.matchAll(/\\[a-zA-Z]*ref\*?\s*\{([^}]*)\}/g)].flatMap((x) => x[1].split(',').map((s) => s.trim()))), un = []; each(FLOAT, (x) => { if (!/\\caption/.test(x[0])) return; const l = [...x[0].matchAll(/\\label\{([^}]*)\}/g)].map((y) => y[1]); if (!l.some((k) => used.has(k))) { const id = block(x.index + x[0].indexOf('\\caption') + 10), b = m.N.blocks.find((y) => y.id === id); un.push([/\d/.test(b?.num) ? b.num : (b?.num || x[1]).trim() + ' “' + (b?.tex || '').slice(0, 50) + '”', id]); } }); un.forEach(([t, id]) => add('hint', 'qunref', [t.trim()], id));
    /* the names of the authors */
    const p1 = m.page1.join(' ').replace(/\s+/g, ' '), anon = /anonymous (\w+ )?(authors?|submission)|double-blind review|confidential review copy|under review as/i.test(p1), who = names(pre).filter((x) => p1.includes(x));
    if (who.length) add(anon ? 'fix' : 'hint', 'qname', [who.join(', ')]); else if (!anon) add('hint', 'qanon');
    if (anon) {
      for (const x of pre.matchAll(/pdfauthor\s*=\s*\{?\s*([^},\n]+)/g)) if (!/anonym/i.test(x[1])) add('fix', 'qmeta', [x[1].trim()]);
      H.forEach((b, i) => { if (b.kind === 'head' && /^acknowledge?ments?/i.test(b.tex) && H[i + 1] && H[i + 1].kind !== 'head') add('fix', 'qack', [], b.id); });
      const own = new Map(); each(/https?:\/\/(?:www\.)?(?:github\.com|gitlab\.com|huggingface\.co|bitbucket\.org)\/[\w.-]+/g, (x, id) => own.has(x[0]) || own.set(x[0], id)); for (const [u, id] of own) add('hint', 'qlink', [u], id);
      each(/\b(?:in )?our (?:own )?(?:previous|prior|earlier|past) (?:work|paper|study|studies|papers|publication)s?\b/gi, (x, id) => add('hint', 'qself', [x[0]], id));
    }
    /* the list of references: only what the paper cites */
    const E = (parseBib(m.bib) || []).filter((e) => e.key in m.N.cites), by = new Map(); for (const e of E) { const no = ['title', 'author', 'year'].filter((f) => !(e.f[f] || (f === 'author' && (e.f.editor || e.f.organization)) || (f === 'year' && e.f.date))); if (no.length) add('hint', 'qbib', [e.key, no.join(', ')]); const t = (e.f.title || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); if (t.length > 12) (by.get(t) || by.set(t, []).get(t)).push(e.key); }
    for (const l of by.values()) if (l.length > 1) add('hint', 'qtwin', [l.join(', ')]);
    return out.map((x, i) => [x, i]).sort((a, b) => (a[0].level === b[0].level ? a[1] - b[1] : a[0].level === 'fix' ? -1 : 1)).map((x) => x[0]);
  };
  return { run };
})();
