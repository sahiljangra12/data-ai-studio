"""Two versions of the studio side by side: pictures of the same screens, compared pixel by pixel, and how the home page loads.
    python3 compare_versions.py OLD/docs NEW/docs [folder for the pictures]
Use it on a change that must not be seen. Moving parts are held still and the clock is fixed, so a difference is a real one. Compare the old version with itself first to see the noise of a machine."""
import functools, http.server, io, os, statistics, sys, threading
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(folder):
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=folder)); threading.Thread(target=s.serve_forever, daemon=True).start(); return f"http://localhost:{s.server_address[1]}/"
OLD, NEW = (serve(a) for a in sys.argv[1:3]); OUT = sys.argv[3] if len(sys.argv) > 3 else ""
CSV = "region,month,revenue,units\n" + "".join(f"{'NSEW'[i % 4]},{1 + i % 12},{100 + (i * 37) % 90 + i % 4 * 5}.5,{3 + (i * 7) % 11}\n" for i in range(160))
SIZES = {"phone": (390, 844), "tablet": (820, 1180), "desktop": (1440, 900)}
def go(b, url, size, theme):
    c = b.new_context(viewport={"width": size[0], "height": size[1]}, service_workers="block", reduced_motion="reduce"); c.add_init_script(f"localStorage.setItem('studio-profile-v1','{{}}');localStorage.setItem('studio-theme','{theme}');localStorage.setItem('studio-cloud-auto','off');Math.random=()=>.42")
    p = c.new_page(); p.clock.install(time="2026-12-30T10:00:00"); c.route(lambda u: not u.startswith("http://localhost"), lambda r: r.abort()); p.goto(url); p.wait_for_function("window.Studio && Studio.ready"); p.clock.run_for(3000); shots = {}; p.add_style_tag(content="canvas{visibility:hidden!important}*,*::before,*::after{transition:none!important;animation:none!important}")      # the field of dots moves on its own
    def take(n): p.clock.run_for(2500); p.wait_for_timeout(500); shots[n] = p.screenshot(animations="disabled", caret="hide")
    take("home")
    for v in ("projects", "explore", "reports", "settings", "datawise"): p.evaluate(f"Lab.go('{v}')"); take(v)
    p.evaluate("Lab.go('home')"); p.set_input_files("#file", [{"name": "sales.csv", "mimeType": "text/csv", "buffer": CSV.encode()}]); p.wait_for_function("typeof T !== 'undefined' && T && T.name === 'sales.csv'"); take("table"); more = p.locator("#lab-bar .lb-ic").last
    if more.is_visible(): more.click(); take("project menu"); p.keyboard.press("Escape")
    for v in ("results", "verify", "build"): p.evaluate(f"document.dispatchEvent(new CustomEvent('studio:canvas', {{ detail: {{ view: '{v}' }} }}))"); take(v)
    c.close(); return shots
def load(b, url):
    c = b.new_context(service_workers="block"); p = c.new_page(); c.route(lambda u: not u.startswith("http://localhost"), lambda r: r.abort()); p.goto(url); p.wait_for_function("window.Studio && Studio.ready"); r = p.evaluate("(() => { const n = performance.getEntriesByType('navigation')[0], r = performance.getEntriesByType('resource').filter(x => x.name.startsWith(location.origin)); return [n.domContentLoadedEventEnd, performance.now(), r.length, r.reduce((a, x) => a + x.decodedBodySize, 0)] })()"); c.close(); return r
bad = n = 0
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name, size in SIZES.items():
        for theme in ("dark", "light"):
            x, y = go(b, OLD, size, theme), go(b, NEW, size, theme)
            for k in x:
                n += 1; A, B = (Image.open(io.BytesIO(z[k])).convert("RGB") for z in (x, y)); box = None if A.size == B.size else (0, 0, *B.size)
                if not box: d = ImageChops.difference(A, B).convert("L").point(lambda v: 255 if v > 24 else 0); box = d.getbbox() if d.histogram()[255] > 4 else None
                if OUT: os.makedirs(OUT, exist_ok=True); [open(f"{OUT}/{name}-{theme}-{k}-{w}.png", "wb").write(z[k]) for w, z in (("before", x), ("after", y))]
                if box: bad += 1; print(f"differs  {name}, {theme}, {k}: {box}")
    P = {"before": [], "after": []}
    for _ in range(9): P["before"].append(load(b, OLD)); P["after"].append(load(b, NEW))
    for w, l in P.items(): m = [statistics.median(q) for q in zip(*l)]; print(f"{w}: page ready to use {m[1]:.0f} ms, DOM {m[0]:.0f} ms, {m[2]:.0f} files, {m[3] / 1e6:.2f} MB unpacked (median of 9)")
    b.close()
print(f"{n - bad} of {n} screens are the same (up to 4 stray pixels allowed)"); raise SystemExit(bool(bad))
