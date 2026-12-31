# Test results

30 December 2026, Chromium on Linux, a local copy of the site with the page policy of the public site. Everything was run on one machine; nothing here was measured on the live site.

## The studio, switched off as published

| Check | `main` (`90c21c9`) | This branch |
|---|---|---|
| The existing browser suite, `run.sh` | 1,786 of 1,791 | 1,785 of 1,791 |
| Screens compared pixel by pixel: 11 screens, three sizes, light and dark | 66 of 66 against itself | 63 and 64 of 66 in two runs |
| Page ready, median of 9 | 369 ms | 373 ms |
| Files, size unpacked | 103, 2.92 MB | 104, 2.93 MB |

- The same five checks fail on both. They install packages from PyPI (openpyxl, lifelines, linearmodels, arch, tabulate), which this machine cannot reach.
- The sixth, "on a very wide screen the room goes to the data", measures while the pane is still moving. Measured directly, six times each, both versions settle at 720 px every time, and `main` too was caught in between once.
- The screens that differ are phone screens in dark mode, in a few pixels of the glass bar at the foot. They were other screens in each run. This is drawing noise, not proof of equality.
- The suite ran on a copy taken shortly before the engine's version number, one comment and the audit's own tests changed. Those changes do not load while the audit is off.

![Home before](images/home-before.jpg)
![Home after](images/home-after.jpg)

## The research audit

| Check | Result |
|---|---|
| `browser/test_audit.py` | 123 of 123 |
| `check_audit.mjs`: engine hashes, contract, switches, addresses, sentences | 59 of 59 |
| Existing suites with the audit on: conversation, planner, project, plain requests, workspace, layout | 21 of 21, 34 of 34, 33 of 33, 22 of 22, 202 of 202, 162 of 162 |

Three checks of `test_audit.py` failed now and then while it was written: they read the page just before it was drawn again. They now wait for the text. The state behind them was right each time.

It covers: a package with Python, R and Stata code; a wrong number that must be found; notebooks; a scan; stop, reload and continue; a script that tries to reach storage, page and network; eleven report formats; five screen sizes; axe.

![Findings](images/audit-findings.jpg)
![In the conversation](images/audit-chat.jpg)

## ReplicAudit

| Check | `main` | This branch |
|---|---|---|
| `pytest` | 255 passed, 8 skipped without R | 336 passed, 4 skipped with R 4.3 (fixest, plm and lmtest could not be installed here) |
| Website and accessibility | not run | 208 of 208 |
| Benchmark, wrongly called reproduced | 0 of 124, twice | 0 of 124, twice |
| Benchmark, true reproduction missed | 0 of 56, twice | 0 of 56, twice |

All benchmark cases are simulated. **Accuracy on real papers has not been measured.**

## Independently checked methods

Linear, logit, probit, Poisson and 2SLS models, against recorded R output (8 data sets, 10 models), pyfixest, linearmodels and SciPy; means, medians, standard deviations, correlation, t test, chi-square and ANOVA against a second calculation. See `tests/test_studio.py` in ReplicAudit.

## Not run

Firefox, Safari, real phones, screen readers, packages from the R repository and jsDelivr, the workflow `research-audit.yml` itself (it first runs on the pull request), a load test.
