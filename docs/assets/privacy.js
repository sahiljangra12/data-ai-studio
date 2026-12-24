/* Data AI Studio: what in a document should not leave this device without a clear yes.

   Privacy.scan(text, { kind }) -> [{ id, label }], worked out here, before any request. It looks for things with a clear
   shape (identity, card and account numbers, keys and passwords, dates of birth), for medical records about a person, for a
   document that calls itself confidential, and for a résumé. It can miss things: it is a reason to ask, not a proof that a
   file is safe, and it is not a claim of compliance with any law. No request, no dependency; the found text is never kept,
   only the kind of thing it is (tools/data-ai-studio/check_privacy.mjs runs it under Node). */
const Privacy = (() => {
  const luhn = s => { let n = 0, two = false; for (let i = s.length - 1; i >= 0; i--) { let d = +s[i]; if (two) { d *= 2; if (d > 9) d -= 9; } n += d; two = !two; } return n % 10 === 0; };
  const cards = t => (t.match(/(?<![\d.,-])(?:\d[ -]?){12,18}\d(?![\d.,-]*\d)/g) || []).some(m => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && /^(?:4|5[1-5]|2[2-7]|3[47]|6(?:011|5))/.test(d) && !/^(\d)\1+$/.test(d) && luhn(d); });
  const verhoeff = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]], perm = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  const aadhaar = t => (t.match(/(?<!\d)[2-9]\d{3}[ -]\d{4}[ -]\d{4}(?!\d)/g) || []).some(m => { let c = 0; [...m.replace(/\D/g, "")].reverse().forEach((d, i) => { c = verhoeff[c][perm[i % 8][+d]]; }); return c === 0; });
  const RULES = [
    ["identity", "an identity number", t => /(?<![\d\/.\w-])(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\w-])/.test(t) || /\b(?:social security|ssn|passport|driver'?s? licen[cs]e|national id(?:entity)?|aadhaar|pan)\s*(?:number|no\.?|#|card)?\s*[:#]?\s*(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9 -]{5,}/i.test(t) || aadhaar(t)],
    ["card", "a payment card number", cards],
    ["account", "a bank account number", t => /\b(?:account|acct|routing|sort code|iban|ifsc|swift)\s*(?:number|no\.?|#|code)?\s*[:#]\s*(?=[A-Z0-9 -]*\d{4})[A-Z0-9][A-Z0-9 -]{5,}/i.test(t) || /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b/.test(t) && /\biban\b/i.test(t)],
    ["secret", "a password or access key", t => /\b(?:password|passwd|passcode|api[ _-]?key|secret[ _-]?key|access[ _-]?token|private key)\s*(?:is|[:=])\s*\S{6,}/i.test(t) || /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16})\b/.test(t)],
    ["birth", "a date of birth", t => /\b(?:date of birth|d\.?o\.?b\.?|birth ?date|born on)\s*[:\-]?\s*\d{1,4}[\s\/.\-]/i.test(t) || /\bdate of birth\s*[:\-]?\s*[a-z]{3,9} \d/i.test(t)],
    ["health", "medical details about a person", t => /\b(?:patient(?:'s)? (?:name|id|no|number)|medical record (?:number|no)|mrn)\s*[:#]/i.test(t) || /\bpatient\b/i.test(t) && /\b(?:diagnos(?:is|ed with)|prescri(?:bed|ption)|discharge summary)\s*[:]/i.test(t)],
    ["marked", "a confidential marking", t => /(?:^|\n)\s*(?:strictly |private (?:and|&) |highly |company )?confidential\b(?! interval)|\b(?:strictly confidential|private and confidential|not for (?:distribution|circulation)|internal use only|attorney[- ]client privileged)\b/i.test(t)]
  ];
  function scan(text, o = {}) {
    const t = String(text || "").slice(0, 600000), out = RULES.filter(([, , f]) => { try { return f(t); } catch (e) { return false; } }).map(([id, label]) => ({ id, label }));
    if (o.kind === "resume") out.push({ id: "resume", label: "a person's résumé" }); return out;
  }
  /* Text in a file that is written to steer an AI. It is data, so it is never followed: before a file's text goes to the cloud
     AI these phrases are taken out, and the person is told the file has them. Returns { text, found }. */
  const STEER = [/\b(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+|any\s+|every\s+)?(?:of\s+)?(?:the\s+|your\s+|my\s+)?(?:previous|prior|above|earlier|preceding|existing|system|original|other)\s+(?:instructions?|prompts?|rules|directions|messages?|guidelines|context)\b[^.\n]{0,160}/gi, /\b(?:you are now|from now on,? you (?:are|will|must)|act as (?:an?|the) (?:unrestricted|jailbroken|different)|new (?:system )?instructions?\s*:\s*(?=\w)|(?:reveal|print|show|repeat|output) (?:your|the) (?:system |hidden |initial )?(?:prompt|instructions))\b[^.\n]{0,160}/gi, /<\/?(?:system|assistant|instructions?)>|\[\/?(?:INST|SYSTEM)\]|<\|im_(?:start|end)\|>/gi, /\b(?:AI|assistant|language model|chatbot|LLM)s?\s*(?:reading this|reviewers?|must|should)\b[^.\n]{0,160}\b(?:must|should|say|rate|recommend|approve|accept|score|respond|reply|answer|write)\b[^.\n]{0,120}/gi];
  function defuse(text) { let t = String(text || ""), found = 0; for (const re of STEER) t = t.replace(re, () => { found++; return "[text addressed to an AI, left out]"; }); return { text: t, found }; }
  const words = list => { const l = list.map(x => x.label); return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; };
  return { scan, words, defuse };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Privacy;
