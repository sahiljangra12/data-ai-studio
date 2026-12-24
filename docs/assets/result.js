/* Data AI Studio: Result, the one shape for "it worked" and "it did not, and here is why".
   A step that can fail returns a Result instead of throwing or handing back null, so one failed job never takes the others
   down with it and every failure reaches the person as a sentence.

     Result.ok(value)              -> { ok: true, value }
     Result.err(code, why, more)   -> { ok: false, code, why, more? }   code: for the program; why: a sentence for the person

   Results are frozen: a later step makes a new one, it never changes the one it was given. No dependencies.
   Checked by tools/data-ai-studio/check_result.mjs. */
const Result = (() => {
  const ok = value => Object.freeze({ ok: true, value });
  const err = (code, why, more) => Object.freeze({ ok: false, code: String(code || "failed"), why: String(why || "It could not be done."), ...(more === undefined ? {} : { more }) });
  const is = r => !!r && typeof r === "object" && (r.ok === true ? "value" in r : r.ok === false && typeof r.why === "string" && typeof r.code === "string");

  const map = (r, f) => (r.ok ? ok(f(r.value)) : r);                       // change the value, keep a failure as it is
  const then = (r, f) => (r.ok ? f(r.value) : r);                          // the next step, itself a Result; the first failure ends the chain
  const or = (r, other) => (r.ok ? r.value : other);
  const match = (r, good, bad) => (r.ok ? good(r.value) : bad(r));
  /* a list of Results -> one Result: every value, or the first failure */
  const all = list => { for (const r of list) if (!r.ok) return r; return ok(list.map(r => r.value)); };
  /* the good and the bad side by side, for work where one failure should not hide the rest */
  const split = list => ({ good: list.filter(r => r.ok).map(r => r.value), bad: list.filter(r => !r.ok) });

  /* An exception -> a failure. An Error thrown on purpose carries a sentence for the person and is shown as written; a fault
     in the program ("Cannot read properties of undefined") is not, so it gets a plain sentence and is kept in `more`. */
  const FAULT = /^(?:TypeError|ReferenceError|RangeError|SyntaxError|InternalError)$/;
  function caught(e, why = "Something went wrong inside the studio while doing this.") {
    const said = e && typeof e === "object" ? String(e.message || "") : typeof e === "string" ? e : "", fault = !said || !!e && FAULT.test(e.name);
    return err(fault ? "fault" : "failed", fault ? why : said, e);
  }
  /* run f (async or not) and always come back with a Result; what f returns must be one */
  async function run(f, why) {
    try { const r = await f(); return is(r) ? r : caught(new TypeError("The step did not return a Result"), why); } catch (e) { return caught(e, why); }
  }
  return Object.freeze({ ok, err, is, map, then, or, match, all, split, caught, run });
})();
if (typeof module !== "undefined") module.exports = Result;
