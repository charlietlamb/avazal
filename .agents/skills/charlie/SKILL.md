---
name: charlie
description: Avazal's frontend standards for React, TypeScript, components, hooks, forms, and server state.
---

# Charlie frontend standards

- Rarely use `useEffect`: reserve it for external synchronization that cannot live elsewhere. Derive state during render, handle interactions in event handlers, and never fetch client data or coordinate mutations in a raw effect. A custom hook can encapsulate real synchronization; it does not justify an unnecessary effect. See [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect).
- Use TanStack Form for validation, field and submission state; don't build a form engine from scattered `useState` calls. Use [TanStack Query](../../../.claude/skills/tanstack-query-best-practices/SKILL.md) for server data, caching, prefetching, mutations, invalidation, and loading/error states. Follow the [dialog error policy](../../../docs/design/dialogs-spec.md): report failures inline in the open dialog or through the shared toast, not both.
- Keep one meaningful component per file. Group related local state and move complex orchestration out of rendering into hooks with typed inputs and outputs. Remove dead branches, duplicate state, needless wrappers, stale helpers, and unused props as you work. Share typed helpers, hooks, or components for genuinely shared behavior; prefer clear names, short functions, and direct returns over nested ternaries.
- Use `useMemo` only for expensive work or required referential stability, not simple expressions. For re-render or loading problems, follow [page performance](../page-performance/SKILL.md).
- Use the [composition patterns](../composition-patterns/SKILL.md): compound parts with a narrow provider `state` / `actions` / `meta` interface, explicit variants over boolean modes, and children over `renderX` props. In React 19, pass `ref` as a prop and prefer `use(Context)` over `useContext(Context)`; `use` can also be called conditionally. Shared primitives live in `packages/ui`; apps compose them.
- Reuse [shadcn](../../../.claude/skills/shadcn/SKILL.md) and shared primitives with accessible markup; use `cn` instead of hand-built class strings. Follow [DESIGN.md](../../../DESIGN.md) and use [design engineering](../design-engineer/SKILL.md) and [Mobbin references](../../../.claude/skills/references/SKILL.md) for new patterns.
