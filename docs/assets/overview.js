/* The first look at a table, shown as soon as it opens, before any question.
   Every number here is computed from the table on this device (no AI call). Meanings are kept apart by where they come
   from: "From the file" (a label stored in the file, e.g. Stata or SPSS), "You wrote" (a correction the person typed, kept
   in this browser and sent with column summaries when cloud help answers), and "Inferred" (a guess from the name and the
   values, always marked as a guess). Needs core.js (el, plural), analyse.js (T, sig, dateText), chat.js (FileChat).   */
const Overview = (() => {
  const KEY = "studio-dict-v1", ROW_CAP = 300000, COR_ROWS = 100000;
  const pct = share100;
  const sigOf = typeof sig === "function" ? sig : v => String(v);
  const dt = v => (typeof dateText === "function" ? dateText(v) : new Date(v).toISOString().slice(0, 10));

  /* corrections the person typed, kept per set of column names */
  const tableKey = t => { let h = 5381; const s = t.cols.map(c => c.name).join("\u0001"); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return "t" + h.toString(36); };
  const loadAll = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  function saveDesc(t, name, text) {
    const all = loadAll(), k = tableKey(t), m = all[k] || {};
    if (text) m[name] = text.slice(0, 300); else delete m[name];
    all[k] = m; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* storage full or off: kept for this visit */ }
  }
  function applyDesc(t) { const m = loadAll()[tableKey(t)] || {}; for (const c of t.cols) c.desc = m[c.name] || ""; }

  /* what a column most likely is, from its name and values; always shown as inferred */
  function semantic(c) {
    const n = c.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), p = c.p || {}, has = re => re.test(n);
    if (c.kind === "date") return "Date / time";
    if (c.kind === "num") {
      if (p.yearLike) return "Year";
      if (p.idLike || (has(/\b(id|key|serial|uuid|code)\b/) && p.ints && p.unique >= 0.95 * p.n)) return "Identifier";
      if (p.unique === 2) return "Binary (0/1 or two codes)";
      if (c.label && p.unique <= 12 && p.ints) return "Coded category";
      if (has(/\b(lat|latitude)\b/) && p.min >= -90 && p.max <= 90) return "Latitude";
      if (has(/\b(lon|lng|longitude)\b|(^| )long$/) && p.min >= -180 && p.max <= 180) return "Longitude";
      if (has(/\bage\b/) && p.min >= 0 && p.max <= 125) return "Age";
      if (has(/(pct|percent|share|rate|ratio|prop)/)) return p.max <= 1.0001 && p.min >= 0 ? "Proportion (0–1)" : "Percentage / rate";
      if (has(/(price|cost|revenue|sales|income|amount|wage|salary|spend|profit|gdp|usd|inr|eur|dollar|fee|pay)/)) return "Money amount";
      if (has(/(count|num|qty|quantity|units|visits|cases|deaths|pop)/) && p.ints && p.min >= 0) return "Count";
      if (p.ints && p.unique <= 10 && p.min >= 0) return "Small integer scale or code";
      return "Continuous measure";
    }
    const u = p.unique || 0, len = (p.top || []).slice(0, 20).reduce((s, [k]) => s + String(k).length, 0) / Math.max(1, Math.min(20, (p.top || []).length));
    if (has(/\b(country|nation|state|province|city|county|district|region|zip|postcode|postal)\b/)) return "Place";
    if (u === p.n && p.n > 20) return len > 40 ? "Free text" : "Identifier / unique text";
    if (u === 2) return "Binary category";
    if (len > 40) return "Free text";
    return u <= 50 ? "Category" : "High-cardinality category";
  }
  const typeName = c => ({ num: c.p && c.p.ints ? "Integer" : "Numeric", date: "Date", cat: "Categorical", text: "Text" })[c.kind] || c.kind;

  /* exact duplicate rows over every column */
  function duplicates(t) {
    const n = Math.min(t.n, ROW_CAP), seen = new Set(); let d = 0; if (typeof dupRows === "function") return { count: dupRows(t, n), checked: n };
    for (let i = 0; i < n; i++) { let k = ""; for (const c of t.cols) { const v = c.v[i]; k += (v === null || v === undefined || (typeof v === "number" && isNaN(v)) ? "\u0000" : v) + "\u0001"; } if (seen.has(k)) d++; else seen.add(k); }
    return { count: d, checked: n };
  }
  /* strongest monotonic links between measures: Spearman rank correlation on pairwise complete rows, so one extreme
     value cannot hide or invent a link */
  function ranks(v, m) {
    const idx = []; for (let i = 0; i < m; i++) if (!isNaN(v[i])) idx.push(i);
    idx.sort((a, b) => v[a] - v[b]); const r = new Float64Array(m).fill(NaN);
    for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k]] = avg; i = j + 1; }
    return r;
  }
  function links(t) {
    const N = t.cols.filter(c => c.kind === "num" && c.p.n > 9 && c.p.unique > 2 && !c.p.idLike && !c.p.yearLike && semantic(c) !== "Identifier").slice(0, 14), out = [], m = Math.min(t.n, COR_ROWS);
    const R = N.map(c => ranks(c.v, m));
    for (let a = 0; a < N.length; a++) for (let b = a + 1; b < N.length; b++) {
      const x = N[a].v, y = N[b].v; let k = 0;
      for (let i = 0; i < m; i++) if (!isNaN(x[i]) && !isNaN(y[i])) k++;
      if (k < 10) continue;
      const both = k === Math.min(N[a].p.n, m) && k === Math.min(N[b].p.n, m), rx = both ? R[a] : ranks(Float64Array.from(x.subarray ? x.subarray(0, m) : x.slice(0, m), (v, i) => isNaN(y[i]) ? NaN : v), m), ry = both ? R[b] : ranks(Float64Array.from(y.subarray ? y.subarray(0, m) : y.slice(0, m), (v, i) => isNaN(x[i]) ? NaN : v), m);
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
      for (let i = 0; i < m; i++) { const p = rx[i], q = ry[i]; if (isNaN(p) || isNaN(q)) continue; sx += p; sy += q; sxx += p * p; syy += q * q; sxy += p * q; }
      const vx = sxx - sx * sx / k, vy = syy - sy * sy / k; if (vx <= 0 || vy <= 0) continue;
      const r = (sxy - sx * sy / k) / Math.sqrt(vx * vy); if (Math.abs(r) >= 0.3) out.push({ a: N[a].name, b: N[b].name, r, n: k });
    }
    return out.sort((p, q) => Math.abs(q.r) - Math.abs(p.r)).slice(0, 5);
  }

  function compute(t) {
    const cells = t.n * t.cols.length, miss = t.cols.reduce((s, c) => s + c.missing, 0), dup = duplicates(t), warn = [];
    for (const c of t.cols) {
      const f = t.n ? c.missing / t.n : 0;
      if (c.missing === t.n) warn.push(["bad", `${c.name} is empty in every row.`]);
      else if (f >= 0.2) warn.push(["warn", `${c.name} is missing in ${pct(f)} of rows (${c.missing.toLocaleString("en-US")}).`]);
      if (c.p.n && c.p.unique === 1 && t.n > 1) warn.push(["warn", `${c.name} has a single value in every filled row, so it cannot explain differences.`]);
      if (c.kind === "num" && c.p.far) warn.push(["info", `${c.name} has ${plural(c.p.far, "value")} far outside the usual range (beyond 3 × IQR from the quartiles). Check how they were recorded before dropping any.`]);
      if (c.kind === "num" && Math.abs(c.p.skew || 0) > 2 && !c.p.idLike) warn.push(["info", `${c.name} is strongly skewed (skew ${sigOf(c.p.skew)}); a log scale or median may describe it better than the mean.`]);
      if (c.p.caseClash) warn.push(["info", `${c.name} has ${plural(c.p.caseClash, "label")} written in different letter cases (e.g. "North" and "north").`]);
      for (const note of c.notes || []) warn.push(["info", `${c.name}: ${note}`]);
    }
    { const few = t.cols.filter(c => c.missing && c.missing / Math.max(1, t.n) < 0.2).sort((a, b) => b.missing - a.missing); if (few.length) warn.push(["info", `Empty cells: ${few.slice(0, 4).map(c => `${c.name} in ${plural(c.missing, "row")} (${pct(c.missing / t.n)})`).join(", ")}${few.length > 4 ? ` and ${few.length - 4} more columns` : ""}. Rows with an empty cell are left out of any figure that needs that column.`]); }
    if (dup.count) warn.unshift(["warn", `${plural(dup.count, "row")} ${dup.count === 1 ? "is a duplicate: it exactly repeats" : "are duplicates: they exactly repeat"} an earlier row${dup.checked < t.n ? ` (in the first ${dup.checked.toLocaleString("en-US")} rows)` : ""}.`]);
    const time = t.cols.filter(c => (c.kind === "date" || (c.kind === "num" && c.p.yearLike)) && c.p.n).map(c => ({ name: c.name, from: c.kind === "date" ? dt(c.p.min) : String(c.p.min), to: c.kind === "date" ? dt(c.p.max) : String(c.p.max), steps: c.p.unique }));
    const ids = t.cols.filter(c => c.p.n && (c.p.idLike || /^Identifier/.test(semantic(c)))).map(c => c.name);
    return { cells, miss, dup, warn, time, ids, links: links(t) };
  }

  /* what is worth running on these columns, each with the question that runs it */
  /* In words: what one row seems to be, the field it comes from, the period, and what could be explained by what. Every guess is
     called one, and when the names say too little it says so. */
  const FIELDS = [["health", /\b(patient|diagnos\w*|disease|hospital|bmi|blood|glucose|cholesterol|dose|clinical|symptom\w*|mortality|deaths?|cancer|survival|treatment)\b/], ["education", /\b(student|school|grade|gpa|exam|teacher|classroom|enrol\w*|tuition|score|educ\w*|college)\b/], ["work and pay", /\b(wage|salary|occupation|employ\w*|job|hours|union|experience|exper|tenure|payroll)\b/], ["sales and business", /\b(sales|revenue|customer|order|product|price|profit|quantity|store|invoice|discount|sku|units)\b/], ["economics", /\b(gdp|inflation|unemploy\w*|exports?|imports?|interest|invest\w*|consumption|income|poverty)\b/], ["environment and climate", /\b(temperature|temp|rain\w*|co2|emission\w*|ozone|pm25|pm10|aqi|humidity|wind|species|forest|climate|solar)\b/], ["transport and travel", /\b(flight|airline|carrier|airport|trip|distance|speed|mpg|vehicle|car|route|delay)\b/], ["sport", /\b(team|player|match|game|goals?|points|league|season|win|race|rider)\b/], ["people and places", /\b(population|country|state|county|city|region|household|census|age|sex|gender|race)\b/]];
  const PRIVATE = /\b(name|first name|last name|surname|email|e mail|phone|mobile|address|street|ssn|passport|birth|dob|license|licence|aadhaar|account|iban|card|ip|latitude|longitude|patient|diagnos\w*|religion|ethnic\w*|caste|salary|income)\b/;
  function brief(t, o) {
    const nm = c => norm2(c.name + " " + (c.desc || c.label || "")), all = " " + t.cols.map(nm).join(" ") + " ", hits = FIELDS.map(([f, re]) => [f, new Set(all.match(new RegExp(re.source, "g")) || []).size]).filter(x => x[1] && (x[0] !== "people and places" || x[1] > 2)).sort((a, b) => b[1] - a[1]), field = hits.length && (hits[0][1] >= 2 || t.cols.length <= 4) && (hits.length < 2 || hits[0][1] > hits[1][1]) ? hits[0][0] : null;
    const num = t.cols.filter(c => c.kind === "num" && c.p.n && c.p.unique > 2 && !c.p.idLike && !c.p.yearLike && !/^(Identifier|Latitude|Longitude)/.test(semantic(c))), cat = t.cols.filter(c => (c.kind === "cat" || (c.kind === "num" && c.p.unique === 2)) && c.p.unique >= 2 && c.p.unique <= 30);
    const rank = c => (/(revenue|sales|profit|wage|salary|score|grade|price|outcome|mortality|survived|gdp|yield|income|emission)/i.test(c.name) ? 2 : /(value|rate|amount|total|y$)/i.test(c.name) ? 1 : 0), out = [...num, ...cat.filter(c => c.kind === "num")].sort((a, b) => rank(b) - rank(a)).filter((c, i) => rank(c) > 0 || i < 1).slice(0, 2), pred = [...num, ...cat].filter(c => !out.includes(c)).slice(0, 4), priv = t.cols.filter(c => PRIVATE.test(norm2(c.name)));
    const row = o.ids.length ? `one ${norm2(o.ids[0]).replace(/\b(id|code|number|no|key)\b/g, "").trim() || "record"}` : null, one = o.ids.length && (t.cols.find(c => c.name === o.ids[0]) || { p: {} }).p.unique === t.n;
    const L = [`This table has **${t.n.toLocaleString("en-US")} row${t.n === 1 ? "" : "s"} and ${t.cols.length} column${t.cols.length === 1 ? "" : "s"}**: ${num.length} measure${num.length === 1 ? "" : "s"}, ${cat.length} categor${cat.length === 1 ? "y" : "ies"}${o.time.length ? `, and time from ${o.time[0].from} to ${o.time[0].to}` : ""}.`];
    L.push(o.miss ? `${o.miss === 1 ? "1 cell is" : o.miss.toLocaleString("en-US") + " cells are"} empty (${pct(o.miss / o.cells)})${o.dup.count ? `, and ${o.dup.count === 1 ? "1 row repeats" : o.dup.count.toLocaleString("en-US") + " rows repeat"} another row` : ""}.` : `No cell is empty${o.dup.count ? `, but ${o.dup.count === 1 ? "1 row repeats" : o.dup.count.toLocaleString("en-US") + " rows repeat"} another row` : ""}.`);
    L.push(field ? `From the column names it looks like data about **${field}**${row && one ? `, with ${row} per row` : ""}. That is a guess, not something the file says.` : "The column names do not say clearly what it is about, so I won't guess. Tell me, and I will use it.");
    if (out.length && pred.length) L.push(`It could show how **${out.map(c => c.name).join("** or **")}** goes with ${pred.map(c => c.name).join(", ")}.`);
    return { text: L.join(" "), field, outcomes: out.map(c => c.name), predictors: pred.map(c => c.name), sensitive: priv.map(c => c.name) };
  }
  const norm2 = s => String(s).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  function recommend(t, o) {
    const meas = t.cols.filter(c => c.kind === "num" && c.p.n && c.p.unique > 2 && !c.p.idLike && !c.p.yearLike);
    const rank = c => (/(revenue|sales|income|amount|profit|outcome|turnover)/i.test(c.name) && !/price|rate|per[_ ]/i.test(c.name) ? 3 : /(score|price|y\b|value|wage|gdp)/i.test(c.name) ? 2 : /(cost|count|units|rate|share)/i.test(c.name) ? 1 : 0);
    const y = meas.slice().sort((a, b) => rank(b) - rank(a))[0];
    const g = t.cols.find(c => c.kind === "cat" && c.p.unique >= 2 && c.p.unique <= 12);
    const time = t.cols.find(c => (c.kind === "date" || (c.kind === "num" && c.p.yearLike)) && c.p.unique >= 3);
    const r = [["Descriptive statistics", "Centre, spread and range of every measure", "Describe every column: summary statistics"]];
    if (o.miss) r.push(["Missing-data check", `${pct(o.miss / o.cells)} of cells are empty; see where and whether it is patterned`, "Where are the missing values, and do they follow a pattern?"]);
    if (y && g) r.push([g.p.unique === 2 ? "t-test" : "ANOVA / group comparison", `Does ${y.name} differ across ${g.name}?`, `Does ${y.name} differ by ${g.name}? Run the right test`]);
    if (y && time) r.push(["Trend over time", `${y.name} over ${time.name}`, `Show the trend of ${y.name} over ${time.name}`]);
    if (meas.length >= 2) r.push(["Correlation", o.links.length ? `Strongest pair: ${o.links[0].a} and ${o.links[0].b} (correlation ${o.links[0].r.toFixed(2)})` : "How the measures move together", "Show the correlation matrix of the number columns"]);
    if (y && meas.length >= 2) { const xs = meas.filter(c => c !== y).slice(0, 3).map(c => c.name).concat(g ? [g.name] : []); r.push(["Regression", `${y.name} on ${xs.join(", ")}`, `Run a regression of ${y.name} on ${xs.join(", ")}`]); }
    return r.slice(0, 6);
  }

  function kpi(label, value, sub) { const d = el("div", "ov-kpi"); d.append(el("span", "", label), el("b", "", value)); if (sub) d.append(el("small", "", sub)); return d; }

  function dictionary(t) {
    const wrap = el("details", "ov-sec ov-dict"); wrap.open = !matchMedia("(min-width: 901px)").matches;   // on a wide screen the columns are already beside it: folded there
    const sum = el("summary"); sum.append(el("b", "", "Data dictionary"), el("span", "", `${t.cols.length} variables`)); wrap.append(sum);
    const tools = el("div", "ov-tools"), find = el("input"); find.type = "search"; find.placeholder = "Find a variable"; find.setAttribute("aria-label", "Find a variable");
    tools.append(find); wrap.append(tools);
    const box = el("div", "ov-tablebox"), tb = el("table", "ov-table"), head = el("thead"), hr = el("tr");
    const COLS = [["Variable", c => c.name.toLowerCase()], ["Type", c => typeName(c)], ["Meaning", c => (c.desc || c.label || semantic(c)).toLowerCase()], ["Missing", c => c.missing], ["Unique", c => c.p.unique || 0], ["Summary", null]];
    let sortBy = -1, dir = 1;
    COLS.forEach(([name, key], i) => { const th = el("th"); if (key) { const b = el("button", "", name); b.type = "button"; b.onclick = () => { dir = sortBy === i ? -dir : 1; sortBy = i; draw(); head.querySelectorAll("th").forEach((x, j) => x.setAttribute("aria-sort", j === i ? (dir > 0 ? "ascending" : "descending") : "none")); }; th.append(b); th.setAttribute("aria-sort", "none"); } else th.textContent = name; hr.append(th); });
    head.append(hr); tb.append(head); box.append(tb); wrap.append(box);
    const summary = c => { const p = c.p; if (!p.n) return "No values"; if (c.kind === "num") return `${sigOf(p.min)} – ${sigOf(p.max)} · median ${sigOf(p.median)}`; if (c.kind === "date") return `${dt(p.min)} – ${dt(p.max)}`; return (p.top || []).slice(0, 3).map(([k, n]) => `${String(k).slice(0, 18)} (${n})`).join(", "); };
    function meaning(c) {
      const s = el("span", "ov-mean");
      if (c.desc) s.append(c.desc, el("em", "src you", "You wrote"));
      else if (c.label) s.append(c.label, el("em", "src file", "From the file"));
      else s.append(semantic(c), el("em", "src guess", "Inferred"));
      return s;
    }
    function detail(c) {
      const d = el("div", "ov-detail"), p = c.p, facts = [];
      facts.push(["Stored as", typeName(c)], ["Looks like", semantic(c) + " (inferred from name and values)"]);
      if (c.label) facts.push(["Label in the file", c.label]);
      facts.push(["Filled", `${(c.n - c.missing).toLocaleString("en-US")} of ${c.n.toLocaleString("en-US")}`]);
      if (p.n && c.kind === "num") facts.push(["Mean · SD", `${sigOf(p.mean)} · ${sigOf(p.sd)}`], ["Quartiles", `${sigOf(p.q1)} · ${sigOf(p.median)} · ${sigOf(p.q3)}`], ["Far values", String(p.far || 0)]);
      if (p.n && c.kind !== "num" && c.kind !== "date") facts.push(["Most common", (p.top || []).slice(0, 6).map(([k, n]) => `${k} (${n.toLocaleString("en-US")})`).join(" · ")]);
      const dl = el("dl"); for (const [k, v] of facts) dl.append(el("dt", "", k), el("dd", "", v)); d.append(dl);
      const form = el("form", "ov-fix"), inp = el("input"), save = el("button", "", "Save"), clear = el("button", "ghosty", "Clear");
      inp.value = c.desc || ""; inp.placeholder = "Describe this variable in your words (units, what a code means)"; inp.setAttribute("aria-label", `Meaning of ${c.name}`); inp.maxLength = 300;
      save.type = "submit"; clear.type = "button";
      form.onsubmit = e => { e.preventDefault(); c.desc = inp.value.trim(); saveDesc(t, c.name, c.desc); if (typeof T !== "undefined" && T && T !== t) applyDesc(T); draw(); };
      clear.onclick = () => { c.desc = ""; saveDesc(t, c.name, ""); if (typeof T !== "undefined" && T && T !== t) applyDesc(T); draw(); };
      form.append(inp, save, clear); d.append(form); return d;
    }
    const open = new Set();
    function draw() {
      tb.querySelectorAll("tbody").forEach(x => x.remove());
      const q = find.value.trim().toLowerCase();
      let list = t.cols.filter(c => !q || c.name.toLowerCase().includes(q) || (c.label || "").toLowerCase().includes(q) || (c.desc || "").toLowerCase().includes(q));
      if (sortBy >= 0) { const key = COLS[sortBy][1]; list = list.slice().sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir; }); }
      for (const c of list) {
        const body = el("tbody"), tr = el("tr"); body.dataset.kind = c.kind;
        const nb = el("button", "ov-name"); nb.type = "button"; nb.setAttribute("aria-expanded", open.has(c.name) ? "true" : "false"); nb.append(el("i"), c.name);
        nb.onclick = () => { if (open.has(c.name)) open.delete(c.name); else open.add(c.name); draw(); };
        const tdN = el("td"); tdN.append(nb);
        const tdM = el("td"); tdM.append(meaning(c));
        const f = t.n ? c.missing / t.n : 0, tdMiss = el("td", f >= 0.2 ? "num hi" : "num", pct(f));
        tr.append(tdN, el("td", "", typeName(c)), tdM, tdMiss, el("td", "num", (c.p.unique || 0).toLocaleString("en-US")), el("td", "ov-sum", summary(c)));
        body.append(tr);
        if (open.has(c.name)) { const r2 = el("tr", "ov-open"), td = el("td"); td.colSpan = COLS.length; td.append(detail(c)); r2.append(td); body.append(r2); }
        tb.append(body);
      }
      if (!list.length) { const body = el("tbody"), tr = el("tr"), td = el("td", "ov-empty", "No variable matches."); td.colSpan = COLS.length; tr.append(td); body.append(tr); tb.append(body); }
    }
    find.oninput = draw; draw(); return wrap;
  }

  function render(host, t, opt = {}) {
    if (!host || !t || !t.cols) return null;
    host.querySelector(".ov")?.remove();
    applyDesc(t);
    let o; try { o = compute(t); } catch (e) { console.warn("overview", e); return null; }
    const box = el("section", "ov"); box.setAttribute("aria-label", "First look at the table");
    const k = el("div", "ov-kpis");
    k.append(kpi("Observations", t.n.toLocaleString("en-US")), kpi("Variables", t.cols.length.toLocaleString("en-US")),
      kpi("Missing values", pct(o.cells ? o.miss / o.cells : 0), `${o.miss.toLocaleString("en-US")} cells`),
      kpi("Duplicate rows", o.dup.count.toLocaleString("en-US"), o.dup.checked < t.n ? `first ${o.dup.checked.toLocaleString("en-US")} rows checked` : ""));
    let about = null; try { about = brief(t, o); } catch (e) { console.warn("overview", e); } if (about) { const p = el("div", "ov-brief"); p.append(typeof Markdown !== "undefined" ? Markdown.render(about.text) : about.text); if (about.sensitive.length) p.append(el("p", "ov-priv", `May be private: ${about.sensitive.slice(0, 6).join(", ")}. The rows stay in this browser.`)); box.append(p); }
    box.append(k, dictionary(t));
    const facts = [];
    if (o.time.length) facts.push(...o.time.map(x => `**${x.name}** covers ${x.from} to ${x.to} (${x.steps.toLocaleString("en-US")} distinct points).`));
    if (o.ids.length) facts.push(`Possible identifier${o.ids.length > 1 ? "s" : ""}: ${o.ids.slice(0, 4).map(x => "**" + x + "**").join(", ")}; left out of averages and models by default.`);
    for (const l of o.links.slice(0, 3)) facts.push(`**${l.a}** and **${l.b}** move ${l.r > 0 ? "together" : "in opposite directions"} (rank correlation ${l.r.toFixed(2)}, ${l.n.toLocaleString("en-US")} rows). This is an association, not a cause.`);
    if (facts.length) { const d = el("details", "ov-sec"); d.open = true; const s = el("summary"); s.append(el("b", "", "Structure"), el("span", "", "coverage, identifiers, relationships")); d.append(s); const ul = el("ul", "ov-list"); for (const f of facts) { const li = el("li"); li.append(typeof Markdown !== "undefined" ? Markdown.render(f) : f); ul.append(li); } d.append(ul); box.append(d); }
    const d2 = el("details", "ov-sec"); d2.open = o.warn.some(w => w[0] !== "info");
    const s2 = el("summary"); s2.append(el("b", "", "Data quality"), el("span", "", o.warn.length ? plural(o.warn.length, "note") : "no problems found")); d2.append(s2);
    if (o.warn.length) { const ul = el("ul", "ov-list ov-warn"); for (const [lvl, w] of o.warn.slice(0, 14)) { const li = el("li", lvl, w); ul.append(li); } if (o.warn.length > 14) ul.append(el("li", "info", `and ${o.warn.length - 14} more`)); d2.append(ul); }
    else d2.append(el("p", "ov-ok", "No empty columns, repeated rows or extreme values were found."));
    box.append(d2);
    const d3 = el("details", "ov-sec"); d3.open = true; const s3 = el("summary"); s3.append(el("b", "", "Recommended analyses"), el("span", "", "run any with one tap")); d3.append(s3);
    const rl = el("div", "ov-recs");
    for (const [name, why, q] of recommend(t, o)) { const b = el("button", "ov-rec"); b.type = "button"; b.append(el("b", "", name), el("small", "", why)); b.onclick = () => { if (typeof FileChat !== "undefined") FileChat.ask(q); }; rl.append(b); }
    d3.append(rl); box.append(d3);
    box.append(el("p", "ov-foot", "Every figure above was computed on this device from the whole table. Meanings marked Inferred are guesses from names and values: open a variable to correct one."));
    if (opt.short) { box.classList.add("ov-short"); box.querySelectorAll("details.ov-sec").forEach(d => { d.open = false; }); d3.open = true; [...rl.children].slice(3).forEach(b => b.remove()); }      // right after opening a file: the words, the counts and three next steps; the rest is one tap away
    const anchor = host.querySelector(".aitext"); if (anchor) anchor.after(box); else host.prepend(box);
    return o;
  }
  const descFor = (t, name) => (t && t.cols ? (loadAll()[tableKey(t)] || {})[name] || "" : "");
  return { recommend, render, compute, brief, semantic, applyDesc, tableKey, descFor };
})();
