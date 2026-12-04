# Todo sheet v2 · parity report

Run on the Namespace macOS Devbox, 5 November 2026, with `node scripts/e2e/mac.ts --grep "" --command "cd apps/web && bash e2e/todo-sheet/run.sh" --results apps/web/test-results/todo-sheet`. 56 boards, 56 passed. The same harness run on Linux gives the same layout results and pixel counts within a few hundred pixels.

## How it compares

- Each board renders on `/dev/todo-sheet?board=<name>` at 1176 × 586, DPR 2. The board PNGs are 1176 × 620 with the 34px channel tab strip on top; the harness crops that strip off, because the strip is the app's conversation tab bar, not part of this build.
- **Layout checks** compare boxes in the app with the generator's geometry (`source/r6.ts.txt`): toolbar at 24, 6, 44px tall; table at 24, 50 with the page width minus 48; header 34px; rows 32px from y 84 on boards whose rows are static; view tabs 26px; the table's 10px radius. Within 1px.
- **Pixels** use pixelmatch at threshold 0.1 against the PNG, split into pixels outside text and inside text boxes. Text is Geist on the boards and the app's own font in the build, so the inside-text numbers measure glyph shapes and stay around 8–14% on every board; they aren't a target. Outside text is where boxes, fills, rules, radii and colours show up.
- Every board was also looked at side by side with its capture, light and dark, by a person reading both images.

## Results

