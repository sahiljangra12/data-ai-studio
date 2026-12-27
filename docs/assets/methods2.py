# Data AI Studio: more methods, run in the same module as methods.py (its helpers are used here) and checked the same way by
# tools/data-ai-studio/check_methods2.py. Every function returns the whole result as data, with its main figures worked out a second way.


def _z(name, b, se):
    from scipy import stats
    b, se = float(b), float(se)
    return {"name": name, "b": b, "se": se, "t": b / se if se > 0 else float("nan"), "p": float(2 * stats.norm.sf(abs(b / se))) if se > 0 else float("nan"), "lo": b - 1.959963984540054 * se, "hi": b + 1.959963984540054 * se}


ZCOLS = ["Variable", "Estimate", "Std. error", "z", "p-value", "95% CI low", "95% CI high"]


def _num(d, *cs):
    for c in cs:
        if c in d.columns and not _isnum(d[c]):
            raise Ask(f"{c} holds categories, and this method needs numbers there.")


def _y01(s, what="event"):
    if s.nunique() == 2:
        return _binary(s, None, what)
    raise Ask(f"{s.name} needs exactly two values, such as yes and no, or 1 and 0.")


def _setup(d, s, least=20, extra=()):
    y, xs = s["y"], [x for x in s["xs"] if x != s["y"]]
    k, lost = _need(d, [y, *xs, *extra], least)
    X = _dummies(k, xs)
    if X.shape[1] and np.linalg.matrix_rank(np.column_stack([np.ones(len(k)), X])) < X.shape[1] + 1:
        raise Ask("Two of these columns carry the same information, so the model has no single answer. Leave one of them out.")
    return y, xs, k, lost, X


def _agree(ok, how, off="A second calculation gives different figures."):
    return _check("Estimates worked out a second way", ok, how if ok else off)


def _pyx(xs, d):
    return " + ".join(f"Q({json.dumps(x)})" for x in xs) or "1"


# ------------------------------------------------ counts, medians, outliers, weights
def count(d, s):
    import statsmodels.api as sm
    from scipy import optimize, special, stats
    y, xs, k, lost, X = _setup(d, s)
    _num(k, y)
    Y = k[y].to_numpy(float)
    if (Y < 0).any() or (np.abs(Y - np.round(Y)) > 1e-9).any():
        raise Ask(f"{y} is not a count (0, 1, 2 …), which a Poisson or negative binomial model needs. A linear regression may suit it.")
    A, names = np.column_stack([np.ones(len(k)), X.to_numpy(float)]), ["Constant", *X.columns]
    po = sm.Poisson(Y, A).fit(disp=0, maxiter=200)
    disp = float((((Y - po.predict()) ** 2) / po.predict()).sum() / (len(Y) - A.shape[1]))
    nb = s.get("kind") == "negbin"
    if nb:
        m = sm.NegativeBinomial(Y, A).fit(disp=0, maxiter=500, start_params=np.r_[po.params, max(.05, disp - 1)])
        b, se, alpha = m.params[:-1], m.bse[:-1], float(m.params[-1])

        def nll(t):
            mu, r = np.exp(A @ t[:-1]), np.exp(-t[-1])
            return -np.sum(special.gammaln(Y + r) - special.gammaln(r) - special.gammaln(Y + 1) + r * np.log(r / (r + mu)) + Y * np.log(mu / (r + mu)))
        q = optimize.minimize(nll, np.r_[po.params, np.log(max(.05, disp - 1))], method="BFGS")
        b2 = q.x[:-1]
    else:
        m, b, se, alpha = po, po.params, po.bse, None
        b2 = np.r_[np.log(Y.mean() + 1e-9), np.zeros(X.shape[1])]
        sd = np.r_[1.0, np.maximum(1e-12, A[:, 1:].std(0))]
        B = A / sd
        b2 = b2 * sd
        for _ in range(100):                                                # iteratively reweighted least squares, written out
            mu = np.exp(np.clip(B @ b2, -30, 30))
            step = np.linalg.solve((B * mu[:, None]).T @ B, B.T @ (Y - mu))
            b2 = b2 + step
            if np.max(np.abs(step)) < 1e-12:
                break
        b2 = b2 / sd
    rows = [_z(nm, b[i], se[i]) for i, nm in enumerate(names)]
    ok = _same(b, b2, 2e-3 if nb else 1e-5)
    irr = lambda r: f"One more unit of **{r['name']}** goes with **{g(math.exp(r['b']))} times** the expected {y} (95% CI {g(math.exp(r['lo']))} to {g(math.exp(r['hi']))}; {pv(r['p'])}), the other columns held constant."
    care = []
    if not nb and disp > 1.5:
        care.append(f"{y} varies more than a Poisson model allows (dispersion {g(disp)}, where 1 is expected), so these intervals are too narrow. A negative binomial model fits such counts better.")
    zero = float((Y == 0).mean())
    if zero > .5:
        care.append(f"{zero:.0%} of the counts are zero. Check whether some rows could never have had a count.")
    checks = [_agree(ok, "The likelihood was maximised again by separate code; the coefficients agree."), _check("Spread of the counts", True if nb else disp <= 1.5, f"Dispersion {g(disp)}" + (f", allowed for by the negative binomial (alpha = {g(alpha)})." if nb else "; a Poisson model expects about 1."))]
    nm = "Negative binomial" if nb else "Poisson"
    return dict(title=f"{nm} regression of {y}", n=len(k), dropped=lost, lines=[irr(r) for r in rows[1:7]], care=care, checks=checks,
                tables=[dict(title="Coefficients (log scale) and rate ratios", columns=[*ZCOLS, "Rate ratio"], rows=[[*_cells(r), math.exp(r["b"])] for r in rows]), dict(title="Fit", columns=["Log-likelihood", "AIC", "Pseudo R²", "Dispersion"], rows=[[float(m.llf), float(m.aic), float(m.prsquared), disp]])],
                charts=[_forest(rows[1:], f"Effect on the log of expected {y}", "Lines are 95% confidence intervals.", "Coefficient")] if len(rows) > 1 else [], main=rows[1] if len(rows) > 1 else rows[0], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}, disp=disp, alpha=alpha),
                code=f"import statsmodels.formula.api as smf\nm = smf.{'negativebinomial' if nb else 'poisson'}({json.dumps(f'Q({json.dumps(y)}) ~ {_pyx(xs, d)}')}, df).fit(disp=0)\nprint(m.params, m.bse)")


def quantile(d, s):
    import statsmodels.api as sm
    y, xs, k, lost, X = _setup(d, s, 30)
    _num(k, y)
    q = float(s.get("q") or .5)
    if not .01 <= q <= .99:
        raise Ask("Choose a quantile between 0.01 and 0.99.")
    Y, A, names = k[y].to_numpy(float), np.column_stack([np.ones(len(k)), X.to_numpy(float)]), ["Constant", *X.columns]
    m = sm.QuantReg(Y, A).fit(q=q, max_iter=5000)
    loss = lambda b: float(np.sum(np.where(Y - A @ b >= 0, q, q - 1) * (Y - A @ b)))
    if len(Y) <= 4000:
        from scipy.optimize import linprog
        n, p = A.shape
        from scipy import sparse
        r = linprog(np.r_[np.zeros(p), np.full(n, q), np.full(n, 1 - q)], A_eq=sparse.hstack([sparse.csr_matrix(A), sparse.eye(n), -sparse.eye(n)]).tocsc(), b_eq=Y, bounds=[(None, None)] * p + [(0, None)] * (2 * n), method="highs")
        ok, how = loss(m.params) <= r.fun * (1 + 1e-4) + 1e-9, "The same problem was solved as a linear programme; no lower loss exists."
    else:
        below = float((Y < A @ m.params).mean())
        ok, how = abs(below - q) < .01, f"{below:.1%} of the rows lie below the fitted line, as a {q:.0%} line should have."
    rows = [_row(nm, m.params[i], m.bse[i], m.df_resid) for i, nm in enumerate(names)]
    b, se, dof, _, _ = _ols(Y, A)
    nm = "median" if q == .5 else f"{q:.0%} quantile"
    lines = [f"One more unit of **{r['name']}** goes with **{g(r['b'])}** in the {nm} of **{y}** (95% CI {g(r['lo'])} to {g(r['hi'])}; {pv(r['p'])}). The average changes by {g(b[i + 1])}." for i, r in enumerate(rows[1:7])]
    return dict(title=f"Regression of the {nm} of {y}", n=len(k), dropped=lost, lines=lines, care=[], checks=[_agree(ok, how)], tables=[dict(title="Coefficients", columns=COLS, rows=[_cells(r) for r in rows])], charts=[_forest(rows[1:], f"Effect on the {nm} of {y}", "Lines are 95% confidence intervals.", f"Change in {y}")], main=rows[1], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}),
                code=f"import statsmodels.formula.api as smf\nm = smf.quantreg({json.dumps(f'Q({json.dumps(y)}) ~ {_pyx(xs, d)}')}, df).fit(q={q})\nprint(m.params, m.bse)")


def huber(d, s):
    import statsmodels.api as sm
    y, xs, k, lost, X = _setup(d, s)
    _num(k, y)
    Y, A, names = k[y].to_numpy(float), np.column_stack([np.ones(len(k)), X.to_numpy(float)]), ["Constant", *X.columns]
    m = sm.RLM(Y, A, M=sm.robust.norms.HuberT()).fit(maxiter=500, tol=1e-10)
    b2 = np.linalg.lstsq(A, Y, rcond=None)[0]
    for _ in range(500):
        e = Y - A @ b2
        sc = np.median(np.abs(e)) / .6744897501960817
        w = np.minimum(1, 1.345 / np.maximum(1e-12, np.abs(e / sc)))
        new = np.linalg.lstsq(A * np.sqrt(w)[:, None], Y * np.sqrt(w), rcond=None)[0]
        done = np.max(np.abs(new - b2)) < 1e-12
        b2 = new
        if done:
            break
    rows = [_z(nm, m.params[i], m.bse[i]) for i, nm in enumerate(names)]
    b, *_ = _ols(Y, A)
    low = int((m.weights < .5).sum())
    lines = [f"One more unit of **{r['name']}** goes with **{g(r['b'])}** in **{y}** (95% CI {g(r['lo'])} to {g(r['hi'])}; {pv(r['p'])}). Ordinary least squares gives {g(b[i + 1])}." for i, r in enumerate(rows[1:7])]
    lines.append(f"{low:,} of {len(k):,} rows lie far from the line and count for less than half." if low else "No row lies so far from the line that it had to be counted for less than half.")
    return dict(title=f"Robust regression of {y} (Huber)", n=len(k), dropped=lost, lines=lines, care=["Extreme outcomes are weighted down here. Extreme predictor values are not."], checks=[_agree(_same(m.params, b2, 1e-4), "Reweighted least squares was run again by separate code; the coefficients agree.")], tables=[dict(title="Coefficients", columns=ZCOLS, rows=[_cells(r) for r in rows])], charts=[_forest(rows[1:], f"Effect on {y}", "Lines are 95% confidence intervals.", f"Change in {y}")], main=rows[1], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}),
                code=f"import statsmodels.formula.api as smf\nm = smf.rlm({json.dumps(f'Q({json.dumps(y)}) ~ {_pyx(xs, d)}')}, df.dropna(subset={json.dumps([y, *xs])})).fit()\nprint(m.params, m.bse)")


def wls(d, s):
    w = s["weights"]
    y, xs, k, lost, X = _setup(d, s, 20, [w])
    _num(k, y, w)
    W = k[w].to_numpy(float)
    if (W < 0).any() or W.sum() <= 0:
        raise Ask(f"{w} has negative values, so it can't be used as weights.")
    Y, A, names = k[y].to_numpy(float), np.column_stack([np.ones(len(k)), X.to_numpy(float)]), ["Constant", *X.columns]
    import statsmodels.api as sm
    m = sm.WLS(Y, A, weights=W).fit(cov_type="HC1", use_t=True)
    b2 = np.linalg.solve((A * W[:, None]).T @ A, (A * W[:, None]).T @ Y)
    rows = [_row(nm, m.params[i], m.bse[i], m.df_resid) for i, nm in enumerate(names)]
    b, *_ = _ols(Y, A)
    lines = [f"One more unit of **{r['name']}** goes with **{g(r['b'])}** in **{y}** (95% CI {g(r['lo'])} to {g(r['hi'])}; {pv(r['p'])}). Without weights it is {g(b[i + 1])}." for i, r in enumerate(rows[1:7])] + [f"R² = {g(float(m.rsquared))}. Standard errors allow for uneven spread (HC1)."]
    return dict(title=f"Weighted regression of {y}", n=len(k), dropped=lost, lines=lines, care=[f"{w} is used as given. If it is a survey weight, strata and clusters of the survey are not taken into account."], checks=[_agree(_same(m.params, b2, 1e-6), "The weighted normal equations were solved directly; the coefficients agree.")], tables=[dict(title="Coefficients", columns=COLS, rows=[_cells(r) for r in rows])], charts=[_forest(rows[1:], f"Effect on {y}", "Lines are 95% confidence intervals.", f"Change in {y}")], main=rows[1], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}),
                code=f"import statsmodels.formula.api as smf\nm = smf.wls({json.dumps(f'Q({json.dumps(y)}) ~ {_pyx(xs, d)}')}, df, weights=df[{json.dumps(w)}]).fit(cov_type='HC1', use_t=True)\nprint(m.params, m.bse)")


def terms(d, s):
    """Least squares with squares and products of columns."""
    sq, pairs = list(s.get("squares") or []), [list(p) for p in s.get("pairs") or []]
    y, xs, k, lost, X = _setup(d, dict(s, xs=list(dict.fromkeys([*s["xs"], *sq, *[c for p in pairs for c in p]]))))
    _num(k, y, *sq)
    cols = {c: X[c].to_numpy(float) for c in X.columns}
    for c in sq:
        cols[f"{c}²"] = k[c].to_numpy(float) ** 2
    parts = lambda c: [x for x in X.columns if x == c or x.startswith(c + "=")]
    for a, b in pairs:
        for i in parts(a):
            for j in parts(b):
                cols[f"{i} × {j}"] = X[i].to_numpy(float) * X[j].to_numpy(float)
    names, A = ["Constant", *cols], np.column_stack([np.ones(len(k)), *cols.values()])
    Y = k[y].to_numpy(float)
    b, se, dof, e, V = _ols(Y, A)
    rows = [_row(nm, b[i], se[i], dof) for i, nm in enumerate(names)]
    b2 = np.linalg.lstsq(A, Y, rcond=None)[0]
    r2 = 1 - float(e @ e) / float(((Y - Y.mean()) ** 2).sum())
    by = {r["name"]: r for r in rows}
    lines = [f"R² = {g(r2)}. Standard errors allow for uneven spread (HC1)."]
    charts = []
    for c in sq:
        a, q = by[c]["b"], by[f"{c}²"]
        turn = -a / (2 * q["b"]) if q["b"] else float("nan")
        lo, hi = float(k[c].min()), float(k[c].max())
        lines.append(f"The squared term of **{c}** is **{g(q['b'])}** ({pv(q['p'])}), so the relation {'is clearly curved' if q['p'] < .05 else 'shows no clear curve'}." + (f" The curve turns at {c} = {g(turn)}, {'inside' if lo < turn < hi else 'outside'} the range of the data." if math.isfinite(turn) and q["p"] < .05 else ""))
        grid = np.linspace(lo, hi, 60)
        mid = A.mean(0)
        P = np.tile(mid, (60, 1))
        P[:, names.index(c)], P[:, names.index(f"{c}²")] = grid, grid ** 2
        charts.append(dict(title=f"{y} along {c}", sub="Predicted from the model, other columns at their averages.", spec=dict(height=280, data=dict(values=[dict(x=float(u), y=float(v)) for u, v in zip(grid, P @ b)]), mark=dict(type="line", strokeWidth=2.5), encoding=dict(x=dict(field="x", type="quantitative", title=c, scale=dict(zero=False)), y=dict(field="y", type="quantitative", title=f"Predicted {y}", scale=dict(zero=False))))))
    for a, c in pairs:
        T = [r for r in rows if " × " in r["name"]]
        from scipy import stats
        ix = [names.index(r["name"]) for r in T if r["name"].split(" × ")[0] in parts(a) and r["name"].split(" × ")[1] in parts(c)]
        F = float(b[ix] @ np.linalg.solve(V[np.ix_(ix, ix)], b[ix]) / len(ix))
        p = float(stats.f.sf(F, len(ix), dof))
        lines.append(f"The effect of **{a}** {'differs' if p < .05 else 'does not clearly differ'} with **{c}** (test of the interaction: {pv(p)}" + (f"; the product term is {g(b[ix[0]])})." if len(ix) == 1 else ")."))
    return dict(title=f"Regression of {y} with {'a squared term' if sq and not pairs else 'an interaction' if pairs and not sq else 'squared and product terms'}", n=len(k), dropped=lost, lines=lines, care=["With a squared or product term, a column's own coefficient is its effect only where the other part of the term is zero. Read them together."], checks=[_agree(_same(b, b2, 1e-6), "A different solver gives the same coefficients.")], tables=[dict(title="Coefficients", columns=COLS, rows=[_cells(r) for r in rows])], charts=charts or [_forest(rows[1:], f"Effect on {y}", "Lines are 95% confidence intervals.", f"Change in {y}")], main=rows[-1], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}, r2=r2),
                code=f"import statsmodels.formula.api as smf\nm = smf.ols({json.dumps('Q(' + json.dumps(y) + ') ~ ' + ' + '.join([_pyx(xs, d), *[f'I(Q({json.dumps(c)})**2)' for c in sq], *[f'Q({json.dumps(a)}):Q({json.dumps(c)})' for a, c in pairs]]))}, df).fit(cov_type='HC1', use_t=True)\nprint(m.params, m.bse)")


