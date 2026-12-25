"""Data AI Studio: fetching a Python library the browser build does not have.

micropip installs what PyPI offers as a pure-Python (or browser) wheel. This adds the two cases it gives up on: a library, or
one of its needs, that PyPI holds only as source. When the source is plain Python it is unpacked as it is; when it is not,
the importing code is told so. Only names go out: nothing here sees the table. Used by py-worker.js, before any code runs.
"""
import importlib
import importlib.metadata
import io
import pkgutil
import re
import shutil
import site
import sys
import tarfile
import zipfile
from pathlib import Path

PIN = {"numpy-financial": "numpy-financial==1.0.0"}            # the newest is compiled, the one before does the same sums in plain Python
SITE = Path(site.getsitepackages()[0])


def _norm(n):
    return re.sub(r"[-_.]+", "-", re.split(r"[\[<>=!~; (]", str(n).strip())[0]).lower()


def _has(n):
    try:
        importlib.metadata.version(n)
        return True
    except importlib.metadata.PackageNotFoundError:
        return False


async def _source(name):
    """Unpack a plain-Python source release. Returns the names it needs. Raises ValueError when it cannot work here."""
    from pyodide.http import pyfetch
    r = await pyfetch(f"https://pypi.org/pypi/{name}/json")
    if not r.ok:
        raise ValueError("there is no library of that name on PyPI")
    info = await r.json()
    files = [u for u in info["urls"] if u["packagetype"] == "sdist"]
    if not files or files[0]["size"] > 30_000_000:
        raise ValueError("it has no version for the browser")
    raw = await (await pyfetch(files[0]["url"])).bytes()
    work = Path("/tmp/src") / _norm(name)
    shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    if files[0]["filename"].endswith(".zip"):
        zipfile.ZipFile(io.BytesIO(raw)).extractall(work)
    else:
        with tarfile.open(fileobj=io.BytesIO(raw)) as t:
            t.extractall(work, filter="data")
    root = next(p for p in work.iterdir() if p.is_dir())
    base = root / "src" if (root / "src").is_dir() and any((root / "src").glob("*/__init__.py")) else root
    skip = {"tests", "test", "docs", "doc", "examples", "example", "benchmarks", "build", "scripts", "tools", "ci"}
    tops = [t.strip() for f in root.rglob("*.egg-info/top_level.txt") for t in f.read_text().split() if t.strip() and t.strip() not in skip]
    tops = [t for t in tops if (base / t).is_dir() or (base / f"{t}.py").exists()] or [p.parent.name for p in base.glob("*/__init__.py") if p.parent.name not in skip]
    if not tops:
        tops = [p.stem for p in base.glob("*.py") if p.stem not in ("setup", "conftest", "versioneer")]
    if not tops:
        raise ValueError("it has no version for the browser")
    put = []
    for t in tops:
        a = base / t
        if a.is_dir():
            shutil.copytree(a, SITE / t, dirs_exist_ok=True, ignore=shutil.ignore_patterns("*.c", "*.cpp", "*.so", "*.pyd"))
            put.append(SITE / t)
        else:
            shutil.copy(base / f"{t}.py", SITE)
            put.append(SITE / f"{t}.py")
    meta = SITE / f"{_norm(name).replace('-', '_')}-{info['info']['version']}.dist-info"
    meta.mkdir(exist_ok=True)
    (meta / "METADATA").write_text(f"Metadata-Version: 2.1\nName: {name}\nVersion: {info['info']['version']}\n")
    (meta / "INSTALLER").write_text("data-ai-studio")
    importlib.invalidate_caches()
    wants = [d.split(";")[0].strip() for d in info["info"].get("requires_dist") or [] if "extra ==" not in d]
    for f in root.rglob("*.egg-info/requires.txt"):
        for line in f.read_text().splitlines():
            if line.startswith("["):
                break
            if line.strip():
                wants.append(line.strip())
    shutil.rmtree(work, ignore_errors=True)
    return [w for w in dict.fromkeys(wants)], tops, put, meta


LOOSE = []                 # (library, what it asks for) where it was put beside a newer library than it asks for


