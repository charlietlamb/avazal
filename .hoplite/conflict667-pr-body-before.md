## Summary
Expose the existing authorized Todo deletion service through a thin DELETE API contract/handler and client adapter. Editable row and detail menus provide a separated **Delete issue…** action with an issue-named confirmation and initial Cancel focus.

Cancel, pending and failure states preserve the issue and comments; provider rejection remains inline and retryable. Confirmed success cancels stale reads, removes only the deleted issue and cached comments, closes matching details/split/viewable panes, and restores next-row or New item focus. Deleting a standalone Todo replaces its pinned item URL with the source list, so a reload cannot reopen a deleted item.

The main migration preserves pinned Todo actions, comments pagination/UI, dropdown shortcuts, lazy-pane loading, the latest toolbar styling and centralized API schemas. The DELETE contract now lives under `packages/schema/src/api/chat/surfaces.ts`; it retains the authorized handler, bodyless 204 success, and existing rejection/not-found mappings.

Background list snapshots capture their cache generation before the provider request. A snapshot that races with deletion, another mutation, invalidation or a newer snapshot is rejected atomically rather than restoring stale rows or persisting an obsolete task snapshot. Accepted persistence holds the same per-file permit through durable load, event calculation and replacement, so a concurrent delete or patch cannot be overwritten. Unrelated Todo files continue while database I/O is pending. Global invalidation coordinates lock creation, drains existing file permits and advances the epoch before accepting new work. Cancellation releases partially acquired permits; accepted durable writes settle before releasing their permit. Provider requests remain outside these locks.

## Release hold
**Keep this PR open and unmerged until the API deployment for this tested branch is verified by production `/healthz/deep`. Auto-merge is disabled.** Production is healthy at `af917ab45` (database and KMS pass), but that revision lacks the DELETE handler/contract. This PR is independent of #652, whose remote-message/provider-search API-first hold remains unchanged. No merge, queue, API deployment, billing-blocked rerun or spending was performed.

## Verification
- Final conflict resolution integrates main at `5faed2b14`. The only overlapping file was the viewables browser spec: all main public-sharing tests and all branch deletion tests/assertions are retained unchanged, with sharing before destructive deletion of their shared fixture. Independent read-only review found no blocking findings and confirmed DELETE API/client/cache/navigation and per-file locking remained intact.
- Formatting/lint, typecheck (32/32 tasks), unused-code checks and full unit tests (32/32 tasks) pass. An initial parallel run hit the unchanged directory-ranking 80 ms budget at 218 ms during stack startup; the same focused test passed unchanged and the complete test rerun passed with task concurrency 1. No timing threshold was changed.
- Cache/service regression suite: 29 tests / 41 assertions pass. Combined with the unchanged ranking tests: 54 tests / 70 assertions pass. Negative controls reproduce the original durable persistence race and the global-lock unrelated-file stall.
- DELETE HTTP integration: 4/4 tests, 17 assertions pass after integration, covering authentication, warmed-cache deletion, private access denial and provider rejection.
- Fresh integrated-head browser acceptance: 23/23 pass across `48-todo-delete.spec.ts` and `73-viewables.spec.ts`. Includes light/dark confirmation, cancel/Escape, rejection, focus, read-only behavior, canvas/Todo viewables, outsider denial, signed-out public sharing/revocation, pinned-pane deletion and standalone deletion/reload.
- Earlier generation-guard broader acceptance passed 25/25 scoped cases. A separate broader run exposed the unchanged main first-frame Todo pane/router bootstrap issue; this checkpoint does not claim that broader suite is fixed. No assertions were weakened.
- Fresh light/dark confirmation screenshots inspected after integration. Live Slack and native Electron were not exercised. `.hoplite/` evidence is not committed.

## Scope
No comments backend or message-search changes. Paper delete-confirmation board remains a documented design gap because the local design connection is unavailable.