def mixed(d, s):
    from scipy import optimize
    import statsmodels.api as sm
    gr = s["group"]
    y, xs, k, lost, X = _setup(d, s, 30, [gr])
    _num(k, y)
    Y, A, names = k[y].to_numpy(float), np.column_stack([np.ones(len(k)), X.to_numpy(float)]), ["Constant", *X.columns]
    u, inv, cnt = np.unique(k[gr].astype(str), return_inverse=True, return_counts=True)
    if len(u) < 5:
        raise Ask(f"{gr} has only {len(u)} groups. A random intercept needs at least five; use {gr} as an ordinary control instead.")
    n, p, G = len(Y), A.shape[1], len(u)

    def parts(lam):                                                         # generalised least squares for one ratio of variances
        th = 1 - 1 / np.sqrt(1 + lam * cnt)
        mean = lambda v: np.bincount(inv, v, G) / cnt
        Ys = Y - th[inv] * mean(Y)[inv]
        As = np.column_stack([A[:, j] - th[inv] * mean(A[:, j])[inv] for j in range(p)])
        XtX = As.T @ As
        b = np.linalg.solve(XtX, As.T @ Ys)
        r = Ys - As @ b
        return b, XtX, float(r @ r)

    def crit(t):
        lam = np.exp(t)
        b, XtX, rss = parts(lam)
        return (n - p) * np.log(rss / (n - p)) + np.sum(np.log1p(lam * cnt)) + np.linalg.slogdet(XtX)[1]
    o = optimize.minimize_scalar(crit, bounds=(-14, 8), method="bounded", options=dict(xatol=1e-9))
    lam = float(np.exp(o.x))
    b, XtX, rss = parts(lam)
    s2 = rss / (n - p)
    su2 = lam * s2 if lam > 2e-6 else 0.0
    se = np.sqrt(np.diag(np.linalg.inv(XtX)) * s2)
    m = sm.MixedLM(Y, A, groups=k[gr].astype(str).to_numpy()).fit(reml=True)
    ok = _same(b, m.fe_params, 5e-3) or bool(np.all(np.abs(b - m.fe_params) < .02 * se))
    rows = [_z(nm, b[i], se[i]) for i, nm in enumerate(names)]
    icc = su2 / (su2 + s2)
    lines = [f"One more unit of **{r['name']}** goes with **{g(r['b'])}** in **{y}** (95% CI {g(r['lo'])} to {g(r['hi'])}; {pv(r['p'])})." for r in rows[1:7]] + [f"**{icc:.0%}** of the variation left over lies between the {len(u)} values of {gr}, the rest within them (intraclass correlation {g(icc)})."]
    care = [f"This assumes that what is special about each {gr} is unrelated to the predictors. If it is not, use {gr} fixed effects."] + ([f"The groups hardly differ, so an ordinary regression gives nearly the same."] if icc < .01 else [])
    return dict(title=f"Mixed model of {y} with a random intercept for {gr}", n=n, dropped=lost, lines=lines, care=care, checks=[_agree(ok, "The likelihood was maximised by separate code and by statsmodels; the coefficients agree.")], tables=[dict(title="Fixed effects", columns=ZCOLS, rows=[_cells(r) for r in rows]), dict(title="Variation", columns=["Between " + gr, "Within " + gr, "Intraclass correlation", "Groups", "Smallest group", "Largest group"], rows=[[su2, s2, icc, G, int(cnt.min()), int(cnt.max())]])], charts=[_forest(rows[1:], f"Effect on {y}", "Lines are 95% confidence intervals.", f"Change in {y}")] if len(rows) > 1 else [], main=rows[-1], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}, su2=su2, s2=s2),
                code=f"import statsmodels.formula.api as smf\nk = df.dropna(subset={json.dumps([y, *xs, gr])})\nm = smf.mixedlm({json.dumps(f'Q({json.dumps(y)}) ~ {_pyx(xs, d)}')}, k, groups=k[{json.dumps(gr)}]).fit(reml=True)\nprint(m.fe_params, m.bse_fe)")


def margins(d, s):
    import statsmodels.api as sm
    from scipy import stats
    y, xs, k, lost, X = _setup(d, s, 30)
    Y, one, zero = _y01(k[y])
    Y = Y.to_numpy(float)
    A, names = np.column_stack([np.ones(len(k)), X.to_numpy(float)]), list(X.columns)
    pro = s.get("kind") == "probit"
    m = (sm.Probit if pro else sm.Logit)(Y, A).fit(disp=0, maxiter=200)
    F = stats.norm.cdf if pro else lambda z: 1 / (1 + np.exp(-z))
    out, ok = [], True
    V = m.cov_params()
    for j, nm in enumerate(names, 1):
        flag = set(np.unique(A[:, j])) <= {0.0, 1.0}

        def eff(b, h=1e-5):
            if flag:
                U, L = A.copy(), A.copy()
                U[:, j], L[:, j] = 1, 0
                return float(np.mean(F(U @ b) - F(L @ b)))
            z = A @ b
            return float(np.mean((stats.norm.pdf(z) if pro else F(z) * (1 - F(z))) * b[j]))
        e = eff(m.params)
        gr = np.array([(eff(m.params + h * np.eye(len(m.params))[i]) - eff(m.params - h * np.eye(len(m.params))[i])) / (2 * h) for i in range(len(m.params)) for h in [1e-5 * max(1, abs(m.params[i]))]])
        out.append(_z(nm, e, math.sqrt(gr @ V @ gr)))
    mg = m.get_margeff(at="overall", dummy=True).margeff
    ok = _same([r["b"] for r in out], mg, 1e-4)
    lines = [f"**{r['name']}**: {'being ' + r['name'].split('=')[1] + ' rather than the reference' if '=' in r['name'] else 'one more unit'} changes the chance of {y} = {_n(one)} by **{r['b'] * 100:+.2f} percentage points** on average (95% CI {r['lo'] * 100:.2f} to {r['hi'] * 100:.2f}; {pv(r['p'])})." for r in out[:7]]
    return dict(title=f"Average marginal effects on {y} ({'probit' if pro else 'logit'})", n=len(k), dropped=lost, lines=lines, care=["These are averages over the rows. The effect for one person depends on their other values."], checks=[_agree(ok, "statsmodels gives the same effects.")], tables=[dict(title="Change in probability", columns=ZCOLS, rows=[_cells(r) for r in out])], charts=[_forest(out, f"Change in the chance of {y} = {_n(one)}", "Lines are 95% confidence intervals.", "Change in probability")], main=out[0], est=dict(b={r["name"]: r["b"] for r in out}, se={r["name"]: r["se"] for r in out}),
                code=f"import pandas as pd, statsmodels.api as sm\nk = df.dropna(subset={json.dumps([y, *xs])})\nX = sm.add_constant(pd.get_dummies(k[{json.dumps(xs)}], drop_first=True, dtype=float))\nm = sm.{'Probit' if pro else 'Logit'}((k[{json.dumps(y)}] == {json.dumps(_n(one))}).astype(int), X).fit(disp=0)\nprint(m.get_margeff(dummy=True).summary())")


# ------------------------------------------------ more than two outcomes
def multi(d, s):
    import statsmodels.api as sm
    y, xs, k, lost, X = _setup(d, s, 40)
    ordered = s.get("kind") == "ordered"
    if k[y].nunique() > 12 or k[y].nunique() < 3:
        raise Ask(f"{y} has {k[y].nunique()} different values. This model needs between 3 and 12.")
    lev = sorted(k[y].unique()) if _isnum(k[y]) or not ordered else None
    if ordered and lev is None:
        known = [["very low", "low", "medium", "high", "very high"], ["strongly disagree", "disagree", "neutral", "agree", "strongly agree"], ["poor", "fair", "good", "very good", "excellent"], ["never", "rarely", "sometimes", "often", "always"], ["low", "moderate", "high"], ["small", "medium", "large"]]
        got = {str(v).strip().lower(): v for v in k[y].unique()}
        o = next((o for o in known if set(got) <= set(o)), None)
        if not o:
            raise Ask(f"I can't tell the order of the values of {y} ({_list(list(got.values())[:8])}). Recode it as numbers in order, 1 for the lowest, then ask again.")
        lev = [got[v] for v in o if v in got]
    if min(k[y].value_counts()) < 5:
        raise Ask(f"A value of {y} is on fewer than five rows, too few for this model. Group the rare values first.")
    code = k[y].map({v: i for i, v in enumerate(lev)}).to_numpy(int)
    A = X.to_numpy(float)
    sd = np.maximum(1e-12, A.std(0))
    mu = A.mean(0)
    B = (A - mu) / sd
    if ordered:
        from statsmodels.miscmodels.ordinal_model import OrderedModel
        from scipy import optimize
        m = OrderedModel(code, B, distr="logit").fit(method="bfgs", disp=0, maxiter=1000)
        p = B.shape[1]
        b, se = m.params[:p] / sd, m.bse[:p] / sd
        J = len(lev)

        def nll(t):
            c = np.r_[-np.inf, np.cumsum(np.r_[t[p], np.exp(t[p + 1:])]), np.inf]
            z, L = B @ t[:p], lambda v: 1 / (1 + np.exp(-np.clip(v, -500, 500)))
            return -np.sum(np.log(np.maximum(1e-300, L(c[code + 1] - z) - L(c[code] - z))))
        share = np.cumsum(np.bincount(code, minlength=J) / len(code))[:-1]
        c0 = np.log(share / (1 - share))
        o = optimize.minimize(nll, np.r_[np.zeros(p), c0[0], np.log(np.diff(c0))], method="BFGS")
        ok = _same(o.x[:p] / sd, b, 5e-3) or bool(np.all(np.abs(o.x[:p] / sd - b) < .02 * se))
        rows = [_z(nm, b[i], se[i]) for i, nm in enumerate(X.columns)]
        lines = [f"One more unit of **{r['name']}** multiplies the odds of a higher {y} by **{g(math.exp(r['b']))}** (95% CI {g(math.exp(r['lo']))} to {g(math.exp(r['hi']))}; {pv(r['p'])})." for r in rows[:7]]
        # proportional odds: separate yes/no models at each cut should give similar slopes
        cuts = [sm.Logit((code > j).astype(float), sm.add_constant(B)).fit(disp=0, maxiter=200) for j in range(J - 1) if 10 <= (code > j).sum() <= len(code) - 10]
        spread = max((float(np.max(np.abs(c.params[1:] / sd - b) / np.maximum(1e-12, c.bse[1:] / sd))) for c in cuts), default=float("nan"))
        checks = [_agree(ok, "The likelihood was maximised again by separate code; the coefficients agree."), _check("Same effect at every step of the scale", spread < 3, f"Separate models at each step differ from the common slope by at most {g(spread)} standard errors.")]
        return dict(title=f"Ordered logistic regression of {y}", n=len(k), dropped=lost, lines=lines, care=[f"The order used is {' < '.join(str(_n(v)) for v in lev)}."], checks=checks, tables=[dict(title="Coefficients and odds ratios", columns=[*ZCOLS, "Odds ratio"], rows=[[*_cells(r), math.exp(r["b"])] for r in rows])], charts=[_forest(rows, f"Effect on the log odds of a higher {y}", "Lines are 95% confidence intervals.", "Coefficient")], main=rows[0], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}),
                    code=f"import pandas as pd\nfrom statsmodels.miscmodels.ordinal_model import OrderedModel\nk = df.dropna(subset={json.dumps([y, *xs])})\nm = OrderedModel(pd.Categorical(k[{json.dumps(y)}], categories={json.dumps([_n(v) for v in lev])}, ordered=True), pd.get_dummies(k[{json.dumps(xs)}], drop_first=True, dtype=float), distr='logit').fit(method='bfgs', disp=0)\nprint(m.params, m.bse)")
    C = np.column_stack([np.ones(len(k)), B])
    m = sm.MNLogit(code, C).fit(disp=0, maxiter=300)
    J, p = len(lev), C.shape[1]
    b2 = np.zeros((p, J - 1))
    for _ in range(100):                                                    # Newton's method, written out
        E = np.exp(np.column_stack([np.zeros(len(k)), C @ b2]))
        P = E / E.sum(1, keepdims=True)
        gr = np.concatenate([C.T @ ((code == j).astype(float) - P[:, j]) for j in range(1, J)])
        H = np.block([[(C * (P[:, i] * ((i == j) - P[:, j]))[:, None]).T @ C for j in range(1, J)] for i in range(1, J)])
        st = np.linalg.solve(H, gr)
        b2 += st.reshape(J - 1, p).T
        if np.max(np.abs(st)) < 1e-11:
            break
    P0 = np.asarray(m.params)
    Bs = np.asarray(m.bse)
    ok = _same(P0, b2, 1e-4)
    rows, tab = [], []
    for j in range(1, J):
        for i, nm in enumerate(X.columns, 1):
            r = _z(f"{_n(lev[j])}: {nm}", P0[i, j - 1] / sd[i - 1], Bs[i, j - 1] / sd[i - 1])
            rows.append(r)
            tab.append([str(_n(lev[j])), nm, *_cells(r)[1:], math.exp(r["b"])])
    lines = [f"Every value of {y} is compared with **{_n(lev[0])}**."] + [f"One more unit of **{nm}** multiplies the odds of **{t[0]}** rather than {_n(lev[0])} by **{g(t[-1])}** ({pv(t[5])})." for t in tab[:8] for nm in [t[1]]]
    return dict(title=f"Multinomial logistic regression of {y}", n=len(k), dropped=lost, lines=lines, care=["It assumes the odds between two values do not depend on which other values exist."], checks=[_agree(ok, "The likelihood was maximised again by separate code; the coefficients agree.")], tables=[dict(title=f"Compared with {_n(lev[0])}", columns=["Value", *ZCOLS, "Odds ratio"], rows=tab)], charts=[_forest(rows[:16], f"Effect on the log odds against {_n(lev[0])}", "Lines are 95% confidence intervals.", "Coefficient")], main=rows[0], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}),
                code=f"import pandas as pd, statsmodels.api as sm\nk = df.dropna(subset={json.dumps([y, *xs])})\nX = sm.add_constant(pd.get_dummies(k[{json.dumps(xs)}], drop_first=True, dtype=float))\nprint(sm.MNLogit(pd.Categorical(k[{json.dumps(y)}]).codes, X).fit(disp=0).summary())")


