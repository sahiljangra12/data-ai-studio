"""The Scientific Glass workspace (lab.css, lab.js, grid.js, canvas.js, papers.js, pages.js), used the way a person uses it.
The studio is opened as published, the real AI service is never reached, and nothing is sent anywhere."""
import io, re, zipfile, tempfile, sys
from lib import *
CSV = "docs/data/sample-shop-sales.csv"; tmp = tempfile.mkdtemp()
def settled(p, n, t=240000): p.wait_for_function(f"() => FileChat.S.log.length > {n} && !FileChat.S.busy && !FileChat.S.planning", timeout=t); p.wait_for_timeout(500)
def ask(p, q):
    n = p.evaluate("FileChat.S.log.length"); p.fill("#fc-q", q); p.press("#fc-q", "Enter"); settled(p, n)
def load(p, f=CSV): p.set_input_files("#file", f); p.wait_for_selector(".studio.has-file", timeout=60000); p.wait_for_timeout(900)
def saved(p, click):
    with p.expect_download(timeout=180000) as d: click()
    path = os.path.join(tmp, d.value.suggested_filename); d.value.save_as(path); return path
def view(p, v): p.locator(f".cv-tabs button[data-v='{v}']").click(); p.wait_for_timeout(350)
def sub(p, v): p.locator(f".cv-sub button[data-s='{v}']").click(); p.wait_for_timeout(350)
text = lambda p, s: p.locator(s).first.inner_text()
WIDE = "() => document.documentElement.scrollWidth - innerWidth"

def lab(b, vp=(1440, 900), **k): return make(b, vp=vp, side=False, wait=True, public=True, lab=True, **k)
def look(b):
    """The Launch look: a black start whatever the device prefers, a choice that stays, dots on the home screen, one small drawing for each page, nothing behind the work."""
    c = b.new_context(viewport={"width": 1280, "height": 850}, service_workers="block", color_scheme="light"); c.route("https://**", lambda r: r.abort()); c.add_init_script("localStorage.setItem('studio-profile-v1', '{}')"); p = c.new_page(); p.goto(BASE); p.wait_for_timeout(900)
    theme = lambda: p.evaluate("document.documentElement.dataset.theme"); shot = lambda: p.evaluate("(() => { const c = document.querySelector('#lab-dots'); if (!c || !c.width || getComputedStyle(c).display === 'none') return ''; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, h = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) { n++; h = (h * 31 + i + d[i]) | 0; } return n > 50 ? String(h) : ''; })()"); check("the studio opens dark, also on a device set to light", theme() == "dark")
    def pick(t): p.evaluate("Lab.go('settings')"); p.locator(f"#lab-page [aria-label=Appearance] button:has-text('{t}')").click(); p.evaluate("Lab.go('home')"); p.wait_for_timeout(300)
    pick("Match device"); check("matching the device is a choice", theme() == "light"); p.reload(); p.wait_for_timeout(700); check("and it is kept", theme() == "light"); p.emulate_media(color_scheme="dark"); p.wait_for_timeout(300); check("and follows the device", theme() == "dark"); pick("Light"); p.reload(); p.wait_for_timeout(700); check("so is Light", theme() == "light"); pick("Dark")
    a = shot(); p.wait_for_timeout(700); check("the dots on home are there and move, slowly", a and shot() not in ("", a)); check("no pictures are fetched", p.evaluate("performance.getEntriesByType('resource').filter(r => /\\.(webp|jpe?g)/.test(r.name)).length") == 0)
    p.emulate_media(reduced_motion="reduce", color_scheme="dark"); p.wait_for_timeout(300); a = shot(); p.wait_for_timeout(600); check("with reduced motion they stand still", a and shot() == a); p.emulate_media(reduced_motion="no-preference", color_scheme="dark")
    load(p); p.fill("#fc-q", "average of " + p.evaluate("T.cols.find(c => c.type === 'num' || c.kind === 'num')?.name || T.cols[1].name")); p.keyboard.press("Enter"); p.wait_for_selector(".tolatest", state="attached"); p.wait_for_function("!FileChat.S.busy"); p.wait_for_timeout(900)
    arrow = lambda on: (p.evaluate("on => document.querySelector('.tolatest').classList.toggle('show', on)", on), p.wait_for_timeout(500), p.evaluate("(() => { const s = getComputedStyle(document.querySelector('.tolatest')); return s.opacity + s.pointerEvents; })()"))[2]; check("the arrow to the latest message is hidden when there is nothing below, and shows when there is", (arrow(False), arrow(True)) == ("0none", "1auto")); arrow(False)
    check("nothing lies behind the work", shot() == "" and p.evaluate("getComputedStyle(document.querySelector('.pane')).backgroundColor") == "rgb(0, 0, 0)"); p.locator(".lb-new").click(); p.wait_for_timeout(500); check("home has its dots again", shot())
    seen = set()
    for k in ["projects", "datasets", "explore", "analyses", "reports", "history", "datawise"]: p.evaluate("k => Lab.go(k)", k); p.wait_for_timeout(1000); a = shot(); p.wait_for_timeout(300); check(f"{k} has its own drawing, and it rests", a and shot() == a and a not in seen); seen.add(a); check(f"{k}: it covers nothing that can be pressed or read", p.evaluate("(() => { const c = document.querySelector('#lab-dots').getBoundingClientRect(); return ![...document.querySelectorAll('#lab-page :is(h1,p,button,input,select,a)')].some(e => { const g = document.createRange(); g.selectNodeContents(e); const r = /H1|P/.test(e.tagName) ? g.getBoundingClientRect() : e.getBoundingClientRect(); return r.width && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top; }); })()"))
    p.evaluate("Lab.go('settings')"); p.wait_for_timeout(300); check("settings has none", shot() == "")
    c.close()
