/* What a citation or a number points to, and finding one while typing: `@` in the text, \ref{ or \cite{ in the LaTeX. No page code here. */
const REFS = (() => {
  const low = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), NAME = { figure: 'Figure', table: 'Table', algorithm: 'Algorithm', section: 'Section', appendix: 'Appendix', equation: 'Equation' };
  const WORD = '(?:Figures?|Figs?\\.?|Tables?|Tabs?\\.|Sections?|Secs?\\.?|§+|Appendix|Appendices|Apps?\\.|Equations?|Eqs?\\.?|Algorithms?|Algs?\\.)';
  /* LaTeX as one line to read */
  const plain = (t) => t.replace(/(^|[^\\])%[^\n]*/g, '$1').replace(/\\label\{[^}]*\}|\\[a-zA-Z]*cite[a-z]*\*?(?:\[[^\]]*\])*\{[^}]*\}|~?\\(?:eq|c|C|auto|sub)?ref\*?\{[^}]*\}/g, '').replace(/\\([%&_#$])/g, '$1').replace(/\\[a-zA-Z]+\*?|[{}$]/g, '').replace(/~/g, ' ').replace(/---?/g, '–').replace(/``|''/g, '"').replace(/\s+/g, ' ').replace(/ ([.,;:)])/g, '$1').trim();
  /* everything that has a label: {key, type, num, name, title, b: block to go to, cap: its caption} */
  const places = (D, tex) => { const out = []; D.blocks.forEach((b, i) => { for (const key of D.where?.[b.id] || []) { const num = D.labels[key]; if (!num) continue; const cap = b.kind === 'caption' ? b : null, type = b.kind === 'head' ? (/^[A-Z]/.test(num) ? 'appendix' : 'section') : cap ? b.env : b.env === 'equation' ? 'equation' : null; if (!type) continue;
    out.push({ key, type, num, name: `${NAME[type] || 'Figure'} ${num}`, title: plain(tex(b).replace(/\\(?:eq)?ref\{([^}]*)\}/g, (_, k) => D.labels[k] ?? '')).slice(0, 160), b: cap && D.blocks[i - 1]?.kind === 'raw' ? D.blocks[i - 1] : b, cap, i }); } }); return out; };
  /* the keys that a text uses */
  const used = (t) => [...t.matchAll(/\\(?:[a-zA-Z]*cite[a-z]*|(?:eq|c|C|auto)?ref)\*?(?:\[[^\]]*\])*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((k) => k.trim()));
  /* what the author is typing at the end of `t`: {q, kind, cut = length of what is replaced} */
  const typing = (t) => { let m = t.match(/\\([a-zA-Z]*cite[a-z]*|(?:eq|c|C|auto)?ref)\*?(?:\[[^\]]*\])*\{([^{}]*)$/); if (m) { const q = m[2].match(/[^,]*$/)[0]; return { q: q.trim(), kind: /cite/.test(m[1]) ? 'cite' : 'ref', cut: q.trimStart().length, tex: true }; }
    m = t.match(/(?:^|[\s\u00a0\u200b~(\[{,;–—-])@([^\s@{}\\][^@{}\\\n]{0,40})?$/); return m ? { q: (m[1] || '').trim(), kind: '', cut: (m[1] || '').length + 1, tex: false } : null; };
  /* the best places and references for the typed words; what is used near block `at` comes first. L = places, R = rows [key, authors, year, title, venue, all authors] */
  const find = (T, L, R, near) => {
    const Q = low(T.q).replace(/([a-z])\.?(\d+(?:\.\d+)*)$/, (m, a, b) => (/^(fig|figure|tab|tbl|table|sec|section|app|appendix|eq|eqn|equation|alg|algorithm)$/.test(low(T.q).match(/([a-z]+)\.?\d[\d.]*$/)?.[1]) ? a + ' ' + b : m)).split(/[\s,.;&]+(?!\d)|(?<=[a-z])[\s,;&]+/).filter((w) => w && w !== 'al' && w !== 'et');
    const words = (s) => low(s).split(/[^\p{L}\p{N}.]+/u).filter(Boolean), one = (w, a, c, num) => { if (num && num === w) return 9; if (a.includes(w)) return 6; if (a.some((x) => x.startsWith(w))) return 4; if (c.some((x) => x.startsWith(w))) return 3; return w.length > 2 && (a.join(' ').includes(w) || c.join(' ').includes(w)) ? 1 : 0; };
    const all = [...(T.kind === 'cite' ? [] : L.map((x) => ({ x, a: words(x.name + ' ' + x.key + (x.type === 'equation' ? ' eq eqn' : '')), c: words(x.title), num: low(x.num) }))), ...(T.kind === 'ref' ? [] : R.map((r) => ({ r, a: words([r[1], r[2], r[0], r[5]].join(' ')), c: words(r[3] + ' ' + r[4]), num: null })))];
    return all.map((o) => { let s = 0; for (const w of Q) { const v = one(w, o.a, o.c, o.num); if (!v) return null; s += v; } const d = near.get(o.x?.key ?? o.r[0]); return { ...o, s: s + (d == null ? 0 : 1.5 / (1 + d / 12)) }; }).filter(Boolean).sort((x, y) => y.s - x.s).slice(0, 7);
  };
  /* how this paper writes its references: \citep or \cite; `Figure~\ref`, `Fig.~\ref`, `\cref`, .. for each type */
  const style = (texts, L) => {
    const t = texts.join('\n'), n = (re) => (t.match(re) || []).length, type = new Map(L.map((x) => [x.key, x.type])), m = {}; for (const x of t.matchAll(new RegExp(`(?:(${WORD})([~\\s]))?\\\\(ref|eqref|cref|Cref|autoref)\\*?\\{([^},]*)\\}`, 'g'))) { const k = type.get(x[4].trim()); if (!k || (!x[1] && /^(eq)?ref$/.test(x[3]))) continue; const w = x[1] && !/^c?ref|auto/i.test(x[3].replace(/^ref$/, '')) ? x[1] + '~' : '', f = `${w}|${x[3]}`; (m[k] ??= new Map()).set(f, (m[k].get(f) || 0) + 1); }
    const best = Object.fromEntries(Object.entries(m).map(([k, c]) => [k, [...c].sort((a, b) => b[1] - a[1])[0][0].split('|')])), c = Object.values(m).flatMap((x) => [...x]).reduce((s, [f, v]) => s + (/\|(cref|Cref|autoref)$/.test(f) ? v : -v), 0) > 0 ? ['', 'cref'] : null;
    return { natbib: n(/\\cite[pt]/g) >= n(/\\cite[[{]/g), ref: (k) => best[k] || c || [NAME[k] + '~', 'ref'] };
  };
  /* the LaTeX for a chosen entry. before = the LaTeX in front of what was typed; cut = how much of its end is replaced as well */
  const put = (o, before, S, other) => {
    if (o.x) { const [w, c] = S.ref(o.x.type), tail = before.match(new RegExp(`${WORD}([~\\s]+)$`)), more = /\\(?:eq)?ref\{[^}]*\}(?:,|,? and|,? or|–|--|-|,? und)?\s*$/.test(before) && !/\}\s*$/.test(before); return { cut: tail && !/^c|auto/i.test(c) ? tail[1].length : 0, tex: (tail && !/^c|auto/i.test(c) ? '~' : more ? '' : w) + `\\${more && c === 'cref' ? 'ref' : c}{${o.x.key}}` }; }
    const key = o.r[0], p = S.natbib ? 'p' : '', m = other ? null : before.match(/\\cite(p?)\{([^}]*)\}[~\s]*$/); if (m && m[1] === p) return { cut: m[0].length, tex: `\\cite${p}{${m[2].split(',').map((k) => k.trim()).includes(key) ? m[2] : m[2] + ',' + key}}` };
    const last = before.split(/[.?!]\s/).at(-1).replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\]|\{[^{}]*\})*/g, ''), open = (last.match(/\(/g) || []).length > (last.match(/\)/g) || []).length; return { cut: 0, tex: `\\cite${!S.natbib ? '' : other ? 't' : open ? 'alp' : 'p'}{${key}}` };
  };
  return { places, plain, used, typing, find, style, put, WORD: new RegExp('^\\(?' + WORD + '$') };
})();