# ------------------------------------------------ tests between groups
def anova(d, s):
    from scipy import stats
    y, fs, cv = s["y"], list(s["factors"]), list(s.get("controls") or [])
    k, lost = _need(d, [y, *fs, *cv], 12)
    _num(k, y, *cv)
    for f in fs:
        if k[f].nunique() < 2 or k[f].nunique() > 40:
            raise Ask(f"{f} has {k[f].nunique()} groups. It needs between 2 and 40.")
    D = {f: pd.get_dummies(k[f].astype(str), drop_first=True, dtype=float).to_numpy() for f in fs}
    for c in cv:
        D[c] = k[[c]].to_numpy(float)
    ts = [*cv, *fs]
    inter = None
    if len(fs) == 2 and not cv:
        inter = f"{fs[0]} × {fs[1]}"
        D[inter] = np.column_stack([D[fs[0]][:, i] * D[fs[1]][:, j] for i in range(D[fs[0]].shape[1]) for j in range(D[fs[1]].shape[1])])
        ts.append(inter)
    Y, one = k[y].to_numpy(float), np.ones((len(k), 1))

    def rss(use):
        A = np.hstack([one, *[D[t] for t in use]])
        b, _, rk, _ = np.linalg.lstsq(A, Y, rcond=None)
        e = Y - A @ b
        return float(e @ e), int(rk)
    full, rf = rss(ts)
    dfe = len(Y) - rf
    main = [t for t in ts if t != inter]
    out = []
    for t in ts:                                                            # type II: each main effect given the others, the interaction given both
        big = ts if t == inter else main
        a, ra = rss([u for u in big if u != t])
        b, rb = rss(big)
        ss, df = a - b, rb - ra
        F = ss / df / (full / dfe)
        out.append([t, ss, df, ss / df, F, float(stats.f.sf(F, df, dfe)), ss / (ss + full)])
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm
    kk = k.rename(columns={c: f"c{i}" for i, c in enumerate(k.columns)})
    nm = {c: f"c{i}" for i, c in enumerate(k.columns)}
    f = f"{nm[y]} ~ " + " + ".join([*[nm[c] for c in cv], *[f"C({nm[q]})" for q in fs]]) + (f" + C({nm[fs[0]]}):C({nm[fs[1]]})" if inter else "")
    try:
        a2 = anova_lm(smf.ols(f, kk).fit(), typ=2)
        key = {**{c: nm[c] for c in cv}, **{q: f"C({nm[q]})" for q in fs}, **({inter: f"C({nm[fs[0]]}):C({nm[fs[1]]})"} if inter else {})}
        ok = _same([r[4] for r in out], [a2["F"][key[r[0]]] for r in out], 1e-5)
    except Exception:
        ok = None
    checks = [_agree(ok, "statsmodels gives the same F statistics.") if ok is not None else _check("Estimates worked out a second way", None, "Some combinations of groups have no rows, so the second calculation was not possible.")]
    cells = k.groupby([k[q].astype(str) for q in fs])[y]
    grp = [v.to_numpy(float) for _, v in cells if len(v) > 1]
    lev = stats.levene(*grp) if len(grp) > 1 else None
    if lev is not None:
        checks.append(_check("Similar spread in the groups", lev.pvalue >= .05, f"Levene test {pv(float(lev.pvalue))}."))
    if cv:
        Z = np.hstack([one, *[D[t] for t in ts], *[D[q] * D[c] for q in fs for c in cv]])
        b, _, rk, _ = np.linalg.lstsq(Z, Y, rcond=None)
        e = Y - Z @ b
        df = rk - rf
        F = (full - float(e @ e)) / df / (float(e @ e) / (len(Y) - rk))
        p = float(stats.f.sf(F, df, len(Y) - rk))
        checks.append(_check("Same slope in every group", p >= .05, f"Test of different slopes: {pv(p)}. An ANCOVA assumes the control works alike in every group."))
    care = []
    if lev is not None and lev.pvalue < .05:
        care.append("The groups differ in spread, so treat p-values close to 0.05 with caution.")
    lines = [f"**{r[0]}**: F({r[2]}, {dfe}) = {g(r[4])}, {pv(r[5])}, partial η² = {g(r[6])}. " + (("The effect of one factor depends on the other." if r[5] < .05 else "The effect of one factor does not clearly depend on the other.") if r[0] == inter else f"{'It goes with' if r[5] < .05 else 'It shows no clear link with'} {y}{', the others allowed for' if len(ts) > 1 else ''}.") for r in out]
    means = [[*(i if isinstance(i, tuple) else (i,)), len(v), float(v.mean()), float(v.std())] for i, v in cells]
    tabs = [dict(title="Analysis of variance (type II)", columns=["Source", "Sum of squares", "df", "Mean square", "F", "p-value", "Partial η²"], rows=[*out, ["Residual", full, dfe, full / dfe, None, None, None]]), dict(title="Averages", columns=[*fs, "Rows", "Average", "Standard deviation"], rows=means)]
    if cv:
        mu = {c: float(k[c].mean()) for c in cv}
        A = np.hstack([one, *[D[t] for t in ts]])
        b = np.linalg.lstsq(A, Y, rcond=None)[0]
        if len(fs) == 1:
            L = sorted(k[fs[0]].astype(str).unique())
            base = b[0] + sum(b[1 + i] * mu[c] for i, c in enumerate(cv))
            tabs.append(dict(title=f"Averages adjusted for {_list(cv)}", columns=[fs[0], "Adjusted average"], rows=[[v, float(base + (b[1 + len(cv) + i - 1] if i else 0))] for i, v in enumerate(L)]))
    vals = [dict(a=str(m[0]), b=str(m[1]) if len(fs) > 1 else "all", m=m[-2]) for m in means]
    enc = dict(x=dict(field="a", type="nominal", title=fs[0], axis=dict(labelAngle=0)), y=dict(field="m", type="quantitative", title=f"Average {y}", scale=dict(zero=False)))
    if len(fs) > 1:
        enc["color"] = dict(field="b", type="nominal", title=fs[1])
    return dict(title=("ANCOVA" if cv else "Two-way ANOVA" if len(fs) == 2 else "ANOVA") + f" of {y}", n=len(k), dropped=lost, lines=lines, care=care, checks=checks, tables=tabs, charts=[dict(title=f"Average {y}", sub="Lines that are not parallel suggest an interaction." if len(fs) > 1 else "", spec=dict(height=280, data=dict(values=vals), mark=dict(type="line", point=True) if len(fs) > 1 else dict(type="point", filled=True, size=90), encoding=enc))], est=dict(F={r[0]: r[4] for r in out}, p={r[0]: r[5] for r in out}),
                code=f"import statsmodels.formula.api as smf\nfrom statsmodels.stats.anova import anova_lm\nm = smf.ols({json.dumps('Q(' + json.dumps(y) + ') ~ ' + ' + '.join([*[f'Q({json.dumps(c)})' for c in cv], (' * ' if inter else ' + ').join(f'C(Q({json.dumps(q)}))' for q in fs)]))}, df).fit()\nprint(anova_lm(m, typ=2))")


def tables2(d, s):
    """Fisher's exact test and the test of two proportions."""
    from scipy import stats
    a, b = s["a"], s["b"]
    k, lost = _need(d, [a, b], 4)
    U, u1, u0 = _y01(k[a])if not k[a].dtype == object else _any01(k[a])
    V, v1, v0 = _y01(k[b]) if not k[b].dtype == object else _any01(k[b])
    U, V = U.to_numpy(bool), V.to_numpy(bool)
    t = np.array([[int((U & V).sum()), int((U & ~V).sum())], [int((~U & V).sum()), int((~U & ~V).sum())]])
    tab = dict(title="Counts", columns=[f"{a}", f"{b} = {_n(v1)}", f"{b} = {_n(v0)}", f"Share with {_n(v1)}"], rows=[[str(_n(u1)), *map(int, t[0]), t[0, 0] / max(1, t[0].sum())], [str(_n(u0)), *map(int, t[1]), t[1, 0] / max(1, t[1].sum())]])
    p1, p2 = t[0, 0] / t[0].sum(), t[1, 0] / t[1].sum()
    if s["kind"] == "fisher":
        o, p = stats.fisher_exact(t)
        M, n1, N1 = int(t.sum()), int(t[:, 0].sum()), int(t[0].sum())
        x = np.arange(max(0, N1 + n1 - M), min(N1, n1) + 1)
        pr = stats.hypergeom.pmf(x, M, n1, N1)
        p2w = float(pr[pr <= stats.hypergeom.pmf(t[0, 0], M, n1, N1) * (1 + 1e-7)].sum())
        lines = [f"{b} = {_n(v1)} on **{p1:.1%}** of rows with {a} = {_n(u1)} and **{p2:.1%}** with {a} = {_n(u0)}.", f"Fisher's exact test: **{pv(float(p))}**, odds ratio {g(float(o))}. " + (f"The two columns are linked." if p < .05 else "No clear link.")]
        return dict(title=f"Fisher's exact test of {a} and {b}", n=len(k), dropped=lost, lines=lines, care=["A link does not say which column, if either, drives the other."], checks=[_check("The p-value worked out a second way", _same(p, p2w, 1e-6), "Adding up the exact chances of every table at least as unlikely gives the same.")], tables=[tab], charts=[], est=dict(p=float(p), odds=float(o)), code=f"import pandas as pd\nfrom scipy import stats\nprint(stats.fisher_exact(pd.crosstab(df[{json.dumps(a)}], df[{json.dumps(b)}])))")
    n1, n2 = t[0].sum(), t[1].sum()
    pool = t[:, 0].sum() / t.sum()
    z = (p1 - p2) / math.sqrt(pool * (1 - pool) * (1 / n1 + 1 / n2)) if 0 < pool < 1 else float("nan")
    p = float(2 * stats.norm.sf(abs(z)))
    chi = stats.chi2_contingency(t, correction=False)[0] if 0 < pool < 1 else float("nan")

    def wil(x, n):
        q = 1.959963984540054
        c, h = (x / n + q * q / (2 * n)) / (1 + q * q / n), q * math.sqrt(x / n * (1 - x / n) / n + q * q / (4 * n * n)) / (1 + q * q / n)
        return c - h, c + h
    l1, h1 = wil(t[0, 0], n1)
    l2, h2 = wil(t[1, 0], n2)
    lo, hi = p1 - p2 - math.hypot(p1 - l1, h2 - p2), p1 - p2 + math.hypot(h1 - p1, p2 - l2)      # Newcombe's interval
    small = min(n1 * pool, n2 * pool, n1 * (1 - pool), n2 * (1 - pool)) < 5
    lines = [f"{b} = {_n(v1)} on **{p1:.1%}** of rows with {a} = {_n(u1)} and **{p2:.1%}** with {a} = {_n(u0)}: a difference of **{(p1 - p2) * 100:.1f} percentage points** (95% CI {lo * 100:.1f} to {hi * 100:.1f}).", f"z = {g(z)}, {pv(p)}. " + ("More than chance alone would produce." if p < .05 else "Within what chance alone could produce.")]
    return dict(title=f"Share of {b} = {_n(v1)} by {a}", n=len(k), dropped=lost, lines=lines, care=["Some groups are small, so Fisher's exact test is safer here."] if small else [], checks=[_check("The test worked out a second way", _same(z * z, chi, 1e-6), "The chi-square statistic is the square of z, as it should be.")], tables=[tab], charts=[], est=dict(z=z, p=p, diff=p1 - p2, lo=lo, hi=hi), code=f"import pandas as pd\nfrom statsmodels.stats.proportion import proportions_ztest\nt = pd.crosstab(df[{json.dumps(a)}], df[{json.dumps(b)}])\nprint(proportions_ztest(t[{json.dumps(_n(v1))}], t.sum(axis=1)))")


def _any01(s):
    """Two values in any wording: the second one in order is counted unless one of them clearly means yes."""
    try:
        return _y01(s)
    except Ask:
        v = sorted(pd.unique(s), key=str)
        if len(v) != 2:
            raise Ask(f"{s.name} has {len(v)} different values, and this test needs exactly two.")
        return (s == v[1]).astype(float), v[1], v[0]


