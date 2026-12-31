"""A small replication package with known answers, written fresh for each run: a paper (PDF, Word, LaTeX), data and scripts in Python, R and
Stata. The reported numbers come from numpy, not from the studio or the engine, and one of them is wrong on purpose."""
import io, zipfile
import numpy as np, pandas as pd

def frame():
    r = np.random.default_rng(7); n = 420
    d = pd.DataFrame({"educ": r.normal(12, 2.5, n).round(1), "age": r.integers(20, 60, n), "firm": r.integers(1, 26, n)})
    d["wage"] = (2 + .8 * d.educ + .05 * d.age + r.normal(0, 1.2, 26)[d.firm] + r.normal(0, 2, n)).round(3)
    d["hours"] = (38 - .1 * d.educ + r.normal(0, 4, n)).round(2)
    return d

def ols(d, y, xs, cluster=None):
    X = np.column_stack([np.ones(len(d))] + [d[x] for x in xs]); Y = d[y].to_numpy(); A = np.linalg.inv(X.T @ X); b = A @ X.T @ Y; e = Y - X @ b; n, k = X.shape
    if cluster is None: V = A * (e @ e) / (n - k)
    else:
        S = np.array([(X[(d[cluster] == g).to_numpy()] * e[(d[cluster] == g).to_numpy(), None]).sum(0) for g in sorted(d[cluster].unique())]); G = len(S)
        V = A @ (S.T @ S) @ A * G / (G - 1) * (n - 1) / (n - k)
    return b[1:], np.sqrt(np.diag(V))[1:], n

def paper(rows, n):
    from reportlab.pdfgen import canvas
    b = io.BytesIO(); c = canvas.Canvas(b, pagesize=(612, 792)); c.setFont("Times-Roman", 11)
    c.drawString(72, 740, "Schooling and pay: a study written for a test"); c.drawString(72, 712, "We regress pay on years of schooling and age. All numbers are simulated for this check.")
    c.drawString(72, 660, "Table 2. Schooling and pay"); y = 640
    for j in range(len(rows[0][1])): c.drawCentredString(300 + 90 * j, y, f"({j + 1})")
    for name, cells in rows:
        y -= 18; c.drawString(72, y, name)
        for j, v in enumerate(cells):
            if v: c.drawCentredString(300 + 90 * j, y, v[0]); c.drawCentredString(300 + 90 * j, y - 13, f"({v[1]})")
        y -= 13
    y -= 20; c.drawString(72, y, "Observations")
    for j in range(len(rows[0][1])): c.drawCentredString(300 + 90 * j, y, f"{n}")
    c.save(); return b.getvalue()

PY = """import pandas as pd
import statsmodels.formula.api as smf
d = pd.read_csv("data/pay.csv")
d.to_csv("data/ready.csv", index=False)
print(smf.ols("wage ~ educ + age", data=d).fit().summary())
print(smf.ols("hours ~ educ + age", data=d).fit().summary())
"""
R = """setwd("/Users/author/project")
d <- read.csv("data/ready.csv")
m <- lm(wage ~ educ + age, data = d)
summary(m)
write.csv(d[1:3, ], "head.csv")
"""
DO = """* table 2
clear all
use "C:\\Users\\author\\pay.dta", clear
regress wage educ age, vce(cluster firm)
esttab using t2.tex, replace
"""
def files(kinds=("py", "r", "do"), wrong=True):
    d = frame(); f = lambda v: f"{v:.3f}"; b, s, n = ols(d, "wage", ["educ", "age"]); cb, cs, _ = ols(d, "wage", ["educ", "age"], "firm")
    rows = [("educ", [(f(b[0]) + "***", f(s[0])), (f(cb[0]) + "***", f(cs[0]))]), ("age", [(f(b[1] + (.02 if wrong else 0)), f(s[1])), None])]
    dta = io.BytesIO(); d.to_stata(dta, write_index=False, version=118); out = {"paper.pdf": paper(rows, n), "data/pay.csv": d.to_csv(index=False).encode(), "data/pay.dta": dta.getvalue()}
    if "py" in kinds: out["code/01_tables.py"] = PY.replace('"data/', '"../data/').encode()
    if "r" in kinds: out["02_check.R"] = R.encode()
    if "do" in kinds: out["03_table2.do"] = DO.encode()
    return out, dict(b=b, se=s, cse=cs, n=n)
def zipped(fs):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        for k, v in fs.items(): z.writestr("replication/" + k, v)
    return b.getvalue()
