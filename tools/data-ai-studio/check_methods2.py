"""docs/assets/methods2.py against other packages (lifelines, statsmodels formulas, scikit-learn, SciPy, NumPy), and against data whose
true answer is known. The code each result hands over is run too. Needs what check_methods.py needs, and lifelines."""
import contextlib, io, json, os, re, sys, warnings
import numpy as np, pandas as pd
warnings.simplefilter("ignore")
A_ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../docs/assets"); sys.path.insert(0, A_)
import methods as M
exec(compile(open(os.path.join(A_, "methods2.py")).read(), "methods2.py", "exec"), M.__dict__)
import statsmodels.api as sm, statsmodels.formula.api as smf
from scipy import stats
from lifelines import CoxPHFitter, KaplanMeierFitter
from lifelines.statistics import multivariate_logrank_test
ok = bad = 0
def check(name, cond, got=None):
    global ok, bad
    if cond: ok += 1
    else: bad += 1; print("FAIL", name, "|", str(got)[:600])
near = lambda a, b, t=1e-5: a is not None and b is not None and bool(np.all(np.abs(np.asarray(a, float) - np.asarray(b, float)) <= t * np.maximum(1e-3, np.abs(np.asarray(b, float)))))
def run(df, **s):
    r = M.run(df, s)
    if not r["ok"]: return r
    json.loads(M.run_json(df, s))
    c = [x for x in r["checks"] if re.search("second way|other random draws", x["name"])]
    check(f"{s}: a second calculation ran and agreed", c and all(x["ok"] for x in c), r["checks"])
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out): exec(r["code"], {"df": df.copy()})
        r["replay"] = [float(x) for x in re.findall(r"(?<![\w.])-?\d+\.?\d*(?:e[-+]?\d+)?", out.getvalue())]
    except Exception as e: check(f"{s}: its code runs", False, (e, r["code"])); r["replay"] = []
    return r
