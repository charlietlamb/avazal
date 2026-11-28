# Home screens spec

Source: Paper file "Charlie 2", page "Avazal run", section 3 "Home screens", row 3 boards. Master shell `0 · App frame (master shell)`; Activity · all and · mentions (19); Threads (20); Drafts & sent · scheduled, · drafts, · sent (21); Channel files (22); Huddles (23); Later (24); Search and Search results · full width (25); Directory · people (26, 29), · channels (27), · user groups (28, with the Edit user group dialog). Values were read with `get_jsx` (dark only) and mapped to tokens with the hex table in `shell-nav-spec.md` plus the additions below. Build every screen from the primitives in **Composition**; do not hand-roll headers, rows, groups, toolbars, pills, fields, tables or empty states.

Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Decisions the boards carry:

- Brand is logo blue `#1200FF` (`brand`), never purple.
- Files is not in the sidebar. Files live only on each channel's Files tab (board 22). There is no all-files screen, route, ⌘K entry or home tab.
- Sidebar nav: New message, Notifications (was Activity), Drafts & sent, Later ("Only in Avazal"). Huddles is not in the sidebar; it opens from ⌘K and the desktop menu ("Huddles", `chat.huddles`) and the screen still checks `capabilities.huddles`.
- Notifications (was Activity; Paper "avazal premium", page "Notifications · sidebar nav · round 2", board A `1NXY-1`, chosen 28 November 2026): one prioritised list, no tabs. A filter menu in the head picks Unread (default), Direct messages or All conversations. The list + pane is section 19a.
- Every list row is one line, 36px (`h-9`), no dividers, `alpha-4` hover fill, actions only on hover in a reserved fixed-width slot so nothing moves (`List.Actions`). App buttons and resolved states ("Approved by Sarah Kim · 11:20 AM", "Done · Undo") are content, not hover actions: pass `always`.
- Times are 12-hour (`chatClock`, `activityTime`: "10:52 AM", "Thu").
- The list starts 8px under the tabs (`HomeBody` `pt-2`). No heading repeats the tab name. Day groups (Today, Yesterday, Monday) where the board shows them.
- Unread is a 6px `brand` dot (`List.Mark` → `Badge variant="dot"`) and, where a count shows, a `Badge variant="count"`. Never the `unread` token in these rows.

## Hex to token additions

| Paper | Token |
|---|---|
| `#FFFFFF14` header bottom inset 1px | `border-b border-border` |
| `#F5F5F5` 1.5px tab underline | `shadow-underline` |
| `#FFFFFF0B`, `#FFFFFF0A` row hover / highlighted row | `alpha-4` |
| `#FFFFFF0A` field fill, `#FFFFFF1A` field ring | `bg-alpha-4`, `ring-ring-line` |
| `#FFFFFF24` pill and button ring | `shadow-line` (`line-strong`) |
| `#FFFFFF0F` pill with a value, archived/guest tag | `chip` |
| `#FFFFFF17` search type pill | `tab-active` |
| `#FFFFFF1F` search hit fill | `search-hit` |
| `#047857` approve, `bg-action-danger` deny | `action-primary`, `action-danger` (`BlockButton`) |
| `#34D399` live huddle glyph and duration | `success` |
| `#FF6467` Disable group | `destructive` |
| avatar tiles (`#3F6F4E`, `#7A5A2E`, `#5B4A8C`, …) | `ChatAvatar` tone, never raw |

## Composition

Generic primitives live in `packages/ui` (shadcn style, no router); app primitives that need routing, chat icons or chat state live in `apps/web/src/components/chat/home/` and `apps/web/src/components/chat/`.

