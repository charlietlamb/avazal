# Conversation spec

Source: Paper file "Charlie 2", page "Avazal run", section 4 "Conversation: header, tabs, stream", row 4 boards (y=3800): Channel · stream, New line, typing (30, 45, 47); Channel · jump to unread (46); Channel header states + shared notice (30, 35); DM · header + intro (31, 43); Group DM · header + menu (32); Self DM (33); Channel · More menu + Copy (34); Channel · tab row + bookmarks (36, 37); Channel · canvas tab (38); Channel · list tab (39); Channel · pins (41); Surface off / empty (42); Channel · intro, very beginning (43); History edge (44); New line variants (45). Channel files (40) is built (row 3, `home-screens-spec.md`). Values were read once with `get_jsx` (dark only) and mapped to tokens with the hex table in `shell-nav-spec.md`, `home-screens-spec.md` and the additions below. Build every screen from the primitives in **Composition**; do not hand-roll headers, stacks, badges, notices, dividers, tabs, pills or empty states.

Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code.

Decisions the boards carry:

- Brand is logo blue `#1200FF` (`brand`), never purple. The jump pill, checked boxes and the list tab's New item button are the only blue in this section.
- Your own reactions are foreground: `ink` text, `ink/10` fill, `ink/25` ring (`reactionPill({ own: true })`). Never blue.
- The New line is variant C from board 45 (marked chosen there and drawn on the stream boards): a 1px `primary` rule with "New" right-aligned after it, as in Slack, 24px; the label is an 18px fully round `brand` pill (logo blue in both themes) with 11 / 16 semibold `primary-foreground` "New", matching the Jump pill, so unread is easy to spot (`Divider variant="strong"`). Once read it stays fully visible (`data-read-line`) until you leave the conversation, so the stream never moves and you can still see where the new messages started. Charlie's call on 5 November 2026: this is a deliberate exception to the no coloured text rule.
- External DMs: no yellow. The org shows as the same `OrgBadge` as the shared-channel header. No notice strip for now (the external / pending `ConversationNotice` was removed).
- One notice strip component (`Notice variant="strip"`, 36px, under the tab row) for shared, pending, external, read-only and surface-off notices. Where the action has to happen in Slack the action is "Open in Slack ↗" (`<Notice.Action render={<LinkOutLabel to={id} />} />`).
- Lists of things (pins, list items, bookmarks menu) are flat one-line 36px rows, no cards, hover-only actions in a reserved slot (`List.Actions`).
- Messages are compact Option B (see **Compact density**): 32px avatars, 14 / 20 text, 12-hour times (`chatClock`).
- Narrow pane: the topic truncates first, then the member stack drops to the count. The member stack and every overlapping avatar group use one primitive (`Avatar.Stack`).

## Hex to token additions

| Paper | Token |
|---|---|
| `#FFFFFF05` notice strip fill | `fill-card` |
| `#FFFFFF14` notice top/bottom inset, badge ring, header bottom inset | `border` |
| `#FFFFFF0A` org badge / Pending chip fill, other reaction fill | `alpha-4` |
| `#FFFFFF24` member stack ring | `shadow-line` |
| `#FFFFFF13`, `#FFFFFF0F` open More button, highlighted menu row | `alpha-8` (button), `menu-selected` (menu row) |
| `#FFFFFF0B` muted bell tile, pin row hover | `alpha-4` |
| `#F5F5F51A` / `#F5F5F540` own reaction fill / ring | `ink/10` / `ink/25` |
| `#FFFFFF33` New rule, unchecked box ring | `edge` |
| `#FFFFFF0D` day rule, list header inset | `border-subtle` |
| `#131314` 2px avatar stack ring | `ring-panel` |
| `#34D399` presence square, Done dot | `presence` (avatar), `success` (status dot) |
| `#E8B862` In progress dot / `#FF6467` Blocked | `warning` / `destructive` |
| `#E8B86226` + `#E8B862` @you mention | `attention-surface` + `attention` (Slack pattern; others use `mention` / `mention-surface`, see `composer-spec.md`) ; the row itself doesn't change |
| `#1200FF` jump pill, checked box | `brand` |
| `#FFFFFF26` Esc tile, `#FFFFFF40` pill divider | `brand-key` |
| `#FFFFFF`, `#FFFFFFD9` text on the jump pill | `primary-foreground`, `primary-foreground/85` |
| `#E4E4E6` "3 replies", menu labels, intro button text | `ink-menu` |
| `#2F5D8A`, `#8A5A2B` org / avatar tiles | `Avatar.Fallback` tone (`ContactAvatar`), never raw |
| `#18181A` composer card | existing composer (`fill-card` on `panel`), unchanged |

## Composition

Generic primitives live in `packages/ui`; everything here needs chat state, icons or routing, so it lives in `apps/web/src/components/chat/`.

