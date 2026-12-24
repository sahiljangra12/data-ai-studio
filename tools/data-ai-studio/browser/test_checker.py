"""The answer checker in the studio as published: code checks on a regression, the second reader (a stand-in here), and what
happens when it is busy, wrong, or cloud AI is off. Run by run.sh (site on 8766)."""
import os, sys, json, tempfile
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res, shot
rng = np.random.default_rng(4); n = 300; educ = rng.normal(12, 2.5, n).round(1); exper = rng.integers(1, 30, n); wage = (2 + 1.4 * educ + .25 * exper + rng.normal(0, 3, n)).round(2)
D = pd.DataFrame({"wage": wage, "educ": educ, "exper": exper, "spend": (10 + .8 * exper + .06 * exper**2 * rng.normal(0, 1, n)).round(2)}); D.loc[:29, "exper"] = np.nan; D["firm"] = rng.choice(["a1", "b2", "c3", "d4"], n); D["senior"] = (educ + rng.normal(0, 3, n) > 12).astype(int)
F = os.path.join(tempfile.mkdtemp(), "pay.csv"); D.to_csv(F, index=False)
SENT, SAY = [], {"text": '{"ok":true}', "status": 200}
H = {"access-control-allow-origin": "*", "access-control-allow-headers": "content-type"}
def cloud(r):
    if r.request.method == "OPTIONS": return r.fulfill(status=204, headers=H)
    if r.request.method == "GET": return r.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps({"ok": True, "ai": True, "file_chat": True, "free": ["Groq"]}))
    b = json.loads(r.request.post_data)
    if "Second read" not in json.dumps(b): return r.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps({"ok": True, "provider": "Groq", "stop_reason": "end_turn", "content": [{"type": "text", "text": "A table about pay."}]}))   # the first look at the file
    SENT.append(b); r.fulfill(status=SAY["status"], content_type="application/json", headers=H, body=json.dumps({"ok": SAY["status"] == 200, "provider": "Groq", "stop_reason": "end_turn", "content": [{"type": "text", "text": SAY["text"]}]}))
def ask(p, q):
    k = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", q); p.click("#fc-go")
    p.wait_for_function("k => document.querySelectorAll('#fc-thread .msg.ai').length > k && document.querySelector('#fc-go').dataset.state === 'send'", arg=k, timeout=240000)
    m = p.locator("#fc-thread .msg.ai").last; p.wait_for_function("() => { const x = [...document.querySelectorAll('#fc-thread .chk summary')].pop(); return !x || !/reading/.test(x.textContent); }", timeout=40000)
    return m
