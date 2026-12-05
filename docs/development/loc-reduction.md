# Handwritten code reduction

## Baseline and acceptance

Baseline: `9b790cd` (main at the start of the audit). Count nonblank lines in Git-tracked source by extension: TypeScript and JavaScript (including JSX and module variants), CSS, HTML, shell, SQL, Python, Go, Rust, Terraform, Nix, and Dockerfiles. Exclude Drizzle migrations and snapshots, generated files, lockfiles, vendored reference/skill material, prose, and binary assets. Track tests, fixtures, fakes and test harnesses separately: 397,827 implementation lines and 299,202 test/support lines. Goal: remove at least 198,914 implementation lines net. Do not count generated churn, moved code, narrower formatting, or loss of distinct test cases toward the goal.

| Area | Implementation | Test/support |
| --- | ---: | ---: |
| Web and UI | 188,705 | 110,023 |
| API server, schema and database | 80,193 | 56,437 |
| Desktop, CLI and docs tooling | 14,354 | 15,545 |
| Shared package implementations | 111,415 | 116,422 |
| Infrastructure and scripts | 3,160 | 775 |

The target is almost six times the entire desktop, UI, and release/infra implementation combined. A scan of identical cross-file blocks of at least 12 nonblank lines surfaced only 4,128 participating lines across implementation and tests. That heuristic misses semantic duplication but also counts both copies and boilerplate that should stay; it is not a savings estimate. Knip passed after Vite generated the untracked route tree. A clean Knip result is not a reason to delete code reached dynamically, public contracts, or opt-in tooling.

## Audit findings by surface

| Surface | Start here | Keep |
| --- | --- | --- |
| Browser and UI | Hoist identical named-theme tokens. Consolidate channel/thread toolbars and shared message markup where the slots match. Audit form listeners for duplicate state/ref synchronization before removing any React effects. | Persisted theme IDs, contrast, editor and scroll effects, keyboard/focus, different menus and provider affordances, and fixture routes used by QA. |
| API and schema | Use Effect's stream combinators for session-checked hints; share chat error fields and retry decoding at the boundary. Delete orphan helpers only after verifying package privacy and callability. | Cursor order, heartbeat and revocation, response tags, public descriptions, retry headers, stored preference fallbacks, old queued jobs and historical provider payloads. |
| Desktop and CLI | Share encode/send/decode wiring across desktop Slack import operations; reuse equivalent paging primitives across Slack fakes in a later PR. | Cookies, encoded vs. decoded shapes, empty responses and partial 422 rejection, IPC and update/release behavior, CLI argument grammar, desktop-only Slack failure scenarios. |
| Test harnesses and shared packages | Consolidate identical Effect test scopes and Slack E2E setup first. Then table-drive matching Ambient cases; keep property and integration oracles independent. | Live vs. test clocks, per-test resource ownership, Slack import modes, all behavior assertions and provider-specific fixtures. |
| Docs tooling and delivery | Walk the OpenAPI tree once per check using one traversal definition. Share readiness and cleanup between existing demo and E2E stacks only where lifecycle requirements match. | Byte-for-byte generated references, hermetic defaults, seeded previews, signed releases, and deploy rollback. |

The strongest evidence is duplicated plumbing, not an unused product surface large enough to deliver the target. The next larger architectural seams are channel/thread composition, task detail shells, and fixture/runtime consolidation. Measure equivalence on one slice before generalizing. A 50% forecast would require evidence that large active surfaces can share implementations without losing distinct behavior; do not budget speculative deletions against the target.

## Removal order

1. Delete unused internal paths only after checking imports, runtime registration, package exports, and invocation via scripts, config, or desktop IPC. Keep live and externally callable behavior even if an in-repo search finds no consumer.
2. Consolidate duplicate implementations at their owning boundary. Server and shared packages: prefer Effect's scoped resources, scheduling and stream primitives where they match current behavior; derive types at the schema boundary. Web: remove effects that duplicate render data or event handling, not subscriptions, focus management or cleanup. This repository is React and Effect TypeScript, not Svelte.
3. Reuse test harnesses and fixtures when the tested configuration is identical. Preserve each assertion, route, auth principal, provider shape, replay condition and failure path. Report any test/support savings separately.
4. Recount at each PR tip. Rewrites whose estimated savings depend on removing a feature, compatibility contract, integration seam, or coverage need a separate product decision; do not convert them into silent cleanup.

## Verification and PR boundaries

- Capture the unchanged baseline before editing; rerun formatter, typecheck, Knip and unit tests on the cleaned head, plus the smallest hermetic integration and E2E tiers that exercise each changed contract. Establish whether any failure reproduces before the change.
- Keep HTTP/IPC contracts, storage schemas, migrations, feature flags and provider behavior stable. Check generated docs for exact equivalence when touching their source.
- For frontend logic check workspace navigation, keyboard/focus and desktop-sensitive behavior as applicable, with light and dark browser checks of affected surfaces. Use the desktop test harness for IPC and Slack client orchestration; no local desktop launch.
- Publish reviewable, independently testable slices. This audit is not evidence that half the code can safely be removed. Only count landed-in-the-stack, verified changes.
