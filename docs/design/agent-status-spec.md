# Agent status spec

Source: Paper file "Charlie 2", page "Avazal run", section 15 (y=23000): Agent status · channel + thread, Dark and Light (125); Agent status · states (126). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. The signal and its limits are in `docs/plans/agent-thinking-status.md`.

Decisions the boards carry:

- Two looks, as in Slack. The thread gets a pill, the channel gets a quiet line.
- Neutral colours only. No brand, no tinted banner, no error colour.
- The pill sits in the message list, not a reserved slot, so a reply can take its place.
- The status is separate from typing. A person typing stays in the row under the composer, and both can show at once.
- When Avazal doesn't know, it draws nothing. There is no "agent status unavailable" state.

## Thread pill (125)

Last row of the replies in the thread pane, and in a DM thread. It sits in the avatar lane, with the same 20px sides as a reply.

| Part | Value |
|---|---|
| Slot | 6px top and bottom, 20px sides, `shrink-0` |
| Pill | 28px tall, 5px left, 9px right, 6px gap, 8px radius, `chip` fill, no border |
| Mark | 18px avatar (`ChatAvatar size="row"`) |
| Text | 13 / 18 `ink-secondary`, truncating, 320px at most or the pane width |
| Spinner | `RingSpinner`, 12px, `ink-muted` arc |

## Channel line (125)

Under the root message and its reply count, in the message text column. Clicking it opens the thread.

| Part | Value |
|---|---|
| Row | 24px, 6px gap |
| Mark | 16px avatar (`ChatAvatar size="xs"`) |
| Text | 13 / 18 `ink-muted`, with a slow `ink-faint` shimmer across it, 2s |

No spinner here: the shimmer does that job, and a channel can hold several lines.

## Text (126)

Order, first match wins:

1. `loadingMessages`, rotating. Each shows for 3s and crossfades over 150ms.
2. `<Agent> <status>`, such as "Autumn is searching files". A status that starts with a capital stands alone, such as "Thinking...".
3. `<Agent> is working`, when there's no text or the frame comes from a session agent.

A new frame replaces the text at once. The mark and spinner stay still, and the pill's width eases over 150ms. `displayName` from the frame replaces the agent's name when Slack sends one. Text is plain, with no links or mentions.

Reduced motion: no shimmer, no crossfade, and the spinner holds still.

## Several agents (126)

| Case | Look |
|---|---|
| Two in one thread | A pill each, 6px apart, wrapping when the pane is narrow. Each clears on its own |
| Three or more in one thread | One pill: marks 2px apart, "3 agents working", no rotating text |
| Two or more on a channel line | The same rule: marks, then "2 agents working" |
| Different threads in one channel | Each root keeps its own line |

## Clearing (126)

| Trigger | Result |
|---|---|
| Reply lands in the thread | Pill and line go in the same render as the reply, for non-session agents |
| Agent clears its status | Goes at once |
| No update for 2 minutes, or 1 hour for a session agent | Fades out over 200ms. Nothing replaces it |
| Event stream resyncs | All statuses drop with no fade |

A failure arrives as the agent's own message and clears like any reply. Avazal never writes a failure for it.

## No layout shift

The pill is a list row, so it adds 40px to the thread when it appears and the list sticks to the bottom as it does for a reply. When a reply replaces it the list changes once. The channel line follows the same rule. The composer never moves. See the `no-layout-shift` skill.

## Data

| Board | Reads | Writes |
|---|---|---|
| 125, 126 | `agent-status` frame on `GET /v1/chat/events` | None |
| 125, 126 | Agent name and icon from the chat directory, by `memberId` | None |
| Relay (no board) | None | `POST /v1/realtime/slack-agent-status` from desktop main |

Frame: `workspaceId`, `conversationId`, `threadRootId`, `memberId`, `status`, `loadingMessages`, `displayName`, `session`, `eventAt`.

## Gaps

- Coverage depends on a desktop app listening. See the coverage table in `agent-thinking-status.md`.
- A client that opens mid-status shows nothing until the next update. Slack's own client does the same.
- `icon_emoji` and `icon_url` overrides: emoji overrides arrive on the frame, `icon_url` wasn't measured. Until decided, the pill uses the agent's own icon.
- A `suspended` session sends no frame, so nothing marks "waiting on you".
- Slack's stop button is not drawn. It needs a client call we haven't looked at.
- Not drawn: any sidebar or tab hint that an agent is working elsewhere.

## Composition

| Block | Built from | Where |
|---|---|---|
| Thread pills | `ThreadAgentStatus`, `AgentStatusPill`, `AgentStatusMarks`, `AgentStatusText` | `components/chat/agent-status/` |
| Channel line | `MessageAgentLine`, shown by `MessageThread` | same |
| State | `useAgentStatuses`, `useAgentsWorking` | `chat/use-realtime.ts` |
| Rules | Pure functions | `chat/agent-status-model.ts` |

Preview: `/dev/chat?scene=agent` and `?scene=agents`, then open a conversation.
