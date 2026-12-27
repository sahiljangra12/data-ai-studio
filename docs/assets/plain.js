/* Data AI Studio: plain requests about the open table, done exactly as asked, on the device.
   - change the table: delete a column, rename, sort, remove duplicates, fill empty cells, keep or delete rows (with Undo)
   - see rows that meet a condition: "show rows where units > 20", "revenue between 50 and 100"
   - shares ("percentage of revenue by region"), pie charts, box plots, "top 5 products by revenue", one year against another
   - follow-ups on the last result: "make it a bar chart", "only online", "now compare with store", "by month instead"
   - "explain that in simple words", "who is the best customer"
   A request is taken only when every word in it is accounted for; anything else is left to the rest of the studio.
   Needs core.js, stats.js. chat.js hands over what draws and what opens a table. Sets Plain. */
const Plain = (() => {
  const norm = s => String(s ?? "").normalize("NFKC").toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").replace(/[_\-/]+/g, " ").replace(/[^\p{L}\p{M}\p{N}.<>=%$€£₹ ]+/gu, " ").replace(/([<>=]+)/g, " $1 ").replace(/\.(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  const ok = v => v !== null && v !== undefined && v !== "" && !(typeof v === "number" && Number.isNaN(v));
  const nf = v => v.toLocaleString("en-US"), pl = (n, w) => `${nf(n)} ${w}${n === 1 ? "" : "s"}`;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), cell = s => String(s).replace(/\|/g, "\\|");
  const isYear = c => c.kind === "num" && c.p.yearLike, isNum = c => c.kind === "num" && !isYear(c);
  const measures = t => t.cols.filter(c => isNum(c) && c.p.n && !c.p.idLike && !/(^|[ _])(id|code|zip|phone)$/i.test(c.name));
  const isRate = c => /(price|rate|avg|average|mean|median|pct|percent|ratio|share|score|index|rank|age|temp|per[_ ]|_per|margin|rating|expectancy|mortality|users)/i.test(c.name);
  const adds = c => !isRate(c) && /(revenue|sales|amount|total|units?|qty|quantity|count|cost|spend|spent|profit|income|expense|volume|orders|visits|clicks|views|population|deaths|cases|emissions|production|budget|payment|donation|hours|turnover)/i.test(c.name);
  const RANK = [/revenue|sales|turnover/i, /profit|income|amount|total|spend/i, /value|cost|score|gdp/i];
  const main = t => { const m = measures(t); for (const r of RANK) { const c = m.find(x => r.test(x.name) && !isRate(x)); if (c) return c; } return m.find(adds) || m[0] || null; };
  const cats = t => t.cols.filter(c => (c.kind === "cat" || c.kind === "text") && c.p.n && c.p.unique >= 1 && c.p.unique <= 400);
  const dateCol = t => t.cols.find(c => c.kind === "date" && c.p.n) || t.cols.find(c => isYear(c) && c.p.n) || null;
  const MON = "january february march april may june july august september october november december".split(" ");
  const STAT = [["mean", "average|mean|avg|typical"], ["median", "median"], ["sum", "total|sum|overall"], ["max", "maximum|max|highest|largest"], ["min", "minimum|min|lowest|smallest"]];
  const NAME = { mean: "Average", median: "Median", sum: "Total", max: "Highest", min: "Lowest", count: "Rows" };

  /* "sales" when the table calls it revenue: the one money column, and only when the word names nothing here */
  const WORDS = "sales|turnover|takings|revenue|revenues";
  function synonyms(t, q) {
    const all = " " + t.cols.map(c => norm(c.name + " " + (c.label || ""))).join(" ") + " " + cats(t).slice(0, 12).flatMap(c => (c.p.top || []).map(x => norm(x[0]))).join(" ") + " ";
    const money = measures(t).filter(c => new RegExp(`\\b(${WORDS}|amount)\\b`).test(norm(c.name)) && !isRate(c)); if (money.length !== 1) return { q, used: null };
    let used = null;
    const out = q.replace(new RegExp(`\\b(${WORDS})\\b`, "gi"), (w, _, at) => { const k = w.toLowerCase(); if (all.includes(" " + k + " ") || all.includes(" " + k.replace(/s$/, "") + " ") || /\b(number of|how many|column|called)\s*$/i.test(q.slice(0, at)) || /^\s*(rep|person|team|people|manager|staff)/i.test(q.slice(at + w.length))) return w; used = [k, money[0].name]; return money[0].name; });
    return { q: out, used };
  }

  /* ---------- reading a request: each piece found is taken out; what is left must be ordinary filler ---------- */
  const FILL = new Set("a an the of for in on at to from by and with is are was were be do does did it its this that these those them me my our us we i you your please can could would show give tell list find get see want what whats which how much many just only now then also so ok okay all any each every per across over between vs versus row rows record records entry entries data dataset table file sheet where who whose have has had value values number numbers as chart graph plot draw make made create display visualize visualise using use come comes came goes went go broken down breakdown split group grouped groups result results same again instead about there into out up order orders transaction transactions customer customers people sale purchase purchases item items when during column columns if".split(" "));
  const left = r => r.split(" ").filter(w => w && !FILL.has(w));
  /* country codes such as AND, IN, IS, OR, TO are also ordinary words: they count as values only when typed exactly as in the table */
  const WORDY = new Set("and or in is it to of on at by no not for the an as be do go he me my so up us we are can all any few how new now one out per see top two who yes with from over".split(" "));
  function reader(t, q) {
    const raw = String(q);
    let r = " " + norm(q) + " ";
    const take = re => { const m = re.exec(r); if (!m) return null; r = r.slice(0, m.index) + " " + r.slice(m.index + m[0].length); return m; };
    const alias = c => { const n = norm(c.name), out = [n], one = n.split(" "); if (n.endsWith("y")) out.push(n.slice(0, -1) + "ies"); out.push(n + "s", n + "es", n.replace(/s$/, "")); if (c.label) out.push(norm(c.label)); if (one.length > 1) { const l = one[one.length - 1]; if (l.length > 3 && t.cols.filter(x => norm(x.name).split(" ").includes(l)).length === 1) out.push(l, l + "s"); } return out.filter(x => x.length > 1 || x === n); };
    const names = t.cols.flatMap(c => alias(c).map(a => [a, c])).sort((a, b) => b[0].length - a[0].length);
    /* a column at a place in the text; `pre` and `post` are patterns around it */
    const col = (pre, post, okc) => { for (const [a, c] of names) { if (okc && !okc(c)) continue; const m = take(new RegExp(`(?<= )${pre}${esc(a)}${post}(?= )`)); if (m) return { c, m }; } return null; };
    const vals = cats(t).filter(c => c.p.unique <= 400).flatMap(c => [...new Set(c.v)].filter(ok).map(v => [norm(v), c, v])).filter(x => x[0].length > 1 && !/^\d+$/.test(x[0]) && !(WORDY.has(x[0]) && !new RegExp(`(?<![\\p{L}\\p{N}])${esc(String(x[2]))}(?![\\p{L}\\p{N}])`, "u").test(raw))).sort((a, b) => b[0].length - a[0].length);
    return { take, col, vals, names, get rest() { return r; }, set rest(v) { r = v; } };
  }
  const NUMBER = "[$€£₹]? ?(-?\\d+(?:\\.\\d+)?) ?(k|m|thousand|million|%)?";
  const toNum = (a, u) => +a * ({ k: 1e3, thousand: 1e3, m: 1e6, million: 1e6 }[u] || 1);
  const OPS = [[">=", "(?:>=|> =|at least|or more than|not less than|minimum of)"], ["<=", "(?:<=|< =|at most|not more than|up to|no more than)"], ["!=", "(?:is not|not equal to|! =|< >)"], [">", "(?:is )?(?:>|more than|greater than|bigger than|higher than|above|over|exceeding|exceeds)"], ["<", "(?:is )?(?:<|less than|smaller than|lower than|fewer than|below|under)"], ["=", "(?:=|==|equals|equal to|is)"]];
  function filters(t, R) {
    const out = [];
    for (let k = 0; k < 4; k++) {                                          // conditions on numbers
      const b = R.col("", ` (?:is |are )?(?:between|from) ${NUMBER} (?:and|to) ${NUMBER}`, isNum);
      if (b) { const u = b.m, x = toNum(u[1], u[2] || u[4]), y = toNum(u[3], u[4]); out.push({ c: b.c, op: "between", v: Math.min(x, y), v2: Math.max(x, y) }); continue; }
      let hit = null; for (const [op, re] of OPS) { hit = R.col("", ` ${re} ${NUMBER}`, isNum); if (hit) { out.push({ c: hit.c, op, v: toNum(hit.m[1], hit.m[2]) }); break; } } if (!hit) break;
    }
    const d = dateCol(t);
    if (d) {
      const m = d.kind === "date" && R.take(new RegExp(`(?<= )(?:in |during |for )?(${MON.join("|")}|${MON.map(x => x.slice(0, 3)).filter(x => x !== "may" && x !== "mar").join("|")}) ?((?:19|20)\\d\\d)?(?= )`));
      if (m) { const i = MON.findIndex(x => x.startsWith(m[1].slice(0, 3))); out.push(m[2] ? { c: d, op: "ym", v: `${m[2]}-${String(i + 1).padStart(2, "0")}` } : { c: d, op: "month", v: i + 1 }); }
      const y = R.take(/(?<= )(?:in |during |for )?((?:19|20)\d\d)(?= )/); if (y) out.push({ c: d, op: "year", v: +y[1] });
    }
    for (let k = 0; k < 6; k++) {                                          // named values: "online", "North"
      const hit = R.vals.find(v => R.rest.includes(" " + v[0] + " ")); if (!hit) break;
      const same = R.vals.filter(v => v[0] === hit[0]); const f0 = out.find(f => f.op === "in" && same.some(s => s[1] === f.c)), pick = f0 ? same.find(s => s[1] === f0.c) : same.sort((a, b) => a[1].p.unique - b[1].p.unique)[0];
      const named = R.names.filter(([, c]) => c === pick[1]).map(x => esc(x[0])).join("|"), not = !!R.take(new RegExp(`(?<= )(?:not|except|excluding|without|other than) (?:for )?(?:the )?${esc(hit[0])}(?= )`)) || (R.take(new RegExp(`(?<= )(?:(?:${named}) (?:is|=|==|equals|of) )?${esc(hit[0])}(?= )`)), false);
      const f = out.find(x => x.c === pick[1] && x.op === (not ? "out" : "in")); if (f) f.v.push(pick[2]); else out.push({ c: pick[1], op: not ? "out" : "in", v: [pick[2]] });
    }
    return out;
  }
  function test(f, i) {
    const x = f.c.v[i]; if (!ok(x)) return false;
    switch (f.op) {
      case "between": return x >= f.v && x <= f.v2; case ">": return x > f.v; case "<": return x < f.v; case ">=": return x >= f.v; case "<=": return x <= f.v; case "=": return x === f.v; case "!=": return x !== f.v;
      case "has": return true;
      case "in": return f.v.includes(x); case "out": return !f.v.includes(x);
      case "year": return f.c.kind === "date" ? new Date(x).getUTCFullYear() === f.v : x === f.v; case "month": return new Date(x).getUTCMonth() + 1 === f.v; case "ym": return new Date(x).toISOString().slice(0, 7) === f.v;
    }
    return false;
  }
  const say = f => f.op === "between" ? `${f.c.name} between ${num(f.v)} and ${num(f.v2)}` : f.op === "in" ? `${f.c.name} is ${f.v.join(" or ")}` : f.op === "out" ? `${f.c.name} is not ${f.v.join(" or ")}` : f.op === "has" ? `with ${/^[aeiou]/i.test(f.c.name) ? "an" : "a"} ${f.c.name}` : f.op === "year" ? `in ${f.v}` : f.op === "month" ? `in ${cap(MON[f.v - 1])}` : f.op === "ym" ? `in ${cap(MON[+f.v.slice(5) - 1])} ${f.v.slice(0, 4)}` : `${f.c.name} ${{ ">": "over", "<": "under", ">=": "at least", "<=": "at most", "=": "is", "!=": "is not" }[f.op]} ${num(f.v)}`;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), num = v => sig(v);
  const rows = (t, fs) => { const out = []; for (let i = 0; i < t.n; i++) if (fs.every(f => test(f, i))) out.push(i); return out; };
  const stat = (st, v) => { if (st === "count") return v.length; if (!v.length) return NaN; if (st === "sum") return v.reduce((a, b) => a + b, 0); if (st === "mean") return v.reduce((a, b) => a + b, 0) / v.length; const s = Float64Array.from(v).sort(); return st === "min" ? s[0] : st === "max" ? s[s.length - 1] : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  const bucket = (ms, b) => { const d = new Date(ms), y = d.getUTCFullYear(), m = d.getUTCMonth(); return b === "year" ? `${y}` : b === "quarter" ? `${y} Q${Math.floor(m / 3) + 1}` : b === "day" ? d.toISOString().slice(0, 10) : `${cap(MON[m].slice(0, 3))} ${y}`; };

  /* ---------- an ordinary figure: measure, statistic, group, conditions, chart ---------- */
  const CHART = [["pie", "pie|donut|doughnut"], ["box", "box ?plots?|box and whisker|boxplots?"], ["line", "line"], ["bar", "bars?|column chart|columns chart"], ["table", "as a table|in a table"]];
  function spec(t, q) {
    const R = reader(t, q), s = { m: null, stat: null, g: null, bucket: null, filters: [], n: 0, low: false, share: false, chart: null, count: false };
    for (const [k, re] of CHART) if (R.take(new RegExp(`(?<= )(?:as |in |with )?(?:a |an )?(?:${re})(?: (?:charts?|graphs?|plots?))?(?= )`))) { s.chart = k; break; }
    s.share = !!R.take(/(?<= )(?:as |in )?(?:a |an |the )?(?:percentages?|percent|per cent|shares?|proportions?|%)(?: (?:share|of total|of the total))?(?= )/);
    let m = R.take(/(?<= )(top|bottom|best|worst|first) (\d+)(?= )/) || null; if (m) { s.n = +m[2]; s.low = /bottom|worst/.test(m[1]); }
    else if ((m = R.take(/(?<= )(\d+) (highest|largest|biggest|best|lowest|smallest|worst)(?: selling)?(?= )/))) { s.n = +m[1]; s.low = /lowest|smallest|worst/.test(m[2]); }
    const how = / how many | number of | count of /.test(R.rest); s.filters = filters(t, R);
    if (how) { R.take(/(?<= )(?:how many|number of|count of)(?= )/); s.count = true; }
    m = R.take(/(?<= )(?:by |per |each |every |over |across )?(?:the )?(day|week|month|quarter|year)(?:ly|s)?(?= )/) || R.take(/(?<= )(daily|weekly|monthly|quarterly|yearly|annual)(?= )/) || R.take(/(?<= )over time(?= )/);
    if (m && dateCol(t)) { const d = dateCol(t); if (!t.cols.some(c => norm(c.name) === m[1])) { s.g = d; s.bucket = d.kind === "date" ? ({ daily: "day", monthly: "month", quarterly: "quarter", yearly: "year", annual: "year" }[m[1]] || (m[1] === "week" || m[1] === "weekly" ? "day" : m[1]) || "month") : null; } else R.rest = R.rest + (m[1] ? "by " + m[1] + " " : ""); }
    else if (m && m[1] && t.cols.some(c => norm(c.name) === m[1])) R.rest = R.rest + "by " + m[1] + " ";      // no dates here, but a column really called Month
    for (const [k, re] of STAT) if (R.take(new RegExp(`(?<= )(?:${re})(?= )`))) { s.stat = k; break; }
    if (!s.g) { const g = R.col("(?:by |per |for each |in each |across |each |every |between )(?:the )?(?:different )?", "", c => c.kind !== "num" || isYear(c) || c.p.unique <= 12); if (g) s.g = g.c; }
    const y = R.col("", "", c => isNum(c) && !c.p.idLike); if (y) s.m = y.c;
    if (!s.g) { const g = R.col("", "", c => c.kind === "cat" || c.kind === "text"); if (g) s.g = g.c; }
    if (s.g) { const g2 = R.col("(?:by |per |and |for each |across )?(?:the )?", "", c => c !== s.g && c.kind === "cat"); if (g2) s.g2 = g2.c; }
    s.left = left(R.rest); s.words = R.rest; if (s.m && !s.stat) s.stat = adds(s.m) ? "sum" : "mean"; if (!s.m) s.stat = "count";
    return s;
  }
  const label = s => `${s.share ? "Share of " + (s.m ? s.m.name : "rows") : s.stat === "count" ? "Rows" : `${NAME[s.stat]} ${s.m.name}`}${s.by ? ` by ${s.by.name}` : ""}${s.g ? ` by ${s.bucket || s.g.name}` : ""}`;
  const all = f => f.whole, where = s => s.filters.filter(f => !all(f)).length ? ` (${s.filters.filter(f => !all(f)).map(say).join(", ")})` : "";
  const rowsThat = fs => { const a = fs.filter(f => !/^(year|month|ym)$/.test(f.op)).map(say), b = fs.filter(f => /^(year|month|ym)$/.test(f.op)).map(say); return (a.length ? " where " + a.join(" and ") : "") + (b.length ? " " + b.join(" ") : ""); };

  function groups(t, s) {
    const idx = rows(t, s.filters), g = s.g, m = new Map();
    for (const i of idx) { const k0 = g.v[i]; if (!ok(k0)) continue; const x = s.m ? s.m.v[i] : 1; if (s.m && !ok(x)) continue; const k = g.kind === "date" ? bucket(k0, s.bucket || "month") : String(shown(g, i)); let a = m.get(k); if (!a) m.set(k, a = { k, t: k0, v: [], i: [] }); if (k0 < a.t) a.t = k0; a.v.push(x); a.i.push(i); }
    const time = g.kind === "date" || isYear(g), list = [...m.values()].map(a => ({ label: a.k, value: stat(s.stat, a.v), rows: a.v.length, t: a.t, v: a.v, i: a.i }));
    list.sort((a, b) => time && !s.rank ? a.t - b.t : s.low ? a.value - b.value : b.value - a.value); return { list, idx, time };
  }
  /* works out a figure and draws it; returns the answer */
  function run(t, s, tk, box) {
    const title = label(s) + where(s), next = [];
    if (s.chart === "box") {
      const c = s.g, parts = c ? groups(t, { ...s, stat: "median" }).list.slice(0, 12) : [{ label: s.m.name, v: rows(t, s.filters).map(i => s.m.v[i]).filter(ok) }];
      const five = v => { const a = Float64Array.from(v).sort(), qt = p => { const h = (a.length - 1) * p, l = Math.floor(h); return a[l] + (h - l) * ((a[l + 1] ?? a[l]) - a[l]); }; return { lo: a[0], q1: qt(.25), mid: qt(.5), q3: qt(.75), hi: a[a.length - 1] }; };
      const F = parts.filter(p => p.v.length).map(p => ({ label: p.label, n: p.v.length, ...five(p.v) })); if (!F.length) return null; const name = `Box plot of ${s.m.name}${c ? " by " + c.name : ""}${where(s)}`;
      Charts.box(tk.figure(box, name, "The box holds the middle half of the values and the line inside is the median. Whiskers reach the furthest value within 1.5 box lengths; dots are beyond that."), { groups: F.map((f, i) => ({ ...f, values: parts[i].v })), xLabel: s.m.name, label: name });
      return { text: `**${name}**\n\n| ${c ? cell(c.name) : "Column"} | Lowest | Lower quarter | Median | Upper quarter | Highest |\n|---|--:|--:|--:|--:|--:|\n` + F.map(f => `| ${cell(f.label)} | ${num(f.lo)} | ${num(f.q1)} | ${num(f.mid)} | ${num(f.q3)} | ${num(f.hi)} |`).join("\n"), next: c ? [`Average ${s.m.name} by ${c.name}`, `Is ${s.m.name} different across ${c.name}?`] : [] };
    }
    if (!s.g) {
      const idx = rows(t, s.filters), v = s.m ? idx.map(i => s.m.v[i]).filter(ok) : idx, x = stat(s.stat, v);
      if (!idx.length) return { text: `No rows match: ${s.filters.map(say).join(", ")}.` };
      if (s.share) { const all = stat("sum", s.m ? s.m.v.filter(ok) : [...Array(t.n)].map(() => 1)), part = s.m ? stat("sum", v) : idx.length; return { text: `**${(part / all * 100).toFixed(1)}%** of ${s.m ? s.m.name : "rows"}${where(s)}: ${num(part)} of ${num(all)}.` }; }
      return { text: s.stat === "count" ? `**${nf(idx.length)}** of ${nf(t.n)} rows (${(idx.length / t.n * 100).toFixed(1)}%)${rowsThat(s.filters)}.` : `**${NAME[s.stat]} ${s.m.name}: ${num(x)}**\n\nFrom ${pl(v.length, "row")}${rowsThat(s.filters)}.`, next: s.filters.length ? ["Show those rows"] : next };
    }
    if (s.by) {                                                              // two values side by side along another column
      const sides = [...new Set(s.filters.find(f => f.c === s.by).v)], S1 = sides.map(v => groups(t, { ...s, filters: [...s.filters.filter(f => f.c !== s.by), { c: s.by, op: "in", v: [v] }] })), names = (S1[0].time ? [...new Map(S1.flatMap(x => x.list).sort((a, b) => a.t - b.t).map(x => [x.label, 1])).keys()] : [...new Set(S1.flatMap(x => x.list).map(x => x.label))]).slice(0, 36);
      const at = (k, n) => { const h = S1[k].list.find(x => x.label === n); return h ? h.value : null; }, long = names.length > 8;
      if (S1[0].time && names.length > 6 && s.chart !== "bar") Charts.line(tk.figure(box, title, ""), { series: sides.map((v, k) => ({ name: String(v), pts: S1[k].list.map(x => [s.g.kind === "date" ? Date.UTC(new Date(x.t).getUTCFullYear(), s.bucket === "year" ? 0 : new Date(x.t).getUTCMonth(), s.bucket === "day" ? new Date(x.t).getUTCDate() : 1) : +x.label, x.value]) })), x: s.g.kind === "date" ? "date" : "year", label: title });
      else Charts.bars(tk.figure(box, title, ""), { xLabel: `${s.stat === "count" ? "Rows" : NAME[s.stat] + " " + s.m.name}`, label: s.g.name, sLabel: s.by.name, series: sides.map(String), rows: names.flatMap(n => sides.map((v, k) => ({ label: n, s: String(v), value: at(k, n) ?? 0 }))) });
      return { text: `**${title}**\n\n| ${cell(s.bucket || s.g.name)} | ${sides.map(cell).join(" | ")} |\n|---|${sides.map(() => "--:|").join("")}\n` + names.map(n => `| ${cell(n)} | ${sides.map((_, k) => at(k, n) === null ? "–" : num(at(k, n))).join(" | ")} |`).join("\n") };
    }
    const { list, idx, time } = groups(t, s); if (!list.length) return { text: `No rows match${where(s)}.` };
    const canShare = s.stat === "sum" || s.stat === "count", total = list.reduce((a, r) => a + r.value, 0), shares = (s.share || s.chart === "pie") && canShare && total > 0 && list.every(r => r.value >= 0), pc = v => (v / total * 100).toFixed(1) + "%";
    if (s.share && !shares) return { text: `A percentage split needs an amount that adds up; ${s.m.name} (${NAME[s.stat].toLowerCase()}) does not. Ask for its average or median by ${s.g.name} instead.`, next: [`Average ${s.m.name} by ${s.g.name}`] };
    let show = s.n && !time ? list.slice(0, s.n) : list.slice(0, time ? 400 : 15), note = "";
    let kind = s.chart || (time ? "line" : "bar"), pieRows = null;
    if (kind === "pie") { if (!shares) { kind = "bar"; note = `\n\nA pie chart shows parts of a whole, and ${NAME[s.stat].toLowerCase()} ${s.m.name} is not one, so this is a bar chart.`; } else { const big = [...list].sort((a, b) => b.value - a.value); pieRows = big.length > 8 ? [...big.slice(0, 7), { label: `Other (${big.length - 7})`, value: big.slice(7).reduce((a, r) => a + r.value, 0) }] : big; } }
    if (kind === "line" && !time) { kind = "bar"; note = `\n\n${cap(s.g.name)} has no order in time, so this stays a bar chart.`; }
    const axis = shares && s.share ? `% of ${s.m ? s.m.name : "rows"}` : s.stat === "count" ? "Rows" : `${NAME[s.stat]} ${s.m.name}`, y = r => shares && s.share ? r.value / total * 100 : r.value;
    if (kind === "pie") Charts.pie(tk.figure(box, title, ""), { rows: pieRows.map(r => ({ label: r.label, value: r.value, share: r.value / total })), label: title });
    else if (kind === "line" && show.length > 1) Charts.line(tk.figure(box, title, ""), { series: [{ name: axis, pts: show.map(r => [s.g.kind === "date" ? Date.UTC(new Date(r.t).getUTCFullYear(), s.bucket === "year" ? 0 : new Date(r.t).getUTCMonth(), s.bucket === "day" ? new Date(r.t).getUTCDate() : 1) : +r.label, y(r)]) }], x: s.g.kind === "date" ? "date" : "year", label: title });
    else if (kind !== "table") Charts.bars(tk.figure(box, title, ""), { xLabel: axis, label: s.g.name, rows: show.slice(0, 40).map(r => ({ label: r.label, value: +y(r).toPrecision(12), sub: pl(r.rows, "row") })) });
    const best = show.reduce((a, r) => (s.low ? r.value < a.value : r.value > a.value) ? r : a), head = `${s.low ? "Lowest" : "Highest"}: **${best.label}**, ${shares ? pc(best.value) + ` (${num(best.value)})` : num(best.value)}.`, tab = show.slice(0, 40);
    const text = `**${title}**. ${head}\n\n| ${cell(s.bucket || s.g.name)} | ${s.stat === "count" ? "Rows" : `${NAME[s.stat]} ${cell(s.m.name)}`} |${shares ? " Share |" : ""}\n|---|--:|${shares ? "--:|" : ""}\n` + tab.map(r => `| ${cell(r.label)} | ${num(r.value)} |${shares ? ` ${pc(r.value)} |` : ""}`).join("\n") + (list.length > tab.length ? `\n\n${tab.length} of ${nf(list.length)} shown.` : "") + note;
    return { text, next: [...(shares || !canShare ? [] : ["As percentages"]), ...(kind === "pie" ? ["Make it a bar chart"] : [])] };
  }

  /* ---------- requests ---------- */
  const names = s => String(s).split(/\s*(?:,|&|\band\b)\s*/i).map(x => x.trim().replace(/^["'“`]|["'”`]$/g, "")).filter(Boolean);
  const find = (t, n) => { const k = norm(n).replace(/^the /, "").replace(/ column$/, "").replace(/ /g, ""); return t.cols.find(c => String(c.name).toLowerCase() === String(n).trim().toLowerCase()) || t.cols.find(c => norm(c.name).replace(/ /g, "") === k) || t.cols.find(c => norm(c.name).replace(/ /g, "") === k.replace(/s$/, "")) || null; };
  const table = (t, idx, cols) => ({ columns: (cols || t.cols).map(c => c.name), rows: idx.map(i => (cols || t.cols).map(c => { const v = c.v[i]; return ok(v) ? (c.kind === "date" ? new Date(v) : v) : null; })) });
  const allRows = t => [...Array(t.n).keys()];
  const noCol = (t, n) => ({ kind: "say", text: `There is no column called **${n}**, so nothing was changed. The columns are: ${t.cols.slice(0, 25).map(c => c.name).join(", ")}.` });
  function edit(t, q) {
    let m; const s = q.trim().replace(/[?.!]+$/, "").replace(/^(?:please|can you|could you|now|ok|and)\s+/i, "").replace(/\s+please$/i, "");
    if (/^(?:remove|delete|drop|clear)\s+(?:all\s+)?(?:the\s+)?(?:exact\s+)?duplicate(?:s|d)?(?:\s+(?:rows?|records?|entries))?$|^de-?dup(?:e|licate)?(?: (?:the |this )?(?:table|data|rows))?$/i.test(s)) {
      const seen = new Set(), keep = []; for (let i = 0; i < t.n; i++) { const k = t.cols.map(c => shown(c, i)).join("\u0001"); if (!seen.has(k)) { seen.add(k); keep.push(i); } } const n = t.n - keep.length;
      return n ? { kind: "edit", table: table(t, keep), text: `Removed **${pl(n, "duplicate row")}**. ${pl(keep.length, "row")} left.` } : { kind: "say", text: "There are no duplicate rows: every row is different, so nothing was removed." };
    }
    m = /^(?:remove|delete|drop|clear)\s+(?:the\s+|all\s+)?(?:rows?|records?)\s+(?:with|that have|which have|having)\s+(?:missing|empty|blank|no)\s*(?:values?|cells?|data)?(?:\s*(?:in|for)?\s*(?:the\s+)?(?:column\s+)?(.+?))?$/i.exec(s);
    if (m) { const c = m[1] ? find(t, m[1]) : null; if (m[1] && !c) return noCol(t, m[1]); const cs = c ? [c] : t.cols, keep = allRows(t).filter(i => cs.every(x => ok(x.v[i]))), n = t.n - keep.length; return n && keep.length ? { kind: "edit", table: table(t, keep), text: `Removed **${pl(n, "row")}** with an empty ${c ? c.name : "cell"}. ${pl(keep.length, "row")} left.` } : { kind: "say", text: keep.length ? `No rows have an empty ${c ? c.name : "cell"}, so nothing was removed.` : "Every row has an empty cell, so that would remove the whole table. Name one column instead." }; }
    m = /^(keep|delete|remove|drop)\s+(?:only\s+)?(?:the\s+|all\s+)?(?:rows?|records?)\s+(?:where|with|when|if|whose|that have|for|from|in)\s+(.+)$/i.exec(s) || /^(filter)\s+(?:the\s+)?(?:table|data|rows?|to|for)\s*(?:to|for|by|where)?\s+(.+)$/i.exec(s);
    if (m) { const R = reader(t, m[2]), f = filters(t, R); if (f.length && !left(R.rest).length) { const hit = rows(t, f), keepIt = /keep|filter/i.test(m[1]), H = new Set(hit), keep = keepIt ? hit : allRows(t).filter(i => !H.has(i)); if (!hit.length) return { kind: "say", text: `No rows match ${f.map(say).join(", ")}, so nothing was changed.` }; if (!keep.length) return { kind: "say", text: "That would remove every row, so nothing was changed." }; return { kind: "edit", table: table(t, keep), text: `${keepIt ? "Kept" : "Deleted"} the **${pl(hit.length, "row")}** where ${f.map(say).join(", ")}. The table now has ${pl(keep.length, "row")}.` }; } }
    m = /^(?:remove|delete|drop|get rid of)\s+(?:the\s+)?(?:(columns?|variables?|fields?)\s+)?(?:called\s+|named\s+)?(.+?)(\s+columns?|\s+variables?)?$/i.exec(s);
    if (m) { const said = m[1] || m[3], list = names(m[2]), cs = list.map(n => find(t, n)); if (said || cs.every(Boolean)) { const bad = cs.findIndex(c => !c); if (bad >= 0) return noCol(t, list[bad]); const rest = t.cols.filter(c => !cs.includes(c)); if (!rest.length) return { kind: "say", text: "That would remove every column, so nothing was changed." }; return { kind: "edit", table: table(t, allRows(t), rest), text: `Deleted ${cs.map(c => `**${c.name}**`).join(" and ")}. ${pl(rest.length, "column")} left.` }; } }
    m = /^(?:rename|change the name of|call)\s+(?:the\s+)?(?:column\s+|variable\s+)?(.+?)\s+(?:to|as|into|=>|->)\s+["'“`]?(.+?)["'”`]?$/i.exec(s);
    if (m) { const c = find(t, m[1].replace(/\s+column$/i, "")); if (!c) return noCol(t, m[1]); const to = m[2].trim().slice(0, 60); if (t.cols.some(x => x !== c && x.name.toLowerCase() === to.toLowerCase())) return { kind: "say", text: `There is already a column called **${to}**, so ${c.name} was not renamed.` }; const tb = table(t, allRows(t)); tb.columns[t.cols.indexOf(c)] = to; return { kind: "edit", table: tb, text: `Renamed **${c.name}** to **${to}**.` }; }
    m = /^(?:sort|order|arrange)\s+(?:(?:the\s+|this\s+|my\s+)?(?:table|data|rows|it|them|everything)\s+)?(?:by|on)\s+(.+?)(?:\s*,?\s*(?:in\s+|from\s+)?(?:the\s+)?(descending|desc|ascending|asc|high(?:est)?(?: to low(?:est)?| first)|low(?:est)?(?: to high(?:est)?| first)|largest first|smallest first|newest first|oldest first|a to z|z to a|a-z|z-a)(?:\s+order)?)?$/i.exec(s);
    if (m) { const c = find(t, m[1]); if (!c) return noCol(t, m[1]); const down = /^(desc|high|largest|newest|z)/i.test(m[2] || ""), idx = allRows(t).sort((a, b) => { const x = c.v[a], y = c.v[b]; if (!ok(x)) return ok(y) ? 1 : 0; if (!ok(y)) return -1; const r = typeof x === "string" ? x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" }) : x - y; return down ? -r : r; }); const f = c.v[idx[0]]; return { kind: "edit", table: table(t, idx), text: `Sorted the table by **${c.name}**, ${down ? (c.kind === "num" ? "highest first" : c.kind === "date" ? "newest first" : "Z to A") : c.kind === "num" ? "lowest first" : c.kind === "date" ? "oldest first" : "A to Z"}. The first row has ${c.kind === "num" ? num(f) : shown(c, idx[0])}. See it under **Rows**.` }; }
    /* every empty cell at once, with no value named: the middle number, or the most common label; dates are left empty */
    if (/^(?:fill|impute|handle|fix)\s+(?:in\s+)?(?:up\s+)?(?:the\s+|all\s+|all the\s+|any\s+)?(?:missing|empty|blank|null)\s*(?:values?|cells?|data|entries)?(?:\s+(?:in|of|for)\s+(?:the\s+|this\s+|my\s+|all\s+)*(?:data(?:set)?|table|file|columns?))?$/i.test(s)) {
      const gaps = t.cols.filter(c => c.missing); if (!gaps.length) return { kind: "say", text: "There are no empty cells, so there is nothing to fill." };
      const tb = table(t, allRows(t)), did = [], skipped = [];
      for (const c of gaps) { const j = t.cols.indexOf(c), xs = c.v.filter(ok); if (c.kind === "date" || !xs.length || c.p.idLike || c.kind === "num" && c.p.yearLike) { skipped.push(c.name); continue; } const v = c.kind === "num" ? stat("median", [...xs]) : c.p.top && c.p.top[0] ? c.p.top[0][0] : null; if (v === null) { skipped.push(c.name); continue; } tb.rows.forEach(r => { if (r[j] === null) r[j] = v; }); did.push(`${c.name}: ${pl(c.missing, "cell")} with ${c.kind === "num" ? `the median, ${num(v)}` : `the most common value, ${v}`}`); }
      if (!did.length) return { kind: "say", text: `The empty cells are in ${skipped.join(", ")} (dates, years or IDs), where a made-up value would mislead, so nothing was changed.` };
      return { kind: "edit", table: tb, text: `Filled the empty cells.\n\n${did.map(x => "- " + x).join("\n")}${skipped.length ? `\n\nLeft empty: ${skipped.join(", ")} (dates, years or IDs).` : ""}\n\nFilled values are estimates; they make the data look less varied than it is.` };
    }
    m = /^(?:fill|replace|impute)\s+(?:in\s+)?(?:the\s+|all\s+)?(?:missing|empty|blank)(?:\s+(?:values?|cells?|entries))?(?:\s*(?:in|of|for)\s+|\s+)(?:the\s+)?(?:column\s+)?(.+?)(?:\s+(?:values?|cells?))?(?:\s+(?:with|by|as|to|using)\s+(?:the\s+)?["'“`]?(.+?)["'”`]?)?$/i.exec(s);
    if (m) {
      const c = find(t, m[1]); if (!c) return noCol(t, m[1]); if (!c.missing) return { kind: "say", text: `**${c.name}** has no empty cells, so there is nothing to fill.` };
      const top = c.p.top && c.p.top[0] ? c.p.top[0][0] : null, how = c.kind === "num" ? [`Fill missing ${c.name} with the median`, `Fill missing ${c.name} with 0`] : [`Fill missing ${c.name} with Unknown`, ...(top ? [`Fill missing ${c.name} with ${top}`] : [])];
      if (!m[2]) return { kind: "say", text: `**${pl(c.missing, "cell")}** in ${c.name} ${c.missing === 1 ? "is" : "are"} empty. What should go in?`, next: how };
      let v = m[2].trim(), was = v; const st = /^(?:its |column )?(mean|average|median|minimum|maximum|most common(?: value)?|mode)$/i.exec(v);
      if (st) { const xs = c.v.filter(ok), k = st[1].toLowerCase(); if (/mode|common/.test(k)) v = top ?? stat("median", xs); else if (c.kind !== "num") return { kind: "say", text: `${c.name} holds text, so it has no ${k}. Nothing was changed.`, next: how }; else v = stat({ average: "mean", minimum: "min", maximum: "max" }[k] || k, [...xs]); was = `the ${k}, ${typeof v === "number" ? num(v) : v}`; }
      else if (c.kind === "num") { v = Number(v.replace(/,/g, "")); if (Number.isNaN(v)) return { kind: "say", text: `${c.name} holds numbers, so it can't be filled with “${m[2]}”. Nothing was changed.`, next: how }; } else if (c.kind === "date") { const d = Date.parse(v); if (Number.isNaN(d)) return { kind: "say", text: `${c.name} holds dates, so it can't be filled with “${m[2]}”. Nothing was changed.` }; v = new Date(d); }
      const tb = table(t, allRows(t)), j = t.cols.indexOf(c); tb.rows.forEach(r => { if (r[j] === null) r[j] = v; }); return { kind: "edit", table: tb, text: `Filled **${pl(c.missing, "empty cell")}** in ${c.name} with ${was}.` };
    }
    m = /^(?:replace|change)\s+["'“`]?(.+?)["'”`]?\s+(?:with|to|by)\s+["'“`]?(.+?)["'”`]?\s+in\s+(?:the\s+)?(?:column\s+)?(.+)$/i.exec(s);
    if (m) { const c = find(t, m[3]); if (!c) return noCol(t, m[3]); const j = t.cols.indexOf(c), tb = table(t, allRows(t)); let n = 0; const from = m[1].toLowerCase(); tb.rows.forEach(r => { if (r[j] !== null && String(r[j]).toLowerCase() === from) { r[j] = c.kind === "num" && !Number.isNaN(+m[2]) ? +m[2] : m[2]; n++; } }); return n ? { kind: "edit", table: tb, text: `Changed **${pl(n, "cell")}** in ${c.name} from ${m[1]} to ${m[2]}.` } : { kind: "say", text: `No cell in ${c.name} is exactly “${m[1]}”, so nothing was changed.` }; }
    return null;
  }

  const SIMPLE = /^(?:can you |could you |please )?(?:explain|say|put|describe|tell me|rephrase|simplify)\s*(?:that|this|it|the (?:result|answer))?\s*(?:again )?(?:in|to me in|with|using)?\s*(?:more )?(?:simple|simpler|simply|plainly|plain|easy|easier|layman'?s?|basic|everyday)?\s*(?:words?|terms?|english|language|way)?\??$|^(?:eli5|in (?:simple|plain) (?:words|english|terms))\??$/i;
  const LIKE = /^(?:please |can you |could you )*(?:explain|tell me|say|describe|put|give me)\b.{0,40}\b(?:like|as if|as though) (?:i(?:'m| am|’m| were)|to) (?:a |an )?(?:\d+|five|ten|beginner|child|kid|student|layman|lay ?person|non-?expert|new to (?:this|statistics)|total beginner|complete beginner)\b|^(?:please )?(?:explain|say|put) (?:this|that|it|the (?:result|answer|model|regression)s?) (?:for|to) (?:a |an )?(?:beginner|child|layman|lay ?person|non-?expert)\b|\bi(?:'m| am|’m) (?:a )?(?:complete |total )?beginner\b/i;
  const aboutLast = q => (SIMPLE.test(q.trim()) || LIKE.test(q.trim())) && !/^(?:describe|tell me)\s*(?:this|it)?\??$/i.test(q.trim());
  /* what to do with a question: null when it is not one of these */
  function plan(t, q, last, answer) {
    if (!t || !t.n || /^\s*(?:sql\s*:|select\b|with\b)|[;{}]/i.test(q) || q.length > 220) return null;
    if (/^\s*undo(?: that| it)?[.!]?\s*$/i.test(q)) return { kind: "undo" };
    const e = edit(t, q); if (e) return e;
    const l = " " + norm(q) + " ";
    if (aboutLast(q)) return { kind: "simple" };
    let m = /^(?:(?:who|which|what)(?: is| are| was| were|'s)? )?(?:the |our |my )?(?:best|top|biggest|most valuable|most important)(?: selling)? ([a-z ]+?)\??$/i.exec(q.trim());
    if (m) return bestOf(t, m[1].trim().toLowerCase());
    const alive = last && last.t === t.cols.map(c => c.name).join("|") ? revive(t, last) : null;
    if (/^\s*(?:show|list|see)(?: me)? (?:those|these|the matching) rows\??\s*$/i.test(q) && alive && alive.filters.length) return { kind: "rows", filters: alive.filters };
    if (alive) { const f = follow(t, q, alive); if (f) return { kind: "figure", spec: f }; }
    if (/\b(why|predict|forecast|regress\w*|correlat\w*|test|significant\w*|difference|different|relationship|explain|trends?|chang(?:e|ed|es|ing)|increas\w*|decreas\w*|grow\w*|grew|rose|ris(?:e|en|ing)|fell|fall(?:en|ing)?|declin\w*|outlier\w*|unusual|missing|empty|histogram|scatter|distribution|affect\w*|impact|recommend|should)\b/i.test(q)) return null;
    m = /^(?:has|have|is|are|did|does|do) (?:the |our |my )?(.+?) (?:been )?(?:increas\w*|decreas\w*|grow\w*|grew|gone up|gone down|going up|going down|go up|go down|ris(?:e|en|ing)|fall(?:en|ing)?|improv\w*|declin\w*)\??$/i.exec(q.trim());
    if (m && dateCol(t)) { const s = spec(t, m[1]); if (s.m && !s.g && !s.left.length) { s.g = dateCol(t); s.bucket = s.g.kind === "date" ? "month" : null; return { kind: "figure", spec: s, trend: true }; } }
    const yr = /^(?:compare )?(.*?)\b((?:19|20)\d\d) (?:vs\.?|versus|against|compared (?:to|with)|and|to|with|over) ((?:19|20)\d\d)(.*)$/i.exec(q.trim().replace(/\?$/, ""));
    if (yr && dateCol(t) && /\b(vs|versus|against|compare|compared)\b/i.test(q)) { const s = spec(t, `${yr[1]} ${yr[4]}`); s.left = s.left.filter(w => !/^compared?$/.test(w)); if (s.m && !s.left.length && !s.g) return { kind: "years", spec: s, a: +yr[2], b: +yr[3] }; }
    /* "which month had the highest revenue", "which product sold the most units" */
    m = /^(?:which|what|in which|in what) (.+?) (?:had|has|have|did|does|do|made|makes|make|sold|sells|sell|brought|brings|earned|earns|got|gets|with|saw|shows?|showed|is|was) (?:in |we |have |bring in |make |sell |get )*(?:the )?(highest|most|largest|biggest|best|lowest|least|smallest|fewest|worst)\b(.*)$/i.exec(q.trim().replace(/\?$/, ""));
    if (m) { const low = /lowest|least|smallest|fewest|worst/i.test(m[2]), s = spec(t, `${m[3]} by ${m[1]}`); if (s.m && s.g && !s.left.length) { s.low = low; return { kind: "figure", spec: { ...s, chart: "bar", rank: true } }; } }
    /* "orders over 100": the main amount is meant */
    m = /^(?:show (?:me )?|list |find )?(?:the |all )?(?:orders?|rows?|sales|transactions|purchases|invoices) ((?:over|above|under|below|more than|less than|at least|at most|between|greater than) .+)$/i.exec(q.trim()); if (m && main(t)) { const R = reader(t, `${main(t).name} ${m[1]}`), f = filters(t, R); if (f.length && !left(R.rest).length) return { kind: "rows", filters: f }; }
    const one = /^(?:describe|summari[sz]e|tell me about|what is in|profile)\s+(?:the\s+)?(?:column\s+)?(.+?)(?:\s+column)?\??$/i.exec(q.trim()), oc = one && find(t, one[1]);
    if (oc) { const c = oc, p = c.p; return { kind: "say", text: !p.n ? `**${c.name}** is empty.` : c.kind === "num" ? `**${c.name}**\n\n| Lowest | Lower quarter | Median | Average | Upper quarter | Highest |\n|--:|--:|--:|--:|--:|--:|\n| ${[p.min, p.q1, p.median, p.mean, p.q3, p.max].map(num).join(" | ")} |\n\n${pl(p.n, "value")}${c.missing ? `, ${nf(c.missing)} empty` : ", none empty"}.` : c.kind === "date" ? `**${c.name}** runs from ${dateText(p.min)} to ${dateText(p.max)}: ${pl(p.unique, "different date")}${c.missing ? `, ${nf(c.missing)} empty` : ""}.` : `**${c.name}** has ${pl(p.unique, "different value")}${c.missing ? ` and ${pl(c.missing, "empty cell")}` : ""}.\n\n| ${cell(c.name)} | Rows |\n|---|--:|\n` + p.top.slice(0, 10).map(([k, n]) => `| ${cell(k)} | ${nf(n)} |`).join("\n"), next: c.kind === "num" ? [`Histogram of ${c.name}`] : [] }; }
    const s = spec(t, q); if (s.left.length) return null;
    if (s.n && s.g && !s.m && !s.filters.length && !/ (rows?|orders?|common|frequent) /.test(l) && main(t)) { s.m = main(t); s.stat = adds(s.m) ? "sum" : "mean"; }
    if (s.count && !s.filters.length) return null;
    { const f = s.g && s.filters.find(x => x.op === "in" && x.c === s.g && x.v.length === 1); if (f) s.g = null; }            // "share of yes in flag": one group is the condition, not a split
    { const f = s.g && !s.g2 && (s.g.kind === "date" || isYear(s.g)) && s.filters.find(x => x.op === "in" && x.c !== s.g && x.v.length > 1 && x.v.length <= 6); if (f && !s.share && !s.n && s.m) { s.by = f.c; return { kind: "figure", spec: s }; } }   // several named values over time: one line each
    if (s.g2) { const time = s.g.kind === "date" || isYear(s.g); if (time && s.g2.p.unique <= 6 && !s.share && !s.n && !s.filters.some(f => f.c === s.g2)) { s.by = s.g2; s.filters.push({ c: s.g2, op: "in", v: s.g2.p.top.map(x => x[0]), whole: true }); return { kind: "figure", spec: s }; } return null; }
    const numeric = s.filters.some(f => ["between", ">", "<", ">=", "<=", "=", "!="].includes(f.op));
    /* "show rows where units > 20", "revenue between 50 and 100": the rows themselves */
    if (s.filters.length && !s.m && !s.g && !s.share && !s.count && !s.n && !s.chart && (/ (rows?|records?|orders|entries|transactions) /.test(l) || (numeric && !/ (how much|total|average|sum) /.test(l)))) return { kind: "rows", filters: s.filters };
    if (s.chart === "box") return s.m ? { kind: "figure", spec: s } : null;
    if (s.count && s.m && !s.filters.length) return null;
    if (s.share && !s.g && !s.filters.length) return null;
    if (s.chart === "pie" && !s.g) return null;
    if (s.share && !s.m && s.g && !/ (rows?|orders?|records?|customers?|each|by|split|breakdown) /.test(l) && !s.chart) return null;
    if (s.share || s.chart === "pie" || (s.n && s.g && s.m) || (s.count && s.filters.length) || (s.filters.length && s.m && !(s.n && !s.g)) || (numeric && s.g)) return { kind: "figure", spec: s };
    return null;
  }
  /* what a question answered elsewhere was about, so a follow-up has something to follow */
  function remember(t, q) {
    const why = /\b(why|how come)\b/i.test(q); let s = null; try { s = spec(t, q.replace(/\b(why|how come|did|does|drop(?:ped)?|fall|fell|rise|rose|increased?|decreased?|go up|go down|highest|lowest|most|best|worst|biggest|largest|had|different|difference|forecast|predict)\b/gi, " ")); } catch (e) { return null; }
    if (!s || s.left.length || (!s.m && !s.g)) return null;
    if (why && s.m && !s.g && dateCol(t)) { s.filters = s.filters.filter(f => f.c !== dateCol(t)); s.g = dateCol(t); s.bucket = s.g.kind === "date" ? "month" : null; }
    if (/\bbetween\b.*\band\b/i.test(q) && s.m && !s.g) { const f = s.filters.find(x => x.op === "in" && x.v.length > 1); if (f) s.g = f.c; }
    return s.g || s.filters.length ? keep(t, s) : null;
  }
  const keep = (t, s) => ({ t: t.cols.map(c => c.name).join("|"), m: s.m && s.m.name, stat: s.stat, g: s.g && s.g.name, by: s.by && s.by.name, bucket: s.bucket, filters: s.filters.map(f => ({ ...f, c: f.c.name })), n: s.n, low: s.low, share: s.share, chart: s.chart });
  const revive = (t, s) => { const c = n => n ? t.cols.find(x => x.name === n) : null; return { ...s, m: c(s.m), g: c(s.g), by: c(s.by), filters: s.filters.map(f => ({ ...f, c: c(f.c) })) }; };
  function follow(t, q, old) {
    const words = norm(q).split(" "); if (words.length > 12) return null;
    const s = spec(t, q.replace(/\b(what about|how about|and|now|instead|rather|change|switch|turn|convert|compared?|against|the same)\b/gi, " ")); if (s.left.filter(w => !/^(i|only|just)$/.test(w)).length) return null;
    const lead = /^(?:and |now |ok |but |then )*(?:only|just|what about|how about|same|make it|make that|turn it|turn that|show it|show that|show this|draw it|plot it|change it|as |in a |by |per |now|compare|instead|for |with|without|excluding|except|top |bottom )/i.test(q.trim()) || /\binstead\??$/i.test(q) || /^(?:and )?[\w ]+ only\??$/i.test(q.trim());
    if (!lead) return null;
    const cmp = /\bcompare\w*\b|\bagainst\b|\bvs\.?\b|\bversus\b/i.test(q), n = { ...old, n: 0, by: null };
    if (s.g2 || (s.m && s.g && !cmp) || (s.n && s.g) || (cmp && s.filters.some(f => f.op === "in" && f.v.length > 1))) return null;                                       // a whole question of its own
    const statOnly = n.m && STAT.some(x => new RegExp(`\\b(${x[1]})\\b`, "i").test(q));                      // "and the average instead": the same figure, another statistic
    if (!s.m && !s.g && !s.filters.length && !s.chart && !s.share && !s.n && !statOnly) return null;
    if (s.m) { n.m = s.m; n.stat = s.stat; } else if (new RegExp(`\\b(${STAT.map(x => x[1]).join("|")})\\b`, "i").test(q) && n.m) { const k = STAT.find(x => new RegExp(`\\b(${x[1]})\\b`, "i").test(q)); n.stat = k[0]; }
    if (s.g) { n.g = s.g; n.bucket = s.bucket; if (n.chart === "line" && s.g.kind !== "date") n.chart = null; }
    if (s.chart) n.chart = s.chart; if (s.share) n.share = true; else if (s.chart && s.chart !== "pie") n.share = old.share; if (s.n) { n.n = s.n; n.low = s.low; }
    for (const f of s.filters) {
      const had = n.filters.find(x => x.c === f.c && x.op === "in");
      if (cmp && f.op === "in") { const both = [...new Set([...(had ? had.v : []), ...f.v])]; n.filters = [...n.filters.filter(x => x.c !== f.c), { c: f.c, op: "in", v: both }]; if (both.length > 1) { if (!n.g || n.g === f.c) { n.g = f.c; n.bucket = null; if (n.chart === "line") n.chart = null; } else n.by = f.c; } else return null; }
      else n.filters = [...n.filters.filter(x => x.c !== f.c), f];
    }
    { const f = n.g && n.filters.find(x => x.c === n.g && x.op === "in" && x.v.length === 1); if (f && !s.g) { n.g = null; n.chart = null; n.share = false; } }
    if (!n.m && !n.g && !n.filters.length) return null; if (n.share && n.stat !== "sum" && n.stat !== "count" && n.m && adds(n.m)) n.stat = "sum";
    return n;
  }
  function bestOf(t, noun) {
    const y = main(t); if (!y) return null; const c = find(t, noun) || t.cols.find(x => x.kind !== "num" && norm(x.name).split(" ").includes(noun.replace(/s$/, "")) && !/type|segment|class|group|kind|status/.test(norm(x.name)));
    const s = c && (c.kind === "cat" || c.kind === "text") ? { m: y, stat: adds(y) ? "sum" : "mean", g: c, bucket: null, filters: [], n: 10, low: false, share: false, chart: null } : null; if (s) return { kind: "figure", spec: s };
    const near = t.cols.find(x => x.kind === "cat" && norm(x.name).split(" ").includes(noun.replace(/s$/, ""))); if (!near) return null;
    return { kind: "figure", spec: { m: y, stat: adds(y) ? "sum" : "mean", g: near, bucket: null, filters: [], n: 0, low: false, share: false, chart: null }, lead: `This file does not name individual ${noun.replace(/s?$/, "s")}, so no single one can be picked. It does have **${near.name}**:\n\n` };
  }
  function years(t, s, a, b, tk, box) {
    const d = dateCol(t), base = rows(t, s.filters), of = y => base.filter(i => ok(d.v[i]) && (d.kind === "date" ? new Date(d.v[i]).getUTCFullYear() : d.v[i]) === y), val = idx => stat(s.stat, idx.map(i => s.m.v[i]).filter(ok));
    const A = of(a), B = of(b); if (!A.length || !B.length) return { text: `The table has no rows for ${!A.length ? a : b}, so the two years can't be compared.` };
    const [e, l] = a < b ? [A, B] : [B, A], ey = Math.min(a, b), ly = Math.max(a, b), ch = (x, y) => `${y >= x ? "up" : "down"} ${Math.abs((y - x) / Math.abs(x) * 100).toFixed(1)}%`, x = val(e), y = val(l);
    let text = `**${NAME[s.stat]} ${s.m.name}: ${ey} ${num(x)}, ${ly} ${num(y)}** (${ch(x, y)})${where(s)}.`;
    if (d.kind === "date" && s.stat === "sum") { const mo = idx => new Set(idx.map(i => new Date(d.v[i]).getUTCMonth())), me = mo(e), ml = mo(l), both = [...me].filter(k => ml.has(k)); if (both.length && (me.size !== both.length || ml.size !== both.length)) { const cut = idx => idx.filter(i => both.includes(new Date(d.v[i]).getUTCMonth())), p = val(cut(e)), r = val(cut(l)), lo = Math.min(...both), hi = Math.max(...both); text += `\n\nThe years do not cover the same months. For ${hi - lo + 1 === both.length ? `${cap(MON[lo])} to ${cap(MON[hi])}` : `the ${both.length} months both have`}: ${ey} ${num(p)}, ${ly} ${num(r)} (${ch(p, r)}).`; } }
    Charts.bars(tk.figure(box, `${NAME[s.stat]} ${s.m.name}, ${ey} and ${ly}`, ""), { xLabel: `${NAME[s.stat]} ${s.m.name}`, label: "Year", rows: [[ey, x], [ly, y]].map(r => ({ label: String(r[0]), value: r[1] })) });
    return { text, next: [`${s.m.name} by month`] };
  }
  /* the last answer again, without the statistics */
  function simple(answer, t, last) {
    const sp = last && t && last.t === t.cols.map(c => c.name).join("|") ? revive(t, last) : null;
    if (sp && sp.g && !sp.by) { const { list, time } = groups(t, sp); if (list.length > 1) { const o = [...list].sort((a, b) => b.value - a.value), hi = o[0], lo = o[o.length - 1], what = sp.stat === "count" ? "rows" : sp.m.name, x = lo.value > 0 ? hi.value / lo.value : 0, tot = list.reduce((a, r) => a + r.value, 0), addsUp = sp.stat === "sum" || sp.stat === "count";
      const S = [`${sp.stat === "mean" ? `A typical row in **${hi.label}** has the highest ${what}` : `**${hi.label}** has the most ${what}`}: ${num(hi.value)}.`, `**${lo.label}** has the least: ${num(lo.value)}.`]; if (x >= 1.05) S.push(`So ${hi.label} is ${x >= 2 ? `${+x.toFixed(1)} times` : `${Math.round((x - 1) * 100)}% higher than`} ${lo.label}.`); else S.push("The groups are almost the same."); if (addsUp && !time && tot) S.push(`${hi.label} alone is ${Math.round(hi.value / tot * 100)}% of everything.`); if (time) S.push(`It started at ${num(list[0].value)} in ${list[0].label} and ended at ${num(list[list.length - 1].value)} in ${list[list.length - 1].label}.`); return S.map(x => "- " + x).join("\n"); } }
    let a = String(answer || "").replace(/^Q:.*\n/, "").replace(/^A:\s*/, "").replace(/_Read as[^_]*_/g, ""); if (!a.trim()) return null;
    a = a.replace(/\|[^\n]*\|/g, " ").replace(/_Test details:_[^\n]*$/i, "").replace(/\(95% CI[^)]*?p\s*(<|=)?\s*([\d.]+)\)/gi, (_, o, p) => (o === "<" || +p < 0.05 ? "(this is very unlikely to be chance)" : "(this could easily be chance)"));
    a = a.replace(/\s*\((?:95% CI|p\s*[=<]|n\s*=|t\s*=)[^)]*\)/gi, "").replace(/,?\s*95% (?:CI|range)[^,.;]*?(?:to)\s*-?[\d.,]*\d/gi, "").replace(/,?\s*\bp\s*(?:<|=)\s*0?\.?\d+/gi, "");
    const S = a.split(/(?<=[.!?])\s+(?=[A-Z*\-•])|\s+-\s+(?=[A-Zc*])/).filter(x => !/R²|Standard errors|Holding the other|^\W*Linear regression|\b(Welch|Mann|ANOVA|Kruskal|Cohen|Spearman|Pearson|rank correlation|HC\d|OLS|adjusted R|F\s*=|VIF|robust standard|normality|η|Kendall)\b/i.test(x)).map(x => x.trim()).filter(x => /\p{L}{3}/u.test(x));
    return S.length ? S.slice(0, 5).map(x => `- ${x.replace(/^[-•]\s*/, "")}`).join("\n") : null;
  }
  const short = q => /^(?:and |now |ok |but |then )*(?:only|just|what about|how about|same|make|turn|show it|draw it|plot it|change|as |in a |by |per |compare|instead|with|without)\b/i.test(q.trim());
  return { groups, edit, short, plan, run, revive, rows, say, remember, keep, years, simple, synonyms, table, main, aboutLast, spec, norm, num };
})();
