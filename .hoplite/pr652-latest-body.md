## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, 180 ms debounce, bounded pagination, caching, and loading/empty/retry states. Results include authoritative author profiles, channel, time, and snippets. Search and reference caches are isolated by workspace and Slack identity; delayed searches and selection confirmations cannot cross into a newer editor or identity.

Inline editors retain focus and the query during attachment validation, prevent duplicate selections, and keep permission errors and retry available without changing the saved field on rejection. Escape still cancels pending selection.

Saved references revalidate Slack access before selection and before rendering detail or hover previews, including for imported messages. Cached content stays hidden while authorization is fetching, paused/offline, rejected, or unavailable. Document listings recheck credentials before confirmation reuse, await stale source checks, and discard confirmations on definitive revocation without treating transient provider failures as revocation.

No database migration or new local index is needed: cross-channel search uses Slack's permission-scoped search index. Picker queries are bounded to five 20-result pages. Existing general chat search stays local-first; shared-dropdown and Todo completion/windowing fixes are preserved.

## Verification
- Repository format/lint, typecheck, knip, and full tests pass.
- Ten headless message-picker tests pass: cross-channel search, private-channel exclusion, saved reference/reply reload, keyboard/paste/cache/retry flows, exact debounce timing, out-of-order responses, offline warmed-preview suppression, cached-selection revocation, authors missing from the imported directory, and inline authorization rejection/retry with focus preservation and persistence after reload. The inline regression was confirmed failing before the fix.
- Four document-picker browser tests pass, including new Avazal app tabs while preserving the Todo tab and create draft. Three focused Todo completion/comment browser regressions pass.
- Fourteen focused frontend query/selection tests pass, including delayed identity-A responses followed by identity-B selection of the same reference, for both authorization and rejection. The new identity regressions were confirmed failing before the fix.
- Twenty-two document authorization integration tests (144 assertions) and 15 confirmation tests (40 assertions) pass. Backend author hydration tests cover bounded/deduplicated lookup concurrency and credential revocation.
- With 250 ms simulated Slack API latency: cold search 896 ms, warm search 211 ms, one cold request and no warm request.
- Browser verification uses the hermetic Slack fake. Live Slack and native Electron were not exercised.

## Deployment hold
Keep this PR open and unmerged until the new API is deployed and verified. Auto-merge is disabled. [API deployment attempt](https://github.com/charlietlamb/avazal/actions/runs/45089298567/attempts/2) failed before any steps: "The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings". Production deep health is healthy but still reports the older revision, not this feature. Do not retry while the billing blocker persists.

### Message search — light
![Todo message search in light mode, showing author, channel, time, and snippets across channels](https://dlzlyg5a5kv7c.cloudfront.net/10f9bed3daca4e2481ffe51cedc13d87ec1fc674a5c64652a91f6885f1dc6119.png#w=1440&h=900)

### Message search — dark
![Todo message search in dark mode](https://dlzlyg5a5kv7c.cloudfront.net/96c15df98f3243e08755db2f520d750b9cbe62d2e64b427c9d8dc4a3224a4d6f.png#w=1440&h=900)

### Document tab and preserved Todo draft
[![Document picker and new Avazal app tab flow, preserving the Todo draft and context](https://dlzlyg5a5kv7c.cloudfront.net/cafea0066a8e401bad42b7cbd7f25572e9d60ae2f200408f9317d4ee122afdd0.gif)](https://dlzlyg5a5kv7c.cloudfront.net/3d9c040b3e83488eb7a30d0a5330fb01268abfcd8b454850bbd54e466de72c82.webm)

### Inline attachment rejection — light
![Inline Todo message permission rejection with preserved editor and retry, light mode](https://dlzlyg5a5kv7c.cloudfront.net/673df8fb61ba441bb73caa9ff398a69c4f2dfcfb50f147acbce7d6755c57c90b.png#w=1440&h=900)

### Inline attachment rejection — dark
![Inline Todo message permission rejection with preserved editor and retry, dark mode](https://dlzlyg5a5kv7c.cloudfront.net/27145ce53ec04715a2b504556f13f3faa611da9c36664059bf4ca2ebe99ab5e9.png#w=1440&h=900)

### Inline authorization and retry flow
[![Inline message selection, authorization rejection, retry and persisted reference after reload](https://dlzlyg5a5kv7c.cloudfront.net/239932bdde634de386b6eff8988ea5fceb94a1a2fbc345d784f79b72c66b14b5.gif)](https://dlzlyg5a5kv7c.cloudfront.net/884720ed9949480b8492074fef00a04104707bdb1140422782a08d85be7d57df.webm)

