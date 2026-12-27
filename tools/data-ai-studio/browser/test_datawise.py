"""Datawise Lab in the page: all 29 lessons from the link to the result and back, the research steps, the files, the way it fails, and that the normal studio stays as it was.
The public files of Datawise are read from DATAWISE (a checkout of stats-you-can-see), so nothing leaves the machine."""
import json, mimetypes, os, sys, zipfile
sys.path.insert(0, os.path.dirname(__file__))
from lib import *
D = os.environ.get("DATAWISE", ""); PORT = "http://localhost:8123/stats-you-can-see/"; M = json.load(open("docs/data/datawise-v1.json")); LOG = []
if not os.path.isdir(D): print("skipped: set DATAWISE to a checkout of stats-you-can-see"); sys.exit(0)
def page(b, vp=(1280, 900), dark=False, down=False, bad=False):
    c, p, errs = make(b, vp, dark=dark, light=not dark, lab=True)
    def r(rt):
        f = os.path.join(D, rt.request.url.split("/stats-you-can-see/", 1)[1].split("?")[0]); LOG.append(rt.request.url)
        if down: return rt.abort()
        if bad: return rt.fulfill(status=200, body="a,b\n1,2\n", headers={"access-control-allow-origin": "*"}, content_type="text/csv")
        rt.fulfill(status=200, body=open(f, "rb").read(), headers={"access-control-allow-origin": "*"}, content_type=mimetypes.guess_type(f)[0] or "text/plain") if os.path.isfile(f) else rt.fulfill(status=404)
    c.route("**/stats-you-can-see/data/**", r)
    class E(list):   # about:blank has no storage; that message is not ours
        def __iter__(s): return (x for x in errs if "Access is denied" not in x)
        def __bool__(s): return any(True for _ in s)
    p.errs = E(); return p
