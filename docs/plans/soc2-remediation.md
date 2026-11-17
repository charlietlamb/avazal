# SOC 2 remediation: audit log and monitoring, access, deletion

Plan for items 4, 5 and 6 of the [SOC 2 readiness audit](soc2-audit.md). It implements the matching phases of the [trust plan](trust.md) (T2 revoke and delete, T4 access log, part of T5 hardening) and replaces their file lists where they differ. Implementation status is recorded per section.

All backend work follows `.agents/skills/effect`: services are `Context.Tag` plus `Layer`, contracts are `effect/Schema` in `packages/schema` with types derived from them, time comes from `Clock`, loops are `Schedule`/`Stream`/`Effect.repeat`, every exported service method has one span, and config is `Config`. Logs and spans carry ids and counts only.

## What already exists

These pieces are reused rather than rebuilt:

- **Key destruction.** Disconnecting a mailbox or the last Slack account destroys that scope's key (`data_keys.destroyed_at`). `beforeDeleteOrganization` already destroys an org's keys (`apps/server/src/keys/repositories/organization-deletion-live.ts`), but `disableOrganizationDeletion: true` stops it ever running.
- **Provider revocation on member removal.** `MemberLifecycle.gone` calls `MemberAccounts.deactivate` (`apps/server/src/adapters/member-accounts.ts`), which disconnects each mailbox (Gmail revoke is one best-effort release step with a 15s timeout) and each chat account (`ChatDisconnect` revokes user and orphaned bot tokens at Slack). The audit doc listed Slack revocation as missing; that was wrong. What is missing is retrying a failed revoke and recording the outcome.
- **One registry of every sealed table and blob** (`SealedTablesRegistry`), used by key rotation. Purge walks the same registry, so a new sealed table is purged without extra code.
- **Job queue and schedules.** `infra/server.sh` `ensure_schedule` and `apps/server/src/worker/local-schedules.ts` with `INTERVALS`. Purge and deletion become jobs on the existing queue.
- **Permissions.** `packages/schema/src/access/org-permissions.ts` already defines `agent:manage`, `connection:*`, `share:revokeAny` and `audit:read`; `requirePermission` exists. Only billing read and chat import use it.
- **Declarative endpoint annotations.** The public API already annotates endpoints with `RequiredScope` and `Paginated` and enforces scope centrally by path (`AgentAuthentication`). Dashboard permissions use the same pattern.

## A · Audit log and monitoring (audit item 4)

**Implemented foundation:** atomic database capture of workspace security-state
changes, 400-day append-only protection and an admin-only paginated history API.
See [coverage, limitations and operations](../runbooks/workspace-audit-log.md).
This does not implement all events, queueing, exports or UI planned below.

### A1 · Event contract

`packages/schema/src/audit/audit-event.ts`:

```ts
export const AuditActor = Schema.Union(
  Schema.TaggedStruct("Member", { userId: UserId }),
  Schema.TaggedStruct("Agent", { userId: UserId, keyId: Schema.String }),
  Schema.TaggedStruct("Bridge", { userId: UserId }),
  Schema.TaggedStruct("System", { job: Schema.String })
);

export const AuditEvent = Schema.Union(
  Schema.TaggedStruct("SignedIn", { method: SignInMethod }),
  Schema.TaggedStruct("SignInFailed", { method: SignInMethod }),
  Schema.TaggedStruct("KeyCreated", { keyId: Schema.String, scopes: Schema.Array(AgentScope) }),
  Schema.TaggedStruct("KeyRevoked", { keyId: Schema.String }),
  Schema.TaggedStruct("RoleChanged", { userId: UserId, from: OrganizationRole, to: OrganizationRole }),
  Schema.TaggedStruct("MemberJoined", { userId: UserId }),
  Schema.TaggedStruct("MemberRemoved", { userId: UserId }),
  Schema.TaggedStruct("AccountConnected", { provider: ProviderId, accountId: Schema.String }),
  Schema.TaggedStruct("AccountDisconnected", { provider: ProviderId, accountId: Schema.String, providerAccessRevoked: Schema.Boolean }),
  Schema.TaggedStruct("MailSent", { accountId: MailAccountId, outboxId: Schema.String }),
  Schema.TaggedStruct("AgentRequest", { operation: Schema.String, allowed: Schema.Boolean }),
  Schema.TaggedStruct("DeletionRequested", { subject: DeletionSubject }),
  Schema.TaggedStruct("DataPurged", { scope: Schema.String, rows: Schema.Number, objects: Schema.Number })
);
export type AuditEvent = typeof AuditEvent.Type;
```

