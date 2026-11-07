# Files and Slack canvas review

Inline editing update, October 29: Files now opens in formatted Edit mode with Read and Markdown available. Headings, lists, selection formatting, keyboard undo/redo and task checkboxes work directly in the document. Slack publishing stays explicit. Unsupported syntax uses the source editor to avoid loss. This is formatted editing, not Obsidian's cursor-dependent syntax reveal or a full Notion block editor.

Validated with 18 Chrome editor/persistence tests, all 28 repository test and typecheck targets, formatting and knip. Live Chrome confirmed checkbox interaction. Evidence: `.audit/files-sync/inline-editor-final.log` and `screenshots/inline-editor.png`. React Doctor reported 76/100 for the full branch; its findings predate this change, including a false positive interpreting Milkdown's `.use()` as a conditional React hook. The signed Dev update is installed; reopen Dev to load it.

Latest `main` through `90c46ee6` is merged in `daeba3c6`. The signed Avazal Dev build is installed at `/Applications/Avazal Dev.app`; quit and reopen it to use this branch. The stable API on port 3008 passed database and encryption health checks. The existing worker on port 3003 remains running. The app was not restarted automatically.

Final checks passed: 39 focused integration tests, 16 Chrome tests, all 28 repository targets without cache, formatting, typecheck, knip and production web build.

Start with the [implementation plan](files-v1-implementation.md) or the [validation record](files-sync-validation.md). Work is committed on `charlie/files-canvas-sync`; it has not been deployed. Existing unrelated shell/settings edits were left untouched.

## Five-minute product review

1. Open [Files](http://localhost:3015/files?document=doc_ghn3e2vjr3tj81kpd3ay). Read the QA document, switch to Markdown, change a sentence, wait for Saved, then reload. Open Version history to preview or restore a revision.
2. Open the [connected canvas in Avazal](http://localhost:3015/chat?conversation=chcv_dtavrs1xcmmss9mxpjqa&panel=canvas%3AF0CCDUAGA6T) and the [same canvas in Slack](https://avazal.slack.com/docs/T0CB9435L4X/F0CCDUAGA6T). These are Avazal test data, not Autumn.
3. Edit in Slack. Avazal refreshes without a page reload. Edit in Avazal. It saves a private draft; Publish changes explicitly writes to Slack and verifies the readback.
4. To review conflicts, save a local draft, change the same canvas in Slack, then publish locally. Review changes shows both versions. Edit the reviewed draft to preserve the desired text, save the resolution, then publish again.
5. Open the same connected document through Files. Both entry points use one document identity and the same revision history.

The review server is on port 3015. Verification uses Bun 1.3.14, matching CI; the globally installed 1.3.5 ignores the repository test exclusion flags. If it is no longer running, use the repository's normal authenticated development setup and start the web app on that port. The local Slack OAuth callback was configured for this port. No public tunnel is required.

## What to pay attention to

- The editor retains unsaved text after failed saves and failed reads. Unavailable source content is hidden while access is rechecked.
- Old editor requests cannot publish a newer draft. Draft generations remain monotonic across successful publishes, and old idempotency keys keep their original result.
- A definitive conflict preserves the exact observed remote body in revision history, even if Slack changes again before refresh. It does not replace the current head or clear any private draft.
- An uncertain append is never replayed automatically. It blocks further writes to that document without blocking recovery or updates for other documents.
- Native files can be archived. Connected documents remain managed by their source; local archiving is disabled until a deliberate unlink/reconnect flow exists.
- Slack has no conditional-write API. An explicit whole-document replacement can still race a Slack edit after preflight. An already dispatched request cannot be retracted. Snapshots and private drafts remain available for recovery.

## Implementation map

| Area | Entry point |
| --- | --- |
| Encrypted immutable Markdown through Files SDK | `packages/documents/src/repositories/content-store.ts` |
| Native documents, revisions and drafts | `packages/documents/src/documents-live.ts`, `revision-writes.ts` |
| Durable publish state and recovery | `packages/documents/src/publish/publish-worker.ts`, `publish-execution.ts`, `operation-repository.ts` |
| Provider contract and Slack adapter | `packages/documents/src/sources/document-providers.ts`, `packages/slack/src/canvas/canvas-source.ts` |
| Existing auth and source access | `apps/server/src/document-source-identity.ts`, `document-sources.ts` |
| Shared editor and conflict comparison | `apps/web/src/documents/` |
| Reproducible tests and live evidence | `docs/plans/files-sync-validation.md`, `.audit/files-sync/` |

The operation journal currently supplies the draft-generation high-water mark. Future journal cleanup must retain that value before deleting old operations. Production rollout controls, operational handling of unresolved outcomes, indexing, per-file sharing, Linear integration and garbage collection remain follow-up work.

Run the standard suite with the CI runtime without changing the global installation:

```sh
npm exec --yes --package bun@1.3.14 -- bun run test -- --force
```

For the focused persistence and conflict checks:

```sh
npm exec --yes --package bun@1.3.14 -- bun test ./packages/documents/tests ./apps/server/tests/documents/document-worker.test.ts ./apps/server/tests/documents/documents-api.integration.test.ts ./apps/server/tests/documents/document-sync-api.integration.test.ts ./apps/server/tests/documents/document-source-identity.integration.test.ts --timeout 30000
```

The Chrome regressions are `apps/web/e2e/design-specs/files-editor.spec.ts` and `document-persistence.spec.ts`. They use controlled API responses for reproducible UI failures; the live Slack evidence is separate.

## Review limits

Independent agents reviewed storage, sync and the editor. Available reviewers were from the same model family. The retained live journal and failing-before/passing-after regressions are the primary evidence. The final verification supersedes earlier cached test results.

The Prove It Works principle required real Slack readback and uncached final checks. The Laziness Protocol kept the conflict-history fix inside existing revision records, without a new schema or framework.