| Primitive | Path | API | Used by |
|---|---|---|---|
| `HomeScreen` | `apps/web/src/components/chat/home/home-screen.tsx` | `<section>` props; `flex min-h-0 min-w-0 flex-1 flex-col` | every home screen |
| `HeaderBar size="sm"`, `HeaderBar.Title` | `packages/ui/src/components/header-bar/header-bar.tsx` | header props; 32px, `pl-6 pr-3`, `border-b border-border`, `gap-0.5`; title 12 / 16 medium `ink` | every home header |
| `HeaderBar.Note` | `packages/ui/src/components/header-bar/header-bar-note.tsx` | children, className; 11 / 14 `ink-subtle`, `pl-1.5`, `flex-1 truncate` | Threads, Huddles |
| `HeaderActions` | `chat/header-actions.tsx` | `label` (aria-label of more), `bell = true`, `more?: ReactNode`, `button = iconButtonVariants({ size: "xs", variant: "faint" })` (the conversation bar passes `toolbar` `lg`); 20px bell link to Preferences · Notifications + `HeaderMoreButton` | Threads, Huddles, `HeaderBar` |
| `HeaderMoreButton` | `chat/header-more-button.tsx` | `label`; 20px `faint` `xs` icon button dots | Activity, Drafts, Later, `HeaderActions` |
| `IconButton` `faint` `xs` | `packages/ui/src/components/buttons/icon-button.tsx` (`iconButtonVariants`) | 20px `rounded-tile` ghost, 12px glyph `ink-faint`, `alpha-4` hover | header buttons everywhere |
| `HomeTabs` | `chat/home/home-tabs.tsx` | `label`, children (`HomeTab`s); `Tabs variant="underline" size="sm"` (`packages/ui/src/components/tabs/tabs.tsx`), `flex-1 self-stretch`, 18px gap; sits in `HomeHeader className="gap-2.5"` with trailing children (note, more) | Activity, Drafts & sent, Later, Directory |
| `HomeTab` | `chat/home/home-tab.tsx` | `active`, `to`, `count?`, children; `Tabs.Tab` on a `ChatLink`: 32px, 12 / 16 medium, active `ink` + `shadow-underline`, idle `ink-faint` hover `ink-muted`; `Tabs.Count` `ink-subtle` tabular, 0 hidden but the slot kept (`min-w-1.5`) | via `HomeTabs` |
| `HomeBody` | `chat/home/home-body.tsx` | `loading`, `isEmpty`, `empty: ReactNode`, `footer: ReactNode`, className; scroll container `px-1.5 pt-2 pb-4`, `scrollbar-gutter: stable`; loading wraps children in `SkeletonScope` (pass placeholder data, never a second tree); empty replaces children only when not loading; footer always renders | Activity, Drafts & sent, Later, Huddles, Directory |
| `List` | `packages/ui/src/components/list/list.tsx` (parts in `list/`) | root `ul`, `density: "row" \| "compact" \| "comfortable" \| "divided"`; full part table and cursor model in `DESIGN.md` (List) | every home list |
| `List.Group` | `list/list-group.tsx` | `label`, children, className; `li` with a 28px (`h-7`) label `items-end pb-1.5 px-3`, 12 / 16 medium `ink-subtle`, over a nested `ul`; later groups add 8px (`not-first:pt-2`) so their label row is 36px | Activity, Threads and Sent days, Huddles Live now / Recent, Pins |
| `List.Row` | `list/list-row.tsx` | li props, `selected`, `value` (cursor id), `render`; `row` density: 36px, `px-3`, 10px gap, `rounded-md`, `group/row relative`, hover / row-link focus / cursor `alpha-4` | every one-line row |
| `List.Mark` | `list/list-mark.tsx` | children; 6px slot that keeps its width (`<Badge variant="dot" />` when unread) | Activity, Threads |
| `List.Lane` | `list/list-lane.tsx` | span props, `align: "start" \| "end"`; fixed-width lane (`className="w-30"`), `shrink-0 min-w-0`, 6px gap | names, places, times, counts |
| `List.Text` | `list/list-text.tsx` | span props; `flex-1 truncate`, 13 / 18 `ink-muted` | previews, message text |
| `List.Meta` | `list/list-meta.tsx` | span props; 12 / 16 `ink-subtle` tabular, right-aligned, truncates | times, sizes, member counts |
| `List.Actions` | `list/list-actions.tsx` | span props, `reveal: "hover" \| "always"`; reserved slot (`className="w-37.5"`), `relative z-10`, right-aligned, 6px gap; `hover` keeps it at `opacity-0` (still focusable) until row hover, row-link focus, focus within, `selected`, cursor or a coarse pointer | every hover action; `always` for app buttons and Join |
| `List.RowLink` | `list/list-row-link.tsx` | a props + `render` (`<ChatLink to={view} />` or a `<button />`); stretched (`absolute inset-0`, `data-row-link`) so buttons in the row stay valid; focus draws a 1px `tab-edge` inset ring | any row that opens something |
| `DataTable<Row>` | `packages/ui/src/components/tables/data-table.tsx` | `columns: { id, header, cell(row), className? (width; omit = flex-1), align? }[]`, `rows`, `rowKey`, `label`, `rowOverlay?(row)` (a `List.RowLink`), `actions?(row)` + `actionsClassName = "w-16"` (hover-only via `List.Actions`), `isSelected?(row)`; semantic `<table>` laid out with flex: header 32px `px-3` 16px gap 12 / 16 medium `ink-subtle`; rows are `List.Row render={<tr />}` with 16px gap | Channel files; any tabular home list |
| `Toolbar`, `ToolbarSpacer` | `packages/ui/src/components/toolbar.tsx` | div props; `px-6 pt-3.5 pb-2.5`, 6px gap, `role="toolbar"`, scrolls sideways when narrow | Directory (3 tabs), Search filter bar; Channel files in phase B |
| `SearchField` | `packages/ui/src/components/search-field/search-field.tsx` | `variant: "inline" \| "header"` on the root label; `SearchField.Icon` (`render` the search glyph), `SearchField.Input` (input props, `onValue`, `placeholder`), trailing children. Inline: 30px, 280px (`w-70`), `rounded-control`, `alpha-4` fill, 1px inset `ring-line`, 13px glyph `icon`, 13 / 16 text, `ink-subtle` placeholder, `pr-1.5` when it ends in a `<Kbd>`. Header: 48px full width, `border-b border-border`, `px-6`, 10px gap, 15px glyph, 15 / 20 (`text-title`) | Directory, Search header; Channel files (a trailing `<Kbd>/</Kbd>`) |
| `Pill`, `pillClass` | `packages/ui/src/components/pill/pill.tsx`, `lib/pill.ts` | `variant`: `action` (28px, `rounded-control`, `px-2.5`, 12 / 16 medium `ink`, `shadow-line`, `alpha-4` hover and while open), `filter` (`pr-2` before a caret), `toggle` (`aria-pressed`); `on` = `chip` fill for a pill holding a value | every pill and toolbar button |
| `FilterMenu` | `chat/home/filter-menu.tsx` | `label`, `options: FilterOption[]`, `value`, `onChange`, `trigger` class, children; `DropdownMenu` 224px with a check in a 14px slot | `FilterPill`, `SortMenu`, status dialog |
| `FilterPill` | `chat/home/filter-pill.tsx` | `label`, `options`, `value`, `onChange`, `on?`; `pillClass({ variant: "filter" })` + 10px caret `icon` | Directory filters; Channel files Type / Shared by in phase B |
| `TogglePill` | `chat/home/toggle-pill.tsx` | `label`, `on`, `onChange`; `Pill variant="toggle"` + 11px check when on | Include archived, Exclude deactivated, Threads only |
| `SortMenu` | `chat/home/sort-menu.tsx` | `label = "Sort"` (ReactNode), `options`, `value`, `onChange`; label 12 / 16 `ink-muted`, value medium `ink` + caret | Directory, Search ("12 results · Sorted by") |
| `FilterOption`, `byText`, `includesText` | `apps/web/src/chat/directory/filter-option.ts` | option type and text helpers | filters, pickers |
| `EmptyState variant="list"` | `packages/ui/src/components/feedback/empty-state.tsx` | `EmptyState.Icon?`, `.Content`, `.Title`, `.Description`; the pane block (15 / 20 medium `ink` title, 13 / 18 `ink-faint` body) centred with `pt-16 pb-10`, optional 18px `ink-faint` glyph above | Activity, Drafts, Scheduled, Sent, Later, Directory, channel Files (Pins moved to the surface variant, section 4) |
| `List.Footnote`, `List.FootnoteText` | `packages/ui/src/components/list/list-footnote.tsx`, `list-footnote-text.tsx` | children (the info glyph, the text, the trailing slot), className; 44px (`h-11 pt-2`), `px-3`, 8px gap, 16px info glyph `ink-subtle`, 12 / 16 `ink-faint`, trailing slot (12 / 16 medium `ink-muted` "Open in Slack ↗" via `LinkOutLabel`, or 11 / 14 `ink-subtle` "Only in Avazal") | Drafts, Scheduled, Later, Huddles |
| `Badge variant="count"`, `Badge variant="dot"` | `packages/ui/src/components/badge/badge.tsx` | unchanged looks | Threads new replies, `List.Mark` |
| `ChatAvatar size="xs"` | `chat/chat-avatar.tsx` | 16px tile | row leading avatars |
| `Kbd` | `packages/ui/src/components/kbd.tsx` | unchanged | search field `/`, dialog ⌘↵ |
| `BlockButton size="sm"` | `chat/block-button.tsx` | unchanged | Activity app actions |