No event carries content, email addresses, subjects or tokens. Each field is an id, an enum or a count.

### A2 · Storage

- New table `audit_events` (`packages/db/src/schema/audit/audit-events.ts`): `id`, `organization_id`, `at`, `actor` (jsonb, encoded `AuditActor`), `kind` (the event tag), `event` (jsonb, encoded `AuditEvent`). Indexed on `(organization_id, at desc)`.
- **Append-only in Postgres, not just in code.** The migration adds a trigger that rejects every `UPDATE`, and rejects `DELETE` for rows newer than the retention window (400 days). Retention deletion is a daily job (C3).
- `packages/db/tests/readable-columns.test.ts` gets explicit allow-list entries for these columns, with a note that only schema-encoded ids and enums go in.

### A3 · `AuditLog` service

New `packages/audit` (one service, small enough to stay one package rather than leak into `auth`):

```ts
export class AuditLog extends Context.Tag("@avazal/audit/AuditLog")<AuditLog, {
  readonly record: (organizationId: OrganizationId, actor: AuditActor, event: AuditEvent) => Effect.Effect<void>;
  readonly note: (organizationId: OrganizationId, actor: AuditActor, event: AuditEvent) => Effect.Effect<void>;
  readonly list: (organizationId: OrganizationId, query: AuditQuery) => Effect.Effect<Page<AuditEntry>>;
}>() {}
```

- `record` writes inline, so a security-relevant mutation fails if its audit row can't be written. Use it for keys, roles, members, connections, sends and deletion.
- `note` is for high-volume events (agent reads). It offers to a `Queue.bounded`, and a scoped fiber drains it with `Stream.fromQueue` → `Stream.groupedWithin(200, "1 second")` → one multi-row insert. The layer is `Layer.scoped`, so shutdown flushes the queue.
- `at` comes from `Clock`. Each method has a span (`AuditLog.record` and so on).

### A4 · Writers

| Event | Where |
|---|---|
| `SignedIn`, `SignInFailed` | better-auth `hooks.after` in `packages/auth/src/auth.ts`, run as one Effect through `runUnwrapped` |
| `KeyCreated`, `KeyRevoked` | `AgentCredentials.create` / `revoke` |
| `RoleChanged` | organization plugin `afterUpdateMemberRole` |
| `MemberJoined`, `MemberRemoved` | `MemberLifecycle.joined` / `gone` |
| `AccountConnected` | `accountHooks.onLinked` |
| `AccountDisconnected` | `DisconnectMailbox.disconnect`, `ChatDisconnect.disconnect` (they already compute `providerAccessRevoked`) |
| `MailSent` | outbox live send |
| `AgentRequest` | `AgentAuthentication`, after the scope check, through `note`, allowed and rejected |
| `DeletionRequested`, `DataPurged` | section C |

Desktop bridge writes (trust plan T1) report through the server later as `actor: Bridge`.

### A5 · Reader

- `packages/schema/src/settings/audit.ts`: an `audit` HttpApi group with `list` (cursor pagination using the existing `Page` contract, filter by actor kind, user and event kind, date range) and `export` (CSV stream).
- Gated by `audit: ["read"]` through the permission annotation in B4.
- The settings page follows Paper board T5 and ships as its own UI PR with screenshots.

### A6 · Error tracking and tracing

**Status: built.** `apps/server/src/observability/observability.ts` (`ObservabilityLive`), `redacting-tracer.ts`, and `apps/server/tests/observability.test.ts`, which runs the layer against a local fake Axiom and checks that no canary value leaves the process. The attribute-walk test below is still to do.

