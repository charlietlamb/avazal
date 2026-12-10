# Sidebar spec

Source: Paper file "Charlie 2", page "Avazal run", section 2 "Sidebar". Boards: R11–13 (nav, channel and DM rows; the master shell sidebar), R14–15 (channel right-click and the Channels + button), AW D2 (Browse channels and Create channel), R17 1–4 (Slack connection, full app). 16 (workspace menu) has no design and stays as it is. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values were read with `get_jsx` (dark only) and mapped to tokens with the hex table in `shell-nav-spec.md`. Build from the section 1 primitives; do not add parallel versions. The old reference boards (CP C1, AW S1, SF A1, AW D1) are on the "Avazal run · superseded" page.

Decisions the boards carry:

- Brand is logo blue `#1200FF` (`brand`), never purple.
- Every menu looks like ⌘K (`MENU_*`, 32px rows, 15px glyphs, `<Kbd>` keys).
- One keycap everywhere: `<Kbd>`. Browse's `esc` and `↵` and the connect button's `⌘↵` are `<Kbd>` (`variant="brand"` on the brand button).
- Counts in the sidebar are plain numbers, not `Badge variant="count"`. The tab strip and rail keep their badges and dots.

## Faded rail divider · Design

Paper: [Charlie 2 → Avazal run](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-2D-0), board “02 · Chat sidebar · Faded rail divider” (`bB93E`). When the desktop sidebar is docked, draw a 1px vertical line on the shared edge between the app icon rail and the channel list. Inset it 8px from both ends; fade from transparent to `line-strong` at 18%, down to `border-line` at 64%, and back to transparent at the bottom. The stops are 14% and 8% white in dark mode, and 14% and 8% black in light mode (Paper sample `bB9HD`). The line takes up no layout space and is absent when the sidebar is closed or peeking.

## Shared primitives used

| Primitive | Path | Used for |
|---|---|---|
| Sidebar row | `packages/ui/src/components/sidebar-item/sidebar-item.tsx` `SidebarItem`, `.Button` (`SIDEBAR_ITEM`, the `List` `compact` geometry), `.Icon`, `.Label`, `.Slot` | every nav, channel and DM row |
| Count slot | `SidebarItem.Slot variant="count"` (`Badge variant="tally"` stays the People pill) | nav counts, channel counts; shared with mail nav rows |
| Keycap | `packages/ui/src/components/kbd.tsx` via `KbdKeys` | New message `C`, menu shortcuts, browse `esc` / `↵`, connect `⌘↵` |
| Menus | `packages/ui/src/lib/popup.ts`, `dropdown-menu.tsx`, `context-menu.tsx` | channel right-click and workspace menu |
| Command list | `packages/ui/src/components/ui/dialog/command.tsx`, `packages/ui/src/lib/popup.ts` (`PALETTE_*`), `command-menu-footer.tsx`, `command-menu-glyphs.tsx` | Browse channels dialog |
| Connect screen | `EmptyState variant="connect"` (`packages/ui/src/components/feedback/empty-state.tsx`), `apps/web/src/components/shell/empty-art.tsx` | chat not connected and connecting main area (same layout as Inbox and Calendar) |
| Avatar | `apps/web/src/components/chat/members/chat-avatar.tsx` `size="xs"` | DM rows |

## 11 · Nav rows

Owner: `apps/web/src/components/chat/sidebar/chat-sidebar-nav.tsx` (`ChatSidebarNav`, `NavRow`), `chat-sidebar.tsx`, `chat/new-message/new-message-nav-row.tsx`, `mail/mail-nav-item.tsx`.

