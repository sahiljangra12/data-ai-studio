/* Data AI Studio: understanding. What a message means in this conversation, decided before any word rule looks for columns.

   Understand.read(text, ctx) -> null (an ordinary question: the rest of the studio answers it as always) or one of
     { do: "model", add, remove, y, robust, cluster, fe, said }   change the last model and fit it again
     { do: "nocol", name, near }                       a change to the model that names a column the table does not have
     { do: "compare", a, b } | { do: "compare", all }  two (or all) of the models fitted in this chat, by position
     { do: "explain", at }                             an earlier answer of this chat, by position
     { do: "again" }                                   the earlier file's analysis, on the file that is open now
     { do: "back" }                                    the file that was open before this one
     { do: "recap", first }                            what has been done so far, or the first question
     { do: "restyle", order }                          the last chart, drawn better or in another order
     { do: "export" }                                  everything as files
     { do: "versions" } | { do: "vdiff", a, b } | { do: "vgo", n } | { do: "redo" }   the versions of the table (versions.js)
     { do: "note", kind, text } | { do: "notes" }      a goal, question, hypothesis or assumption to keep with the project
     { do: "code", lang }                              the code behind the last answer, in Python, R or Stata
     { do: "general" }                                 a question that has nothing to do with the open file
   ctx = { cols: [{ name, values }], models: [{ y, xs, cluster, fe }], afterModel, turns, chart, prior, table }
     models: the models of this chat, oldest first; the last one is the current one. afterModel: the last answer was a model.
     turns: how many answers there are; chart: the last answer drew one; prior: an earlier file is known.

   Rules only, no request and no dependency, so tools/data-ai-studio/check_understand.mjs runs it under Node. When it is
   not sure it returns null: a missed follow-up is answered as before, a wrong one would change what the person asked. */