Skeletons: every screen renders its loaded tree inside `HomeBody loading` with placeholder data of realistic length (`saved-placeholders.ts`, `surface-placeholders.ts`, `directory-placeholders.ts`). Because rows are fixed 36px `List.Row`s and every lane has a fixed width, the skeleton matches the loaded geometry by construction.

The channel List tab (`tabs/list-table.tsx`, Slack Lists content with editable cells) is `DataTable variant="sheet"` on the same `List.Row`. Not consolidated (different surfaces, not home lists): `blocks/table-block.tsx` (Block Kit tables), `surfaces/surface-note.tsx` (32px note inside canvas and list tabs), `HeaderBar` (conversation headers keep the 20px left inset and source mark).

## Master shell (0)

Owner: `chat/chat-sidebar-nav.tsx`, `chat/chat-commands.ts`, `chat/chat-menu-items.tsx`, `chat/chat-home-tab.tsx`, `chat/chat-view.ts`.

| Element | Value |
|---|---|
| Nav | New message (`C` keycap), Notifications (count 3), Drafts & sent (count 2), Later ("Only in Avazal"). All `SIDEBAR_ITEM` rows, unchanged from section 2. |
| Tab bar | home tab 86px with the screen's glyph and name (Activity, Threads, Drafts & sent, Later, Huddles, Directory → Activity, Search → query). Unchanged. |
| Main | 1132×844 panel; each board below is its content slot (1130 wide). |

## 19 · Notifications (was Activity)

Notifications is one prioritised list (19a) + pane; the head's filter menu only changes which conversations are listed. The old per-message feed (day groups, Done / Undo, app action rows) is retired and its boards are history.

## 19a · Activity (E1.1)

Source: Paper "Charlie 2", page "Avazal activity", board `87ET-1` ("E1.1 · Activity · read on scroll · tabs filter"), revising `868N-1`. Owner: `chat/activity/activity-groups.ts`, `components/chat/activity/activity-screen.tsx`, `components/chat/activity/list/*`. Reuses `SidebarItem`, `SidebarRowLeading`, `HeaderBar size="pane"`, `Kbd`, and `ConversationStream` (the stream + composer shared with `ConversationScreen`).

| Element | Value |
|---|---|
| Route | `?tab` holds the filter: omitted = Unread, `dms`, `all`. Old `mentions` / `threads` links fall back to Unread, where both now live as groups. `?open=<conversationId>` (plus `&thread=<root>` for a thread) picks the open row, else the first shown row. |
| Filter | `ActivityFilterMenu`: a `toolbar` funnel icon button in the head opening the shared `DropdownMenu` with `ChoiceItem`s Unread, Direct messages, All conversations (checked = current); the icon reads `ink` when the filter isn't Unread. Unread: unread or mentioned rows (muted unread listed, not counted) plus followed threads with new replies. Direct messages: DMs and group DMs with people, no threads. All: every listed conversation plus threads. |
| Head trailing | Mark all read: `MarkReadButton` (28px `toolbar` icon button, double check), tooltip "Mark all read" + `⇧E` `Kbd`; its right edge lines up with the pane's open icon. (Paper page "Activity · mark read iterations", board "A · Icon buttons + tooltip".) |
| List | 340px (`w-85`) left column, `pt-2.5 pr-2 pb-4 pl-4`, right `border`: row icons and carets sit 24px in, on the tab bar's left edge. Groups in priority order: Mentions, Direct messages, Threads (followed threads with new replies), Channels, External connections, Apps (DMs with bots/apps), Recently read (only when caught up), Muted (folded by default, skipped by `J` / `K` until opened; `⇧E` still reads it). Rows newest first. A row leaves the list as soon as it is read (by scrolling, `E` or `⇧E`), except on All, fading and collapsing its height over 200ms ease-out (`Leaving`, opacity only under reduced motion) so the rows below slide up; thread rows and emptied day groups leave the same way; the pane stays on it (the auto-picked row is pinned as `?open`) and `J` goes to the next unread. |
| Group header | `SidebarSection` heading (shared with Agents, see 19b): 28px, label 12 / 16 medium `ink-muted`, plain count `ink-faint` tabular, then a 10px caret (right when folded, down when open). Click folds. |
| Row | 28px `SidebarItem.Button` (sidebar row geometry): leading icon/avatar, name (`font-semibold ink` when unread), count slot (mentions, else unread). Muted rows `opacity-60`. |
| Pane header | `HeaderBar size="pane"`: glyph, name (`text-title`), note "{Org} · N new" / "Caught up" `ink-faint`, Mark read: `MarkReadButton` (check icon) with tooltip "Mark read" + `E` `Kbd`, open-in-full toolbar icon button → conversation view. |
| Pane body | `ConversationStream` with auto-read on: scrolling to the newest message marks the conversation read (sidebar and counts update) without leaving Activity. |
| Thread row | 28px `SidebarItem.Button`: latest replier's avatar, the thread's root text, the place (`#channel` or DM name) 11px `ink-faint` capped at 80px, new-reply `Badge variant="tally"`. Opening one shows its conversation in the pane and docks the thread in the shared thread pane beside it (`?open=<conversation>&thread=<root>`). `E` on a thread reads only that thread. |
| Recently read | When nothing but Muted is unread (Unread filter), the last five read conversations (not muted, not apps) are listed above Muted to jump back to; the sidebar shows no empty state then. |
| Keys | `J` / `K` next / previous shown row (conversations and threads alike, open groups only); `E` mark open read and move on; `⇧E` mark all read. |
| Empty | surface `EmptyState` "You're all caught up" + per-filter copy, centred in the pane (19b). |
| Data | `GET /v1/chat/sidebar` rows (unread, mentions, muted) for the list; `GET /v1/chat/threads` for the Threads group; `GET …/messages` for the pane; read via the existing `markRead` mutation. |

## 19b · Notifications sidebar (shared components)

Notifications reuses the components Search and Agents shipped; it has no page-local header, group, skeleton or empty markup, and no tabs. Behaviour and data are unchanged from 19a.

