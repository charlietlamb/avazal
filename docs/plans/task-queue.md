# Task queue plan

> Superseded as an implementation plan. The proposed Workspace queue is not part of the Ledger MVP. See the [Ledger plan](../ledger/plan.md) for current product scope.

Status: plan, 2026-11-23. Nothing built. Avazal becomes the board for work: tasks sit in queues inside the Agents space, and a person or a connected agent claims one under a lease. Tasks can wait on other tasks. Slack shows synced views of the board, in a channel, a Slack List or both, and schedules create tasks on a timer. Steps land as TQ-0 to TQ-12. Revised the same day with Charlie's answers to the open decisions: Slack Lists sync both ways instead of being retired, PR checks ship in the first release, and a queue can sync with a channel and a list at once.

This plan builds on `agent-orchestration.md` (runs, the watcher, the event log, `RunSlack`), `agent-native.md` (run card, chips, agent mode), `triggers.md` (the rule model that schedules extend) and `notifications.md` (the one notice pipeline). It adds no vendor or harness work.

## How to read this

Each box is one unit of work and names the evidence that checks it. Check a box only when that evidence exists. Every step leaves `bunx ultracite check`, `bun run typecheck`, `bun run knip` and `bun run test` green. Steps with `*.integration.test.ts` also pass `bun run test:integration <package>`. These checks run in local and cloud sessions, never on GitHub Actions (`AGENTS.md`).

Backend work follows the `effect`, `effect-composition` and `code-standards` skills. Web work follows `charlie`, `design-system`, `no-layout-shift`, `motion` and `quality-bar`. End-to-end work follows `cloud-e2e`.

## Designs

Paper file "Avazal board", page **Final · Tasks** (`p-4-2`). Paper is the source of truth. `docs/design/task-queue-spec.md` is the spec: it lists every board by row with its artboard id, and maps each of the board gaps below to the boards that close it. The build reads values from the Final boards through `get_jsx`.

| Row | Boards |
|---|---|
| 00 · How tasks work | 00.1 Lifecycle, 00.2 How it fits |
| 01 · The queue | 01.1 Queue, hovered row; 01.2 Selected, details pane; 01.3 Keyboard, next row; 01.4 Done, with PRs; 01.5 Blocked row, hovered; 01.6 Failed group, couldn't start, lease ran out; 01.7 Done, a cancelled task |
| 02 · Creating a task | 02.1 New task; 02.2 Depends on; 02.3 New task, start with an agent; 02.4 Created, undo |
| 03 · Claiming and leases | 03.1 Claim menu; 03.2 Claimed, lease running; 03.3 Two claims race; 03.4 Lease ran out, late write; 03.5 Release; 03.6 Holder went offline; 03.7 Moved to a private queue; 03.8 Claim menu, agent unavailable; 03.9 Take over; 03.10–03.11 Your claim ran out (This Mac, person); 03.12 Couldn't start; 03.13 Agent disconnected while holding; 03.14 Lease lapsed, back in Ready; 03.15 Move picker |
| 04 · Running | 04.1 Run steps; 04.2 PR open, checks running; 04.3 Checks failed, retry; 04.4 Done; 04.5 Run failed, retry or reopen; 04.6 Edit while running; 04.7 Edited, sent to Claude; 04.8 Cancelled, undo; 04.9 Checks, count hidden; 04.10 Status-only failure; 04.11 Can't retry here; 04.12 Retry while checks are queued; 04.13 Accept new GitHub permissions |
| 05 · Needs you, blocked and dependencies | 05.1 Needs you; 05.2 Answered inline; 05.3 Blocked, prerequisite failed; 05.4 Dependency chain; 05.5 Reopened, dependents unblocked; 05.6 Cycle refused; 05.7 Reopen with running dependents; 05.8 Prerequisite reopened; 05.9 Prerequisite cancelled; 05.10 Hidden prerequisite |
| 06 · Slack sync | 06.1 Started in Slack; 06.2 Replies both ways; 06.3 Done, posted back; 06.4–06.8 Slack disconnected and paused; 06.9 Edited in Slack; 06.10 Not sent to Slack; 06.11 Already tracked; 06.12 Request deleted in Slack; 06.13 Importing a Slack List; 06.14 Synced with a Slack List; 06.15 Work log from Slack, by surface; 06.16–06.17 Row deleted in Slack (cancelled, kept); 06.16b Cancelled card in #eng; 06.18–06.24 List paused; 06.25–06.26 Conversation list tab (synced, not synced); 06.27 Synced with a channel and a list; 06.28 One surface paused; 06.29 Post to Slack |
| 07 · Schedules | 07.1 Schedules; 07.2 Set up; 07.3 History; 07.4 Paused, key revoked; 07.5 History, skipped, missed, paused; 07.6 Paused, other reasons; 07.7 Time zone, last day of month |
| 08 · Notifications and activity | 08.1 Ask in notifications; 08.2 Done in notifications; 08.3 Lease lost in notifications; 08.4 Unblocked and failed; 08.5 Coalesced native notice |
| 09 · States | 09.1 Loading; 09.2 Empty; 09.3 Error; 09.4 Empty queue; 09.5 Search, no matches; 09.6 Done, Older loading; 09.7 Narrowest window, longest title; 09.8 Narrowest window, details pane |
| 10 · Queues | 10.1 New queue; 10.2 Members; 10.3 Bind a Slack channel; 10.4 Make private, live claims; 10.5 Archive queue; 10.6 Archived queue; 10.7 Bind a Slack List; 10.8 List picker, refusals; 10.9 No lists on a free Slack plan; 10.10 Bind a channel to a list-synced queue; 10.11 Stop syncing one surface; 10.12 Queue settings, both bindings; 10.13 List limit, existing tasks count |
| 11 · Mine | 11.1 Mine |

Workflows and `/commands` are on the page "Tasks · later" (L.1–L.4) and are not in v1.

## The idea in one paragraph

A **task** is one row in `tasks`, the table today called `work_item`. It is extended rather than duplicated, so a task keeps the existing per-item PR links and documents. A task lives in a **queue**. Membership of the queue decides who may see and claim its tasks: anyone in the org for a public queue, and the members and the agents they run for a private one. A **claim** is a fenced lease on the task row itself. Each claim increments `fence`, and every write a holder makes must quote its fence while its lease is still live, measured by the database clock. A lapsed or superseded holder therefore cannot win a write, and its rejected write is stored and shown as **Not applied**. An agent claim *is* an agent run. The run carries the task id and the fence that started it, the run watcher renews the lease while the vendor reports the run alive, and the run's final state becomes the task's outcome. **Needs you** is the run's pending ask. **Dependencies** are edges in `task_dependencies`, and a database trigger keeps them acyclic. **Blocked** is derived and never stored: an open task is blocked if and only if a prerequisite is not done. **Slack** is a projection. A per-task worker renders the card and posts messages only from committed state, so Slack can lag Avazal but never lead it. A queue can also bind to a **Slack List**, alone or alongside its channel: each row is one task, edits in the list arrive as ordinary `TaskCommand`s, and a per-list syncer writes the committed tasks back to their rows. The list is another view of the same `tasks` rows, never a second store. A task has at most one thread and one row, and every committed change reaches each once. **Schedules** are a new `schedule` kind of the existing triggers. Each occurrence creates one task, keyed so it can never be created twice, and claims it with the trigger's agent.

## Decisions this plan is built on

Settled by Charlie, restated so the build can't drift:

- Avazal is the board. Slack is a synced view of it.
- Tasks live in queues inside the Agents space. A person or a connected agent claims a task: Claude, Codex, Devin, Cursor or Capy, shown as "Claude via Charlie".
- A claim holds a lease. When the lease lapses, someone else may claim the task, and the late holder's write is rejected and shown as "Not applied".
- Tasks can depend on other tasks. A failed prerequisite blocks its dependents, and reopening it lets them unblock.
- "Needs you" is a person-required state and reuses the existing asks.
- There is no per-task "who can claim". Queue membership decides.
- Workflows and `/commands` are not in v1 (see Later).
- In v1, tasks come from New task in Avazal, from a Slack message, from a new row in a bound Slack List, and from schedules. A schedule is a new kind of trigger.
- Task activity flows into the existing notifications and activity rail.
- There is exactly one tasks model.

Answered by Charlie on 2026-11-23 (the numbers are the old open-decision numbers):

| # | Decision | Choice |
|---|---|---|
| 1 | Retire the Slack List task sheet? | **No.** A Slack List syncs both ways with a queue, so its rows and the queue's tasks are the same tasks ("we should have some clean sync here so these are basically the same thing"). The `tasks` table stays the only tasks model. The list is a synced view like the channel binding, and Avazal wins on conflict (Slack List sync) |
| 2 | Avazal replies in a task's thread go to Slack (board 06.2)? | Yes for tasks with a binding (Slack chip on by default). Runs with no task keep the `agent-native.md` rule |
| 3 | Person claim lease | 24h, extended by any write from the holder, with Renew in the lease cell |
| 8 | Who can release or take over someone else's claim | The task owner and org admins |
| 9 | Can org admins see private queues? | No, members only, like Slack private channels. Admins can manage membership |
| 12 | Does an Avazal mention create a task? | Only in a queue's bound channel. Elsewhere use the message menu's "Create task" |
| 14 | "Checks 3 of 5" and "Retry checks" | **In the first release.** The GitHub App permission change is requested now (GitHub checks), and TQ-11 is in the main sequence |
| 17 | Whose Slack account the list sync uses | The member who links the list (the binder). `lists:read` and `lists:write` are user scopes and the bot has neither, so Slack shows the binder as the editor of Avazal's writes. Avazal never posts in row comments |
| 18 | Setting a list row's Assignee to another person | Claims it for them (`Claim { as: Person }`, a 24h person lease). Only the task owner and org admins may. Anyone else's change is reverted with a note |
| 19 | A row deleted in the Slack List | An unclaimed open task is cancelled (undoable). A claimed or done task stays, marked "Deleted in Slack" with "Add back to Slack" |
| 20 | Can a queue sync with a channel and a list at once? | **Yes, both at once.** Every change updates both surfaces (Channel and list together) |
| 21 | Do commit statuses count toward "Checks 3 of 5"? | Yes. They can't be re-run through the API, so a status-only failure shows "Open in GitHub" instead of Retry |
| 22 | Who completes a task when a linked PR merges with the merge rule on | The member who turned the rule on (`merge_actor_id`) |
| 23 | A list edit that can't be traced to one person (no "Last edited by" column, several editors within 5s) | Refused and reverted with "An edit in Slack couldn't be matched to a person". Lists Avazal creates include a "Last edited by" column, and the bind dialog suggests adding one |

## Rules that keep it DRY

- **One task table.** `work_item` is renamed to `tasks` and gains the queue columns. `work_development` and `work_document` keep their foreign keys, so tasks inherit PR links and documents with no new link tables. A Slack List row is not a task of its own: `task_list_rows` links one row to one task and holds only sync bookkeeping, and the live-read list model (`TaskSourceRef.SlackList`, `ListView`, the list routes) is deleted in TQ-10b.
- **One lease kit.** The task lease, the run-watcher lease, the Slack syncers and the list syncer share one helper, `packages/db/src/lease.ts`: claim, renew and release with a fence, timed by a `LeaseClock`. TQ-1 moves the run watcher onto it. The `work_completion` lease is not moved, because TQ-10a deletes it with its table (the list write-back replaces it). After TQ-10a there is one lease system.
- **One Slack List mapping.** `listCells(task, mapping)` (Avazal → row) and `rowCommands(snapshot, row, mapping, editor)` (row → `TaskCommand[]`) in `packages/schema/src/tasks/list-mapping.ts` are pure and are the only translation between rows and tasks. The existing column codecs (`packages/slack/src/mapping/tasks/task-codecs.ts`) decode and encode cells for both.
- **One command union.** Every task change is a `TaskCommand` (a `Schema.TaggedStruct` union) through one endpoint and one service method. The web, the API, agents' run outcomes, the Slack inbox, the schedule ticker, undo and the fuzz tests all speak it. The fuzz generator comes from `Arbitrary.make(TaskCommand)`.
- **One pure decision.** `decide(task, command, context)` in `packages/schema/src/tasks/decide.ts` is a pure function returning `Either<TaskRefusal, Transition>`. The server applies it under a row lock. The web uses the same function to enable buttons and to apply optimistic updates. The display state comes from one derived function, `taskPhase`.
- **Runs stay runs.** An agent claim starts an ordinary `agent_runs` row through `RunControl.start`. Asks, the transcript, `fold`, the run card, the step list and the PR part are reused unchanged. No task-specific run states or events.
- **Triggers stay the one rule model.** A schedule is `Trigger` with `kind: "schedule"`: the same table, store, editor shell, pause reasons, daily cap, history and API. The Schedules page is a filtered view of triggers.
- **One Slack writer per surface.** For a run that belongs to a task, `TaskSlack` owns the thread and `RunSlack` skips it. It reuses `ChatWrites`, the persona fallback, the run-card text helpers in `describe.ts`, and the wire's rate budget. `TaskListSync` is the only code that reads or writes a bound Slack List, through the same wire and budget. A task in a queue bound to both has one writer per surface, each keeping its own bookkeeping row, and neither reads the other.
- **One way in.** Slack List edits, channel messages, the web, agents and schedules all become `TaskCommand`s with deterministic `requestId`s, so the list needs no apply path, permission check or event kind of its own beyond its refusal and override notes.
- **One notice pipeline.** Task notices are a server producer step in the existing `Notices` stream (`notifications.md` §5). The server-side run notice (`RunSettled`, `slack-app-implementation.md` S4, which replaces the client-side `run-notices.ts`) skips runs that belong to a task, so nothing notifies twice.
- **Reuse before adding.** Use `sameTenant` FKs, `sealed` columns, `oneOf` checks, `listenChannels` + `pg_notify`, `runWhenDue`/`makeWake`, `liveStream`/`hintStream`/`sseResponse`, `connectEventStream`/`shareConnection`, `DataTable` and `TableToolbar`, `SidePane`, `SidebarItem`, `Pill`, `AgentMark`/`AgentLabel`, `RunStateMark`, `DropdownMenu`, `SuggestionMenu`, `EmptyState`, `toast`, and the fake harness and Slack fake.

## What exists, verified

Checked at `210579b` (main moved on from the `7503de4` the brief named; every item below was re-read at `210579b`).

