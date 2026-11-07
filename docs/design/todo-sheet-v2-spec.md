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
- Filter, sort, group and hidden fields start from the Slack view. A Slack view's filters show as chips and can be removed like any other. Changes stay in Avazal (`PUT /lists/:fileId/view`, per Slack view) until someone saves them to Slack (see "Saving views to Slack").
- An active sort replaces position order. Clearing it returns to Slack order.

### Checked with a real token · 5 November 2026

An OAuth user token for Parity Tester from the Avazal Dev app, with `lists:read` and `lists:write`, against "Bug tracker" (`F0CDU18FCTF`) and "Untitled list" (`F0CEYNRU3PB`). `packages/contract/src/slack-lists.contract.test.ts` pins it; run it with `SLACK_LISTS_TOKEN` and `SLACK_LISTS_FILE`.

| Source | What it returns |
|---|---|
| `files.info` | `list_metadata.views` and `default_view` exactly as above, with columns, `visible` and numeric-string `position`s. Bug tracker's `default_view` is its board view "By status"; the todo list's is `""`. Slack names the `incomplete_items` view "Incomplete items". |
| `slackLists.items.list` | Items in API order (`472, 475, 471, 470, 474, 473`) with no `position`, `view_positions` or `thread_ts`. No parameter we tried (`view_id`, `sort_by`, `include_positions`) changes that. |
| `slackLists.items.info` | The same fields as the list; no position. |
| `lists.records.list` | Has `position` and `view_positions`, but refuses OAuth tokens (`not_allowed_token_type`); it only answers the web client token. |
| `slackLists.download.start` / `.get` | A CSV in position order with columns in All items order, but no record ids, so rows can't be matched to items safely. |
| `conversations.history` on `C` + the file id without its `F` | One `list_record_comment` root per record that has been opened or commented on, with `reply_count` and `slack_list.list_record_id`. This is the comment count. |
| `conversations.replies` with ts `<fileId>-<recordId>` | The record's comment thread. It works for every record and creates the root if the record had none. |
| `slackLists.items.update` | Accepts a title change, a cleared title (empty `rich_text`, which reads back as `""`), and a `message` cell as `["<permalink>"]` or `[]` to clear. |

So the build carries `position` and `view_positions` from items when Slack sends them and sorts by them, the Slack fake sends them with API order different from position order, and real Slack lists show API order until Slack exposes positions to OAuth tokens (see Gaps). Columns, visibility, views, the default view and comment counts all come from real data.

## Saving views to Slack · 5 November 2026

Slack's public API has no view writes. Slack's own client keeps views with `lists.views.create` and `lists.views.update`, which answer the web client token the desktop app holds; checked on avazal.slack.com against "Untitled list" (`F0CEYNRU3PB`):

| Parameter | Shape | Read back by `files.info` |
|---|---|---|
| `filters` | `[{column_id, operator, values}]`; operators `contains`, `does_not_contain`, `is_empty`, `is_not_empty`, `less_than`, `greater_than`; `viewer` is the person looking | As sent, plus `key` and `typed_values` |
| `sorts` | `[{column_id, ascending}]` | As sent, plus `key` |
| `grouping` | `{group_by_column_id}`; `""` clears it | `{}` when cleared |
| `columns` | `[{id, visible}]` | Visibility per column |
| `name`, `show_completed_items` | strings | As sent |

`lists.views.create` needs `type` (`table`), takes the same parameters, and answers the new view's `id`. `lists.views.delete` takes `list_id` and `id`.

Mapping (`packages/slack/src/mapping/lists/list-view-filters.ts`): `contains` is Contains on text columns and Is elsewhere, `does_not_contain` is IsNot, `is_empty` / `is_not_empty` are Empty / NotEmpty, `less_than` / `greater_than` with a `YYYY-MM-DD` value are Before / After. Anything else is dropped on read.

Behaviour, the same as Slack's own Save:

- Changes on a tab stay local. Once the view on screen differs from Slack's in filters, sorts, grouping or hidden fields, the toolbar shows **Save view** after the chips, in the desktop app only.
- Save view → **Update "<view>"** writes into that Slack view for everyone on the list; **Save as new view** creates a Slack view, named from the field or from the chips ("Assignee is me · Due date, soonest first"), and opens it; **Discard changes** drops the local edits.
- After a save the tab's local edits are cleared, so the tab follows Slack again. Edits made in Slack show up the next time the list is read (on open, focus, or 10s after the last read).
- Person filters offer "me", saved to Slack as `viewer`.
- In a browser there is no Slack session, so views stay local and Save view doesn't show.

The desktop call is `writeSlackListView` (`packages/schema/src/desktop/slack-list-views.ts`); `apps/desktop/src/main/slack/views/slack-list-views.ts` encodes it with `slackViewParams`. The Slack fake implements both methods and reads them back through `files.info`.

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

