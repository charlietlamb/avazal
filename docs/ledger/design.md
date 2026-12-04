# Avazal ledger: design

Final draft for review, 2026-12-04. Docs only: nothing here is built. It replaces the earlier architecture and API drafts. The market and the neighbours are in [`landscape.md`](landscape.md).

## 1. The goal

Avazal today is a Slack-first workspace that Charlie uses every day. The new product is narrower. A team lead asks an agent "what is Charlie working on today?" or "has ENG-42 shipped?" and gets a true answer, and things happen when work moves: "comment on the ticket when its fix deploys". The facts already exist in Slack, GitHub, Linear, agent sessions and deploy tools. Nobody joins them, because each tool knows only its own ids.

So the product is one append-only record of what happened in a company. Anything can write to it, and events point at each other by receipt, not by guess. Agents read it through MCP and the API, and triggers fire on it. Charlie's constraints:

- Anything can come in, and anything can link to anything, with no connector per provider.
- The API and MCP are the product. The web app is for setup, history and triggers.
- The ledger is built lean and on its own. The workspace's 72 operations and two dozen packages do not leak into it, and the workspace loses no features.
- A breaking change now beats a design that costs something forever.

## 2. The centre

The core is small, and everything else calls it. It is one package, `packages/ledger`, with five parts:

| Part | Job |
|---|---|
| Envelope | The one shape of an event (§3) |
| Append | Writes envelopes and their refs, once each |
| Links | Turns sent refs, URLs and ticket keys into subject keys |
| Identity | Maps actor keys to people at read time |
| Reads | `people`, `timeline`, `chain` and `search`, always for a viewer |

Six invariants hold everywhere:

1. **Append-only.** Rows are never updated. There are two exceptions: forgetting a person deletes their rows, and removing a source destroys its key.
2. **Idempotent.** `(org, source, dedupe_key)` is unique, and append is `insert … on conflict do nothing`. Retries, redeliveries and backfills are safe to replay.
3. **Ordered by the sender's time.** Order is `occurred_at`, then `id`. `received_at` records arrival, and nothing depends on arrival order. Pages use `(occurred_at, id)` cursors, so new events never shift a page.
4. **Refs can point at things not yet seen.** A ref stores a subject key, not a row id. It joins when the target arrives, so nothing is rewritten.
5. **Every read has a viewer.** Reads take a `Viewer` (org, member, scopes). Access control later is a filter in that one place.
6. **A trigger fires at most once per event.** Fan-out is at-least-once, and a unique `(trigger, event)` fire key absorbs duplicates.

Adapters, triggers, the API, MCP, the CLI and the web app are thin consumers of the core:

```mermaid
flowchart LR
  subgraph In["Writers"]
    W["POST /v1/events.write<br/>(MCP log)"]; H["POST /webhooks/in/&lt;source&gt;"]; WS["Workspace<br/>(Slack, its own runs)"]
  end
  subgraph Core["packages/ledger: the centre"]
    I[Ingest] --> L[Links] --> S[("EventStore<br/>ledger.events + ledger.refs")]
    ID[Identity] -.-> R
    S --> R["Reads"]
  end
  In --> I
  S --> T["Triggers<br/>match → fit → fire"]
  R --> API["One HttpApi → REST, OpenAPI,<br/>MCP tools, CLI, docs"]
  R --> UI["Web app"]
  T --> OUT["Signed webhooks out"]
```

## 3. The envelope

**Recommendation: one envelope for every source, with open types and subjects, defined once in Effect Schema.** The TypeScript types, the API, OpenAPI, the MCP tool inputs and the database mapping all derive from it.

```ts
export const EventType = Schema.String.pipe(
	Schema.pattern(/^[a-z0-9-]+(\.[a-z0-9_-]+)+$/),
	Schema.maxLength(100),
	Schema.brand("EventType"),
);
export const SubjectKey = Schema.String.pipe(
	Schema.pattern(/^[a-z0-9-]+:\S+$/),
	Schema.brand("SubjectKey"),
);
export const Ref = Schema.Struct({ to: Schema.Union(SubjectKey, EventId), rel: Schema.String });

export class EventInput extends Schema.Class<EventInput>("EventInput")({
	type: EventType, // "github.pull_request.merged", "capy.session.started"
	subject: SubjectKey, // "github:pr:<repoId>:42", "url:https://…"
	title: Schema.String.pipe(Schema.maxLength(300)),
	occurredAt: Schema.optional(Schema.DateTimeUtc),
	actor: Schema.optional(ActorKey), // "<source>:<kind>:<id>"
	refs: Schema.optionalWith(Schema.Array(Ref), { default: () => [] }),
	text: Schema.optional(Schema.String),
	url: Schema.optional(Schema.String),
	data: Schema.optional(Schema.Unknown),
	idempotencyKey: Schema.optional(Schema.String),
	private: Schema.optionalWith(Schema.Boolean, { default: () => false }),
}) {}
```

