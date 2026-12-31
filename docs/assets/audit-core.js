/* Research audit: the work behind the page (audit-ui.js). Loaded by audit.js on first use.

   Who does what. The rules are ReplicAudit's (vendor/replicaudit, built from its repository, never edited here): what a printed number
   allows, which model a number belongs to, the finding, the report. This file moves files, starts sandboxes and keeps the audit.
   No AI takes part: no language model reads a number or decides a finding.

   Where code runs. Every script runs in a sandbox of its own (audit-box.html for Python and Stata commands, audit-box-r.html for R): an
   iframe with an origin of its own, so the browser itself keeps it from the studio's storage and pages, and a policy that allows no
   request. A box gets copies of the package's files, serves one stage and is removed. The findings are made in another box that never
   runs a script. A box's answers are text; what ran and how is recorded here, not taken from the box.

   What is kept. Audits are saved in this browser (IndexedDB "studio-audits"), apart from other projects, only while the studio's own
   "Save chats and files" is on. Nothing is sent. The only requests are for the studio's own files, and, after a press that says so, for
   packages (jsDelivr, R package repository), a GitHub repository or a DOI record (Crossref). */
const AuditCore = (() => {
  const { LIMITS, FLAGS } = Audit, enc = new TextEncoder(), dec = new TextDecoder(), V = "vendor/pyodide/", E = "vendor/replicaudit/";
  const TEXT = /\.(txt|log|csv|tsv|tex|md|html|out|smcl|json|rout)$/i, SHIPPED = /\.(log|smcl|out|rout|lst)$/i, ext = p => (/\.([a-z0-9]+)$/i.exec(p) || [, ""])[1].toLowerCase(), uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const fresh = (u, o) => fetch(u, { cache: "no-cache", ...o }), must = async r => { if (!r.ok) throw new Error(`A file of the studio could not be loaded (${r.status}). Check the connection and try again.`); return r; };
  const stopped = () => Object.assign(new Error("The audit was stopped."), { stopped: true });
  const hex = async b => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join("");

  /* ---------- a sandbox ---------- */
  const boxes = new Set();
  class Box {
    constructor(page) { this.page = page; this.n = 0; this.wait = new Map(); this.dead = null; this.names = new Set(); boxes.add(this); }
    async open() {
      const f = this.frame = document.createElement("iframe"); f.setAttribute("sandbox", "allow-scripts"); f.setAttribute("aria-hidden", "true"); f.tabIndex = -1; f.title = "Sandbox"; f.style.cssText = "position:absolute;width:0;height:0;border:0;visibility:hidden"; f.referrerPolicy = "no-referrer";
      const up = new Promise((ok, no) => { this.hello = ok; this.late = setTimeout(() => no(new Error("The sandbox did not start in this browser.")), 30000); });
      this.on = e => { if (e.source !== f.contentWindow) return; const m = e.data; if (!m || typeof m !== "object") return; if (m.hello) { clearTimeout(this.late); if (e.origin !== "null") return this.close("The sandbox did not get an origin of its own, so nothing was run."); return this.hello(); } if (m.dead) return this.close("The sandbox stopped. The code may have used more memory than a browser allows."); const w = this.wait.get(m.id); if (!w) return; this.wait.delete(m.id); m.ok === true ? w.ok(m.r) : w.no(new Error(String(m.error || "The sandbox failed.").slice(0, 600))); };
      addEventListener("message", this.on); f.src = this.page; document.body.append(f); await up; return this;
    }
    send(what, o = {}, files) { if (this.dead) return Promise.reject(this.dead); return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no }); this.frame.contentWindow.postMessage({ ...o, id, do: what, ...(files ? { files } : {}) }, "*", files ? Object.values(files).filter(x => x instanceof ArrayBuffer) : []); }); }
    close(why) { if (this.dead) return; this.dead = why && why.message ? why : why ? new Error(why) : stopped(); clearTimeout(this.late); removeEventListener("message", this.on); if (this.frame) this.frame.remove(); this.wait.forEach(w => w.no(this.dead)); this.wait.clear(); boxes.delete(this); }
  }

  /* ---------- the software that goes into a box ---------- */
  let lockText = null, lock = null; const norm = n => n.toLowerCase().replace(/[-_.]+/g, "-");
  async function lockfile() { if (!lock) { lockText = await (await must(await fresh(V + "pyodide-lock.json"))).text(); lock = JSON.parse(lockText); } return lock; }
  async function closure(names) { const L = await lockfile(), out = new Map(), miss = [], by = {}; for (const [k, p] of Object.entries(L.packages)) if (!/-tests$/.test(k)) { by[norm(k)] = k; for (const i of p.imports || []) by["i:" + i] = by["i:" + i] || k; } const add = n => { const k = by["i:" + n] || by[norm(n)]; if (!k) return miss.push(n); if (out.has(k)) return; out.set(k, L.packages[k]); (L.packages[k].depends || []).forEach(d => { const q = by[norm(d)]; if (q && !out.has(q)) add(d); }); }; names.forEach(add); return { list: [...out.values()], miss }; }
  /* a package file: from this site, or with leave from the same release on jsDelivr. Its SHA-256 has to be the one in the lock file */
  async function wheel(p, away) {
    let b = null; try { const r = await fetch(V + p.file_name); if (r.ok) b = await r.arrayBuffer(); } catch (e) { /* tried below */ }
    if (!b && away) { const v = lock.info.version; try { const r = await fetch(`https://cdn.jsdelivr.net/pyodide/v${v}/full/${p.file_name}`, { credentials: "omit", referrerPolicy: "no-referrer" }); if (r.ok) b = await r.arrayBuffer(); } catch (e) { /* not reachable */ } }
    if (!b) return null; if (p.sha256 && await hex(b) !== p.sha256) throw new Error(`${p.name} was not loaded: the file is not the one this release lists.`); return b;
  }
  async function python(names = [], away) {
    await lockfile(); const box = await new Box("assets/audit-box.html").open(), files = {}, start = await (await must(await fresh("assets/audit-worker.js"))).text();
    await Promise.all(["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip"].map(async n => { files[n] = await (await must(await fetch(V + n))).arrayBuffer(); })); files["engine.zip"] = await engineZip();
    box.frame.contentWindow.postMessage({ start }, "*"); box.version = await box.send("boot", { lock: lockText }, files); box.versions = {}; if (names.length) await add(box, names, away); return box;
  }
  async function add(box, names, away) {
    const { list, miss } = await closure(names), files = {}, use = [], gone = [...miss];
    await Promise.all(list.filter(p => !box.names.has(p.name)).map(async p => { const b = await wheel(p, away); if (b) { files[p.file_name] = b; use.push(p.name); } else gone.push(p.name); }));
    if (use.length) { const r = await box.send("packages", { names: use }, files); if (r.bad.length) throw new Error(`The sandbox could not load ${use.slice(0, 4).join(", ")}: ${r.bad.slice(0, 2).join(" ").slice(0, 240)}`); use.forEach(n => box.names.add(n)); box.versions = r.versions; } return gone;
  }
  /* which imports are not on this site: asked about before anything is fetched */
  async function lacking(names) { const { list, miss } = await closure(names), out = []; for (const p of list) { try { const r = await fetch(V + p.file_name, { method: "HEAD" }); if (!r.ok) out.push(p.name); } catch (e) { out.push(p.name); } } return { fetchable: out, unknown: miss }; }

  let bundle = null; const engineZip = async () => { const b = await about(), z = await (await must(await fresh(E + "engine.zip"))).arrayBuffer(); if (await hex(z) !== b.files["engine.zip"]) throw new Error("The verification engine is not the file this version lists, so it was not used."); return z; };
  async function about() { if (!bundle) { const b = await (await must(await fresh(E + "bundle.json"))).json(); if (!/^1\./.test(b.contract)) throw new Error(`This studio works with contract 1 of the verification engine, and found ${b.contract}.`); bundle = b; } return bundle; }

  /* ---------- the box that makes the findings. It is given text and data, and never runs a script ---------- */
  let judge = null; const NEEDS = { columns: ["pandas"], refit: ["pandas", "scipy", "statsmodels"], variance: ["pandas", "scipy", "statsmodels"], spec_of: ["pandas"], script: ["pandas"] };
  async function engine() { if (!judge || (await judge).dead) { judge = python().then(b => { b.held = null; return b; }); judge.catch(() => { judge = null; }); } return judge; }
  let line = Promise.resolve();
  const op = (name, arg = {}, job, made) => { const go = async () => { const b = await engine(); let need = NEEDS[name] || []; if (name === "consistency" && arg.claims.some(c => c.df)) need = ["scipy"]; if (/\.parquet$/i.test(arg.data || "")) need = [...need, "pyarrow"]; if (need.length) await add(b, need); if (job) await hold(b, job); if (made) await b.send("put", { root: "/made" }, { [made[0]]: made[1].slice(0) }); return unwrap(await b.send("call", { op: name, arg: JSON.stringify(arg) })); }, p = line.then(go, go); line = p.catch(() => {}); return p; };
  function unwrap(r) { const x = JSON.parse(r.text); if (!x.ok) throw new Error(x.error); return x.r; }
  /* the files of one audit at a time: a new audit gets a new box, so nothing of the last one is left in it */
  async function hold(b, job) { const key = job.id + ":" + job.rev; if (b.held === key) return; if (b.held && b.held.split(":")[0] !== job.id) throw Object.assign(new Error("another audit"), { swap: true }); await b.send("put", {}, copies(job.bytes)); b.held = key; }
  const copies = m => Object.fromEntries([...m].map(([k, v]) => [k, v.slice(0)]));
  async function ask(name, arg, job, made) { try { return await op(name, arg, job, made); } catch (e) { if (!e.swap) throw e; await anew(); return op(name, arg, job, made); } }
  async function anew() { const b = judge && await judge.catch(() => null); if (b) b.close(); judge = null; }

  /* ---------- files ---------- */
  const safe = p => String(p).replace(/\\/g, "/").split("/").filter(s => s && s !== "." && s !== "..").join("/").replace(/^[A-Za-z]:/, "") || "file";
  function blank(project) { return { id: "a" + uid(), project: project || null, title: "", question: "", paper: null, created: Date.now(), updated: Date.now(), state: "setup", settings: { minutes: LIMITS.minutes, packages: false }, bytes: new Map(), made: new Map(), files: [], plan: null, claims: [], stages: [], notes: [], consistency: null, rev: 0 }; }
  async function put(job, list) {                                            // [{ path, data: ArrayBuffer }]
    let total = [...job.bytes.values()].reduce((a, b) => a + b.byteLength, 0);
    for (const { path, data } of list) {
      let p = safe(path); if (data.byteLength > LIMITS.fileMB * 1e6) throw new Error(`${p} is larger than ${LIMITS.fileMB} MB, the most this browser is asked to hold.`); total += data.byteLength; if (total > LIMITS.packageMB * 1e6) throw new Error(`These files are larger than ${LIMITS.packageMB} MB together.`); if (job.bytes.size > LIMITS.files) throw new Error(`An audit holds at most ${LIMITS.files} files.`);
      if (/\.zip$/i.test(p)) { const inside = await unzip(data); job.notes.push(...inside.notes); await put(job, inside.files); total = [...job.bytes.values()].reduce((a, b) => a + b.byteLength, 0); continue; }
      if (job.bytes.has(p) && await hex(job.bytes.get(p)) !== await hex(data)) { const m = /^(.*?)(\.[^./]+)?$/.exec(p); let k = 2; while (job.bytes.has(`${m[1]}_${k}${m[2] || ""}`)) k++; job.notes.push(`Two different files are called ${p}. The second is kept as ${m[1]}_${k}${m[2] || ""}.`); p = `${m[1]}_${k}${m[2] || ""}`; } job.bytes.set(p, data);
    }
    job.rev++; job.changed = true;
  }
  async function unzip(data) { const b = await python(); try { await b.send("put", {}, { "in.zip": data.slice(0) }); const { notes } = unwrap(await b.send("call", { op: "unpack", arg: JSON.stringify({ zip: "/job/in.zip", root: "/job/out" }) })), inv = unwrap(await b.send("call", { op: "inventory", arg: JSON.stringify({ root: "/job/out" }) })), got = (await b.send("get", { paths: inv.files.map(f => "out/" + f.path) })).files; return { notes, files: Object.entries(got).map(([k, v]) => ({ path: k.slice(4), data: v })) }; } finally { b.close(); } }
  async function drop(job, path) { job.bytes.delete(path); job.rev++; job.changed = true; await anew(); await inspect(job); }
  async function inspect(job) { const r = await ask("inventory", {}, job); job.files = r.files; job.plan = r.plan; job.changed = false; return r; }
  /* the open project's own files: the original that is saved with it, further tables, and documents kept beside it */
  async function ofProject(job) {
    const S = FileChat.S, list = [], src = S.chat && S.chat.source && S.chat.source.blob, name = (src && src.name) || (S.chat && S.chat.name), have = new Set();
    if (src) { list.push({ path: name, data: await src.arrayBuffer() }); have.add(name); }
    for (const t of typeof Files !== "undefined" ? Files.tables() : T ? [{ name: T.name, t: T }] : []) if (!have.has(t.name)) { const n = t.name.replace(/\.[a-z0-9]{1,5}$/i, "") + ".csv"; list.push({ path: n, data: csvOf(t.t) }); have.add(t.name); job.notes.push(`${n} was written from the table in the project, so its values are the ones shown there.`); }
    for (const d of typeof Files !== "undefined" ? Files.docs() : []) if (d.file && !have.has(d.name)) { list.push({ path: d.name, data: await d.file.arrayBuffer() }); have.add(d.name); }
    return list;
  }
  function csvOf(t) { const q = v => (v === null || v === undefined || Number.isNaN(v) ? "" : /[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v)), out = [t.cols.map(c => q(c.name)).join(",")]; for (let i = 0; i < t.n; i++) out.push(t.cols.map(c => q(c.kind === "date" && typeof c.v[i] === "number" && !Number.isNaN(c.v[i]) ? dateText(c.v[i]) : c.v[i])).join(",")); return enc.encode(out.join("\n") + "\n").buffer; }
  /* spreadsheets and other data formats are read by the studio's own reader and put beside the original as a table */
  async function readable(job, path) { const at = path + ".csv"; if (job.bytes.has(at)) return at; const t = await tableOf(new File([job.bytes.get(path)], path.split("/").pop())); job.bytes.set(at, csvOf(t)); job.rev++; job.notes.push(`${at} was read from ${path} by the studio${t.sheets && t.sheets.length > 1 ? ", first sheet" : ""}.`); return at; }

  async function github(url) {                                               // after a press: GitHub sees the request, nothing else goes out
    const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([^/?#]+))?\/?(?:[?#].*)?$/i.exec(url.trim()); if (!m) throw new Error("Paste the address of a public repository, such as https://github.com/name/repository."); const api = async p => { const r = await fetch(`https://api.github.com/repos/${m[1]}/${m[2]}${p}`, { credentials: "omit", referrerPolicy: "no-referrer" }); if (r.status === 404) throw new Error("GitHub has no public repository at that address."); if (!r.ok) throw new Error(`GitHub did not answer (${r.status}). Try again later, or download the repository as a zip and add that.`); return r.json(); };
    const ref = m[3] || (await api("")).default_branch, sha = (await api(`/commits/${encodeURIComponent(ref)}`)).sha, tree = (await api(`/git/trees/${sha}?recursive=1`)).tree.filter(f => f.type === "blob" && !/(^|\/)(\.git|node_modules|\.github)\//.test(f.path)); if (tree.reduce((a, f) => a + f.size, 0) > 150e6 || tree.length > 800) throw new Error("This repository is too large to fetch file by file. Download it as a zip and add that.");
    const out = [], work = tree.slice(); await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = work.shift());) { const r = await fetch(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${sha}/${f.path.split("/").map(encodeURIComponent).join("/")}`, { credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error(`${f.path} could not be fetched.`); out.push({ path: f.path, data: await r.arrayBuffer() }); } })); return { files: out, note: `Fetched from github.com/${m[1]}/${m[2]} at commit ${sha}.` };
  }
  async function doi(text) { const m = /\b(10\.\d{4,9}\/[^\s"<>]+)/.exec(text); if (!m) throw new Error("That does not hold a DOI, which looks like 10.1000/xyz123."); const id = m[1].replace(/[.,;)]+$/, ""), r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(id)}`, { credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error(r.status === 404 ? "Crossref has no record of this DOI." : "Crossref did not answer. Try again later."); const w = (await r.json()).message; return { doi: id, title: String([].concat(w.title || [])[0] || "").replace(/<[^>]+>/g, "").slice(0, 300), journal: [].concat(w["container-title"] || [])[0] || "", year: w.issued && w.issued["date-parts"] && w.issued["date-parts"][0][0] || null, authors: (w.author || []).slice(0, 12).map(a => [a.given, a.family].filter(Boolean).join(" ")) }; }

  /* ---------- the reported numbers ---------- */
  let reader = null;
  const pdfTools = () => reader || (reader = (async () => { const lib = await import(new URL("vendor/pdf.min.mjs", document.baseURI).href); lib.GlobalWorkerOptions.workerSrc = new URL("assets/pdf-worker.mjs", document.baseURI).href; window.pdfjsLib = { getDocument: o => lib.getDocument({ ...o, isEvalSupported: false }) }; await new Promise((ok, no) => { const s = document.createElement("script"); s.src = E + "estimates.js?v=" + bundle.source_sha256.slice(0, 8); s.onload = ok; s.onerror = () => no(new Error("The table reader could not be loaded.")); document.head.append(s); }); return lib; })().catch(e => { reader = null; throw e; }));
  async function fromPdf(path, data, say) {
    await about(); const lib = await pdfTools(), doc = await lib.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false }).promise, found = await RAEstimates.fromArrayBuffer(data.slice(0), { source: path, maxPages: LIMITS.pdfPages }); let words = 0; const n = Math.min(doc.numPages, LIMITS.pdfPages), bare = [];
    for (let i = 1; i <= n; i++) { const t = await (await doc.getPage(i)).getTextContent(), k = t.items.reduce((a, x) => a + (x.str.match(/\w+/g) || []).length, 0); words += k; if (k < 15) bare.push(i); }
    if (bare.length && bare.length <= 30 && typeof OCR !== "undefined") {     // pages that are pictures: read on this device, and each number has to be confirmed
      const pages = []; for (const i of bare) { say(`Page ${i} is a picture. Reading it on this device.`); const g = await doc.getPage(i), v = g.getViewport({ scale: 2.5 }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; await g.render({ canvasContext: c.getContext("2d"), viewport: v }).promise; const r = await OCR.read(c, null, "", "eng"); pages.push({ page: i, items: r.words.map(w => ({ str: w.text.replace(/^([-+\u2212\u2013]?\d*\.\d+)[^\d\s()\[\]]+$/, "$1"), x: w.x0 / 2.5, y: (c.height - w.y1) / 2.5, w: (w.x1 - w.x0) / 2.5, h: (w.y1 - w.y0) / 2.5, conf: w.conf })) }); }
      const got = RAEstimates.fromItems(pages, { source: path }); got.forEach(x => { x.warnings.unshift("text recognition read this from a picture and can miss rows, so count them on the page; signs after a number, such as stars or %, were not read"); x.stars = ""; x.ocr = true; }); found.push(...got);
    }
    return { found, pages: doc.numPages, read: n, pictures: bare.length };
  }
  async function extract(job, say = () => {}) {
    const all = [], notes = []; for (const f of job.files) { const e = ext(f.path); if (e === "pdf") { say(`Reading the tables of ${f.path}.`); try { const r = await fromPdf(f.path, job.bytes.get(f.path), say); all.push(...r.found); if (r.pages > r.read) notes.push(`${f.path}: only the first ${r.read} of ${r.pages} pages were read.`); if (r.pictures) notes.push(`${f.path}: ${r.pictures} ${r.pictures === 1 ? "page has" : "pages have"} no text layer.`); } catch (x) { notes.push(`${f.path} could not be read: ${x.message}`); } } }
    const other = job.files.filter(f => /^(docx|html?|tex|md)$/.test(ext(f.path)) && !/^readme/i.test(f.path.split("/").pop())).map(f => f.path); if (other.length) { const r = await ask("tables", { paths: other }, job); all.push(...r.found); r.unread.forEach(([f, w]) => notes.push(`${f} could not be read: ${w}`)); }
    const ids = new Set(job.claims.map(c => [c.source, c.table, c.panel, c.column, c.variable, c.b, c.se].join("|"))), { claims } = await ask("claims", { rows: all }); let k = 0; for (const c of claims) { const key = [c.source, c.table, c.panel, c.column, c.variable, c.b, c.se].join("|"); if (ids.has(key)) continue; let id = c.id, n = 2; while (job.claims.some(x => x.id === id)) id = `${c.id}_${n++}`; c.id = id; c.use = true; job.claims.push(c); k++; } notes.forEach(n => { if (!job.notes.includes(n)) job.notes.push(n); }); return k;
  }
  async function typed(job, row) { const { claims: [c] } = await ask("claims", { rows: [row] }); let id = c.id, n = 2; while (job.claims.some(x => x.id === id)) id = `${c.id}_${n++}`; c.id = id; c.use = true; job.claims.push(c); return c; }
  async function edit(job, c, change) { const keep = Object.fromEntries(Object.entries(c).filter(([k]) => !["compare", "original_run", "refit", "status", "status_label", "review", "automated", "diagnostics", "robustness", "assumptions", "unknown", "readable"].includes(k))), { claims: [n] } = await ask("claims", { rows: [{ ...keep, ...change }] }), i = job.claims.indexOf(c); n.id = c.id; n.use = c.use; for (const k of ["compare", "original_run", "refit", "status", "status_label", "review", "automated", "diagnostics", "robustness", "assumptions"]) if (c[k] !== undefined) n[k] = c[k]; job.claims[i] = n; return n; }

  /* ---------- running a package ---------- */
  const running = new Map();
  const view = job => ({ ...Object.fromEntries(["id", "project", "title", "question", "paper", "settings", "files", "plan", "stages", "consistency", "environment", "started", "finished", "state", "fingerprint", "stale"].map(k => [k, job[k]])), claims: job.claims.filter(c => c.use !== false) });
  /* what the findings rest on. Another file, number, setting or version makes them out of date, and they say so */
  async function prints(job) { return ask("fingerprint", { files: job.files.map(f => ({ path: f.path, sha256: f.sha256 })), claims: job.claims.filter(c => c.use !== false), settings: { packages: job.settings.packages, specs: Object.fromEntries(job.claims.filter(c => c.refit).map(c => [c.id, c.refit.spec])) }, environment: { python: (job.environment || {}).python, r: (job.environment || {}).r, stata_module: (job.environment || {}).stata_module } }); }
  async function stale(job) { if (!job.fingerprint) return job.stale = null; const now = await prints(job), out = [], was = job.fingerprint; if (now.inputs !== was.inputs) out.push("a file, a setting or the engine changed"); const c = Object.keys(now.claims).filter(k => was.claims[k] !== undefined && now.claims[k] !== was.claims[k]), add = Object.keys(now.claims).filter(k => was.claims[k] === undefined); if (now.inputs === was.inputs && c.length) out.push(`reported numbers changed: ${c.slice(0, 8).join(", ")}`); if (add.length) out.push(`added after the run: ${add.slice(0, 8).join(", ")}`); job.staleIds = now.inputs !== was.inputs ? Object.keys(now.claims) : [...c, ...add]; job.stale = out.length ? out : null; return job.stale; }

  async function run(job, tell = () => {}) {
    if (running.has(job.id)) return running.get(job.id).done; if (!FLAGS.PRIVATE_EXECUTION) throw new Error("Running code is switched off in this version of the studio.");
    const ctl = { box: null, off: false, stop() { this.off = true; if (this.box) this.box.close(); } }, done = work().finally(() => running.delete(job.id)); running.set(job.id, { ctl, done }); return done;
    async function work() {
      const step = (text, k, n) => { if (ctl.off) throw stopped(); job.progress = { text, k, n }; tell(job); }, resume = job.state === "interrupted" && job.stages.length && !job.changed, t0 = performance.now();
      try {
        if (job.changed || !job.files.length) { step("Looking at the files", 0, 1); await inspect(job); } if (!resume) { job.stages = []; job.made = new Map(); job.started = new Date().toISOString(); job.seconds = 0; } job.finished = null; job.state = "running"; await keep(job);
        const plan = job.plan.stages, total = plan.length + 3; step("Checking the paper's numbers against each other", 0, total); const mine = job.claims.filter(c => c.use !== false); job.consistency = (await ask("consistency", { claims: mine })).findings;
        const env = job.environment = { ...(job.environment || {}), engine: (await about()).engine, browser: navigator.userAgent.slice(0, 160) };
        for (let i = job.stages.length; i < plan.length; i++) {
          const say = t => step(t, i + 1, total); say(`${plan[i].language}: getting ready`); const s = await stage(job, plan[i], say, ctl, env);
          if ((s.randomness || {}).unseeded && s.execution !== "G" && !s.run_status) { say(`${plan[i].language}: random numbers without a seed, so running it a second time`); const b = await stage(job, plan[i], say, ctl, env, true); s.again = b.run_status ? null : b.texts; }
          job.stages.push(s); await keep(job);
        }
        step("Comparing with the reported numbers", total - 1, total); const ship = {}; for (const [p, b] of job.bytes) if (SHIPPED.test(p) && b.byteLength < 5e6) ship[p] = dec.decode(b);
        const r = await ask("judge", { claims: mine, stages: job.stages, shipped: ship, no_run: plan.length ? null : { status: "insufficient", reason: "The package holds no script that can be run here." } });
        if (ctl.off) throw stopped(); const by = new Map(r.claims.map(c => [c.id, c])); job.claims = job.claims.map(c => (by.has(c.id) ? { ...by.get(c.id), use: true } : c)); job.names = r.names; job.read = r.read; job.state = "done"; job.finished = new Date().toISOString(); job.fingerprint = await prints(job); job.stale = null; job.staleIds = [];
      } catch (e) { job.state = e.stopped || ctl.off ? "cancelled" : "failed"; job.error = job.state === "failed" ? String(e.message || e) : null; }
      job.seconds = Math.round((job.seconds || 0) + (performance.now() - t0) / 1000); job.progress = null; await keep(job); tell(job); return job;
    }
  }
  /* one run of scripts in one language, in a box of its own */
  async function stage(job, plan, say, ctl, env, second) {
    const L = plan.language, G = L === "Stata", limit = Math.min(LIMITS.minutesMax, Math.max(1, job.settings.minutes || LIMITS.minutes)) * 60000, all = new Map([...job.bytes, ...job.made]), base = { language: L, scripts: plan.scripts, execution: G ? "G" : "B", ran: [], texts: {}, changes: [], outputs: [], inputs_changed: [], run_status: null, reason: null, packages: {} }, away = FLAGS.PACKAGE_DOWNLOADS && !!job.settings.packages;
    let timer = null, late = false; const clock = () => { timer = setTimeout(() => { late = true; if (ctl.box) ctl.box.close("The time limit was reached."); }, limit); }, status = (k, why) => { if (!base.run_status) { base.run_status = k; base.reason = why; } };
    const merge = r => { base.ran.push(...r.ran); Object.assign(base.texts, r.texts); for (const k of ["changes", "outputs", "inputs_changed", "not_run_lines"]) if (r[k]) base[k] = [...(base[k] || []), ...r[k].filter(x => !(base[k] || []).some(y => JSON.stringify(y) === JSON.stringify(x)))]; if (r.run_status) status(r.run_status, r.reason); };
    try {
      if (L === "R") {
        const names = job.plan.packages.R, box = ctl.box = await new Box("assets/audit-box-r.html" + (away ? "?packages=1" : "")).open(); say("R: starting (about 25 MB the first time)"); env.r = (await box.send("boot", { loader: RKit.LOADER })).r; const prep = await ask("prepare_r", { scripts: plan.scripts }, job); base.changes = prep.changes; base.randomness = prep.randomness;
        if (names.length) { say(away ? `R: getting ${names.slice(0, 6).join(", ")}` : "R: looking for packages"); const p = await box.send("packages", { names, fetch: away }); base.packages = Object.fromEntries(names.filter(n => p.versions[n]).map(n => [n, p.versions[n]])); base.missing = p.bad; }
        await box.send("put", {}, copies(all)); const before = new Map((await box.send("list")).files.map(([f, n, t]) => [f, n + ":" + t])), ran = []; clock();
        for (const [i, s] of plan.scripts.entries()) { say(`R: running ${s}${plan.scripts.length > 1 ? ` (${i + 1} of ${plan.scripts.length})` : ""}`); if (late) break; try { ran.push({ script: s, ...(await box.send("run", prep.scripts[s])) }); } catch (e) { if (ctl.off) throw stopped(); ran.push({ script: s, out: "", err: late ? "" : String(e.message), exit: late ? "timeout" : 1, seconds: 0 }); break; } }
        const written = {}, over = []; if (!box.dead) { const now = (await box.send("list")).files.filter(([f, n, t]) => before.get(f) !== n + ":" + t && n <= LIMITS.fileMB * 1e6), got = now.length ? (await box.send("get", { paths: now.map(x => x[0]) })).files : {}; for (const k in got) { if (before.has(k)) over.push(k); if (!second) job.made.set(k, got[k]); if (TEXT.test(k) && got[k].byteLength < 5e6) written[k] = dec.decode(got[k]); } }
        merge(await ask("collect_r", { ran, written, inputs_changed: over })); if (late) { base.run_status = "execution_failed"; base.reason = "The code was stopped at the time limit."; }
      } else {
        const want = G ? ["pandas", "scipy", "statsmodels"] : job.plan.packages.Python, away2 = away, extra = [...new Set([...want, "numpy", ...(G && [...all.keys()].some(k => /\.xlsx?$/i.test(k)) ? ["openpyxl"] : [])])]; say(`${L}: loading ${want.slice(0, 5).join(", ") || "Python"}`); const box = ctl.box = await python([], false); if (ctl.off) throw stopped(); base.missing = await add(box, extra, away2); env.python = box.version.python; base.packages = Object.fromEntries(Object.entries(box.versions).filter(([k]) => [...box.names].some(n => norm(n) === norm(k)))); env.packages = { ...(env.packages || {}), ...base.packages };
        if (G) { const src = await (await must(await fresh("assets/stata.py"))).arrayBuffer(); env.stata_module = (await hex(src)).slice(0, 16); await box.send("put", { root: "/lib" }, { "stata.py": src }); } await box.send("put", {}, copies(all)); clock();
        for (const [i, s] of plan.scripts.entries()) {
          say(`${G ? "Stata commands" : L}: running ${s}${plan.scripts.length > 1 ? ` (${i + 1} of ${plan.scripts.length})` : ""}`); let r; try { r = unwrap(await box.send("call", { op: G ? "run_stata" : "run_python", arg: JSON.stringify({ scripts: [s], ...(G ? { module: "/lib/stata.py" } : {}) }) })); } catch (e) { if (ctl.off) throw stopped(); base.ran.push({ script: s, exit: late ? "timeout" : 1, seconds: late ? limit / 1000 : 0 }); status("execution_failed", late ? `The code was stopped at the time limit of ${plural(limit / 60000, "minute")} (script ${s}).` : `${e.message} (script ${s})`); break; }
          base.randomness = base.randomness && base.randomness.unseeded ? base.randomness : r.randomness; merge(r); const w = (r.written || []).filter(f => !/__pycache__|\.pyc$/.test(f)); if (w.length && !second) { const got = (await box.send("get", { paths: w })).files; for (const k in got) if (got[k].byteLength <= LIMITS.fileMB * 1e6) job.made.set(k, got[k]); }
        }
        const gone = (base.missing || []).filter(n => want.includes(n)); if (gone.length && base.run_status === "missing_dependency") base.reason += ` Not available here: ${gone.join(", ")}.`;
      }
    } catch (e) { if (ctl.off || e.stopped && !late) throw stopped(); status("execution_failed", late ? "The code was stopped at the time limit." : String(e.message || e)); }
    finally { clearTimeout(timer); if (ctl.box) ctl.box.close(); ctl.box = null; }
    for (const s of plan.scripts) if (!base.ran.some(r => r.script === s)) base.ran.push({ script: s, exit: "skipped (not reached)", seconds: 0 }); base.status = base.ran.every(r => r.exit === 0) ? "ran" : "ran with errors"; return base;
  }
  const cancel = id => { const r = running.get(id); if (r) r.ctl.stop(); };

  /* ---------- one estimate at a time ---------- */
  const data = job => [...job.bytes.keys(), ...job.made.keys()].filter((k, i, a) => /\.(csv|tsv|dta|parquet|xlsx?|sav)$/i.test(k) && a.indexOf(k) === i);
  /* a file the code made lies apart from the package, so the inventory never takes it for one of the authors' files */
  async function place(job, path) { if (job.made.has(path)) return { arg: { data: path, root: "/made" }, made: [path, job.made.get(path)] }; return { arg: { data: /\.(xlsx?|sav)$/i.test(path) ? await readable(job, path) : path } }; }
  async function columns(job, path) { const p = await place(job, path); return ask("columns", p.arg, job, p.made); }
  async function refit(job, c, path, spec, o = {}) { const p = await place(job, path), r = await ask("refit", { claim: c, ...p.arg, spec, robustness: !!o.robustness, design: o.design }, job, p.made); if (r.claim) { const i = job.claims.findIndex(x => x.id === c.id), n = { ...r.claim, use: true, diagnostics: r.diagnostics, assumptions: r.assumptions, ...(r.robustness ? { robustness: r.robustness } : {}) }; if (i >= 0) job.claims[i] = n; else job.claims.push(n); r.claim = n; job.fingerprint = await prints(job); job.finished = job.finished || new Date().toISOString(); if (job.state === "setup") job.state = "done"; await keep(job); } return r; }
  async function decide(job, c, o) { const { claim } = await ask("choose", { claim: c, ...o }); claim.use = true; job.claims[job.claims.findIndex(x => x.id === c.id)] = claim; await keep(job); return claim; }
  async function report(job, format, options = {}) { const r = await ask("report", { job: view(job), format, options: { root: "/job", ...options } }, job); return r.base64 ? Uint8Array.from(atob(r.base64), x => x.charCodeAt(0)) : r.text !== undefined ? r.text : r; }

  /* ---------- keeping audits, in this browser ---------- */
  let db = null; const mayKeep = () => { const k = document.querySelector("#keep-history"); return !k || k.checked; }, opened = () => db || (db = new Promise((ok, no) => { const r = indexedDB.open("studio-audits", 1); r.onupgradeneeded = () => r.result.createObjectStore("audits", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); }; })), tx = async (mode, f) => { const d = await opened(); return new Promise((ok, no) => { const t = d.transaction("audits", mode), r = f(t.objectStore("audits")); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const open = new Map(); let owner = {};
  async function keep(job) {
    job.updated = Date.now(); open.set(job.id, job); if (!mayKeep()) { job.saved = false; return; } const size = [...job.bytes.values(), ...job.made.values()].reduce((a, b) => a + b.byteLength, 0), { progress, saved, ...rest } = job; let whole = size <= LIMITS.keepMB * 1e6;
    const rec = { ...rest, size, whole, bytes: whole ? [...job.bytes] : [], made: whole ? [...job.made] : [] }; try { await tx("readwrite", s => s.put(rec)); job.saved = whole ? true : "partly"; } catch (e) { job.saved = false; } if (job.project) { const m = Lab.read("studio-audit-of", {}); m[job.project] = job.id; Lab.write("studio-audit-of", m); } document.dispatchEvent(new Event("studio:audits"));
  }
  async function get(id) { if (open.has(id)) return open.get(id); const r = await tx("readonly", s => s.get(id)).catch(() => null); if (!r) return null; const job = { ...r, bytes: new Map(r.bytes), made: new Map(r.made), saved: r.whole ? true : "partly", rev: (r.rev || 0) + 1 }; if (job.state === "running") { job.state = "interrupted"; } if (!r.whole) job.filesGone = true; open.set(id, job); return job; }
  async function list() { const l = (await tx("readonly", s => s.getAll()).catch(() => [])) || [], m = new Map(l.map(r => [r.id, { id: r.id, title: r.title, project: r.project, state: r.state === "running" && !running.has(r.id) ? "interrupted" : r.state, updated: r.updated, size: r.size || 0, seconds: r.seconds || 0, claims: (r.claims || []).filter(c => c.use !== false).map(c => c.status) }])); open.forEach(j => { if (!m.has(j.id)) m.set(j.id, { id: j.id, title: j.title, project: j.project, state: j.state, updated: j.updated, size: 0, seconds: j.seconds || 0, claims: j.claims.filter(c => c.use !== false).map(c => c.status), unsaved: true }); }); return [...m.values()].sort((a, b) => b.updated - a.updated); }
  async function remove(id) { cancel(id); const j = open.get(id); open.delete(id); if (judge) { const b = await judge.catch(() => null); if (b && b.held && b.held.startsWith(id + ":")) await anew(); } await tx("readwrite", s => s.delete(id)); const m = Lab.read("studio-audit-of", {}); for (const k in m) if (m[k] === id) delete m[k]; Lab.write("studio-audit-of", m); document.dispatchEvent(new Event("studio:audits")); return j; }
  async function prune() { const days = +Lab.read("studio-audit-days", 0); const l = await list(); for (const a of l) if (days && a.updated < Date.now() - days * 864e5) await remove(a.id); for (const a of (await list()).slice(LIMITS.audits)) await remove(a.id); }
  document.addEventListener("studio:removed", async e => { for (const a of await list()) if (a.project === e.detail.id) await remove(a.id); });      // a deleted project takes its audits with it
  addEventListener("pagehide", () => boxes.forEach(b => b.close()));
  prune().catch(() => {});
  return { about, blank, put, drop, inspect, ofProject, extract, typed, edit, run, cancel, running: id => running.has(id), github, doi, ask, view, stale, refit, columns, data, decide, report, lacking, keep, get, list, remove, prune, mayKeep, prints };
})();
