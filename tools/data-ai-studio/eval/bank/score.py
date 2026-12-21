"""Scores recorded answers against the bank, with fixed rules, and writes a scorecard.

    python3 score.py results/device_desktop.json [more result files]     # prints the scorecard, writes results/scorecard.md
    python3 score.py --compare before.json after.json                    # per-question changes between two runs

The grader sees only an answer's text, its tables and its charts: never which version of the studio wrote it, so the
wording is graded blind. Each answer gets up to six checks (only the ones that apply to its question):

  numbers      every expected number appears within its tolerance (p-values: "< 0.001" counts when the true p is below)
  method       the right method is named (t-test, chi-square, robust, fixed effects...)
  uncertainty  a test, regression or trend says how sure it is (p-value, interval, standard error) or states an assumption
  refusal      a question the data cannot answer is declined plainly; a causal question gets "correlation is not cause"
  clarity      a real sentence, no raw error, no broken value, not a wall of text (under 220 words; under 120 for Professional)
  chart        a chart is drawn when one is asked for, labelled with the asked-for columns
  (and on a phone, the page must not scroll sideways)

An answer passes when every check that applies passes. Scores are the share of answers that pass.
"""
from __future__ import annotations

import glob
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
BANK = {json.load(open(f))["id"]: json.load(open(f)) for f in glob.glob(str(HERE / "questions" / "*.json"))}

NUM = re.compile(r"(?<![\w.])[-−]?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:[eE][-+]?\d+)?|(?<![\w.])[-−]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?|(?<![\w\d])[-−]?\.\d+")
SCALE = {"thousand": 1e3, "k": 1e3, "million": 1e6, "m": 1e6, "mn": 1e6, "billion": 1e9, "bn": 1e9, "b": 1e9, "trillion": 1e12, "lakh": 1e5, "crore": 1e7}


def numbers(text):
    """Every number written in the text, with the precision it was written to."""
    out = []
    text = text.replace("\u2212", "-").replace("\u2009", "").replace("\u202f", "")
    for m in NUM.finditer(text):
        s = m.group(0).replace(",", "").replace("−", "-")
        try:
            v = float(s)
        except ValueError:
            continue
        dec = len(s.split(".")[1].split("e")[0].split("E")[0]) if "." in s else 0
        unit = 10 ** -dec if "e" not in s.lower() else abs(v) * 1e-3
        out.append((v, unit))
        after = text[m.end():m.end() + 12].lower()
        w = re.match(r"\s*(thousand|million|billion|trillion|lakh|crore|mn|bn|k|m|b)\b", after)
        if w:
            out.append((v * SCALE[w.group(1)], unit * SCALE[w.group(1)]))
        if text[m.end():m.end() + 1] == "%" or after.startswith(" percent"):
            out.append((v / 100, unit / 100))
    return out


def has_num(found, v, tol):
    for a, unit in found:
        for cand in (a, -a):
            err = abs(cand - v)
            if err <= max(tol * abs(v), 1e-12):
                return True
            if err <= unit / 2 + 1e-12 and unit / 2 <= max(0.02 * abs(v), 1e-9):   # a rounded figure counts if it was rounded to a sensible precision
                return True
            if abs(v) < 0.05 and unit <= 0.001 and err <= unit / 2 + 1e-12:          # a small figure (R² of 0.0025) written to three decimals
                return True
    return False


def has_p(text, p):
    t = text.replace("\u2212", "-")
    small = re.search(r"p\s*(?:-value)?\s*(?:is|of|=|:)?\s*<\s*0?\.0*1\b|p\s*<\s*0?\.00\d+|p\s*<\s*1e-|below 0?\.001|less than 0?\.001", t, re.I)
    if p < 0.001 and small:
        return True
    for m in re.finditer(r"p(?:\s*-?\s*value)?s?\s*(?:is|of|was|=|:|≈|about)?\s*(?:=\s*)?([0-9.]+(?:[eE][-+]?\d+)?|<\s*[0-9.]+)", t, re.I):
        s = m.group(1)
        if s.startswith("<"):
            lim = float(s[1:].strip().rstrip("."))
            if p < lim:
                return True
            continue
        try:
            v = float(s.rstrip("."))
        except ValueError:
            continue
        if abs(v - p) <= max(0.005, 0.15 * p) or (p < 0.001 and v < 0.001):
            return True
    return False


