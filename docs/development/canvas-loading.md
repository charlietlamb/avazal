# Canvas loading

A [first connection](../../packages/documents/src/sync/document-sync-live.ts) imports Slack content, saves a revision, and binds the document to the Slack workspace and file. Reopening a connected canvas reads the saved revision and the current user's draft without invoking the importer or creating a draft. Refreshing remote content is a separate path, not a prerequisite to showing the saved revision.

## Storage and access

- [Markdown revisions](../../packages/documents/src/repositories/content-store.ts) are encrypted objects in the S3-compatible files store, scoped to the organization with associated data `document_content:<key>`. Postgres holds revision pointers, source bindings, one draft with a generation per document and author, and the sync operation journal. File names are sealed in Postgres; revision bodies and stored write plans use encrypted objects. Read through the authenticated API so it can authorize the caller and decrypt; do not serve the bucket publicly.
- A saved body is not proof of Slack access. The [access adapter](../../apps/server/src/adapters/document-sources.ts) authorizes the caller and checks Slack with `files.info`, not a canvas content fetch. [Recent confirmations](../../apps/server/src/adapters/access-confirmations.ts) are keyed by user, workspace, and file and are fresh for five minutes by default (`DOCUMENT_ACCESS_FRESH_SECONDS`). Where a read requests revalidation, a previous confirmation less than seven days old can support background rechecking; on a rate limit or transient provider failure, the same seven-day bound applies to a cached fallback. Reopening a connected canvas still waits on Slack if its confirmation is missing or no longer fresh. Known revocation invalidates access to saved content, history, and names; don't remove the gate to improve open time without replacing its permission-revocation policy.

## Freshness

- Slack `file_change` [refreshes matching bindings](../../apps/server/src/adapters/canvas-changes.ts) with `DocumentSync.refreshSource` before emitting the canvas activity hint for open clients. The hint carries IDs, not content, via the [existing SSE stream](../../apps/server/src/http/hint-stream.ts) backed by [Postgres notifications](../../packages/chat/src/services/chat-hints.ts), so it works across server instances. The [worker](../../apps/server/src/worker/document-worker.ts) waits until the next due binding and repairs missed events. The [due schedule](../../packages/documents/src/sync/sync-repository.ts) is six hours after a successful refresh, backing off up to seven days for unavailable sources. Bindings with an active outbound operation are skipped. Neither remote refresh path belongs on open; the browser poll only reads saved state.
- [Canvas discovery](../../apps/web/src/documents/canvas/canvas-document-query.ts) seeds the saved-document query with its response, keeping it fresh for 15 seconds to avoid an immediate duplicate read. Discovery retries errors, but does not poll after success. The [saved-document query](../../apps/web/src/documents/api/documents-queries.ts) polls every 15 seconds and is also invalidated by canvas activity. The [editor](../../apps/web/src/documents/document/use-document-form.ts) debounces draft saves by 600 ms; local drafts and outbound sync keep their conflict checks and verified writes.

Before the event path, the worker used a 30-second check and a 30-second staleness threshold, so a remote edit could take roughly 30–60 seconds plus provider and browser time. A browser invalidation only rereads Avazal's saved revision; it cannot import a Slack change itself. Replacing the browser poll would require notifying subscribers after every successful import, including worker repairs, not just when a Slack event arrives.

## Validation evidence

The 29 October 2026 before/after live check used the same canvas. These are individual historical samples, not current measurements or percentiles. The [benchmark script](../../.audit/files-sync/canvas-open-benchmark.ts.txt) is tracked; the original raw timing logs are not.

| Operation | Before | After |
| - | -: | -: |
| Open existing canvas | 6,665 ms | 613 ms |
| Read saved document | 1,139 ms | 1,173 ms |
| Reopen | 3,667 ms | 1,209 ms |

That pass reported 13 sync integration and 14 autosave browser scenarios. Its regressions checked that reopening skipped the importer and returned the stored revision and draft, and that the browser reused the initial response and polled only the saved document. Repository lint, type checking, unused-code checks, and unit tests also passed at the time. The current [sync API tests](../../apps/server/tests/documents/document-sync-api.integration.test.ts) cover reopening with the existing draft, subsequent refresh, Slack change hints, refusal after access revocation, conflicts, uncertain acknowledgements, and verified writes. The [worker tests](../../apps/server/tests/documents/document-worker.test.ts) cover refresh and recovery scheduling; the [canvas browser spec](../../apps/web/e2e/specs/47-slack-canvases.spec.ts) covers opening and rendering from cached data, not the historical request-count assertion.
