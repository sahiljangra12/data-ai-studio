/* Handy: what makes the studio quick to live with, on a phone and at a desk (handy.css holds the sizes).

   1. Your place     each project remembers its question in progress, its view, how far it was read, and the table's sorting,
                     filters, widths and position; kept in this browser only while saving is on, and gone with the project
   2. The panel      between 901 and 1179 pixels the open navigation lies over the work, so the two panels keep their room
   3. Files          several files read one after another are listed with their real state; a file dropped on an open table is
                     asked about, never swapped in
   4. Search         what suits the work in hand comes first
   Nothing here answers a question or sends anything. Needs lab.js, canvas.js, grid.js, files.js. */
const Handy = (() => {
  if (!Lab.on) return {};
  const root = Lab.root, S = () => FileChat.S, q = $("#fc-q"), KEY = "studio-place-v1", saving = () => $("#keep-history").checked;

  /* ---------- 1. the place in each project ---------- */
  /* drafts are held in memory for the visit; the rest of it is written only when projects are saved at all */
  let all = saving() ? Lab.read(KEY, {}) : {}, here = "home", tm = 0, busy = false;
  const id = () => (S().kind ? Lab.active() || "" : "home"), thread = $("#fc-thread");
  function note() {
    if (busy) return; const k = id(); if (!k || k !== here) return; const v = { draft: q.value };
    if (k !== "home") { const g = Grid.save && Lab.table() ? Grid.save() : (all[k] || {}).grid; Object.assign(v, { view: Canvas.cur(), side: root.dataset.view === "explore" ? "work" : "chat", read: thread.scrollHeight - thread.clientHeight - thread.scrollTop < 60 ? null : Math.round(thread.scrollTop), grid: g || undefined }); }
    all[k] = v; clearTimeout(tm); tm = setTimeout(write, 500);
  }
  function write() { clearTimeout(tm); if (!saving()) { try { localStorage.removeItem(KEY); } catch (e) { /* nothing kept */ } return; } const live = new Set(["home", Lab.active(), ...Chats.list().map(c => c.id)]), out = {}; Object.keys(all).filter(k => live.has(k)).slice(-40).forEach(k => { out[k] = all[k]; }); Lab.write(KEY, out); }
  function arrive() {      // another project, or the home screen: its own draft comes with it. Words typed before a first file was added go along with that file
    const k = id(); if (k === here || S().kind && !k) return; const from = here; here = k; if (from === "home" && !all[k] && q.value) { all[k] = { draft: q.value }; if (all.home) all.home.draft = ""; return; } const v = all[k] || {}; if (q.value !== (v.draft || "")) { q.value = v.draft || ""; busy = true; q.dispatchEvent(new Event("input", { bubbles: true })); busy = false; }
  }
  const box = () => note();
  q.addEventListener("input", box); thread.addEventListener("scroll", () => { clearTimeout(tm); tm = setTimeout(note, 250); }, { passive: true }); document.addEventListener("studio:place", note);
  document.addEventListener("studio:start", e => { const k = id(); note(); if (e.detail.restoring && all[k] && all[k].grid) Grid.keep(all[k].grid); arrive(); });
  document.addEventListener("studio:restored", () => { const v = all[id()] || {}, small = Lab.small(); here = id(); if (!v.view) return; setTimeout(() => {
    if (id() !== here) return; if (v.side === "work" || !small) { if (root.classList.contains("cv-open") || small) Canvas.open(v.view); } if (typeof v.read === "number" && v.read > 0) thread.scrollTop = v.read; }, 120); });
  document.addEventListener("studio:turn", () => { if (all[here]) { all[here].draft = q.value; all[here].read = null; } note(); });
  new MutationObserver(() => { arrive(); clearTimeout(tm); tm = setTimeout(note, 250); }).observe(root, { attributes: true, attributeFilter: ["data-view", "class"] });
  addEventListener("pagehide", () => { note(); write(); }); $("#keep-history").addEventListener("change", write); document.addEventListener("studio:chats", () => { clearTimeout(tm); tm = setTimeout(write, 800); });
  $("#side-new").addEventListener("click", () => note(), true);

  /* ---------- 2. the panel over the work ---------- */
  const mid = matchMedia("(min-width: 901px) and (max-width: 1179px)"), side = v => { try { if (v === undefined) return localStorage.getItem("studio-side"); if (v) localStorage.setItem("studio-side", v); } catch (e) { return null; } },
    fold = () => { if (root.classList.contains("ns-on")) $("#side-open").click(); };
  let kept = side(); const tuck = () => { fold(); side(kept); };      // folded for want of room, not by choice: what was chosen for a wide window is kept
  mid.addEventListener("change", () => { if (mid.matches) { kept = side(); tuck(); } else if (innerWidth >= 1180 && kept === "on" && root.classList.contains("ns-off")) $("#side-open").click(); }); if (mid.matches && root.classList.contains("ns-on")) { const l = [$("#side"), $(".pane")]; l.forEach(x => { x.style.transition = "none"; }); tuck(); void l[0].offsetWidth; l.forEach(x => { x.style.transition = ""; }); }
  document.addEventListener("pointerdown", e => { if (mid.matches && root.classList.contains("ns-on") && !e.target.closest("#side,#lab-bar,dialog,.lb-pop")) fold(); }, true);
  $("#side").addEventListener("click", e => { if (mid.matches && e.target.closest(".lb-nav button:not(.lb-twig,.lb-others),.lb-tree button:not(.lb-every),.lb-new,.ns-go")) setTimeout(fold, 0); });
  addEventListener("keydown", e => { if (e.key === "Escape" && mid.matches && root.classList.contains("ns-on") && !document.querySelector("dialog[open],.lb-pop")) fold(); });

  /* ---------- 3. files being read ---------- */
  let list = [], panel = null; const SAY = { wait: "Waiting", read: "Reading", ok: "Ready", bad: "Not read" };
  function files() {
    if (!list.length) { if (panel) panel.remove(); panel = null; return; } if (!panel) { panel = el("section"); panel.id = "lab-files"; panel.setAttribute("aria-label", "Files being added"); document.body.append(panel); }
    const done = list.every(f => f.s === "ok" || f.s === "bad"), bad = list.filter(f => f.s === "bad").length, h = el("header"), n = list.filter(f => f.s === "ok").length; h.append(el("b", "", done ? (bad ? `${n} of ${list.length} files ready` : `${list.length} files ready`) : `Reading ${Math.min(list.length, n + bad + 1)} of ${list.length}`), Lab.icb("Close this list", "x", () => { list = []; files(); })); h.setAttribute("role", "status");
    const ul = el("ul"); list.forEach(f => { const li = el("li", f.s), t = el("span"); t.append(el("b", "", f.file.name), el("small", "", [(f.file.name.split(".").pop() || "").toUpperCase(), size(f.file.size), f.s === "bad" && f.why ? f.why : SAY[f.s]].filter(Boolean).join(" · "))); li.append(t); if (f.s === "bad") li.append(Lab.btn("Try again", "", () => { list = list.filter(x => x !== f); files(); again(f.file); }, "bare"), Lab.icb(`Remove ${f.file.name} from this list`, "x", () => { list = list.filter(x => x !== f); files(); })); ul.append(li); }); panel.replaceChildren(h, ul);
    if (done && !bad) setTimeout(() => { if (list.length && list.every(f => f.s === "ok")) { list = []; files(); } }, 3500);
  }
  const again = f => (Lab.table() ? FileChat.addFiles([f]) : Lab.openFile(f));
  document.addEventListener("studio:reading", e => { const { file, state, why, all } = e.detail; if (all) { list = all.map(f => ({ file: f, s: "wait" })); } else { const x = list.find(y => y.file === file); if (!x) { if (state !== "bad") return; list.push({ file, s: state, why }); } else { x.s = state; x.why = why; } } files(); });
  addEventListener("drop", e => {
    const f = e.dataTransfer && [...e.dataTransfer.files]; if (!f || !f.length || !Lab.table() || f.some(x => FileChat.isImage(x) || /\.(py|ipynb|r|do|ado|sps)$/i.test(x.name || ""))) return; e.preventDefault(); e.stopImmediatePropagation(); $("#drop").classList.remove("over");
    const d = el("div"), row = el("div", "row"), n = f.length === 1 ? f[0].name : `${f.length} files`; let close; d.append(el("p", "", `Add ${n} to ${Lab.current()}, or start another project with ${f.length === 1 ? "it" : "them"}? This project stays as it is either way.`), row); row.append(Lab.btn("Open as a new project", "", () => { close(); document.dispatchEvent(new CustomEvent("studio:open-files", { detail: { files: f, add: false } })); }), Lab.btn("Add to this project", "", () => { close(); document.dispatchEvent(new CustomEvent("studio:open-files", { detail: { files: f, add: true } })); }, "main")); close = Lab.sheet("Where should this go?", d);
  }, true);

  /* ---------- 4. search: first what suits the work in hand ---------- */
  Lab.first = () => {
    const v = x => () => Canvas.open(x), out = []; if (Lab.page() || !Lab.has()) return S().kind ? [] : [["Open a file", "Start", "file", () => Lab.pick()], ["Open a link", "Start", "link", () => Lab.link()], ["Try sample data", "Start", "spark", () => Lab.sample()]];
    const act = (t, i, f) => out.push([t, "Now", i, f]); if (S().kind === "document") { act("Supporting passages", "book", v("passages")); act("Read the full text", "file", v("text")); act("Summarise this document", "chat", () => Canvas.ask("Summarise this document")); return out; }
    const m = Canvas.answers().filter(a => a.t.model).pop(); if (m && ["results", "build", "compare", "verify", "executed"].includes(Canvas.cur())) { act("Compare models", "model", v("compare")); act("Checks of this model", "shield", v("verify")); act("Command that ran", "code", v("executed")); act("Write it up in the report", "reports", v("report")); }
    act("See the rows", "table", v("table")); act("Check data quality", "warn", v("quality")); act("Run a full analysis", "run", () => Canvas.ask("Run a full analysis")); act("Export", "save", () => Lab.openExport($("#lab-bar .lb-exp"))); return out;
  };
  Lab.sources.push(() => [["Reset the layout", "Window", "undo", Lab.resetLayout], [root.dataset.theme === "dark" ? "Day mode" : "Night mode", "Appearance", "theme", () => Lab.theme(root.dataset.theme === "dark" ? "light" : "dark")], ...(Lab.has() && !Lab.small() ? [["Conversation and workspace", "Window", "split", () => Lab.layout("split")], ["Conversation only", "Window", "chat", () => Lab.layout("chat")], ["Workspace only", "Window", "canvas", () => Lab.layout("work")]] : []), ["Paste a table", "Start", "paste", () => $("#paste-btn").click()]]);
  if (typeof Methods !== "undefined") Lab.sources.push(() => (Lab.table() ? Object.entries(Methods.NAMES).map(([k, n]) => [n, "Method", "analyses", () => { Canvas.cur && Lab.go(null); if (!root.classList.contains("paired")) FileChat.view("chat"); q.value = `Run ${n} on `; q.dispatchEvent(new Event("input", { bubbles: true })); q.focus(); }]) : []));
  Lab.sources.push(() => (typeof Files !== "undefined" && Lab.table() ? Files.list().map((f, i) => [f.name, i === Files.at() ? "File in use" : "File in this project", "table", () => (i === Files.at() ? Canvas.open("table") : FileChat.ask(`Use ${f.name}`))]) : []));

  /* an address such as #/projects opens that page on arrival too, not only on Back and Forward */
  if (/^#\/\w+$/.test(location.hash) && !root.dataset.page) dispatchEvent(new PopStateEvent("popstate"));

  if (window.Studio) window.Studio.done(); else root.classList.add("ready");
  return { place: () => all, note };
})();
