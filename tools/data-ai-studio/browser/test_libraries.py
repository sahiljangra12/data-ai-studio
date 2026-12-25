"""Libraries in the Python and R consoles: the person's own code gets the whole of Python and any library with a browser build
or plain Python source; the AI's code stays checked; the table never leaves; figures from Plotly, Altair, Bokeh and R widgets
are drawn; Stop ends a run. Needs jsDelivr and PyPI (see libnet.py for a machine without them)."""
import csv, os, random, re, tempfile
from playwright.sync_api import sync_playwright
from lib import BASE, make, check, res, shot
import libnet

random.seed(1); F = os.path.join(tempfile.mkdtemp(), "shop.csv"); rows = []
for i in range(200): u, q = random.randint(1, 9), round(random.gauss(50, 8), 2); rows.append([random.choice(["East", "West", "North"]), u, q, round(u * q + random.gauss(0, 20), 2)])
with open(F, "w", newline="") as fh: w = csv.writer(fh); w.writerow(["region", "units", "price", "revenue"]); w.writerows(rows)

with sync_playwright() as pw:
    b = pw.chromium.launch(); c, p, errs = make(b, public=True); libnet.attach(c); c.route("https://repo.r-wasm.org/**", lambda r: r.abort())
    outside = []; p.on("request", lambda r: outside.append((r.method, r.url, r.post_data)) if not r.url.startswith((BASE, "data:", "blob:")) else None)
    p.goto(BASE); p.set_input_files("#file", F); p.wait_for_function("() => T && T.name === 'shop.csv'", timeout=60000); p.click("#v-python"); p.wait_for_selector("#cd-box")
    def run(code, mode="python", timeout=300000):
        p.evaluate("m => document.querySelector(`#cd-modes button[data-m=\"${m}\"]`).click()", mode); k = p.locator("#cd-log .cd-entry").count(); p.fill("#cd-box", code); p.click("#cd-run")
        p.wait_for_function("k => document.querySelectorAll('#cd-log .cd-entry').length > k && !document.querySelector('#cd-run').disabled", arg=k, timeout=timeout)
        e = p.locator("#cd-log .cd-entry").last; return e, "\n".join(x for x in e.evaluate("e => [...e.children].slice(1).map(k => k.textContent)"))
    bad = lambda e: e.locator(".cd-out.err").all_inner_texts()

    e, t = run("import os, sys\nopen('note.txt', 'w').write('kept')\nprint(open('note.txt').read(), eval('6*7'), getattr(os, 'name'))\nprint('to stderr', file=sys.stderr)")
    check("the person's code has the whole of Python: open, eval, getattr, the real os", "kept 42 posix" in t and not bad(e), t[:200]); check("what goes to stderr is shown, quietly", "to stderr" in e.locator(".quiet").all_inner_texts()[0], t[:200])
    for name, code, want in [
        ("Polars", "import polars as pl\npl.from_pandas(df).group_by('region').agg(pl.len().alias('n')).sort('region')", r"East\D*\d+"),
        ("XGBoost", "from xgboost import XGBRegressor\nm = XGBRegressor(n_estimators=30).fit(df[['units','price']], df.revenue)\nprint('fit', m.score(df[['units','price']], df.revenue) > .95)", "fit True"),
        ("LightGBM", "import lightgbm as lgb\nprint('fit', lgb.LGBMRegressor(verbose=-1).fit(df[['units','price']], df.revenue).score(df[['units','price']], df.revenue) > .9)", "fit True"),
        ("SymPy", "import sympy as sp\nx = sp.symbols('x')\nsp.integrate(2*x, x)", r"x\*\*2"),
        ("Parquet", "df.to_parquet('o.parquet')\npd.read_parquet('o.parquet').shape", "200"),
        ("Excel", "df.to_excel('o.xlsx', index=False)", "Save o.xlsx"),
        ("lifelines (a need of it is on PyPI only as source; it asks for an older pandas, which is said)", "from lifelines import KaplanMeierFitter\nprint('median', KaplanMeierFitter().fit(df.revenue.clip(lower=1), df.units > 0).median_survival_time_ > 0)", r"(?s)check its results.*median True"),
        ("linearmodels, from source", "from linearmodels.panel import PanelOLS\nd = df.assign(t=df.groupby('region').cumcount()).set_index(['region','t'])\nr = PanelOLS(d.revenue, d[['units','price']], entity_effects=True).fit().params\nz = d[['revenue','units','price']] - d.groupby('region')[['revenue','units','price']].transform('mean')\nprint('same', np.allclose(r, np.linalg.lstsq(z[['units','price']], z.revenue, rcond=None)[0]))", "same True"),
        ("arch, from source: GARCH(1,1) gives what desktop Python gives", "from arch import arch_model\ne = np.random.default_rng(0).normal(size=800); y = np.zeros(800); s = 1.\nfor i in range(1, 800):\n    s = .2 + .3*y[i-1]**2 + .5*s; y[i] = e[i]*s**.5\nprint(arch_model(y).fit(disp='off').params.round(2).tolist())", r"-0\.02, 0\.24, 0\.22, 0\.51"),
        ("pip install lines and notebook magics", "!pip install tabulate --quiet\n%matplotlib inline\nfrom tabulate import tabulate\nprint(tabulate([[1, 2]], headers=['a', 'b']))", r"a\s+b"),
    ]: e, t = run(code); check(name, re.search(want, t) and not bad(e), t[:300])

    # figures
    e, t = run("import plotly.express as px\npx.scatter(df, x='units', y='revenue', color='region', title='Units and revenue').show()"); f = e.locator("iframe")
    ok = f.count() == 1 and f.get_attribute("sandbox") == "allow-scripts allow-downloads"; fr = e.frame_locator("iframe"); fr.locator(".gtitle").wait_for(timeout=60000)
    check("Plotly: an interactive figure, in a frame of its own", ok and "Units and revenue" in fr.locator(".gtitle").text_content() and fr.locator(".scatterlayer .trace").count() == 3)
    e, t = run("from bokeh.plotting import figure, show\nq = figure(height=300); q.line([1,2,3],[3,1,2]); show(q)"); e.frame_locator("iframe").locator(".bk-Figure").first.wait_for(timeout=60000); check("Bokeh: show() draws in the output", True)
    e, t = run("import altair as alt\nalt.Chart(df).mark_point().encode(x='units', y='revenue')"); e.locator(".cd-vega svg.marks").wait_for(timeout=60000); check("Altair: a chart as the last line is drawn", e.locator(".cd-vega svg.marks").count() == 1)
    e, t = run("from plotnine import ggplot, aes, geom_point\nggplot(df, aes('units','revenue')) + geom_point()"); check("plotnine: a picture", e.locator(".cd-fig img").count() == 1 and not bad(e), t[:200])
    e, t = run("import folium\nfolium.Map([39.29, -76.61], zoom_start=12)"); check("folium: a map in a frame, and the page to save", e.locator("iframe").count() == 1 and e.locator("a:text('Save as a web page')").count() == 1, t[:200])
    e, t = run("df.head(3).style.background_gradient()"); check("a styled table", e.locator("iframe").count() == 1 and not bad(e), t[:200])

    # what cannot work says so, with something that does
    for name, code, want in [("PyTorch", "import torch", "sklearn.neural_network"), ("Prophet", "from prophet import Prophet", "statsmodels"), ("yfinance", "import yfinance", "upload it to the studio"), ("a library that needs a compiler", "import hmmlearn.hmm", "no version for the browser"),
        ("a name nobody has", "import nosuchlibraryxyz", "not found on PyPI"), ("a file on the person's computer", "open('mine.csv')", "already here as df"), ("requests", "import requests\nrequests.get('https://example.com')", "no internet access"), ("pd.read_csv from the web", "pd.read_csv('https://example.com/a.csv')", "no internet access"), ("the page itself", "import js", "closed to scripts")]:
        e, t = run(code); check(f"not possible, and said plainly: {name}", bad(e) and want in t, t[:300])
    e, t = run("try:\n    import torch\nexcept ImportError:\n    print('went another way')"); check("a script with its own fallback carries on", "went another way" in t and not bad(e))
    e, t = run("import urllib.request, asyncio\nfrom pyodide_js import _api"); check("no way from a script into the page", bool(bad(e)), t[:200])
    r = p.evaluate("() => Py.run(\"open('x','w')\", null, null).then(r => r.error || 'ran')"); check("code the AI runs by itself is still checked", "may not be used" in r, r)

    # nothing but names went out
    hosts = {re.sub(r"^https?://([^/]+).*", r"\1", u) for m, u, d in outside if "/assets/lab/visits.js" not in u}; lib = [x for x in outside if any(h in x[1] for h in ("jsdelivr", "pypi.org", "pythonhosted"))]
    check("downloads are plain GETs for named files, with nothing in them", lib and all(m == "GET" and not d and "?" not in u for m, u, d in lib), [x for x in lib if x[0] != "GET" or "?" in x[1]][:3]); check("no other site was asked for anything but figure parts", hosts <= {"open-data-ai.netlify.app", "cdn.jsdelivr.net", "pypi.org", "files.pythonhosted.org", "cdnjs.cloudflare.com", "code.jquery.com", "netdna.bootstrapcdn.com", "sahiljangra12.github.io", "a.tile.openstreetmap.org", "b.tile.openstreetmap.org", "c.tile.openstreetmap.org", "tile.openstreetmap.org"}, hosts); check("no request held the table", not [u for m, u, d in outside if "revenue" in u + str(d or "")])

    # R
    e, t = run('message("Attaching package: x"); warning("careful"); mean(data$revenue)', "r"); mean = sum(r[3] for r in rows) / len(rows)
    check("R: a package's message is quiet, a warning stands out, the result is there", "Attaching package" in e.locator(".quiet").first.inner_text() and "careful" in e.locator(".err.soft").first.inner_text() and f"{mean:.4f}"[:6] in t and not e.locator(".cd-out.err:not(.soft)").count(), t[:300])
    e, t = run('webr::eval_js("globalThis.__studioLoader")', "r"); check("R: the package loader's repair is in place", "[1] 1" in t, t)
    e, t = run("library(rstanarm)", "r"); check("R: a package with no browser build names another", "lme4" in t, t[:300])
    e, t = run('''d <- "/tmp/w"; dir.create(file.path(d, "lib/css"), recursive = TRUE); writeLines("document.addEventListener('DOMContentLoaded', () => { const a = document.querySelector('#a'); a.textContent = 'drawn ' + getComputedStyle(a).color; });", file.path(d, "lib/a.js")); writeLines("#a { color: rgb(1, 2, 3); height: 200px }", file.path(d, "lib/css/a.css"))
writeLines('<!DOCTYPE html><html><head><script src="lib/a.js"></script><link href="lib/css/a.css" rel="stylesheet" /></head><body><div id="a">no</div></body></html>', file.path(d, "index.html")); .studio$pages <- d''', "r")
    e.frame_locator("iframe").locator("text=drawn rgb(1, 2, 3)").wait_for(timeout=20000); check("R: a widget's page is drawn with its own scripts and styles", True)

    # Stop
    for m, forever in (("r", "while (TRUE) {}"), ("python", "while True: pass")):
        p.evaluate("m => document.querySelector(`#cd-modes button[data-m=\"${m}\"]`).click()", m); p.fill("#cd-box", forever); p.click("#cd-run"); p.wait_for_timeout(2500); p.click(".cd-stop"); p.wait_for_function("() => !document.querySelector('#cd-run').disabled", timeout=15000)
        s = p.locator("#cd-log .cd-entry").last.inner_text(); e, t = run("nrow(data)" if m == "r" else "len(df)", m); check(f"Stop ends an endless {m} run, and the next one works", "Stopped." in s and "200" in t, (s, t))
    check("no Stop button is left when nothing runs", p.locator(".cd-stop").count() == 0); shot(p, "libraries.png")
    real = [x for x in errs if "sandboxed" not in x and "net::" not in x and not (libnet.FULL and "L is not defined" in x)]; check("no errors in the page", not real, real[:3]); b.close()
print(f"{sum(res)} of {len(res)} checks passed"); raise SystemExit(0 if all(res) else 1)
