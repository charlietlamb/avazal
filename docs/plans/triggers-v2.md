# Triggers v2: message rules and schedules

Final, 2026-11-28. Checked against `main` at `b6a90775c`. This extends [`triggers.md`](triggers.md) (built) and replaces S7 of [`slack-app-implementation.md`](slack-app-implementation.md). The page stays **Triggers**.

## Scope

A member can set up any rule of this shape, in the editor or in plain words, and see it in Settings → Triggers:

> **When** a Jev-classified message matches, or **at** a time on chosen days → **agent** does **prompt** → result goes **to** me / the thread / a channel

There are two event sources and nothing else: Jev labels and the clock. Out of scope for v2: GitHub and Linear events, "still unanswered after N hours", webhooks, multi-step flows, and conditions on schedules. The `When` union is where each of these would go later, one tag at a time.

**Owner decisions (2026-11-28):**
- Avazal's own agent runs on Avazal credits through Autumn by default, and a member's own key or subscription is an option.
- Replies are drafts unless the rule says to post immediately.
- The page keeps the name Triggers.
- Triggers sits behind a `triggers` feature in Autumn until the owner turns it on for everyone. That covers the Triggers already on `main` as well as schedules.

## Feature flag (A0, first)

Triggers already shipped ungated. A0 puts all of it behind one Autumn feature, the same way `gmail` and `calendar` work today. The owner creates `triggers` in Autumn once, next to `assistant`.

- **Schema:** add `"triggers"` to `WorkspaceFeature` (`packages/schema/src/workspace-features.ts`). Slack plan S0 makes `WorkspaceFeatures` derive from the literals. If A0 lands first, it adds the field by hand and S0 removes the hand-written list.
- **API:** add a `TriggersAccess` middleware tag next to `GmailAccess`, implemented with `featureAccess("triggers")` in `apps/server/src/routes/authentication.ts`. Put it on `TriggersApi` (`packages/schema/src/ambient/triggers/api.ts`), which returns 403 `FeatureOff` when the feature is off. The public `triggers_*` operations from A3 use the same middleware.
- **Engine:** `admit` gets the org's features in its context and refuses `feature_off`, so a `Matched` or `Due` from an org without the flag never starts a run. `AmbientLabels.candidates` returns no `about` topics for those orgs, so Jev isn't asked trigger questions nobody can use. `claimDue` still advances their slots, so turning the flag on later doesn't fire a backlog.
- **Web:** Settings → Triggers, the describe input and the in-chat trigger pill read `useWorkspaceFeatures()` and are hidden when the flag is off. The bot DM entry replies that triggers aren't on for this workspace.
- **Access:** `grant-access --feature=triggers` turns it on per workspace. The dev workspace gets it first.
- **Tests:**
  - `TriggersApi` returns 403 with the flag off;
  - `admit` refuses `feature_off`;
  - the classify call has no `about` questions for an org with the flag off;
  - turning the flag on after a week fires only the next slot.

## Rules people will actually write

Each of these is one trigger record. The point of the list is that no row needs a special case.

| # | Said as | When | Agent | Replies | To |
|---|---|---|---|---|---|
| 1 | "When someone reports a bug, have Capy fix it in the thread and DM me the PR" | type is bug | Capy | draft | thread + me |
| 2 | "When a customer reports a bug in #support, post a quick acknowledgement immediately and have Claude look into it" | type is bug · where #support · from customers | Claude | **post** | thread |
| 3 | "When anything urgent comes in from Acme, DM me a summary" | priority is urgent · from Acme | Avazal | — | me |
| 4 | "When someone asks a question about billing, draft an answer" | type is question · about "billing" | Avazal | draft | thread |
| 5 | "When a feature request comes in from a shared channel, add it to our Feature requests list" | type is feature request · where Slack Connect | Avazal | — | in app |
| 6 | "Every weekday at 9, DM me what I missed" | weekdays at 9:00 | Avazal | — | me |
| 7 | "Fridays at 4, post a summary of this week's customer bugs to #eng" | Fridays at 16:00 | Avazal | **post** | #eng |
| 8 | "Mondays at 8, have Claude check which open PRs fix customer bugs and DM me" | Mondays at 8:00 | Claude | — | me |

