## Summary
- Expose the existing authorized `ChatSurfaces.deleteTask` through a thin DELETE HTTP contract/handler and client adapter; no separate deletion path.
- Add separated Delete issue actions to editable row/detail menus, with issue-named destructive confirmation and initial Cancel focus.
- Preserve issue/comments on cancel, pending, or failure; show provider rejection inline. On confirmed success cancel stale reads, remove only that issue and cached comments, close matching details/split panes, and restore next-row/New item focus.
- Preserve main's pinned Todo viewables: retain item actions inside the shared frame and close matching viewable panes after confirmed deletion.

## Release hold
**Do not merge or release until the API deployment for this tested branch is verified by production `/healthz/deep`.** The previously verified production revision lacks this endpoint. No deployment was attempted as part of conflict resolution. This PR is separate from #652, whose deployment hold remains unchanged.

## Verification
- Current main integrated; published PR head and current base remain in the head ancestry. Comments pagination/UI, cold-dropdown shortcuts, pinned viewables and lazy-pane loading remain intact.
- Repository formatting/lint, typecheck, unused-code checks and unit tests pass through the commit hook; web suite: 2,614 tests.
- Focused HTTP integration previously passed: 4 tests / 17 assertions (authentication, private access denial, provider deletion + warmed cache, rejection preservation).
- 18 focused headless regressions pass on the integrated code: API-backed list-row/split-detail deletion persistence and pane closure; light/dark confirmation, cancellation, rejection, focus and read-only behavior; shared-item opening; light/dark Todo viewables and full-width web links; confirmed deletion closing a pinned Todo viewable.
- Pinned Todo URL recognition has focused unit coverage for legacy panes, pinned references, conflicting query parameters and malformed/unrelated paths.
- Fresh seeded light/dark framed-Todo, confirmation and post-deletion captures inspected. No visible desktop Electron or real-user deletion. Fake-provider comments refresh errors in the capture are not evidence of comments verification.
- Independent read-only review of merge resolutions found no actionable defects before the additional pinned-viewable compatibility fixes.

## Scope
No comments backend or search changes. Paper delete-confirmation board remains a documented design gap because the local design connection is unavailable.
