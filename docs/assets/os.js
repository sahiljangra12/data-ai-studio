/* Data AI Studio: the Intelligence Workspace layer, over the studio's own modules.

   - Home: the glass orb with the studio's mark (orb.js), quick actions, and the question box as a floating command bar.
   - With a file open: the rail becomes the Workspace panel (the file, the tools, the variables), which folds and resizes.
   - On a phone: bottom navigation.
   - The orb and the small orb beside the question follow the work: thinking, analysing, done, or an error.
   - Glass that bends light at its rim (Chromium), catches the pointer, and steps down where it is slow or not wanted.
   Nothing here answers a question or computes a number. Needs core.js, analyse.js (T), chat.js (FileChat), workbench.js.
   Loaded last. */
(() => {
  const root = document.documentElement, still = matchMedia("(prefers-reduced-motion: reduce)"), calm = matchMedia("(prefers-reduced-transparency: reduce)"), phone = matchMedia("(max-width: 740px)");
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ICON = { home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z", data: "M5 6.500C5 5 8 4 12 4s7 1 7 2.500S16 9 12 9 5 8 5 6.500zM5 6.500v11C5 19 8 20 12 20s7-1 7-2.500v-11M5 12c0 1.500 3 2.500 7 2.500s7-1 7-2.500", explore: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.500 8.500l-2 5-5 2 2-5z", model: "M4 20V4M4 20h16M7.500 15.500l9-8M8 11h0M12 14.500h0M13.500 8h0M17 11h0", analyst: "M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4.500 4v-4H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8.500 9h7M8.500 12h4", bars: "M5 20v-7M10 20V9M15 20v-9M20 20V5", report: "M7 3.500h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20zM14 3.500V8h4M9.500 12.500h6M9.500 16h4", globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18", fold: "M4.500 5.500h15v13h-15zM9.500 5.500v13" };
  const table = () => typeof T !== "undefined" && T && FileChat.S.kind === "table", studio = $(".studio");

  /* ---------- the orb ---------- */
  const sig = $(".studio-signature"), cv = $("#orb"); let ok = false;
  try { if (!root.classList.contains("lab")) { cv.hidden = false; ok = Orb.init(cv); } } catch (e) { console.warn("orb", e); }
  if (ok) sig.classList.add("orb-on"); else cv.hidden = true;                  // without WebGL the waves and the mark stay as they were
  const theme = () => Orb.theme(root.dataset.theme === "dark"); theme(); new MutationObserver(theme).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  const mini = el("span", "mini-orb"); mini.setAttribute("aria-hidden", "true"); mini.dataset.orb = ""; $("#fc-mic").prepend(mini);      // the orb is the microphone button; it turns while an answer is worked out
  /* the send button already knows when work is under way; the last answer says how it went */
  const go = $("#fc-go"); let was = "", tm; new MutationObserver(() => { const s = go.dataset.state; if (s === was) return; was = s; clearTimeout(tm); if (s === "stop") { Orb.set("think"); tm = setTimeout(() => Orb.set("run"), 700); } else { const last = $$("#fc-thread .msg.ai").pop(); Orb.set(last && last.querySelector(".note.blocked") ? "error" : "done"); } }).observe(go, { attributes: true, attributeFilter: ["data-state"] });
  Orb.set("idle");

  /* ---------- home: quick actions; the ones that need data open a file first and then go there ---------- */
  let next = null;
  const pane = id => { const b = $(`#ptabs button[data-t="${id}"]`); FileChat.view("explore"); if (b) b.click(); };
  const ACT = { explore: () => pane("pane-discover"), models: () => pane("pane-model"), report: () => Report.open() };
  const QUICK = [["analyze", "Analyze data", "bars"], ["explore", "Explore dataset", "explore"], ["models", "Run statistical models", "model"], ["report", "Generate report", "report"], ["research", "Start research", "globe"]];
  $("#os-quick").append(...QUICK.map(([k, t, i]) => { const b = el("button", ""); b.type = "button"; b.dataset.k = k; b.innerHTML = svg(ICON[i]); b.append(el("span", "", t)); b.onclick = () => { if (k === "research") { const r = $("#m-research"); if (r && r.getAttribute("aria-pressed") !== "true") r.click(); $("#fc-q").focus(); return; } next = k === "analyze" ? null : k; $("#file").click(); }; return b; }));
  $("#file").addEventListener("cancel", () => { next = null; });

  /* ---------- the Workspace panel: the file and its variables, under the tools ---------- */
  const sw = $("#view-switch"), box = el("div", ""); box.id = "os-vars"; let shown = null;
  const KIND = { num: "#", date: "D", cat: "A", text: "T" };
  function vars() {
    if (!table()) { box.replaceChildren(); shown = null; return; } if (shown === T) return; shown = T;
    const head = el("h3", "", "Variables"), ul = el("ul", ""); head.append(el("small", "", String(T.cols.length)));
    T.cols.slice(0, 200).forEach(c => { const li = el("li", ""), b = el("button", ""); b.type = "button"; b.title = c.label ? `${c.name}: ${c.label}` : c.name; b.append(el("i", "", c.p.idLike ? "ID" : KIND[c.kind] || "T"), el("span", "", c.name)); if (c.missing) b.append(el("em", "", `${c.missing.toLocaleString("en-US")} empty`)); b.onclick = () => { pane("pane-cols"); requestAnimationFrame(() => { const t = $$("#coltable tbody button[title]").find(x => x.title === c.name); if (t) { t.scrollIntoView({ block: "center" }); if (t.getAttribute("aria-expanded") !== "true") t.click(); } }); }; li.append(b); ul.append(li); });
    box.replaceChildren(head, ul);
    if (next) { const k = next; next = null; setTimeout(() => ACT[k](), 250); }
  }
  { const h = $("#rail-history"); if (h) h.before(box); }
  /* "Data" always shows the data: a tool opened from the panel is left behind, not kept under the tabs */
  { const d = $("#v-explore"); if (d) d.addEventListener("click", () => { if (root.classList.contains("wb") && table() && ["pane-sheet", "pane-dash", "pane-sql", "pane-code", "pane-codechat"].some(id => !document.getElementById(id).hidden)) pane("pane-cols"); }); }
  /* the panel folds to icons and widens by its edge */
  const LO = 176, HI = 340; let width = 220, open = true; try { width = +localStorage.getItem("studio-workspace-w") || 220; open = localStorage.getItem("studio-workspace") !== "fold"; } catch (e) { /* the usual size */ }
  const fold = el("button", ""); fold.type = "button"; fold.id = "rail-fold"; sw.prepend(fold);
  const grip = el("div", ""); grip.id = "rail-grip"; grip.tabIndex = 0; grip.setAttribute("role", "separator"); grip.setAttribute("aria-orientation", "vertical"); grip.setAttribute("aria-label", "Resize the workspace panel"); $(".pane > main").append(grip);
  const history = () => root.classList.contains("ns-on") && innerWidth < 1560;      // with History open the tools fold to icons, so the data keeps its room
  new MutationObserver(() => { if (seenHist !== history()) { seenHist = history(); size(); } }).observe(root, { attributes: true, attributeFilter: ["class"] }); let seenHist = history();
  function size(keep) { const wide = open && innerWidth >= 1180 && !history(); root.classList.toggle("ws-open", wide); root.style.setProperty("--rail-w", (wide ? width : 72) + "px"); fold.innerHTML = svg(ICON.fold); fold.append(el("span", "", "Workspace")); fold.setAttribute("aria-expanded", String(wide)); fold.setAttribute("aria-label", wide ? "Fold the workspace panel" : "Open the workspace panel"); fold.hidden = innerWidth < 1180; grip.setAttribute("aria-valuenow", width); if (keep) try { localStorage.setItem("studio-workspace-w", width); localStorage.setItem("studio-workspace", open ? "open" : "fold"); } catch (e) { /* this visit only */ } window.dispatchEvent(new Event("os-size")); }
  fold.onclick = () => { open = !open; size(true); };
  grip.onpointerdown = e => { grip.setPointerCapture(e.pointerId); $(".pane > main").classList.add("resizing"); }; grip.onpointermove = e => { if (!grip.hasPointerCapture(e.pointerId)) return; width = Math.max(LO, Math.min(HI, Math.round(e.clientX - $(".pane > main").getBoundingClientRect().left - 14))); size(); }; grip.onlostpointercapture = () => { $(".pane > main").classList.remove("resizing"); size(true); };
  grip.onkeydown = e => { const k = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (k) { e.preventDefault(); width = Math.max(LO, Math.min(HI, width + k)); size(true); } };
  addEventListener("resize", () => size()); size();

  /* ---------- the analyst column has a name and a state ---------- */
  const say = el("span", "os-analyst"); say.append(Object.assign(el("span", "mini-orb"), { ariaHidden: "true" }), el("b", "", "AI Analyst")); say.firstChild.dataset.orb = ""; { const bar = $(".studio-bar"); if (bar) bar.prepend(say); }

  /* ---------- phone: the menu down the right side; upright tablet: along the bottom ---------- */
  const nav = el("nav", ""); nav.id = "os-tabs"; nav.setAttribute("aria-label", "Sections"); nav.innerHTML = "<i></i>";
  const TAB = [["home", "Home", "home"], ["data", "Data", "data"], ["explore", "Explore", "explore"], ["models", "Models", "model"], ["chat", "Analyst", "analyst"]];
  nav.append(...TAB.map(([k, t, i]) => { const b = el("button", ""); b.type = "button"; b.dataset.k = k; b.innerHTML = svg(ICON[i]); b.append(el("span", "", t)); b.onclick = () => { if (k !== "home") $("#viewtabs").dispatchEvent(new Event("click")); if (k === "home") return $("#side-new").click(); if (k === "chat") return FileChat.view("chat"); if (FileChat.S.kind === "document") return FileChat.view("explore"); pane({ data: "pane-cols", explore: "pane-discover", models: "pane-model" }[k]); }; return b; }));
  document.body.append(nav);
  /* phone: the menu is out of the way until it is asked for. A button in the header names where you are; it opens the menu, and choosing closes it */
  const mb = el("button", ""), sbar = $(".slinks"); mb.type = "button"; mb.id = "os-menu"; mb.setAttribute("aria-controls", "os-tabs"); mb.setAttribute("aria-expanded", "false"); sbar.prepend(mb);
  const menu = (on, back) => { root.classList.toggle("menu-open", on); mb.setAttribute("aria-expanded", String(on)); if (!on && back) mb.focus(); };
  mb.onclick = () => { const on = !root.classList.contains("menu-open"); menu(on); if (on) { const c = $("[aria-current=page]", nav); if (c) c.focus({ preventScroll: true }); } };
  nav.addEventListener("click", e => { if (e.target.closest("button")) menu(false); });
  document.addEventListener("pointerdown", e => { if (root.classList.contains("menu-open") && !nav.contains(e.target) && !mb.contains(e.target)) menu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && root.classList.contains("menu-open")) menu(false, true); });
  function tabs() {
    const kind = FileChat.S.kind, has = kind === "table" || kind === "document", v = root.dataset.view, cur = !has ? "home" : v !== "explore" ? "chat" : !$("#pane-discover").hidden ? "explore" : !$("#pane-model").hidden ? "models" : "data";
    $$("button", nav).forEach(b => { b.disabled = b.dataset.k !== "home" && !has; b.hidden = kind === "document" && (b.dataset.k === "explore" || b.dataset.k === "models"); if (b.dataset.k === cur) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    const now = TAB.find(x => x[0] === cur); if (mb.dataset.k !== cur) { mb.dataset.k = cur; mb.innerHTML = svg(ICON[now[2]]) + `<span>${now[1]}</span><svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 8l4.5 4.5L14.5 8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`; mb.setAttribute("aria-label", `Menu. You are in ${now[1]}`); }
    if (!has && root.classList.contains("menu-open")) menu(false);
    const on = $("[aria-current=page]", nav), i = nav.firstChild; if (on && on.offsetWidth) { i.style.width = on.offsetWidth + "px"; i.style.height = on.offsetHeight + "px"; i.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`; }
  }
  /* the indicator under the data pane's tabs glides too */
  const pt = $("#ptabs"), ink = el("i", ""); ink.id = "pt-ink"; pt.append(ink);
  function glide() { const on = $$("#ptabs button[aria-pressed=true]").find(b => b.offsetWidth && b.dataset.t); ink.style.opacity = on ? 1 : 0; if (on) { ink.style.width = on.offsetWidth + "px"; ink.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`; ink.style.height = on.offsetHeight + "px"; } }
  let q = 0; const sync = () => { if (!q) q = requestAnimationFrame(() => { q = 0; vars(); tabs(); glide(); root.classList.toggle("os-file", studio.classList.contains("has-file")); }); };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["class", "data-view", "data-tool"] }); new MutationObserver(sync).observe(studio, { attributes: true, attributeFilter: ["class"] }); new MutationObserver(sync).observe(pt, { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] }); new MutationObserver(sync).observe($("#fc-file"), { childList: true, characterData: true, subtree: true }); new MutationObserver(sync).observe($("#work"), { attributes: true, attributeFilter: ["hidden"] }); new MutationObserver(sync).observe($("#coltable"), { childList: true });
  addEventListener("resize", sync); addEventListener("os-size", sync); sync();

  /* phone and tablet: ask from any screen */
  { const a = el("button", ""); a.type = "button"; a.id = "os-ask"; a.setAttribute("aria-label", "Ask about this data"); a.append(el("span", "", "Ask about this data…")); a.onclick = () => { FileChat.view("chat"); $("#fc-q").focus(); }; document.body.append(a); }
  /* a question of more than one line keeps the command bar open */
  { const t = $("#fc-q"), f = $("#fc-form"), soft = $("#wb-soft"); let tm = 0; const open = () => { clearTimeout(tm); f.classList.add("open"); };
    t.addEventListener("focus", open); if (soft) soft.addEventListener("click", open);
    f.addEventListener("focusout", () => { clearTimeout(tm); tm = setTimeout(() => { if (!f.contains(document.activeElement) && t.value.length < 40) f.classList.remove("open"); }, 200); }); }
  /* names for the buttons that show only a picture */
  for (const [id, name] of [["#fc-save", "Save or export"], ["#fc-clear", "Start this file's conversation again"], ["#fc-mic", "Ask by voice"], ["#m-deep", "Deep: a fuller explanation"]]) { const b = $(id); if (b) { b.title = b.title || name; if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", name); } }

  /* ⌘K, from anywhere */
  document.addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); if (root.dataset.tool === "codechat") FileChat.view("explore"); $("#fc-q").focus(); } });

  /* ---------- glass ---------- */
  const chromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some(b => /Chromium/.test(b.brand))), weak = (navigator.hardwareConcurrency || 8) <= 2 || (navigator.deviceMemory || 8) <= 2;
  const level = () => { root.dataset.fx = calm.matches ? "solid" : weak || phone.matches ? "lite" : "full"; }; level(); calm.addEventListener?.("change", level);
  const NS = "http://www.w3.org/2000/svg", defs = document.createElementNS(NS, "svg"); defs.setAttribute("width", 0); defs.setAttribute("height", 0); defs.setAttribute("aria-hidden", "true"); defs.style.position = "absolute"; document.body.append(defs);
  /* a displacement map that bends only the rim, as the edge of thick glass does */
  function lens(e, id) {
    const w = Math.round(e.offsetWidth), h = Math.round(e.offsetHeight); if (root.dataset.fx !== "full" || !chromium || w < 40 || h < 30 || w * h > 600000) { e.style.removeProperty("--lens"); return; }
    const r = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0, h / 2), rim = 18, k = .5, W = Math.ceil(w * k), H = Math.ceil(h * k), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const px = (x + .5) / k - w / 2, py = (y + .5) / k - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r), ox = Math.max(qx, 0), oy = Math.max(qy, 0), l = Math.hypot(ox, oy), d = r - l - Math.min(Math.max(qx, qy), 0); let nx = 0, ny = 0; if (l > 0) { nx = ox / l * Math.sign(px); ny = oy / l * Math.sign(py); } else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py); const s = d < rim ? Math.pow(1 - Math.max(d, 0) / rim, 2.2) : 0, i = (y * W + x) * 4; im.data[i] = 128 - nx * s * 127; im.data[i + 1] = 128 - ny * s * 127; im.data[i + 2] = 128; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); let f = document.getElementById(id); if (!f) { f = document.createElementNS(NS, "filter"); f.id = id; f.setAttribute("color-interpolation-filters", "sRGB"); f.setAttribute("filterUnits", "userSpaceOnUse"); defs.append(f); } for (const [a, v] of [["x", 0], ["y", 0], ["width", w], ["height", h]]) f.setAttribute(a, v);
    f.innerHTML = `<feImage href="${c.toDataURL()}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b"/><feDisplacementMap in="b" in2="m" scale="30" xChannelSelector="R" yChannelSelector="G" result="d"/><feColorMatrix in="d" type="saturate" values="1.6"/>`; e.style.setProperty("--lens", `url(#${id})`);
  }
  const wait = new Map(), ro = new ResizeObserver(es => es.forEach(({ target: t }) => { clearTimeout(wait.get(t)); wait.set(t, setTimeout(() => lens(t, "lens-" + t.id), 120)); })); ro.observe($("#fc-form"));
  let pend = null; document.addEventListener("pointermove", e => { if (e.pointerType === "touch" || root.dataset.fx !== "full") return; const first = !pend; pend = e; if (first) requestAnimationFrame(() => { const g = pend.target.closest && pend.target.closest(".composer,.navside,#view-switch,.studio"); if (g) { const b = g.getBoundingClientRect(); g.style.setProperty("--mx", pend.clientX - b.left + "px"); g.style.setProperty("--my", pend.clientY - b.top + "px"); } pend = null; }); }, { passive: true });
})();
