/* The planner's reading of a prompt (docs/assets/planner.js), under Node: which jobs it finds, in which order.
   node tools/data-ai-studio/check_planner.mjs */
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../../docs/assets/planner.js");
const T = { kind: "table" }, D = { kind: "document" }; let bad = 0, n = 0;
const show = js => (js ? js.map(j => j.kind === "ask" ? `ask:${j.text}` : j.kind === "code" ? `code-${j.lang}:${j.text}` : j.kind + (j.fmt ? "-" + j.fmt : "") + (j.text ? ":" + j.text : "")).join(" | ") : "null");
const is = (q, want, ctx = T) => { n++; const got = show(P.read(q, ctx)); if (got.toLowerCase() !== want.toLowerCase()) { bad++; console.log(`FAIL ${JSON.stringify(q)}\n  want ${want}\n  got  ${got}`); } };
// ordinary single questions are left alone
for (const q of ["total revenue by region", "What is the average revenue?", "show rows where region is East and units are over 5", "compare revenue and units by region", "correlation between revenue and units",
  "regress revenue on units and unit_price", "regress revenue on units, unit_price and region", "show rows where units > 20 and revenue < 50", "compare average revenue and average units", "is revenue related to units?",
  "does revenue differ by region? run the right test", "delete the columns units and revenue", "which region has the highest sales and profit?", "hi", "Hello!", "thanks", "explain this data", "Run a full analysis",
  "sql: select region, sum(revenue) from data group by region; ", "SELECT * FROM data", "why did sales fall in March?", "what does the report column mean?", "sales by region and channel", "keep only rows where region is North or South",
  "create ratio = revenue / units", "relationship between total revenue and average price", "predict revenue from units and region", "how many rows are there?", "what is the difference between mean and median?",
  "This is my shop's data. What is the total revenue?", "Sales vs. units by region", "average revenue in the U.S. by region"]) is(q, "null");
// several jobs in one prompt
is("total revenue by region and then make a dashboard", "ask:total revenue by region | dashboard");
is("Show total revenue by category, compare revenue across regions, and make a PowerPoint", "ask:Show total revenue by category | ask:compare revenue across regions | slides");
is("make a dashboard, a report and a ppt", "dashboard | report | slides");
is("remove duplicates and fill missing values and save it as excel", "ask:remove duplicates | ask:fill missing values | data-xlsx");
is("1. total revenue by region\n2. regression of revenue on units\n3. pdf report", "ask:total revenue by region | ask:regression of revenue on units | report");
is("Please do the following:\n- average revenue by region\n- monthly revenue trend\n- export as csv", "ask:average revenue by region | ask:monthly revenue trend | data-csv");
is("Hi! This is my sales data. I want you to find the top 5 products by revenue and why sales fell. Then make a report.", "ask:find the top 5 products by revenue | ask:why sales fell | report");
is("bar chart of revenue by region and save it as an image", "ask:bar chart of revenue by region | image-png");
is("give me an image of revenue by region graph", "ask:revenue by region graph | image-png");
is("save the charts as svg", "image-svg");
is("make a report on total revenue by region, monthly trend and top 5 products by revenue", "ask:total revenue by region | ask:monthly trend | ask:top 5 products by revenue | report");
is("make a report on total revenue by region", "ask:total revenue by region | report");
is("show total revenue and average units by region", "ask:show total revenue by region | ask:average units by region");
is("write python code to group revenue by region", "code-python:group revenue by region");
is("regress revenue on units in R and in the end make slides", "code-r:regress revenue on units and in the end make slides".replace("code-r:regress revenue on units and in the end make slides", "code-r:regress revenue on units and in the end make slides"));
is("run a regression of revenue on units using stata, then make a word document", "code-stata:run a regression of revenue on units | word");
is("What is the total revenue? Which region is best? Make a pdf.", "ask:What is the total revenue? | ask:Which region is best? | report");
is("make an interactive dashboard of revenue by region and channel", "dashboard:revenue by region and channel");
is("create a presentation for my boss", "slides"); is("make a report of the data", "report"); is("Make a dashboard for this data", "dashboard");
is("can you clean the data and make a dashboard and also give me the excel file", "ask:remove duplicates | ask:is anything wrong with this data? | dashboard | data-xlsx");
is("summarise this document and make a word file", "ask:summarise this document | word", D);
// reading or summarising an uploaded file is not a request to make a new one
for (const q of ["Summarise this report", "summarise this PDF", "Read this PDF", "explain this report", "give me a summary of this report",
  "summarise these slides", "read the slides", "read this Word document", "summarise this Word document", "explain this Word document"]) is(q, "null", D);
