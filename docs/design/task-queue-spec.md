# Task queue spec

Source: Paper file "Avazal board", page "Tasks · round 3", boards T1–T9 in a 3 × 3 grid with their names as canvas labels. Round 2 and the first pass are on "Tasks · superseded". Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values were read with `get_jsx` and `get_computed_styles` (dark only) and mapped to tokens in `packages/ui/src/styles/theme.css`.

Structure follows Vercel Board (sidebar of queues and activity, a task opens as a thread, state on every task) rendered in Avazal's Agents components. Round 3 starts from the first pass and keeps its density, thread and details pane.

Rules the boards carry:

- One primary action per surface. Everything else is ghost or text.
- Amber (`attention`, `#E8B862`) only where a task needs a person: Needs you, Held, Stuck. Nothing else is coloured.
- State comes from the group a row sits in and its mark, not from coloured words. No decorative timestamps, hints or captions.

## Reference

The pages named in `docs/plans/agents.md`, `agent-orchestration.md` and `agent-native.md` ("Agents", "Agents · orchestration", "Agents · native v2") are not in Charlie 2. Its pages are listed in the Gaps. Neither is "Avazal run", nor the "00 · Avazal run · index" board. The boards match the built Agents UI instead: `components/agents/sidebar/run-row.tsx`, `run-section.tsx`, `agents-sidebar-head.tsx`, `pane/run-pane.tsx`, `pane/pane-row.tsx`, `run-header.tsx`, `agent-mark.tsx`, `run-state-mark.tsx`.

## Planes

The planes come from the shell board "Shell · Notifications in the rail · list in the sidebar" → N0 in Charlie 2, checked against `apps/web/src/components/shell/app-panel.tsx` and `app-sidebar-style.ts`. All six boards that show the sidebar use them, the skeleton (T7) included.

| Part | Value | Token |
|---|---|---|
| Ground | `#000000` under the rail and the sidebar; neither has a fill or a rule | `background` (Paper `work-ground`) |
| Rail | 48px, full height, 46px top padding so the traffic lights clear it | |
| Sidebar column | 252px, full window height, `px-2`. A 40px top row holds back and forward on the right, then the 44px head. | `SIDEBAR_PANEL` |
| Content column | Tab strip (40px) and panel only; the strip never crosses the sidebar | `AppPanel` |
| Panel | `#141415`, 10px radius, 1px `#FFFFFF14` edge, 8px inset right and bottom, `overflow-clip` | `panel`, `rounded-pane`, `border`, `PANEL_SURFACE` |
| Shadow | none | |

The board and the build disagree on one value: N0 draws a 1px `border` edge and `PANEL_SURFACE` uses 0.5px `border-thin`. The boards follow N0 (1px), since boards are the source of truth; at 2× the build renders the same colour at half the width.

## T1 · Queue

| Element | Value |
|---|---|
| Header | 44px, `pl-4 pr-3`, 8px gap, 0.5px `border` rule below: "Tasks" 15 / 20 semibold `ink` (−0.014em), Open / Mine / Finished segmented tabs, search (28px ghost), "New task" + `T` keycap, the one primary: 28px, `pl-2.5 pr-1.5`, 6px radius, `ink` fill |
| Table | Bordered card on the panel; rows ruled by a 1px inset `#FFFFFF0D` line (5% white, nearest token `border-subtle`) |
| Groups | Needs you, Claimed, Ready, Waiting; header row with a chevron, 13 / 18 medium `ink`, count 12 / 16 `ink-subtle`. Empty groups hide. |
| Row | 36px. `#` 64px, `pl-4`, 12 / 16 mono `ink-subtle`. Task flex, 13 / 18 medium `ink`, one line. Queue 112px, Owner 150px (16px mark, 4px radius), State 236px, Lease 104px |
| State | Needs you: 6px amber dot and the question. Claimed: 14px agent mark and name. Waiting: dashed ring and the `#ids` it waits for |
| Lease | Short bar showing time left, then the time, 12 / 16 tabular |
| Claim | Shown on the hovered Ready row only: 24px `chip` button "Claim" + `C` keycap |

## T2 · Task open

| Element | Value |
|---|---|
| Header | 44px: back, `#` mono, title 15 / 20 semibold, state pill (agent mark + "Claimed"), more, side pane toggle |
| Thread | Messages as in chat, 12px apart: 32px avatar (8px radius), 12px gap, name 14 / 20 semibold `ink`, time 12 / 16 `ink-subtle`, body 14 / 21 `ink-body`. The task card under the first message: agent, lease bar and time left, Stop run (ghost) and Open run (the primary). |
| Work log | Quiet milestone rows, 12px marks, 13 / 18 `ink-muted` |
| Details pane | 300px, "Details" heading 32px, rows 30px min with an 84px label column 12 / 16 `ink-faint`: State, Holder, Lease, Owner, For, Queue; then Needed by with the tasks that wait on this one |
| Composer | Shared composer, "Reply to Claude…" |

