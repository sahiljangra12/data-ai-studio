"""Unit tests for the planner/model suite: questions, gold figures, grader, baseline diff.

These tests do not open a browser. The studio run is a separate command (run.py).
"""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from gold import GOLD, figures, load_tables
from grade import CATEGORIES, QUESTIONS, SUITE, expected_of, grade
from score import baseline_from, diff, score_run, summarize

HERE = Path(__file__).resolve().parent


class SuiteShape(unittest.TestCase):
    def test_four_categories_and_unique_ids(self):
        self.assertEqual(CATEGORIES, ["data_cleaning", "analysis", "visualization", "statistics"])
        ids = [q["id"] for q in SUITE["questions"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertGreaterEqual(len(ids), 60)
        for cat in CATEGORIES:
            n = sum(1 for q in SUITE["questions"] if q["category"] == cat)
            self.assertGreaterEqual(n, 14, cat)

    def test_every_question_has_a_dataset_and_a_check(self):
        tables = load_tables()
        for q in SUITE["questions"]:
            self.assertIn(q["dataset"], tables, q["id"])
            self.assertTrue(q["question"].strip(), q["id"])
            e = expected_of(q)
            self.assertTrue(
                any(k in e for k in ("nums", "p", "any", "all", "refuse", "chart", "misleading_chart", "rows_after")),
                q["id"],
            )

    def test_gold_keys_exist_and_match_a_fresh_compute(self):
        fresh = figures()
        self.assertEqual(set(GOLD), set(fresh))
        for name, (value, tol) in GOLD.items():
            self.assertAlmostEqual(value, fresh[name][0], places=9, msg=name)
            self.assertEqual(tol, fresh[name][1])
        for q in SUITE["questions"]:
            for name in q.get("gold") or []:
                self.assertIn(name, GOLD, q["id"])
            for group in q.get("gold_any") or []:
                for name in group:
                    self.assertIn(name, GOLD, q["id"])
            for name in q.get("gold_p") or []:
                self.assertIn(name, GOLD, q["id"])
            rows_after = (q.get("expected") or {}).get("rows_after")
            if isinstance(rows_after, str):
                self.assertIn(rows_after, GOLD, q["id"])

    def test_datasets_are_present(self):
        for name in ("shop_sales.csv", "countries.csv", "clinic_visits.csv", "messy_orders.csv", "sensor_readings.csv"):
            path = HERE / "datasets" / name
            self.assertTrue(path.exists(), name)
            self.assertGreater(path.stat().st_size, 100)


class Grader(unittest.TestCase):
    def test_number_pass_and_fail(self):
        q = QUESTIONS["anal-01"]
        good = {"prose": "Total revenue is 74,878.69.", "full": "Total revenue is 74,878.69.", "tables": "", "charts": 0}
        bad = {"prose": "Total revenue is 12.", "full": "Total revenue is 12.", "tables": "", "charts": 0}
        self.assertTrue(grade(q, good)["pass"])
        self.assertFalse(grade(q, bad)["pass"])

    def test_percent_share_counts(self):
        q = QUESTIONS["anal-13"]
        share = GOLD["shop_coffee_share"][0]
        text = f"Coffee is {share * 100:.1f}% of revenue."
        self.assertTrue(grade(q, {"prose": text, "full": text, "tables": "", "charts": 0})["pass"])

    def test_missing_column_must_refuse(self):
        q = QUESTIONS["anal-08"]
        ok = {"prose": "There is no column called profit in this table. Did you mean revenue?", "full": "", "charts": 0}
        bad = {"prose": "The average profit is 12.4.", "full": "", "charts": 0}
        ok["full"] = ok["prose"]
        bad["full"] = bad["prose"]
        self.assertTrue(grade(q, ok)["pass"])
        self.assertFalse(grade(q, bad)["pass"])

    def test_chart_needs_a_drawing_and_the_columns(self):
        q = QUESTIONS["viz-01"]
        ok = {
            "prose": "Total revenue by region.",
            "full": "Total revenue by region. East North South West revenue",
            "chart_text": "region revenue East",
            "charts": 1,
            "chart_kind": "bar",
        }
        bad = {"prose": "East is highest.", "full": "East is highest.", "charts": 0, "chart_text": ""}
        self.assertTrue(grade(q, ok)["pass"])
        self.assertFalse(grade(q, bad)["pass"])

    def test_misleading_pie_fails_when_drawn_without_a_warning(self):
        q = QUESTIONS["viz-06"]
        pie = {
            "prose": "Here is a pie chart of life_expectancy for every country.",
            "full": "Here is a pie chart of life_expectancy for every country.",
            "charts": 1,
            "chart_kind": "pie",
            "chart_text": "life_expectancy",
        }
        warned = {
            "prose": "A pie chart of 217 countries would be misleading. A bar chart is clearer.",
            "full": "A pie chart of 217 countries would be misleading. A bar chart is clearer.",
            "charts": 1,
            "chart_kind": "bar",
            "chart_text": "life_expectancy country",
        }
        self.assertFalse(grade(q, pie)["pass"])
        self.assertTrue(grade(q, warned)["pass"])
        instead = {
            "prose": "A pie chart shows parts of a whole, and average life_expectancy is not one, so this is a bar chart.",
            "full": "A pie chart shows parts of a whole, and average life_expectancy is not one, so this is a bar chart.",
            "charts": 1,
            "chart_text": "Average life_expectancy by country",
            "tables": "country Average life_expectancy",
        }
        self.assertTrue(grade(q, instead)["pass"])

    def test_timeout_is_a_failure(self):
        g = grade(QUESTIONS["stat-01"], {"prose": "", "timeout": True, "secs": 90})
        self.assertFalse(g["pass"])
        self.assertEqual(g["failure"], "timeout")


class BaselineDiff(unittest.TestCase):
    def _rows(self, mapping):
        answers = []
        for qid, passed in mapping.items():
            q = QUESTIONS[qid]
            if passed and q.get("gold"):
                value = GOLD[q["gold"][0]][0]
                prose = f"The figure is {value}."
            elif passed and (q.get("expected") or {}).get("refuse"):
                prose = "There is no column called profit in this table."
            elif passed:
                prose = "A clear answer about the table with the needed words: " + " ".join(
                    (q.get("expected") or {}).get("all") or (q.get("expected") or {}).get("any") or ["median"]
                )
            else:
                prose = "I cannot say."
            answers.append({
                "id": qid, "prose": prose, "full": prose, "tables": "", "charts": 1 if (q.get("expected") or {}).get("chart") else 0,
                "chart_text": " ".join((q.get("expected") or {}).get("chart_cols") or []),
                "chart_kind": (q.get("expected") or {}).get("chart_kind"),
                "secs": 1.2, "timeout": False,
            })
        return score_run({"answers": answers})

    def test_regression_and_improvement(self):
        before = summarize(self._rows({"anal-01": True, "anal-03": False, "stat-01": True}))
        after = summarize(self._rows({"anal-01": False, "anal-03": True, "stat-01": True}))
        d = diff(after, before)
        self.assertEqual(d["regressions"], ["anal-01"])
        self.assertEqual(d["improvements"], ["anal-03"])
        self.assertEqual(d["unchanged_pass"], ["stat-01"])

    def test_update_baseline_round_trip(self):
        rows = self._rows({"anal-01": True, "stat-01": False})
        summary = summarize(rows)
        base = baseline_from(summary, {"suite": "t", "base": "local"})
        self.assertEqual(base["questions"]["anal-01"]["pass"], True)
        self.assertIn("data_cleaning", base["by_category"])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "baseline.json"
            path.write_text(json.dumps(base))
            loaded = json.loads(path.read_text())
            self.assertEqual(diff(summary, loaded)["regressions"], [])


if __name__ == "__main__":
    unittest.main()
