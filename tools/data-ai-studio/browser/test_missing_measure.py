"""A question that names a measure the table does not have (profit, when only revenue exists) must ask which
column was meant, and must not draw a fallback chart of row counts. Real row-count questions still count rows."""
import os, sys
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res

CSV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "docs", "data", "sample-shop-sales.csv")
DONE = "n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'"

def ask(p, q):
    n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go")
    p.wait_for_function(DONE, arg=n, timeout=90000)
    m = p.locator("#fc-thread .msg.ai").last
    return m.locator(".aitext").inner_text(), m

def charts(m):
    return m.locator("figure.viz").count(), m.locator("figure.viz h4").all_inner_texts()

with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = make(b, public=True)
    p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}")
    p.goto(BASE); p.set_input_files("#file", CSV)
    p.wait_for_function("() => typeof T !== 'undefined' && T && T.cols && T.cols.length && document.querySelectorAll('#fc-thread .msg.ai').length >= 1", timeout=30000)
    p.wait_for_timeout(800)

    t, m = ask(p, "Which product had the highest profit?")
    n, titles = charts(m)
    check("a missing measure is named, with no row-count chart", "no column called" in t and "profit" in t and n == 0 and "Rows by product" not in t, t[:300])
    check("the closest real measure is suggested", "Did you mean" in t and "revenue" in t, t[:300])
    chips = m.locator(".quick button").all_inner_texts()
    check("quick-pick chips offer the real measures", any("revenue" in x.lower() for x in chips), str(chips))

    nmsg = p.locator("#fc-thread .msg.ai").count()
    m.locator(".quick button", has_text="Which product had the highest revenue?").click()
    p.wait_for_function(DONE, arg=nmsg, timeout=90000)
    last = p.locator("#fc-thread .msg.ai").last
    n, titles = charts(last)
    check("choosing the suggested measure then plots that measure", n >= 1 and any("revenue" in x.lower() for x in titles) and "14,583" in last.locator(".aitext").inner_text(), last.locator(".aitext").inner_text()[:250])

    t, m = ask(p, "Which product had the most profit?")
    n, titles = charts(m)
    check("'most profit' is not treated as a row count", "no column called" in t and "profit" in t and n == 0 and "most rows" not in t, t[:300])

    t, m = ask(p, "total profit by product")
    n, _ = charts(m)
    check("'total profit by product' asks first and does not plot rows", "no column called" in t and n == 0, t[:250])

    t, m = ask(p, "average income by region")
    n, titles = charts(m)
    check("'average income by region' does not fall back to rows by region", "no column called" in t and "income" in t and n == 0 and "Rows by region" not in " ".join(titles), t[:250])

    t, m = ask(p, "Which product has the most orders?")
    n, titles = charts(m)
    check("a real row-count question still counts orders", n >= 1 and any("Rows by product" in x for x in titles) and "488" in t and "no column called" not in t, t[:250])

    t, m = ask(p, "Which product has the most rows?")
    n, titles = charts(m)
    check("'most rows' still counts rows by product", n >= 1 and "488" in t and "no column called" not in t, t[:250])

    t, m = ask(p, "Which product has the most entries?")
    n, _ = charts(m)
    check("'most entries' still counts rows by product", n >= 1 and "488" in t and "no column called" not in t, t[:250])

    t, m = ask(p, "Which product had the highest revenue?")
    n, titles = charts(m)
    check("a named measure still charts that measure", n >= 1 and any("revenue" in x.lower() for x in titles) and "14,583" in t, t[:250])

    t, m = ask(p, "Which product sold the most units?")
    n, titles = charts(m)
    check("'most units' still totals the units column", n >= 1 and any("units" in x.lower() for x in titles) and "1,070" in t, t[:250])

    t, m = ask(p, "top 5 rows by revenue")
    check("'top 5 rows by revenue' still lists the top rows", "no column called" not in t and "revenue" in t.lower(), t[:250])

    check("no page errors", not errs, str(errs)[:300])
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
