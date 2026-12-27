/* Data AI Studio: requests for a method beyond a regression, and the written plan of an analysis.

   Methods.read(text, ctx) -> null (not such a request), { ask, need, spec } (one focused question; the answer fills it in),
     { spec } ready for methods.py, or { plan, spec } when the person asked for a plan first.
   Methods.fill(pending, text, ctx) -> the same, from the answer to that question; null when the message is about something else.
   Methods.plan(spec, info) -> { objective, type, ..., verification }: the plan as data, shown on the page and in the package.
   ctx = { cols: [{ name, kind: "num"|"cat"|"date"|"text", unique, idLike, yearLike, values }], model: { y, xs } | null }

   Rules only, no request (tools/data-ai-studio/check_requests.mjs runs it under Node). The figures come from methods.py. */
const Methods = (() => {
  const More = typeof MethodsMore !== "undefined" ? MethodsMore : require("./methods-more.js");      // the wording of methods2.py
  const U = typeof Understand !== "undefined" ? Understand : require("./understand.js");
  const tidy = s => String(s || "").normalize("NFKC").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
  const STOP = "(?=\\s*(?:[.;?!]|$)|,?\\s+(?:and\\s+)?(?:controlling|control for|adjusting|adjust for|holding|using|with|cluster(?:ed|ing)?|where|when|after|before|since|from|starting|for each|per|by|as|in|on|over|matching|matched|instrument(?:ed|ing|s)?|treat(?:ed|ment)?|unit|group(?:ed)?|split|into)\\b)";
  const col = (s, ctx) => (s ? U.column(String(s).replace(/^(?:the|a|an|column|variable|my|our)\s+/i, "").replace(/^["'`]|["'`]$/g, ""), ctx.cols) : null);
  /* "age, income and region" -> their columns; stops at the first name that is not one */
  function list(s, ctx) {
    if (!s) return []; const exact = ctx.cols.find(c => U.key(c.name) === U.key(s)); if (exact) return [exact.name]; if (!/,|;|\+|&|\band\b|\bplus\b/i.test(s)) { const one = col(s, ctx); return one ? [one] : Object.assign([], { miss: s.trim() }); }
    const out = []; for (const p of s.split(/\s*(?:,|;|\+|&|\band\b|\bplus\b)\s*/i).map(x => x.trim()).filter(Boolean)) { const c = col(p, ctx); if (!c) return Object.assign(out, { miss: p }); if (!out.includes(c)) out.push(c); } return out;
  }
  const get = (re, t) => { const m = re.exec(t); return m ? m.slice(1).find(Boolean) : null; };
  const LIST = "([\\w .,&+'\"-]+?)";
  function slots(t, ctx) {
    const s = {}, miss = [];
    const take = (k, re) => { const x = get(re, t); if (!x) return; const l = list(x, ctx); if (l.length) s[k] = l; if (l.miss) miss.push(l.miss); };
    take("controls", new RegExp(`\\b(?:controlling for|control for|adjust(?:ing|ed)? for|holding|with controls?(?: for)?|covariates?:?|matching on|matched on|match(?: \\w+){0,4} on|based on)\\s+(?:the\\s+)?${LIST}(?:\\s+constant)?${STOP}`, "i"));
    take("z", new RegExp(`\\b(?:using|with|by)\\s+${LIST}\\s+as\\s+(?:an?\\s+|the\\s+)?instruments?\\b|\\binstrument(?:s|ed)?(?:\\s+variables?)?(?:\\s+(?:is|are|with|by|for it is)|:)?\\s+(?!variable|regression|for\\b)${LIST}${STOP}`, "i"));
    const xy = new RegExp(`\\b(?:effect|impact|influence)s? of\\s+(?:the\\s+)?${LIST}\\s+(?:on|upon)\\s+(?:the\\s+)?${LIST}${STOP}|\\b(?:does|do|did|whether|if)\\s+(?:the\\s+)?${LIST}\\s+(?:affects?|changes?|increases?|raises?|reduces?|lowers?|causes?|improves?|influences?)\\s+(?:the\\s+)?${LIST}${STOP}`, "i").exec(t);
    if (xy) { s.x = col(xy[1] || xy[3], ctx); s.y = col(xy[2] || xy[4], ctx); if (!s.y) miss.push(xy[2] || xy[4]); }
    const on = new RegExp(`\\b(?:of|regress(?:ion of)?|explain)\\s+(?:the\\s+)?${LIST}\\s+(?:on|against|from)\\s+(?:the\\s+)?${LIST}${STOP}`, "i").exec(t); if (on && !xy) { s.y = col(on[1], ctx); const l = list(on[2], ctx); if (l.length) s.xs = l; if (l.miss) miss.push(l.miss); }
    const cl = get(new RegExp(`\\bcluster(?:ed|ing)?(?:\\s+(?:standard\\s+)?errors?)?\\s+(?:by|on|at)\\s+(?:the\\s+)?${LIST}(?:\\s+level)?${STOP}`, "i"), t); if (cl) s.cluster = col(cl, ctx);
    s.miss = miss; return s;
  }
  const isBin = c => c.unique === 2, num = c => c.kind === "num", usable = (ctx, not) => ctx.cols.filter(c => !not.includes(c.name) && !c.idLike && c.unique > 1 && (num(c) || (c.kind === "cat" && c.unique <= 30)));
  const info = (n, ctx) => ctx.cols.find(c => c.name === n);
  const ask = (spec, need, q) => ({ ask: q, need, spec });
  const some = l => l.slice(0, 6).map(c => c.name).join(", ");

  /* what is still missing for this method, as one question; null when it can run */
  function complete(s, ctx) {
    if (More.has(s.method)) { const m = More.missing(s, ctx); return m ? ask(s, m[0], m[1]) : null; }
    const nums = ctx.cols.filter(c => num(c) && !c.idLike && c.unique > 2), bins = ctx.cols.filter(isBin);
    if (s.method === "iv") {
      if (!s.y) return ask(s, "y", `Which column is the outcome, the thing being affected${nums.length ? ` (for example ${some(nums)})` : ""}?`);
      if (!s.x) return ask(s, "x", `Which column may affect ${s.y}, and needs an instrument?`);
      if (!s.z || !s.z.length) return ask(s, "z", `Which column is the instrument? It should move ${s.x}, and affect ${s.y} only through ${s.x}.`);
    }
    if (s.method === "did") {
      if (!s.treat) { const named = bins.filter(c => /treat|expos|interven|program|policy|group/i.test(c.name) && !/post|after/i.test(c.name)); if (named.length === 1) s.treat = named[0].name; else return ask(s, "treat", `Which column says who was treated and who was not${bins.length ? ` (two values, such as ${some(bins)})` : ""}?`); }
      if (!s.y) { const left = nums.filter(c => !c.yearLike && c.name !== s.treat); if (left.length === 1) s.y = left[0].name; else return ask(s, "y", `Which column is the outcome (${some(left)})?`); }
      if (!s.post && !s.time) { const p = bins.filter(c => /^(?:post|after)|_(?:post|after)$|post_?period|after_/i.test(c.name) && c.name !== s.treat); if (p.length === 1 && s.start === undefined) s.post = p[0].name; else { const t = ctx.cols.filter(c => (c.kind === "date" || c.yearLike || /^(?:year|period|time|month|quarter|wave|round|week)$/i.test(c.name)) && c.unique >= 2); if (t.length === 1 || (t.length && s.start !== undefined)) s.time = t[0].name; else return ask(s, "time", "Which column says when each row was measured, or whether it is before or after the change?"); } }
      if (s.time && s.start === undefined && !s.post) return ask(s, "start", `When did the change start? Give the first ${s.time} it applies to.`);
    }
    if (s.method === "match") {
      if (!s.treat) return ask(s, "treat", `Which column says who was treated and who was not${bins.length ? ` (such as ${some(bins)})` : ""}?`);
      if (!s.y) return ask(s, "y", "Which column is the outcome?");
      if (!s.controls || !s.controls.length) { const c = usable(ctx, [s.y, s.treat]); return ask(s, "controls", `Which columns should the groups be matched on? Choose things decided before ${s.treat} that may affect both it and ${s.y}${c.length ? ` (from ${some(c)})` : ""}.`); }
    }
    if (s.method === "cv" && !s.y) return ask(s, "y", "Which column should be predicted?");
    if (s.method === "cv") { const y = info(s.y, ctx); if (!s.xs || !s.xs.length) s.xs = usable(ctx, [s.y, s.group, s.time].filter(Boolean)).slice(0, 25).map(c => c.name); s.xs = s.xs.filter(x => x !== s.y); if (!s.xs.length) return ask(s, "xs", `Which columns may be used to predict ${y.name}?`); }
    if (s.method === "bootstrap" && !s.y) return ask(s, "y", "A bootstrap interval for which column?");
    if (s.method === "violin" && !s.y) return ask(s, "y", "A violin plot of which number column?");
    if ((s.method === "robust" || s.method === "diagnose") && (!s.y || !s.xs || !s.xs.length)) return ask(s, "model", "For which model? Say it as an outcome on its predictors, such as wage on education and age.");
    if ((s.method === "kmeans" || s.method === "pca") && (!s.cols || !s.cols.length)) { s.cols = ctx.cols.filter(c => num(c) && !c.idLike && !c.yearLike && c.unique > 2).slice(0, 20).map(c => c.name); if (s.cols.length < 2) return { ask: null, no: "This needs at least two number columns that vary, and the table does not have them." }; }
    return null;
  }
  const done = (s, ctx) => { const q = complete(s, ctx); return q || { spec: s }; };

  function method(t) {
    if (/\binstrument(?:al|ed|s)?\s+variables?\b|\b2sls\b|\btwo[- ]stage least squares\b|\bIV (?:regression|estimat\w+|model|analysis)\b|\bas (?:an? |the )?instruments?\b|\bivregress\b/i.test(t)) return "iv";
    if (/\bdiff(?:erence)?s?[- ]in[- ]diff(?:erence)?s?\b|\bDiD\b|\bDID\b|\bevent study\b/.test(t) || /\bdifferences?[- ]in[- ]differences?\b|\bevent study\b/i.test(t)) return "did";
    if (/\bpropensity\b|\b(?:run|do|use|try|with|by)\s+(?:\w+\s+)?matching\b|\bmatching (?:on|analysis|estimat\w+)\b|\bmatched (?:comparison|groups|pairs|sample)\b|\bmatch (?:the )?(?:treated|groups|rows|people|patients|units|\w+ and \w+)\b.* on\b/i.test(t)) return "match";
    if (/\bbootstrap/i.test(t)) return "bootstrap";
    if (/\bviolins?\b/i.test(t)) return "violin";
    if (/\bk[- ]?means\b|\bcluster(?:ing)? (?:analysis|the (?:rows|data|customers|people|countries|\w+))\b|\b(?:find|discover|make|identify) (?:natural )?(?:clusters|segments)\b|\b(?:find|discover|identify|make) (?:\d+ |natural |similar |the )*groups (?:in|of|among|from)\b|\bsegment (?:the |my |our )?\w+|\bcluster analysis\b|\bgroup (?:the )?(?:similar|rows|customers)\b.*\b(?:similar|together|into \d+)\b|^(?:do |run )?clustering\b/i.test(t) && !/\b(?:standard errors?|clustered by)\b/i.test(t)) return "kmeans";
    if (/\bPCA\b|\bprincipal components?\b|\bdimension(?:ality)? reduction\b|\breduce the (?:number of )?dimensions\b/i.test(t)) return "pca";
    if (/\bcross[- ]?validat\w*|\blasso\b|\bridge (?:regression|model)\b|\bridge\b.*\b(?:of|on|predict)\b|\belastic[- ]?net\b|\brandom forests?\b|\bROC\b|\bprecision[- ]recall\b|\bconfusion matrix\b|\bfeature importances?\b|\bclassify\b|\bclassifier\b|\bgradient[- ]boost\w*|\bxgboost\b|\bboosted trees?\b|\bdecision trees?\b/i.test(t)) return "cv";
    if (/\bmissing[- ]?(?:data|values?|ness)?\s+(?:analysis|patterns?|mechanism)\b|\bmissing (?:completely )?at random\b|\bMCAR\b|\b(?:pattern|random)\b.*\b(?:missing|gaps|empty)\b|\b(?:missing|gaps|empty)\b.*\b(?:pattern|random|systematic)\b/i.test(t)) return "missing";
    if (/\brobustness\b|\bsensitivity (?:analysis|check|test)\b|\bhow (?:robust|sensitive) (?:is|are)\b|\b(?:does|do|would|will) (?:this|that|it|the (?:result|estimate|finding|effect)s?) (?:still )?hold(?: up)?\b|\bis (?:this|that|it|the (?:result|estimate|finding)) robust\b/i.test(t) && !/\brobust standard errors?\b/i.test(t)) return "robust";
    if (/\b(?:check|test|verify|show|are)\b.*\b(?:assumptions?|residuals?)\b|\bresiduals?(?: vs\.? fitted)? (?:plots?|analysis|checks?)\b|\b(?:model|regression) diagnostics?\b|^diagnostics?\b|\bq-?q[- ]plot\b.*\b(?:model|residual|regression)|\bplot (?:the )?residuals?\b/i.test(t)) return "diagnose";
    return null;
  }
  function read(text, ctx) {
    text = String(text || "").replace(/[,;]?\s*(?:\b(?:and|with|using|report(?:ing)?)\s+)*(?:heterosk\w+[- ]?(?:consistent|robust)?\s*)?\b(?:robust|white|hc[0-3])\s+(?:standard\s+)?(?:errors?|s\.?e\.?s?)\b/gi, "");      // these methods always use robust or clustered errors; the words are not a column
    const t = tidy(text); if (!t || t.length > 400 || !ctx.cols.length || /^(?:sql\s*:|select\b)/i.test(t) || /\b(?:write|give me|show me)\b.*\b(?:code|script)\b|\bin (?:python|r|stata)\b/i.test(t)) return null;
    if (/^(?:what (?:is|are|does)|explain|define|how does|why)\b/i.test(t) && !slots(t, ctx).y && !list(get(/\b(?:of|for|in)\s+(.+?)[?.!]*$/i, t) || "", ctx).length && !/\b(?:missing|gaps)\b/i.test(t)) return null;   // a question about the idea
    const planned = /\b(?:plan|design)\b.*\b(?:analysis|study|research|test|whether|how)\b|\b(?:analysis|research|study) plan\b|^plan\b|^how (?:should|would|can|could|do) (?:i|we|you) (?:test|study|analy[sz]e|find out|measure|check)\b/i.test(t);
    { const x = planned || /^(?:what (?:is|are|does)|explain|define|how does|why)\b/i.test(t) && !More.named(t, ctx).length ? null : More.read(t, ctx); if (x) { if (x.no) return { no: x.no }; Object.keys(x.spec).forEach(k => { if (x.spec[k] === undefined || x.spec[k] === null || (Array.isArray(x.spec[k]) && !x.spec[k].length)) delete x.spec[k]; }); return x.need ? ask(x.spec, x.need[0], x.need[1]) : done(x.spec, ctx); } }
    let m = method(t); if (!m && !planned) return null; const s = slots(t, ctx), spec = { method: m };
    if (!m) return planFor(t, s, ctx);
    if ((m === "did" || m === "match") && !s.x && s.y && (s.xs || []).length === 1 && isBin(info(s.y, ctx)) && !isBin(info(s.xs[0], ctx))) { s.x = s.y; s.y = s.xs[0]; }      // "diff-in-diff of training on wage"
    if (s.miss.length && ["iv", "did", "match"].includes(m)) { const bad = s.miss.find(x => x && x.length < 40 && !/\b(?:year|the|it|this|that|time)\b/i.test(x)); if (bad) return { no: `There is no column called **${bad}**. The columns are: ${ctx.cols.slice(0, 25).map(c => c.name).join(", ")}.` }; }
    if (m === "iv") Object.assign(spec, { y: s.y, x: s.x || (s.xs || [])[0], z: s.z, controls: [...(s.controls || []), ...(s.xs || []).slice(1)], cluster: s.cluster });
    else if (m === "did") {
      const between = get(new RegExp(`\\b(?:treat(?:ed|ment)?(?:\\s+(?:group|column|variable))?(?:\\s+is|:|=)?|between)\\s+(?:the\\s+)?${LIST}(?:\\s+groups?)?${STOP}`, "i"), t), year = get(/\b(?:after|since|from|starting(?: in| from)?|started? in|began in|in)\s+(\d{4}(?:-\d{1,2}(?:-\d{1,2})?)?)\b/i, t), unit = get(new RegExp(`\\b(?:for each|per|unit(?:\\s+is|:)?|cluster(?:ed)? by|by)\\s+${LIST}${STOP}`, "i"), t), post = get(new RegExp(`\\b(?:before and after|post|after)(?:\\s+(?:column|variable|period))?(?:\\s+(?:is|in)|:)\\s+${LIST}${STOP}`, "i"), t);
      Object.assign(spec, { y: s.y || col(get(new RegExp(`\\b(?:on|of|for)\\s+(?:the\\s+)?${LIST}${STOP}`, "i"), t), ctx), treat: s.x || col(between, ctx), controls: s.controls, unit: s.cluster || col(unit, ctx) }); if (post) spec.post = col(post, ctx) || undefined;
      if (spec.treat && !isBin(info(spec.treat, ctx))) spec.treat = undefined; if (year) spec.start = /^\d+$/.test(year) ? +year : year; if (spec.unit === spec.treat || (spec.unit && info(spec.unit, ctx).unique < 3)) spec.unit = undefined;
      if (!spec.unit) { const u = ctx.cols.filter(c => (c.idLike || /(?:^|_)(?:id|firm|person|unit|country|state|county|school|store|patient|household)(?:_id)?$/i.test(c.name)) && ![spec.y, spec.treat].includes(c.name) && c.unique >= 6 && c.repeats); if (u.length === 1) spec.unit = u[0].name; }
    } else if (m === "match") { const b = ctx.cols.filter(isBin); Object.assign(spec, { y: s.y, treat: s.x || (b.length === 1 ? b[0].name : b.filter(c => new RegExp(`\\b${c.name.replace(/[^\w]/g, ".")}\\b`, "i").test(t)).map(c => c.name)[0]), controls: s.controls || (w => (w ? More.named(w[1], ctx) : undefined))(/\s(?:with|using)\s+(?!match)(.+)$/i.exec(t)) }); if (spec.controls) spec.controls = spec.controls.filter(c => c !== spec.y && c !== spec.treat); }
    else if (m === "bootstrap") {
      const corr = /\bcorrelation\b/i.test(t), rest = t.replace(/\b\d[\d,]*\b|\bconfidence intervals?\b/gi, " "), named = ctx.cols.filter(c => new RegExp(`(^|[^\\w])${c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/_/g, "[_ ]")}(?![\\w])`, "i").test(rest)), ys = named.filter(c => num(c) && !isBin(c)), g = named.find(c => isBin(c)) || null;
      Object.assign(spec, { y: (ys[0] || {}).name, stat: corr ? "corr" : /\bmedian\b/i.test(t) ? "median" : "mean", by: corr ? (ys[1] || {}).name : g && ys.length ? g.name : undefined }); if (corr && !spec.by) return ask(spec, "by", `The correlation of ${spec.y || "which two columns"}${spec.y ? " with which column" : ""}?`);
    } else if (m === "violin") { const mm = new RegExp(`\\bviolin(?:\\s+(?:plots?|charts?))?\\s+(?:of|for|showing)\\s+(?:the\\s+)?${LIST}(?:\\s+(?:by|per|for each|across)\\s+(?:the\\s+)?${LIST})?[.?!]*$`, "i").exec(t); if (mm) { spec.y = col(mm[1], ctx); spec.by = col(mm[2], ctx) || undefined; if (mm[2] && !spec.by) return { no: `There is no column called **${mm[2]}**.` }; } }
    else if (m === "kmeans" || m === "pca") { const n = get(/\b(\d{1,2})\s+(?:clusters|groups|segments)\b|\binto\s+(\d{1,2})\b|\bk\s*=\s*(\d{1,2})\b/i, t), on = get(new RegExp(`\\b(?:on|using|by|based on|from|with|of)\\s+(?:the\\s+)?(?:columns?\\s+)?${LIST}(?:\\s+into\\b.*)?[.?!]*$`, "i"), t), l = on ? list(on, ctx) : []; if (l.length > 1 || (l.length && !l.miss)) spec.cols = l; if (n && m === "kmeans") spec.k = +n; }
    else if (m === "cv") {
      spec.model = /\blasso\b/i.test(t) ? "lasso" : /\bridge\b/i.test(t) ? "ridge" : /\belastic/i.test(t) ? "elastic" : /\bboost/i.test(t) ? "boost" : /\bdecision trees?\b/i.test(t) ? "tree" : /\bforests?\b|\bfeature importance/i.test(t) ? "forest" : "linear";
      const p = new RegExp(`\\b(?:predict(?:ing|ion of|s)?|classify(?:ing)?|classifier (?:for|of)|(?:curve|matrix|importances?|forest|boosting|tree|lasso|ridge|elastic net|validat\\w+|model)\\s+(?:for|of)(?:\\s+predicting)?)\\s+(?:the\\s+|a\\s+|an?\\s+\\w+\\s+(?:model|regression)\\s+of\\s+)?${LIST}(?:\\s+(?:from|on|using|with|by)\\s+(?:the\\s+)?(.+?))?(?:\\s+(?:split|with|using|and show|over time)\\b.*)?[.?!]*$`, "i").exec(t);
      if (p) { spec.y = col(p[1], ctx); if (p[2]) { const l = list(p[2].replace(/\s+(?:split|with|using|and show|over time)\b.*$/i, ""), ctx); if (l.length) spec.xs = l; } } if (!spec.y && s.y) { spec.y = s.y; spec.xs = s.xs || (s.x ? [s.x] : undefined); } if (!spec.y && ctx.model) { spec.y = ctx.model.y; spec.xs = ctx.model.xs; }
      const g = get(new RegExp(`\\b(?:split|grouped?|folds?)\\s+by\\s+${LIST}${STOP}`, "i"), t); if (g) spec.group = col(g, ctx) || undefined; if (/\bover time\b|\btime[- ](?:series )?split\b/i.test(t)) { const d = ctx.cols.find(c => c.kind === "date" || c.yearLike); if (d) spec.time = d.name; }
    } else if (m === "robust" || m === "diagnose") { if (s.y && (s.xs || s.x)) Object.assign(spec, { y: s.y, xs: s.xs || [s.x, ...(s.controls || [])] }); else if (ctx.model) Object.assign(spec, { y: ctx.model.y, xs: ctx.model.xs.slice() }); if (m === "robust" && spec.xs) spec.focus = ctx.cols.map(c => c.name).find(n => spec.xs.includes(n) && new RegExp(`(?:for|of)\\s+${n.replace(/[^\w]/g, ".")}\\b`, "i").test(t)) || spec.xs[0]; }
    Object.keys(spec).forEach(k => { if (spec[k] === undefined || spec[k] === null || (Array.isArray(spec[k]) && !spec[k].length)) delete spec[k]; });
    const r = done(spec, ctx); if (planned && r.spec && !r.ask) return { plan: true, spec: r.spec }; return r;
  }
  /* "How should I test whether training raises wages?": a design is chosen from what the table holds, with the reason */
  function planFor(t, s, ctx) {
    const y = s.y, x = s.x || (s.xs || [])[0]; if (!y || !x || x === y) return y || x ? { no: "To plan it I need the outcome and the thing that may affect it, both as columns of this table. For example: plan an analysis of whether training affects wage." } : null;
    const Y = info(y, ctx), X = info(x, ctx), controls = (s.controls || usable(ctx, [y, x]).filter(c => !c.yearLike).slice(0, 8).map(c => c.name)).filter(c => c !== y && c !== x), time = ctx.cols.find(c => (c.kind === "date" || c.yearLike || /^(?:period|wave|round)$/i.test(c.name)) && c.unique >= 2 && ![x, y].includes(c.name));
    if (!num(Y)) return { plan: true, why: `${y} is a category, so it is predicted rather than averaged.`, spec: { method: "cv", y, xs: [x, ...controls], model: "linear" } };
    if (isBin(X) && time) return { plan: true, why: `${x} marks two groups and ${time.name} shows when, so the change over time can be compared between them.`, spec: { method: "did", y, treat: x, time: time.name, ...(s.controls ? { controls: s.controls } : {}) } };
    if (isBin(X) && controls.length) return { plan: true, why: `${x} splits the rows into two groups that were not assigned at random as far as the table shows, so comparable rows are matched first.`, spec: { method: "match", y, treat: x, controls } };
    return { plan: true, why: `${x} is not a yes/no treatment and no instrument is known, so this can only show an association after allowing for other columns.`, spec: { method: "regress", y, xs: [x, ...controls] } };
  }
  /* the answer to a question asked a moment ago */
  function fill(p, text, ctx) {
    const t = tidy(text).replace(/[.?!]+$/, ""), s = { ...p.spec }, plain = t.replace(/^(?:it(?:'s| is)|use|the|that(?:'s| is)|i think|probably|from|in|on|match on|since|after|starting(?: in)?)\s+/i, ""); if (!t || t.length > 160) return null;
    if (/^(?:cancel|never ?mind|stop|forget it|no)\b/i.test(t)) return { cancel: true };
    if (p.need === "start") { const c = info(s.time, ctx), v = /\d{4}(?:-\d{1,2}(?:-\d{1,2})?)?|\d+(?:\.\d+)?/.exec(plain); if (!v || plain.split(" ").length > 5) return null; s.start = c && c.kind === "num" ? +v[0] : v[0]; return done(s, ctx); }
    if (p.need === "cutoff") { const v = /-?\d+(?:\.\d+)?/.exec(plain); if (!v || plain.split(" ").length > 5) return null; s.cutoff = +v[0]; return done(s, ctx); }
    if (p.need === "treated") { if (plain.split(" ").length > 6) return null; s.treated = plain; return done(s, ctx); }
    if (p.need === "model") { const q = slots("regress " + plain, ctx); if (!q.y || !(q.xs || []).length) return null; Object.assign(s, { y: q.y, xs: q.xs }); if (s.method === "robust") s.focus = q.xs[0]; return done(s, ctx); }
    const l = list(plain, ctx); if (!l.length || (l.miss && plain.split(" ").length > 6)) return l.miss && plain.split(" ").length <= 2 && !/\?/.test(text) ? { ask: `There is no column called ${l.miss}. ${p.ask}`, need: p.need, spec: p.spec } : null; if (l.miss) return { ask: `There is no column called ${l.miss}. ${p.ask}`, need: p.need, spec: p.spec };
    if (["z", "controls", "xs", "cols", "factors"].includes(p.need)) s[p.need] = l; else if (p.need === "time" && isBin(info(l[0], ctx)) && !info(l[0], ctx).yearLike) s.post = l[0]; else s[p.need] = l[0]; return done(s, ctx);
  }

  /* ---------- the plan ---------- */
  const NAMES = { iv: "Instrumental variables (two-stage least squares)", did: "Difference-in-differences", match: "Matching on the propensity score", bootstrap: "Bootstrap interval", kmeans: "K-means groups", pca: "Principal components", cv: "Prediction judged on unseen rows (cross-validation)", missing: "Analysis of missing values", robust: "Robustness checks", diagnose: "Regression diagnostics", violin: "Violin plot", regress: "Linear regression", logit: "Logistic regression", probit: "Probit regression", ...More.NAMES };
  const TYPE = { iv: "Causal inference from observational data", did: "Causal inference from observational data", match: "Causal inference from observational data", bootstrap: "Statistical inference", kmeans: "Exploratory: grouping", pca: "Exploratory: reducing columns", cv: "Predictive modelling", missing: "Data quality", robust: "Sensitivity analysis", diagnose: "Statistical diagnostics", violin: "Descriptive", regress: "Statistical inference: association", logit: "Statistical inference: association", probit: "Statistical inference: association" };
  function plan(s, o = {}) {
    if (More.has(s.method)) { const m = More.plan(s); return { objective: o.goal || m.question, question: m.question, dataset: o.table || "", type: m.type, method: m.name, why: o.why || "", outcome: m.outcome, predictor: m.main, controls: s.controls || (s.xs || []).slice(1), instruments: [], preparation: ["Rows with an empty cell in a needed column are left out, and counted"], assumptions: m.assume, diagnostics: m.diag, outputs: ["Answer in words", "Tables", "Charts", "Code"], verification: ["Main figures calculated a second time in another way", "The same code runs outside the studio"] }; }
    const and = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]), x = s.x || s.treat || s.focus || (s.xs || [])[0], ctl = s.controls || (["regress", "logit", "probit"].includes(s.method) ? (s.xs || []).slice(1) : []);
    const A = { iv: [`${and(s.z || ["the instrument"])} moves ${x}`, `It affects ${s.y} only through ${x}`, "It is unrelated to anything important left out"], did: ["Both groups would have followed the same path without the change", "Nothing else hit only one group at the same time", "Who is treated did not change because of the outcome"], match: [`The matched columns cover what influences both ${x} and ${s.y}`, "Every treated row has a comparable untreated one"], bootstrap: ["Rows are independent and represent what you want to describe"], kmeans: ["Groups are roughly round and similar in spread", "All columns matter equally"], pca: ["Relations between columns are roughly straight lines"], cv: ["New cases will look like these rows"], missing: ["None"], robust: ["The versions tried cover the choices that matter"], diagnose: ["None: this tests the assumptions of another model"], violin: ["None"], regress: ["Relations are roughly straight lines", "Rows are independent", "Nothing important is left out, for any causal reading"] }[["logit", "probit"].includes(s.method) ? "regress" : s.method];
    const D = { iv: ["First-stage strength", "Comparison with ordinary least squares", "Agreement between instruments, when there is more than one"], did: ["Paths before the change", "Averages of the four groups"], match: ["How alike the groups are before and after", "How many treated rows find a match", "A second estimate by weighting"], bootstrap: ["A second set of random draws"], kmeans: ["Separation (silhouette)", "Same groups from other starting points"], pca: ["Variation held by each component"], cv: ["Comparison with the simplest guess", "Columns that give the answer away", "Copies of the same row"], missing: ["Links between gaps and other columns, adjusted for the number of tests"], robust: ["Influential rows, extreme values, robust errors, median regression, each control left out"], diagnose: ["Shape, spread and distribution of errors, overlap, influential rows"], violin: ["Groups too small to draw"], regress: ["Uneven spread", "Overlapping predictors", "Rows lost to empty cells", "Rows per estimate"] }[["logit", "probit"].includes(s.method) ? "regress" : s.method];
    const Q = { iv: `Does ${x} change ${s.y}?`, did: `Did the change move ${s.y} for the treated group?`, match: `Do comparable rows with and without ${x} differ in ${s.y}?`, cv: `How well can ${s.y} be predicted?`, kmeans: "Do the rows fall into groups?", pca: "Can a few combinations stand for many columns?", bootstrap: `How sure is the figure for ${s.y}?`, missing: "Are the gaps random?", robust: `Does the result for ${x} hold under other choices?`, diagnose: "Can the regression be trusted?", violin: `How is ${s.y} spread?`, regress: `How does ${s.y} go with ${x}?` }[["logit", "probit"].includes(s.method) ? "regress" : s.method];
    return { objective: o.goal || Q, question: Q, dataset: o.table || "", type: TYPE[s.method], method: NAMES[s.method], why: o.why || "", outcome: s.y || "", predictor: x || and(s.cols || []), controls: ctl, instruments: s.z || [], preparation: s.method === "cv" ? ["Gaps filled and columns scaled inside each fold only"] : s.method === "missing" ? ["None: gaps are kept as they are"] : ["Rows with an empty cell in a needed column are left out, and counted", ...(s.method === "kmeans" || s.method === "pca" ? ["Columns put on the same scale"] : ["Categories become yes/no columns"])], assumptions: A, diagnostics: D, outputs: s.method === "violin" ? ["Chart", "Table"] : ["Answer in words", "Tables", "Charts", "Code"], verification: s.method === "logit" || s.method === "probit" || s.method === "regress" ? ["Estimates and errors calculated a second time by a separate routine"] : ["Main figures calculated a second time in another way", "The same code runs outside the studio"] };
  }
  const RUN = { iv: s => `IV regression: effect of ${s.x} on ${s.y} using ${s.z.join(" and ")} as an instrument${s.controls ? `, controlling for ${s.controls.join(", ")}` : ""}`, did: s => `Difference-in-differences: effect of ${s.treat} on ${s.y}${s.start !== undefined ? ` after ${s.start}` : ""}`, match: s => `Propensity score matching: effect of ${s.treat} on ${s.y}, matching on ${s.controls.join(", ")}`, regress: s => `Run a regression of ${s.y} on ${s.xs.join(", ")}`, cv: s => `Cross-validate a model predicting ${s.y} from ${s.xs.join(", ")}` };
  return { read, fill, plan, NAMES, sentence: s => (RUN[s.method] ? RUN[s.method](s) : NAMES[s.method]) };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Methods;
