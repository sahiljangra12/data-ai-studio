// The keyboard changes the visual viewport without resizing the layout on iOS.
(() => {
  const root = document.documentElement, viewport = window.visualViewport;
  const pane = document.querySelector('.pane'), side = document.querySelector('#side');
  const wide = matchMedia('(min-width: 901px)');
  const split = document.querySelector('#split-view'), tabs = document.querySelector('#viewtabs');
  let paired = false, frame;
  const divider = document.querySelector("#divider"), main = pane.querySelector("main");
  const inLab = root.classList.contains('lab'), key = inLab ? "studio-lab-chat" : "studio-results-width", initial = inLab ? 40 : 34;
  let width = initial, kept = false;
  try { const n = Number(localStorage.getItem(key)); if (n > 0 && n < 100) { width = n; kept = true; } } catch {}
  function resize(percent, persist = false) {
    const space = main.clientWidth - divider.offsetWidth;
    if (!space) return;
    const min = Math.min(50, Math.ceil(35000 / space));
    /* on a very wide screen a conversation stretched to its share is hard to read: until someone sets it, the extra goes to the data */
    const own = persist || kept, cap = inLab && !own ? Math.min(percent, 72000 / space) : percent;
    const value = Math.max(min, Math.min(100 - min, cap));
    main.style.setProperty("--chat-width", (value * space / 100) + "px");
    divider.setAttribute("aria-valuemin", min);
    divider.setAttribute("aria-valuemax", 100 - min);
    divider.setAttribute("aria-valuenow", Math.round(value));
    if (persist) {
      width = value; kept = true;
      try { localStorage.setItem(key, String(width)); } catch {}
    }
  }
  divider.onpointerdown = event => {
    if (event.button !== 0) return;
    divider.setPointerCapture(event.pointerId);
    main.classList.add("resizing");
  };
  divider.onpointermove = event => {
    if (!divider.hasPointerCapture(event.pointerId)) return;
    const at = 100 * (event.clientX - main.getBoundingClientRect().left - divider.offsetWidth / 2) /
      (main.clientWidth - divider.offsetWidth);
    resize(root.classList.contains('wb') ? 100 - at : at);                // in the workbench the results are on the right
  };
  divider.onlostpointercapture = () => {
    main.classList.remove("resizing");
    if (paired) resize(Number(divider.getAttribute("aria-valuenow")), true);
  };
  const reset = () => { width = initial; kept = false; try { localStorage.removeItem(key); } catch {} resize(initial); };      // back to the studio's own split
  divider.ondblclick = reset; document.addEventListener('studio:layout-reset', reset);
  divider.onkeydown = e => {
    const n = Number(divider.getAttribute("aria-valuenow"));
    const step = root.classList.contains('wb') ? -3 : 3;
    const value = {ArrowLeft:n-step, ArrowRight:n+step, Home:0, End:100, Enter:initial}[e.key];
    if (typeof value === "number") { e.preventDefault(); resize(value, true); }
  };
  /* removing a class that is not there still counts as a change to <html>. layout() runs on every such change, so a write that changes
     nothing would call it again, sixty times a second, for as long as the page is open: taps are lost while that goes on */
  const flag = (c, on) => { if (root.classList.contains(c) !== !!on) root.classList.toggle(c, !!on); }, put = (e, k, v) => { if (e[k] !== v) e[k] = v; }, css = (k, v) => { if (root.style.getPropertyValue(k) !== v) v ? root.style.setProperty(k, v) : root.style.removeProperty(k); };
  function layout() {
    if (tabs.hidden) paired = false;
    const available = pane.clientWidth >= 750 && !tabs.hidden;
    /* the workbench: on a wide screen with a file open, the data and the results are always side by side */
    const lab = root.classList.contains('lab'), wb = available && wide.matches && !lab; flag('wb', wb); if (wb || (lab && available && wide.matches)) paired = true;      // the Scientific Glass workspace (lab.css): conversation left, Research Canvas right
    put(split, 'hidden', !available || wb || lab);
    const active = available && paired;
    if (split.getAttribute('aria-pressed') !== String(active)) split.setAttribute('aria-pressed', String(active));
    flag('paired', active);
    if (active && !main.classList.contains("resizing")) resize(width);
    const question = document.querySelector("#fc-q");
    if (active && question.placeholder.startsWith("Ask anything about ")) {
      question.dataset.fullPlaceholder = question.placeholder;
      question.placeholder = "Ask about this file…";
    } else if (!active && question.dataset.fullPlaceholder) {
      if (question.placeholder === "Ask about this file…") question.placeholder = question.dataset.fullPlaceholder;
      delete question.dataset.fullPlaceholder;
    }
    const drawer = !wide.matches && root.classList.contains('ns-on');
    put(pane, 'inert', drawer);
    put(side, 'inert', root.classList.contains('ns-off') && !(lab && wide.matches));      // folded, it is still a rail of icons there
    if (drawer && !side.contains(document.activeElement)) document.querySelector('#side-close').focus();
    if (viewport && Math.abs(viewport.scale - 1) < 0.02 && matchMedia('(pointer:coarse)').matches) {
      css('--screen', viewport.height + 'px');
      // The keyboard is up when the visible height has dropped well below the tallest seen at this width (some phone
      // browsers shrink innerHeight along with it, so that alone cannot tell), or, on a phone, when a text box has focus.
      if (viewport.width !== tallestAt) { tallestAt = viewport.width; tallest = 0; }
      tallest = Math.max(tallest, viewport.height, innerHeight);
      const typingIn = document.activeElement && pane.contains(document.activeElement) && document.activeElement.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range])');
      const keyboard = tallest - viewport.height > 120;
      flag('typing-mobile', keyboard);
      /* an iPhone can leave the page a little shifted once its keyboard has gone; what is drawn and what is touched are then not in the same place */
      css('--offset', (keyboard || typingIn ? viewport.offsetTop : 0) + 'px');
      if (!keyboard && !typingIn && scrollY) scrollTo(0, 0);
      // A phone that does not report its keyboard: after a moment, lift the box to the top of the screen instead.
      if (keyboard || !typingIn || viewport.width > 740) { clearTimeout(lift); lift = 0; flag('typing-lifted', false); }
      else if (!lift && !root.classList.contains('typing-lifted')) lift = setTimeout(() => { lift = 0; if (!root.classList.contains('typing-mobile') && document.activeElement && pane.contains(document.activeElement)) root.classList.add('typing-lifted'); }, 600);
    } else {
      css('--screen', ''); css('--offset', '');
      flag('typing-mobile', false); flag('typing-lifted', false);
    }
  }
  function schedule() { cancelAnimationFrame(frame); frame = requestAnimationFrame(layout); }
  split.onclick = () => { paired = !paired; layout(); window.dispatchEvent(new Event('resize')); };
  tabs.addEventListener('click', () => { if (inLab) return; paired = false; layout(); });
  new MutationObserver(schedule).observe(tabs, {attributes:true, attributeFilter:['hidden']});
  new MutationObserver(schedule).observe(root, {attributes:true, attributeFilter:['class']});
  new ResizeObserver(schedule).observe(pane);
  let tallest = 0, tallestAt = 0, lift = 0;
  const soon = () => { schedule(); setTimeout(schedule, 120); setTimeout(schedule, 350); setTimeout(schedule, 700); setTimeout(schedule, 1400); };   // the keyboard slides in after the focus event
  document.addEventListener('focusin', soon); document.addEventListener('focusout', soon);
  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  layout();
})();