| Primitive | Path | API | Used by |
|---|---|---|---|
| `ConversationBar` | `chat/conversation-bar.tsx` (parts in `chat/conversation-bar/`) | `source: { name, to }`, children; 44px (`h-11`), `pl-4 pr-3`, 8px gap, no bottom line (the tab row draws it), `@container/conversation-bar`; 24px `ChatSourceMark` (12px mark, `rounded-sm`, `mr-0.5`), then the composed parts in order | `ChannelHeader`, `DmHeader`, `GroupDmHeader`, `SelfDmHeader` (`chat/headers/`), picked by kind from `CONVERSATION_HEADER` in `conversation-header.tsx`; `ConversationHeaderSkeleton` |
| `ConversationBar.Title` / `.Name` | `conversation-bar/conversation-title.tsx`, `conversation-name.tsx` | children: the lead (kind glyph, avatar or `Avatar.Stack`), `ConversationBar.Name`, then badges; `min-w-0` 6px gap (`gap-2` for avatar leads), leading svg 16px `ink-secondary`; name 15 / 20 semibold `ink` `tracking-title` truncating last | every header |
| `ConversationBar.Bell` / `.More` | `conversation-bar/conversation-bell.tsx`, `conversation-more.tsx` | `conversationId` (the bell reads the mute state); More is the plain `HeaderMoreButton`; channel and group DM headers pass their own menu with `CONVERSATION_BAR_BUTTON` | every header (self DM has no bell) |
| `ConversationBar.Topic` | `chat/conversation-bar/conversation-topic.tsx` | children, className; 13 / 20 `ink-faint`, `pl-1`, `flex-1 basis-0 min-w-0 truncate`, so it is the first thing to shrink | channel topic, group topic, DM status line, self "Notes, drafts and links for yourself" |
| `IconButton` `toolbar` `lg` | `packages/ui/src/components/buttons/icon-button.tsx` (`iconButtonVariants`) | 28px `rounded-control`, 16px glyph `icon`, hover `alpha-4` + `ink-secondary`, open (`aria-expanded` / `data-popup-open`) `alpha-8` + `ink` | bell, More, menu triggers |
| `MemberStack` | `chat/member-stack.tsx` | `memberCount`, `memberIds`; 24px link to details · members, `rounded-sm`, no outline (hover `alpha-4`), `pl-0.5 pr-1.5`, 6px gap; three faces in `Avatar.Stack`, count 13 / 16 medium `ink-secondary` tabular; under `@max-lg/conversation-bar` (512px) the faces hide and only the count stays | channel header |
| `Avatar.Stack` | `packages/ui/src/components/avatar/avatar-stack.tsx` | `size: 20 \| 56`, children (avatars or links around them); `20` 20px `rounded-item`, 4px overlap, 2px `panel` ring; `56` 56px `rounded-panel`, 10px overlap, 3px ring | member stack, group DM header, thread summary faces (phase B), group DM intro (phase B) |
| `OrgBadge` | `chat/org-badge.tsx` | `org`, `size: "sm" \| "md" = "md"`, className; `alpha-4` + 1px `border` ring; `md` 20px `rounded-sm` `pl-0.75 pr-1.75`, 14px tile, 12 / 16 medium `ink-secondary`; `sm` 16px, 12px tile, 11 / 14 | channel title (shared), external DM title, sidebar DM rows, member rows, member picker, profile pane (replaced `OrgLabel`) |
| `Notice` `strip` | `packages/ui/src/components/notice/notice.tsx` | `Notice variant="strip"` with `Notice.Icon render={glyph}`, `Notice.Text`, `Notice.Action render={link}`; 36px, `pl-6 pr-4`, 8px gap, `fill-card`, `border-b border-border`, `role="note"`, 14px `ink-faint` glyph, 12 / 16 `ink-muted` truncating copy; action 12 / 16 medium `ink-secondary` hover `ink`, trailing ↗ 10px `ink-faint` | `ReadOnlyNotice` (replaced `NoticeStrip`, `NOTICE_ACTION`, `NoticeLinkOut`) |
| `ReadOnlyNotice` | `chat/tabs/read-only-notice.tsx` | `noun` ("Canvases"), `to`; eye glyph, "Read only. Canvases are edited in Slack." + `NoticeLinkOut` | canvas tab |
| `ConversationTab` | `chat/tabs/conversation-tab.tsx` | `active`, `panel`, `count?`, `icon?`, children; a `Tabs.Tab` in `Tabs variant="underline" size="md"` (`packages/ui/src/components/tabs/tabs.tsx`) on the panel `Link`, label in `Tabs.Label`, count in `Tabs.Count`: 36px, 13 / 16 medium, 6px icon gap, 14px icon, active `ink` + `shadow-underline`, idle `ink-muted` hover `ink-secondary`, count `ink-subtle` tabular, max 200px truncating | `ConversationTabsBar` |
| `BOOKMARK_CHIP`, `BOOKMARK_ICON_BUTTON` | `chat/tabs/bookmark-chip.ts` | chip 26px `rounded-sm` `pl-1.5 pr-2`, 6px gap, 12 / 16 medium `ink-muted`, 14px leading tile/icon `ink-faint`, hover `alpha-4`, open `chip` + `ink`; icon button 26px | bookmarks row, folder triggers, add buttons |
| `Divider` | `packages/ui/src/components/divider/divider.tsx` | `variant: "quiet" \| "strong"`, `Divider.Label`, `Divider.Rule`; label left, 10px gap, 1px rule; `quiet` 32px `pt-3 pb-1` 12 / 16 medium `ink-subtle` + `border-subtle` (stream passes `data-day-divider`); `strong` 24px `new-rule` rule then a right-aligned 18px `brand` pill label (11 / 16 semibold `primary-foreground`) for the New line (`data-new-line`, `data-read-line` once read) | message stream, thread pane replies rule (replaced `StreamDivider`) |
| `JumpToUnread` | `chat/jump-to-unread.tsx` | `count`, `since`, `hidden`, `onJump`, `onMarkRead`; a sticky `h-0` overlay at the top of the message scroller with a transparent 48px band (`px-3 py-2`, `z-20`), so it takes no layout space and messages stay visible as they scroll under the pill; when hidden it fades to `invisible opacity-0` (kept until you leave the conversation, `use-kept-jump.ts`), revealing the messages under it without moving the stream; 32px `brand` pill, `pl-3 pr-1`, 1px inset `brand-key` ring + `shadow-floating`; 12px up arrow, 13 / 16 medium "14 new messages since Yesterday 3:02 PM" (`stampTime`), 1×14px `brand-key` divider, 24px "Mark as read" 12 / 16 medium `primary-foreground/85` + `Kbd variant="brand"` Esc | message stream |
| `reactionPill` | `chat/reaction-pill.ts` | `{ own, interactive }` → class; 22px `rounded-sm` `px-2`, 4px gap, 12 / 16 semibold, 1px inset ring; own `ink/10` + `ink/25` + `ink`, other `alpha-4` + `border` + `ink-muted`; hover `ink/15` / `alpha-8` | `ReactionPills`, add-reaction button |
| `EmptyState variant="surface"` | `packages/ui/src/components/feedback/empty-state.tsx` | `EmptyState.Icon`, `.Title`, `.Description`, `.Actions`; centred in `flex-1`, `pb-6`, 6px gap; 20px `ink-faint` glyph, `pt-1` 13 / 20 medium `ink-body` title, 12 / 16 `ink-faint` copy (max 400px), `pt-2.5` action | pins empty / off, canvas off, files off, list off / error, huddles off (replaced `SurfaceOff`) |
| `SurfaceLinkOut` | `chat/surfaces/surface-link-out.tsx` | `to`; 28px `Button variant="line" size="mail"` look, "Open in Slack ↗" | surface `EmptyState.Actions` |
| Intro and state buttons | `Button variant="line" size="mail"` | 28px, `rounded-control`, 13 / 16 | View profile, Conversation details, Channel details, Add people ↗, Edit profile, Set a status, Try again |
| Rows | `List.Row`, `List.Lane`, `List.Text`, `List.Meta`, `List.Actions`, `DataTable` (`packages/ui`) | see `home-screens-spec.md` | pins (41), list tab (39) |
| Menus | `DropdownMenu*`, `MENU_*` (`popup.ts`), `ChannelMenuItem`, `LinkOutNote` | see `shell-nav-spec.md` | More menus (32, 34), bookmark folder menu (37) |
| `Message` | `chat/message.tsx` (parts in `chat/message/`) | provider `{ state, actions, meta }` + parts; variants `StreamMessage`, `FollowUpMessage`, `ThreadRootMessage`, `ThreadReplyMessage`, `DeletedMessage` (see `message-spec.md`) | message stream, thread pane |
| Unchanged | `ChatAvatar`, `Avatar.Presence`, `HuddleChip`, `HistoryEdge`, `Kbd`, `SkeletonScope` | | |

The old chat `HeaderBar` (32px) is gone; home screens use the `packages/ui` `HeaderBar size="sm"` with `HeaderBar.Note` and `HeaderActions` with the default 20px button.

## Header (30, 35)

Board 1ZZY-0, a sheet of nine states. One 44px title row for every conversation, then the 36px tab row, then at most one notice strip.

