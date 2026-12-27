/* Several tables in one project: which file a request means, whether two tables can safely be joined, and the joining itself.
   Pure code, no page: every table is { name, n, cols: [{ name, kind, v, label }] } as analyse.js makes it, and is only ever read.
   Each operation returns a new table and a report of what happened to the rows.

   Combine.check(A, B, on)            what a join on these columns would do: matches, duplicates, empty keys, rows it would make
   Combine.suggest(A, B)              the columns that could join two tables, best first
   Combine.join(A, B, { on, how, a, b })   how: left, right, inner, outer; a, b: the columns to take
   Combine.append(list) · Combine.long(T, ids, vars) · Combine.wide(T, ids, key, value) · Combine.group(T, by, fn, vars)
   Combine.read(question, files, at)  a request in plain words, as { do, ... }, { ask, options }, or null when it is not about files */
const Combine = (() => {
  const low = s => String(s ?? "").toLowerCase().replace(/\.[a-z0-9]{1,8}$/i, m => (/^\.(csv|tsv|tab|txt|xlsx?|xlsb|xlsm|ods|json|jsonl|ndjson|parquet|feather|arrow|dta|sav|zsav|por|rds|rdata|rda|sas7bdat|xpt|db|sqlite|duckdb|geojson|xml|html?)$/i.test(m) ? "" : m)).replace(/[^a-z0-9]+/g, " ").trim();
  const flat = s => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const none = v => v === null || v === undefined || v === "" || (typeof v === "number" && Number.isNaN(v));
  const nf = v => v.toLocaleString("en-US"), pl = (n, w) => `${nf(n)} ${w}${n === 1 ? "" : "s"}`, col = (t, n) => t.cols.find(c => c.name === n);
  const SEP = "\u0001";

  /* one key for a row, or null when any part of it is empty: an empty key never matches another empty key */
  const part = (c, v, o) => (c.kind === "date" ? new Date(v).toISOString().replace("T00:00:00.000Z", "") : o && o.number ? (/^\s*-?\d+(?:\.0+)?\s*$/.test(String(v)) ? String(Number(v)) : String(v).trim()) : o && o.loose ? String(v).trim().toLowerCase().replace(/\s+/g, " ") : String(v).trim());
  function keysOf(t, names, how) { const cs = names.map(n => col(t, n)), out = new Array(t.n); for (let i = 0; i < t.n; i++) { let k = ""; for (let j = 0; j < cs.length; j++) { const v = cs[j].v[i]; if (none(v)) { k = null; break; } k += (j ? SEP : "") + part(cs[j], v, how[j]); } out[i] = k; } return out; }
  /* numbers on one side and text on the other ("007" and 7): compared as numbers, and said */
  const modes = (A, B, on, loose) => on.map(([a, b]) => { const x = col(A, a), y = col(B, b), num = c => c.kind === "num"; return { number: num(x) !== num(y) && x.kind !== "date" && y.kind !== "date", loose: !!loose }; });
  const tally = ks => { const m = new Map(); for (const k of ks) if (k !== null) m.set(k, (m.get(k) || 0) + 1); return m; };

  function check(A, B, on, loose) {
    const how = modes(A, B, on, loose), ka = keysOf(A, on.map(x => x[0]), how), kb = keysOf(B, on.map(x => x[1]), how), ma = tally(ka), mb = tally(kb);
    let pairs = 0, rowsA = 0, rowsB = 0, shared = 0, worst = null; for (const [k, n] of ma) { const m = mb.get(k); if (m) { shared++; rowsA += n; rowsB += m; pairs += n * m; if (n > 1 && m > 1 && (!worst || n * m > worst.n * worst.m)) worst = { key: k.split(SEP).join(" + "), n, m }; } }
    const dup = m => { let k = 0, r = 0; for (const n of m.values()) if (n > 1) { k++; r += n; } return { keys: k, rows: r }; }, da = dup(ma), db = dup(mb), few = (m, o) => { const L = []; for (const k of m.keys()) { if (!o.has(k)) { L.push(k.split(SEP).join(" + ")); if (L.length === 5) break; } } return L; };
    const relation = da.keys ? (db.keys ? "many-to-many" : "many-to-one") : db.keys ? "one-to-many" : "one-to-one", clash = !!worst;
    const r = { on, relation: relation === "many-to-many" && !clash ? "many-to-one" : relation, clash: worst, keysA: ma.size, keysB: mb.size, shared, matchedA: rowsA, matchedB: rowsB, unmatchedA: A.n - rowsA, unmatchedB: B.n - rowsB, emptyA: ka.filter(k => k === null).length, emptyB: kb.filter(k => k === null).length, dupA: da, dupB: db, onlyA: few(ma, mb), onlyB: few(mb, ma), pairs, rows: { inner: pairs, left: pairs + A.n - rowsA, right: pairs + B.n - rowsB, outer: pairs + A.n - rowsA + B.n - rowsB }, notes: [] };
    on.forEach(([a, b], i) => {
      const x = col(A, a), y = col(B, b), nm = a === b ? a : `${a} and ${b}`; if (how[i].number) { const t = x.kind === "num" ? y : x; const zero = t.v.some(v => !none(v) && /^0\d/.test(String(v))); r.notes.push(`${nm}: one file holds it as numbers and the other as text, so they are compared as numbers${zero ? " (007 matches 7; the leading zeros are kept in the result)" : ""}.`); }
      if ((x.kind === "date") !== (y.kind === "date")) { r.notes.push(`${nm}: one file holds dates and the other does not, so they may not match.`); }
    });
    if (!loose && shared < Math.min(ma.size, mb.size)) { const L = check(A, B, on, true); if (L.shared > shared) r.looser = L.shared - shared; }      // "Kenya " and "kenya": offered, never done silently
    return r;
  }

  const idName = n => /(?:^|[^a-z])(?:id|code|key|no|number|nr|iso\d?|fips|geoid|zip|postcode|pin|email|ssn|uuid|sku|isbn|doi)$|id$/i.test(n);
  const canKey = c => c.kind !== "num" || (() => { for (let i = 0, k = 0; i < c.v.length && k < 400; i++) if (!none(c.v[i])) { k++; if (!Number.isInteger(c.v[i])) return false; } return true; })();
  const stem = w => w.replace(/(?:ies)$/, "y").replace(/([^s])s$/, "$1");
  function alike(a, b, A, B) {                                               // 1 the same name, .8 customer_id and id in customers.csv, 0 nothing in common
    if (a === b) return 1; if (flat(a) === flat(b)) return .98; const strip = (n, t) => { const w = low(n).split(" ").map(stem), own = low(t.name).split(" ").map(stem); return w.filter(x => !own.includes(x)).join(""); };
    if (idName(a) && idName(b) && (flat(a).endsWith(flat(b)) || flat(b).endsWith(flat(a))) && ((strip(a, B) || strip(a, A)) === flat(b) || (strip(b, A) || strip(b, B)) === flat(a) || strip(a, B) === strip(b, A))) return .8;
    const LIKE = [["country", "nation", "countryname"], ["state", "statename", "province"], ["year", "yr"], ["participantid", "pid", "subjectid", "respondentid", "personid"], ["countrycode", "iso3", "iso", "iso3c"], ["district", "districtname"], ["date", "day"], ["zip", "zipcode", "postcode", "postalcode"]]; return LIKE.some(g => g.includes(flat(a)) && g.includes(flat(b))) ? .7 : 0;
  }
  function suggest(A, B) {
    const out = []; for (const a of A.cols) for (const b of B.cols) { const s = alike(a.name, b.name, A, B); if (!s || !canKey(a) || !canKey(b)) continue; const r = quickMatch(A, B, a, b); if (!r.shared) continue; const uni = Math.max(r.ua, r.ub); out.push({ on: [[a.name, b.name]], score: s * 2 + r.cover + uni * 1.2 + (idName(a.name) ? .8 : 0), cover: r.cover, unique: uni > .999, name: s }); }
    out.sort((x, y) => y.score - x.score); const best = out[0];
    if (best && !best.unique) {                                               // country alone repeats on both sides; country + year does not
      const same = out.filter(x => x.name >= .7), pick = [best]; for (const x of same.slice(1)) { if (pick.some(p => p.on[0][0] === x.on[0][0] || p.on[0][1] === x.on[0][1])) continue; const c0 = check(A, B, pick.map(p => p.on[0])), c1 = check(A, B, [...pick, x].map(p => p.on[0])); if (!c1.shared || !c0.clash) continue; if ((c1.clash ? c1.clash.n * c1.clash.m : 1) < c0.clash.n * c0.clash.m) pick.push(x); if (!c1.clash) break; }
      if (pick.length > 1) out.unshift({ on: pick.map(p => p.on[0]), score: best.score + 1, cover: best.cover, unique: !check(A, B, pick.map(p => p.on[0])).clash, name: 1, many: true });
    }
    return out;
  }
  function quickMatch(A, B, a, b) { const how = modes(A, B, [[a.name, b.name]]), x = tally(keysOf(A, [a.name], how)), y = tally(keysOf(B, [b.name], how)); let s = 0; const [p, q] = x.size < y.size ? [x, y] : [y, x]; for (const k of p.keys()) if (q.has(k)) s++; const tot = m => { let n = 0; for (const v of m.values()) n += v; return n || 1; }; return { shared: s, cover: s / (p.size || 1), ua: x.size / tot(x), ub: y.size / tot(y) }; }

  const free = (n, used) => { let k = 2, out = n; while (used.has(out.toLowerCase())) out = `${n}_${k++}`; used.add(out.toLowerCase()); return out; };
  const tag = t => low(t.name).split(" ").join("_").slice(0, 24) || "other";
  function make(name, n, cols) { return { name, n, cols }; }
  function pickRows(c, idx, name) { const v = c.kind === "num" || c.kind === "date" ? new Float64Array(idx.length) : new Array(idx.length); for (let i = 0; i < idx.length; i++) v[i] = idx[i] < 0 ? (c.kind === "num" || c.kind === "date" ? NaN : null) : c.v[idx[i]]; return { name: name || c.name, kind: c.kind, v, label: c.label || "", codes: c.codes }; }

  function join(A, B, o) {
    const how = o.how || "left", rep = check(A, B, o.on, o.loose); if (rep.clash && !o.anyway) return { stop: "many-to-many", report: rep };
    const md = modes(A, B, o.on, o.loose), ka = keysOf(A, o.on.map(x => x[0]), md), kb = keysOf(B, o.on.map(x => x[1]), md), at = new Map(); kb.forEach((k, j) => { if (k !== null) { const l = at.get(k); if (l) l.push(j); else at.set(k, [j]); } });
    if (rep.rows[how] > 5e6) return { stop: "too-many", report: rep };
    const ia = [], ib = [], hit = new Uint8Array(B.n);
    for (let i = 0; i < A.n; i++) { const l = ka[i] === null ? null : at.get(ka[i]); if (l) for (const j of l) { ia.push(i); ib.push(j); hit[j] = 1; } else if (how === "left" || how === "outer") { ia.push(i); ib.push(-1); } }
    if (how === "right" || how === "outer") for (let j = 0; j < B.n; j++) if (!hit[j]) { ia.push(-1); ib.push(j); }
    const keyA = o.on.map(x => x[0]), keyB = o.on.map(x => x[1]), want = (t, keys, list) => t.cols.filter(c => !keys.includes(c.name) && (!list || list.includes(c.name))), used = new Set(), cols = [], both = [];
    const restA = want(A, keyA, o.a), restB = want(B, keyB, o.b), nameB = new Set(restB.map(c => c.name.toLowerCase()));
    const order = o.a ? [...keyA.map(n => col(A, n)), ...restA] : A.cols;
    for (const c of order) { const k = keyA.indexOf(c.name); if (k < 0) { if (nameB.has(c.name.toLowerCase())) both.push(c.name); cols.push(pickRows(c, ia, free(c.name, used))); continue; }
      const y = col(B, keyB[k]); if ((how === "right" || how === "outer") && y.kind !== c.kind) { const t = i => (none(i) ? null : String(i)); cols.push({ name: free(c.name, used), kind: "cat", v: ia.map((i, r) => (i >= 0 ? t(c.v[i]) : t(y.v[ib[r]]))), label: c.label || "" }); continue; }
      const z = pickRows(c, ia, free(c.name, used)); ia.forEach((i, r) => { if (i < 0) z.v[r] = y.v[ib[r]]; }); cols.push(z); }
    for (const c of restB) cols.push(pickRows(c, ib, free(both.some(n => n.toLowerCase() === c.name.toLowerCase()) ? `${c.name}_${tag(B)}` : c.name, used)));
    return { table: make(o.name || `${low(A.name).replace(/ /g, "_")}_${low(B.name).replace(/ /g, "_")}`.slice(0, 60), ia.length, cols), report: { ...rep, how, both, made: ia.length, loose: !!o.loose } };
  }

  /* rows of one file under the rows of another. Columns go together by name; a column a file does not have is left empty there */
  function append(list, o = {}) {
    const names = [], byKey = new Map(); list.forEach((t, k) => t.cols.forEach(c => { const f = flat(c.name) || c.name; let e = byKey.get(f); if (!e) { e = { name: c.name, in: new Array(list.length).fill(null) }; byKey.set(f, e); names.push(e); } if (!e.in[k]) e.in[k] = c; else { const x = { name: c.name, in: new Array(list.length).fill(null) }; x.in[k] = c; names.push(x); } }));
    const n = list.reduce((s, t) => s + t.n, 0), partial = [], mixed = [], cols = names.map(e => {
      const have = e.in.filter(Boolean), kinds = [...new Set(have.map(c => (c.kind === "text" ? "cat" : c.kind)))], num = kinds.length === 1 && (kinds[0] === "num" || kinds[0] === "date"), v = num ? new Float64Array(n) : new Array(n); let p = 0;
      if (have.length < list.length) partial.push({ name: e.name, missing: list.filter((_, k) => !e.in[k]).map(t => t.name) }); if (kinds.length > 1) mixed.push(e.name);
      list.forEach((t, k) => { const c = e.in[k]; for (let i = 0; i < t.n; i++, p++) v[p] = !c || none(c.v[i]) ? (num ? NaN : null) : num ? c.v[i] : c.kind === "date" ? new Date(c.v[i]).toISOString().slice(0, 10) : String(c.v[i]); }); return { name: e.name, kind: num ? kinds[0] : "cat", v, label: have[0].label || "" };
    });
    if (o.source !== false) { const v = new Array(n); let p = 0; list.forEach(t => { for (let i = 0; i < t.n; i++) v[p++] = t.name; }); cols.push({ name: free("source_file", new Set(cols.map(c => c.name.toLowerCase()))), kind: "cat", v, label: "The file each row came from" }); }
    const seen = new Set(); let dup = 0; if (n <= 300000) { const own = cols.slice(0, names.length); for (let i = 0; i < n; i++) { let k = ""; for (const c of own) k += (none(c.v[i]) ? "" : c.v[i]) + SEP; if (seen.has(k)) dup++; else seen.add(k); } }
    return { table: make(o.name || "combined", n, cols), report: { files: list.map(t => ({ name: t.name, rows: t.n })), made: n, partial, mixed, dup, common: names.filter(e => e.in.every(Boolean)).length } };
  }

  function long(t, ids, vars, o = {}) {
    const V = vars.map(n => col(t, n)), I = ids.map(n => col(t, n)), n = t.n * V.length, idx = new Array(n); for (let i = 0, p = 0; i < t.n; i++) for (let j = 0; j < V.length; j++) idx[p++] = i;
    const used = new Set(), cols = I.map(c => pickRows(c, idx, free(c.name, used))), m = V.map(c => /^(.*?)[_ .-]?(\d{1,4})$/.exec(c.name)), base = m.every(Boolean) && new Set(m.map(x => x[1])).size === 1 ? m[0][1].replace(/[_ .-]+$/, "") : "", years = base !== "" || m.every(Boolean), num = V.every(c => c.kind === "num");
    const at = m.every(Boolean) && (base || new Set(m.map(x => x[1])).size === 1) ? m.map(x => +x[2]) : null, key = o.key || (at && at.every(x => x >= 1500 && x <= 2200) ? "year" : at ? "time" : "variable");
    const kv = at ? new Float64Array(n) : new Array(n), vv = num ? new Float64Array(n) : new Array(n); for (let i = 0, p = 0; i < t.n; i++) for (let j = 0; j < V.length; j++, p++) { kv[p] = at ? at[j] : V[j].name; const x = V[j].v[i]; vv[p] = none(x) ? (num ? NaN : null) : num ? x : String(x); }
    cols.push({ name: free(key, used), kind: at ? "num" : "cat", v: kv, label: "" }, { name: free(o.value || (years && base) || "value", used), kind: num ? "num" : "cat", v: vv, label: "" }); return { table: make(o.name || t.name, n, cols), report: { made: n, vars, ids, key: cols[cols.length - 2].name, value: cols[cols.length - 1].name } };
  }
  function wide(t, ids, key, value, o = {}) {
    const K = col(t, key), V = (Array.isArray(value) ? value : [value]).map(n => col(t, n)), ks = keysOf(t, ids, ids.map(() => null)), rows = new Map(), lev = new Map(), first = []; let dup = 0, lost = 0;
    const cell = new Map(); for (let i = 0; i < t.n; i++) { if (ks[i] === null || none(K.v[i])) { lost++; continue; } if (!rows.has(ks[i])) { rows.set(ks[i], rows.size); first.push(i); } const l = K.kind === "date" ? new Date(K.v[i]).toISOString().slice(0, 10) : String(K.v[i]); if (!lev.has(l)) lev.set(l, lev.size); const id = rows.get(ks[i]) + ":" + lev.get(l); if (cell.has(id)) dup++; else cell.set(id, i); }
    if (dup) return { stop: "repeats", report: { dup } }; if (lev.size > 400) return { stop: "too-wide", report: { levels: lev.size } };
    const used = new Set(), cols = ids.map(n => pickRows(col(t, n), first, free(n, used))), L = [...lev.keys()].sort((a, b) => (K.kind === "num" ? a - b : a < b ? -1 : a > b ? 1 : 0));
    for (const v of V) for (const l of L) { const num = v.kind === "num" || v.kind === "date", out = num ? new Float64Array(rows.size).fill(NaN) : new Array(rows.size).fill(null); for (let r = 0; r < rows.size; r++) { const i = cell.get(r + ":" + lev.get(l)); if (i !== undefined) out[r] = v.v[i]; } cols.push({ name: free(V.length > 1 || K.kind === "num" ? `${v.name}_${l}` : l, used), kind: v.kind, v: out, label: "" }); }
    return { table: make(o.name || t.name, rows.size, cols), report: { made: rows.size, levels: L, lost } };
  }
  const FN = { mean: a => a.reduce((s, x) => s + x, 0) / a.length, sum: a => a.reduce((s, x) => s + x, 0), min: a => a.reduce((m, x) => (x < m ? x : m), Infinity), max: a => a.reduce((m, x) => (x > m ? x : m), -Infinity), median: a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; }, first: a => a[0] };
  function group(t, by, fn, vars, o = {}) {
    const ks = keysOf(t, by, by.map(() => null)), rows = new Map(), first = []; ks.forEach((k, i) => { if (k === null) return; if (!rows.has(k)) { rows.set(k, []); first.push(i); } rows.get(k).push(i); });
    const used = new Set(), cols = by.map(n => pickRows(col(t, n), first, free(n, used))), G = [...rows.values()], V = (vars && vars.length ? vars.map(n => col(t, n)) : t.cols.filter(c => c.kind === "num" && !by.includes(c.name) && !(c.p && (c.p.idLike || c.p.yearLike)))).filter(c => c.kind === "num");
    if (fn !== "count") for (const c of V) cols.push({ name: free(vars && vars.length === 1 || fn !== "count" ? `${c.name}` : c.name, used), kind: "num", v: Float64Array.from(G, g => { const a = []; for (const i of g) if (!none(c.v[i])) a.push(c.v[i]); return a.length ? FN[fn](a) : NaN; }), label: `${{ mean: "Average", sum: "Total", min: "Lowest", max: "Highest", median: "Median", first: "First" }[fn]} of ${c.name}` });
    cols.push({ name: free("rows_in_group", used), kind: "num", v: Float64Array.from(G, g => g.length), label: "Rows in each group" }); return { table: make(o.name || t.name, G.length, cols), report: { made: G.length, by, fn, vars: V.map(c => c.name), lost: ks.filter(k => k === null).length } };
  }
  function compare(A, B) {
    const shared = A.cols.filter(c => B.cols.some(d => flat(d.name) === flat(c.name))).map(c => [c, B.cols.find(d => flat(d.name) === flat(c.name))]), st = c => { let n = 0, s = 0, q = 0; for (let i = 0; i < c.v.length; i++) if (!none(c.v[i])) { n++; s += c.v[i]; q += c.v[i] ** 2; } return { n, mean: n ? s / n : NaN }; };
    return { rows: [A.n, B.n], cols: [A.cols.length, B.cols.length], onlyA: A.cols.filter(c => !shared.some(x => x[0] === c)).map(c => c.name), onlyB: B.cols.filter(c => !shared.some(x => x[1] === c)).map(c => c.name), shared: shared.map(([a, b]) => ({ name: a.name, kinds: [a.kind, b.kind], ...(a.kind === "num" && b.kind === "num" && !(a.p && (a.p.idLike || a.p.yearLike)) ? { a: st(a), b: st(b) } : {}) })), key: suggest(A, B)[0] || null };
  }

  /* ---------------- plain words ---------------- */
  const ORD = { first: 0, "1st": 0, one: 0, second: 1, "2nd": 1, two: 1, third: 2, "3rd": 2, three: 2, fourth: 3, "4th": 3, four: 3, fifth: 4, five: 4, sixth: 5, six: 5 }, THING = "(?:data ?sets?|data ?files?|files?|tables?|spreadsheets?|csvs?|excels?|sheets?|data)";
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  /* every place in the text that names a file: { at, end, id } in order */
  function refs(q, files, at) {
    const hits = [], add = (i, len, id) => { if (id >= 0 && id < files.length && !hits.some(h => i < h.end && i + len > h.at)) hits.push({ at: i, end: i + len, id }); };
    const ql = q.toLowerCase(), order = files.map((f, i) => i).sort((a, b) => files[b].name.length - files[a].name.length);
    for (const i of order) { const full = files[i].name.toLowerCase(); let k = -1; while (full.length > 2 && (k = ql.indexOf(full, k + 1)) >= 0) if (!/[a-z0-9]/.test(ql[k - 1] || " ") && !/[a-z0-9]/.test(ql[k + full.length] || " ")) add(k, full.length, i); }
    for (const i of order) { const w = low(files[i].name); if (w.length < 3) continue; const re = new RegExp(`(?<![a-z0-9_])(?:the )?${esc(w).replace(/ /g, "[ _.-]+")}(?: ${THING}| ones?)?(?![a-z0-9_])`, "g"); for (const m of ql.matchAll(re)) { const before = ql.slice(0, m.index), own = files.some(f => f.cols && f.cols.some(c => flat(c.name) === flat(w))); if (own && !new RegExp(` ${THING}$`).test(m[0])) { const after = ql.slice(m.index + m[0].length); if (/^ (?:from|as|by|in|of|on)\b/.test(after) && !/^ (?:on|by) /.test(after) || !(JOIN.test(q) || APPEND.test(q) ? /(?:from|with|and|to|into|,|merge|join|combine|append|stack) $/ : /^(?:please |now )?(?:open|use|switch to|go (?:back )?to) (?:the )?$/).test(before) || !(JOIN.test(q) || APPEND.test(q)) && /[a-z0-9]/.test(after)) continue; /* "income" is a column of income.csv too: a file only where a file can stand */ } add(m.index, m[0].length, i); } }
    /* a single telling word of the name: "the income file", "the monthly sales data" */
    for (const i of order) for (const w of low(files[i].name).split(" ").filter(w => w.length > 3 && !/^(data|dataset|file|table|copy|final|clean|new|sheet)$/.test(w))) { if (order.some(j => j !== i && low(files[j].name).split(" ").includes(w))) continue; for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:the )?${esc(stem(w))}s? ${THING}(?![a-z0-9_])`, "g"))) add(m.index, m[0].length, i); }
    for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:the |my )?(first|1st|second|2nd|third|3rd|fourth|4th|fifth|sixth) (?:one|${THING}|uploaded ${THING})(?![a-z0-9_])`, "g"))) add(m.index, m[0].length, ORD[m[1]]);
    for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])${THING} (?:number |no\\.? ?|#)?(one|two|three|four|five|six|[1-9])(?![a-z0-9_])`, "g"))) add(m.index, m[0].length, ORD[m[1]] !== undefined ? ORD[m[1]] : +m[1] - 1);
    if (hits.length) for (const m of ql.matchAll(/(?:(?:,|and|&) )(one|two|three|four|five|six|[1-9])(?![a-z0-9_.])/g)) { const h = hits.find(x => Math.abs(x.end - m.index) < 2 && /(?:one|two|three|four|five|\d)$/.test(ql.slice(x.at, x.end))); if (h) add(m.index + m[0].length - m[1].length, m[1].length, ORD[m[1]] !== undefined ? ORD[m[1]] : +m[1] - 1); }
    const last = files.length - 1; for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:the |my )?(last|latest|newest|most recent) (?:one|${THING}|uploaded ${THING})(?![a-z0-9_])`, "g"))) add(m.index, m[0].length, last);
    const made = files.map((f, i) => (f.made ? i : -1)).filter(i => i >= 0); for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:the |my )?(merged|joined|combined|appended|derived|resulting|new) (?:one|${THING})(?![a-z0-9_])`, "g"))) if (made.length) add(m.index, m[0].length, made[made.length - 1]);
    for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:the |my )?(original|initial|starting|source|raw) (?:one|${THING}|uploaded ${THING})(?![a-z0-9_])`, "g"))) { const f = files[at], src = f && f.made && f.from && f.from.length ? files.findIndex(x => x.id === f.from[0]) : -1; add(m.index, m[0].length, src >= 0 ? src : -1); }
    for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:the |my )?(?:other|previous|earlier) (?:one|${THING})(?![a-z0-9_])`, "g"))) { const rest = files.map((f, i) => i).filter(i => i !== at), prev = rest.length === 1 ? rest[0] : files[at] && files[at].before !== undefined ? files.findIndex(f => f.id === files[at].before) : -1; if (prev >= 0) add(m.index, m[0].length, prev); }
    for (const m of ql.matchAll(new RegExp(`(?<![a-z0-9_])(?:this|the current|the open) (?:one|${THING})(?![a-z0-9_])`, "g"))) add(m.index, m[0].length, at);
    return hits.sort((a, b) => a.at - b.at);
  }
  /* the columns of t named in a stretch of text, in the order they are written */
  function named(text, t, exact) {
    let s = " " + String(text).toLowerCase().replace(/[^a-z0-9_]+/g, " ") + " "; const out = [], take = (re, c) => { const m = re.exec(s); if (m && !out.some(o => o.c === c)) { out.push({ c, at: m.index }); s = s.slice(0, m.index) + " " + "~".repeat(m[0].length - 2) + " " + s.slice(m.index + m[0].length); } };
    const L = [...t.cols].sort((a, b) => b.name.length - a.name.length); for (const c of L) { const w = c.name.toLowerCase().replace(/[^a-z0-9_]+/g, " ").trim(); if (w) take(new RegExp(` ${esc(w)} `), c); }
    for (const c of L) { const w = low(c.name); if (w) take(new RegExp(` ${esc(w)}s? `), c); }
    if (!exact) for (const c of L) if (typeof c.label === "string" && c.label.length > 2) { const w = low(c.label); if (w && w.split(" ").length < 6) take(new RegExp(` ${esc(w)}s? `), c); }
    return out.sort((a, b) => a.at - b.at).map(o => o.c.name);
  }
  const JOIN = /\b(?:merge|merging|join|joining|link|match up|combine|combining|connect|put together|bring together|add .+ (?:from|to)|vlookup|look up)\b/i, APPEND = /\b(?:append|stack|union|concatenate|concat|put .+ under|one below the other|one under the other|combine all|add the rows|pile)\b/i;
  const HOW = q => (/\b(?:full outer|full join|outer|keep (?:all|every)(?:thing| rows? (?:from|of|in) both| rows?$)|all rows from both|unmatched rows from both)\b/i.test(q) ? "outer" : /\b(?:inner|only (?:the )?match\w*|matching rows only|only rows (?:that|which) match|in both(?: files| tables| datasets)?|intersection)\b/i.test(q) ? "inner" : /\bright(?: outer)? (?:join|merge)\b/i.test(q) ? "right" : /\bleft(?: outer)? (?:join|merge)\b/i.test(q) ? "left" : null);

  function read(question, files, at, o = {}) {
    const q = String(question || "").trim(), ql = q.toLowerCase(); if (!q || q.length > 500 || /^\s*(?:sql\s*:|select\b.*\bfrom\b|with\b.*\bas\b)/i.test(q)) return null; const t = files[at], R = refs(q, files, at), first = /\b(?:the |my )?first (two|three|four) (?:data ?sets?|files?|tables?|spreadsheets?)\b/.exec(ql), ids = first ? files.map((f, i) => i).slice(0, ORD[first[1]] + 1) : [...new Set(R.map(r => r.id))], many = files.length > 1;
    if (/^(?:what|which|list|show(?: me)?|how many)\b.*\b(?:files|datasets|data sets|tables)\b.*(?:\b(?:open|have|loaded|uploaded|there|project|here|are)\b|$)/i.test(q) && !/\b(?:row|column|match|common|merge|join|differ)/i.test(q) && many) return { do: "list" };
    if (o.pending) { const p = more(ql, q, o.pending, files); if (p) return p; }
    /* reshaping the open table */
    if (t && /\b(?:wide|long|reshape|pivot(?: ?wider| ?longer)?|melt|unpivot|transpose|tidy)\b/i.test(q) && !/\bhow long\b|\bas long\b/i.test(q)) { const x = shape(q, ids.length === 1 ? files[ids[0]] : t); if (x) return { ...x, id: ids.length === 1 ? ids[0] : at }; }
    if (many && ids.length === 1 && R.length > 1 && (JOIN.test(q) || APPEND.test(q))) return which(`That names **${files[ids[0]].name}** twice. Which two files do you mean?`, files, (a, b) => `Merge ${files[a].name} with ${files[b].name}`);
    const wantsJoin = JOIN.test(q) && !/^\s*(?:the |average |earliest |latest )*join(?:ed|ing)?[ _](?:dates?|years?|month)\b|\blink between\b/i.test(q), wantsAppend = APPEND.test(q);
    if (!many) return (wantsJoin && /\b(?:with|and|to)\b.*\.(?:csv|xlsx?|dta|sav|json|parquet)\b/i.test(q)) || new RegExp(`\\b(?:merge|join|combine|append|stack)\\b.*\\b(?:both|two|all|these|my|the) (?:\\w+ )?(?:files|datasets|tables)\\b`, "i").test(q) || new RegExp(`\\b(?:use|open|switch to) the other ${THING}`, "i").test(q) ? { ask: "Only one table is open here. Add the other file with the + button and it joins this project; then ask again.", options: [] } : null;
    if (/\b(?:compare|difference between|differ|what(?:'s| is) (?:different|common)|in common)\b/i.test(q) && !wantsJoin) { const both = ids.length >= 2 ? ids.slice(0, 2) : /\b(?:both|two|these|first two|the) (?:data ?sets|files|tables)\b/i.test(q) && !/\bcompare\b.*\bby\b/i.test(q) ? (/first two/i.test(q) || files.length === 2 ? [0, 1] : null) : null; if (both && !/\b(?:models?|regressions?|coefficients?)\b/i.test(q)) return { do: "compare", ids: both }; if (both === null && /\b(?:both|two|these|the) (?:data ?sets|files|tables)\b/i.test(q)) return which("Which two should I compare?", files, (a, b) => `Compare ${files[a].name} and ${files[b].name}`); }
    if (wantsAppend || (wantsJoin && /\b(?:all|every|both|these|the)\b.*\b(?:files|datasets|tables|sheets|months?|years?)\b/i.test(q) && !/\b(?:on|using|by|key)\b/i.test(q) && sameShape(pool(ql, files, ids)))) { const L = ids.length >= 2 ? ids : pool(ql, files, ids); if (L.length >= 2) return { do: "append", ids: L, source: !/\bwithout (?:the )?(?:source|file name)/i.test(q) }; if (wantsAppend) return which("Which files should go under each other?", files, (a, b) => `Append ${files[a].name} and ${files[b].name}`); }
    /* "take age and education from demographics.dta and merge them with income.csv using participant_id" */
    if (wantsJoin || /\b(?:create|make|build)\b.*\b(?:data ?set|table|file)\b.*\bfrom\b/i.test(q) && ids.length > 1) {
      let L = ids.length >= 2 ? ids : ids.length === 1 && ids[0] !== at ? (/\b(?:with|to|into)\b/i.test(q) || !/\bfrom\b/i.test(q) ? [at, ids[0]] : [at, ids[0]]) : files.length === 2 ? [at, 1 - at] : /\b(?:all|every|these|the (?:three|four|five))\b/i.test(q) ? files.map((f, i) => i).filter(i => !files[i].made) : ids.length === 1 && files.length === 2 ? [at, 1 - at] : null;
      if (!L && !/\b(?:files?|datasets?|data sets?|tables?)\b/i.test(q) && !/^\s*(?:merge|join)\b/i.test(q)) return null;      // "combine north and south" is about values, not files
      if (ids.length < 2 && files.length === 2 && !ids.length && !/\b(?:files?|datasets?|data sets?|tables?|data|them|both|other|merge|join)\b/i.test(q)) return null;
      if (!L) return which("Which files should I merge?", files, (a, b) => `Merge ${files[a].name} with ${files[b].name}`);
      const cut = /\b(?:using|on|by|based on|matching on|matched on|with (?:the )?key|key(?:ed)? (?:on|is)|where)\s+((?:the )?(?:columns? |keys? |variables? )?[\w .,&/-]+?)(?=\s+(?:and|then|,)?\s*(?:keep\w*|only|with (?:a |an )?(?:left|right|inner|outer|full)|as (?:a |an )?(?:left|right|inner|outer|full)|ignor\w*|call\w*|nam\w*|run|then)\b|[.;?!]?$)/i, keyText = (() => { let best = null; for (const m of ql.matchAll(new RegExp(cut.source, "gi"))) { if (/^(?:using|with)/.test(m[0]) && / from /.test(m[1] + " ")) continue; const f = L.map(i => named(m[1], files[i], true)); if (f.some(x => x.length)) best = { m, f }; } return best; })();
      const takes = {}; let from = 0; const spans = R.filter(r => L.includes(r.id)); for (const r of spans) { const seg = q.slice(from, r.at), f = /^(.*)\b(?:from|in|of)\s*(?:the\s*)?$/is.exec(seg); if (f && !/\b(?:rows?|everything|all columns)\b[^,]*$/i.test(f[1])) { const c = named(f[1].replace(JOIN, " "), files[r.id]); if (c.length) takes[r.id] = [...new Set([...(takes[r.id] || []), ...c])]; } from = r.end; }
      const how = HOW(q), loose = /\bignor\w* (?:case|capital|spaces|upper)|case[- ]insensitive/i.test(q), order = L.slice(); { const k = /\bkeep(?:ing)? (?:all|every) rows? (?:of|from|in) (.+)$/i.exec(q); if (k && !how) { const w = refs(k[1], files, at)[0]; if (w && order.includes(w.id)) { order.splice(order.indexOf(w.id), 1); order.unshift(w.id); } } }
      const pairs = [], base = files[order[0]]; if (keyText) { const word = keyText.m[1]; for (let k = 1; k < order.length; k++) { const A = base, B = files[order[k]], a = named(word, A, true), b = named(word, B, true); if (a.length && a.length === b.length && a.every((n, i) => alike(n, b[i], A, B) > 0 || a.length === 1)) pairs.push(a.map((n, i) => [n, b[i]])); else { const hit = (a.length ? a : b).map(n => { const X = a.length ? A : B, Y = a.length ? B : A, m = Y.cols.map(c => [c.name, alike(n, c.name, X, Y)]).filter(x => x[1]).sort((x, y) => y[1] - x[1])[0]; return m ? (a.length ? [n, m[0]] : [m[0], n]) : null; }); pairs.push(hit.length && hit.every(Boolean) ? hit : null); } } }
      else if (cut.test(ql)) { const w = cut.exec(ql)[1].trim(); if (!refs(w, files, at).length && w.split(/\s+/).length < 4 && !/^(?:the |a )?(?:left|right|row|top|side)/.test(w)) return { ask: `Neither file has a column called **${w.replace(/^the /, "")}**.`, options: keyOptions(files, order), ids: order }; }
      return { do: "join", ids: order, on: pairs.length && pairs.every(Boolean) ? pairs : null, how, takes: Object.keys(takes).length ? takes : null, loose, badKey: pairs.length && !pairs.every(Boolean) ? keyText.m[1].trim() : null };
    }
    if (/\b(?:aggregate|collapse|summari[sz]e|group)\b/i.test(q) && /\b(?:before|then) (?:merg|join)/i.test(q)) return null;
    /* "use income.csv", "go back to the original dataset", "repeat this analysis using the other dataset" */
    const go = /^(?:please |now |ok(?:ay)?,? |then )*(?:use|open|switch(?: back)? to|go(?: back)? to|return to|work (?:on|with)|change to|back to|select|show(?: me)?|activate|let'?s use|continue with|move to)\b/i, redo = /\b(?:repeat|redo|re-?run|run|do|try|same|again)\b.*\b(?:this|that|it|same|analysis|question|again|regression|model)\b/i;
    if (ids.length === 1 && (ids[0] !== at || go.test(q) || /\binstead\b/i.test(q))) {
      const r = R[0], rest = (q.slice(0, r.at) + " " + q.slice(r.end)).replace(/\s+/g, " ").trim(), bare = rest.replace(/\b(?:on|in|from|using|with|of|for|to|instead|please|now|the|dataset|data|file|table|back)\b/gi, " ").replace(/[.?!,]/g, " ").replace(/\s+/g, " ").trim();
      if (/\binstead\b/i.test(q) && go.test(q)) return { do: "use", id: ids[0], redo: true }; if (go.test(q) && bare.split(" ").length <= 3) return { do: "use", id: ids[0], redo: false };
      if (/^(?:repeat|redo|re-?run|run|do|try)?\s*(?:this|that|it|the)?\s*(?:same|last|previous)?\s*(?:thing|analysis|question|regression|model|it|again|this|that)*$/i.test(bare) && redo.test(q)) return { do: "use", id: ids[0], redo: true };
      const text = (q.slice(0, r.at).replace(/\s*\b(?:on|in|from|using|with|of|for|within)\s*(?:the\s*)?$/i, "") + " " + q.slice(r.end)).replace(/\s+([?.!,])/g, "$1").replace(/\s+/g, " ").trim().replace(/^[,:;]\s*/, ""); if (ids[0] !== at && text.split(" ").length > 1) return { do: "on", id: ids[0], text };
    }
    return null;
  }
  const pool = (ql, files, ids) => { const raw = files.map((f, i) => i).filter(i => !files[i].made), ext = /\bexcel\b/.test(ql) ? /\.(xlsx?|xlsb|xlsm)$/i : /\bcsvs?\b/.test(ql) ? /\.csv$/i : /\bstata\b/.test(ql) ? /\.dta$/i : null, w = /\b(monthly|yearly|annual|daily|weekly|sales|survey)\b/.exec(ql); let L = ids.length > 1 ? ids : raw; if (ext && L.filter(i => ext.test(files[i].name)).length > 1) L = L.filter(i => ext.test(files[i].name)); if (w && L.filter(i => files[i].name.toLowerCase().includes(w[1])).length > 1) L = L.filter(i => files[i].name.toLowerCase().includes(w[1])); if (/\bfirst (two|three|four)\b/.test(ql)) L = raw.slice(0, ORD[/\bfirst (two|three|four)\b/.exec(ql)[1]] + 1); const big = L.map(i => L.filter(j => near(files[i], files[j])).length), k = big.indexOf(Math.max(...big)); return ids.length > 1 || !L.length ? L.map(i => i) : big[k] > 1 ? L.filter(j => near(files[L[k]], files[j])) : L; };
  const near = (a, b) => { const x = new Set(a.cols.map(c => flat(c.name))), y = b.cols.map(c => flat(c.name)), s = y.filter(n => x.has(n)).length; return s / Math.max(x.size, y.length) >= .6; };
  const nearAll = (L, files) => L.length > 1 && L.every(i => near(files[L[0]], files[i]));
  let filesNow = null; const sameShape = L => !!filesNow && nearAll(L, filesNow);
  const which = (text, files, say) => { const o = []; for (let i = 0; i < files.length && o.length < 4; i++) for (let j = i + 1; j < files.length && o.length < 4; j++) if (!files[i].made && !files[j].made) o.push(say(i, j)); return { ask: text, options: o }; };
  const keyOptions = (files, order) => suggest(files[order[0]], files[order[1]]).slice(0, 3).map(s => `Merge ${files[order[0]].name} with ${files[order[1]].name} on ${s.on.map(x => x[0]).join(" and ")}`);

  /* the answer to a question asked about a merge a moment ago */
  function more(ql, q, p, files) {
    if (/^(?:no|cancel|stop|never ?mind|don'?t)\b/.test(ql)) return { do: "cancel" };
    if (/^(?:yes|ok(?:ay)?|sure|go ahead|do it|proceed|merge (?:it |them )?anyway|continue|make (?:it|them) anyway)\b/.test(ql) && ql.split(" ").length < 9) return p.clash || p.do ? { ...p, anyway: /anyway|yes|go ahead|proceed|do it|sure|continue|ok/.test(ql) } : null;
    const short = ql.split(/\s+/).length <= 6, how = HOW(q); if (short && how && !refs(q, files, 0).length) return { ...p, how };
    if (/\bignor\w* (?:case|capital|spaces)/i.test(q) && ql.split(/\s+/).length < 9) return { ...p, loose: true };
    if (short) { const A = files[p.ids[0]], B = files[p.ids[1]], a = named(q.replace(/^(?:use|on|by|using|match on|join on)\s+/i, ""), A, true), b = named(q, B, true); if (a.length && a.length === b.length && ql.replace(/[^a-z0-9_]+/g, " ").split(" ").filter(w => w && !/^(use|on|by|using|the|and|column|columns|key|match|join|merge|with|it|them)$/.test(w)).every(w => [...a, ...b].some(n => low(n).split(" ").includes(w) || n.toLowerCase().includes(w)))) return { ...p, on: Array.from({ length: p.ids.length - 1 }, () => a.map((n, i) => [n, b[i]])), badKey: null }; }
    return null;
  }
  function shape(q, t) {
    const nums = t.cols.filter(c => c.kind === "num").map(c => c.name), said = named(q, t), toLong = /\b(?:to|into|in|as)\s+(?:a\s+)?long\b|\blonger\b|\bmelt\b|\bunpivot\b|\breshape long\b|\bwide[- ]to[- ]long\b|\btidy\b/i.test(q), toWide = !toLong && (/\b(?:to|into|in|as)\s+(?:a\s+)?wide\b|\bwider\b|\breshape wide\b|\blong[- ]to[- ]wide\b/i.test(q)); if (!toLong && !toWide) return null;
    if (toLong) { const m = {}; t.cols.forEach(c => { const x = /^(.*?)[_ .-]?(\d{1,4})$/.exec(c.name); if (x && c.kind === "num") (m[x[1]] = m[x[1]] || []).push(c.name); }); const sets = Object.values(m).filter(x => x.length > 1).sort((a, b) => b.length - a.length), ids0 = (/\b(?:keep(?:ing)?|by|id(?:s|entifiers?)?|for each)\b(.*)$/i.exec(q) || [])[1], keep = ids0 ? named(ids0, t) : [], vars = said.filter(n => !keep.includes(n) && nums.includes(n)), V = vars.length > 1 ? vars : sets[0]; if (!V) return { ask: "Which columns should become rows? Name them, for example “reshape to long with score_2019, score_2020 and score_2021”.", options: [] }; return { do: "long", vars: V, ids: t.cols.map(c => c.name).filter(n => !V.includes(n)) }; }
    const by = /\b(?:by|per|across|over|with (?:one )?columns? (?:for|per)(?: each)?|one column (?:for|per)(?: each)?)\s+(.+)$/i.exec(q), key = by ? named(by[1], t)[0] : null, k = key || said.find(n => col(t, n).kind !== "num" || /year|month|time|wave|round/i.test(n)) || (t.cols.find(c => /^(?:year|month|time|wave|variable|round|period)$/i.test(c.name)) || {}).name; if (!k) return { ask: "Which column’s values should become the new columns?", options: t.cols.filter(c => c.kind === "cat").slice(0, 3).map(c => `Reshape to wide by ${c.name}`) };
    const val0 = said.filter(n => n !== k && nums.includes(n)), val = val0.length ? val0 : nums.filter(n => n !== k && !idName(n)); if (!val.length) return null; return { do: "wide", key: k, value: val, ids: t.cols.map(c => c.name).filter(n => n !== k && !val.includes(n)) };
  }
  const reader = (q, files, at, o) => { filesNow = files; try { return read(q, files, at, o); } finally { filesNow = null; } };
  return { check, suggest, join, append, long, wide, group, compare, read: reader, refs, named, low, nf, pl };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Combine;
