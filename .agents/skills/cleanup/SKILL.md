---
name: cleanup
description: Simplify Avazal code without changing behavior.
---

# Cleanup

- Trace callers before deleting a branch, wrapper, dependency, or compatibility path. Include deployed clients and persisted payloads, not just callers in the current checkout.
- Delete dead branches and speculative extension points before abstracting. Collapse wrappers that only rename a call. Split by responsibility when it makes the main flow easier to follow; use pure, data-first functions for parsing and normalization, apart from orchestration.
- Copy nearby Avazal patterns. Keep route handlers thin and use the [Effect skill](../effect/SKILL.md) for service boundaries, schemas, and resource ownership.
