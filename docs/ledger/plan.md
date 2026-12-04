# Avazal ledger: plan

The design and the build plan in one doc, 2026-12-04, after an independent end-to-end audit (§15). Docs only: nothing here is built. §1 to §11 are the design, §12 is the phased plan from today to launch, and §13 to §16 hold the launch gates, risks, decisions and the decisions still open. The market is at the end of §1. Workspace docs that the ledger leans on are linked where they matter. The ledger plan wins wherever the two disagree about the ledger.

## 1. The goal

A team lead asks an agent "what is Charlie working on today?" or "has ENG-42 shipped?" and gets a true answer, and things happen when work moves: "comment on the ticket when its fix deploys". The facts exist in Slack, GitHub, Linear and agent sessions, but each tool knows only its own ids.

So the product is one append-only record of what happened in a company, where events point at each other by recorded reference. Agents read it through MCP and the API, and triggers act on it. Charlie's constraints:

- Anything can come in, and anything can link to anything, with no connector per provider.
- The API and MCP are the product. The web app is for setup, history and triggers.
- The ledger is built lean and on its own. The workspace's packages do not leak into it, and the workspace loses no features.
- A breaking change now beats a design that costs something forever.

### The market, and why it isn't solved yet

As of 2026-12-04, nobody sells this. Every vendor owns one link of the chain, and nobody owns the join between them. Linear owns ticket to deploy, and GitHub owns agent session to PR. Anthropic exposes Claude Code sessions only through [OpenTelemetry](https://code.claude.com/docs/en/monitoring-usage). None of them has a reason to build a neutral timeline across vendors.

- **The hard part is linking, not storage.** Logs and graphs already exist. What's missing is reliable identity (this Slack user is this GitHub login) and reference extraction (LIN-123 in a branch name, a merge sha that matches a deploy sha). Graph vendors infer entities with an LLM, and those entities [drift and duplicate](https://cognilium.ai/blogs/graph-rot-knowledge-graph-quality).
- **Search is built for documents.** Activity is high-volume, each event is worth little, and it goes stale in hours. Indexed like documents, it gives Glean's usual complaint: old results ranked above current ones.
- **Tracking individuals is socially toxic,** so the metrics vendors stay at team level.
- **Platform access is narrowing.** Slack's [Real-time Search API](https://docs.slack.dev/apis/web-api/real-time-search-api/) and [API terms](https://slack.com/terms/api) push AI apps to query Slack live rather than store it.

**Assumptions that are wrong or risky.**

- **"Nobody raves about search" is wrong.** Glean scores [4.7/5 on 338 G2 reviews](https://www.g2.com/products/glean-technologies-glean/reviews). The complaints are about AI answers on stale data, not the category itself.
- **"Graph versus no graph" is a false contrast.** Events that point at earlier events are graph edges. What we can sell is links from source ids, not links an LLM inferred.
- **The demo automations already exist.** GitHub tells you when your PR merges, and Linear Releases plus Automations already comment on a ticket when it deploys.
- **Append-only collides with deletion.** Erasure needs per-source forgetting, and Slack's terms may forbid storing message bodies. §4 and §5 answer both.
- **The buyer may be the wrong person.** A CEO wants a digest, and digests sell for $29 a month. The engineers who feed the ledger get nothing back, so expect them to resist.

**What it means for us.** We sell receipts, not a brain: every answer is a chain of real events with links to the source, and nothing is inferred. We copy Graphiti's provenance and per-source deletion, and skip LLM entity extraction. Coding-agent sessions are the hero, because they are the one link no incumbent covers across vendors: nobody can answer "which agent session produced this deploy, from which ticket, at what token cost?", and Swarmia's AI-cost reports show there is budget for that question. We build only triggers whose filter spans sources, such as "when a deploy includes a PR from an agent session on a P0 ticket", and don't compete with Zapier's 10,000 apps or Linear Automations. Engineers get their own feed first, and people are never scored or ranked. The agent surface stays tiny: in PostHog's [63M MCP calls](https://posthog.com/blog/how-ai-agents-behave), 32% only ran SQL or read the schema. The research recommended storing Slack as pointers. Charlie decided on full text instead (§5).

| Product | What it is | Stores data as | Agent / MCP access | Why it doesn't solve this |
| --- | --- | --- | --- | --- |
| [Zapier](https://zapier.com/blog/agent-built-zaps/) | Automation. Agents build "Next Gen Zaps" (public beta, 1 Dec 2026) | None (run history) | [Zapier MCP](https://zapier.com/mcp), 10,000+ apps | A trigger sees one app event. Nothing knows PR #42 came from LIN-12, so "when the ticket deploys" needs glue code |
| [n8n](https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-langchain.mcptrigger) / Pipedream | Developer workflow automation. Pipedream is [now Workday's](https://investor.workday.com/news-and-events/press-releases/news-details/2025/Workday-Signs-Definitive-Agreement-to-Acquire-Pipedream-11-19-2025/default.aspx) | None (execution logs) | MCP server and client nodes | Same gap as Zapier, and you assemble it yourself |
| [Dust](https://dust.tt/blog/introducing-triggers-your-agents-working-while-you-sleep) | Company agents with schedule and webhook triggers | Index | [MCP server](https://docs.dust.tt/docs/user-documentation/agents/integrations/dust-mcp-server) (knowledge and agents, not connected tools) | Closest to "filter, AI check, act", but it knows documents, not a timeline of who did what |
| [Glean](https://www.glean.com/blog/introducing-glean-mcp-gateway) | Enterprise search and agents | Index + knowledge graph | Remote MCP server and gateway | Strong at "what does the doc say", weak at "what happened today". Users report stale or wrong answers ([GILD](https://gildhq.com/research/glean-answer-quality-evidence)) |
| [Atlassian Teamwork Graph](https://www.atlassian.com/blog/company-news/teamwork-graph-team-26) | Graph across Jira, Confluence, Bitbucket and 75+ tools | Graph (150B+ objects) | [Rovo MCP](https://www.atlassian.com/blog/rovo/atlassian-rovo-mcp-ga) (GA Feb 2026), CLI | Built around Atlassian. Linear and GitHub teams with coding agents aren't its customer |
| [Zep / Graphiti](https://github.com/getzep/graphiti) | Temporal context graph for agent memory | Graph derived from raw "episodes" | MCP server | A framework with no connectors. Facts are LLM-extracted, so they need [provenance machinery](https://www.getzep.com/blog/how-zep-tracks-provenance-in-agent-memory/) to trust |
| [Unblocked](https://getunblocked.com/) | Context layer for coding agents | Graph | MCP, CLI, API | Answers "why is the code like this", not "what's happening now". No triggers |
| [Swarmia](https://www.swarmia.com/product/mcp/) / [LinearB](https://linearb.io/resources/mcp-server) / [Jellyfish](https://github.com/Jellyfish-AI/jellyfish-mcp) | Engineering metrics | Metrics store over PRs and issues | MCP on all three | Aggregates (cycle time, DORA, AI cost per PR) at team level. No Slack, no per-event triggers |
| [Linear](https://linear.app/changelog) | Issue tracker becoming the work hub: [Pulse](https://linear.app/docs/pulse), [Releases](https://linear.app/changelog/2026-04-30-releases), Automations | Own database | [Linear MCP](https://linear.app/docs/mcp) | **Biggest overlap.** Releases marks issues deployed from CI. Automations fire from [Slack, GitHub](https://linear.app/changelog/2026-10-22-slack-and-github-loops) and webhooks. It only sees work that touches Linear |
| [GitHub Agent HQ](https://github.blog/news-insights/company-news/pick-your-agent-use-claude-and-codex-on-agent-hq/) | One place for Copilot, Claude and Codex sessions | GitHub's own records | GitHub MCP | Owns agent session → PR, but only for sessions started on GitHub. No Slack, Linear or infra |
| [RudderStack](https://www.rudderstack.com/docs/ai-features/rudderstack-mcp/) / [PostHog](https://posthog.com/docs/settings/activity-logs) | Segment-style event pipelines and activity logs | Event log | MCP on both | Right storage, wrong events: customers' clicks, not employees' work. No person or ticket chains |
| [Eodly, DailyBot, Steady](https://eodly.io/blog/ai-daily-status-report-tools), [Maito](https://maito.app/workflows/weekly-engineering-digest), [eng-pulse](https://github.com/rishithakkar/eng-pulse) | AI "what did my team do" digests | None (query the APIs again on every run) | Mostly Slack or email output. eng-pulse is a Claude plugin | Closest to the CEO use case and cheap (Eodly costs $29 a month). They summarise APIs, so they have no history, no chains and no triggers |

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

**Append-only tables in a `ledger` schema in the existing database, unpartitioned at first, with each event's body in one JSONB column. No ClickHouse for the MVP.** The ledger owns `ledger.*` and its own migration journal. Auth tables stay owned by the workspace's migrations (PR 9.1).

**The store is swappable.** `EventStore` (§10) is the only port that reads or writes events. No SQL on `ledger.events` or `ledger.refs` lives outside its Postgres layer, and a test greps for it. We move to ClickHouse or similar when the load test or production shows search or timeline p95 above twice its target, or retention vacuum can't keep up. Then `search` and `timeline` get a second implementation fed from the append path. Append, dedupe and `chain` stay on Postgres, because they need exact uniqueness and recursive joins.

**Volume, as a budget.** About 100 events per person per day and about 4 KB per event with indexes: 1.2 TB a year at 100 ten-person orgs. Each org has a daily event cap and a storage quota. The p95s below are targets for the load test (phase 9).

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

**Slack comes from the workspace,** which owns the Slack app. It writes with a service credential, under a positive eligibility rule. A message is sent only if `conversations.info` confirms a public channel (`is_channel`, not `is_private`, not `is_ext_shared`) of the installed team, and the org admin has turned the Slack writer on in ledger Settings. Once it is on, full message text is stored by default, as decided. Whether the writer starts off or on for a new org is an open decision for Charlie (§16). Slack Connect and shared channels stay out, as do DMs and private channels. This supersedes the pointer-only recommendation in the market research (§1). The deletion contract has four parts: an edit appends `slack.message.edited`, a delete wipes the original's sealed fields, a channel turning private wipes the channel's events, and an uninstall destroys the source key. Model calls see Slack text only inside that org's own fit checks and agent runs.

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

**Shape.** RPC-style `POST` with JSON, as in the Workspace API today ([`public-api-model.md`](../design/public-api-model.md)). Lists return `{ items, nextCursor }`, 25 by default and 100 at most. Errors carry a `hint` that names the fix. Versioning waits for the first breaking change.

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

Today's trigger runtime is `packages/ambient` (102 source files) plus the run watcher in `packages/agents`. Its generic parts move once (PR 2f) into `packages/triggers`, which is workspace-free, owned by the ledger, and imported by the Workspace until its triggers move. Nothing is copied.

| Moves to `packages/triggers` | From (`ambient/src` unless noted) | Change |
|---|---|---|
| Schedule slots, zones, catch-up, spread | `domain/triggers/schedule.ts:3-37`, `day-window.ts:14` | None, `effect` only |
| Backlog sweeper | `services/trigger-backlog.ts:25-54` over `ports/ambient-queue.ts:5` and `repositories/trigger-backlog.ts:39-49` | Real work: the queue port is typed to `AmbientJob`, and `domain/jobs.ts` imports chat and Slack schemas, so the port becomes generic over a job schema each app supplies. The store port gains a lease token, so fires are leased and fenced |
| Run lifecycle: claim with a lease, renew, stream frames from the stored cursor, append, release | `agents/src/services/run-watcher.ts:44-184`, `run-sessions.ts:8`, over `RunStore` (`agents/src/repositories/run-store-shape.ts:78-143`) | `RunStore`, `RunWake` and `RunReplies` become ports each app implements. Two Workspace imports are lifted into ports too: connection lookup (`Connections`) and session resolution (`mirrorClient`, `run-sessions.ts:3-5`). `runWhenDue` moves from `@avazal/db/wake` to `db-client` (2a) |
| Agent start | the `reserve` hook of `startForTodo` (`agents/src/services/run-control.ts:92-96`) | Persists the request id, sends it as the idempotency key, reserves budget through `reserve` |
| GitHub reader and matcher | `domain/triggers/github-event.ts:191`, `github-payloads.ts`, `github-match.ts:28`, and the `effect`-only schemas `github-event`, `github-when`, `selection` in `packages/schema/src/ambient/triggers` | `githubMatches` takes `GithubWhen`, not the Workspace `Trigger` (`github-match.ts:29`). The reader becomes the `github` source's mapper |

**Stays in the Workspace,** because it is bound to chat or Slack: message matching and Slack list items (`domain/triggers/match.ts:113`, `facts.ts:10-42`, `item-match.ts:80`), thread admission and key sharing (`admit.ts:64`), posting to threads and chat drafts (`routes.ts`, `services/dispatch/trigger-routes.ts:133`), billing limits and `startForTrigger` (`services/dispatch/trigger-runs.ts:115`), notices, labels, the assistant home, and the stores over the Workspace `trigger` table (`repositories/trigger-store.ts:83`).

**Rules that move with the runtime.** These hold in the Workspace today, and the ledger keeps them.

- **Schedules** ([`triggers-v2.md`](../plans/triggers-v2.md) "Scheduling"). The slot is the identity, so `triggerId:slotMillis` is the job's dedupe id and a re-send starts nothing new. Due rows are claimed with `for update skip locked` and a 2-minute lease, sent, then advanced with compare-and-set, so an edit made meanwhile wins. A slot more than 15 minutes late is skipped, so a restart never fires a burst. Fires spread over the minute by `hash(triggerId) % 60` seconds. Times come from the owner's zone, falling back to UTC. A local time that doesn't exist fires once, shifted forward, and one that happens twice fires once, at the first.
- **Overlap.** A scheduled fire is refused while the same trigger has an unfinished run younger than 6 hours, so a stuck run can't block it for ever.
- **Admission.** The trigger is read again at fire time. An event from before the trigger was enabled is refused, and so is a repository that has left the installation.
- **GitHub dedupe** ([`triggers-slack-github.md`](../plans/triggers-slack-github.md)). The delivery GUID makes a redelivery a no-op. Event keys such as `pr:{repo}:{n}:merged:{merge_commit_sha}` collapse two webhooks for one merge into one fire. Inline review comments are ignored, and checks use `check_suite`, so one push fires once. Events from our own GitHub App are dropped before matching. A later event on a PR with a running run is forwarded to that run instead of starting another.
- **Pause.** A broken key, the daily cap or running out of credits pauses the trigger and tells the owner once per pause. A failed run doesn't pause it.

**Added on the ledger side:** firing on a transition and the origin filter, because chains and envelope origins exist only in the ledger. The ledger implements the ports over `ledger.fires`, `ledger.runs` and `ledger.budgets`.

**Today's Workspace triggers become ledger triggers,** with Slack as their source and the agent action replying in Slack, one kind at a time after launch, each deleting its Workspace path (phase 11). The Slack app then keeps only posting, interactivity, its writer and its ports. Running them through Workspace ports would keep the Slack app as involved as today.

### The agent action

**Launch harness: Codex.** The capability gate requires secret injection, model choice, cancel, an event cursor and an idempotent start. Codex has all five in `packages/agents/src/harness/codex/codex-agents.ts`: it passes `input.model` (line 78) and `input.secrets` (line 87), sends `input.requestId` as the `idempotency-key` header on create (line 187), reads events from a cursor (line 198) and cancels (line 221). Capy comes next. It sends `requestId` and the secrets on create, but its start ignores `input.model`, so it needs model choice first (PR 7.6). No harness can look a run up by request id, because every `find` takes a session id. Claude, Cursor, Devin and Hoplite are added as they pass the gate. The cloud harness clients move to `packages/harnesses` (§11).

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
- **Legacy tokens.** The workspace keeps today's tables, so existing tokens stay workspace-only. During its move it tags each opaque token with a resource digest under the token hash, so `/v1` and `/mcp` refuse a foreign audience (PR 1.1). Today nothing checks a token's audience: the provider mints every token for the one `/mcp` resource (`mcp-provider.ts` `validAudiences`), and `/v1` and `/mcp` both accept it through `OAuthGrants.verify` (`agent-authentication.ts`). The resource tag from PR 1.1 is the first check that keeps tokens to their own audience.
- **Same provider rules as the Workspace** ([`mcp-oauth.md`](../design/mcp-oauth.md)). Codes last 10 minutes and are single-use. Access tokens are opaque, last an hour, are stored as SHA-256 hashes and are checked on every call, so revoking one takes effect at once. Refresh tokens last 30 days and rotate, and reusing one revokes the family. Dynamic client registration is open and makes public clients only. PKCE is S256 and required. Redirect URIs match exactly, except that a loopback URI may change port. Consent is stored per client, person and organization. It starts at read-only within what the client asked for, and asking for more shows the screen again. Every call looks up the member, so someone who has left gets `401`. Clients revoke their own tokens at `/oauth2/revoke`, but Better Auth's client and consent management endpoints stay disabled. The ledger instance must disable them too, or its client and consent tables become writable. Agents only ever hold Avazal tokens, and provider tokens are never passed through. Client ID Metadata Documents wait for Better Auth 1.7, as a separate upgrade.
- **Discovery.** The ledger issuer is `https://www.avazal.com/api/auth`. Its metadata lives at the path-qualified `https://www.avazal.com/.well-known/oauth-authorization-server/api/auth` (RFC 8414), and protected-resource metadata at `https://api.avazal.com/.well-known/oauth-protected-resource/mcp`. Both name the exact issuer, read from config, never from the forwarded host.
- **Cookies.** Host-only on each web host, as Better Auth [advises](https://better-auth.com/docs/concepts/cookies) when a subdomain (Mintlify's `docs`) is less trusted.
- **Keys.** Ledger API keys (`avl_`) and run credentials (`avr_`) live hashed in `ledger.keys`, not in Better Auth's `apikey` table. Workspace `avz_` keys are unchanged. Neither server accepts the other's keys.
- **Scopes.** `ledger:read`, `ledger:write`, `triggers:write` and `people:link`. Run credentials hold narrower grants (§8).
- **Visibility.** Open within the org, through the one `visible(viewer)` seam (§2).

## 10. How Effect builds it

The `effect`, `code-standards` and `charlie` skills govern the code, as the standards table in §12 spells out.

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

**Two MCPs.** The ledger MCP on `api.avazal.com` is the public one, with the six tools in §7. The Workspace MCP stays on `api.work.avazal.com` and stays narrow: Workspace operations only (messages, Todo, and its own triggers until they move), and no ledger tools. Its 17 tools and their 40 KB list budget are in [`mcp-tools.md`](../design/mcp-tools.md). Neither server lists the other's tools.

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

The cutover runbook is phase 1, the ledger's own deploy is phase 9, and retiring the old hosts and the Workspace docs on Mintlify is phase 10.

## 12. Implementation plan

Every phase ends at a gate that can be checked. Nothing merges past a failed gate.

### Standards every phase is held to

| Source | Rules that bind |
|---|---|
| `AGENTS.md` | Checks are `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`, run locally or in cloud sessions. No GitHub Actions workflow lints, tests or gates deploys. Shared dropdowns, never native `<select>`. No visible Electron QA on Charlie's desktop |
| `effect` skill | Services as `Context.Tag`, implementations as `Layer`. `Config` for env, `Clock` for time, `Schedule` and `Effect.retry` for retries. One `Effect.withSpan` per exported method. `Effect.annotateLogs` with ids, never secrets or payloads. Schema first, types derived. HTTP contracts in a shared package, thin handlers |
| `code-standards` skill | One responsibility per file (`schema`, `errors`, `repository`, `service`, `layer`). Under 150 lines, split before 200. Extend by adding Layers and tagged-union cases. Effect built-ins over hand-rolled code. No barrels, no `utils.ts`. Kebab-case files. Errors named as facts. Spans read `Service.method`. No code comments: `bun run check:comments` fails on any new one. Decisions go in an ADR under `docs/adr`, and hacks get a GitHub issue |
| `charlie` skill | Hardly any `useEffect`. TanStack Form for every form and TanStack Query for server state. One component per file. Composition patterns. shadcn primitives. `cn`. No nested ternaries. Generic parts live in `packages/ui`, and apps compose them |
| `cloud-e2e` skill | Use the smallest tier that covers the change. Migrations are expand-only, and any entry in `data-loss.json` waits for Charlie. Deploy the API by dispatching the workflow, then check `healthz/deep` |

Every PR runs the four checks. A PR that touches UI adds light and dark screenshots from its own app. A PR that touches migrations runs the integration tier against `bun run db:up`.

**Owners.** *Agent* is a cloud session working on a branch. *Charlie* covers consoles, DNS, AWS, Vercel, provider apps and product decisions. *Review* is Charlie reviewing the PR.

### Phase list

**The migration goes first, and the ledger follows.** Phase 1 moves the Workspace to `work.avazal.com` before any ledger build, and its first step is DNS, which Charlie can do today. Phase 0 runs beside it, because the move needs no second issuer. Ledger phases 3 onward start only after phase 1's exit gate.

| # | Phase | Depends on | Can run beside |
|---|---|---|---|
| 0 | Two-issuer OAuth spike and runnable rehearsal | — | 1, 2a |
| 1 | Workspace move to `work.avazal.com`, starting with DNS | — | 0, 2 |
| 2 | Extractions (including the trigger runtime), renames and boundary | 0 (2a), 1 (renames) | 1 |
| 3 | Ledger core: schema, store, Links, Identity, policy | 1 (exit gate), 2 (`db-client`) | 8a |
| 4 | Intake and the GitHub and Slack sources | 3 | 5 |
| 5 | Reads, API, MCP, CLI and docs | 3 | 4 |
| 6 | Triggers on `packages/triggers`: match, chain transitions, fit, webhook action | 4, 2f | 8 |
| 7 | Agent action on Codex, on the moved run lifecycle | 6, 2c, 2f | 8 |
| 8 | Ledger web app | 5, 2d | 6, 7 |
| 9 | Ledger deploy, observability and load test | 3 | 4 to 8 |
| 10 | Launch and retirement of old hosts | 3 to 9 | — |
| 11 | Workspace triggers move to the ledger and their Workspace code is deleted, plus the Linear preset | 10 | — |

### Phase 0: two-issuer OAuth spike

**Goal.** Prove that two Better Auth issuers on one database are isolated before anything moves (B1). Make that proof a repeatable test.

| PR | Owns | Contents |
|---|---|---|
| 0.1 | `packages/accounts` (new), `packages/auth` | Move the Better Auth core into `createAccounts(config)` (sessions, orgs, magic link, Google, linked accounts, OAuth provider). `packages/auth` composes it. No behaviour change |
| 0.2 | `apps/ledger-api` (skeleton), `packages/ledger/src/db` | A ledger server that serves only `/api/auth`, discovery and a `/mcp` stub. The OAuth provider's `schema` maps to `ledger.oauth_*` tables. Own migration journal (`drizzle-ledger`). One `validAudiences` entry, and `resource` required |
| 0.3 | `scripts/e2e/` stack, `apps/web/e2e/specs/97-two-issuers.spec.ts` | The hermetic stack starts both servers on separate loopback hosts (`work.localhost`, `www.localhost`, `api.localhost`), so the rehearsal runs with `bun run test:e2e 97-two-issuers` |

**Tests.** Integration tests against Postgres for each OAuth table set. The e2e spec covers DCR, PKCE, code exchange, refresh and revocation on each issuer, plus these negative cases:

- [ ] A workspace token is refused by the ledger, and a ledger token by the workspace.
- [ ] A workspace code or refresh token redeemed at the ledger fails with `invalid_client` or `invalid_grant`.
- [ ] A token request without `resource`, or with the other product's resource, fails.
- [ ] Signing out on one host leaves the other host's session alive.
- [ ] Each issuer's metadata is at the RFC 8414 path-qualified URL and names its exact issuer.

**Exit gate.** Every case above passes twice in a row in the hermetic tier. `97-two-issuers` joins the default e2e set.

**Rules.** effect: `createAccounts` reads `Config` and is provided as a `Layer`; issuer and resource come from config, never from request headers. code-standards: `accounts` holds only the shared core, and connection plugins are added by composition in `workspace-auth`, not by flags.

**Rollback.** 0.1 is a refactor that reverts cleanly. 0.2 and 0.3 add new code only, and the `ledger.oauth_*` tables hold only test data.

**Charlie.** Nothing.

### Phase 1: Workspace move

**Goal.** The Workspace runs on `work.avazal.com` and `api.work.avazal.com`, every client and provider is moved and proven, and `api.avazal.com` keeps serving the Workspace until phase 10.

| PR | Owns | Contents |
|---|---|---|
| 1.1 | `packages/schema/src/public/endpoints.ts`, `apps/web/src/lib/site/public-site.ts`, `packages/auth/src/oauth/mcp-provider.ts`, server and web config | Read `API_ORIGIN`, `SITE_ORIGIN` and `DOCS_ORIGIN` through `Config`. Build the resource from config, not from the forwarded host. Allow both audiences while the move runs. Better Auth validates `resource` but doesn't persist it on opaque tokens, so the server tags each opaque token it mints with a digest of its resource, covered by the existing full-token hash (`mcp-provider.ts` `storeTokens`), and `/v1` and `/mcp` reject a foreign audience |
| 1.2 | `apps/web/src/lib/server/proxy.ts`, routing | Behind a flag: app page routes on `www` return 308 to `work.avazal.com`. Auth, OAuth, MCP, callbacks and webhooks are never redirected |
| 1.3 | `apps/desktop` release config, `apps/cli/src/cli-config.ts` | New defaults: `AVAZAL_API_URL` is `https://api.work.avazal.com` and `AVAZAL_WEB_URL` is `https://work.avazal.com` for the desktop, and the CLI defaults to `https://api.work.avazal.com`. Desktop deep links and local MCP forward to the new host. The CLI override stays `AVAZAL_URL` (`packages/schema/src/public/endpoints.ts:13`) |
| 1.4 | `packages/calendar` channels, Gmail push auth | Calendar creates and persists replacement channels on the new address before stopping the old ones, then catches up. Gmail push accepts both OIDC audiences, so the Pub/Sub subscription's endpoint and audience can change later. No Gmail watch renewal is involved |

**Step 0: DNS in Vercel. Charlie can do this now.** New records serve the same deployments as today and change nothing else, so this goes ahead of every other step, including callbacks. The `avazal.com` zone is on Vercel DNS (`dig NS avazal.com` returns `ns1` and `ns2.vercel-dns.com`), and `api.avazal.com` is a CNAME to App Runner. Every record below goes in Vercel → Domains → `avazal.com` → DNS Records, with names relative to `avazal.com`. Don't change the nameservers.

| # | Console action, in this order | Vercel DNS record | Proof |
|---|---|---|---|
| 0.1 | Vercel, Workspace web project: Settings → Domains → add `work.avazal.com` | None by hand: Vercel creates it because it hosts the zone | The project shows "Valid Configuration", and `curl -I https://work.avazal.com` returns the app with a valid certificate |
| 0.2 | App Runner, `avazal-server`: Custom domains → Link domain → `api.work.avazal.com` (or `aws apprunner associate-custom-domain --domain-name api.work.avazal.com`) | The certificate validation `CNAME`s exactly as App Runner lists them, then `CNAME api.work` → the service's `*.awsapprunner.com` domain, the same target `api` uses | `aws apprunner describe-custom-domains` shows `active`, and `curl https://api.work.avazal.com/healthz/deep` returns 200 |
| 0.3 | A Route 53 health check for the new API host, like `ensure_uptime_check` in `infra/alarms.sh:138` (health checks only, not DNS) | — | The check is green |

Rollback: delete the records and unlink the domains. Nothing uses them until step 2.

**Ordered steps.**

| Step | Action | Who | Proof | Rollback |
|---|---|---|---|---|
| 1 | Merge 1.1 and deploy. Both audiences accepted | Agent | `96-mcp-oauth` against both hosts, `healthz/deep` | Revert 1.1 and redeploy |
| 2 | Add every new browser OAuth callback (on `work.avazal.com`) next to the old one, matching each provider's registered URI exactly (matrix below). Signed webhook deliveries are separate and go to `api.work.avazal.com` in step 5 | Charlie | Each console shows both URLs, and the old and new authorize→exchange flows both complete | Remove the new ones |
| 3 | Confirm step 0: `work` and `api.work` serve the same deployments as `www` and `api` | Agent | `curl /healthz/deep` on both API hosts. TLS valid | Remove the domains |
| 4 | Sign-in, connect and MCP on the new hosts only, with old settings untouched | Agent with Charlie's account | Matrix rows 1 to 6 pass on the new host | No action: the old host is untouched |
| 5 | Only after a release that accepts both hosts passes step 4: switch the singleton settings (Slack events and interactivity, GitHub App webhook and setup URL, Linear webhooks and their secret, the Pub/Sub push endpoint and audience). Before changing the canonical auth URL, prove cached-client refresh on both hosts, or drain and re-enroll clients. Then change SSM and Vercel env, and redeploy the API and the web separately | Charlie for settings, Agent for deploys | Matrix rows 7 to 13 receipts | Restore each setting and redeploy only the side that failed |
| 6 | Release the desktop build with 1.3. Set the CLI default. Charlie re-adds MCP clients | Agent for release, Charlie to install | Signed update installs, a deep link opens, local MCP forwards, `avazal whoami` works with and without the override | Old builds keep working on the old host |
| 7 | Turn on the 308 flag from 1.2 | Agent | `www` app routes redirect, and auth and MCP paths on `www` do not | Turn the flag off |

**Cutover matrix (H5).** Each row lists the setting, the proof that the new URL works, and when to roll back. Charlie owns every console. The agent runs each proof and records the receipt in the phase PR.

| # | Setting | Proof | Roll back when |
|---|---|---|---|
| 1 | Google OAuth client: redirect URI and JS origin | Google sign-in on the new host | Sign-in errors |
| 2 | Slack app: redirect URLs (`slack`, `slack-connect`, `slack-signin`) | Slack connect completes | `redirect_uri` mismatch |
| 3 | GitHub OAuth (social login) callback | GitHub sign-in completes | Callback error |
| 4 | GitHub App: callback and setup URL | Install flow returns to the new host | Install lands on the old host |
| 5 | Linear OAuth app callback | Linear connect completes | Callback error |
| 6 | MCP clients (Claude, Cursor) | Discovery, DCR and a tool call on `api.work.avazal.com/mcp` | Discovery fails |
| 7 | Slack events request URL | Slack's URL check passes, and a message arrives | Events stop |
| 8 | Slack interactivity URL | A button click round-trips | 4xx in Slack |
| 9 | GitHub App webhook URL | A "Recent deliveries" 202 (`packages/schema/src/api/chat/webhooks.ts:11`) | Non-202 |
| 10 | Linear webhooks and secret: inventory existing ones per team through the API, then re-create | Webhook delivery 202 | Missing deliveries |
| 11 | Pub/Sub push subscription: endpoint and exact OIDC audience, after the server accepts both audiences | One Gmail push verified and answered 204 | Push 4xx |
| 12 | Calendar watch channels | Replacements persisted before old ones stop, then a catch-up sync | Notifications stop |
| 13 | SSM `avazal/server/core`: `BETTER_AUTH_URL=https://work.avazal.com`, `AUTH_TRUSTED_ORIGINS` gains `https://work.avazal.com`, and `SLACK_REDIRECT_URL` and `GITHUB_APP_REDIRECT_URL` move to the exact `https://work.avazal.com/api/auth/oauth2/callback/…` URIs registered in step 2. Vercel: `AUTH_SERVER_URL=https://api.work.avazal.com`, `BETTER_AUTH_URL=https://work.avazal.com` | `healthz/deep`, sign-in | Either fails |
| 14 | Desktop `AVAZAL_API_URL` and `AVAZAL_WEB_URL`, the CLI default (overridden by `AVAZAL_URL`) and the `AVAZAL_API_URL` Actions variable, all set to the `work` hosts from 1.3 | Step 6 proofs | Update fails |
| 15 | `infra/slack/manifest.prod.yml` | Matches the console | — |

**Rules.** effect: origins read through `Config`, no hard-coded hosts. cloud-e2e: deploy the API by dispatching `deploy-server.yml` and check `healthz/deep`, and keep migrations expand-only. AGENTS.md: no visible Electron QA on Charlie's desktop for the desktop release.

**Exit gate.** Every matrix row has a receipt. `healthz/deep` passes on both API hosts. The cloud e2e specs `96-mcp-oauth` and `73-local-mcp`, plus a Slack fake run, pass against the new hosts. The Workspace MCP on `api.work.avazal.com` lists only Workspace tools.

### Phase 2: extractions, renames and boundary

**Goal.** The ledger can be built without importing the workspace, and the rule is enforced by tests (H3, M3).

| PR | Owns | Contents |
|---|---|---|
| 2a | `packages/db-client` (new), `packages/db/src/client.ts` | Generic `makeDatabase(schema)` with the pool, activity, listener and tracing. `packages/db` provides the workspace instance. No behaviour change |
| 2b | `packages/agent-api` (new), `packages/schema/src/public/catalog.ts`, MCP handler | Catalog and MCP handler made generic over any `HttpApi`. The workspace uses it with `PublicApi` |
| 2c | `packages/harnesses` (new), `packages/agents/src/harness` | Cloud harness clients and their schemas move. `agents` depends on `harnesses`. The desktop harness stays |
| 2d | `packages/ui` frames, `apps/web/src/components/shell`, `components/triggers/compose` | Presentational `RailFrame`, `PanelFrame`, `SettingsFrame` and composer field components with prop contracts. Route, pane and tab state stay in the app |
| 2e | Renames: `apps/*` to `workspace-*`, `packages/auth` to `workspace-auth` | Rewrite imports file by file, never with blanket find and replace (code-standards). Update turbo, knip, Dockerfile paths, `deploy-server.yml` and `desktop-release.yml` paths, and `scripts/vercel/ignore-build.sh` |
| 2f | `packages/triggers` (new), `packages/ambient`, `packages/agents/src/services` | Move the generic trigger runtime out of the Workspace (§8): schedules, the backlog sweeper with lease tokens and its queue port made generic over the job schema (today it is typed to `AmbientJob`, which imports chat and Slack schemas), the run watcher over `RunStore`, `RunWake`, `RunReplies`, connection and session-resolution ports (replacing its `Connections` and `mirrorClient` imports), with `runWhenDue` moved from `@avazal/db/wake` into `db-client`, the idempotent start with a `reserve` hook, and the GitHub reader and matcher. The Workspace imports it and implements the ports. No behaviour change, no copies |
| 2g | `biome.jsonc`, `scripts/boundaries.test.ts` | Ledger import rules with subpath patterns. A transitive dependency allowlist test. A bundle metafile check, wired in once `apps/ledger-api` builds |

**Tests.** The workspace's full checks and the smallest e2e set per PR (shell specs for 2d). A boundary test fixture imports `@avazal/db/schema/chat/x` from a ledger file and must fail. Screenshots of the workspace shell before and after 2d, light and dark, at the same size. For 2f, the ambient and agents unit and integration suites pass unchanged, plus the trigger e2e specs, and `packages/triggers` passes the boundary test. 2f changes no tables and reverts cleanly.

**Rules.** code-standards: rewrite files deliberately for renames, no barrels or re-exports in the new packages, name files after their export. effect: `db-client` owns the pool with `Effect.acquireRelease`, `Config` for its settings. charlie: frames are compound components with prop contracts, and no route or query state in `packages/ui`. For 2f, code-standards: move files rather than copy them, and the ports stay `Context.Tag`s that each app implements as a `Layer`.

**Exit gate.** The specs each PR touches pass, or fail identically in a control run of the same specs on `main` (excluding `apps/web/e2e/quarantine.txt`). The boundary fixture fails as intended. The Vercel preview builds from the new Root Directory. `deploy-server.yml` succeeds from the branch.

**Charlie.** Set the Vercel Root Directory to `apps/workspace-web` when 2e merges, and set it back if 2e is reverted.

### Phase 3: ledger core

**Goal.** `packages/ledger` stores and reads events under the eight invariants.

| PR | Owns | Contents |
|---|---|---|
| 3.1 | `packages/ledger/src/schema/*` | Envelope, ids, refs with `basis`, tagged errors, API request and response schemas. Bounded fields. camelCase |
| 3.2 | `packages/ledger/src/db/*`, `drizzle-ledger/` | `ledger.events` (`seq` identity, JSONB body), `refs`, `sources`, `deliveries`, `match_queue`, `identities`, `keys`, `budgets`, `dedupe`. Indexes from §4 |
| 3.3 | `packages/crypto/src/scopes/scope.ts`, `infra/server.sh` KMS policy | Add the `ledger:` scope. Grant the ledger role in the KMS policy |
| 3.4 | `packages/ledger/src/store/*` | `EventStore` (append, timeline, chain, search). `visible(viewer)` builder. Keyset cursors with `asOfSeq` |
| 3.5 | `packages/ledger/src/links/*`, `identity/*` | Ref parsing and URL hashing. Identity mapping, `people.find` with `exact` or `candidates`, `people.link` |

**Tests.**

- [ ] Unit: schema bounds (an oversized subject is rejected), link parsing, URL hashing.
- [ ] Postgres: append dedupe and conflicts; `seq` ordering; snapshot pages stay stable while rows are inserted; the type-prefix plan uses the index (`EXPLAIN`).
- [ ] Policy suite: cross-org ids, a hidden intermediate in a chain, counts, the live tail.
- [ ] Crypto: a destroyed `ledger:` scope cannot be opened.
- [ ] Store port: a test fails if any file outside `packages/ledger/src/store/postgres` queries `ledger.events` or `ledger.refs`, so a second store can replace it.

**Rules.** effect: schema first with types derived, `Schema.TaggedError` with status annotations, one `Effect.withSpan` per `EventStore` method, `Clock` for `receivedAt`. code-standards: `schema`, `errors`, `repository`, `service` and `layer` in separate files, `Option` for lookups, errors named as facts (`EventNotFound`).

**Exit gate.** All of the above pass. Every service file is under 150 lines with one span per exported method.

**Migration and rollback.** 3.2 creates the `ledger` schema through its own journal in `packages/ledger/drizzle-ledger`, so it never touches `public.*` or the workspace journal. Before launch the ledger holds only test data, so a bad migration is undone with a forward migration, or by dropping `schema ledger cascade` and re-running the journal on staging. After launch migrations are expand-only and fixed forward, and anything destructive goes in a ledger `data-loss.json` for Charlie. 3.3 widens `KeyScope` additively and reverts cleanly, and the KMS grant is removed by re-running the previous `infra/server.sh`.

**Charlie.** Apply the KMS policy change with `infra/server.sh` after 3.3 merges.

### Phase 4: intake and the GitHub and Slack sources

| PR | Owns | Contents |
|---|---|---|
| 4.1 | `packages/ledger/src/intake/schemes/*` | Standard Webhooks and `github` verifiers over raw bytes, constant time, freshness and replay rules, two-secret rotation |
| 4.2 | `packages/ledger/src/intake/*` | `events.write` (synchronous, per-event results). Raw door: verify, insert delivery, `202`. Map job with leased claims. Limits and atomic source quotas |
| 4.3 | `packages/ledger/src/sources/*` | The `SourceAdapter` port and its `Config` registry keyed by source `kind`. `generic`: JSON-path mapping, 100-event expansion with keys `<delivery id>:<n>`, re-normalisation as `replayed` |
| 4.4 | `packages/ledger/src/sources/github/*` | The `github` adapter over the reader and matcher from 2f, with `verified` refs for PRs, merges and commits. Its dedupe keys are the GitHub rules in §8 |
| 4.5 | `packages/ledger/src/sweeper/*` | The ledger's implementation of the 2f backlog ports over deliveries and match rows. DLQ replay tool with triggers off by default |
| 4.6 | `apps/workspace-server`, `packages/chat-sync` writer | The `slack` adapter, v1: the Workspace's ledger writer with a service credential, positive Slack eligibility, the deletion contract, agent runs, and a 30-day backfill marked `backfill` |

**Tests.**

- [ ] Signature test vectors for each scheme, including a tampered byte, a stale timestamp and a replayed id.
- [ ] Crash tests that kill the worker between delivery insert, wake, append and match-row insert. The sweeper finishes each row once.
- [ ] A different payload under the same key becomes a `conflict`.
- [ ] Quota and rate-limit tests under `TestClock`.
- [ ] The Slack writer skips private, shared, ext-shared and DM conversations, and an unknown privacy flag is excluded.
- [ ] The Slack fake e2e covers edit, delete, privacy change and uninstall.

**Rules.** effect: verify raw bytes before `Schema.decode`, `Schedule` for retries, `Effect.annotateLogs` with `deliveryId` and `sourceId` and never secrets or payloads. code-standards: one file per signature scheme as a pure function, presets as data rather than a new `switch` branch, `Config` for limits.

**Exit gate.** Every test above passes, and a GitHub org webhook sent to a test source on staging lands PRs with `verified` refs.

**Migration and rollback.** New tables and columns (deliveries' state, lease and conflict fields) go in additively through the ledger journal. Rolling back means reverting the PR and redeploying the ledger, and stored deliveries stay valid for the next version to re-normalise. The Slack writer (4.6) sits behind a per-org switch, so it is turned off without a deploy. A bad backfill is undone by destroying that source's key scope, which crypto-shreds its events.

**Charlie's manual steps.** None. The Slack writer stays off for real orgs until launch.

### Phase 5: reads, API, MCP, CLI and docs

| PR | Owns | Contents |
|---|---|---|
| 5.1 | `packages/ledger/src/api/*` | `LedgerApi` groups with scope and risk annotations (§7). Thin handlers |
| 5.2 | `apps/ledger-api` | HTTP server, `ledger.keys` auth (`avl_`, `avr_`), the MCP route through `agent-api`, discovery |
| 5.3 | `apps/ledger-cli` (generated), `apps/docs` | CLI from the catalog. Mintlify reference from `/v1/openapi.json` |
| 5.4 | Eval set | About 30 real questions with expected chains, scored on staging data |

**Tests.** Contract round-trip: every operation's examples decode through REST, OpenAPI, the MCP tool schema and the CLI. Each scope is refused at every operation it doesn't grant. Responses stay under 8k tokens. The eval scores at least 90%.

**Rules.** effect: contracts live in `@avazal/ledger/schema` and handlers stay thin, behaviour sits in services. code-standards: no hand-written interface duplicates a schema, and the CLI and docs are generated, never copied.

**Exit gate.** The round-trip suite and the scope matrix pass, Claude Code connects to the staging MCP through OAuth, and the eval meets its bar.

**Migration and rollback.** The only new table use is `ledger.keys`, which is additive. Every PR reverts cleanly because the API is not public yet. After launch, contract changes are additive only until a dated version exists.

**Charlie's manual steps.** None. The staging MCP runs on the App Runner default domain from phase 9.

### Phase 6: triggers

| PR | Owns | Contents |
|---|---|---|
| 6.1 | `packages/ledger/src/triggers/match.ts` | Envelope filters and the ledger-only origin filter (runs, backfill, replay) with the causal depth cap. GitHub triggers reuse `githubMatches` from `packages/triggers`, and schedules reuse its slot logic |
| 6.2 | `packages/ledger/src/triggers/chain.ts` | Chain predicates, `trigger_state` and firing on a false-to-true transition, ledger-only because chains exist only here |
| 6.3 | `packages/ledger/src/triggers/fit.ts` | `LanguageModel.LanguageModel` from `@effect/ai-anthropic`, the event as delimited data, a budget reservation first |
| 6.4 | `packages/ledger/src/triggers/ports/*`, `actions/webhook/*` | The ledger's implementations of the `packages/triggers` backlog ports over `ledger.fires`, so fires are leased and swept by the moved sweeper. Standard Webhooks with `webhook-id = fire id`, the egress policy, retry schedule, `dead` state |

**Tests.** A transition fires once, again only after a false, and never on replay. An agent-written event fires no trigger by default, across all triggers. Crash tests at fire insert, wake and send. Egress refuses private IPs, redirects and `http`. The fit check uses a fake model under `TestClock`.

**Rules.** effect: `LanguageModel.LanguageModel` provided by a `Layer`, faked with `Layer.succeed`; `Schedule.exponential` with `jittered` for webhook retries; `Clock` for cool-downs. code-standards: each action is its own module behind a tagged union, so adding the agent action in phase 7 adds a case rather than editing the webhook action.

**Exit gate.** All pass, and a staging trigger fires exactly one webhook to a test receiver across a forced worker kill.

**Migration and rollback.** `triggers`, `trigger_state` and `fires` are new ledger tables, added additively. A global triggers switch in `Config` stops matching without a deploy. Reverting the PR leaves pending fires in place, and the sweeper resumes them on the next deploy. Fires are never deleted.

**Charlie's manual steps.** None.

### Phase 7: agent action on Codex

The run lifecycle is the moved run watcher in `packages/triggers` (2f). This phase adds the ledger's implementations of its ports, not a second runner. §8 explains why Codex is the launch harness.

| PR | Owns | Contents |
|---|---|---|
| 7.1 | `packages/ledger/src/runs/credential/*` | `avr_` issue, scope, expiry and revoke |
| 7.2 | `packages/ledger/src/runs/runner/*` | `AgentRunner.start` over the shared start, with the idempotent start in §8. Budgets and concurrency through its `reserve` hook on `ledger.budgets` |
| 7.3 | `packages/ledger/src/runs/ports/*` | `RunStore`, `RunWake` and `RunReplies` over `ledger.runs` for the moved watcher in §8, with `cancel` at 30 minutes |
| 7.4 | `packages/ledger/src/runs/reply/*` | `reply` as in §8 |
| 7.5 | `packages/harnesses` capability matrix test | Secret injection, model choice, cancel, cursor and idempotent start are asserted per harness, plus a staging check that two starts with one key return one session. Only harnesses that pass can be selected |
| 7.6 | `packages/harnesses/src/capy/*` (after launch) | Pass `input.model` on Capy's create, then prove that its `requestId` dedupes repeated creates. Capy becomes selectable when 7.5 passes for it |

**Rules.** effect: `Effect.retry` with a `Schedule` for start, `Effect.timeout` and `Clock` for the 30-minute cancel, secrets as `Redacted` and never logged. code-standards: credential, runner, run ports and reply are separate modules, and harness capabilities are data the test reads, not `if` branches per harness.

**Tests.** The fake harness drives an ambiguous start timeout, a watcher whose lease expires mid-run (another resumes from the stored cursor) and a cancel at timeout. Budget races run 10 concurrent fires against a cap of 3. A reply retried after a timeout posts once. A revoked credential is refused. A real Codex run on staging replies on a test GitHub PR and in a test Slack thread, and drafts where attribution can't be proven.

**Exit gate.** All pass, and the real-Codex receipts (run id, session id, comment URLs) are recorded in the PR.

**Migration and rollback.** `runs` and its lease, cursor and request-id columns are additive. Agent actions have their own `Config` switch, so a bad runner is stopped without a deploy, and pending runs are cancelled through the harness. Credentials expire on their own. Run events stay in the ledger as history.

**Charlie.** Put the org's OpenAI key for Codex into the ledger's staging org. Link a test GitHub and Slack account.

### Phase 8: ledger web app

| PR | Owns | Contents |
|---|---|---|
| 8a | `apps/ledger-web` skeleton | Vercel project, auth proxy to the ledger API, theme, `packages/ui` frames |
| 8.1 | Log board | Live log (replay after `seq`, then `LISTEN`), filters, snapshot paging |
| 8.2 | Chain and Person boards | Refs show their `basis` labels |
| 8.3 | Triggers and Trigger boards | Composer through TanStack Form, agent and webhook actions, run history and drafts |
| 8.4 | Sources and Webhook source boards | Create a source, show and rotate secrets, recent deliveries and conflicts |
| 8.5 | Settings | Keys, the Slack writer switch, People suggestions, budgets |

Paper is the source of truth for the seven boards in [Paper](https://app.paper.design/file/01M8Z6DZS7FB74MRE855AEDH5M/p-1-0): Log, Chain, Person, Triggers, Trigger, Sources and Webhook source. The undrawn states (the Add-source menu, the Chains and People lists, and chain-on-row) wait for Charlie's boards, or are built from existing components and listed as gaps in the spec.

**Tests.** Playwright specs per board in the hermetic tier, light and dark screenshots of each board next to its Paper board, keyboard and empty, loading and error states, and the layout-shift check.

**Rules.** charlie, per board: the live log is a TanStack Query stream with no `useEffect` fetching, trigger and source forms use TanStack Form, filters use shared dropdowns and never `<select>`, no nested ternaries for row states, and `cn` for classes. code-standards: one component per file under 150 lines, and board logic in a typed hook.

**Exit gate.** Each board matches Paper in its screenshots, and its specs pass.

**Migration and rollback.** No database change. Each board is a Vercel deployment, rolled back with Vercel's instant rollback or a revert. Until phase 10 the app lives only on its preview and staging domains.

**Charlie's manual steps.** Create the `apps/ledger-web` Vercel project (8a), and draw the undrawn boards in Paper when he chooses.

### Phase 9: ledger deploy, observability and load test

| PR | Owns | Contents |
|---|---|---|
| 9.1 | `infra/ledger/bootstrap.sh`, `infra/ledger/deploy.sh`, `.github/workflows/deploy-ledger.yml` | Creates once the App Runner `avazal-ledger` service, the instance role, SQS queue and DLQ, KMS grant, SSM `avazal/ledger/*` and the DB role (DML on `ledger.*` and auth tables only). The deploy migrates `ledger.*` only, then rolls back the service on failure. The workspace deploy keeps the auth-table migrations |
| 9.2 | Migration compatibility test | The previous revision's integration suite runs against the new schema before each deploy |
| 9.3 | Telemetry | Spans and log annotations with `deliveryId`, `eventId`, `fireId` and `runId`, redacted. Metrics: backlog age per stage, expired leases, DLQ depth, quota hits, spend per org |
| 9.4 | Alerts and runbooks in `docs/runbooks/ledger-*.md` | Alerts on backlog age over 5 minutes, any DLQ row, spend at 80% of cap, and a 5xx rate above 1%. Runbooks: replay, source deletion, person forgetting, rollback |
| 9.5 | Load test in `scripts/perf` | 100 orgs of synthetic data. Measures the p95 targets in §4 |

**Rules.** effect: `Config` for every setting, spans named `Service.method`, `Effect.annotateLogs` with ids only. code-standards: bootstrap and deploy are separate scripts, and the deploy never creates resources. AGENTS.md: `deploy-ledger.yml` deploys only and runs no lint, test or e2e.

**Exit gate.** The staging service is healthy on its App Runner default domain, the alerts fire in a drill, and the p95s are met or the design is updated with the measured numbers.

**Migration and rollback.** The deploy migrates `ledger.*` only, and 9.2 proves the previous revision runs on the new schema, so rolling back the service never needs a schema rollback. Migrations are fixed forward. Bootstrap is idempotent, and its resources are deleted by hand only before launch.

**Charlie.** Run `bootstrap.sh` once with admin credentials. Add the `avazal/ledger/*` secrets.

### Phase 10: launch and retirement

| Step | Action | Who | Proof | Rollback |
|---|---|---|---|---|
| 1 | Every launch gate below is green | Agent | Checklist with links | — |
| 2 | Confirm 14 days without workspace traffic on `api.avazal.com` (App Runner request logs by path) | Agent | Logs Insights query result | Wait |
| 3 | Move the `api.avazal.com` custom domain to `avazal-ledger`. Ledger answers old workspace operations with `410` and the new URL | Charlie | Ledger discovery and MCP OAuth on `api.avazal.com`, `healthz/deep` | Re-associate with `avazal-server` (certificate validation takes minutes to hours) |
| 4 | Move `www` and the apex to the ledger Vercel project. Workspace app routes redirect | Charlie | Ledger sign-in on `www`, workspace redirects | Move the domains back |
| 5 | Make Mintlify ledger-only after inventorying inbound links. Needed guides go next to Scalar, old paths redirect | Agent | A link check over the inventory | Restore the guides |
| 6 | After 30 days, remove old callback URLs and the old audience | Charlie, then Agent | Provider dashboards show no traffic | Add them back |

**Rules.** effect: the `410` responses for old workspace operations are a schema-defined error, not ad hoc responses. cloud-e2e: validate on `main` with `healthz/deep` after each domain move.

### Phase 11: Workspace triggers move to the ledger

**Goal.** Each Workspace trigger kind becomes a ledger trigger with Slack or GitHub as its source and the agent action replying in Slack, one kind per PR, as recommended in §8.

| PR | Owns | Contents |
|---|---|---|
| 11.1 to 11.4 | One trigger kind each: message, list item, GitHub, schedule | Copy that kind's saved triggers into `ledger.triggers`, switch it per org, then delete its Workspace path: matching, dispatch, starts, try and ticker, GitHub intake, and its `trigger-*` repositories in `packages/ambient` |
| 11.5 | `packages/ambient`, Workspace MCP | Once no kind is left, delete the rest of `ambient`'s trigger code, the Workspace's `packages/triggers` port implementations and its MCP trigger tools |
| 11.6 | `packages/ledger/src/sources/presets/linear.ts` | The Linear preset, as mapping data on the `generic` adapter |

**Tests.** Each kind's Workspace e2e specs are rewritten against the ledger trigger and pass with the Slack fake. A trigger fires on one path only while its kind is switched. `bun run knip` finds no dead Workspace trigger code.

**Exit gate.** The Workspace no longer imports `packages/triggers`, and the boundary test passes.

**Migration and rollback.** The Workspace `trigger` table stays, read-only, until every kind has moved, so a kind rolls back by switching the org back and reverting its delete. Dropping the table is a `data-loss.json` entry.

**Charlie.** Approve the table drop at the end.

## 13. Launch gates

| Finding | Gate | Phase | Test |
|---|---|---|---|
| B1 | Tokens, codes and refresh tokens don't cross issuers, sessions are independent, discovery is exact | 0 | `97-two-issuers` and auth integration tests |
| B2 | Every matrix row has a receipt, rollbacks are rehearsed, no blanket redirect | 1, 10 | Matrix receipts, `96-mcp-oauth` on both hosts, redirect spec |
| B3 | Work survives a kill at every boundary, one fire record, no duplicate replies | 4, 6, 7 | Crash suites, reply-retry test |
| B4 | No cross-org or hidden-intermediate leak | 3 | Policy suite |
| H1 | Slack eligibility, deletion contract, `ledger:` scope shredding | 3, 4 | Slack writer tests, crypto test |
| H2 | Run credential scope, attribution or draft, budget races, origin filter, leased watcher resumes from its cursor | 6, 7 | Runner suite, capability test, real-Codex receipts |
| H3 | No workspace code in the ledger | 2 | Boundary test, Biome fixture, bundle check |
| H4 | Ledger bootstraps and migrates on its own, old revision runs on the new schema | 9 | Compatibility test, staging deploy |
| H5 | Matrix complete with owners | 1 | Receipts in the phase PR |
| H6 | Raw verify, replay, conflicts, quotas, egress | 4, 6 | Scheme vectors, quota and egress tests |
| M1 | Layers wire, schemas are bounded, contracts round-trip | 3, 5 | Typecheck, round-trip suite |
| M2 | Snapshot cursors, index plans, measured p95 | 3, 9 | Paging test, `EXPLAIN`, load test |
| M3 | Frames shared, controllers app-local | 2, 8 | Screenshots in both apps |
| M4 | Alerts and runbooks exist and were drilled | 9 | Alert drill |
| L1 | Ref basis shown, `people:link` enforced, camelCase | 3, 5 | Scope matrix, contract tests |
| L2 | Workspace guides preserved | 10 | Link check |

## 14. Risks

| Risk | Owner | Mitigation |
|---|---|---|
| A Better Auth upgrade changes how the plugin `schema` option maps tables | Agent | Pin the version. `97-two-issuers` runs on every auth upgrade |
| Codex ignores the idempotency key or changes its API | Agent | The capability test blocks selection. Capy becomes the fallback once 7.6 passes |
| A provider console step is missed and connections break | Charlie | Matrix receipts, old URLs kept for 30 days |
| Slack terms or a customer objects to full text | Charlie | The org admin's switch and the deletion contract. Full text is the default once the writer is on. A pointer-only mode would be a new decision, not built for launch |
| Spend runaway from loops or fan-out | Agent | Origin filter, durable reservations, spend alert at 80% |
| Renames break the desktop release or Vercel builds | Agent | 2e is its own PR, with a preview build and a desktop dry run before merge |
| Shared auth tables migrate under the ledger | Agent | Only the workspace deploy owns them, plus the compatibility test |
| Postgres targets missed at scale | Agent | Load test in phase 9, then the partition and dedupe-table route |

## 15. Decisions and audit resolutions

Decided by Charlie on 2026-12-04: split B; the ledger UI as its own app; keep the "Workspace" name (the ledger calls tenants "organizations"); the agent action from day one; full Slack text; open visibility with one seam; generic intake first; any write key may create sources. From his "Server migration planning" note (2026-12-04): the Workspace moves first, to `work.avazal.com`; Postgres now behind a swappable store; GitHub and Slack as the first sources, as swappable adapters; the trigger runtime moves out of the Slack app; separate MCPs. The decisions still open are in §16.

### Audit resolutions

An independent GPT-6.2 Sol (xhigh) audit of `00df9166b` raised 16 findings. None reversed a decision.

| ID | Finding | Result | Where |
|---|---|---|---|
| B1 | OAuth issuer and audience not isolated | Resolved: OAuth tables per issuer, one required resource each, exact path-qualified discovery | §9 |
| B2 | Cutover strands clients, rollback not independent | Resolved: callbacks first, independent rollbacks, no blanket redirects, traffic gate before `api` changes owner | phase 1, phase 10 |
| B3 | Handoffs can strand work, one fire is not one effect | Resolved: leased rows at every handoff, sweeper, request ids, reconcile before retry | §2, §8, §10 |
| B4 | `Viewer` is not a policy, graph hops leak, `private` | Resolved: one `visible(viewer)` builder on every hop, `private` removed | §2, §6, §10 |
| H1 | Slack eligibility, deletion, `ledger:` key scope | Resolved: positive eligibility, deletion contract, KeyScope and KMS change with a test | §4, §5 |
| H2 | Agent credential, attribution, budgets, loops, watch | Resolved: Codex first (idempotent start by key), `avr_` credential, draft fallback, durable reservations, origin filter, leased run watcher with cursor on the moved runtime | §8 |
| H3 | Boundary unenforceable | Resolved: `db-client` extraction, transitive dependency test, subpath rules, bundle check | §11 |
| H4 | Ledger deploy bootstrap and migration authority | Resolved: own service, role and journal; workspace owns auth migrations | phase 9 |
| H5 | Provider and client cutover matrix incomplete | Resolved: full matrix with owner, proof and rollback | phase 1 |
| H6 | Intake acceptance and replay, egress | Resolved: raw-byte constant-time verify, stable keys, conflicts, quotas, egress rule | §5 |
| M1 | Layer wiring, `@effect/ai` tag, unbounded schemas, `log` | Resolved: explicit graph, `LanguageModel.LanguageModel`, bounded schema, sync `events.write` | §3, §5, §10 |
| M2 | Sizing, cursors, retention | Resolved: budgets as targets, `asOfSeq` snapshots, retention, dedupe table for partitions | §4, §7 |
| M3 | Share frames, not controllers | Resolved | §11 |
| M4 | Tests and ops don't prove launch invariants | Resolved: launch gates mapped to tests | §13 |
| L1 | Assertion vs receipt, `people.link`, casing | Resolved: ref `basis`, `people:link` scope, camelCase | §2, §6, §7 |
| L2 | Workspace docs retirement | Resolved: inventory and redirect before Mintlify goes ledger-only | phase 10 |

All 16 are resolved. The audit's extra points are covered in §7 to §9 and phase 0.

## 16. Open decisions for Charlie

| Decision | Recommended default |
|---|---|
| Who `reply` posts as when the owner can't be proven | Save it as a draft for the owner. An Avazal app identity per provider comes later |
| Second harness after Codex | Capy, after 7.6 adds model choice and proves its `requestId` dedupes creates |
| Plan limits: runs per day, spend cap, events per day, retention | 50 runs a day, $50 a month, 50k events a day, 13 months, per org on the first plan |
| The workspace's Mintlify guides | Keep the connect and MCP guides next to Scalar on `api.work.avazal.com`, and redirect the rest |
| Chain on every log row or on hover (undrawn in Paper) | A one-line chain trail on hover and in the row's detail, so the log stays scannable |
| The Add-source menu and the Chains and People list boards | Draw them before phase 8.4. Until then they're built from existing components and listed as gaps |
| Whether the Slack writer starts off or on for a new org. Either way, once it is on it stores full message text, as Charlie decided | Off until an admin turns it on, because it sends every public channel's messages to a new product |
