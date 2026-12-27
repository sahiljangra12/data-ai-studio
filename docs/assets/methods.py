# Data AI Studio: methods beyond a regression, run on the open table in the browser (py-worker.js) and, unchanged, by
# tools/data-ai-studio/check_methods.py under ordinary Python against linearmodels, statsmodels and scikit-learn.
#
# run(df, spec) -> a plain dict that is the whole result: tables, charts (Vega-Lite), sentences, diagnostics, and `checks`,
# where the main figures are worked out a second time in another way. The words on the page are made from this object only.
# spec["method"]: iv, did, match, bootstrap, kmeans, pca, cv, missing, robust, diagnose, violin.
import json
import math
import warnings

import numpy as np
import pandas as pd

SEED = 20261224


class Ask(Exception):
    """The request can't be done as asked; the text is shown to the person."""


def _n(v):
    if v is None or (isinstance(v, (float, np.floating)) and not math.isfinite(v)):
        return None
    if isinstance(v, (np.bool_, bool)):
        return bool(v)
    if isinstance(v, (np.integer, int)):
        return int(v)
    if isinstance(v, (np.floating, float)):
        return float(v)
    if isinstance(v, pd.Timestamp):
        return v.strftime("%Y-%m-%d")
    return v


def _clean(o):
    if isinstance(o, dict):
        return {str(k): _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple, np.ndarray, pd.Index)):
        return [_clean(v) for v in o]
    return _n(o)


def g(x):
    if x is None or not math.isfinite(x):
        return "not available"
    a = abs(x)
    if a != 0 and a < 0.0001:
        return f"{x:.2e}"
    return f"{x:,.0f}" if a >= 10000 else f"{x:,.1f}" if a >= 1000 else f"{x:.2f}" if a >= 10 else f"{x:.3f}" if a >= 0.1 else f"{x:.4f}"


def pv(p):
    return "p not available" if p is None or not math.isfinite(p) else "p < 0.001" if p < 0.001 else f"p = {p:.3f}"


def _isnum(s):
    return pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s)


def _dummies(d, cols):
    """Columns as numbers: categories become 0/1 columns without their first level."""
    parts = []
    for c in cols:
        s = d[c]
        if _isnum(s):
            parts.append(s.astype(float).rename(c))
        elif pd.api.types.is_datetime64_any_dtype(s):
            raise Ask(f"{c} is a date. Use a number or a category as a control, or turn the date into a year first.")
        else:
            k = s.astype(str)
            if k.nunique() > 30:
                raise Ask(f"{c} has {k.nunique()} different values, too many to use as a control. Choose another column.")
            x = pd.get_dummies(k, prefix=c, prefix_sep="=", drop_first=True, dtype=float)
            parts.append(x)
    return pd.concat(parts, axis=1) if parts else pd.DataFrame(index=d.index)


def _need(d, cols, least=20):
    cols = list(dict.fromkeys(cols))
    for c in cols:
        if c not in d.columns:
            raise Ask(f"There is no column called {c}.")
    k = d[cols].replace([np.inf, -np.inf], np.nan).dropna()
    if len(k) < least:
        raise Ask(f"Only {len(k)} rows have a value in every column this needs, and at least {least} are required.")
    return k, len(d) - len(k)


def _binary(s, treated=None, what="treated group"):
    """A two-valued column as 0/1, and the value that is 1."""
    v = sorted(pd.unique(s), key=lambda x: str(x))
    if len(v) != 2:
        raise Ask(f"{s.name} has {len(v)} different values. This method needs a column with exactly two, such as yes and no.")
    if treated is not None:
        one = next((x for x in v if str(x).lower() == str(treated).lower()), None)
        if one is None:
            raise Ask(f"{treated} is not a value of {s.name}. Its values are {v[0]} and {v[1]}.")
    elif _isnum(s):
        one = max(v)
    else:
        yes = [x for x in v if str(x).strip().lower() in ("yes", "y", "true", "treated", "treatment", "treat", "exposed", "intervention", "program", "1", "after", "post", "case")]
        if len(yes) != 1:
            raise Ask(f"Which value of {s.name} is the {what}: {v[0]} or {v[1]}?")
        one = yes[0]
    return (s == one).astype(float), one, [x for x in v if x != one][0]


def _ols(y, X, groups=None, robust=True):
    """Least squares by QR with HC1 or clustered errors. Returns b, se, dof, resid."""
    q, r = np.linalg.qr(X)
    if np.min(np.abs(np.diag(r))) < 1e-9 * max(1.0, np.max(np.abs(np.diag(r)))):
        raise Ask("Two of these columns carry the same information, so the model has no single answer. Leave one of them out.")
    b = np.linalg.solve(r, q.T @ y)
    e = y - X @ b
    ri = np.linalg.inv(r)
    bread = ri @ ri.T
    n, k = X.shape
    if groups is not None:
        u, inv = np.unique(groups, return_inverse=True)
        G = len(u)
        s = np.zeros((G, k))
        np.add.at(s, inv, X * e[:, None])
        meat, adj, dof = s.T @ s, G / (G - 1) * (n - 1) / (n - k), G - 1
    elif robust:
        meat, adj, dof = (X * (e ** 2)[:, None]).T @ X, n / (n - k), n - k
    else:
        meat, adj, dof = X.T @ X * (e @ e / (n - k)), 1.0, n - k
    V = bread @ meat @ bread * adj
    return b, np.sqrt(np.diag(V)), dof, e, V


def _row(name, b, se, dof):
    from scipy import stats
    t = b / se if se > 0 else float("nan")
    q = stats.t.ppf(0.975, dof)
    return {"name": name, "b": float(b), "se": float(se), "t": float(t), "p": float(2 * stats.t.sf(abs(t), dof)), "lo": float(b - q * se), "hi": float(b + q * se)}


COLS = ["Variable", "Estimate", "Std. error", "t", "p-value", "95% CI low", "95% CI high"]
_cells = lambda r: [r["name"], r["b"], r["se"], r["t"], r["p"], r["lo"], r["hi"]]


def _same(a, b, tol=1e-6):
    a, b = np.atleast_1d(np.asarray(a, float)), np.atleast_1d(np.asarray(b, float))
    return bool(np.all(np.abs(a - b) <= tol * np.maximum(1e-9, np.maximum(np.abs(a), np.abs(b))) + 1e-12))


def _check(name, ok, detail):
    return {"name": name, "ok": None if ok is None else bool(ok), "detail": detail}


def _forest(rows, title, sub, xt):
    d = [{"name": r["name"], "b": r["b"], "lo": r["lo"], "hi": r["hi"], "i": i} for i, r in enumerate(rows)]
    y = {"field": "name", "type": "nominal", "sort": {"field": "i"}, "title": None, "axis": {"labelLimit": 220}}
    return {"title": title, "sub": sub, "spec": {"height": {"step": 34}, "data": {"values": d}, "layer": [
        {"data": {"values": [{"z": 0}]}, "mark": {"type": "rule", "strokeDash": [4, 3], "opacity": .6}, "encoding": {"x": {"field": "z", "type": "quantitative"}}},
        {"mark": {"type": "rule", "strokeWidth": 2.5}, "encoding": {"y": y, "x": {"field": "lo", "type": "quantitative", "title": xt}, "x2": {"field": "hi"}}},
        {"mark": {"type": "point", "filled": True, "size": 80, "opacity": 1}, "encoding": {"y": y, "x": {"field": "b", "type": "quantitative"}, "tooltip": [{"field": "name", "title": " "}, {"field": "b", "title": "Estimate", "format": ",.4~r"}, {"field": "lo", "title": "95% low", "format": ",.4~r"}, {"field": "hi", "title": "95% high", "format": ",.4~r"}]}}]}}


def _list(xs):
    xs = [str(x) for x in xs]
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " and " + xs[-1]


