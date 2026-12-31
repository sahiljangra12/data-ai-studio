/* Research audit: the door. This small file is all that loads with the page. It holds the switches, the places where the audit can be
   opened, and the sentences that ask for it. The rest (audit-core.js, audit-ui.js, audit.css, the engine) loads when it is first used.

   With REPLICAUDIT_ENABLED false, which is how it is published, this file adds nothing to the studio and stops. One person can look at it
   before that on their own browser: open the studio with ?audit=preview (and ?audit=off to end it).
   Checking runs in this browser only (audit-core.js says how). Nothing here sends a file, a number or a question anywhere. */
const Audit = (() => {
  const FLAGS = {
    REPLICAUDIT_ENABLED: false,          // the audit as a whole
    PRIVATE_EXECUTION: false,            // run Python, R and Stata files of a package, in a sandbox in this browser
    PACKAGE_DOWNLOADS: false,            // offer to fetch open-source packages that a script needs (asked each time; only names go out)
    PUBLIC_REGISTRY_SUBMISSION: false    // show the way to the public ReplicAudit registry (a separate website; nothing is sent from here)
  };
  /* Planned, not built. They cannot be switched on, because there is no code behind them: integration/COMMERCIAL_READINESS.md */
  const NOT_BUILT = { CLOUD_PROCESSING: "a private server with isolated workers", AI_RECONSTRUCTION: "a private AI service and a benchmark of it", LICENSED_SOFTWARE: "a bridge to Stata, SAS or SPSS on the person's computer", TEAM_COLLABORATION: "accounts and a database with access rules", BILLING: "accounts, a payment provider and the owner's approval" };
  const LIMITS = { files: 5000, fileMB: 300, packageMB: 600, pdfPages: 120, minutes: 5, minutesMax: 30, keepMB: 200, audits: 60 };
  const self = document.currentScript;
  try { const q = new URLSearchParams(location.search).get("audit"); if (q === "preview") localStorage.setItem("studio-audit-preview", "on"); if (q === "off") localStorage.removeItem("studio-audit-preview"); } catch (e) { /* as published */ }
  let preview = false; try { preview = localStorage.getItem("studio-audit-preview") === "on"; } catch (e) { /* as published */ }
  if (preview) { FLAGS.REPLICAUDIT_ENABLED = FLAGS.PRIVATE_EXECUTION = FLAGS.PACKAGE_DOWNLOADS = FLAGS.PUBLIC_REGISTRY_SUBMISSION = true; }
  Object.freeze(FLAGS); const on = FLAGS.REPLICAUDIT_ENABLED && typeof Lab !== "undefined" && Lab.on;
  if (!on) return { on: false, FLAGS, NOT_BUILT, read: () => null };

  /* ---------- the parts, on first use ---------- */
  let parts = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error("The audit could not be loaded. Check the connection and try again.")); }; document.head.append(s); });
  const load = () => parts || (parts = (async () => { const css = document.createElement("link"); css.rel = "stylesheet"; css.href = self.dataset.partCss; document.head.append(css); await script(self.dataset.partCore); await script(self.dataset.partUi); return AuditUI; })().catch(e => { parts = null; throw e; }));

  /* ---------- what a sentence asks for. Null leaves it to the rest of the studio ---------- */
  const PAPER = "(?:paper|article|manuscript|study|preprint|research|publication|thesis)", THING = `(?:${PAPER}|results?|findings|estimates?|numbers|coefficients?|regressions?|tables?\\s+[A-Z]?\\d+|figures?|confidence intervals?|standard errors?|p-?values?|statistics|analysis|package|calculations?)`;
  function read(q, has = {}) {
    q = String(q || "").trim(); if (!q || q.length > 400 || /^\s*(?:what (?:is|are|does)|how (?:do|does|can|should) (?:i|you|one|people|we)\b|define|explain what)\b/i.test(q)) return null;
    const open = has.audit, doc = has.doc, any = open || doc || has.table, table = /\btable\s+([A-Z]?\d+[a-z]?)\b/i.exec(q), t = table ? table[1].toUpperCase() : null, theirs = new RegExp(`\\b(?:the|this|that|these|those|my|our|their|its|an?|authors?'?|reported|published|uploaded)\\b[^.?!]{0,40}\\b${PAPER}\\b`, "i").test(q);
    if (/\b(?:reproducibility|replication|verification|audit)\s+(?:report|package)\b/i.test(q) && /\b(?:generate|make|create|write|download|give|export|prepare|build|save|get)\b/i.test(q)) return { do: "report", pack: /\bpackage\b/i.test(q) };
    if (/\bverify\s+(?:this|my|the|these)\s+(?:last\s+|latest\s+)?(?:results?|model|regression|answer|estimates?)\b/i.test(q) && has.model && !theirs) return { do: "result" };
    if (/\b(?:check|verify)\b[^.?!]{0,60}\b(?:my|this)\s+(?:analysis|regression|results?|model)\b/i.test(q) && has.model && !open) return { do: "result" };
    if (/\bwhy\b[^.?!]{0,80}\b(?:differ\w*|not match\w*|disagree\w*|not the same)\b/i.test(q) && (theirs || open)) return { do: "why", table: t };
    if (/\b(?:cluster(?:ed|ing)?|robust|heteroske\w+)\b/i.test(q) && /\b(?:authors?|paper|they|table|reported)\b/i.test(q) && /\b(?:check|whether|did|used?|verify|were|are|is)\b/i.test(q) && any) return { do: "errors", table: t };
    if (/\b(?:possible|potential|any|the)?\s*(?:statistical|numerical|arithmetic|reporting)\s+(?:mistakes?|errors?|inconsistenc\w+)\b/i.test(q) && /\b(?:find|check|look|are there|spot|detect|search)\b/i.test(q) && (doc || open)) return { do: "consistency", table: t };
    if (/\b(?:check|verify|are)\b[^.?!]{0,40}\b(?:confidence intervals?|p-?values?|significance (?:stars|marks)|standard errors?)\b/i.test(q) && (doc || open)) return { do: "consistency", table: t };
    if (/\breproduce\b|\breplicate\b|\brerun the (?:paper|authors)|\bre-?run (?:the )?authors/i.test(q) && (t || new RegExp(`\\b${THING}\\b`, "i").test(q) || /\b(?:stata|r|python|do-file|code|script)\b/i.test(q)) && (any || theirs || t)) return { do: "run", table: t };
    if (/\bcompare\b/i.test(q) && theirs && /\b(?:data(?:set|file)?|table|file|results?|package|code)\b/i.test(q) && any) return { do: "verify", table: t };
    if (/\b(?:verify|audit|fact-?check|double-?check)\b/i.test(q) && (theirs || t) || /\bcheck\b/i.test(q) && theirs && /\b(?:correct|right|accura\w+|submit|reproducib\w+|valid|statistic\w*|errors?|mistakes?)\b/i.test(q)) return { do: "verify", table: t };
    if (/\bcheck\b[^.?!]{0,60}\bregression (?:results?|table|estimates?)\b/i.test(q) && (doc || open)) return { do: "verify", table: t };
    return null;
  }
  const S = () => FileChat.S, lastModel = () => S().log.filter(t => t.model).pop() || null;
  const state = () => ({ doc: S().kind === "document" || typeof Files !== "undefined" && Files.docs().length > 0, table: S().kind === "table" && !!T, model: !!lastModel(), audit: Lab.read("studio-audit-of", {})[Lab.active() || "none"] || null });
  const ask = q => { try { return read(q, state()); } catch (e) { console.warn("audit", e); return null; } };
  /* the turn in the conversation. A failure here is an answer that says so; the studio goes on */
  async function turn(f, box, say, question) { try { say("Opening the research audit."); const ui = await load(); return await ui.turn(f, box, say, question); } catch (e) { console.warn("audit", e); return { none: true, text: `The research audit is not available right now. ${/\.$/.test(e.message || "") ? e.message : ""} Everything else in the studio works as before.`, next: [] }; } }

  /* ---------- where it is offered: menus, result cards and Explore, with the studio's own controls ---------- */
  const open = o => load().then(ui => ui.open(o)).catch(e => Lab.toast(e.message)), verifyThis = () => FileChat.ask("Verify this result");
  Lab.pages.audit = h => { h.setAttribute("aria-label", "Research audit"); const w = el("div", "lp"); w.append(el("p", "small mut", "Opening the research audit…")); h.append(w); load().then(ui => { if (h.dataset && document.documentElement.dataset.page === "audit") ui.page(h); }).catch(e => { w.replaceChildren(el("h1", "", "Research audit"), el("p", "", `${e.message} The rest of the studio works as usual.`), Lab.btn("Try again", "", () => Lab.go("audit"), "main")); }); };
  Lab.hooks.project.push((c, here) => here && ["Verify research", "check", () => open({ from: "project" }), { note: "Paper, data and code, checked in this browser" }]);
  Lab.hooks.exports.push(() => state().audit ? ["Research audit", ["Audit report", "check", () => open({ report: true }), { note: "PDF, Word, LaTeX, web page, evidence" }]] : []);
  Lab.hooks.result.push((box, a) => { if (a.t.model) box.append(Lab.btn("Verify this result", "check", verifyThis)); });
  Lab.hooks.verify.push(c => { const s = el("div", "cv-acts"); s.append(Lab.btn("Verify research", "check", () => open({ from: "project" })), el("span", "small mut", "Check a paper against its data and code, or this work before you submit it.")); c.append(s); });
  Lab.flows.push({ id: "audit", cat: "Research", t: "Verify research", d: "Runs a paper's code in a sandbox in this browser, compares every reported estimate at its printed precision and shows the evidence. Nothing is uploaded.", need: "A paper, its data and code, or a table", out: "Findings with evidence, report, package", eg: "Does Table 3 follow from the authors' code?", who: ["Researcher", "Professor", "Student", "Data scientist"], free: true, go: () => open({}) });
  Lab.sources.push(() => [["Verify research", "Research", "check", () => open({})]]);
  if (/^#\/audit\b/.test(location.hash)) addEventListener("load", () => setTimeout(() => Lab.go("audit", true), 0));
  return { on: true, FLAGS, NOT_BUILT, LIMITS, preview, read, ask, turn, open, load, lastModel };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Audit;
