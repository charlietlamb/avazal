# Agents page spec

Source: Paper file "avazal premium", page "Agents · premium · round 1" (`p-M-4`), direction A · Triage. Boards: 18W5-4 (index), 13QN-4 (A1 run list + New run), 14DM-4 (A2 open run), 17PT-4 (A2 light), 14OO-4 (A3 waiting on you), 15GD-4 (A4 failed + long title), 15ZV-4 (A6 empty), 166S-4 (A7 skeleton). The New run composer is the C6 "Outlined" style (page `p-I-1`, RVC-3 dark / S5A-3 light). Paper is the source of truth: board first, then this spec, then the code.

A refinement of today's page, not a new model: runs start from the New run pane (composer, target, captain and agent pickers) and are managed from the sidebar (open, steer, stop, cancel).

## Run list (A1, A3, A4)

Owner: `apps/web/src/components/agents/sidebar/`, grouping in `apps/web/src/agents/run-sections.ts`.

| Element | Value |
|---|---|
| Groups | Needs you, Running, Idle, Failed, in that order; empty groups are hidden. Heading carries a plain count. Built with the shared `SidebarSection` (`packages/ui`), also used by the Notifications sidebar (`home-screens-spec.md` 19b). |
| Row | 28px `SidebarItem` row: state mark, title (one line, truncated), relative time. |
| State mark | Amber dot for Needs you, live mark for Running, red mark for Failed (`run-state-mark.tsx`). |
| Idle cap | First five rows, then "Show N more". |
| Empty (A6) | "No runs yet" list empty state beside the New run pane. |
| Skeleton (A7) | Placeholder runs rendered through the same rows (`run-placeholders.ts`, `SkeletonScope`); geometry matches loaded rows, no layout shift. |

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
| Groups, marks, titles, times | `RunView` (`state`, `title`, `updatedAt`) |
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
- **Connect an agent (A3).** One dialog. Agents with several routes are grouped with their routes nested in `ROUTES` order (best first); single-route agents follow as named rows. Each row ends in its `ROUTE_COPY.action`, the connected hint, "Shared", or Reconnect when broken. Steps: key paste (the key's prefix picks the agent), routine paste (URL and token, personal), Mac link (lists registered Macs with each CLI's version, sign-in and plan), OAuth (opens sign-in in a new tab, then waits and polls until the connection arrives), connected, broken (`ROUTE_COPY.broken` and `reconnect`), failed.
- **Settings (A6).** "Yours", "Shared with {workspace}", then one card per registered Mac headed by its name and "Seen {ago}", with a row per CLI: version · signed in · plan, and its repo count. Rows show Online/Offline for plans and the broken label with Reconnect.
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

## Gaps

Parked on the boards and not built (no run data): child runs (A5, 15Q4-4), plan checklist, PR checks status, PR numbers on list rows, archive, unread state.

A6 draws a "Default" chip and "Used 2h ago" on connection rows. Neither has an API yet (`is_default` and a last-used time on connections), so both are parked.
