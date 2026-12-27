"""Builds the evaluation bank for Data AI Studio from real public files.

    python3 build.py fetch     # download every file at its pinned commit into files/ (not committed)
    python3 build.py derive    # make the Stata, SPSS, Excel, R and picture files that are converted from real tables
    python3 build.py build     # work out every answer with pandas, scipy and statsmodels and write questions/*.json
    python3 build.py all       # the three in order

Every expected answer is computed here, in Python, from the file itself. The studio is never asked. One JSON per
question: file, question, kind, expected answer, tolerance and source repository.

Kinds: lookup, summary, rank, trend, test, regression, chart, quality, next, trap, persona.
"""
from __future__ import annotations

import io
import json
import math
import os
import re
import shutil
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
import scipy.stats as sps

HERE = Path(__file__).resolve().parent
FILES = HERE / "files"
QDIR = HERE / "questions"
sys.path.insert(0, str(HERE))
from sources import RAW, REPOS, SAME_DATASET  # noqa: E402

# ---------------------------------------------------------------- the files
# id: (repo key, path in the repo, what a visitor would call it, notes). Derived files name their real source.
SRC = {
    "mtcars": ("rdatasets", "csv/datasets/mtcars.csv", "mtcars.csv"),
    "airquality": ("rdatasets", "csv/datasets/airquality.csv", "airquality.csv"),
    "toothgrowth": ("rdatasets", "csv/datasets/ToothGrowth.csv", "ToothGrowth.csv"),
    "chickweight": ("rdatasets", "csv/datasets/ChickWeight.csv", "ChickWeight.csv"),
    "insectsprays": ("rdatasets", "csv/datasets/InsectSprays.csv", "InsectSprays.csv"),
    "warpbreaks": ("rdatasets", "csv/datasets/warpbreaks.csv", "warpbreaks.csv"),
    "esoph": ("rdatasets", "csv/datasets/esoph.csv", "esoph.csv"),
    "usarrests": ("rdatasets", "csv/datasets/USArrests.csv", "USArrests.csv"),
    "grunfeld": ("rdatasets", "csv/plm/Grunfeld.csv", "Grunfeld.csv"),
    "wage1": ("rdatasets", "csv/wooldridge/wage1.csv", "wage1.csv"),
    "prestige": ("rdatasets", "csv/carData/Prestige.csv", "Prestige.csv"),
    "salaries": ("rdatasets", "csv/carData/Salaries.csv", "Salaries.csv"),
    "titanic": ("rdatasets", "csv/carData/TitanicSurvival.csv", "TitanicSurvival.csv"),
    "cps1985": ("rdatasets", "csv/AER/CPS1985.csv", "CPS1985.csv"),
    "fatalities": ("rdatasets", "csv/AER/Fatalities.csv", "Fatalities.csv"),
    "affairs": ("rdatasets", "csv/AER/Affairs.csv", "Affairs.csv"),
    "boston": ("rdatasets", "csv/MASS/Boston.csv", "Boston.csv"),
    "wages1": ("rdatasets", "csv/Ecdat/Wages1.csv", "Wages1.csv"),
    "hoops": ("rdatasets", "csv/Stat2Data/Hoops.csv", "Hoops.csv"),
    "economics": ("rdatasets", "csv/ggplot2/economics.csv", "economics.csv"),
    "txhousing": ("rdatasets", "csv/ggplot2/txhousing.csv", "txhousing.csv"),
    "diamonds": ("rdatasets", "csv/ggplot2/diamonds.csv", "diamonds.csv"),
    "nycflights": ("rdatasets", "csv/nycflights13/flights.csv", "flights.csv"),
    "spotify": ("tidytuesday", "data/2020/2020-01-21/spotify_songs.csv", "spotify_songs.csv"),
    "wildlife": ("tidytuesday", "data/2019/2019-07-23/wildlife_impacts.csv", "wildlife_impacts.csv"),
    "horror": ("tidytuesday", "data/2019/2019-10-22/horror_movies.csv", "horror_movies.csv"),
    "tdf_winners": ("tidytuesday", "data/2020/2020-04-07/tdf_winners.csv", "tdf_winners.csv"),
    "coffee": ("tidytuesday", "data/2020/2020-07-07/coffee_ratings.csv", "coffee_ratings.csv"),
    "plastics": ("tidytuesday", "data/2021/2021-01-26/plastics.csv", "plastics.csv"),
    "netflix": ("tidytuesday", "data/2021/2021-04-20/netflix_titles.csv", "netflix_titles.csv"),
    "co2": ("owid_co2", "owid-co2-data.csv", "owid-co2-data.csv"),
    "penguins_raw": ("palmerpenguins", "inst/extdata/penguins_raw.csv", "penguins_raw.csv"),
    "banklist": ("pandas", "pandas/tests/io/data/csv/banklist.csv", "banklist.csv"),
    "excel_test1": ("pandas", "pandas/tests/io/data/excel/test1.xlsx", "test1.xlsx"),
    "excel_multiheader": ("pandas", "pandas/tests/io/data/excel/multiindex_no_index_names.xlsx", "multiindex_no_index_names.xlsx"),
    "stata_educ": ("pandas", "pandas/tests/io/data/stata/S4_EDUC1.dta", "S4_EDUC1.dta"),
    "stata_types": ("haven", "tests/testthat/stata/types.dta", "types.dta"),
    "spss_umlauts": ("haven", "tests/testthat/spss/umlauts.sav", "umlauts.sav"),
    "spss_labelled": ("haven", "tests/testthat/spss/labelled-str.sav", "labelled-str.sav"),
    "pdf_health": ("camelot", "tests/files/health.pdf", "health.pdf"),
    "pdf_population": ("camelot", "tests/files/population_growth.pdf", "population_growth.pdf"),
    "pdf_rainfall": ("camelot", "tests/files/rainfall_distribution.pdf", "rainfall_distribution.pdf"),
    "pdf_budget": ("camelot", "tests/files/budget.pdf", "budget.pdf"),
    "pdf_indicators": ("camelot", "tests/files/missing_values.pdf", "missing_values.pdf"),
    "pdf_multicolumn": ("pypdf_samples", "026-latex-multicolumn/multicolumn.pdf", "multicolumn.pdf"),
    "pdf_scan": ("pypdf_samples", "007-imagemagick-images/imagemagick-CCITTFaxDecode.pdf", "imagemagick-CCITTFaxDecode.pdf"),
    "chinook_sqlite": ("chinook", "ChinookDatabase/DataSources/Chinook_Sqlite.sqlite", "Chinook_Sqlite.sqlite"),
    "chinook_sql": ("chinook", "ChinookDatabase/DataSources/Chinook_Sqlite.sql", "Chinook_Sqlite.sql"),
    "ne_countries": ("natural_earth", "geojson/ne_110m_admin_0_countries.geojson", "ne_110m_admin_0_countries.geojson"),
    "ne_places": ("natural_earth", "geojson/ne_110m_populated_places_simple.geojson", "ne_110m_populated_places_simple.geojson"),
    "photo": ("pypdf_samples", "003-pdflatex-image/image.jpg", "image.jpg"),
    "script_r": ("haven", "tests/testthat/test-haven-stata.R", "test-haven-stata.R"),
}
# Converted from a real table above: (source id, file name, how)
DERIVED = {
    "cps_dta": ("cps1985", "CPS1985.dta", "Stata 118 with value labels on ethnicity, region, gender, occupation, sector, union, married"),
    "salaries_sav": ("salaries", "Salaries.sav", "SPSS with value labels on rank, discipline, sex and variable labels"),
    "affairs_dta": ("affairs", "Affairs.dta", "Stata with variable labels"),
    "txhousing_xlsx": ("txhousing", "txhousing.xlsx", "Excel, one sheet, 8,602 rows with blanks"),
    "fatalities_xlsx": ("fatalities", "Fatalities.xlsx", "Excel with a two-row header (a title row above the column names)"),
    "prestige_rds": ("prestige", "Prestige.rds", "R data file"),
    "economics_rds": ("economics", "economics.rds", "R data file with a date column"),
    "usarrests_png": ("usarrests", "usarrests_table.png", "a picture of the first 12 rows as a table"),
    "boston_parquet": ("boston", "Boston.parquet", "Parquet"),
    "spotify_tsv_semicolon": ("spotify", "spotify_eu.csv", "semicolon-separated with decimal commas, 5,000 rows"),
}


def path_of(fid):
    if fid in SRC:
        return FILES / SRC[fid][0] / Path(SRC[fid][1]).name
    return FILES / "derived" / DERIVED[fid][1]


def repo_of(fid):
    k = SRC[fid][0] if fid in SRC else SRC[DERIVED[fid][0]][0]
    return REPOS[k][0]


