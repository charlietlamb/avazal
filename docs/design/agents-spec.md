# Agents page spec

Source: Paper file "avazal premium", page "Agents · premium · round 1" (`p-M-4`), direction A · Triage. Boards: 18W5-4 (index), 13QN-4 (A1 run list + New run), 14DM-4 (A2 open run), 17PT-4 (A2 light), 14OO-4 (A3 waiting on you), 15GD-4 (A4 failed + long title), 15ZV-4 (A6 empty), 166S-4 (A7 skeleton). Paper is the source of truth: board first, then this spec, then the code.

A refinement of today's page, not a new model: runs start from the New run pane (composer, target, captain and agent pickers) and are managed from the sidebar (open, steer, stop, cancel).

## Run list

Sidebar source: Paper “Charlie 2”, “Avazal run”, A1 · Agents sidebar · Collapsed history (B5HP-1). This supersedes the sidebar treatment on the older boards; the conversation is unchanged.

Owner: `apps/web/src/components/agents/sidebar/`, grouping in `apps/web/src/agents/run-sections.ts`.

| Element | Value |
|---|---|
| Navigation | One New run action with a quiet filled row and its existing keyboard shortcut. Filter stays in the header; Coding agents opens settings. |
| Groups | Needs you, Running, Recent, History, in that order. Empty groups are hidden and only the first two show counts. Shared `SidebarSection` headings, 12px type and compact spacing. |
| Row | 28px `SidebarItem` row: state mark, title (one line, truncated), relative time. |
| State mark | Amber dot for Needs you, live mark for Running, red mark for Failed (`run-state-mark.tsx`). |
| Recent | The five most recently updated idle, cancelled or failed runs, newest first. Failed runs keep their per-row status mark. |
| History | A collapsed disclosure below a hairline. Older runs and completed or undone runs are available here, newest first. Filtering matches titles across all groups and reveals matching History rows without changing the disclosure preference. Opening or collapsing History does not change the open run. |
| Empty (A6) | "No runs yet" list empty state beside the New run pane. |
| Skeleton (A7) | Placeholder runs rendered through the same rows (`run-placeholders.ts`, `SkeletonScope`); geometry matches loaded rows, no layout shift. |

## New run (A1)

Source: Paper “Charlie 2”, “Avazal run”, A1 · New run · Composer canvas (B5PB-0). The run editor and its layout studies are superseded.

- New run is a blank writing surface, not an overview and not an automatic reopen of the latest thread. Existing threads stay in the sidebar’s triage and history groups. The canvas is the same with or without recent activity.
- In the main Agents view, start the default New tab dither at the top of the panel, without a separate New run header or personal photo settings. Split panes keep their standard pane controls. Center a writing lane up to 720px wide, above the vertical midpoint, with “What should we work on?” and the shared outlined composer. The lane shrinks to fit and its top stays put as the draft grows.
- New tab offers **New agent run** below search. It turns the same tab into **New run**, reusing the prompt, pickers, and attachments. The tab slot, sidebar and chosen backdrop stay put. **Back to search** keeps the draft in that tab for the session; closing the tab discards it. Starting a run opens it in Agents.
- Put the prompt first and keep autofocus. Agent, target and Captain (when available) share the composer footer with Start run. Pickers can wrap in narrow panes without pushing Start run offscreen.
- Empty prompts cannot start; Enter submits and Shift+Enter adds a line. Draft prefill, mention picking, image paste/drop, route notices and errors retain their existing behavior. The no-agent screen and contextual run dialog are unchanged.

| Board element | Source |
|---|---|
| Backdrop | Shared default New tab dither; no new data |
| Agent and target | `GET /v1/agents/connections` and the existing target picker |
| Captain | Captains for the selected connection and target |
| Task, images and Start run | Local draft; `POST /v1/agents/runs` |
| Mention picker | `GET /v1/refs/search` |

## Open run (A2)

Owner: `apps/web/src/components/agents/run-panel.tsx`, `thread/`, `pane/`.

- Conversation first. Milestones (pull request opened, question asked, state changes) are quiet inline rows (`milestone-row.tsx`).
- Header: title on one line (long titles truncate), status, Side pane toggle.
- Details panel (`run-pane.tsx`), hideable: Status, Agent (+ key owner), Target, Started from, Model · cost, Pull request, Steps (count + summary).
- Running runs can be steered, stopped and cancelled from the composer and the run menu, as today.

## Waiting on you (A3)

The question renders as an answer card with numbered options (keys 1–9). Answering folds the card to the chosen option and "Answered by …"; the run leaves Needs you.

## Failed (A4)

The real failure reason from the run's final state, a red Failed status, and an ended composer with Run again and Edit prompt (`run-ended.tsx`, `use-rerun.ts`). Edit prompt opens New run with the prompt filled.

## Data

| Board element | Source |
|---|---|
| Groups, History, marks, titles, times | `GET /v1/agents/runs`, using `RunView.state`, `title` and `updatedAt`; grouping and filtering are local. |
| Started from | `RunView.source` |
| Model · cost | `Transcript.usage` (`model`, `costUsd`) |
| Pull request | latest `PullRequest` transcript part |
| Steps | transcript step parts |
| Question / answer | `Question` transcript part |
| Failure reason | final transcript state |

## Cloud sessions (C6)