# ---------------------------------------------------------------- instrumental variables
def iv(d, s):
    from scipy import stats
    y, x, z, w = s["y"], s["x"], list(s["z"]), list(s.get("controls") or [])
    if x in z or y in z:
        raise Ask("The instrument has to be a different column from the outcome and the predictor.")
    cl = s.get("cluster")
    k, lost = _need(d, [y, x, *z, *w, *([cl] if cl else [])], 30)
    for c in (y, x):
        if not _isnum(k[c]):
            raise Ask(f"{c} holds categories. Two-stage least squares needs numbers for the outcome and the predictor.")
    Y, W, Z1 = k[y].to_numpy(float), _dummies(k, w), _dummies(k, z)
    one = np.ones((len(k), 1))
    W0 = np.hstack([one, W.to_numpy(float)])
    Z = np.hstack([W0, Z1.to_numpy(float)])
    X = np.hstack([W0, k[[x]].to_numpy(float)])
    names = ["Constant", *W.columns, x]
    groups = k[cl].to_numpy() if cl else None
    n, p = X.shape
    q, _r = np.linalg.qr(Z)
    if np.min(np.abs(np.diag(_r))) < 1e-9 * np.max(np.abs(np.diag(_r))):
        raise Ask("The instrument carries the same information as another column in the model, so it can't be used.")
    Xh = q @ (q.T @ X)
    A = np.linalg.inv(Xh.T @ X)
    b = A @ (Xh.T @ Y)
    e = Y - X @ b
    if groups is not None:
        u, inv = np.unique(groups, return_inverse=True)
        G = len(u)
        S = np.zeros((G, p))
        np.add.at(S, inv, Xh * e[:, None])
        meat, adj, dof = S.T @ S, G / (G - 1) * (n - 1) / (n - p), G - 1
    else:
        meat, adj, dof = (Xh * (e ** 2)[:, None]).T @ Xh, n / (n - p), n - p
    se = np.sqrt(np.diag(A @ meat @ A.T) * adj)
    rows = [_row(nm, b[i], se[i], dof) for i, nm in enumerate(names)]
    main = rows[-1]
    # first stage: do the instruments move the predictor?
    m = Z1.shape[1]
    bf, _, dff, ef, Vf = _ols(k[x].to_numpy(float), Z, groups)
    bz = bf[-m:]
    F = float(bz @ np.linalg.solve(Vf[-m:, -m:], bz) / m)
    pF = float(stats.f.sf(F, m, dff))
    # is ordinary least squares different? (Durbin-Wu-Hausman, by adding the first-stage residual)
    bh, sh, dh, _, _ = _ols(Y, np.hstack([X, ef[:, None]]), groups)
    ph = float(2 * stats.t.sf(abs(bh[-1] / sh[-1]), dh))
    bo, so, do, _, _ = _ols(Y, X, groups)
    ols = _row(f"{x}, ordinary least squares", bo[-1], so[-1], do)
    # the same estimate by running the two stages one after the other with another solver
    f1 = Z @ np.linalg.lstsq(Z, k[x].to_numpy(float), rcond=None)[0]
    b2 = np.linalg.lstsq(np.hstack([W0, f1[:, None]]), Y, rcond=None)[0]
    checks = [_check("Estimates worked out a second way", _same(b, b2, 1e-6), "The two stages were run one after the other with a different solver; the coefficients agree." if _same(b, b2, 1e-6) else f"A second calculation gives {g(b2[-1])} for {x}, not {g(b[-1])}."),
              _check("Strong enough instrument", F >= 10, f"First-stage F = {g(F)} ({pv(pF)}). Below 10 the estimate is unreliable.")]
    care = []
    if F < 10:
        care.append(f"The instrument is weak (F = {g(F)}), so this estimate can be far off and its interval is too narrow. Do not rely on it.")
    if m > 1:
        r = e - Z @ np.linalg.lstsq(Z, e, rcond=None)[0]
        J = float(n * (1 - (r @ r) / (e @ e)))
        pJ = float(stats.chi2.sf(J, m - 1))
        checks.append(_check("Instruments agree with each other", pJ >= 0.05, f"Sargan test {g(J)}, {pv(pJ)}. " + ("They point to compatible answers." if pJ >= 0.05 else "They point to different answers, so at least one is not valid.")))
    else:
        checks.append(_check("Instrument affects the outcome only through the predictor", None, "No test can show this with one instrument. It has to be argued from how the data came about."))
    lines = [f"One more unit of **{x}** changes **{y}** by **{g(main['b'])}** (95% CI {g(main['lo'])} to {g(main['hi'])}; {pv(main['p'])}), using {_list(z)} as the instrument{'s' if len(z) > 1 else ''}.",
             f"Ordinary least squares gives {g(ols['b'])}. " + (f"The two differ more than chance would explain (Durbin-Wu-Hausman {pv(ph)}), which suggests ordinary least squares is biased here." if ph < 0.05 else f"The two are not clearly different (Durbin-Wu-Hausman {pv(ph)})."),
             f"In the first stage {_list(z)} {'move' if len(z) > 1 else 'moves'} {x} {'strongly enough' if F >= 10 else 'only weakly'} (F = {g(F)}; 10 is the usual minimum).",
             f"This is a causal effect only if {_list(z)} affects {y} through {x} and in no other way, and is unrelated to anything left out of the model. The data can't prove that."]
    zz, ww = json.dumps(z), json.dumps(w)
    code = f"""import numpy as np, pandas as pd

# two-stage least squares with {'clustered' if cl else 'robust (HC1)'} standard errors
y, x, z, w = {json.dumps(y)}, {json.dumps(x)}, {zz}, {ww}
d = df[[y, x, *z, *w{', ' + json.dumps(cl) if cl else ''}]].dropna()
dm = lambda c: pd.get_dummies(d[c], drop_first=True, dtype=float).to_numpy(float) if c else np.empty((len(d), 0))
one = np.ones((len(d), 1)); W, Z1 = dm(w), dm(z)
X = np.hstack([one, W, d[[x]].to_numpy(float)]); Z = np.hstack([one, W, Z1]); Y = d[y].to_numpy(float)
Xh = Z @ np.linalg.lstsq(Z, X, rcond=None)[0]
b = np.linalg.solve(Xh.T @ X, Xh.T @ Y); e = Y - X @ b; n, k = X.shape; A = np.linalg.inv(Xh.T @ X)
""" + (f"""g = d[{json.dumps(cl)}].astype("category").cat.codes.to_numpy(); G = g.max() + 1
S = np.zeros((G, k)); np.add.at(S, g, Xh * e[:, None])
V = A @ (S.T @ S) @ A.T * G / (G - 1) * (n - 1) / (n - k)
""" if cl else "V = A @ ((Xh * (e ** 2)[:, None]).T @ Xh) @ A.T * n / (n - k)\n") + "print('estimate', b[-1], 'standard error', np.sqrt(V[-1, -1]))"
    return dict(title=f"Instrumental variables: {y} on {x}", n=n, dropped=lost, main=main, lines=lines, care=care, checks=checks, code=code,
                tables=[dict(title="Two-stage least squares", columns=COLS, rows=[_cells(r) for r in rows[1:] + rows[:1]])],
                charts=[_forest([dict(main, name="With the instrument"), dict(ols, name="Ordinary least squares")], f"Effect of {x} on {y}", "Points are estimates; lines show 95% confidence intervals.", f"Change in {y} for one more {x}")],
                est=dict(first_stage_F=F, hausman_p=ph, ols=ols["b"]), errors=f"clustered by {cl}" if cl else "robust (HC1)")


# ---------------------------------------------------------------- difference-in-differences
def did(d, s):
    from scipy import stats
    y, tr, unit, w = s["y"], s["treat"], s.get("unit"), list(s.get("controls") or [])
    post, time, start = s.get("post"), s.get("time"), s.get("start")
    if not post and not time:
        raise Ask("Difference-in-differences needs to know what is before and after. Which column says so, or which date did it start?")
    k, lost = _need(d, [y, tr, *([post] if post else []), *([time] if time else []), *([unit] if unit else []), *w], 20)
    if not _isnum(k[y]):
        raise Ask(f"{y} holds categories. The outcome has to be a number.")
    care, Y = [], k[y].to_numpy(float)
    D, one, zero = _binary(k[tr], s.get("treated"))
    periods = None
    if time:
        t = k[time]
        if start is not None:
            if pd.api.types.is_datetime64_any_dtype(t):
                start_v = pd.Timestamp(str(start))
            else:
                start_v = float(start) if _isnum(t) else str(start)
            P = (t >= start_v).astype(float)
        elif post:
            P, _, _ = _binary(k[post], None, "period after the change")
            start_v = t[P == 1].min()
        else:
            raise Ask(f"From which value of {time} on does the change apply?")
        periods = np.sort(pd.unique(t))
    else:
        P, _, _ = _binary(k[post], None, "period after the change")
        start_v = None
    if unit and k.groupby(unit)[tr].nunique().max() > 1:
        raise Ask(f"{tr} changes over time within the same {unit}. This method needs a column that marks who is ever treated, the same in every row of a {unit}.")
    D, P = D.to_numpy(), P.to_numpy()
    cells = {(a, b): Y[(D == a) & (P == b)] for a in (0, 1) for b in (0, 1)}
    if any(len(v) < 2 for v in cells.values()):
        raise Ask("Both groups need rows before and after the change, and at least one of the four has almost none.")
    W = _dummies(k, w)
    X = np.column_stack([np.ones(len(k)), D, P, D * P, W.to_numpy(float)])
    names = ["Constant", f"{tr} = {one}", "After the change", "Difference in differences", *W.columns]
    groups = k[unit].to_numpy() if unit else None
    b, se, dof, e, V = _ols(Y, X, groups)
    rows = [_row(nm, b[i], se[i], dof) for i, nm in enumerate(names)]
    main = rows[3]
    m = {q: float(np.mean(v)) for q, v in cells.items()}
    raw = (m[1, 1] - m[1, 0]) - (m[0, 1] - m[0, 0])
    if w:
        rest = np.column_stack([np.ones(len(k)), D, P, W.to_numpy(float)])
        res = lambda a: a - rest @ np.linalg.lstsq(rest, a, rcond=None)[0]
        dd = res(D * P)
        second = float(dd @ res(Y) / (dd @ dd))
    else:
        second = raw
    ok = _same(second, main["b"], 1e-6)
    checks = [_check("Estimate worked out a second way", ok, ("From the four group averages alone: " if not w else "By removing the controls first, then comparing: ") + f"{g(second)}. " + ("It agrees." if ok else "It does not agree."))]
    charts, tables = [], [dict(title="Averages behind it", columns=["Group", "Before", "After", "Change"], rows=[[f"{tr} = {one}", m[1, 0], m[1, 1], m[1, 1] - m[1, 0]], [f"{tr} = {zero}", m[0, 0], m[0, 1], m[0, 1] - m[0, 0]], ["Difference", m[1, 0] - m[0, 0], m[1, 1] - m[0, 1], raw]]),
                          dict(title="The model", columns=COLS, rows=[_cells(r) for r in [main, rows[1], rows[2], *rows[4:], rows[0]]])]
    pre = None
    if periods is not None and len(periods) <= 60:
        lab = lambda v: pd.Timestamp(v).strftime("%Y-%m-%d") if isinstance(v, (np.datetime64, pd.Timestamp)) else (f"{v:g}" if isinstance(v, (int, float, np.integer, np.floating)) else str(v))
        tv = k[time].to_numpy()
        pts = [dict(t=lab(u), i=i, v=float(np.mean(Y[(tv == u) & (D == a)])), g=f"{tr} = {one if a else zero}") for i, u in enumerate(periods) for a in (0, 1) if np.any((tv == u) & (D == a))]
        first_after = next((lab(u) for u in periods if u >= start_v), None)
        charts.append(dict(title=f"{y} over time in the two groups", sub="The dashed line is where the change starts. Before it, the two lines should move side by side.", spec=dict(height=260, data=dict(values=pts), layer=[
            dict(data=dict(values=[dict(t=first_after)]), mark=dict(type="rule", strokeDash=[5, 4], opacity=.7), encoding=dict(x=dict(field="t", type="ordinal"))),
            dict(mark=dict(type="line", point=True, strokeWidth=2.5), encoding=dict(x=dict(field="t", type="ordinal", sort=dict(field="i"), title=time, axis=dict(labelAngle=0, labelOverlap=True)), y=dict(field="v", type="quantitative", title=f"Average {y}", scale=dict(zero=False)), color=dict(field="g", type="nominal", title=None, legend=dict(orient="top"))))])))
        before = [u for u in periods if u < start_v]
        if len(before) >= 2:
            base = before[-1]
            T = np.column_stack([(tv == u).astype(float) for u in periods if u != base])
            I = T * D[:, None]
            Xe = np.column_stack([np.ones(len(k)), D, T, I, W.to_numpy(float)])
            try:
                be, sse, de, _, Ve = _ols(Y, Xe, groups)
                at = 2 + T.shape[1]
                us = [u for u in periods if u != base]
                ev = [_row(lab(u), be[at + i], sse[at + i], de) for i, u in enumerate(us)]
                ip = [at + i for i, u in enumerate(us) if u < start_v]
                bp = be[ip]
                Fp = float(bp @ np.linalg.pinv(Ve[np.ix_(ip, ip)]) @ bp / len(ip))
                pre = float(stats.f.sf(Fp, len(ip), de))
                checks.append(_check("Same path before the change", pre >= 0.05, f"The two groups' differences before the change, tested together: F = {g(Fp)}, {pv(pre)}. " + ("No sign that they were already drifting apart, though a small sample could hide it." if pre >= 0.05 else "They were already moving differently, so the estimate mixes that with the change.")))
                pt = [dict(r, i=i) for i, r in enumerate(sorted([*ev, dict(name=lab(base), b=0.0, lo=0.0, hi=0.0)], key=lambda r: [lab(u) for u in periods].index(r["name"])))]
                charts.append(dict(title="Difference between the groups, period by period", sub=f"Compared with {lab(base)}, the last period before the change. Lines are 95% confidence intervals.", spec=dict(height=230, data=dict(values=pt), layer=[
                    dict(data=dict(values=[dict(z=0)]), mark=dict(type="rule", strokeDash=[4, 3], opacity=.6), encoding=dict(y=dict(field="z", type="quantitative"))),
                    dict(mark=dict(type="rule", strokeWidth=2.5), encoding=dict(x=dict(field="name", type="ordinal", sort=dict(field="i"), title=time, axis=dict(labelAngle=0, labelOverlap=True)), y=dict(field="lo", type="quantitative", title=f"Difference in {y}"), y2=dict(field="hi"))),
                    dict(mark=dict(type="point", filled=True, size=70, opacity=1), encoding=dict(x=dict(field="name", type="ordinal", sort=dict(field="i")), y=dict(field="b", type="quantitative")))])))
            except Ask:
                pass
    if pre is None:
        checks.append(_check("Same path before the change", None, "This can only be tested with two or more periods before the change, so here it stays an assumption."))
    elif pre < 0.05:
        care.append("The groups were already moving apart before the change, so this estimate should not be read as the effect of the change.")
    if groups is not None and len(np.unique(groups)) < 30:
        care.append(f"There are only {len(np.unique(groups))} different values of {unit}, so the standard error is likely too small.")
    if groups is None:
        care.append("If the same people or places appear more than once, name the column that identifies them, so that the standard error allows for it.")
    lines = [f"After the change, **{y}** moved by **{g(main['b'])}** more in {tr} = {one} than in {tr} = {zero} (95% CI {g(main['lo'])} to {g(main['hi'])}; {pv(main['p'])})" + (f", holding {_list(w)} constant." if w else "."),
             f"{tr} = {one} went from {g(m[1, 0])} to {g(m[1, 1])}; {tr} = {zero} went from {g(m[0, 0])} to {g(m[0, 1])}.",
             "This is the effect of the change only if both groups would have followed the same path without it (parallel trends). Anything else that hit one group at the same time would be counted too."]
    cond = f'(d[{json.dumps(time)}] >= {("pd.Timestamp(" + json.dumps(str(start_v)[:10]) + ")") if isinstance(start_v, pd.Timestamp) else json.dumps(_n(start_v))})' if time else f'(d[{json.dumps(post)}] == {json.dumps(_n(_binary(k[post], None, "period after the change")[1]))})'
    cols = json.dumps(list(dict.fromkeys([y, tr, time or post, *([unit] if unit else []), *w])))
    code = f"""import pandas as pd, statsmodels.api as sm

d = df[{cols}].dropna().copy()
X = pd.DataFrame({{"treated": (d[{json.dumps(tr)}] == {json.dumps(_n(one))}).astype(float), "after": {cond}.astype(float)}})
X["did"] = X.treated * X.after
""" + (f"X = X.join(pd.get_dummies(d[{json.dumps(w)}], drop_first=True, dtype=float))\n" if w else "") + (f"m = sm.OLS(d[{json.dumps(y)}].astype(float), sm.add_constant(X)).fit(cov_type='cluster', cov_kwds={{'groups': d[{json.dumps(unit)}].astype('category').cat.codes}}, use_t=True)\n" if unit else f"m = sm.OLS(d[{json.dumps(y)}].astype(float), sm.add_constant(X)).fit(cov_type='HC1', use_t=True)\n") + "print('estimate', m.params['did'], 'standard error', m.bse['did'])"
    return dict(title=f"Difference-in-differences: {y}", n=len(k), dropped=lost, main=main, lines=lines, care=care, checks=checks, code=code, tables=tables, charts=charts, est=dict(pretrend_p=pre, raw=raw), errors=f"clustered by {unit}" if unit else "robust (HC1)")


