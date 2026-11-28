# Triggers v2: message rules and schedules

Final, 2026-11-28. Revised after architecture audit 2026-11-28. Checked against `main` at `b6a90775c`; anything marked "new" isn't there yet. This extends [`triggers.md`](triggers.md) (built) and replaces S7 of [`slack-app-implementation.md`](slack-app-implementation.md) (SA). SA owns the shared plumbing used here and this plan only references it: `AmbientJob` and `FeatureAccess` (SA S0), `SlackSurfaces` (S1), `askFirst`, `settings_update` and the catalog's `AssistantIntent` calls (S2), `owed_list` (S3), Notify routing and `slackDm` (S4), `RunSettled` (S5) and the model plumbing (S6). J1 below runs the other way: SA S3 and S6 depend on it. SA is 12 PRs; this plan is 8 more steps (A0–A6 and J1). The page stays **Triggers**.

## Scope

A member can set up any rule of this shape, in the editor or in plain words, and see it in Settings → Triggers:

> **When** a Jev-classified message matches, or **at** a time on chosen days → **agent** does **prompt** → result goes to these **routes**

There are two event sources: Jev labels and the clock. Out of scope for v2: GitHub and Linear events, "still unanswered after N hours", webhooks, multi-step flows, and conditions on schedules. Each would be one new `TriggerWhen` tag and one `WHEN_SOURCES` entry. There is deliberately no `Reaction` tag: a reaction is a person-started verb (`RunControl.start` with `PERSON_TOOLS`, SA), and a rule would let anyone's emoji start a run under the owner's key.

**Owner decisions (2026-11-28):**
- Avazal's own agent runs on Avazal credits through Autumn by default; a member's own key or subscription is an option.
- Replies are drafts unless the rule says to post.
- The page keeps the name Triggers.
- Triggers sits behind a `triggers` Autumn feature until the owner turns it on for everyone, including the Triggers already on `main`.

## Feature flag (A0, first)

The owner creates `triggers` in Autumn once, next to `assistant`.

- **Schema:** SA S0 adds `"triggers"` and `"assistant"` to `WorkspaceFeature` (`packages/schema/src/workspace-features.ts`) and makes `WorkspaceFeatures` a `Schema.Record`. A0 lands after S0, so it adds nothing here.
- **API:** `TriggersApi` (`packages/schema/src/ambient/triggers/api.ts`) and the `triggers_*` operations take SA's `FeatureAccess("triggers")` middleware, which SA S0 defines to replace the `GmailAccess`/`CalendarAccess` copies in `apps/server/src/routes/authentication.ts`. A disabled org gets 403 `FeatureOff`.
- **Engine:** gate on `Billing.entitled({ id: organizationId }, "triggers")` (cached in `AutumnBilling`), not the server's `WorkspaceFeatures`; `packages/ambient` gets the `@avazal/billing` dependency and export-map entries (SA S0 adds them). `admit` refuses `feature_off`, and `AmbientLabels` asks Jev no `about` topics for an unentitled org. `TriggerTicker` still advances an unentitled org's slots without firing, so turning the flag on later fires no backlog.
- **Web:** Settings → Triggers, the describe input and the in-chat pill read `useWorkspaceFeatures()`; the bot DM entry says triggers aren't on.
- **With `assistant`:** Owed tools need `assistant`, so an org with only `triggers` gets triggers without them. Neither flag gates chat classification: `ClassifyChat` is enqueued by `MessageArrivals` and billed as `classifications` regardless (`packages/ai/src/services/ambient/message-arrivals.ts`, `ambient-classifier.ts`). The only off switch is SA S0's org-wide AI kill switch, a new config key, not an entitlement or a notice setting.
- **Access:** `grant-access --feature=triggers`, the dev workspace first.
- **Tests:** `TriggersApi` is 403 with the flag off; `admit` refuses `feature_off`; no `about` questions for an unentitled org; enabling after a week fires only the next slot.

## Rules people will actually write

Each is one trigger record. No row needs a special case.

