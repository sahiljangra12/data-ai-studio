# Research audit: ReplicAudit inside Data AI Studio

30 December 2026, branch `replicaudit-integration`. Starting point: `90c21c9` here, `e198ca0` in ReplicAudit.

A person can check a paper, a replication package or a result of the studio without sending a file anywhere. ReplicAudit's engine runs in the visitor's own browser. **It is switched off as published**, and the studio is then as it was.

**Readiness: private research alpha. Not commercially ready.** No accuracy on real papers has been measured.

Try it: open the studio with `?audit=preview`. End it with `?audit=off`. The choice counts for that browser only.

## Status of every feature

| Feature | Status |
|---|---|
| Shared, versioned contract; the studio works without the engine | Implemented and tested |
| Page "Research audit", entries in the project, result and export menus | Implemented and tested |
| Requests in ordinary words in the conversation | Implemented and tested |
| Progress, cancel, retry of a stage, resume after a reload | Implemented and tested |
| Reading PDF, Word, LaTeX, HTML, CSV and Markdown tables; a person confirms what is uncertain | Implemented, validation pending (real papers) |
| Text recognition for scans | Partially implemented: it can miss rows, depending on the font |
| Capability list: recognised, read, metadata, understood, native, translated, verified | Implemented and tested |
| Matching a number to a model, rounding rules, 11 statuses | Implemented and tested on simulated cases, validation pending on real papers |
| Running Python scripts and notebooks in a sandbox | Implemented and tested |
| Running R scripts in a sandbox | Implemented and tested with base R; downloaded R packages: validation pending |
| Running Stata commands by a Stata-compatible interpreter | Partially implemented: the commands the studio knows. Never called "original" |
| Stata, SAS or SPSS itself | Blocked by an external dependency (a licence and a bridge on the person's computer) |
| MATLAB, Julia, SAS and SPSS code | Not implemented: listed as not run |
| Independent refit with two calculations | Implemented and tested (12 methods) |
| Diagnostics, fixed robustness list, table of standard-error estimators | Implemented and tested |
| Mixed, survival, time-series and dynamic panel refits, survey weights | Unsupported |
| Checks of the paper's own numbers | Implemented and tested |
| Evidence trail, hashes, findings marked out of date after a change | Implemented and tested |
| Reports: PDF, Word, LaTeX, HTML, CSV, Excel, JSON, PNG, SVG, JPG, ZIP | Implemented and tested |
| Way to the public registry with a disclosure | Implemented and tested: opens the other website, sends nothing |
| Checking on a private server | Not implemented, needs paid infrastructure |
| AI reconstruction in private mode | Not implemented |
| Accounts, teams, roles, quotas, admin cost view, billing | Not implemented, not even in test mode |
| Benchmark on 50 or more real packages | Not implemented: rules and scorer exist, 0 packages |
| Firefox, Safari, real phones, screen readers | Not tested |

## Documents

| Asked for | Where |
|---|---|
| INTEGRATION_ARCHITECTURE | [here](INTEGRATION_ARCHITECTURE.md) |
| SCIENTIFIC_METHODOLOGY | [ReplicAudit](https://github.com/sahiljangra12/replicaudit/blob/main/docs/SCIENTIFIC_METHODOLOGY.md) |
| SUPPORTED_METHODS | [ReplicAudit](https://github.com/sahiljangra12/replicaudit/blob/main/docs/SUPPORTED_METHODS.md), refit methods in the [contract](https://github.com/sahiljangra12/replicaudit/blob/main/docs/STUDIO_CONTRACT.md) |
| SCIENTIFIC_VALIDATION | [ReplicAudit, STATISTICAL_VALIDATION](https://github.com/sahiljangra12/replicaudit/blob/main/docs/STATISTICAL_VALIDATION.md) |
| BENCHMARK_RESULTS | [ReplicAudit](https://github.com/sahiljangra12/replicaudit/blob/main/docs/BENCHMARK_RESULTS.md) |
| API_CONTRACT | [ReplicAudit, STUDIO_CONTRACT](https://github.com/sahiljangra12/replicaudit/blob/main/docs/STUDIO_CONTRACT.md) |
| KNOWN_LIMITATIONS | [here](KNOWN_LIMITATIONS.md) |
| PRIVACY_ARCHITECTURE, DATA_RETENTION | [here](PRIVACY_ARCHITECTURE.md), [here](DATA_RETENTION.md) |
| SECURITY_REVIEW | [here](SECURITY_REVIEW.md) |
| COMMERCIAL_READINESS, COST_ANALYSIS | [here](COMMERCIAL_READINESS.md), [here](COST_ANALYSIS.md) |
| TEST_RESULTS | [here](TEST_RESULTS.md) |
| DEPLOYMENT_GUIDE, ROLLBACK_GUIDE | [here](DEPLOYMENT_GUIDE.md), [here](ROLLBACK_GUIDE.md) |
| CHANGELOG | [here](CHANGELOG.md) |

The scientific documents have one home, beside the code they describe, so that two versions cannot drift apart.
