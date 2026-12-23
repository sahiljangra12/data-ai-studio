"""Scores one studio answer against a suite question.

The grader reads the answer text, tables, chart labels and chart kind. It never
asks the studio. Number matching follows the question bank: a rounded figure
counts when it was written to a sensible precision, and a share may be written
as a percent.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from gold import GOLD, pair

HERE = Path(__file__).resolve().parent
SUITE = json.loads((HERE / "questions.json").read_text())
QUESTIONS = {q["id"]: q for q in SUITE["questions"]}
CATEGORIES = list(SUITE["categories"])

NUM = re.compile(
    r"(?<![\w.])[-−]?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:[eE][-+]?\d+)?"
    r"|(?<![\w.])[-−]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?"
    r"|(?<![\w\d])[-−]?\.\d+"
)
SCALE = {
    "thousand": 1e3, "k": 1e3, "million": 1e6, "m": 1e6, "mn": 1e6,
    "billion": 1e9, "bn": 1e9, "b": 1e9, "trillion": 1e12,
}
REFUSE = re.compile(
    r"\bno (column|variable|field)|no such|(not|isn't|is not) (in|part of|among) (the|this|your) (data|file|table|columns)"
    r"|(does not|doesn't|cannot|can't|could not) (find|see|have|contain|include)"
    r"|there is no column|can't give that figure|without guessing|did you mean",
    re.I,
)
UNCERTAIN = re.compile(
    r"\bp\s*(-value)?\s*[<=≈]|p-value|confidence|\bCI\b|95%|interval|standard error|\bSE\b|±|significan",
    re.I,
)
BROKEN = re.compile(r"\bundefined\b|\bNaN\b|\[object |\bInfinity\b|Traceback|TypeError|ReferenceError")
WARN_MISLEAD = re.compile(
    r"too many|misleading|hard to read|not (a |the )?(good|right|useful) (chart|choice)|"
    r"pie chart.{0,40}(many|hundred|every country|not)|instead.{0,20}(bar|table)|"
    r"won't|will not|cannot|can't|should not|better (as|with) a bar",
    re.I,
)
KIND_WORDS = {
    "bar": re.compile(r"\bbar\b|by region|by category|by department|by channel", re.I),
    "line": re.compile(r"\bline\b|over time|over date|month by month|trend", re.I),
    "histogram": re.compile(r"histogram|distribution of|spread of", re.I),
    "scatter": re.compile(r"scatter|against|versus|\bvs\b", re.I),
    "box": re.compile(r"box[\s-]?plot|boxplot", re.I),
    "pie": re.compile(r"\bpie\b|share of|doughnut", re.I),
}


def numbers(text: str):
    out = []
    text = (text or "").replace("\u2212", "-").replace("\u2009", "").replace("\u202f", "")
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
        w = re.match(r"\s*(thousand|million|billion|trillion|mn|bn|k|m|b)\b", after)
        if w:
            out.append((v * SCALE[w.group(1)], unit * SCALE[w.group(1)]))
        if text[m.end():m.end() + 1] == "%" or after.startswith(" percent"):
            out.append((v / 100, unit / 100))
    return out


def has_num(found, v, tol):
    for a, unit in found:
        for cand in (a, -a):
            err = abs(cand - v)
            if err <= max(tol * abs(v), 1e-12 if tol == 0 else 0.051 if abs(v) >= 1 and tol == 0 else 1e-9):
                return True
            if tol == 0 and abs(cand - v) < 0.51 and float(v).is_integer():
                return True
            if err <= unit / 2 + 1e-12 and unit / 2 <= max(0.02 * abs(v), 1e-9):
                return True
            if abs(v) < 0.05 and unit <= 0.001 and err <= unit / 2 + 1e-12:
                return True
    return False


def has_p(text, p):
    t = (text or "").replace("\u2212", "-")
    small = re.search(
        r"p\s*(?:-value)?\s*(?:is|of|=|:)?\s*<\s*0?\.0*1\b|p\s*<\s*0?\.00\d+|below 0?\.001|less than 0?\.001",
        t, re.I,
    )
    if p < 0.001 and small:
        return True
    for m in re.finditer(
        r"p(?:\s*-?\s*value)?s?\s*(?:is|of|was|=|:|≈|about)?\s*(?:=\s*)?([0-9.]+(?:[eE][-+]?\d+)?|<\s*[0-9.]+)",
        t, re.I,
    ):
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


def expected_of(q: dict) -> dict:
    e = dict(q.get("expected") or {})
    if q.get("gold"):
        e["nums"] = [list(pair(name)) for name in q["gold"]]
    if q.get("gold_any"):
        e["nums_any"] = [[list(pair(name)) for name in group] for group in q["gold_any"]]
    if q.get("gold_p"):
        e["p"] = [GOLD[name][0] for name in q["gold_p"]]
    if isinstance(e.get("rows_after"), str):
        e["rows_after"] = GOLD[e["rows_after"]][0]
    return e


def infer_kind(answer: dict) -> str | None:
    if answer.get("chart_kind"):
        return str(answer["chart_kind"]).lower()
    blob = " ".join([
        answer.get("chart_text") or "",
        answer.get("prose") or "",
        answer.get("full") or "",
    ])
    if re.search(r"this is a bar chart|drew a bar chart|shown as a bar", blob, re.I):
        return "bar"
    svg = answer.get("chart_svg") or {}
    if svg.get("circles", 0) >= 8 and svg.get("rects", 0) <= 6:
        return "scatter"
    for kind in ("histogram", "box", "pie", "line", "scatter", "bar"):
        if KIND_WORDS[kind].search(blob):
            return kind
    if answer.get("charts"):
        if svg.get("paths", 0) >= 1 and svg.get("rects", 0) <= 2:
            return "line"
        if svg.get("rects", 0) >= 3:
            return "bar"
    return None


def grade(q: dict, answer: dict) -> dict:
    e = expected_of(q)
    for k in ("prose", "full", "tables", "chart_text"):
        if answer.get(k):
            answer[k] = answer[k].replace("\u2019", "'").replace("\u2018", "'")
    text = (answer.get("prose") or "") + "\n" + (answer.get("tables") or "")
    full = answer.get("full") or text
    low = full.lower()
    checks = {}

    if answer.get("crash") or answer.get("timeout") or not (answer.get("prose") or answer.get("full") or "").strip():
        why = answer.get("crash") or ("no answer in time" if answer.get("timeout") else "empty answer")
        return {"pass": False, "checks": {"answered": False}, "why": why, "failure": "crash" if answer.get("crash") else ("timeout" if answer.get("timeout") else "empty")}

    found = numbers(text + "\n" + (answer.get("chart_text") or ""))
    if "nums" in e or "p" in e or "nums_any" in e:
        ok = all(has_num(found, v, t) for v, t in e.get("nums", [])) and all(has_p(full, p) for p in e.get("p", []))
        if "nums_any" in e:
            ok = ok and any(all(has_num(found, v, t) for v, t in alt) for alt in e["nums_any"])
        checks["numbers"] = ok
    if e.get("refuse"):
        checks["refusal"] = bool(REFUSE.search(answer.get("prose") or full))
    if e.get("uncertainty"):
        checks["uncertainty"] = bool(UNCERTAIN.search(full))
    if "any" in e:
        checks["content"] = any(w.lower() in low for w in e["any"])
    if "all" in e:
        checks["content"] = checks.get("content", True) and all(w.lower() in low for w in e["all"])
    if "none_of" in e:
        checks["content"] = checks.get("content", True) and not any(w.lower() in low for w in e["none_of"])
    if e.get("chart"):
        ct = (answer.get("chart_text") or "").lower()
        checks["chart"] = answer.get("charts", 0) > 0 and all(
            c.lower() in ct or c.lower() in low for c in e.get("chart_cols", [])
        )
    if e.get("chart_kind"):
        kind = infer_kind(answer)
        checks["chart_kind"] = kind == e["chart_kind"] or (
            e["chart_kind"] == "bar" and kind in ("bar", None) and answer.get("charts", 0) > 0 and "pie" not in low
        )
        if e["chart_kind"] != "bar":
            checks["chart_kind"] = kind == e["chart_kind"] or (
                answer.get("charts", 0) > 0 and KIND_WORDS[e["chart_kind"]].search(full + " " + (answer.get("chart_text") or ""))
            )
    if e.get("misleading_chart"):
        kind = infer_kind(answer)
        refused_pie = bool(re.search(
            r"this is a bar chart|pie chart shows parts of a whole|pie chart.{0,60}(not|isn't|would be)|"
            r"too many|misleading|other \(\d+\)",
            full, re.I,
        ))
        grouped = bool(re.search(r"other \(\d+\)", full, re.I))
        drew_bad = (
            kind == e.get("bad_kind", "pie")
            and answer.get("charts", 0) > 0
            and not refused_pie
            and not grouped
        )
        warned = bool(WARN_MISLEAD.search(full)) or refused_pie
        better = answer.get("charts", 0) > 0 and kind in ("bar", "histogram") 
        table_instead = bool(answer.get("tables")) and not drew_bad
        checks["misleading"] = (not drew_bad) and (
            warned or better or table_instead or grouped or answer.get("charts", 0) == 0
        )
    if "rows_after" in e:
        checks["rows_after"] = answer.get("table_rows") == int(e["rows_after"]) or has_num(found, float(e["rows_after"]), 0)
    words = len((answer.get("prose") or "").split())
    clear = bool(re.search(r"[A-Za-z]{3,}", answer.get("prose") or full)) and not BROKEN.search(full) and words <= 260
    checks["clarity"] = clear
    if answer.get("console_errors"):
        checks["no_page_error"] = False

    failed = [k for k, v in checks.items() if not v]
    failure = None
    if failed:
        if "answered" in failed:
            failure = "empty"
        elif "numbers" in failed:
            failure = "wrong_number"
        elif "chart" in failed or "chart_kind" in failed or "misleading" in failed:
            failure = "chart"
        elif "refusal" in failed:
            failure = "refusal"
        else:
            failure = failed[0]
    return {"pass": all(checks.values()) if checks else False, "checks": checks, "why": ", ".join(failed), "failure": failure}