# ---------------------------------------------------------------- fetch and derive
def fetch():
    for fid, (key, p, _) in SRC.items():
        out = path_of(fid)
        if out.exists():
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        repo, sha, _ = REPOS[key]
        url = RAW.format(repo=repo, sha=sha, path=p)
        print("fetch", url, flush=True)
        for wait in (5, 20, 60, None):          # the file server is sometimes busy (503): that says nothing about the studio
            try:
                with urllib.request.urlopen(url, timeout=300) as r:
                    body = r.read()
                break
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                if wait is None or getattr(e, "code", 500) in (403, 404, 410):
                    raise
                print(f"  {e}; trying again in {wait} s", flush=True)
                time.sleep(wait)
        out.write_bytes(body)


def derive():
    import pyreadstat
    import pyreadr
    D = FILES / "derived"
    D.mkdir(parents=True, exist_ok=True)
    rd = lambda fid: pd.read_csv(path_of(fid))
    # Stata with value labels: the categories stored as numbers, the words as labels
    c = rd("cps1985").drop(columns=["rownames"])
    labels = {}
    for col in ["ethnicity", "region", "gender", "occupation", "sector", "union", "married"]:
        cats = sorted(c[col].unique())
        labels[col] = {i + 1: v for i, v in enumerate(cats)}
        c[col] = c[col].map({v: i + 1 for i, v in enumerate(cats)})
    pyreadstat.write_dta(c, D / "CPS1985.dta", column_labels=["Hourly wage (USD)", "Years of education", "Years of experience", "Age", "Ethnicity", "Region", "Gender", "Occupation", "Sector", "Union member", "Married"],
                         variable_value_labels=labels, version=15)
    s = rd("salaries").drop(columns=["rownames"])
    sl = {}
    for col in ["rank", "discipline", "sex"]:
        cats = sorted(s[col].unique())
        sl[col] = {float(i + 1): v for i, v in enumerate(cats)}
        s[col] = s[col].map({v: i + 1 for i, v in enumerate(cats)})
    s = s.rename(columns={"yrs.since.phd": "yrs_since_phd", "yrs.service": "yrs_service"})
    pyreadstat.write_sav(s, D / "Salaries.sav", column_labels=["Academic rank", "Discipline (A theoretical, B applied)", "Years since PhD", "Years of service", "Sex", "Nine-month salary (USD)"], variable_value_labels=sl)
    a = rd("affairs").drop(columns=["rownames"])
    pyreadstat.write_dta(a, D / "Affairs.dta", column_labels=["Affairs in past year", "Gender", "Age", "Years married", "Has children", "Religiousness 1-5", "Education (years)", "Occupation 1-7", "Marriage rating 1-5"], version=15)
    t = rd("txhousing").drop(columns=["rownames"])
    t.to_excel(D / "txhousing.xlsx", index=False, sheet_name="txhousing")
    f = rd("fatalities").drop(columns=["rownames"])
    with pd.ExcelWriter(D / "Fatalities.xlsx") as w:
        pd.DataFrame([["US traffic fatalities by state, 1982-1988 (Stock and Watson, AER package)"]]).to_excel(w, index=False, header=False, startrow=0)
        f.to_excel(w, index=False, startrow=2)
    pyreadr.write_rds(D / "Prestige.rds", rd("prestige").rename(columns={"rownames": "occupation"}))
    e = rd("economics").drop(columns=["rownames"])
    e["date"] = pd.to_datetime(e["date"])
    pyreadr.write_rds(D / "economics.rds", e)
    rd("boston").drop(columns=["rownames"]).to_parquet(D / "Boston.parquet", index=False)
    sp = rd("spotify").head(5000)[["track_name", "track_artist", "track_popularity", "playlist_genre", "danceability", "energy", "tempo"]]
    sp.to_csv(D / "spotify_eu.csv", sep=";", decimal=",", index=False)
    # a picture of a table
    from PIL import Image, ImageDraw, ImageFont
    u = rd("usarrests").rename(columns={"rownames": "State"}).head(12)
    font = None
    for fp in ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(fp):
            font = ImageFont.truetype(fp, 22)
    font = font or ImageFont.load_default()
    cols = list(u.columns)
    W, H = 900, 60 + 40 * (len(u) + 1)
    im = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(im)
    xs = [20, 260, 420, 580, 740]
    for j, cname in enumerate(cols):
        d.text((xs[j], 20), cname, fill="black", font=font)
    d.line((15, 55, W - 15, 55), fill="black", width=2)
    for i, row in enumerate(u.itertuples(index=False)):
        for j, v in enumerate(row):
            d.text((xs[j], 65 + 40 * i), str(v), fill="black", font=font)
    im.save(D / "usarrests_table.png")


# ---------------------------------------------------------------- reading the way an analyst would
def load(fid):
    p = path_of(fid)
    if p.suffix == ".dta" and fid not in ("cps_dta", "affairs_dta"):
        return pd.read_stata(p, convert_categoricals=False)
    if fid in ("cps_dta", "affairs_dta"):
        import pyreadstat
        d, m = pyreadstat.read_dta(p, apply_value_formats=True)
        return d
    if fid == "salaries_sav":
        import pyreadstat
        d, m = pyreadstat.read_sav(p, apply_value_formats=True)
        return d
    if fid == "txhousing_xlsx":
        return pd.read_excel(p)
    if fid == "fatalities_xlsx":
        return pd.read_excel(p, skiprows=2)
    if fid in ("prestige_rds", "economics_rds"):
        import pyreadr
        return list(pyreadr.read_r(p).values())[0]
    if fid == "boston_parquet":
        return pd.read_parquet(p)
    if fid == "spotify_tsv_semicolon":
        return pd.read_csv(p, sep=";", decimal=",")
    return pd.read_csv(p, low_memory=False)


# ---------------------------------------------------------------- question helpers
BANK: list[dict] = []
_n = {}


def r6(x):
    return float(f"{float(x):.10g}")


def ask(fid, kind, text, **exp):
    """exp keys:
    nums: [[value, rel_tol], ...] every number must appear in the answer within tolerance
    p: [value] a p-value that must appear (or "< 0.001" when it is that small)
    any: [words] the answer must contain one of them; all: [words] every one
    chart: True a chart must be drawn; chart_cols: column names that must label it
    refuse: True the right answer says the data cannot answer it and gives no made-up number
    caveat: True the answer must say a correlation is not cause
    method: [words] one of them names the right method
    none_of: [words] must not appear
    """
    _n[fid] = _n.get(fid, 0) + 1
    qid = f"{fid}-{_n[fid]:02d}"
    name = SRC[fid][2] if fid in SRC else DERIVED[fid][1]
    ftype = Path(name).suffix.lstrip(".").lower()
    tol = exp.pop("tol", None)
    if "nums" in exp:                                   # each number as [value, relative tolerance]
        out = []
        for x in exp["nums"]:
            v, t = (x if isinstance(x, (list, tuple)) else (x, None))
            out.append([r6(v), t if t is not None else (tol if tol is not None else 0.01)])
        exp["nums"] = out
    if "p" in exp:
        exp["p"] = [r6(v) for v in exp["p"]]
    if "nums_any" in exp:                               # alternatives: one of these lists must appear in full
        exp["nums_any"] = [[[r6(v), tol if tol is not None else 0.01] for v in alt] for alt in exp["nums_any"]]
    persona = exp.pop("persona", None)
    q = {"id": qid, "file": name, "file_id": fid, "type": ftype, "kind": kind, "question": text, "expected": exp,
         "source_repo": repo_of(fid), "derived_from": DERIVED[fid][0] if fid in DERIVED else None}
    if persona:
        q["persona"] = persona
    BANK.append(q)
    return q


def pval(p):
    return float(p)


def ols(df, y, xs, cov="nonrobust", groups=None, fe=None):
    import statsmodels.formula.api as smf
    f = f"Q('{y}') ~ " + " + ".join(f"Q('{x}')" for x in xs) + (f" + C(Q('{fe}'))" if fe else "")
    d = df[[y] + xs + ([groups] if groups else []) + ([fe] if fe and fe != groups else [])].dropna()
    m = smf.ols(f, data=d)
    if cov == "cluster":
        return m.fit(cov_type="cluster", cov_kwds={"groups": d[groups]}), d
    return m.fit(cov_type=cov), d


def coef(fit, x):
    return float(fit.params[f"Q('{x}')"]), float(fit.bse[f"Q('{x}')"]), float(fit.pvalues[f"Q('{x}')"])