def panel(b):
    """The glass panel: folded and open, the names beside its icons, the branch of projects, the second view, night mode, the drawer."""
    c, p, errs = lab(b, vp=(1440, 900), dark=True); p.goto(BASE); p.wait_for_timeout(900)
    cls = lambda k: p.evaluate("k => document.documentElement.classList.contains(k)", k); w = lambda: p.evaluate("document.querySelector('#side').getBoundingClientRect().width"); fold = lambda: (p.locator(".lb-fold").click(), p.wait_for_timeout(600))
    if cls("ns-off"): fold()
    load(p); ask(p, "What is the average revenue by region?"); check("the panel is glass", "blur" in p.evaluate("(s => s.backdropFilter || s.webkitBackdropFilter)(getComputedStyle(document.querySelector('#side')))"))
    check("the branch names the project that is open", p.locator(".lb-tree button[aria-current=true]").count() == 1)
    more = lambda: p.locator(".lb-others"); check("four places show, the rest wait under More", not p.locator("#side [data-k=datasets]").is_visible() and more().get_attribute("aria-expanded") == "false"); more().click(); check("More opens them", all(p.locator(f"#side [data-k={k}]").is_visible() for k in ["datasets", "analyses", "history", "datawise"]) and more().get_attribute("aria-expanded") == "true"); more().click(); check("and closes them", not p.locator("#side [data-k=datasets]").is_visible())
    p.evaluate("Lab.go('analyses')"); p.wait_for_timeout(300); check("on one of them it opens by itself", p.locator("#side [data-k=analyses][aria-current=page]").is_visible()); p.evaluate("Lab.go(null)"); p.wait_for_timeout(300); check("and closes again after", more().get_attribute("aria-expanded") == "false")
    p.locator(".lb-twig").click(); check("the branch folds, and says so", not p.locator(".lb-tree").is_visible() and p.locator(".lb-twig").get_attribute("aria-expanded") == "false"); p.reload(); p.wait_for_timeout(1500); check("and stays folded after a reload", not p.locator(".lb-tree").is_visible()); p.locator(".lb-twig").click()
    p.locator(".lb-every").click(); p.wait_for_timeout(600); check("All projects slides in, and takes the keyboard", p.evaluate("document.activeElement.getAttribute('aria-label')") == "Back to the navigation" and p.locator("#side-list .ns-go").is_visible() and p.evaluate("document.querySelector('.lb-view').inert"))
    p.fill("#side-q", "zzz"); p.wait_for_timeout(200); check("its search filters the list", p.locator("#side-list .ns-go").count() == 0); p.fill("#side-q", ""); p.keyboard.press("Escape"); p.wait_for_timeout(600); check("Escape goes back to where one was", p.evaluate("document.activeElement.className") == "lb-every" and p.locator(".lb-mid").is_visible())
    p.locator(".lb-every").click(); p.wait_for_timeout(500); p.locator(".lb-add").click(); p.wait_for_timeout(600); check("New project from the second view", cls("at-home") and not p.evaluate("document.querySelector('.lb-view').inert"))
    p.locator(".lb-tree button").first.click(); p.wait_for_timeout(1500); check("a project opens from the branch", cls("lab-file"))
    t = lambda: p.evaluate("document.documentElement.dataset.theme"); n = p.locator(".lb-night"); n.click(); p.wait_for_timeout(200); check("night mode off gives the light look", t() == "light" and n.get_attribute("aria-checked") == "false"); n.click(); p.wait_for_timeout(200); check("and on again", t() == "dark" and n.get_attribute("aria-checked") == "true")
    p.locator(".lb-seek").click(); p.wait_for_timeout(300); check("Search opens from the panel", p.locator("#lab-find").is_visible()); p.keyboard.press("Escape")
    o = w(); fold(); check("folded, it is a slim pill", o > 230 and w() < 70 and p.locator(".lb-fold").get_attribute("aria-label") == "Open the navigation")
    ins = p.evaluate("(() => { const s = document.querySelector('#side').getBoundingClientRect(); return [...document.querySelectorAll('.lb-view:first-child button, .lb-disc')].filter(b => b.offsetParent).every(b => { const r = b.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - s.left - s.width / 2) < 1.5 && r.top >= s.top && r.bottom <= s.bottom; }); })()"); check("every icon sits in the middle of it", ins)
    for k, name in [("explore", "Explore"), ("projects", "Projects"), ("settings", "Settings")]: p.hover(f"#side [data-k={k}]"); p.wait_for_timeout(150); check(f"{k} names itself", p.locator("#lab-tip").is_visible() and p.locator("#lab-tip").text_content() == name, p.locator("#lab-tip").text_content())
    p.mouse.move(900, 400); p.wait_for_timeout(150); check("the name goes with the pointer", not p.locator("#lab-tip").is_visible()); p.locator("#side [data-k=explore]").click(); p.wait_for_timeout(300); check("a folded icon still opens its page", p.evaluate("document.documentElement.dataset.page") == "explore")
    p.set_viewport_size({"width": 1100, "height": 560}); p.wait_for_timeout(400); r = p.evaluate("(() => { const s = document.querySelector('#side').getBoundingClientRect(); return [s.top, s.bottom, document.querySelector('.lb-user').getBoundingClientRect().bottom]; })()"); check("in a low window it stays inside, with the profile in reach", r[0] >= 0 and r[1] <= 560 and r[2] <= r[1], r)
    p.set_viewport_size({"width": 390, "height": 844}); p.wait_for_timeout(400); check("on a phone it is put away", not p.locator("#side").is_visible() or p.evaluate("document.querySelector('#side').getBoundingClientRect().right") <= 0); p.locator("#lab-bar [aria-label='Open the navigation']").click(); p.wait_for_timeout(600); check("and comes as a drawer", p.evaluate("document.querySelector('#side').getBoundingClientRect().left") >= 0 and p.locator("#side button", has_text="New project").last.is_visible()); check("with the page behind it as wide as before", p.evaluate("document.querySelector('.pane').getBoundingClientRect().width") == 390); p.locator("#side button", has_text="New project").last.click(); p.wait_for_timeout(600); check("which closes on a choice", p.evaluate("document.querySelector('#side').getBoundingClientRect().right") <= 0)
    check("no script errors in the panel", not errs, errs[:3]); c.close()
def onboarding(b):
    c = b.new_context(viewport={"width": 1280, "height": 850}, service_workers="block"); c.route("https://**", lambda r: r.abort()); p = c.new_page(); p.goto(BASE); p.wait_for_timeout(700)
    check("first visit asks for a name, an avatar and a profession, and nothing else", p.locator("#profile[open]").count() == 1 and p.locator("#profile label:visible").count() >= 3 and p.locator("#profession option").count() == 11)
    p.click("#profile-skip"); check("it can be skipped", p.locator("#profile[open]").count() == 0 and re.match(r"Good (morning|afternoon|evening)\.", text(p, ".greet"), re.I))
    p.click(".lb-user"); p.fill("#profile-name", "Asha"); p.select_option("#profession", "Researcher"); p.click("#profile-save"); p.wait_for_timeout(300)
    check("a name and a profession change the greeting and the depth of answers", ", asha." in text(p, ".greet").lower() and p.evaluate("StudioMode.id()") == "researcher", text(p, ".greet")); c.close()

