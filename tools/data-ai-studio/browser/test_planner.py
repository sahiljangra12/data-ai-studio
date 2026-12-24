"""One prompt, several jobs (docs/assets/planner.js): the file waits after it is opened, every job in the prompt is done with the
right tool, each is checked, files are handed over and are what they say, a job that cannot be done is reported as not done,
and a figure the AI made up is marked even when it ran no calculation. Run by run.sh (the site on 8766)."""
import os, sys, io, json, tempfile, zipfile, random
import pandas as pd
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res, shot
random.seed(5); D = tempfile.mkdtemp(); F = os.path.join(D, "shop.csv")
df = pd.DataFrame([dict(date=f"2026-{1 + i % 12:02d}-{1 + i % 27:02d}", region=["North", "South", "East", "West"][i % 4], channel=["Online", "Store"][i % 2 if i % 5 else 0], units=1 + i % 9, revenue=round((1 + i % 9) * 12.5 + random.random() * 20, 2)) for i in range(240)])
df.to_csv(F, index=False); by = df.groupby("region").revenue.sum(); EAST = f"{df.groupby('region').revenue.mean()['East']:.4f}"[:4]; sent = []; MODE = {"m": "invent"}
H = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
def cloud(r):
    q = r.request
    if q.method == "OPTIONS": return r.fulfill(status=204, headers=H)
    if q.method == "GET": return r.fulfill(json=dict(ok=True, ai=True, file_chat=True, free=["Groq"], left=dict(day=1, month=1)), headers=H)
    b = q.post_data_json; sent.append(b)
    if (b.get("options") or {}).get("task") == "code": t = "```python\nprint(df['revenue'].quantile(0.9))\n```"
    elif MODE["m"] == "tools":
        c0 = b["messages"][-1]["content"]; told = isinstance(c0, list) and any("Already calculated" in str(x.get("text")) for x in c0)
        if not told: return r.fulfill(json=dict(ok=True, provider="Groq", content=[{"type": "tool_use", "id": f"t{len(sent)}", "name": "aggregate", "input": {"stat": "sum", "measure": "revenue", "group_by": "region"}}], stop_reason="tool_use"), headers=H)
        t = "Start with the region that sells least and find out what differs there."
    elif MODE["m"] == "correct" and len(b["messages"]) > 1: t = "Online orders are part of the picture; the cause cannot be read from this table."
    else: t = "Revenue rose because of a 37.4% jump in repeat buyers, worth $918,273 in total."
    r.fulfill(json=dict(ok=True, provider="Groq", content=[{"type": "text", "text": t}], stop_reason="end_turn"), headers=H)
def ask(p, q, timeout=240000):
    n = p.locator("#fc-thread .msg.ai").count(); p.evaluate("FileChat.view('chat')"); p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_timeout(250)
    p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && document.querySelector('#fc-go').dataset.state === 'send' && !FileChat.S.planning", arg=n, timeout=timeout)
    return p.locator("#fc-thread .msg.ai").last
def fresh(b, path=F, cloudy=True):
    c, p, errs = make(b, public=True, wait=True); sent.clear()
    if cloudy: c.route("https://open-data-ai.netlify.app/api/data-ai", cloud)
    else: p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}")
    p.add_init_script("Object.defineProperty(navigator, 'onLine', { get: () => true })")
    p.goto(BASE); p.set_input_files("#file", path); p.wait_for_selector("#fc-thread .file-ready", timeout=60000); return c, p, errs
def got(p, name):
    with p.expect_download(timeout=30000) as d: p.locator("#fc-thread .plan-end").last.locator(".plan-file", has_text=name).first.click()
    return open(d.value.path(), "rb").read()
