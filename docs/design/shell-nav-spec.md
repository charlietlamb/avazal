# Shell and navigation spec

Source: Paper file "Charlie 2", page "Avazal run", section 1 "Shell and navigation". Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. The main board of each R0x is the chosen design; the rows under it are its states. Every value below was read with `get_jsx` from the boards (dark only), then mapped to a token in `packages/ui/src/styles/theme.css`. Light values are the token's `:root` value. Build each board from the shared primitives listed first; do not add parallel versions.

Decisions the boards carry:

- Brand is logo blue `#1200FF` (`brand`), never purple. Count badges and unread dots are `brand`, never `unread`.
- The notification text is `ink`. The titlebar Update button is `brand`.
- One keycap everywhere: `<Kbd>`, including the command menu's `esc` and `↵`.
- Every menu (All tabs, tab right-click, account, pause) uses sentence-case group labels and shared keycaps. Follow [Menu anatomy](#menu-anatomy-used-by-r0203-r0506-r08) for shipped geometry.
- The older v3a2 board (`9A37-2`) drew 32px rows and 32px tabs. Keep the 40px strip in full-app boards, but use the shipped [desktop tab recipe](#r0407--tab-bar-tab-menus-titlebar) and shared menu rows below.

## Shared primitives (phase 1, done)

| Primitive | Path | API |
|---|---|---|
| Keycap | `packages/ui/src/components/kbd.tsx` | `<Kbd>` (default `variant="default"`), all `kbd` props pass through (`aria-hidden`, `className`). `variant="inline"` only inside filled buttons (`DialogFooter`), `brand` and `brand-label` (`KbdChord`) only on `brand` buttons. |
| Key sequences | `packages/ui/src/components/kbd.tsx` | `<KbdKeys keys={[keysFor(command)]} />` renders keymap sequences as keycaps with an sr-only spoken label. |
| Menu classes | `packages/ui/src/lib/popup.ts` | `MENU_SURFACE`, `MENU_ITEM`, `MENU_LABEL`, `MENU_NOTE`, `MENU_FIELD`, `MENU_HINT`, `MENU_ICON`, `MENU_MARK`, `MENU_CARET`, `MENU_SEPARATOR`. |
| Menu components | `packages/ui/src/components/overlays/dropdown-menu.tsx` | `DropdownMenuContent` and `DropdownMenuSubContent` apply `MENU_SURFACE` (pass only a width). `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuSubTrigger` apply `MENU_ITEM` (the sub trigger ends in `MENU_CARET`). `DropdownMenuLabel` (must sit inside `DropdownMenuGroup`). `DropdownMenuShortcut` renders a trailing `<Kbd>` with `ml-auto`. `DropdownMenuSeparator`. |
| Right-click menu | `packages/ui/src/components/overlays/context-menu.tsx` | `<ContextMenu><ContextMenuTrigger className="contents">…</ContextMenuTrigger><DropdownMenuContent>…</DropdownMenuContent></ContextMenu>` (pattern in `sidebar-channel-menu.tsx`). |
| Command list | `packages/ui/src/components/ui/dialog/command.tsx` | `CommandItem` uses `MENU_ITEM` (`data-selected` highlights), group headings use the `MENU_LABEL` look, `CommandShortcut` is 12 / 16 `ink-subtle`. |
| Tooltip | `packages/ui/src/components/overlays/tooltip.tsx` | `TooltipContent`: 28px min, `raised`, `shadow-tooltip`, 12 / 16 medium `ink`, 8px gap, right padding drops to 5px when the last child is a `kbd`. Detail text: `<span className="font-normal text-ink-muted">`. |
| Count badge | `packages/ui/src/components/badge/badge.tsx` | `<Badge variant="count">{n}</Badge>`: 16px tall, min 18px wide, 5px sides, round, `brand`, 11 / 12 semibold `primary-foreground`, tabular. |
| Unread dot | `packages/ui/src/components/badge/badge.tsx` | `<Badge variant="dot" />` 6px `brand`; `<Badge variant="ringed-dot" />` 7px with a 2px `background` ring (rail). |
| Tab tile | `apps/web/src/components/tabs/tab-styles.ts` | `TAB`, `ACTIVE_TAB`, `UNREAD_TAB`, `TAB_LINK`, `TAB_TITLE`, `TAB_MARK`, `ACTIVE_TAB_MARK`, `TAB_OVERFLOW`. |
| Tab face | `apps/web/src/components/tabs/tab-face.tsx` | `<TabFace active mark title />`: 16px mark slot then the fading title. |
| Tab slot | `apps/web/src/components/tabs/strip/tab-slot.tsx` | `<TabSlot active indicator close={{ label, onClose }} />`: one 18px slot. `indicator` shows; `close` replaces it on hover, focus and when active. Omit `close` for home tabs. |
| Tab indicator | `apps/web/src/components/tabs/tab-view.tsx` | `TabView.indicator: TabIndicator \| null`, `TabIndicator = { kind: "count"; count } \| { kind: "dot" }`. A non-null indicator also makes the title medium (`UNREAD_TAB`). |
| Saved workspace tabs | `apps/web/src/tabs/store/tab-store.ts`, `apps/web/src/routes/_authed/chat.tsx` | A successful workspace read removes tabs for workspaces no longer available. Mail, calendar and connected workspace tabs remain. Obsolete workspace links recover to Chat Activity. Failed workspace reads preserve saved tabs. |
| Strip capacity | `apps/web/src/tabs/bar/tab-layout.ts` | `tabCapacity(width, count)` over the strip's own measured width (it is `flex-1`; the trailing controls are `shrink-0`). Reserves the 28px new-tab button and the 48px `+N` tile; `slotsBesideMenu(width)`. |
| Toast frame | `packages/ui/src/components/toast/toast.tsx` (`Toast`) | 480 × 36, `raised`, `shadow-toast`, `rounded-md`, `pl-3 pr-1`, 10px gap. |

### Tokens added or changed

| Token | Light | Dark | Paper value |
|---|---|---|---|
| `tab` | 4% slate | 4% white (was 3.5%) | `#FFFFFF0B` idle tab, +N tile |
| `tab-hover` (new) | 6% slate | 7% white | `#FFFFFF12` hovered tab |
| `tab-active` | `panel` | 7% white | `#FFFFFF12` active tab and active sidebar row |
| `tab-edge` | 12% slate | 12% white (was 8%) | `#FFFFFF1F` active ring (rail `#FFFFFF14`) |
| `menu` (new) | `#ffffff` | `#1c2128` | menu and ⌘K fill (`#1C1C1F` in Midnight) |
| `menu-selected` | `#f1f5f9` | 6% white (was `#1f1f23`) | `#FFFFFF0F` highlighted row |
| `ink-menu` (new) | `ink-body` | `#e4e4e6` | menu label `#E4E4E6` (no prior token) |
| `presence` (new) | `#22c55e` | `#4ade80` | active dot `#4ADE80` |
| `key-edge`, `key-inset` (new) | 8% / 10% slate | 6% white / 35% black | keycap `inset 0 0 0 .5px #FFFFFF0F, inset 0 -1px 0 #00000059` |
| `shadow-key` (new) | | | the keycap shadow above |
| `shadow-dropdown` (new) | 1px 8% slate ring, `0 16px 40px -12px` 20% slate | 1px 8% white ring, `0 16px 40px -12px` 50% black | menus |
| `shadow-palette` (new) | 1px ring, `0 24px 60px -16px` 24% slate | 1px 8% white ring, `0 24px 60px -16px` 63% black | ⌘K panel |
| `shadow-tooltip` (new) | 0.5px `edge`, `0 8px 24px -6px` 16% slate | 0.5px `edge`, `0 8px 24px -6px` 50% black | tooltips, the Away hover card |
| `shadow-toast` (new) | 0.5px `edge`, `0 12px 32px -8px` 16% slate | 0.5px `edge`, `0 12px 32px -8px` 50% black | front toast |
| `key-foreground` (removed) | | | the old `tile` keycap |
| `radius-palette` (new) | 14px | | ⌘K panel radius |

### Dark hex to token

| Paper | Token |
|---|---|
| `#F5F5F5` | `ink` |
| `#E4E4E6` | `ink-menu` |
| `#D4D4D6` | `ink-body` |
| `#C9C9CB` | `ink-secondary` |
| `#A0A0A1` | `ink-muted` (text), `icon` (glyphs) |
| `#797979` | `ink-faint` |
| `#6A6A6C` | `ink-subtle` |
| `#3F3F46` | `ink-ghost` |
| `#000000` | `background` |
| `#141415` | `panel` |
| `#1C1C1E` | `raised`, `menu` |
| `#FFFFFF08` (3%) | `fill-fold` (menu fields) |
| `#FFFFFF0A` (4%) | `alpha-4` (hovered rail tile) |
| `#FFFFFF0B` | `tab` |
| `#FFFFFF0F` (6%) | `menu-selected` (rows), `border-subtle` (separators, ⌘K input and footer rules), `chip` (plus button, chips) |
| `#FFFFFF12` (7%) | `tab-hover`, `key` |
| `#FFFFFF14` (8%) | `border` (menu ring, field ring) |
| `#FFFFFF17` | `tab-active` |
| `#FFFFFF1F` | `tab-edge` |
| `#FFFFFF24` (14%) | `line-strong` (switch off track) |
| `#FFFFFF2E` (18%) | `edge` (tooltip and toast edge) |
| `#1200FF` | `brand` |
| `#4ADE80` | `presence` |
| `#F87171` | `destructive` |
| `#FFFFFF` on brand | `primary-foreground` |

Type: every size maps to the scale. 11 / 12 is `text-2xs leading-3`; 12 / 16 `text-xs`; 13 / 20 `text-label`; 14 / 20 `text-sm`; 15 / 20 `text-title`; 9 / 12 `text-4xs`. Weights: 500 `font-medium`, 600 `font-semibold`.

## Menu anatomy (used by R02–03, R05–06, R08)

Use the [shared popup classes](../../packages/ui/src/lib/popup.ts) for shipped values. Be consistent about icons within a group: use a lead icon on every row or none. Put destructive actions last, below a separator.

| Part | Value | Class |
|---|---|---|
| Surface | `menu` fill, `rounded-lg`, 4px padding, `shadow-dropdown` | `MENU_SURFACE` |
| Row | 30px, 8px sides, `rounded-control`, 9px gap, `text-label` in `ink-menu`; highlighted `menu-selected` | `MENU_ITEM` |
| Row icon | 14px default glyph in `icon` | automatic on `svg`, or `MENU_ICON` |
| Mark slot | 16px slot, 14px glyph or 16px `rounded-tile` avatar | `MENU_MARK` |
| Group label | 24px row, 12 / 16 medium `ink-subtle`, sentence case, `px-2` | `DropdownMenuLabel` (`MENU_LABEL`) |
| Separator | 1px `border-subtle`, 4px margin | `DropdownMenuSeparator` (`MENU_SEPARATOR`) |
| Trailing text | 12 / 16 `ink-subtle` | `MENU_HINT` |
| Trailing key | keycap | `DropdownMenuShortcut` |
| Submenu caret | 12px chevron, stroke 1.4, `ink-subtle` | automatic on `DropdownMenuSubTrigger` |
| Check | 12px, stroke 1.3, `icon` | `DropdownMenuCheckboxItem` |
| Top note | 12 / 16 `ink-faint`, `py-1.5 px-2` | `MENU_NOTE` |
| Field | 34px, `mx-0.5 mb-1` (status field `mb-1.5`), 8px radius, `fill-fold`, 1px inset `border`, `pl-2.5 pr-2`, 8px gap, 13 / 20 | `MENU_FIELD` |

Use the shared separator throughout; do not add explanatory menu footnotes.

Shared dropdowns and selects supply the recipe themselves; callers choose a width rather than restyling the rows. Submenu triggers keep their highlight while open. Closed [shared dropdowns](../../packages/ui/src/components/overlays/dropdown-menu.tsx) defer the menu tree until focus or activation; hover-open triggers wake on pointer entry. Wake synchronously so the first press still opens the menu. Shortcuts that programmatically click a trigger focus it first. Keyboard open highlights an item, and Escape returns focus to the trigger. The [lazy-menu browser checks](../../apps/web/e2e/specs/67-lazy-menus.spec.ts) cover cold pointer, keyboard and context-menu activation.

Use [Tooltip](../../packages/ui/src/components/overlays/tooltip.tsx) for a control name and optional live detail; put a real shortcut in [Kbd](../../packages/ui/src/components/kbd.tsx), not in permanent hint copy or a native `title`. Use the default neutral tile on menus, tooltips, toasts and the rail. For a shortcut on a filled action, use `inline` for a current-color tile, `brand-tile` for a tile in a brand button or `brand-label` when the design calls for bare text. Use `brand` for a key on a brand surface and the [shared key glyphs](../../packages/ui/src/lib/keyboard/key-glyphs.ts) for platform marks and spoken labels.

## R01 · App rail

Keep the rail on the app ground and use the same shell panel across spaces.

Owner: `apps/web/src/components/shell/rail/app-rail.tsx` (`AppRail`, `RailLink`, `RailPlusButton`), `rail-spaces.ts`, `rail-avatar.tsx`, `apps/web/src/components/chat/rail/chat-rail.tsx` (presence, pause badge, account menu), `mail/mail-account-menu.tsx`, `chat/rail-icons.tsx`, `chat/provider-mark.tsx`. Tiles render in rail order Home (chat), Notifications, Email, Calendar, Files, Agents (Paper "N0 · Rail · before → after + states", as in Slack),. Notifications opens `/chat` on the Notifications home and is active there; Home is active on every other chat view.

| Element | Value |
|---|---|
| Rail | 48px wide (`w-12`), full height, on `background` (no fill, no ring; the 1px ring on the board is presentation), column, items centred, 6px gap (`gap-1.5`), 8px top padding, 12px bottom padding. |
| Workspace logo | 36px box (`size-9`) holding the active organization's logo as a 28px `rounded-md` tile (`OrganizationLogo size="rail"`, `rail-workspace-menu.tsx`), the same size and corners as the account avatar at the foot, with a 1px inset `tab-edge` ring so any logo keeps its shape. No logo: the first letter on `avatar-gray`. No organization: the Avazal mark 18px in `ink`. Tooltip: the workspace name. Click opens the workspace menu (`side="right"`, 8px offset, `align="start"`, 280px): header with the 36px logo, the name 14 / 20 semibold `ink` and "domain · N members" 12 / 16 `ink-muted`; then Workspaces (the switcher, only with two or more); then Invite people (Settings → Members) and Workspace settings (Settings → Organization). Open: 1px `edge` ring 2px out. Paper "avazal premium", page "Org logo · rail · round 1". The account menu no longer lists workspaces. |
| Space list | column, 8px gap (`gap-2`), 6px top padding (`pt-1.5`). |
| Space tile | 34px square (`size-8.5`), 8px radius (`rounded-md`). Icon centred. |
| Idle tile | no fill, icon `ink-faint`. |
| Hovered tile | `alpha-4` fill, icon `ink-secondary`. |
| Active tile | 32px, 8px radius, `alpha-8` fill, no ring or shadow; icon in `ink` (the Slack mark full colour or `ink`, per `ProviderMark`). |
| Icons | 17px outline glyphs, stroke 1.3, from `rail-icons.tsx`: house (`RailHomeIcon`, filled when Home is active), bell (`RailBellIcon`, filled when Notifications is active), envelope (`RailMailIcon`), calendar with today's date 5.4px semibold (`RailCalendarIcon`), file (`RailFileIcon`), terminal (`RailAgentsIcon`). |
| Count badge (R01b) | `<Badge variant="count" />` with a 2px `background` ring, absolute `-top-1 -right-1` of the tile. Notifications: Slack's own badge (unread mentions incl. @channel/@here, DMs, replies in followed threads, after Slack notification settings and mutes). Home never shows a count, only the unread dot. Email: unread threads across every inbox tab, the same number as the Inbox row (like Gmail). Shows the exact number up to 99, then "99+". Stays on the active space. Appears with 150ms scale 0.6→1 + fade, ease-out; reduced motion fades only. |
| Unread dot | `<Badge variant="ringed-dot" />` absolute at `top-0.75 right-0.75` of the tile, only when the space has no count but unread channel chatter. Never on the active space. |
| Tooltip | `Tooltip` on each tile, `side="right"`, 17px offset from the tile (10px past the rail edge), vertically centred on the tile, 400ms open delay. Contents: space name (12 / 16 medium `ink`), the exact count "4 for you" (`font-normal text-ink-muted`, omit when 0; also in the tile's `aria-label`), then the space's `G` sequence in `<Kbd>` (`G M`). 28px tall, `pl-2.5 pr-1.25` (automatic with the trailing kbd), 8px gap. |
| Foot | `mt-auto`, column, 8px gap (`gap-2`). Order: plus, theme, avatar. |
| Plus | 28px round (`size-7 rounded-full`), `chip` fill, 14px plus, stroke 2, `icon`. Tooltip "Connect another Slack workspace" (`Connect another ${PROVIDER_LABEL} workspace`). |
| Theme | 34px box, 15px moon (`RailMoonIcon`, stroke 1.3), `ink-faint`; hover `ink-secondary`. Tooltip "Toggle theme". |
| Avatar | 30px (`size-7.5`), 8px radius (`rounded-md`; today `rounded-item` 5px, change it), 13 / 16 semibold initial at 92% white (`avatar-ink`). Use `ContactAvatar owner` (the owner's `avatar-teal` tile). |
| Presence: active | 10px `presence` dot (`size-2.5 rounded-full`), 2px `background` ring, absolute `-right-0.75 -bottom-0.75`. |
| Presence: away | same 10px dot, hollow: transparent with a 1.3px inset `ink-faint` ring. |
| Paused | replaces the dot: 13px (`size-3.25`) round `ink-ghost` badge, 2px `background` ring, absolute `-right-1 -bottom-1`, a bold 8 / 10 "z" in `ink`. Today `account-menu.tsx` draws a 16px/12px version; replace it. |

States on the board: Default, Hover a space (tooltip on Home: "Home · 3 for you · G S"; the hovered tile has `alpha-4` and an `ink-secondary` icon), Away + paused (no unread dot, z badge).

Copy: tooltip names are the `RAIL_SPACES` labels: Home, Email, Calendar, Files, Agents.

## R02–03 · Account, status and pause

Owner: `apps/web/src/components/chat/status/account-menu.tsx`, `pause-menu.tsx`, `dnd-durations.ts`, `status-dialog.tsx`, `use-status-actions.ts`; mail and calendar: `apps/web/src/components/shell/account/account-menu-items.tsx`, `mail/mail-account-menu.tsx`, `chat/chat-rail.tsx` (`SignedInMenu`). Opens from the rail avatar, `side="right"`, 8px offset, `align="end"`.

Account menu: `DropdownMenuContent className="w-70"` (280px).

| Element | Value |
|---|---|
| Header | `flex items-center gap-2.5 px-2 pt-2 pb-2.5`. 36px avatar (`size-9`, 8px radius, 15 / 20 semibold initial), then a column with 2px gap: name 14 / 20 semibold `ink` (`text-sm font-semibold`), workspace 12 / 16 `ink-muted` ("Autumn"). Name and workspace only, no presence word, no plan badge here. |
| Status field, empty | `MENU_FIELD` with `mb-1.5`: 15px smile glyph (`SmileIcon`, `ink-faint`), "What's your status?" 13 / 20 `ink-subtle`. Opens `StatusDialog`. |
| Status field, set | same field, `pr-1.5`: 15px status glyph (emoji or calendar) in `icon`, text 13 / 20 `ink` ("In a meeting"), "until 3:00 PM" 12 / 16 `ink-subtle`, then a 22px (`size-5.5`) clear button, 5px radius (`rounded-item`), 10px close glyph stroke 2.5 `ink-faint`. |
| Separator | `DropdownMenuSeparator`. |
| Active row | `MENU_ITEM`: 15px slot holding a 7px (`size-1.75`) round `presence` dot, label "Active", then a switch. Use `Switch size="sm"` (28 × 16, 12px thumb): on = `ink` track, `menu` thumb. Toggling calls `actions.presence`. |
| Active row, away | dot hollow (1.3px inset `ink-faint` ring), label `ink-faint`, switch off (`line-strong` track, `ink-muted` thumb). Hovering the row shows a hover card to its right: 236px (`w-59`), `raised`, `rounded-md`, `shadow-tooltip`, `py-2 px-2.5`, 2px gap; "Away in Slack" 12 / 16 medium `ink`, "Turn on to show as active. You stay away until you do." 12 / 16 `ink-muted`. Use `Tooltip side="right"` with `flex-col items-start`. The provider name comes from `capabilities.linkOut.label`. |
| Pause row | `DropdownMenuSubTrigger`: 15px bell (`BellIcon`), "Pause notifications", caret. |
| Paused row | replaces the pause row: 15px bell-off glyph, "Notifications paused", then an end-time chip: 20px tall (`h-5`), `pl-1.75 pr-1`, 5px radius, `chip` fill, 4px gap, "3:00 PM" 12 / 16 `ink-secondary`, 12px caret `ink-subtle`. The chip is the sub trigger: it reopens the durations. |
| Separator | |
| Edit profile | 15px person glyph, "Edit profile". |
| Preferences | 15px sliders glyph, "Preferences", `DropdownMenuShortcut` "⌘,". Today labelled Settings in `AccountMenuItems`; chat shows Preferences. |
| Separator | |
| Sign out | 15px sign-out glyph, "Sign out", `MENU_HINT` with the address ("charlie@useautumn.com"). |

Drop from the chat menu: "Set yourself away" (now the Active switch), the separate provider note under it, and the presence word in the header. Keep mail's Keyboard shortcuts (`?`) and Switch account rows under Preferences when the space provides them (`AccountMenuItems`).

Pause submenu: `DropdownMenuSubContent className="w-60"` (240px), opens beside the pause row (Paper offsets it 4px right of the menu, aligned to the row).

| Element | Value |
|---|---|
| Note | `MENU_NOTE` "Pause notifications". |
| Rows | "For 30 minutes", "For 1 hour", "For 2 hours", "Until tomorrow", "Until next week", each with its end time as `MENU_HINT` ("11:22 AM", "11:52 AM", "12:52 PM", "9:00 AM", "Mon 9:00 AM"). Every row shows its end time (today only Until tomorrow does). Add "For 2 hours" and "Until next week" to `DND_DURATIONS` if missing. |
| Separator | |
| Custom… | "Custom…" opens a time picker (dialog or `StatusDialog`-style). |

Board states: Default (Pause row highlighted, submenu open), Status set + paused, Away (Active row highlighted with the hover card).

## R04–07 · Tab bar, tab menus, titlebar

Owner: `apps/web/src/components/tabs/strip/tab-bar.tsx`, `tab-strip.tsx`, `strip-tab.tsx`, `tab-face.tsx`, `tab-slot.tsx`, `tab-styles.ts`, `tab-view.tsx`, `tab-overflow-menu.tsx`, `new-tab-button.tsx`; `chat/chat-tab-bar.tsx`, `chat/chat-home-tab.tsx`, `chat/chat-tab-menu.tsx`, `chat/chat-pane-toggle.tsx`; `mail/mail-tab-bar.tsx`, `mail/inbox-home-tab.tsx`, `mail/draft-tabs.tsx`; `shell/titlebar-nav.tsx`, `shell/sidebar-toggle.tsx`, `shell/pane-toggle.tsx`, `shell/update-button.tsx`; `tabs/tab-model.ts`, `lib/use-desktop-tab-keys.ts`.

Strip:

| Element | Value |
|---|---|
| Bar | 40px tall (`h-10`), 8px side padding, 6px gap (`gap-1.5`), items centred, on `background`, no separators anywhere. Desktop `titlebar-strip` and `--titlebar-height` are both 40px. |
| Order | back, forward, home tab, tabs, `+N`, new tab, spacer, sidebar/pane toggle, Update. |
| Back / forward | 28px (`size-7`), 7px radius (`rounded-control`, `Button size="mail-icon" variant="ghost"`), 14px chevron, stroke 1.4. Enabled `icon`; disabled (nothing to go to) `ink-ghost`. Replace the Phosphor carets with the Paper chevron paths. |
| Tab | [`TAB`](../../apps/web/src/components/tabs/tab-styles.ts): 28px, 192px (`w-48`) shrinking to 104px (`min-w-26`), 8px radius, `pl-2.5 pr-2`, 8px gap. Title is 13 / 20 medium. |
| Fill | The strip takes every pixel up to the trailing controls. Tabs sit at 192px with new tab right after the last; when they don't fit they shrink evenly until the new tab (or `+N` then new tab) is flush with the end, and tabs only move into `+N` once they would drop below 104px. No dead gap before the controls. |
| Idle | No fill, title `ink-muted`, mark `icon`. |
| Hover | `tab-hover` fill; the slot shows close. |
| Active | `ACTIVE_TAB`: `tab-active` fill, no resting ring; title and mark `ink`; the slot shows close. |
| Unread, plain | `indicator: { kind: "dot" }`: title medium (`ink-secondary`), slot `Badge variant="dot"`. |
| DM or mention | `indicator: { kind: "count", count }`: title medium `ink`, slot `Badge variant="count"`. Paper puts the unread title in `ink` for DMs and `ink-secondary` for channels; add `text-ink` for count tabs. |
| Home tab | the same tile (`HOME_TAB`), fixed 192px in both mail and chat, hidden below the same 672px titlebar width so switching apps never changes its reserved space, bell (`ActivityIcon`) "Activity" or the view's label; slot holds the count of unread Activity (`Badge variant="count"`), never close. |
| Marks | 16px slot (`TAB_MARK`). Glyphs 14px, stroke 1.3: bell (Activity), `#` (`HashIcon`), lock (`LockIcon`), envelope (mail thread; today the sender avatar), thread lines (thread). People: 16px avatar, `rounded-tile`, 9 / 12 semibold initial. |
| Close | 10px X, stroke 2.5, `ink-muted`, inside the 18px slot; hover `alpha-8` and `ink`. Middle click closes. |
| `+N` | `TAB_OVERFLOW`: 32px, min 48px, `px-2.5`, 5px gap, `tab` fill, "+3" 12 / 16 `ink-muted`, `Badge variant="dot"` when any hidden tab has an indicator. Opens All tabs. Wired. |
| New tab | 28px ghost button, 7px radius, 14px plus, stroke 2, `icon`. Label "New message" (chat) or "New email" (mail). |
| Update | Only when the [desktop updater](../../apps/web/src/components/shell/update-button.tsx) has downloaded an update or requires a reinstall. `Button size="mail" variant="brand"`: 28px tall, 7px radius, 14px bold download glyph, then "Update". Label and title say whether it restarts or downloads a replacement. No reload button. |
| Sidebar toggle | 28px ghost, 15px glyph (`SidebarIcon` / `PaneIcon`), stroke 1.3, `icon`. |

All tabs menu (`tab-overflow-menu.tsx`): `DropdownMenuContent className="w-80"` (320px), `align="end"`.

| Element | Value |
|---|---|
| Find field | `MENU_FIELD` (`mb-1`): 14px search glyph `ink-faint`, input "Find a tab" placeholder 13 / 20 `ink-subtle`, then "8 open" `MENU_HINT`. Typing filters the rows; empty result hides the groups. |
| Groups | `DropdownMenuLabel` "Chat", then chat tabs (Activity home first); `DropdownMenuLabel` "Mail", then mail tabs and sections. Calendar tabs go under "Calendar" if present. |
| Row | `MENU_ITEM` with `MENU_MARK` (same marks as the strip), title, then one trailing slot: `Badge variant="count"`, `Badge variant="dot"`, or a 12px check (stroke 1.3, `icon`) on the active tab. Unread DM titles are medium `ink`. Hovering a row may show a close button in that slot (keep today's behaviour). |
| Separator | |
| Close other tabs | empty 16px mark slot, `DropdownMenuShortcut` "⌥⌘W". Disabled under two tabs. |
| Close all tabs | empty mark slot. |
| Reopen closed tab | empty mark slot, `DropdownMenuShortcut` "⇧⌘T". |

Remove the "N open tabs" label (the count moves into the field). Chat's More menu (`chat-tab-menu.tsx`) carries the same three actions; R06 folds it into All tabs and right-click, so drop More from the strip if the owner agrees (Paper has no More button).

Tab right-click (`ContextMenu` around each `StripTab`): `DropdownMenuContent className="w-60"`.

| Row | Trailing |
|---|---|
| Close tab | `⌘W` |
| Close other tabs | `⌥⌘W` |
| Close tabs to the right | |
| separator | |
| Copy link | |
| Mark as read | (chat tabs with an indicator only) |

Rows have no icons. Add `closeRight` to `use-tab-actions.ts`; Copy link copies the tab's target URL and shows the "Link copied" toast (R09).

Titlebar (07): back and forward live in `TitlebarNav`; on desktop the nav clears the traffic lights and is as wide as the sidebar.

### Strip behavior

- [Fit tabs to the strip's actual width](../../apps/web/src/tabs/bar/tab-layout.ts). Keep the visible range anchored while the active tab still fits; shift only enough to bring it into view. Don't scroll or show partial tabs. Keep hidden tabs mounted for desktop shortcuts. When no tab fits beside overflow, allow one visible tab below the normal width floor.
- [Keep one ordered open-tab list](../../apps/web/src/tabs/bar/tab-list.ts) across spaces. New tabs append without reordering existing tabs; keep at most 24. Closing an active tab selects its right neighbor, then its left neighbor, or opens New tab when none remain.
- Put the unread indicator and close control in the same trailing slot; don't move the label when they swap. Fade long titles at the trailing edge in their own reading direction. [Mouse closing freezes the width](../../apps/web/src/components/tabs/strip/tab-strip.tsx) until the pointer leaves the strip, so the next close button stays under it; keyboard closing doesn't freeze widths.
- The desktop process stamps `data-desktop` on the root. Use [the shared `titlebar` and `titlebar-strip` styles](../../apps/web/src/styles/globals.css) for drag regions and the fixed top strip rather than a second layout. Controls stay clickable and the strip yields its drag region during pane drags. [Holding ⌘ for 350ms](../../apps/web/src/lib/input/use-command-held.ts) shows the desktop tab numbers in place of the trailing indicators; release or another key dismisses them. See [keyboard defaults](keyboard-spec.md#default-keymap).

## R08 · Command menu ⌘K

Owner: `apps/web/src/components/shell/command-menu/command-menu.tsx`, `command-menu-row.tsx`, `command-menu-icon.tsx`, `app-command-menu.tsx`, `command-menu-host.tsx`, `SCRIM_BACKDROP` in `packages/ui/src/lib/popup.ts`; `apps/web/src/command-menu/*` (types, sources, `menu-score.ts`, state); sources `components/chat/chat-command-source.tsx` (`chat/chat-menu-items.ts`), `mail/use-mail-command-source.tsx`, `components/settings/settings-commands.tsx`, `command-menu/global-commands.tsx`.

| Element | Value |
|---|---|
| Panel | 600px (`w-150`), 140px from the top (`top-35`), `menu` fill, 14px radius (`rounded-palette`, added in phase 1), `shadow-palette`, `overflow-clip`, scrim behind (`SCRIM_BACKDROP`). Today `rounded-panel bg-raised shadow-menu`; switch all three. |
| Input row | 52px (`h-13`), `px-4`, 10px gap, bottom rule 1px `border-subtle`. 16px search glyph stroke 1.4 `ink-faint`; input 15 / 20 (`text-title`) `ink`, placeholder `ink-subtle`; caret `ink`, 1.5px. Trailing `<Kbd>esc</Kbd>`. |
| Placeholder | "Jump to a conversation or run a command" (chat source today says "Type a command or jump to a conversation"; use the Paper string everywhere). |
| List | `p-1.5`, max height 420px (`max-h-105`). |
| Group label | `MENU_LABEL` look with `pb-1.5`; first `pt-2`, later `pt-3`. Labels: "Recent", "Go to", "Actions". |
| Row | 36px (`h-9`), `px-2.5`, 8px radius (`rounded-md`), 10px gap. 15px glyph `icon` (`ink-secondary` when highlighted); name 14 / 20 (`text-sm`) `ink-menu`; kind or hint on the right 12 / 16 `ink-subtle` ("Channel", "Direct message", "Mail", "Channel · 6 members", "Not joined", "User group", a count "3" in `ink-muted`, a key "C"). |
| Highlighted row | `menu-selected` fill, name medium `ink`, trailing `<Kbd>↵</Kbd>` after the kind. |
| Unread conversation | name semibold `ink`, then `<Badge variant="dot" />` before the kind. People rows show a 16px `rounded-tile` avatar instead of a glyph. |
| Match | the typed prefix semibold `ink`, the rest `ink-muted` (split in `CommandMenuRow` with the query; `menuScore` already ranks). |
| Empty query | groups Recent (last five places across chat and mail), Go to, Actions. Needs a recent-places source. A recent place follows the app filter of its tab group (`recent-place-space.ts` over `tabGroup`): Files home and documents under Files, the calendar under Calendar, settings places only under All. |
| Typed | one ranked list; group labels only when both conversations and commands match. |
| Search row | always last, after a `MENU_SEPARATOR`: search glyph, `Search messages for "des"`, trailing "⇧↵" as `CommandShortcut`. ⇧↵ runs it from any row. |
| Nothing matches | a 13 / 20 `ink-faint` line "No conversation or command called that." (`pt-2.5 pb-2 px-2.5`), then the search row alone, pre-selected, with `<Kbd>↵</Kbd>`. Replaces "Nothing matches". |
| Footer | only when the query is empty: 36px (`h-9`), `px-4`, 16px gap, top rule 1px `border-subtle`, 12 / 16 `ink-subtle`: "↑↓ to move", "↵ to open", "⌘↵ in new tab". |

The esc and ↵ keys are `<Kbd>`, as drawn.

## R08 finish · Tile built

Source: Paper file "Charlie 2", page "Command menu" (Compare, F1 to F3, Tile states). Dark only so far. The R08 layout, behaviour and data sources stay as they are; only surface, borders, shadow, selection and keycaps change. Charlie picked Tile on 6 November 2026 and it is built; where this section differs from R08 above, this section wins.

| Finish | Surface and edge | Selected row | Keycaps and tabs |
|---|---|---|---|
| Tile (picked) | `menu`, 14px radius, 1px `line-strong` ring with a top highlight, 1px black outer edge, layered drop. Input and footer sit on a 22% black band, no `border-subtle` rules. | `alpha-8` tile, 1px `line-strong` ring, top highlight, 1px drop: the app's active tile. Name medium `ink`. | `<Kbd>` as today; active tab uses the same tile. |
| Glass | `menu` at 42% with 40px backdrop blur, 16px radius, 0.5px `edge`, top highlight, large drop. `hairline` rules. | `alpha-8`, 10px radius, name stays regular. | Flat `alpha-8` keycaps and active tab. |
| Ink | Opaque `panel`, 10px radius, 1px `line-strong` ring and rules, tight drop. | `ink` fill with `panel` text and icon, 4px radius. | Outline keycaps; active tab outlined in `ink`. |

Tile is compact: 44px input (`h-11`, 14 / 20 text), 26px tabs (12 / 16), 32px rows (`h-8`, 13 / 20 name, 8px gap), 32px footer. Group labels `pb-1`, first `pt-1.5`, later `pt-2.5`.

Tile footer: `<Kbd>` plus a short 12 / 16 `ink-muted` label, 6px apart and 16px between hints: ↑↓ Move, ←→ Switch app, ↵ Open, ⌘↵ New tab. The list max height is 388px (`max-h-97`), so the empty list ends on a whole row with its 6px padding instead of sitting on the footer.

All finishes move group labels, row details and footer hints from `ink-subtle` to `ink-muted`. On `menu`, `ink-subtle` is 3.1:1 in dark and 2.1:1 in light, under AA; `ink-muted` is 6.5:1 and 4.8:1. On a selected row the detail uses `ink-secondary`, because `ink-muted` on `menu-selected` is 4.3:1 in light.

### Data

| Board | Reads | Writes |
|---|---|---|
| Compare, F1 to F3 | As R08: `GET /v1/chat/sidebar`, canvas directories, `GET /v1/mail/threads`, `GET /v1/documents`, `GET /v1/refs/search` (mail and events), local recent places. "Search messages for …" opens `GET /v1/chat/search`. | Each action's existing route. |
| Tile states | As above. Loading covers `GET /v1/refs/search` while local rows are already shown. | None. |
| Nested actions · Parked | No menu API. | None. |

### Gaps

- Light and the themes are not drawn in Paper; the code sets them through the `palette-*` tokens. Contrast above was measured from `theme.css` and `styles/themes/*`; `ink-muted` passes on `menu` in every theme.
- Glass needs a new translucent menu token and a check on each theme; over the dark scrim it reads close to Today.
- Parked: nested actions (⌘J). Motion is unchanged: the panel still opens with no animation.

## R09 · Toasts

Use the [Toast compound](../../packages/ui/src/components/toast/toast.tsx) and the [shared action toast](../../packages/ui/src/components/toast/show-action-toast.tsx) for undoable actions. [Sonner](../../packages/ui/src/components/toast/sonner.tsx) owns the stack, timers and exit; the [panel registry](../../packages/ui/src/lib/notifications/panel-toasts.ts) sends Z to the newest undo that hasn't expired. Each older toast keeps its own Undo button. The [app panel](../../apps/web/src/components/shell/app-panel.tsx) supplies the host and lifts the overlay above the chat composer. Toasts don't push layout.

| Element | Value |
|---|---|
| Frame | `Toast`: 480 × 36 (`w-120 h-9`, `max-w-full` so it narrows with the panel), `pl-3`, `pr-1.5` when there is no action (`pr-1` with one), 10px gap, `raised`, 8px radius (`rounded-md`), `shadow-toast`. Done. |
| Position | bottom centre of the panel, 12px up, stack of three. Collapsed: the toasts behind show only their frame (0.5px `edge`, no drop, no content), the second 4px higher and 8px narrower on each side at 80% opacity, the third 8px higher and 16px narrower on each side at 50%. Hovered: the stack opens upward with 8px gaps, full width and content; only the front toast keeps the drop. |
| Icon | 15px, stroke 1.3: check in `icon` (done), bell in `ink` (reminder), alert circle in `destructive` (failure). |
| Title | 13 / 16 medium `ink-secondary`, `shrink-0`. |
| Detail | 13 / 16 regular `ink-muted`, truncates, 6px after the title. |
| Action | at most one: 28px (`h-7`), 6px radius (`rounded-sm`), `pl-2 pr-1.5`, 6px gap, 13 / 16 regular `ink-secondary`, then its `<Kbd>`: Undo `Z`, Open `↵`. Retry has no key (`px-2`). Hover `alpha-4`. `Toast.Action`, shared by chat and mail. |
| Dismiss | failures only (they don't time out): 28px square, 6px radius, 10px close glyph stroke 2.5 `ink-faint`. |
| Timing | 3s plain, 6s undoable (Z undoes the newest, `panel-toasts.ts`), reminders and failures stay until acted on or dismissed. Hovering the stack pauses every timer. |
| Errors | chat errors join the panel stack instead of the bottom-right `Toaster`. |

Copy (past tense, no "successfully"; failures say what didn't happen, then why): "Link copied"; "Reminder set" + "Tomorrow at 9:00 AM"; "Left" + "#design-reviews" with Undo; "Saved for later" with Undo; reminder due "Maya Chen" + "can you book the venue in with Sarah?" with Open; "Couldn't add reaction" + "Slack is unreachable" with Retry and dismiss.

## Data

What each board reads and writes. Routes are in `packages/schema/src/chat/api/chat.ts` unless named.

| Board | Reads | Writes |
|---|---|---|
| R01 rail | Chat unread dot: `GET /v1/chat/sidebar` (`SidebarRow.unread`, `mentions`); mail unread: `GET /v1/mail/threads`. Own presence: `GET …/members/:me` + `Presence` hints from `GET /v1/chat/events`. | None. |
| R02–03 account, status, pause | `MemberProfile` for me (`status`, `presence.dndUntil`). | `PUT /v1/chat/workspaces/:ws/me/status`, `PUT …/me/presence` (active / away), `PUT …/me/dnd` (pause, resume). |
| R04–07 tabs | Tab list is local (`tabs/tab-model.ts`). Indicators: sidebar unread and mentions per conversation; mail thread unread. | None (tab state is local). |
| R08 ⌘K | Conversations from the sidebar page; recent places are local; "Search messages for …" opens `GET /v1/chat/search`. | Actions run their own routes (pause → `me/dnd`, new message → `POST …/dms`). |
| R09 toasts | Local only. | Retry re-runs the failed call. |

Gaps: R08 does not draw the app filters with recent places; Files home and settings places moved out of the Email filter on 5 November 2026 (board R08 needs a filtered Recent group drawn). A failed workspace switch in the account menu (R02) stays on the current workspace and shows the shared error toast for its cause, with Try again; R09 needs it drawn.

## Known follow-ups for phase 2

- `apps/web/e2e/design/*.json` parity snapshots are dated captures, not the recipe for new boards. Regenerate the affected snapshots after a board lands.
- The menu surface tokens apply to every menu in the app, so chat and mail menus use shared rows and the `menu` fill; check each board's dev route in light and dark.
- `done-actions.tsx` keeps its 14px key tile inside the Done chip (a key printed on a filled control, like `inline`).

Desktop content panels, settings panels and sidebar positioning share `--titlebar-height` (40px). Panel top padding must reference that variable rather than a fixed spacing class. Tab labels use medium (500) weight in every state.

The sidebar is the first panel of the shared resizable panel group (`SidebarProvider`), and the content panel is the second. Dragging the content panel's left edge sets the sidebar width: 300px by default, 240–480px, with a 1px `line-strong` hint on hover and drag. The width keeps its pixel size when the window resizes and is remembered per device (`avazal:app-sidebar`). Dragging below the minimum collapses the sidebar, the same as the toggle. `--sidebar-width` follows the dragged width so the titlebar nav stays aligned.

The joined content panel keeps equal clip radii and border widths on all four sides. Extend it beneath the sidebar with compensating padding and a transparent left border instead of dropping the left corners or border. This preserves the hairline join and avoids [blank message tiles under native Chromium GPU pressure](experience-correction-validation.md#native-message-blanking-under-gpu-tile-pressure--28-october): the DOM stayed intact while text and avatars disappeared, so browser geometry alone did not catch it.

Tabs are a desktop feature. In a browser the strip and the Show tabs setting are hidden, as if Show tabs were off (`tabs/bar/use-show-tabs.ts`). Web builds with `VITE_WEB_TABS=true` keep them; the web e2e stack sets it so tab specs run in a browser.

Home tabs (Paper `2MGZ-0`) use the shared tab controls and persisted open-tab list. Activity, Threads, Drafts & sent and Later close by button, middle-click, keyboard or context menu, selecting the adjacent tab. Sidebar navigation opens the home tab again.

## New tab on launch

The desktop app opens on the New tab screen once per launch, reusing an open blank tab if there is one. A reload keeps the current screen. While a New tab is showing, no sidebar row is selected (`SidebarItem.Selection`); the rail still marks the current space, because the sidebar still belongs to it.

Center [New tab](../../apps/web/src/components/new-tab/new-tab-page.tsx) in its pane without a header or recent cards. The search uses the same command sources and results as ⌘K, including the recent places accessible from the palette. Keep the greeting absolutely positioned 28px above the search, with balanced wrapping so it can never push the field down. Keep one greeting per tab and avoid an immediate repeat in a new tab. Omit the name and its comma when the first name is unavailable. The greeting does not affect field layout: it rides the search's `sheet` lift, enters on `reveal` with a 6px rise, and fades out on `exit` as the palette opens. Omit the rise under reduced motion. The greeting must not overlap the field or results during open or close; the [browser spec](../../apps/web/e2e/specs/31-new-tab-background.spec.ts) checks both transitions.

Paper “avazal premium” → “New tab · title · round 1” holds the T1 greeting. The [N1–N4 boards and trade-offs](new-tab-premium-plan.md) are historical, not the current layout. Keep the [greeting copy](../../apps/web/src/components/new-tab/greeting/greetings.ts) short and second-person, not time-of-day based. Todo counts and next-event context for recent places are parked; New tab does not fetch them.

The [backdrop](../../apps/web/src/components/new-tab/background/new-tab-backdrop.tsx) is drawn only within the New tab pane: theme glow by default, or a dithered photo or GIF. The [background preference](../../apps/web/src/components/new-tab/background/new-tab-background.ts) is stored on this device, not uploaded or stored per tab. Keep the search readable over the image and return focus to it after closing the background menu. The [dither painter](../../packages/ui/src/hooks/graphics/use-dot-screen.ts) holds a still frame under reduced motion. The same browser spec covers selecting a file, reload, removal and GIF playback.
