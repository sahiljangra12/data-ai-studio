/* Data AI Studio: the Intelligence Engine's judgement about a request while a table is open. chat.js asks it four things:

   Intel.general(q, cols)      is this a general question (a concept, a fact, something to write) that the table has no part in?
                               Exact rules only; when they are not sure the answer is false and the usual path goes on.
   Intel.intent(q)             the trained intent model (model/intent.json, 44 KB): used only after the rules AND the built-in reader
                               could not place a question, and only when it is at least 90% sure.
   Intel.read(q, ctx)          a causal design (difference in differences, instrumental variables), a comparison of the models
                               fitted so far, or "can we interpret this causally?"; null for anything else.
   Intel.run(ask, api)         does it: every figure is computed by stata.py on this device. Nothing here calls an AI model.

   read(), general() and features() have no dependencies (tools/data-ai-studio/check_intel.mjs runs them under Node). */
const Intel = (() => {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flat = s => " " + String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const named = (q, cols) => { const f = flat(q); return cols.filter(c => { const n = flat(c.name); return n.trim() && (f.includes(n) || f.includes(n.trimEnd() + "s ")); }); };
  const HERE = /\b(?:my|our|this|these|here|the (?:data(?:set| set)?|table|file|sheet|spreadsheet|columns?|rows?|variables?|values|numbers|records?|results?|model|regression|chart|graph|above)|(?:in|of|from) (?:it|the data|the table)|dataset|column|rows?)\b/i;
  const TERMS = /\b(?:heteroske?da?sticity|homoske?da?sticity|auto ?correlation|multi ?coll?inn?earity|endogene?ity|exogene?ity|confound\w*|instrumental variables?|two[- ]stage least squares|2sls|diff(?:erence)?s?[- ]in[- ]diff(?:erence)?s?|regression discontinuity|propensity scores?|synthetic controls?|(?:fixed|random|mixed)[- ]effects?|panel data|parallel trends?|central limit theorem|law of large numbers|bayes\w*|priors?|posteriors?|likelihood|type (?:1|2|i|ii|one|two) errors?|statistical power|power analysis|effect sizes?|null hypothes[ie]s|p[- ]?values?|confidence intervals?|bootstrap\w*|cross[- ]validation|over ?fitting|regulari[sz]ation|lasso|ridge regression|logistic regression|random forests?|gradient (?:boosting|descent)|neural networks?|machine learning|deep learning|odds ratios?|hazard ratios?|r[- ]squared|standard errors?|degrees of freedom|stationarity|unit roots?|cointegration|simpson'?s paradox|(?:selection|survivorship|omitted variable) bias|causal inference|counterfactuals?|correlation and causation|causation and correlation|randomi[sz]ed controlled trials?|t-?tests?|anova|chi-?squared? tests?)\b/i, NAMED = /^(?:gdp|gross domestic product|inflation)$/i;
  const LEAD = /^(?:what(?:'?s| is| are| does| do)|explain|define|describe|tell me about|teach me|why|who|whose|when|where|how (?:does|do|is|are|can|could|should|to)|which|is|are|does|do|difference between|the difference between|meaning of|intuition (?:for|behind)|give me an? (?:example|intuition))\b/i;
  /* the question asks what a term means; "is x different between a and b? t-test" only names a method to use */
  const MEANING = /^(?:what(?:'?s| is| are| does| do)|explain|define|describe|tell me about|teach me|why|when (?:should|do|does|is|to)|how (?:does|do|is|are|can|could|should|to)|difference between|the difference between|meaning of|intuition (?:for|behind)|give me an? (?:example|intuition))\b/i;
  const MAKE = /^(?:write|compose|draft|invent|imagine|translate|proofread|rewrite|paraphrase|brainstorm|recommend|suggest|give me|tell me|list|plan|help me (?:write|plan|with))\b/i;
  const PIECE = /\b(?:poems?|haikus?|limericks?|songs?|stor(?:y|ies)|jokes?|riddles?|essays?|e-?mails?|letters?|speech(?:es)?|toasts?|tweets?|posts?|slogans?|names? for|recipes?|(?:tips|ideas|reasons|questions|facts|quotes) (?:for|about|on|to)|itinerary|cover letter|abstract about|(?:python|javascript|java|r|c\+\+|bash|sql|css|html) (?:function|script|class|program|code|snippet|query|page)|(?:function|script|program|regex|regular expression|query) (?:that|to|which|for))\b/i;
  const tidy = q => String(q).trim().replace(/[’‘]/g, "'").replace(/^(?:hey|hi|hello|ok(?:ay)?|so|well|um+)[,!]?\s+/i, "").replace(/^(?:please|pls|kindly)\s+/i, "").replace(/^(?:can|could|would|will) you (?:please )?(?:help me (?:to )?understand|explain(?: to me)?|tell me|describe|define|give me|write|show me)\b/i, m => m.replace(/^(?:can|could|would|will) you (?:please )?/i, "").replace(/^help me (?:to )?understand/i, "explain")).replace(/^(?:i (?:want|would like|'d like) to (?:know|understand)|i don'?t (?:understand|get)|do you know)\s+/i, "explain ").replace(/^what[' ]?s\b/i, "what is").replace(/^(?:waht|wat|wht)\b/i, "what").replace(/^who[' ]?s\b/i, "who is");
  /* "run a regression", "average sales": an instruction to compute is never general */
  const DO = /^(?:run|fit|estimate|regress|compute|calculate|test|instrument|cluster|control|add|use|compare|show|plot|draw|chart|count|sum|total|average|mean|median|max|min|sort|filter|delete|drop|remove|rename|fill|keep|replace|convert|forecast|predict)\b/i;
  function general(question, cols) {
    const q = tidy(question), hit = named(q, cols || []);
    if (!q || DO.test(q) || /[=<>]/.test(q) || /^\s*(?:sql\s*:|select\b)/i.test(q)) return false;
    const inField = /\b(?:in (?:statistics|econometrics|economics|general|theory|research|machine learning|maths?|plain english|simple (?:words|terms))|generally|as a concept)\b/i.test(q);
    if (MAKE.test(q) && PIECE.test(q) && !HERE.test(q) && !hit.length) return true;
    if (HERE.test(q)) return false;
    if (hit.length) {                                              // a word of the question is also a column: general only when it says so, or the column's name is itself the term asked about
      if (inField && LEAD.test(q)) return true;
      return /^(?:what (?:is|are|does)|define|explain|meaning of)\b/i.test(q) && hit.length === 1 && new RegExp(`^(?:what (?:is|are)|define|explain|meaning of) (?:an? |the )?${esc(flat(hit[0].name).trim())}s?[?.! ]*$`, "i").test(q.replace(/_/g, " ")) && (TERMS.test(hit[0].name.replace(/_/g, " ")) || NAMED.test(hit[0].name.replace(/_/g, " ")));
    }
    if (TERMS.test(q) && !/\b(?:of|for|in|across|by|per|between) (?:each|every|all|the (?:two|groups?))\b|\bper [a-z]+\b/i.test(q) && (MEANING.test(q) || /\b(?:explained|meaning|definition|mean)\b[^a-z]*(?:for beginners|simply)?[?.! ]*$/i.test(q)) && !/\b(?:is|are) there\b|\bby\s+\w+\s*\??$/i.test(q)) return true;
    return false;
  }

  /* ---------- the intent model: the same hashing as tools/sahil-lab-data-ai/intent/train_intents.py ---------- */
  const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
  function features(text, dim) {
    const w = String(text).toLowerCase().replace(/[’']/g, "").match(/[a-z0-9]+/g) || [], out = new Set();
    w.forEach((x, i) => { out.add(fnv("w:" + x) % dim); const p = "^" + x + "$"; if (i + 1 < w.length) out.add(fnv("b:" + x + " " + w[i + 1]) % dim); for (let k = 0; k < p.length - 2; k++) out.add(fnv("c:" + p.slice(k, k + 3)) % dim); });
    if (w.length) out.add(fnv("s:" + w[0]) % dim);
    return [...out];
  }
  let model = null, loading = null;
  function use(m) { const b = atob(m.weights), W = new Int8Array(b.length); for (let i = 0; i < b.length; i++) W[i] = b.charCodeAt(i) << 24 >> 24; return (model = { ...m, W }); }
  const load = () => loading || (loading = fetch("model/intent.json").then(r => (r.ok ? r.json() : null)).then(m => (m ? use(m) : null)).catch(() => { loading = null; return null; }));
  function score(text) {
    if (!model) return null; const f = features(text, model.dim), v = 1 / Math.sqrt(Math.max(1, f.length)), z = model.labels.map((_, k) => { let s = model.bias[k]; for (const j of f) s += model.W[k * model.dim + j] * model.scale * v; return s; }), top = Math.max(...z), e = z.map(x => Math.exp(x - top)), t = e.reduce((a, b) => a + b, 0);
    return Object.fromEntries(model.labels.map((l, k) => [l, e[k] / t]));
  }
  async function intent(q, cols) { if (HERE.test(q) || named(q, cols || []).length) return null; await load(); const p = score(q); if (!p) return null; const [label, conf] = Object.entries(p).sort((a, b) => b[1] - a[1])[0]; return { label, conf }; }

  /* ---------- reading a design ---------- */
  const DID = /\bdiff(?:erence)?s?[- ]in[- ]diff(?:erence)?s?\b|\bdiff-?n-?diff\b|\btwfe\b|\bdid\s+(?:analysis|regression|estimat\w*|model|design|of|on|for|with)\b/i, DID2 = /\bDiD\b|\bDID\b/;
  const IV = /\binstrument(?:s|ing|ed|al)?\b|\b2sls\b|\btwo[- ]stage least squares\b|\bivregress\b/i, IV2 = /\bIV\b/;
  const ASKS = /^(?:what|which|why|who|when|where|how (?:does|do|is|are|can|should|to)|explain|define|describe|tell me about|is|are|does|do|can|could|should|difference between)\b/i;
  const COMPARE = /\b(?:compare|contrast|comparison of|which(?: one)? (?:of )?|difference between|side by side)\b/i, MODELS = /\b(?:both|two|all|these|those|the|three|my|previous|which)\b[^.?!]{0,25}\b(?:models?|regressions?|specifications?|results|fits?)\b/i;
  const CAUSE = /\bcausal(?:ly|ity)?\b|\bcausation\b|\bcause(?:s|d)?\b|\bcausal effect\b/i;
  const CTL = /\b(?:controlling for|adjusting for|adjusted for|with controls?(?: for)?|and controls?(?: for)?|control(?:s)?(?: variables?)?(?: are|:| for)|including)\s+(.+?)(?=,?\s+(?:and\s+)?(?:with|using|use|cluster\w*|robust|standard errors)\b|[.;?]|$)/i;
  const CLUST = /\bcluster(?:ed|ing)?\s+(?:the\s+)?(?:standard errors\s+|errors\s+|s\.?e\.?s?\s+)?(?:by|on|at)\s+(?:the\s+)?([\w.]+)/i;
  const stop = "(?=,|;|\\.|\\?|$|\\s+(?:with|using|as|and (?:estimate|find|see|test|report|cluster|control|use)|to (?:estimate|find|see|get)|on|controlling|adjusting|robust|cluster\\w*|for)\\b)";
  /* ctx: { cols, find(words) -> columns, models, last } */
  function read(question, ctx) {
    const q = String(question).trim().replace(/[’‘]/g, "'"), l = tidy(q);
    const robust = /\b(?:robust|heterosc?k?edastic\w*|huber|white|hc1)\b/i.test(q), cl = CLUST.exec(q), cluster = cl ? ctx.find(cl[1])[0] || null : null;
    if ((DID.test(q) || DID2.test(q)) && !general(q, ctx.cols) && !(ASKS.test(l) && !named(q, ctx.cols).length)) return { kind: "did", q, robust, cluster, twfe: /\b(?:two[- ]way|twfe|fixed[- ]effects?)\b/i.test(q) };
    if ((IV.test(q) || IV2.test(q)) && !general(q, ctx.cols) && (/\binstrument(?:s|ing|ed)?\b/i.test(q) || !ASKS.test(l)) && !(ASKS.test(l) && named(q, ctx.cols).length < 2)) {
      const s = q.replace(CLUST, "").replace(/\s+/g, " "), pick = re => { const m = re.exec(s); return m ? m.slice(1).find(Boolean).trim() : ""; };
      let z = pick(new RegExp(`\\binstrument(?:ing|ed)?\\s+(?:for\\s+)?(?:[\\w.]+(?:\\s[\\w.]+)??)\\s+(?:with|by|using)\\s+(.+?)${stop}`, "i")) || pick(new RegExp(`\\busing\\s+(?:the\\s+)?(.+?)\\s+as\\s+(?:an?\\s+|the\\s+)?instruments?\\b`, "i")) || pick(/\b(?:with|and)\s+([\w. ,]+?)\s+as\s+(?:an?\s+|the\s+)?instruments?\b/i) || pick(/\b([\w.]+)\s+as\s+(?:an?\s+|the\s+)?instruments?\b/i) || pick(new RegExp(`\\binstrumented\\s+(?:with|by|using)\\s+(.+?)${stop}`, "i")) || pick(new RegExp(`\\binstruments?\\s*(?:is|are|:|=)\\s*(.+?)${stop}`, "i")) || pick(new RegExp(`\\bwith\\s+instruments?\\s+(.+?)${stop}`, "i"));
      let x = pick(/\binstrument(?:ing)?\s+(?:for\s+)?([\w.]+(?:\s[\w.]+)??)\s+(?:with|by|using)\b/i) || pick(/\binstruments?\s+for\s+([\w.]+)/i) || pick(/\b([\w.]+)\s+(?:is\s+)?instrumented\s+(?:with|by|using)\b/i), y = "";
      const on = /\b(?:of|regress|model)\s+([\w.]+(?:\s[\w.]+)??)\s+on\s+(.+?)(?=,|;|\.\s|\?|$|\s+(?:with|using|instrument\w*|controlling|adjusting|robust|cluster\w*|and)\b)/i.exec(s), eff = /\beffects?\s+(?:of\s+([\w.]+(?:\s[\w.]+)??)\s+)?on\s+([\w.]+(?:\s[\w.]+)??)(?=,|;|\.|\?|$|\s+(?:with|using|instrument\w*|controlling|adjusting|robust|cluster\w*|and)\b)/i.exec(s);
      if (eff) { y = eff[2]; x = x || eff[1] || ""; } else if (on) { y = on[1]; x = x || on[2]; }
      const ctl = CTL.exec(s);
      return { kind: "iv", q, robust, cluster, words: { y, x, z, w: ctl ? ctl[1] : "" } };
    }
    if (COMPARE.test(q) && MODELS.test(q) && !general(q, ctx.cols)) { const hit = named(q, ctx.cols); if (!hit.length || (ctx.models.length && !hit.some(c => /model|result|fit/i.test(c.name)))) return { kind: "compare", q }; }
    if (CAUSE.test(q) && ctx.last && named(q, ctx.cols).length < 2 && !general(q, ctx.cols) && (/\b(?:this|that|it|these|we|i|result|estimate|coefficient|effect|model|regression)\b/i.test(q) || l.split(/\s+/).length < 5)) return { kind: "causal", q };
    return null;
  }

  /* ---------- doing it ---------- */
  const isBin = c => c.kind === "num" && c.p.unique === 2 && c.p.min === 0 && c.p.max === 1, safe = n => /^[A-Za-z_][A-Za-z0-9_.]{0,31}$/.test(n), pv = p => (p < .001 ? "p < 0.001" : "p = " + p.toFixed(3));
  const timeCol = T => T.cols.find(c => (c.p.yearLike || /^(?:year|time|period|wave|quarter|month|date)$/i.test(c.name)) && c.kind === "num" && c.p.unique > 2);
  /* the unit followed over time: a label repeated across rows, inside which the treatment never changes */
  function unitOf(T, treat, val) {
    let best = null;
    for (const c of T.cols) { if (c === treat || !["cat", "text"].includes(c.kind) || c.p.unique < 4 || c.p.unique > T.n / 2) continue;
      const seen = new Map(); let ok = true; for (let i = 0; i < T.n && ok; i++) { const u = val(c, i), t = val(treat, i); if (u === null || t === null) continue; if (!seen.has(u)) seen.set(u, t); else if (seen.get(u) !== t) ok = false; }
      if (ok && (!best || c.p.unique > best.p.unique)) best = c; }
    return best;
  }
  const badName = cs => cs.find(c => c && !safe(c.name));
  async function fit(cmd, api) { const r = await api.stata(cmd); api.log(cmd, r); if (r.error || !r.fit || !r.coef) throw Object.assign(new Error(String(r.error || "no estimates came back").replace(/\s+/g, " ").slice(0, 240)), { said: true }); return r; }
  const rowOf = (r, n) => { const i = r.coef.names.indexOf(n); return i < 0 ? null : { b: r.coef.b[i], se: r.coef.se[i], stat: r.coef.stat[i], p: r.coef.p[i], lo: r.coef.lo[i], hi: r.coef.hi[i] }; };
  const table = (r, title, api, say = n => n) => { const rows = r.coef.names.map((n, i) => [n === "_cons" ? "Constant" : say(n), r.coef.b[i], r.coef.se[i], r.coef.stat[i], r.coef.p[i], r.coef.lo[i], r.coef.hi[i]]); api.table({ title, columns: ["Variable", "Coefficient", "Std. error", r.coef.statname, "p-value", "95% CI low", "95% CI high"], rows, rows_total: rows.length }); };
  const repro = cmd => `\n\n**Reproduce it**\n\n\`\`\`stata\n${cmd}\n\`\`\``;

  async function did(a, api) {
    const T = api.T, q = a.q.replace(CLUST, ""), list = api.find(q.replace(/[,;:]/g, " and ")), all = [...new Set([...list, ...named(q, T.cols)])], bins = all.filter(isBin), auto = [];
    const role = (re, not) => bins.find(c => c !== not && re.test(c.name)) || null, guess = (re, not) => { const g = T.cols.filter(c => c !== not && isBin(c) && re.test(c.name)); if (g.length === 1) { auto.push(g[0].name); return g[0]; } return null; };
    const TR = /treat|exposed|policy|program|intervention/i, PO = /post|after/i;
    let treat = role(TR), post = role(PO, treat); treat = treat || bins.find(c => c !== post) || guess(TR, post); post = post || bins.find(c => c !== treat) || guess(PO, treat);
    const said = /\boutcome\s+(?:is\s+|variable\s+(?:is\s+)?|=\s*|:\s*)?([\w.]+)/i.exec(q), time = timeCol(T), y = (said && api.find(said[1])[0]) || all.find(c => c.kind === "num" && !isBin(c) && c !== time);
    const miss = [!y && "an outcome (a number column)", !treat && "a column that is 1 for the treated group and 0 for the others", !post && "a column that is 1 after the change and 0 before"].filter(Boolean);
    if (miss.length) return { text: `A difference-in-differences needs three things, and I could not find ${miss.join(", or ")} in this table, so nothing was estimated.\n\nThe columns are: ${T.cols.map(c => c.name).join(", ")}. Yes/no columns can be made first, for example "make a column post that is 1 when year >= 2014".`, how: "none" };
    const unit = unitOf(T, treat, api.val), cluster = a.cluster || (a.robust ? null : unit), bad = badName([y, treat, post, cluster, ...(a.twfe ? [unit, time] : [])]);
    if (bad) return { text: `The column **${bad.name}** has a name with spaces or symbols, which the model syntax cannot use. Rename it first, then ask again.`, how: "none" };
    if (a.twfe && (!unit || !time)) return { text: `Two-way fixed effects need a unit followed over time and a time column. I could not find ${!unit ? "a unit whose treatment status stays the same" : "a time column"} in this table, so nothing was estimated.`, how: "none" };
    const se = cluster ? ` vce(cluster ${cluster.name})` : a.robust ? " vce(robust)" : "", key = a.twfe ? `${treat.name}#${post.name}` : `1.${treat.name}#1.${post.name}`;
    const cmd = a.twfe ? `reghdfe ${y.name} c.${treat.name}#c.${post.name}, absorb(${unit.name} ${time.name})${se}` : `regress ${y.name} i.${treat.name}##i.${post.name}${se ? "," + se : ""}`;
    api.say("Estimating the difference-in-differences on this device."); const r = await fit(cmd, api), e = rowOf(r, key);
    if (!e || !isFinite(e.b)) return { text: `The effect of ${treat.name} after ${post.name} cannot be separated in this table: at least one of the four groups (treated or not, before or after) is empty.`, how: "none" };
    const cell = [[0, 0], [0, 0]], cnt = [[0, 0], [0, 0]]; for (let i = 0; i < T.n; i++) { const v = api.val(y, i), d = api.val(treat, i), p = api.val(post, i); if (v === null || d === null || p === null) continue; cell[d][p] += v; cnt[d][p]++; }
    const m = cell.map((x, d) => x.map((s, p) => s / cnt[d][p])), S = api.sig;
    api.table({ title: `Average ${y.name} in the four groups`, columns: ["Group", "Before", "After", "Change"], rows: [["Not treated", m[0][0], m[0][1], m[0][1] - m[0][0]], ["Treated", m[1][0], m[1][1], m[1][1] - m[1][0]]], rows_total: 2 });
    table(r, `Difference-in-differences for ${y.name}`, api, n => (n === key ? `${treat.name} × ${post.name} (the effect)` : n.replace(/^1\./, "")));
    /* did the two groups already drift apart before the change? */
    let pre = ""; if (time) { const before = new Set(); for (let i = 0; i < T.n; i++) if (api.val(post, i) === 0 && api.val(time, i) !== null) before.add(api.val(time, i));
      if (before.size >= 3 && safe(time.name)) { try { const pc = `regress ${y.name} i.${treat.name}##c.${time.name} if ${post.name} == 0${cluster ? `, vce(cluster ${cluster.name})` : ", robust"}`, t = rowOf(await fit(pc, api), `1.${treat.name}#${time.name}`);
        if (t) pre = t.p < .05 ? `**Warning: the groups were already moving apart before the change** (difference in slope ${S(t.b)} per ${time.name}, ${pv(t.p)}). That breaks the parallel-trends assumption, so this estimate should not be read as the effect.` : `Before the change the two groups' trends were not detectably different (difference in slope ${S(t.b)} per ${time.name}, ${pv(t.p)}, ${before.size} earlier periods). That supports the assumption but cannot prove it.`; } catch (x) { pre = ""; } } }
    if (!pre) pre = `This table does not have enough periods before the change to check whether the two groups were on parallel paths, so that assumption is untested here.`;
    const G = cluster ? cluster.p.unique : 0;
    return { design: { kind: "did", y: y.name, x: treat.name, pre: /Warning/.test(pre) }, fit: r, text: `**Estimated effect: ${S(e.b)}** on ${y.name} (95% CI ${S(e.lo)} to ${S(e.hi)}; ${pv(e.p)}; ${r.fit.n.toLocaleString("en-US")} rows${r.fit.dropped ? `, ${r.fit.dropped} left out for missing values` : ""}). ${a.twfe ? `This is the two-way fixed-effects model: one intercept per ${unit.name} and per ${time.name}.` : `The treated group changed by ${S(m[1][1] - m[1][0])} and the others by ${S(m[0][1] - m[0][0])}; the difference is the estimate.`}${e.p >= .05 ? " It is not distinguishable from zero at the 5% level." : ""}\n\n**What it rests on: parallel trends**\n\nWithout the change, both groups must have moved in parallel. ${pre}\n\n**Also check**\n\n- Nothing else hit only one group at the same time, and nobody changed behaviour in advance.\n- Standard errors: ${cluster ? `clustered by ${cluster.name} (${G} clusters${G < 30 ? "; with fewer than about 30, p-values tend to be too small" : ""})` : a.robust ? "robust, but not clustered: if the same unit appears more than once, cluster by it" : "conventional; no repeated unit was found to cluster by"}.${a.twfe ? "\n- If units were treated at different dates, two-way fixed effects can mislead; this table has a single before/after split." : ""}${auto.length ? `\n- I used ${auto.join(" and ")} because of the column names; say so if that is wrong.` : ""}${repro(cmd)}`,
      next: [a.twfe ? null : unit && time ? `Two-way fixed effects DiD of ${y.name} with ${treat.name} and ${post.name}` : null, "Can we interpret this causally?", time ? `Average ${y.name} by ${time.name} and ${treat.name}` : null].filter(Boolean) };
  }

  async function iv(a, api) {
    const T = api.T, W = a.words, get = (w, many) => { if (!w) return { cols: [], miss: [] }; const bits = w.split(/,|\band\b|&|\+/i).map(s => s.trim().replace(/^(?:the|a|an)\s+/i, "")).filter(Boolean), cols = [], miss = []; for (const b of many ? bits : bits.slice(0, 1)) { const c = api.find(b)[0]; if (c) cols.push(c); else miss.push(b); } return { cols: [...new Set(cols)], miss }; };
    const y = get(W.y), x = get(W.x, true), z = get(W.z, true), w = get(W.w, true), miss = [...y.miss, ...x.miss, ...z.miss, ...w.miss];
    if (miss.length) return { text: `There is no column for **${miss.join("**, **")}** in this table, so nothing was estimated. The columns are: ${T.cols.map(c => c.name).join(", ")}.`, how: "none" };
    const need = [!y.cols.length && "the outcome", !x.cols.length && "the variable to be instrumented", !z.cols.length && "the instrument"].filter(Boolean);
    if (need.length) return { text: `An instrumental-variables estimate needs an outcome, the variable whose effect you want, and an instrument. I could not tell ${need.join(" or ")} from that. Say it like this: "Effect of *x* on *y* using *z* as an instrument, controlling for *w*".`, how: "none" };
    const Y = y.cols[0], X = x.cols.filter(c => c !== Y), Z = z.cols.filter(c => c !== Y && !X.includes(c)), C = w.cols.filter(c => c !== Y && !X.includes(c) && !Z.includes(c));
    if (!X.length || Z.length < X.length) return { text: `There must be at least one separate instrument for each instrumented variable (here ${X.length || 1}, with ${Z.length} instrument${Z.length === 1 ? "" : "s"}), so nothing was estimated.`, how: "none" };
    const bad = badName([Y, ...X, ...Z, ...C, a.cluster]); if (bad) return { text: `The column **${bad.name}** has a name with spaces or symbols, which the model syntax cannot use. Rename it first, then ask again.`, how: "none" };
    if (Y.kind !== "num" || X.some(c => c.kind !== "num")) return { text: `The outcome and the instrumented variable must be number columns; ${[Y, ...X].filter(c => c.kind !== "num").map(c => c.name).join(" and ")} holds categories.`, how: "none" };
    const t = c => (c.kind === "num" ? "" : "i.") + c.name, cmd = `ivregress 2sls ${Y.name}${C.length ? " " + C.map(t).join(" ") : ""} (${X.map(c => c.name).join(" ")} = ${Z.map(t).join(" ")}), small${a.cluster ? ` vce(cluster ${a.cluster.name})` : a.robust ? " robust" : ""}`;
    api.say("Estimating by two-stage least squares on this device."); const r = await fit(cmd, api), f = r.fit, S = api.sig; table(r, `Two-stage least squares for ${Y.name}`, api);
    const lines = X.map(c => { const e = rowOf(r, c.name); return `**One more unit of ${c.name} changes ${Y.name} by ${S(e.b)}** (95% CI ${S(e.lo)} to ${S(e.hi)}; ${pv(e.p)}). Ordinary regression gives ${S(f.ols[c.name])}.`; }), weak = f.first.some(k => k.F < 10);
    const fs = f.first.map(k => `- **First stage** (does ${Z.map(c => c.name).join(", ")} move ${k.name}?): F = ${S(k.F)}, partial R² = ${k.partial_r2.toFixed(3)}. ${k.F < 10 ? "**This is a weak instrument** (below the usual rule of thumb of 10), so the estimate and its interval are unreliable." : "Above the usual rule of thumb of 10, so the instrument is not weak by that standard."}`);
    const design = { kind: "iv", y: Y.name, x: X.map(c => c.name).join(", "), z: Z.map(c => c.name).join(", "), weak };
    return { design, fit: r, text: `${lines.join("\n\n")}\n\n${f.n.toLocaleString("en-US")} rows${f.dropped ? ` (${f.dropped} left out for missing values)` : ""}${C.length ? `, controlling for ${C.map(c => c.name).join(", ")}` : ""}. Standard errors: ${a.cluster ? `clustered by ${a.cluster.name}` : a.robust ? "robust (HC1)" : "conventional"}, small-sample.\n\n**What the data can check**\n\n${fs.join("\n")}\n- **Was instrumenting needed?** Wu-Hausman ${pv(f.wu_p)}: ${f.wu_p < .05 ? "the two estimates differ by more than chance, which points to a biased ordinary regression if the instrument is valid" : "no clear difference from ordinary regression"}.${f.sargan ? `\n- **Do the instruments agree?** Sargan ${pv(f.sargan.p)}: ${f.sargan.p < .05 ? "they do not, so at least one is probably invalid" : "no sign that they disagree"}.` : ""}\n\n**What it cannot check**\n\n${design.z} must affect ${Y.name} only through ${design.x}, and must not share causes with ${Y.name}. ${f.sargan ? "" : "With one instrument per variable no test exists for this. "}It has to be argued from how the data came about.${repro(cmd)}`,
      next: ["Can we interpret this causally?", a.robust || a.cluster ? null : a.q.replace(/[.\s]+$/, "") + ", robust standard errors", `Regression of ${Y.name} on ${[...X, ...C].map(c => c.name).join(" and ")}`].filter(Boolean) };
  }

  /* the last fit of each different specification, oldest first */
  const distinct = models => { const m = new Map(); for (const x of models) { m.delete(x.spec); m.set(x.spec, x); } return [...m.values()]; };
  async function compare(a, api) {
    const all = distinct(api.models), S = api.sig;
    if (!all.length) return { text: "No model has been fitted in this chat yet, so there is nothing to compare. Fit two first, for example a regression, then the same one with another variable added.", how: "none", next: [] };
    if (all.length < 2) return { text: `Only one model has been fitted in this chat (${all[0].label}), so there is nothing to compare it with yet. Fit another one, for example by adding or removing a variable.`, how: "none", next: ["Same model with robust standard errors"] };
    const pick = /\ball\b|\bthree\b/i.test(a.q) ? all.slice(-4) : all.slice(-2), nm = pick.map((_, i) => `Model ${i + 1}`), sameY = pick.every(x => x.y === pick[0].y && x.kind === pick[0].kind), sameN = pick.every(x => x.fit.n === pick[0].fit.n);
    const vars = [...new Set(pick.flatMap(x => x.coef.names))].filter(n => n !== "_cons"), cell = (x, n) => { const i = x.coef.names.indexOf(n); return i < 0 ? "–" : `${S(x.coef.b[i])}${x.coef.p[i] < .01 ? " ***" : x.coef.p[i] < .05 ? " **" : x.coef.p[i] < .1 ? " *" : ""} (${S(x.coef.se[i])})`; }, stat = (k, x) => (typeof x.fit[k] === "number" ? x.fit[k].toFixed(3) : "–");
    const rows = [...vars.map(n => [n, ...pick.map(x => cell(x, n))]), ["Rows", ...pick.map(x => x.fit.n.toLocaleString("en-US"))]]; for (const [k, t] of [["r2", "R²"], ["adj_r2", "Adjusted R²"], ["pseudo_r2", "Pseudo R²"]]) if (pick.some(x => typeof x.fit[k] === "number")) rows.push([t, ...pick.map(x => stat(k, x))]); rows.push(["Standard errors", ...pick.map(x => x.se)]);
    api.table({ title: "Models side by side: coefficient (standard error)", columns: ["", ...nm], rows, rows_total: rows.length, text: true });
    const out = [pick.map((x, i) => `- **Model ${i + 1}**: ${x.label}`).join("\n")]; let c2 = pick;
    if (!sameY) out.push("These models have different outcomes or are of different kinds, so their R² values and coefficients cannot be ranked against each other.");
    else {
      if (!sameN) {                                                    // R² is only comparable on the same rows: refit on the rows every model can use
        const need = [...new Set(pick.flatMap(x => x.cols))], cond = need.map(c => `!missing(${c})`).join(" & ");
        try { c2 = []; for (const x of pick) { const r = await fit(x.cmd.replace(/^([^,]+)/, `$1 if ${cond}`), api); c2.push({ ...x, fit: r.fit, coef: r.coef }); } out.push(`The models used different rows (${pick.map(x => x.fit.n.toLocaleString("en-US")).join(" and ")}) because of missing values, so I also refitted them on the ${c2[0].fit.n.toLocaleString("en-US")} rows they share. The comparison below uses those.`); }
        catch (e) { c2 = pick; out.push(`The models used different rows (${pick.map(x => x.fit.n.toLocaleString("en-US")).join(" and ")}), so their R² values are not strictly comparable.`); }
      }
      const k = typeof c2[0].fit.adj_r2 === "number" ? "adj_r2" : "pseudo_r2", v = c2.map(x => x.fit[k]), best = v.indexOf(Math.max(...v)), gap = Math.max(...v) - Math.min(...v);
      out.push(`**Fit.** ${k === "adj_r2" ? "Adjusted R²" : "Pseudo R²"}: ${v.map((x, i) => `${x.toFixed(3)} (Model ${i + 1})`).join(", ")}. ${gap < .005 ? "They fit about equally well." : `Model ${best + 1} explains more of ${pick[0].y}.`}`);
      const shared = vars.filter(n => c2.every(x => x.coef.names.includes(n)));
      if (c2.length === 2) for (const n of shared.slice(0, 4)) { const [p, r] = c2.map(x => x.coef.b[x.coef.names.indexOf(n)]), ch = 100 * (r - p) / Math.abs(p), added = c2[1].cols.filter(c => !c2[0].cols.includes(c)), gone = c2[0].cols.filter(c => !c2[1].cols.includes(c));
        out.push(`**${n}** goes from ${S(p)} to ${S(r)}${isFinite(ch) ? ` (${ch >= 0 ? "+" : ""}${ch.toFixed(0)}%)` : ""}${Math.sign(p) !== Math.sign(r) ? ", **changing sign**" : ""}. ${Math.abs(ch) >= 10 && added.length ? `Part of what the first model credited to ${n} goes with ${added.join(", ")}.` : Math.abs(ch) >= 10 && gone.length ? `Leaving out ${gone.join(", ")} shifts it.` : "It is stable across the two."}`); }
    }
    out.push("One star marks p below 0.10, two below 0.05 and three below 0.01. A better fit does not make a model more causal. Choose controls for what they are, not for R²."); return { text: out.join("\n\n"), next: ["Can we interpret this causally?", "Same model with robust standard errors"] };
  }

  async function causal(a, api) {
    const L = api.last, T = api.T, S = api.sig;
    if (L.design) { const d = L.design; if (d.kind === "did") return { text: `**Only if parallel trends holds.** The difference-in-differences design removes fixed differences between the groups and shocks common to both, so the estimate for ${d.y} is not just a correlation. It is causal only if, without ${d.x}, both groups would have moved in parallel. ${d.pre ? "**Here the earlier periods argue against that**, so I would not call it causal." : "The earlier periods can support that assumption, but cannot prove it."}\n\nIt would also fail if something else affected only one group at the same time, if people reacted in advance, or if the treatment spilled over to the other group.`, next: [`Average ${d.y} by ${d.x}`] };
      return { text: `**Only if ${d.z} is a valid instrument, which the data cannot prove.** ${d.weak ? "The first stage is weak here, so I would not rely on it either way. " : ""}Two things must be argued from outside the table: ${d.z} is as good as random with respect to ${d.y}, and it affects ${d.y} only through ${d.x}.\n\nEven then it is the effect for the cases whose ${d.x} is moved by ${d.z}, not necessarily for everyone.`, next: [] }; }
    const m = L.model, x = m.xs[0]; let rv = "";
    if (m.kind === "regress" && !m.fe) { try { let r = m; if (m.se !== "conventional") { const f = await fit(m.cmd.replace(/,.*$/, ""), api); r = { coef: f.coef, fit: f.fit }; }
      const i = r.coef.names.indexOf(x), df = r.fit.n - r.coef.names.length; if (i >= 0 && df > 0) { const f = Math.abs(r.coef.stat[i]) / Math.sqrt(df), v = (Math.sqrt(f ** 4 + 4 * f ** 2) - f ** 2) / 2; rv = `\n\n**How fragile is it?** Something not in the model would have to explain at least **${(100 * v).toFixed(1)}%** of the remaining variation in both ${x} and ${m.y} to bring the estimate to zero (the robustness value of Cinelli and Hazlett, 2020). Whether anything that strong was left out is a judgement about the subject.`; } } catch (e) { rv = ""; } }
    const has = re => T.cols.find(c => isBin(c) && re.test(c.name)), tr = has(/treat|exposed|policy|program/i), po = has(/post|after/i), time = timeCol(T), unit = time && T.cols.find(c => ["cat", "text"].includes(c.kind) && c.p.unique >= 4 && c.p.unique <= T.n / 2), out = T.cols.filter(c => ![m.y, ...m.xs].includes(c.name) && c.kind === "num" && !c.p.idLike && !c.p.yearLike && !isBin(c)).slice(0, 3).map(c => c.name);
    const ways = [tr && po ? `**Difference-in-differences**: the table has ${tr.name} and ${po.name}.` : null, unit && time && !m.fe ? `**Fixed effects**: the same ${unit.name} appears in several values of ${time.name}, so stable differences between them can be removed.` : null, out.length ? `**More controls**: ${out.join(", ")} ${out.length === 1 ? "is" : "are"} in the table but not in the model. Add only what comes before ${x}, never something ${x} itself changes.` : null, "**An instrument or an experiment**: something that moves " + x + " for reasons unrelated to " + m.y + "."].filter(Boolean);
    return { text: `**No, not from this regression.** It shows that ${x} and ${m.y} move together${m.xs.length > 1 ? ` once ${m.xs.slice(1).join(", ")} ${m.xs.length === 2 ? "is" : "are"} held constant` : ""}. That could also come from something that drives both, or from ${m.y} affecting ${x}.${rv}\n\n**What would get closer to a cause**\n\n${ways.map(w => "- " + w).join("\n")}`, next: [tr && po ? `Difference-in-differences of ${m.y} with ${tr.name} and ${po.name}` : null, unit && time && !m.fe ? `Regression of ${m.y} on ${m.xs.join(" and ")} with ${unit.name} fixed effects` : null].filter(Boolean) };
  }
  const run = (a, api) => ({ did, iv, compare, causal })[a.kind](a, api).catch(e => { if (e.said) return { text: `That could not be estimated: ${e.message}`, how: "none" }; throw e; });
  return { general, intent, read, run, features, score, use, tidy, load };
})();
if (typeof module !== "undefined") module.exports = Intel;
