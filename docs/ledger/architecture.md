# Event ledger: architecture

Draft, 2026-12-04. Checked against `main` at `9700f05`. Replaces Brain v1 entirely. Docs only: nothing here is built yet. The competitor survey is `docs/ledger/landscape.md` (separate thread).

## 1. The ledger

Avazal records everything that happens in a company as one append-only list of events: Slack messages, GitHub PRs, reviews and merges, Linear tickets and status changes, Capy sessions, deploys and AWS changes, and later budgets and usage. Every event names who it involves, where it came from, what kind of event it is, and the thing it is about. It can also point at earlier things, so a ticket, the session that worked on it, the PR, the review, the merge and the deploy line up as one chain. There is no graph store and no derived "knowledge": the log is the source of truth. Two things read it. Agents ask it questions through Avazal's MCP server and API ("what's Charlie working on today?", "has that shipped?"). Automations run when matching events arrive. The web app is the way in. The desktop and Slack app stays, maintained in the background, and Slack becomes a later output channel.

```mermaid
flowchart LR
  subgraph Sources
    S[Slack]; G[GitHub]; L[Linear]; C[Capy sessions]; D[Deploys]; A[AWS]
  end
  Sources --> W["Webhooks + reconcilers<br/>(store delivery, enqueue)"]
  W --> N["Normalize job<br/>toLedgerEvents()"]
  N --> E[("ledger_events<br/>Postgres, sealed payload")]
  I[("person_identities")] -.resolve.-> Q
  E --> Q["Query API + MCP<br/>people · timeline · chain · search"]
  E --> T["Trigger matcher<br/>filters → fit → dispatch"]
  Q --> O1["Claude Code, Cursor,<br/>Slack agents"]
  T --> O2["Runs → replies<br/>(Linear comment, DM, Slack)"]
```

## 2. Data store: Postgres

**Recommendation: one partitioned, append-only Postgres table in the existing database.** Don't use ClickHouse for the MVP.

| | Postgres (partitioned, append-only) | ClickHouse (self-run or Cloud) | Tinybird (managed ClickHouse) |
|---|---|---|---|
| Fits Drizzle, Effect, KMS sealing, queues and workers | Yes, as is | No: new client, new migrations, sealing reimplemented | No: HTTP ingest, data leaves our AWS and KMS boundary |
| Exactly-once append and trigger fan-out | `on conflict do nothing` in the same transaction as the job | `ReplacingMergeTree`, deduplicated eventually, not on insert | Same as ClickHouse |
| Querying sealed payloads | Not possible; envelope columns only | Not possible either, so its columnar speed only helps the plaintext envelope | Same |
| Scale it handles comfortably | Hundreds of millions of rows with monthly partitions and `(org, …)` indexes | Billions | Billions |
| Later in-customer-cloud deploys | Already part of our stack | A second stateful system to ship | Not possible |

Sealing settles the choice. Payloads are encrypted per organization with `sealed(...)` (`packages/db/src/schema/crypto/columns.ts`, keys in `packages/crypto`), so no database can filter or aggregate on their contents. Anything we query on must be a plaintext envelope column holding ids, types, timestamps, subject keys and refs, never text. Free-text search reuses the existing HMAC blind index (`searchTerms`, `packages/crypto/src/blind/blind-index.ts`), the same way chat messages are searched. Matching on content (an AI fit check, or "mentions the outage") decrypts in the worker. ClickHouse's strength is scanning large columns, but the columns that matter here are ciphertext, so it would gain us little at MVP scale.

Layout: `ledger_events` is range-partitioned by month on `occurred_at`. It has indexes on `(organization_id, actor_key, occurred_at)`, `(organization_id, subject, occurred_at)` and a GIN index on `ref_subjects`, plus a unique key on `(organization_id, source, dedupe_key)`. Retention drops whole partitions, and deleting a tenant destroys its data key (crypto-shredding).

**When to switch:** add ClickHouse as a derived read model fed from Postgres by CDC, with Postgres staying the write of record, once any of these happens: an org passes about 500M events, timeline p95 stays above 500ms after index tuning, or budgets and usage need cross-source aggregates over plaintext numbers that Postgres can't serve interactively.

## 3. Event envelope

```ts
type LedgerEvent = {
  id: EventId;                  // "evt_…", ours
  organizationId: string;       // tenant
  occurredAt: Date;             // provider's time
  receivedAt: Date;             // our Clock
  actorKey: ActorKey | null;    // "github:user:583231"; resolves to a person (§4)
  source: Source;               // "slack" | "github" | "linear" | "capy" | "deploy" | "aws"
  sourceId: string;             // the connection: Slack workspace, GitHub installation, Linear org, AWS account
  type: string;                 // "<source>.<object>.<verb>", e.g. "github.pull_request.merged"
  subject: SubjectKey;          // the thing it's about: "github:pr:<repoId>:42", "linear:issue:<id>"
  refs: readonly Ref[];         // earlier things it points at (§5)
  dedupeKey: string;            // unique per (org, source): delivery or event identity
  payload: Sealed<unknown>;     // provider payload, trimmed; decrypted only for authorized readers
};
type Ref = { subject: SubjectKey; rel: "fixes" | "from" | "contains" | "replies" | "mentions"; basis: "explicit" | "derived" };
```

