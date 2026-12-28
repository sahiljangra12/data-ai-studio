/* The first moment. The page's tools take a little while to arrive on a slow connection, and until they do this small file, the
   first to run, puts the home screen in its final place: the greeting, the bar at the foot of a phone, and a line that says the
   tools are still coming. Nothing of an earlier layout is shown, nothing jumps when the rest is ready, and a question sent early
   waits and goes as soon as it can be answered. handy.js says when that is. */
(() => {
  const root = document.documentElement; if (!root.classList.contains("lab")) return;
  const $ = s => document.querySelector(s), page = /^#\/\w+/.test(location.hash); if (!page) root.classList.add("at-home");
  const old = $(".greet"), h1 = old.cloneNode(false), hi = document.createElement("div"), h = new Date().getHours(); let name = ""; try { name = (JSON.parse(localStorage.getItem("studio-profile-v1")) || {}).name || ""; } catch (e) { /* no profile */ }
  hi.className = "lb-hello"; old.remove(); $(".welcome").before(hi); hi.append(h1); h1.textContent = `Good ${h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}${name ? ", " + name : ""}.`;
  /* the starts, and the room the recent projects will take (pages.js), so that nothing moves when they come */
  const home = document.createElement("div"); home.id = "lab-home"; let rows = 0; try { rows = Math.min(3, +localStorage.getItem("studio-home-rows") || 0); } catch (e) { /* none */ }
  home.innerHTML = `<section><ul class="lb-starts">${["Analyze a dataset", "Build a model", "Read a document", "More ways"].map(t => `<li><button type="button" class="lb-btn" disabled><svg viewBox="0 0 24 24" aria-hidden="true"></svg><span>${t}</span></button></li>`).join("")}</ul></section>${rows ? `<section aria-hidden="true"><h2>Continue</h2><ul class="lb-rows">${'<li><span class="lb-row"></span></li>'.repeat(rows)}</ul></section>` : ""}`; $("#filechat").append(home);
  const nav = document.createElement("nav"); nav.id = "lab-tabs"; nav.setAttribute("aria-label", "Main"); nav.setAttribute("aria-busy", "true"); nav.innerHTML = ["Home", "Data", "Ask AI", "Results", "More"].map((t, i) => `<button type="button" disabled${i === 2 ? ' data-k="ask"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"></svg><span>${t}</span></button>`).join(""); document.body.append(nav);
  const q = $("#fc-q"), form = $("#fc-form"), note = document.createElement("span"); note.id = "boot-note"; note.setAttribute("role", "status"); $(".composer-note").before(note); q.placeholder = innerWidth > 430 ? "Ask, analyze, research or discover anything…" : "Ask or analyze anything…";
  const slow = setTimeout(() => { if (!window.Studio.ready) note.textContent = "Getting the tools ready…"; }, 700);
  const early = e => { if (e.type === "keydown" && (e.key !== "Enter" || e.shiftKey || e.isComposing)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!q.value.trim()) return; window.Studio.sent = true; note.textContent = "Your question goes as soon as the tools are ready…"; };
  q.addEventListener("keydown", early, true); form.addEventListener("submit", early, true);
  window.Studio = { ready: false, sent: false, done() { this.ready = true; clearTimeout(slow); q.removeEventListener("keydown", early, true); form.removeEventListener("submit", early, true); note.remove(); root.classList.add("ready"); if (this.sent && q.value.trim()) form.requestSubmit(); } };
})();
