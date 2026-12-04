# November 2026 cleanup follow-ups

The November cleanup is closed. See this file's Git history for the findings, resolutions, and dated verification. These follow-ups were not revalidated as part of the documentation cleanup:

- Before relying on the orphaned-document sweep in an older environment, confirm the worker role has the `s3:ListBucket` grant in `infra/server.sh`. Migrations 0071 and 0072 remain in the normal deployment path.
- Recheck the reported Gmail rejected-change and chat operation-journal flakes before removing related quarantines. The [quarantine list](../../scripts/e2e/quarantine.txt) is the current executable source.
- Paper follow-ups remain in the relevant specs' Gaps sections. The old audit also flagged chat timestamp contrast and potential stale fixtures for agent plans, copy controls, crisp menus, message links, emoji autocomplete, reload, desktop titlebar, home tabs and task steps. Check against the board before changing the expectations.
- AI prompt address formatting is intentionally separate until a change can preserve prompt text.
