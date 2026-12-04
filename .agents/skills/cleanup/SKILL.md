---
name: cleanup
description: Simplify Avazal code without changing behavior.
---

# Cleanup

- Trace callers before deleting a branch, wrapper, dependency, or compatibility path. Include deployed clients and persisted payloads, not just callers in the current checkout.
- Delete dead branches and speculative extension points before abstracting. Collapse wrappers that only rename a call. Split by responsibility and extract helpers only when they make the caller easier to follow; use pure, data-first functions for parsing and normalization, apart from orchestration.
- Keep [API registration](../../../apps/server/src/routes/api.ts) declarative. Move handler bodies into focused modules by route or cohesive domain; keep them thin. Wire named layers at the composition root, keep config in small modules, and have long-running workers delegate to services. Prefer `Queue` or `PubSub` to custom async handoffs. Use [Effect](../effect/SKILL.md) for schemas and resource ownership and [code standards](../code-standards/SKILL.md#validation) for structure and checks.