| Element | Shared component |
|---|---|
| Header | `SidebarHead` (`components/shell/sidebar-head.tsx`): 44px titlebar, 13px semibold title, trailing icon buttons. Also the chat and Agents sidebars. |
| Head | "Notifications", then Mark all read (`⇧E`), the filter menu and the sidebar toggle as icon buttons. No tab strip: the list starts under the head. |
| Groups | `SidebarSection` (`packages/ui/src/components/sidebar-section/`): heading with plain count, 28px `SidebarItem` rows, `onToggle` folds (Muted folded by default), `SidebarSection.More` for "Show N more". The Threads group uses it too. Agents' run groups (Needs you, Running, Idle, Failed) are the same component. |
| Loading | `SidebarSection.Skeleton` over placeholder rows (`chat/activity/activity-placeholders.ts`) rendered through the real list, so rows and headings match the loaded geometry; role `status` "Loading notifications". |
| Muted | The last group, folded by default, set off by a `border-subtle` rule and 12px above; rows at 60% opacity. When Muted is all that is left, Recently read sits above it; with nothing read yet either, the sidebar says the filter is clear ("Nothing unread") and keeps the folded Muted group under the rule, never a lone Muted row. |
| Empty | Sidebar: `EmptyState variant="sidebar"`, title only ("Nothing unread", "No direct messages", "No conversations yet"). Pane: `EmptyState variant="art"`, centred in the panel: `BellArt` (`components/shell/empty-art.tsx`, "B · Bell at rest": a quiet isometric bell on a haloed base with one ticked accent badge, 132×96, `art-*` tokens so it follows light and dark), 14px down to "You're all caught up" 13 / 20 medium `ink-body`, 6px down to the filter's description 12 / 16 `ink-faint`. The `art` variant is the shared illustrated pane state; Agents and Search use it with their own art. Copy per filter in `chat/activity/activity-empty.ts`. |
| Selected | The pane shows the open conversation (19a pane header + stream); the first unmuted row opens by default, so the empty pane only shows when nothing but Muted is left. |
| Tests | `apps/web/e2e/design-specs/notifications.spec.ts` (no tabs, groups in priority order in a 252px sidebar; the filter menu switches Unread / Direct messages / All; 28px rows, Muted folds; caught up shows Recently read above Muted and the pane state centred; selected row opens the pane; a thread docks beside its conversation; skeleton = loaded rows), light and dark. Dev fixture `/dev/chat?state=muted` is the caught-up case. |

Paper "avazal premium", page "Notifications · premium · round 1": N1 (dark, caught up, Muted open), N3 (light, caught up), N2 (light, items, one open) and N4 (dark, items); N5 / N6 hold the six empty-state art directions, B chosen. References: Linear Inbox (labelled filters over a quiet grouped list, centred empty detail pane), Codex and Claude (one quiet glyph + one line + one description, vertically centred), Cursor (dimmed secondary group under a hairline).

## 20 · Threads (superseded)

Since 28 November 2026 followed threads with new replies are the Threads group of the Notifications list (19a, thread row); the standalone list, its day groups and the Threads tab are retired. History: from 17 November 2026 this list was the Threads tab of Activity (`?tab=threads`); Paper page "Activity · Threads tab" boards "3 · Activity · Threads tab · loading" and "· loading more". The header is Activity's; the body below is unchanged. Loading shows a full screen of skeleton rows in `SkeletonScope`; the list loads 30 more threads as it nears the end (`ListEnd`).

Owner: `chat/threads/threads-list.tsx`, `chat/thread-*` helpers. Primitives: `List.Group`, `List.Row`, `List.RowLink`, `List.Mark`, `List.Lane`, `List.Text`, `List.Meta`, `Badge variant="count"`, list `EmptyState`.

| Element | Value |
|---|---|
| Header | Activity's header; the Threads tab count is threads with new replies. |
| Body | flat rows (no cards) in day groups: Today, Yesterday, Monday. |
| Row | `List.Row`, `List.RowLink` to the thread. `List.Mark` (unread = new replies); 16px avatar of the latest replier; name `List.Lane w-30` 13 / 18, unread semibold `ink`, else medium `ink-secondary`; place `List.Lane w-32.5` 12px glyph `ink-subtle` + 12 / 16 medium `ink-faint`; preview lane `flex-1` with a 14px comment glyph `ink-subtle` (8px gap) then `List.Text` 13 / 18, `ink-menu` unread else `ink-muted`; replies `List.Lane w-30 align="end"` 8px gap: `Badge variant="count"` (new replies, unread only, 16px) + "4 replies" 12 / 16 `ink-subtle`; time `List.Meta w-16` ("10:31 AM", "Mon"). |
| Hover | highlighted row `alpha-4`; hover actions (if any, e.g. Unfollow) go in a reserved `List.Actions` slot before the time. |
| Empty / end | list `EmptyState` "No threads yet"; drop the current "You've seen every thread you follow" card stack. "Following and unfollowing · Only in Avazal" moves to a `List.Footnote`. |

## 21 · Drafts & sent

Owner: `chat/drafts/drafts-sent-screen.tsx`, `drafts-list.tsx`, `scheduled-list.tsx`, `sent-list.tsx`, `saved-row.tsx` (rebuild on `List.Row`), `conversation-lane.tsx`, `chat/use-saved-lists.ts`, `chat/saved-time.ts`. Primitives: `HomeScreen`, `HeaderBar` + `HomeTabs` + `HeaderMoreButton`, `HomeBody`, `List.Group` (Sent only), `List.Row`, `List.RowLink`, `List.Lane`, `List.Text`, `List.Actions`, `List.Meta`, list `EmptyState`, `List.Footnote`.

