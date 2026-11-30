# Todo · Linear-grade plan

Source: Paper file "avazal premium", page "Todo · Linear-grade · round 1" (boards L1–L4). Draft for review, 21 November 2026. Builds on `todo-sheet-v2-spec.md`; everything there about Slack order, views, saving views, editing, menus and data states still holds unless this plan changes it. Once a direction is approved, the decisions move into that spec and the boards into its Paper file.

## What feels off today

- **Hard to scan.** Every row carries every column at the same weight, so the title competes with empty Context and Message cells. Nothing says what needs attention first.
- **Hard to filter.** Filter, sort and group are three unlabeled icon buttons. Active filters read as text, not as editable chips with an operator.
- **The pane reads like a form.** Labels in a left column, values on the right, comments far below. It doesn't feel like the item is the subject.
- **The dialog is a different product.** Its header, pills and footer don't share the menu, chip and key styles the rest of the app uses.

## Boards

| Board | Direction | Keeps | Adds |
|---|---|---|---|
| L1 · Grouped list | Linear's list: one line per item, properties on the right, no column headers | Views, chips, Save view, row order | Group headers with count and `+`, priority glyph lane, focus row, Filter and Display as labeled buttons |
| L2 · Refined table | The v2 table, quieter | Lanes, inline edit, contained table | Field-type glyph in each header, sort arrow on the header, Filter menu with field list and value submenu with counts |
| L3 · Item pane | Item as a document | Shared 380px pane, `1 of 7`, ellipsis menu | Title, then property chips in one row, Context as body, source message card, linked docs, comments with a pinned composer |
| L4 · New item dialog | Linear's create | `DialogFrame`, breadcrumb list picker, pills, ⌘↵ | Source message chip, typed date entry ("fri" → Friday · Nov 27), Create more |

## Recommendation

Ship L1 as the default layout and L2 as the alternative, switched in Display. Lists are mostly read and triaged, which L1 does better; spreadsheets with many custom fields still need L2. L3 and L4 replace the current pane and dialog for both layouts.

## Decisions to confirm

