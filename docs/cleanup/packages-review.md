# Shared packages cleanup review

Audited the 23 assigned workspaces against the Workspace and Ledger split. The governing
scope is [Ledger plan §14 and §16, phases 1–2](../ledger/plan.md): keep Workspace
working under `/w`, preserve the two issuers and shared session, and do not
mix Workspace implementation into the Ledger dependency graph. This change
implements no Ledger phase and changes no routes, data, provider configuration,
or product behavior.

## Package verdicts

“Test-only” below means no production consumer, not that the coverage is dead.
Package subpaths, relative imports, scripts, contracts, test harnesses and build
wiring were checked separately. Greps over tracked consumers were cross-checked
against Knip (including entry exports) and a TypeScript declaration/reference
scan. Unused exports that still have local callers become private; shared test
seams are retained unless callers can exercise the same schema or behavior.

| Package | Verdict | Live evidence, cleanup and follow-ups |
| - | - | - |
| `access` | Keep | `apps/server/src/access-live.ts` wires sharing policies; the worker writes access logs. Made `makeAccess`, `StoredGrantList` and `AccessRecord` private. `NoGrantsLive` is integration-test support across packages; `scopeCap` and `grantsLayer` still implement live behavior. `AccessLog.history` is test-only; keep its access-log coverage. |
| `accounts` | Keep | Both issuers use it for shared account/auth foundations; §12/§14 require separation from Workspace auth. Made `AccountsDefaults`, `AccountsSpec` and `INVITATION_STATUSES` private. Keep `@better-auth/core` for direct plugins' peer requirements; issuer parsing remains with the phase 0 implementation in #1259. |
| `ai` | Keep | `apps/server/src/layers/ai.ts` wires classification, drafts and projections; there are live worker and app consumers. Made local-only classification results, model request types and `AnswersOf` private. Tab thresholds and eval fixture loaders are test-facing; formatters used in prompts cannot be swapped for schema display formatters without changing text. Removed the dangling `draft-verdicts` and three unimported subpaths (`domain/jobs`, `evals/suite`, `repositories/ambient/chat-arrivals`); implementations still used internally are kept. Only the pipeline harness imports auth and only the trigger-describe eval imports harnesses, so both dependencies are dev-only. |
| `ambient` | Keep | `apps/server/src/layers/ambient.ts` wires Assistant and trigger services. Removed the no-caller `TriggerTickerNoop`; kept the active ticker, queue and stores after phase 2f. Made internal notice, trigger and home helpers private; moved the test-only empty signal state into its tracking test. `isOwed` is test-facing, while production uses `owedGroup`; Workspace trigger retirement is phase 11, not this pass. |
| `auth` | Keep | Workspace server and provider packages use it for session and connection layers. Removed the unimported `agents/identity-refinement` subpath; the implementation still has relative imports inside auth. Made four local declarations private. The connection memory layer and token helper exports still have tests. Keep §16 phase 2e's rename separate. |
| `billing` | Keep | Server entitlements and AI, auth, Gmail and mail consume the port. Made `AutumnConfigShape` private. `accountOf` and `grantsAccess` are local behavior tested directly. Autumn entitlements are separate from Ledger metering (§7.5). |
| `calendar` | Keep | Server calendar routes, Google webhooks, contacts, workers and scheduling use it. Reused the schema-derived `EventResponse`; `decodeCalendarJob` and `decodeGoogleEvent` only wrapped schemas for tests, which now invoke those schemas directly. Made local provider/read declarations private. Every `@avazal/access` import here is in the calendar event policy integration test, so the dependency is dev-only. |
| `chat` | Keep | Server chat/access wiring, chat-sync, Slack, AI and documents consume it. Migrated tests off the test-only `decodeChatJob` wrapper to `ChatJob`; the worker already decodes that schema. Made local repository/types/schemas private. The file title/name fallback appears in web too; moving it to schema is outside this ownership. |
| `chat-sync` | Keep | `apps/server/src/layers/chat-engine.ts` wires ingestion and sync. Removed the duplicate `UploadInput` interface: the port and the server multipart adapter now use chat's identical `UploadRequest`. Kept the distinct HTTP schema. `ingest-payload` is externally test-only but used internally. The opt-in load script points to the old test location; fix and re-qualify that benchmark separately from this behavior-preserving cleanup. |
| `config` | Keep | Server infrastructure and provider packages share environment and AWS configuration. Made `awsRegion`, `AwsService` and `AwsClientOptions` private; no unused dependency identified. |
| `contacts` | Keep | Server contact routes, the calendar adapter, scheduling and AI projection use it. `testing/sealed-seed` is test-only with cross-package consumers; benchmarks have script callers. Profile/update adapters in `contact-updates.ts` share lookup/delegation, but both have live callers; auth and contacts' domain classifiers differ in their empty-domain return contract. |
| `contract` | Keep | Root `test:contract` runs the live provider checks; the regular unit task runs the hermetic provider assertions. No importers is expected for a test entry point. Folding it into `fakes` would point that package back at provider packages that use the fakes, and protected `testing` supplies infrastructure rather than provider contracts. |
| `documents` | Keep | `apps/server/src/layers/documents.ts` and workers wire content/storage and sync. `testing/testing` is test-only; `makeDocumentContentStore` is also live. The installed files-sdk S3 adapter needs the S3 dependencies; the files-sdk pin matches agents. |
| `email` | Merge into `auth` (deferred) | Its only senders are Workspace auth magic-link and org-invitation hooks. Server infrastructure, Gmail probes and worker/mail test harnesses only provide the layer. Privatized four shape exports now. The fold was deferred while #1257 protected the auth entrypoint. In a follow-up, move the Resend layer, configuration and tests together; update the deploy path filter and boundary references with the importer move. Do not fold into shared accounts or Gmail. |
| `fakes` | Keep | Server E2E/perf scripts, contracts and provider integration suites use the Gmail, Slack and Linear fakes. Made local shapes and Linear's recursive `matches` private. The fake's OAuth scope literal independently models the provider and detects client drift; the fake Linear user shape resembles the provider schema, but importing the provider here would add a dependency cycle. |
| `fixtures` | Keep | Server demo seeds, web dev fixtures, Slack tests and `demo:avatars` are live. Removed `PRD_SLUGS` (no references) and the three-file `assistant` fixture/test island plus its wildcard export. Searches found no app, script, security/fuzz harness or other tests importing the island: its only test checked fixture data against itself. Other demo and security coverage remains. |
| `gmail` | Keep | Server mail wiring calls `makeGmailProvider`; operational scripts and tests also use `GmailProviderLive`. Seed and contract clients use MIME subpaths. Inline image replacement now reuses already-rendered HTML and preserves attachment selection, byte budget and text fallback. |
| `google-sync` | Keep | Calendar, Gmail and mail share authorization/failure handling and sync orchestration. Made `TokenStreak`, `GoogleTokens` and `SyncRunnerShape` private. `SYNC_PAGES_PER_RUN` is a live limit tested directly; provider-specific retry timing and error mapping differ. |
| `jobs` | Keep | Server dispatch/worker code and multiple provider packages use the queue, queue config and dedup helper. TestJobQueue is shared test support, not a retired runtime. Made `EnqueuerOptions` and `QueueEnv` private; no duplicate dependency or schema confirmed. |
| `linear` | Keep | Workspace OAuth/webhooks, Assistant and tasks use the provider. `LinearActor`, `LinearConnectInput`, `LinearSourceInput` and `LINEAR_APP_ID` became private. Removed the redundant direct `@types/node` entry: the package targets Bun and Bun’s types still supply it transitively. Keep the actual GraphQL operations used by contract tests. |
| `mail` | Keep | Server mail routes, AI, Gmail, calendar and contacts consume it. Removed three uncalled outbox methods (`byMessageId`, `firstCreatedAt`, `liveSince`) from the port, SQL layer and fake: none had a call, including tests. Removed the unused `SharedHint` type alias, retaining the schema; made the local mail page, upload and sender declarations private. `decodeMailJob` still has an AI harness caller. Test-only attachment/outbox layer placement and dependency classification need a coordinated move. |
| `scheduling` | Keep | Server scheduling routes, AI meeting proposals and web settings use it. Six manifest subpaths (`busy`, `find-free-slots`, `rank-slots`, `scheduling-rules`, `slot-label`, `weekly-range`) have no external imports but live internal implementations. Removed these export entries after #1258 landed; source files and internal callers are unchanged. |
| `slack` | Keep | Server, desktop and web consume it for Workspace transport, rendering and canvas/list sync. Made local OAuth/scope/canvas/list declarations private and shared the identical GFM parser configuration. The `unfurlCard` wrapper and `renderTurnOn` renderer have test-only callers; the latter's inbound-action integration coverage must be migrated before removing it. Ledger's signature extraction belongs to protected crypto (§16 phase 2h). |

