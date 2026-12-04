---
name: effect
description: Avazal's Effect conventions for backend services, layers, streams, schemas, configuration, HTTP, database access, and tests.
---

# Effect

- Check nearby Avazal code and the installed Effect source (`apps/server/node_modules/effect/src`) before introducing a pattern; see the [official docs](https://effect.website/docs/) for reference. Keep persistence and integrations behind narrow `Context.Tag` services with concrete `Layer` implementations. Test through the same interfaces with test layers.
- Scope owned clients, pools, servers, and subscriptions with `Effect.scoped` and `Effect.acquireRelease`. Prefer Effect retry, `Schedule`, `Stream`, `Queue`, and `PubSub` to ad hoc loops. Use `Config` instead of reading environment variables directly, and use `Clock.currentTimeMillis` or another Effect `Clock` operation for current time instead of `Date.now()`. Constructing a `Date` from an existing value is fine.
- Use `effect/Schema`; define schemas first and decode unknown data at the edge, including external input, database or other persisted payloads, and WebSocket messages. Derive types with `typeof Contract.Type` (decoded value) and `typeof Contract.Encoded` (serialized value), not handwritten duplicates. See the [stored trigger schema](../../../packages/schema/src/ambient/triggers/sources.ts) for both forms. Prefer Effect HTTP API contracts in `packages/schema` so server and clients share request and response schemas. Keep handlers thin and domain behavior in services.
- For live read models, consume a typed stream of the relevant event family, decode before updating state, and apply authoritative facts to a scoped, service-owned `Ref` with a pure, testable reducer. Do not derive completed state from intents or raw upstream hints; the service that owns the lifecycle emits its facts. Expose narrow reads and keep operational projections out of decisions. In event pipelines, publish only the next stage’s events; do not forward terminal outcomes as work.
- Give every exported service operation one stable `Service.method` span with `Effect.fn` or `Effect.withSpan`, not both. Use `Effect.annotateLogs` for non-secret identifiers only; never log tokens, authorization headers or secret payloads, even encrypted.
- Use [Effect composition](../effect-composition/SKILL.md) for generators and pipes, [code standards](../code-standards/SKILL.md) for structure, and the [agent notes](../../../AGENTS.md) for the verification sequence.