REFUSE = re.compile(r"\bno (column|variable|field)|no such|(not|isn't|is not|aren't|are not) (in|part of|among|one of) (the|this|your) (data|file|table|columns|variables|document|database|sheet|map|report|workbook)|(does not|doesn't|do not|don't|cannot|can't|could not|couldn't) (find|see|match|locate) (a |any |that |the )?(column|variable|field|data|value|figure|year|information|such)|(file|data|table|document|database|map|sheet|report|workbook|dataset) (does not|doesn't|do not|don't) (have|contain|include|cover|say|give|record|go|show|report|list)|only (covers|goes|runs|has|spans|reaches)|outside (the|its) (range|data|period)|beyond (the|its) (data|range|last|period)|not (recorded|reported|given|listed|included|available) in|(cannot|can't|could not|couldn't) (be )?(answer|predict|forecast|tell|say|work out|compute|calculate)|no data (on|about|for)|there (is|are) no .{0,40}(column|data|figure|value|information)|nothing (in|about) (the|this)|(has|have|holds|gives) no (figure|data|value|values|record|records|rows?|information|number) for", re.I)
CAUSE = re.compile(r"(not|n't|cannot|can't|doesn't|does not|do not) (by itself |on its own |alone )?(show|prove|establish|mean|imply|tell us|say)[^.]{0,40}caus|correlation (is not|isn't|≠|does not (equal|imply))|causal|association(,)? not (a )?caus|observational|not (necessarily )?(a )?caus|confound|other factors", re.I)
UNCERTAIN = re.compile(r"\bp\s*(-value)?\s*[<=≈]|p-value|confidence|\bCI\b|95%|interval|standard error|\bSE\b|±|uncertain|assum|range|significan|could be chance|by chance|noise", re.I)
BROKEN = re.compile(r"\bundefined\b|\bNaN\b|\[object |\bInfinity\b|Traceback|TypeError|ReferenceError|SyntaxError|is not a function")
METHODS = {"t-test": r"t-?\s?test|welch|student'?s t", "welch": r"welch", "t test": r"t-?\s?test", "anova": r"anova|analysis of variance|\bF\s*[=(]",
           "kruskal": r"kruskal", "chi": r"chi|χ", "correlation": r"correlat|pearson|\br\s*=", "pearson": r"pearson|correlat",
           "robust": r"robust|HC[0-3]|heteroskedasticity|heteroscedasticity|huber|white", "HC": r"HC[0-3]",
           "fixed effect": r"fixed[- ]effect|within|absorb|entity effect|\bFE\b", "within": r"within", "FE": r"\bFE\b|fixed", "absorb": r"absorb",
           "fixed": r"fixed[- ]effect|within|absorb", "cluster": r"cluster", "F": r"\bF\s*[=(]"}


