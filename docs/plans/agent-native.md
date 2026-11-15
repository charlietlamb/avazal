# Agent-native composer plan

Status: built except AN-8 (This Mac), 2026-11-15. Design: `docs/design/agent-native-spec.md`. Start agent runs from the message box you already use. Tab switches the message box into agent mode, Shift+Tab picks the agent, and Enter posts your prompt and starts the run in the same thread. The run then lives in that thread as one live card, folds into a pinned bar when you scroll past it, and can be pasted anywhere as a chip.

This plan builds on `agent-orchestration.md`. Runs, the watcher, the event log, `fold`, the Slack run card (`RunSlack`), Slack follow-ups and the New run dialog already exist, and this plan adds no new vendor or harness work. Steps land as AN-0 to AN-8.

## How to read this

One box is one unit of work, and each box names the evidence that checks it. Every step leaves `bunx ultracite check`, `bun run typecheck`, `bun run knip` and `bun run test` green. Web work follows `charlie`, `design-system`, `design-engineer`, `no-layout-shift` and `animations`. Server work follows `effect`, `effect-composition` and `code-standards`.

## Designs

Paper file "Charlie 2", page "Agents · native v2".

| Board | Shows |
|---|---|
| G · Agent flow · final row | The full flow: message → Tab → Shift+Tab list → list closes → run starts |
| F1 · Agent mode | Tab splits Send into the agent and Start, and the footer says where the run posts |
| F2 · Shift+Tab · floating agent list | The list grouped into Cloud and This Mac, a filter when you click, and a local agent's folder in the footer |
| F3 · Run in a thread | The live card on the prompt, the pinned bar after scrolling, and the done state with Review PR |
| F4 · Run chips + hover card | The inline chip, its four states and the hover card |

## Keys

| Where | Key | Does |
|---|---|---|
| Message box, message mode | ⇥ | Enter agent mode with the last agent you used |
| Message box, agent mode | ⇥ | Back to message mode, keeping the text |
| Message box, agent mode | ⇧⇥ | Open the agent list and move one row down. Each further press moves one more row, wrapping at the end |
| Agent list open | ↑ ↓, ↵ | Move, then pick. Typing closes the list and keeps the highlighted agent |
| Message box, agent mode | ↵ | Post the prompt and start the run |
| Message box, agent mode | esc | Close the list if it is open, otherwise go back to message mode |
| Thread reply box with a live run | ⇥ | Switch between "Reply to Devin" and replying to people |

While the mention or emoji suggestion list is open, Tab still picks the suggestion. Agent mode is only offered where a run can bind: channel and thread boxes with at least one usable agent. Edit and DM-forward boxes ignore Tab, so focus moves as usual.

## What already exists and gets reused

| Need | Already in the repo |
|---|---|
| Key handling | `composerKey` in `apps/web/src/chat/composer/editor/composer-keys.ts`, pure and tested |
| Composer state | `composer-state.ts` reducer and `use-composer-engine.ts` |
| Send button | `ComposerSubmit` in `components/chat/composer/toolbar/` |
| Footer hint | `ComposerHint` and `ComposerFooter` in `components/chat/composer/frame/` |
| Agents and repos to pick from | `credentialsQuery` (each `CredentialView` has `harness` and `targets`) and `credentialDetail` |
| Agent logos | `AgentMark` and `apps/web/public/agents/*` |
| Start a run | `AgentRunsApi.start` with `RunDraft { credentialId, targetId, prompt, source: ChatThread, bound }` |
| Run under its prompt | `MessageRuns` and `useMessageRuns`, which match on `source.messageId` |
| Live transcript | `useRunTranscript(runId)`, which takes a snapshot and then follows the event stream |
| Stop and open | `useRunActions`, `openRunPane` |
| Card text for Slack | `runCard` in `packages/schema/src/agents/runs/run-card.ts`, posted by `RunSlack` |
| Pasted links becoming chips | `ObjectKinds` and object refs in `packages/schema/src/refs/` |

## Steps

### AN-0 Design lock

