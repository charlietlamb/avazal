---
name: charlie
description: Avazal's frontend standards for React, TypeScript, components, hooks, forms, and server state.
---

# Frontend

- Use TanStack Form for forms and TanStack Query for server state. Derive values during render and handle user actions in event handlers; effects are for synchronizing with external systems.
- Keep components focused on rendering. Extract complex state into typed hooks when that makes the component easier to read. Memoize for measured work or required identity, not simple expressions.
- Prefer compound components and explicit variants over combinations of boolean modes. Use children for composition; keep how state is managed inside the provider, with a narrow `state` / `actions` / `meta` interface where several parts need it.
- Reuse shadcn and shared `packages/ui` primitives and use `cn` for conditional classes. Follow [DESIGN.md](../../../DESIGN.md) for product UI and the query skill for cache and mutation decisions.
