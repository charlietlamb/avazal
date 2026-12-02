# Todo agent assignment spec

What happens when a person gives a Todo to an agent, or an agent takes one for itself. Extends the Agent field in [`todo-custom-fields-spec.md`](./todo-custom-fields-spec.md) and replaces its decision 19. **Status: proposal for Charlie's review. Nothing here is built.**

Paper: [Avazal board · Todo · Custom fields](https://app.paper.design/file/01M8467GC75AMRA6EBX6K3PDKH/p-6-0), sections 08–12.

## The problem

Today a manual pick only writes a claim (decision 19). The agent is never told, so the cell sits on Pending and turns Stale after 30 minutes (`STALE_AFTER` in `packages/chat/src/domain/tasks/agent-claim.ts`). Charlie gave **Changelog** to the Capy captain **Lando**, who had already merged that work in #1490, and the cell still said Pending.

Three questions are tangled in one cell today. The design separates them:

| Question | Answered by |
|---|---|
| Who owns the Todo? | The claim (unchanged: the agent is the delegate, Assignee stays human) |
| Does the agent know about it? | The new **assign mode**: Label, Notify or Start |
| Is something running? | A run, only when someone chose Start or the agent took it from a live session |

## Boards

All boards are dark. The strongest variation of each attempt, and the hover cards, also have a light board.

| Section | Board | Node | Light |
|---|---|---|---|
| 08 · A: set on the column | section header | `1PR7-0` | |
| | A1 · Segmented in the create popover | `1LH2-0` | |
| | A2 · "When an agent is assigned" section, cost cue | `1LQS-0` | `1M0I-0` |
| | A3 · Per-agent overrides in field settings | `1MA8-0` | |
| | A4 · How the mode shows afterwards: header hint, field menu | `1MM9-0` | |
| 09 · B: decide when picking | section header | `1PRD-0` | |
| | B1 · Split row in the pick menu: Notify ↵ / Start ⌘↵ | `1MYA-0` | `1NAB-0` |
| | B2 · Confirm popover after the pick, with a note | `1NNW-0` | |
| | B3 · Notify by default, "Start now" in cell and hover, undo toast | `1NZX-0` | |
| 10 · Shared: what happens next | section header | `1PRJ-0` | |
| | 10.1 Cell in every assign state | `1OBY-0` | |
| | 10.2 Hover card per state | `1ONZ-0` | `1P00-0` |
| | 10.3 Changelog, already done, end to end | `1RQZ-0` | |
| | 10.4 What Lando receives, in Capy (exact copy) | `1RR0-0` | |
| | 10.5 Pane activity timeline | `1PDL-0` | |
| 11 · C: assign or take, one handoff | section header | `1Q1C-0` | |
| | C0 · One model for assign and take | `1Q1I-0` | |
| | C1 · The agent decides how it takes work | `1QCL-0` | |
| | C2 · Assign adds to the agent's queue | `1QNO-0` | |
| | C3 · Offer and take, both reversible | `1R1A-0` | |

## D: Todo icons and expanded assignment surfaces

A follow-up exploration based on Charlie’s two December 2 references. These boards are alternatives for review, not approval to build or a change to the mode contract below.

| Board | Dark | Light |
|---|---|---|
| D1 · Status icons in the table, shared card, search, mention and item pane; status menu open | `1SJL-1` | |
| D2 · Assignment dialog with agent menu open | `1SP4-1` | `1SP7-1` |
| D3 · Assignment sheet with agent menu open | `1SP5-1` | |
| D4 · Expanded assignment popover with agent menu open | `1SP6-1` | |

Use the Todo’s status glyph wherever that Todo is referenced: dashed ring for Backlog, empty ring for Todo, half-filled ring for In progress, checked disc for Done, crossed ring for Canceled. Keep the same 16px geometry across surfaces. Colour reinforces shape; it is never the only status signal. Icons in shared references describe the Todo’s status, not the agent’s run. The agent stays a separate logo and name. Reuse the actual Capy, Codex, Claude Code, Cursor and Devin assets from the app rather than letter substitutes. Lando and Ada remain named captains under the Capy mark, with project context in the picker.

The expanded assignment surface shows one agent dropdown, three explicit choices (**Read next session**, **Start now · 1 run**, **Only track**), an optional note and one confirmation action. Read next session maps to Notify; Only track maps to Label. Changing the selection does nothing until confirmation. Cancel or Escape discards the draft, including an agent pick; closing the agent menu alone returns focus to its trigger. Arrow keys navigate each choice group, Enter selects, Tab reaches the confirmation, and focus returns to the originating cell on dismissal. The primary action should name the effect: Assign to Lando for Notify/Label, Start with Lando for Start. The drawn boards show Notify selected. Capability restrictions remain those in Modes; an unreachable agent cannot select Notify or Start.

**Recommendation for the expanded path: D4.** It keeps the Todo table in view and makes the cost explicit without turning a small assignment into a page-level interruption. D2 has more room for a long note or multi-item assignment; D3 makes sense from an already-open item pane, but is too much surface for a table-cell pick. Keep the earlier B1 fast picker as an alternative, not an additional mandatory step. This recommendation is a design option awaiting Charlie’s choice, not a replacement of the earlier proposal without review.

### Data and gaps

| Surface | Existing reads | Writes | Status |
|---|---|---|---|
| D1 references and status menu | Todo status/title, claim and agent directory used by the current Todo surfaces | Existing Todo status update; reference activation opens the existing Todo pane | Design exploration only |
| D2–D4 assignment | Same Todo and agent directory; proposed resolved assign mode | Proposed Label/Notify/Start contract below; no new endpoint is implemented by this PR | Parked pending decision and assignment API |

The Todo remains Done in the Changelog example when assigned. Assignment never reopens it or starts work implicitly; the already-done reconciliation and exact agent message remain in boards 10.3 and 10.4. Loading, errors, capability failures and downstream states continue to follow section 10, not new meanings invented by these surfaces.

## E: Captain handoff — review proposal

[Paper · Todo · Agent handoff](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-2W-2) is the latest visual exploration, not an approval to build. Board 01 is the only active direction; earlier boards are on the superseded page. Board 01 puts the full desktop table in the Avazal dashboard shell: app rail, workspace sidebar, app tabs and Todo header. The table shows the standard Todo, Assignee, Due date, Priority, Message and Context fields alongside Agent and row actions, with priority groups, completed items, and the existing view toolbar. It keeps the existing Todo table density and uses the app's segmented control styling for the handoff mode, following the supplied share popover reference.

One table-cell popover answers **who will do the work** (captain and project) and **what should happen now** (one of three modes). Charlie's action, Lando's assignment, the human assignee, and the Todo's status are separate facts. The popover never changes the human Assignee field or reopens a Done Todo. Use the current `DataTable`, shared `Popover`, `PickerSearch` and dropdown items, `RadioGroup` styled with the existing segmented control, and `Button`. The Agent trigger stays within the row: an unboxed 24px inline control with a leading assign glyph, a muted single-line label, and a small trailing chevron. Empty cells show a dash at rest; reveal the affordance on row hover, cell focus, or while its popover is open. Keep the keyboard focus ring and the same cell geometry throughout. Reuse `AgentAvatar` / `CaptainAvatar` for the captain's configured identity and initial fallback. Use harness marks only to identify a provider, not as a substitute for a named captain. Keep Todo status glyphs in the Todo title lane and references, and run status in the Todo pane only. Use the optical geometry of [Yoji's status glyphs](https://github.com/firecrawl/yoji/blob/main/src/renderer/src/icons.tsx) as the reference: 14px canvas and icon lane, centered 1.4px ring, a dashed Backlog outline and a half-fill separated from the In progress ring. Keep Avazal's semantic colors.

| Choice | Confirm | What the assigner can trust |
|---|---|---|
| Assign | Assign agent | Records Lando on the Todo. No context delivery, run, or progress state. |
| Inform (suggested default when supported) | Assign & inform | Saves the Todo, accessible context, and who sent it for Lando's next session. Shows Queued in the Todo pane until picked up; neither an immediate message nor a started run is implied. |
| Start | Assign & start | Starts one linked run for Lando in the chosen project, using the same context. Show Working in the Todo pane only once the run actually starts. |

Choosing the agent or a mode only updates the draft. The top-right confirmation uses the shared shortcut keycap (⌘↵). The shortcut confirms only with the picker closed and a valid draft. The mode changes the confirmation label and one helper line beneath the segments: “No context is sent and no run starts” for Assign, “Lando sees this next session. No run starts” for Inform, and “Starts work now · 1 run” for Start. The picker clears search on reopen; keep its search, groups, and selected row while it is open, with separate loading, empty, no-match and retry states. Tab moves between controls, arrows move within the current group, and Enter selects an option without submitting from the picker. Escape closes the picker before the popover, and dismissal restores focus to the cell. Use collision-aware placement so the picker doesn't cover the confirmation; at narrow widths, show search and results in place of the options until the picker closes. Truncate long names and project labels without changing lane widths, retaining their full accessible names.

An assigned Agent cell shows only the captain's avatar and name, without status suffixes, separators, or replacement badges. The Todo pane shows assignment provenance, an Open run link, intervention while work is blocked, and a result summary and evidence when work is complete. A PR link alone does not complete the Todo; completion follows the Todo's existing status rules. Stop cancels a run without removing the assignment; changing the recipient must not silently cancel or retarget a live run. Queue reads and linked context obey the captain's access to the originating Todo and sources. Withdraw a queued handoff only while unclaimed. A failed launch after a saved assignment leaves the assignment in place and offers Retry; reconcile unknown launch outcomes before retrying to avoid duplicate runs. If the selected agent lacks a mode, show why before confirmation rather than silently substituting another action.

| Surface | Existing pieces | Parked until implemented |
|---|---|---|
| Table and popover | Todo row and status, Agent directory and assignment, shared controls | Mode-specific confirmation and capability checks |
| Queue and run handoff | Todo context and linked sources, run start and run link, captain identity | Next-session delivery and pickup, linking the handoff to the run, safe retries |
| Tracking and references | Agent card/history, Todo status and item pane | Explicit queued and launch-failure states, handoff provenance and result in the pane, consistent status glyphs in all Todo references |

## Modes

| Mode | What happens | Cell right after | Costs |
|---|---|---|---|
| **Label** | Records the claim. Nobody is contacted. | Agent name only | nothing |
| **Notify** (recommended default) | Records the claim and puts the Todo in the agent's queue with the message in 10.4. If the agent has an open session on the same target, the message is also sent into it. | Notified | nothing |
| **Start** | Records the claim and starts a run with the same message. | Working | one run |

Notify is pull, not push (C0, C2). Captains can't be messaged without starting a session (`HarnessClient.start` / `send` in `packages/agents/src/harness/harness.ts`; `send` needs an existing session). So Notify never opens a session: the Todo waits in the agent's queue and the agent reads it at the start of its next session through the Avazal MCP. Starting a run is always a separate, visible act that costs one run.

An agent that can't reach the Avazal MCP (10.1, 10.2 "Can't update Avazal") is always treated as Label, whatever the mode says. The pick menu shows "Label only" on its row (B1), and the cell and hover say why, with "How to connect".

## Attempt A: set on the column

The Agent field's create popover and field settings say what happens on assignment.

| Variation | Pros | Cons |
|---|---|---|
| **A1** Segmented Label / Notify / Start in the create popover | One click, visible at creation | Three words with no explanation; Start's cost is easy to miss; crowds a popover that is otherwise just name and type |
| **A2** "When an agent is assigned" section in field settings, one line each, "1 run per assignment" on Start (recommended) | Explains each mode and the cost; lives where the list's other agent settings live; easy to change later | One more section in settings; people who never open settings see only the header hint |
| **A3** A2 plus per-agent overrides ("Lando: Start", "Hoplite: Label") | Fits mixed teams: a cheap captain can auto-start while a costly harness only gets notified | Most complex; precedence is harder to read; per-agent preference belongs to the agent more than to one list (see C1) |
| **A4** How the mode shows afterwards: a small hint in the Agent column header ("Notify") and the mode in the field menu | Anyone picking can see what will happen before they pick | Header hint competes with the sort and visibility marks |

**Recommendation:** A2 with A4's header hint. Defer A3 until someone asks for it; if it ships, it should move to the agent (C1), not the list.

## Attempt B: decide when picking

| Variation | Keyboard | Pros | Cons |
|---|---|---|---|
| **B1** Split row: the highlighted agent shows "Notify ↵ / Start ⌘↵"; footer says "1 run" (recommended) | ↑↓ to choose, ↵ uses the default, ⌘↵ starts | No extra step; the cost is in view only on the row you are about to pick; agents without MCP say "Label only" in place | The split control only appears on hover or highlight, so mouse users must notice it |
| **B2** Confirm popover after the pick: Notify / Start and an optional note to the agent | ↵ confirms Notify, ⌘↵ Start, Esc cancels the pick | Room for a note; very clear | An extra step on every pick, which people will learn to dismiss |
| **B3** Pick notifies by default; cell and hover then offer "Start now · 1 run"; undo toast for 5 s | ↵ picks; ⌘Z or the toast's Undo reverts | Fastest; cost is a separate deliberate act; easy undo | Starting takes two steps; the toast must not stack with other toasts |

**Recommendation:** B1 for the pick, plus B3's "Start now" in the hover card for Notified and Not picked up. B2's note is worth keeping as an optional "Add a note" link in the pane, not as a step in every pick.

Undo: within 5 s, undo reverts the pick and, for Notify, withdraws the queued Todo before the agent reads it. A started run can't be undone; it can be cancelled like any run.

## Do A and B combine?

Yes. The column sets the default (A2) and the pick can override it (B1). The pick menu shows the resolved default as the ↵ action, so there is never a hidden setting.

**Precedence, most specific first:** the pick's choice (⌘↵ or the split control) → the agent's own preference, if A3/C1 ever ships → the column default → Notify. Capability caps all of these: no Avazal MCP means Label.

## Attempt C: one handoff for assign and take

A person giving Lando a Todo and Lando taking one for itself write the same claim record, answer the same three questions, and go through the same states (C0).

- **C1, the agent's own preference:** an agent can say how it accepts work ("Start me right away", "Queue for my next session"). Useful once there are many agents; until then the column default covers it.
- **C2, the queue:** Notify adds the Todo to the agent's queue, visible on the agent's page in Avazal and returned by `todo_inbox` over MCP. This is what makes Notify work without a message channel.
- **C3, reversible both ways:** a person can return a Todo an agent took; an agent can decline or release one it was given. The list owner sees an agent's take once, in the pane timeline and the cell, never as a notification storm.

## Shared states

Both attempts end in the same cell and hover states (10.1, 10.2). State is still derived, never set by clients.

| State | Shown when | Cell | Hover actions |
|---|---|---|---|
| `notified` | Mode Notify, the agent hasn't taken it | Notified | Notify again · Start now (1 run) · Unassign |
| `working` | Run started, or the agent called `todo_take` | Working (spinner only with a live run) | Open run · Unassign |
| `pr_open` / `merged` | From `work_development`, unchanged | PR chip | as today |
| `done` | Agent called `todo_done`, or the item was marked done | Done · #1490 | Open PR · Reopen |
| `declined` | Agent called `todo_decline` | Declined, with the reason in the hover | Pick another agent · Clear |
| `not_picked_up` | Notified and not read for 24 hours | Not picked up | Notify again · Start now · Unassign |
| `unreachable` | The agent has no Avazal MCP | Agent name, "Can't update Avazal" in the hover | How to connect · Unassign |
| `needs_you`, `failed` | From the run, unchanged | as today | as today |

`pending` disappears from manual picks: a pick is `notified`, `working` or a plain label. `stale` remains only for a claim the agent took without a run, when its heartbeat lapses for 30 minutes; the hover says "Last heard 40m ago". Whether to drop it entirely is an open question.

### State machine

```
pick (Label)  ─────────────────────────────▶ label (no state)
pick (Notify) ──▶ notified ──todo_take────▶ working ──PR──▶ pr_open ──▶ merged ──▶ done
      │              │  └─24 h unread──▶ not_picked_up ──notify again──▶ notified
      │              │                                 └─start now────▶ working
      │              ├──todo_done(link|note)──────────────────────────────────────▶ done
      │              └──todo_decline(reason)──▶ declined
pick (Start)  ──▶ working (bound run; run state wins, as today)
agent take    ──▶ working (linkedFrom mcp/api; same rules as a pick)
working ──todo_release──▶ ended (back in the list)   working ──no heartbeat 30 min, no run──▶ stale
no Avazal MCP: any mode ──▶ label + unreachable
```

Timeouts: `not_picked_up` after **24 hours** without a read (proposed; open question). The 30-minute `STALE_AFTER` applies only to agent-taken claims with no run.

## The changelog flow (10.3)

1. 10:02 Charlie picks Lando on Changelog. The column default is Notify, so ↵ notifies. No run.
2. The cell shows "Lando · Notified".
3. 10:03 Lando's next Capy session starts; the Avazal MCP returns the Todo from `todo_inbox` (read receipt). Lando sees its own merged #1490 and calls `todo_done` with the PR link and a one-line note.
4. 10:04 Avazal checks the link is a merged PR, completes the Todo, and the cell shows "Done · #1490". The pane timeline reads: "Charlie gave this to Lando and told it." → "Lando read it." → "Lando marked it done with #1490." with the note quoted.

If Charlie had chosen Start, step 2 shows Working and a one-turn run opens; the outcome is the same and the run is counted.

## Agent contract (MCP)

Five narrow tools on the Avazal MCP (`packages/schema/src/public/mcp-tools.ts`), all acting on the caller's own claims:

| Tool | Input | Effect |
|---|---|---|
| `todo_inbox` | none | Lists Todos given to the caller and not yet ended. Marks each as read. |
| `todo_take` | `id` | Claims or renews (heartbeat). Replaces `tasks_update` with `"me"`, which stays as an alias. |
| `todo_done` | `id`, `link?`, `note?` | Completes the Todo. A link must be a GitHub PR; an open PR sets `pr_open` and does not complete. With no link, `note` is required and the Todo completes with "Done · no PR". |
| `todo_decline` | `id`, `reason` (one line, ≤ 140 chars) | Ends the claim as `declined`; the Todo goes back to its assignee. |
| `todo_release` | `id` | Ends the claim with no reason. Replaces `tasks_update` with `null`. |

Rules:

- An agent can't change the title, assignee, due date or any other field of a Todo through these tools. While it holds a claim, `tasks_update` from the same identity on that item fails `AgentWriteNarrow` (403) for anything but the Agent field.
- No progress updates. PR open and merged come from development links.
- Self-claim (06.9) follows the same rules: `todo_take` on an unassigned item creates a claim with `linkedFrom: "mcp"`; precedence (`ClaimHeld`) is unchanged.
- Server instructions on the MCP tell every agent to call `todo_inbox` at the start of a session.

### Message copy (10.4)

Sent as the queue item and, for Start, as the run's first message. `{}` are filled in; the bracketed line is chosen by mode.

```
{Person} gave you a Todo in Avazal. You own it until it's done or you hand it back.

{Title}
#{channel} · due {date} · {url}

[Notify] {Person} didn't start a run for this. Pick it up in this session if it fits, or say why not.
[Start]  {Person} started this run for this Todo. Begin now.

Report back with the Avazal MCP. You can only:
todo_take · you're working on it now
todo_done · finished; pass the merged PR link, or a note if nothing was needed
todo_decline · you can't or shouldn't do it; one line why
todo_release · hand it back without a reason

Don't change the title, assignee or other fields. Opened and merged PRs show up from GitHub on their own, so no progress updates. If this is already done, close it with the link instead of redoing it.
```

A note from the person picking goes under the Todo card as `{Person}: "…"`, quoted, never merged into the instructions. A self-claim gets the same rules as the result of `todo_take`.

## What changes from decision 19

Decision 19 said a manual pick records the claim only. It becomes: **a manual pick records the claim and acts on the resolved mode: Label, Notify (default) or Start.** Start from the pick is the same run as "Start run" from the item and replaces any claim, as before. Agents taking work over MCP use the same states and the same narrow tools.

## Data model

All additive. One migration.

- `FieldType` Agent: `Schema.TaggedStruct("Agent", { onAssign: AssignMode })`, `AssignMode = Schema.Literal("label", "notify", "start")`, decoded with default `"notify"` so existing definitions need no rewrite.
- `AgentState` gains `notified`, `declined`, `not_picked_up`, `unreachable`. `pending` is kept for queued runs only.
- `work_item_agent_claim` gains `assign_mode text null`, `notified_at timestamptz null`, `read_at timestamptz null`, `end_reason text null` (`done`, `declined`, `released`, `unassigned`, `replaced`), `end_note sealed null` (decline reason or done note).
- `ClaimSource` is unchanged; a pick is still `manual`.
- Capability: `agentCanReport(ref)` is true for an identity with a key holding `tasks:write` (or the desktop's local MCP), and for a captain whose Capy connection has the Avazal MCP configured. How to read that from Capy is open (question 4).
- Optional, phase 3: `agent_assign_preference (organization_id, agent jsonb, mode)` for A3/C1.

Deriving state (`deriveState` in `agent-claim.ts`): bound run state wins; then `end_reason`; then `notified_at`/`read_at` against the 24-hour window; then heartbeat for taken claims; then development links, as today.

## Open questions for Charlie

1. **Default mode.** Notify is recommended. Should a new Agent field default to Notify, or to Label until the team opts in?
2. **"Not picked up" window.** 24 hours, or tied to the agent (a captain that runs hourly could use 2 hours)?
3. **Done without a PR.** Should `todo_done` with only a note complete the Todo, or mark it "Agent says done" and wait for a person?
4. **Capy captains and the MCP.** Can Avazal tell whether a captain has the Avazal MCP configured, and could Capy add a way to message a captain without starting a session? Either changes how good Notify is for captains.
5. **Narrow writes.** Should `AgentWriteNarrow` apply only while the agent holds the claim (proposed), or to every agent key on every Todo?
6. **Per-agent preference (A3/C1).** Wanted now, or later?
7. **Stale.** Keep `stale` for agent-taken claims with no run, or drop it and rely on "Last heard" in the hover?

## Phased build plan

| # | Scope | Done when |
|---|---|---|
| 1 | Schema: `AssignMode`, new `AgentState` values, claim columns, migration; `deriveState` and its tests; capability check | typecheck, knip, tests pass; existing claims read the same |
| 2 | MCP: `todo_inbox`, `todo_take`, `todo_done` (PR check via development links), `todo_decline`, `todo_release`; `tasks_update` "me"/null aliases; `AgentWriteNarrow`; server instructions | contract tests for each tool, including Changelog already done |
| 3 | Pick: B1 split row and ⌘↵, mode resolution, Notify writes the queue item, Start launches a run with the 10.4 message, undo toast | matches B1, 10.1 |
| 4 | Cell, hover and pane: shared states, "Start now", "Notify again", timeline entries | matches 10.1, 10.2, 10.5 |
| 5 | Field settings: A2 section and A4 header hint | matches A2, A4 |
| 6 | Optional: per-agent preference (A3/C1), queue view on the agent page (C2) | after Charlie's answer to question 6 |

## References

| Product | Assign vs start | Took |
|---|---|---|
| Linear ([assigning issues](https://linear.app/docs/assigning-issues), [agents](https://linear.app/developers/agents)) | An agent is a delegate; the human stays assignee. Delegating starts an agent session for agents that support it. | Delegate, not assignee; states from activity |
| GitHub Copilot ([kick off a task](https://docs.github.com/en/copilot/how-tos/copilot-on-github/use-copilot-agents/kick-off-a-task)) | Assigning an issue to Copilot always starts work and opens a draft PR. There is no "tell but don't start". | Starting is a real cost, so make it explicit |
| Cursor ([Linear integration](https://cursor.com/docs/integrations/linear)) | Delegating a Linear issue to Cursor launches a cloud agent. | Same |
| Devin ([Linear integration](https://docs.devin.ai/integrations/linear)) | Assigning or tagging Devin starts a session. | Same |
| Codex ([Codex in Linear](https://learn.chatgpt.com/docs/third-party/linear), [Linear changelog](https://linear.app/changelog/2025-12-04-openai-codex-agent)) | Assigning an issue to Codex starts a cloud chat and posts progress back; triage rules can auto-assign. | Auto-start fits a queue of well-defined work; that is our Start mode as a column default |

Every product above treats "assign" as "start". None offers "tell it, but don't spend a run", which is why Avazal needs a Notify mode. It works because Avazal is the agent's shared Todo list, not a single vendor's launcher.

## Gaps

- Mobbin and Linear's MCP were unavailable to the design session (HTTP 401), so references come from public docs only.
- PNG exports could not be produced: Paper's screenshot tool returns images to the design session only, not to files. Review the boards in Paper with the node ids above.
- Capy captains can't receive a message without a session; Notify for captains depends on their next session calling `todo_inbox`.
