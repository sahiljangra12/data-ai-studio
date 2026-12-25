"""Where the library checks get their packages. On a machine with the internet the browser fetches them itself. Behind a
proxy or without jsDelivr, set PYODIDE_FULL to an unpacked pyodide-<version>.tar.bz2: jsDelivr is then answered from it, and
PyPI through this process (kept in PYPI_CACHE)."""
import os, hashlib, urllib.request
FULL = os.environ.get("PYODIDE_FULL", ""); CACHE = os.environ.get("PYPI_CACHE", "/tmp/pypi-cache")
CORS = {"access-control-allow-origin": "*"}
asked = []
def attach(c):
    def cdn(r):
        asked.append(r.request.url); f = os.path.join(FULL, r.request.url.split("/full/")[-1])
        r.fulfill(status=200, headers=CORS, content_type="application/octet-stream", path=f) if os.path.exists(f) else r.fulfill(status=404, headers=CORS, body="")
    def pypi(r):
        u = r.request.url; asked.append(u); os.makedirs(CACHE, exist_ok=True); acc = r.request.headers.get("accept", "*/*"); k = os.path.join(CACHE, hashlib.sha1((u + acc).encode()).hexdigest())
        try:
            if not os.path.exists(k):
                with urllib.request.urlopen(urllib.request.Request(u, headers={"accept": acc, "user-agent": "data-ai-studio-check"}), timeout=120) as x: body, t = x.read(), x.headers.get("content-type", "application/octet-stream")
                open(k, "wb").write(body); open(k + ".t", "w").write(t)
            r.fulfill(status=200, headers=CORS, content_type=open(k + ".t").read(), body=open(k, "rb").read())
        except Exception as e: r.fulfill(status=getattr(e, "code", 0) or 502, headers=CORS, body="")
    if FULL: c.route("https://cdn.jsdelivr.net/pyodide/**", cdn); c.route("https://pypi.org/**", pypi); c.route("https://files.pythonhosted.org/**", pypi)
    else: c.on("request", lambda r: asked.append(r.url) if any(h in r.url for h in ("cdn.jsdelivr.net", "pypi.org", "pythonhosted.org")) else None)
