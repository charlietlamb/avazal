---
name: charlie
description: Avazal's frontend standards for React, TypeScript, components, hooks, forms, and server state.
---

# Charlie frontend standards

- Rarely use `useEffect`: reserve it for external synchronization that cannot live elsewhere. Derive state during render, handle interactions in event handlers, and never fetch client data or coordinate mutations in a raw effect.
- Use TanStack Form for validation, field and submission state; don't build a form engine from scattered `useState` calls. Use [TanStack Query](../../../.claude/skills/tanstack-query-best-practices/SKILL.md) for server data, caching, mutations, invalidation, and loading/error states.
- Keep one meaningful component per file. Group related local state and move complex orchestration out of rendering into hooks with typed inputs and outputs. Remove dead branches, duplicate state, needless wrappers, stale helpers, and unused props as you work. Share typed helpers, hooks, or components for genuinely shared behavior; prefer clear names, short functions, and direct returns.
- Use `useMemo` only for expensive work or required referential stability, not simple expressions. For re-render or loading problems, follow [page performance](../page-performance/SKILL.md).
- Use the [composition patterns](../composition-patterns/SKILL.md): compound parts with a narrow provider `state` / `actions` / `meta` interface, explicit variants over boolean modes, and children over `renderX` props. Prefer React 19 `use()` over `useContext()` for new context consumers. Shared primitives live in `packages/ui`; apps compose them.
- Reuse [shadcn](../../../.claude/skills/shadcn/SKILL.md) and shared primitives before custom markup; use `cn` instead of hand-built class strings. Follow [DESIGN.md](../../../DESIGN.md) for product UI.
