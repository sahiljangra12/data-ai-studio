/* The studio's only picture: a few hundred dots. On the home screen they lie as a field that rises and falls very slowly; on each
   page a few of them settle, once, into a small drawing of what the page holds, and then nothing moves.
   One canvas, no library, no request. Nothing is drawn behind a project's work. The field runs at 20 frames a second and stops
   when the tab is hidden, a dialog is open or a question is being typed; with reduced motion it stands still. Needs lab.js. */
(() => {
  if (!Lab.on) return;
  const root = document.documentElement, page = document.querySelector("#lab-page"), cv = document.createElement("canvas"), g = cv.getContext("2d"); if (!g) return;
  cv.id = "lab-dots"; cv.setAttribute("aria-hidden", "true"); document.body.prepend(cv);
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), rnd = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const grid = (cols, rows, f, w = 1, h = 1) => Array.from({ length: cols * rows }, (_, i) => { const c = i % cols, r = (i / cols) | 0; return [c / (cols - 1) * w, r / (rows - 1) * h, f ? f(c, r) : 0]; });
  /* [x, y, blue], both from 0 to 1. Each is only an outline of an idea; none shows anyone's data */
  const DRAW = {
    projects: () => [0, 1, 2].flatMap(k => grid(5, 5, () => (k === 0 ? 1 : 0), .24, .8).map(([x, y, b]) => [x + k * .38, y + .1, b])),      // three folders of the same size, one open
    datasets: () => grid(13, 6, (c, r) => (c === 3 ? 1 : 0)),                                                                        // a table with one column chosen
    explore: () => { const r = rnd(11); return Array.from({ length: 80 }, () => { const x = r(), y = r(); return [x, y, Math.hypot((x - .72) * 2.4, y - .35) < .3 ? 1 : 0]; }); },      // scattered points, one group noticed
    analyses: () => { const r = rnd(5); return [...Array.from({ length: 44 }, () => { const x = r(); return [x, Math.min(1, Math.max(0, .84 - .68 * x + (r() - .5) * .42)), 0]; }), ...Array.from({ length: 30 }, (_, i) => [i / 29, .84 - .68 * i / 29, 1])]; },      // points and the line through them
    reports: () => [16, 30, 30, 24, 30, 20].flatMap((n, r) => Array.from({ length: n }, (_, i) => [i / 29, r / 5, r ? 0 : 1])),       // a title and lines of text
    history: () => { const r = rnd(23); let y = .5; return Array.from({ length: 64 }, (_, i) => { y = Math.min(.95, Math.max(.05, y + (r() - .5) * .26)); return [i / 63, y, i > 57 ? 1 : 0]; }); },      // one thing after another
    datawise: () => { const r = rnd(8); return grid(13, 6, () => (r() < .14 ? 1 : 0)); }                                              // a sample drawn from a population
  };
  let W = 0, H = 0, key = "", from = [], to = [], t0 = 0, raf = 0, wait = 0, last = 0, at = [], c = [];
  const ink = () => { const s = getComputedStyle(root); c = ["--ink", "--s1"].map(n => s.getPropertyValue(n).trim()); };
  const where = () => (root.classList.contains("at-home") ? "home" : DRAW[root.dataset.page] ? root.dataset.page : "");
  function fit() { ink(); const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; const w = Math.round(W * d), h = Math.round(H * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } g.setTransform(d, 0, 0, d, 0, 0); }
  function field(t) {      // rows run away from the eye; the height of a dot is three slow waves added up
    const rows = 15, cols = Math.max(22, Math.min(64, Math.round(W / 24))); g.clearRect(0, 0, W, H);
    for (let r = 0; r < rows; r++) { const z = r / (rows - 1), near = z * z * .82 + .18, y0 = H * (.16 + .74 * z * z), n = cols; g.globalAlpha = .10 + .42 * near;
      for (let i = 0; i <= n; i++) { const u = i / n - .5, x = W * (.5 + u * (.92 + .5 * z)); if (x < -4 || x > W + 4) continue; const y = y0 + H * .055 * near * (Math.sin(u * 7 + t * .16 + z * 2.1) + .7 * Math.sin(u * 12.5 - t * .11 + z * 3.7) + .5 * Math.sin(z * 6 + t * .13)), s = .7 + 1.15 * near; g.fillStyle = (i * 31 + r * 17) % 43 === 0 ? c[1] : c[0]; g.fillRect(x - s / 2, y - s / 2, s, s); } }
    g.globalAlpha = 1;
  }
  function motif(k) { const e = 1 - Math.pow(1 - k, 3), m = 3; g.clearRect(0, 0, W, H); at = to.map(([x, y, b], i) => { const o = from[i] || [x, y + .25, b]; return [o[0] + (x - o[0]) * e, o[1] + (y - o[1]) * e, b]; }); at.forEach(([x, y, b], i) => { g.globalAlpha = (from[i] ? 1 : e) * (b ? 1 : .5); g.fillStyle = b ? c[1] : c[0]; g.beginPath(); g.arc(m + x * (W - 2 * m), m + y * (H - 2 * m), 1.5, 0, 7); g.fill(); }); g.globalAlpha = 1; }
  const busy = () => document.hidden || document.querySelector("dialog[open]") || /^(TEXTAREA|INPUT)$/.test((document.activeElement || {}).tagName || "") && document.activeElement.value;
  function tick(now) {
    raf = 0; if (!key) return; if (key !== "home") { const k = calm.matches ? 1 : Math.min(1, (now - t0) / 700); motif(k); if (k < 1) raf = requestAnimationFrame(tick); return; }
    if (!busy()) { last = now; field(now / 1000); } if (!calm.matches && !document.hidden) wait = setTimeout(() => { wait = 0; go(); }, 50);
  }
  const go = () => { if (!raf && !wait && key && !document.hidden) raf = requestAnimationFrame(tick); };
  function set() {
    const k = where(), box = k && k !== "home" ? page : document.body; if (k && cv.parentNode !== box) box.prepend(cv);      // a page is drawn again now and then; its drawing goes back in
    if (k === key) return; key = k; cv.className = k; if (!k) return; fit(); if (k !== "home") { from = at; to = DRAW[k](); t0 = performance.now(); } else { at = []; field(last / 1000); } go();
  }
  new MutationObserver(set).observe(root, { attributes: true, attributeFilter: ["class", "data-page"] }); new MutationObserver(set).observe(page, { childList: true });
  const again = () => { if (!key) return; fit(); key === "home" ? field(last / 1000) : motif(1); go(); };
  addEventListener("resize", again); document.addEventListener("themechange", again); document.addEventListener("visibilitychange", go); calm.addEventListener("change", again); set();
})();
