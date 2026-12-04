---
name: cleanup
description: Use when shrinking, simplifying, or refactoring Avazal without changing behavior.
---

# Cleanup

- Trace callers before deleting a branch, wrapper, dependency, or compatibility path. Include deployed web and desktop clients, persisted data and queued jobs, not just callers found with `rg`. Preserve behavior and copy; ask for a product decision before changing visible errors, labels, or which items a filter returns.
- Delete dead code and speculative extension points before abstracting. Collapse wrappers that only rename a call. Prefer fewer files only while each stays focused. Extract parsing, normalization, persistence, or protocol details into focused domain modules when that makes the service read top to bottom. Keep parsing and normalization pure and data-first; keep I/O and orchestration in the appropriate services and repositories.
- Keep [API registration](../../../apps/server/src/routes/api.ts) declarative. Put thin handlers in focused modules per route or cohesive domain and share contracts from `packages/schema`. Wire named layers at the [composition root](../../../apps/server/src/layers/app.ts), isolate config, and have long-running workers delegate to services. Keep domain helpers local; share only what actually crosses domains. If a sibling `../sphen` checkout is available, use it as a comparison for module shape, naming, and dependency boundaries, not for business logic.
- Prefer Effect and platform APIs to hand-rolled orchestration. Use [Effect](../effect/SKILL.md) for narrow services, concrete layers, queues, streams, retries, state ownership, and schema-derived types at boundaries. Add characterization tests before risky uncovered refactors and run the [ordered repo checks](../../../AGENTS.md) plus the [integration and end-to-end tiers](../../../docs/development/cloud-e2e.md#tiers) the behavior crosses.
- See the [November cleanup rules and examples](../../../docs/plans/codebase-cleanup.md#rules-worth-carrying-forward) for compatibility and behavior preservation, including exceptions where a smaller implementation would not be equivalent.
