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

- Changes on a tab stay local. Once the view on screen differs from Slack's in filters, sorts, grouping or hidden fields, the toolbar shows **Save view** as a quiet ghost button just left of Filter, in the desktop app only. It takes its room from the view tabs, so Filter, Display and New item never move. With nothing to save it isn't drawn.
- Save view → **Update "<view>"** writes into that Slack view for everyone on the list; **Save as new view** creates a Slack view, named from the field or from the chips ("Assignee is me · Due date, soonest first"), and opens it; **Discard changes** drops the local edits.
- After a save the tab's local edits are cleared, so the tab follows Slack again. Edits made in Slack show up the next time the list is read (on open, focus, or 10s after the last read).
- Person filters offer "me", saved to Slack as `viewer`.
- In a browser there is no Slack session, so views stay local and Save view doesn't show.

The desktop call is `writeSlackListView` (`packages/schema/src/desktop/slack-list-views.ts`); `apps/desktop/src/main/slack/views/slack-list-views.ts` encodes it with `slackViewParams`. The Slack fake implements both methods and reads them back through `files.info`.

## Layout (01, full-app-*)

| Element | Value |
|---|---|
| Page | `px-6`, 6px above the toolbar, 24px below the table |
| Toolbar | 44px. Views left (the active view's count in `ink-subtle`); right, one quiet family (`toolPill`: 28px, no outline, `ink-muted` medium label, `icon` glyph, `alpha-4` hover, `chip` when applied): search, Save view, Filter, Display; then a 16px `border` divider and New item `brand` with the `shadow-action` top highlight and `N` |
| View tab | 26px, `rounded`, 9px inline padding, 6px gap, medium label, count 12 / 16 `ink-faint`. Active: `chip` fill, `ink` |
| Filters | Chips follow the views after a 16px rule, in the same row, with Clear |
| Table | Hairline `border` frame (`shadow-frame`), 10px corners, content clipped. On long lists it fills the page and rows scroll inside; the header stays |
| Header | 32px, `fill-card` over `panel` (a step lighter than the group bands), hairline `border` rule below (`shadow-head-rule`). Each field: 12px field-type glyph in `ink-faint`, 6px gap, 12 / 16 medium `ink-muted` |
| Row | 36px, hairline `border-subtle` rule below (`shadow-rule`) |
| Grid | Every lane after the title, and the actions lane, has a hairline `border-subtle` rule on its left in the header and every row (`shadow-lane`), so columns read as a table rather than a list. All table lines follow `--line-width`: 0.5px on Retina at the raised `divider` alpha. Paper "avazal premium", page "Todo · table · for review" |
| Group | 32px band, `soft` fill, caret, lead (priority bars), 13px medium label, count as a 16px `alpha-8` pill in 11px medium `ink-muted` |
| Title lane | Flexible, 14px left inset, 14px check, 10px gap. Comment count on the right. Pencil takes the same slot on hover, so text is reserved room and never overlapped |
| Lanes | Assignee 150, Due date 104, Priority 96, Message 150, Context 172, Actions 40. Cells `px-3` |
| New item | Last row in ungrouped, creatable views; grouped views offer creation from eligible group headers |

Use the shared `DataTable` with `contained` for Table and `rows` for List. In Table, configured columns remain available by horizontal scrolling. The first column stays frozen, and the [title lane keeps a 400px minimum](../../apps/web/src/tasks/views/sheet-lanes.ts). Narrow layouts don't move columns into a +N menu.

## Editing (21–33)

- Text stays exactly where it sat. The cell takes a `selected` fill and a caret: no box, ring, shadow or hint.
- Long titles grow the row and push rows down, then return to 36px.
- Enter or blur saves. Esc cancels. Tab saves and moves on. This changes today's blur-cancels behaviour.
- A title cleared and saved shows "Untitled". Check what Slack accepts.
- Assignee, Due date and Priority keep the value in the cell with the fill and open the shared picker anchored under the cell.
- Message, when empty: search messages across accessible Slack channels or paste a Slack link. The shared combobox shows sender, channel, time and a single-line snippet; arrows choose, Enter attaches and Esc cancels. Search starts after two characters and a short debounce, with loading, empty, unavailable/retry and bounded Show more states. New item uses the same picker.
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
- The pill is the shared `InlineRef`: the channel's own glyph (muted `#`, lock, or the other company's icon for a shared channel) and its name. Hover fills it and shows a preview card with sender, date, channel and text. Items only store the link, so this needs a lookup by permalink. If that isn't possible cleanly, leave the preview out and list it under Gaps.
- Several messages: "+N" and a menu of each.
- Not found or no access: toast "That message isn't available", Open in Slack.

