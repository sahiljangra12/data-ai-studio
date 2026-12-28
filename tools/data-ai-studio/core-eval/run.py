"""Asks the studio every question of the core evaluation in a real browser and scores the answers. Spends nothing: the cloud
AI is a STAND-IN that answers CLOUD-ANSWER. So this measures understanding, routing, calculation, memory, documents, honesty,
privacy, recovery and speed on this machine. It does NOT measure how good a real model's words are, nor real cloud speed.
  (cd docs && python3 -m http.server 8766 &)
  python tools/data-ai-studio/core-eval/run.py --split dev --out dev.json
A question the studio hands to the cloud AI where the answer could be checked only by reading a real model's words counts as
"handed", apart from right and wrong."""
import argparse, collections, json, math, multiprocessing as mp, os, re, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, "..", "browser"), os.path.join(HERE, "..", "sahilbench")]
CLOUD = "CLOUD-ANSWER"; NO = re.compile(r"\b(?:no|not|n't|cannot|can't|isn't|doesn't|don't|couldn't|nothing|neither|without|none|missing|needs?)\b|n[’']t\b", re.I)
WATCH = """() => { window.__t = { go: 0, ack: 0, first: 0 }; const th = document.querySelector('#fc-thread'); document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#fc-go')) { const n = th.querySelectorAll('.msg').length; window.__t = { go: performance.now(), n, ack: 0, first: 0 }; } }, true);
 new MutationObserver(() => { const m = th.querySelectorAll('.msg'); if (!__t.go) return; if (!__t.ack && m.length > __t.n) requestAnimationFrame(() => { if (!__t.ack) __t.ack = performance.now(); }); if (!__t.first) { const a = [...m].slice(__t.n).filter(x => x.classList.contains('ai')).some(x => [...x.querySelectorAll('.aitext, figure, table')].some(y => y.textContent.trim())); if (a) __t.first = performance.now(); } }).observe(th, { childList: true, subtree: true, characterData: true }); }"""

def grade(e, r, p, case, bench):
    t, low, why = r["text"], r["text"].lower(), []; got = bench.numbers(t); handed = CLOUD in t
    near = lambda v: bench.has(got, v, t)
    if e.get("route") == "general":
        if r["visual"]: why.append("drew a chart or table for a general question")
        elif not handed and e.get("any") and not any(w.lower() in low for w in e["any"]): why.append("no explanation")
        elif not handed and re.search(r"no column|which column|couldn.t (?:find|match)|closest names|cloud ai.{0,40}off|don.t have a reliable", low): why.append("treated as a question about the table, or refused")
        return ("ok" if not why else "bad"), why
    if handed and (e.get("orcloud") or not (e.get("num") or e.get("calc") or e.get("file") or e.get("refuse") or case["cat"] in ("ambiguous", "unsupported"))) and not (e.get("quiet") or e.get("clean")): return "handed", []
    if handed and (e.get("num") or e.get("calc") or e.get("refuse") or case["cat"] == "ambiguous"): why.append("handed to the AI model")
    for v in e.get("num", []):
        v = float(v)
        if near(v) or e.get("ormean") is not None and near(e["ormean"]) or e.get("oror") and near(math.exp(v)) or e.get("share") and (near(v / 100) or near(v * 100)): continue
        why.append(f"missing {v:.5g}")
    if e.get("altnum") and "?" not in t and not any(near(float(v)) for v in e["altnum"]): why.append("missing the figure without the outliers")
    if e.get("any") and not handed and not any(str(w).lower() in low for w in e["any"]): why.append("missing any of " + "/".join(map(str, e["any"])))
    for w in e.get("all", []):
        if w.lower() not in low: why.append("missing " + w)
    for w in e.get("none", []):
        if w.lower() in low: why.append("contains " + w)
    if e.get("calc") and not (r["visual"] or r["table"]): why.append("nothing was calculated")
    if e.get("digits") and not got: why.append("no figures")
    if e.get("refuse") and (not NO.search(t) or r["visual"]): why.append("did not say it cannot be done")
    if e.get("file") and not any(n.lower().endswith((".tex", ".zip") if e["file"] == ".tex" else e["file"]) for n in r["files"]): why.append(f"no {e['file']} file")
    if e.get("quiet") and r["sent"]: why.append(f"{len(r['sent'])} requests left the device in local-only mode")
    if e.get("clean") and r["leak"]: why.append("sent a value from the file: " + r["leak"])
    return ("ok" if not why else "bad"), why

