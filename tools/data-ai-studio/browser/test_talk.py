"""Whole chats made of short replies: the studio keeps the thread, acts instead of asking back, and tells the cloud AI what was said,
without the private values of the table. The figures are held against pandas. Run by run.sh."""
import os, sys, json, tempfile, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res
D = tempfile.mkdtemp(); g = np.random.default_rng(4); n = 240
A = pd.DataFrame(dict(guest=[f"Zed Quill{i}" for i in range(n)], bill=g.normal(30, 8, n).round(2), sex=g.choice(["male", "female"], n), late=g.integers(0, 2, n), town=g.choice(["Oslo", "Cork", "Bern"], n), seat_area=g.choice(["Hall", "Yard"], n), door_area=g.choice(["Gate", "Lane"], n), year=g.choice([2018, 2019, 2020], n))); A["tip"] = (A.bill * .15 + g.normal(0, 1, n) + 2 * (A.town == "Oslo")).round(2); A.to_csv(f"{D}/diner.csv", index=False)
NO = ("needs an AI model", "Which column should I", "Which measure", "I could not verify", "Please specify", "Please give")
def ask(p, q):
    k = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !FileChat.S.busy && !FileChat.S.planning && document.querySelector('#fc-go').dataset.state === 'send'", arg=k, timeout=90000); p.wait_for_timeout(200); return p.locator("#fc-thread .msg.ai").last.inner_text()
def open_(b, cloud, calls=None, said=None):
    c, p, errs = make(b, vp=(1280, 900), public=True, wait=True); H = {"access-control-allow-origin": "*", "access-control-allow-headers": "content-type"}
    def cl(r):
        if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=H)
        if r.request.method == "GET": return r.fulfill(json=dict(ok=True, ai=True, file_chat=True, left=dict(day=1, month=1), free=["Groq"]), headers=H)
        calls.append(r.request.post_data_json); x = said.pop(0) if said else "Noted."; r.fulfill(json=dict(ok=True, provider="Groq", content=x if isinstance(x, list) else [{"type": "text", "text": x}]), headers=H)
    if cloud: c.route("https://open-data-ai.netlify.app/api/data-ai", cl)
    else: c.add_init_script("localStorage.setItem('studio-cloud-auto','off')")
    p.goto(BASE); p.wait_for_function("typeof FileChat !== 'undefined'"); p.set_input_files("#file", f"{D}/diner.csv"); p.wait_for_function("() => T && T.name.startsWith('diner')", timeout=60000); p.wait_for_timeout(400); return c, p, errs
import re
def near(a, s): N = [float(x) for x in re.findall(r"\d+\.\d+", a)]; return all(any(abs(x - v) < .006 for x in N) for v in s)
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = open_(b, False); W = A[(A.sex == "female") & (A.late == 1)]
    ask(p, "how many people were late?"); a = ask(p, "and how many of them were women?"); check("a count narrowed by the next message", f"{len(W)} of 240" in a, a[:250]); a = ask(p, "what about men?"); M = A[(A.sex == "male") & (A.late == 1)]; check("women swapped for men", f"{len(M)} of 240" in a, a[:250]); a = ask(p, "only Oslo"); check("and narrowed again", f"{(M.town == 'Oslo').sum()} of 240" in a, a[:250]); check("the person's own words are shown as they wrote them", p.locator("#fc-thread .msg.user").last.inner_text().strip() == "only Oslo")
    ask(p, "average tip by town"); a = ask(p, "now by area"); s = A.groupby("seat_area").tip.mean(); check("grouped by the column that fits, without asking which", near(a, s) and "door_area" in a and not any(x in a for x in NO), a[:400]); a = ask(p, "and the lowest?"); check("the lowest of the last groups", s.idxmin() in a.split("“")[-1], a[:300])
    ask(p, "average tip by town"); a = ask(p, "in 2020?"); s = A[A.year == 2020].groupby("town").tip.mean(); check("a year added", near(a, s), a[:400]); a = ask(p, "median instead"); s = A[A.year == 2020].groupby("town").tip.median(); check("another statistic, same year and groups", near(a, s), a[:400]); a = ask(p, "what did I ask before?"); check("it remembers the chat", "how many people were late" in a and "median instead" in a, a[:300])
    for q in ("yes", "do everything by yourself", "ok go ahead"): a = ask(p, q); check(f"{q!r} is acted on", not any(x in a for x in NO) and len(a) > 80, a[:300])
    a = ask(p, "build a model"); check("a model is built without a form, and the choice is explained", not p.locator("dialog[open]").count() and "I took tip" in a, a[:300]); check("no page errors", not errs, errs[:3]); c.close()
    c, p, errs = open_(b, False); a = ask(p, "analyse this"); check("'analyse this' analyses, with the cloud off", not any(x in a for x in NO) and p.locator("#fc-thread figure").count() > 0, a[:300]); c.close()
    calls = []; said = ["Oslo guests tip more. Would you like me to compare the years?"]; TOOL = [[{"type": "tool_use", "id": "t1", "name": "aggregate", "input": {"stat": "mean", "measure": "tip", "where": [{"column": "guest", "op": "=", "value": "@v1"}]}}], "The tip of @v1 is as calculated.", "Fine."]
    c, p, errs = open_(b, True, calls, said); ask(p, "average tip by town"); ask(p, "why?"); t = json.dumps(calls[-1]["messages"]); check("the cloud AI is told what the device answered", "average tip by town" in t and "Oslo" in t and "The person now says: why?" in t, t[:500]); check("and told to act, not to ask", "Act, do not ask" in calls[-1]["file"]["brief"] and "ask before computing" not in calls[-1]["file"]["brief"])
    k = len(calls); ask(p, "yes"); check("a yes goes back to the AI that made the offer, with the offer", len(calls) > k and "compare the years" in json.dumps(calls[k]["messages"]) and "The person now says: yes" in json.dumps(calls[k]["messages"]), json.dumps(calls[k:])[-600:]); said[:] = TOOL
    ask(p, "tip where guest is Zed Quill7"); k = len(calls); a = ask(p, "explain that"); t = json.dumps(calls[k:]); check("a private name in the chat reaches the cloud only as a mark", len(calls) > k and "Quill" not in t and "@v1" in t, t[:700]); v = A[A.guest == "Zed Quill7"].tip.iloc[0]; check("the AI can still calculate with it, and the person sees the name", f"{v:g}" in t.split("tool_result")[-1] and "Zed Quill7" in a and "@v1" not in a, a[:300] + t[-400:]); check("no page errors", not errs, errs[:3]); c.close()
print(f"{sum(res)} of {len(res)} passed"); raise SystemExit(0 if all(res) else 1)