has = lambda r, v, t=2e-3: any(abs(x - v) <= t * max(1e-3, abs(v)) for x in r["replay"])
g = np.random.default_rng(11); n = 800; firm = g.integers(0, 40, n); u = g.normal(0, 3, 40)
age, bmi, w = g.integers(20, 80, n).astype(float), g.normal(27, 4, n).round(1), g.uniform(.5, 2, n); sm_ = np.where(g.random(n) < .3, "yes", "no"); reg = g.choice(["north", "south", "east"], n)
tr = (g.random(n) < 1 / (1 + np.exp(-(age - 50) / 15))).astype(int); y = 20 + .3 * age + .4 * bmi + 6 * (sm_ == "yes") + 2 * tr + u[firm] + g.normal(0, 3, n)
T0, Cn = g.exponential(np.exp(3 - .03 * (age - 50) - .6 * tr)), g.exponential(40, n); lat = g.normal(size=n)
D = pd.DataFrame(dict(y=y, age=age, bmi=bmi, smoker=sm_, region=reg, treated=tr, firm=[f"f{i}" for i in firm], w=w, claims=g.poisson(np.exp(-1 + .03 * age)), over=g.negative_binomial(2, 2 / (2 + np.exp(-1 + .03 * age))), time=np.ceil(np.minimum(T0, Cn) * 2) / 2, died=(T0 <= Cn).astype(int), q1=np.clip(np.round(lat + g.normal(0, .7, n) + 3), 1, 5), q2=np.clip(np.round(lat + g.normal(0, .7, n) + 3), 1, 5), q3=np.clip(np.round(lat + g.normal(0, .7, n) + 3), 1, 5), q4=np.clip(np.round(lat + g.normal(0, .9, n) + 3), 1, 5)))
D.loc[:3, "bmi"] = np.nan; K = D.dropna()
est = lambda r, m, names: all(near(r["est"]["b"][a], m.params[b], 2e-4) and near(r["est"]["se"][a], m.bse[b], 3e-3) for a, b in names.items())
nm = {"Constant": "Intercept", "age": "age", "bmi": "bmi", "smoker=yes": "smoker[T.yes]"}
f = "age + bmi + smoker"; xs = ["age", "bmi", "smoker"]
r = run(D, method="count", y="claims", xs=xs); m = smf.glm("claims ~ " + f, K, family=sm.families.Poisson()).fit(); check("poisson", est(r, m, nm) and r["dropped"] == 4 and has(r, m.params["age"]), (r["est"], m.params)); check("poisson: no false alarm", r["est"]["disp"] < 1.3)
r = run(D, method="count", y="over", xs=["age"]); check("poisson: too much spread is said", "narrow" in " ".join(r["care"]))
r = run(D, method="count", y="over", xs=["age"], kind="negbin"); m = smf.negativebinomial("over ~ age", D).fit(disp=0); check("negative binomial", near(r["est"]["b"]["age"], m.params["age"], 1e-3) and near(r["est"]["alpha"], m.params["alpha"], 1e-2), r["est"]); check("negative binomial: near the truth", abs(r["est"]["b"]["age"] - .03) < .01 and abs(r["est"]["alpha"] - .5) < .2)
check("counts only", "not a count" in M.run(D, dict(method="count", y="y", xs=["age"]))["ask"])
for q in (.5, .9): r = run(D, method="quantile", y="y", xs=xs, q=q); m = smf.quantreg("y ~ " + f, K).fit(q=q); check(f"quantile {q}", near(r["est"]["b"]["age"], m.params["age"], 5e-3) and has(r, m.params["age"], 5e-3), r["est"])
r = run(D, method="huber", y="y", xs=xs); m = smf.rlm("y ~ " + f, K).fit(); check("huber", near(r["est"]["b"]["age"], m.params["age"], 1e-3) and near(r["est"]["se"]["age"], m.bse["age"], 1e-3)); Z = D.copy(); Z.loc[10:40, "y"] = 4000; r2 = run(Z, method="huber", y="y", xs=xs); check("huber: hardly moved by wild outcomes", abs(r2["est"]["b"]["age"] - r["est"]["b"]["age"]) < .1, r2["est"])
r = run(D, method="wls", y="y", xs=xs, weights="w"); m = smf.wls("y ~ " + f, K, weights=K.w).fit(cov_type="HC1", use_t=True); check("weighted regression", est(r, m, nm) and has(r, m.params["age"]))
r = run(D, method="terms", y="y", xs=["age"], squares=["age"]); m = smf.ols("y ~ age + I(age**2)", D).fit(cov_type="HC1", use_t=True); check("squared term", near(r["est"]["b"]["age²"], m.params["I(age ** 2)"], 1e-4) and near(r["est"]["se"]["age²"], m.bse["I(age ** 2)"], 1e-4))
r = run(D, method="terms", y="y", xs=["age", "smoker"], pairs=[["age", "smoker"]]); m = smf.ols("y ~ age * smoker", D).fit(cov_type="HC1", use_t=True); check("interaction", near(r["est"]["b"]["age × smoker=yes"], m.params["age:smoker[T.yes]"], 1e-4) and near(r["est"]["se"]["age × smoker=yes"], m.bse["age:smoker[T.yes]"], 1e-4), r["est"])
r = run(D, method="mixed", y="y", xs=xs, group="firm"); m = smf.mixedlm("y ~ " + f, K, groups=K.firm).fit(); check("mixed model", near(r["est"]["b"]["age"], m.params["age"], 1e-3) and near(r["est"]["se"]["age"], m.bse["age"], 5e-3) and near(r["est"]["su2"], float(m.cov_re.iloc[0, 0]), 1e-2) and near(r["est"]["s2"], m.scale, 1e-3), (r["est"], m.cov_re, m.scale))
for kind, F in (("logit", smf.logit), ("probit", smf.probit)): r = run(D, method="margins", y="died", xs=xs, kind=kind); m = F("died ~ " + f, K).fit(disp=0).get_margeff(dummy=True); check(f"marginal effects {kind}", near(sorted(r["est"]["b"].values()), sorted(m.margeff), 1e-3) and near(sorted(r["est"]["se"].values()), sorted(m.margeff_se), 1e-2), (r["est"], m.margeff, m.margeff_se))
r = run(D, method="multi", y="q1", xs=["age", "q2"], kind="ordered"); from statsmodels.miscmodels.ordinal_model import OrderedModel; m = OrderedModel(D.q1.astype(int), D[["age", "q2"]], distr="logit").fit(method="bfgs", disp=0, maxiter=2000); check("ordered logit", near(r["est"]["b"]["q2"], m.params["q2"], 2e-2) and near(r["est"]["se"]["q2"], m.bse["q2"], 3e-2), (r["est"], m.params))
check("ordered logit: an unknown order is asked", "order" in M.run(D, dict(method="multi", y="region", xs=["age"], kind="ordered"))["ask"])
r = run(D, method="multi", y="region", xs=["age", "smoker"], kind="multinomial"); m = sm.MNLogit(pd.Categorical(D.region).codes, sm.add_constant(pd.get_dummies(D[["age", "smoker"]], drop_first=True, dtype=float))).fit(disp=0); check("multinomial logit", near(r["est"]["b"]["south: age"], m.params.loc["age", 1], 1e-3) and near(r["est"]["se"]["south: age"], m.bse.loc["age", 1], 1e-3), (r["est"], m.params))
from statsmodels.stats.anova import anova_lm
r = run(D, method="anova", y="y", factors=["region", "smoker"]); a = anova_lm(smf.ols("y ~ C(region)*C(smoker)", D).fit(), typ=2); check("two-way anova", near(r["est"]["F"]["smoker"], a.F["C(smoker)"]) and near(r["est"]["F"]["region × smoker"], a.F["C(region):C(smoker)"]))
r = run(D, method="anova", y="y", factors=["region"], controls=["age"]); a = anova_lm(smf.ols("y ~ age + C(region)", D).fit(), typ=2); check("ancova", near(r["est"]["F"]["region"], a.F["C(region)"]) and near(r["est"]["F"]["age"], a.F["age"]))
r = run(D, method="tables2", kind="fisher", a="smoker", b="died"); t = pd.crosstab(D.smoker, D.died).iloc[::-1, ::-1]; o, p = stats.fisher_exact(t); check("fisher", near(r["est"]["p"], p) and near(r["est"]["odds"], o) and has(r, p))
r = run(D, method="tables2", kind="prop", a="smoker", b="died"); from statsmodels.stats.proportion import proportions_ztest, confint_proportions_2indep; zz, p = proportions_ztest(t[1], t.sum(1)); lo, hi = confint_proportions_2indep(t[1].iloc[0], t.sum(1).iloc[0], t[1].iloc[1], t.sum(1).iloc[1], method="newcomb"); check("proportions", near(r["est"]["z"], zz) and near(r["est"]["p"], p) and near([r["est"]["lo"], r["est"]["hi"]], [lo, hi], 1e-3), (r["est"], zz, lo, hi))
r = run(D, method="paired", a="q1", b="q2"); t = stats.ttest_rel(D.q2, D.q1); check("paired t", near(r["est"]["t"], t.statistic) and near(r["est"]["p"], t.pvalue)); r = run(D, method="paired", a="q1", b="q2", kind="wilcoxon"); check("wilcoxon", near(r["est"]["pw"], stats.wilcoxon(D.q2 - D.q1, method="approx").pvalue))
r = run(D, method="ranks", y="y", by="smoker", kind="mannwhitney"); check("mann-whitney", near(r["est"]["p"], stats.mannwhitneyu(D.y[D.smoker == "no"], D.y[D.smoker == "yes"]).pvalue, 1e-3) and has(r, r["est"]["p"]))
r = run(D, method="ranks", y="q1", by="region", kind="kruskal"); check("kruskal-wallis", near(r["est"]["p"], stats.kruskal(*[v for _, v in D.groupby("region").q1]).pvalue))
r = run(D, method="ranks", y="q1", by="smoker", kind="permutation"); check("permutation", abs(r["est"]["p"] - stats.ttest_ind(D.q1[D.smoker == "no"], D.q1[D.smoker == "yes"]).pvalue) < .03, r["est"])
r = run(D, method="ranks", y="y", by="region", kind="tukey"); from statsmodels.stats.multicomp import pairwise_tukeyhsd; t = pairwise_tukeyhsd(D.y, D.region); check("tukey", np.allclose(list(r["est"]["p"].values()), t.pvalues, atol=2e-3), (r["est"], t.pvalues))
# a jump of 5 at 60 on a curved line
X = pd.DataFrame(dict(x=g.uniform(20, 100, 3000))); X["y"] = .002 * (X.x - 60) ** 2 + .1 * X.x + 5 * (X.x >= 60) + g.normal(0, 2, 3000); r = run(X, method="rd", y="y", x="x", cutoff=60); check("regression discontinuity: near the truth, its code agrees", abs(r["est"]["b"] - 5) < .8 and has(r, r["est"]["b"], 1e-4) and has(r, r["est"]["se"], 1e-3) and all(c["ok"] for c in r["checks"]), (r["est"], r["checks"], r["replay"]))
P = X[(X.x < 55) | (X.x >= 60)]; r = M.run(P, dict(method="rd", y="y", x="x", cutoff=60)); check("regression discontinuity: a pile-up is caught", r["ok"] and r["checks"][1]["ok"] is False, r.get("checks"))
# weighting: true effect 2, coverage of the interval
r = run(D, method="weighting", y="y", treat="treated", controls=["age", "bmi", "smoker"]); check("weighting: its code agrees", has(r, r["est"]["ipw"], 1e-6) and has(r, r["est"]["dr"], 1e-6) and r["est"]["ipw"] < r["tables"][0]["rows"][2][1], (r["est"], r["replay"]))
hit = [0, 0]; B = 200
for i in range(B):
    N = 500; c = g.normal(size=N); d = (g.random(N) < 1 / (1 + np.exp(-c))).astype(int); q = M.run(pd.DataFrame(dict(y=2 * d + 1.5 * c + g.normal(size=N), d=d, c=c)), dict(method="weighting", y="y", treat="d", controls=["c"]))["est"]
    hit[0] += abs(q["ipw"] - 2) < 1.96 * q["ipw_se"]; hit[1] += abs(q["dr"] - 2) < 1.96 * q["dr_se"]
