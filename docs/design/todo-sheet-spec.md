# Todo sheet spec

Source: Paper file "Charlie 2", page "Todo sheet", boards T0–T13 in dark and light. Status: approved by Charlie for build, 4 November 2026; built 4 November 2026 (see Build notes). Exported reference values and images live in `docs/design/todo-sheet/`; read its `README.md`. "Todos" boards L1–L9 and "Avazal run" board 39 are now on "Avazal run · superseded". `conversation-spec.md`, "List tab (39)", now points here. Index rows 119 to 121.

Shells come from "Avazal chat · compact" C3 and C4, the only full shell with a light version and the real `#team` tabs. They carry the same frame as "0 · App frame".

Decisions the boards carry:

- A column is shown whole or not at all. No clipped column, no horizontal scroll at default widths.
- Flat rows, no box, no cell lines, no header fill. One brand button: New item.
- Clicking a title opens the pane. Rename from the pencil, Enter or the pane. Every other cell edits on click. Confirmed by Charlie, 4 November 2026.
- Done items leave the open list and sit in a Completed section, collapsed by default. No strikethrough anywhere: rows, pane or toast.
- Overdue is a 6px `attention` dot beside a normal date, not coloured text. Chosen as the simplest option: it is already on every board and follows the no coloured text rule. Charlie can overturn this; going back to `text-attention` is one class in `field-view.tsx` plus removing the dot.

## Composition

| Part | Change | Files |
|---|---|---|
| Table | `DataTable variant="sheet"` with `frozen`; retire `grid` | `task-table.tsx`, `packages/ui/src/components/tables/data-table.tsx` |
| Wrapper | Drop `rounded-md border` and `px-6`; rows run edge to edge, first and last cells own the 24px inset | `task-table.tsx`, `tasks-tab.tsx` |
| Title cell | Remove Open; whole cell opens the pane; hover pencil (24px, `chip`) starts rename | `title-cell.tsx` |
| Title editor | Floating, wrapping editor over the row instead of the one-line input | `inline-editor.tsx`, `field-cell.tsx` |
| Done | Check `ink-subtle` fill with a `panel` tick; drop `line-through` | `task-checkbox.tsx`, `title-cell.tsx` |
| Completed | A section after the open rows, built on `GroupHeader` | `apply-view.ts`, `group-header.tsx` |
| Columns (+N) | New menu; measures which columns fit, lists the rest | new `columns-menu.tsx`, `task-table.tsx` |
| Pane | Standard frame; 15 / 22 wrapped title; composer pinned to the bottom | `task-pane.tsx`, `task-comments.tsx` |

## Sheet (T1)

| Element | Value |
|---|---|
| Toolbar | 44px (`h-11`), `px-6`, 4px gap. "Todo" 15 / 20 semibold `ink`. Count 13 / 18 `ink-subtle`: "18 open · 12 done", or "11 of 30" under a filter or search. Search 136px, Filter, Sort, Group (`TOOL`, unchanged), New item `brand` `mail` with the `N` tile. |
| Header | 32px, 1px `border` under it, 12 / 16 medium `ink-muted`, no glyphs, no fill. Hover fills the cell with `alpha-4` and shows a 10px caret. |
| Row | 32px (`h-8`), 1px `border-subtle` bottom line, 13 / 18. Hover `alpha-4`. |
| Title lane | Flexible. 24px left inset, 14px check, 10px gap, text `ink`, truncates. Untitled is `ink-subtle`. |
| Lanes | Assignee 156, Due date 120, Priority 96, Message 188 including the 24px right inset. Due date is 156 when it is the last lane, to hold +N. Cells `px-3`, 6px gap. |
| Assignee | 18px avatar `rounded-tile`, name `ink-body`, "+1" 12 / 16 `ink-subtle`. |
| Priority | `PriorityBars` + label, unchanged. |
| Message | 20px pill, `chip`, `rounded-sm`, `#` `ink-faint`, name 12 / 16 medium `ink-secondary`, truncates. The word "Message" goes: the header says it. |
| Overdue | 6px `attention` dot, 6px gap, date in `ink-body`. |
| Mentions in titles | Medium `ink`, no colour or pill. |
| Long ids | UUIDs and 24-character hex ids render first 8 … last 4, Geist Mono 12 / 18. |
| New item row | 32px, 14px plus `ink-subtle` in the check slot, 13 / 18 `ink-subtle`. |
| Completed | 32px, 10px caret in the check slot, "Completed" medium `ink-muted`, count `ink-subtle`. |
| +N | 20px, `chip`, `rounded-sm`, 11 / 14 medium `ink-muted`, right end of the last header cell. Opens Columns. |