In rule 7 the words "post" plus a channel count as "post immediately". "Send #eng a summary" without that would arrive as a draft in the owner's DM with a Post button.

## The model

### Five fields

A trigger is `name`, `scope` and five fields. Three already exist.

```ts
export const Weekday = Schema.Literal(0, 1, 2, 3, 4, 5, 6)
export const ClockTime = Schema.Struct({ hour: Schema.Int.pipe(Schema.between(0, 23)), minute: Schema.Int.pipe(Schema.between(0, 59)) })

export const TriggerWhen = Schema.Union(
  Schema.TaggedStruct("Message", { conditions: TriggerConditions }),
  Schema.TaggedStruct("Schedule", { days: Schema.NonEmptyArray(Weekday), at: ClockTime })
)

export const TriggerAgent = Schema.Union(
  Schema.TaggedStruct("Avazal", {}),
  Schema.TaggedStruct("Connected", AgentPick.fields)
)

export const Replies = Schema.Literal("draft", "post")

export const Destination = Schema.Union(
  Schema.TaggedStruct("Me", {}),
  Schema.TaggedStruct("Thread", {}),
  Schema.TaggedStruct("Channel", { conversationId: ConversationId }),
  Schema.TaggedStruct("InApp", {})
)

const TriggerFields = Schema.Struct({
  name, scope,
  when: TriggerWhen,
  agent: TriggerAgent,
  prompt,
  replies: Replies,
  to: Schema.NonEmptyArray(Destination),
})
```

**Rules on the schema**, as filters, so the editor, API, MCP and describer all get them from one place:
- `Thread` is only valid with a `Message` rule. A schedule has no thread.
- A `team` trigger can't watch private places (exists). Its `Me` is its owner, never a list of people.
- `replies: "post"` with `Channel` needs the owner to be a member of that channel.

**Defaults that keep sentences short:**
- A `Message` rule goes `to: [Thread]`, because that's where the run card shows.
- A `Schedule` goes `to: [Me]`.
- `replies` is `draft`.

### Why `days` and `at`, compiled to Effect `Cron`

