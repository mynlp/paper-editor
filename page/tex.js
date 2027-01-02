/* LaTeX inline text <-> editable HTML. render(tex) gives nodes; serialise(element) gives the LaTeX back. A block whose text does not survive the round trip is edited as LaTeX source. */
const TEX = (() => {
  const CMD = { textit: 'i', emph: 'i', textbf: 'b', texttt: 'code', underline: 'u', paragraph: 'b' };
  const ESC = { '%': 1, '&': 1, _: 1, '#': 1 };
  const end = (s, i) => { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return j + 1; } return -1; };
  let maps = { labels: {}, cites: {} }; const soon = new Map(); /* labels that are not synced yet: key -> number, or … */
  const chip = (tex) => {
    const e = document.createElement('span'); e.className = 'chip'; e.contentEditable = 'false'; e.dataset.tex = tex; let m;
    if (tex[0] === '$') { e.classList.add('math'); e.textContent = tex.slice(1, -1); if (window.katex) try { katex.render(tex.slice(1, -1), e, { throwOnError: false, macros: { ...maps.macros } }); } catch {} }
    else if ((m = tex.match(/^\\cite([tp]?|alp|alt|author|year|yearpar)\*?(?:\[([^\]]*)\])?(?:\[([^\]]*)\])?\{([^}]*)\}$/))) {
      const c = m[4].split(',').map((k) => maps.cites[k.trim()] || ['?' + k.trim(), '']), post = m[3] ?? m[2];
      e.textContent = m[1] === 't' ? c.map((x) => `${x[0]} (${x[1]})`).join('; ') : m[1] === 'author' ? c.map((x) => x[0]).join('; ') : m[1] === 'year' ? c.map((x) => x[1]).join('; ') : m[1] === 'alp' || m[1] === 'alt' ? c.map((x) => x.slice(0, 2).filter(Boolean).join(', ')).join('; ') + (post ? ', ' + post : '') : '(' + c.map((x) => x.slice(0, 2).filter(Boolean).join(', ')).join('; ') + (post ? ', ' + post : '') + ')'; e.classList.add('cite');
    } else if ((m = tex.match(/^\\(eq|c|C|auto|sub)?ref\*?\{([^}]*)\}$/))) { const one = (l) => { const n = maps.labels[l] ?? soon.get(l) ?? '??', w = maps.types?.[l] || { fig: 'Figure', tab: 'Table', tbl: 'Table', sec: 'Section', app: 'Appendix', eq: 'Equation', eqn: 'Equation', alg: 'Algorithm' }[l.split(':')[0]]; return m[1] === 'eq' ? `(${n})` : m[1] === 'sub' ? n.replace(/^[\dA-Z.]+(?=[a-z])/, '') : m[1] && w ? w + '\u00a0' + n : n; }; e.textContent = m[2].split(',').map((l) => one(l.trim())).join(', '); e.classList.add('ref'); }
    else if (/^\\footnote\{/.test(tex) && end(tex, 9) === tex.length) { e.classList.add('fnote'); e.title = tex.slice(10, -1); e.setAttribute('role', 'note'); e.setAttribute('aria-label', tex.slice(10, -1)); }
    else if (tex === '\\S') e.textContent = '§'; else if (/^\\(LaTeX|TeX)(\{\})?$/.test(tex)) e.textContent = tex.replace(/[\\{}]/g, ''); else if (/^\\label\{/.test(tex)) { e.textContent = '⚑'; e.title = tex; } else if (tex === '\\\\') { e.textContent = '↵'; } else if (tex === '\\item') { e.textContent = '•'; } else if (tex === '\\,') e.textContent = '\u2009'; else if (/^\{[,.:;]\}$/.test(tex)) e.textContent = tex[1]; else { e.textContent = tex; e.classList.add('rawtex'); }
    if ([...e.textContent].some((c) => c === '?')) e.classList.add('bad'); return e;
  };
  const render = (s) => {
    const f = document.createDocumentFragment(); let t = ''; const flush = () => { if (t) f.append(t); t = ''; };
    for (let i = 0; i < s.length; ) {
      const c = s[i];
      if (c === '\\') {
        if (ESC[s[i + 1]]) { t += s[i + 1]; i += 2; continue; }
        const m = s.slice(i).match(/^\\([a-zA-Z]+)(\*?)/);
        if (!m) { flush(); f.append(chip(s.slice(i, i + 2))); i += 2; continue; }
        let j = i + m[0].length;
        if (CMD[m[1]] && s[j] === '{') { const e = end(s, j); if (e > 0) { flush(); const n = document.createElement(CMD[m[1]]); n.dataset.c = m[1]; n.append(render(s.slice(j + 1, e - 1))); f.append(n); i = e; continue; } }
        while (s[j] === '[' || s[j] === '{') { const e = s[j] === '[' ? s.indexOf(']', j) + 1 : end(s, j); if (e <= 0) break; j = e; }
        flush(); f.append(chip(s.slice(i, j))); i = j; continue;
      }
      if (c === '{' && /^\{[,.:;]\}/.test(s.slice(i, i + 3))) { flush(); f.append(chip(s.slice(i, i + 3))); i += 3; continue; }
      if (c === '{') { const m = s.slice(i).match(/^\{\\(bf|bfseries|em|it|itshape|tt|ttfamily|sl)\s+/), e = m ? end(s, i) : -1; if (e > 0) { flush(); const n = document.createElement(/^bf/.test(m[1]) ? 'b' : /^tt/.test(m[1]) ? 'code' : 'i'); n.dataset.g = m[0]; n.append(render(s.slice(i + m[0].length, e - 1))); f.append(n); i = e; continue; } }
      if (c === '$') { let j = i + 1; while (j < s.length && s[j] !== '$') j += s[j] === '\\' ? 2 : 1; if (j < s.length) { flush(); f.append(chip(s.slice(i, j + 1))); i = j + 1; continue; } }
      if (s.startsWith('---', i)) { t += '—'; i += 3; } else if (s.startsWith('--', i)) { t += '–'; i += 2; } else if (s.startsWith('``', i)) { t += '“'; i += 2; } else if (s.startsWith("''", i)) { t += '”'; i += 2; }
      else { t += c === '~' ? '\u00a0' : c; i++; }
    }
    flush(); f.normalize(); return f;
  };
  /* start positions of the sentences of a LaTeX text; the same rule as split() in sentences.py */
  const ABBR = /(?:\be\.g|\bi\.e|\bet al|\bvs|\bcf|\bFig|\bEq|\bSec|\bApp|\bNo|\bresp)\.$/;
  const split = (s) => {
    const out = [0], n = s.length; let i = 0;
    while (i < n) {
      const c = s[i];
      if (c === '\\') { i += (s.slice(i).match(/^\\([a-zA-Z]+\*?|.)/) || ['x'])[0].length; continue; }
      if (c === '{' || (c === '[' && /\\[a-zA-Z]+$/.test(s.slice(0, i)))) { const j = c === '{' ? end(s, i) : s.indexOf(']', i) + 1; i = j > i ? j : i + 1; continue; }
      if (c === '$') { const j = s.indexOf('$', i + 1); i = j > 0 ? j + 1 : i + 1; continue; }
      if ('.?!'.includes(c) && !ABBR.test(s.slice(0, i + 1))) {
        let j = i + 1; for (;;) { if (s.startsWith("''", j)) j += 2; else if (j < n && ')"'.includes(s[j])) j++; else if (s.startsWith('\\footnote{', j) && end(s, j + 9) > 0) j = end(s, j + 9); else break; }
        if (j < n - 1 && s[j] === ' ' && /[A-Z0-9\\$`(]/.test(s[j + 1])) out.push(j + 1); i = Math.max(j, i + 1); continue;
      }
      i++;
    }
    return out;
  };
  /* render() with every sentence in its own <span class="s">, which the author can edit across and which serialise() ignores */
  const sentences = (tex, id, from = 0) => { const p = split(tex); return p.map((a, k) => { const e = document.createElement('span'); e.className = 's'; e.id = `${id}-${from + k}`; e.dataset.commentTarget = ''; e.append(render(tex.slice(a, p[k + 1]))); return e; }); };
  /* typed text: LaTeX that the author types (\cite.., $..$) is kept, special characters are escaped */
  const esc = (s) => s.replace(/\u200b/g, '').split(/(\$[^$\n]+\$|\\[%&_#]|\\[a-zA-Z]+\*?(?:\[[^\]]*\]|\{[^{}]*\})*)/).map((p, i) => i % 2 ? p : p.replace(/[%&_#]/g, '\\$&').replace(/—/g, '---').replace(/–/g, '--').replace(/“/g, '``').replace(/”/g, "''").replace(/’/g, "'").replace(/\u00a0/g, '~')).join('');
  const walk = (n) => {
    let o = '';
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { o += esc(c.data); continue; } if (c.nodeType !== 1) continue;
      if (c.dataset.tex != null) { o += c.dataset.tex; continue; }
      if (c.tagName === 'BR') { o += '\n'; continue; }
      const x = walk(c), w = c.dataset.c || { B: 'textbf', STRONG: 'textbf', I: 'textit', EM: 'textit', CODE: 'texttt', U: 'underline' }[c.tagName];
      o += c.dataset.g ? (x ? c.dataset.g + x + '}' : '') : /^(DIV|P)$/.test(c.tagName) ? '\n' + x : w ? (x ? `\\${w}{${x}}` : '') : x;
    }
    return o;
  };
  const serialise = (el) => walk(el).replace(/[ \t]*\n[ \t\n]*/g, '\n\n').replace(/^\s+|\s+$/g, '');
  return { soon, raw: walk, render, split, sentences, chip, serialise, end, esc, set: (m) => (maps = m), ok: (tex) => { const d = document.createElement('div'); d.append(...sentences(tex, 'x')); return serialise(d) === tex; } };
})();