## Done (34–36)

The row turns faint in place. Toast "Moved to Completed", Undo `Z`, 6s; then it leaves Open. All items keeps it in place. Completed is newest first. Reopen: toast "Back in Todo".

## Data states (06–13)

Loading keeps the real toolbar and header with skeleton rows. "No items yet" with "Add the first item to get started." "Nothing open" row when all are done. "No items match", Clear filters. "Couldn't load Todo", today's description, Try again. "This list isn't available here", Open in Slack.

## Pane (05, 43–48)

Paper "avazal premium" / review page, board 05 (Item opens in its own plane): opening an item from the table opens it in its own split pane beside the conversation card, like a thread, so the table keeps its width and the conversation header and tabs stay whole. One item pane per tab: opening another item reuses it. The pane's bar reads "Todo in # design", then "3 of 8" (the current view only, " · Completed" when done), previous, next, the ellipsis, and the pane's own back, forward, menu and close. Stepping navigates the pane; closing it closes the pane. Without a pane grid (the `/dev/todo-sheet` boards) the item opens in the card's 380px side pane as before, with its own close. The ellipsis sits between next and close. Rename in the pane works the same way. The source message, comments, and reply composer are rendered in Avazal; see the source and comments Data table in `side-panes-spec.md`.

### Item as a document (L3)

Paper "avazal premium" / "Todo · Linear-grade · round 2", board L3. Under the title, the item's short properties (person, date, select, number, checkbox, link) sit in one wrapping row of 28px chips on the 20px content lane, each opening the same picker as its table cell. A set chip shows its glyph and value; an empty chip shows the field glyph and name in `ink-muted`. Long fields follow as labelled sections, Context first, then Message rendered by the shared message card, then Documents, then Comments above the pinned composer. Sections keep their field-name labels because a Slack list can have several long-text fields.

### Pane states (11)

Paper "avazal premium" / "Todo · item pane · edge cases", board 11. Every editable value, and the title, is one tile (`PANE_TILE` in `cells/cell-look.ts`): 28px inside the 32px row, `rounded-sm`, starting 8px before the text (6px for the title) so the text never moves, and ending on the content edge, level with the section hairlines. Hover `alpha-4`, press `alpha-8`, open and editing `selected`, keyboard focus `alpha-4` with a 1px inset `tab-edge` ring; fills fade over 100ms. Empty hints lift from `ink-faint` to `ink-muted` on hover. Wrapped values (Context) keep 4px above and below the lines. Labels stop 8px short of the tile. Read-only values and the message row have no tile (the card owns its hover). Links inside sections (documents, pull requests, the suggestion) go `ink-body` to `ink` on hover, never underlined.

### Files and media (no board)

Slack keeps text and links in rich-text cells such as Context; images and other files live in a list's Files field (`attachment` column). The pane shows that field as a section of 48px tiles, the composer's `MEDIA_TILE`: image thumbnails through the chat file route (`?variant=thumb`), a paperclip when there is no thumbnail, then a `+` tile that opens the file picker. Clicking a tile opens the full file; hover shows the composer's remove button, which writes the field without that file.

Files reach the Files field from the `+` tile, a drop anywhere on the pane's fields (the composer's drop overlay, "Add to Files"), or a paste into the pane, including a paste while editing Context. Uploads show the composer's progress tiles and Retry. A list with no Files field takes the same drop, pick or paste into Context instead ("Add to Context"): Slack's API can't add a column to an existing list, so each file is finished in Slack and appended to Context as its own line, a link to the file's permalink named by its title. Pasting a file while editing Context saves the draft first so the link isn't overwritten. Only a list with neither field refuses files.