def desktop(b):
    c, p, errs = lab(b, light=True); p.goto(BASE); p.wait_for_timeout(900)
    check("home: one composer, projects, workflows; no AI model to choose", p.locator("#fc-q").is_visible() and p.locator("#lab-home .lb-starts button").count() == 4 and not p.locator("#fc-brain, #fc-model").first.is_visible() and p.get_attribute("#fc-q", "placeholder").startswith("Ask, analyze, research"))
    ask(p, "What is 15% of 240?"); check("a general question gets a conversation and no canvas", "36" in text(p, ".msg.ai .aitext") and not p.locator("#explore").is_visible())
    p.locator(".lb-new").click(); p.wait_for_timeout(300); load(p)
    check("opening a file makes a project, saved before any question", p.evaluate("Chats.list().some(c => c.name === 'sample-shop-sales.csv')"))
    o = text(p, "#cv-body"); check("the overview gives counted facts, and marks its guess about the subject", all(x in o for x in ["3,092", "Duplicate rows", "14", "Inferred from column names", "Suggested analyses"]), o[:120])
    check("opening a file runs no analysis by itself", p.evaluate("FileChat.S.log.length") == 0)
    # data explorer
    view(p, "data"); p.wait_for_timeout(300); check("the table draws only the rows in view", 10 < p.evaluate("Grid.drawn()") < 80 and "3,092 rows" in text(p, ".dg-note"))
    p.evaluate("document.querySelector('.dg-view').scrollTop = 1e7"); p.wait_for_timeout(300); check("and scrolls to the last one", "3,092" in text(p, ".dg-r:last-child .no"))
    p.locator(".dg-h button[title=revenue]").click(); p.wait_for_timeout(200); t = text(p, ".dg-side"); check("a number column's inspector", all(x in t for x in ["Mean", "Median", "Std. deviation", "quartile", "Possible outliers", "Missing"]))
    truth = p.evaluate("() => { const c = T.cols.find(x => x.name === 'revenue'), v = [...c.v].filter(x => !isNaN(x)).sort((a, b) => a - b), q = f => { const h = (v.length - 1) * f, l = Math.floor(h); return v[l] + (v[Math.ceil(h)] - v[l]) * (h - l); }, i = q(.75) - q(.25); return v.filter(x => x < q(.25) - 1.5 * i || x > q(.75) + 1.5 * i).length; }"); check("its outlier count is right", f"{truth} (" in t, truth)
    p.locator(".dg-side .pair input").first.fill("100"); p.locator(".dg-side .pair input").first.press("Tab"); p.wait_for_timeout(300); n = p.evaluate("[...T.cols.find(c => c.name === 'revenue').v].filter(x => x >= 100).length"); check("a filter keeps the matching rows and leaves the table alone", f"{n} of 3,092" in text(p, ".dg-note") and p.evaluate("T.n") == 3092, n)
    p.locator(".dg-side button:has-text('Sort')").click(); p.wait_for_timeout(200); p.locator(".dg-bar button:has-text('Clear')").click(); p.wait_for_timeout(200)
    sub(p, "quality"); check("the quality page names the repeated rows", "3 rows exactly repeat" in text(p, "#cv-body")); sub(p, "sheet"); check("the spreadsheet opens in the canvas", p.locator("#pane-sheet").is_visible()); sub(p, "sql"); check("so does SQL", p.locator("#sql-text").is_visible())
    # results
    ask(p, "Total revenue by region"); p.wait_for_timeout(1200); check("a chart opens in Results; the conversation keeps a card for it", p.locator(".cv-res .fig svg").count() >= 1 and p.locator(".lb-card:visible").count() == 1 and "Highest: East" in text(p, ".cv-fig .cap"))
    p.locator(".cv-fig .acts button:has-text('Download')").first.click(); f = saved(p, lambda: p.locator("[role=menuitem]", has_text="SVG").first.click()); check("the chart saves as SVG", b"<svg" in open(f, "rb").read()[:200])
    p.locator(".cv-fig .acts button:has-text('Expand')").first.click(); p.wait_for_timeout(900); check("and opens full size", p.locator(".cv-zoom[open] svg").count() >= 1); p.keyboard.press("Escape")
    ask(p, "Run a regression of revenue on units, unit_price"); t = text(p, "#cv-body"); check("a regression: table, fit, checks", all(x in t for x in ["Rows used", "Adjusted R²", "95% interval", "unit_price", "warning"]), t[:90])
    b1 = p.evaluate("FileChat.S.log.at(-1).model.coef.find(c => c.name === 'units').b"); own = p.evaluate("() => { const g = n => T.cols.find(c => c.name === n).v; return Stats.ols ? Stats.ols(Float64Array.from(g('revenue')), [Float64Array.from(g('units')), Float64Array.from(g('unit_price'))]).coef[1].b : null; }"); check("its coefficient agrees with a second calculation", own is not None and abs(b1 - own) < 1e-6, (b1, own))
    ask(p, "Add region as a control"); check("a follow-up adds a control to the same model", p.evaluate("FileChat.S.log.at(-1).model.xs.join()") == "units,unit_price,region")
    view(p, "models"); sub(p, "compare"); t = text(p, "#cv-body"); check("the two models stand side by side", "(1)" in t and "(2)" in t and "region=West" in t and "Adjusted R²" in t); f = saved(p, lambda: p.locator("#cv-body button:has-text('LaTeX')").click()); check("the comparison saves as a LaTeX table", "\\toprule" in open(f).read())
    # verification
    view(p, "verify"); t = text(p, "#cv-body"); check("verification separates passed, warnings and not checked", all(x in t for x in ["Passed", "Warning", "Not checked", "Dataset identity", "Second reader"])); check("it notices that revenue is units × unit_price", "revenue is units × unit_price" in t)
    p.locator("#cv-body button:has-text('Run it again')").click(); p.wait_for_function("() => /came out the same|numbers differ/.test(document.querySelector('#cv-body').innerText)", timeout=120000); check("running it again reproduces it", "came out the same" in text(p, "#cv-body"))
    p.locator(".lb-more").click(); p.locator(".lb-pop button", has_text="Executed code").click(); p.wait_for_timeout(350); t = text(p, "#cv-body"); check("the code that ran is there", "regress revenue units unit_price" in t and "smf.ols" in t); sub(p, "python"); check("the Python console opens", p.locator("#pane-code").is_visible())
    # a change to the table
    ask(p, "remove duplicate rows"); check("a change leaves the original file alone", p.evaluate("T.n") == 3089 and p.evaluate("FileChat.S.chat.source.blob.size") == os.path.getsize(CSV)); view(p, "data"); sub(p, "changes"); t = text(p, "#cv-body"); check("and is listed as a version", "Version 2" in t and "3 fewer rows" in t, t[:200])
    p.evaluate("t => Canvas.open('verify', { turn: FileChat.S.log.find(x => x.model) })", None); check("an earlier model now says its table has changed", "The table has changed since this answer" in text(p, "#cv-body"))
    p.locator("#cv-body button:has-text('Run it again')").click(); p.wait_for_function("() => /came out the same|numbers differ/.test(document.querySelector('#cv-body').innerText)", timeout=120000); check("and running it again fails honestly", "Failed" in text(p, "#cv-body") and "numbers differ" in text(p, "#cv-body"))
    # panels
    w = p.locator("#filechat").bounding_box()["width"]; d = p.locator("#divider").bounding_box(); p.mouse.move(d["x"] + 4, 400); p.mouse.down(); p.mouse.move(d["x"] + 124, 400, steps=4); p.mouse.up(); p.wait_for_timeout(400); w2 = p.locator("#filechat").bounding_box()["width"]; check("panels resize by dragging", 90 < w2 - w < 150, (w, w2))
    p.locator("[aria-label='Fill the window']").click(); p.wait_for_timeout(200); check("the canvas fills the window", not p.locator("#filechat").is_visible()); p.keyboard.press("Escape"); p.locator("[aria-label='Close the workspace']").click(); p.wait_for_timeout(300); check("it can be closed, and the charts come back into the conversation", not p.locator("#explore").is_visible() and p.locator("#fc-thread .vizzes figure").first.bounding_box()["x"] > 0); p.locator("[aria-label='Layout of this window']").click(); p.locator(".lb-pop .it", has_text="Conversation and workspace").click(); p.wait_for_timeout(300)
    # report
    view(p, "report"); check("the report starts from the results", p.locator(".rs-s").count() >= 9 and "Linear regression" in p.locator("textarea[aria-label=Methodology]").input_value()); p.fill("textarea[aria-label=Interpretation]", "Region matters little here."); p.wait_for_timeout(600)
    def export(n): p.locator(".rs-bar button:has-text('Export')").click(); p.wait_for_timeout(150); return saved(p, lambda: p.locator(f".lb-pop button.it:has-text('{n}')").click())
    f = export("PDF"); check("PDF", open(f, "rb").read(5) == b"%PDF-", os.path.getsize(f))
    f = export("Word"); import docx; d = docx.Document(f); body = "\n".join(x.text for x in d.paragraphs); check("Word opens, with the edited words, tables and the figure", "Region matters little here." in body and len(d.tables) >= 3 and len(d.inline_shapes) >= 1, (len(d.tables), len(d.inline_shapes)))
    f = export("LaTeX"); z = zipfile.ZipFile(f); check("LaTeX with its figures", "main.tex" in z.namelist() and any(n.endswith(".png") for n in z.namelist())); open(os.path.join(tmp, "main.tex"), "wb").write(z.read("main.tex")); z.extractall(os.path.join(tmp, "tex"))
    f = export("Markdown"); check("Markdown", "Region matters little here." in open(f).read())
    pid = p.evaluate("Lab.active()"); p.wait_for_timeout(500)
    # library
    p.locator(".lb-nav button[data-k=projects]").click(); p.wait_for_timeout(500); check("the project library counts what is in each project", "1 dataset" in text(p, "#lab-page") and re.search(r"[4-9] analyses", text(p, "#lab-page")), text(p, "#lab-page")[-160:])
    p.locator("#lab-page [aria-label^='Options for sample-shop-sales']").click(); p.locator(".lb-pop button.it:has-text('Rename')").click(); p.keyboard.type("Shop 2026"); p.keyboard.press("Enter"); p.wait_for_timeout(500); check("rename", "Shop 2026" in text(p, "#lab-page") and "Shop 2026" in text(p, ".lb-tree"))
    p.locator("#lab-page [aria-label='Options for Shop 2026']").click(); p.locator(".lb-pop button.it:has-text('Duplicate')").click(); p.wait_for_timeout(600); check("duplicate", "Shop 2026 copy" in text(p, "#lab-page"))
    p.locator("#lab-page [aria-label='Options for Shop 2026 copy']").click(); p.locator(".lb-pop button.it:has-text('Archive')").click(); p.wait_for_timeout(400); gone = "Shop 2026 copy" not in text(p, "#lab-page .lb-rows"); p.locator("#lab-page button:has-text('Archived')").click(); p.wait_for_timeout(300); check("archive", gone and "Shop 2026 copy" in text(p, "#lab-page"))
    p.locator("#lab-page [aria-label='Options for Shop 2026 copy']").click(); p.locator(".lb-pop button.it:has-text('Delete')").click(); p.wait_for_timeout(200); asked = "cannot be undone" in text(p, "dialog.lb-dlg"); p.locator("dialog.lb-dlg button:has-text('Delete')").click(); p.wait_for_timeout(500); check("delete asks first", asked and p.evaluate("Chats.list().filter(c => c.kind === 'table').length") == 1)
    for k, w in [("datasets", "sample-shop-sales.csv"), ("analyses", "Add region as a control"), ("history", "remove duplicate rows"), ("reports", "Analysis of")]: (p.locator(f".lb-nav button[data-k={k}]").is_visible() or p.locator(".lb-others").click()); p.locator(f".lb-nav button[data-k={k}]").click(); p.wait_for_timeout(500); check(f"{k} lists the work", w in text(p, "#lab-page"))
    p.locator(".lb-nav button[data-k=explore]").click(); p.wait_for_timeout(300); p.fill("#lab-page input[type=search]", "forecast"); p.wait_for_timeout(300); check("workflows can be searched", p.locator(".wf").count() >= 1 and "Forecast" in text(p, ".wf h4"))
    # reopen after a reload. A project comes back on the view it was left on (handy.js, checked in test_handy.py); here that memory is cleared first, to see where one without it opens
    p.add_init_script("localStorage.removeItem('studio-place-v1')")
    p.goto(BASE + "?again"); p.wait_for_timeout(900); check("home offers the project again", "Shop 2026" in text(p, "#lab-home")); p.locator("#lab-home .lb-row").first.click(); p.wait_for_function("() => FileChat.S.log.length >= 4 && !FileChat.S.busy && document.querySelectorAll('.cv-res').length >= 3", timeout=240000)
    check("reopening brings back the table, the answers, their models and checks", p.evaluate("T.n") == 3089 and p.evaluate("FileChat.S.log.filter(t => t.model && t.audit).length") == 2 and p.locator(".cv-res").count() >= 3, p.evaluate("[T.n, FileChat.S.log.map(t => [t.q, !!t.model, !!t.audit]), document.querySelectorAll('.cv-res').length, Canvas.cur()]"))
    stuck = 0
    for i in range(12):                                                 # however fast the project comes back, it opens on its results
        p.goto(BASE + f"?again{i}"); p.wait_for_selector("#lab-home .lb-row"); p.wait_for_timeout(60 * (i % 4)); p.locator("#lab-home .lb-row").first.click(); p.wait_for_function("() => FileChat.S.log.length >= 4 && !FileChat.S.busy", timeout=60000); p.wait_for_timeout(250); stuck += p.evaluate("Canvas.cur()") != "results"
    check("a reopened project always opens on its results", stuck == 0, stuck)
    p.evaluate("Canvas.open('report')"); p.wait_for_timeout(400); check("and the edited report", p.locator("textarea[aria-label=Interpretation]").input_value() == "Region matters little here.")
    # themes and search by keyboard
    bg = lambda: p.evaluate("getComputedStyle(document.documentElement).backgroundColor"); a = bg(); p.locator(".lb-night").click(); p.wait_for_timeout(300); check("light to dark, exact colours", a == "rgb(255, 255, 255)" and bg() == "rgb(0, 0, 0)", (a, bg()))
    p.keyboard.press("Control+k"); p.wait_for_timeout(200); p.keyboard.type("unit_pr"); p.wait_for_timeout(200); p.keyboard.press("Enter"); p.wait_for_timeout(600); check("search finds a column and opens it", text(p, ".dg-side h3") == "unit_price")
    check("no page errors", not errs, errs[:3]); check("nothing wider than the window", p.evaluate(WIDE) <= 0); c.close()