| Element | Value |
|---|---|
| Sidebar column | 252px, `pt-2`, 1px left inset `#FFFFFF0D` rule (section 1 `SIDEBAR_PANEL`, unchanged). |
| Head | `h-9 px-2`, `justify-between`. Workspace title button 28px (`h-7`), `px-2`, 6px gap, 7px radius (`rounded-control`): name 13 / 16 semibold `ink`, 12px chevron stroke 1.4 `ink-faint`. Right: search and sidebar toggle, 28px ghost, 2px gap (`gap-0.5`), glyphs `ink-faint` (search 15px, toggle 14px). |
| Nav list | `px-2 pt-1.5 pb-2.5`, 1px gap (`gap-px`). |
| Row | `SIDEBAR_ITEM`: 28px (`h-7`), `px-2`, 8px gap, 8px radius (`rounded-md`), 13 / 16 medium `ink-muted`, `tracking-control` (-0.13px). Icon slot 14px (`w-3.5`), glyph 14px `icon`. |
| Active row | `tab-active` fill, 1px inset `tab-edge` ring, `shadow-panel`, label and glyph `ink`. |
| Trailing slot | one 18px slot (`SidebarItem.Slot variant="count"`: `flex h-4.5 min-w-4.5 shrink-0 items-center justify-center`), last in the row. Because the New message keycap is 18px wide (`Kbd` `min-w-4.5`) and sits last in the same row, every count centres under the `C`. Empty slots still render so nothing moves when a count appears. |
| Count | 11 / 14 regular `ink-faint`, `tabular-nums` (`text-2xs leading-3.5`). Hidden when 0 (slot kept). |
| New message | compose glyph, "New message", `<KbdKeys keys={["c"]} />` (18px keycap, 11 / 12 medium `ink-muted`). |
| Notifications | moved to the app rail as the bell tile under Home, as in Slack (shell-nav R01). No sidebar row; on the Notifications view the sidebar shows its tabs and list instead (home-screens "Notifications list in the sidebar"). |
| Threads | removed: followed threads with new replies are the Threads group in the Notifications list (home-screens 19a; Paper "avazal premium", page "Notifications · sidebar nav · round 2", board A). |
| Drafts & sent | paper-plane glyph, count = drafts. |
| Files | removed in section 3; files live on each channel's Files tab. |
| Huddles | removed in section 3 (master shell); opens from ⌘K. |
| Later | bookmark glyph, note "Only in Avazal" 11 / 14 `ink-subtle` in place of the slot (wider than 18px, right-aligned). |
| DMs tab mode | when `preferences.dmsTab`, a "Direct messages" row (comment glyph) and the DM section is hidden. |
| Divider | `mx-4 h-px bg-border-subtle`. |

## 12 · Channel rows

Owner: `apps/web/src/components/chat/sidebar/chat-sidebar-row.tsx`, `channels/channel-row-icon.tsx`, `channels/channel-row-count.tsx`.

| Element | Value |
|---|---|
| Sections | `px-2 pt-2.5 pb-4`; header `h-7 pl-2 pr-1` 12 / 16 medium `ink-faint` ("Channels", "Direct messages"); 1px gap rows; 12px spacer between sections. |
| Row | `SIDEBAR_ITEM`, same as nav. Name 13 / 16 medium `ink-muted`, truncates. |
| Icon | 14px slot: `#` (stroke 1.4), lock (private), two squares (shared), clock in `ink-subtle` (pending share). |
| Unread | name semibold `ink`; the 18px slot shows unread messages as a quiet 11 / 14 `ink-faint` number. |
| Mentioned | name semibold `ink`; the slot shows the mention count as `Badge variant="count"` (blue `brand` pill, capped at 99+), like Slack. Muted channels still show it. |
| Muted | whole row 60% (`opacity-60`), no bold, no count. |
| Pending | name and icon `ink-subtle`, slot shows "Pending" (`ink-subtle`, `min-w-4.5` so it grows left). |
| Newest unread | the unread, unmuted conversation (channel or DM) with the latest message, other than the open one, swaps its trailing slot for the `chat.jumpNewest` keycap (`⌘J`, `Kbd` in an 18px count slot that grows left). One row at a time; pressing it opens that conversation at the New line, and the keycap moves to the next-newest. Hidden when nothing is unread or the shortcut is turned off. Source: Paper "Chat · Jump to newest (⌘J)". |
| Active | active look above. |

## 13 · DM rows

| Element | Value |
|---|---|
| Leading | 16px avatar (`ChatAvatar size="xs"`, 4px `rounded-tile`, `avatar-edge`), initials 9 / 12 medium at `avatar-ink`. With avatars off, a 8px hollow `ink-faint` ring. |
| Name | 13 / 16 `font-book` (450) `ink-muted`; unread semibold `ink`. "you" 12 / 16 regular `ink-faint` after self DMs. External company is a corner tile on the avatar plus a row tooltip, see "DM company marker" below. |
| Time | 28px slot (`w-7`), right-aligned, 11 / 14 regular `ink-faint`, `tabular-nums`, clips with an ellipsis ("Oct…"). |
| Unread | the time is replaced by the unread count as `Badge variant="count"`, since Slack counts every DM message as a mention. Muted DMs keep the time. |