## T3 · Claiming

Six cells: split Claim with the agent menu (the agent the queue locks shows a padlock and can't be picked), claim someone else's task (confirm dialog that quotes their words, primary "Claim as Claude" `⌘↵`), what an agent takes on its own, kept for another profile, two claims racing (toast with "Claim next ready"), can't claim here (disabled Claim with the reason in a tooltip).

## T4 · Leases and a stale write

The thread of #828 after the lease ran out. The late result from the old holder renders as a "Not applied" card (`fill-card`, 1px `border-subtle`, 13 / 20 `ink`) with "Show what it sent", never as a message. Lease cell states: running, low, renew, ready, held. The late holder's own view offers one action, "Post it as a reply".

## T5 · Dependencies

Plans as bordered tables with indented children; the result is the state column. A failed dependency makes the waiting task Stuck (amber) with one primary, "Reopen #831". The "waits for" field is a token input; adding a task that would loop is disabled with "Loop".

## T6 · From Slack · completed

T2's layout for a task Tom created from Slack. The work log starts "Tom created it in Slack". The details pane swaps Lease and Holder for a "Slack thread" card that mirrors the replies in #support. Only one action, "Open run".

## T7 · Loading

The queue table with skeleton bars at the loaded rows' geometry: same column widths, 36px rows, the same group rows. The header and planes render as loaded, so nothing moves when data arrives.

## T8 · Empty

The 16px tasks glyph and "No open tasks" (13 / 18 medium `ink-body`), 12px apart, centred in the panel with 64px bottom padding. The header keeps "New task" as the only action. The sidebar's queue counts are hidden.

## T9 · Error

"Couldn't load tasks" 13 / 18 medium `ink` and one `chip` button, "Try again". "New task" is hidden while the queue can't load.

## Data

Routes that exist today are in `packages/schema/src/agents/runs/runs-api.ts` (`/v1/agents/runs`) and `decisions-api.ts` (`/v1/agents/asks`). Nothing serves tasks, queues, claims, leases or dependencies, so those elements are Parked.

| Board | Reads | Writes |
|---|---|---|
| T1 Queue | Parked: task list by queue and state. Agent rows in the sidebar: `GET /v1/agents/runs`. Needs you: `GET /v1/agents/asks` | Claim: Parked |
| T2 Task open | Task, lease, dependents: Parked. Run card and work log: `GET /v1/agents/runs/:runId`, `GET …/:runId/events` | Reply: `POST /v1/agents/runs/:runId/messages`. Stop run: `POST …/:runId/cancel` |
| T3 Claiming | Queue policy (locked agent, who may claim): Parked | Claim as an agent: Parked; it would start a run with `POST /v1/agents/runs` |
| T4 Leases | Lease history: Parked. Run thread: `GET /v1/agents/runs/:runId/events` | Renew, reject a stale write: Parked |
| T5 Dependencies | Plans and edges: Parked | Edit what a task waits for, reopen: Parked |
| T6 From Slack | Run: `GET /v1/agents/runs/:runId`. Slack mirror: the run's `source` and the Slack thread | Reply: `POST /v1/agents/runs/:runId/messages` |
| T7 Loading | Same as T1 | |
| T8 Empty | Same as T1 | New task: Parked |
| T9 Error | Same as T1 | Try again refetches T1 |

## Gaps

- No task, queue, claim, lease or dependency API. Every Parked row above needs one. Vercel Board's five-minute lease is an example, not a contract. Renewal, expiry, cross-owner pickup, stale-write rejection and claim permissions are UX assumptions on T3–T5 until a protocol exists.
- The "00 · Avazal run · index" board is unreachable: Charlie 2 has no "Avazal run" page, and a text search for the index board found nothing. No index rows were added.
- Charlie 2's pages are: references; New tab · search trigger · 4 directions; New tab · default dither backgrounds; Chat · Priority · rules; Agents · flows · 3 styles; Shell · Notifications in the rail · list in the sidebar; Files · Slack canvases by channel; Multi-pane · seam · 5 variants; Chat · Jump to newest (⌘J); Tickets · Minimal detail; Todos · New item dialog (Linear-style); Superseded · Workspace navigation exploration; Agents · screen polish · 5 directions; Avazal run · superseded; Work · Slack to shipped · E2E; and seven "zz delete" pages.
- Light mode is not drawn.