| Element | Value |
|---|---|
| Header | tabs Drafts (count), Scheduled (count, only with `capabilities.scheduleSend`), Sent; dots `HeaderMoreButton label="Drafts and sent options"`. |
| Body | `HomeBody`; the row's own `px-3` sits inside `px-1.5`; keep `HomeBody` defaults. No list heading on Drafts or Scheduled. Sent groups by day (`List.Group`: Today, Yesterday). |
| Row | 36px `List.Row`, 12px gap (`gap-3`). Conversation lane `List.Lane w-40` 8px gap: 16px slot with a 14px `#` glyph `ink-faint` for channels, or a 16px avatar for DMs; name 13 / 18 medium `ink-menu`, truncates. Text `List.Text` 13 / 18 `ink-muted`, one line. Time lane `List.Lane w-35`: Scheduled shows a 12px clock `ink-faint` + "Today 5:00 PM" 12 / 16 `ink-muted`; Drafts "12 min ago" / "Yesterday" and Sent "10:58 AM" in 12 / 16 `ink-subtle`. Actions `List.Actions w-37.5`. |
| Actions | Scheduled: "Edit", "Send now" (24px `h-6`, `px-2`, 6px radius, `tab` fill + 1px `border` ring, 12 / 16 medium `ink-menu`) and a 24px trash icon button (`icon`). Drafts: "Open" + trash. Sent: "Open" + 24px dots (`ink-secondary`). Hover only; the row itself is a `List.RowLink` (Sent opens the message, Drafts opens the conversation with the draft). |
| Footnotes | `List.Footnote`. Scheduled: "Messages scheduled outside Avazal keep their schedule but don't show up here." + "Open in Slack ↗". Drafts: "Drafts are saved to your Avazal account. Drafts started outside Avazal don't appear here." + "Only in Avazal" (11 / 14 `ink-subtle`, like every other "Only in Avazal"). |
| Empty | list `EmptyState` (existing copy). |

## 22 · Channel files

Owner: `chat/tabs/files-panel.tsx`, `chat/files/*` (`files-browser.tsx`, `file-entries.tsx`, `file-row.tsx` → a `DataTable`, `file-preview-pane.tsx`, `use-file-labels.ts`, `files-empty.tsx`), `chat/file-kinds.ts`, `chat/surfaces-ui.ts`, `chat/surfaces-queries.ts`. The channel header and its Messages / Files / Pins tabs (`tabs/conversation-tabs-bar.tsx`, `headers/channel-header.tsx`) are section 4 and stay as they are. Primitives: `Toolbar`, `SearchField`, `FilterPill`, `ToolbarSpacer`, `ToolbarCount`, `DataTable`, `List.RowLink` or a button overlay, list `EmptyState` (`FilesEmpty`).

| Element | Value |
|---|---|
| Toolbar | `Toolbar className="pt-3 pb-2 gap-2"`: `SearchField` 28px tall (`h-7`), 280px, placeholder "Search files" 12 / 16, a trailing `<Kbd>/</Kbd>` (focuses on `/`); `FilterPill` "Type" (all, canvases, lists, images, PDFs, documents, spreadsheets, snippets, other from `FILTER_COPY`); `FilterPill` "Shared by" (channel members); `ToolbarSpacer`; `ToolbarCount` "24 files". Pills use the shared `PILL` look (transparent, `shadow-line`, `ink`). |
| Table | `DataTable label="Files"` inside `px-3 pb-1.5`. Columns: Name (`flex-1`): 14px kind glyph tinted by kind (`file-kind.tsx`: `file-pdf-foreground`, `file-csv-foreground`, `file-image-foreground`, else `icon`) + 13 / 18 medium `ink-menu` name, truncates; Shared by (`w-50`): 16px avatar + 13 / 18 `ink-muted` name; Size (`w-20`, end) 12 / 16 `ink-subtle`; Shared (`w-22.5`, end) 12 / 16 `ink-subtle` ("Today", "Yesterday", "Mon", "21 Oct"). Actions `w-16`: 24px download and 24px dots (14px glyphs `ink-secondary`), hover only. |
| Row | 36px, 16px gap, `alpha-4` hover; clicking selects and opens `FilePreviewPane` (selected row `isSelected` → `alpha-4`). |
| Empty | `FilesEmpty` (list `EmptyState` + file glyph, copy from `emptyFilesCopy`). |
| Removed | the workspace Files screen, its filter bar (chips, More, sort, list/grid toggle) and `filesQuery`. Huddle notes now open the conversation's Files tab with the notes file selected. |

## 23 · Huddles

Owner: `chat/huddles/huddles-screen.tsx`, `live-huddle-card.tsx` (→ a live `List.Row`), `recent-huddle-row.tsx`, `huddle-place.tsx`, `chat/huddle-text.ts`. Primitives: `HomeScreen`, `HeaderBar` + `HeaderBar.Title` + `HeaderBar.Note` + `HeaderActions` (done), `HomeBody` (done), `List.Group` (done), `List.Row`, `List.Lane`, `List.Text`, `List.Actions`, `List.Meta`, `List.Footnote` (done).

| Element | Value |
|---|---|
| Header | "Huddles", note "Live and recent huddles in your channels and DMs", bell, dots. |
| Groups | "Live now" (only when live), "Recent". |
| Live row | 36px `List.Row`, 12px gap. Place `List.Lane w-45` 8px gap: 16px slot with a 14px headphones glyph in `success`, name 13 / 18 medium `ink`. Participants lane `flex-1` 8px gap: up to three 16px avatars 2px apart, then "Maya, Daniel and Priya · 4 messages in thread" 13 / 18 `ink-muted`. Duration `List.Lane w-22.5` "14 min" 12 / 16 medium `success`. Actions `List.Actions always w-74`: "Open thread" (24px `tab` fill + `border` ring, 12 / 16 medium `ink-menu`) and "Join ↗" (24px, `px-2`, 6px radius, `brand` fill, 12 / 16 medium `primary-foreground`). Replaces the card. |
| Recent row | same lanes: 14px channel glyph `ink-faint` + name `ink-menu`; participants line ("Daniel Ortiz, Priya Raman, Tom Becker and you"); duration 12 / 16 `ink-subtle`; notes `List.Lane w-30` 6px gap: 12px file glyph `ink-muted` + "Huddle notes" 12 / 16 medium `ink-body` (link, `relative z-10`), or "No notes" 12 / 16 `ink-subtle`; day `List.Meta w-41` ("Today 11:00 AM", "Yesterday", "Tue"). |
| Footnote | "Huddle notes open read-only. Starting a huddle happens in the desktop app." + "Open in Slack ↗". |
| Off | surface `EmptyState` + `SurfaceLinkOut` when `capabilities.huddles` is false or the query fails (section 4 primitive, replaced `SurfaceOff`). |

## 24 · Later

Owner: `chat/later/later-screen.tsx`, `later-row.tsx`, `later-more-menu.tsx`, `reminder-menu.tsx`, `chat/use-later.ts`. Primitives: `HomeScreen`, `HeaderBar` + `HomeTabs` (done), `HomeBody` with `footer` (done), `List.Row`-style two-line row (see below), `List.Actions`, list `EmptyState`, `List.Footnote` (done).