`type` and `subject` come from a closed registry per source (an Effect Schema union), so filters and triggers never parse strings. Titles, bodies, names and emails go only in `payload`.

## 4. Identity

**Recommendation: events store the source account (`actorKey`). A `person_identities` table maps it to a person at read time.** The ledger is never rewritten, so a mapping added next week also covers last month's events.

- `people(id, organization_id, member_id?, name sealed)` holds one row per human. People who aren't members (contractors, customers) still get a row.
- `person_identities(organization_id, actor_key unique, person_id, basis)` maps accounts, with `basis` one of `oauth`, `email` or `admin`.
- Seeding: Slack accounts from `chat_members` and the existing Better Auth `account` rows; GitHub when a member connects GitHub in the web app, or from installation members by verified email; Linear from its users API by email; AWS by mapping SSO or IAM principal ARNs by email, otherwise by admin. Email matches are proposals. Anything ambiguous stays unmapped and appears in Settings → People for an admin to confirm. Never match on display names.
- When an agent says "Charlie", it calls `people(query: "Charlie")`, which uses the blind index on names inside the caller's org. "me" is the API key's member. If more than one person matches, the tool returns the candidates and the agent asks the user. It never guesses.

## 5. Linking

**Recommendation: refs are subject keys written onto the event at ingest. Chains are found with a bounded query, not a graph.** Refs point at subjects, not event ids, so they still work when events arrive out of order or the earlier event was never seen.

Refs come from deterministic parsers only, run in the normalize step:

