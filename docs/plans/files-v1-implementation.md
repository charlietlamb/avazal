# Files and two way document sync implementation plan

Review page: https://chatgpt.com/space/page_7343bc1fd51c8191b16c591651be7456

Build a Files app and one shared Markdown editor, also used by Slack canvases. Store document content as encrypted files, keep coordination in Postgres, and add providers through a small adapter contract. Start with selected Slack canvases; add Linear later without changing the document core.

Native documents save to Avazal. Connected documents automatically receive source updates; edits in Avazal save as private drafts until the user publishes them back. This is two-way sync with explicit publishing, not real-time collaborative editing across products.

# Product scope and design

Follow the [approved Paper page](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-M-0). Files retains the existing slash breadcrumbs, file tree and document tabs. The compact Read/Edit/Markdown switch defaults to inline formatted editing, as requested on October 29. Opening the editor alone never saves or reformats the source. Unsupported Markdown remains available in the source editor. Slack retains its channel header and channel tabs. **Omit the bookmark and status rows in canvas views**; place controls beside the document title and status in its metadata. Preserve bookmarks elsewhere in chat.

Ship folders, native Markdown documents, selected canvas connections, reading, rich/source editing, revision history, explicit publishing and conflict recovery. Both entrypoints resolve the same document ID and component. A local folder move changes organisation in Files, not the remote channel or provider ownership. Native files can be archived. Connected documents cannot be archived in v1; their lifecycle remains managed by the source until an explicit disconnect flow exists.

Defer brain/memory features, workspace-wide crawling, multi-provider mirroring, real-time co-editing and remote deletion. Connecting a canvas does not broaden its sharing. Existing sharing controls must reflect actual supported access rather than introduce a second permission system.

# Storage and document identity

Use Files SDK 3.1.2 with its S3 adapter for encrypted object transport, plus existing Postgres/Drizzle and scoped Effect workers. Reuse Avazal Cipher and immutable revision history instead of adding SDK encryption/versioning plugins. Files SDK bucket sync is not the document reconciliation engine. No SQLite, graph database, vector store, mounted filesystem or new queue platform. A configurable S3 endpoint preserves the option to use Tigris; reuse the current deployment first.

| Record | Minimum information |
| --- | --- |
| `file_nodes` | Stable ID, organisation, parent folder, encrypted display name, kind, current revision, lifecycle state. Folder/file constraints and cycle-safe moves. |
| `document_revisions` | Immutable revision ID, document ID, content object reference, parent revision, actor/origin, creation time, byte count, creation metadata. |
| `document_bindings` | Document, provider, remote workspace/object ID, connection reference, last reconciled revision, actor, refresh time and unavailable timestamp. |
| `document_drafts` | Document + author, base revision, draft revision, generation. Updating a draft requires its expected generation. Generations stay monotonic across publish/clear cycles using the retained operation journal; any future journal pruning must preserve each document/author generation high-water mark. |
| `document_sync_operations` | Operation/idempotency ID, binding, actor, frozen draft/base, planned steps, next step, status, attempts, retry time, lease/fence. |

One external binding per document in v1. Enforce uniqueness for `(organisation, provider, remote workspace, remote object)`; two channel links to one canvas resolve to one document. Access remains caller-specific. Credentials are references to existing connections, never copied into these records.

**Content layout:** `org/{orgId}/documents/{documentId}/revisions/{revisionId}/body.enc`. Native content decrypts to UTF-8 Markdown. Source imports retain the provider Markdown as immutable encrypted revisions. Raw provider JSON archival is deferred. Binary attachment uploads are deferred; a future attachment model must use immutable object references rather than expiring download URLs. No titles, body text or credentials in object keys.

Upload immutable content first, then commit the revision, conditional head change and required sync work in one database transaction. A failed transaction leaves an unreferenced object, not a broken head. Garbage collection is deferred until pending uploads can be protected from concurrent collection. Retain objects referenced by drafts, conflicts and unfinished operations. History restore creates a new revision; restoring a connected document creates a draft, not an immediate remote write.

Use existing organisation encryption for names and content. Initial title search filters authorised results in the client; full-body indexing is deferred. Filesystem names are local aliases. Remote title editing is deferred. Native documents are organisation-shared; drafts are private to their author.

