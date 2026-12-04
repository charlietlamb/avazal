# Avazal ledger: design

Final design, 2026-12-04, after an independent end-to-end audit (§14). Docs only: nothing here is built. The build plan is [`implementation-plan.md`](implementation-plan.md), and the market is in [`landscape.md`](landscape.md).

## 1. The goal

Avazal today is a Slack-first workspace that Charlie uses every day. The new product is narrower. A team lead asks an agent "what is Charlie working on today?" or "has ENG-42 shipped?" and gets a true answer, and things happen when work moves: "comment on the ticket when its fix deploys". The facts already exist in Slack, GitHub, Linear, agent sessions and deploy tools, but each tool knows only its own ids.

So the product is one append-only record of what happened in a company, where events point at each other by recorded reference, not by guess. Agents read it through MCP and the API, and triggers act on it. Charlie's constraints:

- Anything can come in, and anything can link to anything, with no connector per provider.
- The API and MCP are the product. The web app is for setup, history and triggers.
- The ledger is built lean and on its own. The workspace's packages do not leak into it, and the workspace loses no features.
- A breaking change now beats a design that costs something forever.

## 2. The centre

The core is one package, `packages/ledger`, with five parts:

| Part | Job |
|---|---|
| Envelope | The one shape of an event (§3) |
| Append | Writes envelopes and their refs, once each |
| Links | Turns sent refs, URLs and ticket keys into subject keys |
| Identity | Maps actor keys to people at read time |
| Reads | `people`, `timeline`, `chain` and `search`, always through one visibility policy |

Eight invariants hold everywhere:

1. **Append-only.** Rows are never updated, with two exceptions: forgetting a person or a deleted source message wipes sealed fields, and removing a source destroys its key.
2. **Idempotent.** `(org, source, dedupe_key)` is unique, and append is `insert … on conflict do nothing`. Replays are safe.
3. **Two orders.** Reads sort by `occurred_at, id`, the sender's time. Every row also gets `seq`, a ledger-assigned `bigint` identity, and live tails and catch-up read by `seq`. Sorting is stable, but pages are not snapshots (§7).
4. **Refs can point at things not yet seen.** A ref stores a subject key, not a row id, and joins when the target arrives.
5. **One visibility policy.** Every read builds its SQL from `visible(viewer)`, and that predicate is applied to each graph hop, lookup, count, live update and agent context, not only to the rows returned. The MVP policy is "same org, source enabled". Access control later changes that one function.
6. **One fire record per trigger and event or chain transition.** External effects are at least once. Where the provider takes an idempotency key we pass one. Where it doesn't, we reconcile before retrying (§8).
7. **Every handoff is a row.** Deliveries, events awaiting match, fires and runs carry a state and a lease. A queue message is only a wake-up call: a sweeper re-enqueues any row whose lease expired, as `trigger-backlog.ts` does in the workspace today.
8. **Claims are labelled.** A ref is `asserted` (a writer said so), `derived` (parsed from text or a URL) or `verified` (from a signed provider payload through a preset). Reads show the label.

```mermaid
flowchart LR
  subgraph In["Writers"]
    W["POST /v1/events.write<br/>(MCP log)"]; H["POST /webhooks/in/&lt;source&gt;"]; WS["Workspace<br/>(Slack, its own runs)"]
  end
  subgraph Core["packages/ledger"]
    I[Intake] --> L[Links] --> S[("EventStore<br/>ledger.events + ledger.refs")]
    ID[Identity] -.-> R
    S --> R["Reads via visible(viewer)"]
  end
  In --> I
  S --> T["Triggers<br/>match → fit → fire"]
  R --> API["One HttpApi → REST, OpenAPI,<br/>MCP tools, CLI, docs"]
  R --> UI["Web app"]
  T --> OUT["Agent runs,<br/>signed webhooks"]
```

## 3. The envelope

**One envelope for every source, with open types and subjects, defined once in Effect Schema and bounded at every field.** Types, the API, OpenAPI, MCP inputs and the database mapping derive from it. The sketches in this doc compile under strict TypeScript against the installed `effect` 3.22.3 and `@effect/ai` 0.37.0.