Source: Paper "Charlie 2", page "Avazal run" (`p-2D-0`). Boards: B39O-0 (A2 pick an agent), B3M6-0 (A2 Mac offline), B3U8-0 (A2 browser fallback), B3FX-0 (A3 connect an agent), B42A-0 (A3 OAuth and routine states), B44Q-0 (A6 settings), B47T-0 (A8 link-only run card). Every surface reads `ROUTES`, `ROUTE_COPY` and the connection's `Access`; no component names a vendor.

- **Picker (A2).** One row per usable connection, badge from `accessBadge`: "your plan · {Mac}" with the online dot, "routine", the OAuth account, "API key ••••hint", "Shared · …". "Connect an agent…" opens settings with the dialog. A plan picked while its Mac is offline shows a grey dot on the chip.
- **Route notice (A2).** Under the composer, from `routeNotice`. In the desktop app an offline Mac reads "{Mac} is offline. The run starts when it's back." with "Use {short}" for the same agent's next connection. In the browser a plan reads "Your {plan} plan runs from the Avazal app on your Mac." with "Open in {agent} ↗", and Start is disabled.
- **Connect an agent (E · Dropdown).** Paper "Avazal 2", page "Connect an agent · redesign" (`p-2I-1`), board BCSI-0 (E1–E5 dialog, P1–P4 page); supersedes B3FX-0 and B42A-0. A form-width dialog: an "Agent" dropdown (shared `LabelledSelect`, agent mark + name, `CONNECTABLE` order), then a "Connect with" segmented choice only when `routesOf` returns more than one route, best first and preselected. Below it the chosen route inline: key field (the key's prefix redirects to its agent), routine paste (URL and token, personal), OAuth (sign-in in a new tab, waiting, connected as), Mac link (registered Macs with version · sign-in · plan) or "Waiting for your Mac" when none is online. One primary button; no other agents and no statuses.
- **Coding agents page (E · P1–P4).** Only what the user connected. "Connections": agent mark, name, route detail (wraps), Online/Offline/Connected or the `ROUTE_COPY.broken` label with Reconnect, which reopens the dialog preselected on that agent and route. "Computers": one row per Mac with Online or "Offline · seen {ago}", its tools nested beneath with their mark, plan · version · repos and Signed in/Signed out. Empty is one line, "No agents connected yet.", with the Connect an agent button.
- **Link-only run card (A8).** Any run whose route has `transport: "link"` shows "Working in {agent}", "Waiting for its pull request · started {ago}", the route's short label and "Open in {agent} ↗" until it settles; the settled card then shows the pull request.

| Board element | Source |
|---|---|
| Routes and their order | `ROUTES`, `routesOf`, `CONNECTABLE` |
| Row titles, actions, badges, broken and reconnect copy | `ROUTE_COPY` (`route-copy.ts`) |
| Connections, status, shared | `GET /v1/agents/connections` |
| Paste a key or routine, link a Mac | `POST /v1/agents/connections` (`PasteKey`, `PasteRoutine`, `LinkDevice`) |
| OAuth start | `POST /v1/agents/connections/oauth` → sign-in URL; callback `GET …/oauth/callback` |
| Macs, CLIs, last seen | `GET /v1/agents/devices` |
| Plan online, device name | `Access.Device` |
| Link-only card | `RunView.access`, `routeOf(...).transport`, `RunView.externalUrl` |

## Identities (I5)

Source: Paper "Avazal 2", page "Connect an agent · redesign", Identities · A boards (B8M9-3). Plan: `docs/plans/agent-identities.md` phase I5. Owner: `apps/web/src/components/settings/agents/identities/`.

- **List.** Title "Identities". A bot banner sits above the list: install when no Slack workspace has the bot ("Install the Avazal bot"), reinstall when any workspace reports `reinstall` or is missing scopes. Rows: avatar, name, `@handle · fronts · posting` (wraps), Personal/Org badge, status (Active, Needs reinstall, No keys, Paused, in that priority) and a row menu.
- **Create/edit dialog.** Wide `DialogFrame`. Picture block (presets, upload, inline crop, error ringed with an alert line), Name and Handle with taken and teammate-name errors, then Scope, Fronts, Can, In and Prompted by pickers (shared menus). Choosing Org sets Prompted by to everyone and greys out Post as me. "Posts in Slack as" is a radio list (Shared Avazal bot, Post as me with a confirm) with a Slack preview that follows the bot's persona capability and the choice; "Post as me when the bot can't" is a switch for personal, owner-only identities.

| Board element | Source |
|---|---|
| Install, reinstall, missing scopes, persona capability | `GET /v1/agents/bot` |
| Identities, scope, fronts, posting, fallback | `GET`/`POST /v1/agents/identities`, `PATCH`/`DELETE …/:id` |
| Name and handle errors | `HandleTaken`, `IdentityInvalid` |
| Fronts picker | `GET /v1/agents/connections` |

## Gaps

Identities: A Slack app per identity (I4) was dropped by owner decision, so there is no own-app option.

Parked on the boards and not built (no run data): child runs (A5, 15Q4-4), plan checklist, PR checks status, PR numbers on list rows, manual archiving, unread state.

A6 draws a "Default" chip and "Used 2h ago" on connection rows. Neither has an API yet (`is_default` and a last-used time on connections), so both are parked.