check("weighting: the 95% intervals hold the truth about 95% of the time", all(.89 <= h / B <= .99 for h in hit), hit)
r = run(D, method="km", time="time", event="died", by="treated"); med = {str(k): KaplanMeierFitter().fit(v.time, v.died).median_survival_time_ for k, v in D.groupby("treated")}; lr = multivariate_logrank_test(D.time, D.treated, D.died); check("kaplan-meier and log-rank against lifelines", all(near(r["est"]["median"][k], v) for k, v in med.items()) and near(r["est"]["chi"], lr.test_statistic) and near(r["est"]["p"], lr.p_value, 1e-3), (r["est"], med, lr.test_statistic))
kf = KaplanMeierFitter().fit(D.time, D.died); c = M._km(D.time.to_numpy(), D.died.to_numpy()); ci = kf.confidence_interval_; check("kaplan-meier: the band matches lifelines", near([x[2] for x in c[1:20]], ci.iloc[:, 0].reindex([x[0] for x in c[1:20]]).to_numpy(), 1e-4), (c[1:4], ci.head()))
r = run(D, method="cox", time="time", event="died", xs=["age", "treated", "smoker"]); m = CoxPHFitter().fit(D[["time", "died", "age", "treated"]].assign(sy=(D.smoker == "yes").astype(int)), "time", "died"); check("cox against lifelines", near(r["est"]["b"]["age"], m.params_["age"], 1e-3) and near(r["est"]["se"]["treated"], m.standard_errors_["treated"], 1e-3) and abs(r["est"]["b"]["treated"] - .6) < .35 and has(r, m.params_["age"], 5e-3), (r["est"], m.params_))
C = ["q1", "q2", "q3", "q4"]; r = run(D, method="alpha", cols=C); k = D[C]; check("alpha", near(r["est"]["alpha"], 4 / 3 * (1 - k.var().sum() / k.sum(axis=1).var())) and has(r, r["est"]["alpha"])); r = run(D.assign(q4=6 - D.q4), method="alpha", cols=C); check("alpha: a reversed item is named", "q4" in r["care"][0], r["care"])
r = run(D, method="factor", cols=C); from statsmodels.multivariate.factor import Factor; m = Factor(D[C], n_factor=1, method="ml").fit(); check("factor analysis", near(list(r["est"]["communality"].values()), np.asarray(m.communality), 1e-3) and .7 < r["est"]["kmo"] < .9, (r["est"], m.communality))
W = pd.DataFrame({f"v{i}": .8 * (lat if i < 3 else age / 20) + g.normal(0, .5, n) for i in range(6)}); r = run(W, method="factor", cols=list(W)); m = Factor(W, n_factor=2, method="ml").fit(); check("two factors are found, and match", r["est"]["factors"] == 2 and near(list(r["est"]["communality"].values()), np.asarray(m.communality), 2e-3) and "v0" in r["lines"][1] + r["lines"][2], (r["est"], r["lines"]))
from sklearn.metrics import cohen_kappa_score; r = run(D, method="kappa", a="q1", b="q2"); check("kappa", near(r["est"]["kappa"], cohen_kappa_score(D.q1, D.q2))); from statsmodels.stats.inter_rater import cohens_kappa; check("kappa: its error", near(r["est"]["se"], cohens_kappa(pd.crosstab(D.q1, D.q2)).std_kappa, 1e-4), r["est"])
S = pd.DataFrame(dict(study=[f"S{i}" for i in range(12)], effect=g.normal(.3, .2, 12), se=g.uniform(.05, .2, 12))); r = run(S, method="meta", effect="effect", se="se", label="study"); w1 = 1 / S.se ** 2; check("meta-analysis", near(r["est"]["fixed"], (w1 * S.effect).sum() / w1.sum()) and has(r, r["est"]["random"], 1e-3) and len(r["charts"]) == 1, r["est"])
r = run(D, method="normal", y="y"); check("normality", near(r["est"]["p"], stats.shapiro(D.y).pvalue)); r = run(D, method="describe", y="y", weights="w", by="region"); check("weighted mean", near(r["est"]["mean"], np.average(D.y, weights=D.w))); from statsmodels.stats.weightstats import DescrStatsW; r = run(D, method="describe", y="y"); check("percentiles", near(r["est"]["p"]["90"], D.y.quantile(.9)))
r = run(D, method="partial", a="y", b="age", controls=["bmi", "smoker"]); e1, e2 = (smf.ols(f"{v} ~ bmi + smoker", K).fit().resid for v in ("y", "age")); check("partial correlation", near(r["est"]["r"], np.corrcoef(e1, e2)[0, 1]) and has(r, r["est"]["r"]))
r = run(D, method="power", effect=.5); check("power: 64 in each group for a medium effect", r["est"]["n"]["0.5"] == 64 and r["est"]["n"]["0.2"] == 394, r["est"]); r = run(D, method="power", n=64, effect=.5); check("power of a given size", abs(r["est"]["power"] - .8015) < 1e-3, r["est"])
G = pd.DataFrame(np.vstack([g.normal(c, .5, (60, 2)) for c in ((0, 0), (5, 5), (0, 6))]), columns=["a", "b"]); r = run(G, method="tree"); check("hierarchical clustering finds three", r["est"]["k"] == 3 and r["est"]["silhouette"] > .7, r["est"])
O = D[["age", "bmi"]].copy(); O.loc[100] = [400, 90]; r = run(O, method="odd", cols=["age", "bmi"]); check("the planted row is the most unusual", r["est"]["rows"][0] == 101, r["est"])
q = np.arange(144); L = pd.DataFrame(dict(month=pd.date_range("2012-01-01", periods=144, freq="MS"), sales=100 + .5 * q + 12 * np.sin(q * 2 * np.pi / 12) + g.normal(0, 2, 144), walk=np.cumsum(g.normal(size=144)), noise=g.normal(size=144)))
from statsmodels.tsa.stattools import adfuller, acf as ac
r = run(L, method="stationary", y="walk", time="month"); check("a random walk is not called stationary", near(r["est"]["p"], adfuller(L.walk)[1]) and "does not look" in r["lines"][0] or "unclear" in r["lines"][0], r["lines"]); r = run(L, method="stationary", y="noise", time="month"); check("noise is stationary", "looks stationary" in r["lines"][0], r["lines"])
r = run(L, method="acf", y="sales", time="month"); check("autocorrelation", near(r["est"]["r1"], ac(L.sales, fft=False)[1])); from statsmodels.stats.diagnostic import acorr_ljungbox; check("ljung-box", near(r["est"]["Q"], acorr_ljungbox(L.sales, lags=[10]).lb_stat.iloc[0], 1e-6))
r = run(L.sample(frac=1, random_state=1), method="seasons", y="sales", time="month"); check("season: the peak month is right, whatever the order of the rows", "April" in r["lines"][1] and r["est"]["season"] > .9 and abs(max(r["est"]["avg"]) - 12) < 2, (r["lines"], r["est"]))
F = 100 + .5 * np.arange(144, 156) + 12 * np.sin(np.arange(144, 156) * 2 * np.pi / 12)
for kind in ("arima", "ets"): r = run(L, method="arima", y="sales", time="month", h=12, kind=kind); e = r["est"]; check(f"{kind}: forecasts near the truth and better than repeating last year", np.mean(np.abs(np.array(e["f"]) - F)) < 3 and e["mae"] < e["naive"] and np.mean((np.array(e["lo"]) < F) & (F < np.array(e["hi"]))) > .7 and r["tables"][0]["rows"][0][0] == "2024-01-01", (e, F)); check(f"{kind}: its code gives the same", has(r, e["f"][0], 1e-3), (r["replay"][:4], e["f"][:2]))
check("a missing column is refused in words", "no column called" in M.run(D, dict(method="km", time="nope", event="died"))["ask"]); check("the same information twice is refused", "same information" in M.run(D.assign(a2=D.age * 2), dict(method="cox", time="time", event="died", xs=["age", "a2"]))["ask"])
print(f"{ok} right, {bad} wrong"); sys.exit(1 if bad else 0)