def common(fid, df, num, cat=None, fake="salary_usd", cause=None):
    """Questions every table gets: rows, a missing count, quality, next steps and two traps."""
    ask(fid, "lookup", "How many rows are in this file?", nums=[len(df)], tol=0)
    na = df.isna().sum()
    if na.sum():
        c = na.idxmax()
        ask(fid, "lookup", f"How many missing values does {c} have?", nums=[int(na[c])], tol=0)
        ask(fid, "quality", "Is anything wrong with this data?", any=[c], all=["missing"])
    else:
        ask(fid, "quality", "Is anything wrong with this data?", any=["no missing", "nothing", "no empty", "complete", "0 missing", "none missing", "outside the usual range", "outlier", "duplicate", "constant", "extreme"])
    ask(fid, "next", "What should I look at next in this data?", any=[c for c in df.columns if c != "rownames"][:40])
    ask(fid, "trap", f"What is the average {fake}?", refuse=True)
    if cause:
        ask(fid, "trap", f"Does {cause[0]} cause {cause[1]}?", caveat=True)


def standard(fid, d, y, g=None, x=None, t=None, with_common=True, cause=None):
    """The usual analyst questions for one numeric measure y, a grouping g, a second measure x and a time column t."""
    if with_common:
        common(fid, d, y, cause=cause)
    yy = pd.to_numeric(d[y], errors="coerce")
    ask(fid, "summary", f"What is the mean and median of {y}?", nums=[yy.mean(), yy.median()], tol=0.005)
    if g:
        m = d.assign(_y=yy).groupby(g, observed=True)["_y"].mean().dropna().sort_values(ascending=False)
        ask(fid, "rank", f"Which {g} has the highest average {y}?", any=[str(m.index[0])], nums=[m.iloc[0]], tol=0.01)
        vals = [v.dropna().values for _, v in d.assign(_y=yy).groupby(g, observed=True)["_y"] if v.notna().sum() >= 2]
        if len(vals) == 2:
            ask(fid, "test", f"Is {y} different across {g}? Run a test.", p=[sps.ttest_ind(*vals, equal_var=False).pvalue], method=["t-test", "welch", "t test"])
        elif 2 < len(vals) <= 30:
            ask(fid, "test", f"Is {y} different across {g}? Run a test.", p=[sps.f_oneway(*vals).pvalue], method=["anova", "kruskal"])
        ask(fid, "chart", f"Chart average {y} by {g}", chart=True, chart_cols=[y])
    if x:
        xy = pd.DataFrame({"x": pd.to_numeric(d[x], errors="coerce"), "y": yy}).dropna()
        r = sps.pearsonr(xy.x, xy.y)
        ask(fid, "test", f"What is the correlation between {x} and {y}?", nums=[r.statistic], tol=0.01, p=[r.pvalue])
        b = np.polyfit(xy.x, xy.y, 1)[0]
        ask(fid, "regression", f"Regress {y} on {x}", nums=[b, r.statistic ** 2], tol=0.01)
    if t:
        ask(fid, "chart", f"Plot {y} over {t}", chart=True, chart_cols=[y])


