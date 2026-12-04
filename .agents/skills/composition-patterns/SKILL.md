---
name: vercel-composition-patterns
description:
  React composition patterns that scale. Use when refactoring components with
  boolean prop proliferation, building flexible component libraries, or
  designing reusable APIs. Triggers on tasks involving compound components,
  render props, context providers, component architecture, or React 19 APIs.
license: MIT
metadata:
  author: vercel
  version: '1.0.0'
---

# React Composition Patterns

Composition patterns for building flexible, maintainable React components. Avoid
boolean prop proliferation by using compound components, lifting state, and
composing internals. These patterns make codebases easier for both humans and AI
agents to work with as they scale.

## When to Apply

Reference these guidelines when:

- Refactoring components with many boolean props
- Building reusable component libraries
- Designing flexible component APIs
- Reviewing component architecture
- Working with compound components or context providers

## Rule Categories by Priority

| Priority | Category                | Impact | Prefix          |
| -------- | ----------------------- | ------ | --------------- |
| 1        | Component Architecture  | HIGH   | `architecture-` |
| 2        | State Management        | MEDIUM | `state-`        |
| 3        | Implementation Patterns | MEDIUM | `patterns-`     |
| 4        | React 19 APIs           | MEDIUM | `react19-`      |

## Quick Reference

### 1. Component Architecture (HIGH)

- [Avoid boolean prop proliferation](rules/architecture-avoid-boolean-props.md) — don't add boolean props to customize
  behavior; use composition
- [Use compound components](rules/architecture-compound-components.md) — structure complex components with shared
  context

### 2. State Management (MEDIUM)

- [Decouple state from UI](rules/state-decouple-implementation.md) — the provider is the only place that knows how
  state is managed
- [Define a context interface](rules/state-context-interface.md) — define a generic interface with state, actions, meta
  for dependency injection
- [Lift state](rules/state-lift-state.md) — move state into provider components for sibling access

### 3. Implementation Patterns (MEDIUM)

- [Use explicit variants](rules/patterns-explicit-variants.md) — create explicit variant components instead of
  boolean modes
- [Prefer children to render props](rules/patterns-children-over-render-props.md) — use children for composition instead
  of renderX props

### 4. React 19 APIs (MEDIUM)

- [React 19 refs and context](rules/react19-no-forwardref.md) — pass a typed `ref` prop and read context with `use()`. Skip this rule on React 18 or earlier.

## How to Use

Follow the individual rules for the reasoning, contrasting examples, and exceptions. The files in `rules/` are the local source; upstream generates its combined `AGENTS.md` from those rules. The local rules retain the examples from the [pinned compiled guide](https://github.com/vercel-labs/agent-skills/blob/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/composition-patterns/AGENTS.md); use the local React 19 rule for the updated advice on refs and context. For React's API, see [passing data with context](https://react.dev/learn/passing-data-deeply-with-context) and [`use`](https://react.dev/reference/react/use).

For a new rule, copy the pinned upstream [rule template](https://github.com/vercel-labs/agent-skills/blob/5a37a6329fbad3666c3207392a6a7c0110e92efb/skills/composition-patterns/rules/_template.md) to `rules/<prefix>-<description>.md`. Fill in the title, impact, impact description and tags; explain why it matters and show why the incorrect and correct examples differ. Link relevant references and any exceptions. Use the [local section index](rules/_sections.md) for prefixes, order, and section impact. A rule can have a different impact from its section: **CRITICAL** prevents unmaintainable code, **HIGH** significantly improves maintainability, and **MEDIUM** improves clarity. Link the new rule above. The [metadata](metadata.json) records the version and references.