- [x] Move the E1–E5 and F1–F4 explorations that G replaces to "Agents · orchestration · superseded". Keep F3 and F4 as the boards for the run card and the chips. Evidence: a screenshot of the page.
- [x] Add rows for agent mode, the agent list, the run card, the pinned bar and run chips to "00 · Avazal run · index", marked "Design ✓ · build".
- [x] `docs/design/agent-native-spec.md`: values read with `get_jsx`, and a **Data** table per board. Mark the diff count and the segmented step bar as **Parked** (see Gaps).

### AN-1 Keys

- [x] Add `{ kind: "mode" }` and `{ kind: "agent"; by: 1 }` to `KeyIntent`, and `agentable` and `agentMode` to `KeyContext`. Tab maps to `mode` only when `agentable` is true and no suggestion list is open. Shift+Tab maps to `agent` only in agent mode. Esc in agent mode with nothing open maps to `mode`.
- [x] Extend `composer-keys.test.ts`: Tab still picks a suggestion when the list is open, Tab does nothing when the box is not `agentable`, Shift+Tab does nothing in message mode, and Esc closes the list before it leaves agent mode.

### AN-2 Agent mode in the composer state

- [x] Add `agent: null | { credentialId, targetId }` and `agentMenu: boolean` to `composer-state.ts`, with the actions `agentToggled`, `agentStepped` and `agentPicked`. Typing closes `agentMenu`. Evidence: `composer-state.test.ts`.
- [x] `apps/web/src/agents/agent-choices.ts`: a pure function from `CredentialView[]` to the ordered list (Cloud first, then This Mac) and `step(list, current, by)` with wrapping. Unit tests.
- [x] Remember the last agent and repo for each user so Tab returns to them; the first usable credential is the fallback. Keep them per user in local storage under one versioned key, not in a new table.
- [x] The engine passes `agentable` from the composer variant: true for `channel-composer` and `thread-composer` when `agentChoices` is not empty.

### AN-3 Agent split button, floating list and footer

- [x] `components/chat/composer/agent/agent-submit.tsx`: in agent mode it replaces `ComposerSubmit` with one pill containing `AgentMark`, the name and a chevron, a hairline, then "Start ↵". It keeps the same height so the box does not move. Clicking the agent half opens the list with a filter.
- [x] `agent-menu.tsx`: built on `@avazal/ui` `suggestion-menu` (the same surface as the mention list) inside `overlays/popover` (no native `<select>`), anchored to the right edge of the pill and opening upwards. Groups are Cloud and This Mac, the selected row has a check, local agents show their folder in mono text, and offline agents are dimmed but still listed. The filter row appears only when the list is opened by click.
- [x] Footer: in message mode, `ComposerHint` shows "⇥ agent mode". In agent mode it shows "Agent mode · posts as you" (or the repo and "posts as you" once a repo is picked) with the ⇥ and ⇧⇥ keys.
- [x] Motion: the pill cross-fades and changes width over 150ms ease-out, and the list scales up from 0.97 over 120ms, following `animations`. Both respect reduced motion.
- [x] `/dev/chat?agent=` fixtures for each G state. Evidence: screenshots in dark and light that match G 1–4, and a layout-shift trace showing the box height does not change when you press Tab.

### AN-4 Enter starts the run

- [x] Messages go through the outbox (`useChatSend` → `useOutboxDelivery`), and the real message id only exists after delivery. Add an optional `run: { credentialId, targetId }` to `OutgoingMessage`. When delivery returns the server message, `use-outbox-delivery` calls `start` with `RunDraft { credentialId, targetId, prompt, source: ChatThread { conversationId, threadRootId, messageId }, bound: true }`. This keeps offline sends and retries working without a second code path. The box returns to message mode and keeps the same agent for the next Tab. Evidence: outbox tests for delivered, failed then retried, and discarded.
- [x] Server: make `Runs.start` idempotent on `(organizationId, source.messageId, credentialId)` so a retry after a lost response does not start a second run. Evidence: an integration test on `TestDatabase` with the fake harness.
- [x] If the run fails to start, the message stays, and the run line under it shows "Couldn't start · Retry", which uses the same draft.
- [x] `RunSlack` already posts the run card into the Slack thread as the agent persona, so the Slack side needs no new work.

### AN-5 Live run card on the prompt (F3 · 1 and 3)

