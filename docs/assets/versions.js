/* Data AI Studio: the versions of the open table. Every change makes a new one; the file as it was opened is version 1 and
   is never written over. A version keeps the table itself (its columns are shared, not copied, so an unchanged column costs
   nothing); beyond LIMIT cells the middle ones keep only their description.

   Versions.start(T), Versions.note(T, what) after a change, Versions.list(), Versions.table(n), Versions.compare(a, b).
   Going back does not delete anything: a table equal to an earlier version moves the marker to it. */
const Versions = (() => {
  const LIMIT = 12e6; let all = [], at = 0, base = null;
  const code = t => (typeof Verify !== "undefined" ? Verify.finger(t) : require("./verify.js").finger(t));
  const light = v => ({ n: v.n, what: v.what, at: v.at, rows: v.rows, cols: v.cols, code: v.code, from: v.from });
  function start(t, kept) { all = []; at = 0; base = null; if (!t) return; base = t.name; push(t, "The file as it was opened", 0); if (kept && kept.length) kept.slice(1).forEach(v => all.push({ ...v, t: null })); }
  function push(t, what, from) { all.push({ n: all.length + 1, what, at: Date.now(), rows: t.n, cols: t.cols.length, code: code(t), from, t: { name: t.name, format: t.format, n: t.n, cols: t.cols } }); at = all.length; trim(); }
  function trim() { const cost = () => { const seen = new Set(); let c = 0; for (const v of all) if (v.t) for (const k of v.t.cols) if (!seen.has(k.v)) { seen.add(k.v); c += v.t.n; } return c; }; for (let i = 1; i < all.length - 1 && cost() > LIMIT; i++) if (i + 1 !== at) all[i].t = null; }
  function note(t, what) {
    if (!t || !all.length) return null; const c = code(t), cur = all[at - 1]; if (cur && cur.code === c) return null;
    const old = all.findIndex(v => v.code === c); if (old >= 0) { if (!all[old].t) all[old].t = { name: t.name, format: t.format, n: t.n, cols: t.cols }; at = old + 1; return { back: at }; }
    push(t, what || "Changed by hand or by code", at); return { made: at };
  }
  const get = n => all[n - 1] || null;
  const raw = t => ({ columns: t.cols.map(c => c.name), rows: Array.from({ length: t.n }, (_, i) => t.cols.map(c => { const v = c.v[i]; return c.kind === "date" ? (Number.isNaN(v) || v === null ? null : new Date(v)) : c.kind === "num" ? (Number.isNaN(v) ? null : v) : v; })) });
  const val = (c, i) => { const v = c.v[i]; return v === null || v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v)) ? null : v; };
  /* what is different between two tables: rows, columns, cells, and the number columns that moved */
  function diff(A, B) {
    const an = A.cols.map(c => c.name), bn = B.cols.map(c => c.name), added = bn.filter(n => !an.includes(n)), removed = an.filter(n => !bn.includes(n)), same = an.filter(n => bn.includes(n)), out = { rows: [A.n, B.n], added, removed, renamed: [], cells: null, columns: [] };
    for (const r of removed.slice()) { const a = A.cols.find(c => c.name === r), hit = A.n === B.n && added.find(n => { const b = B.cols.find(c => c.name === n); if (a.kind !== b.kind) return false; for (let i = 0; i < A.n; i++) if (val(a, i) !== val(b, i)) return false; return true; }); if (hit) { out.renamed.push([r, hit]); added.splice(added.indexOf(hit), 1); removed.splice(removed.indexOf(r), 1); } }
    const keyed = (t, i) => same.map(n => String(val(t.cols.find(c => c.name === n), i))).join("\u0001");
    let aligned = A.n === B.n; const cols = same.map(n => [n, A.cols.find(c => c.name === n), B.cols.find(c => c.name === n)]);
    if (aligned) { const ch = cols.map(([n, a, b]) => { let k = 0; for (let i = 0; i < A.n; i++) if (val(a, i) !== val(b, i)) k++; return [n, k]; }).filter(x => x[1]); const total = ch.reduce((s, x) => s + x[1], 0); if (total > 0 && A.n * same.length <= 4e6) { const m = new Map(); for (let i = 0; i < A.n; i++) { const k = keyed(A, i); m.set(k, (m.get(k) || 0) + 1); } let same2 = true; for (let i = 0; i < B.n && same2; i++) { const k = keyed(B, i), c = m.get(k); if (!c) same2 = false; else m.set(k, c - 1); } if (same2) { out.sorted = true; out.cells = 0; } else { out.cells = total; out.changed = ch; } } else { out.cells = total; out.changed = ch; } }
    else if (same.length && Math.max(A.n, B.n) * same.length <= 6e6) { const m = new Map(); for (let i = 0; i < A.n; i++) { const k = keyed(A, i); m.set(k, (m.get(k) || 0) + 1); } let kept = 0; for (let i = 0; i < B.n; i++) { const k = keyed(B, i), c = m.get(k); if (c) { m.set(k, c - 1); kept++; } } out.gone = A.n - kept; out.fresh = B.n - kept; }
    const st = c => { let n = 0, s = 0; for (let i = 0; i < c.v.length; i++) { const v = val(c, i); if (v !== null) { n++; if (c.kind === "num") s += v; } } return { miss: c.v.length - n, mean: c.kind === "num" && n ? s / n : null }; };
    for (const [n, a, b] of cols) { const x = st(a), y = st(b), moved = x.mean !== null && y.mean !== null && Math.abs(x.mean - y.mean) > 1e-9 * Math.max(1, Math.abs(x.mean)); if (moved || x.miss !== y.miss) out.columns.push({ name: n, mean: [x.mean, y.mean], miss: [x.miss, y.miss] }); }
    return out;
  }
  function compare(a, b) { const x = get(a), y = get(b); if (!x || !y) return { none: true }; if (!x.t || !y.t) return { gone: !x.t ? a : b }; return { a: light(x), b: light(y), ...diff(x.t, y.t) }; }
  /* another table of the project comes into use: its own history is put aside and taken up again */
  const save = () => ({ all, at, base }), load = s => { all = s.all; at = s.at; base = s.base; };
  return { start, note, save, load, list: () => all.map(light), current: () => at, count: () => all.length, get: n => (get(n) ? light(get(n)) : null), table: n => (get(n) && get(n).t ? raw(get(n).t) : null), has: n => !!(get(n) && get(n).t), compare, diff };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Versions;
