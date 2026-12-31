# Costs

| | Today | Assumption |
|---|---|---|
| An audit | $0 | runs on the visitor's device |
| Hosting | $0 | GitHub Pages; the engine adds under 1 MB, loaded on first use |
| Tests | $0 | GitHub Actions is free for public repositories |
| AI | $0 | the audit uses no model |

GitHub Pages has a soft limit of 100 GB of traffic a month. A first audit loads the Python or R program that the studio already offers, which is the large part. Later audits use the browser's cache.

**If checking on a server is ever added** it would cost money for isolated machines, storage, monitoring and support. No price is given here, because none has been measured and no provider has been chosen. A decision needs: median CPU minutes, memory and size of real packages (from the real-paper benchmark), the number of audits a month and the retention period. Nothing was bought, and no paid service was switched on.