Fit rule: columns follow field order. If they don't all fit beside a 480px title, drop whole columns from the right into +N. With the 380px pane open at this window, Priority and Message drop. Dropping is measured, never saved.

## Selected row and pane (T2)

| Element | Value |
|---|---|
| Selected row | `alpha-4` with a 1px inset `tab-edge` ring, the `List.Row` cursor look. |
| Pane | 380px frame from `side-panes-spec.md`, 1px `border` left. |
| Header | 44px, `pl-5 pr-2.5`. "Item 2 of 30" 13 / 20 medium `ink-muted`. 28px icon buttons: previous, next, Open in Slack (arrow glyph, label in the tooltip), close. |
| Title | `px-5 pt-4 pb-3`, 16px check, 10px gap, 15 / 22 medium `ink`, wraps in full. Done: `ink-faint`, filled check. |
| Fields | `px-5`, rows at least 32px, 104px label 13 / 18 `ink-faint`, no field glyphs, value 13 / 18 `ink-body`. Empty values show the hint at rest in `ink-subtle` ("Set due date"). Context wraps at 13 / 20. |
| Comments | 1px `border` above, 12px top. "Comments" 13 / 20 medium `ink` + count. Messages 24px avatar, 8px gap, name 13 / 18 semibold, time 12 / 16 `ink-faint`, body 13 / 20 `ink-body`. |
| Composer | Pinned to the pane bottom, `px-3 pb-3`. Send stays neutral, not `brand`. |

## Editing (T3, T7)

| Element | Value |
|---|---|
| Title editor | Floats over the row from the text's left edge minus 8px to the end of the title lane. `raised`, `rounded-md`, 1px `ring` outline, dropdown drop. Text keeps its position, wraps, breaks anywhere. Full ids are shown here. Key hints right-aligned: Enter Save, Esc Cancel. The row keeps its height; nothing moves. |
| Other inputs | Date and number edit in the cell with a 1px inset `ring`. |
| Pickers | The cell keeps its value with the same ring; menu 8px in, `menu`, `rounded-lg`, `shadow-dropdown`, items 28px, `rounded-item`. Selected item `menu-selected` with a tick. Assignee adds a search row. Clear stays as it is in `picker-menu.tsx`. |
| New item | Row becomes an inline input, placeholder "Name the item, then press Enter". |

## Grouped and filtered (T4)

Filter and Group take the `data-active` look when in use. Filter bar 32px, `px-6 pb-2`: chip 24px `chip` `rounded-sm` with field `ink-faint`, value medium `ink-secondary`, 12px close; Add filter; Clear at the right. Group rows are `Completed` rows with a 13 / 18 semibold `ink` label. Completed always comes last, whatever the grouping. Done rows: title and values `ink-faint`, bars `ink-faint`, avatar at 55% opacity.

## Loading and empty (T5–T7)

Loading follows `states-spec.md`: real toolbar and header, `SkeletonScope` over 16 rows, flat `alpha-4` bars, same lanes. Empty, No match, Couldn't load and Not available keep today's copy and `EmptyState variant="surface"`, with a `line` action. The failed state moves from `Notice` to the same `EmptyState`, as `conversation-spec.md` board 42 already lists it. Item not found stays a title only.

## Done states (T8–T10, T12, T13)

