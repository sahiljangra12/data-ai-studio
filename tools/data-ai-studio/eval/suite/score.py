"""Scores a suite run against gold answers and a saved baseline.

    python3 score.py results/latest.json
    python3 score.py results/latest.json --baseline baseline.json --ci
    python3 score.py results/latest.json --update-baseline

Writes results/report.md and results/summary.json. With --ci the process exits
non-zero when any question that passed in the baseline now fails.
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from grade import CATEGORIES, QUESTIONS, grade

HERE = Path(__file__).resolve().parent
RESULTS = HERE / "results"


def load_run(path: Path) -> dict:
    return json.loads(path.read_text())


def score_run(run: dict) -> list[dict]:
    rows = []
    for ans in run["answers"]:
        q = QUESTIONS.get(ans["id"])
        if not q:
            continue
        g = grade(q, dict(ans))
        rows.append({"q": q, "a": ans, **g})
    return rows


def latency_block(rows: list[dict]) -> dict:
    secs = [float(r["a"].get("secs") or 0) for r in rows]
    if not secs:
        return {"n": 0, "median": 0, "p90": 0, "max": 0, "mean": 0}
    ordered = sorted(secs)
    p90 = ordered[min(len(ordered) - 1, int(0.9 * (len(ordered) - 1)))]
    return {
        "n": len(secs),
        "median": round(statistics.median(secs), 2),
        "p90": round(p90, 2),
        "max": round(max(secs), 2),
        "mean": round(statistics.mean(secs), 2),
    }


def failure_block(rows: list[dict]) -> dict:
    counts = defaultdict(int)
    for r in rows:
        if r["a"].get("timeout"):
            counts["timeout"] += 1
        elif r["a"].get("crash"):
            counts["crash"] += 1
        elif not r["pass"]:
            counts[r.get("failure") or "check"] += 1
    counts["passed"] = sum(1 for r in rows if r["pass"])
    counts["failed"] = sum(1 for r in rows if not r["pass"])
    return dict(counts)


def summarize(rows: list[dict]) -> dict:
    by_cat = {}
    for cat in CATEGORIES:
        part = [r for r in rows if r["q"]["category"] == cat]
        passed = sum(1 for r in part if r["pass"])
        by_cat[cat] = {
            "passed": passed,
            "total": len(part),
            "accuracy": round(passed / len(part), 4) if part else 0,
        }
    passed = sum(1 for r in rows if r["pass"])
    return {
        "overall": {
            "passed": passed,
            "total": len(rows),
            "accuracy": round(passed / len(rows), 4) if rows else 0,
        },
        "by_category": by_cat,
        "latency": latency_block(rows),
        "failures": failure_block(rows),
        "questions": {
            r["q"]["id"]: {
                "pass": r["pass"],
                "secs": r["a"].get("secs"),
                "why": r["why"],
                "category": r["q"]["category"],
            }
            for r in rows
        },
    }


def baseline_from(summary: dict, run: dict) -> dict:
    return {
        "recorded": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "suite": run.get("suite"),
        "base": run.get("base"),
        "overall": summary["overall"],
        "by_category": summary["by_category"],
        "latency": summary["latency"],
        "failures": summary["failures"],
        "questions": summary["questions"],
    }


def diff(summary: dict, baseline: dict) -> dict:
    before = baseline.get("questions") or {}
    after = summary["questions"]
    regressions, improvements, unchanged_fail, unchanged_pass, new = [], [], [], [], []
    for qid, now in after.items():
        prev = before.get(qid)
        if prev is None:
            new.append(qid)
            continue
        if prev.get("pass") and not now["pass"]:
            regressions.append(qid)
        elif (not prev.get("pass")) and now["pass"]:
            improvements.append(qid)
        elif now["pass"]:
            unchanged_pass.append(qid)
        else:
            unchanged_fail.append(qid)
    missing = [qid for qid in before if qid not in after]
    cat_delta = {}
    for cat in CATEGORIES:
        b = (baseline.get("by_category") or {}).get(cat) or {}
        a = summary["by_category"].get(cat) or {}
        cat_delta[cat] = round((a.get("accuracy") or 0) - (b.get("accuracy") or 0), 4)
    return {
        "regressions": regressions,
        "improvements": improvements,
        "unchanged_pass": unchanged_pass,
        "unchanged_fail": unchanged_fail,
        "new": new,
        "missing_from_run": missing,
        "overall_delta": round(summary["overall"]["accuracy"] - (baseline.get("overall") or {}).get("accuracy", 0), 4),
        "category_delta": cat_delta,
        "latency_median_delta": round(summary["latency"]["median"] - (baseline.get("latency") or {}).get("median", 0), 2),
    }


def render(summary: dict, rows: list[dict], comparison: dict | None) -> str:
    o = summary["overall"]
    lines = [
        "# Planner and model suite",
        "",
        f"Overall: **{o['passed']} of {o['total']} pass ({100 * o['accuracy']:.1f}%)**",
        "",
        "## By category",
        "",
        "| category | pass | of | accuracy |",
        "|---|---:|---:|---:|",
    ]
    for cat, v in summary["by_category"].items():
        lines.append(f"| {cat} | {v['passed']} | {v['total']} | {100 * v['accuracy']:.1f}% |")
    lat = summary["latency"]
    lines += [
        "",
        "## Latency",
        "",
        f"Median {lat['median']}s · 90th percentile {lat['p90']}s · slowest {lat['max']}s · mean {lat['mean']}s over {lat['n']} questions.",
        "",
        "## Failures",
        "",
    ]
    for k, v in sorted(summary["failures"].items()):
        lines.append(f"- {k}: {v}")
    bad = [r for r in rows if not r["pass"]]
    if bad:
        lines += ["", "## Failed questions", ""]
        for r in bad:
            ans = (r["a"].get("prose") or r["a"].get("full") or r["a"].get("crash") or "").replace("\n", " ")[:240]
            lines.append(f"- **{r['q']['id']}** ({r['q']['category']}) *{r['q']['question']}*  ")
            lines.append(f"  failed: {r['why'] or r.get('failure')}  ")
            lines.append(f"  got: {ans!r}")
    if comparison:
        lines += [
            "",
            "## Against the baseline",
            "",
            f"Overall accuracy change: {comparison['overall_delta']:+.4f}",
            f"Median latency change: {comparison['latency_median_delta']:+}s",
            "",
            f"Regressions ({len(comparison['regressions'])}): " + (", ".join(comparison["regressions"]) or "none"),
            f"Improvements ({len(comparison['improvements'])}): " + (", ".join(comparison["improvements"]) or "none"),
        ]
        if comparison["missing_from_run"]:
            lines.append("Missing from this run: " + ", ".join(comparison["missing_from_run"]))
        lines += ["", "| category | accuracy change |", "|---|---:|"]
        for cat, d in comparison["category_delta"].items():
            lines.append(f"| {cat} | {d:+.4f} |")
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("run", nargs="?", default=str(RESULTS / "latest.json"))
    ap.add_argument("--baseline", default=str(HERE / "baseline.json"))
    ap.add_argument("--ci", action="store_true", help="exit 1 on any regression against the baseline")
    ap.add_argument("--update-baseline", action="store_true")
    ap.add_argument("--no-baseline", action="store_true", help="score gold answers only; do not compare")
    args = ap.parse_args()

    run_path = Path(args.run)
    if not run_path.exists():
        raise SystemExit(f"no run file at {run_path}")
    run = load_run(run_path)
    rows = score_run(run)
    summary = summarize(rows)
    comparison = None
    baseline_path = Path(args.baseline)
    if not args.no_baseline and baseline_path.exists():
        comparison = diff(summary, json.loads(baseline_path.read_text()))
    RESULTS.mkdir(exist_ok=True)
    report = render(summary, rows, comparison)
    (RESULTS / "report.md").write_text(report)
    payload = {"summary": summary, "comparison": comparison}
    (RESULTS / "summary.json").write_text(json.dumps(payload, indent=1))
    print(report)

    if args.update_baseline:
        baseline_path.write_text(json.dumps(baseline_from(summary, run), indent=1) + "\n")
        print(f"wrote {baseline_path}")

    if args.ci:
        if comparison is None:
            print("CI needs a saved baseline.json")
            sys.exit(1)
        if comparison["regressions"] or comparison["missing_from_run"]:
            print("REGRESSION")
            sys.exit(1)
        print("no regressions against the baseline")
    sys.exit(0)


if __name__ == "__main__":
    main()
