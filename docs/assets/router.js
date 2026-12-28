/* Data AI Studio: the router. Every question passes through here once, before any other part of the studio reads it.

   Router.route(text, ctx) -> a decision, the same shape for every question:
     { typed, q, reads, note, intent, level, tool, act?, ask?, trace }
     q        the question in plain English with this table's own column names, which is what every reader and engine then gets.
              They used to read the typed words each in its own way, and disagree
     reads    what was read as what: [{ said, column, sure, how }]; "sure" runs from 0 to 1. Said in the answer (note) unless it is the same name
     intent   explain, compute, transform, model, compare, chart, export, code, document, follow-up or open
     level    0 exact tools, 1 rules and models on this device, 2 free cloud AI, 4 cloud AI for hard questions (3 and 5 need a paid budget: the
              service decides, never the page)
     act      something about the conversation that only the chat can do: a model on part of the rows, ordinary standard errors, which of two is stronger
     ask      { text, options }: two readings are as likely, or nothing says what to do. Nothing is computed
   ctx = { kind, n, table, cols: [{ name, kind, label, desc, values, unique, idLike }], turns: [{ q, how, general }], model: { y, xs } | null,
           afterModel, confirmed: { word: column }, general: q => bool, word: w => bool (an English word), cloud, online }

   Rules only: nothing is sent and nothing is loaded, so tools/data-ai-studio/check_router.mjs runs it under Node. A wording it does not
   know passes through unchanged. Router.last() and Router.log() give the decisions of this page view, with how long each answer took. */
