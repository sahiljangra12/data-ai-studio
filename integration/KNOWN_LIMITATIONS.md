# Known limitations

**Science**
- Accuracy on real papers is unknown. All rates come from simulated cases.
- "Reproduced" means that numbers could be calculated again. It says nothing about truth, causality or intent.
- Names in a paper seldom equal names in code. Many findings will need a person.
- The programs are builds for the browser (Python 3.14, R 4.6) with their own package versions. They can differ from the authors' versions, and the report says so.
- Stata commands are run by an interpreter that knows part of Stata. Its results are never called original.
- Text recognition of scans can miss rows and misread signs: it read `***` as `%`, which first cost a row on GitHub's machine. That case is fixed, but only one simulated page has been tried. The note beside each such number says so.
- Tables over several pages, merged headers and dense journal layouts can be read wrongly. Every row is shown for confirmation.

**Running**
- Only packages that the browser builds offer can be used. Code that downloads data, starts other programs or needs compiled extensions stops, and that is reported.
- Memory is limited by the browser, about 2 to 4 GB. Phones manage small packages only.
- An audit runs only while the tab is open. After a reload it continues with the stages that had not finished.

**Not tested**
- Firefox and Safari, real phones, screen readers.
- Packages fetched from the R repository and jsDelivr, which this test machine cannot reach.
- The live site. All checks ran against a local copy with the same page policy.

**Existing before this work, not changed here**
- ReplicAudit: `benchmarks/run.py --docs` overwrites a section of `BENCHMARK_RESULTS.md` that was written by hand.
- The studio's browser suite needs `scikit-learn`, `lifelines` and `linearmodels` and access to PyPI; without them some package checks fail.
