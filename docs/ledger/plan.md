# Avazal ledger: plan

**This file is the single source of truth for the ledger.** It holds the design, the evidence behind each decision, and the build plan from today to launch, as of 2026-12-04. The spike docs (`spikes.md`, `linking.md`, `data-model.md`, `scenarios.md`) stay on their branches, closed unmerged, as raw evidence. Where they disagree with this plan, this plan wins. Each one is linked by permalink at the exact commit cited, and Appendix A lists what each holds. Where this plan and a Workspace doc disagree about the ledger, this plan also wins.

How to read the numbers. **M** means measured, and **I** means inferred or extrapolated. Every measurement used synthetic data on a single local Postgres, so none of them is a production SLO. Every source is at its final head: the server spike (#1217 at `a6dd6e7`), the linker (#1221 at `e29036f`, a docs-only change on `d31a54f`), the data model (#1220 at `c03132f`, a docs-only change on `81589c8`), the scenario lab (#1219 at `721b2dc`) and the web app (#1218, merged at `8177c55`). Both auditors passed these heads. Sol verified the linker's figures and reproduced the data model's search, tail, snapshot and trigger results; Opus confirmed the linker's spend and reran search and chain reads. The data model's behaviours were each shown in a single bench run: #1220 adds no Postgres tests (Opus ran the ledger package: 11/11 with Postgres, 6 pass and 5 skip without a DB), so their tests are still to be written (§16, §18.3). At 10M only search was measured; every other 10M read is an estimate. Every dollar figure is a synthetic estimate, not a bound. † marks a data-model number measured by its owner and not yet independently reproduced. The lab ran on the linker pinned at `4a002ae`, so its results apply to that head only and were not rerun on the final linker or data model.

## 0. Decisions

### Architecture, with its evidence

| # | Decision | Evidence | Kind | Source |
|---|---|---|---|---|
| D1 | Postgres behind one swappable `EventStore` port, with compact routing columns and a JSONB body. No ClickHouse for the MVP | At 1M events, every §7 read target held except common-term search. Person timeline p95 was 6.6 ms, chain 4.8 ms and type prefix 2.4 ms | M | [#1217 spikes][spikes] |
| D2 | Links are an insert-only **assertion log** (`link_log`), projected into a current view (`edges`) with validity ranges. `edges` replaces `refs` | Appending 100 links took 11.1 ms p95 †. A chain over `edges` took 5.9 ms p95, against 6.2 ms over `refs` † | M | [#1220 data model][dm] |
| D3 | **Trust tiers** decide what bridges in reads and what triggers may follow. `inferred` is only ever a suggestion, and a scored link above a fixed bar is `auto` (§4.1) | Node precision over trusted bridges was 99.08%, against 82.86% when derived links could bridge. With bare mentions as context it was 98.98%, against 90.5% when parsed text could bridge †. That is why `auto` links don't bridge: they never change work items and reach only triggers that opt in (§4.1, §4.4), so neither figure counts them | M | [spikes], [dm] |
| D4 | A **human decision wins** over any machine row, whatever the order. A rejection blocks the whole pair, not one relation | At `72cfee6`, the auditors showed order-sensitive replay, and rejected links surviving through derived membership. At `d683049` Sol found three more gaps: a rejection written as `retract` left membership in place, `currentView` ignored the org, and a rejected direct `part_of` was still emitted. At `d31a54f` any rejected row blocks the pair for every relation and for membership, every lookup is keyed by org, and a rejected pair emits no row; `rejection.test.ts` covers each, 4 of its 7 tests fail on `d683049`, and Sol verified all three fixes (exact-form suite 16/16). They are proven on small probes and tests, not at scale. The lab's projection (on `4a002ae`) blocks only the exact relation | M | §5.4, [linking], [lab] |
| D5 | **Work items are persisted**, with membership ranges and `merged_into`. Timeline groups by work item, and triggers key on `(trigger, work_id)` | A merge remap took 3.5 ms p95, the grouped timeline 9.9 ms p95, and `work.get` 4.1 ms p95. In a single bench run, incremental derivation at three batch sizes and a full rebuild agreed on all 123,757 anchor subjects at 1M, where a deriver that sees only its window moved 468 of them (0.4%) at 500-event windows on that 1M fixture, and 19,734 of 20,000 subjects (about 99%) on a separate long-running fixture whose PR links arrive up to 20,000 events after their tickets. A late trusted link fired its triggers once, a retraction wrote compensation rows, and replays fired none; Sol reproduced this (3 fires, 3 compensation rows, 0 further fires on replay or a same-key re-assert). The `avazal.trigger.compensated` event and a durable trigger cursor are designed but not yet built, and none of this has a Postgres test yet | M, one bench run | [dm] |
| D6 | **One `ledger.seq`** covers events, link rows, identity rows and membership changes, taken under the per-org watermark lock. Native reads and triggers consume that one versioned state | This is a requirement that phases 3 and 4b must prove, not yet built: #1220 keeps separate sequences (its own `ledger_dm.seq` beside production's event sequence). Its lock evidence is a probe on a scratch `bigserial` table with an advisory lock, plus a throughput run that takes the real watermark row lock but rolls its appends back. With the lock, 4 concurrent writers lost none of 2,000 commits; the owner's unlocked run lost 4, but Sol's rerun lost none, so that is a race, not a deterministic failure. In the spike a cursor pins events, links, identity and membership, and reads and the trigger matcher use the same state †. In the lab, native reads never saw the projection's corrections; this is the candidate fix, but #1219 was not rerun against it | M (lock), I (one seq) | [dm], [lab] |
| D7 | The linker runs **async, off the tail**, never inside the append transaction. Its stages are explicit refs, then deterministic extraction, blocking, scoring, the Jev judge, and finally abstention or human confirmation | In the lab, scoring added the one useful proposal: case A went from 8/17 to 15/17. The fake judge and Jev added no checks over scoring | M | [lab] |
| D8 | **Jev is optional**, opt-in by an org admin, and writes suggestions only. The client is thin and workspace-free. Each candidate pair is judged in its own call, never batched across groups | Batching saved 24–28% of input tokens, but scores shifted by a mean of 0.04 and up to 0.19, order mattered, and decisions flipped at 0.5, 0.7 and 0.9. The linker's real-Jev sample agrees: 27% saved, 28 of 209 answers flipped at 0.7 | M | §6.6, [linking] |
| D9 | **Search** scans the newest 2,000 org rows first and, only on a miss, runs a time-boxed exact GIN tail, decided in app code | At 1M, three runs put the worst p95 at 14–35 ms two-step against 158–185 ms for today's query, with ids identical to exact search: the owner's 31.57 against 183.39 ms loaded, Sol's 14.23 against 157.91 ms, and Opus's 35 ms idle and 34 ms loaded against 185 ms. At 10M the worst is 35 ms (idle, rare term) and the loaded worst 33 ms (broad and no-match terms), against 29.3 s, from committed results only, one run per size. A term common in older rows but absent from the newest 2,000 was observed at 150–206 ms (an observed range, not a bound), truncating every forced common or broad run (50 of 50 each; forced medium, rare and no-match runs truncated none); the 80 ms box with "search older" is decided, and its timing is unmeasured | M | §7.3 |
| D10 | The **live tail** runs `LISTEN`, then catches up from `seq`, re-runs catch-up on each wake, and drains every 30 s | Replaying before `LISTEN` lost the commit that landed in the gap. `LISTEN` first lost none, reproduced by Sol. Both were single bench runs; the Postgres test is still to be written | M | [dm], audit `sc_026f2b701e1f42948b2bd0cb5764ff605ba40dea7a2861d7093934627171cc15` |
| D11 | **Identity is join assertions.** Verified joins apply automatically, and every other proposal waits for an admin | Identity judging is unproven (§6.4) | — | [dm] |
| D12 | The **web app** is built and runs on a mock transport. Switching it to the real API means swapping one transport and aligning the contract | 19 of 19 Paper boards pass a 0.002% pixel-difference gate | M | [#1218][web] |

### Charlie's decisions (2026-12-04)

These are recorded as decided and not reopened: split B (§14), amended the same day to one site and one web app, with the ledger dashboard at `/` and the Workspace under `/w` (§14); keep the "Workspace" name (the ledger calls tenants "organizations"); the agent action from day one; full Slack text; open visibility behind one seam; generic intake first; any write key may create sources. From his "Server migration planning" note: Postgres now, behind a swappable store; GitHub and Slack as the first sources, as swappable adapters; the trigger runtime moves out of the Slack app; separate MCPs. On linking: group into work items; deterministic first, with Jev for the rest, around a long-running anchor; Jev proposes identity joins that a dashboard confirms. Later the same day he settled the four product questions: Slack is captured by a ledger Slack app in which people choose the channels, with nothing recorded by default (§8, Slack); a guessed link auto-accepts above a fixed bar, enabled per scored rule and producer, split by chosen relation for the relation Choice (amended the same day from per relation class) once it has ≥ 200 held-out labels with a lower 95% precision bound ≥ 0.97, so at launch nothing auto-accepts, and Jev's calibrated confidence decides whether a link is written, with text cues as its evidence (§5.1, §5.3); no plan limits for now, with everything metered and kept (§7.5); and search has an 80 ms box with "search older" (§7.3).

### What the evidence does not show

- **The lab does not show that linking helps.** The original "native 3/16 against projected 14/16" was not linker lift, because the projection scored 14/16 in every mode, deterministic included. The gap came from the projection's grouping rules, deterministic `Fixes …` extraction and confirmations scripted by the lab. In the corrected run, native reads score 3/16 in every mode, and the projection scores 12/16 deterministic and 13/16 with scoring, the fake judge or Jev. On the 1M sample those figures are 1/9, 8/9 and 9/9. The six downstream checks in case A count only after a *simulated* human confirmation.
- **The 1M run tested reads under load, not linking throughput.** It linked 38 scenario sources with 100 context rows, using two link dispatches and eight identity dispatches.
- **The missed-feedback-at-close example shapes the architecture,** because inferred links stay readable at close and the close event carries suggestions (§4.6). **It is not a v1 feature.**
- **The scenario corpus is "written independently of the linker" (asserted).** It is not pre-registered: the corpus was committed with its first results, and the decoy fixtures grew after the first audit, though no pass criteria changed.

## 1. The goal

A team lead asks an agent "what is Charlie working on today?" or "has ENG-42 shipped?" and gets a true answer, and things happen when work moves: "comment on the ticket when its fix deploys". The facts exist in Slack, GitHub, Linear and agent sessions, but each tool knows only its own ids.

So the product is one append-only record of what happened in a company, where events point at each other by recorded reference and are grouped into work items. Agents read it through MCP and the API, and triggers act on it. Charlie's constraints:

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
- **"Graph versus no graph" is a false contrast.** Events that point at earlier events are graph edges. What we can sell is links with a stated basis.
- **The demo automations already exist.** GitHub tells you when your PR merges, and Linear Releases plus Automations already comment on a ticket when it deploys.
- **Append-only collides with deletion.** Erasure needs per-source forgetting, and Slack's terms may forbid storing message bodies. §7.6 and §8 answer both.
- **The buyer may be the wrong person.** A CEO wants a digest, and digests sell for $29 a month. The engineers who feed the ledger get nothing back, so expect them to resist.

**What it means for us.** We sell receipts, not a brain. Every answer is a chain of real events with links to the source, and every link carries its tier. A model may *suggest* a link, and a suggestion never joins work or fires a trigger until a person confirms it. Only a scored link above a high fixed bar is accepted without a person, labelled as such, and it fires a trigger only when that trigger opts in (§4.1). We copy Graphiti's provenance and per-source deletion, and skip LLM entity extraction. Coding-agent sessions are the hero, because they are the one link no incumbent covers across vendors: nobody can answer "which agent session produced this deploy, from which ticket, at what token cost?", and Swarmia's AI-cost reports show there is budget for that question. We build only triggers whose filter spans sources, such as "when a deploy includes a PR from an agent session on a P0 ticket", and don't compete with Zapier's 10,000 apps or Linear Automations. Engineers get their own feed first, and people are never scored or ranked. The agent surface stays tiny: in PostHog's [63M MCP calls](https://posthog.com/blog/how-ai-agents-behave), 32% only ran SQL or read the schema. The research recommended storing Slack as pointers. Charlie decided on full text instead (§8).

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

The core is one package, `packages/ledger`, with six parts:

| Part | Job |
|---|---|
| Envelope | The one shape of an event (§3) |
| Append | Writes envelopes and their sent refs, once each, as `verified` or `asserted` edges |
| Linker | Consumes the tail and writes link assertions: deterministic first, then optional Jev (§5) |
| Work items | Derives work items and their membership from trusted edges, and appends lifecycle events (§4.4) |
| Identity | Maps actor keys to people through join assertions (§9) |
| Reads | `people`, `timeline`, `work` and `search`, always through one visibility policy, at one `asOfSeq` |

Eight invariants are requirements the build must prove, phase by phase, not properties the spikes have shown:

1. **Append-only.** Events, `link_log` and `identity_log` are insert-only. Projections (`edges`, `work_members`, `identities`, `trigger_state`) are derived, and keep their history as closed seq ranges rather than overwrites. There are two exceptions: forgetting a person or a deleted source message wipes sealed fields, and removing a source destroys its key; erased Slack text is hidden at once and wiped by a durable job (§8, the purge contract).
2. **Idempotent.** Every event is a version of one logical id, the same whether it arrives live, in a backfill or in a replay. `(org, logical_id, version_hash)` is unique, append is `insert … on conflict do nothing`, and at most one version per logical id is current at any seq, none while it is quarantined and no replay output pairs with it (§8). A link write is skipped when it equals the key's latest row from the same author class (machine or human) on op, tier, confidence, version and evidence hash, so a rerun logs nothing, while a retracted link can come back and a confidence change is recorded. Replays are safe.
3. **Two orders.** Reads sort by `occurred_at, id`, the sender's time. One `ledger.seq` is to order events, version changes, link rows, identity rows and membership changes, with every writer locking the org watermark before taking a seq, so that within an org seq order is commit order. This is a requirement that phases 3 and 4b must prove, not a measured property: #1220 keeps separate sequences, and its lock evidence is a probe on a scratch table with an advisory lock plus a throughput run on a rolled-back watermark. Live tails, catch-up, snapshots and triggers use seq.
4. **Refs can point at things not yet seen.** An edge stores a subject key, not a row id, and joins when the target arrives.
5. **One visibility policy.** Every read builds its SQL from `visible(viewer)`, applied to every graph hop, lookup, count, live update and agent context. The MVP policy is "same org, source enabled, current version, not erased" (§8), so a tombstone hides text the moment it commits (the purge contract).
6. **One fire record per trigger, work item, cause and op.** External effects are at least once. Where the provider takes an idempotency key we pass one. Where it doesn't, we reconcile before retrying (§11).
7. **Every handoff is a row.** Deliveries, link jobs, events awaiting match, fires and runs carry a state and a lease. A queue message only wakes them, and the sweeper moved from `trigger-backlog.ts` re-enqueues expired leases (§13).
8. **Every link carries a tier.** It is one of `verified | asserted | extracted | auto | inferred | confirmed | rejected` (§4.1), and every read that returns a link returns its tier, plus its score for `inferred` and `auto`.

```mermaid
flowchart LR
  subgraph In["Writers"]
    W["POST /v1/events.write<br/>(MCP log)"]; H["POST /webhooks/in/&lt;source&gt;"]; SL["Avazal Ledger Slack app<br/>(chosen channels)"]
  end
  subgraph Core["packages/ledger"]
    I[Intake] --> S[("Postgres: events, edges,<br/>link_log, work_*, identity_*")]
    S -- "tail by seq" --> LK["Linker: deterministic,<br/>then link_jobs"]
    LK --> S
    LK -. "opt-in, async" .-> J["Jev (typesafe.ai)"]
    S -- "tail by seq" --> WD[Work deriver] --> S
    S --> R["Reads via visible(viewer)<br/>at asOfSeq"]
  end
  In --> I
  S -- "tail by seq" --> T["Triggers<br/>match → fit → fire"]
  R --> API["One HttpApi → REST, OpenAPI,<br/>MCP tools, CLI, docs"]
  R --> UI["Web app"]
  T --> OUT["Agent runs,<br/>signed webhooks"]
```

## 3. The envelope

**One envelope for every source, with open types and subjects, defined once in Effect Schema and bounded at every field.** Types, the API, OpenAPI, MCP inputs and the database mapping derive from it. The envelope sketch below compiles under strict TypeScript against the installed `effect` 3.22.3 and `@effect/ai` 0.37.0.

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

- **Wire casing is camelCase,** as in today's public API. Ids are prefixed (`evt_`, `src_`, `trg_`, `run_`, `per_`, `wrk_`).
- **Reserved namespace.** Subjects under `work:` belong to the ledger, and writers can't use them.
- **Time.** A missing `occurredAt` becomes `receivedAt` with `timeSource: "received"`. Times more than a day in the future are rejected.
- **Bounds.** `data` is a JSON object capped by the door at 64 KB and depth 32 (§8). No field is unbounded on the wire, and every stored label fits its column: linker version labels are checked against the schema before publication (the 41-character label bug in §5.4).
- **No `private` flag.** It is rejected until it has a defined audience. Writers that need privacy keep the event out.
- **Plaintext is minimal.** Ids, types and times are plaintext. Titles, text, data, names, emails, URLs and evidence quotes are sealed. A `url:` subject is stored as a keyed hash of the normalised URL, so a deleted event leaves no readable URL behind.

## 4. The link model

### 4.1 Tiers

| Tier | Written by | Bridges (joins work, extends chains) | Followed by triggers | Shown as |
|---|---|---|---|---|
| `verified` | Append, from a signed provider payload through a preset (a merge or deploy sha, later a Linear attachment; a Slack thread reply is `verified` too, but its `replies_to` relation is context, so it never bridges) | Yes, under a non-context relation | Yes | Verified |
| `asserted` | Append, from refs the writer sent | Yes | Yes | Asserted, with the writer |
| `extracted` | The link model's structure rules that are trusted by computation (§5.1): a unique join key whose value the system of record sets, such as a merge or deploy sha or a Slack thread `ts` (whose `replies_to` is context and never bridges). No text cue is ever `extracted` | Yes | Yes | Extracted, with its method |
| `auto` | The linker, when a scored link clears the auto-accept bar of its rule (§5.3) | In reads, as a labelled overlay; never in persisted work items (§4.4) | Only triggers that opt in (`followAuto`, off by default), through their own view (§4.5) | Auto-accepted, with its score, evidence and undo |
| `inferred` | Scoring or Jev | **No**, it is a suggestion with confidence | **No** | Suggestion, with its band and evidence |
| `confirmed` | A person accepting a link | Yes | Yes | Confirmed by a person |
| `rejected` | A person rejecting a link | Blocks the pair (§4.3) | Blocks | Hidden, kept for audit |

**Relations are data.** Each relation is a row in the versioned link model ([link model][link-model]) with a behaviour, an inverse and aliases, and UI, MCP, search and triggers read it from there with no per-relation code. `cluster` relations (`implements`, `child_of`, `discusses`, `about`) merge work items. `shared` relations (`ships`, `touches`, `follow_up_of`) attach without merging, so one deploy touches every work item it ships and a regression report joins the PR's work item without merging its own. `context` relations (`refs`, `mentions`, `replies_to`) never bridge, and neither does a relation the model doesn't name. `replies_to` is conversation structure, so a thread reply joins work only through its own judged link, and a reply that changes subject joins nothing through its thread. Aliases canonicalise a writer's names, so `fixes` is stored as `implements`, `reply_to` as `replies_to` and `contains` as `ships`. Against `relation.ts` on main, `refs`, `from` and `reply_to` move from cluster to context and `touches` becomes shared ([link model][link-model], behaviour changes). A bare URL or key in free text is a `mention`, so "was X fixed by <url>?" no longer joins every chain it names. `edges.rel_class` stores the relation's behaviour, and a model version that changes a behaviour re-projects that relation's edges at one seq.

**Bridge rule.** A bridge is an edge with `rel_class <> 'context'` and a tier in `verified`, `asserted`, `extracted` or `confirmed`, with no human rejection on its pair. The rule is computed at read time, so changing the policy never rewrites rows. A wrong assertion still bridges, which is why every read shows the tier and who asserted it. An `auto` edge is not a bridge. It never changes persisted work items, their ids or their lifecycle events. It attaches as a labelled overlay (§4.4) that reads show and only opted-in triggers use (§4.5), because a trigger's external effect is the costly mistake and the bar is not yet calibrated.

### 4.2 Assertion log and current view

`link_log` records each assertion or retraction with its tier, confidence, method, `linker_version`, evidence (at most 20 references, each an `eventId` with an optional field (`title` or `text`) and a character span of 1 to 200 characters, enforced by the schema and a DB check that refuses any other key; the quote is read from that event's sealed body at read time, so no quote text is stored in `link_log`, and a source or channel shred, or a message purge, erases it with the event) and, on human rows only, `decided_by`. `edges` is the current view, written in the same transaction. A change closes the current row by setting `until_seq` and inserts the new one, so a read at `asOfSeq = S` sees exactly the edges current at S. Envelope refs are written straight to `edges` as `verified` or `asserted` (origin `envelope`), so there is one read path and one set of labels.

`currentView` folds the log **independently of arrival order**. Human rows come first, the latest by seq winning. Then come machine rows, where for each `(key, linker_version)` the latest by seq wins, and a newer linker version supersedes an older one. A machine row never replaces a current human row, though it is still logged. Silence is not retraction: a linker run that doesn't mention a link leaves it alone, and only an explicit `retract` withdraws one (§6.5).

### 4.3 Human precedence blocks the pair

A person's rejection of A ↔ B blocks **every** machine relation between A and B, in both directions, for every relation and every linker version, until a person reverses it. Blocking one relation isn't enough: the linker re-proposed the same pair under a different relation, and work membership derived from another edge kept the rejected subject in place (§5.4). Membership is derived from the *effective* edges, after blocking, so a rejection splits the work item at once. A confirmation is equally sticky, and only a later human decision undoes either one. People are blocked the same way: rejecting an identity join blocks that actor–person pair for every proposer.

### 4.4 Work items

- **Identity.** `wrk_` plus a hash of the org and the first anchor subject: a ticket, or a PR when there is no ticket. A replay rebuilds the same ids, and a split gives each part back the id of its own first anchor. The linker's ids drifted when union order changed (§5.4), so ids come from the anchor and never from union-find roots.
- **Creation.** A component of subjects joined by `cluster` bridges becomes a work item once it contains a ticket or a PR. **Every** PR and ticket gets one, even when it is alone. A Slack thread with no anchor stays an ungrouped subject until a bridge attaches it.
- **Membership.** Members are subjects, not events, so every event on a member subject belongs to the work item without a new row. `part_of` is exclusive and comes from `cluster` bridges. `touches` is shared and comes from `shared` bridges. `via_key` names the edge that put the subject there.
- **The `auto` overlay.** Work items, their ids, `part_of` and `touches` membership and `avazal.work.*` events come only from bridges, never from `auto` links. An `auto` link adds an overlay row (`kind = 'auto'`, with its `via_key`) that attaches a subject to the work item on the other side, and an `auto` link between two anchored items records them as linked rather than merging them. A trigger that follows `auto` evaluates such linked items as one group: the union of both items' members and their overlay rows, which is what a merge would give it. Its fire is recorded on the work id a merge would keep (the older item, below), so a later confirmation and merge finds it through lineage. Reads show overlay members, and chains through them, marked as auto-accepted, with the score and an undo. Rejecting one removes its overlay row and nothing else, because nothing was merged or split.
- **What may not cluster.** A deploy's envelope refs to several PRs are `ships` (`contains` is its alias), never `cluster`. A message that names several keys, such as a standup, gets `mentions` to each and, where the scorer or judge is confident, shared `touches`, never a `cluster` link to all of them. The same holds for a message that names nothing but whose confident candidates span several work items (an ID-free standup or digest): it gets `touches` to each. The branch is exclusive: on such a message (`spread: many`) only the touches rules write, so no work-level, fallback or Choice rule can add a clustering link. A message clusters only when its confident candidates fall in exactly one work item (the link model's `spread: one`). Both merged unrelated work at `72cfee6`.
- **Lifecycle as events.** `avazal.work.opened|closed|reopened|merged|split|settled` are appended on `work:wrk_…` from the org's built-in `ledger` source. A merge keeps the older item (lower opened seq), marks the younger `merged` with `merged_into` set, emits `avazal.work.merged`, and moves the younger item's members across by closing and reopening their ranges. Reads that receive a merged id follow `merged_into`.
- **Close rule.** A work item closes when its ticket reaches a done state, or, with no ticket, when every `part_of` PR is merged or closed. It reopens when the ticket reopens or a trusted open PR attaches. A PR attaches after the close when the bridge that joins it to the ticket, or its own reopen, is later in seq than the ticket's done state; such an item closes again once that PR is merged or closed. PR and ticket state come only from their lifecycle events (opened, closed, merged, reopened, and the ticket tracker's state), never from reviews or comments. When the pending judgements on its members reach zero after a close, `avazal.work.settled` follows.

### 4.5 Triggers over links: dedupe and compensation

- **Order.** Each org's matcher consumes the tail in seq order from a durable cursor row. At seq S a predicate is a pure function of the snapshot at S. Predicates may compare `occurredAt` ("deploy after merge"), but evaluation never runs in `occurredAt` order, so a replay from any cursor produces the same transitions.
- **Dedupe.** A fire is unique on `(trigger, work_id, cause, op)`. The cause is the link key or event id whose arrival turned `holds` from false to true; event-only matchers use the event's subject as `work_id`. A replay finds the same cause and `on conflict do nothing` drops it. A link that flaps (retract, then re-assert) brings back the same key, so it never fires twice. A different deploy or link is a new cause and fires again, as "every time it ships" intends.
- **Restoration identity.** Every fire records its satisfying event, the event its predicate matched (the deploy; the cause itself when the cause is an event), and an append-only support history: every support it has held, each entry added by the support check (below), none overwritten. When a transition makes the predicate hold for satisfying event E, the matcher looks in the item's lineage for that trigger's fire on E. With none, it inserts a fire as usual. A `pending` or claimed, uncompensated fire is left as it is; that includes a claimed fire whose outcome is `not_sent`, whether it lost support or an explicit replay was refused, which sends again only through an explicit replay claim (§13), never on a restoration. `fenced` means only a fire that was never claimed, fenced by the matcher or refused at its first claim: it was never sent and has no compensation event, so it is re-armed to `pending` under its own id, with a new support entry, and sends exactly once. A `fenced` or `pending` fire on E with the incoming cause is handled first, re-armed or left as it is, and the compensated-history suppression that follows applies only when there is no such fire. If any fire on E was claimed and then compensated (outcome `sent` or `unknown`), the transition is a restoration, suppressed when its cause is the cause of, or a link key in the support history of, any such fire for that trigger and E in the lineage: `trigger_state` records `holds` true, and no fire is written. A cause outside all those histories is a new path and fires once under its own key. So a flap, a retracted link re-asserted and a demoted `auto` row later confirmed send nothing again after a compensation, in either arrival order (the link is the fire's cause, or in its history), while a new satisfying event, such as a deploy that arrived while the predicate was false, fires for itself. A trigger that should act on a restoration matches `avazal.trigger.compensated`.
- **Late links.** A late trusted link re-evaluates the work item it changes, at the link's own seq: 13.6 ms p95 †, firing once, with replay firing none (reproduced by Sol). An `inferred` link re-evaluates nothing, and an `auto` link re-evaluates only triggers that follow `auto` links.
- **The support check: one rule.** Fires are never undone, because their effects are external. A fire records its cause, the exact version of its cause event when the cause is an event, and its support: every link key and event version the match went through. The support check runs under the org watermark lock, in that trigger's view at the current seq, in two steps. First, the cause event's recorded version must still be current: if it was replaced, quarantined or erased, the check fails, whatever other paths exist. Second, if every recorded support key and version still holds, the check passes; otherwise the fire's work item is re-evaluated through its lineage, and if the predicate still holds for the cause through any remaining path, the check passes and that path is appended to the fire's support history as its current support, and if not, it fails. The matcher runs it when a fire loses support (a retraction, a rejection, an `auto` row turned back into a suggestion, a cause leaving visibility, or a split). The dispatch claim (§8) and the explicit replay of a `not_sent` fire (§13) run the same check rather than waiting for the matcher, so a retraction committed before the matcher reaches the fire is judged against the current view, not the stale record. A fire that fails before its claim is `fenced`. A fire that fails after its claim gets a `compensate` row if its dispatch outcome is `sent`, `unknown` or not yet recorded (a `not_sent` fire needs none), and the matcher appends `avazal.trigger.compensated { triggerId, fireSeq, cause }` on the work subject: 18.0 ms p95 †, one compensation per fire, replay none (Sol: 3 fires, 3 compensation rows, 0 further fires on replay or a same-key re-assert). The bench covers only the fire and `compensate` rows; the event and the durable cursor are designed, not yet built or tested. A trigger or the UI may match that event to act (for example "post a correction"). Nothing reverses an external effect automatically (§18.2).
- **One view per trigger.** A trigger evaluates over one view, fixed by its `followAuto` flag: the trusted view (bridges and `part_of` and `touches` membership, the default) or the trusted view plus the `auto` overlay. That view applies everywhere the trigger looks: predicate membership, the members it matches on, the run's context and reply targets (§11), and the support its fire records, which includes every overlay row the match went through. Losing an `auto` row fences a fire before the claim, or compensates it after, only when the support check above fails. Lifecycle events come from the trusted view only, so an `auto`-only join produces none.
- **Confirming an `auto` link.** Confirmation turns the row into a bridge, so it is a new trusted link in every view, and each trigger applies the ordinary transition rule at the confirmation seq. A trigger that ignored `auto` and whose predicate now turns true fires once, with the confirmed link as its cause, whether the deploy came before or after the link. A trigger that follows `auto` was already satisfied through the same row, so its predicate doesn't change and nothing fires: the `confirmed` row is appended to its fire's support history as its current support. Either way each trigger fires once per cause, whether its fire was caused by the link or by a later deploy that went through it. If an opted-in fire was claimed and then compensated because the `auto` row was rejected or turned into a suggestion, confirming that row later is a restoration (above) and sends nothing for that trigger, in either arrival order; if the fire was only `fenced`, it is re-armed and sends once.
- **Merges and splits keep fire identity.** `work_id` is a hash of the item's anchor (§4.4), so a fire belongs to an anchor. Before inserting a fire, the matcher searches the item's lineage (the item itself and every item merged into it through `merged_into`, read in the same seq transaction) for that trigger's fires with the same `(trigger, cause, op)` or the same satisfying event, and Restoration identity above decides the outcome; a fire with the same cause means nothing is recorded, so a merge never fires twice for one cause. The survivor's state is the OR of both items' `holds`. A split gives each part its own anchor's id back, and with it that id's earlier fires. A part whose anchor never fired for a cause may fire for it once, when its own `holds` turns true, and a fire whose part loses support follows the support check above.
- **Judge changes and outages.** At launch they never touch triggers: triggers never follow `inferred` links (§6.5), and Jev never writes `auto` (§5.3). After launch, once a Jev workflow is calibrated for auto-accept, a re-judgement can retract an `auto` row and so compensate fires of triggers that follow `auto`, exactly as a person's rejection does. An outage still retracts nothing (§6.5).

### 4.6 Worked example: missed feedback at close (not v1)

Take ticket BIL-42 and PR 6812, plus a Slack thread whose only mention of the PR is a video caption, "PR 6812 walkthrough". The PR's signed `fixes` ref joins it to the ticket. The caption can't be resolved deterministically, because it names no repo, so the thread becomes an `inferred` suggestion, never a member. Three asks follow in the thread, then the last commit, the merge and the ticket's Done. `avazal.work.closed` carries `asOfSeq`, its anchors, `lastCommitAt`, the suggestions with `eventsAfterLastCommit`, and `pendingJudgements`. A later close-time check can filter on that alone, read `work.get` at that seq, and draft a reply about unaddressed asks. This is why suggestions are persisted and readable at close. The check itself is **not** in v1. In the lab, the asks surfaced only after a simulated confirmation, Jev added nothing, and missed-ask questions were not separable by threshold (§6.4). The rows are traced in [data-model §12][dm].

## 5. The linking pipeline

```mermaid
flowchart LR
  T["Tail by seq<br/>(per org cursor)"] --> E["1 Explicit refs<br/>verified / asserted"]
  E --> D["2 Deterministic<br/>unique owner keys (sha, thread_ts);<br/>cues become features"]
  D -- "extracted<br/>or mention" --> L[("link_log → edges")]
  D -- "no owner link" --> B["3 Candidates<br/>conversation, history, lexical,<br/>embedding, people, time, graph"]
  B --> S["4 Scoring<br/>method priors + features"]
  S -- "≥ judgeBelow or<br/>&lt; abstainBelow" --> L
  S -- "ambiguous band" --> JQ["link_jobs row<br/>(debounced per root)"]
  JQ --> J["5 Jev judge<br/>(opt-in, metered)"]
  J -- "inferred + confidence" --> L
  L --> H["6 Abstain, auto-accept<br/>or human confirm / reject"]
  H --> L
```

### 5.1 Stages

1. **Explicit.** Writers' refs and signed provider refs go in at append as `asserted` or `verified`. They're not parsed again.
2. **Deterministic.** One engine applies the link model's patterns, join keys, cues and ordered rules to every event, whatever its source, and names no source, keyword or relation in code ([link model][link-model]). Trust is computed when the model loads, never set by hand: a structure rule writes trusted `extracted` links only through a unique join key whose claim fields the system of record sets (merge sha, deploy sha, Slack thread `ts`), scoped by data (`same` repo or channel, and `live` for "the PR open on that branch at commit time"). **Text cues are evidence, not rules that decide (decided, Charlie 2026-12-04: Jev steers).** A closing word, a Linear linking word, a ticket key in a title or branch, a URL or a bare number writes a context `mentions` (or `refs` between two PRs) and puts its target on the shortlist with the cue, its field and its provenance (producer, signed or not, and whether a person, an agent or the system of record wrote it) as features. The scorer and, once enabled, Jev decide whether a link is written and at what confidence, under the `cued` rules, which earn their own receipts. A key resolves only to a subject already seen in the org before the source was written, which removes the dangling branch-key links in #1240's confirm set. A PR URL that appears only in an agent-written payload field is a cue for `judge-run`; the run harness's own refs are `asserted` as every writer's are. A join on the branch name alone is non-unique, so it is a candidate only: branch joins were about 50% precise at `72cfee6`, and at `d31a54f` they are 75/79 with 3 wrong links still let through as trusted where a decoy PR reused the branch name.
3. **Candidates, semantics first.** Most events name nothing, so this is the main path ([research](linking-research.md)). Every event without an owner-recorded non-context link gets a shortlist from the link model's signal rows, only from the same org and, where the subject has one, the same repo: its conversation (the thread or burst it belongs to, and what those messages are already linked to), lexical and local-embedding retrieval over event and work-item cards, shared people through §9's joins, time since merges and deploys, graph neighbours (the PRs a deploy shipped), and the work its channel and author usually map to. The lists are fused by reciprocal rank, and at most 5 candidates reach scoring and the judge. The shortlist decides recall: in the lab, the identifier-free paraphrase never reached a candidate list, so no judge could recover it, and the linker suggested 1 of 40 paraphrased threads. Shortlist recall is reported per signal and per scenario before the judge is tuned.
4. **Scoring.** Cue priors and provenance, signal ranks, shared people, time gap, thread position and the conversation's existing links, at two levels: which work item the event is about, and which exact PR or ticket under which relation. In the lab, scoring was the only stage that improved an outcome (case A).
5. **Jev judge.** One generic question shape for every pair, whatever the roles, over a compact evidence card (§6.2). It runs only when the org has turned AI linking on, and only within budget (§6). Jobs are debounced per conversation, and the judge is confined to events whose candidates are open or closing work items. On a noisy stream about a quarter of events still reached the old band (251 calls per 1k on #1217's fixture); the share judged with one call per pair is estimated at 20–30% ([research](linking-research.md#cost-model)), not measured.
6. **Abstain, link or accept.** Every scored link carries its rule's calibrated confidence. Below the rule's `show` threshold nothing is written. Above it, an `inferred` link appears in reads with its confidence, evidence and rule, ranked first when confident, and a person confirms or rejects it (`links.decide`). Above the auto-accept bar of its scored rule (§5.3), once that rule carries a valid gate receipt, the link is written as `auto`.

**Default policy** (from the linker at `d31a54f`, to be recalibrated as in §5.3): abstain below 0.08; when the top score clears the judge bar and leads the runner-up by 0.6, write the suggestion without Jev; otherwise judge. Suggestions show at 0.5 and above, scored links above the §5.3 bars auto-accept, and batching is off (§6.6).

**Where the linker stands at `d31a54f`** (fake judge, test split of its hard set, whose dev and test splits share no phrasing): extracted bridges 974/976 precise, `mentions` 91.7%, inferred suggestions 98.5%; trusted work items 99.8% precise with 59.2% recall, or 87.8% counting suggestions. On #1217's 100k fixture with refs stripped it reaches 100% node precision but only 39.1% recall from text and payloads alone; recall reaches 100% (at 98.8% precision, the fixture's own 27 decoy nodes, none added) only when writers supply refs. It runs in memory over the whole org at about 95 µs and 16 KB of process memory per event (3.7 KB of it heap), so production runs incrementally from persisted state.

**Debounce.** Each dirty thread root, or event, upserts one `link_jobs` row per linker version, and `due_at` moves 2 minutes later each time. A thread with 40 replies is judged once per quiet period. A reply marks its root dirty. At `72cfee6`, a reply-only run produced no groups.

### 5.2 What the linker writes

One row per `(from, to, rel)` key in `link_log`, with the method (the rule's name), the prior or score, evidence and the linker version, which includes the link model's version, sealed and bounded. `rel` is canonical: aliases and inverses are resolved before the key is formed. Machine rows validate against the stored schema before they're written. Every row carries its org, and a job never reads or judges across orgs.

### 5.3 Calibration and evaluation

- **Labels.** The labelled corpus is written independently of the linker (asserted), as the lab's was. New labels come from human decisions on real traffic, split by time: the model, priors and thresholds are fitted on earlier weeks and evaluated on later ones. Labels use the link model's vocabulary: each corpus ships a label map from its relation names to the model's, committed before scoring, and a label outside the model fails the run. Scoring stays on exact directed `(from, rel, to)` edges, after canonicalisation.
- **Per-tier metrics.** Edge precision and recall for each tier and rule, node precision over trusted bridges, false bridges from the decoy suite (same number in another repo, recycled branch, multi-key messages, deploy manifests, hedges), work-item coverage (the share of PRs and tickets with a work item), shortlist recall, and the human rejection rate per linker version.
- **Calibration.** Confidence is calibrated per judge model id and per workflow (linking, identity, close-time asks), on held-out labels, with reliability bins and their counts reported. Scores are never compared across model versions or batch shapes. Until a workflow is calibrated, its output is review-only.
- **Hedge cues.** The keyword cues ("maybe", "might be") that the linker used to dampen scores were fitted to the fixtures. They're features to be learned from labels, not hand rules.
- **Gates** (§17). Proposed defaults for Charlie: trusted-bridge edge precision ≥ 98% on the labelled set, zero cross-org and zero cross-repo joins, zero false merges in the deploy and standup decoys, and a work item for 100% of PRs and tickets. A trusted structure rule that is a measured failure on a held-out split (≥ 200 links, lower 95% bound < 0.97) or lets a decoy through blocks that model version.
- **Auto-accept (decided, Charlie 2026-12-04).** A scored link above a fixed bar is accepted without a person and written as `auto` (§4.1). The bars live on the scored rules of the link model, by the behaviour of the relation each rule asks about; the relation Choice rule fixes one bar per choosable relation, and each chosen relation is its own gate unit with its own receipt. A scored rule writes `auto` only for a gate unit that carries a valid gate receipt, re-verified when the model loads (trust is computed, never a field set by hand): one that names that rule and, for a Choice rule, the chosen relation; its population hash, which covers the whole link model except its `version` and every rule's receipts (the rule's own `show`, bars and calibration, the rules ahead of it, the fallbacks it competes with and the rules whose `show` decides spread) and the candidate stage, so a receipt can't be reused once anything that decides which links it admits has changed; its producer (the scorer version or the judge model id) and an earlier model version, with ≥ 200 held-out links, a recomputed lower 95% bound ≥ 0.97 against the rule's bar, and an eval run id and result hash found in the invocation log ([link model][link-model]). A scored rule has exactly one producer, so the scorer and Jev are never gated together:

  | Behaviour of the rule's relation | Bar (raw scorer score) | Also required |
  |---|---|---|
  | `cluster` (merges work items) | 0.97 | Leads the runner-up by ≥ 0.6, and the event's confident candidates fall in exactly one work item (§4.4) |
  | `shared` (`ships`, `touches`) | 0.95 | Leads the runner-up by ≥ 0.6 |
  | `context` (`refs`, `mentions`) | Never | — |

  Whatever the score, these never auto-accept: branch-name joins (§5.1), batched scores, Jev-judged scores until their own gate unit carries a receipt, identity joins (§9), and a pair a person has rejected (§4.3).

  **What the bar means until calibration is fitted.** Not a probability. The scorer is uncalibrated, so 0.97 is a raw score near the top of its range. The 98.5% (202/205) measured for suggestions at the 0.5 bar on the synthetic test split says little about the scorer alone, because 196 of those 205 went through the fake judge. Above the bars there is almost no evidence. In Opus's rerun of the eval at `d31a54f`, only 4 score-only links reach 0.97, all `discusses`, and the committed threshold sweep has no suggestion at ≥ 0.95. The scorer never emits `ships`, so the `shared` bar applies to nothing today, and judge-only `touches` peaks at 0.815. The test split's score-only bridge links are 9 of 9 precise, a 95% interval of 0.70 to 1, so the fixture can't show what the 0.97 bar's precision is. Real Jev calibration isn't fitted. With paraphrase recall at 1 of 40, auto-accept will mostly catch links that share identifiers or phrasing. The bars are set high on purpose, so that few links auto-accept until real labels say otherwise.
  - **Gate, with minimum support.** The gate unit is the scored rule and its producer, split by chosen relation for the relation Choice rule (decided, Charlie 2026-12-04, replacing the relation class). The phase 4b eval reports auto-accepted precision per gate unit, with counts, on held-out labels. A rule auto-accepts only when the lower 95% bound of its precision is ≥ 0.97 over ≥ 200 held-out links above its bar (T3), so 1 of 1 can't pass. Until a rule has that support its links are written as `inferred` with their confidence. The synthetic set is far short of 200 for any rule (above), so auto-accept starts review-only, and each rule turns on as real held-out labels reach that support, recorded as its gate receipt in a new model version. A rule that has the support but misses has its bar raised until it passes, or set to never.
  - **Moving a bar.** Once real-traffic calibration exists, a bar may move to the lowest calibrated score whose lower 95% bound on precision is ≥ 0.97 over ≥ 200 held-out human decisions, per gate unit. At launch only scorer links can auto-accept, and Jev never writes `auto`. After launch, a Jev workflow auto-accepts only once its own calibration report clears the same bound; raw Jev scores never do (76.9% precise at 0.8, §6.4). Each change is a new link model version, so the linker re-derives and retracts `auto` rows that fall below the new bar.
  - **Stop.** A linker version stops writing `auto` (new links become suggestions) and the operator is alerted when people reject more than 2% of its last 100 decided `auto` links, or, because those decisions may never accumulate, when the operator's weekly review of 50 randomly sampled `auto` links per version finds more than one wrong. Its existing `auto` rows stay, labelled and undoable, and join the review queue. An org admin can turn "Auto-accept confident links" off; it is on by default. Turning it off stops new `auto` rows; existing ones stay until a person decides them, and the setting offers "Turn all into suggestions", which retracts them to `inferred` without blocking their pairs; fires that went through them follow the support check (§4.5).
  - **People still win.** Rejecting an `auto` link blocks the pair (§4.3), and a fire that went through it is fenced or compensated once if it fails the support check (§4.5). Confirming it upgrades it to `confirmed` under the same key, which makes it a bridge: membership, lifecycle events and every trigger's view now include it. Triggers that ignored `auto` fire once if their predicate now holds, and triggers that followed it fire nothing again (§4.5, "Confirming an `auto` link").

### 5.4 Audit blockers and their status

The two independent auditors (GPT-6.2 Sol and Claude Opus 5.5) found these at linker `72cfee6`. The status is the linker's report at `d31a54f`, verified by Sol and passed by Opus, each fix backed by a regression test or an `audit:linking` probe ([linking §"Audit findings"][linking]). At the previous head `d683049` Opus reproduced almost every claim and Sol found three rejection and org-scoping gaps; `d31a54f` fixes them with `rejection.test.ts`, and Sol verified all three (exact-form suite 16/16). Opus's audit of the final head passed. The fixes are proven on small probes and tests, not at scale. The lab's projection, pinned at `4a002ae`, was not rerun on these fixes.

| Blocker found at `72cfee6` | Plan rule | Status at `d31a54f` |
|---|---|---|
| Linker version labels of 41 characters failed the schema | §3 bounds, §5.2 | Fixed: fixed-length version, 0 of 4,508 rows undecodable |
| Cross-repo joins and cross-tenant judge batches | §5.1 stage 3, §5.2 | Fixed: batches never mix orgs, every row carries its org, branches are repo-scoped, and every `currentView`, rejection and refuted-key lookup is keyed by org, so a rejection in one org leaves identical endpoints in another alone |
| Human rejection didn't take precedence, and `currentView` depended on order | §4.2, §4.3 | Fixed: sticky in any arrival order |
| A rejection blocked one relation, not the pair | §4.3 | Fixed: any `rejected` row, `op: retract` included, blocks the pair for every relation and for membership; a `refs` rejection also blocks `discusses` |
| Derived work-item membership survived a rejection | §4.3 | Fixed: membership is derived from the effective view, and a pair a person rejected, `part_of` included, is never emitted again |
| `Clusters.find` didn't register roots, so 23% of PRs and tickets, PR 6812 among them, had no work item | §4.4 | Fixed: 231 of 993 anchors without a work item, now 0 |
| Deploy envelope refs merged unrelated work | §4.4 | Fixed: `ships` is shared; 0 deploys in work items at 100k |
| Standup messages with several keys merged work | §4.4 | Fixed: shared `touches`, 18/18 extracted and 15/15 inferred shared links correct |
| Hedge cues were fitted to the fixtures | §5.3 | Fixed on the test split: 15 of 15 hedged decoys were trusted, now 0 (4 suggested) |
| Branch joins were about 50% precise | §5.1 stage 2 | Open: 75/79 branch, 70/70 branch key, but 3 trusted leaks from reused branch names remain, so this plan makes branch-name joins suggestions |
| Work ids drifted, and `merged_into` was never emitted | §4.4 | Fixed: 12% of subjects changed id under paging, now 0 of 1,096; `merged_into` emitted |
| A Jev outage retracted most inferred links, then fired them again | §4.2, §6.5 | Fixed: 943 failed calls retracted and re-asserted nothing |
| Missed-ask questions weren't separable by threshold | §4.6, §5.3 | Open by design: not v1, and only ever over trusted or confirmed membership |
| Scores were uncalibrated | §5.3 | Open. The reported ECE drop from 0.107 to 0.019 is the fake judge over different pair sets, so it isn't evidence of calibration. Real Jev's raw ECE is 0.080 |
| Raw emails went into prompts | §6.6 | Fixed: identity prompts send booleans, never emails |
| The identity judge re-ran on every batch | §6.3 | Fixed: cached per actor, 429 paged calls → 124 |
| Concurrent calls overshot the budget | §6.3 | Fixed: atomic reservation per call. No circuit breaker yet (§6.5) |
| A partial judge answer could pick an unanswered candidate | §6.5 | Fixed: missing answers abstain |

## 6. Jev

### 6.1 Placement

Jev (TypeSafe's `jev-1.13.0` at `api.typesafe.ai/v1/systemone`) is called only by link-job workers in the ledger service, through one shared Jev client package. It is never inside the append transaction, and never on a read or trigger path. It doesn't import `@avazal/ai`, which keeps the ledger workspace-free. There is exactly one client: a small workspace-free Jev package, extracted from `packages/ai` in phase 5b.1, that `packages/ai` and `packages/ledger` both use, with no copy anywhere else (§18.2). #1221's thin copy in `packages/ledger` (`links/jev-judge.ts`) is spike-only, and #1220's proposal to keep it there instead of a shared package is not adopted. Its port is `LinkJudge`, so tests use a fake judge.

### 6.2 Questions it answers

Two kinds: link and identity (is this account that person). A link question has one shape for every pair, built from link model rows: independent Nouls (same subject, same people, close in time, reports a problem caused by or follows up on the candidate, names a shared object, continues a conversation already about it), a companion Noul ("does any listed relation hold?") and a Choice over the model's choosable relations with their descriptions, in shuffled order; while a role pair keeps a single-relation fallback rule, its one Noul is asked in the same call. Each scored rule reads the answers it needs, so the work-level link, the exact link and the relation Choice are separate rules with their own calibration and receipts, and a new relation needs no new prompt code ([link model][link-model]). The evidence card holds the event and its conversation, the candidate's work item, the cues with their provenance and the signal ranks, pseudonymised. A link answer is stored as `judgement` evidence with the model id. Each answer is a score in [0, 1]. Close-time "was this ask addressed" questions are out of v1.

### 6.3 Cost

**Measured per call.** [TypeSafe pricing](https://help.typesafe.ai/articles/5187202169-how-much-does-jev-cost) is $0.042 per million input tokens, with output free and no charge for failed requests. The linker's 250-call real-Jev sample averaged 723.5 input tokens ($0.0000304, against $0.0000249 for the lab's 592) for a single-source link call, 621 for an identity call, with p50 49 ms and p95 70 ms; none failed. The lab's 69 dispatches used 40,849 input and 1,780 output tokens, for $0.001715658, with zero unmetered attempts. Seven identity dispatches of exactly 469 tokens in its 100k replay may be repeats, worth about $0.0001.

**Per 1k raw events (I): about $0.004–0.008 on synthetic data ($0.0036–0.0076).** Both ends use provider pricing, input only with output free; charging output at the input rate is an upper variant about 4% higher. Neither is a bound, includes infrastructure, or applies the open-work-items lever in §5.1:

- **Low end, hot-org scenario mix: $0.00361 (100k-based) to $0.00411 (1M-based)**, extrapolated from the lab's measured dispatch rates on `4a002ae`, excluding the identity holdout.
- **High end, noisy stream: about $0.0076.** #1217's 100k fixture with refs stripped sends 251 judge calls per 1k events to Jev (at `d31a54f`). It is higher because it makes about 1.7× as many calls (251 against about 145 per 1k) at about 1.2× the cost per call.

Superseded: the "about 10× when every event is eligible" came from re-judging growing prefixes, which the request cache and debounce prevent; the $0.001–0.002 per 1k was never measured; and the data model's assumed $0.0105 (10% of events judged at 2,500 tokens each) is a pessimistic assumption, not a ceiling. #1220's `data-model.md` (§8) also estimates $0.0024 per 1k from the lab's 28-call sample; the linker and lab range above ($0.0036–0.0076) supersedes it, and #1220 defers the dollar model to the linking work.

**Per org-month (I),** over 30 days, about $5–11 at 50k events a day, or up to $11.92 with output at the input rate:

| Org volume | Low end ($0.0036–0.0041) | High end ($0.0076) | High end, output at input rate |
|---|---|---|---|
| 5,000 events a day | $0.54–0.62 | $1.14 | $1.19 |
| 50,000 events a day | $5.42–6.17 | $11.44 | $11.92 |
| 500,000 events a day | $54–62 | $114 | $119 |

These are synthetic estimates, not bounds. The linker's own stress row is $140 a month at 500k events a day, real traffic may differ, and one aborted run's spend is unknown.

Cost doesn't bind; disclosure and precision do (§6.4, §6.6). At 500k events a day the noisy stream is 1.5 calls a second, well inside four concurrent 70 ms calls.

**Spend.** Each call reserves its worst case (the prompt token cap times the price) on the org's `links` meter in `ledger.usage` atomically, and settles the actual cost after it. Orgs have no linking cap (§7.5). The only stop is the internal spend safeguard (§11): when a reservation would cross it, the job becomes `skipped: safeguard`, and deterministic links still land. An identity question is cached per `(org, actor, candidate set)` and asked again only when its evidence changes, not on every batch.

### 6.4 Accuracy by tier

| Tier | What the evidence shows | Kind | Source |
|---|---|---|---|
| `verified`, `asserted` | Trusted traversal: node precision 99.08% and recall 100% on fixture truth, where writers supply every ref (from text and payloads alone the linker reaches 39.1%, §5.1). The remaining errors were deliberately wrong assertions | M, synthetic | [spikes] |
| `extracted` | Bridges 974/976 (99.8%, CI 99.3–99.9) on the linker's test split; node precision 98.98% with mentions as context †. PR-number mentions were 70–80% wrong at `72cfee6`, so they are demoted. Branch-name joins still leaked 3 trusted links at `d31a54f` †, and the lab saw one wrong recycled-branch grouping edge per mode on `4a002ae`, so branch-name joins are demoted to suggestions | M, synthetic | [linking], [dm], [lab] |
| `inferred` from scoring | Suggestions 202/205 (98.5%, 196 of them routed through the fake judge), or 94.4% with the scorer fitted on dev. In the lab it found the caption link in case A, the only scenario gain. Paraphrase recall is 1 of 40, and the lab's paraphrase was never shortlisted | M, synthetic | [linking], [lab] |
| `inferred` from Jev, links | **No measured gain over the fake judge.** On the 160 hard sources that reach the judge, single-call Jev chose correctly 86.8% of the time (CI 77.8–92.4) against the fake judge's 94.4%, and its answers were 76.9% precise at a 0.8 bar and 88.5% at 0.9, so raw Jev scores must not auto-accept. In the lab the fake judge and Jev add zero checks over scoring at both scales. On missed-ask questions at ≥ 0.8, single and batched calls each found 2 of 3 positives with 0 of 13 false alerts, but missed different cases | M, synthetic | [linking], [lab], §6.6 |
| `inferred` from Jev, identity | **Unproven.** In the linker's sample Jev proposed 4 joins and 3 were right (CI 30–95%), with ECE 0.36. The lab's pairwise "8/10 against 4/10" compares the fake judge (8/10, mostly by abstaining at a flat 0.35) with Jev (4/10, scoring 8 of 10 pairs above 0.5, so over-matching decoys). Neither supports identity judging. It needs a larger labelled evaluation. Verified-email joins were 41/41 correct but cover only 38% of resolvable actors | M, not quality evidence | [linking], [lab] |

So Jev's value is a hypothesis to test on labelled real traffic, behind the opt-in. The design doesn't depend on it.

### 6.5 Availability

An outage means **unknown**, never "no". A job that can't reach Jev keeps its prior decision: existing `inferred` rows stay as they were, and nothing is retracted for lack of an answer. A partial answer abstains on the candidates it didn't score. Jobs retry with backoff up to 5 attempts, then become `skipped: judge_down`, and the sweeper retries them later. A global circuit breaker stops claiming for a minute after repeated 5xx responses or timeouts; the linker at `d31a54f` has backoff for timeouts and 429/529 but no breaker yet, so phase 5b adds it. Successful requests are cached by `(org, model, prompt hash, evidence hash)`, so a recovery replays only what changed, and the machine-row unique index makes a rerun a no-op. Deterministic linking, reads and triggers carry on without Jev, and each org has at most 5,000 pending jobs (the oldest become `skipped: backlog`). Reads show `pendingJudgements` and "linking…".

### 6.6 Privacy, disclosure and batching

- **What it sees.** The worker decrypts the concise event (title plus the first 1,500 tokens of text) and up to 5 candidate titles in the ledger service, sends them, and drops the plaintext. Actor emails and names are replaced with stable per-request pseudonyms before sending. Raw emails in prompts were an audit blocker. Only sealed quotes are stored.
- **TypeSafe's terms.** Their docs say inputs are not used for training. Standard retention is unspecified. Zero data retention is available on request, but our account setting is **unverified**.
- **Disclosure.** `docs/plans/trust.md` already notes that the Workspace's inbox sorting sends email content to typesafe.ai without disclosure, and ledger text would have the same problem. AI linking is therefore an org setting next to the Slack channel picker, "Use AI to link related work (sends excerpts to typesafe.ai)". It needs an admin, and stays off and unavailable until typesafe.ai is listed as a subprocessor and ZDR is confirmed on the account.
- **Spend so far.** Every test used synthetic data, within approved budgets under a total cap of $15. The linker's recorded spend is 270 calls, both files committed: the 250-call sample for $0.009728 and a 20-call probe for $0.000611, both input only. Sol reconciled both, and Opus independently confirmed 270 calls for $0.01034. One earlier run aborted without metering; its calls were capped, but its spend is unknown, so no total including it, and no hard worst-case bound, is claimed.
- **Batching policy.** One candidate pair per call (the generic judge shape, §6.2), at concurrency the worker controls, never batched across groups and never mixing orgs. Batching independent groups saved 24–28% of input tokens in both auditors' controlled tests (about 39% in one shared-state variant), but it shifted scores by a mean of 0.04 and up to 0.19, showed order effects, and flipped decisions at 0.5, 0.7 and 0.9. The linker's real-Jev sample of 4-source batches agrees: 26.7% saved, scores moved by 0.064 on average and up to 0.38, and 7, 28 and 20 of 209 answers flipped at 0.5, 0.7 and 0.9. Near a threshold, scores from a batch are not interchangeable with single-call scores. A batched shape may be used only for questions calibrated in that exact shape, and none are yet.

## 7. Store: Postgres

**Append-only tables in a `ledger` schema in the existing database, unpartitioned at first, with each event's body in one JSONB column. No ClickHouse for the MVP.** The ledger owns `ledger.*` and its own migration journal. Auth tables stay owned by the workspace's migrations (PR 9.1).

**The store is swappable.** `EventStore` and `LinkStore` (§13) are the only ports that read or write ledger tables, and a test fails on SQL anywhere else (the spike already enforces this for `EventStore`). We move search and timeline to ClickHouse or similar when the load test or production shows search p95 over 200 ms or more than 1% of searches truncated by the time box (§7.3), timeline p95 over twice its target, or retention vacuum can't keep up. Append, dedupe, links, membership and `work` stay on Postgres, because they need exact uniqueness, one seq and recursive joins.

### 7.1 Schema

```mermaid
erDiagram
  events ||--o{ edges : "from_ref (event or subject)"
  link_log ||--|| edges : "projects (humans first, by seq)"
  edges }o--o{ work_members : "via_key"
  work_items ||--o{ work_members : "work_id"
  work_items ||--o{ events : "lifecycle on work:wrk_…"
  identity_log ||--|| identities : "projects"
  identities }o--o{ events : "actor"
  work_items ||--o{ trigger_state : "(trigger, work_id)"
  trigger_state ||--o{ fires : "(trigger, work_id, cause, op)"
  link_jobs }o--|| usage : "reserve, settle (links meter)"
```

| Table | Key and indexes | Notes |
|---|---|---|
| `events` | `(org, logical_id, version_hash)` unique; `seq` from `ledger.seq`; B-trees `(org, actor, occurred_at)`, `(org, type text_pattern_ops, occurred_at)`, `(org, occurred_at, id)`; GIN on `search_terms` | One sealed `bytea` body (title, text, url, data) under the event's `ledger:<orgId>:<source>` or `ledger:<orgId>:<source>:<target>` scope; `search_terms` holds blind token hashes |
| `link_log` | PK `(org, seq)`, with no other unique index: the writer skips a row equal to the key's latest (invariant 2); `(org, key, seq desc)` | `key` is 16 bytes of sha256 over `(from, to, rel)`, shared with the linker |
| `edges` | PK `(org, key, seq)`; unique current `(org, key) where until_seq is null`; `(org, from_ref)` and `(org, to_ref)` where current | Replaces `refs`. `rel_class`, `tier`, `confidence`, `origin` (`envelope` or `log`) |
| `work_items` | PK `(org, id)` | `state` is `open`, `closed` or `merged`; also `anchor`, `merged_into`, `opened_at`, `last_at`, `seq` |
| `work_members` | PK `(org, subject, work_id, seq)`; unique current `part_of` per subject; `(org, work_id, subject)` | `kind` is `part_of`, `touches` or `auto` (the overlay, §4.4); `via_key`, `until_seq` |
| `identity_log`, `identities` | Log PK `(org, seq)`; projection PK `(org, actor, person_id, seq)` with seq ranges like `edges`; unique current `(org, actor, person_id)` and current applied `(org, actor)`; `btree_gist` exclusions so no two ranges of `(org, actor, person_id)`, and no two applied ranges of `(org, actor)`, overlap | A remap closes the old row at the seq the new one opens, so a pinned read sees exactly one applied person per actor |
| `link_jobs` | PK `(org, root, linker_version)`; `(due_at) where state = 'pending'` | States `pending`, `leased`, `done`, `skipped`, `failed`, with a reason |
| `usage` | `(org, day, meter)` | Meters `events`, `bytes`, `runs`, `fit` and `links`; `quantity`, `reserved_usd`, `spent_usd`, a nullable `cap` that is null for every org (§7.5), and a nullable `safeguard_usd` on the `fit` and `links` meters, an operator override of the global safeguard (§11) |
| `source_targets` | `(org, source, target)` | What a source records, such as a Slack channel: `state` (`recording`, `paused`, `removed`, `stopped`), backfill depth and batch, `generation`, who chose it and when, and an optional `maps_to` (repos or teams, data only) (§8, Slack) |
| `backfills` | `(org, batch_id)`, FK to `batches` | One reader's progress per backfill batch: `scope` (channel, repo or team), `generation`, `depth_days`, `window_from`, `window_until`, `state` (`running`, `done`, `stopped`, `failed`), a reader-owned `cursor`, `pages`, `items`, `reached_at`, `earliest`, `error`; one running batch per scope. Replaces `slack_backfills` ([backfill][backfill]) |
| `source_credentials` | `(org, source)` | A sealed reader credential: a GitHub App installation id or a Linear API key, with who granted it and when ([backfill][backfill]) |
| `erasures` | `(org, scope, key, generation)` | Durable tombstones for erased Slack messages (covering their edit keys), shredded channels and shredded sources, keyed by the target or install generation they erased so a channel chosen again can be shredded again, checked by every writer and reader, each with a `wipe_jobs` row (leased, `done_at`) that does the durable wipe (§8, the purge contract) |
| `trigger_state`, `trigger_cursors`, `fires` | `(org, trigger, work_id)`; `(org, trigger)`; fires unique `(trigger, work_id, cause, op)`, with `compensate` rows | Fires keep `cause_seq`, the cause event's version, the satisfying event, an append-only support history of the link keys and event versions they were matched on (§4.5), the claim, and the dispatch outcome (`sent`, `unknown` or `not_sent`) |
| `watermarks` | `(org)` | Locked by every seq writer |
| `version_log`, `current_versions` | Log PK `(org, seq)`; projection PK `(org, logical_id, seq)`, unique current `(org, logical_id) where until_seq is null` | The visible version of each logical id, as seq ranges like `edges` (§8) |
| `batches`, `version_backing` | `(org, id)`; `(org, event_id, delivery_id)` | A batch is one backfill or replay: `kind`, `mapping_version`, `supersedes`. Its state lives in seq'd `avazal.batch.*` events, not a mutable flag. Backing records every delivery that produced or deduped against a version; live deliveries have no batch |
| `delivery_events` | PK `(org, delivery_id, slot)` | The logical id each mapped output got, keyed by a structural slot, reused by replays (§8) |
| `wipe_jobs` | `(org, scope, key, generation)`, one per erasure (foreign key); `(created_at) where state = 'pending'` | Leased like every stage, with `done_at`; inserted in the erasure's transaction (§8, the purge contract) |
| Also | `sources` (with `enabled`, and the install `generation` and `granted_at` for uninstall ordering), `deliveries` (with `batch_id`, `generation` and a `held` state), `batches` (with `generation`), `match_queue`, `keys`, `dedupe` | As in §8 and §12 |

The full DDL sketch is in [`data-model-schema.sql`][dmsql] †. The projections can be rebuilt from `events.body`, `link_log` and `identity_log`, in about 11 s at 1M †.

### 7.2 Targets and measurements

Volume budget: about 100 events per person per day, at about 3.5 KB per event with indexes before WAL, backups and sealing (M at 1M: 3.19 GiB). That is about 1.2 TB a year at 100 ten-person orgs. Link evidence adds about 5% †. Events and bytes are metered per org per day, with no cap (§7.5). The p95 figures below are local, single-machine measurements with 128 MB shared buffers.

| Query or write | Target p95 | Measured p95 at 1M | Source |
|---|---|---|---|
| Person timeline, today, grouped by work item | < 20 ms | 9.9 ms (page 2: 9.7) †. A week: 62 ms | [dm] |
| Type or type prefix | < 20 ms | 2.4 ms | [spikes] |
| `work.get` / chain over `edges`, depth 6, 500 rows | < 50 ms | 4.1 / 5.9 ms †. A 551-node fan-out at cap 500: 18.4 ms | [dm], [spikes] |
| Search, worst of 5 term classes, 2 readers + 2 writers | < 200 ms | Two-step 14–35 ms across three runs at 1M; 35 ms worst at 10M, 33 ms loaded (§7.3) | [dm] |
| Append 100 events | — | 40.4 ms †; 55.8 ms with 2 writers, 64.7 ms with the linker writing too | [dm] |
| Link log append 100 | — | 11.1 ms † | [dm] |
| Late trusted link → trigger | — | 13.6 ms †, fires once, replay 0 | [dm] |
| Retracted cause → compensation row | — | 18.0 ms †, one per fire, replay 0 | [dm] |
| Chain reads with linker rows (100k, #1217's refs path) | < 50 ms | Deploy chain 3.86, around a PR 3.56, deploy trigger 4.29, fan-out 3.91 (cap 50) and 15.09 (cap 500), each within 0.4 ms of the run without linker rows. Sol's warm rerun: deploy chain 4.08 → 3.55, cap 500 16.17 → 13.96. Opus's rerun ran about 2× slower on its machine, with linker rows adding at most about 20%. No run loaded membership rows | [linking] |

Non-search reads were measured at 1M only; at 10M only search was measured, from committed files. Chain, timeline, work and trigger reads are bounded by work-item or person size rather than table size, so 10M should not change them, but those 10M figures are estimates. The chain-read check ran on #1217's refs read path, not on `edges`, and without the 24,328 membership rows.

**Throughput (M) †.** Every seq writer takes the org lock, so one hot org tops out at about 3.6k events/s on this box, whatever the writer count. Saturated with 100-event batches, a batched linker cut ingest from 3,620 to 2,825 events/s with 2 writers (−22%) and from 3,606 to 3,254 with 4 (−10%). That is ingest throughput while the linker falls behind, not sustained linked throughput: after 10 s the linker was 14,200 events behind with 2 writers and 24,800 with 4. A linker that commits once per event starves behind the ingest batches, so the linker writes one batch per catch-up, sized to its backlog. Under sustained saturation even the batched linker writes only 1.0–1.8k link rows/s against the 4.6k needed, so it lags (§18.1). The plan's volume budget sits orders of magnitude below saturation, so in practice the lag shows during bulk backfills (I). Many-org concurrency, checkpoint stalls and GIN maintenance under write load are not characterized.

### 7.3 Search and the 10M risk

Search uses an org-keyed HMAC per normalised token, with GIN array containment for exact all-word matching. There's no stemming, substring, typo tolerance or ranking, because plaintext indexes would break sealing. The blind index still leaks token frequencies and access patterns.

**The unbounded plan misses at 1M.** The common term "checkout timeout" read 29,695 bitmap candidates. Its p95 was 222 ms idle in the spike (PostgreSQL 18.3), 203 ms in Sol's rerun (PostgreSQL 16.15) and 177 ms in Opus's (±3 ms repeat noise), and 173 ms idle and 183.39 ms loaded in the data model's baseline, against 157.91 ms loaded in Sol's rerun of it and 185 ms in Opus's. The spread is hardware and configuration, and a difference in method is not ruled out. Only the spike's 222 ms and Sol's earlier 203 ms missed the 200 ms budget; the other runs came in at 158–185 ms, too close to it to rely on. At 10M the same query took 29.3 s loaded (29.282 s, verified by Sol), far over it.

**Decided shape: two-step.** First, one statement reads the newest 2,000 org rows by `(occurred_at, id)`, keeps the matches, and returns the oldest scanned row as a boundary. Only if fewer than a page (26) match, and the org has more than 2,000 rows, application code runs a second statement: the exact GIN match, filtered to rows older than the boundary, checked for visibility and sorted, limited to the rest of the page. Results are exactly newest-first. Across common, broad, low-frequency, rare and no-match terms, with 2 readers and 2 writers, the worst p95 at 1M was 31.57 ms loaded, on a medium (low-frequency) term, in the owner's run, 14.23 ms in Sol's independent rerun, and 35 ms idle and 34 ms loaded in Opus's, so the speedup reproduces at 14–35 ms against 158–185 ms exact, but the exact timing varies by run. At 10M the overall worst is 35 ms, idle on a rare term, and the loaded worst is about 33 ms on two terms: 33.047 ms on no-match (verified by Sol) and 33.038 ms on broad, from committed files only. The owner ran each size once. Every complete result returned the same ids as exact search, in all three runs; in Sol's rerun all 250 normal loaded samples returned the same top 25. That disproves the earlier projection of over 1 s at 10M. A one-statement version with the gate inside SQL was rejected: at 10M the planner ran the tail anyway (357 ms p95) and found 0 of 6 old rare terms. Opus measured two variants: newest-2,000 then the index at 4.3 / 19.5 ms, and int8 hashed terms at 90 ms.

**Remaining worst case.** A term common in old rows but absent from the newest 2,000 forces the tail. The tail runs with `SET LOCAL statement_timeout`. On timeout it returns the head hits, `older: "truncated"`, and a cursor bounded by `to`, and the caller narrows by date; a truncated result is always a prefix of the exact one. With a 120 ms box, the forced tail peaked at 155 ms at 1M but 206 ms at 10M on a broad term, because cancelling a multi-million-row GIN bitmap overruns the box by about 75 ms; all 10 of those runs truncated, as disclosed, and Sol verified the figure. In Sol's 1M rerun, forced common and broad queries truncated in 50 of 50 runs, while forced medium, rare and no-match queries truncated none, and Opus measured the forced case at 151–157 ms. So this case was observed at 150–206 ms; that is an observed range, not a bound.

**Decided (Charlie, 2026-12-04): an 80 ms box, and "search older".** The box is a `statement_timeout`, not a wall-clock guarantee: cancelling a large GIN bitmap overran a 120 ms box by about 75 ms, so a request is bounded by the box plus that overrun, which T2 measures. A truncated result offers "search older", which sends the cursor back. The cursor keeps the unscanned upper boundary, the oldest row already fully covered, and never moves past rows it didn't scan. The server runs the exact tail over rows older than that boundary inside one date window (30 days at first, halved after a timeout and doubled after a fast page), under a fresh 80 ms box. A window that times out returns no rows and leaves the boundary where it was, so the retry with a halved window loses nothing. If even a one-day window times out, that day falls back to the head step's bounded scan by `(org, occurred_at, id)`, 2,000 rows per request, each returning its matches and a new boundary. So every request either moves the boundary older or halves the window, the window never drops below one day, and below that each scan moves the boundary 2,000 rows older, or to the oldest row: "search older" always makes progress and reaches the oldest row. Results stay exactly newest-first, and every page is a prefix of what remains. How far the box overruns, and how many steps a common old term needs at 10M, are unmeasured; the phase 9 load test measures both (T2). `fastupdate` stays on, because turning it off left search p95 where it was and raised append p95 from 38 to 56 ms †. Rejected alternatives are listed in [data-model §2][dm].

**What decides ClickHouse.** If the phase 9 load test shows more than 1% of searches truncated, or a p95 over 200 ms, that is the trigger.

### 7.4 Live tail and snapshots

Every subscriber, including the linker, the work deriver and the trigger matcher, runs the same loop:

1. `LISTEN ledger_tail` and wait for the acknowledgement.
2. Catch up: `seq > cursor and seq <= watermark`, in seq order.
3. On any notification for the org, catch up again. The payload is only a wake.
4. Every 30 seconds, and on reconnect, catch up regardless.

Writers `pg_notify` inside the seq transaction. Replaying before `LISTEN`, as the previous plan said, lost the commit that landed in the gap until the drain. `LISTEN` first lost none, which Sol reproduced; both are single bench runs, and the Postgres test is still to be written (phase 3). Without the per-org commit-order lock, the owner's run with 4 concurrent writers lost 4 of 2,000 commits, but Sol's rerun lost none, so the lock closes a race rather than a deterministic failure.

**Snapshots.** A cursor carries `asOfSeq = S`. An event is visible at S when its version is current at S, read from the `current_versions` range (§8) rather than `seq <= S` alone. Edges and membership use `seq <= S and (until_seq is null or until_seq > S)`, and identities fold the log at S. Remapping a work item and an identity between pages left the pinned page 2 unchanged while the live view changed, which Sol reproduced. That is a spike probe; native identity remap paging is not built. Edge ranges follow the same pattern but weren't measured on their own. Cursors are signed and bound to the filter and principal; the spike's cursors were not.

### 7.5 Retention and partitions

**Decided (Charlie, 2026-12-04): no plan limits for now, and everything is kept.** No org has a cap on runs, spend, events or storage, and there is no retention window. Events and logs are deleted only by the deletion contract (§8), forgetting (§7.6) and erasure. Everything a plan could limit is metered per org per day in `ledger.usage`: events appended, bytes appended, runs, and spend on fit checks, Jev and runs. Phase 9 charts the meters. A limit later is a `cap` value plus one check, and a retention window later is a batched delete by `occurred_at`, so neither needs a schema change. What remains are service protections, the same for every org: the intake rate and source quotas (§8), run concurrency and cool-downs, and the internal spend safeguard (§11).

When partitioning comes, dedupe moves to an unpartitioned `ledger.dedupe` table written in the same transaction. Vacuum on the logs is unmeasured.

### 7.6 Forgetting

Each source's rows, including evidence quotes, are sealed under a `ledger:<orgId>:<sourceId>` key scope, so removing a source crypto-shreds its events, backups included. A source with targets seals each one under a child scope, `ledger:<orgId>:<sourceId>:<target>`, so one Slack channel can be shredded alone, and two orgs sharing a source id never share a key. Workspace key rotation keeps retired `ledger:` keys rather than destroying them, so the only way a ledger key is destroyed is erasure, after its tombstone commits. `KeyScope` (today `chat|mail|org`) gains `ledger:` in the core phase, and the ledger's KMS grant comes with its service in phase 9. Forgetting a person hard-deletes their `identity_log` and `identities` rows and wipes their sealed fields. Link rows hold no names.

## 8. Intake

**One generic intake: verify, store the delivery, map it to envelopes, append. No provider gets a connector. Text is not parsed into links at intake; the linker does that afterwards (§5).**

**Two doors.**

- `POST /v1/events.write` takes up to 100 envelopes with a `ledger:write` key or token. It appends synchronously and returns one result per event (`created`, `duplicate` or `rejected` with a reason). MCP `log` calls it, so `log` really returns the stored event.
- `POST /webhooks/in/<sourceId>` takes raw JSON. It verifies the signature over the raw bytes before parsing, stores the delivery and answers `202` with a `deliveryId`. Mapping runs as a job, and the delivery row shows its outcome.

**Sources.** A source (`src_…`) has a name, signing secrets, a scheme, an optional mapping and limits. Any `ledger:write` key may create one by naming it, as decided. Creation is limited atomically per org (50 sources, 10 a day per key), and run credentials cannot create sources.

**Launch sources: GitHub and Slack, as swappable adapters.** A source adapter is one interface, `SourceAdapter { verify, map }`, and each source row names its `kind`. A registry `Layer` built from `Config` picks the implementation per kind, so replacing an adapter is a new `Layer`, not an edit to intake. `generic` is Standard Webhooks plus a mapping. `github` uses GitHub's signature and the payload reader that moves out of the Workspace (§11). `slack` is the ledger's own Slack app (below), which can later be replaced under the same kind. Linear comes after launch as a preset, unless Charlie pulls a minimal `linear` kind (Linear's own HMAC scheme plus the preset as data) forward into phase 4 for backfill and the real-data eval (4.13, pending, §18.2).

**Backfill, for every source.** One generic runner pages each source's history through a per-kind `Reader` under that provider's budget, and stores each page as a delivery on a `batches` row, through the same fence and map job as live intake, with the source's own adapter and the same event keys. A batch reads the window `[until − depth, until)`, where `until` is when live capture of that scope began (a Slack channel's choice, or the first verified live delivery for a GitHub repo or Linear team), so backfill and live never overlap by design. It also writes each touched object's creation event at its provider creation time, so a subject is first seen when it was created whatever the depth. Wrappers rebuild each object as of its event, and no event carries its read time. Depth is one of none, 7, 30 or 90 days, with an estimate before confirming, progress, cancel, and quarantine and a batch-scoped replay as the rollback. Once a batch's deliveries are all mapped, it appends `avazal.batch.completed`, and the linker re-resolves keys once from the batch's earliest event (4b.2). The design, the GitHub and Linear readers, their object-to-key tables and the real-data eval are in [backfill.md][backfill].

**Signatures.** The default is [Standard Webhooks](https://www.standardwebhooks.com/). A `github` source uses GitHub's scheme instead. Each scheme is a pure function that compares in constant time and applies its own freshness rule: a five-minute timestamp window where the scheme signs one, and delivery-id dedupe for 7 days where it doesn't (GitHub). Rotation keeps two secrets valid for 24 hours.

**Mapping.** A mapping picks envelope fields from JSON paths. Presets are mappings, data not code. One delivery expands to at most 100 events, and each event gets the logical id `<source>:<event key>`. The event key names the provider's event, not the delivery or the object: for GitHub the §11 keys such as `pr:{repo}:{n}:merged:{sha}`, so backfills and API readers derive the same id as live webhooks, while the delivery GUID only dedupes redeliveries; for Slack `channel:ts` for the post and `channel:ts:edit:<edited.ts>` for each edit. A batch id is never part of it. An unmapped delivery lands as `<source>.received`. Changing a mapping re-normalises stored deliveries as `replayed` versions of the same logical ids, which supersede the old versions (below) and which triggers ignore unless the trigger opts in.

**Dedupe.** The same rule holds on every path, live, backfill, replay or direct write: the logical id is the adapter's or mapping's event key, else the caller's `idempotencyKey`, else a hash of type, subject, time and payload. Each output's id is stored in `delivery_events` under a slot the mapper derives from the payload's structure (an array item's own id, a named path), never its position. On replay, an output with an event key or `idempotencyKey` under the corrected mapping uses it; if that differs from its slot's stored id, the same swap moves only the replayed delivery's backing to the new id and closes the old id's version only if nothing else active backs it, so a corrected wrong key converges with the live id without hiding an independent live event on the old id. A keyless output reuses its slot's stored id, so a corrected type, subject or payload still supersedes it. An output that can't be paired with exactly one slot gets a new id and supersedes nothing. A version is `(logical id, hash of the normalised event)`, so resending it is a duplicate whatever its batch. On live intake the same logical id with different bytes is a `conflict`: it is recorded on the delivery and never appended. Only a replay appends a new version of an existing logical id.

**Versions, batches, quarantine and replay.** These are requirements the build must prove (phases 4, 4b and 6), not a measured design.

- **One visible version.** At most one version per logical id is current at any seq, live or batched, and none while its only versions are quarantined and not yet replayed. Every change to which version is current is a `version_log` row under the org watermark lock, so the tail sees it at its seq, and a read pinned at `asOfSeq = S` sees the versions current at S, unchanged by a later quarantine (§7.4).
- **Supersession is a swap.** A replay or reactivation names the version it expects to be current, or none, and in one transaction closes that range (if any) and opens its own, as a compare-and-swap, so the 0→1 case is the same operation as a replacement. A competing superseder whose expected version is no longer current fails and re-plans against the new current one, so two superseders never leave two visible versions.
- **Backing, not ownership.** Each version records every delivery that produced or deduped against it. A live delivery that duplicates a batch version backs it; one that conflicts with a version backed only by a batch is kept as `held`. Nothing live is lost to a bad backfill.
- **Batches.** Every backfill and replay is a `batches` row, and its deliveries carry the `batch_id`. Quarantine, reactivation and supersession are appended as `avazal.batch.*` events on `batch:<id>`. In the same transaction a version that no other active delivery backs leaves `current_versions`, and held live deliveries for those logical ids are re-normalised, so the live version comes back.
- **Replay is partial.** A replay re-normalises the quarantined batch's stored deliveries under the fixed mapping as a new batch. Paired ids swap to the new version, old ids no output pairs with stay quarantined and non-current, and unpaired outputs get new ids. Versions dedupe on their hash, so retrying the same replay, even with a fresh batch id, adds nothing. No id ends with two current versions, and nothing live is lost.
- **Derived state follows current versions.** Envelope edges carry the version they came from and close with it. Linker rows record the versions behind their evidence, and the linker retracts machine links whose evidence is no longer current and re-derives from the replacement. Human decisions rule on subject pairs, so they stay, but evidence quotes from closed versions are hidden. Work membership and state are recomputed from the effective edges at that seq, appending `avazal.work.*` as usual.
- **Triggers.** Causes are keyed by logical id, so a replayed version never re-fires a fired cause. Dispatch claims a fire in a transaction that takes the org watermark lock, which quarantine, supersession and link retraction also take, and runs the support check (§4.5): a fire whose cause version was replaced, or with no remaining path, is `fenced`, and one that still holds through another path is claimed with that path appended to its support history. The claim is the irrevocable authorisation, because an external send can't be fenced: a fire claimed before a supersession may still send. Its dispatch outcome is recorded as `sent`, `unknown` or `not_sent`; a claimed fire with no outcome yet, including one the sweeper resumes after a crash, counts as `unknown`. After the claim, a failed support check compensates as §4.5 says, so a replaced cause version always compensates a `sent` or `unknown` fire, and a lost link only when no path remains. Compensation is unique per fire, so a later outcome never adds a second.
- **Switches and erasure.** Each source has a generic per-org `enabled` switch that stops its intake at once, separate from the source's targets, such as its chosen Slack channels. Nothing above deletes data, so a quarantine is undone by reactivating the batch. Reactivation restores only logical ids with no current version: where a held live delivery was promoted in the meantime, the live version stays current. Crypto-shredding a source (§7.6) is erasure only, never a rollback, and stays behind its own admin approval gate.

**Limits.** 1 MB per delivery, 64 KB of `data`, JSON depth 32, 50 refs per event and 100 events per call. Each org gets 20 events a second with bursts to 500 (413 or 429 with `Retry-After`). That rate and the source quotas are service protections, the same for every org, not plan limits; there is no daily cap or storage quota (§7.5).

**Egress.** Refs never cause a fetch. Webhook actions go only to `https` URLs that resolve to public addresses, re-checked at connect time, with no redirects followed. They leave through the ledger service's own network path.

### Slack: the ledger's own Slack app

**Decided (Charlie, 2026-12-04): Slack is captured by a Slack app in which people choose the channels to record. Nothing is recorded by default, and recording is per channel.** This replaces the earlier design, in which the Workspace's Slack app wrote every eligible public channel behind one org switch. Once a channel is recorded, full message text is stored, as decided.

**A separate app, "Avazal Ledger", not the Workspace's Slack app.**

- **Boundary.** §14 forbids ledger code from importing Workspace packages, and the Workspace's Slack code is built on `@avazal/chat` (`packages/slack/package.json:70`). A writer inside the Workspace (the previous 4.6) made ledger intake depend on the Workspace server and its event fan-out, the coupling phase 11 removes for triggers. A ledger-owned app is one more `SourceAdapter` behind the ledger's own doors, and nothing in the Workspace changes.
- **Consent.** The Workspace app asks for 37 user scopes (`packages/slack/src/auth/scopes.ts:1-47`), including `users:write`, `dnd:write` and every DM scope, plus 17 bot scopes with Slack Connect management (`scopes.ts:56-74`). Recording three public channels shouldn't require granting all of that. The ledger app is bot-only, with six scopes.
- **Review.** Slack reviews scopes per app and asks for "the absolute minimum number of scopes" ([review guide][sl-review]). A narrow app is the one that can pass Marketplace review, which is also what lifts the history rate limit (below).
- **Cost.** An org that uses both products installs two apps and sees two bot users. Workspace installations made before 2025-05-29 keep Slack's old history limits, which the ledger app doesn't inherit; that matters only for backfilling those few workspaces, since a new install of either app gets the new limits.

**Scopes, bot token only.** `channels:read` (the channel list and the membership, rename and archive events), `channels:history` (`message.channels` and backfill), `channels:join` (joining on select, public channels only, [conversations.join][sl-join]), `chat:write` (the notice when recording starts or stops), and `users:read` with `users:read.email` (names and verified emails for identity, §9). Private channels are not in v1. They would add `groups:history` and `groups:read`, and a member would have to invite the bot, because a bot can't join a private channel.

**Install.** Sources → Add → Slack in the ledger sends the admin to `oauth/v2/authorize` with the bot scopes and a single-use `state` bound to the ledger org and admin; a mismatched `state` is refused as a forgery ([OAuth][sl-oauth]). The callback on `ledger.avazal.com` exchanges the code with `oauth.v2.access`, seals the bot token under the source's key scope, stores `team.id`, `enterprise.id`, `is_enterprise_install`, `bot_user_id` and the granted scopes, and creates the `slack` source. An install that starts in Slack lands on ledger sign-in and binds to an org the same way. One Slack workspace, or one Enterprise org, maps to one ledger org, and a second ledger org claiming it is refused. Token rotation stays off in v1. An install records nothing.

**Choosing channels.** The chosen channels are the source's targets (`source_targets`, §7.1), edited in two places over one API (`sources.slack.*`, §10):

- **The ledger web app,** Sources → Slack. This is the main surface, beside the org's other sources: every public channel from `conversations.list`, with search, member count, a toggle, the backfill depth and an estimate of how long it will take.
- **The app's Home tab in Slack** ([App Home][sl-home]). On `app_home_opened` the app publishes a view with `views.publish` that lists the recorded channels and their state, and a "Choose channels" button opens a modal with a `multi_conversations_select` ([menu][sl-multi]). The view is republished after every change, wherever it was made.

Who may choose is an org setting: admins only (the default) or any member. A Slack user acts as their linked ledger account (§9), and one with no link, or without the role, sees the list read-only. Every change appends `avazal.source.target_added` or `avazal.source.target_removed` on `source:<id>` with who and when, so what was recorded, and since when, is itself in the ledger.

**Join on select, not invite.** A bot gets message events only from conversations it belongs to: bot subscriptions are "perspectival to your bot user" ([Events API][sl-events]), and `conversations.history` with a bot token answers `not_in_channel` otherwise ([conversations.history][sl-history]). So selecting a public channel calls `conversations.join` and posts one notice in it: "Recording this channel to Avazal, turned on by @name". Deselecting stops recording at once and posts "Recording stopped". The bot stays in the channel until someone removes it, because leaving needs `channels:manage` ([conversations.leave][sl-leave]), which would also let it create and archive channels; the notice and App Home say how to remove it. **Inviting the bot records nothing.** Membership isn't consent, so events from a channel nobody chose are dropped at the door, before a delivery is stored. If the bot is removed from a chosen channel (`channel_left` ([event][sl-left]), or `not_in_channel` on any call), the channel shows "Removed in Slack" and is not rejoined automatically.

**Delivery.** The app has one Events API request URL, `https://ledger.avazal.com/webhooks/slack/events`, and one interactivity URL, `/webhooks/slack/interactions`. The door verifies Slack's `v0` signature over the raw bytes with the app's signing secret, in constant time, inside a five-minute window. It answers `url_verification`, routes by `api_app_id`, `enterprise_id` and `team_id` to the source, drops events from unchosen channels and from our own bot, applies the erasure fence and its bounded lock wait (the purge contract below), stores the delivery and answers `202` inside Slack's three seconds. Slack retries a failed request up to three times with `x-slack-retry-num` ([Events API][sl-events]), and `event_id` dedupes retries for 7 days. The `v0` scheme moves from `packages/slack/src/auth/signature.ts:13-33` into `packages/crypto`, which both apps may import (§14), so there is one copy.

**Mapping.** Logical ids keep the keys in Mapping above: `channel:ts` for a post and `channel:ts:edit:<edited.ts>` for an edit.

- **Posts** append `slack.message.posted` with the full text, author, channel and permalink. Files appear as names and links; their contents are never fetched (no `files:read`). Bot and integration posts are recorded like any other. Channel-state subtypes such as joins are not recorded, except those below.
- **Thread replies** carry `thread_ts`, and the adapter writes a `reply_to` edge to `channel:<thread_ts>` as `verified`, because it comes from a signed payload (§4.1). It is stored as context `replies_to`, so it places the reply in its conversation without joining the root's work item; the reply is judged on its own, with the root's links as candidates. The linker doesn't parse it again.
- **Edits.** `message_changed` ([event][sl-changed]) appends `slack.message.edited` under its edit key with the new text. The earlier text stays, as an append-only ledger requires. A `message_changed` with no new `edited.ts`, or whose text, blocks and files are unchanged (Slack also sends it for metadata such as a detected language), appends nothing.
- **Deletes.** `message_deleted` ([event][sl-deleted]), which carries only `deleted_ts`, and a thread parent replaced by a tombstone, write an erasure for `channel:ts` that covers every `channel:ts:edit:*` key, append `slack.message.deleted` on `channel:ts`, and purge the sealed text of the post and its edits, the message inside every stored raw delivery that carried it (a live event or a backfill page), its search tokens, and every evidence quote taken from it, under the purge contract below (invariant 1). Reads show "Deleted in Slack" with the author and time.
- **Rename and archive.** `channel_rename` appends `slack.channel.renamed`; events keep the channel id, and reads show the current name. `channel_archive` and `channel_unarchive` append `slack.channel.archived` and `slack.channel.unarchived`. The choice stays, and an unarchived channel resumes once the bot rejoins.
- **Channel deleted.** `channel_deleted` shreds the channel's key scope (§7.6): Slack deleted the messages, so the ledger does too.
- **Made private, or access lost: fail closed.** Any sign that the bot may no longer see a chosen channel pauses it at once and drops in-flight writes: a `channel_convert_to_private` message ([event][sl-private]; it needs `groups:history` and its example carries `channel_type: group`, so a public-only app may never receive it), a `channel_deleted` plus a `member_joined_channel` on a new id (older reports, [event][sl-joined]), an event whose `channel_type` isn't `channel`, or `channel_not_found`, `not_in_channel` or `missing_scope` on any call. A `conversations.info` check, at once and then daily, decides what follows. A channel that is still public and not shared keeps its data and shows "Removed in Slack" until someone re-adds the bot. Any other answer, including an error, `is_private` or no answer, counts as private, and the channel's scope is shredded, because its members may now expect privacy. Reading a private channel's info needs `groups:read`, which the app lacks, so after a conversion the check most likely returns `channel_not_found` or `missing_scope` rather than `is_private`, and those errors are treated as "made private". Real-Slack receipts for conversion and removal are a launch gate (S1, §17).
- **Shared (Slack Connect).** `channel_shared`, or `is_ext_shared_channel` on an event, pauses the channel, and new messages are dropped. This is a product choice, not a rule Slack's terms state: the terms don't name Slack Connect, but they rest an app's storage of API data on the installing organisation's authorization and forbid using one organisation's data to benefit another ([API terms][sl-terms]), and the other organisation in a shared channel never installed the app. What was recorded before stays. After `channel_unshared` an admin can resume it.

**Erasures are durable, and writes are fenced.** `ledger.erasures` (§7.1) holds one row per erased message (`channel:ts`, covering its edit keys), per shredded channel and per shredded source. The fence runs **before anything is persisted**, raw payloads included. Every writer takes the purge locks `for share` (item 1 below) and, in the same transaction, checks the erasures and the generation before it stores anything. That covers the door storing a live delivery or a Slack retry, the backfill storing a fetched page, the map job appending events, a replay re-normalising stored deliveries, and `events.write`. A delivery for an erased message, or from an older generation, is dropped as `erased` and never stored. A backfill page that mixes erased and live messages is stored with the erased ones removed.

**The purge contract.** Every erasure, of a message, a channel or a source, follows it, and every other section refers to it:

1. **One short transaction, one lock order.** The order is org watermark, then `sources` row, then `source_targets` row. A transaction that takes a seq, an append or a sequenced erasure alike, locks the org watermark first; everyone then locks the `sources` row, then the `source_targets` row if there is one, and nothing that holds a source or target lock takes the watermark afterwards. So an erasure or reinstall that waits on a source row waits holding the org watermark, and that org's seq writers stall until it commits. A writer takes both `for share`, or only the source row when the source has no targets. A message or channel erasure takes the source row `for share` and the target row `for update`; a source erasure takes the source row `for update`, which waits out every writer of that source, with or without targets. Under those locks the erasure writes its tombstone, raises the generation where it applies, and inserts a durable `wipe_jobs` row, then commits. Nothing else is done under the lock.
2. **Hidden at once.** From that commit, every reader honours the tombstone before returning anything: search, timelines, `work.get`, evidence quotes, the API, MCP, fit checks, agent-run context and Jev inputs. Text still waiting for its wipe is never visible, and a read pinned before the erasure is filtered the same way.
3. **Wiped durably.** The wipe job is leased and swept like every other stage (§13). It wipes the sealed text, the raw deliveries, search tokens and evidence quotes the tombstone covers (or destroys the scope's key, for a shred). It is idempotent, retried until it finishes, and records `done_at`, so a crash between the commit and the wipe only delays the wipe, and the sweeper finishes it.

Since the delete and every write serialise on those locks, either the write commits first and the wipe job then removes it, or the delete commits first and the write finds the tombstone, so no order leaves erased text readable, and once the job is done none is stored in a raw delivery, an event, a search token or an evidence quote. The door takes its `for share` locks with a 1 s `lock_timeout`; on timeout it stores nothing and answers `503`, inside Slack's three seconds, and Slack's retry finds the locks free. It doesn't park the delivery in a queue, because that would persist the raw payload before the fence. Each channel target also has a `generation` that rises when the channel is shredded, deselected or chosen again. A backfill batch and every queued delivery record the generation they started under, and a write from an older generation is dropped. A channel chosen again starts a new generation and a new key scope, so it never reopens shredded data.

**Enterprise Grid.** An org-wide install isn't added to any workspace until an org admin grants it from the admin dashboard ([organisation-ready apps][sl-org]). The source is keyed by `enterprise_id`, its channels carry their `team_id`, and the picker groups them by workspace. A channel shared between workspaces of the same Enterprise org is one channel id and is recorded once. Removing the app from one workspace sends no event a bot-only app receives (`app_uninstalled_team` needs `admin.apps:read`), so the ledger detects it from that workspace's calls: `invalid_auth`, `not_in_channel`, `channel_not_found` or `missing_scope` on its channels, or a failed daily check, pauses that workspace's channels under the fail-closed rule above.

**Uninstall and revocation.** `app_uninstalled`, or `tokens_revoked` for the bot token, ends event delivery at once ([Events API][sl-events]). The ledger disables the source, deletes the token and drops anything in flight; `invalid_auth`, `account_inactive` or `token_revoked` on any call does the same. Recorded data then stays for 30 days, so reinstalling into the same org undoes an accidental uninstall. The 30 days are a product choice, not a Slack rule, and stay subject to Slack's minimum-necessary clause ([API terms][sl-terms]) and to an admin deleting sooner. After that the source's key scope is shredded (§7.6). Slack doesn't promise the order of `tokens_revoked` and `app_uninstalled`, and either can arrive late, so each install has a generation: a notice disables the source only if its `event_time` is later than the grant of the current install, and a delayed notice can't disable a fresh reinstall.

**Backfill.** Choosing a channel offers a depth: none, 7 days (the default), 30 or 90. Each channel's backfill is a `batches` row (§8), run by the generic runner through the Slack reader ([backfill][backfill]) over `[chosen − depth, chosen)`, that reads newest first, top-level posts with `conversations.history`, then each thread with `conversations.replies`, following its cursor, so a thread longer than 15 replies takes several calls. Reply backfill with a bot token is confirmed on real Slack before launch (S1). Live events during it dedupe by logical id, and a crash resumes from the cursor on the row. Since 2025-05-29, both methods allow one request a minute and 15 messages a request for commercially distributed apps outside the Marketplace, for every new installation; internal customer-built apps keep the old limits ([change][sl-rate], [clarification][sl-rate-faq]). Limits apply per method, per workspace, and a `429` names its `Retry-After` ([rate limits][sl-limits]). So, until the app is listed, a workspace backfills at most 900 top-level posts an hour and one thread a minute, shared across its channels. Seven days of a channel with 300 posts and 40 threads a day is 140 history calls and 280 replies calls, which run side by side in about 5 hours. The picker shows this estimate from the install's tier before the admin confirms, and progress after. Live capture uses the Events API and isn't affected. A Marketplace listing restores Tier 3 (50+ requests a minute, pages of up to 999, [conversations.history][sl-history]), but it needs 10 or more active workspaces and up to 10 weeks of functional review ([review guide][sl-review]), so launch backfills run at the Tier 1 rate. A `SlackApi` client in the adapter keeps a per-install, per-method budget from `Config` (`tier1` until the listing) and honours `Retry-After`.

**Deletion and Slack's terms.** A message deleted in Slack is wiped (above). Deselecting a channel stops recording and keeps what was recorded, because everything is kept (§7.5); "Delete this channel's history" (admins, with a confirmation) shreds the channel's scope. A channel deleted or made private is shredded at once, an uninstall after 30 days, a source erasure at once, and a person as in §7.6. Slack's API terms ask third-party apps to limit retention of others' data "to the minimum necessary to … operate … your Application's functionality", and forbid training a large language model on it ([API terms][sl-terms]). The ledger stores only chosen channels, uses Slack text only for that org's own reads, fit checks, agent runs and, when AI linking is on, link jobs (§6.6), and never trains on it. The terms' ban on persistent copies and indexes applies to the Data Access and Real-time Search APIs, which the ledger doesn't use. They also forbid "bulk export [of] Slack message and file data" without an additional agreement. A backfill of up to 90 days copies a channel an admin chose into that same org's ledger, to run the app's own timeline, so this plan treats it as the app's use of the data, not an export. To stay on that side of the line, no ledger endpoint exports Slack-sourced text in bulk: API and MCP reads are paged under visibility and the intake rate, and any later export or snapshot leaves Slack bodies out. Keeping Slack text without a window (§7.5) is the part most exposed to the minimum-necessary clause; if Marketplace review objects, a Slack-only retention window is a batched delete by `occurred_at`, with no schema change.

**Commercial distribution needs Slack's authorization.** Slack's API terms forbid commercially distributing an app without a separate agreement with Slack or Salesforce. They count a paid app, a freemium app and "a free App that connects to a paid product or service"; for most apps the agreement is a Marketplace listing under the Marketplace Agreement, otherwise a partner agreement ([API terms][sl-terms], [recap][sl-recap]). This plan reads that conservatively, and the rule is: **until Slack authorizes commercial distribution, the Slack source is available only to Avazal's own workspaces and to orgs that pay Avazal nothing, for the ledger or the Workspace, and the ledger charges no org at all.** A per-org beta flag enforces it, and turning on any paid Avazal plan for an org with the Slack source is refused. That is also how the app reaches the 10 active workspaces a submission needs. Paid ledger plans, with or without Slack, wait for the Marketplace listing or a partner agreement (gate C1, §17).

**Where it lives.** `packages/ledger/src/sources/slack/*` holds the router, the mapping, the channel lifecycle, the backfill and the `SlackApi` client; `apps/ledger-api` serves the OAuth callback and the two doors; the manifests are in `apps/ledger-api/slack/`. The Workspace's Slack code is the reference for event shapes but isn't imported, because it maps into chat types rather than envelopes and depends on `@avazal/chat`: message subtypes (`packages/slack/src/mapping/events/message-events.ts:110-119`), channel events (`conversation-events.ts:194-226`), uninstall and revocation (`workspace-events.ts:134-135`) and the method tiers (`packages/slack/src/transport/tiers.ts:52`, `:63`, which mark both history methods Tier 3, true only for the Workspace's older installs). The ledger's tests use their own small Events API fake, because `packages/fakes` depends on `@avazal/slack` (`packages/fakes/package.json:22`).

## 9. Identity

**Events store the writer's actor key, and identity is a log of join assertions read at query time,** so a mapping added today also covers last month, and a cursor read folds the log as of its `asOfSeq`.

- **Verified, applied automatically.** A member's linked GitHub, Google or Slack account, or an exact match to a member's verified email. Provider keys are scoped where ids are not global: `slack:user:<teamId>:<userId>`.
- **Inferred, suggested only.** Email hints, display-name matches and Jev proposals appear in Settings → People with their evidence. They are never applied without an admin, because identity judging is unproven (§6.4).
- **Decided, sticky.** An admin's `confirmed` or `rejected` row wins over every machine row, whatever the order, until a later human decision. A rejection blocks that actor–person pair for every proposer (§4.3).
- **Never from display names alone.** Two people with one name stay apart unless a verified or confirmed join says otherwise.

`people.find` returns `match: "exact"` only for an applied mapping or the caller's own `me`. Anything else is `candidates`, and the agent asks. Normal reads cost 7.7 ms p95 through the projection, and as-of reads 7.6 ms through the log †.

## 10. Reads: the public contract

**Four read tools, one write tool and one trigger tool, each a `POST /v1/<resource>.<verb>` operation with a scope and a risk annotation.**

| Tool | Operation | Scope | Risk | Returns |
|---|---|---|---|---|
| `people` | `people.find` | `ledger:read` | read | Up to 5 people, `exact` or `candidates` |
| `timeline` | `timeline.get` | `ledger:read` | read | A person's work-item groups and ungrouped subjects, latest state each |
| `work` | `work.get` | `ledger:read` | read | One work item from an event id, subject or work id: members, overlay members (each marked `auto`, with its score and `via_key`), events in time order (500 at most), links with tier, suggestions, `pendingJudgements` |
| `search` | `events.search` | `ledger:read` | read | Matching events, newest first, every word must match, `older: "truncated"` when the time box hits |
| `log` | `events.write` | `ledger:write` | write | Per-event results and stored events |
| `triggers` | `triggers.list/create/update/delete` | `triggers:write` | write, delete | The trigger as saved |
| — | `people.list`, `people.suggestions` | `ledger:read` | read | People with linked actors and tier; pending joins with evidence |
| — | `people.decide`, `people.link`, `people.unlink`, `people.merge` | `people:link` | admin | The decision as a new assertion |
| — | `links.decide` | `links:decide` | write | Confirm or reject a suggestion or an `auto` link |
| — | `sources.*`, `deliveries.list` | `ledger:write` | write | Sources and recent deliveries |
| — | `sources.slack.install`, `sources.slack.channels.list`, `sources.slack.channels.set` | `ledger:write`, plus the org's channel-choosing role | write | Channels with their state, depth and backfill progress (§8, Slack) |
| — | `backfills.estimate`, `backfills.start`, `backfills.list`, `backfills.cancel`, `backfills.quarantine`, `backfills.reactivate`, `backfills.replay` | `ledger:write`, admins | write | Backfills with their window, state and progress, and a batch's replay or dry run ([backfill][backfill]) |
| — | `sources.github.connect`, `sources.credentials.set` | `ledger:write`, admins | write | Bind a GitHub App installation, or seal a Linear API key, for a source's reader ([backfill][backfill]) |

"What's Charlie working on today?" is `people`, then `timeline`. "Has that shipped?" is `work`. Tools return events and links with their tiers, never rankings of people. The tool previously planned as `chain` is renamed `work` before launch, while nothing depends on it.

**Shape.** RPC-style `POST` with JSON, as in the Workspace API today ([`public-api-model.md`](../design/public-api-model.md)). Lists return `{ items, nextCursor }`, 25 by default and 100 at most. Errors carry a `hint` that names the fix. Versioning waits for the first breaking change.

**Cursors.** A history cursor encodes `(last_at or occurred_at, id)` and an `asOfSeq` watermark from the first page, so a page set is one snapshot of event versions, links, membership and identity (§7.4). Timeline pages by `(last_at, group_id)`, so a work item never splits across pages: at 1M, 26 groups a page with no duplicates across pages †. The live log follows the tail loop in §7.4.

**Small answers.** Events are concise by default, and `format: "detailed"` adds links with tier and confidence and a trimmed body. Responses stop near 8k tokens with a hint to narrow, as [Anthropic's guide to agent tools](https://www.anthropic.com/engineering/writing-tools-for-agents) advises.

## 11. Triggers

**Decided: triggers match, check fit and fire. Their actions are "run an agent", built in from day one, and a signed webhook. They run on the trigger runtime that moves out of the Workspace (below).**

- **Match** filters on source, type or prefix, subject, person, links and `avazal.work.*` lifecycle events.
- **Work predicates** ("the deploy touches a work item with a P0 ticket and an agent-session PR") are evaluated per work item, over its `part_of` and `touches` members, in seq order (§4.5). They fire when a cause turns `holds` from false to true, recorded in `ledger.trigger_state (trigger, work_id)`, and fire again only for a new cause. "Tell the customer when their ticket ships" therefore fires once, with no long wait. Only bridges count, in the trigger's view (§4.5): never `inferred` links, and `auto` links only with `followAuto`. The spike's trusted deploy predicate (verified deploy → commit ← merged PR, asserted or verified PR → session, verified PR → ticket) found all 100 positives and excluded all 200 controls.
- **Origin filter.** By default, triggers ignore events written by any ledger agent run, backfills and `replayed` events, across all triggers, not only the one that started the run. A trigger can opt in to run output, with a causal depth cap of 2. Work lifecycle events are not filtered; each carries its causing event's `occurredAt`, so a lifecycle event caused by backfilled history falls before the trigger was enabled and admission (below) refuses it.
- **Fit.** A trigger with a prompt runs one `LanguageModel.generateObject` call with a Schema verdict. The event goes in a delimited block, as data. The fit check sees the concise event, never full text. Its cost is reserved on the org's `fit` meter first.
- **Fire** inserts `ledger.fires` in state `pending`, unique as in §4.5, then wakes the action job. Dispatch moves it to `claimed`, then records the outcome `sent`, `unknown` or `not_sent`; a fire that fails the support check at its claim (§4.5) becomes `fenced` (§8). The webhook action is a Standard Webhooks POST under the egress rule (§8). It sends `webhook-id = fire id`, so receivers can dedupe.

### The runtime moves out of the Workspace

Today's trigger runtime is `packages/ambient` (102 source files) plus the run watcher in `packages/agents`. Its generic parts move once (PR 2f) into `packages/triggers`, which is workspace-free, owned by the ledger, and imported by the Workspace until its triggers move. Nothing is copied.

| Moves to `packages/triggers` | From (`ambient/src` unless noted) | Change |
|---|---|---|
| Schedule slots, zones, catch-up, spread | `domain/triggers/schedule.ts:3-37`, `day-window.ts:14` | None, `effect` only |
| Backlog sweeper | `services/trigger-backlog.ts:25-54` over `ports/ambient-queue.ts:5` and `repositories/trigger-backlog.ts:39-49` | Real work: the queue port is typed to `AmbientJob`, and `domain/jobs.ts` imports chat and Slack schemas, so the port becomes generic over a job schema each app supplies. The store port gains a lease token, so fires are leased and fenced |
| Run lifecycle: claim with a lease, renew, stream frames from the stored cursor, append, release | `agents/src/services/run-watcher.ts:44-184`, `run-sessions.ts:8`, over `RunStore` (`agents/src/repositories/run-store-shape.ts:78-143`) | `RunStore`, `RunWake` and `RunReplies` become ports each app implements. Two Workspace imports are lifted into ports too: connection lookup (`Connections`) and session resolution (`mirrorClient`, `run-sessions.ts:3-5`). `runWhenDue` moves from `@avazal/db/wake` to `db-client` (2a) |
| Agent start | the `reserve` hook of `startForTodo` (`agents/src/services/run-control.ts:92-96`) | Persists the request id, sends it as the idempotency key, takes a concurrency slot and reserves spend through `reserve` |
| GitHub reader and matcher | `domain/triggers/github-event.ts:191`, `github-payloads.ts`, `github-match.ts:28`, and the `effect`-only schemas `github-event`, `github-when`, `selection` in `packages/schema/src/ambient/triggers` | `githubMatches` takes `GithubWhen`, not the Workspace `Trigger` (`github-match.ts:29`). The reader becomes the `github` source's mapper |

**Stays in the Workspace,** because it is bound to chat or Slack: message matching and Slack list items (`domain/triggers/match.ts:113`, `facts.ts:10-42`, `item-match.ts:80`), thread admission and key sharing (`admit.ts:64`), posting to threads and chat drafts (`routes.ts`, `services/dispatch/trigger-routes.ts:133`), billing limits and `startForTrigger` (`services/dispatch/trigger-runs.ts:115`), notices, labels, the assistant home, and the stores over the Workspace `trigger` table (`repositories/trigger-store.ts:83`).

**Rules that move with the runtime.** These hold in the Workspace today, and the ledger keeps them.

- **Schedules** ([`triggers-v2.md`](../plans/triggers-v2.md) "Scheduling"). The slot is the identity, so `triggerId:slotMillis` is the job's dedupe id and a re-send starts nothing new. Due rows are claimed with `for update skip locked` and a 2-minute lease, sent, then advanced with compare-and-set, so an edit made meanwhile wins. A slot more than 15 minutes late is skipped, so a restart never fires a burst. Fires spread over the minute by `hash(triggerId) % 60` seconds. Times come from the owner's zone, falling back to UTC. A local time that doesn't exist fires once, shifted forward, and one that happens twice fires once, at the first.
- **Overlap.** A scheduled fire is refused while the same trigger has an unfinished run younger than 6 hours, so a stuck run can't block it for ever.
- **Admission.** The trigger is read again at fire time. An event from before the trigger was enabled is refused, and so is a repository that has left the installation.
- **GitHub dedupe** ([`triggers-slack-github.md`](../plans/triggers-slack-github.md)). The delivery GUID makes a redelivery a no-op. Event keys such as `pr:{repo}:{n}:merged:{merge_commit_sha}` collapse two webhooks for one merge into one fire. Inline review comments are ignored, and checks use `check_suite`, so one push fires once. Events from our own GitHub App are dropped before matching. A later event on a PR with a running run is forwarded to that run instead of starting another.
- **Pause.** A broken key, running out of provider credits or the internal spend safeguard (below) pauses the trigger and tells the owner once per pause. A failed run doesn't pause it.

**Added on the ledger side:** work predicates keyed by cause, the compensation event and the origin filter, because work items and envelope origins exist only in the ledger. The ledger implements the ports over `ledger.fires`, `ledger.runs` and `ledger.usage`.

**Today's Workspace triggers become ledger triggers,** with Slack as their source and the agent action replying in Slack, one kind at a time after launch, each deleting its Workspace path (phase 11). The Workspace's Slack app then keeps only posting, interactivity and its ports. Ledger triggers read Slack through the ledger's own Slack app (§8), so a moved message trigger needs its channel chosen there. Running them through Workspace ports would keep the Workspace's Slack app as involved as today.

### The agent action

**Launch harness: Codex.** The capability gate requires secret injection, model choice, cancel, an event cursor and an idempotent start. Codex has all five in `packages/harnesses/src/codex/codex-agents.ts`: it passes `input.model` (line 78) and `input.secrets` (line 87), sends `input.requestId` as the `idempotency-key` header on create (line 187), reads events from a cursor (line 198) and cancels (line 221). Capy comes next. It sends `requestId` and the secrets on create, but its start ignores `input.model`, so it needs model choice first (PR 7.6). No harness can look a run up by request id, because every `find` takes a session id. Claude, Cursor, Devin and Hoplite are added as they pass the gate. The cloud harness clients move to `packages/harnesses` (§14).

- **Credential.** Each run gets an `avr_` credential in `ledger.keys`. It is bound to the org and the run, grants only `ledger:read`, `log` to the run's own subject and `reply` to preauthorized targets, and cannot create sources. It expires 5 minutes after the run's timeout and is revoked when the run settles. It reaches the harness only through secret injection.
- **Context.** The trigger's prompt comes first. Then come the event and its work item, in the trigger's view (§4.5), in the concise format, capped at 8k tokens, inside a delimited block marked as untrusted data. The agent can read more with its credential.
- **Reply.** `reply(to, text)` may target only the subjects in the fire's work item in the trigger's view, fixed at fire time. Access is checked again when sending. The ledger posts as the trigger's owner only where the owner's linked GitHub, Linear or Slack token proves that identity and scope. Otherwise it saves the reply as a draft on the run for the owner to send. Each reply carries `run id + target` as the provider's idempotency key where the provider accepts one. Where it doesn't, the ledger looks for its own marker on the target before retrying. Three replies per run at most.
- **Record.** `avazal.run.started`, `avazal.run.replied`, `avazal.run.drafted` and `avazal.run.finished` or `avazal.run.failed` on `avazal:run:<id>`, with a `from` ref to the triggering event. Runs sit in the work item they acted on, with harness, model, duration and cost when the harness reports it.
- **Metering and loop guards.** Before every model call or start, one transaction takes a concurrency slot (3 running runs per org), checks the 10-minute cool-down per trigger and subject, and meters the run on `ledger.usage`. There's no daily run cap or monthly spend cap (§7.5). A failed check records `skipped: concurrency` or `skipped: cooldown` on the fire.
- **Internal spend safeguard, not a plan limit.** Fit checks and Jev run on Avazal's keys, so a loop could spend without bound. A ceiling per org per day on those two meters is reserved against atomically: $10 by default from `Config` (about 30× the expected Jev spend at 50k events a day, §6.3), or the operator's per-org override in `usage.safeguard_usd` (§7.1). Crossing it pauses that meter for the org until the next day or until the operator lifts it, records `skipped: safeguard` on the job or fire, and pages the operator. Orgs don't see it as a limit, and nothing else stops. A switch per meter in `Config` stops it everywhere. Agent runs spend on the org's own model key, so the loop guards above cover them.
- **Start.** The request id is persisted on the run row before `start` and sent as the harness's idempotency key. After an ambiguous failure, the runner retries `start` with the same key, at most 3 times, and the provider returns the session it already made. The session id is stored as soon as it comes back, and from then on the run is only polled, never started again. The capability test proves the dedupe on staging: two starts with one key return one session. A harness that fails it is not selectable.
- **Watch.** The moved run watcher claims a run with a lease, renews it, streams harness frames from the cursor stored on the run row and appends them. If a worker dies, its lease expires, and another worker claims the run and resumes from the cursor. At 30 minutes from start, measured on `Clock`, the runner calls `cancel`.

## 12. Auth

**One account system, two issuers, and no shared OAuth state. Each product has its own OAuth tables, one resource and its own keys.**

- **Shared.** Users, sessions, organisations, members and linked accounts stay in today's tables. A new `@avazal/accounts` package builds the Better Auth core, and both servers use it. The workspace adds its connection plugins on top.
- **OAuth isolation (the B1 fix).** The ledger's Better Auth instance maps the OAuth provider's models to its own tables through the plugin's `schema` option: `ledger.oauth_client`, `ledger.oauth_access_token`, `ledger.oauth_refresh_token` and `ledger.oauth_consent`, and its `verification` model, which with no sign-in holds only its authorization codes, to `ledger.verification`. The ledger issuer has exactly one valid audience, `https://ledger.avazal.com/mcp`, and requires `resource`. The Workspace issuer keeps its audience list unchanged: `API_ORIGIN` plus every `API_ORIGIN_ALIASES` origin (default `https://api.work.avazal.com`), each with `/mcp`, and the HTTP loopback origin in the local stack (`mcp-audiences.test.ts`). Exchange, refresh, use and revocation read only their own issuer's tables, so a workspace client, code or token is unknown to the ledger.
- **Why.** Better Auth 1.6.33 doesn't persist the requested resource on opaque tokens, so alternatives mean patching it. Separate tables are configuration, proven in phase 0.
- **Legacy tokens.** The workspace keeps today's tables, so existing tokens stay workspace-only. It tags each opaque token with a resource digest under the token hash, so `/v1` and `/mcp` refuse a foreign audience (PR 1.1). Today nothing checks a token's audience: the provider mints every token for the one `/mcp` resource (`mcp-provider.ts` `validAudiences`), and `/v1` and `/mcp` both accept it through `OAuthGrants.verify` (`agent-authentication.ts`). The resource tag from PR 1.1 is the first check that keeps tokens to their own audience.
- **Same provider rules as the Workspace** ([`mcp-oauth.md`](../design/mcp-oauth.md)). Codes last 10 minutes and are single-use. Access tokens are opaque, last an hour, are stored as SHA-256 hashes and are checked on every call, so revoking one takes effect at once. Refresh tokens last 30 days and rotate, and reusing one revokes the family. Dynamic client registration is open and makes public clients only. PKCE is S256 and required. Redirect URIs match exactly, except that a loopback URI may change port. Consent is stored per client, person and organization. It starts at read-only within what the client asked for, and asking for more shows the screen again. Every call looks up the member, so someone who has left gets `401`. Clients revoke their own tokens at `/oauth2/revoke`, but Better Auth's client and consent management endpoints stay disabled. The ledger instance must disable them too, or its client and consent tables become writable. Agents only ever hold Avazal tokens, and provider tokens are never passed through. Client ID Metadata Documents wait for Better Auth 1.7, as a separate upgrade.
- **One site, one sign-in.** `www.avazal.com` serves the dashboard and the Workspace (§14), and the browser has one session: the Workspace's, issued at `https://www.avazal.com/api/auth`. The Workspace owns that session, and the ledger is a read-only consumer. Its Better Auth instance disables every sign-in, sign-up and magic-link endpoint, resolves the Workspace's session cookie against the shared `session` table (same `BETTER_AUTH_SECRET`, same cookie name), and never refreshes a session, writes the cookie cache or sets a cookie. The dashboard keeps the session alive the way `/w` does: it reads it from the Workspace's `/api/auth/get-session` on load and on window focus, which refreshes it once `updateAge` has passed. The dashboard and `/w` share one cookie, and signing out ends both.
- **How the dashboard reaches the ledger.** The browser never calls `ledger.avazal.com`. It calls `https://www.avazal.com/api/ledger/v1/<name>`, which `apps/web` proxies server-side to `https://ledger.avazal.com/v1/<name>` with the session cookie, as it proxies `/api/auth` and `/v1` to the Workspace server today. Unlike that proxy, which passes `Set-Cookie` through, every ledger proxy drops `Set-Cookie` from the response. The ledger API resolves the cookie to a session and an active organization and applies `visible(viewer)`. No CORS, no parent-domain cookie and no second sign-in.
- **Issuers.** Two issuers, two paths, one host:

| | Workspace (unchanged) | Ledger |
|---|---|---|
| Issuer | `https://www.avazal.com/api/auth` | `https://www.avazal.com/api/ledger/auth` (Better Auth `basePath` `/api/ledger/auth`, proxied by `apps/web` to the ledger API) |
| Metadata (RFC 8414) | `/.well-known/oauth-authorization-server/api/auth` | `/.well-known/oauth-authorization-server/api/ledger/auth`, proxied to the ledger API by path |
| Login and consent page | `/oauth` | `/oauth/ledger` |
| Resource and MCP | `https://api.avazal.com/mcp` | `https://ledger.avazal.com/mcp` |
| Protected-resource metadata | `https://api.avazal.com/.well-known/oauth-protected-resource`, which the live `/mcp` challenge advertises, plus `…/mcp` and every current alias under that prefix, all unchanged | `https://ledger.avazal.com/.well-known/oauth-protected-resource/mcp` |
| Token prefixes | `avz_` keys, today's OAuth prefixes | `avl_at_`, `avl_rt_`, `avl_` keys |

  Every value is read from config, never from the forwarded host. Since phase 9 one process serves both API hosts (§14), and it picks the ledger by the configured `ledger.avazal.com` hostname, never by a forwarded header; the ledger's Better Auth instance keeps its own `LEDGER_*` settings and its own pool as `ledger_runtime`, so nothing in this table changes. Only `apps/web` routes `/api/ledger/*` and the ledger's `.well-known` path to the ledger; every other `/api/*`, `/.well-known/*`, `/mcp` and `/v1/*` path still goes to the Workspace server.
- **Cookies.** Host-only on `www`, as Better Auth [advises](https://better-auth.com/docs/concepts/cookies) when a subdomain (Mintlify's `docs`) is less trusted. Only the Workspace issuer at `/api/auth` sets or refreshes the session cookie. The ledger reads it and never writes it, and `apps/web` strips `Set-Cookie` from every `/api/ledger/*` response as a second guard.
- **Keys.** Ledger API keys (`avl_`) and run credentials (`avr_`) live hashed in `ledger.keys`, not in Better Auth's `apikey` table. Workspace `avz_` keys are unchanged. Neither server accepts the other's keys.
- **Scopes.** `ledger:read`, `ledger:write`, `links:decide`, `triggers:write` and `people:link`. Run credentials hold narrower grants (§11).
- **Visibility.** Open within the org, through the one `visible(viewer)` seam (§2).

## 13. How Effect builds it

The `effect`, `code-standards` and `charlie` skills govern the code, as the standards table in §16 spells out.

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
	readonly timeline: (q: TimelineQuery) => Effect.Effect<Page<WorkGroup>, StoreError, Viewer>;
	readonly work: (ref: WorkRef) => Effect.Effect<WorkView, StoreError | NotFound, Viewer>;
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
const StoreLive = Layer.mergeAll(EventStoreLive, LinkStoreLive).pipe(Layer.provide(DatabaseLive));
export const LedgerLive = Layer.mergeAll(IntakeLive, LinkerLive, TriggersLive, AgentRunnerLive).pipe(
	Layer.provide(Layer.mergeAll(ModelLive, LinkJudgeLive, LinkPolicyLive)),
	Layer.provideMerge(StoreLive),
);
```

**Swap points.** Each replaceable part is one port, and one place picks its implementation. No other abstraction is added.

| Part | Port | Chosen in |
|---|---|---|
| Event store | `EventStore` | `StoreLive` in the API's layer graph |
| Link store | `LinkStore`: `link_log`, `edges`, `work_*`, `identity_*`, `link_jobs` | `StoreLive` |
| Link judge | `LinkJudge`: Jev, or the fake in tests | `LinkJudgeLive`, absent when AI linking is off |
| Link policy | `LinkPolicy`: thresholds and batch size; auto-accept bars live on the scored rules of the link model (§5.3) | `LinkPolicyLive` from `Config`, later per org |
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
  D["Door: verify raw bytes, erasure fence,<br/>insert delivery (pending)"] -- "wake" --> N["map job: claim delivery,<br/>append events + edges"]
  N -- "pg NOTIFY seq" --> LK["linker: tail, write links,<br/>upsert link_jobs"]
  LK -- "due_at" --> JW["judge worker: claim job,<br/>reserve, call, settle"]
  N & LK & JW -- "pg NOTIFY seq" --> M["matcher: tail by seq,<br/>insert fires (pending)"]
  M -- "wake" --> R["action job: claim fire,<br/>webhook or AgentRunner.start"]
  R -- "wake" --> P["run watcher: lease run,<br/>stream from cursor"]
  E["Erasure: tombstone, generation,<br/>insert wipe job (one transaction)"] -- "wake" --> W["wipe job: claim, wipe covered rows<br/>or destroy key, record done"]
  S["Sweeper: expired leases → wake"] -.-> N & JW & R & P & W
```

Each stage claims rows with `update … set lease_until = now() + interval where state = 'pending' and (lease_until is null or lease_until < now()) returning`. A claim is fenced by its lease token, so a stale worker's write is rejected. A fire is the exception to `pending`: once `claimed` it never returns to `pending` or re-runs the claim fence. The sweeper re-leases a `claimed` fire with no recorded outcome by rotating its lease token, keeping the original authorisation, and the new holder resumes the send. Retrying and `dead` are delivery states, separate from the recorded outcome: a fire that goes `dead` after an attempt that may have reached the receiver records `unknown`, and one whose attempts all failed before sending records `not_sent`. A judgement writes its `link_log` rows and marks its job `done` with `done_seq` in one transaction, so a crash never double-writes. Outgoing webhooks retry on `Schedule.exponential("1 second").pipe(Schedule.jittered, Schedule.intersect(Schedule.recurs(8)))`, then the fire is marked `dead`. The DLQ replay tool re-wakes dead rows with triggers off by default. A dead fire is replayed only as an explicit new claim: it runs the support check (§4.5) under the org lock, is refused if it fails, staying claimed with outcome `not_sent` and never `fenced` (§4.5, Restoration identity), or is claimed with that path appended to its support history if it passes through another path, and records a new outcome that drives compensation as in §8. Only `not_sent` fires can be replayed; `sent` and `unknown` fires are never resent.

**Tests.** Pure parts get unit tests, and store, claims, links and policy run against real Postgres. Crash tests kill the worker at every boundary and assert the sweeper finishes each row once. `TestClock` drives time, and the `fake` harness and fake judge replace Codex and Jev in hermetic tiers.

**Workflow and Cluster: not now.** `@effect/workflow` needs `@effect/cluster` and `@effect/sql`, and leased rows already recover single-step actions.

## 14. Separating the workspace from the ledger

**Decided: B, on one site** (Charlie, 2026-12-04). The ledger is a new server with its own tables, MCP and docs. Its web UI is not a separate app: `apps/web` is the one web app on `www.avazal.com`, with the ledger dashboard at `/` and the Workspace under `/w`. The Workspace keeps its name, code, API host and provider settings, so no provider console moves. Ledger URLs end up in customers' tools, so they must be final on day one.

B's cost: two Better Auth issuers on shared tables (phase 0), three app renames, five package extractions, and a route move inside `apps/web` (phase 1).

| Host | Serves |
|---|---|
| `www.avazal.com`, `avazal.com` | The one web app: website, ledger dashboard at `/`, Workspace at `/w`. The Workspace issuer at `/api/auth`, the ledger issuer at `/api/ledger/auth`, and the dashboard's same-origin `/api/ledger/v1` proxy (§12) |
| `demo.avazal.com` | The same `apps/web` build with `VITE_DEMO_SITE=true` (Vercel project `avazal-demo`): the ledger dashboard on the mock transport with no sign-in and a Demo notice linking to `www`. Every other route redirects to the same path on `www` |
| `api.avazal.com` | Workspace API, its narrow MCP, and `/webhooks/{slack,github,linear,google}/…`, unchanged. App Runner `avazal-server` |
| `ledger.avazal.com` | Ledger API `/v1/<resource>.<verb>`, the public MCP at `/mcp`, raw intake at `/webhooks/in/<sourceId>`, and the ledger Slack app's `/webhooks/slack/{events,interactions}` and OAuth callback. The same App Runner `avazal-server`, by `Host` |
| `docs.avazal.com` | Ledger docs (Mintlify) |

**Two MCPs.** The ledger MCP on `ledger.avazal.com` is the public one, with the six tools in §10. The Workspace MCP stays on `api.avazal.com` and stays narrow: Workspace operations only (messages, Todo, and its own triggers until they move), and no ledger tools. Its 17 tools and their 40 KB list budget are in [`mcp-tools.md`](../design/mcp-tools.md). Neither server lists the other's tools.

**One service for both APIs (Charlie, 2026-12-05).** One image, one deploy, one alarm set, one bill. `apps/server` composes the ledger's HTTP app from `@avazal/ledger-api/ledger-http` and serves it when the request's hostname is `LEDGER_API_ORIGIN`'s (default `ledger.avazal.com`); every other host gets the Workspace, so `api.avazal.com` and every path on it are unchanged. The ledger's intake, link-job and work-deriver workers run in the same process. Both hostnames are App Runner custom domains of `avazal-server`.

What stays separate inside the process:

- **Code.** H3 holds at package level: `packages/ledger` and `apps/ledger-api` import no workspace package (the transitive allowlist, Biome rules and the bundle check over `apps/ledger-api/src/ledger-http.ts`). Only `apps/server` composes both.
- **Settings.** The ledger reads its config through a provider that prefixes every key with `LEDGER_` (`LEDGER_DATABASE_URL`, `LEDGER_CURSOR_KEY`, `LEDGER_API_ORIGIN`, the ledger Slack and GitHub app keys), except the shared `DATA_KMS_KEY_ID`, `BETTER_AUTH_SECRET`, `BUILD_REVISION`, `NODE_ENV` and `AWS_*`. SSM `avazal/ledger/*` maps to `LEDGER_<name>`.
- **Database.** The ledger has its own pool as `ledger_runtime`, with the 9.1 grant contract. Workspace code uses its own pool and role.
- **Keys.** The ledger's KMS client assumes `avazal-ledger-keys`, which the data key's policy lets use only `ledger:*` scopes; the server's role may use only `chat:*`, `mail:*` and `org:*`. Neither client can open the other's rows.

What is lost: process isolation. A crash, OOM, event-loop stall or memory leak in either product takes down both hosts, they share CPU, memory and the admission gate, and a deploy restarts both. The process can read every secret either product holds, so a code-execution bug in one reaches the other's database role and key role. The DB and KMS boundaries above stop accidental cross-reads in code, not an attacker inside the process. The instance is 1 vCPU and 2 GB (the ledger service's old size), and one set of alarms covers both, plus a separate uptime check per host.

### Routes on `www`

| Path | Serves |
|---|---|
| `/` | Signed in: the dashboard's Events log. Signed out: the landing page. In the desktop app: `/w` |
| `/chains`, `/people`, `/triggers`, `/sources`, `/settings`, `/settings/{general,members,people,api-keys,data,profile}` | Dashboard, from 1.6. In 1.5, `/settings/{general,people,data}`, which have no Workspace page, are never redirected and return 404 until 1.6; the four paths that collide with Workspace pages still 308 to `/w/settings/*`. The desktop shows only the Workspace, so its deep links, sign-in returns and update resume keep rewriting those four to `/w/settings/*` after 1.6 |
| `/w`, `/w/{chat,inbox,agents,calendar,files,welcome}`, `/w/settings/*` (every Workspace settings page), `/w/accept-invite/<id>`, `/w/<workspace>/v/<id>` | Workspace, as before under the `/w` prefix. `/w` is the old `/` (mail) |
| `/chat`, `/inbox`, `/agents`, `/calendar`, `/files`, `/welcome`, `/accept-invite/…`, `/<workspace>/v/<id>`, `/settings/*` outside the dashboard's list, and `/` with mail search params | 308 to the same path under `/w`, query kept. The workspace segment is always a Slack workspace id (`chws_…`, from `viewablePath`), so it can't be `w` or a reserved root: `/<reserved root>/v/<id>` is deliberately never redirected, and `/w/v/<id>` 308s to `/w/w/v/<id>` as a guard. The desktop and in-app navigation apply the same rewrite, so old deep links and saved tabs land there too |
| `/` with `?error=…` | Unchanged: `SIGN_IN_RESULT_PATH` stays `/`, and the root route shows the sign-in error. Only mail search params redirect |
| `/api/*`, `/v1/*`, `/mcp`, `/.well-known/*`, `/oauth`, `/desktop/*`, `/o/<id>`, `/share/<token>`, `/dev/*`, and the marketing pages | Unchanged. Every OAuth, Slack, GitHub, Google and Linear callback and webhook URL stays as registered |
| `/api/ledger/auth/*`, `/.well-known/oauth-authorization-server/api/ledger/auth`, `/oauth/ledger` | New in 0.4: proxied to the ledger API, and the ledger's consent page as its own route (`oauth_.ledger.tsx`), so the flat `oauth.tsx` doesn't wrap it |
| `/api/ledger/v1/*` | New in 8.2: the dashboard's data proxy to `ledger.avazal.com/v1` |

From 1.6 the dashboard's settings paths are the only old Workspace paths that don't redirect. Four collide: the Workspace's settings index and its `members`, `profile` and `api-keys` pages, which move to `/w/settings/*`. The command menu's settings item, desktop saved tabs, `CONNECT_RESULT_PATH` and every Workspace link point at `/w/settings/*` from 1.5, so only old external links to those four open the dashboard's page of the same name. Links the servers send (invites, Slack messages, GitHub and Linear connect returns, notifications) are written with `/w` paths, so the redirect is only for links already out there.

### Boundary

| Today | After |
|---|---|
| `apps/server`, `apps/desktop`, `apps/cli` | `apps/workspace-server`, `workspace-desktop`, `workspace-cli`. `apps/web` keeps its name, because it serves both |
| `packages/auth` | `packages/workspace-auth` on top of new `packages/accounts` |
| `packages/db` client | new schema-neutral `packages/db-client`. `packages/db` keeps the workspace tables |
| `catalog.ts`, MCP handler | new `packages/agent-api` |
| `packages/agents/src/harness` | new `packages/harnesses` |
| Generic parts of `packages/ambient` and the run watcher | new `packages/triggers` (§11) |
| `apps/ledger-web` | folded into `apps/web/src/ledger` and its routes (phase 1) |
| (new) | `packages/ledger`, `apps/ledger-api` (spiked in #1217) |

Today `Database` is typed and built over the whole workspace schema registry, so the client must be extracted before any ledger code uses it. The ledger may depend on `config`, `crypto`, `jobs`, `testing`, `ui`, `db-client`, `search`, `accounts`, `agent-api`, `harnesses`, `triggers` and `jev` (the shared Jev client, from phase 5b.1), and each of those must itself depend on none of the workspace packages. Three checks enforce this:

1. **A transitive dependency test** in `scripts/` (run by `bun run test`) walks every ledger package's `package.json` dependencies recursively and fails on anything outside the allowlist.
2. **Biome `noRestrictedImports`** for `apps/ledger-*/**`, `packages/ledger/**` and `apps/web/src/ledger/**`, listing every workspace package with `/**` subpath patterns, plus relative and `@/` imports that leave the ledger trees. The dashboard's only ways into the rest of `apps/web` are its route files, which compose the shared session, theme and shell.
3. **A bundle check** reads the ledger API build's metafile and fails if any workspace package path is in it.

The UI shares frames, not controllers: `packages/ui` gets presentational rail, panel, settings and composer-field frames, and routing, queries, forms and mutations stay with each product.

The route move is phase 1, the ledger's host on the one service is phase 9, and launch is phase 10.

## 15. The web app: status and the API swap

**Built.** The dashboard was built as [`apps/ledger-web`][web] (#1218, #1239) and is folded into `apps/web` in phase 1. It covers every Paper board in "Avazal · Ledger": the shell and sidebar; the Events log (filters, event detail, a virtualised list of a few thousand events); the Chains list and chain view; the People list and person (linking accounts); Triggers, trigger detail (run history, Run now, retry) and the new-trigger composer; Sources (list, grid, Add source, webhook source); and the Settings boards (General, Members, People mapping, API keys, Create key, Data, Profile). It uses TanStack Router, Query, Form and Virtual. 19 of 19 boards matched Paper within a 0.002% pixel gate. Folded into `apps/web` on the shared `PanelFrame`, whose border and radius differ from the boards by 1px, the 20 ported boards differ from Paper by 2.5–6.7% and are gated at 8%. #1239's mock sign-in, workspace chooser, passkey and invite screens are not folded in: the dashboard uses the Workspace sign-in (§12).

**How it talks to the API.** Every route calls a typed `(name, input)` transport. Operations are typed in `src/ledger/api/contract/*`, and the mock lives in `src/ledger/api/mock/*` as a lazy chunk. Setting `VITE_LEDGER_API_URL` switches to the HTTP transport, which POSTs to `/api/ledger/v1/<name>` on the same origin.

**What the swap needs** (phase 8):

1. **Contract alignment.** The app's contract follows the previous plan: `chains.get` and `chains.list`, refs with `basis`, `identities.list` and `identities.dismiss`. It moves to this plan's contract: `work.get`, timeline groups, links with `tier` and `confidence`, suggestions with confirm and reject (`links.decide`), `people.list`, `people.suggestions`, `people.decide`, `pendingJudgements`, and search's `older: "truncated"`. The best fix is for the app to import the `@avazal/ledger` schemas directly, so the two can't drift again, and then delete its hand-written contract types.
2. **Missing server operations.** The app also calls operations the API spike doesn't have: `members.*`, `invites.*`, `keys.*`, `apps.list`, `deliveries.list`, `sources.*`, workspace settings and usage. They're built in phases 4, 5 and 7 as listed there, or dropped from the app.
3. **Auth.** `apps/web` proxies `/api/ledger/*` to the ledger API with the Workspace session cookie (§12). Signed-out visitors to dashboard routes get the Workspace sign-in.
4. **Live data.** The Events log moves from mock paging to the tail loop in §7.4 (snapshot paging plus live updates after `seq`), and the chain view becomes the work view with suggestion rows.
5. **New UI.** A suggestion row (evidence quote, band, confirm, reject), an auto-accepted link with undo, a "linking…" state, the Slack channel picker, the AI linking and auto-accept switches, and the truncated-search notice with "search older". They're drawn in Paper first, as AGENTS.md requires.
6. **Proof.** The mock stays as the hermetic fixture. The Paper-parity suite runs against both transports, and a staging e2e covers sign-in, a live event, and a confirm that moves a subject into a work item.

**Where the contract stands after 8.1.** `src/ledger/api/contract/server-schemas.ts` names the `@avazal/ledger` schema of every operation the ledger API serves, and a test fails when that list and `LedgerApi` differ in an operation, a payload or a result. The app has two typed transports. `ledger(name, input)` carries the operations a board reads in the server's own shape; today that is `members.list`, and it is the only transport that reaches the HTTP API when `VITE_LEDGER_API_URL` is set. `sample(name, input)` carries `contract/pending-operations.ts`: the operations the boards draw that the server doesn't serve in that shape yet. It is always answered by the mock. A board moves from `sample` to `ledger` in 8.3–8.6 once its gap below is closed. The contract test compares the encoded side of every payload and result with `LedgerApi`, so a wire-only change fails it, and it compares their JSON Schemas, so a changed length, range, pattern or item limit fails it too. A custom filter that carries no JSON Schema annotation is not seen by either comparison. It also bundles `server-schemas.ts` for the browser and reads every import the bundle resolves, so a schema export that pulls in a Node builtin, `@effect/platform`, drizzle, `pg` or a source adapter fails, including the ones Bun would polyfill.

**8.3 prerequisite: the log search box drops typed characters.** It has to be fixed before the log reads over HTTP, because real latency makes it visible to users. The box in `features/log/log-toolbar.tsx` takes its value from the URL, so a keystroke that arrives before the last URL update has landed is lost. It shows as soon as the query behind the board is slow, which includes real HTTP, and it is on `main` as well as in 8.1: the flows e2e that types `1184` was left holding `14` in 3 of 5 full runs at `373e53a8`. 8.1 does not change the box; it stops importing the mock transport again on every sample call, which removed the delay the test was hitting. 8.3 gives the box its own state when it moves the log onto the server.

**The Sample data badge follows each board's transport.** A board that reads only through `ledger` marks its title `live` (`<Panel.Title live>`), and only those boards drop the badge when `VITE_LEDGER_API_URL` is set. Every other board keeps it, because it still draws mock data. Today Members, General and Profile are `live`, and the shell's viewer comes from `settings.get` and `members.list`. Their Workspace parts (invites, roles, workspace name and join-by-domain, profile name and sessions) go through an account port that the settings routes provide: the Workspace Better Auth calls with the API, the mock otherwise. Passkeys are hidden with the API, because the Workspace server has none. In mock mode the boards are unchanged.

**Proxy rules for `/api/ledger/v1/*`.** A request the ledger API would read as a session (a cookie and no well-formed bearer token, by the same `bearerToken` helper the API uses) is refused with 403 when its `Origin` is not one of `AUTH_TRUSTED_ORIGINS` (default `https://www.avazal.com`), compared as a whole origin, or when `Sec-Fetch-Site` is `cross-site` or `same-site`. A bearer token counts only when the header is `Bearer`, spaces or tabs, and one run of visible ASCII; any other byte, such as a non-breaking space, makes the request a session request at the proxy and at the API alike. `AUTH_TRUSTED_ORIGINS` is a comma-separated list of exact origins as a browser sends them: lower-case scheme and host, a port only when it is not the default, no trailing slash, no path and no wildcard. An entry in any other form never matches, and a literal `null` entry is ignored. When the variable is unset the proxy trusts the site origin only, so a local or preview origin is refused until it is listed; the web app and the ledger API have to be given the same list. Bodies are cut off at 1 MiB while they are read. Neither rule applies to the issuer proxy at `/api/ledger/auth/*` or to the Workspace `/api` proxy: the OAuth, MCP and desktop flows through them were not shown to pass with the rules on.

**Server-contract gaps.** Each row is server work a board needs before it can cut over. None of it is built in phase 8.1.

| Gap in the ledger API | Boards it blocks | Cut-over PR |
|---|---|---|
| No work list. `timeline.get` is per person and `work.get` is per item | Chains list | 8.4 |
| `WorkView` has no title, key or board state (to do, in review, deploy failed, shipped), only open, closed and merged | Chains list, chain view | 8.4 |
| `events.search` needs a query of at least one character and has no time-range, person or source-kind filter, and no operation reads the log or its tail (§7.4) | Events log | 8.3 |
| `people.list` and `people.suggestions` return person ids and actor keys with no name, email, image or handle, and there is no `people.get` | People list, Person, Settings → People mapping | 8.4 |
| `usage.get` reports per meter; the board draws events per source | Settings → Data | 8.5 |
| Keys and connected apps carry OAuth scopes; the boards draw an area by level access grid, and apps also draw a kind and `lastUsedAt` | Settings → API keys, Create key | 8.5 |
| `settings.get` has no join-by-domain fields, and there is no workspace update, member invite, member role update or invite list (8.5 reads and writes these through the Workspace account port instead) | Settings → General, Members | 8.5 |
| `SourceView` has no last event, `webhook` is always present, and the kinds and catalog cover Slack, GitHub and webhook only; `deliveries.list` is paged and adds `state`, `reason` and `eventIds` | Sources list and grid, Add source, webhook source | 8.6 |
| `triggers.*` and `runs.*` are not on the ledger API (phase 6) | Triggers, trigger detail, new trigger | after phase 6 |
| `auth.*` (sessions, passkeys, profile name) and `session.get` are Better Auth and Workspace calls, not ledger operations (8.5 reads and writes them through the Workspace account port; passkeys are hidden) | Settings → Profile, the shell's viewer | 8.5 |

## 16. Implementation plan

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

**What the spikes already give each phase.** The spike code in #1217, the linker branch and #1220 is evidence, not code to merge. Each phase rebuilds from it under the standards above and cites it in the PR: #1217 for phases 3 and 5, the linker for phase 4b, and #1220's DDL and benches for phases 3, 4b and 6.

### Phase list

**One site first; the ledger is built beside it.** Phase 1 moves the Workspace under `/w` on `www` and folds the dashboard into `apps/web` at `/`, with no DNS or provider console change. Phase 0 runs beside it. Phase 3 (ledger core) starts once 2a (`db-client`) merges, in parallel with phase 1 (Charlie, 2026-12-04); ledger code lands only in the `ledger` schema, and nothing ledger deploys to production before phase 9.

| # | Phase | Depends on | Can run beside |
|---|---|---|---|
| 0 | Two-issuer OAuth spike and runnable rehearsal | — | 1, 2a |
| 1 | One site: Workspace under `/w`, dashboard at `/` in `apps/web` | — | 0, 2, and 3 to 8 |
| 2 | Extractions (including the trigger runtime), renames and boundary | 0 (2a) | 1 |
| 3 | Ledger core: one seq, events, edges and link log, work tables, identity log, store ports, policy | 2a (`db-client`) | 1 |
| 4 | Intake and the GitHub and Slack sources | 3 | 4b, 5 |
| 4b | Deterministic linker, work deriver and linking eval | 3 (4b.6 also needs 4.10 and 4.12) | 4, 5 |
| 5 | Reads, API, MCP, CLI and docs | 3 | 4, 4b |
| 5b | AI linking with Jev, behind the org setting | 4b, 5, privacy gate | 6 to 8 |
| 6 | Triggers on `packages/triggers`: match, work predicates by cause, fit, webhook action | 4, 4b, 2f | 5b, 8 |
| 7 | Agent action on Codex, on the moved run lifecycle | 6, 2c, 2f | 8 |
| 8 | Ledger dashboard: swap the mock for the API | 1, 5, 2d (8.6's backfill controls also need 4.11 to 4.13) | 5b, 6, 7 |
| 9 | Ledger deploy, observability and load test | 3 | 4 to 8 |
| 10 | Launch | 3 to 9 (5b may stay off) | — |
| 11 | Workspace triggers move to the ledger and their Workspace code is deleted, plus the Linear preset | 10 | — |

### Phase 0: two-issuer OAuth spike

**Goal.** Prove that two Better Auth issuers on one database are isolated before anything moves (B1). Make that proof a repeatable test.

| PR | Owns | Contents |
|---|---|---|
| 0.1 | `packages/accounts` (new), `packages/auth` | Move the Better Auth core into `createAccounts(config)` (sessions, orgs, magic link, Google, linked accounts, OAuth provider). `packages/auth` composes it. No behaviour change |
| 0.2 | `apps/ledger-api` (skeleton), `packages/ledger/src/db` | A ledger server that serves only `/api/ledger/auth`, discovery and a `/mcp` stub. The OAuth provider's `schema` maps to `ledger.oauth_*` tables. Own migration journal (`drizzle-ledger`). One `validAudiences` entry, and `resource` required |
| 0.2b | `apps/ledger-api`, `packages/accounts` (thr_7cc8b946d571431f94bd8f6a68b8d209) | Rework of the merged #1242, which serves `/api/auth`, `/oauth`, magic link and `api.avazal.com/mcp`: `basePath` and issuer `https://www.avazal.com/api/ledger/auth`, consent page `/oauth/ledger`, `API_ORIGIN` and resource `https://ledger.avazal.com` (`/mcp`), every sign-in, sign-up and magic-link endpoint off, one audience, `verification` mapped to `ledger.verification`, which #1242's `0000_oauth` didn't create (it made only the four `ledger.oauth_*` tables and still maps `public.verification`). A new additive migration creates it: the next ledger journal entry, generated after 3.2 (#1241) lands, with a later timestamp. It ships before the reworked app runs. drizzle-orm only applies migrations newer than the latest recorded `created_at`, so ledger migrations must deploy in journal order. `0000_oauth` is left as it is, `public.verification` stays the Workspace's, no OAuth table moves, and ledger codes outstanding at cutover expire (they last 10 minutes), so a client mid-flow starts again. The Workspace session is read only, with no refresh, cookie-cache write or `Set-Cookie` |
| 0.3 | `scripts/e2e/` stack, `apps/web/e2e/specs/97-two-issuers.spec.ts` | The hermetic stack serves the web on `www.localhost` with both issuers by path (`/api/auth` and `/api/ledger/auth`), the Workspace API on `api.localhost` and the ledger API on `ledger.localhost`, so the rehearsal runs with `bun run test:e2e 97-two-issuers` |
| 0.4 | `apps/web` ledger auth routes (thr_7cc8b946d571431f94bd8f6a68b8d209) | `/api/ledger/auth/*` and `/.well-known/oauth-authorization-server/api/ledger/auth` proxied to the ledger API with `Set-Cookie` stripped, and `/oauth/ledger` as its own route. Rebased around 1.5 |

**Tests.** Integration tests against Postgres for each OAuth table set. The e2e spec covers DCR, PKCE, code exchange, refresh and revocation on each issuer, plus these negative cases:

- [ ] A workspace token is refused by the ledger, and a ledger token by the workspace.
- [ ] A workspace code or refresh token redeemed at the ledger fails with `invalid_client` or `invalid_grant`.
- [ ] A token request without `resource`, or with the other product's resource, fails.
- [ ] The ledger exposes no sign-in, sign-up or magic-link endpoint. It resolves a Workspace session without changing the `session` row or sending `Set-Cookie`, and `/api/ledger/auth/*` responses reach the browser with no `Set-Cookie`. OAuth tokens on either issuer outlive the browser session and are revoked only on their own issuer.
- [ ] Neither issuer answers on the other's path: `/api/auth/oauth2/*` never reaches the ledger and `/api/ledger/auth/*` never reaches the Workspace server.
- [ ] Each issuer's metadata is at the RFC 8414 path-qualified URL and names its exact issuer.

**Exit gate.** Every case above passes twice in a row in the hermetic tier. `97-two-issuers` joins the default e2e set.

**Rules.** effect: `createAccounts` reads `Config` and is provided as a `Layer`; issuer and resource come from config, never from request headers. code-standards: `accounts` holds only the shared core, and connection plugins are added by composition in `workspace-auth`, not by flags.

**Rollback.** 0.1 is a refactor that reverts cleanly. 0.2 and 0.3 add new code only, and the `ledger.oauth_*` tables hold only test data.

**Charlie.** Nothing.

### Phase 1: one site

**Goal.** `apps/web` on `www.avazal.com` is the only web app: the ledger dashboard at `/`, the Workspace under `/w` (§14), one sign-in (§12). No DNS, Vercel, App Runner or provider console changes, because every host, callback and webhook URL stays as registered. This replaces the move to `work.avazal.com`.

| PR | Owns | Contents |
|---|---|---|
| 1.1 | Merged (#1225) | Public origins read through `Config`, and MCP tokens bound to their audience. Kept |
| 1.2 | Merged (#1227), replaced by 1.5 | The `WORK_REDIRECT` 308 to `work.avazal.com`. 1.5 removes it with its flag, which was never turned on |
| 1.3 | #1228, closed unmerged | Desktop and CLI keep `https://api.avazal.com` and `https://www.avazal.com` |
| 1.4 | Merged (#1230) | Calendar channel handover before stop, and Gmail push accepting both audiences. Kept: harmless, and the handover is a fix in its own right |
| 1.5 | `apps/web` routes and links, server-sent links, desktop | Workspace routes move under `/w` with no behaviour change. Every internal link, redirect and server-sent link (invites, Slack messages, GitHub, Linear and coding-agent connect returns, notifications) uses `/w`. Workspace settings, including its index, members, profile and API keys, move to `/w/settings/*`. One `legacyWorkspacePath` rule drives the 308 in the server entry and the same rewrite in the router, so old links, desktop deep links and saved tabs land on `/w`. `/` keeps handling `?error=…` and redirects only mail search params. The desktop opens `/w` |
| 1.6 | `apps/web/src/ledger`, dashboard routes, workspace config | Fold `apps/ledger-web` into `apps/web`: the dashboard at `/` on the Workspace session, theme, query client and `packages/ui`, built on its `PanelFrame`, `PanelFrame.Sidebar` and `SettingsFrame` (#1248) rather than a port of `apps/ledger-web`'s frame, panel and sidebar, behind the one `ledger(name, input)` seam that phase 8 swaps. Until then every dashboard page title carries a "Sample data" badge, driven by that seam. Delete `apps/ledger-web`, and move its boundary, knip and Paper-parity wiring to the new paths |

**Desktop, CLI and deep links.** The desktop bundles the web build, so the new routes reach it with its next release, and older builds keep their own bundle and hosts. The desktop's home becomes `/w`, and `com.avazal.desktop://open?path=…` links with old paths are rewritten to `/w`. The CLI, local MCP forwarding and desktop API calls keep `api.avazal.com`, so they don't change.

**Tests.** The four checks and the boundary test. Unit tests for the old-path rule. E2E: the Workspace specs on `/w` paths, sign-in, `96-mcp-oauth`, a redirect spec (every old root, query kept, `/settings/*` to `/w/settings/*` except `/settings/{general,people,data}` and, from 1.6, the dashboard's `/settings` and `/settings/{members,profile,api-keys}`, which the desktop still sends to `/w/settings/*`, `/w/v/<id>` to `/w/w/v/<id>`, `/?error=…` shown on `/`, and `/api`, `/.well-known` including the unsuffixed protected-resource URL, `/mcp`, `/oauth`, `/o` and `/share` never redirected), and the dashboard at `/` signed in and the landing page signed out. Light and dark, desktop and mobile screenshots of the dashboard and `/w`.

**Exit gate.** Every touched spec passes, or fails identically in a control run on `main`.

**Rollback.** Revert the PR. Links sent while it was live use `/w`, so a revert of 1.5 adds a 308 from each canonical moved route back to its old path until those links age out: bare `/w` and `/w` with mail params to `/`, `/w/{chat,inbox,agents,calendar,files,welcome}`, `/w/settings/*`, `/w/accept-invite/<id>` and `/w/<workspace>/v/<id>`, never a `/w/*` wildcard. `/w/v/<id>` is exempt, because it is the restored route for a workspace with the slug `w`, so `/w/w/v/<id>` lands there and is not stripped again.

**Charlie.** Nothing.

### Phase 2: extractions, renames and boundary

**Goal.** The ledger can be built without importing the workspace, and the rule is enforced by tests (H3, M3).

| PR | Owns | Contents |
|---|---|---|
| 2a | `packages/db-client` (new), `packages/db/src/client.ts` | Generic `makeDatabase(schema)` with the pool, activity, listener and tracing. `packages/db` provides the workspace instance. No behaviour change |
| 2b | `packages/agent-api` (new), `packages/schema/src/public/catalog.ts`, MCP handler | Catalog and MCP handler made generic over any `HttpApi`. The workspace uses it with `PublicApi` |
| 2c | `packages/harnesses` (new), `packages/agents/src/harness` | Cloud harness clients and their schemas move. `agents` depends on `harnesses`. The desktop harness stays |
| 2d | `packages/ui` frames, `apps/web/src/components/shell`, `components/triggers/compose` | Presentational `RailFrame`, `PanelFrame`, `SettingsFrame` and composer field components with prop contracts. Route, pane and tab state stay in the app |
| 2e | Renames: `apps/server`, `apps/desktop` and `apps/cli` to `workspace-*`, `packages/auth` to `workspace-auth`. `apps/web` keeps its name | Rewrite imports file by file, never with blanket find and replace (code-standards). Update turbo, knip, Dockerfile paths, and `deploy-server.yml` and `desktop-release.yml` paths |
| 2f | `packages/triggers` (new), `packages/ambient`, `packages/agents/src/services` | Move the generic trigger runtime out of the Workspace (§11): schedules, the backlog sweeper with lease tokens and its queue port made generic over the job schema (today it is typed to `AmbientJob`, which imports chat and Slack schemas), the run watcher over `RunStore`, `RunWake`, `RunReplies`, connection and session-resolution ports (replacing its `Connections` and `mirrorClient` imports), with `runWhenDue` moved from `@avazal/db/wake` into `db-client`, the idempotent start with a `reserve` hook, and the GitHub reader and matcher. The Workspace imports it and implements the ports. No behaviour change, no copies |
| 2g | `biome.jsonc`, `scripts/boundaries.test.ts` | Ledger import rules with subpath patterns. A transitive dependency allowlist test. A bundle metafile check, wired in once `apps/ledger-api` builds |
| 2h | `packages/search` (new), `packages/testing`, `packages/crypto`, `packages/ui`, `scripts/boundaries/known-edges.json` | Clear the known boundary edges until the list is empty. Workspace test helpers move to `@avazal/db/testing`. Workspace key storage moves to `packages/db/src/keys` behind crypto's ports. `search` owns the search grammar and normalisation, filters, ISO days, choice groups and zoned date formatting, with one definition each, for crypto, schema, ui and the ledger. No behaviour change, no copies |

**Tests.** The workspace's full checks and the smallest e2e set per PR (shell specs for 2d). A boundary test fixture imports `@avazal/db/schema/chat/x` from a ledger file and must fail. Screenshots of the workspace shell before and after 2d, light and dark, at the same size. For 2f, the ambient and agents unit and integration suites pass unchanged, plus the trigger e2e specs, and `packages/triggers` passes the boundary test. 2f changes no tables and reverts cleanly.

**Rules.** code-standards: rewrite files deliberately for renames, no barrels or re-exports in the new packages, name files after their export. effect: `db-client` owns the pool with `Effect.acquireRelease`, `Config` for its settings. charlie: frames are compound components with prop contracts, and no route or query state in `packages/ui`. For 2f, code-standards: move files rather than copy them, and the ports stay `Context.Tag`s that each app implements as a `Layer`.

**Exit gate.** The specs each PR touches pass, or fail identically in a control run of the same specs on `main` (excluding `apps/web/e2e/quarantine.txt`). The boundary fixture fails as intended. `deploy-server.yml` succeeds from the 2e branch, and a desktop dry run builds from `apps/workspace-desktop`.

**Charlie.** Nothing: `apps/web` keeps its name, so the Vercel Root Directory doesn't change.

### Phase 3: ledger core

**Goal.** `packages/ledger` stores and reads events, links, work items and identities under the eight invariants, at one seq.

| PR | Owns | Contents |
|---|---|---|
| 3.1 | `packages/ledger/src/schema/*` | Envelope, ids, the tier enum, relation classes, link and work schemas, tagged errors, API request and response schemas. Bounded fields. camelCase |
| 3.2 | `packages/ledger/src/db/*`, `drizzle-ledger/` | `ledger.seq`, `watermarks`, `events` (with `logical_id`, `version_hash` and one sealed `bytea` body), `version_log`, `current_versions`, `batches` (with `generation`), `version_backing`, `delivery_events`, `edges`, `link_log` (evidence as references only), `work_items`, `work_members`, `identity_log`, `identities` (seq ranges with `btree_gist` overlap exclusions), `link_jobs`, `sources` (with `enabled`, `generation` and `granted_at`), `deliveries` (with `batch_id`), `match_queue`, `keys`, `usage (org, day, meter)`, `source_targets`, `erasures`, `wipe_jobs`, `dedupe`. Indexes from §7.1. Migrations append to the one ledger journal phase 0 created, `drizzle.__ledger_migrations`, after `0000_oauth` |
| 3.3 | `packages/crypto/src/scopes/scope.ts` | Add the `ledger:` scope, additively: no existing scope, key or Workspace code path changes, so the Workspace deploys it with no change in behaviour. The ledger's KMS grant comes with its service in 9.1 |
| 3.4 | `packages/ledger/src/store/*` | `EventStore` (append with envelope edges, timeline by work group, `work`, two-step search with the 80 ms time box and the "search older" cursor). `visible(viewer)` builder. Signed keyset cursors with `asOfSeq`. The tail loop of §7.4. Every seq writer locks the org's `watermarks` row before its first `nextval('ledger.seq')` (the column default), in the same transaction, so seq order is commit order within an org. `search_terms` are 32-bit blind hashes, so a GIN match can be a collision: every match is rechecked against the decrypted text before it is returned or counted |
| 3.5 | `packages/ledger/src/links/store/*`, `identity/*` | `LinkStore`: `link_log` append with the order-independent `currentView` and pair blocking (§4.2, §4.3), `edges` ranges, the identity log and projection, `people.find` with `exact` or `candidates` |

**Tests.**

- [ ] Unit: schema bounds (an oversized subject or version label is rejected), URL hashing, `currentView` gives the same result for every permutation of a log, and a human rejection blocks every relation on the pair.
None of the store behaviours below has a Postgres test yet: #1220 adds no tests, and showed tail interleaving, link re-assertion and snapshot remap pins in single bench runs.

- [ ] Postgres: append dedupe and conflicts; a retracted link re-asserted comes back, and a repeat of the latest row is skipped; one seq across tables, with seq order equal to commit order under 4 concurrent writers; the tail interleaving test (`data-model-tail.ts` as a Postgres test) loses 0; snapshot pages stay stable across a version swap, a work remap and an identity remap; the type-prefix plan uses the index (`EXPLAIN`); every ref a search returns carries its tier and basis (absent from the spike's `event-row.ts`); a forced common-term tail hits its statement timeout and returns `older: "truncated"` with a prefix of the exact result.
- [ ] Policy suite: cross-org ids, a hidden intermediate in a work item, counts, the live tail.
- [ ] Crypto: a destroyed `ledger:` scope cannot be opened, evidence quotes included.
- [ ] Store ports: a test fails if any file outside the two Postgres layers queries `ledger.*`.

**Rules.** effect: schema first with types derived, `Schema.TaggedError` with status annotations, one `Effect.withSpan` per store method, `Clock` for `receivedAt`. code-standards: `schema`, `errors`, `repository`, `service` and `layer` in separate files, `Option` for lookups, errors named as facts (`EventNotFound`).

**Exit gate.** All of the above pass. Every service file is under 150 lines with one span per exported method.

**Migration and rollback.** 3.2 creates the `ledger` schema through its own journal in `packages/ledger/drizzle-ledger`, so it never touches `public.*` or the workspace journal. Before launch the ledger holds only test data, so a bad migration is undone with a forward migration. A staging reset drops `schema ledger cascade` and `drizzle.__ledger_migrations` together, then re-runs the journal (tested in `journal.integration.test.ts`); dropping the schema alone leaves the journal rows, so the migrator would apply nothing. After launch migrations are expand-only and fixed forward, and anything destructive goes in a ledger `data-loss.json` for Charlie. 3.3 widens `KeyScope` additively and reverts cleanly; it touches no infrastructure.

### Phase 4: intake and the GitHub and Slack sources

| PR | Owns | Contents |
|---|---|---|
| 4.1 | `packages/ledger/src/intake/schemes/*`, `packages/crypto`, `packages/slack/src/auth/signature.ts` | Standard Webhooks and `github` verifiers over raw bytes, constant time, freshness and replay rules, two-secret rotation. Slack's `v0` scheme moves into `packages/crypto`, and the Workspace imports it from there, with no behaviour change |
| 4.2 | `packages/ledger/src/intake/*` | `events.write` (synchronous, per-event results). Raw door: verify, insert delivery, `202`. Map job with leased claims. Limits and atomic source quotas |
| 4.3 | `packages/ledger/src/sources/*` | The `SourceAdapter` port and its `Config` registry keyed by source `kind`. `generic`: JSON-path mapping, 100-event expansion with logical ids `<source>:<event key>`, re-normalisation as `replayed` versions that supersede by logical id (§8) |
| 4.4 | `packages/ledger/src/sources/github/*` | The `github` adapter over the reader and matcher from 2f, with `verified` edges for PRs, merges and commits. Its dedupe keys are the GitHub rules in §11 |
| 4.5 | `packages/ledger/src/sweeper/*` | The ledger's implementation of the 2f backlog ports over deliveries, link jobs and match rows. DLQ replay tool with triggers off by default, replaying dead fires only as a new claim under the support check (§13) |
| 4.6 | `packages/ledger/src/intake/versions/*` | The generic per-org source `enabled` switch, batch quarantine and version supersession on append and reads (§8). Links and work follow them in 4b, triggers in 6 |
| 4.7 | `packages/ledger/src/api/*` (sources) | `sources.*` and `deliveries.list`, which the web app already calls |
| 4.8 | `packages/ledger/src/sources/slack/*`, `apps/ledger-api` (Slack routes), `apps/ledger-api/slack/` | The Slack app (§8, Slack): manifests, OAuth install, the events and interactivity doors, routing and the chosen-channel gate, mapping, the deletion contract, channel lifecycle, uninstall and revocation |
| 4.9 | `packages/ledger/src/sources/slack/{targets,home,backfill}/*`, `sources.slack.*` | Channel choice with the role setting, join and notices, the App Home view and modal, backfill batches through the tier-aware `SlackApi`, the daily channel check |
| 4.10 | `packages/ledger/src/backfill/*` (new), `sources/slack/backfill/*`, `sources/slack/store/{backfill-repository,targets-repository}.ts`, `src/db/tables/backfills.ts`, the batch filter in `intake/store/remap-repository.ts`, `completed` in `intake/versions/{batch-control,batch-change}.ts`, the Slack lines of `links/model/seed.ts`, a ledger migration creating `backfills` and adding `source_targets.maps_to` | The generic backfill runner and `Reader` port ([backfill][backfill] §3): the Slack runner and estimate move into it and are deleted, and the tests that name them change only mechanically. The Slack reader gains `latest = until` on history and replies, channel topic and purpose, and `users.list` into `identity_log`. Once a batch's deliveries are all mapped, a completion sweep appends `avazal.batch.completed { window, earliest }`, and a batch can be replayed or dry-run alone. `slack_backfills` stays unused until a later cleanup drops it |
| 4.11 | `packages/ledger/src/api/backfills/*`, `sources.slack.channels.set` (`mapsTo`) | The seven `backfills.*` operations (§10), with no UI; the controls are 8.6's |
| 4.12 | `packages/ledger/src/sources/github/{api,backfill}/*`, `sources/github/{codeowners,member}.ts`, `github-adapter.ts`, `github/issue.ts`, the GitHub lines of `seed.ts`, a ledger migration creating `source_credentials`, `sources.github.connect` and its callback in `apps/ledger-api` | The GitHub reader over a ledger-owned read-only GitHub App ([backfill][backfill] §5.1): GraphQL and per-commit REST, wrapped as webhook payloads rebuilt as of each event and mapped by the `github` adapter; creation anchors; commit file lists as live pushes carry them; CODEOWNERS versions and org members; and the issue `closed` key and time on `closed_at` |
| 4.13 | `packages/ledger/src/intake/schemes/linear.ts`, `sources/generic/{mapping,generic-adapter}.ts` (`when`, every match), `sources/source-adapters.ts`, `sources/source-kind.ts` and the source record schema, `sources/presets/linear.ts`, `sources/linear/*`, `sources.credentials.set` | Pending Charlie (§18.2); until he decides, Linear stays 11.6. The `linear` kind: Linear's HMAC scheme with delivery-id dedupe, the preset as data, attachments as data, and the Linear reader ([backfill][backfill] §5.3) |

**Tests.**

- [ ] Signature test vectors for each scheme, including a tampered byte, a stale timestamp and a replayed id.
- [ ] Crash tests that kill the worker between delivery insert, wake, append and match-row insert. The sweeper finishes each row once.
- [ ] A different payload under the same key becomes a `conflict`.
- [ ] Quota and rate-limit tests under `TestClock`.
- [ ] A Slack install stores the sealed token and records nothing. A message in a channel the bot was invited to, but nobody chose, stores no delivery.
- [ ] Choosing a channel joins it, posts one notice, appends `avazal.source.target_added` and starts its backfill batch. Deselecting stops intake at once, posts the stop notice and appends `avazal.source.target_removed`. A member can choose only when the org allows members.
- [ ] Slack `v0` vectors (a tampered byte, a stale timestamp, a retry with `x-slack-retry-num`), `url_verification`, and an `event_id` redelivery that adds nothing.
- [ ] With the Events API fake: a post; a thread reply (one `verified` `reply_to`); an edit (its own event, not a conflict); a delete and a tombstoned thread parent (sealed text wiped on the post and its edits); rename, archive and unarchive; the bot removed (no rejoin); a channel made private, by the message subtype, by `channel_deleted` plus a new id, and by the daily check (recording stops, scope shredded); a shared channel (paused, new messages dropped); Enterprise routing by `enterprise_id` and `team_id`; uninstall and token revocation (intake stops at once, the token is deleted, shredding follows after 30 days under `TestClock`, and a reinstall cancels it).
- [ ] Erasure races, in both orders against the delete: a Slack retry of the post (including one whose original never arrived) and a backfill page fetched before the delete, landing before it (the delete wipes them) and after it (dropped before storage, or a mixed page stored without the erased message); a live delivery that waits on an erasure's lock past its timeout answers `503`, stores nothing, and is accepted on Slack's retry; a source with no targets, written by `events.write` while the whole source is erased, in both orders (the write waits on the source row lock, then is wiped or dropped); a crash after the erasure commits and before its wipe job runs, where search, timelines, `work.get`, evidence quotes, the API, MCP, fit-check and Jev inputs and a read pinned before the erasure all hide the text during the gap, the sweeper re-leases the job, the wipe finishes and records `done_at`, and running it twice changes nothing; a queued delivery and a replay of its batch after the delete. In every order no raw delivery, event, search token or evidence quote holds the text. A write from an older channel generation is dropped. A delayed `tokens_revoked` or `app_uninstalled` from an earlier install doesn't disable a reinstall. A metadata-only `message_changed` appends nothing. Any access error on a chosen channel pauses it, and an unanswered or private `conversations.info` shreds it.
- [ ] Backfill under `TestClock` at Tier 1 (one call a minute per method, 15 a page): newest first, a 40-reply thread over three pages, `Retry-After` honoured, a kill mid-batch resumes from the stored cursor, live events during it dedupe, and quarantining the batch leaves live events visible.
- [ ] Versions on append and reads, as Postgres tests. A live event, then a replay of its delivery: one visible version, the corrected one. A live Slack edit lands as its own event, not a conflict. A GitHub merge read by a backfill and by a live webhook is one logical id. A backfill overlapping live intake, then quarantine and replay with a fixed mapping: no duplicates and no losses, including live deliveries that deduped or conflicted against the batch. Retrying the same replay with a fresh batch id adds nothing. A keyless event whose corrected mapping changes its type and payload keeps its logical id through the replay. In a multi-output delivery, a corrected mapping that inserts or reorders outputs pairs them by slot, not position, an unpairable output gets a new id, and an unpaired old id stays quarantined. A replay that corrects a wrong event key converges with the live id, and where a bad batch output on X had deduped with an independent live X, replaying it to Y leaves X visible through its live backing. Two competing superseders leave exactly one current version. A quarantined id with no replay yet has no current version and leaves reads; a read pinned before the quarantine is unchanged, and the tail sees the quarantine at its seq. Reactivating a batch after a held live delivery was promoted keeps the live version.
- [ ] Disabling a source stops its intake at once without changing its chosen channels, and the reverse.
- [ ] Backfill, as listed in [backfill][backfill] §9: the Slack backfill suite passes with only mechanical edits on the generic runner; a fake reader drives backpressure, `failed` on lost access, cancel, a dropped page that doesn't advance the cursor, one running batch per scope and one `avazal.batch.completed` per batch; nothing at or after `until` is read; a batch's dry-run replay on an unchanged adapter reports only unchanged versions; every GitHub object whose key is marked stable maps to the same logical id from a wrapped GraphQL node and from its live webhook, and a backfilled `opened` carries no merge sha; the GitHub budget honours resets, `retry-after` and secondary limits under `TestClock`; a forged installation id is refused; Linear signature vectors and two events from one update (if 4.13 lands).

**Rules.** effect: verify raw bytes before `Schema.decode`, `Schedule` for retries, `Effect.annotateLogs` with `deliveryId` and `sourceId` and never secrets or payloads. code-standards: one file per signature scheme as a pure function, presets as data rather than a new `switch` branch, `Config` for limits.

**Exit gate.** Every test above passes. A GitHub org webhook sent to a test source on staging lands PRs with `verified` edges. The staging Slack app, installed in the Avazal test workspace, records a chosen channel's post, reply, edit and delete, and nothing from an unchosen channel the bot was invited to. The S1 real-Slack receipts are recorded in the phase PR, including the history limit the workspace actually gets. The staging GitHub App backfills 30 days of the Avazal repo, and a live merge and its backfilled twin are one event. If 4.13 lands, the LIN1 Linear receipt is recorded too.

**Migration and rollback.** New columns (deliveries' state, lease, conflict and `held` fields) go in additively through the ledger journal; the version and batch tables come from 3.2. Rolling back means reverting the PR and redeploying the ledger, and stored deliveries stay valid for the next version to re-normalise. Slack recording is per chosen channel, so an admin stops it without a deploy. A bad backfill is rolled back with the source's `enabled` switch, which stops intake at once, then by quarantining its batch and replaying from stored deliveries as a superseding batch (§8). Destroying a source's key scope is not a rollback: it crypto-shreds every event of that source, backups included (§7.6), so it is erasure only. Whole-source erasure stays an explicit deletion, approved by an org admin, behind its own gate.

**Charlie's manual steps.** Once 4.8 is on staging:

1. Generate the manifest with `bun run --cwd apps/ledger-api slack:manifest <staging API origin> "Avazal Ledger (staging)"`, filling in the ledger API origin, and at api.slack.com/apps create the app from the JSON it prints. It sets the six bot scopes; the bot events `message.channels`, `member_joined_channel`, `channel_left`, `channel_rename`, `channel_archive`, `channel_unarchive`, `channel_deleted`, `channel_shared`, `channel_unshared`, `app_home_opened`, `app_uninstalled` and `tokens_revoked`; the Home tab on and the Messages tab off; interactivity on; and the event, interactivity and redirect URLs on the staging API domain.
2. Turn on public distribution (Manage Distribution), and leave token rotation off.
3. Put its client id, client secret and signing secret into the staging `avazal/ledger/*` secrets.
4. Install it into the Avazal test workspace from staging Sources, and choose one test channel.

Once 4.12 is on staging, create the "Avazal Ledger (staging)" GitHub App: read-only `metadata`, `contents`, `pull_requests`, `issues`, `checks` and `deployments`, organization `members` read, webhook off, "Request user authorization during installation" on (which makes GitHub send installs to the callback URL), and the callback URL on the staging API domain. Put its app id, private key, client id and client secret into the staging `avazal/ledger/*` secrets and install it from staging Sources on the account that owns the Avazal repos (today the user account `charlietlamb`, so the `members` permission reads no one else until the repos move to an organization). If 4.13 lands, create the Linear webhook with the source's secret and paste a read-only Linear API key.

The production apps are created in phase 10, once `ledger.avazal.com` serves the ledger.

### Phase 4b: deterministic linker, work deriver and linking eval

| PR | Owns | Contents |
|---|---|---|
| 4b.1 | `packages/ledger/src/links/extract/*`, `packages/ledger/src/links/model/*` | Stages 1 and 2 of §5.1: the `LinkModel` schema and its one seed file ([link model][link-model]: 10 relations, 6 roles with field authorship, 3 producers, 4 scoped join keys, 3 cue classes, 4 patterns, 7 signals, 7 Nouls, 25 rules), computed trust and the receipt and reference checks on load, and one engine (resolve, join, classify, match, tier) with key-space and time resolution and the provenance of every evidence item. `relation.ts`'s class map becomes a lookup in the model, with its four behaviour changes. Mentions for bare numbers and multi-key messages, every text cue as a `mentions` plus a shortlist feature, and repo-scoped branch-name joins as candidates, schema-validated rows. No new tables |
| 4b.2 | `packages/ledger/src/links/score/*` | Stages 3 and 4: extractive event, conversation and work-item cards; the shortlist from the signal rows (conversation, history, lexical, local embedding, people, time, graph; same org, same repo, ≤ 5) with debounce per conversation; and scoring under `LinkPolicy` at work and exact level, for the candidates and relation each scored rule names. Links written as `inferred` with calibrated confidence, and `auto` above the §5.3 bars only for scored rules with a gate receipt, with the per-version stop and its weekly sample. Ported from #1221's linker, run incrementally on the tail from persisted indexes rather than over the whole org in memory. Its key lookup takes a subject's `firstSeen` as the least `occurredAt` of its current visible events, and on `avazal.batch.completed` it re-runs stages 1 and 2 once over the org's visible events with `occurredAt` at or after the batch's `earliest` event (creation anchors included), and over older events that contain the exact form (a URL or `owner/repo#n`) of a subject the batch first saw, marking the touched roots dirty, because a key whose target arrives in a later backfill writes nothing at first and nothing else revisits it ([backfill][backfill] §7) |
| 4b.3 | `packages/ledger/src/work/*` | The work deriver on the tail: anchor-derived ids, a work item for every PR and ticket, `part_of` and `touches`, merge with `merged_into`, split, the close rule, `avazal.work.*` events. Source disable, re-enable and erasure re-derive affected work on the tail with no later write, through migration `0011`: a nullable `seq` on `ledger.erasures` (set when the tombstone commits) and a nullable `visibility_seq` on `ledger.sources` (set on every `enabled` flip), both taken from `ledger.seq` under the watermark lock in the existing transaction. Additive and nullable, so no backfill (null means nothing to pick up); rollback is a revert. An erased source's subjects keep their `work_items` and `work_members` rows, hidden on read, as `ledger.events` keeps the subjects. No new tables |
| 4b.4 | `packages/ledger/src/links/jobs/*` | `link_jobs` debounce per dirty root, leased workers and the sweeper, with no judge yet: the ambiguous band waits for 5b. Only a subject with a visible event, read through the same visibility predicate as reads, is marked or becomes a root: a mark of a hidden or event-less subject writes no job. A root is the top of its visible `replies_to` chain at any depth. A cycle resolves to its least subject, replies to an absent or hidden thread root share their least visible reply as root, and an event naming two parents at one seq follows the least, so every member of a thread marks one root. The root is deterministic on a stable snapshot only: a reply arriving, a root gaining a parent, a member hidden or erased, or a reply edge superseded or rejected can move it. So `markDirty` takes the pool, never a caller's transaction: on its own connection it takes a per-org session advisory lock, then resolves and writes in one repeatable-read transaction opened after the lock, so every walk of a split mark reads one snapshot and that snapshot includes every earlier mark's writes. JIT is off and each statement, the wait for the lock included, has a 30 s timeout; a split mark runs several statements, so it can hold the lock for longer. A serialization failure or deadlock against a concurrent claim, finish or sweep retries the transaction, up to five times, under the lock. Each attempt runs uninterruptibly, so an interrupted mark waits for its commit or rollback before it unlocks and returns its connection to the pool. The transaction walks, locks the affected `link_jobs` rows in root order, deletes jobs on walked subjects that are no longer roots, and upserts the canonical roots. Before a worker runs a claimed batch it resolves the claimed roots again under the same lock, per org and linker version; a job whose root moved, or whose root is now hidden or erased, is deleted without calling the handler and its canonical root left pending, so a thread keeps exactly one job. A preflight that fails for one org drops only that org's claims, which stay leased until the lease expires. Just before each handler runs, the worker checks that the job is still leased to the batch's token, so a mark that lands after the claim, including one made by an earlier job of the same batch, resets the row to pending and stops the old claim from starting. Nothing stops a handler already running, and the worker's own `finishJob` only settles the row. So 4b.2's handler, which receives the lease token, must write its output and settle its job in one transaction of its own that first locks the job row `where lease_token = <token> for update` and commits nothing when that finds no row, so a superseded run writes nothing. The sweeper's dead-letter and requeue updates lock rows in the same key order as marks, so neither deadlocks the other. A walk reads each distinct node once (up to two `edges_from_idx` step lookups per node, as a seed and as a parent) plus the current replies to an absent root, and returns at most 10,001 step rows and 10,001 reply rows; the reply limit bounds the rows returned, not the edges scanned to find them. Roots resolve in JS memoized per node, with each absent root's least reply computed once. A mark whose subjects together pass the cap is halved until each part fits, so marking many small threads at once never fails. A subject whose own ancestor walk or replies to an absent root pass the cap is quarantined per subject, not per thread: its job is written `failed` with reason `thread_too_large` under that subject, which no worker claims and the sweeper never requeues. The cap bounds that subject's walk, not the thread's size, so a shallower member of the same thread can still resolve the canonical root, whose job runs while each over-cap member keeps its own failed row. Only a later mark of that member repairs it, deleting the row and writing the canonical root; a mark of the root alone does not revisit it. 4b.2's handler must therefore bound its own thread reads, and replaying skipped work means re-marking the subjects of `thread_too_large` rows. `markDirty` therefore fails only with `StoreUnavailable`, and a caller advances its checkpoint only after `markDirty` succeeds for the batch; on failure it retries the same batch. On synthetic Postgres after `ANALYZE`, a 10,000-deep chain marked from all 10,000 members takes 0.49 s (4.7 s before), 20,000 replies to an absent root quarantine in 0.46 s (0.76 s unbounded before), and 10,001 single-subject threads in one mark take 0.49 s (rejected before). Before statistics exist on freshly bulk-loaded tables, the planner can probe `edges` by org alone and a 10,000-deep walk runs for minutes, on main as here; the statement timeout bounds each statement of that walk while it holds the org lock. Before 4b.2 calls `markDirty`, it must re-mark the replies of a root whose visibility changed, since a lease only retires the old job |
| 4b.5 | `packages/ledger/eval/*` | The labelled corpus and decoy suite (#1221's hard set with its separate dev and test phrasing, the lab's cases A to H, and the audit probes) as Postgres tests, with each corpus's committed label map into the link model's vocabulary, reporting the §5.3 metrics per tier and rule, plus chain p95 over linker rows |
| 4b.6 | `packages/ledger/eval/real/*`, the operator-only `evals.run` | Only once Charlie allows his org's data for evaluation (§18.2). The real-data linking eval run in place on backfilled data ([backfill][backfill] §8): silver labels (Linear GitHub attachments, closing words and Linear branch names, writer refs, pasted URLs, dashboard decisions) scored per label source after stripping each label's own evidence, an as-of view that hides fields read as current state, a new time-cut sealed TEST split opened once, metrics only with cells under 10 suppressed, and the fake judge or none before the 5b privacy gate. It needs 4.10 and 4.12 as well as 4b.5, and runs on real data only once the ledger is deployed with Avazal connected |

**Tests.** The linker and work deriver take their seq under the org watermark lock on the shared `ledger.seq`, and seq order equals commit order with ingest and linker writing at once (proving invariant 3 for link and membership rows). Work-id stability as a Postgres test: incremental derivation at several batch sizes and a full rebuild give identical ids on every anchor, and a merge keeps the older id (#1220 showed this in one bench run on 123,757 subjects, with no test). The rejection and org-scoping probes rerun on the 100k fixture with membership rows, since they are so far proven only on small probes. Backfill order: Slack messages naming `ENG-12` imported before or after Linear's `ENG-12` give the same links once the batch's settle pass runs, a second settle pass logs no rows, and a key created after the message that names it stays unresolved.

**Exit gate.** The concurrent-writer test passes: with ingest and the linker writing at once on the shared `ledger.seq`, seq order equals commit order for events, link rows and membership rows. The §17 linking gate passes on the labelled corpus. The work deriver rebuilds identical ids from a replay in any order: for one event history, any link order or batch size gives the same ids and the same final state, and a projection rebuild over retained lifecycle events gives the same ids and the same `avazal.work.*` history without duplicating it. A pass records only each item's net transition, so a close and reopen that land in one batch append nothing, while split batches append both: intermediate lifecycle events are not identical across batch boundaries. A different anchor arrival order gives the same grouping, with each item named after its first-seen anchor. Every §5.4 blocker other than the Jev-only ones has a passing test. After a quarantine and replay, machine links resting on closed versions are retracted, envelope edges close, human decisions stay, and work membership and ids match a clean run with the fixed mapping.

**Migration and rollback.** Linker output is derived. A bad linker version is withdrawn by stopping its jobs, and a new version supersedes it by key. The projections rebuild from the logs. Reverting 4b.3 keeps migration `0011`'s columns; a source flip or erasure written by the reverted code leaves its seq null, and the deriver never picks it up after 4b.3 lands again.

### Phase 5: reads, API, MCP, CLI and docs

| PR | Owns | Contents |
|---|---|---|
| 5.1 | `packages/ledger/src/api/*` | `LedgerApi` groups with scope and risk annotations (§10), including `work`, `people.*` and `links.decide`. Thin handlers |
| 5.2 | `apps/ledger-api` | HTTP server, `ledger.keys` auth (`avl_`, `avr_`), the MCP route through `agent-api`, discovery |
| 5.3 | `apps/ledger-cli` (generated), `apps/docs` | CLI from the catalog. Mintlify reference from `/v1/openapi.json` |
| 5.4 | Eval set | About 30 real questions with expected work items, scored on staging data |
| 5.5 | `packages/ledger/src/api/*` (settings) | `members.*`, `invites.*`, `keys.*`, `apps.list`, settings and usage, which the web app already calls, or a decision to drop them from the app |

**Tests.** Contract round-trip: every operation's examples decode through REST, OpenAPI, the MCP tool schema and the CLI. Each scope is refused at every operation it doesn't grant. Responses stay under 8k tokens. Every returned link carries its tier. The eval scores at least 90%.

**Rules.** effect: contracts live in `@avazal/ledger/schema` and handlers stay thin, behaviour sits in services. code-standards: no hand-written interface duplicates a schema, and the CLI and docs are generated, never copied.

**Exit gate.** The round-trip suite and the scope matrix pass, Claude Code connects to the staging MCP through OAuth, and the eval meets its bar.

**Migration and rollback.** The only new table use is `ledger.keys`, which is additive. Every PR reverts cleanly because the API is not public yet. After launch, contract changes are additive only until a dated version exists.

**Charlie's manual steps.** None. The MCP runs on `ledger.avazal.com` from phase 9.

### Phase 5b: AI linking with Jev

**Precondition (privacy gate).** typesafe.ai is listed as a subprocessor, and ZDR is confirmed on the account. Until then this phase builds and tests against the fake judge only, and the setting can't be turned on.

| PR | Owns | Contents |
|---|---|---|
| 5b.1 | `packages/ledger/src/links/judge/*`, `packages/jev` | The `LinkJudge` port; `packages/jev` added to the §14 allowlist, and the transitive dependency test, Biome rule and bundle check cover it; the Jev client and price moved out of `packages/ai` into the shared package (thin, `Redacted` key, no transport retries) and used by both, replacing #1221's spike copy in `packages/ledger`; pseudonymised prompts and boolean identity evidence; the generic link question built from the link model's Noul and relation rows (§6.2); one candidate pair per call; the request cache |
| 5b.2 | `packages/ledger/src/links/jobs/*` | Judge workers: atomic `links` reservation against the safeguard, settle, the circuit breaker (absent at `d31a54f`), outage as unknown, partial answers abstain, the per-org backlog cap, judging confined to open or closing work items |
| 5b.3 | `packages/ledger/src/api/*`, `apps/web/src/ledger` | The admin-only "Use AI to link related work" setting with its disclosure text, and the calibration report per workflow, scored rule and judge model id |

**Tests.** The fake judge drives an outage (no retractions and no re-fires after recovery), a partial answer, 10 concurrent jobs against a cap, and a version change that supersedes by key. A live calibration run on labelled data, within an approved budget, reports reliability per workflow.

**Exit gate.** All pass, and the calibration report exists. Jev-scored links still never auto-accept; that waits for a calibration report on real labels (§5.3).

**Charlie.** Confirm ZDR with TypeSafe and approve the subprocessor listing (§18.2).

### Phase 6: triggers

| PR | Owns | Contents |
|---|---|---|
| 6.1 | `packages/ledger/src/triggers/match.ts` | Envelope filters and the ledger-only origin filter (runs, backfill, replay) with the causal depth cap. GitHub triggers reuse `githubMatches` from `packages/triggers`, and schedules reuse its slot logic |
| 6.2 | `packages/ledger/src/triggers/work.ts` | Work predicates over bridges only, `trigger_state (trigger, work_id)`, seq-ordered evaluation from `trigger_cursors`, fires keyed by cause, merge OR, `compensate` rows and `avazal.trigger.compensated` |
| 6.3 | `packages/ledger/src/triggers/fit.ts` | `LanguageModel.LanguageModel` from `@effect/ai-anthropic`, the event as delimited data, a `fit` meter reservation first |
| 6.4 | `packages/ledger/src/triggers/ports/*`, `actions/webhook/*` | The ledger's implementations of the `packages/triggers` backlog ports over `ledger.fires`, so fires are leased and swept by the moved sweeper. Standard Webhooks with `webhook-id = fire id`, the egress policy, retry schedule, `dead` state, DLQ replay of `not_sent` fires as a new claim under the support check |

**Tests.** A cause fires once, a new cause fires again, a flapping link never fires twice, and replay fires nothing. An older deploy appended after a later merge is evaluated once, at its own seq. An `inferred` link never changes `holds`. An `auto` link fires only triggers that opt in. With `followAuto` off, a deploy on PR B never fires for ticket A when B joins A only through an `auto` link, the join appends no lifecycle event, and the run's context and reply targets leave B out. With it on, the fire records the `auto` row in its support, a rejection before the claim fences it, and one after the claim compensates once. Confirmation, in both arrival orders (`auto` link then deploy, so the opted-in fire's cause is the deploy; deploy then `auto` link, so its cause is the link): each trigger that ignored `auto` fires exactly once, with the link as cause, and each opted-in trigger fires nothing more and keeps its fire with the confirmed row appended to its support history; the same holds when the two items are then merged by the confirmed link, and when a later split separates them. An `auto` link between two anchored items: an opted-in trigger evaluates both items' members together, records its fire on the older item's work id, and a confirmation and merge finds that fire through lineage and doesn't fire again. Redundant paths: a fire whose predicate also holds through a trusted path is neither fenced nor compensated when its `auto` row is rejected or turned into a suggestion, and the trusted path is appended to its support history; with no other path it is fenced before the claim or compensated once after. "Turn all into suggestions" blocks no pair. Two items that each fired for one cause, then merge, keep one fire per cause; a split after a fire keeps the fire on its anchor's part, and the other part fires for that cause at most once. A retracted cause writes one compensation row and one `avazal.trigger.compensated` event per fire whose dispatch outcome is `sent` or `unknown`, none for `not_sent`, and replays write none (#1220 showed the rows in one bench run, with no test). A matcher restarted mid-tail resumes from its durable cursor, in seq order, without refiring. A merge never fires twice. Quarantining a fired cause writes one compensation, a queued fire whose cause left visibility is `fenced` rather than sent, both orderings of a claim and a replacement hold (claim then supersede: sent and compensated once; supersede then claim: `fenced`), and an `unknown` dispatch outcome is compensated as sent. Nothing is ever claimed on a replaced version, and a replayed version of a fired cause never re-fires. Claim interleavings, each committed before the matcher reaches the fire: a link in its support is retracted while an alternate path remains, and the claim sends with that path appended to its support history; the same with no alternate path, and the fire is `fenced` before its claim or compensated exactly once after it; an explicit replay of a `not_sent` dead fire after each of those two changes sends with that path appended, or is refused and stays `not_sent`; and a fire whose cause event version was replaced is `fenced` at the claim, or refused at the replay, even when another path still satisfies the predicate. Restoration, in both arrival orders after a compensation (`auto` link L then deploy D, so the opted-in fire's cause is D and L is in its support; D then L, so its cause is L): demoting L compensates the fire once, and confirming L then sends nothing for the opted-in trigger and fires a trigger that ignored `auto` exactly once. Restoration is scoped and keyed: D fires through L, L is retracted before the claim so the fire is `fenced`, and L re-asserted re-arms it to send exactly once, in both arrival orders; a new deploy D2 that arrives while the predicate is false, followed by an old support link re-asserting, fires once for D2; and D fires through L, losing L appends M to its support history, losing M compensates it, and confirming L is still suppressed because L is in that history; while D, fired through L, claimed and compensated, restored by a never-seen link N fires exactly once, for N, and when that fire is claimed and compensated too, L returning is suppressed because it is in the first fire's history. A cause retracted or replaced between claim and outcome, including across a sweeper resume, yields exactly one compensation. An agent-written event fires no trigger by default, across all triggers. A work item closed by backfilled history fires no trigger enabled before the backfill, because its lifecycle event carries the history's `occurredAt`. Crash tests at fire insert, at wake, and before and after the send. Replaying a `not_sent` dead fire with no remaining support is refused and stays `not_sent`; when its support is restored nothing sends on its own, and a later explicit replay sends exactly once; a replay that sends, followed by a retraction, gives exactly one compensation; `sent` and `unknown` fires are refused by the replay tool. Egress refuses private IPs, redirects and `http`. The fit check uses a fake model under `TestClock`.

**Rules.** effect: `LanguageModel.LanguageModel` provided by a `Layer`, faked with `Layer.succeed`; `Schedule.exponential` with `jittered` for webhook retries; `Clock` for cool-downs. code-standards: each action is its own module behind a tagged union, so adding the agent action in phase 7 adds a case rather than editing the webhook action.

**Exit gate.** All pass, including the quarantine compensation, fencing and interleaved replacement tests, and a staging trigger delivers one `webhook-id` to a test receiver across a forced worker kill before and after the send (a kill after the send may repeat the POST, and the receiver dedupes it).

**Migration and rollback.** `triggers`, `trigger_state`, `trigger_cursors` and `fires` are new ledger tables, added additively. A global triggers switch in `Config` stops matching without a deploy. Reverting the PR leaves pending fires in place, and the sweeper resumes them on the next deploy. Fires are never deleted.

**Charlie's manual steps.** None.

### Phase 7: agent action on Codex

The run lifecycle is the moved run watcher in `packages/triggers` (2f). This phase adds the ledger's implementations of its ports, not a second runner. §11 explains why Codex is the launch harness.

| PR | Owns | Contents |
|---|---|---|
| 7.1 | `packages/ledger/src/runs/credential/*` | `avr_` issue, scope, expiry and revoke |
| 7.2 | `packages/ledger/src/runs/runner/*` | `AgentRunner.start` over the shared start, with the idempotent start in §11. Concurrency, cool-downs and metering through its `reserve` hook on the `runs` meter |
| 7.3 | `packages/ledger/src/runs/ports/*` | `RunStore`, `RunWake` and `RunReplies` over `ledger.runs` for the moved watcher in §11, with `cancel` at 30 minutes |
| 7.4 | `packages/ledger/src/runs/reply/*` | `reply` as in §11 |
| 7.5 | `packages/harnesses` capability matrix test | Secret injection, model choice, cancel, cursor and idempotent start are asserted per harness, plus a staging check that two starts with one key return one session. Only harnesses that pass can be selected |
| 7.6 | `packages/harnesses/src/capy/*` (after launch) | Pass `input.model` on Capy's create, then prove that its `requestId` dedupes repeated creates. Capy becomes selectable when 7.5 passes for it |

**Rules.** effect: `Effect.retry` with a `Schedule` for start, `Effect.timeout` and `Clock` for the 30-minute cancel, secrets as `Redacted` and never logged. code-standards: credential, runner, run ports and reply are separate modules, and harness capabilities are data the test reads, not `if` branches per harness.

**Tests.** The fake harness drives an ambiguous start timeout, a watcher whose lease expires mid-run (another resumes from the stored cursor) and a cancel at timeout. Concurrency races run 10 concurrent fires against 3 slots. A reply retried after a timeout posts once. A revoked credential is refused. A real Codex run on staging replies on a test GitHub PR and in a test Slack thread, and drafts where attribution can't be proven.

**Exit gate.** All pass, and the real-Codex receipts (run id, session id, comment URLs) are recorded in the PR.

**Migration and rollback.** `runs` and its lease, cursor and request-id columns are additive. Agent actions have their own `Config` switch, so a bad runner is stopped without a deploy, and pending runs are cancelled through the harness. Credentials expire on their own. Run events stay in the ledger as history.

**Charlie.** Put the org's OpenAI key for Codex into the ledger's staging org. Link a test GitHub and Slack account.

### Phase 8: ledger dashboard on the real API

The boards are built (§15). This phase is the swap.

| PR | Owns | Contents |
|---|---|---|
| 8.1 | `apps/web/src/ledger/api/*` | Replace the hand-written contract with the `@avazal/ledger` schemas. Rename chains to work, `basis` to `tier`, identities to `people.*`. The mock moves to the new contract |
| 8.2 | `apps/web` data proxy | `/api/ledger/v1/*` proxied to `LEDGER_API_ORIGIN` (§12) with the session cookie and `Set-Cookie` stripped, and `VITE_LEDGER_API_URL` set per environment to switch the dashboard to the HTTP transport. Its e2e: one Workspace sign-in gives the dashboard a session through the proxy, no response sets a cookie, signing out ends the dashboard's session too, and a user active only on the dashboard whose session is near expiry gets it refreshed by `/api/auth/get-session` and keeps reading |
| 8.3 | Events log | The tail loop (§7.4), snapshot paging, `older: "truncated"` |
| 8.4 | Work view and People | Each event's links ranked by confidence, work level first, with their evidence, provenance and rule; confirm and reject; auto-accepted links with undo; "linking…"; people suggestions and decisions |
| 8.5 | Settings | The AI linking and auto-accept switches, who may choose Slack channels, keys, and usage meters (read-only) |
| 8.6 | Sources → Slack | The channel picker: search, toggle, backfill depth with its time estimate, progress, channel states, and "Delete this channel's history". The same depth picker, estimate, progress, cancel, roll back and restore on the GitHub and Linear rows, with GitHub's Connect, Linear's key field and the channel's optional "Maps to" ([backfill][backfill] §9), drawn on the Sources board first |

**Tests.** The Paper-parity suite against the mock, light and dark screenshots of each changed board next to its Paper board, keyboard, empty, loading and error states, the layout-shift check, and a staging e2e against the real API (§15 item 6).

**Rules.** charlie, per board: the live log is a TanStack Query stream with no `useEffect` fetching, forms use TanStack Form, filters use shared dropdowns and never `<select>`, no nested ternaries for row states, and `cn` for classes. code-standards: one component per file under 150 lines, and board logic in a typed hook.

**Exit gate.** Each board matches Paper in its screenshots, its specs pass against both transports, and the staging e2e passes.

**Migration and rollback.** No database change. Each board ships with the web deploy and is rolled back with Vercel's instant rollback or a revert. `www.avazal.com` sets `VITE_LEDGER_API_URL` once the Sample data badge follows each board's transport: boards on `ledger` read the ledger API, and boards still on `sample` keep the mock and the badge until their cut-over. `demo.avazal.com` always keeps the mock transport, and one `deploy-web.yml` run deploys both Vercel projects.

**Charlie's manual steps.** Draw the new states (suggestion row, auto-accepted link, linking state, AI linking and auto-accept switches, the Slack channel picker, truncated search with "search older") in Paper.

### Phase 9: ledger deploy, observability and load test

| PR | Owns | Contents |
|---|---|---|
| 9.1 | `infra/server.sh`, `infra/ledger-database.sh`, `infra/deploy-server.sh`, `.github/workflows/deploy-server.yml` | The ledger runs on `avazal-server` (§14, one service). `server.sh` creates the `avazal-ledger-keys` role and its `ledger:*` key-policy statement, lets the server role assume it and read SSM `avazal/ledger/*`, and gives the CI user one deploy policy; `ledger-database.sh` creates once the two DB roles under the grant contract below and their SSM URLs. `ledger_runtime` has DML on `ledger.*`, which includes its OAuth tables `ledger.oauth_client`, `ledger.oauth_access_token`, `ledger.oauth_refresh_token`, `ledger.oauth_consent` and `ledger.verification`, and only `SELECT` on `public.user`, `public.session`, `public.member` and `public.organization`, to resolve the Workspace session and the caller's membership. It has no write on any `public` table, including `user`, `session` and `account`. The deploy migrates `ledger.*` only, refuses, once any ledger migration is applied, every pending migration with a statement outside the additive allowlist in `infra/migrations.sh` (`CREATE …`, `ALTER TABLE … ADD` without an undefaulted `NOT NULL`) unless `packages/ledger/drizzle-ledger/breaking.json` accepts it, so a rollback never meets a schema the previous revision cannot serve. The one server deploy runs the ledger journal, in journal order and as `ledger_migrator`, then re-projects, before it applies the Workspace migrations and updates the service; it checks `healthz/deep` at the new revision on `api.avazal.com` and, once linked, `ledger.avazal.com`, and restores the previous image on any failure. The workspace journal keeps the auth-table migrations |
| 9.2 | Migration compatibility receipt | "Previous revision" is the revision live in production when the receipt is taken, read from the App Runner service, not an arbitrary earlier commit. Its integration suite runs against the new schema in the agent environment, and the receipt (both revisions, schema hash, pass) is recorded in the phase PR. Ledger migrations are expand-only (phase 3), and every later PR that changes the ledger journal records its own receipt the same way. `deploy-server.sh` and `deploy-server.yml` do not check it, because AGENTS.md says tests never gate deploys |
| 9.3 | Telemetry | Spans and log annotations with `deliveryId`, `eventId`, `fireId`, `runId` and `linkJobId`, redacted. Metrics: backlog age per stage, expired leases, DLQ depth, rate-limit hits, usage per org and meter, pending judgements, search truncation rate, human rejection rate per linker version |
| 9.4 | Alerts and runbooks in `docs/runbooks/ledger-*.md` | Alerts on backlog age over 5 minutes, any DLQ row, an org crossing the internal spend safeguard, a 5xx rate above 1%, an open Jev circuit, and search truncation above 1%. Runbooks: replay, source deletion, person forgetting, linker version rollback, rollback |
| 9.5 | Load test in `scripts/perf` | 100 orgs of synthetic data at 1M and 10M, with concurrent ingest, linker and reads across many orgs, cold cache and production-like storage. Measures the §7.2 targets, search truncation and vacuum, plus one backfill-shaped run (100,000 events through the backfill runner with live ingest) for linker lag and recovery time |

**Grant contract (9.1).** Two roles, and the service runs only as the second:

- `ledger_migrator` owns schema `ledger`, every ledger table and `ledger.seq`, and the journal `drizzle.__ledger_migrations`. It alone runs DDL (including `btree_gist`, which needs the database's extension-creating privilege, such as `rds_superuser`) and writes the journal, from `infra/deploy-server.sh` only. Its `alter default privileges in schema ledger` grants the runtime DML on every future table and `usage` on every future sequence, so a migration never needs a follow-up grant.
- `ledger_runtime` has `usage` on schema `ledger`; `select, insert, update, delete` on its tables; `usage` on `ledger.seq` for `nextval`, through the column defaults, but not `select` or `setval`; only `select` on the four `public` auth tables in 9.1; and nothing on `drizzle.*` and no write on any `public.*` table. The running service never migrates and never writes the journal.
- Keys. Today the crypto layer stores wrapped data keys in `public.data_keys` through `DataKeyStore`. The ledger's key role, `avazal-ledger-keys`, covers only `ledger:` scopes, so 9.1 adds a ledger-owned `DataKeyStore` over a `ledger.data_keys` table, migrated by the ledger journal. The runtime needs no access to `public.data_keys`, and a Workspace key can never open a ledger row, or a ledger key a Workspace row.

**Rules.** effect: `Config` for every setting, spans named `Service.method`, `Effect.annotateLogs` with ids only. code-standards: bootstrap and deploy are separate scripts, and the deploy never creates resources. AGENTS.md: `deploy-server.yml` deploys only and runs no lint, test or e2e.

**Exit gate.** The one service is healthy at the same revision on `api.avazal.com` and `ledger.avazal.com`, the alerts fire in a drill, and the §7.2 p95s and T2 are met at the load-test scale. The 9.2 compatibility receipt, taken against the revision live in production at the time, is recorded in the phase PR and passes. Both are hard: recording a miss in this plan waives neither, and a receipt is retaken if the migration or the live production revision changes after it was captured.

**Migration and rollback.** The deploy migrates `ledger.*` only. Ledger migrations are expand-only, and every PR that changes the ledger journal carries a 9.2 receipt against the live revision, so rolling back the service never needs a schema rollback. Migrations are fixed forward. Bootstrap is idempotent, and its resources are deleted by hand only before launch.

**Charlie.** Add the `avazal/ledger/*` secrets, including the Jev key only after the 5b privacy gate; the next server deploy maps them to `LEDGER_<name>`. `ledger.avazal.com` is a custom domain of `avazal-server`, with its validation `CNAME`s and `CNAME ledger` → the service's `*.awsapprunner.com` domain in Vercel DNS for `avazal.com`. Proof: `curl https://ledger.avazal.com/healthz/deep` returns 200 at the same revision as `api.avazal.com`. The web project keeps `LEDGER_API_ORIGIN=https://ledger.avazal.com`.

### Phase 10: launch

No host is retired: the Workspace keeps `www/w` and `api.avazal.com`, so there is no traffic drain, `410` or callback removal.

| Step | Action | Who | Proof | Rollback |
|---|---|---|---|---|
| 1 | Every launch gate below is green | Agent | Checklist with links | — |
| 2 | Every dashboard board reads through `ledger` on `www`. `VITE_LEDGER_API_URL` and `LEDGER_API_ORIGIN` are already set there from phase 8 | Agent | No board shows the Sample data badge after one Workspace sign-in, ledger discovery and MCP OAuth on `www.avazal.com/api/ledger/auth` and `ledger.avazal.com/mcp`, `healthz/deep` | Unset `VITE_LEDGER_API_URL` and redeploy |
| 3 | Create the production "Avazal Ledger" Slack app from `bun run --cwd apps/ledger-api slack:manifest https://ledger.avazal.com "Avazal Ledger"`, so its URLs are on `ledger.avazal.com`, turn on public distribution, and add its secrets to `avazal/ledger/*` (as in phase 4) | Charlie | Slack's URL check passes, and an install into the Avazal workspace records a chosen channel | Turn off distribution |
| 3b | Create the production "Avazal Ledger" GitHub App as in phase 4, with its callback URL on `ledger.avazal.com`, add its app id, private key, client id and client secret to `avazal/ledger/*`, and install it for the Avazal repos ([backfill][backfill] §5.1) | Charlie | A 30-day backfill of the Avazal repo completes and its live merges dedupe | Uninstall the App; the source's live webhook is unaffected |
| 4 | Make Mintlify ledger-first after inventorying inbound links. Workspace guides that are still needed go next to Scalar on `api.avazal.com`, old paths redirect | Agent | A link check over the inventory | Restore the guides |

**Rules.** cloud-e2e: validate on `main` with `healthz/deep` and the dashboard e2e after the switch.

### Phase 11: Workspace triggers move to the ledger

**Goal.** Each Workspace trigger kind becomes a ledger trigger with Slack or GitHub as its source and the agent action replying in Slack, one kind per PR, as recommended in §11.

| PR | Owns | Contents |
|---|---|---|
| 11.1 to 11.4 | One trigger kind each: message, list item, GitHub, schedule | For message triggers, the org first chooses each trigger's channel in the ledger Slack app, and a trigger on an unchosen channel stays in the Workspace. Copy that kind's saved triggers into `ledger.triggers`, switch it per org, then delete its Workspace path: matching, dispatch, starts, try and ticker, GitHub intake, and its `trigger-*` repositories in `packages/ambient` |
| 11.5 | `packages/ambient`, Workspace MCP | Once no kind is left, delete the rest of `ambient`'s trigger code, the Workspace's `packages/triggers` port implementations and its MCP trigger tools |
| 11.6 | `packages/ledger/src/sources/presets/linear.ts` | The Linear preset, as mapping data on the `generic` adapter: role fields with their authors, attachments and relations as writer refs. Linear-ticket cues stay judge evidence. If Charlie pulls Linear forward (4.13, §18.2), 4.13 replaces this row: a `linear` kind with Linear's own scheme, attachments kept as data until the link model decides their trust, and relations deferred ([backfill][backfill] §5.3) |

**Tests.** Each kind's Workspace e2e specs are rewritten against the ledger trigger and pass with the Slack fake. A trigger fires on one path only while its kind is switched. `bun run knip` finds no dead Workspace trigger code.

**Exit gate.** The Workspace no longer imports `packages/triggers`, and the boundary test passes.

**Migration and rollback.** The Workspace `trigger` table stays, read-only, until every kind has moved, so a kind rolls back by switching the org back and reverting its delete. Dropping the table is a `data-loss.json` entry.

**Charlie.** Approve the table drop at the end.

## 17. Launch gates

| Finding | Gate | Phase | Test |
|---|---|---|---|
| B1 | Tokens, codes and refresh tokens don't cross issuers, the Workspace owns the one session and the ledger only reads it, discovery is exact | 0, 8 | `97-two-issuers`, auth integration tests, and the 8.2 proxy e2e |
| B2 | Old Workspace links land on `/w`, auth, OAuth, MCP, callbacks and webhooks are never redirected, and one sign-in serves the dashboard and `/w` | 1 | Redirect spec, `96-mcp-oauth`, sign-in and dashboard e2e |
| B3 | Work survives a kill at every boundary, one fire record, no duplicate replies | 4, 6, 7 | Crash suites, reply-retry test |
| B4 | No cross-org or hidden-intermediate leak | 3 | Policy suite |
| H1 | Slack records only chosen channels, the deletion contract, `ledger:` scope shredding per source and per channel | 3, 4 | Slack source tests, crypto test |
| H2 | Run credential scope, attribution or draft, concurrency and safeguard races, origin filter, leased watcher resumes from its cursor | 6, 7 | Runner suite, capability test, real-Codex receipts |
| H3 | No workspace code in the ledger packages; only `apps/server` composes both (§14, one service) | 2, 9 | Boundary test, Biome fixture, bundle check over `ledger-http.ts` |
| H4 | The ledger journal migrates on its own (additive only, journal order, as `ledger_migrator`) inside the one server deploy, and the old revision runs on the new schema | 9 | `deploy-server.test.sh`, compatibility receipt against the live production revision, recorded in the phase PR as a hard phase 9 exit-gate item (9.2); the one server deploy |
| H5 | Every server-sent link, callback, webhook and discovery URL is listed with its path after the move, and none changes host | 1 | The list in the 1.5 PR and the redirect spec |
| H6 | Raw verify, replay, conflicts, rate limits and source quotas, egress | 4, 6 | Scheme vectors, rate-limit and egress tests |
| M1 | Layers wire, schemas are bounded, contracts round-trip | 3, 5 | Typecheck, round-trip suite |
| M2 | Snapshot cursors, index plans, measured p95 | 3, 9 | Paging test, `EXPLAIN`, load test |
| M3 | Frames shared, controllers app-local | 2, 8 | Screenshots in both apps |
| M4 | Alerts and runbooks exist and were drilled | 9 | Alert drill |
| L1 | Link tier shown, `people:link` enforced, camelCase | 3, 5 | Scope matrix, contract tests |
| L2 | Workspace guides preserved | 10 | Link check |
| T1 | The tail loses 0 commits under concurrent writers, and snapshots pin event versions, links, membership and identity | 3, 4 | Tail, remap and version Postgres tests |
| T2 | Two-step search with the 80 ms box: p95 < 200 ms including the cancellation overrun, truncation ≤ 1% of searches, and "search older" reaches every exact result, never skips a row after a timeout, and on every request moves its boundary or halves its window (down to one day, then the 2,000-row scan) | 9 | Load test at 1M and 10M |
| T3 | Linking gate (§5.3): trusted-bridge precision ≥ 98%, no cross-org or cross-repo joins, no decoy merges, 100% work-item coverage, trust computed on load (no text cue trusted; a structure rule only through a unique owner-set key, with no measured failure on a held-out split), every rule, key and signal naming rows that exist, auto-accept only with a valid gate receipt per gate unit, the scored rule and producer and for the relation Choice the chosen relation (rule, chosen relation, population hash over the whole model except its version and receipts, plus the candidate stage, producer and model version; ≥ 200 random real labels; recomputed lower 95% bound ≥ 0.97; logged run), checked when the link model loads, otherwise `inferred` with confidence, results per rule and per scenario, scored on exact canonical edges through committed label maps, `currentView` order-independent, pair blocking | 4b | Eval suite and §5.4 tests |
| T4 | Triggers follow bridges only, and `auto` links only when opted in, through one view per trigger across membership, lifecycle, run context and claim, keep fire identity across merge and split, fire once per cause, fire on confirmation for triggers that ignored `auto` in either arrival order, fence or compensate only when the one support check fails, at the matcher, the claim and a replay alike, re-arm a `fenced` (never claimed) fire to send once, send a claimed `not_sent` fire again only by explicit replay, suppress only restorations of a claimed and compensated fire by its satisfying event and support history, and never re-fire after a judge outage | 6 | Trigger and outage tests |
| T5 | Jev stays off until the subprocessor is listed and ZDR confirmed, and prompts carry no raw emails | 5b | Setting test, prompt snapshot test |
| S1 | On a real Slack workspace: a chosen channel made private and the bot removed from a chosen channel are handled as §8 says, thread replies backfill with the bot token across pages, a delete during a backfill stays deleted, and the history rate limit the Avazal workspace actually gets is recorded before `SLACK_TIER` changes | 4 | Real-Slack receipts in the phase PR |
| LIN1 | Only if 4.13 lands: on a real Linear workspace, an issue, a state change, a comment and a GitHub attachment arrive live and through backfill, the reader's payloads for the live-received issue, comment and attachment map to the same logical ids (a `backfills.replay` dry run), and whether a retried webhook carries a fresh `webhookTimestamp` is recorded | 4 | Real-Linear receipts in the phase PR |
| C1 | The commercial-distribution rule in §8 ("Commercial distribution needs Slack's authorization") holds until Slack authorizes it by a Marketplace listing or a partner agreement | 10 | Beta-flag test, plus the listing approval or the signed agreement |

## 18. Risks, decisions and what is unverified

### 18.1 Risks

| Risk | Owner | Mitigation |
|---|---|---|
| A Better Auth upgrade changes how the plugin `schema` option maps tables | Agent | Pin the version. `97-two-issuers` runs on every auth upgrade |
| Codex ignores the idempotency key or changes its API | Agent | The capability test blocks selection. Capy becomes the fallback once 7.6 passes |
| A provider console step is missed and connections break | Charlie | No Workspace URL changes host. The only console steps are phase 9's `ledger.avazal.com` and phase 10's ledger Slack and GitHub apps (plus the Linear webhook and key if 4.13 lands), each with its proof |
| Slack's terms or a customer objects to full text | Charlie | Per-channel choice with an in-channel notice, the deletion contract, no model training on Slack data (§8, Slack). A pointer-only mode would be a new decision, not built for launch |
| Slack's API terms forbid commercial distribution (paid, freemium, or free but connected to a paid product) without a Marketplace listing or a partner agreement, and a listing needs 10 active workspaces and up to 10 weeks of review | Charlie | Gate C1 and the rule in §8. A narrow bot-only app built to pass review, submitted as soon as 10 workspaces are active |
| Backfill before the listing is slow (one history call a minute, 15 messages each) | Agent | A 7-day default, the estimate shown before confirming, progress after. Live capture is unaffected |
| Sources backfilled out of order lose key mentions: a key resolves only to a subject first seen by the event's time, and an unresolved key writes nothing | Agent | The settle pass on `avazal.batch.completed` (4b.2, [backfill][backfill] §7) |
| Live keys on mutable fields (GitHub `reopened`, Linear state and assignee changes) can't be reproduced by an API reader | Agent | Backfill windows end where live capture began, so the two never read the same event; replays reuse stored pages |
| Spend runaway from loops or fan-out | Agent | Origin filter and depth cap, run concurrency and cool-downs, and the internal spend safeguard with its page (§11) |
| Renames break the desktop release or Vercel builds | Agent | 2e is its own PR, with a preview build and a desktop dry run before merge |
| Shared auth tables migrate under the ledger | Agent | Only the workspace deploy owns them, plus the compatibility test |
| Search: an old-but-common term absent from the newest 2,000 rows was observed at 150–206 ms with a 120 ms box (not a bound). How far the decided 80 ms box overruns, and how often it truncates as history grows, is unmeasured | Agent | "Search older" pages losslessly in date windows, with a bounded row-scan fallback; the load test at 10M (T2); the ClickHouse trigger in §7.3 |
| The linker falls behind a saturated hot org (1.0–1.8k link rows/s against 4.6k needed; a backlog of 14,200 events after 10 s with 2 writers, 24,800 with 4) | Agent | One batched write per catch-up; backfills in larger batches; linker lag alerted in the load test |
| Linking precision on real traffic is unknown, and the lab corpus and the linker's hard set are synthetic | Agent | Suggestions for `inferred`; auto-accept only above high fixed bars, behind the eval gate and the per-version stop (§5.3); the human rejection rate per version |
| Identifier-free threads are almost never linked (paraphrase recall 1 of 40) | Agent | Semantics-first candidates: conversation, history, local-embedding and lexical retrieval over cards, people, time and graph signals, with shortlist recall per signal and scenario ([research](linking-research.md)); model-written summaries later, behind their own disclosure |
| Branch names reused in one repo leak false joins (3 trusted in 4,158 events at `d31a54f`) | Agent | Branch-name joins are suggestions only; a commit joins only the PR open on its branch at commit time; reused-branch decoys in the gate |
| The linker runs in memory over a whole org (about 16 KB of process memory per event), which doesn't scale to 10M | Agent | Phase 4b runs it incrementally from persisted indexes on the tail |
| Jev adds cost and disclosure without proven gain | Charlie | Opt-in, off until the privacy gate, the internal spend safeguard and its switch. The design works without it |
| A wrong `extracted` or `asserted` bridge merges unrelated work | Agent | Tier shown on every link, pair rejection splits at once, decoy suite in the gate |
| Same-org writers serialize on the watermark, capping one hot org's ingest | Agent | Measure in the load test; batch appends; per-org rate limits already sit below the measured rate |

### 18.2 Decisions and defaults

**Decided by Charlie (2026-12-04).**

| Question | Decision | Where |
|---|---|---|
| Slack capture at signup | A ledger Slack app in which people choose channels; nothing is recorded by default | §8, Slack |
| How guessed links are used | Auto-accept above a fixed bar, enabled only once it has ≥ 200 held-out labels with a lower 95% precision bound ≥ 0.97, so at launch nothing auto-accepts; `auto` links show as an overlay that never changes work items, and triggers follow them only when they opt in | §4.1, §4.4, §4.5, §5.3 |
| Auto-accept gate unit | Per scored rule and producer (scorer version or judge model id), split by chosen relation for the relation Choice, each unit with its own receipt, replacing per relation class | §5.3, T3 |
| Who adds relations and rules | One shared link model for now, by release; no per-org rows | §5.1 |
| Text cues and Jev | Jev steers: cues ("Fixes ENG-12", ticket keys in branches, URLs) and their provenance are evidence for the scorer and judge, and calibrated confidence decides whether a link is written; the per-unit gate decides only which links become `auto` overlays, and only trusted tiers and human confirmations bridge | §5.1, §6.2 |
| First paid plan limits | None for now. Everything is metered, and everything is kept | §7.5, §11 |
| Search worst case | An 80 ms box plus "search older" | §7.3 |

**Pending Charlie (link model proposal).** Until he decides, the current rule in each row applies.

| Question | Current | Proposed ([link model][link-model]) | Where |
|---|---|---|---|
| May scenario-suite results count toward a receipt? | Receipts need ≥ 200 random real labels | No (recommended): label 200 random `judge-cued` links from Avazal's own org and the first design partners in the first weeks | §5.3, T3 |
| Behaviour changes against `relation.ts` | `refs`, `from` and `reply_to` cluster, `touches` context | `refs`, `from` and `reply_to` context (`reply_to` stored as `replies_to`), `touches` shared, `contains` an alias of `ships` | §4.1 |

**Pending Charlie (backfill proposal).** Until he decides, the current rule in each row applies; the full list and its reasons are in [backfill][backfill] §10.

| Question | Current | Proposed | Where |
|---|---|---|---|
| May Avazal's own Slack, GitHub and Linear data in the ledger be used for linking evaluation, and in what form? | Real labels only for receipts (T3); no in-place eval over backfilled data | Yes, in place, metrics only, with silver labels and his own dashboard decisions; no text, ids or per-event results leave the ledger | 4b.6 |
| The real-data sealed TEST split | None | A time cut at the last 14 days of the first 90-day backfill, opened once by Charlie with a frozen linker version; never the existing sealed v2 split | 4b.6 |
| Where the eval runs | — | An operator-only `evals.run` operation, not a one-off container | 4b.6 |
| Linear before launch | After launch, as 11.6 | A minimal `linear` kind and reader in phase 4 (4.13) | §8, 4.13 |
| Credentials | None for reading GitHub or Linear | A ledger-owned read-only GitHub App he creates; for Linear, a per-source webhook plus a read-only API key now and an OAuth app when a second org connects | 4.12, 4.13 |
| Default depth for GitHub and Linear | — | 30 days (Slack stays 7) | 4.11 |
| A Slack channel's repo or team | Not recorded | An optional admin "Maps to" in the picker, stored as data | 4.11 |
| May linking revisit a thread once it goes quiet, rather than judging each message only by what existed when it was sent? | Judged per thread root after a 2-minute quiet period (§5.1) | Open; evaluation scores later-context judging as its own mode | §5.1, 4b.6 |

**Defaults this plan adopts.** Charlie can change any of them, and none blocks a phase.

| Decision | Default |
|---|---|
| Who `reply` posts as when the owner can't be proven | Save it as a draft for the owner. An Avazal app identity per provider comes later |
| Second harness after Codex | Capy, after 7.6 adds model choice and proves its `requestId` dedupes creates |
| The workspace's Mintlify guides | Keep the connect and MCP guides next to Scalar on `api.avazal.com`, and redirect the rest |
| The Add-source menu and the Chains and People list boards | Drawn in #1218's Paper file. New states for suggestions and AI linking are drawn before phase 8.4 |
| Jev client | Decided: one small workspace-free Jev package, extracted from `packages/ai` in phase 5b.1 and used by both `packages/ai` and `packages/ledger`, with no duplicate. #1221's copy in `packages/ledger` is spike-only, and #1220's proposal to keep it is not adopted |
| Paraphrase recall (1 of 40) | Semantics first: local-embedding and lexical retrieval over cards, conversation and history signals from phase 4b, as #1240 adopted local embedding; model-written summaries and HyDE only behind their own disclosure (§6.6) |
| The AI linking setting | Off and unavailable until typesafe.ai is listed and ZDR confirmed, then admin opt-in |
| Identity auto-apply | Verified only |
| Work close rule | Ticket done, else all `part_of` PRs merged or closed. `settled` follows pending judgements |
| MCP tool rename | `chain` becomes `work` before launch |
| What happens when a fire's cause is retracted | When the support check fails (§4.5): for a fire whose dispatch outcome is `sent` or `unknown`, or that is claimed with no outcome yet (counted as `unknown`), write a `compensate` row and append `avazal.trigger.compensated` for a trigger or the UI to act on; a `not_sent` fire needs none. Nothing reverses an external effect automatically |
| Linking gate bars (§5.3) | As proposed there |
| Batching Jev | None: one candidate pair per call. Revisit only with per-shape calibration |
| Slack details | A separate "Avazal Ledger" app; admins choose channels unless the org allows members; 7-day backfill; 30 days from uninstall to shredding (a product choice); no private, shared or DM conversations in v1; only for our own workspaces and orgs that pay Avazal nothing until Slack authorizes commercial distribution (C1) (§8, Slack) |
| Internal spend safeguard | $10 per org per day on fit checks and Jev by default, with an operator override per org (`usage.safeguard_usd`), never shown to orgs (§11) |
| Link model | Relations, roles, patterns, join keys, cues, signals, Nouls and rules are one versioned data file read by one engine, the UI, MCP, search, triggers and the eval; a new source or use case adds rows, not code; one shared model, no per-org rows yet ([link model][link-model]) |
| Auto-accept bars | `cluster` 0.97, `shared` 0.95 (unused today: the scorer never emits `ships`), `context` never, carried on each scored rule by its relation's behaviour; `inferred` with confidence until a rule's lower 95% bound is ≥ 0.97 over ≥ 200 random real labels, per gate unit; nothing at launch; stopped by the reject rate or a sampled weekly review; the org switch on by default (§5.3) |

### 18.3 Still unverified

- **Verified by the auditors.** Both Sol and Opus passed these heads, but they reproduced different things. The linker at `d31a54f` (docs at `e29036f`): the three rejection and org-scoping fixes (exact-form suite 16/16; small probes and tests only, not at scale), the other §5.4 statuses, per-tier precision and recall, chain reads with linker rows (Sol warm; Opus about 2× slower on its machine, linker rows adding at most about 20%; no membership rows in either), and the 270 Jev calls ($0.01034, confirmed by Opus). The data model: the 10M search (33.047 ms loaded worst, 35.3 ms idle on a rare term; 29.282 s today's query) and the 206 ms forced-broad case from the committed results; two independent 1M reruns that reproduced the speedup and id parity (Sol 14.23 against 157.91 ms, Opus 34–35 against 185 ms, beside the owner's 31.57 and 183.39 ms), 50 of 50 forced common and broad truncations, and a 151–157 ms forced case. Sol's rerun also reproduced the `LISTEN`-first tail losing 0, the pinned snapshot holding while the live view changed, and the trigger run (3 fires, 3 compensation rows, 0 further fires on replay or re-assert). On the data model Opus reran only the 1M search; it checked the trigger run, the tail and work-id agreement against the committed results, and did not test the pinned snapshot.
- **Owner-measured, audit pending †.** The data model's other numbers at `81589c8`: the 9.9 ms timeline, 3.5 ms merge, the 13.6 ms and 18.0 ms trigger latencies, work-id agreement on 123,757 subjects, ingest under the lock, and the 11 s rebuild.
- **Single bench runs, no tests.** #1220 adds no tests (the ledger package runs 11/11 with Postgres, 6 pass and 5 skip without a DB). Tail interleaving (`LISTEN` ordering), link re-assertion, trigger fire and compensation, snapshot remap and work-id stability were each shown once in a bench. Their tests are listed in phase 3 (tail, re-assertion, snapshots), 4b (work ids) and 6 (fires and compensation). The search figures are one run per size.
- **Not at scale.** The linker's rejection and org-scoping fixes are proven on small probes and tests only.
- **Spike-level, not built.** One `ledger.seq` for everything is a requirement phases 3 and 4b must prove: #1220 keeps separate sequences, and its lock evidence is a probe on a scratch table with an advisory lock plus a throughput run on a rolled-back watermark. The `avazal.trigger.compensated` event and the durable trigger cursor have no bench. Still open for the store: the search basis (missing from `event-row.ts`), matcher order (no regression test yet) and identity remap paging (a spike probe only).
- **Did not reproduce.** The unlocked tail baseline's 4 lost commits; Sol's rerun lost none, so it is not cited as a deterministic failure. The ingest rates with the linker are ingest while it falls behind (a 14,200-event backlog after 10 s with 2 writers, 24,800 with 4), not sustained linked throughput.
- **Not fully recorded.** One aborted linker run's Jev spend is unknown, with no hard bound, so every dollar figure is a synthetic estimate rather than a ceiling. The 209 paired batching scores weren't kept, only their aggregates.
- **Not independently reproduced.** Opus's search variant timings (4.3 / 19.5 ms and 90 ms) came from one auditor.
- **Not rerun.** The lab's results apply to linker `4a002ae` only. Its scenario scores, decoy failures, identity holdout, cost estimates, and the live Jev and 1M findings were not rerun on the final linker or data model, so neither the rejection fixes nor the shared seq state is yet shown to close the native-versus-projection gap end to end.
- **Never exercised by the lab.** Concurrent spend reservation and cross-org batching: the lab's campaign was one org, one group and serialized, so these are a gap of their own, not a rerun to do.
- **Not measured at all.** The decided 80 ms search box and "search older", the precision of `auto` links above 0.95 (the §5.3 bars are set without that evidence), checkpoint stalls and GIN maintenance under write load, chain, timeline, work and trigger reads at 10M (estimates; only search was measured there), chain reads over `edges` with linker and membership rows, many-org concurrency, cold cache, retention vacuum, edge as-of ranges on their own, encryption overhead, the cost of sealing, real adapter verification, incremental linking, the open-work-items judge lever, a cheaper-model (Haiku) comparison, Jev latency and quality on real data, real-traffic calibration, extraction and identity quality on real payloads, and the per-1k cost on real traffic.
- **Not confirmed.** TypeSafe retention and ZDR on our account.
- **Slack, from docs only.** Nothing in the Slack design has run against Slack; the scopes, events and limits come from Slack's docs (§8, Slack). Unconfirmed, and gated by S1 where launch depends on it: which signal a bot with only `channels:*` scopes gets when a channel goes private (likely `channel_not_found` or `missing_scope`, hence failing closed), whether `channel_left` reaches a removed bot (hence the `not_in_channel` handling), reply backfill with a bot token, whether the app's own development workspace counts as internal and keeps the old history limits, the Enterprise org-wide install and routing, including which error shows the app was removed from one workspace, and the backfill time estimate.
- **Lab-only limits** that the production design must not inherit. The projection uses a looser schema, ignores producer work items, trusts extracted grouping edges (in the decoys each mode emitted three false-positive edges: two non-grouping mentions and one grouping edge from a recycled branch), blocks only the exact relation, pages on a lab-local revision, and finds asks with a regex after the last commit.

## 19. Audit resolutions

An independent GPT-6.2 Sol (xhigh) audit of `00df9166b` raised 16 findings against the previous plan, and none reversed a decision. All 16 are resolved here: B1 (OAuth isolation, §12, phase 0), B2 (cutover and rollback, phases 1 and 10), B3 (leased handoffs and idempotent effects, §2, §11, §13), B4 (one visibility policy, §2), H1 (Slack eligibility, deletion and key scope, §7.6, §8), H2 (agent credential, attribution, budgets, loops and watch, §11), H3 (boundary, §14), H4 (ledger deploy and migration authority, phase 9), H5 (cutover matrix, phase 1), H6 (intake verification, replay and egress, §8), M1 (layer wiring and bounded schemas, §3, §13), M2 (sizing, cursors and retention, §7), M3 (shared frames, §14), M4 (gates mapped to tests, §17), L1 (link labels, scopes and casing, §4, §10, §12) and L2 (docs retirement, phase 10).

The later cross-model audits (GPT-6.2 Sol and Claude Opus 5.5) of the spikes changed this plan in four places: the live tail order (§7.4, audit `sc_026f2b701e1f42948b2bd0cb5764ff605ba40dea7a2861d7093934627171cc15`), the search shape and its budget (§7.3, audit `sc_85956a5b0b6bb4d773442d2fd12d04d1f566aedf15dcd00d7aa9d3034756719c`), the linker blockers (§5.4, audits `sc_3467019ee292e810e5a0683ae79e57802df13da9cf2152eaaa6f50090fe3f09d` and `sc_afa886c4c79bd1f27afed8b077715e54e3fb35176a35eba54696b12e3d968e9e`), and the reading of the lab and of Jev batching (§0, §6, audits `sc_80b154259c8f72e1fd729f675dae5434f54ab2f8282d1c8b4bf0488614cdc283`, `sc_cac427d6474cfacdc3f452b93f6f5f50d71ec41945468050a01706ebbcfd528a`, `sc_56cdd4e2b61bc61d49f73a86f04278be2b6d46a13efd730500d9ad1cd1678458` and `sc_bbf6915a871449425efdc7791e2b8c5eb7f5e0f0fe234bd86a4d612843be7864`).

Both audits of `c758059`, the head that applied Charlie's four decisions, failed it (Sol `sc_a6244cb2180a6c4702cd6fa577b48c5be3498cb0379294bd64f8b75337cba812`; Opus `sc_54edb26604e28a521dab31b50882ba48eb10297f1a6366f5a502d0c4067ffe6f` and `sc_2a5cc3340c4f3cf884e7e672d8b80f094463ce62cffeb6a41abed4531600326a`), and every finding is fixed here, none rejected. `auto` links no longer bridge: they are an overlay that never changes work items, and each trigger evaluates one view, with fire identity kept across merges and splits and confirmation firing triggers that ignored `auto` (§4.1, §4.4, §4.5, §5.3, T4). Auto-accept needs ≥ 200 held-out links and a lower 95% bound of 0.97 per class, so it starts review-only, the fake-judge-heavy 98.5% is labelled as such, and a sampled review backs the stop rule (§5.3, T3). Slack deletes leave durable erasures that every writer checks, writes are fenced by generation, access loss fails closed, and real-Slack receipts are gate S1; commercial distribution waits for Slack's authorization (gate C1), and the bulk-export, Slack Connect and uninstall readings are stated (§8, Slack). "Search older" is lossless and always progresses (§7.3, T2), and the spend safeguard has a per-org override (§7.1, §11).

The re-audit of `2a0eddc` passed with Opus and the evaluator and failed with Sol (`sc_25ddd8fe1a8991953e5d02d1bda48481dc85695baee13f4af96d4b872ef166d0`); all of it is fixed here. The erasure fence now runs before any raw payload is stored, on one row lock shared with the delete (§8, Slack). Compensation is one rule, applied only when no path in the trigger's view still satisfies the predicate, and confirmation is the ordinary transition rule, with both arrival orders tested (§4.5, phase 6, T4). The commercial rule is stated once in §8 and referenced by C1. The launch framing says every auto-accept class starts review-only (§0, §18.2), linked anchored items are evaluated as one group by opted-in triggers (§4.4), and `work.get` returns overlay members (§10).

The re-audit of `b61aecc` failed with Sol (`sc_7d3803502466ffccef317a5ef42dd1bd194c9f1f4295c137361d56d30f31c487`) and Opus (`sc_6a834fc8b7e2e8c08ec1ed4781544c20cdd83cdaac18e51e1c15ca5e5661f38f`) on one point: the claim and the DLQ replay still fenced on any lost key. The matcher, the claim and the replay now run one support check, defined once in §4.5, which keeps the cause version strict and re-checks stale support in the current view rather than waiting for the matcher (§8, §13, phase 6, T4). Opus's low items are stated: a compensated opted-in fire stays compensated when its row is later confirmed (§4.5), and the Slack door's lock wait is bounded so it still answers in time (§8, Slack).

The re-audit of `185bee3` failed with Sol (`sc_483a757320b93c32235aa53ef15be868683e7709ba27b97381cc200b0746a5a1`) and Opus (`sc_302fe246fd42175351fc2be8f7d8c7b2c4941f8e2c5243720d6c917777bfaa8d`) on two contradictions that edit introduced; both confirmed the shared support check. Slack deletes now follow one purge contract: tombstone, generation and a durable wipe job in one short transaction, every reader hiding the text at once, and an idempotent, swept wipe, with a crash-gap test (§8, Slack, §13, phase 4). A confirmation that restores a fenced or compensated fire is matched by restoration identity, its cause or its recorded support, and suppressed in both arrival orders (§4.5, phase 6, T4).

The re-audit of `a97ef36` failed with Sol (`sc_ebe259550d91eda136fd24621dbe2ea86176e82a8032b59b27325216d3b307c9`) and Opus (`sc_6531b3cbfe5bea6a72bd83fe4c7f745be248938b2fedfc5748d9bf4aa536c2e0`); both confirmed the message purge and the direct reconfirm cases. Restoration identity is now scoped and keyed: only a claimed and compensated fire suppresses a restoration, matched on its satisfying event and an append-only support history, while a `fenced` fire is re-armed to send once and a new deploy fires for itself (§4.5, §7.1, phase 6, T4). The purge contract locks the source row, then the target row, in one order, so a source with no targets is fenced too (§8, phase 4).

The re-audit of `01e3908` passed with Opus (`sc_56af483b339e70cfbd3a34aacbc4456b3a3c897d2bf5672fc36ed5f3fb1b88e6`) and failed with Sol (`sc_f29ed154ad2f7b3c2cdaff3618f1e1e2d88b0a6e041e873aec290e5e84c7ab26`). The lineage lookup only finds fires and Restoration identity decides, so a never-seen link fires fresh; `fenced` means refused at the first claim, and a claimed `not_sent` fire sends again only by explicit replay (§4.5, §13, phase 6, T4). Phase 3's crypto change is behaviour-neutral for the Workspace and the KMS grant moves to 9.1, and phases 4 to 8 build beside the move while their exit gates wait on staging (§7.6, §16).

The re-audit of `d20c7c9` passed with Opus (`sc_886c66bf056ff0b2b99dddce60a60a11767a3dfdc6cc6727c9d973a9fefdbd80`) and failed narrowly with Sol (`sc_a73584bd98ae0af831545a4c6c0f7ee8f45609847f48046066fbb8ebee2bef70`). A restoration is now suppressed when its cause is the cause of, or in the support history of, any claimed and compensated fire on the same satisfying event, so a link returning after a second fire is still suppressed (§4.5, phase 6). Only the exit gates of phases 4, 5, 6, 7 and 8 wait on staging; 4b and 5b gate locally (§16). Opus's wording nits are fixed: `fenced` means never claimed, and the 4.5 replay is a new claim under the support check (§4.5, phase 4).

The re-audit of `5169150` passed with Opus (`sc_9bff65f27e018733431f1a23d8c3504bb1b07dea80694daa3e751134697fc1b3`) and failed with Sol (`sc_9873dd36e50878082bb6818c36e6b9b430d42331490384c7a615c5e6320d1882`) on one conflict from merging `main` (#1223): Vercel no longer builds branch previews, so the 2e PR deploys its preview by hand with the Vercel CLI for the phase 2 gate (phase 2). Opus's precedence note is stated: on one satisfying event, a `fenced` or `pending` fire with the incoming cause is handled before any compensated-history suppression (§4.5).

The re-audit of `fa03a5a` passed the precedence rule with both auditors and failed the preview receipt with Sol (`sc_136fe401fa5482d3471c76a86bffe2844e86e508214adf50533a48ae5dac847d`) and Opus (`sc_895339ccc092f74979e1de19aae7214553de76647a4f0efb1694d58d448bb43e`): a CLI deploy with the project's settings builds the old Root Directory and skips the ignore script. Charlie, or a scoped token from Charlie, now builds the preview from the repo root with a local-only root override and runs the renamed ignore script, and the first `main` deploy after the dashboard switch proves the project setting (phase 2).

The audit of the one-site plan at `ef4df59` (#1245) failed with Sol (`sc_a9432dc229d0ec8c24b62d63350903a6fc9543a98342fda84b6ef7383aa1c6c7`) and Opus (`sc_12c072e58a2772e8865a5602a9a33dce96144da0d5f5df021cbf8e1f3547f2d8`), and every finding is fixed here. Workspace settings move to `/w/settings/*`, and the dashboard's settings paths are the only old paths that don't redirect. `/?error=…` stays on `/`, the unsuffixed protected-resource URL and its aliases are kept, `/w/v/<id>` redirects to `/w/w/v/<id>`, and the dashboard-only `/settings/{general,people,data}` are not redirected in 1.5 (§14, phase 1). The Workspace owns the session, the ledger only reads it, the dashboard keeps it alive through `/api/auth/get-session`, and every ledger proxy strips `Set-Cookie` (§12, B1). Only the ledger issuer has a single audience, the Workspace aliases are unchanged, the ledger keeps its codes in `ledger.verification`, created by a new additive entry in its journal, and `ledger_runtime` only reads `public` auth tables (§12, 9.1). The 1.5 rollback reverses named routes, not a `/w/*` wildcard. 0.2b reworks #1242's ledger auth, and 0.4 adds the ledger auth routes in `apps/web` as their own routes. The browser session proof moves to 8.2, B2 is phase 1 only, and H5 is the 1.5 link list (phases 0, 1, 8, §17).

## Appendix A. Evidence map

| PR / branch | Head | What it holds | Status |
|---|---|---|---|
| #1217 `hoplite/himera-3243bb3a--ledger-api` | [`a6dd6e7`][spikes] | Standalone Effect ledger on Postgres (`packages/ledger`, `apps/ledger-api`): store port, four reads, append, trigger CRUD, OpenAPI and MCP from one schema. Benches at 100k and 1M: reads, chain strategies, fan-out, index alternatives, writes, concurrent search, trusted traversal precision, the P0 deploy predicate | Final, closed unmerged (branch kept, so SHA permalinks hold) |
| #1221 `hoplite/ledger-linking` | [`e29036f`][linking] | [`linking.md`][linking]: research, design, confidence options, the Jev cost model, scenarios, the hard-set results and the audit before/after table. The linker in [`packages/ledger/src/links`][linker] (extraction, blocking, scoring, Jev and fake judges, budget and cache, revision, membership, identity), the hard set in `bench/fixtures/linking`, and the eval, audit, 100k-fixture and real-Jev runs in `bench/linking` | Final, closed unmerged (branch kept, so SHA permalinks hold). `e29036f` is a docs-only cost-basis fix on `d31a54f`. Verified by Sol and passed by Opus. The lab's results are on its earlier head `4a002ae` |
| #1220 `hoplite/selinous-afc8defe--ledger-data-model` | [`c03132f`][dm] | Data model v2: [DDL][dmsql], the `data-model-*` benches for links, reads, triggers, search and tail at 1M, the scenario rows, and the confidence options. Stacked on #1217 `a6dd6e7` | Final, closed unmerged (branch kept, so SHA permalinks hold). `c03132f` is a docs-only change on `81589c8` that labels the spike-level and open items, the test count and the 10M worst case. Sol reproduced search, tail, snapshot and triggers, and Opus passed it; the rest is owner-measured. No tests added (ledger package 11/11 with Postgres, 6 pass and 5 skip without a DB). One seq, the compensation event and the trigger cursor are spike-level designs. The lab was not rerun on it |
| #1219 `hoplite/lilaia-1ddb3f4c` | [`721b2dc`][lab] | Scenario lab: cases A to H at 100k and a 1M sample, four modes on the pinned linker, the identity holdout, metered Jev usage and the cost estimates. Results JSONs in `packages/ledger/scenarios/results` | Final, closed unmerged (branch kept, so SHA permalinks hold) |
| #1218 (merged) | [`8177c55`][web] | `apps/ledger-web` on a mock transport, with the Paper-parity suite | Merged |
| Shared audit evidence | — | `sc_026f2b701e1f42948b2bd0cb5764ff605ba40dea7a2861d7093934627171cc15` (tail gap), `sc_85956a5b0b6bb4d773442d2fd12d04d1f566aedf15dcd00d7aa9d3034756719c` (1M search rerun), `sc_3467019ee292e810e5a0683ae79e57802df13da9cf2152eaaa6f50090fe3f09d` and `sc_afa886c4c79bd1f27afed8b077715e54e3fb35176a35eba54696b12e3d968e9e` (linker probes at `72cfee6`), `sc_bbf6915a871449425efdc7791e2b8c5eb7f5e0f0fe234bd86a4d612843be7864` (Jev batching), `sc_80b154259c8f72e1fd729f675dae5434f54ab2f8282d1c8b4bf0488614cdc283`, `sc_cac427d6474cfacdc3f452b93f6f5f50d71ec41945468050a01706ebbcfd528a` and `sc_56cdd4e2b61bc61d49f73a86f04278be2b6d46a13efd730500d9ad1cd1678458` (lab reproduction), `sc_087b4438048179c0b8a5f9a58c47dd886679d6249d2031d8d0114207965acdbc` (data-model search and tail), `sc_8f899fd07b4155c772eeb2f2b55718b961b659679bf9cf96a6c04fc25db04437` (lab final), `sc_9aab31bb22f5b128f84360e6ec88e1d17717a9cd2aa301e1ca4e3f1a1609f45e` (linker 100k fixture and real-Jev sample) | Swarm context |

[spikes]: https://github.com/charlietlamb/avazal/blob/a6dd6e7c648e358f484467c7081d8d5ff5c3c1c1/docs/ledger/spikes.md
[linking]: https://github.com/charlietlamb/avazal/blob/e29036f0c8ce5d6ca66b1a902dcedfd8f67ff4a7/docs/ledger/linking.md
[linker]: https://github.com/charlietlamb/avazal/tree/e29036f0c8ce5d6ca66b1a902dcedfd8f67ff4a7/packages/ledger/src/links
[dm]: https://github.com/charlietlamb/avazal/blob/c03132fad0cd5d880fd519c6d30478d39a0e9395/docs/ledger/data-model.md
[dmsql]: https://github.com/charlietlamb/avazal/blob/c03132fad0cd5d880fd519c6d30478d39a0e9395/packages/ledger/bench/data-model-schema.sql
[lab]: https://github.com/charlietlamb/avazal/blob/721b2dc61ec87262d9b0d2d1c7b25b9374c669bc/docs/ledger/scenarios.md
[web]: https://github.com/charlietlamb/avazal/tree/8177c55688e1d2364b871a7bf2c03d5a070ed199/apps/ledger-web
[link-model]: link-model.md
[backfill]: backfill.md

[sl-events]: https://docs.slack.dev/apis/events-api/
[sl-history]: https://docs.slack.dev/reference/methods/conversations.history
[sl-join]: https://docs.slack.dev/reference/methods/conversations.join
[sl-leave]: https://docs.slack.dev/reference/methods/conversations.leave
[sl-oauth]: https://docs.slack.dev/authentication/installing-with-oauth
[sl-home]: https://docs.slack.dev/surfaces/app-home
[sl-multi]: https://docs.slack.dev/reference/block-kit/block-elements/multi-select-menu-element
[sl-changed]: https://docs.slack.dev/reference/events/message/message_changed
[sl-deleted]: https://docs.slack.dev/reference/events/message/message_deleted
[sl-private]: https://docs.slack.dev/reference/events/message/channel_convert_to_private
[sl-joined]: https://docs.slack.dev/reference/events/member_joined_channel
[sl-left]: https://docs.slack.dev/reference/events/channel_left
[sl-org]: https://docs.slack.dev/enterprise/organization-ready-apps
[sl-rate]: https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps
[sl-rate-faq]: https://docs.slack.dev/changelog/2025/06/03/rate-limits-clarity
[sl-limits]: https://docs.slack.dev/apis/web-api/rate-limits
[sl-review]: https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide
[sl-terms]: https://slack.com/terms-of-service/api
[sl-recap]: https://slack.dev/changelog-recap-april-june-2025/