const Understand = (() => {
  const LEAD = /^(?:(?:ok(?:ay)?|now|then|also|and|so|next|please|pls|great|good|thanks?|can you|could you|would you|will you|i want(?: you)? to|i(?:'|’)?d like(?: you)? to|let(?:'|’)?s|just|again)\b[,\s]*)+/i;
  const tidy = s => String(s || "").normalize("NFKC").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
  const bare = s => tidy(s).replace(LEAD, "").replace(/[\s.!?]+$/, "").replace(/,?\s+(?:please|pls|thanks?|too|as well|also)$/i, "").trim();
  const key = s => String(s ?? "").normalize("NFKC").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const NTH = { first: 0, "1st": 0, second: 1, "2nd": 1, third: 2, "3rd": 2, fourth: 3, "4th": 3, fifth: 4, "5th": 4 };
  const LAST = /^(?:last|latest|newest|final|current|this|recent|most recent)$/i, PREV = /^(?:previous|prior|earlier|one before)$/i;

  /* one column, named exactly (its case, spaces and underscores aside), or by a clear shortening; never a guess between two */
  function column(name, cols) {
    let k = key(name).replace(/^(?:the|a|an|my|our|for|variable|column|effect of) /, "").replace(/^(?:the|variable|column) /, "").replace(/ (?:variable|column|variables|columns|dummy|dummies|too|as well)$/, ""); if (!k) return null;
    const same = cols.filter(c => key(c.name) === k); if (same.length) return same[0].name;
    const one = k.replace(/s$/, ""), plural = cols.filter(c => key(c.name).replace(/s$/, "") === one); if (plural.length === 1) return plural[0].name;
    if (k.length < 3) return null;
    const part = cols.filter(c => { const n = key(c.name); return n.split(" ").includes(k) || n.split(" ").includes(one) || (k.length >= 4 && n.startsWith(k)) || (key(c.name).length >= 4 && k.startsWith(key(c.name))); });
    return part.length === 1 ? part[0].name : null;
  }
  const names = s => s.split(/\s*(?:,|;|\+|&|\band\b|\bplus\b)\s*/i).map(x => x.trim()).filter(Boolean);
  function near(name, cols) {
    const k = key(name), dist = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
    const best = cols.map(c => [c.name, dist(k, key(c.name))]).sort((a, b) => a[1] - b[1])[0]; return best && best[1] <= Math.max(1, Math.floor(k.length / 3)) ? best[0] : null;
  }

  /* ---------- a change to the last model ---------- */
  const DATA = /\b(?:columns?|table|data|dataset|data ?set|file|sheet|rows?|records?|cells?|values?|duplicates?|outliers?|where|chart|graph|plot|figure|title|legend|label|axis|colou?r|slides?|report|dashboard|page|section|sentence|paragraph)\b/i;
  const MODELW = /\b(?:model|regression|controls?|covariates?|predictors?|regressors?|independent variables?|explanatory variables?|standard errors?|fixed effects?)\b/i;
  const AS = "(?:\\s+(?:as|like)\\s+(?:an?\\s+|the\\s+)?(?:additional\\s+|extra\\s+|another\\s+)?(?:controls?(?: variables?)?|covariates?|predictors?|regressors?|independent variables?|explanatory variables?))?";
  const TO = "(?:\\s+(?:to|in|into|from|of|out of|in this|for)\\s+(?:the\\s+|this\\s+|that\\s+|my\\s+|our\\s+)?(?:last\\s+|previous\\s+|same\\s+|current\\s+)?(?:model|regression|equation|specification|controls?|predictors?|it))?";
  const ADD = new RegExp(`^(?:add|include|put in|throw in|bring in|control(?:ling)? for|adjust(?:ing)? for|account(?:ing)? for)\\s+(?:in\\s+)?(?:a control for\\s+|controls? for\\s+)?(.+?)${AS}${TO}${AS}$`, "i");
  const RM = new RegExp(`^(?:remove|drop|take out|take away|exclude|leave out|without|omit|get rid of|delete)\\s+(.+?)(?:\\s+(?:as an?\\s+)?(?:controls?|control variable|predictor|covariate))?${TO}$`, "i");
  const SWAP = /^(?:replace|swap|switch|change)\s+(.+?)\s+(?:with|for|by|to)\s+(.+?)(?:\s+in (?:the|this|that) (?:model|regression))?$|^use\s+(.+?)\s+(?:instead of|in place of|rather than)\s+(.+?)(?:\s+in (?:the|this|that) (?:model|regression))?$/i;
  const ITS = /^(?:it|that|this|that one|this one|(?:that|this|the last|the new|the)\s+(?:variable|control|predictor|covariate|term|column)|the last one)$/i;
  function change(t, ctx) {
    const last = ctx.models[ctx.models.length - 1]; if (!last || !ctx.cols.length) return null;
    const says = MODELW.test(t), near2 = ctx.afterModel || says, cut = s => s.replace(/^(?:also|now|then|too)\s+/i, "");
    const all = [last.y, ...last.xs], find = s => column(cut(s), ctx.cols), inModel = s => { const c = column(cut(s), all.map(n => ({ name: n }))); return c && last.xs.includes(c) ? c : null; };
    let m;
    const whatif = /^(?:what (?:happens )?(?:if|about if)|and if|if)\s+(?:we|i|you)\s+(.+)$/i.exec(t); if (whatif) t = whatif[1].replace(/^(?:also|then)\s+/i, "");
    const redo = /^(?:(?:re-?run|run|re-?fit|fit|re-?estimate|estimate|redo|repeat|do|try|use|show)\s+)?(?:it|that|this|(?:the|this|that)\s+(?:same\s+|last\s+|previous\s+)?(?:model|regression)|the same|same(?:\s+(?:model|regression|thing))?)(?:\s+again)?,?\s+(?:but\s+)?(?:now\s+)?(.+)$/i.exec(t);
    if (redo && /^(?:with|without|controlling|control|adjusting|adding|removing|dropping|including|excluding|clustered|cluster|using|robust|for|and)\b/i.test(redo[1])) t = redo[1].replace(/^(?:and|with)\s+(?=(?:robust|cluster|without|controlling|adding|removing))/i, "").replace(/^adding\b/i, "add").replace(/^removing\b/i, "remove").replace(/^dropping\b/i, "drop").replace(/^including\b/i, "include").replace(/^excluding\b/i, "exclude").replace(/^with\s+(?!an?\s)/i, "add ");
    if (/^(?:add|use|with|try|apply|include|make (?:it|them)|)\s*(?:heteroske?dasticity[- ])?robust(?:\s+(?:standard\s+)?errors?|\s+ses?)?$/i.test(t) && near2) return { do: "model", robust: true };
    if ((m = /^(?:add |use |with |try )?(?:the )?(?:(?:standard )?errors? )?cluster(?:ed|ing)?(?: (?:the )?(?:standard )?errors?)? (?:by|on|at)(?: the)? (.+?)(?: level)?$/i.exec(t)) && near2) { const c = find(m[1]); return c ? { do: "model", cluster: c } : { do: "nocol", name: m[1], near: near(m[1], ctx.cols) }; }
    if ((m = /^(?:add|include|use|with|absorb)\s+(?:(.+?)\s+fixed[- ]effects?|fixed[- ]effects?\s+(?:for|by|on|of)\s+(.+))$/i.exec(t))) { const c = find(m[1] || m[2]); return c ? { do: "model", fe: c } : { do: "nocol", name: m[1] || m[2], near: near(m[1] || m[2], ctx.cols) }; }
    if ((m = /^(?:for|with|using)?\s*(.+?)\s+as\s+(?:the\s+)?(?:outcome|dependent(?: variable)?|y|response)(?:\s+(?:instead|variable))*$/i.exec(t)) && near2) { const c = find(m[1].replace(/^(?:use|make|try|set|add)\s+/i, "")); return !c ? { do: "nocol", name: m[1], near: near(m[1], ctx.cols) } : c === last.y ? null : { do: "model", y: c }; }
    if ((m = SWAP.exec(t))) { const from = m[1] ? inModel(m[1]) : inModel(m[4]), to = find(m[2] || m[3]); return from && to && from !== to && !last.xs.includes(to) && to !== last.y && !DATA.test(t.replace(/\bvalue\b/i, "")) ? { do: "model", add: [to], remove: [from] } : null; }
    if ((m = RM.exec(t))) {
      if (DATA.test(m[1].replace(/^(?:that|this|the) column$/i, "it")) || /\b(?:column|table|data|dataset|file)\b/i.test(t.slice(m[0].indexOf(m[1]) + m[1].length))) return null;
      if (ITS.test(m[1].trim())) return near2 && last.xs.length > 1 ? { do: "model", remove: [last.xs[last.xs.length - 1]] } : null;
      const out = names(m[1]).map(inModel); if (!out.length || out.some(x => !x)) return null;      // it is not in the model: then the person means the table
      return near2 ? { do: "model", remove: [...new Set(out)] } : null;
    }
    if ((m = ADD.exec(t))) {
      const what = m[1].trim(), clear = says || /^(?:control|adjust|account)/i.test(t); if (!clear && (!ctx.afterModel || DATA.test(what))) return null; if (DATA.test(what) && !/^(?:the )?(?:value|label|page|section)s?$/i.test(what) && !find(what)) return null;
      const parts = names(what), got = parts.map(find), miss = got.findIndex(x => !x);
      if (miss >= 0) { const whole = find(what); if (whole) return { do: "model", add: [whole] }; if (!clear) return null; if (/^(?:controls?|more controls?|another control|other variables|everything|all)$/i.test(parts[miss])) return null; return { do: "nocol", name: parts[miss], near: near(parts[miss], ctx.cols) }; }
      const add = [...new Set(got)].filter(c => c !== last.y && !last.xs.includes(c)); return add.length ? { do: "model", add } : { do: "model", none: got[0] };
    }
    return null;
  }

  /* ---------- models side by side ---------- */
  const PICK = "(?:(?:the\\s+)?(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|last|latest|current|this|previous|earlier|original)(?:\\s+(?:model|regression|one))?|(?:model|regression)\\s*#?(\\d))";
  const TWO = new RegExp(`^(?:compare|contrast)\\s+${PICK}\\s+(?:with|to|and|against|vs\\.?|versus)\\s+${PICK}$`, "i");
  function which(word, num, n, other) { if (num) return +num - 1; const w = word.toLowerCase(); return w in NTH ? NTH[w] : w === "original" ? 0 : LAST.test(w) ? n - 1 : PREV.test(w) ? (other === n - 1 || other === undefined ? n - 2 : n - 1) : -1; }
  function compare(t, ctx) {
    const n = ctx.models.length, m = TWO.exec(t), modelsNamed = /\b(?:models?|regressions?)\b/i.test(t); if (!n && !modelsNamed) return null;
    if (m && (modelsNamed || ctx.afterModel)) { const a = which(m[1] || "", m[2], n), b = which(m[3] || "", m[4], n, a); return { do: "compare", a: Math.min(a, b), b: Math.max(a, b) }; }
    if (/^(?:compare|contrast)\s+(?:(?:all|all the|all of the|every|all my)\s+(?:the\s+)?(?:\w+\s+)?(?:models?|regressions?)|(?:the\s+)?models?\s+so far)$/i.test(t)) return { do: "compare", all: true };
    if (/^(?:compare|contrast)\s+(?:both|the two|these two|those two|two|these|those|the|my|the last two|our)\s+(?:of\s+)?(?:the\s+|these\s+|those\s+)?(?:\w+\s+)?(?:models?|regressions?)(?:\s+side by side)?$/i.test(t) || /^(?:which|what)\s+(?:of (?:the|these|those) (?:two )?)?(?:models?|regressions?)\s+(?:is|fits?|was|works?|performs?|explains?)\b.*\b(?:better|best|more|stronger)\b.*$/i.test(t) || (n > 1 && ctx.afterModel && /^compare (?:both|them|the two|these two|the two of them)$/i.test(t)) || /^(?:what(?:'s| is) the difference between|how do) (?:the |these |both |those )?(?:two )?(?:models|regressions)(?: differ| compare)?$/i.test(t)) { const x = ctx.models[n - 1], y = ctx.models[n - 2], twin = n > 2 && x.y === y.y && [...x.xs].sort().join("|") === [...y.xs].sort().join("|"); return twin ? { do: "compare", all: true } : { do: "compare", a: n - 2, b: n - 1 }; }      // the last change was only to the standard errors: all of them, not two copies of one
    if (/^(?:compare|contrast) (?:it|this|that|this one|this model)\s+(?:with|to|and|against)\s+(?:the )?(?:previous|last|earlier|other|first|original)(?: (?:one|model|regression))?$/i.test(t) && (modelsNamed || ctx.afterModel)) return { do: "compare", a: /first|original/i.test(t) ? 0 : n - 2, b: n - 1 };
    return null;
  }

  /* ---------- questions about the conversation itself ---------- */
  const RESULT = "(?:results?|answers?|outputs?|findings?|models?|regressions?|analys[ie]s|charts?|graphs?|tables?|tests?|ones?|questions?)";
  function talk(t, ctx) {
    let m = new RegExp(`^(?:explain|interpret|describe|go back to|show(?: me)?|repeat|summari[sz]e|tell me (?:more )?about|what does|what did|what do)\\s+(?:me\\s+)?(?:the\\s+|my\\s+|your\\s+)(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|last|latest|previous|earlier)\\s+${RESULT}(?:\\s+(?:mean|say|show|tell(?: us| me)?|again|to me|in (?:simple|plain|easy) (?:words|terms|english)|simply|in detail))*$`, "i").exec(t);
    if (m && ctx.turns) { const w = m[1].toLowerCase(), about = /\b(models?|regressions?)\b/i.test(t) && ctx.models.length ? "model" : "turn", n = about === "model" ? ctx.models.length : ctx.turns; return { do: "explain", at: w in NTH ? NTH[w] : n - 1, of: about }; }
    if (/^(?:what|which) (?:did i (?:ask|do|say)|was my) (?:you )?(?:first|first question|to begin with|at the start)$|^what was (?:the|my) first question$/i.test(t)) return { do: "recap", first: true };
    if (ctx.turns && /^(?:what|which)(?: questions?)? (?:did|have|had) (?:i|we) (?:ask(?:ed)?|say|said|talk(?:ed)? about|discuss(?:ed)?|do|done)(?: you)?(?: (?:before|earlier|last|just now|previously|so far|before this|until now|last time))?$|^what was (?:the|my) (?:last|previous) question$|^do you remember (?:what (?:i|we) (?:asked|said|did|discussed)|our (?:chat|conversation)|the (?:previous|last|earlier) (?:chat|conversation|question|answer))(?: before| earlier)?$/i.test(t)) return { do: "recap" };
    if (/^(?:continue|carry on|go on|resume|pick up|start again|let us continue)(?: (?:from )?(?:where|from where) (?:we|i|you) (?:stopped|left off|left|were|ended)(?: off)?| from (?:there|here|before|last time)| the (?:analysis|work|project))?$|^where (?:were|are) we(?: up to| at| now)?$|^where did we (?:stop|leave off|end)$/i.test(t) && ctx.turns) return { do: "recap", go: true };
    if (/^(?:recap|(?:give me|show me)? ?(?:a |the )?(?:recap|summary) of (?:what (?:we|you) (?:did|found|have (?:done|found))|this chat|our (?:work|chat|conversation|analysis)|everything (?:we did|so far))(?: so far)?|summari[sz]e (?:what (?:we|you|i)(?:'ve| have)? (?:did|done|found|learn(?:ed|t))|this chat|our (?:work|chat|conversation|findings)|everything (?:we did|so far)|all (?:the )?(?:results|findings))(?: so far)?|what (?:have we|did we) (?:do|did|done|found|find|learn(?:ed|t)?)(?: so far)?)$/i.test(t) && ctx.turns) return { do: "recap" };
    if (/^(?:use|open|go back to|switch(?: back)? to|return to|load|bring back)\s+(?:the |my )?(?:previous|earlier|last|other|first|old) (?:data ?set|data|file|table|spreadsheet)$/i.test(t)) return { do: "back" };
    const HERE = "(?:data ?set|data|file|table|one|spreadsheet)";
    if (new RegExp(`^(?:run|do|repeat|apply|perform|re-?run|make|try)\\s+(?:the |that |this )?(?:same|previous|earlier|last)\\s+(?:analys[ie]s|thing|test|tests|model|regression|steps?|work|question)(?:\\s+(?:on|for|with|to|using|in)\\s+(?:this|the|that|another|a|my|an?other|a different|a new|the new|this new|the other)\\s*(?:new |other |second )?${HERE}?)?(?:\\s+(?:here|again|too))?$`, "i").test(t) && (/\b(?:on|for|with|to|using|here|in)\b/i.test(t) || !ctx.turns)) return { do: "again", other: /\b(?:another|a different|an?other|a new|the other)\b/i.test(t) };
    if (/^(?:do|repeat) (?:the same|this|that|it)(?: thing)? (?:on|for|with|to) (?:this|the|that|another|a|my|the new|this new|a new|a different|the other) (?:new |other )?(?:data ?set|data|file|table|spreadsheet)$/i.test(t)) return { do: "again", other: /\b(?:another|a different|a new|the other)\b/i.test(t) };
    if (/^(?:export|download|save|give me|send me|package|zip)\s+(?:me\s+)?(?:everything|all of it|it all|(?:the |a )?(?:research|replication|project|complete)(?: research)? package|the whole (?:thing|project|analysis)|all (?:the |my |our )?(?:results|files|work|outputs?|analysis|findings))(?:\s+(?:as files|together|to (?:my computer|files?)|so far|in one go|we (?:did|made|have)))*$/i.test(t)) return { do: "export" };
    return null;
  }

  /* ---------- the versions of the table, and what the study is for ---------- */
  function project(t, ctx, whole) {
    const D = "(?:data ?set|data|table|file|sheet)", N = "(?:version\\s*)?#?(\\d{1,2})"; let m;
    if (ctx.table) {
      if (new RegExp(`^(?:(?:show|list|see|view|open|what are)(?: me)?\\s+)?(?:the\\s+|all\\s+(?:the\\s+)?|my\\s+)?(?:${D}\\s+)?(?:versions|version history|change history|transformation history|history of (?:changes|the ${D}))(?:\\s+of\\s+(?:the|this|my)\\s+${D})?$`, "i").test(t)) return { do: "versions" };
      if ((m = new RegExp(`^(?:compare|what(?:'s| is) (?:the )?differen(?:t|ce) between|show (?:the )?differences? between)\\s+versions?\\s*#?(\\d{1,2})\\s+(?:and|with|to|vs\\.?)\\s+${N}$`, "i").exec(t))) return { do: "vdiff", a: +m[1], b: +m[2] };
      if (new RegExp(`^(?:compare\\s+(?:it|this|(?:the|this|my)\\s+(?:current\\s+)?(?:${D}|version))\\s+(?:with|to|and|against)\\s+the\\s+original(?:\\s+(?:${D}|version))?|what (?:has |have (?:i|we|you) )?changed(?:\\s+(?:in|with) (?:the|this|my) ${D})?(?:\\s+(?:since|from) the (?:original|start|beginning)(?: ${D})?)?|compare the (?:${D} )?versions|(?:show|what are) (?:me )?the changes(?: (?:to|in) (?:the|this|my) ${D})?)$`, "i").test(t)) return { do: "vdiff" };
      if ((m = new RegExp(`^(?:go back|switch|roll ?back|return|change back|restore|revert|open|use)(?:\\s+to)?\\s+(?:the\\s+${D}\\s+to\\s+)?version\\s*#?(\\d{1,2})(?:\\s+of the ${D})?$`, "i").exec(t))) return { do: "vgo", n: +m[1] };
      if (new RegExp(`^(?:restore|go back to|return to|revert to|use|open)\\s+(?:the\\s+)?original(?:\\s+(?:${D}|version))?$|^reset\\s+(?:the|this|my)\\s+${D}(?:\\s+to the original)?$|^undo (?:all|every)(?: the| my| of the)? changes?$|^undo everything$`, "i").test(t)) return { do: "vgo", n: 1 };
      if (/^redo(?: (?:that|it|the (?:last )?change))?$/i.test(t)) return { do: "redo" };
    }
    if ((m = /^(?:my|our|the)\s+(?:main\s+|research\s+|working\s+)?(goal|aim|objective|purpose|question|hypothesis)(?:\s+(?:of|for) (?:this|the|my|our) (?:study|project|analysis|research|work))?\s*(?:is|:|=)\s*(?:that\s+|to\s+)?(.{6,300})$/i.exec(whole)) || (m = /^(?:research\s+)?(goal|aim|objective|question|hypothesis)\s*:\s*(.{6,300})$/i.exec(whole))) return { do: "note", kind: /hypoth/i.test(m[1]) ? "Hypothesis" : /question/i.test(m[1]) ? "Research question" : "Goal", text: m[2].trim() };
    if ((m = /^(?:please\s+)?assume(?:\s+that|:)\s+(.{6,300})$/i.exec(whole))) return { do: "note", kind: "Assumption", text: m[1].trim() };
    if (/^what (?:is|was|are|were) (?:my|our|the) (?:(?:research |main )?(?:goals?|aims?|objectives?|questions?|hypothes[ie]s)|assumptions?|project notes)(?: again)?$|^(?:show|list)(?: me)? (?:my |the )?(?:project notes|goals? and (?:hypothes[ie]s|assumptions)|assumptions|hypotheses)$/i.test(t)) return { do: "notes" };
    return null;
  }

  /* ---------- the code behind the last answer ---------- */
  function code(t, ctx) {
    if (!ctx.turns) return null; const L = "(python|pandas|r|stata)", IT = "(?:that|this|it|the above|(?:the |this |that )(?:last |previous |above |same )?(?:results?|answers?|models?|regressions?|analysis|charts?|graphs?|one|output|calculation|table))", lang = m => { const k = (m.slice(1).find(Boolean) || "python").toLowerCase(); return { do: "code", lang: k === "pandas" ? "python" : k }; };
    const m = new RegExp(`^(?:give me|show(?: me)?|write|get|share|see|i (?:need|want)|what(?:'s| is)|(?:can|could) i (?:have|see|get)|export)\\s+(?:me\\s+)?(?:the\\s+|some\\s+)?(?:${L}\\s+)?(?:code|script|syntax|commands?)(?:\\s+in\\s+${L})?(?:\\s+(?:for|behind|of|to (?:do|make|get|reproduce)|used (?:for|in))\\s+${IT})?(?:\\s+in\\s+${L})?$`, "i").exec(t)
      || new RegExp(`^(?:(?:do|run|show(?: me)?|give me|repeat|write)\\s+)?(?:that|this|it|the same(?: thing| model| regression| analysis| results?| table| output| numbers| answer)?)\\s+(?:in|with|using)\\s+${L}(?:\\s+code)?$`, "i").exec(t);
    return m ? lang(m) : null;
  }

  /* ---------- the last chart ---------- */
  function restyle(t, ctx) {
    if (!ctx.chart) return null; const C = "(?:chart|graph|plot|figure|visual|picture|bars?)", IT = `(?:it|this|that|(?:the |this |that |my )?(?:last |previous |above |same )?${C})`;
    if (new RegExp(`^(?:make|get)\\s+${IT}\\s+(?:look\\s+)?(?:much |a (?:bit|lot|little) )?(?:better|nicer|cleaner|clearer|prettier|more (?:beautiful|professional|readable|clear)|professional|publication[- ](?:ready|quality)|look good)$|^(?:improve|polish|beautify|clean up|redraw|fix)\\s+${IT}$`, "i").test(t)) return { do: "restyle" };
    const m = new RegExp(`^(?:sort|order|arrange|rank)\\s+(?:${IT}|the bars|them)\\s*(?:by \\w+\\s*)?(?:from |in )?(low(?:est)? to high(?:est)?|small(?:est)? to (?:large(?:st)?|big(?:gest)?)|ascending(?: order)?|increasing(?: order)?|high(?:est)? to low(?:est)?|(?:large(?:st)?|big(?:gest)?) to small(?:est)?|descending(?: order)?|decreasing(?: order)?)$`, "i").exec(t);
    return m ? { do: "restyle", order: /^(?:low|small|asc|incr)/i.test(m[1]) ? "up" : "down" } : null;
  }

  /* ---------- nothing to do with the file ---------- */
  const ABOUT = /\b(?:my|our|this|these|those|your|dataset|data ?set|spreadsheet|columns?|file|rows?|records?|the data|the table|document|page|by group|each|per)\b/i;
  function touches(t, ctx) {                                     // a column, or a value of one, is named
    const k = " " + key(t) + " "; return ctx.cols.some(c => { const n = key(c.name); return (n.length > 1 || !/^[ai]?$/.test(n)) && (k.includes(" " + n + " ") || k.includes(" " + n + "s ")) || (c.values || []).some(v => { const x = key(v); return x.length > 2 && !/^(?:yes|no|other|none|true|false|male|female|high|low|medium|unknown)$/.test(x) && k.includes(" " + x + " "); }); });
  }
  function general(t, ctx) {
    if (!ctx.table || ABOUT.test(t) || (/\bby [\w-]+$/i.test(t) && !/\b(?:meant|written|made|invented|painted|caused|done) by\b/i.test(t)) || touches(t, ctx) || /\b(?:variable|(?:18|19|20)\d\d)\b/i.test(t)) return null;
    if (/\b(?:mean|median|average|sum|total|minimum|maximum|variance|standard deviation|std|range|count|number|percentage|share|distribution)\b.* (?:of|for|by|in|among) \S|\b(?:correlation|relationship|association|difference) (?:between|of) (?!correlation|the mean and|mean and|a |an )\S+ and \S/i.test(t) && !/\b(?:formula|difference between|distribution of (?:primes?|wealth))\b/i.test(t)) return null;
    const write = /^(?:write|draft|compose|translate|give me (?:a recipe|an idea|ideas|tips|advice)|tell me (?:a joke|a story)|proofread|rewrite)\b/i.test(t) && !/\b(?:code|script|python|stata|sql|query|formula|report|summary|dashboard|slides?|chart|analysis|function|program|results?|findings?)\b/i.test(t);
    const ask = /^(?:what (?:is|are|was|were|does|do|causes?)|what's|who (?:is|are|was|were|wrote|invented|discovered|won|made|painted)|who's|where (?:is|are|was|were)|when (?:is|was|did|were)|why (?:is|are|do|does|did)|how (?:do|does|can|to|is|are|did)|explain|define|tell me about|describe the (?:theory|concept)|(?:what is )?the difference between|difference between)\b/i.test(t);
    const math = /^(?:what(?:'s| is)\s+)?[-\d.,\s()+*\/×÷^%]+(?:(?:of|plus|minus|times|divided by)\s+[\d.,]+)?$/i.test(t);
    /* "what is the slowest car?", "the typical price", "the cheapest": with a table open these ask the table, whatever its columns are called */
    if (ask && !math && !/\b(?:in the world|in history|ever|on earth|of all time)\b/i.test(t) && (/\b(?!(?:inter|t|b|w|r|for|requ|sugg|inv|cont|mod|hon|harv|gu|prot|arr|manif|dig|ch|qu|v|n|p|l|z|cr|earn|conqu|temp)est\b)[a-z]{2,}est\b/i.test(t) || /\b(?:typical|usual|cheap|expensive)\b/i.test(t))) return null;
    /* "what is the average?" or "why did sales drop?" is about the open table even though it names no column */
    if (ask && !math && (/\b(?:average|total|highest|lowest|largest|smallest|most|least|best|worst|top|bottom|trend|sales|revenue|profit|values?|missing|outliers?|result|results|answer|it|they|them|that|this|here|we|us|next)\b/i.test(t.replace(/\b(?:most|least|best) (?:common|way|important)\b|\bp[- ]?values?\b/gi, " ")) && !/\b(?:in statistics|in general|theorem|rule|meaning of|definition)\b/i.test(t) || /\bhow (?:many|much|often)\b/i.test(t) || /^what(?:'s| is| are| was) the (?:mean|median|mode|range|variance|standard deviation|sum|count|max(?:imum)?|min(?:imum)?|distribution|correlation|sample size|unit|units|source)$/i.test(t))) return null;
    return write || ask || math ? { do: "general" } : null;
  }

  function read(text, ctx) {
    const c = { cols: [], models: [], turns: 0, ...ctx }, whole = tidy(text); if (!whole || whole.length > 260 || /\n/.test(String(text).trim())) return null;
    const t = bare(whole); if (!t || /^(?:sql\s*:|select\b|with\b.+\bas\s*\()/i.test(t)) return null;
    return project(t, c, whole) || talk(t, c) || compare(t, c) || change(t, c) || code(t, c) || restyle(t, c) || general(t, c);
  }
  return { read, column, bare, key };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Understand;
