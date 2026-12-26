# Datawise Lab: what was added to Data AI Studio

26 December 2026, branch `datawise-lab`. Rollback point: commit `da8c95f` on `main`.

## Files

| File | Change |
|---|---|
| `docs/assets/datawise-core.js` | new. The calculations. Pure functions on top of `stats.js` |
| `docs/assets/datawise.js` | new. The page `#/datawise`, its entry in the navigation, the files it makes |
| `docs/assets/datawise.css` | new. All rules start with `.lab .dw` |
| `docs/data/datawise-v1.json` | new. The shared, versioned list of the 29 lessons, identical to `integration/datawise-v1.json` in Datawise |
| `docs/index.html` | two lines: one style sheet, two scripts |
| `tools/data-ai-studio/check_datawise.mjs`, `fetch_datawise.mjs`, `browser/test_datawise.py` | new tests |
| `tools/data-ai-studio/browser/run.sh` | runs the new tests at the end |
| `README.md` | a paragraph |

No existing script, style, model, provider, route, key, environment variable, sign-in or deployment setting was changed.

## What a learner can do

- **Learn**: method, formulas and conditions first, then a prediction and the calculation.
- **Practice**: prediction, calculation, comparison, and settings to move.
- **Research**: eleven steps in any order, own variables, an explained suggestion of the method, a check with a second method. If a variable changes, only steps 9 to 11 are marked as out of date. Notes stay.
- Every result has five levels: simple words, statistics, mathematics with the numbers filled in, meaning for research, repetition.
- Code in Python, R, Excel, SQL, SPSS and Stata, with the differences between the programs. SPSS and Stata are marked as syntax that was not run.
- Files: report for Word (an HTML document that Word opens), print or PDF, notebook, results as CSV, archive, project, and a result for Datawise.

## Privacy

- A link from Datawise carries only a lesson number and a mode. Both are checked.
- Data are loaded only after a press on "Load the data", from the public Datawise website, and are compared with their SHA-256. A different file is refused.
- Nothing is sent. No AI is used on this page. "Continue in the full studio" opens the same data in the normal studio, and the page says that its own AI settings apply there.
- Notes are kept in this browser under `datawise-lab-v1`.

## Checks

| Check | Result |
|---|---|
| 29 analyses against Python (pandas, SciPy, statsmodels, scikit-learn), all settings at both ends, every pair of variables | 950 of 950 |
| In the browser: 29 lessons from the link to the result and back, research steps, seven files, failures, addresses, six widths, light and dark, axe-core | 94 of 94 |
| The existing test suite | every check that passed on `main` passes. The run on GitHub is red, as on `main` since 24 December, because scikit-learn is not installed there. The two scripts that need it pass on a computer that has it (63 of 63, 78 of 78) |

## Limits

- Works in the Scientific Glass layout, which is the default. In the classic layout the page does not appear.
- Analyses with more than two groups are passed on to the full studio.
- The Word report is an HTML file with the ending `.doc`, not a real `.docx`.
- Safari and Firefox were not tested here.

## Taking it out

Revert the merge, or remove the two lines in `docs/index.html` and run `python3 tools/stamp_assets.py docs/index.html`.

## Compatibility report

| Topic | State |
|---|---|
| Datawise improvements | see `docs/IMPLEMENTATION_REPORT.md` in stats-you-can-see |
| Integration | 29 of 29 lessons, both directions, shared file version 1.0.0 |
| Protected functions | no existing file of the studio changed except two lines in `docs/index.html` |
| Statistics | every lesson agrees with Python within rounding, the bootstrap within its random error |
| Across the two sites | tested on one computer. To be repeated once on the public sites after both merges |
| Privacy | one request for a public file, observed. No AI, no upload |
| Costs | 0 dollars, no new service |
| Remaining limits | see above |
| Ready to release? | Yes as a release candidate. Merge Datawise first, then this branch |
