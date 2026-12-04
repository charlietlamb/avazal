---
name: effect
description: Avazal's Effect conventions for backend services, layers, schemas, configuration, HTTP, and tests.
---

# Effect

- Check nearby Avazal code and the installed Effect source (`apps/server/node_modules/effect/src`) before introducing a pattern; see the [official docs](https://effect.website/docs/) for reference. Keep persistence and integrations behind narrow `Context.Tag` services with concrete `Layer` implementations. Test through the same interfaces with test layers.
- Scope owned clients, pools, servers, and subscriptions with `Effect.scoped` and `Effect.acquireRelease`. Prefer Effect retry, `Schedule`, and `Stream` to ad hoc loops. Use `Config` instead of reading environment variables directly, and use `Clock.currentTimeMillis` or another Effect `Clock` operation for current time instead of `Date.now()`. Constructing a `Date` from an existing value is fine.
- Decode unknown data at the boundary with Effect Schema. Derive types with `typeof Contract.Type` (validated value) and `typeof Contract.Encoded` (wire value), not handwritten duplicates. Put shared HTTP contracts in `packages/schema`; keep handlers thin and domain behavior in services.
- For live read models, consume typed events into a scoped, service-owned `Ref` using a pure reducer. Expose narrow reads and keep the projection out of decision-making services.
- Give every exported service operation one stable `Service.method` span with `Effect.fn` or `Effect.withSpan`, not both. Use `Effect.annotateLogs` for non-secret identifiers only; never log tokens, authorization headers or secret payloads, even encrypted.
- Use [Effect composition](../effect-composition/SKILL.md) for generators and pipes and [code standards](../code-standards/SKILL.md) for structure and checks.
