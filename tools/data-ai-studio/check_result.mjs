/* Result (docs/assets/result.js) and how the planner uses it, under Node. The laws are checked on random values (fixed seed).
   node tools/data-ai-studio/check_result.mjs */
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const need = createRequire(import.meta.url), R = need("../../docs/assets/result.js"), P = need("../../docs/assets/planner.js");
let n = 0, bad = 0; const check = async (name, f) => { n++; try { await f(); console.log("ok    " + name); } catch (e) { bad++; console.log(`FAIL  ${name}\n      ${e.message}`); } };
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, int = k => Math.floor(rnd() * k);
const value = () => [int(1e6) - 5e5, rnd(), "", "a" + int(99), null, undefined, NaN, [int(9)], { x: int(9) }, false, 0][int(11)];
const any = () => (rnd() < 0.6 ? R.ok(value()) : R.err("c" + int(5), "why " + int(99)));
const step = () => { const k = int(3); return v => (k === 0 ? R.err("stop", "stopped here") : R.ok(k === 1 ? [v] : String(v))); };
const many = f => () => { for (let i = 0; i < 2000; i++) f(); };

await check("map with nothing to do changes nothing", many(() => { const r = any(); assert.deepEqual(R.map(r, x => x), r); }));
await check("mapping twice is mapping once with both", many(() => { const r = any(), f = x => [x], g = x => ({ x }); assert.deepEqual(R.map(R.map(r, f), g), R.map(r, x => g(f(x)))); }));
await check("ok then a step is just the step", many(() => { const v = value(), f = step(); assert.deepEqual(R.then(R.ok(v), f), f(v)); }));
await check("then ok changes nothing", many(() => { const r = any(); assert.deepEqual(R.then(r, R.ok), r); }));
await check("steps can be grouped either way", many(() => { const r = any(), f = step(), g = step(); assert.deepEqual(R.then(R.then(r, f), g), R.then(r, x => R.then(f(x), g))); }));
await check("after a failure no later step runs", () => { let ran = 0; const e = R.err("a", "b"); assert.equal(R.then(e, () => { ran++; return R.ok(1); }), e); assert.equal(R.map(e, () => ran++), e); assert.equal(ran, 0); });
await check("all: every value, or the first failure; split loses none", many(() => { const l = Array.from({ length: int(6) }, any), f = l.find(r => !r.ok), a = R.all(l), s = R.split(l); if (f) assert.equal(a, f); else assert.deepEqual(a.value, l.map(r => r.value)); assert.equal(s.good.length + s.bad.length, l.length); }));
await check("a Result cannot be changed", () => { "use strict"; assert.throws(() => { R.ok(1).value = 2; }, TypeError); assert.throws(() => { R.err("a", "b").why = "c"; }, TypeError); });
await check("a sentence thrown on purpose is shown; a program fault is not", async () => {
  assert.equal((await R.run(() => { throw new Error("The file is empty."); })).why, "The file is empty.");
  const f = await R.run(async () => undefined.x); assert.equal(f.code, "fault"); assert.doesNotMatch(f.why, /undefined|propert/); assert.ok(f.more instanceof TypeError);
  assert.equal((await R.run(() => undefined)).code, "fault"); assert.equal((await R.run(() => { throw null; })).ok, false); });

/* the planner: jobs with every kind of ending */
const plan = async (ends, stopAt = Infinity) => { const marks = [], jobs = ends.map((_, i) => ({ kind: "ask", text: "job " + i })); let k = 0, end = null; const warn = console.warn; console.warn = () => {};
  try { const r = await P.run("q", jobs, { stopped: () => k >= stopAt, checklist: () => ({ set: (i, s, why) => { marks[i] = [s, why]; } }), do: async () => ends[k++](), finish: x => { end = x; } }); return { ...r, marks, end }; } finally { console.warn = warn; } };
const E = { good: () => R.ok({ text: "Total 5", files: [{ name: "a" }], links: [["l"]] }), care: () => R.ok({ care: "look" }), says: () => R.ok({ text: "There is no column called x." }), err: () => R.err("no-table", "No table."), boom: () => { throw new Error("Broken."); }, fault: () => null.x, nothing: () => undefined };
await check("planner: whatever the jobs do, each has one Result and one mark, and none stops the others", async () => {
  const K = Object.keys(E); for (let t = 0; t < 500; t++) { const pick = Array.from({ length: 2 + int(6) }, () => K[int(K.length)]), r = await plan(pick.map(x => E[x])); assert.ok(r.end); assert.equal(r.done.length, pick.length); assert.ok(r.done.every(R.is));
    pick.forEach((x, i) => { assert.equal(r.done[i].ok, x === "good" || x === "care", x); assert.equal(r.marks[i][0], { good: "done", care: "care" }[x] || "bad"); }); assert.equal(r.files.length, pick.filter(x => x === "good").length); } });
await check("planner: an answer that says it could not answer is a failure, with its reason", async () => { const r = await plan([E.says, E.good]); assert.equal(r.done[0].code, "no-answer"); assert.match(r.done[0].why, /no column called x/); });
await check("planner: Stop leaves the finished work and marks the rest", async () => { const r = await plan([E.good, E.good, E.good], 1); assert.deepEqual(r.done.map(x => x.ok), [true, false, false]); assert.ok(r.done.slice(1).every(x => x.code === "stopped")); assert.equal(r.files.length, 1); });
await check("planner: a job that breaks because of Stop is reported as stopped", async () => { const r = await plan([E.boom, E.good], 1); assert.equal(r.done[0].code, "stopped"); });

/* the record of a plan that has run */
await check("plan record: each step has its tool, outcome and table sizes; it is frozen, and matches what really changed", async () => {
  const tab = (rows, cols) => ({ n: rows, cols: Array(cols).fill(0) }); for (let t = 0; t < 300; t++) {
    let T = tab(100, 5); const first = T, want = [], jobs = Array.from({ length: 2 + int(5) }, (_, i) => ({ kind: "ask", text: "job " + i }));
    const { plan } = await P.run("q", jobs, { stopped: () => false, table: () => T, checklist: () => ({ set() {} }), finish() {}, do: async () => { const k = int(3); want.push(k === 0); if (k === 0) T = tab(int(100), 1 + int(5)); return k === 1 ? R.err("x", "No.") : R.ok({ via: "builtin" }); } });
    assert.deepEqual(plan.steps.map(x => x.changed), want); assert.equal(plan.changed, want.includes(true)); assert.equal(plan.changed, T !== first); assert.deepEqual(plan.steps.at(-1).after, { rows: T.n, cols: T.cols.length });
    for (let i = 1; i < plan.steps.length; i++) assert.deepEqual(plan.steps[i].before, plan.steps[i - 1].after);
    assert.deepEqual(plan.jobs, jobs); assert.throws(() => { "use strict"; plan.jobs[0].text = "x"; }, TypeError); assert.throws(() => { plan.steps.push(1); }, TypeError); } });
await check("plan record: a stopped plan still lists every step", async () => { const r = await plan([E.good, E.good, E.good], 1); assert.deepEqual(r.plan.steps.map(x => x.ok), [true, false, false]); assert.match(P.effect(r.plan.steps[2]), /^Not done: Stopped/); });
console.log(`${n - bad} of ${n} passed`); process.exit(bad ? 1 : 0);
