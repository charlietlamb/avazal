# Event pipelines and read models: historical Botcoin example

This illustrates event ownership and terminal outcomes; these are not Avazal event names or trading requirements. See also [the Principles worked example](../../../.agents/skills/principles/SKILL.md#worked-example-botcoin-historical-not-avazal-code).

- Each service consumed the typed stream for its upstream family and published only its own stage’s output: `alpha` → `signal` → `trade`; `TradePackageCreated` went to `risk`; only accepted or adjusted risk packages became individual `intent` events. `NoTradePackage` was terminal and never reached risk or intent.
- Position tracking projected only dry/sim execution facts. A schema-backed execution substream decoded facts before a pure reducer updated a service-owned `Ref`. Positions did not query the exchange (CLOB), read order intents, or expire orders from raw market data: execution alone emitted `ExecutionOrderExpired`.
- The long-only model kept sales reduce-only. Negative inventory, margin, borrowing, and short exposure needed their own design, not assumptions smuggled into a projection.