- `@effect/opentelemetry` (`OtlpTracer` and `OtlpLogger`, protobuf over HTTP, no OpenTelemetry SDK) exports traces and logs when `AXIOM_TOKEN` is set, and falls back to `PerfTracerLive` otherwise. Logs still go to stdout and CloudWatch as before; Axiom gets a copy.
- **One secret.** `AXIOM_TOKEN` is the only value a person sets: Infisical `prod` under `/observability`, and Secrets Manager as `avazal/server/core/AXIOM_TOKEN`. Everything else is a `Config` default: `AXIOM_URL` (`https://api.axiom.co`), `AXIOM_TRACES_DATASET` (`avazal-prod-traces`), `AXIOM_LOGS_DATASET` (`avazal-prod-logs`), `OTEL_SERVICE_NAME` (`avazal-server`), and `BUILD_REVISION` as the service version.
- **Datasets created at startup.** Before exporting, the server posts both datasets to `/v2/datasets` (`axiom:events:v1`); `409` means they already exist. A failure logs `axiom dataset not created` and startup continues. The token therefore needs ingest plus create-dataset permission; it has no query or delete rights.
- **Secret delivery.** `infra/deploy-server.sh` attaches every secret under `avazal/server/core/` that the App Runner service does not reference yet, keeping existing references. `infra/server.sh` with `TASK_ROLE_SERVICE=tasks.apprunner.amazonaws.com` grants the instance role `secretsmanager:GetSecretValue` on that prefix.
- **Vendor: Axiom (free Personal plan).** It ingests OTLP traces and logs into one event store queried with APL, with 500 GB a month of ingest, 25 GB storage, 30-day retention, monitors that alert to email or Slack, and no card. SOC 2 evidence lives in `audit_events` (400 days) and CloudWatch (30 days), not in Axiom. Honeycomb's free plan was the runner-up but allows only two alert triggers; Sentry's allows one user and 5k errors a month. Before wiring, confirm Axiom's current free-plan monitor count and seat limit.
- Errors: a failed span keeps `status = error` but its exit is replaced by the error tags from `summarizeCause`, so Axiom never receives error messages or stack traces. Exported log records get the same treatment: the cause becomes a `cause` annotation of tags.
- Span attributes, span events and exported log annotations all go through `redactAttribute` from `log-redaction.ts`, which checks the last dotted segment of the key against `REDACTED_KEYS`, drops `url.query`, and strips query values from `url.full`. The set now includes `token`, `accessToken`, `refreshToken`, `authorization`, `cookie`, `secret`, `password` and `apiKey`.
- Add a test that walks every `annotateLogs` and `withSpan` attribute key in `apps/server/src` and `packages/*/src` (ast-grep) and fails on a key that is neither redacted nor on an id/count allow-list.

### A7 · Alarms

**Status: Axiom side built.** No one is on call; alerts are for visibility and for an agent to triage.

- `infra/axiom/monitors.json` defines the Axiom monitors and `infra/axiom.sh` applies them by name (create or update), with `AXIOM_TOKEN` set. Current monitors: API 5xx, unexpected errors (failed spans other than `RateLimited`, `Transient` and `SyncTokenExpired`, which are retried or handled), no traces for 15 minutes, and p95 above 2 seconds for non-streaming requests in most minutes of the last 15 (short reload bursts after a deploy do not alert, and only minutes with at least 20 requests count, at least 5 of them, so a few slow requests at night do not alert).
- Notifications: the free Axiom plan allows Slack, Discord and email notifiers but not webhooks. A Slack notifier only POSTs to its URL, so it also works with a non-Slack endpoint: `HOPLITE_ALERT_WEBHOOK_URL` adds an `avazal · hoplite` notifier that posts each alert to a Hoplite webhook, which wakes an agent to triage it and ship a fix. `SLACK_ALERT_WEBHOOK_URL=<incoming webhook>` adds `avazal · slack` for the Avazal Slack. `bash infra/axiom.sh` attaches every `avazal · ` notifier to every monitor.
- The AWS-side alarms below are not built yet.

In `infra/server.sh`, one idempotent `ensure_alarm` helper in the style of `ensure_schedule`, all publishing to one SNS topic `avazal-alerts` with an email subscription (these stay inside the CloudWatch and SNS free tiers). Axiom monitors cover the application side (error rate per route, job failures) and notify Slack and email:

- App Runner 5xx rate over 2% for 5 minutes, and `/healthz/deep` failing.
- Any message in any SQS dead-letter queue.
- CloudTrail: KMS `Decrypt` by any principal other than the server role, and `DisableKey` / `ScheduleKeyDeletion` / `PutKeyPolicy`. This turns the prose in `docs/runbooks/encryption-keys.md` into code. It needs a CloudTrail trail to CloudWatch Logs, which the script also ensures.
- Log metric filter on `agent request rejected` and on `SignInFailed` spikes.

Then add an alert-response section to a new `docs/runbooks/incidents.md`.

### A · Evidence

- `AuditLog` tests with `TestClock`: `record` failure fails the caller, and `note` batches and flushes on scope close.
- An integration test for each writer row in the table above, using the existing Slack and Gmail fakes.
- A migration test that `UPDATE` and early `DELETE` on `audit_events` raise.
- The redaction key-walk test.

