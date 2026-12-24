"""Everyday wordings on two tables the studio's authors had not tried them on. Written on 24 Dec 2026 after exact.js was finished and
before it was run on them, with other tables, column names and phrasings than the question bank whose misses exact.js was written for."""
import numpy as np, pandas as pd
READ = {"can fee be used as a number", "highest average cost by ward", "total exports for Norway and Turkey", "how many Norway and how many Turkey rows"}      # failed the first scoring (18 of 22) and were then read
def clinic(seed=31):
    r = np.random.default_rng(seed); n = 260; yr = r.integers(2009, 2023, n)
    d = pd.DataFrame({"visit_year": yr, "ward": r.choice(["Maple", "Cedar", "Birch"], n, p=[.5, .3, .2]), "gender": r.choice(["Female", "Male"], n), "smoker": r.choice(["yes", "no"], n, p=[.3, .7]), "age_band": r.choice(["0-17", "18-64", "65+"], n, p=[.2, .5, .3]),
                      "stay_days": np.round(12 - .4 * (yr - 2009) + r.normal(0, 1.5, n), 1), "stay_cost": np.round(r.uniform(100, 900, n), 2), "cost": np.round(r.uniform(1000, 9000, n), 2), "pain": r.integers(0, 11, n).astype(float), "fee": [f"${x:,}" for x in r.integers(50, 4000, n)], "city": r.choice(["Leeds", "leeds", "York"], n, p=[.45, .1, .45])})
    d.loc[r.choice(n, 7, replace=False), "pain"] = -9; d.loc[r.choice(n, 11, replace=False), "stay_cost"] = np.nan; return d
def trade(seed=37):
    r = np.random.default_rng(seed); rows = []
    for c, code, b in [("Andorra", "AND", 3), ("India", "IND", 60), ("Norway", "NOR", 25), ("Italy", "ITA", 40), ("Turkey", "TUR", 35), ("Europe", None, 300), ("Asia", None, 500)]:
        for y in range(2001, 2021): rows.append([c, code, y, round(b * (1 + .03 * (y - 2001)) + r.normal(0, b * .02), 3), round(b * 10 + r.normal(0, b), 3)])
    return pd.DataFrame(rows, columns=["country", "code", "year", "exports", "food_exports"])
def add(one):
    from scipy import stats as st
    c, t = clinic(), trade(); D = dict(route="data"); w = c.groupby("ward").cost
    t0 = st.ttest_ind(c[c.gender == "Male"].cost, c[c.gender == "Female"].cost, equal_var=False)
    for tb, q, e in [
        ("clinic", "how many records are complete, with no missing data?", dict(num=[c.dropna().shape[0]])), ("clinic", "mean, median and max of cost", dict(num=[c.cost.mean(), c.cost.median(), c.cost.max()])),
        ("clinic", "how many patients are smokers", dict(num=[(c.smoker == "yes").sum()])), ("clinic", "tabulate ward", dict(num=[(c.ward == k).sum() for k in ("Maple", "Cedar", "Birch")])),
        ("clinic", "what share of cost is in the 65+ age band", dict(num=[100 * c[c.age_band == "65+"].cost.sum() / c.cost.sum()])), ("clinic", "is anything strange in pain?", dict(any=["-9"])),
        ("clinic", "can fee be used as a number", dict(all=["Yes"], none=["Not as it is"])), ("clinic", "are there inconsistent labels in city", dict(all=["Leeds", "leeds"], any=["different ways", "capital"])),
        ("clinic", "Do women and men have different cost? run a test", dict(any=[f"{t0.pvalue:.2f}", f"{t0.pvalue:.3f}"])), ("clinic", "average cost for smoker = yes and smoker = no", dict(num=[c.groupby("smoker").cost.mean()["yes"], c.groupby("smoker").cost.mean()["no"]])),
        ("clinic", "are stay_days getting shorter over the years?", dict(any=["falling"])), ("clinic", "average cost_usd", dict(any=["no column"], none=["average of"])),
        ("clinic", "what is in ward in row 3?", dict(any=[c.ward[2]])), ("clinic", "how many patients came from each ward?", dict(num=[(c.ward == "Cedar").sum()])),
        ("clinic", "what are the first two column names", dict(all=["visit_year", "ward"], none=["stay_days"])), ("clinic", "highest average cost by ward", dict(any=[w.mean().idxmax()])),
        ("trade", "top 3 countries by exports in 2020 (countries only)", dict(all=["India", "Italy", "Turkey"], none=["Europe", "food_exports"])), ("trade", "plot exports over year for India, Italy and Norway", dict(all=["India", "Italy", "Norway"], none=["is AND"])),
        ("trade", "Are exports in India growing since 2010?", dict(any=["rising"])), ("trade", "total exports for Norway and Turkey", dict(num=[t[t.country.isin(["Norway", "Turkey"])].exports.sum()], none=["is AND"])),
        ("trade", "how many rows does each country have", dict(num=[20])), ("trade", "how many Norway and how many Turkey rows", dict(num=[20], none=["is AND"]))]: one("dev" if q in READ else "held", "wording", tb, q, **D, **e)
