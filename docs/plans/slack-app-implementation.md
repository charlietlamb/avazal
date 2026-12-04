# Slack app implementation

Build plan for the Slack-first assistant, end to end. The why is in `docs/strategy/avazal-plan.html`. Shared pages have their own spec, `docs/plans/shared-pages.md`; S9 here is how it gets built. Triggers v2 (message rules and schedules) is specified in [`triggers-v2.md`](triggers-v2.md) and replaces the old S7, which is retired. This doc is written for cloud agents and works without any other context.

Status: final, 2026-11-28. Revised after the architecture audit and a third and fourth review, all 2026-11-28. Checked against `main` at `b6a90775c`; every path below was opened there, and anything that doesn't exist yet is marked "new". The owner's decisions are folded in, and the corrections to earlier drafts are listed at the end.

## What we're building

Avazal sits inside Slack and follows customer asks through to a reply, without anyone opening a new tool:

1. **Owed.** Avazal knows which asks each member still owes a reply to. It shows them in App Home and the web app, and in a DM only if the member asks for one.
2. **Verbs.** A member reacts (👀 claim, 🤖 run an agent, 🔔 watch, ✅ done) or uses the message shortcut. Nothing appears on the message unless the member turned that signal on.
3. **Tracking.** A claimed ask is tracked in `chat_tracking` (from [`chat-requests.md`](chat-requests.md)): claimed → shipped → told, with agent runs, PRs and Linear issues attached.
4. **Tell.** When the fix ships, the owner gets a drafted reply in a DM. One click posts it in the original thread as them.
5. **Ask for it.** A member describes a rule in plain words ("every weekday at 9, DM me what I missed", "when someone reports a bug, have Capy fix it and DM me the PR") and it becomes a trigger they can see and edit. See [`triggers-v2.md`](triggers-v2.md).
6. **Pull.** Shared pages, request access and the desktop invite after five told asks bring the next people in.

The AI is two models, both already running: the ambient classifier, which labels every live message once, and a short reply draft. Everything else is deterministic, so it can be tested with fixtures and `TestClock`.

## Setup for cloud agents

- **Start:** `bash scripts/cloud/setup.sh && bash scripts/cloud/session.sh`.
- **Read first:**
  - `AGENTS.md`, `CLAUDE.md` and `.agents/skills/cloud-e2e/SKILL.md`.
  - Backend: [Effect](../../.agents/skills/effect/SKILL.md) and [Effect composition](../../.agents/skills/effect-composition/SKILL.md).
  - Repo: `code-standards` and `no-comments`.
  - Web UI: `charlie`, `design-system` and `no-layout-shift`.
- **Slack:**
  - Test against the dev workspace (`avazal.slack.com`, team `T0CB9435L4X`, channel `C0CBZASTGE8`) or the fake in `packages/fakes/src/slack`. Never use a real customer workspace.
  - Every live script calls `assertSandboxTeam` (`packages/slack/scripts/sandbox-team.ts`).
  - Live scripts follow `packages/slack/scripts/smoke.ts`: `SandboxWire` plus `botCaller`, run through `infisical run --env=dev --path=/slack`.
- **Branches:** one branch per step, from `main`. The merge policy is in Decisions.

## Rules for every step

- **Effect:**
  - Write the `Schema` first, in `packages/schema`. Derive types from it and never hand-write a type a schema already has. Ids get `.annotations({ identifier })`.
  - Services are `Context.Tag("@avazal/<pkg>/<Name>")<Self, NameShape>` with `Layer.effect(Tag, Effect.gen(...))` and `Tag.of({...})`.
  - Every new error is a `Schema.TaggedError` (with `HttpApiSchema.annotations` when it crosses HTTP), or reuses `Rejected`, `OutcomeUnknown` (`packages/chat/src/domain/errors.ts`), `RateLimited`, `AuthRevoked`, `Transient` (`packages/schema/src/providers/errors.ts`) or `FeatureOff`. `Rejected` and `RateLimited` mean the chat and provider ones, never mail's or the API's.
  - Every exported method has one span: `Effect.fn("Name.method")` or `.pipe(Effect.withSpan("Name.method"))`. Add `Effect.annotateLogs` with ids (`organizationId`, `userId`, `runId`, `trackingKey`), never tokens or message text.
  - Business logic goes in `Effect.gen`. Retries, timeouts, catches and provisioning go in `.pipe`. Use `Effect.timeoutTo` where the error channel is fixed, never `Effect.timeout`.
  - Use `Clock` for time, `Config` for env and `Schedule` for retries.
  - Dispatch on tagged unions with an exhaustive `Match.valueTags`.
  - Channel membership is a service check that fails `HttpApiError.Forbidden`. Pure shape rules are schema filters.
- **Ports:**
  - The one hook into chat ingest is `IngestAnnouncements` (S0), shaped like `MessageArrivals`: `Effect<void>` with no error channel. It catches and logs its own failures.
  - It never does slow work inline. Ingest runs in the webhook's 2-second live apply, so the port enqueues a job and returns.
- **Handlers stay thin:** decode, authorise, call one service method.
- **Reuse first.** Each step names what it reuses. A new table, Tag or helper needs one line of justification in the PR.
- **Nothing Avazal adds to a message or thread is on by default.**
  - Every public signal comes from the member's own `reactionSignals`.
  - Nothing is pushed on a schedule unless the member asked for that schedule.
  - No DMs or prompts go to people who aren't Avazal members.
  - Avazal never posts as a person without that person clicking Send, or a rule that says to post.
  - Avazal never reacts as someone who didn't act.
- **Hygiene:** no `//` comments, no `any`, no casts, no attribution in commits or PRs.
- **Done:** `bun run fix`, `check`, `typecheck`, `knip` and `test` pass, plus `test:integration` when the DB changes. Every UI change has light and dark screenshots in the PR. Report anything you couldn't run.

## Decisions

The owner decided the first four, and the three trigger rows, on 2026-11-28. The rest are defaults that hold until the owner says otherwise.

| Decision | Default |
|---|---|
| Merge policy | Each step merges to `main` once its checks pass and review is clean |
| Owed on day one | New messages only. There is no backfill. Owed starts empty and fills as new asks arrive, and Home says so in one quiet line. |
| Who can install the bot | Anyone Slack lets install apps in their workspace. S1 removes the admin-or-owner check in `identifyBot` (`packages/slack/src/auth/oauth-bot.ts`). Slack's own app-approval rules still apply. |
| When the customer is told | The draft arrives when the PR merges or the Linear issue closes, worded as "fixed, rolling out". Nothing tells us when a deploy happens. |
| Avazal's own agent | Runs on Avazal credits, metered through Autumn. A member's own key or subscription is an option. |
| Agent replies | Drafts, unless the rule says to post immediately. Posting is limited to the rule's thread or channel. |
| Page name | Settings → Triggers, covering both message rules and schedules |
| Autumn features | `assistant` and `triggers` gate everything new, and `triggers` also gates the Triggers already on `main`. The owner creates both in Autumn once, before S0 merges. `grant-access` then accepts `--feature=assistant,triggers`. |
| Where notification settings live | The existing per-kind matrix (`NoticeSettings`) gets one new kind, `urgent`, and a `slackDm` column. There is no `assistantNotifications` field. |
| Snooze and done | Owed means a live verdict whose `owed` is set (`direct`, `thread` or `customer`), with no later reply by the viewer or the team, not done and not snoozed. Snooze is `reminders_set` (`AmbientEffects.remind`), a Later item with `remindAt` (`chat_later`). Done is `chat_activity_done`. There is no `owed_marks` table. |
| Customer asks | An ask in a Slack Connect channel from an external or guest author is owed to the whole team until anyone on the team replies or claims it. |
| Default agent for 🤖 | `defaultAgent` in `ChatPreferences`, written when the member picks an agent. If it's unset, Avazal DMs a picker. |
| Designs (D0) | Drawn from this swarm through the Paper connection, the same way the Triggers boards were. It no longer needs to run locally. |

## Architecture

### Where code lives

| Concern | Package | Why |
|---|---|---|
| Wire schemas | `packages/schema/src/assistant/*` (Owed item and mark, tracking stage view, `ReactionSignals`, `HomeModel`, `AssistantIntent`) and `packages/schema/src/slack/*` (blocks, interactions, `BotTarget`, `DmRef`, `ViewId`, `EmojiName`, `LinksShared`, `Unfurls`, `SlackTriggerId`) | Both new. Shared by server and web. Pure fact bundles stay readonly interfaces like `ViewerFacts`. |
| Owed and the domain rules | `packages/ambient/src/{domain,services,repositories}/assistant/*` | Next to `ambient_labels`, `ambientFeedback` and the priority rules they read |
| Tracking | Table and repository in `packages/chat`; pure rules in `packages/ambient/src/domain/assistant/tracking.ts` | Per `chat-requests.md` |
| Ingest hook | `packages/chat/src/ports/ingest-announcements.ts` (new) | Same pattern as `MessageArrivals` |
| Slack bot surfaces | Port in `packages/chat/src/ports/slack-surfaces.ts`, implementation in `packages/slack/src/provider/writes/slack-surfaces.ts` | Domain packages stay provider-free |
| Block Kit render functions | `packages/slack/src/render/*`, fixtures in `packages/slack/fixtures/blocks/` | Both new. Ambient and schema hold only models. |
| Interactions | `apps/server/src/assistant/*`, routes in `apps/server/src/routes/webhooks/slack.ts` | The server owns HTTP and wiring |
| Jobs | One `AmbientJob` union in `packages/ambient/src/domain/jobs.ts` (new) | Shared with triggers; see S0 |
| Reply and describe models | `packages/ai/src/services/{tracking,triggers}/` | `ai` depends on `ambient`; see S6 |
| Web | `apps/web/src/components/assistant/*`, plus settings sections | Charlie skill and the design system |

### Data model

