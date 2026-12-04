---
name: cleanup
description: Simplify Avazal code without changing behavior.
---

# Cleanup

- Trace callers before deleting a branch, wrapper, dependency, or compatibility path. Include deployed clients and persisted payloads, not just callers in the current checkout.
- Delete before abstracting. Split by responsibility when it makes the main flow easier to follow; keep pure parsing and normalization apart from orchestration.
- Copy nearby Avazal patterns. Keep route handlers thin and use the [Effect skill](../effect/SKILL.md) for service boundaries, schemas, and resource ownership.
