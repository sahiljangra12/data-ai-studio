/* Data AI Studio: the planner. One prompt can hold several jobs; this reads them all, picks the tool for each, does them in
   order, checks each result, and says plainly which ones are done and which are not.

   Planner.read(text, ctx) -> null (an ordinary single question: the chat answers it as always) or a list of jobs:
     { kind: "ask", text }                         a question or a change to the table, answered by the rest of the studio
     { kind: "code", lang, text }                  code written in Python, R or Stata and run on the table
     { kind: "dashboard", text }                   an interactive dashboard (dash.js)
     { kind: "report" | "slides" | "word" | "latex" | "markdown" | "notebook" }   a document made from the findings
     { kind: "image", fmt }                        the charts just drawn, as picture files
     { kind: "data", fmt }                         the table as a file
     { kind: "look" }                              the first look: rows, data dictionary, quality
   ctx = { kind: "table" | "document", whole: text => true when the studio reads the text as one request }.
   Nothing in a prompt is dropped: a piece this file does not recognise becomes an "ask" job.
   Planner.run(question, jobs, api) does them; api is handed over by chat.js, and every job is a Result (result.js). read() has no dependencies
   (tools/data-ai-studio/check_planner.mjs runs it under Node). */
const Planner = (() => {
  const R = () => (typeof Result !== "undefined" ? Result : require("./result.js"));
  const VERB = "show|make|create|build|draw|plot|chart|graph|give|find|calculate|compute|run|test|compare|regress|predict|forecast|write|generate|export|save|download|summari[sz]e|clean|remove|delete|drop|rename|sort|fill|filter|explain|tell|list|check|analy[sz]e|prepare|convert|add|count|correlate|visuali[sz]e|describe|design|identify|estimate|fit|rank|replace|recommend|suggest|keep|interpret|provide|produce|turn|put|send|get|detect|group|round|merge|do|extract|translate|highlight";
  const ASKW = "what|which|how|why|who|when|where|is|are|does|do|did|can|could|should|will|has|have";
  const ADJ = "(?:(?:an?|the|one|some|my|its|full|short|final|nice|detailed|professional|complete|simple|interactive|good|proper|separate|new|sales|project|typeset|editable|high[- ]quality) )*";
  const FILE = "dashboards?|reports?|pptx?s?|powerpoints?(?: presentation| deck| slides)?|slides?(?: deck)?|slide ?decks?|decks?|presentations?|pdfs?(?: report)?|word(?: document| doc| file| report)?|docx?|latex(?: report| article| file)?|tex file|markdown(?: file)?|(?:jupyter )?notebooks?|ipynb|excel(?: file| sheet| workbook)?|xlsx|csv(?: file)?|images?|pictures?|png|jpe?g|svg";
  const STAT = "total|sum of|average|avg|mean|median|minimum|maximum|highest|lowest|top \\d+|bottom \\d+|number of|share of|percentage of|distribution of|trend|monthly|weekly|yearly|annual|quarterly|correlation|regression|histogram|bar (?:chart|graph)|line (?:chart|graph)|pie chart|scatter ?plot|box ?plot|heat ?map|t-?test|anova|missing values|outliers|duplicates|summary|key findings|forecast|python|r code|stata";
  const START = new RegExp(`^(?:please |also |then |finally |lastly |next |now )*(?:(?:${VERB}|${ASKW})\\b|${ADJ}(?:${FILE})\\b|(?:the |a |an )?(?:${STAT})\\b)`, "i");
  const ACTION = new RegExp(`^(?:please |also |then |finally |lastly |next |now )*(?:${VERB}|${ASKW})\\b`, "i");
  const LANG = { python: /\b(python|pandas)\b/i, r: /\b(?:in|using|with|use|an?|the) r\b(?! ?-?squared| ?²)|\br (?:code|script|program)\b/i, stata: /\b(stata|do-?file)\b/i };

  /* ---------- words out of the way ---------- */
  const lead = s => { let t = s.trim(), was; do { was = t; t = t.replace(/^(?:[-*•▪–]\s+|\(?\d{1,2}[.)]\s+|(?:step|task|job)\s*\d+\s*[:.)-]\s*)/i, "").replace(/^(?:please|pls|kindly|also|and|then|finally|lastly|next|after that|first|firstly|secondly|thirdly|now|ok(?:ay)?|so)\b[,:]?\s+/i, "").replace(/^(?:can|could|would|will) you (?:please |also |kindly )?/i, "").replace(/^(?:i (?:want|need|would like|'d like)|i’d like)(?: you)? to (?=\w)/i, "").replace(/^(?:i (?:also )?(?:want|need|would like)|i’d like)\s+/i, ""); } while (t !== was); return t.replace(/[\s,;:]+$/, "").replace(/(?:,?\s+(?:and|then|also|please))+$/i, "").trim(); };
  const words = s => (s.match(/[\p{L}\p{N}]+/gu) || []).length;
  const CHAT = /^(?:hi|hello|hey|thanks?(?: you)?|thank you(?: so much| very much)?|good (?:morning|afternoon|evening)|ok(?:ay)?|great)\b[\s!.,a-z]{0,20}$/i;
  /* a sentence that only sets the scene ("This is my shop's sales data") */
  const scene = s => /^(?:this|these|it|here|i|we|my|our|the (?:file|data|dataset|table))\b/i.test(s) && !/\?\s*$/.test(s) && /\b(?:is|are|have|has|am|contains?|holds?|uploaded|attached|collected|work|study|got|shows)\b/i.test(s) && !new RegExp(`\\b(?:${FILE}|want|need|should|must)\\b`, "i").test(s.replace(/\b(?:excel|csv|word|pdf)\b/gi, ""));

  /* ---------- one prompt into its pieces ---------- */
  /* pieces that lean on the one before: the test to use, what to report, a question about "it", a context with no request */
  const METHOD = /^(?:please\s+)?(?:(?:use|run|do|perform|apply|try|with|using|give|report|show|include|test|check|state|add)\b\s*)?(?:me\s+)?(?:(?:an?|the|this|that|its|right|correct|appropriate|proper|suitable|statistical|significance|formal|one-?way|two-?way|two-?sample|paired|independent|robust|clustered|95%|and|or|with|for|it|them|welch'?s?)\s+)*(?:tests?|t-?tests?|anova|chi-?squared?(?:\s+tests?)?|kruskal\S*(?:\s+tests?)?|mann\S*(?:\s+\S+)?(?:\s+tests?)?|wilcoxon(?:\s+tests?)?|fisher\S*(?:\s+\S+)*|p-?values?|confidence intervals?|effect sizes?|correlation(?: coefficient)?|standard errors?|significance|r-?squared|statistics?)(?:\s+(?:and|with|or|of)\s+(?:the\s+|its\s+)?(?:p-?values?|confidence intervals?|effect sizes?|significance|r-?squared|means?|standard errors?|difference))*(?:\s+(?:it|this|that|please|too|as well))*[\s?.!]*$/i;
  const OUTPUT = /^(?:what|which|how|is|are|give|show|report)\b.*\b(?:coefficients?|standard errors?|s\.?e\.?|r-?squared|r²|p-?values?|estimates?|significant|intercept)(?=\W|$)/i;      // a question about the model just asked for
  const BARE = /(?:^|\s)(?:the\s+)?(?:mean|average|avg|median|total|sum|minimum|maximum|min|max|highest|lowest|mode|variance|standard deviation|count|number|percentage|share)$/i;
  const CONTEXT = /^(?:at|among|in|for|by|across|within|during|since|after|before|when|if|given|considering|excluding|ignoring|of|on|from|between|over|assuming|controlling|based|looking|only)\b/i;
  const leans = (left, next, doc) => METHOD.test(next) || (BARE.test(left) && !ACTION.test(next) && !/^(?:the |a |an )?(?:trend|histogram|bar|line|pie|scatter)\b/i.test(next) && !/\bto (?:the )?(?:lowest|highest|min|max|minimum|maximum)$/i.test(left)) || /^how many \w+(?: \w+)?$/i.test(left) || (CONTEXT.test(left) && !/\?$/.test(left)) ||
    (!doc && new RegExp(`^(?:${ASKW})\\b`, "i").test(next) && /\b(?:it|they|them|its|their|that|those|this one|ones)\b/i.test(next) && !/\?\s*$/.test(left));
  function pieces(text, doc) {
    const keep = [], hide = s => s.replace(/"[^"\n]*"|“[^”\n]*”|`[^`\n]*`/g, m => { keep.push(m); return `\u0001${keep.length - 1}\u0001`; }), back = s => s.replace(/\u0001(\d+)\u0001/g, (_, i) => keep[+i]);
    const hard = hide(String(text)).replace(/\r/g, "").replace(/\b(vs|etc|e\.g|i\.e|no|approx|dept|dr|mr|mrs|st)\.(?=\s)/gi, "$1").replace(/\b([A-Z])\.(?=[A-Z]\.)/g, "$1").replace(/\b(U ?[SK])\.(?=\s+[a-z])/g, "$1").replace(/^[ \t]*\(?\d{1,2}[.)]\s+/gm, "").replace(/([.;,?!]\s+)\(?\d{1,2}[.)]\s+(?=[A-Za-z])/g, "$1\n").split(/\n+|;\s+|(?<=\?)\s+(?!(?:please )?(?:test|check|run|verify) (?:it|this|that|the (?:right|correct|appropriate)))|(?<=[a-z0-9)\]%\u0001])[.!]+\s+(?=[A-Za-z0-9(\u0001-])/i).flatMap(s => /\s\(?2\)\s/.test(s) ? s.split(/\s*\(?\b\d{1,2}\)\s+(?=[A-Za-z])/) : [s]);
    const out = [];
    for (const h of hard) {
      const q = /\?\s*$/.test(h) ? "?" : "";
      if (/:\s*$/.test(h) && h.split(" ").length < 14) continue;                                            // "Please do the following:"
      /* joined with "then", "and", or commas: cut only where a new job starts */
      const bits = h.split(/(,?\s+(?:and\s+)?(?:then|after that|afterwards|finally|lastly)\s*,?\s+|,?\s+(?:and\s+also|also|as well as|along with|plus|and)\s+|\s*,\s*|\s+&\s+)/i);
      let cur = bits[0];
      for (let i = 1; i < bits.length; i += 2) {
        const join = bits[i], next = bits[i + 1] || "", strong = /then|after that|afterwards|finally|lastly/i.test(join), L = lead(cur), N = next.trim();
        const own = new RegExp(`^(?:the |a |an )?(?:${STAT})\\b.*\\b(?:by|of|over|for|per|across)\\b`, "i").test(N) || new RegExp(`^(?:the |a |an )?(?:trend|monthly|weekly|yearly|quarterly|histogram|bar|line|pie|scatter)\\b`, "i").test(N);
        const pair = /\b(?:between|compare|versus|vs|relationship|correlat\w*|of both)\b[^,]*$/i.test(L) && !/\b(?:compare|versus|vs)\b.*\b(?:across|by|per)\b/i.test(L), cols = /\b(?:regress|against|controlling for|group(?:ed)? by|sort(?:ed)? by|columns?)\b[^,]*$/i.test(L) && !own;
        const listy = (pair || cols) && !ACTION.test(N) && !new RegExp(`^${ADJ}(?:${FILE})\\b`, "i").test(N);
        const made = new RegExp(`\\b(?:${FILE})\\b`, "i").test(N) && new RegExp(`^${ADJ}(?:${FILE})\\b`, "i").test(N);
        const noun = !ACTION.test(N) && new RegExp(`^(?:the |a |an )?(?:${STAT})\\b`, "i").test(N);
        const pron = /^(?:test|check|run|verify) (?:it|this|that|them|the (?:right|correct|appropriate) (?:statistical )?test)\b[^a-z]*$/i.test(N);
        const enough = L.split(/\s+/).length >= 1 && (START.test(L) || words(L) > 2);
        /* "what drives sales and is it significant" cuts; "rows where region is East and units are over 5" does not */
        const cond = /\b(?:where|with|when|if|whose|that)\b/i.test(L) && new RegExp(`^(?:${ASKW})\\b`, "i").test(N) && !/^(?:what|which|how|why|who|when|where)\b/i.test(N);
        const aux = /^(?:is|are|does|do|did|can|could|has|have|will|should|test|chart|graph|count|group|rank|get|list|check|do)\s*$/i.test(N.split(/\s+/).slice(0, 2).join(" ")) && words(N) < 2;
        if (enough && !leans(L, lead(N), doc) && !listy && !pron && !cond && !aux && (START.test(N) && (ACTION.test(N) || made || noun) || (strong && words(N) > 1))) { out.push([cur, q && !ACTION.test(cur) ? "" : ""]); cur = next; }
        else cur += join + next;
      }
      out.push([cur, q]);
    }
    const list = out.map(([s, q]) => lead(s) + (q && !/\?$/.test(s.trim()) ? q : "")).map(s => s.trim()).filter(s => words(s) > 0), done = [];
    /* across sentences: "Is income different across type? Run a test." is one question */
    for (const s of list) { const was = done[done.length - 1]; if (was && (METHOD.test(s) || OUTPUT.test(s) && /\b(?:regress\w*|model|logit|probit|ols|fit)\b/i.test(was) || /^(?:which|who|what)(?: one)? (?:has|have|had|is|was|are) (?:the )?\w+\?*$/i.test(s) || CONTEXT.test(was) && !START.test(was) && words(was) < 9 && !/\?$/.test(was))) done[done.length - 1] = /[?.!,]$/.test(was) ? `${was} ${s}` : `${was}. ${s}`; else done.push(s); }
    return done.map(back);
  }

  /* ---------- what a piece asks for ---------- */
  const has = (s, re) => new RegExp(`\\b(?:${re})\\b`, "i").test(s);
  const MAKE = /\b(?:make|create|build|design|generate|prepare|write|give|get|produce|export|save|download|convert|turn|put|send|provide|want|need|as|into|in|do|show)\b/i;
  /* the subject of a document: "a report on revenue by region" -> "revenue by region" */
  function topic(s) {
    const m = /\b(?:dashboards?|reports?|pptx?|powerpoint(?: presentation| deck| slides)?|slides?(?: deck)?|decks?|presentations?|pdf(?: report)?|word(?: document| doc| file| report)?|docx?|latex(?: report| article)?)\b\s*(?:file\s*)?(?:on|about|of|for|showing|with|that shows?|which shows?|covering|including|containing|to show|from|based on)\s+(.+)$/i.exec(s);
    if (!m) return "";
    const t = m[1].replace(/[?.!\s]+$/, "").replace(/^(?:the|my|this|all|these|those)\s+/i, "");
    return /^(?:it|this|that|these|those|them|me|us|everything|all|(?:whole |entire |full |uploaded )*(?:data(?:set| set)?|file|table|results?|findings?|analysis|analyses|above|document|same|charts?|graphs?|key findings|insights|conversation|chat|(?:my |our )?(?:boss|manager|professor|client|team|class))(?: above| so far| and (?:charts?|graphs?|tables?|results?|findings?))*)$/i.test(t) || /^(?:my|our|a|the)?\s*(?:boss|manager|professor|client|team|class|meeting|supervisor|teacher)\b/i.test(t) ? "" : t;
  }
  function classify(s, ctx) {
    const t = s.replace(/[?.!\s]+$/, ""), asked = /^(?:what|which|why|who|when|where|how|does|did|is|are)\b/i.test(t);
    if (/^\s*(?:sql\s*:|select\b|with\b.+\bselect\b)/i.test(s)) return [{ kind: "ask", text: s }];
    const table = ctx.kind === "table";
    if (!asked) {
      const lang = has(t, "code|script|program|do-?file") || /\b(?:in|using|with|use) (?:python|pandas|stata|r)\b/i.test(t) || /^(?:python|stata|r)\b/i.test(t) ? Object.keys(LANG).find(k => LANG[k].test(t)) || (/\b(?:write|give|show|generate|create|make)\b.*\bcode\b/i.test(t) ? "python" : null) : null;
      if (lang && table && !has(t, "notebook|ipynb")) return [{ kind: "code", lang, text: t.replace(/\s*\b(?:in|using|with|use) (?:python|pandas|stata|r)\b(?: code)?/i, "").replace(/^(?:please )?(?:write|give me|show me|generate|create|make)\s+(?:me\s+)?(?:an?\s+|the\s+|some\s+)?(?:python |pandas |r |stata )?(?:code|script|program|do-?file)\s*(?:to|for|that|which)?\s*/i, "").trim() || t, said: t }];
      const about = topic(t), first = about && table ? subjects(about) : [];
      if (has(t, "dashboards?")) return [{ kind: "dashboard", text: about || "" }];
      if (has(t, "pptx?s?|powerpoints?|slides?|slide ?decks?|decks?|presentations?") && MAKE.test(t + " as") && !/\bslide \d/i.test(t)) return [...first, { kind: "slides" }];
      if (has(t, "latex|tex file") && (has(t, "report|article|file|paper|document") || words(t) <= 4)) return [...first, { kind: "latex" }];
      if (has(t, "word|docx?") && (has(t, "document|doc|docx|file|report") || /\b(?:in|as|to|into) word\b/i.test(t) || words(t) <= 3)) return [...first, { kind: "word" }];
      if (has(t, "markdown")) return [...first, { kind: "markdown" }];
      if (has(t, "notebooks?|ipynb")) return [{ kind: "notebook" }];
      /* a chart as a picture: draw it if the words describe one, then save it */
      if (has(t, "images?|pictures?|png|jpe?g|svg|photo") && !has(t, "describe|read") && (has(t, "charts?|graphs?|plots?|figures?|histogram|visuals?|save|export|download|as|it|them") || words(t) <= 3)) {
        const draw = t.replace(/^(?:save|export|download|give(?: me)?|get|send|make|create)\s+(?:an?\s+|the\s+|me\s+)*(?:images?|pictures?|png|jpe?g|svg)\s+(?:files?\s+)?(?:of|for|with|showing)\s+/i, "").replace(/\s*(?:,|and)?\s*(?:save|export|download)?\s*(?:it|them|this|that)?\s*\b(?:as|in|to|into)\s+(?:an?\s+|the\s+)*(?:high[- ]quality\s+)?(?:images?|pictures?|png|jpe?g|svg)\b(?:\s+(?:files?|format|image|picture))*/i, "").replace(/^(?:save|export|download|give me|get|send)\s+/i, "").trim();
        const real = has(draw, "charts?|graphs?|plots?|histogram|scatter|trend|by|over|against|distribution") && words(draw.replace(/\b(?:the|all|this|that|these|those|my|charts?|graphs?|plots?|figures?|images?|above|every|each|of|it|them)\b/gi, "")) > 0;
        const fmt = has(t, "svg") ? "svg" : "png", pic = { kind: "image", fmt };
        return real ? [{ kind: "ask", text: has(draw, "charts?|graphs?|plots?|histogram|scatter|trend") ? draw : "chart of " + draw, chart: true }, pic] : [pic];
      }
      if (/\b(?:save|export|download|give|get|convert|send|as|make)\b/i.test(t) && has(t, "excel|xlsx|csv|json|stata file|dta|ods|spreadsheet") && !has(t, "column|columns|formula|report")) return [{ kind: "data", fmt: has(t, "csv") ? "csv" : has(t, "json") ? "json" : has(t, "dta|stata file") ? "dta" : has(t, "ods") ? "ods" : "xlsx" }];
      if (has(t, "reports?|pdfs?") && MAKE.test(t + " as") || new RegExp(`^${ADJ}(?:reports?|pdfs?(?: report)?)\\b`, "i").test(t)) return [...first, { kind: "report" }];
      if (table && /\b(?:first look|data dictionary|data quality (?:report|overview)|overview of (?:the |my |this )?(?:data(?:set)?|table|file))\b/i.test(t) && words(t) <= 9) return [{ kind: "look" }];
    }
    /* "clean the data": what is safe to change is changed, and the rest is reported, never guessed at */
    if (table && /^(?:clean|tidy)(?: up)?(?: (?:the|my|this|all|whole))*(?: (?:data(?:set)?|table|file|it))?$/i.test(t)) return [{ kind: "ask", text: "Remove duplicates" }, { kind: "ask", text: "Is anything wrong with this data?" }];
    return [{ kind: "ask", text: s, ...(has(t, "charts?|graphs?|plots?|histogram|scatter ?plot|draw|visuali[sz]e") && !asked ? { chart: true } : {}) }];
  }
  /* "total revenue by region, monthly trend and top 5 products" -> three questions */
  function subjects(t) { return pieces(t).map(x => ({ kind: "ask", text: x, for: true })); }

  /* "total revenue and average units by region": the grouping belongs to both */
  function share(list) {
    const BY = /\b(?:by|per|for each|across)\s+[\p{L}\p{N}_ ]{2,40}$/iu, bare = s => new RegExp(`^(?:(?:show|give|find|calculate|compute|get|tell)(?: me| us)?\\s+)?(?:the\\s+)?(?:total|average|avg|mean|median|sum of|minimum|maximum|highest|lowest|number of)\\b`, "i").test(s);
    for (let i = list.length - 2; i >= 0; i--) { const a = list[i], b = list[i + 1]; const m = b.kind === "ask" && BY.exec(b.text.replace(/[?.!]+$/, "")); if (a.kind === "ask" && a.joined && m && bare(a.text) && bare(b.text) && !ACTION.test(b.text) && !BY.test(a.text) && !/\b(?:over|in|where|for|during)\b/i.test(a.text)) a.text = a.text.replace(/[?.!]+$/, "") + " " + m[0]; }
    return list;
  }
  const LATE = new Set(["report", "slides", "word", "latex", "markdown", "notebook"]);

  function read(text, ctx) {
    const src = String(text || "").trim(); if (!src || !ctx || !ctx.kind || src.length > 6000) return null;
    if (/^\s*(?:sql\s*:|select\b|with\b.+\bselect\b|=)/i.test(src) || /```/.test(src)) return null;
    let parts = pieces(src, ctx.kind === "document");
    if (parts.length > 1) parts = parts.filter(p => !CHAT.test(p) && !scene(p));
    if (!parts.length) return null;
    const whole = parts.length > 1 && !new RegExp(`\\b(?:${FILE})\\b`, "i").test(src) && ctx.whole && ctx.whole(src);
    if (whole) return null;                                                 // the studio already reads this as one request
    /* a file asked for at the end of a longer piece never swallows the work before it: "sort by revenue and export as csv" */
    parts = parts.flatMap(p => { const j = classify(p, ctx); if (j[j.length - 1].kind === "ask" || j[j.length - 1].kind === "code") return [p]; const m = new RegExp(`^(.+?),?\\s+(?:and|then|and then|,)\\s+((?:(?:also|then|finally)\\s+)?(?:${VERB})\\b.*)$`, "i").exec(p); return m && START.test(m[1]) && classify(m[1], ctx).every(x => x.kind === "ask") && classify(m[2], ctx).some(x => x.kind !== "ask") ? [m[1], m[2]] : [p]; });
    let jobs = parts.flatMap(p => classify(p, ctx).map((j, i) => ({ ...j, joined: i === 0 })));
    jobs = share(jobs).map(({ joined, ...j }) => j);
    /* the same document asked for twice in one prompt is one job; documents are made last, from everything found before */
    const seen = new Set(); jobs = jobs.filter(j => { if (j.kind === "ask" || j.kind === "code") return true; const k = j.kind + (j.fmt || "") + (j.text || ""); if (seen.has(k)) return false; seen.add(k); return true; });
    jobs = [...jobs.filter(j => !LATE.has(j.kind)), ...jobs.filter(j => LATE.has(j.kind))];
    if (jobs.length === 1 && jobs[0].kind === "ask") return null;
    /* "create ratio = a / b and regress y on ratio": the studio does a new column and what is asked of it as one request */
    if (jobs.length === 2 && jobs.every(j => j.kind === "ask") && /^(?:create|make|generate|gen|add|compute|define)\b[^=]{0,60}=|^(?:turn|convert|make|put) (?:this|it|that) (?:in)?to (?:a |the )?(?:table|data)/i.test(jobs[0].text)) return null;
    return jobs.slice(0, 20);
  }

  /* ---------- the name of a job in the checklist ---------- */
  const TITLE = { dashboard: "Interactive dashboard", report: "Report (PDF)", slides: "Slides (PowerPoint)", word: "Word document", latex: "LaTeX article", markdown: "Markdown file", notebook: "Notebook (.ipynb)", look: "First look at the data" };
  const FMT = { xlsx: "Excel", csv: "CSV", json: "JSON", dta: "Stata", ods: "OpenDocument" }, NAME = { python: "Python", r: "R", stata: "Stata" };
  const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const title = j => j.kind === "ask" ? cap(j.text.length > 90 ? j.text.slice(0, 89) + "…" : j.text) : j.kind === "code" ? `${NAME[j.lang]} code: ${j.text.slice(0, 80)}` : j.kind === "data" ? `The table as ${FMT[j.fmt]}` : j.kind === "image" ? `Charts as ${j.fmt.toUpperCase()} images` : TITLE[j.kind];

  /* ---------- did an answer really answer? ---------- */
  const FAILED = /needs an AI model|I could(?:n.t| not) (?:verify|calculate|work|find|tell|answer|explain|complete)|can.t work this one out|could not (?:be (?:made|fitted|worked)|run|answer|look)|There is no column|no column called|Please (?:specify|give the column|include)|services? (?:are|is) (?:all )?busy|is unavailable|which is off|switched off under|Ask a question about your table first|Try asking|Try a shorter|does not mention|What should go in\?|[Nn]othing was changed|did you mean one of|Something went wrong|Stopped\./i;
  const reason = t => { const s = String(t || "").replace(/\*\*|`|(?<!\w)_|_(?!\w)/g, "").replace(/\s+/g, " ").trim(), at = s.search(FAILED), from = at < 0 ? s : s.slice(Math.max(0, s.lastIndexOf(". ", at) + (s.lastIndexOf(". ", at) < 0 ? 0 : 2))); return (/^.{0,180}?[.!?](?=\s|$)/.exec(from) || [from.slice(0, 160)])[0]; };

  /* ---------- doing them ---------- */
  /* every job comes back as a Result (result.js): ok with { text, el, files, links, note, care }, or a code and a reason.
     An answer whose own words say it did not answer is a failure too. */
  const settle = r => R().then(r, v => (v.text !== undefined && FAILED.test(v.text) ? R().err("no-answer", reason(v.text)) : r));
  /* A plan that has run, as a frozen record: what was asked, the jobs (so it can run again), and for each step its tool, its
     outcome and the size of the table before and after. api.table() gives the open table; tables are never changed in place, so
     "undo the whole plan" is going back to the very table it began with (chat.js keeps that one). */
  const TOOL = { dashboard: "Dashboard builder", report: "Report builder", slides: "Slide builder", word: "Word writer", latex: "LaTeX writer", markdown: "Markdown writer", notebook: "Notebook writer", image: "Chart export", data: "Table export", look: "Data overview" };
  const VIA = { builtin: "Calculated in the studio", hosted: "Cloud AI", local: "AI on this device", own: "AI on this device" };
  const size = t => (t ? Object.freeze({ rows: t.n, cols: t.cols.length }) : null);
  const step = (job, r, was, now) => Object.freeze({ title: title(job), kind: job.kind, tool: job.kind === "ask" ? (r.ok && VIA[r.value.via]) || "The studio" : job.kind === "code" ? `${NAME[job.lang]}, run on this device` : TOOL[job.kind], ok: r.ok, why: r.ok ? r.value.care || "" : r.why, before: size(was), after: size(now), changed: !!was && was !== now });
  const record = (question, jobs, steps) => Object.freeze({ question, jobs: Object.freeze(jobs.map(j => Object.freeze({ ...j }))), steps: Object.freeze(steps), changed: steps.some(x => x.changed) });
  const dims = z => `${z.rows.toLocaleString("en-US")} rows × ${z.cols} columns`;
  /* what a step did, in one line */
  const effect = x => !x.ok ? `Not done: ${x.why}` : !x.changed ? "The table was not changed." : x.before.rows === x.after.rows && x.before.cols === x.after.cols ? `Changed the table (still ${dims(x.after)}).` : `Changed the table from ${dims(x.before)} to ${dims(x.after)}.`;
  const STOPPED = why => R().err("stopped", why);
  async function run(question, jobs, api) {
    const many = jobs.length > 1, list = many ? api.checklist(jobs.map(title)) : null, done = [], files = [], links = [], steps = [], table = () => (api.table ? api.table() : null);
    for (let i = 0; i < jobs.length; i++) {
      if (api.stopped()) { jobs.slice(i).forEach(j => { const r = STOPPED("Stopped before it began."); done.push(r); steps.push(step(j, r, table(), table())); }); break; }
      if (list) list.set(i, "run");
      const was = table();
      let r = settle(await R().run(() => api.do(jobs[i], { many, before: done, files, jobs })));
      if (!r.ok && r.more !== undefined) { if (api.stopped()) r = STOPPED("Stopped."); else console.warn("job", jobs[i].kind, r.more); }
      if (r.ok) { files.push(...(r.value.files || [])); links.push(...(r.value.links || [])); }
      done.push(r); steps.push(step(jobs[i], r, was, table()));
      if (list) list.set(i, r.ok ? (r.value.care ? "care" : "done") : "bad", r.ok ? r.value.care || "" : r.why);
    }
    const plan = record(question, jobs, steps);
    api.finish({ many, titles: jobs.map(title), done, files, links, plan });
    return { done, files, links, plan };
  }
  return { read, run, effect, title, pieces, failed: t => FAILED.test(t), reason };
})();
if (typeof module !== "undefined") module.exports = Planner;
