const test = require("node:test"), assert = require("node:assert"), G = require("./assets/cloud-guard.js");
const N = 300, day = i => Date.UTC(2025, 0, 1 + i);
const col = (name, kind, f) => { const v = Array.from({ length: N }, (_, i) => f(i)); return { name, kind, v, p: { unique: new Set(v).size, n: N } }; };
const T = { n: N, cols: [col("date", "date", day), col("full name", "text", i => "Person Q" + i), col("email", "text", i => `p${i}@x.org`), col("region", "cat", i => ["East", "West"][i % 2]), col("units", "num", i => i % 9), col("revenue", "num", i => 100.37 + i * 3.11)] };
const iso = i => new Date(day(i)).toISOString().slice(0, 10), row = i => T.cols.map(c => (c.kind === "date" ? iso(i) : c.v[i]));
test("grouped SQL goes through whole", () => { const r = G.sql(T, { columns: ["region", "n", "avg"], rows: [["East", 150, 565.1], ["West", 150, 568.2]], total: 2 }); assert.equal(r.rows.length, 2); assert.ok(!r.kept_on_device); });
test("raw rows are held, renamed or not", () => { const r = G.sql(T, { columns: ["a", "b", "c", "d", "e", "f"], rows: [row(5), row(77)], total: 2 }); assert.equal(r.rows.length, 0); assert.match(r.kept_on_device, /2 rows/); });
test("names and emails are hidden in grouped rows", () => { const s = JSON.stringify(G.sql(T, { columns: ["who", "total"], rows: [["Person Q5", 115.92], ["p7@x.org", 3]], total: 2 })); assert.ok(!/Person Q5|p7@/.test(s)); });
test("printed head() is held, printed summary is not", () => {
  const head = [3, 4, 5].map(i => `${i}  ${row(i).join("  ")}`).join("\n"), r = G.python(T, { ok: true, stdout: head + "\ntotal revenue 169594.05", result: "region\nEast    565.10\nWest    568.21" });
  assert.equal(r.stdout, "total revenue 169594.05"); assert.match(r.result, /East\s+565\.10/); });
test("records as dicts are held", () => { const r = G.python(T, { ok: true, result: [Object.fromEntries(T.cols.map((c, j) => [c.name, row(9)[j]]))] }); assert.deepEqual(r.result, []); });
test("numbers and errors survive", () => { assert.equal(G.python(T, { ok: true, result: 42.5 }).result, 42.5); assert.match(G.python(T, { ok: false, error: "KeyError: 'nosuch'. The columns of df are: date, region" }).error, /KeyError/); });
test("fast on a large table", () => { const n = 400000, big = { n, cols: Array.from({ length: 12 }, (_, j) => ({ name: "c" + j, kind: "num", v: Float64Array.from({ length: n }, (_, i) => i * (j + 1) + 0.5), p: { unique: n } })) }, t = Date.now(); G.sql(big, { columns: ["a"], rows: [[1234.5]], total: 1 }); assert.ok(Date.now() - t < 3000, String(Date.now() - t)); });
