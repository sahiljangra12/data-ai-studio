"""Asks Data AI Studio every suite question and records the answers.

    python3 run.py                         # this commit's docs/, cloud AI off
    python3 run.py --category statistics
    python3 run.py --only anal-01,viz-03
    python3 run.py --base https://sahiljangra12.github.io/data-ai-studio/

The runner serves docs/ on port 8770 when --base is local. Results go to
results/latest.json (one record per question: words, charts, latency, table size).
"""
from __future__ import annotations

import argparse
import json
import os
import socket
import subprocess
import sys
import time
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(HERE.parent.parent / "browser"))

SUITE = json.loads((HERE / "questions.json").read_text())
PORT = 8770
DEFAULT_BASE = f"http://localhost:{PORT}/"

PROSE = """() => {
  const m = [...document.querySelectorAll('#fc-thread .msg.ai')].at(-1);
  if (!m) return null;
  const t = m.querySelector('.aitext');
  const figs = [...m.querySelectorAll('figure.viz, .viz, figure.fig, .fig')];
  const charts = figs.filter(f => [...f.querySelectorAll('svg, canvas')].some(e => {
    const b = e.getBoundingClientRect(); return b.width > 120 && b.height > 80;
  }));
  const svg = charts[0] ? charts[0].querySelector('svg') : null;
  const tables = [...m.querySelectorAll('table')].map(x => x.innerText).join('\\n');
  return {
    prose: t ? t.innerText : '',
    full: m.innerText,
    tables,
    charts: charts.length,
    chart_text: charts.map(f => f.innerText + ' ' + [...f.querySelectorAll('svg text')].map(x => x.textContent).join(' ')).join(' | '),
    chart_svg: svg ? {
      rects: svg.querySelectorAll('rect').length,
      circles: svg.querySelectorAll('circle').length,
      paths: svg.querySelectorAll('path').length,
    } : {rects: 0, circles: 0, paths: 0},
    table_rows: (window.T && T.n) || null,
    table_cols: (window.T && T.cols) ? T.cols.map(c => c.name) : [],
  };
}"""


