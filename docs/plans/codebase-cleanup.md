# November 2026 cleanup follow-ups

The November cleanup is closed. See this file's Git history for the findings, resolutions, and dated verification. These follow-ups were not revalidated as part of the documentation cleanup:

- Before relying on the orphaned-document sweep in an older environment, confirm the worker role has the `s3:ListBucket` grant in `infra/server.sh`. Migrations 0071 and 0072 remain in the normal deployment path. If they are still pending, account for write locks while 0071 builds its indexes and check that the one-time free-mail contact recompute completes after 0072. See the [deploy runbook](../runbooks/deploy-server.md).
- Recheck the reported Gmail rejected-change and chat operation-journal flakes before removing related quarantines. The [quarantine list](../../scripts/e2e/quarantine.txt) is the current executable source.
- Paper follow-ups remain in the [dialog](../design/dialogs-spec.md), [state](../design/states-spec.md), and [Todo sheet](../design/todo-sheet-spec.md) specs. Check boards 88 (section-name failure), 99 (filtered Recent), R08/R09 (workspace-switch and open-link toasts), and R17 (failed link start) before marking the corresponding gaps closed. The old audit also flagged chat timestamp contrast and potential stale fixtures for agent plans, copy controls, crisp menus, message links, emoji autocomplete, reload, desktop titlebar, home tabs and task steps. Check against the board before changing the expectations.
- AI prompt address formatting is intentionally separate until a change can preserve prompt text.