| Element | Value |
|---|---|
| Header | tabs In progress (count), Archived, Completed (count); trailing "Only in Avazal" 11 / 14 `ink-subtle`, then dots. |
| Row | Later is the one two-line list (a message, not a one-line row): `py-2.5 px-3`, 8px radius, 10px gap. 20px avatar (`rounded-item`); body `flex-1` 2px gap: line 1 20px tall, 6px gap: name 13 / 20 medium `ink`, 11px place glyph `ink-subtle` + place 12 / 16 `ink-faint` ("Direct message" without glyph), "· Yesterday 4:40 PM" 12 / 16 `ink-subtle`; line 2 13 / 20 `ink-body`. Reminder chip 22px (`h-5.5`), `px-2`, 5px radius, `chip` fill, 6px gap: 12px clock `ink-secondary` + "Today 4:00 PM" 12 / 16 medium `ink` ("Overdue · Wed 9:00 AM"); no reminder: "Remind me" 12 / 16 `ink-faint`, no fill. Actions `List.Actions w-14` 4px gap: 24px check (complete) and 24px dots, 14px glyphs `icon`; hover only. Hover fill `alpha-4`. |
| Footnote | "Saved items and reminders live in Avazal. Things you saved or set reminders on elsewhere won't show up here." (no trailing). |
| Empty | list `EmptyState` per state (existing copy). |

## 25 · Search

Owner: `components/chat/search/*` (`search-screen.tsx`, `search-header.tsx`, `search-start.tsx`, `filters/search-filter-menus.tsx`, `filters/filter-chip.tsx`, `filters/{choice,picker,in,from}-filter.tsx`, `results/search-results.tsx`, `results/search-result-rows.tsx`, `results/search-{message,file,person,channel}-row.tsx`), `chat/search/*` (`search-filters.ts`, `search-dates.ts`, `search-operators.ts`, `recent-searches.ts`).

Source: Paper "avazal premium", page "Search · premium · round 1" (`p-B-2`), boards S1 Start `HF7-2`, S2 Results `HNW-2`, S3 No results `HWL-2`, S4 Everything · edge cases `KAK-4`, chosen 21 November 2026. It replaces Paper "Charlie 2" board `8O0H-1` (tabs, sort menu, day groups, operator cheat sheet).

| Element | Value |
|---|---|
| Header | `HeaderBar size="pane"` with the shared underline: glyph, query input `text-title` (placeholder "Search"), then the filters. Esc closes. Enter lifts typed `from:`, `in:`, `on:`, `during:`, `before:` and `after:` into the filter chips and records a recent search; operators that name nobody stay in the text. ↑ / ↓ in the input move a cursor through result rows (and recent searches), Enter on the cursor opens that row; typing clears the cursor. |
| Filters | Trailing in the header, text menus 12 / 16 medium `ink-faint` with a 10px chevron, 14px apart: "From anyone", "Anywhere", "Any time". With a value the trigger reads `ink` ("From Priya Raman", "In design", "1 Mar – 31 Mar", "Since 2 Jan 2020") plus a clear ×. Filters live in the URL (`from`, `in`, `date` as a preset or `YYYY-MM-DD..YYYY-MM-DD`) so they survive reloads and Back. Has and Threads only are typed (`has:link`, `is:thread`), not chips. No tabs and no sort menu: results are Best match; `type` and `sort` are still read from the URL. |
| Ranking | Best match: BM25-style term score (saturating frequency, length-normalised), recency decay over 30 days, plus work-graph signals from the viewer's last 90 days: messages they sent in the conversation, DM affinity with the author, own DMs, pins, reactions and replies (`packages/chat/src/domain/search/search-rank.ts`). Newest: time only. |
| Count | `LIST_HEADING` above the list: "N results", every kind listed (channels + people + files + messages). |
| Results | One full-width list, one line per result, in order: channels, people, files, messages. 36px `List.Row`, same lanes for every kind: 16px glyph or avatar, name lane 120px, place lane 130px, text `flex-1` truncated, trailing lanes. Messages: avatar, author (`APP` badge for apps), place (`# channel`, Direct message, ↳ thread), message with `search-hit` marks, "2 replies", time. Files: kind icon, shared by, place, name, date. People: avatar, name, title, local time. Channels: icon, name, kind (· Archived), purpose. |
| More | Pages are 20 messages; `GET /v1/chat/search` takes `limit` (1–200) and returns `more`. Infinite scroll: a `ListEnd` sentinel 400px before the end of the list grows the limit by 20 while `more` is set; results stay on screen while the next page loads. |
| Start | Before a search: "Recent" (last six, local, newest first, each with a forget ×) as one-line `List.Group` rows with a clock glyph; typed operators read `ink-subtle`. With no history the list `EmptyState` "Search your workspace". |
| Results open | A message row opens the conversation anchored at that message (`message=`), or its thread for a reply. |
| States | no results: list `EmptyState` "No results", "Nothing matched “query”.", with one action that widens the search: "Search any time" when a date is set, else "Clear filters" when From or In is set. Failed: `Notice`. Loading renders the loaded layout under `SkeletonScope`: the "4 results" heading and four one-line message rows (avatar, name, `# channel` place, text, time) with the same lanes, so nothing moves when results arrive (`52-search.spec.ts` compares the boxes). |

## 26–29 · Directory

Owner: `chat/directory/*` (`directory-screen.tsx`, `directory-tabs.tsx`, `people-tab.tsx`, `person-card.tsx`, `channels-tab.tsx`, `channel-row.tsx`, `groups-tab.tsx`, `group-row.tsx`, `create-channel-button.tsx`, `*-filters.ts`, `use-directory-data.ts`, `use-join-channel.ts`, `directory-placeholders.ts`), the user group dialog (new, `directory/edit-group-dialog.tsx`), `chat/profile/*` for 29 (profile opened from a card). Primitives: `HeaderBar` + `HomeTabs` (done), `Toolbar` + `SearchField` + `FilterPill` + `TogglePill` + `SortMenu` + `Pill` (done), `HomeBody` + list `EmptyState` (done), `List.Row`, `List.Lane`, `List.Text`, `List.Actions`, `List.Meta`.

