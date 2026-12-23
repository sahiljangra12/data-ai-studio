/* Data AI Studio: plain English in the Stata, SPSS, R and Python console.
   "regress income on female head controlling for village with robust errors" becomes code that fits the open table, in
   the console's language, written from the table's real column names; it is shown, run, explained and followed by the next
   analyses worth running. SPSS syntax is translated to the studio's Stata engine to run. Requests the rules here do not
   cover go to the cloud AI, which is asked for code only. Needs core.js (T). Sets CodeAssist. */
const CodeAssist = (() => {
  const ENDPOINT = "https://open-data-ai.netlify.app/api/data-ai";
  const norm = s => String(s ?? "").toLowerCase().replace(/[_.\-/]+/g, " ").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  const STATA_CMDS = new Set("describe summarize summ sum su tabulate tab tab1 tab2 list count generate gen replace egen drop keep rename sort gsort order label destring tostring encode decode recode collapse duplicates sample preserve restore set display di regress reg logit logistic probit poisson xtset xtreg areg reghdfe merge predict test ttest correlate corr pwcorr tabstat oneway anova histogram hist scatter line twoway tw graph help codebook margins stset sts stcox mixed svyset svy lroc coefplot use clear bysort by quietly qui capture estimates est esttab outreg2 xi if in format append reshape lowess kdensity graph".split(" "));
  const SPSS_CMDS = /^(descriptives|frequencies|crosstabs|correlations|regression|logistic|t-test|oneway|means|compute|select|graph|examine|sort|recode|nonpar|unianova|glm|factor|reliability|get|save|data|dataset|execute|filter|weight|split|aggregate|missing|variable|value|if|do|string|numeric|list)\b/i;
  const STOP = /\b(on|of|the|with|for|and|controlling|control|controls|show|make|plot|draw|give|what|how|please|me|my|effect|impact|between|against|whether|does|is|are|run|create|find|compare|from|using|i|want|predict|explain|relationship|association|across|each|per)\b/i;
  /* is this a request in words rather than code? */
  function isEnglish(text, mode) {
    const t = String(text).trim(); if (!t || t.includes("\n") && !/^[a-z ,.'?!]+$/i.test(t.split("\n")[0])) return false;
    const first = t.split(/[\s,(]/)[0].toLowerCase(), words = t.split(/\s+/);
    if (mode === "stata") return !STATA_CMDS.has(first) ? words.length >= 2 || STOP.test(t) : words.length >= 4 && STOP.test(t.replace(/^\S+\s/, "")) && !/,\s*(robust|vce|r\b|detail|by\()/.test(t) && /\b(on|of|for|controlling|control|with|between|against|the)\b/.test(t);
    if (mode === "spss") { const syntax = /^[A-Z][A-Z-]{2,}\b/.test(t) || /[=\/]/.test(t) || /\.\s*$/.test(t); return words.length >= 2 && (!syntax || !SPSS_CMDS.test(t)); }
    if (mode === "r") return !/[()$~=]|<-/.test(t) && words.length >= 2 && !/^(library|require|source|rm|q)\b/.test(first);
    return !/[()=\[\]:]|\w\.\w/.test(t.replace(/[.?!]$/, "")) && words.length >= 2 && !/^(import|from|del|return|print|pass|assert|raise|global|df)$/.test(first);
  }

  /* a phrase -> the table's column it names ("female head" -> female_head, "income" -> income_usd) */
  function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
  function col(t, phrase) {
    const p = norm(phrase).replace(/^(the|a|an|their|its|log of|logged)\s+/, "").replace(/\s+(variable|column|values?|levels?|dummies|dummy|fixed effects?|effects?|fe)$/, "").trim(); if (!p) return null;
    const cs = t.cols, names = cs.map(c => ({ c, n: norm(c.name), l: norm(c.label || c.desc || "") }));
    return (names.find(x => x.n === p) || names.find(x => x.n.replace(/\s/g, "") === p.replace(/\s/g, "")) || names.find(x => x.l && x.l === p)
      || names.find(x => x.n.split(" ").every(w => p.split(" ").includes(w))) || names.find(x => p.split(" ").every(w => x.n.split(" ").includes(w) || x.n.split(" ").some(v => (v.startsWith(w) && w.length >= 3) || (w.startsWith(v) && v.length >= 4))))
      || names.find(x => x.l && p.split(" ").every(w => x.l.includes(w)))
      || names.map(x => ({ x, d: lev(x.n.replace(/\s/g, ""), p.replace(/\s/g, "")) })).filter(o => o.d <= (p.length >= 6 ? 2 : 1)).sort((a, b) => a.d - b.d).map(o => o.x)[0] || {}).c || null;
  }
  const list = (t, s) => String(s || "").split(/\s*(?:,|\band\b|&|\bplus\b|\+)\s*/).map(x => col(t, x)).filter(Boolean);
  const binary = c => c && c.kind === "num" && c.p && c.p.unique === 2 && c.p.min === 0 && c.p.max === 1;

  /* words -> a request: {kind, y, xs, fe, cluster, robust, logit, ...} */
  function parse(t, text) {
    { const when = t && t.cols && t.cols.find(c => c.kind === "date" || (c.kind === "num" && c.p && c.p.yearLike)); if (when && !t.cols.some(c => norm(c.name) === "time")) text = String(text).replace(/\bover time\b/i, "over " + when.name); }
    const q = " " + String(text).toLowerCase().replace(/[?!]+$/, "").replace(/\s+/g, " ").trim() + " ";
    const fe = [...q.matchAll(/\b([\w ]+?)\s+(?:fixed effects?|fe|dummies)\b/g)].map(m => col(t, m[1].split(/\bwith\b|\band\b|,/).pop())).filter(Boolean);
    const clM = /\bcluster(?:ed|ing)?(?: standard errors| errors| ses?)?\s+(?:by|at|on)?\s*(?:the\s+)?([\w ]+?)(?:\s+level)?(?=[,.]|\s+and\b|\s+with\b|\s*$)/.exec(q), cluster = clM ? col(t, clM[1]) : null;
    const robust = /\brobust\b|\bheteroskedastic|\bhuber|\bwhite\b/.test(q) && !cluster;
    const ctlM = /\b(?:controlling for|control(?:s)? for|controls?|adjust(?:ing|ed)? for|holding)\s+(.+?)(?=\s+(?:with|using|and robust|robust|clustered|cluster|,\s*robust|fixed)\b|\s*$)/.exec(q);
    const keepM = /\b(?:keep(?:ing)?|hold(?:ing)?)\s+(.+?)\s+(?:controlled|constant|fixed|as controls?)\b/.exec(q);
    let controls = [...(ctlM ? list(t, ctlM[1].replace(/\s+(?:constant|fixed)$/, "")) : []), ...(keepM ? list(t, keepM[1]) : [])];
    let m, kind = null, y = null, xs = [];
    if ((m = /\b(?:regress|regression of|run (?:a |an )?(?:ols |linear |logit |logistic )?regression of|ols of|model)\s+(?:the\s+)?(.+?)\s+on\s+(.+?)(?=\s+(?:controlling|control|controls|adjust|with|using|and robust|robust|clustered|cluster|holding|and keep|keeping|and hold)\b|\s*$)/.exec(q))) { kind = "reg"; y = col(t, m[1]); xs = list(t, m[2]); }
    else if ((m = /\b(?:effect|impact|influence)\s+of\s+(.+?)\s+on\s+(.+?)(?=\s+(?:controlling|control|controls|adjust|with|using|robust|clustered|cluster|holding)\b|\s*$)/.exec(q))) { kind = "reg"; xs = list(t, m[1]); y = col(t, m[2]); }
    else if ((m = /\b(?:does|do|did|is)\s+(.+?)\s+(?:affect|impact|predict|influence|explain|drive|change|raise|lower|increase|reduce)\s+(.+?)(?=\s+(?:controlling|control|controls|adjust|with|using|robust|clustered|cluster|holding)\b|\s*$)/.exec(q))) { kind = "reg"; xs = list(t, m[1]); y = col(t, m[2]); }
    else if ((m = /\bpredict\s+(.+?)\s+(?:from|using|with|by)\s+(.+?)(?=\s+(?:controlling|control|controls|adjust|robust|clustered|cluster)\b|\s*$)/.exec(q))) { kind = "reg"; y = col(t, m[1]); xs = list(t, m[2]); }
    else if ((m = /\b(?:logit|logistic regression|probit)\s+(?:of\s+)?(.+?)\s+on\s+(.+?)(?=\s+(?:controlling|control|with|robust|cluster)\b|\s*$)/.exec(q))) { kind = "reg"; y = col(t, m[1]); xs = list(t, m[2]); }
    if (kind === "reg") {
      if (!y || !xs.length) return { kind: "unclear", need: !y ? "the outcome" : "the explanatory variable" };
      controls = controls.filter(c => c !== y && !xs.includes(c) && !fe.includes(c));
      const cats = [...xs, ...controls].filter(c => c.kind !== "num" || (c.p && c.p.unique <= 12 && !binary(c) && c.p.unique > 2 && Number.isInteger(c.p.min)));
      return { kind, y, xs, controls, fe: fe.filter(c => c !== y), cats, cluster, robust, logit: /\blogit|logistic\b/.test(q) || (binary(y) && !/\bols|linear\b/.test(q)), probit: /\bprobit\b/.test(q), log: /\blog of\b|\blogged\b|\bln\b/.test(q) };
    }
    if ((m = /\b(?:compare|difference in|differences in|test (?:whether|if)?|does)\s+(?:the\s+)?(?:mean\s+|average\s+)?(.+?)\s+(?:between|across|by|differ(?:s)? (?:by|between|across)|for each)\s+(.+?)(?:\s+groups?)?\s*$/.exec(q)) && col(t, m[1]) && col(t, m[2])) {
      const g = col(t, m[2]); return { kind: g.p && g.p.unique === 2 ? "ttest" : "anova", y: col(t, m[1]), g };
    }
    if ((m = /\b(?:correlation|correlations|correlate|association|relationship)\s+(?:between|of|among)?\s*(.+)$/.exec(q))) { const vs = list(t, m[1].replace(/\s+(?:and|with)\s+/g, ",")); if (vs.length >= 2) return { kind: "corr", vs }; if (!vs.length && /\ball\b/.test(m[1])) return { kind: "corr", vs: t.cols.filter(c => c.kind === "num").slice(0, 8) }; }
    { const numLike = c => c && c.kind === "num", timeLike = c => c && (c.kind === "date" || /\b(year|yr|date|month|quarter|week|day|time|period)\b/.test(norm(c.name)));
      if ((m = /\b(?:how has|how did|how does)\s+(.+?)\s+chang(?:ed?|es?)\s+(?:over|by|across|with)\s+(.+?)\s*$/.exec(q) || /\b(?:line (?:chart|graph|plot)|trend|time series)\s+(?:of\s+)?(?:the\s+)?(?:mean\s+|average\s+)?(.+?)\s+(?:over|by|across|against|per)\s+(.+?)\s*$/.exec(q) || /\b(?:plot|graph|chart)\s+(?:of\s+)?(?:the\s+)?(?:mean\s+|average\s+)?(.+?)\s+over\s+(.+?)\s*$/.exec(q)) && numLike(col(t, m[1])) && col(t, m[2]) && (timeLike(col(t, m[2])) || /\bline|trend|time series|chang/.test(q))) return { kind: "line", y: col(t, m[1]), x: col(t, m[2]) };
      if ((m = /\bbox\s?plots?\s+(?:of\s+)?(.+?)\s+(?:by|across|for each|over|per)\s+(.+?)\s*$/.exec(q)) && numLike(col(t, m[1])) && col(t, m[2])) return { kind: "box", y: col(t, m[1]), g: col(t, m[2]) };
    }
    if ((m = /\b(?:scatter(?:\s*plot)?|plot)\s+(?:of\s+)?(.+?)\s+(?:against|vs|versus|by|on)\s+(.+?)\s*$/.exec(q)) && col(t, m[1]) && col(t, m[2]) && col(t, m[2]).kind === "num") return { kind: "scatter", y: col(t, m[1]), x: col(t, m[2]) };
    if ((m = /\b(?:histogram|distribution|density)\s+(?:of\s+)?(.+?)\s*$/.exec(q)) && col(t, m[1])) return { kind: "hist", y: col(t, m[1]) };
    if ((m = /\b(?:bar (?:chart|graph|plot)|graph|chart|plot)\s+(?:of\s+)?(?:the\s+)?(?:mean\s+|average\s+)?(.+?)\s+(?:by|across|for each|over)\s+(.+?)\s*$/.exec(q)) && col(t, m[1]) && col(t, m[2])) return { kind: "bar", y: col(t, m[1]), g: col(t, m[2]) };
    /* everyday requests: a column analysed, group statistics, top rows, sorting, filtering, missing values, lines, boxes, new columns */
    { const END = "\\s*$", numLike = c => c && c.kind === "num", timeLike = c => c && (c.kind === "date" || /\b(year|yr|date|month|quarter|week|day|time|period)\b/.test(norm(c.name)));
      const STAT = { mean: "mean", average: "mean", avg: "mean", median: "median", sum: "sum", total: "sum", max: "max", maximum: "max", highest: "max", largest: "max", min: "min", minimum: "min", lowest: "min", smallest: "min", count: "count", number: "count", "standard deviation": "sd", sd: "sd" };
      const val = (c, raw) => { const v = String(raw).trim().replace(/^["']|["']$/g, ""); if (c.kind === "num" && /^-?[\d.,]+$/.test(v)) return { num: +v.replace(/,/g, "") }; const hit = c.p && (c.p.top || []).map(x => String(Array.isArray(x) ? x[0] : x && x.value !== undefined ? x.value : x)).find(x => x.toLowerCase() === v.toLowerCase()); return { str: hit || (text => { const i = String(text).toLowerCase().indexOf(v.toLowerCase()); return i >= 0 ? String(text).substr(i, v.length) : v; })(text) }; };
      const OPS = [[/^(?:is |are )?(?:greater than or equal to|at least|>=)$/, ">="], [/^(?:is |are )?(?:less than or equal to|at most|<=)$/, "<="], [/^(?:is |are )?(?:greater than|more than|above|over|bigger than|larger than|higher than|after|>)$/, ">"], [/^(?:is |are )?(?:less than|below|under|smaller than|lower than|before|<)$/, "<"], [/^(?:is not|are not|not equal to|does not equal|isn't|!=|<>)$/, "!="], [/^(?:is|are|equals?|equal to|=|==|is equal to)$/, "=="]];
      const cond = str => { const mm = /^(.+?)\s+(is not|are not|not equal to|does not equal|isn't|!=|<>|(?:is |are )?(?:greater than or equal to|less than or equal to|at least|at most|greater than|more than|less than|above|over|below|under|bigger than|larger than|smaller than|higher than|lower than|after|before)|>=|<=|>|<|==|=|is equal to|equals?|equal to|is|are)\s+(.+?)$/.exec(str.trim()); if (!mm) return null; const c = col(t, mm[1]); if (!c) return null; const op = (OPS.find(([re]) => re.test(mm[2])) || [0, "=="])[1]; return { c, op, v: val(c, mm[3]) }; };
      if ((m = /\b(?:run (?:an? )?(?:full |quick |detailed )?analysis (?:on|of|for)|analy[sz]e|analysis (?:on|of|for)|explore|look at|tell me about|what about|check|inspect|profile)\s+(?:the\s+)?(?:column\s+|variable\s+)?(.+?)(?:\s+(?:column|variable))?(?:\s+(?:for each|for|by|across|per|within|in each)\s+(.+?))?\s*$/.exec(q)) && col(t, m[1])) { const g = m[2] ? col(t, m[2]) : null; return { kind: "col", x: col(t, m[1]), g: g && g !== col(t, m[1]) ? g : null }; }
      if ((m = /\b(mean|average|avg|median|sum|total|max|maximum|highest|largest|min|minimum|lowest|smallest|count|number|standard deviation|sd)\s+(?:of\s+)?(?:the\s+)?(.+?)\s+(?:by|per|for each|across|for every|in each|within|grouped by|group by)\s+(.+?)\s*$/.exec(q)) && col(t, m[2]) && col(t, m[3]) && (numLike(col(t, m[2])) || STAT[m[1]] === "count")) return { kind: "agg", stat: STAT[m[1]], y: col(t, m[2]), g: col(t, m[3]) };
      if ((m = /\b(?:group|grouped)\s+by\s+(.+?)\s+(?:and\s+)?(?:show|get|take|compute|calculate|find|with)?\s*(?:the\s+)?(mean|average|avg|median|sum|total|max|maximum|min|minimum|count)\s+(?:of\s+)?(.+?)\s*$/.exec(q)) && col(t, m[1]) && col(t, m[3])) return { kind: "agg", stat: STAT[m[2]], y: col(t, m[3]), g: col(t, m[1]) };
      if ((m = /\b(top|bottom|largest|biggest|highest|smallest|lowest|first|last)\s+(\d+)\s+(?:rows?\s+|observations?\s+|cases\s+|records?\s+)?(?:by|of|in|for|with the (?:highest|largest|lowest|smallest)|sorted by|ranked by)\s+(.+?)\s*$/.exec(q)) && numLike(col(t, m[3]))) return { kind: "top", n: Math.max(1, Math.min(200, +m[2])), y: col(t, m[3]), low: /bottom|smallest|lowest|last/.test(m[1]) };
      if ((m = /\b(?:first|head|show|list|print|display)\s+(?:the\s+)?(?:first\s+|top\s+)?(\d+)\s+(?:rows?|observations?|lines|cases|records?)\s*$/.exec(q))) return { kind: "head", n: Math.max(1, Math.min(200, +m[1])) };
      if (/^\s*(?:show|list|print|display|view|see)\s+(?:me\s+)?(?:the\s+)?(?:data|table|dataset|rows|first rows|head)\s*$/.test(q)) return { kind: "head", n: 10 };
      if ((m = /\b(?:sort|order|arrange|rank)\s+(?:the\s+|this\s+|it\s+|everything\s+|all\s+)?(?:data\s+|table\s+|sheet\s+|rows\s+)?(?:by|on|with|using|according to|based on|as per|from)?\s*(?:the\s+)?(.+?)(?:\s+(?:in\s+|from\s+)?(descending|desc|decreasing|ascending|asc|increasing|largest first|smallest first|highest first|lowest first|biggest first|high to low|low to high|highest to lowest|lowest to highest|largest to smallest|smallest to largest|z to a|a to z)(?:\s+order)?)?\s*$/.exec(q)) && col(t, m[1])) return { kind: "sort", x: col(t, m[1]), desc: /desc|decreas|largest first|largest to|highest first|highest to|biggest|high to low|z to a/.test(m[2] || "") };
      if ((m = /\b(keep|filter|subset|restrict|select|show|list|display|find|drop|remove|delete|exclude)\s+(?:only\s+)?(?:to\s+)?(?:the\s+)?(?:all\s+)?(?:data\s+|rows?\s+|observations?\s+|obs\s+|cases\s+|records?\s+)?(?:where|with|when|for which|in which|whose|that have|having|if)\s+(.+?)\s*$/.exec(q)) && cond(m[2])) { const c = cond(m[2]); return { kind: /show|list|display|find/.test(m[1]) ? "show" : /drop|remove|delete|exclude/.test(m[1]) ? "dropif" : "keep", ...c }; }
      if (/\b(?:missing|missings|blanks?|empty|nulls?|na|nan)\b/.test(q) && /\b(?:count|how many|number of|check|show|find|where|which|any|are there|summar|report|table of|list)\b/.test(q) && !/\b(?:drop|remove|delete|fill|replace|impute)\b/.test(q)) return { kind: "miss", cols: t.cols.map(c => c.name).filter(n => /^[A-Za-z_]\w*$/.test(n)) };
      if ((m = /\b(?:unique|distinct|different)\s+(?:values?|levels|categories|entries)\s+(?:of|in|for)\s+(.+?)\s*$/.exec(q)) && col(t, m[1])) return { kind: "tab", a: col(t, m[1]), b: null };
      if ((m = /\brename\s+(?:the\s+)?(?:column\s+|variable\s+)?(.+?)\s+(?:to|as|into)\s+([a-z_][\w]*)\s*$/.exec(q)) && col(t, m[1])) return { kind: "rename", x: col(t, m[1]), to: (/\b(?:to|as|into)\s+([A-Za-z_]\w*)\s*[?!.]*\s*$/.exec(String(text)) || [0, m[2]])[1] };
      if ((m = /\b(?:drop|remove|delete)\s+(?:the\s+)?(?:columns?|variables?)\s+(.+?)\s*$/.exec(q)) && list(t, m[1]).length) return { kind: "dropcol", xs: list(t, m[1].replace(/\s+and\s+/g, ",")) };
      if ((m = /\b(?:create|generate|make|add|compute|calculate)\s+(?:a\s+)?(?:new\s+)?(?:variable|column)?\s*(?:called\s+|named\s+)?([a-z_]\w*)\s*(?:=|as|equal to|equals|which is|that is|from)\s*(.+?)\s*(\*|\/|\+|-|times|multiplied by|divided by|over|plus|minus)\s*(.+?)\s*$/.exec(q)) && col(t, m[2]) && (col(t, m[4]) || /^-?[\d.]+$/.test(m[4].trim()))) { const op = { times: "*", "multiplied by": "*", "divided by": "/", over: "/", plus: "+", minus: "-" }[m[3]] || m[3]; return { kind: "calc", name: (new RegExp("\\b(" + m[1] + ")\\b", "i").exec(String(text)) || [0, m[1]])[1], a: col(t, m[2]), op, b: col(t, m[4]) || { lit: +m[4] } }; }
    }
    if ((m = /\b(?:tabulate|tab|frequenc(?:y|ies)|counts?|crosstab(?:ulate)?|cross tab)\s+(?:of\s+)?(.+?)(?:\s+(?:by|and|against|with)\s+(.+?))?\s*$/.exec(q)) && col(t, m[1])) return { kind: "tab", a: col(t, m[1]), b: m[2] ? col(t, m[2]) : null };
    if ((m = /\b(?:summar(?:y|ize|ise)|describe|statistics|stats|mean of|average of|descriptives?)\s*(?:statistics\s*)?(?:of|for)?\s*(.*)$/.exec(q))) { const vs = list(t, m[1]); return { kind: "sum", vs, detail: /\bdetail|median|percentile|skew/.test(q) }; }
    if ((m = /\b(?:create|generate|make|add)\s+(?:a\s+)?(?:new\s+)?(?:variable\s+|column\s+)?(?:for\s+)?(?:the\s+)?(log|square|squared|natural log)\s+(?:of\s+)?(.+?)\s*$/.exec(q)) && col(t, m[2])) return { kind: "gen", fn: /sq/.test(m[1]) ? "sq" : "log", x: col(t, m[2]) };
    if ((m = /\b(?:drop|remove|delete)\s+(?:the\s+)?(?:rows|observations|obs|cases)\s+(?:where|with|that have)\s+(?:missing|no|blank)\s+(.+?)\s*$/.exec(q)) && col(t, m[1])) return { kind: "dropmiss", x: col(t, m[1]) };
    return null;
  }

  /* a request -> code in each language, with the table's real names */
  const vn = c => c.name, rq = n => (/^[A-Za-z.][A-Za-z0-9._]*$/.test(n) ? n : "`" + n + "`"), pq = n => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(n) ? n : `Q("${n}")`);
  function write(r, mode) {
    if (!r || r.kind === "unclear") return null;
    if (r.kind === "reg") {
      const y = r.y, isCat = c => r.cats.includes(c) || r.fe.includes(c), xs = [...r.xs, ...r.controls];
      if (mode === "stata" || mode === "spss_run") {
        const pre = r.log ? `generate ln_${vn(y)} = ln(${vn(y)})\n` : "", yy = r.log ? "ln_" + vn(y) : vn(y);
        const terms = [...xs.map(c => (isCat(c) ? "i." : "") + vn(c)), ...r.fe.map(c => "i." + vn(c))].join(" ");
        return pre + `${r.probit ? "probit" : r.logit ? "logit" : "regress"} ${yy} ${terms}${r.cluster ? `, vce(cluster ${vn(r.cluster)})` : r.robust ? ", vce(robust)" : ""}`;
      }
      if (mode === "spss") return `${r.logit ? "LOGISTIC REGRESSION VARIABLES " + vn(y) + "\n  /METHOD=ENTER " + xs.map(vn).join(" ") + (r.cats.length ? "\n  /CATEGORICAL=" + r.cats.map(vn).join(" ") : "") : "REGRESSION\n  /STATISTICS COEFF OUTS CI(95) R ANOVA\n  /DEPENDENT " + vn(y) + "\n  /METHOD=ENTER " + [...xs, ...r.fe].map(vn).join(" ")}.`;
      if (mode === "r") { const f = `${r.log ? "log(" + rq(vn(y)) + ")" : rq(vn(y))} ~ ${[...xs.map(c => (isCat(c) ? `factor(${rq(vn(c))})` : rq(vn(c)))), ...r.fe.map(c => `factor(${rq(vn(c))})`)].join(" + ")}`;
        return r.logit ? `fit <- glm(${f}, data = data, family = binomial)\nsummary(fit)` : `fit <- lm(${f}, data = data)\nsummary(fit)${r.robust || r.cluster ? "\n# robust/clustered errors: lmtest::coeftest(fit, vcov = sandwich::vcov" + (r.cluster ? `CL, cluster = ~${rq(vn(r.cluster))})` : "HC(fit, type = \"HC1\"))") : ""}`; }
      const f = `${r.log ? `np.log(${pq(vn(y))})` : pq(vn(y))} ~ ${[...xs.map(c => (isCat(c) ? `C(${pq(vn(c))})` : pq(vn(c)))), ...r.fe.map(c => `C(${pq(vn(c))})`)].join(" + ")}`;
      const fit = r.cluster ? `.fit(cov_type="cluster", cov_kwds={"groups": df[${JSON.stringify(vn(r.cluster))}]})` : r.robust ? `.fit(cov_type="HC1")` : ".fit()";
      return `import statsmodels.formula.api as smf${r.log ? "\nimport numpy as np" : ""}\nmodel = smf.${r.logit ? "logit" : "ols"}(${JSON.stringify(f)}, data=df)${fit}\nprint(model.summary())`;
    }
    const t0cols = () => (r.cols || []);
    const filt = how => { const x = vn(r.c), J = JSON.stringify, num = r.v.num !== undefined, lit = num ? String(r.v.num) : J(r.v.str), sop = r.op, neg = { "==": "!=", "!=": "==", ">": "<=", "<": ">=", ">=": "<", "<=": ">" }[sop];
      const sc = `${x} ${sop} ${lit}`, rc = `data$${rq(x)} ${sop} ${lit}`, pc = `df[${J(x)}] ${sop} ${lit}`;
      if (how === "show") return { stata: `list if ${sc}`, r: `subset(data, ${rq(x)} ${sop} ${lit})`, python: `df[${pc}]` };
      if (how === "dropif") return { stata: `drop if ${sc}`, r: `data <- data[!(${rc}) | is.na(${rc}), ]\nnrow(data)`, python: `df = df[~(${pc})]\nlen(df)` };
      return { stata: `keep if ${sc}`, r: `data <- data[which(${rc}), ]\nnrow(data)`, python: `df = df[${pc}]\nlen(df)` }; };
    const S = { sum: () => ({ stata: `summarize ${r.vs.map(vn).join(" ")}${r.detail ? ", detail" : ""}`.trim(), spss: `DESCRIPTIVES VARIABLES=${r.vs.length ? r.vs.map(vn).join(" ") : "ALL"}\n  /STATISTICS=MEAN STDDEV MIN MAX.`, r: r.vs.length ? `summary(data[c(${r.vs.map(c => JSON.stringify(vn(c))).join(", ")})])` : "summary(data)", python: r.vs.length ? `df[${JSON.stringify(r.vs.map(vn))}].describe()` : "df.describe(include='all')" }),
      tab: () => ({ stata: `tabulate ${vn(r.a)}${r.b ? " " + vn(r.b) + ", chi2" : ""}`, spss: r.b ? `CROSSTABS /TABLES=${vn(r.a)} BY ${vn(r.b)}\n  /STATISTICS=CHISQ.` : `FREQUENCIES VARIABLES=${vn(r.a)}.`, r: r.b ? `tab <- table(data$${rq(vn(r.a))}, data$${rq(vn(r.b))})\ntab\nchisq.test(tab)` : `table(data$${rq(vn(r.a))})`, python: r.b ? `pd.crosstab(df[${JSON.stringify(vn(r.a))}], df[${JSON.stringify(vn(r.b))}], margins=True)` : `df[${JSON.stringify(vn(r.a))}].value_counts()` }),
      corr: () => ({ stata: `pwcorr ${r.vs.map(vn).join(" ")}, sig obs`, spss: `CORRELATIONS /VARIABLES=${r.vs.map(vn).join(" ")}\n  /PRINT=TWOTAIL.`, r: `cor(data[c(${r.vs.map(c => JSON.stringify(vn(c))).join(", ")})], use = "pairwise.complete.obs")`, python: `df[${JSON.stringify(r.vs.map(vn))}].corr()` }),
      ttest: () => ({ stata: `ttest ${vn(r.y)}, by(${vn(r.g)})`, spss: `T-TEST GROUPS=${vn(r.g)}\n  /VARIABLES=${vn(r.y)}.`, r: `t.test(${rq(vn(r.y))} ~ ${rq(vn(r.g))}, data = data)`, python: `from scipy import stats\na, b = [g[${JSON.stringify(vn(r.y))}].dropna() for _, g in df.groupby(${JSON.stringify(vn(r.g))})]\nstats.ttest_ind(a, b, equal_var=False)` }),
      anova: () => ({ stata: `oneway ${vn(r.y)} ${vn(r.g)}, tabulate`, spss: `ONEWAY ${vn(r.y)} BY ${vn(r.g)}\n  /STATISTICS DESCRIPTIVES.`, r: `summary(aov(${rq(vn(r.y))} ~ factor(${rq(vn(r.g))}), data = data))`, python: `import statsmodels.formula.api as smf\nimport statsmodels.api as sm\nsm.stats.anova_lm(smf.ols(${JSON.stringify(pq(vn(r.y)) + " ~ C(" + pq(vn(r.g)) + ")")}, data=df).fit())` }),
      scatter: () => ({ stata: `twoway (scatter ${vn(r.y)} ${vn(r.x)}) (lfit ${vn(r.y)} ${vn(r.x)})`, spss: `GRAPH /SCATTERPLOT(BIVAR)=${vn(r.x)} WITH ${vn(r.y)}.`, r: `plot(data$${rq(vn(r.x))}, data$${rq(vn(r.y))}, pch = 19, xlab = "${vn(r.x)}", ylab = "${vn(r.y)}")\nabline(lm(${rq(vn(r.y))} ~ ${rq(vn(r.x))}, data = data), col = "red")`, python: `import matplotlib.pyplot as plt\ndf.plot.scatter(x=${JSON.stringify(vn(r.x))}, y=${JSON.stringify(vn(r.y))})\nplt.show()` }),
      hist: () => ({ stata: `histogram ${vn(r.y)}`, spss: `GRAPH /HISTOGRAM=${vn(r.y)}.`, r: `hist(data$${rq(vn(r.y))}, main = "${vn(r.y)}", col = "steelblue")`, python: `import matplotlib.pyplot as plt\ndf[${JSON.stringify(vn(r.y))}].plot.hist(bins=20)\nplt.show()` }),
      bar: () => ({ stata: `graph bar (mean) ${vn(r.y)}, over(${vn(r.g)})`, spss: `GRAPH /BAR(SIMPLE)=MEAN(${vn(r.y)}) BY ${vn(r.g)}.`, r: `barplot(tapply(data$${rq(vn(r.y))}, data$${rq(vn(r.g))}, mean, na.rm = TRUE), main = "Mean ${vn(r.y)} by ${vn(r.g)}")`, python: `import matplotlib.pyplot as plt\ndf.groupby(${JSON.stringify(vn(r.g))})[${JSON.stringify(vn(r.y))}].mean().plot.bar()\nplt.show()` }),
      gen: () => { const nm = (r.fn === "log" ? "ln_" : "") + vn(r.x) + (r.fn === "sq" ? "_sq" : ""); return { stata: `generate ${nm} = ${r.fn === "log" ? `ln(${vn(r.x)})` : `${vn(r.x)}^2`}`, spss: `COMPUTE ${nm} = ${r.fn === "log" ? `LN(${vn(r.x)})` : `${vn(r.x)}**2`}.\nEXECUTE.`, r: `data$${nm} <- ${r.fn === "log" ? `log(data$${rq(vn(r.x))})` : `data$${rq(vn(r.x))}^2`}`, python: `df[${JSON.stringify(nm)}] = ${r.fn === "log" ? `np.log(df[${JSON.stringify(vn(r.x))}])` : `df[${JSON.stringify(vn(r.x))}] ** 2`}` }; },
      col: () => { const x = vn(r.x), g = r.g && vn(r.g), num = r.x.kind === "num", J = JSON.stringify;
        if (g && num) return { stata: `tabstat ${x}, by(${g}) stat(mean sd median min max n)\ngraph bar (mean) ${x}, over(${g})`, r: `aggregate(${rq(x)} ~ ${rq(g)}, data = data, FUN = function(v) c(mean = mean(v), sd = sd(v), median = median(v), n = length(v)))\nboxplot(${rq(x)} ~ ${rq(g)}, data = data, main = "${x} by ${g}", col = "steelblue")`, python: `import matplotlib.pyplot as plt\nprint(df.groupby(${J(g)})[${J(x)}].agg(["mean", "std", "median", "min", "max", "count"]))\ndf.groupby(${J(g)})[${J(x)}].mean().plot.bar(title="Mean ${x} by ${g}")\nplt.show()` };
        if (g) return { stata: `tabulate ${x} ${g}, chi2`, r: `tab <- table(data$${rq(x)}, data$${rq(g)})\ntab\nchisq.test(tab)`, python: `import pandas as pd\npd.crosstab(df[${J(x)}], df[${J(g)}])` };
        return num ? { stata: `summarize ${x}, detail\nhistogram ${x}`, r: `summary(data$${rq(x)})\ncat("sd:", sd(data$${rq(x)}, na.rm = TRUE), " missing:", sum(is.na(data$${rq(x)})), "\\n")\nhist(data$${rq(x)}, main = "${x}", xlab = "${x}", col = "steelblue")`, python: `import matplotlib.pyplot as plt\nprint(df[${J(x)}].describe())\nprint("missing:", df[${J(x)}].isna().sum(), " skew:", round(df[${J(x)}].skew(), 3))\ndf[${J(x)}].plot.hist(bins=20, title=${J(x)})\nplt.show()` }
          : { stata: `tabulate ${x}`, r: `sort(table(data$${rq(x)}, useNA = "ifany"), decreasing = TRUE)\nbarplot(sort(table(data$${rq(x)}), decreasing = TRUE), main = "${x}", col = "steelblue")`, python: `import matplotlib.pyplot as plt\nprint(df[${J(x)}].value_counts(dropna=False))\ndf[${J(x)}].value_counts().head(20).plot.bar(title=${J(x)})\nplt.show()` }; },
      agg: () => { const y = vn(r.y), g = vn(r.g), J = JSON.stringify, st = r.stat, pf = { mean: "mean", median: "median", sum: "sum", max: "max", min: "min", count: "count", sd: "std" }[st], rf = { mean: "mean", median: "median", sum: "sum", max: "max", min: "min", count: "length", sd: "sd" }[st], sf = { mean: "mean", median: "median", sum: "sum", max: "max", min: "min", count: "n", sd: "sd" }[st];
        return { stata: `tabstat ${y}, by(${g}) stat(${sf}${sf === "n" ? "" : " n"})`, r: `aggregate(${rq(y)} ~ ${rq(g)}, data = data, FUN = ${rf})`, python: `df.groupby(${J(g)})[${J(y)}].${pf}()` }; },
      top: () => { const y = vn(r.y), J = JSON.stringify; return { stata: `preserve\ngsort ${r.low ? "" : "-"}${y}\nlist in 1/${r.n}\nrestore`, r: `head(data[order(${r.low ? "" : "-"}data$${rq(y)}), ], ${r.n})`, python: `df.${r.low ? "nsmallest" : "nlargest"}(${r.n}, ${J(y)})` }; },
      head: () => ({ stata: `list in 1/${r.n}`, r: `head(data, ${r.n})`, python: `df.head(${r.n})` }),
      sort: () => { const x = vn(r.x), J = JSON.stringify; return { stata: r.desc ? `gsort -${x}` : `sort ${x}`, r: `data <- data[order(${r.desc ? "-xtfrm(" : ""}data$${rq(x)}${r.desc ? ")" : ""}), ]\nhead(data, 10)`, python: `df = df.sort_values(${J(x)}${r.desc ? ", ascending=False" : ""})\ndf.head(10)` }; },
      keep: () => filt("keep"), show: () => filt("show"), dropif: () => filt("dropif"),
      miss: () => ({ stata: t0cols().slice(0, 20).map(n => `count if missing(${n})`).join("\n") || "codebook", r: `colSums(is.na(data))`, python: `df.isna().sum()` }),
      line: () => { const y = vn(r.y), x = vn(r.x), J = JSON.stringify; return { stata: `preserve\ncollapse (mean) ${y}, by(${x})\nline ${y} ${x}\nrestore`, r: `m <- aggregate(${rq(y)} ~ ${rq(x)}, data = data, FUN = mean)\nplot(m[[1]], m[[2]], type = "l", lwd = 2, col = "steelblue", xlab = "${x}", ylab = "Mean ${y}", main = "${y} over ${x}")\nm`, python: `import matplotlib.pyplot as plt\nm = df.groupby(${J(x)})[${J(y)}].mean()\nm.plot(title="${y} over ${x}", ylabel="Mean ${y}")\nplt.show()\nprint(m)` }; },
      box: () => { const y = vn(r.y), g = vn(r.g), J = JSON.stringify; return { stata: `graph box ${y}, over(${g})`, r: `boxplot(${rq(y)} ~ ${rq(g)}, data = data, main = "${y} by ${g}", col = "steelblue")`, python: `import matplotlib.pyplot as plt\ndf.boxplot(column=${J(y)}, by=${J(g)})\nplt.show()` }; },
      rename: () => ({ stata: `rename ${vn(r.x)} ${r.to}`, r: `names(data)[names(data) == ${JSON.stringify(vn(r.x))}] <- ${JSON.stringify(r.to)}\nnames(data)`, python: `df = df.rename(columns={${JSON.stringify(vn(r.x))}: ${JSON.stringify(r.to)}})\nlist(df.columns)` }),
      dropcol: () => ({ stata: `drop ${r.xs.map(vn).join(" ")}`, r: r.xs.map(c => `data$${rq(vn(c))} <- NULL`).join("\n") + "\nnames(data)", python: `df = df.drop(columns=${JSON.stringify(r.xs.map(vn))})\nlist(df.columns)` }),
      calc: () => { const J = JSON.stringify, a = vn(r.a), b = r.b.lit !== undefined ? String(r.b.lit) : null, bn = b === null ? vn(r.b) : null; return { stata: `generate ${r.name} = ${a} ${r.op} ${b ?? bn}\nsummarize ${r.name}`, r: `data$${r.name} <- data$${rq(a)} ${r.op} ${b ?? "data$" + rq(bn)}\nsummary(data$${r.name})`, python: `df[${J(r.name)}] = df[${J(a)}] ${r.op} ${b ?? `df[${J(bn)}]`}\ndf[${J(r.name)}].describe()` }; },
      dropmiss: () => ({ stata: `drop if missing(${vn(r.x)})`, spss: `SELECT IF NOT MISSING(${vn(r.x)}).\nEXECUTE.`, r: `data <- data[!is.na(data$${rq(vn(r.x))}), ]`, python: `df = df.dropna(subset=[${JSON.stringify(vn(r.x))}])` }),
    }[r.kind]; if (!S) return null; const o = S(); return mode === "spss_run" ? o.stata : o[mode];
  }

  /* SPSS syntax -> the Stata engine's commands (column names in the table's own case) */
  function spssToStata(t, code) {
    const name = w => { const c = t.cols.find(c => c.name.toLowerCase() === String(w).toLowerCase()); return c ? c.name : w; };
    const names = s => String(s).trim().split(/[\s,]+/).filter(w => w && !/^(with|by|to)$/i.test(w)).map(name);
    const allNum = () => t.cols.filter(c => c.kind === "num").map(c => c.name);
    const cmds = String(code).replace(/\*[^\n]*\./g, "").split(/\.\s*(?:\n|$)/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean), out = [], skipped = [];
    for (const c of cmds) {
      let m; const u = c.toUpperCase();
      if ((m = /^DESCRIPTIVES\s+(?:VARIABLES\s*=\s*)?(.+?)(?:\s*\/.*)?$/i.exec(c))) out.push(`summarize ${/^all$/i.test(m[1].trim()) ? allNum().join(" ") : names(m[1]).join(" ")}`);
      else if ((m = /^FREQUENCIES\s+(?:VARIABLES\s*=\s*)?(.+?)(?:\s*\/.*)?$/i.exec(c))) names(m[1]).forEach(v => out.push(`tabulate ${v}`));
      else if ((m = /^CROSSTABS\s+\/?TABLES\s*=\s*(.+?)\s+BY\s+(.+?)(?:\s*\/.*)?$/i.exec(c))) out.push(`tabulate ${names(m[1])[0]} ${names(m[2])[0]}${/CHISQ/i.test(c) ? ", chi2" : ""}`);
      else if ((m = /^CORRELATIONS\s+\/?VARIABLES\s*=\s*(.+?)(?:\s*\/.*)?$/i.exec(c))) out.push(`pwcorr ${names(m[1]).join(" ")}, sig obs`);
      else if (/^REGRESSION\b/i.test(c)) { const y = /\/DEPENDENT\s+(\S+)/i.exec(c), x = /\/METHOD\s*=\s*(?:ENTER|STEPWISE|FORWARD|BACKWARD)\s+(.+?)(?:\s*\/|$)/i.exec(c); if (y && x) out.push(`regress ${name(y[1])} ${names(x[1]).join(" ")}`); else skipped.push(c); }
      else if (/^LOGISTIC REGRESSION\b/i.test(c)) { const y = /VARIABLES\s*=?\s*(\S+)/i.exec(c), x = /\/METHOD\s*=\s*ENTER\s+(.+?)(?:\s*\/|$)/i.exec(c), cat = /\/CATEGORICAL\s*=\s*(.+?)(?:\s*\/|$)/i.exec(c), cs = cat ? names(cat[1]) : []; if (y && x) out.push(`logit ${name(y[1])} ${names(x[1]).map(v => (cs.includes(v) ? "i." : "") + v).join(" ")}`); else skipped.push(c); }
      else if ((m = /^T-TEST\s+GROUPS\s*=\s*(\S+?)(?:\s*\(.*?\))?\s*\/\s*VARIABLES\s*=\s*(.+?)(?:\s*\/.*)?$/i.exec(c))) names(m[2]).forEach(v => out.push(`ttest ${v}, by(${name(m[1])})`));
      else if ((m = /^ONEWAY\s+(.+?)\s+BY\s+(\S+)/i.exec(c))) names(m[1]).forEach(v => out.push(`oneway ${v} ${name(m[2])}, tabulate`));
      else if ((m = /^MEANS\s+(?:TABLES\s*=\s*)?(.+?)\s+BY\s+(\S+)/i.exec(c))) out.push(`tabstat ${names(m[1]).join(" ")}, by(${name(m[2])}) stat(mean sd n)`);
      else if ((m = /^EXAMINE\s+VARIABLES\s*=\s*(.+?)(?:\s+BY\s+(\S+))?(?:\s*\/.*)?$/i.exec(c))) out.push(`tabstat ${names(m[1]).join(" ")}${m[2] ? `, by(${name(m[2])})` : ","} stat(mean sd median min max n)`);
      else if ((m = /^COMPUTE\s+(\S+)\s*=\s*(.+)$/i.exec(c))) out.push(`generate ${m[1]} = ${m[2].replace(/\bLN\(/gi, "ln(").replace(/\bLG10\(/gi, "log10(").replace(/\bSQRT\(/gi, "sqrt(").replace(/\bABS\(/gi, "abs(").replace(/\*\*/g, "^").replace(/\b[A-Za-z_]\w*\b/g, w => name(w))}`);
      else if ((m = /^SELECT IF\s*\(?(.+?)\)?$/i.exec(c))) out.push(`keep if ${m[1].replace(/\bNOT MISSING\((\w+)\)/gi, (x, v) => `!missing(${name(v)})`).replace(/\bMISSING\((\w+)\)/gi, (x, v) => `missing(${name(v)})`).replace(/\s=\s/g, " == ").replace(/\bAND\b/gi, "&").replace(/\bOR\b/gi, "|").replace(/\bNE\b|~=/gi, "!=").replace(/\bGE\b/gi, ">=").replace(/\bLE\b/gi, "<=").replace(/\bGT\b/gi, ">").replace(/\bLT\b/gi, "<")}`);
      else if ((m = /^SORT CASES\s+BY\s+(.+)$/i.exec(c))) out.push(`sort ${names(m[1].replace(/\([AD]\)/gi, "")).join(" ")}`);
      else if ((m = /^GRAPH\s+\/SCATTERPLOT(?:\(BIVAR\))?\s*=\s*(\S+)\s+WITH\s+(\S+)/i.exec(c))) out.push(`twoway (scatter ${name(m[2])} ${name(m[1])}) (lfit ${name(m[2])} ${name(m[1])})`);
      else if ((m = /^GRAPH\s+\/HISTOGRAM(?:\(NORMAL\))?\s*=\s*(\S+)/i.exec(c))) out.push(`histogram ${name(m[1])}`);
      else if ((m = /^GRAPH\s+\/BAR(?:\(SIMPLE\))?\s*=\s*(?:MEAN|SUM|COUNT)\((\S+?)\)\s+BY\s+(\S+)/i.exec(c))) out.push(`graph bar (${/SUM/i.test(c) ? "sum" : "mean"}) ${name(m[1])}, over(${name(m[2])})`);
      else if (/^(EXECUTE|DATASET|GET|SAVE|OUTPUT|SET|TITLE|NEW FILE)\b/i.test(u)) continue;
      else skipped.push(c);
    }
    return { stata: out.join("\n"), skipped };
  }

  /* reading the output: what a fitted model says, in words, and what to run next */
  function explain(r, outText, mode, t) {
    const out = String(outText || ""), tips = [], lines = [];
    if (r && r.kind === "reg") {
      const n = /Number of obs\s*=\s*([\d,]+)/i.exec(out) || /(\d+)\s+observations? (?:used|deleted)/i.exec(out), r2 = /R-squared\s*=\s*([\d.]+)/i.exec(out) || /Multiple R-squared:\s*([\d.]+)/i.exec(out) || /R-squared:\s*([\d.]+)/i.exec(out), pr2 = /Pseudo R2\s*=\s*([\d.]+)/i.exec(out);
      if (n || r2 || pr2) lines.push(`The model uses ${n ? n[1] + " rows" : "the complete rows"}${r2 ? ` and explains ${(+r2[1] * 100).toFixed(1)}% of the variation in ${r.y.name}` : pr2 ? ` (pseudo R² ${pr2[1]})` : ""}.`);
      for (const x of r.xs) {
        const re = new RegExp("^\\s*" + x.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\|?\\s+(-?[\\d.]+(?:e-?\\d+)?)\\s+([\\d.]+(?:e-?\\d+)?)\\s+(-?[\\d.]+)\\s+([\\d.]+(?:e-?\\d+)?)", "mi"), m = re.exec(out);
        if (m) { const b = +m[1], p = +m[4], sig = p < 0.05;
          lines.push(`**${x.name}**: ${r.logit ? `log-odds ${b >= 0 ? "up" : "down"} by ${Math.abs(b).toPrecision(3)}` : `${b >= 0 ? "+" : "−"}${Math.abs(b).toPrecision(3)} in ${r.y.name} per one-unit ${x.p && x.p.unique === 2 ? "difference (1 against 0)" : "increase"}`}${r.controls.length || r.fe.length ? ", holding the other variables fixed" : ""} (p = ${p < 0.001 ? "< 0.001" : p.toFixed(3)}) — ${sig ? "unlikely to be chance alone" : "could well be chance"}.`); }
      }
      if (!r.robust && !r.cluster) tips.push(mode === "stata" ? "Same model with robust standard errors" : "Same model with robust errors");
      const grp = t.cols.find(c => c !== r.y && !r.xs.includes(c) && !r.controls.includes(c) && (c.kind === "cat" || c.kind === "text") && c.p && c.p.unique > 2 && c.p.unique < Math.max(10, t.n / 5));
      if (grp && !r.cluster) tips.push(`Cluster the errors by ${grp.name}`);
      const extra = t.cols.find(c => c !== r.y && !r.xs.includes(c) && !r.controls.includes(c) && !r.fe.includes(c) && c.kind === "num" && c.p && !c.p.idLike && !/\bid\b/.test(norm(c.name)));
      if (extra) tips.push(`Add ${extra.name} as a control`);
      tips.push(`Histogram of ${r.y.name}`);
      lines.push("This shows association in this data; it does not prove cause unless the design does.");
    } else if (r && (r.kind === "ttest" || r.kind === "anova")) {
      const p = /Pr\(\|T\| > \|t\|\)\s*=\s*([\d.]+)/.exec(out) || /Prob > F\s*=?\s*([\d.]+)/.exec(out) || /Prob > F\s+([\d.]+)/.exec(out) || /p-value\s*[=<]\s*([\d.e-]+)/.exec(out);
      if (p) lines.push(`${r.y.name} ${+p[1] < 0.05 ? "differs" : "does not clearly differ"} across ${r.g.name} (p = ${(+p[1]).toFixed(3)}).`);
      tips.push(`Graph of mean ${r.y.name} by ${r.g.name}`, `Regress ${r.y.name} on ${r.g.name}`);
    } else if (r && r.kind === "sum") { const v = (r.vs[0] || t.cols.find(c => c.kind === "num")); if (v) tips.push(`Histogram of ${v.name}`, `Summarize ${v.name} in detail`); }
    else if (r && r.kind === "corr" && r.vs.length >= 2) tips.push(`Scatter ${r.vs[0].name} against ${r.vs[1].name}`, `Regress ${r.vs[0].name} on ${r.vs.slice(1).map(c => c.name).join(" and ")}`);
    else if (r && r.kind === "col") { const y = r.x.kind === "num" ? r.x : null, g = r.g || t.cols.find(c => c !== r.x && (c.kind === "cat" || c.kind === "text") && c.p && c.p.unique >= 2 && c.p.unique <= 12), x2 = t.cols.find(c => c !== r.x && c.kind === "num" && c.p && !c.p.idLike);
      if (y) { const sk = /Skewness\s+(-?[\d.]+)/i.exec(out), mn = /Mean\s+(-?[\d.,e+-]+)/i.exec(out) || /mean\s+(-?[\d.e+-]+)/.exec(out); if (mn) lines.push(`**${y.name}** averages ${mn[1]}${sk ? `; skewness ${sk[1]} (${Math.abs(+sk[1]) < 0.5 ? "roughly symmetric" : +sk[1] > 0 ? "a long right tail" : "a long left tail"})` : ""}.`); }
      if (y && g && !r.g) tips.push(`Mean of ${y.name} by ${g.name}`, `Box plot of ${y.name} by ${g.name}`); if (y && x2) tips.push(`Regress ${y.name} on ${x2.name}`); if (!y && x2) tips.push(`Mean of ${x2.name} by ${r.x.name}`, `Box plot of ${x2.name} by ${r.x.name}`); }
    else if (r && r.kind === "agg") tips.push(`Box plot of ${r.y.name} by ${r.g.name}`, `Compare ${r.y.name} across ${r.g.name}`, `Histogram of ${r.y.name}`);
    else if (r && r.kind === "line") tips.push(`Regress ${r.y.name} on ${r.x.name}`, `Summarize ${r.y.name} in detail`);
    else if (r && r.kind === "box") tips.push(`Compare ${r.y.name} across ${r.g.name}`, `Mean of ${r.y.name} by ${r.g.name}`);
    else if (r && (r.kind === "top" || r.kind === "hist" || r.kind === "scatter")) { const y = r.y, g = t.cols.find(c => c !== y && (c.kind === "cat" || c.kind === "text") && c.p && c.p.unique >= 2 && c.p.unique <= 12); tips.push(`Summarize ${y.name} in detail`); if (g) tips.push(`Mean of ${y.name} by ${g.name}`); if (r.x) tips.push(`Regress ${y.name} on ${r.x.name}`); }
    else if (r && (r.kind === "keep" || r.kind === "dropif" || r.kind === "sort" || r.kind === "calc" || r.kind === "rename" || r.kind === "dropcol" || r.kind === "head" || r.kind === "miss" || r.kind === "show") || !r) { const y = t.cols.find(c => c.kind === "num" && c.p && !c.p.idLike), g = t.cols.find(c => (c.kind === "cat" || c.kind === "text") && c.p && c.p.unique >= 2 && c.p.unique <= 12), x2 = t.cols.find(c => c !== y && c.kind === "num" && c.p && !c.p.idLike);
      if (y) tips.push(`Analyse ${y.name}`); if (y && g) tips.push(`Mean of ${y.name} by ${g.name}`); if (y && x2) tips.push(`Regress ${y.name} on ${x2.name}`); }
    else if (r && r.kind === "tab" && r.a) { const y = t.cols.find(c => c.kind === "num" && !c.p.idLike); if (y) tips.push(`Compare ${y.name} across ${r.a.name}`); }
    return { text: lines.join("\n\n"), next: tips.slice(0, 3) };
  }

  /* a request the rules do not cover: the cloud AI writes the code, from the column names and types only */
  async function cloud(text, mode, t, signal, failed) {
    const lang = { excel: "one Excel formula for a new column. Write it for the first data row. Refer to this row's value of a column as [column name] in square brackets, and, only when a single number over a whole column is asked for, to the whole column by its letter range such as C:C (the columns are lettered A, B, C… in the order listed below). Before the formula put one line: name: short_column_name", stata: "Stata", spss: "SPSS syntax", r: "R (the data frame is `data`)", python: "Python with pandas (the DataFrame is `df`; statsmodels and scipy are available)" }[mode];
    const brief = `Write ${lang} code for the request. Reply with one fenced code block only, using the exact variable names below, no tools, no explanation.\n${t.n} rows. Variables:\n` + t.cols.slice(0, 80).map(c => `${c.name} (${c.kind}${c.p && c.p.unique <= 12 && c.kind !== "num" ? ": " + (c.p.top || []).slice(0, 6).map(x => x[0]).join(", ") : ""}${c.label ? "; " + c.label : ""})`).join("\n");
    const messages = failed ? [{ role: "user", content: text }, { role: "assistant", content: "```\n" + failed.code + "\n```" }, { role: "user", content: `That code failed with this error:\n${String(failed.error).slice(0, 900)}\nWrite corrected ${lang.split(" (")[0]} code. One fenced code block only.` }] : [{ role: "user", content: text }];
    let r, j;
    for (let tries = 0; ; tries++) {
      try { r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit", signal: AbortSignal.any([signal, AbortSignal.timeout(75000)]),
        body: JSON.stringify({ mode: "file", file: { kind: "table", name: "Dataset", brief }, messages, stream: false, options: { deep: false, research: false, task: "code" } }) }); }
      catch (e) { if (tries >= 2 || signal.aborted) throw new Error("The AI could not be reached just now."); await new Promise(ok => setTimeout(ok, 5000)); continue; }
      j = await r.json().catch(() => ({}));
      if ([429, 502, 503, 504].includes(r.status) && tries < 2 && j.reason !== "quota") { await new Promise(ok => setTimeout(ok, Math.max(3, Math.min(20, +j.wait || 6)) * 1000)); continue; }
      break;
    }
    if (!r.ok || !j.ok) throw new Error(j.message || "The AI could not answer just now.");
    const said = (j.content || []).filter(b => b.type === "text").map(b => b.text).join("\n"), m = /```[a-zA-Z]*\n([\s\S]*?)```/.exec(said);
    const code = (m ? m[1] : said).trim(); if (!code || /^(sorry|i can|i cannot)/i.test(code)) throw new Error("The AI did not return code.");
    /* the sheet reads the column's name and its formula from separate lines; some models put both on one */
    return mode === "excel" ? code.replace(/^\s*name\s*:\s*([\w ]{1,40}?)\s*(=.+)$/im, "name: $1\n$2") : code;
  }
  /* a request in words that happens to begin with a command's name ("sort by price descending", "keep rows where year > 2010",
     "histogram of income", "create ratio = a / b"): the rules read it, and its second word is not a column or a keyword */
  function wordy(t, text, mode) {
    const s = String(text).trim(); if (!s || s.includes("\n")) return false;
    const w = s.split(/\s+/), second = (w[1] || "").replace(/^-/, "").replace(/,$/, "").toLowerCase();
    if (mode === "stata") { if (w.length < 3 || /^(if|in|using)$/.test(second) || /[()=]/.test(second)) return false; const isCol = t.cols.some(c => c.name.toLowerCase() === second); if (isCol && !/\s(to|as|into)\s/.test(s)) return false; if (isCol && /,/.test(s)) return false; const r = parse(t, s); return !!r && r.kind !== "unclear"; }
    if (!/^(create|add|make|generate|compute|calculate)\b/i.test(s)) return false; const r = parse(t, s); return !!r && r.kind === "calc";
  }
  return { isEnglish, wordy, parse, write, spssToStata, explain, cloud, col };
})();
