# Event ledger: architecture

Draft, 2026-12-04. Replaces Brain v1. Docs only: nothing is built yet. Why this, and who else is near it: [`landscape.md`](landscape.md). The public MCP and API: [`api.md`](api.md).

## 1. The ledger

One append-only list of everything that happens in a company: Slack, GitHub, Linear, coding-agent sessions, and deploys or anything else that can send a webhook. Each event names its person, source, type and subject, plus the earlier things it points at, so ticket → session → PR → merge → deploy forms one chain. There is no graph. Links come from source IDs, never AI guesses. Agents query it through MCP and the API, and automations fire on it. The web app is the way in; Slack becomes a later output channel.

```mermaid
flowchart LR
  subgraph Sources
    S[Slack]; G[GitHub]; L[Linear]; C[Agent sessions]; H["Generic webhooks<br/>(deploys, infra)"]
  end
  Sources --> W["Webhooks + reconcilers<br/>(store delivery, enqueue)"]
  W --> N["Normalize job"]
  N --> E[("ledger_events<br/>Postgres, sealed payload")]
  I[("person_identities")] -.resolve.-> Q
  E --> Q["Query API + MCP<br/>people · timeline · chain · search"]
  E --> T["Trigger matcher<br/>filters → fit → dispatch"]
  Q --> O1["Claude Code, Cursor,<br/>Slack agents"]
  T --> O2["Runs → replies<br/>(Linear comment, DM, Slack)"]
```

## 2. Data store: Postgres

**Recommendation: one append-only Postgres table in the existing database, unpartitioned at first. No ClickHouse for the MVP.**

**Volume.** About 100 events per person per day (60 Slack, 15 GitHub, 10 Linear, 10 agent, 5 webhook): 1k a day for a 10-person team and 5k for 50, or 0.4M and 1.8M rows a year per org. At an average of 3k a day, 100 orgs make 110M rows a year and 1,000 orgs make 1.1B. At about 2 KB per sealed row with indexes, that is about 0.3 TB and 3 TB a year.

**Query shapes.** All hot queries are org-scoped and touch hundreds of rows, not millions:

| Query | Postgres access path | Expected p95 |
|---|---|---|
| Timeline: a person, today or this week | B-tree range on `(org, actor, occurred_at)` | < 20 ms |
| Chain: one item | Index lookups on subject and refs, ≤ 500 rows | < 50 ms |
| Search with filters | Blind-index GIN on the ledger's own `search_terms`, then the time range | < 200 ms |

ClickHouse wins on scans and aggregates over billions of rows. With sealed payloads it could only scan ids and timestamps, which we never need to scan widely.

| | Postgres | ClickHouse | Timescale |
|---|---|---|---|
| Write path and dedupe | Exactly once: `on conflict do nothing` in the job's transaction | Batched inserts; `ReplacingMergeTree` dedupes eventually, so triggers could double-fire | Same as Postgres |
| Hot-query latency at our volume | Tens of ms, index-bound | Similar; reads 8k-row granules where a B-tree reads a few pages | Same as Postgres |
| Ops cost and stack fit | None: Drizzle, Effect, KMS sealing and SQS jobs as they are | A second stateful system with a new client, and sealing rebuilt | An extension many managed Postgres hosts lack; its compression gains little on ciphertext |
| Querying sealed data | Envelope and blind index only | Same, so its columnar speed is unused | Same |

