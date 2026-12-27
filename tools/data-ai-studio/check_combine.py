"""The joins, appends and reshapes of docs/assets/combine.js against pandas: random tables with repeated keys, empty keys, keys that
are numbers in one file and text in the other, and composite keys. Needs pandas and node. python3 check_combine.py"""
import json, math, os, random, subprocess, sys, tempfile
import pandas as pd
R, HERE = random.Random(7), os.path.dirname(os.path.abspath(__file__)); cases = []
def clean(d): return [[None if (x is None or (isinstance(x, float) and math.isnan(x)) or x is pd.NA) else (float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else str(x)) for x in r] for r in d.astype(object).values.tolist()]
def raw(d): return dict(columns=list(d.columns), rows=clean(d), kinds=["num" if pd.api.types.is_numeric_dtype(d[c]) else "cat" for c in d.columns])
def srt(rows): return sorted(rows, key=lambda r: json.dumps(r))
for k in range(400):
    n, m, two = R.randint(1, 30), R.randint(1, 30), R.random() < .4; uni = R.random() < .5
    ids = lambda q, u: R.sample(range(60), q) if u else [R.choice([None, *range(8)]) if R.random() < .9 else None for _ in range(q)]
    a = pd.DataFrame(dict(id=pd.Series(ids(n, uni), dtype="float"), x=[round(R.random(), 3) for _ in range(n)], z=[R.randint(0, 5) for _ in range(n)]))
    b = pd.DataFrame(dict(id=pd.Series(ids(m, uni), dtype="float"), y=[R.randint(0, 99) for _ in range(m)], z=[R.randint(0, 5) for _ in range(m)]))
    on = ["id"]
    if two: a["yr"] = [R.choice([2019, 2020]) for _ in range(n)]; b["yr"] = [R.choice([2019, 2020]) for _ in range(m)]; on.append("yr")
    text = R.random() < .3; how = R.choice(["left", "right", "inner", "outer"])
    # pandas matches an empty key with an empty key; the studio must not. Empty keys are made unmatchable first
    A, B = a.copy(), b.copy(); A["id"] = [f"a{i}" if math.isnan(v) else str(int(v)) for i, v in enumerate(A.id)]; B["id"] = [f"b{i}" if math.isnan(v) else str(int(v)) for i, v in enumerate(B.id)]
    want = A.merge(B, on=on, how=how, suffixes=("", "_right")); want["id"] = [None if isinstance(v, str) and v[0] in "ab" else (v if text and how in ("right", "outer") else float(v)) for v in want.id]
    want = want[["id", "x", "z", *(["yr"] if two else []), "y", "z_right"]]
    rb = raw(b)
    if text: rb["kinds"][0] = "cat"; rb["rows"] = [[None if r[0] is None else str(int(r[0])), *r[1:]] for r in rb["rows"]]
    cases.append(dict(op="join", a=raw(a), b=rb, on=[[c, c] for c in on], how=how, want=srt(clean(want))))
for k in range(100):
    parts = [pd.DataFrame({c: [R.choice([None, round(R.random(), 2)]) for _ in range(R.randint(1, 9))] for c in []} or {}) for _ in range(0)]
    fs = []
    for j in range(R.randint(2, 4)):
        n = R.randint(1, 9); fs.append(pd.DataFrame({c: [R.choice([math.nan, R.randint(0, 9)]) for _ in range(n)] for c in R.sample(["a", "b", "c", "d"], R.randint(1, 4))}).astype(float))
    want = pd.concat(fs, ignore_index=True); cases.append(dict(op="append", list=[raw(f) for f in fs], names=list(want.columns), want=clean(want)))
