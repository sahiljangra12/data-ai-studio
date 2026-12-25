// Node: questions about the file itself, read exactly (docs/assets/exact.js).   node tools/data-ai-studio/check_exact.mjs
import { createRequire } from "node:module"; import path from "node:path"; import { fileURLToPath } from "node:url";
const Exact = createRequire(import.meta.url)(path.join(path.dirname(fileURLToPath(import.meta.url)), "../../docs/assets/exact.js")); let bad = 0, n = 0;
const check = (name, ok, d = "") => { n++; if (!ok) { bad++; console.log("FAIL " + name + " | " + String(d).slice(0, 300)); } };
const col = (name, kind, v) => { const f = v.filter(x => x !== null && x !== ""); return { name, kind, v, p: { min: kind === "num" ? Math.min(...f) : f[0], max: kind === "num" ? Math.max(...f) : f[f.length - 1], n: f.length, miss: v.length - f.length } }; };
const t = { name: "wards.csv", n: 6, cols: [col("ward", "text", ["Ash", "Ash", "Birch", "Birch", "birch", "Cedar"]), col("stay_days", "num", [2, 4, 6, 8, null, 10]), col("stay_cost", "num", [10, 20, 30, 40, 50, 60]), col("pain", "num", [1, 1, 0, -99, 1, 0]), col("price", "text", ["$1", "£2", "3", "$4", "£5", "6"])] };
const say = q => { const r = Exact.read(q, t); return r && (r.text || r.rewrite || JSON.stringify(r.spec || r)) || ""; };
for (const [q, ...want] of [["how many rows have no missing values", "5"], ["what is stay_cost in row 3", "30"], ["what is the median and the max of stay_cost", "35", "60"], ["is anything odd in pain", "-99"], ["are there typos in ward", "birch", "Birch"], ["can stay_cost be used as a number", "Yes"], ["can price be used as a number", "Not as it is"]]) { const a = say(q); check(q, want.every(w => a.includes(w)), a || "nothing"); }
{ const a = say("average stay_price by ward"); check("a column that does not exist is said to be missing", /stay_price/.test(a) && /no |not /i.test(a), a); }
for (const q of ["hello", "what is a median?", "average stay_cost by ward", "regress stay_cost on stay_days"]) check("left to the other readers: " + q, !Exact.read(q, t), say(q));
console.log(`${n - bad}/${n} checks passed`); process.exit(bad ? 1 : 0);
