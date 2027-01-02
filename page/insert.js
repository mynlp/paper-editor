/* The LaTeX of what the button Insert puts in: figures, tables, formulas and headings; and reading cells from a spreadsheet. No page code here. */
const INSERT = (() => {
  /* a label that nothing has yet: fig:first-words-of-the-caption */
  const label = (type, text, taken) => { const w = TEX.esc(text || '').replace(/\$[^$]*\$|\\[a-zA-Z]+\*?|[{}]/g, ' ').normalize('NFKD').toLowerCase().match(/[a-z0-9]+/g) || [], a = type + ':' + (w.filter((x) => !/^(a|an|the|of|for|and|in|on|with|to)$/.test(x)).slice(0, 3).join('-') || 'new'); let k = a; for (let n = 2; taken.has(k); n++) k = a + '-' + n; return k; };
  /* brackets and $ that close */
  const closed = (t) => TEX.end(`{${t}}`, 0) === t.length + 2 && (t.replace(/\\./g, '').split('$').length & 1) === 1;
  const line = (t) => TEX.esc(t.replace(/\s*\n\s*/g, ' ').trim());
  const figure = ({ file, caption, width = 1, wide, key }) => { const e = wide ? 'figure*' : 'figure'; return `\\begin{${e}}[t]\n\\centering\n\\includegraphics[width=${width === 1 ? '' : width}\\linewidth]{${file}}\n\\caption{${line(caption)}}\n\\label{${key}}\n\\end{${e}}`; };
  /* rows and columns at the end that nobody filled are left out */
  const trim = (rows) => { const r = rows.map((x) => x.map((c) => c.trim())); while (r.length && !r.at(-1).some(Boolean)) r.pop(); const n = Math.max(0, ...r.map((x) => x.findLastIndex(Boolean) + 1)); return r.map((x) => Array.from({ length: n }, (_, i) => x[i] || '')); };
  const table = ({ rows, caption, wide, key, rules }) => { const r = trim(rows), e = wide ? 'table*' : 'table', [a, b, c] = rules ? ['\\toprule', '\\midrule', '\\bottomrule'] : ['\\hline', '\\hline', '\\hline'], l = r.map((x) => x.map(line).join(' & ') + ' \\\\'); return [`\\begin{${e}}[t]`, '\\centering', `\\begin{tabular}{l${'c'.repeat(r[0].length - 1)}}`, a, l[0], ...(l.length > 1 ? [b, ...l.slice(1)] : []), c, '\\end{tabular}', `\\caption{${line(caption)}}`, `\\label{${key}}`, `\\end{${e}}`].join('\n'); };
  /* what the author typed without the $$ or \[ \] around it */
  const inner = (t) => t.trim().replace(/^\$\$?([\s\S]*?)\$\$?$/, '$1').replace(/^\\\[([\s\S]*)\\\]$/, '$1').replace(/\n\s*\n+/g, '\n').trim(), many = (t) => /\\\\|(^|[^\\])&/.test(t) && !/\\begin\{/.test(t);
  const formula = ({ tex, key }) => { const t = inner(tex); if (/^\\begin\{(equation|align|gather|multline|eqnarray|flalign|alignat)\*?\}/.test(t)) return t; const m = many(t) ? `\\begin{aligned}\n${t}\n\\end{aligned}` : t; return key ? `\\begin{equation}\n\\label{${key}}\n${m}\n\\end{equation}` : `\\[\n${m}\n\\]`; };
  const heading = ({ level, text, key }) => `\\${['section', 'subsection', 'subsubsection'][level - 1]}{${line(text)}}\n\\label{${key}}`;
  /* cells copied from a spreadsheet or a web page; null for other text */
  const cells = (t) => { const r = (t || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').map((x) => x.split('\t')); return r.length > 1 && r[0].length > 1 && r.every((x) => x.length === r[0].length) ? r : null; };
  /* the cells of a simple tabular, for showing it; null when it is not simple */
  const grid = (t) => { const m = t.match(/\\begin\{tabular\}(?:\[[^\]]*\])?\{[^{}]*\}([\s\S]*?)\\end\{tabular\}/); if (!m || /\\(multicolumn|multirow|begin)\b/.test(m[1])) return null; return m[1].replace(/\\(toprule|midrule|bottomrule|hline)\b|\\cmidrule(\([^)]*\))?\{[^}]*\}/g, '').split(/\\\\(?:\[[^\]]*\])?/).map((x) => x.trim()).filter(Boolean).map((x) => x.split(/(?<!\\)&/).map((c) => c.trim())); };
  /* what stands in a LaTeX text: [{key, type, title}] of its labels */
  const labels = (t) => { const out = []; for (const m of t.matchAll(/\\label\{([^}]*)\}/g)) { const a = t.slice(0, m.index), env = [...a.matchAll(/\\begin\{([a-z]+)\*?\}/g)].map((x) => x[1]).findLast((x) => !a.includes(`\\end{${x}}`) || a.lastIndexOf(`\\begin{${x}`) > a.lastIndexOf(`\\end{${x}`)), i = a.lastIndexOf('\\caption{'), h = a.match(/\\(?:sub)*section\*?\{([^{}]*)\}\s*$/); const type = /^fig/.test(env) ? 'figure' : /^tab/.test(env) ? 'table' : /^alg/.test(env) ? 'algorithm' : env ? 'equation' : h ? 'section' : null; if (type) out.push({ key: m[1], type, title: h && !env ? h[1] : i >= 0 && env ? a.slice(i + 9, TEX.end(a, i + 8) - 1) : '' }); } return out; };
  /* a file name that LaTeX can read */
  const fileName = (name, type, taken) => { const ext = type === 'application/pdf' ? 'pdf' : type === 'image/jpeg' ? 'jpg' : 'png', s = name.replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, ''), a = !s || /^image$/i.test(s) ? 'figure' : s; let k = `${a}.${ext}`; for (let n = 2; taken.has(k.toLowerCase()); n++) k = `${a}-${n}.${ext}`; return k; };
  return { label, closed, figure, table, formula, heading, cells, grid, labels, inner, many, trim, fileName };
})();
