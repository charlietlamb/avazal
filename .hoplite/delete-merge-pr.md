## Summary
- Expose the existing authorized `ChatSurfaces.deleteTask` through a thin DELETE HTTP contract/handler and client adapter; no separate deletion path.
- Add separated Delete issue actions to editable row/detail menus, with issue-named destructive confirmation and initial Cancel focus.
- Preserve issue/comments on cancel, pending, or failure; show provider rejection inline. On confirmed success cancel stale reads, remove only that issue and cached comments, close matching details/split panes, and restore next-row/New item focus.

## Release hold
**Do not merge or release until the API deployment for this tested branch is verified by production `/healthz/deep`.** The currently deployed revision does not contain this endpoint. No billing-blocked deployment was retried. This PR is separate from #652, whose deployment hold remains unchanged.

## Verification
- Current main integrated with all eight conflict resolutions reviewed; comments pagination/UI and cold-dropdown shortcut fixes remain in the head ancestry.
- Repository formatting/lint, typecheck, unused-code checks and unit tests pass through the commit hook; web suite: 2,543 tests.
- Focused HTTP integration: 4 tests / 17 assertions pass (authentication, private access denial, provider deletion + warmed cache, rejection preservation).
- 15 focused headless regressions pass after integration: API-backed list-row/split-detail deletion persistence and pane closure, F shortcut, status picker, and light/dark Delete confirmation/cancel/rejection/focus/read-only behavior.
- Fresh API-backed light/dark confirmation captures inspected and shared in the task. No visible desktop Electron or real-user deletion.
- Independent read-only review of the eight merge resolutions: no actionable findings.

## Scope
No comments backend or search changes. Paper delete-confirmation board remains a documented design gap because the local design connection is unavailable.