for k in range(100):
    n = R.randint(1, 8); d = pd.DataFrame(dict(id=range(n), **{f"score_{y}": [R.choice([math.nan, R.randint(0, 50)]) for _ in range(n)] for y in (2019, 2020, 2021)})).astype(float)
    lo = d.melt(id_vars="id", var_name="year", value_name="score"); lo["year"] = lo.year.str[-4:].astype(float); cases.append(dict(op="long", a=raw(d), want=srt(clean(lo))))
    keep = lo.sample(frac=.8, random_state=k); w = keep.pivot(index="id", columns="year", values="score").reset_index(); w.columns = ["id", *[f"score_{int(c)}" for c in w.columns[1:]]]
    cases.append(dict(op="wide", a=raw(keep), names=list(w.columns), want=srt(clean(w))))
    g = pd.DataFrame(dict(g=[R.choice("pqr") for _ in range(20)], v=[R.choice([math.nan, R.randint(0, 9)]) for _ in range(20)])); fn = R.choice(["mean", "sum", "min", "max", "median"])
    e = g.groupby("g", as_index=False).v.agg(fn, **({"min_count": 1} if fn == "sum" else {})); e["n"] = g.groupby("g").size().values; cases.append(dict(op="group", fn=fn, a=raw(g), want=srt(clean(e))))
JS = """
import { createRequire } from "node:module"; import fs from "node:fs"; const C = createRequire(import.meta.url)(process.argv[2]), cases = JSON.parse(fs.readFileSync(process.argv[3]));
const T = (r, name) => ({ name, n: r.rows.length, cols: r.columns.map((n, j) => ({ name: n, kind: r.kinds[j], v: r.kinds[j] === "num" ? Float64Array.from(r.rows, x => (x[j] === null ? NaN : x[j])) : r.rows.map(x => x[j]) })) });
const rows = (t, names) => { const cs = names ? names.map(n => t.cols.find(c => c.name === n)) : t.cols; return Array.from({ length: t.n }, (_, i) => cs.map(c => { const v = c.v[i]; return v === null || (typeof v === "number" && Number.isNaN(v)) ? null : v; })); };
const srt = r => r.map(x => [JSON.stringify(x), x]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(x => x[1]), same = (g, w) => g.length === w.length && srt(g).every((r, i) => r.length === srtw[i].length && r.every((v, j) => (typeof v === "number" && typeof srtw[i][j] === "number" ? Math.abs(v - srtw[i][j]) < 1e-9 : v === srtw[i][j]))); let srtw, ok = 0, bad = 0;
for (const c of cases) { let r; if (c.op === "join") { const A = T(c.a, "left.csv"), B = T(c.b, "right.csv"), k = C.check(A, B, c.on); r = C.join(A, B, { on: c.on, how: c.how, anyway: true }); if (k.rows[c.how] !== r.table.n) { bad++; console.log("the check promised", k.rows[c.how], "rows, made", r.table.n); continue; } if (!!k.clash !== !!C.join(A, B, { on: c.on, how: c.how }).stop) { bad++; console.log("many-to-many not stopped"); continue; } }
  else if (c.op === "append") r = C.append(c.list.map((x, i) => T(x, i + ".csv"))); else if (c.op === "long") r = C.long(T(c.a, "a"), ["id"], ["score_2019", "score_2020", "score_2021"]); else if (c.op === "wide") r = C.wide(T(c.a, "a"), ["id"], "year", "score"); else r = C.group(T(c.a, "a"), ["g"], c.fn);
  srtw = srt(c.want); const g = rows(r.table, c.names); if (same(g, c.want)) ok++; else { bad++; if (bad < 4) console.log(c.op, c.how || "", JSON.stringify(srt(g).slice(0, 4)), "wanted", JSON.stringify(srtw.slice(0, 4))); } }
console.log(`${ok} right, ${bad} wrong`); process.exit(bad ? 1 : 0);
"""
with tempfile.TemporaryDirectory() as d:
    open(d + "/c.json", "w").write(json.dumps(cases)); open(d + "/c.mjs", "w").write(JS)
    sys.exit(subprocess.run(["node", d + "/c.mjs", os.path.abspath(HERE + "/../../docs/assets/combine.js"), d + "/c.json"]).returncode)