- [x] Replace `RunLine` in `message-runs.tsx` with `run-card/run-card.tsx`. Its header shows the mark, name, repo, a status glyph and the elapsed time. The body shows the last three steps, built from the same `Steps` parts that `runCard` uses. The footer has Stop and Open run.
- [x] Share the step selection between the Slack text card and the React card: move "last N steps" and the result line out of `run-card.ts` into `describe.ts`, so both read one function.
- [x] Done: the card becomes a one-line result with "Open run". A light Review PR button appears when the transcript has a `PullRequest` part. Failed and cancelled runs drop to grey and give the reason.
- [x] Reserve the card's height while the snapshot loads (`no-layout-shift`). Evidence: `/dev/chat?run=working|needs_input|done|failed` screenshots and a trace while streaming.

### AN-6 Pinned bar and steering in the thread (F3 · 2)

- [x] `run-card/run-bar.tsx`: when the run card on the thread root scrolls out of the thread pane (an `IntersectionObserver` on the card), a 36px bar shows under the thread header with the mark, the current step, elapsed time, Stop and Open. Scrolling back hides it. It is not shown once the run is final.
- [x] The thread reply box starts as "Reply to Devin" while the run is live. Enter calls `send` with the first delivery mode from `capabilities.delivery`, and ⇥ switches to replying to people. Reuse the AN-2 state with the agent fixed to the run.
- [x] Hermetic e2e on the fake harness (`bun run test:e2e`): Tab → Shift+Tab to the fake agent → Enter → the card streams → scroll so the bar appears → Stop → Cancelled. Evidence: a passing run and screenshots.

### AN-7 Run chips and hover card (F4)

- [x] Add `arun` to `ObjectPrefix` and register an `objectKind` for runs. It resolves to an `ObjectSummary` with the title, harness, state and target, and only for viewers allowed to see the run. Pasted `/agents?run=arun_…` links turn into refs through the existing `parse-ref` path. Evidence: `parse-ref.test.ts` and a resolver test.
- [x] `run-chip.tsx`: the same shape as the contact and file chips (agent mark, title, status glyph). Needs input is one fill step brighter, and done and failed are grey. Status is shown by glyph and fill, never by colour.
- [x] `run-hover-card.tsx`: built on `overlays/popover`, which opens on hover after a delay and on focus. There is no shared hover card yet, so make this one generic enough for the contact and file chips to adopt later. It shows who started the run and where, the current step, and Open thread and Open run; Space previews the run in the pane.
- [x] In mail and Slack the chip falls back to a plain link with the run title.

### AN-8 This Mac (depends on AO-11)

- [ ] When the desktop bridge (ACP client from AO-11) reports local agents, `agentChoices` adds them under This Mac with their folder, and they show as offline when the bridge is down. On the web, and before AO-11 lands, the This Mac group is hidden. Checked in a VM desktop session, not on Charlie's desktop.

## Gaps (drawn, but no data yet)

- **Diff count** ("3 files · +12 −48") on the card and hover card. No `RunEvent` carries it. Fill it from the PR once the GitHub App lands (AO-9); until then it is hidden.
- **Segmented step bar** in the pinned bar. Runs do not report a planned step count. Draw the bar from completed steps only, or leave it out. Parked until a harness reports a plan.

## Risks

- **Tab and focus.** Taking over Tab in the message box changes keyboard navigation. Only boxes that can bind a run take Tab, and the footer always shows the key, so the behaviour is visible.
- **Two writes on Enter.** The message posts, then the run starts from the outbox. The idempotent start and the Retry on the run line cover the gap between them.

## Decisions

- Thread replies to a live run stay in Avazal and go to the agent only. They are not posted to the Slack thread.
- Local (This Mac) runs are visible to the team, like cloud runs.
- Tab returns to the user's last-used agent (`avazal:last-agent:v1`), falling back to the first usable credential.

## Build notes

- Agent mode lives in `agents/composer/use-composer-agent.ts`, with its reducer in `agent-choices.ts`, rather than in `composer-state.ts`. The editor engine only sees a key binding.
- The run starts from the outbox's landed-message path (delivery, or the later sync confirmation) instead of a `run` field on `OutgoingMessage`. Run ids derive from the message and credential, so a repeated start returns the same run.
- The pinned bar is `threads/thread-run-bar.tsx`, shown while the card on the thread root is out of view.