The rule stores a calendar shape, not a cron string, as Temporal recommends for readability ([ScheduleSpec](https://typescript.temporal.io/api/interfaces/client.ScheduleSpec)). It reads as pills, `[Weekdays] at [9:00]`. The engine compiles it to Effect's own `Cron` (`effect@3.22.3`, the installed version), which takes an IANA zone and handles daylight-saving gaps and overlaps in `Cron.next`. No dependency is added, and no one reads `0 9 * * 1-5`.

```ts
export const cronOf = (when: Schedule, zone: DateTime.TimeZone) =>
  Cron.make({ minutes: [when.at.minute], hours: [when.at.hour], days: [], months: [], weekdays: when.days, tz: zone })
```

## The engine: pure decisions, thin effects

Every decision is a pure function in `packages/ambient/src/domain/triggers/`, tested with tables and `TestClock`. Services only load, call one decision, and apply the result. This is the existing split: `matchLabel`, `keyProblem` and `dayWindow` are already pure there.

| Decision | Signature | Exists |
|---|---|---|
| `matchLabel` | label, facts, trigger → match | yes |
| `nextSlot` | `(when, zone, after: Date) => Either<Date, InvalidSchedule>`, wrapping `Cron.next` (which throws) | new, `schedule.ts` |
| `slotDecision` | `(slot, now, catchup) => "fire" \| "skip"` | new, `schedule.ts` |
| `admit` | `(trigger, fired, context) => Either<Admitted, Refusal>`, covering on, owner, admin, key, daily cap, before-enabled and overlap | refactor of the checks inline in `trigger-dispatch.ts` today; `Refusal` becomes a `TaggedEnum` |
| `packetFor` | `(trigger, fired, context) => RunDraft` | `triggerDraft` for `Matched`; new arm for `Due` |
| `grantFor` | `(run, trigger) => RunGrant` | exists in `run-gate.ts`; gains the `replies` arm |
| `deliveriesFor` | `(trigger, fired, report) => ReadonlyArray<Delivery>` | new, `deliver.ts` |

One `Fired` union carries both sources through the same pipeline:

```ts
export const Fired = Schema.Union(
  Schema.TaggedStruct("Matched", { conversationId, messageId, threadId }),
  Schema.TaggedStruct("Due", { slot: Schema.Date })
)
```

```
Jev label ─▶ matchLabel ─▶ Matched ─┐
                                    ├─▶ FireTrigger job (group = triggerId) ─▶ admit ─▶ packetFor ─▶ RunControl.start(grantFor)
TriggerTick ─▶ claimDue ─▶ Due ─────┘                                                                      │
run terminal ─▶ RunReplies.refresh ─▶ RunDelivery.settle ─▶ deliveriesFor(report) ─▶ SlackSurfaces / drafts / notices
```

### Services

| Tag | Methods | File |
|---|---|---|
| `TriggerStore` (exists) | adds `claimDue(now, limit)` and `advance(id, next)` | `repositories/trigger-store.ts` |
| `TriggerClock` | `tick: Effect<number>` | `services/trigger-clock.ts` |
| `TriggerDispatch` (exists as `TriggerMatchesLive`) | `fire(trigger, fired)` | `services/dispatch/trigger-dispatch.ts` |
| `RunDelivery` | `settle(runId)` | `services/run-delivery.ts` |
| `TriggerDescriber` | `describe(member, text, current?)` | `services/trigger-describer.ts` |

Each is `Context.Tag("@avazal/ambient/<Name>")` with `Layer.effect` and `Tag.of`. Each method is `Effect.fn("<Name>.<method>")`, with `triggerId`, `slot` and `runId` in `annotateLogs`. Time comes only from `Clock` and limits only from `Config`. The pipelines are `Effect.gen`, and retries and catches go in `.pipe`.

## Scheduling, the way the well-run schedulers do it

The sources agree on a short list. These are the ones that matter at our size:

1. **The slot is the identity.** One occurrence is `(triggerId, slot)`, and that pair is the idempotency key everywhere: the job's `deduplicationId`, and the run id `triggerRunId(org, triggerId, slot)` with `onConflictDoNothing` (exists). At-least-once delivery plus an idempotent key behaves as once ([design notes](https://www.matthewswong.com/en/blog/design-distributed-job-scheduler/), [claim design](https://www.saumilp.dev/blog/distributed-scheduler-design-the-claim/)).
2. **Claim with `FOR UPDATE SKIP LOCKED` on a partial index.** Two workers never take the same row, and there's no leader election.

   ```sql
   with due as (
     select id from triggers
      where enabled and paused_reason is null and next_run_at <= $now
      order by next_run_at
      for update skip locked
      limit 100)
   select …, next_run_at as slot from triggers where id in (select id from due)
   ```

   This is followed in the same transaction by `advance`. Index: `triggers_due_idx (next_run_at) where enabled and next_run_at is not null`.
3. **Avoid the dual write by enqueueing before commit.** The queue is SQS, not the database, so a commit and a send can't be atomic ([why the dual write bites](https://runtimerants.dev/posts/distributed-job-scheduler-design)). Inside the claim transaction, send the `FireTrigger` jobs first, then advance `next_run_at`, then commit. If the commit fails, the next tick re-sends the same slot with the same deduplication id, and the run id makes a second start a no-op. If a send fails, roll back, and the slot stays due.
4. **Catch-up window, then skip.** A slot more than 15 minutes late is skipped, and `next_run_at` moves to the next future slot. That's Temporal's catch-up window ([Schedules](https://docs.temporal.io/evaluate/features/schedules)). A restart never fires a burst, and "9am" never arrives at 2pm.
5. **Overlap: skip.** This is Temporal's default. If the trigger's previous run is still running, the slot is refused as `overlap`. `FireTrigger` jobs share `groupId = triggerId`, so admit-then-start is serial per trigger. That is the existing daily-cap pattern.
6. **Pause on failure.** A broken key or the daily cap pauses the trigger with one notice (exists). A failed run doesn't pause it.
7. **Time zone per job, stored in UTC.** `next_run_at` is UTC and computed in the owner's Slack time zone (`chat_members.time_zone`). When that zone changes, `advance` recomputes, because Hermes found that a stored instant read in a different zone skips or doubles slots ([Hermes cron internals](https://hermes-agent.nousresearch.com/docs/developer-guide/cron-internals)). An invalid or unknown zone falls back to UTC and logs once.
8. **Spread the top of the minute.** `FireTrigger` gets `delaySeconds` of `hash(triggerId) % 60` for `Due`. That's deterministic, so retries land in the same second, and 9:00 doesn't hit model rate limits all at once.
9. **No in-process timers.** `Schedule.cron` and `makeWake` are fine inside one process but are lost on restart, so the clock is the database. The tick itself is `ensure_schedule "${APP}-trigger-tick" "rate(1 minute)" TriggerTick` in `infra/server.sh`, plus `every("1 minute", …)` in `local-schedules.ts` for local runs.

**Tests** (`TestClock`, the fake queue, and the integration database):
- two ticks racing claim disjoint rows;
- a repeated tick sends nothing new;
- a commit failure after a send starts one run;
- the 15-minute catch-up skip;
- an overlap skip;
- New York and London at a DST change, for both the gap and the repeat;
- a zone change recomputes;
- a team trigger from a non-admin is refused.

## Replies and destinations

**`replies`** maps onto RunGate, which already exists:
- `draft`: the grant is `TRIGGER_TOOLS` (read plus `messages_draft`, `threads_draft_reply`, `runs_report`), as today.
- `post`: the grant adds `messages_send` and `threads_reply`, pre-unlocked, so they need no `ask`. RunGate's existing place check (`strays(grant.place, input)`) still holds them to the trigger's place: the source thread for a `Message` rule, or the `Channel` destination for a schedule. An agent with `post` can't write anywhere else.
- The editor shows the field as a pill, "Drafts replies" or "Posts replies". The describer sets `post` only when the words say so ("immediately", "straight away", "post", "reply directly"). The eval set has negatives such as "reply to them", which stays `draft`.

**`to`** is what Avazal itself sends from the run's `runs_report`. Agents never need delivery rights. `deliveriesFor` is pure:
- `Me`: a bot DM with the summary and links (S1 `SlackSurfaces.postDm`), falling back to in-app.
- `Thread`: the run card (exists, `RunReplies.refresh`).
- `Channel`: the summary posted by the bot if `post`, otherwise a draft in the owner's DM with a Post button.
- `InApp`: a notice with reason `agent`.
- **Quiet:** a report with an empty summary delivers nothing. The prompt packet says so, matching OpenClaw's `NO_REPLY` ([OpenClaw automations](https://docs.openclaw.ai/cron-vs-heartbeat)).
- One delivery per run and destination, keyed in `assistant_nudges`.

## Agents and billing

- **`Avazal`** is the hosted `AgentLoop` (`ambient-backend.md` PR 4) on Avazal credits. Each run is metered with `Billing.track(org, "agent_runs")` against an Autumn feature. Without balance, the trigger pauses with reason `no_credits`, a third `PauseReason`, and the existing paused row and notice apply.
- **`Connected`** is a member's or workspace's key (exists). A Claude or Codex subscription is a connection kind when `ambient-backend.md` PR 1 adds it. Nothing in this plan changes for it.
- **Tools for Avazal's agent:** `operationsAt("read")`, `owed_list` and `runs_report`, plus the `replies` arm. It has no code or shell tools, which is why it's cheap and safe to default to.

## One tool surface

Each action is a public operation, so the catalog (`packages/schema/src/public/catalog.ts`) makes it a tool for MCP, the CLI and run grants at the same time:

| Operation | Risk |
|---|---|
| `triggers_list`, `triggers_get`, `triggers_describe` | read |
| `triggers_create`, `triggers_update`, `triggers_pause`, `triggers_remove`, `triggers_run_now` | inApp |
| `settings_get` | read |
| `settings_update` | inApp |
| `owed_list` | read |

- A trigger that an agent creates is saved off, and the owner gets one "Turn on" card. Only a person switches a trigger on (Triggers guardrail 1).
- `triggers_run_now` is the editor's "Try it". It runs once and delivers only to the owner, with `replies` forced to `draft`.
- Handlers call the existing `Triggers` service, and the web app's endpoints call the same methods.

## Plain words to a rule

`TriggerDescriber.describe` makes one structured-output call (`DraftModel.generate`, `AI_DRAFT_MODEL`). The model fills words, and the server resolves them to ids with lookups that already exist. The model never sees or invents an id.

1. **The model returns** `{ name, when: { kind, type?, priority?, where?, from?, about?, days?, at? }, agent?, prompt, replies, to }`, as a schema in `packages/schema/src/ambient/triggers/describe.ts`.
2. **The server resolves the words:**
   - the agent name against `HarnessKeys.list`, with "Avazal" or none meaning `Avazal`;
   - channels and people against chat reads;
   - "customers" to `from: external` (`authorKindOf`);
   - type and priority words to their literals.
3. **Topics the fields can't express** become `about`, which is the Jev topic question already asked in the classify call.
4. **The result decodes with `TriggerDraft`,** so every schema rule above applies. If a name is ambiguous, an agent is missing, or a time has no day, it returns `Clarify { question, choices }` instead of guessing.
5. **Edits send the current draft,** and the editor shows only the fields that changed.

People can type it at the top of Settings → Triggers, in a DM to the Avazal bot (the reply is the rule as one sentence plus Save, Edit and Cancel), or through any agent over MCP.

**Evals** (`packages/ai/evals/trigger-describe`): the eight rules above plus 40 more, scored on exact fields. They include 10 that should come back as `Clarify`, and 10 negatives for `replies: "post"`.

## Jev, which every message rule depends on

`AmbientClassifier` sends Jev one batch of questions per live chat message (`packages/ai/src/domain/ambient/questions.ts`):
- `message_type`: bug, question, request, feature request or other;
- `is_incident`;
- `asks_action`;
- one `about_n` per topic that an enabled trigger in the org uses.

Priority rules turn the answers into urgent, attention, normal or quiet. Message rules match on those fields plus where and from.

| Gap | Change | Lands with |
|---|---|---|
| Edited messages are never labelled | Relabel inside the 15-minute window when the text changes. `labels.exists` compares a text hash. | J1 |
| Short asks ("eta?") skip Jev | Send short messages in DMs and threads to Jev too | J1 |
| Answered asks stay owed | An `answers` brain link clears the ask | Slack S3 |
| No eval loop | `ambientFeedback` (corrected, `not_a_match`, `not_ask`, `not_mine`) feeds `packages/ai/evals/ambient`. A policy change reports precision per question and bumps `AMBIENT_POLICY_VERSION`. | J1 |
| Privacy | Name Jev in the privacy policy. The `assistant` switch also stops chat classification. | Owner; one check in code |

**Targets** before anything runs outside the owner's workspace: `message_type = bug` precision of at least 0.85, since rules 1 and 2 depend on it, and `asks_action` of at least 0.8.

## Build steps

| Step | Scope | Depends on |
|---|---|---|
| **A0 Feature flag** | The `triggers` Autumn feature across API, engine, Jev topics and web, as above | Owner creates the feature in Autumn |
| **A1 Schedules** | `TriggerWhen` and the migration (existing rows become `Message`), `next_run_at` and the partial index, `nextSlot` and `slotDecision`, `TriggerClock` and the tick, `Fired`, `FireTrigger`, `admit` extracted, the `Due` packet, a `Schedule` run source, and the When pill with day and time pickers (Paper board first) | — |
| **A2 Destinations and replies** | `replies`, `to`, `grantFor`'s `post` arm, `deliveriesFor`, `RunDelivery`, and the two editor pills | Slack S1 for `Me` and `Channel` (in-app until then) |
| **A3 Tools** | the operations above, agent-created triggers saved off, and the Turn on card | Slack S3 for `owed_list` |
| **A4 Plain words** | `TriggerDescriber`, the describe input, the bot DM entry, and evals | A1–A3; Slack S2 for the DM buttons |
| **A5 Avazal agent** | `TriggerAgent.Avazal` on the hosted loop, Autumn metering, the `no_credits` pause | `ambient-backend.md` PR 4 |
| **J1 Jev gaps** | edits, short asks, the eval loop | — |

A0 goes first, so every later step ships dark. Rule 1 works after A1 and A2. Rules 3–5 need A5, or a connected Claude key before it. Rules 6–8 need A1 and A2, plus A5 for the Avazal ones. A1 is the only step with new moving parts, and it's mostly the clock.
