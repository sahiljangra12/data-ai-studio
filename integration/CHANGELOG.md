# Changelog

## 30 December 2026: research audit (off as published)

**Added**
- The page `#/audit`, entries in menus, requests in the conversation, sandboxes, reports, storage on the device.
- ReplicAudit engine 0.4.1, contract 1.0.0, in `docs/vendor/replicaudit/`.
- `check_audit.mjs`, `browser/test_audit.py`, `browser/compare_versions.py`, the workflow `research-audit.yml`.

**Changed**
- Places to attach in `lab.js`, `canvas.js`, `pages.js`, `history.js` and `chat.js`. They do nothing while the audit is off.
- `tools/stamp_assets.py` also stamps parts that load later. `browser/lib.py`: `STUDIO_AUDIT=1` runs any existing test with the audit on.

**Not changed**
- Home page, look, other routes, AI routing, accounts, Datawise Lab, saved data, the domain and its workflow.
