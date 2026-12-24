/* Data AI Studio: the Code chat tab. One conversation with the software of your choice.

   Pick Python, R, Stata or Excel at the top and say what you want in plain words (or type real code). The studio writes
   the code in that software's language from the open table's own column names, waits for the person to press Run, then runs
   it on the table in this browser and answers in the conversation: the code, the result, what it means, and next steps to press. Excel answers with the
   formula it used and the table or rows it made. The software can be changed between messages; each answer says which
   one gave it. The code of the last answer is also waiting in that software's own tab, to edit and run again.
   Needs core.js ($, el), analyse.js (T), code.js (Code), assist.js (CodeAssist) and sheet.js (Sheet). Sets CodeChat. */
const CodeChat = (() => {
  const SOFT = { python: "Python", r: "R", stata: "Stata", excel: "Excel" };
  let soft = "python", built = false, busy = false, forTable = "";
  try { const s = localStorage.getItem("studio-codechat-soft"); if (SOFT[s]) soft = s; } catch (e) { /* storage blocked: Python */ }
  let thread, box, send, chips, empty;

  function starters() {
    if (!T) return [];
    if (soft !== "excel" && typeof Code !== "undefined") return Code.asks(soft);
    const y = T.cols.find(c => c.kind === "num" && c.p && !c.p.idLike && !/\b(id|year|yr)\b/i.test(c.name)) || T.cols.find(c => c.kind === "num"), g = T.cols.find(c => c.kind !== "num" && c.kind !== "date" && c.p && c.p.unique >= 2 && c.p.unique <= 30);
    return [y && `Total of ${y.name}`, y && g && `Average ${y.name} by ${g.name}`, y && `Sort by ${y.name} descending`].filter(Boolean);
  }
  function drawChips() { chips.replaceChildren(...starters().map(t => { const b = el("button", "cd-chip cd-askchip", t); b.type = "button"; b.onclick = () => ask(t); return b; })); }
  function pick(s, quiet) {
    soft = s; try { localStorage.setItem("studio-codechat-soft", s); } catch (e) { /* not kept */ }
    $$("#cc-pick button").forEach(b => { const on = b.dataset.s === s; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    box.placeholder = innerWidth < 560 ? `Message ${SOFT[s]}…` : `Message ${SOFT[s]}: say what you want, or type ${s === "excel" ? "a formula" : SOFT[s] + " code"}`;
    box.setAttribute("aria-label", `Message ${SOFT[s]}`);
    empty.querySelector("b").textContent = `You are talking to ${SOFT[s]}.`;
    drawChips(); chips.hidden = !!thread.childElementCount; if (!quiet) box.focus();   // once the talk has started, the next steps are in the answers
  }
  const grow = () => { box.style.height = "auto"; box.style.height = Math.min(180, box.scrollHeight) + "px"; };

  async function ask(text) {
    const q = String(text || "").trim(); if (!q || busy) return;
    if (!T) { box.placeholder = "Open a table first."; return; }
    busy = true; send.disabled = true; box.value = ""; grow(); empty.hidden = true; chips.hidden = true;
    const s = soft, mine = el("div", "cc-msg cc-user"); mine.append(el("p", "", q));
    const ai = el("div", "cc-msg cc-ai"), who = el("div", "cc-who"), body = el("div", "cc-body"), status = el("p", "cc-status", `${SOFT[s]} is working…`);
    who.append(el("span", "cc-badge cc-" + s, SOFT[s])); ai.append(who, body, status); thread.append(mine, ai);
    mine.scrollIntoView({ block: "start", behavior: "smooth" });
    try {
      if (s === "excel") await Sheet.chat(q, body, t => ask(t));
      else {
        const e = await Code.chat(q, s, body, status, t => ask(t));
        if (e && e._code) { const open = el("button", "linkish cc-open", `Edit this code in the ${SOFT[s]} tab`); open.type = "button"; open.onclick = () => $("#v-" + s).click(); body.append(open); }
      }
      if (!body.childElementCount) body.append(el("p", "cc-none", "Nothing came back for that. Try naming the column you mean."));
    } catch (e) { body.append(el("p", "cc-none", e.message || String(e))); }
    finally { status.remove(); busy = false; send.disabled = false; if (matchMedia("(pointer:fine)").matches) box.focus({ preventScroll: true }); }
  }

  function build() {
    const root = $("#pane-codechat"); if (!root || built) return; built = true;
    root.innerHTML = `
<div class="cc-top"><span class="cc-lab" id="cc-lab">Talking to</span>
<div class="cc-pick" id="cc-pick" role="radiogroup" aria-labelledby="cc-lab">${Object.entries(SOFT).map(([k, v]) => `<button type="button" role="radio" data-s="${k}" aria-checked="false">${v}</button>`).join("")}</div>
<button type="button" class="linkish cc-clear" id="cc-clear">Clear</button></div>
<div class="cc-thread" id="cc-thread" role="log" aria-live="polite" aria-label="Conversation"></div>
<div class="cc-empty" id="cc-empty"><p><b></b> Say what you want in plain words. It writes the code from your column names; you press Run, and it explains the result. Real code works too.</p></div>
<div class="cc-dock"><div class="cd-chips" id="cc-chips" aria-label="Things to ask"></div>
<form class="cc-form" id="cc-form"><textarea id="cc-q" rows="1" autocomplete="off" spellcheck="false"></textarea><button type="submit" id="cc-send">Send</button></form></div>`;
    thread = $("#cc-thread"); box = $("#cc-q"); send = $("#cc-send"); chips = $("#cc-chips"); empty = $("#cc-empty");
    $$("#cc-pick button").forEach(b => { b.onclick = () => pick(b.dataset.s); });
    $("#cc-pick").addEventListener("keydown", e => { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; const k = Object.keys(SOFT), n = k[(k.indexOf(soft) + (e.key === "ArrowRight" ? 1 : k.length - 1)) % k.length]; pick(n, true); $(`#cc-pick button[data-s="${n}"]`).focus(); e.preventDefault(); });
    $("#cc-form").onsubmit = e => { e.preventDefault(); ask(box.value); };
    box.addEventListener("input", grow);
    box.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(box.value); } });
    $("#cc-clear").onclick = () => { if (busy) return; thread.replaceChildren(); empty.hidden = false; chips.hidden = false; };
  }
  function show() {
    build(); if (!T) return;
    if (forTable !== T.name) { forTable = T.name; thread.replaceChildren(); empty.hidden = false; }   // another file: a new conversation
    pick(soft, true);
  }
  (function wire() { const t = $('#ptabs button[data-t="pane-codechat"]'); if (t) t.addEventListener("click", () => requestAnimationFrame(show)); })();
  return { show, ask, pick: s => { build(); pick(s, true); }, soft: () => soft };
})();
