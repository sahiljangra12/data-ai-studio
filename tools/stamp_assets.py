"""The first script (assets/boot.js) is written into the page itself, so the home screen does not wait for a download, and its
hash into the content policy. Give every local script and style a version tag from its contents (assets/x.js?v=1a2b3c4d), so browsers fetch
a changed file at once instead of using a copy cached for up to 10 minutes. Run it after changing any asset;
`--check` only reports pages whose tags are out of date (the tests run it that way)."""
import base64, hashlib, os, re, sys
def stamp(html_path, check=False):
    base = os.path.dirname(html_path); s = open(html_path, encoding="utf-8").read()
    def fix(m):
        attr, path = m.group(1), m.group(2)
        f = os.path.join(base, path)
        if not os.path.isfile(f): return m.group(0)
        v = hashlib.sha1(open(f, "rb").read()).hexdigest()[:8]
        return f'{attr}="{path}?v={v}"'
    new = re.sub(r'(src|href|data-part-\w+)="((?:assets|vendor)/[^"?#]+\.(?:js|css))(?:\?v=[0-9a-f]+)?"', fix, s)
    boot = os.path.join(base, "assets/boot.js")
    if '<script id="boot">' in new and os.path.isfile(boot):
        code = "\n".join(l.strip() for l in re.sub(r"/\*.*?\*/", "", open(boot, encoding="utf-8").read(), flags=re.S).splitlines() if l.strip()); old = re.search(r'<script id="boot">(.*?)</script>', new, re.S).group(1)
        sha = lambda t: "'sha256-" + base64.b64encode(hashlib.sha256(t.encode()).digest()).decode() + "'"
        new = new.replace(f'<script id="boot">{old}</script>', f'<script id="boot">{code}</script>').replace(sha(old) + " ", "").replace("script-src 'self' ", f"script-src 'self' {sha(code)} ", 1)
    if new != s:
        if check: return html_path
        open(html_path, "w", encoding="utf-8").write(new)
    return None
if __name__ == "__main__":
    check = "--check" in sys.argv; pages = [a for a in sys.argv[1:] if not a.startswith("--")]
    stale = [p for p in pages if stamp(p, check)]
    if check and stale: print("Out-of-date version tags (run tools/stamp_assets.py):", *stale); sys.exit(1)
    print("version tags", "checked" if check else "written", "for", len(pages), "page(s)")
