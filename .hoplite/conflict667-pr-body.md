## Summary
Expose the existing authorized Todo deletion service through a thin DELETE API contract/handler and client adapter. Editable row and detail menus provide a separated **Delete issue…** action with an issue-named confirmation and initial Cancel focus.

Cancel, pending and failure states preserve the issue and comments; provider rejection remains inline and retryable. Confirmed success cancels stale reads, removes only the deleted issue and cached comments, closes matching details/split/viewable panes, and restores next-row or New item focus. Deleting a standalone Todo replaces its pinned item URL with the source list, so a reload cannot reopen a deleted item.

The main integration preserves pinned Todo actions, comments pagination/UI, dropdown shortcuts, lazy-pane loading, the latest toolbar styling and centralized API schemas. The existing right-click row menu shares the same deletion action; its cleanup-capable trigger ref is composed with the deletion origin so cancellation and post-delete focus still work. Item opening uses the shared pane opener while deletion retains matching-pane closure and standalone-item replacement navigation. The DELETE contract now lives under `packages/schema/src/api/chat/surfaces.ts`; it retains the authorized handler, bodyless 204 success, and existing rejection/not-found mappings.

Background list snapshots capture their cache generation before the provider request. A snapshot that races with deletion, another mutation, invalidation or a newer snapshot is rejected atomically rather than restoring stale rows or persisting an obsolete task snapshot. Accepted persistence holds the same per-file permit through durable load, event calculation and replacement, so a concurrent delete or patch cannot be overwritten. Unrelated Todo files continue while database I/O is pending. Global invalidation coordinates lock creation, drains existing file permits and advances the epoch before accepting new work. Cancellation releases partially acquired permits; accepted durable writes settle before releasing their permit. Provider requests remain outside these locks.

## Release hold
**Keep this PR open and unmerged until its API deployment is verified by production `/healthz/deep`. Auto-merge is disabled.** API deployment and production verification were not performed during this conflict repair. #652 and its separate API-first hold remain untouched. No merge, queue, API deployment, billing-blocked rerun or spending was performed.

## Verification
- Published conflict-resolution head: `3716ed477`, integrating the fetched main checkpoint `44fef6037`. Three conflicts were resolved in the shared Todo menu, selection hook and tab caller. The prior published head remains in history; no rebase or force-push was needed. No later main advance or unpublished sibling work was imported.
- Formatting/lint, typecheck (32/32 tasks), unused-code checks and full unit tests (32/32 tasks) pass on this tree. An uncached typecheck also passed before the checkpoint. No assertions or timing thresholds were weakened.
- Independent read-only review found no blockers in callback-ref cleanup, deletion-origin focus, shared item opening or preserved deletion/pinned navigation.
- Fresh browser acceptance: 15/15 Todo deletion and right-click row-menu cases pass. Includes new light/dark regressions combining right-click, Cancel focus restoration, confirmed deletion and next-row focus; existing cancel/Escape, rejection, empty-list focus, separate detail-pane deletion, editing and read-only guards also pass.
- VIEWABLE_RESULT
- Fresh light/dark confirmation screenshots were inspected. Live Slack, native Electron and production API verification were not exercised. `.hoplite/` evidence is not committed.
- Historical coverage on the previous `9d4b3e7b2` head: DELETE HTTP integration 4/4 (authentication, warmed-cache deletion, private access denial and provider rejection); cache/service regressions 29 tests / 41 assertions. These backend tests were not separately rerun during this frontend conflict repair; the full repository gates pass. A previously observed broader first-frame Todo pane/router issue is not claimed fixed by this PR.

## Scope
No comments backend or message-search changes. Paper delete-confirmation board remains a documented design gap because the local design connection is unavailable.
