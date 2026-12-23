/* Does a question about a table need several steps (a ratio of filtered figures, growth by group, a ranking inside a subset)?
   The built-in reader works out one figure at a time, and would answer a simpler question than the one asked. Such a
   question goes to the cloud AI first, which can write SQL or Python (chat.js). MultiStep.score(table, question) adds up
   what the question asks for; 3 or more is several steps. */
const MultiStep = (() => {
  const norm = s => " " + String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}%.]+/gu, " ").replace(/\.(?=\s|$)/g, " ").replace(/\s+/g, " ").trim() + " ";
  const has = (q, w) => w.length > 1 && (q.includes(` ${w} `) || q.includes(` ${w}s `) || q.includes(` ${w}es `));
  function parts(t, question) {
    const raw = String(question || ""), q = norm(raw), names = t.cols.map(c => norm(c.name).trim()), out = [];
    if (raw.length > 400 || /^\s*(sql\s*:|select\b|with\s+\w+\s+as\b)/i.test(raw)) return out;
    const noNames = names.filter(n => n.length > 2).sort((a, b) => b.length - a.length).reduce((s, n) => s.split(` ${n} `).join(" _ "), q);   // "growth rate" as a column is not a request for one
    if (/ (which|most|least|highest|lowest|best|worst|top|biggest|largest|smallest|fastest|slowest|greatest|strongest|widest) /.test(q)) out.push("rank");
    if (/ (percent|percentage|%|share|shares|proportion|fraction|ratio|rate|rates) | \d+% /.test(noNames)) out.push("ratio");
    if (/ (rate|ratio) .*(of its|of their|as a (percent|share)|per )| (which|highest|lowest) .*( rate | proportion | share )/.test(noNames)) out.push("ratio by group");
    if (/ (top|bottom|richest|largest|smallest) \d+ ?(percent|%) /.test(q)) out.push("quantile");
    if (/ (average|mean|median|total|typical) .* per /.test(noNames)) out.push("figure per unit");
    const years = new Set(q.match(/ (19|20)\d\d(?= )/g) || []);
    if (years.size > 1 || / (year over year|month over month|previous (day|week|month|quarter|year)|(day|week|month|quarter|year) before|than (in )?the (one|month|year|quarter|week) before|consecutive|in a row|running|cumulative|rolling) /.test(q)) out.push("over time");
    if (/ (grew|grow|growth|increased|rose|rise|fell|fall|dropped|drop|declined|decline|changed|gained|lost|improved) /.test(noNames) && / (which|how many|by how much|by what) /.test(q)) out.push("change by group");
    let conditions = years.size === 1 ? 1 : 0;
    for (const c of t.cols) {
      if ((c.kind !== "cat" && c.kind !== "bool" && c.kind !== "text") || !c.p || c.p.unique > 60) continue;
      const vals = new Set(); for (let i = 0; i < t.n && vals.size < 61; i++) if (c.v[i] !== null && c.v[i] !== undefined) vals.add(norm(c.v[i]).trim());
      for (const v of vals) if (!/^(yes|no|true|false|\d+)$/.test(v) && has(q, v)) conditions++;
    }
    if (/ (at least|at most|more than|less than|fewer than|over|under|above|below|between|exceeding) \$?\d/.test(q)) conditions++;
    if (/ (not|never|without|excluding|except|who did not|didn t) /.test(q)) conditions++;
    if (/ (within|among|for .{2,40} only|only for) /.test(q)) conditions++;
    for (let i = 0; i < Math.min(3, conditions); i++) out.push("condition");
    if (/ (combination|combinations|pair|pairs) /.test(q)) out.push("two groupings");
    if (/ how many /.test(q) && / (more|less|fewer|higher|lower|better|worse) .*than /.test(q)) out.push("count of comparisons");
    if (/ (above|below|over|under|than) (the |its |their )?(overall |group |own )?(average|mean|median) | relative to /.test(q)) out.push("against an average", "against an average", "against an average");
    if (/ (median) /.test(q) && conditions) out.push("figure per unit");
    return out;
  }
  const score = (t, q) => parts(t, q).length;
  return { parts, score, needed: (t, q) => score(t, q) >= 3 };
})();
if (typeof module !== "undefined") module.exports = MultiStep;