def failures(b):
    c, p, errs = lab(b, dark=True); p.goto(BASE); p.wait_for_timeout(600); load(p)
    p.evaluate("() => { window.__py = Py.stata; Py.stata = async () => { throw new Error('The engine stopped.'); }; }"); n = 0
    p.fill("#fc-q", "Run a regression of revenue on units"); p.press("#fc-q", "Enter"); p.wait_for_selector(".lb-retry", timeout=60000); t = text(p, ".msg.ai:last-child"); check("a failure says what happened, what is kept, and offers another try", "The engine stopped." in t and "are kept" in t and "try again" in t.lower(), t)
    p.evaluate("() => { Py.stata = window.__py; }"); p.locator(".lb-retry").click(); settled(p, 0); check("and the retry works", p.evaluate("!!FileChat.S.log.at(-1).model"))
    c.set_offline(True); p.evaluate("() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); dispatchEvent(new Event('offline')); }"); check("offline is said, and local work goes on", "Offline" in text(p, ".lb-sync")); ask(p, "Average units by channel"); check("a local answer without a connection", p.evaluate("FileChat.S.log.at(-1).how") == "builtin"); c.close()

def document_(b):
    from reportlab.pdfgen import canvas as rc
    f = os.path.join(tmp, "policy.pdf"); d = rc.Canvas(f)
    for lines in [["Travel insurance policy", "Issued by Harbour Mutual to J. Rivera.", "This policy covers emergency medical care up to 50,000 dollars."], ["Exclusions", "Skiing and scuba diving injuries are excluded from cover.", "Claims must be filed within 30 days of the incident."]]:
        for i, l in enumerate(lines): d.drawString(72, 740 - 24 * i, l)
        d.showPage()
    d.save(); c, p, errs = lab(b, light=True); p.goto(BASE); p.wait_for_timeout(500); load(p, f); p.wait_for_timeout(500); check("a PDF opens with its own overview", "Pages" in text(p, "#cv-body") and p.locator(".cv-tabs button").count() == 5, text(p, "#cv-body")[:80])
    ask(p, "Which injuries are excluded?"); p.wait_for_timeout(600); t = text(p, "#cv-body"); check("the passage and its page are shown beside the answer", "Page 2" in t and "scuba" in t, t[:160]); check("no page errors with a document", not errs, errs[:2]); c.close()

