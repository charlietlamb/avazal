## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, 180 ms debounce, bounded pagination, caching, and loading/empty/retry states. Results include authoritative author profiles, channel, time, and snippets. Search and reference caches are isolated by workspace and Slack identity; delayed searches and selection confirmations cannot cross into a newer editor or identity.

Inline editors retain focus and the query during attachment validation, prevent duplicate selections, and keep permission errors and retry available without changing the saved field on rejection. Escape still cancels pending selection.

Saved references revalidate Slack access before selection and before rendering detail or hover previews, including for imported messages. Cached content stays hidden while authorization is fetching, paused/offline, rejected, or unavailable. Document listings recheck credentials before confirmation reuse, await stale source checks, and discard confirmations on definitive revocation without treating transient provider failures as revocation.

New-item drafts keep the same mounted directory provider while list members load or disappear, retaining the typed title, attached message and dialog identity. Parent-directory members retain precedence.

No database migration or new local index is needed: cross-channel search uses Slack's permission-scoped search index. Picker queries are bounded to five 20-result pages. Existing general chat search stays local-first; shared-dropdown and Todo completion/windowing fixes are preserved.

## Verification
- Tested head `45114a35c` contains the committed newer-main integration `06d14b1c7` (main `3938b2b0d`) and the document-prefetch observation fix. Repository format/lint, typecheck (32 tasks), knip and full tests (31 tasks, including 2,564 web tests across 365 files) pass on this committed head; full precommit gates also pass.
- Deterministic draft-preservation regression is red-to-green: unchanged code failed both member-transition unit cases, clearing title/message and changing generated identity; a controlled browser run lost the typed title after delayed members arrived. With the fix, all three unit cases pass. The browser verifies retained title and selected message, identical dialog/input DOM nodes, enabled Create, and successful creation. Parent-directory precedence is covered. Scoped frontend tests pass 17/17.
- Combined document/message picker browser suite: 15/15 pass together on this committed tree, including all eleven message cases and all four document cases.
- Document prefetch measurements start before navigation so an early successful prefetch cannot be missed. All original request-count and latency assertions remain. With 250 ms simulated Slack API latency: document cold/warm 36/30 ms (250 ms files) and 102/54 ms (1,500 ms files), one request each. Message cold/warm search is 1,334/209 ms, one cold request and no warm request.
- Final-head document authorization/confirmation: 37/37 pass (184 assertions across four files). Focused backend search tests pass 25/25 (107 assertions), covering permission isolation, bounded author lookup and credential revocation.
- Browser verification uses hermetic Slack test data. Live Slack and native Electron were not exercised.

## Deployment hold
Keep this PR open and unmerged until the new API is deployed and verified. Auto-merge is disabled. [API deployment attempt](https://github.com/charlietlamb/avazal/actions/runs/45169392957) failed before any steps: "The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings". Production deep health is healthy at `7c20c1257` (database and KMS pass), whose source lacks both the remote-message endpoint and the provider-always search contract. This revision does not satisfy the API-before-client hold. Do not retry while the billing blocker persists.

### Delayed member arrival — light
![Title and selected message survive delayed member arrival in light mode, using test data](https://dlzlyg5a5kv7c.cloudfront.net/2deeb155d85e48299d3ddd77b1cad080f8ee7979dcca46d0a5ef737176b07538.png#w=1440&h=900)

### Delayed member arrival — dark
![Title and selected message survive delayed member arrival in dark mode, using test data](https://dlzlyg5a5kv7c.cloudfront.net/63b0013f984742caa988906323213076171e60006c634af7afa8008804bfbad5.png#w=1440&h=900)

