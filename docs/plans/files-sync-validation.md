# Files sync execution and validation

Status: implemented on `charlie/files-canvas-sync`. Live inbound and outbound checks passed in Avazal on 29 October 2026. Final repository checks are recorded below. The approved four Paper designs on page p-M-0 remain authoritative.

## Gates

| Stage | Change | Required evidence |
| --- | --- | --- |
| 0 | Files SDK transport; Milkdown codec; Slack API capability | Real LocalStack encrypted roundtrip, parser corpus, real Slack access and scopes. |
| 1 | Native files, revisions, folders and private drafts | API create/read/save/history; expected-revision conflicts; tenant isolation; no dangling head on failure. |
| 2 | Connected Slack canvas identity and inbound refresh | Edit a disposable canvas in Chrome through browser MCP; unique marker appears without reload; event trace and separate polling repair measurement. |
| 3 | Explicit publishing and recovery | Edit in Avazal; publish operation readback verified; marker visible in Slack Chrome. Tests inject response loss after apply, partial steps and stale workers. |
| 4 | Approved Files and canvas reader/editor | Same document in both entrypoints; Paper DOM/style comparison; keyboard editing, source/rich switches, drafts and narrow panes. |
| 5 | Adversarial release checks | Seeded state-sequence fuzz, real-provider smoke, repo checks and review with reproducible artifacts. |

## Break attempts

- Text corpus: empty content, Unicode combining marks, emoji, RTL, CRLF, huge single lines, duplicate headings, code fences containing Markdown, nested tasks, tables, reference links, HTML, frontmatter, links and embeds. Preserve or explicitly refuse unsupported rich conversions.
- Drafts: two tabs race the same generation, two authors diverge, typing continues during publish, navigation before acknowledgement, offline save, remote edit while typing. Never clear a newer draft or label unacknowledged content saved.
- Delivery: duplicate and out-of-order events, missed event, SSE reconnect, delayed response,429, expired token, lost access, inaccessible/deleted file. Repair should converge without duplicate documents or revisions.
- Publishing: remote changes before comparison, changes between comparison and dispatch, response lost after apply, partial section sequence, worker death before acknowledgement, expired lease and delayed old worker. A verified result needs provider readback; ambiguous outcomes must not replay append/create blindly.
- Storage: failed upload, failed transaction, wrong encryption context, stale revisions, cycle-producing folder moves, cross-tenant IDs, archived parent and connected-source access.

## Evidence rules

Use one disposable QA canvas with a captured original body. Record its Slack URL and document ID without tokens. Each live edit carries a unique marker. Capture the start time, resulting revision/operation ID, provider readback and Chrome screenshot. Event-driven latency and polling latency are separate measurements. A fake provider test does not count as real Slack validation.

Each fuzz run records its seed and smallest failing sequence. Assert no dangling head, no silent draft disappearance, no duplicate uncertain append, no false publish acknowledgement and no cached access leak. Run targeted tests at each stage, then repository check, typecheck, knip and test gates.

Slack has no documented expected-revision edit precondition. The test suite must expose that race rather than claim it is solved. Restrict supported write operations and retain snapshots/drafts for recovery.


## Verified implementation

| Gate | Observed result |
| --- | --- |
| Storage and coordination | Files SDK 3.1.2 transports encrypted immutable objects. Postgres owns IDs, revision pointers, private draft generations and durable publish operations. Migrations 0050–0052 applied locally. |
| Real native Files | Created `Files QA 2026-10-29`; saved Unicode and a task list; reloaded; restored an older revision; restored the edited revision again. History retained every version. |
| Real Slack inbound | Edited the Avazal test canvas through Chrome MCP. Markers appeared without reload. With both browser document polling intervals disabled, `No browser polling QA 0029` was visible at the next observation 17.6 seconds after typing began. This is an observed upper bound, not an SLA. Both 15-second repair intervals were restored. |
| Real Slack outbound | Operation `dop_myeyqc6r8rf09kbfj8cm` reached `verified` after one acknowledged step. The marker appeared in real Slack and Avazal showed Published. Dispatch-to-verification took 9.48 seconds. |
| Real rich-editor outbound | Typed a new paragraph in Milkdown and published without editing its serialized source. Operation `dop_vgyak34pr0b9cej9gwer` reached `verified` in 10.78 seconds; the exact marker appeared in real Slack. |
| Shared identity | Files and the channel opened `doc_ygadgcnxkbayvam9n7kh`, with the same source content. |
| Real concurrent edits | Created a private local draft, then changed Slack. Publishing reported a conflict before any remote step; Slack retained its competing edit and the local draft remained intact. Reviewed both, merged them, then verified an append-only publish in Slack. Operation `dop_9djtcks95qbc84dxbfdt` reached `verified` in 14.47 seconds. |
| Persistence and recovery tests | 29 tests / 166 assertions against real Postgres and LocalStack, covering storage failures, history, isolation, conditional writes, unknown append barriers and worker lifetime. |
| Slack HTTP integration and source identity | 10 tests / 66 assertions against the Slack protocol fake, including OAuth identities, readback, conflicts, lost responses and definitive permission rejection. |
| Adapter fuzz | 13 tests / 582 assertions, including seeded state sequences, Unicode and export-envelope cases. |
| Chrome regressions | 16 tests passed: source/rich switching, last-keystroke preservation, toolbar commands, unsupported syntax, sanitization, autosave/reload, failed-save retention, denied-read recovery, conflict resolution, source-owned archive controls, navigation blocking, history restore, empty paragraphs/list items and compatibility checks on editor entry. |
| Static checks | Repository formatting, typecheck and knip passed. All 28 repository targets passed with cache bypassed under Bun 1.3.14, matching CI. Production web build passed. |