| Element | Value |
|---|---|
| Title row | `ConversationBar`: 44px, `pl-4 pr-3`, 8px gap. Source mark 24px `rounded-sm` with the 12px Slack mark (`ink-faint`), 2px extra right margin. |
| Kind glyph + name | `ConversationTitle`: 16px `HashIcon` / `LockIcon` / `SharedIcon` in `ink-secondary`, 6px gap, name 15 / 20 semibold `ink`. Private: lock replaces #. Pending share: clock glyph (`PendingIcon`) in `ink-muted` and a 20px "Pending" chip (`alpha-4`, `border` ring, `px-1.75`, 12 / 16 medium `ink-muted`) after the name. |
| Topic | `ConversationTopic`, 13 / 20 `ink-faint`, `pl-1`, one line, truncates first. |
| Members | `MemberStack`: 24px, no outline, faces 20px `rounded-item` 4px overlap 2px `panel` ring, count 13 / 16 medium `ink-secondary`. |
| Bell, More | 24px `IconButton` `toolbar` `sm`, 16px glyph `icon`. Muted: bell with a slash on an `alpha-4` tile, glyph `ink-secondary`; the name stays full contrast. More open: `alpha-8`, glyph `ink`. |
| Shared (Slack Connect) | `OrgBadge` (md) after the name. No persistent shared-channel banner below the tabs. Sharing details remain in Channel details. |
| Pending | Notice: clock, "Waiting for Harbor to accept. They'll see everything sent here once they join." + "Open in Slack ↗". Sending still works. |
| External DM | 20px avatar with presence, name, `OrgBadge` (md). No members, no topic. No notice. |
| Tab row | 36px, `pl-4 pr-3`, 16px gap, `border-b border-border` (see 36). |
| Narrow (640px split view) | Only the topic truncates; name and member stack stay. Under 512px the faces hide (count only). The name truncates last. |
| Loading | Same 44px row and 36px tab row; placeholder paint only (`SkeletonScope` over the real header with placeholder conversation data: 16px glyph tile, 96px name bar, 280px topic bar, 74px stack tile), bell and More already in place. |

Files (step 1): `conversation-header.tsx`, `headers/channel-header.tsx`, `presence-avatar.tsx` (add a 20px size: 20px avatar, 9px `presence` square at -3px with a 2px `panel` ring), `huddle-chip.tsx`, mute state on the bell (`HeaderActions` gets a `muted` prop or the header passes its own bell).

## DM (31), Group DM (32), Self DM (33)

| Element | DM | Group DM | Self DM |
|---|---|---|---|
| Lead | 20px avatar + presence, 8px gap | `Avatar.Stack` of up to 3 faces, 4px overlap | 20px owner avatar + presence |
| Name | "Maya Chen" | "Maya, Daniel, Priya" (first names) | "Charlie Lamb" + 18px "you" chip (`alpha-4`, `border` ring, `px-1.5`, 11 / 14 medium `ink-muted`) |
| Topic | status emoji + text, a 3px `ink-subtle` dot, "4:12 PM local" (13 / 20 `ink-faint`). Drop the inline "View profile" link (it is in the intro). | topic | "Notes, drafts and links for yourself" |
| Actions | bell + More | bell + More (open state shown) | More only, no bell |
| Tabs | Messages, Files, Pins (no count) | same | same |
| Composer placeholder | "Message Maya Chen" | "Message Maya, Daniel, Priya" | "Jot something down" |

Group DM More menu (300px, `MENU_SURFACE`, `MENU_ITEM` 28px, 14px glyphs `icon`, 13 / 16 medium `ink-secondary`, highlighted `menu-selected` + `ink`): Conversation details · Edit topic · Copy link (`Kbd` ⇧⌘C) · separator · Add people (note "Open in Slack ↗") · Make a private channel ("Open in Slack ↗") · separator · Close conversation ("Only in Avazal"). Notes are 11 / 14 `ink-subtle` (`LinkOutNote` / existing note style). Step 2.

## Channel More menu + Copy (34)

280px menu anchored under More, top-right: Channel details · Copy ▸ (submenu 200px opening left: Copy link ⇧⌘C, Copy name) · Search in channel ⌘F · Summarise channel ("Only in Avazal") · Edit settings · Open in split view · separator · Add a tab, Start huddle, Add a template, Add a workflow, Apps in channel, Move channel (each "Open in Slack ↗") · separator · Archive channel · Leave channel (`destructive` glyph and label). Use `DropdownMenuSub` for Copy. Step 2.

## Tab row + bookmarks (36, 37)

| Element | Value |
|---|---|
| Tab row | `ConversationTabsBar`: 36px, `pl-4 pr-3`, 16px gap, `border-b border-border`. Order: Messages, Files, Pins only when its loaded count is greater than zero (+count, left-aligned in a reserved 20px slot with a 6px label gap), then canvas tabs (14px doc glyph), list tabs (14px list glyph), then a 22px "+" (`rounded-sm`, 12px glyph `ink-faint`) to add a tab ("Open in Slack"). |
| Bookmarks | Inline at the end of the tab row, after a 1×14px `BOOKMARK_DIVIDER` (12px right margin); the trailing group takes at most half the row and tabs that do not fit move to More (avazal premium T1, 2026-11-21). In a split pane, where the pane header carries the tabs, they sit in their own 36px strip (`ConversationBookmarksStrip`, `pl-2.5 pr-3`, bottom line). Hidden on canvas tabs. Chips: `BOOKMARK_CHIP` with a 14px leading tile (site favicon / org tile via `ContactAvatar`, `rounded-xs`) or 14px globe. Then a 1×14px `border` divider (`mx-1.5`), folders (`BOOKMARK_CHIP` `px-1.5`, 14px folder glyph, 10px caret; open = `chip` + `ink`), then a 26px "+" `BOOKMARK_ICON_BUTTON`. Hidden entirely when there are no bookmarks. When adding is enabled and the row is empty, the bookmark add control sits in the tab row; it must not create a second empty row. User-directed correction, 2026-10-28; synchronized to [Paper board 110](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-H-0) (`2CQG-0`, Runtime behavior corrections). |
| Folder menu | 300px `MENU_SURFACE`: rows with a 14px tile, 13 / 16 medium label, 11 / 14 `ink-subtle` domain on the right ("paper.design"); separator; "Add a link", "Edit folder". |

Files (step 5): `tabs/conversation-tabs-bar.tsx`, `tabs/conversation-tab.tsx`, `tabs/bookmark-chip.ts`, `tabs/bookmark-items.tsx`, `tabs/bookmark-dialog.tsx`, `apps/web/src/chat/channels/conversation-tabs.ts` (order), `surfaces/surface-icons.tsx` (tab glyphs).

## Canvas tab (38)

`ReadOnlyNotice noun="Canvases"` under the tab rows, then the canvas centred at 680px (`w-170`), `py-10 px-6`, 20px gaps: 30 / 36 bold title -0.02em `ink`; byline 18px avatar + 13 / 18 `ink-muted` name + `ink-subtle` "edited 2 hours ago"; body 15 / 24 `ink-body`; h2 18 / 26 semibold `ink`; bullets 12px `ink-faint` dot slot, 10px gap; checklists 16px boxes (`brand` checked with a white tick, `edge` 1.5px ring unchecked), checked text 15 / 24 `ink-faint` line-through. Step 6.

## List tab (39)

Superseded 4 November 2026 by Paper "Charlie 2", page "Todo sheet", boards T0–T13; `todo-sheet-spec.md` is the spec and `todo-sheet/` holds the exports. Built 4 November 2026. Lists still use the provider-neutral Tasks model (`packages/schema/src/tasks/tasks.ts`) and the Slack codec table (`packages/slack/src/mapping/tasks/tasks.ts`).

