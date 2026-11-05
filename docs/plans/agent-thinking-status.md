# Agent thinking status

Status: recommendation, 2026-11-05. Nothing built. Design: Paper "Charlie 2", page "Avazal run", section 15, and `docs/design/agent-status-spec.md`.

## Recommendation

Read the status from the socket the desktop app already holds, and relay it through the typing path.

- Slack sends the status to clients as an undocumented `ai_assistant_status` frame. It arrives on the `rtm.connect` socket that `SlackLive` opened for typing. No new connection is needed.
- No Slack API gives this to Avazal. The Events API has no such event, and nothing reads a status back.
- Add one frame to `SlackLive`, one relay route, one `AgentStatus` realtime signal and one slice of the web realtime model. No new service, table or stream.
- Coverage follows the desktop app. A web-only person sees the status only if a colleague's desktop is in that channel. A DM with an agent shows it only while that person's own desktop is running.

## What Slack does

Measured on `avazal.slack.com` on 2026-11-05. Parity Tester held the sockets, Jim Bob posted, and the bots were Avazal Dev and a throwaway agent app.

| Question | Result | How we know |
|---|---|---|
| Does the status reach the socket we already hold? | Yes. The same frame, in the same tick, on `rtm.connect` and on the web client's `wss-primary` socket | Both sockets logged side by side |
| Does it need the thread open? | No. The RTM socket has no view at all | Probe A |
| Does it reach people who didn't start it? | Yes. Jim started the thread, Parity got the frame | Probe A |
| Does it reach non-members? | No, not live. Parity left the channel and got nothing | Probe D |
| Does joining replay it? | Yes. Rejoining replayed both old statuses with their old `event_ts` | Probe D |
| Which conversations? | Plain channel threads and DM threads. `assistant.threads.setStatus` needs no agent feature, only `chat:write` | Probes A, J |
| Does an update send a frame? | Yes, a full frame each time | Probe A |
| Does an explicit clear send a frame? | Yes, `status: ""` | Probe A |
| Does a reply send a clear? | **No.** The status vanishes in Slack with no frame | Probes E, F |
| Does the 2 minute timeout send a clear? | **No.** 135 s of silence on the socket | Probe G |
| Can a late client catch up? | **No.** A new socket got nothing. A fresh web client drew nothing and no API body held the status | Probe H |
| Two agents, one thread? | Separate frames, keyed by `bot_user_id`, cleared separately | Probe N |
| `agents.sessions.setStatus`? | Same frame with `is_using_sessions: true`. `processing` sends text `is typing...`, `active` sends the clear, `suspended` and `closed` send nothing | Probe N |
| Are `username` and `icon_emoji` overrides passed on? | Yes, on the frame | Probe I |

Frame, as received:

```json
{
  "type": "ai_assistant_status",
  "channel_id": "C0CBU6N0XKK",
  "status": "is thinking...",
  "bot_user_id": "U0CBQCDCYVC",
  "thread_ts": "1793901133.865719",
  "status_type": "banner",
  "loading_messages": ["Reading the thread", "Checking the contract"],
  "event_ts": "1793901135.000100",
  "ts": "1793901135.000100"
}
```

Other things worth knowing:

- `status_type` is not a useful signal. One clear came through as `typing` after a reply had already ended the status.
- Slack's client does not show `status` as written. With no `loading_messages` it drew "Avazal Dev is working" for every status text we sent.
- Slack draws two looks. The channel stream gets a plain line under the root: icon and shimmering text. The open thread gets the pill above the composer: icon, text and spinner. Charlie's screenshot is the second. See `media/agent-thinking-status/`.
- Slack's docs say a `processing` session is not cleared by posting and moves to `active` after an hour. We did not measure either.

Not tested:

- A reply from a person typing in Slack. Jim's reply went through the API. It cleared the status, but it carried a `bot_id`.
- The Events API webhook during a status call. "No event" rests on Slack's docs and the event list.
- A real agent. Every status came from our own test apps, though Devin and Autumn are installed in the test workspace.
- Enterprise Grid and Slack Connect channels.

## Options

