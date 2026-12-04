# Event ledger: architecture

Draft, 2026-12-04. Replaces Brain v1. Docs only: nothing is built yet. Why this, and who else is near it: [`landscape.md`](landscape.md).

## 1. The ledger

One append-only list of everything that happens in a company: Slack, GitHub, Linear, coding-agent sessions, deploys, AWS, and later budgets. Each event names its person, source, type and subject, plus the earlier things it points at, so ticket → session → PR → merge → deploy forms one chain. There is no graph and no derived knowledge. Links come from source IDs, never AI guesses, so every answer is a checkable receipt. Agents query it through MCP and the API, and automations fire on it. The web app is the way in; Slack becomes a later output channel.

```mermaid
flowchart LR
  subgraph Sources
    S[Slack]; G[GitHub]; L[Linear]; C[Agent sessions]; D[Deploys]; A[AWS]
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

| | Postgres | ClickHouse | Tinybird |
|---|---|---|---|
| Fits Drizzle, Effect, KMS sealing, queues | Yes, as is | No: new client, sealing rebuilt | No: data leaves our AWS and KMS boundary |
| Sealed payloads queryable | No | No | No |
| Exactly-once append | `on conflict do nothing` | Deduplicated eventually | Same as ClickHouse |

Sealing settles it. Payloads are encrypted per organization, so queries run on a plaintext envelope of ids, types, times and refs, where ClickHouse buys little at MVP scale. Text search reuses the existing blind index. Admins can forget by source or person (GDPR, disconnects).

**Slack stores pointers, not text.** Slack's API terms push AI apps to query Slack live ([landscape](landscape.md)), so Slack events keep channel, timestamps, author and refs, and text is fetched live when shown.

**When to switch:** add ClickHouse as a read model fed from Postgres once an org passes about 500M events, timeline p95 stays above 500ms after tuning, or usage and budgets need cross-source aggregates.

## 3. Event envelope

```ts
type LedgerEvent = {
  id: EventId;
  organizationId: string;
  occurredAt: Date;          // provider's time
  receivedAt: Date;          // ours
  actorKey: ActorKey | null; // "github:user:583231", resolves to a person (§4)
  source: "slack" | "github" | "linear" | "agent" | "deploy" | "aws";
  sourceId: string;          // the connection: workspace, installation, Linear org, harness
  type: string;              // "github.pull_request.merged"
  subject: SubjectKey;       // "github:pr:<repoId>:42", "linear:issue:<id>"
  refs: readonly Ref[];      // earlier subjects it points at (§5)
  dedupeKey: string;         // unique per (org, source)
  payload: Sealed<unknown>;  // trimmed; Slack holds pointers only
};
type Ref = { subject: SubjectKey; rel: "fixes" | "from" | "contains" | "replies" | "mentions" };
```

Types and subjects come from a closed schema per source. Titles, bodies, names and emails live only in `payload`.

## 4. Identity

**Recommendation: events store the source account; a `person_identities` table maps accounts to people at read time.** The ledger is never rewritten, so a mapping added today also covers last month.

Mappings come from OAuth connections first, then verified email as a proposal an admin confirms in Settings → People, and never from display names. People who aren't members, such as contractors, still get a row. An agent's "Charlie" goes through `people("Charlie")`; "me" is the API key's member. When more than one person matches, the tool returns the candidates and the agent asks.

## 5. Linking

**Recommendation: refs are written at ingest, taken only from source IDs. Chains come from a bounded query, not a graph.** This is the differentiator: graph vendors infer links with an LLM and they drift, while ours are receipts. Refs point at subjects, not events, so they hold when events arrive out of order.

Coding-agent sessions are a primary source. A session carries its ticket, PR and token cost, so "which session produced this deploy, from which ticket, at what cost?" is one `chain` call. Capy comes first, then Claude Code through its OpenTelemetry export.

| From | Ref | Rule |
|---|---|---|
| PR | `fixes` ticket | Linear key in branch, title or body |
| PR | `from` session | Session link in the PR body |
| Agent session | `from` ticket | The ticket that started it |
| Merge, deploy | `contains` commit | Merge sha; commits in the deploy |
| Slack message | `mentions` | Any URL or key above |

`chain` walks subjects and refs to depth 6 and at most 500 events. Deploys meet merges at a shared commit. Brain v1's model-guessed links are dropped unless evals show missed chains.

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

GitHub and Linear already store deliveries idempotently and add one enqueue. Slack appends pointers from the chat-sync apply step, so backfills match live events. Agent sessions append from run events; deploys and AWS get new signed webhooks. Events dedupe on `(org, source, dedupeKey)` using the trigger `EventKey` rules, so redeliveries and backfills are safe to replay.

## 7. Query surface

**Recommendation: three MCP tools, each also a `/v1/ledger` endpoint. Keep the surface small.**

| Tool | Input | Returns |
|---|---|---|
| `people` | name, handle or "me" | the person and their accounts, or candidates |
| `timeline` | person or team, window, optional sources, types, text | events grouped by chain, each with its latest state |
| `chain` | subject, URL, ticket key or event | the whole chain in time order |

"What's Charlie working on today?" is `people("Charlie")` then `timeline(person, today)`, which returns, for example, "ENG-42: Capy session → PR #318 → approved, not merged"; the agent writes the summary. "Has that shipped?" is `chain(url)`, then a check for a deploy. The MVP covers public channels and connected repos and teams, visible to the whole org. Tools return events, never scores or rankings of people.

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

- The Slack and GitHub match paths become one ledger match job. Sources gain Linear, agent sessions and deploys, with plaintext id filters.
- New **chain predicates** ("involves me", "chain has a P0 ticket"). GitHub and Linear already cover single-app triggers like "comment on the ticket when it deploys", so build only triggers that need the chain, e.g. "a deploy includes an agent-session PR on a P0 ticket".
- Trigger code moves from `packages/ambient` to `packages/automations`.

## 9. What gets removed (later, not in this PR)

Brain v1's one live remnant is the `brain_links` layer: the table, the `BrainLinks` service and fuzzy "same thing" check, their callers (Related, unlink, the classifier hook, `withBrain`) and tests. Keep the ticket-key parser for ledger refs. First move Owed's "answered" check onto `replies` refs. This PR deletes the Brain v1 docs.

## 10. Build order

1. **Ledger core:** the table, people and identities, GitHub and Linear ingest with dedupe, and a 30-day backfill.
2. **Chains:** agent-session and Slack pointer ingest, ref parsers and `chain`, checked against our own last month.
3. **Visibility:** the three MCP tools, Settings → People, and an eval set of about 30 real questions.
4. **Triggers on the ledger:** one match path, chain predicates and the chain route; move the code to `packages/automations`.
5. **More sources:** deploys and AWS, then remove the Brain v1 remnants.
6. **Later:** budgets and usage, ClickHouse if §2's thresholds trip, and running in the customer's cloud.

## Open questions for Charlie

- **Slack text:** is pointers-only with live fetch the permanent rule, or should a lawyer read Slack's API terms first?
- **Who sees whom:** every member sees every public event today. Should engineers get their own feed first, and are DMs and private channels out for good?
- **Deploys and AWS:** Flight Control deploy webhooks only, or CloudTrail and cost events too?
