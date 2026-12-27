"""The methods of methods2.py in the page: asked in plain words, run in the browser, compared with the same files under ordinary Python
(which check_methods2.py holds against other packages); a question asked back and answered; a method the studio lacks is said to be
missing and nothing is run in its place. Run by run.sh (the site on 8766)."""
import os, sys, json, tempfile, warnings
import numpy as np, pandas as pd
from playwright.sync_api import sync_playwright
warnings.simplefilter("ignore"); H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H); A = os.path.join(H, "../../../docs/assets"); sys.path.insert(0, A)
from lib import BASE, make, check, res
import methods as M; exec(compile(open(os.path.join(A, "methods2.py")).read(), "methods2.py", "exec"), M.__dict__)
D = tempfile.mkdtemp(); g = np.random.default_rng(4); n = 400; age = g.integers(20, 80, n); tr = (g.random(n) < 1 / (1 + np.exp(-(age - 50) / 15))).astype(int); T, C = g.exponential(np.exp(3 - .02 * (age - 50) - .5 * tr)), g.exponential(30, n); q = g.normal(size=n)
W = pd.DataFrame(dict(charges=(20 + .3 * age + 2 * tr + g.normal(0, 3, n)).round(2), age=age, claims=g.poisson(np.exp(-1 + .03 * age)), smoker=np.where(g.random(n) < .3, "yes", "no"), region=g.choice(["north", "south", "east"], n), treated=tr, firm=[f"f{i % 30}" for i in range(n)], duration=np.minimum(T, C).round(2) + .01, died=(T <= C).astype(int), q1=np.clip(np.round(q + g.normal(0, .7, n) + 3), 1, 5), q2=np.clip(np.round(q + g.normal(0, .7, n) + 3), 1, 5), q3=np.clip(np.round(q + g.normal(0, .7, n) + 3), 1, 5), wt=g.uniform(.5, 2, n).round(2))); W.to_csv(f"{D}/clinic.csv", index=False)
k = np.arange(96); S = pd.DataFrame(dict(month=pd.date_range("2016-01-01", periods=96, freq="MS").strftime("%Y-%m-%d"), sales=(100 + .5 * k + 12 * np.sin(k * np.pi / 6) + g.normal(0, 2, 96)).round(2))); S.to_csv(f"{D}/shop.csv", index=False)
last = "(() => { const t = FileChat.S.log[FileChat.S.log.length - 1]; return t ? { how: t.how, a: t.a, result: t.result || null, record: t.record || null } : null })()"
def page(b, f):
    c, p, e = make(b, vp=(1440, 900), public=True, wait=True, lab=True, side=False); c.add_init_script("localStorage.setItem('studio-cloud-auto','off')"); p.goto(BASE); p.wait_for_function("typeof FileChat !== 'undefined'"); p.set_input_files("#file", f"{D}/{f}"); p.wait_for_function("f => T && T.name === f", arg=f); return c, p, e
def ask(p, x):
    a = p.locator("#fc-thread .msg.ai").count(); p.fill("#fc-q", x); p.click("#fc-go"); p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !FileChat.S.busy && document.querySelector('#fc-go').dataset.state === 'send'", arg=a, timeout=180000); return p.locator("#fc-thread .msg.ai").last.inner_text()
def flat(o): return [o] if isinstance(o, (int, float)) and not isinstance(o, bool) else [v for x in (o.values() if isinstance(o, dict) else o if isinstance(o, list) else []) for v in flat(x)]
def same(p, df, x, tol=2e-3, **spec):
    t = ask(p, x); r = p.evaluate(last); w = M.run(df, spec); a, b = flat((r["result"] or {}).get("est")), flat(w["est"])
    check(f"{spec['method']}: {x!r} gives the same as ordinary Python, and is marked as checked", len(a) == len(b) > 0 and all(abs(i - j) <= tol * max(1e-2, abs(j)) for i, j in zip(a, b)) and (r["record"] or {}).get("status") not in (None, "failed"), (a[:6], b[:6], (r["record"] or {}).get("status"), t[:300]))
with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, e1 = page(b, "clinic.csv")
    same(p, W, "Poisson regression of claims on age", method="count", y="claims", xs=["age"]); same(p, W, "Cox regression of duration and died on age and treated", method="cox", time="duration", event="died", xs=["age", "treated"]); same(p, W, "Kaplan-Meier curve of duration and died by treated", method="km", time="duration", event="died", by="treated")
    same(p, W, "two-way anova of charges by region and smoker", method="anova", y="charges", factors=["region", "smoker"]); same(p, W, "mixed model of charges on age with random intercept for firm", method="mixed", y="charges", xs=["age"], group="firm"); same(p, W, "Cronbach's alpha of q1, q2 and q3", method="alpha", cols=["q1", "q2", "q3"]); same(p, W, "doubly robust effect of treated on charges adjusting for age", method="weighting", kind="dr", y="charges", treat="treated", controls=["age"])
    same(p, W, "gradient boosting to predict charges from age and treated", tol=.05, method="cv", model="boost", y="charges", xs=["age", "treated"])
    a = ask(p, "weighted regression of charges on age"); check("a missing piece is asked for", "weights" in a and p.evaluate(last)["how"] == "none", a[:200]); ask(p, "wt"); r = p.evaluate(last); check("and the answer completes it", r["result"] and r["result"]["spec"]["weights"] == "wt" and "Weighted regression" in r["a"], str(r)[:300])
    k0 = p.evaluate("FileChat.S.log.filter(t => t.result || t.model).length"); a = ask(p, "tobit regression of charges on age"); check("a method the studio lacks is said to be missing; nothing else is run", "not built into" in a and p.evaluate("FileChat.S.log.filter(t => t.result || t.model).length") == k0, a[:300])
    a = ask(p, "give me the python code for that"); check("the code of the last method can be had", "smf.wls" in a or "wls(" in a, a[:300]); c.close()
    c, p, e2 = page(b, "shop.csv"); s = S.assign(month=pd.to_datetime(S.month))
    same(p, s, "exponential smoothing forecast of sales for the next 6 months", tol=.03, method="arima", kind="ets", y="sales", time="month", h=6, unit="month"); same(p, s, "seasonal decomposition of sales", method="seasons", y="sales", time="month"); same(p, s, "is sales stationary?", method="stationary", y="sales", time="month")
    p.wait_for_timeout(800); check("its charts are drawn", p.locator("#fc-thread figure.viz .fig svg").count() >= 4, p.locator("#fc-thread figure.viz .fig svg").count()); check("no page errors", not e1 and not e2, (e1 + e2)[:3]); c.close(); b.close()
print(f"{sum(res)} of {len(res)} passed"); raise SystemExit(0 if all(res) else 1)