# One editor and a defined Markdown contract

Use **Milkdown/ProseMirror for rich editing** and **CodeMirror 6 for Markdown source**, loaded only when a document is opened. Share one `DocumentView` between Files and channel canvases; do not repurpose the existing message composer or rebuild the app shell.

Markdown remains the saved content. Editor JSON is transient. Switching modes converts the same in-memory draft; it does not publish, create another document or silently rewrite an untouched source file. Show “Saved” only after the server accepts the expected draft generation. Retain unsaved input on navigation or network failure, and show incoming changes without replacing the user's buffer.

The initial editable profile covers headings, paragraphs, links, lists, checklists, fenced code, blockquotes and simple tables. Preserve exact source bytes until an actual edit. Provider mentions, embeds, complex tables and unsupported syntax require a proven codec; otherwise show the source faithfully and disable publishing that would destroy it. Rendering sanitises HTML and URLs; parsing never fetches arbitrary embedded resources on the server.

Try Milkdown first, as requested. Pin its version and make round-trip fixtures a release gate. Preserve untouched Markdown exactly. Frontmatter, HTML, embeds and other unsupported content stay in source mode until proven safe. The initial codec probe is evidence about parser/serializer behaviour only; real browser editing needs its own gate. [Milkdown](https://milkdown.dev/), [Files SDK](https://files-sdk.dev/)

# Two way sync and its guarantees

For a draft, retain three Markdown bodies: B is its source base, L is the local edit, and R is the latest source body. Preserve immutable revisions for recovery. Remote titles remain provider-owned in v1.

| Comparison | Behaviour |
| --- | --- |
| No local changes | Import R as the current source revision. Do not create a revision for an unchanged poll. |
| R equals B | The draft is eligible for publishing, subject to current access and provider capability. |
| L equals R | Already converged; reconcile without another write. |
| L and R both differ from B | Preserve both; show a comparison and require resolution. No last-writer-wins overwrite. |

V1 uses conservative conflict detection, not automatic merging. A definitive preflight or readback conflict stores its observed remote body as an immutable revision without advancing the current head or clearing any draft. Ambiguous recovery stays unknown; not every intermediate provider response is archived. Resolving a conflict creates a new draft based on the latest observed R. A second user’s draft remains based on its original revision, so it must reconcile after someone else publishes.

**Publish sequence:**

1. Authenticate the actor, verify organisation membership, source visibility and write scope, then freeze the requested draft generation into a durable operation. Return an operation ID.
2. Claim the binding's work. Fetch current remote content, validate B/L/R, and produce an explicit write plan. Reject unsupported/lossy conversions before any remote mutation.
3. Persist the complete plan before dispatch, then record the completed-step cursor after each acknowledgement. Apply the smallest supported change. A multi-step publish is not atomic, and Slack can still reject its per-canvas editor permission at dispatch.
4. Read the provider back. Reconcile its normalised result into a new revision and acknowledge the operation only after verification. Clear only the exact draft generation published; later typing remains a draft.
5. On a timeout or crash after dispatch, mark the result **unknown**, fetch and reconcile before considering another write. Never blindly retry a potentially applied append or create. An unprovable result requires review.

A durable Postgres operation record is the work queue. A scoped worker scans due operations every two seconds; a separate thirty-second loop repairs source freshness. No new SQS job is needed. Workers reload records, claim database leases, and fence commits. Recovery processes the oldest eligible work, excluding queued rows blocked by an active operation; unknown operations back off and source repair visits oldest eligible bindings first and excludes active publications. Never hold a database transaction open during network I/O. Expired in-flight writes enter recovery, not immediate concurrent retransmission.

**Important Slack boundary:** its documented edit arguments expose no expected-revision/ETag precondition. Fetch-before-write and readback reduce risk but cannot prevent every concurrent Slack edit from being overwritten, nor detect every lost intermediate edit. Local fencing cannot fence Slack's servers. Strict zero-lost-update publishing is therefore not a guarantee we can offer on this API. Keep Slack publishing behind a separate release gate; if that guarantee is required, retain provider-native editing or publish an explicit new copy until stronger provider support exists. [Slack canvas edits](https://docs.slack.dev/reference/methods/canvases.edit/)

# Provider contract and Slack implementation

The application-owned `DocumentProviders` port exposes `read`, `plan`, `applyStep` and `verify`. Reads return title and Markdown. Plans return Ready, Unchanged, Conflict or Unsupported. The coordinator handles persistence and recovery; provider adapters enforce their content and write constraints.

The sync coordinator owns drafts, conflicts, work and recovery. Adapters own provider payloads, codecs, errors and remote operations. Register adapters through Effect Layers. Keep provider SDK objects out of document services. Implement Slack plus a tiny second-provider test adapter to prove the boundary; do not build a generic integration framework.

**Slack details:**

- Read Markdown with `canvases.getContent`, using the shared document reader. Add and verify `canvases:write` through the existing connection/reconnect flow before enabling publishing. Reading requires `canvases:read`. [Slack content API](https://docs.slack.dev/reference/methods/canvases.getContent/)
- Strip exactly one matching provider-generated title prefix from Slack exports. Verify the observed single terminal newline removal for supported prose only; preflight remains exact.
- Default to append-only changes. Section lookup cannot prove complete section boundaries, so automatic section replacement is disabled. Other edits require explicit whole-document replacement confirmation. There is no silent replacement fallback. [Section lookup](https://docs.slack.dev/reference/methods/canvases.sections.lookup/)
- Slack currently accepts one change per edit call. Journal each step, stop on partial failure and reconcile the actual result. Separate title changes from body steps. Respect rate limits and editing-lock errors. [Edit operations](https://docs.slack.dev/reference/methods/canvases.edit/)
- Reuse signed event ingestion and existing file-change mapping. Events request refreshes; they are not text patches. Verify actual canvas event delivery, coalesce notifications and retain periodic/on-open refresh as repair paths. A matching readback suppresses echo revisions without ignoring other users' subsequent edits.
- `canvas_not_found` can mean missing or inaccessible. Mark unavailable and recheck; do not infer deletion. Revoked access stops serving cached content to that caller, including history and search results. [Content API errors](https://docs.slack.dev/reference/methods/canvases.getContent/)

**Linear later:** implement an adapter for issue description/title or a separately identified document type. Use its GraphQL API and verified webhooks; leave issue status, assignee and workflow actions in Linear's structured APIs. Audit its actual conditional-write behaviour instead of treating `updatedAt` as a write lock. This should add an adapter and contract fixtures, not branch the sync coordinator. [Linear GraphQL](https://linear.app/developers/graphql), [webhooks](https://linear.app/developers/webhooks)

# Code boundaries and API

| Location | Responsibility |
| --- | --- |
| `packages/schema/src/documents*.ts` | Effect Schemas, IDs, typed errors, HTTP contracts and discriminated operation states. |
| `packages/db/src/schema/documents/` | Records, constraints, indexes and migrations. |
| `packages/documents/src/` | `Documents` service; `DocumentSync` coordinator; repository and encrypted content-store adapters; source contract; pure reconciliation rules. |
| `packages/slack/src/canvas/canvas-source.ts` | Slack source adapter, reusing existing wire client and connections. |
| `apps/server/src/routes/documents.ts` | Thin authenticated handlers; worker/dispatcher wiring in existing composition roots. |
| `apps/web/src/documents/` | Shared reader/editor, draft state, conflict view, queries and file navigation; reused by existing canvas tab. |

Reuse `Context.Tag` and `Layer` for the pinned **Effect 3.22.3**. Use `Effect.gen` for dependent work; `.pipe` for retries, tracing and Layer composition. Decode boundaries with Schema and derive types. Use Clock/Config/scoped resources. Pure reconciliation is a function, not another injectable service. Use the pinned installed Effect source and repository conventions; do not copy incompatible Effect 4 examples.

The minimum HTTP operations are list/read/history, create/move/archive, conditional native save, conditional draft save, connect/refresh, publish/status and resolve conflict. Every content write carries an expected revision or draft generation. Publish additionally carries an idempotency key. The API returns saved revision and sync status separately. A future MCP wrapper calls these same services; it never accesses buckets directly.

Better Auth remains the authority for organisation roles. Reuse existing membership, connection and source-access checks; a background operation uses its recorded organisation and actor rather than the UI's active organisation. Native archive is supported. Connected archive is refused until an explicit unlink/reconnect flow is implemented. Disconnect during an in-flight write records the uncertain result and prevents further dispatch.

# Implementation sequence and verification

| Step | Deliverable | Gate before continuing |
| --- | --- | --- |
| 0. Prove the boundary | Fixture corpus, editor conversion spike and Slack read/write experiment in disposable test canvases. | Supported syntax round-trips; unsupported content refuses safely; section targeting, concurrent edits and ambiguous timeouts are documented. Decide whether restricted publishing meets the product requirement. |
| 1. Native files | Storage/migrations, conditional saves, history, folders and shared reader/source editor. | Through the real API: save/reload/restore, simultaneous writes return conflict, tenant isolation and upload/transaction failure preserve valid heads. |
| 2. Inbound Slack | Selected-canvas binding, initial import, event refresh and repair polling. | A remote edit appears in both Files and the channel; duplicate/missed/out-of-order events converge without duplicate files or revisions. |
| 3. Drafts and publishing | Private drafts, conflict comparison, durable operations, restricted write plans and readback. | Edit locally, publish, verify in Slack, edit in Slack, verify back in Avazal. Inject a failure after every remote step and before local acknowledgement. |
| 4. Product integration | Approved Files app, shared rich/source editor, channel reuse and compact title controls. | Browser tests cover both entrypoints, mode switches, pending saves, reload/navigation, incoming changes, conflict recovery and narrow panes. |
| 5. Production follow-up | Separate rollout flags, operational tooling and production metrics. These remain follow-ups. | A second-provider fake passes the same coordinator tests; real Slack smoke passes; disabling writes preserves reading and drafts. |

Use the existing isolated Postgres/S3/SQS test infrastructure and Slack protocol fake. Extend the fake with Markdown reads, section edits, normalisation, rate limits, access loss and “applied but response lost”. Use TestClock for polling/retry tests. Keep a real-provider smoke test because a fake cannot establish Slack's behaviour.

Service spans cover HTTP services, storage, processing, provider calls and readback. Processing spans carry operation/document IDs, attempt and starting state; the durable journal provides the cross-request correlation. Never record content, titles or credentials. Persisted parent trace context and production metrics dashboards remain follow-up work. Unknown appends are not automatically replayed or accepted from coincidental matching content.

Each stage runs relevant unit, integration and end-to-end tests, plus `bun run check`, `bun run typecheck` and `bun run test`. Keep the new deterministic integration/E2E scenarios in the repository; the real-provider gate remains manual. Use `bun run test:integration` and the existing `bun run test:e2e` stack for real persistence and worker paths. A screenshot is visual evidence, not proof of sync correctness.

**Release cases:** two browser drafts; edits during publish; mixed local/remote title changes; rename without identity change; duplicate canvas links; missed webhooks; token expiry; revoked access; remote deletion; unsupported embeds; partial multi-step edits; crash after remote success; timeout with unknown outcome; delayed old worker; local edits made while an earlier draft publishes. Every case must preserve a recoverable draft or report an explicit unresolved state.

# Repository evidence and review decisions

Existing foundations inspected: `packages/slack/src/provider/reads/slack-surfaces.ts`, `packages/slack/src/mapping/events/workspace-events.ts`, `packages/mail/src/services/attachments/s3-attachment-store.ts`, `packages/jobs/src/job-queue.ts`, `packages/schema/src/access/org-permissions.ts`, `packages/chat-sync/tests/harness.ts`, and `apps/web/src/components/chat/tabs/canvas/canvas-tab.tsx`. Before this work, the canvas implementation fetched HTML on demand without durable two-way sync. The existing webhook delivery-record/enqueue sequence is separate, so the new sync path needs durable work recovery rather than assuming an atomic outbox already exists.

Applied skills: repository Effect, Effect best practises, Effect composition, Effect service design and code standards. Existing brain plans remain broader context; this plan implements only files and document sync. Official API/editor references were checked on 28 October 2026.

Implementation is on `charlie/files-canvas-sync`. See [validation evidence](files-sync-validation.md) for passed gates and remaining limitations. The implementation uses explicit publishing and Slack's restricted, non-atomic write guarantee.