| Board | Layout | Outside text | Matched | Didn't match |
|---|---|---|---|---|
| 01 Open | 14/14 | 0.24% | Views, toolbar, bordered table, header fill, lanes, row hover with pencil, hints and ellipsis, comment counts, overdue dot, message pills | Avatars are the app's (initial tile in the member colour) where the board draws a grey "CL" tile; the `autumn-readymag` pill truncates inside its lane where the board lets it overflow |
| 02 All items | 16/16 | 0.31% | Done rows in place, faint, filled check | Avatars |
| 03 Completed | 8/8 | 0.14% | Newest first, no New item row | Avatars |
| 04 Custom Slack view | 11/11 | 0.16% | Custom tabs after All items, viewer and date filters, no chips | Avatars. Since views save to Slack, the view's own filters show as chips ("Due date is before Nov 10"), which the board doesn't draw |
| 05 Item open | 6/6 | 1.09% | Selected row ring, lanes fit beside the pane, pane header with arrows and ellipsis, fields, comments | The pane is the shared 380px side pane (board 372), so the pane content sits 8px left; +3 shows in the header where the board omits it; the comment composer is the shared chat composer (taller, emoji and Send) |
| 06 Loading | 6/6 | 0.08% | Real toolbar and header, 8 skeleton rows with the board's bar widths | — |
| 07 Empty list | 6/6 | 0.08% | "No items yet" inside the table, New item row | — |
| 08 All done | 6/6 | 0.08% | "Nothing open" row, counts 0 / 10 / 10 | — |
| 09 No match | 6/6 | 0.15% | Chip "Priority is High", Clear, empty state with Clear filters | — |
| 10 Couldn't load | 5/5 | 0.14% | Card-only failure with Try again, tabs without counts | — |
| 11 No access | 2/2 | 0.08% | Card at 24px, no toolbar, Open in Slack | — |
| 12 Long list | 6/6 | 0.51% | Table fills the page, rows scroll under the sticky header | Tab counts read 20 / 0 / 20 because the fixture really has 20 open rows; the board reuses 8 / 2 / 10 |
| 13 Narrow window | 14/14 | 0.39% | Assignee and Due date fit, +3 | — |
| 14 Search | 6/6 | 0.13% | 190px field with ring and clear, search icon kept, counts 1 / 0 / 1 | — |
| 15 Filter applied | 8/8 | 0.15% | Two chips after the rule, Clear, Filter active | — |
| 16 Add filter menu | 6/6 | 0.45% | Field list, anchored to the Filter button | Shared menu: submenu chevrons on each field |
| 17 Sorted by due date | 14/14 | 0.25% | Sort chip, header arrow on Due date, order 6, 5, 1, then position | — |
| 18 Grouped by priority | 6/6 | 0.24% | Section rows with bars, counts, No priority last | — |
| 19 Column menu | 6/6 | 0.37% | Header hover with caret, Sort, Filter, Group by field, Hide field | Wrap field isn't built (Gaps); shared menu item metrics |
| 20 Hidden fields | 6/6 | 0.77% | Fields with ticks, No room section | Shared menu item metrics |
| 21 Rename | 6/6 | 0.24% | Text stays in place on the `selected` fill, comment count hidden | The caret isn't captured (the harness hides carets) |
| 22 Long title | 6/6 | 0.28% | Row grows and wraps, rows below move down | Caret |
| 23 Rename cleared | 6/6 | 0.26% | Empty field on the fill, "Untitled" placeholder | Caret |
| 24 Context | 6/6 | 0.26% | In-place edit on the fill | The board lets text run past the lane; the build clips at the lane edge |
| 25 Assignee picker | 6/6 | 0.44% | Value kept on the fill, picker 8px in and 2px under the cell, "Find a person", tick, Clear | Shared menu metrics |
| 26 Due date picker | 6/6 | 0.72% | "Set date" kept in the cell, Today / Tomorrow / Next week, compact month grid, today ringed | The month grid is the shared calendar: both nav arrows, 2px row gaps |
| 27 Priority picker | 6/6 | 0.40% | Bars and labels | The shared picker ticks the current value and says Clear where the board says No priority |
| 28 Add a message link | 6/6 | 0.24% | "Paste a Slack link" in the cell on the fill | Caret |
| 29 Link not valid | 6/6 | 0.43% | Destructive inset ring, toast copy | Toasts are the shared panel toaster: wider and placed by the [shell toast spec](../shell-nav-spec.md#r09--toasts), not centred |
| 30 New item | 6/6 | 0.26% | Selected row with check and typed text | — |
| 31 Keyboard focus | 6/6 | 0.35% | 1px `ink-muted` inset ring on Due date of row 3 | — |
| 32 Save failed | 6/6 | 0.44% | Value back, "Couldn't save Due date" with Retry | Toast placement |
| 33 Read-only list | 6/6 | 0.16% | No New item, no pencil | The board draws "Add" hints on the hovered row; the build follows the spec and shows none |
| 34 Just completed | 14/14 | 0.45% | Row stays faint in place, counts 7 / 3 / 10, toast with Undo Z | Toast placement |
| 35 Reopened | 6/6 | 0.30% | Row turns open in place in Completed, "Back in Todo" | Toast placement |
| 36 Done row menu | 6/6 | 0.79% | Open item, Go to message, both copies, Rename, Reopen | Shared menu: shortcuts are key tiles, not plain text |
| 37 Row menu | 14/14 | 0.71% | Same, Mark complete | Shortcut tiles; the pointer is still over the row, so its hints show |
| 38 Row menu, no message | 6/6 | 0.66% | No Go to message | Shortcut tiles |
| 39 Link copied | 6/6 | 0.40% | "Avazal link copied" | Toast placement |
| 40 Message hover | 6/6 | 0.58% | Pill turns `selected` with an arrow; card with sender, "Nov 3 in #team", text and the hint | The card sits under the pill's left edge; the board places it 30px further left |
| 41 Several messages | 6/6 | 0.52% | "+2" opens a menu of each message | Items read "#team" only, without sender and date (Gaps) |
| 42 Not available | 6/6 | 0.48% | Toast with Open in Slack | Row 1's pill reads "Message" because the fixture points it at an unknown channel to trigger the toast |
| 43 Done item in pane | 6/6 | 2.07% | "Item 1 of 2 · Completed", faint title, filled check | The board pairs the Open list with a done item; the build shows the Completed view, which is where "1 of 2" comes from |
| 44 Empty item | 6/6 | 0.54% | Hints at rest, "No comments yet" | Pane width and composer, as 05 |
| 45 Rename in the pane | 6/6 | 1.09% | Title block on the `selected` fill | Pane width and composer |
| 46 Comments loading | 6/6 | 0.66% | Flat bars, no count | Pane width and composer |
| 47 Comments in Slack only | 6/6 | 0.63% | "Comments are in Slack", Open in Slack, no composer | Pane width |
| 48 Pane menu | 6/6 | 1.40% | Same menu without Open item | Menu anchors to the button's right edge; pane width |
| cell-values (dark and light) | 6/6 | visual | All fifteen cases render as drawn: Untitled, link-only with glyph, long id, mention, +2 people, Unknown person, Jan 4, 2027, overdue dot, +2 messages, long channel truncated, plain "Message", done row faint with no dot | The board adds a "Case" label column that isn't part of the product, so pixels aren't compared |
| light-open | 14/14 | 0.25% | As 01 | Avatars |
| light-item-open | 6/6 | 1.09% | As 05 | As 05 |
| light-rename | 6/6 | 0.25% | As 21 | Caret |
| light-assignee-picker | 6/6 | 0.38% | As 25 | Shared menu metrics |
| light-empty-list | 6/6 | 0.08% | As 07 | — |
| light-just-completed | 14/14 | 0.40% | As 34 | Toast placement |

## Not compared

- `full-app-dark`, `full-app-light`, `full-app-item-open-dark`: the sidebar and app frame on these are approximate (README), and the table inside them is the same as 01 and 05.
- `00-all-states` is the index.

## Colours

Board hex maps to tokens: `line` → `border`, `soft` → the new `soft` token (5% in both themes), `chip` → `chip`, `sel` → `selected` (8% in dark against the board's 7%), `hover` → `alpha-4` (4% in light against the board's 3%), `ring` → `line-strong`, `raised` → `menu`, `ghost` → `ink-ghost`. The two 1% differences stay under the pixel threshold.