| Option | Sees third-party agents? | Web-only | New moving parts | Verdict |
|---|---|---|---|---|
| A. Slack API or Events API | No. `assistant_thread_*`, `agent_session_*` and `app_context_changed` go to the agent's own app. `setStatus` is write-only and needs that agent's bot token | — | — | Can't work |
| **B. Existing RTM socket in desktop main, relayed** | **Yes, all of them, measured** | Through a colleague's desktop | One frame, one route, one signal | **Recommended** |
| C. Hook the Slack web client's `wss-primary` socket | Yes, same frames | Same as B | A hidden Slack page kept alive per workspace | Same data, far more cost |
| D. Hold the Slack session on the server | Yes | Full coverage | Server stores `xoxc` tokens and `d` cookies for every person | Rejected. The session stays on the person's machine (`slack-session-sync.md`) |
| E. Guess: show "working" after someone mentions an agent | Invented | Full coverage | Rules per bot | Rejected. It would claim work nobody reported |

## Coverage

| Person | Channel thread | DM with an agent |
|---|---|---|
| Desktop, full sync on | Yes, from their own socket | Yes |
| Desktop, full sync off | Only through a colleague | No |
| Web, own desktop also running | Yes | Yes |
| Web only, a colleague's desktop is in the channel | Yes, by relay | No |
| Web only, nobody's desktop is in the channel | No | No |

The relayed audience is the same check typing uses: the viewer must belong to the conversation in Avazal. Nothing leaks beyond what Slack showed the relaying member, because Slack only sends the frame to channel members.

When there's no relay, Avazal draws nothing. It can't tell "no agent is working" from "nobody is listening", so it must not show an empty or failed state.

## Service shape

Service test: a new `AgentStatus` service fails the deletion test. `SlackLive` already owns the socket and `ChatRealtime` already owns who may publish and who hears it. A new tag would only forward to them. So this is two new operations on existing services, plus pure values.

```
Slack ── ai_assistant_status ──► SlackLive (desktop main)
                                   decode, drop stale, bound text
                                   │ POST /v1/realtime/slack-agent-status
                                   ▼
                                 ChatRealtime.slackAgentStatus
                                   viewerOfExternal, slack only
                                   │ pg_notify chat_realtime, AgentStatus signal
                                   ▼
                                 ChatHints ─► /v1/chat/events ─► realtime-store
                                   audience: conversation member   withAgentStatus, expiry
```

**Schema** (`packages/schema`). `SlackAgentStatusSeen` beside `SlackTypingSeen`, and `ChatAgentStatusFrame` beside `ChatTypingFrame`:

```ts
const StatusText = Schema.String.pipe(Schema.maxLength(120));

export const SlackAgentStatusSeen = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  channelId: ExternalId,
  threadRootId: ExternalId,
  memberId: ExternalId,
  status: StatusText,
  loadingMessages: Schema.Array(StatusText).pipe(Schema.maxItems(10)),
  displayName: Schema.optional(StatusText),
  session: Schema.Boolean,
  eventTs: Schema.String,
});
```

The bounds matter. The signal rides `pg_notify`, whose payload limit is 8000 bytes, and a failed notify would drop the status. Eleven strings of 120 characters fit even at four bytes a character. Desktop truncates before it sends.

**Desktop** (`slack-live.ts`). The file is already 259 lines, so frame decoding moves to `slack-live-frames.ts`, a pure module.

- Add `AiAssistantStatus` to the `Frame` union, with everything Slack may drop marked optional.
- `Stream.takeWhile` currently narrows to `user_typing`. It becomes "not `goodbye`".
- `report` becomes a `Match` over the frame, and the new arm calls `api.agentStatusSeen`, caught and logged like `typingSeen`.
- Drop frames whose `event_ts` is older than the expiry window, which handles the replay on join.

**Server.** `ChatRealtime.slackAgentStatus` follows `slackTyping` line for line: `viewerOfExternal`, Slack only, then `notifyRealtime`. `audience` gets an `AgentStatus` arm with the conversation check and no "not yourself" clause, since the member is the agent.

`RealtimeApiLive` gets one handler. `routes/chat/events.ts` gets a key of `AgentStatus:<conversation>:<thread>:<agent>` and a named `agent-status` frame. The existing 250 ms latest-per-key window then gives throttling for free, and collapses the same frame relayed by several desktops.

**Web.** `agent-status-model.ts` holds pure functions beside `realtime-model.ts`:

| Function | Rule |
|---|---|
| `withAgentStatus` | Key is conversation, thread, agent. Ignore an older `eventTs`. Empty status removes the entry |
| `withThreadReply` | A reply removes non-session entries in that thread, unless its `ts` is older than the status |
| `agentStatusIn` | Live entries for a place |
| expiry | 2 minutes, or 1 hour when `session` is true |
| `Resync` | Drop everything, since clears may have been missed |
| display text | `loadingMessages` rotate; otherwise `<Agent> <status>`; session `is typing...` or nothing shows `<Agent> is working` |