## B · Access hardening (audit item 5)

### B1 · Production config fails closed

- `@avazal/config` gets one `AppEnvironment` config: `Config.literal("development", "test", "production")("NODE_ENV")` with **no default**. The server fails to start if it is unset.
- `DevSandbox` reads that instead of its own `NODE_ENV` default.
- `BETTER_AUTH_URL` and `AUTH_TRUSTED_ORIGINS` lose their localhost defaults. Dev values move to `.env.example` and the dev scripts.
- Move the hardcoded Gmail push audience and service account in `push-verifier.ts` to required config.

### B2 · Sessions and sign-in rate limits

In `packages/auth/src/auth.ts`, values from `AuthConfig`:

- `session: { expiresIn: 14 days, updateAge: 1 day, freshAge: 10 minutes }`. Destructive actions (C1, C2, key creation, role change) require a fresh session.
- `advanced: { useSecureCookies: true }` when `AppEnvironment` is production, with explicit `httpOnly` and `sameSite: "lax"`.
- `rateLimit: { enabled: true, storage: "database" }` with custom rules for `/sign-in/email`, `/sign-in/magic-link`, `/sign-up/email` and `/two-factor/*` (5 per minute per IP). Database storage, because App Runner runs more than one instance.
- `emailAndPassword: { requireEmailVerification: true, minPasswordLength: 12 }`.

### B3 · Two-factor sign-in

- Add the better-auth `twoFactor` plugin (TOTP with backup codes).
- Required for everyone, with no org setting. `Authentication` middleware fails with a new `TwoFactorRequired` error when the user has no second factor, and the web app routes that error to setup. Agent keys are unaffected; they are already bound to a member and expire.
- Check before building: how better-auth applies the second factor to magic-link and OAuth sign-ins. If it only covers email and password, enforce it on the session in the middleware instead.
- The setup and challenge screens follow the board-first workflow: Paper board, then spec, then code with screenshots.

### B4 · Enforce roles declaratively

- Add a `RequiredPermission` annotation in `packages/schema`, mirroring `RequiredScope`.
- Build a `REQUIRED_PERMISSIONS` map with `HttpApi.reflect`, and check it once in the `Authentication` middleware by path, the way `AgentAuthentication` checks scopes.
- Remove the two ad hoc `requirePermission` calls.
- Annotate:
  - agent identity management and org-wide keys: `agent: ["manage"]`
  - bot connect and disconnect, and workspace import: `connection: [...]`
  - revoking others' shares: `share: ["revokeAny"]`
  - the audit group: `audit: ["read"]`
  - billing read
- Add a test that reflects the dashboard API and fails if a mutating endpoint has neither `RequiredPermission` nor an explicit `AnyMember` annotation.

### B5 · Agent keys

- `keyExpiration.defaultExpiresIn` is 90 days.
- Read scopes are open to any member. Write scopes (`mail:send` and other `:write` scopes) need `agent: ["manage"]`, enforced in `AgentCredentials.create`.
- Check before building: whether a `mail:send` key can send without human approval. If it can, either require approval for agent sends or name it on the key creation screen.

### B6 · Offboarding

- `MemberLifecycle.gone` also deletes the user's agent keys for that org. They already fail at lookup, but deleting them is explicit. If the user has no remaining membership, it deletes their sessions too.
- Provider revoke failures stop being log-and-forget. `DisconnectMailbox` and `ChatDisconnect` enqueue a `RevokeGrant` job when revocation fails, retried with `Schedule.exponential("1 minute").pipe(Schedule.intersect(Schedule.recurs(8)))`, and the final outcome goes into `AccountDisconnected.providerAccessRevoked`.

### B7 · Desktop local MCP

- The desktop local MCP server generates a random bearer token per launch, writes it into the agent configs it already writes (`apps/desktop/src/main/mcp/agent-configs.ts`), and rejects requests without it.
- **Deferred: AWS WAF.** Not paying for it yet. Until then the public edge relies on the database-backed sign-in rate limits (B2) and the existing 600-a-minute agent key limit. Revisit before the SOC 2 audit window or on the first abuse alert.

### B · Evidence

- Tests that the server refuses to start without `NODE_ENV` and the auth URLs.
- Rate-limit test: the sixth sign-in in a minute returns 429.
- Two-factor middleware tests: a member without a second factor is refused, and one with it is let through.
- The permission reflect test, plus a 403 test per annotated group.
- An offboarding integration test: departed member's sessions and keys are gone, and a failed Slack revoke is retried and recorded.
- MCP token test in desktop main.
- Hermetic e2e (`bun run test:e2e`) for sign-in with two-factor.

