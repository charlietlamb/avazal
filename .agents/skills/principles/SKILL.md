---
name: principles
description: Use when designing, reviewing, or refactoring Avazal code for open/closed design, cohesion, coupling, and separation of responsibilities.
---

# Principles

- Add concrete variants as focused modules behind narrow, domain-specific interfaces. Only wiring at the composition root should change outside the new module, not the orchestration. See the [chat provider registration](../../../apps/server/src/layers/chat-providers.ts), where Slack and the sandbox provider are wired separately from their consumers.
- Ask whether tests can substitute an implementation without editing production services, whether the interface has one clear purpose, and whether adding a variant would touch anything besides its module and registration. Prefer a small refactor until a second or third real use case justifies a framework. Do not smuggle unsupported behavior in as a speculative extension point.
- Give lifecycle facts one owner. Keep downstream stages and operator read models out of upstream decisions. See [Effect](../effect/SKILL.md) for Avazal's read-model pattern and [code standards](../code-standards/SKILL.md) for module boundaries.

## Worked example: Botcoin (historical, not Avazal code)

- A new strategy implemented `EngineStrategy` in its own module and was added to `strategies/index.ts` without changing `EngineLive`. Strategies emitted only alpha events, not signals, trade packages, hedges, risk decisions, or order intents. They neither inspected raw upstream payloads nor mutated execution state.
- Dry/sim execution owned order lifecycle facts from the real or simulated exchange. Positions were a hot read model of those facts, not a client of the exchange, a consumer of intents, or an order expiration policy. Sell behavior stayed reduce-only; negative inventory, margin, borrowing, and short exposure needed their own design.
- Operators got a focused read model and a small service. It could group and summarize events without introducing UI concerns into execution, risk, or strategy, or feeding summaries back into order creation.
