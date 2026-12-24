/* The data explorer's table (lab.css, "the data grid"): every row of the open table, with only the ones on screen drawn, so
   a million rows scroll like a hundred. Sorting, filtering and searching change the view, never the table.
   Click a column's name for the inspector: its figures come from the profile analyse.js computed when the file opened, over
   every row. Needs core.js, analyse.js (T, shown, dateText), overview.js (Overview), lab.js. Sets Grid. */
const Grid = (() => {
  if (!Lab.on) return {};
  const H = 32, HEAD = 46, nf = n => n.toLocaleString("en-US"), KIND = c => (c.p.idLike ? "ID" : c.kind === "num" ? (c.p.yearLike ? "Year" : c.p.ints ? "Integer" : "Number") : { date: "Date", cat: "Category", text: "Text" }[c.kind]);
  let st = null, ui = null;                                               // the view's state belongs to one table
  const blank = v => v === null || v === undefined || (typeof v === "number" && isNaN(v)) || v === "";
  const fresh = () => ({ t: T, order: null, sort: null, filters: new Map(), q: "", col: null, w: T.cols.map(c => Math.max(96, Math.min(230, 34 + Math.max(c.name.length * 7.6, c.kind === "num" ? 74 : c.kind === "date" ? 92 : Math.min(26, Math.max(6, ...(c.p.top || []).slice(0, 6).map(x => String(x[0]).length))) * 7.4)))) });

  /* the rows shown, in order: worked out in slices so typing stays quick on a long table */
  let job = 0;
  function arrange(done) {
    const my = ++job, t = T, f = [...st.filters], q = st.q.trim().toLowerCase(), by = st.sort && T.cols.find(c => c.name === st.sort.name);
    if (!f.length && !q && !by) { st.order = null; return done(); }
    const out = [], tests = f.map(([n, r]) => { const c = T.cols.find(x => x.name === n); return i => { const v = c.v[i], b = blank(v); if (r.only === "empty") return b; if (r.only === "filled" && b) return false; if (r.set) return !b && r.set.has(String(v)); if (r.lo !== undefined || r.hi !== undefined) return !b && (r.lo === undefined || v >= r.lo) && (r.hi === undefined || v <= r.hi); return true; }; });
    let i = 0; const step = () => {
      if (my !== job || T !== t) return; const until = performance.now() + 10;
      do { for (const end = Math.min(t.n, i + 512); i < end; i++) if (tests.every(x => x(i)) && (!q || t.cols.some(c => String(shown(c, i)).toLowerCase().includes(q)))) out.push(i); } while (i < t.n && performance.now() < until);
      if (i < t.n) return void setTimeout(step, 0);
      if (by) { const d = st.sort.desc ? -1 : 1, v = by.v; out.sort((a, b) => { const x = v[a], y = v[b], bx = blank(x), z = blank(y); return bx || z ? bx - z || a - b : (typeof x === "string" ? x.localeCompare(y, undefined, { numeric: true }) : x - y) * d || a - b; }); }      // empty cells last, whichever way
      st.order = out; done();
    }; step();
  }
  const count = () => (st.order ? st.order.length : T.n), at = i => (st.order ? st.order[i] : i);

  function head() {
    const h = ui.head, no = el("div", "no"); no.style.cssText = `width:${ui.no}px;height:${HEAD}px`; h.replaceChildren(no);
    T.cols.forEach((c, j) => { const b = el("button"); b.type = "button"; b.style.width = st.w[j] + "px"; b.dataset.j = j; b.setAttribute("role", "columnheader"); const s = st.sort && st.sort.name === c.name; b.setAttribute("aria-sort", s ? (st.sort.desc ? "descending" : "ascending") : "none"); b.setAttribute("aria-selected", String(st.col === c.name));
      const m = el("small"); m.append(KIND(c)); if (c.missing) m.append(el("em", "", `${nf(c.missing)} empty`)); if (st.filters.has(c.name)) m.append(el("em", "", "filtered"));
      b.append(el("span", "", c.name + (s ? (st.sort.desc ? " ↓" : " ↑") : "")), m); b.title = c.name; b.onclick = () => select(c.name); b.ondblclick = () => sort(c.name); h.append(b); });
  }
  function rows() {
    const v = ui.view, n = count(), first = Math.max(0, Math.floor(v.scrollTop / ui.scale / H) - 6), last = Math.min(n, first + Math.ceil(v.clientHeight / H) + 14);
    let x = ui.no, a = 0, b = T.cols.length; const L = v.scrollLeft - 300, R = v.scrollLeft + v.clientWidth + 300; let left = ui.no; a = b;
    for (let j = 0; j < T.cols.length; j++) { const e = x + st.w[j]; if (e >= L && a === T.cols.length) { a = j; left = x; } if (x <= R) b = j + 1; x = e; }
    const top = v.scrollTop - v.scrollTop / ui.scale, frag = document.createDocumentFragment();
    for (let i = first; i < last; i++) {
      const r = at(i), row = el("div", "dg-r"); row.setAttribute("role", "row"); row.setAttribute("aria-rowindex", i + 2); row.style.transform = `translateY(${HEAD + i * H + top}px)`; row.style.width = ui.wide + "px";
      const no = el("div", "no", nf(r + 1)); no.style.width = ui.no + "px"; row.append(no); if (left > ui.no) { const pad = el("div"); pad.style.width = left - ui.no + "px"; pad.style.padding = pad.style.border = 0; row.append(pad); }
      for (let j = a; j < b; j++) { const c = T.cols[j], s = shown(c, r), d = el("div", (c.kind === "num" ? "r" : "") + (s === "" ? " gap" : "") + (st.col === c.name ? " on" : ""), s === "" ? "empty" : String(s)); d.setAttribute("role", "cell"); d.style.width = st.w[j] + "px"; row.append(d); }
      frag.append(row);
    }
    ui.body.replaceChildren(frag);
  }
  function measure() { const n = count(), full = HEAD + n * H, cap = 8e6; ui.no = Math.max(46, 18 + String(T.n).length * 8); ui.wide = ui.no + st.w.reduce((a, b) => a + b, 0); ui.scale = full > cap ? (cap - 2000) / (full - 2000) : 1; ui.inner.style.height = Math.min(full, cap) + "px"; ui.inner.style.width = ui.wide + "px"; ui.head.style.width = ui.wide + "px"; }      // browsers cap how tall a page can be: past that, the scroll is scaled
  function paint(top) {
    measure(); head(); if (top) ui.view.scrollTop = 0; rows();
    const n = count(), on = st.filters.size || st.q; ui.note.textContent = `${on ? `${nf(n)} of ${nf(T.n)} rows` : plural(T.n, "row")} · ${plural(T.cols.length, "column")}${on ? ". The table itself is unchanged" : ""}`; ui.clear.hidden = !on && !st.sort; ui.none.hidden = n > 0; ui.view.setAttribute("aria-rowcount", n + 1);
  }
  const redo = top => arrange(() => { if (ui && ui.root.isConnected) paint(top); });
  function sort(name) { const s = st.sort; st.sort = !s || s.name !== name ? { name, desc: false } : s.desc ? null : { name, desc: true }; redo(true); if (ui.side && !ui.side.hidden) inspect(); }

  /* ---------- the inspector ---------- */
  function bins(c, h = "") { const m = Math.max(...c.p.hist) || 1, b = el("div", "cv-bins " + h), f = c.kind === "date" ? dateText : sig, w = (c.p.max - c.p.min) / c.p.hist.length; c.p.hist.forEach((n, i) => { const x = el("i"); x.style.height = (n ? Math.max(3, n / m * 100) : 0) + "%"; x.title = `${f(c.p.min + i * w)} to ${f(c.p.min + (i + 1) * w)}: ${plural(n, "row")}`; b.append(x); }); b.setAttribute("role", "img"); b.setAttribute("aria-label", `Distribution of ${c.name}, from ${f(c.p.min)} to ${f(c.p.max)}. The tallest bar holds ${plural(m, "row")}.`); return b; }
  function bars(c, n = 5) { const b = el("div", "cv-bars"), top = (c.p.top || []).slice(0, n), m = top.length ? top[0][1] : 1; top.forEach(([k, v]) => { const d = el("div"), i = el("i"); i.style.width = v / m * 100 + "%"; i.title = plural(v, "row"); d.append(el("span", "", `${k} · ${nf(v)}`), i); b.append(d); }); return b; }
  /* values beyond 1.5 × the interquartile range, counted when asked for */
  const beyond = c => { const i = c.p.q3 - c.p.q1; if (!(i > 0)) return null; const lo = c.p.q1 - 1.5 * i, hi = c.p.q3 + 1.5 * i; let n = 0; for (const x of c.v) if (x < lo || x > hi) n++; return { n, lo, hi }; };
  function panel(c, close) {
    const p = c.p, box = el("div", "ins"), dl = el("dl"), add = (k, v) => dl.append(el("dt", "", k), el("dd", "", v)), num = c.kind === "num"; box.append(el("h3", "", c.name));
    const mean = (typeof Overview !== "undefined" && Overview.descFor(T, c.name)) || c.label, m = el("p", "small mut", mean || Overview.semantic(c)); m.append(el("span", "cv-from" + (mean ? " hard" : ""), mean ? (c.label === mean ? "From the file" : "You wrote") : "Inferred")); box.append(m);
    const row = el("div", "row"); row.append(Lab.btn("Ask about it", "chat", () => { if (close) close(); mention(c.name); }), Lab.btn(st.sort && st.sort.name === c.name ? (st.sort.desc ? "Unsort" : "Sort down") : "Sort", "", () => sort(c.name))); if (c.kind === "num" && !p.idLike) row.append(Lab.btn("Unusual values", "", () => { if (close) close(); Lab.go(null); FileChat.ask(`Find unusual values in ${c.name}`); })); box.append(row);
    if (!p.n) { box.append(el("p", "", "Every cell in this column is empty.")); return box; }
    if (p.hist) { box.append(bins(c)); const a = el("div", "axis"), f = num ? sig : dateText; a.append(el("span", "", f(p.min)), el("span", "", f(p.max))); box.append(a); } else box.append(bars(c, 8));
    if (num && !p.idLike) { add("Mean", sig(p.mean)); add("Median", sig(p.median)); add("Std. deviation", sig(p.sd)); add("Minimum", sig(p.min)); add("Lower quartile", sig(p.q1)); add("Upper quartile", sig(p.q3)); add("Maximum", sig(p.max)); const o = beyond(c); add("Possible outliers", o ? `${nf(o.n)} (${share100(o.n / p.n)})` : "None"); }
    else if (c.kind === "date" || num) { add("First", num ? sig(p.min) : dateText(p.min)); add("Last", num ? sig(p.max) : dateText(p.max)); }
    add(c.kind === "cat" ? "Categories" : "Distinct values", nf(p.unique || 0)); if (!p.hist && p.top && p.top[0]) add("Most common", `${p.top[0][0]} (${share100(p.top[0][1] / p.n)})`); add("Filled", nf(p.n)); add("Missing", `${nf(c.missing)}${c.missing ? ` (${share100(c.missing / T.n)})` : ""}`); box.append(dl);
    if (num && !p.idLike) box.append(el("p", "small mut", "Outliers here are values beyond 1.5 × the interquartile range. They may be correct."));
    /* filter this column */
    const r = st.filters.get(c.name) || {}, fs = el("fieldset"), put = x => { const y = { ...(st.filters.get(c.name) || {}), ...x }; for (const k in y) if (y[k] === undefined || y[k] === "" || (y[k] instanceof Set && !y[k].size)) delete y[k]; if (Object.keys(y).length) st.filters.set(c.name, y); else st.filters.delete(c.name); redo(true); }; fs.append(el("legend", "", "Filter"));
    if (num || c.kind === "date") { const pair = el("div", "pair"), mk = (k, l) => { const i = el("input", "lb-field"); i.type = num ? "number" : "date"; i.step = "any"; i.placeholder = l; i.setAttribute("aria-label", `${c.name}, ${l.toLowerCase()}`); if (r[k] !== undefined) i.value = num ? r[k] : new Date(r[k]).toISOString().slice(0, 10); i.onchange = () => put({ [k]: i.value === "" ? undefined : num ? +i.value : Date.parse(i.value) + (k === "hi" ? 864e5 - 1 : 0) }); return i; }; pair.append(mk("lo", "From"), mk("hi", "To")); fs.append(pair); }
    else if (p.top && p.unique <= 40) { const o = el("div", "opts"); p.top.forEach(([k, n]) => { const l = el("label"), i = el("input"); i.type = "checkbox"; i.checked = !!(r.set && r.set.has(k)); i.onchange = () => { const s = new Set((st.filters.get(c.name) || {}).set || []); i.checked ? s.add(k) : s.delete(k); put({ set: s }); }; l.append(i, el("span", "", k), el("small", "", nf(n))); o.append(l); }); fs.append(o); }
    if (c.missing) { const s = el("select", "lb-field"); s.setAttribute("aria-label", "Empty cells"); s.style.marginTop = "8px"; [["", "Empty and filled"], ["filled", "Filled only"], ["empty", "Empty only"]].forEach(([v, t]) => s.add(new Option(t, v))); s.value = r.only || ""; s.onchange = () => put({ only: s.value }); fs.append(s); }
    if (fs.children.length > 1) box.append(fs); return box;
  }
  const mention = name => { FileChat.view("chat"); const q = $("#fc-q"), v = q.value; q.value = v + (v && !/\s$/.test(v) ? " " : "") + name + " "; q.dispatchEvent(new Event("input", { bubbles: true })); q.focus(); };
  function inspect() { const c = T.cols.find(x => x.name === st.col); if (!c || !ui) return; ui.side.replaceChildren(panel(c)); ui.side.hidden = false; }
  function select(name) { st.col = st.col === name && !Lab.small() && ui.side.clientWidth ? null : name; head(); rows(); if (!st.col) { ui.side.hidden = true; return; } inspect(); if (!ui.side.clientWidth) { const w = el("div"); let c; w.append(panel(T.cols.find(x => x.name === name), () => c())); c = Lab.sheet("", w); } }

  function render(host, column) {
    if (!st || st.t !== T) st = fresh();
    const r = el("div", "dg"), bar = el("div", "dg-bar"), find = el("label", "lb-find"), q = el("input"), note = el("span", "dg-note"), wrap = el("div", "dg-wrap"), view = el("div", "dg-view"), inner = el("div", "dg-in"), hd = el("div", "dg-h"), body = el("div"), side = el("aside", "dg-side"), none = el("p", "lb-empty", "No row matches these filters."), clear = Lab.btn("Clear", "", () => { st.filters.clear(); st.q = q.value = ""; st.sort = null; redo(true); if (st.col) inspect(); }, "bare"), cols = el("select", "lb-field");
    find.innerHTML = Lab.ic("search"); q.type = "search"; q.placeholder = "Search every cell"; q.setAttribute("aria-label", "Search every cell"); q.value = st.q; let tm; q.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { st.q = q.value; redo(true); }, 160); }; find.append(q);
    cols.setAttribute("aria-label", "Go to a column"); cols.add(new Option("Go to column", "")); T.cols.forEach(c => cols.add(new Option(c.name, c.name))); cols.onchange = () => { if (cols.value) { st.col = null; reveal(cols.value); } cols.value = ""; };
    view.tabIndex = 0; view.setAttribute("role", "table"); view.setAttribute("aria-label", `Rows of ${T.name}. Use the arrow keys to scroll.`); view.setAttribute("aria-colcount", T.cols.length); hd.setAttribute("role", "row"); body.setAttribute("role", "rowgroup"); side.setAttribute("aria-label", "Column details"); side.hidden = !st.col; none.hidden = true; note.setAttribute("role", "status");
    inner.append(hd, body); view.append(inner); wrap.append(view, side); bar.append(find, cols, clear, note); r.append(bar, none, wrap); host.replaceChildren(r); ui = { root: r, view, inner, head: hd, body, side, note, clear, none, no: 50, wide: 0, scale: 1 };
    let raf = 0; view.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; rows(); }); }, { passive: true }); new ResizeObserver(() => { if (r.isConnected && T === st.t) rows(); }).observe(view);
    redo(); if (column) requestAnimationFrame(() => { st.col = null; reveal(column); }); else if (st.col) inspect();
  }
  function reveal(name) { const j = T.cols.findIndex(c => c.name === name); if (j < 0) return; select(name); requestAnimationFrame(() => { ui.view.scrollLeft = Math.max(0, st.w.slice(0, j).reduce((a, b) => a + b, 0) - 60); rows(); }); }
  return { render, bins, bars, kind: KIND, beyond, panel: name => { if (!st || st.t !== T) st = fresh(); return panel(T.cols.find(c => c.name === name)); }, mention, drawn: () => (ui ? ui.body.children.length : 0) };
})();
