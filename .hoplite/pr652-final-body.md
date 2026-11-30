## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, 180 ms debounce, bounded pagination, caching, and loading/empty/retry states. Results include authoritative author profiles, channel, time, and snippets. Authorized saved app/persona references retain their author identity and rich message blocks in detail and hover previews. Search and reference caches are isolated by workspace and Slack identity; delayed searches and selection confirmations cannot cross into a newer editor or identity.

Inline editors retain focus and the query during attachment validation, prevent duplicate selections, and keep permission errors and retry available without changing the saved field on rejection. Escape still cancels pending selection.

Saved references revalidate Slack access before selection and before rendering detail or hover previews, including for imported messages. Cached content stays hidden while authorization is fetching, paused/offline, rejected, or unavailable. Document listings recheck credentials before confirmation reuse, revalidate stale sources in the background without blocking listings, and discard confirmations on definitive revocation without treating transient provider failures as revocation.

New-item drafts keep the same mounted directory provider while list members load or disappear, retaining the typed title, attached message and dialog identity. Parent-directory members retain precedence.

No database migration or new local index is needed: cross-channel search uses Slack's permission-scoped search index. Picker queries are bounded to five 20-result pages. Existing general chat search stays local-first; shared-dropdown and Todo completion/windowing fixes are preserved.

## Verification
- Current main (including #999 tab titles) integrated without rewriting published history. Preserves main’s read recovery, channel-only table pills, and sticky group header handoff alongside message search/paste.
- Full pre-commit gates pass: formatting/lint, typecheck, unused-code checks and unit/web/server tests (32 tasks; 2,744 web tests).
- Final merge-head affected-area browser rerun: document app tabs, cross-channel search and search/paste/keyboard selection all pass (3/3).
- Independent scoped integration review: no actionable findings; 67 focused tests pass.
- All 16 headless document/message picker cases pass across the combined run and a fresh-stack two-case retry. Specs cover search across accessible unimported channels, keyboard selection, pasted reply links, stale responses, focus/retry, authorization revocation, offline masking and document app tabs. Fresh light/dark captures show actual search results.
- With simulated 250 ms Slack latency: message search cold 825 ms / warm 216 ms; document warm opens 32 ms. Live Slack and native Electron were not exercised. The combined browser run hit an HTTP 429 during the delayed-members case while its test clock was paused; that case and the remaining app-persona case are verified on a fresh stack without assertion changes.
- Focused final rerun: 33 tests / 127 assertions pass. Credential regression preserves main’s nonblocking stale-source revalidation and checks that definitive denial removes the confirmation and hides subsequent listings; fresh revoked credentials remain fail-closed.

## API deployment
Owner explicitly authorized publication and squash merge on November 30. The former merge hold is lifted for this PR only; no manual deploy or paid rerun is authorized.

The new API must be deployed before message search works in production. The server workflow triggers on relevant main pushes but only runs automatically when `SERVER_DEPLOY_ENABLED=true`; recent automatic runs are skipped. Production deep health currently reports healthy revision `af917ab45`, which lacks the new message-reference endpoint. After squash merge, the [automatic deploy run](https://github.com/charlietlamb/avazal/actions/runs/46441651819) completed as skipped. Deep health still reports the old revision, so the new API is not deployed. An authorized operator must dispatch `gh workflow run deploy-server.yml --ref main` and verify deep health reports the merged revision (or a later revision containing it). No manual deployment or spending was performed.

### Fresh search screenshots
![Light-mode Slack message search](https://api.hoplite.sh/api/attachments/0bc4fd70333c4fafb85751adc5cb4814?w=1440&h=900)
![Dark-mode Slack message search](https://api.hoplite.sh/api/attachments/2da6a8133d0346049e9f79bdd9299594?w=1440&h=900)
