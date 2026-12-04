# Avazal ledger: design

Final design, 2026-12-04, after an independent end-to-end audit (§14). Docs only: nothing here is built. The build plan is [`implementation-plan.md`](implementation-plan.md), and the market is in [`landscape.md`](landscape.md).

## 1. The goal

A team lead asks an agent "what is Charlie working on today?" or "has ENG-42 shipped?" and gets a true answer, and things happen when work moves: "comment on the ticket when its fix deploys". The facts exist in Slack, GitHub, Linear and agent sessions, but each tool knows only its own ids.

So the product is one append-only record of what happened in a company, where events point at each other by recorded reference. Agents read it through MCP and the API, and triggers act on it. Charlie's constraints:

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
3. **Two orders.** Reads sort by `occurred_at, id`, the sender's time. Every row also gets `seq`, a ledger-assigned `bigint` identity, which live tails, catch-up and page snapshots use (§7).
4. **Refs can point at things not yet seen.** A ref stores a subject key, not a row id, and joins when the target arrives.
5. **One visibility policy.** Every read builds its SQL from `visible(viewer)`, applied to every graph hop, lookup, count, live update and agent context. The MVP policy is "same org, source enabled".
6. **One fire record per trigger and event or chain transition.** External effects are at least once. Where the provider takes an idempotency key we pass one. Where it doesn't, we reconcile before retrying (§8).
7. **Every handoff is a row.** Deliveries, events awaiting match, fires and runs carry a state and a lease. A queue message only wakes them, and the sweeper moved from `trigger-backlog.ts` re-enqueues expired leases (§8).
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

**Append-only tables in a `ledger` schema in the existing database, unpartitioned at first, with each event's body in one JSONB column. No ClickHouse for the MVP.** The ledger owns `ledger.*` and its own migration journal. Auth tables stay owned by the workspace's migrations (§11).

**The store is swappable.** `EventStore` (§10) is the only port that reads or writes events. No SQL on `ledger.events` or `ledger.refs` lives outside its Postgres layer, and a test greps for it. We move to ClickHouse or similar when the load test or production shows search or timeline p95 above twice its target, or retention vacuum can't keep up. Then `search` and `timeline` get a second implementation fed from the append path. Append, dedupe and `chain` stay on Postgres, because they need exact uniqueness and recursive joins.

**Volume, as a budget.** About 100 events per person per day and about 4 KB per event with indexes: 1.2 TB a year at 100 ten-person orgs. Each org has a daily event cap and a storage quota. The p95s below are targets for the load test (plan phase 9).

| Query | Access path | Target p95 |
|---|---|---|
| Timeline: a person, today | B-tree `(org, actor, occurred_at)` | < 20 ms |
| Type or type prefix | B-tree `(org, type text_pattern_ops, occurred_at)`, so prefixes use the index whatever the collation | < 20 ms |
| Chain: one item | Recursive walk over `ledger.refs (org, to)`, policy joined per hop, depth 6, 500 rows | < 50 ms |
| Search | Blind-index GIN on `search_terms`, then time | < 200 ms |

