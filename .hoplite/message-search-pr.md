## Summary
Make the Todo Message field searchable across every Slack channel the requesting user can access, including accessible channels not imported into Avazal. Pasting Slack permalinks remains supported, including bare reply links.

The shared combobox supports keyboard selection, debounced/cached search, bounded pagination and clear loading, empty and retry states. Saved references revalidate provider access and resolve after reload without joining channels or importing history. Existing general chat search retains its local-first behavior.

No database migration or new local index is needed: cross-channel results use Slack's permission-scoped search index. Search is bounded to five 20-result pages in the picker.

## Verification
- Repository format/lint, typecheck, knip and full tests pass.
- Five headless browser tests pass: cross-channel results; inaccessible private channels; saved reference reload; debounce/cache/keyboard/paste; stale results and retry; known-channel local miss; editor focus exit; bare reply permalink saved and reloaded.
- With 250 ms simulated Slack API latency: cold search 879 ms, warm search 222 ms, one cold request and no warm request.
- Independent correctness/security review: no remaining actionable findings.
- Paper: Charlie 2 → Todos · New item dialog (Linear-style) → 00F.4 · Todo message search · states. Updated build notes in the Todo spec.
- Browser uses the hermetic Slack fake; live Slack and native Electron not exercised.

### Light
![Todo Slack message search in light mode](https://dlzlyg5a5kv7c.cloudfront.net/5cd9593bfa81418785296aea821e070634bee44293654b8b874bb31e3a693521.png#w=1440&h=900)

### Dark
![Todo Slack message search in dark mode](https://dlzlyg5a5kv7c.cloudfront.net/cc1e8155c8c74a2db931cd26d5c523a826f72b22d9ff426bbad49089b9d72307.png#w=1440&h=900)