**Evidence.**
- [PostHog](https://posthog.com/blog/how-we-turned-clickhouse-into-our-eventmansion) moved to ClickHouse for ad-hoc aggregates over user-defined properties. Ours are lookups.
- [Sentry](https://blog.sentry.io/introducing-snuba-sentrys-new-search-infrastructure/) did the same for aggregations and [accepts eventual consistency](https://blog.sentry.io/how-to-mutate-data-in-a-system-designed-for-immutable-data/); triggers need exactly-once.
- [Notion](https://www.notion.com/blog/sharding-postgres-at-notion) keeps 200B+ blocks in Postgres sharded by workspace, our later escape hatch.
- [Hatchet](https://hatchet.run/blog/postgres-partitioning) time-partitions Postgres for hundreds of millions of tasks a day, making retention a partition drop.

**No partitions yet:** a partitioned unique index must include `occurred_at`, which breaks the `(org, source, dedupeKey)` dedupe triggers rely on, and nothing in the repo is partitioned today.

**Slack stores full text**, sealed and blind-indexed like every other source; we accept the risk under Slack's API terms ([landscape](landscape.md)). The MVP takes public channels only (§7).

**Forgetting.** Rows are sealed under a key per connection (a new `ledger:<sourceId>` scope), so removing a source crypto-shreds its events with the existing `destroyScope`. Forgetting a person deletes their rows, the one exception to append-only.

**When to switch:** partition when retention or vacuum needs it, and shard by org past about 3B rows. Add a ClickHouse read model, fed by CDC, when timeline p95 stays above 500 ms after tuning or when cross-org or cross-source aggregates become a product feature.

## 3. Event envelope

```ts
type LedgerEvent = {
  id: EventId;               // "evt_…"
  organizationId: string;
  occurredAt: Date;          // provider's time
  receivedAt: Date;          // ours
  actorKey: ActorKey | null; // "github:user:583231", resolves to a person (§4)
  source: "slack" | "github" | "linear" | "agent" | "webhook";
  sourceId: string;          // the connection
  private: boolean;          // DM, private channel or private repo (§7)
  type: string;              // "github.pull_request.merged"
  subject: SubjectKey;       // "github:pr:<repoId>:42", "linear:issue:<id>"
  refs: readonly Ref[];      // earlier subjects it points at (§5)
  dedupeKey: string;         // unique per (org, source)
  payload: Sealed<unknown>;  // trimmed provider payload
};
type Ref = { subject: SubjectKey; rel: "fixes" | "from" | "contains" | "replies" | "mentions" };
```

Types and subjects come from a closed schema per source. Titles, bodies, names and emails live only in `payload` and its blind-index `search_terms`. `github_delivery.facts` holds PR titles and logins in plaintext today; seal or trim it once normalized.

## 4. Identity

**Recommendation: events store the source account; a `person_identities` table maps accounts to people at read time.** The ledger is never rewritten, so a mapping added today also covers last month.

Mappings come from OAuth connections, or from verified email once an admin confirms them, and never from display names. Slack and GitHub rows derive from `chat_accounts` and the `github-connect` account; Linear users map by email. Bots keep their actor key and no person. An agent resolves "Charlie" with `people("Charlie")`; when more than one person matches, it gets candidates and asks.

## 5. Linking

**Recommendation: refs are written at ingest, taken only from source IDs. Chains come from a bounded query, not a graph.** LLM-inferred links drift; ours are receipts, and they hold when events arrive out of order.

| From | Ref | Rule |
|---|---|---|
| PR | `fixes` ticket | Linear key in branch, title or body (`domain/links/explicit.ts`, needs the connection's team keys) |
| PR | `from` session | Session link in the PR body (`linkedSessionsIn` already parses it) |
| Agent session | `from` ticket | The ticket that started it |
| Merge, deploy | `contains` commit | The PR's stored merge sha; a deploy mapping must send its sha |
| Slack message | `mentions` | Any URL or key above |

`chain` walks refs to depth 6 and at most 500 events.

```mermaid
flowchart LR
  T["linear.issue.created<br/>ENG-42"] --> S["agent.session.started (Capy)<br/>from ENG-42"]
  S --> P["github.pull_request.opened<br/>fixes ENG-42, from session"]
  P --> R["github.review.approved<br/>same PR"]
  R --> M["github.pull_request.merged<br/>contains abc123"]
  M --> D["deploy.succeeded<br/>contains abc123"]
```

Coding-agent sessions are the link nobody else joins. Sessions Avazal starts (Capy today) already write run events. Sessions started elsewhere (Capy directly, Claude Code via OpenTelemetry) need a new intake, so they come later.

## 6. Ingest

**Recommendation: keep the webhooks thin. Store each delivery once, then one job per delivery turns it into events through a pure per-source normalizer.**

GitHub already works this way; Slack applies inline. Linear keeps only ids for one consumer, so Linear ingest is new: fetch the issue through the org's connection on each delivery.

Slack appends from `ChatStore.apply`, which live events and backfills share; agent sessions from their run events. Events dedupe on `(org, source, dedupeKey)`, so redeliveries and backfills are safe to replay.

**Generic webhook source.** Everything else (Flight Control, AWS through EventBridge, other deploys) comes in through one per-org endpoint with its own secret; none exists today. The raw delivery is stored, and a small declared mapping turns it into the envelope. The web app shows each endpoint's recent deliveries and mapping errors. Only Slack, GitHub and Linear get first-class connectors.

## 7. Query surface

**Recommendation: four read tools and one trigger tool, each a `/v1` operation. Design and URLs: [`api.md`](api.md).**

| Tool | Input | Returns |
|---|---|---|
| `people` | name, handle or "me" | the person and their accounts, or candidates |
| `timeline` | person or team, window, optional sources | chains touched in the window, each with its latest state |
| `chain` | subject, URL, ticket key or event | the whole chain in time order |
| `search` | words plus person, source, type and window filters | matching events, newest first |

"What's Charlie working on today?" is `people` then `timeline`, which returns, for example, "ENG-42: Capy session → PR #318 → approved, not merged". "Has that shipped?" is `chain`. Tools return events, never rankings of people. `search` needs every word to match, with no phrases or ranking, because the blind index only knows words and short prefixes.

**Visibility:** the MVP is open within the org, so it ingests only what the org can already see. Slack ingest runs on members' user tokens, which also see their DMs and private channels; those stay out until access control exists. Every query goes through one viewer-scoped read path, and events carry a `private` flag, so an access policy (for example on Better Auth roles) can filter there later without touching ingest or the tools.

## 8. Triggers on the ledger

**Recommendation: the ledger feeds trigger matching for every source except Slack messages, which keep today's match for now. Dispatch and the composer stay as they are.**

```mermaid
flowchart LR
  E[ledger append] --> F["match: source, type,<br/>person, chain predicates"]
  F --> P{"fits prompt?"}
  P -- no --> X[fire]
  P -- yes --> V["AI fit check<br/>(decrypts payload)"] --> X
  X --> DSP["existing dispatch<br/>admit → start → run"] --> R[routes]
```

- GitHub's match job (`GithubTriggerIntake`) becomes the ledger match job; Linear, agent sessions and generic webhooks join it. Trigger sources are a closed database check (`message | schedule | github`), so each new source needs a migration, a `TriggerSource` change and a step in the web trigger builder.
- Source, type and person filters give single-source triggers for free ("a PR I worked on merged", "the ticket was completed"), which are the first ones people ask for. **Chain predicates** ("the deploy contains a PR from a P0 ticket", "tell the customer when their ticket ships") are what nobody else has; add them next.
- Slack messages match inside the AI label pipeline; moving them onto the ledger is a rewrite, so it waits.
- The code stays in `packages/ambient` until Brain v1 is gone.

## 9. What gets removed (later, not in this PR)

The `brain_links` layer: the table, the `BrainLinks` service and its callers and tests. Keep the ticket-key parser for refs, and move Owed's "answered" check onto `replies` refs first.

## 10. Build order

1. **API move:** today's API and MCP move to `/workspace` ([`api.md`](api.md)).
2. **Ledger core:** the table, people and identities, GitHub and Linear ingest with dedupe, and a 30-day backfill.
3. **Chains:** public-channel Slack ingest, sessions Avazal starts, ref parsers and `chain`, checked on our own data.
4. **Query surface:** the public MCP and `/v1`, Settings → People, and an eval set of about 30 real questions.
5. **Triggers on the ledger:** GitHub and Linear on the ledger match, new sources in the builder, then chain predicates.
6. **Generic webhooks:** the per-org endpoint, mappings and delivery log, Flight Control first, then remove Brain v1.
7. **Later:** outside sessions, Slack on the ledger match, private data under access control, partitions or ClickHouse, the customer's cloud.
