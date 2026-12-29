"""Data AI Studio: the Python side of the analysis engine.

It runs inside the visitor's browser (Pyodide in a web worker, see py-worker.js). The open table is here as the pandas
DataFrame `df`. The AI writes short pandas code; run() checks it, runs it, and hands back what it printed, the value of its
last line, anything it asked to show (tables and charts), and the table itself when the code changed it.

Two ways to run. Code the AI runs by itself is checked first (check(): a list of analysis libraries, no eval, no open).
Code the person runs in the Python console is theirs: any library, the whole of Python (run(code, True)).

Nothing here can reach the network while code runs: the worker blocks it. Libraries are fetched before the code starts, by
name only (needs(), and install in py-worker.js).
Tested by tools/data-ai-studio/check_engine.mjs.
"""
import ast
import builtins as _b
import contextlib
import io
import json
import math
import warnings

import numpy as np
import pandas as pd

warnings.simplefilter("ignore")
pd.set_option("display.width", 120, "display.max_columns", 20, "display.max_rows", 40, "display.float_format", lambda v: f"{v:,.6g}")

# ---------- what code may do ----------
ALLOWED = {
    "pandas", "numpy", "scipy", "statsmodels", "sklearn", "patsy", "dateutil", "math", "statistics", "re", "datetime", "collections",
    "itertools", "functools", "operator", "json", "string", "textwrap", "decimal", "fractions", "random", "calendar", "time", "typing",
    "dataclasses", "enum", "numbers", "bisect", "heapq", "copy", "unicodedata", "difflib", "warnings", "io",
    "matplotlib", "mpl_toolkits", "csv", "seaborn", "pathlib", "glob", "os", "sys", "duckdb", "pyreadstat",
}
MORE = {        # further analysis libraries, fetched when code imports them
    "plotly", "altair", "polars", "pyarrow", "xarray", "networkx", "igraph", "sympy", "mpmath", "xgboost", "lightgbm", "lifelines", "linearmodels", "arch",
    "imblearn", "pingouin", "nltk", "textblob", "wordcloud", "skimage", "PIL", "geopandas", "shapely", "pyproj", "openpyxl", "tabulate", "jinja2",
    "cvxpy", "missingno", "squarify", "plotnine", "scikit_posthocs", "mlxtend", "category_encoders", "vega_datasets", "bokeh", "joblib", "tqdm", "numpy_financial", "pydantic",
}
ALLOWED |= MORE
SHIMMED = ("os", "sys", "pyreadstat")      # scripts import these out of habit; they get a small safe stand-in, never the real module
BANNED = {"eval", "exec", "compile", "__import__", "open", "input", "breakpoint", "globals", "locals", "vars", "getattr", "setattr",
          "delattr", "exit", "quit", "help", "memoryview"}


def _missing(name):
    top = str(name).split(".")[0]
    return NEVER.get(top) or f"The module '{name}' is not available here. Use pandas, numpy, scipy, statsmodels or sklearn."