No package was safe to delete outright. Shared direct dependencies in use
generally use the root catalog; no conflicting direct versions of the same
dependency across the audited workspaces were confirmed. Distinct test tools and
provider peer dependencies are not duplicates. The date, filter and choice
contracts moved out of UI/schema in #1258 were not changed here.

## Effect and boundary review

Calendar's duplicate type now comes from the existing Effect Schema and the
codec tests invoke the same schemas directly. Outbox retained its existing
Effect service and logging for live methods. The other edits narrow visibility,
or reuse identical pure logic without moving Effect service dependencies.

Deferred rather than changing behavior: account issuer parsing should preserve
Better Auth errors and middleware behavior; contacts' `Effect.promise`
repository path should preserve the current failure contract; mail's custom
public HTTP Promise/stream bridge should preserve abort and byte-limit
semantics. The Linear fake/contract JSON casts are decode-boundary candidates,
not production removals. Chat’s conversation normalization uses a JSON round-trip; changing it requires preserving the comparison semantics. Access/account token hashing is byte-for-byte similar
but belongs in the protected crypto boundary, not a new access↔accounts
dependency. Ambient `DraftEdit` and Slack `EditDraftInput` are structurally
identical; consolidate via a neutral contract when the shared boundary is
available. Mail's domain and API `ReplyRecipients` have different element
types/cardinality, so neither is an alias for the other.

## PROPOSED CUTS — product decisions only

These are live Workspace features outside Ledger v1, not dead code. Keep them
under `/w` per §14 and §16 phase 1; none is removed by this PR.

- Reassess smart mail drafting, AI meeting extraction/proposal and acceptance,
  and rich email previews. Keep ordinary mail/calendar, shared chat previews,
  and phase 1.4 Google handover regardless.
- Reassess Slack owed/shipment nudges, featured workflows and the long tail of
  canvas/list parity. Keep sync and access semantics; turn off Workspace trigger
  implementations only through the per-org migration in §16 phase 11.
- Reassess the Workspace demo/Paper surfaces and document publishing/revision
  UX separately from the Ledger dashboard. Do not equate historical demo
  ownership with stale runtime code.
