/* Data AI Studio: the Sahil Lab Scientific Verification Engine's report on one result.

   It does not calculate anything: it reads what the checks found (checker.js for regressions, the `checks` of methods.py) and
   says how far the result has been verified. "Verified" is given only when the main figures were calculated a second time in
   another way and agreed, and no check found a mistake. A second AI's opinion never raises the status.
   Verify.status({ twice, wrong, failed }) -> verified | partial | failed */
const Verify = (() => {
  const SAY = { verified: "Verified", partial: "Partially verified", failed: "Not verified" };
  function status(o) { return o.wrong ? "failed" : o.twice === true ? "verified" : "partial"; }
  const RECALC = /second way|every centre|other random draws/i;
  /* the checks of a methods.py result, sorted into: was it recalculated, did that fail, what is not met, what can't be tested */
  function ofMethod(r) {
    const c = r.checks || [], re = c.filter(x => RECALC.test(x.name)), wrong = re.some(x => x.ok === false);
    return { status: status({ twice: re.length > 0 && re.every(x => x.ok === true), wrong }), unmet: c.filter(x => !RECALC.test(x.name) && x.ok === false), open: c.filter(x => x.ok === null), checks: c };
  }
  function ofModel(chk) { const wrong = chk.issues.some(i => i.id === "twice" || i.id === "rows" || i.id === "figures" || i.level === "wrong"); return status({ twice: chk.twice, wrong }); }
  /* a short code of the table's content: the same table gives the same code, any changed cell another */
  function finger(t) {
    let a = 2166136261, b = 5381; const add = x => { a = Math.imul(a ^ x, 16777619); b = (Math.imul(b, 33) ^ x) | 0; }, str = s => { for (let i = 0; i < s.length; i++) add(s.charCodeAt(i)); add(31); }, F = new Float64Array(1), I = new Int32Array(F.buffer);
    for (const c of t.cols) { str(c.name); for (let i = 0; i < t.n; i++) { const v = c.v[i]; if (typeof v === "number") { F[0] = Number.isNaN(v) ? NaN : v; if (Number.isNaN(v)) add(7); else { add(I[0]); add(I[1]); } } else if (v === null || v === undefined) add(7); else str(String(v)); } }
    return ((a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
  }
  /* rec = { status, dataset, version, code, used, left, checks: [{ name, ok, detail }], seed, versions } */
  function draw(rec) {
    const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, box = el("details", "chk vfy " + rec.status), unmet = rec.checks.filter(c => c.ok === false && !RECALC.test(c.name)).length;
    if (rec.status === "failed" || unmet) box.classList.add("has");
    box.append(el("summary", "", `${SAY[rec.status]}${unmet ? ` · ${unmet} thing${unmet > 1 ? "s" : ""} to know` : rec.status === "verified" ? " · no problems found" : ""}`)); const ul = el("ul");
    const li = (k, t, d) => { const x = el("li", k); x.append(el("b", "", t)); if (d) x.append(el("span", "", " " + d)); ul.append(x); };
    li("", "Sahil Lab Scientific Verification Engine", rec.status === "verified" ? "The main figures were calculated twice, in different ways, and agree." : rec.status === "failed" ? "A check found a mistake. Do not rely on this result." : "The checks that ran found no mistake, but the figures could not be calculated a second way.");
    rec.checks.forEach(c => li(c.ok === true ? "ok" : c.ok === false ? "bad" : "open", `${c.ok === true ? "✓" : c.ok === false ? "!" : "?"} ${c.name}.`, c.detail));
    li("", "Data.", `${rec.dataset}${rec.version ? `, version ${rec.version}` : ""} (content code ${rec.code}). ${rec.used.toLocaleString("en-US")} rows used${rec.left ? `, ${rec.left.toLocaleString("en-US")} left out for empty cells` : ""}.${rec.sampled ? ` A random sample of ${rec.sampled.toLocaleString("en-US")} rows was used.` : ""}`);
    if (rec.versions) li("", "Software.", Object.entries(rec.versions).map(([k, v]) => `${k} ${v}`).join(", ") + (rec.seed ? `. Random seed ${rec.seed}.` : "."));
    box.append(ul); return box;
  }
  return { status, ofMethod, ofModel, finger, draw, SAY };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Verify;
