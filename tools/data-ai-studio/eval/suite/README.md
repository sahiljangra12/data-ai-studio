# Planner and model suite

A repeatable check to run **before shipping a model or planner change**. It asks Data AI Studio
64 real-world table questions, scores the answers against figures worked out in Python, and
compares the result with a saved baseline. The existing question bank (`../bank/`, 529 questions
on 62 public files), the daily grid (`../grid.py`) and the Sahil Lab scorecard
(`docs/model/scorecard.json`) stay as they are; this suite does not replace them.

## Categories

| Category | What it asks |
|---|---|
| Data cleaning | Missing values, duplicates, dollar amounts stored as text, outliers, mixed letter case, sentinel codes |
| Analysis | Aggregations, filters, group comparisons, multi-step figures, a missing column, an ambiguous measure |
| Visualization | Bar, line, histogram, scatter and box plots; axis columns; pie charts that would mislead |
| Statistics | Summary figures, distributions, correlation, regression, a t-test, a confidence interval |

Datasets in `datasets/`: the studio samples `shop_sales.csv` and `countries.csv`, plus three
seeded dirty tables (`clinic_visits.csv`, `messy_orders.csv`, `sensor_readings.csv`). Rebuild
them with `python3 make_datasets.py`.

## Run

From this folder, with Playwright and Chromium installed:

    python3 make_datasets.py
    python3 run.py
    python3 score.py results/latest.json --ci

`run.py` serves `docs/` on port 8770, opens each table with cloud AI off, and writes
`results/latest.json`. Useful flags: `--category statistics`, `--only anal-01,viz-03`,
`--base https://sahiljangra12.github.io/data-ai-studio/`.

`score.py` writes `results/report.md` and `results/summary.json`: pass rate by category,
overall score, latency (median, 90th percentile, slowest) and a failure breakdown. Against
`baseline.json` it lists improvements and regressions.

`--ci` exits non-zero when any question that passed in the baseline now fails, or when a
baseline question is missing from the run. Latency is reported and is not a CI gate.

## Update the baseline

After a change that is meant to ship, and only when the new run is the one you want to keep:

    python3 run.py
    python3 score.py results/latest.json --update-baseline

Commit the new `baseline.json`. Do not refresh the baseline to hide a regression.

## Unit tests

    python3 test_suite.py

These checks cover the question list, gold figures, the grader and the baseline diff. They do
not open a browser.

On GitHub, `.github/workflows/studio-suite.yml` runs the unit tests and the full suite on
changes to the studio, the model tools, or this folder, and fails the job on a regression.
