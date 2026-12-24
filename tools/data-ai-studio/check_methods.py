"""docs/assets/methods.py against other packages, and against data whose true answer is known. Needs numpy, pandas, scipy,
statsmodels, scikit-learn and (for instrumental variables) linearmodels. The code each result hands over is run too."""
import contextlib, io, json, os, re, sys
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../../docs/assets"))
import methods as M
ok = bad = 0
def check(name, cond, got=None):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print("FAIL", name, "|", got)
near = lambda a, b, t=1e-6: a is not None and b is not None and abs(a - b) <= t * max(1, abs(a), abs(b))
def replay(r, df):
    out = io.StringIO()
    with contextlib.redirect_stdout(out): exec(r["code"], {"df": df.copy()})
    return [float(x) for x in re.findall(r"-?\d+\.?\d*(?:e-?\d+)?", out.getvalue())]
def run(df, **s):
    r = M.run(df, s); json.loads(M.run_json(df, s)); return r
passed = lambda r: all(c["ok"] is not False for c in r["checks"])
rng = np.random.default_rng(3); n = 3000
# instrumental variables: the true effect is 2, ordinary least squares is biased upwards
u, z, w = rng.normal(size=n), rng.normal(size=n), rng.normal(size=n); z2 = rng.normal(size=n)
x = .8 * z + .5 * z2 + .4 * w + u + rng.normal(size=n); y = 1 + 2 * x + .7 * w + 1.5 * u + rng.normal(size=n)
A = pd.DataFrame(dict(y=y, x=x, z=z, z2=z2, w=w, cl=np.repeat(np.arange(n // 10), 10), city=rng.choice(["a", "b", "c"], n))); A.loc[:4, "w"] = np.nan
from linearmodels.iv import IV2SLS
B = A.dropna().assign(const=1.0)
for inst in (["z"], ["z", "z2"]):
    r = run(A, method="iv", y="y", x="x", z=inst, controls=["w"]); L = IV2SLS(B.y, B[["const", "w"]], B[["x"]], B[inst]).fit(cov_type="robust", debiased=True)
    check(f"iv {inst}: estimate and error match linearmodels", near(r["main"]["b"], L.params["x"]) and near(r["main"]["se"], L.std_errors["x"]) and near(r["main"]["p"], L.pvalues["x"]), (r["main"], L.params["x"], L.std_errors["x"]))
    check(f"iv {inst}: near the truth, 5 rows left out, checks pass", abs(r["main"]["b"] - 2) < .15 and r["dropped"] == 5 and passed(r) and abs(r["est"]["ols"] - 2) > .3, r["checks"])
    v = replay(r, A); check(f"iv {inst}: its code gives the same", near(v[0], r["main"]["b"]) and near(v[1], r["main"]["se"]), v)
L1 = L.sargan; check("iv: Sargan matches", near(float(re.search(r"Sargan test (\d[\d.]*)", r["checks"][-1]["detail"]).group(1)), L1.stat, 1e-2), (r["checks"][-1], L1.stat))
r = run(A, method="iv", y="y", x="x", z=["z"], controls=["w"], cluster="cl"); L = IV2SLS(B.y, B[["const", "w"]], B[["x"]], B[["z"]]).fit(cov_type="clustered", clusters=B.cl, debiased=True); check("iv: clustered error matches", near(r["main"]["se"], L.std_errors["x"], 2e-3), (r["main"]["se"], L.std_errors["x"]))
A["weak"] = rng.normal(size=n); r = run(A, method="iv", y="y", x="x", z=["weak"]); check("iv: a weak instrument is called weak", r["ok"] and r["checks"][1]["ok"] is False and "weak" in " ".join(r["care"]), r.get("care"))
A["bad"] = 1.0 * A.z + .9 * u; r = run(A, method="iv", y="y", x="x", z=["z", "bad"], controls=["w"]); check("iv: disagreeing instruments are caught", r["checks"][-1]["ok"] is False, r["checks"][-1])
check("iv: a category as outcome is refused in words", "categories" in run(A, method="iv", y="city", x="x", z=["z"])["ask"])
# difference-in-differences: the true effect is 3
import statsmodels.formula.api as smf
U, Tm = 120, 8; P = pd.DataFrame([(i, t) for i in range(U) for t in range(2010, 2010 + Tm)], columns=["firm", "year"]); P["treated"] = np.where(P.firm < 55, "yes", "no")
fe = rng.normal(size=U) * 2; P["sales"] = 10 + fe[P.firm] + .5 * (P.year - 2010) + 3 * ((P.treated == "yes") & (P.year >= 2014)) + rng.normal(size=len(P)); P["size"] = rng.normal(size=len(P)); P["after"] = (P.year >= 2014).astype(int)
Q = P.assign(D=(P.treated == "yes").astype(int)); Q["DP"] = Q.D * Q.after
for c in ([], ["size"]):
    r = run(P, method="did", y="sales", treat="treated", time="year", start=2014, unit="firm", controls=c); f = smf.ols("sales ~ D + after + DP" + "".join(" + " + v for v in c), Q).fit(cov_type="cluster", cov_kwds={"groups": Q.firm}, use_t=True)
    check(f"did {c}: matches statsmodels", near(r["main"]["b"], f.params["DP"]) and near(r["main"]["se"], f.bse["DP"]) and near(r["main"]["p"], f.pvalues["DP"], 1e-5), (r["main"], f.params["DP"], f.bse["DP"]))
    check(f"did {c}: near the truth, same path before", abs(r["main"]["b"] - 3) < .4 and passed(r) and r["est"]["pretrend_p"] > .05, r["checks"]); v = replay(r, P); check(f"did {c}: its code gives the same", near(v[0], r["main"]["b"]) and near(v[1], r["main"]["se"]), v)
r2 = run(P, method="did", y="sales", treat="treated", post="after", unit="firm"); check("did: before/after column gives the same", near(r2["main"]["b"], run(P, method="did", y="sales", treat="treated", time="year", start=2014, unit="firm")["main"]["b"])); v = replay(r2, P); check("did: and its code", near(v[0], r2["main"]["b"]), v)
D2 = P.assign(sales=P.sales + 1.0 * (P.year - 2010) * (P.treated == "yes")); r = run(D2, method="did", y="sales", treat="treated", time="year", start=2014, unit="firm"); check("did: groups drifting apart before are caught", r["checks"][1]["ok"] is False and "should not be read" in " ".join(r["care"]), r["checks"])
P["date"] = pd.to_datetime(P.year.astype(str) + "-06-01"); r = run(P, method="did", y="sales", treat="treated", time="date", start="2014-01-01", unit="firm"); check("did: dates work", r["ok"] and near(r["main"]["b"], r2["main"]["b"]), r); v = replay(r, P); check("did: and its code with dates", near(v[0], r2["main"]["b"]), v)
check("did: three groups are refused", "exactly two" in run(P.assign(treated=P.firm % 3), method="did", y="sales", treat="treated", post="after")["ask"]); check("did: unclear group is asked", "Which value" in run(P.assign(treated=np.where(P.firm < 50, "Ohio", "Iowa")), method="did", y="sales", treat="treated", post="after")["ask"])
# matching: the true effect is 2, the plain gap is larger
a, s = rng.normal(40, 10, 2500), rng.normal(size=2500); pr = 1 / (1 + np.exp(-(-.7 + .05 * (a - 40) + .6 * s))); t = rng.random(2500) < pr
C = pd.DataFrame(dict(age=a, skill=s, prog=t.astype(int), pay=20 + .3 * a + 2 * s + 2 * t + rng.normal(0, 2, 2500), sex=rng.choice(["f", "m"], 2500)))
r = run(C, method="match", y="pay", treat="prog", controls=["age", "skill", "sex"]); v = replay(r, C)
check("match: near the truth, where the plain gap is not", abs(r["main"]["b"] - 2) < .5 and r["est"]["raw"] > 3, (r["main"], r["est"])); check("match: its code gives the same", near(v[0], r["main"]["b"]) and v[1] == r["est"]["pairs"], (v, r["est"])); check("match: groups alike, checks pass", passed(r), r["checks"])
cover = []; 
for i in range(60):
    g = np.random.default_rng(100 + i); a, s = g.normal(size=500), g.normal(size=500); t = g.random(500) < 1 / (1 + np.exp(.6 - .5 * a - .4 * s)); q = run(pd.DataFrame(dict(a=a, s=s, t=t.astype(int), y=a + s + 1.0 * t + g.normal(size=500))), method="match", y="y", treat="t", controls=["a", "s"]); cover.append(q["main"]["lo"] <= 1 <= q["main"]["hi"])
check("match: its 95% interval holds the truth about 95% of the time (60 samples)", np.mean(cover) >= .85, np.mean(cover)); print(f"     matching interval held the truth in {np.mean(cover) * 100:.0f}% of 60 samples")
check("match: no columns to match on is asked", "Which columns" in run(C, method="match", y="pay", treat="prog", controls=[])["ask"])
# bootstrap
from scipy import stats
for spec in (dict(y="pay"), dict(y="pay", stat="median"), dict(y="pay", by="sex"), dict(y="pay", stat="corr", by="age")):
    r = run(C, method="bootstrap", **spec); sp = {"mean": lambda x: stats.bootstrap((x,), np.mean, method="percentile", rng=1)}; v = replay(r, C); w_ = r["main"]["hi"] - r["main"]["lo"]
    check(f"bootstrap {spec}: checks pass and its code agrees", passed(r) and abs(v[1] - r["main"]["lo"]) < .1 * w_ and abs(v[2] - r["main"]["hi"]) < .1 * w_, (r["main"], v))
q = stats.bootstrap((C.pay.to_numpy(),), np.mean, method="percentile", rng=1).confidence_interval; r = run(C, method="bootstrap", y="pay"); check("bootstrap: scipy gives nearly the same interval", abs(q.low - r["main"]["lo"]) < .03 and abs(q.high - r["main"]["hi"]) < .03, (q, r["main"]))
# groups and components
cen = np.array([[0, 0, 0], [6, 6, 0], [0, 6, 6]]); K = pd.DataFrame(np.vstack([c + rng.normal(size=(200, 3)) for c in cen]), columns=list("abc")); r = run(K, method="kmeans", cols=list("abc")); check("kmeans: finds the three planted groups of 200", r["est"]["k"] == 3 and all(abs(q[1] - 200) <= 6 for q in r["tables"][0]["rows"]) and passed(r), r["tables"][0]["rows"]); v = replay(r, K); check("kmeans: its code gives the same total distance", near(v[0], r["est"]["inertia"]), v[:1])
r = run(pd.DataFrame(rng.normal(size=(400, 3)), columns=list("abc")), method="kmeans", cols=list("abc")); check("kmeans: no real groups are said to overlap", "overlap" in " ".join(r["care"]), r["care"])
from sklearn.decomposition import PCA; r = run(C, method="pca", cols=["age", "skill", "pay"]); Zc = C[["age", "skill", "pay"]]; e = PCA().fit((Zc - Zc.mean()) / Zc.std()).explained_variance_ratio_; check("pca: shares match scikit-learn", np.allclose(r["est"]["shares"], e) and passed(r), (r["est"], e)); v = replay(r, C); check("pca: its code gives the same", near(v[0], e[0]), v)
# prediction
C["high"] = np.where(C.pay > C.pay.median(), "yes", "no"); C["copy"] = C["high"].map({"yes": "Y", "no": "N"})
for m in ("linear", "lasso", "ridge", "elastic", "forest"):
    r = run(C, method="cv", y="pay", xs=["age", "skill", "prog", "sex"], model=m); v = replay(r, C); check(f"cv {m}: honest score, checks pass, its code gives the same", r["ok"] and passed(r) and .7 < r["est"]["score"] < .95 and near(v[-1], r["est"]["score"], 5e-3), (r.get("est"), v, r.get("checks")))
for m in ("linear", "forest", "lasso"):
    r = run(C, method="cv", y="high", xs=["age", "skill", "sex", "copy"], model=m); v = replay(r, C); check(f"cv {m} for a class: the give-away column is left out, its code gives the same", r["ok"] and "copy was left out" in " ".join(r["care"]) and .75 < r["est"]["score"] < .99 and near(v[-1], r["est"]["score"], 5e-3), (r.get("est"), v, r.get("ask"))); check(f"cv {m}: ROC, precision-recall, confusion matrix", [q["title"] for q in r["charts"]][:3] == ["ROC curve", "Precision and recall", "Confusion matrix"], [q["title"] for q in r["charts"]])
r = run(C.assign(noise=rng.random(len(C)), coin=rng.integers(0, 2, len(C))), method="cv", y="coin", xs=["noise", "age"]); check("cv: nothing to predict is said to be guessing", "hardly better than guessing" in " ".join(r["lines"]) and abs(r["est"]["score"] - .5) < .06, (r["est"], r["lines"]))
r = run(P, method="cv", y="sales", xs=["size", "after"], group="firm"); check("cv: by group", r["ok"] and "every firm" in " ".join(r["lines"]), r.get("ask")); r = run(P, method="cv", y="sales", xs=["size", "after"], time="year"); check("cv: over time", r["ok"] and "later rows from earlier" in " ".join(r["lines"]), r.get("ask"))
# missing values, robustness, diagnostics, violin
G = C.copy(); G.loc[(G.sex == "f") & (rng.random(len(G)) < .3), "pay"] = np.nan; r = run(G, method="missing"); check("missing: the planted pattern is found", "not random" in r["lines"][1] and "sex = f" in r["lines"][1] and r["est"]["total"] == int(G.isna().sum().sum()) and passed(r), r["lines"]); H = C[["age", "pay"]].copy(); H.loc[rng.choice(len(H), 200, False), "pay"] = np.nan; check("missing: random gaps are not called a pattern", "No link" in run(H, method="missing")["lines"][1])
import statsmodels.api as sm; from statsmodels.stats.diagnostic import het_breuschpagan; from statsmodels.stats.outliers_influence import variance_inflation_factor
r = run(C, method="robust", y="pay", xs=["age", "skill", "sex"], focus="age"); X = sm.add_constant(pd.get_dummies(C[["age", "skill", "sex"]], drop_first=True, dtype=float)); f = sm.OLS(C.pay, X).fit(); T = {q[0]: q for q in r["tables"][0]["rows"]}; hc = f.get_robustcov_results("HC1")
check("robust: base, robust and median match statsmodels", near(T["As asked"][1], f.params["age"]) and near(T["As asked"][2], f.bse["age"]) and near(T["Robust standard errors"][2], hc.bse[1]) and near(T["Median of pay instead of the average"][1], sm.QuantReg(C.pay, X).fit(q=.5).params["age"], 1e-3), T); check("robust: a solid result holds up", r["est"]["holds"] and passed(r), r["lines"]); v = replay(r, C); check("robust: its code gives the same", near(v[0], f.params["age"]), v)
r = run(C, method="diagnose", y="pay", xs=["age", "skill", "sex"]); bp = het_breuschpagan(f.resid, X); jb = sm.stats.jarque_bera(f.resid); check("diagnose: tests match statsmodels", near(r["est"]["bp"], bp[0]) and near(r["est"]["jb"], jb[0]) and near(r["est"]["max_cook"], f.get_influence().cooks_distance[0].max()) and near(r["tables"][1]["rows"][0][1], variance_inflation_factor(X.to_numpy(), 1)), (r["est"], bp[0], jb[0])); check("diagnose: nothing wrong with a clean model, a curve is seen", "reasonable" in r["lines"][0] and "curved" in run(C.assign(pay=C.age ** 2), method="diagnose", y="pay", xs=["age"])["lines"][0])
r = run(C, method="violin", y="pay", by="sex"); check("violin: medians match", near(r["est"]["medians"]["f"], C[C.sex == "f"].pay.median()) and passed(r))
check("same column twice is refused in words", "same information" in run(C.assign(age2=C.age * 2), method="diagnose", y="pay", xs=["age", "age2"]).get("ask", ""))
check("a column that is not there is refused", "no column called" in run(C, method="violin", y="nope")["ask"])
print(f"{ok} right, {bad} wrong"); sys.exit(1 if bad else 0)
