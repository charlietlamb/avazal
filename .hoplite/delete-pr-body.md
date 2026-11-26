## Summary
- Expose the existing authorized `ChatSurfaces.deleteTask` through a thin DELETE HTTP contract/handler and client adapter; no separate deletion path.
- Add separated Delete issue actions to editable row/detail menus, with issue-named destructive confirmation and initial Cancel focus.
- Preserve issue/comments on cancel, pending, or failure; show provider rejection inline. On confirmed success cancel stale reads, remove only that issue and cached comments, close matching details/split panes, and restore next-row/New item focus.

## Release hold
**Do not merge or release until the API deployment for this tested branch is verified by production `/healthz/deep`.** The currently deployed revision does not contain this endpoint. No billing-blocked deployment was retried. This PR is separate from #652, whose deployment hold remains unchanged.

## Verification
- `bun run fix`, `bun run check`, `bun run typecheck`, `bun run knip`, `bun run test` pass after integrating latest main (#666); web suite 2,532 tests.
- Focused HTTP integration: 4 tests / 17 assertions pass (authentication, private access denial, provider deletion + warmed cache, rejection preservation).
- Focused deletion mutation: 3 tests pass (pending/success, failure preservation, stale-read cancellation).
- 27 headless Todo/status/Delete regressions pass before main integration. Post-integration 26 passed; the remaining case failed only while closing its Playwright trace due to concurrent output-directory cleanup, then passed in an isolated-output rerun.
- Fresh light/dark running-app confirmation and failure captures inspected; evidence shared in the task. No visible desktop Electron or real user deletion.
- API-backed headless regression confirms deletion from both list-row and split-detail menus persists after reload and closes the matching split pane (2/2 pass). The broader API run independently exposed a dormant-dropdown F-shortcut activation defect; tracked separately from Delete.
- Independent read-only review: no actionable findings.

## Scope
No comments backend or search changes. Paper delete-confirmation board remains a documented design gap because the local design connection is unavailable.