def line(m): c = m.locator(".chk"); return c.inner_text() if c.count() else ""
with sync_playwright() as pw:
    b = pw.chromium.launch()
    def fresh(**kw):
        c, p, e = make(b, public=True, **kw); c.unroute("https://open-data-ai.netlify.app/**"); c.route("https://open-data-ai.netlify.app/**", cloud); return c, p, e
    def opened(p):
        p.goto(BASE); p.set_input_files("#file", F); p.wait_for_function("() => typeof T !== 'undefined' && T && T.n === 300 && document.querySelectorAll('#fc-thread .msg').length >= 1", timeout=60000); p.wait_for_timeout(500)
    c, p, errs = fresh(); opened(p)
    m = ask(p, "Regress wage on educ and exper"); t = line(m)
    check("a clean regression: checked by code and a second AI, no problems", t.startswith("Verified") and "no problems found" in t, t)
    body = json.dumps(SENT[-1]) if SENT else ""; check("the second reader is asked once, with no tools' results or rows", len(SENT) == 1 and "COEFFICIENTS" in body and not any(str(v) in body for v in D.wage.head(40)), body[:200])
    n0 = len(SENT); ask(p, "Regress wage on educ and exper"); check("the same analysis again spends no new request", len(SENT) == n0, len(SENT))
    SAY["text"] = '{"ok":false,"problem":"The question asks about educ, but the outcome and predictor are the wrong way round."}'
    m = ask(p, "Regress educ on wage"); t = line(m); m.locator(".chk summary").click(); t2 = line(m); check("a problem from the second reader is shown as its opinion", "1 thing to know" in t and "wrong way round" in t2 and "can be wrong too" in t2, t2); shot(p, "checker_desktop.png")
    SAY["text"] = '{"ok":false,"problem":"The coefficient should be 7.77 instead."}'; m = ask(p, "Regress wage on exper"); t = line(m); check("a second reader that makes up a figure is ignored", ("Verified ·" in t or "Not verified ·" in t or "Partially verified ·" in t) and "7.77" not in t, t)
    SAY.update(status=429, text="{}"); n0 = len(SENT); m = ask(p, "Regress spend on exper"); m.locator(".chk summary").click(); t = line(m)
    check("free AI busy: code checks stand, no retry", ("Verified ·" in t or "Not verified ·" in t or "Partially verified ·" in t) and len(SENT) == n0 + 1, (t, len(SENT) - n0)); check("uneven scatter is found, robust errors offered", "scatter is uneven" in t and m.locator(".chk li button").count() == 1, t)
    k = p.locator("#fc-thread .msg.ai").count(); m.locator(".chk li button").first.click(); p.wait_for_function("k => document.querySelectorAll('#fc-thread .msg.ai').length > k && document.querySelector('#fc-go').dataset.state === 'send'", arg=k, timeout=120000)   # the new answer itself: a refit can finish before "working" is seen
    a = p.locator("#fc-thread .msg.ai").last; p.wait_for_timeout(600); check("one tap refits with robust errors, and the caution goes", "robust (HC1)" in a.inner_text() and "scatter is uneven" not in line(a), line(a))
    m = ask(p, "average wage"); check("no check line on a simple average", m.locator(".chk").count() == 0)
    for q, cmd in [("Regress wage on educ, clustered by firm", "regress wage educ, vce(cluster firm)"), ("Regress spend on educ and firm with robust standard errors", "regress spend educ i.firm, robust"), ("Logistic regression of senior on educ", "logit senior educ"),
                   ("Regress wage on educ and exper with firm fixed effects", "reghdfe wage educ exper, absorb(firm)"), ("Regress log(wage) on educ", "regress ln_wage educ")]:   # a new model after another one is a new model; and no false alarm on any kind
        m = ask(p, q); a = m.inner_text(); m.locator(".chk summary").click(); t = line(m); check(f"runs what was asked, no false alarm: {q}", cmd in a and "not in the model" not in t and "not in this model" not in t, (cmd in a, t))
        if "fixed effects" in q: check("rows left out of a fixed-effects model are disclosed, once", "30 rows with a missing value in one of these columns were left out" in a and "30 of 300 rows were left out" not in a, a[-300:])
    check("no errors on the page", not errs, errs[:3]); c.close()
    c, p, errs = fresh(vp=(390, 844)); c.add_init_script("localStorage.setItem('studio-cloud-auto','off')"); opened(p); n0 = len(SENT)
    m = ask(p, "Regress spend on exper"); check("cloud AI off: nothing is sent, code checks still run", len(SENT) == n0 and "Verified ·" in line(m), line(m))
    m.locator(".chk summary").click(); m.locator(".chk").scroll_into_view_if_needed(); p.wait_for_timeout(300); shot(p, "checker_phone.png")
    w = p.evaluate("() => { const r = [...document.querySelectorAll('.chk')].pop().getBoundingClientRect(); return [r.left, r.right, innerWidth]; }"); check("phone: the line fits the screen", w[0] >= 0 and w[1] <= w[2], w); check("no errors on a phone", not errs, errs[:3]); c.close(); b.close()
print(f"{sum(res)} of {len(res)} checks passed"); sys.exit(0 if all(res) else 1)