def model(b):
    c, p, errs = lab(b, light=True); p.goto(BASE); p.wait_for_timeout(500); load(p); p.evaluate("Canvas.ask('Predict units')"); settled(p, 0); t = text(p, "#cv-body"); check("a prediction is scored on unseen rows, against guessing the average", "Held-out RMSE" in t and "Always guessing the average" in t and "Train / test rows" in t, t[:140]); view(p, "verify"); t = text(p, "#cv-body"); check("with its own checks", "Tested on unseen rows" in t and "Leakage" in t and "Better than guessing" in t); c.close()

def large(b):
    f = os.path.join(tmp, "big.csv")
    with open(f, "w") as o: o.write("id,group,x,y\n"); o.writelines(f"{i},{'abcd'[i % 4]},{(i * 7919) % 1000 / 10},{(i * 104729) % 5000 / 7:.3f}\n" for i in range(250000))
    c, p, errs = lab(b); p.goto(BASE); p.set_input_files("#file", f); p.wait_for_selector(".studio.has-file", timeout=180000); p.wait_for_timeout(1500); p.evaluate("Canvas.open('table')"); p.wait_for_timeout(500)
    p.evaluate("() => { const d = document.createElement('div'); d.id = 'plain'; d.style.cssText = 'position:fixed;left:0;top:0;width:20px;height:20px;overflow:auto'; d.innerHTML = '<div style=\"height:9999px\"></div>'; document.body.append(d); }")
    step = """async s => { const v = document.querySelector(s), t = []; for (let i = 0; i < 40; i++) { const a = performance.now(); v.scrollTop = v.scrollHeight * i / 40; await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); t.push(performance.now() - a); } t.sort((a, b) => a - b); return [t[20], t[37]]; }"""; ms, base = p.evaluate(step, ".dg-view"), p.evaluate(step, "#plain")
    p.evaluate("document.querySelector('.dg-view').scrollTop = 1e9"); p.wait_for_timeout(300); check("250,000 rows: the last is reachable and few are drawn", "250,000" in text(p, ".dg-r:last-child .no") and p.evaluate("Grid.drawn()") < 80, f"scroll step median {ms[0]:.0f} ms, 95th {ms[1]:.0f} ms"); check("scrolling them costs little more than scrolling nothing", ms[0] - base[0] < 30, f"{ms[0]:.0f} ms a step, {base[0]:.0f} ms for an empty box on this machine"); c.close()

def about(b):
    """Overview opens with what the data is and the story in it. Every figure is checked here against a second calculation"""
    import statistics as st
    c, p, errs = lab(b); p.goto(BASE); p.wait_for_timeout(600); rows, ms = ["Date,Station,PM2.5,AQI"], {}
    import datetime
    for i in range(730):
        d = datetime.date(2022, 1, 1) + datetime.timedelta(i); v = 100 + (60 if d.month in (12, 1) else -40 if d.month == 7 else 0) + i % 7; ms.setdefault((d.year, d.month), []).append(v); rows.append(f"{d},{'AB'[i % 2]},{v / 2},{v}")
    p.set_input_files("#file", {"name": "city_air.csv", "mimeType": "text/csv", "buffer": "\n".join(rows).encode()}); p.wait_for_selector(".studio.has-file"); p.wait_for_timeout(1500); p.locator(".cv-more summary", has_text="Background and limits").click(); p.wait_for_timeout(1200); p.locator(".cv-tale").scroll_into_view_if_needed(); p.wait_for_timeout(900); t = text(p, "#cv-body")
    check("Overview opens with the context", all(x in t for x in ["About this data", "air quality", "1 January 2022 to 31 December 2023", "Each row is one day."]), t[:400])
    m = {k: sum(v) / len(v) for k, v in ms.items()}; hi, lo = max(m, key=m.get), min(m, key=m.get); N = "January February March April May June July August September October November December".split(); line = p.locator(".cv-story div", has_text="The high and the low").inner_text(); num = lambda v: p.evaluate("v => sig(v)", v)
    check("the story's high and low are the real ones", f"{N[hi[1] - 1]} {hi[0]}" in line and num(m[hi]) in line and f"{N[lo[1] - 1]} {lo[0]}" in line and num(m[lo]) in line, (line, hi, lo)); check("it sees the season, and says how often it held", "in both full years" in p.locator(".cv-story div", has_text="Through the year").inner_text()); check("and draws it", p.locator(".cv-tale svg").count() >= 1 or p.locator(".cv-tale canvas").count() >= 1)
    check("general knowledge is marked as that", "General knowledge" in t and "Fine particles" in t); check("what the file does not say is listed", "who collected it" in t and "AQI scale" in t)
    p.locator(".cv-more button", has_text="Add what you know").click(); p.fill("textarea[aria-label='Background of this data']", "Collected by the city board at two stations."); p.locator(".cv-own button", has_text="Save").click(); p.wait_for_timeout(500); check("the person's own background is shown first", text(p, "#cv-body .own").startswith("Collected by the city board"))
    p.evaluate("Canvas.open('report')"); p.wait_for_timeout(600); check("and goes into the report", p.locator("textarea[aria-label=Data]").input_value().startswith("Collected by the city board"))
    p.evaluate("Canvas.open('overview')"); p.wait_for_timeout(300); n = p.evaluate("FileChat.S.log.length"); p.locator(".cv-more summary", has_text="Background and limits").click(); p.locator(".cv-more button", has_text="Explain the wider background").click(); p.wait_for_function(f"() => FileChat.S.log.length > {n} && !FileChat.S.busy", timeout=90000); check("the wider background is asked as a general question, not of the table", p.evaluate("Intel.general(FileChat.S.log.at(-1).q, T.cols) && FileChat.S.log.at(-1).how") != "builtin", p.evaluate("[FileChat.S.log.at(-1).how, FileChat.S.log.at(-1).a.slice(0, 200)]"))
    for name, body in [("words.csv", "name,colour\nAnna,red\nBen,blue\nCara,red\n"), ("one.csv", "x\n1\n2\n3\n"), ("gaps.csv", "date,sales\n2024-01-05,\n2024-03-09,4\n,7\n")]:
        p.goto(BASE); p.wait_for_timeout(500); p.set_input_files("#file", {"name": name, "mimeType": "text/csv", "buffer": body.encode()}); p.wait_for_function("n => typeof T !== 'undefined' && T && T.name === n", arg=name); p.wait_for_timeout(700); p.evaluate("Canvas.open('overview')"); p.wait_for_timeout(400); t = text(p, "#cv-body"); check(f"a small or odd table is fine too ({name})", "About this data" in t and not any(x in t for x in ["NaN", "undefined", "Infinity", "could not be drawn"]), t[:300])
    check("no page errors in the overview", not errs, errs); c.close()
