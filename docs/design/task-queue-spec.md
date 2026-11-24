# Task queue spec

Source of truth: Paper file "Avazal board", page **"Final · Tasks"** (`p-4-2`, first in the page list): https://app.paper.design/file/01M8467GC75AMRA6EBX6K3PDKH/p-4-2. It replaces "Tasks · round 3" (`p-3-0`), which stays as history alongside "Tasks · superseded" and "Tasks · round 2 (moved)". When a decision changes, the board changes first, then this spec, then the code. Values were read with `get_jsx` and `get_computed_styles` (dark only).

Tasks are not a parallel system. A task is a small new record that ties together primitives Avazal already has: the run does the work, an ask is the "Needs you", a schedule is a trigger with a time condition, the Slack binding syncs the thread, and the notifications rail carries the activity. The only genuinely new ideas are the task and its queue, the claim with its lease, and dependencies (see [New](#new)).

v1 tasks come from four places: New task in Avazal, a Slack message, a new row in a synced Slack List, and a schedule. Workflows as /commands are not in v1 (see [Later](#later)).

Queue membership decides who can claim. There is no per-task "who can claim" control: members of a queue can claim its tasks, as themselves or as an agent they run. A private queue (lock icon) is claimable only by its members and their agents. The Claim menu lists only you and your connected agents; connecting an agent belongs in Settings → Connections.

Rules every board carries:

- One primary action per surface. Everything else is ghost, text or in the ⋯ menu.
- Amber (`attention`, `#E8B862`) only where a person is needed: Needs you rows, their sidebar rows and the paused-schedule mark. At most one accent per board. Blocked is neutral.
- Each fact appears once per board. State lives in the header pill, holder and lease in the run card, and the details pane shows only what is nowhere else.
- No captions, hints or explainer lines inside the UI. Row titles and one sentence of explanation sit on the canvas, outside the frames.

## Page layout

Every main board is 1440 × 900. Boards sit 1600px apart (160px gutter); rows sit 1500px apart (400px gap below each 900px row plus a 200px title band). Each row has a title artboard (1440 wide, `#000`, 40px padding) 200px above its first board: a mono `#6A6A6C` 20 / 32 number, a 28 / 32 semibold `#F5F5F5` title (−0.02em), and one 14 / 22 `#A0A0A1` sentence. The page title artboard "Tasks" (`7ZS-2`) sits at y 0.

| Row | Title artboard | y | Boards, left to right |
|---|---|---|---|
| 00 · How tasks work | `7ZX-2` | 600 | `823-2`, `85N-2` |
| 01 · The queue | `805-2` | 2100 | `75O-2`, `88F-2`, `8MY-2`, `91F-2`, `OJO-0`, `OVT-0`, `PW8-0` |
| 02 · Creating a task | `80C-2` | 3600 | `9KI-2`, `9Z4-2`, `QH2-0`, `P7Y-0` |
| 03 · Claiming and leases | `80J-2` | 5100 | `ATV-2`, `7JB-2`, `B65-2`, `C22-2`, `CDP-2`, `KR6-0`, `M0K-0`, `N70-0`, `MUC-0`, `NKH-0`, `NT6-0`, `O53-0`, `OBN-0`, `RGP-0`, `SJ5-0` |
| 04 · Running | `80Q-2` | 6600 | `CLN-2`, `CTL-2`, `D1J-2`, `D9H-2`, `RNR-0`, `S90-0`, `RUB-0`, `S23-0`, `1631-0`, `16AO-0`, `16I9-0`, `16PU-0`, `15YY-0` |
| 05 · Needs you, blocked and dependencies | `80X-2` | 8100 | `DL4-2`, `DT2-2`, `E10-2`, `E8Y-2`, `L71-0`, `ME6-0`, `SRA-0`, `SYJ-0`, `T69-0`, `TD2-0` |
| 06 · Slack sync | `814-2` | 9600 | `ET7-2`, `F15-2`, `FRY-0`, `LRO-0`, `TJV-0`, `Y5Y-0`, `YDX-0`, `YLW-0`, `UEF-0`, `ULJ-0`, `USN-0`, `YU5-0`, `13QL-0`, `10WI-0`, `132R-0`, `11GA-0`, `18I1-0`, `13H7-0`, `117T-0`, `11P6-0`, `11XC-0`, `125I-0`, `12DO-0`, `12LU-0`, `12U0-0`, `14H9-0`, `14RX-0`, `13Z2-0`, `147J-0`, `14XW-0` |
| 07 · Schedules | `81B-2` | 11100 | `G26-0`, `GGW-0`, `GOD-0`, `GVU-0`, `V0T-0`, `V85-0`, `VFJ-0` |
| 08 · Notifications and activity | `81P-2` | 12600 | `IQE-0`, `IXU-0`, `J5B-0`, `VLJ-0`, `VRV-0` |
| 09 · States | `81W-2` | 14100 | `JHJ-0`, `JTT-0`, `K63-0`, `QU3-0`, `QY3-0`, `Q6N-0`, `16ZR-0`, `177H-0` |
| 10 · Queues | `Y1O-0` | 15600 | `W40-0`, `WH1-0`, `WU2-0`, `X73-0`, `XJR-0`, `Z9S-0`, `ZNV-0`, `101I-0`, `10F5-0`, `157L-0`, `15M0-0`, `17E6-2`, `183Y-0` |
| 11 · Mine | `Y1V-0` | 17100 | `PK3-0` |

Each row is the shortest run of boards that explains its flow, edge states included, left to right. Every board is built from the same pieces: the shell, sidebar, table card and row, pill, run card, task header, details pane, menu, toast and composer.

## Planes

From avazal premium (file `01M7XEESM8A9PB8AWEJ3SSPFKJ`), page "Surfaces", S04 · List · item open (`79B-1`), checked against S05 (`7QJ-1`) and "Final · ambient" (`17ZK-9`). This overrides the round-3 "1px border" edge: the premium system is the source of truth.

| Part | Value | Reference node |
|---|---|---|
| Row | flex, no gap; each plane carries its own margins | `79D-1` |
| Ground | `#000`; rail, sidebar, top bar and footer have no fill and no rule | |
| Rail | 48px, directly on `#000` | `7LY-1` |
| Sidebar | 252px, `px-2`, directly on `#000`. Rail + sidebar = 300px | `7IN-1` |
| Top bar | 40px on `#000`, full width. Traffic lights at 16 / 14; back and forward (28px buttons, 16px chevrons) end at the sidebar's right edge (`pr-2`); tabs (168 × 28, 8px radius, active `#FFFFFF12`) start over the content | `7N3-1` |
| Content panel | `#141415`, 10px radius, `box-shadow: #FFFFFF14 0 0 0 0.5px inset`, no border, `mr-2 mb-2`, `overflow-clip` | `79E-1` |
| Side pane | A second panel with the same values, 400px wide, `mr-2 mb-2`. The content panel's own `mr-2` leaves an 8px `#000` strip between them | `7O7-1` |
| Closed pane | The content panel fills the width | |
| Menus, popovers, modals | Float above the panels (S05): `#1C1C1E`, 8–10px radius, `#FFFFFF17` ring, soft shadow. New task, the Claim menu, the Depends on picker and ⋯ menus all float | `7QJ-1` |

Every right-hand surface is its own plane: task details, the Slack thread pane, the run pane and schedule detail. Panels never touch each other or the window edge, except at the top where they meet the 40px bar.

### Sidebar footer

| | Before (round 3, Charlie's screenshot) | After (every board on Final · Tasks) |
|---|---|---|
| Theme | Moon floating on its own line | 32px control, 16px moon, `#8A8A8F`, 1.4 stroke, in the rail column |
| Account | 28px avatar with a green presence dot | 28px avatar (`#31635A`, 8px radius, 13 / 16 semibold `C`), no presence dot on your own avatar |
| Stack | Avatar, monitor icon and text on different edges | Theme above avatar, 10px apart, centred on the rail's 24px axis, 12px rail bottom padding |
| Local runner | "This Mac" + "Claude, Codex" muted inline, second green dot | Not shown in the footer. It earns its place only when it needs attention (offline / not connected) and then as one item in the account menu; available agents live in that menu |
| Status marks | Two green dots | None at rest; at most one, only for attention |

Built app follow-up: the built footer has the same problems. Change `apps/web/src/components/shell/rail/app-rail.tsx` (theme control placement), `apps/web/src/components/shell/rail/rail-avatar.tsx` (drop the own-presence dot), the account menu under `apps/web/src/components/shell/account` (local runner and agents entry), and the runner status from `apps/web/src/settings/agents/use-local-mcp.ts` / `apps/web/src/components/settings/agents/local-mcp-card.tsx` (attention-only mark).

## Shared scale

| Element | Value |
|---|---|
| Sidebar head | 44px, `pl-2`, "Agents" 13 / 18 semibold `#ECECEE` (−0.006em), search and compose as 28px icon buttons |
| Sidebar row | 28px, `px-2`, 6px radius, 8px gap, 16px icon (1.4 stroke), 13 / 18 medium `#A8A8AD`, count 12 / 16 medium `#8A8A8F`. Selected: `#FFFFFF17` fill, `#FFFFFF1F 0 0 0 0.5px inset`, `#F5F5F5` label |
| Sidebar section head | 28px, 12px above, 12 / 16 medium `#8A8A8F`, count `#6A6A6C` |
| Sidebar task row | 16px agent mark (4px radius), title 13 / 18; Needs you rows semibold `#ECECEE` with a 6px amber dot; Running rows medium with a 12px ring spinner, both in a 32px right slot |
| Rail | 32px icon buttons, 6px apart; active `#FFFFFF17` with 8px radius; count badge 16px `#ECECEE` with a 2px `#000` ring |
| Panel header | 44px, `pl-4 pr-3`. List views: title 15 / 20 semibold `#F5F5F5` (−0.014em), view tabs 26px (`#FFFFFF14` active, count 12 / 16), search, filter, then one primary (28px, `#1200FF`, 13 / 18 medium white, 12px plus) |
| Task header | Title 15 / 20 semibold, `#812 · security` 13 / 18 `#8A8A8F`, state pill on the right (spinner, dot or check + 13 / 18), ⋯, pane toggle |
| Table card | Inside the panel with `pt-4 px-6`; 10px radius, `#FFFFFF24 0 0 0 0.5px inset`. Header row 32px `#FFFFFF08`, 12px column icons, 12 / 16 medium `#A8A8AD` |
| Table row | 32px, 0.5px `#FFFFFF14` rule. `#` 64px mono 12 / 16 `#6A6A6C`; title 13 / 18 medium `#ECECEE`; Queue 132px; Claimed by 196px (16px mark, name `#D4D4D7`, "via Charlie" `#6A6A6C`); State 224px; Lease 96px (24 × 2 bar + tabular 12 / 16) |
| Group row | 32px, `#FFFFFF08`, 10px chevron, 13 / 16 medium `#ECECEE`, count 12 / 16 `#8A8A8F` |
| Run card | 10px radius card on the panel, 0.5px edge; head row: 16px agent mark, "Claude" 13 / 18 semibold, "via Charlie" muted, lease bar + time on the right; body row: current step or PR, one text action ("Open run" / "Open PR") |
| Details pane | Header 44px ("Details" or "Task 3 of 11" with ↑ ↓ ⋯ ×); rows 32px with a 104px label column 13 / 18 `#8A8A8F`: Queue, Owner, Slack (when bound), Depends on; a 0.5px rule; then "Needed by" / "Depends on" lists. No "Who can claim" row |
| Composer | 72px card, `#FFFFFF0A`, 10px radius, "Reply to Claude…" placeholder, + and Send `⌘↵` |
| Agent marks | Claude `#8A5366` (A), Codex `#42754E` (X), Devin `#5D5390` (D), Cursor and Capy from `agent-mark.tsx`; people: Charlie `#31635A`, Priya `#7A5A2E`, Tom `#35518C` |

## Dataset

One dataset drives every sidebar, count and row. A board changes only what its own state changes (for example #812 done drops Tasks to 10 and security to 3).

| # | Task | Queue | Claimed by | State |
|---|---|---|---|---|
| 832 | Deploy acme/web to production | work | Claude via Charlie | Needs you: Approve the prod deploy? |
| 847 | Install the Avazal bot in Slack | work | Codex via Charlie | Needs you: Which Slack scopes should the bot request? |
| 812 | Fix CVE-2026-4411 in acme/web | security (locked) | Claude via Charlie | Running: Editing parser.ts, 3:40 |
| 828 | Rotate the deploy keys | security (locked) | Codex via Priya | Running: Rotating prod-eu, 0:42 |
| 851 | Webhook retries fire twice for refunds | support (Slack) | Devin via Tom | Running: Reading the ledger, 4:10 |
| 806 | Bump Node to 24 across services | work | | Ready |
| 839 | Triage the flaky checkout e2e | work | | Ready |
| 842 | Write the 3.2 release notes | work | | Ready |
| 814 | Review the fix for CVE-2026-4411 | security | | Blocked: waiting on #812 |
| 815 | Ship the CVE-2026-4411 fix | security | | Blocked: waiting on #814 |
| 833 | Re-send the November Northwind invoices | work | | Blocked: #831 failed |

Totals: Open 11, Mine 6, Done 28; work 6, security 4, support 1; Needs you 2, Running 3; Schedules 2. Off-dataset history: #831 (failed prerequisite of #833), #797 / #724 / #688 / #652 (Weekly dependency bump history).

## Primitives

What each concept and UI element on the page reuses.

| Concept / element | Reuses | Code |
|---|---|---|
| Task execution | Agent run; the task's run card is the run card | `packages/schema/src/agents/runs/run.ts` (`RunView`, `RunSource`), `runs-api.ts`, `apps/web/src/components/agents/run-panel.tsx`, `thread/run-thread.tsx` |
| "Claude via Charlie" | Run attribution | `apps/web/src/agents/run-format.ts`, `components/agents/thread/user-part.tsx`, `agent-mark.tsx` (12 / 16 / 20 / 32px) |
| Run steps | Step list | `components/agents/thread/steps-part.tsx`, `step-list.tsx`, `step-row.tsx`, `live-step.tsx`, `milestone-row.tsx` |
| Linked PR, checks, merged | PR part and pane | `components/agents/thread/pull-request-part.tsx`, `pane/pane-pull-request.tsx`, `thread/run-outcome.tsx` |
| State pill and sidebar marks | Run state mark | `components/agents/run-state-mark.tsx`, `run-status.tsx`, `packages/ui/src/components/pill` |
| Needs you | Ask | `packages/schema/src/agents/runs/decisions-api.ts` (`GET /v1/agents/asks`, `POST /v1/agents/asks/:askId`), `components/agents/thread/question-part.tsx`, `use-answer-keys.ts` |
| Schedule | Trigger, with a schedule as a new trigger kind (a time condition next to the existing `TriggerCondition`s); name, `agent: AgentPick`, `prompt`, `enabled` and `paused` are reused as-is | `packages/schema/src/ambient/triggers/trigger.ts` (`TriggerPause`: `daily_limit`, `key_broken`), `ambient/triggers/api.ts`, `apps/server/src/routes/ambient/triggers.ts`, `apps/web/src/components/triggers` |
| Schedule history | Trigger runs | `GET /v1/triggers/runs` (`TRIGGER_RUNS_PATH`); `RunView.triggerId` |
| Queue access | Channel membership | Queues are channels; `packages/chat-sync/src/services/directory/chat-channel-members.ts`, private queues are `ConversationKind` `"private"` in `packages/schema/src/chat/chat.ts` |
| Depends on picker | Suggestion menu | `packages/ui/src/components/suggestion-menu` |
| Slack sync | Run's thread source and binding | `RunSource.ChatThread`, `RunView.bound` / `replyId`, `components/agents/pane/slack-binding.tsx` |
| Notifications and activity | Notifications rail and activity | `apps/web/src/components/chat/activity`, `components/shell/rail/rail-spaces.ts`, `packages/chat/src/services/notices.ts` |
| Sidebar, rows, sections | Agents sidebar | `components/agents/sidebar/run-row.tsx`, `run-section.tsx`, `packages/ui/src/components/sidebar-item`, `sidebar-section` |
| Pane header, details pane | Run pane | `components/agents/run-header.tsx`, `pane/run-pane.tsx`, `pane-row.tsx`, `pane-section.tsx`, `packages/ui/src/components/side-pane` |
| Queue table | Data table | `packages/ui/src/components/tables/data-table.tsx`, `table-toolbar`, `list` |
| ⋯ menus, Claim menu, modals | Overlays | `components/agents/run-menu.tsx`, `packages/ui/src/components/overlays`, `dialog` |
| Composer | Run composer | `components/agents/composer/run-composer.tsx`, `run-ended.tsx` |
| Toast ("Devin claimed #806 first") | Action toast | `packages/ui/src/components/toast/show-action-toast.tsx` |
| Empty and error | Empty state | `packages/ui/src/components/feedback/empty-state.tsx`, `components/agents/agents-empty.tsx` |
| Loading | Skeleton at loaded geometry | `docs/design/states-spec.md`, `no-layout-shift` skill |
| Panels | App panel | `apps/web/src/components/shell/app-panel.tsx` |

Not reused, on purpose: the Slack-list Tasks in `packages/schema/src/tasks/tasks.ts`, `work.ts` and `apps/web/src/components/tasks` model Slack lists, not agent queues. Worker leases (`leaseOwner`, `leaseUntil` in `packages/db/src/schema/agents/coding-agents.ts`, renewed by `packages/agents/src/services/run-watcher.ts`) guard which server process drives a run; a task claim lease is a different, user-facing contract. `packages/schema/src/chat/featured-workflows.ts` is Slack featured workflows, not Avazal workflows, and the composer's `/` suggestions (`apps/web/src/chat/composer/mentions/use-composer-suggestions.ts`) are Slack commands, so v1 tasks draw no `/` menu.

### New

| Concept | Needs | Status |
|---|---|---|
| Task and queue | `tasks` table (number, title, prompt, queue, owner, state, run id, source: `avazal` / `slack` / `schedule`). A queue is a channel; its membership decides who can claim, with no per-task policy. `GET/POST /v1/tasks`, `PUT /v1/tasks/:id/queue` | Parked |
| Claim and lease | `POST /v1/tasks/:id/claim` (as yourself or a connected agent; starts a run with `POST /v1/agents/runs`), `/release`, `/handoff`; lease renewed while the run is alive; compare-and-set so the loser of a race gets "claimed first" and a lapsed holder's write returns "Not applied"; a holder whose local runner goes offline stops renewing and the lease lapses; moving a claimed task to a private queue the holder isn't in releases the claim | Parked |
| Dependencies | Edges table, `PUT /v1/tasks/:id/depends-on`, cycle check that refuses the edge, blocked while a prerequisite is open or failed, unblock on the prerequisite's done, `POST /v1/tasks/:id/reopen` | Parked |
| Schedule trigger kind | A time condition (`every Monday at 9:00`) as a new kind on `TriggerDraft`; next-run calculation; skip a firing while the previous task is still open | Parked |
| Task notices | Notice kinds for "asked you", "done", "lease lost" in `notices.ts` | Parked |

## Later

Not in v1. Drawn on the "Tasks · later" page (`p-5-0`): https://app.paper.design/file/01M8467GC75AMRA6EBX6K3PDKH/p-5-0.

| Idea | Why later | Boards |
|---|---|---|
| Workflows as /commands | No primitive exists (only Slack featured workflows and Slack `/` commands), and it overlaps with triggers, which already turn a prompt into a run | "Later · Workflows as /commands" (`81I-2`): `H89-0` L.1 Workflows, `HFS-0` L.2 / menu, `HU7-0` L.3 Inputs, `I8M-0` L.4 Tasks it created |

## 00 · How tasks work

| Board | Shows |
|---|---|
| `823-2` 00.1 · Lifecycle | Created from Avazal, a Slack thread or a schedule → Ready → Claimed (lease 5:00) → Running → Done → Synced to Slack. Off-path: Blocked ↔ Ready, Lease expired → back to Ready, Running ↔ Needs you, Running ↔ Failed (retry or reopen). Only Needs you is amber |
| `85N-2` 00.2 · How it fits | Task at the centre (new: Queue, Claim and lease, Dependencies) connected to Agent runs, Asks, Triggers ("A schedule is a timed trigger"), Channels ("Members decide who claims"), Slack, Notifications, Agents and Pull requests, each labelled with the existing area it reuses |

| Data | |
|---|---|
| Reads / writes | None (diagrams) |

## 01 · The queue

| Board | Shows |
|---|---|
| `75O-2` 01.1 · Queue, hovered row | Full queue grouped Needs you 2, Running 3, Ready 3, Blocked 3; hovered #806 reveals the split Claim (24px, `#FFFFFF14`, 0.5px edge, divider and chevron) |
| `88F-2` 01.2 · Selected, details pane | #812 selected; the table narrows to # and Task, and the 400px details plane opens: "Task 3 of 11", title with state mark, run card, Queue, Owner, Slack, Needed by #814 #815 |
| `8MY-2` 01.3 · Keyboard, next row | ↓ from #812 selects #828; the pane follows ("Task 4 of 11", Codex via Priya, 0:42) |
| `91F-2` 01.4 · Done, with PRs | Done tab: Today 4, Earlier this week 3, Older 21 collapsed; columns Done by and Result (PR, Slack post or doc) |
| `OJO-0` 01.5 · Blocked row, hovered | Hovering a Blocked row shows no Claim; the tooltip reads "Waits on #812" |
| `OVT-0` 01.6 · Failed group, couldn't start, lease ran out | Open tab with a Failed group (run failed, not checks), a row reading "Couldn't start · Retry", and a Ready row whose state reads "Claude's lease ran out" |
| `PW8-0` 01.7 · Done, a cancelled task | Done tab with a cancelled task: struck mark and "Cancelled by Charlie" in Result |

| Data | |
|---|---|
| Reads | Tasks by queue and state: Parked. Running rows and run cards: `GET /v1/agents/runs`. Needs you: `GET /v1/agents/asks` |
| Writes | Claim: Parked |

## 02 · Creating a task

| Board | Shows |
|---|---|
| `9KI-2` 02.1 · New task | Floating modal over the queue: title, prompt, chips for queue (`# work`) and Depends on; one primary "Create task ⌘↵". No agent chip: the queue decides who can claim |
| `9Z4-2` 02.2 · Depends on | The Depends on chip's picker: open tasks #812 (running), #806, #839, #842 |
| `QH2-0` 02.3 · New task, start with an agent | The optional "Start with" pick on New task (you or a connected agent), which claims the task on create. Replaces the old "Who can claim" board |
| `P7Y-0` 02.4 · Created, undo | The new row in the queue and the "Created #852" toast with Undo |

A task from a Slack message is `ET7-2` (06.1); a task from a schedule is `GOD-0` (07.3). They are drawn once, in their own rows.

| Data | |
|---|---|
| Reads | Queues: the channels you're a member of. Open tasks for Depends on: Parked |
| Writes | Create task: Parked |

## 03 · Claiming and leases

| Board | Shows |
|---|---|
| `ATV-2` 03.1 · Claim menu | Split Claim open on #806: Claude via Charlie (highlighted), Codex via Charlie, Yourself. Only you and your connected agents; nothing locked or greyed. Floats above the panel |
| `7JB-2` 03.2 · Claimed, lease running | #812 thread: request, work log (Codex released it, Claude claimed it), run card with lease 3:40 and "Open run", Claude's update; details plane |
| `B65-2` 03.3 · Two claims race | #806 now Devin via Tom, "Starting", 5:00; toast "Devin claimed #806 first" with "Claim #839" |
| `C22-2` 03.4 · Lease ran out, late write | #828: Claude claimed it, Claude's lease ran out, Codex claimed it; Codex's run card 0:42; Claude's late write as a faded card with "Not applied" |
| `CDP-2` 03.5 · Release | ⋯ menu on #812: Release to the queue, Hand to someone else, Copy link |
| `KR6-0` 03.6 · Holder went offline | #812's run card body reads "This Mac is offline"; the lease keeps counting down (1:12) and lapses back to Ready unless the runner returns |
| `M0K-0` 03.7 · Moved to a private queue | Modal "Move #851 to security?": Tom isn't in security, so Devin via Tom stops and #851 goes back to Ready. Cancel and one primary "Move ⌘↵" |
| `N70-0` 03.8 · Claim menu, agent unavailable | The real lock reasons as disabled rows with a tooltip: not connected, key broken, someone else's personal key |
| `MUC-0` 03.9 · Take over | The owner claims over a live agent: "Codex has it until 3:40. Take over and stop its run?" (task owner and org admins only, decision 8) |
| `NKH-0` 03.10 · Your claim ran out, This Mac | The late holder's own view: "Your claim on #828 ran out" with "Claim again", for a This Mac run |
| `NT6-0` 03.11 · Your claim ran out, person | The same for a person claim after the 24h lease (decision 3) |
| `O53-0` 03.12 · Couldn't start | An agent claim whose run failed to start: "Couldn't start · Retry" in the thread |
| `OBN-0` 03.13 · Agent disconnected while holding | Work-log line "Codex was disconnected" and the task back in Ready |
| `RGP-0` 03.14 · Lease lapsed, back in Ready | No new claimant: the task is Ready again with "Claude's lease ran out" in the work log |
| `SJ5-0` 03.15 · Move picker | ⋯ Move… picker of queues, and its refusal when the holder can't follow, with "Release and move" |

| Data | |
|---|---|
| Reads | Holder and lease: Parked. Run thread: `GET /v1/agents/runs/:runId/events`. Local runner status: `apps/web/src/settings/agents/use-local-mcp.ts` |
| Writes | Claim (starts `POST /v1/agents/runs`), release, hand off, move queue, stale-write rejection: Parked. Stop run: `POST /v1/agents/runs/:runId/cancel` |

## 04 · Running

| Board | Shows |
|---|---|
| `CLN-2` 04.1 · Run steps | Run card lists steps: Read parser.ts ✓, Added a failing test ✓, Editing parser.ts (live) |
| `CTL-2` 04.2 · PR open, checks running | Run card body becomes PR #1486 "Reject unsigned webhook payloads", Checks 3 of 5, "Open PR" |
| `D1J-2` 04.3 · Checks failed, retry | Pill Failed; "e2e / checkout failed"; one primary "Retry checks", "Open run" as text |
| `D9H-2` 04.4 · Done | Pill Done; run card 14 min, PR Merged; Needed by shows #814 now Ready; Tasks 10, security 3, Running 2 |
| `RNR-0` 04.5 · Run failed, retry or reopen | A run-failed task (not checks): pill Failed, Retry as the one primary, Reopen in ⋯ |
| `S90-0` 04.6 · Edit while running | Inline title and body editing in the task header while Claude runs |
| `RUB-0` 04.7 · Edited, sent to Claude | Work-log line "Sent the new description to Claude" |
| `S23-0` 04.8 · Cancelled, undo | Pill Cancelled and the Undo toast |
| `1631-0` 04.9 · Checks, count hidden | 04.2 while the GitHub permissions are pending: no "Checks 3 of 5", only "Open PR" |
| `16AO-0` 04.10 · Status-only failure | A failed commit status (`ci/vercel failed`) that can't be re-run: one action "Open in GitHub" (decision 21) |
| `16I9-0` 04.11 · Can't retry here | GitHub refused the re-run (a third-party suite): "Can't retry here · Open in GitHub" |
| `16PU-0` 04.12 · Retry while checks are queued | "e2e / checkout failed · 2 queued", Retry checks disabled until the queued suites finish |
| `15YY-0` 04.13 · Accept new GitHub permissions | Settings → General, GitHub card: a new row "Accept new GitHub permissions" (amber dot, an owner is needed) with "Review in GitHub" |

| Data | |
|---|---|
| Reads | `GET /v1/agents/runs/:runId`, `GET …/:runId/events` (steps, PR, checks) |
| Writes | Reply: `POST /v1/agents/runs/:runId/messages`. Retry checks: Parked |

## 05 · Needs you, blocked and dependencies

| Board | Shows |
|---|---|
| `DL4-2` 05.1 · Needs you | #832 pill Needs you (amber); the ask inline: "Staging is green. Deploy 3.2 to production now?" with numbered options, Deploy now Recommended |
| `DT2-2` 05.2 · Answered inline | Answer locked ("Answered by Charlie Lamb"), the run resumes (Deploying prod-us, 4:58); Needs you 1, Running 4, rail badge 1 |
| `E10-2` 05.3 · Blocked, prerequisite failed | #833 pill Blocked (neutral); card "#831 Correct the November Northwind totals" with the reason and one action "Reopen #831" |
| `E8Y-2` 05.4 · Dependency chain | #815 selected; Depends on: #812 (running) → #814 (waiting) → #815 (this task) |
| `L71-0` 05.5 · Reopened, dependents unblocked | #833 pill Ready; "Charlie reopened #831"; #831 done ("Totals corrected and written to the ledger.") |
| `ME6-0` 05.6 · Cycle refused | Depends on picker on #812: #815 is disabled with "Waits on this", so the cycle can't be added |
| `SRA-0` 05.7 · Reopen with running dependents | The confirm listing the dependents that keep running |
| `SYJ-0` 05.8 · Prerequisite reopened | The "prerequisite reopened" marker on a running dependent |
| `T69-0` 05.9 · Prerequisite cancelled | Blocked card "#831 cancelled" with Reopen #831 and Remove dependency |
| `TD2-0` 05.10 · Hidden prerequisite | "A task in a private queue" in Depends on and in the blocked card |

| Data | |
|---|---|
| Reads | Asks: `GET /v1/agents/asks`. Edges: Parked |
| Writes | Answer: `POST /v1/agents/asks/:askId` (or `POST /v1/agents/runs/:runId/answers`). Reopen, edit dependencies, cycle check: Parked |

## 06 · Slack sync

| Board | Shows |
|---|---|
| `ET7-2` 06.1 · Started in Slack | #support queue with #851; right plane is the Slack thread: Tom's message, Avazal's task card, "Devin via Tom: On it" |
| `F15-2` 06.2 · Replies both ways | Task thread and Slack thread side by side as two planes; Tom's Slack reply appears in Avazal, Charlie's Avazal reply appears in Slack. Composer shows the `support` Slack chip |
| `FRY-0` 06.3 · Done, posted back | Pill Done, PR #2291 Merged; the Slack thread gets Devin's closing message and the card's check; Tasks 10, support count gone, Running 2 |
| `LRO-0` 06.4 · Slack disconnected | "Avazal was removed from #support"; the Slack pane and chip are gone, the run keeps going in Avazal |
| `TJV-0` 06.5 · Paused, Avazal removed | The paused Slack row in the details pane and queue header: "Add Avazal to #support" |
| `Y5Y-0` 06.6 · Paused, channel archived | The same for an archived channel |
| `YDX-0` 06.7 · Paused, thread deleted | Thread or card deleted: "Post to Slack again" |
| `YLW-0` 06.8 · Paused, Slack disconnected | The workspace connection lost |
| `UEF-0` 06.9 · Edited in Slack | "Tom edited the request in Slack" with "Use new text" |
| `ULJ-0` 06.10 · Not sent to Slack | An Avazal reply that didn't reach Slack: "Not sent to Slack · Retry" |
| `USN-0` 06.11 · Already tracked | The card reply when a tracked thread is mentioned again |
| `YU5-0` 06.12 · Request deleted in Slack | "Deleted in Slack" on the origin link |
| `13QL-0` 06.13 · Importing a Slack List | The queue while a bound list's rows are first read ("Importing 240 rows from Roadmap"); adopted legacy items keep their PR chips |
| `10WI-0` 06.14 · Synced with a Slack List | List-bound queue: list glyph in the header and sidebar row, "Synced with Roadmap · Open in Slack" with the binder's name, and the details pane's In Slack section (unmapped columns read-only, "Edit in Slack", row link) |
| `132R-0` 06.15 · Work log from Slack, by surface | Work-log lines from a list and a channel, each naming its surface: ticked, added, refused, overridden, unattributed, row comments as notes, "Tom ticked #812 in Roadmap", "Tom replied in #support" |
| `11GA-0` 06.16 · Row deleted in Slack, cancelled | An unclaimed task cancelled because its row was deleted, with Undo (decision 19) |
| `18I1-0` 06.16b · Cancelled card in #eng | A small variant below 06.16 for a queue bound to #eng and Roadmap: after #839's row is deleted and the unclaimed task is cancelled, its channel card is redrawn in place as Cancelled. Thread replies stay in the thread and are not copied to the List |
| `13H7-0` 06.17 · Row deleted in Slack, kept | A claimed task in a queue synced with #eng and Roadmap: the thread stays live, List row "Deleted in Slack" with "Add back to Slack" |
| `117T-0` 06.18 · List paused, list deleted | "Create a new list" |
| `11P6-0` 06.19 · List paused, linker left | The binder lost access: "Take over sync" |
| `11XC-0` 06.20 · List paused, view only | Read-only access to the list |
| `125I-0` 06.21 · List paused, mapping broken | "Fix mapping" |
| `12DO-0` 06.22 · List paused, shared with workspace | A private queue's list shared with the whole workspace |
| `12LU-0` 06.23 · List paused, too large | The list is over the row limit |
| `12U0-0` 06.24 · List paused, Slack disconnected | The Slack connection lost |
| `14H9-0` 06.25 · Conversation list tab, synced | The conversation's list tab shows the queue table inside the conversation |
| `14RX-0` 06.26 · Conversation list tab, not synced | "Launch checklist isn't synced with a queue" with one action "Sync this list with a queue" |
| `13Z2-0` 06.27 · Synced with a channel and a list | Both glyphs and labels in the header and sidebar row ("#eng · Roadmap") |
| `147J-0` 06.28 · One surface paused | "Roadmap paused · Take over sync" beside a live channel |
| `14XW-0` 06.29 · Post to Slack | ⋯ "Post to Slack" on a task with no thread in a channel-bound queue; the details pane's Slack row reads "Not posted" |

| Data | |
|---|---|
| Reads | `RunSource.ChatThread`, `RunView.bound`, thread messages via the existing Slack integration |
| Writes | Reply: `POST /v1/agents/runs/:runId/messages` (mirrored by the binding). Task card in Slack, unbind on removal: Parked |

## 07 · Schedules

| Board | Shows |
|---|---|
| `G26-0` 07.1 · Schedules | Table: Weekly dependency bump (Every Monday at 9:00, work, Codex, Mon 30 Nov, on), Nightly e2e triage (Every weekday at 2:00, work, Claude, Tomorrow, on) |
| `GGW-0` 07.2 · Set up | Editor: name, Repeats, Creates in, Agent, prompt; "Next run Mon 30 Nov, 9:00"; Cancel and Save |
| `GOD-0` 07.3 · History, a run skipped | Tasks it created: #797 → PR #1461, "Skipped while 724 was still open" (Mon 16 Nov), #724 → PR #1377 Checks failed, #688, #652 |
| `GVU-0` 07.4 · Paused, key revoked | Weekly bump off with an amber "Key revoked" in Next run (maps to `PauseReason.key_broken`) |
| `V0T-0` 07.5 · History, skipped, missed, paused | History rows "Skipped · #797 still open", "Missed" and paused spans |
| `V85-0` 07.6 · Paused, other reasons | Paused for queue unavailable and daily limit |
| `VFJ-0` 07.7 · Time zone, last day of month | "9:00 · Europe/London" and the monthly last-day wording |

| Data | |
|---|---|
| Reads | `GET /v1/triggers`, `GET /v1/triggers/runs` |
| Writes | `POST /v1/triggers`, `PUT /v1/triggers/:id`, `PUT …/:id/enabled`, `PUT …/:id/agent` (reconnect). Schedule trigger kind and skip-while-open: Parked |

## 08 · Notifications and activity

| Board | Shows |
|---|---|
| `IQE-0` 08.1 · Ask in notifications | Notifications sidebar (Unread) with the two asks amber; opening one shows #832's ask in place |
| `IXU-0` 08.2 · Done in notifications | All tab; #812 done opens with its merged PR |
| `J5B-0` 08.3 · Lease lost in notifications | Claude's lost lease on #828 opens the thread with "Not applied" |
| `VLJ-0` 08.4 · Unblocked and failed | An unblocked task row and a failed task row in notifications |
| `VRV-0` 08.5 · Coalesced native notice | The native notice "3 tasks are ready" |

| Data | |
|---|---|
| Reads | Notices and activity: existing `notices.ts`; task notice kinds Parked |
| Writes | Mark read: existing |

## 09 · States

| Board | Shows |
|---|---|
| `JHJ-0` 09.1 · Loading | Skeleton box-for-box with 01.1: same header, columns, 32px rows and group rows; tab counts hidden |
| `JTT-0` 09.2 · Empty | Illustration, "No open tasks", one action "New task"; no counts, Needs you or Running; Done 28 |
| `K63-0` 09.3 · Error | Illustration, "Tasks didn't load", one action "Try again"; task counts and tab counts hidden, Needs you and Running still load from asks and runs |
| `QU3-0` 09.4 · Empty queue | "No open tasks in #work" |
| `QY3-0` 09.5 · Search, no matches | "No tasks match" |
| `Q6N-0` 09.6 · Done, Older loading | The Done tab's Older group expanding while it loads |
| `16ZR-0` 09.7 · Narrowest window, longest title | 960 × 600, the desktop minimum in `window.ts`. The queue "enterprise-billing-and-refund-escalations-emea" truncates in the header and the sidebar; #858's 125-character title truncates in its row and in Running. The table keeps #, Task, Claimed by (agent only) and State; Lease moves to the details pane |
| `177H-0` 09.8 · Narrowest window, details pane | Same window with #858 open. Below 1024px the details pane replaces the table (`SidePaneLayout` hides the list), so the pane fills the content plane; the title wraps, the run card's file path and the queue name truncate |

| Data | |
|---|---|
| Reads | Same as 01 |
| Writes | Try again refetches 01; New task as 02 |

## 10 · Queues

| Board | Shows |
|---|---|
| `W40-0` 10.1 · New queue | New queue dialog: name, public or private |
| `WH1-0` 10.2 · Members | Queue settings, Members tab |
| `WU2-0` 10.3 · Bind a Slack channel | Queue settings, Slack tab with the channel picker |
| `X73-0` 10.4 · Make private, live claims | The confirm listing the claims that will be released |
| `XJR-0` 10.5 · Archive queue | The archive confirm |
| `Z9S-0` 10.6 · Archived queue | The archived queue in the sidebar |
| `ZNV-0` 10.7 · Bind a Slack List | List picker with the row count, one picker per role with the suggested column, "Stays in Slack", the "Last edited by" hint, and the backfill note "Existing tasks get rows, and new rows are posted to #eng" |
| `101I-0` 10.8 · List picker, refusals | List too large, already synced with another queue, shared with the whole workspace for a private queue, not editable by you |
| `10F5-0` 10.9 · No lists on a free Slack plan | The empty list picker |
| `157L-0` 10.10 · Bind a channel to a list-synced queue | Backfill note "Existing tasks won't be posted. New ones will" |
| `15M0-0` 10.11 · Stop syncing one surface | "Stop syncing with Roadmap? #eng keeps syncing" |
| `17E6-2` 10.12 · Queue settings, both bindings | Slack tab with both bindings: #eng reads "Syncing" and Roadmap reads "Paused · Priya Raman left" with "Take over sync" (the one primary). Each row has its own ⋯ menu |
| `183Y-0` 10.13 · List limit, existing tasks count | The list picker on a queue already synced with #eng: the queue's 34 tasks count toward the 1,000-row limit, so Bug bash (700 rows) fits and Customer asks reads "980 rows + 34 tasks is over 1,000" |

| Data | |
|---|---|
| Reads | Queues and members: Parked. Slack channels and lists: the existing Slack integration |
| Writes | Create, edit, archive, bind and unbind: Parked |

## 11 · Mine

| Board | Shows |
|---|---|
| `PK3-0` 11.1 · Mine | The Mine tab: tasks you or your agents hold, and tasks you own |

| Data | |
|---|---|
| Reads | Same as 01, filtered to you |
| Writes | As 01 |

## Board gaps coverage

Every gap in the plan's Board gaps list (`docs/plans/task-queue.md`) and the boards that close it.

| Gap | Boards |
|---|---|
| 1 Lifecycle | `823-2` 00.1: "/command" removed; Cancelled, Failed → Retry → Claimed and Starting added |
| 2 How it fits | `85N-2` 00.2: "Message menu: Create task" |
| 3 Workflows in the sidebar | Removed from rows 01–03; no node on the page matches "orkflow" |
| 4 Who can claim | 02.2 is now Depends on (`9Z4-2`) and `QH2-0` 02.3 draws the "Start with" pick; no "Who can claim" row remains |
| 5 Claim menu lock reasons | `N70-0` 03.8. Not applicable: a private queue's disabled Claim can't occur, because non-members never see a private queue's tasks (C16, decision 9) |
| 6 Claim on a Blocked row | `OJO-0` 01.5 |
| 7 Take over | `MUC-0` 03.9 |
| 8 Late holder's own view | `NKH-0` 03.10, `NT6-0` 03.11 |
| 9 Lease lapsed, no new claimant | `RGP-0` 03.14, `OVT-0` 01.6 |
| 10 Couldn't start | `O53-0` 03.12, `OVT-0` 01.6 |
| 11 Agent disconnected | `OBN-0` 03.13 |
| 12 Failed group, run failed | `OVT-0` 01.6, `RNR-0` 04.5 |
| 13 Cancelled | `PW8-0` 01.7, `S23-0` 04.8, `P7Y-0` 02.4 |
| 14 Reopen with running dependents | `SRA-0` 05.7, `SYJ-0` 05.8 |
| 15 Prerequisite cancelled | `T69-0` 05.9 |
| 16 Hidden prerequisite | `TD2-0` 05.10 |
| 17 Cycle in the picker | `ME6-0` 05.6 |
| 18 Edit while running | `S90-0` 04.6, `RUB-0` 04.7 |
| 19 Move task | `SJ5-0` 03.15 |
| 20 Queue management | Row 10: `W40-0`, `WH1-0`, `WU2-0`, `ZNV-0`, `XJR-0`, `Z9S-0`; both bindings in settings `17E6-2` 10.12 |
| 21 Make private with live claims | `X73-0` 10.4 |
| 22 Slack paused states | `TJV-0` 06.5, `Y5Y-0` 06.6, `YDX-0` 06.7, `YLW-0` 06.8 |
| 23 Slack source edited | `UEF-0` 06.9, `YU5-0` 06.12 |
| 24 Not sent to Slack | `ULJ-0` 06.10 |
| 25 Already tracked | `USN-0` 06.11 |
| 26 Schedule history and paused reasons | `V0T-0` 07.5, `V85-0` 07.6 |
| 27 Schedule time zone | `VFJ-0` 07.7 |
| 28 Notifications | `VLJ-0` 08.4, `VRV-0` 08.5 |
| 29 Mine tab | `PK3-0` 11.1 |
| 30 States | `QU3-0` 09.4, `QY3-0` 09.5, `Q6N-0` 09.6 |
| 31 Quality bar | `16ZR-0` 09.7 and `177H-0` 09.8: the narrowest window (960 × 600) with the longest task title and queue name, with and without the details pane. Light mode is Later |
| 32 Bind a Slack List | `ZNV-0` 10.7, `101I-0` 10.8, `10F5-0` 10.9; from an unbound list tab `14RX-0` 06.26 |
| 33 Importing | `13QL-0` 06.13 |
| 34 List-bound header and sidebar row | `10WI-0` 06.14 |
| 35 In Slack section | `10WI-0` 06.14 |
| 36 Work-log lines from a list | `132R-0` 06.15 |
| 37 Row deleted in Slack | `11GA-0` 06.16, `13H7-0` 06.17 |
| 38 List paused states | `117T-0` 06.18 to `12U0-0` 06.24 |
| 39 Conversation list tab | `14H9-0` 06.25, `14RX-0` 06.26 |
| 40 GitHub permissions and checks | `1631-0` 04.9 to `15YY-0` 04.13 |
| 41 Bound to both | `13Z2-0` 06.27, `147J-0` 06.28, `17E6-2` 10.12 |
| 42 Binding the second surface | `ZNV-0` 10.7, `157L-0` 10.10, `183Y-0` 10.13 (existing tasks count toward 1,000) |
| 43 Post to Slack | `14XW-0` 06.29 |
| 44 Unbind one surface | `15M0-0` 10.11, from each binding's ⋯ in `17E6-2` 10.12 |
| 45 Row deleted, thread kept | `13H7-0` 06.17, `11GA-0` 06.16, `18I1-0` 06.16b (card redrawn as Cancelled) |
| 46 Work-log lines naming the surface | `132R-0` 06.15 |

## Gaps

- No task, queue, claim, lease or dependency API. Every Parked row needs one; lease length (5 minutes) and renewal are UX assumptions until a protocol exists.
- The schedule trigger kind does not exist; triggers today only match message conditions.
- The Slack-side task card and the task notice kinds are drawn but not built.
- On `D1J-2` the failed #812 stays under the sidebar's Running section with a failed mark until the retry; the run sidebar has no Failed section today.
- A full-page screenshot is not possible through the Paper MCP (the page root can't be captured); boards were checked one by one.
- Light mode is not drawn.