## 14 · Channel right-click

Owner: `apps/web/src/components/chat/channels/menus/sidebar-channel-menu.tsx`, `channel-menu-item.tsx`. `<ContextMenu>` around each channel row, `DropdownMenuContent className="w-65"` (260px).

| Row | Glyph | Trailing |
|---|---|---|
| Channel details | info circle | |
| Copy link | link | |
| Mark as read | check | `DropdownMenuShortcut` "Esc"; only when the row is unread |
| separator | | |
| Mute | bell off | "Open in Slack ↗" `MENU_HINT` (`ChannelLinkItem`, hidden without `linkOut`) |
| separator | | |
| Leave channel | sign-out arrow, `destructive` | |

Open in split view, a Notifications submenu and Move to section are not in the menu: nothing backs them (R14–15 notes). Mark as read uses `useMarkConversationRead`.

## 15 · Channels + button and Browse channels

Owner: `apps/web/src/components/chat/channels/create/create-channel-button.tsx`, `browse-channels-dialog.tsx` (+ `browse-channel-row.tsx`), `channel-dialogs-host.tsx`.

Channels + button: a 20px (`size-5`) `rounded-tile` button at the right of the Channels header, 12px plus `ink-faint`, hidden until the section is hovered or focused (always on coarse pointers). One click opens Create a channel directly. Browse channels remains in the workspace menu. Updated on R14–15; the previous menu board is on the superseded page.

Browse channels, styled like ⌘K:

| Element | Value |
|---|---|
| Panel | `CommandDialog`, 560px (`w-140`), `top-35`, `menu` fill, 14px `rounded-palette`, `shadow-palette`, `overflow-clip`, `SCRIM_BACKDROP`. |
| Search row | `CommandInput` (52px `h-13`, `px-4`, 10px gap, bottom `border-subtle` rule): 16px search glyph stroke 1.4 `ink-faint`, input 15 / 20 `ink`, placeholder "Browse channels" `ink-subtle`, then "38 public" 12 / 16 `ink-subtle` (`PALETTE_HINT`), then `<Kbd>esc</Kbd>`. |
| List | `p-1.5`, max 420px (`max-h-105`). |
| Groups | ⌘K group headings (`PALETTE_GROUP`): "Not joined", "Joined", "Archived", sentence case, 12 / 16 medium `ink-subtle`, first `pt-2`, later `pt-3`, `pb-1.5`. Empty groups are dropped. |
| Row | `PALETTE_ITEM`: 36px (`h-9`), `px-2.5`, 10px gap, 8px radius. 16px slot with the 14px channel glyph (stroke 1.3) `icon` (`ink-secondary` when highlighted); name 14 / 20 regular `ink-menu`, `shrink-0`, truncates past half the row; description 13 / 20 `ink-faint`, `flex-1`, one line; member count 12 / 16 `ink-subtle`, tabular. |
| Highlighted | `menu-selected` fill, name medium `ink`. Not-joined rows add a "Join" chip: 24px (`h-6`), `pl-2 pr-1.5`, 6px radius, `chip` fill, 6px gap, "Join" 12 / 16 medium `ink`, `<Kbd>↵</Kbd>`. Every row ends in a fixed 64px trailing slot (`w-16`, right-aligned) holding the chip, the check or nothing, so member counts line up across rows and never move when the highlight does. |
| Joined | trailing 12px check (stroke 1.3, `icon`) in an 18px slot. |
| Archived | box glyph `ink-subtle`, name `ink-faint`, description slot "Read only" `ink-subtle`, no count. |
| Footer | `CommandMenuFooter` with hints "↑↓ to move", "↵ to join", "⌘↵ to preview"; 40px (`h-10`), `pl-4 pr-2`, then a quiet "+ Create channel" ghost button: 26px (`h-6.5`), `px-2`, 6px radius, 6px gap, 12px plus stroke 2 and 12 / 16 medium `ink-secondary`, hover `alpha-4`. |
| Behaviour | ↵ joins a not-joined channel then opens it; opens joined and archived ones. ⌘↵ previews (opens without joining). Create channel closes Browse and opens the create dialog. A join failure shows one 12 / 16 `destructive` line above the groups. Nothing matched: 13 / 20 `ink-faint` "No channels match “query”". |

