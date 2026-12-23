/* What a SQL or Python result may say to the cloud AI. The code runs on this device over every row; the visitor sees the
   whole result; the AI gets the summary only. A line or row that matches a single source row on several columns is held
   back, and so are contact details and personal names. It is a careful filter, not a formal privacy guarantee.
   CloudGuard.sql(table, result) and CloudGuard.python(table, result) return a copy that may be sent. */
const CloudGuard = (() => {
  const KEPT = "[kept on device]", ROWS = 40;
  const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
  const PERSONAL = /e.?mail|phone|mobile|address|passport|\bssn\b|(first|last|full|middle|sur|customer|client|patient|student|employee|person|contact|respondent|member|user).{0,2}name/i;
  const num = v => (Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : Math.round(v * 1e4) / 1e4);
  const plain = k => typeof k === "number" && Number.isInteger(k) && Math.abs(k) <= 10;      // 0, 1, 2 ... match by chance
  const DAY = /^(\d{4}-\d\d-\d\d)(?:[T ][\d:.]+Z?)?$/;
  function keyOf(x) {
    if (x === null || x === undefined || x === "") return null;
    if (typeof x === "number") return Number.isFinite(x) ? num(x) : null;
    const s = String(x).trim(), d = DAY.exec(s); if (!s) return null;
    if (d) return "d" + Math.floor(Date.parse(d[1] + "T00:00:00Z") / 864e5);
    const bare = s.replace(/[,$%]/g, ""); if (bare && /^[-+]?(\d|\.\d)/.test(bare) && Number.isFinite(+bare)) return num(+bare);
    return s.toLowerCase();
  }
  const personal = t => t.cols.filter(c => c.kind !== "num" && c.kind !== "date" && (PERSONAL.test(c.name) || (/^(name|names)$/i.test(c.name) && c.p && c.p.unique > 0.9 * t.n)));
  /* the cells a printed line may hold: whole pieces between wide gaps or separators, and single words */
  const cellsOf = line => [...new Set([...line.split(/\s{2,}|[\t|;]|,\s|[()[\]{}'"]/), ...line.split(/[\s|,;()[\]{}'":=]+/)].map(x => x.trim()).filter(Boolean))];

  /* which units (each a list of cells) repeat a single source row */
  function rowLike(t, units) {
    const where = new Map(), bad = new Set(), need = Math.min(4, Math.max(3, t.cols.length));
    units.forEach((cells, u) => new Set(cells.map(keyOf)).forEach(k => { if (k === null) return; const a = where.get(k); if (a) a.push(u); else where.set(k, [u]); }));
    if (!where.size) return bad;
    for (let i = 0; i < t.n; i++) {
      let hits = null;
      for (const c of t.cols) {
        const v = c.v[i]; if (v === null || v === undefined || v === "" || v !== v) continue;
        const k = c.kind === "date" ? "d" + Math.floor(v / 864e5) : c.kind === "num" ? num(v) : keyOf(v), at = where.get(k); if (!at) continue;
        hits = hits || new Map();
        for (const u of at) { let h = hits.get(u); if (!h) hits.set(u, h = { all: new Set(), telling: 0 }); if (!h.all.has(k)) { h.all.add(k); if (!plain(k)) h.telling++; } }
      }
      if (hits) hits.forEach((h, u) => { if (h.all.size >= need && h.telling >= 2) bad.add(u); });
    }
    return bad;
  }
  function names(t, seen) {                                                  // personal values that appear among the cells about to be sent
    const want = new Set(seen.filter(x => typeof x === "string").map(x => x.trim().toLowerCase())), out = new Set();
    if (want.size) for (const c of personal(t)) for (let i = 0; i < t.n; i++) { const v = c.v[i]; if (v) { const k = String(v).trim().toLowerCase(); if (want.has(k)) out.add(k); } }
    return out;
  }
  const note = held => (held ? { kept_on_device: `${held} row${held === 1 ? "" : "s"} that repeat single records ${held === 1 ? "was" : "were"} shown to the visitor but not sent to you. Group or summarise to read more.` } : {});
  const RX = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function rowsSafe(t, rows) {
    const some = rows.slice(0, ROWS), bad = rowLike(t, some), hide = names(t, some.flat());
    const cell = v => { if (typeof v !== "string") return v; if (hide.has(v.trim().toLowerCase())) return KEPT; const s = v.replace(EMAIL, KEPT); return s.length > 160 ? KEPT : s; };
    return { rows: some.filter((_, i) => !bad.has(i)).map(r => r.map(cell)), held: bad.size };
  }
  function textSafe(t, text) {
    const lines = String(text).split("\n"), units = lines.map(cellsOf), bad = rowLike(t, units);
    let hide = [...names(t, units.flat())].filter(x => x.length > 1).sort((a, b) => b.length - a.length);
    const rx = hide.length ? new RegExp(hide.map(RX).join("|"), "gi") : null;
    return { text: lines.filter((_, i) => !bad.has(i)).map(l => { const s = l.replace(EMAIL, KEPT); return rx ? s.replace(rx, KEPT) : s; }).join("\n"), held: bad.size };
  }
  function sql(t, r) {
    const s = rowsSafe(t, r.rows);
    return { columns: r.columns, rows_total: r.total, rows: s.rows, ...(r.total > ROWS ? { note: `Only the first ${ROWS} rows are considered here. Use ORDER BY, LIMIT or GROUP BY for a smaller result.` } : {}), ...note(s.held) };
  }
  function value(t, v, tally) {
    if (typeof v === "string") { const s = textSafe(t, v); tally.held += s.held; return s.text; }
    if (Array.isArray(v)) {
      if (v.length && v.every(Array.isArray)) { const s = rowsSafe(t, v); tally.held += s.held; return s.rows; }
      if (v.every(x => x === null || typeof x !== "object")) { const s = rowsSafe(t, [v]); tally.held += s.held; return s.rows[0] || []; }
      return v.slice(0, ROWS).map(x => value(t, x, tally)).filter(x => x !== undefined);
    }
    if (v && typeof v === "object") {
      const flat = Object.values(v).filter(x => x === null || typeof x !== "object");
      if (flat.length > 2 && rowLike(t, [flat]).size) { tally.held++; return undefined; }
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [textSafe(t, k).text, value(t, x, tally)]).filter(([, x]) => x !== undefined));
    }
    return v;
  }
  function python(t, r) {
    const tally = { held: 0 }, out = { ok: r.ok };
    for (const k of ["error", "stdout", "result"]) if (r[k] !== undefined) { const v = value(t, r[k], tally); if (v !== undefined) out[k] = v; }
    if (r.displayed) out.displayed = r.displayed;
    return { ...out, ...note(tally.held) };
  }
  return { sql, python, rowLike };
})();
if (typeof module !== "undefined") module.exports = CloudGuard;