## C · Deletion and purge (audit item 6)

### C1 · Account deletion

- New `AccountDeletion` service in `packages/auth/src/deletion/` with `request`, `cancel` and `run`.
- `request` needs a fresh session and a typed confirmation, and sets `user.deletion_requested_at`. It records `DeletionRequested` and emails the user with a cancel link (`packages/email`).
- The user can't request deletion while they are the only owner of an org that has other members; they transfer ownership or delete the org first.
- A `DeleteAccount` job runs after a 7-day grace period (from `Clock`, so tests use `TestClock`). It:
  1. runs `MemberLifecycle.gone` for each membership, which revokes providers and keys
  2. destroys every scope the user alone owns
  3. deletes sessions, accounts, keys and the user row
  4. records the outcome against each org
- better-auth's own `deleteUser` route stays off; this service is the only path.

### C2 · Organization deletion

- Remove `disableOrganizationDeletion`, but expose deletion only through an owner-only endpoint annotated `organization: ["delete"]`, with a fresh session and the org's name typed back.
- It cancels billing in Autumn, then lets better-auth delete, which runs the existing `beforeDeleteOrganization` key destruction.

### C3 · Purge job

- A `PurgeDestroyedScopes` job runs daily, via `ensure_schedule` in `infra/server.sh` and `INTERVALS.purge` locally.
- It selects scopes whose keys were destroyed more than 30 days ago (`data_keys.destroyed_at`) and haven't been purged. For each one, it walks `SealedTablesRegistry`: rows are deleted per table in batches of 500 (`Effect.repeat` while a batch is full), and blobs are deleted per object.
- After that it deletes the scope's owning rows (mail account, chat account) and stamps `data_keys.purged_at`. It records `DataPurged` with counts.
- Each scope is one job keyed by scope, so a crash resumes where it left off and two workers never purge the same scope.
- The same job deletes `audit_events` older than the 400-day retention, and expired `verification` and `session` rows.

### C4 · Backups and copy

- **Org decision:** set Neon point-in-time recovery to 14 days or less, and write the setting into `docs/runbooks/encryption-keys.md`. Destroyed data is then unrecoverable after at most 14 days plus the 30-day purge.
- When C1–C3 ship, the trust plan's T0 copy changes go out together. These are the privacy policy deletion and revocation wording and the one "30 days" number.

### C · Evidence

- A purge integration test seeds a destroyed scope in every registered sealed table and blob store, advances `TestClock` 31 days, runs the job and asserts zero rows and objects. A second scope that is still live is untouched.
- An account deletion test: request, cancel, request again, advance 7 days, run, then assert there's no user, sessions, keys or provider grants (fakes record the revoke calls).
- An org deletion test that keys are destroyed and billing is cancelled.
- Hermetic e2e for the delete-account flow in settings, with screenshots.

## Order of work

Each step is one PR, merged after lint, typecheck, knip and the relevant tests pass.

| # | PR | Depends on |
|---|---|---|
| 1 | B1 production config fails closed, B2 sessions and rate limits | none |
| 2 | A1–A3 audit contract, table and service | none |
| 3 | A4 writers, B6 offboarding (shares the `AccountDisconnected` writer) | 2 |
| 4 | B4 declarative permissions, B5 agent keys, A5 audit API | 2 |
| 5 | A6 tracing and redaction, A7 alarms and incident runbook | none |
| 6 | C3 purge job | 2 |
| 7 | C1 account deletion, C2 org deletion (API, then Paper board, then UI) | 3, 6 |
| 8 | B3 two-factor (API, then Paper board, then UI), A5 audit log page | 4 |
| 9 | B7 desktop MCP token | none |

Steps 1, 2, 5 and 9 can run in parallel.

## Decisions (2026-11-17)

| Decision | Decided |
|---|---|
| Tracing, errors and alerting | Axiom (free plan) over OTLP; CloudWatch alarms to SNS email for AWS-side signals |
| Two-factor | Required for everyone |
| Agent key default expiry | 90 days, configurable per key up to 365 |
| Account deletion grace period | 7 days |
| Purge delay after key destruction | 30 days, matching the privacy policy |
| Audit log retention | 400 days, covering a 12-month SOC 2 window |
| Neon point-in-time recovery | 14 days or less |
| AWS WAF | Deferred; no spend yet |
