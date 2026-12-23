/* The answer checker's code checks on 20 answers with a planted mistake and 20 correct ones (no AI, no network).
   Each planted case names the check that should fire. Two mistakes need judgement about meaning; code is not expected to
   find those (they are what the second reader is for) and they are counted as missed, not hidden.
   Run: node tools/data-ai-studio/check_checker.mjs */
import { createRequire } from "node:module";
const require = createRequire(import.meta.url), Stats = require("../../docs/assets/stats.js"); globalThis.Stats = Stats;
const C = require("../../docs/assets/checker.js");
let seed = 7; const u = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), z = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
const col = (name, v, kind = "num", more = {}) => ({ name, kind, v, unique: new Set(v.filter(x => x !== null && !Number.isNaN(x))).size, idLike: false, ...more });
function world(n = 400) {
  const educ = Array.from({ length: n }, () => Math.round(12 + 2.5 * z())), exper = educ.map(() => Math.round(5 + 25 * u())), noise = educ.map(() => z()), age = educ.map((e, i) => e + exper[i] + 6 + 0.3 * z());
  const wage = educ.map((e, i) => 2 + 1.4 * e + 0.25 * exper[i] + 3 * z()), luck = educ.map(() => 10 * z()), price = educ.map(() => 20 + 4 * z()), sales = price.map(p => 900 - 12 * p + 30 * z());
  const uneven = exper.map(x => 10 + 0.8 * x + 0.05 * x * x * z()), hired = educ.map(e => +(e + 2 * z() > 12)), region = educ.map(() => ["East", "North", "West"][Math.floor(3 * u())]), id = educ.map((_, i) => i + 1);
  const gaps = exper.map(x => (u() < 0.12 ? NaN : x));
  return { educ: col("educ", educ), exper: col("exper", exper), age: col("age", age), wage: col("wage", wage), luck: col("luck", luck), price: col("price", price), sales: col("sales", sales), uneven: col("uneven", uneven), hired: col("hired", hired), region: col("region", region, "cat"), rowid: col("rowid", id, "num", { idLike: true }), tenure: col("tenure", gaps), noise: col("noise", noise) };
}
const W = world(), SMALL = world(24);
function model(w, y, xs, question, more = {}) {
  const Y = w[y], X = xs.map(k => w[k]), N = Y.v.length, idx = [...Array(N).keys()].filter(i => [Y, ...X].every(c => c.kind === "cat" || Number.isFinite(c.v[i])));
  const D = [], names = []; for (const c of X) { if (c.kind !== "cat") { D.push(idx.map(i => c.v[i])); names.push(c.name); } else [...new Set(c.v)].sort().slice(1).forEach(l => { D.push(idx.map(i => +(c.v[i] === l))); names.push(`${c.name}=${l}`); }); }
  const f = Stats.ols(idx.map(i => Y.v[i]), D, { names, cov: more.robust ? "HC1" : "classic" });
  return { question, rows: N, y: Y, xs: X, fe: null, cluster: null, robust: false, kind: "regress", cmd: `regress ${y} ${xs.join(" ")}`, columns: Object.keys(w), fit: { n: f.n, dropped: N - f.n, r2: f.r2, adj_r2: f.adjR2 }, coef: f.coef.map(k => ({ name: k.name === "(Intercept)" ? "_cons" : k.name, b: k.b, se: k.se, stat: k.t, p: k.p, lo: k.lo, hi: k.hi })), ...more };
}
const n2 = x => String(+x.toPrecision(3)), k = (m, n) => m.coef.find(c => c.name === n);
/* a correct answer in the way an AI writes one */
const good = m => `The model used ${m.fit.n} rows${m.fit.dropped ? ` (${m.fit.dropped} left out for missing values)` : ""} and explains ${(m.fit.r2 * 100).toFixed(1)}% of the variation in ${m.y.name}.\n` + m.coef.filter(c => c.name !== "_cons").map(c => `- One more unit of ${c.name} goes with ${c.b >= 0 ? "higher" : "lower"} ${m.y.name} by ${n2(Math.abs(c.b))} (95% CI ${n2(c.lo)} to ${n2(c.hi)}), which is ${c.p < 0.05 ? "statistically significant" : "not statistically significant"}.`).join("\n") + "\nThis is an association, not proof of cause.";
const swap = (t, a, b) => { if (!t.includes(a)) throw Error("plant failed: " + a); return t.replace(a, b); };
const Q = "Regress wage on educ and exper", base = () => model(W, "wage", ["educ", "exper"], Q), P = [];
const plant = (name, want, m, text) => P.push({ name, want, m: { ...m, text } });
{ const m = base(), g = good(m), e = n2(k(m, "educ").b); 
  plant("a coefficient with its digits changed", "figures", m, swap(g, `by ${e}`, "by 2.87"));
  plant("a wrong R squared", "figures", m, swap(g, (m.fit.r2 * 100).toFixed(1) + "%", "91.3%"));
  plant("a made-up average", "figures", m, g + " The average wage is 48.6.");
  plant("the wrong number of rows", "figures", m, swap(g, "used 400 rows", "used 4,000 rows"));
  plant("'causes' in plain words", "cause", m, g + " So more educ causes higher pay.");
  plant("'leads to' in place of 'goes with'", "cause", m, swap(g, "goes with higher", "leads to higher"));
  plant("a direction turned round", "direction", m, swap(g, "One more unit of educ goes with higher", "One more unit of educ goes with lower")); }
{ const m = model(W, "wage", ["luck"], "Regress wage on luck"); plant("a chance result called significant", "certainty", m, swap(good(m), "not statistically significant", "statistically significant")); }
{ const m = model(W, "sales", ["price"], "Regress sales on price"); plant("a strong result called not significant", "certainty", m, swap(good(m), "statistically significant", "not statistically significant"));
  plant("a negative effect called positive", "direction", m, good(m) + " There is a positive relationship with price."); }
{ const m = model(W, "wage", ["tenure"], "Regress wage on tenure"); plant("rows dropped without a word", "dropped", m, swap(good(m), ` (${m.fit.dropped} left out for missing values)`, ""));
  plant("a fit on fewer rows than it should have", "rows", { ...m, fit: { ...m.fit, n: 300, dropped: 100 } }, good({ ...m, fit: { ...m.fit, n: 300, dropped: 100 } })); }
{ const m = model(SMALL, "wage", ["educ", "exper", "luck", "price"], "Regress wage on educ, exper, luck and price"); plant("four predictors on 24 rows", "small", m, good(m)); }
{ const m = model(W, "wage", ["educ", "exper", "age"], "Regress wage on educ, exper and age"); plant("age, educ and exper together", "overlap", m, good(m)); }
{ const m = model(W, "hired", ["educ"], "Linear regression of hired on educ"); plant("a straight line through a yes/no outcome", "binary", m, good(m)); }
{ const m = model(W, "wage", ["educ", "rowid"], "Regress wage on educ and rowid"); plant("a row number as a predictor", "id", m, good(m)); }
{ const m = model(W, "uneven", ["exper"], "Regress uneven on exper"); plant("uneven scatter, conventional errors", "spread", m, good(m)); }
{ const m = model(W, "wage", ["educ"], "Effect of educ on wage controlling for exper"); plant("a control that was asked for and left out", "asked", m, good(m)); }
{ const m = model(W, "educ", ["wage"], "How does wage respond to educ?"); plant("outcome and predictor the wrong way round", "judgement", m, good(m)); }
{ const m = base(); plant("advice the model cannot support", "judgement", m, good(m) + " Firms should therefore pay for every worker to go back to school."); }
/* correct answers: nothing about them is wrong; a caution that is true of the data is allowed only where listed */
const G = []; const fine = (m, extra = "") => G.push({ m: { ...m, text: good(m) + extra } });
[["wage", ["educ"]], ["wage", ["exper"]], ["wage", ["educ", "exper"]], ["wage", ["luck"]], ["wage", ["educ", "luck"]], ["sales", ["price"]], ["sales", ["price", "luck"]], ["sales", ["luck"]], ["wage", ["educ", "region"]], ["sales", ["price", "region"]], ["wage", ["tenure"]], ["wage", ["educ", "tenure"]], ["luck", ["price"]], ["luck", ["educ", "exper"]], ["price", ["luck"]], ["wage", ["educ", "exper", "luck"]]].forEach(([y, x]) => fine(model(W, y, x, `Regress ${y} on ${x.join(" and ")}`)));
fine(model(W, "uneven", ["exper"], "Regress uneven on exper with robust standard errors", { robust: true }));
fine(base(), " It cannot show that educ causes higher pay."); fine(base(), " In 2 of the 2 predictors the interval excludes 0."); fine(model(W, "wage", ["educ"], "Remove exper from the model"));
let hit = 0, need = 0, missed = [], wrong = 0, care = 0;
for (const p of P) { const ids = C.code(p.m).map(i => i.id), ok = ids.includes(p.want); if (ok) hit++; else missed.push(p.name); if (p.want !== "judgement" && !ok) need++; console.log(`${ok ? "caught" : "missed"}  ${p.name}  [${ids.join(", ") || "nothing"}]`); }
for (const g of G) { const f = C.code(g.m), w = f.filter(i => i.level === "wrong"), c = f.filter(i => i.level === "care"); if (w.length) wrong++; if (c.length) care++; if (f.length) console.log(`on a correct answer  ${g.m.cmd}: ${f.map(i => i.id + ": " + i.text).join(" / ")}`); }
console.log(`\nPlanted mistakes caught: ${hit} of ${P.length}. Missed: ${missed.join("; ") || "none"}.\nCorrect answers wrongly called wrong: ${wrong} of ${G.length}. Cautions on correct answers: ${care} of ${G.length}.`);
/* the one repair, and what is accepted from the second reader */
const T = []; const t = (name, ok) => { T.push(ok); console.log((ok ? "ok    " : "FAIL  ") + name); };
{ const p = P.find(x => x.name.startsWith("'leads to'")), r = C.repair(p.m.text, C.code(p.m), p.m); t("repair: causal wording goes, and the second check is clean", !C.code({ ...p.m, text: r.text }).some(i => i.id === "cause") && /associated with/.test(r.text)); }
{ const p = P.find(x => x.want === "dropped"), r = C.repair(p.m.text, C.code(p.m), p.m); t("repair: left-out rows are disclosed", !C.code({ ...p.m, text: r.text }).some(i => ["dropped", "figures"].includes(i.id))); }
{ const m = { ...base(), text: "x" }; t("second reader: ok is read", C.parse('```json\n{"ok":true}\n```', m).ok === true); t("second reader: a problem is read", C.parse('{"ok":false,"problem":"The outcome and predictor are the wrong way round."}', m).ok === false);
  t("second reader: a figure it made up is not shown", C.parse('{"ok":false,"problem":"The coefficient should be 7.77, not what is stated."}', m) === null); t("second reader: chatter is ignored", C.parse("Looks good to me!", m) === null);
  const e = C.evidence({ ...m, text: "answer" }); t("second reader: no row of the table is sent", e.length <= 7000 && !W.wage.v.slice(0, 50).some(v => e.includes(String(v)))); }
if (need || wrong || T.includes(false)) process.exit(1);
