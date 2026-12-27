/* The files of one project: every table opened or made in it, which one is in use, and what a request about them does.
   combine.js decides what a request means and does the joining; this file holds the list, carries the request out in the
   conversation and keeps it with the project. The files a person opened are never changed: a merge makes a new table that
   remembers what it was made from, and each table keeps its own history of versions.

   Files.start(T) a new project · Files.sync(T) the table in use was changed · Files.add(files) more files for this project
   Files.read(q) · Files.turn(f, box, say) · Files.go(id) · Files.keep() and Files.back(saved) for saved projects */
const Files = (() => {
  const S = () => FileChat.S, nf = Combine.nf, pl = Combine.pl, KEEP = 3e6; let list = [], docs = [], at = -1, next = 1, moving = false, pending = null, adding = false;
  const cur = () => list[at] || null, find = id => list.findIndex(f => f.id === id), view = () => list.map(f => ({ id: f.id, name: f.name, n: f.t.n, cols: f.t.cols, made: f.made, from: f.from, before: f.before })), tell = () => document.dispatchEvent(new CustomEvent("studio:files"));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), and = a => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]), b = s => `**${s}**`;
  function start(t) { list = []; docs = []; at = -1; pending = null; if (t) { list = [{ id: next++, name: t.name, format: t.format, t, made: false }]; at = 0; } tell(); }
  function sync(t) { if (moving || !t) return; const f = cur(); if (!f) return start(t); f.t = t; if (t.name !== f.name && t.file && t.file === f.file) f.name = t.name; tell(); }
  const unique = name => { if (!list.some(f => f.name.toLowerCase() === name.toLowerCase())) return name; const m = /^(.*?)(\.[a-z0-9]+)?$/i.exec(name); let k = 2; while (list.some(f => f.name.toLowerCase() === `${m[1]}_${k}${m[2] || ""}`.toLowerCase())) k++; return `${m[1]}_${k}${m[2] || ""}`; };
  function put(t, x = {}) { t.name = unique(t.name); const f = { id: next++, name: t.name, format: t.format || "", t, made: false, ...x }; list.push(f); tell(); return f; }

  /* put another table of the project in use: its own versions come with it, and the conversation goes on */
  async function go(id) {
    const i = find(id); if (i < 0 || i === at) return false; const from = cur(); if (from && typeof Versions !== "undefined") from.versions = Versions.save(); const to = list[i];
    moving = true; try { S().pendingName = to.name; await open({ name: to.name, size: 0 }, { use: to.t, keepChat: true }); at = i; if (from) to.before = from.id; if (typeof Versions !== "undefined") { if (to.versions) Versions.load(to.versions); else Versions.start(T); } S().spec = null; S().brief = null; S().lastReg = null; } finally { moving = false; } tell(); return true;
  }

  /* more files for the project that is open. Documents are kept beside the tables (a codebook can explain the columns) */
  async function add(files, say) {
    const made = [], bad = []; for (const f of files) { try { if (say) say(`Reading ${f.name}.`); if (FileChat.isImage(f)) throw new Error("A picture opens in its own project."); if (FileChat.isDocument(f) && !(typeof Formats !== "undefined" && Formats.tableFirst(f.name || ""))) { const d = await FileChat.readDocument(f); docs = [...docs.filter(x => x.name !== d.name), d]; made.push({ doc: d }); tell(); continue; }
      if (typeof Readers !== "undefined") { const t = await tableOf(f); const sheets = t.sheets && t.sheets.length > 1 ? t.sheets : null; made.push(put(t, { file: f, sheets })); } } catch (e) { bad.push([f.name, e && /\.$/.test(e.message || "") ? e.message : "It could not be read."]); } }
    return { made, bad };
  }
  /* what was added, in the conversation */
  function said({ made, bad }) {
    const t = made.filter(x => !x.doc), d = made.filter(x => x.doc), out = [], next = [];
    if (t.length) out.push(`${t.length === 1 ? b(t[0].name) + " is" : `${t.length} files are`} now in this project${t.length === 1 ? ` (${nf(t[0].t.n)} rows, ${pl(t[0].t.cols.length, "column")})` : ""}.\n\n| | File | Rows | Columns |\n|---|---|---|---|\n${list.map((f, i) => `| ${i + 1} | ${f.name}${i === at ? " (in use)" : ""} | ${nf(f.t.n)} | ${f.t.cols.slice(0, 6).map(c => c.name).join(", ")}${f.t.cols.length > 6 ? ` and ${f.t.cols.length - 6} more` : ""} |`).join("\n")}`);
    if (t.length) { const A = list[0], B = t.find(x => x !== A), v = view(), same = v.filter(x => !x.made), k = B ? Combine.suggest(A.t, B.t)[0] : null, stack = B && same.length > 1 && (Combine.read("append all files", v, at) || {}).do === "append" && alikeCols(same); if (stack) { out.push(`These files hold the same columns, so they can go under each other as one table.`); next.push("Append all the files"); } else if (k) { const c = Combine.check(A.t, B.t, k.on); out.push(`${A.name} and ${B.name} can be joined on ${and(k.on.map(x => (x[0] === x[1] ? b(x[0]) : `${b(x[0])} (${b(x[1])} in the second)`)))}: ${nf(c.matchedA)} of ${nf(A.t.n)} rows find a match.`); next.push(`Merge ${A.name} with ${B.name} on ${k.on.map(x => x[0]).join(" and ")}`); } else if (B) out.push(`I found no column that ${A.name} and ${B.name} share, so say which one joins them before merging.`); if (B) next.push(`Compare ${A.name} and ${B.name}`, `Use ${B.name}`); }
    for (const x of d) { const L = defs(x.doc); out.push(`${b(x.doc.name)} is kept beside your data (${pl(x.doc.pages.length, x.doc.label || "page")}).${L.length ? ` It describes ${L.length === 1 ? "one column" : L.length + " columns"} of ${T.name}.` : ""}`); if (L.length) next.push(`Use the variable definitions from ${x.doc.name}`); }
    for (const [n, why] of bad) out.push(`${b(n)} was not added. ${why}`); return { text: out.join("\n\n"), next: next.slice(0, 4) };
  }
  const alikeCols = L => { const k = f => f.cols.map(c => c.name.toLowerCase()).sort(), a = k(L[0]); return L.every(f => { const x = k(f); return x.filter(n => a.includes(n)).length / Math.max(a.length, x.length) >= .6; }); };

  /* the lines of a codebook that explain a column of the open table: "bmi: body mass index", "| age | Age in years |" */
  function defs(d) {
    const out = []; if (!T) return out; const names = new Map(T.cols.map(c => [c.name.toLowerCase(), c.name]));
    d.pages.forEach((p, i) => String(typeof p === "string" ? p : (p && p.text) || "").split(/\n/).forEach(line => { const m = /^[\s|*•\-\d.)]*[`“"]?([A-Za-z_][\w.]*)[`”"]?\s*(?:\((?:[^)]{1,40})\))?\s*(?:[:=|–—\t]|-\s|\s{2,}|\s(?=[A-Z]))\s*(.{3,200})$/.exec(line); if (!m) return; const n = names.get(m[1].toLowerCase()), text = m[2].replace(/\s*\|\s*$/, "").replace(/\s*\|\s*/g, "; ").trim(); if (n && /[a-z]{3}/i.test(text) && !out.some(x => x.name === n)) out.push({ name: n, text, page: i + 1 }); })); return out;
  }
  function docNamed(q) { const ql = q.toLowerCase(), w = n => Combine.low(n); return docs.find(d => ql.includes(d.name.toLowerCase()) || (w(d.name).length > 3 && ql.includes(w(d.name)))) || (/\b(?:the|my|that|this) (?:pdf|codebook|document|documentation|data dictionary|dictionary|readme|paper|word file|questionnaire)\b/i.test(q) ? docs[docs.length - 1] : null); }

  function read(q) {
    if (S().kind !== "table" || !T || typeof DATA_AI_URL !== "undefined" && DATA_AI_URL || S().research) return null; if (!list.length) start(T); const d = docs.length ? docNamed(q) : null;
    if (d) { if (/\b(?:definitions?|labels?|descriptions?|meanings?|codebook|dictionary)\b/i.test(q) && /\b(?:use|apply|take|add|link|read|get)\b/i.test(q)) return { do: "defs", doc: d }; if (Combine.refs(q, view(), at).length === 0) return { do: "doc", doc: d, q }; }
    let f = null; try { f = Combine.read(q, view(), at, { pending }); } catch (e) { console.warn("files", e); } if (f && !f.pend) { if (f.do !== "cancel" || pending) return f; } return f;
  }
  /* "merge A with B on id and then run a regression of y on x": the merge first, the rest on the table it made */
  function split(q) { const m = /^(.*?)(?:[.;]\s+(?:then\s+)?|,?\s+(?:and\s+)?then,?\s+|,?\s+and\s+(?=(?:run|fit|regress|estimate|show|plot|chart|draw|calculate|compute|tell|give|find|export|save|download)\b))(.{6,})$/is.exec(q); if (!m) return null; const a = read(m[1]); return a && ["join", "append", "long", "wide", "use"].includes(a.do) && !read(m[2]) ? [m[1], m[2]] : null; }

  const py = n => JSON.stringify(n), keys = on => and(on.map(x => (x[0] === x[1] ? b(x[0]) : `${b(x[0])} = ${b(x[1])}`)));
  /* the same step in other languages. It is a translation: the studio did the work with its own code (combine.js) */
  function code(kind, x) {
    const v = n => Combine.low(n).replace(/ /g, "_").replace(/^(\d)/, "t_$1"), q = L => "[" + L.map(py).join(", ") + "]", r = L => "c(" + L.map(py).join(", ") + ")";
    if (kind === "join") { const out = { p: ["import pandas as pd"], r: ["library(dplyr)"], s: [] }; let L = v(x.names[0]); x.steps.forEach((s, i) => { const R = v(x.names[i + 1]), a = s.on.map(o => o[0]), c = s.on.map(o => o[1]), same = a.every((n, k) => n === c[k]), how = s.how; out.p.push(`merged = ${L}.merge(${R}${s.take ? `[${q([...c, ...s.take])}]` : ""}, how=${py(how)}, ${same ? `on=${q(a)}` : `left_on=${q(a)}, right_on=${q(c)}`}, suffixes=("", "_${v(x.names[i + 1])}"))`); out.r.push(`merged <- ${how === "outer" ? "full" : how}_join(${L}, ${R}, by = ${same ? r(a) : "c(" + a.map((n, k) => `${py(n)} = ${py(c[k])}`).join(", ") + ")"})`); out.s.push(`merge ${s.report.relation === "one-to-one" ? "1:1" : s.report.relation === "one-to-many" ? "1:m" : s.report.relation === "many-to-many" ? "m:m" : "m:1"} ${a.join(" ")} using ${R}${how === "outer" ? "" : `, keep(${how === "inner" ? "match" : how === "left" ? "master match" : "using match"})`}`); L = "merged"; }); return out; }
    if (kind === "append") return { p: ["import pandas as pd", `combined = pd.concat([${x.names.map(v).join(", ")}], ignore_index=True)`], r: ["library(dplyr)", `combined <- bind_rows(${x.names.map(v).join(", ")})`], s: x.names.slice(1).map(n => `append using ${v(n)}`) };
    if (kind === "long") return { p: [`long = df.melt(id_vars=${q(x.ids)}, value_vars=${q(x.vars)}, var_name=${py(x.key)}, value_name=${py(x.value)})`], r: ["library(tidyr)", `long <- pivot_longer(df, ${r(x.vars)}, names_to = ${py(x.key)}, values_to = ${py(x.value)})`], s: [`reshape long ${x.value}_, i(${x.ids.join(" ")}) j(${x.key})`] };
    return { p: [`wide = df.pivot(index=${q(x.ids)}, columns=${py(x.key)}, values=${q(x.val)}).reset_index()`], r: ["library(tidyr)", `wide <- pivot_wider(df, names_from = ${py(x.key)}, values_from = ${r(x.val)})`], s: [`reshape wide ${x.val.join(" ")}, i(${x.ids.join(" ")}) j(${x.key})`] };
  }
  function shown(box, c) { const d = el("details", "chk"); d.append(el("summary", "", "Same step in Python, R or Stata"), FileChat.words(`This step ran in your browser with the studio's own joining code. These are translations of it, not what ran.\n\n\`\`\`python\n${c.p.join("\n")}\n\`\`\`\n\n\`\`\`r\n${c.r.join("\n")}\n\`\`\`\n\n\`\`\`stata\n${c.s.join("\n")}\n\`\`\``)); box.append(d); }
  /* the new table takes its place in the project and is put in use; Undo takes it out again */
  async function adopt(t, from, what, box) {
    const c = t.cols, raw = { name: t.name, format: "Made here", n: t.n, cols: c.map(x => { profile(Object.assign(x, { n: t.n, missing: x.v.reduce((k, v) => k + (v === null || Number.isNaN(v) ? 1 : 0), 0), notes: [] })); return x; }), notes: [], bytes: 0, ms: 0, edited: false, file: { name: t.name, size: 0 } }, was = cur(), f = put(raw, { made: true, from: from.map(x => x.id), what });
    await go(f.id); const n = el("div", "changed"), u = el("button", "", "Undo"), sv = el("button", "", "Save as…"); u.type = sv.type = "button"; n.append(el("b", "", `Made ${f.name}`), el("span", "", `${nf(t.n)} rows × ${t.cols.length} columns. ${from.length > 1 ? "Your files are" : "The table it came from is"} unchanged and still in this project.`), u, sv);
    u.onclick = async () => { if (S().busy) return; if (list.some(x => x.from && x.from.includes(f.id))) { n.querySelector("span").textContent = "Another table was made from this one. Undo that first."; return; } u.disabled = true; if (cur() === f) await go(was.id); const i = find(f.id); if (i >= 0) { list.splice(i, 1); if (at > i) at--; } n.replaceChildren(el("b", "", "Undone"), el("span", "", `Back to ${T.name}, ${nf(T.n)} rows × ${T.cols.length} columns.`)); tell(); FileChat.persist(); };
    sv.onclick = e => { e.stopPropagation(); FileChat.exportMenu(true); }; box.append(n); return f;
  }

  async function turn(f, box, say) {
    if (f.ask) { if (f.ids) pending = { do: "join", ids: f.ids, on: null, how: null, takes: null }; return { text: f.ask, next: f.options || [], none: true }; }
    if (f.do === "cancel") { pending = null; return { text: "Nothing was merged. Your files are as they were.", next: [] }; }
    if (f.do === "list") return { text: `This project holds ${pl(list.length, "table")}${docs.length ? ` and ${pl(docs.length, "document")}` : ""}.\n\n| | Table | Rows | Columns | |\n|---|---|---|---|---|\n${list.map((x, i) => `| ${i + 1} | ${x.name} | ${nf(x.t.n)} | ${x.t.cols.length} | ${[i === at ? "in use" : "", x.made ? `made here: ${x.what}` : ""].filter(Boolean).join(", ")} |`).join("\n")}${docs.length ? `\n\nDocuments: ${docs.map(d => d.name).join(", ")}.` : ""}`, next: list.filter((x, i) => i !== at).slice(0, 3).map(x => `Use ${x.name}`) };
    if (f.do === "use") { const x = list[f.id]; pending = null; await go(x.id); return { text: `${b(x.name)} is in use now: ${nf(T.n)} rows and ${pl(T.cols.length, "column")} (${T.cols.slice(0, 12).map(c => c.name).join(", ")}${T.cols.length > 12 ? ` and ${T.cols.length - 12} more` : ""}). The other ${list.length > 2 ? "tables stay" : "table stays"} in this project.`, next: list.length > 1 ? [`Use ${list[at ? 0 : 1].name}`] : [] }; }
    if (f.do === "defs") { const L = defs(f.doc); if (!L.length) return { text: `I found no line in ${b(f.doc.name)} that starts with the name of a column in ${b(T.name)}, so no definition was added.`, none: true }; for (const x of L) { const c = T.cols.find(y => y.name === x.name); if (c) { c.label = x.text; c.labelFrom = `${f.doc.name}, ${f.doc.label || "page"} ${x.page}`; } } S().brief = null; return { text: `${pl(L.length, "column")} of ${b(T.name)} now ${L.length === 1 ? "carries its" : "carry their"} definition from ${b(f.doc.name)}.\n\n| Column | Definition | ${cap(f.doc.label || "page")} |\n|---|---|---|\n${L.slice(0, 40).map(x => `| ${x.name} | ${x.text.replace(/\|/g, "/")} | ${x.page} |`).join("\n")}${L.length < T.cols.length ? `\n\nNot described there: ${T.cols.filter(c => !L.some(x => x.name === c.name)).slice(0, 15).map(c => c.name).join(", ")}.` : ""}`, next: [] }; }
    if (f.do === "doc") { let r = null; try { r = StudioContext.documentAnswer(f.doc, f.q, [], "document"); } catch (e) { r = null; } return r && r.text ? { text: `From ${b(f.doc.name)}:\n\n${r.text}`, next: [] } : { text: `I could not find that in ${b(f.doc.name)}. Open the document on its own to ask about it in more depth.`, next: [], none: true }; }
    if (f.do === "compare") return compared(list[f.ids[0]], list[f.ids[1]], f.ids);
    if (f.do === "append") return appended(f, box);
    if (f.do === "long" || f.do === "wide") return shaped(f, box);
    return joined(f, box, say);
  }

  function compared(A, B, ids) {
    const c = Combine.compare(A.t, B.t), k = c.key ? Combine.check(A.t, B.t, c.key.on) : null, num = c.shared.filter(x => x.a), kinds = c.shared.filter(x => x.kinds[0] !== x.kinds[1] && !(x.kinds.includes("cat") && x.kinds.includes("text"))), s = v => (Number.isFinite(v) ? sig(v) : "none");
    return { text: `| | ${A.name} | ${B.name} |\n|---|---|---|\n| Rows | ${nf(c.rows[0])} | ${nf(c.rows[1])} |\n| Columns | ${c.cols[0]} | ${c.cols[1]} |\n${num.slice(0, 12).map(x => `| Average ${x.name} | ${s(x.a.mean)} | ${s(x.b.mean)} |`).join("\n")}\n\n${c.shared.length ? `They share ${pl(c.shared.length, "column")}: ${c.shared.slice(0, 15).map(x => x.name).join(", ")}.` : "They share no column names."}${c.onlyA.length ? ` Only in ${A.name}: ${c.onlyA.slice(0, 12).join(", ")}.` : ""}${c.onlyB.length ? ` Only in ${B.name}: ${c.onlyB.slice(0, 12).join(", ")}.` : ""}${kinds.length ? `\n\n${kinds.map(x => b(x.name)).join(", ")} ${kinds.length === 1 ? "is" : "are"} read as a different type in each file.` : ""}${k ? `\n\nOn ${keys(k.on)}, ${nf(k.matchedA)} of ${nf(A.t.n)} rows in ${A.name} find a match in ${B.name}.` : ""}`, next: c.key ? [`Merge ${A.name} with ${B.name} on ${c.key.on.map(x => x[0]).join(" and ")}`] : [] };
  }
  async function appended(f, box) {
    const F = f.ids.map(i => list[i]), r = Combine.append(F.map(x => ({ ...x.t, name: x.name })), { source: f.source, name: unique("combined") }), R = r.report; if (r.table.n * r.table.cols.length > 6e7) return { text: `Together these files hold ${nf(r.table.n)} rows, more than this browser can hold safely. Nothing was made.`, none: true };
    await adopt(r.table, F, `rows of ${and(F.map(x => x.name))}`, box); shown(box, code("append", { names: F.map(x => x.name) }));
    return { text: `The rows of ${pl(F.length, "file")} are now one table: ${R.files.map(x => `${nf(x.rows)} from ${x.name}`).join(", ")}, **${nf(R.made)} in all**.${f.source === false ? "" : " The column source_file says which file each row came from."}${R.partial.length ? `\n\nNot in every file, so left empty where missing: ${R.partial.slice(0, 8).map(x => `${b(x.name)} (not in ${and(x.missing.slice(0, 3))})`).join(", ")}.` : ""}${R.mixed.length ? `\n\n${and(R.mixed.map(b))} ${R.mixed.length === 1 ? "is a number in one file and text in another, so it is" : "are numbers in one file and text in another, so they are"} kept as text.` : ""}${R.dup ? `\n\n${pl(R.dup, "row")} repeat${R.dup === 1 ? "s" : ""} an earlier row exactly. Nothing was removed.` : ""}`, next: R.dup ? ["Remove duplicate rows"] : [], made: true };
  }
  async function shaped(f, box) {
    if (f.id !== at) await go(list[f.id].id); const src = cur(), name = unique(`${Combine.low(src.name).replace(/ /g, "_")}_${f.do}`), r = f.do === "long" ? Combine.long(src.t, f.ids, f.vars, { name }) : Combine.wide(src.t, f.ids, f.key, f.value, { name });
    if (r.stop === "repeats") return { text: `${pl(r.report.dup, "row")} would land in a cell that is already filled: ${f.ids.length ? and(f.ids.map(b)) : "the table"} and ${b(f.key)} together do not name each row once. Nothing was changed. Remove the repeats or average them first.`, next: ["Show duplicate rows"], none: true };
    if (r.stop) return { text: `${b(f.key)} has ${nf(r.report.levels)} different values, which would make that many columns. Nothing was changed.`, none: true };
    await adopt(r.table, [src], `${src.name} in ${f.do} form`, box); shown(box, code(f.do, f.do === "long" ? { ids: f.ids, vars: f.vars, key: r.report.key, value: r.report.value } : { ids: f.ids, key: f.key, val: f.value }));
    return { text: f.do === "long" ? `${and(f.vars.slice(0, 12).map(b))} are now rows: the column ${b(r.report.key)} says which one a row came from and ${b(r.report.value)} holds the number. ${nf(src.t.n)} rows became **${nf(r.table.n)}**.` : `Each value of ${b(f.key)} (${r.report.levels.slice(0, 12).join(", ")}${r.report.levels.length > 12 ? " …" : ""}) now has its own column. ${nf(src.t.n)} rows became **${nf(r.table.n)}**.${r.report.lost ? ` ${pl(r.report.lost, "row")} with an empty key ${r.report.lost === 1 ? "was" : "were"} left out.` : ""}`, next: [], made: true };
  }

  async function joined(f, box, say) {
    const F = f.ids.map(i => list[i]), how = f.how || "left", steps = [], say0 = []; if (f.badKey) { pending = { ...f, badKey: null, on: null }; return { text: `I could not match “${f.badKey}” to a column in each of ${and(F.map(x => b(x.name)))}.`, next: Combine.suggest(F[0].t, F[1].t).slice(0, 3).map(s => `Merge ${F[0].name} with ${F[1].name} on ${s.on.map(x => x[0]).join(" and ")}`), none: true }; }
    let left = { ...F[0].t, name: F[0].name }; const takeA = f.takes && f.takes[f.ids[0]] ? f.takes[f.ids[0]] : null;
    for (let k = 1; k < F.length; k++) {
      const B = { ...F[k].t, name: F[k].name }; let on = f.on && f.on[k - 1], guess = null;
      if (!on) {
        const s = Combine.suggest(left, B), top = s[0], tie = top && s.find(x => x !== top && !x.on.every(o => top.on.some(t => t[0] === o[0])) && x.score > top.score - .35);
        if (!top || tie) { pending = { ...f }; return { text: top ? `${b(F[0].name)} and ${b(B.name)} could be joined on more than one column. Which one names the same thing in both files?` : `I found no column that ${b(left.name)} and ${b(B.name)} share. Which column in each file names the same thing? For example: “merge on id”.\n\n${b(F[0].name)}: ${F[0].t.cols.slice(0, 15).map(c => c.name).join(", ")}\n\n${b(B.name)}: ${B.cols.slice(0, 15).map(c => c.name).join(", ")}`, next: s.slice(0, 3).map(x => `Merge ${F[0].name} with ${B.name} on ${x.on.map(o => o[0]).join(" and ")}`), none: true }; }
        on = top.on; guess = top;
      }
      if (say) say(`Checking ${F[0].name} against ${B.name}.`);
      const take = f.takes ? (f.takes[f.ids[k]] || []) : null, r = Combine.join(left, B, { on, how, a: k === 1 ? takeA : null, b: f.takes && take.length ? take : null, loose: f.loose, anyway: f.anyway }), c = r.report;
      if (r.stop) {
        pending = { ...f, on: F.slice(1).map((_, i) => (i === k - 1 ? on : (f.on && f.on[i]) || null)), clash: true };
        if (r.stop === "too-many") { pending = null; return { text: `This merge would make ${nf(c.rows[how])} rows, more than this browser can hold safely. Nothing was made.`, none: true }; }
        const more = Combine.suggest(left, B).find(x => x.many && x.unique);
        return { text: `**I stopped before merging, because it would multiply rows.** ${keys(on)} repeats in both files: “${c.clash.key}” is on ${nf(c.clash.n)} rows of ${F[0].name} and ${nf(c.clash.m)} rows of ${B.name}, and every one of them would be paired with every other. ${nf(left.n)} rows would become ${nf(c.rows[how])}, and totals or averages from that table would be wrong.\n\n${more ? `Joining on ${and(more.on.map(x => b(x[0])))} together would match each row once.` : `If each ${on.map(x => x[0]).join(" and ")} should appear once in ${B.name}, remove its duplicates or total it first.`}`, next: [...(more ? [`Merge ${F[0].name} with ${B.name} on ${more.on.map(x => x[0]).join(" and ")}`] : []), "Merge anyway", "Cancel"], none: true };
      }
      if (!c.shared) { pending = { ...f, on: null }; return { text: `Not one value of ${keys(on)} is the same in both files, so nothing was merged. ${b(left.name)} holds values like ${c.onlyA.slice(0, 3).join(", ")}; ${b(B.name)} holds ${c.onlyB.slice(0, 3).join(", ")}.${c.looser ? " They would match if capitals and spaces were ignored." : ""}`, next: c.looser ? ["Ignore capitals and spaces"] : [], none: true }; }
      steps.push({ on, how, report: c, take: take && take.length ? take : null, guess, name: B.name }); left = { ...r.table, name: left.name };
    }
    pending = null; left.name = unique(F.map(x => Combine.low(x.name).replace(/ /g, "_")).join("_").slice(0, 48)); await adopt(left, F, `${and(F.map(x => x.name))} joined on ${and(steps[0].on.map(x => x[0]))}`, box); shown(box, code("join", { names: F.map(x => x.name), steps }));
    const KEEPS = { left: `every row of ${b(F[0].name)}`, inner: "only rows found in both files", right: `every row of ${b(F[F.length - 1].name)}`, outer: "every row of both files" };
    const rel = { "one-to-one": "one row to one row", "many-to-one": "many rows to one", "one-to-many": "one row to many", "many-to-many": "many rows to many" };
    say0.push(`${and(F.map(x => b(x.name)))} are now one table of **${nf(left.n)} rows**, joined on ${keys(steps[0].on)}${steps[0].guess ? ", the column they share" : ""}. It keeps ${KEEPS[how]}.`);
    say0.push(`| Joined with | Match | Rows that matched | Rows without a match | Rows after |\n|---|---|---|---|---|\n${steps.map(s => `| ${s.name} | ${rel[s.report.relation]} | ${nf(s.report.matchedA)} (${(s.report.matchedA / (s.report.matchedA + s.report.unmatchedA || 1) * 100).toFixed(1)}%) | ${nf(s.report.unmatchedA)} here, ${nf(s.report.unmatchedB)} there | ${nf(s.report.made)} |`).join("\n")}`);
    for (const s of steps) { const c = s.report, W = []; if (c.onlyA.length || c.onlyB.length) W.push(`Without a match: ${[c.onlyA.length ? `${c.onlyA.slice(0, 4).join(", ")} (not in ${s.name})` : "", c.onlyB.length ? `${c.onlyB.slice(0, 4).join(", ")} (only in ${s.name}${how === "left" || how === "inner" ? ", left out" : ""})` : ""].filter(Boolean).join("; ")}.`); if (c.emptyA || c.emptyB) W.push(`${pl(c.emptyA + c.emptyB, "row")} with an empty key matched nothing.`); if (c.relation === "one-to-many") W.push(`${s.name} has several rows for some keys, so those rows of ${F[0].name} appear more than once. Totals of columns from ${F[0].name} would count them twice.`); if (c.relation === "many-to-many") W.push("Rows were multiplied, as you asked. Do not add up columns from this table without checking."); if (c.both.length) W.push(`${and(c.both.map(b))} ${c.both.length === 1 ? "is" : "are"} in both files; the second one is named ${c.both.map(n => T.cols.map(x => x.name).find(x => x !== n && x.startsWith(n + "_")) || n).join(", ")}.`); if (c.looser) W.push(`${pl(c.looser, "more value")} would match if capitals and spaces were ignored.`); W.push(...c.notes); if (W.length) say0.push(W.join(" ")); }
    const some = steps.some(s => s.report.unmatchedA || s.report.unmatchedB); return { text: say0.join("\n\n"), next: [], made: true, again: { ...f, on: steps.map(s => s.on) }, ...(some ? { next: [how !== "inner" ? `Merge ${F[0].name} with ${F[1].name} on ${steps[0].on.map(x => x[0]).join(" and ")}, only matching rows` : "", how !== "outer" ? `Merge ${F[0].name} with ${F[1].name} on ${steps[0].on.map(x => x[0]).join(" and ")}, keep all rows from both` : ""].filter(Boolean).slice(0, F.length > 2 ? 0 : 2) } : {}) };
  }

  /* ---- a saved project ---- */
  const raw = t => ({ columns: t.cols.map(c => c.name), kinds: t.cols.map(c => c.kind), labels: t.cols.map(c => (typeof c.label === "string" ? c.label : "")), v: t.cols.map(c => c.v), n: t.n });
  function keep() { if (list.length < 2) return {}; let left = KEEP; return { files: list.map(f => { const cells = f.t.n * f.t.cols.length, ok = cells <= left; if (ok) left -= cells; return { id: f.id, name: f.name, format: f.format, made: f.made, from: f.from, what: f.what, before: f.before, rows: f.t.n, data: ok ? raw(f.t) : null }; }), fileAt: cur().id }; }
  async function back(saved, now) {
    const gone = []; list = []; at = -1; for (const f of saved) { if (!f.data) { gone.push(f.name); continue; } const cols = f.data.columns.map((name, j) => { const c = { name, kind: f.data.kinds[j], label: f.data.labels[j], v: f.data.v[j], n: f.data.n, notes: [], missing: 0 }; for (const v of c.v) if (v === null || Number.isNaN(v)) c.missing++; profile(c); return c; }); list.push({ id: f.id, name: f.name, format: f.format, made: f.made, from: f.from, what: f.what, before: f.before, t: { name: f.name, format: f.format, n: f.data.n, cols, notes: [], bytes: 0, ms: 0, file: { name: f.name, size: 0 } } }); next = Math.max(next, f.id + 1); }
    if (!list.length) return gone; const i = Math.max(0, find(now)); at = -1; await go(list[i].id); tell(); return gone;
  }
  return { start, sync, add, said, read, split, turn, go, keep, back, list: view, tables: () => list.map(f => ({ name: f.name, t: f.t })), docs: () => docs.slice(), at: () => at, count: () => list.length, moving: () => moving, want: v => { if (v !== undefined) adding = v; return adding; }, defs, remove: id => { const i = find(id); if (i < 0 || i === at) return false; list.splice(i, 1); if (at > i) at--; tell(); return true; } };
})();
