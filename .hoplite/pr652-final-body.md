## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, 180 ms debounce, bounded pagination, caching, and loading/empty/retry states. Results include authoritative author profiles, channel, time, and snippets. Search and reference caches are isolated by workspace and Slack identity; delayed searches and selection confirmations cannot cross into a newer editor or identity.

Inline editors retain focus and the query during attachment validation, prevent duplicate selections, and keep permission errors and retry available without changing the saved field on rejection. Escape still cancels pending selection.

Saved references revalidate Slack access before selection and before rendering detail or hover previews, including for imported messages. Cached content stays hidden while authorization is fetching, paused/offline, rejected, or unavailable. Document listings recheck credentials before confirmation reuse, await stale source checks, and discard confirmations on definitive revocation without treating transient provider failures as revocation.

No database migration or new local index is needed: cross-channel search uses Slack's permission-scoped search index. Picker queries are bounded to five 20-result pages. Existing general chat search stays local-first; shared-dropdown and Todo completion/windowing fixes are preserved.

## Verification
- Current tested head `1b48e81b6` is a committed, conflict-free integration merge of current main `7b0e8de00` into the feature branch, not just a merge-tree check. Repository format/lint, typecheck (32 tasks), knip, and full tests (31 tasks, including 2,554 web tests) pass. All 14 document/message-picker browser tests pass together on the exact committed tree; pre-commit gates also pass.
- Ten headless message-picker tests pass: cross-channel search, private-channel exclusion, saved reference/reply reload, keyboard/paste/cache/retry flows, exact debounce timing, out-of-order responses, offline warmed-preview suppression, cached-selection revocation, authors missing from the imported directory, and inline authorization rejection/retry with focus preservation and persistence after reload. The inline regression was confirmed failing before the fix.
- Four document-picker browser tests pass, including new Avazal app tabs while preserving the Todo tab and create draft. Three focused Todo completion/comment browser regressions pass.
- Fourteen focused frontend query/selection tests pass, including delayed identity-A responses followed by identity-B selection of the same reference, for both authorization and rejection. The new identity regressions were confirmed failing before the fix.
- Thirty-seven document authorization/confirmation tests (184 assertions) pass across four files. Twenty-five focused backend search tests (107 assertions) pass, covering permission isolation, bounded/deduplicated author lookup concurrency and credential revocation.
- With 250 ms simulated Slack API latency: cold search 1,423 ms, warm search 213 ms, one cold request and no warm request.
- Browser verification uses the hermetic Slack fake. Live Slack and native Electron were not exercised.

## Deployment hold
Keep this PR open and unmerged until the new API is deployed and verified. Auto-merge is disabled. [API deployment attempt](https://github.com/charlietlamb/avazal/actions/runs/45169392957) failed before any steps: "The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings". Production deep health is healthy at `7c20c1257` (database and KMS pass), whose source lacks both the remote-message endpoint and the provider-always search contract. This revision does not satisfy the API-before-client hold. Do not retry while the billing blocker persists.

### Current integration — light
![Current-main integration: Todo message search in light mode using test data](https://dlzlyg5a5kv7c.cloudfront.net/3ebcc59f16bc42c0b227422b3c38aaa6ca2fae16caf64487af3922283ae031bd.png#w=1440&h=900)

### Current integration — dark
![Current-main integration: Todo message search in dark mode using test data](https://dlzlyg5a5kv7c.cloudfront.net/ec9abb47501e49528f5eb6c2fb845d600615add3f5f4412b923749ef0c09979b.png#w=1440&h=900)