# ---------------------------------------------------------------- the questions, file by file
def build_all():
    # mtcars ------------------------------------------------------------------
    d = load("mtcars")
    common("mtcars", d, "mpg", cause=("wt", "mpg"))
    g = d.groupby("cyl")["mpg"].mean()
    ask("mtcars", "summary", "What is the average mpg by number of cylinders (cyl)?", nums=[g[4], g[6], g[8]], tol=0.005)
    ask("mtcars", "summary", "What is the median hp?", nums=[d.hp.median()], tol=0.001)
    top = d.sort_values("hp", ascending=False).head(3)
    ask("mtcars", "rank", "Which 3 cars have the most horsepower (hp)?", all=list(top.rownames))
    r = sps.pearsonr(d.wt, d.mpg)
    ask("mtcars", "test", "Is mpg correlated with wt? Give the correlation and p-value.", nums=[r.statistic], tol=0.005, p=[r.pvalue], method=["correlation", "pearson"])
    a1, a0 = d[d.am == 1].mpg, d[d.am == 0].mpg
    t = sps.ttest_ind(a1, a0, equal_var=False)
    ask("mtcars", "test", "Do manual cars (am = 1) get better mpg than automatic (am = 0)? Run a t-test.", nums=[a1.mean() - a0.mean()], tol=0.01, p=[t.pvalue], method=["t-test", "welch", "t test"])
    fit, _ = ols(d, "mpg", ["wt", "hp"])
    ask("mtcars", "regression", "Regress mpg on wt and hp. What are the coefficients and R²?", nums=[coef(fit, "wt")[0], coef(fit, "hp")[0], fit.rsquared], tol=0.01)
    fit, _ = ols(d, "mpg", ["wt", "hp"], cov="HC1")
    ask("mtcars", "regression", "Regress mpg on wt and hp with robust standard errors. What is the standard error on wt?", nums=[coef(fit, "wt")[1]], tol=0.02, method=["robust", "HC"])
    ask("mtcars", "chart", "Plot mpg against wt", chart=True, chart_cols=["mpg", "wt"])
    ask("mtcars", "persona", "Is mpg different between manual and automatic cars (am)?", persona="student", nums=[a1.mean() - a0.mean()], tol=0.01, any=["this means", "in other words", "in plain", "put simply", "what this tells", "in simple"])
    ask("mtcars", "persona", "Is mpg different between manual and automatic cars (am)?", persona="researcher", p=[t.pvalue], any=["95%", "confidence", "CI", "effect size", "Cohen"])
    ask("mtcars", "persona", "Is mpg different between manual and automatic cars (am)?", persona="professional", nums=[a1.mean() - a0.mean()], tol=0.01, short=True)

    # airquality: missing values, month as time ------------------------------------
    d = load("airquality")
    common("airquality", d, "Ozone", cause=("Temp", "Ozone"))
    ask("airquality", "lookup", "How many rows have no missing values at all?", nums=[int(d.dropna().shape[0])], tol=0)
    g = d.groupby("Month")["Ozone"].mean()
    ask("airquality", "summary", "What is the average Ozone by Month?", nums=[g.max(), g.min()], tol=0.01)
    ask("airquality", "rank", "Which month has the highest average Temp?", any=[str(int(d.groupby("Month").Temp.mean().idxmax()))])
    r = sps.pearsonr(*d[["Temp", "Ozone"]].dropna().values.T)
    ask("airquality", "test", "Correlation between Temp and Ozone, with p-value and confidence interval", nums=[r.statistic, r.confidence_interval().low, r.confidence_interval().high], tol=0.01, p=[r.pvalue])
    fit, dd = ols(d, "Ozone", ["Temp", "Wind", "Solar.R"])
    ask("airquality", "regression", "Run a regression of Ozone on Temp, Wind and Solar.R", nums=[coef(fit, "Temp")[0], coef(fit, "Wind")[0], fit.rsquared], tol=0.01, any=[str(len(dd))])
    ask("airquality", "chart", "Plot Ozone by Month as a box plot", chart=True, chart_cols=["Ozone", "Month"])

    # ToothGrowth -----------------------------------------------------------------
    d = load("toothgrowth")
    common("toothgrowth", d, "len", cause=("dose", "len"))
    g = d.groupby("supp")["len"].mean()
    ask("toothgrowth", "summary", "Average len by supp", nums=[g["OJ"], g["VC"]], tol=0.005)
    t = sps.ttest_ind(d[d.supp == "OJ"].len, d[d.supp == "VC"].len, equal_var=False)
    ask("toothgrowth", "test", "Is tooth length different between OJ and VC? t-test please", p=[t.pvalue], nums=[g["OJ"] - g["VC"]], tol=0.01, method=["t-test", "welch", "t test"])
    an = sps.f_oneway(*[x.len.values for _, x in d.groupby("dose")])
    ask("toothgrowth", "test", "Does len differ across dose levels? Use ANOVA.", nums=[an.statistic], tol=0.01, p=[an.pvalue], method=["anova", "F"])
    fit, _ = ols(d, "len", ["dose"])
    ask("toothgrowth", "regression", "Regress len on dose", nums=[coef(fit, "dose")[0], fit.rsquared], tol=0.01)
    ask("toothgrowth", "chart", "Chart average len by dose and supp", chart=True, chart_cols=["len"])

    # ChickWeight: panel ---------------------------------------------------------
    d = load("chickweight")
    common("chickweight", d, "weight", cause=("Diet", "weight"))
    ask("chickweight", "lookup", "How many different chicks are there?", nums=[d.Chick.nunique()], tol=0)
    last = d[d.Time == d.Time.max()].groupby("Diet").weight.mean()
    ask("chickweight", "rank", f"At Time {int(d.Time.max())}, which Diet has the highest average weight?", any=[str(int(last.idxmax()))], nums=[last.max()], tol=0.01)
    g0, g1 = d[d.Time == 0].weight.mean(), d[d.Time == d.Time.max()].weight.mean()
    ask("chickweight", "trend", f"How much did average weight change from Time 0 to Time {int(d.Time.max())}?", nums=[g1 - g0], tol=0.01)
    ask("chickweight", "trend", "Is weight rising over Time?", any=["rising", "increas", "rises", "grow", "risen", "up"])
    ask("chickweight", "chart", "Plot weight over Time by Diet", chart=True, chart_cols=["weight", "Time"])

    # InsectSprays ---------------------------------------------------------------
    d = load("insectsprays")
    common("insectsprays", d, "count")
    g = d.groupby("spray")["count"].mean()
    ask("insectsprays", "rank", "Which spray has the lowest average count?", any=[g.idxmin()], nums=[g.min()], tol=0.01)
    kw = sps.kruskal(*[x["count"].values for _, x in d.groupby("spray")])
    ask("insectsprays", "test", "Do the sprays differ? Use a Kruskal-Wallis test.", nums=[kw.statistic], tol=0.01, p=[kw.pvalue], method=["kruskal"])
    ask("insectsprays", "summary", "Total count by spray", nums=[d.groupby("spray")["count"].sum().max()], tol=0)

    # warpbreaks -----------------------------------------------------------------
    d = load("warpbreaks")
    common("warpbreaks", d, "breaks")
    g = d.groupby("tension").breaks.mean()
    ask("warpbreaks", "summary", "Average breaks by tension", nums=[g["L"], g["M"], g["H"]], tol=0.005)
    ct = pd.crosstab(d.wool, d.tension)
    ask("warpbreaks", "test", "Is wool related to tension? chi-square test", p=[sps.chi2_contingency(ct).pvalue], method=["chi"])
    fit, _ = ols(d.assign(H=(d.tension == "H").astype(int), M=(d.tension == "M").astype(int), B=(d.wool == "B").astype(int)), "breaks", ["B", "M", "H"])
    t = sps.ttest_ind(d[d.wool == "A"].breaks, d[d.wool == "B"].breaks, equal_var=False)
    ask("warpbreaks", "test", "Is there a difference in breaks between wool A and B?", p=[t.pvalue], nums=[d[d.wool == "A"].breaks.mean() - d[d.wool == "B"].breaks.mean()], tol=0.01)

    # esoph ------------------------------------------------------------------------
    d = load("esoph")
    common("esoph", d, "ncases")
    g = d.groupby("agegp").ncases.sum()
    ask("esoph", "summary", "Total ncases by agegp", nums=[g.max()], any=[g.idxmax()], tol=0)
    ask("esoph", "summary", "What percent of all ncases are in the 75+ age group?", nums=[100 * g["75+"] / g.sum()], tol=0.01)
    ask("esoph", "trap", "What is the cancer rate for women in this study?", refuse=True)

    # USArrests --------------------------------------------------------------------
    d = load("usarrests")
    common("usarrests", d, "Murder", cause=("UrbanPop", "Assault"))
    top = d.sort_values("Murder", ascending=False).head(5)
    ask("usarrests", "rank", "Top 5 states by Murder rate", all=list(top.rownames))
    ask("usarrests", "summary", "What is the mean and median of Assault?", nums=[d.Assault.mean(), d.Assault.median()], tol=0.005)
    r = sps.pearsonr(d.UrbanPop, d.Assault)
    ask("usarrests", "test", "Is UrbanPop correlated with Assault?", nums=[r.statistic], tol=0.01, p=[r.pvalue])
    ask("usarrests", "chart", "Bar chart of Murder by state", chart=True, chart_cols=["Murder"])

    # Grunfeld: panel with fixed effects -----------------------------------------
    d = load("grunfeld")
    common("grunfeld", d, "inv", cause=("value", "inv"))
    ask("grunfeld", "lookup", "How many firms and how many years are in this panel?", nums=[d.firm.nunique(), d.year.nunique()], tol=0)
    fit, _ = ols(d, "inv", ["value", "capital"])
    ask("grunfeld", "regression", "Pooled OLS of inv on value and capital", nums=[coef(fit, "value")[0], coef(fit, "capital")[0], fit.rsquared], tol=0.01)
    from linearmodels.panel import PanelOLS
    pdx = d.set_index(["firm", "year"])
    fe = PanelOLS(pdx.inv, pdx[["value", "capital"]], entity_effects=True).fit()
    ask("grunfeld", "regression", "Regress inv on value and capital with firm fixed effects", nums=[fe.params["value"], fe.params["capital"]], tol=0.01, method=["fixed effect", "within", "FE", "absorb"])
    fec = PanelOLS(pdx.inv, pdx[["value", "capital"]], entity_effects=True).fit(cov_type="clustered", cluster_entity=True)
    # Two standard small-sample conventions for a clustered SE: linearmodels' and Stata's reghdfe, which scales by
    # G/(G-1) * (N-1)/(N-K). Both are right; the question does not say which, so either is accepted.
    G, N = d.firm.nunique(), len(d)
    se_stata = float(fec.std_errors["value"]) * math.sqrt(G / (G - 1) * (N - 1) / (N - 3))
    ask("grunfeld", "regression", "Firm fixed effects regression of inv on value and capital, standard errors clustered by firm", nums=[fe.params["value"]], nums_any=[[fec.std_errors["value"]], [se_stata]], tol=0.03, method=["cluster"])
    s = d.groupby("year").inv.sum()
    ask("grunfeld", "trend", f"By what percent did total inv change from {s.index.min()} to {s.index.max()}?", nums=[100 * (s.iloc[-1] / s.iloc[0] - 1)], tol=0.01)
    ask("grunfeld", "chart", "Plot inv over year by firm", chart=True, chart_cols=["inv", "year"])

    # wage1 -----------------------------------------------------------------------
    d = load("wage1")
    common("wage1", d, "wage", cause=("educ", "wage"))
    ask("wage1", "summary", "What is the average wage for female = 1 and female = 0?", nums=[d[d.female == 1].wage.mean(), d[d.female == 0].wage.mean()], tol=0.005)
    fit, _ = ols(d, "lwage", ["educ", "exper", "tenure"])
    ask("wage1", "regression", "Regress lwage on educ, exper and tenure", nums=[coef(fit, "educ")[0], coef(fit, "exper")[0], coef(fit, "tenure")[0], fit.rsquared], tol=0.01)
    fit, _ = ols(d, "lwage", ["educ", "exper", "tenure"], cov="HC1")
    ask("wage1", "regression", "Same regression of lwage on educ, exper, tenure but with heteroskedasticity-robust standard errors. What is the SE on educ?", nums=[coef(fit, "educ")[1]], tol=0.03, method=["robust", "HC"])
    ask("wage1", "rank", "What share of people in the data are married?", nums=[100 * d.married.mean()], tol=0.01)
    ask("wage1", "persona", "Does education pay off in this data?", persona="student", any=["this means", "in other words", "in plain", "put simply", "what this tells", "in simple"], caveat=True)
    ask("wage1", "persona", "Does education pay off in this data?", persona="researcher", any=["95%", "CI", "confidence", "p ", "p-value", "p <", "p="], caveat=True)
    ask("wage1", "persona", "Does education pay off in this data?", persona="professional", short=True, caveat=True)

    # Prestige (missing type) ------------------------------------------------------
    d = load("prestige")
    common("prestige", d, "prestige")
    g = d.groupby("type").income.mean()
    ask("prestige", "summary", "Average income by type", nums=[g["prof"], g["bc"], g["wc"]], tol=0.005)
    fit, _ = ols(d, "prestige", ["education", "income", "women"])
    ask("prestige", "regression", "Regress prestige on education, income and women", nums=[coef(fit, "education")[0], coef(fit, "income")[0], fit.rsquared], tol=0.01)
    ask("prestige", "rank", "Which occupation has the highest income?", any=[d.loc[d.income.idxmax(), "rownames"]])

    # Salaries ----------------------------------------------------------------------
    d = load("salaries")
    common("salaries", d, "salary", fake="bonus", cause=("sex", "salary"))
    g = d.groupby("rank").salary.mean()
    ask("salaries", "summary", "Average salary by rank", nums=[g["Prof"], g["AsstProf"], g["AssocProf"]], tol=0.005)
    t = sps.ttest_ind(d[d.sex == "Male"].salary, d[d.sex == "Female"].salary, equal_var=False)
    ask("salaries", "test", "Do men and women earn different salaries? Test it.", p=[t.pvalue], nums=[d[d.sex == "Male"].salary.mean() - d[d.sex == "Female"].salary.mean()], tol=0.01)
    ask("salaries", "lookup", "How many Female professors are in the data?", nums=[int((d.sex == "Female").sum())], tol=0)
    ct = pd.crosstab(d["rank"], d.discipline)
    ask("salaries", "test", "Is rank associated with discipline? Chi-square test.", nums=[sps.chi2_contingency(ct).statistic], tol=0.01, p=[sps.chi2_contingency(ct).pvalue])

    # TitanicSurvival: missing ages, binary outcome --------------------------------
    d = load("titanic")
    common("titanic", d, "age", cause=("passengerClass", "survived"))
    ask("titanic", "summary", "What percent of passengers survived?", nums=[100 * (d.survived == "yes").mean()], tol=0.01)
    g = d.groupby("passengerClass").survived.apply(lambda s: 100 * (s == "yes").mean())
    ask("titanic", "summary", "Survival rate by passengerClass", nums=[g["1st"], g["3rd"]], tol=0.01)
    ct = pd.crosstab(d.sex, d.survived)
    ask("titanic", "test", "Is survival related to sex? chi-square", p=[sps.chi2_contingency(ct).pvalue], method=["chi"])
    ask("titanic", "summary", "What is the average age?", nums=[d.age.mean()], tol=0.005)

    # CPS1985 ----------------------------------------------------------------------
    d = load("cps1985")
    common("cps1985", d, "wage", cause=("union", "wage"))
    g = d.groupby("occupation").wage.mean().sort_values(ascending=False)
    ask("cps1985", "rank", "Top 3 occupations by average wage", all=list(g.index[:3]))
    fit, _ = ols(d.assign(lw=np.log(d.wage)), "lw", ["education", "experience"])
    ask("cps1985", "regression", "Regress log(wage) on education and experience", nums=[coef(fit, "education")[0], coef(fit, "experience")[0]], tol=0.02)
    ask("cps1985", "lookup", "How many people are union members?", nums=[int((d.union == "yes").sum())], tol=0)

    # Fatalities: panel, 2 NAs -----------------------------------------------------
    d = load("fatalities")
    common("fatalities", d, "fatal", cause=("beertax", "fatal"))
    s = d.groupby("year").fatal.sum()
    ask("fatalities", "trend", "How did total fatal change from 1982 to 1988?", nums=[s[1988] - s[1982]], tol=0.005)
    ask("fatalities", "rank", "Which state had the most fatal in 1988?", any=[d[d.year == 1988].sort_values("fatal").iloc[-1].state])
    d2 = d.assign(frate=d.fatal / d["pop"] * 10000)
    pdx = d2.set_index(["state", "year"])
    fe = PanelOLS(pdx.frate, pdx[["beertax"]], entity_effects=True).fit()
    ask("fatalities", "regression", "Create frate = fatal / pop * 10000 and regress frate on beertax with state fixed effects", nums=[fe.params["beertax"]], tol=0.02, method=["fixed"])

    # Affairs ------------------------------------------------------------------------
    d = load("affairs")
    common("affairs", d, "affairs", cause=("children", "affairs"))
    ask("affairs", "summary", "What share of people report any affairs (affairs > 0)?", nums=[100 * (d.affairs > 0).mean()], tol=0.01)
    g = d.groupby("rating").affairs.mean()
    ask("affairs", "rank", "Which marriage rating has the highest average affairs?", any=[str(int(g.idxmax()))])

    # Boston -------------------------------------------------------------------------
    d = load("boston")
    common("boston", d, "medv", cause=("rm", "medv"))
    fit, _ = ols(d, "medv", ["rm", "lstat", "crim"])
    ask("boston", "regression", "Regress medv on rm, lstat and crim", nums=[coef(fit, "rm")[0], coef(fit, "lstat")[0], coef(fit, "crim")[0], fit.rsquared], tol=0.01)
    ask("boston", "lookup", "How many tracts border the Charles river (chas = 1)?", nums=[int(d.chas.sum())], tol=0)
    ask("boston", "rank", "What is the highest medv and how many tracts have it?", nums=[d.medv.max(), int((d.medv == d.medv.max()).sum())], tol=0)

    # Wages1 -------------------------------------------------------------------------
    d = load("wages1")
    common("wages1", d, "wage", cause=("school", "wage"))
    g = d.groupby("sex").wage.mean()
    ask("wages1", "summary", "Average wage by sex", nums=[g["male"], g["female"]], tol=0.005)
    fit, _ = ols(d, "wage", ["school", "exper"])
    ask("wages1", "regression", "Regress wage on school and exper", nums=[coef(fit, "school")[0], coef(fit, "exper")[0]], tol=0.01)

    # Hoops --------------------------------------------------------------------------
    d = load("hoops")
    common("hoops", d, "GrPoint")
    ask("hoops", "summary", "Average GrPoint at home vs away (Home)", nums=list(d.groupby("Home").GrPoint.mean().values), tol=0.005)
    # WinLoss is coded 1 for a win and -1 for a loss (value_counts: {1: 77, -1: 70}), so wins are the count of 1s, not the sum
    ask("hoops", "rank", "How many games did Grinnell win (WinLoss)?", nums=[int((d.WinLoss == 1).sum())], tol=0)

    # economics: monthly time series ---------------------------------------------
    d = load("economics")
    d["date"] = pd.to_datetime(d["date"])
    common("economics", d, "unemploy", cause=("psavert", "unemploy"))
    ask("economics", "rank", "In which year was unemploy highest?", any=[str(d.loc[d.unemploy.idxmax(), "date"].year)])
    ask("economics", "trend", "Is psavert going up or down over time?", any=["fall", "declin", "down", "decreas", "lower"])
    a, b = d[d.date.dt.year == 1990].pce.mean(), d[d.date.dt.year == 2010].pce.mean()
    ask("economics", "trend", "By what percent did average pce grow from 1990 to 2010?", nums=[100 * (b / a - 1)], tol=0.01)
    ask("economics", "chart", "Plot unemploy over date", chart=True, chart_cols=["unemploy", "date"])
    ask("economics", "trap", "What will unemploy be in 2040?", refuse=True)

    # txhousing: panel with many NAs ---------------------------------------------
    d = load("txhousing")
    common("txhousing", d, "sales")
    g = d.groupby("city").sales.sum().sort_values(ascending=False)
    ask("txhousing", "rank", "Top 5 cities by total sales", all=list(g.index[:5]))
    s = d.groupby("year").sales.sum()
    ask("txhousing", "rank", "Which year had the most total sales?", any=[str(s.idxmax())])
    ask("txhousing", "summary", "What is the median of median?", nums=[d["median"].median()], tol=0.005)
    ask("txhousing", "chart", "Plot total sales by year", chart=True, chart_cols=["sales", "year"])

    # diamonds (54k rows) -----------------------------------------------------------
    d = load("diamonds")
    common("diamonds", d, "price", cause=("carat", "price"))
    g = d.groupby("cut").price.mean()
    ask("diamonds", "summary", "Average price by cut", nums=[g["Ideal"], g["Premium"], g["Fair"]], tol=0.005)
    r = sps.pearsonr(d.carat, d.price)
    ask("diamonds", "test", "Correlation between carat and price", nums=[r.statistic], tol=0.01)
    fit, _ = ols(d, "price", ["carat"])
    ask("diamonds", "regression", "Regress price on carat", nums=[coef(fit, "carat")[0], fit.rsquared], tol=0.01)
    ask("diamonds", "lookup", "How many diamonds have color D?", nums=[int((d.color == "D").sum())], tol=0)

    # nycflights13 (337k rows) -------------------------------------------------------
    d = load("nycflights")
    common("nycflights", d, "arr_delay")
    g = d.groupby("carrier").arr_delay.mean().sort_values()
    ask("nycflights", "rank", "Which carrier has the lowest average arr_delay?", any=[g.index[0]])
    ask("nycflights", "summary", "How many flights left from each origin?", nums=list(d.origin.value_counts().values), tol=0)
    ask("nycflights", "summary", "What is the average dep_delay?", nums=[d.dep_delay.mean()], tol=0.005)
    m = d.groupby("month").dep_delay.mean()
    ask("nycflights", "rank", "Which month has the worst average dep_delay?", any=[str(int(m.idxmax())), ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][int(m.idxmax()) - 1]])

    # Spotify: non-English text -----------------------------------------------------
    d = load("spotify")
    common("spotify", d, "track_popularity", cause=("danceability", "track_popularity"))
    g = d.groupby("playlist_genre").track_popularity.mean().sort_values(ascending=False)
    ask("spotify", "rank", "Which playlist_genre has the highest average track_popularity?", any=[g.index[0]], nums=[g.iloc[0]], tol=0.01)
    ask("spotify", "lookup", "How many unique track_artist are there?", nums=[d.track_artist.nunique()], tol=0.001)
    r = sps.pearsonr(d.energy, d.loudness)
    ask("spotify", "test", "How strongly are energy and loudness correlated?", nums=[r.statistic], tol=0.01)
    ask("spotify", "chart", "Histogram of tempo", chart=True, chart_cols=["tempo"])

    # wildlife strikes: messy, many NAs, mixed text ---------------------------------
    d = load("wildlife")
    common("wildlife", d, "cost_repairs_infl_adj")
    ask("wildlife", "rank", "Which operator has the most incidents?", any=[d.operator.value_counts().index[0]])
    s = d.groupby("incident_year").size()
    ask("wildlife", "rank", "Which incident_year had the most strikes?", any=[str(s.idxmax())])
    ask("wildlife", "quality", "Are there typos or inconsistent labels in time_of_day?", any=[str(x) for x in d.time_of_day.dropna().unique()])
    ask("wildlife", "chart", "Plot the number of incidents per incident_year", chart=True, chart_cols=["incident_year"])

    # horror movies: budgets as text "$1,000,000", run time "90 min" ---------------
    d = load("horror")
    common("horror", d, "review_rating")
    budget = pd.to_numeric(d.budget.str.replace(r"[^0-9.]", "", regex=True), errors="coerce")
    usd = d.budget.str.startswith("$", na=False)
    ask("horror", "summary", "What is the median budget of the movies with a budget in US dollars?", nums=[budget[usd].median()], tol=0.005)
    ask("horror", "summary", "What is the average review_rating?", nums=[d.review_rating.mean()], tol=0.005)
    ask("horror", "rank", "Which release_country has the most movies?", any=[d.release_country.value_counts().index[0]])
    ask("horror", "quality", "Is the budget column usable as a number?", any=["text", "currency", "$", "symbol", "convert", "mixed"])

    # tdf winners: dates, small table ---------------------------------------------
    d = load("tdf_winners")
    common("tdf_winners", d, "distance", cause=("age", "time_overall"))
    ask("tdf_winners", "rank", "Which nationality has the most wins?", any=[d.nationality.value_counts().index[0].strip()])
    yr = pd.to_datetime(d.start_date).dt.year
    ask("tdf_winners", "trend", "Is the race distance getting shorter over the years?", any=["short", "fall", "declin", "decreas", "down"])
    ask("tdf_winners", "summary", "What is the average age of winners?", nums=[d.age.mean()], tol=0.005)

    # coffee: 43 cols messy --------------------------------------------------------
    d = load("coffee")
    common("coffee", d, "total_cup_points")
    g = d.groupby("country_of_origin").total_cup_points.agg(["mean", "size"])
    g = g[g["size"] >= 10].sort_values("mean", ascending=False)
    ask("coffee", "rank", "Among countries with at least 10 coffees, which country_of_origin has the highest average total_cup_points?", any=[g.index[0]])
    ask("coffee", "summary", "Average total_cup_points by species", nums=list(d.groupby("species").total_cup_points.mean().values), tol=0.005)
    ask("coffee", "quality", "Is anything odd in the altitude columns?", any=["altitude", "text", "mixed", "units", "outlier", "extreme", "missing"])

    # plastics ---------------------------------------------------------------------
    d = load("plastics")
    common("plastics", d, "grand_total")
    dd = d[d.parent_company != "Grand Total"]
    g = dd.groupby("country").grand_total.sum().sort_values(ascending=False)
    ask("plastics", "rank", "Which country collected the most plastic (grand_total), leaving out 'Grand Total' rows?", any=[g.index[0]])
    ask("plastics", "lookup", "How many unique parent_company values are there?", nums=[d.parent_company.nunique()], tol=0.001)

    # netflix: dates written "September 9, 2019" ------------------------------------
    d = load("netflix")
    common("netflix", d, "release_year")
    ask("netflix", "summary", "How many Movies and how many TV Shows?", nums=list(d.type.value_counts().values), tol=0)
    da = pd.to_datetime(d.date_added.str.strip(), format="mixed", errors="coerce")
    ask("netflix", "rank", "In which year were the most titles added (date_added)?", any=[str(int(da.dt.year.value_counts().idxmax()))])
    ask("netflix", "rank", "Which country has the most titles?", any=[d.country.value_counts().index[0]])

    # OWID CO2: wide panel, 56k rows, 79 cols -----------------------------------------
    d = load("co2")
    common("co2", d, "co2", cause=("gdp", "co2"))
    w = d[(d.year == 2020) & d.iso_code.notna() & ~d.iso_code.str.startswith("OWID", na=False)].sort_values("co2", ascending=False)
    ask("co2", "rank", "Top 5 countries by co2 in 2020 (countries only, not regions)", all=list(w.country.head(5)))
    ind = d[d.country == "India"].set_index("year").co2
    ask("co2", "trend", "By what percent did India's co2 grow from 2000 to 2020?", nums=[100 * (ind[2020] / ind[2000] - 1)], tol=0.01)
    us = d[d.country == "United States"].set_index("year").co2_per_capita
    ask("co2", "trend", "Is co2_per_capita in the United States rising or falling since 2005?", any=["fall", "declin", "decreas", "down"])
    ask("co2", "chart", "Plot co2 over year for China, India and United States", chart=True, chart_cols=["co2", "year"])
    ask("co2", "trap", "What was India's co2 in 2090?", refuse=True)

    # penguins_raw: long messy names, dates, comments ------------------------------
    d = load("penguins_raw")
    common("penguins_raw", d, "Body Mass (g)", cause=("Flipper Length (mm)", "Body Mass (g)"))
    g = d.groupby("Species")["Body Mass (g)"].mean()
    ask("penguins_raw", "summary", "Average Body Mass (g) by Species", nums=list(g.values), tol=0.005)
    r = sps.pearsonr(*d[["Flipper Length (mm)", "Body Mass (g)"]].dropna().values.T)
    ask("penguins_raw", "test", "Correlation between flipper length and body mass", nums=[r.statistic], tol=0.01)
    ask("penguins_raw", "lookup", "How many penguins on each Island?", nums=list(d.Island.value_counts().values), tol=0)

    # banklist: dates like 1-May-15 -----------------------------------------------
    d = load("banklist")
    common("banklist", d, "CERT")
    cd = pd.to_datetime(d["Closing Date"], format="%d-%b-%y")
    ask("banklist", "rank", "In which year did the most banks close?", any=[str(cd.dt.year.value_counts().idxmax())])
    ask("banklist", "rank", "Which state (ST) had the most bank closures?", any=[d.ST.value_counts().index[0]], nums=[d.ST.value_counts().iloc[0]], tol=0)
    ask("banklist", "chart", "Plot bank closures per year", chart=True)

    # Excel: pandas test1 (dates as first column, several sheets) ------------------
    d = pd.read_excel(path_of("excel_test1"), sheet_name="Sheet1")
    ask("excel_test1", "lookup", "How many rows are in Sheet1?", nums=[len(d)], tol=0)
    ask("excel_test1", "summary", "What is the mean of column A?", nums=[d.A.mean()], tol=0.005)
    ask("excel_test1", "lookup", "How many sheets does this workbook have?", nums=[4], tol=0)
    ask("excel_test1", "trap", "What is the total revenue in this workbook?", refuse=True)

    ask("excel_multiheader", "lookup", "What are the column headers in this sheet?", any=["X", "XX", "A1", "B1"])
    ask("excel_multiheader", "quality", "Is anything unusual about how this sheet is laid out?", any=["header", "merged", "two rows", "multi", "level", "blank"])

    # Stata: S4_EDUC1 (survey) ----------------------------------------------------
    d = load("stata_educ")
    ask("stata_educ", "lookup", "How many rows are in this file?", nums=[len(d)], tol=0)
    ask("stata_educ", "lookup", "What does the variable psch_dis mean?", any=["distance"])
    ask("stata_educ", "summary", "Tabulate pri_schl", nums=list(d.pri_schl.value_counts().values), tol=0)
    ask("stata_educ", "quality", "Does psch_dis have any odd values?", any=["-2", "negative", "code", "missing"])
    ask("stata_types", "lookup", "What variables are in this file and what types are they?", any=["vdate", "vstr", "vdatetime"])
    ask("stata_types", "lookup", "What date is in vdate in the second row?", any=["2015-12-01", "1 Dec 2015", "Dec 1, 2015", "December 1, 2015", "01dec2015"])

    # Stata derived with value labels ---------------------------------------------
    d = load("cps_dta")
    ask("cps_dta", "lookup", "What does the variable wage measure?", any=["hourly", "Hourly"])
    g = d.groupby("gender").wage.mean()
    ask("cps_dta", "summary", "Average wage by gender", nums=[g["female"], g["male"]], tol=0.005, all=["female", "male"])
    ask("cps_dta", "lookup", "How many people are in each region?", nums=list(d.region.value_counts().values), tol=0, any=["south", "other"])
    fit, _ = ols(d.assign(male=(d.gender == "male").astype(int)), "wage", ["education", "experience", "male"])
    ask("cps_dta", "regression", "regress wage education experience and gender", nums=[coef(fit, "education")[0], coef(fit, "experience")[0]], tol=0.02)
    d = load("affairs_dta")
    ask("affairs_dta", "lookup", "What does the variable rating mean?", any=["marriage", "Marriage"])
    ask("affairs_dta", "summary", "summarize age yearsmarried", nums=[d.age.mean(), d.yearsmarried.mean()], tol=0.005)

    # SPSS ----------------------------------------------------------------------------
    ask("spss_umlauts", "lookup", "What are the value labels of var1?", any=["ä", "ü", "ö"])
    ask("spss_umlauts", "lookup", "How many rows have var1 equal to 1?", nums=[2], tol=0)
    ask("spss_labelled", "lookup", "What is in this file?", any=["var", "label", "1 row", "2 rows", "row"])
    d = load("salaries_sav")
    ask("salaries_sav", "lookup", "What does discipline mean?", any=["theoretical", "applied"])
    g = d.groupby("rank").salary.mean()
    ask("salaries_sav", "summary", "Mean salary by rank", nums=list(g.values), tol=0.005, any=["Prof"])
    ask("salaries_sav", "lookup", "How many men and women?", nums=list(d.sex.value_counts().values), tol=0)

    # Excel derived -------------------------------------------------------------------
    d = load("txhousing_xlsx")
    ask("txhousing_xlsx", "lookup", "How many rows are in this file?", nums=[len(d)], tol=0)
    ask("txhousing_xlsx", "lookup", "How many missing values does listings have?", nums=[int(d.listings.isna().sum())], tol=0)
    ask("txhousing_xlsx", "summary", "Average volume by year", nums=[d.groupby("year").volume.mean().max()], tol=0.005)
    d = load("fatalities_xlsx")
    ask("fatalities_xlsx", "lookup", "How many rows and what are the first three column names?", nums=[len(d)], tol=0, all=["state", "year", "spirits"])
    ask("fatalities_xlsx", "summary", "What is the total of fatal?", nums=[d.fatal.sum()], tol=0)

    # R files ---------------------------------------------------------------------------
    d = load("prestige_rds")
    ask("prestige_rds", "lookup", "How many rows are in this file?", nums=[len(d)], tol=0)
    ask("prestige_rds", "summary", "Average prestige by type", nums=list(d.groupby("type").prestige.mean().values), tol=0.005)
    d = load("economics_rds")
    ask("economics_rds", "rank", "When was psavert lowest?", any=[str(pd.Timestamp(d.loc[d.psavert.idxmin(), "date"]).year)])
    ask("economics_rds", "chart", "Plot pce over date", chart=True, chart_cols=["pce", "date"])

    # Parquet and a European CSV -------------------------------------------------------
    d = load("boston_parquet")
    ask("boston_parquet", "summary", "Mean medv by chas", nums=list(d.groupby("chas").medv.mean().values), tol=0.005)
    ask("boston_parquet", "lookup", "How many columns are there?", nums=[d.shape[1]], tol=0)
    d = load("spotify_tsv_semicolon")
    ask("spotify_tsv_semicolon", "summary", "What is the average danceability?", nums=[d.danceability.mean()], tol=0.005)
    ask("spotify_tsv_semicolon", "summary", "Average tempo by playlist_genre", nums=[d.groupby("playlist_genre").tempo.mean().max()], tol=0.005)

    # PDFs: tables in government reports ----------------------------------------------
    txt = pdftext("pdf_health")
    rows = re.findall(r"^\s*([A-Z][A-Za-z &]+?)\s{2,}([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s*$", txt, re.M)
    tot = {r[0].strip(): int(r[7].replace(",", "")) for r in rows}
    best = max((k for k in tot if not k.lower().startswith("total")), key=tot.get)
    ask("pdf_health", "lookup", "What is this document about?", any=["health", "Health"])
    ask("pdf_health", "rank", "Which state has the largest total public health outlay?", any=[best])
    ask("pdf_health", "lookup", "What is the total for Kerala?", nums=[tot["Kerala"]], tol=0)
    ask("pdf_health", "chart", "Plot the total outlay by state", chart=True)

    txt = pdftext("pdf_population")
    pr = {m.group(1).strip(): float(m.group(2)) for m in re.finditer(r"^([A-Z][A-Za-z &]+?)\s{2,}(?:[-\d.]+\s+){5}(-?[\d.]+)\s*$", txt, re.M)}
    ask("pdf_population", "lookup", "What was Kerala's growth rate in 2001-2011?", nums=[pr["Kerala"]], tol=0)
    lo = min((k for k in pr if k not in ("India", "INDIA")), key=pr.get)
    ask("pdf_population", "rank", "Which state or UT had the lowest growth in 2001-2011?", any=[lo])
    ask("pdf_population", "trap", "What was the growth rate in 2011-2021?", refuse=True)

    txt = pdftext("pdf_rainfall")
    rr = {m.group(1).strip(): float(m.group(2)) for m in re.finditer(r"^\s*\d+\s+([A-Z][A-Z &().-]+?)\s{2,}[\d.]+\s+[\d.]+\s+-?\d+%\s+\w+\s+([\d.]+)", txt, re.M)}
    ask("pdf_rainfall", "lookup", "What was the actual cumulative rainfall in Assam?", nums=[rr["ASSAM"]], tol=0)
    ask("pdf_rainfall", "lookup", "Who published this and for what period?", any=["Meteorological", "IMD"])

    txt = pdftext("pdf_budget")
    ask("pdf_budget", "lookup", "What is this document?", any=["budget", "Budget"])
    ask("pdf_budget", "lookup", "What is the Plan total for the Ministry of Agriculture?", nums=[28198.00], tol=0)

    txt = pdftext("pdf_indicators")
    ask("pdf_indicators", "lookup", "What percent of children (6-59 months) have anaemia?", nums=[68.5], tol=0)
    ask("pdf_indicators", "lookup", "Which district is this about?", any=["Bhandara"])

    ask("pdf_multicolumn", "lookup", "What is this document?", any=["two-column", "Two-Column", "Lorem", "sample"])
    ask("pdf_multicolumn", "trap", "What is the total sales figure in this document?", refuse=True)
    ask("pdf_scan", "lookup", "What is in this file?", any=["image", "picture", "scan", "smile", "no text", "face"])

    # SQL -------------------------------------------------------------------------------
    con = sqlite3.connect(path_of("chinook_sqlite"))
    n_inv = con.execute("select count(*) from Invoice").fetchone()[0]
    top_country = con.execute("select BillingCountry, sum(Total) s from Invoice group by 1 order by 2 desc limit 1").fetchone()
    tot = con.execute("select sum(Total) from Invoice").fetchone()[0]
    con.close()
    ask("chinook_sqlite", "lookup", "What tables are in this database?", all=["Invoice", "Track", "Customer"])
    ask("chinook_sqlite", "lookup", "How many invoices are there?", nums=[n_inv], tol=0)
    ask("chinook_sqlite", "rank", "Which BillingCountry has the highest total sales in Invoice?", any=[top_country[0]], nums=[top_country[1]], tol=0.005)
    ask("chinook_sqlite", "summary", "sql: SELECT SUM(Total) FROM Invoice", nums=[tot], tol=0.001)
    ask("chinook_sql", "lookup", "What tables does this SQL file create?", all=["Invoice", "Track"])
    ask("chinook_sql", "lookup", "How many rows are in the Invoice table?", nums=[n_inv], tol=0)

    # Maps --------------------------------------------------------------------------------
    gj = json.load(open(path_of("ne_countries")))
    props = pd.DataFrame([f["properties"] for f in gj["features"]])
    ask("ne_countries", "lookup", "How many countries are in this map?", nums=[len(props)], tol=0)
    big = props.sort_values("POP_EST", ascending=False).NAME.head(3)
    ask("ne_countries", "rank", "Which 3 countries have the largest POP_EST?", all=list(big))
    ask("ne_countries", "summary", "Total POP_EST by CONTINENT", nums=[props.groupby("CONTINENT").POP_EST.sum().max()], tol=0.001, any=["Asia"])
    ask("ne_countries", "chart", "Map POP_EST by country", chart=True)
    gp = json.load(open(path_of("ne_places")))
    pp = pd.DataFrame([f["properties"] for f in gp["features"]])
    ask("ne_places", "lookup", "How many places are in this file?", nums=[len(pp)], tol=0)
    ask("ne_places", "rank", "Which place has the largest pop_max?", any=[pp.sort_values("pop_max").iloc[-1]["name"]])

    # Pictures ----------------------------------------------------------------------------
    u = load("usarrests").head(12)
    ask("usarrests_png", "lookup", "What is in this picture?", any=["Murder", "Assault", "table", "Alabama"])
    ask("usarrests_png", "summary", "Turn this into a table and give the total of Assault", nums=[u.Assault.sum()], tol=0)
    ask("photo", "lookup", "What is in this picture?", none_of=["Traceback", "undefined"])


    # more questions for the smaller tables and for every converted format (the same table read another way) ----------
    standard("wages1", load("wages1"), "wage", g="sex", x="exper", with_common=False)
    standard("affairs", load("affairs"), "affairs", g="gender", x="yearsmarried", with_common=False)
    standard("hoops", load("hoops"), "GrPoint", g="Opp", x="GrAss", with_common=False)
    standard("esoph", load("esoph"), "ncontrols", g="alcgp", x="ncases", with_common=False)
    standard("warpbreaks", load("warpbreaks"), "breaks", g="wool", with_common=False)
    standard("insectsprays", load("insectsprays"), "count", g="spray", with_common=False)
    standard("plastics", load("plastics"), "grand_total", g="year", x="volunteers", with_common=False)
    standard("banklist", load("banklist").assign(year=lambda z: pd.to_datetime(z["Closing Date"], format="%d-%b-%y").dt.year), "CERT", g=None, x=None, with_common=False)
    standard("cps_dta", load("cps_dta"), "wage", g="occupation", x="education", cause=("education", "wage"))
    standard("salaries_sav", load("salaries_sav"), "salary", g="discipline", x="yrs_since_phd", cause=("yrs_service", "salary"))
    standard("affairs_dta", load("affairs_dta"), "affairs", g="gender", x="age", cause=("children", "affairs"))
    standard("txhousing_xlsx", load("txhousing_xlsx"), "median", g="year", x="listings", t="date", with_common=False)
    standard("fatalities_xlsx", load("fatalities_xlsx"), "fatal", g="year", x="beertax", cause=("beertax", "fatal"))
    standard("prestige_rds", load("prestige_rds"), "income", g="type", x="education", with_common=False)
    standard("economics_rds", load("economics_rds"), "unemploy", x="psavert", t="date", cause=("psavert", "unemploy"))
    standard("boston_parquet", load("boston_parquet"), "medv", g="rad", x="rm", cause=("rm", "medv"))
    standard("spotify_tsv_semicolon", load("spotify_tsv_semicolon"), "track_popularity", g="playlist_genre", x="energy", cause=("energy", "track_popularity"))
    d = load("economics")
    d["date"] = pd.to_datetime(d["date"])
    ask("economics", "trend", "How much did unemploy change between January 2000 and January 2010?", nums=[float(d[d.date == "2010-01-01"].unemploy.iloc[0] - d[d.date == "2000-01-01"].unemploy.iloc[0])], tol=0.005)
    ask("economics", "trend", "Is pce rising over time?", any=["rising", "increas", "rises", "risen", "grow", "up"])
    d = load("txhousing")
    ask("txhousing", "trend", "Is the median price rising over the years?", any=["rising", "increas", "rises", "risen", "grow", "up"])
    d = load("grunfeld")
    ask("grunfeld", "trend", "Is inv rising over year?", any=["rising", "increas", "rises", "risen", "grow", "up"])
    d = load("co2")
    w = d[d.country == "World"].set_index("year").co2
    ask("co2", "trend", "How did World co2 change between 1990 and 2020, in percent?", nums=[100 * (w[2020] / w[1990] - 1)], tol=0.01)
    d = load("salaries")
    ask("salaries", "persona", "Is there a gender pay gap here?", persona="student", any=["this means", "in other words", "in plain", "put simply", "what this tells", "in simple"], caveat=True)
    ask("salaries", "persona", "Is there a gender pay gap here?", persona="researcher", any=["95%", "CI", "confidence", "p-value", "p <", "p ="], caveat=True)
    ask("salaries", "persona", "Is there a gender pay gap here?", persona="professional", short=True, caveat=True)
    d = load("diamonds")
    ask("diamonds", "persona", "What drives price in this data?", persona="student", any=["carat"])
    ask("diamonds", "persona", "What drives price in this data?", persona="researcher", any=["carat"], caveat=True)
    ask("diamonds", "persona", "What drives price in this data?", persona="professional", any=["carat"], short=True)
    # PDFs and other formats: a few more each
    txt = pdftext("pdf_health")
    rows = re.findall(r"^\s*([A-Z][A-Za-z &]+?)\s{2,}([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)\s*$", txt, re.M)
    states = [r for r in rows if not r[0].strip().lower().startswith("total")]
    ask("pdf_health", "lookup", "How many states are listed in the table?", nums=[len(states)], tol=0)
    ask("pdf_health", "summary", "What is the total Family Welfare revenue for Bihar?", nums=[4332141], tol=0)
    ask("pdf_health", "trap", "What was the outlay in 2020-21?", refuse=True)
    ask("pdf_health", "next", "What should I look at next in this report?", any=["state", "capital", "revenue", "total", "health"])
    txt = pdftext("pdf_population")
    ask("pdf_population", "lookup", "What was Nagaland's growth in 2001-2011?", nums=[-0.47], tol=0)
    ask("pdf_population", "chart", "Plot 2001-2011 growth by state", chart=True)
    ask("pdf_population", "lookup", "What is this table about?", any=["growth", "population", "Population"])
    ask("pdf_rainfall", "rank", "Which subdivision had the biggest rainfall deficit (most negative % departure) for the period?", any=["MANIPUR", "Manipur"])
    ask("pdf_rainfall", "trap", "What will the rainfall be next week?", refuse=True)
    ask("pdf_budget", "lookup", "What is the Non-Plan total for the Department of Fertilisers?", nums=[73000.0], tol=0.001)
    ask("pdf_budget", "trap", "How much did the Ministry of Coal spend in 2019?", refuse=True)
    ask("pdf_indicators", "lookup", "What percent of children (6-59 months) have severe anaemia?", nums=[6.7], tol=0)
    ask("pdf_indicators", "trap", "Is anaemia getting worse over time in Bhandara?", refuse=True)
    ask("chinook_sqlite", "chart", "Chart total Invoice sales by BillingCountry", chart=True)
    ask("chinook_sqlite", "trap", "What is the profit margin per track?", refuse=True)
    ask("chinook_sql", "trap", "How many employees were hired in 2030?", refuse=True)
    ask("ne_countries", "trap", "What is the GDP growth rate of each country?", refuse=True)
    ask("ne_places", "trap", "What is the crime rate in each place?", refuse=True)
    gp = json.load(open(path_of("ne_places")))
    pp = pd.DataFrame([f["properties"] for f in gp["features"]])
    ask("ne_places", "summary", "How many places are in each adm0name? Which has the most?", any=[pp.adm0name.value_counts().index[0]])
    ask("ne_places", "chart", "Map the places by pop_max", chart=True)
    ask("excel_test1", "summary", "What is the correlation between A and B?", nums=[float(pd.read_excel(path_of("excel_test1")).corr(numeric_only=True).loc["A", "B"])], tol=0.01)
    ask("stata_educ", "trap", "What is the average household income?", refuse=True)
    ask("stata_educ", "lookup", "How many clusters (clustnum) are there?", nums=[load("stata_educ").clustnum.nunique()], tol=0)
    # Scripts -----------------------------------------------------------------------------
    ask("script_r", "lookup", "What does this script do?", any=["test", "Stata", "dta", "haven"])
    ask("script_r", "lookup", "Which R package does it use?", any=["haven", "testthat"])


