# Architecture

```mermaid
flowchart LR
  R[ReplicAudit repository] -- build_studio_bundle.py --> V[docs/vendor/replicaudit]
  S[Studio page] -- on first use --> C[audit-core.js]
  V --> J[Judge box: findings, never runs a script]
  C --> J
  C --> P[Box for one Python or Stata stage]
  C --> B[Box for one R stage]
  C --> I[(IndexedDB studio-audits)]
```

## Decisions

- **The engine runs in the browser.** The studio has no server and ReplicAudit's workflows are public, so neither could check private files. In the browser nothing has to be sent.
- **One source of the rules.** The studio loads a built copy, checked by SHA-256. Changes are made in ReplicAudit and built again.
- **A closed door.** With the switch off, `audit.js` returns at once. The other files, the style sheet and the engine load on first use.
- **An audit that fails does not stop the studio.** The studio says that it is not available, and answers go on as before.
- **AI routing is untouched.** The audit uses no model. The conversation passes a sentence to the audit only if it asks for one; 348 questions of the studio's own bank stay with the studio.

## Files

| File | Role |
|---|---|
| `docs/assets/audit.js` | switches, menu entries, which sentences ask for an audit |
| `docs/assets/audit-core.js` | sandboxes, files, stages, storage |
| `docs/assets/audit-ui.js`, `audit.css` | the page, answers in the conversation, downloads |
| `docs/assets/audit-box.html`, `audit-box-r.html`, `audit-worker.js` | the sandboxes |
| `docs/vendor/replicaudit/` | the engine, a build product |
| `lab.js`, `canvas.js`, `pages.js`, `history.js`, `chat.js`, `index.html` | small places to attach, empty while the audit is off |
| `tools/stamp_assets.py` | also writes the version tags of the parts that load later |

## Who says what

The sandbox returns text. Which program ran, and whether it was the original code, is recorded by the page and never taken from the sandbox. The findings are made in a separate box in which no submitted code has run.