# ---------------------------------------------------------------- matching on the propensity score
def match(d, s):
    from scipy import stats
    import statsmodels.api as sm
    y, tr, w = s["y"], s["treat"], list(s.get("controls") or [])
    if not w:
        raise Ask("Matching needs the columns to match on: things decided before the treatment that may affect both who gets it and the outcome. Which columns?")
    k, lost = _need(d, [y, tr, *w], 40)
    if not _isnum(k[y]):
        raise Ask(f"{y} holds categories. The outcome has to be a number.")
    D, one, zero = _binary(k[tr], s.get("treated"))
    D, Y, W = D.to_numpy(), k[y].to_numpy(float), _dummies(k, w)
    if min(D.sum(), (1 - D).sum()) < 15:
        raise Ask(f"Both groups need at least 15 rows; the smaller one has {int(min(D.sum(), (1 - D).sum()))}.")
    if len(k) > 60000:
        k = k.sample(60000, random_state=SEED)
        return match(k, s) | dict(sampled=60000)
    A = W.to_numpy(float)
    sd = A.std(0, ddof=1)
    A = (A - A.mean(0)) / np.where(sd > 0, sd, 1)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            L = sm.Logit(D, sm.add_constant(A)).fit(disp=0, maxiter=100)
        except Exception:
            raise Ask("The chance of treatment could not be modelled: the columns to match on separate the two groups completely, so there are no comparable rows.")
    ps = np.clip(np.asarray(L.predict()), 1e-6, 1 - 1e-6)
    lp = np.log(ps / (1 - ps))
    T, C = np.where(D == 1)[0], np.where(D == 0)[0]
    cal = 0.2 * lp.std(ddof=1)
    order = C[np.argsort(lp[C], kind="stable")]
    v = lp[order]

    def nearest(i, drop=None, pool=order, val=v):
        j = np.searchsorted(val, lp[i])
        best, bd = None, np.inf
        for step in (-1, 1):
            q = j - 1 if step < 0 else j
            while 0 <= q < len(pool):
                if pool[q] != drop:
                    dist = abs(val[q] - lp[i])
                    if dist < bd - 1e-15:
                        best, bd = pool[q], dist
                    break
                q += step
        return best, bd

    pair = [(i, *nearest(i)) for i in T]
    keep = [(i, j) for i, j, dist in pair if j is not None and dist <= cal]
    if len(keep) < 10:
        raise Ask("Almost no treated row has a comparable untreated one, so matching can't answer this.")
    mt, mc = np.array([i for i, _ in keep]), np.array([j for _, j in keep])
    tau = Y[mt] - Y[mc]
    att = float(tau.mean())
    # Abadie-Imbens variance, with replacement, conditional variance from the nearest row of the same group
    ot = T[np.argsort(lp[T], kind="stable")]
    vt = lp[ot]
    use = np.bincount(mc, minlength=len(Y)).astype(float)
    s2 = np.zeros(len(Y))
    for j in np.unique(mc):
        q, _ = nearest(j, drop=j)
        s2[j] = (Y[j] - Y[q]) ** 2 / 2
    N1 = len(mt)
    var = np.sum((tau - att) ** 2) / N1 ** 2 + np.sum(use * (use - 1) * s2) / N1 ** 2
    main = _row(f"Effect of {tr} = {one} on {y}", att, math.sqrt(max(var, 0)), max(1, N1 - 1))
    # a second estimate from a different idea: weighting instead of pairing
    ow = ps[C] / (1 - ps[C])
    ipw = float(Y[T].mean() - np.sum(ow * Y[C]) / ow.sum())
    brute = np.array([C[np.argmin(np.abs(lp[C] - lp[i]))] for i in (mt if len(mt) * len(C) <= 3e7 else mt[:: max(1, len(mt) * len(C) // 30000000 + 1)])])
    part = mt if len(brute) == len(mt) else mt[:: max(1, len(mt) * len(C) // 30000000 + 1)]
    mine = np.array([mc[np.where(mt == i)[0][0]] for i in part])
    agree = bool(np.allclose(np.abs(lp[brute] - lp[part]), np.abs(lp[mine] - lp[part]), atol=1e-9))
    sdp = lambda a: math.sqrt((a[T].var(ddof=1) + a[C].var(ddof=1)) / 2) or 1.0
    bal, raw = [], W.to_numpy(float)
    for j, nm in enumerate(W.columns):
        a = raw[:, j]
        q = sdp(a)
        bal.append([nm, float(a[T].mean()), float(a[C].mean()), float((a[T].mean() - a[C].mean()) / q), float(a[mc].mean()), float((a[mt].mean() - a[mc].mean()) / q)])
    worst = max(abs(r[5]) for r in bal)
    checks = [_check("Pairs found a second way", agree, "Every pair was looked up again by comparing with all untreated rows; the distances agree." if agree else "A second search finds closer pairs."),
              _check("Groups alike after matching", worst <= 0.1, f"The largest remaining gap in a matched column is {worst:.2f} standard deviations. Up to 0.10 is the usual guide."),
              _check("Enough treated rows matched", len(mt) >= 0.9 * len(T), f"{len(mt):,} of {len(T):,} treated rows have a close enough match."),
              _check("A different method agrees", None if main["se"] == 0 else abs(ipw - att) <= 2 * main["se"], f"Weighting by the chance of treatment, instead of pairing, gives {g(ipw)}.")]
    care = []
    if worst > 0.1:
        care.append("The matched groups still differ on some columns, so part of the difference in the outcome may come from that.")
    if len(mt) < len(T):
        care.append(f"{len(T) - len(mt):,} treated rows have no comparable untreated row and are left out, so the result is about the others.")
    lines = [f"Among comparable rows, **{y}** is **{g(abs(att))} {'higher' if att >= 0 else 'lower'}** for {tr} = {one} than for {tr} = {zero} (95% CI {g(main['lo'])} to {g(main['hi'])}; {pv(main['p'])}). Without matching the gap is {g(Y[T].mean() - Y[C].mean())}.",
             f"Each of {len(mt):,} treated rows is paired with the untreated row that had the most similar chance of treatment, judged from {_list(w)}.",
             f"This is a causal effect only if {_list(w)} cover everything that influences both {tr} and {y}. Anything not in the table is not adjusted for."]
    ch = [dict(name=r[0], v=abs(r[a]), w=lab, i=i) for i, r in enumerate(bal) for a, lab in ((3, "Before matching"), (5, "After matching"))]
    charts = [dict(title="How alike the groups are, before and after matching", sub="Gap in each column, in standard deviations. The dashed line marks 0.10.", spec=dict(height=dict(step=28), data=dict(values=ch), layer=[
        dict(data=dict(values=[dict(z=0.1)]), mark=dict(type="rule", strokeDash=[4, 3], opacity=.7), encoding=dict(x=dict(field="z", type="quantitative"))),
        dict(mark=dict(type="point", filled=True, size=90, opacity=1), encoding=dict(y=dict(field="name", type="nominal", sort=dict(field="i"), title=None), x=dict(field="v", type="quantitative", title="Absolute gap (standard deviations)"), color=dict(field="w", type="nominal", title=None, legend=dict(orient="top"))))]))]
    code = f"""import numpy as np, pandas as pd, statsmodels.api as sm

# one-to-one matching on the propensity score, with replacement, caliper 0.2 standard deviations of the logit
y, t, w = {json.dumps(y)}, {json.dumps(tr)}, {json.dumps(w)}
d = df[[y, t, *w]].dropna(); D = (d[t] == {json.dumps(_n(one))}).to_numpy(float); Y = d[y].to_numpy(float)
W = pd.get_dummies(d[w], drop_first=True, dtype=float); W = ((W - W.mean()) / W.std()).to_numpy()
p = sm.Logit(D, sm.add_constant(W)).fit(disp=0).predict(); lp = np.log(p / (1 - p))
T, C = np.where(D == 1)[0], np.where(D == 0)[0]
near = C[[np.argmin(np.abs(lp[C] - lp[i])) for i in T]]
ok = np.abs(lp[near] - lp[T]) <= 0.2 * lp.std(ddof=1)
print('estimate', (Y[T] - Y[near])[ok].mean(), 'pairs', ok.sum())"""
    return dict(title=f"Matching: {y} by {tr}", n=len(k), dropped=lost, main=main, lines=lines, care=care, checks=checks, code=code, charts=charts, errors="Abadie-Imbens",
                tables=[dict(title="Balance", columns=["Column", "Treated", "Untreated", "Gap before (SD)", "Matched untreated", "Gap after (SD)"], rows=bal)], est=dict(ipw=ipw, pairs=len(mt), raw=float(Y[T].mean() - Y[C].mean())))


# ---------------------------------------------------------------- bootstrap
def bootstrap(d, s):
    from scipy import stats
    y, stat, by = s["y"], s.get("stat") or "mean", s.get("by")
    R = 5000
    rng = np.random.default_rng(SEED)
    k, lost = _need(d, [y, *([by] if by else [])], 8)
    if not _isnum(k[y]) or (stat == "corr" and not _isnum(k[by])):
        raise Ask("A bootstrap interval needs number columns.")
    Y = k[y].to_numpy(float)
    f = np.median if stat == "median" else np.mean
    vals = k[by].unique() if by and stat != "corr" else None
    if vals is not None and len(vals) != 2:
        raise Ask(f"{by} has {len(vals)} groups. A bootstrap of a difference compares two.")

    def many(rng, R):
        out = np.empty(R)
        step = max(1, int(4e6 // max(1, len(Y))))
        for a in range(0, R, step):
            m = min(step, R - a)
            if stat == "corr":
                i = rng.integers(0, len(Y), (m, len(Y)))
                u, v = Y[i], k[by].to_numpy(float)[i]
                u, v = u - u.mean(1, keepdims=True), v - v.mean(1, keepdims=True)
                out[a:a + m] = (u * v).sum(1) / np.sqrt((u ** 2).sum(1) * (v ** 2).sum(1))
            elif vals is not None:
                q = [Y[(k[by] == x).to_numpy()] for x in sorted(vals, key=str)]
                out[a:a + m] = f(q[1][rng.integers(0, len(q[1]), (m, len(q[1])))], axis=1) - f(q[0][rng.integers(0, len(q[0]), (m, len(q[0])))], axis=1)
            else:
                out[a:a + m] = f(Y[rng.integers(0, len(Y), (m, len(Y)))], axis=1)
        return out

    if len(Y) * R > 1.5e9:
        R = max(1000, int(1.5e9 // len(Y)))
    B = many(rng, R)
    if stat == "corr":
        est, what = float(np.corrcoef(Y, k[by].to_numpy(float))[0, 1]), f"the correlation between {y} and {by}"
    elif vals is not None:
        a, b = sorted(vals, key=str)
        est, what = float(f(Y[(k[by] == b).to_numpy()]) - f(Y[(k[by] == a).to_numpy()])), f"the difference in {stat} {y}, {by} = {_n(b)} minus {by} = {_n(a)}"
    else:
        est, what = float(f(Y)), f"the {stat} of {y}"
    lo, hi = np.quantile(B, [.025, .975])
    B2 = many(np.random.default_rng(SEED + 1), R)
    l2, h2 = np.quantile(B2, [.025, .975])
    wid = max(hi - lo, 1e-12)
    ok = abs(l2 - lo) < .08 * wid and abs(h2 - hi) < .08 * wid
    checks = [_check("Repeated with other random draws", ok, f"A second set of {R:,} samples gives {g(l2)} to {g(h2)}.")]
    if stat == "mean" and vals is None:
        se = Y.std(ddof=1) / math.sqrt(len(Y))
        q = stats.t.ppf(.975, len(Y) - 1)
        checks.append(_check("Compared with the formula", abs((hi - lo) / (2 * q * se) - 1) < .15, f"The usual formula gives {g(est - q * se)} to {g(est + q * se)}."))
    care = [f"There are only {len(Y)} rows. A bootstrap can't add information that so few rows do not hold."] if len(Y) < 30 else []
    c, e = np.histogram(B, bins=40)
    sel = f'd[{json.dumps(y)}].to_numpy(float)'
    code = f"import numpy as np\n\nrng = np.random.default_rng({SEED})  # fixed seed: the same samples every time\nd = df[{json.dumps([y, *([by] if by else [])])}].dropna(); y = {sel}\n" + (
        f"x = d[{json.dumps(by)}].to_numpy(float); i = rng.integers(0, len(y), ({R}, len(y)))\nb = [np.corrcoef(y[j], x[j])[0, 1] for j in i]\n" if stat == "corr" else
        f"a, b_ = [y[(d[{json.dumps(by)}] == v).to_numpy()] for v in sorted(d[{json.dumps(by)}].unique(), key=str)]\nb = [np.{'median' if stat == 'median' else 'mean'}(rng.choice(b_, len(b_))) - np.{'median' if stat == 'median' else 'mean'}(rng.choice(a, len(a))) for _ in range({R})]\n" if vals is not None else
        f"b = [np.{'median' if stat == 'median' else 'mean'}(rng.choice(y, len(y))) for _ in range({R})]\n") + "print('95% interval', np.quantile(b, [.025, .975]))"
    return dict(title="Bootstrap interval", n=len(k), dropped=lost, seed=SEED, main=dict(name=what, b=est, se=float(B.std(ddof=1)), lo=float(lo), hi=float(hi), p=None, t=None), care=care, checks=checks, code=code,
                lines=[f"{what[0].upper() + what[1:]} is **{g(est)}**, with a 95% bootstrap interval from **{g(lo)}** to **{g(hi)}**.", f"The table was sampled again {R:,} times, with replacement, and the figure worked out each time." + (" The interval includes zero, so there may be no difference." if vals is not None and lo <= 0 <= hi else "")],
                tables=[], charts=[dict(title="The figure in every new sample", sub=f"{R:,} samples of the same size", spec=dict(height=200, data=dict(values=[dict(a=float(e[i]), b=float(e[i + 1]), n=int(c[i])) for i in range(len(c))]), mark=dict(type="bar", cornerRadiusEnd=0), encoding=dict(x=dict(field="a", type="quantitative", bin="binned", title=what[0].upper() + what[1:], scale=dict(zero=False)), x2=dict(field="b"), y=dict(field="n", type="quantitative", title="Samples"))))], est=dict(R=R))


def _numeric(d, cols, least=2):
    cols = [c for c in cols if c in d.columns and _isnum(d[c]) and d[c].nunique() > 1]
    if len(cols) < least:
        raise Ask(f"This needs at least {least} number columns that vary.")
    k, lost = _need(d, cols, 20)
    A = k.to_numpy(float)
    return k, lost, cols, (A - A.mean(0)) / A.std(0, ddof=0)


# ---------------------------------------------------------------- groups in the data
def kmeans(d, s):
    from sklearn.cluster import KMeans
    from sklearn.metrics import adjusted_rand_score, silhouette_score
    k, lost, cols, Z = _numeric(d, s["cols"])
    ask = s.get("k")
    pick = np.random.default_rng(SEED).choice(len(Z), min(len(Z), 4000), replace=False)
    ks = [int(ask)] if ask else list(range(2, min(8, len(Z) // 10) + 1))
    if ask and not 2 <= int(ask) <= min(20, len(Z) // 5):
        raise Ask(f"{ask} groups is not possible with {len(Z)} rows.")
    fits = {q: KMeans(q, n_init=10, random_state=SEED).fit(Z) for q in ks}
    sil = {q: float(silhouette_score(Z[pick], m.labels_[pick])) if len(set(m.labels_[pick])) > 1 else -1.0 for q, m in fits.items()}
    best = max(sil, key=sil.get)
    m = fits[best]
    size = np.bincount(m.labels_, minlength=best)
    order = np.argsort(-size, kind="stable")
    lab = np.argsort(order)[m.labels_]
    cen = m.cluster_centers_[order]
    dist = ((Z[:, None, :] - cen[None]) ** 2).sum(2) if len(Z) * best * len(cols) < 5e7 else np.stack([((Z - c) ** 2).sum(1) for c in cen], 1)
    ok = float(np.mean(dist.argmin(1) == lab)) > 0.9999 and _same(dist.min(1).sum(), m.inertia_, 1e-4)
    st = float(np.mean([adjusted_rand_score(m.labels_, KMeans(best, n_init=3, random_state=SEED + q).fit(Z).labels_) for q in range(1, 6)]))
    cl = k.assign(_g=lab)
    means = cl.groupby("_g")[cols].mean()
    tables = [dict(title="The groups", columns=["Group", "Rows", *[f"Average {c}" for c in cols]], rows=[[f"Group {i + 1}", int((lab == i).sum()), *[float(v) for v in means.loc[i]]] for i in range(best)])]
    far = [(cols[j], float(cen[i, j])) for i in range(best) for j in [int(np.argmax(np.abs(cen[i])))]]
    lines = [f"The rows fall into **{best} groups** on {_list(cols)}" + (", the number you asked for." if ask else f", the number from 2 to {max(ks)} that separates them best."),
             " ".join(f"Group {i + 1} ({(lab == i).mean() * 100:.0f}% of rows) stands out for {'high' if v > 0 else 'low'} {c}." for i, (c, v) in enumerate(far)),
             "Grouping always returns groups, even where none exist. Treat them as a description, not as proof of real types."]
    care = [f"The groups overlap a lot (silhouette {sil[best]:.2f}, where 1 is clearly separate and 0 is no separation)."] if sil[best] < 0.35 else []
    checks = [_check("Every row checked against every centre", ok, "Each row is in the group with the nearest centre, and the total distance agrees." if ok else "Some rows are nearer to another centre."),
              _check("Same groups from other starting points", st >= 0.8, f"Agreement across five new starts: {st:.2f} of 1.")]
    i = np.random.default_rng(SEED).choice(len(k), min(len(k), 1500), replace=False)
    sp = np.argsort(-cen.std(0))[:2]
    a, b = cols[sp[0]], cols[sp[1]]
    charts = [dict(title=f"The groups by {a} and {b}", sub="The two columns that separate them most." + (" A random 1,500 rows are drawn." if len(k) > 1500 else ""), spec=dict(height=300, data=dict(values=[dict(x=float(k[a].iloc[q]), y=float(k[b].iloc[q]), g=f"Group {lab[q] + 1}") for q in i]), mark=dict(type="point", filled=True, size=36, opacity=.65), encoding=dict(x=dict(field="x", type="quantitative", title=a, scale=dict(zero=False)), y=dict(field="y", type="quantitative", title=b, scale=dict(zero=False)), color=dict(field="g", type="nominal", title=None, legend=dict(orient="top")))))]
    if not ask and len(ks) > 1:
        tables.append(dict(title="Number of groups tried", columns=["Groups", "Silhouette"], rows=[[q, v] for q, v in sil.items()]))
    code = f"from sklearn.cluster import KMeans\n\nX = df[{json.dumps(cols)}].dropna()\nm = KMeans({best}, n_init=10, random_state={SEED}).fit((X - X.mean()) / X.std(ddof=0))\nprint('total distance', m.inertia_)\nprint(X.assign(group=m.labels_).groupby('group').agg(['mean', 'size']))"
    return dict(title="Groups in the data (k-means)", n=len(k), dropped=lost, seed=SEED, lines=lines, care=care, checks=checks, code=code, tables=tables, charts=charts, est=dict(k=best, silhouette=sil[best], stability=st, inertia=float(m.inertia_)))


# ---------------------------------------------------------------- principal components
def pca(d, s):
    k, lost, cols, Z = _numeric(d, s["cols"], 3)
    U, S, Vt = np.linalg.svd(Z, full_matrices=False)
    ev = S ** 2 / len(Z)
    w = np.sort(np.linalg.eigvalsh(np.corrcoef(Z.T)))[::-1]
    ok = _same(ev, w, 1e-6)
    share, cum = ev / ev.sum(), np.cumsum(ev / ev.sum())
    sg = np.sign(Vt[np.arange(len(Vt)), np.argmax(np.abs(Vt), 1)])
    V = Vt * sg[:, None]
    q = min(len(cols), 5)
    need = int(np.searchsorted(cum, .8) + 1)
    top = [[cols[j] for j in np.argsort(-np.abs(V[i]))[:3]] for i in range(min(2, q))]
    tables = [dict(title="How much each component holds", columns=["Component", "Share of the variation", "Running total"], rows=[[f"Component {i + 1}", float(share[i]), float(cum[i])] for i in range(len(cols))][:12]),
              dict(title="What each component is made of", columns=["Column", *[f"Component {i + 1}" for i in range(q)]], rows=[[c, *[float(V[i, j]) for i in range(q)]] for j, c in enumerate(cols)])]
    charts = [dict(title="Variation held by each component", sub="Share of all the variation in the columns", spec=dict(height=220, data=dict(values=[dict(c=i + 1, v=float(share[i])) for i in range(min(12, len(cols)))]), mark=dict(type="bar"), encoding=dict(x=dict(field="c", type="ordinal", title="Component", axis=dict(labelAngle=0)), y=dict(field="v", type="quantitative", title="Share", axis=dict(format="%")))))]
    lines = [f"**{need} component{'s' if need > 1 else ''}** hold{'' if need > 1 else 's'} {cum[need - 1] * 100:.0f}% of the variation in {len(cols)} columns.", f"The first holds {share[0] * 100:.0f}% and is mostly {_list(top[0])}." + (f" The second holds {share[1] * 100:.0f}% and is mostly {_list(top[1])}." if len(top) > 1 else ""), "Every column was put on the same scale first, so a column with large numbers does not dominate."]
    code = f"import numpy as np\n\nX = df[{json.dumps(cols)}].dropna(); Z = ((X - X.mean()) / X.std(ddof=0)).to_numpy()\ns = np.linalg.svd(Z, compute_uv=False); print('shares', s**2 / (s**2).sum())"
    return dict(title="Principal components", n=len(k), dropped=lost, lines=lines, care=[], checks=[_check("Worked out a second way", ok, "The shares from the correlation matrix agree with those from the data itself." if ok else "The two calculations differ.")], code=code, tables=tables, charts=charts, est=dict(shares=[float(v) for v in share]))


# ---------------------------------------------------------------- prediction, judged on rows the model has not seen
def cv(d, s):
    from sklearn.compose import ColumnTransformer
    from sklearn.dummy import DummyClassifier, DummyRegressor
    from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor, RandomForestClassifier, RandomForestRegressor
    from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
    from sklearn.impute import SimpleImputer
    from sklearn.inspection import permutation_importance
    from sklearn.linear_model import ElasticNetCV, LassoCV, LinearRegression, LogisticRegression, RidgeCV
    from sklearn.model_selection import GroupKFold, KFold, StratifiedKFold, TimeSeriesSplit, cross_val_predict, train_test_split
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import OneHotEncoder, StandardScaler
    from sklearn import metrics as M
    y, xs, kind = s["y"], list(s["xs"]), s.get("model") or "linear"
    group, time = s.get("group"), s.get("time")
    k = d[list(dict.fromkeys([y, *xs, *([group] if group else []), *([time] if time else [])]))].copy()
    k = k[k[y].notna()]
    lost = len(d) - len(k)
    if group or time:
        k = k[k[group or time].notna()]
    if len(k) < 40:
        raise Ask(f"Only {len(k)} rows have a known {y}. At least 40 are needed to judge a prediction fairly.")
    note = None
    if len(k) > 20000 and not time:
        k = k.sample(20000, random_state=SEED)
        note = 20000
    if time:
        k = k.sort_values(time, kind="stable")
    k = k.reset_index(drop=True)
    vals = k[y].dropna().unique()
    clf = len(vals) == 2 or (not _isnum(k[y]) and len(vals) <= 10)
    if not clf and not _isnum(k[y]):
        raise Ask(f"{y} has {len(vals)} different categories, too many to predict well. Choose another outcome.")
    care, out = [], []
    for c in xs:                                        # columns that give the answer away, or can't help
        v = k[c]
        if v.isna().all() or v.nunique() < 2:
            out.append((c, "it does not vary"))
        elif not _isnum(v) and v.nunique() > 50:
            out.append((c, "it has too many different values"))
        elif _isnum(v) and _isnum(k[y]) and v.notna().sum() > 20 and abs(np.corrcoef(v.fillna(v.mean()), k[y])[0, 1]) > .999:
            out.append((c, f"it is {y} itself in another form"))
        elif not _isnum(v) and clf and pd.crosstab(v.astype(str), k[y]).gt(0).sum(1).max() == 1 and v.nunique() == len(vals):
            out.append((c, f"it is {y} itself in another form"))
    for c, why in out:
        xs.remove(c)
        care.append(f"{c} was left out because {why}.")
    if not xs:
        raise Ask("No usable predictor is left.")
    num = [c for c in xs if _isnum(k[c])]
    cat = [c for c in xs if c not in num]
    X = k[xs].copy()
    for c in cat:
        X[c] = X[c].astype(object).where(X[c].notna(), "(empty)").astype(str)
    prep = lambda: ColumnTransformer([("n", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), num), ("c", OneHotEncoder(handle_unknown="ignore", min_frequency=5, sparse_output=False), cat)])
    if clf:
        pos = s.get("positive")
        if len(vals) == 2:
            t, one, zero = _binary(k[y], pos) if pos is not None or _isnum(k[y]) else (None, None, None)
            if t is None:
                try:
                    t, one, zero = _binary(k[y])
                except Ask:
                    one = k[y].value_counts().idxmin()
                    zero = [v for v in vals if v != one][0]
                    t = (k[y] == one).astype(float)
            Yv = t.to_numpy(int)
        else:
            one = zero = None
            Yv = k[y].astype(str).to_numpy()
        few = pd.Series(Yv).value_counts().min()
        if few < 10:
            raise Ask(f"One of the classes of {y} has only {few} rows, too few to judge a prediction.")
        models = {"Always the most common class": DummyClassifier(strategy="prior"), "Logistic regression": LogisticRegression(max_iter=2000)}
        if kind == "forest":
            models["Random forest"] = RandomForestClassifier(150, min_samples_leaf=3, random_state=SEED, n_jobs=1)
        elif kind == "boost":
            models["Gradient boosting"] = HistGradientBoostingClassifier(max_iter=150, learning_rate=.08, min_samples_leaf=15, random_state=SEED)
        elif kind == "tree":
            models["Decision tree"] = DecisionTreeClassifier(max_depth=4, min_samples_leaf=max(5, len(k) // 100), random_state=SEED)
        elif kind == "lasso":
            models["Lasso logistic regression"] = LogisticRegression(l1_ratio=1.0, solver="liblinear", C=.5, max_iter=2000) if _sk_new() else LogisticRegression(penalty="l1", solver="liblinear", C=.5, max_iter=2000)
            if len(vals) > 2:
                raise Ask("A lasso for more than two classes is not offered. Ask for a random forest instead.")
    else:
        Yv = k[y].to_numpy(float)
        models = {"Always the average": DummyRegressor(), "Linear regression": LinearRegression()}
        al = np.logspace(-3, 3, 25)
        if kind == "lasso":
            models["Lasso"] = LassoCV(cv=5, random_state=SEED, max_iter=20000)
        elif kind == "ridge":
            models["Ridge"] = RidgeCV(alphas=al)
        elif kind == "elastic":
            models["Elastic net"] = ElasticNetCV(l1_ratio=[.2, .5, .8], cv=5, random_state=SEED, max_iter=20000)
        elif kind == "forest":
            models["Random forest"] = RandomForestRegressor(150, min_samples_leaf=3, random_state=SEED, n_jobs=1)
        elif kind == "boost":
            models["Gradient boosting"] = HistGradientBoostingRegressor(max_iter=150, learning_rate=.08, min_samples_leaf=15, random_state=SEED)
        elif kind == "tree":
            models["Decision tree"] = DecisionTreeRegressor(max_depth=4, min_samples_leaf=max(5, len(k) // 100), random_state=SEED)
    groups = k[group].astype(str).to_numpy() if group else None
    if group:
        if len(np.unique(groups)) < 5:
            raise Ask(f"{group} has fewer than 5 groups, so it can't be used to split the rows.")
        fold, how = GroupKFold(5), f"5 parts, with every {group} kept in one part"
    elif time:
        fold, how = TimeSeriesSplit(5), f"5 steps in {time} order, always predicting later rows from earlier ones"
    else:
        fold, how = (StratifiedKFold(5, shuffle=True, random_state=SEED) if clf else KFold(5, shuffle=True, random_state=SEED)), "5 random parts, each predicted from the other four"
    splits = list(fold.split(X, Yv, groups))
    seen = np.concatenate([te for _, te in splits])
    apart = all(not set(tr) & set(te) for tr, te in splits) and len(np.unique(seen)) == len(seen)
    res, preds = [], {}
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for nm, mod in models.items():
            pipe, P = make_pipeline(prep(), mod), None
            for tr, te in splits:
                if clf and len(np.unique(Yv[tr])) < 2:
                    raise Ask("An early part of the data has only one class, so prediction over time can't be judged.")
                pipe.fit(X.iloc[tr], Yv[tr])
                q = pipe.predict_proba(X.iloc[te]) if clf else pipe.predict(X.iloc[te])
                if P is None:
                    P = np.zeros((len(k), q.shape[1])) if clf else np.zeros(len(k))
                P[te] = q
            preds[nm] = P[seen]
    Yt = Yv[seen]
    classes = np.unique(Yv)
    two = clf and len(classes) == 2
    ok = True

    def auc(t, p):                                      # by ranks, not by the curve
        r = pd.Series(p).rank().to_numpy()
        a = t == 1
        return float((r[a].sum() - a.sum() * (a.sum() + 1) / 2) / (a.sum() * (~a).sum()))

    for nm, P in preds.items():
        if clf:
            lab = classes[P.argmax(1)]
            acc = float(np.mean(lab == Yt))
            ok &= _same(acc, M.accuracy_score(Yt, lab), 1e-9)
            row = [nm, acc, float(M.balanced_accuracy_score(Yt, lab))]
            if two:
                a = auc(Yt, P[:, 1])
                ok &= _same(a, M.roc_auc_score(Yt, P[:, 1]), 1e-9)
                row += [a, float(M.average_precision_score(Yt, P[:, 1]))]
            res.append(row)
        else:
            e = Yt - P
            r2 = float(1 - e @ e / ((Yt - Yt.mean()) @ (Yt - Yt.mean())))
            rm = float(math.sqrt(e @ e / len(e)))
            ok &= _same(r2, M.r2_score(Yt, P), 1e-9) and _same(rm, math.sqrt(M.mean_squared_error(Yt, P)), 1e-9)
            res.append([nm, r2, rm, float(np.mean(np.abs(e)))])
    chief = list(models)[-1]
    row, base = next(r for r in res if r[0] == chief), res[0]
    head = ["Model", "Accuracy", "Balanced accuracy", *(["Area under ROC", "Average precision"] if two else [])] if clf else ["Model", "R² on unseen rows", "Typical error (RMSE)", "Average error (MAE)"]
    tables, charts = [dict(title="How well each predicts rows it has not seen", columns=head, rows=res)], []
    P = preds[chief]
    gain = (row[3] > .55) if two else (row[1] > base[1] + .01) if clf else row[1] > .02
    if two:
        fpr, tpr, _ = M.roc_curve(Yt, P[:, 1])
        pr, rc, _ = M.precision_recall_curve(Yt, P[:, 1])
        thin = lambda a, b: [dict(x=float(a[i]), y=float(b[i]), i=n) for n, i in enumerate(np.unique(np.linspace(0, len(a) - 1, min(len(a), 250)).astype(int)))]
        share = float(np.mean(Yt == 1))
        line = lambda t, sub, pts, xt, yt, ref: dict(title=t, sub=sub, spec=dict(height=260, data=dict(values=pts), layer=[
            dict(data=dict(values=ref), mark=dict(type="line", strokeDash=[4, 3], opacity=.6), encoding=dict(x=dict(field="x", type="quantitative"), y=dict(field="y", type="quantitative"))),
            dict(mark=dict(type="line", strokeWidth=2.5), encoding=dict(x=dict(field="x", type="quantitative", title=xt, scale=dict(domain=[0, 1])), y=dict(field="y", type="quantitative", title=yt, scale=dict(domain=[0, 1])), order=dict(field="i")))]))
        charts += [line("ROC curve", f"{chief}: area {row[3]:.3f}. The dashed line is guessing.", thin(fpr, tpr), "Wrongly flagged", "Correctly found", [dict(x=0, y=0), dict(x=1, y=1)]),
                   line("Precision and recall", f"{chief}: average precision {row[4]:.3f}. The dashed line is the share of {_n(one)} in the data.", thin(rc, pr), f"Share of {_n(one)} found (recall)", "Share of flags that are right (precision)", [dict(x=0, y=share), dict(x=1, y=share)])]
    if clf:
        lab = classes[P.argmax(1)]
        nmz = {1: str(_n(one)), 0: str(_n(zero))} if two else {c: str(c) for c in classes}
        cm = [[f"Really {nmz[a]}", *[int(np.sum((Yt == a) & (lab == b))) for b in classes]] for a in classes]
        ok &= sum(sum(r[1:]) for r in cm) == len(Yt)
        tables.append(dict(title=f"Confusion matrix: {chief}", columns=["", *[f"Predicted {nmz[c]}" for c in classes]], rows=cm))
        charts.append(dict(title="Confusion matrix", sub=f"{chief}, on unseen rows", spec=dict(height=max(120, 60 * len(classes)), data=dict(values=[dict(a=nmz[classes[i]], b=nmz[c], n=cm[i][j + 1], s=cm[i][j + 1] / max(1, sum(cm[i][1:]))) for i in range(len(classes)) for j, c in enumerate(classes)]), encoding=dict(x=dict(field="b", type="nominal", title="Predicted", axis=dict(labelAngle=0)), y=dict(field="a", type="nominal", title="Really")), layer=[dict(mark=dict(type="rect"), encoding=dict(opacity=dict(field="s", type="quantitative", scale=dict(domain=[0, 1], range=[.08, .8]), legend=None))), dict(mark=dict(type="text", fontSize=15, fontWeight="bold"), encoding=dict(text=dict(field="n", type="quantitative", format=",")))])))
    else:
        i = np.random.default_rng(SEED).choice(len(Yt), min(len(Yt), 1500), replace=False)
        lo_, hi_ = float(min(Yt.min(), P.min())), float(max(Yt.max(), P.max()))
        charts.append(dict(title="Predicted against real", sub=f"{chief}, on unseen rows. Points on the dashed line are perfect.", spec=dict(height=280, data=dict(values=[dict(x=float(P[q]), y=float(Yt[q])) for q in i]), layer=[dict(data=dict(values=[dict(x=lo_, y=lo_), dict(x=hi_, y=hi_)]), mark=dict(type="line", strokeDash=[4, 3], opacity=.7), encoding=dict(x=dict(field="x", type="quantitative"), y=dict(field="y", type="quantitative"))), dict(mark=dict(type="point", filled=True, size=30, opacity=.5), encoding=dict(x=dict(field="x", type="quantitative", title=f"Predicted {y}", scale=dict(zero=False)), y=dict(field="y", type="quantitative", title=f"Real {y}", scale=dict(zero=False))))])))
    with warnings.catch_warnings():                     # which columns the model leans on, on rows held back
        warnings.simplefilter("ignore")
        a, b = splits[-1]
        pipe = make_pipeline(prep(), models[chief]).fit(X.iloc[a], Yv[a])
        im = permutation_importance(pipe, X.iloc[b], Yv[b], n_repeats=8, random_state=SEED, scoring=("roc_auc" if two else "accuracy") if clf else "r2")
        full = make_pipeline(prep(), models[chief]).fit(X, Yv)
    q = np.argsort(-im.importances_mean)
    tables.append(dict(title="What the prediction leans on", columns=["Column", f"Loss when shuffled ({'area under ROC' if two else 'accuracy' if clf else 'R²'})"], rows=[[xs[i], float(im.importances_mean[i])] for i in q]))
    charts.append(dict(title="What the prediction leans on", sub="How much worse it gets when a column is shuffled, on held-back rows", spec=dict(height=dict(step=28), data=dict(values=[dict(c=xs[i], v=float(im.importances_mean[i])) for i in q[:15]]), mark=dict(type="bar", cornerRadiusEnd=3), encoding=dict(y=dict(field="c", type="nominal", sort=None, title=None), x=dict(field="v", type="quantitative", title="Loss when shuffled")))))
    kept = None
    if kind in ("lasso", "elastic"):
        c = np.ravel(full[-1].coef_)
        nmx = [n.split("__", 1)[1] for n in full[0].get_feature_names_out()]
        kept = [n for n, v in zip(nmx, c) if abs(v) > 1e-10]
        tables.append(dict(title="Coefficients kept (columns on the same scale)", columns=["Column", "Coefficient"], rows=[[n, float(v)] for n, v in sorted(zip(nmx, c), key=lambda r: -abs(r[1])) if abs(v) > 1e-10]))
    dup = int(k[[y, *xs]].duplicated().sum())
    if dup > .02 * len(k) and not group:
        care.append(f"{dup:,} rows are the same as another row in these columns. Copies can sit on both sides of a split and make the prediction look better than it is.")
    lines = [(f"**{chief}** gets **{row[1] * 100:.1f}%** of unseen rows right" + (f", with an area under the ROC curve of **{row[3]:.3f}** (0.5 is guessing, 1 is perfect)" if two else "") + f". Always choosing the most common class would get {base[1] * 100:.1f}%.") if clf else f"**{chief}** explains **{max(0, row[1]) * 100:.0f}%** of the differences in {y} on rows it has not seen (R² {row[1]:.3f}); its typical error is {g(row[2])}. Always guessing the average would be off by {g(base[2])}.",
             "" if gain else "That is hardly better than guessing, so these columns do not predict it well.",
             f"It leans most on {_list([xs[i] for i in q[:3] if im.importances_mean[i] > 0] or [xs[q[0]]])}." + (f" The {chief.lower()} kept {len(kept)} of {len(nmx)} terms." if kept is not None else ""),
             f"Judged in {how}. Filling gaps, scaling and choosing penalties were done inside each part, so nothing leaked from the rows being judged. What helps a prediction is not necessarily a cause."]
    checks = [_check("Scores worked out a second way", ok, "Accuracy, area under the curve and errors were recalculated from the predictions by hand and agree." if ok else "A recalculated score does not agree."), _check("No row judged by a model that saw it", apart, "The rows used to fit and to judge do not overlap in any part."), _check("Better than guessing", gain, "Compared with the simplest possible rule.")]
    code = f"""import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.model_selection import {'StratifiedKFold' if clf else 'KFold'}, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.metrics import {'roc_auc_score' if two else 'accuracy_score' if clf else 'r2_score'}
from sklearn.{'ensemble' if kind in ('forest', 'boost') else 'tree' if kind == 'tree' else 'linear_model'} import {type(models[chief]).__name__}

d = df[df[{json.dumps(y)}].notna()].reset_index(drop=True); num, cat = {json.dumps(num)}, {json.dumps(cat)}
X = d[num + cat].copy(); X[cat] = X[cat].astype(object).where(X[cat].notna(), "(empty)").astype(str)
y = {f'(d[{json.dumps(y)}] == {json.dumps(_n(one))}).astype(int)' if two else f'd[{json.dumps(y)}]'}
prep = ColumnTransformer([("n", make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), num), ("c", OneHotEncoder(handle_unknown="ignore", min_frequency=5, sparse_output=False), cat)])
model = make_pipeline(prep, {_repr(models[chief])})
folds = {'StratifiedKFold' if clf else 'KFold'}(5, shuffle=True, random_state={SEED})
p = cross_val_predict(model, X, y, cv=folds{', method="predict_proba")[:, 1]' if two else ')'}
print('score', {'roc_auc_score' if two else 'accuracy_score' if clf else 'r2_score'}(y, p))""" + ("" if not (group or time) else "\n# the studio split by " + ("group: use GroupKFold" if group else "time: use TimeSeriesSplit"))
    return dict(title=f"Predicting {y}", n=len(k), dropped=lost, sampled=note, seed=SEED, lines=[l for l in lines if l], care=care, checks=checks, code=code, tables=tables, charts=charts, est=dict(model=chief, score=row[3] if two else row[1], baseline=base[3] if two else base[1], kept=kept))


def _sk_new():
    import sklearn
    a = [int(x) for x in sklearn.__version__.split(".")[:2]]
    return a >= [1, 8]


def _repr(m):
    """The estimator as code, without the alphas array written out."""
    p = {k: v for k, v in m.get_params().items() if k in m.__class__().get_params() and not isinstance(v, np.ndarray) and v != m.__class__().get_params()[k]}
    extra = ", alphas=__import__('numpy').logspace(-3, 3, 25)" if type(m).__name__ == "RidgeCV" else ""
    return f"{type(m).__name__}({', '.join(f'{k}={v!r}' for k, v in p.items())}{extra})".replace("(, ", "(")


# ---------------------------------------------------------------- missing values: how many, and is there a pattern?
def missing(d, s):
    from scipy import stats
    N = len(d)
    miss = d.isna()
    n = miss.sum()
    if not n.sum():
        return dict(title="Missing values", n=N, dropped=0, lines=["No cell in this table is empty."], care=[], checks=[_check("Counted a second way", int(sum(x is None or x != x for c in d.columns for x in d[c].astype(object).where(d[c].notna(), None))) == 0, "Every cell was looked at one by one.")], tables=[], charts=[], code="print(df.isna().sum())", est=dict(total=0))
    full = int((~miss.any(axis=1)).sum())
    rows = [[c, int(n[c]), float(n[c] / N)] for c in n.sort_values(ascending=False).index if n[c]]
    second = {c: sum(1 for v in d[c].tolist() if v is None or v is pd.NaT or v != v) for c in d.columns}
    ok = all(second[c] == int(n[c]) for c in d.columns)
    nums = [c for c in d.columns if _isnum(d[c]) and d[c].nunique() > 2]
    cats = [c for c in d.columns if not _isnum(d[c]) and not pd.api.types.is_datetime64_any_dtype(d[c]) and 2 <= d[c].nunique() <= 12]
    links = []
    for c, m_, _ in rows[:12]:
        a = miss[c].to_numpy()
        if min(a.sum(), (~a).sum()) < 5:
            continue
        for v in nums:
            if v == c:
                continue
            u, w = d.loc[a, v].dropna(), d.loc[~a, v].dropna()
            if min(len(u), len(w)) >= 5 and (u.std() or w.std()):
                links.append([c, v, f"average {g(u.mean())} where {c} is empty, {g(w.mean())} where it is not", float(stats.ttest_ind(u, w, equal_var=False).pvalue)])
        for v in cats:
            if v == c:
                continue
            t = pd.crosstab(a, d[v])
            if t.shape[0] == 2 and t.to_numpy().sum() > 20:
                r = (t.loc[True] / t.sum()).sort_values()
                links.append([c, v, f"{c} is empty in {r.iloc[-1] * 100:.0f}% of rows with {v} = {r.index[-1]}, and {r.iloc[0] * 100:.0f}% with {r.index[0]}", float(stats.chi2_contingency(t)[1])])
    k = len(links)
    links = sorted([[*q[:3], min(1.0, q[3] * k)] for q in links], key=lambda q: q[3])
    hit = [q for q in links if q[3] < .05]
    lines = [f"**{int(n.sum()):,}** cells are empty, in {len(rows)} of {d.shape[1]} columns. **{full:,}** of {N:,} rows ({full / N * 100:.0f}%) are complete.",
             (f"The gaps are **not random**: {hit[0][2]}." + (f" There are {len(hit) - 1} more such links." if len(hit) > 1 else "")) if hit else "No link between the gaps and the other columns stands out. That does not prove the gaps are random: they may depend on the missing values themselves.",
             "Leaving out rows with gaps would then tilt results towards the rows that remain. Compare any result with and without filled values." if hit else f"Leaving out rows with a gap keeps {full / N * 100:.0f}% of the table."]
    tables = [dict(title="Empty cells", columns=["Column", "Empty", "Share"], rows=rows)]
    if hit:
        tables.append(dict(title="What the gaps go with", columns=["Empty in", "Goes with", "How", "p-value (adjusted for the number of tests)"], rows=hit[:10]))
    return dict(title="Missing values", n=N, dropped=0, lines=lines, care=[], checks=[_check("Counted a second way", ok, "Every cell was looked at one by one; the counts agree.")], tables=tables,
                charts=[dict(title="Share of empty cells", sub="", spec=dict(height=dict(step=26), data=dict(values=[dict(c=r[0], v=r[2]) for r in rows[:20]]), mark=dict(type="bar", cornerRadiusEnd=3), encoding=dict(y=dict(field="c", type="nominal", sort=None, title=None), x=dict(field="v", type="quantitative", title="Empty", axis=dict(format="%")))))],
                code="m = df.isna()\nprint(m.sum().sort_values(ascending=False))\nprint('complete rows', (~m.any(axis=1)).sum())", est=dict(total=int(n.sum()), complete=full, linked=len(hit)))


# ---------------------------------------------------------------- does a regression result survive other choices?
def _reg(d, s):
    y, xs = s["y"], list(s["xs"])
    k, lost = _need(d, [y, *xs], 20)
    if not _isnum(k[y]):
        raise Ask(f"{y} holds categories. The outcome has to be a number.")
    X = _dummies(k, xs)
    M = np.column_stack([np.ones(len(k)), X.to_numpy(float)])
    if len(k) < M.shape[1] + 5:
        raise Ask(f"{len(k)} complete rows are too few for {M.shape[1] - 1} predictors.")
    _ols(k[y].to_numpy(float), M, robust=False)      # refuses columns that carry the same information
    return y, xs, k, lost, X, k[y].to_numpy(float), M


def _infl(X, Y):
    q, r = np.linalg.qr(X)
    h = np.sum(q * q, 1)
    e = Y - q @ (q.T @ Y)
    n, p = X.shape
    s2 = e @ e / (n - p)
    return e, h, s2, e * e * h / (p * s2 * (1 - h) ** 2)


def robust(d, s):
    import statsmodels.api as sm
    y, xs, k, lost, W, Y, X = _reg(d, s)
    f = s.get("focus") or xs[0]
    col = next((c for c in W.columns if c == f or c.startswith(f + "=")), None)
    j = 1 + list(W.columns).index(col)
    b, se, dof, e, _ = _ols(Y, X, robust=False)
    base = _row("As asked", b[j], se[j], dof)
    b1, s1, d1, _, _ = _ols(Y, X)
    rows = [base, _row("Robust standard errors", b1[j], s1[j], d1)]
    _, _, _, cook = _infl(X, Y)
    out = cook > 4 / len(Y)
    if 0 < out.sum() < len(Y) / 3:
        try:
            q = _ols(Y[~out], X[~out])
            rows.append(_row(f"Without {int(out.sum())} influential rows", q[0][j], q[1][j], q[2]))
        except Ask:
            pass
    lo, hi = np.quantile(Y, [.01, .99])
    q = _ols(np.clip(Y, lo, hi), X)
    rows.append(_row(f"Extreme 1% of {y} pulled in", q[0][j], q[1][j], q[2]))
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            m = sm.QuantReg(Y, X).fit(q=.5)
            rows.append(_row(f"Median of {y} instead of the average", m.params[j], m.bse[j], len(Y) - X.shape[1]))
        except Exception:
            pass
    for c in xs:
        if c == f:
            continue
        keep = [0] + [1 + i for i, n in enumerate(W.columns) if not (n == c or n.startswith(c + "="))]
        q = _ols(Y, X[:, keep])
        rows.append(_row(f"Without {c}", q[0][keep.index(j)], q[1][keep.index(j)], q[2]))
    b2 = np.linalg.lstsq(X, Y, rcond=None)[0]
    ok = _same(b2, b, 1e-6)
    sign = all(np.sign(r["b"]) == np.sign(base["b"]) for r in rows)
    sig = [r["p"] < .05 for r in rows]
    span = (min(r["b"] for r in rows), max(r["b"] for r in rows))
    same = sign and len(set(sig)) == 1
    odd = [r["name"].lower() for r in rows if np.sign(r["b"]) != np.sign(base["b"]) or (r["p"] < .05) != (base["p"] < .05)]
    lines = [f"The estimate for **{col}** runs from {g(span[0])} to {g(span[1])} across {len(rows)} versions of the model (as asked: {g(base['b'])}).",
             ("**It holds up**: the direction and the 5% verdict are the same in all of them." if same else f"**It depends on the choices made**: it changes direction or its 5% verdict with {_list(odd[:4])}."),
             "This tests the choices listed here, not whether something important is missing from the table."]
    code = f"import pandas as pd, statsmodels.api as sm\n\nd = df[{json.dumps([y, *xs])}].dropna(); y = d[{json.dumps(y)}].astype(float)\nX = sm.add_constant(pd.get_dummies(d[{json.dumps(xs)}], drop_first=True, dtype=float))\nm = sm.OLS(y, X).fit(); ok = m.get_influence().cooks_distance[0] <= 4 / len(d)\nfor name, r in [('as asked', m), ('robust', m.get_robustcov_results('HC1')), ('no influential rows', sm.OLS(y[ok], X[ok]).fit(cov_type='HC1')), ('median', sm.QuantReg(y, X).fit(q=.5))]:\n    print(name, list(r.params)[{j}])"
    return dict(title=f"Does the result for {col} hold up?", n=len(k), dropped=lost, main=base, lines=lines, care=[], checks=[_check("First model worked out a second way", ok, "A different solver gives the same coefficients."), _check("Same verdict in every version", same, "Direction and 5% level compared across all versions.")], code=code,
                tables=[dict(title=f"{col} in each version", columns=["Version", *COLS[1:]], rows=[_cells(r) for r in rows])], charts=[_forest(rows, f"{col} in each version", "Lines are 95% confidence intervals.", f"Change in {y}")], est=dict(low=span[0], high=span[1], holds=same))


# ---------------------------------------------------------------- the assumptions of a regression, tested and drawn
def diagnose(d, s):
    from scipy import stats
    y, xs, k, lost, W, Y, X = _reg(d, s)
    n, p = X.shape
    e, h, s2, cook = _infl(X, Y)
    fit = Y - e
    r = e / np.sqrt(s2 * (1 - h))
    aux = np.linalg.lstsq(X, e * e, rcond=None)[0]
    u = e * e - X @ aux
    bp = n * (1 - u @ u / np.sum((e * e - np.mean(e * e)) ** 2))
    pb = float(stats.chi2.sf(bp, p - 1))
    jb, pj = map(float, stats.jarque_bera(e))
    zf = (fit - fit.mean()) / (fit.std() or 1)
    Xr = np.column_stack([X, zf ** 2, zf ** 3])
    er = Y - Xr @ np.linalg.lstsq(Xr, Y, rcond=None)[0]
    Fr = ((e @ e - er @ er) / 2) / (er @ er / (n - p - 2))
    pr = float(stats.f.sf(Fr, 2, n - p - 2))
    vif = []
    for i, c in enumerate(W.columns):
        o = np.delete(X, i + 1, 1)
        q = X[:, i + 1] - o @ np.linalg.lstsq(o, X[:, i + 1], rcond=None)[0]
        vif.append([c, float(np.sum((X[:, i + 1] - X[:, i + 1].mean()) ** 2) / (q @ q)) if q @ q > 1e-12 else None])
    worst = max((v for _, v in vif if v), default=1)
    big = int(np.sum(cook > 4 / n))
    b = np.linalg.lstsq(X, Y, rcond=None)[0]
    ok = _same(Y - X @ b, e, 1e-5) or float(np.max(np.abs(Y - X @ b - e))) < 1e-6 * (np.std(Y) or 1)
    tests = [["Straight-line shape (RESET)", float(Fr), pr, "fine" if pr >= .05 else "a curve may fit better"], ["Even spread of errors (Breusch-Pagan)", float(bp), pb, "fine" if pb >= .05 else "uneven: use robust standard errors"], ["Errors follow a bell curve (Jarque-Bera)", jb, pj, "fine" if pj >= .05 else ("not normal, which matters little with this many rows" if n >= 200 else "not normal: treat p-values with care")]]
    todo = [t for t, bad in ((f"add a squared term or use a logarithm, because the relation looks curved", pr < .05), ("use robust standard errors", pb < .05), ("treat overlapping predictors as one", worst > 10), (f"look at the {big} rows with the most pull", big > .05 * n)) if bad]
    lines = [("**The model's assumptions look reasonable** in these tests." if not todo else f"**{len(todo)} thing{'s' if len(todo) > 1 else ''} to act on:** {'; '.join(todo)}."), f"The most overlap between predictors is a variance inflation of {worst:.1f} (above 10 is a problem). {big} of {n:,} rows pull on the result more than the usual guide."]
    i = np.random.default_rng(SEED).choice(n, min(n, 1500), replace=False)
    qs = np.sort(r)
    th = stats.norm.ppf((np.arange(1, n + 1) - .5) / n)
    t = np.unique(np.linspace(0, n - 1, min(n, 600)).astype(int))
    m = float(max(abs(th[0]), abs(th[-1])))
    charts = [dict(title="Errors against fitted values", sub="They should form an even band around zero, with no curve or funnel.", spec=dict(height=250, data=dict(values=[dict(x=float(fit[a]), y=float(e[a])) for a in i]), layer=[dict(data=dict(values=[dict(z=0)]), mark=dict(type="rule", strokeDash=[4, 3], opacity=.7), encoding=dict(y=dict(field="z", type="quantitative"))), dict(mark=dict(type="point", filled=True, size=28, opacity=.5), encoding=dict(x=dict(field="x", type="quantitative", title=f"Fitted {y}", scale=dict(zero=False)), y=dict(field="y", type="quantitative", title="Error (real minus fitted)")))])),
              dict(title="Errors against a bell curve", sub="Points on the dashed line follow a normal distribution.", spec=dict(height=250, data=dict(values=[dict(x=float(th[a]), y=float(qs[a])) for a in t]), layer=[dict(data=dict(values=[dict(x=-m, y=-m), dict(x=m, y=m)]), mark=dict(type="line", strokeDash=[4, 3], opacity=.7), encoding=dict(x=dict(field="x", type="quantitative"), y=dict(field="y", type="quantitative"))), dict(mark=dict(type="point", filled=True, size=28, opacity=.6), encoding=dict(x=dict(field="x", type="quantitative", title="Expected"), y=dict(field="y", type="quantitative", title="Standardised error")))]))]
    code = f"import pandas as pd, statsmodels.api as sm\nfrom statsmodels.stats.diagnostic import het_breuschpagan\n\nd = df[{json.dumps([y, *xs])}].dropna(); X = sm.add_constant(pd.get_dummies(d[{json.dumps(xs)}], drop_first=True, dtype=float))\nm = sm.OLS(d[{json.dumps(y)}].astype(float), X).fit()\nprint('Breusch-Pagan', het_breuschpagan(m.resid, X)[:2])\nprint('Jarque-Bera', sm.stats.jarque_bera(m.resid)[:2])\nprint('largest pull', m.get_influence().cooks_distance[0].max())"
    return dict(title=f"Checks on the regression of {y}", n=n, dropped=lost, lines=lines, care=[], checks=[_check("Errors worked out a second way", ok, "A different solver gives the same errors.")], code=code, charts=charts,
                tables=[dict(title="Tests", columns=["Assumption", "Statistic", "p-value", "Reading"], rows=tests), dict(title="Overlap between predictors", columns=["Column", "Variance inflation"], rows=vif)], est=dict(bp=float(bp), bp_p=pb, jb=jb, reset=float(Fr), reset_p=pr, max_vif=worst, influential=big, max_cook=float(cook.max())))


# ---------------------------------------------------------------- the whole shape of a number, group by group
def violin(d, s):
    from scipy import stats
    y, by = s["y"], s.get("by")
    k, lost = _need(d, [y, *([by] if by else [])], 10)
    if not _isnum(k[y]):
        raise Ask(f"{y} holds categories. A violin plot needs a number.")
    G = [(str(_n(v)), k.loc[k[by] == v, y].to_numpy(float)) for v in sorted(k[by].unique(), key=lambda v: (str(type(v)), v))] if by else [(y, k[y].to_numpy(float))]
    if len(G) > 12:
        raise Ask(f"{by} has {len(G)} groups, too many for a violin plot. Up to 12 can be read.")
    pts, rows, thin = [], [], []
    for nm, v in G:
        if len(v) < 5 or v.std() == 0:
            thin.append(nm)
        else:
            u = v if len(v) <= 5000 else np.random.default_rng(SEED).choice(v, 5000, replace=False)
            q = np.linspace(v.min(), v.max(), 70)
            de = stats.gaussian_kde(u)(q)
            pts += [dict(g=nm, y=float(a), w=float(b / de.max())) for a, b in zip(q, de)]
        rows.append([nm, len(v), *[float(x) for x in np.quantile(v, [0, .25, .5, .75, 1])]])
    ok = all(_same(r[4], float(np.median(v)), 1e-9) for r, (_, v) in zip(rows, G))
    top, low = max(rows, key=lambda r: r[4]), min(rows, key=lambda r: r[4])
    med = [dict(g=r[0], m=r[4], a=r[3], b=r[5]) for r in rows if r[0] not in thin]
    yy = dict(field="y", type="quantitative", title=y, scale=dict(zero=False))
    spec = dict(height=280, facet=dict(column=dict(field="g", type="nominal", title=by, sort=None, header=dict(orient="bottom", labelLimit=90))), data=dict(values=[p | next(m for m in med if m["g"] == p["g"]) for p in pts]), _facet=True, spec=dict(width=max(46, 420 // max(1, len(med))), height=280, layer=[
        dict(transform=[dict(calculate="-datum.w", **{"as": "l"})], mark=dict(type="area", orient="horizontal", opacity=.55), encoding=dict(y=yy, x=dict(field="l", type="quantitative", axis=None, scale=dict(domain=[-1.1, 1.1])), x2=dict(field="w"), order=dict(field="y"))),
        dict(transform=[dict(aggregate=[dict(op="min", field="a", **{"as": "a"}), dict(op="min", field="b", **{"as": "b"})])], mark=dict(type="rule", strokeWidth=5, opacity=.8), encoding=dict(y=dict(field="a", type="quantitative"), y2=dict(field="b"), x=dict(datum=0))),
        dict(transform=[dict(aggregate=[dict(op="min", field="m", **{"as": "m"})])], mark=dict(type="point", filled=True, size=70, color="white", stroke="black", opacity=1), encoding=dict(y=dict(field="m", type="quantitative"), x=dict(datum=0)))]))
    lines = [f"**{top[0]}** has the highest median {y} ({g(top[4])}) and **{low[0]}** the lowest ({g(low[4])})." if len(rows) > 1 else f"The median {y} is **{g(rows[0][4])}**; half the rows lie between {g(rows[0][3])} and {g(rows[0][5])}.", "Wide parts are where many rows lie. The dot is the median and the bar holds the middle half."]
    return dict(title=f"Shape of {y}" + (f" by {by}" if by else ""), n=len(k), dropped=lost, lines=lines, care=[f"Too few rows to draw: {_list(thin)}."] if thin else [], checks=[_check("Medians worked out a second way", ok, "They agree.")], tables=[dict(title="In numbers", columns=[by or "Column", "Rows", "Lowest", "Lower quarter", "Median", "Upper quarter", "Highest"], rows=rows)],
                charts=[dict(title=f"{y}" + (f" by {by}" if by else ""), sub="Violin plot", spec=spec)] if med else [], code=f"print(df{'.groupby(' + json.dumps(by) + ')' if by else ''}[{json.dumps(y)}].describe())", est=dict(medians={r[0]: r[4] for r in rows}))


METHODS = dict(iv=iv, did=did, match=match, bootstrap=bootstrap, kmeans=kmeans, pca=pca, cv=cv, missing=missing, robust=robust, diagnose=diagnose, violin=violin)


def versions():
    import sys
    v = {"python": sys.version.split()[0], "numpy": np.__version__, "pandas": pd.__version__}
    for m in ("scipy", "statsmodels", "sklearn"):
        if m in sys.modules:
            v[m] = sys.modules[m].__version__
    return v


def run(df, spec):
    """Never raises: a request that can't be done comes back as {"ask": words}."""
    s = json.loads(spec) if isinstance(spec, str) else spec
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            r = METHODS[s["method"]](df, s)
    except Ask as e:
        return {"ok": False, "ask": str(e)}
    except (np.linalg.LinAlgError, ZeroDivisionError, FloatingPointError):
        return {"ok": False, "ask": "The columns carry the same information twice, or one hardly varies, so there is no single answer. Leave one of them out."}
    except MemoryError:
        return {"ok": False, "ask": "This table is too large for that method in the browser. Filter the rows first."}
    return _clean({"ok": True, "method": s["method"], "spec": s, "versions": versions(), **r})


def run_json(df, spec):
    return json.dumps(run(df, spec), ensure_ascii=False, allow_nan=False)
