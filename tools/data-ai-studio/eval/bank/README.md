# Question bank

Real public files asked real questions, with every answer worked out in Python (pandas, scipy, statsmodels,
linearmodels) from the file itself, never by asking the studio. It measures whether Data AI Studio gives correct,
clear, well-explained answers, and it is how fixes are kept or thrown away: a fix stays only if the score goes up and
nothing that passed before now fails.

    python3 build.py all                                   # download the files at their pinned commits, convert the formats, write the answers
    (cd ../../../../docs && python3 -m http.server 8766 &)  # serve the site
    python3 run.py --mode device --device desktop          # ask the studio every question (on the device only)
    python3 run.py --mode device --device phone --subset fast
    python3 score.py results/device_desktop.json           # the scorecard: results/scorecard.md and results/summary.json
    python3 score.py --compare before.json after.json      # which questions a change fixed or broke

## What is in it

- `sources.py`: the ten repositories the files come from, each pinned to a commit, with its licence. They are all
  **test** repositories: Sahil Lab Data AI never trains on them (`tools/sahil-lab-data-ai/real_tables.py` trains only
  on Vega, FiveThirtyEight, datasets.io and Plotly, and `check_split()` there refuses any overlap). Skipped:
  nytimes/covid-19-data (non-commercial licence), mwaskom/seaborn-data (no licence).
- `build.py`: 62 files and 529 questions. Files: 30 CSV tables from Rdatasets, TidyTuesday, Our World in Data and
  palmerpenguins (32 rows to 337,000; clean teaching tables and messy real ones with missing values, codes, dollar
  signs in numbers, three date styles, non-English text, wide and long, cross-section, time series and panels); Excel
  (several sheets, a two-row header, 8,600 rows with blanks), Stata and SPSS (value and variable labels, umlauts,
  survey codes), R data files, Parquet, a semicolon CSV with decimal commas, government PDFs with tables (Indian budget,
  health and census tables), a two-column paper and a scan, a SQLite database and its SQL dump, two map layers
  (GeoJSON), a picture of a table, a photo and an R script. Files converted from a real table say which one.
- `questions/`: one JSON per question: file, question, kind, expected answer, tolerance and source repository.
- Kinds: lookup, summary, rank, trend, test, regression, chart, quality ("is anything wrong?"), next ("what should I
  look at next?"), trap (a column that does not exist, a year outside the data, "does X cause Y?") and persona (the
  same question in Student, Researcher and Professional mode).

## How an answer is scored

Up to six fixed checks, only those that apply (`score.py` explains each): the numbers (within the tolerance; a
p-value below 0.001 may be written "< 0.001"), the method named, how sure it is (a p-value, interval or standard
error for tests, models and trends), declining or flagging when it should, a clear and short answer, and a chart
labelled with the asked-for columns. An answer passes when all of its checks pass. The grader reads only the
answer's text, tables and chart labels, never which version wrote it, so the wording is graded blind.

When one question has two right answers (a clustered standard error with Stata's or linearmodels' small-sample
correction), both are accepted, and `build.py` shows the code for each.

## Modes

`--mode device` cuts the cloud AI off: what a visitor gets with Cloud help off. `--mode cloud` uses the stand-in
service on localhost:8767 (scripted replies, for checking that questions reach the AI with the right brief), or the
real service with `--base https://sahiljangra12.github.io/data-ai-studio/`.

On GitHub (`.github/workflows/studio-bank.yml`) the fast subset runs on every push and the whole bank runs every
Monday against the live site; each fails when the score falls below `floor.json`.
