# Brain v1 — build status and gaps

As of 2026-10-30. A snapshot of what exists in the codebase versus what
[`brain-v1.md`](brain-v1.md) describes, so the brain work can be picked up
later. Pairs with the stage plan in
[`brain-v1-implementation.md`](brain-v1-implementation.md) (stages B0–B7).

TL;DR: the **versioned-document storage + sync plumbing is built** (a by-product
of the Files/canvas-sync work). Everything that makes it a *brain* — one
retrieval/query API, live connectors, the MCP server, memory with
corrections/ownership, freshness/invalidation, and the Knowledge/Connections/Ask
product — is **not built**. That is roughly B2–B7 plus the knowledge-metadata
half of B1.

## Already built — the document foundation

From `packages/documents` and the `documents` DB schema. This covers part of
**B1 (publish versioned knowledge through identity and storage)**:

- **Versioned Markdown documents.** `packages/db/src/schema/documents/documents.ts`:
  `file_node` (folder/file tree, `sealed("name")`), `document_revisions`
  (`origin` native/draft/remote, parent-revision chain, history index),
  `document_drafts`, `document_binding` (external source link),
  `document_sync_operation`.
- **Content in S3.** `packages/documents/src/repositories/content-store.ts`
  stores revision content in the object store; names/content sealed with the
  existing KMS model.
- **Revisions, history, drafts.** `document-content.ts`, `document-history.ts`,
  `revision-writes.ts`, `repository.ts`, `operation-repository.ts`.
- **Two-way external sync spine.** `document-sync.ts`, `document-sync-live.ts`,
  `document-providers.ts`, `publish-worker.ts`, `publish-execution.ts` — built
  for Slack canvases and meant to extend to Linear and other providers.
- **Conflict handling / draft revalidation** on publish (preserves competing
  edits rather than overwriting).

So: identity, versioning, S3 storage, drafts, and a provider-sync spine exist.

## Left to build

### B1 (remainder) — knowledge metadata and layers
- No provenance / authority / freshness / disagreement / lifecycle dimensions on
  items (see `brain-v1.md` "Flexible content with precise metadata").
- No evidence → maintained-knowledge → task-context separation.
- No non-document knowledge types: briefs, definitions, skills, memory notes.
- Scope/permission model for knowledge items is unaddressed here.

### B2 — one retrieval + live-query contract
- No unified `discover / search / read / query / save / act` API (HTTP + MCP).
- **No connector adapters** to live systems (CRM, Linear) over MCP/provider APIs;
  no capability descriptors for pagination/filtering/aggregation/history.
- No selections (frozen membership), live views (reran rules), or snapshots.
- No result envelope distinguishing "no evidence", "source unavailable", and
  "complete query returned zero".

### B3 — freshness and invalidation
- No dependency tracking between knowledge items / queries.
- No invalidation when a source revision changes; no "needs validation" state.
- No reconciliation workers to recover missed change events.
- No validate-at-use recheck for volatile/consequential data.

### B4 — maintained memory, corrections, ownership
- No memory notes or memory lifecycle (candidate → check → evidence → scope →
  publish/propose).
- No durable corrections (so rejected inferences don't recur).
- No maintainer vs decision-owner model; no "Needs attention" maintenance inbox.
- No background consolidation that re-reads evidence.

### B5 — authenticated Avazal MCP server
- Nothing exposes the knowledge service over MCP for external/BYO agents.
  (`apps/docs/mcp.mdx` is documentation only.)

### B6 — action loop
- Documents have drafts + conflict handling, but there is no general
  "revalidate inputs before acting + one recoverable provider action with
  preconditions/idempotency and timeout reconciliation".

### B7 — product surface
- There is a Files UI, but not the **Knowledge / Connections / Ask** product,
  provenance badges ("Live from CRM / Team decision / Agent interpretation"),
  expandable revision/query details, or the maintenance inbox.

## Suggested order when resumed
1. Finish **B1** knowledge metadata on top of the existing document model
   (authority/freshness/lifecycle/scope + non-document knowledge types).
2. **B2** retrieval/query contract + the first connector (Linear or CRM) + the
   result envelope. This is the highest-leverage brain capability.
3. **B5** expose that contract over authenticated MCP (reuses B2).
4. **B3** invalidation + reconciliation once there are dependencies to track.
5. **B4** memory + corrections + ownership + maintenance inbox.
6. **B6/B7** action loop and the Knowledge/Connections/Ask surface.

## Pointers
- Architecture: [`brain-v1.md`](brain-v1.md). Stage plan with file anchors:
  [`brain-v1-implementation.md`](brain-v1-implementation.md).
- Built foundation: `packages/documents/*`,
  `packages/db/src/schema/documents/documents.ts`, `apps/web/src/documents/*`.
- Review pages (not auto-synced): linked at the top of `brain-v1.md`.
- Memory note: "Avazal company brain" (no RAG, Postgres-backed, cited Markdown,
  team brain day one, BYO agents).