## Build notes · 5 November 2026

Preview every board on `/dev/todo-sheet?board=<board name>` (the names in `todo-sheet-v2/boards.txt`, for example `01-views-open`; add `&item=F0TODOSHEET:Rec003` for the pane), light and dark. The fixture is the generator's `ROWS` on a 4 November 2026 clock, returned in reverse with positions in board order, so every board proves position order. `apps/web/e2e/todo-sheet` renders each board at 1176 × 586 (the board under its 34px channel tab strip), DPR 2, checks the layout against the generator's geometry and compares pixels with `todo-sheet-v2/2x`; it writes `apps/web/test-results/todo-sheet/report.md`. `todo-sheet-v2/parity-report.md` has the results.

Decisions the boards settled where the spec was silent:

- Title minimum is 400px, not 360: board 01 keeps every lane with 416px of title and board 05 drops Priority beside the pane with 366.
- A Slack view's own filters define the view. Board 04 shows them without chips; since "Saving views to Slack" they show as chips so they can be changed and saved back. Sort, group and hidden fields start from the Slack view and are editable. A saved view is used only once someone changes it (`TaskView.edited`, or any saved view that isn't the default, for an API that predates the flag), so untouched views keep following Slack. Saved views are keyed per Slack view (`PUT /lists/:fileId/view?view=`), and every tab's view is read when the list opens, so switching tabs doesn't reflow.
- An active sort shows as a chip after the filters ("Due date, soonest first", board 17) and the header shows the arrow; removing the chip returns to Slack order.
- Search keeps its icon button beside the open field (board 14).
- Completed has no New item row (board 03).
- Mentions in titles stay medium `ink` and long ids stay mono, as `todo-sheet-spec.md` says; the v2 generator draws plain text there.
- Editing a title with a mention shows the mention as its name; an unchanged edit isn't saved, so the mention survives. A changed title is saved as plain text.
- Failed saves use the plain Todo toast with Retry and stay until acted on.
- The pane stays the shared 380px side pane; the boards draw 372.
- Read-only lists show no hints, following the spec; board 33 draws "Add" hints on the hovered row.

## Gaps

- **Row order on real lists.** Slack's public API gives no row position to OAuth tokens (see "Checked with a real token"). Real lists show API order; the fake and any future token that sends `position` or `view_positions` get Slack order. Options: read positions through the desktop app's web session (`lists.records.list`), or wait for Slack.
- **Comment counts and the history budget.** Counts come from one `conversations.history` page on the list's comment channel, read beside the items with a 2s cap; on any error or timeout the counts stay empty. Unlisted Slack apps get one history read per minute per workspace, and this read takes that slot.
- **"Comments live in Slack" on real lists.** The cause was the same budget: `conversations.replies` is limited to one call a minute per workspace for unlisted apps and shared with sync, and the wire waits at most 10s, so the pane fell back. In the desktop app the pane now reads and posts comments through the app's own Slack session (`readSlackListComments`, then `POST …/comments/thread` maps the thread on the server; posting uses `sendSlackMessage` into the record's thread), which that limit doesn't apply to. In a browser the server read still competes for the budget and can fall back; listing the app on the Marketplace lifts it.
- **Saving views from a browser.** View writes need Slack's web client session, which only the desktop app has; in a browser views stay in Avazal.
- **Deleting and renaming Slack views** isn't offered yet; `lists.views.delete` works through the same session.
- **Wrap field** (board 19's column menu) isn't built: there is no wrapped row height in the table.
- **Several messages** (board 41) lists each message by channel only; sender and date need one thread read per message.
- **Message preview** (board 40) reads the message through the thread endpoint; a message that is itself a thread reply, or one Avazal hasn't imported, shows no card.
- **Toasts** use the shared panel toaster, so their position and width follow `DESIGN.md`, not the board's centred toast.
- **Slack link** uses the workspace's domain when Avazal knows it and `app.slack.com` otherwise; the `app` form is unverified.
- **Saved views from v1** were stored per list without a view id. Until the API with `?view=` is deployed every tab reads and writes that one saved view; after it, each tab has its own and the v1 view isn't read.
- **Avazal link** is the `/chat?conversation=…&panel=list:…&item=…` form, which `validateChatSearch` round-trips; there is no short link.
- **Back to Todo** sits in the conversation tab bar's actions slot (right of the tabs, through `TabActionsSlot`, as canvas actions do), so it takes no row above the stream: a `soft` `compact-md` button with a 14px left arrow and "Back to {tab label}", falling back to the list title. No board draws it.
- **Go to message** in the fake stack lands on the message's conversation with the anchor set, but the fake's anchored history doesn't render a message posted after import, so the e2e spec checks the URL and the return rather than the highlight.