- **Display menu** replaces the Sort and Group icons: Layout (List, Table), Group by, Order by, Show completed, Properties (the view's visible columns). Filter stays its own button because it's used most.
- **Filter chips** are three-part: field, operator, value. Each part opens its own menu. `+` adds another. Operators are only the ones Slack can save: is, is not, contains, is empty, is not empty, before, after.
- **Group headers** are 34px, sticky inside the scroller, collapsible, with the count and `+` that creates an item prefilled with that group's value.
- **Due-date groups** (Overdue, This week, Later) are a display grouping Avazal computes. Slack can only group by a field, so this grouping stays local and Save view doesn't offer it. Field grouping saves as today.
- **List row** is 36px: priority glyph, check, title, then comment count, message pill, due date and assignee avatar right-aligned in fixed lanes so they line up across groups. Empty properties draw nothing.
- **Overdue** dates use `attention`; urgent priority uses the existing priority glyph. No other colour on rows.
- **Keyboard**: `J`/`K` and arrows move the focus row; `X` selects; `F` opens Filter; `⇧D` opens Display; everything in v2's Keyboard section still applies. Check `X` against "selecting several rows", which v2 parked.
- **Status picker**: compact flat rows share the menu surface and focus treatment; dashed, empty, half-filled, checked and crossed circles distinguish Backlog, Todo, In progress, Done and Canceled. Labels stay neutral, a trailing check marks selection, and Clear is muted and only appears when a value is set. Enter selects, arrows navigate, Escape leaves the value unchanged, and closing returns focus to the field. `/dev/todo-sheet?board=status-picker` previews the shared editor.
- **Delete issue**: the row and pane action menus offer a separated destructive action for editable lists. Confirmation names the issue, explains deletion for everyone in Slack and that it cannot be undone, and initially focuses Cancel. Cancel or Escape preserves the issue and restores the menu trigger; pending deletion prevents dismissal and duplicate confirmation. Rejection retains the issue and comments with the service error inline. Confirmed deletion removes only that issue and its cached comments, closes its detail, and focuses the next surviving row or New item. The separate API-backed change stays unmerged until its API revision is deployed and healthy.
- **Pane**: property chips open the same pickers as the cells. Comments render through the existing comment bridge; there is no activity log.
- **Dialog**: the date pill accepts typed dates ("fri", "next fri", "dec 3", "tomorrow"), parsed on the client. Create more keeps the dialog open with list and pills kept and the title cleared.

## Slack parity

| Feature | Slack | Plan |
|---|---|---|
| Views, order, columns | Read from `files.info` | Unchanged |
| Filters, sorts, field grouping, visible columns | Saved with `lists.views.update` (desktop session) | Unchanged; Display writes the same view edits |
| Due-date grouping, List layout | Not in Slack | Local per Slack view; Save view ignores it |
| Comments | Record thread | Unchanged |
| Activity (who changed what) | No API | Not drawn |
| Read-only lists | No edits | No `+`, no New item, chips open read-only |

## Build order

1. **Toolbar.** Built. `tasks-toolbar.tsx`: labeled Filter and Display buttons; Display (board "L1b · Display menu") holds Grouping, Ordering with a direction toggle, and Properties as toggle pills, replacing `sort-menu.tsx`, `group-menu.tsx` and `columns-menu.tsx` (the table's +N header button is gone). Filters show as three-part chips (`views/chips/`) on their own 40px row under the toolbar, drawn only while there are chips, ending in a labelled "Add filter" ghost control with Clear on the right (Save view lives in the toolbar); sorts no longer draw a chip, Display shows them. A chip with no values or text yet narrows nothing and isn't saved to Slack. `F` and `⇧D` shortcuts. Value counts from loaded rows are in the Filter menu and the chip's value menu.
2. **Filter menu.** Built. `filter-menu.tsx`: `F` focuses a "Filter…" search that narrows fields and finds values across fields; values are a multi-select checklist with counts from the loaded rows, shared with the chip's value menu.
3. **List layout.** Built. Display › Layout switches List / Table, stored per list on this device (`todo-layout.ts`). The list (`components/tasks/list/`, `DataTable` variant `rows`) has no column headers: priority glyph lane, check and title, then comments, assignee avatars, due date (attention colour when overdue) and message. It shares cell pickers, selection, arrow keys and `J`/`K`. Grouping gains "Due window" (Overdue · This week · Later), local only and never saved to Slack. Group headers carry a `+` that opens New item prefilled with the group's value, shown only where the value can be prefilled.
4. **Pane.** Built. `task-pane-fields.tsx` to a chip row; `task-comments.tsx` below the source and documents; composer pinned.
5. **Dialog.** Built. Typed dates in the shared date picker (`typed-date-field.tsx`), so the dialog pill, cells and pane all take them; Create more switch in the dialog footer. Spec: "Typed dates and Create more (L4)".
6. **Checks.** Done. `42-todo-sheet-slack` e2e covers chips, Display, List layout with Due window grouping, typed dates and Create more; `todo-sheet:parity` boards and the Context and pane-hover fuzz suites pass.

## Not in this plan

Board layout, sub-items, bulk edits beyond selection, notifications on field changes, an activity log.

## Gaps

- **Delete-confirmation board.** Built from the existing shared destructive confirmation dialog; fresh light/dark dev fixtures cover confirmation and failure. Paper update remains pending because the local design connection is unavailable.

- **Status-picker board.** The implemented light/dark states are available in the dev preview; the Paper board still needs the flat-row update.

- **Due-date grouping in Slack.** Not expressible as a Slack view; stays in Avazal.
- **Value counts on large lists.** Counts come from loaded rows; lists that page will undercount until the list is fully read.