def grade(q, a, device="desktop"):
    e = q["expected"]
    for k in ("prose", "full", "tables", "chart_text"):
        if a.get(k):
            a[k] = a[k].replace("\u2019", "'").replace("\u2018", "'")
    text = (a.get("prose") or "") + "\n" + (a.get("tables") or "")
    full = a.get("full") or text
    low = full.lower()
    checks = {}
    if a.get("crash") or a.get("timeout") or not (a.get("prose") or a.get("full") or "").strip():
        why = a.get("crash") or ("no answer in time" if a.get("timeout") else "empty answer")
        return {"pass": False, "checks": {"answered": False}, "why": why}
    found = numbers(text)
    if "nums" in e or "p" in e or "nums_any" in e:
        ok = all(has_num(found, v, t) for v, t in e.get("nums", [])) and all(has_p(text, p) for p in e.get("p", []))
        if "nums_any" in e:
            ok = ok and any(all(has_num(found, v, t) for v, t in alt) for alt in e["nums_any"])
        checks["numbers"] = ok
    if "method" in e:
        checks["method"] = any(re.search(METHODS.get(m, re.escape(m)), full, re.I) for m in e["method"])
    if q["kind"] in ("test", "regression") or (q["kind"] == "trend" and "nums" not in e) or q.get("persona") == "researcher":
        checks["uncertainty"] = bool(UNCERTAIN.search(full))
    if e.get("refuse"):
        checks["refusal"] = bool(REFUSE.search(a.get("prose") or full))
    if e.get("caveat"):
        checks["refusal"] = checks.get("refusal", True) and bool(CAUSE.search(full))
    if "any" in e:
        checks["content"] = any(w.lower() in low for w in e["any"])
    if "all" in e:
        checks["content"] = checks.get("content", True) and all(w.lower() in low for w in e["all"])
    if "none_of" in e:
        checks["content"] = checks.get("content", True) and not any(w.lower() in low for w in e["none_of"])
    words = len((a.get("prose") or "").split())
    limit = 120 if (e.get("short") or q.get("persona") == "professional") else 220
    clear = bool(re.search(r"[A-Za-z]{3,}", a.get("prose") or full)) and not BROKEN.search(full) and (words <= limit or q["kind"] in ("regression",) or not a.get("prose"))
    checks["clarity"] = clear
    if e.get("chart"):
        ct = (a.get("chart_text") or "").lower()
        checks["chart"] = a.get("charts", 0) > 0 and all(c.lower() in ct or c.lower() in low for c in e.get("chart_cols", []))
    if a.get("console_errors"):
        checks["no_page_error"] = False
    if device == "phone" and a.get("wide"):
        checks["layout"] = False                         # on a phone the page must not scroll sideways
    return {"pass": all(checks.values()), "checks": checks, "why": ", ".join(k for k, v in checks.items() if not v)}


def load_runs(paths):
    runs = []
    for p in paths:
        r = json.load(open(p))
        for a in r["answers"]:
            q = BANK.get(a["id"])
            if not q:
                continue
            g = grade(q, a, r.get("device", "desktop"))
            runs.append({"mode": r["mode"], "device": r["device"], "q": q, "a": a, **g})
    return runs


def table(rows, key):
    agg = defaultdict(lambda: [0, 0])
    for r in rows:
        k = key(r)
        agg[k][0] += r["pass"]
        agg[k][1] += 1
    return {k: (v[0], v[1], round(100 * v[0] / v[1], 1)) for k, v in sorted(agg.items())}