is("summarise this report as a pdf", "report", D); is("summarise this report as slides", "slides", D);
is("summarise this report and make a word file", "ask:summarise this report | word", D);
is("read this PDF and make a report", "ask:read this PDF | report", D);
// genuine create and export requests still make the file
is("make a report", "report"); is("make a pdf report", "report"); is("export as pdf", "report"); is("give me a pdf", "report");
is("pdf report", "report"); is("a report", "report"); is("save as pdf", "report"); is("turn this into a report", "report");
is("create a powerpoint", "slides"); is("make slides", "slides"); is("a ppt", "slides"); is("give me a word document", "word");
is("word document", "word"); is("make a PDF report", "report", D); is("export as pdf", "report", D);
is("show me the data dictionary", "look");
is("make a report, then regress revenue on units", "ask:regress revenue on units | report");
is("what are the main findings and who wrote it?", "ask:what are the main findings | ask:who wrote it?", D);
is('rename the column "sales and tax" to total; then sort by total', 'ask:rename the column "sales and tax" to total | ask:sort by total');
is("download notebook", "notebook"); is("give me a latex report", "latex");
is("what is the mean and median of revenue, then make a report", "ask:what is the mean and median of revenue | report");
is("Is revenue different across region? Run a test. Then make slides.", "ask:Is revenue different across region? Run a test | slides");
for (const q of ["What should this shop do next to raise revenue, and why?", "Which region is best? Why?", "Did revenue fall, and by how much?", "Which product sold most and when?"]) is(q, "null");
is("Which region is best and why? Then make a report.", "ask:Which region is best and why? | report");
is("1) total revenue by region 2) monthly trend 3) dashboard", "ask:total revenue by region | ask:monthly trend | dashboard");
is("delete the column units, then sort by revenue from highest to lowest and export as csv", "ask:delete the column units | ask:sort by revenue from highest to lowest | data-csv");
/* no job may vanish: every pair and triple of these, joined every way, keeps all its jobs */
{ const A = ["total revenue by region", "sort by revenue from highest to lowest", "delete the column units", "bar chart of revenue by region", "remove duplicates", "regress revenue on units", "show the top 5 products by revenue", "compare revenue across regions", "find the median revenue", "what is the average revenue by channel", "rename units to quantity", "monthly trend of revenue", "summarise the data", "fill missing values", "explain the results in simple words", "show rows where units > 5", "calculate the total revenue", "find the region with the lowest revenue"];
  const F = [["make a dashboard", "dashboard"], ["export as csv", "data-csv"], ["make a pdf report", "report"], ["create a powerpoint", "slides"], ["give me a word document", "word"], ["save it as excel", "data-xlsx"]], J = [" and ", ", then ", " and then ", ", and ", ". ", ".\n", "; ", ", ", " and also ", ". Then "];
  const cap = (j, s) => /[.\n] ?$/.test(j) ? s[0].toUpperCase() + s.slice(1) : s; let lost = 0, tried = 0; const ex = [];
  const count = (q, want, kind) => { tried++; const got = P.read(q, T), ok = got && got.length === want && got.some(x => x.kind + (x.fmt ? "-" + x.fmt : "") === kind); if (!ok) { lost++; if (ex.length < 12) ex.push(`${JSON.stringify(q)}\n    -> ${show(got)}`); } };
  for (const a of A) for (const [f, k] of F) for (const j of J) { count(a + j + cap(j, f), 2, k); for (const b of A) if (b !== a) for (const j2 of J) count(a + j + cap(j, b) + j2 + cap(j2, f), 3, k); }
  console.log(`${tried - lost} of ${tried} combined prompts keep every job`); if (lost) { bad++; ex.forEach(x => console.log("LOST " + x)); } n++; }
/* every question of the bank (eval/bank/questions) is one question: none may be cut in two */
{ const { readdirSync, readFileSync } = await import("node:fs"), dir = new URL("./eval/bank/questions/", import.meta.url), seen = new Set();
  for (const f of readdirSync(dir)) { const q = JSON.parse(readFileSync(new URL(f, dir), "utf8")); if (seen.has(q.question)) continue; seen.add(q.question); is(q.question, "null", ["pdf", "jpg", "png", "txt"].includes(q.type) ? D : T); } }
console.log(`${n - bad} of ${n} prompts read as meant`); process.exit(bad ? 1 : 0);
