"""Regression tests for the faults the evaluation bank found (tools/data-ai-studio/eval/bank), one check per fault, on
the published page with no AI. Run by run.sh (the site on 8766)."""
import os, sys, tempfile
import numpy as np, scipy.stats as sps
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res

tmp = tempfile.mkdtemp()
rng = np.random.default_rng(7)
cars = os.path.join(tmp, "cars.csv")                                   # three clearly different groups: p far below 0.0001
with open(cars, "w") as f:
    f.write("model,mpg,cyl,wt,am,region\n")
    for i in range(90):
        cyl = [4, 6, 8][i % 3]; am = i % 2
        f.write(f"car{i},{40 - 3 * cyl + rng.normal(0, 1) + 6 * am:.2f},{cyl},{1.5 + cyl / 3 + rng.normal(0, .2):.3f},{am},{['North', 'South', 'East'][i % 3]}\n")
panel = os.path.join(tmp, "panel.csv")                                  # many rows share each year (a panel), in a scrambled order
yrs = np.repeat(np.arange(2000, 2020), 30); vals = yrs - 2000 + rng.normal(0, 8, len(yrs)); order = rng.permutation(len(yrs))
with open(panel, "w") as f:
    f.write("year,county,value\n" + "".join(f"{yrs[i]},c{i % 30},{vals[i]:.3f}\n" for i in order))

def opn(p, path):
    p.goto(BASE); p.wait_for_timeout(500); p.set_input_files("#file", path)
    p.wait_for_function("() => document.querySelectorAll('#fc-thread .msg.ai').length >= 1", timeout=60000); p.wait_for_timeout(800)

def ask(p, q):
    n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go")
    p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'", arg=n, timeout=120000)
    p.wait_for_function("() => !document.querySelector('#fc-thread .msg.ai:last-child .typing')", timeout=30000)
    return p.evaluate("() => (document.querySelector('#fc-thread .msg.ai:last-child .aitext') || document.querySelector('#fc-thread .msg.ai:last-child')).innerText")

