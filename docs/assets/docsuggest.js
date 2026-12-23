/* Data AI Studio: what kind of document this is, and questions worth asking of it. Read from the document itself, on this device.

   Kind: from how the document is built (an abstract and a reference list; a name with contact details over section titles;
   "Dear" and "Sincerely"), not from how often a word such as "skills" or "experience" turns up. A clue counts once however
   often it is repeated. When nothing is clear it is "a document": no guess.
   Questions: made only from what is in the text, in this order: terms it defines, its own section titles, the topics it keeps
   coming back to, and the figures it really holds. None is shown unless its words are found in the document (ask()).
   DocSuggest.kind(d), .ask(d, n), .holds(d, question). d = { name, pages, words, format, label }. No dependencies. */
const DocSuggest = (() => {
  const STOP = new Set("saw seen show shows shown found find finds said says increase increased decrease decreased the a an and or but nor of to in on at for with by from as is are was were be been being am this that these those it its you your we our us i my me he she they them their his her him who whom whose which what when where why how will would shall should can could may might must has have had do does did not no yes if then than so such any all each per into onto over under about after before between during also both either neither only just more most much many few less least other another same own very too out up down off again further once here there because while through against until above below across within without upon via et al eg ie etc vs fig figure table section chapter page pages pp appendix eq equation ref see let given using used use based new one two three four five six seven eight nine ten first second third however therefore thus hence since whether every some our case set number example different same general like get got make made well even still often way ways part parts".split(" "));
  const SAID = new Set("author authors author's authors' analysis's source sources note notes calculation calculations license copyright press university journal volume accessed retrieved available https http www doi com org".split(" "));       // captions and references, not topics
  const GENERIC = /^(abstract|introduction|contents?|table of contents|references?|bibliography|works cited|acknowledge?ments?|appendix( [a-z])?|appendices|index|notes?|footnotes?|summary|overview|background|preface|foreword|figures?|tables?|list of (figures|tables)|keywords?|key words|disclaimer|copyright|title|author(s)?|page|date|introduction and overview|related work|discussion|conclusions?|conclusion and future work|results?|methods?|methodology|(research )?questions?|data|concepts and approach|approach|design|setup|interpretation( and limitations)?|limitations|sources?|what is known|hypotheses|background and related (work|literature)|related work and positioning|author's analysis|acknowledge?ments? of .*)$/;
  const low = s => String(s).toLowerCase(), clean = s => String(s).replace(/\s+/g, " ").trim();
  const flat = d => d._flat || (d._flat = low(d.pages.join("\n")).normalize("NFKC").replace(/(\p{L})-\n(\p{L})/gu, "$1$2").replace(/[’‘]/g, "'").replace(/\s+/g, " "));
  const lines = d => d._lines || (d._lines = d.pages.flatMap((p, i) => p.split(/\r?\n/).map(x => ({ t: clean(x.replace(/^#+\s*/, "")), page: i + 1 })).filter(x => x.t)));
  /* the words of a question that must be in the document: everything but the asking */
  const ASKING = new Set("summarise summarize document paper letter agreement report résumé resume invoice say says said main mean means meant explain describe find findings list key dates date amounts amount figures figure total give gives does study work term terms due reports show define defined definition role need asks ask covered cover covers person role school degree sent signed".split(" "));
  const wordsOf = t => (low(t).normalize("NFKC").replace(/[’‘]/g, "'").match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || []);
  const root = w => (w.length > 5 ? w.replace(/(ies|ing|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w);
  function holds(d, q) { const t = flat(d), w = wordsOf(q).filter(x => !STOP.has(x) && !ASKING.has(x) && x.length > 2); return w.every(x => t.includes(root(x))); }

  /* ---------- kind ---------- */
  function kind(d) {
    const t = flat(d), L = lines(d), first = L.filter(x => x.page === 1), top = low(first.slice(0, 14).map(x => x.t).join("\n")), n = d.words || t.split(" ").length, page1 = low(d.pages[0] || ""), last = low(d.pages.slice(-Math.max(1, Math.ceil(d.pages.length / 2))).join("\n"));
    const title = rx => L.some(x => x.t.length <= 60 && rx.test(low(x.t).replace(/^[\divx]+(\.\d+)*[.)]?\s+/, "").replace(/[:.]$/, "")));       // a line of its own, not a word in a sentence
    const some = (...rx) => rx.filter(r => r.test(t)).length;       // how many different clues, each counted once
    const s = { paper: 0, resume: 0, letter: 0, contract: 0, invoice: 0, transcript: 0, policy: 0 };
    s.paper = (/(^|\n)\s*abstract\b/.test(low(d.pages.slice(0, 2).join("\n"))) ? 3 : 0) + (title(/^(references|bibliography|works cited|literature cited)$/) ? 2 : 0) + (/\bet al\b/.test(t) ? 1 : 0) + (/\b(doi:|doi\.org|arxiv|working paper|preprint|jel codes?|keywords?:)/.test(t) ? 1.5 : 0) + (/\[\d{1,3}(, ?\d{1,3})*\]|\([a-z][\p{L}' -]+(?: et al\.?| and [\p{L}'-]+)?,? (?:19|20)\d\d[a-z]?\)/u.test(t) ? 1.5 : 0) + (/\b(proposition|theorem|lemma|corollary) \d/.test(t) ? 1.5 : 0) + (title(/^(methods?|methodology|materials and methods|results( and discussion)?|related work|literature review|data and methods)$/) ? 1 : 0) + (n > 2500 ? .5 : 0) - (/\b(user|reference|instruction|installation|operating)? ?(manual|user guide|handbook|documentation)\b/.test(top) ? 4 : 0);
    const cvTitles = [/^(education|academic background|qualifications)$/, /^((professional|work|research|employment|relevant|teaching|volunteer) )?(experience|employment|history)$/, /^((technical|core|key|professional|computer) )?(skills|competencies)( (and|&) \w+)?$/, /^((academic|selected|research|personal) )?projects$/, /^(certifications?|awards?|honou?rs( (and|&) awards)?|languages|interests|extracurriculars?( activities)?)$/].filter(title).length;
    const contact = /[\w.+-]+@[\w-]+\.\w+/.test(top) || /linkedin\.com|github\.com/.test(top) || /\+?\d[\d ().-]{8,}\d/.test(top), cvName = /(^|[^a-z])(cv|resume|résumé|curriculum[ _-]?vitae)([^a-z]|$)/.test(low(d.name)) || /curriculum vitae|\brésumé\b|^resume$/m.test(top);
    s.resume = cvTitles >= 2 && (contact || cvName) && (n < 2500 || cvName) ? 3 + cvTitles * .7 + (cvName ? 2 : 0) + (contact ? 1 : 0) : cvName && cvTitles >= 1 ? 3 : 0;
    s.letter = n < 2500 ? (/(^|\n)\s*(dear\b|to whom it may concern)/.test(page1) ? 2.5 : 0) + (/(^|\n)\s*(yours )?(sincerely|faithfully|truly|respectfully|(kind |best |warm )?regards|best wishes)\b/.test(last) ? 2.5 : 0) + (/\b(pleased to|writing to|on behalf of)\b/.test(t) ? .5 : 0) : 0;
    s.contract = some(/\bhereby\b/, /\bherein(after)?\b|\bhereof\b|\bhereto\b/, /\bgoverning law\b|\bgoverned by the laws?\b/, /\bthe part(y|ies)\b/, /\bterminat(e|ion)\b/, /\bshall\b/, /\bin witness whereof\b|\bentire agreement\b|\bseverab/, /\bindemnif/, /\b(landlord|tenant|lessor|lessee|licensor|licensee|employer and)\b/) * .7 + (/\b(agreement|contract|lease|terms (of|and))\b/.test(top) ? 2 : 0);
    s.invoice = (/\b(invoice|receipt|tax invoice|bill to)\b/.test(top) ? 3 : 0) + some(/\bsub-?total\b/, /\b(amount|balance|total) due\b/, /\bunit price\b/, /\b(qty|quantity)\b/, /\binvoice (no|number|#|date)/, /\bbill(ed)? to\b/) * .8; if (n > 1500) s.invoice -= 2;
    s.transcript = (/\b(transcript|course-by-course|credential evaluation|mark ?sheet|grade card|statement of marks)\b/.test(top + " " + low(d.name)) ? 3 : 0) + some(/\b(cumulative )?c?gpa\b/, /\bgrade points?\b/, /\bcredits? (earned|attempted|hours)\b|\bsemester credits\b/, /\bcourse title\b/, /\bsemester\b/) * .8;
    s.policy = (/\b(insurance policy|summary of benefits|policy schedule|certificate of insurance|policy number|policyholder)\b/.test(low(d.pages.slice(0, 2).join(" ")).replace(/\s+/g, " ")) ? 2.5 : 0) + some(/\bdeductible\b/, /\bpremium\b/, /\bthe insured\b|\bpolicyholder\b/, /\bexclusions?\b/, /\bco-?pay(ment)?\b|\bcoinsurance\b/, /\bout-of-pocket\b/, /\bfile a claim\b|\bclaims?\b/) * .6;
    const [a, b] = Object.entries(s).sort((x, y) => y[1] - x[1]); return a[1] >= 3.5 && a[1] - b[1] >= .75 ? a[0] : "other";       // unclear, or two kinds alike: say neither
  }

  /* ---------- what the document itself offers ---------- */
  /* its section titles: numbered ones, or short lines in capitals or title case that are not sentences, names, or running heads */
  function titles(d) {
    const seen = new Map(), out = [], L = lines(d); L.forEach(x => { const k = low(x.t); seen.set(k, (seen.get(k) || 0) + 1); });
    L.forEach((x, i) => {
      const m = /^((?:\d{1,2}(?:\.\d{1,2}){0,2}[.)]?|[IVX]{1,5}\.|[A-Z]\.)\s+)?(.{4,64})$/.exec(x.t); if (!m) return; let t = m[2].replace(/\s*[.·…]{3,}\s*\d*$/, "").replace(/[:.]$/, "").replace(/\s*\([^)]*\)$/, "").trim(); const num = !!m[1], w = t.split(" ");
      if (/\s[-–—]\s/.test(t) || /^(from|why|how|what|when|where|who|which|does|do|did|is|are|can|switch|using|chapter|part|step)\b/i.test(t) || w.length > 8 || w.length < 2 || /[.!?;=<>|@$%{}\[\]\\_/]|https?:|\d{2,}|,\s*$/.test(t) || !/^\p{Lu}/u.test(t) || (/\b(and|of|the|for|to|in|with|a|an|by|or|is|are)$/i.test(t))) return;
      if (/\s\d+$/.test(t) || (seen.get(low(x.t)) || 0) > Math.max(2, d.pages.length * .3)) return;                               // a contents line, or a head repeated on every page
      const caps = t === t.toUpperCase() && /\p{L}{4}/u.test(t), big = w.filter(y => y.length > 3), titled = big.length > 0 && big.every(y => /^\p{Lu}/u.test(y)), next = L[i + 1];
      if (!num && !(caps || (titled && w.length >= 2)) || (!num && x.page === 1 && i < 6)) return;                                 // the first lines are the title and the authors
      if (!num && (!next || next.t.length < 45)) return;                                                                          // a title stands over running text
      if (num && !(next && next.t.length > 30) && !caps && !titled) return;
      const k = low(t); if (GENERIC.test(k) || out.some(o => low(o.t) === k)) return; if (caps) t = t[0] + low(t.slice(1)); out.push({ t, page: x.page, num, at: i });
    });
    return out;
  }
  /* terms it defines */
  function defined(d) {
    const t = d.pages.join("\n").replace(/(\p{L})-\n(\p{L})/gu, "$1$2").replace(/\s+/g, " "), out = [];
    const take = x => { x = clean(x).replace(/^(the|a|an|its|this|our)\s+/i, "").replace(/[“”"'*]/g, ""); const w = x.split(" "); if (w.length >= 2 && w.length <= 4 && x.length >= 4 && x.length <= 40 && /^[\p{L} -]+$/u.test(x) && !w.every(y => STOP.has(low(y))) && !STOP.has(low(w[w.length - 1])) && !STOP.has(low(w[0])) && !out.some(o => low(o) === low(x))) out.push(x); };
    for (const m of t.matchAll(/\bDefinition \d+(?:\.\d+)*\s*[.:]?\s*\(([^)]{3,48})\)/g)) take(m[1]);
    for (const m of t.matchAll(/\b(?:[Ww]e|I) (?:call|term|name|define) (?:this |it |these |them )?(?:as |the |a |an )*[“"]([^”"]{3,40})[”"]/g)) take(m[1]);
    for (const m of t.matchAll(/[“"]([^”"]{3,40})[”"]\s+(?:means|refers to|is defined as|shall mean)\b/g)) take(m[1]);
    for (const m of t.matchAll(/\bdefin(?:e|es|ed) (?:the |an? )?((?:[a-z][a-z-]+ ){0,2}[a-z][a-z-]+) (?:as|to be)\b/g)) take(m[1]);
    const f = flat(d); return out.filter(x => f.split(low(x)).length - 1 >= 2).sort((a, b) => f.split(low(b)).length - f.split(low(a)).length);       // used again after it is defined
  }
  /* the topics it keeps coming back to: phrases of two or three words that repeat, kept whole */
  function topics(d) {
    const cnt = new Map(), pages = new Map(), shape = new Map();
    d.pages.forEach((p, i) => { const text = p.normalize("NFKC").replace(/(\p{L})-\n(\p{L})/gu, "$1$2").replace(/[’‘]/g, "'");
      for (const part of text.split(/[.,;:!?()\[\]{}“”"|•·–—\/=<>+*]|\n\s*\n/)) { const w = part.match(/[\p{L}][\p{L}'-]*|\d[\d.,%]*/gu) || [];
        for (let k = 2; k <= 3; k++) for (let j = 0; j + k <= w.length; j++) { const g = w.slice(j, j + k), l = g.map(low); if (l.some(x => /\d/.test(x) || x.length < 2 || x.endsWith("'s") && k === 2 && x === l[k - 1]) || l.some(x => SAID.has(x)) || STOP.has(l[0]) || STOP.has(l[k - 1]) || (k === 3 && STOP.has(l[1]) && l[1] !== "of") || l[0].length < 3 || l[k - 1].length < 3 || /(ly|ing)$/.test(l[k - 1]) && k === 2 && /ly$/.test(l[k - 1])) continue;
          const key = l.join(" "); cnt.set(key, (cnt.get(key) || 0) + 1); if (!pages.has(key)) pages.set(key, new Set()); pages.get(key).add(i); if (!shape.has(key)) shape.set(key, new Map()); const s = shape.get(key), raw = g.join(" "); s.set(raw, (s.get(raw) || 0) + 1); } } });
    const many = Math.max(3, Math.min(6, Math.round((d.words || 0) / 1500))), spread = Math.min(3, Math.ceil(d.pages.length / 6)), head = low((d.pages[0] || "").slice(0, 1800));
    const often = [...cnt].filter(([k, c]) => c >= many && pages.get(k).size >= Math.max(1, spread)), some = often.filter(([k, c]) => pages.get(k).size <= Math.max(2, d.pages.length * .9) || c > d.pages.length * 1.7), list = (some.length ? some : often)      // about once on every page is a running head; the real subject comes up more often
      .map(([k, c]) => ({ k, c, s: c * (k.split(" ").length === 3 ? 1.35 : 1) * (head.includes(k) ? 1.8 : 1) }));
    return list.filter(x => !list.some(y => y !== x && y.k.includes(x.k) && y.c >= x.c * .6)).sort((a, b) => b.s - a.s).slice(0, 12).map(x => [...shape.get(x.k)].sort((a, b) => b[1] - a[1])[0][0]).map(x => (x === x.toUpperCase() && x.length > 6 ? low(x) : x));
  }

  /* the phrases are found with English small words; in another language only the plain questions are offered */
  const english = d => { const w = wordsOf(flat(d).slice(0, 20000)); return w.length < 40 || w.filter(x => /^(the|of|and|to|in|is|for|that|with|are|on|by|as|was|this|be)$/.test(x)).length / w.length > .07; };

  /* ---------- the questions ---------- */
  const NOUN = { paper: "paper", resume: "résumé", letter: "letter", contract: "agreement", invoice: "invoice", transcript: "transcript", policy: "policy", other: "document" };
  function make(d) {
    if (/^(Code file|Jupyter)/.test(d.format || "")) {
      const src = d.pages.join("\n"), fn = [...new Set([...src.matchAll(/^\s*(?:async\s+)?(?:def|function|class)\s+([A-Za-z_]\w{2,30})/gm), ...src.matchAll(/^\s*([A-Za-z_.][\w.]{2,30})\s*(?:<-|=)\s*function\b/gm)].map(m => m[1]))].filter(x => !/^(__|main$|test_)/.test(x));
      return ["Explain what this code does", ...fn.slice(0, 2).map(x => `What does ${x} do?`), "Are there bugs or risks in it?"];
    }
    const k = d._kind || (d._kind = kind(d)), t = flat(d), out = [`Summarise this ${NOUN[k]}`], used = [], raw = d.pages.join("\n");
    const about = x => { const w = wordsOf(x).filter(y => !STOP.has(y)).map(root); if (!w.length || used.some(u => w.filter(y => u.includes(y)).length >= Math.min(w.length, u.length) * .67)) return false; used.push(w); return true; };       // each question on something new
    const add = (q, topic) => { if (!holds(d, q) || out.includes(q) || (topic && !about(topic))) return; out.push(q); };
    const has = rx => lines(d).some(x => x.t.length <= 48 && rx.test(low(x.t).replace(/[:.]$/, "")));
    /* the plain facts a kind of document exists to give, only where this one gives them */
    if (k === "resume") { if (has(/experience|employment/)) out.push("What experience does it list?"); if (has(/skills|competencies/)) out.push("What skills does it mention?"); if (has(/education|academic background/)) out.push("What education does it list?"); if (has(/projects/)) out.push("What projects does it describe?"); }
    if (k === "letter") { out.push("Who is it from and to?"); if (/\b(please|must|need to|required|sign|return|respond|reply|deadline|no later than)\b/.test(t)) out.push("What do I need to do?"); }
    if (k === "invoice" && /\btotal\b/.test(t)) out.push("What is the total?");
    if (k === "invoice" && /\bdue\b/.test(t)) out.push("When is it due?");
    if (k === "transcript") { if (/\bgpa\b|grade point average/.test(t)) out.push("What is my GPA?"); if (/\bcredits?\b/.test(t)) out.push("Total credits by year"); }
    if (k === "policy") { if (/\bdeductible\b/.test(t)) out.push("What is the deductible?"); if (/\bexclusions?\b|not covered/.test(t)) out.push("What is not covered?"); if (/\bclaims?\b/.test(t)) out.push("How do I make a claim?"); }
    if (k === "contract") { if (/\bterminat/.test(t)) out.push("How can it be terminated?"); if (/\b(rent|deposit|fee|payment|salary)\b/.test(t)) out.push(`What does it say about ${/\b(rent|deposit|fee|payment|salary)\b/.exec(t)[1]}?`); }
    if (k === "paper" && /\b(we (find|show|found)|results|findings|conclusion)\b/.test(t)) out.push("What are the main findings?");
    const D = defined(d), H = titles(d), P = topics(d);
    const q1 = x => `What is ${/^(the|an?)\s/i.test(x) ? "" : "meant by "}${/^[A-Z][a-z]/.test(x) && !/^[A-Z][a-z]+ [A-Z]/.test(x) ? low(x) : x}?`, q2 = x => `What does it say about ${/^[A-Z][a-z]+( [a-z]|$)/.test(x) ? x[0].toLowerCase() + x.slice(1) : x}?`;
    if (k !== "resume" && k !== "invoice" && k !== "transcript" && english(d)) {
      D.slice(0, 1).forEach(x => add(q1(x), x)); P.slice(0, 2).forEach(x => add(q2(x), x)); H.slice(0, 4).forEach(x => add(q2(x.t), x.t)); D.slice(1, 3).forEach(x => add(q1(x), x)); P.slice(2, 8).forEach(x => add(q2(x), x));
    }
    if (/(?:[$€£₹]|\b(?:usd|inr|eur|gbp|rs\.)\s?)\s?\d/i.test(raw)) out.push("List the amounts it gives"); else if ((raw.match(/\b\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \d{4}|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? \d{4}|\b\d{4}-\d\d-\d\d\b/gi) || []).length >= 2) out.push("List the key dates");
    return [...new Set(out)];
  }
  const ask = (d, n = 4) => (d._asks || (d._asks = make(d))).slice(0, n);
  /* questions the AI proposes after reading the document: kept only when the document really holds their words */
  const checked = (d, list) => [...new Set((list || []).map(clean))].filter(q => q.length > 8 && q.length < 90 && holds(d, q) && wordsOf(q).some(w => !STOP.has(w) && !ASKING.has(w) && w.length > 3)).slice(0, 3);
  return { kind, ask, holds, checked, titles, defined, topics };
})();
if (typeof module !== "undefined" && module.exports) module.exports = DocSuggest;
