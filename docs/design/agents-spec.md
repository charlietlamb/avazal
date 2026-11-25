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

## Gaps

Parked on the boards and not built (no run data): child runs (A5, 15Q4-4), plan checklist, PR checks status, PR numbers on list rows, archive, unread state.
