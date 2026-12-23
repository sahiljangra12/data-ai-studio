/* Data AI Studio: the workbench, the studio's own layout for a wide screen with a file open.

   The data is in the middle. A tool rail on the left opens the tools on it (the overview, Code chat, Python, R, Stata,
   Excel, SQL, Dashboard) and past work (History). Everything asked is answered as a card in the results column on the
   right, and one command bar along the bottom serves every tool: it has a switch for who should do the work (the AI, or
   Python, R, Stata or Excel), so a request in plain words can be answered as that software's code and its result.
   workspace.js decides when the workbench is on (class "wb" on <html>); this file moves the tab switch into the rail,
   adds the rail's extra buttons and the command bar's switch, and runs a command given to a software.
   Needs core.js ($, el), chat.js (FileChat), code.js (Code), sheet.js (Sheet). Sets Workbench. */
const Workbench = (() => {
  const root = document.documentElement, sw = $("#view-switch"), main = $(".pane > main"), bar = $(".sbar"), form = $("#fc-form"), q = $("#fc-q");
  if (!sw || !main || !form) return {};
  const SOFT = { ai: "AI", python: "Python", r: "R", stata: "Stata", excel: "Excel" };
  const BADGE = { python: "Py", r: "R", stata: "St", excel: "Xl" };
  const svg = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = { codechat: svg('<path d="M9 8l-4 4 4 4M15 8l4 4-4 4"/>'), sql: svg('<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>'), dash: svg('<rect x="4" y="4" width="7" height="9" rx="1.5"/><rect x="13" y="4" width="7" height="5" rx="1.5"/><rect x="13" y="11" width="7" height="9" rx="1.5"/><rect x="4" y="15" width="7" height="5" rx="1.5"/>'), history: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>') };
  let soft = "ai", busy = false, askHint = "";

  /* ---------- the rail ---------- */
  Object.entries(BADGE).forEach(([k, t]) => { const b = $("#v-" + k); if (b) b.dataset.ic = t; });   // drawn by the stylesheet, so the tab's text stays its name
  { const b = $("#v-codechat"); if (b && !b.querySelector("svg")) b.insertAdjacentHTML("afterbegin", ICON.codechat); }
  const more = el("div", ""); more.id = "rail-more";
  const extra = (id, label, icon, go) => { const b = el("button", ""); b.type = "button"; b.id = id; b.innerHTML = icon; b.append(el("span", "", label)); b.onclick = go; more.append(b); return b; };
  const bSql = extra("rail-sql", "SQL", ICON.sql, () => FileChat.view("sql")), bDash = extra("rail-dash", "Dashboard", ICON.dash, () => FileChat.view("dash"));
  const bHist = extra("rail-history", "History", ICON.history, () => { const o = $("#side-open"); if (o) o.click(); });
  sw.append(more);
  { const c = $("#v-chat"); if (c) c.addEventListener("click", () => { if (root.classList.contains("wb")) { pick("ai", true); q.focus({ preventScroll: true }); } }); }
  { const b = $('#ptabs button[data-t="pane-code"]');                                    // on the workbench this tab is SPSS: the others have the rail
    const name = () => { if (root.classList.contains("wb")) b.setAttribute("aria-label", "SPSS"); else b.removeAttribute("aria-label"); };
    if (b) { name(); new MutationObserver(name).observe(root, { attributes: true, attributeFilter: ["class"] });
      b.addEventListener("click", e => { if (e.isTrusted && root.classList.contains("wb")) setTimeout(() => { const m = $('#cd-modes button[data-m="spss"]'); if (m) m.click(); }, 0); }); } }
  function place() {                                                    // the switch lives in the rail on the workbench, in the top bar otherwise
    const on = root.classList.contains("wb");
    if (on && sw.parentNode !== main) main.append(sw);
    else if (!on && sw.parentNode !== bar) bar.insertBefore(sw, bar.querySelector(".slinks"));
    more.hidden = !on;
    const c = $("#v-chat"), x = $("#v-explore"), doc = FileChat.S.kind === "document";                                 // on the rail these two are "Ask AI" and "Data"
    if (c) { if (on) c.setAttribute("aria-label", "Ask AI"); else c.removeAttribute("aria-label"); }
    if (x) x.setAttribute("aria-label", on && !doc ? "Data" : x.lastChild.textContent);
    const tool = root.dataset.tool || "";
    bSql.setAttribute("aria-pressed", String(tool === "sql")); bDash.setAttribute("aria-pressed", String(tool === "dash"));
    bSql.hidden = bDash.hidden = !(typeof T !== "undefined" && T && FileChat.S.kind === "table");
    bHist.setAttribute("aria-pressed", String(root.classList.contains("ns-on")));
    if (tool !== lastTool) { lastTool = tool; pick(tool === "excel" ? tool : "ai", true); }   // a console has its own box for code; beside it the command bar asks the AI. The sheet is asked from the bar
  }
  let lastTool = "";

  /* ---------- the command bar: who does the work ---------- */
  const sel = el("div", ""); sel.id = "wb-soft"; sel.setAttribute("role", "radiogroup"); sel.setAttribute("aria-label", "Who does the work");
  Object.entries(SOFT).forEach(([k, v]) => { const b = el("button", "", v); b.type = "button"; b.dataset.s = k; b.setAttribute("role", "radio"); b.onclick = () => { pick(k); q.focus(); }; sel.append(b); });
  form.querySelector(".cleft").prepend(sel);
  function pick(s, quiet) {
    if (soft === "ai" && s !== "ai") askHint = q.placeholder;
    soft = s; sel.querySelectorAll("button").forEach(b => { const on = b.dataset.s === s; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    form.dataset.soft = s;
    if (s !== "ai") q.placeholder = `Tell ${SOFT[s]} what to do in plain words, or type ${s === "excel" ? "a formula" : "code"}…`;
    else if (askHint && /^Tell (Python|R|Stata|Excel) /.test(q.placeholder)) q.placeholder = askHint;
  }
  pick("ai", true);

  async function run(text, s) {
    const said = String(text || "").trim(); if (!said || busy) return;
    busy = true; q.value = ""; q.style.height = "";
    const thread = $("#fc-thread"), mk = role => { const m = el("div", `msg ${role}`), col = el("div", "col"), b = el("div", "bubble"); if (role === "ai") m.append(Object.assign(el("span", "avatar", "AI"), { ariaHidden: "true" })); col.append(b); m.append(col); thread.append(m); return { m, b }; };
    const mine = mk("user"); mine.b.textContent = said;
    const ai = mk("ai"); ai.m.classList.add("wb-card");
    const who = el("div", "cc-who"), body = el("div", "cc-body"), status = el("p", "cc-status", `${SOFT[s]} is working…`);
    who.append(el("span", "cc-badge", SOFT[s])); ai.b.append(who, body, status);
    thread.scrollTop = mine.m.offsetTop - 8;
    try {
      if (s === "excel") await Sheet.chat(said, body, t => run(t, s));
      else {
        const e = await Code.chat(said, s, body, status, t => run(t, s));
        if (e && e._code) { const open = el("button", "linkish cc-open", `Edit this code in the ${SOFT[s]} tool`); open.type = "button"; open.onclick = () => $("#v-" + s).click(); body.append(open); }
      }
      if (!body.childElementCount) body.append(el("p", "cc-none", "Nothing came back for that. Try naming the column you mean."));
    } catch (e) { body.append(el("p", "cc-none", e.message || String(e))); }
    finally { status.remove(); busy = false; thread.scrollTop = mine.m.offsetTop - 8; }                   // the answer is read from its question down
  }
  /* a command for a software is caught before the chat sees it */
  document.addEventListener("submit", e => {
    if (e.target !== form || soft === "ai" || !root.classList.contains("wb") || typeof T === "undefined" || !T || FileChat.S.kind !== "table" || FileChat.S.busy) return;
    e.preventDefault(); e.stopPropagation(); run(q.value, soft);
  }, true);

  /* the command bar's height, so the panes above end where it begins */
  const ask = $(".askbar"); if (ask && "ResizeObserver" in window) new ResizeObserver(() => root.style.setProperty("--ask-h", Math.ceil(ask.getBoundingClientRect().height) + "px")).observe(ask);
  new MutationObserver(place).observe(root, { attributes: true, attributeFilter: ["class", "data-tool", "data-view"] });
  new MutationObserver(place).observe($("#viewtabs"), { attributes: true, attributeFilter: ["hidden"] });
  place();
  return { pick, run, soft: () => soft };
})();