| Table | Step | Columns | Why it's new |
|---|---|---|---|
| `chat_tracking` | S5 | The table in `chat-requests.md` (`conversation_id`, `message_id` as the key, `state`, `owner_member_id`, `requester_member_id`, `source`, `nudge_at`, `opened_at`, `closed_at`), plus nullable `run_id`, `work_item_id`, `linear_issue_id`, `pull_request_url`, `pull_request_number`, `repo`, `shipped_at`, `told_at`, `told_message_id`. `sameTenant` FKs like `chat_later`. | Nothing records a claim today. Run origin facts (conversation, thread root, message, requester) stay on `agent_runs.source` and are not copied. |
| `chat_accounts` (one column) | S4 | `home_opened_at`, next to `import_seen_at` | Who has opened Home, so refreshes reach only those Homes. `chat_accounts` already holds organization, user, workspace and member id, so there is no members table. |
| `chat_drafts.source` | S6 | `SavedSource` gains `"assistant"`, and `chat_drafts_source_check` changes with it | Reply drafts reuse `chat_drafts`; see S6 |
| `access_requests` | S8 | `id`, `organization_id`, `user_id`, `email`, `referrer_user_id`, `source_object_id`, `status`, `created_at`, `reviewed_at`; unique on `(organization_id, user_id)` | Nothing records a request today. Access lives only in Autumn. |

Shared pages add no tables of their own: links and views are `access_grants` and `access_events` rows (S9).

**Migrations to call out in their PRs:**
- `ambient_feedback_kind_check` (`packages/db/src/schema/ambient/ambient.ts:137`) gains `not_mine` and `not_ask` (J1, `triggers-v2.md`).
- `chat_drafts_source_check` gains `assistant` (S6).
- New tables use `sameTenant`, and anything sensitive is sealed.

**Indexes.** The Owed query reuses `ambient_labels_created_idx (organization_id, created_at desc)`. A partial index is added only if the S3 `EXPLAIN` against a seeded large fixture (100,000 labels, 50 conversations) shows it's needed. Preferences need no migration: `ChatPreferences` is one sealed JSON cell, and new fields use `Schema.optionalWith(..., { default })`.

### Who is acting

Three kinds of caller reach a catalog operation. `main` already tells them apart on the `Member` that `delegate` hands to the handler as `DelegatedMember` (`Member.agent`, `packages/schema/src/principal.ts`), so there is no new type.

| Caller | `Member` | Enters through |
|---|---|---|
| Person: the web app or a Slack click | no `agent` | the dashboard handler, or `delegate` from the `RunAssistantCall` job, which provides a `Member` without `agent` |
| API key or OAuth client, including every MCP client | `agent`, no `run` | `AgentAuthentication` (`apps/server/src/public/agent-authentication.ts`), then `delegate` |
| Agent run | `agent.run` set | the same middleware with the `x-avazal-run` header, or the hosted loop's `RunGate.call` |

The agent rules apply to the last two rows and never to a person:
- **`askFirst` operations (S2) need an approved ask.** A run gets it through `RunGate.authorize` (`asks.unlocks`). A key with no run has nowhere to ask, so `AgentAuthentication` refuses it with `ToolNotGranted` ("ask the member to do this in Avazal"). Today the middleware calls `RunGate.authorize` only when the run header is present.
- **A trigger an agent creates or edits is saved off** (`triggers-v2.md`). `Triggers.create` and `update` read `member.agent`, so one rule covers the web endpoints, the public API and MCP.

### One delivery path

Everything Avazal sends a person goes through `AmbientEffect.Notify`, which already has idempotent receipts, a per-person budget and Undo. There is no second ledger.

