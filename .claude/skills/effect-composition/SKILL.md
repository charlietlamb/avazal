---
name: effect-composition
description: Use when writing or reviewing Effect TypeScript code and deciding between Effect.gen/yield* and pipe-based composition. Applies to service business logic, dependency access, branching, sequential operations, error handling, tracing, layer building, and simple transforms. Replaces the former effect-best-practises skill.
---

# Effect Composition

Use both `Effect.gen` and `.pipe`; choose the shape that lets someone new to Effect read the main flow top to bottom.

## Rule

- Use `Effect.gen` with `yield*` for business logic.
- Use `.pipe` for composition, cross-cutting concerns, and simple transforms.

## Decision Matrix

Use `Effect.gen` for:

- injecting or retrieving dependencies
- conditional logic
- loops that yield effects
- sequential operations
- multi-step workflows
- code that would become a wall of `map`, `flatMap`, `andThen`, or `tap`

Use `.pipe` for:

- error handling
- adding tracing, spans, annotations, retries, and timeouts
- layer building
- composing services, handlers, or middleware
- simple transforms
- shaping an already-defined effect from the outside
- structured log annotations

Retrieve services in the generator, but provide their implementations at the boundary with `Effect.provide`. Compose concrete layers declaratively with `Layer.mergeAll` and `.pipe(Layer.provide(...))`; see the [server entry point](../../../apps/server/src/app.ts) and the [Effect skill](../effect/SKILL.md) for service and resource scoping conventions. Keep one or more simple transforms in `.pipe` rather than introducing a generator:

```ts
const names = users.pipe(
  Effect.map((users) => users.map((user) => user.name)),
  Effect.map((names) => names.toSorted()),
);
```

## Pattern

Apply tracing, retries, and general error recovery outside the core business flow; keep domain branches in the generator. Retry the smallest operation known to be safe to repeat, not the whole workflow. Filter to transient failures and bound attempts with a schedule. For writes, establish idempotency or confirm the original outcome before retrying an ambiguous failure. [The polling loop](../../../packages/agents/src/harness/polled.ts) is a complete example: one repeat-safe polling operation retries only on unavailable or rate-limited responses, with exponential backoff (or the bounded provider wait if longer) and at most five retries. The steady-state loop separately caps the wait between empty pages and stops on a final page.

```ts
const createCredential = (input: CreateCredentialInput) =>
  Effect.gen(function* () {
    const repo = yield* CredentialRepository;
    const clock = yield* Clock.Clock;

    if (!input.allowedHosts.length) {
      return yield* Effect.fail(new EmptyAllowedHostsError());
    }

    const now = yield* clock.currentTimeMillis;

    return yield* repo.insert({
      ...input,
      createdAt: new Date(now),
    });
  }).pipe(Effect.withSpan("CredentialService.create"));
```

## Spans And Logs

Every exported service method should have one clear span. Use `Effect.fn("Service.method")` or `Effect.withSpan("Service.method")`, not both. Use stable names:

- `CredentialService.create`
- `AgentSessionService.create`
- `BrokerService.fetch`
- `AuditService.record`

Add log annotations outside the business block with `.pipe(...)`. Include identifiers that help debug production incidents:

- `orgId`
- `credentialHandle`
- `credentialId`
- `sessionId`
- `agentId`
- `runId`
- `method`
- `host`
- route template, not a raw URL or query string
- `decision`
- `statusCode`
- `latencyMs`

Never log raw secrets, access tokens, refresh tokens, API keys, bearer headers, session tokens, or encrypted secret payloads.

Use logs for lifecycle events where they matter:

- credential created
- agent session created
- broker request allowed
- broker request denied
- audit event written

Keep log messages short and let annotations carry the detail.

When reviewing, read the happy path top to bottom: look for unnecessary generators, nested business callbacks, cross-cutting concerns or provisioning buried in the flow, and resources not tied to a scope.

## Avoid

Avoid turning business logic into long chains:

```ts
repo.find(id).pipe(
  Effect.flatMap((credential) =>
    credential.revoked
      ? Effect.fail(new CredentialRevokedError())
      : repo.touch(credential.id)
  ),
);
```

Prefer:

```ts
const touchCredential = (id: string) =>
  Effect.gen(function* () {
    const repo = yield* CredentialRepository;
    const credential = yield* repo.find(id);

    if (credential.revoked) {
      return yield* Effect.fail(new CredentialRevokedError());
    }

    return yield* repo.touch(credential.id);
  });
```