The real canvas is [Test canvas in Avazal](https://avazal.slack.com/docs/T0CB9435L4X/F0CCDUAGA6T). Only Avazal / Avazal Dev permissions were changed. Autumn permissions were not changed. The expired OAuth tunnel was replaced locally with a Slack-approved localhost callback; no development server was exposed publicly.

Evidence is in `.audit/files-sync/`: browser screenshots, `live-journal.json`, `integration-audit-final.log`, `browser-audit-final.log`, `test-ci-runtime.log`, `build-web.log`, and repository check logs. The final combined integration run passed 39 tests and 232 assertions. Logs are local evidence, not required deployment inputs.

## Defects found and fixed

- Registered the Markdown field with TanStack Form so typing actually triggers autosave.
- Froze form defaults so incoming revisions cannot silently reset dirty text or leave stale revision expectations.
- Unified ProseMirror model versions and serialized rich-editor changes synchronously before source switching.
- Disabled optional empty-line HTML serialization and checked rich compatibility once per editing session, preventing typing from unexpectedly closing the editor. Reopening rich mode rechecks source compatibility.
- Accepted only the observed removal of one terminal newline from supported prose during Slack verification. Preflight remains exact; meaningful whitespace and content differences remain conflicts.
- Removed exactly one provider-generated Slack title heading before treating export content as the editable body. Preserved legitimate subsequent headings.
- Kept unacknowledged appends unresolved even when another edit happens to produce matching content. Never replay them blindly.
- Distinguished explicit write rejection from ambiguous delivery, so permission denial cannot permanently lock an unchanged canvas.
- Isolated unavailable connected rows so native files still load; direct source reads continue to fail closed.
- Excluded blocked queued operations and active bindings from recovery/refresh selection; eligible work is ordered by age; kept recovery running after defects and stopped it when its scope closes.
- Fixed a send-later test race by waiting for both sent status and settlement before comparing its unchanged-row sentinel. Full-row assertions remain intact.
- Found an existing auth timer issue through the full suite. Already-bound connections no longer register an unnecessary five-second timeout. Timing assertions were retained.

## Boundaries and deferred work

Slack has no conditional write API. A competing edit between comparison and dispatch can still be overwritten by an explicitly approved replacement. Unsupported Markdown transformations or unrecognized export envelopes refuse safely; exact dialect parity is not claimed. Other provider normalization mismatches remain conflicts for review.

Unknown append outcomes remain blocked for operator investigation. This release does not add an unsafe force-retry action. Native documents are organisation-shared and drafts author-private. Connected archive is refused by the API and disabled in properties; unlink/reconnect is deferred. Per-file sharing, remote title editing, automatic section edits, Linear integration, raw provider JSON archives, full-text indexing and orphan-object collection are deferred. Production metrics dashboards, persisted cross-worker parent trace context and independently configurable read/write rollout flags are also follow-ups; current service spans and durable operation IDs support inspection.

Applied Poteto principles: **Model the domain** produced explicit operation states; **Sequence verifiable units** kept storage, sync and UI gates separate; **Prove it works** required real Chrome and provider readback, which exposed the autosave and title-envelope defects.

## Conflict hardening follow-up

The second audit reproduced the following failures before fixing them. Tests run against real Postgres and LocalStack unless marked browser.

| Failure reproduced | Regression and resulting guarantee |
| --- | --- |
| Exact remote conflict body disappeared before refresh | Definitive preflight/readback conflicts retain the observed body in immutable history without changing the head, binding or any draft; later refresh and terminal retries preserve it. |
| Draft generation reset after publish | Old publish requests cannot target a replacement draft; three publish cycles keep prior idempotency results and preserve another author's complete draft. |
| 100 blocked queued writes hid uncertain recovery | The blocked rows no longer occupy the due-work batch; the uncertain operation is reconciled without resending. |
| 32 active bindings filled the refresh batch | Unrelated documents still receive background updates. |
| Archive during preflight still sent a write | Dispatch checks the current row before sending; an already dispatched request cannot be retracted. |
| Failed read unmounted an unsaved editor | Browser tests retain its buffer and unload/navigation guards across denied access and recovery; unavailable content is hidden. |
| Resolved conflict retained obsolete status text | Browser test confirms both reviewed edits remain and the obsolete conflict message disappears. Pending operations are not reset. |
| Dependency changes reused server test cache | Turbo now includes dependency tests in its hash graph. Dry-run evidence is saved in `test-cache-proof.json`. |

A fresh real Slack conflict refused operation `dop_nf0bq5mnetxegb024xnn` before any remote step. After reviewing both edits, append-only operation `dop_80my1cbwzgvafaztvjej` verified in 9.68 seconds. Both markers appeared exactly once in Slack and Avazal.

For a short walkthrough, see [the review guide](files-review.md).

Final checks supersede earlier cached results. The global Bun 1.3.5 ignored exclusion flags; the final forced run used CI's Bun 1.3.14 through an isolated npm invocation. The repository-wide crypto import check no longer uses a package-local cache.