## 17 · Slack connection (R17)

Owner: `apps/web/src/components/chat/sidebar/chat-sidebar.tsx`, `workspace-title.tsx`, `connect-workspace-title.tsx`, `packages/ui/src/components/feedback/ring-spinner.tsx`, `sidebar-placeholder.tsx` (new), `sidebar-sync-strip.tsx` (new), `sidebar-disconnected-card.tsx` (new), `connect-card.tsx`, `connecting-screen.tsx` (new), `chat-panel-body.tsx`, `composer-slot.tsx`, `reconnect-composer-notice.tsx` (new); `chat/workspace-state.ts` (`syncPercent`, `isUnsynced`, `RowSync`), `chat/connect-pending.ts` (new), `chat/connect-chat.ts`, `ChatData.linking`, `ChatDirectory.sendingPaused`, `components/shell/empty-art.tsx` (`ChatArt`). Dev scenes: `/dev/chat?state=empty|connecting|syncing|disconnected`.

States come from what the app has: no connection (not connected); a chat link started in the desktop app and not yet back (connecting: `connect-pending.ts`, set after `desktop.invoke("link")` resolves, cleared by Cancel or when a connection arrives; the web build redirects to Slack so it never shows); `workspaceState` `connecting` or `syncing` (first sync: workspace status `connecting`, or `sync.backfilled < sync.conversations`); `disconnected` (workspace disconnected or `account.status !== "active"`).

| State | Sidebar | Main |
|---|---|---|
| Not connected | Head: "Connect Slack" brand button, 34px (`h-8.5`), `pl-2.5 pr-1.5`, 8px radius, 8px gap, 14px Slack mark in `primary-foreground`, 13 / 20 medium `primary-foreground`, fills the head beside the sidebar toggle. Body: placeholder rows. | `ConnectState`: `ChatArt`, "Chat", "Connect Slack to read, reply and triage every channel and DM here. Avazal acts as you; Slack stays the source of truth.", brand "Connect Slack" + `<Kbd variant="brand">⌘↵</Kbd>`. Unavailable: same layout, "Connecting a Slack workspace isn't switched on yet. Email and Calendar work as usual.", no button. |
| Connecting | Head: "Waiting for Slack…" status, same 34px box, `chip` fill, 1px inset `border` ring, 14px spinner (track `line-strong`, arc `ink-secondary`, stroke 1.6), 13 / 20 medium `ink-secondary`. Body: placeholder rows. | `ConnectState`: `ChatArt`, "Finish in your browser", "Approve Avazal in the Slack tab we opened. This page carries on by itself once you do.", "Reopen Slack" (32px `line` button: `chip` fill, 1px `border` ring, 13 / 16 medium `ink-menu`) and "Cancel" (32px, `px-2`, 13 / 20 `ink-muted`). |
| First sync | Pinned under the list, outside its scroll area, so the strip, the full-sync card and their removal never move a row: sync strip `px-4 pb-2.5`, 8px gap: 3px bar (`h-0.75`, 2px radius, `border` track, `ink` fill scaled to the percent, no layout change as it fills), "Syncing 38%" 12 / 16 `ink-faint`, tabular. Rows with no messages yet (`latestMessageAt === null`) are unsynced: icon and name `ink-subtle` (Paper icon `#5C5C61` has no token), and the first of them shows a 12px spinner (track `line-strong`, arc `ink-faint`, stroke 1.8) in the count slot. | Unchanged: conversations render; the default view keeps `SyncCard`. |
| Disconnected | Pinned under the list: card `mx-2 mt-0.5 mb-2 p-2.5`, 8px radius, `fill-fold`, 1px inset `border` ring, 6px gap: 14px unplugged glyph `ink-muted` + "Slack disconnected" 13 / 20 medium `ink`; "Reading works. Sending is paused." 12 / 16 `ink-faint`; "Reconnect" brand button 28px (`h-7`), full width, 7px radius, `mt-0.5`, 12 / 16 medium. Rows unchanged. | Conversations render; the composer is replaced by "Reconnect Slack to send": 44px (`h-11`), `px-3` inside the composer slot padding, 10px radius (`rounded-lg`), `fill-card`, 1px inset `border-subtle` ring, 8px gap, 14px unplugged glyph `ink-faint`, 13 / 20 `ink-subtle`. The default view keeps `DisconnectedCard`. |

