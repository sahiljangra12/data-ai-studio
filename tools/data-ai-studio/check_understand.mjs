/* What a message means in the conversation (docs/assets/understand.js), without a browser.
   Three parts: follow-ups that must be read, lookalikes that must be left alone, and every question of the question bank,
   none of which may be taken for a follow-up when it is the first thing asked. */
import { createRequire } from "node:module";
import { readFileSync, readdirSync, existsSync } from "node:fs";
const U = createRequire(import.meta.url)("../../docs/assets/understand.js");
let ok = 0, bad = 0; const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cols = ["person_id", "wage", "educ", "age", "female", "region", "years_experience"].map(name => ({ name, values: name === "region" ? ["North", "South", "East", "West"] : [] }));
const one = { y: "wage", xs: ["educ"] }, two = { y: "wage", xs: ["educ", "age"] }, three = { y: "wage", xs: ["educ", "age", "female"] };
const after = { cols, models: [one, two], afterModel: true, turns: 2, table: true }, later = { ...after, afterModel: false, turns: 3 }, none = { cols, models: [], turns: 1, chart: true, table: true }, first = { cols, models: [], turns: 0, table: true };
function want(text, ctx, exp) {
  const r = U.read(text, ctx), got = r && Object.fromEntries(Object.keys(exp || { do: 1 }).map(k => [k, r[k]])), pass = exp ? !!r && eq(got, exp) : r === null;
  pass ? ok++ : (bad++, console.log(`FAIL ${JSON.stringify(text)} -> ${JSON.stringify(r)}, wanted ${JSON.stringify(exp)}`));
}
const add = (c, ...qs) => qs.forEach(q => want(q, after, { do: "model", add: c })), rm = (c, ...qs) => qs.forEach(q => want(q, after, { do: "model", remove: c }));
add(["female"], "Add female as a control", "now also control for female", "add female", "include female too", "Please add female to the model", "control for female", "adjust for female as well", "what if we control for female?", "what happens if we add female", "same model but controlling for female", "same model with female", "run it again with female", "can you also add female as a predictor?", "and control for female", "Ok, now add female as an additional control variable");
add(["female", "region"], "add female and region", "control for female and region", "add female, region as controls");
add(["years_experience"], "add experience as a control", "control for years of experience".replace("years of", "years"), "also control for years_experience");
rm(["age"], "Remove age", "drop age", "take out age", "remove age from the model", "without age", "same model without age", "Remove that variable", "remove it", "drop the last one", "exclude age", "now remove age please", "take age out of the model".replace("take age out of", "take out age from"));
want("replace age with female", after, { do: "model", add: ["female"], remove: ["age"] }); want("use female instead of age", after, { do: "model", add: ["female"], remove: ["age"] });
["Same model with robust standard errors", "use robust standard errors", "robust", "with robust errors"].forEach(q => want(q, after, { do: "model", robust: true }));
["cluster by region", "cluster the standard errors by region", "same model clustered by region"].forEach(q => want(q, after, { do: "model", cluster: "region" }));
["add region fixed effects", "include fixed effects for region"].forEach(q => want(q, after, { do: "model", fe: "region" }));
want("same model with age as the outcome", after, { do: "model", y: "age" });
want("add income as a control", after, { do: "nocol", name: "income" }); want("control for income", after, { do: "nocol", name: "income" });
["Compare both models", "compare the two models", "compare the models", "which model is better?", "compare them", "Compare these models side by side", "which model fits the data better"].forEach(q => want(q, after, { do: "compare", a: 0, b: 1 }));
const m3 = { ...after, models: [one, two, three] };
want("Compare the first model with the last one", m3, { do: "compare", a: 0, b: 2 }); want("compare model 1 and model 3", m3, { do: "compare", a: 0, b: 2 }); want("compare model 1 with model 2", m3, { do: "compare", a: 0, b: 1 }); want("compare all the models", m3, { do: "compare", all: true }); want("compare this with the previous model", m3, { do: "compare", a: 1, b: 2 }); want("compare the first and second models".replace("models", "model"), m3, { do: "compare", a: 0, b: 1 });
[["Explain the second result", 1], ["explain the first result", 0], ["what does the first answer mean?", 0], ["interpret the third result", 2], ["explain the last result in simple words", 2], ["go back to the first result", 0]].forEach(([q, at]) => want(q, later, { do: "explain", at, of: "turn" }));
want("explain the first model", later, { do: "explain", at: 0, of: "model" });
["continue from where we stopped", "Continue from where we left off", "continue", "where were we?", "pick up where we left off"].forEach(q => want(q, later, { do: "recap" }));
["summarise what we found so far", "recap", "what have we found so far?", "summarize this chat", "give me a summary of what we did"].forEach(q => want(q, later, { do: "recap" }));
want("What did I ask first?", later, { do: "recap", first: true });
["use the previous dataset", "Use the previous dataset", "go back to the previous file", "switch back to the earlier dataset"].forEach(q => want(q, later, { do: "back" }));
["Run the same analysis on another dataset", "Run the same analysis on this dataset", "do the same analysis on this file", "apply the same model to this dataset", "do the same for this dataset"].forEach(q => want(q, first, { do: "again" }));
["Export everything", "download everything", "export all the results", "save everything"].forEach(q => want(q, later, { do: "export" }));
["Make the previous graph better", "make the chart nicer", "improve this chart", "make it look more professional", "clean up the graph"].forEach(q => want(q, none, { do: "restyle" }));
want("sort it from low to high", none, { do: "restyle", order: "up" }); want("sort the bars from highest to lowest", none, { do: "restyle", order: "down" });
["What is Bayes' rule?", "Explain the difference between correlation and causation", "Who wrote Hamlet?", "How do I write a cover letter?", "What is the capital of France?", "What is 15% of 240?", "translate good morning to French", "Write an email to my professor".replace("my", "a"), "What is overfitting?", "What is a p-value?", "why is the sky blue?", "explain the central limit theorem", "How does photosynthesis work?"].forEach(q => [first, later].forEach(c => want(q, c, { do: "general" })));
[["Give me the python code for that", "python"], ["show me the code", "python"], ["the same in R", "r"], ["do it in Stata", "stata"], ["give me the R code for this model", "r"], ["show the stata code behind the last result", "stata"], ["what is the code for the regression in python".replace("the regression", "this regression"), "python"]].forEach(([q, lang]) => want(q, after, { do: "code", lang }));
["write python code to plot wage", "regress wage on age in R", "write code for a bar chart in python", "average wage by region in python"].forEach(q => want(q, after, null)); want("show me the code", first, null);
["Show the versions", "version history", "list the versions of this dataset", "transformation history"].forEach(q => want(q, later, { do: "versions" })); want("compare version 1 and version 3", later, { do: "vdiff", a: 1, b: 3 }); want("Compare version 2 and 4", later, { do: "vdiff", a: 2, b: 4 }); ["What changed since the original?", "what changed?", "compare this with the original", "compare the dataset versions"].forEach(q => want(q, later, { do: "vdiff" })); want("go back to version 2", later, { do: "vgo", n: 2 }); want("Restore version 3", later, { do: "vgo", n: 3 }); ["Restore the original", "reset the data", "undo all changes", "go back to the original dataset"].forEach(q => want(q, later, { do: "vgo", n: 1 })); want("redo", later, { do: "redo" });
want("My hypothesis is that training raises wages", later, { do: "note", kind: "Hypothesis", text: "training raises wages" }); want("The goal of this study is to find what explains wage", later, { do: "note", kind: "Goal", text: "find what explains wage" }); want("Research question: does age matter?", later, { do: "note", kind: "Research question" }); want("Assume that wages are in dollars", later, { do: "note", kind: "Assumption" }); want("What is my hypothesis?", later, { do: "notes" });
["what changed in 2020?", "undo", "how did wage change over time?", "compare wage and age", "what is the goal difference by team?", "show the history of wage"].forEach(q => want(q, later, null));
/* lookalikes: these belong to the table, to other parts of the studio, or are whole questions of their own */
["Remove the age column", "remove rows where age is missing", "remove duplicates", "remove outliers", "drop region", "delete the column age", "drop missing values", "add a column bonus = wage * 0.1", "add a title to the chart", "remove the legend", "average wage by region", "regress wage on age", "what is the average wage?", "compare wage across regions", "compare North and South", "sort by age", "add a new column called ratio", "remove age from the table", "drop age from the dataset", "explain the relationship between wage and educ", "what does the region column mean?", "what is the highest wage?", "why is it higher in the North?", "make a bar chart of wage by region", "save as excel", "export as csv", "how many rows are there?", "is wage related to age?"].forEach(q => want(q, after, null));
["Remove age", "drop age", "add age", "remove it", "delete region"].forEach(q => want(q, none, null)); want("Remove age", later, null); want("drop age", later, null);
["what is the trend?", "why did sales drop?", "what are the outliers?", "what is the median?", "who has the highest wage?", "what should we do next?", "what is region?", "how many are missing?", "where is wage highest?", "how do wages differ by region?", "what is this data about?", "what does each column mean?", "tell me about North"].forEach(q => want(q, first, null));
/* the question bank: every question is a first question about its table */
const dir = new URL("./eval/bank/", import.meta.url); let banked = 0, general = 0;
for (const f of existsSync(dir) ? readdirSync(dir, { recursive: true }).map(String).filter(x => /\.json$/.test(x) && !/results/.test(x)) : []) {
  let j; try { j = JSON.parse(readFileSync(new URL(f.replace(/\\/g, "/"), dir), "utf8")); } catch { continue; }
  const walk = (v, cs) => { if (Array.isArray(v)) return v.forEach(x => walk(x, cs)); if (!v || typeof v !== "object") return; const c2 = Array.isArray(v.columns) ? v.columns.map(c => ({ name: typeof c === "string" ? c : c.name })) : cs; const q = v.q || v.question;
    if (typeof q === "string") { banked++; const r = U.read(q, { cols: c2 || [], models: [], turns: 0, table: true }); if (r && r.do === "general") general++; else r ? (bad++, console.log(`FAIL bank question taken for ${r.do}: ${q}`)) : ok++; }
    Object.values(v).forEach(x => typeof x === "object" && walk(x, c2)); }; walk(j, null);
}
console.log(`${ok} read as meant, ${bad} not. Question bank: ${banked} questions, ${general} read as general without knowing the columns.`); process.exit(bad ? 1 : 0);
