# Todo sheet v2

Source: Paper file "Avazal · Todo sheet v2", page "Round 6 · Bordered table states", exported to `docs/design/todo-sheet-v2/`; read its `README.md`. It lives outside "Charlie 2" because that file has warned it is too large. Approved by Charlie, 5 November 2026. It replaces the layout in `todo-sheet-spec.md`; anything not changed here stays as that spec says, including its Build notes.

## Decisions

- A normal bordered table with 24px page margins, not an edge-to-edge sheet. This overturns "no box" in `todo-sheet-spec.md`.
- No separate title row. Views take that place, so "Todo" appears only on the channel tab and the column header.
- Views: Open, Completed, All items, then custom Slack views. The Completed section at the bottom goes.
- All items keeps done rows in place. No strikethrough anywhere.
- Text fields edit in place. The floating title editor and its key hints are removed.
- Clicking a title opens the item. Rename is the pencil, `R`, or the menu. Other cells edit on click.
- The message pill goes straight to the message.
- One ellipsis menu serves the row and the pane.
- No chatbot and no new layout. Board layout is not part of this build.

## Slack order and views

Measured in the dev workspace with Parity Tester. See `todo-sheet-v2/slack/`.

Rows: `lists.records.list` returns `position` and `view_positions` on each record. Slack shows rows by `view_positions[viewId]`, falling back to `position`, low to high, compared numerically. In the Bug tracker list the API order was `472, 475, 471, 470, 474, 473` and Slack showed `470, 471, 472, 473, 474, 475`. Avazal currently shows API order.

Columns: `files.info` returns `list_metadata.views[]`. Each view has `columns[]` with `id`, `key`, `visible`, `position` and sometimes `width`. Slack uses that order and visibility; Avazal currently uses `list_metadata.schema`.

Each view also has `id`, `name`, `type` (`table`, `board`, `record`), `position`, `is_all_items_view`, `default_view_key` (`all_items`, `incomplete_items`, `completed_items`), `show_completed_items`, `sorts`, `filters` (filter value `viewer` means the current user) and `grouping`. `list_metadata.default_view` names the default.

Rules:

- Skip `record` views.
- Tabs: Open (`incomplete_items`), Completed (`completed_items`), All items, then custom views by `position`. Slack's label for `incomplete_items` is "Open". Overflow goes in a More menu.
- Open on `default_view` when set; otherwise Open if the list has a done field, otherwise All items.
- A `board` view opens as this table, grouped by its `grouping` field.
- A list with no views data falls back to schema order and API order.
- Sort, filter, group and hidden fields start from the Slack view. Changes save through the existing `PUT /lists/:fileId/view`, per Slack view, and are never written to Slack.
- An active sort replaces position order. Clearing it returns to Slack order.

`slackLists.items.list` refused the session token used for this, so whether it returns `position` and `view_positions` is unverified. Confirm with a real token first. If it doesn't, find the supported source before building on it, and record the result here.

## Layout (01, full-app-*)

| Element | Value |
|---|---|
| Page | `px-6`, 6px above the toolbar, 24px below the table |
| Toolbar | 44px. Views left; search, filter, sort, group icon buttons right, then New item `brand` with `N` |
| View tab | 26px, `rounded`, 9px inline padding, 6px gap, medium label, count 12 / 16 `ink-faint`. Active: `chip` fill, `ink` |
| Filters | Chips follow the views after a 16px rule, in the same row, with Clear |
| Table | 1px `border`, 10px corners, content clipped. On long lists it fills the page and rows scroll inside; the header stays |
| Header | 34px, `alpha` soft fill, 12 / 16 medium `ink-muted`, no glyphs |
| Row | 32px, unchanged from `todo-sheet-spec.md` |
| Title lane | Flexible, 14px left inset, 14px check, 10px gap. Comment count on the right. Pencil takes the same slot on hover, so text is reserved room and never overlapped |
| Lanes | Assignee 150, Due date 104, Priority 96, Message 150, Context 172, Actions 40. Cells `px-3` |
| New item | Last row inside the table |

`DataTable` gains a contained option rather than a second table. Use `ListRow`, `ListActions` and the shared menus. Columns that don't fit drop from the right into +N, as now; the title keeps at least 360px.

## Editing (21–33)

- Text stays exactly where it sat. The cell takes a `selected` fill and a caret: no box, ring, shadow or hint.
- Long titles grow the row and push rows down, then return to 32px.
- Enter or blur saves. Esc cancels. Tab saves and moves on. This changes today's blur-cancels behaviour.
- A title cleared and saved shows "Untitled". Check what Slack accepts.
- Assignee, Due date and Priority keep the value in the cell with the fill and open the shared picker anchored under the cell.
- Message, when empty: paste a Slack link in the cell. A bad link gets a `destructive` inset ring and the toast "That isn't a Slack message link".
- Failed save: value returns, toast "Couldn't save Due date", Retry.
- Keyboard focus: 1px inset ring on the cell, arrows move it.
- Read-only list or field: no pencil, hint, chevron or New item.

## Keyboard

Arrows move between cells. Enter edits, or opens the item on the title. `R` renames. Tab saves and moves. Esc cancels or closes the pane. `E` completes or reopens. `G` goes to the message. `⌘C` copies the Avazal link when no text is selected. `⇧⌘C` copies the Slack link. `N` adds an item. Check these against existing shortcuts in the app.

## Menu (36–38, 48)

Open item ↵ (rows only), Go to message G (only with a message), Copy Avazal link, Copy Slack link, Rename, Mark complete or Reopen. One `TaskMenu` for rows and pane. Toasts: "Avazal link copied", "Slack link copied".

- Avazal link: opens that item in Avazal. Build on `taskItemParam` and the `app.avazal.com/chat?conversation=…` form; no shareable item link exists yet, so prove it round-trips.
- Slack link: `https://<team>.slack.com/lists/<teamId>/<fileId>?record_id=<itemId>`.

## Message links (40–42)

- Click: same tab, the conversation's Messages tab, message highlighted, with Back to Todo returning to the same row, view and scroll. ⌘ click opens a new tab.
- Hover: pill shows an arrow and a preview card with sender, date, channel and text. Items only store the link, so this needs a lookup by permalink. If that isn't possible cleanly, leave the preview out and list it under Gaps.
- Several messages: "+N" and a menu of each.
- Not found or no access: toast "That message isn't available", Open in Slack.

## Done (34–36)

The row turns faint in place. Toast "Moved to Completed", Undo `Z`, 6s; then it leaves Open. All items keeps it in place. Completed is newest first. Reopen: toast "Back in Todo".

## Data states (06–13)

Loading keeps the real toolbar and header with skeleton rows. "No items yet" with "Add the first item to get started." "Nothing open" row when all are done. "No items match", Clear filters. "Couldn't load Todo", today's description, Try again. "This list isn't available here", Open in Slack.

## Pane (05, 43–48)

Unchanged from `todo-sheet-spec.md`, plus the ellipsis menu between next and close, replacing the Open in Slack arrow. Rename in the pane works the same way. "Item 3 of 8" counts the current view only. Comments in Slack only: no composer.

## Comments

Slack shows a count on the row. Records carry `thread_ts` but no count in the fields seen, so find the source. On real lists Avazal currently shows "Comments live in Slack"; find out why and enable comments if the API allows.

## Not in this build

Drag to reorder, selecting several rows, subtasks, Board layout, notify when a field changes.

## Gaps

Add what the build finds here.