def check(tree):
    """A sentence saying why the code may not run, or None."""
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                if a.name.split(".")[0] not in ALLOWED:
                    return _missing(a.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level or (node.module or "").split(".")[0] not in ALLOWED:
                return _missing(node.module)
        elif isinstance(node, ast.Name) and (node.id in BANNED or (node.id.startswith("__") and node.id != "__name__")):
            return f"'{node.id}' may not be used here."
        elif isinstance(node, ast.Attribute) and node.attr.startswith("__"):
            return f"'.{node.attr}' may not be used here."
    return None


# Libraries that cannot run in a browser, whatever is done: why, and what does the same job here.
_BIG = "it is compiled for a desktop or a graphics card and has no browser version"
NEVER = {
    "torch": f"PyTorch cannot run here: {_BIG}. For neural networks use sklearn.neural_network (MLPClassifier, MLPRegressor).",
    "torchvision": f"torchvision cannot run here: it needs PyTorch, and {_BIG}.",
    "tensorflow": f"TensorFlow cannot run here: {_BIG}. For neural networks use sklearn.neural_network (MLPClassifier, MLPRegressor).",
    "keras": "Keras cannot run here: it needs TensorFlow, PyTorch or JAX, and none has a browser version. For neural networks use sklearn.neural_network.",
    "jax": f"JAX cannot run here: {_BIG}. Use numpy and scipy.optimize.",
    "transformers": "transformers cannot run here: it needs PyTorch or TensorFlow, and neither has a browser version. For text use sklearn.feature_extraction.text or nltk.",
    "pyspark": "Spark cannot run here: it needs Java and a cluster. For large tables use DuckDB: import duckdb; duckdb.sql('select … from df').",
    "prophet": "Prophet cannot run here: it needs the Stan compiler. For forecasts use statsmodels: ExponentialSmoothing, SARIMAX or STL.",
    "catboost": f"CatBoost cannot run here: {_BIG}. Use lightgbm or xgboost, which both work.",
    "numba": "Numba cannot run here: it writes machine code, which a browser does not allow. Use numpy, or plain loops for small data.",
    "umap": "umap-learn cannot run here: it needs Numba, which a browser does not allow. Use sklearn.manifold.TSNE.",
    "pymc": "PyMC cannot run here: it needs a C compiler. For mixed models use statsmodels (mixedlm); for simple Bayesian models use its BayesMixedGLM.",
    "spacy": f"spaCy cannot run here: {_BIG}. For text use nltk or sklearn.feature_extraction.text.",
    "gensim": f"gensim cannot run here: {_BIG}. For topics use sklearn.decomposition.LatentDirichletAllocation.",
    "cupy": "CuPy needs a graphics card. Use numpy.", "h2o": "H2O needs Java. Use sklearn, lightgbm or xgboost.",
    "pmdarima": f"pmdarima cannot run here: {_BIG}. Use statsmodels: SARIMAX, trying a few orders and comparing .aic.",
    "tkinter": "tkinter opens desktop windows, which a browser page does not have. Use matplotlib or plotly.",
    "rpy2": "rpy2 needs R on the same machine. The R tab beside this one runs real R on the same table.",
    "selenium": "selenium drives a desktop browser, which is not possible from inside one.",
}
_NET = "This console has no internet access while code runs, so that your data cannot leave this device. Download the file yourself and upload it to the studio, then use df."
for _n in ("yfinance", "pandas_datareader", "wbgapi", "wbdata", "fredapi", "kaggle", "tweepy", "praw", "openai", "anthropic", "boto3", "gspread", "psycopg2", "pymysql", "pymongo", "sodapy", "census", "googlemaps", "opendatasets", "streamlit", "dash", "gradio", "flask"):
    NEVER[_n] = (f"{_n} runs a web server, which a browser page cannot do. Draw the chart itself here with plotly." if _n in ("streamlit", "dash", "gradio", "flask") else f"{_n} needs the internet. {_NET}")
PACKAGE = {      # where the name you import is not the name you install
    "cv2": "opencv-python", "PIL": "pillow", "yaml": "pyyaml", "bs4": "beautifulsoup4", "skimage": "scikit-image", "sklearn": "scikit-learn", "Bio": "biopython",
    "imblearn": "imbalanced-learn", "dateutil": "python-dateutil", "docx": "python-docx", "pptx": "python-pptx", "scikit_posthocs": "scikit-posthocs", "category_encoders": "category-encoders",
    "community": "python-louvain", "mpl_finance": "mplfinance", "Levenshtein": "levenshtein", "fuzzywuzzy": "fuzzywuzzy", "dotenv": "python-dotenv", "factor_analyzer": "factor-analyzer",
    "numpy_financial": "numpy-financial", "pyfixest": "pyfixest", "statsmodels": "statsmodels", "attr": "attrs", "ruamel": "ruamel.yaml", "OpenSSL": "pyopenssl", "fitz": "pymupdf", "umap": "umap-learn",
}
WITH = {"polars": ["pyarrow"], "xgboost": ["sklearn"], "lightgbm": ["sklearn"], "geopandas": ["matplotlib"], "networkx": ["scipy"], "pyvis": ["networkx"], "altair": ["pyarrow"]}      # used by the library without being asked for
CLOSED = {"js", "pyodide", "pyodide_js", "_pyodide", "_pyodide_core", "micropip"}      # the way from Python into the page
LOCK = {}                 # import name -> package of the Python build in the browser; filled by the worker
FAILED = {}               # import name -> why it could not be fetched


def script(code):
    """A notebook cell as plain Python: pip lines become a list of packages, magics go. Returns JSON: code, pip."""
    import re
    import shlex
    lines, pip, inside = code.split("\n"), [], None
    try:
        ast.parse(code)
        return json.dumps({"code": code, "pip": []})           # already plain Python: nothing in it is a magic, whatever its strings hold
    except SyntaxError:
        pass
    for i, line in enumerate(lines):
        m = re.match(r"^(\s*)[!%]{0,2}\s*(?:python3?\s+-m\s+|sys\.executable\s+-m\s+)?(?:pip3?|conda|mamba|uv pip)\s+install\s+(.*)$", line)
        if m:
            try:
                words = shlex.split(m.group(2).split("#")[0])
            except ValueError:
                words = m.group(2).split()
            skip = False
            for w in words:
                if skip:
                    skip = False
                elif w in ("-r", "-c", "-i", "--index-url", "--channel"):
                    skip = True
                elif not w.startswith("-") and re.match(r"^[A-Za-z0-9]", w) and "://" not in w and not w.endswith(".txt"):
                    pip.append(w)
            lines[i] = m.group(1) + "pass"
        elif re.match(r"^\s*[%!]", line):
            lines[i] = re.match(r"^\s*", line).group(0) + "pass"
        elif re.match(r"^\s*[\w.]+\?{1,2}\s*$", line):
            lines[i] = "help(" + line.strip().rstrip("?") + ")"
    return json.dumps({"code": "\n".join(lines), "pip": pip})


def needs(code, free=False, pip=()):
    """What must be fetched before this code can run. Returns JSON: packages (built for the browser), pypi (from PyPI)."""
    import importlib.util
    import re
    packages, pypi = [], []
    for w in json.loads(pip) if isinstance(pip, str) else pip:
        name = re.split(r"[\[<>=!~; ]", w)[0]
        top = name.replace("-", "_")
        if top in NEVER or name in NEVER or _found(top):
            continue
        hit = LOCK.get(name.lower()) or LOCK.get(top)
        (packages if hit else pypi).append(hit or w)
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return json.dumps({"packages": packages, "pypi": pypi})
    names = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names += [a.name.split(".")[0] for a in node.names]
        elif isinstance(node, ast.ImportFrom) and not node.level and node.module:
            names.append(node.module.split(".")[0])
        elif isinstance(node, ast.Attribute):                   # pandas reaches for these only when the method is called
            names += {"to_excel": ["openpyxl"], "ExcelWriter": ["openpyxl"], "read_excel": ["openpyxl"], "to_parquet": ["pyarrow"], "read_parquet": ["pyarrow"], "to_markdown": ["tabulate"],
                      "style": ["jinja2"], "read_html": ["lxml", "html5lib", "bs4"], "to_xarray": ["xarray"], "trendline": ["statsmodels"]}.get(node.attr, [])
        elif isinstance(node, ast.keyword) and node.arg == "trendline":
            names.append("statsmodels")
        elif isinstance(node, ast.Call) and getattr(node.func, "attr", getattr(node.func, "id", "")) == "import_module" and node.args and isinstance(node.args[0], ast.Constant):
            names.append(str(node.args[0].value).split(".")[0])
    names += [w for n in names for w in WITH.get(n, []) if not (n == "altair" and "polars" not in names)]
    std = _sys.stdlib_module_names
    for n in dict.fromkeys(names):
        if n in std or n in NEVER or n in CLOSED or n in SHIMMED or n == "IPython" or (not free and n not in ALLOWED) or _found(n):
            continue
        if n in LOCK:
            packages.append(LOCK[n])
        else:
            want = PACKAGE.get(n, n)
            (packages if want in LOCK.values() else pypi).append(want)
    return json.dumps({"packages": list(dict.fromkeys(packages)), "pypi": [p for p in dict.fromkeys(pypi)]})


def _found(name):
    import importlib.util
    try:
        return name in _sys.modules or importlib.util.find_spec(name) is not None
    except (ValueError, ImportError, AttributeError):
        return False


def arrived():
    """After a download: pandas started without pyarrow and took it for an old one, whose repair must not be applied to this one."""
    if _found("pyarrow"):
        import pyarrow
        pyarrow._hotfix_installed = True


def failed(name, why):
    """The worker could not fetch a library: say why when the code imports it."""
    for k in [k for k, v in [*PACKAGE.items(), *LOCK.items()] if v == name] + [name, str(name).replace("-", "_")]:
        FAILED[k] = why


def _shims():
    import posixpath
    import types
    import os as real_os
    import sys as real_sys
    o = types.ModuleType("os")
    o.path, o.sep, o.linesep, o.curdir, o.pardir, o.name = posixpath, "/", "\n", ".", "..", "posix"
    o.environ = {}
    o.getenv = lambda k, default=None: default
    o.getcwd = real_os.getcwd
    o.listdir = lambda p=".": [f for f in real_os.listdir(p) if not f.startswith(".")]
    o.makedirs = lambda p, mode=0o777, exist_ok=True: real_os.makedirs(p, exist_ok=True)
    o.mkdir = lambda p, mode=0o777: real_os.makedirs(p, exist_ok=True)
    o.chdir = lambda p: None
    o.cpu_count = lambda: 1
    y = types.ModuleType("sys")
    y.argv, y.path, y.platform, y.maxsize = ["script.py"], [], "emscripten", real_sys.maxsize
    y.version, y.version_info, y.float_info = real_sys.version, real_sys.version_info, real_sys.float_info
    y.exit = lambda *a: None
    y.getsizeof = real_sys.getsizeof
    y.stdout = y.stderr = type("Out", (), {"write": staticmethod(lambda t: print(t, end="")), "flush": staticmethod(lambda: None)})()
    # pyreadstat has no browser build. The studio's own readers open SPSS, Stata and SAS files, so a script's read_sav()
    # and the rest hand over the open table, with the parts of the metadata that can be known from it.
    r = types.ModuleType("pyreadstat")

    def reader(kind):
        def read(path=None, *a, **k):
            d = NS.get("df")
            if not isinstance(d, pd.DataFrame):
                raise FileNotFoundError(f"Open {path} in the studio first; {kind} then hands over that table.")
            print(f"[{posixpath.basename(str(path))}: the studio reads this kind of file itself, so the open table was used]")
            cols = [str(c) for c in d.columns]
            return d.copy(), types.SimpleNamespace(column_names=cols, column_labels=[None] * len(cols), column_names_to_labels={}, variable_value_labels={}, number_rows=len(d), number_columns=len(cols))
        return read
    for kind in ("read_sav", "read_por", "read_dta", "read_sas7bdat", "read_xport"):
        setattr(r, kind, reader(kind))
    return {"os": o, "sys": y, "os.path": posixpath, "pyreadstat": r}


_SHIM = _shims()


def _import(name, globals=None, locals=None, fromlist=(), level=0):
    if not level and name.split(".")[0] in SHIMMED:
        if name in _SHIM:
            return _SHIM[name] if (fromlist or "." not in name) else _SHIM[name.split(".")[0]]
        raise ImportError(f"The module '{name}' is not available here.")
    if name == "inspect" and "duckdb" in _sys.modules:           # DuckDB looks up `df` in the script's variables with it; check() still refuses a script that imports it
        return _b.__import__(name, globals, locals, fromlist, level)
    if level or name.split(".")[0] not in ALLOWED:
        raise ImportError(f"The module '{name}' is not available here.")
    return _load(name, globals, locals, fromlist, level)


def _load(name, globals, locals, fromlist, level):
    top = name.split(".")[0]
    try:
        out = _b.__import__(name, globals, locals, fromlist, level)
    except ModuleNotFoundError as e:
        lost = str(e.name or "").split(".")[0]
        if lost == "distutils" and "setuptools" not in _sys.modules and _found("setuptools"):      # left out of Python since 3.12; setuptools carries it
            _b.__import__("setuptools")
            return _load(name, globals, locals, fromlist, level)
        if lost in FAILED:
            raise ModuleNotFoundError(FAILED[lost] if lost == top else f"{top} needs {lost}. {FAILED[lost]}", name=e.name) from None
        if lost in NEVER:
            raise ModuleNotFoundError(NEVER[lost] if lost == top else f"{top} needs {lost}. {NEVER[lost]}", name=e.name) from None
        raise
    if top in ("plotly", "altair", "bokeh", "plotnine", "folium", "pyvis"):
        _hooks()
    if top == "factor_analyzer":
        _older(top)
    return out


SAFE = {k: getattr(_b, k) for k in dir(_b) if k not in BANNED and not k.startswith("_")}
SAFE["__import__"] = _import
SAFE["__build_class__"] = _b.__build_class__
SAFE["__name__"] = "analysis"

DISPLAY = []          # what the code asked to show the visitor, in order


# ---------- the person's own code: the whole of Python ----------
def _open_import(name, globals=None, locals=None, fromlist=(), level=0):
    top = name.split(".")[0]
    if not level and top in CLOSED:
        raise ImportError("Libraries are fetched for you: write import name, or pip install name on a line of its own." if top == "micropip" else f"The module '{name}' reaches into the web page, which is closed to scripts here.")
    if not level and top == "pyreadstat":
        return _SHIM["pyreadstat"]
    if not level and top == "IPython":
        m = _ipython()
        return m if (not fromlist and "." in name) or name == "IPython" else m.display
    return _load(name, globals, locals, fromlist, level)


def _ipython():
    """`from IPython.display import display` without the 5 MB of IPython."""
    import types
    m, d = types.ModuleType("IPython"), types.ModuleType("IPython.display")

    class HTML:
        def __init__(self, data="", **k):
            self.data = str(data)

        def _repr_html_(self):
            return self.data

    class Markdown(HTML):
        _repr_html_ = None

        def __str__(self):
            return self.data
    d.display, d.HTML, d.Markdown, d.Latex, d.clear_output = display, HTML, Markdown, Markdown, lambda *a, **k: None
    m.display, m.get_ipython = d, lambda: None
    return m


def _no_input(prompt=""):
    raise RuntimeError("input() cannot wait for typing here. Put the value in the code instead, for example: name = 'Asha'")


def _leave(*a):
    raise SystemExit(*a)


FREE = {k: getattr(_b, k) for k in dir(_b) if not k.startswith("_")}
FREE.update({"__import__": _open_import, "__build_class__": _b.__build_class__, "__name__": "builtins", "__debug__": True, "input": _no_input, "exit": _leave, "quit": _leave})
_HOOKED = set()


def _page(html, title=""):
    if len(html) > 40_000_000:
        print("[This figure is over 40 MB, too large to show here. Draw fewer points, or a sample of the rows.]")
        return
    if sum(d["type"] == "html" for d in DISPLAY) < 12:
        DISPLAY.append({"type": "html", "html": html, "title": _short(str(title or "Interactive figure"), 120)})


def _plotly_page(fig):
    import re
    t = getattr(getattr(fig.layout, "title", None), "text", None)
    _page(fig.to_html(full_html=True, include_plotlyjs=True, default_height="460px" if fig.layout.height is None else None, config={"responsive": True, "displaylogo": False}), re.sub("<[^>]+>", " ", t) if t else "")


def _altair_page(c):
    DISPLAY.append({"type": "vega", "spec": json.loads(c.to_json()), "title": _short(str(c.title) if isinstance(getattr(c, "title", None), str) else "Chart", 120)})


def _bokeh_page(p):
    from bokeh.embed import file_html
    from bokeh.resources import INLINE
    _page(file_html(p, INLINE, "Figure"))


def _picture(fig):
    import base64
    raw = io.BytesIO()
    fig.savefig(raw, format="png", dpi=130, bbox_inches="tight", facecolor="white")
    DISPLAY.append({"type": "image", "png": base64.b64encode(raw.getvalue()).decode("ascii"), "title": "Figure"})


def _older(name):
    """Small repairs for libraries that call scikit-learn by a name it has since changed."""
    for m in [m for k, m in list(_sys.modules.items()) if k.split(".")[0] == name and m is not None and "check_array" in vars(m)]:
        real = m.check_array
        if not hasattr(real, "_studio"):
            def check_array(*a, force_all_finite=None, _real=real, **k):
                if force_all_finite is not None:
                    k["ensure_all_finite"] = force_all_finite
                return _real(*a, **k)
            check_array._studio = True
            m.check_array = check_array


def _hooks():
    """Figures that open a browser tab on a desk are shown in the output here: fig.show(), chart.show(), show(plot)."""
    mods = _sys.modules
    if "plotly.basedatatypes" in mods and "plotly" not in _HOOKED:
        _HOOKED.add("plotly")
        mods["plotly.basedatatypes"].BaseFigure.show = lambda self, *a, **k: _plotly_page(self)
        import plotly.io as pio
        pio.show = lambda fig, *a, **k: _plotly_page(fig if hasattr(fig, "to_html") else __import__("plotly.graph_objects", fromlist=["Figure"]).Figure(fig))
        try:
            import plotly.offline as po
            po.iplot = po.plot = lambda fig, *a, **k: pio.show(fig)
            po.init_notebook_mode = lambda *a, **k: None
        except ImportError:
            pass
    if "altair" in mods and "altair" not in _HOOKED and hasattr(mods["altair"], "TopLevelMixin"):
        _HOOKED.add("altair")
        mods["altair"].data_transformers.disable_max_rows()
        mods["altair"].TopLevelMixin.show = lambda self, *a, **k: _altair_page(self)
    if "bokeh.io.showing" in mods and "bokeh" not in _HOOKED:
        _HOOKED.add("bokeh")
        draw = lambda obj, *a, **k: _bokeh_page(obj)
        for n in ("bokeh.io.showing", "bokeh.io", "bokeh.plotting"):
            if n in mods:
                mods[n].show = draw
                mods[n].output_notebook = mods[n].output_file = lambda *a, **k: None
    if "plotnine" in mods and "plotnine" not in _HOOKED and hasattr(mods["plotnine"], "ggplot"):
        _HOOKED.add("plotnine")
        mods["plotnine"].ggplot.show = lambda self, *a, **k: _picture(self.draw())


def _rich(v):
    """Show a value the way a notebook does, when it knows how to draw itself. True when it was shown."""
    kind = type(v).__module__.split(".")[0]
    try:
        if kind == "plotly" and hasattr(v, "to_html"):
            _plotly_page(v)
        elif kind == "altair" and hasattr(v, "to_json"):
            _altair_page(v)
        elif kind == "bokeh" and hasattr(v, "references"):
            _bokeh_page(v)
        elif kind == "plotnine" and hasattr(v, "draw"):
            _picture(v.draw())
        elif kind == "PIL" and hasattr(v, "save"):
            import base64
            raw = io.BytesIO()
            v.save(raw, "PNG")
            DISPLAY.append({"type": "image", "png": base64.b64encode(raw.getvalue()).decode("ascii"), "title": "Image"})
        elif kind == "seaborn" and hasattr(v, "_repr_png_"):
            import base64
            DISPLAY.append({"type": "image", "png": base64.b64encode(v._repr_png_()[0]).decode("ascii"), "title": "Figure"})
        elif kind == "pyvis" and hasattr(v, "generate_html"):
            _page(v.generate_html(notebook=False), "Network")
        elif kind in ("pandas", "numpy", "statsmodels", "sympy", "matplotlib", "polars", "sklearn", "xarray") and type(v).__name__ != "Styler" or isinstance(v, type):
            return False                                       # their plain text or table is the better view here
        elif callable(getattr(v, "_repr_html_", None)):
            html = v._repr_html_()
            if not html:
                return False
            root = getattr(v, "get_root", None)
            _page(root().render() if callable(root) else html, type(v).__name__)
        else:
            return False
    except Exception as e:
        print(f"[This {type(v).__name__} could not be drawn here: {type(e).__name__}: {_short(str(e), 200)}]")
    return True


def _polars(v):
    return type(v).__module__.split(".")[0] == "polars" and hasattr(v, "to_dicts")


def display(*things, **k):
    """display(x), as in a notebook."""
    for v in things:
        if _polars(v):
            v = pd.DataFrame(v.to_dict(as_series=False))
        if isinstance(v, (pd.DataFrame, pd.Series)):
            show(v)
        elif type(v).__module__.startswith("matplotlib"):
            pass                                               # the open figure is picked up when the code ends
        elif not _rich(v):
            print(v)

import os as _os
import sys as _sys
_os.environ.setdefault("MPLBACKEND", "agg")          # figures are drawn off screen and handed over as pictures


def _figs(keep=True):
    """Every matplotlib figure the code left open becomes a picture in the output (plt.show() has no window here)."""
    plt = _sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return
    try:
        if keep:
            import base64
            for num in plt.get_fignums()[:12]:
                fig = plt.figure(num)
                if not fig.get_axes():
                    continue
                title = (fig._suptitle.get_text() if getattr(fig, "_suptitle", None) else "") or next((a.get_title() for a in fig.get_axes() if a.get_title()), "")
                raw = io.BytesIO()
                fig.savefig(raw, format="png", dpi=130, bbox_inches="tight", facecolor="white")
                DISPLAY.append({"type": "image", "png": base64.b64encode(raw.getvalue()).decode("ascii"), "title": _short(title or f"Figure {num}", 120)})
    finally:
        plt.close("all")


def _listing():
    try:
        return {f: _os.stat(f).st_mtime_ns for f in _os.listdir(".") if _os.path.isfile(f) and not f.startswith(".")}
    except OSError:
        return {}


def _written(before):
    """Files the code wrote (df.to_csv("out.csv"), plt.savefig("fig.png")) are handed over so the person can save them:
    there is no disk here for them to land on."""
    import base64
    now = _listing()
    made = [f for f, t in now.items() if before.get(f) != t][:8]
    for f in made:
        try:
            size = _os.path.getsize(f)
            if size <= 8_000_000:
                with io.open(f, "rb") as h:
                    DISPLAY.append({"type": "file", "name": _short(f, 120), "size": int(size), "b64": base64.b64encode(h.read()).decode("ascii")})
            else:
                DISPLAY.append({"type": "file", "name": _short(f, 120), "size": int(size), "b64": None})
        except OSError:
            pass


def _reader(orig):
    """A script written for a desk says pd.read_csv("sales.csv"). That file is not inside the studio's Python, and the
    table the person opened is: hand that over, and say so."""
    import functools

    @functools.wraps(orig)
    def read(path=None, *a, **k):
        if isinstance(path, (str, _os.PathLike)) and "://" not in str(path) and not _os.path.exists(str(path)) and isinstance(NS.get("df"), pd.DataFrame):      # a web address is still refused
            print(f"[{_os.path.basename(str(path)) or path} is not inside the studio's Python, so the open table was used instead]")
            return NS["df"].copy()
        return orig(path, *a, **k)
    return read

NS = {"pd": pd, "np": np, "df": None, "__builtins__": SAFE, "__name__": "__main__"}
STATE = {"prev": None, "name": "table"}


# ---------- values the browser can draw ----------
def _finite(v):
    """The same value with NaN and the infinities as None: JSON has no word for them, and the page could not read the answer."""
    if isinstance(v, float):
        return v if v - v == 0 else None
    if isinstance(v, dict):
        return {k: _finite(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [_finite(x) for x in v]
    return v


def _cell(v):
    if v is None or v is pd.NaT:
        return None
    if isinstance(v, (bool, np.bool_)):
        return bool(v)
    if isinstance(v, (int, np.integer)):
        return int(v)
    if isinstance(v, (float, np.floating)):
        v = float(v)
        if math.isnan(v) or math.isinf(v):
            return None
        return float(f"{v:.8g}")
    if isinstance(v, pd.Timestamp):
        return v.strftime("%Y-%m-%d") if v == v.normalize() else v.strftime("%Y-%m-%d %H:%M")
    if isinstance(v, pd.Timedelta):
        return str(v)
    try:
        if pd.isna(v):
            return None
    except (TypeError, ValueError):
        pass
    s = str(v)
    return s if len(s) <= 160 else s[:159] + "…"


def _frame(obj):
    """Anything table-like as a DataFrame whose index, when it carries meaning, is an ordinary column."""
    if isinstance(obj, pd.Series):
        obj = obj.to_frame(name=obj.name if obj.name is not None else "value")
    elif isinstance(obj, np.ndarray):
        obj = pd.DataFrame(obj)
    elif isinstance(obj, dict):
        obj = pd.Series(obj).to_frame("value") if not any(isinstance(v, (list, tuple, np.ndarray, pd.Series)) for v in obj.values()) else pd.DataFrame(obj)
    elif isinstance(obj, (list, tuple)):
        obj = pd.DataFrame(obj)
    if not isinstance(obj, pd.DataFrame):
        raise TypeError("show() and chart() take a DataFrame, a Series, a dict or a list.")
    plain = isinstance(obj.index, pd.RangeIndex) and obj.index.name is None
    if not plain:
        obj = obj.copy()
        if isinstance(obj.index, pd.MultiIndex):
            obj.index.names = [n if n is not None else f"level_{i}" for i, n in enumerate(obj.index.names)]
        elif obj.index.name is None:
            obj.index.name = "index" if "index" not in obj.columns else "row"
        clash = [n for n in obj.index.names if n in obj.columns]
        obj = obj.reset_index(drop=bool(clash))
    if isinstance(obj.columns, pd.MultiIndex):
        obj = obj.copy()
        obj.columns = [" ".join(str(p) for p in c if str(p) != "").strip() for c in obj.columns]
    obj.columns = [str(c) for c in obj.columns]
    return obj


def _table(obj, rows, cols=40):
    f = _frame(obj)
    part = f.iloc[:rows, :cols]
    return {"columns": list(part.columns), "rows": [[_cell(v) for v in r] for r in part.itertuples(index=False, name=None)],
            "rows_total": int(len(f)), "columns_total": int(f.shape[1])}


def show(obj, title=None):
    """Show a table to the visitor, above the reply. They can save it as CSV or Excel."""
    t = _table(obj, 2000)
    t.update(type="table", title=str(title)[:140] if title else "")
    DISPLAY.append(t)


def _xkind(s):
    if pd.api.types.is_datetime64_any_dtype(s):
        return "date"
    if isinstance(s.dtype, pd.PeriodDtype):
        return "period"
    if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
        return "num"
    return "cat"


def _thin(n, limit):
    return np.arange(n) if n <= limit else np.unique(np.linspace(0, n - 1, limit).round().astype(int))


def chart(data, kind="line", x=None, y=None, title=None, label=None):
    """Draw a chart for the visitor, above the reply.

    kind "line": y (one column or a list) over x, a date or number column. kind "bar": one y for each x label.
    kind "scatter": y against x, both numbers; label names a column for the dots. kind "hist": how y is spread.
    x and y default to the first column and the number columns that follow."""
    kind = {"histogram": "hist", "bars": "bar", "lines": "line", "area": "line", "barh": "bar", "column": "bar"}.get(str(kind).lower(), str(kind).lower())
    if kind not in ("line", "bar", "scatter", "hist"):
        raise ValueError("kind must be 'line', 'bar', 'scatter' or 'hist'.")
    f = _frame(data)
    nums = [c for c in f.columns if _xkind(f[c]) == "num"]
    out = {"type": "chart", "kind": kind, "title": str(title)[:140] if title else ""}
    if kind == "hist":
        col = y if isinstance(y, str) else (y[0] if y else (x or (nums[0] if nums else None)))
        if col not in f.columns:
            raise ValueError("chart(kind='hist') needs y, a number column.")
        v = pd.to_numeric(f[col], errors="coerce").dropna().to_numpy()
        out.update(values=[float(a) for a in v[_thin(len(v), 20000)]], label=str(col), n=int(len(v)))
        DISPLAY.append(out)
        return
    if x is None:
        x = f.columns[0]
    if x not in f.columns:
        raise ValueError(f"There is no column '{x}' to use as x. The columns are: {', '.join(f.columns)}.")
    ys = [y] if isinstance(y, str) else list(y) if y is not None else [c for c in nums if c != x]
    for c in ys:
        if c not in f.columns:
            raise ValueError(f"There is no column '{c}' to use as y. The columns are: {', '.join(f.columns)}.")
    if not ys:
        raise ValueError("chart() found no number column to draw as y.")
    xs = f[x]
    xk = _xkind(xs)
    if xk == "period":
        xs, xk = xs.dt.to_timestamp(), "date"
    if xk == "cat" and kind == "line":                         # "2024-01" style labels are dates; anything else becomes bars
        try:
            xs, xk = pd.to_datetime(xs, errors="raise"), "date"
        except Exception:
            kind = out["kind"] = "bar"
    if kind == "scatter":
        if xk != "num":
            raise ValueError("A scatter chart needs a number column as x.")
        yy = pd.to_numeric(f[ys[0]], errors="coerce")
        ok = (xs.notna() & yy.notna()).to_numpy()
        idx = np.flatnonzero(ok)
        idx = idx[_thin(len(idx), 3000)]
        lab = f[label] if label in f.columns else None
        out.update(xLabel=str(x), yLabel=str(ys[0]), n=int(ok.sum()),
                   pts=[{"x": float(xs.iloc[i]), "y": float(yy.iloc[i]), "label": _cell(lab.iloc[i]) if lab is not None else f"Row {i + 1}"} for i in idx])
    elif kind == "bar":
        yy = pd.to_numeric(f[ys[0]], errors="coerce")
        keep = yy.notna().to_numpy()
        labels, vals = xs[keep], yy[keep]
        out.update(yLabel=str(ys[0]), xLabel=str(x), n=int(len(vals)),
                   rows=[{"label": str(_cell(a)), "value": float(b)} for a, b in list(zip(labels, vals))[:40]])
    else:
        if xk == "date":
            t = xs.to_numpy().astype("datetime64[ms]").astype("float64")
            t[pd.isna(xs).to_numpy()] = np.nan
        else:
            t = pd.to_numeric(xs, errors="coerce").to_numpy(dtype="float64")
        whole = xk == "num" and np.all(np.isnan(t) | (t == np.round(t))) and np.nanmin(t) >= 1000 and np.nanmax(t) <= 2200
        series = []
        for c in ys[:6]:
            v = pd.to_numeric(f[c], errors="coerce").to_numpy(dtype="float64")
            ok = np.flatnonzero(~np.isnan(t) & ~np.isnan(v))
            ok = ok[np.argsort(t[ok], kind="stable")]
            ok = ok[_thin(len(ok), 600)]
            series.append({"name": str(c), "pts": [[float(t[i]), float(f"{v[i]:.8g}")] for i in ok]})
        out.update(x="date" if xk == "date" else "year" if whole else "num", xLabel=str(x), series=series)
    DISPLAY.append(out)


NS["show"] = show
NS["chart"] = chart


# ---------- the table ----------
def load(names, kinds, cols, name):
    """Take the table from the page: number and date columns as float arrays (dates in milliseconds), text as lists."""
    js = lambda v: v.to_py() if hasattr(v, "to_py") else v          # typed arrays and lists arrive as JavaScript proxies
    data = {}
    for n, k, c in zip(js(names), js(kinds), cols):
        c = js(c)
        if k in ("num", "date"):
            a = np.array(c, dtype="float64")
            if k == "date":
                a = pd.to_datetime(a, unit="ms")
            elif len(a) and not np.isnan(a).any() and np.all(a == np.round(a)) and np.abs(a).max() < 9e15:
                a = a.astype("int64")
            data[str(n)] = a
        else:
            data[str(n)] = pd.Series([v if isinstance(v, str) else None for v in c], dtype="str")   # null arrives as jsnull
    NS["df"] = pd.DataFrame(data)
    STATE["prev"] = None
    STATE["name"] = str(name)
    for k in [k for k in NS if k not in ("pd", "np", "df", "show", "chart", "__builtins__", "__name__")]:
        del NS[k]
    return list(NS["df"].shape)


def _tidy(d):
    """The table with an ordinary row index: a meaningful index (named, or not whole numbers) becomes columns."""
    ix = d.index
    if isinstance(ix, pd.RangeIndex) and ix.name is None:
        out = d
    elif not isinstance(ix, pd.MultiIndex) and ix.name is None and pd.api.types.is_integer_dtype(ix):
        out = d.reset_index(drop=True)
    else:
        out = _frame(d)
    if isinstance(out.columns, pd.MultiIndex) or any(not isinstance(c, str) for c in out.columns):
        out = _frame(out)
    return out


def _finger(d):
    if not isinstance(d, pd.DataFrame):
        return None
    try:
        h = int(pd.util.hash_pandas_object(d, index=False).sum())
    except Exception:
        h = hash(d.astype(str).to_csv(index=False))
    return (d.shape, tuple(map(str, d.columns)), tuple(map(str, d.dtypes)), h)


def export_table():
    """The table for the page: [name, kind, values] for each column."""
    d = NS["df"]
    out = []
    for c in d.columns:
        s = d[c]
        if pd.api.types.is_datetime64_any_dtype(s):
            if getattr(s.dt, "tz", None) is not None:
                s = s.dt.tz_convert("UTC").dt.tz_localize(None)
            a = s.to_numpy().astype("datetime64[ms]").astype("float64")
            a[s.isna().to_numpy()] = np.nan
            out.append([str(c), "date", a])
        elif pd.api.types.is_bool_dtype(s):
            out.append([str(c), "text", [None if pd.isna(v) else ("true" if v else "false") for v in s]])
        elif pd.api.types.is_timedelta64_dtype(s):
            out.append([str(c), "num", s.dt.total_seconds().to_numpy(dtype="float64")])
        elif pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_complex_dtype(s):
            out.append([str(c), "num", pd.to_numeric(s, errors="coerce").to_numpy(dtype="float64", na_value=np.nan)])
        else:
            out.append([str(c), "text", [None if (v is None or v is pd.NaT or (isinstance(v, float) and math.isnan(v)) or v is pd.NA) else str(v) for v in s]])
    return out


def undo():
    if STATE["prev"] is None:
        return False
    NS["df"], STATE["prev"] = STATE["prev"], None
    return True


def export_bytes(fmt):
    """The table in a format pandas writes: Stata (.dta) or Parquet."""
    d = NS["df"].copy()
    if fmt == "parquet":
        import pyarrow as pa
        import pyarrow.parquet as pq
        out = {}
        for c in d.columns:
            v = d[c]
            if pd.api.types.is_datetime64_any_dtype(v):
                out[str(c)] = pa.array([None if pd.isna(x) else pd.Timestamp(x).tz_localize(None).to_pydatetime() for x in v], pa.timestamp("ms"))
            elif pd.api.types.is_bool_dtype(v):
                out[str(c)] = pa.array([None if pd.isna(x) else bool(x) for x in v], pa.bool_())
            elif pd.api.types.is_numeric_dtype(v):
                w = v.dropna()
                whole = len(w) > 0 and bool((w == w.round()).all()) and w.abs().max() < 9e15
                out[str(c)] = pa.array([None if pd.isna(x) else (int(x) if whole else float(x)) for x in v], pa.int64() if whole else pa.float64())
            else:
                out[str(c)] = pa.array([None if x is None or x is pd.NA or (isinstance(x, float) and math.isnan(x)) else str(x) for x in v], pa.string())
        buf = io.BytesIO()
        pq.write_table(pa.table(out), buf, compression="snappy")
        return buf.getvalue()
    if fmt != "dta":
        raise ValueError("Unknown format.")
    for c in d.columns:
        s = d[c]
        if s.dtype == object or pd.api.types.is_string_dtype(s):
            d[c] = s.map(lambda v: "" if v is None or (isinstance(v, float) and math.isnan(v)) or v is pd.NA else str(v)[:2000]).astype(object)
        elif pd.api.types.is_bool_dtype(s):
            d[c] = s.astype("float64")
        elif isinstance(s.dtype, pd.PeriodDtype):
            d[c] = s.astype(str)
        elif pd.api.types.is_datetime64_any_dtype(s) and getattr(s.dt, "tz", None) is not None:
            d[c] = s.dt.tz_convert("UTC").dt.tz_localize(None)
    buf = io.BytesIO()
    d.to_stata(buf, write_index=False, version=118)
    return buf.getvalue()


# ---------- running code ----------
_HINTS = (
    (("FileNotFoundError", "No such file"), "This console cannot see the files on your computer. The table open in the studio is already here as df; to use another file, upload it to the studio."),
    (("XMLHttpRequest", "Failed to fetch", "NetworkError", "urlopen error", "URLError", "ConnectionError", "Max retries", "NewConnectionError", "getaddrinfo", "Name or service", "Host is unreachable", "unknown url type", "ssl module", "Not available: the analysis"), _NET),
    (("can't start new thread", "ProcessPool", "_multiprocessing"), "A browser page runs one thing at a time: use n_jobs=1 and no multiprocessing."),
)


def _hint(text):
    return next((" " + h for keys, h in _HINTS if any(k in text for k in keys)), "")


def _short(text, n):
    text = text.strip("\n")
    return text if len(text) <= n else text[: n - 40] + f"\n… ({len(text) - n + 40:,} more characters not shown)"


def run(code, free=False):
    """Run code. free: the person's own code, any library and the whole of Python; otherwise the AI's, checked first.
    Returns JSON: ok, stdout, result, displayed, display, table_changed, error."""
    DISPLAY.clear()
    out = {"ok": True}
    try:
        tree = ast.parse(code, "<analysis>")
    except SyntaxError as e:
        return json.dumps({"ok": False, "error": f"SyntaxError: {e.msg} (line {e.lineno})"})
    bad = None if free else check(tree)
    NS["__builtins__"] = FREE if free else SAFE
    if free:
        NS.setdefault("display", display)
        for w in (DeprecationWarning, PendingDeprecationWarning, FutureWarning, SyntaxWarning):      # about the library's own code, not the person's
            warnings.simplefilter("ignore", w)
    if bad:
        return json.dumps({"ok": False, "error": bad})
    was = NS.get("df")
    files_before = _listing()
    before = _finger(was)
    keep = was.copy() if isinstance(was, pd.DataFrame) and was.memory_usage(deep=False).sum() < 4e8 else None
    last = ast.Expression(tree.body.pop().value) if tree.body and isinstance(tree.body[-1], ast.Expr) else None
    buf, side, val = io.StringIO(), io.StringIO(), None
    room = 40000 if free else 3000                              # characters of printed output handed over
    try:
        with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(side):
            try:
                exec(compile(tree, "<analysis>", "exec"), NS)
                if last is not None:
                    val = eval(compile(last, "<analysis>", "eval"), NS)
            except SystemExit as e:                             # sys.exit(): the script ends here, as it asked to
                if not free:
                    raise
                if isinstance(e.code, str):
                    print(e.code)
    except BaseException as e:                                  # includes KeyboardInterrupt from a stop
        line = None
        tb = e.__traceback__
        while tb:
            if tb.tb_frame.f_code.co_filename == "<analysis>":
                line = tb.tb_lineno
            tb = tb.tb_next
        msg = str(e)
        if isinstance(e, KeyError) and isinstance(was, pd.DataFrame):
            msg = f"{msg}. The columns of df are: {', '.join(map(str, was.columns[:60]))}"
        if free:
            lost = str(getattr(e, "name", "") or "").split(".")[0]
            if isinstance(e, ImportError) and lost in FAILED and FAILED[lost] not in msg:
                msg += ". " + FAILED[lost]
            if "'NoneType' object has no attribute 'new'" in msg:      # how the browser build of requests says it has no network
                msg = _NET
            msg += _hint(f"{type(e).__name__} {e}")
            _figs()
        shown = list(DISPLAY) if free else []                   # what a script drew before it failed is still worth seeing
        _figs(False)
        DISPLAY.clear()
        if keep is not None:
            NS["df"] = keep                                     # a failed run leaves the table as it was
        return json.dumps({"ok": False, "error": _short(f"{type(e).__name__}: {msg}", 900) + (f" (line {line})" if line else ""), "stdout": _short(buf.getvalue(), room if free else 1200), **({"display": shown} if shown else {})}, default=_cell)
    if val is not None and _polars(val):
        val = pd.DataFrame(val.to_dict(as_series=False))
    if val is not None and _rich(val):
        val = None
    _figs()
    _written(files_before)
    if NS.get("df") is not None and _polars(NS["df"]):          # df = pl.from_pandas(df): the open table stays a pandas table
        NS["df"] = keep if keep is not None else was
        print("[df is the table open in the studio and stays a pandas table between runs. Give the Polars table a name of its own, for example pdf.]", file=buf)
    if isinstance(NS.get("df"), pd.Series):                      # df = df.groupby(...)[col].sum() gives a Series: keep it as a table
        NS["df"] = _frame(NS["df"])
    if not isinstance(NS.get("df"), pd.DataFrame):
        NS["df"] = keep if keep is not None else was
    text = buf.getvalue()
    if text.strip():
        out["stdout"] = _short(text, room)
    if free and side.getvalue().strip():
        lines = [l.split("\r")[-1] for l in side.getvalue().split("\n")]      # progress bars: only where each one ended
        out["stderr"] = _short("\n".join(l for l in lines if l.strip()), 6000)
    if val is not None:
        if isinstance(val, (pd.DataFrame, pd.Series)):
            out["result"] = _table(val, 200 if free else 30, 40 if free else 16)
        elif isinstance(val, (bool, int, float, np.generic)):
            out["result"] = _cell(val)
        elif isinstance(val, (dict, list, tuple)) and len(repr(val)) < 3000:
            try:
                out["result"] = json.loads(json.dumps(val, default=_cell))
            except Exception:
                out["result"] = _short(repr(val), 3000)
        else:
            out["result"] = _short(str(val), 20000 if free else 3200)
    if DISPLAY:
        out["displayed"] = [f"{d['type']}: {d.get('title') or d.get('kind') or ''}".strip() for d in DISPLAY]
        out["display"] = list(DISPLAY)
    after = _finger(NS["df"])
    if before is not None and after != before:
        NS["df"] = _tidy(NS["df"])
        d, old = NS["df"], set(map(str, was.columns)) if keep is None else set(map(str, keep.columns))
        new = list(map(str, d.columns))
        STATE["prev"] = keep
        out["table_changed"] = {"rows": int(len(d)), "columns": int(d.shape[1]), "rows_before": int(before[0][0]), "columns_before": int(before[0][1]),
                                "added": [c for c in new if c not in old][:20], "removed": [c for c in old if c not in set(new)][:20], "can_undo": keep is not None}
    return json.dumps(_finite(out), default=_cell)


for _n in ("read_csv", "read_excel", "read_table", "read_parquet", "read_stata", "read_spss", "read_sas", "read_feather"):
    if hasattr(pd, _n):
        setattr(pd, _n, _reader(getattr(pd, _n)))