- **Subject.** `Notify` today carries `conversationId` and `messageId` (`packages/schema/src/ambient/effects.ts:52`). It gets a `subject: ObjectRef` instead: `ChatRef` for a message, `Avazal{ id: arun_… }` for a run (a scheduled run's id is derived from its slot, so a trigger slot needs no ref of its own), `ChatMember` for the welcome and for the trigger owner's pause notice. Receipts already stored decode through a `Schema.transform` to a `ChatRef` subject, so there's no data migration. The "is the person in the conversation" check applies to message subjects only.
- **Templates.** `NoticeTemplate` is `needs_you`, `fyi`, `done` today. It gains `urgent`, `draft_ready`, `agent_report`, `welcome` and `trigger_paused`. `agent_report` is the run notice: its effect carries an `outcome` of `asks`, `finished` or `failed`. `trigger_paused` is the trigger owner's pause notice: its effect carries the existing `triggerId` and the `PauseReason`, and its subject is the owner's `ChatMember`, as the welcome's is.
- **Idempotency.** The step key is unique per organization (`ambient_receipts_step_unique` is on `organization_id, step_key`, `packages/db/src/schema/ambient/ambient.ts:191`, so no schema change). Keys:
  - `run:<runId>:<outcome>:<seq>`, the requester's run notice (below), where `seq` is the sequence number of the event that moved the run into that outcome, so a run that asks twice sends two and a run that goes from `review` to `done` sends one;
  - `trigger:<triggerId>:paused:<since>`, the owner's pause notice, where `since` is the pause's `notified_at` (the key the web derivation used);
  - `run:<runId>:Channel:<conversationId>`, a trigger's `Channel` draft notice;
  - `welcome:<userId>`;
  - `draft:<trackingKey>:<shipmentKey>`, where the tracking key is `conversationId:messageId` and the shipment key is `<repo>#<number>` or `linear:<issueId>`, so a second shipment on the same ask gets its own draft;
  - `urgent:<conversationId>:<messageId>:<userId>`.
- **Delivery.** `AmbientEffects.once` returns the stored receipt whether this call inserted it or found it (`packages/ambient/src/services/ambient-effects.ts:120-140`, `receipt-store.ts:133-159`), so a receipt alone can't tell a first send from a repeat, and a crash after the insert would never send. Notify stops at the insert and hands delivery to a job:
  1. Insert the receipt, or find it.
  2. Enqueue `DeliverNotice { receiptId }` with the receipt id as its deduplication id. SQS FIFO remembers that id for only five minutes, so a repeat Notify after that enqueues again. That is safe because of the next two steps, not because of the dedup.
  3. The job runs in the group `notice:<receiptId>`, one at a time per receipt. It routes by the recipient's `NoticeSettings` for the template's kind. **In-app is a no-op here:** the receipt already is the in-app notice. `SentNotices` (`packages/ambient/src/services/sent-notices.ts`) reads receipts into the notice stream, and Notify already wakes that stream (`ReminderChanges`, `ambient-effects.ts:330`), which S4 keeps. `SentNotices` maps template to `NoticeReason` and kind in one table (`urgent` → `urgent`; the rest → `agent`) instead of the hard-coded `agent` route in `notice-steps.ts` (S4). Only a Slack DM does work, through `SlackSurfaces.postBlocks`.
  4. It then fills `{ dmChannel, dmTs }` in the receipt's effect, only if they're still empty, and the job posts nothing when they're already filled. That check plus the per-receipt group is what stops a double post; Send and Edit also use the ids to update the DM in place. A crash between the post and the fill can repeat one DM, which is accepted.

  `welcome` skips `NoticeSettings`: the installer opened Home in Slack, and it's sent once.
- **One run notice, from the server.** Today the web client derives "needs you", "finished" and "failed" notices from the run list (`apps/web/src/agents/run-notices.ts`, `use-run-notices.ts`, mounted in `apps/web/src/routes/_authed.tsx`; per-kind settings from #718). A trigger run starts as its owner (`startForTrigger`, `packages/agents/src/services/run-control.ts:209`), so a server notice for it would fire a second one. So the server becomes the only source and S4 deletes the client derivation.
  - **Trigger.** `RunSettled` (below) fires from `RunStore.append` when a run's state changes into `needs_input`, `review`, `done` or `failed`. Every state change goes through `append`, so it also covers runs the watcher never follows. `RunSettled` fires only when the outcome changes, not the state: a run that moves from `review` to `done` is still one `finished` and sends nothing the second time, as `outcomeOf` in `run-notices.ts` does today. Once the task queue lands, it also skips runs with a `taskId`: `agent_runs.task_id` is new in `task-queue.md` (its `agent_runs` row), not on `main`, and the skip is added by TQ-4 with `TaskNotices`, their one source. Until then no run has one.
  - **One notice per outcome.** The first observer is the requester notice: `Notify` with `agent_report`, step key `run:<runId>:<outcome>:<seq>`, delivered by the owner's `agent` settings.
  - **Trigger pauses.** A trigger that pauses sends its owner one notice the same way. The `pause` helper in `packages/ambient/src/services/dispatch/trigger-dispatch.ts` (which `triggers-v2.md` A1 moves under `TriggerDispatch`) calls `Notify` with `trigger_paused` when `TriggerStore.pause` returns `true` (it returns `true` once per pause). The helper only has the organization id today (`trigger-dispatch.ts:41-52`), so it builds the sending member from `trigger.ownerId` and the owner's `chat_accounts` row, and logs and skips the notice when the owner has no chat account. Then `SentNotices` builds the title (`<name> paused`), body (`PAUSE_LABEL[reason]`) and link (`/settings/triggers?trigger=<id>`) from the receipt, with the same wording as `pauseNotices` today. That makes it a Slack DM under the `agent` setting too. S4 deletes the web derivation (below), so a pause has one path.
  - **Wording kept.** `HEADLINE`, `FALLBACK` and `detailOf` (latest question, report, pull request line or text, first line, 140 characters) move unchanged into a pure `runNoticeText(run, transcript)` in `packages/ambient/src/domain/assistant/run-notice.ts` (new), and `SentNotices` builds title and body from it when it reads a run receipt. Its cases move from `run-notices.test.ts`. The text is built on read and never stored in the plaintext receipt. `between` collects the run receipts in its window and loads their transcripts in one query: `RunStore.events` takes one run id today (`run-store.ts:372`), so it gains a batch form over the window's run ids (`inArray`), folded per run with `fold` (`packages/schema/src/agents/runs/fold.ts`). The same pass loads the names of the triggers in `trigger_paused` receipts.
  - **Trigger runs** add routes on top of it (`triggers-v2.md`) and never send a second notice for the same outcome. A run with a `triggerId` whose `finished` report is empty sends no notice; asks and failures always do.
- **Recipient and sender.** The recipient is the person the notice is for (the receipt's `recipientId`): the run's requester or the trigger owner, the member who opened Home, the viewer an urgent message is for. System notices are sent by the Avazal bot, never as a member; the in-app copy has no sender.
- **Budget.** The per-person limit (`AMBIENT_NOTICES_PER_PERSON`, 10 over 24 hours, `ambient-effects.ts:82`) guards against unsolicited notices, so the check at `ambient-effects.ts:308` runs only for the templates a message or another agent can send: `needs_you`, `fyi`, `done` and `urgent`. `agent_report`, `draft_ready`, `welcome` and `trigger_paused` are exempt, because each answers something the recipient started (their own run, their claimed ask, their install, their rule) and is deduplicated by its step key. Run notices are unlimited today, so a heavy agent user never loses "needs you" or "failed". `ReceiptStore.noticesSince` (`receipt-store.ts:209`) counts only the budgeted templates, so exempt notices don't use up the allowance either. There's no separate daily cap. `BudgetExceeded` fails before the receipt is inserted, so nothing is stored; the producer logs it, counts it in a `notice_budget_exceeded` metric and does not retry.

### Flow

```
Slack events ─▶ ChatIngest.process ─▶ IngestAnnouncements ─┬─ Arrived ─▶ ClassifyChat ─▶ ambient_labels ─▶ LabelArrivals ─▶ AmbientChanged / RefreshHome / Notify(urgent)
                                                           ├─ Reacted ─▶ RunReaction job ─▶ catalog op or RunControl.start
                                                           └─ AppEvent (home opened, links shared) ─▶ RefreshHome / Unfurl
Slack interactivity ─▶ SlackInteractions ─┬─ inline (≤2s): views.open, view errors
                                          └─ RunAssistantCall job ─▶ delegate(AskAction) ─▶ catalog op
PR merged, Linear issue completed ─▶ Shipments ─▶ chat_tracking.shipped ─▶ reply draft ─▶ chat_drafts + Notify(draft_ready)
run changes outcome (asks, finishes, fails) ─▶ RunSettled from RunStore.append ─▶ tracking update, requester Notify, then the route observer
trigger pauses ─▶ TriggerDispatch ─▶ Notify(trigger_paused)
Notify ─▶ receipt ─▶ DeliverNotice {receiptId} ─▶ SentNotices (in-app) or SlackSurfaces.postBlocks (DM)
TriggerTick (each minute) ─▶ due schedules ─▶ FireTrigger ─▶ run ─▶ RunSettled   (triggers-v2.md)
```

## D0 · Designs

Paper boards come first, then the spec, then code, as `AGENTS.md` says. Backend steps don't wait. The UI parts of S4, S5, S6, S8 and S9 each wait for their board, and S4's Notifications matrix change waits for the N4 board and its spec update.

| Board | Contents |
|---|---|
| App Home | Owed (`data_table`, "Yours" and "Customers waiting"), setup progress (n of 5), asks in flight, the settings section |
| DMs | Welcome (installer only), urgent ask, the agent run notice for each outcome (needs you, finished, failed; a pending ask renders as the Approve card), draft ready (Send / Edit), the "Turn on" card for a trigger an agent created, the trigger paused notice, and the describe reply (rule as a sentence + Save / Edit) |
| Shortcut modal | Claim, start agent (pick agent), watch for ship, link to issue |
| Settings → Slack | Reactions table (emoji picker, You / Avazal, shared-channels switch), trigger emoji |
| Settings → Notifications | The #718 matrix, board N4 in Paper "Charlie 2" (page "Settings · Notifications · sources and Slack overlap"), gains the `urgent` row and a "Slack DM" column ("—" where it doesn't apply). The board changes first, then the N4 section of `docs/design/preferences-spec.md` (and `docs/plans/notification-settings.md` where it lists rows and columns), then S4's code. |
| Request access | One email field (filled from sign-in when known) and a Request access button, then the sent and not-yet states. No questions. Approval just opens the app. |
| Shared pages | List page, item page, the sign-in card and every state in `shared-pages.md` |

- **Block Kit specs** go in `docs/design/slack-app-spec.md` (new).
- **Fixtures.** Each Block Kit layout becomes a fixture in `packages/slack/fixtures/blocks/`. The fixture is what the render functions in `packages/slack/src/render/*` are tested against, and the S1 live script publishes it to the dev workspace.
  - Slack has no public `blocks.validate` method. Validation is the Block Kit schema plus that live publish.
- **Block support.** `data_table` and `table` work in messages and Home tabs but not in modals. `action_cell` holds only a button, so row actions beyond one button go in an overflow menu in a section.
- **Done when:** each board reads "Design ✓ · build" on the "00 · Avazal run · index" board, the N4 board and `preferences-spec.md` match, and the other specs are written.

## S0 · Foundations

Small and mechanical. Everything else builds on it, including `triggers-v2.md`.

- **Feature flags.**
  - Add `"assistant"` and `"triggers"` to `WorkspaceFeature` (`packages/schema/src/workspace-features.ts`). `WorkspaceFeatures` becomes `Schema.Record({ key: WorkspaceFeature, value: Schema.Boolean })`, and `WorkspaceFeatures.current` (`apps/server/src/workspace-features/workspace-features.ts`) builds its record from `WorkspaceFeature.literals` instead of listing `gmail` and `calendar`. A new feature is then a one-literal change.
  - One `FeatureAccess` middleware factory, keyed by feature, replaces `GmailAccess` and `CalendarAccess`; the mail and calendar APIs switch to it. `featureAccess` in `apps/server/src/routes/authentication.ts` already builds the layer and becomes the one live implementation, run over `WorkspaceFeature.literals`.
  - **Interplay.** Every Owed operation and producer needs `assistant`. An org with `triggers` but not `assistant` gets triggers without the Owed tools. Neither flag gates classification: `ClassifyChat` runs and bills as `classifications` as today, and the ambient pill is unchanged. The org-wide AI kill switch is a new config key checked where `MessageArrivals` enqueues, not a `NoticeKind`.
  - Ambient code and jobs gate through `Billing.entitled(org, feature)` (`packages/billing/src/ports/billing.ts`, cached), once at the start of each handler, not through the server's `WorkspaceFeatures`. `packages/ambient` gains the `@avazal/billing` dependency (the `./ports/billing` export already exists).
  - `triggers-v2.md` A0 applies the `triggers` flag to the API, engine and web with this same factory.
- **Jobs.** One `AmbientJob` union in `packages/ambient/src/domain/jobs.ts` (new), schema only, holds the assistant jobs (`RefreshHome`, `RunAssistantCall`, `RunReaction`, `DeliverNotice`) and the trigger jobs (`FireTrigger`, `TriggerTick`).
  - One `ambientGroupOf` rule: `assistant:<userId>` for `RunAssistantCall` and `RunReaction`, `home:<userId>` for `RefreshHome`, `notice:<receiptId>` for `DeliverNotice`, the trigger id for a fire, and the tick's own group.
  - `RefreshHome` has its own group because a deferred job holds its group (`packages/jobs/src/job-queue.ts:237-252`) and a debounced refresh waits up to 10 seconds, which would stall that member's button clicks in `assistant:<userId>`.
  - `apps/server/src/worker/worker-live.ts` gets an `isAmbientJob` branch that delegates to one handler service, `AmbientJob` joins `WorkerJob`, and the `Exclude` list in `groupOfJob` gains it. There's no second union in `WorkerJob`.
  - Enqueuers live in services built with `makeEnqueuer` (`packages/jobs/src/enqueuer.ts`), as `CalendarJobs` does. `packages/ambient` gains the `@avazal/jobs` dependency.
- **`IngestAnnouncements`.** One port in `packages/chat/src/ports/ingest-announcements.ts` (new) takes `Arrived | Reacted | AppEvent` (S1 adds `AppEvent`, S5 adds `Reacted`). It replaces the hand-rolled `announceAppReplies` and `announceArrivals` in `packages/chat-sync/src/services/ingest/ingest.ts`.
  - Today `AppReplies` is looked up per call (`ingest.ts:76`) and provided only inside the `ChatIngest` job handler (`worker-live.ts`), so `seen` fires only on the queued path.
  - The new port is resolved at layer build, like `MessageArrivals` (`ingest.ts:70`), and provided on both the live and queued paths from `apps/server/src/layers/chat-engine.ts`. The fix applies once, to every announcement. `Arrived` still reaches `MessageArrivals` and `AppReplies.seen`.
- **One source for bot scopes:**
  - `CONNECT_BOT_SCOPES` (`packages/slack/src/auth/scopes.ts`) and the manifests in `infra/slack/` already disagree: `chat:write.public` is missing from the manifests, and the manifests have `channels:*` that the code doesn't request.
  - Add `BOT_EVENTS` next to `CONNECT_BOT_SCOPES` (there's no events constant today). Add a unit test that parses both manifests and asserts their bot scopes and bot events equal the two constants. Then fix the drift.
  - The fake's `grantBotToken` defaults to the same constant.
- **Run-to-key binding.** Bind each run to its key at mint, before any run receives an Avazal key. This is the open item from Triggers. S5 starts runs from reactions, so it waits for this.
- **Done when:**
  - The scope test passes with the manifests fixed.
  - A unit test shows `assistant` gating an endpoint (403 `FeatureOff`), and a test shows the factory serving `gmail` unchanged.
  - An integration test shows `AppReplies.seen` firing on the inline path.

## S1 · Bot surfaces

The only bot path today is persona posting through `WriteContext` (`packages/chat-sync/src/services/writes/write-context.ts`). Reusing `Writer.run` without a persona silently uses the member's user token. So bot surfaces get their own entry point, built on the same credentials.

- **Reuses:**
  - `ChatBotGrants` (`packages/chat/src/repositories/accounts/chat-bot-grants.ts`), one grant per chat workspace.
  - `makeBotCredentials` (`packages/chat-sync/src/services/connections/bot-token.ts`). Its `Rejected { recovery: installSlackConnect }` is the "not installed" error, with no new error type.
  - `makeSession` and `SlackWire`, so the bot gets per-team rate budgets and the existing error mapping for free.
  - `openDm` on `ChatSession` (`packages/chat/src/ports/chat-provider.ts:176`), for the DM channel.
- **New schemas:** `packages/schema/src/slack/blocks.ts`.
  - The blocks we use, discriminated on `type`: `header`, `section`, `context`, `actions`, `divider`, `rich_text` (reusing `SlackRichTextBlock`), `data_table`, `input`.
  - The elements: `button`, `overflow`, `static_select`, `plain_text_input`, `action_cell`.
  - `HomeView`, `ModalView` and `BotMessage { text, blocks }`.
  - Length limits are schema filters, so a bad view fails in tests rather than in Slack: header 150, section text 3,000, `value` 2,000, `private_metadata` 3,000, `block_id` 255.
  - Option values (overflow, select, radio) are capped at 150 characters, so a menu's option `value` carries only the short intent, such as `{"_tag":"Call","action":{"tool":"owed_mark","input":{"mark":"done"}}}`. The ask ref lives in the enclosing block's `block_id` as `ask:<conversationId>:<messageId>`, parsed by `AskBlockRef` (`packages/schema/src/assistant/intent.ts`). `withAskRef` merges the parsed ref into the action's input only when the input has neither `conversationId` nor `messageId`; an input with exactly one of them is rejected as `partial_ref`, and a `block_id` that isn't an ask ref is rejected as `bad_block_id`. Buttons may still carry the full ref in their 2,000-character `value`.
- **New port:** `packages/chat/src/ports/slack-surfaces.ts`. It holds only what `ChatSession` can't do. `ChatSession.send` takes `RichText`, and the Slack mapper turns it into one `rich_text` block (`packages/slack/src/mapping/messages/post-params.ts`), so it can't carry buttons: `postBlocks` and `updateBlocks` are needed. Reacting as the bot is not on this port: `ChatWrites.react` with the Avazal agent session already goes through bot credentials (`write-context.ts:113`).

  ```ts
  export class SlackSurfaces extends Context.Tag("@avazal/chat/SlackSurfaces")<
    SlackSurfaces,
    {
      readonly publishHome: (to: BotTarget, view: HomeView) => Effect.Effect<void, SurfaceError>
      readonly openModal: (workspaceId: ChatWorkspaceId, triggerId: SlackTriggerId, view: ModalView) => Effect.Effect<ViewId, SurfaceError>
      readonly updateModal: (workspaceId: ChatWorkspaceId, viewId: ViewId, view: ModalView) => Effect.Effect<void, SurfaceError>
      readonly postBlocks: (to: BotTarget, message: BotMessage) => Effect.Effect<DmRef, SurfaceError>
      readonly updateBlocks: (ref: DmRef, message: BotMessage) => Effect.Effect<void, SurfaceError>
      readonly unfurl: (workspaceId: ChatWorkspaceId, shared: LinksShared, unfurls: Unfurls) => Effect.Effect<void, SurfaceError>
    }
  >() {}
  export type SurfaceError = ChatWriteError
  ```

  `postBlocks` opens the DM through `ChatSession.openDm`, then posts. `ChatWriteError` (`packages/chat/src/domain/errors.ts`) is the existing chat write-error union, so `Rejected`, `RateLimited` and the rest are the chat ones. `BotTarget`, `DmRef`, `ViewId` and `SlackTriggerId` are schemas in `packages/schema/src/slack/*`; `SlackTriggerId` is named so it can't be confused with `TriggerId`, which names ambient triggers.
- **Install rule:** remove the `is_admin || is_owner` check in `identifyBot` (`packages/slack/src/auth/oauth-bot.ts:51`) and its test. Slack refuses the install itself when a workspace requires app approval.
- **Slack implementation:**
  - Add `views.publish`, `views.open`, `views.update` and `chat.unfurl` to `SLACK_METHODS` (`packages/slack/src/transport/tiers.ts`), each with `retry: "never"`. Reuse the existing `chat.postMessage`, `chat.update` and `reactions.add` entries.
  - Add response schemas to `packages/slack/src/schemas/responses.ts`.
  - Add `REASONS` entries for `invalid_trigger_id`, `expired_trigger_id`, `not_in_channel`, `cannot_dm_bot` and `views_publish_rate_limited`.
- **Inbound app events:**
  - `SlackDelivery` currently drops `app_home_opened` and `link_shared`.
  - Map them to an `AppEvent` union (`HomeOpened`, `LinksShared`), not to `ChatChange`, because they don't change chat state.
  - Ingest announces them through `IngestAnnouncements`.
  - `authorizedMembers` drops bot authorizations, so these events are routed by team id.
- **Socket mode:** `packages/slack/src/transport/socket-mode.ts` acks `interactive` envelopes and drops them. Forward them to `SlackInteractions.receive` (S2) and ack with its reply, so dev sees clicks.
- **Manifests**, prod and dev, generated from the constants:
  - Bot events: `app_home_opened` and `link_shared`.
  - Bot scopes added: `im:write`, `reactions:write`, `links:read`, `links:write` and `commands`.
  - App Home tab on, messages tab on.
  - One message shortcut, `avazal_actions`.
  - `avazal.com` as an unfurl domain.
  - Not `app_mentions:read`: no step uses it. Not `emoji:read` for the bot: custom emoji come from the member's token, which already has user scopes.
  - Changing bot scopes means every install re-consents. Nobody uses the app yet, so do it once, here.
- **Fake:**
  - Add the four methods to a new `methods/views.ts` family in `packages/fakes/src/slack`, registered in `http/routes.ts`.
  - Store published views per user and opened modals per `trigger_id`. Expire trigger ids after 3 seconds of fake time.
  - Add `deliverInteraction(payload)`, which signs and posts a form-encoded `payload=` like Slack does.
- **Tests:**
  - `slack-fake-schemas.test.ts` gets an entry per method.
  - The wire tests cover the never-retry and `OutcomeUnknown` behaviour.
  - A schema test decodes every fixture in `packages/slack/fixtures/blocks/`.
- **Done when:**
  - The contract tests pass against the fake.
  - `bun --cwd packages/slack slack:home` (a new script, following `slack:smoke`) publishes the App Home fixture to a member of the dev workspace, and `assertSandboxTeam` guards it.

## S2 · Interactivity

- **Reuses:**
  - `ingest.verify` and the Slack signature check (`packages/slack/src/auth/signature.ts`).
  - The route `/webhooks/slack/interactivity`, which today only logs.
  - The chat workspace row for the payload's team id, read with a small `ChatWorkspaces.byTeam` query (the table is sealed, so this is a new read, not an existing lookup).
  - `ChatJobs` dedup hashing (`dedupHash`).
  - `delegate` (`apps/server/src/public/delegate.ts`), the path MCP and the public API use to run a catalog operation as a member.
  - `AskAction` (`packages/schema/src/agents/runs/events.ts:53`, `{ tool, input }`), the schema a run's pending ask already stores and approves.
- **Not reused:** `resolveAppAction` and its `AppAction` interface (`packages/slack/src/mapping/messages/app-actions.ts`) are the demo-catalogue mirror for the chat sandbox. They stay as they are, which is also why the new union is not called `AppAction`.
- **New schemas:**
  - `packages/schema/src/slack/interactions.ts` holds the inbound payloads Slack sends: `BlockActions`, `ViewSubmission`, `ViewClosed` and `MessageAction`, discriminated on `type` and decoded from `Schema.parseJson` of the `payload` form field.
  - `packages/schema/src/assistant/intent.ts` holds `AssistantIntent`: `Call { action: AskAction }` or `OpenModal { kind }`. That is all. Everything a button does is a catalog operation:
    - `owed_mark {mark: done | snoozed | not_mine | not_ask, until?}`, new
    - `tracking_claim`, new (👀 and 🔔; 🔔 skips the claimed signal)
    - `tracking_send`, new (S6; `drafts_send` already names mail compose)
    - `settings_update`, new: wraps `setPreferences` (`PUT /v1/chat/preferences`, `packages/schema/src/chat/api/surfaces.ts:143`) with narrowed fields: no notification matrix field except `notices.urgent.slackDm` and `notices.agent.slackDm`. It is `askFirst`, so an agent needs approval and a person's click doesn't.
    - `triggers_set_enabled`, new (`triggers-v2.md` A4): wraps `Triggers.toggle` (`PUT /v1/triggers/:triggerId/enabled`, in `TriggersApi` but not in the public catalog). It's what the "Turn on" card's button calls.
    - existing operations such as `messages_send` and `reminders_set`.
  - **`askFirst`.** `Docs` in `packages/schema/src/public/rpc.ts` gains `askFirst`, annotated like `RequiredRisk` (`rpc.ts:23`) and copied onto `PublicOperation` in `catalog.ts`. Only the two agent paths read it (see Who is acting): `RunGate.authorize` (`apps/server/src/public/run-gate.ts`) makes an `askFirst` operation need `asks.unlocks`, as an `outward` one does today, and `AgentAuthentication` refuses it for a key with no run. It never shrinks `PERSON_TOOLS`, and a person's call never meets it. Marked here: `settings_update`; `triggers-v2.md` marks four more. The MCP `destructiveHint` (`describeTool` in `apps/server/src/public/mcp/mcp-server.ts`) is also set for `askFirst`, so MCP clients that prompt on it show their own confirmation too.
- **Encoding.**
  - A button's `value` is `Schema.encode(Schema.parseJson(AssistantIntent))`. Its `action_id` is the intent tag plus a short suffix, so ids are unique within a view.
  - A modal's `private_metadata` carries its intent the same way.
  - A unit test renders every fixture and asserts that every encoded value is at most 2,000 characters.
  - A pending run ask renders as the same DM card: its Approve button is a `Call` of the ask's own `AskAction`.
- **New service:** `SlackInteractions` in `apps/server/src/assistant/slack-interactions.ts`.

  ```ts
  export class SlackInteractions extends Context.Tag("@avazal/server/SlackInteractions")<
    SlackInteractions,
    { readonly receive: (request: IngestRequest, options: { trusted: boolean }) => Effect.Effect<InteractionReply, InvalidSignature> }
  >() {}
  ```

  1. Verify, unless trusted (socket mode).
  2. Decode, then resolve the actor: team id → chat workspace, then Slack user → Avazal member. A non-member gets `Ignored`, and nothing is sent to them.
  3. **Inline lane**, under `Effect.timeoutTo` with a logged fallback at 2 seconds: `OpenModal` (and an Edit that opens a prefilled modal) calls `views.open` while the `trigger_id` is live, and `ViewSubmission` validation errors return a `response_action: errors` reply.
  4. **Everything else** is a `Call`. It's enqueued as a `RunAssistantCall` job (S0) and acknowledged with an empty 200. The job provides `CurrentMember` for the actor, a `Member` with no `agent` field, so the click is a person, and runs the operation through `delegate`: the same handler and rules as MCP and the web app. A person has no tool-list or `askFirst` check, which is why `tracking_send` and `messages_send`, which post outward, work from a button. Agents calling the same operations meet the agent rules in Who is acting.
  5. One exhaustive `Match.valueTags` over `AssistantIntent` sits in `apps/server/src/assistant/assistant-intents.ts`. Adding a tag without a handler doesn't compile.
- **Feature gate:** an org without `assistant` gets `Ignored`.
- **Done when:**
  - A signed fake payload for each intent reaches its handler. The S3–S6 operations start as `Effect.void` until their step lands.
  - An unknown action and a bad signature are logged and acknowledged, or rejected with 401.
  - An inline `views.open` after a fake 3-second delay surfaces `expired_trigger_id` as a logged warning, not a 500.
  - One `askFirst` operation, called through every entry (dashboard, `delegate` from a Slack job, public API, MCP, `RunGate.call`), runs for a person and for a run with an approved ask; is refused with `ToolNotGranted` for a key with no run; and fails `AskFirst` for a run with no approval.

## S3 · Owed

The backend can start before D0, in parallel with S1, and after J1 (`triggers-v2.md`), which builds the policy, feedback kinds and `answers` column it reads.

**What's true today.**
- `ambient_labels` holds one label per message per org: `type`, `asks_action_p`, no member column. Labels are written only for live messages less than 15 minutes old. Bot, short and failed messages get a label with no `asksActionP`.
- Nothing knows whether the viewer replied, but `chat_messages_thread_idx (conversation_id, thread_root_id, sent_at)` makes "later replies" cheap.
- `VerdictFacts.chat` (`packages/ambient/src/repositories/verdict-facts.ts`) already turns a message into per-viewer facts (author kind, direct including user-group mentions, shared, owner), and `resolve` (`packages/ambient/src/domain/priority/resolve.ts`) turns those and the label into a verdict with a reason. `AmbientState.messages(viewer, refs, "live")` returns it with the urgent gate and the per-sender budget applied.

**Owed is the verdict.** There is no second rule set.

- **Reasons.** `VerdictReason` (`packages/schema/src/ambient/verdict.ts`) gains `thread_ask` (an ask in a thread the viewer follows) and `customer_ask` (a shared channel, an external or guest author, any type), for priority only: both map to `attention` in `PRIORITY_OF`. `customer_bug` stays. `resolve` keeps one reason per verdict, picked by precedence, and `incident`, `owner` and `customer_bug` beat the ask reasons (`resolve.ts:43-60`), so the reason can't say what's owed.
- **The thread fact is a split, not a new fact.** `direct` in `VerdictFacts.chat` already includes followed threads: `isDirectKind(row.kind) || mentioned.has(key) || inThread` (`verdict-facts.ts:203`). S3 splits that expression into `direct` (DM, group, mention) and `thread` (`inThread`), from the same `chat_thread_states` read, with no new query. `urgentAllowed` and the `direct_ask` check read `direct || thread` where they read `direct` today, so priority is unchanged, and `thread_ask` is the reason when only `thread` holds. Only `customer_ask` changes the priority a message shows, and the precision sample below covers that.
- **`owed`.** `Verdict` gains `owed: "direct" | "thread" | "customer" | null`, computed by `resolve` in the same pass, from the same facts and the same `ASKS_ACTION` threshold, independent of `reason`:
  - `direct`: `facts.direct` and `asksActionP` at or above the threshold;
  - `thread`: `facts.thread` and the same threshold;
  - `customer`: a shared channel, an external or guest author, and either the threshold or `type = bug`.

  A customer bug and an urgent direct ask are therefore owed, whatever reason they carry. `packages/ambient/tests/resolve.test.ts` gets cases for both new reasons and for `owed` (a `customer_bug` is `customer`; an `incident` direct ask is `direct`), and one showing the `direct`/`thread` split leaves every existing verdict unchanged.
- **Threshold.** `ASKS_ACTION` lives in `AmbientPolicy` (J1), so Owed and `resolve` read the same number.
- **Owed** = `verdict.owed` is not null, **and** not sent by the viewer (author kinds have no "self", so this is by member id), **and** no later reply by the viewer (or, for `customer`, by anyone on the team), **and** no later message that `answers` it (the `answers` brain link, `packages/ambient/src/services/brain-links.ts`), **and** not claimed by someone else, **and** not done, **and** not snoozed. A claimed `customer` ask is owed only to the claimer, through their tracking row.
- **The viewer's own messages** are excluded where candidates are built: `OwedStore.candidates` skips messages whose `author_external_id` is one of the viewer's own chat accounts (`chat_accounts.member_external_id`, the accounts `VerdictFacts.chat` already loads), and `LabelArrivals` never lists the author as a recipient. Without it, "can someone check this?" in a followed thread would be owed to its author.
- **The only new SQL** answers four things for a page of candidates: later replies by the viewer, a reply from the team, an `answers` link, and a claim in `chat_tracking`. Done, snoozed and `not_mine`/`not_ask` marks are filtered out of the page.

**Depends on J1** (`triggers-v2.md`). J1 builds `AmbientPolicy { version, thresholds }` (`ASKS_ACTION` among them), the `answers jsonb` column on `ambient_labels` and the `not_mine`/`not_ask` feedback kinds; S3 reads them and builds none. Owed reads `policy_version` and the model from the label.

**Reuses:** `VerdictFacts.chat`, `resolve` and `AmbientState` as above; `chat_activity_done` (`packages/db/src/schema/chat/activity-done.ts`) for done; `AmbientEffects.remind` for snooze; and `ambientFeedback` for `not_mine` and `not_ask`, which J1 adds to `FeedbackKind` (`packages/schema/src/ambient/classification.ts:48`) and its check constraint. Mail's `NEEDS_REPLY_THRESHOLD` and `tabOf` are not used.

**New:**
- **Domain:** `packages/ambient/src/domain/assistant/owed.ts`, pure. `isOwed(verdict, after)` takes the verdict and `after: { viewerReplied, teamReplied, answered, claimedBy }` and returns a boolean; it reads `verdict.owed` and these four, and has no rules of its own beyond the list above. `OwedItem` and `OwedPage` are wire schemas in `packages/schema/src/assistant/owed.ts`: `OwedItem { ref, conversation, from, reason: VerdictReason, owed, type, customer, receivedAt, tracking? }` and `OwedPage { items, cursor, counts: { yours, customers } }`.
- **Repository:** `OwedStore.candidates(viewer, since, cursor)` in `packages/ambient/src/repositories/assistant/owed-store.ts`: one SQL query over labels from the last 14 days that could be owed (`asks_action_p` at or above the threshold, or `type = 'bug'`), in conversations where the viewer is a member, using `ambient_labels_created_idx`, with the `exists` checks above and the viewer's marks excluded. The page then runs the survivors through `AmbientState.messages(..., "live")` and `isOwed`, so the SQL only narrows the set.
- **Service:** `Owed` in `packages/ambient/src/services/assistant/owed.ts`.

  ```ts
  export class Owed extends Context.Tag("@avazal/ambient/Owed")<
    Owed,
    {
      readonly page: (viewer: Member, cursor: Option.Option<OwedCursor>) => Effect.Effect<OwedPage>
      readonly counts: (viewer: Member) => Effect.Effect<OwedCounts>
      readonly mark: (viewer: Member, ref: MessageRef, mark: OwedMark) => Effect.Effect<void, OwedNotFound>
    }
  >() {}
  ```

  `OwedNotFound` is a new `Schema.TaggedError` with a 404 annotation. `mark` routes `done` to activity-done, `snoozed` to `AmbientEffects.remind`, and `not_mine` or `not_ask` to `ambientFeedback`. Then it emits the change.
- **Label hook.** `LabelArrivals` port in `packages/ambient/src/ports`. The `ClassifyChat` handler calls it after a `"labelled"` outcome. The implementation does three things:
  - sends `AmbientChanged`;
  - finds the candidate recipients, the people who can be owed the message: the members it mentions (user groups included, as `VerdictFacts.chat` reads them), the thread's participants, the other participants of a DM, the people who already own the ask (a non-undone `CreateTask` receipt on the message, which is what `owner` reads in `AmbientState`, and the `owner_member_id` of its `chat_tracking` row), and, for a customer ask (a shared channel, an external or guest author), the team. It never fans out to everyone in the channel, and never includes the message's author. Candidates are processed in batches of 50 and capped at `AMBIENT_RECIPIENTS_MAX` (default 200), and hitting the cap is logged;
  - for each candidate, reads `AmbientState.messages(member, [ref], "live")`, so the urgent gate (`AMBIENT_URGENT_LIVE`) and the per-sender budget (`withinBudget`) already applied. If `owed` is set and the member has `home_opened_at`, it enqueues `RefreshHome`. If the verdict is `urgent`, it calls `Notify` with the `urgent` template (S4 supplies the template and routing), step key `urgent:<conversationId>:<messageId>:<userId>`; the per-person notice budget applies on top, and `BudgetExceeded` is logged and counted.
- **No backfill** (owner decision). Owed only covers messages labelled live. Home's empty state says "New asks show up here as they arrive."
- **API:**
  - A new `assistant` HttpApi group in `packages/schema/src/assistant/api.ts`, with the `FeatureAccess("assistant")` middleware: `GET /v1/assistant/owed?cursor=` and `PATCH /v1/assistant/owed/:conversationId/:messageId { mark, until? }`.
  - Handlers go in `apps/server/src/routes/assistant/owed.ts`. Both are catalog operations (`owed_list`, read; `owed_mark`, in-app).
- **Realtime:** one signal, `AmbientChanged`, serves Owed and the in-chat pill. There's no per-feature scope. It needs the six touch points that every signal has:
  - the `realtime.ts` union;
  - `events.ts` `liveKey` and `line`;
  - the `audience` in `realtime.ts`, which is workspace viewers;
  - a frame in `live-events.ts`;
  - a parser in `chat-feed.ts`;
  - a listener in `chat-event-stream.ts`.
- **Done when:**
  - Pure tests cover each reason, "already replied", "a teammate replied to the customer", "a later message `answers` it" and "claimed by someone else".
  - A viewer's own ask in a thread they follow is not owed to them, in `OwedStore.candidates` and in `LabelArrivals`.
  - A customer bug report is owed to the team, and an urgent direct ask is both owed and sent as one urgent Notify to the member it mentions, with nobody else in the channel notified.
  - An integration test seeds one channel with two members and gets different pages for each.
  - A `not_mine` mark writes `ambientFeedback`, and the item leaves the page.
  - The Owed query's `EXPLAIN` uses `ambient_labels_created_idx` with the 14-day bound, checked in the integration test against the seeded large fixture.

## S4 · App Home, first DM, settings

Also builds the one delivery path from Architecture (generalized `Notify`, new templates, routing by `NoticeSettings`), because Home, the welcome and every later DM use it.

- **Reuses:**
  - `SlackSurfaces.publishHome` and `postBlocks`, plus `Owed.page`.
  - `ChatPreferences` (`packages/schema/src/chat/messages/saved.ts`, `GET`/`PUT /v1/chat/preferences`).
  - The notification matrix: `NoticeSettings`, `notices-table.tsx` and `NOTICE_GROUPS`.
- **Preferences.** Add `reactionSignals`, `reactionTriggers` and `defaultAgent`. Each is `Schema.optionalWith(..., { default })`.
  - `reactionSignals`: per event (`claimed`, `working`, `shipped`, `failed`, `watching`), `{ enabled: false, emoji, as: "user" | "bot", sharedChannels: false }`. The signal emoji and the verb emoji are disjoint (a schema filter), so a signal Avazal writes is never read back as a verb.
  - `reactionTriggers`: `{ claim: "eyes", run: "robot_face", watch: "bell", done: "white_check_mark" }`.
  - `defaultAgent: Option<AgentPick | "avazal">`, written on the first pick (the picker DM) and on each explicit pick. Nothing queries `agent_runs` history. The 🤖 verb and the trigger describer ("agent missing, ask") both read it.
  - **DRY fix:** a new preference currently has to be written in three places (struct, `DEFAULT_CHAT_PREFERENCES` and the patch). Make every field `optionalWith` and derive `DEFAULT_CHAT_PREFERENCES = Schema.decodeSync(ChatPreferences)({})`. That leaves one place, and the patch stays `Schema.partial`.
- **Notifications** (`packages/schema/src/chat/notices/notice-settings.ts`):
  - **One new kind, `urgent`.** Draft-ready, agent reports and "agent run needs you" reuse `agent`; there's no digest or recap kind. `NoticeReason` (`notice.ts`) gains `urgent` too, and the template-to-reason table in `SentNotices` (Architecture) gives a Notify receipt its reason and kind. `MESSAGE_NOTICE_KIND` (`notice-rules.ts:91`) covers only reasons message rules produce and doesn't change.
  - **Run notices must get through.** `SentNotices.between` drops any receipt that has no conversation (`packages/ambient/src/services/sent-notices.ts:47-55`), which would lose run notices, and `packages/chat/src/services/notice-steps.ts:263,287` sends every sent notice down the `agent` route. S4 changes both: `SentNotices` also returns receipts whose subject is a run, and `trigger_paused` receipts, placing them in a workspace through the owner's `chat_accounts` row instead of a conversation; and `notice-steps.ts` resolves each notice's route from its own kind instead of the fixed `agent` one. A run notice links to the existing in-app run view, `/agents?run=<runId>` (what `runNotice` uses today). S9d moves the link to `/o/arun_…` once that page exists. The welcome is a Slack DM only and has no in-app copy.
  - **Derive, don't list.** The `NoticeSettings` struct and `DEFAULT_NOTICE_SETTINGS` are built from `NoticeKind.literals` rather than eleven hand-written lines. `SLACK_NOTICE_KINDS` and `isSlackNoticeKind` are replaced by one `NOTICE_CHANNELS: Record<NoticeKind, { slackOpen: boolean; slackDm: boolean }>` saying which Slack columns apply to each kind (`slackOpen` for `dm`, `mention`, `reply` and `keyword` as today; `slackDm` for `urgent` and `agent`). `routeFor` and the matrix read it, and the table shows "—" where a column doesn't apply.
  - **`slackDm`** is `Schema.optional(Schema.Boolean)` on `NoticeChannels`, and the `setting(kind)` wrapper (`notice-settings.ts`) fills a missing value from `DEFAULT_NOTICE_SETTINGS[kind].slackDm`: on for `agent`, off for `urgent` and every other kind. There is one default per kind, in one place, and stored settings decode without a migration. It differs from `slackOpen`: `slackOpen` means "notify me on desktop even while Slack is open"; `slackDm` means "also deliver this as a DM from the Avazal bot". `agent` is on because those notices answer something the member started (a run, a claimed ask, a rule they wrote); `urgent` stays off until the member asks. `urgent`'s Desktop and In app default on (`channels(true, true)`), so an urgent ask with Slack DM off still reaches the member on the desktop and in the app.
  - The Settings → Notifications matrix picks up the new row and column with no new table, after the N4 board and `preferences-spec.md` change (D0).
- **Run notices, once.** `RunSettled` is built here, as a port in `packages/agents/src/ports/run-settled.ts` (new) shaped like `IngestAnnouncements`: `Effect<void>` with no error channel, catching and logging its own failures.
  - `RunStore.append` calls it after its transaction commits, when the run's state changed into `needs_input`, `review`, `done` or `failed` and the outcome of the new state differs from the outcome of the one before (`review` to `done` is not a change), passing the run, the outcome and the settling event's `seq`.
  - S4's observer is the requester notice from Architecture. A pending run ask renders as the same DM card (S2).
  - In the same PR, delete `apps/web/src/agents/run-notices.ts`, `use-run-notices.ts` and `run-notices.test.ts`, and the `useRunNotices` call in `apps/web/src/routes/_authed.tsx`.
  - Also delete `apps/web/src/triggers/use-pause-notices.ts`, its `usePauseNotices` call in `_authed.tsx` and `pauseNotices` in `packages/schema/src/ambient/triggers/pause-notice.ts`; `PAUSE_LABEL` stays, because the Last run cell and `SentNotices` read it. The pause helper sends the pause notice through Notify instead (Architecture, Trigger pauses).
  - The notice stream already delivers receipts by the `agent` settings.
  - S5 adds the tracking observer and `triggers-v2.md` A3 the route observer to the same list.
- **App Home:** `AssistantHome` in `packages/ambient/src/services/assistant/assistant-home.ts`.
  - `model(viewer)` returns `HomeModel` (schema in `packages/schema/src/assistant`): owed counts and the top items, asks in flight, setup progress and settings.
  - `renderHome(model): HomeView` is pure and lives in `packages/slack/src/render/home.ts`. It's tested against the D0 fixture.
  - Setup progress is derived, never stored. The five steps are: Slack account connected, app installed, first owed cleared, first ask claimed, notifications reviewed.
  - A member without Avazal sees one section, "Sign in with Slack to see what you owe", plus a button. This is a page they opened themselves, not a prompt.
- **Refreshing.**
  - The `RefreshHome { userId }` job is deduplicated per user per 10-second bucket and delayed to the end of that bucket (`delaySeconds`, trailing edge), so a burst of changes publishes once with the final state. Dedup id: `userId:bucket`.
  - Enqueued by `HomeOpened`, by `LabelArrivals` for candidate recipients with Home opened whose verdict is owed, by Owed marks, tracking changes and preference saves.
  - **Budget:** S1 adds `views.publish` to `packages/slack/src/transport/tiers.ts` at Slack's published tier, which is per workspace. The PR states that figure and the peak refreshes per workspace per minute measured on the dev fixture; the trailing-edge debounce plus "only candidates whose Owed set changed" is what keeps it under.
  - `RefreshHome` runs in its own group, `home:<userId>` (S0), which keeps one member's publishes in order without holding up their button clicks in `assistant:<userId>` while the debounce waits.
- **First DM:**
  - On the first Home open after the bot grant links, the installer gets one welcome DM through `Notify` (`welcome:<userId>` receipt), and `home_opened_at` is set on their chat account.
  - Nobody else gets a DM until they've opened Home or signed in.
- **Web:**
  - Owed is a web Home view between "Drafts & sent" and "Later" (a `ChatView` kind `owed`; Paper `01M8J2HGVJV68BAQQCHM2VS245` boards `9Y-2`/`3BJ-2`), reading `GET /v1/assistant/owed`. Row actions: Claim, Done, Snooze, Not mine and Not an ask, each an `owed_mark` or `tracking_claim`. Snooze moves the ask to Later, because a snooze is a `chat_later` item (S3).
  - Settings → Slack, a new section: the Reactions table and trigger emoji.
  - The emoji picker reads `chat_emoji` (standard set plus the workspace's custom emoji) through the existing `ChatReads.emoji`. That table is already kept fresh by `emoji_changed`.
  - App Home's settings section writes through `settings_update`, so both surfaces read one store.
- **Done when:**
  - In dev, a new ask in a DM shows in Home within 2 minutes, and an empty Home shows the quiet empty line.
  - Marking one done in Home removes it from the web view live.
  - Changing a reaction emoji on the web shows up in Home.
  - A second `app_home_opened` sends no second welcome (same receipt step key).
  - A run that finishes, asks or fails produces exactly one notice for its requester, with the same title and body wording as before, and a trigger run produces no second one. The web client has no run-notice or pause-notice derivation left (`grep -E "run-notices|pause-notices" apps/web` is empty). A paused trigger sends its owner one notice, in the app and, with `slackDm` on, as a DM; with `slackDm` off the in-app pause notice still shows, as it does today. An owner with no chat account gets no notice and a logged skip. A run that goes from `review` to `done` sends one `finished`. Ten `fyi` notices don't stop a run notice, and run notices don't count toward the ten.
  - An urgent live verdict with `slackDm` off produces an in-app notice (and a desktop one by default) and no DM; with it on, one DM, and a repeat of the same label sends nothing.
  - There are screenshots of Settings → Slack and the Notifications matrix, light and dark, and of Home in the dev workspace.

## S5 · Verbs and tracking

Needs S0's run-to-key binding.

- **Reuses:**
  - `ReactionAdded` (`packages/slack/src/mapping/events/reaction-events.ts`).
  - `RunControl.start` (`packages/agents/src/services/run-control.ts`) with a `ChatThread { conversationId, threadRootId, messageId }` source. Run ids are deterministic per message and key, so a double 🤖 is idempotent.
  - `RunReplies.refresh` (`apps/server/src/agents/run-slack.ts`), which keeps posting the run card.
  - `ChatWrites.react`, for reactions as the member, and with the Avazal agent session for reactions as the bot.
  - `chat_tracking` from `chat-requests.md`. S5 builds only the slice it needs: state, owner, requester, source and the new columns. Kinds, channel config and vocabulary stay in that plan, and until they land the vocabulary is the member's `reactionTriggers`.
- **Hook:** `Reacted` on `IngestAnnouncements` (S0), for live `ReactionAdded` changes only.
  - Its external conversation id is mapped through `store.conversationIdOf`, as `Arrived` is.
  - The implementation filters inline against a per-member emoji set (the member's four `reactionTriggers`), cached per workspace with `Cache` and refreshed every 60 seconds. It also ignores any reaction Avazal added itself. Only matching reactions are enqueued as `RunReaction` jobs.
  - A partner's or non-member's reaction never gets past the set.
  - Reactions stay direct, person-started verbs, not a trigger `When`: the job maps the emoji to a verb and runs a catalog operation (`tracking_claim`, `owed_mark`) or `RunControl.start` for 🤖, always as the reacting member. `triggers-v2.md` says why the `When` union has no reaction tag.
- **Domain:** `packages/ambient/src/domain/assistant/tracking.ts`, pure.
  - **Stages are the tracking states plus two.** `TrackStage = Schema.Literal("open", "claimed", "shipped", "told", "done")`, derived by `stageOf(tracking)` from `state`, `shipped_at` and `told_at`; no stage column is stored. "Working" is not a stage: it's a claimed row whose `run_id` points at a run that hasn't settled.
  - `signalsFor(from, to, prefs: ReactionSignals, place: { shared, botInChannel }): ReadonlyArray<SignalReaction>` returns nothing unless the owner turned that event on. In a shared channel it also needs `sharedChannels`. Bot reactions are skipped where the bot isn't in the channel.
  - A table test covers every transition.
- **Reactions are the storage, and nothing is on the message by default.** These fit together as `chat-requests.md` says: tracking derives from the member's own reaction, or from the Avazal claim; the claim reaction is written only when that member's `reactionSignals.claimed` is on. With it off, the row exists and Slack shows nothing. Reactions win: if the member's 👀 is later removed, the next sync recomputes the row. Avazal never reacts as someone who didn't act.
- **Service:** `Tracking`, with `claim`, `startRun`, `link`, `shipped`, `told` and `list(viewer)`. Each method follows the same steps:
  1. Load the row with `select … for update`.
  2. Compute the next state.
  3. Save.
  4. Apply `signalsFor`.
  5. Emit `AmbientChanged` and enqueue `RefreshHome` for the owner.
- **Runs, and the one observer list.** `RunSettled` is the port S4 built, called from `RunStore.append` when a run asks, finishes or fails. It replaces any per-feature hook off `RunReplies.refresh`; `RunReplies.refresh` itself keeps posting the run card.
  - **Observers, in order:** (1) the tracking update, added here: set `working`/clear it, and link PR URLs from the run's `PullRequest` events (`RunStore.recentPullRequests`, `packages/agents/src/repositories/run-store.ts:115`) onto the row's `pull_request_url`, `pull_request_number` and `repo`; (2) the requester notice (S4); (3) a trigger's route notices (`triggers-v2.md`). A `post` route is posted by the agent itself during the run, so no observer posts it.
  - `routesFor(trigger, report)` stays pure and returns `ReportRoute`s. `ReportRoute` replaces the name `Delivery`, which already means something in `packages/agents` (`harness.ts`) and `packages/jobs` (`job-queue.ts`).
  - `startRun` uses `defaultAgent`. With none, it DMs the D0 picker and writes the pick.
- **Shortcut:** `avazal_actions` opens the D0 modal (inline lane) with the same verbs.
- **API:** `GET /v1/assistant/tracking` in the `assistant` group.
- **Done when:**
  - In dev, 👀 creates a tracking row and 🤖 starts a run. Nothing is added to the message by default.
  - Turning on `claimed` adds 👀 as the chosen identity. A shared channel needs `sharedChannels` as well.
  - A partner's reaction does nothing, and Avazal's own signal reaction is not read back as a verb.
  - A second 👀 by another member on a claimed ask doesn't steal it. It shows "claimed by Sam" in their Home.
  - A run that opens a PR links it to the row when it settles.

## S6 · Ship and tell

Depends on J1 (`triggers-v2.md`) for `EvalSuite`.

There is no "PR merged" event today. Merge is found only by the work-item poller, which needs a Slack List row with merge enabled. The stored GitHub delivery (`apps/server/src/routes/webhooks/github-delivery.ts`) keeps `merged`, `merged_at` and the SHAs, but not the PR's URL, title or body. Linear deliveries are stored and never processed, and they keep only the issue id.

- **Reuses:**
  - **GitHub merge, from the projection.** Where the reconciliation and projection path (`apps/server/src/worker/github-reconciliation.ts`, `github-projection.ts`, `work-merge-observer.ts`) sees a `WorkPull` become `state: "merged"`. `WorkPull` (`packages/schema/src/tasks/work-development.ts:8`) already has `url`, `number` and `mergedAt`. The title and body for the reply draft are read when the draft is made, through the provider's pull read (`apps/server/src/routes/github-development-provider.ts:92`, where `GithubPull`, in `github-development-identity.ts`, gains two optional fields, `title` and `body`). Nothing new is stored.
  - **Linear completion.** The Linear delivery store (`apps/server/src/routes/webhooks/linear.ts`), for an `Issue` update whose `state.type` is `completed`. Extend the Linear envelope's `data` with optional `title` and `state.type`, so stored deliveries still decode, and set `handled_at`.
  - `DraftModel` (`packages/ai/src/services/drafts/draft-model.ts`), which is only the Anthropic structured-output plumbing. The mail prompts and `shouldDraft` are mail-only and are not reused.
  - `ChatWrites.send`, as the owner.
  - `ChatDrafts` (`packages/chat/src/repositories/messages/chat-drafts.ts`), for the draft itself.
- **One port for "it shipped":** `Shipments` in `packages/ambient/src/ports/shipments.ts`.

  ```ts
  export const Shipment = Schema.Union(
    Schema.TaggedStruct("PullMerged", { repo: Schema.String, number: Schema.Int, url: Schema.String, mergedAt: Schema.Date }),
    Schema.TaggedStruct("IssueClosed", { issueId: Schema.String, title: Schema.String })
  )
  export class Shipments extends Context.Tag("@avazal/ambient/Shipments")<
    Shipments,
    { readonly shipped: (organizationId: string, shipment: Shipment) => Effect.Effect<void> }
  >() {}
  ```

  `Shipment` lives in `packages/schema`. A completed work item is not a source of its own: it's an effect of a merge, and the merge already arrives as `PullMerged`. `Tracking.shipped` matches on `(repo, pull_request_number)` or `linear_issue_id`, then sets `shipped_at`.
- **Reply draft:** `TrackingReply.draft(tracking)` returns `Effect<ReplyDraft, DraftFailed>`. It lives in `packages/ai/src/services/tracking/` and reaches ambient through a port that `ai` implements, the way `MessageArrivals` works, so `ai` depends on `ambient` and never the reverse.
  - **Shared model plumbing.** `DraftModel` (whose `generate` is mail-specific today) gains a generic `object(prompt, schema, name)` (a `StructuredModel` service if it reads better) and there is one new `retryOnce` helper. The tracking drafter and `TriggerDescriber` (`triggers-v2.md`) both use them. Each task has its own model key, falling back to the default: `AI_MODEL_TRACKING_REPLY` and `AI_MODEL_DESCRIBE`, over `AI_DRAFT_MODEL`.
  - The facts are: the ask, the last 10 thread messages, the PR title and body or the issue title, the owner's name and whether the channel is shared.
  - The prompt is `TRACKING_REPLY_SYSTEM`, written in the owner's voice. It says the fix is done and rolling out, never that it's live.
  - The output schema is `{ body }`. The checks are: at most 600 characters, and no internal GitHub or Linear URLs in a shared channel.
- **Where the draft lives, and not overwriting the member's own.** A reply draft is a `chat_drafts` row (unique per account, conversation and thread root), with `source: "assistant"`. `ChatDrafts.save` upserts unconditionally (`onConflictDoUpdate`, `chat-drafts.ts`), which would replace a reply the member is typing in that thread. So `ChatDrafts` gains `offer`, which upserts only over an earlier assistant draft (`onConflictDoUpdate` with `setWhere: source = "assistant"`) and says whether it placed the draft. If the member's own draft is already there, nothing is written, and the DM says "You have a draft in that thread already" with a link and no Send button. The Slack draft sync (`replaceSlack`) only touches `source = "slack"` rows, so an assistant draft survives it.
- **Draft DM:** `Notify` with the `draft_ready` template (step key `draft:<trackingKey>:<shipmentKey>`), routed by the owner's `agent` settings: the in-app stream, or the D0 "draft ready" DM with Send and Edit.
  - **Send** is `tracking_send` (new catalog operation, `/v1/tracking.send`, from the button's `Call`). It posts through `ChatWrites.send` as the owner, in the original thread, with `clientMessageId` derived from the step key, so a double click posts once. It clears the `chat_drafts` row, calls `Tracking.told`, and the DM is updated to "Sent" through `{ dmChannel, dmTs }`.
  - **Edit** opens a modal prefilled with the draft (inline lane). Submitting it saves the draft and sends the same way.
- **Evals:** the `tracking-reply` suite, an `EvalSuite` instance (J1; see Quality bar): 20 fixture asks scored against a rubric (accurate, short, no internal leak, sounds like a person). A PR that changes the prompt reports the scores.
- **Done when:**
  - A merged-PR fixture moves its tracking row to shipped.
  - The owner gets the DM.
  - Send posts once, as them, in the thread.
  - An existing draft in the thread is not overwritten, and the DM has no Send button.
  - A Linear completed fixture does the same for an issue-linked row.
  - The eval scores are in the PR.

## S8 · Request access

Runs alongside S3–S4. It builds on `access-implementation.md` A0.2, where `Ensure` moves into `Authentication`. That move isn't built (`ensure-membership.ts` is still called from `packages/auth/src/auth.ts`), and **A0.2 lands first**, so S8's split of `Authentication` and `PendingAuthentication` is made on its shape rather than on today's.

- **Reuses:**
  - `Billing.hasAccess` and `AccessPending`.
  - `apps/web/src/components/auth/waitlist.tsx`.
  - The match-and-grant logic in `apps/server/scripts/grant-access.ts`.
- **New:**
  - Move the grant logic into an `AccessApprovals` service (`apps/server/src/billing/access-approvals.ts`) with `find(match)` and `approve(organizationId, features)`. The script becomes a thin CLI over it, so review and the script share one path. (The name `AccessGrants` is not used: it clashes with the grants in `access.md`.)
  - A `PendingAuthentication` middleware identifies the member but allows `AccessPending`, and only the request routes use it.
  - Add the `access_requests` table, `POST /v1/access/requests` (an upsert on `(organization_id, user_id)`) and `GET /v1/access/requests/mine`.
  - Add the D0 form on the waitlist page (Charlie skill): one email field, filled from the session's email when there is one, and one button. It has sent and not-yet states. There are no other questions.
  - A referral is `?via=<userId>&from=<objectId>` on shared-page and invite links. It's kept through sign-in and stored on the request.
  - Add `grant-access --review`, which lists pending requests by email and referral, and `--approve <id>`, which approves access plus the `assistant` feature and marks the request approved.
- **Done when:**
  - A request stores its email and, when present, its referral. A second request from the same user updates the first.
  - Approving it flips the waitlist page to the app on the next focus.
  - The script and review share `AccessApprovals` tests.
  - There are screenshots of the form and its states, light and dark.

## S9 · Shared pages and previews

`docs/plans/shared-pages.md` is the spec, and its phases P0–P3 are S9a–S9d. It's built in four PRs, because P1 needs object-access work that doesn't exist yet. Sharing reuses `access.md` rather than adding tables: "anyone with the link" is a `Link { token }` variant of `Grantee` in `access_grants`, with chat lists, list items and canvases added to `ShareableRef`; views are `access_events` rows (action `viewed`, with team and referral metadata); and the object stream's audience is `SharedChanged`. There is one URL scheme, `/o/<id>`.

**What's true today:**
- `slackProvider` is link-only (`disableSignUp: true`), and it revokes Slack guests.
- `ensure-membership` creates an empty org for any user without one. S8 owns the "request access instead" path, so S9a doesn't add its own copy of it.
- `/o/$id` (`apps/web/src/routes/_authed/o/$id.tsx`) is a redirect under `_authed`. Its fallthrough sends `arun_` and `lin_` ids to chat, which is a bug.
- `ObjectPrefix` (`packages/schema/src/refs/object-id.ts`) has no `lst` or `tsk`.
- None of `access-implementation.md` A1–A4 is built: no `Guest`, `PrincipalAuthentication`, `SharedApi`, `ObjectPolicy` or `Access`. In A0, the move of `Ensure` into `Authentication` (A0.2) isn't built either (see S8).

**The four PRs:**

| PR | Scope | Depends on |
|---|---|---|
| S9a (P0) | `slack-signin` OpenID provider; team-id join rule in `planMembership`; a Slack-only user with no matching team goes to S8's request access; session 30 days, refreshed daily; `lst`/`tsk` prefixes and kinds; `/o/$id` out of `_authed`, with the fallthrough fixed; `SharedFrame` with list and item pages for members, gated by the synced conversation roster; incremental `lists:read`/`lists:write` at first edit | S8 (shares the authentication split) |
| S9b (P1) | Access A1–A4, then `Guest`, `SharedApi`, the object-scoped stream, Slack guests | S9a |
| S9c (P2) | Unfurls through `SlackSurfaces.unfurl` on `LinksShared`; Open Graph; `viewed` events; referral credit into S8; the "pull line" on shared pages | S1, S8, S9a |
| S9d (P3) | The `Link { token }` grantee and its `access_grants` columns, "anyone with the link" read-only pages, canvases (`doc_`), agent run pages (`arun_`, then run notices link to them instead of `/agents?run=`), presence on the object stream | S9b |

**Which routes are whose.** Shared routes are keyed by object id (the `<id>` in `/o/<id>`), not grant id. The list and item routes under `/v1/shared/lists/:fileId/...` are `shared-pages.md`'s. `GET /v1/shared/:id`, `POST /v1/shared/:id/reply` and attachment downloads are `access.md` A3.2's, and S9b builds them there. Creating and revoking a link or channel grant is `AccessApi` (A2.2); S9d only calls it.

**The S9a risk.** A teammate who signs in with OpenID only has no Slack token. Their page reads the org's synced list data and checks their Slack user id against the synced roster. It never calls Slack with someone else's token on their behalf. The leak tests in `shared-pages.md` are part of S9a, not S9b.

Work Objects come last, after the Marketplace submission.

## Order and parallel lanes

```
S0 ──┬─▶ S1 ─▶ S2 ──┐
     ├─▶ S3 ────────┼─▶ S4 ─▶ S5 ─▶ S6        (S3 and S6 need J1)
     └─▶ S8 ─▶ S9a ─┼─▶ S9b ─▶ S9d            (A0.2 first)
D0 (Paper) ─────────┘   S1 + S8 + S9a ─▶ S9c
```

- **Running together:** S1, S3 and S8 after S0, with D0 alongside and J1 (`triggers-v2.md`) landing before S3. Their write sets don't overlap: S1 owns `packages/slack`, `packages/fakes` and `infra/slack`; S3 owns `packages/ambient/**/assistant`, the `assistant` API group and `packages/schema/src/ambient/verdict.ts`; S8 owns billing, authentication and the waitlist. J1 owns `packages/schema/src/ambient/policy.ts`.
- **In sequence:** S4 → S5 → S6, because each extends the one before.
- **S9a** waits for S8, because both touch authentication.
- **Triggers v2** (`triggers-v2.md`): its A0 uses S0's `FeatureAccess` and lands right after S0. It then runs on its own lane, taking from here: `AmbientJob` and `IngestAnnouncements` (S0), `askFirst` and `settings_update` (S2), `SlackSurfaces` (S1), Notify routing, `slackDm`, the requester run notice, the trigger pause notice and `RunSettled` (S4), and the shared model plumbing (S6). `owed_list` comes with S3. J1 goes the other way: S3 and S6 wait for it.
- **Size:** 12 PRs here: S0–S6, S8, S9a, S9b, S9c and S9d. There is no S7. `triggers-v2.md` counts its own. S9b is the largest.

## Quality bar for the AI parts

- **Owed precision:** before Owed is turned on for anyone but the owner, at least 80% of Owed items are real asks on a 200-message sample from the dev workspace. Report it in the S3 PR.
- **One eval harness.** `EvalSuite { cases, run, score, gate }` in `packages/ai/evals` is built in J1 (`triggers-v2.md`); it replaces the hard-coded loaders (`load-cases.ts`, `run-classify.ts`, `run-drafts.ts`). The ambient classification suite, `tracking-reply` (S6) and `trigger-describe` (`triggers-v2.md`) are instances, each with its own gate in config. A model swap is a config change plus an eval run that reports every suite's scores.
- **Reply drafts:** the `tracking-reply` suite has 20 cases. Every prompt change reports the scores.
- **Kill switch:** the org-wide AI switch is the config key in S0, not a `NoticeKind`. Owed is off without the `assistant` feature, and triggers are off without `triggers`.
- **Classification:** the Jev questions, gaps and eval loop are in `triggers-v2.md` (Jev classification). J1 lands before S3.

## Risks

- **Bot scope change:** every install has to re-consent. Do it once, in S1, while nobody uses the app.
- **The `trigger_id` lasts 3 seconds.** Modals open only on the inline lane. Anything slow goes after a job.
- **Ingest latency:** ports enqueue work and return. A port that queries the database inline can push live applies past 2 seconds, and they fall back to the queue.
- **Owed starts empty:** with no backfill, a new member sees little on day one. The empty line sets the expectation.
- **Classifier coverage:** edited messages and short asks that have no `?` and fall under the word minimum never get `asksActionP` (`asksModel`, `packages/ai/src/domain/ambient/label.ts:28`). Owed misses them, and that's acceptable for v1. Measure it in the precision sample.
- **The customer heuristic:** a teammate who isn't in Slack Connect but replies from another channel doesn't count. Claiming fixes it by hand.
- **Priority shift:** `customer_ask` is `attention`, so some messages that were `normal` become `attention` for the people they're owed to. That is intended, and the precision sample checks it. `thread_ask` changes no priority: those asks were already `attention` as `direct_ask`.

## Open questions

- **Snooze.** It creates a visible Later item in Avazal (`chat_later` with `remindAt`). Later is only imported from Slack (`chat-slack-saved.ts`) and never written back, so nothing changes in Slack. Should a snooze also sync to Slack's Later?
- **Who is the team** for customer asks. The default is every member of the channel who is not a guest and whose `chat_members.org_external_id` is the workspace's own team. Confirm that's right for Slack Connect channels where a partner's teammate is also a full member.

## Corrections to draft 1

- Paths: the Slack fake is `packages/fakes/src/slack`, `makeBotCredentials` is in `connections/bot-token.ts`, `assertSandboxTeam` is in `scripts/sandbox-team.ts`. The original draft named `effect-best-practises`; use [Effect composition](../../.agents/skills/effect-composition/SKILL.md) for generator and pipe choices and [Effect](../../.agents/skills/effect/SKILL.md) for service and resource conventions.
- `AppReplies` is a chat-sync service provided only on the job path. S0 fixes that.
- `NEEDS_REPLY_THRESHOLD` and `tabOf` are mail and file-tab code, so Owed uses the verdict and the ambient policy.
- `assistantNotifications` and `owed_marks` would duplicate `NoticeSettings`, activity-done and Later, and every DM is a `Notify` receipt, so there is no separate table for them.
- There is no "PR merged" event, Linear issue-closed mapping or claim object, so S6 adds `Shipments` and S5 extends `chat_tracking`. Stored GitHub deliveries lack the PR URL, title and body.
- Interactivity isn't handled anywhere and socket mode drops it, so S1 and S2 add it. `blocks.validate` doesn't exist, and `data_table` isn't allowed in modals.
- `app_mentions:read` and the bot `emoji:read` scope are dropped, because no step uses them.
- In `access-implementation.md` A0.1 and A0.3 are built; the `Ensure` move in A0.2 and A1–A4 aren't.
- Paper is reachable from the swarm, so D0 doesn't have to run locally.
