# Task queue spec

Source: Paper file "Avazal board", page "Tasks · round 3": nine 1440 × 900 boards in a 3 × 3 grid with their names as canvas labels, and variant artboards in a row under T3, T4 and T5. The first pass, round 2 and the round 3 cell sheets are on "Tasks · superseded"; "Tasks · round 2 (moved)" is empty. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values were read with `get_jsx` and `get_computed_styles` (dark only) and mapped to tokens in `packages/ui/src/styles/theme.css`.

Structure follows Vercel Board (sidebar of queues and activity, a task opens as a thread, state on every task) rendered in Avazal's Agents components.

Rules the boards carry:

- One primary action per surface. Everything else is ghost, text or in the ⋯ menu.
- Amber (`attention`, `#E8B862`) only where a task needs the viewer: the Needs you group, its sidebar rows, and Held. Nothing else is coloured. A blocked task is not amber.
- Each fact appears once per board. State lives in the header pill, holder and lease in the run card, and the details pane shows only what is nowhere else.
- No captions, hints or explainer lines inside the UI. Variants are named by their artboard, not by text on it.

## Reference

The boards match the built Agents UI: `components/agents/sidebar/run-row.tsx`, `run-section.tsx`, `agents-sidebar-head.tsx`, `pane/run-pane.tsx`, `pane/pane-row.tsx`, `run-header.tsx`, `agent-mark.tsx`, `run-state-mark.tsx`. The pages named in `docs/plans/agents.md`, `agent-orchestration.md` and `agent-native.md` are not in Charlie 2 (see Gaps).

## Planes

From shell board N0 on Charlie 2, page "Shell · Notifications in the rail", checked against `apps/web/src/components/shell/app-panel.tsx` and `app-sidebar-style.ts`. All nine main boards use the same planes, copied from one source, so the sidebar, tab strip, panel and pane header are identical.

| Part | Value | Token |
|---|---|---|
| Ground | `#000000` under the rail and the sidebar; neither has a fill or a rule | `background` |
| Rail | 48px, full height, 46px top padding so the traffic lights clear it | |
| Sidebar column | 252px, full window height, `px-2`. A 40px top row holds back and forward on the right, then the 44px head | `SIDEBAR_PANEL` |
| Content column | Tab strip (40px) and panel only; the strip never crosses the sidebar | `AppPanel` |
| Panel | `#141415`, 10px radius, 1px `#FFFFFF14` edge, 8px inset right and bottom, `overflow-clip` | `panel`, `rounded-pane`, `border`, `PANEL_SURFACE` |
| Shadow | none | |

N0 draws a 1px `border` edge and `PANEL_SURFACE` uses 0.5px `border-thin`. The boards follow N0.

Shared scale:

| Element | Value | Token |
|---|---|---|
| Sidebar row | 28px, `px-2`, 8px gap, 13 / 18 medium `ink-muted`; selected row `#FFFFFF0F` fill and `ink` | |
| Sidebar section head | 28px, 12px above, 12 / 16 medium `ink-faint`, count `ink-subtle` | |
| Pane header | 44px, `px-3`, 8px gap, 0.5px rule below: back, `#` 13 / 18 mono `ink-subtle`, title 15 / 20 semibold `ink` (−0.014em), state pill (22px, `#FFFFFF0F`, 12px state mark, 12 / 16 medium), ⋯, side pane toggle | |
| Queue row | 36px; group row 32px | |
| Message | 32px avatar (8px radius), 12px gap, name 14 / 20 semibold `ink`, time 12 / 16 `ink-subtle`, body 14 / 21 `ink-body` | |
| Work log row | 26px, 44px inset, 12px mark, 12 / 16 `ink-faint` | |
| Details pane | 300px, "Details" 32px, rows 30px with an 84px label column 12 / 16 `ink-faint` | |
| Agent marks | Claude `#8A5366`, Codex `#42754E`, You `#31635A`, Priya `#7A5A2E`, Tom `#35518C` | `agent-mark.tsx` |

## Dataset

Every sidebar, count and row is derived from one set of 11 open tasks. A board changes only what its own state changes.

| # | Task | Queue | Owner | State |
|---|---|---|---|---|
| 832 | Deploy acme/web to production | work | You | Needs you: approve the prod deploy? |
| 851 | Webhook retries fire twice for refunds | support (Slack) | You | Needs you: Tom edited it in Slack |
| 812 | Fix CVE-2026-4411 in acme/web | security | You | Claimed by Claude, 3:40 |
| 828 | Rotate the deploy keys | security | Priya | Claimed by Codex, 0:42 |
| 845 | Backfill workspace_events for Northwind | work | Priya | Claimed by CI, 4:10 |
| 806 | Bump Node to 24 across services | work | You | Ready |
| 839 | Triage the flaky checkout e2e | work | Priya | Ready |
| 842 | Write the 3.2 release notes | work | Priya | Ready |
| 814 | Review the fix for CVE-2026-4411 | security | You | Waiting on #812 |
| 815 | Ship the CVE-2026-4411 fix | security | You | Waiting on #814, #812 |
| 833 | Re-send the November Northwind invoices | work | Priya | Waiting on #831, which failed |