| Element | Value |
|---|---|
| Header | tabs People 42, Channels 18, User groups 4, External 3, then "Invitations" 12 / 16 medium `ink-faint` + 9px out-arrow `ink-subtle` (4px gap) linking to the provider's invite page (`LinkOutLabel`-style external link; beside `HomeTabs` in `HeaderBar`). No dots. |
| Toolbar | `Toolbar` (`pb-1.5` on People, default `pb-2.5` elsewhere). People: `SearchField` "Search for people", Title, Timezone, "Account type: Any" (`on` when set), User group, spacer, Sort "A to Z". Channels: "Search for channels", All channels, Any channel type, Shared, Include archived (`TogglePill`), spacer, Sort "Most members", 8px, "Create channel" (`PILL` button). User groups: 340px (`w-85`) "Search by team name, project or department", Exclude deactivated (`TogglePill`, on by default), spacer, Sort "A to Z", 8px, "Create user group" (`PILL`). |
| People (26) | grid `px-6 py-3.5`, 16px column gap, 20px row gap, cards 203px (`w-50.75`): square photo or initials tile (8px radius, 1px `avatar-edge` outline, initial 44 / 48 medium), 8px gap, name 13 / 20 medium `ink` + "That's you" 13 / 20 `ink-subtle`, or a tag (16px, `px-1.25`, 4px radius, 11 / 16 `ink-muted`: "Guest" on `chip`, org name with a `shadow-line` ring), title 12 / 16 `ink-muted`. Existing `person-card.tsx`. |
| Profile (29) | card click opens `ProfilePane` (existing). |
| Channels (27) | rows 36px (`h-9`), `px-3`, 12px gap, no dividers, on `List.Row`. 16px slot with a 14px glyph `icon` (archive glyph `ink-faint`); text lane `flex-1` 12px gap: name `List.Lane w-50` 13 / 20 medium `ink` (archived `ink-muted` + "Archived" tag on `chip`), hover adds "View channel" 12 / 16 `ink-muted` beside the name; description `List.Text` 12 / 16 `ink-faint` "Joined · 42 members · purpose". Action `List.Actions always w-21`: "Join" (24px `Pill variant="action"` look, `px-3`), "✓ Joined" 12 / 20 medium `ink-muted` with an 11px check, archived "View". |
| User groups (28) | rows 56px (two lines, the one exception besides Later and Search), `px-3`, 12px gap, 1px `border-subtle` bottom rule except the hovered row, which is filled without its rule. Name 13 / 20 medium `ink` + handle 13 / 20 `ink-faint`; description 12 / 16 `ink-faint` ("Refunds, discounts and limit overrides · Default channel #billing-approvals"); member count `List.Meta w-30` 12 / 20 `ink-muted`. Click opens the group in Slack. The Edit user group dialog on the board is parked: the API only reads user groups. |
| Edit user group (28) | dialog 480px (`w-120`), `p-5`, 12px radius (`rounded-panel`), `DIALOG_SURFACE`, 16px gap, `SCRIM_BACKDROP`. Title "Edit user group" 15 / 20 semibold `ink`, description "Mentioning @design-team notifies everyone in it." 13 / 20 `ink-muted`, close × `ink-faint`. Fields 12px apart, label 12 / 16 medium `ink-secondary` 6px above a 32px input (`rounded-control`, `alpha-4`, 1px inset `ring-line`, 13 / 20): Name (flex) + Handle (170px, `@` prefix `ink-subtle`); Description; Default channels (min 32px, `px-1.5`, 6px gap, channel chips 22px `px-1.5` 5px radius `chip` 12 / 20 `ink` "# design ×", then "Add a channel" `ink-subtle`). Members: "Members · 4" 12 / 16 medium `ink-secondary` + "Add people" 12 / 16 medium `ink-muted`; ringed list `p-1` 8px radius, rows 32px `px-2` 8px gap: 20px avatar, name 13 / 20 `ink`, "Remove" 12 / 20 `ink-faint`. Footer `pt-1` 8px gap: "Disable group" 12 / 20 medium `destructive`, "Cancel" (30px `line` button), "Save changes" (30px `brand`, `<Kbd variant="brand">⌘↵</Kbd>`). TanStack Form. Parked: there is no write route for user groups (only `GET …/usergroups`), so this dialog is not built; the board marks it. |
| Empty | list `EmptyState` (existing copy). |

## Data

Routes are in `packages/schema/src/chat/api/chat.ts`, `chat-surfaces-api.ts`, `chat-search-api.ts` and `chat-channels-api.ts`.

| Board | Reads | Writes |
|---|---|---|
| 19 Activity | `GET /v1/chat/sidebar`, `GET /v1/chat/threads`, `GET …/messages` (section 19a). | `markRead`. |
| 20 Threads | `GET /v1/chat/threads` → `ThreadsPage { threads[] (root, replies, members, newReplies), conversations[] }`. | Read `POST /v1/realtime/read`. |
| 21 Drafts & sent | Drafts `GET /v1/chat/drafts`; Scheduled `GET /v1/chat/workspaces/:ws/scheduled`; Sent `GET /v1/chat/workspaces/:ws/sent`. | Draft `PUT` / `DEL /v1/chat/drafts`; cancel scheduled `DEL …/conversations/:id/scheduled/:scheduledId`; send now sends then cancels. |
| 22 Channel files | `GET /v1/chat/conversations/:id/files` → `FilesPage { files[] (FileEntry), members[] }`. | Download via `GET …/files/:fileId?download=1`. |
| 23 Huddles | `GET /v1/chat/workspaces/:ws/huddles`. | Join is a Slack link-out. |
| 24 Later | `GET /v1/chat/later`. | Save, remind, complete, archive `PUT /v1/chat/later`; remove `DEL /v1/chat/later`. |
| 25 Search | `GET /v1/chat/search` (query, filters). | None. |
| 26–29 Directory | People and external `GET /v1/chat/workspaces/:ws/members`; channels `GET …/workspaces/:ws/conversations`; groups `GET …/workspaces/:ws/usergroups`. | Join `POST /v1/chat/conversations/:id/join`; create channel `POST …/workspaces/:ws/conversations`. |

Gaps: editing user groups (no write route; the dialog on board 28 is parked), joining a huddle from Avazal (link-out).

## Phase B split

Shared primitives (everything in **Composition**, `packages/ui/src/components/{list,data-table,toolbar}.tsx`, `packages/ui/src/lib/pill.ts`, `apps/web/src/components/chat/home/*`, `home-tab.tsx`, `home-tabs.tsx`, `header-*.tsx`) are frozen for phase B. A change to one goes through the coordinator so the three agents do not edit the same file.

