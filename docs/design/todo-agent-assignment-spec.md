# Todo · Agent handoff

[Paper · Board 01, Todo table and Agent handoff](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-2W-2) is the active design. This supersedes the earlier Label, Notify, column-default and split-row proposals. It extends the [Todo custom fields spec](./todo-custom-fields-spec.md).

## Table and popover

Keep the standard Todo, Assignee, Due date, Priority, Message and Context columns, grouping, completed items, toolbar and New item shortcut. The Agent column is separate from the human Assignee and never changes Todo status. Show only avatar and name for an assigned agent, and a dash for an empty cell. On hover, focus or open, reveal the inline Assign agent trigger without changing row geometry. Reserve run state and history for the item pane. Todo status glyphs remain distinct from agent state in the table, pane and shared references. Paper shows a compact 1084px table with all lanes in view at 1440px. The app keeps its existing 1312px minimum and frozen Todo title; with the sidebar expanded at 1440px, scroll horizontally to reach Agent. This is an intentional shell difference, not full dashboard parity.

The Agent cell and item pane open the same 332 × 176 popover with a 310 × 32 selector, 310 × 30 segmented control and a 310 × 28 confirm button below the mode hint. The button and its shortcut keep their inverse text color on hover; only the fill changes. Select an agent and, for Capy, its project. Reuse the configured captain avatar; use a provider mark for an unnamed harness. Show capability restrictions rather than silently falling back. Use the same shared controls in both themes.

| Mode | Confirm | Effect |
|---|---|---|
| Assign | Assign agent | Records ownership only. No context delivery, direct message or run. |
| Inform | Assign & inform | Queues the Todo for the requester's next matching Avazal-started session with that captain. No direct message or run starts. Default when supported. |
| Start | Assign & start | Explicitly starts one linked run in the selected project. |

Choosing an agent or mode edits a draft. The picker has search, loading, no-match and retry states. Enter selects a picker result without committing the draft. Tab reaches confirmation, arrow keys select a mode and Cmd/Ctrl+Enter confirms only when the nested picker is closed. Escape closes the nested picker first, then discards the draft and restores focus to the trigger. Clear with Automatic and confirm; clearing does not start work.

## Delivery and run tracking

Inform is scoped to the requester, connection, captain and project. The next matching session the requester starts through Avazal gets Todo links only after their current access is checked. Another member’s session cannot consume the queue, even if they can access the Todo and use the same connection. If another authorized editor explicitly confirms Inform for the same assignment while it can be changed, the handoff is queued for that editor instead. The captain opens each Todo with its own access for live details and context. Delivery is not a read receipt. The pane distinguishes Queued, Informed and Delivery unconfirmed. Changing or clearing an unreserved assignment withdraws its queue entry. Choosing Assign for the same captain and project also withdraws a queued Inform and keeps ownership. A delivery whose outcome is unclear must be reconciled before the assignment changes.

Start validates the captain and project before saving the assignment and reserving one run ID. If validation rejects the request, the previous assignment is unchanged. Once a run is recorded, repeated confirmation of the same handoff reuses that ID. A failed provider launch leaves the assignment and its failed run linked. Neither outcome changes the human Assignee or Todo status. The pane links to the run when available. Stop or finish an active linked run before changing the assignment. Existing claim history, self-claim, status and completion rules still apply.

| Surface | Reads | Writes |
|---|---|---|
| Agent picker | Agent directory with supported modes; list-local directory fallback on older APIs | None until confirmation |
| Agent cell and item pane | Todo values, active claim, history and linked run | Agent claim or explicit clear |
| Captain session | Matching queued Todo links after access checks | Delivery reservation and outcome |
| Explicit Start | Selected captain and project; current Todo link | One linked run |

`PUT /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/agent` accepts an `AgentPick` and returns `200 OK` with the full updated `Task`, not a standalone claim or run. The Agent field in `Task.values` contains the claim, including delivery status or the run ID when available.

## External MCP progress

Inform and Start include the canonical Todo ID and a readable link. Agents use the [existing Avazal MCP connection](https://docs.avazal.com/connect) and prefer writable native status options. For nonterminal progress, use an Avazal-only option only if advertised in the list’s `progressStatuses`, with no checkbox write. If the list has a writable completion checkbox, verified completion uses `done: true` without a status, even when there is also a native Status. A read-only checkbox blocks completion; without a checkbox, use a writable terminal status. Confirm that the Todo reads back as done. Handoff does not grant write access. Inform never starts work and can reconcile verified completion only with permission. Start checks for completed work first, then reports actual start, blocker with next action, resume, and verified completion. A merged PR does not by itself complete a Todo: check acceptance, read the Todo back after an update, and cite the exact qualifying PR URL in the report. If an update cannot be made safely, report the proposed change instead.
