"""Plain requests done exactly as asked (plain.js): changes to the table with Undo, rows by a condition, shares, the chart
that was asked for, top N, follow-ups, two years against each other. Every figure is checked against pandas."""
import os, re, sys
import pandas as pd
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res

F = os.path.join(os.path.dirname(__file__), "../../../docs/data/sample-shop-sales.csv"); df = pd.read_csv(F); df["ym"] = df.date.str[:7]
n0 = len(df); full = lambda v: f"{round(v):,}"
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = make(b, vp=(1400, 900), public=True)
    p.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}"); c.route("https://open-data-ai.netlify.app/**", lambda r: r.abort())
    p.goto(BASE); p.set_input_files("#file", F); p.wait_for_function("() => typeof T !== 'undefined' && T && document.querySelector('#fc-thread .ov')", timeout=30000); p.wait_for_timeout(1500)
    def ask(q):
        n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.press("#fc-q", "Enter")
        p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && document.querySelector('#fc-go').dataset.state === 'send'", arg=n, timeout=60000); p.wait_for_timeout(500)
        m = p.locator("#fc-thread .msg.ai").last; return m.locator(".aitext").inner_text(), m
    T = lambda js: p.evaluate(js)
    t, _ = ask("delete the column units"); check("delete a column: it is gone, not summarised", T("T.cols.map(c => c.name).includes('units')") is False and "Deleted" in t, t)
    t, _ = ask("undo"); check("undo puts it back", T("T.cols.length") == 10, t)
    t, _ = ask("remove duplicates"); check("remove duplicates", T("T.n") == len(df.drop_duplicates()), t); ask("undo")
    t, _ = ask("rename region to sales area"); check("rename keeps the name as typed", "sales area" in T("T.cols.map(c => c.name)"), t); ask("undo")
    t, _ = ask("fill missing customer_type with Unknown"); check("fill empty cells", T("T.cols.find(c => c.name === 'customer_type').missing") == 0, t); ask("undo")
    t, _ = ask("sort by revenue descending"); check("sort the table", T("T.cols.find(c => c.name === 'revenue').v[0]") == df.revenue.max(), t); ask("undo")
    t, _ = ask("keep only rows where region is North"); check("keep rows by a condition", T("T.n") == (df.region == "North").sum(), t); ask("undo")
    check("the table is as it was opened", T("[T.n, T.cols.length]") == [n0, 10])
    t, _ = ask("show rows where units > 5"); check("rows by a condition are shown and counted", f"{(df.units > 5).sum():,} rows" in t, t)
    t, _ = ask("revenue between 50 and 100"); check("a range is a condition", f"{df.revenue.between(50, 100).sum():,} rows" in t, t)
    t, _ = ask("how many orders were from returning customers"); check("a count by a named value", f"{(df.customer_type == 'Returning').sum():,}" in t, t)
    s = df.groupby("category").revenue.sum(); t, _ = ask("percentage of revenue by category"); check("shares are percentages", all(f"{v / s.sum() * 100:.1f}%" in t for v in s), t)
    t, m = ask("make it a pie chart"); m.locator("svg .mark-arc").first.wait_for(timeout=15000); check("a pie is a pie, of the same figures", f"{s.max() / s.sum() * 100:.1f}%" in t)
    t, m = ask("boxplot of revenue by category"); q = df.groupby("category").revenue.median(); check("a box plot holds medians, not totals", "Median" in t and all(f"{round(v, 2):g}" in t for v in q) and "Total" not in t, t)
    t, m = ask("top 5 products by revenue"); top = df.groupby("product").revenue.sum().nlargest(6); check("top 5 is five", all(full(v) in t for v in top[:5]) and full(top.iloc[5]) not in t, t)
    t, _ = ask("which month had the highest sales"); mm = df.groupby("ym").revenue.sum(); check("'sales' is read as the money column, and said so", full(mm.max()) in t and "read as the column revenue" in t, t)
    ask("revenue by month"); t, _ = ask("only for online"); o = df[df.channel == "Online"].groupby("ym").revenue.sum(); check("a follow-up keeps the question and adds the filter", full(o.max()) in t and "Online" in t, t)
    t, _ = ask("now compare with store"); st = df[df.channel == "Store"].groupby("ym").revenue.sum(); check("a comparison sits side by side", full(o.max()) in t and full(st.max()) in t, t)
    t, _ = ask("sales in 2026 vs 2025"); y = df.groupby(df.date.str[:4]).revenue.sum(); like = df[(df.date.str[:4] == "2025") & (df.date.str[5:7] <= "11")].revenue.sum(); check("two years, and the same months of each", full(y["2025"]) in t and full(y["2026"]) in t and full(like) in t, t)
    ask("run a regression of revenue on units and channel"); t, _ = ask("explain that in simple words"); check("said again without the statistics", "simple words" in t.lower() and not re.search(r"R²|95% CI|Standard errors", t), t)
    t, _ = ask("delete the column banana"); check("a column that is not there: nothing is changed, and it says so", "nothing was changed" in t and T("T.cols.length") == 10, t)
    check("no page errors", not errs, str(errs)[:300])
    b.close()
print(f"{sum(res)}/{len(res)} passed"); sys.exit(0 if all(res) else 1)