A stored `LedgerEvent` adds `id` (`evt_…`), `organizationId`, `sourceId` (`src_…`), `source`, `receivedAt` and `dedupeKey`. Its `title`, `text` and `data` are sealed.

- Types are lowercase and dotted, and they start with the source's name. The `github.` and `linear.` prefixes belong to sources that use those presets, and `slack.` belongs to the workspace's Slack writer (§5).
- Subjects are `<namespace>:<kind>:<id>`. Any URL is also a subject (`url:` plus the normalised URL), so two systems that mention the same link join without agreeing on ids.
- Ids, types, subject keys and times are plaintext. Titles, bodies, names and emails live only in sealed fields and in their blind-index `search_terms`.

## 4. Store: Postgres

**Recommendation: append-only tables in a `ledger` Postgres schema, in the existing database, unpartitioned at first. No ClickHouse for the MVP.** The ledger owns its tables and migrations (`ledger.events`, `ledger.refs`, `ledger.sources`, `ledger.deliveries`, `ledger.identities`, `ledger.fires`). It can move to its own database later without touching the workspace.

**Volume.** About 100 events per person per day (60 Slack, 15 GitHub, 10 Linear, 10 agent, 5 other). That is 1k a day for a 10-person team and 5k for 50, or 0.4M and 1.8M rows a year per org. At an average of 3k a day, 100 orgs make 110M rows a year and 1,000 orgs make 1.1B. At about 2 KB per sealed row with indexes, that is about 0.3 TB and 3 TB a year. Open ingest makes one org's volume unbounded, so each org has a cap (§5).

**Query shapes.** Every hot query is scoped to one org and touches hundreds of rows, not millions. Open types do not change this: a B-tree does not care how many distinct values it holds, and a type prefix such as `capy.session.` is a range scan.

| Query | Access path | Expected p95 |
|---|---|---|
| Timeline: a person, today or this week | B-tree range on `(org, actor, occurred_at)` | < 20 ms |
| Events of a type or type prefix | B-tree range on `(org, type, occurred_at)` | < 20 ms |
| Chain: one item | `(org, subject)` and `ledger.refs (org, to)`, ≤ 500 rows | < 50 ms |
| Search with filters | Blind-index GIN on `search_terms`, then the time range | < 200 ms |

| | Postgres | ClickHouse | Timescale |
|---|---|---|---|
| Dedupe | Exact: `on conflict do nothing` in the job's transaction | `ReplacingMergeTree` dedupes eventually, so triggers could fire twice | Same as Postgres |
| Latency at our volume | Tens of ms, bound by indexes | Similar. It reads 8k-row granules where a B-tree reads a few pages | Same as Postgres |
| Ops and fit | None: Drizzle, Effect, KMS sealing and SQS jobs as they are | A second stateful system, a new client and sealing rebuilt | An extension that many managed hosts lack. Compression gains little on ciphertext |