```ts
const Text = (max: number) => Schema.String.pipe(Schema.minLength(1), Schema.maxLength(max));

export const EventType = Text(100).pipe(Schema.pattern(/^[a-z0-9-]+(\.[a-z0-9_-]+)+$/), Schema.brand("EventType"));
export const SubjectKey = Text(512).pipe(Schema.pattern(/^[a-z0-9-]+:\S+$/), Schema.brand("SubjectKey"));
export const ActorKey = Text(256).pipe(Schema.pattern(/^[a-z0-9-]+:[a-z_]+:\S+$/), Schema.brand("ActorKey"));
export const EventId = Schema.String.pipe(Schema.pattern(/^evt_[0-9a-z]{26}$/), Schema.brand("EventId"));
export const Ref = Schema.Struct({ to: Schema.Union(EventId, SubjectKey), rel: Text(40) });

export class EventInput extends Schema.Class<EventInput>("EventInput")({
	type: EventType,
	subject: SubjectKey,
	title: Text(300),
	occurredAt: Schema.optional(Schema.DateTimeUtc),
	actor: Schema.optional(ActorKey),
	refs: Schema.optionalWith(Schema.Array(Ref).pipe(Schema.maxItems(50)), { default: () => [] }),
	text: Schema.optional(Text(65_536)),
	url: Schema.optional(Text(2048)),
	data: Schema.optional(Schema.Record({ key: Schema.String, value: Schema.Unknown })),
	idempotencyKey: Schema.optional(Text(200)),
}) {}
```

A stored `LedgerEvent` adds `id`, `seq`, `organizationId`, `sourceId`, `receivedAt`, `timeSource` and `dedupeKey`.

- **Wire casing is camelCase,** as in today's public API. Ids are prefixed (`evt_`, `src_`, `trg_`, `run_`, `per_`).
- **Time.** A missing `occurredAt` becomes `receivedAt` with `timeSource: "received"`. Times more than a day in the future are rejected.
- **Bounds.** `data` is a JSON object capped by the door at 64 KB and depth 32 (§5). No field is unbounded on the wire.
- **No `private` flag.** It is rejected until it has a defined audience. Writers that need privacy keep the event out.
- **Plaintext is minimal.** Ids, types and times are plaintext. Titles, text, data, names, emails and URLs are sealed. A `url:` subject is stored as a keyed hash of the normalised URL, so a deleted event leaves no readable URL behind.

## 4. Store: Postgres

**Append-only tables in a `ledger` schema in the existing database, unpartitioned at first. No ClickHouse for the MVP.** The ledger owns `ledger.*` and its own migration journal. Auth tables stay owned by the workspace's migrations (§11).

**Volume, as a budget, not a guarantee.** About 100 events per person per day: 0.4M rows a year for a 10-person team. With about 5 refs and 20 search terms per event and raw deliveries kept 30 days, plan for about 4 KB of storage per event including indexes. That is 1.2 TB a year at 100 orgs. Each org has a daily event cap and a storage quota, because open intake is otherwise unbounded. The p95 targets below are targets to measure in the load test (plan phase 9), not promises.

| Query | Access path | Target p95 |
|---|---|---|
| Timeline: a person, today | B-tree `(org, actor, occurred_at)` | < 20 ms |
| Type or type prefix | B-tree `(org, type text_pattern_ops, occurred_at)`, so prefixes use the index whatever the collation | < 20 ms |
| Chain: one item | Recursive walk over `ledger.refs (org, to)`, policy joined per hop, depth 6, 500 rows | < 50 ms |
| Search | Blind-index GIN on `search_terms`, then time | < 200 ms |

