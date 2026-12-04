# Event ledger: architecture

Draft, 2026-12-04. Replaces Brain v1. Docs only: nothing is built yet. Why this, and who else is near it: [`landscape.md`](landscape.md). The public MCP and API: [`api.md`](api.md).

## 1. The ledger

One append-only list of everything that happens in a company, and anything can write to it: Capy and other coding agents, deploys, infra, scripts, and Slack, GitHub and Linear. Each event names its person, source, type and subject, plus any events or subjects it points at, so ticket → session → PR → merge → deploy forms one chain and any event can link to any other, across sources. There is no graph and no AI guessing: links are sent by the writer or parsed from IDs and URLs. Agents read and write it through MCP and the API, and automations fire on it. The web app is the way in; Slack becomes a later output channel.

```mermaid
flowchart LR
  A["Any system<br/>(Capy, agents, deploys, scripts)"] -- "API key or<br/>signed webhook" --> IN
  S[Slack] & G[GitHub] & L[Linear] -- adapters --> IN["One intake<br/>(store delivery, enqueue)"]
  IN --> N["Normalize: map → envelope"]
  N --> E[("ledger_events + ledger_refs<br/>Postgres, sealed")]
  I[("person_identities")] -.resolve.-> Q
  E --> Q["API + MCP<br/>people · timeline · chain · search · log"]
  E --> T["Trigger matcher<br/>filters → fit → dispatch"]
  Q --> O1["Claude Code, Cursor,<br/>Slack agents"]
  T --> O2["Runs → replies<br/>(Linear comment, DM, Slack)"]
```

## 2. Data store: Postgres

**Recommendation: one append-only Postgres table in the existing database, unpartitioned at first. No ClickHouse for the MVP.**

**Volume.** About 100 events per person per day (60 Slack, 15 GitHub, 10 Linear, 10 agent, 5 other): 1k a day for a 10-person team and 5k for 50, or 0.4M and 1.8M rows a year per org. At an average of 3k a day, 100 orgs make 110M rows a year and 1,000 orgs make 1.1B. At about 2 KB per sealed row with indexes, that is about 0.3 TB and 3 TB a year. Open ingest makes one org's volume unbounded, so it is capped per org (§6).

**Query shapes.** All hot queries are org-scoped and touch hundreds of rows, not millions:

| Query | Postgres access path | Expected p95 |
|---|---|---|
| Timeline: a person, today or this week | B-tree range on `(org, actor, occurred_at)` | < 20 ms |
| Events of a type or type prefix | B-tree range on `(org, type, occurred_at)` | < 20 ms |
| Chain: one item | B-tree on `(org, subject)` and `ledger_refs (org, to)`, ≤ 500 rows | < 50 ms |
| Search with filters | Blind-index GIN on the ledger's own `search_terms`, then the time range | < 200 ms |

**Open types don't change the indexes.** Types and subjects are open strings, and B-trees don't care how many distinct values there are; a type prefix such as `capy.session.` is a range scan. Refs live in a `ledger_refs` side table, `(org, to, event_id)`, written in the same transaction, so "everything pointing at this" is one index lookup whatever the source.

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

**Forgetting.** Rows are sealed under a key per source (a new `ledger:<sourceId>` scope), so removing a source crypto-shreds its events with the existing `destroyScope`. Forgetting a person deletes their rows, the one exception to append-only.

**When to switch:** partition when retention or vacuum needs it, and shard by org past about 3B rows. Add a ClickHouse read model, fed by CDC, when timeline p95 stays above 500 ms after tuning, when one org sends over about 1M events a day, or when cross-org aggregates become a product feature.

## 3. Event envelope

**Recommendation: one envelope for every source, with open types and subjects.**

```ts
type LedgerEvent = {
  id: EventId;               // "evt_…"
  organizationId: string;
  occurredAt: Date;          // sender's time
  receivedAt: Date;          // ours
  sourceId: SourceId;        // "src_…", the registered writer (§6)
  source: string;            // its name: "github", "capy", "flight-control"
  actorKey: ActorKey | null; // "<source>:<account id>", resolves to a person (§4)
  private: boolean;          // DM, private channel or repo; writers can set it
  type: string;              // open: "github.pull_request.merged", "capy.session.started"
  subject: SubjectKey;       // open: "github:pr:<repoId>:42", "capy:session:abc", "url:<url>"
  refs: readonly Ref[];      // any events or subjects, any source (§5)
  dedupeKey: string;         // unique per (org, source)
  title: Sealed<string>;     // one line for timelines
  payload: Sealed<unknown>;  // the rest, trimmed
};
type Ref = { to: SubjectKey | EventId; rel: string }; // fixes, from, contains, replies, mentions, or any
```

