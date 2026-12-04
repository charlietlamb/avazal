---
name: cleanup
description: Use when shrinking, simplifying, or refactoring Avazal without changing behavior.
---

# Cleanup

## Preserve behavior

- Start with `rg` to trace callers, including exports, config, and worker registration. For every cleanup, preserve the HTTP contracts used by deployed web and installed desktop clients, queued job payload formats, persisted data, sealed content and encryption formats, and Slack/Google scopes. A missing in-tree caller is not proof that a boundary is unused. No database renames, drops, or data-loss migrations as cleanup.
- Keep UI behavior and copy unchanged. Get a product decision before adding or removing notices, changing labels, or changing which rows a filter returns. Coordinate with concurrent work and land overlapping changes in small, independent steps.

## Simplify the shape

- Delete dead files, functions, branches, dependencies, and speculative extension points before abstracting. Collapse a wrapper that only renames a call, but keep a boundary that controls dependencies or preserves distinct behavior. Extract only if it makes the main flow clearer. Prefer fewer files only while each stays focused: put pure, data-first parsing and normalization in domain helpers, persistence in repositories, and contracts in schema modules so the service reads top to bottom as orchestration.
- Keep [API registration](../../../apps/server/src/routes/api.ts) declarative. Put thin handlers in focused [route modules](../../../apps/server/src/routes), one per distinct route or cohesive domain; keep business logic in services and shared server/client contracts in `packages/schema`. Wire named layers at the [composition root](../../../apps/server/src/layers/app.ts), isolate config, and have [long-running workers](../../../apps/server/src/worker) delegate to services. Keep domain helpers, including protocol handling, local; reserve shared `lib/` code for responsibilities that actually cross domains.
- If `../sphen` is available, compare its thin `api/handlers/`, named layers in `app.ts`, and focused domain `service.ts`, `config.ts`, and `program.ts` modules. Copy the module shape, naming discipline, and dependency boundaries, not its business logic or directory paths.
- Prefer existing Effect and platform APIs over hand-rolled orchestration. Follow [Effect](../effect/SKILL.md) for narrow tags and concrete layers, queues, streams, retries, and service-owned state. Define schemas first and decode unknown data at the boundary; derive types from the schemas and keep encoded versus decoded forms distinct. See [code standards](../code-standards/SKILL.md) for where to split.

## Prove equivalence

Add characterization tests before risky uncovered refactors. Run the [ordered repo checks](../../../AGENTS.md) and the [integration and end-to-end tiers](../../../docs/development/cloud-e2e.md#tiers) the change crosses. Before sign-off, recheck dead code, transport/service separation, schema ownership, and whether each file has one obvious responsibility. The [November examples](../../../docs/plans/codebase-cleanup.md#rules-worth-carrying-forward) show where a smaller implementation was not equivalent.
