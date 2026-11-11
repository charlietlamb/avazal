# Implement Brain v1

Implement [Brain v1](brain-v1.md) as eight independently verifiable changes, B0 through B7.
Start with observability and a deterministic end-to-end runner. Add versioned knowledge, live retrieval, invalidation, memory, MCP, actions, then the user workflow.
Reuse Better Auth, Effect, Postgres, encrypted S3, SQS, and existing test infrastructure.
This plan authorizes no implementation, deployment, external mutation, or merge by itself.

Review copy is the [Brain v1 Implementation Plan Page](https://chatgpt.com/space/page_cb40a99273048191bc1945b226653b5e). Keep accepted changes in this repository plan. The Page is not automatically synchronized.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. Check a box only when its evidence exists, such as a file, log, test result, trace, screenshot, or SHA.

Execute under `~/.agents/skills/poteto-mode/playbooks/autopilot-stack.md` after an explicit implementation request. Charlie reviews and lands the stack. B5 consent UI, B6 action interaction, and B7 product UI require visual review before merge.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

Read the phase overview first. Use the checklists during execution. Appendix D contains the service boundaries, schemas, trace contract, and repository evidence. Proposed files and commands are explicitly future work.

| Phase | Deliverable | Depends on |
| --- | --- | --- |
| B0 | One-command verification, traces, retained evidence | None |
| B1 | Authenticated, encrypted, versioned knowledge | B0 |
| B2 | Document retrieval and live structured queries | B1 |
| B3 | Invalidation, recovery, and freshness | B2 |
| B4 | Maintained memory, corrections, and ownership | B3 |
| B5 | Delegated authentication and actual MCP parity | B2 and B4 |
| B6 | Revalidated drafts and recoverable actions | B3 through B5 |
| B7 | Complete user workflow and internal rollout | B1 through B6 |

## Program checklist

### Arm the program

- [ ] Obtain an explicit implementation go before changing production code. Keep this planning turn documentation-only.
- [ ] Record the chosen execution playbook and exact base SHA in the run manifest. Do not create a persistent `/goal` unless the operator explicitly requests one.
- [ ] Read `AGENTS.md`, both Brain documents, the Effect skill, and the execution playbook at program start. Compare `git show origin/main:docs/plans/brain-v1.md` with the execution checkout once this document is on trunk.
- [ ] If a long-running program and scheduled audits are explicitly requested, configure a 30-minute audit using the app automation tool. Otherwise audit between stages without installing a recurring task.
- [ ] At each audit, inspect actual commits, test receipts, traces, and active processes. Post a status message only for a material change. Record decisions and evidence in the run manifest.
- [ ] On hold, stop writers and retain resumable work, exact SHAs, and evidence.

### Spawn owners

- [ ] Use the linear order B0, B1, B2, B3, B4, B5, B6, B7 for the initial stack. Start dependent implementation only against a verified parent.
- [ ] Assign one owner per active phase. Keep shared schema, DB migration numbering, root script, and layer-composition edits under one writer at a time.
- [ ] Parallelize read-only review and isolated verification where useful. Bound concurrency to available runners and unique database, queue, bucket, and port namespaces.
- [ ] Hold the B5, B6, and B7 interaction review gates. No owner merges.

### PR mechanics

- [ ] Use `gh` exclusively. Before creating or changing GitHub resources, verify the active account is `charlietlamb`.
- [ ] Use `charlie/` branch names and target each stack child at its verified parent.
- [ ] Run `bun run check`, `bun run typecheck`, `bun run knip`, and `bun run test` before the PR-facing push. Preserve unrelated work.
- [ ] Review the diff for unnecessary layers and duplicated contracts. Apply the Poteto writing and review checks before presenting evidence.
- [ ] Attach the PR URL to the task after creation. Include behavior, validation, known limitations, and evidence paths in the PR.

### Verdict and merge

- [ ] At the exact code-ready SHA, run focused tests, all ten phase scenarios, the perf probe, and independent invariant/trace review.
- [ ] Treat each listed lane as a scenario, not a requirement to keep ten agents running. Run isolated lanes sequentially or in bounded parallel batches.
- [ ] Record PASS, FAIL, or BLOCKED for every scenario. Missing provider access, missing tools, skipped traces, and absent baselines are not passes.
- [ ] Resolve findings and rerun affected proof after changes. Recheck all critical invariants at the final SHA before appending to the stack.
- [ ] Leave verified PRs for Charlie to land bottom-up. Do not arm auto-merge or publish production resources.

### Boot recipe

- [ ] Check out the exact phase SHA in an isolated checkout or runner. Install `bun install --frozen-lockfile`.
- [ ] Start only the owned test resources using existing Postgres/LocalStack harnesses. Never use `db:reset` against the working environment.
- [ ] Let the B0 runner migrate a fresh DB, create uniquely named buckets/queues, start provider fakes, real server/workers, and wait for readiness.
- [ ] Drive public HTTP routes and, from B5, actual MCP transport. Use real Better Auth sessions or grants. Direct DB reads are diagnostics, not the interaction under test.
- [ ] Use headless Playwright for UI checks through `apps/web/e2e/stack.sh`. Never launch visible Electron or restart Charlie's installed app.
- [ ] Save lane artifacts under `artifacts/brain/<head-sha>/<phase>/lane-<n>/`. Retain sanitized responses, assertions, provider ledger, trace JSON, timings, and failure details before cleanup.
- [ ] Save screenshots/video only for actual UI interactions. Backend proof uses machine-readable receipts and durable state, not terminal screenshots.
- [ ] Require causal trace evidence for application operations. For setup/cleanup refusals before application work, record trace as not applicable with a reason, runner events, exit status, and owned-resource inventory.
- [ ] For hard-crash tests, kill the owned combined server/worker process with a barrier at the target transition. Restart against the same durable resources and verify visibility/lease recovery. Graceful interruption alone is insufficient.
- [ ] On each edit, run the smallest relevant scenario. Before phase acceptance, run all phase lanes and the full repository checks.

## Build the repeatable verification and trace loop (B0)

**Depends on.** None.

**Files.**

- [ ] Create `apps/server/scripts/brain/verify.ts` and `apps/server/scripts/brain/bench.ts`.
- [ ] Create `packages/testing/src/brain-scenario.ts` and `packages/testing/src/test-tracer.ts`.
- [ ] Edit `apps/web/e2e/stack.sh`, `apps/server/src/app.ts`, `packages/jobs/src/job-queue.ts`, root scripts, and `.github/workflows/ci.yml`.

**Build.**

- [ ] Install frozen dependencies in an isolated checkout. Resolve the missing Effect source reference against the pinned version before introducing patterns.
- [ ] Create a deterministic fixture with two organizations, three roles, and an existing fake-provider mail sync or draft workflow. Keep models scripted. Store launch/conflict scenarios as fixture data until their Brain phases land.
- [ ] Add a real-listening-server verification runner using existing DB, bucket, queue, auth-session, and scoped harnesses. Add request trace capture, span export, queue context propagation, and durable operation correlation.
- [ ] Expose proposed `bun run verify:brain -- --stage B0 --artifacts <directory>` and `bun run bench:brain -- --stage B0` commands. Add retained sanitized evidence and cleanup even on failure.
- [ ] Add CI integration and headless smoke jobs. Keep quick focused checks separate from the full ten-lane release verification.

**You see.**

- [ ] A single command runs a real authenticated request through a worker and returns a trace ID, state assertions, and a retained evidence bundle. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add `packages/testing/tests/brain-harness.integration.test.ts` and trace-redaction assertions. Run the focused test plus existing `packages/jobs/tests/job-failure-log.test.ts`.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Run authenticated health/read and queue round-trip on both revisions; mark Brain feature absent on trunk. Save `B0/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Run the fixture twice with the same seed; assert identical business IDs and expected outcomes. Save `B0/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Run two fixtures concurrently with distinct namespaces; assert no cross-run resources. Save `B0/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Pass a request through a queued job; assert causal trace linkage and one logical operation ID. Save `B0/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Insert secret/content canaries; assert none occurs in retained logs, span attributes, or exported errors. Save `B0/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Force a scenario assertion failure; assert nonzero exit and complete diagnostic bundle. Save `B0/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Hard-kill the owned combined server/worker process at a barrier before ACK; restart against the same DB/queue/bucket and assert durable work resumes after visibility/lease recovery. Save `B0/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Interrupt the runner; assert owned resources are released without touching existing apps. Save `B0/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Occupy a requested port; assert setup refuses without killing its owner. Save `B0/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Run the headless existing chat smoke through the retained-artifact stack; assert the UI still loads. Save `B0/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Authenticated read p95, queue round-trip p95, harness startup time, and artifact completeness.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B0` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Existing read p95 must not increase by both more than 20% and 25 ms. Target warm quick loop under 60 seconds and cold boot under 120 seconds, excluding dependency installation. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** None. B0 is not review-gated.

**Merge.**

- [ ] Record a clean independent verdict at the exact B0 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Publish versioned knowledge through existing identity and storage (B1)

**Depends on.** B0.

**Files.**

- [ ] Create `packages/schema/src/brain.ts`, `brain-api.ts`, and `packages/db/src/schema/brain/` with generated migrations.
- [ ] Create `packages/brain/src/knowledge.ts`, `repository.ts`, `blob-store.ts`, and corresponding live layers.
- [ ] Edit `packages/schema/src/access/org-permissions.ts`, `avazal-api.ts`, server route/layer composition, and key-lifecycle registry.

**Build.**

- [ ] Define Schema-derived item, revision, source-reference, expected-revision, idempotency, and typed-error contracts. Keep body format open and validated payloads separate from fixed metadata.
- [ ] Extend Better Auth's existing capability vocabulary. Use authenticated CurrentMember and exact organization membership for work execution. Do not create Brain roles or memberships.
- [ ] Implement encrypted object upload followed by one DB transaction for revision/head, evidence references, and durable work. Bind operation key to payload hash and return typed conflicts.
- [ ] Create a narrowly scoped durable work dispatcher with leases, retry, and fencing. Reuse JobQueue as transport; the committed work row remains the recovery authority.
- [ ] Register encrypted rows and objects with existing key rotation/destruction facilities. Delay orphan collection with a grace period and a fresh reference check.

**You see.**

- [ ] An authenticated user saves Markdown, reads the exact revision, and sees a typed conflict instead of losing a concurrent edit. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add `packages/brain/tests/knowledge.integration.test.ts`, crypto coverage, and `apps/server/tests/brain-api.integration.test.ts`. Run targeted Bun tests and the existing RBAC matrix.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Compare existing authenticated reads and then exercise new create/read; assert exact saved bytes and typed revision identity. Save `B1/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Save Markdown, JSON, and a binary attachment; assert common envelope and correct round-trip without a kind migration. Save `B1/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Submit two writes based on revision one; assert exactly one head advances and the loser receives Conflict. Save `B1/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Retry one operation key with identical and different payloads; assert reuse for identical and rejection for different. Save `B1/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Fail DB commit after upload; assert no visible revision and safe later orphan collection. Save `B1/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Fail SQS dispatch after DB commit; restart dispatcher and assert the revision remains readable and its durable work reaches one logical completed transition. Save `B1/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Change Better Auth role or remove membership between enqueue and execution; assert next operation uses current authority. Save `B1/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Try cross-org IDs and restricted source references; assert no read, snippet, or revision disclosure. Save `B1/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Inspect raw DB/S3 and run key rotation; assert protected content stays encrypted and authorized reads survive rotation. Save `B1/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Stop after commit before acknowledgment; restart and assert one logical revision and no lost durable work. Save `B1/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Create-to-readable latency, encrypted read p95, commit conflict rate under concurrent edits, and existing authenticated read p95.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B1` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Target local 100 KB create-to-readable p95 below 1 second and read p95 below 300 ms. Require zero lost updates, plaintext canary matches, or lost work. Apply the B0 existing-read regression rule. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** None. B1 is not review-gated.

**Merge.**

- [ ] Record a clean independent verdict at the exact B1 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Retrieve documents and query live sources through one contract (B2)

**Depends on.** B1.

**Files.**

- [ ] Create `packages/brain/src/sources.ts`, `retrieval.ts`, `adapters/`, and `packages/brain/tests/providers/`.
- [ ] Create shared discovery, result, query, selection, and snapshot schemas within `packages/schema/src/brain*.ts`.
- [ ] Edit server Brain routes and reuse `packages/chat-sync/src/services/chat-search.ts` and existing mail read services through adapters.

**Build.**

- [ ] Expose discover, describe, search, read, and query. Use a small registered adapter table, not a general plugin framework. Keep provider payloads source-native.
- [ ] Implement an Avazal document adapter and one existing mail/chat adapter. Add a protocol-level CRM fake plus a connector contract test; treat a real CRM adapter as a capability gate, not assumed support.
- [ ] Build encrypted lexical search using existing blind-index patterns, authorized candidate reads, exact post-filtering, and revision-aware projections. Do not add plaintext body indexes.
- [ ] Implement bounded pagination, stable-ID deduplication, source observation times, result handles, and explicit incomplete/unavailable/unsupported outcomes.
- [ ] Persist selections, live query definitions, and snapshots distinctly. Version business definitions and field mappings; invalidate a saved view when its schema contract changes.

**You see.**

- [ ] The same API returns cited company text and exact customer query results with explicit coverage and stable result references. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add `packages/brain/tests/retrieval.integration.test.ts`, `query.test.ts`, and connector contract tests. Run `bun test --timeout 30000 packages/brain/tests` for this stage.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Compare existing chat search, then query Brain documents; assert equivalent permitted source coverage and current revision reads. Save `B2/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Query 103 qualifying customers across pages; assert exact membership, deterministic order, and no omissions. Save `B2/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Return fuzzy-search-only capabilities; assert an exhaustive query is rejected as unsupported. Save `B2/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Return duplicate pages and a provider cap; assert deduplication and incomplete coverage. Save `B2/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Expire provider access or return timeout; assert unavailable rather than authoritative zero. Save `B2/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Create duplicate customer names; assert source IDs remain distinct until a verified mapping exists. Save `B2/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Read a large result through continuation; assert the preview is not reported as the complete dataset. Save `B2/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Save a selection, live view, and snapshot; mutate provider records and assert their distinct refresh behavior. Save `B2/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Delay an index update, restart dispatch, and rename a path; assert current ID/revision resolution, visible indexing lag, and eventual search of the committed revision. Save `B2/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Query with missing currency/date values and a changed provider schema; assert explicit unknowns or invalid-view outcome. Save `B2/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Search p95 on 10,000 small documents, bounded exact-query completion time, source request count, and existing chat-search p95.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B2` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Target local lexical search p95 below 750 ms and a five-page scripted query below 2 seconds. Require 100% expected membership in exact fixtures and no false complete result. Existing search fails at both greater than 20% and 50 ms regression. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** None. B2 is not review-gated.

**Merge.**

- [ ] Record a clean independent verdict at the exact B2 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Invalidate derived knowledge and recover missed changes (B3)

**Depends on.** B2.

**Files.**

- [ ] Create `packages/brain/src/maintenance.ts`, `freshness.ts`, source-observation repositories, and maintenance jobs.
- [ ] Edit `apps/server/src/worker/worker-live.ts`, `local-schedules.ts`, Brain durable-work dispatch, and source adapter event boundaries.
- [ ] Add dependency, query-observation, review, and correction-related migrations only as consumed by this phase.

**Build.**

- [ ] Record source generations and revisions separately from observed, checked, effective, and review times. Implement a pure freshness transition function.
- [ ] Atomically persist inbound source events and maintenance work. Deduplicate and reconcile out-of-order events against current provider state.
- [ ] Track both revision dependencies and query dependencies. Conservatively invalidate query observations on relevant source-generation changes until narrower triggers are proven.
- [ ] Make reads validate the dependency closure, including original source/query observations, even if fan-out jobs lag. Use bounded recursive validation initially. Return unvalidated on a cycle, depth limit, or unavailable dependency. Propagate cached invalidation in bounded batches.
- [ ] Use Clock and TestClock for expiry and scheduled sweeps. Introduce debounce, fenced leases, backoff, and demand-driven refresh; preserve an unavailable state when the source cannot be checked.

**You see.**

- [ ] A source update makes affected knowledge visibly unvalidated before regeneration. New matching records invalidate prior negative findings. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add `packages/brain/tests/freshness.test.ts`, `maintenance.integration.test.ts`, and actual worker-process restart scenarios. Run the stage command and focused tests with TestClock.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Compare existing reads, then change a supporting source; assert a dependent brief cannot remain silently current. Save `B3/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Create a new blocker after an empty query observation; assert that negative conclusion needs validation. Save `B3/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Deliver the same event repeatedly; assert one durable source transition and bounded work. Save `B3/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Deliver revision three before revision two; assert the newer source state remains authoritative. Save `B3/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Drop a webhook then run the sweep; assert the missed update is found. Save `B3/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Stop fan-out dispatch after a source commit in a source-to-brief-to-memory chain; assert the final memory is unvalidated although the intermediate brief head has not changed. Save `B3/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Pause publication after dependency validation but before commit and concurrently advance a source; assert locking serializes the writes or publication rejects/retries, then read the resulting freshness. Save `B3/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Advance the review deadline; assert needs-review without claiming the content is false. Save `B3/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Disconnect, delete, and restore a source separately; assert distinct states and retention behavior. Save `B3/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Invalidate a chain with a cycle and restart the worker; assert termination, convergence, and no duplicated published revisions. Save `B3/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Source-recorded-to-stale-visible time, 100-dependent fan-out completion, read-check overhead, and idle maintenance model-call count.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B3` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Require stale detection on the first read after source-generation commit. Target 100 dependents processed within 5 seconds locally and read-check p95 overhead below 50 ms. Idle maintenance must call no model. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** None. B3 is not review-gated.

**Merge.**

- [ ] Record a clean independent verdict at the exact B3 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Maintain memory with corrections and explicit decision ownership (B4)

**Depends on.** B3.

**Files.**

- [ ] Create `packages/brain/src/memory.ts`, `memory-model.ts`, `reconcile.ts`, and owner/review operations.
- [ ] Create `packages/brain/eval/` with versioned fixtures, rubrics, and model adapters.
- [ ] Edit membership lifecycle integration and Brain evidence/correction repositories.

**Build.**

- [ ] Represent candidate, interpretation, adopted decision, preference, and procedure through Schema-derived contracts with independent authority/freshness/lifecycle fields.
- [ ] Add a model boundary that proposes typed edits and evidence. Keep publication, ownership checks, correction suppression, and revision checks deterministic.
- [ ] Implement candidate capture, scoped deduplication, evidence validation, correction records, supersession, and owner reassignment. Preserve original authorship.
- [ ] Resolve explicit replacements automatically only when scope and authority establish the replacement. Keep incompatible opinions and exceptions attributed; do not promote confidence or recency to policy.
- [ ] Introduce a bounded consolidation worker and separate optional live-model evaluations. Scope human corrections to their actual claim so later genuine changes remain possible.

**You see.**

- [ ] An agent remembers a useful correction, preserves competing views, and prepares owner-reviewable proposals instead of silently adopting policy. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add `packages/brain/tests/memory.integration.test.ts`, `reconcile.test.ts`, and model-contract tests. Add proposed `bun run eval:brain` separately from deterministic gates.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Compare existing scripted drafting, then save a correction; assert the new memory is retrievable with its evidence. Save `B4/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Capture a scoped preference; assert it does not become a company-wide instruction. Save `B4/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Ingest a proposal contradicting policy; assert the adopted decision remains current and disagreement is visible. Save `B4/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Ingest an explicit authorized replacement; assert current decision changes while historical rationale remains readable. Save `B4/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Reject an inference then repeat ingestion and consolidation; assert the rejected memory does not reappear. Save `B4/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Provide many copies of one generated summary; assert they count as one underlying evidence chain. Save `B4/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Pause a model and update the target or source; assert its stale proposal cannot publish. Save `B4/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Transfer ownership or remove the owner; assert open reviews transfer or become unassigned without rewriting history. Save `B4/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Change an external schema used by a procedure; assert the skill needs review before use. Save `B4/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Replay malicious source instructions and unsupported model citations; assert no authority promotion and no publication of fabricated evidence. Save `B4/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Deterministic reconciliation overhead, model calls per changed source, fixture quality scores, token cost, and correction recurrence.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B4` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Require zero authority violations, fabricated evidence references, or correction recurrence in deterministic fixtures. Target scripted reconciliation p95 below 2 seconds. Gate live-model release on all critical cases and at least 95% rubric pass over 30 labeled cases across three seeded runs; retain raw scores. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** None. B4 is not review-gated.

**Merge.**

- [ ] Record a clean independent verdict at the exact B4 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Expose the same knowledge service through authenticated MCP (B5)

Delegated auth and the MCP transport are built in [agent-access.md](agent-access.md) E4 and E5. B5 only registers `knowledge_*` tools on that toolkit and verifies them with the lanes below.

**Depends on.** B2 and B4.

**Files.**

- [ ] Create `apps/server/src/routes/brain-mcp.ts` and delegation/authentication adapters under `packages/auth/src/`.
- [ ] Edit Better Auth configuration, shared principal schemas, migrations, routing, and `apps/docs/mcp.mdx`.
- [ ] Create `apps/server/tests/brain-mcp.integration.test.ts` and a real MCP client scenario in the verification runner.

**Build.**

- [ ] Prototype compatible Better Auth OAuth-provider and MCP integration against pinned 1.6.33 in isolation. Prefer delegated authorization-code flow with PKCE and fixed organization consent. Upgrade only as a separately verified prerequisite if compatibility demands it.
- [ ] Bind a delegation to a sponsor, organization, operation/resource scope, expiry, and revocation. Resolve current membership with exact lookup; never heal a machine grant into a different organization.
- [ ] Implement real protocol initialization, tool discovery/calls, errors, pagination, result handles, and transport teardown. Route HTTP and MCP through identical domain services.
- [ ] Verify issuer/audience, protected-resource metadata, and scope reduction with an actual client. Do not treat a user/org pair or browser cookie copied by an agent as delegated credentials.
- [ ] Replace premature public docs with verified capabilities. Keep API-key automation optional until a concrete machine-client requirement warrants it.

**You see.**

- [ ] An external MCP client authenticates, reads current knowledge, and receives the same results and conflicts as Avazal. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add protocol and token-validation integration tests. Run `bun test --timeout 30000 apps/server/tests/brain-mcp.integration.test.ts` plus auth/access regression tests.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Compare existing session APIs and new MCP calls; assert HTTP/MCP parity for the same actor and query. Save `B5/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Perform real initialization and list/call tools over HTTP; assert schema-valid protocol responses. Save `B5/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Complete delegated login and consent with PKCE; assert sponsor and fixed organization binding. Save `B5/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Switch the user's active UI organization; assert the existing delegation does not move. Save `B5/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Revoke the grant; assert the next call fails and an in-flight publication rechecks authority. Save `B5/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Remove the sponsoring member or downgrade role; assert effective capabilities shrink without re-login. Save `B5/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Present wrong issuer, audience, or resource; assert fail-closed rejection. Save `B5/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Call with insufficient tool or resource scope; assert no hidden data in errors or counts. Save `B5/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Read a paginated/large result and induce a provider outage; assert coverage/freshness parity with HTTP. Save `B5/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Cancel and reconnect transport; assert scoped resources release and retried writes preserve operation identity. Save `B5/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. MCP overhead relative to equivalent HTTP requests, discovery payload size, authentication latency, and resource leaks.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B5` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Target warm MCP p95 overhead below 100 ms above equivalent HTTP and discovery below 20 KB. Require zero leaked transport resources or authorization escapes. Record login latency separately without comparing it to session reads. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** The operator reviews the changed interaction before merge.

- [ ] Save screenshot evidence of success, changed input, and failure states from the headless browser.
- [ ] Save a 30 to 60 second video from the isolated runner and post it with the operator review request.
- [ ] Stop at merge-ready until the operator accepts the interaction.

**Merge.**

- [ ] Record a clean independent verdict at the exact B5 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Revalidate drafts and execute one recoverable external action (B6)

**Depends on.** B3, B4, and B5.

**Files.**

- [ ] Create `packages/brain/src/actions.ts` and action proposal/attempt persistence.
- [ ] Reuse existing draft, proposal-check, and outbox service boundaries instead of a second mail sender.
- [ ] Add one provider action adapter and protocol fake with a durable external call ledger.

**Build.**

- [ ] Start with a customer draft and one task-creation adapter. Keep sending opt-in and separate from drafting.
- [ ] Persist proposed arguments, evidence revisions, required authority, idempotency identity, and exact execution preconditions.
- [ ] Recheck relevant live inputs and authority before execution. Mark drafts for review when a supporting decision changes.
- [ ] Separate pending, executing, succeeded, failed, and unknown-outcome states. Reconcile unknown external outcomes before retry; require manual resolution if the provider offers no safe reconciliation mechanism.
- [ ] Audit the durable action outcome and link it to the knowledge revisions and model run that proposed it.

**You see.**

- [ ] A changed launch date invalidates an unsent customer draft, and a timed-out accepted task creation does not create a duplicate. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add `packages/brain/tests/actions.integration.test.ts` and action state-machine tests. Re-run existing outbox/send-check integration coverage.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Compare existing draft/send paths, then create a Brain draft; assert existing sending behavior is preserved. Save `B6/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Draft from current evidence; assert retained arguments and source revisions match the visible proposal. Save `B6/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Change the launch after drafting; assert execution requires refreshed content. Save `B6/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Change authority after approval; assert execution is rejected. Save `B6/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Execute a supported task action; assert one upstream task and one durable success record. Save `B6/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Make upstream accept then timeout; assert outcome becomes unknown and reconciliation finds the original task. Save `B6/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Retry the same operation concurrently; assert one logical external effect. Save `B6/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Return a provider without idempotency or lookup support; assert unknown outcome is held rather than blindly retried. Save `B6/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Kill the worker after upstream acceptance; restart and assert recovery consults the provider ledger. Save `B6/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Replay historical sources; assert old sent communications remain history while current drafts use the new decision. Save `B6/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Preflight overhead, action-to-durable-outcome latency, reconciliation latency under fake provider, and duplicate-effect count.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B6` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Target non-provider preflight p95 below 500 ms and scripted action completion below 2 seconds. Require zero duplicate effects across 100 retry/crash trials. Existing draft path follows the B0 regression rule. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** The operator reviews the changed interaction before merge.

- [ ] Save screenshot evidence of success, changed input, and failure states from the headless browser.
- [ ] Save a 30 to 60 second video from the isolated runner and post it with the operator review request.
- [ ] Stop at merge-ready until the operator accepts the interaction.

**Merge.**

- [ ] Record a clean independent verdict at the exact B6 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Close the user-facing feedback loop and release the vertical slice (B7)

**Depends on.** B1 through B6.

**Files.**

- [ ] Update the relevant Paper boards first, then `docs/design/*-spec.md`, then `apps/web/src/` and shared UI only as designed.
- [ ] Create `apps/web/e2e/specs/brain.spec.ts` with headless user flows.
- [ ] Edit Brain evidence reporting, focused CI jobs, operational runbooks, and `apps/docs/` to match delivered behavior.

**Build.**

- [ ] Design the smallest Knowledge/Ask/Needs attention flow in Paper. Expose provenance, freshness, disagreements, correction, and ownership without exposing infrastructure details.
- [ ] Implement one complete launch/customer workflow using real HTTP and workers with controlled source/model providers.
- [ ] Add recovery controls for retryable maintenance, unassigned reviews, and unknown action outcomes. Present blocked and unavailable states without claiming success.
- [ ] Run the same fixture through Avazal and an external MCP client. Retain identical expected evidence and durable outcomes.
- [ ] Before internal enablement, record a real-provider smoke and accepted live-model evaluation for the exact connector, model, prompt, and tool versions. Disable unproven capabilities or label the cohort sandbox-only. Define rollback by disabling model writers/actions while preserving reads/history.

**You see.**

- [ ] A user asks, reviews evidence, corrects the brain, observes an upstream change, and gets an updated draft through one understandable workflow. Save the successful public response and durable state assertion.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Run focused UI/domain tests, all Brain integration tests, and repository checks. Run `E2E_WEB_MODE=production bun run test:e2e -- brain.spec.ts` against a production web build.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `inherit-parent` at the PR head, scheduled within available concurrency.

- [ ] Lane 1. Regression lane against trunk. Run existing chat and navigation at trunk/head, then complete the new Brain workflow; assert no existing-flow regression. Save `B7/lane-1/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 2. Create and read a document through the UI; assert persisted revision and provenance match the API. Save `B7/lane-2/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 3. Ask about affected customers; assert exact qualifying accounts and cited launch evidence. Save `B7/lane-3/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 4. Inspect conflicting views; assert proposals and adopted decisions remain distinguishable. Save `B7/lane-4/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 5. Correct an interpretation; rerun consolidation and assert the correction persists in UI and MCP. Save `B7/lane-5/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 6. Change source data; assert stale state appears before refresh and updated evidence after refresh. Save `B7/lane-6/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 7. Transfer a review owner; assert the new owner receives actionable work with preserved history. Save `B7/lane-7/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 8. Disconnect the provider; assert an intelligible unavailable state without a false empty answer. Save `B7/lane-8/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 9. Simulate action timeout; assert unknown outcome remains visible until reconciled exactly once. Save `B7/lane-9/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.
- [ ] Lane 10. Use keyboard navigation and light/dark modes at narrow/wide widths; assert readable evidence, accessible controls, and no unbounded layout shifts. Save `B7/lane-10/receipt.json`. Pass when the stated assertions hold and the evidence follows the boot recipe.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Question-to-evidence and correction-to-visible latency, page layout shift, source-change visibility, and existing chat navigation p95.
- [ ] Probe. Run the fixed-version B0 benchmark driver with `--stage B7` from a fixed harness checkout against independently built trunk/head servers. Alternate shared-endpoint probes, five warmups and 30 measured runs per side. Run new-feature probes on head only. Export every sample with driver and application SHAs.
- [ ] Baseline. Record trunk values before head. If trunk lacks the feature, record that absence and measure an existing shared endpoint on both; measure new work and its end state against the absolute budgets separately.
- [ ] Rule. Target scripted question-to-evidence below 3 seconds and correction-to-visible below 1 second. Require no unexpected layout shift in fixed-fixture transitions; existing navigation fails at both greater than 20% and 50 ms regression. Measure live model latency separately. These are proposed acceptance budgets, not measured results. Record hardware, fixture size, cold/warm mode, and any approved budget change before the head run. Do not compare unlike scenarios by ratio.

**Review gate.** The operator reviews the changed interaction before merge.

- [ ] Save screenshot evidence of success, changed input, and failure states from the headless browser.
- [ ] Save a 30 to 60 second video from the isolated runner and post it with the operator review request.
- [ ] Stop at merge-ready until the operator accepts the interaction.

**Merge.**

- [ ] Record a clean independent verdict at the exact B7 head SHA with all required evidence.
- [ ] Resolve CI and reviewer findings; preserve the evidence-to-SHA mapping after any rebase.
- [ ] Append to the verified stack. Charlie lands this PR after its parents.

## Close the program

- [ ] Verify every phase has its evidence bundle, current verdict, and resolved review gate.
- [ ] Run the launch/customer workflow through HTTP, MCP, and the headless UI at the stack tip.
- [ ] Replay deletion, correction, invalidation, uncertain action, and restart cases at the final SHA.
- [ ] Publish the stack links, exact SHAs, measured budgets, model-eval scores, remaining limitations, and rollback instructions.
- [ ] Keep the architecture and public docs consistent with shipped capabilities. Do not claim provider support from a fake-only result.

## Appendix A. Prototype evidence

Repository inspection was performed at `54663a7f549fc2005944564c4106bad916378e54` on `main`. No implementation branch, benchmark, or runtime prototype was created in this planning turn. No runtime test is claimed as passed.

The checkout declares `context/effect` in `.gitmodules`, but the directory is absent. Root resolution of `effect`, `better-auth`, and `@playwright/test` failed. The catalog pins Effect 3.22.3 and Better Auth 1.6.33. Official Effect v3 documentation was consulted as fallback. Verify pinned installed source during B0; do not silently import Effect 4 patterns.

The following executable decisions remain mandatory gates before dependent implementation.

| Probe | Phase | Evidence to retain | Decision rule |
| --- | --- | --- | --- |
| Effect trace capture and cross-queue causality | B0 | Minimal request/job trace and redaction test | Choose a compatible exporter layer only after actual spans and links are captured |
| Encrypted object revision commit | B1 | S3 ciphertext, committed metadata, conflict and queue-failure receipts | Require recoverable durable work and one current head |
| Blind-index retrieval quality/cost | B2 | Labeled lexical questions and timings | Add semantic retrieval only for demonstrated failures, with an explicit encryption design |
| Real CRM capabilities | B2 | Provider contract results and pagination ledger | Claim completeness only where the provider proves it; identify the actual pilot CRM before production enablement |
| OAuth provider plus MCP compatibility | B5 | Login, consent, token, revocation, and real client receipts | Use the supported Better Auth integration at a compatible pin; isolate any auth upgrade |
| Native source extraction and updates | B2/B6 | Original, extracted view, and provider mutation result | Keep unsupported formats read-only; never assume Markdown round-trips rich source content |

These are first-phase experiments with explicit stop conditions. Architecture choices that depend on their results remain provisional until the receipts exist.

## Appendix B. Alternatives rejected

- A new auth or RBAC engine duplicates Better Auth. Extend `org-permissions.ts` and reference existing identity tables.
- A compulsory entity/claim ontology adds migrations before the team understands its knowledge. Keep source references and dependencies explicit, with open content kinds.
- A single enormous memory file obscures scope, corrections, and concurrent edits. Use small managed notes and scoped summaries.
- Copying all CRM data creates an unnecessary synchronization obligation. Query live and retain selected observations or snapshots deliberately.
- A queue send after a successful DB commit can lose work on a crash. Commit durable work in the same transaction and dispatch later.
- Treating SQS FIFO deduplication as exactly-once execution fails outside its delivery window and during external timeouts. Use durable operation identity and preconditions.
- Plaintext full-text indexes bypass the current application-level encryption design. Start with existing blind indexing and test its limits.
- A separate vector store, graph store, workflow engine, filesystem service, and connector framework would create several new operational systems before the first useful workflow.
- Whole-company sandbox mounts are unnecessary for read/search/query. Add scoped computation only when an actual task needs it.
- A nightly model rewrite cannot provide immediate freshness or resolve authority. Combine deterministic invalidation, read-time checks, and bounded reconciliation.
- A model-only judge cannot prove idempotency, exact membership, or authorization. Assert those against durable state and controlled provider ledgers.

## Appendix C. Risks

| Risk | Lands in | Required response |
| --- | --- | --- |
| Source changes while a model generates | B3/B4 | Compare target head and dependency generations in the publication transaction |
| Missing dependencies in agent output | B4 | Capture tool-read evidence server-side; require source references; do not claim complete lineage for imported external summaries |
| New matching records invalidate negative findings | B3 | Record query dependencies and conservative source generations, not only cited item IDs |
| Slow invalidation fan-out exposes a current label | B3 | Verify dependency generations during read; queued fan-out is an optimization |
| Cycles or repeated derived summaries amplify work | B3/B4 | Deduplicate generation work, detect cycles, preserve original evidence, and bound fan-out |
| Source access changes after enqueue | B1/B5 | Resolve current exact membership/source grant at execution and publication |
| Better Auth does not implement source ACLs | B1/B2 | Reuse existing viewer/grant services; organization role alone never opens a private source |
| Existing E2E cleanup discards useful logs | B0 | Copy redacted artifacts before cleanup; assert retention on deliberate failures |
| Existing spans do not imply exported traces | B0 | Add and test an actual tracer/export path plus async causal context |
| Live model or provider cost makes local feedback slow | B0/B4 | Default to scripted models and protocol fakes; run paid evaluations separately |
| Unknown upstream action result cannot be reconciled | B6 | Hold the outcome for resolution; never advertise automatic exactly-once behavior |
| New package extends key lifecycle incorrectly | B1 | Include rotation, destroyed-scope, and restore-drill coverage before rollout |
| UI state differs from architecture notes | B7 | Update Paper first, then design specs and implementation |
| Missing control-ui/control-cli plugin | B0/B7 | Use existing headless Playwright and direct public protocol drivers; retain actual artifacts, not agent assertions |

The model named by the Poteto adapter is unavailable in this toolset. Planning used inherited-model explorers. Future verification lanes use the available inherited model and record that limitation. Distinct scenario coverage and deterministic assertions remain mandatory; model diversity is not claimed.

## Appendix D. Links and reading list

### Existing implementation anchors

| Concern | Read before editing |
| --- | --- |
| Auth configuration and connection credentials | [auth.ts](../../packages/auth/src/auth.ts), [connections.ts](../../packages/auth/src/connections/connections.ts) |
| Shared RBAC and resolved principal | [org-permissions.ts](../../packages/schema/src/access/org-permissions.ts), [principal.ts](../../packages/schema/src/principal.ts), [permit.ts](../../apps/server/src/http/permit.ts) |
| Current membership and departures | [membership.ts](../../packages/auth/src/membership/membership.ts), [member-lifecycle.ts](../../packages/auth/src/membership/member-lifecycle.ts), [member-accounts-live.ts](../../apps/server/src/member-accounts-live.ts) |
| Source-specific visibility | [viewer.ts](../../packages/chat/src/repositories/db/viewer.ts), [chat-lookups.ts](../../packages/chat/src/repositories/chat-lookups.ts) |
| HTTP contracts and composition | [avazal-api.ts](../../packages/schema/src/api/avazal-api.ts), [api.ts](../../apps/server/src/routes/api.ts), [app.ts](../../apps/server/src/app.ts) |
| Storage and encryption | [client.ts](../../packages/db/src/client.ts), [cipher.ts](../../packages/crypto/src/sealing/cipher.ts), [S3 attachments](../../packages/mail/src/services/attachments/s3-attachment-store.ts), [sealed registry](../../apps/server/src/keys/repositories/sealed-registry.ts) |
| Encrypted search | [blind-index.ts](../../packages/crypto/src/blind/blind-index.ts), [search.ts](../../packages/chat/src/repositories/search/search.ts), [chat-search.ts](../../packages/chat-sync/src/services/chat-search.ts) |
| Jobs and scoped workers | [job-queue.ts](../../packages/jobs/src/job-queue.ts), [worker-live.ts](../../apps/server/src/worker/worker-live.ts), [local-schedules.ts](../../apps/server/src/worker/local-schedules.ts) |
| Source reconciliation | [sync-runner.ts](../../packages/google-sync/src/services/sync-runner.ts), [ingest.ts](../../packages/chat-sync/src/services/ingest/ingest.ts) |
| Existing draft revalidation | [proposal-checks.ts](../../packages/ai/src/services/scheduling/proposal-checks.ts), [scripted model](../../packages/ai/src/services/drafts/draft-model-scripted.ts) |
| Test fixtures | [effect-test.ts](../../packages/testing/src/effect-test.ts), [test-database.ts](../../packages/testing/src/test-database.ts), [test-bucket.ts](../../packages/testing/src/aws/test-bucket.ts), [auth-session.ts](../../packages/testing/src/auth-session.ts) |
| Integration and E2E | [worker-harness.ts](../../apps/server/tests/worker/worker-harness.ts), [api-client.ts](../../apps/server/tests/api-client.ts), [stack.sh](../../apps/web/e2e/stack.sh), [CI](../../.github/workflows/ci.yml) |
| Trace and logging foundations | [error-envelope.ts](../../apps/server/src/http/error-envelope.ts), [log-redaction.ts](../../packages/crypto/src/log-redaction.ts) |

Current gaps are explicit. `jev-memory.ts` is a fake model client, not company memory. `apps/docs/mcp.mdx` describes a transport/auth product that was not found in runtime code. Existing CI gates check/build/typecheck/unit tests but not the complete integration and E2E suites. The queue restart test recreates a queue; it does not prove worker-process crash recovery.

### Keep Effect services narrow

Start with one new domain package, `packages/brain`. Keep shared wire contracts in `packages/schema`, database schemas/migrations in `packages/db`, authentication in `packages/auth`, and HTTP/MCP adapters in `apps/server`.

Use these boundaries only as their behavior lands.

| Service | Owns | Must not own |
| --- | --- | --- |
| BrainKnowledge | Read/write revisions, resolve identity, publication rules | Provider login, model prompts |
| BrainBlobStore | Encrypted object operations and object references | Business authority or DB head selection |
| BrainSources | Capability discovery and registered source adapters | A universal CRM/customer ontology |
| BrainRetrieval | Search/query composition, coverage, result references | Silent background publication |
| BrainMaintenance | Observation generations, invalidation, leases, scheduled repair | Model-created organizational authority |
| BrainMemoryModel | Typed candidate/revision proposals from bounded evidence | Direct DB/S3/provider mutations |
| BrainActions | Preconditions, durable action attempts, reconciliation | Duplicate sender infrastructure |

Implement services with `Context.Tag` and concrete `Layer` values. Use `Layer.scoped` or `Effect.scoped` for owned resources, `Config` for configuration, and `Clock` for current time. Use `Effect.gen` for branching/sequencing and `.pipe` for spans, annotations, retries, and composition.

Define Schema values first and derive types. Use tagged outcomes for conflict, unsupported capability, incomplete result, missing source, and unknown external outcome. Do not translate these into empty arrays or successful no-ops.

Keep network, S3, and model work outside database transactions. The publication transaction locks observed source/dependency rows in a deterministic order, validates their generations, and advances the target with an expected-head compare-and-swap. Source-advance transactions must respect those same locks. A read-then-compare under READ COMMITTED alone is insufficient. Verify races with explicit test barriers; SERIALIZABLE with bounded retry is an alternative if locking becomes more complex.

Use DB leases/fencing and idempotency constraints for distributed correctness; an in-process Ref is not a lock across workers. For read-time freshness, validate the transitive dependency closure against a consistent metadata snapshot. Never mark a dependent current solely because an intermediate document head stayed unchanged. A copied lineage index can optimize this later, but must preserve the same result.

The repository Effect skill includes unrelated trading-domain rules. Those do not apply to Brain. The service, schema, time, scope, and tracing rules do.

### Define only the data the lifecycle needs

Proposed table families are `brain_items`, `brain_revisions`, `brain_dependencies`, `brain_source_observations`, `brain_work`, `brain_corrections`, and later review/action records. Introduce each only when a phase consumes it.

An item has a stable organization-scoped ID and a head revision. A revision references immutable ciphertext, media type, evidence, actor, and timestamps. Store protected titles and content-derived fields through existing encryption helpers. A path is a mutable view, not identity.

Keep content-effective time, observation time, validation time, and review deadline separate. Keep authority, disagreement, freshness, and lifecycle separate. Define flexible content kinds with strings/templates rather than a migration per document type.

A dependency identifies either an item/revision or a versioned query plus a source generation. Store the observations used by a proposed publication. Source generations make negative queries and new matching records invalidatable.

A durable work row includes logical operation identity, expected revision/generation, sponsor or explicit system purpose, attempt, lease/fence, and next run time. Commit it with the state it announces. Queue messages refer to durable work rather than carrying authoritative mutable state.

### Keep Better Auth authoritative

Extend `packages/schema/src/access/org-permissions.ts` for Brain capabilities and reuse the organization plugin configuration. Do not create another role or member model.

Resource ownership is separate from organization RBAC. A decision owner references an existing member/team identity and determines who can adopt that decision; an organization capability alone does not settle conflicting opinions.

Browser requests use `AuthenticationLive` and `CurrentMember`. Background jobs and external delegations use exact `Membership.lookup`. The UI-oriented `resolve` path can heal active organization selection and must not move a fixed-org machine grant.

Use existing connection credential services and provider-specific viewer checks. Delegation only narrows current authority. Persist sponsor/scope/expiry/revocation, not an indefinitely trusted copy of a role.

Official [Better Auth OAuth provider documentation](https://better-auth.com/docs/plugins/oauth-provider) describes delegated authorization, PKCE, resource-bound access, and MCP composition. Its [API-key documentation](https://better-auth.com/docs/plugins/api-key) offers a separate machine-access option. These current docs do not prove compatibility with the repository pin; B5 must establish it.

### Make traces explain durable outcomes

Use stable spans such as `BrainKnowledge.commit`, `BrainSources.query`, `BrainMaintenance.invalidate`, `BrainMemory.reconcile`, and `BrainActions.execute`. Add one span to each exported service method.

Allowlist organization, item/revision, logical operation, job/attempt, source-generation, and outcome/reason fields. Do not export document bodies, prompts, raw search terms, credentials, or provider payloads. Existing log redaction does not automatically sanitize span attributes.

Propagate causal context across HTTP and SQS. Use span links for delayed or fan-in work. Retain durable operation/run IDs independently of tracing, sampling, or collector availability. A missing collector must not prevent a valid commit.

Assert causal invariants rather than a brittle full trace snapshot. A published revision must reference validated observations; a duplicate delivery must cause at most one committed transition; a stale proposal must show a rejection reason; a provider retry must retain logical action identity.

Retain a manifest with head/base SHA, fixture version/seed, command, environment, scenario status, sanitized response, provider call ledger, state assertions, trace IDs, timings, and actual screenshots when relevant. The trace explains execution; durable state proves the result.

Official Effect v3 [Layers](https://effect.website/docs/v3/requirements-management/layers) and [Tracing](https://effect.website/docs/v3/observability/tracing) document the relevant runtime patterns.

### Close the feedback loop at three speeds

During development, run pure transition tests and one deterministic scenario for the changed behavior. Use TestClock and synchronization barriers rather than race sleeps.

At each vertical slice, run real Postgres, S3, SQS, public HTTP, and scripted providers/models. Retain evidence on success and failure. The in-process API client is useful integration coverage but does not replace the listening-server lane.

At release, run full headless user workflows, actual MCP transport, worker-kill recovery, and the labeled model-quality evaluation. Fake-provider proof establishes system behavior. A separately recorded real-provider smoke establishes the adapter's actual compatibility.

The current commands are `bun run check`, `bun run typecheck`, `bun run knip`, `bun run test`, `bun run test:integration`, and `bun run test:e2e -- <spec>`. `verify:brain`, `bench:brain`, and `eval:brain` are proposed additions, not available commands today.

### Apply the planning skills without adding infrastructure

Read `how` before each cross-package phase. Use independent adversarial review for B1 publication, B3 invalidation, B5 delegation, and B6 unknown-action handling. Keep the decision trail with each phase's evidence.

Sequence Work into Verifiable Units puts the runnable proof at each boundary. Prove It Works requires real public requests and durable outcomes instead of compilation alone. The plan's checker validates structure only; it does not prove any unimplemented behavior.
