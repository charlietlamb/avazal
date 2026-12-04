---
name: effect
description: Avazal's Effect conventions for backend services, layers, schemas, configuration, HTTP, and tests.
---

# Effect

- Check nearby Avazal code and the installed Effect source before introducing a pattern. Use `Context.Tag` and `Layer` for service boundaries, scope owned resources, and prefer Effect's Config, Clock and retry/scheduling primitives.
- Define contracts at boundaries with Effect Schema and derive TypeScript types from them. Put shared HTTP contracts in `packages/schema`; keep handlers thin and domain behavior in services.
- Add a clear span to exported service operations. Annotate logs with non-secret identifiers only; never log tokens, authorization headers or secret payloads.
- Use the [composition guide](../effect-composition/SKILL.md) for generator versus pipe decisions.
