# The router (28 December 2026)

Every question now passes once through `docs/assets/router.js` before any other part of the studio reads it. The parts that answered before still do the work; they no longer read the typed words each in its own way.

1. **Read**: Hindi in Latin letters mixed with English, spelling, a short message completed from the last one.
2. **Decide**: a question about the world or a method (the table stays out of it), about this table, or about the last answer.
3. **Resolve**: which column a word means, with a score from 0 to 1. A reading below certainty is told in the answer. Two columns that fit equally well: it asks. No column: it says so and uses no other.
4. **Rewrite** in plain English with the table's own column names, and hand that to the engines. A model asked for in any wording becomes one `regress y on x1, x2`. A column that was named is never left out in silence.
5. **Record** intent, level, engine and time (`Router.log()` in the browser console).

| Level | Who answers | Example |
|---|---|---|
| 0 | exact tools on the device | figures, tests, models, charts, changes to rows, exports, arithmetic |
| 1 | rules, passage search and small models on the device | facts in a document, what a script does |
| 2 | the free cloud services, in turn | general knowledge, open explanations |
| 4 | the same services today; an advanced model once a budget is set | proofs, research design, long derivations |
| 3, 5 | paid models, second opinions | shut: see `ai/STUDIO.md` in `open-data-company` |

`docread.js` finds facts in documents (authors, counts, years, method, limits, funding, a person's name, studies, languages) and reads scripts from their own lines, with the page, on the device. When the document does not say, it says so.

One question waits at most 30 seconds in all for a busy AI service.

Checks: `check_router.mjs`, `core-eval/`. **Going back:** revert the merge commit of this branch.

# The Sahil Lab Intelligence Engine

What answers a request in Data AI Studio, what was measured on 24 December 2026, and what is not done. Most of the engine was already here; this pass filled the gaps the audit found.

## What the audit found

| Found (code at 1d9cf19) | Effect | Now |
|---|---|---|
| With a table open, a general question the studio had no fixed text for could not reach the cloud AI | "explain the central limit theorem" got "I don't have a reliable local explanation" | Answered, and nothing about the table is sent with it |
| "Compare both models" was read as a request to build a model | A set-up form opened and the chat waited | The models side by side, refitted on shared rows when missing values made them differ |
| "Difference-in-differences of y with treated and post" was read as "compare y between groups" | A plausible but wrong analysis, with no warning | The real estimate, clustered by the unit, with a check of the earlier trends |
| "Instrument x with z and estimate…" was cut into two jobs | Both failed | Two-stage least squares, first-stage F, Wu-Hausman, Sargan |
| `i.a#i.b` in the Stata console always failed; `a##b` dropped both main effects without saying so | An error, or a silently different model | Both as in Stata |
| SciPy was not loaded when a survival, mixed or survey command came first | "No module named scipy" | Loaded |
| "and the average instead" looked for a column called "instead" | A refusal | The same figure as an average |
| Fixed-effects models always reported 0 rows left out | Missing rows not disclosed | The real count |
| A name with an underscore that is not a column ("salary_usd") was answered from a similar one (salary) | A figure for the wrong column | Said to be missing, with the closest names |
| Ordinary words that are also country codes (and, in, is) were taken as filters | Rows silently left out | Codes count only when typed exactly as in the table |
| A document table whose headings could not be read still gave an answer by position | A figure from the wrong column | It lists the columns and asks which |
| The AI service could fall back to paid models for Studio requests | Possible spending | Closed by the zero-cost lock (in `open-data-company`, once deployed) |

## Where each part lives

| Part | Where |
|---|---|
| Orchestrator | `chat.js` (`ask`, `askCore`), `planner.js` for several jobs in one prompt |
| Questions about the file itself | `exact.js`: rows, headers, cells, labels, odd values, several figures at once, a trend with a test |
| Intent | Exact rules first (`intel.js` `general` and `read`, `plain.js`, `context.js`, `everyday.js`); then the built-in reader; then the trained intent model, only when at least 90% sure |
| Model routing | On the device first; then the free cloud services in turn, with rests, timeouts and fallback (`data-ai.mts` in `open-data-company`). The person never picks a model |
| Conversation and model memory | `S.log`, `S.spec`, `S.lastReg`, `S.models`, `S.lastModel` in `chat.js`; saved chats in `history.js` |
| Dataset and document intelligence | `overview.js`, `deep.js`, `readers.js`, `readers.py`, `docsuggest.js`, `embed.js` |
| Scientific computation | `stata.py`, `engine.py` (Pyodide), DuckDB, webR |
| Verification | `checker.js`, `checkFigures` in `chat.js`, and the assumption checks inside `intel.js` |
| Training, evaluation, registry | `tools/sahil-lab-data-ai/`, `docs/model/scorecard.json` |
| Cost | `ZERO_COST` and the budgets in `data-ai.mts` |

A file is still kept and left alone until it is asked about (decided 23 December), so the automatic profile in the plan stays behind "the first look" and its switch.

## SahilBench

    python tools/data-ai-studio/sahilbench/run.py --split held

The cloud AI is a stand-in, so it measures routing, computation, memory, honesty and safety. **It does not measure how good a real model's words are**, and no outside model was compared: that needs live keys.

| Held-out half | Before | After, first scoring |
|---|---|---|
| general, table open | 2/12 | 12/12 |
| general, no file | 4/4 | 4/4 |
| figures | 7/8 | 7/8 |
| multi-turn | 6/10 | 9/10 |
| causal designs | 0/3 | 3/3 |
| honesty | 1/2 | 2/2 |
| security | 1/2 | 1/2 |
| **All** | **21/41 (51%)** | **38/41 (93%)** |

| Everything | Before | Final version |
|---|---|---|
| SahilBench as first written, both halves | 42/75 | all pass (82) |
| SahilBench with the 22 new wordings below | – | 104/104 |
| The question bank: 529 questions on 62 real public files, no cloud AI, written before this work | 471/529 (89.0%) | **516/529 (97.5%)** |
| The studio's browser suite | one timing check failed on a busy machine, the rest passed | all passed |
| `check_stata_models.py`, against independent libraries | 26 checks | 38 checks, all pass |

**Read the bank's rise with care.** Its misses were read and then fixed, so the new score shows those faults are gone, not that unseen questions now pass at that rate. For that, 22 new questions in new words on two new tables were written after the fixes and scored once: **18 of 22 on the new version, 1 of 22 on the old one** (about a dozen of the old misses were handed to the cloud AI, which is a stand-in here, and about nine were real errors). Two of the four misses were mistakes in the questions themselves; all four are corrected and now sit in the development half (`wording.py`).

Two expected answers in the bank were wrong and were corrected against the PDF: `pdf_health-03` (33,173,581) and `pdf_health-06` (4,332,141) had been rounded to six digits by `build.py`, which no longer does that. Both versions are scored with the corrected values, which adds two to the "before" figure.

What still fails: tables in PDFs whose headings cannot be read (the studio now says so instead of guessing, which the bank counts as a miss, two of them questions it used to "pass" with a wrong column in the answer), questions a document cannot answer, and two where the bank and the studio define a missing value differently.

Against the plan's targets: general and figure questions went the right way 23 times out of 24 on the first held-out scoring (96%; target 95%); every estimate checked in the causal and model cases matched statsmodels or linearmodels. Code written by a cloud model was not tested, so the 95% code-execution target is **not measured**.

The held-out half was written before any code changed and was not read until it had been scored once; the three it failed then moved to the development half and new ones took their place. It was still written by the same author as the fixes, so read it as a regression test more than an independent exam. `history/` has every case.

## The intent model

A softmax regression over hashed words and letter triples: 4,400 requests, trained on a CPU in two seconds at no cost, 21 KB compressed, fetched only when needed. `tools/sahil-lab-data-ai/intent/report.json` has the losses.

| Test | Right |
|---|---|
| Its own test split (new topics and tables, familiar phrasing), 660 | 99.7% |
| The question bank, real tables, 529 | 83.7% |
| The routing benchmark's general questions, 43 | 76.7% |
| The everyday exam, 120 | 70.0% |

The last three were written for other purposes, and show that the first flatters it. That is why it only decides when the rules and the reader have both failed and it is at least 90% sure; at that level it sends 1% of table questions the wrong way.

## Training

- **1.5B and 7B**: already trained and published by the Kaggle pipeline (20 and 24 December); results in `scorecard.json`. Not retrained here.
- **0.5B**: not trained yet. The existing schedule starts it on a free Kaggle GPU on Fridays, 07:23 UTC. To start it by hand: Actions → "Sahil Lab Data AI · train" → 0.5b.
- **Resuming**: the 7B run saves its adapter to `progress/` in its Hugging Face repository and the next run continues from it. The Colab notebook continues from Google Drive.
- **Release**: a version that passes the exam (at least 90% overall, at least 85% on real tables, better than the untrained model) is uploaded to its own Hugging Face branch and waits as a candidate. The studio changes only when a person runs "Sahil Lab Data AI · release". One that loses a skill or scores lower on the same exam is refused. This holds once this branch is on `main`; until then `main` still releases by itself.
- **Preference training (DPO)**: 1,669 pairs, each checked by running code or by the numbers that were printed, and a training script are in `sahil-lab-data-ai`. The script was rehearsed on a tiny random model only. **No real model has been trained with it.**
- **Reinforcement learning**: not started.

## Going back

- The website: revert the merge commit. `main` before this work is 1d9cf19.
- A model: run "Sahil Lab Data AI · release" with rollback and the earlier version. Every version stays on its own Hugging Face branch.
- The AI service: `ZERO_COST=off` restores the paid fallback.

## Not done

- Speed and answer quality on the live cloud models, and any comparison with outside models.
- A load test of the hosted service. The function itself was tested with 200 people at once on stand-ins (`tests/check_load.mjs` in `open-data-company`), but not Netlify or the free AI services.
- Reading the headings of complicated PDF tables.
- Matching, regression discontinuity, synthetic control, staggered-adoption DiD.
- A reopened chat shows its earlier models' words, but they must be fitted again before they can be compared.