with sync_playwright() as pw:
    b = pw.chromium.launch()
    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, cars)
    a = ask(p, "Is mpg different across cyl? Run a test.")
    check("ANOVA with a tiny p-value says p < 0.001 and that the groups differ (was 'p = NaN' and 'within chance')", "NaN" not in a and "< 0.001" in a and "differs" in a and "within what chance" not in a, a[:300])
    a = ask(p, "Is mpg different between am 0 and 1? Run a test.")
    check("Welch t-test with a tiny p-value: no NaN, called a real difference", "NaN" not in a and "within what chance" not in a, a[:300])
    a = ask(p, "How many rows are in this file?")
    check("'How many rows are in this file?' counts the rows (was 'I could not verify “this file” as a condition')", "90" in a and "could not verify" not in a, a[:200])
    a = ask(p, "What is the average mpg by number of cylinders (cyl)?")
    check("a group named inside the 'by' phrase is found (was 'Which column should I group by?')", "Which column should I group by" not in a and all(k in a for k in ("4", "6", "8")), a[:300])
    a = ask(p, "How many cars are in each region?")
    check("'in each region' groups by region", "could not verify" not in a and all(k in a for k in ("North", "South", "East")), a[:300])
    a = ask(p, "What is the average salary_usd?")
    check("a column that does not exist is named as missing, with no figure from another column", "no column called" in a and "salary_usd" in a, a[:300])
    a = ask(p, "What is the average mpgg?")
    check("a near miss offers the real column", "no column called" in a and "mpg" in a.split("Did you mean")[-1] if "Did you mean" in a else False, a[:300])
    a = ask(p, "Does wt cause mpg?")
    check("'does X cause Y' gives the association and says it does not show cause", "does not show" in a and "cause" in a and "correlation" in a, a[:400])
    check("no page errors (cars)", not errs, errs[:3])
    c.close()

    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, panel)
    out = p.evaluate("() => { const r1 = FileChat.runTool ? null : null; return null; }")
    xs = [float(y) for y in yrs[order]]; ys = [float(v) for v in vals[order]]
    js = p.evaluate("([x, y]) => Stats.kendallTrend(x, y)", [xs, ys])
    tb = sps.kendalltau(xs, ys, variant="b").statistic
    _, tx = np.unique(xs, return_counts=True); n0 = len(xs) * (len(xs) - 1) / 2
    s_ref = round(tb * np.sqrt((n0 - (tx * (tx - 1) / 2).sum()) * n0))
    check("Kendall's S over a panel (tied years) matches scipy exactly", js["s"] == s_ref, (js["s"], s_ref))
    rev = p.evaluate("([x, y]) => Stats.kendallTrend(x.slice().reverse(), y.slice().reverse())", [xs, ys])
    check("the trend test does not depend on the order of rows within a year", rev["s"] == js["s"] and abs(rev["p"] - js["p"]) < 1e-12, (rev["s"], js["s"]))
    a = ask(p, "Is value rising over year?")
    check("a trend over 600 panel rows is found as rising", "rising" in a.lower() or "risen" in a.lower() or "rises" in a.lower(), a[:300])
    check("no page errors (panel)", not errs, errs[:3])
    c.close()

    # a panel by year and county, with a category and a text column: the other new readings of a question
    econ = os.path.join(tmp, "econ.csv")
    with open(econ, "w") as f:
        f.write("country,year,co2,gdp,closed,flag,arr_delay,dep_delay\n")
        for i, cty in enumerate(["India", "China", "United States", "World"]):
            for yr in range(2000, 2021):
                f.write(f"{cty},{yr},{(i + 1) * 100 + (yr - 2000) * (i + 2):.1f},{(i + 1) * 1000 + yr:.0f},{1 + (yr % 28)}-May-{yr % 100:02d},{'yes' if (yr + i) % 3 else 'no'},{(yr % 7) if yr % 5 else ''},{yr % 4}\n")
    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, econ)
    a = ask(p, "By what percent did India's co2 grow from 2000 to 2020?")
    check("change between two years, for one named country", "+40.0%" in a and "100" in a and "140" in a, a[:300])
    a = ask(p, "How much did co2 change between 2005 and 2010?")
    check("change between two years over all rows (a total for an amount, an average otherwise)", "2005" in a and "2010" in a and "change" in a, a[:300])
    a = ask(p, "Plot co2 over year for China, India and United States")
    n = p.evaluate("() => { const m = document.querySelector('#fc-thread .msg.ai:last-child'); return m.querySelectorAll('figure.viz').length; }")
    check("a line over time, one line per named country", ("one line per country" in a or "by country by year" in a.lower()) and n >= 1, a[:300])
    a = ask(p, "What will co2 be in 2060?")
    check("a year far past the data is declined, not forecast", "2000 to 2020" in a and "no figure for 2060" in a, a[:300])
    a = ask(p, "How many countries and how many years are there?")
    check("how many different values of two columns, and a balanced panel", "4 different country" in a and "21 different year" in a and "balanced" in a, a[:300])
    a = ask(p, "What percent of rows have flag yes?")
    check("the share of a yes/no column", "%" in a and ("flag = yes" in a or "flag is yes" in a), a[:300])
    a = ask(p, "Is flag related to country? chi-square")
    check("two categories: a chi-square test", "chi-square" in a.lower() and "Cramér" in a, a[:300])
    a = ask(p, "In which year did the most rows close?")
    check("dates written 1-May-15 are read as dates", "closed" in p.evaluate("() => T.cols.filter(c => c.kind === 'date').map(c => c.name).join()"), p.evaluate("() => T.cols.map(c => c.name + ':' + c.kind).join()"))
    a = ask(p, "How many missing values does arr_delay have?")
    check("a column named in full wins over one sharing its last word (arr_delay, not dep_delay)", "arr_delay" in a and "dep_delay" not in a, a[:200])
    a = ask(p, "Is co2 rising over the years?")
    check("the typo fixer leaves English words alone ('rising' is not 'missing')", "missing" not in a.lower(), a[:200])
    check("no page errors (panel 2)", not errs, errs[:3])
    c.close()

    tooth = os.path.join(tmp, "teeth.csv")
    with open(tooth, "w") as f:
        f.write("len,supp,dose\n" + "".join(f"{5 + (i % 10) * 2 + (3 if i % 2 else 0):.1f},{'OJ' if i % 2 else 'VC'},{[0.5, 1, 2][i % 3]}\n" for i in range(60)))
    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, tooth)
    a = ask(p, "Is tooth length different between OJ and VC? t-test please")
    check("two named groups and an abbreviated column (tooth length is len): a t-test on len", "len" in a and "Welch" in a and "dose" not in a.split(".")[0], a[:300])
    a = ask(p, "Does len differ across dose levels? Use ANOVA.")
    check("a measure across a small numeric code column (len by dose)", "len by dose" in a and "ANOVA" in a, a[:300])
    a = ask(p, "What is the GDP growth rate of each country?")
    check("a measure no column holds ('GDP growth rate of each country') is declined, with the columns", "no column for" in a, a[:200])
    a = ask(p, "what is standard deviation")
    check("a general question is not mistaken for a missing column", "no column" not in a, a[:200])
    c.close()

    # pay questions in plain words, a top row named by its label, a capped maximum
    pay = os.path.join(tmp, "pay.csv")
    with open(pay, "w") as f:
        f.write("name,sex,educ,wage,cap\n" + "".join(f"p{i},{'Female' if i % 2 else 'Male'},{10 + i % 8},{8 + (i % 8) * 1.5 - (1.2 if i % 2 else 0) + (i % 3) * 0.1:.2f},{min(50, 20 + i)}\n" for i in range(80)))
    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, pay)
    a = ask(p, "Is there a gender pay gap here?")
    check("'gender pay gap': wage by sex with a test, and why a raw gap is not proof", "gap" in a and "Welch" in a and "does not show" in a, a[:300])
    a = ask(p, "What drives wage in this data?")
    check("'what drives wage': the next step names the columns", "Regression of wage on" in p.locator("#fc-thread .msg.ai").last.inner_text() and "[object" not in p.locator("#fc-thread .msg.ai").last.inner_text(), a[:300])
    a = ask(p, "Does education pay off in this data?")
    check("'does education pay off': wage against educ, with an interval and the caveat", "educ" in a and "95% CI" in a and "not proof" in a, a[:300])
    a = ask(p, "Which person has the highest wage?")
    check("'which person has the highest wage' names the row, not a grouping", a.startswith("p") or "has the highest wage" in a, a[:200])
    a = ask(p, "What is the highest cap and how many rows have it?")
    check("the highest value and how many rows share it (capped data)", "50" in a and "rows have it" in a, a[:200])
    a = ask(p, "Correlation between educ and wage")
    check("a correlation answer gives its 95% interval", "95% CI" in a, a[:200])
    c.close()

    # make a column, then analyse it; log terms in a model; a test across years; Python started before the first model
    pan = os.path.join(tmp, "states.csv")
    with open(pan, "w") as f:
        f.write("state,year,fatal,pop,beertax,wage,educ\n")
        for i, st in enumerate(["al", "az", "ca", "co", "fl", "ga"]):
            for yr in range(1982, 1989):
                f.write(f"{st},{yr},{300 + 40 * i + 15 * (yr - 1982) + (i * yr) % 7},{1e6 * (1 + i)},{0.2 + 0.1 * i + 0.01 * (yr % 3)},{6 + i + (yr - 1982) * 0.4:.2f},{10 + (i + yr) % 6}\n")
    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, pan)
    heavy = []; p.on("request", lambda r: heavy.append(r.url) if "/vendor/pyodide/" in r.url or "/vendor/embed/" in r.url else None)
    p.wait_for_timeout(6000); check("opening a table fetches neither Python nor the search model", not p.evaluate("Py.started()") and p.evaluate("Embed.state() !== 'ready' && Embed.state() !== 'loading'") and not heavy, heavy[:3])
    p.click("#fc-q"); p.keyboard.type("average wage by state"); p.wait_for_timeout(400); check("an everyday question does not start Python", not p.evaluate("Py.started()"))
    p.fill("#fc-q", ""); p.keyboard.type("regression of wage on educ"); p.wait_for_function("() => Py.started()", timeout=20000); check("a modelling question starts Python while it is typed", True); p.fill("#fc-q", "")
    a = ask(p, "Create frate = fatal / pop * 10000 and regress frate on beertax with state fixed effects")
    check("'create X = ... and regress X on ...': the column is made, then the model runs on it", "Made frate" in a and "frate" in p.evaluate("() => T.cols.map(c => c.name).join()") and "fixed effects" in a, a[:300])
    a = ask(p, "Regress log(wage) on educ")
    check("log(wage) in a model: ln_wage is made and used", "ln_wage" in a and "Linear regression of ln_wage" in a, a[:300])
    a = ask(p, "Is fatal different across year? Run a test.")
    check("a test across years treats the years as groups", "ANOVA" in a and "fatal by year" in a, a[:300])
    a = ask(p, "Create z = nosuch * 2")
    check("a formula with a column that does not exist is refused, nothing is added", "no column called" in a and "z" not in p.evaluate("() => T.cols.map(c => c.name)"), a[:200])
    c.close()

    # a government table printed in a PDF: a figure by row and column, a year it does not cover, a forecast it does not make
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    pdf = os.path.join(tmp, "growth.pdf"); cv = canvas.Canvas(pdf, pagesize=A4); y0 = 800
    cv.drawString(40, y0, "TABLE 4: STATE-WISE DECADAL GROWTH RATE OF POPULATION (Per cent)")
    cv.drawString(40, y0 - 30, "States 1981-1991 1991-2001 2001-2011")
    for k, (st, v) in enumerate([("Kerala", "14.32 9.43 4.86"), ("Nagaland", "56.08 64.53 -0.47"), ("Goa", "16.08 15.21 8.17")]):
        cv.drawString(40, y0 - 60 - 20 * k, f"{st} {v}")
    cv.save()
    c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    opn(p, pdf)
    a = ask(p, "What was Kerala's growth rate in 2001-2011?")
    check("a figure from a table in a PDF, by row and column heading", "4.86" in a and "Kerala" in a, a[:200])
    a = ask(p, "What was the growth rate in 2011-2021?")
    check("a period the document never mentions is declined", "does not mention 2011-2021" in a, a[:200])
    a = ask(p, "What will the growth be next year?")
    check("a forecast the document does not make is declined", "no forecast" in a, a[:200])
    a = ask(p, "How much will Goa grow?")
    check("'will' alone is not a forecast question", "no forecast" not in a, a[:200])
    c.close()
    # opening a file: the first look and the automatic full analysis leave the reader at the top, not at the bottom
    for vp in [(1280, 900), (390, 844)]:
        c, p, errs = make(b, vp=vp, public=True, deep=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
        p.goto(BASE); p.wait_for_timeout(500); p.set_input_files("#file", cars)
        p.wait_for_function("() => document.querySelectorAll('#fc-thread .msg.ai').length >= 2 && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'", timeout=120000)
        p.wait_for_timeout(1500)
        top = p.evaluate("() => { const t = document.querySelector('#fc-thread'); return [t.scrollTop, t.scrollHeight - t.clientHeight]; }")
        check(f"after the automatic analysis the chat stays at the top ({vp[0]} wide)", top[0] < 5 and top[1] > 200, str(top))
        ask(p, "How many rows are in this file?")
        top = p.evaluate("() => { const t = document.querySelector('#fc-thread'); return [t.scrollTop, t.scrollHeight - t.clientHeight]; }")
        check(f"a question the person asks still brings the chat down to the answer ({vp[0]} wide)", top[0] > 200, str(top))
        c.close()
    # the free cloud AI: one busy reply or a dropped connection is waited out and the step taken again, and a model that
    # keeps asking for calculations is told to answer on the last step (each used to end in "the cloud AI is unavailable")
    import json
    land = os.path.join(tmp, "land.csv")
    with open(land, "w") as f: f.write("year,region,land_total\n" + "".join(f"{2000 + i % 20},{'AB'[i % 2]},{100 + i * 3}\n" for i in range(60)))
    for mode in ["busy", "neterr", "tools"]:
        c, p, errs = make(b, public=True); c.add_init_script("localStorage.setItem('studio-cloud-auto', 'on')")
        posts = []
        def make_svc(mode, posts):
          def svc(route):
              r = route.request; h = {"access-control-allow-origin": "*", "content-type": "application/json"}
              if r.method == "GET": return route.fulfill(status=200, headers=h, body=json.dumps({"ok": True, "ai": True, "file_chat": True, "free": ["Groq"], "left": {"day": 1, "month": 1}}))
              body = json.loads(r.post_data or "{}")
              if "short story" not in json.dumps(body["messages"][:1]): return route.fulfill(status=503, headers=h, body=json.dumps({"ok": False, "reason": "busy"}))   # the file overview: not part of this check
              posts.append(body); n = len(posts)
              done = {"ok": True, "provider": "Groq", "content": [{"type": "text", "text": "Land total rises over the years."}]}
              if mode == "busy" and n == 1: return route.fulfill(status=503, headers=h, body=json.dumps({"ok": False, "reason": "busy"}))
              if mode == "neterr" and n == 1: return route.abort()
              if mode == "tools" and "last calculation step" not in json.dumps(body["messages"][-1]):
                  return route.fulfill(status=200, headers=h, body=json.dumps({"ok": True, "content": [{"type": "tool_use", "id": f"t{n}", "name": "describe_columns", "input": {"columns": ["land_total"]}}]}))
              return route.fulfill(status=200, headers=h, body=json.dumps(done))
          return svc
        c.route("https://open-data-ai.netlify.app/**", make_svc(mode, posts))
        opn(p, land); p.wait_for_timeout(3000)
        a = ask(p, "Write a short story that explains what this data tells about the land, in plain words")
        check(f"free cloud AI {mode}: the answer still arrives", "Land total rises" in a and "unavailable" not in a, f"{len(posts)} requests | {a[:120]}")
        c.close()
    b.close()
print(f"{sum(res)} of {len(res)} bank-fix checks passed")
sys.exit(0 if all(res) else 1)
