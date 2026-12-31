# Rollback

| Problem | Do | Effect |
|---|---|---|
| Something in the audit | set `REPLICAUDIT_ENABLED` to `false`, run `tools/stamp_assets.py`, push | the studio as before; saved audits stay in browsers |
| Only running scripts | set `PRIVATE_EXECUTION` to `false` | reading and comparing go on |
| Something in the studio itself | `git revert -m 1 <merge commit>` | state of `90c21c9` for these files |
| ReplicAudit | `git revert -m 1 <merge commit>` there | state of `e198ca0`; the studio keeps its copy of the engine |
| A bad engine copy | restore `docs/vendor/replicaudit/` from the commit before | earlier engine |

- No force-push is needed. No data is migrated, so nothing has to be moved back.
- After a revert the database `studio-audits` stays unused in visitors' browsers until they clear the site's data.
- `docs/CNAME` and `protect-cname.yml` are not part of the change. Check `docs/CNAME` before the push all the same.