go = lambda p, h: (p.goto("about:blank"), p.goto(BASE + h), p.wait_for_selector(".dw h1"))
load = lambda p: (p.click("button:has-text('Load the data')"), p.wait_for_selector(".dw-c", state="detached"))
with sync_playwright() as pw:
    b = pw.chromium.launch(); p = page(b); good = []
    for e in [x for x in M["episodes"] if os.environ.get("ONLY", str(x["n"])) == str(x["n"])]:
        n = e["n"]; LOG.clear(); go(p, f"#/datawise/{n}/practice"); before = list(LOG); q = p.inner_text(".dw h1"); body = p.inner_text(".dw-c"); load(p); p.locator(".dw-o button").nth(e["predict"]["answer"]).click(); p.click("button:has-text('Calculate:')"); p.wait_for_selector("#dw-result .dw-n")
        p.locator("#dw-result summary").evaluate_all("a => a.forEach(x => { x.parentElement.open = true; })"); rows = p.locator("#dw-result .dw-lv tbody tr td:last-child").all_inner_texts(); txt = p.inner_text("#dw-result"); back = p.get_attribute("a:has-text('Return to Datawise')", "href"); p.wait_for_function("document.querySelectorAll('#dw-result .katex').length > 1")
        ok = [not before, q == e["question"], e["dataset"]["source"] in body, len(LOG) == 1 and LOG[0].endswith(e["dataset"]["path"]), rows == ["Same"] * len(e["expected"]), "Your prediction was right" in txt, "NaN" not in txt and "undefined" not in txt, p.locator("#dw-result svg, #dw-result .bars").count() > 0, back == PORT + e["lesson"]]
        good.append(all(ok)); check(f"lesson {n}: link, consent, data, question, result, picture, way back", all(ok), "" if all(ok) else (ok, rows, txt[:200]))
    check("no page errors in 29 lessons", not p.errs, list(p.errs)[:2])
    # state is kept, settings can be moved
    go(p, "#/datawise/12/practice"); load(p); check("a finished lesson comes back with its result", p.locator("#dw-result .dw-n").count() == 1)
    lo = p.inner_text("#dw-result .dw-n"); p.locator("#dw-result input[type=range]").evaluate("e => { e.value = 60; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }"); x = p.inner_text("#dw-result .dw-n"); check("the interval follows the slider", x != lo and "60%" in x); p.click("button:has-text('Back to the lesson')"); check("and goes back", p.inner_text("#dw-result .dw-n") == lo)
    # research: invalidation and files
    go(p, "#/datawise/22/research"); load(p); st = lambda i: p.locator(".dw-st button").nth(i).click()
    st(2); p.fill(".dw-note input", "Do richer districts score higher?"); st(1); p.fill(".dw-note textarea", "Money and school"); p.wait_for_timeout(350); st(4); p.locator(".dw-sel select").nth(1).select_option("income"); st(7); check("the method is suggested with a reason", "Linear regression" in p.inner_text(".dw-pane") and "Why:" in p.inner_text(".dw-pane")); st(8); p.click(".dw-pane button:has-text('Run the analysis')"); r = p.inner_text("#dw-result"); check("a new pair of variables is calculated", "1.879" in r or "1.88" in r, r[:160]); check("no comparison is claimed for it", "Python" not in r.split("5. Repeat it")[-1][:30])
    st(4); p.locator(".dw-sel select").nth(1).select_option("class_size"); check("a changed variable marks only steps 9 to 11", p.locator(".dw-st .stale").count() == 3 and "Your notes stay" in p.inner_text(".dw-pane")); st(1); check("notes stay", p.input_value(".dw-note textarea") == "Money and school"); st(10); check("no old result is shown", "Run step 9 again" in p.inner_text(".dw-pane")); st(8); p.click(".dw-pane button:has-text('Run the analysis')"); st(9); check("a check with another method", "Correlation:" in p.inner_text(".dw-pane")); st(10); p.fill(".dw-note textarea", "Small classes, <b>better</b> scores"); p.wait_for_timeout(350)
    F = {}
    for t, ext in (("Report, for Word", "doc"), ("Notebook", "ipynb"), ("Results (.csv)", "csv"), ("Everything", "zip"), ("Project file", "json"), ("Result for Datawise", "json")):
        with p.expect_download() as d: p.click(f".dw-s .row button:has-text('{t}')")
        F[t] = "/tmp/dw-" + d.value.suggested_filename; d.value.save_as(F[t]); check(f"file: {t}", os.path.getsize(F[t]) > 40 and F[t].endswith(ext))
    doc = open(F["Report, for Word"]).read(); check("the report holds question, result and source, and no markup from notes", "Do richer districts score higher?" in doc and "&lt;b&gt;" in doc and "SHA-256" in doc); nb = json.load(open(F["Notebook"])); check("the notebook is valid", nb["nbformat"] == 4 and any(c["cell_type"] == "code" for c in nb["cells"])); z = zipfile.ZipFile(F["Everything"]); check("the archive opens", z.testzip() is None and {"analysis.py", "schools.csv", "report.html", "project.json"} <= set(z.namelist())); ro = json.load(open(F["Result for Datawise"])); check("the result follows the shared format", ro["spec"] == "datawise-result" and ro["episode"] == 22 and len(ro["results"]) >= 3)
    p.evaluate("localStorage.removeItem('datawise-lab-v1')"); go(p, "#/datawise"); check("the list holds 29 lessons", p.locator(".dw-l button").count() == 29); p.set_input_files(".dw-own input", F["Project file"]); p.wait_for_selector(".dw-c"); check("a saved project opens again", p.inner_text(".dw h1") == "Do richer districts score higher?")
    open("/tmp/dw-bad.json", "w").write('{"spec":"datawise-project","episode":99}'); go(p, "#/datawise"); p.set_input_files(".dw-own input", "/tmp/dw-bad.json"); p.wait_for_timeout(200); check("a wrong project is refused", "not a saved Datawise project" in p.inner_text("#lab-toast"))
    p.fill(".lb-find input >> nth=-1", "malaria"); p.wait_for_timeout(100); check("search in the list", p.locator(".dw-l button").count() == 1)
    # addresses
    for h, w in (("#/datawise/99/practice", "does not exist"), ("#/datawise/16/hack", ""), ("#/datawise/<img src=x>", "")): p.goto("about:blank"); p.goto(BASE + h); p.wait_for_timeout(700); check(f"address {h}", (w in p.inner_text("body")) and not p.errs, list(p.errs)[:1])
    # code tabs say honestly what was run
    go(p, "#/datawise/16/practice"); load(p); p.click("summary:has-text('other programs')"); T = {}
    for k in p.locator(".dw-s .lb-seg button").all_text_contents(): p.click(f".dw-s .lb-seg button:has-text('{k}')"); T[k] = p.locator(".dw-s:has(.dw-code)").inner_text()
    check("SPSS and Stata: it says what was not run", "not run in SPSS itself" in T["SPSS"] and "not run here" in T["Stata"] and "was run" in T["Python"] and "was run" in T["R"])
    # into the full studio with the same data
    p.click("button:has-text('Continue in the full studio')"); p.wait_for_function("typeof T !== 'undefined' && T && T.cols && T.cols.length === 3", timeout=20000); check("the table opens in the normal studio", p.evaluate("document.documentElement.dataset.page || ''") == "" and p.evaluate("T.name").startswith("teeth"))
    # failures
    q = page(b, down=True); go(q, "#/datawise/16/practice"); q.click("button:has-text('Load the data')"); q.wait_for_function("document.querySelector('.dw-c [role=status]').textContent.includes('cannot be reached')"); check("offline: a clear message and another way", True); q.set_input_files(".dw-c input[type=file]", os.path.join(D, "data/episode-16/teeth.csv")); q.wait_for_selector(".dw-o"); check("the same file from the device works", True)
    q = page(b, bad=True); go(q, "#/datawise/16/practice"); q.click("button:has-text('Load the data')"); q.wait_for_function("document.querySelector('.dw-c [role=status]').textContent.includes('no longer fits')"); check("a changed file is not used", q.locator(".dw-o").count() == 0)
    q = page(b); q.goto(BASE); q.wait_for_timeout(800); check("direct visitors see the normal start", q.locator(".dw").count() == 0 and q.evaluate("document.documentElement.dataset.page || ''") == ""); LOG.clear(); q.click("#side [data-k=datawise]"); q.wait_for_selector(".dw-l"); check("the entry in the navigation", q.url.endswith("#/datawise") and not LOG); q.click("#side [data-k=projects]"); q.wait_for_timeout(200); check("other pages still open", q.locator(".dw").count() == 0); q.go_back(); q.wait_for_selector(".dw-l"); check("the back button works", True)
    # a first visit: from a lesson nothing stands in the way, everybody else is asked for a name as always
    c = b.new_context(viewport={"width": 390, "height": 844}, service_workers="block"); q = c.new_page(); q.goto(BASE + "#/datawise/5/practice"); q.wait_for_selector("button:has-text('Load the data')"); q.wait_for_timeout(400); check("first visit from a lesson: no question in the way", q.locator("#profile[open]").count() == 0)
    q.goto("about:blank"); q.goto(BASE); q.wait_for_timeout(600); check("first normal visit still asks for a name", q.locator("#profile[open]").count() == 1); c.close()
    # sizes and colours
    AXE = os.environ.get("AXE")
    for vp in ((320, 700), (390, 844), (768, 1024), (1024, 768), (1280, 800), (1920, 1080)):
        for dark in (False, True):
            q = page(b, vp, dark); wide = []
            for h in ("#/datawise", "#/datawise/22/learn", "#/datawise/17/practice", "#/datawise/26/research"):
                go(q, h)
                if h.count("/") > 1: load(q); (q.click("button:has-text('Calculate:')") if "research" not in h else q.locator(".dw-st button").nth(8).click()); q.wait_for_timeout(250)
                if q.evaluate("(() => { const h = document.querySelector('.dw').parentElement; return h.scrollWidth - h.clientWidth; })()") > 1: wide.append(h)
                if AXE and vp[0] in (390, 1280): q.add_script_tag(path=AXE); v = q.evaluate("axe.run('.dw', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then(r => r.violations.map(v => v.id + ' ' + v.nodes[0].html.slice(0, 120)))"); check(f"axe {vp[0]} {'dark' if dark else 'light'} {h}", not v, v[:2])
                if vp[0] in (390, 1280): shot(q, f"datawise-{vp[0]}-{'dark' if dark else 'light'}-{h.replace('#/', '').replace('/', '-')}.png")
            check(f"{vp[0]} px {'dark' if dark else 'light'}: nothing sticks out", not wide and not q.errs, (wide, list(q.errs)[:1])); q.context.close()
    b.close()
print(f"{sum(res)} of {len(res)} passed"); sys.exit(0 if all(res) else 1)