def port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def serve_docs():
    if port_open(PORT):
        return None
    proc = subprocess.Popen(
        [sys.executable, "-m", "http.server", str(PORT)],
        cwd=str(ROOT / "docs"),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(40):
        if port_open(PORT):
            return proc
        time.sleep(0.1)
    proc.kill()
    raise SystemExit(f"could not serve docs/ on port {PORT}")


def opened(page, path: Path):
    page.goto(page.context._suite_base)  # set by new_page
    page.wait_for_timeout(500)
    t = time.time()
    page.set_input_files("#file", str(path))
    try:
        page.wait_for_function(
            "() => document.querySelectorAll('#fc-thread .msg.ai').length >= 1 || (document.querySelector('#status') && !document.querySelector('#status').hidden)",
            timeout=120000,
        )
    except Exception:
        return {"error": "file never opened (120 s)", "secs": round(time.time() - t, 1)}
    page.wait_for_timeout(800)
    kind = page.evaluate("() => (window.FileChat && FileChat.S.kind) || null")
    return {"kind": kind, "secs": round(time.time() - t, 1)}


def ask(page, question: str, limit: int):
    n = page.locator("#fc-thread .msg.ai").count()
    t = time.time()
    page.fill("#fc-q", question)
    page.click("#fc-go")
    timed_out = False
    try:
        page.wait_for_function(
            "n => document.querySelectorAll('#fc-thread .msg.ai').length > n && !document.querySelector('#fc-thread .thinking') && document.querySelector('#fc-go').dataset.state === 'send'",
            arg=n,
            timeout=limit * 1000,
        )
    except Exception:
        timed_out = True
    page.wait_for_timeout(400)
    rec = page.evaluate(PROSE) or {
        "prose": "", "full": "", "tables": "", "charts": 0, "chart_text": "",
        "chart_svg": {}, "table_rows": None, "table_cols": [],
    }
    rec["secs"] = round(time.time() - t, 2)
    rec["timeout"] = timed_out
    return rec


def new_page(browser, base: str):
    import lib
    lib.BASE = base
    context, page, errs = lib.make(browser, public=True)
    context.add_init_script("try{localStorage.setItem('studio-cloud-auto','off')}catch(e){}")
    context._suite_base = base
    page.context._suite_base = base
    return context, page, errs


def parse_args():
    ap = argparse.ArgumentParser(description="Run the planner/model evaluation suite")
    ap.add_argument("--category", default="", help="one of data_cleaning, analysis, visualization, statistics")
    ap.add_argument("--only", default="", help="comma-separated question ids")
    ap.add_argument("--base", default=os.environ.get("EVAL_BASE", DEFAULT_BASE))
    ap.add_argument("--limit", type=int, default=90, help="seconds per question")
    ap.add_argument("--out", default="latest")
    return ap.parse_args()


def main():
    args = parse_args()
    questions = list(SUITE["questions"])
    if args.category:
        questions = [q for q in questions if q["category"] == args.category]
    if args.only:
        keep = set(args.only.split(","))
        questions = [q for q in questions if q["id"] in keep]
    if not questions:
        raise SystemExit("no questions selected")

    server = None
    if args.base.startswith("http://localhost") or args.base.startswith("http://127.0.0.1"):
        server = serve_docs()

    from playwright.sync_api import sync_playwright

    groups = defaultdict(list)
    for q in questions:
        groups[q["dataset"]].append(q)

    out = []
    t0 = time.time()
    results_dir = HERE / "results"
    results_dir.mkdir(exist_ok=True)

    def save():
        payload = {
            "suite": SUITE["name"],
            "base": args.base,
            "secs": round(time.time() - t0, 1),
            "answers": out,
        }
        (results_dir / f"{args.out}.json").write_text(json.dumps(payload, indent=1, ensure_ascii=False))

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for dataset, qs in groups.items():
                path = HERE / "datasets" / dataset
                if not path.exists():
                    raise SystemExit(f"missing dataset {path}; run python3 make_datasets.py")
                context, page, errs = new_page(browser, args.base)
                opened_info = opened(page, path)
                print("OPEN", dataset, opened_info.get("secs"), opened_info.get("error") or opened_info.get("kind"), flush=True)
                for q in qs:
                    rec = {"id": q["id"], "category": q["category"], "dataset": dataset, "question": q["question"]}
                    if opened_info.get("error"):
                        rec.update({"prose": "", "full": "", "crash": opened_info["error"], "secs": 0, "timeout": False, "charts": 0})
                        out.append(rec)
                        continue
                    if q.get("mutates"):
                        try:
                            context.close()
                        except Exception:
                            pass
                        context, page, errs = new_page(browser, args.base)
                        opened_info = opened(page, path)
                    nerr = len(errs)
                    try:
                        ans = ask(page, q["question"], args.limit)
                    except Exception as exc:
                        ans = {"prose": "", "full": "", "tables": "", "charts": 0, "chart_text": "", "secs": 0, "timeout": False, "crash": str(exc)[:200]}
                    ans["console_errors"] = errs[nerr:][:5]
                    rec.update(ans)
                    out.append(rec)
                    flag = "TIME " if ans.get("timeout") else "     "
                    print(f"{flag}{q['id']} {ans.get('secs')}s | {(ans.get('prose') or '')[:110]!r}", flush=True)
                    if q.get("mutates") or ans.get("timeout") or ans.get("crash"):
                        try:
                            context.close()
                        except Exception:
                            pass
                        context, page, errs = new_page(browser, args.base)
                        opened_info = opened(page, path)
                    save()
                try:
                    context.close()
                except Exception:
                    pass
            browser.close()
    finally:
        if server:
            server.terminate()

    save()
    print(f"DONE {len(out)} answers in {round(time.time() - t0)} s -> results/{args.out}.json")


if __name__ == "__main__":
    main()