| Case | Behaviour |
|---|---|
| Rest | `ink-subtle` filled check with a `panel` tick, every value `ink-faint`, bars `ink-faint`, avatar 55%, ref name `ink-faint`. No overdue dot, whatever the date. |
| Check hover (open) | 1.5px `ink-faint` ring with a faint tick. |
| Hover, selected (done) | Same as open rows: `alpha-4`, pencil on hover, cursor ring when selected. |
| Just completed (T9) | The row stays where it is and turns faint, so nothing jumps under the pointer. Counts update at once. Toast "Moved to Completed", Undo `Z`, 6s. When the toast ends the row moves into Completed. A second check within the window keeps both rows in place. |
| Undo | Row goes back to its open look, in place. |
| Reopen from Completed | Same rule in reverse: the row turns open in place, toast "Back in Todo", Undo `Z`, then it moves to its place in the open rows. |
| Completed open (T8) | Section opens below New item, state saved in `view.collapsed`. Newest first by `updatedAt`. |
| Done item in the pane | Header "Item 20 of 30 · Completed", 16px filled check, title `ink-faint`, fields stay `ink-body` so they read. The check reopens it. |
| All done (T10) | Toolbar "0 open · 12 done". One 32px "Nothing open" row, `ink-muted`, New item, Completed forced open, not saved. |
| Filter leaves only done | "No open items match" in the same row, Completed forced open. Shown items count in "2 of 30". |
| No match at all | Full `EmptyState`, unchanged. |
| Done field read only | Check keeps its look, no hover, no click. |
| No done field | No check, no Completed, count "48 items", title starts at the 24px inset. |
| Grouped (T4, T11) | Completed stays one section after every group, never inside one. A group whose items are all done disappears. Empty groups aren't shown. No value group ("No priority") is last, medium `ink-muted`. |
| Done while filtered out | Row stays until the toast ends, then leaves the view. |

## Row and cell values (T12)

| Case | Behaviour |
|---|---|
| Untitled | "Untitled" `ink-subtle`. Pane shows it in `ink`, and rename starts with an empty field. |
| Too long | Truncates at the title lane, pencil overlays on hover without moving text. |
| Only a link | Protocol dropped, plain text, truncates. |
| Empty, on hover | "Assign", "Set date", "Add" 12 / 16 `ink-subtle`. Nothing at rest. |
| Several people | First person + "+2". All show in the pane. |
| Person left | `ink-faint` tile, "?", "Unknown". |
| Dates | "Today", "Nov 7", other years "Jan 4, 2027". Overdue dot only on open items. |
| Message | Public `#`, private lock glyph, several "+1", unresolved plain "Message" with no glyph. |
| Field can't be edited | No hover hint, no pencil on read-only titles, row hover stays. |
| Save failed | Cell returns to the saved value, toast "Couldn't save Due date", Retry, stays until acted on. Same for the done check: the row turns open again. |

## Pane states (T13)

Done item, empty item (hints at rest, Previous at 35% on item 1, Next likewise on the last), comments loading (flat `alpha-4` bars, fields ready), comments elsewhere (no composer). Below 1024px the pane replaces the sheet, per `side-panes-spec.md`.

## Search, sort, group together (T11)

Search with a value gets a 1px `line-strong` inset ring and a 12px clear. Sort and Group take the `data-active` look. Count reads "5 of 30" and includes done matches.

## Data

Paths are under `/v1/chat/conversations/:conversationId`.

| Board | Route | Used for |
|---|---|---|
| T1–T5 | `GET /lists/:fileId` (`tasks`) | Fields, items, members, link, capabilities |
| T1–T5 | `GET /lists/:fileId/view` (`taskView`) | Filters, sorts, group, collapsed sections, hidden columns |
| T3, T7 | `PATCH /lists/:fileId/items/:itemId` (`updateTask`) | Cell edits, title, done check |
| T7 | `POST /lists/:fileId/items` (`createTask`) | New item |
| T2 | `GET /lists/:fileId/items/:itemId/comments` (`taskComments`) | Comments |
| T2 | `POST /lists/:fileId/items/:itemId/comments` (`commentOnTask`) | Add a comment |
| T4, T7 | `PUT /lists/:fileId/view` (`saveTaskView`) | Filter, sort, group, collapse, hide |

