# Deployment

Merging publishes the studio, because GitHub Pages serves `docs/` on `main`. The audit stays off.

1. **ReplicAudit first.** Merge its `studio-integration` branch. The public website stays the same.
2. **Check the engine copy:** in `replicaudit`, `python tools/build_studio_bundle.py --check ../data-ai-studio/docs/vendor/replicaudit`.
3. **Studio.** Merge `replicaudit-integration` when the checks are green. `docs/CNAME` is not touched.
4. **Look at the live site** with and without `?audit=preview`: home page, one question, one small package in Python and one in R, a PDF report.
5. **Later, and separately:** set `REPLICAUDIT_ENABLED` (and `PRIVATE_EXECUTION`) to `true` in `docs/assets/audit.js` and run `python3 tools/stamp_assets.py docs/index.html`. See the stages in [COMMERCIAL_READINESS](COMMERCIAL_READINESS.md).

**Locally:** R's sandbox needs the header `Access-Control-Allow-Origin: *`, which GitHub Pages sends and `python -m http.server` does not. `tools/data-ai-studio/browser/test_audit.py` contains a small server that does.

**A new engine:** build the bundle, run `check_audit.mjs` and `test_audit.py`, open a pull request. The weekly check says when the copy is behind.
