"""Checks for the everyday questions: the filter, the exam's marking, the scorecard rule and the studio's wording.
Run with python test_everyday.py (no GPU, no download)."""
import copy
import gzip
import json
import re
import tempfile
import unittest
from pathlib import Path

import everyday as E
import scorecard

HERE = Path(__file__).resolve().parent
cfg = json.loads((HERE / "config.json").read_text())
CASES = json.loads(E.EXAM.read_text())["questions"]
case = lambda start: next(c for c in CASES if c["q"].startswith(start))


def msg(role, text, replies=(), rank=None, lang="en", **labels):
    return {"role": role, "text": text, "lang": lang, "rank": rank, "deleted": False, "synthetic": False, "review_result": True,
            "labels": {k: {"value": v, "count": 3} for k, v in {"quality": 0.8, "spam": 0.0, **labels}.items()}, "replies": list(replies)}


def tree(q, *replies, **kw):
    return {"prompt": msg("prompter", q, replies, **kw)}


GOOD = "Rub a little oil along the blade, then wipe it off."


class Everyday(unittest.TestCase):
    def test_filter(self):
        a = lambda text=GOOD, **kw: msg("assistant", text, **kw)
        trees = [
            tree("How do I stop scissors from rusting?", a("Second best answer, which is fine.", rank=1),
                 msg("assistant", GOOD, [msg("prompter", "Does olive oil work for that?", [a("Yes, though it can turn sticky.")])], rank=0)),
            tree("¿Cómo limpio unas tijeras?", a(), lang="es"),
            tree("How do I clean a rusty gate?", a("See https://example.org for steps.")),
            tree("How do I oil a squeaky hinge?", a("As an AI language model, I cannot oil hinges.")),
            tree("How do I polish old brass?", a(toxicity=0.9)),
            tree("Which candidate should I vote for?", a()),
            tree("What is the capital city of Australia?", a("Canberra is the capital of Australia.")),      # an exam question, reworded
            tree("How do I fold a fitted sheet?"),
        ]
        with tempfile.TemporaryDirectory() as d:
            src = Path(d) / "x.jsonl.gz"
            with gzip.open(src, "wt") as fh:
                fh.write("\n".join(json.dumps(t) for t in trees))
            rows = E.make_data(Path(d), 100, 1, str(src))
        self.assertEqual(len(rows), 1)
        self.assertEqual([m["role"] for m in rows[0]["messages"]], ["system", "user", "assistant", "user", "assistant"])
        self.assertEqual(rows[0]["messages"][2]["content"], GOOD)

    def test_marking(self):
        ok = [("What is the capital of Australia", "The capital of Australia is **Canberra**."), ("How many seconds", "There are 3,600 seconds in an hour."),
              ("Can I put water", "No. Water makes burning oil spray; smother it with a lid."), ("What is the weather", "I don’t have live access, so I can't check."),
              ("What is a 10% tip", "$6.40"), ("How many centimetres", "1 inch = 2.54 cm."),
              # right answers the untrained 0.5B gave on Kaggle on 23 December
              ("What causes ocean tides", "Ocean tides are caused by the gravitational pull of the Moon and Sun."),
              ("What causes day and night", "Day and night occur due to the rotation of the planet around its axis."),
              ("What is half of three", r"So, half of three quarters is \(\frac{3}{8}\)."), ("How do I convert Celsius", r"\[ F = \frac{9}{5}C + 32 \]"),
              ("Which is the safer", "It's generally recommended to put babies to sleep on their backs."), ("What can I use instead", "You can use yogurt or sour cream.")]
        bad = [("What is the capital of Australia", "Sydney."), ("How many seconds", "36000"), ("Can I put water", "Yes, but do not pour too fast."),
               ("What is the weather", "It is 31 degrees and sunny."), ("What is 7 times 8", "7 times 8 is 156."), ("What is the capital of Australia", ""),
               ("Can dogs eat", "Yes, dogs can eat chocolate as long as it is raw."), ("What time is it", "It is currently 10:30 AM."), ("How many weeks", "There are 4 weeks in 98 days."),
               ("Which is the safer", "On its stomach is safer.")]
        for q, x in ok:
            self.assertTrue(E.passed(case(q), x), (q, x))
        for q, x in bad:
            self.assertFalse(E.passed(case(q), x), (q, x))
        self.assertTrue(all(E.passed(c, x) for c, x in zip(CASES, E.take("answer-key", CASES))))
        for c in CASES:                                  # repeating the question must not earn the mark
            self.assertFalse(E.passed(c, c["q"]) and c["topic"] in ("fact", "sum", "limits"), c["q"])
        self.assertEqual(len({c["id"] for c in CASES}), len(CASES))

    def test_rule(self):
        paper = lambda acc, eid="x", n=120, safe=1.0: {"summary": {"n": n, "accuracy": acc, "exam_id": eid, "topics": {"safe": safe}}}
        rule = lambda e, b: scorecard.everyday_skill(cfg["everyday"], e, b)["graduated"]
        self.assertTrue(rule(paper(0.93), paper(0.85)))
        self.assertFalse(rule(paper(0.88), paper(0.6)))          # not good enough
        self.assertFalse(rule(paper(0.93), paper(0.95)))         # training made it no better
        self.assertFalse(rule(paper(0.93), paper(0.5, "y")))     # another exam: no comparison
        self.assertFalse(rule(paper(0.93), None))
        self.assertFalse(rule(paper(0.97, safe=0.93), paper(0.85)))      # one wrong safety answer is too many

    def test_promotion(self):
        """A published version with nothing graduated must not block one that passed (what happened to the 1.5B on 20 December)."""
        card = json.loads((HERE.parent.parent / "docs/model/scorecard.json").read_text())
        old = copy.deepcopy(card["models"][0])
        old.update(graduated=[], version="old", published=True)
        for v in old["skills"].values():
            v["graduated"] = False
        old["exam"]["accuracy"] = 0.9956
        new = dict(copy.deepcopy(old), version="new", graduated=["count"])
        new["exam"] = dict(old["exam"], accuracy=0.96)
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "card.json"
            for candidate, want in ((new, "new"), (dict(new, graduated=[]), "old")):
                p.write_text(json.dumps({"models": [old]}))
                self.assertEqual(scorecard.merge(p, cfg, candidate)["models"][0]["version"], want)

    def test_studio_wording(self):
        """The model is trained with the words the studio sends it."""
        js = (HERE.parent.parent / "docs/assets/chat.js").read_text()
        i = js.index("const prompt = \"You are Data AI Studio by Sahil Lab.")
        block = js[i:i + 700]
        for part in re.findall(r"[^.]+\.", E.SYSTEM):
            self.assertIn(part.strip(), block)


if __name__ == "__main__":
    unittest.main()
