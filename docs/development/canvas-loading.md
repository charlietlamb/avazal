# Canvas loading

Opening an already-connected canvas reads Avazal's saved revision. It does not import Slack content before rendering. First connection still imports the source.

## Storage and freshness

- Markdown revisions are encrypted objects in the existing files-sdk object store (S3-compatible). The database holds revision pointers, source bindings, and draft generations.
- Reads go through the authenticated API to authorize and decrypt. Direct public S3 reads would bypass this boundary.
- The document worker checks for stale bindings every 30 seconds; bindings become stale after 30 seconds. Refresh is therefore eventual, roughly 30–60 seconds before provider processing and browser refresh, rather than real-time.
- The editor polls the saved document every 15 seconds. Canvas discovery no longer has a second polling loop. Query results remain fresh for 15 seconds, avoiding an immediate duplicate read after discovery.
- Local drafts and outbound autosync retain their existing conflict checks and verified writes.

## Remaining latency and next step

Reads still perform the existing live Slack access check. This currently fetches canvas content to establish access, so opening is not independent of Slack availability. Removing that gate requires a deliberate permission-revocation policy; caching content alone is not permission to serve it.

The next architectural improvement is to wire Slack file-change events into `DocumentSync.refreshSource`, with deduplication and the periodic worker retained for missed events. At present, browser event invalidation does not itself import remote content. After an import, notifying document subscribers would replace browser polling. Neither change should put a remote refresh back on the opening path.

## Validation — 29 October 2026

Sequential live service measurements against the same Avazal canvas:

| Operation | Before | After |
| --- | ---: | ---: |
| Open existing canvas | 6,665 ms | 613 ms |
| Read saved document | 1,139 ms | 1,173 ms |
| Reopen | 3,667 ms | 1,209 ms |

These are individual samples, not percentile benchmarks. Logs are under `.audit/files-sync/canvas-open-{before,after}.log`.

The integration regression checks that reopening does not invoke the source importer, returns the stored revision and local draft, sees a subsequent background source refresh, and rejects revoked access. Existing sync tests cover conflicts, lost acknowledgements, concurrent edits, recovery, and refresh scheduling.

Validation passed: 13 sync integration scenarios, 14 autosave browser scenarios, and a browser request-count regression proving the initial response is reused while only saved-document polling continues. Repository lint, typecheck, unused-code checks, and the full test command passed.