| Primitive | Where | What the plan uses |
|---|---|---|
| Run model | `packages/schema/src/agents/runs/run.ts`: `RunSource` = `Direct \| ChatThread \| Object`, `RunView.triggerId`, `RunDraft`, `AgentPick` | `RunView` gains `taskId`. `RunSource` is unchanged: a Slack-born task's run still binds to the `ChatThread` |
| Run states | `events.ts`: `RunState` = queued, working, needs_input, review, done, failed, cancelled, undone; `isFinal`; `nextRunState` | Mapped to task outcomes in `runOutcome` (State machine) |
| Runs API | `runs-api.ts`: `/v1/agents/runs` list, get, start, send (`/messages`), answer (`/answers`), cancel, events (SSE) | Reply, answer and stop from the task thread call these unchanged |
| Asks | `decisions-api.ts`: `GET /v1/agents/asks`, `POST /v1/agents/asks/:askId`, `POST …/runs/:runId/undo`, `…/steps/:stepId/undo`; `agent_asks` with `AskStatus`; only the run's requester may answer (`asks.ts:82`) | Needs you = the task's live run has a pending ask. No new ask table |
| Triggers | `packages/schema/src/ambient/triggers/trigger.ts` (`TriggerDraft` name/scope/when/agent/prompt; `PauseReason` daily_limit, key_broken; `lastRunAt`), `api.ts` (`/v1/triggers` list, create, update, toggle, reconnect, remove, matches, misses, runs). No time-based trigger exists today | `kind`, `schedule`, `queueId`; new pause reasons |
| Trigger storage | `triggers` and `agent_runs.trigger_id` in `packages/db/src/schema/agents/coding-agents.ts`; `RunStore.createWithin` with a per-trigger advisory lock and daily quota | The schedule shares the cap and the lock |
| Run lease | `run-watcher.ts`: `LEASE` 60s, `RENEW_EVERY` 20s, `runWhenDue`; `run-store.ts` `claim` (`UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED)`), `renew` and `release` guarded by `lease_owner` only; columns `lease_owner`, `lease_until` | Generalised in TQ-1. Today `renew` doesn't require the lease to be unexpired, there's no fence, and time comes from the app clock |
| Second lease | `work_completion.fence`, `lease_until`; `apps/server/src/worker/work-completion-lease.ts` (`LEASE_MS` 60s, fence match, `fence + 1`) | Not moved. Deleted in TQ-10a, where the list write-back takes over ticking Slack |
| Work items | `packages/db/src/schema/work-items.ts` (`work_item`: uuid `id`, global serial `key_number`, `source_*` Slack List row columns, merge rule, `completion_version`); `work_development`, `work_document`, `work_completion`; `/v1/work/items/:id/{development,documents,completion,merge-rule}` | Becomes `tasks` (see Domain model) |
| Slack List tasks | `packages/schema/src/tasks/tasks.ts` (315 lines: `TaskSourceRef.SlackList`, dynamic `FieldType`/`FieldValue`, `ListView`), `work.ts` (`WorkItem`, `DevelopmentChip`); list routes on `/v1/chat/conversations/:id/lists/:fileId` (items, comments, view); `ChatSurfaces.tasks/createTask/updateTask/deleteTask`; live reads with a 30s `ListReads` cache invalidated by `CanvasActivity`; no stored copy; last write wins at Slack | Reshaped into the Slack List sync (TQ-10a, TQ-10b): see "What the sync keeps, reshapes and deletes". Linear reuses `TaskSource` and `FieldValue` (`linear-tasks.ts`, `linear-task-source.ts`) and is not changed |
| Slack List API | `slack-list-reads.ts` (`files.info` for columns, `slackLists.items.list` 100 rows a page, capped at 10 pages; `items.info`); `slack-surfaces.ts` (`slackLists.create` + `access.set`, `items.create`, `items.update` with up to 100 cells, each cell carrying its `row_id`, `items.delete`). All through the **user** token: `lists:read`/`lists:write` are user scopes in `infra/slack/manifest.*.yml`, and the bot has neither. Tiers in `tiers.ts`: `items.list` and `items.info` tier 2, `items.update` and `items.create` tier 3 and `retry: "never"`. Rows carry `id`, `created_by`, `date_created`, `updated_timestamp` and no per-row editor | The sync's reader and writer |
| Slack List changes | Slack sends one `file_change` (user event, with `user_id` of the editor) per list edit, naming only the file. `workspace-events.ts` maps it to `FetchFile { editorId }`, and `CanvasChanges` (`apps/server/src/adapters/canvas-changes.ts`) refreshes documents and emits `CanvasActivity`. `file_deleted` maps to `FileDeleted`. Row comments are messages in the list's comment channel (`task-comments.ts`: `commentChannel`, `commentThread`, `taskCommentsSince`) | Ingest triggers; row comments become task notes |
| Completion write-back | `work_completion` (`desired`, `state`, `version`, `cause_key`, fenced lease), `work-completion-{worker,lease,jobs,store,source}.ts` tick the list's `todo_completed` checkbox through `ChatSurfaces.updateTask`; `work-merge-observer.ts` enqueues one when a linked PR merges and the item's merge rule is on | Replaced by the list write-back and a `Complete` command (TQ-10a) |
| Ambient list tool | `AmbientEffects.createTask` (`packages/ambient/src/services/ambient-effects.ts`) adds a list row through `ChatSurfaces.createTask` and links it to the message as `ObjectRef.ChatList` | Reshaped to `TaskCreator.create` in the list's bound queue |
| Tasks UI | `apps/web/src/components/tasks/{table,pane,cells,board,new-item,comments,menus,views}` (8.3k lines), `apps/web/src/tasks/**` (5.2k lines): a conversation tab for a Slack List, not a route or rail space | Generic parts are reused (Reuse map). The list tab renders the bound queue's table, and the rest is deleted in TQ-10b |
| GitHub App | No manifest in the repo: the App is configured by hand in GitHub, and the server reads `GITHUB_APP_ID`, `GITHUB_APP_SLUG`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_CLIENT_ID`/`_SECRET`, `GITHUB_APP_REDIRECT_URL` and `GITHUB_WEBHOOK_SECRET` (`.env.example`, `github-app.ts`, `webhooks/github.ts`). Calls today: `/repos/{o}/{r}`, `/repositories/{id}`, `pulls`, `branches`, compare, installation tokens, so the App needs Metadata, Contents and Pull requests read. `github-reconciliation.ts` already treats `pull_request`, `pull_request_review`, `push`, `delete`, `check_run`, `check_suite`, `installation` and `installation_repositories` deliveries as refresh triggers, but nothing reads check results | Extended in TQ-11 (GitHub checks) |
| Slack writes | `WriteContext` personas, `ChatWrites.send/edit/remove`, `chat.postMessage` with `client_msg_id` (no caller sets it); `RunSlack` edits one card in place from the stored `agent_runs.reply`, throttled to once per 3s | `TaskSlack` follows the same shape. Message metadata adds exactly-once (Slack sync) |
| Rate limits | `packages/slack/src/transport/wire.ts` per-method budget, `penalize`, `RateLimited{retryAfter}`; shared `chat_rate_budget` leaky bucket; `OutcomeUnknown` for non-idempotent methods | Reused. `TaskSlack` defers on `retryAfter` |
| Slack ingest | `chat_delivery` dedupe on `event_id`; FIFO per workspace; `mergeMessage` (newest `editedAt ?? sentAt` wins, tombstones block late writes); `message_deleted`, `channel_archive` → refetch, `member_left_channel`, `app_uninstalled` → `ChatDeletion.deleteWorkspace`, `tokens_revoked`; `chat_events` + `pg_notify`; `AgentInbox` long-polls `chat_events` with a cursor and a bounded `seen` list | `TaskInbox` reuses the `AgentInbox` cursor over `chat_events` |
| Slack binding UI | `apps/web/src/components/agents/pane/slack-binding.tsx` (read-only link to the thread) | Reused in the details pane's Slack row |
| `/` menu | `use-composer-suggestions.ts`: `/` queries Slack commands only. `featured-workflows.ts` is Slack Workflow Builder only | Untouched in v1 |
| Notices | `NoticeReason` includes `agent`; `Notices.stream` server producers (chat, reminders); `GET /v1/notices/events`; run notices built client-side in `run-notices.ts` (id `agent:<runId>:<outcome>:<updatedAt>`), moving server-side to `RunSettled` in `slack-app-implementation.md` S4 | New server producer step for tasks |
| Activity | `ActivityKind` = mention, reply, reaction, dm (`packages/schema/src/chat/api/read.ts`), `apps/web/src/components/chat/activity/*`; rail `RailSpace` includes `agents` | `task` activity kind; no new rail tile |
| Live updates | `listenChannels` (`@avazal/db/listen`), `RunFeed` (PubSub, resync on reconnect), `hintStream`, `liveStream`, `sseResponse` (`apps/server/src/http/hint-stream.ts`), web `connectEventStream` + `shareConnection` | `TaskFeed` copies `RunFeed` |
| Time zones | Effect `DateTime` with `zoneMakeNamed` and `disambiguation` (`compatible \| earlier \| later \| reject`, effect 3.22.3); `dayWindow` in `packages/ambient/src/domain/triggers/day-window.ts` | Schedule occurrences |
| UI kit | `packages/ui/src/components/{list,pill,side-pane,suggestion-menu,overlays,feedback/empty-state,tables/data-table,table-toolbar,toast,sidebar-item}`; Agents UI `components/agents/{sidebar,pane,thread,composer,new-run}`, `run-header.tsx`, `run-menu.tsx`, `run-state-mark.tsx`, `agent-mark.tsx` | Reuse map |
| Tests | `bun test`; `packages/testing` (`TestDatabase` on a real private Postgres, `it.effect` with `TestClock`, `it.layer`, `it.live`); fast-check 3.23.2 through `effect` (`FastCheck`, `Arbitrary`), used in four property tests, never model-based; Playwright `apps/web/e2e` (hermetic stack, Slack fake with failures and 429s, fake harness); seeded UI fuzz `apps/web/e2e/fuzz/{rng,model,run-fuzz}.ts`; Paper parity `apps/web/e2e/design/` (Charlie's Mac only) | Test plan |

## Domain model

Six concepts, each justified. Anything not in this list is derived.

| Concept | Storage | Why it must exist |
|---|---|---|
| **Task** | `tasks` (renamed `work_item`) | The unit on the board. Extending `work_item` keeps one identity for PR links and documents. A new table would make two tasks models |
| **Queue** | `task_queues`, `task_queue_members` | Avazal has no native channels. Every `chat_conversations` row mirrors a Slack conversation, so a Slack channel can't be the board without making Slack the source of truth. A queue optionally binds to one Slack channel, one Slack List, or both, for mirroring (decision 20). Membership is the only access rule, which replaces "who can claim" |
| **Claim / lease** | Columns on `tasks`: `fence`, `lease_owner`, `lease_until`, `lease_renewed_at`, `holder_kind`, `holder_user_id`, `holder_run_id`, `via_user_id` | Columns on the task row make "at most one live claim" true by construction: one row, one holder. A separate claims table can't express "live" in a unique index, because `now()` isn't immutable. History goes in `task_events` |
| **Dependency** | `task_dependencies (task_id, prerequisite_id)` | The only stored graph fact. Blocked is derived from it |
| **Task event** | `task_events (task_id, seq)` | Append-only log: the work log, Not applied cards, undo, notices, Slack posts and idempotency all read it. It follows `agent_run_events` (per-row `seq`, gap-free under the row lock, dedupe key) |
| **Schedule** | `triggers.kind = 'schedule'` + `schedule`, `queue_id`, `next_run_at` | The brief requires a trigger kind. A trigger already holds the owner, the agent, the prompt, pause, the daily cap and history |

Supporting rows with no product meaning: `task_counters` (per-org task numbers), `task_slack_threads` (at most one Slack thread per task), `task_slack_posts` (exactly-once Slack posts), `task_list_bindings` (one per list-bound queue: the column mapping, the syncer's lease and its pause state) and `task_list_rows` (at most one Slack List row per task: the row id, the last values seen in Slack, and the version last written). Both link tables key on `task_id`, so a task has at most one link per surface. None of them holds a title, a status or a holder, so there is still one tasks model.

### Task

```ts
TaskId        = Schema.UUID.pipe(Schema.brand("TaskId"))              // WorkItemId renamed; ids unchanged
TaskNumber    = Schema.Int.pipe(Schema.positive(), Schema.brand("TaskNumber"))   // "#812", per org
TaskStatus    = Schema.Literal("open", "done", "failed", "cancelled")
Holder        = Schema.Union(
                  Schema.TaggedStruct("Person", { userId }),
                  Schema.TaggedStruct("Agent", { runId: AgentRunId, harness: HarnessId, viaUserId }))
Claim         = Schema.Struct({ holder: Holder, fence: Schema.Int, leaseUntil: Schema.Date, claimedAt: Schema.Date })
TaskOrigin    = Schema.Union(
                  Schema.TaggedStruct("Avazal", {}),
                  Schema.TaggedStruct("Slack", { conversationId, messageId, threadRootId, author, label }),
                  Schema.TaggedStruct("SlackList", { listId, rowId, author }),
                  Schema.TaggedStruct("Schedule", { triggerId: TriggerId, occurrence: Schema.Date }))
TaskView      = { id, number, queueId, title, body, status, ownerId: NullOr, origin, claim: NullOr(Claim),
                  dependsOn: TaskRef[], neededBy: TaskRef[], result: TaskResult | null,
                  version, lastSeq, createdAt, updatedAt, completedAt: NullOr }
TaskRef       = Schema.Union(
                  Schema.TaggedStruct("Visible", { id, number, title, phase: TaskPhase }),
                  Schema.TaggedStruct("Hidden", { phase: TaskPhase }))        // a queue you can't open
TaskResult    = { runId: NullOr, pulls: WorkPull[], summary: NullOr(String) }
```

- **Number.** `number` is per organization. `task_counters` hands it out with `INSERT … ON CONFLICT DO UPDATE SET last_number = last_number + 1 RETURNING`, which is atomic and gap-free per org. The migration backfills existing rows with `row_number()`. The global `key_number` serial leaked cross-org counts and is dropped in TQ-10b. `WORK-n` keys become `#n`.
- **Owner.** The creator by default. Nullable: it becomes null when the owner leaves the org, and the task shows "No owner".
- **Title and body** are sealed under the org key, like run titles and prompts.
- **Links.**
  - Runs: `agent_runs.task_id` + `agent_runs.task_fence`, with `unique (task_id, task_fence)`, so one claim has at most one run.
  - Asks: through the run (`agent_asks.run_id`).
  - Slack thread: `task_slack_threads`.
  - PRs: the run's `PullRequest` events, projected into `TaskResult.pulls`, plus any manual link in `work_development`, which already keys on the task id.
  - Documents: `work_document`.

### Queue

```ts
TaskQueueId    = Schema.TemplateLiteral("tq_", Schema.String).pipe(Schema.brand("TaskQueueId"))
QueueAccess    = Schema.Literal("public", "private")
ChannelBinding = { conversationId, label, state: SlackBindingState }
ListBinding    = { listId, label, mapping: ListMapping, binderId, state: SlackBindingState }
TaskQueue      = { id, name /* 1–40, unique per org among unarchived */, access,
                   channel: NullOr(ChannelBinding), list: NullOr(ListBinding),     // either, both or neither
                   archivedAt: NullOr(Date), counts: { open, mine } }
```

`ListMapping` is defined under Slack List sync.

- **See** a task: public queue, any org member. Private queue, only queue members. Org admins get no implicit access (decision 9).
- **Claim** as yourself: you can see the task, the queue isn't archived, and the task isn't blocked.
- **Claim as an agent:** you can claim as yourself, and the credential is usable by you (`HarnessKeys`: your personal key, or a shared key) and not `broken`. The run's requester is you, so it shows as "Claude via you".
- **Edit, move, cancel and reopen:** the owner, the holder (the person, or an agent's via-person) and org admins, provided they can see the task.
- **Take over or release someone else's claim:** the owner and org admins (decision 8).
- **Claim for another member** (`Claim { as: Person }`, used by assigning someone in a Slack List): the owner and org admins, for a member who could claim it themselves (decision 18).
- **Manage a queue** (rename, access, members, Slack binding, archive): its creator and org admins, using `requirePermission`.
- **Edits from a Slack List** carry the Avazal member mapped from the editor's Slack user and get exactly that member's rights. An editor with no Avazal member, or one who can't see the queue, has no rights: the edit is refused and reverted (Slack List sync).

### Claim and lease

| Holder | Lease | Renewed by | Lapses when |
|---|---|---|---|
| Agent, cloud | 5 min (board 03.4: "5 minutes, renewed by the run") | `RunWatcher`, through a `RunHeartbeat` port, at most once per 20s while the vendor reports the run alive (any frame, heartbeat or poll result in a non-final state, including `needs_input`) | The vendor stops reporting, no worker can follow the run, or the key is removed |
| Agent, This Mac | 5 min | The desktop bridge (AO-11), with `Renew` heartbeats every 20s | The Mac sleeps, goes offline or quits |
| Person | 24h (decision 3) | Any write the holder makes on the task, or Renew in the lease cell | The person neither acts nor renews for 24h |

Lease time is always the database clock (`now()`) through `LeaseClock`. App clocks are never compared, which removes skew between workers. Tests swap in a `LeaseClock` driven by `TestClock`.

### Dependency

`task_dependencies (organization_id, task_id, prerequisite_id, created_at, created_by)`, primary key `(task_id, prerequisite_id)`, `check (task_id <> prerequisite_id)`, same-tenant FKs to both tasks. A deferred constraint trigger `task_dependencies_acyclic` takes `pg_advisory_xact_lock(hashtext('task_deps'), hashtext(organization_id))`, then rejects the insert if a recursive CTE reaches `task_id` from `prerequisite_id`. The service maps that error to `DependencyCycle { path }`. Because the lock is inside the trigger, no code path can skip it.

### Schedule

```ts
Repeat     = Schema.Union(
               Schema.TaggedStruct("Daily", {}),
               Schema.TaggedStruct("Weekdays", {}),
               Schema.TaggedStruct("Weekly", { days: NonEmptyArray(Weekday) }),
               Schema.TaggedStruct("Monthly", { day: Int 1–31 }))    // 31 on a 30-day month → last day
Schedule   = { repeat: Repeat, at: LocalTime /* "09:00" */, timeZone: ViewerTimeZone }
TriggerKind = Schema.Literal("message", "schedule")
```

`Trigger` and `TriggerDraft` become a union on `kind`. `message` keeps `when`. `schedule` has `schedule` and `queueId` and no `when`. The agent, prompt, scope, owner, `enabled`, `paused` and `lastRunAt` are shared. `nextOccurrence(schedule, after)` in `packages/schema/src/ambient/triggers/schedule.ts` is pure and built on Effect `DateTime` with `disambiguation: "compatible"`.

## State machine

### Stored state and derived phase

Stored per task: `status`, the claim columns, `version`, `fence`, `last_seq`. Display is derived by one pure function, `taskPhase(task, run, prerequisites, now)`, shared by the server (list grouping, notices, the Slack card) and the web:

| Phase | Condition, first match wins | Queue group (Open tab) |
|---|---|---|
| Cancelled | `status = cancelled` | (Done tab, "Cancelled" filter) |
| Done | `status = done` | (Done tab) |
| Failed | `status = failed` | Failed |
| Needs you | open, live agent claim, run `needs_input` | Needs you |
| Starting | open, live agent claim, no run row yet or run `queued` | Running |
| Running | open, live agent claim, run `working` or `review` before the outcome applies | Running |
| Held | open, live person claim | Running ("Claimed by") |
| Blocked | open, no live claim, some prerequisite `status ≠ done` | Blocked |
| Ready | open, no live claim, every prerequisite done | Ready |

"Live claim" means `lease_owner is not null and lease_until > now()`. A claim whose lease has lapsed but that the sweeper hasn't cleared yet reads as Ready or Blocked, so lapse needs no sweeper to be correct. The sweeper exists to write the "lease ran out" event, notify and stop the run.

A claimed task whose prerequisite is reopened keeps its phase (Running or Held) and carries `prerequisiteReopened: true`. The UI shows it as a marker, not a second state (D3).

### Commands and transitions

`TaskCommand` carries `requestId: UUID` on every member. Holder-authored commands carry `fence`. Person edits carry `expectedVersion`. Every applied command bumps `version`, appends one or more `task_events` in the same transaction, and sends `pg_notify('tasks', {organizationId, taskId, version})`.

| Command | From | Guard (checked in SQL in the same statement or under `FOR UPDATE`) | Effect | Who |
|---|---|---|---|---|
| `Create` | none | queue unarchived; actor can see the queue; `dependsOn` visible and same org; no cycle; `origin_key` unique | `status = open`, number allocated; optional `startWith` runs `Claim` in the same transaction | Person; Slack inbox (mention or message menu); Slack List sync (new row, as its creator); schedule ticker; the ambient list tool |
| `Claim` (`as: Me \| Agent{pick} \| Person{userId}`) | open, no live claim | `status = open and (lease_until is null or lease_until <= now())`; prerequisites all `done`, locked `FOR SHARE`; actor may claim (for `Person`: the actor is the owner or an admin, and the person may claim); agent pick usable | `fence + 1`; holder set; `lease_until = now() + ttl`; for an agent, the run id is `taskRunId(taskId, fence)` and the run starts after commit | Queue member, or a schedule (as the trigger's owner). `Person`: owner, admin |
| `Renew` | live claim | `fence = $f and lease_until > now()` | `lease_until = now() + ttl` (no event, no version bump) | Holder (watcher, desktop, person) |
| `Release` | live claim | Holder: `fence = $f and lease_until > now()`. Owner or admin: any live claim | holder cleared; `fence + 1`; the run is cancelled after commit | Holder, owner, admin, run outcome `cancelled` |
| `HandOff` (`to: Me \| Person \| Agent`) | live claim | as `Release` + the target may claim | old holder out and new holder in, in one transaction; `fence + 1` | Holder, owner, admin |
| `Complete` (`result?`) | open | Holder: fence live. Owner with no live claim: `expectedVersion` | `status = done`; `completed_at`; claim cleared; `fence + 1`; one `unblocked` event per dependent that is now unblocked (dependents locked `FOR UPDATE`) | Run outcome `done`/`review`; person holder; owner; the merge rule when a manually linked PR merges (as the member who turned the rule on, decision 22) |
| `Fail` (`reason`) | open with live agent claim | fence live | `status = failed`; claim cleared; `fence + 1` | Run outcome `failed` |
| `Retry` | failed | actor may claim; prerequisites done | `status = open`, then `Claim` with the last agent pick, one transaction | Owner, queue member |
| `Reopen` | done, failed, cancelled | `expectedVersion` | `status = open`; `completed_at = null`; `blocked` events on open, unclaimed dependents; `prerequisite_reopened` on claimed ones | Owner, holder of record, admin |
| `Cancel` | open | `expectedVersion` | `status = cancelled`; any claim released; run cancelled after commit | Owner, admin |
| `Edit` (`title?`, `body?`) | open, failed | `expectedVersion`; non-empty | Fields updated. A body change on a live agent claim is sent to the run as a queued follow-up after commit | Owner, holder, admin |
| `Move` (`queueId`) | open, failed | `expectedVersion`; target unarchived and visible to the actor; a live holder (or its via-person) may claim in the target | `queue_id` changed | Owner, admin |
| `AddDependency` (`prerequisiteId`) | open | both visible; no cycle (trigger); if the task has a live claim, the prerequisite must be done | edge inserted | Owner, holder, admin |
| `RemoveDependency` | open | edge exists | edge deleted; `unblocked` if now unblocked | Owner, holder, admin |
| `Note` (`text`, `toSlack`) | any | can see | `note` event. With a live agent claim, the text goes to the run with `RunControl.send` instead and the run transcript is the record | Anyone who can see the task |
| `Undo` (`seq`) | depends | the event at `seq` is undoable and `version` is still the version that event produced (or `fence` unchanged for claims) | applies the inverse command (Undo table) | The actor of the event |
| `LeaseLapsed` (system) | claim with `lease_until <= now()` | `fence = $f` | holder cleared; `fence + 1`; `lease_lapsed` event; run cancelled after commit | `TaskLeases` sweeper |

A rejected holder command whose fence is stale (lease lapsed, released, or superseded) is not an error the holder can fix. The service writes a `not_applied` event (`{fence, command, payload}`), returns `StaleClaim`, and the thread renders it as the Not applied card (03.4).

### Run outcomes

`runOutcome(run, keyStatus)` is pure. `TaskRuns` consumes run state changes for runs with a `task_id` and applies the result with the run's `task_fence`:

| Run reaches | Task command | Notes |
|---|---|---|
| `queued`, `working`, `needs_input` | none | Phase is derived. The heartbeat renews the lease |
| `review`, `done` | `Complete { result: { runId, pulls, summary } }` | Decision 5: `review` means the agent finished and its PR is the result |
| `failed`, key missing or `broken` | `Release`, event `agent_disconnected` | Not the task's fault, so it goes back to Ready (C8) |
| `failed`, otherwise | `Fail { reason: detail }` | |
| `cancelled`, by our own release, lapse or hand-off | none | The fence already moved, so a write would be Not applied anyway |
| `cancelled`, elsewhere (stopped in the vendor or from the run pane) | `Release` | Back to Ready |
| `undone` | `Reopen`, if the task is done and its `result.runId` is this run | Undo of a run reopens its task |

### Invariants

Every invariant below is checked by SQL after each fuzz step (`invariants.ts`), independently of the service code.

| # | Invariant | Precisely | Enforced by |
|---|---|---|---|
| I1 | At most one live claim per task | `count(holders) ≤ 1` holds by construction. Also `(lease_owner is null) = (lease_until is null) = (holder_kind is null)`, and `holder_kind = 'agent' ⇒ holder_run_id, via_user_id not null`, and `'person' ⇒ holder_user_id not null` | Columns + check constraints |
| I2 | A lapsed lease never wins a write | A holder write is applied only if `fence = $f and lease_until > now()` in the same `UPDATE`. Every applied holder event has `at < lease_until` as of that moment | Guarded `UPDATE`; `not_applied` events |
| I3 | Fences are monotonic | `fence` never decreases. Each `claimed`/`released`/`lease_lapsed`/`completed`/`failed`/`handed_off` event carries a fence greater than every earlier one for the task | `fence = fence + 1` only; a fuzz check over events |
| I4 | No dependency cycles | The edge graph per org is a DAG | Constraint trigger + advisory lock |
| I5 | Blocked iff a prerequisite isn't done | For open tasks with no live claim: `phase = Blocked ⇔ ∃ edge whose prerequisite has status ≠ done` (failed, open and cancelled all count as not done) | `taskPhase` is the only source. Nothing stores "blocked" |
| I6 | A claim needs every prerequisite done at commit | No `claimed` event is committed while a prerequisite's status ≠ done | `FOR SHARE` on prerequisites in `Claim` |
| I7 | Done is terminal until reopened | After `completed`, the next status-changing event for the task is `reopened`. Holder writes against a done task are Not applied | `status = 'open'` guard on holder commands |
| I8 | Status ≠ open ⇒ no claim | `check (status = 'open' or lease_owner is null)` | Check constraint |
| I9 | One run per claim | `unique (task_id, task_fence)` on `agent_runs`. A live agent claim older than `START_GRACE` has a run row | Unique index; `TaskLeases` start reconciliation |
| I10 | Slack can never be ahead of Avazal | Every Avazal post or edit in a bound thread is rendered from a committed `version`/`seq`: `task_slack_threads.synced_version ≤ tasks.version`, and each post maps to a committed `task_events.seq` or run event | `TaskSlack` reads only after commit; metadata on every post |
| I11 | Logs are gap-free | Per task, `task_events.seq` is `1..last_seq` with no gaps. `version` is monotonic | Row lock + `last_seq` bump, as in `RunLog` |
| I12 | Exactly once per request | `unique (organization_id, request_id)` on `task_events`. A replay returns the stored outcome. The same id with a different payload hash gets `RequestReused` | Unique index + `request_hash` |
| I13 | One task per Slack thread root and per schedule occurrence | `unique (organization_id, origin_key) where origin_key is not null` | Unique index |
| I14 | Tenancy | Every FK between tasks, queues, members, edges, runs and events is same-tenant | `sameTenant` |
| I15 | Bounded leases | `lease_until <= lease_renewed_at + interval '24 hours'` | Check constraint |
| I16 | One row per task, one task per row | `task_list_rows` has pk `task_id` and `unique (queue_id, row_id)`, and its task's `queue_id` is the binding's queue | Keys + same-tenant FK + a check in the move path (moving a task out of a list-bound queue tombstones its row link) |
| I17 | Slack Lists can never be ahead of Avazal | A row is written only from a committed task: `task_list_rows.synced_version ≤ tasks.version`, and every value Avazal writes equals `listCells` of the version recorded with it | `TaskListSync` reads after commit; Slack fuzz |
| I18 | Mirrors never echo | Every applied event whose `actor.via` is `slack` or `slack_list` traces to a person's action in Slack, never to a card, post or row Avazal wrote. Each surface's `synced_version` moves on its own | Bot-message adoption in `TaskInbox`; the `cells` diff and anchor adoption in `TaskListSync`; Slack fuzz |

## Schema and migrations

One migration ships in TQ-1 (lease kit) and one in TQ-3 (everything else for tasks, including the Slack tables and the trigger columns). TQ-5 to TQ-9 then run in parallel without fighting over the drizzle journal. Migration numbers are taken at merge time (today's last is `0103_brain_links.sql`).

### TQ-1: lease kit

- `packages/db/src/lease.ts`: `leaseColumns()` (`lease_owner text`, `lease_until timestamptz`, `lease_renewed_at timestamptz`, `fence bigint not null default 0`), and `claimLease`, `renewLease`, `releaseLease` over any table with those columns. All three take `LeaseClock.now` (live: `sql\`now()\``; test: a literal from `TestClock`), use `FOR UPDATE SKIP LOCKED` for sweeping claims, and return the new fence.
- `agent_runs` gains `fence` and `lease_renewed_at`. `RunStore.claim/renew/release` go through the kit, and `renew` now also requires `lease_until > now()`.
- `work_completion` keeps its own lease until TQ-10a deletes the table. Moving it first would be work thrown away.