Placeholder rows: `px-2.5 pt-0.5`, after a 10px spacer; three rows then a "Channels" label (`pt-3 pb-1 px-2`, 12 / 16 medium `ink-ghost`) then four rows. Row: 28px (`h-7`), `px-2`, 10px gap: 14px `rounded-tile` square and an 8px tall `rounded-tile` bar, both `alpha-4`. Bar widths 84, 64, 96 / 70, 92, 58, 80px.

Sync percent: `sync.backfilled / sync.conversations` (what `SyncCard` already uses). The backend does not say which conversation is syncing now; the spinner goes on the first unsynced row, which is an approximation.

## Data

| Board | Reads | Writes |
|---|---|---|
| 02 · Faded rail divider | None; decorative. | None. |
| R11–13 rows | `GET /v1/chat/sidebar` → `SidebarPage { workspace, rows[], members[], orgs[], slackSidebar }`; `SidebarRow { conversation, unread, mentions, muted, closed, activeAt }`; `conversation.kind` (channel, private, dm, group, self), `name`, `shared`, `latestMessageAt`. `unread` and `mentions` skip system messages (joins, leaves) as Slack does. `activeAt` is the latest real message, your own join, or Slack's `client.counts` latest, whichever is newest. `slackSidebar { filter: all \| active \| unreads \| mentions, hideMuted, boostMentions }` comes from the desktop app's `users.prefs.get` snapshot (`PUT …/sidebar-import`). `sections[]` keep Slack's order (`next_channel_section_id`), Starred members from `stars.list`, custom sections and their channels, and Slack's collapse; each section also carries Slack's own `sort` (alphabetical, recent, priority) and `filter` from the `channel_sections` pref (the filter only once Slack switched to per-section filters, `sidebar_behavior = hide_read_channels_unless_starred`). Nav counts: Activity unread total from the same rows, drafts from `GET /v1/chat/drafts`. Preferences (DMs tab, avatars, `sidebarFilter`) from `GET /v1/chat/preferences`. | None. |
| R14 right-click | Row state above; link from `GET /v1/chat/conversations/:id/link`. | Mark as read `POST /v1/realtime/read`; Leave `POST /v1/chat/conversations/:id/leave` (`chat-channels-api.ts`, action `leave`). Mute is a Slack link-out. |
| R15 Channels +, Browse, Create | Browse: `GET /v1/chat/workspaces/:ws/conversations` (directory). | Join `POST /v1/chat/conversations/:id/join`; Create `POST /v1/chat/workspaces/:ws/conversations`. |
| DM company marker (122) | `SidebarPage.orgs[]`: `ChatOrg { name, domain, iconUrl, isHome }`; `Member.orgExternalId`; `conversation.dmMemberId`, `SidebarRow.groupMemberIds`. Shared channels: `SidebarRow.externalOrgIds` (distinct member orgs of `shared: "external"` channels), drawn as a 14px org tile in place of the `#` with the same row tooltip. | None. |
| R17 connection | `GET /v1/chat/workspaces` (status, `sync.backfilled / sync.conversations`), account status. | Reimport `POST …/workspaces/:ws/reimport`; Disconnect `DEL /v1/chat/accounts/:accountId`; connect starts the Slack OAuth link. |

Gaps: mute (no write API, link-out), which conversation is syncing now (spinner goes on the first unsynced row). `ChatOrg.iconUrl` can be null, so the corner tile falls back to a colour with no letter at 8px. Tooltip domain needs `ChatOrg.domain`, which can be null.