Nothing drawn needs a new route, so nothing is marked Parked.

## Build notes · 4 November 2026

Preview every board on `/dev/todo-sheet?board=t1` … `t11`, `t13-empty`, `t13-loading`, `t13-elsewhere` (add `&item=F0TODOSHEET:Rec001` for a selected item), light and dark. The fixture is the board data from `todo-sheet/source/sheet.ts.txt` on a 3 November 2026 clock, so "Nov 4" and "Today" read as drawn. `bun run --cwd apps/web todo-sheet:parity` renders each board at 1184 × 796, DPR 2, and compares boxes, paint styles and the `2x/` images; it writes `apps/web/test-results/todo-sheet/report.md`. `node scripts/e2e/mac.ts --grep "" --command "cd apps/web && bash e2e/todo-sheet/run.sh" --results apps/web/test-results/todo-sheet` runs it on the macOS Devbox for text pixels.

Decisions the boards settled where the spec was silent or differed:

- Dates: only "Today" is relative; "Tomorrow" and "Yesterday" went, as T1 draws tomorrow as "Nov 4".
- Group order: choices follow option order; people follow first appearance in the open rows (T4: Tanvir, Charlie, Owen). The no-value group is last.
- New item sits after the open rows only when the sheet isn't grouped (T4 and T11 go straight to Completed); it still appears while adding.
- Completed open is stored as the reserved key `@completed:open` in `view.collapsed`, so existing saved views read as collapsed with no migration. Grouping keeps the key.
- Empty values sort last in both directions.
- Multi-value filter chips name every value ("is High, Medium").
- The pane uses the shared resizable divider (`side-panes-spec.md`) as its visible 1px line and keeps a transparent 1px `border-l`, so its content sits exactly where the board's does (805–1184). The divider takes 1px from the body: 803px instead of 804, with the line in the shared `border-subtle`.
- The open check's 1.5px ring is an inset ring: Chrome floors a 1.5px border to 1px, the ring paints the same 3 device pixels Paper does.
- The done toast is the shared panel toast without an icon; the title editor uses `shadow-dropdown`; comments, their 24px avatars (`ChatAvatar size="comment"`) and the composer are the shared chat parts; the empty states use `EmptyState variant="sheet"`.

## Gaps

- Completed collapsed by default: built (see Build notes).
- Restoring a hidden column: built, Columns (+N) lists Hidden and No room fields.
- Assignee search: built in `picker-menu.tsx` (`search` prop), client side over the list's people.
- Open and done counts: derived on the client from the done field. Lists with no done field keep "48 items" and have no Completed section.
- Message pill: `TaskRef.label` is null from Slack, so `message-refs.tsx` resolves the channel from the permalink against the directory (`#` public, lock private) and falls back to "Message" with no glyph.
- Message preview in the pane: not drawn. L8 quoted the message, but an item only holds the link. Needs a lookup by permalink.
- Completion time: no field says when an item was done. Completed sorts by `updatedAt`, which any edit changes.
- Hold before moving: client state only, lost on reload. Comment count on rows: not drawn. `Task.comments` is null from the Slack mapping.
- Overdue and mentions: built in `field-view.tsx` and `sheet-inline.tsx`; the [shared table reference](system-reference.md#list-tables-and-sidebar) documents the `sheet` row and the retired `grid` variant.
- View save failed (sort, filter, hidden or resized columns): built 5 November 2026 like Save failed, the view returns to the saved one and the toast reads "Couldn't save the view" with Retry; a failure that a later view change already replaced shows nothing. Not drawn; T-boards need the toast.
- The 24px comment avatars render through the shared `Message.Avatar` and carry no `design:todo-avatar` key, so the parity report lists them as missing boxes.
