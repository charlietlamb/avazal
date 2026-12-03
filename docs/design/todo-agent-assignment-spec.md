# Todo · Agent handoff

[Paper · Board 01, Todo table and Agent handoff](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-2W-2) is the active design. This supersedes the earlier Label, Notify, column-default and split-row proposals. It extends the [Todo custom fields spec](./todo-custom-fields-spec.md).

## Table and popover

Keep the standard Todo, Assignee, Due date, Priority, Message and Context columns, grouping, completed items, toolbar and New item shortcut. The Agent column is separate from the human Assignee. Assign and Inform never change Todo status; work starting does (see In progress below). Show only avatar and name for an assigned agent, and a dash for an empty cell. On hover, focus or open, reveal the inline Assign agent trigger without changing row geometry. Reserve run state and history for the item pane. Todo status glyphs remain distinct from agent state in the table, pane and shared references. Paper shows a compact 1084px table with all lanes in view at 1440px. The app keeps its existing 1312px minimum and frozen Todo title; with the sidebar expanded at 1440px, scroll horizontally to reach Agent. This is an intentional shell difference, not full dashboard parity.

Without an active linked run, the Agent cell and item pane open the same 332 × 176 popover with a 310 × 32 selector, 310 × 30 segmented control and a 310 × 28 confirm button below the mode hint. The button and its shortcut keep their inverse text color on hover; only the fill changes. Select an agent and, for Capy, its project. Reuse the configured captain avatar; use a provider mark for an unnamed harness. Show capability restrictions rather than silently falling back. Use the same shared controls in both themes. Without an agent, opening the popover opens the agent menu at once; with one, the menu stays closed until the selector is clicked.

[Board 04, Capy new or linked thread](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-2W-2) shows this flow. The Capy submenu lists each project first as "No captain", then that project's captains. A project without a captain supports Assign and Start; Start opens one private Capy thread in that project under no captain. Inform needs a captain. Below the agents, "Link existing thread" lists the requester's 20 most recent threads on their own connections, with title and state; search also matches thread titles. Picking a thread keeps Assign as the only mode, says "Links this thread. Nothing is sent to it." and confirms with Link thread. The claim takes the thread's agent, project and run, so an active thread shows the active-run view.

| Mode | Confirm | Effect |
|---|---|---|
| Assign | Assign agent | Records ownership only. No context delivery, direct message or run. |
| Inform | Assign & inform | Queues the Todo for the requester's next matching Avazal-started session with that captain. No direct message or run starts. Default when supported. |
| Start | Assign & start | Explicitly starts one linked run in the selected project. |

Choosing an agent or mode edits a draft. The picker has search, loading, no-match and retry states. Enter selects a picker result without committing the draft. Tab reaches confirmation, arrow keys select a mode and Cmd/Ctrl+Enter confirms only when the nested picker is closed. Escape closes the nested picker first, then discards the draft and restores focus to the trigger. Clear with Automatic and confirm; clearing does not start work.

The [active-run board](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-2W-2) replaces the editable picker in both surfaces with the Agent header, Open run, the linked agent’s avatar, name and project, and a restrained indicator with “Run in progress.” Open run is a keyboard-accessible link to the linked run. Do not show the selector, handoff modes, or confirmation shortcut while active. Require a confirmed linked run ID and a queued, working, or waiting-for-input state. An assignment, queued Inform, unconfirmed run reservation, stale claim, or finished run does not trigger this view.

## Delivery and run tracking

Inform is scoped to the requester, connection, captain and project. The next matching session the requester starts through Avazal gets Todo links only after their current access is checked. Another member’s session cannot consume the queue, even if they can access the Todo and use the same connection. If another authorized editor explicitly confirms Inform for the same assignment while it can be changed, the handoff is queued for that editor instead. The captain opens each Todo with its own access for live details and context. Delivery is not a read receipt. The pane distinguishes Queued, Informed and Delivery unconfirmed. Changing or clearing an unreserved assignment withdraws its queue entry. Choosing Assign for the same captain and project also withdraws a queued Inform and keeps ownership. A delivery whose outcome is unclear must be reconciled before the assignment changes.

Start validates the captain and project before saving the assignment and reserving one run ID. If validation rejects the request, the previous assignment is unchanged. Once a run is recorded, repeated confirmation of the same handoff reuses that ID. A failed provider launch leaves the assignment and its failed run linked and keeps the Todo status. Neither outcome changes the human Assignee. The pane links to the run when available. Stop or finish an active linked run before changing the assignment. Existing claim history, self-claim, status and completion rules still apply.

In progress: a Todo moves to In progress when work on it starts, meaning a successful Start, linking a thread that is queued, working or waiting for input, or an agent claiming the Todo for itself. On a list with a status column the server writes that list's first option in the doing group, and only when the current status is empty, Backlog or Todo; it never moves a Todo back or overrides Done, Canceled or a status with no group. A failed status write is logged and does not fail the handoff. On a list with only a completion checkbox, an open Todo whose linked run is active reads In progress.

| Surface | Reads | Writes |
|---|---|---|
| Agent picker | Agent directory with supported modes and recent threads; list-local directory fallback on older APIs | None until confirmation |
| Agent cell and item pane | Todo values, active claim, history and linked run | Agent claim or explicit clear |
| Captain session | Matching queued Todo links after access checks | Delivery reservation and outcome |
| Explicit Start | Selected captain and project; current Todo link | One linked run |

`PUT /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/agent` accepts an `AgentPick` (with `runId` to link one of the requester's threads instead of handing off) and returns `200 OK` with the full updated `Task`, not a standalone claim or run. The Agent field in `Task.values` contains the claim, including delivery status or the run ID when available.

## External MCP progress

Inform and Start include the canonical Todo ID and a readable link. Agents use their own [Avazal MCP connection](https://docs.avazal.com/connect): `read` with `type: task` for the exact Todo and `type: list` for its list. Handoff grants no access. Inform never starts work and only permits authorized reconciliation; Start checks for completed work first, then reports actual start, blocker with next action, resume, and verified completion.

For nonterminal progress, prefer a writable native status. Use an Avazal-only option only if the list advertises it in `progressStatuses`; send status without a checkbox write. For verified completion, use `task` with `action: update` and `done: true` without a status when the list has a writable completion checkbox, even if it also has a native Status. A read-only checkbox blocks reconciliation; do not fall back to Status. Without a checkbox, use a writable native status in the done group. Re-read before changing the Todo and stop if it changed; confirm the exact Todo reads back as done before claiming completion.

For reconciled work, verify the exact PR is merged and its changes meet this Todo’s acceptance criteria; do not redo verified work. If the Todo already reads as done, leave its state alone. Once completion is confirmed, check existing comments using `read` with `type: comments` and the exact Todo ID, following pagination as needed. If a comment already records the qualifying PR and outcome, leave it alone. If a cursor repeats or pagination otherwise stops advancing, stop the check, skip posting, and report evidence as unconfirmed. Otherwise, if the check succeeded and the connection is authorized, append one comment using `comment` with `action: create`, the exact Todo ID as `target`, and plain `text` containing the direct merged PR URL, the outcome, and material acceptance or verification details you confirmed.

The comment is a separate outward write: task read and write permissions apply, and the connection or run may require approval. Do not replace the linked development URL, edit the description or other fields, change human assignees, or write to linked Linear work. Check the returned comment or re-read comments to confirm it. Do not blindly retry an uncertain write. Report the qualifying PR URL and the completion and comment outcomes separately, including anything denied, skipped, or unconfirmed.