#833 stays under Waiting with no accent: it is Priya's, it does not need the viewer, and its board (T5) shows it as Blocked with a neutral mark.

Artboards: T1 `3UG-0`, T2 `474-0`, T3 `66K-3`, T4 `6HP-3`, T5 `6PB-3`, T6 `4UZ-0`, T7 `530-0`, T8 `5E4-0`, T9 `5P8-0`. Variants: `6YQ-3`, `6YR-3`, `6YS-3`, `6YT-3` (T3); `6YU-3`, `6YV-3` (T4); `6YW-3`, `6YX-3`, `6YY-3` (T5).

Sidebar per board:

| Board | Tasks | work / security / support | Needs you | Running | Idle | Rail badge |
|---|---|---|---|---|---|---|
| T1–T5, T7 | 11 | 6 / 4 / 1 | 2: Approve the prod deploy?, Tom edited #851 | 2: Fix CVE-2026-4411, Rotate the deploy keys | 12 | 2 |
| T6 (#851 completed) | 10 | 6 / 4 / – | 1: Approve the prod deploy? | 2 | 12 | 1 |
| T8 (no open tasks) | – | – | hidden | hidden | 14 | none |
| T9 (tasks failed to load) | – | – | hidden | 2 | 12 | none |

## T1 · Queue

| Element | Value |
|---|---|
| Header | "Tasks", Open / Mine / Finished tabs, search, "New task" + `T` keycap as the one primary: 28px, `pl-2.5 pr-1.5`, 6px radius, `ink` fill |
| Table | Bordered card on the panel; rows ruled by a 1px `#FFFFFF0D` line |
| Groups | Needs you 2, Claimed 3, Ready 3, Waiting 3; chevron, 13 / 18 medium `ink`, count 12 / 16 `ink-subtle`. Empty groups hide |
| Row | 36px. `#` 64px mono `ink-subtle`; task flex 13 / 18 medium `ink`; Queue 112px; Owner 150px (16px mark); State 236px; Lease 104px |
| State | Needs you: 6px amber dot and the question. Claimed: 14px mark and name. Waiting: dashed ring and the `#ids`; a failed dependency adds a cross to the ring and "failed" |
| Claim | Hovered Ready row only: 24px `chip` "Claim" + `C` keycap |

| Data | |
|---|---|
| Reads | Task list by queue and state: Parked. Running rows: `GET /v1/agents/runs`. Needs you: `GET /v1/agents/asks` |
| Writes | Claim: Parked |

## T2 · Task open

#812 claimed by Claude.

| Element | Value |
|---|---|
| Header | Pane header with pill: running mark + "Claimed" |
| Thread | Charlie's request, then the run card: "Task #812", Claude's mark and name, lease bar and "3:40 left", one action "Open run". Stop run is in the ⋯ menu |
| Work log | You created it; Codex released it; Claude claimed it |
| Details pane | Owner, For, Queue; then Needed by (#814, #815). No State, Holder or Lease rows |
| Composer | "Reply to Claude…" |

| Data | |
|---|---|
| Reads | Task, owner, dependents: Parked. Run card and work log: `GET /v1/agents/runs/:runId`, `GET …/:runId/events` |
| Writes | Reply: `POST /v1/agents/runs/:runId/messages`. Stop run (⋯): `POST …/:runId/cancel` |

## T3 · Claiming

T1's queue with the split Claim open on hovered row #806.

| Element | Value |
|---|---|
| Split Claim | 24px `chip`: "Claim", 1px `#FFFFFF1F` divider, chevron |
| Menu | 220px, 4px padding, 8px radius, `#1C1C1E`, 1px `#FFFFFF17` ring, `#00000066 0 16px 32px` shadow, 8px under the button, right-aligned. Rows 28px: Claude (highlighted), Yourself, Codex at 50% with a padlock (the queue locks it). No heading, no lease row |

| Data | |
|---|---|
| Reads | Queue policy (locked agents, who may claim): Parked |
| Writes | Claim as an agent: Parked; it would start a run with `POST /v1/agents/runs` |

## T4 · Lease expired

T2's layout on #828.

| Element | Value |
|---|---|
| Header | "828 Rotate the deploy keys", pill "Claimed" |
| Thread | Priya's request and the run card (Codex, "0:42 left", "Open run"); work log: Priya created it, Claude claimed it; Claude's update; "Claude's lease ran out", "Codex claimed it"; Codex's update |
| Late write | Claude's 10:53 message at 55% opacity, rendered as a "Not applied" card (`#FFFFFF05`, 1px `#FFFFFF14`, 6px radius): crossed circle, "Not applied", and what it sent, "Done. All keys rotated." Nothing else explains it |
| Details pane | Owner Priya, For, Queue. Codex as holder is in the run card only |
| Composer | "Reply to Codex…" |

| Data | |
|---|---|
| Reads | Lease history: Parked. Run thread: `GET /v1/agents/runs/:runId/events` |
| Writes | Renew, reject a stale write: Parked |

## T5 · Blocked

#833 open.

| Element | Value |
|---|---|
| Header | "833 Re-send the November Northwind invoices", pill: dashed ring with a cross + "Blocked" (neutral, not amber) |
| Thread | Priya's request and the task card: "#831 failed" once, then "Reopen #831", the only action. Work log: Priya created it |
| Details pane | Owner Priya, For "Anyone in #work", Queue work; then Waits for (1): #831 Export the November invoices |

| Data | |
|---|---|
| Reads | Plans and edges: Parked |
| Writes | Reopen, edit what a task waits for: Parked |

## T6 · From Slack · completed

T2's layout for #851, created from Slack and completed by Codex.

| Element | Value |
|---|---|
| Header | Pill: check + "Completed", the only place it says so |
| Thread | Tom's request and the run card (Codex, "Open run"); work log: Tom created it in Slack, Codex claimed it (completion is the pill's job); Codex's reply and Tom's confirmation |
| Details pane | Owner, Queue; then "Slack thread": a 32px link row "#support" that opens the thread. The replies are not mirrored, since the thread already shows them |

| Data | |
|---|---|
| Reads | Run: `GET /v1/agents/runs/:runId`. Slack link: the run's `source` |
| Writes | Reply: `POST /v1/agents/runs/:runId/messages` |

## T7 · Loading

The queue table with skeleton bars at the loaded rows' geometry: same column widths, 36px rows, the same group rows. The header, planes and sidebar render as loaded, so nothing moves when data arrives.

| Data | |
|---|---|
| Reads | Same as T1 |
| Writes | |

## T8 · Empty

The 16px tasks glyph and "No open tasks" (13 / 18 medium `ink-body`), 12px apart, centred in the panel with 64px bottom padding. "New task" stays as the only action. The sidebar shows no counts, no Needs you and no Running; the two runs are idle (14).

| Data | |
|---|---|
| Reads | Same as T1 |
| Writes | New task: Parked |

## T9 · Error

"Couldn't load tasks" 13 / 18 medium `ink` and one `chip` button, "Try again". "New task" is hidden while the queue can't load. The sidebar drops task counts and Needs you; Running still loads from the runs API.

| Data | |
|---|---|
| Reads | Same as T1 |
| Writes | Try again refetches T1 |

## Variants

Small artboards under their main board: `#000` ground, 24px padding, one `panel` surface (`#141415`, 10px radius, 1px `#FFFFFF14`). The artboard name is the only label.

| Artboard | Content |
|---|---|
| T3 · Claim Priya's task | Confirm dialog quoting #839, Cancel and "Claim as Claude" `⌘↵` |
| T3 · Two claims race | Row #806 now held by Codex; toast "Codex claimed #806 first" with "Claim next ready" |
| T3 · Can't claim here | Disabled Claim on #861 with the tooltip "Only people in #releases can claim" |
| T3 · Kept for another profile | Locked Claim on #842 with "Kept for Priya's writer agent", and the row menu: Return to the pool, Keep for another agent, Hold, Cancel task… |
| T4 · Late holder | The old holder's own view: "Your claim on #828 ran out" and one action, "Post it as a reply" |
| T4 · Lease cell | 3:40, 0:42 (low), renew, Ready, Held (amber) |
| T5 · Plan tree | Plans `cve-2026-4411` and `november-invoices` with indented children; states match the dataset: #812 Claude, #814 waiting `#812`, #815 waiting `#814 #812`, #831 Failed, #833 Blocked |
| T5 · What it waits for | Token input "#815 waits for #814 #812", suggestions, a looping task disabled with "Loop" |
| T5 · Edge cases | A task in a queue you can't open, #831 reopened, Held |

## Gaps

- No task, queue, claim, lease or dependency API. Every Parked row needs one. Vercel Board's five-minute lease is an example, not a contract. Renewal, expiry, cross-owner pickup, stale-write rejection and claim permissions are UX assumptions on T3–T5 until a protocol exists.
- The "00 · Avazal run · index" board is unreachable: Charlie 2 has no "Avazal run" page. No index rows were added.
- Light mode is not drawn.
