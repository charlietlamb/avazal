---
name: principles
description: Use when designing, reviewing, or refactoring Avazal code for open/closed design, cohesion, coupling, and separation of responsibilities.
---

# Principles

- Add concrete variants as focused modules behind narrow, domain-specific interfaces. Only wiring at the composition root should change outside the new module, not the orchestration. See the [chat provider registration](../../../apps/server/src/layers/chat-providers.ts), where Slack and the sandbox provider are wired separately from their consumers.
- Ask whether tests can substitute an implementation without editing production services, whether the interface has one clear purpose, and whether adding a variant would touch anything besides its module and registration. Prefer a small refactor until a second or third real use case justifies a framework. Do not smuggle unsupported behavior in as a speculative extension point.
- Give lifecycle facts one owner. Keep downstream stages and operator read models out of upstream decisions. See [Effect](../effect/SKILL.md) for Avazal's read-model pattern and [code standards](../code-standards/SKILL.md) for module boundaries.

## Worked example: Botcoin (historical, not Avazal code)

- A new strategy would implement `EngineStrategy` in its own module and register in `strategies/index.ts` without changing `EngineLive`. Strategies should emit only alpha events, not signals, trade packages, hedges, risk decisions, or order intents. They should neither inspect raw upstream payloads nor mutate execution state.
- Dry/sim execution owns order lifecycle facts from the real or simulated exchange. Positions are a hot read model of those facts: they do not call the exchange, read order intents, or expire orders from raw market data. Sell behavior stays reduce-only until negative inventory, margin, borrowing, and short exposure are explicitly designed.
- Operators got a focused read model and a small service. It could group and summarize events without introducing UI concerns into execution, risk, or strategy, or feeding summaries back into order creation.
