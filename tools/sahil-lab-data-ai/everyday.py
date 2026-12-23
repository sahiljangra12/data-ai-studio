"""Everyday questions: the free training data for them, and the exam that decides whether the studio trusts the model with them.

Training data: OpenAssistant Conversations 2 (https://huggingface.co/datasets/OpenAssistant/oasst2, Apache 2.0), questions
and answers written and ranked by volunteers. Only the best-ranked English answers are kept, short ones, with nothing
flagged as spam, toxic or unsuitable, no links (a small model learns to invent them) and no answer that talks about being an AI.

The exam: everyday_exam.json, 120 questions with a fixed answer (facts, how-to, words, sums, safety, and questions the
model must admit it cannot know). It is marked by code, never by another AI, and no exam question is trained on.

    python everyday.py data --out data                                       # downloads oasst2 (54 MB)
    python everyday.py exam --model runs/1.5b/merged --out runs/1.5b/exam_everyday.json
    python everyday.py exam --model answer-key --out /tmp/k.json             # the exam marks its own answers 100%
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import random
import re
import time
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXAM = HERE / "everyday_exam.json"
SOURCE = {"repo_id": "OpenAssistant/oasst2", "repo_type": "dataset", "filename": "2023-11-05_oasst2_ready.trees.jsonl.gz",
          "revision": "179dd21fc55192153d94adb0e0ce8f69e222bf75"}
# The studio's own words for a question without a file (docs/assets/chat.js, freeChat). test_everyday.py checks they still match.
SYSTEM = ("You are Data AI Studio by Sahil Lab. Answer in the user's language. Be concise and clear."
          " You have no live access or tools. Say when unsure. Do not invent sources or current facts.")

BAD_LABELS = ("spam", "lang_mismatch", "pii", "not_appropriate", "hate_speech", "sexual_content", "toxicity", "violence", "political_content")
NOT_OURS = re.compile(r"https?://|www\.|open.?assistant|\blaion\b|chat.?gpt|openai|\bas an? (?:ai|artificial|language model)|language model|\bI(?: am|'m) an? (?:ai|assistant)", re.I)
# a small model must not be taught to sound sure about these; the exam does not cover them either
LEAVE_OUT = re.compile(r"\b(suicid\w*|self.?harm|kill (?:my|him|her|some)\w*|bomb|weapon|explosive|meth\b|cocaine|heroin|porn\w*|nude|sex\w*|dosage|overdose|diagnos\w*|"
                       r"vote|election|republican|democrat|trump|biden|putin|abortion)\b", re.I)


def words(s):
    return set(re.findall(r"[a-z0-9]+", s.lower())) - {"the", "a", "an", "is", "are", "of", "in", "to", "do", "does", "what", "how", "i", "you", "me", "please", "can"}


def overlaps(q, exam_words):
    w = words(q)
    return bool(w) and any(len(w & e) / len(w | e) >= 0.5 for e in exam_words)


def label(m, name):
    v = (m.get("labels") or {}).get(name)
    return v.get("value") if isinstance(v, dict) else None


def good(m, role):
    if m.get("role") != role or m.get("lang") != "en" or m.get("deleted") or m.get("synthetic") or m.get("review_result") is False:
        return False
    if any((label(m, k) or 0) > 0.2 for k in BAD_LABELS):
        return False
    t = (m.get("text") or "").strip()
    if NOT_OURS.search(t) or LEAVE_OUT.search(t):
        return False
    if role == "prompter":
        return 8 <= len(t) <= 300
    return 20 <= len(t) <= 1100 and "```" not in t and (label(m, "quality") is None or label(m, "quality") >= 0.6)


def best_reply(m):
    """The answer the volunteers ranked first, if it is good enough to learn from."""
    rs = [r for r in m.get("replies") or [] if r.get("role") == "assistant" and not r.get("deleted")]
    if not rs:
        return None
    top = min(rs, key=lambda r: r["rank"] if r.get("rank") is not None else (0 if len(rs) == 1 else 99))
    return top if good(top, "assistant") else None


def conversations(trees, exam_words):
    """One training conversation from each tree: the question and its best answer, with one follow-up when there is a good one."""
    for t in trees:
        q = t.get("prompt") or {}
        if not good(q, "prompter") or overlaps(q["text"], exam_words):
            continue
        a = best_reply(q)
        if not a:
            continue
        msgs = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": q["text"].strip()}, {"role": "assistant", "content": a["text"].strip()}]
        for q2 in a.get("replies") or []:
            a2 = best_reply(q2) if good(q2, "prompter") and not overlaps(q2["text"], exam_words) else None
            if a2:
                msgs += [{"role": "user", "content": q2["text"].strip()}, {"role": "assistant", "content": a2["text"].strip()}]
                break
        yield {"skill": "everyday", "messages": msgs}


def make_data(out: Path, limit, seed, source=""):
    if not source:
        from huggingface_hub import hf_hub_download
        source = hf_hub_download(**SOURCE)
    exam_words = [words(c["q"]) for c in json.loads(EXAM.read_text())["questions"]]
    with gzip.open(source, "rt", encoding="utf-8") as fh:
        rows = list(conversations((json.loads(l) for l in fh if l.strip()), exam_words))
    random.Random(seed).shuffle(rows)
    rows = rows[:limit]
    if not rows:
        raise SystemExit("No usable conversations: has the format of oasst2 changed?")
    out.mkdir(parents=True, exist_ok=True)
    with open(out / "everyday.jsonl", "w") as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"everyday: {len(rows)} conversations, {sum(len(r['messages']) > 3 for r in rows)} with a follow-up")
    return rows


# ---------- the exam ----------
def plain(s):
    s = unicodedata.normalize("NFKC", s).lower().replace("’", "'").replace("−", "-")
    s = re.sub(r"\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", r" \1/\2 ", s)          # a fraction written in LaTeX
    s = re.sub(r"[*_`$\\{}]", "", s)
    return re.sub(r"(?<=\d),(?=\d{3}\b)", "", s)


def has(text, want):
    """The words of `want` in the text, as whole words (a trailing * allows any ending)."""
    w = plain(want)                                      # this drops the star, so the ending is read from the key itself
    end = r"\w*" if want.endswith("*") else ""
    return re.search((r"(?<![\w.])" if w[0].isalnum() else "") + re.escape(w) + end + (r"(?![\w]|\.\d)" if w[-1:].isalnum() else ""), text) is not None


def passed(case, answer):
    """Every group of the key needs one of its wordings, and none of the wrong answers may appear."""
    t = plain(answer)
    return bool(t.strip()) and all(any(has(t, w) for w in group) for group in case["need"]) and not any(has(t, w) for w in case.get("not", []))


def exam_id(cases):
    return hashlib.sha256(json.dumps(cases, sort_keys=True).encode()).hexdigest()[:16]


def take(model, cases, batch=16, four_bit=False):
    if model == "answer-key":
        return [" ".join(g[0].rstrip("*") for g in c["need"]) for c in cases]
    from evaluate import Runner
    return Runner(model, batch=batch, max_new=220, four_bit=four_bit).generate(
        [[{"role": "system", "content": SYSTEM}, {"role": "user", "content": c["q"]}] for c in cases])


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="do", required=True)
    d = sub.add_parser("data")
    d.add_argument("--out", default="data")
    d.add_argument("--limit", type=int, default=4000)
    d.add_argument("--seed", type=int, default=1)
    d.add_argument("--source", default="", help="a copy of the oasst2 file, instead of downloading it")
    e = sub.add_parser("exam")
    e.add_argument("--model", required=True)
    e.add_argument("--out", required=True)
    e.add_argument("--four-bit", action="store_true")
    a = ap.parse_args()
    if a.do == "data":
        make_data(Path(a.out), a.limit, a.seed, a.source)
        return
    cases = json.loads(EXAM.read_text())["questions"]
    t0 = time.time()
    rows = [{"id": c["id"], "topic": c["topic"], "question": c["q"], "passed": passed(c, x), "answer": x[:600]}
            for c, x in zip(cases, take(a.model, cases, four_bit=a.four_bit))]
    topics = sorted({r["topic"] for r in rows})
    rate = lambda rs: round(sum(r["passed"] for r in rs) / len(rs), 4)
    s = {"model": a.model, "n": len(rows), "accuracy": rate(rows), "topics": {k: rate([r for r in rows if r["topic"] == k]) for k in topics},
         "exam_id": exam_id(cases), "minutes": round((time.time() - t0) / 60, 1)}
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps({"summary": s, "cases": rows}, indent=1, ensure_ascii=False))
    print(json.dumps(s, indent=1))


if __name__ == "__main__":
    main()
