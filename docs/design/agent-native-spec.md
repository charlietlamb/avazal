# Agent-native composer spec

Source: Paper file "Charlie 2", page "Agents · native v2": G · Agent flow · final row (steps 1–5), F3 · Run in a thread, F4 · Run chips + hover card. Index: "00 · Avazal run · index", section 22 (154–158). Replaced explorations E1–E5, E1a, F1 and F2 are on "Agents · orchestration · superseded". Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Plan: `docs/plans/agent-native.md`.

Decisions the boards carry:

- Tab changes mode, Shift+Tab changes agent. Tab returns to the agent you used last.
- The box never changes height. Agent mode swaps the Send button for the agent pill and changes the footer text.
- The prompt posts as you, in the channel, and the run lives under it as one card.
- Steering replies go to the agent only. They are not posted to the thread or to Slack.
- Local runs are visible to the team, like cloud runs. The This Mac group stays hidden on the web until the desktop bridge (AO-11) lands.

## Agent mode (G 1–2, index 154)

| Part | Value |
|---|---|
| Footer, message mode | Empty. Tab still enters agent mode, but no hint is shown |
| Footer, agent mode | "⇥ message" and "⇧⇥ agent" on the right, nothing else (Paper "Agents · composer + run preview v3", 1 · A) |
| Key cap | 16px tall, 4px sides, 3px radius, 10 / 16 mono |
| Agent pill | 24px tall, 4px radius, `selected` fill, 1px inset `border` ring |
| Pill, agent half | 14px mark, 12 / 16 medium name, caret, 5px gap |
| Pill, hairline | 1 × 12px `border` |
| Pill, Start half | "Start" 12 / 16 semibold, then "↵" in mono `ink-subtle` |
| Project chip (G 7) | Left of the pill, 24px, 4px radius, 6px sides: the project as plain 12px `ink-muted` text and a caret, no icon, no mono; fill only on hover or while its list is open. A click opens the "<agent> projects" list above it; the choice is kept per agent. One project shows the chip without a caret. Settings live here, never as `project=` text in the prompt |
| Motion | Pill fades in over 150ms; reduced motion shows it at once |

## Agent list (G 3, index 155)

| Part | Value |
|---|---|
| Surface | `SuggestionMenu` (the mention list surface), right-aligned to the pill, opening upwards, 256px wide |
| Group label | 11 / 14 medium `ink-subtle`: Cloud, then This Mac |
| Row | One per connected agent: 28px, 8px sides, 5px radius, 16px mark, 13 / 16 name, the project it will use in mono `ink-subtle` |
| Projects | An agent with more than one project shows a caret; → or a click opens a 224px "<agent> projects" list beside the row, ← goes back. Each agent remembers its last project |
| Selected row | Check on the right |
| Local row detail | Folder in mono, 11 / 14 `ink-subtle` |

## Run card (G 5, F3 · 1 and 3, index 156)

Under the prompt, in the channel and on the thread root.

| Part | Value |
|---|---|
| Card | Up to 576px wide, 6px radius, `fill-card`, 1px inset `border` ring, 8px above. Every state is the same card, so nothing jumps when a run settles |
| Row | One 36px row, 12px sides, 8px gap: mark, name (medium `ink-secondary`), repo in `ink-subtle`, one line, status and elapsed time, then Stop (ghost) while live |
| Line | Live: the shimmering activity (Thinking… or the text being written), else the current step in `ink-muted`. Settled: the result (or failure reason) in `ink-body`, one line, full text on hover. Empty while starting, since the status says Starting |
| Opens | The whole card opens the run in a side pane (hover lifts the fill and ring; one focus ring around the card). Stop, answers and the PR row sit above it as their own controls |
| Below the row | Only when there is something to act on, indented to the name: the open question in medium `ink` (three lines at most) with up to three numbered soft answers; the pull request as a 38px row (state-tinted icon, title, mono number, Review); the run's outputs |
| Slack | One reply, posted once and never edited: "<agent> thread started in Avazal", linking to the prompt message in Avazal (v3 · 3) |
| Steps | Every step is named: the agent's summary, else the tool name; the full step list lives in the run pane |
| Starting | The card appears the moment the prompt is sent, before the server answers: status "Starting" with the elapsed time, not yet clickable |
| Send to agent | Starting a run from a message's "Send to agent…" closes the dialog and leaves you in the conversation; the run appears under the message like a trigger's run. The dialog leads with "From ⟨author, preview, place⟩" in the trigger composer's "When" style |
| Needs you (G 6) | Answering shows Thinking… at once; the first answer, here or in the run, wins |
| Notification | When a run you started needs you, finishes or fails, one notification (native, else in-app) titled "<agent> needs you / finished / failed" with the run title. Skipped while you are looking at its thread; opens the run |
| Couldn't start | The same card position: "Couldn't start", the reason and Retry, which uses the same draft |

The body keeps its height while the transcript loads, so the stream does not move.

## Pinned bar and steering (F3 · 2, index 157)

| Part | Value |
|---|---|
| Bar | 36px, 10px from the pane sides, 8px under the thread header, `raised`, `shadow-card`, 1px inset `border` ring, 6px radius |
| Content | Mark, name, then the open question, the current step or the state, elapsed time, Stop and Open |
| Shows | Only while the run is live and its card is out of view; scrolling back hides it |
| Motion | Fades and slides 4px down over 150ms ease-out; none with reduced motion |
| Reply box | Header "Reply to <agent>" with "⇥ people"; placeholder "Steer the run…"; ⇥ switches to replying to people |
| Reply sent | The card and bar switch to Running · Thinking… at once, before the agent answers |
| Run pane | Opened beside chat, the run header is the pane bar: back and forward, mark, run title, agent and project, cost, menu, close |

## Run chips and hover card (F4, index 158)

| Part | Value |
|---|---|
| Chip | Same shape as the file and contact chips: mark, title, status glyph |
| States | Needs you is one fill step brighter; done, failed and cancelled are grey. Status shows by glyph and fill, never colour alone |
| Hover card | `HoverPreview`, 340px: who started it and where, the current step, Open thread and Open run. Space on the chip opens the run in a side pane |
| Outside Avazal | A plain link with the run title |

## Data

| Board | Reads | Writes |
|---|---|---|
| Agent mode, agent list | `GET /v1/agents/credentials` | Last agent in local storage (`avazal:last-agent:v1`) |
| Run card | `GET /v1/agents/runs`, `GET /v1/agents/runs/:runId/events` | `POST /v1/agents/runs` (idempotent per message and agent), `POST /v1/agents/runs/:runId/cancel`, `POST /v1/agents/runs/:runId/answers` |
| Notification | `GET /v1/agents/runs` (state changes of your runs) | Shown ids in local storage; desktop via the `notify` bridge |
| Pinned bar, steering | `GET /v1/agents/runs/:runId/events` | `POST /v1/agents/runs/:runId/messages`, `POST /v1/agents/runs/:runId/cancel` |
| Run chips, hover card | `POST /v1/refs/resolve` (`arun` refs) | — |

## Gaps

- **Diff count** ("3 files · +12 −48") on the card and hover card: **Parked**. No run event carries it; it comes from the pull request once the GitHub App lands (AO-9).
- **Segmented step bar** in the pinned bar: **Parked**. Runs do not report a planned step count.
- **This Mac** group: hidden until AO-11.