The web tab (`components/tasks/`) is a flat sheet: `DataTable variant="sheet"` (32px rows, `border-subtle` lines, no box, no cell rules, sticky 32px header ruled with `border`), a 44px toolbar outside the scroller, and whole columns that fit beside a 480px title (`tasks/sheet-lanes.ts`; the rest go to +N, `columns-menu.tsx`). Clicking a title opens the 380px pane; the pencil or Enter renames in a floating editor (`title-editor.tsx`). Done items leave the open rows for a Completed section, collapsed by default (`tasks/completed-section.ts`), and a just-checked row holds its place until the 6s toast ends (`use-done-toggle.ts`, `tasks/done-holds.ts`). No strikethrough anywhere. Overdue is a 6px `attention` dot beside an `ink-body` date. `apply-view.ts` derives filter, sort, group, open and done counts and the pane order. Preview every state on `/dev/todo-sheet?board=t1`…`t11` (and `t13-*`), light and dark; `bun run --cwd apps/web todo-sheet:parity` compares them with the boards.

## Pins (41)

`px-3 pt-1 pb-3`. A 28px `List.Group` label "3 pinned". Rows are `List.Row` (36px, 12px gap): author lane 160px (16px avatar + 13 / 18 medium `ink-menu`), message `List.Text` (13 / 18 `ink-muted`, optional 13px file glyph), "Pinned by Maya" lane 140px (12 / 16 `ink-subtle`, "Pinned by you" for me), date `List.Meta` 80px ("Sep 12"), `List.Actions` 120px: "Jump to" (24px `line` button) + 24px unpin icon button. The whole row opens the message (`List.RowLink`). Replaced the old card message stack. Step 6.

## Surface off / empty (42)

One surface `EmptyState` for every tab body. Copy:

| State | Glyph | Title | Copy | Action |
|---|---|---|---|---|
| Pins empty | pin | No pinned messages | Pin a message from its More menu to keep it here. | none |
| Canvas off (Slack Connect) | doc | This canvas isn't available here | Slack doesn't share canvases from Slack Connect channels. | Open in Slack ↗ |
| Files off (external DM) | file | Files aren't available in this DM | Jonas is in another workspace, so Slack keeps these files on their side. | Open in Slack ↗ |
| List error | alert circle | Couldn't load Launch tracker | Slack didn't answer in time. Your other tabs still work. | Try again (`Button line mail`, refetch). The list tab uses `EmptyState variant="sheet"` (T6, `todo-sheet-spec.md`). |

Step 6; `rejectionReason` still wins when the server gives one.

## Stream (30, 47), Jump (46), New line (45)