def paired(d, s):
    from scipy import stats
    a, b = s["a"], s["b"]
    k, lost = _need(d, [a, b], 5)
    _num(k, a, b)
    x = (k[b] - k[a]).to_numpy(float)
    n, sd = len(x), x.std(ddof=1)
    if sd == 0:
        raise Ask(f"{b} minus {a} is the same on every row, so there is nothing to test.")
    se = sd / math.sqrt(n)
    t = x.mean() / se
    q = stats.t.ppf(.975, n - 1)
    p = float(2 * stats.t.sf(abs(t), n - 1))
    t2 = stats.ttest_rel(k[b], k[a])
    nz = x[x != 0]
    w = stats.wilcoxon(x, zero_method="wilcox", correction=False, method="approx") if len(nz) else None
    r = stats.rankdata(np.abs(nz))
    W = min(r[nz > 0].sum(), r[nz < 0].sum())
    rank = s.get("kind") == "wilcoxon"
    ok = _same(t, t2.statistic, 1e-8) and (w is None or _same(W, w.statistic, 1e-9))
    lines = [f"**{b}** is on average **{g(x.mean())}** {'higher' if x.mean() > 0 else 'lower'} than **{a}** on the same rows" .replace(f"**{g(x.mean())}**", f"**{g(abs(x.mean()))}**") + f" (95% CI of {b} minus {a}: {g(x.mean() - q * se)} to {g(x.mean() + q * se)})."]
    tt, ww = f"Paired t-test: t({n - 1}) = {g(t)}, {pv(p)}.", f"Wilcoxon signed-rank test: W = {g(float(W))}, {pv(float(w.pvalue))}." if w is not None else ""
    lines += [ww, tt] if rank else [tt, ww]
    lines.append(f"{int((x > 0).sum()):,} rows went up, {int((x < 0).sum()):,} went down and {int((x == 0).sum()):,} stayed the same. Effect size d = {g(x.mean() / sd)}.")
    return dict(title=f"{b} compared with {a}, row by row", n=n, dropped=lost, lines=lines, care=["This only makes sense when both columns measure the same thing in the same unit on the same rows."] + (["There are few rows, so trust the Wilcoxon test more if the changes are lopsided."] if n < 30 else []), checks=[_check("The tests worked out a second way", ok, "SciPy gives the same t and W.")], tables=[dict(title="In numbers", columns=["", "Average", "Standard deviation", "Median"], rows=[[c, float(k[c].mean()), float(k[c].std()), float(k[c].median())] for c in (a, b)] + [[f"{b} minus {a}", float(x.mean()), float(sd), float(np.median(x))]])],
                charts=[dict(title="The change in each row", sub=f"{b} minus {a}. Zero means no change.", spec=dict(height=240, data=dict(values=[dict(v=float(v)) for v in (x if n <= 5000 else x[:: n // 5000])]), mark="bar", encoding=dict(x=dict(field="v", type="quantitative", bin=dict(maxbins=30), title="Change"), y=dict(aggregate="count", type="quantitative", title="Rows"))))], est=dict(t=t, p=p, W=float(W), pw=float(w.pvalue) if w is not None else None, diff=float(x.mean())), code=f"from scipy import stats\nk = df[[{json.dumps(a)}, {json.dumps(b)}]].dropna()\nprint(stats.ttest_rel(k[{json.dumps(b)}], k[{json.dumps(a)}]))\nprint(stats.wilcoxon(k[{json.dumps(b)}] - k[{json.dumps(a)}], method='approx'))")


def ranks(d, s):
    """Mann-Whitney, Kruskal-Wallis, a permutation test, Tukey's comparisons."""
    from scipy import stats
    y, by, kind = s["y"], s["by"], s["kind"]
    k, lost = _need(d, [y, by], 6)
    _num(k, y)
    G = {str(_n(a)): v.to_numpy(float) for a, v in k.groupby(by)[y]}
    L = list(G)
    if len(L) < 2 or len(L) > 40:
        raise Ask(f"{by} has {len(L)} groups. This test needs between 2 and 40.")
    Y, n = k[y].to_numpy(float), len(k)
    tab = dict(title="Groups", columns=[by, "Rows", "Average", "Median", "Standard deviation"], rows=[[a, len(v), float(v.mean()), float(np.median(v)), float(v.std(ddof=1)) if len(v) > 1 else None] for a, v in G.items()])
    if kind in ("mannwhitney", "permutation") and len(L) != 2:
        if kind == "mannwhitney":
            kind = "kruskal"
        else:
            raise Ask(f"A permutation test compares two groups and {by} has {len(L)}. Use an ANOVA or a Kruskal-Wallis test.")
    base = dict(n=n, dropped=lost, tables=[tab], charts=[], care=["A difference between groups does not show that the grouping causes it."])
    if kind == "mannwhitney":
        a, b = G[L[0]], G[L[1]]
        r = stats.mannwhitneyu(a, b, alternative="two-sided", method="asymptotic", use_continuity=True)
        R = stats.rankdata(np.r_[a, b])
        U = R[:len(a)].sum() - len(a) * (len(a) + 1) / 2
        cl = U / (len(a) * len(b))
        return dict(base, title=f"Mann-Whitney test of {y} by {by}", lines=[f"U = {g(float(U))}, **{pv(float(r.pvalue))}**. " + ("The two groups differ by more than chance would explain." if r.pvalue < .05 else "The two groups do not clearly differ."), f"A random row from **{L[0]}** is higher than one from **{L[1]}** {cl:.0%} of the time (50% would mean no difference). Medians: {g(float(np.median(a)))} and {g(float(np.median(b)))}."], checks=[_check("The test worked out a second way", _same(U, r.statistic, 1e-9), "Counting from the ranks gives the same U.")], est=dict(U=float(U), p=float(r.pvalue)), code=f"from scipy import stats\nk = df[[{json.dumps(y)}, {json.dumps(by)}]].dropna()\nprint(stats.mannwhitneyu(*[v for _, v in k.groupby({json.dumps(by)})[{json.dumps(y)}]], method='asymptotic'))")
    if kind == "kruskal":
        r = stats.kruskal(*G.values())
        R = pd.Series(stats.rankdata(Y), index=k[by].map(lambda v: str(_n(v))))
        H = 12 / (n * (n + 1)) * sum(R[R.index == a].sum() ** 2 / len(v) for a, v in G.items()) - 3 * (n + 1)
        c = np.unique(Y, return_counts=True)[1]
        H /= 1 - float((c ** 3 - c).sum()) / (n ** 3 - n)
        pr = []
        for i in range(len(L)):
            for j in range(i + 1, len(L)):
                pr.append([L[i], L[j], float(stats.mannwhitneyu(G[L[i]], G[L[j]], alternative="two-sided", method="asymptotic").pvalue)])
        o = np.argsort([x[2] for x in pr])
        run_ = 0
        for z, i in enumerate(o):
            run_ = max(run_, min(1, pr[i][2] * (len(pr) - z)))
            pr[i].append(run_)
        base["tables"] = [tab, *([dict(title="Pairs of groups (Mann-Whitney, Holm adjustment)", columns=["Group", "Group", "p-value", "Adjusted p-value"], rows=pr)] if len(pr) <= 120 else [])]
        far = [f"{x[0]} and {x[1]}" for x in pr if x[3] < .05]
        return dict(base, title=f"Kruskal-Wallis test of {y} by {by}", lines=[f"H({len(L) - 1}) = {g(float(H))}, **{pv(float(r.pvalue))}**. " + ("At least one group differs from the others." if r.pvalue < .05 else "The groups do not clearly differ."), f"Pairs that differ after allowing for {len(pr)} comparisons: {_list(far[:8])}{' and more' if len(far) > 8 else ''}." if far else "No single pair differs once the number of comparisons is allowed for."], checks=[_check("The test worked out a second way", _same(H, r.statistic, 1e-7), "The formula applied to the ranks gives the same H.")], est=dict(H=float(H), p=float(r.pvalue)), code=f"from scipy import stats\nk = df[[{json.dumps(y)}, {json.dumps(by)}]].dropna()\nprint(stats.kruskal(*[v for _, v in k.groupby({json.dumps(by)})[{json.dumps(y)}]]))")
    if kind == "permutation":
        a, b = G[L[0]], G[L[1]]
        obs, B = a.mean() - b.mean(), 10000 if n <= 5000 else 2000

        def go(seed):
            rg, c = np.random.default_rng(seed), 0
            for i in range(0, B, 250):
                m = min(250, B - i)
                P = rg.permuted(np.tile(Y, (m, 1)), axis=1)[:, :len(a)].sum(1)
                diff = P / len(a) - (Y.sum() - P) / len(b)
                c += int((np.abs(diff) >= abs(obs) - 1e-12).sum())
            return (c + 1) / (B + 1)
        p, p2 = go(SEED), go(SEED + 1)
        w = stats.ttest_ind(a, b, equal_var=False)
        return dict(base, title=f"Permutation test of {y} by {by}", seed=SEED, lines=[f"**{L[0]}** averages {g(a.mean())} and **{L[1]}** {g(b.mean())}, a difference of **{g(obs)}**.", f"When the group labels are shuffled {B:,} times, a difference this large turns up with **{pv(p)}**. " + ("Chance alone rarely does this." if p < .05 else "Chance alone does this often enough."), f"Welch's t-test, for comparison: {pv(float(w.pvalue))}."], checks=[_check("Repeated with other random draws", abs(p - p2) < 5 * math.sqrt(max(p, 1 / B) * (1 - min(p, .999)) * 2 / B) + 1 / B, f"Another {B:,} shuffles give {pv(p2)}.")], est=dict(p=p, diff=float(obs)), code=f"import numpy as np\nfrom scipy import stats\nk = df[[{json.dumps(y)}, {json.dumps(by)}]].dropna()\na, b = [v.to_numpy() for _, v in k.groupby({json.dumps(by)})[{json.dumps(y)}]]\nprint(stats.permutation_test((a, b), lambda x, y, axis: x.mean(axis) - y.mean(axis), n_resamples=9999, vectorized=True, rng=0).pvalue)")
    if min(len(v) for v in G.values()) < 2:
        raise Ask("A group has a single row, so its spread is unknown. Leave it out first.")
    N, m = {a: len(v) for a, v in G.items()}, len(L)
    mse = sum(float(((v - v.mean()) ** 2).sum()) for v in G.values()) / (n - m)
    crit = float(stats.studentized_range.ppf(.95, m, n - m))
    rows = []
    for i in range(m):
        for j in range(i + 1, m):
            df_, se = G[L[j]].mean() - G[L[i]].mean(), math.sqrt(mse / 2 * (1 / N[L[i]] + 1 / N[L[j]]))
            rows.append([L[i], L[j], float(df_), float(df_ - crit * se), float(df_ + crit * se), float(stats.studentized_range.sf(abs(df_) / se, m, n - m))])
    T2 = stats.tukey_hsd(*G.values())
    ok = _same([r[5] for r in rows], [T2.pvalue[i, j] for i in range(m) for j in range(i + 1, m)], 1e-3) or max(abs(r[5] - q) for r, q in zip(rows, [T2.pvalue[i, j] for i in range(m) for j in range(i + 1, m)])) < 1e-3
    far = [r for r in rows if r[5] < .05]
    base["tables"] = [dict(title="Pairs of groups (Tukey)", columns=["Group", "Compared with", "Difference", "95% CI low", "95% CI high", "Adjusted p-value"], rows=rows), tab]
    base["charts"] = [_forest([dict(name=f"{r[1]} − {r[0]}", b=r[2], lo=r[3], hi=r[4]) for r in rows[:20]], f"Differences in average {y}", "Lines are 95% intervals that hold for all pairs together.", "Difference")]
    return dict(base, title=f"Tukey's comparison of {y} by {by}", lines=[f"{len(far)} of {len(rows)} pairs differ." if far else "No pair of groups clearly differs.", *[f"**{r[1]}** is **{g(abs(r[2]))}** {'higher' if r[2] > 0 else 'lower'} than **{r[0]}** (95% CI {g(r[3])} to {g(r[4])}; {pv(r[5])})." for r in sorted(far, key=lambda r: r[5])[:6]]], checks=[_check("Every pair worked out a second way", ok, "SciPy's Tukey test gives the same p-values.")], est=dict(p={f"{r[0]}|{r[1]}": r[5] for r in rows}), code=f"from statsmodels.stats.multicomp import pairwise_tukeyhsd\nk = df[[{json.dumps(y)}, {json.dumps(by)}]].dropna()\nprint(pairwise_tukeyhsd(k[{json.dumps(y)}], k[{json.dumps(by)}]))")


# ------------------------------------------------ effects
def rd(d, s):
    y, x, c = s["y"], s["x"], float(s["cutoff"])
    k, lost = _need(d, [y, x], 40)
    _num(k, y, x)
    Y, R = k[y].to_numpy(float), k[x].to_numpy(float) - c
    T = (R >= 0).astype(float)
    if T.sum() < 20 or (1 - T).sum() < 20:
        raise Ask(f"There are {int((1 - T).sum())} rows below {c:g} and {int(T.sum())} at or above it. At least 20 are needed on each side.")
    # bandwidth: the rule of Imbens and Kalyanaraman (2012), without its regularisation term
    sd, n = R.std(ddof=1), len(R)
    h1 = 1.84 * sd * n ** -.2
    f = max(1e-12, float((np.abs(R) <= h1).sum()) / (2 * n * h1))
    v = lambda m: float(np.var(Y[m], ddof=1)) if m.sum() > 2 else float(np.var(Y, ddof=1))
    s2 = (v((R >= 0) & (R <= h1)) + v((R < 0) & (R >= -h1))) / 2
    med = lambda m: np.abs(R[m]) <= np.median(np.abs(R[m]))
    A = np.column_stack([np.ones(n), T, R, R ** 2, R ** 3])
    m3 = float(6 * np.linalg.lstsq(A, Y, rcond=None)[0][4])
    curv = []
    for side in (R >= 0, R < 0):
        h2 = max(np.sort(np.abs(R[side]))[min(side.sum() - 1, 19)], 3.56 * (s2 / (f * max(m3 ** 2, .01 * s2 / sd ** 6))) ** (1 / 7) * side.sum() ** (-1 / 7))
        w = side & (np.abs(R) <= h2)
        curv.append(2 * float(np.linalg.lstsq(np.column_stack([np.ones(w.sum()), R[w], R[w] ** 2]), Y[w], rcond=None)[0][2]))
    h = float(s.get("h") or 3.4375 * (2 * s2 / (f * max((curv[0] - curv[1]) ** 2, 1e-3 * s2 / sd ** 4))) ** .2 * n ** -.2)
    h = min(h, float(np.abs(R).max()))

    def fit(h):
        w = np.maximum(0, 1 - np.abs(R) / h)
        m = w > 0
        if min((m & (R >= 0)).sum(), (m & (R < 0)).sum()) < 8:
            return None
        Z = np.column_stack([np.ones(m.sum()), T[m], R[m], R[m] * T[m]])
        q = np.sqrt(w[m])
        b, se, dof, _, _ = _ols(Y[m] * q, Z * q[:, None])
        return _row(f"Within {g(h)}", b[1], se[1], dof), int(m.sum())
    got = fit(h)
    if got is None:
        h = float(np.sort(np.maximum(np.partition(np.abs(R[R >= 0]), 19)[19], np.partition(np.abs(R[R < 0]), 19)[19])[None])[0]) * 1.01
        got = fit(h)
    main, used = got
    side = []
    for q in (R >= 0, R < 0):                                               # each side on its own
        m = q & (np.abs(R) < h)
        w = np.sqrt(1 - np.abs(R[m]) / h)
        side.append(float(np.linalg.lstsq(np.column_stack([w, w * R[m]]), Y[m] * w, rcond=None)[0][0]))
    rows = [main] + [r[0] for r in (fit(h / 2), fit(h * 2)) if r]
    from scipy import stats
    a, b = int(((R >= 0) & (R < h / 2)).sum()), int(((R < 0) & (R >= -h / 2)).sum())
    pd_ = float(stats.binomtest(a, a + b).pvalue) if a + b else 1.0
    checks = [_agree(_same(main["b"], side[0] - side[1], 1e-6), "A line fitted on each side alone gives the same jump."), _check("Rows are not piled up on one side of the cutoff", pd_ >= .01, f"{b} rows just below and {a} just above ({pv(pd_)}). A pile-up suggests people could choose their side."), _check("Same answer for other widths", all((r["b"] > 0) == (main["b"] > 0) for r in rows) if main["p"] < .05 else None, "; ".join(f"{r['name'].lower()}: {g(r['b'])}" for r in rows) + ".")]
    grid = np.linspace(R.min(), R.max(), 41)
    pts = []
    for lo, hi in zip(grid[:-1], grid[1:]):
        for q in ((R >= 0), (R < 0)):
            m = (R >= lo) & (R < hi + (hi == grid[-1])) & q
            if m.sum() >= 3:
                pts.append(dict(x=float(R[m].mean() + c), y=float(Y[m].mean()), n=int(m.sum())))
    main = dict(main, name=f"Jump at {c:g}")
    care = [f"This holds for rows near {x} = {c:g}, not for everyone.", f"It is a causal effect only if crossing {c:g} changes the treatment and nothing else, and nobody could choose their side exactly."] + ([f"The rows pile up on one side of the cutoff, so the comparison may not be fair."] if pd_ < .01 else [])
    return dict(title=f"Regression discontinuity in {y} at {x} = {c:g}", n=len(k), dropped=lost, lines=[f"At {x} = {c:g}, **{y}** jumps by **{g(main['b'])}** (95% CI {g(main['lo'])} to {g(main['hi'])}; {pv(main['p'])}).", f"Lines were fitted on each side using the {used:,} rows within {g(h)} of the cutoff, those closest counting most."], care=care, checks=checks, tables=[dict(title="The jump for several widths", columns=["Rows used", *COLS[1:]], rows=[_cells(r) for r in rows])],
                charts=[dict(title=f"{y} around the cutoff", sub="Each point averages the rows in a narrow range.", spec=dict(height=300, layer=[dict(data=dict(values=pts), mark=dict(type="point", filled=True, opacity=.8), encoding=dict(x=dict(field="x", type="quantitative", title=x, scale=dict(zero=False)), y=dict(field="y", type="quantitative", title=y, scale=dict(zero=False)), size=dict(field="n", type="quantitative", legend=None))), dict(data=dict(values=[dict(z=c)]), mark=dict(type="rule", strokeDash=[5, 4]), encoding=dict(x=dict(field="z", type="quantitative")))]))], main=main, est=dict(b=main["b"], se=main["se"], h=h),
                code=f"import numpy as np, statsmodels.api as sm\nk = df[[{json.dumps(y)}, {json.dumps(x)}]].dropna()\nr = k[{json.dumps(x)}] - {c!r}; h = {h!r}; t = (r >= 0).astype(float); w = np.maximum(0, 1 - r.abs() / h); m = w > 0\nX = np.column_stack([np.ones(m.sum()), t[m], r[m], r[m] * t[m]])\nf = sm.WLS(k.loc[m, {json.dumps(y)}], X, weights=w[m]).fit(cov_type='HC1', use_t=True)\nprint(f.params.iloc[1] if hasattr(f.params, 'iloc') else f.params[1], np.asarray(f.bse)[1])")


def weighting(d, s):
    """Inverse probability weighting and the doubly robust estimate."""
    import statsmodels.api as sm
    y, t, w = s["y"], s["treat"], list(s["controls"])
    k, lost = _need(d, [y, t, *w], 40)
    _num(k, y)
    D, one, zero = _binary(k[t], s.get("treated"))
    D, Y, C = D.to_numpy(float), k[y].to_numpy(float), _dummies(k, w)
    A = np.column_stack([np.ones(len(k)), ((C - C.mean()) / C.std().replace(0, 1)).to_numpy(float)])
    n = len(Y)
    m = sm.Logit(D, A).fit(disp=0, maxiter=200)
    e = m.predict()
    b = np.zeros(A.shape[1])
    for _ in range(100):
        p = 1 / (1 + np.exp(-A @ b))
        st = np.linalg.solve((A * (p * (1 - p))[:, None]).T @ A, A.T @ (D - p))
        b += st
        if np.max(np.abs(st)) < 1e-12:
            break
    e2 = 1 / (1 + np.exp(-A @ b))
    clip = lambda q: np.clip(q, .01, .99)
    far = int(((e < .01) | (e > .99)).sum())

    def ipw(q):
        w1, w0 = D / q, (1 - D) / (1 - q)
        return float(w1 @ Y / w1.sum() - w0 @ Y / w0.sum())

    def dr(q):
        b1, b0 = (np.linalg.lstsq(A[D == v], Y[D == v], rcond=None)[0] for v in (1, 0))
        m1, m0 = A @ b1, A @ b0
        psi = m1 - m0 + D * (Y - m1) / q - (1 - D) * (Y - m0) / (1 - q)
        return float(psi.mean()), float(psi.std(ddof=1) / math.sqrt(n))
    q = clip(e)
    # error of the weighting estimate, allowing for the fitted probabilities (stacked estimating equations)
    w1, w0 = D / q, (1 - D) / (1 - q)
    m1, m0 = w1 @ Y / w1.sum(), w0 @ Y / w0.sum()
    psi = w1 * (Y - m1) / (w1.sum() / n) - w0 * (Y - m0) / (w0.sum() / n)
    H = (A * (e * (1 - e))[:, None]).T @ A / n
    G = -(A * (D * (Y - m1) * (1 - e) / q + (1 - D) * (Y - m0) * e / (1 - q))[:, None]).mean(0)
    psi = psi + (A * (D - e)[:, None]) @ np.linalg.solve(H, G)
    r_ipw = _row("Weighting", ipw(q), float(psi.std(ddof=1) / math.sqrt(n)), n - 1)
    bd, sd = dr(q)
    r_dr = _row("Doubly robust", bd, sd, n - 1)
    raw = _row("Plain difference", Y[D == 1].mean() - Y[D == 0].mean(), math.sqrt(Y[D == 1].var(ddof=1) / D.sum() + Y[D == 0].var(ddof=1) / (n - D.sum())), n - 2)
    main = r_dr if s.get("kind") == "dr" else r_ipw
    smd = lambda ww: [abs(float(np.average(A[:, j], weights=ww * D) - np.average(A[:, j], weights=ww * (1 - D)))) for j in range(1, A.shape[1])]
    before, after = smd(np.ones(n)), smd(np.where(D == 1, 1 / q, 1 / (1 - q)))
    ok = _same([ipw(q), bd], [ipw(clip(e2)), dr(clip(e2))[0]], 1e-6)
    eff = float((w1.sum() ** 2) / (w1 ** 2).sum() + (w0.sum() ** 2) / (w0 ** 2).sum())
    checks = [_agree(ok, "The chances of treatment were estimated again by separate code; both effects agree."), _check("Groups alike after weighting", max(after) < .1, f"The largest standardised gap falls from {g(max(before))} to {g(max(after))}; below 0.1 is usual."), _check("Every row could have been in either group", far == 0, f"{far} rows have an estimated chance below 1% or above 99%." + (" They were held at those limits." if far else ""))]
    care = [f"This is a causal effect only if {_list(w)} {'covers' if len(w) == 1 else 'cover'} everything that influences both {t} and {y}. The data can't show that."] + (["The groups still differ after weighting, so part of the difference may come from that."] if max(after) >= .1 else [])
    return dict(title=("Doubly robust" if s.get("kind") == "dr" else "Inverse probability weighted") + f" effect of {t} on {y}", n=n, dropped=lost, lines=[f"Allowing for {_list(w)}, **{t} = {_n(one)}** goes with **{g(main['b'])}** in **{y}** on average over all rows (95% CI {g(main['lo'])} to {g(main['hi'])}; {pv(main['p'])}).", f"The plain difference is {g(raw['b'])}. The {'weighting' if main is r_dr else 'doubly robust'} estimate is {g((r_ipw if main is r_dr else r_dr)['b'])}.", f"The weights leave the information of about {eff:,.0f} of {n:,} rows."], care=care, checks=checks, tables=[dict(title="Estimates", columns=["Method", *COLS[1:]], rows=[_cells(r) for r in (main, r_ipw if main is r_dr else r_dr, raw)]), dict(title="How alike the groups are", columns=["Column", "Gap before", "Gap after"], rows=[[c, before[i], after[i]] for i, c in enumerate(C.columns)])], charts=[_forest([main, r_ipw if main is r_dr else r_dr, raw], f"Effect of {t} on {y}", "Lines are 95% confidence intervals.", f"Change in {y}")], main=main, est=dict(ipw=r_ipw["b"], ipw_se=r_ipw["se"], dr=bd, dr_se=sd),
                code=f"import numpy as np, pandas as pd, statsmodels.api as sm\nk = df.dropna(subset={json.dumps([y, t, *w])}); D = (k[{json.dumps(t)}] == {json.dumps(_n(one))}).astype(float).to_numpy(); Y = k[{json.dumps(y)}].to_numpy(float)\nX = sm.add_constant(pd.get_dummies(k[{json.dumps(w)}], drop_first=True, dtype=float)).to_numpy()\ne = np.clip(sm.Logit(D, X).fit(disp=0, maxiter=200).predict(), .01, .99)\nipw = np.average(Y, weights=D / e) - np.average(Y, weights=(1 - D) / (1 - e))\nm1, m0 = (X @ np.linalg.lstsq(X[D == v], Y[D == v], rcond=None)[0] for v in (1, 0))\ndr = np.mean(m1 - m0 + D * (Y - m1) / e - (1 - D) * (Y - m0) / (1 - e))\nprint({'dr, ipw' if main is r_dr else 'ipw, dr'})")


# ------------------------------------------------ time until something happens
def _surv(d, s, extra=(), least=10):
    t, ev = s["time"], s["event"]
    k, lost = _need(d, [t, ev, *extra], least)
    _num(k, t)
    E, one, zero = _y01(k[ev])
    Tm = k[t].to_numpy(float)
    if (Tm < 0).any():
        raise Ask(f"{t} has negative values, so it can't be the time until an event.")
    if E.sum() < 3:
        raise Ask(f"The event ({ev} = {_n(one)}) happens on only {int(E.sum())} rows, too few for this.")
    return k, lost, Tm, E.to_numpy(float), one


def _km(T, E):
    u = np.unique(T[E == 1])
    S, V, out = 1.0, 0.0, [(0.0, 1.0, 1.0, 1.0, len(T), 0)]
    for t in u:
        n, e = int((T >= t).sum()), int(((T == t) & (E == 1)).sum())
        S *= 1 - e / n
        V += e / (n * (n - e)) if n > e else float("inf")
        if 0 < S < 1:
            th = 1.959963984540054 * math.sqrt(V) / math.log(S)
            lo, hi = S ** math.exp(-th), S ** math.exp(th)
            lo, hi = min(lo, hi), max(lo, hi)
        else:
            lo = hi = S
        out.append((float(t), S, lo, hi, n, e))
    return out


def km(d, s):
    from scipy import stats
    from statsmodels.duration.survfunc import SurvfuncRight, survdiff
    by = s.get("by")
    k, lost, T, E, one = _surv(d, s, [by] if by else [])
    G = k[by].map(lambda v: str(_n(v))).to_numpy() if by else np.full(len(k), "All rows")
    L = sorted(set(G))
    if len(L) > 8:
        raise Ask(f"{by} has {len(L)} groups. Choose a column with at most eight.")
    tab, pts, ok, meds = [], [], True, {}
    for a in L:
        m = G == a
        if E[m].sum() < 1:
            tab.append([a, int(m.sum()), 0, None, None])
            pts += [dict(t=0.0, s=1.0, lo=1.0, hi=1.0, g=a), dict(t=float(T[m].max()), s=1.0, lo=1.0, hi=1.0, g=a)]
            continue
        c = _km(T[m], E[m])
        f = SurvfuncRight(T[m], E[m])
        ok = ok and _same([x[1] for x in c[1:]], f.surv_prob, 1e-9)
        med = next((x[0] for x in c if x[1] <= .5), None)
        meds[a] = med
        rest = float(np.trapezoid([1], [0])) if False else sum((c[i + 1][0] - c[i][0]) * c[i][1] for i in range(len(c) - 1))
        tab.append([a, int(m.sum()), int(E[m].sum()), med, c[-1][1]])
        st = c if len(c) <= 400 else [c[i] for i in np.unique(np.linspace(0, len(c) - 1, 400).astype(int))]
        pts += [dict(t=x[0], s=x[1], lo=x[2], hi=x[3], g=a) for x in st] + [dict(t=float(T[m].max()), s=c[-1][1], lo=c[-1][2], hi=c[-1][3], g=a)]
    tn, ev = s["time"], s["event"]
    lines = [f"**{r[0]}**: {r[2]:,} of {r[1]:,} rows had the event. " + (f"Half had it by {tn} = **{g(r[3])}**." if r[3] is not None else "Fewer than half had it, so there is no median time.") for r in tab]
    checks = [_check("The curve worked out a second way", ok, "statsmodels gives the same curve.")]
    est = dict(median=meds)
    if by and len(L) > 1:
        u, O, X, V = np.unique(T[E == 1]), np.zeros(len(L)), np.zeros(len(L)), np.zeros((len(L), len(L)))
        for t in u:
            nj = np.array([((T >= t) & (G == a)).sum() for a in L], float)
            dj = np.array([((T == t) & (E == 1) & (G == a)).sum() for a in L], float)
            n, dd = nj.sum(), dj.sum()
            O += dj
            X += dd * nj / n
            if n > 1:
                q = nj / n
                V += dd * (n - dd) / (n - 1) * (np.diag(q) - np.outer(q, q))
        r = (O - X)[:-1]
        chi = float(r @ np.linalg.pinv(V[:-1, :-1]) @ r)
        p = float(stats.chi2.sf(chi, len(L) - 1))
        c2 = survdiff(T, E, G)
        checks.append(_check("The log-rank test worked out a second way", _same(chi, c2[0], 1e-6), "statsmodels gives the same statistic."))
        lines.append(f"Log-rank test: χ²({len(L) - 1}) = {g(chi)}, **{pv(p)}**. " + ("The curves differ." if p < .05 else "The curves do not clearly differ."))
        est.update(chi=chi, p=p)
    cens = 1 - float(E.mean())
    return dict(title=f"Kaplan-Meier curve of {tn}" + (f" by {by}" if by else ""), n=len(k), dropped=lost, lines=lines, care=[f"{cens:.0%} of the rows never had the event while they were followed ({ev} is not {_n(one)}). They count until the time they were last seen; this assumes they did not leave because of their risk."] if cens else [], checks=checks, tables=[dict(title="By group" if by else "In numbers", columns=[by or "", "Rows", "Events", "Median time", "Share without the event at the end"], rows=tab)],
                charts=[dict(title="Share still without the event", sub="Bands are 95% confidence intervals.", spec=dict(height=300, data=dict(values=pts), layer=[dict(mark=dict(type="area", interpolate="step-after", opacity=.15), encoding=dict(x=dict(field="t", type="quantitative", title=tn), y=dict(field="lo", type="quantitative", title="Share", scale=dict(domain=[0, 1]), axis=dict(format="%")), y2=dict(field="hi"), color=dict(field="g", type="nominal", title=by, legend=None if not by else dict(orient="top")))), dict(mark=dict(type="line", interpolate="step-after", strokeWidth=2), encoding=dict(x=dict(field="t", type="quantitative"), y=dict(field="s", type="quantitative"), color=dict(field="g", type="nominal")))]))], est=est,
                code=f"from statsmodels.duration.survfunc import SurvfuncRight, survdiff\nk = df.dropna(subset={json.dumps([tn, ev, *([by] if by else [])])})\ne = (k[{json.dumps(ev)}] == {json.dumps(_n(one))}).astype(int)\n" + (f"for v, i in k.groupby({json.dumps(by)}).groups.items():\n    print(v, SurvfuncRight(k.loc[i, {json.dumps(tn)}], e.loc[i]).summary().tail(1))\nprint(survdiff(k[{json.dumps(tn)}].to_numpy(), e.to_numpy(), k[{json.dumps(by)}].astype(str).to_numpy()))" if by else f"print(SurvfuncRight(k[{json.dumps(tn)}], e).summary())"))


def cox(d, s):
    from scipy import stats
    import statsmodels.api as sm
    xs = [x for x in s["xs"] if x not in (s["time"], s["event"])]
    k, lost, T, E, one = _surv(d, s, xs, 20)
    X = _dummies(k, xs)
    A = X.to_numpy(float)
    if np.linalg.matrix_rank(A - A.mean(0)) < A.shape[1]:
        raise Ask("Two of these columns carry the same information, so the model has no single answer. Leave one of them out.")
    m = sm.PHReg(T, A, status=E, ties="efron").fit(disp=0)
    b, se = np.asarray(m.params), np.asarray(m.bse)
    sd, mu = A.std(0), A.mean(0)
    Z, p = (A - mu) / sd, A.shape[1]
    o = np.argsort(-T, kind="stable")
    Z, To, Eo = Z[o], T[o], E[o]
    times = np.unique(To[Eo == 1])

    def der(c):                                                             # Efron's partial likelihood, written out
        r = np.exp(np.clip(Z @ c, -500, 500))
        C0, C1 = np.cumsum(r), np.cumsum(Z * r[:, None], 0)
        C2 = np.cumsum(np.einsum("ij,ik,i->ijk", Z, Z, r), 0)
        gr, H = np.zeros(p), np.zeros((p, p))
        for t in times:
            j = np.searchsorted(-To, -t, side="right") - 1
            q = np.where((To == t) & (Eo == 1))[0]
            dd, rd_, zd = len(q), r[q], Z[q]
            s0, s1, s2 = rd_.sum(), rd_ @ zd, (zd * rd_[:, None]).T @ zd
            gr += zd.sum(0)
            for h in range(dd):
                a = h / dd
                v0, v1, v2 = C0[j] - a * s0, C1[j] - a * s1, C2[j] - a * s2
                gr -= v1 / v0
                H += v2 / v0 - np.outer(v1, v1) / v0 ** 2
        return gr, H
    if len(T) * p * p <= 4e6:
        c = np.zeros(p)
        for _ in range(50):
            gr, H = der(c)
            st = np.linalg.solve(H, gr)
            c += st
            if np.max(np.abs(st)) < 1e-10:
                break
        ok = _same(c / sd, b, 1e-4) and _same(np.sqrt(np.diag(np.linalg.inv(H))) / sd, se, 1e-3)
        check = _agree(ok, "Efron's partial likelihood was maximised again by separate code; estimates and errors agree.")
    else:
        check = _check("Estimates worked out a second way", None, "The table is too large for the second calculation in the browser.")
    rows = [_z(nm, b[i], se[i]) for i, nm in enumerate(X.columns)]
    checks, bad = [check], []
    try:
        R = m.schoenfeld_residuals
        w = (E == 1) & np.isfinite(R).all(1)
        for i, nm in enumerate(X.columns):
            c, q = stats.spearmanr(T[w], R[w, i])
            if q < .05 / p:
                bad.append(f"{nm} ({pv(float(q))})")
        checks.append(_check("Same effect over the whole time", not bad, "The residuals show no trend over time." if not bad else f"The effect of {_list(bad)} changes over time."))
    except Exception:
        checks.append(_check("Same effect over the whole time", None, "This could not be tested here."))
    lines = [f"**{r['name']}**: hazard ratio **{g(math.exp(r['b']))}** (95% CI {g(math.exp(r['lo']))} to {g(math.exp(r['hi']))}; {pv(r['p'])}). " + (f"One more unit goes with {'a higher' if r['b'] > 0 else 'a lower'} rate of the event." if r["p"] < .05 else "No clear effect.") for r in rows[:8]]
    ev = int(E.sum())
    care = [f"The hazard ratio is an average over time, and it holds the other columns constant."] + ([f"There are {ev} events for {p} estimates. Ten or more events for each is the usual minimum."] if ev < 10 * p else []) + ([f"The effect of {_list(bad)} changes over time, so one ratio does not describe it well."] if bad else [])
    return dict(title=f"Cox regression of {s['time']}", n=len(k), dropped=lost, lines=[f"{ev:,} events on {len(k):,} rows.", *lines], care=care, checks=checks, tables=[dict(title="Coefficients and hazard ratios", columns=[*ZCOLS, "Hazard ratio"], rows=[[*_cells(r), math.exp(r["b"])] for r in rows])], charts=[_forest(rows, "Effect on the log hazard", "Lines are 95% confidence intervals.", "Coefficient")], main=rows[0], est=dict(b={r["name"]: r["b"] for r in rows}, se={r["name"]: r["se"] for r in rows}),
                code=f"import pandas as pd, statsmodels.api as sm\nk = df.dropna(subset={json.dumps([s['time'], s['event'], *xs])})\nX = pd.get_dummies(k[{json.dumps(xs)}], drop_first=True, dtype=float)\nm = sm.PHReg(k[{json.dumps(s['time'])}], X, status=(k[{json.dumps(s['event'])}] == {json.dumps(_n(one))}).astype(int), ties='efron').fit()\nprint(m.params, m.bse)")


# ------------------------------------------------ scales, factors, agreement, pooled studies
def alpha(d, s):
    cs = list(s["cols"])
    if len(cs) < 2:
        raise Ask("Name at least two items, for example: Cronbach's alpha of q1, q2 and q3.")
    k, lost = _need(d, cs, 10)
    _num(k, *cs)
    X = k[cs].to_numpy(float)
    if (X.std(0) == 0).any():
        raise Ask("One of these items has the same value on every row. Leave it out.")

    def al(M):
        p = M.shape[1]
        return p / (p - 1) * (1 - M.var(0, ddof=1).sum() / M.sum(1).var(ddof=1))
    a = al(X)
    C = np.cov(X.T)
    p = len(cs)
    a2 = p * (C.sum() - np.trace(C)) / (p - 1) / C.sum()
    tot = X.sum(1)
    rows = [[c, float(X[:, j].mean()), float(X[:, j].std(ddof=1)), float(np.corrcoef(X[:, j], tot - X[:, j])[0, 1]), float(al(np.delete(X, j, 1))) if p > 2 else None] for j, c in enumerate(cs)]
    rev = [r[0] for r in rows if r[3] < 0]
    better = [r[0] for r in rows if r[4] is not None and r[4] > a + .02]
    from scipy import stats
    F = stats.f
    n = len(X)
    lo, hi = 1 - (1 - a) * F.ppf(.975, n - 1, (n - 1) * (p - 1)), 1 - (1 - a) * F.ppf(.025, n - 1, (n - 1) * (p - 1))
    word = "excellent" if a >= .9 else "good" if a >= .8 else "acceptable" if a >= .7 else "questionable" if a >= .6 else "poor"
    return dict(title=f"Cronbach's alpha of {p} items", n=n, dropped=lost, lines=[f"Alpha is **{g(a)}** (95% CI {g(float(lo))} to {g(float(hi))}), usually called {word}. It says how far the items move together."] + ([f"Without {_list(better)} it would be higher."] if better else []), care=([f"{_list(rev)} {'runs' if len(rev) == 1 else 'run'} against the other items. If {'it is' if len(rev) == 1 else 'they are'} worded the other way round, reverse {'it' if len(rev) == 1 else 'them'} first."] if rev else []) + ["A high alpha does not show that the items measure one thing only, and alpha rises with the number of items."], checks=[_check("Alpha worked out a second way", _same(a, a2, 1e-9), "The covariances between the items give the same.")], tables=[dict(title="Each item", columns=["Item", "Average", "Standard deviation", "Correlation with the rest", "Alpha without it"], rows=rows)], charts=[], est=dict(alpha=float(a)), code=f"k = df[{json.dumps(cs)}].dropna(); p = k.shape[1]\nprint(p / (p - 1) * (1 - k.var().sum() / k.sum(axis=1).var()))")


def factor(d, s):
    from scipy import stats
    cs = list(s["cols"])
    if len(cs) < 3:
        raise Ask("A factor analysis needs at least three number columns. Name them, for example: factor analysis of q1, q2, q3 and q4.")
    k, lost = _need(d, cs, 30)
    _num(k, *cs)
    X = k[cs].to_numpy(float)
    if (X.std(0) == 0).any():
        raise Ask("One of these columns has the same value on every row. Leave it out.")
    n, p = X.shape
    R = np.corrcoef(X.T)
    ev = np.linalg.eigvalsh(R)[::-1]
    if ev[-1] < 1e-8:
        raise Ask("Some of these columns are exact combinations of others. Leave one of them out.")
    most = int((2 * p + 1 - math.sqrt(8 * p + 1)) // 2)
    m = int(s.get("k") or max(1, min((ev > 1).sum(), most)))
    if m > most:
        raise Ask(f"With {p} columns at most {most} factor{'s' if most != 1 else ''} can be estimated.")
    from scipy import optimize

    def fit(start):                                                         # maximum likelihood (Joreskog), one uniqueness for each column
        def f(psi):
            sc = 1 / np.sqrt(psi)
            e = np.linalg.eigvalsh(R * np.outer(sc, sc))[:p - m]
            return float(np.sum(e - np.log(e) - 1))
        o = optimize.minimize(f, start, method="L-BFGS-B", bounds=[(.005, 1)] * p, options=dict(maxiter=2000, ftol=1e-14, gtol=1e-9))
        sc = np.sqrt(o.x)
        w, V = np.linalg.eigh(R / np.outer(sc, sc))
        L = sc[:, None] * V[:, ::-1][:, :m] * np.sqrt(np.maximum(0, w[::-1][:m] - 1))
        return L, o.x, o.fun
    L, psi, F = fit((1 - .5 * m / p) / np.diag(np.linalg.inv(R)))
    L2, psi2, F2 = fit(np.full(p, .5))
    if m > 1:                                                               # varimax
        h = np.sqrt((L ** 2).sum(1))
        B, Q, last = L / h[:, None], np.eye(m), 0
        for _ in range(500):
            Z = B @ Q
            u, sv, vt = np.linalg.svd(B.T @ (Z ** 3 - Z @ np.diag((Z ** 2).sum(0)) / p))
            Q = u @ vt
            if sv.sum() < last * (1 + 1e-10):
                break
            last = sv.sum()
        L = L @ Q
        L = L[:, np.argsort(-(L ** 2).sum(0))]
    L = L * np.where(L.sum(0) < 0, -1, 1)
    com = (L ** 2).sum(1)
    ir = np.linalg.inv(R)
    pr = -ir / np.sqrt(np.outer(np.diag(ir), np.diag(ir)))
    off = ~np.eye(p, dtype=bool)
    kmo = float((R[off] ** 2).sum() / ((R[off] ** 2).sum() + (pr[off] ** 2).sum()))
    bart = -(n - 1 - (2 * p + 5) / 6) * np.linalg.slogdet(R)[1]
    pb = float(stats.chi2.sf(bart, p * (p - 1) / 2))
    dof = ((p - m) ** 2 - p - m) / 2
    res = np.abs((R - L @ L.T)[off]).max()
    names = [f"Factor {i + 1}" for i in range(m)]
    lines = [f"**{m} factor{'s' if m > 1 else ''}** {'hold' if m > 1 else 'holds'} {float(com.sum() / p):.0%} of the variation in the {p} columns."] + [f"**{names[j]}**: mostly {_list([f'{cs[i]} ({L[i, j]:+.2f})' for i in np.argsort(-np.abs(L[:, j])) if abs(L[i, j]) >= .4][:6] or ['no column clearly'])}." for j in range(m)]
    checks = [_check("The loadings worked out a second way", _same(psi, psi2, 2e-3) or abs(F - F2) < 1e-7, "Starting from other values gives the same solution."), _check("Columns share enough", kmo >= .6, f"Kaiser-Meyer-Olkin {g(kmo)} (0.6 or more is wanted); Bartlett's test {pv(pb)}.")]
    if dof > 0:
        chi = (n - 1 - (2 * p + 5) / 6 - 2 * m / 3) * F
        checks.append(_check("Enough factors", stats.chi2.sf(chi, dof) >= .05, f"Test that {m} {'is' if m == 1 else 'are'} enough: {pv(float(stats.chi2.sf(chi, dof)))}. The largest correlation left unexplained is {g(float(res))}."))
    return dict(title=f"Factor analysis of {p} columns", n=n, dropped=lost, lines=lines, care=["The names of the factors are for you to give: look at which columns load on each."] + ([f"The columns share little (KMO {g(kmo)}), so factors may not be meaningful here."] if kmo < .6 else []) + (["With one factor nothing can be rotated."] if False else []), checks=checks, tables=[dict(title="Loadings" + (" (varimax)" if m > 1 else ""), columns=["Column", *names, "Shared part"], rows=[[c, *map(float, L[i]), float(com[i])] for i, c in enumerate(cs)])], charts=[dict(title="Eigenvalues", sub="Factors above 1 are usually kept.", spec=dict(height=220, data=dict(values=[dict(i=i + 1, v=float(v)) for i, v in enumerate(ev)]), mark=dict(type="line", point=True), encoding=dict(x=dict(field="i", type="ordinal", title="Factor", axis=dict(labelAngle=0)), y=dict(field="v", type="quantitative", title="Eigenvalue"))))], est=dict(communality={c: float(com[i]) for i, c in enumerate(cs)}, kmo=kmo, bartlett=float(bart), factors=m),
                code=f"from statsmodels.multivariate.factor import Factor\nr = Factor(df[{json.dumps(cs)}].dropna(), n_factor={m}, method='ml').fit()\n" + ("r.rotate('varimax')\n" if m > 1 else "") + "print(r.loadings, r.communality)")


def kappa(d, s):
    a, b = s["a"], s["b"]
    k, lost = _need(d, [a, b], 5)
    A, B = (k[c].map(lambda v: str(_n(v))) for c in (a, b))
    L = sorted(set(A) | set(B))
    if len(L) > 30:
        raise Ask(f"These columns hold {len(L)} different values. Kappa is for two raters choosing among a few categories.")
    C = pd.crosstab(A, B).reindex(index=L, columns=L, fill_value=0).to_numpy(float)
    n = C.sum()
    P = C / n
    po, pe = float(np.trace(P)), float(P.sum(1) @ P.sum(0))
    kp = (po - pe) / (1 - pe) if pe < 1 else float("nan")
    ab = A.to_numpy() == B.to_numpy()
    fa, fb = A.value_counts(normalize=True), B.value_counts(normalize=True)
    k2 = 1 - (1 - ab.mean()) / (1 - sum(fa.get(v, 0) * fb.get(v, 0) for v in L)) if pe < 1 else float("nan")
    r, c = P.sum(1), P.sum(0)
    v = (sum(P[i, i] * (1 - (r[i] + c[i]) * (1 - kp)) ** 2 for i in range(len(L))) + (1 - kp) ** 2 * sum(P[i, j] * (c[i] + r[j]) ** 2 for i in range(len(L)) for j in range(len(L)) if i != j) - (kp - pe * (1 - kp)) ** 2) / (n * (1 - pe) ** 2)
    se = math.sqrt(max(0, v))
    word = "almost perfect" if kp > .8 else "substantial" if kp > .6 else "moderate" if kp > .4 else "fair" if kp > .2 else "slight" if kp > 0 else "no better than chance"
    return dict(title=f"Agreement between {a} and {b}", n=int(n), dropped=lost, lines=[f"They agree on **{po:.0%}** of the rows; chance alone would give {pe:.0%}.", f"Cohen's kappa is **{g(kp)}** (95% CI {g(kp - 1.96 * se)} to {g(kp + 1.96 * se)}), usually called {word}."], care=["Kappa treats every disagreement alike. For ordered categories a weighted kappa may suit better."], checks=[_check("Kappa worked out a second way", _same(kp, k2, 1e-9), "Counting row by row gives the same.")], tables=[dict(title=f"{a} (rows) against {b} (columns)", columns=["", *L], rows=[[l, *map(int, C[i])] for i, l in enumerate(L)])], charts=[], est=dict(kappa=kp, se=se), code=f"from sklearn.metrics import cohen_kappa_score\nk = df[[{json.dumps(a)}, {json.dumps(b)}]].dropna()\nprint(cohen_kappa_score(k[{json.dumps(a)}], k[{json.dumps(b)}]))")


def meta(d, s):
    from scipy import stats
    e, sc = s["effect"], s["se"]
    lab = s.get("label")
    k, lost = _need(d, [e, sc], 2)
    _num(k, e, sc)
    y, v = k[e].to_numpy(float), k[sc].to_numpy(float) ** 2
    if (v <= 0).any():
        raise Ask(f"{sc} has values of zero or below, and a standard error has to be positive.")
    w = 1 / v
    m = len(y)
    fx = float(w @ y / w.sum())
    Q = float(w @ (y - fx) ** 2)
    t2 = max(0.0, (Q - (m - 1)) / (w.sum() - (w ** 2).sum() / w.sum()))
    wr = 1 / (v + t2)
    re_ = float(wr @ y / wr.sum())
    rf, rr = _z("Fixed effect", fx, math.sqrt(1 / w.sum())), _z("Random effects", re_, math.sqrt(1 / wr.sum()))
    I2 = max(0.0, (Q - (m - 1)) / Q) if Q > 0 else 0.0
    pq = float(stats.chi2.sf(Q, m - 1))
    from statsmodels.stats.meta_analysis import combine_effects
    c = combine_effects(y, v, method_re="dl")
    ok = _same([fx, re_, t2], [c.mean_effect_fe, c.mean_effect_re, max(0, c.tau2)], 1e-7)
    names = k.index.map(lambda i: str(_n(d.loc[i, lab])) if lab else f"Row {i + 1}")
    st = [_z(nm, y[i], math.sqrt(v[i])) for i, nm in enumerate(names)]
    care = []
    checks = [_agree(ok, "statsmodels gives the same pooled effects."), _check("Studies agree with each other", pq >= .05, f"I² = {I2:.0%}, Q = {g(Q)}, {pv(pq)}.")]
    if m >= 10:
        eg = np.linalg.lstsq(np.column_stack([np.ones(m), 1 / np.sqrt(v)]), y / np.sqrt(v), rcond=None)[0]
        r = y / np.sqrt(v) - np.column_stack([np.ones(m), 1 / np.sqrt(v)]) @ eg
        X = np.column_stack([np.ones(m), 1 / np.sqrt(v)])
        se = math.sqrt((r @ r) / (m - 2) * np.linalg.inv(X.T @ X)[0, 0])
        p = float(2 * stats.t.sf(abs(eg[0] / se), m - 2))
        checks.append(_check("Small studies do not lean one way", p >= .1, f"Egger's test {pv(p)}. A lean can come from studies that were never published."))
    else:
        care.append(f"With {m} studies, whether small ones lean one way can't be tested; ten or more are needed.")
    if I2 > .5:
        care.append(f"The studies differ a good deal (I² = {I2:.0%}). The pooled figure averages over real differences, so look for why they differ.")
    pi = stats.t.ppf(.975, m - 2) * math.sqrt(t2 + rr["se"] ** 2) if m > 2 else float("nan")
    lines = [f"The pooled effect of {m} studies is **{g(rr['b'])}** (random effects, 95% CI {g(rr['lo'])} to {g(rr['hi'])}; {pv(rr['p'])}).", f"With a fixed effect it is {g(rf['b'])} ({g(rf['lo'])} to {g(rf['hi'])}).", f"**{I2:.0%}** of the variation between studies is more than chance (I²)." + (f" A new study would likely find between {g(rr['b'] - pi)} and {g(rr['b'] + pi)}." if math.isfinite(pi) else "")]
    return dict(title=f"Meta-analysis of {e}", n=m, dropped=lost, lines=lines, care=care, checks=checks, tables=[dict(title="Pooled", columns=["Model", *ZCOLS[1:]], rows=[_cells(rr), _cells(rf)]), dict(title="Studies", columns=["Study", "Effect", "Std. error", "95% CI low", "95% CI high", "Weight"], rows=[[r["name"], r["b"], r["se"], r["lo"], r["hi"], float(wr[i] / wr.sum())] for i, r in enumerate(st)])], charts=[_forest([*st[:40], rr], "Forest plot", "Lines are 95% confidence intervals. The last row is the pooled effect.", e)], main=rr, est=dict(fixed=fx, random=re_, tau2=t2, I2=I2, Q=Q),
                code=f"from statsmodels.stats.meta_analysis import combine_effects\nk = df[[{json.dumps(e)}, {json.dumps(sc)}]].dropna()\nprint(combine_effects(k[{json.dumps(e)}], k[{json.dumps(sc)}] ** 2, method_re='dl').summary_frame().tail(4))")


# ------------------------------------------------ describing
def normal(d, s):
    from scipy import stats
    y = s["y"]
    k, lost = _need(d, [y], 8)
    _num(k, y)
    x = k[y].to_numpy(float)
    if x.std() == 0:
        raise Ask(f"{y} has the same value on every row.")
    n = len(x)
    xs = x if n <= 5000 else np.random.default_rng(SEED).choice(x, 5000, replace=False)
    W, p = stats.shapiro(xs)
    k2, pk = stats.normaltest(x) if n >= 20 else (float("nan"), float("nan"))
    sk, ku = float(stats.skew(x)), float(stats.kurtosis(x))
    z = (x - x.mean()) / x.std()
    ok = _same([sk, ku], [float((z ** 3).mean()), float((z ** 4).mean() - 3)], 1e-9)
    o, r = np.sort(xs), len(xs)
    q = stats.norm.ppf((np.arange(1, r + 1) - .375) / (r + .25))
    idx = np.unique(np.linspace(0, r - 1, min(r, 400)).astype(int))
    big = n > 300
    lines = [f"Shapiro-Wilk: W = {g(float(W))}, **{pv(float(p))}**. " + (f"**{y}** is not normally distributed." if p < .05 else f"Nothing speaks against **{y}** being normally distributed."), f"Skewness {g(sk)} and excess kurtosis {g(ku)}; both are 0 for a normal distribution."]
    return dict(title=f"Is {y} normally distributed?", n=n, dropped=lost, lines=lines, care=(["With many rows this test finds departures too small to matter. Judge by the plot: points close to the line are fine for most methods."] if big and p < .05 else []) + ([f"The Shapiro-Wilk test used 5,000 random rows."] if n > 5000 else []), checks=[_check("Skewness and kurtosis worked out a second way", ok, "The definition applied directly gives the same.")], tables=[dict(title="Tests", columns=["Test", "Statistic", "p-value"], rows=[["Shapiro-Wilk", float(W), float(p)], ["D'Agostino-Pearson", float(k2), float(pk)]])],
                charts=[dict(title="Quantile-quantile plot", sub="Points on the line follow a normal distribution.", spec=dict(height=300, layer=[dict(data=dict(values=[dict(q=float(q[i]), v=float(o[i])) for i in idx]), mark=dict(type="point", filled=True, size=28, opacity=.7), encoding=dict(x=dict(field="q", type="quantitative", title="Expected from a normal distribution"), y=dict(field="v", type="quantitative", title=y, scale=dict(zero=False)))), dict(data=dict(values=[dict(q=float(a), v=float(x.mean() + a * x.std(ddof=1))) for a in (q[0], q[-1])]), mark=dict(type="line", strokeDash=[5, 4]), encoding=dict(x=dict(field="q", type="quantitative"), y=dict(field="v", type="quantitative")))]))], est=dict(W=float(W), p=float(p), skew=sk, kurt=ku), code=f"from scipy import stats\nx = df[{json.dumps(y)}].dropna()\nprint(stats.shapiro(x), stats.skew(x), stats.kurtosis(x))")


def describe(d, s):
    """Weighted averages and percentiles."""
    y, w, by = s["y"], s.get("weights"), s.get("by")
    k, lost = _need(d, [y, *([w] if w else []), *([by] if by else [])], 2)
    _num(k, y, *([w] if w else []))
    if w:
        if (k[w] < 0).any() or k[w].sum() <= 0:
            raise Ask(f"{w} can't be used as weights: it has negative values or adds up to zero.")

        def f(q):
            a, b = q[y].to_numpy(float), q[w].to_numpy(float)
            mu = float(a @ b / b.sum())
            o = np.argsort(a)
            med = float(a[o][np.searchsorted(np.cumsum(b[o]), b.sum() / 2)])
            v = float(b @ (a - mu) ** 2 / b.sum())
            ne = float(b.sum() ** 2 / (b ** 2).sum())
            se = math.sqrt(float((b ** 2) @ (a - mu) ** 2) / b.sum() ** 2 * len(a) / max(1, len(a) - 1))
            return [len(a), mu, se, med, math.sqrt(v), float(a.mean()), ne]
        G = [("All rows", f(k))] + ([(str(_n(a)), f(q)) for a, q in k.groupby(by) if q[w].sum() > 0][:40] if by else [])
        mu = G[0][1][1]
        ok = _same(mu, float(np.average(k[y], weights=k[w])), 1e-10)
        return dict(title=f"Weighted average of {y}", n=len(k), dropped=lost, lines=[f"Weighted by {w}, the average of **{y}** is **{g(mu)}** (standard error {g(G[0][1][2])}). Without weights it is {g(G[0][1][5])}.", f"The weighted median is {g(G[0][1][3])}. The weights leave the information of about {G[0][1][6]:,.0f} equally weighted rows."] + ([f"By {by}: " + "; ".join(f"{a} {g(v[1])}" for a, v in G[1:13]) + "."] if by else []), care=["If these are survey weights, the survey's strata and clusters are not taken into account in the standard error."], checks=[_check("The average worked out a second way", ok, "NumPy's weighted average gives the same.")], tables=[dict(title="Weighted figures", columns=[by or "", "Rows", "Weighted average", "Std. error", "Weighted median", "Weighted standard deviation", "Plain average", "Effective rows"], rows=[[a, *v] for a, v in G])], charts=[], est=dict(mean=mu, se=G[0][1][2], median=G[0][1][3]), code=f"import numpy as np\nk = df[[{json.dumps(y)}, {json.dumps(w)}]].dropna()\nprint(np.average(k[{json.dumps(y)}], weights=k[{json.dumps(w)}]))")
    P = [1, 5, 10, 25, 50, 75, 90, 95, 99]
    ps = sorted(set(P + [float(q) for q in s.get("ps") or []]))
    G = [("All rows", k[y].to_numpy(float))] + ([(str(_n(a)), q[y].to_numpy(float)) for a, q in k.groupby(by)][:40] if by else [])
    x = np.sort(G[0][1])

    def mine(v, p):
        h = (len(v) - 1) * p / 100
        a = int(h)
        return float(v[a] + (h - a) * (v[min(a + 1, len(v) - 1)] - v[a]))
    val = {p: float(np.percentile(x, p)) for p in ps}
    ok = _same([val[p] for p in ps], [mine(x, p) for p in ps], 1e-9)
    want = s.get("ps") or [10, 25, 50, 75, 90]
    return dict(title=f"Percentiles of {y}", n=len(k), dropped=lost, lines=[" ".join(f"{q:g}% of the rows are at or below **{g(val[float(q) if float(q) in val else q])}**." for q in want[:6]), f"The middle half lies between {g(val[25])} and {g(val[75])}."], care=[], checks=[_check("Percentiles worked out a second way", ok, "Reading them off the sorted values gives the same.")], tables=[dict(title="Percentiles", columns=[by or "", *[f"{p:g}%" for p in ps]], rows=[[a, *[float(np.percentile(v, p)) for p in ps]] for a, v in G])], charts=[], est=dict(p={f"{p:g}": val[p] for p in ps}), code=f"print(df[{json.dumps(y)}].quantile({json.dumps([p / 100 for p in ps])}))")


def partial(d, s):
    from scipy import stats
    a, b, w = s["a"], s["b"], list(s["controls"])
    k, lost = _need(d, [a, b, *w], 15)
    _num(k, a, b)
    C = np.column_stack([np.ones(len(k)), _dummies(k, w).to_numpy(float)])
    A, B = k[a].to_numpy(float), k[b].to_numpy(float)
    res = lambda v: v - C @ np.linalg.lstsq(C, v, rcond=None)[0]
    r = float(np.corrcoef(res(A), res(B))[0, 1])
    q = np.linalg.inv(np.corrcoef(np.column_stack([A, B, C[:, 1:]]).T))
    r2 = float(-q[0, 1] / math.sqrt(q[0, 0] * q[1, 1]))
    raw = float(np.corrcoef(A, B)[0, 1])
    df = len(k) - 2 - (C.shape[1] - 1)
    t = r * math.sqrt(df / (1 - r * r))
    p = float(2 * stats.t.sf(abs(t), df))
    z, se = math.atanh(r), 1 / math.sqrt(df - 1)
    lo, hi = math.tanh(z - 1.959964 * se), math.tanh(z + 1.959964 * se)
    word = "disappears" if abs(r) < .1 <= abs(raw) else "becomes weaker" if abs(r) < abs(raw) - .05 else "becomes stronger" if abs(r) > abs(raw) + .05 else "hardly changes"
    return dict(title=f"Partial correlation of {a} and {b}", n=len(k), dropped=lost, lines=[f"Allowing for {_list(w)}, **{a}** and **{b}** have a correlation of **{g(r)}** (95% CI {g(lo)} to {g(hi)}; {pv(p)}).", f"Without that it is {g(raw)}, so the link {word}."], care=["This measures straight-line links only, and a correlation does not show that one causes the other."], checks=[_check("The correlation worked out a second way", _same(r, r2, 1e-7), "The inverse of the correlation matrix gives the same.")], tables=[dict(title="Correlation", columns=["", "r", "95% CI low", "95% CI high", "p-value"], rows=[["Partial", r, lo, hi, p], ["Plain", raw, None, None, float(stats.pearsonr(A, B)[1])]])], charts=[], est=dict(r=r, raw=raw, p=p), code=f"import numpy as np, pandas as pd\nk = df.dropna(subset={json.dumps([a, b, *w])}); C = np.column_stack([np.ones(len(k)), pd.get_dummies(k[{json.dumps(w)}], drop_first=True, dtype=float)])\nr = [k[c] - C @ np.linalg.lstsq(C, k[c], rcond=None)[0] for c in {json.dumps([a, b])}]\nprint(np.corrcoef(*r)[0, 1])")


def power(d, s):
    from scipy import stats
    from statsmodels.stats.power import TTestIndPower
    T, e, n, p = TTestIndPower(), s.get("effect"), s.get("n"), s.get("power")
    if n:
        p2 = float(T.power(effect_size=e or .5, nobs1=n, alpha=.05))
    nc = lambda n, e: float(stats.nct.sf(stats.t.ppf(.975, 2 * n - 2), 2 * n - 2, e * math.sqrt(n / 2)) + stats.nct.cdf(-stats.t.ppf(.975, 2 * n - 2), 2 * n - 2, e * math.sqrt(n / 2)))
    rows, ok = [], True
    for q in sorted({.2, .5, .8, *([e] if e else [])}):
        a = math.ceil(T.solve_power(q, power=p or .8, alpha=.05) - 1e-9)
        ok = ok and nc(a, q) >= (p or .8) - 1e-4 > nc(a - 1, q) - 2e-4
        rows.append([q, {.2: "small", .5: "medium", .8: "large"}.get(q, "yours"), a, 2 * a])
    lines = []
    if n:
        lines.append(f"With **{n} rows in each group** and a true difference of {g(e or .5)} standard deviations, a two-sided t-test at the 5% level has a **{p2:.0%}** chance of finding it.")
        ok = ok and abs(p2 - nc(n, e or .5)) < 1e-6
    r = next((x for x in rows if x[0] == (e or .5)))
    lines.append(f"To find a difference of {g(r[0])} standard deviations with {(p or .8):.0%} power you need **{r[2]:,} rows in each group**, {r[3]:,} in all.")
    return dict(title="Rows needed to compare two groups", n=len(d), dropped=0, lines=lines, care=["The size of the true difference is an assumption. Use one from earlier studies or the smallest that would matter to you."], checks=[_check("Power worked out a second way", ok, "The non-central t distribution gives the same.")], tables=[dict(title=f"For {(p or .8):.0%} power, two-sided test at 5%", columns=["Difference (standard deviations)", "Usually called", "Rows in each group", "Rows in all"], rows=rows)], charts=[], est=dict(n={str(x[0]): x[2] for x in rows}, power=p2 if n else None), code=f"from statsmodels.stats.power import TTestIndPower\nprint(TTestIndPower().solve_power({r[0]}, power={p or .8}, alpha=.05))")


# ------------------------------------------------ groups and odd rows
def tree(d, s):
    from scipy.cluster import hierarchy as H
    X, lost, cs = _grid(d, s.get("cols"))
    if len(X) > 5000:
        raise Ask(f"Hierarchical clustering compares every pair of rows, which is too much for {len(X):,} rows here. Use k-means instead, or filter to 5,000 rows.")
    Z = (X - X.mean(0)) / X.std(0, ddof=0)
    L = H.linkage(Z.to_numpy(float), "ward")
    from sklearn.cluster import AgglomerativeClustering
    from sklearn.metrics import adjusted_rand_score, silhouette_score
    ks = range(2, min(9, len(X) - 1))
    sil = {q: float(silhouette_score(Z, H.fcluster(L, q, "maxclust"))) for q in ks}
    q = int(s.get("k") or max(sil, key=sil.get))
    lab = H.fcluster(L, q, "maxclust")
    lab2 = AgglomerativeClustering(q, linkage="ward").fit_predict(Z)
    ok = adjusted_rand_score(lab, lab2) > .999
    sv = float(silhouette_score(Z, lab))
    size = pd.Series(lab).value_counts().sort_values(ascending=False)
    prof = [[f"Group {i + 1}", int(c), *[float(X[lab == a][w].mean()) for w in cs]] for i, (a, c) in enumerate(size.items())]
    last = L[-min(30, len(L)):, 2][::-1]
    return dict(title=f"Hierarchical clustering into {q} groups", n=len(X), dropped=lost, lines=[f"The rows were joined step by step, the most alike first (Ward's method), and cut into **{q} groups**{'' if s.get('k') else ', the number that separates best'}.", f"Separation (silhouette) is {g(sv)}: " + ("clear groups." if sv > .5 else "some structure, with overlap." if sv > .25 else "weak, so these groups may not be real.")] + [f"**{r[0]}** ({r[1]:,} rows): " + ", ".join(f"{c} {g(v)}" for c, v in zip(cs[:5], r[2:7])) + "." for r in prof[:8]], care=["This method always returns groups, whether or not there are any."] + (["The groups overlap a good deal."] if sv <= .25 else []), checks=[_check("Groups worked out a second way", ok, "scikit-learn's own version puts every row in the same group.")], tables=[dict(title="Averages by group", columns=["Group", "Rows", *cs], rows=prof), dict(title="Separation by number of groups", columns=["Groups", "Silhouette"], rows=[[a, b] for a, b in sil.items()])],
                charts=[dict(title="Distance at the last joins", sub="A big step down after a number of groups suggests stopping there.", spec=dict(height=220, data=dict(values=[dict(k=i + 1, d=float(v)) for i, v in enumerate(last[:15])]), mark=dict(type="line", point=True), encoding=dict(x=dict(field="k", type="ordinal", title="Groups", axis=dict(labelAngle=0)), y=dict(field="d", type="quantitative", title="Distance joined"))))], est=dict(k=q, silhouette=sv), code=f"from scipy.cluster import hierarchy as H\nX = df[{json.dumps(cs)}].dropna(); Z = (X - X.mean()) / X.std(ddof=0)\nprint(__import__('pandas').Series(H.fcluster(H.linkage(Z, 'ward'), {q}, 'maxclust')).value_counts())")


def _grid(d, cols):
    cs = [c for c in (cols or [c for c in d.columns if _isnum(d[c])]) if c in d.columns]
    k, lost = _need(d, cs, 10) if cs else (None, 0)
    cs = [c for c in cs if _isnum(k[c]) and k[c].std() > 0] if k is not None else []
    if len(cs) < 1:
        raise Ask("This needs number columns that vary.")
    return k[cs], lost, cs


def odd(d, s):
    from sklearn.ensemble import IsolationForest
    X, lost, cs = _grid(d, s.get("cols"))
    share = float(s.get("share") or .02)
    go = lambda seed: -IsolationForest(n_estimators=300, random_state=seed, n_jobs=1).fit(X.to_numpy(float)).score_samples(X.to_numpy(float))
    a, b = go(SEED), go(SEED + 1)
    m = max(1, min(int(round(share * len(X))), 200))
    top, top2 = np.argsort(-a)[:m], set(np.argsort(-b)[:m])
    same = len(set(top) & top2) / m
    Z = (X - X.median()) / (1.4826 * (X - X.median()).abs().median()).replace(0, np.nan).fillna(X.std())
    why = lambda i: ", ".join(f"{c} {g(float(X.iloc[i][c]))}" for c in Z.iloc[i].abs().sort_values(ascending=False).index[:3])
    rows = [[int(X.index[i]) + 1, float(a[i]), why(i)] for i in top[:50]]
    return dict(title=f"Unusual rows in {len(cs)} column{'s' if len(cs) > 1 else ''}", n=len(X), dropped=lost, seed=SEED, lines=[f"The **{m}** most unusual of {len(X):,} rows ({m / len(X):.1%}) are listed, found by an isolation forest: rows that few random splits set apart from the rest.", f"The most unusual is row **{rows[0][0]}** ({rows[0][2]})."], care=[f"The {share:.0%} is a choice, not a finding: there is always a most unusual row. Unusual is not wrong, so look at each before removing any."], checks=[_check("Repeated with other random draws", same >= .7, f"{same:.0%} of the same rows come out again.")], tables=[dict(title="Most unusual rows", columns=["Row", "Score (higher is more unusual)", "What stands out"], rows=rows)], charts=[], est=dict(rows=[r[0] for r in rows], same=same), code=f"import numpy as np\nfrom sklearn.ensemble import IsolationForest\nX = df[{json.dumps(cs)}].dropna()\ns = -IsolationForest(n_estimators=300, random_state={SEED}).fit(X.to_numpy()).score_samples(X.to_numpy())\nprint(X.index[np.argsort(-s)[:10]].to_list())")


# ------------------------------------------------ one measure over time
def _line(d, s, least=20):
    y, t = s["y"], s.get("time")
    k, lost = _need(d, [y, *([t] if t else [])], least)
    _num(k, y)
    note = ""
    if t:
        if k[t].duplicated().any():
            k = k.groupby(t, as_index=False)[y].agg(s.get("agg") or "mean")
            note = f"Rows with the same {t} were {'added up' if s.get('agg') == 'sum' else 'averaged'}, leaving {len(k):,} points."
        k = k.sort_values(t)
    if len(k) < least:
        raise Ask(f"There are {len(k)} points in time, and this needs at least {least}.")
    v = k[y].to_numpy(float)
    if np.std(v) == 0:
        raise Ask(f"{y} never changes, so there is nothing to analyse over time.")
    idx = k[t] if t else pd.Series(np.arange(1, len(k) + 1))
    per, gap = None, ""
    if t and pd.api.types.is_datetime64_any_dtype(idx):
        dd = idx.diff().dt.days.dropna()
        md = float(dd.median())
        per = 7 if md == 1 else 12 if 28 <= md <= 31 else 4 if 89 <= md <= 92 else 52 if md == 7 else None
        lim = {7: 1, 12: 31, 4: 92, 52: 7}.get(per, md)
        if (dd > lim * 1.5).any():
            gap = f"There are {int((dd > lim * 1.5).sum())} gaps in {t}. The points are treated as evenly spaced."
    lab = [_n(a) if not isinstance(a, pd.Timestamp) else a.strftime("%Y-%m-%d") for a in idx]
    return y, t, v, lab, idx, per, lost, [x for x in (note, gap) if x]


def stationary(d, s):
    from statsmodels.tsa.stattools import adfuller, kpss
    y, t, v, lab, idx, per, lost, notes = _line(d, s)
    a = adfuller(v, autolag="AIC")
    lag, n = int(a[2]), len(v)
    dv = np.diff(v)
    m = n - 1 - lag
    X = np.column_stack([np.ones(m), v[lag:-1], *[dv[lag - j: n - 1 - j] for j in range(1, lag + 1)]])
    Y = dv[lag:]
    b, *_ = np.linalg.lstsq(X, Y, rcond=None)
    e = Y - X @ b
    st = float(b[1] / math.sqrt(e @ e / (m - X.shape[1]) * np.linalg.inv(X.T @ X)[1, 1]))
    k = kpss(v, regression="c", nlags="auto")
    d1 = adfuller(dv, autolag="AIC") if n > 25 and np.std(dv) > 0 else None
    ad, kp = a[1] < .05, k[1] < .05
    verdict = "looks stationary" if ad and not kp else "does not look stationary" if kp and not ad else "is unclear: the two tests disagree" if ad and kp else "is unclear: neither test is decisive"
    return dict(title=f"Is {y} stationary?", n=n, dropped=lost, lines=[f"**{y}** {verdict}.", f"Augmented Dickey-Fuller: {g(float(a[0]))}, {pv(float(a[1]))} with {lag} lags. A small p-value speaks for stationary.", f"KPSS: {g(float(k[0]))}, {'p ≤ 0.01' if k[1] <= .01 else 'p ≥ 0.10' if k[1] >= .1 else pv(float(k[1]))}. A small p-value speaks against it."] + ([f"The change from one point to the next is {'stationary' if d1[1] < .05 else 'not clearly stationary either'} ({pv(float(d1[1]))})."] if d1 is not None and not (ad and not kp) else []), care=notes + (["Two series that both drift can look related by accident. Work with changes, or test for cointegration."] if not (ad and not kp) else []), checks=[_check("The Dickey-Fuller statistic worked out a second way", _same(st, a[0], 1e-6), "The regression behind it, fitted directly, gives the same.")], tables=[dict(title="Tests", columns=["Test", "Statistic", "p-value", "Lags"], rows=[["Augmented Dickey-Fuller", float(a[0]), float(a[1]), lag], ["KPSS", float(k[0]), float(k[1]), int(k[2])]])], charts=[_series(lab, v, y, t)], est=dict(adf=float(a[0]), p=float(a[1]), kpss=float(k[0])), code=f"from statsmodels.tsa.stattools import adfuller, kpss\nx = df{f'.sort_values({json.dumps(t)})' if t else ''}[{json.dumps(y)}].dropna()\nprint(adfuller(x), kpss(x, nlags='auto'))")


def _series(lab, v, y, t, more=None, sub=""):
    dt = isinstance(lab[0], str)
    pts = [dict(x=a, y=float(b), s=y) for a, b in zip(lab, v)]
    if len(pts) > 1500:
        pts = [pts[i] for i in np.unique(np.linspace(0, len(pts) - 1, 1500).astype(int))]
    for nm, q in (more or {}).items():
        pts += [dict(x=a, y=float(b), s=nm) for a, b in zip(lab, q) if b is not None and math.isfinite(b)]
    return dict(title=f"{y} over time", sub=sub, spec=dict(height=260, data=dict(values=pts), mark=dict(type="line", strokeWidth=1.8), encoding=dict(x=dict(field="x", type="temporal" if dt else "quantitative", title=t or "Row", scale=dict(zero=False) if not dt else {}), y=dict(field="y", type="quantitative", title=y, scale=dict(zero=False)), color=dict(field="s", type="nominal", title=None, legend=dict(orient="top") if more else None))))


def acf(d, s):
    from scipy import stats
    from statsmodels.tsa.stattools import acf as A, pacf as P
    y, t, v, lab, idx, per, lost, notes = _line(d, s)
    n = len(v)
    L = int(s.get("lags") or min(max(10, (per or 0) * 2), n // 2 - 1, 40))
    r, q = A(v, nlags=L, fft=False), P(v, nlags=min(L, n // 2 - 1), method="ywm")
    c = v - v.mean()
    r2 = np.array([1.0] + [float(c[:-j] @ c[j:] / (c @ c)) for j in range(1, L + 1)])
    m = min(10, n // 5, L)
    Q = n * (n + 2) * float(sum(r2[j] ** 2 / (n - j) for j in range(1, m + 1)))
    p = float(stats.chi2.sf(Q, m))
    lim = 1.959964 / math.sqrt(n)
    out = [j for j in range(1, L + 1) if abs(r[j]) > lim]
    vals = [dict(l=j, v=float(r[j]), k="Autocorrelation") for j in range(1, L + 1)] + [dict(l=j, v=float(q[j]), k="Partial autocorrelation") for j in range(1, len(q))]
    return dict(title=f"Autocorrelation of {y}", n=n, dropped=lost, lines=[f"A value of **{y}** and the one before it have a correlation of **{g(float(r[1]))}**.", f"Ljung-Box test over {m} lags: Q = {g(Q)}, **{pv(p)}**. " + ("The values depend on earlier ones." if p < .05 else "The values look independent of earlier ones."), f"Lags outside what chance would give: {_list(out[:12])}{' and more' if len(out) > 12 else ''}." if out else "No lag stands out from chance."] + ([f"At lag {per}, one full season, it is {g(float(r[per]))}."] if per and per <= L else []), care=notes + (["A series that drifts has high autocorrelation at every lag. Look at its changes too."] if len(out) > L * .7 else []) + (["Ordinary regression errors are too small for such data. Use standard errors that allow for it."] if p < .05 else []), checks=[_check("Autocorrelations worked out a second way", _same(r, r2, 1e-8), "The definition applied directly gives the same.")], tables=[dict(title="By lag", columns=["Lag", "Autocorrelation", "Partial autocorrelation"], rows=[[j, float(r[j]), float(q[j]) if j < len(q) else None] for j in range(1, L + 1)])], charts=[dict(title="Correlation with earlier values", sub=f"Bars beyond ±{lim:.2f} are more than chance.", spec=dict(height=240, data=dict(values=vals), mark="bar", encoding=dict(x=dict(field="l", type="ordinal", title="Lag", axis=dict(labelAngle=0, labelOverlap=True)), y=dict(field="v", type="quantitative", title="Correlation"), color=dict(field="k", type="nominal", title=None, legend=dict(orient="top")), xOffset=dict(field="k"))))], est=dict(r1=float(r[1]), Q=Q, p=p), code=f"from statsmodels.tsa.stattools import acf, pacf\nx = df{f'.sort_values({json.dumps(t)})' if t else ''}[{json.dumps(y)}].dropna()\nprint(acf(x, nlags={L}), pacf(x, nlags={L}))")


def seasons(d, s):
    from statsmodels.tsa.seasonal import STL
    y, t, v, lab, idx, per, lost, notes = _line(d, s)
    P = int(s.get("period") or per or 0)
    if P < 2:
        raise Ask(f"How many points make one season of {y}? For example 12 for monthly data: seasonal decomposition of {y} with period 12.")
    if len(v) < 2 * P + 1:
        raise Ask(f"There are {len(v)} points, and at least two full seasons ({2 * P + 1}) are needed.")
    r = STL(v, period=P, robust=True).fit()
    T, S, R = r.trend, r.seasonal, r.resid
    st, ss = max(0, 1 - np.var(R) / np.var(T + R)), max(0, 1 - np.var(R) / np.var(S + R))
    ok = _same(T + S + R, v, 1e-8)
    avg = [float(np.mean(S[i::P])) for i in range(P)]
    is_m = P == 12 and t and pd.api.types.is_datetime64_any_dtype(idx)
    nm = [pd.Timestamp(2000, (idx.iloc[i].month), 1).strftime("%B") for i in range(P)] if is_m else [f"Position {i + 1}" for i in range(P)]
    hi, lo = int(np.argmax(avg)), int(np.argmin(avg))
    n = len(v)
    a, b = float(T[0]), float(T[-1])
    w = lambda q: "strong" if q > .64 else "clear" if q > .3 else "weak"
    return dict(title=f"Trend and season of {y}", n=n, dropped=lost, lines=[f"The trend goes from **{g(a)}** to **{g(b)}** and is {w(st)} ({g(float(st))} on a scale from 0 to 1).", f"The season of {P} points is {w(ss)} ({g(float(ss))}). It is highest at **{nm[hi]}** ({avg[hi]:+.3g}) and lowest at **{nm[lo]}** ({avg[lo]:+.3g})."], care=notes, checks=[_check("Parts add up, worked out a second way", ok, "Trend, season and remainder add up to the data at every point.")], tables=[dict(title="Average season", columns=["", "Above or below the trend"], rows=[[a_, b_] for a_, b_ in zip(nm, avg)])] if P <= 60 else [], charts=[_series(lab, v, y, t, {"Trend": T}, "The data and its trend."), dict(title="The season", sub="How far each position lies above or below the trend, on average.", spec=dict(height=220, data=dict(values=[dict(i=i, n=a_, v=b_) for i, (a_, b_) in enumerate(zip(nm, avg))]), mark="bar", encoding=dict(x=dict(field="n", type="nominal", sort=dict(field="i"), title=None), y=dict(field="v", type="quantitative", title=y))))], est=dict(trend=float(st), season=float(ss), avg=avg), code=f"from statsmodels.tsa.seasonal import STL\nx = df{f'.sort_values({json.dumps(t)})' if t else ''}[{json.dumps(y)}].dropna().to_numpy()\nr = STL(x, period={P}, robust=True).fit()\nprint(r.trend[-1], r.seasonal[-{P}:])")


def arima(d, s):
    from statsmodels.tsa.statespace.sarimax import SARIMAX
    from statsmodels.tsa.holtwinters import ExponentialSmoothing
    from statsmodels.tsa.stattools import kpss
    y, t, v, lab, idx, per, lost, notes = _line(d, s, 24)
    n, H = len(v), int(s.get("h") or 6)
    if s.get("unit") and per:                                               # "the next 2 years" of monthly data is 24 points
        days = {"day": 1, "week": 7, "month": 30.4, "quarter": 91.3, "year": 365.25}
        H = max(1, round(H * days[s["unit"]] / {7: 1, 12: 30.4, 4: 91.3, 52: 7}[per]))
    if H > max(4, n // 2):
        raise Ask(f"Forecasting {H} points from {n} is too far ahead. Ask for {n // 3} or fewer.")
    if n > 3000:
        v, lab, idx, n = v[-3000:], lab[-3000:], idx.iloc[-3000:], 3000
        notes.append("The last 3,000 points were used.")
    P = int(s.get("period") or per or 0)
    P = P if P > 1 and n >= 3 * P and P <= 24 else 0
    ets = s.get("kind") == "ets"

    def order(z):
        D = 0
        if P:
            from statsmodels.tsa.seasonal import STL
            r = STL(z, period=P, robust=True).fit()
            D = int(max(0, 1 - np.var(r.resid) / np.var(r.seasonal + r.resid)) > .64)
        w, dd = z[P:] - z[:-P] if D else z, 0
        while dd < 2 and np.std(w) > 0 and len(w) > 12 and kpss(w, nlags="auto")[1] < .05:
            w, dd = np.diff(w), dd + 1
        return dd, D

    def sar(z, od, sd, **q):
        return SARIMAX(z, order=od, seasonal_order=(*sd, P) if P else (0, 0, 0, 0), trend="c" if od[1] + (sd[1] if P else 0) == 0 else None, enforce_stationarity=True, enforce_invertibility=True).fit(disp=0, maxiter=200, **q)
    if ets:
        best = None
        for tr in (None, "add"):
            for se in ((None, "add") if P else (None,)):
                m = ExponentialSmoothing(v, trend=tr, damped_trend=bool(tr), seasonal=se, seasonal_periods=P if se else None, initialization_method="estimated").fit()
                if best is None or m.aicc < best[0]:
                    best = (m.aicc, m, tr, se)
        _, m, tr, se = best
        make = lambda z: ExponentialSmoothing(z, trend=tr, damped_trend=bool(tr), seasonal=se, seasonal_periods=P if se else None, initialization_method="estimated").fit()
        name = "Exponential smoothing" + (", damped trend" if tr else "") + (f", season of {P}" if se else "")
        f = np.asarray(m.forecast(H))
        try:
            sim = np.asarray(m.simulate(H, repetitions=2000, error="add", random_errors="bootstrap", random_state=SEED))
        except TypeError:                                                   # newer statsmodels names it rng
            sim = np.asarray(m.simulate(H, repetitions=2000, error="add", random_errors="bootstrap", rng=np.random.default_rng(SEED)))
        lo, hi = np.percentile(sim, 2.5, axis=1), np.percentile(sim, 97.5, axis=1)
        lv, al = v[0], m.params["smoothing_level"]
        res, npar = np.asarray(m.resid), len([q for q in m.params if m.params[q] is not None])
        l, bt = float(m.params["initial_level"]), float(m.params.get("initial_trend") or 0) if tr else 0.0
        S = list(np.asarray(m.params["initial_seasons"], float)) if se else []
        be, ph, ga = (float(m.params["smoothing_trend"]), float(m.params["damping_trend"])) if tr else (0.0, 1.0), None, float(m.params["smoothing_seasonal"]) if se else 0.0
        be, ph = be if isinstance(be, tuple) else (be, 1.0)
        for i, z in enumerate(v):                                           # the smoothing equations, written out
            sn = S[i] if se else 0.0
            pl = l + ph * bt
            nl = al * (z - sn) + (1 - al) * pl
            bt = be * (nl - l) + (1 - be) * ph * bt if tr else 0.0
            if se:
                S.append(ga * (z - pl) + (1 - ga) * sn)
            l = nl
        f2, acc = [], 0.0
        for h in range(1, H + 1):
            acc += ph ** h
            f2.append(l + acc * bt + (S[n + (h - 1) % P] if se else 0.0))
        chk = _check("The forecast worked out a second way", _same(f, f2, 1e-5), "The smoothing equations, run step by step, give the same.")
    else:
        dd, D = order(v)
        best, tried = None, 0
        sg = [(0, D, 0), (0, D, 1), (1, D, 0)] if P else [(0, 0, 0)]
        for a in range(3):
            for b in range(3):
                for q in sg:
                    try:
                        m = sar(v, (a, dd, b), q)
                        tried += 1
                    except Exception:
                        continue
                    if np.isfinite(m.aicc) and (best is None or m.aicc < best[0] - 1e-9):
                        best = (m.aicc, m, (a, dd, b), q)
        if best is None:
            raise Ask("No ARIMA model could be fitted to this series.")
        _, m, od, q = best
        make = lambda z: sar(z, od, q)
        name = f"ARIMA({od[0]},{od[1]},{od[2]})" + (f"({q[0]},{q[1]},{q[2]})[{P}]" if P and any(q) else "")
        g_ = m.get_forecast(H)
        f, ci = np.asarray(g_.predicted_mean), np.asarray(g_.conf_int(alpha=.05))
        lo, hi = ci[:, 0], ci[:, 1]
        try:
            m2 = sar(v, od, q, method="powell")
            f3 = np.asarray(m2.forecast(H))
            ok = m2.llf <= m.llf + .05 or bool(np.all(np.abs(f3 - f) < .1 * (hi - lo)))
            chk = _check("The model fitted a second way", ok, "Another search for the best values does not improve on it.")
        except Exception:
            chk = _check("The model fitted a second way", None, "The second search did not finish.")
        res = np.asarray(m.resid)[max(od[1] + (q[1] * P if P else 0), 1):]
        npar = od[0] + od[2] + (q[0] + q[2] if P else 0)
    cut = max(4, min(n // 5, max(H, P or 0)))
    tr_, te = v[:-cut], v[-cut:]
    try:
        pf = np.asarray(make(tr_).forecast(cut))
        mae = float(np.mean(np.abs(te - pf)))
    except Exception:
        mae = float("nan")
    nv = np.array([tr_[-P + (i % P)] for i in range(cut)]) if P else np.full(cut, tr_[-1])
    base = float(np.mean(np.abs(te - nv)))
    from scipy import stats
    e = res - res.mean()
    L = min(10, len(e) // 5)
    Q = len(e) * (len(e) + 2) * float(sum((e[:-j] @ e[j:] / (e @ e)) ** 2 / (len(e) - j) for j in range(1, L + 1)))
    pq = float(stats.chi2.sf(Q, max(1, L - npar)))
    if isinstance(idx.iloc[0], pd.Timestamp):
        dl = float(idx.diff().dt.days.median())
        off = {12: pd.DateOffset(months=1), 4: pd.DateOffset(months=3)}.get(per) or pd.Timedelta(days=max(1, dl))
        fut = [(idx.iloc[-1] + off * (i + 1)).strftime("%Y-%m-%d") for i in range(H)]
    else:
        st = float(pd.Series(idx).diff().median())
        fut = [_n(float(idx.iloc[-1]) + st * (i + 1)) for i in range(H)]
    fut = [int(a) if isinstance(a, float) and a.is_integer() else a for a in fut]
    better = math.isfinite(mae) and mae < base
    checks = [chk, _check("Better than repeating the last " + ("season" if P else "value"), better if math.isfinite(mae) else None, f"On the last {cut} points, held back, the average miss is {g(mae)} against {g(base)}."), _check("Nothing left in the errors", pq >= .05, f"Ljung-Box test {pv(pq)}.")]
    care = notes + ["A forecast carries the past forward. It knows nothing of events that have not happened yet."] + ([f"On held-back data this model did no better than repeating the last {'season' if P else 'value'}, so give it little weight."] if math.isfinite(mae) and not better else [])
    pts = [dict(x=a, y=float(b)) for a, b in list(zip(lab, v))[-400:]]
    fp = [dict(x=lab[-1], y=float(v[-1]), lo=float(v[-1]), hi=float(v[-1]))] + [dict(x=a, y=float(f[i]), lo=float(lo[i]), hi=float(hi[i])) for i, a in enumerate(fut)]
    X = dict(field="x", type="temporal" if isinstance(lab[0], str) else "quantitative", title=t or "Row")
    if not isinstance(lab[0], str):
        X["scale"] = dict(zero=False)
    code = (f"from statsmodels.tsa.holtwinters import ExponentialSmoothing\nm = ExponentialSmoothing(x, trend={tr!r}, damped_trend={bool(tr)}, seasonal={se!r}, seasonal_periods={P if se else None}, initialization_method='estimated').fit()" if ets else f"from statsmodels.tsa.statespace.sarimax import SARIMAX\nm = SARIMAX(x, order={od}, seasonal_order={(*q, P) if P else (0, 0, 0, 0)}, trend={'c' if od[1] + (q[1] if P else 0) == 0 else None!r}).fit(disp=0)")
    return dict(title=f"Forecast of {y}: {name}", n=n, dropped=lost, seed=SEED if ets else None, lines=[f"Next: **{g(float(f[0]))}** at {fut[0]} (95% interval {g(float(lo[0]))} to {g(float(hi[0]))}). After {H} points: **{g(float(f[-1]))}** at {fut[-1]} ({g(float(lo[-1]))} to {g(float(hi[-1]))}).", f"{'This version fits best' if ets else f'Of {tried} ARIMA models tried, this one fits best'} for its size (AICc)."], care=care, checks=checks, tables=[dict(title="Forecast", columns=[t or "Row", "Forecast", "95% low", "95% high"], rows=[[a, float(f[i]), float(lo[i]), float(hi[i])] for i, a in enumerate(fut)])],
                charts=[dict(title=f"{y} and its forecast", sub="The band is the 95% interval.", spec=dict(height=300, layer=[dict(data=dict(values=pts), mark=dict(type="line", strokeWidth=1.8), encoding=dict(x=X, y=dict(field="y", type="quantitative", title=y, scale=dict(zero=False)))), dict(data=dict(values=fp), mark=dict(type="area", opacity=.2), encoding=dict(x=X, y=dict(field="lo", type="quantitative"), y2=dict(field="hi"))), dict(data=dict(values=fp), mark=dict(type="line", strokeDash=[6, 4], strokeWidth=2), encoding=dict(x=X, y=dict(field="y", type="quantitative")))]))], est=dict(f=[float(a) for a in f], lo=[float(a) for a in lo], hi=[float(a) for a in hi], mae=mae, naive=base, name=name), code=f"x = df{f'.sort_values({json.dumps(t)})' if t else ''}[{json.dumps(y)}].dropna().to_numpy()\n{code}\nprint(m.forecast({H}))")


METHODS.update(count=count, quantile=quantile, huber=huber, wls=wls, terms=terms, mixed=mixed, margins=margins, multi=multi, anova=anova, tables2=tables2, paired=paired, ranks=ranks, rd=rd, weighting=weighting, km=km, cox=cox, alpha=alpha, factor=factor, kappa=kappa, meta=meta, normal=normal, describe=describe, partial=partial, power=power, tree=tree, odd=odd, stationary=stationary, acf=acf, seasons=seasons, arima=arima)
