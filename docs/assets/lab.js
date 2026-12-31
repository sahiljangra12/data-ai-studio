/* Sahil Lab Scientific Glass: the shell around the studio (lab.css). Navigation, toolbar, menus, search, saving state,
   phone and tablet navigation, and what a project is called.

   A project is a saved chat (history.js): its file, its conversation and its results. Names, archive marks, groups, pins
   and report drafts are kept beside it in this browser under their own keys, so a project saved by an earlier version opens
   as it is and one saved here opens in an earlier version.
   Nothing in this file answers a question or computes a number, and it makes no network request.
   Needs core.js, chat.js (FileChat), history.js (Chats), profile.js. Sets Lab. grid.js, canvas.js, papers.js and pages.js use it. */
const Lab = window.Lab = (() => {
  const root = document.documentElement, on = root.classList.contains("lab"), META = "studio-projects-meta-v1";
  const read = (k, or) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? or : v; } catch (e) { return or; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const metaAll = () => read(META, {}), meta = id => metaAll()[id] || {};
  function setMeta(id, change) { if (!id) return; const all = metaAll(); all[id] = { ...(all[id] || {}), ...change }; for (const k in all[id]) if (all[id][k] === null || all[id][k] === undefined || all[id][k] === "") delete all[id][k]; if (!Object.keys(all[id]).length) delete all[id]; write(META, all); document.dispatchEvent(new Event("studio:meta")); }
  if (!on) { const b = $("#to-lab"); if (b) { b.hidden = false; b.onclick = () => { try { localStorage.removeItem("studio-shell"); } catch (e) { /* nothing kept */ } location.reload(); }; } return { on: false, meta }; }

  /* ---------- small parts ---------- */
  const P = { link: "M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1", image: "M4.500 5.500h15v13h-15zM4.500 15.500l4-4 4 4 2.500-2.500 4.500 4.500M15 9.500h.01", spark: "M5 19V9M10 19V5M15 19v-7M20 19v-4", split: "M4.500 5.500h15v13h-15zM11 5.500v13", left: "M4.500 5.500h15v13h-15zM15.500 5.500v13", back: "M14.500 6l-6 6 6 6", home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z", projects: "M3.500 7a1.500 1.500 0 0 1 1.500-1.500h4l2 2.500h8a1.500 1.500 0 0 1 1.500 1.500V17a1.500 1.500 0 0 1-1.500 1.500H5A1.500 1.500 0 0 1 3.500 17z", data: "M5 6.500C5 5 8 4 12 4s7 1 7 2.500S16 9 12 9 5 8 5 6.500zM5 6.500v11C5 19 8 20 12 20s7-1 7-2.500v-11M5 12c0 1.500 3 2.500 7 2.500s7-1 7-2.500", explore: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.500 8.500l-2 5-5 2 2-5z", analyses: "M4 20V4M4 20h16M7.500 15.500l3.500-4 3 2.500 5-6.500", reports: "M7 3.500h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20zM14 3.500V8h4M9.500 12.500h6M9.500 16h4", history: "M12 7.500V12l3 2M4 12a8 8 0 1 0 2.500-5.800M4 4.500V8h3.500", settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l1.700-1.300-1.700-3-2 .8a7 7 0 0 0-1.700-1L15 5.300h-3.500L11 7.500a7 7 0 0 0-1.700 1l-2-.8-1.700 3L7.300 12l-1.700 1.300 1.700 3 2-.8a7 7 0 0 0 1.700 1l.4 2.200H15l.300-2.200a7 7 0 0 0 1.700-1l2 .8 1.700-3z", plus: "M12 5v14M5 12h14", search: "M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20", side: "M4.500 5.500h15v13h-15zM9.500 5.500v13", canvas: "M4.500 5.500h15v13h-15zM13 5.500v13", full: "M9 4.500H4.500V9M15 4.500h4.500V9M9 19.500H4.500V15M15 19.500h4.500V15", x: "M6 6l12 12M18 6L6 18", more: "M6 12h.01M12 12h.01M18 12h.01", save: "M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14", share: "M12 15V4M8 8l4-4 4 4M6 12v7.500h12V12", theme: "M12 4a8 8 0 1 0 0 16zM12 4a8 8 0 0 1 0 16", chat: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.500 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.8-4 3.800-6 7.500-6s6.700 2 7.500 6", file: "M7.500 3.500H14l4 4V19a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 6 19V5a1.500 1.500 0 0 1 1.500-1.500zM14 3.500V8h4", camera: "M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 16.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", paste: "M9 4.500h6v3H9zM8 6H5.500v14h13V6H16M8.500 12h7M8.500 15.500h5", table: "M4.500 5.500h15v13h-15zM4.500 10h15M4.500 14.500h15M10 5.500v13", pin: "M9 4h6l-1 6 3 3H7l3-3zM12 13v7", copy: "M9 9h10v11H9zM5 15V4h10", edit: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3", box: "M4 5h16v4H4zM5.500 9v10h13V9M10 13h4", bin: "M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7", undo: "M8 5L4 9l4 4M4 9h9a6 6 0 0 1 0 12h-3", check: "M5 12.500l4.500 4.500L19 7.500", warn: "M12 4.500 21 20H3zM12 10v4.500M12 17.200v.1", bad: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6", dash: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12h8", ask: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .8-1 1.700M12 16.500v.1", chart: "M5 20v-7M10 20V9M15 20v-9M20 20V5", code: "M9 8l-4 4 4 4M15 8l4 4-4 4", model: "M4 20V4M4 20h16M7.500 15.500l9-8M8 11h0M12 14.500h0M13.500 8h0M17 11h0", shield: "M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6zM9 12l2.200 2.200L15.200 10", run: "M8 5.500v13l10-6.500z", up: "M12 19V5M6 11l6-6 6 6", down: "M7 10l5 5 5-5", book: "M5 5.500A1.500 1.500 0 0 1 6.500 4H19v13H6.500A1.500 1.500 0 0 0 5 18.500zM5 18.500A1.500 1.500 0 0 0 6.500 20H19" };
  const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.file}" fill="none" stroke="currentColor" stroke-width="${n === "more" ? 2.6 : 1.6}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const btn = (text, icon, go, cls = "") => { const b = el("button", ("lb-btn " + cls).trim()); b.type = "button"; if (icon) b.innerHTML = ic(icon); if (text) b.append(el("span", "", text)); if (go) b.onclick = go; return b; };
  const icb = (label, icon, go, cls = "") => { const b = el("button", ("lb-ic " + cls).trim()); b.type = "button"; b.innerHTML = ic(icon); b.setAttribute("aria-label", label); b.title = label; if (go) b.onclick = go; return b; };
  const small = () => matchMedia("(max-width: 900px)").matches;
  const S = () => FileChat.S, table = () => (typeof T !== "undefined" && T && S().kind === "table" ? T : null), has = () => (S().kind === "table" ? !!T : S().kind === "document" ? !!S().doc : false);      // false for the moment in which one file replaces another
  const buzz = ms => { if (navigator.vibrate && matchMedia("(pointer: coarse)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) try { navigator.vibrate(ms); } catch (e) { /* not allowed */ } };

  let toastT = 0;
  function toast(text, label, go) {
    let t = $("#lab-toast"); if (!t) { t = el("div"); t.id = "lab-toast"; t.setAttribute("role", "status"); document.body.append(t); }
    t.hidden = false; t.replaceChildren(el("span", "", text)); if (label) { const b = el("button", "lb-link", label); b.type = "button"; b.onclick = () => { t.hidden = true; go(); }; t.append(b); }
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, label ? 7000 : 3600);
  }
  /* a menu: a glass popover beside its button, or a sheet from the bottom on a phone. items: [label, icon, go, {note, bad, on}] | "-" | "a heading" | a node */
  let shut = null;
  function menu(anchor, items, title) {
    if (shut) { const same = shut.anchor === anchor; shut(); if (same) return; }
    const sheet = small(), nodes = items.filter(Boolean).map(x => { if (x === "-") return el("hr"); if (typeof x === "string") return el("p", "", x); if (x instanceof Node) return x; const [t, i, go, o = {}] = x, b = el("button", "it" + (o.bad ? " bad" : "")); b.type = "button"; b.setAttribute("role", o.on === undefined ? "menuitem" : "menuitemradio"); if (o.on !== undefined) b.setAttribute("aria-checked", String(o.on)); if (i) b.innerHTML = ic(i); b.append(el("span", "", t)); if (o.on) b.append(el("small", "", "Current")); else if (o.note) b.append(el("small", "", o.note)); b.disabled = !!o.off; b.onclick = () => { close(false); go(); }; return b; });
    let box, close;
    if (sheet) {
      box = el("dialog", "lb-sheet"); if (title) box.append(el("h2", "", title)); const list = el("div", "lb-items"); if (nodes.some(n => n.nodeName === "SECTION")) list.setAttribute("role", "group"); else list.setAttribute("role", "menu"); list.append(...nodes); box.append(list); document.body.append(box); box.setAttribute("aria-label", title || "Menu");
      close = back => { shut = null; if (box.open) box.close(); box.remove(); if (back !== false && anchor && anchor.focus) anchor.focus(); };
      box.onclick = e => { if (e.target === box) close(); }; box.oncancel = e => { e.preventDefault(); close(); }; drag(box, close); box.showModal();
    } else {
      box = el("div", "lb-pop"); box.setAttribute("role", "menu"); box.setAttribute("aria-label", title || "Menu"); box.append(...nodes); document.body.append(box);
      const r = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, below = r.bottom + 6 + h < innerHeight - 8;
      box.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + w > innerWidth - 12 ? r.right - w : r.left)) + "px"; box.style.top = Math.max(8, below ? r.bottom + 6 : r.top - h - 6) + "px";
      anchor.setAttribute("aria-expanded", "true");
      const out = e => { if (!box.contains(e.target) && !anchor.contains(e.target)) close(false); };
      close = back => { shut = null; box.remove(); anchor.setAttribute("aria-expanded", "false"); document.removeEventListener("pointerdown", out, true); if (back !== false) anchor.focus(); };
      document.addEventListener("pointerdown", out, true);
      const all = () => [...box.querySelectorAll("button:not(:disabled),input,select")];
      box.onkeydown = e => { const a = all(), i = a.indexOf(document.activeElement), k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (k && !/SELECT/.test(e.target.tagName)) { e.preventDefault(); a[(i + k + a.length) % a.length].focus(); } if (e.key === "Home") { e.preventDefault(); a[0].focus(); } if (e.key === "End") { e.preventDefault(); a[a.length - 1].focus(); } if (e.key === "Escape") { e.stopPropagation(); close(); } if (e.key === "Tab") close(false); };
      const f = all()[0]; if (f) f.focus({ preventScroll: true });
    }
    box.addEventListener("click", e => { if (e.target.closest("[data-close],[role=menuitem]:not(.it)")) close(false); });
    shut = close; shut.anchor = anchor; return close;
  }
  /* pulled down, a sheet goes away */
  function drag(box, close) { let y = null, d = 0; box.addEventListener("pointerdown", e => { if (box.scrollTop <= 0 && !e.target.closest("button,input,select,textarea,label,a")) { y = e.clientY; d = 0; } }); box.addEventListener("pointermove", e => { if (y === null) return; d = Math.max(0, e.clientY - y); box.style.transform = d ? `translateY(${d}px)` : ""; }); const up = () => { if (y === null) return; y = null; if (d > 90) close(); else box.style.transform = ""; }; box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up); }
  function sheet(title, node) {
    const box = el("dialog", small() ? "lb-sheet" : "lb-dlg"), close = () => { if (box.open) box.close(); box.remove(); if (from && from.isConnected) from.focus({ preventScroll: true }); }, from = document.activeElement;
    box.setAttribute("aria-label", title); if (title) box.append(el("h2", "", title)); box.append(node); document.body.append(box); box.onclick = e => { if (e.target === box) close(); }; box.oncancel = e => { e.preventDefault(); close(); }; if (small()) drag(box, close); box.showModal(); return close;
  }
  function confirm(title, text, yes, go, bad) {
    const d = el("div"), row = el("div", "row"); d.append(el("p", "", text), row); const close = sheet(title, d); row.append(btn("Cancel", "", () => close()), btn(yes, "", () => { close(); go(); }, bad ? "main bad-act" : "main"));
  }
  function prompt(title, label, value, go, list) {
    const f = el("form"), l = el("label", "", label), i = el("input", "lb-field"), row = el("div", "row"); i.value = value || ""; i.maxLength = 90; l.append(i); if (list && list.length) { const dl = el("datalist"); dl.id = "lab-dl"; list.forEach(x => dl.append(new Option(x, x))); i.setAttribute("list", "lab-dl"); f.append(dl); }
    f.append(l, row); const close = sheet(title, f); row.append(btn("Cancel", "", () => close())); const ok = btn("Save", "", null, "main"); ok.type = "submit"; row.append(ok); f.onsubmit = e => { e.preventDefault(); close(); go(i.value.trim()); }; i.focus(); i.select();
  }

  /* places where an optional part of the studio adds its own actions (audit.js). Empty unless one does */
  const hooks = { project: [], exports: [], result: [], verify: [] };

  /* ---------- projects ---------- */
  const active = () => (S().chat ? S().chat.id : null), AUTO = /^run a full analysis\.?$/i;
  const nameOf = c => meta(c.id).name || (c.kind && c.kind !== "none" ? (c.name || "").replace(/\.[a-z0-9]{2,5}$/i, "") : "") || (c.title && !AUTO.test(c.title) ? c.title : "") || "Untitled project";
  const current = () => (S().chat ? nameOf({ ...S().chat, title: S().log[0] && S().log[0].q }) : "");
  async function openProject(id) { go(null); if (id === active()) return; await Chats.open(id); }
  const rename = c => prompt("Rename project", "Name", nameOf(c), v => setMeta(c.id, { name: v }));
  function projectMenu(anchor, c, here) {
    const m = meta(c.id), saved = Chats.list().some(x => x.id === c.id), groups = [...new Set(Object.values(metaAll()).map(x => x.group).filter(Boolean))];
    menu(anchor, [
      !here && ["Open", "projects", () => openProject(c.id)], ["Rename", "edit", () => rename(c)],
      ["Duplicate", "copy", async () => { const n = await Chats.copy(c.id); if (!n) return toast("This project is not saved yet, so there is nothing to copy."); setMeta(n, { name: nameOf(c) + " copy", group: m.group }); toast("Project duplicated.", "Open", () => openProject(n)); }, { off: !saved }],
      [m.group ? `Group: ${m.group}` : "Add to a group", "box", () => prompt("Group", "Projects with the same group name are listed together", m.group, v => setMeta(c.id, { group: v }), groups)],
      ["Download project file", "save", () => exportProject(c.id), { off: !saved }],
      ...hooks.project.map(f => f(c, here)), here && S().log.length > 0 && ["Start the conversation again", "undo", () => confirm("Start again?", "The answers in this project are removed. The file stays.", "Start again", () => $("#fc-clear").click())],
      [m.archived ? "Move out of the archive" : "Archive", "box", () => { setMeta(c.id, { archived: m.archived ? null : Date.now() }); toast(m.archived ? "Project is back in your list." : "Project archived.", m.archived ? null : "Undo", () => setMeta(c.id, { archived: null })); }],
      "-", ["Delete", "bin", () => confirm("Delete this project?", `“${nameOf(c)}”, its saved file copy and its answers are removed from this browser. The original file on your device is not touched. This cannot be undone.`, "Delete", async () => { await Chats.remove(c.id); setMeta(c.id, { name: null, group: null, archived: null, pins: null }); toast("Project deleted."); }, true), { bad: true, off: !saved }]], nameOf(c));
  }
  async function exportProject(id) {
    const c = await Chats.get(id); if (!c) return; const m = meta(id);
    const out = { app: "Data AI Studio by Sahil Lab", version: 1, exported: new Date().toISOString(), name: nameOf(c), file: c.name, kind: c.kind, created: new Date(c.created).toISOString(), updated: new Date(c.updated).toISOString(), report: read("studio-reports-v1", {})[id] || null, pins: m.pins || [], answers: (c.turns || []).map(({ q, a, how, code, steps, model, audit, pred }) => ({ q, a, how, code, steps, model, audit, pred })) };
    saveBlob(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }), nameOf(c).replace(/[^\p{L}\p{N}_ .-]+/gu, " ").trim() + " project.json"); toast("Saved the questions, answers and code. The data file is not inside.");
  }

  /* ---------- where the person is ---------- */
  const pages = {}, page = () => root.dataset.page || "", host = el("section"); host.id = "lab-page"; host.tabIndex = -1; $(".pane > main").prepend(host);
  const TITLES = { projects: "Projects", datasets: "Datasets", explore: "Explore", analyses: "Analyses", reports: "Reports", history: "Research history", settings: "Settings", profile: "Profile" };
  function go(p, quiet) {
    if (p === "home") { delete root.dataset.page; if (S().kind) leave(); else show(); if (!quiet) push(""); return; }
    if (p && !pages[p]) p = null;
    if (p) { root.dataset.page = p; host.setAttribute("aria-label", TITLES[p]); host.replaceChildren(); pages[p](host); host.scrollTop = 0; host.focus({ preventScroll: true }); } else delete root.dataset.page;
    if (small()) root.classList.replace("ns-on", "ns-off");
    if (!quiet) push(p ? "#/" + p : ""); show();
  }
  const push = h => { if ((location.hash || "") !== h) try { history.pushState(null, "", h || location.pathname + location.search); } catch (e) { /* file preview */ } };
  const fromHash = () => { const m = /^#\/(\w+)$/.exec(location.hash); return m && pages[m[1]] ? m[1] : null; };
  addEventListener("popstate", () => { const p = fromHash(); if (p) go(p, true); else { delete root.dataset.page; show(); } });
  function leave() { const f = () => { delete root.dataset.page; $("#side-new").click(); show(); }; if (S().busy || S().planning) confirm("Leave this project?", "An answer is still being worked out. Leaving stops it. Everything finished so far is saved.", "Leave", f); else f(); }

  /* ---------- the left panel ---------- */
  /* A floating glass panel. Folded it is a slim pill of icons, each naming itself beside the pointer. Open it holds two views that slide:
     the places of the studio, with the latest projects as a branch under Projects, and the full list of projects with its search. */
  const side = $("#side"), NAV = [["home", "Home", "home"], ["projects", "Projects", "projects"], ["datasets", "Datasets", "data"], ["explore", "Explore", "explore"], ["analyses", "Analyses", "analyses"], ["reports", "Reports", "reports"], ["history", "Research history", "history"]];
  side.setAttribute("aria-label", "Projects and navigation");
  const wideRail = () => !small() && root.classList.contains("ns-off"), clip = el("div", "lb-clip"), first = el("div", "lb-view"), second = el("div", "lb-view lb-all");
  const brand = el("div", "lb-brand"), home = el("a"); home.href = "./"; home.setAttribute("aria-label", "Data AI Studio by Sahil Lab, home"); home.innerHTML = '<span class="lb-disc"><span class="dmark" aria-hidden="true"></span></span><span><b>Data AI Studio</b> <small>by Sahil Lab</small></span>'; home.onclick = e => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); go("home"); } };
  const fold = icb("Fold the navigation", "back", () => $("#side-open").click(), "lb-fold"); fold.removeAttribute("title"); brand.append(home);
  const item = (cls, icon, text, go) => { const b = el("button", cls); b.type = "button"; b.innerHTML = ic(icon); b.append(el("span", "", text)); b.setAttribute("aria-label", text); b.onclick = go; return b; };      // folded, only the icon shows: the name stays for those who hear it
  const seek = item("lb-seek", "search", "Search", () => search()); seek.append(el("kbd", "", /Mac|iP/.test(navigator.platform) ? " ⌘K" : " Ctrl K")); seek.setAttribute("aria-label", seek.textContent);
  const make = item("lb-new", "plus", "New project", () => go("home")), mid = el("div", "lb-mid");
  const place = k => { const [, t, i] = NAV.find(n => n[0] === k) || [k, "Settings", "settings"], b = item("", i, t, () => go(k)); b.dataset.k = k; return b; };
  const group = (label, keys) => { const n = el("nav", "lb-nav"); n.setAttribute("aria-label", label); n.append(...keys.map(place)); mid.append(n); return n; };
  /* four places are always there; the rest wait under More, which opens by itself on one of them */
  const work = group("Main", ["home", "projects", "explore", "reports"]), others = item("lb-others", "more", "More", () => { byHand = !root.classList.contains("lb-rest"); rest(byHand); }); let byHand = false; work.append(others);
  const nav = group("More places", ["datasets", "analyses", "history"]);
  function rest(o) { root.classList.toggle("lb-rest", o); at(others, "aria-expanded", String(o)); } others.setAttribute("aria-expanded", "false");
  const pRow = el("div", "lb-stem"), pBtn = $("[data-k=projects]", work), twig = icb("Hide recent projects", "down", null, "lb-twig"), tree = el("ul", "lb-tree"); tree.setAttribute("aria-label", "Recent projects"); pBtn.replaceWith(pRow); pRow.append(pBtn, twig); pRow.after(tree);
  const branch = o => { root.classList.toggle("lb-shut", !o); twig.setAttribute("aria-expanded", String(o)); twig.setAttribute("aria-label", o ? "Hide recent projects" : "Show recent projects"); twig.removeAttribute("title"); };
  branch(read("studio-branch", true)); twig.onclick = () => { const o = root.classList.contains("lb-shut"); branch(o); write("studio-branch", o); };
  mid.addEventListener("keydown", e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!k) return; e.preventDefault(); const a = [...mid.querySelectorAll("button")].filter(b => b.offsetParent), i = a.indexOf(document.activeElement); a[(i + k + a.length) % a.length].focus(); });
  /* night mode, and the person */
  const foot = el("div", "lb-foot"), night = item("lb-night", "theme", "Night mode", () => { buzz(5); theme(root.dataset.theme === "dark" ? "light" : "dark"); }), gear = place("settings"); night.setAttribute("role", "switch"); night.append(el("i", "lb-switch"));
  const nightly = () => night.setAttribute("aria-checked", String(root.dataset.theme === "dark")); nightly(); document.addEventListener("themechange", nightly);
  const user = el("button", "lb-user"); user.type = "button"; user.onclick = () => StudioProfile.edit(); gear.classList.add("lb-gear"); gear.setAttribute("aria-label", "Settings"); const last = el("div", "lb-last"); last.append(user, gear); foot.append(night, last);
  function who() { const p = StudioProfile.get(), n = p.name || "Your profile"; user.replaceChildren(StudioProfile.portrait(), el("span", "", n)); user.setAttribute("aria-label", `${n}. Edit your profile`); hello(); }
  /* the second view: every project, with the search and the list the studio already has */
  const top = el("div", "lb-top"), back = icb("Back to the navigation", "back", () => slide(false)), tt = el("div"), all = el("h2", "", "All projects"), allN = el("small"); tt.append(all, allN); top.append(back, tt);
  second.append(top, $("#side-q").closest("label"), $("#side-list"), item("lb-add", "plus", "New project", () => { if (!small()) slide(false); go("home"); }));
  function slide(on, quiet) { if (second.inert === !on && first.inert === on) return; first.inert = on; second.inert = !on; side.classList.toggle("lb-in", on); if (quiet) return; if (on) back.focus({ preventScroll: true }); else if (second.contains(document.activeElement) || document.activeElement === document.body) { const b = $(".lb-every", tree); if (b) b.focus({ preventScroll: true }); } }
  second.inert = true; second.addEventListener("keydown", e => { if (e.key === "Escape" && !(e.target.id === "side-q" && e.target.value)) { if (small()) return; e.stopPropagation(); slide(false); } });
  first.append(brand, seek, make, mid, foot); clip.append(first, second); side.prepend(clip, fold);
  $("#side-q").placeholder = "Search projects"; $("#side-q").setAttribute("aria-label", "Search your projects"); $("#side-list").setAttribute("aria-label", "All projects");
  const HUE = { table: "--s1", document: "--s4", image: "--s5" };
  function recent() {
    const l = Chats.list().filter(c => !meta(c.id).archived), n = l.length, cur = active();
    if (!fresh("tree", l.slice(0, 3).map(c => [c.id, nameOf(c), c.kind]), n, cur, page())) return;
    allN.textContent = n ? plural(n, "project") : "None yet";
    pr(twig, "hidden", !n); pr(tree, "hidden", !n);
    keep(tree, () => tree.replaceChildren(...l.slice(0, 3).map(c => { const li = el("li"), b = el("button", "", nameOf(c)); b.type = "button"; b.title = nameOf(c); b.style.setProperty("--dot", `var(${HUE[c.kind] || "--s7"})`); if (c.id === cur && !page()) b.setAttribute("aria-current", "true"); b.onclick = () => openProject(c.id); li.append(b); return li; }), ...(n ? [(() => { const li = el("li"), b = el("button", "lb-every", n > 3 ? `All ${n} projects` : "All projects"); b.type = "button"; b.onclick = () => slide(true); li.append(b); return li; })()] : [])));
  }
  /* the name of an icon, beside it: only while the panel is folded */
  const tip = el("div"); tip.id = "lab-tip"; tip.hidden = true; tip.setAttribute("aria-hidden", "true"); document.body.append(tip);
  const named = e => { const b = e.target.closest && e.target.closest("button,a"); if (!b || !side.contains(b) || !(wideRail() || b === fold)) { tip.hidden = true; return; } const label = b === gear ? "Settings" : b === fold ? (wideRail() ? "Expand" : "Collapse") : b === user ? "Profile" : b === home ? "Home" : (b.querySelector("span") || b).textContent; tip.replaceChildren(el("span", "", label)); tip.hidden = false; const r = b.getBoundingClientRect(), s = side.getBoundingClientRect(); tip.style.left = (b === fold ? r.right : s.right) + 10 + "px"; tip.style.top = r.top + r.height / 2 + "px"; };
  side.addEventListener("pointerover", e => { if (e.pointerType !== "touch") named(e); }); side.addEventListener("focusin", e => { if (e.target.matches(":focus-visible")) named(e); }); ["pointerleave", "focusout", "click"].forEach(k => side.addEventListener(k, () => { tip.hidden = true; }));

  /* ---------- the toolbar ---------- */
  const bar = el("div"); bar.id = "lab-bar"; $(".sbar").append(bar);
  const mb = icb("Open the navigation", "side", () => { gone(false); $("#side-open").click(); }, "phone-only"), crumb = el("div", "lb-crumb"), ds = el("button", "lb-ds"), sync = el("span", "lb-sync"), sp = el("span", "sp"), find = el("button", "lb-search"), exp = btn("Export", "save", null), shr = icb("Share", "share", () => Share.show(), "wide"), cvb = icb("Layout of this window", "split", () => layoutMenu(cvb), "wide"), more = icb("Project settings", "more", null);
  ds.type = find.type = "button"; sync.setAttribute("role", "status"); find.innerHTML = ic("search"); find.append(el("span", "", "Search"), el("kbd", "", /Mac|iP/.test(navigator.platform) ? "⌘K" : "Ctrl K")); find.title = "Search projects, columns, tools and workflows"; find.onclick = () => search();
  exp.setAttribute("aria-label", "Export"); exp.classList.add("lb-exp"); cvb.setAttribute("aria-haspopup", "menu"); exp.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-haspopup", "menu");
  bar.append(mb, crumb, ds, sync, sp, find, exp, shr, cvb, more);
  ds.onclick = () => document.dispatchEvent(new CustomEvent("studio:canvas", { detail: { view: S().kind === "document" ? "passages" : "table" } }));
  /* what can be saved is what the studio already saves (chat.js, saveMenu): the same working buttons, sorted by what they are for */
  const FORMAT = { csv: "CSV", xlsx: "Excel", ods: "OpenDocument", tsv: "Tab-separated", json: "JSON", dta: "Stata", parquet: "Parquet" };
  function exportItems() {
    FileChat.exportMenu(true); const kids = [...$("#fc-savemenu").childNodes]; FileChat.exportMenu(false); const by = {}; kids.forEach(k => { if (k.nodeName === "BUTTON") { k.classList.add("sv"); by[k.querySelector("b").textContent] = k; } });
    const stem = (FileChat.fileName() || "project").replace(/\.[a-z0-9]{1,5}$/i, ""), t = table(), asked = S().log.length > 0, charts = () => FileChat.chartsIn($("#fc-thread")), n = asked ? charts().length : 0;
    const own = (text, note, go, off) => { const b = el("button", "sv"); b.type = "button"; b.setAttribute("role", "menuitem"); b.append(el("b", "", text), el("small", "", off || note)); b.disabled = !!off; b.onclick = async () => { try { await go(); } catch (e) { console.warn("export", e); toast("That file could not be made. Your work is kept; try again."); } }; return b; };
    const pics = kind => own(kind.toUpperCase(), n === 1 ? "The chart in this project" : `${n} charts, in one .zip`, async () => { const L = charts(), files = []; for (const h of L) { const title = (h.closest("figure") && h.closest("figure").querySelector("h4") || {}).textContent || "chart", blob = kind === "pdf" ? await Deck.chartPDF(h, title) : await FileChat.chartFile(h, kind); let name = Canvas.slug(title), k = 2; while (files.some(f => f[0] === `${name}.${kind}`)) name = `${Canvas.slug(title)}-${k++}`; files.push([`${name}.${kind}`, blob]); } if (files.length === 1) return saveBlob(files[0][1], files[0][0]); saveBlob(new Blob([Deck.zip(await Promise.all(files.map(async ([a, b]) => [a, new Uint8Array(await b.arrayBuffer())])))], { type: "application/zip" }), `${stem}-charts.zip`); }, n ? "" : "No chart yet. Ask for one first");
    const group = (title, list) => { const l = list.filter(Boolean); return l.length ? [title, ...l] : []; }, code = asked && FileChat.makeNotebook && FileChat.makeNotebook();
    const save = (f, text) => { if (!f) return null; f.querySelector("b").textContent = text || f.querySelector("b").textContent; return f; };
    return [
      ...group("Document", [by.Report, by.PDF, by.Word, by.LaTeX, by.Slides, by.Markdown]),
      ...group(`Data${t ? `, ${stem}` : ""}`, Object.values(FORMAT).map(x => save(by[x]))),
      ...(t ? group("Charts", ["png", "svg", "pdf", "jpg"].map(pics)) : []),
      ...(t ? group("Code", [own("Notebook", `${stem}.ipynb`, () => saveBlob(new Blob([JSON.stringify(FileChat.makeNotebook(), null, 1)], { type: "application/x-ipynb+json" }), `${stem}.ipynb`), code ? "" : "No code has run yet. Ask for a model first")]) : []),
      ...hooks.exports.flatMap(f => f()), ...group("Complete project", [t && own("Research package", `${stem}-research-package.zip: data, results, code, charts`, () => { if (page()) go(null); FileChat.ask("Export everything as a research package"); }, asked ? "" : "Ask a question first"), own("Project file", "Questions, answers and code (.json)", () => exportProject(active()), asked && Chats.list().some(x => x.id === active()) ? "" : "Nothing saved in this project yet"), by.Link])];
  }
  const openExport = a => menu(a, exportItems(), "Export");
  exp.onclick = () => openExport(exp);
  const themeNow = () => { try { return localStorage.getItem("studio-theme") || "dark"; } catch (e) { return "dark"; } };
  function theme(v) { try { localStorage.setItem("studio-theme", v); } catch (e) { /* this visit only */ } root.dataset.theme = v === "auto" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : v; document.dispatchEvent(new Event("themechange")); tint(); }
  const tint = () => { const c = $("#themecolor"); if (c) c.content = root.dataset.theme === "light" ? "#ffffff" : "#000000"; };
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { if (themeNow() === "auto") theme("auto"); }); tint();
  more.onclick = () => { const c = S().chat; return c ? projectMenu(more, { ...c, title: S().log[0] && S().log[0].q }, true) : menu(more, [["Settings", "settings", () => go("settings")], ["Privacy and help", "shield", () => $("#privacy-dialog").showModal()]], "Options"); };

  /* ---------- the window: which parts are open, and how wide ---------- */
  const paired = () => root.classList.contains("paired"), canvasOn = () => root.classList.contains("cv-open");
  function gone(on) { if (root.classList.contains("ns-gone") !== on) { root.classList.toggle("ns-gone", on); write("studio-side-gone", on); requestAnimationFrame(() => dispatchEvent(new Event("resize"))); show(); } }
  if (read("studio-side-gone", false)) root.classList.add("ns-gone");
  const tellCanvas = d => document.dispatchEvent(new CustomEvent("studio:canvas", { detail: d })), layoutNow = () => (!canvasOn() ? "chat" : root.classList.contains("cv-full") ? "work" : "split");
  function layout(v) { if (page()) go(null); if (v === layoutNow()) return; if (v === "chat") tellCanvas({ toggle: true }); else { if (!canvasOn()) tellCanvas({ toggle: true }); tellCanvas({ fill: v === "work" }); } show(); }
  function resetLayout() { ["studio-lab-chat", "studio-lab-canvas", "studio-side", "studio-side-gone", "studio-branch"].forEach(k => { try { localStorage.removeItem(k); } catch (e) { /* nothing kept */ } }); root.classList.remove("ns-gone"); document.dispatchEvent(new Event("studio:layout-reset")); if (has() && !canvasOn()) tellCanvas({ toggle: true }); tellCanvas({ fill: false }); const open = innerWidth >= 1280; if (root.classList.contains("ns-on") !== open) $("#side-open").click(); toast("The layout is back to how it started."); show(); }
  const fullscreen = () => { const d = document, on = d.fullscreenElement || d.webkitFullscreenElement; try { const r = on ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen).call(d.documentElement); if (r && r.catch) r.catch(() => toast("This browser did not allow full screen here.")); } catch (e) { toast("This browser did not allow full screen here."); } }, canFull = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  function layoutMenu(a) { const v = layoutNow(); menu(a, ["Show", ["Conversation and workspace", "split", () => layout("split"), { on: v === "split" }], ["Conversation only", "chat", () => layout("chat"), { on: v === "chat" }], ["Workspace only", "canvas", () => layout("work"), { on: v === "work" }], "-", [root.classList.contains("ns-gone") ? "Show the side panel" : "Hide the side panel", "side", () => gone(!root.classList.contains("ns-gone"))], canFull() && [document.fullscreenElement ? "Leave full screen" : "Full screen", "full", fullscreen], ["Reset the layout", "undo", resetLayout]], "Layout"); }

  let saving = "saved", savedAt = 0;
  function state() {
    const c = S().chat, keep = $("#keep-history").checked, listed = c && Chats.list().find(x => x.id === c.id); if (listed) savedAt = listed.updated;
    const [t, k] = !navigator.onLine ? ["Offline. Tools on this device still work", "bad"] : !c ? ["", ""] : /Could not|unavailable/i.test(($("#history-state") || {}).textContent || "") ? ["Not saved. Export what matters", "bad"] : !keep ? ["Saving is off", "off"] : S().busy || S().planning ? ["Working", "busy"] : listed ? [`Saved in this browser${savedAt ? " · " + timeAgo(savedAt) : ""}`, ""] : ["Not saved yet", "off"];
    if (sync.hidden !== !t) sync.hidden = !t; if (sync.className !== "lb-sync " + k) sync.className = "lb-sync " + k; if (sync.textContent !== t) { sync.replaceChildren(el("span", "", t)); sync.title = t; }
  }
  /* a bar that is drawn again keeps the keyboard where it was: on the same button by name, or the one in its place */
  function keep(box, draw) {
    const at = document.activeElement, held = at !== box && box.contains(at), q = () => [...box.querySelectorAll("button,a,input,select")], name = e => e.dataset.v || e.dataset.s || e.getAttribute("aria-label") || e.textContent, i = held ? q().indexOf(at) : -1, n = held ? name(at) : "";
    draw(); if (!held || box.contains(document.activeElement)) return; const l = q(), to = l.find(e => name(e) === n) || l[Math.min(Math.max(i, 0), l.length - 1)]; if (to) to.focus({ preventScroll: true });
  }
  /* show() runs on every small change. It writes only what is different: a button that is replaced or rewritten under a finger loses the tap */
  const at = (e, k, v) => { if (e.getAttribute(k) !== v) v === null ? e.removeAttribute(k) : e.setAttribute(k, v); }, pr = (e, k, v) => { if (e[k] !== v) e[k] = v; }, seen = {}, fresh = (k, ...v) => { const n = JSON.stringify(v); return seen[k] !== n && (seen[k] = n, true); };
  function show() {
    const p = page(), k = S().kind, cur = p || (k ? "" : "home");
    if (root.classList.contains("lab-file") !== !!has()) root.classList.toggle("lab-file", !!has()); if (root.classList.contains("at-home") !== (!p && !k)) { root.classList.toggle("at-home", !p && !k); if (!p && !k) document.dispatchEvent(new Event("studio:home")); }
    $$("button[data-k]", side).forEach(b => { at(b, "aria-current", b.dataset.k === cur ? "page" : null); }); if (fresh("rest", cur)) rest(byHand || !!nav.querySelector("[aria-current]"));
    const open = root.classList.contains("ns-on"); at(fold, "aria-expanded", String(open)); at(fold, "aria-label", open ? "Fold the navigation" : "Open the navigation"); if (small()) slide(true, true); else if (!open) slide(false); recent();
    if (fresh("crumb", p, k, current(), small())) keep(crumb, () => {
    crumb.replaceChildren();
    if (p) { if (k) { const b = el("button", "name", current()); b.type = "button"; b.setAttribute("aria-label", `Back to ${current()}`); b.prepend("‹ "); b.onclick = () => go(null); crumb.append(b); } else if (small()) crumb.append(el("span", "name", "Data AI Studio")); }
    else if (k) { const r = el("button", "root", "Projects"); r.type = "button"; r.onclick = () => go("projects"); const n = el("button", "name", current()); n.type = "button"; n.title = "Rename this project"; n.setAttribute("aria-label", `${current()}. Rename this project`); n.onclick = () => rename({ ...S().chat, title: S().log[0] && S().log[0].q }); crumb.append(r, Object.assign(el("i", "", "/"), { ariaHidden: "true" }), n); }
    else crumb.append(el("span", "name", small() ? "Data AI Studio" : ""));
    });
    if (small()) { const t = table(), meta = p || !has() ? "" : t ? `${plural(t.n, "row")} × ${plural(t.cols.length, "column")}${t.edited ? " · changed" : ""}` : plural(S().doc.pages.length, S().doc.label); let m = crumb.querySelector("small"); if (!meta) { if (m) m.remove(); } else { if (!m) crumb.append(m = el("small")); if (m.textContent !== meta) m.textContent = meta; } }
    at($("#fc-h"), "role", k && !p ? "heading" : null); at($("#fc-h"), "aria-level", k && !p ? "1" : null); const t = table(); pr(ds, "hidden", !!p || !has() || small()); if (!ds.hidden && fresh("ds", FileChat.fileName(), t ? [t.n, t.cols.length, !!t.edited] : [S().doc.pages.length, S().doc.label])) { ds.innerHTML = ic(t ? "table" : "file"); ds.append(el("b", "", FileChat.fileName()), el("small", "", t ? `${t.n.toLocaleString("en-US")} × ${t.cols.length}${t.edited ? " · changed" : ""}` : plural(S().doc.pages.length, S().doc.label))); ds.title = "Active dataset. Open it in the canvas"; }
    pr(exp, "hidden", !!p || !has()); pr(shr, "hidden", !!p || !t); pr(cvb, "hidden", !!p || !has() || small()); pr(more, "hidden", small() && (!!p || !k)); pr(find, "hidden", small() && !!k && !p && innerWidth < 380);
    if (p) pr(sync, "hidden", true); else state();
    const g = root.dataset.group || "data", tab = p ? (p === "datasets" ? "data" : p === "analyses" || p === "reports" ? "results" : "more") : !k ? "home" : root.dataset.view === "explore" ? (g === "data" ? "data" : "results") : "ask"; $$("#lab-tabs button").forEach(b => at(b, "aria-current", b.dataset.k === tab ? "page" : null));
    ctx();
  }

  /* ---------- phone and tablet: one bar at the foot, for the studio and for the project alike ---------- */
  const tabs = $("#lab-tabs") || el("nav"); tabs.id = "lab-tabs"; tabs.setAttribute("aria-label", "Main"); tabs.removeAttribute("aria-busy"); if (!tabs.parentNode) document.body.append(tabs);
  const TABS = [["home", "Home", "home"], ["data", "Data", "data"], ["ask", "Ask AI", "chat"], ["results", "Results", "analyses"], ["more", "More", "more"]], TAPS = {
    home: () => go("home"),
    /* with a project open these are its data and its results; without one, the files and analyses of every project, with a way to begin */
    data: () => (has() ? (page() && go(null), view("data")) : go("datasets")), results: () => (has() ? (page() && go(null), view("results")) : go("analyses")),
    ask: () => { const there = !page() && root.dataset.view !== "explore"; if (page()) go(null); if (S().kind) view("chat"); if (there || !S().kind) $("#fc-q").focus(); }, more: () => moreSheet($("[data-k=more]", tabs)) };
  tabs.replaceChildren(...TABS.map(([k, t, i]) => { const b = el("button"); b.type = "button"; b.dataset.k = k; b.innerHTML = ic(i); b.append(el("span", "", t)); if (k === "more") b.setAttribute("aria-haspopup", "dialog"); b.onclick = () => { buzz(5); TAPS[k](); }; return b; }));
  function tiles(title, list) { const s = el("section", "lb-tiles"), g = el("div"); s.append(el("h3", "", title), g); list.filter(Boolean).forEach(([t, i, f, o = {}]) => { const b = el("button"); b.type = "button"; b.innerHTML = ic(i); b.append(el("span", "", t)); if (o.cur) b.setAttribute("aria-current", "page"); b.onclick = () => { if (shut) shut(false); f(); }; g.append(b); }); return s; }
  function moreSheet(a) {
    const v = id => () => tellCanvas({ view: id }), t = table(), here = p => ({ cur: page() === p }), more = [...sheets].flatMap(f => f()).filter(Boolean);
    menu(a, [has() && tiles("This project", t ? [["Export", "save", () => openExport(a)], ["Report", "reports", v("report")], ["Model Lab", "model", v("build")], ["Checks", "shield", v("verify")], ["Explore data", "explore", v("explore")], ["Dashboard", "analyses", v("dashboard")], ["Spreadsheet", "table", v("sheet")], ["Code", "code", v("executed")]] : [["Export", "save", () => openExport(a)], ["Passages", "book", v("passages")], ["Report", "reports", v("report")]]),
      tiles("Your studio", [["Projects", "projects", () => go("projects"), here("projects")], ["Datasets", "data", () => go("datasets"), here("datasets")], ["Workflows", "explore", () => go("explore"), here("explore")], ["Analyses", "analyses", () => go("analyses"), here("analyses")], ["Reports", "reports", () => go("reports"), here("reports")], ["History", "history", () => go("history"), here("history")], ...more, ["Search", "search", () => search()]]),
      tiles("You", [["Settings", "settings", () => go("settings"), here("settings")], ["Profile", "user", () => StudioProfile.edit()], [root.dataset.theme === "dark" ? "Day mode" : "Night mode", "theme", () => theme(root.dataset.theme === "dark" ? "light" : "dark")], ["Privacy", "shield", () => $("#privacy-dialog").showModal()]])], "More");
  }
  function view(k) { if (k === "chat") { FileChat.view("chat"); show(); } else document.dispatchEvent(new CustomEvent("studio:canvas", { detail: { group: k } })); }
  const sheets = [];      // places other files add to More (Datawise Lab)

  /* ---------- the composer: what the question is about, and what can be added ---------- */
  const ctxBox = el("div"); ctxBox.id = "lab-ctx"; ctxBox.setAttribute("aria-label", "What your question is about"); $("#fc-form").prepend(ctxBox);
  function ctx() {
    const s = S(), out = [], chip = (icon, text, label, off) => { const c = el("span", "lb-ctx"); c.innerHTML = ic(icon); c.append(el("b", "", text)); const b = el("button"); b.type = "button"; b.innerHTML = ic("x"); b.setAttribute("aria-label", label); b.title = label; b.onclick = off; c.append(b); out.push(c); };
    if (has() || (s.kind === "image" && s.img)) chip(s.kind === "table" ? "table" : "file", FileChat.fileName(), "Close this file and ask without it. The project stays saved", () => { go("home"); toast("The project is kept under Projects."); });
    if (table() && s.lastReg && s.lastReg.table === T && s.lastReg.y) chip("model", `Model of ${s.lastReg.y.name}`, "Stop following up on this model", () => { const s = S(); s.lastReg = null; s.spec = null; s.lastAnswer = ""; ctx(); });
    if (table() && typeof Files !== "undefined") Files.list().forEach((f, i) => { if (i === Files.at()) return; const c = el("span", "lb-ctx"), t = el("button", "lb-file", f.name); t.type = "button"; t.title = `Use ${f.name}, ${f.n.toLocaleString("en-US")} rows`; t.onclick = () => { if (!S().busy) FileChat.ask(`Use ${f.name}`); }; c.innerHTML = ic("table"); c.append(t); out.push(c); });      // the other tables of this project: press one to use it
    if (table() && typeof SQL !== "undefined") SQL.tables().filter(x => (x.name || x) !== "data" && !x.project).forEach(x => { const n = x.name || x; chip("table", n, `Remove the table ${n}`, async () => { await SQL.dropTable(n); ctx(); }); });
    if (fresh("ctx", out.map(c => c.textContent))) keep(ctxBox, () => { ctxBox.replaceChildren(...out); ctxBox.classList.toggle("many", !!ctxBox.querySelector(".lb-file")); });
  }
  const cam = el("input"); cam.type = "file"; cam.accept = "image/*"; cam.setAttribute("capture", "environment"); cam.hidden = true; cam.onchange = () => { const f = cam.files[0]; cam.value = ""; if (f) open(f); }; document.body.append(cam);
  const add = el("input"); add.type = "file"; add.accept = ".csv,.tsv,.parquet,.json"; add.hidden = true; add.onchange = async () => { const f = add.files[0]; add.value = ""; if (!f) return; toast(`Adding ${f.name}…`); try { const r = await SQL.addFile(f); toast(`${r.name || f.name} is in this project. Join it with your data in SQL, or ask with “sql:”.`); ctx(); } catch (e) { toast(e.message || "That table could not be added."); } }; document.body.append(add);
  const attach = $("#fc-attach"), input = $("#file"), pick = (accept, join) => { if (accept) input.accept = accept; else input.removeAttribute("accept"); if (typeof Files !== "undefined") Files.want(!!join); input.click(); setTimeout(() => input.removeAttribute("accept"), 800); }, touchy = () => small() || matchMedia("(pointer: coarse)").matches;
  const paste = () => { if (page()) go(null); $("#paste-btn").click(); };
  async function sample() { try { const r = await fetch("data/sample-shop-sales.csv"); if (!r.ok) throw 0; await open(new File([await r.blob()], "Sample shop sales.csv", { type: "text/csv" })); } catch (e) { toast("The sample could not be fetched. Check the connection, or open a file of your own."); } }
  function link() { const d = el("div"); d.append(el("p", "mut", "A public address of a data file, such as one ending in .csv or .xlsx, or a GitHub repository.")); const f = el("form"), l = el("label", "", "Address"), i = el("input", "lb-field"), why = el("p", "lb-why"), row = el("div", "row"); i.type = "url"; i.inputMode = "url"; i.placeholder = "https://"; i.autocomplete = "off"; why.setAttribute("role", "alert"); l.append(i); f.append(l, why, row); f.noValidate = true; d.append(f); const close = sheet("Open a link", d); row.append(btn("Cancel", "", () => close())); const ok = btn("Open", "", null, "main"); ok.type = "submit"; row.append(ok); f.onsubmit = e => { e.preventDefault(); let u = i.value.trim(); if (u && !/^https?:/i.test(u)) u = "https://" + u; const r = typeof Repo !== "undefined" && u && Repo.read(u); if (!r) { why.textContent = "This opens links to data files (.csv, .xlsx, .json, .parquet and similar) and to GitHub repositories. For other pages, download the file and add it."; return; } close(); if (page()) go(null); FileChat.ask(u); }; i.focus(); }
  /* everything that can be brought in, said by what it does to the work that is open: joins it, or starts another project */
  function addMenu(a) {
    const t = touchy(), here = table() && typeof Files !== "undefined", kept = S().kind && S().kind !== "none" && Chats.list().some(c => c.id === active()) ? "This one stays saved" : "";
    menu(a, [here && `Add to ${current()}`, here && ["Files for this project", "plus", () => pick("", true), { note: "Tables to merge or compare, or a codebook" }], here && "Open as a new project", ["Choose files", "file", () => pick(), { note: here ? kept : "Data, documents, code. Several at once is fine" }], t && ["Choose photos", "image", () => pick("image/*"), { note: "Reads text and tables" }], t && ["Take a photo", "camera", () => cam.click()], !t && ["Upload an image", "image", () => pick("image/*"), { note: "Reads text and tables" }], ["Paste data", "paste", () => { if (S().kind && S().kind !== "none") { leaveThen(paste); } else paste(); }, { note: "Cells copied from a spreadsheet" }], !here && ["Open a link", "link", link, { note: "A data file or a GitHub repository" }], !S().kind && ["Try sample data", "spark", sample, { note: "A small shop's sales" }]], "Add data or a file");
  }
  const leaveThen = f => { go("home"); setTimeout(() => { if (!S().kind) f(); }, 60); };
  attach.addEventListener("click", e => { if (!S().kind && !touchy()) return; e.preventDefault(); e.stopImmediatePropagation(); addMenu(attach); }, true);
  { const p = el("button", "", "Paste a table"); p.type = "button"; p.onclick = () => $("#paste-btn").click(); const i = $(".analysis-info"); i.append(p); new MutationObserver(() => { p.hidden = $("#filechat").classList.contains("has-file"); }).observe($("#filechat"), { attributes: true, attributeFilter: ["class"] }); }

  /* ---------- search everything ---------- */
  const sources = [];
  function search() {
    let d = $("#lab-find"); if (d) { d.close(); d.remove(); return; }
    const from = document.activeElement; d = el("dialog"); d.id = "lab-find"; d.setAttribute("aria-label", "Search"); const q = el("input"), box = el("div"); q.type = "text"; q.placeholder = has() ? "Search, run a command or ask" : "Search, or ask anything"; q.setAttribute("role", "combobox"); q.setAttribute("aria-expanded", "true"); q.setAttribute("aria-controls", "lab-find-l"); q.setAttribute("aria-label", "Search projects, columns, tools and workflows"); q.autocomplete = "off"; box.id = "lab-find-l"; box.setAttribute("role", "listbox"); box.setAttribute("aria-label", "Results"); d.append(q, box); document.body.append(d);
    let list = [], at = 0; const close = () => { if (d.open) d.close(); d.remove(); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    const all = () => [...NAV.map(([k, t, i]) => [t, "Go to", i, () => go(k)]), ["Settings", "Go to", "settings", () => go("settings")], ...sources.flatMap(f => { try { return f(); } catch (e) { return []; } }), ...(table() ? T.cols.map(c => [c.name, "Column", "table", () => document.dispatchEvent(new CustomEvent("studio:canvas", { detail: { view: "table", column: c.name } }))]) : []), ...Chats.list().map(c => [nameOf(c), `Project · ${timeAgo(c.updated)}`, "projects", () => openProject(c.id)])];
    const draw = () => { const w = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean); const hit = all().map(x => [x, w.reduce((s, t) => { const h = (x[0] + " " + x[1]).toLowerCase(), i = h.indexOf(t); return s < 0 || i < 0 ? -1 : s + (i === 0 ? 3 : /\W/.test(h[i - 1] || " ") ? 2 : 1); }, 0)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).map(x => x[0]).slice(0, 40); if (!w.length && Lab.first) hit.unshift(...Lab.first()); const ask = q.value.trim() ? [[`Ask: ${q.value.trim()}`, "Enter", "chat", () => { go(null); FileChat.ask(q.value.trim()); }]] : []; list = w.length > 2 ? [...ask, ...hit] : [...hit.slice(0, 40), ...ask]; at = 0;
      box.replaceChildren(...list.map((x, i) => { const o = el("div"); o.id = "lf" + i; o.setAttribute("role", "option"); o.innerHTML = ic(x[2]); o.append(el("span", "", x[0]), el("small", "", x[1])); o.onclick = () => { close(); x[3](); }; o.onpointermove = () => mark(i); return o; })); mark(0); };
    const mark = i => { at = i; [...box.children].forEach((o, j) => o.setAttribute("aria-selected", String(j === i))); q.setAttribute("aria-activedescendant", "lf" + i); };
    q.oninput = draw; q.onkeydown = e => { const k = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (k && list.length) { e.preventDefault(); mark((at + k + list.length) % list.length); box.children[at].scrollIntoView({ block: "nearest" }); } if (e.key === "Enter" && list[at]) { e.preventDefault(); const x = list[at]; close(); x[3](); } };
    d.oncancel = e => { e.preventDefault(); close(); }; d.onclick = e => { if (e.target === d) close(); }; d.showModal(); draw(); q.focus();
  }
  /* "/" goes to the question box from anywhere, unless something is being typed */
  addEventListener("keydown", e => { if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input,textarea,select,[contenteditable]:not([contenteditable=false]),.CodeMirror,.cm-editor") || document.querySelector("dialog[open]")) return; e.preventDefault(); if (page()) go(null); root.classList.contains("cv-full") ? $("#lab-ask").click() : (small() && has() && view("chat"), $("#fc-q").focus()); });
  addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); e.stopImmediatePropagation(); search(); } else if ((e.metaKey || e.ctrlKey) && e.key === "\\") { e.preventDefault(); document.dispatchEvent(new CustomEvent("studio:canvas", { detail: { toggle: true } })); } }, true);

  /* ---------- greeting ---------- */
  const h1 = $(".greet"), hi = $(".lb-hello") || el("div", "lb-hello"); if (!hi.parentNode) { $(".welcome").before(hi); hi.append(h1); }      // boot.js puts it there while the rest is still loading
  function hello() { const h = new Date().getHours(), n = StudioProfile.get().name; h1.textContent = `Good ${h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}${n ? ", " + n : ""}.`; }
  new MutationObserver(() => { if (!/\.$/.test(h1.textContent)) hello(); }).observe(h1, { childList: true });
  { const q = $("#fc-q"), lead = innerWidth > 430 ? "Ask, analyze, research or discover anything…" : "Ask or analyze anything…"; q.placeholder = lead; new MutationObserver(() => { if (small() && /^Ask or type @/.test(q.placeholder)) q.placeholder = "Ask about your data"; if (small() && /^Ask a follow-up, or/.test(q.placeholder)) q.placeholder = "Ask a follow-up"; if (!S().kind && q.placeholder !== lead && !/Listening|spreadsheet/.test(q.placeholder)) q.placeholder = lead; }).observe(q, { attributes: true, attributeFilter: ["placeholder"] }); }

  /* ---------- listening to the studio ---------- */
  document.addEventListener("studio:start", e => { if (page()) go(null); const { kind, restoring } = e.detail; show();
    if (!restoring && (kind === "table" || kind === "document") && $("#keep-history").checked) setTimeout(() => { const c = S().chat; if (c && !S().log.length && Chats.shouldSave(c)) Chats.save({ id: c.id, created: c.created, updated: Date.now(), title: c.name, name: c.name, kind: c.kind, source: c.source, turns: [] }); }, 400); });      // a project exists as soon as its file is open
  ["studio:turn", "studio:chats", "studio:table", "studio:restored", "studio:files"].forEach(n => document.addEventListener(n, () => show()));
  document.addEventListener("studio:meta", () => { Chats.redraw(); show(); if (page()) go(page(), true); }); document.addEventListener("studio:profile", who);
  document.addEventListener("studio:turn", () => buzz(8));
  /* on a phone the keyboard goes away with the question, so the answer has the screen; a next question already begun is left alone */
  { const q = $("#fc-q"), rest = () => setTimeout(() => { if (small() && matchMedia("(pointer: coarse)").matches && document.activeElement === q && !q.value.trim()) q.blur(); }, 60);      // only as the question is sent, never later: by then the box may have been tapped again
    $("#fc-form").addEventListener("submit", rest); q.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) rest(); }); }
  /* an answer that says it could not be worked out (an engine stopped, every AI service busy) gets the same help as an error */
  document.addEventListener("studio:turn", e => { const { turn: t, el: m } = e.detail; if (t.how !== "none" || !/could not|couldn.t|did not work|can.t work|busy right now|unavailable|timed? out/i.test(t.a || "")) return; const box = el("div", "lb-err"); box.append(el("p", "", "Nothing was lost: your file and earlier answers are kept. You can try again, or reword the question.")); const b = btn("Try again", "undo", () => { b.disabled = true; FileChat.ask(t.q); }, "lb-retry"); box.append(b); const x = m.querySelector(".aitext"); if (x) x.after(box); });
  document.addEventListener("studio:failed", e => { const { q, el: m } = e.detail || {}; show(); if (!q || !m) return; const n = m.querySelector(".note.blocked"); if (!n) return; n.classList.add("lb-err"); n.append(el("p", "", "Your file and earlier answers are kept.")); const b = btn("Try again", "undo", () => { b.remove(); FileChat.ask(q); }, "lb-retry"); n.after(b); });
  new MutationObserver(show).observe($("#filechat"), { attributes: true, attributeFilter: ["class"] }); new MutationObserver(show).observe(root, { attributes: true, attributeFilter: ["data-view", "class"] }); new MutationObserver(state).observe($("#fc-go"), { attributes: true, attributeFilter: ["data-state"] }); new MutationObserver(state).observe($("#history-state"), { childList: true });
  addEventListener("online", state); addEventListener("offline", state); addEventListener("resize", () => show()); setInterval(() => { if (!document.hidden && !page()) state(); }, 60000);
  who();
  setTimeout(() => { const p = fromHash(); if (p) go(p, true); show(); }, 0);
  return { hooks, flows: [], keep, on: true, openFile: f => open(f), root, ic, btn, icb, menu, sheet, confirm, prompt, toast, small, table, has, buzz, meta, setMeta, metaAll, read, write, nameOf, active, current, openProject, projectMenu, exportItems, go, page, pages, sources, show, theme, themeNow, search, view, addMenu, sample, link, layout, layoutNow, resetLayout, gone, openExport, sheets, pick, tiles, touchy, exportProject };
})();
