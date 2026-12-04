# Triggers

This is the original message-trigger plan. Its statuses, guardrails, and API names describe that rollout. See [Triggers v2](triggers-v2.md) and the [Slack and GitHub rollout](triggers-slack-github.md) for later designs, and [trigger run context](../agents/trigger-run-context.md) for the implemented prompt and delivery behavior.

Status: in progress. T1 (shared toolbar), T2 (model, storage, matcher, CRUD API), T2b (label hook) and T3 (dispatch and guardrails) are built; past matches are next. This is the ship plan for **Triggers**, the one kind of rule a person writes in Avazal. Product context, the taxonomy and classification are in [`ambient.md`](ambient.md); the run contract, connections, `RunGate` and runs history are in [`ambient-backend.md`](ambient-backend.md). Design: Paper "avazal premium", page [Final · triggers](https://app.paper.design/file/01M7XEESM8A9PB8AWEJ3SSPFKJ/p-Q-1) (boards 1 · List, 2 · Editor, 3 · History, 4 · In chat, 5 · Empty, 6 · Paused).

## What a trigger is

A trigger is a rule a person writes: when a classified message matches, send it to one agent with a prompt. Avazal's own classification and links never start runs. Only a trigger that a person wrote and switched on can.

> When [High Bug] in [#support] → [Claude Code] "Find the cause…"

| Part | Choices |
|---|---|
| **When** | Type and/or priority, a custom label (once `ambient.md` A7 ships), and *about* in plain words |
| **Where** | A channel, DMs, email, or Slack Connect |
| **From** | A person, a team (Slack user group), or a customer org |
| **Then** | Always one connected agent (Claude Code, Codex, Cursor, Devin) with a plain-text prompt. The agent always receives the message, its thread and its links. Prompts contain no tokens or variables |

Conditions are AND; for OR, write a second trigger. The editor has five things: name, the When pills, the agent pill, the prompt, and Cancel/Save. The pills are the pickers, and "+ condition" is muted text. Past matches from the last 14 days show under the card, each with a hover-only "Not a match".

**Fixed behaviour, not settings:**

1. Runs automatically while the trigger is on. There is no Suggest mode.
2. Read only, plus draft PRs and draft thread replies. Anything outward needs a person's approval inside the run (an `ask`).
3. At most 20 runs a day per trigger, one run per thread, new messages only, never backfill.
4. Team triggers run on a workspace (shared) API key, never a personal key or subscription, and need admin rights.
5. A broken key or the daily limit pauses the trigger: its row keeps the same columns, the On cell reads a muted "Paused" in place of the switch, Last run shows the reason ("Until midnight" or "Key revoked"), a revoked key adds Reconnect at the end of the trigger cell, and the owner is told once.

## What exists, verified

Everything below was checked in code at `93b0a73`. The plan is built on it.

| Need | Exists today | Gap |
|---|---|---|
| Classification | Mail only: `Classifier` (`packages/ai/src/services/classification/classify.ts`), two `noul` questions (`packages/ai/src/domain/questions.ts`), Jev (`packages/ai/src/services/jev/jev.ts`), stored in `mail_classifications`. The only post-classify hook is `DraftTrigger.afterClassified` (mail-only signature) | No chat classification: `ambient.md` A1 / `ambient-backend.md` PR 3 builds it |
| Live chat arrivals | `process` in `packages/chat-sync/src/services/ingest/ingest.ts` applies `{ live: true }` changes, then `announceAppReplies` reads the optional `AppReplies` port with `Effect.serviceOption`. Backfill and history go through `ChatBackfill` / `ChatHistoryStep`, never this path. `ingest-follow-ups.ts` handles fetch and reconcile follow-ups, not messages | — |
| Runs | One table, `agent_runs` (`packages/db/src/schema/agents/coding-agents.ts`), with a sealed `source`. `RunSource` is `Direct \| ChatThread \| Object` (`packages/schema/src/agents/runs/run.ts`). `RunControl.start(member, draft)` (`packages/agents/src/services/run-control.ts`) opens the key, inserts with `onConflictDoNothing`, and returns the existing run on a repeat id. `messageRunId` hashes org, message and key (`run-ids.ts`) | No origin and no trigger id. `AgentRunsApi.list` takes no query (`runs-api.ts`). `RunStore.list` is requester-only |
| Agents | `HarnessId` = `capy, cursor, devin, claude, codex, fake` (`harness.ts`). `HARNESS_INFO.codex.key = null` (`catalog.ts`), so Codex is a link mirror only. `KEY_HARNESSES` is the one list of key-backed agents | Codex needs the OpenAI connection and hosted loop (`ambient-backend.md` PRs 1 and 4) |
| Keys | `agent_credentials` with `shared`, `status ok \| broken`, last-4 `hint` (`harness-keys.ts`). `run-watcher.ts` `onError` marks a key `broken` on `unauthorized`. PR #568 made unknown statuses read as `broken` (fail closed). PR #560 changed only the plan | The `agent_connections` rename is `ambient-backend.md` PR 1. This plan uses today's names, which follow that rename when it lands |
| Admin | `agent: ["manage"]` (`packages/schema/src/access/org-permissions.ts`), checked by `requirePermission` (`apps/server/src/http/permit.ts`) | Not applied to shared keys yet |
| Tool risk | Scopes only (`rpc.ts` `RequiredScope`, `agent-authentication.ts`). `readOnly`/`reachesPeople` are MCP hints in `mcp-server.ts`, not enforced | `RunGate` and `risk` are `ambient-backend.md` PR 2 |
| Draft tools | Mail: `threads.draft_reply` (`packages/schema/src/public/mail.ts`). Chat drafts exist as a dashboard API (`/v1/chat/drafts` in `packages/schema/src/chat/api/surfaces.ts`, `chat-drafts.ts`) | No public chat draft tool |
| Jobs | `JobQueue` envelopes with `deduplicationId`, `groupId` and `delaySeconds ≤ 900`, `Outcome.Defer` (`packages/jobs/src/job-queue.ts`), `makeEnqueuer` (`enqueuer.ts`) | No primitive waits until midnight, so a pause is a column, not a job |
| Notices | `NoticeReason` includes `agent` (`packages/schema/src/chat/notices/notice.ts`). `notice-rules.ts` is per-user notification preferences (mute, DND, keywords), not a condition model | No server-side one-off notice: `notices.send` is `ambient.md` A5 |
| Condition model | `FilterOp` (`Is`, `IsNot`, `Contains`, `Empty`, `NotEmpty`, `Before`, `After`) and `TaskFilter { fieldId, op }`, AND-ed in a view (`packages/schema/src/tasks/tasks.ts`), evaluated by the pure `matchesFilter` (`apps/web/src/tasks/filters/filter-match.ts`) | Lives under tasks; evaluator is web-only |
| Table | `DataTable` (`packages/ui/src/components/tables/data-table.tsx`): columns, `Group` blocks with sticky headers, hover rows, hover actions. Used by Todo. `grid-table.tsx` is a plain HTML table for markdown blocks | — |
| Toolbar | Todo-bound: `TasksToolbar`, `TasksSearch`, `FilterMenu`/`FilterFields`/`FilterValues`, `ViewChips`, `ViewTabs` all read `useTasks()` | Extracted in PR T1 |
| Pills | `Pill` (`packages/ui/src/components/pill/pill.tsx`), `AgentMark`/`AgentLabel` (`apps/web/src/components/agents/agent-mark.tsx`), `RunStateMark` (`run-state-mark.tsx`), `RunChip` and `RunStatusGlyph` (`apps/web/src/objects/runs/`), `ChannelRowIcon`, `Avatar`, `PriorityBars` | **The ambient pill does not exist.** A message's runs render as full `RunCard`s (`apps/web/src/components/chat/message/message-runs.tsx`) |
| Thread context | `threadQuote` and friends in `apps/web/src/agents/message-quote.ts` are pure over `ChatMessage` and `RichText` | Web-only, so a server-started run can't use them yet |

## Reuse map

| Plan concept | Reused | What changes |
|---|---|---|
| Classified input | The ambient label (`Classification` in `packages/schema/src/ambient/`, written by `AmbientClassifier`, `ambient.md`) and the mail `Classifier` | Nothing new classifies. *About* and custom-label conditions compile to `noul` questions that join the **same** `jev.decide` call as the label (below) |
| Hook point | The `MessageArrivals` port that `ambient.md` adds next to `AppReplies` in `ingest.ts`; for mail, the end of `Classifier.classify` | The matcher runs inside the classify job, right after the label is written. No new port, no second job type for matching |
| Conditions | `FilterOp` and `TaskFilter`, moved to `packages/schema/src/filters/filter.ts` as `Filter`, with `matchesFilter` moved beside it | `TaskFilter` is deleted in favour of `Filter`; Todo imports the new path. `TriggerCondition` is `Filter` over a closed set of trigger fields |
| Run | `agent_runs`, `RunControl.start`, `RunFeed`, `run-watcher.ts`, `RunCard` thread UI | `agent_runs.trigger_id` (plaintext, indexed) and `RunView.triggerId`. Source stays `ChatThread` (chat) or `Object` (mail thread). No new run table, state or event |
| Packet | `ambient-backend.md` `MessageRuns.start` and `RunPacket`; `threadQuote` from `message-quote.ts` | `message-quote.ts` moves to `packages/schema/src/agents/runs/message-quote.ts` so web and server build the same quote. `MessageRuns.start` is built in PR T3 for vendor harnesses; `ambient-backend.md` PR 4 adds the hosted branch to the same function |
| One run per thread | `hashedRunId` + `store.create` `onConflictDoNothing` (`run-ids.ts`, `run-control.ts`) | `triggerRunId(org, triggerId, threadKey)` |
| Daily cap, serial per trigger | `JobQueue` `groupId` (FIFO per group) and `deduplicationId` | Dispatch jobs use `groupId = triggerId`, so the count-then-start is serial per trigger |
| Read only + drafts | `RunGate` grant and `risk` (`ambient-backend.md` PR 2); `threads.draft_reply`; `/v1/chat/drafts` | One new catalog op, `messages.draft` (`rpcFrom` the existing endpoint, `risk: inApp`) |
| Keys and admin | `agent_credentials.shared`/`status`, `HarnessKeys.usable`, `keys.mark`, `requirePermission({ agent: ["manage"] })` | — |
| Pause notice | `notices.send` (`ambient.md` launch effects) with the existing `agent` reason | One template, `trigger_paused` |
| Not a match | `ambient_feedback` (`ambient.md` Storage) | Gains `trigger_id`; kind `not_a_match` |
| History | `AgentRunsApi.list` + the `RunsQuery` URL schema `ambient-backend.md` already adds | `RunsQuery` gains `origin` and `triggerId` |
| List, History tables | `DataTable` with `Group` blocks; the shared table toolbar from PR T1 | — |
| Sentence pills | `Pill`, `AgentMark`, `ChannelRowIcon`, `Avatar`, `PriorityBars`, the shared filter value menus | — |
| In-chat state | The one ambient pill (`ambient-backend.md` PR 8), `RunStateMark`, `AgentMark`, `RunChip` | The pill gains a `Run` state. Trigger runs leave `MessageRuns`/`RunCard` |
| Settings | `SETTINGS_GROUPS` (`apps/web/src/settings/settings-sections.ts`), one route file per section, `SettingsSection` | One entry in the Agents group, one route, one folder |
| Buttons, toggle, empty | `Button` `brand`/`outline` (`packages/ui/src/components/buttons/`), `Switch` (`inputs/switch.tsx`), `EmptyState` `table` variant | — |

### Duplication this plan removes

| Duplicate | Where | Resolution |
|---|---|---|
| Two search inputs | `TasksSearch` (`components/tasks/tasks-search.tsx`) re-implements `packages/ui/src/components/search-field` | T1: the toolbar's search is `SearchField` with the expand-on-click behaviour; `TasksSearch` is deleted |
| Two tab rows with counts | `ViewTabs` + `view-tab-button.tsx` beside `packages/ui/src/components/tabs` (`tabs-count.tsx`) | T1: ui `Tabs` gains the overflow fold from `ViewTabs` (`useTabFit`); `ViewTabs` is deleted |
| Two filter menus | `components/chat/home/filter-menu.tsx` (single choice over `FilterOption`) and `components/tasks/menus/filter-*` | T1: both live in the shared toolbar, as `TableToolbar.Filter` (fields → values → chips) and `TableToolbar.Choice` (single value). The home screen keeps its look |
| Filter model under tasks | `FilterOp`/`TaskFilter` in `tasks.ts`, matcher in `apps/web` | Landed in T1: one `Filter` in `packages/schema/src/filters/filter.ts`, evaluated by the same pure `matchesFilter` (`filters/matches-filter.ts`) in web and server; `TaskFilter` is deleted |
| Repeated literal lists | `HARNESSES` and `RUN_STATES` in `coding-agents.ts` copy `HarnessId` and `RunState` | T3: the DB checks read `HarnessId.literals` and `RunState.literals`. No trigger list copies them a third time: the agent picker reads `KEY_HARNESSES` |
| Thread quote on the client only | `message-quote.ts` | T3: moved to `packages/schema`, shared |
| A second rule model | `ambient.md` planned `ambient_rules` with suggest/auto and one Avazal effect, beside triggers | Removed. Triggers are the one rule model (`ambient.md` → Triggers) |
| A second message run source | `ambient-backend.md` planned `RunSource.Message`, which repeats `ChatThread` | Removed: chat runs use `ChatThread`, mail runs use `Object` with the thread's `ObjectId` |
| Run "trigger" field | `ambient-backend.md` named the handed-off message `RunView.trigger`, which collides with this feature | Renamed `RunView.message` |

## Effect architecture

Follows `.agents/skills/effect/SKILL.md`: Schema first with derived types, `Context.Tag` services with `*Live` layers, one `Effect.fn("Service.method")` span per method with ids only (never prompts or message text), `Clock` for time, `Config` for limits, thin handlers.

### Schema (`packages/schema/src/`)

```ts
// filters/filter.ts (moved from tasks/tasks.ts, unchanged members)
export const FilterOp = Schema.Union(Is, IsNot, Contains, Empty, NotEmpty, Before, After);
export const Filter = Schema.Struct({ fieldId: Schema.String, op: FilterOp });

// ambient/triggers/trigger.ts
export const TriggerId = Schema.String.pipe(Schema.startsWith("trg_"), Schema.brand("TriggerId"));
export const TriggerScope = Schema.Literal("team", "personal");
export const TriggerField = Schema.Literal("type", "priority", "label", "about", "where", "from");
export const TriggerCondition = Schema.Struct({ ...Filter.fields, fieldId: TriggerField });
export const TriggerConditions = Schema.NonEmptyArray(TriggerCondition).pipe(Schema.maxItems(6));
export const PauseReason = Schema.Literal("daily_limit", "key_broken");

export const Trigger = Schema.Struct({
  id: TriggerId, name: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(60)),
  scope: TriggerScope, ownerId: Schema.String,
  when: TriggerConditions,
  agent: Schema.NullOr(AgentPick),        // existing { credentialId, targetId } from run.ts; null once the key is deleted
  prompt: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(2_000)),
  enabled: Schema.Boolean,
  paused: Schema.NullOr(Schema.Struct({ reason: PauseReason, until: Schema.NullOr(Schema.Date) })),
  lastRunAt: Schema.NullOr(Schema.Date),
});
export const TriggerDraft = Schema.Struct({ name, scope, when, agent: AgentPick, prompt }).pipe(Schema.filter(noPrivatePlacesOnTeam));
```

Field values reuse existing ids and the `VIEWER`-style `@` tokens from `tasks.ts`: `type` and `priority` take `MessageType` and `Priority` literals (`ambient.md`); `where` takes `ConversationId`s or `@dms`, `@email`, `@slack-connect`; `from` takes `member:<ExternalId>`, `team:<usergroup ExternalId>`, `org:<org ExternalId>`; `about` and `label` use `Contains { text }` and `Is { values: [labelId] }`. A decode-time `Schema.filter` rejects `@dms` and `@email` on `team` triggers (Guardrail 8).

Runs: `RunView` gains `triggerId: Schema.NullOr(TriggerId)`. `RunDraft` (the client payload) does **not** gain it, so a client can never mark a run as trigger-started.

**Errors** (`ambient/triggers/errors.ts`, `Schema.TaggedError` with `HttpApiSchema` status): `TriggerNotFound` 404, `TriggerLimit` 409 (50 per org), `SharedKeyRequired` 422 (team trigger on a personal key), `AgentUnavailable` 422 (agent not connected or `broken`). Admin checks reuse `HttpApiError.Forbidden` from `requirePermission`.

### Services and files

| Piece | File | Notes |
|---|---|---|
| `matchTrigger(trigger, subject) → boolean`, `prefilter(triggers, facts) → readonly Trigger[]`, `aboutTopics(triggers, max) → readonly string[]` | `packages/ambient/src/domain/triggers/match.ts` (built) | Pure. `TriggerSubject` is one `FilterKey[]` per `TriggerField` (`facts` is its `where` + `from` part), so every condition is `matchesFilter` over keys, AND across conditions. Only an enabled, unpaused trigger with an agent matches. The label hook builds the subject from the label, the answered *about* topics and the data facts, and builds none for a `fallback` label |
| `threadKey(message)` | `packages/ambient/src/domain/triggers/thread-key.ts` | Chat: `conversationId:threadRootId ?? messageId`. Mail: thread id |
| `TriggerStore` (built: `list`, `enabledFor(org)`, `get`, `count`, `insert`, `update`, `setEnabled`, `remove`, `load`, `pause`) | `packages/ambient/src/repositories/trigger-store.ts` | Drizzle, sealed `name`, `when`, `prompt` (`SealedTriggers`). `lastRunAt` is `max(agent_runs.created_at)` by `trigger_id`; `paused` reads as `null` once `paused_until` has passed. `setEnabled(true)` sets `enabled_at` and clears the pause and `notified_at` |
| `Triggers` (built: CRUD and `toggle`; `pastMatches`, `notAMatch` come with the label hook) | `packages/ambient/src/services/triggers.ts` | Admin and key checks live here, not in handlers. The agent is checked on create, update and switching on, against `HarnessKeys.list`: missing or `broken` → `AgentUnavailable`, a team trigger on an unshared key → `SharedKeyRequired`. Someone else's personal trigger reads as `TriggerNotFound` |
| `TriggerMatches.onMatch({ trigger, conversationId, messageId, threadId? })` (built, T3) | Port `packages/ambient/src/services/trigger-matches.ts`; live layer `TriggerMatchesLive` in `services/dispatch/trigger-dispatch.ts` | The label hook calls it after matching (read with `Effect.serviceOption`). It runs the guardrails, then `RunControl.startForTrigger`. No job type: dispatch runs inside the classify job, and the cap is serialised in Postgres instead of by a queue group |
| Packet (built, T3) | [`trigger-packet.ts`](../../packages/ambient/src/services/dispatch/trigger-packet.ts) | T3 passed the plain prompt, a fixed read-only note (draft PRs, draft replies, ask first), and the thread quote. It used source `ChatThread`, `bound: false` and the trigger name as title. Slack still uses the same unbound source; current runs title from the matching message when possible, falling back to the trigger name. The linked guide above explains current delivery instructions and follow-ups. |
| `RunControl.startForTrigger(member, draft, { runId, quota })` (built, T3) | `packages/agents/src/services/run-control.ts` | Same start path as `start`, but inserts with `RunStore.createWithin`: under a per-trigger advisory lock it returns the existing run for `runId`, fails `DailyRunLimit` when today's count reaches `quota.limit`, else inserts with `trigger_id` |
| Handlers | `apps/server/src/routes/ambient/triggers.ts` | Thin |

```ts
export class Triggers extends Context.Tag("@avazal/ambient/Triggers")<Triggers, {
  readonly list: (member: Member) => Effect.Effect<readonly Trigger[]>;
  readonly create: (member: Member, draft: TriggerDraft) => Effect.Effect<Trigger, TriggerLimit | SharedKeyRequired | AgentUnavailable | Forbidden>;
  readonly update: (member: Member, id: TriggerId, draft: TriggerDraft) => Effect.Effect<Trigger, TriggerNotFound | SharedKeyRequired | AgentUnavailable | Forbidden>;
  readonly toggle: (member: Member, id: TriggerId, enabled: boolean) => Effect.Effect<Trigger, TriggerNotFound | AgentUnavailable | Forbidden>;
  readonly remove: (member: Member, id: TriggerId) => Effect.Effect<void, TriggerNotFound | Forbidden>;
  readonly pastMatches: (member: Member, when: TriggerConditions, scope: TriggerScope) => Effect.Effect<readonly PastMatch[]>;
  readonly notAMatch: (member: Member, id: TriggerId, message: MessageRef) => Effect.Effect<void, TriggerNotFound>;
}>() {}

export class TriggerMatches extends Context.Tag("@avazal/ambient/TriggerMatches")<TriggerMatches, {
  readonly onMatch: (input: TriggerMatch) => Effect.Effect<void>;
}>() {}
```

`TriggersLive` is `AmbientLive`; `TriggerMatchesLive` sits above `RunControlLive` in `apps/server/src/layers/app.ts` (`withTriggerDispatch`). `packages/ambient` reads `HarnessKeys`, `RunControl` and `ChatReads`.

### Hook into the pipeline

```
Arrival   chat: MessageArrivals (ingest.ts, live only)   mail: Classifier
Prefilter cached enabledFor(org) → prefilter(where, from) → candidates
Classify  the same jev.decide call: type, incident, asksAction + aboutQuestions(candidates)
Match     matchTrigger per candidate over label + answers (pure)
Dispatch  TriggerMatches.onMatch → guardrails → RunControl.startForTrigger
```

The prefilter keeps classification cost flat: *about* questions are asked only for triggers whose where and from already match, and at most 3 per message (`Config`). A message with no candidate triggers costs exactly what `ambient.md` costs. When classification falls back (`source: "fallback"`), nothing matches: a model failure never starts a run.

### `TriggerMatches.onMatch`, in order (built)

Each refusal is a log `trigger match refused` with `reason` and the trigger, conversation and message ids, inside the `TriggerDispatch.fire` span.

1. Reload the trigger (`TriggerStore.load`). Gone, off, paused or agentless → `off`/`gone`.
2. The owner left the org → `no_owner`; a team trigger whose owner is no longer an admin → `not_admin`.
3. Read the thread as the owner with `ChatReads.replies`. Not readable, or the message isn't in it → `unreadable`.
4. `message.sentAt < enabled_at` → `before_enabled` (never backfill).
5. `keyProblem` (shared with `Triggers`): missing, `broken`, or a team trigger on an unshared key → `pause("key_broken")`.
6. `RunControl.startForTrigger` with `triggerRunId(org, triggerId, conversationId, threadRootId)` and the quota from the owner's day (`dayWindow`, `user.time_zone`, UTC fallback). An existing id returns the existing run. `DailyRunLimit` → `pause("daily_limit", nextMidnight)`; `CredentialNotFound` or an `unauthorized` start → `pause("key_broken")`.

`TriggerStore.pause` only writes when the trigger is on and not already paused, and sets `notified_at` in the same update, so it returns `true` exactly once per pause. `Trigger.paused.since` is that `notified_at`. Today the owner's notice is built client-side from `paused.since`: `pauseNotices(triggers, viewerId)` (`packages/schema/src/ambient/triggers/pause-notice.ts`) gives the owner one `agent` notice per pause, id `trigger:<id>:paused:<since>`, body from `PAUSE_LABEL` ("Until midnight" / "Key revoked"), which the Last run cell also reads. `slack-app-implementation.md` S4 moves it server-side, as it does run notices: `TriggerDispatch` sends it through `Notify` (template `trigger_paused`, same step key), and S4 deletes `use-pause-notices.ts` and `pauseNotices`. `PAUSE_LABEL` stays. A run that later fails `unauthorized` marks its key `broken` (`run-watcher.ts`); the trigger pauses on its next match.

Reconnect opens the existing connect dialog (`apps/web/src/components/settings/agents/connect-credential-dialog.tsx`). Saving a new key for that agent repoints the owner's paused triggers and clears `key_broken`. `daily_limit` clears itself when `until` passes; no sweep is needed.

## Storage

T2 shipped `triggers` and `agent_runs.trigger_id` in one migration (`0101_triggers.sql`), with the table defined beside `agent_runs` in `packages/db/src/schema/agents/coding-agents.ts`. `ambient_feedback.trigger_id` follows `ambient_feedback` (PR 3).

| Table | Columns | Notes |
|---|---|---|
| `triggers` | `id`, `organization_id`, `owner_user_id`, `scope` (`team \| personal`), sealed `name`, sealed `when`, sealed `prompt`, `credential_id` (FK, set null), `target_id`, `enabled`, `enabled_at`, `paused_reason`, `paused_until`, `notified_at`, `created_at`, `updated_at` | Index `(organization_id, enabled)`. `sameTenant` FK to members, as `agent_runs`. `notified_at` is cleared on resume, so each pause notifies once |
| `agent_runs` | + `trigger_id` (FK `triggers`, set null) | Index `(organization_id, trigger_id, created_at)` for the cap and History |
| `ambient_feedback` | + `trigger_id`; `kind` gains `not_a_match` | Already planned in `ambient.md` |

No `trigger_runs`, no history table, no counters.

## API contract

`TriggersApi` is an `HttpApiGroup` in `packages/schema/src/ambient/triggers/api.ts`, in the style of `AgentRunsApi` (`runs-api.ts`), with `Authentication` middleware.

| Endpoint | Payload → success | Errors |
|---|---|---|
| `GET /v1/triggers` | → `Trigger[]` (team + the viewer's personal) | — |
| `POST /v1/triggers` | `TriggerDraft` → `Trigger` 201 | `TriggerLimit`, `SharedKeyRequired`, `AgentUnavailable`, `Forbidden` |
| `PUT /v1/triggers/:id` | `TriggerDraft` → `Trigger` | `TriggerNotFound`, `SharedKeyRequired`, `AgentUnavailable`, `Forbidden` |
| `PUT /v1/triggers/:id/enabled` | `TriggerSwitch { enabled }` → `Trigger` | `TriggerNotFound`, `SharedKeyRequired`, `AgentUnavailable`, `Forbidden` |
| `DELETE /v1/triggers/:id` | → 204 | `TriggerNotFound`, `Forbidden` |
| `POST /v1/triggers/matches` | `{ scope, when }` → `PastMatch[]` (≤ 50, last 14 days) | — |
| `POST /v1/triggers/:id/misses` | `{ message: MessageRef }` → 204 | `TriggerNotFound` |
| History | `GET /v1/agents/runs?origin=trigger&triggerId&state&cursor` (`AgentRunsApi.list` + `RunsQuery`) | — |

`PastMatch = { message: MessageRef, excerpt, conversationId, sender, at }`. Past matches run the pure matcher over `ambient_labels` from the last 14 days that the viewer can read; *about* conditions ask Jev only for messages that pass the other conditions, at most 50 per request. Past matches never start runs. Run visibility: `RunStore.find` and `list` also return runs whose `trigger_id` points at a team trigger in the viewer's org (read only), so the in-chat pill and History work for every member.

## Guardrails as code

| # | Guardrail | Code | Test |
|---|---|---|---|
| 1 | Only an enabled, person-written trigger starts a run | `TriggerDispatch` is the only caller of `MessageRuns.start` with an origin; `RunDraft` has no `triggerId` | Classify, link and match the labelled set with no enabled triggers → no `agent_runs` row (`ambient.md` R12); a `POST /v1/agents/runs` with `triggerId` in the body decodes without it |
| 2 | Runs automatically; no suggest | No mode field in `Trigger` | Schema test |
| 3 | Read only + drafts; outward needs an ask | Trigger runs get the grant `read ∪ { messages.draft, threads.draft_reply, report, ask }`; `RunGate` returns `AskFirst` for anything outward. The packet tells vendor agents to open PRs as drafts, and the existing own-tools label applies to vendor tools | `run-gate.test.ts`: `messages.send` from a trigger run → `AskFirst`; `messages.draft` → ok |
| 4 | 20 runs a day per trigger | Step 5, serial per trigger via `groupId` | 21 matches in a day → 20 runs, trigger `daily_limit` until the owner's midnight, one notice |
| 5 | One run per thread | `triggerRunId` + `onConflictDoNothing` | Two matching messages in one thread → one run; the same message delivered twice → one run |
| 6 | New messages only, never backfill | Live ingest only; step 2 | `ChatBackfill` and `ChatHistoryStep` over matching history → no job; a message older than `enabled_at` → no run; `matches` endpoint → no run |
| 7 | Team triggers: shared key, admin | `requirePermission({ agent: ["manage"] })` in `Triggers`; `SharedKeyRequired`; step 4 | Member creates a team trigger → 403; team trigger on a personal key → 422; a key unshared later → `key_broken` pause |
| 8 | Team triggers can't read private places | `@dms` and `@email` only on `personal`; step 3 | Decode test; owner removed from a channel → no run |
| 9 | Never a subscription | Triggers pick `AgentPick.credentialId`, which is only API keys today; when `Connection` lands, `TriggerDraft` accepts `ApiKey` only (`ambient-backend.md`, "Another user's activity must not trigger requests") | Schema test once PR 1 lands |
| 10 | Pause and tell the owner once | `pause` + `notified_at`; `notices.send` template `trigger_paused` | Ten refused matches while paused → one notice; resume then pause again → a second notice |
| 11 | A model failure never starts a run | `fallback` labels and failed *about* questions match nothing | `jev-memory` failure → no `TriggerFired` |

Limits come from `Config`: `TRIGGER_DAILY_RUNS = 20`, `TRIGGERS_PER_ORG = 50`, `TRIGGER_PAST_DAYS = 14`.

## Frontend

Follows `.agents/skills/charlie/SKILL.md`: TanStack Query for server state, TanStack Form for the editor, one component per file, compound components with `state`/`actions`/`meta` context, no `useEffect` for derived state, generic parts in `packages/ui`.

### Shared table toolbar (PR T1)

`packages/ui/src/components/table-toolbar/`: `TableToolbar` with `Root`, `Tabs` (ui `Tabs` + `Tabs.Count`, overflow fold), `Search` (`SearchField`), `Filter` (field list → value menu → `Chips` row with "+" and Clear), `Choice` (single value) and `Action` (the brand `Button`, `n` shortcut via `useShortcutClick`). Its filter model is `FilterField = { id, label, icon, ops, values(query) }` over `Filter`. `tool-class.ts` and `table/sheet-icons.tsx` move into the folder. Todo maps `TaskField` to `FilterField` in `apps/web/src/tasks/filters/task-filter-fields.ts` and keeps `ViewSave` beside the chips. No visual change.

### Screens

| Screen | Built from |
|---|---|
| Route | `apps/web/src/routes/_authed/settings/triggers.tsx` → `TriggersSection`; one `SETTINGS_GROUPS` entry in Agents ("Triggers", `/settings/triggers`) |
| Data | `apps/web/src/triggers/triggers-api.ts`, `triggers-queries.ts` (`triggersQuery`, `pastMatchesQuery`, mutations with invalidation), `history-query.ts` (`runsQuery` with `RunsQuery`) |
| List | `TableToolbar` (tabs All / Team / Just you with counts, Search, Filter, Action "New trigger") + `DataTable` with `Group` blocks Team / Just you. Columns: Trigger (name), When (`TriggerSentence` read-only), Agent (`AgentPill`), Owner (`Avatar`), Last run (relative time from `run-format.ts`), On (`Switch` size `sm`). Off rows dim; paused rows show `TriggerPausedStatus` |
| Editor | `TriggerEditor` (TanStack Form over `TriggerDraft`) is the compose card: `CARD` with `ComposeField` rows Name, When and Agent, the prompt as the compose body textarea, then Save (`brand`) and Cancel (`quiet`). "+ condition" opens the shared `FilterMenu` aligned to its start edge, below the button. Each condition pill opens the shared `Filter` value menu for its field; "+ condition" opens the field list |
| Past matches | `PastMatches` under the card: `DataTable` rows with no toolbar (sender `Avatar`, excerpt, channel pill, time), hover action "Not a match" through `DataTable` `actions` with `actionsReveal="hover"` in the time lane |
| History | `TableToolbar` (Search, Filter) + `DataTable`. Columns: Message (`Avatar` + `source.label`), Trigger (name), Agent (`AgentPill`), Result (`RunChip` / outcome link chips; opens the run on the Agents page via `useRunLinkClick`), Status (`RunStatus`), Time. Filter fields: Trigger, Agent, Status |
| In chat | The ambient pill gains one `Run` state: `RunStateMark` + `AgentMark` while running, the outcome link (`RunChip`) when done, red `WarningCircleIcon` + agent when failed. `useMessageRuns` splits runs by `triggerId`: trigger runs feed the pill, person-started runs keep `RunCard` |
| Empty | The same toolbar and table frame with one `TableMessage` line, "No triggers yet" (the Todo empty table). No templates. A search or filter that hides every row reads "No triggers match" |
| Paused | The List row unchanged except: On shows muted "Paused" (`TriggerPausedStatus`) in place of the `Switch`; Last run shows the reason, "Until midnight" or "Key revoked"; a revoked key adds Reconnect (`outline` `sm`) right-aligned in the trigger cell, in the hover-action slot. Column widths stay the List widths |

`TriggerSentence` composes `Pill` with `TypePill` (type + `PriorityBars`), `PlacePill` (`ChannelRowIcon` or the DM/email/Slack Connect glyph), `FromPill` (`Avatar` or org icon) and `AgentPill` (`AgentMark` + name). These four live in `apps/web/src/components/triggers/pills/` and are the only new pill files; each is a thin composition of existing parts.

## PR sequence

Each PR runs `bunx ultracite check`, `bun run typecheck`, `bun run knip` and `bun run test`, owns only its paths, and merges on its own. UI PRs add cloud e2e specs (`.agents/skills/cloud-e2e/SKILL.md`) and light and dark screenshots.

| PR | Ships | Depends on | Acceptance |
|---|---|---|---|
| **T1 Shared table toolbar** | `packages/ui/src/components/table-toolbar/**`; Todo moved onto it; `TasksSearch`, `ViewTabs`, `view-tab-button.tsx`, the Todo filter menus and `chat/home/filter-menu.tsx` deleted or moved; the filter-model move (pulled forward from T2): `packages/schema/src/filters/{filter,matches-filter}.ts`, `TaskFilter` deleted | — | Todo e2e unchanged; before/after screenshots of Todo and the chat home pixel-identical in light and dark; `knip` shows no leftovers |
| **T2 Model and matcher** (built) | `packages/schema/src/ambient/triggers/**`, the new `packages/ambient` package (`domain/triggers/match.ts`, `repositories/{trigger-store,sealed-rows}.ts`, `services/triggers.ts`), migration 0101 (`triggers`, `agent_runs.trigger_id`), `apps/server/src/routes/ambient/triggers.ts` | — | Table tests for `matchTrigger` and `prefilter` per field and operator; Guardrails 2, 7, 8; CRUD integration tests |
| **T2b Label hook** (built) | The *about* topics in PR 3's one `jev.decide` call (`AmbientLabels.candidates`, every topic the candidate rules ask), `matchLabel` run in `AmbientLabels.record` right after the label is written, `trigger_matches` rows, `TriggerMatches.onMatch` for chat matches, `ambient_feedback.trigger_id` | `ambient-backend.md` PR 3 | Fallback labels match nothing; no second model call |
| **T3 Dispatch** (built) | `TriggerMatchesLive`, `RunControl.startForTrigger` + `RunStore.createWithin` (setting the existing `agent_runs.trigger_id`), `message-quote.ts` in `@avazal/schema/agents/runs` (the web copy in `apps/web/src/agents` switches to it with T5 and is deleted), `RunView.triggerId`, `RunsQuery.origin/triggerId`, the `HARNESSES`/`RUN_STATES` dedup, `messages.draft`, `TriggerStore.pause`/`markNotified`, `run-watcher.ts` pause | T2, T2b; `ambient-backend.md` PR 2 (`RunGate`) and PR 7 (`notices.send`) | Guardrails 1, 3 to 6, 9 to 11 as integration tests; a fake-harness trigger run end to end from a Slack webhook fixture |
| **T4 Settings → Triggers** (built; past matches moved to T5) | Route, list, editor, empty table, `apps/web/src/{triggers,components/triggers}/**` | T1, T2 | e2e: empty table, create, edit pills, save, toggle, delete; member sees Team read-only; screenshots against boards 1, 2, 5 |
| **T5 History, in chat, paused** (built) | Past matches (`POST /v1/triggers/matches`, `PastMatches` table, "Not a match"), History tab, the pill's `Run` state, `useMessageRuns` split, paused status and Reconnect | T3, T4; `ambient-backend.md` PR 8 (the pill) | e2e: a fake run shows running → done with its result link → failed in the pill; History filters; a revoked key shows "Paused" with "Key revoked" and Reconnect clears it; screenshots against boards 3, 4, 6 |

Codex appears in the agent picker once `ambient-backend.md` PRs 1 and 4 add the OpenAI connection and hosted loop.

## Evals and observability

- **Match precision.** For each trigger, precision on past matches = 1 − not-a-match ÷ shown. The `ambient.md` labelled set gets 50 trigger cases (type/priority, where, from, *about*), with hard negatives for *about*. *About* ships when it reaches ≥ 90% precision on that set.
- **Run outcomes.** From existing run data, no new store: state (done, needs input, failed), `Reported.status` and outcomes, PRs opened, time to done, and cost, grouped by `trigger_id`. Shown on the `ambient.md` dev page.
- **Spans and logs.** `TriggerDispatch.fire` and each refusal reason are spans and logs annotated with trigger, run and org ids only. A daily count of pauses by reason and of runs per trigger.

## Open questions

| Question | Default |
|---|---|
| Do Avazal-effect rules without an agent (create a task, remind) still ship? | No. Triggers are the one rule; an agent run can call `tasks.create`. Revisit if run cost or latency for simple filing becomes a problem |
| Paper shows "High"; the taxonomy says urgent / attention / normal / quiet | Pills use the taxonomy words; the board is updated to match |
| Agent name "Claude" (`HARNESS_INFO`) vs "Claude Code" (design) | Rename in `catalog.ts`, the one place names live |
| Capy is a connected agent but not in the design | The picker shows every connected `KEY_HARNESSES` entry, so Capy appears when connected |
| Two triggers match one thread | Each runs once; the pill shows the latest run |
| Whose midnight? | The owner's `timeZone`, falling back to UTC |
| Team trigger owner leaves the org | The trigger turns off and admins see it with no owner until one takes it over |
| Vendor agents that can't be forced to open draft PRs | Allowed, with the existing own-tools label; the packet asks for drafts |
