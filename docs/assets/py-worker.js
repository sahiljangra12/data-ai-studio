/* Data AI Studio: the Python analysis engine, in a web worker so the page never freezes.

   Loads Pyodide (CPython compiled to WebAssembly) with pandas and numpy from ../vendor/pyodide, then engine.py. scipy,
   statsmodels and scikit-learn are fetched the first time some code imports them. The open table arrives from the page as
   column arrays and becomes the DataFrame `df`; the AI's code runs on it here, in the visitor's browser.

   No network while code runs: once the engine has started, fetch answers only for the engine's own package files, and the
   other ways out of a worker (XMLHttpRequest, WebSocket, nested workers and so on) are removed. Libraries that are not in
   ../vendor/pyodide are fetched before the code starts, and only then: from the full set of the same Pyodide release on
   jsDelivr (checked against the hashes in pyodide-lock.json) or from PyPI (pylibs.py). Those requests carry a library's
   name and nothing else. This is defence in depth for the visitor's data, not a formal sandbox.

   Messages in: { id, op: "boot" | "load" | "run" | "undo" | "bytes", ... }.  Out: { id, ok, ... } and { status } notes. */
import { loadPyodide } from "../vendor/pyodide/pyodide.mjs";
const BASE = new URL("../vendor/pyodide/", import.meta.url).href;
const SOURCES = ["https://cdn.jsdelivr.net/pyodide/", "https://pypi.org/", "https://files.pythonhosted.org/"];
let py = null, booting = null, cdn = "";
let fetching = 0, running = false;                                      // libraries may be downloaded while fetching > 0 and no code is running
const elsewhere = new Set();                                            // package files that are not kept on this site
const note = text => postMessage({ status: text });