| From | Ref | Rule |
|---|---|---|
| PR opened or updated | `fixes linear:issue` | Linear key in the branch, title or body (reuse `domain/links/explicit.ts` and `IssueTeams`) |
| PR opened | `from capy:session` | Session link in the PR body (today's `SessionLinks` / `linkedSessionsIn`) |
| Capy session | `from linear:issue` | The run's source ref, when a ticket started it |
| Merge | `contains github:commit:<sha>` | Merge commit sha |
| Deploy | `contains github:commit:<sha>` (each) | Commits listed in the deploy payload |
| Slack message | `mentions` any URL or key above | Same parser as PRs |

`chain(subject)` is a recursive CTE over `subject` and `ref_subjects`. It is capped at depth 6 and 500 events, and returns rows in time order. Deploys join to merges through a shared commit subject, so nothing has to be patched afterwards. Brain v1's model-guessed "same thing" links are dropped; add them back only if evals show real chains being missed.

```mermaid
flowchart LR
  T["linear.issue.created<br/>subject linear:issue:ENG-42"] --> S["capy.session.started<br/>ref from ENG-42"]
  S --> P["github.pull_request.opened<br/>refs fixes ENG-42, from session"]
  P --> R["github.review.approved<br/>subject = same PR"]
  R --> M["github.pull_request.merged<br/>ref contains commit abc123"]
  M --> D["deploy.succeeded<br/>ref contains commit abc123"]
```

## 6. Ingest

**Recommendation: keep each webhook thin. Store the delivery idempotently, then enqueue one `AppendLedger { source, deliveryId }` job. A pure `toLedgerEvents(delivery) → LedgerEvent[]` per source does the rest.**

- **GitHub** (`routes/webhooks/github.ts`): already inserts `github_delivery` with `onConflictDoNothing` on the delivery GUID and enqueues jobs. Add the `AppendLedger` enqueue. The plaintext `facts` stay ids-only, and the sealed payload goes into the event.
- **Linear** (`routes/webhooks/linear.ts`): `linear_delivery` stores ids only today. Keep the verified body sealed on the delivery so the normalizer can read it, or fetch the issue through `LinearConnections` in the job.
- **Slack** (`routes/webhooks/slack.ts` → `ChatIngest`): append from the chat-sync apply step instead of the raw webhook, so imports and backfills produce the same events.
- **Capy:** append from `agent_run_events` on started, PR opened and finished. **Deploys** (Flight Control) and **AWS** (EventBridge) get new signed webhook routes following the same pattern.
- **Idempotency:** each delivery is stored once, keyed on the provider's delivery GUID. Each event is inserted with `on conflict (organization_id, source, dedupe_key) do nothing`. Dedupe keys follow the `EventKey` rules in `triggers-slack-github.md` (for example `pr:{repo}:{n}:merged:{sha}` or `review:{id}`), so a redelivery under a new GUID, or two webhooks for one merge, still produce one event. Backfill through the existing reconcilers uses the same keys, so replaying is always safe.

## 7. Query surface

**Recommendation: four MCP tools under a new `ledger` scope, each mirrored as a `/v1/ledger/*` endpoint in `AvazalApi` and registered beside the existing tools in `packages/schema/src/public/mcp-tools.ts`.**

| Tool | Input | Returns |
|---|---|---|
| `people` | name, handle or "me" | person and their identities, or candidates |
| `timeline` | person or team, time window, optional sources and types | events grouped by chain root ("work item"), each with its latest state |
| `chain` | subject, URL, ticket key or event id | the whole chain in time order |
| `search` | text plus the `timeline` filters | matching events through the blind index |

"What's Charlie working on today?" runs as `people("Charlie")`, then `timeline(person, today)`. The server groups by chain, so the agent gets, for example, "ENG-42: Capy session → PR #318 opened → approved, not merged" and writes the summary itself. "Has that been deployed?" runs `chain(url)` and checks for a `deploy.succeeded`. Reads follow source visibility: the MVP ingests only public Slack channels, installed repositories and Linear teams the org connected, and every reader in the org sees those.

## 8. Triggers on the ledger

**Recommendation: every event-driven trigger reads from the ledger. Matching becomes structured filters over envelope fields. Dispatch stays the same.**

```mermaid
flowchart LR
  E[ledger append] --> J["MatchLedgerEvent job"] --> F["matchEvent: source, type,<br/>sourceId, person, involves-me"]
  F --> P{"fitsPrompt?"}
  P -- no --> X["Fired.Event { eventId }"]
  P -- yes --> V["EventFit (Jev, decrypts payload)"] --> X
  X --> DSP["TriggerDispatch.fire<br/>admit → startOf → launch"] --> R[routes]
```

Unchanged: the composer, `TriggerDispatch` (`packages/ambient/src/services/dispatch/*`), `admit`, run ids, overlap forwarding, routes, schedules (`Fired.Due`), `EventFit` and caps.

What changes:

- Two entry paths collapse into one. Slack's `AmbientLabels.candidates` → `Fired.Matched` and GitHub's `MatchGithubDelivery` → `Fired.Github` (with the `facts.trigger` copy on `github_delivery`) both become `MatchLedgerEvent` → `Fired.Event { eventId }`.
- On the `triggers` table (`coding-agents.ts`), `sources` gains `linear`, `capy` and `deploy`. The per-source `github` and sealed Slack filters become one plaintext `filters jsonb` keyed by source, with ids and literals only, never text.
- One new predicate, `involves: me | person`: the chain contains an event whose actor is that person. That covers "a PR I worked on merges". One new route, `CommentOnChain { source: "linear" }`, posts on the ticket found in the chain. That covers "comment on the Linear ticket when it deploys".
- The trigger code moves out of `packages/ambient` into a new `packages/automations`. Message classification, Owed and priority stay in `ambient` for the Slack app.

## 9. What gets removed (later, not in this PR)

Brain v1 left one live remnant, the `brain_links` link layer. Remove all of it once the ledger's refs replace it:

- **Table:** `brain_links` (`brainLink` in `packages/db/src/schema/ambient/ambient.ts`, migration `0103_brain_links`), its `readable-columns.test.ts` entries, and `ambient_feedback` rows of kind `unlinked`.
- **Ambient:** `services/brain-links.ts`, `repositories/link-store.ts`, `domain/links/{decide,message-object}.ts`, `ports/same-thing.ts` and its `ai` implementation `services/ambient/same-thing.ts`. Keep `domain/links/explicit.ts` and `IssueTeams`, which move to ledger ref parsing.
- **Callers:** `BrainLinks` in `ambient-state.ts` (Related), `ambient-effects.ts` (`links.add` and unlink), `ambient-classifier.ts` (`connect`), the unlink route in `apps/server/src/routes/ambient/ambient.ts`, `withBrain` and `BrainLive` in `apps/server/src/layers/{ambient,app}.ts`, and `RelatedLink` and `schema/ambient/links.ts`.
- **Tests:** `brain-links.integration.test.ts`, `BrainHarness`, the `brainLink` assertions in the ambient integration tests, the `brain_links` seeds in e2e `65-ambient-pill`, and the `test-results/brain` screenshot folders.
- **Dependency first:** Owed's "answered by a later message" check reads the `answers` link (`slack-app-implementation.md`). Move it to `replies` refs before dropping the table.

The deleted Brain v1 docs went in this PR: `company-brain`, `brain-v1`, `brain-v1-implementation` and `brain-v1-status`. The `packages/documents` storage they cited belongs to Files and stays.

## 10. Build order

1. **Ledger core.** `ledger_events`, `people` and `person_identities`, the envelope and registry schemas, and GitHub and Linear `AppendLedger` with dedupe. Backfill 30 days through the reconcilers.
2. **Chains.** Capy and public-channel Slack ingest, plus the ref parsers from §5 and `chain()`. Check them against our own org's last month.
3. **Visibility.** The `people`, `timeline`, `chain` and `search` MCP tools and API, Settings → People for confirming identities, and an eval set of about 30 real "what's X doing" and "did Y ship" questions.
4. **Triggers on the ledger.** `MatchLedgerEvent`, `Fired.Event`, `filters`, `involves` and `CommentOnChain`. Retire the Slack and GitHub entry paths, and move the code to `packages/automations`.
5. **More sources.** Deploys (Flight Control) and AWS, then delete the Brain v1 remnants (§9).
6. **Later.** Budget and usage events, the ClickHouse read model if §2's thresholds trip, and running inside the customer's cloud.
