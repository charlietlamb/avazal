# Event ledger: architecture

Draft, 2026-12-04. Replaces Brain v1. Docs only: nothing is built yet. Why this, and who else is near it: [`landscape.md`](landscape.md).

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
  E --> Q["Query API + MCP<br/>people · timeline · chain"]
  E --> T["Trigger matcher<br/>filters → fit → dispatch"]
  Q --> O1["Claude Code, Cursor,<br/>Slack agents"]
  T --> O2["Runs → replies<br/>(Linear comment, DM, Slack)"]
```

## 2. Data store: Postgres

**Recommendation: one append-only Postgres table, partitioned by month, in the existing database. No ClickHouse for the MVP.**

**Volume.** About 100 events per person per day (60 Slack, 15 GitHub, 10 Linear, 10 agent, 5 webhook): 1k a day for a 10-person team and 5k for 50, or 0.4M and 1.8M rows a year per org. At an average of 3k a day, 100 orgs make 110M rows a year and 1,000 orgs make 1.1B. At about 2 KB per sealed row with indexes, that is about 0.3 TB and 3 TB a year.

**Query shapes.** All three hot queries are org-scoped and touch hundreds of rows, not millions:

| Query | Postgres access path | Expected p95 |
|---|---|---|
| Timeline: a person, today or this week | B-tree range on `(org, actor, occurred_at)` | < 20 ms |
| Chain: one item | Index lookups on subject and refs, ≤ 500 rows | < 50 ms |
| Search with filters | Blind-index GIN within the org, then the time range | < 200 ms |

ClickHouse wins on scans and aggregates over billions of rows. With sealed payloads it could only scan ids and timestamps, which we never need to scan widely.

| | Postgres (partitioned) | ClickHouse | Timescale |
|---|---|---|---|
| Write path and dedupe | Exactly once: `on conflict do nothing` in the job's transaction | Batched inserts; `ReplacingMergeTree` dedupes eventually, so triggers could double-fire | Same as Postgres |
| Hot-query latency at our volume | Tens of ms, index-bound | Similar; reads 8k-row granules where a B-tree reads a few pages | Same as Postgres |
| Ops cost and stack fit | None: Drizzle, Effect, KMS sealing and queues as they are | A second stateful system with a new client, and sealing rebuilt | An extension many managed Postgres hosts lack; its compression gains little on ciphertext |
| Querying sealed data | Envelope and blind index only | Same, so its columnar speed is unused | Same |

**Evidence.**
- [PostHog](https://posthog.com/blog/how-we-turned-clickhouse-into-our-eventmansion) left Postgres for ClickHouse because users run ad-hoc aggregates over properties they define. Our queries are lookups, not aggregates.
- [Sentry](https://blog.sentry.io/introducing-snuba-sentrys-new-search-infrastructure/) built Snuba on ClickHouse for aggregations across new dimensions and [accepts eventual consistency](https://blog.sentry.io/how-to-mutate-data-in-a-system-designed-for-immutable-data/). Triggers need exactly-once delivery, which that gives up.
- [Notion](https://www.notion.com/blog/sharding-postgres-at-notion) keeps 200B+ blocks in Postgres, sharded by workspace ID. Tenant-keyed lookups like ours scale on Postgres, and sharding by org is our later escape hatch.
- [Hatchet](https://hatchet.run/blog/postgres-partitioning) stores hundreds of millions of tasks a day in time-partitioned Postgres. Partitions fixed its bloat and made retention a partition drop.

**Slack stores full text**, sealed like every other source and searchable through the existing blind index; we accept the risk under Slack's API terms ([landscape](landscape.md)). Admins can forget data by source or by person.

**When to switch:** shard Postgres by org once a single primary passes about 3B rows or vacuum falls behind. Add a ClickHouse read model, fed by CDC, when timeline p95 stays above 500 ms after tuning or when cross-org or cross-source aggregates become a product feature.

## 3. Event envelope

```ts
type LedgerEvent = {
  id: EventId;
  organizationId: string;
  occurredAt: Date;          // provider's time
  receivedAt: Date;          // ours
  actorKey: ActorKey | null; // "github:user:583231", resolves to a person (§4)
  source: "slack" | "github" | "linear" | "agent" | "webhook";
  sourceId: string;          // the connection
  private: boolean;          // private channel or repo (§7)
  type: string;              // "github.pull_request.merged"
  subject: SubjectKey;       // "github:pr:<repoId>:42", "linear:issue:<id>"
  refs: readonly Ref[];      // earlier subjects it points at (§5)
  dedupeKey: string;         // unique per (org, source)
  payload: Sealed<unknown>;  // trimmed provider payload
};
type Ref = { subject: SubjectKey; rel: "fixes" | "from" | "contains" | "replies" | "mentions" };
```

Types and subjects come from a closed schema per source. Titles, bodies, names and emails live only in `payload`.

## 4. Identity

**Recommendation: events store the source account; a `person_identities` table maps accounts to people at read time.** The ledger is never rewritten, so a mapping added today also covers last month.

Mappings come from OAuth connections, or from verified email once an admin confirms them, and never from display names. An agent resolves "Charlie" with `people("Charlie")`; when more than one person matches, it gets candidates and asks.

## 5. Linking

**Recommendation: refs are written at ingest, taken only from source IDs. Chains come from a bounded query, not a graph.** LLM-inferred links drift; ours are receipts, and they hold when events arrive out of order. Coding-agent sessions are a primary source (Capy first, then Claude Code via OpenTelemetry), so "which session produced this deploy, from which ticket, at what cost?" is one `chain` call.

| From | Ref | Rule |
|---|---|---|
| PR | `fixes` ticket | Linear key in branch, title or body |
| PR | `from` session | Session link in the PR body |
| Agent session | `from` ticket | The ticket that started it |
| Merge, deploy | `contains` commit | Merge sha; commits in the deploy |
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

## 6. Ingest

**Recommendation: keep the webhooks thin. Store each delivery once, then one job per delivery turns it into events through a pure per-source normalizer.**

Slack appends from the chat-sync apply step, so backfills match live events, and agent sessions append from their run events. Events dedupe on `(org, source, dedupeKey)`, so redeliveries and backfills are safe to replay.

**Generic webhook source.** Everything else, Flight Control and other deploys included, comes in through one per-org endpoint with its own secret. The raw delivery is stored, and a small declared mapping turns it into the envelope (type, actor, subject, refs). Only Slack, GitHub and Linear get first-class connectors.

## 7. Query surface

**Recommendation: three MCP tools, each also a `/v1/ledger` endpoint.**

| Tool | Input | Returns |
|---|---|---|
| `people` | name, handle or "me" | the person and their accounts, or candidates |
| `timeline` | person or team, window, optional sources, types, text | events grouped by chain, each with its latest state |
| `chain` | subject, URL, ticket key or event | the whole chain in time order |

"What's Charlie working on today?" is `people` then `timeline`, which returns, for example, "ENG-42: Capy session → PR #318 → approved, not merged". "Has that shipped?" is `chain`. Tools return events, never rankings of people.

**Visibility:** the MVP is open within the org. Every query goes through one viewer-scoped read path, and events carry a `private` flag, so an access policy (for example on Better Auth roles) can filter there later without touching ingest or the tools.

## 8. Triggers on the ledger

**Recommendation: event triggers read from the ledger through one entry path. Dispatch and the composer stay as they are.**

```mermaid
flowchart LR
  E[ledger append] --> F["match: source, type,<br/>person, chain predicates"]
  F --> P{"fits prompt?"}
  P -- no --> X[fire]
  P -- yes --> V["AI fit check<br/>(decrypts payload)"] --> X
  X --> DSP["existing dispatch<br/>admit → start → run"] --> R[routes]
```

- The Slack and GitHub match paths become one ledger match job. Sources gain Linear, agent sessions and generic webhooks, with plaintext id filters.
- New **chain predicates** ("involves me", "chain has a P0 ticket"). Linear and GitHub already cover single-app triggers, so build only ones that need the chain.
- Trigger code moves from `packages/ambient` to `packages/automations`.

## 9. What gets removed (later, not in this PR)

The `brain_links` layer: the table, the `BrainLinks` service and its callers and tests. Keep the ticket-key parser for refs, and move Owed's "answered" check onto `replies` refs first.

## 10. Build order

1. **Ledger core:** the table, people and identities, GitHub and Linear ingest with dedupe, and a 30-day backfill.
2. **Chains:** agent-session and Slack ingest, ref parsers and `chain`, checked on our own data.
3. **Visibility:** the three MCP tools, Settings → People, and an eval set of about 30 real questions.
4. **Triggers on the ledger:** one match path and chain predicates; move the code to `packages/automations`.
5. **Generic webhooks:** the per-org endpoint and mappings, Flight Control first, then remove the Brain v1 remnants.
6. **Later:** ClickHouse if §2's thresholds trip, and running in the customer's cloud.