function lockDown() {
  const real = self.fetch.bind(self);
  const quiet = init => ({ method: "GET", credentials: "omit", referrerPolicy: "no-referrer", ...(init && init.signal ? { signal: init.signal } : {}), ...(init && init.integrity ? { integrity: init.integrity } : {}) });
  const guarded = async (input, init) => {
    let u = ""; try { u = new URL(typeof Request === "function" && input instanceof Request ? input.url : String(input), self.location.href).href; } catch (e) { /* refused below */ }
    const open = fetching > 0 && !running;
    if (u.startsWith(BASE)) {
      const file = u.slice(BASE.length), away = open && cdn && /^[\w.+-]+\.(whl|zip|tar)$/.test(file);
      if (!away) return real(input, init);
      if (!elsewhere.has(file)) { try { const r = await real(u, { method: "HEAD" }); if (r.ok) return real(input, init); } catch (e) { /* not here */ } elsewhere.add(file); }
      return real(cdn + file, quiet(init));
    }
    if (open && SOURCES.some(s => u.startsWith(s))) return real(u, quiet(init));
    throw new TypeError("Not available: the analysis engine has no network access.");
  };
  Object.defineProperty(self, "fetch", { value: guarded, writable: false, configurable: false });
  for (const k of ["XMLHttpRequest", "WebSocket", "EventSource", "Worker", "SharedWorker", "BroadcastChannel", "WebTransport", "RTCPeerConnection", "RTCDataChannel", "importScripts"]) {
    try { Object.defineProperty(self, k, { value: undefined, writable: false, configurable: false }); } catch (e) { /* not present in this browser */ }
  }
}
function boot() {
  return booting || (booting = (async () => {
    note("Starting the Python engine");
    const source = await (await fetch(new URL("engine.py", import.meta.url), { cache: "no-cache" })).text();
    const stataSource = await (await fetch(new URL("stata.py", import.meta.url), { cache: "no-cache" })).text();   // Stata commands (the Code tab), run in the same namespace
    py = await loadPyodide({ indexURL: BASE, stdout() {}, stderr() {} });
    cdn = `https://cdn.jsdelivr.net/pyodide/v${py.version}/full/`;
    note("Loading pandas");
    await py.loadPackage(["numpy", "pandas"], { messageCallback() {}, errorCallback() {} });
    const methodSource = await (await fetch(new URL("methods.py", import.meta.url), { cache: "no-cache" })).text();   // instrumental variables, matching, cross-validation and the rest
    const moreSource = await (await fetch(new URL("methods2.py", import.meta.url), { cache: "no-cache" })).text();   // counts, survival, scales, time series and more, in the same module
    const libSource = await (await fetch(new URL("pylibs.py", import.meta.url), { cache: "no-cache" })).text();
    lockDown();
    py.runPython(source);
    const lock = {}; for (const [key, p] of Object.entries((await lockfile()).packages)) if (!/-tests$/.test(key)) { lock[key] = lock[key] || p.name; for (const i of p.imports || []) lock[i] = p.name; }
    py.globals.set("_lock_json", JSON.stringify(lock)); py.runPython("LOCK.update(json.loads(_lock_json))\ndel _lock_json");
    py.globals.set("_lib_src", libSource);
    py.runPython("import types as _t\n_libs = _t.ModuleType('pylibs')\nexec(compile(_lib_src, 'pylibs.py', 'exec'), _libs.__dict__)\ndel _lib_src, _t");
    py.globals.set("_methods_src", methodSource + "\n\n" + moreSource);
    py.runPython("import types as _t\n_methods = _t.ModuleType('methods')\nexec(compile(_methods_src, 'methods.py', 'exec'), _methods.__dict__)\nmethod_run = lambda s: _methods.run_json(NS['df'], s)\ndel _methods_src, _t");
    py.globals.set("_stata_src", stataSource);                          // in a module of its own, so its helpers never replace the engine's
    py.runPython("import types as _t\n_stata = _t.ModuleType('stata')\n_stata.__dict__.update(NS=NS, STATE=STATE, _finger=_finger, _tidy=_tidy, _finite=_finite)\nexec(compile(_stata_src, 'stata.py', 'exec'), _stata.__dict__)\nstata_run = _stata.stata_run\ndel _stata_src, _t");
    return true;
  })());
}
const fn = name => py.globals.get(name);
async function lockfile() { return (await fetch(BASE + "pyodide-lock.json")).json(); }
/* what the code imports, fetched before it runs: from this site, the same Pyodide release, or PyPI */
const LARGE = /^(scipy|statsmodels|scikit-learn|duckdb)$/;
async function libraries(code, free, pip) {
  const got = [], need = JSON.parse(fn("needs")(code, !!free, JSON.stringify(pip || [])));
  if (!need.packages.length && !need.pypi.length) return got;
  fetching++;
  try {
    if (need.packages.length) {
      const bad = [], show = need.packages.filter(p => free || LARGE.test(p)); if (show.length) note("Loading " + show.join(", "));
      const load = list => py.loadPackage(list, { messageCallback() {}, errorCallback: t => bad.push(String(t)) });
      try { await load(need.packages); } catch (e) { bad.push(String(e.message || e)); }
      if (bad.length) for (const p of need.packages) { bad.length = 0; try { await load([p]); } catch (e) { bad.push(String(e.message || e)); } if (bad.length) fn("failed")(p, `${p} could not be downloaded. Check the connection and run it again.`); }
      got.push(...need.packages);
    }
    if (need.pypi.length) {
      await py.loadPackage(["micropip", "setuptools", "packaging"], { messageCallback() {}, errorCallback() {} });
      const never = py.runPython("[k.lower().replace('_', '-') for k in NEVER]");
      for (const [i, name] of need.pypi.entries()) {
        note(`Getting ${name} from PyPI${need.pypi.length > 1 ? ` (${i + 1} of ${need.pypi.length})` : ""}`);
        let why = "it could not be downloaded; check the connection and run it again";
        try { why = await py.runPython("_libs.install")(name, never); } catch (e) { if (!/micropip/.test(String(e))) why = "its installation failed"; }
        if (why) fn("failed")(name.split(/[\[<>=!~; ]/)[0], `${name} cannot be used here: ${why}.`); else got.push(name);
      }
      const loose = py.runPython("import json as _j; _x = _j.dumps(_libs.LOOSE); _libs.LOOSE.clear(); _x"); for (const [n, asks, v] of JSON.parse(loose)) got.notes = (got.notes || []).concat(`${n} asks for ${asks}; here it runs with ${v}, so check its results`);
      never.destroy();
    }
  } finally { fetching--; }
  py.runPython("import importlib as _il; _il.invalidate_caches()");
  if (need.packages.includes("pyarrow")) fn("arrived")();
  return got;
}
function table() {                                                      // the DataFrame as transferable columns
  const cols = fn("export_table")().toJs({ create_proxies: false }), transfer = [];
  const out = cols.map(([name, kind, v]) => { if (ArrayBuffer.isView(v)) { const a = Float64Array.from(v); transfer.push(a.buffer); return { name, kind, v: a }; } return { name, kind, v: Array.from(v, x => (typeof x === "string" ? x : null)) }; });
  return { out, transfer };
}
const HANDLERS = {
  boot: async () => ({}),
  load: async m => ({ shape: fn("load")(m.names, m.kinds, m.cols, m.name).toJs() }),
  run: async m => {
    let code = m.code, pip = [];
    if (m.free) ({ code, pip } = JSON.parse(fn("script")(m.code)));
    const got = await libraries(code, m.free, pip);
    note("Running the analysis");
    const t0 = performance.now(); let r; running = true;
    try { r = JSON.parse(fn("run")(code, !!m.free)); } finally { running = false; }
    r.ms = Math.round(performance.now() - t0); if (got.length) r.libraries = got; if (got.notes) r.notes = got.notes;
    if (r.table_changed) { const t = table(); r.table = t.out; return { r, transfer: t.transfer }; }
    return { r };
  },
  stata: async m => {                                                     // Stata commands from the Code tab
    if (/\b(reg\w*|ivreg\w*|sts\w*|stcox|mixed|svy\w*|margins|lroc|xtreg|areg|logi\w*|prob\w*|pois\w*|anova|oneway|ttest|pwcorr|test|predict)\b|,\s*(d|de|det|deta|detai|detail)\b|chi2|normal\(|ttail|summ?\w*\s.*,\s*d/.test(m.code)) {
      note("Loading the statistics library"); await py.loadPackage(["scipy", "statsmodels"], { messageCallback() {}, errorCallback() {} });
    }
    note("Running");
    const r = JSON.parse(fn("stata_run")(m.code));
    if (r.table_changed) { const t = table(); r.table = t.out; return { r, transfer: t.transfer }; }
    return { r };
  },
  method: async m => {                                                    // methods.py: only the methods written there, never code from outside
    note("Loading the statistics library"); await py.loadPackage(["scipy", "statsmodels", ...(["cv", "kmeans", "tree", "odd"].includes(m.spec.method) ? ["scikit-learn"] : [])], { messageCallback() {}, errorCallback() {} });
    note("Running the analysis"); return { r: JSON.parse(fn("method_run")(JSON.stringify(m.spec))) };
  },
  stats: async () => { await py.loadPackage(["scipy", "statsmodels"], { messageCallback() {}, errorCallback() {} }); return {}; },   // fetched while the visitor reads, so the first model or test is quick
  undo: async () => { if (!fn("undo")()) return { r: null }; const t = table(); return { r: { table: t.out }, transfer: t.transfer }; },
  bytes: async m => { if (m.fmt === "parquet") { note("Loading the Parquet writer"); await py.loadPackage(["pyarrow"], { messageCallback() {}, errorCallback() {} }); } const b = fn("export_bytes")(m.fmt).toJs(); const u8 = Uint8Array.from(b); return { bytes: u8, transfer: [u8.buffer] }; },
};
onmessage = async e => {
  const m = e.data;
  try { await boot(); const { transfer, ...res } = await HANDLERS[m.op](m); postMessage({ id: m.id, ok: true, ...res }, transfer || []); }
  catch (err) { postMessage({ id: m.id, ok: false, error: String((err && err.message) || err).split("\n").slice(-3).join(" ").slice(0, 600) }); }
};