| # | Said as | When | Agent | Routes |
|---|---|---|---|---|
| 1 | "When someone reports a bug, have Capy fix it in the thread and DM me the PR" | type is bug | Capy | `Thread{draft}`, `Me` |
| 2 | "When a customer reports a bug in #support, post a quick acknowledgement immediately and have Claude look into it" | bug · #support · from customers | Claude | `Thread{post}` |
| 3 | "When anything urgent comes in from Acme, DM me a summary" | urgent · from Acme | Avazal | `Me` |
| 4 | "When someone asks a question about billing, draft an answer" | question · about "billing" | Avazal | `Thread{draft}` |
| 5 | "When a feature request comes in from a shared channel, add it to our Feature requests list" | feature request · Slack Connect | Avazal | `InApp` |
| 6 | "Every weekday at 9, DM me what I missed" | weekdays 9:00 | Avazal | `Me` |
| 7 | "Fridays at 4, post a summary of this week's customer bugs to #eng" | Fridays 16:00 | Avazal | `Channel{#eng, post}` |
| 8 | "Mondays at 8, have Claude check which open PRs fix customer bugs and DM me" | Mondays 8:00 | Claude | `Me` |

In rule 7, "post" plus a channel means mode `post`. "Send #eng a summary" alone becomes `Channel{#eng, draft}`: a draft in the owner's composer for #eng, not a post.

## The model

A trigger is `name`, `scope` and four fields: `when`, `agent`, `prompt` and `routes`. `routes` is new: today a trigger has only `when: TriggerConditions` and `agent: AgentPick` (`packages/schema/src/ambient/triggers/trigger.ts:48-54`, `packages/db/src/schema/agents/coding-agents.ts:51-70`) and no reply or destination fields, and its reply is the run card in the thread.

```ts
export const WhenKind = Schema.Literal("message", "schedule")
export const MessageWhen = Schema.TaggedStruct("Message", { conditions: TriggerConditions })
export const ScheduleWhen = Schema.TaggedStruct("Schedule", { days: Schema.NonEmptyArray(Weekday), at: ClockTime })
export const TriggerWhen = Schema.Union(MessageWhen, ScheduleWhen)

export const TriggerAgent = Schema.Union(
  Schema.TaggedStruct("Avazal", {}),
  Schema.TaggedStruct("Connected", AgentPick.fields)
)

const mode = Schema.optionalWith(Schema.Literal("draft", "post"), { default: () => "draft" })
export const ReportRoute = Schema.Union(
  Schema.TaggedStruct("Thread", { mode }),
  Schema.TaggedStruct("Channel", { conversationId: ConversationId, mode }),
  Schema.TaggedStruct("Me", {}),
  Schema.TaggedStruct("InApp", {})
)
```

`Weekday` is the calendar one (`packages/schema/src/calendar/scheduling.ts`, `sunday` … `saturday`, Sunday-first like the Cron index) and `ClockTime` the `"HH:mm"` string (`packages/schema/src/chat/messages/saved.ts`). `Trigger.agent` is `NullOr(TriggerAgent)`; null still means the key was disconnected.

**Schema filters,** shared by the editor, API, MCP and describer: `Thread` is only valid with a `Message` rule, and a `team` trigger can't watch private places (exists, now on the `Message` arm). Channel membership isn't a filter: `Triggers.create/update` checks the owner belongs to a `Channel{post}` conversation and fails `HttpApiError.Forbidden`.

**One registry.** `WHEN_SOURCES` (new, `packages/schema/src/ambient/triggers/sources.ts`) holds per `WhenKind` `{ schema, defaultRoutes, allowedRoutes, describeFields }`: `message` defaults to `[Thread{draft}]`, `schedule` to `[Me]`. It lives in `schema` because the describe schema reads it and `schema` can't depend on `ambient`, and it's named apart from the web editor's own `TriggerSources` interface (`apps/web/src/triggers/trigger-fields.ts:56`). The route filter, describer fields and editor pills map over it; `packetFor` stays in `ambient` and matches on the `Fired` tag.

### Storage

New plaintext columns on `triggers` (`packages/db/src/schema/agents/coding-agents.ts`), holding ids, enums and times, never message text: `kind` (`oneOf(WhenKind.literals)`, default `message`), `schedule` (jsonb `{ days, at }`, null for `Message`), `next_run_at`, `lease_until`, `agent_kind` (`avazal` or `connected`; `credential_id` and `target_id` stay for `connected`) and `routes` (jsonb `ReportRoute[]`, not null). Existing rows have no routes, so the column defaults to `[{"_tag":"Thread","mode":"draft"}]`, the `message` kind's default in `WHEN_SOURCES`, which is today's behavior (the run card in the thread). Inserts write the kind's own default when a draft has none, so a schedule never inherits `Thread`.