Postgres gives exact dedupe in the append transaction, which triggers need. [PostHog](https://posthog.com/blog/how-we-turned-clickhouse-into-our-eventmansion) and [Sentry](https://blog.sentry.io/introducing-snuba-sentrys-new-search-infrastructure/) moved to ClickHouse for ad-hoc aggregates and accept eventual consistency. Our queries are lookups. [Notion](https://www.notion.com/blog/sharding-postgres-at-notion) shards Postgres by workspace and [Hatchet](https://hatchet.run/blog/postgres-partitioning) partitions it by time, and those are our later routes.

**Retention and partitions.** Retention is per plan and deletes by `occurred_at` in batches. Partitioning comes when vacuum or retention needs it. Dedupe then moves to a small unpartitioned `ledger.dedupe (org, source, dedupe_key, event_id)` table, written in the same transaction, so the unique index no longer needs `occurred_at`.

**Forgetting.** Each source's rows are sealed under a `ledger:<sourceId>` key scope, so removing a source crypto-shreds its events, backups included. `KeyScope` accepts only `chat|mail|org` today, and the KMS key policy in `infra/server.sh` must grant the ledger role. Both change in the core phase, with a test that a destroyed scope cannot be read. Forgetting a person wipes their sealed fields and identity mappings. Ids, types, times and hashed subjects remain.

## 5. Intake

**One generic intake: verify, store the delivery, map it to envelopes, append. No provider gets a connector.**

**Two doors.**

- `POST /v1/events.write` takes up to 100 envelopes with a `ledger:write` key or token. It appends synchronously and returns one result per event (`created`, `duplicate` or `rejected` with a reason). MCP `log` calls it, so `log` really returns the stored event.
- `POST /webhooks/in/<sourceId>` takes raw JSON. It verifies the signature over the raw bytes before parsing, stores the delivery and answers `202` with a `deliveryId`. Mapping runs as a job, and the delivery row shows its outcome.

**Sources.** A source (`src_…`) has a name, signing secrets, a scheme, an optional mapping and limits. Any `ledger:write` key may create one by naming it, as decided. Creation is limited atomically per org (50 sources, 10 a day per key), and run credentials cannot create sources.

**Signatures.** The default is [Standard Webhooks](https://www.standardwebhooks.com/). A source can choose the `github` or `linear` scheme instead. Each scheme is a pure function that compares in constant time and applies its own freshness rule: a five-minute timestamp window where the scheme signs one, and delivery-id dedupe for 7 days where it doesn't (GitHub). Rotation keeps two secrets valid for 24 hours.

**Mapping.** A mapping picks envelope fields from JSON paths. Presets are mappings, data not code. One delivery expands to at most 100 events, and event *n* gets the stable key `<delivery id>:<n>`. An unmapped delivery lands as `<source>.received`. Changing a mapping re-normalises stored deliveries as `replayed` events, which triggers ignore unless the trigger opts in.

**Dedupe.** The key is `idempotencyKey`, then the delivery key, then a hash of type, subject, time and payload. The same key with different bytes is a `conflict`: it is recorded on the delivery and never appended.

**Limits.** 1 MB per delivery, 64 KB of `data`, JSON depth 32, 50 refs per event and 100 events per call. Each org gets 20 events a second with bursts to 500, plus a daily cap and a storage quota by plan (413 or 429 with `Retry-After`).

**Slack comes from the workspace,** which owns the Slack app. It writes with a service credential, under a positive eligibility rule. A message is sent only if `conversations.info` confirms a public channel (`is_channel`, not `is_private`, not `is_ext_shared`) of the installed team, and the org admin has turned the Slack writer on in ledger Settings. Once it is on, full message text is stored by default, as decided. Whether the writer starts off or on for a new org is an open decision for Charlie. Slack Connect and shared channels stay out, as do DMs and private channels. This supersedes the pointer-only recommendation in [the landscape](landscape.md). The deletion contract has four parts: an edit appends `slack.message.edited`, a delete wipes the original's sealed fields, a channel turning private wipes the channel's events, and an uninstall destroys the source key. Model calls see Slack text only inside that org's own fit checks and agent runs.

**Egress.** Refs never cause a fetch. Webhook actions go only to `https` URLs that resolve to public addresses, re-checked at connect time, with no redirects followed. They leave through the ledger service's own network path.

## 6. Identity and links

**Events store the writer's actor key, and `ledger.identities` maps keys to people at read time,** so a mapping added today also covers last month. Mappings never come from display names:

- **Linked accounts.** A member's linked GitHub, Google or Slack account maps their actor key automatically. Provider keys are scoped where ids are not global: `slack:user:<teamId>:<userId>`.
- **Email hints.** A writer's email hint that matches a member's verified email shows as a suggestion in Settings, and one confirmation maps it.
- **Verified links.** `people.link` needs the `people:link` scope, which only org admins and the workspace's service credential hold.

`people.find` returns `match: "exact"` only for a verified mapping or the caller's own `me`. Anything else is `candidates`, and the agent asks.

**Links are written at ingest, and chains come from a bounded query, not a graph store.** `ledger.refs (org, to, event_id, rel, basis)` is written in the append transaction.

| From | Ref | Rule | Basis |
|---|---|---|---|
| Any event | anything | Refs the writer sends | asserted |
| Any event | URL, ticket key | Parsed from title or text | derived |
| PR | `fixes` ticket | Linear key in a signed GitHub payload | verified |
| Merge, deploy | `contains` commit | The sha in a signed payload | verified |

`chain` walks refs both ways, to depth 6 and at most 500 events, joining `visible(viewer)` at every hop. A hidden event therefore never connects two visible ones.

## 7. Reads: the public contract

**Four read tools, one write tool and one trigger tool, each a `POST /v1/<resource>.<verb>` operation with a scope and a risk annotation.**

| Tool | Operation | Scope | Risk | Returns |
|---|---|---|---|---|
| `people` | `people.find` | `ledger:read` | read | Up to 5 people, `exact` or `candidates` |
| `timeline` | `timeline.get` | `ledger:read` | read | Chains a person touched, latest state each |
| `chain` | `chains.get` | `ledger:read` | read | One chain in time order, refs labelled |
| `search` | `events.search` | `ledger:read` | read | Matching events, newest first, every word must match |
| `log` | `events.write` | `ledger:write` | write | Per-event results and stored events |
| `triggers` | `triggers.list/create/update/delete` | `triggers:write` | write, delete | The trigger as saved |
| — | `people.link` | `people:link` | admin | The mapping |
| — | `sources.*`, `deliveries.list` | `ledger:write` | write | Sources and recent deliveries |

"What's Charlie working on today?" is `people`, then `timeline`. "Has that shipped?" is `chain`. Tools return events, never rankings of people.

**Shape.** RPC-style `POST` with JSON, as today. Lists return `{ items, nextCursor }`, 25 by default and 100 at most. Errors carry a `hint` that names the fix. Versioning waits for the first breaking change.

**Cursors.** A history cursor encodes `(occurred_at, id)` and an `asOfSeq` watermark from the first page. Later pages exclude rows with a higher `seq`, so a page set is a snapshot. A refresh starts a new snapshot. The live log subscribes by `seq`: the client sends its last `seq`, the server replays everything after it from the table, then switches to `LISTEN`. A dropped notification therefore costs nothing.

**Small answers.** Events are concise by default, and `format: "detailed"` adds refs and a trimmed body. Responses stop near 8k tokens with a hint to narrow. These rules follow [Anthropic's guide to agent tools](https://www.anthropic.com/engineering/writing-tools-for-agents), [Linear's MCP](https://linear.app/docs/mcp) and [Stripe's API](https://docs.stripe.com/api/pagination).

## 8. Triggers

**Decided: triggers match, check fit and fire. Their actions are "run an agent", built in from day one, and a signed webhook. The workspace's own triggers stay as they are.**

- **Match** filters on source, type or prefix, subject, person and refs.
- **Chain predicates** ("the deploy contains a PR from a P0 ticket") are evaluated per chain on each new event in it. They fire on the transition from false to true, recorded in `ledger.trigger_state (trigger, chain)`. They fire again only after a false. "Tell the customer when their ticket ships" therefore fires once, with no long wait.
- **Origin filter.** By default, triggers ignore events written by any ledger agent run, backfills and `replayed` events, across all triggers, not only the one that started the run. A trigger can opt in to run output, with a causal depth cap of 2.
- **Fit.** A trigger with a prompt runs one `LanguageModel.generateObject` call with a Schema verdict. The event goes in a delimited block, as data. The fit check sees the concise event, never full text. Its cost is reserved from the org's budget first.
- **Fire** inserts `ledger.fires`, unique on `(trigger, event)` or `(trigger, chain, transition)`, in state `pending`, then wakes the action job. The webhook action is a Standard Webhooks POST under the egress rule (§5). It sends `webhook-id = fire id`, so receivers can dedupe.

### The agent action

**Launch harness: Codex.** The capability gate requires secret injection, model choice, cancel, an event cursor and an idempotent start. Codex has all five in `packages/agents/src/harness/codex/codex-agents.ts`: it passes `input.model` (line 78) and `input.secrets` (line 87), sends `input.requestId` as the `idempotency-key` header on create (line 187), reads events from a cursor (line 198) and cancels (line 221). Capy comes next. It sends `requestId` and the secrets on create, but its start ignores `input.model`, so it needs model choice first (plan PR 7.6). No harness can look a run up by request id, because every `find` takes a session id. Claude, Cursor, Devin and Hoplite are added as they pass the gate. The harness clients in `packages/agents/src/harness` import only agent-run schemas, so they move to a shared `@avazal/harnesses` package. The run store, Todo context and the desktop harness stay in the workspace.

- **Credential.** Each run gets an `avr_` credential in `ledger.keys`. It is bound to the org and the run, grants only `ledger:read`, `log` to the run's own subject and `reply` to preauthorized targets, and cannot create sources. It expires 5 minutes after the run's timeout and is revoked when the run settles. It reaches the harness only through secret injection.
- **Context.** The trigger's prompt comes first. Then come the event and its chain in the concise format, capped at 8k tokens, inside a delimited block marked as untrusted data. The agent can read more with its credential.
- **Reply.** `reply(to, text)` may target only the subjects in the fire's chain, fixed at fire time. Access is checked again when sending. The ledger posts as the trigger's owner only where the owner's linked GitHub, Linear or Slack token proves that identity and scope. Otherwise it saves the reply as a draft on the run for the owner to send. Each reply carries `run id + target` as the provider's idempotency key where the provider accepts one. Where it doesn't, the ledger looks for its own marker on the target before retrying. Three replies per run at most.
- **Record.** `avazal.run.started`, `avazal.run.replied`, `avazal.run.drafted` and `avazal.run.finished` or `avazal.run.failed` on `avazal:run:<id>`, with a `from` ref to the triggering event. Runs sit in the chain they acted on, with harness, model, duration and cost when the harness reports it.
- **Budgets.** Reserved durably before every model call or start, in one transaction on `ledger.budgets (org, day)`. The reservation counts running runs (3 per org), the daily run cap, the monthly spend cap, and the 10-minute cool-down per trigger and subject. A failed reservation records `skipped: over_budget` on the fire.
- **Start.** The request id is persisted on the run row before `start` and sent as the harness's idempotency key. After an ambiguous failure, the runner retries `start` with the same key, at most 3 times, and the provider returns the session it already made. The session id is stored as soon as it comes back, and from then on the run is only polled, never started again. The capability test proves the dedupe on staging: two starts with one key return one session. A harness that fails it is not selectable.
- **Watch.** There is no long job. A `poll` job runs for at most 60 seconds, stores the harness cursor on the run row and re-enqueues itself with a delay. That fits well inside the 600-second job timeout in `packages/jobs`. A lease column lets a sweeper resume stalled runs. At 30 minutes from start, measured on `Clock`, the runner calls `cancel`.

## 9. Auth

**One account system, two issuers, and no shared OAuth state. Each product has its own OAuth tables, one resource and its own keys.**

- **Shared.** Users, sessions, organisations, members and linked accounts stay in today's tables. A new `@avazal/accounts` package builds the Better Auth core, and both servers use it. The workspace adds its connection plugins on top.
- **OAuth isolation (the B1 fix).** The ledger's Better Auth instance maps the OAuth provider's models to its own tables through the plugin's `schema` option: `ledger.oauth_client`, `ledger.oauth_access_token`, `ledger.oauth_refresh_token` and `ledger.oauth_consent`. Each issuer has exactly one valid audience and requires `resource`. Every token row is then issued by one issuer for one resource. Exchange, refresh, use and revocation each read only their own issuer's tables, so a workspace client, code or token is simply unknown to the ledger. Authorization codes live in the shared `verification` table, but redeeming one needs its client, which exists in only one issuer's tables.
- **Why this design.** The audit's alternatives are worse. Better Auth 1.6.33 does not persist the requested resource on opaque tokens, so adding a resource column means patching its exchange, refresh, introspection and revocation paths. A single issuer for both products would need a cross-host session and still needs resource binding. Table partition is configuration, and step 0 proves it.
- **Legacy tokens.** The workspace keeps today's tables, so existing tokens stay workspace-only. They stop working when its issuer URL changes, and clients sign in again (an accepted break).
- **Discovery.** The ledger issuer is `https://www.avazal.com/api/auth`. Because it has a path, its metadata lives at `https://www.avazal.com/.well-known/oauth-authorization-server/api/auth` (RFC 8414), and protected-resource metadata at `https://api.avazal.com/.well-known/oauth-protected-resource/mcp`. The metadata names that exact issuer, and clients must match it exactly. Issuer and resource come from config, never from the forwarded host.
- **Cookies.** Host-only on each web host, as Better Auth [advises](https://better-auth.com/docs/concepts/cookies) when a subdomain (Mintlify's `docs`) is less trusted.
- **Keys.** Ledger API keys (`avl_`) and run credentials (`avr_`) live hashed in `ledger.keys`, not in Better Auth's `apikey` table. Workspace `avz_` keys are unchanged. Neither server accepts the other's keys.
- **Scopes.** `ledger:read`, `ledger:write`, `triggers:write` and `people:link`. Run credentials hold narrower grants (§8).
- **Visibility.** Open within the org, through the one `visible(viewer)` seam (§2).

## 10. How Effect builds it

The `effect`, `code-standards` and `charlie` skills govern the code. Schema comes first and types derive from it, services are `Context.Tag`s with `Layer` implementations, every exported method has one span, and `Clock`, `Config`, `Schedule` and `Effect.retry` replace hand-rolled time, env and loops. Files stay under 150 lines and split by `schema`, `errors`, `repository`, `service` and `layer`.

**Errors are `Schema.TaggedError`s with HTTP status annotations,** so the API, OpenAPI and MCP share them.

```ts
export class StoreError extends Schema.TaggedError<StoreError>()("StoreError", { message: Schema.String }) {}
export class NotFound extends Schema.TaggedError<NotFound>()("NotFound", { ref: Schema.String }) {}
export class OverBudget extends Schema.TaggedError<OverBudget>()("OverBudget", { limit: Schema.String }) {}

export class Viewer extends Context.Tag("@avazal/ledger/Viewer")<Viewer, {
	readonly orgId: OrgId;
	readonly scopes: ReadonlySet<string>;
}>() {}

export class EventStore extends Context.Tag("@avazal/ledger/EventStore")<EventStore, {
	readonly append: (org: OrgId, events: ReadonlyArray<Normalized>) => Effect.Effect<number, StoreError>;
	readonly timeline: (q: TimelineQuery) => Effect.Effect<Page<ChainView>, StoreError, Viewer>;
	readonly chain: (ref: ChainRef) => Effect.Effect<ChainView, StoreError | NotFound, Viewer>;
}>() {}

export class AgentRunner extends Context.Tag("@avazal/ledger/AgentRunner")<AgentRunner, {
	readonly start: (fire: Fire) => Effect.Effect<RunId, StoreError | OverBudget>;
	readonly poll: (run: RunId, cursor: Cursor) => Effect.Effect<RunOutcome, StoreError>;
}>() {}

export const fit = (prompt: string, event: string) =>
	LanguageModel.generateObject({ prompt: `${prompt}\n\n<event>\n${event}\n</event>`, schema: Verdict }).pipe(
		Effect.map((response) => response.value),
		Effect.withSpan("Triggers.fit"),
	);
```

`Viewer` in a read's requirements proves that a viewer was supplied. It does not prove that the query used it. That proof comes from the repository: every read query starts from the one `visible(viewer)` builder, and the policy tests (cross-org ids, hidden intermediates) fail if any path skips it. `fit` needs `LanguageModel.LanguageModel`, the `@effect/ai` 0.37 tag, which the server provides from `@effect/ai-anthropic`. Tests provide a fake with `Layer.succeed`.

**Layers are wired by dependency, not merged.** `Layer.mergeAll` does not feed one layer to another, so the graph is explicit:

```ts
const StoreLive = EventStoreLive.pipe(Layer.provide(DatabaseLive));
export const LedgerLive = Layer.mergeAll(IntakeLive, TriggersLive, AgentRunnerLive).pipe(
	Layer.provide(ModelLive),
	Layer.provideMerge(StoreLive),
);
```

**One `HttpApi` produces REST, OpenAPI, MCP, the CLI and the docs.** The workspace already does this with `PublicApi` and `catalog.ts`. The generic part moves to `@avazal/agent-api`, and `LedgerApi` uses it. A round-trip test decodes every operation's examples through REST, the generated OpenAPI, the MCP tool schema and the CLI parser. We keep the MCP SDK transport, because `@effect/ai`'s `McpServer` would declare every tool twice.

**Handoffs are rows, and SQS only wakes them.**

```mermaid
flowchart LR
  D["Door: verify raw bytes,<br/>insert delivery (pending)"] -- "wake" --> N["map job: claim delivery,<br/>append events + refs + match rows"]
  N -- "wake" --> M["match job: claim match rows,<br/>insert fires (pending)"]
  M -- "wake" --> R["action job: claim fire,<br/>webhook or AgentRunner.start"]
  R -- "wake, delay" --> P["poll job: claim run, read cursor"]
  S["Sweeper: expired leases → wake"] -.-> N & M & R & P
  N -- "pg NOTIFY seq" --> L["live log: replay after seq,<br/>then LISTEN"]
```

Each stage claims rows with `update … set lease_until = now() + interval where state = 'pending' and (lease_until is null or lease_until < now()) returning`. A claim is fenced by its lease token, so a stale worker's write is rejected. Append writes the events and their `match` rows in one transaction, so no event exists without its pending match. Outgoing webhooks retry on `Schedule.exponential("1 second").pipe(Schedule.jittered, Schedule.intersect(Schedule.recurs(8)))`, then the fire is marked `dead`. The DLQ replay tool re-wakes dead rows with triggers off by default.

**Tests.** Pure parts (mapping, schemes, Links, policy SQL builders) get unit tests. Store, claims and policy run against real Postgres. Crash tests kill the worker at every persist, enqueue and send boundary and assert that the sweeper finishes the work exactly once per row. `TestClock` drives limits, leases and timeouts, and the `fake` harness replaces Codex in hermetic tiers.

**Workflow and Cluster: not now.** `@effect/workflow`'s durable engine needs `@effect/cluster` and an `@effect/sql` client, and our access is Drizzle. Leased rows give the same recovery for single-step actions. We revisit when one action chains several durable waits.

## 11. Separating the workspace from the ledger

**Decided: B** (Charlie, 2026-12-04). The workspace keeps its code and paths and moves to `workspace.avazal.com` and `api.workspace.avazal.com`. The ledger is a new server and web app on `www.avazal.com`, `api.avazal.com` and `docs.avazal.com`. A loses because every ledger request would pass through workspace code. C loses because ledger URLs end up in customers' tools, so they must be final on day one.

B's cost: two Better Auth issuers on shared tables, proven by step 0. Four app renames and four package extractions. Every provider console re-pointed.

| URL | Serves |
|---|---|
| `https://api.avazal.com/mcp`, `/v1/<resource>.<verb>`, `/webhooks/in/<sourceId>` | Ledger MCP, API, raw intake |
| `https://www.avazal.com/api/auth` | Ledger issuer, proxied to the ledger API |
| `https://api.workspace.avazal.com/mcp`, `/v1/…`, `/webhooks/{slack,github,linear,google}/…` | Workspace, unchanged paths |
| `https://workspace.avazal.com/api/auth` | Workspace issuer |

### Boundary

| Today | After |
|---|---|
| `apps/web`, `apps/server`, `apps/desktop`, `apps/cli` | `apps/workspace-web`, `workspace-server`, `workspace-desktop`, `workspace-cli` |
| `packages/auth` | `packages/workspace-auth` on top of new `packages/accounts` |
| `packages/db` client | new schema-neutral `packages/db-client`. `packages/db` keeps the workspace tables |
| `catalog.ts`, MCP handler | new `packages/agent-api` |
| `packages/agents/src/harness` | new `packages/harnesses` |
| (new) | `packages/ledger`, `apps/ledger-api`, `apps/ledger-web` |

Today `Database` is typed and built over the whole workspace schema registry, so the client must be extracted before any ledger code uses it. The ledger may depend on `config`, `crypto`, `jobs`, `testing`, `ui`, `db-client`, `accounts`, `agent-api` and `harnesses`, and each of those must itself depend on none of the workspace packages. Three checks enforce this:

1. **A transitive dependency test** in `scripts/` (run by `bun run test`) walks every ledger package's `package.json` dependencies recursively and fails on anything outside the allowlist.
2. **Biome `noRestrictedImports`** for `apps/ledger-*/**` and `packages/ledger/**`, listing every workspace package with `/**` subpath patterns, plus relative imports that leave the ledger trees.
3. **A bundle check** reads the ledger API build's metafile and fails if any workspace package path is in it.

The UI shares frames, not controllers. `packages/ui` gets presentational frames with prop contracts: the icon rail, panel and settings layout, and the trigger composer's fields. The shell today imports route, pane and tab state, and those stay in the workspace app. Routing, queries, forms and mutations live in each app.

### Ledger UI

Charlie's redrawn boards are in Paper ([file](https://app.paper.design/file/01M8Z6DZS7FB74MRE855AEDH5M/p-1-0)): dark theme, log-centred. The seven boards are Log, Chain, Person, Triggers, Trigger, Sources and Webhook source. Three things are still undrawn: the Add-source menu, the Chains and People list boards, and whether a chain shows on every log row or only on hover.

### Cutover principles

The full matrix (every provider setting, owner, proof and rollback trigger) and the ordered steps are in the implementation plan. The design fixes these rules:

1. Register new callbacks and redirect URIs before any sign-in on a new host.
2. Each step has its own rollback, and web and API roll back independently.
3. Only app page routes on `www` redirect (308). OAuth, MCP, signed callbacks and webhooks are never blanket-redirected.
4. `api.avazal.com` changes owner only after 14 days with no workspace traffic on it in request logs. After that, the ledger answers the old workspace operation names with `410` and the new URL.
5. Migrations are expand-only, and the previous revision runs against the new schema in a test before each deploy.
6. Calendar watches pointing at the old URL are re-created, and Gmail's authenticated Pub/Sub push is re-pointed and proven with one delivery.

**Deploy.** The ledger gets its own App Runner service, IAM role, SQS queue and DLQ, KMS grant and SSM path, created once by a bootstrap script. It also gets its own `deploy-ledger.yml` and Vercel project. Its deploy migrates only `ledger.*`. The workspace deploy stays the only owner of auth-table migrations. The ledger's database role has DML on `ledger.*` and the shared auth tables, and nothing else.

**Workspace docs.** Before Mintlify becomes ledger-only, inbound links to the workspace guides are inventoried. The guides people still need move next to Scalar on `api.workspace.avazal.com`, and Mintlify redirects the old paths there.

## 12. Build order

[`implementation-plan.md`](implementation-plan.md) holds the phases, PRs, tests, gates and console steps. In short: the OAuth spike, then the Workspace move, the extractions and the boundary, the ledger core, intake, reads, triggers, the agent action, the web app, operations, and launch.

## 13. Decisions

Decided by Charlie on 2026-12-04: split B; the ledger UI as its own app; keep the "Workspace" name (the ledger calls tenants "organizations"); the agent action from day one; full Slack text; open visibility with one seam; generic intake first; any write key may create sources.

The decisions still open, with defaults, are listed in the implementation plan.

## 14. Audit resolutions

An independent GPT-6.2 Sol (xhigh) audit of `00df9166b` raised 16 findings. None reversed a decision.

| ID | Finding | Result | Where |
|---|---|---|---|
| B1 | OAuth issuer and audience not isolated | Resolved: OAuth tables per issuer, one required resource each, exact path-qualified discovery | §9 |
| B2 | Cutover strands clients, rollback not independent | Resolved: callbacks first, independent rollbacks, no blanket redirects, traffic gate before `api` changes owner | §11, plan phase 1 |
| B3 | Handoffs can strand work, one fire is not one effect | Resolved: leased rows at every handoff, sweeper, request ids, reconcile before retry | §2, §8, §10 |
| B4 | `Viewer` is not a policy, graph hops leak, `private` | Resolved: one `visible(viewer)` builder on every hop, `private` removed | §2, §6, §10 |
| H1 | Slack eligibility, deletion, `ledger:` key scope | Resolved: positive eligibility, deletion contract, KeyScope and KMS change with a test | §4, §5 |
| H2 | Agent credential, attribution, budgets, loops, watch | Resolved: Codex first (idempotent start by key), `avr_` credential, draft fallback, durable reservations, origin filter, polling with cursor | §8 |
| H3 | Boundary unenforceable | Resolved: `db-client` extraction, transitive dependency test, subpath rules, bundle check | §11 |
| H4 | Ledger deploy bootstrap and migration authority | Resolved: own service, role and journal; workspace owns auth migrations | §11, plan phase 9 |
| H5 | Provider and client cutover matrix incomplete | Resolved: full matrix with owner, proof and rollback | plan phase 1 |
| H6 | Intake acceptance and replay, egress | Resolved: raw-byte constant-time verify, stable keys, conflicts, quotas, egress rule | §5 |
| M1 | Layer wiring, `@effect/ai` tag, unbounded schemas, `log` | Resolved: explicit graph, `LanguageModel.LanguageModel`, bounded schema, sync `events.write` | §3, §5, §10 |
| M2 | Sizing, cursors, retention | Resolved: budgets as targets, `asOfSeq` snapshots, retention, dedupe table for partitions | §4, §7 |
| M3 | Share frames, not controllers | Resolved | §11 |
| M4 | Tests and ops don't prove launch invariants | Resolved: launch gates mapped to tests | plan launch gates |
| L1 | Assertion vs receipt, `people.link`, casing | Resolved: ref `basis`, `people:link` scope, camelCase | §2, §6, §7 |
| L2 | Workspace docs retirement | Resolved: inventory and redirect before Mintlify goes ledger-only | §11 |

The audit's extra points are covered too: path-qualified discovery (§9), the operation and scope matrix (§7), fire on transition (§8), the live-log catch-up cursor (§7), and a runnable branch rehearsal (plan phase 0). All 16 findings are resolved; none is rejected.