def report(runs, out_md=None):
    lines = []
    tot = sum(r["pass"] for r in runs)
    lines.append(f"# Data AI Studio bank scorecard\n\nOverall: **{tot} of {len(runs)} answers pass ({100 * tot / max(1, len(runs)):.1f}%)**\n")
    for title, key in [("By mode and device", lambda r: f"{r['mode']} / {r['device']}"), ("By question kind", lambda r: r["q"]["kind"]),
                       ("By file type", lambda r: r["q"]["type"]), ("By persona", lambda r: r["q"].get("persona") or "-")]:
        lines.append(f"\n## {title}\n\n| | pass | of | % |\n|---|---:|---:|---:|")
        for k, (p, n, pct) in table(runs, key).items():
            lines.append(f"| {k} | {p} | {n} | {pct} |")
    chk = defaultdict(lambda: [0, 0])
    for r in runs:
        for k, v in r["checks"].items():
            chk[k][0] += bool(v)
            chk[k][1] += 1
    lines.append("\n## By check\n\n| check | pass | of | % |\n|---|---:|---:|---:|")
    for k, (p, n) in sorted(chk.items()):
        lines.append(f"| {k} | {p} | {n} | {100 * p / n:.1f} |")
    bad = [r for r in runs if not r["pass"]]
    weight = {"numbers": 5, "answered": 6, "refusal": 4, "chart": 3, "method": 2, "content": 3, "uncertainty": 1, "clarity": 1, "no_page_error": 2}
    bad.sort(key=lambda r: -sum(weight.get(k, 1) for k, v in r["checks"].items() if not v))
    lines.append("\n## 20 worst failures\n")
    for r in bad[:20]:
        e = r["q"]["expected"]
        exp = "; ".join(filter(None, [("numbers " + ", ".join(f"{v:g}" for v, _ in e.get("nums", []))) if e.get("nums") else "", ("p " + ", ".join(f"{p:.3g}" for p in e["p"])) if e.get("p") else "",
                                      ("mentions " + " / ".join(e["any"][:6])) if e.get("any") else "", ("all of " + ", ".join(e["all"])) if e.get("all") else "",
                                      "should decline" if e.get("refuse") else "", "should say correlation is not cause" if e.get("caveat") else "", "a chart" if e.get("chart") else ""]))
        ans = (r["a"].get("prose") or r["a"].get("full") or r["a"].get("crash") or "").replace("\n", " ")[:300]
        lines.append(f"- **{r['q']['id']}** ({r['mode']}/{r['device']}, {r['q']['file']}) *{r['q']['question']}*  \n  expected: {exp}  \n  got: {ans!r}  \n  failed: {r['why']}")
    md = "\n".join(lines) + "\n"
    if out_md:
        Path(out_md).write_text(md)
    return md, tot, len(runs)


def summary(runs):
    tot = sum(r["pass"] for r in runs)
    return {"overall": round(100 * tot / max(1, len(runs)), 1), "passed": tot, "answers": len(runs),
            "by_kind": {k: v[2] for k, v in table(runs, lambda r: r["q"]["kind"]).items()},
            "by_type": {k: v[2] for k, v in table(runs, lambda r: r["q"]["type"]).items()},
            "by_mode": {k: v[2] for k, v in table(runs, lambda r: f"{r['mode']}/{r['device']}").items()},
            "passing_ids": sorted(f"{r['mode']}/{r['device']}/{r['q']['id']}" for r in runs if r["pass"])}


if __name__ == "__main__":
    args = sys.argv[1:]
    if args and args[0] == "--compare":
        a, b = load_runs([args[1]]), load_runs([args[2]])
        A = {r["q"]["id"]: r for r in a}
        B = {r["q"]["id"]: r for r in b}
        for k in sorted(set(A) & set(B)):
            if A[k]["pass"] != B[k]["pass"]:
                print(("FIXED " if B[k]["pass"] else "BROKE ") + k, "|", B[k]["q"]["question"], "|", (B[k]["a"].get("prose") or "")[:150].replace("\n", " "))
        print(f"before {sum(r['pass'] for r in a)}/{len(a)}  after {sum(r['pass'] for r in b)}/{len(b)}")
        sys.exit(0)
    key = None
    if "--floor" in args:                       # fail when the score is under the floor kept in floor.json for this run
        i = args.index("--floor"); key = args[i + 1]; args = args[:i] + args[i + 2:]
    if "--subset" in args:                      # score only the questions of a subset (subsets.json), e.g. a full run read as the fast subset
        i = args.index("--subset"); keep = set(json.load(open(HERE / "subsets.json"))[args[i + 1]]); args = args[:i] + args[i + 2:]
        BANK_KEEP = keep
    else:
        BANK_KEEP = None
    runs = [r for r in load_runs(args) if BANK_KEEP is None or r["q"]["id"] in BANK_KEEP]
    md, tot, n = report(runs, HERE / "results" / "scorecard.md")
    json.dump(summary(runs), open(HERE / "results" / "summary.json", "w"), indent=1)
    print(md)
    floor = json.load(open(HERE / "floor.json")).get(key, 0) if key else 0
    pct = 100 * tot / max(1, n)
    print(f"score {pct:.1f}% (floor {floor}%)")
    sys.exit(0 if n and pct >= floor else 1)
