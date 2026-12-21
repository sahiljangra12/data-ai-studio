"""Runs Data AI Studio, in headless Chromium, on the question bank and records every answer.

    python3 run.py --mode device --device desktop                  # on the device only: the cloud AI is cut off
    python3 run.py --mode cloud  --device phone --subset fast      # with cloud help (the stand-in service, or the real one with --base)
    python3 run.py --mode device --only mtcars,co2                 # some files only

The site must already be served (run.sh serves docs/ on 8766 and the stand-in AI on 8767). --base points elsewhere,
e.g. the live site. Results: results/<mode>_<device>[_subset].json, one record per question: the answer's words, the
numbers in it, the charts drawn and their labels, the time taken, console errors, and whether the page froze.
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import sys
import time
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "browser"))
import lib  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--mode", choices=["device", "cloud"], default="device")
ap.add_argument("--device", choices=["desktop", "phone"], default="desktop")
ap.add_argument("--subset", default="", help="fast: the questions marked fast in subsets.json")
ap.add_argument("--only", default="", help="comma-separated file ids")
ap.add_argument("--base", default=os.environ.get("EVAL_BASE", lib.BASE))
ap.add_argument("--limit", type=int, default=150, help="seconds per question")
ap.add_argument("--out", default="")
A = ap.parse_args()
lib.BASE = A.base
LIVE = not A.base.startswith("http://localhost")

QS = [json.load(open(f)) for f in sorted(glob.glob(str(HERE / "questions" / "*.json")))]
if A.subset:
    keep = set(json.load(open(HERE / "subsets.json"))[A.subset])
    QS = [q for q in QS if q["id"] in keep]
if A.only:
    QS = [q for q in QS if q["file_id"] in A.only.split(",")]
groups = defaultdict(list)                      # one fresh page per file and persona
for q in QS:
    groups[(q["file_id"], q.get("persona") or "")].append(q)

PROSE = """() => { const m = [...document.querySelectorAll('#fc-thread .msg.ai')].at(-1); if (!m) return null;
  const t = m.querySelector('.aitext'); const figs = [...m.querySelectorAll('figure.viz, .viz')];
  const charts = figs.filter(f => [...f.querySelectorAll('svg, canvas')].some(e => { const b = e.getBoundingClientRect(); return b.width > 120 && b.height > 80; }));
  const tables = [...m.querySelectorAll('table')].map(x => x.innerText).join('\\n');
  const W = innerWidth, wide = document.documentElement.scrollWidth > W + 2;
  return { prose: t ? t.innerText : '', full: m.innerText, tables, charts: charts.length,
           chart_text: charts.map(f => f.innerText + ' ' + [...f.querySelectorAll('svg text')].map(x => x.textContent).join(' ')).join(' | '),
           wide, thinking: !!document.querySelector('#fc-thread .thinking') }; }"""


def opened(p, path):
    p.goto(lib.BASE)
    p.wait_for_timeout(600)
    t = time.time()
    p.set_input_files("#file", str(path))
    try:
        p.wait_for_function("() => document.querySelectorAll('#fc-thread .msg.ai').length >= 1 || (document.querySelector('#status') && !document.querySelector('#status').hidden && /could not|not supported|cannot|can't|can read|not look like|export|empty|no text|no rows/i.test(document.querySelector('#status').textContent))", timeout=180000)
    except Exception:
        return {"error": "file never opened (180 s)", "secs": round(time.time() - t, 1)}
    p.wait_for_timeout(1500)
    r = p.evaluate("() => ({kind: (window.FileChat && FileChat.S.kind) || null, status: document.querySelector('#status')?.hidden ? '' : (document.querySelector('#status')?.textContent || ''), hello: [...document.querySelectorAll('#fc-thread .msg.ai')].map(m => m.innerText).join(' || ').slice(0, 3000)})")
    r["secs"] = round(time.time() - t, 1)
    return r


def ask(p, q, limit):
    n = p.locator("#fc-thread .msg.ai").count()
    t = time.time()
    p.fill("#fc-q", q)
    p.click("#fc-go")
    try:
        p.wait_for_function("n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'", arg=n, timeout=limit * 1000)
        timed_out = False
    except Exception:
        timed_out = True
    p.wait_for_timeout(500)
    r = p.evaluate(PROSE) or {"prose": "", "full": "", "tables": "", "charts": 0, "chart_text": "", "wide": False}
    r["secs"] = round(time.time() - t, 1)
    r["timeout"] = timed_out
    return r


def new_page(b, persona):
    vp = (390, 844) if A.device == "phone" else (1280, 900)
    c, p, errs = lib.make(b, vp=vp, public=(A.mode == "device" or LIVE))
    if persona:
        c.add_init_script("localStorage.setItem('studio-mode', '%s')" % persona)
    if A.mode == "device":
        c.route("https://open-data-ai.netlify.app/**", lambda r: r.abort())
        c.add_init_script("localStorage.setItem('studio-cloud-auto', 'off')")
    return c, p, errs


out = []
t0 = time.time()
NAME = A.out or f"{A.mode}_{A.device}{'_' + A.subset if A.subset else ''}{'_' + A.only.replace(',', '+') if A.only else ''}"


def save():                                                     # written after every file, so a long run can be read part way
    os.makedirs(HERE / "results", exist_ok=True)
    json.dump({"mode": A.mode, "device": A.device, "base": A.base, "subset": A.subset, "secs": round(time.time() - t0), "answers": out},
              open(HERE / "results" / f"{NAME}.json", "w"), indent=1, ensure_ascii=False)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for (fid, persona), qs in groups.items():
        fpath = Path(glob.glob(str(HERE / "files" / "**" / qs[0]["file"]), recursive=True)[0])
        c, p, errs = new_page(b, persona)
        o = opened(p, fpath)
        print("OPEN", fid, persona, o.get("secs"), (o.get("error") or o.get("status") or "")[:100], flush=True)
        for q in qs:
            rec = {"id": q["id"], "file_id": fid, "open": {k: o.get(k) for k in ("secs", "error", "status", "kind")}}
            if o.get("error"):
                rec.update({"prose": "", "full": "", "tables": "", "charts": 0, "chart_text": "", "secs": 0, "timeout": False, "crash": "file never opened"})
                out.append(rec)
                continue
            if not o.get("kind") and o.get("status"):          # nothing to analyse: the message is the answer
                rec.update({"prose": o["status"], "full": o["status"], "tables": "", "charts": 0, "chart_text": "", "secs": 0, "timeout": False})
                out.append(rec)
                continue
            ne = len(errs)
            try:
                r = ask(p, q["question"], A.limit)
            except Exception as e:                              # the page crashed
                r = {"prose": "", "full": "", "tables": "", "charts": 0, "chart_text": "", "secs": 0, "timeout": False, "crash": str(e)[:200]}
            r["console_errors"] = errs[ne:][:5]
            rec.update(r)
            out.append(rec)
            print(("TIME " if r.get("timeout") else "     ") + f"{q['id']} {r['secs']}s | {r['prose'][:110]!r}", flush=True)
            if r.get("timeout") or r.get("crash"):              # start again with a fresh page so one stuck answer does not spill into the next
                try:
                    c.close()
                except Exception:
                    pass
                c, p, errs = new_page(b, persona)
                o = opened(p, fpath)
        try:
            c.close()
        except Exception:
            pass
        save()
    b.close()

save()
print(f"DONE {len(out)} answers in {round(time.time() - t0)} s -> results/{NAME}.json")
