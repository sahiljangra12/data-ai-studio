/* Data AI Studio: everyday table questions the built-in reader answers on the device, with no AI.
   - typo repair: "totl revenu by regon" -> "total revenue by region" (words close to a column, a value or a statistic)
   - "compare North and South revenue": two or more values of one column, side by side
   - "how many rows have no region": missing values in a column
   - "orders over $5,000", "rows where units below 3": a filter on a measure, counted, summed and listed
   - "why is West revenue lower": the gap split into how many rows and how much per row, and which group explains most of it
   Each answer is computed from every row of the open table. Needs core.js. Sets TableQuick. */
const TableQuick = (() => {
  const norm = s => String(s ?? "").toLowerCase().replace(/[_.\-/]+/g, " ").replace(/[^\p{L}\p{N}$% ]+/gu, " ").replace(/\s+/g, " ").trim();
  const isNum = c => c && c.kind === "num";
  const MONEY = /\b(revenue|sales|amount|price|cost|income|profit|spend|spent|budget|salary|wage|pay|total|value|fee|\$)\b/;
  const valid = v => v !== null && v !== undefined && v !== "" && !(typeof v === "number" && Number.isNaN(v));
  const fmt = v => (Math.abs(v) >= 100 || Number.isInteger(v) ? Math.round(v).toLocaleString("en-US") : (+v.toFixed(2)).toLocaleString("en-US"));
  const pct = (a, b) => (b ? ((a - b) / Math.abs(b)) * 100 : 0);
  const catCols = t => t.cols.filter(c => (c.kind === "cat" || c.kind === "text" || c.kind === "bool") && c.p && c.p.unique >= 2 && c.p.unique <= 60);
  const values = c => [...new Set(c.v.filter(valid))];
  const measures = t => t.cols.filter(c => isNum(c) && !(c.p && c.p.idLike) && !/\b(id|code|zip|phone|year)\b/.test(norm(c.name)));
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  /* ordinary words that are never typos for a column name ("predict" is not "product") */
  const COMMON = new Set("race races face faces pace place places space date dates data late rate gate state stage page wage age game games name names same some come home time times line lines fine find mine kind mind wind land hand band bond long song strong wrong short shorter shorten shortest longer longest distance getting going gone done being been seen made make makes taken take takes used uses user test tests text next best rest west east past last least list lost cost most post host how now new few low high slow fast hard card care case cause base basis bases side size sizes since price prize pride ride rice nice free three tree true blue flue clue club cluster water later latter letter better matter after often when then them they their there these those where here hers his him her has had half full pull poll pool cool tool food good wood word words work works world worse worth north south month mouth health wealth earth birth death with width depth left right light night weight height eight great greater smaller small smart start star store story score scores more core code codes mode modes move movie movies love live lives life wife wide wise rise raise sale male female human woman women men many money any only once each every ever never even event events odd odds add added adds old sold told cold hold gold bold bald ball call calls fall falls tall wall well tell sell cell fell feel feet meet meat mean means near year years wear hear hour hours your four five six seven nine ten hundred thousand million first second third fourth half quarter people person member members union earn earns earned different differ difference paid pay pays plan plans play plays player players team teams item items issue issues total label labels header headers valid usable odd strange typo typos inconsistent consistent proportion part parts party port sport sports report import export important predict predicts predicted prediction predictions forecast forecasts regress regression model models modelling modeling explain explains affect affects effect effects impact impacts compare compared comparing comparison correlate correlation correlations average averages median trend trends distribution group groups using based against between across during versus percent percentage share shares rate rates ratio growth change changes increase increases decrease decreases higher lower rise rises fall falls most least best worst show list plot chart graph draw table column columns value values data dataset file sheet report summary summarise summarize analyse analyze analysis test tests significant difference differences relationship which where when there their these those could would should about totals sold sell sells selling sale made make makes earn earned bought buy each every year years month months week weeks daily monthly yearly annual quarter quarters top bottom first last next previous highest lowest biggest smallest largest more less many much number numbers count counts rows row record records people person customers customer orders order missing blank empty null filter sort rank ranking percent outlier outliers spread range minimum maximum mean means standard deviation variance chance cause causes reason reasons happen happened why what which whose whom rising risen rose falling fallen fell growing grown grew declining decline declined declines dropping dropped drops climbing climbed shrinking shrank going getting gotten changing changed trending moving moved staying stayed doing does done having higher highest larger smaller longer shorter better worse cheaper dearer older newer younger richer poorer faster slower stronger weaker heavier lighter bigger warmer colder wetter drier since until before after around within without overall typical usual normal unusual strange wrong right correct incorrect pattern patterns related relate relates linked associated association predictor predictors factor factors driver drivers explain explained affecting influence influences matter matters really actually exactly roughly approximately significant significance confidence interval intervals robust cluster clustered fixed effects random coefficient coefficients slope slopes intercept residual residuals squared logistic linear quadratic quantile quantiles percentile percentiles deviation deviations histogram scatter boxplot violin heatmap visualise visualize summary describe description descriptive statistics statistic tabulate tabulation crosstab frequency frequencies proportion proportions likely unlikely whether something anything everything nothing someone anyone people's country countries state states city cities district districts total".split(" "));
  const STATS = ["total", "average", "mean", "median", "maximum", "minimum", "count", "number", "region", "month", "year", "plot", "chart", "compare", "highest", "lowest", "missing", "correlation", "between", "against", "product", "customer", "category", "revenue", "sales", "quantity", "price"];
  /* words a letter or two away from a column name, a category value or a statistic word, put right */
  function fix(t, q) {
    const vocab = new Set(STATS), own = new Set();                     // own: words of this table's columns and values
    t.cols.forEach(c => { norm(c.name).split(" ").forEach(w => w.length >= 4 && (vocab.add(w), own.add(w))); });
    catCols(t).forEach(c => values(c).slice(0, 60).forEach(v => norm(v).split(" ").forEach(w => w.length >= 4 && (vocab.add(w), own.add(w)))));
    const names = new Set(t.cols.flatMap(c => [String(c.name).toLowerCase().replace(/[^a-z]/g, ""), ...String(c.name).toLowerCase().split(/[^a-z]+/)]).filter(Boolean));   // a column's own name is never "corrected" (POP_EST is not "lowest")
    const words = q.split(/(\s+)/); let changed = false;
    const out = words.map(w => {
      const k = w.toLowerCase().replace(/[^a-z]/g, ""); if (k.length < 4 || names.has(k) || /[_A-Z].*[_A-Z]|_/.test(w) || vocab.has(k) || COMMON.has(k) || vocab.has(k.replace(/e?s$/, "")) || [...vocab].some(v => v === k + "s" || v + "s" === k || v + "es" === k) || /^(orders?|rows?|items?|records?|values?|numbers?|people|years?|months?|days?|weeks?)$/.test(k) || /^(what|which|show|with|from|that|this|have|were|does|over|under|more|less|than|each|much|many|give|tell|about|after|before|into|only|per|rows|plot|graph|draw)$/.test(k)) return w;
      let best = null, bd = 9; for (const v of vocab) { const d = lev(k, v); if (d < bd || (d === bd && best && v.length > best.length)) { bd = d; best = v; } }
      /* a real word is only ever changed into another form of itself that the table holds ("smoke" and smoker, "survive" and survived) */
      if (best && typeof PlainWords !== "undefined" && PlainWords.has(k) && !(k === "colour" && best === "color")) { const r = k.replace(/(?:ed|es|al|e|d|s)$/, ""); if (!(own.has(best) && r.length > 3 && r.length < k.length && best !== "product" && best.startsWith(r))) return w; }
      if (best && ((bd === 1 && (k.length > 4 || k[0] === best[0])) || (bd === 2 && k.length >= 6 && best.length >= 6 && own.has(best)))) { changed = true; return w.replace(/[A-Za-z]+/, best); }   // two letters off only towards this table's own words ("rising" is not "missing")
      return w;
    }).join("");
    return changed ? out : q;
  }
  const colNamed = (t, q, list) => { const L = (list || t.cols).slice().sort((a, b) => b.name.length - a.name.length), Q = " " + q + " ";   // a column named in full wins over one that only shares its last word (arr_delay, not dep_delay)
    return L.find(c => { const n = norm(c.name); return Q.includes(" " + n + " ") || Q.includes(" " + n.replace(/s$/, "") + " "); }) || L.find(c => { const last = norm(c.name).split(" ").pop(); return last.length > 3 && Q.includes(" " + last + " "); }); };
  const moneyCol = t => measures(t).find(c => MONEY.test(norm(c.name)) && !/\b(unit|per|rate)\b/.test(norm(c.name))) || null;
  const measureFor = (t, q) => colNamed(t, q, measures(t)) || (/\b(sell|sold|sales|revenue|earn|money|\$)\b/.test(q) && moneyCol(t)) || null;
  const statOf = q => (/\b(average|mean|typical|per)\b/.test(q) ? "mean" : /\bmedian\b/.test(q) ? "median" : "sum");
  function agg(vals, stat) { const v = vals.filter(x => Number.isFinite(x)); if (!v.length) return NaN; if (stat === "mean") return v.reduce((a, b) => a + b, 0) / v.length; if (stat === "median") { const s = v.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; } return v.reduce((a, b) => a + b, 0); }
  function namedValues(t, q) {                                         // the category values the question names, with their column
    for (const c of catCols(t)) { const hits = values(c).filter(v => { const k = norm(v); return k.length > 1 && (" " + q + " ").includes(" " + k + " "); }); if (hits.length) return { col: c, vals: hits }; }
    return null;
  }

  /* questions with one reading and one right number: worked out here, before any looser rule can take them */
  const exactCol = (t, name) => { const k = norm(name).replace(/^(?:the|different|separate|unique) /, ""), one = x => x.replace(/s$/, ""); return t.cols.find(c => String(c.name) === String(name).trim()) || t.cols.find(c => norm(c.name) === k) || t.cols.find(c => k.length > 2 && one(norm(c.name)) === one(k)) || null; };
  const N = v => v.toLocaleString("en-US");
  const labelOf = (c, v) => c.kind === "date" ? new Date(v).toISOString().slice(0, 10) : String(v);
  const STATW = { mean: "mean", average: "mean", avg: "mean", median: "median", min: "min", minimum: "min", max: "max", maximum: "max", sum: "sum", total: "sum", sd: "sd", std: "sd", "standard deviation": "sd" };
  const SAY = { mean: "mean", median: "median", min: "minimum", max: "maximum", sum: "sum", sd: "standard deviation" };
  const nums = c => { const o = []; for (let i = 0; i < c.v.length; i++) if (typeof c.v[i] === "number" && Number.isFinite(c.v[i])) o.push(c.v[i]); return o; };
  const work = (k, v) => { if (k === "min" || k === "max") { let r = v[0]; for (const x of v) if (k === "min" ? x < r : x > r) r = x; return r; } if (k === "sd") { const m = agg(v, "mean"); let a = 0; for (const x of v) a += (x - m) ** 2; return Math.sqrt(a / (v.length - 1)); } return agg(v, k); };
  const show = v => typeof sig === "function" ? sig(v) : String(+v.toPrecision(6));
  const is = (c, i, v) => { const x = c.v[i]; if (!valid(x)) return false; const a = String(x).trim().toLowerCase(), b = String(v).trim().toLowerCase().replace(/^["'“]|["'”]$/g, ""); return a === b || (isNum(c) && b !== "" && +b === x); };
  function facts(t, raw) {
    if (!t || !t.cols || !t.n) return null;
    const ask = String(raw).trim().replace(/[?.!\s]+$/, ""); let m;
    if (/^how many (?:of the )?(?:rows|records|observations|cases|lines) (?:have|has|are|with|contain)(?: absolutely)? (?:(?:no|zero|without)(?: any)? (?:missing|empty|blank)(?: values?| cells?| data)?|complete(?:ly filled)?|every value)(?: at all| anywhere)?$|^how many complete (?:rows|records|cases|observations)(?: are there)?$/i.test(ask)) {
      let n = 0; for (let i = 0; i < t.n; i++) if (t.cols.every(c => valid(c.v[i]))) n++; return { text: `**${N(n)}** of ${N(t.n)} rows (${fmt(n / t.n * 100)}%) have a value in every column.${n < t.n ? ` The other ${N(t.n - n)} have at least one empty cell.` : ""}` }; }
    /* the mean and the median of one column, together */
    const ST = "mean|average|avg|median|minimum|min|maximum|max|sum|total|standard deviation|sd|std";
    if ((m = new RegExp(`^(?:what (?:is|are|was|were) |show (?:me )?|give (?:me )?|find |calculate |compute )?(?:the )?((?:${ST})(?:(?:,| and|, and)\\s+(?:the )?(?:${ST}))+)(?: values?)? (?:of|for) (?:the )?(?:column )?(.+)$`, "i").exec(ask))) {
      const c = exactCol(t, m[2]), ks = [...new Set(m[1].toLowerCase().split(/\s*,\s*(?:and )?|\s+and\s+/).map(x => STATW[x.replace(/^the /, "").trim()]).filter(Boolean))];
      if (c && isNum(c) && ks.length > 1) { const v = nums(c); if (v.length > 1) return { text: `For **${c.name}**, over ${N(v.length)} rows with a value:\n\n${ks.map(k => `- The ${SAY[k]} is **${show(work(k, v))}**.`).join("\n")}${t.n - v.length ? `\n\n${N(t.n - v.length)} empty cells were left out.` : ""}` }; } }
    /* "how many flights left from each origin", "count of films per genre" */
    if ((m = /^(?:how many|count(?: of)?|(?:the )?number of)\s+(.{2,40}?)\s+(?:(?:are|were|is|was|did|left|come|came|go|went|fall|fell|belong|live|there are)\s+)*(?:there\s+)?(?:in|from|for|by|per|at|of|to|with|on)?\s*(?:each|every|per)\s+(.+?)((?:[?.,;]| and)\s+which (?:one )?(?:has|had|is|was) the (?:most|highest|largest|biggest|fewest|lowest|least))?$/i.exec(ask))) {
      const c = exactCol(t, m[2]), what = m[1].trim().toLowerCase().replace(/^the /, ""), other = t.cols.some(x => x !== c && norm(x.name) === norm(what) && isNum(x));
      if (c && !other && c.p && c.p.unique > 1 && !/\b(where|with|over|under|different|unique|missing|and|above|below)\b/i.test(what)) {
        const by = new Map(); let blank = 0; for (let i = 0; i < t.n; i++) { const v = c.v[i]; if (!valid(v)) { blank++; continue; } by.set(v, (by.get(v) || 0) + 1); }
        const L = [...by].sort((a, b) => b[1] - a[1]), top = L.slice(0, 25), low = L[L.length - 1], ties = L.filter(x => x[1] === L[0][1]).length;
        return { text: `**${labelOf(c, L[0][0])}** has the most ${what}: ${N(L[0][1])}${ties > 1 ? ` (${N(ties - 1)} more ${ties === 2 ? "has" : "have"} the same number)` : ""}. ${L.length > 25 ? `There are ${N(L.length)} different values of ${c.name}; these are the largest 25.` : `**${labelOf(c, low[0])}** has the fewest: ${N(low[1])}.`}\n\n| ${c.name} | Rows |\n|---|--:|\n${top.map(([v, n]) => `| ${labelOf(c, v).replace(/\|/g, "/")} | ${N(n)} |`).join("\n")}\n\nEach row is counted as one.${blank ? ` ${N(blank)} rows have no ${c.name}.` : ""}`, chart: { title: `Rows by ${c.name}`, x: "Rows", rows: top.slice(0, 20).map(([v, n]) => ({ label: labelOf(c, v), value: n })) } }; } }
    /* "average wage for female = 1 and female = 0" */
    if ((m = new RegExp(`^(?:what (?:is|are|was) |show (?:me )?|give (?:me )?)?(?:the )?(${ST}) (?:of )?(?:the )?(.+?) (?:for|when|where|if) (.+?)\\s*(?:=|==|is|equals)\\s*(\\S+)\\s*(?:and|vs\\.?|versus|or|,)\\s*(?:for |when |where |if )?(.+?)\\s*(?:=|==|is|equals)\\s*(\\S+)$`, "i").exec(ask))) {
      const y = exactCol(t, m[2]), g = exactCol(t, m[3]), g2 = exactCol(t, m[5]), k = STATW[m[1].toLowerCase()];
      if (y && isNum(y) && g && g === g2) { const side = v => { const o = []; for (let i = 0; i < t.n; i++) if (is(g, i, v) && Number.isFinite(y.v[i])) o.push(y.v[i]); return o; }, A = side(m[4]), B = side(m[6]);
        if (A.length && B.length) { const a = work(k, A), b = work(k, B); return { text: `The ${SAY[k]} of **${y.name}** is **${show(a)}** where ${g.name} is ${m[4]} (${N(A.length)} rows) and **${show(b)}** where ${g.name} is ${m[6]} (${N(B.length)} rows).\n\nThe first is ${show(Math.abs(a - b))} ${a >= b ? "higher" : "lower"}.`, chart: { title: `${SAY[k][0].toUpperCase() + SAY[k].slice(1)} ${y.name} by ${g.name}`, x: y.name, rows: [{ label: `${g.name} ${m[4]}`, value: a }, { label: `${g.name} ${m[6]}`, value: b }] }, next: [`Does ${y.name} differ by ${g.name}? Run the right test`] }; } } }
    /* "how many rows have var1 equal to 1" */
    if ((m = /^how many (?:rows|records|observations|cases|people|entries) (?:have|has|are|where|with)\s+(?:a\s+|an\s+)?(.+?)\s*(?:=|==|equal to|equals|equal|of|is)\s*(.+)$/i.exec(ask))) {
      const c = exactCol(t, m[1]); if (c) { let n = 0; const lab = (t.labels && t.labels[c.name]) || c.labels || null, code = lab && typeof lab === "object" ? lab[m[2]] : null; for (let i = 0; i < t.n; i++) if (is(c, i, m[2]) || (code !== null && code !== undefined && is(c, i, code))) n++; if (n) return { text: `**${N(n)}** of ${N(t.n)} rows (${fmt(n / t.n * 100)}%) have ${c.name} equal to ${m[2]}${code ? ` (${code})` : ""}.` }; } }
    /* "bar chart of Murder by state" when the states are the row names: no column is called state, and saying nothing about it would mislead */
    if ((m = /^(?:make |draw |show |plot |give me )?(?:an? |the )?(?:bar |column )?(?:chart|graph|plot)\s+(?:of\s+)?(?:the\s+)?(.+?)\s+(?:by|per|for each|for every)\s+(.+)$/i.exec(ask))) {
      const y = exactCol(t, m[1]), x = exactCol(t, m[2]); if (y && isNum(y) && !x && /^[\p{L} ]{3,30}$/u.test(m[2]) && !/^(?:day|week|month|quarter|year|date|time|decade|hour)s?$/i.test(m[2]) && !t.cols.some(c => norm(c.name).split(" ").some(w => w === norm(m[2]).replace(/s$/, "")))) {
        const names = t.cols.filter(c => c.kind !== "num" && c.kind !== "date" && c.p && c.p.unique === t.n);
        if (names.length === 1 && t.n <= 5000) { const c = names[0], L = []; for (let i = 0; i < t.n; i++) if (Number.isFinite(y.v[i])) L.push([String(c.v[i]), y.v[i]]); L.sort((a, b) => b[1] - a[1]); const lo = L[L.length - 1];
          return { text: `No column is called ${m[2]}. Each row has its own name in **${c.name}**, so I used that.\n\n**${L[0][0]}** has the highest ${y.name}, ${show(L[0][1])}, and **${lo[0]}** the lowest, ${show(lo[1])}.${L.length > 50 ? ` The chart shows the top 50 of ${N(L.length)}.` : ""}`, chart: { title: `${y.name} by ${c.name}`, x: y.name, rows: L.slice(0, 50).map(([k, v]) => ({ label: k, value: v })) } }; } } }
    /* "how many Movies and how many TV Shows" */
    if ((m = /^how many\s+(?:of (?:them|the \w+) are\s+)?(.{2,40}?)\s*(?:,|and|vs\.?|versus)\s*(?:how many\s+)?(.{2,40}?)(?:\s+(?:are there|are in (?:this|the) \w+|do we have|does it have|in total))?$/i.exec(ask))) {
      const one = x => norm(x).replace(/^(?:the|are|were) /, ""), same = (v, w) => { const a = norm(v), b = one(w); return a === b || a + "s" === b || a + "es" === b || a.replace(/y$/, "ies") === b; };
      for (const c of catCols(t)) { const V = values(c), a = V.find(v => same(v, m[1])), b = V.find(v => same(v, m[2])); if (a === undefined || b === undefined || a === b) continue; const n = v => { let k = 0; for (let i = 0; i < t.n; i++) if (c.v[i] === v) k++; return k; }, A = n(a), B = n(b), rest = t.n - A - B;
        return { text: `**${N(A)}** ${a} and **${N(B)}** ${b}, by ${c.name}.${rest ? ` The other ${N(rest)} rows are something else or empty.` : ` Together they are all ${N(t.n)} rows.`}`, chart: { title: `Rows by ${c.name}`, x: "Rows", rows: [{ label: String(a), value: A }, { label: String(b), value: B }] } }; } }
    /* "summarize age yearsmarried", as Stata has it */
    if ((m = /^(?:summari[sz]e|describe|sum|su|summary (?:statistics )?(?:of|for))\s+(.+)$/i.exec(ask))) { const cs = m[1].split(/\s*,\s*|\s+and\s+|\s+/).map(w => t.cols.find(c => c.name === w) || t.cols.find(c => c.name.toLowerCase() === w.toLowerCase())); if (cs.length && cs.every(c => c && isNum(c))) return { text: `| Column | Rows | Mean | Std. dev. | Lowest | Median | Highest |\n|---|--:|--:|--:|--:|--:|--:|\n${cs.map(c => { const v = nums(c); return v.length > 1 ? `| ${c.name} | ${N(v.length)} | ${["mean", "sd", "min", "median", "max"].map(k => show(work(k, v))).join(" | ")} |` : `| ${c.name} | ${v.length} | – | – | – | – | – |`; }).join("\n")}\n\nEmpty cells are left out, column by column.` }; }
    /* "tabulate pri_schl" */
    if ((m = /^(?:tab|tabulate|frequency (?:table )?(?:of|for)|frequencies (?:of|for)|value counts (?:of|for))\s+(?:the\s+)?(\S+)$/i.exec(ask))) {
      const c = exactCol(t, m[1]); if (c && c.p && c.p.unique <= 200) { const by = new Map(); let all = 0; for (let i = 0; i < t.n; i++) if (valid(c.v[i])) { by.set(c.v[i], (by.get(c.v[i]) || 0) + 1); all++; } const L = [...by].sort((a, b) => isNum(c) ? a[0] - b[0] : b[1] - a[1]), top = L.slice(0, 40);
        return { text: `**${c.name}** has ${N(L.length)} different values in ${N(all)} rows${t.n - all ? ` (${N(t.n - all)} are empty)` : ""}.\n\n| ${c.name} | Rows | Share |\n|---|--:|--:|\n${top.map(([v, n]) => `| ${labelOf(c, v).replace(/\|/g, "/")} | ${N(n)} | ${(n / all * 100).toFixed(1)}% |`).join("\n")}${L.length > 40 ? "\n\nThe first 40 are shown." : ""}` }; } }
    if (/^(?:what (?:are|is)|list|show(?: me)?|give me)\s+(?:all\s+)?(?:the\s+)?(?:column (?:headers?|headings?|names?|titles?)|headers?|headings|field names?|variable names?)(?:\s+(?:in|of|for)\s+(?:this|the)\s+(?:sheet|file|table|data|dataset|workbook|spreadsheet))?$/i.test(ask)) return { text: `The ${N(t.cols.length)} column headers are: ${t.cols.slice(0, 80).map(c => `**${c.name}**`).join(", ")}${t.cols.length > 80 ? ` and ${t.cols.length - 80} more` : ""}.` };
    return null;
  }
  function answer(t, question) {
    if (!t || !t.cols || !t.n) return null;
    const q = norm(question), f = facts(t, question); if (f) return f;
    // missing values: "how many rows have no region", "missing region", "blank emails"
    let m = /\b(?:how many|count|number of|which|show|list|any)\b.*?\b(?:no|missing|blank|empty|without(?: an?| a)?|null)\s+([\p{L}\p{N} ]+?)(?:\s+(?:values?|data|entries|filled in|given))?$/u.exec(q) || /\b(?:missing|blank|empty|null)\s+(?:values? (?:in|for) )?([\p{L}\p{N} ]+?)$/u.exec(q);
    if (m) { const c = colNamed(t, " " + m[1] + " ");
      if (c) { const n = c.v.filter(v => !valid(v)).length; return { text: `**${n.toLocaleString("en-US")}** of ${t.n.toLocaleString("en-US")} rows have no ${c.name} (${fmt(n / t.n * 100)}%).${n ? " Filter them under Rows, or ask \"fill missing " + c.name + "\"." : ""}`, next: n ? [`Which columns have missing values?`] : [] }; } }
    // how many different values one column has: "how many distinct cities", "number of unique products", "how many different values does note have"
    m = /^(?:(?:what is|what s|show|give me|tell me|find|and|please) )*(?:the )?(?:how many|number of|count(?: of)?(?: the)?)\s+(?:distinct|unique|different)\s+(?:values?\s+(?:does|do|are in|are there in|in|of|for)\s+)?(?:the\s+)?(?:column\s+)?([\p{L}\p{N} ]+?)(?:\s+(?:have|has|contain|contains|are there|there are|are sold|exist|in total))?$/u.exec(q);
    if (m && !/\b(?:by|per|each|where|over|under|above|below|with|across|between|among|test)\b/.test(m[1])) { const c = colNamed(t, " " + m[1] + " ");
      if (c) { const seen = new Map(); let gaps = 0; for (const v of c.v) { if (!valid(v)) { gaps++; continue; } seen.set(v, (seen.get(v) || 0) + 1); } const top = [...seen].sort((a, b) => b[1] - a[1]);
        return { text: `**${c.name}** has **${top.length.toLocaleString("en-US")}** different value${top.length === 1 ? "" : "s"}${gaps ? `, and ${gaps.toLocaleString("en-US")} rows where it is empty` : ""}.` + (c.kind === "num" || c.kind === "date" || top.length > 12 ? "" : ` Rows for each: ${top.map(([v, n]) => `${String(v).replace(/[*_\`<>\[\]]/g, " ").slice(0, 60)} (${n.toLocaleString("en-US")})`).join(", ")}.`), next: [] }; } }
    // the period a table covers: "what years does the data cover", "from when to when", "what time period is this"
    if (/\b(?:what|which) (?:years?|dates?|months?|time ?(?:period|span|range|frame)|period|date range)\b.*\b(?:cover|covers|covered|span|spans|include|includes|included|this|data|table|dataset|file|there|have|available)\b|\bfrom when to when\b|\bhow (?:far back|recent)\b|\b(?:date|time|year) range\b(?! (?:chart|of \d))/.test(q) && !/\b(?:highest|lowest|most|least|best|worst|max|min|average|total|missing)\b/.test(q)) {
      const c = t.cols.find(x => x.kind === "date" && x.p.n) || t.cols.find(x => x.kind === "num" && x.p.yearLike && x.p.n);
      if (c) { const day = v => c.kind === "date" ? new Date(v).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : String(v), had = new Set(c.v.filter(valid)), gone = []; if (c.kind === "num") for (let y = c.p.min; y <= c.p.max && gone.length < 6; y++) if (!had.has(y)) gone.push(y);
        return { text: `The table covers **${day(c.p.min)} to ${day(c.p.max)}** (${c.name}, ${had.size.toLocaleString("en-US")} different ${c.kind === "num" ? "years" : "dates"}).${gone.length ? ` No rows for ${gone.join(", ")}${gone.length >= 6 ? " and possibly others" : ""}.` : ""}`, next: [] }; } }
    // a filter on a measure: "orders over $5,000", "rows where units below 3", "sales more than 1000"
    m = /\b(over|above|more than|greater than|at least|under|below|less than|at most|exceeding)\s+[$€£₹]?\s?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|m|million)?\b/.exec(String(question).toLowerCase());
    if (m) {
      const n0 = +m[2].replace(/,/g, "") * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6 }[m[3]] || 1), op = /over|above|more|greater|least|exceed/.test(m[1]) ? (m[1] === "at least" ? ">=" : ">") : m[1] === "at most" ? "<=" : "<";
      const lq = String(question).toLowerCase(), before = norm(lq.slice(0, m.index)), c = colNamed(t, " " + before + " ", measures(t)) || colNamed(t, " " + norm(lq.slice(m.index)) + " ", measures(t)) || (/\$/.test(question) || /\b(orders?|sales|deals?|transactions?|purchases?|invoices?)\b/.test(q) ? moneyCol(t) : null) || (measures(t).length === 1 ? measures(t)[0] : null);      // with several measures and none named, nothing is guessed
      if (c) {
        const ok = v => Number.isFinite(v) && (op === ">" ? v > n0 : op === ">=" ? v >= n0 : op === "<" ? v < n0 : v <= n0), idx = []; for (let i = 0; i < t.n; i++) if (ok(c.v[i])) idx.push(i);
        const sum = idx.reduce((a, i) => a + c.v[i], 0), what = /\border/.test(q) ? "orders" : "rows";
        const show = idx.slice(0, 8).map(i => "- " + t.cols.filter(x => x.kind !== "text" || x.p.unique < t.n).slice(0, 5).map(x => `${x.name}: ${valid(x.v[i]) ? (x.kind === "date" ? new Date(x.v[i]).toISOString().slice(0, 10) : isNum(x) ? fmt(x.v[i]) : x.v[i]) : "—"}`).join(" · ")).join("\n");
        return { text: `**${idx.length.toLocaleString("en-US")}** ${what} have ${c.name} ${op.replace(">=", "of at least").replace("<=", "of at most").replace(">", "over").replace("<", "under")} ${/\$/.test(question) ? "$" : ""}${fmt(n0)} (${fmt(idx.length / t.n * 100)}% of ${t.n.toLocaleString("en-US")}), together ${fmt(sum)} in ${c.name}.${idx.length ? `\n\n${idx.length > 8 ? "The first 8:" : "They are:"}\n${show}` : ""}`, next: idx.length ? [`Save these ${what} as Excel`] : [], filter: { column: c.name, op, value: n0 } };
      }
    }
    // comparing named values: "compare North and South revenue", "North vs South"
    if (/\b(compare|comparison|versus|vs|against|difference between|differ)\b/.test(q)) {
      const nv = namedValues(t, q);
      if (nv && nv.vals.length >= 2) {
        const mc = measureFor(t, q) || moneyCol(t) || measures(t)[0], stat = statOf(q);
        if (mc) {
          const rows = nv.vals.map(v => { const vals = []; for (let i = 0; i < t.n; i++) if (nv.col.v[i] === v) vals.push(mc.v[i]); return { label: String(v), value: agg(vals, stat), n: vals.length }; });
          const [a, b] = rows, d = a.value - b.value;
          return { text: `${stat === "mean" ? "Average" : stat === "median" ? "Median" : "Total"} ${mc.name}: ` + rows.map(r => `**${r.label} ${fmt(r.value)}** (${r.n} rows)`).join(" · ") + `.\n\n${a.label} is ${fmt(Math.abs(d))} ${d >= 0 ? "higher" : "lower"} than ${b.label} (${d >= 0 ? "+" : "−"}${fmt(Math.abs(pct(a.value, b.value)))}%).`,
            chart: { title: `${stat === "mean" ? "Average" : "Total"} ${mc.name}: ${rows.map(r => r.label).join(" vs ")}`, x: mc.name, rows: rows.map(r => ({ label: r.label, value: r.value })) },
            next: [`Is the difference between ${a.label} and ${b.label} significant?`, `Why is ${d >= 0 ? b.label : a.label} lower?`] };
        }
      }
    }
    return null;
  }

  /* "why is West revenue lower?" without the AI: is it fewer rows or less per row, and which group explains the gap */
  function why(t, question) {
    const q = norm(question); if (!/\b(why|how come|explain)\b/.test(q)) return null;
    const nv = namedValues(t, q); if (!nv) return null;
    const v = nv.vals[0], g = nv.col, mc = measureFor(t, q) || moneyCol(t) || measures(t)[0]; if (!mc) return null;
    const groups = values(g), byG = new Map(groups.map(x => [x, { n: 0, sum: 0, vals: [] }]));
    for (let i = 0; i < t.n; i++) { const k = g.v[i]; if (!byG.has(k) || !Number.isFinite(mc.v[i])) continue; const o = byG.get(k); o.n++; o.sum += mc.v[i]; o.vals.push(mc.v[i]); }
    const me = byG.get(v), others = groups.filter(x => x !== v).map(x => byG.get(x)).filter(o => o.n);
    if (!me || !me.n || !others.length) return null;
    const avgSum = others.reduce((a, o) => a + o.sum, 0) / others.length, avgN = others.reduce((a, o) => a + o.n, 0) / others.length;
    const meMean = me.sum / me.n, otherMean = others.reduce((a, o) => a + o.sum, 0) / others.reduce((a, o) => a + o.n, 0);
    const gap = me.sum - avgSum, countPart = (me.n - avgN) * otherMean, perRowPart = gap - countPart;
    // Welch t on per-row values: is the per-row difference bigger than chance?
    const rest = others.flatMap(o => o.vals), mean = a => a.reduce((x, y) => x + y, 0) / a.length, vr = (a, m) => a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1);
    const tStat = (meMean - mean(rest)) / Math.sqrt(vr(me.vals, meMean) / me.vals.length + vr(rest, mean(rest)) / rest.length);
    const chance = Math.abs(tStat) < 2;
    // which other grouping explains most of the gap
    const parts = [];
    for (const c of catCols(t).filter(c => c !== g && c.p.unique <= 20)) {
      const sub = new Map();
      for (let i = 0; i < t.n; i++) { const k = c.v[i], x = mc.v[i]; if (!valid(k) || !Number.isFinite(x)) continue; const o = sub.get(k) || { me: 0, other: 0 }; if (g.v[i] === v) o.me += x; else if (byG.has(g.v[i])) o.other += x / others.length; sub.set(k, o); }
      for (const [k, o] of sub) parts.push({ col: c.name, val: k, d: o.me - o.other });
    }
    parts.sort((a, b) => (gap < 0 ? a.d - b.d : b.d - a.d));
    const lower = gap < 0, word = lower ? "lower" : "higher";
    const lines = [
      `**${v}**: ${mc.name} ${fmt(me.sum)} against an average of ${fmt(avgSum)} for the other ${g.name.toLowerCase()} values — ${fmt(Math.abs(gap))} ${word} (${gap >= 0 ? "+" : "−"}${fmt(Math.abs(pct(me.sum, avgSum)))}%).`,
      `- **How many rows:** ${me.n} against ${fmt(avgN)} on average → explains about ${fmt(Math.abs(countPart))} of the gap.`,
      `- **How much per row:** ${fmt(meMean)} against ${fmt(otherMean)} → explains about ${fmt(Math.abs(perRowPart))}.${chance ? " This per-row difference is small enough to be chance (Welch t = " + tStat.toFixed(2) + ")." : " This per-row difference is larger than chance would give (Welch t = " + tStat.toFixed(2) + ")."}`,
      ...(parts.length && Math.sign(parts[0].d) === Math.sign(gap) ? [`- **Where the gap sits:** ${parts.slice(0, 2).filter(p => Math.sign(p.d) === Math.sign(gap)).map(p => `${p.col} = ${p.val} (${p.d >= 0 ? "+" : "−"}${fmt(Math.abs(p.d))})`).join(", ")}.`] : []),
      Math.abs(pct(me.sum, avgSum)) < 5 ? `\nIn short: the gap is small (under 5%), so it may not mean much.` : `\nIn short: ${Math.abs(countPart) > Math.abs(perRowPart) ? "mostly fewer rows" : "mostly less per row"}${lower ? "" : " (more)"}${parts.length && Math.sign(parts[0].d) === Math.sign(gap) ? `, concentrated in ${parts[0].col} = ${parts[0].val}` : ""}. This describes the gap; it does not prove a cause.`,
    ];
    return { text: lines.join("\n"), chart: { title: `${mc.name} by ${g.name}`, x: mc.name, rows: groups.map(x => ({ label: String(x), value: byG.get(x).sum })).sort((a, b) => b.value - a.value) },
      next: [`Compare ${v} with ${groups.find(x => x !== v)} ${mc.name}`, `${mc.name} by ${g.name} and ${parts[0] ? parts[0].col : "month"}`] };
  }
  return { fix, answer, facts, why, norm };
})();