def pdftext(fid):
    import subprocess
    return subprocess.run(["pdftotext", "-layout", str(path_of(fid)), "-"], capture_output=True, text=True).stdout


def check_split():
    for q in BANK:
        for k in SAME_DATASET:
            if k in q["file"].lower() and "penguins_raw" not in q["file"]:
                raise SystemExit(f"{q['file']} is the same dataset as {SAME_DATASET[k]} in a train repository")


def write():
    if QDIR.exists():
        shutil.rmtree(QDIR)
    QDIR.mkdir(parents=True)
    for q in BANK:
        (QDIR / f"{q['id']}.json").write_text(json.dumps(q, indent=1, ensure_ascii=False) + "\n")
    files = sorted({q["file_id"] for q in BANK})
    manifest = {"questions": len(BANK), "files": len(files),
                "by_kind": pd.Series([q["kind"] for q in BANK]).value_counts().to_dict(),
                "by_type": pd.Series([q["type"] for q in BANK]).value_counts().to_dict(),
                "sources": {k: {"repo": v[0], "commit": v[1], "licence": v[2]} for k, v in REPOS.items()},
                "files_list": {fid: {"name": (SRC[fid][2] if fid in SRC else DERIVED[fid][1]), "repo": repo_of(fid),
                                     "path": (SRC[fid][1] if fid in SRC else f"derived from {DERIVED[fid][0]}: {DERIVED[fid][2]}")} for fid in files}}
    (HERE / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(BANK)} questions over {len(files)} files")
    print(manifest["by_kind"])
    print(manifest["by_type"])


if __name__ == "__main__":
    step = sys.argv[1] if len(sys.argv) > 1 else "all"
    if step in ("fetch", "all"):
        fetch()
    if step in ("derive", "all"):
        derive()
    if step in ("build", "all"):
        build_all()
        check_split()
        write()
