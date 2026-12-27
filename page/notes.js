/* Comments kept by the page itself, so that everyone sees them without claude.ai's comment mode. One document per person, notes/<user id> = {items: {id: item}}, and nobody writes in another person's document.
   item = {a: the words it is about, q: these words as they were, t: text, at} for a comment, {on: comment, t, at} for an answer, {on: comment, done: true or false, at} for resolved or open again; `on` = <user id>~<id>. No page code here. */
const NOTES = (() => {
  const str = (v) => typeof v === 'string', when = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.key < b.key ? -1 : 1);
  /* all comments, oldest first, each with its answers (`re`) and with who resolved it (`by`) */
  const threads = (docs) => {
    const all = [...docs].flatMap(([u, it]) => Object.entries(it || {}).filter(([, v]) => v && str(v.at)).map(([id, v]) => ({ ...v, u, id, key: u + '~' + id }))), by = new Map();
    for (const v of all) if (!v.on && str(v.a) && (str(v.t) || v.del)) by.set(v.key, { ...v, t: v.del ? '' : v.t, q: str(v.q) ? v.q : '', re: [], done: false, by: null, last: '' });
    for (const v of all.filter((x) => x.on && by.has(x.on)).sort(when)) { const r = by.get(v.on); if (typeof v.done === 'boolean') { if (v.at >= r.last) { r.last = v.at; r.done = v.done; r.by = v.u; } } else if (str(v.t)) r.re.push(v); }
    return [...by.values()].filter((r) => !r.del || r.re.length).sort(when);
  };
  const id = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const now = () => new Date().toISOString();
  /* what one person can do, as changes of their own items */
  const add = (it, a, q, t) => { const k = id(); it[k] = { a, q, t, at: now() }; return k; };
  const answer = (it, on, t) => { it[id()] = { on, t, at: now() }; };
  const settle = (it, on, done) => { it['s-' + on.replace(/\W/g, '_')] = { on, done, at: now() }; };
  const edit = (it, k, t) => { if (it[k]) Object.assign(it[k], { t, ed: now() }); };
  /* a comment that others have answered stays as an empty place, so that the answers stay */
  const remove = (it, k, me, others) => { const v = it[k]; if (!v) return; if (!v.on) for (const [i, x] of Object.entries(it)) if (x.on === me + '~' + k && !others) delete it[i]; if (!v.on && others) it[k] = { a: v.a, q: v.q || '', del: true, at: v.at }; else delete it[k]; };
  return { threads, add, answer, settle, edit, remove };
})();