def paper(b):
    """the report reads like a LaTeX article, and its LaTeX says what the page says"""
    c, p, errs = lab(b); p.goto(BASE); p.wait_for_timeout(600)
    p.set_input_files("#file", {"name": "air.csv", "mimeType": "text/csv", "buffer": ("Date,Station,PM2.5,NO2,Temp,AQI\n" + "\n".join(f"2023-{i % 12 + 1:02d}-{i % 28 + 1:02d},{'ABC'[i % 3]},{40 + i * 7 % 53},{20 + i * 5 % 31},{24 + i * 3 % 9},{80 + 2 * (i * 7 % 53) + (i * 5 % 31) + i % 4}" for i in range(120))).encode()}); p.wait_for_selector(".studio.has-file"); p.wait_for_timeout(900)
    p.evaluate("Canvas.open('report')"); p.wait_for_timeout(600); check("an empty report says so and offers the analysis", p.locator(".rs-none button").is_visible())
    ask(p, "Run a regression of AQI on PM2.5, NO2, Temp"); check("a column name with a dot in it does not end the list of predictors", p.evaluate("FileChat.S.log.at(-1).model.xs.join()") == "PM2.5,NO2,Temp", p.evaluate("FileChat.S.log.at(-1).model"))
    ask(p, "Average AQI by Station"); p.evaluate("Canvas.open('report')"); p.wait_for_timeout(600)
    if p.locator(".rs-bar button:has-text('Add ')").count(): p.locator(".rs-bar button:has-text('Add ')").click(); p.wait_for_timeout(500)
    p.wait_for_timeout(1500); heads = p.evaluate("() => [...document.querySelectorAll('.rs-doc h3')].filter(h => h.querySelector('.no:not([hidden])')).map(h => h.querySelector('.no').textContent)"); check("sections are numbered in order", heads[:3] == ["1", "2", "3"] and "4.1" in heads and "4.2" in heads, heads)
    check("in the LaTeX typeface", p.evaluate("document.fonts.check('16px NewCM') && getComputedStyle(document.querySelector('.rs-v')).fontFamily.includes('NewCM')"))
    p.locator("textarea[aria-label=Interpretation]").click(); p.keyboard.type("Particles matter **most**."); p.locator("textarea[aria-label=Interpretation]").blur(); p.wait_for_timeout(700); check("words are typeset once written, and the section gets its number", p.locator(".rs-v strong", has_text="most").count() == 1 and "Interpretation" in p.evaluate("() => [...document.querySelectorAll('.rs-doc h3')].filter(h => h.querySelector('.no:not([hidden])')).map(h => h.textContent).join()"))
    p.locator(".rs-bar button", has_text="LaTeX code").click(); p.wait_for_selector(".rs-code pre", timeout=60000); t = p.inner_text(".rs-code pre"); check("the LaTeX code can be read and copied", all(x in t for x in ["\\begin{abstract}", "\\section{Data}", "\\toprule", "labelfont=bf", "Particles matter \\textbf{most}"]), t[:300])
    import shutil, subprocess, tempfile, zipfile
    f = saved(p, lambda: p.locator(".rs-code button", has_text="Download").click()); d = tempfile.mkdtemp(); zipfile.ZipFile(f).extractall(d)
    if shutil.which("pdflatex"): o = subprocess.run(["pdflatex", "-interaction=nonstopmode", "main.tex"], cwd=d, capture_output=True, text=True, errors="replace").stdout; check("and compiles without an error", "\n!" not in o and "Output written" in o, [l for l in o.splitlines() if l.startswith("!")])
    p.set_viewport_size({"width": 390, "height": 800}); p.wait_for_timeout(600); p.evaluate("Canvas.open('report')"); p.wait_for_timeout(1200); check("the whole title shows on a phone", p.evaluate("() => { const t = document.querySelector('.rs-doc textarea.t'); return t.scrollHeight <= t.clientHeight + 1; }"))
    check("no page errors in the report", not errs, errs); c.close()
def touch(b):
    """a person's tap lasts a tenth of a second. If the page is being redrawn all the time, the tap is lost: with nothing happening, nothing may change"""
    STILL = "() => new Promise(r => { let n = 0; const o = new MutationObserver(m => { n += m.length; }); o.observe(document.documentElement, { childList: true, subtree: true, attributes: true }); setTimeout(() => { o.disconnect(); r(n); }, 1500); })"
    c = b.new_context(viewport={"width": 393, "height": 760}, is_mobile=True, has_touch=True, service_workers="block"); c.route("https://**", lambda r: r.abort()); c.add_init_script("localStorage.setItem('studio-profile-v1','{}')"); p = c.new_page(); p.goto(BASE); p.wait_for_timeout(2500); s = c.new_cdp_session(p); n = p.evaluate(STILL); check("a still home page is still", n < 5, n)
    def tap(sel):
        r = p.locator(sel).first.bounding_box(); x, y = r["x"] + r["width"] / 2, r["y"] + r["height"] / 2; s.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]}); p.wait_for_timeout(130); s.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); p.wait_for_timeout(500)
    def say(q):                                                          # as on a phone: the keyboard takes the lower part of the screen while the box is in use
        tap("#fc-q"); on = p.evaluate("document.activeElement.id") == "fc-q"; p.set_viewport_size({"width": 393, "height": 430}); p.wait_for_timeout(700); p.keyboard.type(q); tap("#fc-go"); p.set_viewport_size({"width": 393, "height": 760}); p.wait_for_timeout(1800); return on
    say("Hey"); n = p.evaluate(STILL); check("so is a chat", n < 5, n); r = p.locator(".msg.user .bubble").first.bounding_box(); check("a short message stays on one line", r["height"] < 50, r); y = p.evaluate("() => [...document.querySelector('.mact').querySelectorAll('button')].filter(b => b.offsetWidth).map(b => { const r = b.getBoundingClientRect(); return r.top + r.height / 2; })"); check("the buttons under an answer are level", max(y) - min(y) < 1.5, y)
    for i, q in enumerate(["what is a median", "what is 15% of 240", "2 + 3 * 4"]): ok = say(q); p.wait_for_function(f"() => FileChat.S.log.length >= {i + 2} && !FileChat.S.busy", timeout=30000); p.wait_for_timeout(300); check(f"follow-up {i + 1} can be tapped, typed and sent", ok and p.input_value("#fc-q") == "" and p.locator("#lab-tabs").is_visible() and p.evaluate("[scrollY, getComputedStyle(document.documentElement).getPropertyValue('--offset')].join()") == "0,0px")
    tap("#lab-bar .lb-crumb .name"); check("the name in the toolbar takes a tap", p.locator("dialog[open]").count() == 1); p.keyboard.press("Escape")
    load(p); p.wait_for_timeout(1500); n = p.evaluate(STILL); check("so is an open project", n < 5, n); c.close()
