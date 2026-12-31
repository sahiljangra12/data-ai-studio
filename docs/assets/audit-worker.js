/* The Python side of the audit's sandbox (audit-box.html). It starts Pyodide from files that the page handed over and answers one
   kind of request: an operation of ReplicAudit's contract (vendor/replicaudit/engine.zip, replicaudit.studio.call).
   It has no network: the box's policy forbids every request, and `fetch` below only knows the files it was given. */
const kept = new Map(); let py = null, call = null;
const base = u => String(u && u.url ? u.url : u).split(/[?#]/)[0].split("/").pop(), blob = (k, type) => URL.createObjectURL(new Blob([kept.get(k)], { type }));
const real = self.fetch.bind(self);
self.fetch = async (u, o) => { if (/^blob:/.test(String(u && u.url ? u.url : u))) return real(u, o); const k = base(u); if (!kept.has(k)) throw new TypeError(`${k} is not available: the sandbox has no network access.`); return new Response(kept.get(k), { headers: { "content-type": /\.wasm$/.test(k) ? "application/wasm" : "application/octet-stream" } }); };
const mkdir = p => { let at = ""; for (const s of p.split("/").filter(Boolean)) { at += "/" + s; try { py.FS.mkdir(at); } catch (e) { /* there already */ } } };
const OPS = {
  async boot(m) {
    for (const k in m.files) kept.set(k, m.files[k]);
    const { loadPyodide } = await import(blob("pyodide.mjs", "text/javascript")), make = (await import(blob("pyodide.asm.mjs", "text/javascript"))).default;
    py = await loadPyodide({ indexURL: "https://box.invalid/", createPyodideModule: make, lockFileContents: m.lock, packageBaseUrl: "https://box.invalid/", stdout() {}, stderr() {} });
    py.unpackArchive(kept.get("engine.zip"), "zip", { extractDir: "/engine" }); kept.delete("engine.zip"); mkdir("/job");
    py.runPython("import sys; sys.path.insert(0, '/engine'); import replicaudit.studio as _s"); call = py.globals.get("_s").call;
    return { python: py.runPython("import sys; sys.version.split()[0]"), pyodide: py.version };
  },
  async packages(m) {
    for (const k in m.files) kept.set(k, m.files[k]); const bad = [];
    if (m.names.length) await py.loadPackage(m.names, { messageCallback() {}, errorCallback: t => bad.push(String(t)) }); for (const k in m.files) kept.delete(k);
    return { bad, versions: JSON.parse(py.runPython("import json, importlib.metadata as _m; json.dumps({d.metadata['Name']: d.version for d in _m.distributions() if d.metadata['Name']})")) };
  },
  async put(m) { for (const k in m.files) { const p = `${m.root || "/job"}/${k}`; mkdir(p.slice(0, p.lastIndexOf("/"))); py.FS.writeFile(p, new Uint8Array(m.files[k])); } return {}; },
  async get(m) { const out = {}; for (const k of m.paths) { try { out[k] = py.FS.readFile(`/job/${k}`).slice().buffer; } catch (e) { /* not written */ } } return { files: out, transfer: Object.values(out) }; },
  async call(m) { return { text: call(m.op, m.arg) }; }
};
onmessage = async e => { const m = e.data; try { const { transfer, ...r } = await OPS[m.do](m); postMessage({ id: m.id, ok: true, r }, transfer || []); } catch (x) { postMessage({ id: m.id, ok: false, error: String((x && x.message) || x).split("\n").slice(-4).join(" ").slice(0, 600) }); } };
