# Avazal design system

The web app's visual rules. Every rule names the file that implements it. Change the file and this document together.

Reference designs live in Paper: file "Charlie", page "Avazal · Screens". Screen 15, "Settings · Sending health", is the reference for settings. "Contact chips · 5 iterations" holds the chip decision. The mail app's v1 screens live on page "Avazal layout" and are matched pixel for pixel by `bun run --cwd apps/web design:parity` (see `docs/plans/pixel-perfect.md`). Their data comes from one dataset (`docs/plans/pixel-perfect-dataset.md`), rendered at `/dev/mail?state=design`. The shell and navigation (rail, account and pause menus, tab bar and tab menus, titlebar, ⌘K, toasts) follow Paper file "Charlie 2", page "Avazal run", R01–R09, specified value by value in `docs/design/shell-nav-spec.md`. The chat sidebar (section 2) is in `docs/design/sidebar-spec.md`, the chat home screens (section 3: Activity, Threads, Drafts & sent, Channel files, Huddles, Later, Search, Directory) in `docs/design/home-screens-spec.md`, and the conversation (section 4: header, tabs, stream) in `docs/design/conversation-spec.md`.

## Principles

- **Quiet density.** Small type (13px body, 12px captions), hairline borders, one accent. Content carries the page. Chrome stays out of the way.
- **Whitespace over cards.** Sections are separated by 40px of space, not by boxes. A group is a 13px title and a faint description above one bordered row list. Rows sit directly on that list and are never nested cards.
- **Fixed lanes.** Repeated rows end in fixed-width slots, so pills and actions line up down the page however long the text is. Settings rows use a 104px action lane and a 128px status lane.
- **States, not scores.** Status is a word with a dot: Good, Watch, Needs action, Not enough data. No 0 to 100 scores, no gauges.
- **Status sits next to what it describes.** A pill belongs on the row it is about. Avoid banners for the state of one item.
- **One primary action per view.** `brand` is used once per view. Everything else is `line` or `quiet`.
- **Nothing moves unless the user moved it.** Skeletons render the real component tree. See [no-layout-shift](.agents/skills/no-layout-shift/SKILL.md). That skill is the rule, so it is linked here, not copied.

## Tokens

`packages/ui/src/styles/theme.css` is the source of truth. `:root` holds light values, `.dark` holds dark values, and `@theme inline` exposes them to Tailwind as `bg-*`, `text-*` and `border-*`. App components use these tokens only. They never use raw hex, arbitrary color values (`text-[#…]`, `bg-white/8`), `bg-white` or Tailwind palette colors. The dark values come from the Paper v1 screens (D-18). The one exception is the paper surface behind designed HTML email (`email-frame.tsx`), which stays white in both themes and is dimmed to 92% brightness in dark. The shadcn names (`foreground`, `muted-foreground` and so on) map onto the same values for the primitives in `packages/ui/src/components/ui`.

### Ink (text and icons)

| Token | Role |
|---|---|
| `ink` | Titles, names, primary text. |
| `ink-body` | Message bodies, chip names, record values, fix instructions. |
| `ink-secondary` | Pill labels, secondary controls, `line` button text. |
| `ink-muted` | Row descriptions, captions, table headers. |
| `ink-faint` | Group descriptions, eyebrows, timestamps, previews, day labels, field labels in compose. |
| `ink-subtle` | Inactive pill counts, placeholders ("(no subject)", "No recipients"), menu shortcuts and notes. |
| `ink-ghost` | Separators such as the breadcrumb slash, the Other tab dot. |
| `icon` | Glyphs in buttons, copy icons, carets, inactive nav icons. |

### Surfaces

| Token | Role |
|---|---|
| `background` | The app ground behind the panel and the sidebar. |
| `panel` | The main rounded panel, toasts. |
| `raised` | Row lists, cards, popovers. |
| `selected` | Selected nav item, active pill, count badges, progress track. |
| `tab`, `tab-hover`, `tab-active`, `tab-edge` | Tiles for tabs and pills: inactive fill (4%), hover fill (7% in dark), active fill (`panel` in light, 9% in dark) and the 1px ring on the active tab, pill, sidebar item and focused row (12%). Paper "Charlie 2", page "Avazal run", R04–07. |
| `alpha-4` | Hover fill and the focused list row. |
| `chip` | Neutral row chips, the tab bar chip, key tiles in row actions. |
| `soft` | 5% ink in both themes: the contained table's header fill, row rules and group sections (Todo sheet v2). |
| `fill-card` | The draft card and composer card in the reader. |
| `fill-footer` | The reader's shortcut footer. |
| `fill-fold` | The fold row in long threads. |
| `rail` | The line between collapsed messages. |
| `menu` | Every menu and the command menu surface (`#1c1c1f` in dark, Paper R02–R08). |
| `menu-selected` | Highlighted menu item and command menu row (6% in dark). |
| `ink-menu` | Menu item labels (`#e4e4e6` in dark). |
| `key`, `key-edge`, `key-inset` | The keycap fill, its 0.5px edge and its 1px bottom inset (`shadow-key`). |
| `presence` | The green active dot on the rail avatar and the account menu. |
| `search-hit` | Matched terms in chat search results (`highlighted-text.tsx`, Paper P11). |
| `control` | Inputs and outlined controls. |

### Lines

| Token | Role |
|---|---|
| `border` | Every hairline: lists, dividers, tables, pills, the panel edge. |
| `border-subtle` | Fainter dividers inside dense lists. |
| `hairline` | Outline chips and tags, which have no fill and need a touch more line. |
| `ring-line` | `line` buttons and input outlines. |
| `line-strong` | `line` button outlines (`shadow-line`) and the off switch track. 14% white in dark (Paper Charlie 2 E12, S1, P4). |
| `ring` | Focus rings. |

### Accent and status

| Token | Role |
|---|---|
| `brand`, `primary` | The single primary button. |
| `unread` | The unread dot in thread rows. Brighter than `brand` in dark mode. |
| `brand-text` | Accent text on neutral ground: disclosure links, gap fields. |
| `chip-ai`, `chip-ai-ink` | AI chips: Draft ready, Follow-up ready, Ready. |
| `chip-waiting`, `chip-waiting-ink` | The Waiting chip in the All view. |
| `attention`, `attention-surface` | Overdue in Waiting, gaps in the Drafts view, chat mentions that include you. |
| `mention`, `mention-surface` | Chat mentions of other people, groups and channels, in the stream and the composer (`mentionClass`). Paper "Charlie 2", "Avazal run", board 79. |
| `success` | Good dot. |
| `action-primary`, `action-danger` | Filled primary and danger buttons inside third-party app messages in chat (`block-button.tsx`). Same in both themes. |
| `warning` | Watch dot. |
| `destructive` | Needs action dot, errors, destructive buttons. |
| `warning-surface`, `warning-border`, `warning-ink` | Send-time warnings only (`apps/web/src/components/mail/send-warnings.tsx`). |
| `label-*`, `category-*` | User label colors and inbox tab colors. |
| `event-fill`, `event-ring`, `--event-mix-*` | Calendar events (`calendar/timed-event.tsx`, `docs/design/calendar-grid-spec.md`): the calendar's own colour, set as `--event-color`, mixed into `panel` at a strength set by `data-phase` and `data-show`. Text stays `ink`. Selected is a 1.5px `ink` ring. |
| `media-scrim`, `media-ink` | The play badge over video previews in chat (`play-badge.tsx`) and every control drawn on video (`VideoPlayer`, `Lightbox.Step`). Fixed in both themes. |
| `media-backdrop` | The `Lightbox` overlay: 80% black over a background blur, so the app shows faintly behind the media. Fixed in both themes. |
| `code-plain`, `code-keyword`, `code-string`, `code-function`, `code-type`, `code-number`, `code-comment` | Syntax colours in chat code blocks and snippets (`code-block.tsx`, Paper "Charlie 2" page "Slack message types", board 1). `@pierre/highlights` tokenises with a CSS-variable theme and `apps/web/src/chat/code-highlight.ts` maps each scope onto one of these. |
| `avatar-*` | Avatars. Contacts get one of six saturated tiles (`avatar-rose`, `-cobalt`, `-leaf`, `-gold`, `-pink`, `-teal`) with `avatar-ink` initials, picked per address by `avatarToneFor` (`packages/ui/src/lib/avatar-styles.ts`), with medium-weight initials and the `avatar-edge` ring (dark: a 1px 10% white line, Paper Charlie 2 E9 and P4), drawn over photos and initials alike. Dark mode uses muted tiles and slightly dimmed initials. The owner always uses `avatar-teal` with `avatar-ink` initials (Paper "Charlie 2", "Avazal run" R01 and R02–03; replaces the old amber D-19). |

### Shadows

| Token | Role |
|---|---|
| `shadow-panel` | The main panel. |
| `shadow-card` | Thread bars. |
| `shadow-menu` | Shortcuts sheet, preview toolbars. |
| `shadow-dropdown` | Every menu (`MENU_SURFACE`): a 1px inset ring and a 0 16px 40px -12px drop. |
| `shadow-palette` | The command menu: a 1px inset ring and a 0 24px 60px -16px drop. |
| `shadow-tooltip` | Tooltips: a 0.5px inset `edge` and a 0 8px 24px -6px drop. |
| `shadow-toast` | Panel toasts: a 0.5px inset `edge` and a 0 12px 32px -8px drop. |
| `shadow-key` | Keycaps (`kbd.tsx`). |
| `shadow-floating` | The jump-to-unread pill and chat dialogs with a 1px `border` line. Hover bars, toolbars and hover cards use `shadow-dropdown` through `FLOATING_SURFACE`. |
| `--shadow-popover` | Popovers, menus, toasts (`packages/ui/src/lib/popup.ts`). |
| `--shadow-control` | Outlined controls and inputs. |
| `shadow-popup` | The popover shadow with a top highlight (`popup.ts`). |
| `shadow-line` | A 1px inset `line-strong` outline: `line` buttons, sidebar person hover, chat filter pills, Join and profile buttons. |
| `shadow-hairline` | A 1px inset `hairline` outline on tags (`tag-variants.ts`). |
| `shadow-action` | The top highlight on filled app buttons in chat. |
| `shadow-underline` | The 1.5px `ink` underline on the active chat Activity tab. |
| `shadow-dialog` | The dialog frame (`DialogFrame`): a 1px inset `border` ring and a 0 24px 48px -12px drop (`--dialog-drop`, 70% black in dark). |
| `shadow-rule` | A 1px inset `border-subtle` bottom line that sits inside the row's height: rows of a `relaxed` list. |
| `shadow-showcase` | The landing page product shot, with a light and a dark value. |

In-flow content such as rows, lists and empty states never has a shadow. Controls keep `--shadow-control`.

## Type scale

Native system sans for application text and headings (`--font-system`, shared by `--font-sans` and `--font-heading`); San Francisco on macOS. Geist Mono remains the code font. Inter (`font-display`) is only for the marketing headline. Paper Charlie 2 → Avazal run → approved typography board `2EPT-0` supersedes earlier Geist family values without changing the role sizes below. Chat editor and placeholder are 14 / 20 regular (`text-sm`); approved composer board `2EME-0`. The simplified email reader inherits the application font; original HTML emails retain sender typography.

Every size is a `--text-*` token in `theme.css`, paired with its default line height. App code never uses `text-[13px]`, `leading-[18px]`, `font-[450]` or `tracking-[-0.01em]`. Line heights off the token default use the spacing scale (`leading-4`, `leading-4.5`).

| Token | Size / line height |
|---|---|
| `text-badge` | 7 |
| `text-4xs` | 9 / 12 |
| `text-3xs` | 10 / 14 |
| `text-2xs` | 11 / 16 |
| `text-xs` | 12 / 16 |
| `text-label` | 13 / 20 |
| `text-sm` | 14 / 20 |
| `text-title` | 15 / 20 |
| `text-message` | 15 / 22, chat message text and names |
| `text-lead` | 17 / 26 |
| `text-xl` | 20 / 28 |
| `text-subject` | 22 / 28 |
| `text-heading` | 23 / 28 |
| `text-monogram` | 44 / 48, the letter on large chat member tiles (`member-photo.tsx`) |
| `text-display-sm`, `text-display`, `text-display-lg`, `text-display-xl` | 40 / 44, 48 / 52, 60 / 64, 72 / 74 |

Weights `font-book` (450) and `font-strong` (560). Tracking `tracking-control` (-0.01em), `tracking-heading` (-0.02em), `tracking-display-sm` (-0.04em), `tracking-display` (-0.045em) and `tracking-display-xl` (-0.06em). New tokens are also listed in `cn`'s merge config (`packages/ui/src/lib/utils.ts`), or `cn` drops or keeps the wrong class.

| Role | Size / line height | Weight | Color | Where |
|---|---|---|---|---|
| Page title | 23 / 28, tracking -0.02em | 600 | `ink` | `accept-invite.tsx` |
| Settings page title | 20 / 28 (`text-page`), tracking -0.02em | 600 | `ink` | `settings-section.tsx` |
| Subheading | 15 / 20, tracking -0.01em | 600 | `ink` | Settings nav title |
| Pane message title | 15 / 20 | 500 | `ink` | `packages/ui/src/components/empty-state.tsx` (`pane`) |
| Card title | 13 / 20 | 500 | `ink` | `settings-card.tsx` |
| Card meta | 12 / 16 | 400 | `ink-faint` | `settings-card.tsx`, right of the card title |
| Row title | 13 / 20 | 400 | `ink-secondary` | `List.Title` in a `divided` list |
| Row description | 12 / 16 | 400 | `ink-faint` | `List.Description` in a `divided` list |
| Body | 13 / 20 | 400 | `ink-muted` or `ink-body` | Page descriptions, notes |
| Caption | 12 / 16 | 400 | `ink-muted` | Save notes, meta |
| Mono value | 12 / 16 | 400 | `ink-body` | Record tables, slugs |
| Evidence | 12 / 16 | 400 | `ink-faint` | Measured data under a row description (`health-item-row.tsx`) |
| Micro | 11 / 12 | 400 | varies | `xs` tags, key tiles, the Sending stamp |

Mail reading surfaces keep their own sizes from the Paper mail screens: 14 / 22 message bodies and 22 / 28 semibold thread subjects.

## Spacing

The grid is 2px, and most values are multiples of 4. Sizes use the spacing scale (`h-4.5` is 18px, `size-1.75` is 7px, `w-90` is 360px), never `h-[18px]`. Hairlines are `border-thin`, `border-t-thin` and `border-b-thin` (0.5px), and `h-hairline` for a 0.5px rule; `border-medium` is the 1.5px dashed drop target ring.

- Settings content column: 600px wide, 72px side padding and 56px top padding from `sm` (`settings-content.tsx`).
- Page header to first card, and between cards: 16px (`gap-4` in `settings-section.tsx`). Title to description: 2px.
- Card title row: 40px high, 16px horizontal padding (`settings-card.tsx`).
- Row: at least 48px, 8px vertical and 16px horizontal padding (`py-2 px-4`). Title to description: 2px. Row header to row body: 12px.
- Lanes and controls in a row: 16px gap.

## Radii

`--radius` is 10px. The scale in `theme.css`:

| Class | Size | Use |
|---|---|---|
| `rounded-sm` | 6px | Pills, tags, chips, nav items, small buttons, toast actions |
| `rounded-md` | 8px | Record tables, suppressed list, inner panels |
| `rounded-lg` | 10px | Row lists, empty states, thread bars, the draft card |
| `rounded-panel` | 12px | The main app panel, shortcuts sheet, invite card (menus are `rounded-lg`) |
| `rounded-palette` | 14px | The command menu panel (Paper R08) |
| `rounded-2xs` | 2px | Tab squares in pills and the Move menu |
| `rounded-xs` | 3px | 16px avatars in tabs and messages, the `Esc` tile, month events |
| `rounded-tile` | 4px | Key tiles, 18px row avatars, the compose square |
| `rounded-item` | 5px | Menu items, the calendar view switch, side pane header |
| `rounded-control` | 7px | `mail` buttons (`button-variants.ts`) and the calendar view switch |
| `rounded-full` | | Avatars and dots only |

