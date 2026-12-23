// The numbers behind Explore and Models (docs/assets/discover.js) against statsmodels 0.15 and SciPy, on the sample sales table.
// Reference values: OLS revenue ~ units + C(category) + C(region) + C(channel) + C(customer_type), plain and HC3; Breusch-Pagan;
// Jarque-Bera; one-way ANOVA; Spearman.   node tools/data-ai-studio/check_discover.mjs
import { createRequire } from "node:module"; import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url), { Stats, use } = require("../../docs/assets/discover.js");
let bad = 0; const near = (name, a, b, tol = 1e-5) => { const ok = Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)); if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name} | ${a} vs ${b}`); };
const T = Stats.table("shop", Stats.parseCSV(readFileSync(new URL("../../docs/data/sample-shop-sales.csv", import.meta.url), "utf8"))), all = [...Array(T.n).keys()], X = ["units", "category", "region", "channel", "customer_type"];
const m = Stats.ols(T, "revenue", X, all, false), r = Stats.ols(T, "revenue", X, all, true), g = (f, l) => f.rows.find(x => x.label === l);
near("rows used", m.n, 3078); near("R squared", m.r2, 0.7684696270415605); near("F", m.F, 1017.9642161072045);
near("units", g(m, "units").b, 8.926860); near("units se", g(m, "units").se, 0.108001); near("Equipment", g(m, "category: Equipment").b, 39.509952); near("Equipment se", g(m, "category: Equipment").se, 0.667671); near("North p", g(m, "region: North").p, 0.2647496);
near("units HC3 se", g(r, "units").se, 0.558792); near("Equipment HC3 se", g(r, "category: Equipment").se, 1.195811); near("Store HC3 p", g(r, "channel: Store").p, 0.0001996327, 1e-7); near("Breusch-Pagan", m.bp, 897.9567160418502); near("Jarque-Bera", m.jb, 20660.8280078181);
near("ANOVA F", Stats.anova(T.by.revenue, T.by.category, all).F, 260.9301413108411); near("Spearman", Stats.corr(T.by.units, T.by.revenue, all, true).r, 0.6139541647383739);
const id = Stats.identity(T); near("revenue is units x unit_price", +(id && id.y === "revenue"), 1);
const s = use({ name: "s", n: 90000, cols: [{ name: "x", kind: "num", v: Float64Array.from({ length: 90000 }, (_, i) => i % 7 ? i : NaN), p: {} }, { name: "d", kind: "date", v: new Float64Array(90000).fill(Date.UTC(2026, 0, 5)), p: {} }] }); near("long tables are thinned", s.T.n, 30000); near("gaps become gaps, a seventh of them", s.T.by.x.miss / 30000, 1 / 7, 0.01); near("days become text", +(s.T.by.d.v[0] === "2026-01-05"), 1);
{ const o = use({ name: "o", n: 120000, cols: [{ name: "g", kind: "cat", v: Array.from({ length: 120000 }, (_, i) => "NESW"[i % 4]), p: {} }] }), v = o.T.by.g.v; for (const k of "NESW") near(`a repeating order keeps group ${k}`, v.filter(x => x === k).length / 30000, 0.25, 0.02); }
console.log(bad ? `${bad} failed` : "all agree"); process.exit(bad ? 1 : 0);
