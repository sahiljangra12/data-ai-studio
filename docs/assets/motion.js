/* Data AI Studio: the parts of motion.css that need to know where the finger was, or when something finished.
   Nothing here answers a question, reads a file or changes a number. Loaded last. */
(() => {
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)"), $1 = s => document.querySelector(s);
  const send = $1("#fc-go"), box = $1("#fc-q"), form = $1("#fc-form"), up = $1("#fc-attach");

  /* the page arrives once; after that, going home is instant */
  setTimeout(() => root.classList.add("settled"), 700);

  /* where the last press was. A menu or dialog opened by it grows from that point; one opened from the keyboard, from its own middle or corner */
  let at = null; addEventListener("pointerdown", e => { at = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { capture: true, passive: true });
  function origin(e) {
    if (!at || performance.now() - at.t > 900) { e.style.removeProperty("--ox"); e.style.removeProperty("--oy"); return; }
    const p = e.offsetParent, b = p && p !== document.body ? p.getBoundingClientRect() : { left: 0, top: 0 };
    e.style.setProperty("--ox", Math.max(0, Math.min(e.offsetWidth, at.x - b.left - e.offsetLeft)) + "px"); e.style.setProperty("--oy", Math.max(0, Math.min(e.offsetHeight, at.y - b.top - e.offsetTop)) + "px");
  }
  new MutationObserver(ms => ms.forEach(({ target: t }) => { if (t.nodeName === "DIALOG" ? t.open : t.matches(".savemenu,#mode-menu") && !t.hidden) origin(t); })).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open", "hidden"] });

  /* one blue button at a time: Upload while there is nothing to send */
  if (up) up.classList.add("lead");
  let last = null; const weigh = () => { const no = !box.value.trim(); if (no !== last) { last = no; form.classList.toggle("empty", no); } };
  box.addEventListener("input", weigh); new MutationObserver(weigh).observe($1("#fc-thread"), { childList: true }); new MutationObserver(weigh).observe(send, { attributes: true, attributeFilter: ["data-state"] });
  { const d = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value"); Object.defineProperty(box, "value", { configurable: true, enumerable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); weigh(); } }); } weigh();      // also when a suggestion or a spoken question fills the box

  /* only a message that is new moves; a conversation being restored does not */
  let asked = 0; new MutationObserver(ms => { if (send.dataset.state === "stop" && !asked) asked = 1; ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains("msg") && performance.now() - pressed < 1500) { n.classList.add("m-new"); setTimeout(() => n.classList.remove("m-new"), 320); } })); }).observe($1("#fc-thread"), { childList: true });
  let pressed = -1e4; form.addEventListener("submit", () => { pressed = performance.now(); }, true); send.addEventListener("click", () => { pressed = performance.now(); }, true); box.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) pressed = performance.now(); }, true);

  /* the answer is ready */
  const mic = $1("#fc-mic .mini-orb"); let was = send.dataset.state;
  new MutationObserver(() => { const s = send.dataset.state; if (was === "stop" && s !== "stop" && mic) { mic.classList.remove("m-done"); void mic.offsetWidth; mic.classList.add("m-done"); } was = s; }).observe(send, { attributes: true, attributeFilter: ["data-state"] });

  /* a file chosen or dropped: it travels on an arc to its name at the top, which gives a little as it lands. Once per file */
  let from = null, since = 0; const name = $1("#fc-file"), studio = $1(".studio");
  $1("#file").addEventListener("change", () => { const r = up.getBoundingClientRect(); from = at && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; since = performance.now(); }, true);
  addEventListener("drop", e => { if (e.dataTransfer && e.dataTransfer.files.length) { from = { x: e.clientX, y: e.clientY }; since = performance.now(); } }, true);
  function land() {
    if (!from || !studio.classList.contains("has-file") || performance.now() - since > 6e4) return; const a = from; from = null;
    studio.classList.add("m-file"); setTimeout(() => studio.classList.remove("m-file"), 900); if (calm.matches) return;
    requestAnimationFrame(() => {
      const to = (name.offsetWidth ? name : $1(".studio-bar") || name).getBoundingClientRect(); if (!to.width) return; const x = to.left + Math.min(24, to.width / 2), y = to.top + to.height / 2, f = document.createElement("i"); f.id = "m-fly"; f.setAttribute("aria-hidden", "true"); document.body.append(f);
      const o = { duration: 280, fill: "both" }; f.animate([{ transform: `translateX(${a.x}px)` }, { transform: `translateX(${x}px)` }], { ...o, easing: "cubic-bezier(.5,0,.8,.6)" }); f.animate([{ translate: `0 ${a.y}px`, scale: 1, opacity: 1 }, { translate: `0 ${y}px`, scale: .5, opacity: .7 }], { ...o, easing: "cubic-bezier(.15,.7,.3,1)" });
      setTimeout(() => { f.remove(); const h = name.parentElement; if (h && h.animate) h.animate([{ scale: "1 1" }, { scale: "1.03 .9", offset: .35 }, { scale: ".99 1.03", offset: .7 }, { scale: "1 1" }], { duration: 260, easing: "ease-out" }); }, 280);
    });
  }
  new MutationObserver(land).observe(studio, { attributes: true, attributeFilter: ["class"] }); new MutationObserver(land).observe(name, { childList: true, characterData: true, subtree: true });

  /* the marker under the tabs stretches along its way and settles */
  for (const [sel, tall] of [["#pt-ink", 0], ["#os-tabs>i", 1]]) { const i = $1(sel); if (!i) continue; let spot = ""; new MutationObserver(() => { const t = i.style.transform; if (t === spot) return; const first = !spot; spot = t; if (first || calm.matches || !i.offsetWidth) return; const up = tall && matchMedia("(max-width:740px)").matches; i.animate([{ scale: "1 1" }, { scale: up ? ".92 1.14" : "1.08 .88", offset: .4 }, { scale: "1 1" }], { duration: 240, easing: "ease-in-out" }); }).observe(i, { attributes: true, attributeFilter: ["style"] }); }

  /* the edge of the workspace panel: past its limits it follows at a third of the pull, and springs back when let go */
  { const grip = $1("#rail-grip"), main = $1(".pane > main"), LO = 176, HI = 340; if (grip) grip.addEventListener("pointermove", e => { if (!grip.hasPointerCapture(e.pointerId) || calm.matches) return; const want = e.clientX - main.getBoundingClientRect().left - 14, over = want > HI ? want - HI : want < LO ? want - LO : 0; if (over) root.style.setProperty("--rail-w", (over > 0 ? HI : LO) + Math.sign(over) * Math.min(26, Math.abs(over) / 3) + "px"); }); }

  /* a file was made: say so, with a tick */
  const toast = document.createElement("div"); toast.id = "m-toast"; toast.setAttribute("role", "status"); toast.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.500 12.500l3 3 6-6.500" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>'; document.body.append(toast);
  let tm = 0; const tell = t => { toast.lastChild.textContent = t; toast.classList.add("on"); clearTimeout(tm); tm = setTimeout(() => { toast.classList.remove("on"); setTimeout(() => { if (!toast.classList.contains("on")) toast.lastChild.textContent = ""; }, 300); }, 2200); };
  if (typeof saveBlob === "function") { const make = saveBlob; saveBlob = function (blob, file) { const r = make.apply(this, arguments); tell(`${file} is ready`); return r; }; }
  window.Motion = { tell };
})();