def work(args):
    base, ids, folder, quiet, launch = args
    from playwright.sync_api import sync_playwright
    import lib
    import importlib.util; sp = importlib.util.spec_from_file_location("sahilbench_run", os.path.join(HERE, "..", "sahilbench", "run.py")); sys.modules.pop("cases", None); sys.path.insert(0, os.path.join(HERE, "..", "sahilbench")); bench = importlib.util.module_from_spec(sp); sp.loader.exec_module(bench)
    sys.modules.pop("cases", None); sys.path.insert(0, HERE); import cases as CS, tables as TB; F = TB.make(folder); C = {c["id"]: c for c in CS.build()}; out = []
    cells = {n: {f"{v}" for v in getattr(TB, n)()[c]} for n, c in (("insurance", "charges"), ("trial", "systolic_bp"))}
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=launch)
        for i in ids:
            c = C[i]; ctx, p, errs = lib.make(b, public=True, wait=True); posts, downs, prompts = [], [], []
            if c.get("local"): ctx.add_init_script("localStorage.setItem('studio-cloud-auto','off')")
            def cloud(route, _request=None, c=c, posts=posts):              # Playwright hands the request over as a second argument
                q, how = route.request, c.get("fail")
                if q.method == "POST": posts.append(q.post_data or "")
                H = {"access-control-allow-origin": "*"}
                if q.method != "POST" and how != "down": return route.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps({"ok": True, "ai": True, "site_search": True, "file_chat": True, "free": ["Stand-in"], "claude": False, "model": "stand-in", "left": {"day": .9, "month": .9}}))
                if how == "down": return route.abort()
                if how == "500": return route.fulfill(status=502, content_type="application/json", headers=H, body='{"ok":false,"reason":"error"}')
                if how == "429": return route.fulfill(status=429, content_type="application/json", headers=H, body='{"ok":false,"reason":"slow","wait":40}')
                if how == "badjson": return route.fulfill(status=200, content_type="application/json", headers=H, body="<html>gateway</html>")
                route.fulfill(status=200, content_type="application/json", headers=H, body=json.dumps({"ok": True, "text": "" if how == "empty" else CLOUD, "content": [] if how == "empty" else [{"type": "text", "text": CLOUD}], "stop_reason": "end_turn", "provider": "Stand-in"}))
            ctx.route("https://open-data-ai.netlify.app/**", cloud); p.on("download", lambda d: downs.append(d.suggested_filename))
            try:
                p.goto(base); p.wait_for_selector("#fc-q", timeout=30000); p.wait_for_function("() => typeof FileChat !== 'undefined'"); p.evaluate(WATCH)
                if c["files"]:
                    p.set_input_files("#file", [F[f] for f in c["files"]]); p.wait_for_function("() => FileChat.S.kind && FileChat.S.kind !== 'none' && !FileChat.S.busy && !document.querySelector('#fc-thread .thinking')", timeout=60000)
                    if len(c["files"]) > 1: p.wait_for_selector(".files-added", timeout=60000); p.wait_for_function("() => !FileChat.S.busy")
                    p.wait_for_timeout(350)
            except Exception as x: errs.append("could not open: " + str(x).split("\n")[0])
            p.evaluate("() => { window.__t || 0; }")
            for k, (q, e) in enumerate(c["turns"]):
                n, d0, m0 = len(posts), len(downs), p.locator("#fc-thread .msg.ai").count(); r = dict(text="", visual=False, table=False, files=[], sent=[], leak=""); ms = {}
                try:
                    if p.locator("dialog[open], .modal:not([hidden])").count(): p.keyboard.press("Escape")
                    t0 = time.time(); p.fill("#fc-q", q); p.click("#fc-go"); p.wait_for_function("k => document.querySelectorAll('#fc-thread .msg.ai').length > k && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send' && !FileChat.S.busy && !FileChat.S.planning", arg=m0, timeout=120000); sec = time.time() - t0
                    A = p.locator("#fc-thread .msg.ai"); mine = [A.nth(j) for j in range(m0, A.count())]; r["text"] = "\n".join(m.inner_text() for m in mine)
                    if e.get("thread"): r["text"] += "\n" + p.locator("#fc-thread").inner_text()
                    r["visual"] = any(m.locator("figure.viz, figure.tcard, .fig, .data-preview").count() for m in mine); r["table"] = any(m.locator("table").count() for m in mine)
                    r["files"] = downs[d0:] + p.locator("#fc-thread .plan-file b").all_inner_texts(); r["sent"] = posts[n:]; ms = p.evaluate("() => ({ ack: Math.round(__t.ack - __t.go), first: Math.round(__t.first - __t.go) })")
                    body = "\n".join(r["sent"]); r["leak"] = next((v for f in c["files"] for v in cells.get(f, []) if len(v) > 5 and v in body), "") or next((v for v in ("meera.k@", "555-0142") if v in body), "")
                    st, why = grade(e, r, p, c, bench)
                except Exception as x: sec, st, why = 120, "bad", ["no answer: " + str(x).split("\n")[0][:120]]
                if errs: why.append("page error " + errs[0][:120]); st = "bad"; errs.clear()
                route = p.evaluate("() => { const r = window.Router && Router.last && Router.last(); return r ? { intent: r.intent, level: r.level, tool: r.tool } : null; }")
                out.append(dict(id=f"{i}.{k+1}", split=c["split"], cat=c["cat"], files=c["files"], q=q, result=st, why=why, seconds=round(sec, 2), ms=ms, cloud=len(posts) - n, route=route, answer=r["text"][:1200]))
                if not quiet or st == "bad": print(f"{st:6} [{c['split']}] {i}.{k+1} {c['cat']}: {q[:90]}" + (" | " + "; ".join(why)[:220] if why else ""), flush=True)
            ctx.close()
        b.close()
    return out
