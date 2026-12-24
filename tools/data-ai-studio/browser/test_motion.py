"""How the studio moves (motion.css, motion.js): under 300 ms, from the finger, interruptible, one blue button at a time, easy to hit, and still for people who ask for less motion."""
import os, re, sys
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); DOCS = os.path.join(HERE, "..", "..", "..", "docs"); F = os.path.join(DOCS, "data", "sample-shop-sales.csv"); URL = "http://localhost:8766/"; bad = n = 0
def check(name, ok, why=""):
    global bad, n; n += 1; bad += not ok; print(("ok   " if ok else "FAIL ") + name + ("" if ok else f"  {why}"))
def page(b, **k):
    c = b.new_context(**k); c.add_init_script("localStorage.setItem('studio-shell','classic')"); c.add_init_script("localStorage.setItem('studio-profile-v1',JSON.stringify({name:'S',avatar:0,profession:'Researcher'}));localStorage.setItem('studio-cloud-auto','off')"); p = c.new_page(); p.errs = []; p.on("pageerror", lambda e: p.errs.append(str(e))); p.goto(URL); p.wait_for_timeout(900); return p
def opened(p): p.set_input_files("#file", F); p.wait_for_function("() => T && document.querySelector('.studio').classList.contains('has-file')", timeout=30000); p.wait_for_timeout(1500)
BLUE = "s => { const c = getComputedStyle(document.querySelector(s)).backgroundColor.match(/[\\d.]+/g).map(Number); return c[2] > 200 && c[0] < 60 && (c[3] === undefined || c[3] === 1); }"
css = open(os.path.join(DOCS, "assets", "motion.css")).read(); times = [float(x) for x in re.findall(r"(?<![\w.])(\.\d+)s\b", css)]
check("every movement is 300 ms or less", max(times) <= .3, max(times))
PH = dict(viewport={"width": 390, "height": 760}, has_touch=True, is_mobile=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(args=["--no-sandbox"]) if not os.environ.get("CHROME") else pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    p = page(b, **PH)
    check("empty box: Upload is the blue button, Send is not", p.evaluate(BLUE, "#fc-attach") and not p.evaluate(BLUE, "#fc-go"))
    p.fill("#fc-q", "average"); p.wait_for_timeout(300); check("with words in it: Send is, Upload is not", p.evaluate(BLUE, "#fc-go") and not p.evaluate(BLUE, "#fc-attach")); p.evaluate("document.querySelector('#fc-q').value = ''"); p.wait_for_timeout(300); check("emptied by the app: back again", not p.evaluate(BLUE, "#fc-go"))
    SMALL = "() => [...document.querySelectorAll('.sbar button, .ctools button, .studio-bar button')].filter(e => e.offsetWidth && (e.offsetWidth < 43.5 || e.offsetHeight < 43.5)).map(e => `${e.id} ${e.offsetWidth}x${e.offsetHeight}`)"
    ALIGN = "() => { const y = [...document.querySelectorAll('.ctools button')].filter(e => e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }); return Math.max(...y) - Math.min(...y); }"
    check("phone home: every main button is 44 px or more", not p.evaluate(SMALL), p.evaluate(SMALL)); check("and they sit on one line", p.evaluate(ALIGN) < 1, p.evaluate(ALIGN)); opened(p)
    check("phone, file open: the same", not p.evaluate(SMALL), p.evaluate(SMALL)); check("on one line too", p.evaluate(ALIGN) < 1, p.evaluate(ALIGN)); check("nothing left flying", p.locator("#m-fly").count() == 0)
    shown = "getComputedStyle(document.querySelector('#os-tabs')).display !== 'none'"
    p.click("#os-menu"); p.wait_for_timeout(320); on = p.evaluate(shown); p.click("#os-menu"); p.wait_for_timeout(50); mid = p.evaluate("+getComputedStyle(document.querySelector('#os-tabs')).opacity"); p.click("#os-menu"); p.wait_for_timeout(350); back = p.evaluate("getComputedStyle(document.querySelector('#os-tabs')).opacity") == "1"; p.click("#os-menu"); p.wait_for_timeout(350)
    check("the menu opens, turns round half-way, and closes", on and back and not p.evaluate(shown), (on, mid, back))
    p.click("#fc-save"); p.wait_for_timeout(350); ox = p.evaluate("parseFloat(getComputedStyle(document.querySelector('#fc-savemenu')).transformOrigin)"); w = p.locator("#fc-savemenu").bounding_box()["width"]; check("the save menu grows from the finger, not from its middle", ox > w * .7, (ox, w))
    with p.expect_download(): p.locator("#fc-savemenu button").first.click()
    p.wait_for_timeout(300); check("a file made is said so", "is ready" in p.inner_text("#m-toast")); p.wait_for_timeout(3000); check("and the notice leaves", p.evaluate("getComputedStyle(document.querySelector('#m-toast')).opacity") == "0"); check("the save menu has gone", not p.locator("#fc-savemenu").is_visible())
    p.evaluate("() => { window.__t = 0; new MutationObserver(() => { __t = __t || performance.now(); }).observe(document.querySelector('#fc-thread'), { childList: true, subtree: true }); document.querySelector('#fc-go').addEventListener('click', () => { window.__s = performance.now(); }, { capture: true, once: true }); }")
    p.fill("#fc-q", "average revenue by region"); p.click("#fc-go"); p.wait_for_timeout(2500); ms = p.evaluate("__t - __s"); check("Send answers the finger within 400 ms", 0 <= ms < 400, ms); check("the answer is there and right", "25.49" in p.inner_text("#fc-thread")); check("no page errors on the phone", not p.errs, p.errs)
    d = page(b, viewport={"width": 1440, "height": 900}); opened(d); d.click("#profile-open"); d.wait_for_timeout(350); o = d.evaluate("(() => { const e = document.querySelector('#profile'), c = getComputedStyle(e); return [parseFloat(c.transformOrigin) / e.offsetWidth, c.opacity]; })()"); check("a dialog grows from the button that opened it", o[0] > .9 and o[1] == "1", o); d.keyboard.press("Escape"); d.wait_for_function("getComputedStyle(document.querySelector('#profile')).display === 'none'", timeout=900); check("and closes", not d.locator("#profile").is_visible())
    g = d.locator("#rail-grip").bounding_box(); d.mouse.move(g["x"] + 3, 400); d.mouse.down(); d.mouse.move(g["x"] + 400, 400, steps=5); a = d.evaluate("parseFloat(document.documentElement.style.getPropertyValue('--rail-w'))"); d.mouse.up(); d.wait_for_timeout(300); z = d.evaluate("parseFloat(document.documentElement.style.getPropertyValue('--rail-w'))"); check("the panel gives a little past its limit and springs back", 340 < a <= 366 and z == 340, (a, z)); check("no page errors on the laptop", not d.errs, d.errs)
    r = page(b, reduced_motion="reduce", **PH); opened(r); r.click("#os-menu"); r.wait_for_timeout(30); s = r.evaluate("(() => { const c = getComputedStyle(document.querySelector('#os-tabs')); return [c.opacity, c.transform]; })()"); check("less motion asked for: the menu is simply there", s == ["1", "none"], s); check("no page errors with less motion", not r.errs, r.errs)
print(f"{n - bad} of {n} passed"); sys.exit(1 if bad else 0)