def sideways(b):
    """nothing but a table, code, a row of chips or the swiped results may slide left and right. The page's own width does not show this: an area inside it can still be too wide"""
    OWN = ".anstable,pre,.dg-view,.sh-bar,.sh-grid,.sh-chips,.cv-swipe,.cv-scroll,.cv-tabs,.lb-seg,.cd-bar,.db-bar,#ptabs,textarea,.tablewrap"
    SLIDE = "own => [...document.querySelectorAll('html, body, body *')].filter(e => e.checkVisibility() && !e.closest(own) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 60 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map(e => `${e.tagName}#${e.id}.${String(e.className).slice(0, 40)} ${e.scrollWidth}>${e.clientWidth}`)"
    OUT = "() => [...document.querySelectorAll('.pane > main .studio:not(.has-file) *')].filter(e => e.checkVisibility()).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.right > document.documentElement.clientWidth + 1 || r.left < -1)).map(([e]) => e.id || e.className)"
    for w in (320, 375, 390, 430, 768):
        c = b.new_context(viewport={"width": w, "height": 700}, is_mobile=True, has_touch=True, service_workers="block"); c.route("https://**", lambda r: r.abort()); c.add_init_script("localStorage.setItem('studio-profile-v1','{}')"); p = c.new_page(); p.goto(BASE); p.wait_for_timeout(900); bad = [("home", p.evaluate(OUT) + p.evaluate(SLIDE, OWN))]
        p.locator("#fc-form").scroll_into_view_if_needed(); load(p); p.wait_for_timeout(600); bad.append(("open", p.evaluate(SLIDE, OWN))); ask(p, "Run a regression of revenue on units, unit_price"); p.wait_for_timeout(400); bad.append(("answer", p.evaluate(SLIDE, OWN)))
        for v in ["overview", "table", "quality", "dictionary", "explore", "sql", "results", "build", "verify", "python", "dashboard", "report"]: p.evaluate("v => Canvas.open(v)", v); p.wait_for_timeout(300); bad.append((v, p.evaluate(SLIDE, OWN)))
        for g in ["projects", "datasets", "explore", "analyses", "reports", "history", "settings"]: p.evaluate("g => Lab.go(g)", g); p.wait_for_timeout(200); bad.append(("page " + g, p.evaluate(SLIDE, OWN)))
        bad = [x for x in bad if x[1]]; check(f"no screen slides sideways at {w} px", not bad, bad); c.close()
def small(b):
    """words that do not fit their button, on the narrowest phone and the narrowest two-panel window"""
    CUT = "() => [...document.querySelectorAll('#lab-tabs button, .cv-tabs button, .lb-more, #fc-attach')].filter(e => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)"
    c = b.new_context(viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True, service_workers="block"); c.route("https://**", lambda r: r.abort()); c.add_init_script("localStorage.setItem('studio-profile-v1','{}')"); p = c.new_page(); p.goto(BASE); p.wait_for_timeout(700); cut = p.evaluate(CUT); load(p); p.wait_for_timeout(500); cut += p.evaluate(CUT)
    for v in ["table", "results"]: p.evaluate("v => Canvas.open(v)", v); p.wait_for_timeout(300); cut += p.evaluate(CUT)
    check("every label fits its button at 320 px", cut == [], cut); c.close()
    c, p, errs = lab(b, vp=(1024, 768), light=True); p.goto(BASE); p.wait_for_timeout(600); load(p); p.wait_for_timeout(500); check("every canvas tab shows whole at 1024 px", p.evaluate("() => { const t = document.querySelector('.cv-tabs'); return t.scrollWidth <= t.clientWidth; }"), p.evaluate("() => { const t = document.querySelector('.cv-tabs'); return [t.scrollWidth, t.clientWidth]; }")); c.close()
def phone(b):
    c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2, service_workers="block"); c.route("https://**", lambda r: r.abort()); c.add_init_script("localStorage.setItem('studio-profile-v1','{}')"); p = c.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e))); p.goto(BASE); p.wait_for_timeout(700)
    check("phone: five places at the foot", p.locator("#lab-tabs button:visible").count() == 5 and [x.strip() for x in p.locator("#lab-tabs button").all_inner_texts()] == ["Home", "Data", "Ask AI", "Results", "More"]); f, n = p.locator("#fc-form").bounding_box(), p.locator("#lab-tabs").bounding_box(); check("the composer clears them", f["y"] + f["height"] <= n["y"] + 1, (f, n))
    SMALL = "() => [...document.querySelectorAll('.sbar button, #fc-form button, #lab-tabs button, .cv-tabs button, .lb-btn')].filter(e => e.checkVisibility() && !(e.matches('.lb-crumb .name') && (r => [-20, 20].every(d => document.elementFromPoint(r.x + 20, r.y + d) === e))((b => ({ x: b.x, y: b.y + b.height / 2 }))(e.closest('.lb-crumb').getBoundingClientRect())))).map(e => [e.id || e.textContent || e.getAttribute('aria-label'), e.getBoundingClientRect()]).filter(([, r]) => r.width && (r.height < 43.5 || r.width < 43.5)).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`)"
    check("touch targets are 44 px", p.evaluate(SMALL) == [], p.evaluate(SMALL))
    p.locator("#fc-attach").tap(); p.wait_for_timeout(300); t = text(p, "dialog.lb-sheet"); check("Add opens a sheet with files, camera and paste", all(x in t for x in ["Choose files", "Take a photo", "Paste data"])); p.keyboard.press("Escape"); load(p); p.wait_for_timeout(700); t = text(p, ".lb-start"); check("an opened table says what it is and what to ask first", "3,092" in t and "Full analysis" in t and p.locator(".lb-start .go button").count() == 4, t)
    ask(p, "Total revenue by region"); check("the keyboard goes away when the answer comes", p.evaluate("document.activeElement.id") != "fc-q" and p.locator("#lab-tabs").is_visible())
    for k in ["data", "results", "ask"]: p.locator(f"#lab-tabs [data-k={k}]").tap(); p.wait_for_timeout(500); check(f"phone view: {k}, and its touch targets", p.evaluate(SMALL) == [] and p.locator("#filechat" if k == "ask" else "#explore").is_visible() and p.evaluate(WIDE) <= 0, p.evaluate(SMALL))
    p.locator("#lab-tabs [data-k=results]").tap(); p.wait_for_timeout(300); fit = "() => { const h = document.querySelector('.cv-head').getBoundingClientRect(); return [...document.querySelectorAll('.cv-tabs button, .lb-more')].filter(e => e.checkVisibility()).every(e => e.getBoundingClientRect().right <= h.right) && document.querySelector('.cv-tabs').scrollWidth <= document.querySelector('.cv-tabs').clientWidth; }"
    check("no view is hidden off the edge", p.evaluate(fit)); p.locator(".lb-more").tap(); p.wait_for_timeout(300); names = text(p, "dialog.lb-sheet"); check("the other views are named under More", all(n in names for n in ["Dashboard", "Python", "R", "Stata", "Executed code", "Compare models"]), names[:200])
    p.locator("dialog.lb-sheet button", has_text="Compare models").tap(); p.wait_for_timeout(500); check("and open from there, with More saying which one is on", p.evaluate("Canvas.cur()") == "compare" and "compare" in text(p, ".lb-more").lower())
    p.locator("#lab-tabs [data-k=ask]").tap(); p.wait_for_timeout(200); p.locator("#lab-tabs [data-k=ask]").tap(); p.wait_for_timeout(400); check("a question can be asked from any view", p.evaluate("document.activeElement.id") == "fc-q" and p.locator("#filechat").is_visible()); p.evaluate("document.activeElement.blur()"); p.wait_for_timeout(300)
    p.locator("#lab-tabs [data-k=data]").tap(); p.locator(".cv-tabs button[data-v=table]").tap(); p.wait_for_timeout(400); p.locator(".dg-h button").nth(1).tap(); p.wait_for_timeout(400); check("a column's details come up as a sheet", "Distinct values" in text(p, "dialog.lb-sheet")); p.keyboard.press("Escape"); p.locator("#lab-tabs [data-k=ask]").tap()
    p.locator("#fc-q").tap(); p.set_viewport_size({"width": 390, "height": 500}); p.wait_for_timeout(900); q = p.locator("#fc-form").bounding_box(); check("with the keyboard up the navigation steps aside and the composer stays in view", not p.locator("#lab-tabs").is_visible() and q["y"] >= 0 and q["y"] + q["height"] <= 501, q); p.set_viewport_size({"width": 390, "height": 844}); p.locator("#fc-q").blur(); p.wait_for_timeout(900)
    p.set_viewport_size({"width": 820, "height": 1000}); p.wait_for_timeout(500); same = p.evaluate("FileChat.S.log.length") == 1; p.set_viewport_size({"width": 1180, "height": 820}); p.wait_for_timeout(900); check("unfolding or turning keeps the project, and wide enough shows both panels", same and p.locator("#filechat").is_visible() and p.locator("#explore").is_visible() and p.evaluate("FileChat.S.log.length") == 1); check("no page errors on a phone", not errs, errs[:3]); c.close()