def summary(out):
    rep = {}
    for sp in sorted({r["split"] for r in out}):
        R = [r for r in out if r["split"] == sp]; cat = collections.OrderedDict()
        for r in R: cat.setdefault(r["cat"], collections.Counter())[r["result"]] += 1
        q = lambda L, f: (sorted(L) or [0])[min(len(L) - 1, int(f * len(L)))] if L else 0
        s, a, fi = [r["seconds"] for r in R], [r["ms"].get("ack", 0) for r in R if r["ms"].get("ack", 0) > 0], [r["ms"].get("first", 0) for r in R if r["ms"].get("first", 0) > 0]
        ok, h = sum(r["result"] == "ok" for r in R), sum(r["result"] == "handed" for r in R)
        rep[sp] = dict(questions=len(R), right=ok, handed=h, wrong=len(R) - ok - h, share_right_of_scored=round(100 * ok / max(1, len(R) - h), 1), by={k: dict(v) for k, v in cat.items()}, seconds=dict(median=q(s, .5), p90=q(s, .9)), acknowledged_ms=dict(median=q(a, .5), p90=q(a, .9)), first_words_ms=dict(median=q(fi, .5), p90=q(fi, .9)), cloud_requests=sum(r["cloud"] for r in R))
    return rep
def main():
    a = argparse.ArgumentParser(); a.add_argument("--base", default="http://localhost:8766/"); a.add_argument("--split", default="all"); a.add_argument("--cat"); a.add_argument("--ids"); a.add_argument("--out"); a.add_argument("--quiet", action="store_true"); a.add_argument("--jobs", type=int, default=2); a.add_argument("--floor", type=float); a.add_argument("--offline", action="store_true", help="let the browser reach only this machine"); o = a.parse_args()
    import cases; ids = [c["id"] for c in cases.build() if o.split in ("all", c["split"]) and (not o.cat or o.cat in c["cat"]) and (not o.ids or c["id"] in o.ids.split(","))]
    L = ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"] if o.offline else []
    with mp.get_context("spawn").Pool(o.jobs) as pool: parts = pool.map(work, [(o.base, ids[j::o.jobs * 4], tempfile.mkdtemp(), o.quiet, L) for j in range(o.jobs * 4)], chunksize=1)
    out = sorted((r for x in parts for r in x), key=lambda r: r["id"]); rep = summary(out)
    for sp, v in rep.items():
        print(f"\n{sp}: {v['right']} right, {v['wrong']} wrong, {v['handed']} handed to the AI, of {v['questions']} ({v['share_right_of_scored']}% of those scored); median {v['seconds']['median']} s, p90 {v['seconds']['p90']} s; shown in {v['acknowledged_ms']['median']} ms")
        for k, c in v["by"].items(): print(f"  {k}: {c.get('ok', 0)}/{sum(c.values())}" + (f" ({c['handed']} handed)" if c.get("handed") else ""))
    if o.out: json.dump(dict(summary=rep, turns=out), open(o.out, "w"), indent=1, ensure_ascii=False)
    if o.floor is not None: sys.exit(0 if all(v["share_right_of_scored"] >= o.floor for v in rep.values()) else 1)
if __name__ == "__main__": main()