## Components

### Settings section

`apps/web/src/components/settings/settings-section.tsx`. Page title and description, then the page's cards at 16px gaps. Optional `actions` sit top right. The page frame is `settings-frame.tsx` and `settings-content.tsx`.

The top-right action always looks like the compose Send button: `Button size="mail" variant="brand"`. Pages that edit settings use `SaveButton` (`save-button.tsx`): it submits the page form by id, shows the ⌘S hint, binds ⌘S, and stays in the grey disabled look until something changes. Secondary header actions such as Check again or Connect Gmail are `line` buttons.

### Settings card

`apps/web/src/components/settings/settings-card.tsx`. A `List density="divided"` (or `density="relaxed"` for the chat Notifications dialog) in a `section`, with an optional 40px title row as its first `li` (13px medium title, faint meta on the right, such as a count or "Last 30 days"). Rows follow, divided by hairlines. Every settings page groups its rows in these cards; every child is an `li` (`List.Row`, or a plain `li` around a form, a disclosure or a footer strip).

### List

`packages/ui/src/components/list.tsx` exports `List`, the root `ul`, with every part on it (`List.Row`, `List.Actions`…). Each part is one file in `packages/ui/src/components/list/` (`ListRow` in `list-row.tsx` and so on); class tables live in `packages/ui/src/lib/list-styles.ts`, the context in `lib/list-context.ts` and the cursor model in `lib/list-cursor.ts`. Every vertical list in the product composes these parts; feature folders hold only the row content.

Data shape. A list is rows identified by a string `value`, grouped by optional labels, with at most one cursor row and any number of selected rows. The context is `{ state: { cursor, density }, actions: { setCursor, activate }, meta: { listRef } }`. `cursor` is a store (`get`, `subscribe`), so each row subscribes to "am I the cursor" and a cursor move re-renders two rows, not the list. `List` owns `density`; `List.Provider` injects the cursor from a feature store such as mail's UI store. Without a provider the cursor never moves and `activate` does nothing.