The sealed `when` cell (`SealedTriggers`, `packages/ambient/src/repositories/sealed-rows.ts`) holds `conditions` for `Message` only and becomes nullable. Existing rows are already valid, since the cell is the conditions array and `kind` defaults to `message`, so there's no data migration or reseal. A `Schema.transform` from a row's `{ kind, when, schedule }` to `TriggerWhen` decodes legacy rows as `Message` and encodes the union back. A migration regenerates `triggers_paused_reason_check` from `PauseReason.literals` for `no_credits`.

**Consumers that change when `when` is a union:**
- `domain/triggers/match.ts`: `prefilter`, `matchTrigger`, `aboutTopics` and `matchLabel` read one `conditionsOf(trigger)`, empty for a schedule, so schedules never match a label.
- `trigger-store.ts`: `TriggerRow`, `viewOf`, `cells` and the new columns.
- `past-matches.ts`: `PastMatchesQuery` stays conditions-only; a schedule has no past matches.
- `TriggerDraft` (`trigger.ts`) and `apps/web/src/triggers/trigger-draft.ts`.
- `AmbientLabels` (`services/labels.ts`): its per-org cache calls `enabledFor(org, "message")`, so schedules never enter the Jev candidate cache.

### `days` and `at`, compiled to Effect `Cron`

