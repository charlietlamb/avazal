## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, 180 ms debounce, bounded pagination, caching, and loading/empty/retry states. Results include authoritative author profiles, channel, time, and snippets. Authorized saved app/persona references retain their author identity and rich message blocks in detail and hover previews. Search and reference caches are isolated by workspace and Slack identity; delayed searches and selection confirmations cannot cross into a newer editor or identity.

Inline editors retain focus and the query during attachment validation, prevent duplicate selections, and keep permission errors and retry available without changing the saved field on rejection. Escape still cancels pending selection.

Saved references revalidate Slack access before selection and before rendering detail or hover previews, including for imported messages. Cached content stays hidden while authorization is fetching, paused/offline, rejected, or unavailable. Document listings recheck credentials before confirmation reuse, await stale source checks, and discard confirmations on definitive revocation without treating transient provider failures as revocation.

New-item drafts keep the same mounted directory provider while list members load or disappear, retaining the typed title, attached message and dialog identity. Parent-directory members retain precedence.

No database migration or new local index is needed: cross-channel search uses Slack's permission-scoped search index. Picker queries are bounded to five 20-result pages. Existing general chat search stays local-first; shared-dropdown and Todo completion/windowing fixes are preserved.

## Verification
- Published head `6cbd48894` integrates current main `18f796d47` without discarding either branch's changes. Both repository gates and final-head picker browser results are recorded below.
- Repository formatting/lint, typecheck (32 tasks), unused-code checks and full unit tests (32 tasks, including 2,647 web tests) pass.
- Focused Slack mapping and chat-sync search tests pass: 30 tests / 120 assertions, including provider-authoritative author metadata and permission isolation.
- Final-head combined document/message picker browser acceptance: 16/16 pass, including delayed-members draft preservation, authorization revocation/offline masking, retry/focus, app-persona rich detail/hover, document app tabs and picker latency. With 250 ms simulated Slack latency, document warm opens were 34/33 ms (250/1500 ms file latency), one request each; message cold/warm search was 831/204 ms with one cold request and no warm request.
- The app/persona preview regression uses pasted permalinks to exercise fresh provider-authorized message details and rich blocks. Fake Slack search intentionally strips bot metadata; search author mapping remains covered by unit tests.
- Browser verification uses hermetic Slack test data. Live Slack and native Electron were not exercised.

## Deployment hold
Keep this PR open and unmerged until the new API is deployed and verified. Auto-merge is disabled. Production deep health remains healthy at `af917ab45` (database and KMS pass), whose source lacks the remote-message endpoint and provider-always search contract. This revision does not satisfy the API-before-client hold. The prior [API deployment attempt](https://github.com/charlietlamb/avazal/actions/runs/45169392957) was blocked before steps by account billing; no deployment or paid rerun was attempted during this integration.
