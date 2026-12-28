/* The data explorer's table (lab.css, "the data grid"): every row of the open table, with only the ones on screen drawn, so
   a million rows scroll like a hundred. Sorting, filtering and searching change the view, never the table.
   Click a column's name for the inspector: its figures come from the profile analyse.js computed when the file opened, over
   every row. Needs core.js, analyse.js (T, shown, dateText), overview.js (Overview), lab.js. Sets Grid. */
const Grid = (() => {
  if (!Lab.on) return {};
  let H = 32; const HEAD = 46, nf = n => n.toLocaleString("en-US"), KIND = c => (c.p.idLike ? "ID" : c.kind === "num" ? (c.p.yearLike ? "Year" : c.p.ints ? "Integer" : "Number") : { date: "Date", cat: "Category", text: "Text" }[c.kind]);
  let st = null, ui = null;                                               // the view's state belongs to one table
  const blank = v => v === null || v === undefined || (typeof v === "number" && isNaN(v)) || v === "";
  const fresh = () => ({ t: T, order: null, sort: null, filters: new Map(), q: "", col: null, freeze: 0, cell: null, to: null, top: 0, left: 0, w: T.cols.map(c => Math.max(96, Math.min(230, 34 + Math.max(c.name.length * 7.6, c.kind === "num" ? 74 : c.kind === "date" ? 92 : Math.min(26, Math.max(6, ...(c.p.top || []).slice(0, 6).map(x => String(x[0]).length))) * 7.4)))) });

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
    T.cols.forEach((c, j) => { const b = el("button"); b.type = "button"; b.style.width = st.w[j] + "px"; b.dataset.j = j; if (j < st.freeze) { b.classList.add("fz"); b.style.left = edge(j) + "px"; } b.setAttribute("role", "columnheader"); const s = st.sort && st.sort.name === c.name; b.setAttribute("aria-sort", s ? (st.sort.desc ? "descending" : "ascending") : "none"); b.setAttribute("aria-selected", String(st.col === c.name));
      const m = el("small"); m.append(KIND(c)); if (c.missing) m.append(el("em", "", `${nf(c.missing)} empty`)); if (st.filters.has(c.name)) m.append(el("em", "", "filtered"));
      b.append(el("span", "", c.name + (s ? (st.sort.desc ? " ↓" : " ↑") : "")), m); b.title = c.name; b.onclick = () => { if (!moved) select(c.name); }; b.ondblclick = e => { if (!e.target.closest("i")) sort(c.name); }; b.append(grip(j)); b.addEventListener("keydown", e => { const k = e.altKey && { ArrowRight: 16, ArrowLeft: -16 }[e.key]; if (!k) return; e.preventDefault(); widen(j, st.w[j] + k); ui.head.querySelector(`[data-j="${j}"]`).focus(); }); h.append(b); });
  }
  /* a column's width: dragged by its right edge, or Alt with the arrow keys on its name; twice pressed, it goes back */
  let moved = false; const edge = j => ui.no + st.w.slice(0, j).reduce((a, b) => a + b, 0), widen = (j, w) => { st.w[j] = Math.round(Math.max(64, Math.min(640, w))); measure(); head(); rows(); };
  function grip(j) {
    const g = el("i"); g.setAttribute("aria-hidden", "true"); g.title = "Drag to resize"; g.onclick = e => e.stopPropagation(); g.ondblclick = e => { e.stopPropagation(); widen(j, fresh().w[j]); };
    g.onpointerdown = e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); const x = e.clientX, w = st.w[j]; let raf = 0; const mv = v => { moved = true; if (!raf) raf = requestAnimationFrame(() => { raf = 0; widen(j, w + v.clientX - x); }); }, up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); setTimeout(() => { moved = false; }, 0); }; addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up); }; return g;
  }
  /* the cell in hand, and a block of cells from it: arrow keys, a click, Shift for more, copy as a spreadsheet does */
  const block = () => { const c = st.cell, t = st.to || c; return c && { r0: Math.min(c.r, t.r), r1: Math.max(c.r, t.r), j0: Math.min(c.j, t.j), j1: Math.max(c.j, t.j) }; };
  function hold(r, j, more) { const n = count(); if (!n) return; r = Math.max(0, Math.min(n - 1, r)); j = Math.max(0, Math.min(T.cols.length - 1, j)); if (more && st.cell) st.to = { r, j }; else { st.cell = { r, j }; st.to = null; } bring(r, j); rows(); told(); }
  function bring(r, j) { const v = ui.view, y = r * H * ui.scale, y1 = (r + 1) * H * ui.scale, vh = v.clientHeight - HEAD, x = edge(j), fz = edge(Math.min(st.freeze, T.cols.length)); if (y < v.scrollTop) v.scrollTop = y; else if (y1 > v.scrollTop + vh) v.scrollTop = y1 - vh; if (j >= st.freeze) { if (x - fz < v.scrollLeft) v.scrollLeft = Math.max(0, x - fz); else if (x + st.w[j] > v.scrollLeft + v.clientWidth) v.scrollLeft = x + st.w[j] - v.clientWidth; } }
  function told() { const b = block(), c = st.cell; ui.copy.hidden = !b; if (!b) { ui.pos.textContent = ""; return; } const many = (b.r1 - b.r0 + 1) * (b.j1 - b.j0 + 1); ui.pos.textContent = many > 1 ? `${nf(b.r1 - b.r0 + 1)} × ${b.j1 - b.j0 + 1} cells selected` : `${T.cols[c.j].name}, row ${nf(at(c.r) + 1)}: ${shown(T.cols[c.j], at(c.r)) || "empty"}`; }
  async function copy() {
    const b = block(); if (!b) return; const n = Math.min(b.r1, b.r0 + 49999), out = []; if (b.j1 > b.j0 || b.r1 > b.r0) out.push(T.cols.slice(b.j0, b.j1 + 1).map(c => c.name).join("\t")); for (let i = b.r0; i <= n; i++) out.push(T.cols.slice(b.j0, b.j1 + 1).map(c => String(shown(c, at(i))).replace(/[\t\n]/g, " ")).join("\t"));
    try { await navigator.clipboard.writeText(out.join("\n")); Lab.toast(b.r1 > n ? "Copied the first 50,000 rows." : out.length > 1 ? "Copied, with the column names." : "Copied."); } catch (e) { Lab.toast("Copying is blocked here."); }
  }
  /* one row, read from top to bottom */
  function whole(r) {
    const w = el("div", "dg-row"), h = el("div", "row"), dl = el("dl"), n = count(), go = i => { r = i; const x = at(r); num.textContent = `Row ${nf(x + 1)}`; prev.disabled = r < 1; nxt.disabled = r > n - 2; dl.replaceChildren(...T.cols.map(c => { const d = el("div"), s = shown(c, x), dd = el("dd", s === "" ? "gap" : "", s === "" ? "empty" : String(s)); d.append(el("dt", "", c.name), dd); return d; })); }, prev = Lab.icb("Previous row", "back", () => go(r - 1)), nxt = Lab.icb("Next row", "back", () => go(r + 1), "flip"), num = el("b"); num.setAttribute("aria-live", "polite"); h.append(prev, num, nxt); w.append(h, dl); go(r); Lab.sheet("One row", w);
  }
  function rows() {
    const v = ui.view, n = count(), first = Math.max(0, Math.floor(v.scrollTop / ui.scale / H) - 6), last = Math.min(n, first + Math.ceil(v.clientHeight / H) + 14);
    let x = ui.no, a = 0, b = T.cols.length; const L = v.scrollLeft - 300, R = v.scrollLeft + v.clientWidth + 300; let left = ui.no; a = b;
    for (let j = 0; j < T.cols.length; j++) { const e = x + st.w[j]; if (e >= L && a === T.cols.length) { a = j; left = x; } if (x <= R) b = j + 1; x = e; }
    const held = block(), top = v.scrollTop - v.scrollTop / ui.scale, frag = document.createDocumentFragment();
    for (let i = first; i < last; i++) {
      const r = at(i), row = el("div", "dg-r"); row.dataset.i = i; row.setAttribute("role", "row"); row.setAttribute("aria-rowindex", i + 2); row.style.transform = `translateY(${HEAD + i * H + top}px)`; row.style.width = ui.wide + "px";
      const no = el("div", "no", nf(r + 1)); no.style.width = ui.no + "px"; row.append(no); for (let j = 0; j < st.freeze; j++) row.append(cell(j, i, r, held)); const c0 = Math.max(a, st.freeze), gap = edge(c0) - edge(st.freeze); if (gap > 0) { const pad = el("div", "pad"); pad.style.width = gap + "px"; row.append(pad); }
      for (let j = c0; j < b; j++) row.append(cell(j, i, r, held));
      frag.append(row);
    }
    ui.body.replaceChildren(frag); st.top = v.scrollTop; st.left = v.scrollLeft; const id = st.cell && `dg-${st.cell.r}-${st.cell.j}`; if (id && document.getElementById(id)) v.setAttribute("aria-activedescendant", id); else v.removeAttribute("aria-activedescendant");
  }
  function cell(j, i, r, b) {
    const c = T.cols[j], s = shown(c, r), d = el("div", (c.kind === "num" ? "r" : "") + (s === "" ? " gap" : "") + (st.col === c.name ? " on" : "") + (j < st.freeze ? " fz" : ""), s === "" ? "empty" : String(s)); d.setAttribute("role", "gridcell"); d.setAttribute("aria-colindex", j + 1); d.dataset.j = j; d.style.width = st.w[j] + "px"; if (j < st.freeze) d.style.left = edge(j) + "px";
    if (b && i >= b.r0 && i <= b.r1 && j >= b.j0 && j <= b.j1) { d.classList.add("held"); d.setAttribute("aria-selected", "true"); } if (st.cell && st.cell.r === i && st.cell.j === j) { d.classList.add("cur"); d.id = `dg-${i}-${j}`; } return d;
  }
  function measure() { const n = count(), full = HEAD + n * H, cap = 8e6; ui.no = Math.max(46, 18 + String(T.n).length * 8); ui.wide = ui.no + st.w.reduce((a, b) => a + b, 0); ui.scale = full > cap ? (cap - 2000) / (full - 2000) : 1; ui.inner.style.height = Math.min(full, cap) + "px"; ui.inner.style.width = ui.wide + "px"; ui.head.style.width = ui.wide + "px"; }      // browsers cap how tall a page can be: past that, the scroll is scaled
  function paint(top) {
    measure(); head(); if (top) ui.view.scrollTop = 0; rows();
    const n = count(), on = st.filters.size || st.q; ui.note.textContent = `${on ? `${nf(n)} of ${nf(T.n)} rows` : plural(T.n, "row")} · ${plural(T.cols.length, "column")}${on ? ". The table itself is unchanged" : ""}`; ui.clear.hidden = !on && !st.sort; ui.none.hidden = n > 0; ui.view.setAttribute("aria-rowcount", n + 1);
  }
  const redo = top => arrange(() => { if (ui && ui.root.isConnected) { if (top) { st.cell = st.to = null; told(); } paint(top); document.dispatchEvent(new Event("studio:place")); } });
  function sort(name) { const s = st.sort; st.sort = !s || s.name !== name ? { name, desc: false } : s.desc ? null : { name, desc: true }; redo(true); if (ui.side && !ui.side.hidden) inspect(); }

  /* ---------- the inspector ---------- */
  function bins(c, h = "") { const m = Math.max(...c.p.hist) || 1, b = el("div", "cv-bins " + h), f = c.kind === "date" ? dateText : sig, w = (c.p.max - c.p.min) / c.p.hist.length; c.p.hist.forEach((n, i) => { const x = el("i"); x.style.height = (n ? Math.max(3, n / m * 100) : 0) + "%"; x.title = `${f(c.p.min + i * w)} to ${f(c.p.min + (i + 1) * w)}: ${plural(n, "row")}`; b.append(x); }); b.setAttribute("role", "img"); b.setAttribute("aria-label", `Distribution of ${c.name}, from ${f(c.p.min)} to ${f(c.p.max)}. The tallest bar holds ${plural(m, "row")}.`); return b; }
  function bars(c, n = 5) { const b = el("div", "cv-bars"), top = (c.p.top || []).slice(0, n), m = top.length ? top[0][1] : 1; top.forEach(([k, v]) => { const d = el("div"), i = el("i"); i.style.width = v / m * 100 + "%"; i.title = plural(v, "row"); d.append(el("span", "", `${k} · ${nf(v)}`), i); b.append(d); }); return b; }
  /* values beyond 1.5 × the interquartile range, counted when asked for */
  const beyond = c => { const i = c.p.q3 - c.p.q1; if (!(i > 0)) return null; const lo = c.p.q1 - 1.5 * i, hi = c.p.q3 + 1.5 * i; let n = 0; for (const x of c.v) if (x < lo || x > hi) n++; return { n, lo, hi }; };
  function panel(c, close) {
    const p = c.p, box = el("div", "ins"), dl = el("dl"), add = (k, v) => dl.append(el("dt", "", k), el("dd", "", v)), num = c.kind === "num"; box.append(el("h3", "", c.name));
    const mean = (typeof Overview !== "undefined" && Overview.descFor(T, c.name)) || c.label, m = el("p", "small mut", mean || Overview.semantic(c)); m.append(el("span", "cv-from" + (mean ? " hard" : ""), mean ? (c.label === mean ? "From the file" : "You wrote") : "Inferred")); box.append(m);
    const row = el("div", "row"); row.append(Lab.btn("Ask about it", "chat", () => { if (close) close(); mention(c.name); }), Lab.btn(st.sort && st.sort.name === c.name ? (st.sort.desc ? "Unsort" : "Sort down") : "Sort", "", () => sort(c.name))); { const k = T.cols.indexOf(c), on = st.freeze === k + 1; if (ui && ui.root.isConnected && k < 4) row.append(Lab.btn(on ? "Unfreeze" : "Freeze", "", () => { st.freeze = on ? 0 : k + 1; measure(); head(); rows(); if (close) close(); else inspect(); })); } if (c.kind === "num" && !p.idLike) row.append(Lab.btn("Unusual values", "", () => { if (close) close(); Lab.go(null); FileChat.ask(`Find unusual values in ${c.name}`); })); box.append(row);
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
    H = Lab.touchy() ? 42 : 32; if (!st || st.t !== T) { st = fresh(); if (kept) back(); }
    const keepTop = st.top, keepLeft = st.left, pos = el("span", "dg-pos"), cp = Lab.btn("Copy", "copy", copy, "bare"), big = Lab.icb("Fill the screen with the table", "full", () => wide(!Lab.root.classList.contains("dg-full")), "dg-big"); cp.hidden = true; pos.setAttribute("role", "status");
    const r = el("div", "dg"), bar = el("div", "dg-bar"), find = el("label", "lb-find"), q = el("input"), note = el("span", "dg-note"), wrap = el("div", "dg-wrap"), view = el("div", "dg-view"), inner = el("div", "dg-in"), hd = el("div", "dg-h"), body = el("div"), side = el("aside", "dg-side"), none = el("p", "lb-empty", "No row matches these filters."), clear = Lab.btn("Clear", "", () => { st.filters.clear(); st.q = q.value = ""; st.sort = null; redo(true); if (st.col) inspect(); }, "bare"), cols = el("select", "lb-field");
    find.innerHTML = Lab.ic("search"); q.type = "search"; q.placeholder = "Search every cell"; q.setAttribute("aria-label", "Search every cell"); q.value = st.q; let tm; q.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { st.q = q.value; redo(true); }, 160); }; find.append(q);
    cols.setAttribute("aria-label", "Go to a column"); cols.add(new Option("Go to column", "")); T.cols.forEach(c => cols.add(new Option(c.name, c.name))); cols.onchange = () => { if (cols.value) { st.col = null; reveal(cols.value); } cols.value = ""; };
    view.tabIndex = 0; view.setAttribute("role", "grid"); view.setAttribute("aria-multiselectable", "true"); view.setAttribute("aria-label", `Rows of ${T.name}. Arrow keys move between cells, Shift selects more, Enter opens the row.`); r.style.setProperty("--dg-h", H + "px"); view.setAttribute("aria-colcount", T.cols.length); hd.setAttribute("role", "row"); body.setAttribute("role", "rowgroup"); side.setAttribute("aria-label", "Column details"); side.hidden = !st.col; none.hidden = true; note.setAttribute("role", "status");
    inner.append(hd, body); view.append(inner); wrap.append(view, side); bar.append(find, cols, clear, cp, note, pos, big); r.append(bar, none, wrap); host.replaceChildren(r); ui = { root: r, view, inner, head: hd, body, side, note, clear, none, pos, copy: cp, no: 50, wide: 0, scale: 1 };
    let raf = 0; view.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; rows(); }); }, { passive: true }); new ResizeObserver(() => { if (r.isConnected && T === st.t) rows(); }).observe(view);
    let press = null; const spot = e => { const d = e.target.closest("[data-j]"), w = e.target.closest(".dg-r"); return w && { r: +w.dataset.i, j: d ? +d.dataset.j : -1 }; };
    body.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button) return; const p = spot(e); if (!p || p.j < 0) return; press = p; e.preventDefault(); view.focus({ preventScroll: true }); hold(p.r, p.j, e.shiftKey); });
    body.addEventListener("pointermove", e => { if (!press || !(e.buttons & 1)) return; const p = spot(e); if (p && p.j >= 0 && (!st.to || p.r !== st.to.r || p.j !== st.to.j) && (p.r !== press.r || p.j !== press.j)) hold(p.r, p.j, true); }); body.addEventListener("pointerup", () => { press = null; });
    body.addEventListener("click", e => { const p = spot(e); if (p && (Lab.small() || p.j < 0 || e.pointerType === "touch")) whole(p.r); }); body.addEventListener("dblclick", e => { const p = spot(e); if (p && p.j >= 0 && !Lab.small()) whole(p.r); });
    view.addEventListener("keydown", e => {
      if (e.target !== view) return; const mod = e.ctrlKey || e.metaKey, page = Math.max(1, Math.floor((view.clientHeight - HEAD) / H) - 1), c = (e.shiftKey && st.to) || st.cell;
      if (mod && e.key.toLowerCase() === "c" && st.cell) { e.preventDefault(); return copy(); } if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); st.cell = { r: 0, j: 0 }; st.to = { r: count() - 1, j: T.cols.length - 1 }; rows(); return told(); }
      if (e.key === "Escape" && st.cell) { e.stopPropagation(); st.cell = st.to = null; told(); return rows(); } if (e.key === "Enter" && st.cell) { e.preventDefault(); return whole(st.cell.r); }
      const k = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0], Home: [0, -1e6], End: [0, 1e6] }[e.key]; if (!k || e.altKey) return; e.preventDefault(); if (!c) return hold(Math.round(view.scrollTop / ui.scale / H), 0);
      let [dr, dj] = k; if (mod) { if (/^Arrow/.test(e.key)) { dr *= 1e9; dj *= 1e6; } else dr = e.key === "Home" ? -1e9 : 1e9; } hold(c.r + dr, c.j + dj, e.shiftKey);
    });
    redo(); if ((keepTop || keepLeft) && !column) requestAnimationFrame(() => { view.scrollTop = keepTop; view.scrollLeft = keepLeft; rows(); }); if (st.cell) told(); if (column) requestAnimationFrame(() => { st.col = null; reveal(column); }); else if (st.col) inspect();
  }
  /* the table alone on the screen; Esc or the same button goes back */
  function wide(on) { if (Lab.root.classList.contains("dg-full") === on) return; Lab.root.classList.toggle("dg-full", on); const b = ui && ui.root.querySelector(".dg-big"); if (b) { b.setAttribute("aria-label", on ? "Back to the workspace" : "Fill the screen with the table"); b.title = b.getAttribute("aria-label"); b.setAttribute("aria-pressed", String(on)); } dispatchEvent(new Event("resize")); }
  addEventListener("keydown", e => { if (e.key === "Escape" && Lab.root.classList.contains("dg-full") && !document.querySelector("dialog[open],.lb-pop")) wide(false); });
  document.addEventListener("studio:start", () => wide(false));
  /* the view as plain data, to come back to after another project or a reload (handy.js keeps it) */
  let kept = null; const save = () => (st && st.t === T ? { sort: st.sort, q: st.q, col: Lab.small() ? null : st.col, freeze: st.freeze, w: st.w, top: Math.round(st.top), left: Math.round(st.left), filters: [...st.filters].map(([n, f]) => [n, { ...f, ...(f.set ? { set: [...f.set] } : {}) }]), cols: T.cols.length } : null);
  function back() { const k = kept; kept = null; if (!k || k.cols !== T.cols.length) return; const has = n => T.cols.some(c => c.name === n); if (k.sort && has(k.sort.name)) st.sort = k.sort; st.q = k.q || ""; if (k.col && has(k.col)) st.col = k.col; st.freeze = k.freeze || 0; if (k.w && k.w.length === st.w.length) st.w = k.w; st.top = k.top || 0; st.left = k.left || 0; (k.filters || []).forEach(([n, f]) => { if (has(n)) st.filters.set(n, { ...f, ...(f.set ? { set: new Set(f.set) } : {}) }); }); }
  function reveal(name) { const j = T.cols.findIndex(c => c.name === name); if (j < 0) return; select(name); requestAnimationFrame(() => { ui.view.scrollLeft = Math.max(0, st.w.slice(0, j).reduce((a, b) => a + b, 0) - 60); rows(); }); }
  return { save, keep: k => { kept = k; }, wide, render, bins, bars, kind: KIND, beyond, panel: name => { if (!st || st.t !== T) st = fresh(); return panel(T.cols.find(c => c.name === name)); }, mention, drawn: () => (ui ? ui.body.children.length : 0) };
})();
