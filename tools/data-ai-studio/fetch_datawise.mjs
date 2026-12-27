// Fetches the 29 public CSV files of Datawise into a temporary folder and prints its path. Used by the tests.
import fs from "fs"; import os from "os"; import path from "path";
const M = JSON.parse(fs.readFileSync(new URL("../../docs/data/datawise-v1.json", import.meta.url))), dir = fs.mkdtempSync(path.join(os.tmpdir(), "datawise-"));
for (const e of M.episodes) { const r = await fetch(M.origin + M.base + e.dataset.path); if (!r.ok) throw new Error(`${e.dataset.path}: ${r.status}`); const f = path.join(dir, e.dataset.path); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
console.log(dir);
