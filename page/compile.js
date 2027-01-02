/* LaTeX in this browser: start the engine once, give it the paper, run it until the numbers no longer change */
const LATEX = (() => {
  let w = null, wait = null, up = null, paper = null, E = null, packs = null, good = null;
  const ask = (m, move) => new Promise((ok, no) => { const t = setTimeout(() => { stop(); no({ code: 'timeout' }); }, 180000); wait = [(r) => { clearTimeout(t); r.error ? no({ code: 'engine', message: r.error }) : ok(r); }, (e) => { clearTimeout(t); no(e); }]; w.postMessage(m, move || []); });
  const stop = () => { w?.terminate(); w = up = null; }, json = async (u) => { const r = await fetch(u); if (!r.ok) throw { code: 'engine', message: u + ' ' + r.status }; return r.json(); }, b64 = (s) => (typeof s === 'string' ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : s), text = (s) => new TextDecoder().decode(b64(s));
  
  /* `paper` of engine.json is an asset {name: base64}, or the page's own paper/index.json = {stamp, text: {name: base64}, files: {name: path of the page file}}: then the figures are files of the page and take no asset space. `pack` says which state of the files this is */
  let own = null; const engine = async () => { if (E) return E; const e = await json('engine.json'); if (/^paper\//.test(e.paper)) own = await json(e.paper); return (E = { ...e, pack: own?.stamp || e.paper }); };
  const whole = async () => { if (!own) return json(E.paper); const F = Object.entries(own.files), out = { ...own.text }, next = async () => { for (let f; (f = F.shift()); ) { const r = await fetch(f[1]); if (!r.ok) throw { code: 'engine', message: f[0] + ' ' + r.status }; out[f[0]] = new Uint8Array(await r.arrayBuffer()); } }; await Promise.all(Array.from({ length: 6 }, next)); return out; };
  /* download (about 20 MB, once) and start */
  const warm = () => (up ??= (async () => {
    await engine(); const more = Object.keys(E).filter((k) => !['wasm', 'fmt', 'tex', 'paper', 'pack'].includes(k)), { wasm, fmt, tex, p } = await (packs ??= Promise.all(['wasm', 'fmt', 'tex', 'paper', ...more].map((k) => (k === 'paper' ? whole() : json(E[k])))).then(([wasm, fmt, tex, p, ...x]) => ({ wasm, fmt, tex: Object.assign(tex, ...x), p })).catch((e) => { packs = null; throw e; })); paper ??= p; w = new Worker('texworker.js'); w.onmessage = (e) => wait?.[0](e.data); w.onerror = (e) => { const z = wait; stop(); z?.[1]({ code: 'engine', message: e.message || 'worker' }); };
    await ask({ cmd: 'boot', wasm, fmt, tex }); await ask({ cmd: 'files', files: { ...Object.fromEntries(Object.entries(paper).map(([n, s]) => [n, b64(s)])), ...good } });
  })().catch((e) => { stop(); throw e; }));
  /* the first error of a log: [message, line of main.tex or null] */
  const fault = (log) => { const l = log.split('\n'), i = l.findIndex((x) => x.startsWith('! ') || /^Runaway argument|^\*\*\* /.test(x)); if (i < 0) return null; const k = l.findIndex((x, j) => j > i && /^l\.\d+ /.test(x)), m = k < 0 ? null : l[k].match(/^l\.(\d+) ?(.*)/); return { message: (l[i].startsWith('! ') ? l[i].slice(2) : l[i + 1] || l[i]) + (l[i + 1] && !/^(l\.\d|\s*$|\?|See |Type )/.test(l[i + 1]) && l[i].length > 77 ? l[i + 1] : ''), line: m ? +m[1] : null, near: m ? m[2] : '' }; };
  /* quick (the preview): the numbers of the last run are good enough when they come out the same */
  const build = async (tex, bib, note, quick) => {
    await warm(); const enc = new TextEncoder(); await ask({ cmd: 'files', files: { 'main.tex': enc.encode(tex), 'references.bib': enc.encode(bib) } }); let last = (await ask({ cmd: 'read', name: 'main.aux' })).text, r;
    for (let n = 1; n <= 6; n++) {
      note(n); r = await ask({ cmd: 'compile' }); const f = fault(r.log || ''); if (f || !r.pdf) { stop(); throw { code: 'latex', ...(f || { message: 'no PDF (' + r.status + ')', line: null, near: '' }), lost: r.lost, log: r.log }; }       // a broken run leaves half files behind: the next one starts afresh
      const a = (await ask({ cmd: 'read', name: 'main.aux' })).text; good = { 'main.aux': enc.encode(a) }; for (const f of ['main.bbl', 'main.out']) good[f] = enc.encode((await ask({ cmd: 'read', name: f })).text); if (a === last && (quick || n > 1) && !/Rerun to get/.test(r.log)) return { pdf: new Uint8Array(r.pdf), log: r.log, aux: a }; last = a;
    }
    return { pdf: new Uint8Array(r.pdf), log: r.log, aux: last };
  };
  return { names: async () => { await warm(); return Object.keys(paper); }, put: async (f) => { await warm(); Object.assign(paper, f); await ask({ cmd: 'files', files: Object.fromEntries(Object.entries(f).map(([n, s]) => [n, b64(s)])) }); }, warm, build, stop, engine, paperTex: async () => { await warm(); return text(paper['main.tex']); }, files: async () => { await warm(); return Object.fromEntries(Object.entries(paper).map(([n, s]) => [n, b64(s)])); },
    /* the text of the other .tex files, for the commands they define */ extra: () => Object.entries(paper || {}).filter(([n]) => /\.(tex|sty)$/.test(n) && n !== 'main.tex').map(([, s]) => text(s)).join('\n'), paperBib: async () => { await warm(); return text(paper['references.bib']); } };
})();