### TQ-3: tasks

```sql
alter table work_item rename to tasks;
alter table tasks
  alter column source_provider drop not null, … (the four source_* columns),
  add column number integer, add column queue_id text, add column owner_user_id text, add column created_by text not null,
  add column title bytea, add column body bytea,                                    -- sealed
  add column status text not null default 'open', add column origin bytea, add column origin_key text,
  add column version integer not null default 1, add column last_seq integer not null default 0,
  add column holder_kind text, add column holder_user_id text, add column holder_run_id text, add column via_user_id text,
  add column fence bigint not null default 0, add column lease_owner text, add column lease_until timestamptz, add column lease_renewed_at timestamptz,
  add column result jsonb, add column completed_at timestamptz,
  add column created_at timestamptz not null, add column updated_at timestamptz not null;
-- backfill number with row_number() over (partition by organization_id order by key_number), then set not null
```

| Constraint or index | Purpose |
|---|---|
| `tasks_number_key unique (organization_id, number)` | `#n` per org |
| `tasks_origin_key unique (organization_id, origin_key) where origin_key is not null` | I13 |
| `tasks_kind_check check (queue_id is not null or source_provider is not null)` | A row is a queue task or a legacy list sidecar. Binding a list adopts its sidecars (Slack List sync), and TQ-10b drops the `source_*` columns and this check |
| `oneOf tasks_status_check`, `oneOf tasks_holder_kind_check` | Literals from `TaskStatus.literals` and `Holder` tags |
| `tasks_claim_shape check` | I1 |
| `tasks_claim_open check (status = 'open' or lease_owner is null)` | I8 |
| `tasks_lease_bound check` | I15 |
| `tasks_done_shape check ((status = 'done') = (completed_at is not null))` | |
| `tasks_fence_check check (fence >= 0)`, `tasks_version_check check (version >= 1)` | |
| `sameTenant` to `task_queues`, `member` (owner, creator, holder, via) and `agent_runs` (`holder_run_id`) | I14 |
| `tasks_queue_open_idx (organization_id, queue_id, status, number)` | Open lists and counts |
| `tasks_done_idx (organization_id, completed_at desc, number desc) where status in ('done','cancelled')` | Done tab keyset |
| `tasks_lease_idx (lease_until) where lease_owner is not null` | Sweeper `nextDue` |
| `tasks_holder_idx (organization_id, via_user_id) where lease_owner is not null`, `(organization_id, holder_user_id) where …` | Mine tab; member removal |

