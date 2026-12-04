---
name: principles
description: Use when designing, reviewing, or refactoring Avazal code for extensibility, coupling, and separation of responsibilities.
---

# Principles

- Add concrete variants as focused modules behind narrow, domain-specific interfaces. Only wiring at the composition root should change outside the new module, not the orchestration. See the [chat provider registration](../../../apps/server/src/layers/chat-providers.ts), where Slack and the sandbox provider are wired separately from their consumers.
- Ask whether tests can substitute an implementation without editing production services, whether the interface has one clear purpose, and whether adding a variant would touch anything besides its module and registration. Prefer a small refactor until a second or third real use case justifies a framework. Do not smuggle unsupported behavior in as a speculative extension point.
- Assign a single owner for lifecycle facts and keep downstream stages and read models out of upstream decisions. For example, in the former Botcoin design, `EngineStrategy` emitted only alpha events, not signals, trade packages, hedges, risk decisions, or order intents; it neither inspected raw upstream payloads nor mutated execution state. A new strategy changed the registry, not `EngineLive`. Execution owned order lifecycle facts; positions projected those facts without querying the exchange, acting on intents, or expiring orders from market ticks. Sell behavior stayed reduce-only until shorting, margin, and borrow were explicitly designed. Operator visibility belonged in another read model, never a source of trading truth. See [Effect's read model rules](../effect/SKILL.md) for the Avazal pattern.
