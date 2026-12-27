// Datawise Lab: all 29 lesson analyses against the results of Python (docs/data/datawise-v1.json), plus the methods of the research steps.
// node tools/data-ai-studio/check_datawise.mjs PATH-TO-stats-you-can-see   (without a path the data are read from the public website)
import fs from "fs"; import path from "path"; import crypto from "crypto"; import { createRequire } from "module";
const require = createRequire(import.meta.url), D = require("../../docs/assets/datawise-core.js"), M = JSON.parse(fs.readFileSync(new URL("../../docs/data/datawise-v1.json", import.meta.url))), dir = process.argv[2];
let ok = 0, bad = 0; const t = (c, n) => { c ? ok++ : (bad++, console.log("FAIL", n)); };
t(M.spec === "datawise-integration" && M.version.startsWith("1.") && M.episodes.length === 29, "manifest");
for (const e of M.episodes) {
  const b = dir ? fs.readFileSync(path.join(dir, e.dataset.path)) : Buffer.from(await (await fetch(M.origin + M.base + e.dataset.path)).arrayBuffer());
  t(crypto.createHash("sha256").update(b).digest("hex") === e.dataset.sha256, `${e.n} checksum`); const tb = D.parse(b.toString("utf8")); t(tb.n === e.dataset.rows && tb.dup === e.dataset.duplicates && tb.names.length === e.dataset.variables.length, `${e.n} rows, doubles, columns`);
  t(e.dataset.variables.every(v => tb.cols[v.name] && tb.cols[v.name].missing === v.missing), `${e.n} missing values`);
  const r = D.run(e.method.kind, tb, e.roles); e.expected.forEach((x, i) => { const tol = Math.max(x.tolerance * 1.5, 2e-4 * Math.max(1e-3, Math.abs(x.value)), 6e-9); t(Math.abs(r.v[i] - x.value) <= tol, `${e.n} ${x.label}: Python ${x.value}, here ${r.v[i]}`); });
  const s = JSON.stringify([r.out, r.simple, r.stat, r.sub, r.matter]); t(!/NaN|undefined|Infinity|null/.test(s), `${e.n} text ${s.match(/.{30}(NaN|undefined|Infinity|null).{20}/)}`);
  for (const [k, , lo, hi] of D.params[e.method.kind] || []) for (const v of [lo, hi]) { const q = D.run(e.method.kind, tb, e.roles, { [k]: v }); t(!/NaN|undefined|Infinity/.test(JSON.stringify([q.out, q.simple, q.stat, q.sub])), `${e.n} ${k}=${v}`); }
  // any pair of variables: a sensible method or a clear message
  for (const y of tb.names) for (const x of ["", ...tb.names.filter(n => n !== y)]) for (const [k] of D.advise(tb, y, x)) { if (k === "none") continue; try { const q = D.run(k, tb, k === "ols" || k === "logit" ? { y, xs: [x] } : k === "corr" ? { y, x2: x } : k === "cimean" ? { y } : { y, g: x }); t(!/NaN|undefined/.test(JSON.stringify([q.out, q.simple, q.stat, q.sub])), `${e.n} ${k} ${y}~${x}`); } catch (z) { t(/only|equal|cannot|too many|must|need|perfectly|related|least|empty/.test(z.message), `${e.n} ${k} ${y}~${x}: ${z.message}`); } }
}
console.log(`Datawise Lab: ${ok} right, ${bad} wrong`); process.exit(bad ? 1 : 0);
