# Event pipelines and read models: historical Botcoin example

This illustrates event ownership and terminal outcomes; these are not Avazal event names or trading requirements. See also [the Principles worked example](../../../.agents/skills/principles/SKILL.md#worked-example-botcoin-historical-not-avazal-code).

- Each service consumed the typed stream for its upstream family and published only its own stage’s output: `alpha` → `signal` → `trade`; `TradePackageCreated` went to `risk`; only accepted or adjusted risk packages became individual `intent` events. `NoTradePackage` was terminal and never reached risk or intent.
- Position tracking was meant to project only dry/sim execution facts. Prefer a schema-backed execution substream: decode facts before applying a pure reducer to a service-owned `Ref`. Do not query the exchange (CLOB), read order intents, or expire orders from raw market data in the projection: execution alone owns `ExecutionOrderExpired`.
- The long-only model kept sales reduce-only. Negative inventory, margin, borrowing, and short exposure needed their own design, not assumptions smuggled into a projection.
