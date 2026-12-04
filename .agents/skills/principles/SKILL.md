---
name: principles
description: Use when designing, reviewing, or refactoring Avazal code for open/closed design, dependency inversion, cohesion, coupling, and separation of responsibilities.
---

# Principles

## Open/closed design

- Add concrete variants as focused modules behind an existing narrow, domain-specific interface. Consumers depend on the interface, not the implementations: adding a variant should change its module and composition wiring, not central orchestration. Avazal's [provider registry](../../../packages/chat/src/ports/chat-provider.ts) keeps caller orchestration independent of the [runtime wiring](../../../apps/server/src/layers/chat-providers.ts) for Slack and the sandbox provider. A new provider ID also needs a change to the [shared ID schema](../../../packages/schema/src/chat/ids.ts). The [identity-posting tests](../../../packages/chat-sync/tests/identity-posting.test.ts) show how to pass a test provider without editing the service.
- In review, ask whether the interface has one clear purpose, whether a test can substitute an implementation without editing a production service, and whether current or near-term variants justify the seam. If adding a variant would touch more than its module and registration, prefer a small refactor over a new framework. Wait for a second or third real use case to justify a general abstraction; do not smuggle unsupported behavior in as an extension point.
- Give lifecycle facts one owner. Keep downstream stages and operator read models out of upstream decisions. In Avazal, the [event ledger design](../../../docs/ledger/architecture.md) distinguishes source events, links, and derived reads. See [Effect](../effect/SKILL.md) for implementation conventions and [code standards](../code-standards/SKILL.md#single-responsibility) for module boundaries.

## Worked example: Botcoin (historical, not Avazal code)

- A new strategy would implement `EngineStrategy` in a focused file under `apps/server/src/market/engine/strategies/` and register in that directory's `index.ts` without changing `EngineLive`. Strategies emit only alpha events, not signals, trade or hedged packages, risk decisions, or order intents. They neither inspect raw upstream payloads nor mutate execution state.
- Dry/sim execution owns order lifecycle facts from the real or simulated exchange (CLOB). Positions are a hot read model of those facts: they do not call the exchange, read order intents, or expire orders from raw market data. Sells stay reduce-only until negative inventory, margin, borrowing, and short exposure are explicitly designed.
- Operators get a focused read model behind a small service. It may group and summarize events without introducing UI concerns into execution, risk, or strategy. Summaries are not sources of trading truth and never feed back into order creation. See the [historical event pipeline](../effect/event-pipeline-example.md) for the stage-by-stage example.