- [PostHog](https://posthog.com/blog/how-we-turned-clickhouse-into-our-eventmansion) moved to ClickHouse for ad-hoc aggregates over properties that users define. Our queries are lookups.
- [Sentry](https://blog.sentry.io/introducing-snuba-sentrys-new-search-infrastructure/) did the same for aggregations and [accepts eventual consistency](https://blog.sentry.io/how-to-mutate-data-in-a-system-designed-for-immutable-data/). Triggers need exact dedupe.
- [Notion](https://www.notion.com/blog/sharding-postgres-at-notion) keeps 200B+ blocks in Postgres, sharded by workspace. Sharding by org is our later escape route.
- [Hatchet](https://hatchet.run/blog/postgres-partitioning) partitions Postgres by time for hundreds of millions of tasks a day, so retention becomes a partition drop.

**No partitions yet.** A unique index on a partitioned table must include `occurred_at`, which breaks the `(org, source, dedupe_key)` dedupe. Nothing in the repo is partitioned today.

**Slack keeps full text**, sealed and blind-indexed like every other source. We accept the risk under Slack's API terms ([landscape](landscape.md)). The MVP takes public channels only (§9).

**Forgetting.** Rows are sealed under one key per source (a `ledger:<sourceId>` scope), so removing a source crypto-shreds its events with the existing `destroyScope`. Forgetting a person deletes their rows.

**When to switch.** Partition when retention or vacuum needs it, and shard by org past about 3B rows. Add a ClickHouse read model fed by CDC when timeline p95 stays above 500 ms after tuning, when one org sends over 1M events a day, or when cross-org aggregates become a feature.

## 5. Ingest

**Recommendation: one generic intake. Every event takes one path: store the delivery, map it to envelopes, then append. No provider gets a connector.**

**Two doors, one pipe.**

- `POST /v1/events.write` takes up to 100 events in envelope shape, with a `ledger:write` key or OAuth token. The MCP `log` tool calls it.
- `POST /webhooks/in/<sourceId>` takes any raw JSON from systems that can't shape their own, such as deploy tools, EventBridge and Capy. It checks the source's signature.

**Sources.** A source (`src_…`) is a per-org record with a name, a secret, a signature scheme, an optional mapping and limits. Any key with `ledger:write` creates a source by naming it, so nothing needs setting up first. The web app lists sources with their recent deliveries and errors.

**Signature schemes are a setting, not a connector.** The default is [Standard Webhooks](https://www.standardwebhooks.com/) (`webhook-id`, `webhook-timestamp`, `webhook-signature`: HMAC-SHA256 with a five-minute tolerance). A source can choose `github` (`X-Hub-Signature-256`) or `linear` (`Linear-Signature`) instead. Each scheme is a pure function of about 20 lines. With a preset mapping, a customer points a GitHub org webhook or a Linear webhook at their source URL, and PRs and issues land with no OAuth and no API calls.

**Mapping.** A mapping picks type, subject, actor, time, title, refs and dedupe key from paths in the JSON. The presets are mappings: data, not code. A delivery with no mapping lands as `<source>.received`, sealed, searchable and able to fire triggers. Adding a mapping later re-normalises the stored deliveries.

**Slack and the workspace's own runs come from the workspace.** Slack needs an installed OAuth app, and the workspace already owns that app. The workspace becomes one more writer: its sync calls `events.write` with a service key for public-channel messages, and its agent runs log their sessions the same way. DMs and private channels stay out until access control exists.

**Dedupe.** The dedupe key is the writer's `idempotencyKey`, then the `webhook-id`, then a hash of type, subject, time and payload.

**Limits.** 256 KB per event and 1 MB per delivery (413 above that). Each org gets 20 events a second with bursts to 500 and a daily cap by plan (429 with `Retry-After`).

## 6. Identity and links

**Identity: events store the writer's actor key, and `ledger.identities` maps keys to people at read time.** The ledger is never rewritten, so a mapping added today also covers last month.

Mappings never come from display names. They come from three places:

- **Linked accounts.** A member who signs in with or links GitHub, Google or Slack has an `account` row, so `github:user:<id>` maps to them automatically.
- **Email hints.** A writer may send an email hint with an actor. A hint that matches a member's verified email shows as a suggestion in **Settings → People**, and one confirmation maps the actor's past and future events.
- **Trusted writers.** The workspace calls `people.link` for accounts it verified through OAuth.

Writes with a member's key or through MCP default the actor to that member. Bots keep their actor key and no person. An agent resolves "Charlie" with `people("Charlie")`. When more than one person matches, it gets candidates and asks.

**Links: refs are written at ingest, by the writer or parsed from ids and URLs. Chains come from a bounded query, not a graph.** Links that an LLM infers drift, but ours are receipts. `ledger.refs (org, to, event_id, rel)` is written in the same transaction as the event, so "everything that points at this" is one index lookup.

| From | Ref | Rule |
|---|---|---|
| Any event | anything | Refs the writer sends, plus URLs and ticket keys in its title or text |
| PR | `fixes` ticket | Linear key in the branch, title or body |
| PR | `from` session | Session link in the PR body |
| Merge, deploy | `contains` commit | The merge sha. A deploy must send its sha |
| Slack message | `mentions` | Any URL or key above |

`chain` walks refs in both directions, to depth 6 and at most 500 events. Coding-agent sessions are the link that nobody else joins. Capy writes through the generic intake like anything else, by webhook or with `log` from inside the session.

```mermaid
flowchart LR
  T["linear.issue.created<br/>ENG-42"] --> S["capy.session.started<br/>from ENG-42"]
  S --> P["github.pull_request.opened<br/>fixes ENG-42, from session"]
  P --> M["github.pull_request.merged<br/>contains abc123"]
  M --> D["flight-control.deploy.succeeded<br/>contains abc123"]
```

## 7. Reads: the public tools and API

**Recommendation: four read tools, one write tool and one trigger tool. Each tool is a `POST /v1/<resource>.<verb>` operation.**

| Tool | Operation | Input | Returns |
|---|---|---|---|
| `people` | `people.find` | name, handle, email or `me` | Up to 5 people with their accounts. One result means resolved |
| `timeline` | `timeline.get` | `person_id` or `team`, `since`/`until` (default today), `sources` | Chains the person touched, newest first, each with its latest state |
| `chain` | `chains.get` | event id, subject, URL or ticket key | The chain in time order |
| `search` | `events.search` | `text`, `person_id`, `sources`, `types`, window | Matching events, newest first. Every word must match |
| `log` | `events.write` | `type`, `subject`, `title`, `refs`, optional `text`, `url`, `idempotency_key` | The stored event and its chain |
| `triggers` | `triggers.list`/`create`/`update`/`delete` | the composer's fields | The trigger as the web app saves it |

"What's Charlie working on today?" is `people` then `timeline`, which returns, for example, "ENG-42: Capy session → PR #318 → approved, not merged". "Has that shipped?" is `chain`. Tools return events, never rankings of people. `search` has no phrases or ranking, because the blind index knows only words and short prefixes.

**HTTP shape.** We keep today's convention: RPC-style `POST` with a JSON body. Every object has `object` (`event`, `person`, `chain`, `trigger`) and a prefixed id. Lists return `{ items, nextCursor }`, 25 by default and 100 at most. Errors keep today's envelope plus a `hint` that names the fix ("2 people match Charlie; pass person_id"). There is no versioning until the first breaking change, and then a dated `Avazal-Version` header.

**Small answers.** An event is `at`, `person` (a name), `source`, `type`, `title`, `url` and `chain`, and `format: "detailed"` adds refs and a trimmed body. `timeline` collapses each chain to its latest state, so a day is about 20 lines. Responses stop near 8k tokens and say how to narrow the query.

These rules come from [Anthropic's guide to agent tools](https://www.anthropic.com/engineering/writing-tools-for-agents), [Linear's MCP](https://linear.app/docs/mcp) (one URL, a key or OAuth on one `Bearer` header) and [Stripe's API](https://docs.stripe.com/api/pagination) (typed objects, prefixed ids, capped cursors).

## 8. Triggers

**Recommendation: ledger triggers match, check fit and fire. Their action is a signed webhook. The workspace's triggers stay as they are.**

- **Match** filters on source, type (exact or prefix), subject, person and refs, so single-source triggers come free ("a PR I worked on merged"). **Chain predicates** come next ("the deploy contains a PR from a P0 ticket"), and they are what nobody else has.
- **Fit.** A trigger with a prompt runs one `LanguageModel.generateObject` call from `@effect/ai` with a Schema verdict. `packages/ai` is not reused, because it depends on the workspace's agents, chat and mail packages.
- **Fire** inserts into `ledger.fires`, which is unique on `(trigger, event)`, then sends a Standard Webhooks POST with the event and its chain.
- **Actions** start as webhooks only. Capy, a deploy tool or a Slack workflow can act on them. Charlie's agent runs keep working because the workspace subscribes with a webhook and calls its existing dispatch. A native "run an agent" action waits until the ledger has its own runner.

Chain predicates are checked again on each new event in the chain, so "tell the customer when their ticket ships" needs no long-running wait.

## 9. Auth

**Recommendation: one account system and two products. Each product has its own issuer, its own host-only cookies and its own scopes.**

- **Shared.** Users, organisations, members, `avz_` keys and OAuth clients and tokens stay in today's tables. A new `@avazal/accounts` package holds the Better Auth core (users, sessions, organisations, magic link, Google sign-in, API keys and the OAuth provider). Both servers build their auth from that package. The workspace adds its connection plugins (Slack, Gmail, GitHub connect and the desktop link) on top.
- **Separate.** The ledger's issuer is `https://www.avazal.com/api/auth`, and the workspace's issuer moves with its host. Cookies stay host-only. Better Auth [advises against](https://better-auth.com/docs/concepts/cookies) cross-subdomain cookies when other subdomains are less trusted, and `docs.avazal.com` is hosted by Mintlify. Signing in to each product is one click with Google.
- **Scopes.** The ledger has three scopes: `ledger:read`, `ledger:write` and `triggers:write`. The workspace keeps its 16. A key holds scopes from one product, and each server rejects keys that hold none of its scopes. Raw webhooks use only their source's secret, so a leaked deploy-tool secret can write only as that source.
- **Audience.** OAuth tokens are bound to one MCP resource, and `verify` checks the audience. That check is missing today in `OAuthGrants.verify`. Each server builds its resource URL from config and never from the forwarded host.
- **Visibility.** The MVP is open within the org, so it ingests only what the org can already see. Writers can mark events private.

## 10. How Effect builds it

**Schema is the single source.** `EventInput`, `LedgerEvent`, the errors (`Schema.TaggedError` with HTTP status annotations) and every request and response are schemas in `@avazal/ledger/schema`. The Drizzle tables map to them, and no interface is written by hand.

**Services are `Context.Tag`s, and layers wire them.** Every method has one `Effect.withSpan` and log annotations for `orgId`, `sourceId` and `eventId`, never for payloads.

```ts
export class EventStore extends Context.Tag("@avazal/ledger/EventStore")<EventStore, {
	readonly append: (org: OrgId, events: ReadonlyArray<Normalized>) => Effect.Effect<ReadonlyArray<Appended>, StoreError>;
	readonly timeline: (q: TimelineQuery) => Effect.Effect<Page<ChainSummary>, StoreError, Viewer>;
	readonly chain: (ref: ChainRef) => Effect.Effect<Chain, StoreError | NotFound, Viewer>;
	readonly search: (q: SearchQuery) => Effect.Effect<Page<LedgerEvent>, StoreError, Viewer>;
}>() {}

export class Links extends Context.Tag("@avazal/ledger/Links")<Links, {
	readonly resolve: (input: EventInput, source: Source) => Effect.Effect<ReadonlyArray<Ref>>;
}>() {}

export class Identity extends Context.Tag("@avazal/ledger/Identity")<Identity, {
	readonly find: (query: string) => Effect.Effect<People, StoreError, Viewer>;
	readonly resolve: (keys: ReadonlyArray<ActorKey>) => Effect.Effect<ReadonlyMap<ActorKey, Person>, StoreError, Viewer>;
	readonly link: (key: ActorKey, person: PersonId) => Effect.Effect<void, StoreError, Viewer>;
}>() {}

export class Ingest extends Context.Tag("@avazal/ledger/Ingest")<Ingest, {
	readonly write: (source: Source, events: ReadonlyArray<EventInput>) => Effect.Effect<Receipt, IngestError>;
	readonly receive: (source: Source, delivery: RawDelivery) => Effect.Effect<Receipt, IngestError | BadSignature>;
}>() {}

export class Triggers extends Context.Tag("@avazal/ledger/Triggers")<Triggers, {
	readonly match: (event: LedgerEvent) => Effect.Effect<ReadonlyArray<Fire>, StoreError>;
}>() {}
```

Reads carry `Viewer` in their requirements, so the compiler refuses a read without one (invariant 5). `LedgerLive = Layer.mergeAll(EventStoreLive, LinksLive, IdentityLive, IngestLive, TriggersLive)` is provided once in the server, with `DbLive`, the KMS `SealingLive` from `@avazal/crypto` and the SQS `JobQueue` from `@avazal/jobs`.

**One `HttpApi` produces REST, OpenAPI, MCP, the CLI and the docs.** The workspace already builds `PublicApi` from `HttpApiGroup`s with scope and risk annotations (`packages/schema/src/public/rpc.ts`). Its `catalog.ts` reads `OpenApi.fromApi` to produce MCP tool schemas and CLI operations, and `bun run docs:generate` writes the Mintlify reference. The ledger does the same with a `LedgerApi`. The generic part of `catalog.ts` and the MCP handler moves to a small shared `@avazal/agent-api` package that takes any `HttpApi`. We keep the MCP SDK transport that already works. `@effect/ai`'s `McpServer` would make us declare every tool a second time.

**Streams carry intake to fan-out.** Durable steps cross SQS, because App Runner runs several instances and an in-memory queue dies with its instance.

```mermaid
flowchart LR
  D["Door: verify, store delivery"] -- "SQS, dedupe = delivery id" --> N["normalize job<br/>Stream.mapEffect(map → Links)"]
  N --> A["EventStore.append<br/>one transaction: events + refs"]
  A -- "SQS, dedupe = event id" --> M["match job<br/>Triggers.match → fires"]
  A -- "pg NOTIFY" --> P["PubSub.sliding → Stream<br/>live log in the web app"]
```

- The normalize job enqueues a match job for every event in the delivery, whether it was new or not, so a crash between append and enqueue heals on retry.
- Backfills and bulk writes pass through `Stream.groupedWithin(100, "50 millis")` into one multi-row insert. A bounded `Queue` gives backpressure.
- The live log uses `@avazal/db/listen` (Postgres `LISTEN`) feeding a `PubSub.sliding`, the same pattern as `ChatHints` in `packages/chat`. That path is best effort. It shows events, and it never fires triggers.

**Retries and time.** Outgoing webhooks retry on `Schedule.exponential("1 second").pipe(Schedule.jittered, Schedule.intersect(Schedule.recurs(8)))`, then land in the job queue's DLQ. `received_at`, rate-limit buckets and the signature tolerance all read `Clock`.

**Tests swap layers.** `Links`, the mapping and the signature schemes are pure, so unit tests cover them. `EventStore` runs against real Postgres in integration tests (`bun run db:up`). `@avazal/jobs/test-job-queue` replaces SQS, `TestClock` moves time for tolerances and limits, and `Layer.succeed(LanguageModel, …)` fakes the fit check.

**Workflow and Cluster: not now.** `@effect/workflow` needs a `WorkflowEngine`. The durable engine is `ClusterWorkflowEngine`, which needs `Sharding` and `MessageStorage` from `@effect/cluster` and an `@effect/sql` client. Our database access is Drizzle. Triggers are one match job and one webhook with retries, which `packages/jobs` already does with dedupe, backoff and a DLQ. Revisit Workflow when an action has several durable steps with waits, such as a native agent runner.

## 11. Separating the workspace from the ledger

### The decision

| | A. `/workspace` path prefix (PR #1193) | B. Workspace on its own subdomain | C. Ledger on a new subdomain, workspace stays |
|---|---|---|---|
| Workspace code | All 72 operations, MCP and docs move paths. Discovery becomes per path. One server serves two audiences behind a feature gate | Paths unchanged. Origins become config, then the host changes | None |
| Ledger code | Shares a process, router, auth middleware and deploy with the workspace | Its own server, web app and deploy | Its own server, web app and deploy |
| Ledger URLs | Final | Final | `ledger.avazal.com` for good, or a move after customers have pasted the webhook URLs |
| Risk | Large refactor of a live server | One host move, done while the only users are us | Lowest now, highest later |
| Lost features | None | None | None |

**Recommendation: B.** The workspace keeps its code, paths and deployments, and it moves to `workspace.avazal.com` and `api.workspace.avazal.com`. The ledger is a new server and a new web app that take `www.avazal.com`, `api.avazal.com` and `docs.avazal.com`.

A loses because every ledger request would pass through workspace code. The single server would carry both audiences, and every workspace change would redeploy the ledger. C loses because ledger URLs end up in customers' deploy tools and agent configs, so the ledger's hosts must be final on the first day. The workspace's URLs live only in our own consoles and Charlie's machines, so now is the cheapest time to move them.

B also deletes most of PR #1193's API plan. Nothing moves to `/workspace/*`, per-path discovery and the feature gate go away, and `/v1` and `/mcp` keep their paths.

### Hosts after the move

```mermaid
flowchart LR
  subgraph Ledger["Ledger (new)"]
    LW["www.avazal.com<br/>apps/ledger-web, Vercel"]; LA["api.avazal.com<br/>apps/ledger-api, App Runner"]; LD["docs.avazal.com<br/>apps/docs, Mintlify"]
  end
  subgraph Workspace["Workspace (today's apps, renamed)"]
    WW["workspace.avazal.com<br/>apps/workspace-web"]; WA["api.workspace.avazal.com<br/>apps/workspace-server"]; WD["desktop + CLI"]
  end
  DB[("One Postgres<br/>public.* workspace · ledger.* ledger<br/>auth tables shared")]
  LA --> DB; WA --> DB
  WA -- "events.write, people.link" --> LA
  LA -- "trigger webhooks" --> WA
```

| URL | Serves | Notes |
|---|---|---|
| `https://api.avazal.com/mcp` | Ledger MCP | `resource: https://api.avazal.com/mcp` |
| `https://api.avazal.com/v1/<resource>.<verb>` | Ledger API | `/v1/openapi.json` feeds docs.avazal.com |
| `https://api.avazal.com/webhooks/in/<sourceId>` | Raw ingest | Signed with the source's secret |
| `https://api.avazal.com/.well-known/oauth-protected-resource` | Ledger resource metadata | Also at `…/oauth-protected-resource/mcp` |
| `https://www.avazal.com/api/auth` | Ledger issuer | `/.well-known/oauth-authorization-server` on both hosts, proxied by www |
| `https://api.workspace.avazal.com/mcp`, `/v1/…`, `/v1/docs` | Workspace MCP, API and Scalar reference | Unchanged paths |
| `https://workspace.avazal.com/api/auth` | Workspace issuer | Audience `https://api.workspace.avazal.com/mcp` |
| `https://api.workspace.avazal.com/webhooks/{slack,github,linear,google}/…` | Provider webhooks | Unchanged paths |

```bash
claude mcp add --transport http avazal https://api.avazal.com/mcp
claude mcp add --transport http avazal-workspace https://api.workspace.avazal.com/mcp
```

### Where the ledger UI lives

**Recommendation: in `apps/ledger-web`, not inside the workspace app. It looks like the Paper boards, and it reuses the shell and components through `packages/ui`.** The Paper thread proposes the dark theme, Events in the left icon rail, Triggers and Sources under Settings, and the approved "Final · triggers" boards. All of that stands, because the boards describe the look, not which app holds the code. Before the ledger UI starts, two parts move into `packages/ui` as components that take props and know no workspace data: the shell (the icon rail, the panel and the settings layout from `apps/web/src/components/shell`) and the trigger composer (`components/triggers/compose`). Both apps then use them.

The trade-off is a week now against coupling later. Building inside the workspace app is faster at first, because the composer, Settings and sign-in are already there. But the ledger would then ship in the workspace's bundle, routes, auth wiring and desktop shell, and it could not take `www.avazal.com` without being pulled out again. A separate app costs the extraction of the shell and composer once. Both questions settle together. If Charlie wants the ledger inside the existing app, the right split is A, not B.

### Renamed, moved and shared

| Today | After | Notes |
|---|---|---|
| `apps/web` (`@avazal/web`) | `apps/workspace-web` | Marketing pages move to `apps/ledger-web` when it ships |
| `apps/server` | `apps/workspace-server` | Paths unchanged |
| `apps/desktop` | `apps/workspace-desktop` | Workspace only |
| `apps/cli` | `apps/workspace-cli` | Default URL `api.workspace.avazal.com`. A ledger CLI is generated later |
| `apps/docs` | `apps/docs` | Ledger docs only. The workspace keeps Scalar at `/v1/docs` |
| `packages/auth` | `packages/workspace-auth` + new `packages/accounts` | Core auth moves to `accounts`. Connection plugins stay |
| `catalog.ts`, MCP handler | new `packages/agent-api` | Generic over any `HttpApi` |
| (new) | `packages/ledger`, `apps/ledger-api`, `apps/ledger-web` | The centre, its server and its UI |

The ledger may depend on `config`, `crypto`, `jobs`, `ui`, `testing`, `accounts`, `agent-api`, and `db` for its client and the auth and crypto tables. Everything else is workspace-only: `access`, `agents`, `ai`, `ambient`, `billing`, `calendar`, `chat`, `chat-sync`, `contacts`, `contract`, `documents`, `email`, `fakes`, `fixtures`, `gmail`, `google-sync`, `linear`, `mail`, `scheduling`, `schema` and `slack`. The two products meet at the database's auth tables, through `accounts`, and over HTTP (`events.write`, `people.link` and trigger webhooks). The workspace may import `@avazal/ledger/schema` to type its writes. The reverse is never allowed.

### Keeping the ledger clean

Three checks enforce the rule, and two of them exist already:

1. **Declared dependencies.** Bun installs workspaces in isolated mode (for example, `apps/server/node_modules/@avazal` holds only the packages that `apps/server` declares). A ledger package that does not declare `@avazal/chat` cannot resolve it, so `typecheck` fails.
2. **knip** already reports unlisted and unused dependencies on every commit.
3. **One Biome rule for subpaths.** Add an override for `apps/ledger-*/**` and `packages/ledger/**` with `style.noRestrictedImports`, using `patterns: [{ group: ["@avazal/db/schema", "@avazal/db/schema/!(auth|crypto)/**"], message: "Ledger code uses ledger tables or @avazal/accounts" }]`.

### Migration steps

Each step can ship alone. Old hosts keep serving the workspace until step 6, so every step before it can be undone with a config change.

| # | Step | Verified by | Rolled back by |
|---|---|---|---|
| 1 | Read the workspace origins from config: `API_ORIGIN`, `SITE_ORIGIN` and `DOCS_ORIGIN` in `endpoints.ts` and `public-site.ts`, and `validAudiences` in `mcp-provider.ts`. Accept both audiences during the move. Fix the missing audience check | Pre-commit checks, `96-mcp-oauth.spec.ts` against both hosts | Revert the PR |
| 2 | Add `workspace.avazal.com` to the existing Vercel project and `api.workspace.avazal.com` to the `avazal-server` App Runner service (up to [five domains per service](https://docs.aws.amazon.com/apprunner/latest/dg/manage-custom-domains.html)). Both hosts serve the same deployment | `curl /healthz/deep` on both, sign in on the new host | Remove the domains |
| 3 | Add the new callback and redirect URLs in every provider console, next to the old ones | Nothing changes yet | Remove them |
| 4 | Change the server's SSM values and Vercel env to the new hosts. Change the single-URL settings: Slack event and interactivity URLs, the GitHub App webhook, Linear webhooks and the Pub/Sub push endpoint. Redeploy. App routes on www return 308 to `workspace.avazal.com` | Sign-in, Slack connect, a GitHub "Recent deliveries" 200, Slack's URL check, a Gmail push, deep health | Restore the old values (still registered) and redeploy |
| 5 | Release the desktop app with `AVAZAL_API_URL` and `AVAZAL_WEB_URL` set to the new hosts, and set the CLI default. Charlie re-adds the MCP servers | `update-local`, sign in, the local MCP forwards | Old builds still work, because the old hosts still serve |
| 6 | Rename the apps and `packages/auth`, extract `accounts` and `agent-api`, and update turbo, knip, the deploy workflow's paths and the Vercel Root Directory | Pre-commit checks, a Vercel preview build, `deploy-server.yml` from the branch | Revert, and set the Root Directory back |
| 7 | When the ledger is live, move `api.avazal.com` to a new `avazal-ledger` App Runner service and www to the new Vercel project, with its own `deploy-ledger.yml` | Ledger health, MCP OAuth discovery on `api.avazal.com` | Associate the domains with the workspace again (minutes to hours for certificate validation) |
| 8 | After 30 days, remove the old URLs from the consoles and the old audience from config | Provider dashboards show no traffic to the old URLs | Add them back |

The breaking changes are accepted: Charlie signs in once more on the new host, re-adds MCP clients and installs one desktop update.

### Settings Charlie changes by hand

- **DNS:** `workspace` → Vercel and `api.workspace` → App Runner, plus their certificate validation records. In step 7, re-point `www`, the apex and `api`.
- **Vercel:** the domain on the workspace project, `AUTH_SERVER_URL` and `BETTER_AUTH_URL`, the Root Directory after the rename, and a new project for `apps/ledger-web`.
- **AWS:** the App Runner custom domain, the SSM values under `avazal/server/core` (`BETTER_AUTH_URL`, `AUTH_TRUSTED_ORIGINS`, `SLACK_REDIRECT_URL`, `GITHUB_APP_REDIRECT_URL`), and the `AVAZAL_API_URL` Actions variable.
- **Slack app:** the three redirect URLs (`/api/auth/oauth2/callback/{slack,slack-connect,slack-signin}`) and the event and interactivity request URLs. Update `infra/slack/manifest.prod.yml` to match.
- **GitHub App:** the callback URL and the webhook URL.
- **Google Cloud:** the OAuth client's redirect URIs and JavaScript origins, and the Pub/Sub push subscription endpoint.
- **Linear OAuth app:** the callback URL and the webhook URL.

## 12. Build order

1. **Move the workspace:** migration steps 1 to 6.
2. **The centre:** `packages/ledger` with the tables, sources, both doors, mapping, the `github` and `linear` presets, dedupe, limits and identity.
3. **Reads:** `apps/ledger-api` with `LedgerApi`, `log` first, then `people`, `timeline`, `chain` and `search`, judged on an eval set of about 30 real questions.
4. **Writers:** the workspace writes Slack public channels and its agent runs, with a 30-day backfill. Capy and Flight Control are the first outside senders.
5. **Web app and triggers:** `apps/ledger-web` with sources, People and the event log, then triggers with webhook actions and chain predicates. Then migration step 7.
6. **Later:** Brain v1's removal in the workspace, private data under access control, partitions or ClickHouse, a native agent runner and running in the customer's cloud.

## 13. Open decisions

| Decision | Recommended default |
|---|---|
| Ledger UI: its own app (B) or inside the workspace app (A) | Its own app, reusing the shell and composer through `packages/ui` |
| Product name "Workspace". The app already calls an org a workspace (`/$workspace` routes, "Join an Avazal workspace") | Keep "Workspace" for the old product. The ledger calls tenants "organizations" |
| The workspace's Mintlify guides | Delete them. Scalar at `api.workspace.avazal.com/v1/docs` and the MCP's own instructions cover Charlie |
| What `api.avazal.com/mcp` serves before the ledger ships | The workspace, as today, until step 7 |
| A native "run an agent" trigger action | Wait. Use webhooks to the workspace's dispatch until a customer needs it |