Postgres gives exact dedupe in the append transaction, which triggers need, and our queries are lookups, not [PostHog](https://posthog.com/blog/how-we-turned-clickhouse-into-our-eventmansion)-style aggregates.

**Retention and partitions.** Retention is per plan, deleted in batches. When partitioning comes, dedupe moves to an unpartitioned `ledger.dedupe` table written in the same transaction.

**Forgetting.** Each source's rows are sealed under a `ledger:<sourceId>` key scope, so removing a source crypto-shreds its events, backups included. `KeyScope` (today `chat|mail|org`) and the KMS policy in `infra/server.sh` change in the core phase. Forgetting a person wipes their sealed fields and mappings.

## 5. Intake

**One generic intake: verify, store the delivery, map it to envelopes, append. No provider gets a connector.**

**Two doors.**

- `POST /v1/events.write` takes up to 100 envelopes with a `ledger:write` key or token. It appends synchronously and returns one result per event (`created`, `duplicate` or `rejected` with a reason). MCP `log` calls it, so `log` really returns the stored event.
- `POST /webhooks/in/<sourceId>` takes raw JSON. It verifies the signature over the raw bytes before parsing, stores the delivery and answers `202` with a `deliveryId`. Mapping runs as a job, and the delivery row shows its outcome.

**Sources.** A source (`src_…`) has a name, signing secrets, a scheme, an optional mapping and limits. Any `ledger:write` key may create one by naming it, as decided. Creation is limited atomically per org (50 sources, 10 a day per key), and run credentials cannot create sources.

**Launch sources: GitHub and Slack, as swappable adapters.** A source adapter is one interface, `SourceAdapter { verify, map }`, and each source row names its `kind`. A registry `Layer` built from `Config` picks the implementation per kind, so replacing an adapter is a new `Layer`, not an edit to intake. `generic` is Standard Webhooks plus a mapping. `github` uses GitHub's signature and the payload reader that moves out of the Workspace (§8). `slack` is the Workspace writer below, and a custom Slack app can later replace it under the same kind. Linear comes after launch as a preset.

**Signatures.** The default is [Standard Webhooks](https://www.standardwebhooks.com/). A `github` source uses GitHub's scheme instead. Each scheme is a pure function that compares in constant time and applies its own freshness rule: a five-minute timestamp window where the scheme signs one, and delivery-id dedupe for 7 days where it doesn't (GitHub). Rotation keeps two secrets valid for 24 hours.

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

**Cursors.** A history cursor encodes `(occurred_at, id)` and an `asOfSeq` watermark from the first page, so a page set is a snapshot. The live log sends its last `seq`, the server replays everything after it, then switches to `LISTEN`, so a dropped notification costs nothing.

**Small answers.** Events are concise by default, and `format: "detailed"` adds refs and a trimmed body. Responses stop near 8k tokens with a hint to narrow, as [Anthropic's guide to agent tools](https://www.anthropic.com/engineering/writing-tools-for-agents) advises.

## 8. Triggers

**Decided: triggers match, check fit and fire. Their actions are "run an agent", built in from day one, and a signed webhook. They run on the trigger runtime that moves out of the Workspace (below).**

- **Match** filters on source, type or prefix, subject, person and refs.
- **Chain predicates** ("the deploy contains a PR from a P0 ticket") are evaluated per chain on each new event in it. They fire on the transition from false to true, recorded in `ledger.trigger_state (trigger, chain)`. They fire again only after a false. "Tell the customer when their ticket ships" therefore fires once, with no long wait.
- **Origin filter.** By default, triggers ignore events written by any ledger agent run, backfills and `replayed` events, across all triggers, not only the one that started the run. A trigger can opt in to run output, with a causal depth cap of 2.
- **Fit.** A trigger with a prompt runs one `LanguageModel.generateObject` call with a Schema verdict. The event goes in a delimited block, as data. The fit check sees the concise event, never full text. Its cost is reserved from the org's budget first.
- **Fire** inserts `ledger.fires`, unique on `(trigger, event)` or `(trigger, chain, transition)`, in state `pending`, then wakes the action job. The webhook action is a Standard Webhooks POST under the egress rule (§5). It sends `webhook-id = fire id`, so receivers can dedupe.

### The runtime moves out of the Workspace

Today's trigger runtime is `packages/ambient` (102 source files) plus the run watcher in `packages/agents`. Its generic parts move once (plan PR 2f) into `packages/triggers`, which is workspace-free, owned by the ledger, and imported by the Workspace until its triggers move. Nothing is copied.

| Moves to `packages/triggers` | From (`ambient/src` unless noted) | Change |
|---|---|---|
| Schedule slots, zones, catch-up, spread | `domain/triggers/schedule.ts:3-37`, `day-window.ts:14` | None, `effect` only |
| Backlog sweeper | `services/trigger-backlog.ts:25-54` over `ports/ambient-queue.ts:5` and `repositories/trigger-backlog.ts:39-49` | Real work: the queue port is typed to `AmbientJob`, and `domain/jobs.ts` imports chat and Slack schemas, so the port becomes generic over a job schema each app supplies. The store port gains a lease token, so fires are leased and fenced |
| Run lifecycle: claim with a lease, renew, stream frames from the stored cursor, append, release | `agents/src/services/run-watcher.ts:44-184`, `run-sessions.ts:8`, over `RunStore` (`agents/src/repositories/run-store-shape.ts:78-143`) | `RunStore`, `RunWake` and `RunReplies` become ports each app implements. Two Workspace imports are lifted into ports too: connection lookup (`Connections`) and session resolution (`mirrorClient`, `run-sessions.ts:3-5`). `runWhenDue` moves from `@avazal/db/wake` to `db-client` (2a) |
| Agent start | the `reserve` hook of `startForTodo` (`agents/src/services/run-control.ts:92-96`) | Persists the request id, sends it as the idempotency key, reserves budget through `reserve` |
| GitHub reader and matcher | `domain/triggers/github-event.ts:191`, `github-payloads.ts`, `github-match.ts:28`, and the `effect`-only schemas `github-event`, `github-when`, `selection` in `packages/schema/src/ambient/triggers` | `githubMatches` takes `GithubWhen`, not the Workspace `Trigger` (`github-match.ts:29`). The reader becomes the `github` source's mapper |

**Stays in the Workspace,** because it is bound to chat or Slack: message matching and Slack list items (`domain/triggers/match.ts:113`, `facts.ts:10-42`, `item-match.ts:80`), thread admission and key sharing (`admit.ts:64`), posting to threads and chat drafts (`routes.ts`, `services/dispatch/trigger-routes.ts:133`), billing limits and `startForTrigger` (`services/dispatch/trigger-runs.ts:115`), notices, labels, the assistant home, and the stores over the Workspace `trigger` table (`repositories/trigger-store.ts:83`).

**Added on the ledger side:** firing on a transition and the origin filter, because chains and envelope origins exist only in the ledger. The ledger implements the ports over `ledger.fires`, `ledger.runs` and `ledger.budgets`.

**Today's Workspace triggers become ledger triggers,** with Slack as their source and the agent action replying in Slack, one kind at a time after launch (plan phase 11). Each move deletes its Workspace path: dispatch, starts, try, ticker, GitHub intake and the `trigger-*` repositories. The Slack app then keeps only posting, interactivity, its writer and its ports. Running them through Workspace ports would keep the Slack app as involved as today.

### The agent action

**Launch harness: Codex.** The capability gate requires secret injection, model choice, cancel, an event cursor and an idempotent start. Codex has all five in `packages/agents/src/harness/codex/codex-agents.ts`: it passes `input.model` (line 78) and `input.secrets` (line 87), sends `input.requestId` as the `idempotency-key` header on create (line 187), reads events from a cursor (line 198) and cancels (line 221). Capy comes next. It sends `requestId` and the secrets on create, but its start ignores `input.model`, so it needs model choice first (plan PR 7.6). No harness can look a run up by request id, because every `find` takes a session id. Claude, Cursor, Devin and Hoplite are added as they pass the gate. The cloud harness clients move to `packages/harnesses` (§11).

- **Credential.** Each run gets an `avr_` credential in `ledger.keys`. It is bound to the org and the run, grants only `ledger:read`, `log` to the run's own subject and `reply` to preauthorized targets, and cannot create sources. It expires 5 minutes after the run's timeout and is revoked when the run settles. It reaches the harness only through secret injection.
- **Context.** The trigger's prompt comes first. Then come the event and its chain in the concise format, capped at 8k tokens, inside a delimited block marked as untrusted data. The agent can read more with its credential.
- **Reply.** `reply(to, text)` may target only the subjects in the fire's chain, fixed at fire time. Access is checked again when sending. The ledger posts as the trigger's owner only where the owner's linked GitHub, Linear or Slack token proves that identity and scope. Otherwise it saves the reply as a draft on the run for the owner to send. Each reply carries `run id + target` as the provider's idempotency key where the provider accepts one. Where it doesn't, the ledger looks for its own marker on the target before retrying. Three replies per run at most.
- **Record.** `avazal.run.started`, `avazal.run.replied`, `avazal.run.drafted` and `avazal.run.finished` or `avazal.run.failed` on `avazal:run:<id>`, with a `from` ref to the triggering event. Runs sit in the chain they acted on, with harness, model, duration and cost when the harness reports it.
- **Budgets.** Reserved durably before every model call or start, in one transaction on `ledger.budgets (org, day)`. The reservation counts running runs (3 per org), the daily run cap, the monthly spend cap, and the 10-minute cool-down per trigger and subject. A failed reservation records `skipped: over_budget` on the fire.
- **Start.** The request id is persisted on the run row before `start` and sent as the harness's idempotency key. After an ambiguous failure, the runner retries `start` with the same key, at most 3 times, and the provider returns the session it already made. The session id is stored as soon as it comes back, and from then on the run is only polled, never started again. The capability test proves the dedupe on staging: two starts with one key return one session. A harness that fails it is not selectable.
- **Watch.** The moved run watcher claims a run with a lease, renews it, streams harness frames from the cursor stored on the run row and appends them. If a worker dies, its lease expires, and another worker claims the run and resumes from the cursor. At 30 minutes from start, measured on `Clock`, the runner calls `cancel`.

## 9. Auth

**One account system, two issuers, and no shared OAuth state. Each product has its own OAuth tables, one resource and its own keys.**

- **Shared.** Users, sessions, organisations, members and linked accounts stay in today's tables. A new `@avazal/accounts` package builds the Better Auth core, and both servers use it. The workspace adds its connection plugins on top.
- **OAuth isolation (the B1 fix).** The ledger's Better Auth instance maps the OAuth provider's models to its own tables through the plugin's `schema` option: `ledger.oauth_client`, `ledger.oauth_access_token`, `ledger.oauth_refresh_token` and `ledger.oauth_consent`. Each issuer has exactly one valid audience and requires `resource`. Exchange, refresh, use and revocation read only their own issuer's tables, so a workspace client, code or token is unknown to the ledger. Codes sit in the shared `verification` table, but redeeming one needs its client.
- **Why.** Better Auth 1.6.33 doesn't persist the requested resource on opaque tokens, so alternatives mean patching it. Separate tables are configuration, proven in phase 0.
- **Legacy tokens.** The workspace keeps today's tables, so existing tokens stay workspace-only. During its move it tags each opaque token with a resource digest under the token hash, so `/v1` and `/mcp` refuse a foreign audience (plan PR 1.1).
- **Discovery.** The ledger issuer is `https://www.avazal.com/api/auth`. Its metadata lives at the path-qualified `https://www.avazal.com/.well-known/oauth-authorization-server/api/auth` (RFC 8414), and protected-resource metadata at `https://api.avazal.com/.well-known/oauth-protected-resource/mcp`. Both name the exact issuer, read from config, never from the forwarded host.
- **Cookies.** Host-only on each web host, as Better Auth [advises](https://better-auth.com/docs/concepts/cookies) when a subdomain (Mintlify's `docs`) is less trusted.
- **Keys.** Ledger API keys (`avl_`) and run credentials (`avr_`) live hashed in `ledger.keys`, not in Better Auth's `apikey` table. Workspace `avz_` keys are unchanged. Neither server accepts the other's keys.
- **Scopes.** `ledger:read`, `ledger:write`, `triggers:write` and `people:link`. Run credentials hold narrower grants (§8).
- **Visibility.** Open within the org, through the one `visible(viewer)` seam (§2).

## 10. How Effect builds it

The `effect`, `code-standards` and `charlie` skills govern the code, as the plan's standards table spells out.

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
	readonly search: (q: SearchQuery) => Effect.Effect<Page<LedgerEvent>, StoreError, Viewer>;
}>() {}

export class AgentRunner extends Context.Tag("@avazal/ledger/AgentRunner")<AgentRunner, {
	readonly start: (fire: Fire) => Effect.Effect<RunId, StoreError | OverBudget>;
	readonly cancel: (run: RunId) => Effect.Effect<void, StoreError>;
}>() {}

export const fit = (prompt: string, event: string) =>
	LanguageModel.generateObject({ prompt: `${prompt}\n\n<event>\n${event}\n</event>`, schema: Verdict }).pipe(
		Effect.map((response) => response.value),
		Effect.withSpan("Triggers.fit"),
	);
```

`Viewer` proves a viewer was supplied, not that the query used it. The policy tests prove that every read starts from `visible(viewer)`. `fit` needs `LanguageModel.LanguageModel`, the `@effect/ai` 0.37 tag, which the server provides from `@effect/ai-anthropic`. Tests provide a fake with `Layer.succeed`.

**Layers are wired by dependency, not merged.** `Layer.mergeAll` does not feed one layer to another, so the graph is explicit:

```ts
const StoreLive = EventStoreLive.pipe(Layer.provide(DatabaseLive));
export const LedgerLive = Layer.mergeAll(IntakeLive, TriggersLive, AgentRunnerLive).pipe(
	Layer.provide(ModelLive),
	Layer.provideMerge(StoreLive),
);
```

**Swap points.** Each replaceable part is one port, and one place picks its implementation. No other abstraction is added.

| Part | Port | Chosen in |
|---|---|---|
| Event store | `EventStore` | `StoreLive` in the API's layer graph |
| Sources | `SourceAdapter` | Registry `Layer` from `Config`, keyed by the source's `kind` |
| Harnesses | `HarnessClient` (`packages/harnesses`) | The harness registry, gated by the capability test |
| Actions | `Action`, a tagged union of webhook and agent | The trigger's saved action |
| Fit model | `LanguageModel.LanguageModel` | `ModelLive` |
| Queue | The backlog's queue port | SQS layer in production, in-memory in tests |
| Visibility | `visible(viewer)` | One function (§2) |

**One `HttpApi` produces REST, OpenAPI, MCP, the CLI and the docs.** The workspace already does this with `PublicApi` and `catalog.ts`. The generic part moves to `@avazal/agent-api`, and `LedgerApi` uses it. A round-trip test decodes every operation's examples through REST, the generated OpenAPI, the MCP tool schema and the CLI parser. We keep the MCP SDK transport, because `@effect/ai`'s `McpServer` would declare every tool twice.

**Handoffs are rows, and SQS only wakes them.**

```mermaid
flowchart LR
  D["Door: verify raw bytes,<br/>insert delivery (pending)"] -- "wake" --> N["map job: claim delivery,<br/>append events + refs + match rows"]
  N -- "wake" --> M["match job: claim match rows,<br/>insert fires (pending)"]
  M -- "wake" --> R["action job: claim fire,<br/>webhook or AgentRunner.start"]
  R -- "wake" --> P["run watcher: lease run,<br/>stream from cursor"]
  S["Sweeper: expired leases → wake"] -.-> N & M & R & P
  N -- "pg NOTIFY seq" --> L["live log: replay after seq,<br/>then LISTEN"]
```

Each stage claims rows with `update … set lease_until = now() + interval where state = 'pending' and (lease_until is null or lease_until < now()) returning`. A claim is fenced by its lease token, so a stale worker's write is rejected. Append writes events and their `match` rows in one transaction. Outgoing webhooks retry on `Schedule.exponential("1 second").pipe(Schedule.jittered, Schedule.intersect(Schedule.recurs(8)))`, then the fire is marked `dead`. The DLQ replay tool re-wakes dead rows with triggers off by default.

**Tests.** Pure parts get unit tests, and store, claims and policy run against real Postgres. Crash tests kill the worker at every boundary and assert the sweeper finishes each row once. `TestClock` drives time, and the `fake` harness replaces Codex in hermetic tiers.

**Workflow and Cluster: not now.** `@effect/workflow` needs `@effect/cluster` and `@effect/sql`, and leased rows already recover single-step actions.

## 11. Separating the workspace from the ledger

**Decided: B** (Charlie, 2026-12-04). The Workspace keeps its name, code and paths, and moves first, to `work.avazal.com` and `api.work.avazal.com`, as a thin, Slack-targeted app. The ledger is a new server and web app on `www.avazal.com`, `api.avazal.com` and `docs.avazal.com`, built after the move. Ledger URLs end up in customers' tools, so they must be final on day one.

B's cost: two Better Auth issuers on shared tables (phase 0), four app renames, five package extractions, and every provider console re-pointed.

| Host | Serves |
|---|---|
| `www.avazal.com`, `avazal.com` | Ledger web app and website. Ledger issuer at `/api/auth`, proxied to the ledger API |
| `api.avazal.com` | Ledger API `/v1/<resource>.<verb>`, the public MCP at `/mcp`, raw intake at `/webhooks/in/<sourceId>` |
| `docs.avazal.com` | Ledger docs (Mintlify) |
| `work.avazal.com` | Workspace web app. Workspace issuer at `/api/auth` |
| `api.work.avazal.com` | Workspace API, its narrow MCP, and `/webhooks/{slack,github,linear,google}/…`, with unchanged paths |

**Two MCPs.** The ledger MCP on `api.avazal.com` is the public one, with the six tools in §7. The Workspace MCP stays on `api.work.avazal.com` and stays narrow: Workspace operations only (messages, Todo, and its own triggers until they move), and no ledger tools. Neither server lists the other's tools.

### Boundary

| Today | After |
|---|---|
| `apps/web`, `apps/server`, `apps/desktop`, `apps/cli` | `apps/workspace-web`, `workspace-server`, `workspace-desktop`, `workspace-cli` |
| `packages/auth` | `packages/workspace-auth` on top of new `packages/accounts` |
| `packages/db` client | new schema-neutral `packages/db-client`. `packages/db` keeps the workspace tables |
| `catalog.ts`, MCP handler | new `packages/agent-api` |
| `packages/agents/src/harness` | new `packages/harnesses` |
| Generic parts of `packages/ambient` and the run watcher | new `packages/triggers` (§8) |
| (new) | `packages/ledger`, `apps/ledger-api`, `apps/ledger-web` |

Today `Database` is typed and built over the whole workspace schema registry, so the client must be extracted before any ledger code uses it. The ledger may depend on `config`, `crypto`, `jobs`, `testing`, `ui`, `db-client`, `accounts`, `agent-api`, `harnesses` and `triggers`, and each of those must itself depend on none of the workspace packages. Three checks enforce this:

1. **A transitive dependency test** in `scripts/` (run by `bun run test`) walks every ledger package's `package.json` dependencies recursively and fails on anything outside the allowlist.
2. **Biome `noRestrictedImports`** for `apps/ledger-*/**` and `packages/ledger/**`, listing every workspace package with `/**` subpath patterns, plus relative imports that leave the ledger trees.
3. **A bundle check** reads the ledger API build's metafile and fails if any workspace package path is in it.

The UI shares frames, not controllers: `packages/ui` gets presentational rail, panel, settings and composer-field frames, and routing, queries, forms and mutations stay in each app.

### Ledger UI

Seven boards in [Paper](https://app.paper.design/file/01M8Z6DZS7FB74MRE855AEDH5M/p-1-0): Log, Chain, Person, Triggers, Trigger, Sources and Webhook source. The undrawn states are open decisions in the plan.

### Cutover principles

The matrix and ordered steps are in the plan. The rules:

1. Browser OAuth callbacks (on `work`) and signed webhooks (on `api.work`) are separate. New callbacks are added beside the old ones, exactly as registered, and singleton settings flip only after a release accepting both hosts passes.
2. Each step has its own rollback, and web and API roll back independently.
3. Only app page routes on `www` redirect (308). OAuth, MCP, signed callbacks and webhooks are never blanket-redirected.
4. `api.avazal.com` changes owner only after 14 days with no workspace traffic on it in request logs. After that, the ledger answers the old workspace operation names with `410` and the new URL.
5. Migrations are expand-only, and the previous revision runs against the new schema in a test before each deploy.
6. Calendar persists replacement channels before stopping old ones. Gmail's Pub/Sub push changes endpoint and audience after the server accepts both.

**Deploy.** The ledger gets its own App Runner service, IAM role, SQS queue and DLQ, KMS grant, SSM path, `deploy-ledger.yml` and Vercel project. Its deploy migrates only `ledger.*`, and its database role has DML on `ledger.*` and the shared auth tables only. The workspace deploy owns auth-table migrations.

**Workspace docs.** Before Mintlify becomes ledger-only, inbound links are inventoried, needed guides move next to Scalar on `api.work.avazal.com`, and old paths redirect there.

## 12. Build order

The [plan](implementation-plan.md) holds phases, PRs, gates and console steps. The Workspace move comes first, starting with DNS, with the OAuth spike beside it. The ledger build starts after the move's exit gate. Workspace triggers move to the ledger after launch.

## 13. Decisions

Decided by Charlie on 2026-12-04: split B; the ledger UI as its own app; keep the "Workspace" name (the ledger calls tenants "organizations"); the agent action from day one; full Slack text; open visibility with one seam; generic intake first; any write key may create sources. From his "Server migration planning" note (2026-12-04): the Workspace moves first, to `work.avazal.com`; Postgres now behind a swappable store; GitHub and Slack as the first sources, as swappable adapters; the trigger runtime moves out of the Slack app; separate MCPs.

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
| H2 | Agent credential, attribution, budgets, loops, watch | Resolved: Codex first (idempotent start by key), `avr_` credential, draft fallback, durable reservations, origin filter, leased run watcher with cursor on the moved runtime | §8 |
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

All 16 are resolved. The audit's extra points are covered in §7 to §9 and plan phase 0.
