"""Regression checks for publishing a model. Run with python test_promotion.py."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest import mock
import release
import scorecard

cfg = json.loads(Path(__file__).with_name("config.json").read_text())
model = cfg["models"][0]


def exam(count, correct, real_n=12, real_correct=11):
    return {"summary": {"model": model["base"], "n": count, "accuracy": correct/count, "right_tool": 1,
                        "new_kinds_of_table": 1, "real_tables": real_correct/real_n if real_n else None, "real_tests": real_n,
                        "skills": {"stat": {"n": count, "accuracy": correct/count, "real_n": real_n,
                                            "real_accuracy": real_correct/real_n if real_n else None}}},
            "cases": [dict(id=i, question=f"Question {i}", skill="stat", passed=i < correct) for i in range(count)]}


def entry(base, real_n=12, real_correct=11):
    return scorecard.build(cfg, model, exam(30, 28, real_n, real_correct), base, {}, "candidate", "lab", True)


class Promotion(unittest.TestCase):
    def test_baseline(self):
        self.assertFalse(entry(None)["graduated"])
        self.assertFalse(entry(exam(19, 1))["graduated"])
        self.assertFalse(entry(exam(20, 20))["graduated"])
        self.assertEqual(entry(exam(20, 19))["graduated"], ["stat"])
        unrelated = exam(20, 1)
        unrelated["cases"][0]["question"] = "Different question"
        self.assertFalse(entry(unrelated)["graduated"])

    def test_real_tables(self):
        self.assertEqual(entry(exam(20, 19), 12, 11)["graduated"], ["stat"])     # 92% on real tables
        self.assertFalse(entry(exam(20, 19), 12, 9)["graduated"])               # 75% on real tables: not trusted
        self.assertFalse(entry(exam(20, 19), 6, 6)["graduated"])                # too few real questions to tell
        self.assertFalse(entry(exam(20, 19), 0, 0)["graduated"])                # none at all

    def test_keep_published_skills(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "card.json"
            previous = dict(entry(exam(20, 19)), version="stable")
            scorecard.merge(path, cfg, previous)
            for new in [entry(None), dict(previous, version="unavailable", published=False)]:
                card = scorecard.merge(path, cfg, new)
                self.assertEqual(card["models"][0]["version"], "stable")

    def test_a_person_releases(self):
        self.assertTrue(release.needs_approval(cfg))
        self.assertTrue(release.needs_approval({}))
        with tempfile.TemporaryDirectory() as folder:
            card, results = Path(folder) / "card.json", Path(folder) / "results"
            now = lambda: next(m for m in json.loads(card.read_text())["models"] if m["key"] == model["key"])["version"]
            old = dict(entry(exam(20, 19)), version="v1")
            scorecard.merge(card, cfg, old)
            release.keep_candidate(results, dict(old, version="v2"))
            self.assertEqual(now(), "v1")                                  # a candidate changes nothing by itself
            with self.assertRaises(SystemExit):
                release.act("approve", model["key"], "v9", card, results)      # no such candidate
            release.act("approve", model["key"], "v2", card, results)
            self.assertEqual(now(), "v2")
            for bad in (dict(old, version="v3", graduated=[]), dict(old, version="v4", exam=dict(old["exam"], accuracy=.5))):
                release.keep_candidate(results, bad)
                with self.assertRaises(SystemExit):
                    release.act("approve", model["key"], bad["version"], card, results)      # worse than the released one
                self.assertEqual(now(), "v2")
            release.act("rollback", model["key"], "v1", card, results)
            self.assertEqual(now(), "v1")
            with self.assertRaises(SystemExit):
                release.act("rollback", model["key"], "v3", card, results)     # never released
            release.act("reject", model["key"], "v3", card, results)

    def test_collect_keeps_a_candidate(self):
        import collect
        with tempfile.TemporaryDirectory() as folder:
            out, was = Path(folder) / "run", (collect.CARD, collect.RESULTS, collect.publish)
            (out / "mlc").mkdir(parents=True)
            (out / "mlc" / "mlc-chat-config.json").write_text("{}")
            for name, d in {"run": dict(model=model["key"], version="v5", ok=True), "exam": exam(30, 28), "exam_base": exam(20, 1), "train_log": {}}.items():
                (out / f"{name}.json").write_text(json.dumps(d))
            collect.CARD, collect.RESULTS, collect.publish = Path(folder) / "card.json", Path(folder) / "results", lambda *a: "lab"
            try:
                scorecard.merge(collect.CARD, cfg, dict(entry(exam(20, 1)), version="v4"))
                with mock.patch.dict("os.environ", {"HF_TOKEN": "x"}):
                    collect.process_run(out, cfg, True)
                    self.assertEqual(json.loads(collect.CARD.read_text())["models"][0]["version"], "v4")
                    self.assertEqual(json.loads((collect.RESULTS / "candidates.json").read_text())[0]["version"], "v5")
                    (out / "run.json").write_text(json.dumps(dict(model=model["key"], version="v6", ok=True)))
                    collect.process_run(out, dict(cfg, release=dict(needs_approval=False)), True)
                    self.assertEqual(json.loads(collect.CARD.read_text())["models"][0]["version"], "v6")
            finally:
                collect.CARD, collect.RESULTS, collect.publish = was


if __name__ == "__main__":
    unittest.main()