| Agent | Screens | Owns |
|---|---|---|
| A | 19 Activity, 20 Threads, 24 Later | `chat/activity-*.tsx`, `chat/activity-rows.ts`, `chat/threads-screen.tsx`, `chat/thread-card.tsx` (+ new `thread-row.tsx`), `chat/later/*`, `chat/use-later.ts`, `chat/chat-time.ts` |
| B | 21 Drafts & sent, 22 Channel files, 23 Huddles | `chat/drafts/*`, `chat/files/*`, `chat/tabs/files-panel.tsx`, `chat/file-kinds.ts`, `chat/surfaces-ui.ts`, `chat/huddles/*`, `chat/huddle-text.ts`, `chat/saved-time.ts`, `chat/use-saved-lists.ts` |
| C | 25 Search, 26–29 Directory | `chat/search/*`, `chat/search-*.ts`, `chat/directory/*` (+ new `edit-group-dialog.tsx`), `chat/filter-option.ts` callers inside directory, `chat/profile/*` only if 29 needs it |

Fixtures: each agent adds its own scenes to the dev fixtures it already reads (`components/dev/chat-saved-backend.ts` for A and B, `chat-surfaces-fixture.ts` for B, `chat-search-fixture.ts` and `chat-people-fixture.ts` for C) and previews at `/dev/chat?state=design` with the screen's search params (`&tab=mentions`, `&view=threads`, `&view=drafts&box=sent`, `&view=later`, `&view=huddles`, `&view=search&q=refund`, `&view=directory&dir=channels`, a channel with `&panel=files`).

## Verification

`apps/web/e2e/design/compare-styles.ts` (`bun run design:styles`) against `/dev/chat?state=design` plus the params above. Rows must measure 36px, lanes their fixed widths, and hovering a row must not move any lane (actions are `opacity`, not `display`).

## Consistent home headers — 2026-10-29

Paper Charlie 2, avazal chat: approved Activity `2LK7-0`; family `2MEN-0`.
Activity, Drafts & sent, Threads, Later and Huddles share a 40px title row,
16px Phosphor icon, 14px semibold title and 16px left inset (slim header, 14 November).
Tabbed screens use the conversation header's 32px underline tabs, with a
single bottom separator. Existing notification controls and data remain unchanged.

Threads correction: Paper `2MFM-0` uses the same 40px + 32px header rhythm,
with a Following tab and unread count. Remove the old inline subtitle and
notification shortcut; use the right-turning Phosphor ArrowElbowDownRight.

Lower tab refinement (Paper `2MFY-0`): match measured Slack tabs with
13px bold labels, 38px rows and a 2px active underline. This supersedes
the earlier 36px/medium treatment; retain Avazal font, colours and spacing.

Icon refinement: home header icons and conversation tab file/list/add controls
use Phosphor bold at their existing dimensions (Paper `2MFY-0`).

Tab wrappers size to their 38px contents plus the bottom border; do not
constrain the border-box to 38px. Hide scrollbar chrome and disable vertical
overflow while preserving horizontal scrolling on narrow panes.

## Shared underline tab icons · 29 October 2026

Every underline tab has a decorative, regular-weight Phosphor icon before its label. Both tab sizes use 14px icons and 6px spacing; icons inherit active/idle text colour. Counts, labels, links and keyboard focus are unchanged. `HomeTab` requires an icon. Segmented view controls are a separate pattern.

| Tab bar | Icons |
| --- | --- |
| Activity | All: Bell; DMs: ChatCircle; Mentions: At; Threads: Chats |
| Drafts & sent | Drafts: PencilSimple; Scheduled: Clock; Sent: PaperPlaneTilt |
| Threads | Following: Chats |
| Later | In progress: Clock; Archived: Archive; Completed: CheckCircle |
| Directory | People: Users; Channels: Hash; User groups: UsersThree; External: Globe; Invitations: EnvelopeSimple |
| Channel details | About: Info; Members: Users; Settings: Gear; Agents and apps: Robot; Automations: Lightning |
| Channel | Messages: ChatCircle; Files: Paperclip; Pins: PushPin; Canvas: Note; List: ListChecks |

The shared rule is shown on Paper board `2MJC-0`, "Underline tabs · shared icon rule", on [Avazal run](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-H-0). This supersedes icon-free tab examples in older boards. Directory and details rows scroll horizontally when needed. Chrome checked all seven tab bars for leading 14px icons; evidence is `.audit/files-sync/all-tab-icons-browser.log` and `screenshots/underline-*.png`.

## Notifications list in the sidebar · 20 November 2026

Paper "Charlie 2", page "Shell · Notifications in the rail · list in the sidebar", boards N0–N2; the tabs are replaced by Paper "avazal premium", page "Notifications · sidebar nav · round 2", board A `1NXY-1` "One inbox, no tabs" (28 November 2026; B–D and A2 are the alternatives considered). On the Notifications view the inner sidebar swaps the workspace nav for the Notifications list. The panel shows only the open conversation (the 19a pane), or the list `EmptyState` "You're all caught up" when nothing is open. There is no tab strip: one list in priority order (19a), with the filter menu in the head. J / K step through whatever the sidebar lists (conversations and threads) and scroll the open row into view with a row of context either side, which also reaches the list end that loads the next page. E marks the open one read and moves on: a conversation reads the conversation, a thread reads only that thread. Mark all read (`⇧E` or the head button) covers the current filter, threads and folded groups included. The Notifications pane's composer doesn't take focus on open so the keys keep working. The Threads group lists only followed threads with unread replies: `/v1/chat/threads` filters them in SQL with the same rule as the sidebar badge (joined conversations only), so paging never hides unread threads behind read ones. The open thread keeps its place once read, rebuilt from the pane's copy, until you move on. Each is one 28px row (19a thread row); the panel shows the same 19a pane as every other row (slim header, mark read, open) for the thread's conversation, with the thread in the shared thread pane on the right, the same pane every other screen opens threads in, so only one thread is ever open; selecting a thread docks it there without taking focus (`?open=<conversation>&thread=<root>`). A split pane has no sidebar, so there Notifications keeps its own head (filter menu) and list (MP8).

| Element | Value |
|---|---|
| Head | `h-9 px-2`: "Notifications" 13 / 20 semibold `ink`; Mark all read (`MarkReadButton`, `⇧E`), the filter menu (`ActivityFilterMenu`) and the sidebar toggle. |
| Tabs | None since 28 November 2026 (board A). |
| List | the 19a groups and rows, `px-2 pt-2.5 pb-4`. Folded groups are remembered (`avazal:activity-folded`) and shared with the panel's `J` / `K`. |
| Empty | See 19b. |

Owner: `components/chat/activity/sidebar/*`, `chat/activity/use-activity-list.ts`. The list/pane resizable split is retired.