| Table | Columns | Constraints |
|---|---|---|
| `task_counters` | `organization_id` pk, `last_number int` | |
| `task_queues` | `id tq_`, `organization_id`, `name` sealed, `name_key` (blind index), `access`, `created_by`, `channel_conversation_id`, `channel_workspace_external_id`, `channel_state` (the channel binding; the list binding is its `task_list_bindings` row), `archived_at`, `created_at`, `updated_at` | `unique (organization_id, name_key) where archived_at is null`; `oneOf` access and channel state; the three channel columns are null together. Each surface binds and unbinds on its own, so a queue has neither, either or both |
| `task_queue_members` | `queue_id`, `organization_id`, `user_id`, `added_by`, `added_at` | pk `(queue_id, user_id)`; same-tenant to `member` (removal cascades) |
| `task_dependencies` | as above | pk, self-check, same-tenant FKs, acyclic trigger, index `(prerequisite_id)` |
| `task_events` | `task_id`, `organization_id`, `seq`, `kind`, `actor` jsonb (person, agent or system), `fence`, `request_id`, `request_hash`, `at`, `payload` sealed | pk `(task_id, seq)`; `unique (organization_id, request_id) where request_id is not null`; `oneOf` kind; index `(organization_id, at)` for the notice producer |
| `task_slack_threads` | `task_id` pk, `organization_id`, `workspace_external_id`, `conversation_id`, `thread_ts`, `card_ts`, `card_pending_key`, `synced_version`, `synced_seq`, `state` (`active \| paused`), `pause_reason`, `fence`, `lease_owner`, `lease_until`, `lease_renewed_at` (lease kit, one syncer per task), `due_at` | index `(due_at) where state = 'active'` |
| `task_slack_posts` | `task_id`, `seq`, `source` (`task_event \| run_event`), `key`, `ts`, `state` (`pending \| posted \| failed`), `attempts` | pk `(task_id, key)` |
| `task_list_bindings` | `queue_id` pk, `organization_id`, `workspace_external_id`, `list_id`, `comment_conversation_id`, `binder_user_id`, `mapping` jsonb (`ListMapping`), `columns` sealed (the list's column snapshot as `TaskField[]`), `state` (`importing \| active \| paused`), `pause_reason`, `read_due_at`, `last_read_at`, `poll_due_at`, `write_due_at`, lease kit columns (one syncer per list) | `unique (organization_id, workspace_external_id, list_id)`; same-tenant to `task_queues` and `member` (binder); `oneOf` state and reason; index `(least(read_due_at, poll_due_at, write_due_at)) where state <> 'paused'` |
| `task_list_rows` | `task_id` pk, `organization_id`, `queue_id`, `row_id`, `cells` sealed (last mapped values seen in or written to Slack), `extras` sealed (unmapped columns as `FieldValue`s), `slack_updated_at`, `synced_version`, `state` (`linked \| creating \| deleted`), `create_key`, `attempts` | `unique (queue_id, row_id) where row_id is not null`; same-tenant to `tasks` and `task_list_bindings` (cascade on unbind); index `(queue_id, synced_version)`, which the writer joins to `tasks` to find rows with `tasks.version > synced_version` |
| `agent_runs` | + `task_id`, `task_fence` | `unique (task_id, task_fence) where task_id is not null`; FK to `tasks` on delete set null |
| `triggers` | + `kind text not null default 'message'`, `schedule jsonb`, `queue_id`, `next_run_at`, `last_fired_at`; `when` becomes nullable | `check ((kind = 'message') = (when is not null))`, `check ((kind = 'schedule') = (schedule is not null and queue_id is not null))`; `triggers_due_idx (next_run_at) where kind = 'schedule' and enabled` |

`task_events.kind` is one of: created, edited, moved, claimed, released, handed_off, lease_lapsed, agent_disconnected, start_failed, completed, failed, retried, reopened, cancelled, dependency_added, dependency_removed, blocked, unblocked, prerequisite_reopened, note, not_applied, slack_source_edited, slack_source_deleted, slack_paused, slack_resumed, slack_list_refused, slack_list_overridden, slack_row_deleted, undone. Edits that arrive from a Slack List and apply are ordinary events (`claimed`, `completed`, `edited`, …) whose `actor` carries `via: "slack_list"` (or `"slack"` for the channel) and the surface's label, so the work log can say "Tom ticked #812 in Roadmap".

The trigger names `task_dependencies_acyclic` and the error code it raises (`P0001` with `DETAIL` `task_dependency_cycle`) live in `packages/db/src/schema/tasks/dependencies.sql.ts` beside the Drizzle table, and the migration includes them verbatim.

## API and services

### HTTP

Contracts are in `packages/schema/src/tasks/tasks-api.ts` and `queues-api.ts`, in the style of `AgentRunsApi`, with `Authentication` middleware. Handlers are thin and live in `apps/server/src/routes/tasks/`.

| Endpoint | Payload → success | Errors |
|---|---|---|
| `GET /v1/tasks` | `TasksQuery { view: open \| mine \| done, queueId?, q?, cursor?, limit ≤ 100 }` → `TaskPage { groups: { phase, count }[], rows: TaskRow[], cursor }` | `QueueNotFound` |
| `GET /v1/tasks/:taskId` | → `TaskDetail { task: TaskView, events: TaskEvent[], runs: TaskRun[] }` (runs = claim history with fence intervals) | `TaskNotFound` |
| `POST /v1/tasks` | `TaskDraft { requestId, queueId, title, body, dependsOn, startWith?: Me \| AgentPick, source?: ChatThread }` → `TaskView` 201 | `QueueNotFound`, `QueueArchived`, `TaskNotFound`, `DependencyCycle`, `AgentUnavailable`, `RequestReused` |
| `POST /v1/tasks/:taskId/commands` | `TaskCommand` → `TaskView` | `TaskNotFound`, `AlreadyClaimed { holder, leaseUntil }`, `StaleClaim { fence }`, `TaskBlocked { waitsFor }`, `VersionConflict { task }`, `TaskFinished`, `TaskInProgress`, `DependencyCycle { path }`, `HolderCantFollow`, `QueueArchived`, `AgentUnavailable`, `NotUndoable`, `RequestReused`, `Forbidden` |
| `GET /v1/tasks/events` | SSE of `TaskHint { taskId, version, queueId }` through `hintStream`, resumable, with `resync` on reconnect | |
| `GET /v1/task-queues`, `POST`, `PUT /:queueId`, `PUT/DELETE /:queueId/members/:userId`, `PUT /:queueId/archived` | queue CRUD | `QueueNotFound`, `QueueNameTaken`, `ReleaseRequired { claims }`, `Forbidden` |
| `PUT /v1/task-queues/:queueId/slack`, `DELETE /:queueId/slack/:surface` (`channel \| list`) | `QueueSlackDraft = Channel { conversationId } \| List { listId, mapping } \| NewList { conversationId }` (`NewList` creates a Slack List from the queue). Each variant sets or replaces only its own surface, and `DELETE` unbinds one → `TaskQueue` | `ChannelMorePublic`, `ListBound { queueId }`, `ListTooLarge { rows }`, `ListNotWritable`, `MappingInvalid { role }`, `SlackNotConnected`, `Forbidden` |
| `GET /v1/task-queues/slack-lists/:listId/preview` | → `ListPreview { title, rows, columns: TaskField[], suggested: ListMapping, unmapped: TaskField[] }` for the bind dialog | `ListNotFound`, `ListTooLarge`, `SlackNotConnected` |
| `POST /v1/work/items/:taskId/development/checks/retry` | `{ requestId, headSha }` → `WorkDevelopment` (GitHub checks) | `ChecksNotRetryable { reason }`, `GithubPermissionPending`, `StaleHead` |
| `POST /dev/tasks/:taskId/lapse`, `POST /dev/clock` | Dev and e2e only (registered by `apps/server/src/dev`), for lease and schedule time travel | |

**Idempotency.** `requestId` lives in the payload, not a header, so it travels through the outbox, retries, the fuzz runner and the Slack inbox the same way. Clients mint it per user intent: one click is one id, reused on retry. Server-originated commands use deterministic ids:

| Source | `requestId` |
|---|---|
| Run outcomes | `uuidv5(runId, "outcome:" + state)` |
| Lapse | `uuidv5(taskId, "lapse:" + fence)` |
| Slack mention | `uuidv5(conversationId, threadRootId)` |
| Slack List row imported or added in Slack | `uuidv5(listId, "row:" + rowId)` |
| Slack List cell edit | `uuidv5(listId, rowId + ":" + role + ":" + updatedTimestamp)`: one id per mapped role per row revision, so a duplicate `file_change`, a poll and a re-read of the same revision all replay |
| Slack List row deleted | `uuidv5(listId, "deleted:" + rowId)` |
| Slack List row comment | `uuidv5(listId, "comment:" + rowId + ":" + ts)` |
| Merge rule | `uuidv5(taskId, "merged:" + pullId)` |
| Schedule | `uuidv5(triggerId, occurrence)` |

A replay returns the current `TaskView` with `replayed: true` and writes nothing.

### Effect services

There is a new package, `packages/tasks`, like `packages/ambient`. It depends on `@avazal/agents`, `@avazal/chat`, `@avazal/chat-sync` and `@avazal/db`. Every exported method is an `Effect.fn("Service.method")`, with logs annotated by `taskId`, `queueId`, `organizationId` and `fence`. No title, body or prompt is ever logged.

| Service | File | Methods and notes |
|---|---|---|
| `TaskStore` | `repositories/task-store.ts` | `insert`, `load(id) FOR UPDATE`, `apply(transition)` (one guarded `UPDATE … RETURNING` per command, the event insert and `pg_notify` in one transaction), `page(query)` (keyset), `counts`, `events(id, after)`, `byRun(runId)` |
| `TaskQueues` | `services/task-queues.ts` | CRUD, membership, binding, archive. `access(member, queueId)` returns `{ see, claim, manage }` |
| `Tasks` | `services/tasks.ts` | `create(member, draft)`, `list`, `get`, `apply(member, taskId, command)`. Loads under lock, calls `decide`, persists through `TaskStore`, then hands after-commit effects to `TaskEffects` |
| `TaskEffects` | `services/task-effects.ts` | After commit: start or cancel runs (`RunControl.start` with `taskRunId`, `RunControl.cancel`), send follow-ups, nudge each linked Slack surface. Each effect is idempotent and also reconciled from durable state by `TaskLeases`, so losing the process between commit and effect loses nothing |
| `TaskLeases` | `services/task-leases.ts` | Scoped layer on `runWhenDue`. `nextDue` = min `lease_until`. Writes `LeaseLapsed`. Reconciles agent claims with no run after `START_GRACE` (30s), retrying the start once and then releasing with `start_failed` |
| `TaskRuns` | `services/task-runs.ts` | Consumes `RunFeed` state changes for runs with a `task_id`, applies `runOutcome` with the run's fence, and implements the `RunHeartbeat` port the watcher calls to renew |
| `TaskFeed` | `services/task-feed.ts` | `listenChannels(['tasks'])` → `PubSub.sliding(1024)` → `hintStream`. Resyncs on reconnect, as `RunFeed` does |
| `TaskNotices` | `services/task-notices.ts` | A `Notices` producer step over `task_events` (recipients below) |
| `TaskSlack` | `slack/task-slack.ts` | The card and posts, one syncer per task through the lease kit |
| `TaskInbox` | `slack/task-inbox.ts` | Consumes `chat_events` with the `AgentInbox` cursor: mentions, the "Create task" message action, replies in bound threads, and source edits and deletes |
| `TaskListSync` | `slack/list/task-list-sync.ts` | Scoped layer on `runWhenDue` (`nextDue` = min of each binding's read, poll and write due times). One syncer per list through the lease kit. Each cycle reads the list, applies `rowCommands` through `Tasks.apply`, then writes back `listCells` for rows behind their task's version (Slack List sync) |
| `SlackListPort` | port in `packages/tasks/src/ports/slack-list-port.ts`, implemented in `packages/slack/src/provider/lists/slack-list-port.ts` | `read(listId) → { columns, rows }` (all pages), `write(listId, cells)` (≤100 cells a call, across rows), `create(listId, cells)`, `findCreated(listId, { anchorUrl, title }, since)`, `createList(title, columns, conversationId)`. Built from `makeListReads` and the list writes in `slack-surfaces.ts`, acting as the binder's Slack session (decision 17) |
| `ScheduleTicker` | `packages/ambient/src/services/dispatch/schedule-ticker.ts` | Scoped layer on `runWhenDue` (`nextDue` = min `next_run_at`). Creates occurrences through the `TaskCreator` port, which `Tasks` implements |

Ports keep the package graph acyclic. `packages/agents` defines `RunHeartbeat` (as it defines `RunReplies`), `packages/ambient` defines `TaskCreator` (also used by the ambient list tool), `packages/tasks` defines `SlackListPort`, and the first two are read with `Effect.serviceOption` so the watcher and the ticker run without tasks in tests.

### Live updates

The write transaction calls `pg_notify('tasks', json {organizationId, taskId, version})`. `TaskFeed` fans out hints. The web holds one `shareConnection("tasks:" + org)` and, for each hint, refetches `taskQuery(id)` and the affected list page. Cache writes compare `version` and drop anything older, so out-of-order hints, a slow response or a second tab can't roll a task back. A lost LISTEN connection becomes `resync`, and clients refetch the visible pages. Hints carry no content, so visibility is enforced by the refetch.

## Slack sync

### Binding

- A queue may bind to one Slack channel, and also to one Slack List (decision 20, Slack List sync). A private queue may bind only to a private channel (`ChannelMorePublic` otherwise).
- A task gets a `task_slack_threads` row in two cases:
  - It was created from a Slack message. The thread is that message's thread.
  - It was created in a bound queue any other way: in Avazal, by a schedule, or from a row added in the bound list. Avazal posts a new root card in the bound channel, and that becomes the thread. Tasks that already exist when the channel is bound get no card (Channel and list together).
- A task created from a message in an unbound channel still binds to that message's thread. That is the existing "keep work in the thread it came from" rule.
- **Unbind** deletes the binding and the `task_slack_threads` rows in that channel. Cards stay as last rendered, and tasks and any list binding are untouched.

### Inbound (Slack → Avazal)

| Slack event | Task effect |
|---|---|
| Avazal app mention in a channel bound to a queue (decision 12), or the "Create task" message action in Avazal on any message | `Create` with `origin: Slack`, `origin_key = slack:<conversationId>:<threadRoot>`. A second mention in the same thread replies "Already tracked as #851" through the card and creates nothing |
| Reply in a bound thread, `ts` after the binding | A `Note` from the author (shown in the thread). It is also forwarded to the live run with `RunControl.send` only when the author is the task owner, the claim's via-person, or mentions the agent persona. That is the `agent-orchestration.md` follow-up rule, which guards against prompt injection |
| Reply edited | The note's payload is replaced (`edited` mark). A message already sent to the run isn't re-sent |
| Reply deleted | The note is tombstoned |
| Source message edited | `slack_source_edited` event with the new text. Task body unchanged. The owner sees "Use new text", which is an undoable `Edit` |
| Source message deleted | `slack_source_deleted`. Body unchanged. The origin link shows "Deleted in Slack" |
| Bot's own card or post arriving | Adopted: fills a missing `card_ts` or `task_slack_posts.ts` from `metadata.event_payload.key` (exactly-once repair) |

Dedupe and ordering:

- `chat_delivery` drops duplicate deliveries.
- `TaskInbox` dedupes again by `conversationId:messageId:editedAt`, using the bounded `seen` list in its cursor.
- `mergeMessage` already orders edits, and a delete tombstone blocks later content.
- A reply that arrives before its root is held until the root's row exists. It comes from the same `chat_events` stream, so the reconcile path delivers it later.
- A dropped event is recovered by the existing history reconcile, which upserts the message and appends to `chat_events`. That is why `TaskInbox` reads `chat_events` and not the live-only `MessageArrivals` port.

### Outbound (Avazal → Slack)

`TaskSlack.sync(taskId)` runs under the binding's lease (one syncer per task). It is nudged by `TaskEffects` and run-transcript changes, throttled to once per 3s per task like `RunSlack`, and swept by `due_at`:

1. Read the committed task, its run transcript and unposted events, all after commit.
2. **Card.** Render `taskCard(task, phase, run)` (`packages/schema/src/tasks/task-card.ts`, sharing the step and result helpers in `describe.ts`). Then:
   - No `card_ts`: post it with `metadata { event_type: "avazal_task", event_payload: { taskId, key: "card" } }`. Record `card_pending_key` before the call and the `ts` after it.
   - Otherwise: `chat.update` in place. It always renders the latest state, so reordered or coalesced syncs converge.
   - Set `synced_version`.
3. **Posts**, in `seq` order, each only if its author still holds the claim (fence check at post time) or it is a person's note with `toSlack`:
   - Agent text (`TextDone`) is posted as the agent persona ("Devin via Tom"), falling back to the requester as `RunSlack` does.
   - Avazal notes are posted as their author.
   - The completion line is posted as Avazal.
   - Each post has `metadata.key = <seq or run event key>` and a `task_slack_posts` row (`pending` → `posted`).
4. **Ambiguous outcome** (`OutcomeUnknown`, timeout, crash before recording): before retrying, read the thread's replies and adopt a bot message whose `metadata.key` matches. The post is never sent twice.

Failure handling:

| Slack answer | Binding |
|---|---|
| `ratelimited` / 429 beyond the wire's `maxWait` | `due_at = now + retryAfter`. Nothing is lost: the next sync renders the latest state, and pending posts keep their order |
| `not_in_channel` | paused `bot_removed`. The queue header and the details pane show "Slack paused" with "Add Avazal to #support" |
| `is_archived` / `channel_archive` refetch | paused `channel_archived`. Unarchive resumes with a full card refresh |
| `channel_not_found` / `ConversationRemoved` | paused `channel_deleted` |
| `thread_not_found` / root gone with no replies | paused `thread_deleted`. ⋯ offers "Post to Slack again" (a new root in the bound channel) |
| `message_not_found` on `chat.update` (a person deleted the card) | `card_ts` cleared and paused `card_deleted`. It is never reposted automatically. ⋯ offers "Post to Slack again" |
| `app_uninstalled`, `tokens_revoked`, `AuthRevoked` | Every binding in the workspace is paused `disconnected`. Bindings store external ids with no FK into chat tables, so they survive `ChatDeletion.deleteWorkspace` and resume after reconnect |
| A private queue's channel turns public | paused `channel_public` |

Pausing never touches task state. A paused binding posts nothing, so I10 holds trivially. Resuming re-renders the card from the current version and posts only events after `synced_seq`. Notes from the pause window are summarised as one "N updates in Avazal" line rather than replayed.

### Replies decision

Board 06.2 shows Avazal replies in the Slack thread. `agent-native.md` decided that "thread replies to a live run stay in Avazal". For tasks the board wins (decision 2). The composer's Slack chip (06.2, "support") defaults on for tasks with a binding and sends the reply both to the run and to the thread. Runs with no task keep the agent-native rule.

## Slack List sync

A queue can bind to one Slack List, on its own or alongside a channel (decision 20). The list's rows and the queue's tasks are then the same tasks: every task in the queue has exactly one row, and every row exactly one task (I16). Avazal holds the tasks. The list holds a rendering of them, plus any columns Avazal doesn't model, which stay in Slack.

### Binding

- **Who.** A queue manager with a connected Slack account who can edit the list (`ListNotWritable` otherwise). They become the **binder**, and the sync reads and writes as their Slack session, the way every list call works today (decision 17). Slack Lists exist only on paid Slack plans, so on a free plan the picker is empty.
- **Where.** Queue settings ("Sync with a Slack List": pick a list, or "Create a list", which is `NewList`). Also a Slack List opened in a conversation in Avazal, which offers "Sync this list with a queue": a new queue named after the list, or an existing unbound queue.
- **Mapping.** `GET /v1/task-queues/slack-lists/:listId/preview` returns the columns, the row count and `suggestMapping(columns)`:
  - the primary column is Title;
  - `todo_completed` is Done;
  - `todo_assignee` is Assignee;
  - a status-variant select is Status, with each option's `ChoiceGroup` (backlog, todo, doing, done, canceled);
  - a text column named "Description" or "Notes" is Description;
  - a link column named "Avazal" is the anchor.

  The binder can change each role. Every other column is listed as "Stays in Slack". Title is required, and so is Done or Status (`MappingInvalid`), or the list couldn't show what's done.
- **Limits.** At most 1,000 rows, counting the rows the binding will create for tasks already in the queue, the same 10 pages of 100 that `slack-list-reads.ts` reads today (`ListTooLarge`). One queue per list (`ListBound`). A private queue may bind only to a list that isn't shared with the whole workspace (`files.info` `is_public`, `ListMorePublic` otherwise), the same rule as channels.
- **Import.** Binding sets `state = importing`. The syncer reads every row and runs one `Create` per row, with `origin: SlackList`, `origin_key = slack-list:<listId>:<rowId>`, and the row's creator as owner (the binder when the creator has no Avazal member). Done rows import as done. A legacy `work_item` whose `source_*` names this list and row is **adopted** instead: it gains `queue_id`, a number, title and status, so its PR links and documents carry over. Tasks already in the queue get rows. Then `state = active`.
- **Unbind** deletes the binding and its `task_list_rows`. Tasks, the list and any channel binding are left as they are.

### Field mapping

```ts
ListMapping = { title: ColumnId, done: NullOr(ColumnId), assignee: NullOr(ColumnId), description: NullOr(ColumnId), anchor: NullOr(ColumnId),
                status: NullOr({ column: ColumnId, options: Record<ChoiceGroup, NullOr(OptionId)> }) }
```

| Task | Slack column | Avazal → Slack (`listCells`) | Slack → Avazal (`rowCommands`) |
|---|---|---|---|
| Title | Primary column (rich text) | One plain text section | `Edit { title }` with the text flattened (mentions as names). A formatting-only change isn't a change |
| Body | Description (optional text column) | Plain text | `Edit { body }`. With no column, the body exists only in Avazal |
| Done or not | Done (checkbox) | Ticked when the status is done or cancelled | Ticked on an open task: `Complete`. Unticked on a done or cancelled task: `Reopen` |
| Phase | Status (optional select) | Ready, Blocked, Failed → the `todo` option. Starting, Running, Held, Needs you → `doing`. Done → `done`. Cancelled → `canceled`, or `done` if the list has none | To a `done` option: `Complete`. To `canceled`: `Cancel`. From done or canceled to `todo` or `backlog`: `Reopen`. Anything else (`doing`, or `todo` on an open task) issues nothing and the cell is rewritten from the phase. Claims come from Assignee |
| Claim | Assignee (person column) | The person holder, or an agent's via-person. Empty when unclaimed. Agents aren't Slack users, so the agent shows only in Avazal | Set to the editor: `Claim { as: Me }`. Set to another member: `Claim { as: Person }` when unclaimed (owner or admin, decision 18), or `HandOff { to: Person }` when claimed (holder, owner or admin). Cleared: `Release`. More than one person: refused, because a task has one holder |
| Link | Anchor (optional link column, always on lists Avazal creates) | The task's URL, `https://www.avazal.com/o/task_<id>`, labelled `#812` | Never read, except to adopt rows (exactly-once create) |
| Due date, priority, every other column | Not mapped ("Stays in Slack") | Never written. Rows Avazal creates leave them empty | Stored as `FieldValue`s in `task_list_rows.extras` (decoded by the existing codecs) and shown read-only in the details pane's "In Slack" section, with "Edit in Slack". Due dates and priorities join the mapping when tasks gain them (Later) |
| Notes | The row's comment thread | Nothing (decision 17) | Read with the existing `taskCommentsSince` in each sync cycle, because the list's comment channel isn't a conversation Avazal mirrors. Each new comment is a `Note` (`requestId` per comment), forwarded to a live run under the S12 rule |
| Dependencies, result, PRs | None | Nothing | Nothing |

The row depends only on the task and its claim, and every phase change that alters a Slack value also bumps `version`. Run-state changes inside `doing` don't, so they never cost a Slack write.

### Who wins

Avazal is authoritative, as with the channel binding: Slack can lag but never lead (I17). An edit in the list is a request that Avazal may refuse.

1. **One path.** Every Slack change becomes a `TaskCommand`, applied by `Tasks.apply` under the task's row lock with the editor's rights and the `expectedVersion` (and, for a person holder, the live `fence`) read under that lock. `decide` is the only judge, so the fence and version model covers the list with no rule of its own. A lapsed holder's tick is refused like any late write.
2. **Diff against Slack, not the task.** Changes are found per mapped role by comparing the row with `task_list_rows.cells`, the last values Slack showed. A value Avazal hasn't written yet is never mistaken for a Slack edit.
3. **Same role, both sides.** If the task changed since the last write (`version > synced_version`) and its rendered value for that role differs from `cells`, Avazal wins: no command, a `slack_list_overridden` event ("Tom's change in Slack was replaced: Codex completed #812"), and the cell is rewritten. Different roles changed on each side both apply.
4. **Refused.** A refusal (`AlreadyClaimed`, `TaskInProgress`, `TaskBlocked`, `Forbidden`, no member) writes `slack_list_refused` with the reason ("Tom unticked #812 in Slack. It's done by Claude, so it was ticked again"), and the cell is rewritten. The editor is notified if they're a member.
5. **New rows.** Anyone who can edit the list may add a row, and it becomes a task owned by its creator, or by the binder with "Added in Slack by Tom" when the creator has no member. List access is the gate for adding, as the binder chose to sync that list. Every other change needs the editor's own rights.

### Slack → Avazal (ingest)

- **Triggers.**
  - `file_change` for a bound list. `CanvasChanges.changed` gains one step: when `fileId` is a bound list, set `read_due_at = now + 5s` and add the `editorId` to a bounded list on the binding. Slack sends the event once to each connected member who can see the list, and `chat_delivery` dedupe plus the 5s debounce turn a burst into one read.
  - A poll, `poll_due_at = last_read_at + 5 min`, for every active binding, because Slack can drop a `file_change` and nothing else would catch it.
- **No cache.** The 30s `ListReads` cache isn't used, because it holds stale reads for the old tab. The sync reads fresh through `SlackListPort.read` and becomes the only reader, so the cache and its list invalidation go in TQ-10b. Canvases keep `CanvasActivity`.
- **Read.** `files.info` for the columns: a changed column set updates `task_list_bindings.columns` and re-checks the mapping. Then every `items.list` page, with rows processed in `updated_timestamp` order:
  - An unknown row id is a new row: `Create` with the row `requestId`.
  - A linked row with `updated_timestamp > slack_updated_at` is decoded with the codecs. `rowCommands` returns its commands in a fixed role order (status, then assignee, then title, then description), so "unticked and reassigned" applies as `Reopen`, then `Claim`. Each carries the per-role, per-revision `requestId`.
  - A linked row that's missing is a deleted row (below).

  After the row's commands commit, `cells`, `extras` and `slack_updated_at` are stored. A crash in between re-reads the same revision and replays the same ids, so nothing applies twice.
- **Who edited.** Rows carry no editor. The sync uses the list's `last_edited_by` column when it has one, otherwise the debounce window's single `editorId` when exactly one person edited. Otherwise the edit is unattributed, has no rights, and is refused and reverted ("An edit in Slack couldn't be matched to a person", decision 23). Lists Avazal creates (`NewList`) include a "Last edited by" column. A Slack user maps to a member through the existing chat member link.

### Avazal → Slack (write-back)

- **Trigger.** Every committed change to a task in a list-bound queue sets `write_due_at = now + 1s`, from the same after-commit hook that nudges `TaskSlack`. `TaskLeases` reconciles a lost nudge from durable state (rows behind their task's version).
- **Cycle.** The syncer holds the binding's lease and runs the ingest step first, so Slack edits are judged before they could be overwritten. Then:
  1. Select rows whose task has `version > synced_version`, and tasks in the queue with no row.
  2. Render `listCells(task, mapping)`, compare with `cells`, and keep only the cells that changed.
  3. Send them in `items.update` calls of up to 100 cells across rows. Cell values are absolute, so a retry after `OutcomeUnknown` sends the same values and converges, with no adoption needed. Then store `cells` and `synced_version`.
  4. For a task with no row: set `state = creating` and `attempts + 1`, call `items.create` with its cells and the anchor, then store `row_id` and `state = linked`. After `OutcomeUnknown`, a timeout or a crash in `creating`, call `findCreated` before any retry. It adopts the row whose anchor is the task's URL, or, with no anchor column, the one row the binder created since the attempt with the same title and no link. The create is retried only if none is found, so each task gets one row.
- **Echo.** Slack sends `file_change` for Avazal's own write too. The next read finds values equal to `cells` and issues nothing.
- **Done and cancelled** tasks keep their rows, ticked, as done rows are today. **Moving** a task out of a list-bound queue deletes its row (`items.delete`), and moving one in creates a row. Undo moves it back.

### Channel and list together

A queue bound to both keeps one `tasks` row per task, with at most one link per surface: a `task_slack_threads` row and a `task_list_rows` row, each keyed on `task_id`. Neither link refers to the other, and each binding pauses, resumes and unbinds on its own.

- **In.** Both surfaces feed the one command path: `TaskInbox` and `TaskListSync` each turn a person's Slack action into a `TaskCommand` that `Tasks.apply` judges under the row lock, with the editor's rights and fence. The channel can only create tasks and add notes. It never sets a title, status or claim, so the list's "Who wins" rules are the only field-conflict rules, and they treat a change that came through the channel like any other Avazal change.
- **Out.** The after-commit hook nudges each linked surface once: `TaskSlack.sync(taskId)` for the thread, and `write_due_at` on the list binding. Each surface converges from its own `synced_version`, so one that is paused or rate-limited never holds the other back, and `TaskLeases` reconciles a lost nudge for either from durable state.
- **Exactly once per surface.** The thread uses `card_pending_key`, `task_slack_posts (task_id, key)` and adoption by `metadata.key`. The row uses `create_key` with `findCreated`, and absolute cell values. One committed version is one card render and one row write, however often either is retried.
- **No echo.** A mirror write never becomes a command (I18). The card's echo stops in `TaskInbox`, which adopts the bot's own card and posts and never applies them (Inbound table). The row's echo stops in the `cells` diff (Echo, above), and an unknown row whose anchor is a task's URL, or that `findCreated` matches to a `creating` row, is adopted, never created. So a list edit updates the card once, and a mention creates one row, with nothing coming back.
- **Created on the other surface.**

  | Created from | Thread | Row |
  |---|---|---|
  | A mention or "Create task" in the bound channel | That message's thread | A new row |
  | "Create task" on a message in another channel | That message's thread | A new row |
  | A row added in the list after binding | A new root card in the bound channel | That row |
  | Avazal, a schedule or the ambient list tool | A new root card | A new row |
  | Moved in from another queue | Its thread, if it has one (Q3) | A new row (L20) |
  | Already in the queue, or imported, when a surface is bound | None (Backfill) | A new or adopted row at import |

- **Notes stay where they're written.** Thread replies and row comments both become task notes in Avazal, and neither is copied to the other surface. Avazal can't post in row comments (decision 17, and `commentOnTask` is deleted). Copying a row comment into the channel would publish it to channel members who may not have the list. State changes a note causes, such as the run completing, mirror to both.
- **Backfill.** Binding a list to a queue that has tasks gives each task a row during `importing`, at tier 3's pace (about 50 rows a minute), within the 1,000-row limit. Binding a channel posts nothing for tasks that already exist, including those the list import created, because `chat.postMessage` is limited to about one message a second per channel and a backlog would flood it. Only tasks created after the channel is bound get a root card. An older task can get one from ⋯ "Post to Slack", which reuses "Post to Slack again".
- **Conflicts across surfaces.** Two changes to one task, one from each surface, serialise on the task's row lock in commit order, and `version` records that order. The first to commit wins in Avazal, and the second is judged against the new state: a list edit to a role Avazal changed is overridden (L3), and a refused command is reverted (L5). Both surfaces then render the final version. The card is redrawn in place with `chat.update`, and the row's cells are rewritten if they differ.
- **Binder lost.** The list pauses `binder_lost` (L15), and the channel keeps syncing on the bot token. After "Take over sync", the write-back creates rows for tasks created in the meantime, and a full read applies list edits made during the pause.

### Rate limits

- Every call goes through the wire's per-method budget (`tiers.ts`) and `chat_rate_budget`. `files.info` and `items.list` are tier 2 (about 20 a minute per workspace), and `items.update` and `items.create` are tier 3 (about 50 a minute).
- A full read of a 1,000-row list is 11 calls. A list reads at most once per 15s from `file_change`, plus one poll per 5 minutes, and only one list per workspace reads at a time, so a workspace with ten busy lists stays inside tier 2.
- Writes batch up to 100 cells across rows per call, at most one write call per list per second. A burst of 300 task changes is three calls.
- A queue bound to both spends the chat and list budgets independently. `chat_rate_budgets` keys each bucket by tier and method (`tiers.ts`), and each surface has its own due time, so a 429 on one surface defers only that surface.
- `ratelimited` beyond the wire's `maxWait` sets `read_due_at` or `write_due_at` to `now + retryAfter`. Nothing is lost: the next write renders the latest versions, and the next read sees the latest rows. Avazal state never waits on Slack.

### Deleted rows, lists and lost access

| In Slack | Binding | Tasks |
|---|---|---|
| A row is deleted | Stays | An open, unclaimed task is cancelled as the deleter, if attributed and allowed (undoable, and Reopen adds the row back). A claimed or done task, or one the deleter can't cancel, stays, with `slack_row_deleted`, its row link marked `deleted`, and "Deleted in Slack" with "Add back to Slack" in the details pane (decision 19). A thread, if the task has one, keeps syncing either way |
| The list is deleted or trashed (`file_deleted`, `list_not_found`) | Paused `list_deleted`, with "Create a new list" (`NewList`, which writes every task as a row) | Untouched |
| The binder loses access, leaves the org, or disconnects Slack | Paused `binder_lost`. Any queue manager who can edit the list can "Take over sync" and becomes the binder | Untouched |
| The binder's access drops to read-only | Paused `list_read_only`. Reads stop too, because a refused edit couldn't be reverted | Untouched |
| The app is uninstalled or its tokens are revoked | Paused `disconnected` with every binding in the workspace (as S8) | Untouched |
| A mapped column is deleted or changes type | That role is unmapped, and the binding pauses `mapping_broken` until the binder picks another column. Title can't break, because Slack won't delete the primary column | Untouched |
| A status option is deleted | Its groups fall back as in the mapping table. With no done option and no Done column left, `mapping_broken` | Untouched |
| The list is shared with the whole workspace while bound to a private queue | Paused `list_public` (as Q5) | Untouched |
| The list grows past 1,000 rows | Paused `list_too_large` | Untouched |
| The queue is archived | Existing rows keep updating. New rows wait until the queue is unarchived | Untouched |

Pausing never touches a task. Resuming reads the whole list, applies edits made during the pause through the normal diff (with Avazal winning where both sides changed), and then rewrites rows that are behind.

### What the sync keeps, reshapes and deletes

| Code today | After |
|---|---|
| The column codecs and decoders (`packages/slack/src/mapping/tasks/{task-codecs,task-decoders,task-refs,tasks}.ts`), `list-values.ts`, `list-schema.ts` | Kept. They decode rows into `FieldValue`s and encode cells (`slackCell`) for `listCells`. `list-schema.ts` builds the schema for `NewList` |
| `FieldType`, `FieldValue`, `TaskField`, `ChoiceGroup` (`packages/schema/src/tasks/tasks.ts`) | Kept, moved to `packages/schema/src/tasks/fields.ts`: Linear uses them, and extras and the column snapshot are stored as them |
| `slack-list-reads.ts` and the list writes in `slack-surfaces.ts` | Reshaped into `SlackListPort` (`packages/slack/src/provider/lists/`). Rows past the cap are no longer dropped silently: a list over 1,000 rows is `ListTooLarge` |
| `task-comments.ts` and `slack-task-comments.ts` (`commentChannel`, `commentThread`, `taskCommentsSince`) | Kept as `TaskListSync`'s reader for row comments. `commentOnTask` is deleted, because Avazal doesn't post there |
| `work_item.source_*` and `work_item_source_unique` | Adopted at bind time, then dropped in TQ-10b (`data-loss.json`) |
| The merge rule (`merge_enabled`, `merge_revision`, `merge_actor_id`, `merge_enabled_at`, `merge_baseline`) and `work-merge-observer.ts` | Reshaped. The columns stay on `tasks` (`merge_baseline` loses `fieldId`), and the observer issues `Complete` with the merge-rule `requestId` instead of writing a `work_completion` row (decision 22) |
| `work_completion`, `work-completion-{worker,lease,jobs,store,source}.ts`, `completion_version`, `/v1/work/items/:id/completion`, web `use-task-completion.ts` and `work-completion.ts` | Deleted in TQ-10a. Ticking the list is the write-back's job, and completing is `Complete` |
| `ListReads` and its list branch of `CanvasActivity` | Deleted in TQ-10b |
| `ChatSurfaces.tasks/createTask/updateTask/deleteTask`, `ChatSession.tasks/createTask/updateTask/deleteTask/commentOnTask/taskComments*`, the list routes (`tasks`, `createTask`, `updateTask`, `taskComments`, `taskCommentThread`, `commentOnTask`, `taskView`, `saveTaskView`) and their fakes | Deleted in TQ-10b. `SlackListPort` is the one way to Slack Lists, and the tasks API is the one way for the UI |
| `TaskSourceRef.SlackList`, `ListView`, the sheet's `TaskView`, `TaskCapabilities`, `list-views.ts`, `list-view-writes.ts`, `list-view-filters.ts` | Deleted in TQ-10b. Queue tabs, search and filters replace per-list views. `TaskSource` folds into `LinearTaskSource`, its last user |
| `AmbientEffects.createTask` | Reshaped to `TaskCreator.create` in the list's queue ("That list isn't synced with a queue" when unbound). Its `ObjectRef.ChatList` link resolves to the task through `task_list_rows`. Triggers v2's `List` route (`triggers-v2.md`) calls it, so it follows the reshape |
| The list tab (`tasks-tab.tsx`, `use-tasks-tab.ts`) and the generic table, cells and pane | The tab renders the bound queue's `QueueTable`, or "Sync this list with a queue" when unbound. The generic parts follow the Reuse map |
| `components/tasks/{board,new-item,comments,menus,views}`, the field-type cells, `apps/web/src/tasks/{views,filters,fields,new-item,links}` and the list hooks in `apps/web/src/tasks/api/` | Deleted in TQ-10b, except what the Reuse map moves. Todo specs `42`–`47` are ported to `70`–`80` or removed |

## GitHub checks

Boards 04.2 ("Checks 3 of 5") and 04.3 ("Retry checks") ship in the first release (decision 14). The count comes from GitHub, and retry asks GitHub to re-run what failed.

### GitHub App permission change

An installation token can't change an App's permissions, so this needs Charlie in GitHub's App settings. The repo has no App manifest today, so TQ-11 adds `infra/github/app-manifest.json` (GitHub's manifest format: `default_permissions`, `default_events`, `hook_attributes`) as the record of what the App declares, next to `infra/slack/manifest.*.yml`. A test decodes it and asserts it covers `REQUIRED_GITHUB_PERMISSIONS`, the constant the server checks installations against.

| Permission | Today (inferred from the calls the server makes) | After | Why |
|---|---|---|---|
| Metadata | Read | Read | Unchanged |
| Contents | Read | Read | Unchanged (branches, compare) |
| Pull requests | Read | Read | Unchanged |
| **Checks** | Unknown, probably none | **Read and write** | Read: `GET /repos/{o}/{r}/commits/{sha}/check-runs` and `/check-suites` for the count, and the `check_run` and `check_suite` webhooks, which need at least Checks read. Write: `POST /repos/{o}/{r}/check-suites/{id}/rerequest` for suites from third-party CI apps |
| **Actions** | None | **Read and write** | Read: `GET /repos/{o}/{r}/actions/runs?check_suite_id={id}` to find the workflow run behind a GitHub Actions suite. Write: `POST /repos/{o}/{r}/actions/runs/{run_id}/rerun-failed-jobs`, because Actions suites are re-run through the Actions API |
| **Commit statuses** | None | **Read** | `GET /repos/{o}/{r}/commits/{sha}/status`, so CI that reports statuses rather than checks counts toward "3 of 5" (decision 21) |

Webhook events to subscribe to: **Check run**, **Check suite** and **Status**, keeping Pull request, Pull request review, Push and Delete. `workflow_run` isn't needed, because Actions suites also arrive as `check_suite`. The server adds `status` to `repoEvents` in `github-reconciliation.ts`.

Steps that need Charlie:

1. GitHub → Settings → Developer settings → GitHub Apps → the Avazal App (`GITHUB_APP_SLUG`) → Permissions & events. Set Checks to Read and write, Actions to Read and write and Commit statuses to Read. Tick Check run, Check suite and Status. Save.
2. GitHub then asks every installation to accept the new permissions. For each org that installed the App, an owner opens the org's Settings → GitHub Apps → Avazal → "Review request" and accepts. Until then, that installation's tokens and webhooks keep the old permissions.
3. Nothing changes in Avazal's config: the App id, private key and webhook secret stay the same.

TQ-11 reads `permissions` from `GET /app/installations/{id}` (extending `Installation` in `github-app.ts`) and stores it on `github_installation`, refreshed on the `installation` `new_permissions_accepted` delivery. While an installation lacks Checks read, the count is hidden, admins see "Accept new GitHub permissions" in the GitHub settings card, and Retry checks is unavailable (`GithubPermissionPending`).

### Count and retry

- **Summary.** `WorkPull` (`packages/schema/src/tasks/work-development.ts`) gains `checks: NullOr({ headSha, total, passed, failed, pending, suites: { id, app, conclusion, url, retry: "actions" \| "checks" \| null }[] })`. `refresh` in `github-reconciliation.ts` fills it for the selected pull's head commit from the check-runs list (paged) and the combined status. It always reads the whole state, never adds up webhook deltas, so out-of-order deliveries converge. The existing deliveries for `check_run`, `check_suite` and `status` trigger the refresh.
- **Retry.** `POST /v1/work/items/:taskId/development/checks/retry { requestId, headSha }` re-runs every failed suite on that head. Suites from the `github-actions` app go through `rerun-failed-jobs`, and the rest through `check-suites/{id}/rerequest`. Commit statuses can't be re-run through the API, so a failure that's only a status shows "Open in GitHub". `StaleHead` if the head moved. The button is disabled while any suite is queued or in progress, and the `requestId` makes a double click one retry.
- **Task view.** `TaskResult.pulls` already projects `WorkPull`, so the count shows in the PR part with no task change.

## Schedules

- **Next run.** `nextOccurrence(schedule, after)` builds the local date-time in `schedule.timeZone` and resolves it with `DateTime.makeZoned(…, { disambiguation: "compatible" })`. A local time that doesn't exist (spring forward, 02:30) moves forward by the gap (03:30). An ambiguous local time (fall back, 01:30) takes the first instance, and the second never fires. The time zone is stored on the schedule, set from the owner's profile at creation and editable, so a later profile change doesn't move it. The editor shows it ("9:00 · Europe/London").
- **Ticker.** `ScheduleTicker` claims due schedules with `FOR UPDATE SKIP LOCKED where kind = 'schedule' and enabled and paused is null and next_run_at <= now()`. In one transaction per schedule, it:
  1. Decides the occurrence (missed-run policy below).
  2. Applies the overlap policy.
  3. Calls `TaskCreator.create` with `origin_key = schedule:<triggerId>:<occurrence ISO>` and `startWith = trigger.agent` (claimed as the owner, so it shows "Codex via Charlie").
  4. Sets `last_fired_at` and `next_run_at = nextOccurrence(schedule, max(occurrence, now))`.

  Two tickers, a retry or a restart can't create a second task for an occurrence (I13).
- **Overlap** (decision 11). If the last task this schedule created is still open, the occurrence is skipped with a history row "Skipped · #797 still open". No task is created and nothing counts toward the cap.
- **Missed runs** (decision 10). After downtime, only the most recent missed occurrence fires, and only if it's less than 6h late. Older ones are recorded as "Missed". There is no backfill, in line with Guardrail 6 of `triggers.md`.
- **Pause and resume.** `paused` reuses `TriggerPause` and gains reasons `queue_unavailable` (queue archived or the owner lost access) and `daily_limit` (shared with message triggers: one cap of 20 per trigger per day). `key_broken` is board 07.4. Resume recomputes `next_run_at` from now, so a paused schedule never replays its backlog. History shows the paused span.
- **Editing** recomputes `next_run_at`. Tasks already created are unaffected.
- **History** (07.3) is `GET /v1/agents/runs?origin=trigger&triggerId` joined to tasks, plus skipped and missed rows from a `trigger_occurrences` view over `task_events` and the ticker's `skipped` log. Skipped and missed occurrences are written as `task_events` of kind `note` on no task. Rather than add a table, the ticker writes them to the existing `ambient` receipts (`receipt-store.ts`) with `kind: schedule_skipped | schedule_missed`.

## UI build plan

All of it lives in the Agents space (`/agents`), which already has a rail tile, tab group and sidebar, and a bound Slack List's tab in a conversation shows the same queue table. Data and logic go in `apps/web/src/tasks/` (replacing the Slack List hooks there in TQ-10b), and components in `apps/web/src/components/tasks/`. Fixtures for every board state are at `/dev/tasks?board=<artboard>`, folded from a recorded command script through `decide`, so fixtures and production share one reducer.

### Board → components

| Board | Built from (existing) | New (small) |
|---|---|---|
| Sidebar (every board) | `AgentsSidebar`, `SidebarItem`, `run-section.tsx` (Needs you, Running), `agents-sidebar-head.tsx` | `TasksNav` (Tasks, Schedules, with counts), `QueueList` (`#`, padlock and Slack glyphs as in `ChannelRowIcon`). No Workflows row |
| 01.1 Queue, hovered row | `TableToolbar` (Tabs Open / Mine / Done with counts, Search, Filter, Action "New task" with the `T` key) over `DataTable` with `Group` blocks; `AgentLabel` for "Claude via Charlie"; `RunStateMark`; hover actions with `actionsReveal="hover"` | `TaskStateCell` (attention dot + question, run step, dashed ring + `#ids`, failed cross), `LeaseCell` (`LeaseBar` + countdown from `use-now.ts`), `ClaimButton` (split `Button` + `DropdownMenu`) |
| 01.2 Selected, details pane | `SidePane`, `pane-row.tsx`, `pane-section.tsx`, `run-card` (agent-native) in its compact variant | `TaskPaneHeader` ("Task 3 of 11", ↑ ↓), `TaskRefRow` (Needed by, Depends on) |
| 01.3 Keyboard, next row | The table's selection and keys (`use-sheet-keys.ts`, `use-task-selection.ts`, moved to `DataTable` as a generic hook) | Keys: ↑ ↓ / J K move, ↵ open, C claim, ⇧C claim menu, T new task, ⌫ cancel with undo |
| 01.4 Done, with PRs | The same table, Done tab, groups Today / Earlier this week / Older (collapsed, paged); `RunChip`, `pull-request-part.tsx` | `ResultCell` |
| 02.1 New task | `dialog-frame`, the compose card from `TriggerEditor`, `Pill` pickers, `kbd` | `NewTaskDialog`: title, body, Queue pill, "Start with" agent pill (optional claim on create, decision 13), Depends on token input with `SuggestionMenu` |
| 02.2 Who can claim | Not built (superseded) | See Board gaps |
| 03.1 Claim menu | `DropdownMenu` rows with `AgentMark`, "via you", Yourself, disabled rows with a `Tooltip` reason | `claim-choices.ts`: pure, from `CredentialView[]` and queue access. Reuses the ordering in `agent-choices.ts` |
| 03.2 Claimed, lease running | `run-header.tsx` (pane header + state pill), `user-part.tsx` (request bubble), `milestone-row.tsx` (work log), `run-card`, `text-part.tsx`, `RunComposer` ("Reply to Claude…") | `TaskThread` (merges task events and the transcripts of the task's runs by time), `WorkLogRow` registry `Record<TaskEventKind, Component>` |
| 03.3 Two claims race | `toast` with action | |
| 03.4 Lease ran out, late write | `TaskThread` | `NotAppliedCard` (crossed circle, "Not applied", what it sent) |
| 03.5 Release | `run-menu.tsx` pattern (`DropdownMenu`) | Items: Release to the queue, Hand to someone else (`SuggestionMenu` of people and agents), Move…, Cancel task, Copy link |
| 04.1 Run steps | `step-list.tsx`, `live-step.tsx` inside `run-card` | |
| 04.2 PR open, checks running | `pane-pull-request.tsx`, `pull-request-part.tsx` | `ChecksCount` ("Checks 3 of 5", from `WorkPull.checks`), TQ-11 |
| 04.3 Checks failed, retry | Same | "Retry checks" button with the disabled and "Open in GitHub" states, TQ-11 |
| 04.4 Done | `run-outcome.tsx` | |
| 05.1 Needs you | `question-part.tsx`, `use-answer-keys.ts` (1–9) | |
| 05.2 Answered inline | `question-part.tsx` answered state ("Answered by") | |
| 05.3 Blocked, prerequisite failed | `RunComposer` in note mode ("Write a note…") | `BlockedCard` (prerequisite row + "Reopen #831", the only action) |
| 05.4 Dependency chain | `SidePane` | `DependencyChain` (vertical rail of `TaskRefRow`s, "This task" marker) |
| 06.1 Started in Slack | The queue table filtered by queue (`/agents?queue=`); docked Slack thread pane (`use-docked-thread.ts`); object chips | `task` object kind + `TaskChip` (the run-chip shape: state mark, `#851`, title, agent mark) for the card in Avazal's own view of the thread |
| 06.2 Replies both ways | `RunComposer` + composer chips | `SlackChip` toggle ("support") in the composer footer |
| 06.3 Done, posted back | Same | |
| Slack List bound (Board gaps 32–39) | The queue table, `SidePane`, `pane-section.tsx`, `DropdownMenu` pickers, `dialog-frame`, the existing list picker and the read-only formatting of `FieldValue` from today's cells | `ListBindDialog` (list, mapping per role, "Stays in Slack" list, row count), `InSlackSection` (extras, "Edit in Slack"), the list tab's bound and unbound states, list paused states in the queue header and pane |
| GitHub settings card and checks variants (Board gap 40) | `github-card.tsx` | "Accept new GitHub permissions" row |
| 07.1 Schedules | The triggers list (`TableToolbar` + `DataTable`, `Switch`, `AgentPill`, `TriggerPausedStatus`) filtered to `kind = schedule` | `RepeatsPill`, `NextRunCell` |
| 07.2 Set up | `TriggerEditor` (TanStack Form over the `schedule` variant of `TriggerDraft`) | `ScheduleWhen` (Repeats + at + time zone), `QueuePill` (shared with New task) |
| 07.3 History | Trigger History table (`history-query.ts` with `RunsQuery`) | Columns #, Result, Claimed by, Ran; skipped and missed rows |
| 07.4 Paused, key revoked | `TriggerPausedStatus` + Reconnect (existing connect dialog) | |
| 08.1–08.3 Notifications | `activity-screen.tsx`, `activity-tabs.tsx`, `list/*` | `task` `ActivityKind` row (agent mark, title, unread dot). Opening it shows `TaskThread` in the main panel |
| 09.1 Loading | The real table under `SkeletonScope` with placeholder rows at loaded geometry (`skeleton-cells.tsx`) | |
| 09.2 Empty | `EmptyState` (tasks glyph, "No open tasks"), New task stays | |
| 09.3 Error | `EmptyState` + "Try again" (`chip`), New task hidden | |

Data hooks in `apps/web/src/tasks/`: `tasks-api.ts` (the `TasksApi` client), `task-queries.ts` (`tasksQuery`, `taskQuery`, `queuesQuery`), `use-task-command.ts` (one mutation for every command, optimistic through `decide`, rollback on refusal, `requestId` per intent), `use-task-events.ts` (`shareConnection`), `task-notices.ts`, `claim-choices.ts`, `use-undo-toast.ts`.

### Merged or deleted to stay DRY

| Today | After |
|---|---|
| Slack List task model: the live-read list (`TaskSourceRef.SlackList`, `ListView`, list routes, `ChatSurfaces` task methods, `ListReads`), `work_completion` and its workers, and the Slack-List-only web components | Reshaped into the Slack List sync: the codecs, list reads and writes, comment reader, merge rule and generic UI are kept or reshaped, and the rest is deleted in TQ-10a and TQ-10b (table in Slack List sync). `knip` proves nothing is left, and no `coverage.md` debt row is needed, because lists keep working in Avazal |
| `work_item` + `WorkItemId` + `WorkItem` | `tasks` + `TaskId` + `TaskView` (TQ-3, a mechanical rename) |
| Two lease implementations (run watcher, work completion) | One kit: TQ-1 moves the run watcher onto it, and TQ-10a deletes the work-completion lease with its table |
| `RunSlack` posting a run card into a task's thread | Skips runs with a `task_id`. `TaskSlack` posts one card per thread |
| Run notices (`RunSettled`, SA S4) notifying on task runs | Skips runs with a `taskId`. `TaskNotices` is the one source |
| Table selection and keys in `components/tasks/table` | A generic `DataTable` hook in `packages/ui` used by tasks and triggers |
| Generic cells (`skeleton-cells`, `priority-bars`, `title-text`) | Moved next to `DataTable` in `packages/ui` |
| New run in the Agents sidebar | The sidebar pencil opens New task (decision 13). `NewRunDialog` stays behind "Send to agent" and the composer |

## Edge-case catalogue

**Enforced** names the layer that guarantees the behaviour: DB (constraint, index, trigger, guarded statement), Service, or UI. Every **Test** is a named case in the file shown. `tasks.int` stands for `packages/tasks/tests/*.integration.test.ts`, and `fuzz` for the model-based suites below.

### Claims

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| C1 | Two actors claim the same Ready task at once | Exactly one claim commits (fence f+1). The other gets `AlreadyClaimed { holder, leaseUntil }`, and the UI shows "Devin claimed #806 first" with "Claim #839" (the next Ready task in that queue the viewer can claim) | DB: one conditional `UPDATE` with the row lock | `claims-race.int`: 50 concurrent claims, one winner, 49 `AlreadyClaimed`, one `claimed` event; fuzz `Race(Claim, Claim)`; e2e `72` race |
| C2 | Claim while the holder renews, at the lease boundary | The two serialise on the row. If renew commits first with `lease_until > now()`, the claim fails. If the lease has already lapsed by the database clock, the renew fails and the claim wins. Never both | DB: guarded statements + `now()` | `claims-race.int` with the `interleave` barrier: renew and claim at `lease_until ± 1ms` both ways |
| C3 | Lease expires mid-write (holder sends Complete after the lapse, before anyone re-claims) | Rejected `StaleClaim`, a `not_applied` event with the payload, the task stays open and Ready, and the late holder is notified (08.3) | DB guard + Service writes `not_applied` | `transitions.int` "complete after lapse is not applied"; fuzz |
| C4 | The holder's worker crashes | The run lease (60s) lapses, another worker takes the watch and keeps renewing the task lease. If no worker can follow it for 5 min, the task lease lapses, the task goes to Ready and the run is cancelled | Service (watcher + `TaskLeases`) | `task-runs.int`: kill watcher A, advance 61s → B renews; no watcher, advance 5m → `lease_lapsed` |
| C5 | The renewal loop dies while the stream lives | The watcher's existing `Fiber.await(renewing)` interrupts the stream and releases the run watch. The task heartbeat stops with it, so the outcome is C4 | Service | `task-runs.int` "renew fiber defect interrupts follow" |
| C6 | Clock skew between workers | No effect: every lease comparison uses `now()` in Postgres through the live `LeaseClock` | DB | `lease.int`: two runtimes whose Effect `Clock` differs by ±10 min share one live `LeaseClock`, and claim and renew outcomes are identical |
| C7 | "This Mac" goes offline mid-claim | Heartbeats stop and the lease lapses at 5 min, so the task goes to Ready. Writes after reconnect are Not applied. The desktop shows "Your claim on #828 ran out" with "Claim again", offered only if the task is still Ready | DB guard + desktop | `claims.int` with a `device` holder renewing through `Renew`; desktop e2e after AO-11 |
| C8 | Agent disconnected while holding (key removed or `broken`) | The run fails with a key reason and `runOutcome` returns `Release` (not `Fail`), event `agent_disconnected`. The task goes to Ready and the owner is notified | Service | `task-runs.int` "removed key releases, not fails" |
| C9 | A person claims over a live agent | Not allowed for ordinary members: `AlreadyClaimed`, with the Claim menu showing "Claude has it until 3:40". The owner or an admin uses Take over (`HandOff` to Me): fence+1, the run is cancelled after commit, and the old run's later writes are Not applied | DB guard + Service access | `claims.int` "member can't claim over agent", "owner takes over"; e2e `72` |
| C10 | Release and complete race | Both carry fence f, and the first to commit wins. If release wins, the completion is `not_applied`. If completion wins, release returns `TaskFinished` and the UI refetches Done | DB | `claims-race.int` both orders via `interleave`; fuzz `Race(Release, Complete)` |
| C11 | Double completion | The same `requestId` replays (same response, one event). A run `done` delivered twice is deduped by `RunLog` and then by the outcome `requestId`. Different requests with the old fence get `TaskFinished` and no event | DB unique `request_id` | `transitions.int` "duplicate complete"; fuzz `Duplicate(c)` |
| C12 | Stale write after a re-claim (fencing) | A (fence 3) lapses and B claims (fence 4). A writes with fence 3 and is rejected even though *a* lease is live | DB guard on `fence` | `claims.int` "superseded holder"; fuzz |
| C13 | Claim a blocked task, or a claim racing a prerequisite reopen | `TaskBlocked { waitsFor }`. The claim takes `FOR SHARE` on prerequisites and `Reopen` takes `FOR NO KEY UPDATE`, so they serialise and a claim never commits while a prerequisite is open | DB locks | `claims-race.int` "claim vs reopen prerequisite" both orders |
| C14 | The run can't start after the claim commits (vendor rejects) | A compensating `Release` with `start_failed { reason }`, fence+1. The row shows "Couldn't start · Retry" | Service | `task-runs.int` with the fake harness rejecting |
| C15 | API dies between the claim commit and the run start | `TaskLeases` finds an agent claim with no run after 30s, retries `RunControl.start` with the deterministic `taskRunId(taskId, fence)` (which converges), and releases with `start_failed` if that fails | Service | `task-runs.int` "start reconcile" |
| C16 | Claim in a private queue by a non-member | 404 `TaskNotFound` (existence isn't leaked). In a public archived queue, `QueueArchived` | Service access | `queues.int` |
| C17 | Claim as an agent with a key the claimant can't use (another member's personal key) | `AgentUnavailable`. The menu row is disabled with the reason | Service + UI | `claims.int`; e2e `72` 03.1 |
| C18 | Renew trying to run a lease past 24h from the last renewal | Rejected by the check constraint (programming error, alert) | DB check | `constraints.int` |
| C19 | A person holder idles for 24h | Lapses like any lease, notifies the holder and owner, task Ready | DB + sweeper | `claims.int` with `TestClock` |

### Dependencies

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| D1 | Cycle on add (self, direct, transitive, and two concurrent adds A→B ∥ B→A) | `DependencyCycle { path }`. Of the concurrent pair exactly one commits. The picker marks looping tasks "Loop" | DB trigger + advisory lock; UI hint from the cached graph | `dependencies.int` all four; `claims-race.int` concurrent pair 100 rounds; fuzz |
| D2 | A prerequisite is cancelled (tasks are never hard-deleted outside org deletion, which cascades) | Dependents stay Blocked. The card shows "#831 cancelled" with Reopen #831 and Remove dependency | Derived phase | `dependencies.int` |
| D3 | Reopen cascades | Reopening a done prerequisite: open, unclaimed dependents become Blocked (`blocked` events). Claimed dependents keep running with `prerequisite_reopened`, and the via-person is notified. Done dependents are untouched. Nothing is cancelled automatically (decision 6) | Service + derived phase | `dependencies.int` "reopen cascade" |
| D4 | Diamond graph (D needs B and C, which need A) | A done unblocks B and C. D unblocks exactly once, when the last of B and C completes, even if both complete concurrently: completion locks dependents `FOR UPDATE` before re-evaluating, and `unblocked` is keyed `unblocked:<D>:<version>` | DB locks + key | `dependencies.int` diamond with concurrent completion via `interleave` |
| D5 | Many dependents unblock at once (fan-out 1,000) | One `insert … select` writes the `unblocked` events in the completing transaction. Notices are batched per recipient (N3). The transaction stays under 500 ms | DB + Service | `dependencies.int` "fan-out 1000" with a timing budget |
| D6 | A dependency on a task in a queue you can't see | You can't add one (not in the picker; the server returns `TaskNotFound`). Existing edges render as `TaskRef.Hidden` ("A task in a private queue" + phase). Blocking semantics are unchanged | Service redaction | `queues.int` "hidden prerequisite is redacted"; e2e `74` |
| D7 | Adding an unmet prerequisite to a claimed task | `TaskInProgress`. Release first, or pick a done task | Service guard | `dependencies.int` |
| D8 | Removing a dependency | Allowed. If the task is now unblocked, an `unblocked` event is written | Service | `dependencies.int` |
| D9 | A failed prerequisite | Dependents are Blocked with "#831 failed". Retry or Reopen unblocks them once #831 is done | Derived | `dependencies.int`; e2e `74` 05.3 |
| D10 | A cross-org edge | Impossible | DB same-tenant FK | `constraints.int` |

### Queues and access

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| Q1 | A queue is made private while non-members hold claims | `ReleaseRequired { claims }` unless the request confirms. On confirm, the change and the releases (runs cancelled after commit) happen in one transaction (decision 7). Non-member owners keep ownership but lose sight of the task | Service | `queues.int` |
| Q2 | A member is removed (from the queue or the org) while holding a claim | Their claims in that queue are released, event "Released: Tom left #security". Org removal (`MemberLifecycle`) does every queue and nulls ownership ("No owner") | Service hook | `queues.int`; `member-lifecycle.int` |
| Q3 | A claimed task is moved to another queue | Allowed if the holder (or via-person) may claim in the target, else `HolderCantFollow` with "Release and move". The Slack binding stays on its thread | Service guard | `transitions.int` |
| Q4 | A queue is archived | No new tasks or claims (`QueueArchived`). Live claims finish. Open tasks stay read-only with "Move…". Schedules targeting it pause `queue_unavailable`. The binding keeps updating existing cards but posts no new roots. Unarchiving restores it | Service | `queues.int` |
| Q5 | A private queue is bound to a public channel, or the channel later turns public | `ChannelMorePublic` at bind time. A later change pauses the binding `channel_public` | Service | `queues.int`, `slack-sync.int` |
| Q6 | The last member leaves a private queue | The queue stays. Org admins can manage it and add members | Service | `queues.int` |
| Q7 | Two queues with the same name | `QueueNameTaken` among unarchived queues | DB unique on blind index | `constraints.int` |

### Editing and undo

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| E1 | A task is edited while running | Title updates. A body change is sent to the live run as a queued follow-up ("The task description changed: …"), logged, and the Slack card updates | Service (`TaskEffects`) | `transitions.int` "edit while running forwards" |
| E2 | Two tabs or two people edit at once | `expectedVersion`: the loser gets `VersionConflict { task }`, and the editor shows the newer text while keeping the draft | DB version guard + UI | `transitions.int`; e2e `79` multi-tab |
| E3 | Undo, per action (table below) | One endpoint (`Undo { seq }`). The inverse applies only if nothing changed since. Otherwise `NotUndoable` and the toast says "Can't undo: #812 changed" | Service | `undo.int`, one case per row |

| Action | Undo applies | Guard |
|---|---|---|
| Create | `Cancel` | `version` unchanged |
| Claim (person) | `Release` | `fence` unchanged |
| Claim (agent) | `Release` + run cancel | `fence` unchanged |
| Release | `Claim` as the previous holder (an agent gets a new run) | Task still Ready, and `fence` = the release's fence |
| Hand off | `HandOff` back | `fence` unchanged |
| Complete (person) | `Reopen` | `version` unchanged |
| Cancel | `Reopen` | `version` unchanged |
| Reopen | Back to the previous status | `version` unchanged, no claim since |
| Retry | `Fail` back, with the run cancelled | `fence` unchanged |
| Edit | The previous title and body | `version` unchanged |
| Move | Move back | `version` unchanged; the actor can still post in the source |
| Add or remove dependency | The inverse | Edge state unchanged |
| Answer an ask | The existing run undo (`undoStep`), only where the harness supports it | As today |
| Agent completion, lapse, run outcomes | Not undoable. Use Reopen | |

### Slack

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| S1 | Duplicate event | `chat_delivery` drops it, `TaskInbox` dedupes it, and the deterministic `requestId`s make any reprocessing a no-op: one task, one note, one follow-up | DB uniques | `slack-sync.int`; Slack fuzz `duplicate` |
| S2 | Reordered events (edit before message, reply before root, delete before message) | `mergeMessage` orders edits, tombstones stick, and replies wait for their root via `chat_events`. Final state equals in-order delivery | Chat store + Service | Slack fuzz `reorder` |
| S3 | Source message edited | The task is unchanged, `slack_source_edited` is written, and the owner can "Use new text" | Service | `slack-sync.int`; e2e `75` |
| S4 | Source message deleted | The task is unchanged and the link reads "Deleted in Slack". The binding stays while the thread exists | Service | `slack-sync.int` |
| S5 | Thread deleted | Paused `thread_deleted`, with "Post to Slack again" | Service | `slack-sync.int` with the fake returning `thread_not_found` |
| S6 | Channel archived | Paused `channel_archived`. Unarchive resumes with a full refresh | Service | `slack-sync.int` |
| S7 | Bot removed from the channel | Paused `bot_removed`, and "Add Avazal to #support" in the queue header | Service | `slack-sync.int` with `not_in_channel` |
| S8 | Bot uninstalled or tokens revoked | Every binding in the workspace pauses `disconnected`. Tasks are untouched, and resume follows reconnect | Service | `slack-sync.int` with `app_uninstalled` |
| S9 | 429 rate limit | The wire retries within budget. Beyond that, `due_at = now + Retry-After`, and the next sync renders the latest state with posts in `seq` order. Avazal state never waits on Slack | Service | `slack-sync.int` with the fake's `RateLimit { calls }`; Slack fuzz |
| S10 | Ambiguous post (timeout after Slack accepted) | Adopted by `metadata.key` before any retry. Never posted twice | Service | `slack-sync.int` with the fake accepting and then failing the response |
| S11 | Card deleted by a person in Slack | `card_deleted`. Never reposted automatically | Service | `slack-sync.int` |
| S12 | A reply from someone outside the task's circle | Shown as a note. Not forwarded to the agent unless it mentions the agent | Service | `slack-sync.int` "injection guard" |
| S13 | An Avazal reply fails to post | The reply stays in Avazal with "Not sent to Slack · Retry" | Service + UI | `slack-sync.int`; e2e `75` |
| S14 | A stale run's text arrives after re-claim | Never posted to Slack (fence check at post time). Shown as Not applied in Avazal | Service | Slack fuzz invariant |
| S15 | A second mention in a tracked thread | No new task. The card replies "Already tracked as #851" | DB `origin_key` | `slack-sync.int` |

### Slack Lists

`list.int` stands for `packages/tasks/tests/slack-list-sync.integration.test.ts`, and `mapping` for `packages/schema/tests/tasks/list-mapping.test.ts`.

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| L1 | One edit, many `file_change`s (one per connected member), or a poll and a `file_change` for the same revision | One read, and each command once: the per-role, per-revision `requestId` replays | Debounce + DB unique `request_id` | `list.int` "duplicate change"; Slack fuzz `duplicate` |
| L2 | A `file_change` is dropped | The 5-minute poll applies the edit | Service | `list.int` with the fake dropping the event |
| L3 | The same field changed in Slack and in Avazal between syncs | Avazal wins: no command, `slack_list_overridden`, and the cell is rewritten | Pure `rowCommands` against `cells` and `synced_version` | `mapping` table cases; `list.int` "both sides change title" |
| L4 | Different fields changed on each side | Both apply, and the row ends with both | Pure | `mapping`; `list.int` |
| L5 | Done ticked in Slack on a task an agent holds, or by a person whose lease lapsed | Refused (`TaskInProgress` or `StaleClaim`), `slack_list_refused`, and the box is unticked again | `decide` + fence guard | `list.int` "tick on held task" |
| L6 | Assignee set to someone else by a member who isn't the owner, holder or an admin | Refused and reverted to the holder | Service access | `list.int` |
| L7 | Assignee set by the owner to a member who may claim | `Claim { as: Person }`, a 24h person lease for that member (decision 18) | Service access | `list.int`; `claims.int` "claim for a member" |
| L8 | Two people in the Assignee cell, or a Slack user with no member | Refused and reverted | Pure + Service | `mapping`; `list.int` |
| L9 | Two people edit within the debounce window and the list has no "Last edited by" column | Unattributed edits are refused and reverted with "An edit in Slack couldn't be matched to a person" (decision 23). With the column, each row is attributed | Service | `list.int` both ways |
| L10 | An edit by a Slack user who can't see a private queue | Refused and reverted. Nothing about the task is revealed in the refusal | Service access | `list.int` |
| L11 | A row added in Slack, read twice | One task, owned by the creator (or the binder, "Added in Slack by Tom") | DB `origin_key` | `list.int` |
| L12 | Avazal's `items.create` times out after Slack accepted it, with and without an anchor column | `findCreated` adopts the row before any retry. One row per task | Service | `list.int` with the fake's accept-then-time-out |
| L13 | A row deleted in Slack: unclaimed task, claimed task, done task | Unclaimed: cancelled as the deleter, with Undo re-adding the row. Claimed or done: kept with "Deleted in Slack" and "Add back to Slack" (decision 19) | Service | `list.int` three cases |
| L14 | The list is deleted | Paused `list_deleted`. Tasks untouched. "Create a new list" writes every task as a row | Service | `list.int` with `list_not_found` |
| L15 | The binder loses access, leaves the org or disconnects | Paused `binder_lost`, and "Take over sync" moves the binding to another manager, after which a full read applies edits made in between | Service | `list.int`; `member-lifecycle.int` |
| L16 | A mapped column is deleted or changes type, or a status option is deleted | `mapping_broken` until the binder remaps. The whole binding pauses, so nothing syncs half-mapped | Service | `list.int` |
| L17 | 429 on a read or a write | Deferred by `retryAfter`. No edit is lost, and the next write sends the latest values | Service + wire | `list.int` with the fake's `RateLimit`; Slack fuzz |
| L18 | A Slack edit lands after the syncer's read and before its write of the same cell | The write replaces it. That only happens when Avazal also changed that role, where Avazal wins anyway (L3) | Cycle order under the binding lease | Slack fuzz `interleave` |
| L19 | Avazal's own write echoes back as `file_change` | The read finds values equal to `cells` and issues nothing | Pure | `mapping` property; Slack fuzz invariant |
| L20 | A task moved out of, or into, a list-bound queue | Out: its row is deleted in Slack. In: a row is created. Undo moves it back | Service | `transitions.int` "move across list binding" |
| L21 | Two queues bind the same list, or a list over 1,000 rows | `ListBound`, `ListTooLarge`. A list that grows past the cap later pauses `list_too_large` | DB unique + Service | `queues.int` |
| L22 | A private queue bound to a list shared with the whole workspace | `ListMorePublic` at bind. A later change pauses `list_public` | Service | `queues.int`, `list.int` |
| L23 | Binding a list whose rows already have legacy `work_item` sidecars | The sidecars are adopted: same task id, PR links and documents kept, and no second task | DB `work_item_source_unique` + Service | `list.int` "adopt sidecar" |
| L24 | A crash after a row's commands commit and before its bookkeeping is stored | The next read replays the same ids, so nothing applies twice | DB unique `request_id` | `list.int` with an interrupt between commit and store |
| L25 | A row comment from someone outside the task's circle | Shown as a note, not forwarded to the agent unless it mentions it (S12) | Service | `list.int` "comment injection guard" |
| L26 | A PR linked by hand merges with the merge rule on | `Complete` with the merge-rule `requestId`, once, and the write-back ticks the row | DB unique `request_id` | `work.integration.test.ts` "merge completes the task" |

### Channel and list together

Every case runs on one queue bound to a channel and a list. Its `list.int` cases sit under "with a channel".

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| B1 | A mention in the bound channel | One task, its thread, and one row created by the write-back. The row's `file_change` issues nothing | DB `origin_key` + `cells` diff | `list.int` "mention gets a row" |
| B2 | A row added in the list | One task, one root card in the channel, and the card's own message event is adopted, not applied | DB `origin_key` + `metadata.key` adoption | `list.int` "row gets a card" |
| B3 | A list edit and a channel-caused change to the same task at once (Done ticked in the list while a thread reply makes the run complete, or a title edit in the list while the owner applies "Use new text") | Commit order on the row lock decides. The second is judged against the first: an overridden or refused list edit is reverted (L3, L5). Card and row both end at the final version | DB row lock + `decide` + `rowCommands` | `list.int` both orders via `interleave`; Slack fuzz `Interleave` |
| B4 | One surface paused or rate-limited while the other syncs | The other's card or row keeps updating on its own `synced_version`. The paused one catches up on resume from the latest version, with no replay | Per-surface bookkeeping and due times | `list.int` "channel paused, list syncs" and "list 429, card updates" |
| B5 | Unbinding one surface | Only that surface's binding and links go. The other keeps syncing every task | Service (`TaskQueues.unbind`), FK cascade per surface | `queues.int` "unbind one surface" |
| B6 | A row deleted while the thread remains | Decision 19 applies. A cancel redraws the card as Cancelled, and Undo reopens and re-adds the row. A kept task keeps its thread and shows "Deleted in Slack" on the row link only | Service | `list.int` "row deleted, thread stays" |
| B7 | A surface bound to a queue that already has tasks | List: every task gets a row during `importing`, refused with `ListTooLarge` past 1,000. Channel: no cards for existing or imported tasks, cards for every task created after binding, and "Post to Slack" for an older one | Service | `list.int` "backfill rows"; `slack-sync.int` "no channel backfill" |
| B8 | The binder leaves while the channel syncs | The list pauses `binder_lost` and the channel is unaffected. After "Take over sync", tasks created meanwhile get rows and list edits from the pause apply | Service + `MemberLifecycle` | `list.int`; `member-lifecycle.int` |
| B9 | A thread reply or a row comment | A note in Avazal, not copied to the other surface | Service | `list.int` "notes stay on their surface" |

### GitHub checks

`gh.int` stands for `apps/server/tests/github-checks.integration.test.ts`.

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| G1 | The installation hasn't accepted the new permissions | No count, admins see "Accept new GitHub permissions", and retry returns `GithubPermissionPending`. Accepting (`new_permissions_accepted`) shows the count on the next refresh | Service, from stored `permissions` | `gh.int`; `github-app.test.ts` decodes `permissions` |
| G2 | `check_run` deliveries arrive out of order or twice | The count equals GitHub's current state, because refresh reads the whole list | Service | `gh.int` with reordered deliveries |
| G3 | A new push moves the head | The count resets to the new head. Retry with the old `headSha` is `StaleHead` | Service | `gh.int` |
| G4 | A failed GitHub Actions suite and a failed third-party suite | `rerun-failed-jobs` for the first, `check-suites/{id}/rerequest` for the second | Service | `gh.int` with the GitHub fake recording both calls |
| G5 | GitHub refuses a re-run (403 or 422) | `ChecksNotRetryable`, and the button reads "Can't retry here · Open in GitHub" | Service + UI | `gh.int`; e2e `73` |
| G6 | Double click on Retry checks | One re-run per suite: the `requestId`, and the button disabled while any suite is queued | Service + UI | `gh.int`; e2e `73` |
| G7 | Failures only in commit statuses | Counted (decision 21) but not retryable: "Open in GitHub" | Service | `gh.int` |
| G8 | More than 100 check runs, or a PR from a fork | Paged reads. Reading by head commit covers forks, where `pull_requests` is empty | Service | `gh.int` |

### Schedules

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| H1 | An occurrence fires while the previous task is open | Skipped, with "Skipped · #797 still open" in History | Service | `schedule-ticker.int` |
| H2 | DST jump (spring forward and fall back, in `Europe/London`, `America/New_York`, `Australia/Lord_Howe` (30-min shift) and `Asia/Kolkata` (no DST)) | A gap shifts forward by its length. An overlap fires once. Daily occurrences are one per local day and strictly increasing | Pure `nextOccurrence` | `schedule.test.ts` property test over every day of 2026–2028 for those zones; table cases at the transitions |
| H3 | A paused schedule with a backlog | Resume fires nothing for the past. `next_run_at` is the next occurrence after now | Service | `schedule-ticker.int` |
| H4 | Downtime past one or more occurrences | The most recent fires once if it's under 6h late. The rest are recorded as Missed | Service | `schedule-ticker.int` with `TestClock` |
| H5 | Two tickers race | One task per occurrence | `SKIP LOCKED` + `origin_key` | `schedule-ticker.int` with two tickers |
| H6 | The owner changes their profile time zone | The schedule keeps its own time zone | Schema | `schedule.test.ts` |
| H7 | Key revoked | Paused `key_broken` (07.4), and Reconnect clears it | Existing trigger path | `schedule-ticker.int`; e2e `76` |
| H8 | Daily cap | Shared with message triggers. Reaching 20 pauses until the owner's midnight | `createWithin` | `schedule-ticker.int` |
| H9 | Target queue archived, or the owner loses access | Paused `queue_unavailable` | Service | `schedule-ticker.int` |
| H10 | Monthly on the 31st | Fires on the last day of shorter months | Pure | `schedule.test.ts` |
| H11 | Owner leaves the org | The schedule turns off (the existing `triggers.md` rule) | Service | `schedule-ticker.int` |

### Notifications and scale

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| N1 | Notice dedupe | Id `task:<taskId>:<seq>`. Replays, reconnects and two producers never notify twice (`rememberShown` + per-recipient id) | Service + client | `task-notices.int`; `notices` feed test |
| N2 | Fan-out | Recipients by event (table below). The actor is never notified of their own action. Visibility is re-checked when sending | Service | `task-notices.int` per row |
| N3 | Bursts (many dependents unblock, or a schedule creates several tasks) | The rail lists each task. Native notices coalesce per recipient to one "3 tasks are ready" when three or more arrive within 5s | Client `noticeAction` | `task-notices.test.ts` |
| N4 | Large queues (10k open, 100k done) | Keyset pagination (`number` within a group, `completed_at, number` for Done), counts from one aggregate on `tasks_queue_open_idx`, windowed rows (the existing table windowing). First page under 150 ms on the seeded 10k set | DB indexes | `tasks.int` perf budget; e2e `70` windowing |
| N5 | Ordering stability under live updates | The sort key is stable (group rank, then `number`), so a row moves only when its phase changes. The scroll anchor holds, with no layout shift | UI | e2e `70` with `layout-shift.ts` |
| N6 | The Needs you count | Equals the viewer's pending asks on visible tasks, and matches the rail badge | Derived | e2e `74` |

| Event | Notified |
|---|---|
| Run asks (Needs you) | The run's requester, the only person who can answer (`asks.ts`) |
| `completed`, `failed`, `start_failed` | Owner and via-person |
| `lease_lapsed`, `not_applied`, `agent_disconnected` | The lapsed claim's via-person or person holder (08.3) and the owner |
| `claimed` by someone other than the owner | Owner |
| `unblocked` | Each unblocked task's owner |
| `reopened`, `cancelled`, `prerequisite_reopened` | Owner, and the current holder or via-person |
| `slack_source_edited` | Owner |
| Schedule skipped, missed or paused | Trigger owner (pause uses the existing `trigger:<id>:paused:<since>` notice) |

### Infrastructure

| # | Case | Expected | Enforced | Test |
|---|---|---|---|---|
| X1 | The API restarts mid-transition | Each command is one transaction, so it's either all applied or not at all. After-commit effects (run start or cancel, follow-ups, Slack) are rebuilt from durable state by `TaskLeases` and `TaskSlack.due_at`, idempotently | DB txn + Service reconcile | `transitions.int` "crash after commit" (an interrupt injected between commit and effect) |
| X2 | Multi-tab and multi-device | Every response and hint carries `version`, and caches drop older versions. Optimistic updates roll back on refusal. Two tabs converge within 2s | Client cache rule | e2e `79` (two browser contexts, seeded random actions, then assert identical DOM state) |
| X3 | SSE drop and reconnect | `resync` triggers a refetch of visible pages, with no gaps | `TaskFeed` | `task-feed.int` "listen reconnect" |
| X4 | Old web against the new API mid-deploy | API changes are add-only, and new fields are optional on decode | Schema | `routes.test.ts` decode of the previous payloads |
| X5 | Org deleted | Cascades through every task table | DB FK cascade | `constraints.int` |

## Test plan

### Tooling (all existing)

- `bun test` everywhere. `packages/testing`'s `TestDatabase` runs on a real private Postgres (no Docker).
- `it.layer` with `TestContext`, so `TestClock` drives leases and schedules through the test `LeaseClock`. Not `it.live`, which skips `TestClock`.
- fast-check through `effect` (`FastCheck`, `Arbitrary.make(TaskCommand)`). No new dependency.
- Playwright hermetic stack (`bun run test:e2e`), with the fake harness and the Slack fake.
- Seeded UI fuzz kit (`apps/web/e2e/fuzz/rng.ts`).
- Paper parity (`apps/web/e2e/design/`, on Charlie's Mac).

### New shared test tools

| Tool | Where | What |
|---|---|---|
| `interleave` | `packages/testing/src/interleave.ts` | Runs two effects on separate pooled connections with `Deferred` barriers (`atBarrier("after-select")`), to force an exact transaction interleaving. Used by every `claims-race` case |
| `taskFixtures` | `packages/tasks/tests/support/tasks-test-live.ts` | Org, members, public and private queues, a fake-harness credential, and `lapse(taskId)` through the test `LeaseClock`. Built on `agents-test-live.ts` |
| Slack fake faults | `packages/fakes/src/slack/` | `deliver: { duplicate, reorderWindow, dropRate }` on emitted events, plus `failures` for `not_in_channel`, `is_archived`, `thread_not_found`, `message_not_found`, `channel_not_found`, and "accept then time out" for `chat.postMessage`. For lists: `file_change` duplicated per token holder or dropped, `list_not_found`, `access_denied`, read-only access, `ratelimited` on `items.list` and `items.update`, accept-then-time-out on `items.create`, a column deleted or retyped, a row deleted, an `is_public` flip, and `editAs(user, cells)` to play a person editing in Slack. Unit-tested in `packages/fakes/tests/slack/faults.test.ts` and `lists.test.ts` |
| GitHub fake checks | `apps/server/scripts/e2e/stack-github-fake.ts` | Check runs, check suites (Actions and third-party) and commit statuses per head commit, `rerequest` and `rerun-failed-jobs` recording each call, 403 and 422 refusals, and installation `permissions` with a pending-acceptance switch |

### Unit and property

- `packages/schema/tests/tasks/decide.test.ts`: a table per command × status × claim state × actor.
- `phase.test.ts`: every phase row.
- `run-outcome.test.ts`: every run state.
- `task-card.test.ts`: card text per phase.
- `list-mapping.test.ts`: `listCells` per phase and claim, `rowCommands` per role (the L3, L4 and L8 tables), and two fast-check properties. Round trip: `rowCommands(listCells(t), listCells(t))` is empty for any task (no echo, L19). Conflict: for any Slack edit `e` and Avazal change `a` to the same role, `rowCommands` issues nothing for that role and the next `listCells` renders `a`.
- `suggest-mapping.test.ts`: the suggested roles for the Slack To-do template, a blank list, and lists with several person or select columns.
- `packages/schema/tests/ambient/schedule.test.ts`: H2, H6 and H10 as fast-check properties (`numRuns: 500`), plus transition tables.

### DB-level concurrency (`packages/tasks/tests/claims-race.integration.test.ts`, `constraints.integration.test.ts`)

- N concurrent claims → one winner (N = 2, 10, 50).
- Claim vs renew at the boundary, both orders.
- Claim vs prerequisite reopen, both orders.
- Release vs complete, both orders.
- Diamond double-completion.
- Concurrent opposite edges, 100 rounds, never a cycle.
- Every check constraint rejects a direct SQL violation, which proves the database and not the service enforces it.

### Model-based fuzz: tasks (`packages/tasks/tests/fuzz/`)

| File | Holds |
|---|---|
| `model.ts` | The reference model, deliberately independent of `decide`, written from this plan's tables in about 200 lines of plain TypeScript. It holds a `Map` of tasks (`status`, `holder`, `fence`, `leaseUntil`, `queue`, `version`), edges, queue members, a clock, and the acceptance rule per command |
| `commands.ts` | fast-check `Command`s over the real services: `Create`, `Claim(me \| agent)`, `Renew`, `Advance(ms)` (time travel through `TestClock`), `Lapse` (sweeper tick), `Complete`, `Fail` (fake run fails), `RunDone` (fake run emits `done` through `RunStore.append`), `Retry`, `Reopen`, `Release`, `HandOff`, `Cancel`, `Edit`, `Move`, `AddDependency`, `RemoveDependency`, `ChangeAccess`, `RemoveMember`, `Bind(channel \| list)` and `Unbind(channel \| list)` (bookkeeping only, with the Slack fake behind both), `Undo`, `Duplicate(previous)` (resend the same `requestId`), and `Race(a, b)` (two commands concurrently through `Effect.all({ concurrency: 2 })`) |
| `actors.ts` | Four actors: two members of a private queue, one org member outside it, one admin. Each can claim as itself or as a fake-harness agent |
| `invariants.ts` | I1–I16 as SQL over the real tables, independent of the service, plus at most one thread and one row per task, and no link to a surface its queue isn't bound to |
| `tasks.fuzz.integration.test.ts` | `FastCheck.asyncModelRun` per sequence (length 1–60) |

After every command:

1. Run the command against the service and the model.
2. Compare acceptance: the same success or refusal tag.
3. Compare observable state: status, holder, fence, phase (through the list API) and group counts.
4. Assert every invariant in SQL.
5. For `Race(a, b)`, the service's result must equal the model's result for `a;b` or for `b;a`, and the test records which order happened.

- **Seeding:** `TASK_FUZZ_SEED` (default: random, printed on failure) and `TASK_FUZZ_RUNS` (default 40 to keep the integration tier fast; use 2,000 for a deep run in a cloud session). Failures print `{ seed, path }`, and `TASK_FUZZ_REPLAY='{"seed":…,"path":"…"}'` replays the exact case.
- **Shrinking:** fast-check shrinks the command sequence to the shortest failing one. The failing trace (commands, model state and DB state per step) is written to `packages/tasks/tests/fuzz/failures/<seed>.json` (git-ignored) so a reviewer can read it.
- **Isolation:** each run gets a fresh schema in the `TestDatabase` (a truncate between runs).

### Model-based fuzz: Slack (`packages/tasks/tests/fuzz/slack.fuzz.integration.test.ts`)

- **Commands:** the task commands above plus Slack events from the fake (thread replies by members and outsiders, edits and deletes of source, card and replies, channel archive and unarchive, bot removed, app uninstalled and reconnected), delivered with the fake's `duplicate`, `reorder` and `drop` faults. Slack API faults are injected too (429 with `Retry-After`, `OutcomeUnknown` after accept, `not_in_channel`, `message_not_found`), along with `Settle` (advance the clock past every `due_at` and drain `TaskSlack`, `TaskInbox` and `TaskListSync`).
- **Slack List commands**, against a queue bound to a channel and a list at once, plus a channel-only and a list-only queue in the same run: `ListEdit(actor, row, role, value)` through the fake's `editAs` (members, an outsider and an unmapped Slack user, each role including two assignees), `ListAddRow`, `ListDeleteRow`, `ListComment`, `ListDeleteColumn`, `ListDelete`, `ListShareWorkspace`, `BinderLeaves` and `TakeOverSync`, with `file_change` duplicated or dropped, `ratelimited` on reads and writes, and accept-then-time-out on `items.create`. `Interleave(ListEdit, TaskCommand)` makes a Slack edit land between the syncer's read and its write, and `Interleave(ListEdit, ThreadReply)` races the two surfaces on one task. `Bind(surface)` and `Unbind(surface)` on a queue with tasks exercise backfill, and `PauseSurface(surface)` and `RateLimit(surface)` hold one surface while the other syncs.
- **Invariants after every step:**
  - I10: the fake's card metadata `version` ≤ the task's `version`.
  - At most one live card per task.
  - At most one message per `metadata.key`.
  - A paused binding posts nothing.
  - No post from a stale fence.
  - I16 and I17: one row per task and one task per row, and `synced_version ≤ version`.
  - A paused list binding makes no Slack List call.
  - No Slack List edit applies twice (one event per `requestId`).
  - I18: every applied event with `actor.via` of `slack` or `slack_list` matches a person's action in the fake's log, so no mirror write came back as a command.
  - A paused or rate-limited surface never delays the other's `synced_version`.
- **After `Settle`:**
  - Every active binding's card text equals `taskCard` of the current task.
  - Every committed note with `toSlack` appears exactly once, in `seq` order.
  - The set of human replies forwarded to the run equals the distinct qualifying replies, including dropped events, which arrive through the fake's history reconcile.
  - Every row of an active list binding equals `listCells` of its task, so refused and overridden edits have been reverted.
  - Every task in a list-bound queue has a linked row, apart from those marked `deleted`.
  - In a queue bound to both, every task created after the channel was bound has exactly one live card, every other task has none unless "Post to Slack" ran, and card and row render the same version.
  - The fake's message log holds no row comment and the list holds no thread reply (B9).
  - Every accepted `ListEdit` left exactly the event the model predicts (the model applies the "Who wins" rules independently of `rowCommands`), and every refused one left `slack_list_refused` or `slack_list_overridden`.
- **Seeding and shrinking:** as above (`SLACK_FUZZ_SEED`, `SLACK_FUZZ_RUNS`).

### Integration suites (`packages/tasks/tests/`)

Each suite is named in the catalogue:

- `transitions.integration.test.ts`
- `claims.integration.test.ts`
- `dependencies.integration.test.ts`
- `queues.integration.test.ts`
- `undo.integration.test.ts`
- `task-runs.integration.test.ts` (fake harness end to end: claim → run → needs input → answer → done → task done)
- `task-feed.integration.test.ts`
- `task-notices.integration.test.ts`
- `slack-sync.integration.test.ts`
- `slack-list-sync.integration.test.ts`
- `apps/server/tests/github-checks.integration.test.ts`, and `work.integration.test.ts`, extended with the merge rule's `Complete`
- `packages/ambient/tests/schedule-ticker.integration.test.ts`
- `packages/db/tests/lease.integration.test.ts`
- `packages/agents/tests/run-watcher.integration.test.ts`, existing and extended with the heartbeat port

### End-to-end (cloud-e2e, hermetic tier)

Each spec runs on the hermetic stack (`bash scripts/cloud/setup.sh && bash scripts/cloud/session.sh`, then `bun run test:e2e -- <spec>`). The fake harness supplies agents, and the Slack fake supplies Slack. Time travel uses `POST /dev/tasks/:id/lapse` and `POST /dev/clock`. Every spec captures light and dark screenshots of each board state (`info.outputPath`) for the PR, asserts geometry for the rows and panes it touches, and checks for no layout shift with `layout-shift.ts`.

| Spec | Row | Flows |
|---|---|---|
| `70-tasks-queue.spec.ts` | 01 | Groups and counts, hover Claim, select → details pane, keyboard next row and open, Done tab with PR results and Older paging, windowing at 2k rows |
| `71-tasks-create.spec.ts` | 02 | New task with queue, Start with, Depends on; cycle shown as "Loop"; ⌘↵; Undo create |
| `72-tasks-claims.spec.ts` | 03 | Claim menu (enabled, disabled with reason); **claim race** (two browser contexts claim #806, one toast "… claimed #806 first", "Claim #839"); claimed with lease countdown; **lease ran out / Not applied** (lapse via dev route, second actor claims, first run's late completion renders Not applied); Release and Hand off; Take over |
| `73-tasks-running.spec.ts` | 04 | Fake harness scripts: steps stream, PR opened, done with merged PR. With the GitHub fake: "Checks 3 of 5" while running, a failed Actions suite and a failed third-party suite, Retry checks (both re-run calls recorded by the fake, button disabled while queued), a status-only failure showing "Open in GitHub", and the hidden count while the installation hasn't accepted the new permissions |
| `74-tasks-blocked.spec.ts` | 05 | Needs you → answer inline (1–9 keys) → running; **blocked then unblocked** (fail #831 → #833 Blocked → Reopen #831 → complete → #833 Ready, with the unblocked notice); dependency chain; hidden prerequisite redaction |
| `75-tasks-slack.spec.ts` | 06 | Mention in a bound channel on the Slack fake → task + card; reply in Slack → note and run follow-up; Avazal reply → posted; done → card updated and completion line; source edit → "Use new text"; bot removed → "Slack paused" |
| `76-schedules.spec.ts` | 07 | List, set up (Repeats, at, time zone, queue, agent, prompt, next run), History with skipped rows, Paused · Key revoked + Reconnect |
| `77-task-notifications.spec.ts` | 08 | Ask, done and lease lost in Notifications; open from the rail; unread clears |
| `78-tasks-states.spec.ts` | 09 | **Loading** (delayed route, skeleton geometry equals loaded), **empty**, **error** + Try again |
| `79-tasks-fuzz.spec.ts` | All | Seeded UI fuzz (`FUZZ_SEEDS`) over two contexts: random claims, releases, completes, edits, moves and dependency adds. After each step, both tabs converge and the API's invariant endpoint (dev only) reports none broken |
| `80-tasks-slack-list.spec.ts` | Slack List | Bind a list on the Slack fake (preview, suggested mapping, "Stays in Slack"), with an adopted legacy item keeping its PR link; tick Done in the fake → task done in Avazal; claim in Avazal → assignee in the fake; the same field changed on both sides → Avazal wins with the override line; a refused untick on an agent-held task is re-ticked; a new row in the fake → a new task; a row deleted → cancelled, with Undo; the list deleted → "Slack paused · Create a new list"; the same queue also bound to a channel: a mention → a row in the fake, a new row → a card, a tick → the card updates, unbinding the list → the channel keeps syncing; the conversation's list tab showing the queue table, and an unbound list's "Sync this list with a queue"; extras read-only in "In Slack" |

**Paper comparison.** Each board gets a `data-design` slug and an entry in `apps/web/e2e/design/artboards.json` keyed by its artboard id (`75O-2`, `88F-2`, … `K63-0`). Cloud sessions can't reach Paper, so TQ-12 runs `design:export` and `design:parity -g tasks-` on Charlie's Mac and commits the exports. In cloud sessions the specs above attach screenshots, and the PR shows them beside the committed Paper exports. The edge-state boards (03.3 race, 03.4 Not applied, 05.3 blocked → 04.4 unblocked, 09.1–09.3) each have a parity entry.

## Steps

### TQ-0 Plan

- [ ] This document, merged to main.
- [ ] The designer thread draws the Board gaps and rewrites `task-queue-spec.md` from "Final · Tasks" with a **Data** table per board pointing at the routes here.

### TQ-1 Lease kit

Files: `packages/db/src/lease.ts`, `packages/db/src/lease-clock.ts`, a migration (`agent_runs.fence`, `lease_renewed_at`), `packages/agents/src/repositories/run-store.ts`.

- [ ] Kit, `LeaseClock` (live `now()`, test `TestClock`), and the run store moved onto it. `renew` requires an unexpired lease. The work-completion lease is left for TQ-10a to delete.
- [ ] `packages/db/tests/lease.integration.test.ts`: claim, renew, release, fence monotonic, expired renew fails, C6 skew. The existing `run-watcher` and `work.integration` suites pass unchanged. Evidence: `bun run test:integration packages/db packages/agents apps/server`.

### TQ-2 Task domain schema

Files: `packages/schema/src/tasks/{task,queue,claim,phase,decide,run-outcome,task-card,task-command,task-events,errors,tasks-api,queues-api,list-mapping,suggest-mapping}.ts` and `packages/schema/src/ambient/triggers/{schedule,trigger}.ts` (kind union). Parallel with TQ-1.

- [ ] Schemas, the pure `decide` (including `Claim { as: Person }`), `taskPhase`, `runOutcome`, `taskCard`, `nextOccurrence`, `listCells`, `rowCommands`, `suggestMapping`. `FieldType`, `FieldValue`, `TaskField` and `ChoiceGroup` move to `fields.ts` (imports updated, `tasks.ts` otherwise untouched until TQ-10b).
- [ ] Unit and property tests listed above. Evidence: `bun test packages/schema`.

### TQ-3 Storage

Files: the migration, `packages/db/src/schema/tasks/*.ts` (tasks, queues, members, dependencies + trigger SQL, events, counters, slack threads and posts, list bindings and rows), `coding-agents.ts` (`task_id`, `task_fence`, trigger columns), the `WorkItemId` → `TaskId` rename across `apps/server/src/routes/work-*`, `packages/testing/src/interleave.ts`. Depends on TQ-1 and TQ-2.

- [ ] Migration with backfill of `number`, sealed registry entries, `data-loss.json` untouched (nothing dropped).
- [ ] `constraints.integration.test.ts` and `claims-race.integration.test.ts` against raw SQL plus `TaskStore`. Evidence: the integration run.

### TQ-4 Services and API

Files: `packages/tasks/**` (store, `Tasks`, `TaskQueues`, `TaskEffects`, `TaskLeases`, `TaskRuns`, `TaskFeed`), `apps/server/src/routes/tasks/**`, `apps/server/src/layers/tasks.ts`, `avazal-api.ts` wiring, dev routes, the `RunHeartbeat` port in `run-watcher.ts`, `RunSlack` skipping task runs, `RunView.taskId`. Depends on TQ-3.

- [ ] Services and routes as specified. `TaskSlack`, `TaskInbox` and `TaskNotices` are stubs that do nothing until TQ-7 and TQ-9.
- [ ] Integration suites `transitions`, `claims`, `dependencies`, `queues`, `undo`, `task-runs`, `task-feed`, and the task fuzz suite at `TASK_FUZZ_RUNS=2000` once in a cloud session, with the seed range recorded in the PR.

### TQ-5 Web: queue, create, claim, states (rows 01, 02, 03.1, 03.3, 09)

Files: `apps/web/src/tasks/**`, `apps/web/src/components/tasks/queue/**`, `components/tasks/new-task/**`, `components/agents/sidebar/**` (Tasks, Schedules, Queues), `routes/_authed/agents.tsx` search params, the generic table hook in `packages/ui/src/components/tables/`, `/dev/tasks` fixtures. Fixtures can start after TQ-2; wiring needs TQ-4.

- [ ] Components per the Board → components table, with light and dark `/dev/tasks` fixtures.
- [ ] e2e `70`, `71`, `72` (menu and race), `78`. Screenshots of every state in the PR.

### TQ-6 Web: task thread (rows 03.2, 03.4, 03.5, 04, 05)

Files: `apps/web/src/components/tasks/thread/**`, `components/tasks/pane/**` (the new task pane; the Slack List pane is deleted in TQ-10b), and the task route child. Parallel with TQ-5 (disjoint folders; TQ-5 owns the route file and the sidebar).

- [ ] `TaskThread`, work log registry, `NotAppliedCard`, `BlockedCard`, `DependencyChain`, ⋯ menu, Take over dialog, the reply and note composer.
- [ ] e2e `72` (lease ran out and Not applied, release), `73`, `74`. The checks cases of `73` land in whichever of TQ-6 and TQ-11 merges second.

### TQ-7 Slack sync (row 06)

Files: `packages/tasks/src/slack/**` except `slack/list/`, the "Create task" item in `apps/web/src/components/chat/message-menu/`, the `task` object kind + `TaskChip`, the Slack chip in the composer, Slack fake faults. Depends on TQ-4. Parallel with TQ-8 and TQ-9.

- [ ] `TaskSlack`, `TaskInbox`, mention-to-create in bound channels, the binding state machine.
- [ ] `slack-sync.integration.test.ts`, the Slack fuzz suite, e2e `75`. One live check in the Parity Tester workspace (`test:real-slack`), with screenshots of the same thread in Slack and Avazal.

### TQ-8 Schedules (row 07)

Files: `packages/ambient/src/services/dispatch/schedule-ticker.ts`, `packages/ambient/src/repositories/trigger-store.ts` (kind), `apps/server/src/routes/ambient/triggers.ts`, `apps/web/src/triggers/**` (schedule variant), `apps/web/src/components/tasks/schedules/**`. Depends on TQ-4. Parallel with TQ-7 and TQ-9.

- [ ] Ticker, `TaskCreator` port, editor variant, History rows.
- [ ] `schedule-ticker.integration.test.ts`, e2e `76`.

### TQ-9 Notifications and activity (row 08)

Files: `packages/tasks/src/services/task-notices.ts`, the `Notices` producer registration, `ActivityKind` `task` (`packages/schema/src/chat/api/read.ts`), `apps/web/src/components/chat/activity/**`, `RunSettled` (SA S4) skipping task runs. Depends on TQ-4. Parallel with TQ-7 and TQ-8.

- [ ] Producer, recipients table, coalescing, activity rows.
- [ ] `task-notices.integration.test.ts`, e2e `77`.

### TQ-10a Slack List sync: engine (decision 1)

Files: `packages/tasks/src/slack/list/**` (`task-list-sync.ts`, ingest, write-back, binding), `packages/tasks/src/ports/slack-list-port.ts`, `packages/slack/src/provider/lists/**` (`SlackListPort`, built from `slack-list-reads.ts` and the list writes in `slack-surfaces.ts`), the list branch of `PUT /v1/task-queues/:queueId/slack` and the preview route in `apps/server/src/routes/tasks/queues.ts`, the `CanvasChanges` nudge in `apps/server/src/adapters/canvas-changes.ts`, `work-merge-observer.ts` (issues `Complete`), `AmbientEffects.createTask` (through `TaskCreator`), the list faults in `packages/fakes/src/slack/lists/**`, and the deletion of `work_completion`'s code and routes. Depends on TQ-7 (binding state machine, `TaskInbox`'s note path). Parallel with TQ-8 and TQ-9.

- [ ] Binding, import with sidecar adoption, ingest (`file_change`, poll, attribution), write-back (batched update, exactly-once create), pause states, rate limits, row comments as notes. `work_completion`'s worker, lease, jobs, store, source and the `/completion` route are deleted, and the merge rule completes through `Complete`.
- [ ] Channel and list together: per-surface bind and unbind, the cross-surface create (`TaskSlack` posting a root card for a row added in the list), no channel backfill, and "Post to Slack" for an older task.
- [ ] `slack-list-sync.integration.test.ts` (L1–L26, B1–B9), the Slack fuzz suite extended with list and both-surface commands at `SLACK_FUZZ_RUNS=2000` once in a cloud session, and one live check in the Parity Tester workspace (`test:real-slack`) on a paid-plan list in a queue also bound to a channel: bind, tick in Slack, claim in Avazal, add a row and see its card, delete a row, with screenshots of the same list in Slack and the queue in Avazal. The live check also confirms that Slack sends `file_change` for row edits and which column types `items.update` accepts, before TQ-10a merges.

### TQ-10b Slack List sync: web and deletion

Files: `apps/web/src/components/tasks/list-binding/**` (`ListBindDialog`, `InSlackSection`), the list tab (`tasks-tab.tsx`, `use-tasks-tab.ts`) rendering the queue table, every "Deleted" row in "What the sync keeps, reshapes and deletes", the migration dropping `tasks.source_*`, `work_item_source_unique`, `tasks_kind_check`, `key_number`, `completion_version` and `work_completion`, and its `data-loss.json` entry (needs Charlie's sign-off). After TQ-5, TQ-6 and TQ-10a.

- [ ] Bind dialog, list tab bound and unbound, "In Slack" section, list paused states, and a queue with both surfaces (settings, header, one surface paused, unbinding one), with light and dark `/dev/tasks` fixtures.
- [ ] Deleted. `knip` is clean, and Todo specs `42`–`47` are removed or ported to `70`–`74` and `80`. Evidence: e2e `80` and the full web e2e suite, with screenshots of every list state in the PR.

### TQ-11 GitHub checks and Retry checks (04.2, 04.3, decision 14)

Files: `infra/github/app-manifest.json` (new), `apps/server/src/routes/github-app.ts` (`Installation.permissions`, `REQUIRED_GITHUB_PERMISSIONS`), `apps/server/src/routes/webhooks/github-delivery.ts`, `apps/server/src/worker/github-{reconciliation,projection,reconciliation-store}.ts` (not `work-merge-observer.ts`, which TQ-10a owns), the retry route in `apps/server/src/routes/work-development.ts`, `packages/schema/src/tasks/work-development.ts` (`WorkPull.checks`), `packages/db/src/schema/github-work.ts` and a small migration (`github_installation.permissions`), `apps/server/scripts/e2e/stack-github-fake.ts`, `apps/web/src/components/agents/thread/pull-request-part.tsx`, `apps/web/src/components/agents/pane/pane-pull-request.tsx`, `apps/web/src/components/settings/organization/github-card.tsx`. Depends on TQ-3 (the `TaskId` rename touches these files). Parallel with TQ-4 to TQ-9: no file overlaps TQ-5's or TQ-6's folders.

- [ ] Charlie changes the App's permissions and events and accepts them on the Avazal org's installation (GitHub App permission change). Evidence: `GET /app/installations/{id}` shows `checks: write`, `actions: write`, `statuses: read`, and a `check_suite` delivery reaches `github_delivery`.
- [ ] Manifest and permission test, stored installation permissions with the pending state, the checks summary on `WorkPull`, the retry route, `ChecksCount` and Retry checks in the PR part and pane, and the GitHub card row.
- [ ] `github-checks.integration.test.ts` (G1–G8), `github-app.test.ts` and `github-webhook.test.ts` extended, e2e `73` checks cases, and one live check against a real repo with a failing Actions workflow: the count, Retry checks, and the re-run visible in GitHub.

### TQ-12 Paper parity

- [ ] On Charlie's Mac: `design:export` for "Final · Tasks", `design:parity -g tasks-` green, exports committed, and rows added to "00 · Avazal run · index".

### Order and parallelism

```
TQ-1 ─┐
      ├─ TQ-3 ─┬─ TQ-4 ─┬─ TQ-7 ── TQ-10a ─┐
TQ-2 ─┘        │        ├─ TQ-8 ───────────┤
  └─ TQ-5, TQ-6 (fixtures) ── (wire after TQ-4) ─┼─ TQ-10b ── TQ-12
               │        └─ TQ-9 ───────────┤
               └─ TQ-11 (checks) ──────────────────────────────┘
```

- TQ-1 ∥ TQ-2: disjoint packages.
- TQ-5 ∥ TQ-6: disjoint folders, with TQ-5 owning the route and sidebar.
- TQ-7 ∥ TQ-8 ∥ TQ-9: disjoint packages. None adds a migration, because TQ-3 ships every table.
- TQ-10a follows TQ-7 in the same package but its own folder (`slack/list/`), and runs alongside TQ-8 and TQ-9.
- TQ-11 runs alongside everything from TQ-4 on. Its only migration is on `github_installation`, which no other step touches. Its code can merge before Charlie's approval, because the count stays hidden while the installation's permissions are pending.

Each PR merges on its own and leaves main shippable, because the Agents sidebar shows Tasks only once `TQ-5` lands.

## Later

### Workflows as `/commands` (Paper "Tasks · later", L.1–L.4)

A saved workflow would be a named prompt with typed inputs, invoked as `/name` in any composer, creating one or more tasks (L.4 "Tasks it created"). It waits for three reasons:

1. **No primitive exists.** The `/` menu lists only Slack commands (`use-composer-suggestions.ts`). `featured-workflows.ts` is Slack Workflow Builder's list, not an Avazal model. `agent_workflows` (AO-10) was planned and never built. Shipping workflows means a new store, an input schema language, a composer command surface and permissions.
2. **They overlap triggers.** A workflow is "a prompt plus an agent, started by a person". A trigger is "a prompt plus an agent, started by a match or a time". Building both now would make two rule models, which `triggers.md` already removed once. The right shape is probably `TriggerKind = "command"`: a trigger started by `/name` with declared inputs, creating a task through the same `TaskCreator` port. That needs the task queue to exist first.
3. **v1 doesn't need them.** New task, "Create task" on a message and schedules cover every v1 source.

### Also later

- Public catalog `tasks.*` (create, get, note) so agents can file subtasks through the Avazal MCP.
- Priorities and due dates on tasks.
- Per-queue agent defaults.
- Fan-out of one task to several agents.
- Light-mode boards.

## Board gaps

For the designer thread. Each needs a board or state on "Final · Tasks". Struck items are drawn, and the spec's "Board gaps coverage" table maps each gap to its boards:

1. ~~**00.1 Lifecycle** shows "/command" as a source. Remove it, and add Cancelled, Failed → Retry → Claimed, and Starting (claimed, run not yet started).~~ Drawn: 00.1 (`823-2`).
2. ~~**00.2 How it fits**: "Composer / menu: /task and workflows" should become "Message menu: Create task".~~ Drawn: 00.2 (`85N-2`).
3. ~~**Sidebar on rows 01–03** still lists **Workflows**. Remove it, as 04.2 onwards already does.~~ Drawn: rows 01–03.
4. ~~**02.2 Who can claim** and the **"Who can claim" details row** on 01.2, 03.2, 03.4 and 03.5 contradict the queue-membership decision. Replace 02.2 with the New task "Start with" agent pick (optional claim on create) and drop the row.~~ Drawn: 02.2 Depends on (`9Z4-2`), 02.3 (`QH2-0`).
5. ~~**03.1 Claim menu**: Devin is locked "by the queue", which can't happen now. Draw the real lock reasons (not connected, key broken, someone else's personal key) as a disabled row with a tooltip, and a private queue's disabled Claim ("Only people in #security can claim").~~ Drawn: the lock reasons on 03.8 (`N70-0`). Not applicable: a private queue's disabled Claim can't occur, because non-members never see a private queue's tasks (C16, decision 9).
6. ~~**Claim on a Blocked row**: Claim is hidden, with the hover tooltip "Waits on #812".~~ Drawn: 01.5 (`OJO-0`).
7. ~~**Take over**: the confirm when an owner claims over a live agent ("Codex has it until 3:40. Take over and stop its run?").~~ Drawn: 03.9 (`MUC-0`).
8. ~~**Late holder's own view**: "Your claim on #828 ran out" with "Claim again", for a person and for This Mac.~~ Drawn: 03.10 (`NKH-0`), 03.11 (`NT6-0`).
9. ~~**Lease lapsed with no new claimant**: the task back in Ready with "Claude's lease ran out" in the work log and the queue row.~~ Drawn: 03.14 (`RGP-0`), 01.6 (`OVT-0`).
10. ~~**Couldn't start**: an agent claim whose run failed to start ("Couldn't start · Retry") on the row and in the thread.~~ Drawn: 03.12 (`O53-0`), 01.6 (`OVT-0`).
11. ~~**Agent disconnected while holding**: the work-log line "Codex was disconnected" and the task back in Ready.~~ Drawn: 03.13 (`OBN-0`).
12. ~~**Failed group** in the Open tab, and a run-failed task (not checks) with Retry and Reopen.~~ Drawn: 01.6 (`OVT-0`), 04.5 (`RNR-0`).
13. ~~**Cancelled**: a cancelled task, how the Done tab shows it, and the Undo toast for cancel and create.~~ Drawn: 01.7 (`PW8-0`), 04.8 (`S23-0`), 02.4 (`P7Y-0`).
14. ~~**Reopen with running dependents**: the confirm listing the dependents that keep running, and the "prerequisite reopened" marker on a running dependent.~~ Drawn: 05.7 (`SRA-0`), 05.8 (`SYJ-0`).
15. ~~**Prerequisite cancelled**: the blocked card "#831 cancelled" with Reopen #831 and Remove dependency.~~ Drawn: 05.9 (`T69-0`).
16. ~~**Hidden prerequisite**: "A task in a private queue" in Depends on and in the blocked card. Round 3 had it, Final doesn't.~~ Drawn: 05.10 (`TD2-0`).
17. ~~**Cycle in the Depends on picker**: the looping task disabled with "Loop". Round 3 had it, Final doesn't.~~ Drawn: 05.6 (`ME6-0`).
18. ~~**Edit while running**: inline title and body editing in the task header, and the work-log line "Sent the new description to Claude".~~ Drawn: 04.6 (`S90-0`), 04.7 (`RUB-0`).
19. ~~**Move task**: the ⋯ Move… picker, and its refusal when the holder can't follow ("Release and move").~~ Drawn: 03.15 (`SJ5-0`).
20. ~~**Queue management**: new queue, public or private, members, bind a Slack channel, a Slack List (gap 32) or both, archive, and the archived queue in the sidebar.~~ Drawn: row 10, 10.1–10.7, and both bindings in queue settings, 10.12 (`17E6-2`).
21. ~~**Make private with live claims**: the confirm listing claims that will be released.~~ Drawn: 10.4 (`X73-0`).
22. ~~**Slack paused states** in the details pane Slack row and the queue header: bot removed ("Add Avazal to #support"), channel archived, thread or card deleted ("Post to Slack again"), disconnected.~~ Drawn: 06.5–06.8.
23. ~~**Slack source edited**: "Tom edited the request in Slack" with "Use new text", and "Deleted in Slack" on the origin link.~~ Drawn: 06.9 (`UEF-0`), 06.12 (`YU5-0`).
24. ~~**Avazal reply not sent to Slack**: "Not sent to Slack · Retry".~~ Drawn: 06.10 (`ULJ-0`).
25. ~~**Already tracked**: the card reply when a tracked thread is mentioned again.~~ Drawn: 06.11 (`USN-0`).
26. ~~**Schedule History rows** for "Skipped · #797 still open", "Missed" and paused spans, plus paused reasons other than key revoked (queue unavailable, daily limit).~~ Drawn: 07.5 (`V0T-0`), 07.6 (`V85-0`).
27. ~~**Schedule editor time zone** ("9:00 · Europe/London") and the monthly last-day wording.~~ Drawn: 07.7 (`VFJ-0`).
28. ~~**Notifications**: an unblocked task row, a failed task row, and the "3 tasks are ready" coalesced native notice.~~ Drawn: 08.4 (`VLJ-0`), 08.5 (`VRV-0`).
29. ~~**Mine tab**: the board for the Mine tab.~~ Drawn: 11.1 (`PK3-0`).
30. ~~**States**: per-queue empty ("No open tasks in #work"), search with no matches ("No tasks match"), and the Done "Older" expansion while it loads.~~ Drawn: 09.4–09.6.
31. **Quality bar**: narrowest pane, longest title and queue names, and light mode for every board. Drawn: the narrowest window with the longest title and queue name, 09.7 (`16ZR-0`) and 09.8 with the details pane (`177H-0`). Light mode stays Later.
32. ~~**Bind a Slack List**: the dialog from queue settings and from an unbound list tab. List picker (empty on a free Slack plan), preview with the row count, one picker per role with the suggested column, the "Stays in Slack" list, the "Add a Last edited by column" hint, and the refusals (list too large, already synced with another queue, shared with the whole workspace for a private queue, not editable by you).~~ Drawn: 10.7–10.9, 06.26.
33. ~~**Importing**: the queue while a bound list's rows are first read ("Importing 240 rows from Roadmap"), and adopted legacy items keeping their PR chips.~~ Drawn: 06.13 (`13QL-0`).
34. ~~**List-bound queue header and sidebar row**: the list glyph, "Synced with Roadmap · Open in Slack", and the binder's name.~~ Drawn: 06.14 (`10WI-0`).
35. ~~**In Slack section** in the details pane: the unmapped columns read-only (due date, priority, any custom column), "Edit in Slack", and the row link.~~ Drawn: 06.14 (`10WI-0`).
36. ~~**Work-log lines from a list**: "Tom ticked #812 in Slack", "Added in Slack by Tom", a refused edit ("Tom unticked #812 in Slack. It's done by Claude, so it was ticked again"), an overridden edit ("Tom's change in Slack was replaced"), an unattributed edit, and row comments as notes.~~ Drawn: 06.15 (`132R-0`).
37. ~~**Row deleted in Slack**: the cancelled task with Undo, and a kept task with "Deleted in Slack" and "Add back to Slack".~~ Drawn: 06.16 (`11GA-0`), 06.17 (`13H7-0`).
38. ~~**List paused states** in the queue header and details pane: list deleted ("Create a new list"), binder lost ("Take over sync"), read-only access, mapping broken ("Fix mapping"), list shared with the workspace, list too large, and disconnected.~~ Drawn: 06.18–06.24.
39. ~~**The conversation's list tab**: bound (the queue table inside the conversation) and unbound ("Sync this list with a queue"). Linear's tab is unchanged.~~ Drawn: 06.25 (`14H9-0`), 06.26 (`14RX-0`).
40. ~~**GitHub permissions and checks variants**: the "Accept new GitHub permissions" row in the GitHub settings card, 04.2 with the count hidden while permissions are pending, 04.3 with a status-only failure ("Open in GitHub"), "Can't retry here · Open in GitHub", and Retry checks disabled while suites are queued.~~ Drawn: 04.9–04.13.
41. ~~**Queue bound to both, header and sidebar row**: both glyphs and labels ("#support · Roadmap"), and one surface paused while the other syncs ("Roadmap paused · Take over sync" beside a live #support).~~ Drawn: 06.27 (`13Z2-0`), 06.28 (`147J-0`), and queue settings with #eng syncing and Roadmap paused, 10.12 (`17E6-2`).
42. ~~**Binding the second surface**: the note in each bind flow about backfill. Binding a list: "Existing tasks get rows, and new rows are posted to #support". Binding a channel: "Existing tasks won't be posted. New ones will".~~ Drawn: 10.7 (`ZNV-0`), 10.10 (`157L-0`), and the list limit counting the queue's existing tasks, 10.13 (`183Y-0`).
43. ~~**Post to Slack**: ⋯ "Post to Slack" on a task with no thread in a channel-bound queue, and the details pane's empty thread slot.~~ Drawn: 06.29 (`14XW-0`).
44. ~~**Unbind one surface**: the confirm ("Stop syncing with Roadmap? #support keeps syncing").~~ Drawn: 10.11 (`15M0-0`), opened from each binding's ⋯ in 10.12 (`17E6-2`).
45. ~~**Row deleted, thread kept**: the details pane with a live thread and the row marked "Deleted in Slack" with "Add back to Slack", and the cancelled variant with Undo.~~ Drawn: 06.17 (`13H7-0`), 06.16 (`11GA-0`), and the channel card redrawn as Cancelled, 06.16b (`18I1-0`).
46. ~~**Work-log lines naming the surface**: with two Slack surfaces, "in Slack" is ambiguous, so lines read "Tom ticked #812 in Roadmap" and "Tom replied in #support".~~ Drawn: 06.15 (`132R-0`).

## Open product decisions

Only Charlie can settle these. The plan is built on the default, and each can change without reshaping the model. Decisions 4 to 16 were not asked separately, so their defaults stand.

| # | Decision | Default |
|---|---|---|
| 4 | Agent lease | 5 min, renewed while the vendor reports the run alive (board 03.4) |
| 5 | Does a run reaching `review` complete the task? | Yes. The PR is the result |
| 6 | Reopening a done prerequisite while dependents run | They keep running and their holders are notified. Never auto-cancel |
| 7 | Queue made private, or a member removed, with live claims | Release those claims and stop their runs, after a confirm |
| 10 | Schedule runs missed during downtime | Fire the most recent once if under 6h late, record the rest as Missed |
| 11 | Schedule fires while its previous task is open | Skip and record it |
| 13 | Sidebar pencil: New task or New run? | New task, with an optional "Start with" agent. New run stays behind "Send to agent" and the composer |
| 15 | Task numbers | Per org, starting at #1 |
| 16 | Schedule scope | Follows trigger scope: team schedules need a shared key and `agent: manage`, and personal ones run on the owner's key ("via" the owner) |

## Risks

- **Lease renewal tied to vendor liveness.** A vendor that reports nothing for 5 minutes while still working loses its claim. Devin is polled, so every poll in a live state counts. Capy sends heartbeats. Golden tests per harness assert that a long silent step still produces liveness frames.
- **The rename touches the work-item routes.** It's mechanical and lands with TQ-3. `work.integration.test.ts` guards it.
- **Slack message metadata** (`metadata.event_payload`) must survive the Slack fake and real Slack. TQ-7's live check in the Parity Tester workspace confirms it before TQ-7 merges.
- **Prompt injection** from Slack replies and row comments is bounded by the forward rule (S12, L25) and by the existing quoting of thread context.
- **Slack List events are file-level.** Slack names only the list in `file_change`, not the row, and the plan assumes it fires for row edits. The 5-minute poll bounds the lag if it doesn't, and TQ-10a's live check confirms the event, attribution through "Last edited by", and which column types `items.update` accepts before TQ-10a merges.
- **The list sync rides one person's Slack account** (decision 17). If the binder leaves or disconnects, the list pauses until someone takes over. Its reads share that person's tier 2 budget, which one read at a time per workspace keeps inside the limit.
- **Deleting the old list model is a data-loss migration.** TQ-10b drops `source_*`, `key_number`, `completion_version` and `work_completion` after bound lists have adopted their sidecars, and its `data-loss.json` entry needs Charlie's sign-off. Sidecars of lists that were never bound lose their PR links and documents, so TQ-10b lists every such sidecar in its PR first.
- **Actions write is broad.** It lets the App re-run any workflow in an installed repo. Retry checks re-runs only failed suites on the selected PR's current head commit, the route requires `headSha` (`StaleHead` otherwise), and only someone who can edit the task can call it.
- **Installations accept new permissions one by one.** Until an org owner accepts, that org sees no count (G1), so the first release can show checks for some orgs and not others. The GitHub settings card tells admins what to accept.