state = lambda p: p.evaluate("[...[...document.querySelectorAll('.plan-list')].pop().children].map(x => x.className + ':' + x.querySelector('span').textContent + (x.querySelector('small') ? ' (' + x.querySelector('small').textContent + ')' : ''))")
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = fresh(b); p.wait_for_timeout(2500)
    first = p.locator("#fc-thread").inner_text()
    check("after opening: the file, an open question and an overview worked out on the device", "shop.csv is ready" in first and "240 rows and 5 columns" in first and "What would you like me to do?" in first and p.locator("#fc-thread .msg").count() == 1, first)
    check("after opening: nothing is sent and nothing is analysed", not sent and p.locator("#fc-thread figure, #fc-thread .about-file, #fc-thread .auto-deep").count() == 0, len(sent)); shot(p, "planner-1-ready.png")
    end = ask(p, "Show total revenue by region, draw a line chart of monthly revenue, run a regression of revenue on units, make a dashboard, and give me a PDF report and a PowerPoint")
    s = state(p); t = end.inner_text(); check("six jobs in one prompt are all listed", len(s) == 6, s); check("all six are done", all(x.startswith("done") for x in s) and "All 6 jobs done" in t, [s, t[:200]]); shot(p, "planner-2-done.png")
    body = p.locator("#fc-thread").inner_text().replace(",", ""); check("the totals match pandas", all(f"{v:.0f}" in body or f"{v:.2f}" in body for v in by), by.to_dict())
    pdf = got(p, ".pdf"); open(f"{D}/r.pdf", "wb").write(pdf); txt = os.popen(f"pdftotext -layout {D}/r.pdf -").read(); check("the PDF is a report with the findings", pdf[:4] == b"%PDF" and "Findings" in txt and "region" in txt and "regression" in txt.lower(), txt[:200])
    from pptx import Presentation
    pr = Presentation(io.BytesIO(got(p, ".pptx"))); check("the PowerPoint opens, with native charts", len(pr.slides) >= 5 and sum(sh.has_chart for sl in pr.slides for sh in sl.shapes) >= 2, len(pr.slides))
    html = got(p, "dashboard.html").decode(); check("the dashboard file is a page with its charts", html.count('class="vl"') >= 4 and "vegaEmbed" in html, html.count('class="vl"'))
    p.locator("#fc-thread .plan-end").last.get_by_text("Open the dashboard").click(); p.wait_for_function("document.querySelectorAll('#pane-dash:not([hidden]) .db-card svg').length >= 4", timeout=30000)
    p.locator("#pane-dash .db-card svg path[aria-roledescription=bar]").first.click(); p.wait_for_timeout(900); check("clicking a bar filters the dashboard", p.locator("#db-chips .db-chip").count() >= 1)
    # one file on its own, about something
    end = ask(p, "make a dashboard of revenue by channel"); cards = p.evaluate("Dash.cards().map(c => [c.type, c.x, c.y])"); check("a dashboard about named columns uses them", ["bar", "channel", "revenue"] in cards, cards)
    # tables, then the file
    end = ask(p, "delete the column units, then sort by revenue from highest to lowest and export as csv"); s = state(p); raw = got(p, ".csv").decode("utf-8-sig"); d2 = pd.read_csv(io.StringIO(raw))
    check("changes are made in order and the file has them", all(x.startswith("done") for x in s) and "units" not in d2 and d2.revenue.is_monotonic_decreasing and len(d2) == 240, [s, list(d2)])
    # pictures and code
    end = ask(p, "bar chart of revenue by region and save it as an image"); check("the chart is handed over as a picture", got(p, ".png")[:4] == b"\x89PNG" and len(state(p)) == 2)
    end = ask(p, "write python code to find the mean of revenue by region"); t = p.locator("#fc-thread .plan-code").last.inner_text(); check("code asked for in the chat is written, run and shown", "groupby" in t and EAST in t, t[:300]); check("the script can be downloaded", b"groupby" in got(p, ".py"))
    # what cannot be done is said
    end = ask(p, "total revenue by region and average of happiness_score by region"); s = state(p); t = end.inner_text(); check("a job that cannot be done is reported, the rest still done", s[0].startswith("done") and s[1].startswith("bad") and "1 of 2 jobs done" in t and "Not done" in t, [s, t[:300]]); shot(p, "planner-3-notdone.png")
    check("no page errors", not errs, errs[:3]); c.close()
    # invented numbers
    c, p, errs = fresh(b); MODE["m"] = "invent"; m = ask(p, "why did revenue rise?"); marks = m.locator("mark.unchecked").all_inner_texts()
    check("invented figures are marked though the AI ran no calculation", len(marks) == 2 and "figures are marked" in m.inner_text(), [marks, m.inner_text()[:300]])
    check("the AI was asked once to correct them", sum("not produced by any calculation" in str(x.get("messages")) for x in sent) >= 1, len(sent)); c.close()
    c, p, errs = fresh(b); MODE["m"] = "correct"; m = ask(p, "why did revenue rise?"); check("a corrected answer replaces the invented one", "37.4" not in m.inner_text() and m.locator("mark.unchecked").count() == 0, m.inner_text()[:200]); c.close()
    c, p, errs = fresh(b); MODE["m"] = "tools"; m = ask(p, "What should this shop do next to raise revenue, and why?"); check("an AI that only calculates is made to write its answer, not reported as busy", "sells least" in m.inner_text() and "busy" not in m.inner_text() and p.locator(".plan-list").count() == 0, m.inner_text()[:300]); check("that takes one request more, no more", len(sent) == 5, len(sent)); c.close(); MODE["m"] = "invent"
    # the tabs: code waits for Run
    c, p, errs = fresh(b, cloudy=False)
    for lang, word in [("python", "groupby"), ("stata", "tabstat"), ("r", "aggregate")]:
        p.click(f"#v-{lang}"); p.wait_for_function("m => Code.mode() === m", arg=lang); k = p.locator("#cd-log .cd-entry").count(); p.fill("#cd-box", "mean of revenue by region"); p.click("#cd-run"); p.wait_for_selector("#cd-log .cd-entry:last-child .cd-runthis", timeout=60000)
        e = p.locator("#cd-log .cd-entry").last; check(f"{lang}: the code is written and has not run", word in e.inner_text() and e.locator(".cd-out, table").count() == 0 and word in p.input_value("#cd-box"), e.inner_text()[:160])
        if lang == "python": p.click("#cd-run")
        else: e.locator(".cd-runthis").click()
        p.wait_for_function("() => document.querySelector('#cd-log .cd-entry:last-child').classList.contains('cd-ran') && !document.querySelector('#cd-run').disabled", timeout=300000)
        check(f"{lang}: Run runs it", EAST in p.locator("#cd-log .cd-entry").last.inner_text() and p.locator("#cd-log .cd-entry").count() == k + 1, p.locator("#cd-log .cd-entry").last.inner_text()[:300])
    p.add_style_tag(content="#sh-ask{display:flex!important}"); p.click("#v-excel"); p.wait_for_selector("#sh-askin"); p.fill("#sh-askin", "create ratio = revenue / units"); p.click("#sh-askgo"); p.wait_for_selector("#sh-answer .sh-run"); names = p.evaluate("Sheet.names()")
    check("excel: the formula is shown and the sheet has not changed", "=[revenue]/[units]" in p.locator("#sh-answer").inner_text() and "ratio" not in names, names); p.click("#sh-answer .sh-run"); p.wait_for_function("Sheet.names().includes('ratio')", timeout=10000); check("excel: Run adds the column", True)
    check("no page errors in the tabs", not errs, errs[:3]); c.close()
    # a document
    import docx; d = docx.Document(); [d.add_paragraph(x) for x in ["Annual Water Report 2026", "The Patapsco station recorded a mean nitrate level of 3.2 mg/L in 2026, down from 4.1 mg/L in 2024.", "Conclusion", "Nitrate fell after the wetland was restored. The report recommends monthly sampling at every station."]]; d.save(f"{D}/water.docx")
    c, p, errs = fresh(b, f"{D}/water.docx", cloudy=False); end = ask(p, "Summarise this document and make a PDF report and a dashboard"); s = state(p)
    check("a document: summary and report done, the dashboard honestly not", s[0].startswith("done") and any(x.startswith("done:Report") for x in s) and any(x.startswith("bad:Interactive") for x in s), s); check("the document's report is a PDF", got(p, ".pdf")[:4] == b"%PDF"); check("no page errors on a document", not errs, errs[:3]); c.close()
    # phone
    c, p, errs = make(b, vp=(390, 760), public=True, wait=True); p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}"); p.goto(BASE); p.set_input_files("#file", F); p.wait_for_selector("#fc-thread .file-ready"); ask(p, "total revenue by region and make a report"); shot(p, "planner-4-phone.png")
    check("on a phone nothing runs past the edge", p.evaluate("document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('.plan, .plan-files button')].every(x => x.getBoundingClientRect().right <= innerWidth)")); c.close(); b.close()
print(f"{sum(res)} of {len(res)} passed"); raise SystemExit(0 if all(res) else 1)
