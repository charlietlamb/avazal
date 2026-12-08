---
name: charlie
description: Strict Charlie frontend standards for React and TypeScript work. Use when building, reviewing, or refactoring frontend components, hooks, forms, state management, TanStack Query usage, or shared UI logic.
---

# Charlie

## Strict Defaults

- Use `useEffect` only to synchronize with external systems. Derive state during render, and keep event handling, forms, querying, and mutations out of effects.
- Clean up existing code when you can do it safely. Remove dead branches, duplicated state, unnecessary wrappers, stale helpers, and unused props.
- Always use TanStack Form for forms. Do not build ad hoc form state with scattered `useState` calls.
- Use TanStack Query for server state, querying, caching, mutations, invalidation, prefetching, and loading/error states.
- Avoid many `useState` calls in a component. Group related state, derive values during render, move complex state to TanStack Form or TanStack Query, or extract a custom hook.
- Use one component per file. Extract child components into their own files when they become meaningful units.
- Keep code concise. Prefer clear names, short functions, direct returns, and small components.
- Never repeat yourself. Extract shared logic into small, testable helpers, hooks, or components when the behavior is the same.
- Put complex component logic in a custom hook with typed inputs and outputs.
- Only use `useMemo` when it is clearly needed for expensive computation or referential stability. Do not memoize simple expressions by default.
- Use shadcn/ui primitives before custom UI markup; compose them with semantic tokens and accessible structure.
- Follow the `composition-patterns` skill (`.agents/skills/composition-patterns`) for every component: compound components with shared context, `state` / `actions` / `meta` provider interfaces, explicit variant components instead of boolean modes, children over `renderX` props, no `forwardRef`, `use()` over `useContext()`. Generic parts live in `packages/ui`; apps compose them.
- Use the `cn` util for className concatenation and conditional classes.

## Hard No

- No nested ternaries.
- No effects for derived state.
- No local form engines when TanStack Form fits.
- No client-side fetching with raw `useEffect`.
- No repeated copy-paste blocks.
- No large components that mix layout, querying, form handling, and business logic.
- No manual className string concatenation when `cn` is available.

## Referenced Skills

Apply these alongside this skill when relevant:

- `design-system` and its linked motion and layout guidance for Avazal UI. Apply `baseline-ui` alongside them when the runtime provides it.
- `design-engineer` for the design workflow and `references` for reference research.
- `shadcn` for component composition and styling.
- `tanstack-query-best-practices` for server state and mutation patterns.
- `vercel-react-best-practices` for React and Next.js performance.
- After frontend feature work, run React Doctor if available and inspect its diagnostics for regressions against a comparable baseline. Use `/doctor` only if it is the React Doctor command in your runtime.