Because Slack sends no clear on reply or timeout, these two client rules are required, not polish. The reply rule hangs off the same hook as `useTypingClearsOnMessage`, so the pill leaves in the same render the reply appears. No gap, no overlap.

**Tests.** Unit tests for the frame decode and model. `SlackFake` gets an `agentStatus` control, and a web spec follows `39-slack-typing.spec.ts`. `test:real-slack` gets a step where Avazal Dev sets a status and Avazal shows it. That step is also the early warning if Slack changes the frame.

## How it fits the live streams

| Stream | Fit | Why |
|---|---|---|
| `chat_realtime` hints (typing, presence) | **Use this** | Ephemeral, fire and forget, conversation audience, already on every client |
| `chat_events` | No | Durable rows with a sequence. A status is gone in 2 minutes and needs no history |
| `/v1/notices/events` | No | Per-person rules, cursors and resume. A status isn't a notification, and resuming would replay stale work |
| New SSE stream | No | It would duplicate `/v1/chat/events` |

`/v1/chat/events` only runs while `/chat` is mounted. That suits this: the pill only exists inside a conversation.

The signal is named `AgentStatus`, not `Slack…`. Only the ingress route is Slack-specific, so Avazal's own runs (`agents.md`) can publish the same signal later.

## Risks

- The frame is undocumented and could change without notice. Failure is quiet: the pill stops appearing and nothing else breaks. The real-Slack step catches it.
- This reads a private client channel, as typing already does. It adds no new access, but it is the same terms-of-service position.
- A desktop that drops mid-status can leave a session pill up for as long as an hour, since a session has no reply rule. A legacy pill is gone in 2 minutes at worst. Decision 3 covers this.
- A `suspended` session sends no frame, so the pill would keep spinning while the agent waits for the person. Slack may do the same; we didn't check its display.
- Any member can post any status into a conversation they belong to, as with typing. Text is rendered as plain text only.

## Build order

1. Schema, server route and signal, with tests. Additive.
2. Desktop frame and relay. Needs a desktop release.
3. Web model and UI on `/dev/chat`, then live. Ships through Vercel and shows nothing until step 2 reaches people.
4. `SlackFake`, web spec and the real-Slack step.

## Decisions for Charlie

1. **Web-only coverage.** Recommended: accept it, and say nothing in the UI when there's no relay. The alternative is server-held sessions, which we rejected.
2. **After a timeout.** Recommended: the pill fades and nothing replaces it, as in Slack. The alternative is a quiet "Autumn stopped updating" line, but an agent can still reply after the 2 minutes, so the line could be wrong.
3. **Session agents.** Recommended: honour Slack's 1 hour, because long runs are the point of sessions. The alternative is a shorter cap such as 15 minutes, which limits a stuck pill but hides real long work.
4. **Status text.** Recommended: show the agent's real `status` text when there are no `loading_messages`, which says more than Slack's "is working". The alternative is exact Slack parity.

## Evidence

- `media/agent-thinking-status/slack-thread-pill.png`: pill in the open thread, line in the channel, both rotating `loading_messages`.
- `media/agent-thinking-status/slack-channel-line.png`: the channel line alone.
- `media/agent-thinking-status/slack-dm-default-text.png`: DM with a custom `status`, drawn as "Avazal Dev is working".

Left behind in the test workspace:

- Avazal Dev is a member of `#parity`, and an archived `sprobe-*` channel remains.
- The Avazal Dev install was re-authorized by Parity Tester with its existing bot scopes.

The throwaway agent app is deleted and all probe messages are removed. Nothing touched Autumn's workspace.

Sources:

- [`assistant.threads.setStatus`](https://docs.slack.dev/reference/methods/assistant.threads.setStatus)
- [`agents.sessions.setStatus`](https://docs.slack.dev/reference/methods/agents.sessions.setStatus)
- [Agent sessions](https://docs.slack.dev/ai/agent-sessions)
- [Developing an agent](https://docs.slack.dev/ai/developing-agents)
- [`assistant_thread_started`](https://docs.slack.dev/reference/events/assistant_thread_started)
- [slk PR 314](https://github.com/gammons/slk/pull/314), the first public note of the frame
