# Retention

| Data | Kept | Removed |
|---|---|---|
| Audit: files, results, decisions | IndexedDB `studio-audits` in this browser, only while "Save chats and files" is on | by the person; after 7, 30 or 90 days if chosen; the oldest go when there are more than 60 |
| Packages over 200 MB | results only; the files are asked for again after a reload | with the audit |
| Sandbox memory | one stage | when the stage ends |
| Settings `studio-audit-preview`, `studio-audit-days`, `studio-audit-of` | localStorage | with the site's data, or `?audit=off` for the first |
| Downloaded reports | where the person saved them | by the person |

- Deleting a project in the studio also deletes its audits.
- The browser can clear its storage by itself when space is short. A report should be downloaded if it matters.
- Nothing is kept on a server, so there is nothing to ask us to delete.
