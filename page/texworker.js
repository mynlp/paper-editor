/* Runs pdfTeX in the browser. The engine is SwiftLaTeX's pdfTeX (swiftlatexpdftex.js, unchanged, AGPL-3.0, source: https://github.com/SwiftLaTeX/SwiftLaTeX); this file is under the same licence.
   Every TeX file comes from the page (`boot`), so nothing is fetched and nothing of the paper leaves the browser. */
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), gz = async (s) => new Uint8Array(await new Response(new Blob([b64(s)]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const have = new Set(), lost = new Set(), send = self.postMessage.bind(self), EXT = { 3: '.tfm', 6: '.bib', 7: '.bst', 11: '.map', 26: '.tex', 32: '.pfb', 33: '.vf', 44: '.enc' };
const boot = async ({ wasm, fmt, tex }) => {
  const w = await gz(wasm); self.fetch = async () => new Response(w, { headers: { 'Content-Type': 'application/wasm' } }); let up; const ready = new Promise((r) => (up = r)); self.postMessage = (m) => { if (m.cmd === 'compile') send({ ...m, lost: [...lost] }); else if (!m.cmd) up(); };
  importScripts('swiftlatexpdftex.js'); await ready; self.run = self.onmessage; self.onmessage = go;
  for (const [n, s] of Object.entries(tex)) { FS.writeFile('/tex/' + n, b64(s)); have.add(n); } FS.writeFile('/tex/swiftlatexpdftex.fmt', await gz(fmt)); have.add('swiftlatexpdftex.fmt');
  kpse_find_pk_impl = () => 0;
  kpse_find_file_impl = (p, k) => { let n = UTF8ToString(p).trim(); if (!have.has(n) && have.has(n + EXT[k])) n += EXT[k]; if (have.has(n)) return allocate(intArrayFromString('/tex/' + n), 'i8', ALLOC_NORMAL); if (k !== 33 && !n.includes('/')) lost.add(EXT[k] && !n.includes('.') ? n + EXT[k] : n); return 0; };
};
const go = async ({ data: m }) => {
  try {
    if (m.cmd === 'boot') { await boot(m); send({ cmd: 'boot' }); }
    else if (m.cmd === 'files') { for (const [n, d] of Object.entries(m.files)) { const p = n.split('/'); for (let i = 1; i < p.length; i++) try { FS.mkdir('/work/' + p.slice(0, i).join('/')); } catch {} FS.writeFile('/work/' + n, d); } send({ cmd: 'files' }); }
    else if (m.cmd === 'compile') { lost.clear(); run({ data: { cmd: 'setmainfile', url: 'main.tex' } }); run({ data: { cmd: 'compilelatex' } }); }
    else if (m.cmd === 'read') { let d = ''; try { d = FS.readFile('/work/' + m.name, { encoding: 'utf8' }); } catch {} send({ cmd: 'read', text: d }); }
  } catch (e) { send({ cmd: m.cmd, error: String(e) }); }
};
self.onmessage = go;