Types are lowercase and dotted, start with the source's name and run to 100 characters at most; `slack.`, `github.` and `linear.` are reserved for the adapters. Subjects are `<namespace>:<kind>:<id>`, and any URL is a subject too (`url:` plus the normalized URL), so two systems that mention the same link join without agreeing on ids. Titles, bodies, names and emails live only in sealed fields and their blind-index `search_terms`. `github_delivery.facts` holds PR titles and logins in plaintext today; seal or trim it once normalized.

## 4. Identity

**Recommendation: events store the writer's account; a `person_identities` table maps accounts to people at read time.** The ledger is never rewritten, so a mapping added today also covers last month.

Mappings come from OAuth connections, or from verified email once an admin confirms them, and never from display names. Slack and GitHub rows derive from `chat_accounts` and the `github-connect` account; Linear users map by email. Any other writer names its actor however it likes (`capy:user:42`) and may add an email hint. A new actor shows in Settings → People as unmatched, with a suggested person when the hint matches a member's verified email, and one confirmation maps its past and future events. Writes with a member's key or through MCP default the actor to that member. Bots keep their actor key and no person. An agent resolves "Charlie" with `people("Charlie")`; when more than one person matches, it gets candidates and asks.

## 5. Linking

**Recommendation: refs are written at ingest, by the writer or parsed from IDs and URLs. Chains come from a bounded query, not a graph.** LLM-inferred links drift; ours are receipts. A ref can point at any event or subject from any source, including one that hasn't arrived yet, and joins when it does.

