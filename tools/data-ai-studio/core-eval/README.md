# The core evaluation

583 questions in 465 conversations, 22 categories, asked in a real browser. Every expected figure is worked out in `cases.py` and `fresh.py` with pandas, SciPy and statsmodels from files made in `tables.py`.

    (cd docs && python3 -m http.server 8766 &)
    python tools/data-ai-studio/core-eval/run.py --split dev          # may be read while fixing
    python tools/data-ai-studio/core-eval/run.py --split held         # score only
    python tools/data-ai-studio/core-eval/run.py --split fresh        # written after the router, on tables it was not tuned on

- **The cloud AI is a stand-in.** This measures understanding, routing, calculation, memory, documents, honesty, privacy, recovery and speed on this machine. It does not measure a real model's words or its speed.
- **handed**: passed to the cloud AI, where only a real model's words could be judged. Counted apart from right and wrong.
- A question that is read in order to fix something belongs in the development half: list it in `READ` in `fresh.py`, or move it to `dev`, and write a new one.
- `history/` keeps the scorings as they were: before the router, the held-out half scored first, and the fresh questions scored first on the new and the old version.
- `3-merged-*` is the version on the branch, with the misses of 1 and 2 read and fixed. It shows those are fixed; it does not predict new questions. For that, use `2-fresh-first-scoring`: 81.0%, against 54.5% for the old version.
