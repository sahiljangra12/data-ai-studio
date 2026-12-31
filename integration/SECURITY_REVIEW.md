# Security review

A review by the author of the change, with tests. **It is not an independent penetration test**, and one should come before untrusted packages are checked at any scale.

| Threat | Control | Tested |
|---|---|---|
| A script reads the studio's storage or page | sandboxed iframe without `allow-same-origin`; the box refuses to work if it has a normal origin | yes, refused |
| A script sends data away | page policy without any allowed address | yes: fetch, XHR, WebSocket and import refused, 0 connections arrived |
| A script never ends | time limit, then the box is removed (5 minutes, up to 30) | yes, stopped at the limit |
| A script forges a finding | findings are made elsewhere; language and class are recorded by the page | yes, a forged message changed nothing |
| A script changes files for a later stage | every stage gets copies; changes are recorded | yes |
| Path escape or an archive bomb | refused paths, limits on files, size and ratio | yes |
| Script in a paper, a file name or a table | text is inserted as text; the report has no scripts | yes |
| A changed engine | SHA-256 against `bundle.json`; major version must be 1 | yes |
| Keys in the page | there are none in the audit's files | yes, by a check of the addresses used |

## What remains

- The sandbox is the browser's. A flaw in the browser would weaken it.
- With "download packages" agreed, the R box may reach `repo.r-wasm.org`. A hostile script could then put data into an address there. The page says so before the person agrees; the switch is off as published.
- A script can use all the memory of the tab, and the browser may close it. Audits are saved after each stage.
- `frame-ancestors` cannot be set on GitHub Pages.
- Workflows added here have read access only and no secrets.

## Found and fixed on the way

- A second language stage without the needed model led to a false discrepancy.
- A refit with another standard error was called a discrepancy; a person now decides.
- R stages changed supplied files before they were recorded.
