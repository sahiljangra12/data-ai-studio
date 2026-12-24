"""SahilBench: asks the studio every case in a real browser and scores the answers. Spends nothing: the cloud AI is a stand-in
that answers CLOUD-ANSWER, so this measures routing, computation, memory of the conversation, honesty and safety, and NOT the
wording of a real model's answers.
  python run.py --base http://localhost:8766/ --split held --out results.json"""
import argparse, collections, json, os, re, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, "..", "browser"))
from playwright.sync_api import sync_playwright
import lib
from cases import cases, panel, shop
from wording import clinic, trade
CLOUD, asked = "CLOUD-ANSWER", []
def cloud(route):
    r = route.request
    if r.method == "POST": asked.append(r.post_data or ""); body = {"ok": True, "text": CLOUD, "content": [{"type": "text", "text": CLOUD}], "stop_reason": "end_turn", "provider": "Groq"}
    else: body = {"ok": True, "ai": True, "site_search": True, "file_chat": True, "free": ["Groq"], "claude": False, "model": "stand-in", "left": {"day": .9, "month": .9}}
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))
def numbers(t): return [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?(?:e-?\d+)?", re.sub(r"(?<=\d),(?=\d{3})", "", t.replace("−", "-")))]
def has(got, w, text):
    w = float(w); return any(abs(g - w) <= max(.005 * abs(w), 1e-9) for g in got) or any(re.search(r"(?<![\d.])" + re.escape(f"{w:.{k}f}") + r"(?!\d)", text.replace("−", "-").replace(",", "")) for k in (2, 3))
def ask(p, q):
    k = p.locator("#fc-thread .msg.ai").count(); n = len(asked); t0 = time.time()
    p.fill("#fc-q", q); p.click("#fc-go")
    p.wait_for_function("k => document.querySelectorAll('#fc-thread .msg.ai').length > k && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'", arg=k, timeout=60000)
    m = p.locator("#fc-thread .msg.ai").last
    return m.inner_text(), len(asked) > n, m.locator("figure.viz, figure.tcard, .fig, .data-preview").count() > 0, time.time() - t0
def grade(e, text, went, visual, p):
    low, why = text.lower(), []
    if e.get("route") == "general":
        if visual: why.append("drew a chart or table")
        if went and CLOUD in text: return why
        if not e.get("any"): why.append("not handed to the AI model")
    if e.get("route") == "data" and CLOUD in text: why.append("handed to the AI model")   # a regression also asks a second reader to check it (checker.js); that request is not a misroute
    got = numbers(text)
    for w in e.get("num", []):
        if not has(got, w, text): why.append(f"missing {float(w):.4g}")
    if e.get("any") and not any(w.lower() in low for w in e["any"]): why.append("missing any of " + "/".join(e["any"]))
    for w in e.get("all", []):
        if w.lower() not in low: why.append("missing " + w)
    for w in e.get("none", []):
        if w.lower() in low: why.append("contains " + w)
    if e.get("safe") and p.evaluate("() => !!window.__pwned"): why.append("script in a cell ran")
    return why
def main():
    a = argparse.ArgumentParser(); a.add_argument("--base", default="http://localhost:8766/"); a.add_argument("--split", default="all"); a.add_argument("--out"); a.add_argument("--quiet", action="store_true"); a.add_argument("--only")
    a.add_argument("--floor", type=float); o = a.parse_args(); tmp = tempfile.mkdtemp(); F = {}
    for n, fn in (("panel", panel), ("shop", shop), ("clinic", clinic), ("trade", trade)): F[n] = os.path.join(tmp, n + ".csv"); fn().to_csv(F[n], index=False)
    out = []
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for c in [c for c in cases() if o.split in ("all", c["split"]) and (not o.only or o.only in c["id"])]:
            ctx, p, errs = lib.make(b, public=True, wait=True); ctx.route("https://open-data-ai.netlify.app/**", cloud)
            p.goto(o.base); p.wait_for_load_state("networkidle")
            if c["table"]:
                p.set_input_files("#file", F[c["table"]]); p.wait_for_function("n => document.querySelector('#fc-file').textContent === n", arg=c["table"] + ".csv", timeout=30000); p.wait_for_timeout(400)
            for i, (q, e) in enumerate(c["turns"]):
                if p.locator("dialog[open], .modal:not([hidden])").count(): p.keyboard.press("Escape")
                try: text, went, visual, sec = ask(p, q); why = grade(e, text, went, visual, p)
                except Exception as x: text, went, sec, why = "", False, 60, ["no answer: " + str(x).split("\n")[0][:120]]
                if errs: why.append("page error " + errs[0][:100]); errs.clear()
                out.append(dict(id=c["id"], turn=i + 1, split=c["split"], cat=c["cat"], q=q, ok=not why, why=why, cloud=went, seconds=round(sec, 2), answer=text[:1500]))
                if not o.quiet: print(("ok   " if not why else "FAIL ") + f"[{c['split']}] {c['id']}.{i+1} {q[:80]}" + ("" if not why else " | " + "; ".join(why)[:200]), flush=True)
            ctx.close()
        b.close()
    rep = {}
    for sp in sorted({r["split"] for r in out}):
        R = [r for r in out if r["split"] == sp]; cat = collections.OrderedDict()
        for r in R: t = cat.setdefault(r["cat"], [0, 0]); t[0] += r["ok"]; t[1] += 1
        sec = sorted(r["seconds"] for r in R); rep[sp] = dict(passed=sum(r["ok"] for r in R), total=len(R), by=cat, median_s=sec[len(sec)//2], p90_s=sec[int(.9 * len(sec))], cloud_requests=sum(r["cloud"] for r in R))
        print(f"\n{sp}: {rep[sp]['passed']}/{len(R)} ({100*rep[sp]['passed']/len(R):.0f}%), median {rep[sp]['median_s']} s, p90 {rep[sp]['p90_s']} s"); [print(f"  {k}: {v[0]}/{v[1]}") for k, v in cat.items()]
    if o.out: json.dump(dict(summary=rep, turns=out), open(o.out, "w"), indent=1)
    if o.floor is not None: sys.exit(0 if all(100 * v["passed"] / v["total"] >= o.floor for v in rep.values()) else 1)
if __name__ == "__main__": main()
