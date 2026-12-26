{
  const $ = (i) => document.getElementById(i), mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const paper = $('paper'), B = new Map(), edits = new Map(); let C = {}, D, db, comments, uid = null, on = null, dbState = 'wait', ro = false;
  let said = null; const say = (f, bad) => { said = f || null; $('msg').textContent = f ? f() : ''; $('msg').className = bad ? 'bad' : ''; };
  const cur = (b) => (edits.has(b.id) ? edits.get(b.id).tex : b.tex);
  const when = (t) => new Date(t).toLocaleString(I18N.lang(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const state = () => { const n = edits.size + newbib.size, s = [...edits.values()].some((e) => e.saving), f = [...edits.values()].some((e) => e.failed);
    $('state').textContent = (D.sha ? L('st', V().pages, V().main_end) + (C.limit && V().main_end > C.limit ? ' (' + L('lim', C.limit) + ')' : '') : L('st0')) + (ro ? '' : ' · ' + (f ? L('failed') : s ? L('saving') : n ? L('pend', n) : L('none'))) + (busyBy ? ' · ' + L('bld', busyBy) : ''); $('state').title = L('built', when(D.built)); $('next').hidden = !edits.size; $('dl').hidden = $('dz').hidden = !D.pdf; if (ro || !dls) $('dz').hidden = true; if (D.sha && db && !ro) { const g = esig(); if (g !== sig) { sig = g; soon(); } } pvSay(); };
  /* ---- one block ---- */
  const fill = (b) => { const tex = cur(b); b.srcOnly = b.kind === 'raw' || !TEX.ok(tex);
    if (b.kind === 'raw') { if (b.env === 'equation') { const m = tex.replace(/%[^\n]*/g, '').replace(/\\(begin|end)\{(equation|displaymath|subequations)\*?\}|\\label\{[^}]*\}|\\(nonumber|notag)\b|^\\\[|\\\]\s*$|\$\$/g, '').replace(/\\(begin|end)\{(align|gather|alignat|flalign|multline)\*?\}/g, (_, k, e) => `\\${k}{${e === 'multline' ? 'gather' : e === 'flalign' ? 'align' : e}*}`).replace(/\n\s*\n/g, '\n').trim(); try { katex.render(m, b.k, { displayMode: true, throwOnError: false, macros: { ...D.macros } }); } catch { b.k.textContent = m; } } }
    else if (tex.includes('\n')) { let n = 0; b.t.replaceChildren(...tex.split('\n\n').flatMap((p, i) => { const q = TEX.sentences(p, b.id, n); n += q.length; return [i ? '\n\n' : '', ...q]; })); } else b.t.replaceChildren(...TEX.sentences(tex, b.id));
    if (b.t) b.t.contentEditable = String(!ro && (!b.srcOnly || tex.includes('\n'))); mark(b); pins(); };
  const mark = (b) => { b.el.classList.toggle('ch', edits.has(b.id)); b.undo.hidden = b.cmp.hidden = !edits.has(b.id); if (!edits.has(b.id)) b.el.querySelector('.old')?.remove(); };
  const build = (b) => {
    const el = (b.el = mk('div', 'b')); el.id = b.id;
    const tools = mk('div', 'tools'), bt = (x, f, c) => { const e = mk('button', c || '', x); if (I18N.S[x]) { e.dataset.i = x; e.textContent = L(x); } e.type = 'button'; e.onmousedown = (v) => v.preventDefault(); e.onclick = f; tools.append(e); return e; };
    if (b.kind !== 'raw' && b.kind !== 'head') { bt('B', () => wrap(b, 'b'), 'w').dataset.it = 'bold'; bt('I', () => wrap(b, 'i'), 'w').dataset.it = 'ital'; }
    b.sb = bt('LaTeX', () => source(b), 'w'); if (['para', 'li', 'caption'].includes(b.kind)) bt('cite1', () => cite(b.t, () => { b.dirty = true; flush(b); }), 'w'); bt('note', () => note(b)); bt('sug', () => suggest(b)); if (b.pos) bt('see', () => goPdf(b), 'see'); b.cmp = bt('cmp', () => diff(b)); b.undo = bt('undo', () => { drop(b); });
    if (b.kind === 'raw') {
      if (b.env !== 'equation') { const f = mk('div', 'fig' + (b.wide ? '' : ' half')), i = mk(b.img ? 'img' : 'canvas'); if (b.img) { i.loading = 'lazy'; if (b.wh) [i.width, i.height] = b.wh; i.src = b.img; } else if (b.crop) { i.width = 40; i.height = Math.max(1, Math.round((40 * (b.crop[4] - b.crop[2]) * D.size[1]) / ((b.crop[3] - b.crop[1]) * D.size[0]))); i.crop = b.crop; seeCrop.observe(i); } i.setAttribute('role', 'img'); i.dataset.ia = b.env === 'table' ? 'tab' : 'fig'; f.append(i); b.box = f; } else { b.box = mk('div', 'eq'); b.k = mk('div', 'k'); b.box.append(b.k, mk('span', '', b.num ? `(${b.num})` : '')); }
      b.box.tabIndex = 0; el.append(b.box);
    } else {
      el.classList.add(...({ title: ['title'], head: ['h' + b.level], li: ['li'], caption: ['cap'], para: ['p'] }[b.kind])); if (b.cls) el.classList.add(b.cls);
      if (b.num) el.append(mk('span', 'n', b.kind === 'caption' ? b.num + ':' : b.num));
      const t = (b.t = mk('div', 't')); t.contentEditable = 'true'; t.spellcheck = true; t.lang = 'en'; t.setAttribute('role', 'textbox'); b.num ? t.setAttribute('aria-label', b.num) : (t.dataset.ia = 'para'); el.append(t);
      t.addEventListener('input', () => { clearTimeout(b.tm); b.dirty = true; b.tm = setTimeout(() => flush(b), 700); });
      t.addEventListener('blur', () => { flush(b); });
      t.addEventListener('paste', (e) => { e.preventDefault(); insert((e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ')); t.dispatchEvent(new Event('input')); });
      t.addEventListener('drop', (e) => e.preventDefault());
      t.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (b.kind === 'para') insert('\n\n\u200b'); else if (b.kind === 'li') insert('\n\\item \u200b'); else return; t.dispatchEvent(new Event('input')); } else if ((e.ctrlKey || e.metaKey) && /^[bi]$/i.test(e.key)) { e.preventDefault(); if (b.kind !== 'head') wrap(b, e.key.toLowerCase()); } });
    }
    el.append(tools); el.addEventListener('focusin', () => pick(b)); el.addEventListener('pointerdown', () => pick(b));
    el.addEventListener('click', (e) => { if (b.t?.contains(e.target)) pickS(e.target.closest('.s')); if (!e.target.closest('.tools,.src,.old,.sg,.card') && getSelection().isCollapsed) showPdf(b); const c = e.target.closest('.chip'); if (c && !ro && b.t?.contains(c)) chipEdit(b, c); });
    B.set(b.id, b); fill(b); return el;
  };
  /* the sentence that was clicked last, in the text or in the PDF: comments and “Show in PDF” use it */
  let sen = null; const pickS = (s) => { if (sen === s) return; sen?.classList.remove('sel'); sen = s || null; sen?.classList.add('sel'); moved(); };
  const pick = (b) => { if (on === b) return; on?.el.classList.remove('on'); on = b; b.el.classList.add('on'); moved(); };
  const insert = (s) => { const g = getSelection(); if (!g.rangeCount) return; const r = g.getRangeAt(0); r.deleteContents(); const n = document.createTextNode(s); r.insertNode(n); r.setStartAfter(n); r.collapse(true); g.removeAllRanges(); g.addRange(r); };
  const wrap = (b, c) => { b.t.focus(); document.execCommand('styleWithCSS', false, false); document.execCommand(c === 'b' ? 'bold' : 'italic'); b.dirty = true; flush(b); };
  /* ---- save: one database document per changed block, {base, tex, at} ---- */
  const flush = (b) => { clearTimeout(b.tm); if (!b.dirty || !b.t) return; b.dirty = false; put(b, TEX.serialise(b.t)); };
  const put = (b, tex) => { if (tex === cur(b)) return; if (tex === b.tex) return drop(b, true); edits.set(b.id, { base: b.tex, tex, kind: b.kind, at: new Date().toISOString(), by: uid, src: srcOn || null, local: true }); mark(b); write(b.id); later(); };
  const drop = (b, keep) => { clearTimeout(b.tm); b.dirty = false; edits.delete(b.id); if (!keep) fill(b); else mark(b); write(b.id); later(); };
  const busy = new Set(), again = new Set();
  const write = async (id) => {
    if (!db) { if (dbState === 'none') { say(() => L('nodb'), true); } state(); return; }
    if (busy.has(id)) { again.add(id); return; } busy.add(id); const e = edits.get(id); if (e) e.saving = true; state();
    try { const r = db.doc('edits/' + id); if (e) { await r.set({ base: e.base, tex: e.tex, kind: e.kind, at: e.at, by: e.by || null, src: e.src || null }); e.saving = e.failed = e.local = false; } else await r.delete(); }
    catch (x) { if (e) { e.saving = false; e.failed = true; } say(() => L('nosave', x?.code || '?'), true); }
    busy.delete(id); if (again.delete(id)) return write(id); state();
  };
  /* ---- LaTeX source, chips, difference, comment, PDF position ---- */
  const source = (b) => { const old = b.el.querySelector('.src'); if (old) { old.blur(); return; } flush(b); const a = mk('textarea', 'src'); a.setAttribute('aria-label', L('src')); a.value = cur(b); a.rows = Math.min(24, Math.max(4, Math.ceil(a.value.length / 80) + a.value.split('\n').length)); (b.t || b.box).after(a); if (b.t) b.t.hidden = true; a.focus();
    let tm; const save = () => put(b, b.kind === 'raw' ? a.value : a.value.trim().replace(/\s*\n\s*/g, (m) => (b.kind === 'para' ? (/\n\s*\n/.test(m) ? '\n\n' : ' ') : b.kind === 'li' ? '\n' : ' '))); a.oninput = () => { clearTimeout(tm); tm = setTimeout(save, 700); }; a.onblur = () => { clearTimeout(tm); save(); a.remove(); if (b.t) b.t.hidden = false; fill(b); }; };
  let chipAt = null;
  const chipEdit = (b, c, raw) => { flush(b); if (!raw && /^\\cite[tp]?(\[[^\]]*\]){0,2}\{[^}]*\}$/.test(c.dataset.tex)) return cite(b.t, () => { b.dirty = true; flush(b); }, c, () => chipEdit(b, c, true)); chipAt = [b, c]; const x = c.dataset.tex; $('dhead').textContent = /^\\cite/.test(x) ? L('cite') : /ref\{/.test(x) ? L('ref') : x[0] === '$' ? L('math') : L('cmd'); $('dt').value = x; $('dlg').showModal(); };
  $('dx').onclick = () => $('dlg').close();
  const chipDone = (v) => { const [b, c] = chipAt; if (v) c.replaceWith(TEX.render(v)); else c.remove(); $('dlg').close(); b.dirty = true; flush(b); };
  $('dk').onclick = () => chipDone($('dt').value.trim()); $('dd').onclick = () => chipDone('');
  const diff = (b) => { const o = b.el.querySelector('.old'); if (o) return o.remove(); const d = mk('div', 'old'), e = edits.get(b.id), w = mk('div', 'by'); if (e?.by) { d.append(w); who([e.by]).then((p) => (w.textContent = L('chby', p[e.by]?.isMe ? L('you') : p[e.by]?.name || L('some'), when(e.at)))); } DIFF.show(d, DIFF.runs(b.tex, cur(b))); b.el.append(d); };
  const note = async (b) => { const g = getSelection(), r = g.rangeCount && !g.isCollapsed && b.el.contains(g.anchorNode) ? g.getRangeAt(0).cloneRange() : null; try { if (!comments) throw 0; const o = await comments.openComposer(r ? { range: r } : { element: sen?.isConnected && b.el.contains(sen) ? sen : b.t || b.box }); if (!o.opened) say(() => L('again')); } catch { say(() => L('topbar')); } };
  const box = (a, t) => { const e = mk(t); [e.style.left, e.style.top, e.style.width, e.style.height] = [a[1], a[2], a[3] - a[1], a[4] - a[2]].map((v) => v * 100 + '%'); return e; };
  /* a click on the PDF opens the paragraph it was typeset from, ready to edit or comment */
  const same = (b) => (pv ? pv.text.get(b.id) === cur(b) : !edits.has(b.id)) || TEX.split(cur(b)).length === TEX.split(pv?.text.get(b.id) ?? b.tex).length;       // sentence numbers of an edited paragraph hold only while their count does
  const where = (b) => { const n = sen?.isConnected && b.el.contains(sen) ? +sen.id.split('-')[1] : -1, q = n >= 0 && same(b) ? V().sents.filter((a) => a[5] === b.id && a[6] === n) : []; return q.length ? q : V().areas.filter((a) => a[5] === b.id); };
  const goDoc = (b, n) => { if (srcOn) return goSrc(b, n); $('main').classList.remove('pdf'); document.querySelectorAll('.pg i').forEach((e) => e.remove()); const s = n != null && same(b) ? $(b.id + '-' + n) : null, h = s || b.el; pick(b); pickS(s); where(b).forEach((a) => $('p' + a[0]).append(box(a, 'i'))); h.scrollIntoView({ block: 'center' }); document.querySelectorAll('.hit').forEach((e) => e.classList.remove('hit')); void h.offsetWidth; h.classList.add('hit'); };
  /* a click on a sentence of the text shows it in the PDF beside it (scrolls only if it is out of sight); the button also switches to the PDF on a narrow screen */
  const showPdf = (b, force) => { document.querySelectorAll('.pg i').forEach((e) => e.remove()); const A = where(b), P = $('pdf'); if (!A.length && !b.pos) return; A.forEach((a) => $('p' + a[0]).append(box(a, 'i')));
    const [p, y0, y1] = A.length ? [A[0][0], A[0][2], A[0][4]] : [b.pos[0], b.pos[1], b.pos[1]], g = $('p' + p), t = g.offsetTop + g.offsetHeight * y0, u = g.offsetTop + g.offsetHeight * y1; if (P.clientHeight && (force || t < P.scrollTop + 20 || u > P.scrollTop + P.clientHeight - 20)) P.scrollTo({ top: t - P.clientHeight / 3 }); };
  const goPdf = (b) => { $('main').classList.add('pdf'); showPdf(b, true); };
  $('pdf').addEventListener('pointerover', (e) => { const k = e.target.dataset?.s; document.querySelectorAll('.ar.hov').forEach((x) => x.dataset.s !== k && x.classList.remove('hov')); if (k) document.querySelectorAll(`.ar[data-s="${k}"]`).forEach((x) => x.classList.add('hov')); });
  $('t-doc').onclick = () => $('main').classList.remove('pdf'); $('t-pdf').onclick = () => { $('main').classList.add('pdf'); if (on?.pos) goPdf(on); };
  $('toc').onchange = (e) => { const b = B.get(e.target.value); if (!b) return; if (srcOn) return goSrc(b); b.el.scrollIntoView(); goPdf(b); if (innerWidth <= 900) $('main').classList.remove('pdf'); };
  let at = -1; $('next').onclick = async () => { const l = D.blocks.filter((b) => edits.has(b.id)), g = [...edits.keys()].filter((k) => !B.has(k)), n = l.length + g.length; if (!n) return; at = (at + 1) % n; if (at >= l.length) { if (!srcOn) await setSrc(true); return srcOn && goSeg(g[at - l.length]); } if (srcOn) return goSrc(l[at]); l[at].el.scrollIntoView({ block: 'center' }); pick(l[at]); };
  /* ---- the sync: this browser compiles the paper itself (compile.js), works out the new data of the page (build.js) and stores both; `head/now` then tells every open page, which changes in place ---- */
  let filed = '', tried = false, assets = null, headDoc = null, busyBy = '', running = false, warmed = false, swapT = 0, typedAt = 0; document.addEventListener('input', () => (typedAt = Date.now()), true);
  const lockBy = async (l) => { const other = l && l.by && l.by !== uid && Date.now() - Date.parse(l.at) < 18e4; busyBy = other ? (await who([l.by]))[l.by]?.name || L('some') : ''; if (D) state(); };
  const newer = () => { clearTimeout(swapT); const h = headDoc; if (!h?.content || !D || running || h.content === D.cid || h.at <= D.built) return; if (Date.now() - typedAt < 2500) return (swapT = setTimeout(newer, 1000)); return take(h).catch((e) => say(() => L('nonew', e?.code || e), true)); };
  const take = async (h) => { const r = await fetch('/_blob/' + h.content); if (!r.ok) throw { code: r.status }; const N = await r.json(); if (h !== headDoc && headDoc) return; swap(Object.assign(N, { cid: h.content, pdf: '/_blob/' + h.pdf, vid: h.vid })); };
  /* everything on the page that comes from D; elements that are already there stay, so nobody loses the place, the cursor or a half-written text */
  let pv = null, last = null, lane = Promise.resolve(), pvT = 0, pvOn = true, pvBusy = false, pvErr = null, fnew = false, sig = ''; try { pvOn = localStorage.getItem('paper-auto') !== '0'; } catch {} const V = () => (pv ? pv.N : D), inLane = (f) => { const p = lane.catch(() => {}).then(f); lane = p.catch(() => {}); return p; };
  const lay = () => {
    const E = D.blocks.map((b) => (b.kind === 'label' ? paper.querySelector('.lab') || mk('div', 'lab', b.text) : b.el || build(b))), keep = new Set(E); [...paper.children].forEach((e) => keep.has(e) || e.remove()); let c = paper.firstChild; for (const e of E) if (e === c) c = c.nextSibling; else paper.insertBefore(e, c);
    layPdf();
    $('toc').replaceChildren(Object.assign(new Option(L('section'), ''), { id: 'toc0' }), ...D.blocks.filter((b) => b.kind === 'head').map((b) => new Option('\u00a0\u00a0\u00a0'.repeat(b.level - 1) + (b.num ? b.num + ' ' : '') + b.tex, b.id))); $('toc0').dataset.i = 'section'; I18N.paint();
  };
  /* pages, and on them the areas to click */
  const layPdf = () => { const N = V();
    for (const g of [...document.querySelectorAll('.pg')]) if (+g.id.slice(1) > N.pages) g.remove();
    $('pdf').style.setProperty('--ar', N.size[0] + '/' + N.size[1]); const text = new Set(N.sents.map((s) => s[5])), P = Array.from({ length: N.pages + 1 }, () => []); for (const a of N.areas) if (B.has(a[5]) && (B.get(a[5]).kind === 'raw' || !text.has(a[5]))) P[a[0]].push(a); for (const a of N.sents) if (B.has(a[5])) P[a[0]].push(a);
    for (let i = 1; i <= N.pages; i++) {
      let g = $('p' + i); if (!g) { g = mk('div', 'pg'); g.id = 'p' + i; g.append(mk('div', 'v'), mk('span', '', String(i))); $('pdf').append(g); } g.querySelectorAll('.ar,i,u').forEach((e) => e.remove());
      seePage.unobserve(g); seePage.observe(g);
      P[i].sort((a, b) => (b[3] - b[1]) * (b[4] - b[2]) - (a[3] - a[1]) * (a[4] - a[2])).forEach((a) => { const e = box(a, 'button'), b = B.get(a[5]); e.type = 'button'; e.className = 'ar'; e.tabIndex = -1; e.dataset.it = ro ? 'areaR' : 'area'; e.dataset.s = a[5] + '-' + (a[6] ?? ''); e.dataset.commentTarget = ''; e.onclick = () => goDoc(b, a[6]); g.append(e); });
    }
  };
  const swap = (N) => {
    dropPv(); harvest(); const old = D, was = new Map(B), re = JSON.stringify([old.labels, old.cites]) !== JSON.stringify([N.labels, N.cites]), refill = [], top = on?.el.getBoundingClientRect().top; D = N; TEX.set(D); learn(); B.clear();
    D.blocks = D.blocks.map((b) => {
      const o = b.id && was.get(b.id); if (!o) return b; const like = (x) => JSON.stringify([x.kind, x.env, x.cls, x.level, x.wide, x.img, x.crop, !!x.num]); if (o.kind !== 'label' && (like(o) !== like(b) || b.crop)) { if (on === o) on = null; return b; }
      if (o.num !== b.num) { o.num = b.num; const n = o.el.querySelector(':scope>.n'); if (n) n.textContent = b.kind === 'caption' ? b.num + ':' : b.num; } if (o.tex !== b.tex || re) refill.push(o); Object.assign(o, { tex: b.tex, pos: b.pos }); B.set(o.id, o); return o;
    });
    for (const [id, e] of [...edits]) if (!e.local && !e.saving && (e.tex === B.get(id)?.tex || D.applied?.[id] === e.tex)) edits.delete(id);
    lay(); for (const b of refill) if (!b.dirty && document.activeElement !== b.t) fill(b); B.forEach(mark); if (sen && !sen.isConnected) sen = null; if (on && !on.el.isConnected) on = null; if (on && top != null) $('doc').scrollTop += on.el.getBoundingClientRect().top - top;
    SV = null; if (srcOn) segs().then(layS, (e) => say(() => L('nosrc', e?.code || '?'), true)); state(); cards(); people(); drawCk(); ckBtn(); pins();
  };
  /* the PDF of a sync that ran in a browser is drawn by pdf.js, page by page as they come into view */
  const docs = new Map(), shot = new Map(), pdfjs = async () => { if (!window.pdfjsLib) await lib('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; return pdfjsLib; };
  const openPdf = (url) => { let p = docs.get(url); if (!p) { docs.forEach((o, u) => { if (u !== D.pdf && u !== pv?.N.pdf) { docs.delete(u); o.then((x) => x.destroy(), () => {}); } }); p = pdfjs().then(async (l) => l.getDocument({ url, isEvalSupported: false }).promise); docs.set(url, p); p.catch(() => { docs.delete(url); if (url !== D.pdf) return; say(() => L('nopdf') + ' '); const a = mk('a', '', L('openpdf')); a.href = D.pdf; a.target = '_blank'; a.rel = 'noopener'; $('msg').append(a); }); } return p; };
  const draw = async (url, n, r, w) => { const pdf = await openPdf(url), p = await pdf.getPage(n), z = w / ((r[2] - r[0]) * p.view[2]), v = p.getViewport({ scale: z, offsetX: -r[0] * p.view[2] * z, offsetY: -r[1] * p.view[3] * z }), c = mk('canvas'); c.width = Math.round(w); c.height = Math.round((r[3] - r[1]) * p.view[3] * z); await p.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: v }).promise; return c; };
  const drawPage = async (g) => { const url = V().pdf, w = Math.min(2200, Math.max(600, g.clientWidth * (devicePixelRatio || 1))); if (!url || !g.clientWidth || (g.url === url && g.w > w * 0.75)) return; g.url = url; g.w = w; try { const c = await draw(url, +g.id.slice(1), [0, 0, 1, 1], w); if (g.url !== url || !g.isConnected) return; c.dataset.ia = 'page'; c.dataset.n = g.id.slice(1); c.setAttribute('role', 'img'); c.setAttribute('aria-label', L('page', g.id.slice(1))); g.firstChild.replaceChildren(c); shot.delete(g); shot.set(g, 1); for (const o of shot.keys()) { if (shot.size <= 14) break; shot.delete(o); if (o !== g && o.isConnected && !o.near) { o.firstChild.replaceChildren(); o.url = null; } } } catch { g.url = null; } };
  const seePage = new IntersectionObserver((l) => l.forEach((x) => { x.target.near = x.isIntersecting; if (x.isIntersecting) drawPage(x.target); }), { root: $('pdf'), rootMargin: '900px 0px' });
  const seeCrop = new IntersectionObserver((l) => l.forEach(async (x) => { const i = x.target; if (!x.isIntersecting || i.url === D.pdf) return; i.url = D.pdf; try { const [n, ...r] = i.crop, c = await draw(D.pdf, n, r, Math.min(1900, (r[2] - r[0]) * 2300)); i.width = c.width; i.height = c.height; i.getContext('2d').drawImage(c, 0, 0); } catch { i.url = null; } }), { root: $('doc'), rootMargin: '900px 0px' });
  /* main.tex with the saved changes in it: [text, what went in, what did not fit any more, pieces] */
  const applied = (S) => {
    const T = S.map((x) => ({ ...x })), ix = new Map(T.map((x, i) => [x.id, i])), done = [], left = [];
    for (const [id, e] of [...edits].sort((a, b) => (a[0].startsWith('g-') ? 0 : 1) - (b[0].startsWith('g-') ? 0 : 1))) {
      const i = ix.get(id), x = T[i], was = S[i]?.tex; if (!x) { left.push(id); continue; } let v = e.tex; if (v !== was && e.base !== was) v = x.kind === 'gap' ? null : DIFF.merge(e.base, e.tex, was);
      if (v == null || (!v.trim() && ['title', 'head', 'caption', 'raw'].includes(x.kind))) { left.push(id); continue; }
      if (v.trim() || x.kind === 'gap') x.tex = v; else { x.tex = ''; T[i - 1].tex = T[i - 1].tex.replace(/\\item $/, ''); T[i + 1].tex = T[i + 1].tex.replace(/^\n/, ''); } done.push([id, e.tex, v]);
    }
    return [T.map((x) => x.tex).join('').replace(/\n{4,}/g, '\n\n'), done, left, T];
  };
  const no = (k, ...a) => ({ m: () => L(k, ...a) }), step = (k, ...a) => say(() => L(k, ...a)), upload = async (d, type) => { try { return (await assets.upload(new Blob([d], { type }))).id; } catch (e) { throw no(e?.code === 'unsupported_type' ? 'noup' : 'upfail', e?.message || e?.code || '?'); } };
  const sync = async () => {
    if (!db) throw no('nodb'); assets ??= await window.claude.use('assets').catch(() => null); if (!assets) throw no('noup', ''); const lock = db.doc('head/lock'), me = (uid || 'x') + '-' + Math.random().toString(36).slice(2), now = () => new Date().toISOString();
    const l = await lock.acquire({ holder: me, ttlMs: 180000, data: { by: uid, at: now() } }); if (!l.acquired) throw no('busy');
    try {
      for (let k = 0; ; k++) {
        const base = (await db.doc('head/now').get()).data() || null; if (base && base.content !== D.cid && base.at > D.built) { headDoc = base; await take(base); }
        const cur0 = base && base.content === D.cid ? base : null, E = await LATEX.engine(), [tex, done, left, T] = D.sha ? applied(await segs()) : [await LATEX.paperTex(), [], [], []], refs1 = [...newbib].filter(([, r]) => r.raw); if (!done.length && !refs1.length && D.sha && (!base?.pack || base.pack === E.paper) && (base?.files || '') === (await fileList()).map((f) => f.url).join()) throw no(left.length ? 'left' : 'nothing', left.length);
        step('s1'); await LATEX.warm(); await addFiles(); let bib = cur0?.bib ? (await db.doc('bibfile/' + cur0.bib).get()).data()?.bib : await LATEX.paperBib(); if (!bib) throw no('nobib'); const day = new Date(), z = (v) => String(v).padStart(2, '0');
        for (const [, r] of refs1) bib = bib.replace(/\n+$/, '') + `\n\n% added from the paper page on ${day.getFullYear()}-${z(day.getMonth() + 1)}-${z(day.getDate())}; NOT compared with a primary record yet\n${r.raw}\n`;
        let R; try { R = await LATEX.build(tex, bib, (n) => step('s2', n)); } catch (e) { if (e.code === 'latex') e.at = spot(tex, T, e); throw e; }
        step('s3'); const bytes = R.pdf.slice(), pdf = await (await pdfjs()).getDocument({ data: R.pdf, isEvalSupported: false }).promise, { D: N, index } = await PAPER.data({ tex, bib, auxText: R.aux, log: R.log, pdf, old: D, extra: LATEX.extra() });
        harvest(); for (const b of B.values()) flush(b); if (k < 2 && done.some(([id, v]) => /\n\s*\n/.test(v) && edits.has(id) && edits.get(id).tex !== v)) continue;       // a paragraph that was split was changed again meanwhile: once more, with that
        step('s4'); N.applied = Object.fromEntries(done.map(([id, v]) => [id, v])); const [P, C] = await Promise.all([upload(bytes, 'application/pdf'), upload(JSON.stringify(N), 'application/json')]), t = new Date(), vid = `v${String(t.getFullYear()).slice(2)}${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}${z(t.getSeconds())}`;
        await db.doc('versions/' + vid).set({ at: now(), label: '', tex, blocks: index, next: N.next }); if (refs1.length) await db.doc('bibfile/' + vid).set({ bib }); await db.doc('vlist/' + vid).set({ at: now(), label: '', n: done.length + refs1.length, sha: N.sha, by: uid, pdf: P });
        const there = (await db.doc('head/now').get()).data() || null; if ((there?.content || '') !== (base?.content || '')) throw no('raced');
        const h = { content: C, pdf: P, sha: N.sha, vid, at: now(), by: uid, bib: refs1.length ? vid : cur0?.bib || null, pack: E.paper, files: filed }; await db.doc('head/now').set(h); headDoc = h;
        for (const [id, v] of done) if (edits.get(id)?.tex === v) edits.delete(id); refs1.forEach(([key]) => newbib.delete(key)); swap(Object.assign(N, { cid: C, pdf: '/_blob/' + P, vid }));
        const text = new Map(D.blocks.filter((b) => b.id).map((b) => [b.id, b.tex])); for (const [id, v] of done) { const r = db.doc('edits/' + id), d = (await r.get()).data(); if (!d) continue; if (d.tex === v) await r.delete(); else { const nb = text.get(id) ?? v; await r.update({ base: nb }); if (edits.has(id)) edits.get(id).base = nb; } } for (const [key] of refs1) await db.doc('bib/' + key).delete();
        const w = N.warnings.map((x) => x.replace(/ on (?:input line|page).*$/, '')); state(); say(() => L('s5', N.pages, N.main_end) + (w.length ? ' ' + L('undef', w.join('; ')) : '') + (left.length ? ' ' + L('left', left.length) : ''), !!(w.length || left.length)); return;
      }
    } finally { lock.delete().catch(() => {}); }
  };
  /* main.tex with all changes of now, compiled for this browser only: for the preview and for the checks; nothing is stored */
  const make = async () => {
    const [tex, done, left, T] = applied(await segs()), refs1 = [...newbib].filter(([, r]) => r.raw), h = headDoc?.content === D.cid ? headDoc : null; await LATEX.warm(); await addFiles(); let bib = h?.bib ? (await db.doc('bibfile/' + h.bib).get()).data()?.bib : await LATEX.paperBib(); if (!bib) throw no('nobib'); for (const [, r] of refs1) bib = bib.replace(/\n+$/, '') + '\n\n' + r.raw + '\n';
    const key = [D.cid || D.sha, filed, tex, bib].join('\u0001'); if (last?.key === key) return last; let R; try { R = await LATEX.build(tex, bib, () => {}, true); } catch (e) { if (e.code === 'latex') e.at = spot(tex, T, e); throw e; }
    const url = URL.createObjectURL(new Blob([R.pdf], { type: 'application/pdf' })), pdf = await (await pdfjs()).getDocument({ data: R.pdf, isEvalSupported: false }).promise, { D: N } = await PAPER.data({ tex, bib, auxText: R.aux, log: R.log, pdf, old: D, extra: LATEX.extra() }), page1 = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => i.str); pdf.destroy(); N.pdf = url; if (last && last !== pv) URL.revokeObjectURL(last.N.pdf);
    return (last = { key, tex, bib, log: R.log, T, N, page1, left, n: done.length + refs1.length + ((h?.files || '') === filed ? 0 : 1), text: new Map(N.blocks.filter((b) => b.id).map((b) => [b.id, b.tex])) });
  };
  const showPv = (m) => { const old = pv; pv = m?.n ? m : null; if (old && old !== pv && old !== last) URL.revokeObjectURL(old.N.pdf); if (old === pv) return; layPdf(); drawCk(); state(); I18N.paint($('pdf')); pins(); if (sen?.isConnected && on) where(on).forEach((a) => $('p' + a[0])?.append(box(a, 'i'))); }, dropPv = () => { const o = pv; pv = null; pvErr = null; fnew = false; if (o && o !== last) URL.revokeObjectURL(o.N.pdf); };
  /* the preview follows the changes: it starts when nobody has typed for a moment, and waits while the page is hidden or a sync runs */
  const soon = (ms = 1800) => { clearTimeout(pvT); if (pvOn && !ro && db && D?.sha && !running) pvT = setTimeout(tick, ms); };
  const tick = async () => {
    if (!pvOn || running || pvBusy || document.hidden) return; if (Date.now() - typedAt < 1500) return soon(700); if (!edits.size && !newbib.size && !fnew && !pv) { pvErr = null; return pvSay(); }
    const s = esig(); pvBusy = true; pvSay(); try { const m = await inLane(() => (running ? null : make())); if (m && pvOn && !running) { pvErr = null; showPv(m); } } catch (e) { pvErr = e; } pvBusy = false; pvSay(); if (s !== esig()) soon(300);
  };
  const esig = () => JSON.stringify([D.cid, [...edits].map(([k, e]) => [k, e.tex]), [...newbib.keys()]]);
  const pvSay = () => { $('pvb').hidden = ro || !D?.sha || !db; $('pva').checked = pvOn; $('pvt').className = pvErr ? 'bad' : ''; $('pvt').textContent = pvBusy ? L('pvrun') : pvErr ? L('pverr', errSay(pvErr)) : pv ? L('pvis') : pvOn ? L('pvsync') : L('pvoff'); if (pvErr?.at && !pvBusy) $('pvt').append(' ', goErr(pvErr.at)); };
  const errSay = (x) => { const f = /File `([^']+)' not found/.exec(x.message || ''); return x.m ? x.m() : f ? L('pvfile', f[1]) : x.message || x.code || String(x); }, goErr = (id) => { const a = mk('button', '', L('gothere')); a.type = 'button'; a.onclick = async () => { const b = B.get(id); if (b) return goDoc(b); if (!srcOn) await setSrc(true); if (srcOn) goSeg(id); }; return a; };
  $('pva').onchange = () => { pvOn = $('pva').checked; try { localStorage.setItem('paper-auto', pvOn ? '1' : '0'); } catch {} if (pvOn) soon(100); else { clearTimeout(pvT); pvErr = null; showPv(null); } pvSay(); }; document.addEventListener('visibilitychange', () => { if (!document.hidden && D && sig !== '' ) soon(300); });
  /* the paragraph a LaTeX error points at */
  const spot = (tex, T, e) => { if (!e.line) return null; const line = tex.split('\n')[e.line - 1] || '', q = e.near.replace(/^\.\.\./, '').trim(); if (q && !line.includes(q)) return null; let p = tex.split('\n').slice(0, e.line - 1).join('\n').length + 1 + Math.max(0, q ? line.indexOf(q) + q.length - 1 : 0), n = 0; for (const x of T) { n += x.tex.length; if (p < n) return x.id; } return null; };
  $('sync').onclick = async () => {
    if (running) return; harvest(); for (const b of B.values()) flush(b); running = true; $('sync').disabled = true; for (let i = 0; i < 100 && (busy.size || again.size); i++) await new Promise((r) => setTimeout(r, 100));
    clearTimeout(pvT); try { if ([...edits.values()].some((e) => e.failed || e.local)) throw no('unsaved'); await inLane(sync); }
    catch (x) { const lost = /File `([^']+)' not found/.exec(x.message || ''), b = B.get(x.at); say(x.m || (() => (x.code === 'latex' ? (lost ? L('nofile', lost[1]) : L('laterr', x.message, x.line || '?')) : L('syncbad', x.message || x.code || String(x)))), true); if (x.code === 'latex' && x.at) { const a = mk('button', '', L('gothere')); a.type = 'button'; a.onclick = async () => { if (b) return goDoc(b); if (!srcOn) await setSrc(true); if (srcOn) goSeg(x.at); }; $('msg').append(' ', a); } }
    running = false; $('sync').disabled = false; newer(); soon();
  };
  /* ---- comments: claude.ai keeps and shows them; this page says where each one belongs and goes there, in the text and in the PDF, when one is opened ---- */
  let ca = null, ths = [], known = new Map(), cmode = false, pinT = 0;
  const spotOf = (path) => { const m = [...String(path).matchAll(/(?:^|[^\w-])(b\d{3,})(?:-(\d+))?(?![\w-])/g)].at(-1); let id = m?.[1], n = m?.[2]; if (!id) { let e = null; try { e = document.querySelector(path); } catch {} const a = e?.closest('.ar'), t = e?.closest('.s'); [id, n] = a ? a.dataset.s.split('-') : t ? t.id.split('-') : [e?.closest('.b')?.id]; } const b = B.get(id); return b ? { b, n: n ? +n : null } : null; };
  const paneAt = (e, P, x) => { const r = e.getClientRects()[0], v = P.getBoundingClientRect(); return r && v.height && r.top + 10 > v.top && r.top + 4 < v.bottom ? { x: (x ?? r.left) + scrollX, y: r.top + 8 + scrollY } : null; };
  const pinAt = ({ b, n }) => { const e = (n != null && $(b.id + '-' + n)) || b.el, p = e.isConnected && paneAt(e, $('doc'), paper.getBoundingClientRect().right - 12); if (p) return p; for (const a of document.querySelectorAll(`.ar[data-s="${b.id}-${n ?? ''}"]${n == null ? `,.ar[data-s^="${b.id}-"]` : ''}`)) { const q = paneAt(a, $('pdf')); if (q) return q; } return null; };
  const pinNow = () => { document.querySelectorAll('.cmtd').forEach((e) => e.classList.remove('cmtd')); if (!ca) return; const m = {}, used = new Map(); for (const t of ths) { const a = spotOf(t.anchor); if (!a) continue; if (!t.resolved) { (a.n != null && $(a.b.id + '-' + a.n) ? [$(a.b.id + '-' + a.n)] : [a.b.t || a.b.box]).concat([...document.querySelectorAll(`.ar[data-s="${a.b.id}-${a.n ?? ''}"]`)]).forEach((e) => e?.classList.add('cmtd')); } if (t.resolved && !t.active) continue; const p = pinAt(a); if (!p) continue; const k = Math.round(p.x) + ':' + Math.round(p.y / 20), c = used.get(k) || 0; used.set(k, c + 1); m[t.id] = { x: p.x - 26 * c, y: p.y }; } ca.placed(m); };
  const pins = () => { if (!ca || pinT) return; pinT = requestAnimationFrame(() => { pinT = 0; pinNow(); }); };
  const goBoth = ({ b, n }) => { goDoc(b, n); showPdf(b, true); pins(); };
  const talk = async () => {
    if (!comments?.customAnchors) return;
    try { ca = await comments.customAnchors({
      mode: (v) => { cmode = v; document.body.classList.toggle('cmode', v); if (!v) { ths = []; pins(); } },
      threads: (l) => { const fresh = l.find((t) => t.active && !ths.find((o) => o.id === t.id && o.active)); ths = l; l.forEach((t) => known.set(t.id, t.anchor)); pinNow(); const a = fresh && spotOf(fresh.anchor); if (a) { pick(a.b); if (a.n != null) pickS($(a.b.id + '-' + a.n)); showPdf(a.b); } },
      reveal: (id) => { const a = known.has(id) && spotOf(known.get(id)); if (a) goBoth(a); },
    }); pins(); } catch { ca = null; }
  };
  for (const P of [$('doc'), $('pdf')]) P.addEventListener('scroll', pins, { passive: true }); addEventListener('resize', pins);
  /* in comment mode a click means “comment on this sentence”, on the PDF too: the comment is tied to the sentence, not to the page picture, so it stays with it after a sync */
  for (const k of ['pointerdown', 'mousedown', 'click']) document.addEventListener(k, (e) => {
    if (!cmode || !ca || !e.target.closest?.('#doc,#pdf')) return; if (k !== 'click') { if (e.target.closest('.ar')) e.preventDefault(); return; } e.preventDefault(); e.stopPropagation(); const g = getSelection(); if (g.rangeCount && !g.isCollapsed && paper.contains(g.anchorNode)) return comments.openComposer({ range: g.getRangeAt(0) }).catch(() => {});
    const a = e.target.closest('.ar'), [id, n] = a ? a.dataset.s.split('-') : [], b = a ? B.get(id) : B.get(e.target.closest('.b')?.id), el = a ? (n && $(id + '-' + n)) || b?.t || b?.box : e.target.closest('.s') || b?.t || b?.box; if (!el) return; ca.compose(ca.domAnchor(el)[0], { x: e.pageX, y: e.pageY }, { label: (el.textContent || b.num || '').trim().slice(0, 100) || undefined }).catch(() => {});
  }, true);
  /* ---- who is here and where: every open page tells the others its paragraph and sentence; nothing of it is stored ---- */
  let room = null, usr = null, tmv = 0, turn = 0, were = null, here = [];
  const moved = () => { clearTimeout(tmv); tmv = setTimeout(() => { if (room && on) room.presence({ at: on.id, s: sen?.isConnected && on.el.contains(sen) ? +sen.id.split('-')[1] : null }).catch(() => {}); }, 120); };
  const inView = (e, P) => { const r = e.getBoundingClientRect(), v = P.getBoundingClientRect(); return v.height > 0 && r.bottom > v.top && r.top < v.bottom; };
  /* a reader who only scrolls is where the middle of the pane is; the clicked sentence stays the place while it is in sight */
  const scrolled = (P) => { if (!room || !D || !P.clientHeight) return; if (on && [P === $('doc') ? on.el : null, ...P.querySelectorAll('.pg i')].some((e) => e && inView(e, P))) return;
    const v = P.getBoundingClientRect(), y = v.top + v.height / 2; let id;
    if (P === $('doc')) id = [...B.values()].find((b) => b.el.getBoundingClientRect().bottom > y)?.id;
    else { const g = [...P.querySelectorAll('.pg')].find((e) => e.getBoundingClientRect().bottom > y); if (g) { const r = g.getBoundingClientRect(), q = (y - r.top) / r.height, n = +g.id.slice(1), far = (a) => Math.max(a[2] - q, q - a[4], 0); id = D.areas.filter((a) => a[0] === n).sort((a, b) => far(a) - far(b) || a[1] - b[1])[0]?.[5]; } }
    if (id) room.presence({ at: id, s: null }).catch(() => {}); };
  for (const P of [$('doc'), $('pdf')]) { let t = 0; P.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => scrolled(P), 300); }, { passive: true }); }
  const secOf = (b) => { let h = null; for (const x of D.blocks) { if (x.kind === 'head') h = x; if (x === b) break; } return h ? (h.num ? h.num + ' ' : '') + h.tex : ''; };
  const people = async () => {
    if (!room || !D) return; const me = ++turn, m = new Map();
    for (const p of room.peers()) { if (p.kind !== 'viewer') continue; const k = p.isMe ? 'me' : p.by || p.peer, o = m.get(k); if (!o || (p.isMe ? p.sameTab : p.updatedAt > o.updatedAt)) m.set(k, p); }        // two tabs of one person are one entry
    const l = [...m.values()].sort((a, b) => b.isMe - a.isMe || (a.peer < b.peer ? -1 : 1)), ps = (await usr?.profiles([...l.map((p) => p.by), ...(were?.by || [])].filter(Boolean)).catch(() => null)) || {}; if (me !== turn) return; here = l.filter((p) => !p.isMe && p.by).map((p) => p.by);
    document.querySelectorAll('.at,.pg u').forEach((e) => e.remove()); const face = (f) => { if (!f) return mk('span', 'fc', '?'); const i = mk('img', 'fc'); i.alt = ''; i.src = f.avatarUrl; i.style.borderColor = f.color; return i; };
    const chips = l.map((p) => { const f = ps[p.by], name = p.isMe ? L('you') : f?.name || L('some'), b = B.get(p.presence.at), n = Number.isInteger(p.presence.s) ? p.presence.s : null, c = mk('button', 'who'); c.type = 'button'; c.append(face(f), mk('span', '', name)); c.setAttribute('aria-label', name); c.classList.toggle('idle', !p.isMe && Date.now() - p.updatedAt > 3e5);
      if (p.isMe) { c.title = L('seen'); c.disabled = true; return c; } c.disabled = !b; c.title = b ? L('goto', name, secOf(b) || L('top')) : name; c.onclick = () => goDoc(b, n);
      if (b) { let w = b.el.querySelector('.at'); if (!w) b.el.append((w = mk('div', 'at'))); const i = face(f); i.title = name; w.append(i); const q = n == null ? [] : D.sents.filter((a) => a[5] === b.id && a[6] === n); (q.length ? q : D.areas.filter((a) => a[5] === b.id)).forEach((a) => { const u = box(a, 'u'); if (!q.length) u.className = 'par'; u.style.setProperty('--c', f?.color || '#888'); $('p' + a[0]).append(u); }); }
      return c; });
    /* people whose page is still coming back after a new version of this page: shown faded for two minutes at most */
    if (were && Date.now() - were.t < 12e4) for (const id of were.by) if (!here.includes(id)) { const c = mk('button', 'who idle'), name = ps[id]?.name || L('some'); c.type = 'button'; c.disabled = true; c.title = L('was', name); c.append(face(ps[id]), mk('span', '', name)); chips.push(c); }
    $('here').classList.toggle('many', chips.length > 2);
    $('here').replaceChildren(...chips.slice(0, 7), ...(chips.length > 7 ? [Object.assign(mk('span', '', '+' + (chips.length - 7)), { title: chips.slice(7).map((c) => c.textContent).join(', ') })] : []));
  };
  const meet = async () => { if (!window.claude) return; const [r, u] = await Promise.all(['room', 'user'].map((n) => window.claude.use(n).catch(() => null))); if (!r) return; usr = u; const c = (await u?.me())?.color; if (c) r.presence({ who: { c, t: Date.now() } }).catch(() => {}); room = r; moved(); if (were) setTimeout(people, 12e4); r.onPeers(people, () => { room = null; turn++; $('here').replaceChildren(); document.querySelectorAll('.at,.pg u').forEach((e) => e.remove()); }); setInterval(people, 60000); };
  /* ---- names of the people the shared data refers to; only ids are stored ---- */
  const who = async (ids) => (await usr?.profiles(ids.filter(Boolean))) || {};
  /* ---- citation search: insert or change \citep / \citet, add a reference to references.bib at the next sync ---- */
  const newbib = new Map(); let ct = null;
  const refs = () => [...[...newbib.values()].map((r) => r.row), ...D.bib], plainS = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const learn = () => refs().forEach((r) => (D.cites[r[0]] ??= [r[1], r[2]]));
  const cite = (t, done, chip, raw) => {
    const g = getSelection(); let r = null; if (!chip) { if (g.rangeCount && t.contains(g.anchorNode)) r = g.getRangeAt(0).cloneRange(); else { r = document.createRange(); r.selectNodeContents(t); } r.collapse(false); }
    const m = chip?.dataset.tex.match(/^\\cite([tp]?)((?:\[[^\]]*\])*)\{([^}]*)\}$/); ct = { r, done, chip, raw, opt: m?.[2] || '', keys: m ? m[3].split(',').map((k) => k.trim()) : [] };
    $('cs').value = m ? m[1] : D.blocks.filter((b) => /\\cite[[{]/.test(b.tex)).length > D.blocks.filter((b) => /\\cite[pt]/.test(b.tex)).length ? '' : 'p'; $('cq').placeholder = L('cq'); $('cq').value = $('cb').value = $('ce').textContent = ''; $('cdel').hidden = $('craw').hidden = !chip; $('ca').hidden = ro; $('ca').open = false; citeList(); $('cd').showModal(); $('cq').focus(); };
  const citeList = () => { const q = plainS($('cq').value).split(/\s+/).filter(Boolean), all = refs(), hit = all.filter((r) => { const h = plainS(r.join(' ')); return q.every((w) => h.includes(w)); }), by = new Map(all.map((r) => [r[0], r]));
    $('cp').replaceChildren(...ct.keys.map((k) => { const b = mk('button', 'pick', (by.has(k) ? `${by.get(k)[1]}, ${by.get(k)[2]}` : '? ' + k) + ' ×'); b.type = 'button'; b.title = L('del') + ': ' + k; b.onclick = () => { ct.keys = ct.keys.filter((x) => x !== k); citeList(); }; return b; }));
    $('cl').replaceChildren(...hit.slice(0, 60).map((r) => { const w = mk('div', 'ref1'), b = mk('button'); b.type = 'button'; b.setAttribute('aria-pressed', ct.keys.includes(r[0])); b.append(mk('b', '', r[3] || r[0]), mk('span', '', [r[1], r[2], r[4]].filter(Boolean).join(' · ')), mk('code', '', r[0])); b.onclick = () => { ct.keys = ct.keys.includes(r[0]) ? ct.keys.filter((x) => x !== r[0]) : [...ct.keys, r[0]]; citeList(); }; w.append(b);
      const st = refBad(r[0]); if (st) w.append(mk('small', st.s === 'error' ? 'mut' : 'bad', refSay(st)), refLink(st)); if (newbib.has(r[0])) { w.append(mk('small', '', L('bnew'))); if (!ro) { const x = mk('button', '', L('bdel')); x.type = 'button'; x.onclick = () => db.doc('bib/' + r[0]).delete().catch((e) => ($('ce').textContent = L('nosave', e.code))); w.append(x); } } return w; }));
    if (!hit.length) $('cl').append(mk('p', '', L('nohit'))); $('ck').disabled = !ct.keys.length; };
  $('cq').oninput = () => citeList(); $('cx').onclick = () => $('cd').close();
  $('ck').onclick = () => { const e = TEX.chip(`\\cite${$('cs').value}${ct.opt}{${ct.keys.join(',')}}`); if (ct.chip) ct.chip.replaceWith(e); else { const p = ct.r.cloneRange(); ct.r.insertNode(e); p.setStart(ct.r.commonAncestorContainer, 0); const b = e.previousSibling, z = b?.nodeType === 3 ? b.data : b?.textContent || ''; if (z && !/[\s\u00a0(]$/.test(z)) e.before(' '); if (e.nextSibling?.nodeType === 3 && /^[\p{L}\p{N}]/u.test(e.nextSibling.data)) e.after(' '); } $('cd').close(); ct.done(); };
  $('cdel').onclick = () => { const p = ct.chip.previousSibling, n = ct.chip.nextSibling; if (p?.nodeType === 3 && /[ \u00a0]$/.test(p.data) && (!n || (n.nodeType === 3 && /^[\s\u00a0.,;:)]/.test(n.data)))) p.data = p.data.slice(0, -1); ct.chip.remove(); $('cd').close(); ct.done(); }; $('craw').onclick = () => { $('cd').close(); ct.raw(); };
  $('cadd').onclick = async () => { const l = parseBib($('cb').value), no = (k, ...a) => ($('ce').textContent = L(k, ...a)); if (!l || !l.length) return no('badbib'); const all = refs();
    for (const e of l) { if (!/^[A-Za-z0-9_.:+-]+$/.test(e.key)) return no('badkey', e.key); if (!e.f.title || !e.f.author || !e.f.year) return no('badfld', e.key); const row = bibRow(e), k = all.find((r) => r[0].toLowerCase() === e.key.toLowerCase()), t = all.find((r) => plainS(r[3]).replace(/\W/g, '') === plainS(row[3]).replace(/\W/g, '')); if (k) return no('dupkey', e.key); if (t) return no('duptitle', t[0]); }
    if (!db) return no('nodb'); try { for (const e of l) { await db.doc('bib/' + e.key).set({ bib: e.raw, at: new Date().toISOString(), by: uid }); newbib.set(e.key, { row: bibRow(e), raw: e.raw }); if (!ct.keys.includes(e.key)) ct.keys.push(e.key); } $('cb').value = ''; no('added', l.length); learn(); citeList(); state(); } catch (x) { no('nosave', x?.code || '?'); } };
  /* ---- suggested changes: one document per person, suggest/<user id> = {items: {id: {b, base, tex, at}}}; an editor's answer is decided/<user id>~<id> = {ok, at, by} ---- */
  let sugs = new Map(), dec = new Map(), csn = 0, chain = Promise.resolve();
  const open = () => [...sugs].flatMap(([u, it]) => Object.entries(it).map(([id, v]) => ({ u, id, ...v, d: dec.get(u + '~' + id) }))).filter((x) => typeof x.tex === 'string' && typeof x.base === 'string' && (!x.d || x.u === uid)).sort((a, b) => (a.at < b.at ? -1 : 1));
  const own = (f) => (chain = chain.catch(() => {}).then(async () => { if (!db || !uid) throw { code: 'no_id' }; const r = db.doc('suggest/' + uid), s = await r.get(), items = structuredClone(s.data()?.items || {}); f(items); if (Object.keys(items).length) await r.set({ items }); else await r.delete(); sugs.set(uid, items); cards(); }));
  const suggest = (b, tex) => {
    if (b.el.querySelector('.sg')) return b.el.querySelector('.sg [contenteditable],.sg textarea').focus(); const base = cur(b), rich = b.kind !== 'raw' && TEX.ok(base) && TEX.ok(tex ?? base), s = mk('div', 'sg'), row = mk('div', 'row'), txt = tex ?? base; let e;
    if (rich) { e = mk('div', 't'); e.contentEditable = 'true'; e.lang = 'en'; e.setAttribute('role', 'textbox'); e.append(...txt.split('\n\n').flatMap((p, i) => [...(i ? ['\n\n'] : []), TEX.render(p)])); e.addEventListener('paste', (v) => { v.preventDefault(); insert((v.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ')); }); e.addEventListener('drop', (v) => v.preventDefault()); e.addEventListener('keydown', (v) => { if (v.key === 'Enter' && !v.isComposing) { v.preventDefault(); if (b.kind === 'para') insert('\n\n\u200b'); } });
      e.addEventListener('click', (v) => { const c = v.target.closest('.chip'); if (c && /^\\cite[tp]?[[{]/.test(c.dataset.tex)) cite(e, () => {}, c, () => {}); }); }
    else { e = mk('textarea', 'src'); e.value = txt; e.rows = Math.min(20, Math.max(4, Math.ceil(txt.length / 80) + txt.split('\n').length)); }
    e.setAttribute('aria-label', L('sgh')); const bt = (k, f, c) => { const x = mk('button', c || '', L(k)); x.type = 'button'; x.dataset.i = k; x.onmousedown = (v) => v.preventDefault(); x.onclick = f; row.append(x); return x; }, h = mk('div', 'by', L('sgh')); h.dataset.i = 'sgh'; const val = () => (rich ? TEX.serialise(e) : e.value.trim()); s.val = val; s.base = base;
    if (rich && ['para', 'li', 'caption'].includes(b.kind)) bt('cite1', () => cite(e, () => {})); bt('cancel', () => s.remove());
    const go = bt('send', async () => { const v = val(); if (v === base) return say(() => L('same'), true); go.disabled = true; const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      try { await own((it) => (it[id] = { b: b.id, base, tex: v, at: new Date().toISOString() })); s.remove(); say(() => L('sgok')); }
      catch { const [o, n] = DIFF.plain(base, v), text = `${L('cmt')}\n- ${o.slice(0, 1500)}\n+ ${n.slice(0, 1500)}`;                 // people who may not write data: the suggestion becomes a comment, or text to copy into one
        try { if (!comments) throw 0; await comments.create({ anchor: await comments.anchorFor(b.t || b.box), text }); s.remove(); say(() => L('sgcm')); }
        catch { let a = s.querySelector('.copy'); if (!a) { a = mk('textarea', 'src copy'); a.readOnly = true; a.rows = 6; s.append(a); bt('copy', async () => { a.select(); try { await navigator.clipboard.writeText(a.value); say(() => L('copied')); } catch { say(() => L('selcopy')); } }); } a.value = text; go.disabled = false; say(() => L('sgno'), true); } } }, 'main');
    s.append(h, e, row); b.el.insertBefore(s, b.el.querySelector('.cards')); e.focus(); };
  const cards = async () => {
    if (!D) return; const me = ++csn, l = open(), p = await who(l.map((x) => x.u)); if (me !== csn) return; document.querySelectorAll('.cards').forEach((e) => e.remove());
    for (const x of l) { const b = B.get(x.b), at = b?.el || $('orph'); let w = at.querySelector('.cards'); if (!w) at.append((w = mk('div', 'cards')));
      const c = mk('div', 'card'), h = mk('div', 'by'), f = p[x.u], mine = x.u === uid, row = mk('div', 'row'), bt = (k, fn, cl) => { const e = mk('button', cl || '', L(k)); e.type = 'button'; e.onclick = fn; row.append(e); return e; }; c.dataset.id = x.id;
      if (f?.avatarUrl) { const i = mk('img', 'fc'); i.alt = ''; i.src = f.avatarUrl; i.style.borderColor = f.color; h.append(i); } h.append(mk('span', '', mine ? L('sgme', when(x.at)) : L('sgby', f?.name || L('some'), when(x.at)))); const d = DIFF.show(mk('div', 'chg'), DIFF.runs(x.base, x.tex), true); c.append(h, d);
      const bad = (e) => say(() => L('nosave', e?.code || '?'), true);
      if (x.d) { row.append(mk('span', '', L(x.d.ok ? 'was1' : 'was0'))); bt('ok', () => own((it) => delete it[x.id]).catch(bad)); }
      else {
        if (!ro) { const m = b ? DIFF.merge(x.base, x.tex, cur(b)) : null, ans = async (ok) => { try { await db.doc('decided/' + x.u + '~' + x.id).set({ ok, at: new Date().toISOString(), by: uid }); dec.set(x.u + '~' + x.id, { ok }); cards(); } catch (e) { bad(e); } };
          const take = (v) => { flush(b); put(b, v); fill(b); if (!mine) ans(true); else own((it) => delete it[x.id]).catch(bad); };
          if (!b) row.append(mk('span', '', L('gone'))); else if (m == null) { row.append(mk('span', 'bad', L('clash'))); bt('whole', () => take(x.tex)); } else bt('acc', () => take(DIFF.merge(x.base, x.tex, cur(b)) ?? m), 'main'); if (!mine) bt('dec', () => ans(false)); }
        if (mine) { if (b) bt('edit', () => { own((it) => delete it[x.id]).then(() => suggest(b, DIFF.merge(x.base, x.tex, cur(b)) ?? x.tex), bad); }); bt('wdr', () => own((it) => delete it[x.id]).catch(bad)); } }
      c.append(row); w.append(c); }
    const n = l.filter((x) => !x.d).length; $('nsug').hidden = !n; $('nsug').textContent = L('nsug', n); };
  let sat = -1; $('nsug').onclick = async () => { if (srcOn) await setSrc(false); const l = [...document.querySelectorAll('.card')]; if (!l.length) return; sat = (sat + 1) % l.length; $('main').classList.remove('pdf'); l[sat].scrollIntoView({ block: 'center' }); const b = B.get(l[sat].closest('.b')?.id); if (b) { pick(b); pickS(null); showPdf(b); } };
  /* ---- history (editors): what changed between two stored versions, or since one; a paragraph can be put back ---- */
  const vers = new Map(); let vl = [], hs = 0;
  /* a version as segments: block texts and the LaTeX between them (`g-<id>` stands before block <id>) */
  const vload = async (id) => { if (id === 'now') return (await segs()).map((x) => ({ ...x, tex: segNow(x) })); if (!vers.has(id)) { const v = (await db.doc('versions/' + id).get()).data(); if (!v) throw { code: 'missing' }; const l = []; let p = 0; for (const [i, kind, s, n] of v.blocks) { l.push({ id: 'g-' + i, kind: 'gap', tex: v.tex.slice(p, s) }, { id: i, kind, tex: v.tex.slice(s, s + n) }); p = s + n; } l.push({ id: 'g-end', kind: 'gap', tex: v.tex.slice(p) }); vers.set(id, l); } return vers.get(id); };
  let SV = null; const segNow = (x) => edits.get(x.id)?.tex ?? x.tex;
  const segs = async () => { if (SV) return SV; if (!db) throw { code: 'no_db' }; let i = D.vid; if (!i) i = (await db.collection('vlist').limit(1000).get()).docs.filter((d) => d.data().sha === D.sha).sort((a, b) => (a.data().at < b.data().at ? 1 : -1))[0]?.id; if (!i) throw { code: 'missing' }; return (SV = await vload(i)); };
  /* ---- the LaTeX view (editors): the whole main.tex; a change is stored for the paragraph, or the place between two, it was made in ---- */
  let cm = null, marks = [], srcOn = false, wantSrc = false, sdirty = false, stm = 0, busyS = false, ltm = 0;
  const lib = (u) => new Promise((ok, no) => { const c = u.endsWith('.css'), e = mk(c ? 'link' : 'script'); if (c) { e.rel = 'stylesheet'; e.href = u; } else e.src = u; e.onload = ok; e.onerror = () => no({ code: 'editor' }); document.head.append(e); });
  const loadCM = async () => { if (window.CodeMirror) return; const p = 'https://cdnjs.cloudflare.com/ajax/libs/codemirror/5.65.16/'; await Promise.all([lib(p + 'codemirror.min.css'), lib(p + 'addon/dialog/dialog.min.css'), lib(p + 'codemirror.min.js')]); await Promise.all(['mode/stex/stex', 'addon/dialog/dialog', 'addon/search/searchcursor'].map((x) => lib(p + x + '.min.js'))); await Promise.all(['addon/search/search', 'addon/edit/matchbrackets'].map((x) => lib(p + x + '.min.js'))); };
  const layS = () => { busyS = true; const c = cm.getCursor(), y = cm.getScrollInfo().top, t = SV.map(segNow); cm.setValue(t.join('')); marks = []; let p = 0; cm.operation(() => SV.forEach((x, i) => { const q = p + t[i].length; if (x.kind !== 'gap') marks.push(cm.markText(cm.posFromIndex(p), cm.posFromIndex(q), { inclusiveLeft: true, inclusiveRight: true, clearWhenEmpty: false })); if (edits.has(x.id) && q > p) cm.markText(cm.posFromIndex(p), cm.posFromIndex(q), { className: 'cmch' }); p = q; })); cm.setCursor(c); cm.scrollTo(null, y); cm.clearHistory(); sdirty = false; busyS = false; };
  /* [start, end] of every segment in the editor; neighbours always meet, so the pieces add up to the whole text */
  const rangeS = () => { const o = []; let p = 0, k = 0; for (const x of SV) { if (x.kind === 'gap') { o.push([p, p]); continue; } const r = marks[k++].find(), s = r ? Math.max(p, cm.indexFromPos(r.from)) : p, e = r ? Math.max(s, cm.indexFromPos(r.to)) : s; o.at(-1)[1] = s; o.push([s, e]); p = e; } o.at(-1)[1] = cm.getValue().length; return o; };
  const harvest = () => { clearTimeout(stm); if (!cm || !sdirty) return; sdirty = false; busyS = true; const v = cm.getValue(), r = rangeS(); SV.forEach((x, i) => { const t = v.slice(r[i][0], r[i][1]); if (t === segNow(x)) return; const b = B.get(x.id); if (b) { put(b, t); fill(b); } else { if (t === x.tex) edits.delete(x.id); else edits.set(x.id, { base: x.tex, tex: t, kind: 'gap', at: new Date().toISOString(), by: uid, src: true, local: true }); write(x.id); } }); busyS = false; state(); cards(); };
  const later = () => { if (!srcOn || busyS) return; clearTimeout(ltm); ltm = setTimeout(() => { if (srcOn && !sdirty && cm.getValue() !== SV.map(segNow).join('')) layS(); }, 60); };       // a change that came from somewhere else
  const goSeg = (id, from = 0, to) => { const i = SV.findIndex((x) => x.id === id); if (i < 0) return; const r = rangeS()[i], a = cm.posFromIndex(r[0] + from), z = cm.posFromIndex(to == null ? r[1] : r[0] + to); cm.setCursor(a); cm.scrollIntoView({ from: a, to: a }, cm.getScrollInfo().clientHeight / 2.5); const m = cm.markText(a, z, { className: 'cmhit' }); setTimeout(() => m.clear(), 1600); };
  const goSrc = (b, n) => { harvest(); $('main').classList.remove('pdf'); const t = cur(b), c = b.kind === 'raw' ? [0] : TEX.split(t), k = n != null && same(b) && n < c.length ? n : null; pick(b); pickS(k == null ? null : $(b.id + '-' + k)); showPdf(b); goSeg(b.id, k == null ? 0 : c[k], k == null ? null : c[k + 1]); };
  const setSrc = async (v) => { if (v === srcOn) return;
    if (v) { for (const b of B.values()) flush(b); say(() => L('loading')); try { await Promise.all([loadCM(), segs()]); } catch (e) { return say(() => L('nosrc', e?.code || '?'), true); } say('');
      if (!cm) { cm = CodeMirror($('srcv'), { mode: 'stex', lineNumbers: true, lineWrapping: true, matchBrackets: true, inputStyle: 'contenteditable', spellcheck: true, extraKeys: { 'Ctrl-F': 'findPersistent', 'Cmd-F': 'findPersistent', 'Ctrl-H': 'replace', 'Cmd-Alt-F': 'replace', Tab: false, 'Shift-Tab': false } });
        cm.on('change', () => { if (busyS) return; sdirty = true; clearTimeout(stm); stm = setTimeout(harvest, 800); }); let t = 0; cm.on('cursorActivity', () => { if (busyS || !cm.hasFocus()) return; clearTimeout(t); t = setTimeout(() => { const p = cm.indexFromPos(cm.getCursor()), r = rangeS(), i = r.findIndex((x, j) => SV[j].kind !== 'gap' && p >= x[0] && p <= x[1]); if (i < 0) return; const b = B.get(SV[i].id); if (!b) return; const c = b.kind === 'raw' ? [] : TEX.split(cm.getValue().slice(...r[i])); let k = c.length - 1; while (k > 0 && c[k] > p - r[i][0]) k--; pick(b); pickS(k < 0 ? null : $(b.id + '-' + k)); showPdf(b); }, 250); }); }
      srcOn = true; $('main').classList.add('srcm'); $('main').classList.remove('pdf'); layS(); cm.refresh(); if (on) goSrc(on, sen?.isConnected && on.el.contains(sen) ? +sen.id.split('-')[1] : null); }
    else { harvest(); srcOn = false; $('main').classList.remove('srcm'); if (on) goDoc(on, sen?.isConnected && on.el.contains(sen) ? +sen.id.split('-')[1] : null); }
    $('m-par').setAttribute('aria-pressed', !srcOn); $('m-src').setAttribute('aria-pressed', srcOn); };
  $('m-par').onclick = () => setSrc(false); $('m-src').onclick = () => setSrc(true);
  /* ---- checks of the last sync: the official ACL format checker and the references against public records ---- */
  /* QK = the checks this browser made last (check.js), for one PDF; CK = checks.json, made outside the page: only some papers have it */
  let QK = null; const qkOn = () => !!QK && (QK.m.n ? pv === QK.m : !pv && QK.cid === D.cid), pubs = () => [...(stale() ? [] : CK?.pub || []), ...(qkOn() ? QK.l : [])];
  let CK = null; const stale = () => !!CK?.sha && (!!pv || CK.sha !== D.sha), refBad = (k) => { const r = CK?.refs[k]; return r && r.s !== 'ok' ? r : null; };
  const refSay = (r) => (r.s === 'none' ? L('rnone') : r.s === 'error' ? L('rerr') : L('rdiff')) + r.d.map(([f, v]) => f === 'url' ? ' ' + L('rweb') : ` ${f}: ${v}`).join(';'), refLink = (r) => { if (!/^https:\/\//.test(r.url || '')) return ''; const a = mk('a', '', r.src || L('rec')); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; return a; };
  const ckBtn = () => { $('chk').hidden = !CK && (ro || !db || !D?.sha); const n = QK ? QK.l.filter((p) => p.level === 'fix').length : CK && !stale() ? (CK.pub || []).filter((p) => p.level === 'fix').length + Object.values(CK.refs).filter((r) => r.s === 'none' || r.s === 'diff').length : 0; $('chk').textContent = L('chk') + (n ? ` (${n})` : ''); };
  /* marks of the format check on the PDF: red = to fix, amber = suggestion, grey = belongs to the review version */
  const ckLv = new Set(); let ckAt = -1, ckL = [];
  const marksOf = (l) => l.flatMap((p) => p.at?.length ? p.at : p.level === 'fix' && (p.page || /page (\d+)/.test(p.text)) ? [[p.page || +p.text.match(/page (\d+)/)[1], 0.01, 0.01, 0.99, 0.99]] : []).filter((a) => a[0] >= 1 && a[0] <= V().pages);
  const drawCk = () => { document.querySelectorAll('.pg b').forEach((e) => e.remove()); pubs().filter((p) => ckLv.has(p.level)).forEach((p) => marksOf([p]).forEach((a) => { const e = box(a, 'b'); e.className = 'ck-' + p.level; $('p' + a[0]).append(e); })); $('ckb').hidden = !ckLv.size || !document.querySelector('.pg b'); ckNo(); };
  const ckNo = () => { $('ckn').textContent = L('cknext', ckAt < 0 ? '–' : ckAt + 1, ckL.length); };
  /* neighbouring lines in one column are one stop */
  const goCk = (l, quiet) => { ckL = []; for (const a of marksOf(l)) { const z = ckL.at(-1); if (z && z.p === a[0] && (a[1] > 0.5) === (z.x > 0.5) && a[2] >= z.y && a[2] - z.y < 0.02) { z.y = a[2]; z.a.push(a); } else ckL.push({ p: a[0], x: a[1], y: a[2], a: [a] }); } ckAt = -1; if (!quiet) nextCk(); };
  const nextCk = () => { if (!ckL.length) return; ckAt = (ckAt + 1) % ckL.length; const c = ckL[ckAt], P = $('pdf'), g = $('p' + c.p); $('main').classList.add('pdf'); P.scrollTo({ top: g.offsetTop + g.offsetHeight * c.a[0][2] - P.clientHeight / 3 }); document.querySelectorAll('.pg b.on').forEach((e) => e.classList.remove('on')); [...g.querySelectorAll('b')].forEach((e) => { if (c.a.some((a) => box(a, 'b').style.cssText === e.style.cssText)) e.classList.add('on'); }); ckNo(); };
  $('ckn').onclick = nextCk; $('ckx').onclick = () => { ckLv.clear(); drawCk(); };
  const qkRun = async () => { harvest(); for (const b of B.values()) flush(b); clearTimeout(pvT); const m = await inLane(make); showPv(m); QK = { m, cid: D.cid, l: CHECK.run(m, C).map((x) => ({ ...x, get text() { return L(x.k, ...x.a); } })) }; ckBtn(); return QK.l; };
  const qkShow = (l) => { const o = [], fx = l.filter((p) => p.level === 'fix').length; o.push(mk('p', fx ? 'bad' : '', fx ? L('ckn', fx) : L('ck0')));
    for (const p of l) { const c = mk('div', 'card ck-' + p.level), w = mk('div', 'row'), bt = (k, f) => { const b = mk('button', '', L(k)); b.type = 'button'; b.onclick = () => { $('kd').close(); f(); }; w.append(b); }; c.append(mk('b', 'tag', L('lv_' + p.level)), mk('div', '', p.text)); if (p.at?.length) bt('ckshow', () => { ckLv.add(p.level); drawCk(); goCk([p]); }); if (p.id && B.has(p.id)) bt('gothere', () => goDoc(B.get(p.id))); if (w.childNodes.length) c.append(w); o.push(c); } return o; };
  $('chk').onclick = async () => {
    const q = mk('section'), z = mk('section'); if (CK) z.append(...ckCards()); $('kl').replaceChildren(q, z); $('kd').showModal(); if (ro || !db || !D.sha) return; q.append(mk('h3', '', L('qh')), mk('p', 'mut', L('qrun')));
    try { const l = await qkRun(); q.replaceChildren(mk('h3', '', L('qh')), mk('p', 'mut', L('qwhat')), ...qkShow(l)); } catch (e) { const p = mk('p', 'bad', L('qfail', errSay(e))); if (e?.at) { const g = goErr(e.at), f = g.onclick; g.onclick = () => { $('kd').close(); f(); }; p.append(' ', g); } q.replaceChildren(mk('h3', '', L('qh')), p); } };
  const ckCards = () => { const o = [], pub = CK.pub, fx = (pub || []).filter((p) => p.level === 'fix'), rv = (pub || []).filter((p) => p.level === 'review').length, hi = (pub || []).filter((p) => p.level === 'hint'), R = Object.entries(CK.refs), bad = R.filter(([, r]) => r.s !== 'ok'), by = new Map(refs().map((r) => [r[0], r]));
    const row = (lv, txt, note, l) => { const c = mk('div', 'card ck-' + lv), w = mk('div', 'row'); c.append(mk('b', 'tag', L('lv_' + lv)), mk('div', '', txt)); if (note) c.append(mk('div', 'mut', note)); if (!stale() && marksOf(l).length) { const b = mk('button', '', L('ckshow')); b.type = 'button'; b.onclick = () => { $('kd').close(); ckLv.add(lv); drawCk(); goCk(l); }; w.append(b); c.append(w); } o.push(c); };
    if (stale()) o.push(mk('p', 'bad', L('ckold')));
    o.push(mk('p', 'mut', L('ckat', when(CK.at))), mk('h3', '', L('ckf')), mk('p', '', !pub ? L('ckno') : fx.length ? L('ckn', fx.length) : L('ck0')));
    fx.forEach((p) => row('fix', p.text + (p.n > 1 ? ` ×${p.n}` : ''), '', [p])); const ax = CK.arx;
    hi.forEach((p) => row('hint', p.text, ax && /arXiv references/.test(p.text) ? L('ckarx', p.at?.length ? p.text.match(/\d+/)?.[0] : '?', ax.n) + ' ' + (ax.anth.length ? L('ckanth', ax.anth.map((x) => x[0]).join(', ')) : L('ckanth0')) : '', [p]));
    if (rv) row('review', L('ckrv'), '', pub.filter((p) => p.level === 'review'));
    o.push(mk('h3', '', L('ckr')), mk('p', '', L('ckrn', R.length - bad.length, R.length))); bad.forEach(([k, r]) => { const c = mk('div', 'card'), b = by.get(k); c.append(mk('b', '', b?.[3] || k), mk('div', 'by', [b?.[1], b?.[2], k].filter(Boolean).join(' · ')), mk('p', r.s === 'error' ? 'mut' : 'bad', refSay(r)), refLink(r)); o.push(c); }); o.push(mk('p', 'mut', L('ckwhy')));
    return o; };
  $('kx').onclick = () => $('kd').close();
  const hist = async () => { for (const b of B.values()) flush(b); $('hl').replaceChildren(mk('p', '', L('loading'))); $('hd').showModal();
    try { if (!db) throw { code: 'no_db' }; vl = (await db.collection('vlist').limit(1000).get()).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.at < b.at ? 1 : -1)); } catch (e) { return $('hl').replaceChildren(mk('p', 'bad', L('nohist', e?.code || '?'))); }
    if (!vl.length) return $('hl').replaceChildren(mk('p', '', L('nover'))); const nm = (v, i) => when(v.at) + (i ? '' : ' · ' + L('thispdf')) + (v.label ? ' · ' + v.label : '');
    $('hf').replaceChildren(...vl.map((v, i) => new Option(nm(v, i), v.id))); $('ht').replaceChildren(new Option(L('now'), 'now'), ...vl.map((v, i) => new Option(nm(v, i), v.id))); $('hf').selectedIndex = Math.min(1, vl.length - 1); $('ht').value = 'now'; hshow(); };
  const hshow = async () => { const me = ++hs, box1 = $('hl'), f = $('hf').value, t = $('ht').value; box1.replaceChildren(mk('p', '', L('loading'))); let o, n; try { [o, n] = await Promise.all([vload(f), vload(t)]); } catch (e) { if (me === hs) box1.replaceChildren(mk('p', 'bad', L('nohist', e?.code || '?'))); return; } if (me !== hs) return;
    [o, n] = [o, n].map((l, _, two) => l.filter((x) => { if (x.kind !== 'gap') return true; const t = two.map((q) => q.find((y) => y.id === x.id)?.tex); return t[0] != null && t[1] != null ? t[0].trim() !== t[1].trim() : false; }));
    const O = new Map(o.map((x, i) => [x.id, i])), N = new Map(n.map((x) => [x.id, x])), out = []; let h = '', gone = new Map(), last = null; for (const x of o) { if (N.has(x.id)) last = x.id; else (gone.get(last) || gone.set(last, []).get(last)).push(x); }
    const del = (k) => (gone.get(k) || []).forEach((x) => out.push(['del', x, x.tex, '', h, k])); del(null);
    for (const x of n) { if (x.kind === 'head') h = x.tex; const p = O.has(x.id) ? o[O.get(x.id)] : null; if (!p) out.push(['add', x, '', x.tex, h]); else if (p.tex !== x.tex) out.push(['chg', x, p.tex, x.tex, h]); del(x.id); }
    box1.replaceChildren(mk('p', '', out.length ? L('nchg', out.length) : L('nochg')), ...out.map(([k, x, a, b, sec, prev]) => { const c = mk('div', 'card'), r = mk('div', 'row'), bt = (q, fn) => { const e = mk('button', '', L(q)); e.type = 'button'; e.onclick = () => fn(e); r.append(e); }; c.append(mk('div', 'by', L('v' + k) + (sec ? ' · ' + sec : '')), DIFF.show(mk('div', 'chg'), DIFF.runs(a, b), true));
      const put1 = (e, d, v) => { put(d, v); fill(d); r.replaceChildren(mk('span', '', L('back'))); cards(); };
      const g = B.get(x.id); if (x.kind === 'gap') { bt('gothere', async () => { $('hd').close(); await setSrc(true); if (srcOn) goSeg(x.id); }); return c.firstChild.append(' · ' + L('gapw')), c.append(r), c; } if (g && N.has(x.id)) bt('gothere', () => { $('hd').close(); goDoc(g); }); if (t === 'now' && !ro) { if (k === 'chg') bt('restore', (e) => put1(e, g, a)); else if (k === 'del') { const q = B.get(prev); if (x.kind === 'para' && q?.kind === 'para') bt('restore', (e) => put1(e, q, cur(q) + '\n\n' + a)); else bt('copy', async (e) => { try { await navigator.clipboard.writeText(a); e.textContent = L('copied'); } catch { say(() => L('selcopy'), true); } }); } }
      if (r.childNodes.length) c.append(r); return c; })); };
  $('hist').onclick = hist; $('hf').onchange = $('ht').onchange = hshow; $('hx').onclick = () => $('hd').close();
  /* ---- the PDF of the last sync ---- */
  let dls = null;
  $('dl').onclick = async () => { const link = () => { const a = mk('a', '', L('openpdf')); a.href = D.pdf; a.target = '_blank'; a.rel = 'noopener'; say(() => L('dlno') + ' '); $('msg').append(a); }; if (!dls) return link(); $('dl').disabled = true; say(() => L('dling'));
    try { const r = await fetch(D.pdf); if (!r.ok) throw { code: r.status }; const t = new Date(D.built), z = (v) => String(v).padStart(2, '0'); await dls.save({ filename: `${C.file || 'paper'}-${z(t.getMonth() + 1)}${z(t.getDate())}-${z(t.getHours())}${z(t.getMinutes())}.pdf`, data: await r.blob() }); say(() => L('dled')); } catch (e) { if (e?.code === 'declined') say(''); else link(); } $('dl').disabled = false; };
  /* files added in the page (figures, tables, styles): each is an asset {name: base64}, listed in `files/<number>` = {name, url, size, at, by}; a file of the same name replaces the older one */
  const fileList = async () => (await db.collection('files').limit(1000).get()).docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.name < b.name ? -1 : 1));
  const addFiles = async () => { const l = await fileList(), k = l.map((f) => f.url).join(); if (k === filed) return; const x = await Promise.all(l.map((f) => fetch(f.url).then((r) => { if (!r.ok) throw { code: 'engine', message: f.name + ' ' + r.status }; return r.json(); }))); await LATEX.put(Object.assign({}, ...x)); filed = k; };
  const showFiles = async () => { let l = [], own = []; try { [l, own] = await Promise.all([fileList(), LATEX.names()]); } catch (e) { $('fe').textContent = L('dznot', e?.code || e); } const mine = new Map(l.map((f) => [f.name, f])), all = [...new Set([...own, ...mine.keys()])].filter((n) => !/^main\./.test(n) && n !== 'references.bib').sort(); $('ft').replaceChildren(...all.map((n) => { const f = mine.get(n), r = mk('div', 'ref1'), t = mk('code', '', n); r.append(t, mk('span', 'sp')); if (/\.(png|jpe?g|pdf)$/i.test(n)) { const b = mk('button', '', L('fcopy')); b.type = 'button'; b.onclick = async () => { const s = `\\includegraphics[width=\\linewidth]{${n}}`; try { await navigator.clipboard.writeText(s); b.textContent = L('copied'); } catch { $('fe').textContent = s; } }; r.append(b); } if (f) { r.append(mk('small', 'mut', when(f.at))); const b = mk('button', '', L('del')); b.type = 'button'; b.onclick = async () => { b.disabled = true; await db.doc('files/' + f.id).delete().catch(() => {}); showFiles(); }; r.append(b); } return r; })); };
  $('fl').onclick = () => { $('fe').textContent = ''; $('ft').replaceChildren(mk('p', '', L('loading'))); $('fd').showModal(); showFiles(); }; $('fx').onclick = () => $('fd').close();
  $('fu').onchange = async () => { const list = [...$('fu').files]; $('fu').value = ''; $('fe').textContent = ''; const have = await fileList(); for (const f of list) { const dir = $('fp').value.trim().replace(/^\/+|\/+$/g, ''), name = (dir ? dir + '/' : '') + f.name.replace(/\s+/g, '_'); if (!/^[A-Za-z0-9_.\/-]+$/.test(name) || name.includes('..') || !/\.(png|jpe?g|pdf|tex|sty|cls|bst|def|cfg)$/i.test(name) || /^(main\.|references\.bib)/.test(name)) { $('fe').textContent = L('fbad', f.name); continue; } if (f.size > 9e6) { $('fe').textContent = L('fbig', f.name); continue; }
      try { $('fe').textContent = L('fup1', name); const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); assets ??= await window.claude.use('assets'); const u = '/_blob/' + (await upload(JSON.stringify({ [name]: btoa(s) }), 'application/json')), old = have.find((x) => x.name === name); await db.doc('files/' + (old?.id || 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))).set({ name, url: u, size: f.size, at: new Date().toISOString(), by: uid }); $('fe').textContent = L('fok'); filed = '?'; fnew = true; soon(300); } catch (e) { $('fe').textContent = e.m ? e.m() : L('dznot', e?.code || e); } } showFiles(); };
  /* the LaTeX source of this PDF as a zip file: main.tex, references.bib, figures, styles */
  $('dz').onclick = async () => { $('dz').disabled = true; say(() => L('dling')); try { const h = headDoc, v = (await db.doc('versions/' + D.vid).get()).data(), bib = h?.bib ? (await db.doc('bibfile/' + h.bib).get()).data()?.bib : await LATEX.paperBib(); await dls.save({ filename: `${C.file || 'paper'}-source.zip`, data: new Blob([ZIP({ ...(await LATEX.files()), 'main.tex': v.tex, 'references.bib': bib })], { type: 'application/zip' }) }); say(() => L('dledz')); } catch (e) { say(e?.code === 'declined' ? null : () => L('dznot', e?.code || e), true); } $('dz').disabled = false; };
  /* ---- language ---- */
  const setLang = (l, keep) => { I18N.set(l, keep); $('lang').value = l; if (D) state(); if (said) $('msg').textContent = said(); people(); cards(); ckBtn(); ckNo(); if (D) pvSay(); };
  $('lang').value = I18N.lang(); I18N.paint(); $('lang').onchange = (e) => setLang(e.target.value, true);
  /* ---- start ---- */
  const hot = window.claude?.hot;
  hot?.snapshot(() => (harvest(), { src: srcOn, gaps: [...edits].filter(([k, e]) => !B.has(k) && e.local).map(([k, e]) => [k, e.base, e.tex]), top: $('doc').scrollTop, ptop: $('pdf').scrollTop, pdf: $('main').classList.contains('pdf'), were: { by: [...new Set([...here, ...(were && Date.now() - were.t < 12e4 ? were.by : [])])], t: Date.now() }, sg: [...document.querySelectorAll('.sg')].map((s) => [s.parentNode.id, s.val()]), un: [...B.values()].filter((b) => b.dirty || edits.get(b.id)?.local).map((b) => [b.id, b.tex, b.dirty && b.t ? TEX.serialise(b.t) : cur(b)]) }));
  const start = async (h) => {
    C = await (await fetch('content.json')).json(); if (C.after) PAPER.after(C.after); D = { first: true, blocks: [], pages: 0, main_end: 0, size: [612, 792], labels: {}, cites: {}, macros: {}, bib: [], areas: [], sents: [], warnings: [], next: 1, built: '1970-01-01T00:00:00.000Z' }; TEX.set(D); learn(); were = h?.were || null; lay();
    state(); (h?.un || []).forEach(([id, base, tex]) => { const b = B.get(id); if (b && b.tex === base && tex !== base) { edits.set(id, { base, tex, kind: b.kind, at: new Date().toISOString(), local: true }); fill(b); } });
    (h?.gaps || []).forEach(([id, base, tex]) => edits.set(id, { base, tex, kind: 'gap', at: new Date().toISOString(), src: true, local: true })); wantSrc = !!h?.src;
    (h?.sg || []).forEach(([id, tex]) => { const b = B.get(id); if (b && tex !== cur(b)) suggest(b, tex); });
    if (h) { $('main').classList.toggle('pdf', !!h.pdf); $('doc').scrollTop = h.top || 0; $('pdf').scrollTop = h.ptop || 0; }
    meet().catch(() => {});
    fetch('checks.json').then((r) => r.json()).then((c) => { CK = c; ckBtn(); if (!ro && !stale()) { ckLv.add('fix').add('hint'); ckL = []; const l = (c.pub || []).filter((p) => ckLv.has(p.level)); goCk(l, true); drawCk(); } }).catch(() => {});
    window.claude?.use('downloads').then((d) => { dls = d; state(); }, () => {});
    window.claude?.use('comments').then((c) => { comments = c; talk(); }, () => {});
    const none = () => { dbState = 'none'; say(() => L('nodb'), true); }; const tm = setTimeout(() => { if (dbState === 'wait') say(() => L('slow'), true); }, 12000);
    if (!window.claude) return none();
    const u = await window.claude.use('user').catch(() => null);
    usr = usr || u; uid = (await u?.id?.()) || null; const shared = () => { db.collection('suggest').limit(1000).onSnapshot((s) => { sugs = new Map(s.docs.map((d) => [d.id, d.data().items || {}])); cards(); }, () => {}); db.collection('decided').limit(1000).onSnapshot((s) => { dec = new Map(s.docs.map((d) => [d.id, d.data()])); cards(); }, () => {}); db.collection('head').limit(10).onSnapshot((s) => { const g = (i) => s.docs.find((d) => d.id === i)?.data(); headDoc = g('now') || null; newer(); lockBy(g('lock')); if (!headDoc && !D.sha && !ro && !tried && !s.metadata.fromCache && !g('lock')) { tried = true; $('sync').onclick(); } }, () => {}); };
    if (u && !(await u.canEdit())) { ro = true; clearTimeout(tm); edits.clear(); document.body.classList.add('ro'); B.forEach(fill); document.querySelectorAll('.ar').forEach((e) => (e.dataset.it = 'areaR')); I18N.paint(); state(); say(() => L('ro')); db = await window.claude.use('db').catch(() => null); if (db) shared(); return; }
    db = await window.claude.use('db').catch(() => null); if (!db) { clearTimeout(tm); return none(); } shared(); window.claude.use('assets').then((a) => (assets = a), () => {}); $('hist').hidden = $('mode').hidden = $('fl').hidden = false; ckBtn(); state(); if (wantSrc) setSrc(true);
    db.collection('bib').limit(1000).onSnapshot((s) => { newbib.clear(); s.docs.forEach((d) => { const e = parseBib(d.data().bib || '')?.[0]; if (e && !D.bib.some((r) => r[0] === e.key)) newbib.set(e.key, { row: bibRow(e), raw: e.raw }); }); learn(); state(); if ($('cd').open) citeList(); }, () => {});
    db.collection('edits').limit(1000).onSnapshot((s) => { if (dbState !== 'ok' && !s.metadata.fromCache) { dbState = 'ok'; clearTimeout(tm); say(''); }
      const seen = new Set(); s.docs.forEach((d) => { seen.add(d.id); const v = d.data(), b = B.get(d.id), e = edits.get(d.id); if (d.id.startsWith('g-') && typeof v.tex === 'string' && !(e && (e.local || e.saving || e.failed))) return D.applied?.[d.id] === v.tex ? edits.delete(d.id) : edits.set(d.id, { ...v }); if (!b || typeof v.tex !== 'string' || v.tex === b.tex || D.applied?.[d.id] === v.tex) return; if (e && (e.local || e.saving || e.failed)) return; if (e?.tex === v.tex) return; edits.set(d.id, { ...v }); if (!b.dirty && document.activeElement !== b.t && !b.el.querySelector('.src')) fill(b); else mark(b); });
      if (!s.metadata.fromCache) for (const [id, e] of [...edits]) if (!seen.has(id) && !e.local && !e.saving && !e.failed && !busy.has(id)) { edits.delete(id); const b = B.get(id); if (!b) continue; if (document.activeElement !== b.t) fill(b); else mark(b); }
      state(); cards(); later(); if (edits.size && !warmed) { warmed = true; setTimeout(() => LATEX.warm().catch(() => {}), 4000); } }, (e) => { dbState = 'none'; say(() => L('lost', e.code), true); });
    [...edits].filter(([, e]) => e.local).forEach(([id]) => write(id));
  };
  const go = (h) => start(h).catch((e) => { $('state').textContent = L('fail'); say(() => String(e), true); });
  hot?.ready ? hot.ready(go) : go(hot?.data);
}