def sizes(b):
    for w in (320, 375, 390, 430, 600, 768, 1024, 1280, 1440, 1920, 2560):
        c, p, errs = lab(b, vp=(w, 900), light=w % 20 == 0); p.goto(BASE); p.wait_for_timeout(500); bad = [("home", p.evaluate(WIDE))]; load(p)
        for v in ["overview", "table", "quality", "verify", "report", "sheet", "dashboard"]: p.evaluate("v => Canvas.open(v)", v); p.wait_for_timeout(250); bad.append((v, p.evaluate(WIDE)))
        for g in ["projects", "explore", "settings"]: p.evaluate("g => Lab.go(g)", g); p.wait_for_timeout(200); bad.append((g, max(p.evaluate(WIDE), p.evaluate("() => { const e = document.querySelector('#lab-page'); return e.scrollWidth - e.clientWidth; }"))))
        bad = [x for x in bad if x[1] > 0]; check(f"{w} px: nothing runs off the side", not bad and not errs, (bad, errs[:1])); c.close()

def keyboard(b):
    c, p, errs = lab(b, vp=(1280, 850), light=True); c.add_init_script(""); p.goto(BASE); p.wait_for_timeout(600); load(p); names = []; ring = 0
    p.evaluate("document.activeElement.blur()")
    for _ in range(45):
        p.keyboard.press("Tab"); r = p.evaluate("() => { const e = document.activeElement, s = getComputedStyle(e); return [e.getAttribute('aria-label') || e.innerText || e.placeholder || e.id || e.tagName, s.outlineStyle !== 'none' || s.boxShadow !== 'none' || !!e.closest('.composer,.lb-find,.ns-search'), !e.checkVisibility()]; }"); names.append(r)
    check("Tab reaches the navigation, toolbar, composer and canvas, and shows where it is", all(any(k.lower() in str(n[0]).lower() for n in names) for k in ["Projects", "Export", "Overview"]) and all(n[1] for n in names) and not any(n[2] for n in names), [n for n in names if not n[1] or n[2]][:3])
    kept = []
    for q, again in [(".lb-crumb .name", "Lab.show()"), ("#lab-ctx button", "Lab.show()"), ("#explore [role=tab][aria-selected=true]", "Canvas.redraw()"), ("#explore .lb-seg button[aria-pressed=true]", "Canvas.redraw()")]:
        if "lb-seg" in q: p.evaluate("Canvas.open('table')"); p.wait_for_timeout(300)
        p.locator(q).first.focus(); n = p.evaluate("document.activeElement.innerText"); p.evaluate(again); kept.append(p.evaluate("document.activeElement.innerText") == n)
    check("bars that are drawn again keep the keyboard where it was", all(kept), kept); p.evaluate("Canvas.open('overview')"); p.wait_for_timeout(300)
    p.evaluate("document.activeElement.blur()"); p.keyboard.press("/"); p.wait_for_timeout(200); check('"/" goes to the question box', p.evaluate("document.activeElement.id") == "fc-q" and p.input_value("#fc-q") == ""); p.keyboard.type("a/b"); check('and "/" is typed as itself there', p.input_value("#fc-q") == "a/b"); p.fill("#fc-q", "")
    p.evaluate("document.activeElement.blur(); document.querySelector('.cv-head [aria-label=\"Fill the window\"]').click()"); p.wait_for_timeout(300); full = p.locator("#lab-ask").is_visible(); p.locator("#lab-ask").click(); p.wait_for_timeout(300); check("the full-window canvas leads back to the question box", full and p.evaluate("document.activeElement.id") == "fc-q" and not p.evaluate("document.documentElement.classList.contains('cv-full')"))
    p.locator(".cv-tabs button[aria-selected=true]").focus(); p.keyboard.press("ArrowRight"); p.wait_for_timeout(300); check("arrow keys move between canvas tabs", p.evaluate("document.activeElement.textContent") == "Data")
    p.locator("#lab-bar [aria-label='Project settings']").focus(); p.keyboard.press("Enter"); p.wait_for_timeout(200); inn = p.evaluate("!!document.activeElement.closest('.lb-pop')"); p.keyboard.press("Escape"); check("menus take focus and give it back", inn and p.evaluate("document.activeElement.getAttribute('aria-label')") == "Project settings"); c.close()
    for media in [{"reduced_motion": "reduce"}]:
        c = b.new_context(viewport={"width": 1280, "height": 850}, service_workers="block", **media); c.route("https://**", lambda r: r.abort()); c.add_init_script("localStorage.setItem('studio-profile-v1','{}')"); p = c.new_page(); p.goto(BASE); p.wait_for_timeout(600); load(p); check("reduced motion: nothing animates", p.evaluate("() => document.getAnimations().filter(a => a.effect.getTiming().duration > 20).length") == 0); c.close()

def slow(b):
    c, p, errs = lab(b); s = c.new_cdp_session(p); s.send("Network.enable"); s.send("Network.emulateNetworkConditions", {"offline": False, "latency": 300, "downloadThroughput": 90000, "uploadThroughput": 40000}); p.goto(BASE, wait_until="domcontentloaded", timeout=120000); p.wait_for_selector("#lab-home .lb-starts button", timeout=120000); check("a slow connection still gets a working page", p.locator("#fc-q").is_enabled()); load(p); ask(p, "Total revenue by region"); check("and an answer worked out here", "East" in text(p, ".msg.ai:last-child .aitext")); c.close()

ALL = [look, panel, onboarding, desktop, failures, document_, model, large, phone, about, paper, touch, sideways, small, sizes, keyboard, slow]
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for f in ALL:
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]:
            try: f(b)
            except Exception as e: check(f"{f.__name__} ran to its end", False, str(e)[:400])
print(f"{sum(res)}/{len(res)}"); sys.exit(0 if all(res) else 1)