| Part | Renders | Notes |
| --- | --- | --- |
| `List` | `ul` | `density`: `row` (default, 36px `h-9`, `px-3`, 10px gap, 8px radius, `alpha-4` hover), `compact` (28px `h-7`, `px-2`, 8px gap, 1px between rows: the sidebar row geometry), `comfortable` (multi-line, `items-start`, `py-2.5`: Later, search messages), `card` (bordered `rounded-md` card with hairline dividers, rows `px-3 py-2.5` with a 10px gap that take the `alpha-4` hover only when they hold a `List.RowLink`: search people, channels and files, suppressed recipients), `ruled` (static rows with a bottom hairline, `py-3`, 16px gap: conversation details About and Settings), `divided` (settings card: `rounded-lg border bg-raised divide-y`, rows `flex-wrap px-4 py-2` with 12px / 8px gaps, no hover) and `relaxed` (a card on the dialog's own fill: `rounded-lg` with a 1px inset `border` ring and `overflow-clip`, no fill, rows `px-4 py-3` with a 16px gap ruled by `shadow-rule` so the line sits inside the row: the chat Notifications dialog, Paper "Avazal run" 101–102). Rows and the text parts read the density from context. |
| `List.Group` | `li` > `h3` + `ul` | `label`; 28px `h-7` label, `items-end pb-1.5 px-3`, 12 / 16 medium `ink-subtle`; later groups add `pt-2` so their label row is 36px. |
| `List.Heading` | `li` | The same label as a flat item, for virtualised lists whose headings sit between rows (mail day labels). Height and tone by `className`. |
| `List.Row` | `li` (or `render`) | `value` (cursor identity, `data-list-row`), `selected` (`data-selected`), `render` (e.g. `<tr />`). `data-cursor` comes from context: `alpha-4` with a 1px inset `tab-edge` ring. Focusing anything in the row moves the cursor there. No prop changes geometry. |
| `List.RowLink` | `a` (or `render`) | The stretched link (`absolute inset-0`, `data-row-link`, 1px inset `tab-edge` focus ring) so buttons in the row stay valid HTML. Pass the router link or a button as `render`: `<List.RowLink aria-label="…" render={<ChatLink to={view} />} />`. Its focus lights the row and its actions. |
| `List.Mark` | `span` | 6px slot that always reserves its width; children are the mark (`<Badge variant="dot" />`, a tab square, nothing). |
| `List.Lane` | `span` | Fixed-width lane (`className="w-30"`), `shrink-0 min-w-0`, 6px gap, `align="end"` right-aligns. |
| `List.Text` | `span` | The flexible one-line text: `flex-1 truncate`, 13 / 18 `ink-muted`. |
| `List.Content` | `span` | Flexible column for two-line rows (`flex-1 flex-col min-w-0`). In `divided` and `relaxed` it keeps a `min(100%, 12rem)` minimum so lanes wrap under it on narrow screens, and in `divided` it is at least 32px tall and centres its lines. |
| `List.Title` / `List.Description` | `span` | 13 / 20 medium `ink`, truncates / 12 / 16 `ink-faint`, truncates. In `divided` the title is regular `ink-secondary` and in `relaxed` medium `ink` with a 2px gap to the description; in both the description wraps. In `ruled` the description is the 13 / 20 `ink-muted` value line (`max-w-110`). Put a `<label htmlFor>` inside the title to label a control. |
| `List.Meta` | `span` | 12 / 16 `ink-subtle` tabular, right-aligned, truncates: times, sizes, counts. |
| `List.Actions` | `span` | The one action slot: `relative z-10`, right-aligned, 6px gap, fixed width by `className`. `reveal="hover"` (default) keeps it in place at `opacity-0` until row hover, row-link focus, focus within, `selected`, `data-cursor` or a coarse pointer; `reveal="always"` shows it (app buttons, Join). |
| `List.Swap` | context only | Wrap a `List.Meta` and a `List.Actions` to make them share one slot: the meta shows at rest and the actions replace it on the same triggers (`display` swap, no spacer twin). Mail's time and Done / Open use this. |
| `List.Skeleton` | `SkeletonScope` > `List` | `label`; `role="status"`. Children are the real rows with placeholder data, so the skeleton is geometry-true. |
| `List.Empty` | `li` > `EmptyState variant="list"` | The list's empty state inside a list or group, composed from the `EmptyState` parts; screens that replace the whole list keep their own empty component. |
| `List.Provider` | context | `state.cursor`, `actions`, `meta` from a controller. |

`DataTable` (`packages/ui/src/components/data-table.tsx`) keeps its column definitions and renders each body row as `List.Row render={<tr />}` with its actions in `List.Actions`, so tables and lists share one row. `variant="list"` (default) pads the rows and header `px-3` with 16px gaps (channel Files); `variant="sheet"` is the flat Todo sheet (Paper "Charlie 2", page "Todo sheet", `docs/design/todo-sheet-spec.md`): 32px `h-8` rows with a 1px `border-subtle` bottom line and no box, cell rules or radius, `alpha-4` hover, a selected row adds a 1px inset `tab-edge` ring; a sticky 32px header ruled with `border`, 12 / 16 medium `ink-muted`; cells stretch to the row and own their padding. Columns take a pixel `width` or flex. The body is a list of blocks: `Rows` and `Full` (a full-width row such as a group header, New item or Completed), each able to carry `data-*` attributes; a `Full` block with `data-bare` drops its rule. The old `grid` variant is retired. `variant="contained"` is the bordered Todo table (`docs/design/todo-sheet-v2-spec.md`): a `rounded-lg` frame whose 1px `border` ring sits over the content (so the opaque sticky header can't hide it) and clips it, a sticky 34px header filled with `soft` over `panel` and ruled with `border`, rows at least 32px with a `soft` rule, `alpha-4` hover and a `line-strong` ring when selected. `actionsHeader` fills the header's actions cell (+N), `actionsReveal` passes to `List.Actions`, `tableRef` reaches the scrolling table, and `onKeyDown` makes the table a `grid` whose cells take arrow keys.

`SIDEBAR_ITEM` (`lib/list-styles.ts`) is the `compact` geometry plus the sidebar's type and active tile (`tab-active`, `tab-edge` ring, `shadow-panel`). Every sidebar row composes `SidebarItem` (`packages/ui/src/components/sidebar-item.tsx`, parts in `components/sidebar-item/`, slot looks in `lib/sidebar-item-styles.ts`):

| Part | Renders | Notes |
| --- | --- | --- |
| `SidebarItem` | `li` | `SidebarMenuItem`; holds the button and any overlay control (the People contact-card hit area). |
| `SidebarItem.Button` | `button` (or `render`) | The sidebar menu button classes with `SIDEBAR_ITEM` (`sidebar-item/sidebar-item-button.tsx`); `active` sets `data-active`. `Sidebar` (`ui/sidebar.tsx`) is always the inset offcanvas sidebar on the left (a sheet on mobile) and takes no `variant`, `side` or `collapsible`. Links pass `render` (`<MailLink go />`, `<ChatLink to />`); actions pass `onClick`. |
| `SidebarItem.Icon` | `span` | The 14px centred marker slot. |
| `SidebarItem.Label` | `span` | `flex-1 truncate`. |
| `SidebarItem.Slot` | `span` | `variant`: `count` (one 18px centred slot, 11 / 14 `ink-faint` tabular, `data-slot="sidebar-slot"`: counts, the first-sync spinner, "Pending"), `time` (28px right-aligned 11 / 14 `ink-faint` tabular, `data-slot="sidebar-time"`: DM and People times; chat reserves 56px for full clock labels), `note` (11 / 14 `ink-subtle`: "Only in Avazal"). |

App wrappers only wire data: `MailNavItem` (`mail/mail-nav-item.tsx`: a `MailTarget` and count), `NavRow` (`chat/chat-sidebar-nav.tsx`), `ChatSidebarRow`, `SidebarPerson` and `CalendarToggleRow`.

How the lists map:

- Mail rows are built on these parts. `MailListProvider` (`mail/mail-list-provider.tsx`) is a `List.Provider` fed by the mail UI store: `state.cursor` reads `ui.cursor`, `setCursor` dispatches `cursor`, `activate` dispatches `opening`; the mail keymap still owns j/k, Enter and E. `MailRow` (`mail-row.tsx`) is `List.Row value={id}` with `data-thread` (what `revealRow`, the e2e specs and `isOnControl` key on) and `List.RowLink render={<MailLink go />}` (on the cursor row the shared `LIST_ROW_LINK` drops its own focus ring, so the row draws the only ring). Before the first j the first row rests: `data-resting` gives it the cursor look without the row actions, because E does not act on it yet. Thread rows are explicit variants picked per view by `threadRowFor` (`thread-row.ts`): `InboxThreadRow`, `WaitingThreadRow` (elapsed time, overdue tone), `DraftThreadRow` (no actions) and `RescueThreadRow` (unread dot, Not spam), sharing `ThreadRowFace` (avatar, 160px sender, subject, `List.Text` preview), `RowChip`, `RowTime` (`List.Meta className="w-14"`, proportional figures) and `List.Swap` around the time and `DoneActions` or `NotSpamAction` (`List.Actions className="-mr-1.5 h-6"`). `ComposeDraftRow` and `ScheduledSendRow` use `MailRow` and `RowTime` without actions. Day labels are `ThreadListHeading` (`List.Heading`, 28 / 32 / 40px, `ink-faint` or `attention`); `ThreadRowSkeletons` is `List.Skeleton label="Loading threads"` with `PlaceholderThreadRow`s; `useVirtualRows` passes its `ul` ref to `List`.
- Chat search (`chat/search/search-*-row.tsx`, `search-results.tsx`, `search-side-section.tsx`): people, channels and files sit in `List density="card"`; each row is `List.Row` with a `List.RowLink` (a profile `Link`, a `ChatLink` or the file `a`), a 32px lead tile, `List.Content`, `List.Title` and `List.Description`. Messages are `List density="comfortable"` rows with `gap-3 px-0 py-3.5`, square corners and a `border-subtle` bottom line.
- Conversation details (`chat/details/member-row.tsx`, `members-tab.tsx`, `about-tab.tsx`, `settings-tab.tsx`): members are a `List` of `List.Row className="h-11 rounded-lg px-2"` with Remove in `List.Actions className="w-30"`, Add people as a row and org groups as `List.Heading`s; About and Settings are `List density="ruled"` with the edit or link-out action as the row's last child (dense rows pass `leading-4` to the title and value).
- Labels (`labels/label-row.tsx`, `label-edit-row.tsx`, `new-label-row.tsx`): rows of the label `SettingsCard`; `LabelRow` is `List.Row className="h-14 flex-nowrap gap-2.5 py-0 pr-2 pl-4"` with `LabelMarker`, `List.Content`, a medium `ink` `List.Title`, a truncating `List.Description` and Edit in `List.Actions reveal="always"`; the editor and New label are plain `li`s; no labels is `List.Empty variant="inline"`.
- List tab (`components/tasks/task-table.tsx`, `field-cell.tsx`): `DataTable variant="contained"` under view tabs (`view-tabs.tsx`), with lane widths from `tasks/sheet-lanes.ts` (whole columns beside a 400px title, the rest behind +N in the actions header), cells from `FieldCell` that edit in place (`cell-input.tsx`) and one `TaskMenu` (`task-menu.tsx`) for rows and the item pane.
- Settings (`settings/*-row.tsx`, `settings-card.tsx`, `drafts/drafts-toggle.tsx`, `chat/prefs/*`): see Settings row and lanes. Suppressed recipients (`settings/sending-health/suppressed-list.tsx`) are a `card` list of static `List.Row className="min-h-9 gap-4"`. The scheduling working hours, focus time and meetings blocks (`day-row.tsx`, `hint-row.tsx`) are form fields inside one `li` of their card, not list rows. The sidebar rows (`chat-sidebar-row.tsx`, `chat-sidebar-nav.tsx`, calendar toggles) are `SidebarItem`s; the settings nav keeps its own link style.
- Calendar: found times (`calendar/found-times.tsx`) are `List.Row className="h-8 gap-2 px-2 hover:bg-selected/60"` with the time in `List.Text` and Copy in `List.Actions reveal="always"`; the sidebar calendars (`calendar-toggle-row.tsx`, `sidebar-calendars.tsx`) are `SidebarItem`s.
- Directory groups (`chat/directory/group-row.tsx`) use `List.Row` with `List.Content`, `List.Title`, `List.Description` and `List.Meta`, 56px with a bottom `border-subtle` line.

### Settings row and lanes

There is no settings row component: a settings row is a `List.Row` in a `SettingsCard` (`divided`, or `relaxed` for the chat Notifications dialog, Paper "Avazal run" 101–102), composed from parts in this order:

- a lead avatar, icon or tile as a direct child;
- `List.Content` with `List.Title` (a `<label htmlFor>` inside it when it names a control) and an optional `List.Description`;
- `SettingsLane` (`apps/web/src/components/settings/settings-lane.tsx`) with `kind`: `control` (free width, pushed right, may shrink: an input, a switch, a role select), `action` (the 104px lane, right-aligned) and `status` (the 128px lane, right-aligned, always last; usually a status pill, or the fixing button for "you need to act" rows such as Postmaster setup and Reconnect). Leave a lane out when the row has nothing for it;
- an optional body as a `basis-full` child (it wraps onto its own line; `divided` rows add `mt-1` so it sits 12px under the header, `relaxed` rows sit 8px under it), such as the Postmaster record strip.

Below `sm` the action and status lanes drop their fixed widths and wrap under the text.

### Badges

`packages/ui/src/components/badge.tsx` exports `Badge` and `Badge.Dot`; looks in `lib/badge-styles.ts` (`badgeClass` for className-only callers). One `variant` per look, with `size` or `tone` only where the look has them.

| Variant | Look | Use |
| --- | --- | --- |
| `count` | 16px tall, at least 18px wide, 5px sides, fully round, `brand` fill, 11 / 12 semibold `primary-foreground` tabular | Tabs, the All tabs menu, Threads new replies |
| `tally` | The same box on a `selected` `rounded-tile`, 11 / 14 semibold `ink` | Sidebar People unread |
| `dot` / `ringed-dot` | 6px `brand` circle / 7px with a 2px `background` ring (rail); `aria-hidden` | `List.Mark`, tab and command menu slots, rail tiles |
| `status` | 24px, `bg-selected`, `border`, `rounded-sm`, 12px medium `ink-secondary`, with a `Badge.Dot` | Settings status lanes. `Badge.Dot` `tone`: `ok`, `busy` (pulsing), `warning`, `error`, `neutral` (`StatusTone`). Health states map in `apps/web/src/settings/health-view.ts` (`HEALTH_STATE_VIEW`), mailbox sync in `settings/mailbox-row.ts`. |
| `app` | 16px `rounded-tile` `chip`, 10 / 12 semibold `ink-muted`, "APP" | Chat app authors, DM header, search results |
| `chip` | `alpha-4` + 1px `border` ring, `rounded-sm`, medium `ink-muted`; `size` `sm` 18px 11 / 14, `md` 20px 12 / 16 | "you", "Pending" beside chat titles |
| `org` | The same outline; `size` `sm` 16px `rounded-tile`, `md` 20px `rounded-sm` | `OrgBadge` (`chat/org-badge.tsx`) puts the org tile and name inside. Message avatars and sidebar DM rows use the bare tile instead: `OrgCorner` (`chat/org-corner.tsx`) |
| `state` | 18px `rounded-tile`, 11 / 14 medium; `tone` `ai`, `waiting`, `attention`, `neutral` | Mail row chips (`mail/row-chip.tsx`) |
| `file` | 22px square, 7px semibold extension; `tone` `pdf`, `sheet`, `neutral` | Mail attachment chips (`mail/file-badge.tsx` maps the extension) |

### Pills

`packages/ui/src/components/pill.tsx` exports `Pill` with `Pill.Icon` (`render` the glyph, `icon` tone), `Pill.Label` (truncating) and `Pill.Detail` (13 / 18 `ink-subtle`, no wrap); `pillClass(look, className)` in `lib/pill.ts` styles menu and popover triggers that cannot take `render`.

| Variant | Look | Use |
| --- | --- | --- |
| `action` | 28px, `rounded-control`, `px-2.5`, 12 / 16 medium `ink`, `shadow-line`, `alpha-4` hover and while open | Create channel, Create user group, Join |
| `filter` | `action` with `pr-2` before a caret | `FilterPill`, the search type menu, empty search filter chips |
| `toggle` | `action` as a `button` with `aria-pressed` | `TogglePill` (Include archived, Threads only) |
| `inline` | 22px in-text pill, `rounded-sm`, 1px inset ring, 14 / 18 medium, 13px glyphs; `tone` `plain` (`alpha-4`, `border-subtle` ring, `alpha-8` + `line-strong` on hover) or `attention` | Rich text dates, links, colours and cross-link pills |

`on` (filter, toggle, action) is the `chip` fill of a pill that holds a value.

### Buttons

`packages/ui/src/lib/button-variants.ts`, rendered by `packages/ui/src/components/button.tsx`.

| Variant | Use |
|---|---|
| `brand` | The one primary action of a view: Give access, Invite, Accept and join, Send. |
| `line` | Secondary actions: Check again, Disconnect, Edit, Remove, Save. |
| `quiet` | Dismiss and cancel: Not now, Cancel, Decline, Undo. |
| `ghost` | Icon buttons and menu triggers. |
| `destructive` | Confirming a destructive dialog. |
| `default`, `outline`, `bare` | Primitive internals: alert dialog actions, select triggers, copy buttons. |

App sizes are `mail` (28px, `text-label`, `rounded-control`), `mail-sm` (26px, 12px) and `mail-icon` (28px square). Icons in buttons are 14 to 16px in `text-icon`. `titlebar` with `icon-sm` is the 28px titlebar glyph button (Back, Forward, sidebar and pane toggles, New tab), with `ink-ghost` when disabled.

Compact chat controls share one base (`flex`, medium, `FOCUS_RING`) and pair a variant with a `compact-*` size. Pass them as `<Button variant size>` or, on links and menu triggers, `buttonVariants({ variant, size })`.

| Variant + size | Look | Use |
|---|---|---|
| `tab` + `compact-sm` | 24px `tab` fill, inset `border` ring, 12 / 16 `ink-menu` | Row actions: Open, Edit, Send now, Open thread |
| `hairline` + `compact-xs` | 22px `shadow-line`, `rounded-item`, 12 / 16 `ink` | Activity Done and Mark as read |
| `hairline-chip` + `compact-lg` | 30px `shadow-line`, `rounded-control`, `chip` hover and open | Profile Message, Set a status, Edit profile, More |
| `soft` + `compact-md` | 28px `tab` fill with a 1px inset `border` ring (`SOFT_FILL`), `alpha-8` hover | Mention card Message and More |

`SOFT_FILL` is also the quiet tone of app blocks (`chat/block-button.tsx`, `controls/select-control.tsx`, `controls/overflow-control.tsx`).

`packages/ui/src/components/icon-button.tsx` (`IconButton`, `iconButtonVariants` in `packages/ui/src/lib/icon-button-variants.ts`) is the square glyph button. `aria-label` is required.

| Size | Box | Variant | Use |
|---|---|---|---|
| `xs` | 20px `rounded-tile`, 12px glyph | `faint` (`ink-faint`, `alpha-4` hover) | Home header bell and More (`header-actions.tsx`) |
| `sm` | 24px `rounded-sm`, 14px glyph | `default` (`icon` → `ink`) or `secondary` (`ink-secondary` → `ink`) | Row trash, download and More |
| `md` | 26px `rounded-sm` | `quiet` (`ink-faint` → `ink-secondary`) | Add a bookmark |
| `lg` | 28px `rounded-control`, 16px glyph | `toolbar` (`icon` → `ink-secondary`, `alpha-8` + `ink` when open) | Conversation bar bell, More and menu triggers |

### Header bar

`packages/ui/src/components/header-bar.tsx` exports `HeaderBar` with `HeaderBar.Title`, `HeaderBar.Note` and `HeaderBar.Actions`; looks in `lib/header-bar-styles.ts`. A `header` row with a bottom `border` line; `size` sets the row and the title.

| Size | Row | Title | Use |
| --- | --- | --- | --- |
| `sm` | 32px, `pl-6 pr-3`, 2px gap | 12 / 16 medium `ink` (`h2`) | Chat home headers (with `HomeTabs`, or a title, `HeaderBar.Note` 11 / 14 `ink-subtle` and `HeaderActions`) |
| `pane` | 44px, `pl-4.5 pr-2.5`, 6px gap | 13 / 20 semibold `ink` | Thread, profile, file preview and linked panes; thread uses `pl-2.5` beside its 28px source mark |
| `lg` | 48px, `px-4`, 8px gap | 15 / 20 semibold `ink` (`render` an `h1`) | Calendar header; the mail reader header (`reader-header.tsx`, `justify-between gap-3 px-3`) |

`HeaderBar.Actions` is the trailing `flex items-center` group; the caller sets its gap. The settings titlebar (`settings-top-bar.tsx`) is a titlebar strip, not a header bar.

### Tabs

`packages/ui/src/components/tabs.tsx` exports `Tabs` with `Tabs.Tab`, `Tabs.Label` and `Tabs.Count`; parts in `components/tabs/`, looks in `lib/tabs-styles.ts`. The root's `variant` and `size` set every part's look through context. Tabs here are navigation or pickers, never tab panels: link tabs render the router link through `render` and get `aria-current="page"` when `active`; `segmented` renders a `fieldset` of `button`s with `aria-pressed`.

| Variant + size | Look | Use |
| --- | --- | --- |
| `underline` `sm` | `nav`, 18px gap; 32px tabs, 12 / 16 medium, active `ink` + `shadow-underline`, idle `ink-faint` hover `ink-muted`, focus `ink` | Chat home headers (`HomeTabs`), conversation details (`details-tabs.tsx`, which keeps its `FOCUS_RING` and `ink-secondary` hover) |
| `underline` `md` | `nav`, 36px, 20px gap; 13 / 16 medium, 6px gap, 14px icon, max 200px with a truncating `Tabs.Label`, idle `ink-muted` hover `ink-secondary` | Conversation tabs (`tabs/conversation-tab.tsx`) |
| `pill` `sm` | `nav`, 6px gap; 26px `tab` tiles, `rounded-md`, `alpha-8` hover; active `tab-active` with the `tab-edge` ring and `shadow-panel`; `Tabs.Label` `ink` / `ink-muted`, `Tabs.Count` `ink-faint` / `ink-subtle` | Mail filter pills (`mail/filter-pills.tsx`) |
| `segmented` `md` | `fieldset`, a 28px `alpha-4` track with 2px padding; 13 / 16 buttons, pressed `panel` with `shadow-xs` | Calendar Day / Week / Month (`calendar-view-switch.tsx`) |

`Tabs.Count` is the `ink-subtle` tabular count beside an underline label. The window tab strip (`components/tabs/tab-strip.tsx`, `tab-bar.tsx`, `strip-tab.tsx`) is a separate system.

### Focus ring

`packages/ui/src/lib/focus.ts`: `FOCUS_RING` (2px `ring` at 30%) and `FOCUS_RING_INSET` for controls clipped by their container. `bun scripts/codemods/focus-ring.ts <path>` swaps the literal strings for the constants and is safe to rerun.

### Switch

`packages/ui/src/components/switch.tsx`, from Paper E11 and P9. On is an `ink` track with a `panel` thumb, off is a `line-strong` track with an `icon` thumb, and the thumb is 14px with no shadow. Sizes: `default` 32×18 (mail and settings), `compact` 30×18 (chat Notifications) and `sm` 28×16 with a 12px thumb (chat Create channel).

### Checkbox and radio

`packages/ui/src/components/checkbox.tsx` and `radio-group.tsx`, on Base UI, from Paper "Charlie 2" page "Slack message types" board 3. 14px, matching Switch: checked is an `ink` fill with a `panel` check or dot, unchecked is `SURFACE_CONTROL`. The checkbox is `rounded-tile`, the radio round.

### Inputs

`packages/ui/src/components/input.tsx` and `packages/ui/src/lib/field.ts`: `control` fill, `--shadow-control` outline, `rounded-md`, a focus ring in `ring`. Forms use TanStack Form fields from `packages/ui/src/components/form/*`; `TextField` and `SelectField` both mark a shown error with `aria-invalid` and point `aria-describedby` at it. Inline settings edits use `apps/web/src/components/settings/inline-text-row.tsx`: a 224px input, a `line` Save button and a caption note.

### Tags and chips

`packages/ui/src/lib/tag-variants.ts`. One outline shape: an inset `hairline` ring, no fill, `rounded-sm`.

| Size | Height | Use |
|---|---|---|
| `xs` | 18px, 11px text | Row tags: Draft, Sorting (`row-draft-tag.tsx`, `row-sorting-tag.tsx`, `compose-draft-row.tsx`) |
| `sm` | 22px, 12px text | Label and tab chips in the reader (`label-chips.tsx`, `tab-chip-menu.tsx`) |
| `person` | 24px, 13px text | Recipient chips in To, Cc and Bcc |

Recipient chips (`apps/web/src/components/mail/recipient-chip.tsx`) follow Paper option 01 "Outline tag": a 16px avatar with one initial, the name in `ink-body`, and a remove button that appears on hover or focus (always shown on coarse pointers). Without `onRemove` the chip is read-only, as on a sent invite. The invite card (`invite-card.tsx`) lists its guests as these chips so the owner sees, and can trim, exactly who gets the calendar invite. Typed text becomes a chip on Enter only when `@avazal/schema/recipient`'s `RecipientLine` accepts it, the rule the server enforces on send, and names and lists parse with that package's `parseAddress` and `parseAddressList` (`apps/web/src/mail/addresses.ts` only adds the local-part name fallback). Single and stray quotes stay in the name as the server keeps them.

Read-only people (the participants line, message headers, member rows) follow option 03 "Inline, no chrome": an avatar and a name with no container (`participants-line.tsx`, `message-expanded.tsx`, `message-solo.tsx`, `member-row.tsx`).

### File chips

`packages/ui/src/components/file-chip.tsx` exports `FileChip` with `FileChip.Body` (the padded row; `render` an `<a>` to open the file), `FileChip.Icon` (`render` the 13px kind glyph), `FileChip.Name` (12 / 16 medium `ink-menu`, 200px max), `FileChip.Meta` (12 / 16 `ink-subtle` tabular: size or percent), `FileChip.Remove` (16px × in `ink-faint`) and `FileChip.Progress` (2px `brand` bar along the bottom edge, drawn with `scaleX`); parts in `components/file-chip/`, looks in `lib/file-chip-styles.ts`. The root is 24px, `rounded-sm`, `alpha-4` with a 1px `border-subtle` ring; `state` sets every part: `ready`, `uploading` (clips the bar) or `failed` (`destructive/5` fill, `destructive/30` ring, `destructive` glyph and meta). The stream's `SentFileChip` (`chat/sent-file-chip.tsx`, hover lift and the download swap) composes these parts (Paper "Charlie 2", "Avazal run", board 81). The composer does not: its attachments are 48px tiles (below).

### Avatars

`packages/ui/src/components/avatar.tsx` exports `Avatar` on Base UI Avatar, with each part in `components/avatar/` and the class tables in `lib/avatar-styles.ts`.

| Part | Renders | Notes |
| --- | --- | --- |
| `Avatar` | `span` | `size`: `16`, `18`, `20`, `24`, `28`, `36`, `40` or `72` (box plus initial type: 9 / 12, 10 / 12, 10 / 12, 11 / 14, 11 / 14, 14 / 20, 14 / 20 and the jumbo 72px tile). Medium weight, `rounded-full` unless the caller passes a radius, and the `avatar-edge` ring drawn over photo and initials alike. |
| `Avatar.Image` | `img` | Fills the root and inherits its radius. |
| `Avatar.Fallback` | `span` | `tone`: `rose`, `cobalt`, `leaf`, `gold`, `pink`, `teal` (`AVATAR_TONE`). `avatarToneFor(seed)` picks a tone from a stable hash. |
| `Avatar.Presence` | `span` | `status`: `live` (`success` fill), `approximate` (`panel` with a `success` ring), `away` (`panel` with an `ink-ghost` ring); a `rounded-tile` dot sized and placed by `className` (absolute corner offsets and an `outline` in the surface colour beside an avatar, or inline as an icon). |
| `Avatar.Stack` | `span` | Overlapping faces: `size={20}` (20px `rounded-item`, 4px overlap, 2px `panel` ring) or `size={56}` (56px `rounded-panel`, 10px overlap, 3px ring). |

`AVATAR_SIZE[size].letters` is the initial count: two at 28 and 40px, one elsewhere (`packages/ui/src/lib/initials.ts` takes it). App wrappers only map data onto these parts: `ContactAvatar` (`apps/web/src/contacts/contact-avatar.tsx`: name, address, photo, `owner` gets `teal`), `ChatAvatar` (`chat/chat-avatar.tsx`: a chat speaker, its squircle radius per size, or the emoji tile for apps), `PresenceAvatar` (`chat/presence-avatar.tsx`: a speaker plus the live presence dot), `MemberStack` (`chat/member-stack.tsx`) and `RailAvatar` (`shell/rail-avatar.tsx`: the owner at 30px with a presence child).

### People

The sidebar's People section is described under App shell. Clicking an avatar there opens the contact card.

Right side panels use `SidePanel` (`packages/ui/src/components/side-panel.tsx`, parts in `components/side-panel/`): `SidePanel` (`open`, `onClose`, `initialFocus`) is the 360px `raised` right sheet with `shadow-menu`, `rounded-panel` and the scrim backdrop; `SidePanel.Header` is the 48px `border` header, `SidePanel.Title` the 13px medium `ink` title, `SidePanel.Close label` the `<Kbd>esc</Kbd>` close button and `SidePanel.Description` the screen-reader description. `SheetContent` draws no close button of its own. The contact card (`apps/web/src/contacts/contact-card.tsx`) and the shortcuts sheet are side panels. The contact card has a 40px avatar beside the name, "Title · Company" and the address, then 13px fact lines (reply speed, last met, next meeting), `line` Pin and `quiet` Hide buttons at `mail-sm`, and 30px recent-thread rows that open the thread. While loading it renders placeholder data inside `SkeletonScope`.

### Record strip

`apps/web/src/components/settings/sending-health/record-strip.tsx`. One DNS record on one line: `rounded-control` bordered strip, monospace type (32px, faint), host and value, and a copy button for the value (`packages/ui/src/components/copy-button.tsx`, `inline` size). It wraps on narrow screens.

A fix (`apps/web/src/components/settings/sending-health/health-fix.tsx`) is a 12px instruction above its record strip. Rows with a fix open in place behind a caret; the first row that needs action starts open.

### Disclosure

`packages/ui/src/components/disclosure.tsx` on Base UI Collapsible. `DisclosurePanel` animates its height over 200ms `ease-emphasised` (none under reduced motion); carets rotate over 150ms. An `in_progress` task status spins (`SPIN`). Lane toggles such as "1 suppressed" use `DisclosureTrigger` with their own text (`health-item-row.tsx`).

### Progress

The warm-up meter (`apps/web/src/components/settings/sending-health/warm-up-row.tsx`) is a 248px block: a caption and an "N of M" count above a 4px `selected` track with an `ink-secondary` fill, drawn with `scaleX` so it never reflows.

Every thin progress bar is `ProgressTrack` (`packages/ui/src/components/progress-track.tsx`): it takes a 0–1 `value`, clamps it, and draws the fill with `scaleX` so it never reflows. Callers pass the track's height, radius and colour as `className` and the fill's colour and transition as `fillClassName`: the chat sync bar, the compose attachment upload bar and the warm-up meter use it. A bar with no track, such as the file chip's bottom edge, uses `progressScale` from `packages/ui/src/lib/progress-scale.ts` directly.

### Empty states

`packages/ui/src/components/empty-state.tsx` is the one compound for every empty, off, connect and status body (`variant="table"` is the message inside a contained table: 96px above and below, 15 / 22 medium `ink` title, 13 / 20 `ink-muted` copy, an 8px gap before a `line` action): `EmptyState` (with `variant`), `EmptyState.Icon`, `EmptyState.Content` (the title and description group), `EmptyState.Title` (`render` swaps the heading, such as `<h1>` on error pages), `EmptyState.Description` and `EmptyState.Actions`. The variant sets every part's look through context, so callers only compose.

| Variant | Look | Use |
|---|---|---|
| `boxed` | Dashed `border` box, `rounded-lg`, 13px title, 12px `ink-muted` description, action below | Settings pages, found times |
| `pane` | 400px centred block, 15 / 20 medium `ink` title, 13 / 18 `ink-faint` description, no box | Missing conversation, missing draft, empty reader, error pages |
| `list` | The pane block under a list with `pt-16 pb-10` and an optional 18px `ink-faint` glyph | Every empty chat home list and channel Files |
| `surface` | Centred in `flex-1`, 20px `ink-faint` glyph, 13 / 20 medium `ink-body` title, 12 / 16 `ink-faint` copy, action 10px below | Conversation tab bodies that are off or failed, Huddles off |
| `sheet` | 320px column, 4px gaps, 20px `ink-faint` glyph, `pt-2` 15 / 20 medium `ink` title, 13 / 20 `ink-muted` copy, action 10px below | The Todo sheet's empty, no match, couldn't load and not available states (T6) |
| `inline` | 56px list row, 13 / 20 `ink-secondary` title, 12 / 16 `ink-faint` line | Labels with no labels |
| `inbox` | 720px tall, 28px glyph, 14px title | Empty inbox pill (`mail/inbox-empty.tsx`) |
| `connect` | Centred frame (`p-8 pb-24`) around a left-aligned 340px column, 14px gaps: art (`ChatArt` 132 × 96, pulled 14px left), 13 / 20 medium `ink` title and 13 / 20 `ink-muted` copy 6px apart, then any body (a list, notes) and the actions (`pt-1`, 8px gap; 32px `rounded-md` buttons, brand or line) | Connect Gmail, Slack and Calendar, Finish in your browser, Slack not switched on, chat first sync (`sync-card.tsx`: `SyncBar` + percent, a `List density="card"` of 34px channel rows with Ready / Waiting and "You can start using Avazal now.", the free-plan note) and disconnected (`disconnected-card.tsx`: three `·` notes, Reconnect and Remove workspace) (Paper board 104–106) |

### Notices

`packages/ui/src/components/notice.tsx` exports `Notice` with `Notice.Icon`, `Notice.Text` and `Notice.Action`; each part is one file in `components/notice/`, looks in `lib/notice-styles.ts`. The variant on the root sets every part's look through context.

| Variant | Look | Use |
| --- | --- | --- |
| `strip` | 36px `fill-card` strip, `border` bottom line, `pl-6 pr-4`, 8px gap, `role="note"`; icon 14px `ink-faint`; text 12 / 16 `ink-muted` truncating; action 12 / 16 medium `ink-secondary` link, hover `ink`, a trailing ↗ at 10px `ink-faint` | Conversation notices (shared, pending, external DM) and read-only tabs (`conversation-notice.tsx`, `tabs/read-only-notice.tsx`) |
| `bar` | 52px `raised` bar with `shadow-card`, `rounded-lg`, `pl-4 pr-2.5`; text 13 / 16 `ink-muted`; action a `line` `mail` button | Thread bars: draft notices, Skipped, meeting invite (`draft-notice.tsx`, `skipped-bar.tsx`, `invite-card.tsx`) |
| `inline` | `panel` box with a `border` line, `rounded-lg`, `px-4 py-3`, wrapping; text 12 / 16 `ink-secondary` with the icon inside it; action a `line` `mail` button | Rescue notice in the reader (`rescue-notice.tsx`) |
| `pane` | Centred 13px `ink-faint` copy filling the reader | `ReaderNotice` (missing thread, sent or cancelled send, draft load error) |
| `card` | 56px `panel` card, `rounded-lg`, 1px inset `border` ring, `px-4`, 10px gap; icon 16px `icon`; `Notice.Text` holds `Notice.Title` (13 / 16 medium `ink-secondary`) and `Notice.Text` (12 / 16 `ink-subtle`); the action is a 30px `hairline-chip` button that pulls the right padding to 10px | Composer notices: sending paused (Reconnect), archived (Unarchive), admins only (`chat/composer/notices/`, Paper board 87) |

| `failure` | The quiet failure row (Paper "Charlie 2", "Avazal run", board 107): 440px (`max-w-full`), `fill-card` with a 1px inset `border-subtle` ring, `rounded-md`, `px-3 py-2.5`, 8px gap, items at the top, `role="alert"`; a 14px `destructive` warning circle 3px down; `Notice.Body` holds a 13 / 20 medium `ink-secondary` `Notice.Title` (what didn't load) over a 12 / 16 `ink-muted` `Notice.Text` (the reason), 2px apart; the action is a 30px `hairline-chip` `compact-lg` button (`px-3`, 13px medium `ink`, `rounded-control`) | Every load failure: `InlineError` (`errors/inline-error.tsx`: "Couldn't load {subject}" and the `AppError` reason, mail lists, settings, chat workspaces), the chat List tab, chat search; the caller places it (centred in the area, or under the header where the list's empty state would sit). The dialog failure line (row 8) is the same row without an action. |

`Notice.Icon` and `Notice.Action` take `render` for the real element: `<Notice.Icon render={<GlobeIcon />} />`, `<Notice.Action render={<LinkOutLabel to={id} />} />` for "Open in Slack ↗", `<Notice.Action render={<Link … />}>Channel details</Notice.Action>`. Without `render` the bar and inline actions are `Button variant="line" size="mail"`, the failure action is `Button variant="hairline-chip" size="compact-lg"` and the failure icon is the Phosphor warning circle. `Notice.Body` and `Notice.Title` only carry a look in `failure`.

### Dividers and fields

Small presentational parts in `packages/ui`:

- `Divider` (`components/divider.tsx`, parts in `components/divider/`): a row with `Divider.Label` and `Divider.Rule` (`flex-1` 1px line). `variant="quiet"` (default) is 40px `pt-4.5 pb-1.5`, 12 / 16 medium `ink-subtle`, `border-subtle` rule: the day divider; `variant="strong"` is 24px, 12 / 16 semibold `primary`, `primary` rules: the New line. Markers such as `data-day-divider` and `data-new-line` are passed by the caller. The thread pane's replies rule is the quiet variant at 30px with a `border` rule.
- `Dot` (`components/dot.tsx`): the 3px `rounded-2xs` `ink-subtle` separator.
- `QuoteBar` (`components/quote-bar.tsx`): the 3px `rounded-2xs` `line-strong` bar beside quotes and shared messages.
- `FieldGrid` (`components/field-grid.tsx`): `FieldGrid size="block" | "card"` with `FieldGrid.Field` (`span="column" | "full"`), `FieldGrid.Label` (12 / 16 medium `ink-faint`) and `FieldGrid.Value` (`render` takes the value element). `block` is 280px columns, `gap-x-8 gap-y-3`, 14 / 20 `ink` values; `card` 140px columns, `gap-x-6 gap-y-2`, 13 / 18 `ink-body`. Chat's `RichFieldGrid` (`chat/rich-field-grid.tsx`) maps rich-text fields onto it.

### Thread bars

`Notice variant="bar"` (see Notices). The 52px raised bar under a thread: Skipped and draft notices and the meeting invite card.

### Reader

Every reader (thread, scheduled send, new email) uses `apps/web/src/components/mail/reader-frame.tsx`: a 600px column centred in the panel (12px top, 40px right, 8px left padding, `scrollbar-gutter: stable both-edges` so the centre never moves), then the 40px footer.

- **Back row** (`reader-back-row.tsx`): 28px. "← <view>" in 13px medium `ink-muted` with an `Esc` tile (`text-3xs` `ink-subtle` on `chip`, `rounded-xs`), then "n of N" in 12px medium `ink-faint`, counted in the list's display order (`apps/web/src/mail/reader-position.ts`). 14px below it.
- **Subject** (`reader-subject.tsx`): 22 / 28 semibold `ink`, 20px below it.
- **Messages** (`thread-messages.tsx`): collapsed rows are 24px (`message-row.tsx`: 16px `rounded-xs` avatar, a 104px 13px medium `ink-muted` name, a 13px `ink-subtle` preview, a 12px `ink-subtle` date), joined by 1×8px `rail` segments (`message-rail.tsx`). More than five messages keep the first and the last three and fold the rest into a 28px `fill-fold` row inset 6px (`message-fold-row.tsx`). The expanded message (`message-expanded.tsx`, `message-solo.tsx`) has a 16px header and a 14 / 22 `ink-body` body indented 26px; paragraphs sit 12px apart (`text-blocks.tsx`). Attachments are 30px outline chips with a 0.5px `ring-line` border.
- **HTML email** (`email-html.ts`, `email-surface.ts`): plain email takes the app's tokens (`app`); designed email that declares dark support uses its own dark styles in dark (`native`); other designed email sits on the paper card, never inverted. When Avazal changed an email, the header shows a 12px `ink-faint` "Show original" / "Fit to theme" button by the date (`original-toggle.tsx`). A failed image never shows a broken icon (`email-missing-images.ts`): unsized ones are removed (plain email keeps their alt text as a one-line chip), ones under 48px keep an empty box, larger ones become a 6% fill with one line of alt text. The frame re-lays out whenever its column width changes (pane resize, window resize). Paper "Charlie 2", page "Email rendering · images + dark".
- **Draft card** (`draft-card.tsx`): `fill-card`, 0.5px `ring-line` border, `rounded-lg`. To and Cc rows are always shown, also while composing, and are the compose recipient rows (`reply-recipient-rows.tsx` over `recipient-row.tsx`): editable chips the reply is sent to exactly. Then the body at 14px padding, then Send. While focus is inside it, it becomes the compact composer: the recipient rows, the body, then "To <names>", attach and Send on one row.
- **Gaps** (`gap-chip.tsx`): an empty gap is `brand-text` with a dashed 50% underline offset 4px; a filled gap is plain body text.
- **Footer** (`reader-footer.tsx`, hints from `apps/web/src/mail/reader-hints.ts`): 40px, `fill-footer`, 0.5px `ring-line` top border, aligned to the column. Each hint is 16px key tiles (`chip`, 10px `ink-muted`) and a 12px `ink-faint` label; only actions that work in the current state are shown.
- **Couldn't load** (`thread-error-card.tsx`): a `fill-card` card with a warning icon, a 13px medium title, a 13px `ink-muted` line, then a `line` Try again and a `quiet` Open in Gmail.
- **New email** (`compose-form.tsx`): the same card with 40px From, To (Cc and Bcc on the right) and Subject rows (`compose-field.tsx`, 52px 12px labels), the body, then Send, quiet Send later, attach and delete.

### Files

The Files space follows Paper "Charlie 2", page "canvas", board "C1 · Capy file reader", matched pixel for pixel at 1440×900 in the desktop app against `/dev/files` (fixture in `apps/web/src/documents/files-fixtures.ts`).

- **Sidebar** (`files-sidebar.tsx`, `file-tree-row.tsx`): the `SIDEBAR_PANEL` card with 10px top and 8px side padding. A 28px header ("Files" 13 / 20 semibold `ink`, 24px New folder and New document buttons), the inline `SearchField` at 28px, then 26px rows: folders get a 10px bold caret in a 12px slot and a 15px folder icon in `icon`; files get a 16px Markdown icon in `ink-faint` indented to the folder icon, plus 16px per level. The open file is `selected` with `ink` text and icon. Empty folders start closed.
- **Header** (`document-header.tsx`): 44px with a `border-subtle` bottom line, 18px left and 12px right padding. A 16px Markdown icon, then the folder path in 13px `ink-faint` split by 10px `ink-ghost` carets and the file name in `ink`. On the right, the save or sync status in 12px `ink-faint`, then 28px buttons with 15px `icon` glyphs: Markdown source, Copy Markdown, Export Markdown and a More menu (Version history, Properties).
- **Document** (`documents.css`): a 660px column centred with `scrollbar-gutter: stable both-edges`, 40px below the header. Title 24 / 32 semibold `ink`, a following paragraph as a 13 / 20 `ink-muted` byline, sections 17 / 24 semibold `ink` 24px above (28px after the title block), subsections 15 / 22. Body 14 / 22 `ink-body`, 6px between blocks, bold in `ink`. Lists indent 24px with a 5px `ink-faint` dot or an `ink-faint` number in a 14px slot, 4px between items. Tasks are 14px boxes (`ink-subtle` 1.25px outline; checked fills `ink-faint` with a `panel` tick and fades the text to `ink-faint`). Inline code is Geist Mono 12 / 18 on `chip`. Links underline in `ink-faint`, 2px offset. Rules are a `border-subtle` line with 24px above and 20px below.
- **Opening** (`document-loading.tsx`): while a document loads, the same header (breadcrumb from the file tree, "Opening…" status, the header buttons, all inert) above the document column with `CanvasSkeleton`, so the column, header and buttons keep their boxes when the document arrives.

### Source mark

Content that lives in another app starts with that app's mark, and the mark is the way out (`components/shell/source-mark.tsx`, Paper "Charlie 2", page "Chat polish", board C4). It is a 20px `rounded-tile` button (28px beside a mail subject) with the mark in `ink-faint`; on hover or focus it takes an `alpha-4` fill, the mark switches to its brand colours (`source-slack-*`, `source-gmail`, fixed in both themes) and a tooltip names the target ("Open #design in Slack", "Open in Gmail"). Conversation headers render it first through `ConversationBar` (`chat-source-mark.tsx`, 28px); home screens (`HeaderBar size="sm"`) have no mark (Paper section 3), the thread pane header opens the thread, the message hover bar ends with it before More, and the mail reader puts the Gmail mark before the subject (`gmail-source-mark.tsx`). There are no separate "Open in" buttons in headers or tab rows. Unsent mail (scheduled sends) has no mark.

### Toasts

Mail toasts live in the panel, not the corner. They run on Sonner: `PanelToaster` in `packages/ui/src/components/sonner.tsx` is a second toaster (`id` "panel") placed absolutely at the bottom centre of the panel, 12px above its edge, with a collapsed stack of three that expands on hover (Paper "Toast 3"). Sonner owns ordering, timers, stacking and exit animation. `panelToasts` (`packages/ui/src/lib/panel-toasts.ts`) only keeps an undo registry on top: each toast can register an undo with an expiry, Z runs the newest one still live, and undoing dismisses that toast. `dismissThen(id, run)` builds an action handler that dismisses the toast and then runs the action. Every toast is the `Toast` compound (`packages/ui/src/components/toast.tsx`, parts in `components/toast/`, looks in `lib/toast-styles.ts`); the store wraps each body in the `Toast` frame: 480px wide, 36px high, `raised` fill, `shadow-toast` (a 0.5px inset `edge` and a 0 12px 32px -8px drop), `rounded-md`. Toasts behind the front one show only their frame. Collapsed, the toasts behind show only their frame (`shadow-toast-edge`, no drop, no content): the second 4px higher and 8px narrower on each side at 80%, the third 8px higher and 16px narrower at 50%. Hovered, the stack opens upward with 8px gaps and only the front toast keeps the drop; hovering pauses every timer. The frame pads `pr-1.5`, or `pr-1` when it holds a button (Paper "Charlie 2" R09). A body is `Toast.Body` (`role="status"`, or `variant="alert"` for failures) holding `Toast.Icon` (`render` the 15px glyph; `tone` `muted` for done, `ink` for reminders, `destructive` for failures), `Toast.Text` with a 13 / 16 medium `ink-secondary` `Toast.Title` and a truncated `ink-muted` `Toast.Detail` (`Toast.Lines title detail` composes the three and drops an empty detail), at most one `Toast.Action` (28px, `rounded-sm`, `px-2`, `pr-1.5` when it ends in a `<Kbd>`, 13 / 16 `ink-secondary`; hover `alpha-4`) and, for failures, a 28px `Toast.Dismiss`. `showActionToast({ id, title, detail, icon, onUndo, duration })` (`components/toast/show-action-toast.tsx`) is the undoable toast: check, title, detail, Undo Z, registered for Z. Chat uses it through `showChatNotice` (3s), `showChatFailure` (Retry and dismiss, stays) and `showChatReminder` (Open ↵, stays) in `apps/web/src/chat/chat-toasts.tsx`; mail's Done and Move toasts and chat's activity Done (`showActionToast`, 6s) and send toasts (`send-toast.tsx`) share the stack. `/dev/chat` (any state but design) has a `toasts` button that fires every kind. Errors and app-wide notices still use the default `Toaster` (bottom right). Toasts are overlays and never push layout.

### Keycap

`packages/ui/src/components/kbd.tsx`. One keycap everywhere a key is shown on a neutral surface: menus, tooltips, toasts (Z, ↵), the rail's ⌘-hold hints, the reader footer and back row, the command menu's esc (Paper "Charlie 2", page "Avazal run", R01–R09). `<Kbd>` is 18px tall with an 18px minimum width, 5px side padding, `rounded-tile`, `key` fill, `shadow-key` (0.5px `key-edge` and a 1px `key-inset` bottom line), 11 / 12 medium `ink-muted`, tabular figures. The family shares the key glyphs in `packages/ui/src/lib/key-glyphs.ts` (`keyGlyphs`, `chordGlyphs`, `keySpeech`): `KbdKeys` renders keymap sequences as keycaps with a spoken label,, and `KbdChord` prints one chord such as `mod+enter` as ⌘↵ or Ctrl ↵. Variants: `default`, `inline` (current-colour tint inside filled buttons such as the `DialogFooter` confirm), `brand` (a tile on `brand` surfaces), `brand-tile` (the 16px `brand-key` tile inside a filled button that drops its fill and turns `disabled-key` when the button is disabled: the composer Send and Share snippet) and `brand-label` (bare 11px `brand-key-foreground` text on `brand` buttons, `disabled-key` when the button is disabled). Row action tiles inside the Done chip keep their own 14px tile.

### Menus and dialogs

Every menu, popover, hover bar and selection toolbar uses one recipe (Paper "Charlie 2", page "Floating surfaces", F4). `packages/ui/src/lib/popup.ts` is the one source. `POPUP` (bordered `popover`) is only for the alert dialog; everything that floats over content is `MENU_SURFACE` or `FLOATING_SURFACE`, which share the `menu` fill and `shadow-dropdown`: `MENU_SURFACE` (`rounded-lg` 10px, 4px padding), `FLOATING_BAR` (32px bar, `rounded-lg`, 3px padding) with `FLOATING_BAR_BUTTON` (26px, `rounded-control`, 14px `icon` glyph, `menu-selected` on hover, `alpha-8` when pressed or open), `FLOATING_BAR_LABEL_BUTTON` (the same with a word, such as Reply on the message hover bar) and `FLOATING_BAR_DIVIDER` (14px `border-subtle`), `MENU_ITEM` (30px row, left-aligned text, 8px side padding, `rounded-control` 7px, 9px gap, 13 / 20 `ink-menu`, 14px `icon` glyphs; a menu has icons on every row or on none, `menu-selected` when highlighted, selected or while its submenu is open), `MENU_LABEL` (sentence-case 24px group label: 12 / 16 medium `ink-subtle`, 8px sides, never caps), `MENU_NOTE` (12 / 16 `ink-faint` line at the top of a menu), `MENU_FOOTNOTE` (12 / 16 `ink-subtle` line at the bottom, such as "Pauses Avazal and Slack together."), `MENU_FIELD` (the 34px field at the top of a menu: Find a tab, the status field; `fill-fold` with a 1px inset `border` ring, `rounded-md`, 10px left and 8px right padding, `ink-faint` glyph), `MENU_HINT` (trailing 12 / 16 `ink-subtle` text such as a time or an address), `MENU_ICON`, `MENU_MARK` (a 16px slot for tab marks and avatars), `MENU_CARET` (12px `ink-subtle`) and `MENU_SEPARATOR` (1px `border-subtle`, 4px around; destructive rows come last, after one). The ⌘K palette and Browse channels use the palette set from the same file: `PALETTE_PANEL`, `PALETTE_GROUP` (cmdk group headings), `PALETTE_ITEM` (36px `MENU_ITEM` with 10px sides and 14px text), `PALETTE_NAME`, `PALETTE_SELECTED_NAME` and `PALETTE_HINT`. `DropdownMenuContent`, `DropdownMenuSubContent`, every `DropdownMenu*Item` and the Select popup (`select-content.tsx`) apply these themselves, so callers pass only a width. `DropdownMenuLabel` renders a group label inside `DropdownMenuGroup`, and `DropdownMenuShortcut` renders a trailing flat `chip` keycap. Right-click menus are `ContextMenu` with `DropdownMenuContent` inside (`sidebar-channel-menu.tsx`). Submenu triggers end in `MENU_CARET` and stay highlighted while open (the account switcher in `apps/web/src/components/mail/account-switcher.tsx`). Open state for the Move menu, the tab overflow menu and the account menu lives in the mail UI `overlay` (`move`, `account`, `accounts`) or, for the tab menu, `tabs/tab-menu.ts`, so they block shortcuts and dev scenes can open them.

`SCRIM_BACKDROP` (`popup.ts`) swaps a dialog or sheet's overlay for the `scrim` fill; add it to the popup's classes.

`DialogFrame` (`packages/ui/src/components/dialog-frame.tsx`, parts in `components/dialog-frame/`, looks in `lib/dialog-frame-styles.ts`) is the shared dialog frame from `docs/design/dialogs-spec.md` (Paper "Charlie 2", page "Avazal run", section 8): `DialogFrame` takes `open`, `onClose` and `width` (`confirm` 400, `form` 480, `picker` 520, `details` 600) and renders a `menu` popup, `rounded-panel`, `shadow-dialog`, 20px padding and 16px gaps over `SCRIM_BACKDROP`. Compose `DialogFrame.Header` (row, 12px gap, top-aligned) holding `DialogFrame.Heading` (column, 4px gap) with `DialogFrame.Title` (15 / 20 semibold `ink`) and `DialogFrame.Description` (13 / 20 `ink-muted`), then `DialogFrame.Close` (the 14px `ink-faint` ×, hover `ink`, 28px hit area). `DialogFrame.Failure` (`DialogFailure`: `title`, `reason`) is the quiet failure row: `fill-card`, 1px inset `border-subtle` ring, `rounded-md`, `px-3 py-2.5`, 8px gap, a 14px `destructive` alert glyph, a 13 / 20 medium `ink-secondary` title and a 12 / 16 `ink-muted` reason, `role="alert"`. `DialogFrame.Note` is the 12 / 16 `ink-subtle` line under the content ("Only in Avazal · changes save as you make them"). Used by the chat dialogs through `ChatDialog` (`chat/chat-dialog.tsx`) and directly by Notifications and channel details. Confirm dialogs omit the close button. `pending` blocks Escape and scrim dismissal. `DialogFooter` (`components/dialog-frame/dialog-footer.tsx`) provides a left slot, Cancel and a 30px brand or destructive primary with its ⌘↵ keycap; pending disables both buttons and hides the keycap. `RecipientField` (`components/recipient-field.tsx`) is the shared wrapping 36px To field for Forward, New message and Add people.

Every other dialog composes `DialogFrame` directly: send time (the `confirm` frame narrowed to its old 304px, with the calendar and a 32px Time field), invite (`form`), add link and file properties in Files (`form`, 32px `TextField` and `SelectField`, Archive as a `quiet` button in the footer's left slot, the source note as `DialogFrame.Note`) and version history (`details`, a fixed 320px list of revisions that renders placeholder rows in `SkeletonScope` while loading, and a revision preview whose reader box is a fixed 45vh with Back to versions and Restore this version in `DialogFooter`). Field errors are the shared `FieldInfo` line; save and load failures are `DialogFrame.Failure`. Forms in a frame keep a hidden submit button so Enter submits, since the footer buttons are `type="button"`. `TextField` and `SelectField` take `size` (`lg` by default, `default` for the 32px dialog field).

`OptionSelect` (`settings/scheduling/option-select.tsx`) takes `look`: `outline` (default, the 30px settings select) or `pill` (`SelectTrigger variant="pill"`: the `Pill variant="filter"` box at 13 / 16 medium `ink`, a 10px `ink-muted` caret, `alpha-8` while open, and a 180px popup): chat Default reminder time.

`SuggestionMenu` (`packages/ui/src/components/suggestion-menu.tsx`, parts in `components/suggestion-menu/`, looks in `lib/suggestion-menu-styles.ts`) is the typed-trigger menu that stays on the text field (focus never moves): the root is `MENU_SURFACE` capped at 400px, `SuggestionMenu.List` the scrolling `listbox`, `SuggestionMenu.Label` a `MENU_LABEL` group label, `SuggestionMenu.Item` a 32px `MENU_ITEM` `option` (`highlighted`, `onChoose` on mouse down, `onHighlight` on hover; the highlighted row scrolls into view), `SuggestionMenu.Lead` the 18px lead slot, `SuggestionMenu.Name` the truncating name with the typed part (`match`) in semibold `ink` and the whole name `ink` on the highlighted row, `SuggestionMenu.Detail` a `MENU_HINT`, `SuggestionMenu.Separator`, `SuggestionMenu.Empty` (13 / 20 `ink-faint` line) and `SuggestionMenu.Footer` (36px, `border-subtle` top rule) of `SuggestionMenu.Key`s (a `<Kbd>` and its 12 / 16 `ink-subtle` label). The chat composer's @, # and : menus use it.

The account menu (`apps/web/src/components/mail/sidebar-user.tsx`) follows Paper "Account menu B". It opens above the user row, inset 8px and 284px wide so it lines up with the row's pressed background (the row keeps its box and draws the pressed state in `::before`). Settings (⌘,), Keyboard shortcuts (?) and Switch account, then Sign out. There is no address header: the user row already shows it. Switch account opens a 256px submenu: one row per account (16px avatar, the address, a check on the current one), then Add account and, with two or more accounts, Sign out of all accounts. Number keys still switch accounts.

The rail account menu (chat `components/chat/status/account-menu.tsx`, mail and calendar `mail-account-menu.tsx`) follows R02–03: 280px, header with a 36px owner avatar, the name and the workspace; in chat a status field (`status-field.tsx`, calendar glyph for calendar statuses, a clear button when set), the Active row (`active-row.tsx`: `presence` dot and a `sm` switch with a `menu` thumb; when away the dot is hollow, the label `ink-faint`, and hovering shows the "Away in Slack" card), Pause notifications (`pause-menu.tsx`, every duration with its end time, Custom… opens the time picker, footnote names the provider) or, while paused, "Notifications paused" with an end-time `chip` that reopens the durations. Then Edit profile, Preferences (⌘, keycap, opens Settings) and Sign out with the address as a hint. Icons come from `components/shell/account-menu-icons.tsx`. Confirmations use `packages/ui/src/components/dialog/confirm-dialog.tsx`, whose `tone` (`brand` by default, or `destructive`) goes straight to `DialogFooter`; `cancelLabel` changes only the Cancel text (Slack confirm objects); the button stays the footer's `quiet` Cancel.

The command menu is app-wide. ⌘K (Ctrl+K off the Mac, also while typing) opens one menu in mail, chat, calendar and settings (Paper "Charlie 2", page "Avazal run", R08). `AppCommandMenu` (`apps/web/src/components/shell/app-command-menu.tsx`) is mounted once in `routes/_authed.tsx` and the dev layout, and renders `CommandMenu` (`command-menu.tsx`): a 600px `menu` dialog 140px from the top, `rounded-palette`, `shadow-palette`, the scrim backdrop; a 52px input row (16px search glyph in `ink-faint`, 15 / 20 `ink` text, `ink-subtle` placeholder "Jump to a conversation or run a command", `brand` caret, a `<Kbd>esc</Kbd>`) over a `border-subtle` rule; 36px rows (`command-menu-row.tsx`: 8px radius, 10px sides and gap, a 15px `icon` glyph or a 16px `rounded-tile` avatar, the 14px `ink-menu` name, an `Badge variant="dot"` for unread conversations, the 12px `ink-subtle` kind or key, and a `<Kbd>↵</Kbd>` on the highlighted row, which is `menu-selected` with a medium `ink` name); and, only when nothing is typed, a 36px footer of `ink-subtle` hints. ↵ opens the highlighted row; ⌘↵ (Ctrl+↵ off the Mac) adds a place (a conversation, a mail thread, a recent place: any item with a `tab`) to the strip as a new tab without leaving the current one, through `openInNewTab` in `tab-store.ts`; commands run as usual. With nothing typed it shows Recent (the last five chat conversations and mail threads, `recent-places.ts`, filled with the live row when the space has it), Go to and Actions. Typed, `commandMenuView` (`command-menu-view.ts`) ranks one list by prefix, then word start (`packages/schema/src/match.ts`), shows the matched part semibold `ink` and the rest `ink-muted`, labels the groups only when both places and commands match, and ends with "Search messages for …" (⇧↵ from any row) when the space can search. Nothing matching shows "No conversation or command called that." with the search row selected. Its open state and query live in `apps/web/src/command-menu/command-menu-state.ts`, which the mail keymap's `menu.toggle` and `menu.close` also use. Each space adds its groups while mounted with `useCommandSource` (`command-sources.ts`); groups with the same heading merge, and a group can be `places` and shown only while browsing or searching. Global: Go to Slack, Calendar and Email (⌘1 to ⌘3 on desktop, in rail order), Settings, Toggle theme, and every settings section when typed. Mail adds its actions and its threads (typed), chat adds Activity, Threads, Later, Drafts & sent, Huddles, New message and its conversations (typed), calendar adds New event, Go to today and the three views, and mail, calendar and settings show Keyboard shortcuts.

### Tooltips

`packages/ui/src/components/tooltip.tsx` (Paper "Charlie 2", page "Avazal run", R01 and R02–03). A 28px minimum `raised` tile, `rounded-md`, `shadow-tooltip` (0.5px `edge` and a soft drop), 10px sides and a 5px right side when it ends in a keycap, 8px gaps. The name is 12 / 16 medium `ink`; a detail such as "4 unread" is a `font-normal text-ink-muted` span; the shortcut is a `<Kbd>`. Multi-line tooltips (`save-later-button.tsx`, `reaction-pills.tsx`) pass `flex-col items-start`.

### Video player

`VideoPlayer` (`packages/ui/src/components/video-player.tsx`, parts in `components/video-player/`, state in `lib/media-store.ts`, actions in `lib/media-actions.ts`, keys in `lib/video-player-keys.ts`, looks in `lib/video-player-styles.ts`, context `{ state: { controls }, actions, meta: { store, container, label } }` in `lib/video-player-context.ts`) is the one player for inline chat video, the lightbox and file preview (Paper "Charlie 2", page "Avazal run", boards 111–116; values in `docs/design/video-player-spec.md`). It is a thin layer over `<video>`: a store reads the element's events and parts select narrow slices with `useSyncExternalStore`; the scrub fill is written to `--fill` and `--buffer` from `requestAnimationFrame` (only while the controls show) and drawn with `scale-x`, so playback does not re-render React. Parts: `VideoPlayer` (root, `@container/player`, `data-controls` while the pointer is over it and not idle for 2s or paused, keys only while focus is inside), `.Media`, `.Surface` (the press-to-toggle area and the 48px `media-scrim` badge, spinner after 300ms of waiting), `.Bar` (bottom scrim gradient, fades 150ms), `.Scrub` (16px slider, 3px track that grows to 5px with a 12px thumb and a time tooltip on the tooltip surface), `.Row`, `.Play`, `.Time`, `.Spacer`, `.Speed` (the shared `DropdownMenu` portalled into the player so it shows in fullscreen, 128px, "Speed" label, check on the current rate), `.Volume` (mute button with a 36 × 112 hover popover holding a vertical slider), `.Expand`, `.Fullscreen`, `.Button` (28px `rounded-sm` `media-ink` button with a shared tooltip portalled into the player) and `.Announcer` (live region for play, pause, mute, speed and seeks). Chrome on video uses `media-scrim` and `media-ink` in both themes and a 2px inset `media-ink` 70% focus ring (`MEDIA_FOCUS`), the one exception to `FOCUS_RING`. Below 320px of player width Speed and the volume popover drop; below 240px Time shows the current time only. `DropdownMenuContent` and `TooltipContent` take `container` for this.

`Lightbox` (`packages/ui/src/components/lightbox.tsx`, parts in `components/lightbox/`) is the whole-window media view: `Lightbox` (Base UI dialog, a `media-backdrop` overlay with `backdrop-blur-md` in both themes; Esc while something is fullscreen leaves fullscreen first), `.Header` (48px `panel` with a `border` rule, 84px left padding on desktop for the window controls), `.Title` (13 / 20 medium `ink` name over a 12 / 16 `ink-subtle` meta line), `.Count` ("2 of 5" in `ink-faint`), `.Close`, `.Stage` (64px sides, 57px top and bottom; a press outside the media closes the lightbox) and `.Step` (36px `media-scrim` previous and next, hidden at the ends).

Chat composes them in `apps/web/src/components/chat/video/`: the poster (`video-poster.tsx`: thumb, `PlayBadge`, duration pill, Download and Open in Slack on hover) loads no player code until the pointer enters or play is pressed; `inline-video-player.tsx` and `stage-video-player.tsx` are the lazy chunk; `video-host.tsx` moves the same `<video>` into the lightbox so playback never restarts; `media-lightbox.tsx` adds Go to message, Download and Open in Slack; failures use `MediaFailure` (`components/chat/media-failure.tsx`, shared with `ImageUnavailable`: `fill-card`, 20px glyph, 13 / 20 medium `ink-body` title, 12 / 16 `ink-faint` note, 30px `line` action). Two or more media files use `ImageGrid` with `VideoTile`s and open the lightbox. Preview every state at `/dev/chat?conversation=chcv_c0video`.

### Popovers

`packages/ui/src/components/popover.tsx` wraps Base UI's popover with `POPUP` and `POPUP_MOTION`, aligned to the trigger's end with a 6px offset. Use it for small forms anchored to a button, like Find free times (`apps/web/src/calendar/find-times-form.tsx`): a 320px body, 13px semibold title and 12px muted description, the form, then results.

### App shell

Every signed-in page is the sidebar (300px everywhere, `app-sidebar-style.ts`) plus one panel. The sidebar starts with the 48px app rail (`components/shell/app-rail.tsx`: logo, Chat, Calendar and Email as 34px `rounded-md` tiles (`rail-link.tsx`; hover `alpha-4`, active the `ACTIVE_TAB` look) with a `Badge variant="ringed-dot"` on a space you're not in that has unread, a `RailTooltip` (`rail-tooltip.tsx`: right side, 10px past the rail, 400ms) naming the space, its unread count and, on desktop, its ⌘ keycap; then `+` (`rail-plus-button.tsx`), a 34px theme button and the 30px `rounded-md` account avatar at the foot, which carries `RailPresence` (`chat/rail-presence.tsx`: 10px `presence` dot, hollow `ink-faint` when away, a 13px `ink-ghost` z badge when paused), Paper "Charlie 2" R01), followed by the space's own 252px panel. Like Slack, the rail sits on the page background and the product panel and the content panel form one inset: the product panel (`SIDEBAR_PANEL` in `app-sidebar-style.ts`) is `fill-card` with a `border-thin` `border` outline and left `rounded-panel` corners, and while it is open the content panel (`AppPanel`, `SettingsFrame`) visually hides its left border and corners beneath the sidebar and drops its shadow (`PANEL_JOINED`) so the two read as one container split by a hairline. The content clip keeps equal circular radii and equal 0.5px border widths on all four sides: it extends left by `--radius-panel`, with matching padding minus the border width and a transparent left border. This preserves content alignment while avoiding Chromium’s macOS synthesized-mask blanking under GPU tile pressure (crbug.com/560371172). Their tops and bottoms line up below the tab bar: mail (`mail-sidebar.tsx`, header is the account email menu `account-title-menu.tsx`), calendar (`calendar-sidebar.tsx`: New event, mini month, calendars) or chat. The account menu lives on the rail avatar (`mail-account-menu.tsx`, items in `account-menu-items.tsx`); there is no profile row. Then one panel (`apps/web/src/components/shell/app-panel.tsx`). The 44px tab bar (`components/tabs/tab-bar.tsx`) sits above the panel on the page background, level with the sidebar's top row, like Capy. There is no list column: the panel shows the list when nothing is open and the reader when a thread is open.

Sidebar (`apps/web/src/components/mail/mail-sidebar.tsx`, 300px): the logo mark, search and the sidebar toggle, then nav rows (New email, Inbox, Calendar, Drafts, Scheduled, and Possibly not spam while rescue has mail). Rows are 28px with an 8px gap, 8px padding and 14px icons drawn from Paper (`nav-icons.tsx`, `SIDEBAR_ITEM` in `packages/ui/src/lib/list-styles.ts`). Inactive rows are `ink-muted`, the active row is `selected` with `ink`. Counts are plain 11px `ink-faint` text: Inbox shows Needs reply, Drafts shows drafts. Below a divider, People lists the senders of Needs reply threads (`apps/web/src/mail/sidebar-people.ts`): a 16px `rounded-xs` avatar, the name (`font-strong` and `ink` when unread, `font-book` and `ink-muted` when read), an unread count pill (`sidebar-count.tsx`) and the latest time (`personTime`: the clock today, the weekday this week). The user row at the bottom is a 24px avatar, the name, the plan badge and the address.

Tab bar: one strip for every space. Mail, calendar and chat all render `TabBar` (`apps/web/src/components/tabs/tab-bar.tsx`) with their own home tab, new-tab button and pane toggle (no More button; its actions live in the All tabs and right-click menus); mail and calendar go through `MailTabBar` (`components/mail/mail-tab-bar.tsx`) and chat through `ChatTabBar`. Open tabs are one list shared by every space (`apps/web/src/tabs/`: `tab-model.ts` holds the tab kinds and the pure open, close, replace, step and fit rules, `tab-store.ts` persists up to 24 in `localStorage`, `use-open-tab.ts` opens any kind, `use-tab-actions.ts` closes one, the others or all), so a thread, a section (Drafts, Scheduled, Possibly not spam, Calendar) and a Slack conversation sit side by side wherever you are. `useTabView` (`components/tabs/tab-view.tsx`) is the only place that knows how each kind looks and links: its mark (envelope for a mail thread, section icon, # or lock, person avatar), title, target and unread indicator. Indicators come from TanStack Query state, one rule for every source (`tabs/tab-indicator.ts`): chat rows from the sidebar queries (`use-chat-unread.ts`; a count for DMs and mentions, a dot for other unread, nothing when muted), mail threads from the freshest cached row (`use-unread-threads.ts`; a dot). The chat home tab shows the unread Activity count. Every tab is one tile (Paper "Charlie 2", page "Avazal run", R04–07), whatever it points at. Strip tabs, including the new email and scheduled-send tabs (`components/mail/draft-tabs.tsx`), render through `StripTab` (`strip-tab.tsx`); the home tabs (`chat-home-tab.tsx`, `inbox-home-tab.tsx`) are links with the same `TAB` classes. Both draw `TabFace` (`tab-face.tsx`: the 16px mark slot with a 14px glyph or a 16px `rounded-tile` avatar, then the title) and `TabSlot` (`tab-slot.tsx`: one 18px right slot), with classes in `tab-styles.ts`. A tab is a 32px `rounded-md` tile, 192px wide (`w-48`), shrinking evenly to a 104px floor, 10px left and 8px right padding, 8px gap, 13 / 20 regular `ink-secondary`; idle is `tab` (4%), hover `tab-hover`, active `tab-active` (9%) with a 1px inset `tab-edge` ring and `ink` title and mark. A tab whose `TabView.indicator` is set is unread: its title turns medium (and `ink` for a count) and its slot shows a `Badge variant="count"` (DMs and mentions) or an `Badge variant="dot"` (plain unread). The close button takes the same slot on hover, focus and the active tab, so nothing moves. There are no separators. The active tab is the same width so opening one never resizes the rest. Titles fade out (`fade-end`, mirrored for RTL) instead of ending in an ellipsis. The close button shows on the active tab and on hover or focus; middle-click also closes. The strip never scrolls and never shows part of a tab: it measures its width, shows as many whole tabs as fit at the floor (`tabCapacity`, `shownRange`), keeps the leading tabs while the active one is among them and otherwise slides so the active tab is the last shown, and hides the rest (still in the DOM for the desktop shortcuts). When tabs are hidden a "+N" tile (`TAB_OVERFLOW`: 32px, at least 48px wide, idle `tab` fill, 12 / 16 `ink-muted`, an `Badge variant="dot"` when a hidden tab is unread) opens All tabs (`tab-overflow-menu.tsx`, 320px, open state in `tabs/tab-menu.ts`): a Find a tab field with the open count, tabs grouped under Chat, Mail and Calendar labels (`menuTabs` in `tab-model.ts` puts the chat home, Activity with its unread count and no close, first under Chat, and the open count includes it) with one trailing slot (count, dot, or a check on the active tab; close on hover), then Close other tabs (⌥⌘W), Close all tabs and Reopen closed tab (⇧⌘T). Right-clicking a tab (`tab-context-menu.tsx`, 240px, no icons) offers Close tab, Close other tabs, Close tabs to the right, Copy link ("Link copied" toast) and Mark as read when the tab is unread. Closed tabs are remembered in `tabs/closed-tabs.ts` for reopening. `tabCapacity` reserves the 28px new-tab button and the 48px overflow tile. With no room for one whole tab, the active tab alone shrinks below the floor. Closing a tab with the mouse freezes tab widths until the pointer leaves the bar, so the next close button lands under the cursor. The new email tab keeps its natural width and sits after the open tabs, so every new tab appears on the right. Opening a thread from the list (click or Enter) adds its tab last, so existing tabs never move; past 24 the oldest drops off. Moving with j/k or `e` in the reader swaps the current tab to the next thread instead of opening another (`replaceTabOnOpen`). Esc and the back link close the thread's tab and return to the list; clicking the home tab keeps it open. h and l move to the previous and next tab, sections included and on the calendar too, with the home tab as the leftmost stop. Closing the active tab, in any space, opens its right neighbour, else its left, whatever kind it is; with none left the space goes home (the list, the inbox or chat Activity). On the right sit the view's count text (`view-meta.tsx`, "7 drafts") or, in a thread, the tab chip that opens the Move menu (`tab-chip-menu.tsx`), in a fixed 128px slot so tabs never resize when it changes.

### Desktop window

The macOS app (`apps/desktop`) renders these same screens. Its main process stamps `data-desktop` on `<html>`, which turns on the `desktop:` variant and the `titlebar` utility (`apps/web/src/styles/globals.css`). Any header that touches the top edge of the window takes `titlebar`, so it drags the window while its buttons, links and tabs stay clickable. Like Capy, the desktop app has a 44px title strip across the whole window: the tab bar (`tab-bar.tsx`) and the settings top bar take `titlebar-strip`, which fixes them to the top edge, and start with `TitlebarNav` (`titlebar-nav.tsx`), which clears the traffic lights and holds back and forward. The nav is as wide as the sidebar, so tabs line up with the panel. The sidebar container starts below the strip (`--titlebar-height`) and the panel takes `desktop:pt-11`. Back and forward are 28px ghost buttons with 14px chevrons, `icon` when there is somewhere to go and `ink-ghost` when not (`tabs/use-history-moves.ts`). "Restart to update" (`update-button.tsx`) is a plain 28px ghost button: a 14px download glyph and 13 / 20 medium `ink` text, never `brand`. On the web nothing changes. Tab shortcuts live in `use-desktop-tab-keys.ts` and act on the strip's tabs (`data-tab-strip`, `data-tab-close`, `data-tab-new`): ⌘T new tab, ⌘W close, ⌥⌘W close other tabs (also on the web, where the browser leaves it free), ⌘⇧T reopen, ⌘1–8 pick a tab and ⌘9 the last, ⌃Tab or ⌘⇧[ ] step, ⌘[ ] back and forward.

### Inbox list

Pills (`apps/web/src/components/mail/filter-pills.tsx`): All, Needs reply, Waiting, Updates, Other, then labels, in a 40px row. A pill is a 26px `rounded-md` `tab` tile, 6px apart, with a 7px dot (tabs are 2px-radius squares, labels are round), a 12px medium label and count. The active pill matches the active tab: `tab-active` with a `tab-edge` ring, `ink` and `ink-faint`. Inactive pills are `ink-muted` and `ink-subtle`. The active sidebar item uses the same `tab-active` tile and ring, and the focused list row is `alpha-4` with a `tab-edge` ring, all `rounded-md`.

Rows (the `threadRowFor` variants on `MailRow`, see List) are one 36px line: the 7px tab square, an 18px `rounded-tile` avatar, a 160px sender, the 13px medium subject then the `ink-faint` preview, a chip, and a 56px time. Unread is shown only by a 600 sender and `ink` subject and sender. Chips follow `apps/web/src/mail/row-chip.ts` (`row-chip.tsx`). The focused row is `alpha-4` with a `tab-edge` ring and swaps its time for row actions (`done-actions.tsx`: Done with an E tile, and Open in a tab). Day labels (`thread-list-heading.tsx`, `dayLabel`) are 12px medium `ink-faint`, 40px tall (28px for the first) and bottom-aligned. The Waiting pill groups rows into Overdue (`attention`) and Waiting. The list virtualises with per-item heights (`apps/web/src/mail/virtual-rows.ts`). An empty pill shows `inbox-empty.tsx`: a 28px check, a 14px title and chips to the other non-empty pills.

The Move menu (`tab-chip-menu.tsx`) is 232px on the floating surface: a "Move to" note, Needs reply, Updates and Other (sender overrides, with 1 to 3 shortcuts and a check on the current one), a divider, Done (E) and a "Learns from your moves" note.

### Side pane

`apps/web/src/components/mail/reader-side-pane.tsx`. A 360px pane (400px from `2xl`, hidden below `xl`) beside the reader, toggled with `mod+\`. A 40px strip holds the pane's tab and a close button. Calendar is the only tab today (`apps/web/src/calendar/thread-day-pane.tsx`): a 48px day header with a faint relative label and arrows, a strip of 44px day cells (`day-strip.tsx`), the day column with offered times, and an "In draft" footer of 22px time chips (`draft-times-footer.tsx`).

### Calendar page

`apps/web/src/calendar/calendar-screen.tsx`, routed as `/calendar?view=day|week|month&date=YYYY-MM-DD` (the old `week` param still works). The 48px header (`calendar-header.tsx`, `HeaderBar size="lg"`) holds the title ("October 2026 – Week 43" for weeks), Today, arrows, then Find free times, the calendar filter and a Day/Week/Month switch (`calendar-view-switch.tsx`: a 28px `alpha-4` track with a raised `panel` segment). Today's date sits in an 18px brand pill and gets a 1px brand now line (`now-line.tsx`). Day view is the week grid with one column. Month view (`month-view.tsx`) is a 6×7 grid of cells showing up to three events plus "+N more". Clicking a cell opens that day.

### Chat

`apps/web/src/components/chat/`, routed as `/chat?conversation=&thread=&view=threads&tab=`, previewed at `/dev/chat?state=design|types|paging|backfilling|image-error|loading|empty|unavailable|syncing|disconnected` (fixtures from `packages/testing/src/chat-boards.ts`). Reference boards: Paper file "Charlie 2", page "Avazal wrap" (S1 to S3, V1 to V4, V11, P12, D8, D10).

- **Shell.** A 300px sidebar holds the shared app rail (`chat-rail.tsx` wraps `shell/app-rail.tsx` with presence and the status menu) and the 252px chat sidebar (`chat-sidebar.tsx`, nav rows in `chat-sidebar-nav.tsx`) with a `border-subtle` left line (Paper "Charlie 2", page "Avazal run", section 2; full values in `docs/design/sidebar-spec.md`). Nav rows are New message, Activity, Threads, Drafts & sent and Later (Paper master shell); Files lives only on each channel's Files tab and Huddles opens from ⌘K. Sidebar rows are `SidebarItem`s. Every count and the first-sync spinner sit in one 18px `SidebarItem.Slot variant="count"` at the end of the row, so they centre under the New message `C` keycap and never move the row; empty slots still render. Counts are plain 11 / 14 `ink-faint`, not badges. Unread channels are `font-semibold` `ink`, muted rows 60%, pending shares `ink-subtle` with "Pending" in the slot. DMs show a 16px avatar, `font-book` names and a 28px time lane that clips ("Oct…"). Right-clicking a channel (`sidebar-channel-menu.tsx`, 260px) offers Channel details, Copy link, Mark as read (Esc, unread only), Mute (opens Slack) and Leave channel. The Channels + button opens Create a channel directly. Browse channels remains in the workspace menu. Browse channels (`browse-channels-dialog.tsx`, `browse-channel-row.tsx`) is the ⌘K palette at 560px: `PALETTE_PANEL`, `PALETTE_GROUP` headings Not joined / Joined / Archived, 36px `PALETTE_ITEM`s with name, one-line `ink-faint` purpose and member count, and a fixed 64px trailing slot (Join chip with `<Kbd>↵</Kbd>` on the highlighted unjoined row, a check on joined rows) so counts line up; the `CommandMenuFooter` takes the hints and a quiet "+ Create channel". Connection states: with no workspace the head is a 34px `brand` "Connect Slack" button over placeholder rows and the panel is `EmptyState variant="connect"` with `ChatArt` ("Chat", `<Kbd variant="brand">⌘↵</Kbd>`); while a desktop link is out (`chat/connect-pending.ts`) the head reads "Waiting for Slack…" with a spinner and the panel "Finish in your browser" with Reopen Slack and Cancel; during first sync a 3px bar and "Syncing 38%" sit under the head and unsynced rows go `ink-subtle`; when disconnected a `fill-fold` card ("Slack disconnected · Reading works. Sending is paused." and a 28px `brand` Reconnect) sits under the head and composers become "Reconnect Slack to send". The tab bar (`chat-tab-bar.tsx`) is the shared `TabBar` with an Activity or Threads home tab and a New message button.
- **Conversation chrome.** Paper "Charlie 2", page "Avazal run", section 4; values and ownership in `docs/design/conversation-spec.md`. `ConversationBar` (`conversation-bar.tsx`, parts in `conversation-bar/`) is the one 44px title row for every channel, DM, group DM and self DM: the root draws the 28px source mark, then the caller composes `ConversationBar.Title` (16px kind glyph or 20px avatar as its first child, `ConversationBar.Name` 15 / 20 semibold `ink`, then badges), `ConversationBar.Topic` (13 / 20 `ink-faint`, `flex-1 basis-0`, so it truncates first), any end items, `ConversationBar.Bell` (reads the mute state) and `ConversationBar.More` or the conversation's menu (`CONVERSATION_BAR_BUTTON`: `IconButton` `toolbar` `lg`; `alpha-8` while open). The variants are `headers/channel-header.tsx`, `dm-header.tsx`, `group-dm-header.tsx` and `self-dm-header.tsx`, picked by kind from `CONVERSATION_HEADER` (`conversation-header.tsx`). It is an `@container/conversation-bar`; under 512px `MemberStack` (`member-stack.tsx`, 28px `shadow-line` pill: three 20px faces in `Avatar.Stack` plus the count) drops to the count. Every overlapping avatar group uses `Avatar.Stack` (see Avatars). External orgs use one `OrgBadge` (`org-badge.tsx`: `md` 20px in headers, `sm` 16px in the sidebar, member rows, pickers and profiles; org tile + medium `ink-secondary` name on `alpha-4` with a `border` ring). Under the 36px tab row (`tabs/conversation-tab.tsx`, `Tabs variant="underline" size="md"`: 13 / 16 medium, 20px gaps, `shadow-underline` on the active tab; bookmark chips `tabs/bookmark-chip.ts`) sits at most one `Notice variant="strip"` (see Notices): shared, pending and external DM notices come from `conversationNotice` (`apps/web/src/chat/conversation-notice.ts`) through `conversation-notice.tsx`, and read-only tabs use `tabs/read-only-notice.tsx`. Never yellow, never a banner inside the header. Tab bodies that are empty, off or failed use `EmptyState variant="surface"` (20px `ink-faint` glyph, 13 / 20 medium `ink-body` title, 12 / 16 `ink-faint` copy, optional 28px `line` action such as `SurfaceLinkOut`). Home screens keep their own 32px `HomeHeader` and `HeaderNote`.
- **Messages.** The `Message` compound (`message.tsx`, parts in `message/`; Paper "Charlie 2", page "Chat polish", C17 variant A, applied across C1 and C10–C16): 24px side padding, 6px vertical, a 36px `rounded-md` avatar (20px in search and saved cards), a 10px gap to the text, a 15/22 bold name in `text-message`, a 12px `ink-subtle` 12-hour clock ("9:12 AM", `chatClock`) and an `APP` badge for apps. Message text is `text-message` (15/22) in `ink-body`; content inside cards and tables stays at `text-label`. Day dividers and the New line are `Divider` (`packages/ui`): `quiet` for days, `strong` for New in `primary` blue (Paper board 45, variant C). Reaction pills share `reactionPill` (`reaction-pill.ts`): 24px, 12px semibold; your own reaction is foreground (`ink` text on `ink/10` with an `ink/25` ring), others `ink-muted` on `alpha-4` with a `border` ring. Code is a `raised` block, 7px radius, mono 12/18, under a 16px header with the language in 11px mono `ink-subtle` and an 11px Copy button (`code-block.tsx`). It highlights with `@pierre/highlights`, loaded lazily on first use, and stays plain mono when the language is unknown or loading fails. Snippet files use the same block at a height reserved from the file size (`snippet-file.tsx`). Follow-ups from the same person within five minutes drop the avatar and header and show a 10px `ink-subtle` short time ("9:45") in the 36px avatar gutter on hover (`stream-items.ts`, `message/follow-up-message.tsx`). `/me` messages read "Name text" in italic `ink-secondary`; block messages show "(edited)" in the header. Inline code is a `chip` tile, `rounded-item`, mono 12/18 in `ink-menu`; bold is `font-bold` `ink`, strike `ink-faint`, underline offset 3px. Everything that opens somewhere else is an inline pill (`inline-pill.tsx`, `rich/rich-inline.tsx`): 22px tall, `rounded-sm`, 4px left and 6px right padding, `alpha-4` fill with a `border-subtle` ring (hover or open `alpha-8` and `line-strong`), a 13px Phosphor bold icon in `icon`, a 14/18 medium label in `ink` and a 13/18 `ink-subtle` detail. Links get a globe, the written label (or host and path for a bare URL, `link-label.ts`) and the host in `ink-subtle`; dates a calendar and Slack's format in the viewer's time zone (`slack-date.ts`); colours a 10px swatch and the mono hex. Mentions are not pills: `@Name`, `@group`, `#channel`, `@here`, `@channel` and `@everyone` follow Slack as plain text in the message size, `mentionClass(tone)` (`packages/ui/src/lib/mention.ts`: `rounded-tile`, 3px sides) in `mention` on `mention-surface`, or `attention` on `attention-surface` when it includes you (you, a group you're in, the broadcasts); the composer's tokens use the same class, so a mention looks the same before and after sending. Links to an Avazal email thread or calendar event (`chat/cross-link.ts` parses them) are pills with an envelope or calendar glyph, the subject or event title and "7 messages" or "Mon 2:00 PM"; they open in the chat side pane (`linked-pane.tsx`, `?linked=`) and show an "Open in side pane ↵" tooltip. Hovering or focusing a person mention for 400ms opens the 300px mention card (`mention-card.tsx` on `PreviewCard`, `packages/ui/src/components/preview-card.tsx`): face with presence, title, status, local time, Message and a ⋯ menu with Email, Copy email and View profile. The user group popover is 240px with "@handle · N members" and a "you" tag on your row. Tables (`blocks/table-block.tsx`) are a `raised` card with a `border-subtle` ring: a 32px `alpha-4` header in 12px medium `ink-subtle`, 38px rows in `text-label` with hairline dividers and an `alpha-4` hover, no column rules, numbers right-aligned in tabular figures, and a footer with "Show N more" and the row count. Emoji-only messages use `text-jumbo` (32/36). Lists draw their own `ink-muted` markers (1., a., i. and •, ◦, ▪) and indent 20px a level. Reactions are 24px round pills in 12px semibold: `alpha-4` with a `border` ring, yours `brand/15` with a `brand/40` ring and `brand-text` count. Thread summaries show up to three 20px faces, the reply count in 13px semibold `brand-text` and "Last reply today at 10:02 AM". Files that aren't images or snippets are 24px chips in one wrapping row (`file-chips.tsx` of `SentFileChip` on the shared `FileChip`, Paper "Charlie 2", page "Chat polish", C8 #3 with C9's icons): `alpha-4` fill, `border-subtle` ring, a 13px Phosphor bold icon tinted by type (`file-kind.tsx`: `file-pdf-foreground`, `file-csv-foreground`, `file-image-foreground`, else `icon`), the 12px medium name capped at 200px and the size in `ink-subtle`. Hover lifts the chip to `alpha-8` with a `border` ring and swaps the size for a ghost download button in the same space, so nothing moves; the chip itself opens the file. Code blocks show a ghost copy icon only on hover, which turns into a `success` tick for 1.5s after copying (`code-block.tsx`); unfurls are 480px outline cards (`unfurl-card.tsx`) with a 228px preview, a 64px thumb on the right when there is no large image, and a `media-scrim` play badge on video. Legacy attachments (`legacy-card.tsx`) put the pretext above the card, a 3px data-coloured bar on its left edge, an author line, mrkdwn fields (short ones inline, long ones full width), a 150px image or a 64px thumb, and a footer with its icon and "Today at 10:02". Attachment blocks render inside the same card under their source line. Shared messages are a quote with a 16px avatar, "in #channel · day" and a View message link. System events are pills under the text column (`system-row.tsx`, Paper C16): a 24px `rounded-sm` pill with an `alpha-4` fill and `border-subtle` ring, a 14px `icon` glyph, the person in medium `ink-body` and the action in `ink-subtle`, then the 11px clock outside the pill. Consecutive joins and leaves fold into one pill (`stream-items.ts`, `membershipSummary` in `system-text.ts`) with up to three 16px faces: "Sarah Kim left", "Maya and Daniel joined", "Maya, Daniel and 3 others joined", "Charlie and Priya joined, 1 left". Hovering it lists everyone with when they joined or left. Tombstones use the same pill reading "This message was deleted." A provider (`message/message-provider.tsx`) exposes `{ state: { message, target, bar, editing, overlay, threadOpen }, actions: { api, setOverlay, closeOverlay, startEditing, stopEditing, hover }, meta: { speaker, conversation, own } }` over `message-actions-context.tsx` and the message UI store, and the parts (`Message.Row`, `Avatar`, `Gutter`, `Content`, `Header`, `Author`, `Time`, `Edited`, `ActionsLinkOut`, `Broadcast`, `Body` with `tone="quiet"` for thread replies, `Thread`, `HoverBar`) compose the variants `StreamMessage`, `FollowUpMessage`, `ThreadRootMessage`, `ThreadReplyMessage` and `DeletedMessage`. The hover bar's More menu is the `MessageMenu` compound (`message-menu.tsx`, parts in `message-menu/`): one item per action (`MarkUnread`, `Remind`, `CopyLink`, `CopyText`, `Pin`, `OpenInProvider`, `Edit`, `Delete`) reading the message from context; an item's `shortcut` is a `data-shortcut` key the menu runs on keydown. Rich text renders blocks and inlines from tag registries (`rich/rich-block.tsx`, `rich/rich-inline.tsx`, one component per tag in `rich/`).
- **Agent status.** `components/chat/agent-status/`, full table in `docs/design/agent-status-spec.md` (Paper "Charlie 2", "Avazal run", section 15). A 28px `chip` pill closes the thread, with an 18px avatar, 13 / 18 `ink-secondary` text and a 12px `RingSpinner`. The channel shows a 24px line under the root, with the `agent-shimmer` utility on its text. Neutral colours only.
- **Hover bar.** `message/message-hover-bar.tsx`, values in `docs/design/message-spec.md` (Paper "Charlie 2", "Message hover toolbar"). A 36px `MESSAGE_BAR` of 28px icon-only `MESSAGE_BAR_BUTTON` slots with 16px glyphs and no gaps: Add reaction, Reply, Forward, Save, Open in Slack, More. Every slot has a `MessageBarTooltip` with its key.
- **App content.** `apps/web/src/chat/app-content/` decodes Block Kit into `AppBlock`s (`slack-blocks.ts`, `slack-elements.ts`, `slack-table.ts`, `markdown.ts`) rendered by `app-blocks.tsx` through the `BLOCK` registry in `blocks/block-view.tsx` (one component per kind in `blocks/`; controls through `CONTROL` in `controls/control-view.tsx`) (Paper "Charlie 2", page "Slack message types", boards 2 and 3). 13px semibold headings, 12px semibold `ink-muted` field labels beside 13px `ink` values, a 600px `border-subtle` divider, context images at 12px, section accessories on the right of a 600px row (72px image, button, overflow, select). Buttons are 26px (primary `action-primary`, danger `action-danger`, default `shadow-line`, url buttons end in ↗). Selects, pickers and multi-select chips are 26px `SURFACE_CONTROL` faces (`controls/select-control.tsx`, `controls/picker-control.tsx`); overflow menus and selects open on `POPUP` with `MENU_ITEM` rows. Tables use the T4 dense grid (`blocks/table-block.tsx`): a `rounded-md` ring, an `alpha-4` header, column hairlines, 12px text, mono right-aligned numbers, 28px rows and an "N of M rows · Expand" footer past six rows. rich_text and markdown blocks render through `RichTextView`; video and call blocks use `ATTACHMENT_CARD`; remote files use `FileCard`. Our own app's actions run inline (`block-actions.tsx`): pending buttons dim to 60% with a spinner, a failure shows "<App> didn't respond. Try again." in `destructive`, and confirm objects open `ConfirmDialog`. Other apps' actions open the message in the provider, and "Actions open in <provider> ↗" shows in the header. Message text shows only when every block is unknown. Unknown blocks fall back to a 36px outline row.
- **Composer.** The `Composer` compound (`chat/composer/composer.tsx`, full table in `docs/design/composer-spec.md`, Composition): parts (`Frame`, `Card`, `Body`, `Header`, `Scheduled`, `Input`, `Attachments`, `Toolbar`, `Plus`, `Emoji`, `Mention`, `More`, `Spacer`, `Waiting`, `Submit`, `Schedule`, `Suggestions`, `AlsoSend`, `EditCard`, `Footer`, `Hint`, `Cancel`, `Save`, `Snippet`) read one `{ state, actions, meta }` context filled by `ConversationComposerProvider` (channel and thread: drafts, typing, outbox, schedule, snippet), `EditComposerProvider` or `ForwardComposerProvider`, all on `useComposerEngine`. The variants are `ChannelComposer`, `ThreadComposer`, `EditComposer` and the forward dialog's note. Paper "Charlie 2", "Avazal run", section 7, boards 77–87, typography updated by approved board `2EME-0`: a native-system 14 / 20 editor, one toolbar row (no formatting bar; formatting is keyboard only), `SuggestionMenu` for @ # :, 48px attachment tiles, the brand split Send button and `Notice variant="card"` for can't-post states.
- **Composer attachments.** `Composer.Attachments` (`chat/composer/composer-attachments.tsx`, parts in `chat/composer/attachments/`; Paper "Charlie 2", "Composer attachments", CA2, Option B "48 slim") sits between the editor and the toolbar: one `px-2 pb-1` row, 6px gap, no wrapping, scrolling sideways under a 40px `raised` fade, so the card is 124px with one line of text. Images and video are 48px `rounded-md` tiles with a 1px `border-subtle` inset ring and the local preview (`chat/composer/probe-preview.ts`: an object URL, or a poster frame and duration grabbed from the video); video adds a 14px `media-scrim` pill with a filled play glyph and the duration. Anything without a decodable preview (restored drafts, HEIC) is a 176 × 48 file card (152 when the row is 352px or narrower): `alpha-4`, a 32px `chip` kind tile with the 16px `file-*-foreground` glyph, the name 12/16 medium `ink-menu` and "PDF · 4.9 KB" in `ink-muted`. Uploading shows a percent and a 2px bar (`media-ink` on a scrim for media, `ink-secondary` on `alpha-8` for files); failed shows Retry with a `destructive/30` ring. Hover is a `line-strong` ring (files also `alpha-8`) and an 18px `media-scrim` remove ×; focus is a 2px inset `ring`, arrows move between tiles, Backspace or Delete removes, Enter opens a lightbox. Send waits beside "Waiting for N uploads" or "Retry or remove N files".
- **People and mentions.** Every person in the stream links to `ProfilePane` through `MemberLink` (`member-link.tsx`, the `profileSearch` link with a hover underline and focus ring): author names and avatars, @mentions, thread faces, names in the reaction tooltip, system-row subjects and member list rows. `MemberName` shows a `skeleton-text` placeholder while an unknown member resolves (it asks the server once, batched, through `member-resolver.ts`) and never "Unknown". #channel mentions open the channel; @usergroup mentions open a `POPUP` listing members as `MENU_ITEM` rows; @here, @channel and @everyone stay plain. `ProfilePane` adds the org label and External for Slack Connect people, and Deactivated account, Guest or Workspace admin. Timestamps copy the message link, "(edited)" and emoji show their time and name on hover.
- **History.** The stream loads the newest 50 messages and pages older ones in 100 at a time as the reader scrolls within 1200px of the top (`use-older-messages.ts`, `message-window.ts`). The history edge (`history-edge.tsx`) offers Load earlier messages while older history remains, disables it during the request, and shows provider backfill progress when applicable. Once history is exhausted it shows the conversation intro. `use-stick-to-bottom.ts` holds the first visible message in place as pages land, skipping the edge, day dividers and the New line, which move.
- **Images.** Inline images keep their reserved box when they fail (`use-image-load.ts`, `image-unavailable.tsx`): a 16px broken-image glyph in `icon`, "Image unavailable" in 12px `ink-faint`, and a `line` Try again where the image is not inside a link. 64px thumbnails show the glyph alone. A file thumbnail falls back to the full image before failing. The block is `MediaFailure` (`media-failure.tsx`), shared with video failures.
- **Video.** See Video player under Components.
- **Unread.** The New line marks the first unread message; once read it fades out but keeps its row until you leave, so nothing moves. While it is above the viewport and unseen, the Jump pill (`jump-to-unread.tsx`: 32px `brand` pill, `primary-foreground` 13px "N new messages since …", a `brand-key` divider and "Mark as read" with an `Esc` `Kbd variant="brand"`) floats 12px below the tab row; the conversation is marked read only once the reader has seen the New line and reached the bottom, or pressed Mark read.
- **Side panes.** `SidePane` (`packages/ui/src/components/side-pane.tsx`) composes `SidePane.Header` (`HeaderBar size="pane"`) and `SidePane.Body`: 380px, an inset left border, a 44px ruled header and an independently scrolling body. Scrollbars take no content width: profile photos remain 340px square and file previews 340 × 300. Wrap the pane and its sibling content in `SidePane.Layout`. Below `lg`, an open pane fills the available width and hides its sibling content without unmounting it; closing returns to that content. Profile photos remain capped at 340px. Profile metadata reserves three 20px rows with 4px gaps, so presence loading does not move the time or actions. Full values and parked linked-object tabs are in `docs/design/side-panes-spec.md`.
- **Activity.** `HomeTabs` underline tabs (All, DMs, Mentions, Threads; no filters or + tab), then day groups of 36px `List.Row`s: a 6px `brand` `List.Mark`, 16px avatar, 120px name, 130px place, the preview, a 290px action lane and a 64px 12-hour time. The whole row is a `List.RowLink`. Hovering a row shows Mark as read (unread only) and ✓ Done (`activity-done-button.tsx`, both `Button` `hairline` `compact-xs`). Done is stored per account (`chat_activity_done`, `PUT`/`DELETE /v1/chat/activity/done`, `use-activity-done.tsx` with an optimistic cache) and hides that message's activity up to the moment it was marked done, on the server and in the list; the panel toast "Done · <name>" carries Undo (Z).
- **Dialogs.** Chat dialogs use `DialogFrame`, `DialogFooter` and `DialogFrame.Failure` (see Menus and dialogs). Channel details keeps a 600 × 560 frame across tabs. Notifications (`chat/prefs/notifications-dialog.tsx`, `?prefs=notifications`) has Desktop notifications and Default reminder time; its provider owns permission and optimistic saved preferences. The account menu opens Notifications. Theme, message density, names, sort and sidebar options live at `/settings/appearance` (`settings/appearance/`), using the existing Settings rows and controls.
- **States.** Connect, first sync and disconnected use `EmptyState variant="connect"` (boards 104–106); load failures use `Notice variant="failure"` (107). When no provider can connect, the connect card says Slack is not available yet and connect entry points hide. Sending paused, archived and posting-restricted conversations use one 56px `Notice variant="card"`, in that order, inside a slot as tall as the idle composer and typing line. See `docs/design/states-spec.md`.



### Home screens

Chat home screens compose one set of primitives (full table with values in `docs/design/home-screens-spec.md`, Composition):

- **Layout.** `HomeScreen` (`chat/home/home-screen.tsx`), then a header: `HeaderBar size="sm"` holding `HomeTabs` (`chat/home/home-tabs.tsx`: `Tabs variant="underline" size="sm"`) of `HomeTab`s (`chat/home/home-tab.tsx`: a `Tabs.Tab` on a `ChatLink` with an optional `Tabs.Count` that keeps its slot at 0) plus trailing children, or `HeaderBar.Title` with `HeaderBar.Note` and `HeaderActions` (bell and `HeaderMoreButton`; `chat/header-actions.tsx`, `header-more-button.tsx`, `IconButton` `faint` `xs`). Both are 32px with 24px left padding and a bottom `border` line. Then `HomeBody` (`chat/home/home-body.tsx`): the scroll container (`px-1.5 pt-2 pb-4`, stable gutter, so lists start 8px under the tabs), `SkeletonScope` while loading, the empty state in place of the children and a footer that always shows.
- **Lists.** Every home list is a `List` (see List under Components): day groups are `List.Group`, rows are `List.Row` with a `List.RowLink` to what they open, lanes are `List.Mark`, `List.Lane`, `List.Text`, `List.Meta`, and hover actions sit in a fixed-width `List.Actions` slot that fades in (`opacity`, so nothing moves; `reveal="always"` for app buttons and Join). Later is the one `comfortable` list. Tabular lists use `DataTable` (`packages/ui/src/components/data-table.tsx`): column definitions with a width class and a cell renderer, a 32px `ink-subtle` header, `List.Row` rows with 16px gaps and hover-only actions.
- **Toolbars.** `Toolbar` and `ToolbarSpacer` (`packages/ui/src/components/toolbar.tsx`). `SearchField` (`packages/ui/src/components/search-field.tsx`: `SearchField` with `SearchField.Icon` (`render` the glyph) and `SearchField.Input` (`onValue`); trailing children such as a `<Kbd>`) is the inline 30px field and, with `variant="header"`, the 48px search header. Every pill and toolbar button is a `Pill` (see Pills); `FilterPill`, `TogglePill`, `SortMenu` and `FilterMenu` live in `chat/home/`.
- **Spinners.** `RingSpinner` (`packages/ui/src/components/ring-spinner.tsx`): a `line-strong` track with a `currentColor` quarter arc on a 16-unit box, `size` and `strokeWidth` set per use (12px / 2 for sync rows and history loading). The video player keeps its own spinner geometry.
- **Notes.** `List.Footnote` (`packages/ui/src/components/list/list-footnote.tsx`): the 44px info line under a list; children are the 16px glyph, `List.FootnoteText` and an optional trailing "Open in Slack ↗" or "Only in Avazal".

### Skeletons

`packages/ui/src/components/ui/skeleton-scope.tsx` paints the real tree. Its `display: contents` wrapper remains mounted after loading so descendants retain identity, focus and local state. Text gets `skeleton-text` and blocks get `skeleton-block` (`apps/web/src/styles/globals.css`): one flat `alpha-4` fill, no shimmer, and text bars half a line tall centred on the line (10px on a 20px line, 8px on 16px), as Paper board 109 draws them. A loading state renders the loaded component with placeholder data, for example `PLACEHOLDER_HEALTH` in `apps/web/src/settings/health-placeholder.ts`, the default rows in `settings-query-state.tsx`, `List.Skeleton` with placeholder rows, and the conversation header while the sidebar resolves (`conversation-header-skeleton.tsx`: the real `ChannelHeader` over `PLACEHOLDER_CONVERSATION`). Cold message streams and threads use a quiet `MessageLoading` status within their stable frame instead of invented message rows. Inside a loaded stream, the space the virtualizer has not rendered yet (a fast scrollbar drag outrunning the rows) is painted by `skeleton-rows` in `VirtualRows`: a 32px avatar, a name bar and a text bar per 56px row in the same `alpha-4` fill, so the stream is never blank. The history edge provides a load-earlier control and provider backfill progress. Paper board 110 records these runtime corrections and board 109 points to it; see `docs/design/states-spec.md`. The chat sidebar shows the R17 placeholder rows (`sidebar-placeholder.tsx`) whenever there is no workspace yet, loading included. Never build a separate `animate-pulse` tree, and never put a spinner in a list; spinners are only for work the user started (sending, uploading, syncing).

## Utilities

Non-visual helpers have one home each in `packages/ui`. Features never reimplement them.

- **Time labels.** `packages/ui/src/lib/time-label.ts`: `clock` (h:mm), `clock12` (h:mm a), `clock24` (HH:mm), `weekday` (Tue), `weekdayName` (Tuesday), `dayMonth` (20 Oct), `weekdayDate` (Tue 20 Oct), `weekdayClock` (Tue 4:12 PM), `shortDate` (12 Dec 2025), `fullDate` (20 October 2026), `longDate` and `dayLabel` (Today, Yesterday, Tomorrow, then Monday 19th October, with the year outside this year), `dayKey`, `weekStamp` (clock today, weekday this week, then the date; takes a `StampStyle` for mail's h:mm and MMM d), `ago` (just now, 5 min ago, 2 hours ago), `timeUntil` (In 5 min, In 2 hours, null after today), `shortAge` (17m, 4h), `daysBetween` and `dayRange` (6th – 14th October). Zone-aware primitives stay in `format-date.ts` (`formatIn`, `formatLocalDay` for calendar `LocalDate`s, `sameDayIn`, `dayOffset`, `nearDay`). Feature wording is a thin wrapper over these: `mail/mail-time.ts` (row, list, person, reader and typical-reply stamps), `chat/chat-time.ts` (stamp, reply stamp, activity time, day groups), `chat/saved-time.ts`, `mail/schedule-label.ts`.
- **Plurals.** `packages/ui/src/lib/plural.ts`: `plural(3, "reply", "replies")` is "3 replies"; the plural form defaults to the singular plus s. `pluralForm` returns the word alone. Phrases that change more than the noun ("a day", "A new email needs a reply") stay written out.
- **Clipboard.** `packages/ui/src/lib/copy-text.ts` (`copyText`) is the one clipboard write; `useCopy` (`hooks/use-copy.ts`) adds the copied state for `CopyButton`, and a refused copy logs and shows the error toast "Couldn't copy". Chat copies go through `copyWithNotice` in `apps/web/src/chat/chat-toasts.tsx`, which shows the Link copied style notice, or, when the clipboard refuses, logs and shows one `showChatFailure` "Couldn't copy" with Retry under the same id. It never rejects, so a copy inside a mutation is reported once.
- **Keys.** `packages/ui/src/hooks/use-keymap.ts` (`useKeymap(keymap, { capture, enabled, ignore, stop })`) is the one window keydown listener. A keymap is a chord map (`{ "mod+k": run }`, matched with `keyToken`) or a handler that returns true when it used the key; a used key is `preventDefault`ed, and `stop` also stops propagation. `packages/ui/src/lib/key-chord.ts` holds `keyToken`, `isTypingIn` and the testable `keyListener`; `useShortcut` is built on it as a one-chord map (`t`, `mod+s`), so Shift and Alt variants never fire it; plain keys wait while typing and, for single characters, inside a menu, listbox or dialog. `isMac` lives in `lib/platform.ts`. The app keymaps stay as data: `mail/keymap.ts`, `chat/chat-keymap.ts`, `chat/chat-commands.ts`, `lib/tab-keys.ts`. `handledElsewhere` (`lib/owns-its-keys.ts`) skips keys already used or owned by an open menu, listbox or alert dialog. Glyphs live in `lib/key-glyphs.ts`.
- **Element size.** `packages/ui/src/lib/observe-resize.ts` (`observeResize(targets, onResize)` returns the stop function) wraps every `ResizeObserver`: the tab strip, the mail virtual rows and email frame, and chat's stick-to-bottom scroller.

## Previewing

Every settings state has a dev route with fixtures. `/dev/sending-health?state=design` matches Paper screen 15. `/dev/mail?state=design` renders the v1 dataset at Wednesday 21 October 2026, 10:15, and the `scene` param (`row-focus`, `move-menu`, `gap-filled`, `reply-typing`, `done-toast`) drives the store to a designed moment. The other states are `verifying`, `healthy`, `held`, `loading` and `empty`. `/dev/labels`, `/dev/drafts`, `/dev/mail` and `/dev/calendar` cover the rest. The mail and calendar previews seed People and a fixture week of events (`apps/web/src/components/dev/use-fixture-sidebar-data.ts`) and never hit the API. Dev routes 404 in production.

Chat app avatars (`chat-avatar.tsx`) resolve workspace emoji and aliases using the chat directory; unknown or failed icons use `ContactAvatar` initials. Shortcode text must not overflow avatar tiles (Paper `24AG-0`).