| Element | Value |
|---|---|
| Reading column | Settings → Appearance → Conversation width: Wide (default, full pane width) or Centred. Centred is Paper "avazal premium" → "Conversation margins · round 1" → M1: messages and the composer share one centred column, `max-w-reading` (760px), inside a full-width scroller so the scrollbar stays at the pane edge. Header and tab rows stay full width. Narrower panes (threads, splits) fill their width as before. Hover fills and the "New" line stop at the column edge. |
| Stream | `flex-col justify-end`, `pb-1`. Messages are `StreamMessage`: `px-6 pt-1.5 pb-1.5`, 8px gap, 32px avatar `rounded-md` with a 1px `avatar-edge` set 1px below the header (`mt-px`), header 20px: 14 / 20 semibold `ink` name + 12 / 16 `ink-faint` 12-hour time; body 14 / 20 `ink-body`; grouped follow-ups (`FollowUpMessage`) `pt-1` with an empty 32px gutter. |
| Thread summary | 22px row across the full message width, so the whole row opens the thread, 8px gap: `Avatar.Stack` (20) of reply faces, "3 replies" 13 / 16 semibold `ink-menu` (not blue), "Last reply yesterday at 6:02 PM" 12 / 16 `ink-subtle`. |
| Files in a message | 24px chips: `alpha-4`, 1px `chip` ring, `rounded-sm`, `pl-1.5 pr-2`, 13px kind glyph, 12 / 16 medium `ink-menu` name + `ink-subtle` size (`FileChip`, unchanged API). |
| Reactions | `reactionPill`: own `ink/10` + `ink/25` + `ink` ("👍 3"), other `alpha-4` + `border` + `ink-muted` ("🔥 1"). |
| Day divider | `Divider variant="quiet"`: "Yesterday", "Today", "Monday, October 26". |
| New line | `Divider variant="strong"`: a `new-rule` line ending in a `brand` "New" pill. Marks the first unread message; once read it stays until you leave the conversation. |
| Jump to unread | `JumpToUnread` floating 12px below the tab row while the New line is above the viewport and unseen: "14 new messages since Yesterday 3:02 PM" (lower-case the day word if `stampTime` changes in `chat-time.ts`, owned elsewhere), "Mark as read" + Esc. Esc marks read (bind in `use-chat-keymap.ts` if not bound). |
| Typing | The [quiet typing line](composer-spec.md#typing-line--quiet-line-29-november-2026) reserves a slot above the composer card in channels and threads. The older boards placed typing inside the toolbar; do not use that placement. |
| Composer | unchanged (`ComposerSlot`, `px-4 pt-2`, then the stream's `pb-3` keeps it off the pane edge). |
| Scroll on send | Sending a message or thread reply always lands you on the latest message, from anywhere: just above the bottom or far up in history. The stream snaps to the bottom in the same frame the pending row appears, so the row never shows under the composer, and stays pinned while the row confirms, grows (long text, images, files, link previews, reactions) and the composer shrinks back. The snap is instant, never a smooth scroll: a glide fights rows still measuring and double-scrolls, and there is no motion to reduce. Messages from others never move you while you read history (more than 48px above the bottom); at the bottom they follow. Same rules in the channel stream and the thread pane (`use-stick-to-bottom.ts`, `45-chat-send-scroll.spec.ts`). |

Files (step 3): `message-stream.tsx`, `stream-divider.tsx`, `jump-to-unread.tsx`, `typing-indicator.tsx`, `chat-composer.tsx` (typing placement only), `conversation-screen.tsx`, `thread-summary.tsx`, `reaction-pills.tsx`, `reaction-pill.ts`, `message-item.tsx` / `message-header.tsx` (verify variant A only), `use-chat-keymap.ts` (Esc).

## Intro, very beginning (43) and History edge (44)

| Element | Value |
|---|---|
| Channel intro | `px-6 pt-10 pb-2`, 12px gap: 56px tile (`rounded-palette`, `alpha-4`, `border` ring, 26px # glyph `ink-secondary`); 22 / 28 bold `ink` -0.015em "This is the very beginning of #design"; 15 / 22 `ink-muted` "Maya Chen created this channel on March 3. Product, design reviews and the Northwind pilot."; buttons "Channel details", "Add people ↗" (`Button line mail`, the ↗ in `ink-subtle`). |
| DM intro | `pt-8 pb-4`: 72px avatar (`rounded-palette`); 22 / 28 bold name + 13 / 20 `ink-faint` "Head of Product · Autumn" on one line; "This is the start of your direct messages with Maya. Only the two of you can see them."; "View profile". External DM adds the `OrgBadge` after the name. |
| Group DM intro | `Avatar.Stack size={56}` of three faces; "Maya, Daniel and Priya" + "Group DM · 4 people"; "This is the start of your group DM. Everyone here sees everything posted."; "Conversation details". |
| Self intro | 72px owner tile (28px initial); "Charlie Lamb" + "you"; "This is your space. Draft messages, keep a to-do list or park links and files. Only you can see it."; "Edit profile", "Set a status". |
| Loading older | Reserve the 32px history-edge slot while paging. Board 44’s two skeleton message rows were an earlier design, not the paging state. |
| Importing provider history | Show a 12px ring spinner and “Importing older messages…” (with the provider name when known). Board 44’s percentage track and skeleton rows were an earlier backfill design. |
| History limit | `HistoryLimitLine` as a 44px rule: `border-subtle` rules both sides, 12px clock `ink-subtle`, 12 / 16 `ink-faint` "Older messages are hidden on Slack's free plan", 12 / 16 medium `ink-muted` "Learn more ↗". |

Keep the visible message anchored when older pages land; don't anchor to the history edge, day separators or unread marker. The [latest page](../../packages/chat/src/repositories/messages/message-stream.ts) defaults to the newest 50 messages; [older pages](../../apps/web/src/chat/messages/message-window.ts) fetch 100 at a time. [Preload](../../apps/web/src/components/chat/stream/stream-scroll-position.ts) starts within four viewport heights of the top or 1,200px, whichever is larger. The [history edge](../../apps/web/src/components/chat/stream/lines/history-edge.tsx) offers Load earlier messages, keeps a slot during the request, shows an import indicator during provider backfill, and gives way to the intro or history-limit line when no earlier pages remain. Once the unread marker has been seen, [advance the read cursor](../../apps/web/src/components/chat/stream/message-stream.tsx) through the newest message whose bottom edge was on screen. Leaving partway [keeps the unseen rest unread](../../apps/web/e2e/specs/26-chat-jump-to-unread.spec.ts); reaching the bottom after seeing the marker or choosing Mark as read clears the rest. Keep the read line in place until leaving the conversation, without changing its row geometry.

While the scrollbar thumb is held, don't write the scroll position: it fights the native drag and can blank the viewport. Keep [placeholder paint above and below the mounted rows](../../apps/web/src/components/chat/stream/virtual-rows.tsx) and behind the stream while the thumb is held. This is for quickly crossing virtualized history, not the [cold-load state](states-spec.md#skeletons-109).

Step 4 (reuse `packages/ui/src/components/feedback/ring-spinner.tsx`).

## Data

| Board | Reads | Writes |
|---|---|---|
| 30, 35 header | `GET /v1/chat/conversations/:id` → `ConversationDetail { conversation, memberCount, createdBy, createdAt }`; members for the stack `GET …/conversations/:id/members`; orgs from the sidebar page; mute from `SidebarRow.muted`. | Link `GET …/conversations/:id/link`. |
| 31–33 DM headers | The DM member's `MemberProfile` (status, presence, timeZone). | Open profile is navigation only. |
| 32, 34 menus | Same as the header. | Edit topic `PATCH /v1/chat/conversations/:id`; add people `POST …/members`; archive, leave, close `POST …/conversations/:id/:action`; the rest are Slack link-outs. |
| 36, 37 tabs, bookmarks | `GET …/conversations/:id/bookmarks`, pins count `GET …/pins`. | Bookmarks `POST` / `PATCH` / `DEL …/bookmarks(/:bookmarkId)`. |
| 38 canvas | Original board: `GET …/conversations/:id/canvases/:fileId`. See [canvas loading](../development/canvas-loading.md) for the current read path. | The original board was read-only; see [current sync states](#canvas-live-sync--4-november-2026). |
| 39 list | `GET …/conversations/:id/lists/:fileId`, `GET …/lists/:fileId/view`, `GET …/lists/:fileId/items/:itemId/comments`. See `todo-sheet-spec.md`. | `PATCH …/lists/:fileId/items/:itemId`, `POST …/lists/:fileId/items`, `PUT …/lists/:fileId/view`, `POST …/items/:itemId/comments`. |
| 41 pins | `GET …/conversations/:id/pins`. | Unpin `DEL …/messages/:messageId/pin`. |
| 30, 43–47 stream | `GET …/conversations/:id/messages?before|after|around` → `MessagePage { messages, members, readCursor, hasOlder, hasNewer, backfilling }`; typing and read hints from `GET /v1/chat/events`. | Read `POST /v1/realtime/read`; typing `POST /v1/realtime/typing`. |

Gaps: adding a tab, huddles, templates, workflows, apps and moving a channel are Slack link-outs (no write routes). Bare URLs in chat text and plain-text mail share one linkifier (`apps/web/src/lib/links/linkify.ts`, 5 November 2026): a link stops at whitespace, `<`, `>`, `"` and CJK punctuation, drops trailing `.,;:!?'"*_`, keeps a closing `)`, `]` or `}` only when it is balanced inside the URL, must parse as an http(s) URL with a dot, and a `www.` link opens as `https://`. Plain-text mail used to open `www.` links over `http://`, and chat used to drop every closing bracket; no board needed, the link pill is unchanged. A failed "Open in Slack" (message, conversation or workspace link) closes the blank tab it opened and shows the failure toast "Couldn't open the link" with the reason and Retry (5 November 2026; R09 needs it drawn).

## Phase B plan (one agent, in order)

Historical build sequence for these boards. The current typing, paging and canvas rules in this spec supersede the original tasks below.

Shared primitives above are done; change them only by adding a variant. `chat-icons.tsx` is append-only. Not in scope (rows 1–3): `chat-tab-bar.tsx`, rail, activity, drafts, search, `apps/web/src/chat/chat-time.ts`, dev routes.

1. Header (30, 35): `conversation-header.tsx`, `headers/channel-header.tsx`, 20px `PresenceAvatar` size, Pending chip, muted bell (`header-actions.tsx`), header skeleton via `SkeletonScope`, narrow check at 640 / 480px.
2. DM, group and self headers (31–33) and menus (32, 34): `group-conversation-menu.tsx`, `channels/conversation-menu.tsx` (Copy submenu), `channels/conversation-commands.ts`.
3. Stream (30, 45–47): `message-stream.tsx`, `jump-to-unread.tsx` + Esc in `use-chat-keymap.ts`, typing row (`typing-indicator.tsx`, `chat-composer.tsx`, `conversation-screen.tsx`), `thread-summary.tsx` on `Avatar.Stack` with `ink-menu` copy, verify `message-item.tsx` variant A.
4. Intro and history edge (43, 44): `conversation-intro.tsx`, `self-intro-actions.tsx`, `history-edge.tsx` (skeleton rows, progress track), `history-limit-line.tsx`.
5. Tab row and bookmarks (36, 37): `tabs/conversation-tabs-bar.tsx` (order, icons, second bookmarks row), `tabs/bookmark-items.tsx`, folder menu, `apps/web/src/chat/channels/conversation-tabs.ts`.
6. Tab bodies (38, 39, 41, 42): `tabs/canvas-tab.tsx`, `tabs/list-tab.tsx` / `list-table.tsx` / `list-cell.tsx`, `tabs/pins-panel.tsx` + new `tabs/pin-row.tsx`, per-surface `EmptyState` copy, list error Try again.
7. Gate after each step: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`; one commit per step.

## Verification

`/dev/chat?state=design` (and the `types`, `loading`, `paging`, `backfilling` states) in light and dark at 1440 and a 640px split; `bun run --cwd apps/web design:styles` against the board where a counterpart exists; `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`. No layout shift: dividers, the New line, the typing row, notices and skeletons must not move the stream.

App avatars resolve workspace emoji (including aliases) inside their fixed tile. Unknown or failed icons use the existing initial fallback, never raw shortcode text. Paper app-block board `24AG-0`, annotation `24AJ-0`.

## Compact-state corrections · 28 October 2026

Paper avazal premium → T2 (`VR-1`). The message whose thread is open, in the URL or in a thread pane, keeps `alpha-4` and a 2px inset `ink-muted` bar on its left edge until the thread closes.

Paper Charlie 2 → avazal chat → `2G1E-0`. Below 576px of conversation-header width (896px when the header is a split pane's compact bar), hide the topic and huddle caption/avatars; preserve the conversation title, Join and action controls. The unread banner sits above the rows on a transparent band (`z-20`, over the hover bar's `z-10`) so message hover controls cannot cover it. Below 384px of banner width, hide the “since” suffix while preserving the unread count and Mark as read.

## Linked-message navigation

Paper Charlie 2 → avazal chat → “14 · Linked message · direct navigation” (`2GLY-0`). Opening a message link loads its surrounding history and scrolls to/highlights the target without a “Viewing a linked message” banner or return-to-latest row. Only an unavailable target shows recovery copy and a return link. Normal conversation navigation clears the target.

## Approved rich components (2026-10-28)

Source: Charlie 2 / avazal rich, refined boards 2I5X-0 through 2IX9-0.
Use the existing semantic palette in both themes. Rich details are native 14/20, controls 13/16 at 28px, metadata 12/16. Plans, task rows, containers and feedback remain inline. Cards and tables have one subtle border, 8px radius, no shadow. Cards use 12px padding. Completed tasks have muted text; status icons alone carry semantic color. Structured output uses the raised surface. Charts use neutral series with brand color only for focus. Narrow panes scroll tables internally and wrap actions.

The renderer decodes Slack container, card, carousel, context_actions, data_table and data_visualization payloads. Nested content preserves the standard block renderer. Table filtering/sorting/paging and chart detail are local view state; callback actions use the existing message action scope and provider fallback. No third-party callback proxy is introduced.

Secondary rich-message actions use the shared soft-button surface: `bg-tab`, inset 1px `border`, `hover:bg-alpha-8`, 28px height and 12px horizontal padding. Default labels use `ink-menu`; destructive labels use `destructive` on the same neutral surface. Compact actions use the same treatment at 22px. Primary actions retain their semantic fill. Updated dark/light boards 2ITN-0 and 2IX9-0.

## Quiet plan disclosure — 2026-10-29

Paper Charlie 2, avazal rich: `2M9L-0`. Plan headings fit their content,
with 8px horizontal padding, a 34px minimum height and a subtle hover fill.
Step counts and chevrons sit next to the title. Plain steps remain informational;
steps with detail retain disclosure behavior. Hovering a plan control does not
also fill the surrounding message. Status colors retain their existing meaning.

Lower tab refinement (Paper `2MFY-0`): match measured Slack tabs with
13px bold labels, 38px rows and a 2px active underline. This supersedes
the earlier 36px/medium treatment; retain Avazal font, colours and spacing.

Agent tool steps (Paper avazal rich `2MG9-0`): use 30px single-line rows
with 13px labels. Shell-prefixed tasks show “Run command”; file reads show
the filename. Expand to reveal the exact command/path in the existing code
block with copy support. Preserve rich descriptions, outputs and sources.
Keep the outer plan rail, removing the redundant nested rail around details.

## Channel tab icons · 29 October 2026

Every channel tab has a leading 14px regular-weight Phosphor icon with the existing 6px gap: Messages uses ChatCircle, Files uses Paperclip, Pins uses PushPin, canvases use Note, and lists use ListChecks. Icons inherit the tab foreground and are decorative for screen readers. Keep the existing underline, counts, truncation and horizontal scrolling. The canvas reader/editor boards `2KM1-0` and `2KZ4-0` in [the Files design](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-M-0) reflect this update, using Charlie's Slack screenshot as the reference.

Connected Slack canvases open directly in the inline editor, using approved editor board `2KZ4-0` as the default state. No initial Edit action or separate read gate. Edit/Markdown switches representations; edits autosave locally and write to Slack through [automatic sync](#canvas-live-sync--4-november-2026).

## Canvas save and sync toolbar · 29 October 2026

Historical toolbar design. [November live sync](#canvas-live-sync--4-november-2026) replaces the manual Sync to Slack action and its confirmation. The editor details and validation below still record the October design work.

Use one compact, document-width toolbar inside the canvas scroll area. Save status sits on the left; representation, Sync to Slack, conflict review and an accessible Open in Slack icon sit on the right. Use the existing soft button style for sync. The controls, document title and canvas body share one scroll container. Nothing inside the document is pinned: the status and controls scroll away with the title, leaving no extra clipping boundary beneath a muted label. Controls wrap at narrow widths instead of forcing horizontal overflow.

Status distinguishes unsaved changes, saving, saved draft, synced content and failed save. A failed save exposes Retry save. Saved in Avazal does not imply written to Slack. Sync retains the existing confirmation, generation checks, operation polling and unknown-outcome blocking. Automatic outbound replacement remains deferred because the provider has no atomic revision precondition.

Paper editor board `2KZ4-0` now shows the toolbar and scrolling title. References: [Attio's separate publish toolbar](https://mobbin.com/screens/db75ac0c-675b-4ef8-96b5-d27bc3948619), [Cursor's save progress beside its action](https://mobbin.com/screens/74dd6ae8-7e77-4ab0-a711-334d855a650b), [Cursor's saved state](https://mobbin.com/screens/2111b4b5-c72e-4287-941d-732ff20961e4). These demonstrate action/status placement, not equivalent sync semantics. Mobbin returned no relevant Codex screen, so no Codex-specific behaviour is claimed.

### Document block boundaries

Terminal code blocks, lists, quotes, tables and dividers leave a blank paragraph below them, including when opening imported Markdown. Click that paragraph or use Arrow Down to continue writing outside the block. Enter inside code preserves code newlines. Use Milkdown's trailing plugin so every supported block shares this behavior. The blank paragraph must not accumulate through edits, undo or Markdown round trips.

Reference: [Notion editing basics](https://www.notion.com/help/writing-and-editing-basics). This is a block-navigation requirement, not a claim of complete Notion parity. Paper canvas board `2MIY-0` records the interaction.

Validation, 29 October 2026: 57 Chrome scenarios passed across editor interactions, persistence and canvas-save stress coverage. The full run passed 55; the narrow-screen mount timed out during the build and passed in isolation, and the arrow test passed after replacing its ambiguous document-end setup with typing from an empty editor. Ten boundary cases cover six terminal block types, arrow navigation and three repeated edit/delete/undo sequences. Both original code-exit regressions failed before the change. Typecheck, lint, knip and unit suites pass. React Doctor remains 76/100 with existing diagnostics. Live Notion comparison was unavailable in connected Chrome; do not infer complete Notion parity from this coverage.

### Selection toolbar refinement

Use the shared floating-panel and dropdown-menu components, never a native select. Keep Text/Heading 1–3 in an icon-led menu with the current style checked. Show bold, italic, strikethrough, inline code and link directly; there is no overflow menu for a single action. Active marks have a filled state. Menu actions retain the text selection and return focus to the document. Code-block selections do not show prose formatting. Keep the toolbar within the editor width.

References: [Attio selected-text toolbar](https://mobbin.com/screens/dfa751fd-6d3b-481b-bb10-c54db588cca5), [Notion formatting menu](https://mobbin.com/screens/f496e09a-815b-4c2e-9253-3db3b53db191), [Notion link control](https://mobbin.com/screens/4acb3a13-ddf8-4b60-9eae-e6ade2cc4dd3). Paper `2MN2-0` captures the minimal scope; comments, AI and colors remain outside it.

Toolbar validation, 29 October 2026: 51 Chrome scenarios passed, covering 15 toolbar interactions and 36 existing Markdown cases. Verified heading conversions, toggled marks, partial selections, undo, links, unsafe-link rejection, cancel/Escape, keyboard movement, click-away focus, code-block suppression, and light/dark narrow layouts. A full-document selection anchor now uses the first content position so the toolbar does not overlap the selected first line. React Doctor reports 100/100 for this branch's changes. Reference evidence supports the minimal interaction model, not complete Notion parity.

The final style-menu pass also verifies the H1/H2/H3 trigger label after whole-document conversion. This caught and fixed reading the document node instead of its selected text block. All 15 toolbar scenarios were rerun after that correction.

### Automatic Slack sync

October design, superseded by [November block sync](#canvas-live-sync--4-november-2026). Use the [current save and sync timing](../plans/canvas-live-sync.md#original-recommendation-a-with-presence-over-the-existing-hub) rather than the October timings below.

Connected canvases save the local draft after 600ms idle, then enqueue its saved revision after another 750ms idle. Remove the routine sync button and replacement confirmation. Use one quiet saving/syncing/synced status; only failures, reconnects and conflicts expose actions. A deterministic request identity per saved revision recovers acknowledgement loss and reloads without duplicate writes. Persisted drafts resume syncing when reopened; once queued, the existing worker completes independently of the browser. Do not call a draft synced until remote readback verifies it. Genuine conflicts and uncertain outcomes pause new writes. Slack lacks an atomic conditional write, so the provider's existing read/check/write race limitation remains.

New typing during a verified publish is preserved and rebased only for that same author's newer draft on the published base. Other authors and genuinely changed remote bases remain conflicts. Refresh publication metadata without replacing a dirty editor buffer.

### Canvas section rail

Paper `2MPI-0` on the approved canvas board records the left gutter outline. Render the document title and body headings as compact marks, with shorter marks for deeper headings. Use 2px ticks at a 10px vertical pitch, with widths 12/10/8/6px by heading depth. Idle ticks use muted ink; active, hover and focus use foreground ink, including the focus outline. No primary or brand color. The current section has `aria-current`. Hover/focus shows the heading through the shared tooltip. Activating a mark scrolls only the canvas, preserving the editor selection for pointer navigation. Keyboard activation jumps immediately; pointer navigation respects reduced motion. Live heading changes and content resizes update the rail. Hide it for documents without body headings, Markdown source mode and canvas panes narrower than 640px. Bound long outlines to the viewport with independent scrolling.

References: supplied Slack/Capy screenshots and [Notion compact outline](https://mobbin.com/screens/5e0de26e-3e6b-4892-9a94-31acb58635e1). No new API or persisted document metadata.


### Shared document typography · 29 October 2026

Paper annotation `2MS8-0` on `2MIY-0` governs the cleanup. Keep the system font and 680px column. Files and canvases share body 15/24, H1 24/32, H2 20/28 and H3 16/24, with 600-weight headings. The separate canvas title is 28/36. Reader and editor share block geometry: 8px paragraph gaps, 24px before sections, 8px after headings, 2px between list items and 4px before nested lists. First blocks have no preceding margin. Toolbar top padding and toolbar-to-title spacing are 16px; title-to-body spacing totals 16px.

Use consistently styled monochrome 14px checkboxes in both modes, inherited-color links with muted underlines, 13/20 code, subtle code surfaces, body-color quotes and 14/22 tables with muted header backgrounds. Preserve all document content and editor behavior. References: Notion document hierarchy, Attio compact controls and Mintlify technical blocks from the audit; these are Avazal values, not a claim of pixel parity with external apps. Verify actual block rectangles across Read/Edit with identical content, both themes, narrow panes and all existing editor/sync regressions.

Validation: five typography cases compare block rectangles across Read/Edit at 1440px and 375px in light/dark, confirm shared Files/canvas text metrics and preserve checkbox edits. All 79 editor/toolbar/save regressions and eight outline checks passed; the first regression run passed 77, with a polling timeout and a Vite ECONNRESET overlay passing on targeted rerun. Repository checks and the signed desktop build passed. React Doctor retains only the two pre-existing sync diagnostics. Evidence: `.audit/files-sync/typography-*.log` and `screenshots/typography-*.png`.

### Full document click-to-edit area

Keep the 680px text column but move horizontal gutters and bottom padding inside the contenteditable surface. The editor and its Milkdown wrappers stretch to fill remaining canvas space for short documents. Native caret placement handles clicks beside a line and below the content. Keep toolbar, section rail, read mode and source mode separate; do not intercept clicks or synthesize editor transactions. Paper canvas board `2MIY-0` records this behavior.

### Canvas header simplification · 29 October

Paper board `2MSH-0` duplicates the approved Slack shell and replaces the document controls. Keep the source filename in a small, truncated 12px row. Render headings exclusively from Markdown; never inject the source filename into the body or mutate Slack content merely by opening it. The first H1 uses the shared 24/32 document scale. Use a single code icon to toggle source mode on connected canvases, with a tooltip and accessible state. Normal sync is a muted icon with details on hover/focus, not a sentence above the document.

Remove the comparison editor and Review changes action. A genuine conflict pauses autosync and exposes a compact Sync paused popover with Use Slack version and Use my version. Existing immutable revisions remain in storage; the current history UI lists source revisions, not local drafts. Choices require a saved draft, preserve revision/generation guards, and fail safely if either side changes. Unknown writes remain paused and must not report success. Failed saves remain actionable. Reference: Notion document header, https://mobbin.com/screens/fa0f3ae6-c4cc-432f-87ba-77e66f63146e. No claim of exact external parity.

Paper board `2N4B-0` shows the compact sync choice in the same Slack shell. If someone types while a choice is saving, preserve that newer text and save it against the resolved base. Verified with a delayed response, both version choices, a stale revision rejection, and editable H1 content that autosyncs without renaming the file. Light/dark and narrow/wide previews use the production document components.

### Raw Markdown theme · D2

Use Paper `Documents` / `D2 · Drive · Markdown mode (raw, editable) · Dark`, board `1EB8-0`, as the shared source-editor theme for Files and canvases. Geist Mono 13/20, 12px faint line numbers in a 52px gutter, 12px top inset, borderless panel, subtle active row. Headings are foreground semibold with muted syntax; links and YAML keys cyan, inline code and strings green, list/task markers and numbers yellow, destinations/comments muted. Use the existing code color tokens for light/dark. Keep the newer compact header controls. This applies to raw source mode, not prose typography.

Paper source-mode board: `2NEK-0` (07 · Canvas · Markdown source · D2 theme), using a clone of D2’s source content inside the current Slack shell.

## Canvas live sync · 4 November 2026

Paper boards: "12 · Canvas live · editing together · Dark (117)" and "12 · Canvas live · states · Dark + Light (118)" on "Avazal run". Plan: `docs/plans/canvas-live-sync.md`. These replace the Publish to Slack button and the "Not published to Slack" and "Synced with Slack" text in the tab row.

Tab row, right side, left to right: people here, sync status, then the existing source, copy, open and more buttons. 8px gap between the stack and the status slot.

### Sync status

A 28px slot with a 15px Phosphor regular icon in `text-icon`. Label text is 12/16 `text-ink-muted` with a 2px gap after the slot. Only states that need attention have a label.

| State | Icon | Label | Behaviour |
| - | - | - | - |
| Synced | `CloudCheck` | None | Tooltip "Synced with Slack · just now". |
| Syncing | `CloudArrowUp` | None | Shows only if syncing lasts more than 1s, so typing never flickers. |
| Offline | `CloudSlash` | Offline · saved here | Edits keep saving and sync on reconnect. |
| Failed | `CloudWarning` | Couldn't sync | Quiet `Retry` text action, 12/16 medium `text-ink-secondary`. Sync also retries on its own. |
| Paused | `Pause` | Sync paused | Opens the existing version choice. Only for older drafts that clash when merged on open. |

No green dot and no brand button anywhere in this flow.

### People here

The shared `AvatarStack` at size 20: up to 3 avatars, then `+N` in 12/16 medium `text-ink-muted`. Someone in Slack gets a 12px badge at the bottom right with radius 4, `bg-raised`, a 1px panel ring and an 8px monochrome Slack mark. Pressing the stack opens a 220px popover with 28px rows: 16px avatar, name in 13/16 `text-ink-body`, then Editing, Viewing or In Slack in 12/16 `text-ink-faint`.

### Avazal caret

A 2px bar, radius 1, in `ink-secondary`, the same for everyone. Its height matches the native caret of the block it sits in, aligned with the glyphs: 17px on body text (14/22), 19px on H3 (15/22), 20px on H2 (17/24) and 29px on H1 (24/32). These were measured in the canvas editor on 4 November. The board's fixed 20px was 3px too tall on body text and 9px too short on H1. The name label sits below the caret so it doesn't cover the line being read: 18px tall, 6px side padding, radius 0 4 4 4, `ink-secondary` fill, 11/14 medium text in `panel`. The name shows for 2s after the caret moves, then on hover. Selection uses `selected`. No colour per person.

### Editing in Slack

Sits in the left gutter of the block: "Priya · editing in Slack" in 12/16 `text-ink-faint`, 8px gap, 16px avatar, ending 14px left of the text column. The block gets `alpha-4` fill with a 4px outset and no border or bar. Below 900px of panel width, show the avatar only with the name on hover. It appears when `file_change` names the editor and clears after 15s of quiet. On 4 November, real Slack sent `file_change` in batches while someone typed: 4–7s after typing started or stopped, and up to 9.2s apart during continuous editing. An 8s clear would blink off mid-edit. A remote change lands with the same fill and fades over 1200ms; with reduced motion there's no fade.

### Restore toast

The shared `Toast` in the panel stack: done icon, title "Your paragraph was replaced", detail "Priya edited it in Slack", action Restore with key Z, the standard 6s undoable timing. The replaced version also stays in history.

### Data

| Surface | Reads | Writes |
| - | - | - |
| Sync status | Document sync state over the existing `Changed` hint. | Retry reuses the sync operation. |
| People here, Editing in Slack | `file_change.user_id` for Slack people. `DocumentPresence` hub signal for Avazal people. | `DocumentPresence` POST, at most 4 per second. |
| Avazal caret | `DocumentPresence { documentId, memberId, blockId, offset }`. | Same. |
| Restore | Revision history. | Restore revision. |

### Gaps

Parked until their APIs land. First PR: sync status, Slack people, Editing in Slack, Restore. Second PR: Avazal carets and Viewing or Editing presence. Board 38 and the [October automatic-sync design](#automatic-slack-sync) above still describe the earlier flow where they differ; this section wins.

Built in the first PR (5 November):

- **Sync status:** all five states. Reconnect uses the Failed slot with the label "Reconnect Slack to sync" and a Reconnect action. The board has no state for this.
- **Paused:** opens the existing version chooser. The trigger shows the `Pause` icon in the 28px slot, then "Sync paused".
- **Slack people:** Slack editors seen in the last two minutes. Anyone who edited in the last 15s reads "Editing in Slack" in the popover; everyone else reads "In Slack".
- **Restore toast:** uses the shared action toast with a Restore label. The Files screen now has a panel toast host too.

Still open, with the boards needed:

- **Editing in Slack marker:** it marks only the first changed block. Edits to several blocks need a board.
- **Canvases opened from Files:** they don't receive the live `canvas` event, because the chat event stream only runs on the chat page. They pick up Slack edits from the 15s document refresh instead.
- **Live merge:** a Slack edit merged into the editor while you type re-mounts the editor, so the caret moves. PR 2's Yjs work fixes this; until then, the board should show where the caret lands.

## Compact density · 4 November 2026

Charlie chose Option B on Paper Charlie 2 → "Avazal chat · compact" (C0–C8), measured against Slack with the same `#team` content. The boards it replaced are on "Avazal run · superseded". Message text is 14 / 20 (`--text-message`), matching the composer. Rows are `px-6`, 6px top and bottom, 4px before a follow-up. Avatars are 32px, radius 8, with an 8px gap. Extras sit 4px below the text. Reactions and thread summaries are 22px, the add reaction button 28px wide, and quiet day dividers 32px. Thread root is `py-2`, replies `pt-1.5 pb-0.5`. The channel header, tabs and composer don't change. Sidebar rows are 26px with no gap, section labels 28px, sections 12px apart (`sidebar-spec.md`).

Not decided, so not built: mentions-only sidebar counts. The hover bar on C3, C4, C7 and C8 is replaced by "Message hover toolbar" (`message-spec.md`). Inline video stays native until boards 111–116 are built.

### Slim header · 14 November

Charlie asked for a slimmer, quieter Slack header. The title row drops from 44px to 40px and the tab row from 36px to 32px (80px → 72px in total). The name is 14 / 20 semibold, matching message text. The source mark, member stack, bell and More are 24px, and the member stack loses its outline. Tab glyphs line up under the source mark. The shared side-pane and home headers follow at 40px, so a thread pane's header lines up with the conversation's. Tabs keep their glyphs: text-only tabs were tried and reverted in #265. The underline `md` tabs (home and details tabs too) are now 32px with a 16px gap.