const Router = (() => {
  const low = s => String(s ?? "").normalize("NFKC").replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const squash = s => low(s).replace(/ /g, ""), rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), one = w => (w.length > 4 ? w.replace(/ies$/, "y") : w).replace(/(?<=[^su\s]{1}.*[^su])s$/, ""), uniq = a => [...new Set(a)];
  const tidy = s => String(s ?? "").normalize("NFKC").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

  /* ---------- 1. Hindi written in Latin letters, mixed with English ---------- */
  const HINDI = /\b(?:kya|hai|hain|kitn[aei]|batao|bataiye|bata|dikhao|dikha|karo|kardo|kar do|kijiye|hatao|hata|nikalo|nikal|samjhao|samjha|samajh|matlab|hisa+b|sabse|zyada|jyada|isme|ismein|isko|iska|iski|inka|bhasha|chahiye|jodo|lagao|laga do|daalo|dalo|wale|wali|wala|farak|fark|antar|hota|hoti|hote|banao|bana do|dobara|chalao|phir se)\b/i;
  const ST = "average|avg|mean|median|total|sum|max(?:imum)?|min(?:imum)?|standard deviation|variance|count|ausat|kul", STAT = { ausat: "average", kul: "total" };
  const SAYW = "(?:batao|bataiye|bata do|bata dijiye|dikhao|dikha do|nikalo|nikal do|nikaal do|kya hai|kya hain|kitna hai|kitni hai|kitne hain|kitna hota hai|karo|kar do|do|de do|chahiye|hai|hain)", END = `(?:\\s+${SAYW})*$`, SIMPLE = "(?:simple|aasan|asan|saral|easy)(?:\\s+(?:bhasha|language|shabdon|words|tarike|tareeke))?(?:\\s+(?:mein|me|se))?";
  const NOUNS = { ghar: "houses", gharon: "houses", log: "people", logon: "people", mareez: "patients", aurat: "women", auratein: "women", auraton: "women", mahila: "women", mahilayen: "women", aadmi: "men", purush: "men", bachche: "children", sheher: "cities" };
  function english(raw) {
    let s = tidy(raw).replace(/[?.!।]+$/, "").trim(); if (!HINDI.test(s) && !/^(?:.+)\s(?:ko|ka|ki|ke)\s(?:.+)$/i.test(s)) return null; if (!HINDI.test(s) && !/\b(?:regress|correlation|average|control|graph|chart)\b/i.test(s)) return null;
    for (let k; k !== s;) { k = s; s = s.replace(/^(?:ab|acha|accha|theek hai|thik hai|ok|okay|please|zara|mujhe|bhai|yaar|to|toh|aur|phir)\s+(?=\S+\s+\S)/i, m => (/^aur/i.test(m) ? "" : "")).replace(/\s+(?:please|na|ji|yaar|bhai|zara)$/i, ""); }
    const en = t => tidy(t).replace(/\s+(?:aur|or|va)\s+/gi, " and ").replace(new RegExp(`\\b(?:${Object.keys(NOUNS).join("|")})\\b`, "gi"), w => NOUNS[w.toLowerCase()]).replace(/\b(ausat|kul)\b/gi, w => STAT[w.toLowerCase()]).replace(/\s+(?:ko|ka|ki|ke|mein|me)$/i, "").trim();
    const figure = t => { const m = new RegExp(`^(.+?) k[aie] (${ST})$`, "i").exec(tidy(t)); return m ? `${en(m[2])} ${en(m[1])}` : en(t); };
    const R = [
      [new RegExp(`^(.+?) ke? hisa+b se (.+?)${END}`, "i"), m => `${figure(m[2])} by ${en(m[1])}`],
      [new RegExp(`^(.+?) (?:aur|and) (.+?) (?:ka|ke beech(?: ka)?|mein|me) (?:correlation|sambandh|rishta)${END}`, "i"), m => `correlation between ${en(m[1])} and ${en(m[2])}`],
      [new RegExp(`^(.+?) (?:aur|and) (.+?) (?:mein|me|ke beech)(?: kya)? (?:farak|fark|antar|difference)${END}`, "i"), m => `what is the difference between ${en(m[1])} and ${en(m[2])}`],
      [new RegExp(`^(.+?) ko (.+?) (?:pe|par|pr|se|on) regress${END}`, "i"), m => `regress ${en(m[1])} on ${en(m[2])}`],
      [new RegExp(`^(?:isme|ismein|is mein|is model mein|model mein) (.+?) (?:ko |bhi |ko bhi )?control${END}`, "i"), m => `control for ${en(m[1])}`],
      [new RegExp(`^(?:isme|ismein|is mein|is model mein|model mein) (.+?)(?: ko)?(?: bhi)? (?:add|daal|dal|daalo|dalo|jod|jodo|include|shamil)${END}`, "i"), m => `control for ${en(m[1])}`],
      [new RegExp(`^(.+?) (?:mein|me) kitn[aei] (missing|khali|empty|blank)(?: values?| cells?)?${END}`, "i"), m => `how many missing values are in ${en(m[1])}`],
      [/^(.+?) (?:mein|me) kitn[aei] (.+?)(?: hai| hain)?$/i, m => `how many ${en(m[2])} are in ${en(m[1])}`],
      [/^kitn[aei] (\S+) (.+?) (?:mein|me|ke|ki)(?: hai| hain)?$/i, m => `how many ${en(m[1])} are in ${en(m[2])}`],
      [new RegExp(`^kitn[aei] (.+?)${END}`, "i"), m => `how many ${en(m[1])} are there`],
      [/^sabse (zyada|jyada|bada|badi|adhik|high|highest|kam|chota|choti|low|lowest) (.+?) kis(?: ek)? (.+?) (?:mein|me|ka|ki|ke)\b.*$/i, m => `which ${en(m[3])} has the ${/^(?:kam|cho|low)/i.test(m[1]) ? "lowest" : "highest"} average ${en(m[2])}`],
      [new RegExp(`^sabse (zyada|jyada|bada|badi|adhik|high|highest|kam|chota|choti|low|lowest) (.+?)${END}`, "i"), m => `what is the ${/^(?:kam|cho|low)/i.test(m[1]) ? "lowest" : "highest"} ${en(m[2])}`],
      [new RegExp(`^(.+?) wal[aei] (\\S+) k[aie] (.+?)${END}`, "i"), m => `${figure(m[3])} of ${en(m[2])} with ${en(m[1])}`],
      [new RegExp(`^(.+?) k[aie] (${ST}) (?!${SAYW}\\b)(.+?)${END}`, "i"), m => `${en(m[2])} ${en(m[3])} of ${en(m[1])}`],
      [new RegExp(`^(.+?) k[aie] (${ST})${END}`, "i"), m => `what is the ${en(m[2])} ${en(m[1])}`],
      [new RegExp(`^(.+?) k[aie] (graph|chart|plot|histogram|bar chart|scatter plot)(?: bana(?:o| do)| dikhao| dikha do| banaiye)?$`, "i"), m => `${/^(?:graph|chart|plot)$/i.test(m[2]) ? "plot" : m[2] + " of"} ${en(m[1])}`],
      [new RegExp(`^(?:isko|ise|is result ko|yeh|ye|iska matlab|is(?:ka)? result)\\s+${SIMPLE}\\s+(?:samjhao|samjha do|batao|bata do)$`, "i"), () => "explain it in simple words"],
      [/^(?:iska|is ka|iski|inka) (?:kya )?(?:matlab|mtlb|meaning)(?: kya)?(?: hai| batao| samjhao)?$|^(?:isko|ise) (?:samjhao|samjha do)$/i, () => "explain it in simple words"],
      [new RegExp(`^(.+?) ko ${SIMPLE}\\s+(?:samjhao|samjha do|batao)$`, "i"), m => `explain ${en(m[1])} in simple words`],
      [/^(.+?) k[aie] (?:kya )?(?:matlab|mtlb|arth)(?: kya)?(?: hai| hota hai| batao| samjhao)*$/i, m => `what is ${en(m[1])}`],
      [/^(.+?) kya (?:hota|hoti|hote|hai|hain)(?: hai| hain)?$/i, m => `what is ${en(m[1])}`],
      [/^(?:phir se|dobara|wapas|fir se) (?:run|chala|chalao|karo|kar do|run karo).*$/i, () => "run it again"],
      [/^(.+?)(?: ko)? (?:hata|hatao|nikal|nikaal|nikalo|remove|drop|delete)(?: do| karo| kar do| dijiye| dena)?$/i, m => `remove ${en(m[1])}`],
      [/^(.+?)(?: ko)? (?:laga|lagao|use|istemal|apply)(?: do| karo| kar do| kijiye)?$/i, m => `use ${en(m[1])}`],
      [/^(.+?)(?: ko)? (?:samjhao|samjha do|explain karo|explain kar do)$/i, m => `explain ${en(m[1])}`],
    ];
    for (const [re, f] of R) { const m = re.exec(s); if (m) { const out = tidy(f(m)); return HINDI.test(out) ? null : out; } }
    return null;
  }

  /* ---------- 2. which column a word means ---------- */
  /* words people use for the same thing. The first list is what is said, the pattern is what the column may be called. "sure" is how often the two
     are the same thing: gender and sex in a table of people nearly always, income and salary often. A reading below 1 is always told */
  const SAME = [
    [["sex", "gender"], /\b(?:sex|gender)\b/, .92], [["income", "incomes", "earnings", "earning", "salary", "salaries", "pay", "wage", "wages"], /\b(?:income|earnings?|salary|wages?|pay|compensation)\b/, .8],
    [["cost", "costs", "price", "prices", "charge", "charges", "expense", "expenses", "medical charges", "medical cost", "medical costs", "insurance cost", "insurance costs", "insurance charges", "bill", "bills", "amount paid", "premium"], /\b(?:costs?|prices?|charges?|expenses?|fare|premium)\b/, .8],
    [["education", "years of education", "education level", "level of education", "schooling", "years of schooling", "years in school"], /\b(?:educ(?:ation)?|schooling|school years|qualification)\b/, .85],
    [["bmi", "body mass index", "body mass"], /\b(?:bmi|body mass(?: index)?)\b/, .97], [["blood pressure", "bp"], /\b(?:bp|blood pressure|sbp|systolic)\b/, .85], [["systolic bp", "systolic blood pressure", "sbp"], /\b(?:systolic|sbp)\b/, .93],
    [["kids", "number of kids", "number of children", "children"], /\b(?:kids|children|dependents?)\b/, .9], [["smoking", "smoking status", "smoker status", "smoking habit", "tobacco use"], /\b(?:smok\w*|tobacco)\b/, .92],
    [["age", "ages"], /\bage\b/, .93], [["weight", "body weight"], /\b(?:weight|wt)\b/, .93], [["height"], /\b(?:height|ht)\b/, .93],
    [["area", "location", "place", "neighborhood", "neighbourhood", "locality"], /\b(?:neighbou?rhood|location|area|locality|region|district|borough|place)\b/, .8],
    [["size", "square footage", "square feet", "sqft", "floor area", "living space", "house size"], /\b(?:sqft|sq ft|square f\w+|size|floor area|living area)\b/, .85], [["beds", "number of beds", "number of bedrooms", "rooms"], /\bbed(?:room)?s\b/, .88],
    [["score", "marks", "grade", "grades"], /\b(?:score|marks?|grade)\b/, .8], [["group", "arm", "treatment group", "study arm"], /\b(?:arm|treatment|group)\b/, .8], [["year built", "construction year", "age of the house"], /\b(?:year built|built|yr built)\b/, .93],
    [["happiness", "satisfaction"], /\bsatisfaction\b/, .85], [["job", "occupation", "profession"], /\b(?:occupation|job|profession)\b/, .88], [["revenue", "sales", "turnover"], /\b(?:revenue|sales|turnover)\b/, .8], [["quantity", "units"], /\b(?:quantity|qty|units)\b/, .85],
  ];
  const ABBR = { yrs: "years", yr: "year", sq: "square", sqft: "sqft", avg: "average", pct: "percent", qty: "quantity", amt: "amount", num: "number", dept: "department", temp: "temperature", pop: "population", exp: "expectancy", wt: "weight", ht: "height" };
  const WEAK = new Set("a an the of in on at to by per and or for with from is are was has have had not no years year yrs days day months month date time number num count total value values rate type kind id code name status level group size class index market new old my our respondent patient customer person all".split(" "));
  const STATW = "average|avg|mean|median|typical|total|sum|highest|lowest|max(?:imum)?|min(?:imum)?|largest|smallest|standard deviation|sd|variance|percentile|spread|distribution|histogram";
  const words = q => [...String(q).matchAll(/[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*/gu)].map(m => ({ w: m[0], at: m.index, end: m.index + m[0].length }));
  const cat = c => c.kind !== "num" && c.kind !== "date" || c.unique > 0 && c.unique <= 12;
  function scored(phrase, cols, ctx) {                                      // every column this phrase could be, best first
    const k = low(phrase), sq = k.replace(/ /g, ""), W = k.split(" "), said = W.map(one).join(" "), conf = (ctx.confirmed || {})[k], out = []; if (!k) return out;
    for (const c of cols) {
      if (c.idLike && !/\b(?:id|ids|identifier|code|key|number|no)\b/.test(k) && low(c.name) !== k) continue;                  // "patients" are the rows, not patient_id
      const n = low(c.name), N = n.split(" "), full = N.map(x => ABBR[x] || x).join(" "); let s = 0, how = "";
      const put = (v, h) => { if (v > s) { s = v; how = h; } };
      if (String(c.name) === phrase) put(1, "name"); else if (n === k || sq.length > 3 && squash(c.name) === sq) put(.99, "name"); else if (N.map(one).join(" ") === said || full === k) put(.97, "name"); else { const x = W.filter(w => !/^(?:of|the|per|in)$/.test(w)).map(one).sort().join(" "); if (W.length > 1 && N.length > 1 && x === N.map(one).sort().join(" ")) put(.96, "name"); }      // "hours of study" is study_hours
      if (conf && conf === c.name) put(.98, "you said so before");
      if (c.label && low(c.label) === k) put(.95, "the file's label"); if (c.desc && low(c.desc) === k) put(.95, "the file's description");
      const strong = W.filter(x => !WEAK.has(x)); if (strong.length && k.length > 1 || SAME.some(([L]) => L.includes(k))) {
        const at = N.map(one).join(" "); if ((" " + at + " ").includes(" " + said + " ") && n !== k) { const rest = N.filter(x => !W.map(one).includes(one(x))), idle = rest.every(x => WEAK.has(x) || /^(?:usd|inr|eur|gbp|kg|lb|lbs|cm|mm|km|mi|m|ft|sqft|c|f|pct|percent|annual|monthly|weekly|daily|yearly|gross|net|sale|sales|current)$/.test(x)); const money = W.length === 1 && /^(?:price|cost|fee|value|rate)$/.test(one(N[N.length - 1])) && one(N[N.length - 1]) !== said; if (!(money && said === "unit")) put(money ? .76 : idle ? .93 : W.length > 1 ? .9 : .84, "part of the name"); }      // "units" are a count: unit_price is a price
        if (W.length === 1 && k.length > 3 && !s && N.some(x => x.length > k.length + 2 && x.startsWith(k)) && cols.filter(o => low(o.name).split(" ").some(x => x.startsWith(k))).length === 1) put(.82, "the start of the name");
        for (const [L, re, sure] of SAME) if (L.includes(k) && re.test(full)) put(c.unique === 1 ? .5 : sure, "another word for it");
      }
      if (s) out.push({ c, s, how });
    }
    return out.sort((a, b) => b.s - a.s);
  }
  const dist = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
  const LITTLE = new Set("are men man smoke does did not was were has had any all the and for how who why what when with this that them they their there here which only just also more less than then from over under into onto each both same other another much many some such very new old big low high top well once ever even still yet back down off out per via lets sure okay thanks thank hello please yes yep nope mine ours yours whats hows wheres dont cant wont isnt arent didnt doesnt".split(" "));
  const TECH = new Set("percentile percentiles quantile quantiles quartile quartiles decile boxplot heatmap dataframe logit probit anova ttest ttests heteroskedasticity heteroscedasticity multicollinearity autocorrelation covariate covariates regressor regressors homoskedastic kurtosis skewness winsorize winsorise pandas numpy stata spss kmeans pca histogram scatterplot dummies onehot iqr csv xlsx tsv json latex dta coefplot".split(" "));
  const COMMANDS = "average mean median total highest lowest regression regress correlation missing columns rows percentage deviation standard predict compare controlling outcome interpret significant variable variables dataset histogram distribution summary duplicates".split(" ");
  /* spelling: a word that is not English, not in the table and close to exactly one word that would make sense here */
  function spell(q, cols, ctx) {
    const own = new Set(cols.flatMap(c => [...low(c.name).split(" "), ...(c.label ? low(c.label).split(" ") : []), ...(c.values || []).slice(0, 80).flatMap(v => low(v).split(" "))]).filter(w => w.length > 2)), more = SAME.filter(([, re]) => cols.some(c => re.test(low(c.name)))).flatMap(([L]) => L.flatMap(x => x.split(" "))).filter(w => w.length > 3 && !WEAK.has(w)), V = uniq([...own, ...more, ...COMMANDS]), names = new Set(cols.map(c => squash(c.name))), fixed = [];
    const isWord = w => LITTLE.has(w) || (ctx.word ? ctx.word(w) : false);
    const out = String(q).replace(/[A-Za-z]+(?:[_.\d][\w.]*)?/g, w => {
      const k = w.toLowerCase(); if (/[_.\d]/.test(w) || k.length < 3 || k.length === 3 && /[aeiouy]/.test(k) || own.has(k) || V.includes(k) || V.includes(one(k)) || names.has(k) || isWord(k) || isWord(one(k)) || /^[A-Z]{2,5}$/.test(w)) return w;
      if (TECH.has(k)) return w; const near = V.filter(v => Math.abs(v.length - k.length) <= 2).map(v => ({ v, d: dist(k, v), own: own.has(v) })).filter(x => x.d <= (k.length >= 6 && x.own ? 2 : 1) && (k.length > 4 || x.v[0] === k[0])).sort((a, b) => a.d - b.d || b.own - a.own);
      if (!near.length || near[1] && near[1].d === near[0].d && near[1].own === near[0].own && one(near[1].v) !== one(near[0].v)) return w; if (near[0].v.length < 5 && names.has(near[0].v)) return w;      // "mpgg" may or may not be mpg: the reader names the closest column and asks
      fixed.push([w, near[0].v]); return near[0].v; });
    return { q: out, fixed };
  }
  /* the columns the question names, in its own words. Longer phrases first, each word used once. Exact names stand as they are */
  function columns(q, cols, ctx) {
    const T = words(q), used = new Array(T.length).fill(false), hits = [], unsure = [], vals = new Map(); for (const c of cols) for (const v of (c.values || []).slice(0, 200)) { const k = low(v); if (k) vals.set(k, c); }
    for (let len = Math.min(5, T.length); len > 0; len--) for (let i = 0; i + len <= T.length; i++) {
      if (used.slice(i, i + len).some(Boolean)) continue; const text = q.slice(T[i].at, T[i + len - 1].end), k = low(text); if (/^pay$/i.test(text) && /^\s*off\b/i.test(q.slice(T[i + len - 1].end))) continue; if (/[,;:?!~=<>+*/()]/.test(text) || len > 1 && (WEAK.has(low(T[i].w)) && !/^(?:years|number|level|year|age|days)$/i.test(T[i].w) || WEAK.has(low(T[i + len - 1].w))) && !SAME.some(([L]) => L.includes(k))) { if (squash(text) !== k.replace(/ /g, "") || !cols.some(c => squash(c.name) === squash(text))) continue; }
      const flag = len === 1 && k.endsWith("s") && cols.find(c => yes(c) && low(c.name) === one(k) && /(?:er|or|ed|ee|ist|ant)$/.test(one(k)));      // "smokers" are rows, "smoker" is the column
      if (flag || vals.has(k) && !cols.some(c => low(c.name) === k)) { for (let j = i; j < i + len; j++) used[j] = true; continue; }          // "Women", "southeast": a value of the table, not a name
      if (len === 1 && WEAK.has(k) && !cols.some(c => low(c.name) === k) && !(SAME.some(([L]) => L.includes(k)) && new RegExp(`\\b(?:${STATW})(?: of| the)*$`).test(low(q.slice(0, T[i].at))))) continue;
      let L = scored(text, cols, ctx); if (!L.length) continue;
      const before = low(q.slice(Math.max(0, T[i].at - 22), T[i].at)), group = /\b(?:by|per|each|every|across|between|for each|which|what)$/.test(before), stat = new RegExp(`\\b(?:${STATW})(?: (?:of|the|value of|of the))*$`).test(before);
      if (L.length > 1 && L[0].s < .97) { const fit = group ? L.filter(x => cat(x.c)) : stat ? L.filter(x => x.c.kind === "num" && !x.c.idLike) : L; if (fit.length) L = fit; }
      if (L[0].s < .7) continue; for (let j = i; j < i + len; j++) used[j] = true;
      let tie = L.filter(x => L[0].s - x.s < .05);
      if (tie.length > 1 && L[0].s < .97) {                                 // "reading marks": the word beside it says which of the scores is meant
        const beside = tie.map(x => { const N = low(x.c.name).split(" ").map(one), l = i > 0 && N.includes(one(low(T[i - 1].w))), r = i + len < T.length && N.includes(one(low(T[i + len].w))); return { x, l, r }; }).filter(z => z.l || z.r);
        const mine = beside.length === 1 && hits.find(h => h.column === beside[0].x.c.name && (beside[0].l ? h.end === T[i - 1].end : h.at === T[i + len].at)); if (mine) { mine.at = Math.min(mine.at, T[i].at); mine.end = Math.max(mine.end, T[i + len - 1].end); mine.said = q.slice(mine.at, mine.end); continue; }
        if (beside.length === 1 && !used[beside[0].l ? i - 1 : i + len]) { const z = beside[0], a = z.l ? i - 1 : i, b = z.l ? i + len - 1 : i + len; used[a] = used[b] = true; hits.push({ said: q.slice(T[a].at, T[b].end), column: z.x.c.name, sure: .88, how: "another word for it", at: T[a].at, end: T[b].end }); continue; } }
      if (tie.length > 1 && L[0].s < .97) { unsure.push({ said: text, of: tie.map(x => x.c.name), at: T[i].at }); continue; }
      hits.push({ said: text, column: L[0].c.name, sure: L[0].s, how: L[0].how, at: T[i].at, end: T[i + len - 1].end });
    }
    hits.sort((a, b) => a.at - b.at); return { hits, unsure };
  }
  const put = (q, hits) => hits.slice().sort((a, b) => b.at - a.at).reduce((s, h) => s.slice(0, h.at) + h.column + s.slice(h.end), q);

  /* ---------- 3. which rows ---------- */
  const NEG = /^(?:non|not|no|without)$/;
  const yes = c => { const v = (c.values || []).map(String); if (v.length !== 2) return null; const L = v.map(x => x.toLowerCase()), y = v[L.findIndex(x => /^(?:1|yes|y|true|t)$/.test(x))], n = v[L.findIndex(x => /^(?:0|no|n|false|f)$/.test(x))]; return y !== undefined && n !== undefined ? { y, n } : null; };
  const PEOPLE = "(?:every(?:one|body)|people|persons?|rows?|records?|cases?|observations?|respondents?|patients?|participants?|customers?|houses?|homes?|ones|those|individuals|the)";
  /* "non smokers", "Canton", "women", "with a garage", "under 30", "bmi is missing" -> { column, op, value }. null unless all of it is understood */
  function rowsOf(text, cols) {
    let s = tidy(text).replace(/[?.!]+$/, "").replace(new RegExp(`^(?:only |just |all |the |any )*(?:${PEOPLE}\\b)?\\s*(?:(?:who|that|which|where|whose)\\b)?\\s*(?:are|is|were|have|has|with|in|from|of|at|got|for)?\\s*(?:an? |the )?`, "i"), "").replace(/^[a-z]+s (?=(?:(?:who|that|which) (?:are|have) )?(?:with|having|under|over|above|below|built|older|younger|less than|more than|at least|at most)\b)/i, "").replace(/^(?:with|having|who are|that are|who have|that have)\s+/i, "").trim(); const had = tidy(text), k = low(s); if (!k && !/without|with/.test(had)) return null;
    const lab = c => ({ kind: "eq", column: c.name });
    const cats = cols.filter(c => c.values && c.values.length && c.unique <= 200);
    let m = /^(.+?)\s+(?:is |are |= ?|== ?)?(?:an? )?(\S+)$/i.exec(s); if (m) { const c = cats.find(x => low(x.name) === low(m[1].replace(/\s+(?:is|are|=+)$/i, ""))), v = c && c.values.find(x => low(x) === low(m[2])); if (v !== undefined && v !== null) return { ...lab(c), value: String(v) }; }
    const hitV = cats.flatMap(c => c.values.map(v => [c, v])).filter(([, v]) => { const x = low(v); return x === k || x.length > 3 && (x === one(k) || one(x) === one(k)); }); if (hitV.length === 1 && !/^(?:yes|no|0|1|true|false)$/.test(k)) return { ...lab(hitV[0][0]), value: String(hitV[0][1]) };
    const neg = /\b(?:non|not|without|no)\b[ -]*/i.test(had) && !/\bno\. /.test(had), bare = k.replace(/^(?:non|not|without|no|an?|the) /g, "").replace(/^(?:an?|the) /, "");
    for (const c of cols) { const y = yes(c); if (!y) continue; const n = low(c.name).replace(/^(?:has|is|have|had|got|was) /, ""); if ([n, n + "s", n.replace(/e?r$/, "ing"), n.replace(/r$/, "")].includes(bare) || one(bare) === one(n)) return { ...lab(c), value: neg ? y.n : y.y }; }
    const SEX = { women: /^(?:f|female|woman|women)$/, females: /^(?:f|female|woman|women)$/, female: /^(?:f|female|woman|women)$/, men: /^(?:m|male|man|men)$/, males: /^(?:m|male|man|men)$/, male: /^(?:m|male|man|men)$/ }[k]; if (SEX) for (const c of cats) { const v = c.values.find(x => SEX.test(low(x))); if (v !== undefined) return { ...lab(c), value: String(v) }; }
    m = /^(?:(.+?)\s+(?:is |are |was |were )?)?(under|below|less than|fewer than|younger than|smaller than|before|built before|over|above|more than|greater than|older than|bigger than|after|built after|at least|at most|up to|<=?|>=?)\s*\$?(-?[\d,.]+)k?$/i.exec(s);
    if (m) { const v = +m[3].replace(/,/g, ""), w = m[2].toLowerCase(); let c = m[1] ? (scored(m[1], cols, {})[0] || {}).c : null; if (!m[1]) c = /young|old|under|over/.test(w) && !/built/.test(w) ? cols.find(x => x.kind === "num" && /\bage\b/.test(low(x.name))) : /before|after/.test(w) ? cols.find(x => x.kind === "num" && /\b(?:year|yr|built)\b/.test(low(x.name))) : null; if (!c || c.kind !== "num" || !Number.isFinite(v)) return null;
      return { kind: "cmp", column: c.name, op: /under|below|less|fewer|young|small|before|^<$/.test(w) ? "<" : /at least|>=/.test(w) ? ">=" : /at most|up to|<=/.test(w) ? "<=" : ">", value: v }; }
    m = /^(under|below|less than|fewer than|over|above|more than|at least|at most|up to)\s+(-?[\d,.]+)\s+(.+)$/i.exec(s); if (m) { const c = (scored(m[3], cols, {})[0] || {}).c, v = +m[2].replace(/,/g, ""), w = m[1].toLowerCase(); if (c && c.kind === "num" && Number.isFinite(v)) return { kind: "cmp", column: c.name, op: /under|below|less|fewer/.test(w) ? "<" : /at least/.test(w) ? ">=" : /at most|up to/.test(w) ? "<=" : ">", value: v }; return null; }
    m = /^(?:missing|empty|blank|no)\s+(?:values? (?:in|for|of) )?(.+)$|^(.+?)\s+(?:is |are |values? (?:is|are) )?(?:missing|empty|blank|null|na|not available)$/i.exec(s); if (m) { const c = (scored(m[1] || m[2], cols, {})[0] || {}).c; if (c) return { kind: "missing", column: c.name }; }
    return null;
  }
  const SAYOP = { "<": "is below", ">": "is above", ">=": "is at least", "<=": "is at most" }, sayRows = r => (r.kind === "eq" ? `${r.column} is ${r.value}` : r.kind === "cmp" ? `${r.column} ${SAYOP[r.op]} ${r.value}` : `${r.column} is missing`);
  function change(q, cols, ctx) {
    if (ctx.afterModel && !/\b(?:rows?|records?|data(?:set)?|table|every(?:one|body)|people)\b/i.test(q)) return null;
    q = q.replace(/^((?:please |now |can you |then )*)(?:only|just) keep\b/i, "$1keep"); const m = /^(?:please |now |can you |then )*(keep|drop|delete|remove|exclude|filter out|filter|discard|leave out|get rid of)\s+(.+?)(?:\s+(?:from|in) (?:the |this |my )?(?:data(?:set)?|table|file))?[.!?]*$/i.exec(q); if (!m) return null; const keep = /^(?:keep|filter)$/i.test(m[1]); if (/\b(?:column|columns|variable|variables|duplicates?|outliers?)\b/i.test(m[2])) return null; if (cols.some(c => low(c.name) === low(m[2]))) return null;
    const say2 = R2 => ({ act: { do: "edit", keep, rows: R2, words: R2.map(sayRows).join(" and ") } });
    const parts = m[2].split(/\s+(?:and|&)\s+(?=\S+\s+(?:is|under|over|above|below|=|<|>))/i), R = parts.map(p => rowsOf(p, cols)); if (R.some(r => !r)) return null;
    if (R.length === 1 && R[0].kind === "missing") return keep ? null : { q: `drop rows with missing ${R[0].column}` };
    if (R.some(r => r.kind === "missing")) return null; return say2(R);
  }

  /* ---------- 4. a model asked for in any wording: outcome, predictors, and what is not in the table ---------- */
  const FILL = new Set("a an the of on in to for with and or using use as is are be by from run fit estimate do does did how what effect effects impact influence association relationship affect affects influences influence predict predicts depend depends regression regress regressing regressed ols linear logistic logit probit model please now can you me i want also variable variables predictor predictors outcome control controls controlling adjusting adjusted accounting taking take taken simple multiple status level dependent independent explanatory response standard errors error robust clustered cluster when while my our this data dataset its their number it so then show give interpret explain results result results. between against versus vs effect? if you could would like perform conduct binary ordinary least squares".split(" "));
  function model(q, cols) {
    const l = q.toLowerCase(), asks = /\b(?:regress(?:ion|ing)?|ols|logit|probit|linear model)\b/.test(l), ctl = /\b(?:controlling|adjusting|accounting|adjusted|holding)\b/.test(l), tilde = /^(?:.*?:\s*)?([\w. ]+?)\s*~\s*(.+)$/.exec(q);
    if (!asks && !tilde && !(ctl && /\b(?:effects?|affects?|impact|influence|predict|association|associated|relationship|related)\b/.test(l)) && !/\b(?:estimate|model) how\b.*\bdepends? on\b/.test(l) && !/^(?:please |can you |now )*model (?:the )?[\w. ]+? (?:using|with|from|on|by|as a function of) /.test(l)) return null;
    if (/\b(?:diff\w*[- ]in[- ]diff\w*|instrument\w*|2sls|fixed[- ]effects?|random[- ]effects?|mixed|poisson|negative binomial|quantile|ridge|lasso|elastic|cox|ordered|ordinal|multinomial|discontinuity|random forest|xgboost|panel|between (?:both|the two) models?|same model|interaction|\*|log\s*\(|ln\s*\(|squared|\bwhere\b|\bif\b)\b/i.test(l) || /\*|\blog\b|\blog\(|\bfixed effect/i.test(l) || /^(?:what|explain|define|why|when)\b/.test(l) && !cols.some(c => l.includes(low(c.name)) || l.includes(c.name.toLowerCase()))) return null;
    let s = tidy(q).replace(/[?.!]+$/, ""), robust = /\brobust\b|\bhc[0-3]\b|\bheteroske?da\w+[- ](?:robust|consistent)\b/i.test(s), g = /,?\s*(?:and |with )?(?:standard errors? |errors? |ses? )?cluster(?:ed|ing)?(?: (?:the )?(?:standard )?errors?)? (?:by|on|at)(?: the)? ([\w.]+)(?: level)?/i.exec(s), cluster = null;
    if (g) { cluster = cols.find(c => c.name.toLowerCase() === g[1].toLowerCase()); if (!cluster) return null; s = s.replace(g[0], " "); }
    s = s.replace(/,?\s*(?:and |with |using |use )?(?:heteroske?dasticity[- ])?robust(?: standard)?(?: errors?| ses?)?\s*:?/i, " ").replace(/\s+/g, " ").trim();
    let y = "", x = [], m; const C = "(?:,?\\s*(?:while |and |after |when )?(?:controlling|adjusting|adjusted|accounting|holding|control|controls?)(?: for|:)?(?: constant)?\\s+(.+))?$";
    if (tilde) { m = /^(?:.*?:\s*)?([\w. ]+?)\s*~\s*(.+)$/.exec(s); if (m) { y = m[1]; x = [m[2]]; } }
    else if ((m = /\b(?:taking|with|using|use|take|set)\s+(?:the )?([\w. ]+?)\s+as (?:the |my |an? )?(?:outcome|dependent variable|response|target|y)(?: variable)?[,\s]*(?:and |with |on |using )*(.*?)\s*(?:as (?:the |my )?(?:predictors?|independent variables?|explanatory variables?|controls?|inputs?|x))?$/i.exec(s))) { y = m[1]; x = [m[2]]; }
    else if ((m = new RegExp(`\\b(?:effects?|impact|influence|association)\\s+of\\s+(.+?)\\s+(?:on|with)\\s+([\\w. ]+?)${C}`, "i").exec(s))) { y = m[2]; x = [m[1], m[3] || ""]; }
    else if ((m = new RegExp(`\\bhow\\s+(?:much |strongly )?(?:does|do|is|are)\\s+(.+?)\\s+(?:affects?|influences?|impacts?|predicts?|relate to|related to|associated with)\\s+([\\w. ]+?)${C}`, "i").exec(s))) { y = m[2]; x = [m[1], m[3] || ""]; }
    else if ((m = /\b(?:how )?([\w. ]+?)\s+depends? on\s+(.+)$/i.exec(s))) { y = m[1].replace(/^.*\bhow\s+/i, ""); x = [m[2]]; }
    else if ((m = new RegExp(`\\b(?:does|do|is|are|can)\\s+(.+?)\\s+(?:predicts?|affects?|influences?|drives?|explains?)\\s+([\\w. ]+?)(?:\\s*[?,.;]|\\s+(?:run|using|with|fit)\\b|$)(.*)$`, "i").exec(s))) { y = m[2]; x = [m[1]]; const c = /(?:controlling|adjusting) for (.+)$/i.exec(m[3] || ""); if (c) x.push(c[1]); }
    else if ((m = new RegExp(`\\b(?:regress(?:ion|ing)?|ols|logit|probit|model)\\b(?:\\s+(?:model|analysis))?\\s*(?:of |for )?(?:the )?([\\w. ]+?)\\s+(?:on|against|using|from|with|by)\\s+(.+?)${C}`, "i").exec(s))) { y = m[1]; x = [m[2], m[3] || ""]; }
    else if ((m = /^(?:please |can you |now )*(?:model|explain) (?:the )?([\w. ]+?) (?:using|with|from|on|by|as a function of) (.+)$/i.exec(s))) { y = m[1]; x = [m[2]]; }
    else return null;
    const inText = t => { const k = " " + t.toLowerCase().replace(/[^\w. ]+/g, " ").replace(/\s+/g, " ") + " "; return cols.map(c => ({ c, at: k.indexOf(" " + c.name.toLowerCase() + " ") })).filter(z => z.at >= 0).sort((a, b) => a.at - b.at).map(z => z.c); };
    const left = t => { let k = " " + t.toLowerCase().replace(/[^\w. ]+/g, " , ").replace(/\s+/g, " ") + " "; cols.slice().sort((a, b) => b.name.length - a.name.length).forEach(c => { k = k.split(" " + c.name.toLowerCase() + " ").join(" , "); }); return k.split(",").map(p => p.trim().split(" ").filter(w => w && !FILL.has(w) && !/^\d+$/.test(w)).join(" ")).filter(Boolean); };
    const every = inText(s);
    const Y = inText(y), X = uniq(x.flatMap(inText)).filter(c => c !== Y[0]), missing = uniq([...(Y.length ? left(y) : left(y).length ? left(y) : []), ...x.flatMap(left)]).filter(w => w.length > 1);
    if (missing.length && (Y.length || X.length)) return { missing }; if (Y.length !== 1 || !X.length) return null;
    const over = every.filter(c => c !== Y[0] && !X.includes(c) && c !== cluster); if (over.length) { if (/\b(?:controlling|control|controls|adjusting|adjusted|accounting|holding|constant|fixed|given|net of|besides|along with|together with)\b/.test(l)) X.push(...over); else return null; }      // a column that was named is never left out in silence
    const kind = /\bprobit\b/.test(l) ? "probit" : /\blogi(?:t|stic)\b/.test(l) || !/\b(?:linear|ols)\b/.test(l) && !!yes(Y[0]) && Y[0].kind !== "num" ? "logistic" : "";
    return { y: Y[0].name, xs: X.map(c => c.name), kind, robust, cluster: cluster ? cluster.name : null, q: `${kind ? kind + " regression of" : "regress"} ${Y[0].name} on ${X.map(c => c.name).join(", ")}${cluster ? ` clustered by ${cluster.name}` : robust ? " with robust standard errors" : ""}` };
  }

  /* ---------- 5. what a short message leans on ---------- */
  const say = (o, more) => ({ act: { do: o, ...more } });
  function follow(q, cols, ctx) {
    const t = tidy(q).replace(/[?.!]+$/, "").replace(/^(?:ok(?:ay)?|now|and|so|then|also|please|but)[, ]+/i, "").trim(), T = ctx.turns || [], last = T[T.length - 1], find = s => { const L = scored(s, cols, ctx); return L.length && L[0].s >= .8 && !(L[1] && L[0].s - L[1].s < .05) ? L[0].c : null; };
    if (ctx.model && ctx.afterModel) {
      let m = /^(?:(?:run|do|fit|repeat|same|show|try|estimate)\b.{0,24}?\b)?(?:only|just|restrict(?:ed)? to|limit(?:ed)? to|among|keep only)\s*(?:it )?(?:for|to|among|on|with|the|using)?\s+(.+)$|^(?:run|do|fit|repeat|try) (?:it|that|this|the same(?: model| thing)?|the model)(?: again)? (?:for|on|among|with)(?: only)? (?:the )?(.+?)(?: only)?$|^for (?:the )?(.+?)(?: only)?$/i.exec(t);
      if (m) { const r = rowsOf(m[1] || m[2] || m[3], cols); if (r && r.kind !== "missing") return say("subset", { rows: r, words: sayRows(r) }); }
      if (/^(?:go back to|return to|switch back to|use|with|back to|change to)?\s*(?:the )?(?:normal|ordinary|regular|usual|standard|conventional|classical|default|non[- ]?robust|original|plain)\s+(?:standard )?(?:errors?|ses?)(?: again| instead)?$|^(?:no|without|remove|drop|undo)(?: the)? (?:robust|cluster(?:ed|ing)?)(?: (?:standard )?errors?)?$/i.test(t)) return say("ordinary");
      if ((m = /^(?:remove|drop|exclude|without|leave out|take out|delete)(?: the| any| all)? outliers?(?: (?:in|of|from) (.+?))?(?:,? (?:and|then) (?:re-?run|run|fit|estimate|do|repeat|try)\b.*)?$/i.exec(t)) && (/\b(?:run|fit|estimate|again|repeat|rerun|re-run)\b/i.test(t))) { const c = m[1] ? find(m[1].replace(/^the /, "")) : null; return say("outliers", { column: (c || {}).name || ctx.model.y }); }
      if (/^(?:run|do|fit|estimate) (?:it|that|this|the model) again$/i.test(t)) return say("rerun");
      if (/^(?:why|how come|what made|explain why)\b.{0,30}\b(?:coefficients?|estimates?|effects?|results?|numbers?|it|they)\b.{0,20}\b(?:chang\w*|differ\w*|move\w*|drop\w*|fall|fell|rise|rose|increase\w*|decrease\w*|smaller|bigger|larger)\b/i.test(t)) return say("changed");
      if (/^(?:explain|interpret|describe|say|put|summari[sz]e)\b.{0,30}\b(?:it|this|that|the (?:results?|model|regression|findings?|output))\b.{0,12}\b(?:in )?(?:simple|simply|plain|easy|layman)\b.*$|^(?:simplify|explain) (?:it|this|that)$/i.test(t)) return say("words", { style: "simple" });
      if (/^(?:make|write|rewrite|phrase|put) (?:it|this|that|the (?:results?|model|regression|findings?))\b.{0,12}\b(?:academic|formal|scholarly|for a (?:paper|journal|thesis)|journal style)\b.*$|^write (?:it|this|that|the (?:results?|model|regression|findings?))? ?(?:up )?(?:as |in )?(?:an? )?(?:academic |research[- ]style |formal |short )*(?:results? (?:paragraph|section)|paragraph|interpretation|write-?up)$|^(?:write |give me )?(?:an? |the )?(?:academic|research[- ]style|formal) (?:interpretation|write-?up|paragraph)$/i.test(t)) return say("words", { style: "academic" });
    }
    if (ctx.model && ctx.afterModel && /^(?:plot|chart|graph|draw|visuali[sz]e) (?:it|this|that|them|the (?:model|results?|regression|effects?))$|^(?:show|make|draw|give)(?: me)? (?:it |this |that )?(?:as |in )?(?:a |the )?(?:chart|plot|graph)(?: of (?:it|this|that))?$/i.test(t)) return say("coefplot");
    if (!last) return null;
    const prev = low(last.q), W = String(last.q);
    const stat = /\b(average|mean|median|total|sum|highest|lowest|maximum|minimum|standard deviation)\b/i.exec(W);
    if (/^(?:what|how much|which)?(?:'s| is| are)?\s*(?:the |that as an? |that in |it as an? |as an? |in )*(?:percent(?:age)?|percentage|share|proportion|fraction|%)(?: (?:is|are|of (?:the )?(?:total|all|whole|rows|people|patients|sample|data)))*(?: (?:that|this|it|they|those|is that|does that make))?$/i.test(t) && /^how many\b|^number of\b|^count\b/.test(prev)) { const r = among(W, cols); if (r) return { q: `what percentage of rows have ${sayRows(r)}` }; }
    let m = new RegExp(`^(?:what(?:'s| is| was| about)?(?: the)? |show |give me )?(?:their|the|its) (${STATW}) (.+)$`, "i").exec(t); if (m && /\btheir\b/i.test(t)) { const r = among(W, cols), c = find(m[2]); if (r && c) return { q: `${m[1]} ${c.name} where ${sayRows(r)}` }; }
    m = /^(?:(?:do|repeat|run|show|try|give me|what about|how about|and|same|the same|do the same|now)\b\s*)+(?:it |that |this |thing |the same )*(?:for|among|with|in|on)?\s*(?:the |only )?(.+)$/i.exec(t); if (m && stat && !/\bby\b|\bchart|plot/.test(m[1])) { const r = rowsOf(m[1], cols), old = r && among(W, cols), c = columns(W, cols, ctx).hits.map(h => h.column).filter(n => !old || n !== old.column)[0]; if (r && c && old && old.column === r.column) return { q: `${stat[1]} ${c} where ${sayRows(r)}` }; }
    if (/^(?:the |its |their )?(?:what about |how about |and |use |show |now )?(?:the )?(median|mean|average|total)(?: instead)?$/i.test(t) && stat) { const s = /(median|mean|average|total)/i.exec(t)[1]; return { q: W.replace(new RegExp(`\\b${rx(stat[1])}\\b`, "i"), s) }; }
    const co = T.slice(-3).reverse().map(x => /\bcorrelation between (.+?) and (.+?)(?: where .+)?[?.]*$/i.exec(x.q)).find(Boolean);
    if (co && /\bcorrelation between\b/i.test(W) && /^(?:is|was) (?:it|that|this)(?: (?:correlation|link|relationship))? (?:statistically )?significant$/i.test(t)) return { q: `is ${co[1]} related to ${co[2]}?` };
    if (co && (m = /^(?:what about |how about |and |or )?(?:with|against|to|for|between it and) (.+)$/i.exec(t))) { const c = find(m[1].replace(/^the /, "")); if (c) return { q: `correlation between ${co[1]} and ${c.name}` }; }
    if (/^which(?: one)?(?: of (?:them|these|those|the two))?(?: is| has| was)?(?: the)?(?: a)? (stronger|strongest|weaker|weakest|bigger|higher|larger|more important)(?: (?:one|correlation|relationship|link))?$/i.test(t)) { const P = T.map(x => /\bcorrelation between (\S+) and (\S+)/i.exec(x.q)).filter(Boolean).slice(-2); if (P.length === 2) return say("stronger", { pairs: P.map(p => [p[1], p[2].replace(/[?,.]+$/, "")]) }); }
    return null;
  }
  /* the condition inside an earlier question: "how many smokers are there" -> smoker is yes */
  function among(q, cols) {
    const s = tidy(q).replace(/[?.!]+$/, ""), w = /\bwhere (.+)$/i.exec(s); if (w) { const r = rowsOf(w[1], cols); if (r) return r; }
    const T = words(s); for (let len = Math.min(4, T.length); len > 0; len--) for (let i = 0; i + len <= T.length; i++) { const t = s.slice(T[i].at, T[i + len - 1].end); if (len === 1 && (FILL.has(t.toLowerCase()) || /^(?:many|are|there|average|got|patients|people|rows)$/i.test(t))) continue; const r = rowsOf(t, cols); if (r && r.kind === "eq") return r; if (r && r.kind === "cmp") return r; }
    return null;
  }

  /* ---------- 6. nothing says what to do, or two readings are as good ---------- */
  const main = cols => cols.filter(c => c.kind === "num" && !c.idLike), pick = cols => { const N = main(cols); return N.find(c => /\b(?:charges?|price|income|cost|sales|revenue|score|outcome|bp|wage|salary)\b/.test(low(c.name))) || N[N.length - 1]; };
  function vague(q, cols, ctx) {
    const t = low(q), none = !(ctx.turns || []).length, y = pick(cols), xs = main(cols).filter(c => c !== y).slice(0, 2), g = cols.find(c => c.kind !== "num" && c.kind !== "date" && c.unique > 1 && c.unique <= 12), O = [y && g && `average ${y.name} by ${g.name}`, y && xs.length && `regress ${y.name} on ${xs.map(c => c.name).join(", ")}`, y && xs[0] && `correlation between ${y.name} and ${xs[0].name}`].filter(Boolean);
    if (!none) return null;
    if (/^(?:run|do|test|try|start|fix|check|show|plot|explain) (?:it|that|this|the test|a test|the analysis|them)(?: again)?$/.test(t)) return { text: "Which analysis do you mean? Nothing has been worked out in this chat yet. Here are some that fit this table:", options: O };
    if (/^compare (?:them|both|these|those|the two|it)$/.test(t)) return { text: `What should I compare? For example one figure between groups, or two columns.`, options: [y && g && `compare ${y.name} between ${g.name}`, ...O.slice(1)].filter(Boolean) };
    if (/^(?:is|are|was) (?:it|that|this|they) (?:good|bad|normal|high|low|ok|okay|right|correct|real|significant|significantly different|big|a lot)$/.test(t)) return { text: "Which figure do you mean? Ask for one first, and I can then say how it compares with the rest of the table.", options: O };
    if (/^(?:the )?(?:other|previous|last|first|second|same|next) (?:one|thing|file|model|result)$|^(?:this|that|it|these|those)$/.test(t)) return { text: "Which one do you mean? There is no earlier result in this chat to point to.", options: O };
    return null;
  }
  /* a figure of something the table does not hold, or a date it does not have. Said plainly; no other column is used in its place */
  function absent(q, cols, ctx, hits) {
    if ((ctx.files || []).some(f => q.toLowerCase().includes(f.name.toLowerCase()) || q.toLowerCase().includes(f.name.toLowerCase().replace(/\.\w+$/, "")) || f.cols.some(n => !cols.some(c => c.name === n) && (" " + low(q) + " ").includes(" " + low(n) + " ")))) return null;      // another open file may hold it
    const s = tidy(q).replace(/[?.!]+$/, ""), l = s.toLowerCase(), dates = cols.filter(c => (c.kind === "date" || /\b(?:year|yr|month|date|week|day|quarter|time|period|decade)\b/.test(low(c.name))) && !/\b(?:built|birth|schooling|education|experience|market|old)\b/.test(low(c.name))), list = cols.slice(0, 20).map(c => `**${c.name}**`).join(", ") + (cols.length > 20 ? ` and ${cols.length - 20} more` : "");
    if (!dates.length) { const when = /\b(?:in|for|during|since) ((?:19|20)\d\d)\b|\b(last|this|next) (month|year|week|quarter)\b|\b(over time|by (?:month|year|week|quarter|date)|each (?:month|year)|per (?:month|year)|time trend|monthly trend|yearly trend)\b/.exec(l);
      if (when && !(when[1] && cols.some(c => c.kind === "num" && low(l).includes(low(c.name)) && /\b(?:built|birth)\b/.test(low(c.name))))) return { text: `This table has no date column, so it cannot say ${when[4] ? "how anything changed over time" : `anything about ${when[1] || when[2] + " " + when[3]}`}. Every row counts the same, whenever it was recorded.\n\nThe columns are ${list}.`, options: hits.length && hits[0] ? [`average ${hits[0].column}`] : [] }; }
    if (/\bmap\b/.test(l) && !cols.some(c => /\b(?:country|state|region|city|county|district|province|lat|latitude|lon|lng|longitude|nation|place)\b/.test(low(c.name))) || /\bmap\b.*\bby (?:country|state|county)\b/.test(l) && !cols.some(c => /\b(?:country|state|county|nation)\b/.test(low(c.name)))) return { text: `A map needs a column of countries, states or coordinates, and this table has none.\n\nThe columns are ${list}.`, options: [] };
    let m = /^(?:what(?:'s| is| was| are)? |show |give me |tell me |calculate |find )*(?:the )?(?:average|avg|mean|median|total|highest|lowest|maximum|minimum) (?:of )?(?:the )?([a-z][a-z ]*?)(?: (?:of|in|for|by|per|among) (?:the |all )?.+)?$/i.exec(s) || /^(?:what(?:'s| is)? )?(?:the )?correlation (?:between|of) (.+)$/i.exec(s);
    if (m && ctx.kind === "table") { const parts = /correlation/i.test(s) ? m[1].split(/\s+(?:and|with)\s+/i) : [m[1]], gone = parts.map(p => p.trim()).filter(p => p && !new RegExp(`\\b(?:${STATW}|and|or|of|by)\\b`).test(low(p)) && !cols.some(c => (" " + low(p) + " ").includes(" " + low(c.name) + " ")) && low(p).split(" ").every(w => !cols.some(c => low(c.name).split(" ").map(one).includes(one(w)) || (c.values || []).some(v => low(v) === w))) && !/^(?:value|values|number|numbers|it|that|this|them|row|rows|column|columns|figure|figures|result|results|one|amount|total|all|everything|each|price|unit|record)s?$/.test(low(p)) && low(p).split(" ").length < 4);
      if (gone.some(p => cols.some(c => dist(low(p), low(c.name)) <= Math.max(1, Math.floor(low(p).length / 4))))) return null;      // nearly a column's name: the reader offers that column
      if (gone.length) return { text: `There is no column for **${gone.join("** or **")}** in this table, so I can't work that out, and I won't use another column in its place.\n\nThe columns are ${list}. If one of them holds it under another name, tell me which.`, options: main(cols).slice(0, 2).map(c => `average ${c.name}`) }; }
    if ((m = /\bhow many (?:\w+ )?(?:people|patients|respondents|customers|persons)? ?(?:have )?(died|survived|recovered|dropped out|quit|bought|married|divorced|voted)\b/i.exec(s)) && !cols.some(c => low(c.name).includes(m[1].slice(0, 4).toLowerCase()) || /\b(?:death|dead|surviv\w*|mortality|outcome|event|status)\b/.test(low(c.name)))) return { text: `This table does not record who ${m[1].toLowerCase()}: no column holds it.\n\nThe columns are ${list}.`, options: [] };
    if ((m = /^who (?:bought|sold|owns|owned|paid|made|has|had|is|was|got|earns?|won)\b.*\b(?:most|least|highest|lowest|expensive|cheapest|biggest|largest|smallest|oldest|youngest|best|worst|row|record)\b/i.exec(s)) && !cols.some(c => /\b(?:name|person|buyer|seller|customer|owner|player|employee|patient|student|author|user|client|member|respondent|candidate|country|state|team|company|id)\b/.test(low(c.name)))) return { text: `This table does not say who: no column names a person.\n\nThe columns are ${list}.`, options: [] };
    return null;
  }

  /* ---------- arithmetic said in words ---------- */
  function sum(text) {
    let s = low(text) && tidy(text).toLowerCase().replace(/[?!=]+$/, m => (m.includes("!") ? "!" : "")).replace(/[?=]/g, "").replace(/^(?:what(?:'s| is| are)|how much is|calculate|compute|solve|evaluate|find|tell me|work out)\s+(?:the )?(?:value of |result of )?/, "").replace(/(\d),(?=\d{3}\b)/g, "$1").trim(); if (!/\d/.test(s) || s.length > 90) return null;
    s = s.replace(/\b(?:the )?(?:square root|sqrt) (?:of )?\(?\s*(\d+(?:\.\d+)?)\s*\)?/g, "sqrt($1)").replace(/√\s*(\d+(?:\.\d+)?)/g, "sqrt($1)").replace(/\b(?:to the power(?: of)?|raised to(?: the power(?: of)?)?)\b/g, "^").replace(/\bsquared\b/g, "^2").replace(/\bcubed\b/g, "^3").replace(/(\d+)\s+factorial\b|\bfactorial (?:of )?(\d+)/g, (m, a, b) => `${a || b}!`)
      .replace(/(\d+(?:\.\d+)?)\s+(increased|decreased|reduced|raised) by (\d+(?:\.\d+)?)\s*(?:%|percent)/g, (m, a, w, b) => `${a}*(1${/^(?:inc|rai)/.test(w) ? "+" : "-"}${b}/100)`).replace(/(\d+(?:\.\d+)?)\s*(?:%|percent) of\s+/g, "($1/100)*").replace(/\b(?:divided by|over)\b|÷/g, "/").replace(/\b(?:multiplied by|times)\b|×/g, "*").replace(/(\d)\s*x\s*(?=\d)/g, "$1*").replace(/\bplus\b/g, "+").replace(/\b(?:minus|less)\b|−/g, "-").replace(/\*\*/g, "^").replace(/\s+/g, "");
    if (!/^(?:\d+(?:\.\d+)?|sqrt|[-+*/^()!])+$/.test(s) || !/[-+*/^!]|sqrt/.test(s) || /^\d+-\d+-\d+$/.test(s)) return null;
    const X = s.match(/\d+(?:\.\d+)?|sqrt|[-+*/^()!]/g); let i = 0; const eat = x => X[i] === x && ++i;
    const atom = () => { let v; if (eat("-")) return -power(); if (eat("sqrt")) { v = Math.sqrt(atom()); } else if (eat("(")) { v = add(); if (!eat(")")) throw 0; } else { if (!/^\d/.test(X[i] || "")) throw 0; v = +X[i++]; } while (eat("!")) { if (!Number.isInteger(v) || v < 0 || v > 170) throw 0; let f = 1; for (let k = 2; k <= v; k++) f *= k; v = f; } return v; }, power = () => { const b = atom(); return eat("^") ? b ** power() : b; }, mul = () => { let v = power(); for (;;) { if (eat("*")) v *= power(); else if (eat("/")) v /= power(); else return v; } }, add = () => { let v = mul(); for (;;) { if (eat("+")) v += mul(); else if (eat("-")) v -= mul(); else return v; } };
    try { const v = add(); if (i !== X.length || !Number.isFinite(v)) return null; const n = +v.toPrecision(14); return `**${Math.abs(n) >= 1e15 || n && Math.abs(n) < 1e-6 ? n.toExponential(6) : n.toLocaleString("en-US", { maximumFractionDigits: 8 })}**\n\n${X.join(" ").replace(/sqrt \( /g, "sqrt(").replace(/ !/g, "!").replace(/\( /g, "(").replace(/ \)/g, ")")} = ${n.toLocaleString("en-US", { maximumFractionDigits: 8 })}`; } catch (e) { return null; }
  }

  /* ---------- the decision ---------- */
  const PARA = [[/^(?:and |so )?how many (rows|records|cases|observations)(?: (?:are|do i have|do we have|is))?(?: there)? (?:left|now|remaining|remain|in total now)$/i, "how many $1 are there"], [/^(?:run |do |perform |conduct )?(?:an? |the )?(?:independent |two[- ]sample |welch(?:'?s)? )?t[- ]?tests? (?:of|for|on|comparing) (?:the )?(.+?) (?:by|between|across) (?:the )?(.+?)(?: groups?)?$/i, "does $1 differ by $2"], [/^what'?s (?:the )?/i, "what is the "], [/\bavg\b/i, "average"], [/^how much (?:do|does) (?:an? |the )?(?:\w+ )?(\w+) (cost|earn|make|weigh)(?: on average)?$/i, (a, n, v) => `average ${/cost/i.test(v) ? "cost" : /weigh/i.test(v) ? "weight" : "income"}`], [/^(what (?:is|are) (?:the )?)?typical /i, "$1median "], [/\baverage number of (?=\w+$)/i, "average "], [/\b(average|mean|median|total) size of (?:the |all )?\w+$/i, "$1 size"], [/\bbetween (?:the )?men and (?:the )?women\b/i, "between men and women"]];
  /* "five oldest patients", "how many patients are younger than 40": which rows, by one column */
  const NW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, ENDS = [[/^(?:oldest)$/, /\bage\b/, 1], [/^(?:youngest)$/, /\bage\b/, 0], [/^(?:heaviest)$/, /\b(?:weight|wt)\b/, 1], [/^(?:lightest)$/, /\b(?:weight|wt)\b/, 0], [/^(?:tallest)$/, /\bheight\b/, 1], [/^(?:shortest)$/, /\bheight\b/, 0], [/^(?:most expensive|priciest|dearest)$/, /\b(?:price|cost|charges?)\b/, 1], [/^(?:cheapest|least expensive)$/, /\b(?:price|cost|charges?)\b/, 0], [/^(?:richest|highest[- ]paid)$/, /\b(?:income|salary|wage|earnings)\b/, 1]];
  function whichRows(q, cols) {
    const t = tidy(q).replace(/[?.!]+$/, ""); let m = new RegExp(`^(?:show |list |give |who are |what are |find )*(?:me )?(?:the )?(?:top )?(\\d+|${Object.keys(NW).join("|")}) (oldest|youngest|heaviest|lightest|tallest|shortest|most expensive|priciest|dearest|cheapest|least expensive|richest|highest[- ]paid)(?: \\w+)?$`, "i").exec(t);
    if (m) { const e = ENDS.find(x => x[0].test(m[2].toLowerCase())), c = cols.filter(x => x.kind === "num" && !x.idLike && e[1].test(low(x.name))); if (c.length === 1) return `${e[2] ? "top" : "bottom"} ${NW[m[1].toLowerCase()] || m[1]} rows by ${c[0].name}`; }
    m = /^how many (?:of the |of them )?(\w+) (?:are|were|have|had|is)?\s*((?:younger|older|under|over|above|below|more|less|fewer|at least|at most)\b.+)$/i.exec(t); if (m && !cols.some(c => low(c.name) === low(m[1]))) { const r = rowsOf(m[2], cols); if (r && r.kind === "cmp") return `how many rows where ${r.column} is ${{ "<": "below", ">": "above", ">=": "at least", "<=": "at most" }[r.op]} ${r.value}`; }
    return null;
  }
  const HARD = /\b(?:research design|identification strateg\w+|causal\w*|methodolog\w+|replicat\w+|literature|proof|prove|derive|derivation|trade-?offs?|critique|review|optimi[sz]e|refactor|debug|step by step|in detail|compare .+ (?:methods?|approaches|estimators))\b/i;
  const intentOf = (q, d, ctx) => d.ask ? "ask" : d.act ? "follow-up" : d.general ? "explain" : ctx.kind === "document" ? "document" : /\b(?:export|download|save|latex|pdf|word document|slides?|powerpoint|excel|csv)\b/i.test(q) ? "export" : /\b(?:chart|plot|graph|histogram|scatter|map|draw)\b/i.test(q) ? "chart" : /^(?:keep|drop|remove|delete|fill|rename|sort|convert|merge|join|replace|clean)\b/i.test(q) ? "transform" : /\b(?:regress\w*|logit|probit|predict|cluster|pca|random forest|decision tree)\b/i.test(q) ? "model" : /\b(?:code|script|function)\b/i.test(q) ? "code" : /\bcompare\b/i.test(q) ? "compare" : /^(?:why|explain|interpret|should|suggest|recommend)\b/i.test(q) ? "explain" : ctx.kind === "table" ? "compute" : "open";
  const log = [];
  function route(text, ctx) {
    const t0 = Date.now(), typed = tidy(text), d = { typed, q: typed, reads: [], note: "", intent: "", level: 1, tool: "reader", act: null, ask: null, general: false }, C = ctx.cols || [], steps = [];
    const done = () => { d.intent = intentOf(d.q, d, ctx); const T = TOOLS[d.intent] || TOOLS.open; d.tool = T.tool; d.level = d.general || d.intent === "open" || d.intent === "explain" ? (HARD.test(d.q) ? 4 : 2) : T.level; d.hard = d.level === 4; if (!ctx.cloud && d.level > 1) d.level = 1; d.trace = { steps, ms: Date.now() - t0, at: Date.now() }; return d; };
    if (/^(?:my|our|the)\s+(?:main\s+|research\s+|working\s+)?(?:goal|aim|objective|purpose|question|hypothesis)\b.{0,40}?(?:\bis\b|:|=)|^(?:please\s+)?(?:assume|remember|note)\b|^(?:research )?(?:goal|hypothesis|objective|question)\s*:/i.test(typed)) return done();      // kept in the person's own words
    if (ctx.command && ctx.command(typed)) return done();                    // a Stata command is carried out as written
    if (!typed || typed.length > 1500 || /^\s*(?:sql\s*:|select\b|with\s+\w+\s+as\b)/i.test(typed) || /^\s*(?:reg|regress|logit|probit|summarize|sum|tab|tabulate|gen|generate|ttest|reghdfe|xtreg|ivregress|bysort|by)\s+[^,]*,\s*\w+/i.test(typed) && !/\b(?:on|and)\b/i.test(typed)) return done();
    const s0 = sum(typed); if (s0) { d.act = { do: "sum", text: s0 }; steps.push("arithmetic"); return done(); }
    const en = english(typed); if (en) { d.q = en; d.hindi = true; steps.push("Hindi and English read as English"); }
    if (ctx.kind !== "table" || !C.length) { d.general = ctx.kind === "none"; return done(); }
    for (const [re, to] of PARA) { const n = d.q.replace(/[?.!]+$/, "").replace(re, to); if (n !== d.q.replace(/[?.!]+$/, "")) d.q = n; }
    const exact = C.some(c => new RegExp(`(?:^|[^\\w])${rx(c.name)}(?:$|[^\\w])`, "i").test(d.q));
    if (ctx.model && ctx.afterModel) { const f = follow(d.q, C, ctx); if (f && f.act) { d.act = f.act; steps.push("about the last model: " + f.act.do); return done(); }
      const g = /^(?:(?:give|show|write|get|export|print)(?: me)? |what(?:'s| is| would be) )?(?:the )?(?:(?:same|this|that|last|above) ?(?:results?|models?|regression|thing|analysis|one)?|it|(?:\w+ )?(?:code|command|syntax|script)(?: (?:for|of|behind) (?:it|this|that|the (?:last )?(?:model|regression)))?)(?: (?:in|using|with|as) (stata|r|python))?(?: (?:code|syntax|command))?$/i.exec(d.q.replace(/[?.!]+$/, "").replace(/,? please$/i, "")), L = g && (/\b(stata|python)\b|\b(R)\b(?! ?squared)/i.exec(d.q) || [])[0]; if (L && !/\b(?:run|fit)\b/i.test(d.q)) { d.q = `show it in ${/^r$/i.test(L) ? "R" : /stata/i.test(L) ? "Stata" : "Python"}`; d.whole = true; steps.push("the code of the last model"); return done(); } }
    if (ctx.general && ctx.general(d.q) || conceptual(d.q, C)) { d.general = true; steps.push("a general question: the table has no part in it"); return done(); }
    if (outside(d.q, C, ctx)) { d.general = true; steps.push("a question about the world, not about this table"); return done(); }
    if (/^does (.+?) predict (.+?)\? *(?:run|do|fit|use) (?:an? )?(?:ols|regression|linear regression|it)[.!]?$/i.test(d.q)) d.whole = true;
    if (ctx.taught && ctx.taught(d.q)) { steps.push("a word this person taught the studio"); return done(); }
    const v = vague(d.q, C, ctx); if (v) { d.ask = v; steps.push("nothing says what to do"); return done(); }
    const sp = spell(d.q, C, ctx); if (sp.fixed.length) { d.q = sp.q; d.spelled = sp.fixed; steps.push("spelling: " + sp.fixed.map(x => x.join(" → ")).join(", ")); if (vague(d.q, C, ctx)) { d.ask = vague(d.q, C, ctx); return done(); } }
    { const t = d.q.replace(/[?.!]+$/, ""), g = /^(?:please |now |can you )*(?:calculate|compute|show|give|get|run|do|make|produce|create|find|report)?(?: me)?\s*(?:the |some |a table of |basic |full )*(?:descriptive|summary)\s+(?:statistics|stats)(?:\s+(?:table))?(?:\s+(?:for|of|on)\s+(.+))?$|^(?:summari[sz]e|sum)\s+(?!of\b)(.+)$/i.exec(t), L = g ? (g[1] || g[2] || "").replace(/^(?:the |all )*(?:data(?:set)?|table|file|variables?|columns?|everything|it|this|this (?:data(?:set)?|table|file)|numeric variables?|number columns?)$/i, "") : "", hit = L ? columns(L, C, ctx).hits.map(h => h.column) : [];
      if (g && (g[1] !== undefined || g[2] === undefined) && (!L || hit.length) || g && g[2] && hit.length && !/\bby\b/i.test(L)) { d.act = { do: "describe", columns: uniq(hit) }; steps.push("descriptive statistics"); return done(); }
      if (/^(?:tell me |explain |show me |describe |list |define )*(?:what )?(?:do |does |are )?(?:all )?(?:the |these |this |my |each )*(?:variables?|columns?|fields?)(?: names?)?(?: \(.*\))? (?:mean|means|stand for|represent|contain|measure)$|^(?:data )?(?:dictionary|codebook)$|^(?:show|give|make|create)(?: me)? (?:the |a )?(?:data )?(?:dictionary|codebook)$/i.test(t)) { d.act = { do: "dictionary" }; steps.push("what the columns mean"); return done(); }
      if (/^(?:are there|is there|do (?:i|we) have|does (?:it|this|the data) have|check (?:for|if there are)|find|how many|any|count|show(?: me)?|look for)(?: any| the)? ?(?:exact )?(?:duplicates?|duplicated|repeated|repeat)(?: rows?| records?| entries| lines)?(?: (?:are there|exist|in (?:the |this |my )?(?:data(?:set)?|table|file)))?$/i.test(t)) { d.act = { do: "duplicates" }; steps.push("repeated rows"); return done(); }
      const pc = /\b(\d{1,2}(?:\.\d+)?)(?:st|nd|rd|th)? percentile (?:of|for) (?:the )?(.+)$/i.exec(t), ph = pc && columns(pc[2], C, ctx).hits; if (ph && ph.length === 1 && !/\b(?:by|where|for|among|per)\b/i.test(pc[2])) { d.act = { do: "percentile", p: +pc[1], column: ph[0].column }; steps.push("a percentile"); return done(); }
      if (ctx.model && /\blatex\b/i.test(t) && /\b(?:table|results?|regression|model|this|it)\b/i.test(t) && !/\b(?:everything|report|article|paper|document)\b/i.test(t)) { d.act = { do: "latex" }; steps.push("the last model as a LaTeX table"); return done(); }
      if (ctx.model && /^(?:create|draw|make|show|plot|give)?(?: me)?\s*(?:a |the )?(?:coefficients? (?:plot|chart|graph)|forest plot|plot (?:of )?(?:the )?coefficients?)(?: (?:of|for) (?:it|this|that|the (?:last )?(?:model|regression)))?$|^plot the (?:coefficients?|estimates?)$/i.test(t)) { d.act = { do: "coefplot" }; steps.push("the last model as a chart"); return done(); } }
    const fo = follow(d.q, C, ctx); if (fo) { if (fo.act) { d.act = fo.act; steps.push("about the last answer: " + fo.act.do); return done(); } d.q = fo.q; d.follow = true; steps.push("completed from the last question"); }
    const ch = change(d.q, C, ctx); if (ch && ch.act) { d.act = ch.act; steps.push("a change to the rows: " + ch.act.words); return done(); } if (ch) { d.q = ch.q; steps.push("a change to the rows"); return done(); }
    { const w = whichRows(d.q, C); if (w) { d.q = w; steps.push("rows by one column: " + w); return done(); } }
    if (!/["`]/.test(d.q) && !/^\s*(?:rename|merge|join|append|export|download)\b/i.test(d.q)) {
      let { hits, unsure } = columns(d.q, C, ctx); const words0 = d.q, small = (ctx.turns || []).length && d.q.split(" ").length < 5;
      if (ctx.model && ctx.afterModel && /^(?:(?:now|also|then|and|please)\s+)*(?:add|include|control|adjust|account|remove|drop|replace|swap|use)\b/i.test(d.q)) hits = hits.filter(h => h.sure >= .9 || h.how !== "another word for it");      // a control is added by its name: a looser reading would change the model without a word
      if (unsure.length && !small && !/^(?:explain|why|what does)\b/i.test(d.q)) { const u = unsure[0]; d.ask = { text: `**${u.said}** could mean ${u.of.map(x => `**${x}**`).join(" or ")}. Which one should I use?`, options: u.of.map(n => words0.slice(0, u.at) + n + words0.slice(u.at + u.said.length)).slice(0, 4), teach: u.said }; steps.push("two columns fit equally well"); return done(); }
      d.q = put(d.q, hits); { const m = /^how many ([\w.]+) (?:(?:were|was|have been|got|are) (?:sold|bought|ordered|shipped|made|produced|used)|(?:did|do) (?:we|they|i) (?:sell|buy|order|ship|make|use)|sold) (?:by|per|for each|for every|in each|in every|across) (?:the )?([\w.]+)[?.! ]*$/i.exec(d.q), at = m && (x => ctx.cols.find(c => c.name === x)); if (m && at(m[1]) && at(m[1]).kind === "num" && at(m[2])) d.q = `total ${m[1]} by ${m[2]}`; }      // the units in each city, not one total for all of them
      d.reads = hits.filter(h => low(h.said) !== low(h.column) && squash(h.said) !== squash(h.column) && one(low(h.said)) !== one(low(h.column))); if (hits.length) steps.push("columns: " + hits.map(h => `${h.said} → ${h.column} (${h.sure})`).join(", "));
      d.q = d.q.replace(new RegExp(`\\b(?:per|for each|for every|in each|within each) (${C.filter(cat).map(c => rx(c.name)).join("|") || "\\u0000"})(?![\\w])`, "i"), "by $1");
      const rows = d.q.replace(/\b(?:with(?:out)?|having) (?:an? )?([\w.]+)$/i, (m, n) => { const c = C.find(x => x.name === n), y = c && yes(c); return y ? `where ${n} is ${/without/i.test(m) ? y.n : y.y}` : m; }); if (rows !== d.q) d.q = rows.replace(/\s+of \w+(?= where )/i, "");
      const tail = /^(.*\b(?:average|avg|mean|median|total|sum|highest|lowest|maximum|minimum)\b.*?)\s+(?:of|for|among|in)\s+(?:the |all )?((?:non[- ]?)?[a-z]+)(?: group| arm| patients| people| rows)?$/i.exec(d.q.replace(/[?.!]+$/, "")), tr = tail && rowsOf(tail[2], C); if (tr && tr.kind === "eq" && (yes(C.find(c => c.name === tr.column)) || /\b(?:group|arm)[?.! ]*$/i.test(d.q))) d.q = `${tail[1]} where ${sayRows(tr)}`;
      if (ctx.method && ctx.method(d.q)) { steps.push("a method of its own (methods.js)"); return done(); }      // doubly robust, survival, counts and the like, or one the studio says it does not have
      const only = /^(.+?)\s+(?:only )?(?:for|among|in|within)\s+(?:only )?(?:the )?((?:non[- ]?)?[\w-]+(?: [\w-]+)?)(?: only)?[?.!]*$/i.exec(d.q), part = only && !C.some(c => low(c.name) === low(only[2])) && rowsOf(only[2], C), sub = part && part.kind === "eq" && model(only[1], C);
      if (sub && sub.xs) { d.act = { do: "fit", model: sub, rows: part, words: sayRows(part) }; steps.push("a model on part of the rows: " + sayRows(part)); return done(); }
      const M = model(d.q, C);
      if (M && M.missing) { d.ask = { text: `This table has no column for **${M.missing.slice(0, 3).join("**, **")}**, so I have not fitted anything: a model with another column in its place would answer a different question.\n\nThe columns are ${C.slice(0, 20).map(c => `**${c.name}**`).join(", ")}.`, options: [], missing: true }; steps.push("a variable of the model is not in the table"); return done(); }
      if (M) { d.q = M.q; d.model = M; steps.push("a model: " + M.q); return done(); }
      const gone = absent(d.q, C, ctx, hits); if (gone && !exact || gone && /no date column|A map needs|no column for/.test(gone.text)) { d.ask = { ...gone, missing: true }; steps.push("the table cannot answer this"); return done(); }
    }
    return done();
  }
  /* a question about a method, not about this table, although a word of it may look like a column */
  const METHOD = /\b(?:t[- ]?tests?|mann[- ]whitney|chi[- ]?squared?(?: test)?|anova|kruskal[- ]wallis|wilcoxon|p[- ]values?|confidence intervals?|standard errors?|standard deviations?|variance|r[- ]?squared|z[- ]scores?|odds ratios?|hazard ratios?|(?:average )?treatment effects?|normal distribution|poisson|binomial|regressions?|correlations?|random forests?|k[- ]means|clustering|pca|bootstrap\w*|bayes\w*|likelihood|median|mean|mode|hypothesis|null hypothesis|sample size|power|bias|sampling)\b/i;
  function conceptual(q, cols) {
    const s = tidy(q).replace(/[?.!]+$/, ""), k = " " + low(s) + " "; const kk = /\b(?:average )?treatment effects?\b|\bsample size\b|\bage[- ]period\b/i.test(s) ? k.replace(/ (?:average )?treatment effects? | sample size /, " ") : k; if (cols.some(c => { const n = low(c.name); return n.length > 2 && !WEAK.has(n) && kk.includes(" " + n + " "); }) || /\b(?:my|our|this|these|here|the (?:data(?:set)?|table|file|columns?|rows?|model|result|last|first))\b/i.test(s)) return false;
    if (/^(?:what|whats|what's|find|show|give)?(?: me)?(?: is| are| was)?(?: the)? ?(?:mean|median|average|variance|standard deviation|mode) (?:of |for )?(?!and\b|or\b|absolute|squared|effect|treatment)\w+/i.test(s) && !/\b(?:difference|vs|versus|better|than)\b/i.test(s)) return false;      // "what is the mean age" asks for a figure
    return METHOD.test(s) && (/^(?:when|why|how) (?:should|do|does|would|can|to|is|are)\b/i.test(s) || /^(?:what|whats|what's) (?:is|are|does|do|a|an|the)?\b.*$/i.test(s) && !/\b(?:by|between|across|of|for|in) \w+$/i.test(s) || /^(?:explain|define|describe|difference between|what is the difference between)\b/i.test(s))
      || /^how (?:do|can|would|should) (?:i|you|we) (?:reshape|merge|join|write|calculate|compute|create|make|install|read|load|loop|sort|import|export|convert|debug|use|structure|deal|avoid)\b.*\b(?:in|with|using|from) (?:stata|r|python|pandas|excel|sql|spss|a \w+|the literature)\b/i.test(s);
  }

  /* "who won the world cup in 1998": nothing in it touches the table, so nothing about the table goes with it */
  const FIGURES = /\b(?:average|mean|median|total|sum|count|rows?|columns?|records?|values?|data|dataset|table|file|chart|plot|graph|correlat\w*|regress\w*|trend|distribution|missing|outliers?|percent(?:age)?|share|rate|compare|highest|lowest|most|least|best|worst|top|bottom|older|younger|oldest|youngest|expensive|cheapest|cheap|group|groups|each|per|here|this|that|these|those|it|its|them|they|their|my|our|above|previous|last|we|result|model|variables?)\b/i;
  function outside(q, cols, ctx) {
    const s = tidy(q).replace(/[?.!]+$/, ""); if ((ctx.files || []).length > 1 && /\bfiles?\b/i.test(s)) return false; if (!/^(?:who|whom|whose|when (?:did|was|were|is)|where (?:is|was|are|did)|what (?:is|was|are|were) the (?:capital|largest|longest|tallest|biggest|deepest|currency|population|meaning|name)|which (?:country|city|person|planet|year)|tell me about|how (?:do|does|did) (?!i\b|we\b|you\b)|why (?:is|are|do|does|did) )/i.test(s)) return false;
    if (FIGURES.test(s.replace(/^what (?:is|was|are|were) the \w+/i, "").replace(/\bthe (?:first|last)\b/i, ""))) return false; const h = columns(s, cols, ctx), k = " " + low(s) + " "; if (h.hits.length || h.unsure.length) return false;
    const rowWord = cols.map(c => low(c.name).split(" ")).flat().filter(w => w.length > 3 && !WEAK.has(w)); return !cols.some(c => (c.values || []).some(v => { const x = low(v); return x.length > 2 && k.includes(" " + x + " "); })) && !rowWord.some(w => k.includes(" " + w)) && (/^who/i.test(s) || !new RegExp(`\\b${PEOPLE}\\b`, "i").test(s.replace(/\bthe\b/gi, "")));
  }

  /* ---------- what the studio can do, and which part does it ---------- */
  const TOOLS = { compute: { tool: "table reader and DuckDB", level: 0 }, transform: { tool: "table editor", level: 0 }, model: { tool: "statsmodels and scikit-learn in the browser", level: 0 }, compare: { tool: "model comparison", level: 0 }, chart: { tool: "Vega-Lite", level: 0 }, export: { tool: "report and file makers", level: 0 }, code: { tool: "code writer", level: 1 }, document: { tool: "passage search in the document", level: 1 }, "follow-up": { tool: "conversation memory", level: 0 }, ask: { tool: "a short question back", level: 0 }, explain: { tool: "built-in explanations, then cloud AI", level: 2 }, open: { tool: "cloud AI", level: 2 } };
  const finish = (d, o) => { if (!d) return; Object.assign(d, { how: o.how, ms: o.ms, provider: o.provider || "", ok: o.how !== "none" }); log.push({ intent: d.intent, level: d.level, tool: d.tool, how: o.how, ms: o.ms, provider: o.provider || "", steps: d.trace.steps, rewritten: d.q !== d.typed }); if (log.length > 200) log.shift(); };
  const noteOf = d => { const R = d.reads.filter(r => r.sure < .97 && r.how !== "name"); const p = []; const c = R.length ? uniq(R.map(r => `“${r.said}” was read as the column **${r.column}**`)).join(", ").replace(/, ([^,]*)$/, " and $1") + "." : ""; if (d.hindi || d.follow) p.push(`your message as “${d.q}”`); if (d.spelled && !d.hindi) p.push(d.spelled.map(([a, b]) => `“${a}” as “${b}”`).join(", ")); return [p.length ? `Read ${p.join(" and ")}.` : "", c].filter(Boolean).join(" "); };
  let last = null;
  return { route: (t, c) => (last = route(t, c)), last: () => last, log: () => log.slice(), finish, note: noteOf, english, columns, rowsOf, sayRows, model, spell, TOOLS };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Router;
if (typeof window !== "undefined") window.Router = Router;