Show in sidebar defaults to "Same as Slack": rows Slack's sidebar filter would hide are left out (Active only: no message in 30 days; Unread messages: read), but unread, starred and open conversations always show, and Slack's "hide muted" adds to Avazal's. Slack's Mentions filter hides plain unreads; Avazal keeps them. Without Slack's preference (older desktop app, web only) the sidebar assumes Slack's default, Active only; a conversation with nothing stored stays. Earlier explicit choices of Active or Unreads carry over. No board yet for the new option. Sort conversations defaults to "Same as Slack" too: each section sorts by its Slack sort (A–Z, Recency, or Priority, which Avazal approximates as mentions, then unreads, then recency), with mentioned rows on top while Slack's `boost_mentions` is on. A saved "Most recent" carries over. Later Slack snapshots replace the sidebar while it still matches the last import; once you edit sections in Avazal it stops following Slack until Reset. Slack's Apps section is drawn as "Apps" when the import has it: DMs with Slackbot and with bots Slack doesn't treat as agents go there, agent DMs stay in Direct messages unless Slack's `hide_agents_in_dm_list` is on. Only Slack's web session exposes which bots are agents, so the desktop snapshot carries that list. Gaps: Slack counts the "accepted your invitation" notice posted as you as unread, Avazal doesn't.

## Verification

`apps/web/e2e/design/compare-styles.ts` (`bun run design:styles` prints a paste-ready snippet) takes `{ selector, expect }` checks and returns computed-style mismatches (px values within 0.5px; `width` and `height` come from the bounding box). Run it in the browser against `/dev/chat?state=design|empty|connecting|syncing|disconnected`. A spinning svg reports its rotated bounding box, so check its computed width instead.

## Approved Capy direction · 28 October 2026

Charlie 2 → avazal chat, board `2G6F-0` direction 01 and context board `2GH7-0` supersede the row appearance above: native 13px / 500 labels in `ink-secondary`, 28px rows, 6px corners, 16px glyphs and 18px DM avatars with 11px initials. Section headers are 32px tall with 18px between conversation groups. Active rows use a flat `tab-active` fill without a decorative ring or shadow; keyboard focus retains its distinct focus ring. Unread rows remain semibold. Remove the navigation divider and the Later promotional note. Use the shared SidebarItem styling across chat and mail; preserve their navigation and counts.

## Compact density · 4 November 2026

Muted DMs and group DMs keep their numbered unread badges. Muted channels keep a numbered badge for personal mentions only, not ordinary messages or broadcasts; hiding muted channels or collapsing a section does not suppress these badges.

Chat sidebar rows are 28px (`h-7`) with no gap, section labels 28px and sections 12px apart, the same height as mail, calendar and settings. Text stays 13 / 18 medium with `tracking-control` (−0.006em). Counts are 12 / 16 medium tabular, `ink-muted` for unread and the neutral `Badge variant="count"` (`ink` fill, `background` text) for mentions. Source: avazal premium → "Target · best in class", T1 (`LC-1`).

## DM company marker · Option A built, 4 November 2026

Paper Charlie 2 → "Sidebar org badge", S1–S3, dark and light. Charlie picked A, the corner tile like Slack. Index row 122. S2 and S3 still draw Option B's company text; the tile, cut-out and tooltip values hold, the text doesn't ship.

| Option | Row | Trade-off |
|---|---|---|
| A · Corner tile (chosen) | Tile on the avatar, name alone | Cleanest. Company only in the tooltip. |
| B · Tile + quiet company | Tile, name, then company 12 / 16 `ink-faint`, no chip | Company shows only when it fits whole. |
| C · Second line | Name over company, 38px | Always readable. Breaks the 26px compact rows. |

Values: `OrgCorner size="row"` (`chat/org-corner.tsx`, shared with `MessageAvatar`): 8px tile, 2px radius, no letter, 3px past the avatar's bottom right corner. The 1.5px cut-out is `avatar-corner-cut`, a mask on the avatar, so the row's real fill shows through on hover and selected with no colour to match. Name takes the full row and truncates only when it alone doesn't fit. Date slot hugs its text instead of the fixed `w-14`, right edge unchanged. Group DMs use the first external company from `SidebarRow.groupMemberIds`. Avatars off: a 12px tile replaces the 8px ring, in the same 18px slot. Tooltip on the row (`sidebar-row-company.tsx`, 600ms default delay): tile, company, then domain, or "+1" when a group has several companies. `OrgBadge` stays for headers, profiles and members.
