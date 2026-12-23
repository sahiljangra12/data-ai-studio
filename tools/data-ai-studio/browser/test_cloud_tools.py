"""Cloud AI on an open table may write SQL and Python. Both run in the page; this checks that a failed query is sent back and
put right, that figures are true, that the table is left alone, and that single records never leave the page."""
import csv, json, os, tempfile
import pandas as pd
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res, shot

F = os.path.join(tempfile.mkdtemp(), "orders.csv")
with open(F, "w", newline="") as f:
    w = csv.writer(f); w.writerow(["date", "customer name", "email", "region", "product", "revenue"])
    for i in range(240):
        w.writerow([f"2025-{1 + i % 12:02d}-{1 + i % 27:02d}", f"Person Q{i}", f"q{i}@example.org", ["East", "West", "North"][i % 3], ["Lamp", "Desk"][i % 2], round(100.37 + i * 3.11, 2)])
d = pd.read_csv(F); share = (d[d["product"] == "Lamp"].groupby("region")["revenue"].sum() / d.groupby("region")["revenue"].sum() * 100).round(2)
sent, plan = [], []
def use(n, i): return {"ok": True, "provider": "Groq", "stop_reason": "tool_use", "content": [{"type": "tool_use", "id": f"t{len(sent)}", "name": n, "input": i}]}
def cloud(r):
    if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=H)
    if r.request.method == "GET": return r.fulfill(json={"ok": True, "ai": True, "file_chat": True, "left": {"day": 1, "month": 1}}, headers=H)
    j = r.request.post_data_json; sent.append(j)
    step = plan.pop(0) if plan else {"ok": True, "stop_reason": "end_turn", "content": [{"type": "text", "text": "No further steps."}]}
    r.fulfill(json=step(j) if callable(step) else step, headers=H)
H = {"access-control-allow-origin": "*", "access-control-allow-headers": "content-type"}
def last(j): return json.loads(j["messages"][-1]["content"][0]["content"])
def say(t): return {"ok": True, "provider": "Groq", "stop_reason": "end_turn", "content": [{"type": "text", "text": t}]}
def ask(p, q):
    n = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go")
    p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'", arg=n, timeout=150000)
    return p.locator("#fc-thread .msg.ai").last

with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = make(b, public=True); c.route("https://open-data-ai.netlify.app/api/data-ai", cloud)
    p.goto(BASE); p.set_input_files("#file", F)
    p.wait_for_function("document.querySelector('#fc-file').textContent === 'orders.csv' && document.querySelectorAll('#fc-thread .msg').length >= 1", timeout=30000); p.wait_for_timeout(2500); sent.clear(); plan.clear()

    SQLQ = "SELECT region, round(100 * sum(revenue) FILTER (product = 'Lamp') / sum(revenue), 2) AS lamp_share FROM data GROUP BY region ORDER BY region"
    plan += [use("run_sql", {"sql": SQLQ.replace("sum(revenue), 2", "sum(revenu), 2")}), use("run_sql", {"sql": SQLQ}), lambda j: say("Lamps make up **%s%%** of East revenue." % last(j)["rows"][0][1])]
    a = ask(p, "Why might lamps matter so differently to each region's business, as a share of its money?"); t = a.inner_text()
    check("the cloud AI was asked", len(sent) == 3, len(sent))
    if len(sent) == 3:
        e = last(sent[1]); check("a failed query comes back with the error and the columns", "revenu" in e.get("error", "") and "revenue" in e.get("columns", []), e)
        ok = last(sent[2]); check("the corrected query's figures match pandas", {r[0]: r[1] for r in ok["rows"]} == share.to_dict(), (ok, share.to_dict()))
    check("the answer carries the figure, unmarked", str(share["East"]) in t and a.locator("mark.unchecked").count() == 0, t); shot(p, "cloud-sql.png")

    sent.clear(); plan[:] = [use("run_sql", {"sql": "SELECT * FROM data ORDER BY revenue DESC LIMIT 5"}), use("run_python", {"code": "print(df.head(4).to_string())\nround(float(df['revenue'].std() / df['revenue'].mean()), 4)"}),
        use("run_python", {"code": "df = df[df['region'] == 'East']\nlen(df)"}), lambda j: say("It varies a good deal.")]
    ask(p, "Why would someone say this business is uneven, and what should we do about it?")
    body = json.dumps([m for j in sent for m in j["messages"]]); check("four steps ran", len(sent) == 4, len(sent))
    check("no name, email or single record left the page", not any(x in body for x in ["Person Q", "@example.org", "843.66", "100.37"]), body[-1500:])
    check("the AI is told rows were held", "kept_on_device" in body)
    if len(sent) == 4:
        check("the computed figure still arrives", last(sent[2]).get("result") == round(d.revenue.std() / d.revenue.mean(), 4), last(sent[2]))
        check("changing df in a cloud step is undone", last(sent[3]).get("result") == 80 and "put back" in last(sent[3]).get("note", ""), last(sent[3]))
    check("the visitor's table is untouched", p.evaluate("T.n") == 240 and p.evaluate("Py.run('len(df)').then(r => r.result)") == 240)
    check("no page errors", not errs, errs); b.close()
print(f"{sum(res)} of {len(res)} passed")
raise SystemExit(0 if all(res) else 1)