| From | Ref | Rule |
|---|---|---|
| Any event | anything | Refs the writer sends, plus URLs and ticket keys in its title or text |
| PR | `fixes` ticket | Linear key in branch, title or body (`domain/links/explicit.ts`, needs the connection's team keys) |
| PR | `from` session | Session link in the PR body (`linkedSessionsIn` already parses it) |
| Merge, deploy | `contains` commit | The PR's stored merge sha; a deploy must send its sha |
| Slack message | `mentions` | Any URL or key above |

`chain` walks refs in both directions to depth 6 and at most 500 events.

```mermaid
flowchart LR
  T["linear.issue.created<br/>ENG-42"] --> S["capy.session.started<br/>from ENG-42"]
  S --> P["github.pull_request.opened<br/>fixes ENG-42, from session"]
  P --> R["github.review.approved<br/>same PR"]
  R --> M["github.pull_request.merged<br/>contains abc123"]
  M --> D["flight-control.deploy.succeeded<br/>contains abc123"]
```

Coding-agent sessions are the link nobody else joins. Capy and other agents write through the generic intake like anything else, by webhook or with the `log` tool from inside the session; sessions Avazal starts append from their run events. Claude Code's OpenTelemetry export can be one more mapped source.

## 6. Ingest

**Recommendation: one generic intake is the product. Every event, from any system, takes one path: store the delivery, then a job maps it to envelopes and appends. Slack, GitHub and Linear are adapters over that path; no other provider gets a connector.**

**Two doors, one pipe.**
- `POST /v1/events.write` takes events already in envelope shape, up to 100 a call, with a `ledger:write` key or OAuth token. The MCP `log` tool calls it.
- `POST /webhooks/in/<sourceId>` takes any raw JSON from systems that can't shape their own (deploy tools, EventBridge, Capy), signed with the source's secret using [Standard Webhooks](https://www.standardwebhooks.com/) headers (`webhook-id`, `webhook-timestamp`, `webhook-signature`: HMAC-SHA256, five-minute tolerance).

**Sources.** A source (`src_…`) is a per-org record: name, secret, optional mapping, limits. Decided: any key with `ledger:write` creates a source by naming it, so nothing needs setting up first. The web app lists sources with their recent deliveries and errors.

**Mapping.** A raw payload goes through its source's optional mapping, which picks type, subject, actor, time, title, refs and dedupe key from paths in the JSON. With no mapping it still lands, as `<source>.received` with the payload sealed, so it is searchable and can fire triggers at once; adding a mapping later re-normalizes the stored deliveries.

**Dedupe.** Each event's dedupe key is the writer's `idempotency_key`, else the `webhook-id`, else a hash of type, subject, time and payload, unique per `(org, source)`. Appends are `on conflict do nothing`, so retries and replays are safe.

**Limits.** 256 KB per event and 1 MB per delivery (413 above that), and per org 20 events a second with bursts to 500 and a daily cap by plan (429 with `Retry-After`). Today's 600-a-minute limit is per key, so the per-org bucket is new.

**The adapters hold up at the normalize step, not at the door.** Slack, GitHub and Linear keep their own webhook routes, because each signs differently, finds its org through an installation, and needs OAuth to backfill and enrich. Linear's webhook keeps only ids, so its adapter fetches the issue. After that they emit the same envelopes through the same append, with identity and refs from the connection. GitHub already stores and enqueues each delivery; Slack appends from `ChatStore.apply`, which live events and backfills share.

## 7. Query surface

**Recommendation: four read tools, one write tool and one trigger tool, each a `/v1` operation. Design and URLs: [`api.md`](api.md).**

| Tool | Input | Returns |
|---|---|---|
| `people` | name, handle or "me" | the person and their accounts, or candidates |
| `timeline` | person or team, window, optional sources | chains touched in the window, each with its latest state |
| `chain` | subject, URL, ticket key or event | the whole chain in time order |
| `search` | words plus person, source, type and window filters | matching events, newest first |
| `log` | type, subject, title, refs, optional text and URL | the stored event and its chain |

"What's Charlie working on today?" is `people` then `timeline`, which returns, for example, "ENG-42: Capy session → PR #318 → approved, not merged". "Has that shipped?" is `chain`. An agent finishing a task calls `log` and links its work to the ticket. Tools return events, never rankings of people. `search` needs every word to match, with no phrases or ranking, because the blind index only knows words and short prefixes.

**Visibility:** the MVP is open within the org, so it ingests only what the org can already see. Slack ingest runs on members' user tokens, which also see their DMs and private channels; those stay out until access control exists, and writers can mark their own events private. Every query goes through one viewer-scoped read path, so an access policy (for example on Better Auth roles) can filter there later without touching ingest or the tools.

## 8. Triggers on the ledger

**Recommendation: triggers match ledger events from every source except Slack messages, which keep today's match for now. Dispatch and the composer stay as they are.**

```mermaid
flowchart LR
  E[ledger append] --> F["match: source, type,<br/>person, chain predicates"]
  F --> P{"fits prompt?"}
  P -- no --> X[fire]
  P -- yes --> V["AI fit check<br/>(decrypts payload)"] --> X
  X --> DSP["existing dispatch<br/>admit → start → run"] --> R[routes]
```

- Add one trigger source kind, `event`, that filters on source, type (exact or prefix), subject, person and refs, instead of a kind per provider. Sources are a closed database check today (`message | schedule | github`), so this is one migration and one builder step. GitHub's match job (`GithubTriggerIntake`) becomes the `event` match.
- Filters give single-source triggers for free ("a PR I worked on merged", "the ticket was completed"), which are the first ones people ask for. **Chain predicates** ("the deploy contains a PR from a P0 ticket", "tell the customer when their ticket ships") are what nobody else has; add them next.
- Slack messages match inside the AI label pipeline; moving them onto the ledger is a rewrite, so it waits.
- The code stays in `packages/ambient` until Brain v1 is gone.

## 9. What gets removed (later, not in this PR)

The `brain_links` layer: the table, the `BrainLinks` service and its callers and tests. Keep the ticket-key parser for refs, and move Owed's "answered" check onto `replies` refs first.

## 10. Build order

1. **API move:** today's API and MCP move to `/workspace` ([`api.md`](api.md)).
2. **Ledger core:** the tables, sources, both intake doors with mapping, dedupe and limits, and people and identities.
3. **Adapters and chains:** GitHub and Linear, then public-channel Slack and sessions Avazal starts, with a 30-day backfill; `chain` checked on our own data.
4. **Query surface:** the public MCP and `/v1` with `log`, Settings → People, and an eval set of about 30 real questions.
5. **Triggers on the ledger:** the `event` source kind, then chain predicates.
6. **Sources in the web app:** deliveries, mappings and errors, with Capy and Flight Control as the first real senders; then remove Brain v1.
7. **Later:** Slack on the ledger match, private data under access control, partitions or ClickHouse, the customer's cloud.
