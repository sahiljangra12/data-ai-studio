/* About this data (the first part of Overview, canvas.js): what the table is, and the story in it.

   Three kinds of words, never mixed. (1) Counted: every figure is worked out here from every row, on this device; no AI writes
   any of it. (2) General knowledge: what a well-known measure is (WORDS below), marked as such, and only for names that are
   beyond doubt. (3) Yours: the background you type, kept in this browser per table ("studio-about-v1"), used in the report's
   Data section and in what the cloud AI is told when a question goes to it. What the file does not say is listed, not guessed.
   Needs core.js (plural), analyse.js (T, sig, dateText). Sets Story. */
const Story = (() => {
  const KEY = "studio-about-v1", nf = n => n.toLocaleString("en-US"), DAY = 864e5, MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const norm = s => " " + String(s).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/pm[ _.]?2[ _.]?5/g, "pm25").replace(/pm[ _.]?10(?!\d)/g, "pm10").replace(/[^a-z0-9%]+/g, " ").trim() + " ";
  const say = v => (Math.abs(v) >= 1000 ? nf(Math.round(v)) : sig(v)), day = ms => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }), month = k => `${MON[k % 12]} ${Math.floor(k / 12)}`;
  const andList = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);

  /* ---- general knowledge, for names that can only mean one thing ---- */
  const WORDS = [
    [/ aqi | air quality index /, "Air Quality Index: one number for how polluted the air is, worked out from several pollutants. Higher is worse. Countries use different scales."],
    [/ pm25 /, "Fine particles, 2.5 micrometres across or smaller. Small enough to reach deep into the lungs."],
    [/ pm10 /, "Particles 10 micrometres across or smaller, such as dust. It includes PM2.5."],
    [/ no2 | nitrogen dioxide /, "Nitrogen dioxide, a gas that comes mostly from burning fuel, traffic above all."],
    [/ nox /, "Nitrogen oxides, gases from burning fuel."], [/ so2 | sulphur dioxide | sulfur dioxide /, "Sulphur dioxide, a gas mostly from burning coal and oil."],
    [/ o3 | ozone /, "Ozone. Near the ground it forms when sunlight acts on other pollutants."], [/ co | carbon monoxide /, "Carbon monoxide, a gas from fuel that burns incompletely.", t => / (?:no2|so2|o3|pm25|pm10|aqi) /.test(t)],
    [/ nh3 | ammonia /, "Ammonia, a gas mostly from farming and animal waste."], [/ co2 /, "Carbon dioxide, the main greenhouse gas from burning fuel."],
    [/ humidity /, "How much water vapour the air holds."], [/ rain(?:fall)? | precipitation /, "Rain that fell over the period of the row."],
    [/ gdp per capita /, "The value of what an economy produces, divided by its population."], [/ gdp /, "Gross domestic product: the value of what an economy produces."],
    [/ life expectancy /, "The years a newborn would live if today's death rates stayed the same."], [/ under 5 mortality /, "Children who die before the age of five, usually per 1,000 births."],
    [/ gini /, "A measure of inequality. Higher means less equal."], [/ inflation /, "How fast prices rise."],
    [/ bmi /, "Body mass index: weight in kilograms divided by the square of height in metres."], [/ gpa /, "Grade point average."], [/ sku /, "A code that identifies one product."]
  ];
  const wordFor = (c, all) => { const n = norm(c.name), w = WORDS.find(([r, , ok]) => r.test(n) && (!ok || ok(all))); return w ? w[1] : ""; };

  /* ---- the column the story is about, and how it adds up ---- */
  const LEAD = [/ aqi | air quality /, / revenue | total sales | sales | turnover /, / profit /, / gdp per capita /, / life expectancy /, / yield | production /, / pm25 /, / price | salary | wage | income /, / cases | deaths /, / score | grade | gpa /, / demand | consumption | load | kwh /, / rain(?:fall)? | precipitation | temp(?:erature)? /, / amount | total /, / rating /];
  const ADDS = / revenue | sales | turnover | profit | amount | quantity | qty | units | orders | cases | deaths | production | rain(?:fall)? | precipitation | cost | spend /, NOTADD = / price | rate | per | avg | average | mean | share | percent | pct | index | ratio | capita /;
  function lead(t, o) {
    const nums = t.cols.filter(c => c.kind === "num" && c.p.n && c.p.unique > 2 && !c.p.idLike && !c.p.yearLike && !/ (?:id|code|lat|latitude|lon|longitude|lng|zip|index no) /.test(norm(c.name)));
    for (const r of LEAD) { const c = nums.find(x => r.test(norm(x.name))); if (c) return c; }
    const k = (o.links || [])[0]; return (k && nums.find(c => c.name === k.a)) || nums[0] || null;
  }
  const good = c => i => (c.kind === "num" || c.kind === "date" ? !isNaN(c.v[i]) : c.v[i] !== null && c.v[i] !== "");
  const distinct = (t, cs) => { const s = new Set(); for (let i = 0; i < t.n; i++) { const k = cs.map(c => c.v[i]).join("\u0001"); if (s.has(k)) return i; s.add(k); } return s.size; };      // only asked whether every row differs: the first repeat settles it

  /* ---- what one row is: only said when the rows prove it ---- */
  function rowIs(t, d, step) {
    const unit = { day: "one day", week: "one week", month: "one month", year: "one year", hour: "one hour" }[step], cats = t.cols.filter(c => c.kind === "cat" && c.p.n === t.n && c.p.unique > 1 && c.p.unique <= 500), name = c => c.name.replace(/[_-]+/g, " ").trim();
    if (d && d.p.n === t.n) { if (d.p.unique === t.n) return `Each row is ${unit || "one moment in time"}.`; const c = cats.find(x => distinct(t, [d, x]) === t.n); if (c && unit) return `Each row is ${unit} for one ${name(c)}.`; }
    const id = t.cols.find(c => / id $| no $| number $| code $/.test(norm(c.name)) && c.p.n === t.n && c.p.unique >= t.n * .995); if (id) { const w = name(id).replace(/\s*(?:id|no|number|code)$/i, "").trim(); if (w && w.length > 2) return `Each row is one ${w}${id.p.unique < t.n ? `, though ${plural(t.n - id.p.unique, `${w} number`)} ${t.n - id.p.unique === 1 ? "appears" : "appear"} again` : ""}.`; }
    const who = t.cols.find(c => ["cat", "text"].includes(c.kind) && c.p.n === t.n && c.p.unique === t.n && (c.p.top || []).every(([k]) => String(k).length < 60)); if (who && t.n > 1) return `Each row is one ${name(who)}.`;
    return "";
  }
  function build(t, o) {
    const out = { what: [], story: [], chart: null, words: [], gaps: [], lead: null }, all = t.cols.map(c => norm(c.name)).join(""), d = t.cols.find(c => c.kind === "date" && c.p.n > t.n * .5 && c.p.unique > 2), yr = !d && t.cols.find(c => c.kind === "num" && c.p.yearLike), y = lead(t, o); out.lead = y && y.name;
    let step = "", missingDays = 0;
    if (d) { const u = [...new Set(Array.from(d.v).filter(v => !isNaN(v)))].sort((a, b) => a - b), g = u.slice(1).map((v, i) => v - u[i]).sort((a, b) => a - b), m = g[g.length >> 1] || 0; step = m < DAY * .9 ? (m >= 3e6 && m <= 4e6 ? "hour" : "") : m <= DAY * 1.1 ? "day" : Math.abs(m - 7 * DAY) < DAY ? "week" : m >= 27 * DAY && m <= 32 * DAY ? "month" : m >= 360 * DAY && m <= 370 * DAY ? "year" : ""; if (step === "day") missingDays = Math.round((d.p.max - d.p.min) / DAY) + 1 - new Set(u.map(v => Math.floor(v / DAY))).size; }
    /* the context */
    const cats = t.cols.filter(c => c.kind === "cat" && c.p.unique > 1 && c.p.unique <= 60), topic = [["air quality", / (?:aqi|pm25|pm10|no2|so2) /g], ["sales", / (?:revenue|sales|order|product|customer|sku|units) /g], ["countries and development", / (?:gdp|life expectancy|population|country|mortality) /g], ["health", / (?:patient|diagnosis|bmi|dose|hospital|disease) /g], ["weather", / (?:temp|temperature|rainfall|humidity|wind) /g], ["education", / (?:student|school|grade|gpa|exam) /g]].map(([n, r]) => [n, new Set(all.replace(/ {2}/g, "  ").match(r) || []).size]).sort((a, b) => b[1] - a[1])[0];
    out.topic = topic[1] >= 2 ? topic[0] : "";
    if (d) out.what.push(`It covers ${day(d.p.min)} to ${day(d.p.max)}${step ? `, ${{ day: "day by day", week: "week by week", month: "month by month", year: "year by year", hour: "hour by hour" }[step]}` : ""}.`); else if (yr) out.what.push(yr.p.unique === 1 ? `It is a picture of one year, ${yr.p.min}.` : `It covers ${yr.p.min} to ${yr.p.max}.`);
    const row = rowIs(t, d, step); if (row) out.what.push(row);
    if (cats.length) out.what.push(`It can be split by ${andList(cats.slice(0, 4).map(c => `${c.name} (${c.p.unique <= 4 ? andList((c.p.top || []).slice(0, 4).map(x => x[0])) : `${c.p.unique} groups`})`))}.`);

    /* the story: level, over time, by season, by group, what moves with it */
    if (y) {
      const adds = ADDS.test(norm(y.name)) && !NOTADD.test(norm(y.name)), Y = y.name, ok = good(y), p = y.p, S = (h, x) => out.story.push([h, x]);
      S("What is typical", `Half of all ${Y} values lie between ${say(p.q1)} and ${say(p.q3)}, with ${say(p.median)} in the middle. The lowest is ${say(p.min)} and the highest ${say(p.max)}.`);
      if (d && d.p.max - d.p.min >= 85 * DAY) {
        const by = new Map(); for (let i = 0; i < t.n; i++) if (ok(i) && !isNaN(d.v[i])) { const z = new Date(d.v[i]), k = z.getUTCFullYear() * 12 + z.getUTCMonth(), g = by.get(k) || [0, 0]; g[0] += y.v[i]; g[1]++; by.set(k, g); }
        const ends = [new Date(d.p.min), new Date(d.p.max)], cutA = ends[0].getUTCDate() > 3 && step !== "month", cutB = new Date(d.p.max + 3 * DAY).getUTCMonth() === ends[1].getUTCMonth() && step !== "month", keys = [...by.keys()].sort((a, b) => a - b), full = keys.filter((k, i) => !(cutA && i === 0) && !(cutB && i === keys.length - 1)), val = k => { const g = by.get(k); return adds ? g[0] : g[0] / g[1]; };
        if (full.length >= 3) {
          const hi = full.reduce((a, b) => (val(b) > val(a) ? b : a)), lo = full.reduce((a, b) => (val(b) < val(a) ? b : a)); S("The high and the low", `${month(hi)} had the highest ${adds ? "monthly total" : "monthly average"} (${say(val(hi))}), and ${month(lo)} the lowest (${say(val(lo))}).`);
          out.chart = { title: `${Y} by month`, cap: `${adds ? "The total" : "The average"} for each month.${cutA || cutB ? " Months the file covers only in part are left out." : ""}`, pts: full.map(k => [Date.UTC(Math.floor(k / 12), k % 12, 1), val(k)]), zero: adds };
          const years = [...new Set(full.map(k => Math.floor(k / 12)))].filter(z => full.filter(k => Math.floor(k / 12) === z).length === 12), yv = z => { const m = full.filter(k => Math.floor(k / 12) === z).map(k => by.get(k)), a = m.reduce((s, g) => s + g[0], 0); return adds ? a : a / m.reduce((s, g) => s + g[1], 0); };
          if (years.length >= 2) { const a = years[0], b = years[years.length - 1], r = yv(b) / yv(a) - 1; S("From year to year", yv(a) > 0 && isFinite(r) ? (Math.abs(r) < .02 ? `Little changed: ${say(yv(a))} in ${a} and ${say(yv(b))} in ${b}${adds ? "" : ", on average"}.` : `${adds ? "The total" : "The average"} went from ${say(yv(a))} in ${a} to ${say(yv(b))} in ${b}, ${Math.abs(r * 100).toFixed(Math.abs(r) < .1 ? 1 : 0)}% ${r > 0 ? "higher" : "lower"}.`) : `${say(yv(a))} in ${a} and ${say(yv(b))} in ${b}.`); 
            const cal = [...Array(12).keys()].map(m => years.map(z => val(z * 12 + m))), avg = cal.map(l => l.reduce((s, v) => s + v, 0) / l.length), top = avg.indexOf(Math.max(...avg)), low = avg.indexOf(Math.min(...avg)), same = years.filter((z, i) => cal[top][i] > cal[low][i]).length, spread = (avg[top] - avg[low]) / (Math.abs(avg.reduce((s, v) => s + v, 0) / 12) || 1);
            if (spread > .1 && same === years.length) S("Through the year", `${Y} tends to be highest in ${MON[top]} (${say(avg[top])} on average) and lowest in ${MON[low]} (${say(avg[low])}). ${MON[top]} was above ${MON[low]} in ${years.length === 2 ? "both full years" : `all ${years.length} full years`}.`); }
        }
      } else if (yr && yr.p.unique >= 4) {
        const by = new Map(); for (let i = 0; i < t.n; i++) if (ok(i) && !isNaN(yr.v[i])) { const g = by.get(yr.v[i]) || [0, 0]; g[0] += y.v[i]; g[1]++; by.set(yr.v[i], g); } const l = [...by].sort((a, b) => a[0] - b[0]).map(([k, g]) => [k, g[0] / g[1]]); if (l.length >= 4) { const a = l[0], b = l[l.length - 1]; S("Over time", `The average went from ${say(a[1])} in ${a[0]} to ${say(b[1])} in ${b[0]}.`); out.chart = { title: `${Y} by year`, cap: "The average for each year.", pts: l, year: true, zero: false }; }
      }
      const who = !d && t.cols.find(c => ["cat", "text"].includes(c.kind) && c.p.n === t.n && c.p.unique === t.n && (c.p.top || []).every(([k]) => String(k).length < 60)); if (who) { const l = [...Array(t.n).keys()].filter(ok).sort((a, b) => y.v[b] - y.v[a]); if (l.length > 5) S("The two ends", `${who.v[l[0]]} is highest (${say(y.v[l[0]])}) and ${who.v[l[l.length - 1]]} lowest (${say(y.v[l[l.length - 1]])}).`); }
      let best = null; cats.filter(c => c.p.unique <= 25).forEach(c => { const g = new Map(); for (let i = 0; i < t.n; i++) if (ok(i) && good(c)(i)) { const k = c.v[i], z = g.get(k) || [0, 0]; z[0] += y.v[i]; z[1]++; g.set(k, z); } const l = [...g].filter(([, z]) => z[1] >= 5).map(([k, z]) => [k, z[0] / z[1], z[0], z[1]]).sort((a, b) => b[1] - a[1]); if (l.length < 2) return; const gap = l[0][1] - l[l.length - 1][1], q = gap / (p.sd || 1); if (!best || q > best.q) best = { c, l, q, gap }; });
      if (best) { const { c, l, q } = best, a = l[0], b = l[l.length - 1]; S(`Between ${c.name} groups`, q < .2 ? `There is little between them: the average ${Y} runs only from ${say(b[1])} (${b[0]}) to ${say(a[1])} (${a[0]}).` : `${a[0]} has the highest average ${Y} (${say(a[1])}) and ${b[0]} the lowest (${say(b[1])}).`); if (adds && p.min >= 0) { const s = [...l].sort((m, n) => n[2] - m[2])[0], tot = l.reduce((m, n) => m + n[2], 0); if (tot > 0) out.story[out.story.length - 1][1] += ` ${s[0]} brings in the most overall, ${(s[2] / tot * 100).toFixed(0)}% of the total.`; } }
      const k = (o.links || []).filter(z => z.a === Y || z.b === Y).sort((a, b) => Math.abs(b.r) - Math.abs(a.r))[0]; if (k && Math.abs(k.r) >= .3) { const z = k.a === Y ? k.b : k.a, aqi = / aqi /.test(norm(Y)) && / (?:pm25|pm10|no2|so2|o3|co|nh3) /.test(norm(z)); S("What moves with it", `${Y} ${k.r > 0 ? "rises and falls with" : "tends to fall when"} ${z}${k.r > 0 ? "" : " rises"} (rank correlation ${k.r.toFixed(2)}). ${aqi ? "That is expected: an air quality index is worked out from pollutants like this one." : "That is a pattern, not proof that one causes the other."}`); }
    }
    /* what the columns are, where a name can only mean one thing */
    t.cols.forEach(c => { const mine = c.desc, w = mine || (typeof c.label === "string" && c.label) || wordFor(c, all); if (w) out.words.push([c.name, w, mine ? "You wrote" : w === c.label ? "From the file" : "General knowledge"]); });
    /* what the file does not say */
    out.gaps.push("Where it came from, who collected it and how.");
    const bare = t.cols.filter(c => c.kind === "num" && !c.p.idLike && !c.p.yearLike && c.p.unique > 2 && !c.desc && !c.label && !/[()[\]%]| (?:usd|inr|eur|kg|km|mm|celsius|pct|percent|share|per|index|aqi|count|units|qty|quantity|number|age|population|users) /.test(c.name + norm(c.name))); if (bare.length) out.gaps.push(`The units of ${andList(bare.slice(0, 5).map(c => c.name))}${bare.length > 5 ? ` and ${bare.length - 5} more` : ""}.`);
    if (/ aqi /.test(all)) out.gaps.push("Which country's AQI scale it uses.");
    if (missingDays > 0) out.gaps.push(`Why ${plural(missingDays, "day")} between the first and the last ${missingDays === 1 ? "has" : "have"} no row.`);
    const holes = t.cols.filter(c => c.missing / t.n >= .05).sort((a, b) => b.missing - a.missing); if (holes.length) out.gaps.push(`Why ${andList(holes.slice(0, 3).map(c => `${c.name} (${(c.missing / t.n * 100).toFixed(0)}%)`))} ${holes.length > 1 ? "have" : "has"} empty cells.`);
    return out;
  }
  const seen = new WeakMap(), of = (t, o) => { const k = t.cols.map(c => c.desc || "").join("\u0001"), h = seen.get(t); if (h && h.k === k) return h.s; const s = build(t, o); seen.set(t, { k, s }); return s; };

  /* ---- the background the person writes ---- */
  const id = t => { let h = 5381; const s = t.name + "\u0002" + t.cols.map(c => c.name).join("\u0001"); for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return "a" + h.toString(36); }, all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const mine = t => (t ? all()[id(t)] || "" : "");
  function keep(t, text) { const a = all(), k = id(t), v = text.trim().slice(0, 1200); if (v) a[k] = v; else delete a[k]; const ks = Object.keys(a); ks.slice(0, Math.max(0, ks.length - 80)).forEach(x => delete a[x]); try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  return { of, build, mine, keep };
})();
