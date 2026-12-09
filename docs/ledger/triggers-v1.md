# Ledger triggers v1: the customer-issue deploy DM

The first shippable slice of phase 6 ([plan §11](plan.md#11-triggers)): event-scoped triggers on the shared Workspace trigger model, one matcher, one action, end to end on the Ledger. Code claims are checked against `main` at `e693d1a`; anything not checked is marked **unverified**.

> "if there is a chain with a linear ticket in it that has the label 'customer issue' then when this is deployed to production dm me on slack and tell me to update the customer it's fixed" (Charlie)

## 0. Decisions

| # | Decision | Why |
|---|---|---|
| 1 | **One When model.** A Ledger trigger's `when` is the Workspace's `{ sources }` shape with one `LedgerGithubWhen` source: the Workspace `GithubWhen` plus a `deployments` family and a `chain` condition (#1610, `packages/triggers/src/schema/github-when.ts`). The Workspace trigger UI edits it with new menu entries only | Charlie: reuse the Workspace trigger UI and keep it DRY. `@avazal/schema` is closed to the Ledger (`biome.jsonc`), so the shared pieces live in `@avazal/triggers/schema/*` |
| 2 | **Event-scoped.** A catalogue maps each picked event (`deployments.production`, …) to the Ledger event types it matches and the conditions it supports. The matcher reads only events whose type some enabled trigger picked, through `events_type_idx`; chain conditions run only after that hit | Every other event is never read |
| 3 | "Deployed to production" is `github.deployment.success`, "Deployed to a preview" is `github.preview.success` | The only deploy events an adapter writes (§1). `vercel.deployment.*` exist only in a status list and the web mock. Vercel's production deploys arrive as GitHub `deployment_status` |
| 4 | Labels are read **as of the deploy**: each ticket's latest Linear event at or before the deploy's `seq`. A label added after the deploy does not fire | The rule says "when this is deployed". Firing later needs a second cause and a window, for a guessed case |
| 5 | A fire is unique on `(trigger, work_id, cause, destination)`, `cause` = the picked event (`deployments.production`). A chain sends once to each destination, however often it ships | Redeploys and later deploys of the same fix send nothing more |
| 6 | Admission: the event's `occurredAt` must be at or after the trigger's `enabledAt` | Backfills, replays and late old deploys never fire, the Workspace's `BeforeEnabled` rule |
| 7 | The DM is a **template** filled from chain facts, with the trigger's `prompt` as the owner's note. No model call | Deterministic, free, table-testable. A model-written message is the agent action (phase 7), which reuses the same `prompt` |
| 8 | Messages go through a `SlackSender` port. v1 posts as the Avazal bot to the trigger's owner or the note's channels (Charlie's call), using the organization bot connection from #1620 with `chat:write` added to its scopes | One bot, one token store. Another sender is one new implementation |
| 9 | Without a sender a fire settles `not_sent` with a reason: `slack_bot_not_connected`, `no_slack_connection` ("Connect Slack to get trigger DMs") or `slack_reinstall_needed` | A clear failed run, never a crash or a silent drop |
| 10 | v1 defers support checks, compensation, restoration, `followAuto` and timeline events (§5) | A DM to its own author cannot be unsent, and a wrong one costs a glance |
| 11 | **The note's `#channel` mentions are the destinations** (§2.5). A note that mentions channels is posted to each of them; one that mentions none DMs its owner. `destinationsOf(draft)` derives them from `refs` on the server; `routes` stays `[Me]` | One source of truth, the same mention token the Workspace uses. Nothing to keep in sync |

## 1. What main gives us

| Fact | Where |
|---|---|
| No trigger engine, tables or API group in the Ledger; the `triggers:write` scope exists | `packages/ledger/src/api/ledger-api.ts`, `schema/oauth-scopes.ts:7` |
| Production deploys map to `github.deployment.<state>`, others to `github.preview.<state>`, with `data.repo`, `data.branch`, `data.environment` and one `ships` ref to the commit | `sources/github/deployment.ts:15-48` |
| `DEPLOYED = "github.deployment.success"` | `store/work-headline-repository.ts:8` |
| The work deriver attaches a deploy to its commit's chain as `touches` | `work/store/attachments.ts`, `tests/work/work-deploys.integration.test.ts` |
| The inbox's "this chain is live" join: a `DEPLOYED` event on a live `part_of`/`touches` member | `inbox/store/finish-repository.ts:38-42` |
| Linear issue events carry `data.labels`; only create, state and assignee changes emit an event | `sources/linear/linear-mappers.ts:19-49` |
| `vercel.deployment.*` appear only in a milestone list | `store/work-status-repository.ts:23-24` |
| Cursor consumers: `followTail`, per-org passes that read past a cursor up to the watermark and save it in the same `seqWrite` | `store/tail-follower.ts`, `asks/store/ask-deriver-live.ts`, `asks/store/ask-pass.ts` |
| Leased jobs: `lease()` columns, `reclaimable`, `followChannel` workers, the Sweeper over `makeTriggerBacklog` | `db/columns.ts`, `db/lease-sql.ts`, `asks/store/ask-judge-live.ts`, `sweeper/sweep-job.ts` |
| The Slack connect asks only `user_scope`; each person's Slack user is on `slack_connections` | `sources/slack/install/slack-oauth.ts:111`, `db/tables/slack-connections.ts` |

## 2. Model

### 2.1 The trigger: a subset of the Workspace's

`packages/ledger/src/schema/trigger.ts` (`@avazal/ledger/schema/trigger`, importable by `apps/web/src/ledger/**`):

```ts
const LedgerWhen = Schema.Struct({ sources: Schema.Tuple(LedgerGithubWhen) });

const LedgerTriggerDraft = Schema.Struct({
  name: Name,                                   // the Workspace's 1–60 chars
  scope: Schema.Literal("personal"),
  when: LedgerWhen,
  prompt: Prompt,                               // the note, 1–2000 chars
  refs: Schema.optional(PromptRefs),            // its #channel mentions, the destinations (§2.5)
  routes: Schema.Tuple(Schema.TaggedStruct("Me", {})),
  origin: Schema.optional(Schema.Struct({ chainId: WorkId })),
});

const LedgerTrigger = Schema.Struct({
  ...LedgerTriggerDraft.fields,
  id: TriggerId,                                // trg_…
  ownerId: PersonId,
  enabled: Schema.Boolean,
  enabledAt: Schema.NullOr(Schema.DateTimeUtc),
  lastRunAt: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc,
});
```

| Field | Shared with the Workspace `Trigger` | Ledger only | Workspace only |
|---|---|---|---|
| `name`, `scope`, `prompt`, `ownerId`, `enabled`, `lastRunAt`, `id` | ✓ | | |
| `when.sources` | ✓ shape, one `LedgerGithubWhen` | `deployments`, `chain` | `Message`, `Schedule` sources, `fitsPrompt` |
| `refs` | ✓ `PromptRefs` | only `channel` refs to Slack channel ids | `person`, `agent`, `list`, places |
| `routes` | ✓ `Me` | | `Thread`, `Channel`, `List` |
| `origin`, `enabledAt`, `createdAt` | | ✓ | |
| `agent`, `sensitivity`, `paused`, `suggested` | | | ✓ |

No `agent` means "send the template". The agent action (phase 7) adds `agent` back from the same field. Charlie's rule:

```json
{
  "name": "Customer issue shipped",
  "scope": "personal",
  "when": { "sources": [{
    "_tag": "Github",
    "deployments": { "_tag": "Only", "values": ["production"] },
    "chain": { "linearLabels": { "_tag": "Only", "values": ["customer issue"] } },
    "repositories": { "_tag": "Any" },
    "branches": { "_tag": "Any" }
  }] },
  "prompt": "Update the customer it's fixed.",
  "routes": [{ "_tag": "Me" }]
}
```

`githubClause` reads it as "a deploy reaches production for a chain with a Linear ticket labeled customer issue".

### 2.2 The event catalogue

`packages/ledger/src/triggers/catalogue.ts` is data, served by `triggers.events`. One entry per family value:

| Pick | Label (`EventWords`) | Ledger types | Conditions | v1 |
|---|---|---|---|---|
| `deployments.production` | Deployed to production | `github.deployment.success` | `repositories`, `branches`, `chain.linearLabels` | **ready** |
| `deployments.preview` | Deployed to a preview | `github.preview.success` | same | **ready** |
| `pullRequests.merged` | Merged | `github.pull_request.merged` | `repositories`, `branches`, `chain.linearLabels` | listed |
| `pullRequests.opened` | Opened | `github.pull_request.opened` | `repositories`, `chain.linearLabels` | listed |
| `issues.*` | Workspace words | `github.issue.<event>` | `repositories` | listed |

The labels come from `DEPLOYMENT_WORDS`, `PULL_REQUEST_WORDS` and `ISSUE_WORDS` in `@avazal/triggers/schema/event-words`, so both apps say the same thing. `repositories` matches the repository id, which PR 1 adds to the deploy body as `data.repositoryId` beside `data.repo`; `branches` matches `data.branch`. `bots` is refused on deploys: a deploy's sender is the CI app.

Validation is one pure function, `unsupported(draft) → string[]`: a pick not `ready`, or a condition its entry does not list. Create and update return them in the error `hint`. Saving a listed pick is refused until its entry turns ready.

### 2.3 Conditions and how they grow

Within a `Selection` the values are alternatives; across fields everything must hold. That is the Workspace's semantics, and enough for every Direction A condition on "Deployed to production". A new condition is one optional field on `ChainWhen` (`pullRepositories`, `ticketStatuses`, `ticketTeams`, …) or on `LedgerGithubFields`, plus one case in `holds`, plus a catalogue column. Explicit any-of groups across fields are out until a rule needs them.

### 2.4 The DM

```
ENG-412 Login loops on SSO redirect is live in production.
> Update the customer it's fixed.
PR #6812 in acme/app · Open the chain: https://www.avazal.com/chains/<work id>
```

One line per matched ticket. Text is escaped for Slack `mrkdwn` by one pure function (`fireText`). Linear Customer Requests are not ingested, so the customer is not named. A channel post is the same message, with "A chain" for "Your chain" when no ticket matched, and each `#channel` mention in the note rendered as a Slack channel link `<#C…>`.

### 2.5 Channel posts

`PromptRefs` and `PromptRef` move from `@avazal/schema` to `@avazal/triggers/schema/prompt` (re-exported at the old path), so the Ledger shares the Workspace's mention token: `{ kind: "channel", id, label, start, end }` over the `#label` words in the note.

- **Draft.** `LedgerTriggerDraft` takes optional `refs`. Decoding refuses any ref that is not a Slack channel (people, agents, lists, places) and refs that don't point at their words (`REFS_MISPLACED`).
- **Destinations.** `destinationsOf(draft)` is the distinct channel ids in mention order, or `["me"]` when there are none. The matcher fans each decision out to one fire per destination, so a fire is unique per channel and each channel keeps every DM guarantee independently: an ambiguous post settles `unknown` without touching the others.
- **Postable channels.** Slack is the source of truth, not the recorded channels: `SlackSender.channels({ orgId, ownerId })` pages `users.conversations` (`types=public_channel`, `exclude_archived`) with the bot token of the owner's DM route (§4.4) and drops externally shared channels. Bot memberships are only recorded for channels the organization connection records, so a database read would miss a channel Charlie simply invited the bot to. `triggers.channels` serves the list (at most 500, by name) for the `#` menu; no bot gives an empty list.
- **Save.** Create and update refuse a mention outside that list with `TriggerUnsupported` (422), `hint` = "The Avazal bot isn't in #team, so it can't post there." Slack failing to answer is `StoreUnavailable` (503).
- **Send.** `SlackSender.send({ orgId, ownerId, destination, text })` DMs the owner for `me`, else posts with `channel` = the id from the same bot. A channel the bot left, that was archived or that Slack can't find (`not_in_channel`, `is_archived`, `channel_not_found`) settles `not_sent: slack_channel_unavailable`.
- **Runs** name a channel by the label its trigger's note mentions it with.
- **Edits.** Dispatch re-reads the trigger; a pending fire whose channel the note no longer mentions settles `not_sent: destination_removed`.

## 3. Evaluation

### 3.1 The matcher pass

`TriggerMatcher` follows the tail like the asks deriver. Per org:

Only orgs with an enabled trigger are visited. Creating a trigger seeds the org's cursor at its watermark, so the first pass reads only the new tail.

1. Read the watermark `W` and the cursor `C` (`ledger.trigger_cursors`, `cursorColumns()`). Load enabled triggers, grouped by owner.
2. Per owner, collect candidates `(event, work_id)` in `(C, W]` whose type is in the union of that owner's picks, with `occurred_at` at or after their earliest `enabledAt`, visible to the owner, and whose subject is a live `part_of`/`touches` member of a chain at `W`, in two indexed halves:
   - **new events**: `e.seq > C` through `events_type_idx`;
   - **new memberships**: any chain with a membership row `m.seq > C` (a new `work_members_seq_idx (org_id, seq)`) has its picked events re-read. This catches a deploy attached to its chain, or a ticket linked to it, after the matcher read the deploy, with no coupling to the deriver's progress.
3. Load chain facts for each candidate (§3.2) and run the pure `decide` (§3.3).
4. In one transaction: insert fires `on conflict do nothing`, save `C = greatest(C, W)`, and `pg_notify('ledger_fires')` when a fire was new. Fires write no events, so the pass does not take the watermark lock.

The cursor and the fires commit together and fires are unique, so a restart, a replay or a cursor rewind cannot fire twice.

### 3.2 Chain facts

| Fact | Read |
|---|---|
| Event fields | the event's opened body: `data.repositoryId`, `data.branch` |
| Tickets | the chain's live `part_of` members `linear:<key>`, each with its latest visible `linear.issue.*` event **at or before the deploy's `seq`**: key, title, `data.labels` |
| Pulls | the chain's live `part_of` members `github:<owner>/<repo>/pull/<n>`, from the subject |

The tickets read is the inbox finish join (`finish-repository.ts`) with the event type and seq bound swapped, one shared SQL fragment rather than a copy.

### 3.3 The decision

`decide(trigger, candidate) → Option<Fire>` is pure: refuse when `occurredAt < enabledAt`; otherwise `holds(source, facts)` over the picked event, `repositories`, `branches` and `chain.linearLabels` (trimmed, case-insensitive); the fire is `{ triggerId, workId, cause: pick, eventId }`.

### 3.4 Edge cases

| Case | Outcome |
|---|---|
| Preview or staging deploy | `github.preview.success`: fires only a trigger that picked `preview` |
| Unlabelled ticket | No fire |
| Label added after the deploy | No fire: facts are as of the deploy |
| Several deploys or a redeploy of one chain | One fire, cause `deployments.production` |
| Backfilled or late old deploy | Refused by admission |
| Replay, cursor rewind or restart | Dedupe on the fire key |
| Deploy attached to its chain after the matcher read it | The membership half fires it when the row lands |
| Ticket joins the chain after the deploy | Fires at the join if it was labelled before the deploy |
| Two chains that each fired, then merge | The insert skips when the trigger already fired on a chain merged into this one (`work_items.merged_into`) |
| Split | The part keeping the id keeps its fire; the other may fire once |
| Trigger disabled or deleted before dispatch | Dispatch re-reads it and settles `not_sent: trigger_off` |
| Label-only Linear change | Emits nothing on main, so the label is seen at the ticket's next create, move or assign. PR 1 adds `linear.issue.labeled` when `updatedFrom` has `labelIds`; that Linear sends `labelIds` there is **unverified** against a real delivery |

## 4. Fires and delivery

### 4.1 Tables

| Table | Columns | Keys |
|---|---|---|
| `triggers` | `org_id`, `id`, `owner_id`, `spec bytea` (the draft, `origin` included, sealed under `ledger:<org>:triggers`), `types text[]` (the picks' event types, plaintext for the matcher), `enabled`, `enabled_at`, `created_at`, `updated_at` | PK `(org_id, id)`, index `(org_id) where enabled` |
| `trigger_cursors` | `cursorColumns()` | PK `org_id` |
| `fires` | `org_id`, `id`, `trigger_id`, `work_id`, `cause`, `destination` (`me` or a Slack channel id, default `me`), `event_id`, `lease()`, `outcome`, `reason`, `delivery jsonb`, `created_at`, `settled_at` | PK `(org_id, id)`, **unique `(org_id, trigger_id, work_id, cause, destination)`**, index `(org_id, trigger_id, created_at)` |

Delivery adds no table: the bot token is the `bot` row of `slack_connections` (#1620).

### 4.2 States

`state` is the lease vocabulary the Sweeper reads: `pending → leased → done`, or `failed` when attempts run out. `outcome` is set to `unknown` under the lease just before the Slack call, then settled once, with `done`:

| Outcome | When |
|---|---|
| `sent` | Slack answered `ok`; `delivery = { channel, ts }` |
| `not_sent` | `trigger_off`, `destination_removed`, `slack_bot_not_connected`, `no_slack_connection`, `slack_reinstall_needed`, `slack_channel_unavailable`, a definite Slack error (`reason = slack:<code>`), or retries ran out |
| `unknown` | Slack was unreachable or answered `internal_error`/`fatal_error` on the last attempt, or the worker died mid-send (`reason = interrupted`), so the message may have landed |

### 4.3 Dispatch

`FireDispatch` follows `ledger_fires` like `AskJudge`: claim a batch with `reclaimable`, then for each fire re-read the trigger, render the message, call `SlackSender.send` with the fire's destination, and settle fenced by the lease token. Before the Slack call the worker marks the fire `outcome = unknown`, fenced by the same token, and skips the send if it lost the lease. Claims only take fires with no outcome, so a fire whose sender died mid-send is never reclaimed: the next pass settles it `done`/`unknown`/`interrupted`, the Sweeper's dead-letter replay skips it, and `runs.retry` refuses it. The Sweeper re-wakes fires whose lease expired (`fires` joins its tables).

**Retry.** `ratelimited`, `service_unavailable` and other definite 5xx-style errors back off under `Schedule.exponential(LEDGER_TRIGGER_BACKOFF).pipe(Schedule.intersect(Schedule.recurs(LEDGER_TRIGGER_RETRIES)))`, 1 second and 4 by default. Other Slack errors are definite and not retried. Slack allows about one message per second per channel, with bursts ([chat.postMessage][pm]). `chat.postMessage` takes no idempotency key, so an ambiguous failure (unreachable, `internal_error`, `fatal_error`) is never retried: it settles `unknown` on the first try, a settled fire is never resent, and `runs.retry` refuses an `unknown` one.

### 4.4 The sender

`SlackSender.send({ orgId, ownerId, destination, text }) → Effect<Sent, SendFailed>`. Channel posts are §2.5. For a DM the bot implementation (`sources/slack/api/slack-bot-sender.ts`):

1. The org's live bot connection (`slack_connections.bot`, enabled install), preferring the Slack team where the owner has a personal connection. None → `slack_bot_not_connected`.
2. The owner's Slack user: their personal connection's `slack_user_id` on that team, else `users.lookupByEmail` with their member email (the bot holds `users:read.email`). Neither → `no_slack_connection`.
3. `chat.postMessage` with `channel` = the Slack user id. Slack opens the DM and needs only `chat:write`; no `im:write` or `conversations.open` ([chat.postMessage][pm]). A bot installed before `chat:write` was added answers `missing_scope` → `slack_reinstall_needed`. If the App Home Messages tab is off, Slack answers `messages_tab_disabled`, which settles `not_sent`.

`BOT_SCOPES` gains `chat:write`; the manifests already list it and have the Messages tab on.

## 5. What v1 defers

| Plan §4.5 / §11 part | v1 | Added later without migrating fires |
|---|---|---|
| Support check at claim | Dispatch re-reads the trigger; facts are pinned to the deploy | `event_id` is on the fire; add the check before send |
| Compensation | None: the DM goes to its own author | A `fire_compensations` table keyed by fire id |
| Restoration, support history | None | A `fire_support` child table |
| `followAuto` | Persisted membership, as the inbox reads | A field on `LedgerGithubWhen`, default off |
| `trigger_state` (false → true) | The unique fire key gives "once per chain" directly | Needed only for causes that can flip back |
| `avazal.trigger.sent` on `work:<id>` | The fire row is the record; `runs.list` shows it | Emit through `work/store/emit.ts` when the chain timeline shows runs |
| Loop guards, origin filter | Not needed: a DM writes no event a trigger can match | An origin column when the agent and webhook actions land |

## 6. API

On the Ledger API: `triggers:write` for writes, `ledger:read` for reads.

| Operation | Payload → result |
|---|---|
| `triggers.events` | → the catalogue (§2.2): picks with label, types, conditions, `ready` |
| `triggers.list` / `triggers.get` | → the caller's `LedgerTrigger`s |
| `triggers.channels` | → `{ items: { id, name }[] }`, the Slack channels a note can mention (§2.5) |
| `triggers.create` | `LedgerTriggerDraft` → `LedgerTrigger`, on; refused with `TriggerUnsupported { problems, hint }` (422) for an unsupported pick or a channel the bot can't post to, or `TriggerQuotaReached` past 100 |
| `triggers.update` | `{ id, draft?, enabled? }` → `LedgerTrigger`; a new draft is checked like `create`; turning on sets `enabledAt` to now, turning off clears it |
| `triggers.delete` | `{ id }` |
| `triggers.preview` | `{ when }` → past matches in the last 14 days, at most 50, as `{ chain: { id, key, title }, eventId, at }`, one per chain (its first deploy), newest first, through the same candidates query and `decide`, writing nothing. The Workspace's `PAST_MATCH_DAYS` and `MAX_PAST_MATCHES` |
| `runs.list` | `{ triggerId? }` → the newest 100 `{ id, triggerId, chain, destination, status, reason, at, settledAt }`, one per chain and destination, `destination` = `{ _tag: "Me" }` or `{ _tag: "Channel", id, name }`; `status` is `pending`, `sent`, `not_sent` or `unknown`, and a fire whose attempts ran out reads `not_sent: attempts_exhausted` |
| `runs.retry` | `{ id }` → a `not_sent` fire back to `pending`; anything else, including an `unknown` fire that may already have reached Slack, is `RunNotRetryable` (409) |

`origin.chainId` records a trigger made from a chain's "Notify me when this ships"; it changes no matching. No per-chain watches and no parse-from-words endpoint.

## 7. Effect architecture

| Service | Module | Spans |
|---|---|---|
| Pure domain | `triggers/{catalogue,holds,decide,destinations,fire-message}.ts` | none |
| `TriggerStore` | `triggers/trigger-store.ts`, `triggers/store/*` | `TriggerStore.<op>` |
| `TriggerMatcher` | `triggers/trigger-matcher.ts`, `triggers/store/{matcher-live,candidates,fires}.ts` | `TriggerMatcher.pass`, `.run` |
| `FireDispatch` | `triggers/fire-dispatch.ts`, `triggers/store/dispatch-live.ts` | `FireDispatch.claim`, `.deliver` |
| `SlackSender` (port) | `triggers/slack-sender.ts`; bot implementation `sources/slack/api/slack-bot-sender.ts` | `SlackSender.send` |

`TriggerConfig`: `LEDGER_TRIGGERS` (default on; off means the workers are not forked and the API still saves), `LEDGER_TRIGGER_RETRIES` (4). The matcher reads a pass's whole window: the cursor starts at the watermark and admission filters by `occurred_at` in SQL, so a window holds only the deploys since the last pass. In `apps/ledger-api/src/ledger-api-live.ts`, `TriggerStoreLive` joins the stores layer and a `Layer.scopedDiscard` forks the matcher and dispatch beside `AskDeriverWorkersLive`.

## 8. Tests

- **Pure, table-driven.** Catalogue lookups and `unsupported`; `holds` over every condition; `decide` over admission and cause; `destinationsOf` and draft refs decoding; `fireText`, channel links included; the label mapper.
- **Channel posts, real Postgres.** Save refuses an unknown channel and one the bot is not in with 422 on create and update; a one-channel note posts there and not to the owner; a two-channel note posts once to each, however often it ships; an ambiguous post settles `unknown`, is never resent and can't be retried while the other channel posts; a channel the bot left settles `not_sent: slack_channel_unavailable`; a note with no mention DMs its owner (every DM row below).
- **Integration, real Postgres** (`bun run test:integration`) with the deploy fixtures in `tests/work/deploy-support.ts` and the Slack fake: a labelled chain's production deploy fires exactly once; a preview deploy, an unlabelled ticket and a label added after the deploy do not; a redeploy does not DM twice; a backfilled deploy and a replay fire nothing; a restart mid-cursor does not refire; a late attachment fires once; `ratelimited` retries then sends; a persistent failure ends `not_sent` with a reason; an owner without a personal connection is found by email; an owner Slack can't find ends `not_sent: no_slack_connection`; no bot ends `slack_bot_not_connected`; a bot without `chat:write` ends `slack_reinstall_needed`.

## 9. Ship plan

| PR | Owns | Exit check |
|---|---|---|
| ✓ **#1610 Shared model** | `LedgerGithubWhen`, `ChainWhen`, `event-words` in `@avazal/triggers` | Merged |
| ✓ **#1611 This doc** | this file, plan §8 and §11 notes | Merged |
| ✓ **#1616 Engine** | `schema/trigger.ts`, `triggers/{catalogue,holds,decide,trigger-config,trigger-matcher}.ts`, store, tables and migration, `work_members_seq_idx`, `data.repositoryId`, `linear.issue.labeled` | Every matcher row of §8 |
| ✓ **#1623 Delivery** | `SlackDmSender` on the #1620 bot, the `chat:write` bot scope, `FireDispatch`, `dm-text.ts`, the Sweeper entry, wiring | Every dispatch row of §8 |
| **Channel posts** | §2.5: `refs`, `destinationsOf`, `fires.destination`, `SlackSender.channels`, `triggers.channels`, `SlackSender.send`; then the web `#` menu through the triggers backend seam | Every channel row of §8 |
| **3. API** | `triggers.*`, `runs.*`: `TriggerStore` (`triggers/trigger-store.ts`, `store/trigger-store-live.ts`, `store/runs-repository.ts`, `store/chain-refs.ts`), pure `trigger-views.ts` | CRUD, refusal hints, preview, retry |

**Needs Charlie.** After PR 2 deploys: make sure the Slack app config has bot `chat:write` and the App Home Messages tab on (both already in `infra/slack/manifest.{prod,dev}.yml`), then reconnect the organization bot in Sources so its token carries `chat:write` (one consent screen). Until the web editor lands, create the rule with `triggers.create`. Production deploys must reach the Ledger as GitHub `deployment_status` events for the chain's repository: Vercel's GitHub integration sends them; Avazal's hand-dispatched server deploy workflows declare no `environment:` and likely send none (**unverified**).

## 10. Open questions for Charlie

1. One DM per chain (v1), or one per production deploy?
2. Is the bot sender right, or should DMs come from someone else? Only the sender implementation changes.

[pm]: https://docs.slack.dev/reference/methods/chat.postMessage

## Gmail: New inbox mail

This Ledger-only personal trigger records a generic result in its owner's run history. It never sends a notification, calls an agent, or puts a message's subject, sender, body, or source link in the run. Its picker requires exactly one eligible private inbox for the signed-in owner.

Gmail's authenticated `messagesAdded` history and message date must both be later than the arm boundary. The receipt belongs to the same mailbox and grant and is written only on first insert. Avazal backfill, full recovery, relabels, replays, and old-dated additions do not qualify. Gmail-side imports may qualify if Gmail represents them as new inbound additions with a fresh message date; this is not proof of SMTP delivery.

Before recording a matched run, Avazal checks the pinned grant with Gmail outside the database transaction. Settlement then rechecks the live local grant, receipt, mailbox binding, and event visibility under the transaction. A denial already observable to that check blocks settlement. A provider-side revocation after the successful check may not yet be visible locally: the provider check and database write cannot be atomic.