| Action | API |
| - | - |
| Upload | `POST /v1/chat/workspaces/:workspaceId/files` (the composer's upload; Slack `files.getUploadURLExternal` and the upload URL) |
| Attach | `POST /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/files` with `fieldId` and `fileIds` → `Task`. Slack: `slackLists.items.info`, `files.completeUploadExternal` with no channel, then `slackLists.items.update` with the existing and new file ids |
| Remove | `PATCH …/items/:itemId` with the field's remaining files |

## Comments

Slack shows a count on the row. Avazal reads the newest comments through the Slack bridge, posts replies into that thread, and loads older comments using the cursor on the previous page.

## New item dialog (00F, 00F.1–00F.3)

Paper page "Todos · New item dialog (Linear-style)": dialog over the Todo tab (00F), states (00F.1), property menus (00F.2), keyboard map (00F.3). The toolbar button, `N`, and the ungrouped **New item** row open the same dialog; the row is not an inline editor. Creating from a group header prefills that group's value when supported.

- `DialogFrame` at `details` (600) with `DialogFooter` ("Create item", ⌘↵) and `DialogFailure`. Header: list breadcrumb ("#team · Todo ▾", picks the list) and ×.
- Title, then Context: the list's Context column (its first long-text field that isn't the title), edited like the pane's Context. No Context column, no box.
- Pills are the list's editable fields in table order: role fields first (Assignee, Due date, Priority), then a rule, Branch or PR, then `···` for the rest. Each opens the cell's existing picker under the pill. A set pill shows its value with a faint fill.
- `+` is a 28px square outlined button: Link a document (the pane's picker), Link a message (only when the list has a Message column).
- Branch or PR needs a GitHub connection; without one the menu shows Connect GitHub and the item can still be created.
- Esc keeps the draft for that list; the next `N` restores it. Pending: "Creating…", both buttons off, Esc ignored.
- Failure: Slack rejected the create, so the draft stays and Create item retries. If the item is created but a link fails, the dialog closes, the item opens, and the pane shows the link error.
- `⌘⌥↵` creates and opens the item in the pane.
- From a message: More actions → "Create item" opens the dialog with the message text as the title, the message linked, and the breadcrumb on this conversation's list (or the last list used).

### Typed dates and Create more (L4)

Paper file "avazal premium", page "Todo · Linear-grade · round 2", board L4.

- Every date picker (dialog pill, table cell, pane chip) opens with focus in a "Type a date" field above the calendar. Typing suggests up to four dates, each with its name and short date: weekdays give this one and the next ("fri" → Friday · Nov 27, Next Friday · Dec 4), "next fri" gives only the second, "today", "tomorrow", "next week", "in 3 days", "2w", and calendar dates in either order ("dec 3", "3 Dec"), rolled into next year when already past unless a year is typed. Parsed on the client (`tasks/cells/typed-date.ts`); ↑↓ move, ↵ picks the highlighted one, clicking the calendar still works.
- Footer: a "Create more" switch left of Cancel. On, Create item keeps the dialog open: the list and pills stay, the title, Context and links clear, focus returns to the title and a toast names the item made. `⌘⌥↵` (create and open) always closes. Off by default each time the dialog opens.

| Step | Reads / writes |
|---|---|
| Fields, members | `TaskSource` already loaded for the tab |
| Create | `POST /v1/chat/conversations/:conversationId/lists/:fileId/items` (`createTask`, one `slackLists.items.create` with title, Context, pills and Message) → `Task` with `work` |
| Branch or PR | `PUT /v1/work/items/:id/development` with the pasted or picked URL |
| Documents | `POST /v1/work/items/:id/documents` per document |
| PR picker (new) | `GET /v1/work/connections/github/candidates?q=` → open PRs and branches across the org's installed repos |
| List picker | Conversations with a Todo list Avazal has opened |

### Build order

1. **Dialog.** `components/tasks/new-item/`: dialog, field pills (reusing the cell editors), `+` menu; `useCreateItem` wraps `taskCreateMutation`, waits for the saved `Task`, then links development and documents. Remove `NewTaskRow` and `adding` from tasks context. Paste-a-URL for Branch or PR.
2. **PR picker.** Server: candidates route in `github-work.ts`, reading through the installation client in `github-development-provider.ts` (open PRs, then branches, matched on `q`, 20 max). Web: Branch or PR menu lists them, paste still works.
3. **From a message.** `MessageMoreMenu` item "Create item", list picker in the breadcrumb, draft prefill.
4. **Checks.** Unit tests for the create-then-link sequence and failure split; `42-todo-sheet-slack` e2e: create with Context and pills, Esc restores draft, link failure opens the pane, from-message prefill; Paper parity screenshots light and dark on `/dev/todo-sheet`.

## Not in this build

Drag to reorder, selecting several rows, subtasks, Board layout, notify when a field changes.

## Build notes · 5 November 2026

Preview every board on `/dev/todo-sheet?board=<board name>` (the names in `todo-sheet-v2/boards.txt`, for example `01-views-open`; add `&item=F0TODOSHEET:Rec003` for the pane), light and dark. The fixture is the generator's `ROWS` on a 4 November 2026 clock, returned in reverse with positions in board order, so every board proves position order. `apps/web/e2e/todo-sheet` renders each board at 1176 × 586 (the board under its 34px channel tab strip), DPR 2, checks the layout against the generator's geometry and compares pixels with `todo-sheet-v2/2x`; it writes `apps/web/test-results/todo-sheet/report.md`. `todo-sheet-v2/parity-report.md` has the results.

Decisions the boards settled where the spec was silent:

- Historical board geometry: board 01 kept every lane with 416px of title, while board 05 dropped Priority beside the pane with 366px. That overflow treatment predates the shipped 400px minimum and horizontal scroll.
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
- **Browser comment availability.** `conversations.replies` shares the unlisted app's one-call-per-minute workspace budget with sync. When it cannot read the thread, the pane reports that comments are unavailable without linking out. Desktop reads and posts through its own Slack session.
- **Saving views from a browser.** View writes need Slack's web client session, which only the desktop app has; in a browser views stay in Avazal.
- **Deleting and renaming Slack views** isn't offered yet; `lists.views.delete` works through the same session.
- **Wrap field** (board 19's column menu) isn't built: there is no wrapped row height in the table.
- **Several messages** (board 41) lists each message by channel only; sender and date need one thread read per message.
- **Message preview** (board 40) reads the message through the thread endpoint; a message that is itself a thread reply, or one Avazal hasn't imported, shows no card.
- **Toasts** follow the [shared panel toaster's position and width](shell-nav-spec.md#r09--toasts), not the board's centred toast.
- **Slack link** uses the workspace's domain when Avazal knows it and `app.slack.com` otherwise; the `app` form is unverified.
- **Saved views from v1** were stored per list without a view id. Until the API with `?view=` is deployed every tab reads and writes that one saved view; after it, each tab has its own and the v1 view isn't read.
- **Avazal link** is the `/chat?conversation=…&panel=list:…&item=…` form, which `validateChatSearch` round-trips; there is no short link.
- **Back to Todo** sits in the conversation tab bar's actions slot (right of the tabs, through `TabActionsSlot`, as canvas actions do), so it takes no row above the stream: a `soft` `compact-md` button with a 14px left arrow and "Back to {tab label}", falling back to the list title. No board draws it.
- **Files on real Slack** are unverified: Slack's docs don't give the `attachment` cell format or say whether a file finished with no channel becomes visible to everyone who can see the list. The build sends `attachment: ["F…"]`, as it already did for edits, and reads back strings or `{ file_id }`. Check it against a real list once the Parity Tester session is recaptured, which needs `files:write` and `lists:write` (the web session has both).
- **Media inside Context** isn't possible in Slack: rich-text cells hold text, links and mentions only. Pasting a file into Context therefore adds it to the Files field when the list has one, and falls back to a link in Context otherwise. That link may open only for its uploader in real Slack, because the file is finished with no channel; check it with the Files check above.
- **File names** aren't shown: Slack's item read gives file ids only, so tiles show the thumbnail and a paperclip otherwise. Names need one `files.info` per file.
- **Files board**: no Paper board draws the Files section; it reuses the composer's tiles.
- **Go to message** in the fake stack lands on the message's conversation with the anchor set, but the fake's anchored history doesn't render a message posted after import, so the e2e spec checks the URL and the return rather than the highlight.

### Message search build notes

Slack-indexed search uses the requesting user’s permissions and includes accessible channels Avazal has not imported, without joining or importing them. Results are cached per workspace and query for 30 seconds and capped at five 20-result pages, followed by a refine-search hint. Saved references retain the Slack permalink. The item pane revalidates unimported message previews through the provider instead of treating an unknown sidebar channel as private; failures offer Retry message and never display a cached snippet. Search, loading, empty and retry states are recorded in Paper file "Charlie 2", page "Todos · New item dialog (Linear-style)", board "00F.4 · Todo message search · states" (`B2Q0-1`).
