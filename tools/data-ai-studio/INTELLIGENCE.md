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
| The AI service could fall back to paid models for Studio requests | Possible spending | Closed by the zero-cost lock (in `open-data-company`, once deployed) |

## Where each part lives

| Part | Where |
|---|---|
| Orchestrator | `chat.js` (`ask`, `askCore`), `planner.js` for several jobs in one prompt |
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
| SahilBench, both halves | 42/75 | 82/82 |
| The question bank: 529 questions on 62 real public files, no cloud AI, written before this work | 469/529 (88.7%) | 469/529 (88.7%) |
| The studio's browser suite | one timing check failed on a busy machine, the rest passed | all passed; one workspace step timed out once under load and passed twice when run again |
| `check_stata_models.py`, against independent libraries | 26 checks | 38 checks, all pass |

**The question bank did not move.** This work fixed kinds of request the bank does not contain and broke none that it does. Its 60 remaining misses (charts, summaries, several figures in one question) are the best next target.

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
- **Release**: `collect.py` publishes by itself when a skill passes the exam (at least 90% overall, at least 85% on real tables, better than the untrained model). A version that passes nothing is not published.
- **Preference training (DPO) and reinforcement learning**: not started. There are no verified preference pairs yet.

## Going back

- The website: revert the merge commit. `main` before this work is 1d9cf19.
- A model: put the earlier version's entry back in `docs/model/scorecard.json`; every version stays on its own Hugging Face branch.
- The AI service: `ZERO_COST=off` restores the paid fallback.

## Not done

- Speed and answer quality on the live cloud models, and any comparison with outside models.
- Load and concurrency tests of the hosted service.
- Matching, regression discontinuity, synthetic control, staggered-adoption DiD.
- A reopened chat shows its earlier models' words, but they must be fitted again before they can be compared.