The rule stores a calendar shape, as Temporal does ([ScheduleSpec](https://typescript.temporal.io/api/interfaces/client.ScheduleSpec)), so it reads as pills, `[Weekdays] at [9:00]`. It compiles to Effect's `Cron` (`effect@3.22.3`) with an IANA zone; no dependency is added.

```ts
export const cronOf = (when: ScheduleWhen, zone: DateTime.TimeZone) =>
  Cron.make({ minutes: [minuteOf(when.at)], hours: [hourOf(when.at)], days: [], months: [], weekdays: when.days.map(dayIndex), tz: zone })
```

`dayIndex` is `Weekday.literals.indexOf` (Cron weekday 0 = Sunday). `Cron.next` throws, so `nextSlot` wraps it in `Either.try`. Checked on 3.22.3: in New York a 02:30 slot on 2026-03-08 (a time that doesn't exist) fires once at 03:30, and a 01:30 slot on 2026-11-01 (a time that happens twice) fires once, at the first 01:30. London does the same on 2026-03-29 and 2026-10-25.

## The engine: pure decisions, thin effects

Every decision is a pure function in `packages/ambient/src/domain/triggers/`, tested with tables and `TestClock`. Services load, call one decision, and apply it.

| Decision | Signature | Exists |
|---|---|---|
| `matchLabel` | `(triggers, label, about, facts, priorityOf: (ownerId) => Priority) => Trigger[]` | yes; gains `priorityOf` |
| `nextSlot` | `(when: ScheduleWhen, zone, after: Date) => Either<Date, InvalidSchedule>` | new, `schedule.ts` |
| `slotDecision` | `(slot, now, catchup) => "fire" \| "skip"` | new, `schedule.ts` |
| `admit` | `(trigger, fired, context) => Either<Admitted, AdmitRefusal>`: on, owner, admin, feature, `before_enabled` (`Message` only), `key_broken` | extracted from `trigger-dispatch.ts`; `AdmitRefusal` is a `TaggedEnum` that replaces the local `Refusal` union there and doesn't clash with `Refusal` in `run-gate.ts:51` |
| `packetFor` | `(trigger, fired, context) => RunDraft` | `triggerDraft` (`trigger-packet.ts`) for `Matched`; new `duePacket` for `Due` |
| `approvalsFor` | `(routes) => { preapproved, places }` | new, `routes.ts` |
| `routesFor` | `(trigger, report) => ReadonlyArray<ReportRoute>`, empty for an empty summary | new, `routes.ts` |

`keyProblem` (`key-problem.ts`) gains an `Avazal` arm: no key to check, but `Billing.entitled(org, "agent_runs")` must hold. `InvalidSchedule` and `RunOverlap` are new internal `Schema.TaggedError`s; the only errors that cross HTTP are the existing `Forbidden` and `RateLimited`.

**Per-viewer priority.** `subjectOf` passes `priority: []` today, so priority conditions can't match. The labels service builds `priorityOf` from each owner's own verdict, `resolve(label, ownerFacts)` (`domain/priority/resolve.ts`), reached through `AmbientState.messages(owner, [ref], "live")` once per distinct owner whose rules have a priority condition. That applies `gateUrgent` and `withinBudget`, so a rule fires on what its owner would see as urgent.

One `Fired` union (new, `packages/schema/src/ambient/triggers/fired.ts`) carries both sources through one pipeline:

```ts
export const Fired = Schema.Union(
  Schema.TaggedStruct("Matched", { conversationId, messageId, threadId: Schema.optional(ExternalId) }),
  Schema.TaggedStruct("Due", { slot: Schema.Date })
)
```

`Matched` replaces the hand-written `TriggerMatch` in `services/trigger-matches.ts`. The job is `FireTrigger { triggerId, fired }`.

```
Jev label ─▶ matchLabel ─▶ TriggerMatches.onMatch ─┐
                                                    ├─▶ FireTrigger (group = triggerId) ─▶ TriggerDispatch.fire
TriggerTick ─▶ TriggerTicker.tick ─▶ claimDue ──────┘     admit ─▶ packetFor ─▶ createWithin ─▶ startForTrigger
run reaches a final state ─▶ RunSettled observers (SA) ─▶ routesFor(report) ─▶ Notify / drafts / post
```

`FireTrigger` and `TriggerTick` are members of SA S0's `AmbientJob` union and its one group rule (the trigger id for fires, `trigger-tick` for the tick). This plan defines only their payload schemas.

### Services

- `TriggerStore` (exists, `repositories/trigger-store.ts`) adds `claimDue(limit)`, `advance(id, slot, next)`, `reschedule(userId)` and `enabledFor(org, kind)`. `insert`, `update`, `repoint` and `setEnabled(true)` compute `next_run_at`. It reads `Clock` itself, so no method takes `now`.
- `TriggerTicker` (new, `services/trigger-ticker.ts`): `tick: Effect<number>`.
- `TriggerMatches` (exists, `services/trigger-matches.ts`) stays an enqueue-only port: `onMatch` sends `FireTrigger`.
- `TriggerDispatch` (new Tag, in the existing `services/dispatch/trigger-dispatch.ts`): `fire(triggerId, fired)`, the handler SA's `AmbientJob` branch delegates to. That file holds `TriggerMatchesLive` and its `TriggerDispatch.fire` span today; the logic moves under the new Tag and `TriggerMatchesLive` shrinks to the enqueue.
- `TriggerDescriber` (new, `packages/ai/src/services/triggers/trigger-describer.ts`): `describe(member, text, current?)`. It lives in `ai`, which depends on `ambient`, so `ambient` reaches it through a port implemented in `ai` (the `MessageArrivals` pattern).

Each is a `Context.Tag("@avazal/<pkg>/<Name>")` with `Layer.effect`, and each method is `Effect.fn("<Name>.<method>")` with `triggerId`, `slot` and `runId` in `annotateLogs`.

## Scheduling

1. **The slot is the identity.** `(triggerId, slot)` is the job's `deduplicationId` (`triggerId:slotMillis`) and the run id `scheduleRunId(org, triggerId, slot)`, new, built on `hashedRunId` in `packages/agents/src/services/run-ids.ts` (the existing `triggerRunId` takes a conversation and thread root, so it stays for `Message` fires). At-least-once delivery plus an idempotent key behaves as once.
2. **Claim with a lease.** `claimDue(limit)` is one statement. `FOR UPDATE SKIP LOCKED` means two workers never take a row, so there's no leader election, and the lease means a crashed worker's rows come back:

   ```sql
   with claimed as (
     update triggers set lease_until = $now + interval '2 minutes'
      where id in (
        select id from triggers
         where kind = 'schedule' and enabled and next_run_at <= $now
           and (lease_until is null or lease_until < $now)
           and (paused_reason is null or paused_until <= $now)
         order by next_run_at limit $limit for update skip locked)
     returning id, organization_id, owner_user_id, schedule, next_run_at)
   select claimed.*, "user".time_zone
     from claimed left join "user" on "user".id = claimed.owner_user_id
   ```

   The index is `triggers_due_idx (next_run_at) where kind = 'schedule' and enabled`. A paused trigger with no `paused_until` stays out, because the comparison is null.
3. **Send the chunk, then advance it, compare-and-set.** For each claimed row the service runs `slotDecision` and computes `next = nextSlot(schedule, zone, after)`. It sends the whole chunk of `FireTrigger` jobs with `JobQueue.sendBatch` (`packages/jobs/src/job-queue.ts:86`, ten messages per SQS call through `sendChunk`), then advances the chunk in one statement: `update triggers t set next_run_at = v.next, lease_until = null from (values …) as v(id, slot, next) where t.id = v.id and t.next_run_at = v.slot`. A row an edit changed meanwhile doesn't match, so the edit wins. A crash between send and advance lets the lease expire and the rows are claimed again with the same slots; the re-send has the same deduplication ids (SQS FIFO drops duplicates for five minutes, longer than the lease) and the run id makes a second start a no-op. A failed batch advances nothing, so every slot in it stays due.
4. **Catch-up, then skip.** A slot over 15 minutes late is skipped: `advance` moves `next_run_at` to the next future slot and the service logs a `schedule_slot_skipped` metric ([Temporal's catch-up window](https://docs.temporal.io/evaluate/features/schedules)). A restart never fires a burst, and 9:00 never arrives at 2pm.
5. **Capacity.** `tick` loops `claimDue(100)` until it returns nothing or `TRIGGER_TICK_BUDGET` (default 20 seconds) runs out; leftovers wait for the next tick and skip after 15 minutes. Per chunk of 100 that is one claim, ten SQS batch calls and one advance, so 5,000 rows due in one minute are 50 chunks (about 50 claims, 500 batch sends and 50 advances), not a send and an update per row (about 10,000 round trips). A2 load-tests it with 5,000 rows due in one minute.
6. **Overlap and the daily cap live in `RunStore.createWithin`.** It already holds `pg_advisory_xact_lock(hashtext(triggerId))` and counts the day's runs (`packages/agents/src/repositories/run-store.ts`). `RunQuota` gains `overlap: boolean`, and the same transaction fails with `RunOverlap` when a `Due` fire's trigger has a run outside `FINAL_STATES` (`packages/schema/src/agents/runs/events.ts`) younger than `TRIGGER_OVERLAP_MAX` (default 6 hours, so a stuck run can't block a trigger forever). `Message` fires keep running in parallel. `admit` stays pure: it can't see runs, and checking them outside the lock would race.
7. **Pause on failure.** A broken key, the daily cap or no credits pauses the trigger with one notice (exists, plus `no_credits`); a failed run doesn't.
8. **Time zone: one source.** `ownerTimeZone` is `user.time_zone`, which `trigger-store.ts` joins and `dayWindow` uses; `zoneOf` in `day-window.ts` is exported and reused, and a null or unknown zone falls back to UTC with a log from the service. The column already has a writer: `writeSignInTimeZone` (`packages/scheduling/src/repositories/preferences.ts:38`), reached through `Preferences.rememberTimeZone` and its endpoint (`apps/server/src/routes/scheduling.ts:31`), which the web client calls with `browserTimeZone()` (`apps/web/src/settings/api/scheduling-api.ts`). A2 adds `TriggerStore.reschedule(userId)` to that endpoint's handler, after the write and only when the zone changed (`scheduling` and `ambient` don't depend on each other, so the server composes them). The editor shows the zone next to the time.
9. **Spread the top of the minute.** `Due` fires get `delaySeconds = hash(triggerId) % 60`, deterministic so retries land in the same second.
10. **The clock is the database, not a timer.** `ensure_schedule` in `infra/server.sh` hard-codes `MessageGroupId: "schedules"`, so it gains a group parameter and the tick gets its own FIFO group: `ensure_schedule "${APP}-trigger-tick" "rate(1 minute)" TriggerTick … trigger-tick`. Local runs add `INTERVALS.triggerTick` (`apps/server/src/worker/intervals.ts`) and one `every(…)` in `local-schedules.ts`. The scheduler payload's `at` field is ignored; the tick reads `Clock`.

**Tests** (`TestClock`, the fake queue, the integration database), one per guarantee:
- **Disjoint claims:** two concurrent `claimDue` calls return disjoint ids.
- **Lease:** a claimed row isn't claimed again until two minutes pass.
- **One run per slot:** a repeated tick sends nothing new; failing `advance` once after a send re-sends the same deduplication id and exactly one run exists.
- **Compare-and-set:** an edit between claim and `advance` keeps the edit's `next_run_at`.
- **Catch-up:** 14 minutes late fires; 16 skips, moves to the next future slot and logs the metric.
- **Overlap:** `Due` with a non-final run is refused, and isn't once older than `TRIGGER_OVERLAP_MAX`; two `Matched` fires on different threads both start.
- **DST:** New York 02:30 on 2026-03-08 fires once at 03:30 local; 01:30 on 2026-11-01 once, at the first; London 01:30 on 2026-03-29 and 2026-10-25 likewise; weekdays-at-9 is 14:00Z before the US change and 13:00Z after.
- **Weekdays:** Sunday maps to Cron 0; Monday–Friday never fires on a weekend.
- **Zone:** a changed `user.time_zone` reschedules; an unknown zone uses UTC and logs.
- **Entitlement and admission:** an unentitled org's slots advance without a fire; a `team` trigger from a non-admin is refused.

## Routes and posting

`mode` says whether what Avazal puts at a route is a draft or a post; the default is `draft`.

| Route | `draft` | `post` |
|---|---|---|
| `Thread` | the run card (exists, `RunReplies.refresh`); the agent may call only `messages_draft` there | same card; the agent may also call `messages_send` in that thread |
| `Channel` | a reply draft in the owner's composer for that channel (SA's `chat_drafts` path, sent by SA's `drafts_send`) plus a `draft_ready` notice | the agent posts the run's summary there with `messages_send`, as the owner |
| `Me` | Notify `agent_report`, honoring the owner's `NoticeSettings`: in-app, or a Slack DM once SA S4's `slackDm` exists | |
| `InApp` | Notify, in-app only | |

- **One path.** Reports go through SA's Notify (SA S4), idempotent through `ambient_receipts` step keys (`ambient_receipts_step_unique` is already on `(organization_id, step_key)`, `packages/db/src/schema/ambient/ambient.ts`, so no schema change), keyed `run:<runId>:<destinationKey>`. There is no second ledger.
- **One poster.** A `post` route is posted by the agent during the run with `messages_send`, acting as the owner and pre-approved for that thread or channel (below). Avazal never also posts the summary: the observer skips `post` routes, so nothing posts twice and the message comes from the owner.
- **One observer.** SA's `RunSettled` observers (SA S5) run once when a run reaches a final state, tracking first. Triggers add the observer that calls the pure `routesFor(trigger, report)` and, for each route that isn't `post`, runs the draft or Notify step. An empty summary delivers nothing; the packet tells the agent so, as OpenClaw's `NO_REPLY` does ([OpenClaw automations](https://docs.openclaw.ai/cron-vs-heartbeat)).
- **The editor** shows each route as a pill: "Drafts in the thread", "Posts in #eng", "DM me". The describer sets `post` only when the words say so ("immediately", "straight away", "post", "reply directly"); "reply to them" stays `draft`.

### Posting through RunGate

`grantFor(row)` and `authorize` stay in `apps/server/src/public/run-gate.ts`, not the ambient domain. Today every outward operation needs `asks.unlocks`. Three changes:

1. **A snapshot at run start.** `approvalsFor(routes)` returns `{ preapproved, places }`: `preapproved` is `["messages_send"]` when any route is `post`, and `places` lists the source thread and each `Channel{post}` conversation. `startForTrigger` writes both onto `agent_runs` (new columns) and `grantFor` copies them into `RunGrant`, so editing a trigger can't widen a run that's going.
2. **`threadRootId` is a place key.** `PLACE_KEYS` and `RunPlace` (`packages/schema/src/principal.ts`) hold `conversationId` and `threadId` (the mail thread). `messages_send` takes `threadRootId`, so a thread-pinned run could post to the channel. Both gain `threadRootId`, `grantFor` sets it from `ChatThread` sources, and a write that omits it while the place pins one is refused.
3. **`authorize` skips `asks.unlocks` only when** the operation is in `preapproved` and its input stays inside one of `places`. Anything else still needs `runs_ask`.

**Reads and places.** Today `strays` covers every operation, so a schedule run (place `{}`) is refused any read carrying `threadId`. A run with nothing pre-approved (`preapproved` empty: every route is `Me`, `InApp` or a draft) skips the place check for reads, so it can call `threads_get`, `conversations_get`, `owed_list` and the other reads, and a test proves it. A run that can post keeps its reads inside `places` too: a customer's message in a shared #support channel is the agent's input (rule 2), and an injected instruction there must not make it read the owner's DMs and post them into the shared thread. The cost is that a post-capable run can't browse, so a `Due` run with a `post` route (rule 7) gets its data from `duePacket`, which loads the owner's customer-bug digest for the window since the previous slot into the prompt. Leak tests: with `messages_send` pre-approved for the source thread, a read of another conversation is refused with `OutsideRun`; a run with no pre-approved operations can read it but has no way to post. The chat operation is `messages_send` (`packages/schema/src/public/chat.ts`).

## Agents and billing

- **`Avazal`** is the hosted `AgentLoop` (`ambient-backend.md` PR 4) on Avazal credits. For `agent_kind = 'avazal'`, dispatch calls `Billing.entitled({ id: org }, "agent_runs")` before start (false pauses the trigger with `no_credits`, the third `PauseReason`) and `Billing.track` after a start that created a run, not a deduplicated one. `UsageFeature` and `Entitlement` (`packages/schema/src/billing.ts`) gain `agent_runs`; PR 4 lists the same feature, so whichever lands first adds it. The owner creates the Autumn feature.
- **`Connected`** is a member's or workspace's key (exists), or a Claude or Codex subscription once `ambient-backend.md` PR 1 adds it. It isn't metered.
- **Tools for Avazal's agent:** `operationsAt("read")`, `runs_report` and the route arms above, with no code or shell tools.

## One tool surface

Each action is a public operation, so the catalog (`packages/schema/src/public/catalog.ts`) makes it a tool for MCP, the CLI and run grants at once. None exist in the public catalog on `main`:

| Operation | Risk |
|---|---|
| `triggers_list`, `triggers_get` | read |
| `triggers_describe` | inApp, rate limited per member with `RateLimited`, because it's a billable model call |
| `triggers_create`, `triggers_pause` | inApp |
| `triggers_update`, `triggers_remove`, `triggers_run_now`, `triggers_set_enabled` | inApp, `askFirst` |

- **Ask first.** Each operation has an `askFirst` attribute in the catalog (SA S2), read only by `RunGate.authorize`: an `askFirst` operation needs `asks.unlocks`, as an outward one does. The four above and SA's `settings_update` carry it. They stay in `PERSON_TOOLS`, which is every read and inApp operation, and aren't in `TRIGGER_TOOLS` (an explicit list on `main`, `catalog.ts:140`). A member's own call, whether from the editor or a Slack button through `delegate`, never meets the attribute.
- **Agents can't turn rules on.** A trigger an agent creates or edits is saved with `enabled = false`, and the owner gets one "Turn on" card (Triggers guardrail 1). Its button calls `triggers_set_enabled` (new; it wraps `Triggers.toggle`, the `PUT /v1/triggers/:triggerId/enabled` endpoint that's in `TriggersApi` but not in the public catalog). An agent's own call to it needs approval through `runs_ask`.
- **`triggers_run_now`** is the editor's "Try it": one run, every route replaced by `Me`, not deduplicated. It is refused when the calling run has a `triggerId`, so a trigger can't start triggers.
- Handlers call the existing `Triggers` service, as the web endpoints do. `owed_list` and `settings_*` belong to SA.

## Plain words to a rule

`TriggerDescriber.describe` makes one structured-output call through SA S6's generic `DraftModel.object(prompt, schema, name)` with one `retryOnce`, on `AI_MODEL_DESCRIBE` (falling back to the default model). The model fills words and the server resolves them to ids with lookups that already exist; the model never sees an id.

1. **The model returns** `{ name, when: { kind, …WHEN_SOURCES[kind].describeFields }, agent?, prompt, routes }` (new schema, `packages/schema/src/ambient/triggers/describe.ts`).
2. **The server resolves the words:** the agent against `HarnessKeys.list` ("Avazal" or none means `Avazal`); channels and people against chat reads; "customers" to `from: external` (`authorKindOf`); type and priority words to their literals. Topics the fields can't express become `about`.
3. **The result decodes with `TriggerDraft`,** so every schema rule applies. An ambiguous name, a missing agent or a time with no day returns `Clarify { question, choices }` instead of a guess. Edits send the current draft, and the editor shows only what changed.

People can type it at the top of Settings → Triggers, in a DM to the Avazal bot (the reply is the rule as one sentence plus Save, Edit and Cancel), or through any agent over MCP. Its evals are an `EvalSuite` (below): the eight rules above plus 40 more, scored on exact fields, 10 of them `Clarify` and 10 negatives for `post`.

## Jev, which every message rule depends on

`AmbientClassifier` sends Jev one batch of questions per live chat message (`packages/ai/src/domain/ambient/questions.ts`): `message_type`, `is_incident`, `asks_action`, and one `about_n` per topic an enabled message rule uses. Priority rules turn the answers into urgent, attention, normal or quiet.

J1 owns `AmbientPolicy`, `EvalSuite`, the `answers` column and the two new feedback kinds. SA S3 (Owed) and S6 (`tracking-reply` evals) depend on J1 and build none of them.

**One policy.** `AmbientPolicy { version, thresholds }` (new, `packages/schema/src/ambient/policy.ts`) replaces the scattered constants: `ASKS_ACTION` and `INCIDENT` (`domain/priority/resolve.ts`), `ABOUT_THRESHOLD` (`questions.ts`), `TYPE_THRESHOLD` (`label.ts`), the literal `0.9` in `services/jev/jev.ts` and `AMBIENT_POLICY_VERSION` (`classification.ts`). New non-hot answers go in an `answers jsonb` column on `ambient_labels`, with indexed columns only for hot questions. Owed reads `policy_version` and `model`.

**Gaps, all in J1 unless noted:**
- Edited messages are never labelled. Relabel inside the 15-minute window when the text changes; `labels.exists` compares an HMAC of the text keyed per org, not a bare hash.
- Short asks without a `?` skip Jev. `asksModel` (`packages/ai/src/domain/ambient/label.ts:28`) passes any text containing a `?` or at least four words, so "eta?" already goes through and "any update" doesn't. Send short DM and thread messages to Jev too.
- Answered asks stay owed. A later message that `answers` the ask (the `answers` brain link) clears it, and SA S3's Owed definition reads that link.
- No eval loop. `ambient_feedback` (`corrected`, `not_a_match`, new `not_ask`, `not_mine`, with the kind check migrated) feeds the ambient suite. A policy change reports precision per question and bumps `AmbientPolicy.version`.
- Privacy: name Jev in the privacy policy (owner). Neither `assistant` nor `triggers` stops classification; only SA S0's org AI kill switch does.

**One eval harness.** `EvalSuite { cases, run, score, gate }` (new, `packages/ai/evals/suite.ts`) replaces the hard-coded loaders (`load-cases.ts`, `run-classify.ts`, `run-drafts.ts`). `trigger-describe`, SA's `tracking-reply` and the ambient classifier are instances, with gates per suite in config. A model swap is a config change plus an eval run.

**Targets** before anything runs outside the owner's workspace: `message_type = bug` precision of at least 0.85 (rules 1 and 2 depend on it) and `asks_action` of at least 0.8.

## Build steps

| Step | Scope | Depends on |
|---|---|---|
| **A0 Feature flag** | The `triggers` feature across API, engine, Jev topics and web | SA S0 (`FeatureAccess`); the owner creates it in Autumn |
| **A1 Storage and the union** | New columns and the row transform, `WHEN_SOURCES`, `Fired`, the `TriggerMatches`/`TriggerDispatch` split, per-viewer priority, `admit` extracted. No new behavior | A0 |
| **A2 Schedules** | `nextSlot`, `slotDecision`, `claimDue`/`advance`/`reschedule`, `TriggerTicker`, tick group and local interval, `scheduleRunId`, overlap in `createWithin`, `reschedule` hooked into the existing time-zone write, `duePacket`, the When pill with day and time pickers (Paper board first) | A1; SA S0's `AmbientJob` |
| **A3 Routes and posting** | `routesFor`, `approvalsFor`, the `RunSettled` observer, the RunGate snapshot and `threadRootId`, route pills | A1; SA S4 (Notify, `slackDm` for DMs) and S5 (`RunSettled`); in-app only until S4 |
| **A4 Tools** | The operations, `askFirst` on four of them, agent-created triggers saved off, `triggers_set_enabled` and the Turn on card | A1; SA S2 for `askFirst` and `settings_update`, S3 for `owed_list` |
| **A5 Plain words** | `TriggerDescriber`, the describe input, the bot DM entry, evals | A1–A4; J1 (`EvalSuite`); SA S2 (interactivity) for the DM buttons and S6 for the model plumbing |
| **A6 Avazal agent** | `TriggerAgent.Avazal` on the hosted loop, `agent_runs` metering, the `no_credits` pause | `ambient-backend.md` PR 4 |
| **J1 Jev gaps** | `AmbientPolicy`, `EvalSuite`, the `answers` column, `not_mine`/`not_ask`, edits, short asks, the eval loop | — (lands before SA S3 and S6) |

A0 goes first after SA S0, so every later step ships dark. Rule 1 works after A1 and A3. Rules 3–5 need A6, or a connected Claude key before it. Rules 6–8 need A2 and A3, plus A6 for the Avazal ones. A2 is the step with new moving parts, and it's mostly the clock.
