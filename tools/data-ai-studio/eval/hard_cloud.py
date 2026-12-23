"""Multi-step questions, ten about an orders table (set a) and ten about clinic visits (set b, never used to tune the routing), asked with the real cloud AI and marked against pandas.
Serve the version to test on 8766 (the service accepts that address), then: python3 hard_cloud.py out.json a|b
It uses the shared free allowance (about 30 model steps), so run it by hand, not on a schedule."""
import json, os, re, sys, tempfile
import numpy as np, pandas as pd
from playwright.sync_api import sync_playwright
r = np.random.default_rng(7); n = 1200
d = pd.DataFrame({"order_date": pd.Timestamp("2024-01-01") + pd.to_timedelta(r.integers(0, 730, n), unit="D"), "region": r.choice(["North", "South", "East", "West"], n, p=[.35, .3, .2, .15]),
    "product": r.choice(["Laptop", "Phone", "Tablet", "Monitor"], n), "channel": r.choice(["Online", "Store"], n, p=[.6, .4]), "units": r.integers(1, 12, n)})
d["revenue"] = (d.units * d["product"].map({"Laptop": 900, "Phone": 600, "Tablet": 350, "Monitor": 220}) * r.normal(1, .12, n)).round(2); d["returned"] = r.choice(["yes", "no"], n, p=[.12, .88])
f = os.path.join(tempfile.mkdtemp(), "orders.csv"); d.to_csv(f, index=False)
y = d.order_date.dt.year; g = lambda q: d[q].revenue.sum()
gr = {k: g((d.region == k) & (y == 2025)) / g((d.region == k) & (y == 2024)) * 100 - 100 for k in d.region.unique()}; best = max(gr, key=gr.get)
north = d[(d.region == "North") & (d.channel == "Online") & (y == 2025)].revenue.sum()
top = d.groupby(["region", "product"]).revenue.sum().unstack(); rr = d.assign(x=d.returned == "yes").groupby("product").x.mean() * 100
mo = d[y == 2025].groupby(d.order_date.dt.month).revenue.sum(); mg = mo.pct_change() * 100
Q = [("Which region's revenue grew the most in percent from 2024 to 2025, and by how much?", [best], [gr[best]]),
 ("What share of all revenue in 2025 came from online orders in the North region?", [], [north / g(y == 2025) * 100]),
 ("Within the South region, what percent of revenue comes from its best-selling product?", [top.loc["South"].idxmax()], [top.loc["South"].max() / top.loc["South"].sum() * 100]),
 ("Which product has the highest return rate, as a percent of its orders?", [rr.idxmax()], [rr.max()]),
 ("Among orders of at least 8 units that were not returned, what is the average revenue per unit?", [], [(lambda z: z.revenue.sum() / z.units.sum())(d[(d.units >= 8) & (d.returned == "no")]), (lambda z: (z.revenue / z.units).mean())(d[(d.units >= 8) & (d.returned == "no")])]),
 ("Which month of 2025 had the biggest percentage rise in revenue over the month before it, and how big was it?", [pd.Timestamp(2025, int(mg.idxmax()), 1).strftime("%B")], [mg.max()]),
 ("What percent of total revenue comes from the top 10 percent of orders by revenue?", [], [d.revenue.nlargest(n // 10).sum() / d.revenue.sum() * 100]),
 ("By how many percentage points does the online share of revenue differ between West and East?", [], [abs(*[(lambda s: s["West"] - s["East"])(d[d.channel == "Online"].groupby("region").revenue.sum() / d.groupby("region").revenue.sum() * 100)])]),
 ("For laptops only, which region has the highest median revenue per order in 2025?", [d[(d["product"] == "Laptop") & (y == 2025)].groupby("region").revenue.median().idxmax()], [d[(d["product"] == "Laptop") & (y == 2025)].groupby("region").revenue.median().max()]),
 ("How many region and product combinations earned more revenue in 2025 than in 2024?", [], [int((d[y == 2025].groupby(["region", "product"]).revenue.sum() > d[y == 2024].groupby(["region", "product"]).revenue.sum()).sum())])]
if sys.argv[2:] == ["b"]:
    r = np.random.default_rng(21); n = 1500
    d = pd.DataFrame({"visit_date": pd.Timestamp("2023-01-01") + pd.to_timedelta(r.integers(0, 1096, n), unit="D"), "clinic": r.choice(["Harbor", "Hillside", "Midtown", "Lakeview", "Airport"], n, p=[.3, .25, .2, .15, .1]), "service": r.choice(["Dental", "Vision", "Checkup", "Therapy"], n),
        "payer": r.choice(["Insurance", "Self-pay", "Medicaid"], n, p=[.55, .2, .25]), "wait_minutes": np.round(r.gamma(4, 7, n)).astype(int), "satisfied": r.choice(["yes", "no"], n, p=[.8, .2])})
    d["cost"] = (d.service.map({"Dental": 210, "Vision": 140, "Checkup": 95, "Therapy": 160}) * r.lognormal(0, .35, n)).round(2)
    f = os.path.join(tempfile.mkdtemp(), "visits.csv"); d.to_csv(f, index=False); y = d.visit_date.dt.year; pc = lambda a, b: a / b * 100
    cy = d.groupby(["clinic", y]).cost.sum().unstack(); drop = (cy[2025] / cy[2024] - 1) * 100; sat = (d.satisfied == "yes").groupby(d.clinic).mean() * 100
    q3 = d[d.wait_minutes > 45].groupby("clinic").size() / d.groupby("clinic").size() * 100; cw = d.groupby("clinic").wait_minutes.mean(); sv = d[d.clinic == "Harbor"].groupby("service").cost.sum()
    md = d[(d.payer == "Medicaid") & (d.service != "Dental")]; qtr = d[y == 2024].groupby(d.visit_date.dt.quarter).cost.sum(); st = d.groupby("clinic").cost.agg(["mean", "std"]); cv = st["std"] / st["mean"]
    Q = [("Which clinic had the worst change in total cost between 2024 and 2025 in percentage terms?", [drop.idxmin()], [drop.min()]),
     ("What proportion of Harbor's total cost is due to its most expensive service overall?", [sv.idxmax()], [pc(sv.max(), sv.sum())]),
     ("Which clinic makes the largest share of its patients wait more than 45 minutes?", [q3.idxmax()], [q3.max()]),
     ("How many clinics have an average wait longer than the overall average wait?", [], [int((cw > d.wait_minutes.mean()).sum())]),
     ("What is the median cost of non-dental visits paid by Medicaid?", [], [md.cost.median()]),
     ("In 2024, what percentage of the year's cost fell in its busiest quarter by cost?", [], [pc(qtr.max(), qtr.sum())]),
     ("What is the gap in percentage points between the most and least satisfied clinics?", [], [sat.max() - sat.min()]),
     ("What fraction of total cost do the most expensive 5% of visits account for?", [], [pc(d.cost.nlargest(75).sum(), d.cost.sum()), d.cost.nlargest(75).sum() / d.cost.sum()]),
     ("Relative to its own average, which clinic has the most variable cost?", [cv.idxmax()], [cv.max(), cv.max() * 100, st["std"][cv.idxmax()]]),
     ("Among self-pay patients in 2025, which service has the longest average wait, and how long is it?", [(lambda z: z.idxmax())(d[(d.payer == "Self-pay") & (y == 2025)].groupby("service").wait_minutes.mean())], [d[(d.payer == "Self-pay") & (y == 2025)].groupby("service").wait_minutes.mean().max()])]
NAME = os.path.basename(f)
WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen".split()
def right(t, words, vals):
    s = re.sub(r"(?<=\d),(?=\d{3})", "", t); nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", s)] + [WORDS.index(w) for w in re.findall(r"[a-z]+", s.lower()) if w in WORDS]
    return all(re.search(w[:3] if w in pd.date_range("2025-01-01", periods=12, freq="MS").strftime("%B") else w, t, re.I) for w in words) and any((x == v if v == int(v) else abs(abs(x) - abs(v)) <= (max(.06, abs(v) * .0006) if abs(v) > 1.5 else .006)) for v in vals for x in nums)
out = []
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for q, w, v in Q:
        c = b.new_context(viewport={"width": 1280, "height": 900}, service_workers="block"); c.add_init_script("localStorage.setItem('studio-profile-v1','{}');localStorage.setItem('studio-auto-deep','off')")
        p = c.new_page(); steps, tools = [], []
        def seen(x):
            if x.request.method == "POST" and "data-ai" in x.url:
                try: j = x.json(); steps.append(x.status); tools.extend(k["name"] + ":" + json.dumps(k["input"])[:300] for k in j.get("content", []) if k["type"] == "tool_use")
                except Exception as e: steps.append(str(x.status) + "?")
        p.on("response", seen); t = ""
        try:
            p.goto("http://localhost:8766/"); p.set_input_files("#file", f); p.wait_for_function("document.querySelector('#fc-file').textContent === '" + NAME + "' && document.querySelectorAll('#fc-thread .msg').length >= 1", timeout=60000); p.wait_for_timeout(9000); del steps[:], tools[:]
            k = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go")
            p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'", arg=k, timeout=240000); t = p.locator("#fc-thread .msg.ai").last.inner_text()
        except Exception as e: t = "FAILED " + str(e)[:200]
        out.append({"q": q, "want": [w, [round(float(x), 2) for x in v]], "right": right(t, w, v), "steps": steps, "tools": tools, "answer": t[:900]}); print(out[-1]["right"], q, steps, flush=True); p.wait_for_timeout(15000); c.close()
json.dump({"right": sum(o["right"] for o in out), "of": len(out), "answers": out}, open(sys.argv[1], "w"), indent=1)
print(sum(o["right"] for o in out), "of", len(out))