async def _loosely(name):
    """A library that asks for an older pandas or numpy than the one here is put in as it is, with only what is missing."""
    import micropip
    from packaging.requirements import Requirement
    from pyodide.http import pyfetch
    info = (await (await pyfetch(f"https://pypi.org/pypi/{_norm(name)}/json")).json())["info"]
    await micropip.install(name, deps=False)
    out = []
    for d in info.get("requires_dist") or []:
        r = Requirement(d)
        if r.marker and not r.marker.evaluate({"extra": ""}):
            continue
        if _has(r.name):
            v = importlib.metadata.version(r.name)
            if r.specifier and not r.specifier.contains(v, prereleases=True):
                LOOSE.append((_norm(name), f"{r.name}{r.specifier}", v))
        else:
            out.append(r.name)
    return out


def _plain(e):
    t = str(e)
    if "in the PyPI" in t or "404" in t or "Not Found" in t or "no library of that name" in t:
        return "there is no library of that name on PyPI"
    if "fetch metadata" in t:
        return "it was not found on PyPI (check the spelling and the connection)"
    if "pure Python" in t or "no version for the browser" in t:
        return "it is compiled for desktops and has no version for the browser"
    if "already installed" in t or "Requested" in t:
        return "it needs another version of a library than the one here (" + t.strip().split("\n")[0][:160] + ")"
    if "fetch" in t.lower() or "network" in t.lower():
        return "it could not be downloaded; check the connection and run it again"
    return t.strip().split("\n")[-1][:200]


async def install(name, never=()):
    """Install one library with everything it needs. Returns "" or the reason it cannot be had."""
    import micropip
    want = PIN.get(_norm(name), name)
    if want == _norm(name) and await _only_old(want):           # the newest release has no wheel for here: try its source before an old release
        try:
            if not await _from_source(want, never):
                return ""
        except Exception:
            pass
    for _ in range(12):
        try:
            await micropip.install(want)
            importlib.invalidate_caches()
            return ""
        except Exception as e:
            if "already installed" in str(e) and not _has(_norm(want)):
                try:
                    more = await _loosely(want)
                except Exception as e1:
                    return _plain(e1)
                for w in more:
                    why = await install(w, never)
                    if why:
                        return f"it needs {_norm(w)}, and {why}"
                importlib.invalidate_caches()
                return ""
            m = re.search(r"wheel for:? '?([A-Za-z0-9_.-]+)", str(e))
            stuck = m.group(1) if m else ""
            if not stuck or _norm(stuck) in never and _norm(stuck) != _norm(name):
                return f"it needs {stuck}, which cannot run in a browser" if stuck else _plain(e)
            if _has(stuck):
                return _plain(e)
            why = ""
            try:
                why = await _from_source(stuck, never)
            except Exception as e2:
                why = _plain(e2)
            if why:
                return why if _norm(stuck) == _norm(name) else f"it needs {stuck}, and {why}"
            if _norm(stuck) == _norm(name):
                return ""
    return "it needs too many other libraries"


async def _only_old(name):
    from pyodide.http import pyfetch
    r = await pyfetch(f"https://pypi.org/pypi/{name}/json")
    if not r.ok:
        return False
    files = [u["filename"] for u in (await r.json())["urls"]]
    return bool(files) and not any(f.endswith("none-any.whl") or "wasm32" in f for f in files)


async def _from_source(name, never):
    """Put a source release in place, with what it needs. Returns "" or why not."""
    wants, tops, put, meta = await _source(name)
    why = ""
    for w in wants:
        if not _has(_norm(w)):
            why = await install(w, never)
            if why:
                why = f"it needs {_norm(w)}, and {why}"
                break
    if not why:
        try:
            if _has("setuptools"):
                import setuptools  # noqa: F401  (brings back distutils)
            top = importlib.import_module(tops[0])
            for m in pkgutil.iter_modules(getattr(top, "__path__", [])):      # a part that needs compiled code shows only when it is loaded
                if not re.match(r"_|tests?$|conftest|setup|examples?$|cli$|plot", m.name):
                    try:
                        importlib.import_module(f"{tops[0]}.{m.name}")
                    except ImportError as e:
                        if tops[0] in str(e):
                            raise
                    except Exception:
                        pass
            return ""
        except Exception:                                       # it does need its compiled part
            why = "it is compiled for desktops and has no version for the browser"
    for p in put + [meta]:
        shutil.rmtree(p, ignore_errors=True) if p.is_dir() else p.unlink(missing_ok=True)
    for k in [k for k in sys.modules if k.split(".")[0] in tops]:
        del sys.modules[k]
    return why
