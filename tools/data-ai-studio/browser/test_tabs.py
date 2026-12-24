"""Python, R, Stata and Excel as tabs of their own, each with AI-assisted coding: a request in plain words becomes code in
that tab's language written from the table's real column names, runs on the table, and is followed by next steps.
Every request below must run without an error in every language; the numbers are checked against numpy."""
import os, csv, sys, tempfile, json
import numpy as np
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res, press_run

rng = np.random.default_rng(11); n = 120
year = 2000 + np.arange(n) % 20; region = np.where(np.arange(n) % 3 == 0, "East", np.where(np.arange(n) % 3 == 1, "West", "North"))
land_total = np.round(100 + 3 * (year - 2000) + rng.normal(0, 12, n) + (region == "East") * 20, 2); crop_yield = np.round(rng.uniform(1, 9, n), 2)
tmp = tempfile.mkdtemp(); F = os.path.join(tmp, "farms.csv")
with open(F, "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["year", "region", "land_total", "crop_yield"]); w.writerows(zip(year, region, land_total, crop_yield))
east = float(land_total[region == "East"].mean()); top = float(land_total.max())

# request, what the output must contain (per language where it differs)
ASKS = [
    ("run an analysis on land_total", None),
    ("analyse land_total for region", None),
    ("mean of land_total by region", f"{east:.1f}"[:-1]),
    ("top 5 rows by land_total", f"{top:.2f}".rstrip("0").rstrip(".")[:5]),
    ("how has land_total changed over year", None),
    ("box plot of land_total by region", None),
    ("regress land_total on year controlling for region", "year"),
    ("correlation between land_total and crop_yield", None),
    ("compare land_total across region", None),
    ("count missing values", None),
    ("show rows where region is East", "East"),
    ("histogram of crop_yield", None),
    ("create ratio = land_total / crop_yield", None),
    ("sort by land_total descending", None),
]
only = sys.argv[1:]  # e.g. python stata
def run(p, text, timeout=300000):
    k = p.locator("#cd-log .cd-entry").count(); p.fill("#cd-box", text); p.click("#cd-run")
    p.wait_for_function("k => document.querySelectorAll('#cd-log .cd-entry').length > k && !document.querySelector('#cd-run').disabled", arg=k, timeout=timeout)
    press_run(p); return p.locator("#cd-log .cd-entry").last

with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = make(b, public=True, side=False)
    p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}")
    p.goto(BASE); p.set_input_files("#file", F); p.wait_for_function("() => T && T.name === 'farms.csv'", timeout=30000)
    tabs = p.evaluate("() => [...document.querySelectorAll('#viewtabs button')].filter(b => !b.hidden).map(b => b.textContent.trim())")
    check("the tab bar has Chat, Explore, Code chat, Python, R, Stata and Excel", tabs == ["Chat", "Explore", "Code chat", "Python", "R", "Stata", "Excel"], str(tabs))
    for lang, label in [("python", "Python"), ("r", "R"), ("stata", "Stata")]:
        if only and lang not in only: continue
        p.click(f"#v-{lang}"); p.wait_for_selector("#cd-box"); p.wait_for_function("m => Code.mode() === m", arg=lang)
        alone = p.evaluate("() => ({ tool: document.documentElement.dataset.tool, sel: document.querySelector('#viewtabs [aria-selected=true]').textContent.trim(), tabs: getComputedStyle(document.querySelector('#ptabs')).display, modes: getComputedStyle(document.querySelector('#cd-modes')).display, code: !document.querySelector('#pane-code').hidden })")
        check(f"{label} tab: its own page, in {label}, without Explore's overview or a language switch", alone == {"tool": lang, "sel": label, "tabs": "none", "modes": "none", "code": True}, str(alone))
        bad = []
        for q, want in ASKS:
            e = run(p, q); t = e.inner_text(); err = e.locator(".cd-out.err:not(.soft)").count()
            ok = err == 0 and e.locator(".cd-gen").count() >= 1 and (e.locator("pre.cd-out, table, svg, canvas, img").count() >= 1) and (not want or want in t)
            if not ok: bad.append(f"{q} -> {t[:260]!r}")
            if q.startswith("create ratio"): p.wait_for_timeout(300)
        check(f"{label} tab: {len(ASKS)} requests in plain words each become {label} code that runs", not bad, " || ".join(bad)[:1500])
        e = run(p, "mean of land_total by region"); nxt = e.locator(".cd-next .cd-chip")
        check(f"{label} tab: a result is followed by next analyses to run", nxt.count() >= 2, e.inner_text()[-200:])
        k = p.locator("#cd-log .cd-entry").count(); nxt.first.click()
        p.wait_for_function("k => document.querySelectorAll('#cd-log .cd-entry').length > k && !document.querySelector('#cd-run').disabled", arg=k, timeout=300000); press_run(p)
        e2 = p.locator("#cd-log .cd-entry").last
        check(f"{label} tab: a suggested next analysis runs when pressed", e2.locator(".cd-out.err:not(.soft)").count() == 0 and e2.locator(".cd-gen").count() == 1, e2.inner_text()[:200])
        real = {"python": "df['land_total'].max()", "r": "max(data$land_total)", "stata": "summarize land_total"}[lang]
        e3 = run(p, real); check(f"{label} tab: real {label} code still runs as code", e3.locator(".cd-gen").count() == 0 and e3.locator(".cd-out.err").count() == 0 and f"{top:.2f}".rstrip("0").rstrip(".")[:5] in e3.inner_text(), e3.inner_text()[:200])
        if lang != "r": p.evaluate("() => Code.run({python: \"df = df.drop(columns=[c for c in ['ratio'] if c in df.columns])\", stata: 'capture drop ratio'}[Code.mode()])"); p.wait_for_function("() => !document.querySelector('#cd-run').disabled", timeout=60000); p.wait_for_timeout(500)
    if not only or "excel" in only:
        p.add_style_tag(content="#sh-ask{display:flex!important}"); p.click("#v-excel"); p.wait_for_selector("#sh-askin")   # its own ask row shows on narrow screens; the command bar takes its place on wide ones
        alone = p.evaluate("() => ({ tool: document.documentElement.dataset.tool, sel: document.querySelector('#viewtabs [aria-selected=true]').textContent.trim(), sheet: !document.querySelector('#pane-sheet').hidden, chips: document.querySelectorAll('#sh-chips button').length })")
        check("Excel tab: the sheet on its own page with an ask box and things to ask", alone["tool"] == "excel" and alone["sel"] == "Excel" and alone["sheet"] and alone["chips"] >= 2, str(alone))
        def ask(q): p.fill("#sh-askin", q); p.click("#sh-askgo"); p.wait_for_function("() => !document.querySelector('#sh-askgo').disabled && !document.querySelector('#sh-answer').hidden"); press_run(p); return p.inner_text("#sh-answer")
        a = ask("total of land_total"); check("Excel tab: a total in words, with its formula", f"{land_total.sum():.1f}"[:6] in a.replace(",", "") and "=SUM(C:C)" in a, a)
        a = ask("average land_total by region"); pv = p.inner_text("#pv-out"); check("Excel tab: an average by group opens the pivot table", "AVERAGEIF" in a and f"{east:.2f}"[:5] in pv, a + " | " + pv[:200])
        a = ask("add a column ratio = land_total / crop_yield"); v = p.evaluate("() => [Sheet.names().at(-1), Sheet.value(7, Sheet.names().length - 1), Sheet.value(7, 2) / Sheet.value(7, 3)]")   # the rows may have been sorted in another tab
        check("Excel tab: a new column from words is a formula in every row", v[0] == "ratio" and abs(v[1] - v[2]) < 1e-9 and "=" in a, f"{v} | {a}")
        a = ask("sort by land_total descending"); v = p.evaluate("() => Sheet.value(0, 2)"); check("Excel tab: sorting in words", abs(v - top) < 1e-9, f"{v} {a}")
        a = ask("clear filters"); a = ask("Sort with crop_yield"); v = p.evaluate("() => Sheet.value(0, 3)"); check("Excel tab: 'sort with <column>' sorts (no 'by' needed)", abs(v - crop_yield.min()) < 1e-9 and "Sorted by crop_yield" in a, f"{v} {a}")
        a = ask("make it pretty somehow"); check("Excel tab: a request it cannot read offers things to ask from this table's columns", "could not work that one out" in a and p.locator("#sh-chips button").count() >= 3, a)
        a = ask("show rows where region is East"); check("Excel tab: a filter in words", f"{int((region == 'East').sum())} of {n}" in a, a)
        a = ask("clear filters"); a = ask("correlation between land_total and crop_yield"); check("Excel tab: a correlation, with CORREL", "=CORREL(C:C, D:D)" in a and f"{np.corrcoef(land_total, crop_yield)[0, 1]:.4f}"[:5] in a, a)
        a = ask("run an analysis on land_total"); check("Excel tab: a column analysed in words", "median" in a.lower() and "=MEDIAN(C:C)" in a, a[:200])
    # Code chat: one conversation, with the software picked at the top
    if not only or "chat" in only:
        p.click("#v-codechat"); p.wait_for_selector("#cc-q")
        def say(text, soft=None):
            if soft: p.click(f'#cc-pick button[data-s="{soft}"]')
            k = p.locator("#cc-thread .cc-ai").count(); p.fill("#cc-q", text); p.click("#cc-send")
            p.wait_for_function("k => document.querySelectorAll('#cc-thread .cc-ai').length > k && !document.querySelector('#cc-send').disabled", arg=k, timeout=300000)
            press_run(p); return p.locator("#cc-thread .cc-ai").last
        st = p.evaluate("() => ({ tool: document.documentElement.dataset.tool, sel: document.querySelector('#viewtabs [aria-selected=true]').textContent.trim(), picks: [...document.querySelectorAll('#cc-pick button')].map(b => b.textContent), chips: document.querySelectorAll('#cc-chips button').length, shown: !document.querySelector('#pane-codechat').hidden })")
        check("Code chat tab: its own page with Python, R, Stata and Excel to talk to, and things to ask", st == {"tool": "codechat", "sel": "Code chat", "picks": ["Python", "R", "Stata", "Excel"], "chips": 3, "shown": True}, str(st))
        m = say("mean of land_total by region", "python"); t = m.inner_text()
        check("Code chat, Python: words become pandas code, run, in the conversation", "PYTHON" in t.upper()[:12] and 'df.groupby("region")["land_total"].mean()' in t and f"{east:.2f}"[:5] in t and p.locator("#cc-thread .cc-user").last.inner_text() == "mean of land_total by region" and p.locator("#cd-log .cd-entry").count() == p.locator("#cd-log .cd-entry").count(), t[:300])
        m = say("regress land_total on year", "stata"); t = m.inner_text()
        check("Code chat, Stata: the same conversation answers in Stata", "regress land_total year" in t and "R-squared" in t and m.locator(".cc-badge").inner_text().lower() == "stata", t[:300])
        m = say("histogram of crop_yield", "r"); t = m.inner_text()
        check("Code chat, R: a plot arrives in the conversation", "hist(data$crop_yield" in t and m.locator("canvas, img, svg").count() >= 1 and m.locator(".cd-out.err:not(.soft)").count() == 0, t[:300])
        m = say("average land_total by region", "excel"); t = m.inner_text()
        check("Code chat, Excel: the formula and the table it made", "AVERAGEIF" in t and f"{east:.2f}"[:5] in t and m.locator("table").count() == 1, t[:300])
        m = say("total of land_total"); t = m.inner_text()
        check("Code chat, Excel: a total with its formula", "=SUM(C:C)" in t, t[:200])
        k = p.locator("#cc-thread .cc-ai").count(); m.locator(".cd-next .cd-chip").first.click()
        p.wait_for_function("k => document.querySelectorAll('#cc-thread .cc-ai').length > k && !document.querySelector('#cc-send').disabled", arg=k, timeout=120000); press_run(p)
        check("Code chat: a next step pressed is asked in the conversation", p.locator("#cc-thread .cc-user").count() == 6 and p.locator("#cc-thread .cc-ai").last.locator(".sh-atitle").count() == 1, p.locator("#cc-thread .cc-ai").last.inner_text()[:200])
        m = say("df['land_total'].max()", "python"); check("Code chat: real code runs as code", f"{top:.2f}".rstrip("0").rstrip(".")[:5] in m.inner_text() and m.locator(".cd-gen").count() == 0, m.inner_text()[:200])
        leak = p.evaluate("() => document.querySelectorAll('#cd-log .cd-entry').length"); p.click("#v-python"); p.wait_for_timeout(300); val = p.input_value("#cd-box")
        check("Code chat: the code is waiting in that software's own tab", "land_total" in val, val[:100])
    # a request the rules do not cover goes to the cloud AI for code; code that fails is sent back with its error and corrected
    if not only or "cloud" in only:
        seen = []
        def svc(route):
            r = route.request; h = {"access-control-allow-origin": "*", "content-type": "application/json"}
            if r.method != "POST": return route.fulfill(status=200, headers=h, body=json.dumps({"ok": True, "ai": True, "file_chat": True, "free": ["Groq"]}))
            body = json.loads(r.post_data or "{}"); seen.append(body); fixed = len(body["messages"]) > 1
            if len(seen) == 1: return route.fulfill(status=503, headers=h, body=json.dumps({"ok": False, "reason": "busy", "wait": 3}))
            code = "print(round(df['land_total'].quantile(0.9), 2))" if fixed else "print(df['land_totl'].quantile(0.9))"
            return route.fulfill(status=200, headers=h, body=json.dumps({"ok": True, "provider": "Groq", "content": [{"type": "text", "text": "```python\n" + code + "\n```"}]}))
        c.route("https://open-data-ai.netlify.app/**", svc)
        p.click("#v-python"); p.wait_for_function("() => Code.mode() === 'python'")
        e = run(p, "what is the ninetieth percentile of the land figures"); t = e.inner_text()
        check("an unusual request: the cloud AI writes the code (a busy reply is waited out), and code that fails is corrected from its error",
              len(seen) == 3 and "Corrected Python code" in t and f"{np.quantile(land_total, 0.9):.2f}" in t and e.locator(".cd-out.err:not(.soft)").count() == 0 and "land_total (num" in seen[0]["file"]["brief"] and "KeyError" in json.dumps(seen[2]["messages"]), f"{len(seen)} requests | {t[:300]}")
        c.unroute("https://open-data-ai.netlify.app/**")
    # the workbench: the command bar gives a request to a software, and the answer is a card in the results on the right
    if not only or "wb" in only:
        st = p.evaluate("() => ({ wb: document.documentElement.classList.contains('wb'), side: document.documentElement.classList.contains('ns-off'), rail: document.querySelector('#view-switch').parentElement.tagName, soft: [...document.querySelectorAll('#wb-soft button')].map(b => b.textContent) })")
        check("workbench: on with a table open, the switch is a rail beside the data, past work is tucked away, and the command bar offers AI, Python, R, Stata and Excel", st == {"wb": True, "side": True, "rail": "MAIN", "soft": ["AI", "Python", "R", "Stata", "Excel"]}, str(st))
        p.click('#v-explore'); p.wait_for_timeout(300)
        def cmd(soft, text):
            p.click('#fc-q'); p.click(f'#wb-soft button[data-s="{soft}"]'); k = p.locator("#fc-thread .wb-card").count(); p.fill("#fc-q", text); p.press("#fc-q", "Enter")
            p.wait_for_function("k => document.querySelectorAll('#fc-thread .wb-card').length > k && !document.querySelector('#fc-thread .wb-card:last-child .cc-status')", arg=k, timeout=300000)
            press_run(p); return p.locator("#fc-thread .wb-card").last
        m = cmd("stata", "mean of land_total by region"); t = m.inner_text()
        check("workbench: a request given to Stata is answered as a result card with Stata code and its numbers", "tabstat land_total, by(region)" in t and f"{east:.2f}"[:5] in t and p.locator("#fc-thread .msg.user").last.inner_text().strip() == "mean of land_total by region", t[:300])
        m = cmd("excel", "total of land_total"); check("workbench: a request given to Excel shows the formula it used", "=SUM(C:C)" in m.inner_text(), m.inner_text()[:200])
        p.click("#rail-sql"); p.wait_for_timeout(300); v = p.evaluate("() => [document.documentElement.dataset.tool, !document.querySelector('#pane-sql').hidden, document.querySelector('#rail-sql').getAttribute('aria-pressed')]")
        check("workbench: the rail opens SQL on its own", v == ["sql", True, "true"], str(v))
        p.click("#rail-history"); p.wait_for_timeout(400); on = p.evaluate("() => document.documentElement.classList.contains('ns-on')"); p.click("#rail-history"); p.wait_for_timeout(400)
        check("workbench: History opens past work and closes it again", on and p.evaluate("() => document.documentElement.classList.contains('ns-off')"))
        p.click("#v-python"); p.wait_for_timeout(300); check("workbench: a console takes the code and the command bar beside it asks the AI; the sheet is asked from the bar", p.evaluate("() => Workbench.soft()") == "ai" and (p.click("#v-excel"), p.wait_for_timeout(300), p.evaluate("() => Workbench.soft()"))[-1] == "excel")
    p.evaluate("FileChat.view('chat')"); back = p.evaluate("() => [document.documentElement.dataset.tool || '', document.documentElement.dataset.view]"); check("Chat comes back as before", back == ["", "chat"], str(back))
    p.click("#v-explore"); shown = p.evaluate("() => getComputedStyle(document.querySelector('#ptabs')).display"); check("Explore still has its overview and panels", shown != "none", shown)
    check("no page errors", not errs, str(errs)[:400])
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
