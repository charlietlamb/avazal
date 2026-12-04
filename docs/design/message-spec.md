# Message spec

Source: Paper file "Charlie 2" (`01M5MVWX9965G95805FF0ZCJZP`), page "Avazal run", section 5 "Messages and message types", row 5 boards (y=5400). Values were read once with `get_jsx` (dark only) and mapped to tokens with the hex tables in `shell-nav-spec.md`, `home-screens-spec.md`, `conversation-spec.md` and the additions below. Board JSX dumps for re-reading without Paper: `get_jsx` on the node ids listed per section.

Owner decisions that override the boards:

- Keywords in code are cool blue (`code-keyword` dark `#9DB8F0`), never purple. Light stays brand `#1200FF`.
- `Sending…` stays hidden on outbox rows (no line until a status needs action) so nothing shifts on every send. Unsent rows have no Edit.
- Board 71 (Linear previews) is parked. Board 72 (agents, approvals) needs nothing beyond app blocks (58–61): agents are apps, the approval card is a framed blocks attachment, the resolved line is an app context block.
- Links stay pills (board 50). The underlined blue "runbook" text link in board 49 is not used.

## Hex to token additions

| Paper | Token |
|---|---|
| `#FFFFFF26` quote bar, unchecked box ring | `line-strong` (`QuoteBar`, `packages/ui`) |
| `#5A5A5C` 3px dot separator | `ink-subtle` (`Dot`, `packages/ui`) |
| `#8A8A8C` system pill verb text | `ink-faint` |
| `#FFFFFF14` hovered/open pill or chip fill | `alpha-8` |
| `#FFFFFF24` hovered/open pill or chip ring | `line-strong` |
| `#FFFFFF0B` quiet block button fill | `tab` |
| `#FFFFFF13` open hover-bar button, picker selection | `alpha-8` |
| `#34D3991A` / `#34D399` copied chip, live call tile | `success/10`, `success/12`, `success` |
| `#000000A6` + `#FFFFFF33` ring play badge | `media-scrim` + `ring-edge` |
| `#232326` tooltip / hint surface | existing `Tooltip` surface |
| `#9DB8F0` code keyword (dark) | `code-keyword` |

## Composition

| Primitive | Path | API | Used by |
|---|---|---|---|
| `QuoteBar` | `packages/ui/src/components/quote-bar.tsx` | `className?`; 3px `rounded-2xs` `line-strong` bar | rich-text quote, `MessageShare` |
| `Dot` | `packages/ui/src/components/dot.tsx` | `className?`; 3px `rounded-2xs` `ink-subtle` | DM status line, outbox lines, share footer, thread summary |
| `Message` | `chat/message.tsx`, parts in `chat/message/` | `Message` (provider: `message`, `place`) exposing `{ state: { message, target, bar, editing, overlay, threadOpen }, actions: { api, setOverlay, closeOverlay, startEditing, stopEditing, hover } \| null, meta: { speaker, conversation, own } }`; parts `Row` (`className` inset), `Avatar`, `Gutter`, `Content`, `Header`, `Author`, `Time`, `Edited`, `Broadcast`, `Body` (`tone`), `Thread`, `HoverBar` | `StreamMessage`, `FollowUpMessage`, `ThreadRootMessage`, `ThreadReplyMessage`, `DeletedMessage`, `OutboxMessage` (header only) |
| `MessageMenu` | `chat/message-menu.tsx`, parts in `chat/message-menu/` | root (trigger + 260px content, runs `data-shortcut` keys), `Item` (`shortcut`, `onSelect`), `Icon`, `Label`, `Note`, and one item per action: `MarkUnread`, `Remind` (submenu), `CopyLink`, `CopyText`, `Pin`, `OpenInProvider`, `Edit`, `Delete`; composed by `message-menu/message-more-menu.tsx` | hover bar More |
| App blocks | `chat/blocks/block-view.tsx` (`BLOCK` registry), `chat/controls/control-view.tsx` (`CONTROL` registry) | `{ block, id }` / `{ control, id, label }`; one component per kind in `chat/blocks/` and `chat/controls/` | `AppBlocks` |
| Rich text | `chat/rich-text.tsx`, `chat/rich/rich-block.tsx` (`RICH_BLOCK`), `chat/rich/rich-inline.tsx` (`INLINE`) | one component per block and inline tag in `chat/rich/`; jumbo emoji through `RichTextContext` | every message body |
| `MessageShare` | `chat/message-share.tsx` | `share` | `ChatAttachment` |
| `FieldGrid` + `.Field` / `.Label` / `.Value` | `packages/ui/src/components/field-grid/field-grid.tsx`, rich-text glue `chat/rich-field-grid.tsx` (`RichFieldGrid`, fields `{ label, value, wide }`) | `size: "block" \| "card"`, `Field span="column" \| "full"`, `Value render={<RichTextView … />}`; label above value: label 12 / 16 medium `ink-faint`, value `block` 14 / 20 `ink` in 280px columns `gap-x-8 gap-y-3`, `card` 13 / 18 `ink-body` in 140px columns `gap-x-6 gap-y-2`, long fields full width, `gap-0.5` inside a field | app block fields (58), legacy card fields (56), approval card (72) |
| `MediaRowCard` | `chat/media-row-card.tsx` | `tile` (glyph), `tone: "live" \| "quiet"`, `title`, `detail` (node), `action?` (`BlockButton`-styled link); `ATTACHMENT_CARD` row `items-center gap-3 p-3`, 32px `rounded-md` tile (`live` `success/12` + `success` glyph, `quiet` `alpha-4` + `icon`), title 14 / 20 semibold `ink` (`quiet` call ended: `ink-secondary`), detail 12 / 16 | call live / ended, remote file block (61) |
| `ImageGrid` | `chat/image-grid.tsx` | `files`; 2+ images: 420px wrap, two 208 × 128 tiles per row, 4px gap, outer corners `rounded-md`, `ring-1 ring-border ring-inset`, max four tiles, the fourth carries `+N` (20 / 24 semibold `ink` over `media-scrim`) | message files |
| `MentionCard` | `chat/mention-card.tsx` | `memberId`; 300px `PreviewCard`/hover popover opened after 400ms on a person mention; see 69 | `MemberInline` |

## Message row (48), reactions (62), threads (63)

`get_jsx 23U5-0`.

Consecutive eligible messages from the same author within five minutes share one header. A new day, the unread boundary, a broadcast reply or incoming provider blocks start a new group; a message with replies does not group with the next message. See the [stream grouping rules](../../apps/web/src/chat/messages/stream-items.ts).

| Element | Value |
|---|---|
| Row | `px-6 py-1.5`, 8px gap, 32px avatar `rounded-md` 1px `avatar-edge`, set 1px below the name row (`mt-px`) so the name sits a touch higher, as in Slack. A message followed by a grouped follow-up has no bottom padding; a follow-up is `pt-1`, and the last in a group adds `pb-1.5`. Hovered, editing or thread-open row `fill-card`. |
| Header | `h-5`, `gap-1.5`: name 14 / 20 semibold `ink`, `AppTag`, 12 / 16 `ink-muted` 12-hour time, `(edited)` 12 / 16 `ink-muted`. |
| Column gaps | header→body none; with extras (files, reactions, thread, blocks) `mt-1`; rich blocks inside the body `gap-1.5`. |
| Gutter time | follow-up rows: 32px slot, 10 / 12 `ink-muted` right-aligned, `h-5` centred, visible on hover only. |
| `AppTag` | `h-4 px-1 rounded-xs bg-chip`, `text-3xs` medium `ink-muted` "App". |
| Reactions | `reactionPill` unchanged (own `ink/10` + `ink/25`, other `alpha-4` + `border` + `ink-muted`, `h-5.5 px-2 rounded-sm` 12 semibold), add button `w-7 h-5.5` 14px glyph `icon`. The [shared emoji tooltip](../../apps/web/src/components/chat/emoji/emoji-tooltip-content.tsx) shows a 64px preview above the shortcode and reactor names. |
| Thread summary | `h-5.5 -ml-1 pl-1 pr-2 rounded-md gap-2 w-fit`: `Avatar.Stack` 20, "3 replies" 13 / 16 semibold `ink-menu`, "Last reply today at 10:02 AM" 12 / 16 `ink-subtle`. Hover / focus: `bg-alpha-4 ring-1 ring-border ring-inset`, the last-reply text swaps for "View thread" 12 / 16 `ink-muted` + 12px chevron `ink-muted` in the same slot (no width jump below the row). |
| Broadcast reply | `h-4.5 gap-1` above the body: 12px reply glyph `ink-faint`, "replied to a thread:" 12 / 16 `ink-faint`, root text 12 / 16 medium `ink-muted` truncating (`thread.rootPreview` from the API; hidden when null). |

## Rich text (49) and inline pills (50)

`get_jsx 23XB-0`.

| Element | Value |
|---|---|
| Bold | `font-bold text-ink`. |
| Italic | `italic`. |
| Strike | `line-through text-ink-faint`. |
| Underline | `underline underline-offset-3`. |
| Inline code | `h-5 px-1.25 rounded-item bg-chip`, Geist Mono 12 / 18 `ink-menu`. |
| Quote | `flex gap-3 py-0.5`, `QuoteBar`, 15 / 22 `ink-muted`. |
| Lists | no wrapper indent; rows `flex gap-2`; marker `w-4.5 text-right` 15 / 22 `ink-faint` ("1.", "a.", "•"); each nesting level `pl-5`. |
| Emoji | Jumbo: 32 / 36 (`text-jumbo`). Inline emoji use the [shared emoji tooltip](../../apps/web/src/components/chat/emoji/emoji-tooltip-content.tsx): a 64px glyph over the shortcode, after the inline trigger's 300ms hover delay. Don't add a native `title` to the glyph. |
| Reference | [`InlineRef`](system-reference.md#actions-inline-content-and-forms): 1.3em `rounded-tile` `chip` tile, 5px sides, no ring, 0.93em muted `icon` glyph 4px before a medium `ink-menu` label, detail regular `ink-subtle` (link domain, "3 messages"). Channels are references: muted `#`, lock for private, the other company's tile for shared. Colour: swatch in the icon slot, Geist Mono label. Hover / open: `bg-alpha-8`. |
| Mentions | People, groups and broadcasts only. `InlineRef` with no icon, the same shape as references: `tone="mention"` (`mention` on `mention-surface`) for others, `tone="attention"` (`attention` on `attention-surface`) when it includes you (you, a group you're in, @here, @channel, @everyone). No face, no ring. |
| User group popover | 240px, `p-1`, header `h-6.5 px-2` 12 / 16 medium `ink-subtle` "@design-team · 4 members"; rows `h-7 px-2 gap-2` 16px face, 13 / 16 medium `ink-secondary`, your own row adds "you" 12 / 16 `ink-subtle`. |

When a member isn't resolved yet, [MemberName](../../apps/web/src/components/chat/members/member-name.tsx) paints a skeleton rather than showing “Unknown”. Channel references open the channel; group mentions disclose members; broadcasts stay inline. Right-click a link pill, preview card, or read-only bookmark with a URL for the [link menu](../../apps/web/src/components/chat/message/link-context-menu.tsx). While it is open, press bare `L` to Copy link (with a “Link copied” toast) or bare `O` to Open link. The menu does not change the normal click action. The [editable bookmark menu](../../apps/web/src/components/chat/tabs/bookmarks/bookmark-link.tsx) offers Edit bookmark (`E`) and Remove (`⌫`), plus Copy link (`L`) if there is a URL; it has no Open link item.

## Code (51) and snippets (52)

`get_jsx 240X-0`.

| Element | Value |
|---|---|
| Code block | `w-160 max-w-full`, `pt-2 pb-2.5 px-3`, `gap-1.5`, `rounded-control bg-raised ring-1 ring-inset ring-border`. Header `h-4`: language Geist Mono 11 / 16 `ink-subtle` grows; copy chip `h-5 px-1.5 rounded-item gap-1 bg-chip`, 12px glyph, "Copy" 11 / 14 medium `ink-secondary`, visible on hover / focus only; copied for 1.5s: `bg-success/10`, tick + "Copied" `success`. Lines Geist Mono 12 / 18, plain `code-plain`, comment `code-comment`. No language: no header row, `py-2.5`, the copy chip floats `absolute top-2 right-2` on hover. |
| Snippet | 640px card `rounded-control bg-raised ring-1 ring-inset ring-border overflow-hidden`. Header `h-8 pl-3 pr-2 gap-1.5`, bottom inset `border-subtle`: 13px kind glyph, name 12 / 16 medium `ink-menu`, "48 lines" 12 / 16 `ink-subtle` grows, 22px download icon button `rounded-item` 13px glyph `ink-faint`. Body `py-2 px-3` folded at 8 lines (144px) with a 40px fade to `raised` at the bottom. Footer when folded: `h-7.5` centred, top inset `border-subtle`, "Show all 48 lines" 12 / 16 medium `ink-muted` (toggles; "Show less" when open). Height reserved from the file size before the text loads. |
| Snippet fallback | `FileChip` then "Preview unavailable, the file still downloads." 12 / 16 `ink-subtle`, `gap-1.5`. |

Syntax highlighting loads lazily and falls back to plain mono for unknown languages or loader failure. Keep line numbers as CSS counters so they don't enter copied text; wrapped lines keep one number and align to the code column. See the [shared code block](../../packages/ui/src/components/code/code-block.tsx) and `/dev/code-blocks` for examples.

## Files (53) and images (54)

`get_jsx 244X-0`.

| Element | Value |
|---|---|
| File chip | `h-6 pl-1.5 pr-2 rounded-sm gap-1.5`, `bg-alpha-4 ring-1 ring-inset ring-border-subtle`, 13px kind glyph (tinted per kind), name 12 / 16 medium `ink-menu` capped at 200px, size 12 / 16 `ink-subtle`. Hover / focus: `bg-alpha-8 ring-line-strong`, name `ink`, the size slot swaps for a `w-10 h-4.5 rounded-tile` download button with a 12px glyph (same width reserved, nothing moves). Remote: detail "Google Drive ↗". Chips wrap in one row `gap-1.5`. |
| Single image | box from Slack's size fitted into 420 × 260, or the full 420 × 260 if dimensions are unknown, `rounded-md ring-1 ring-inset ring-border`, reserved before load. |
| Several images | `ImageGrid`. |
| Image unavailable | keeps the same reserved box, `rounded-md bg-fill-card ring-1 ring-inset ring-border`, centred `gap-1.5`: 20px broken-image glyph `icon`, "Image unavailable" 13 / 20 medium `ink-body`, file name line 12 / 16 `ink-faint` ("pricing-hero-v1.png couldn't be loaded."), Try again where available. With a source, make up to three quiet attempts before showing the failure state; until then the reserved box stays as the loading placeholder. With no source, show the failure state directly. |

The [image loader](../../apps/web/src/components/chat/media/use-image-load.ts) probes in the background only after entering the failed state and only if the first source URL starts with `/`. It backs off to a 30-second interval and retries the visible image when the probe succeeds. The [inline file renderer](../../apps/web/src/components/chat/surfaces/file-image.tsx) supplies at most one URL, so recovery retries that URL rather than switching from a thumbnail to a full-image URL. Separately, the [Slack file handler](../../packages/slack/src/provider/files/slack-files.ts) can serve the original for a thumbnail request when no thumbnail URL is available.

### Audio attachments

Audio files use [AudioPlayer](../../packages/ui/src/components/audio-player/audio-player.tsx) instead of a file chip. The quiet 400 × 48 card shrinks to its container; show the play control, truncated filename, size, duration, scrub and speed. Reuse the shared media store, scrub and speed controls rather than starting a second playback model. When playing, show elapsed / duration; use the provider duration if the element does not yet know it. Buffering waits 300ms before showing a spinner. If playback fails, disable Play and show Unavailable; reserve the download slot so revealing it doesn't move the card. Keep Open in Slack in the message hover bar. [Starting one chat player pauses any other audio or video](../../apps/web/src/components/chat/video/playback/use-one-playing.ts). Preview with `/dev/chat?conversation=chcv_c0audio`. See the [video player spec](video-player-spec.md) for video, the lightbox and fullscreen behavior.

### Referenced chat messages

Use [MessageRef](../../apps/web/src/components/chat/message-ref/message-ref.tsx) for linked messages (Paper “Message refs · premium · round 1”, B “Hairline card”). The 560px timeline card gives the source place its own row; the compact Todo card puts it beside the author. Keep source, person and time visible and use the shared skeleton, private and missing states. The open overlay goes to the source message; links and Show more stay independently operable above it. Clamp to three lines with an ellipsis, not a fade, and show expansion only when text overflows. If the message is unavailable, give the actual reason and keep Open in Slack where a source link exists.

## Unfurls (55), legacy attachments (56), shares (57)

`get_jsx 247E-0`.

| Element | Value |
|---|---|
| Card | `ATTACHMENT_CARD`: `w-120 max-w-full p-3 gap-1 rounded-md ring-1 ring-inset ring-border`. |
| Source line | 14px `rounded-xs` icon, 12 / 16 `ink-faint`. |
| Title / text | 14 / 20 semibold `ink`; 13 / 18 `ink-muted`. |
| Media | `h-57 mt-1.5 rounded-sm ring-1 ring-inset ring-border-subtle`; video adds the play badge: 48px `rounded-full` `media-scrim` + `ring-1 ring-inset ring-edge`, 18px play glyph `media-ink`. |
| Thumb | 64px `rounded-sm ring-1 ring-inset ring-border`, right side, `gap-3`. |
| Legacy card ("Quiet card", direction A) | the app card surface (`CARD_SURFACE`: `w-140 rounded-lg bg-fill-card shadow-frame`, `data-app-card`), `px-3.5 pt-2.5 pb-3 gap-1`, no colour bar. Source line: 16px `rounded-tile` author face (`ContactAvatar`, initials when the icon is missing or broken) + 13 / 20 `ink-muted` name, then `ink-subtle` "· footer · Today at 3:02 PM"; the footer is dropped when it repeats the sending app's name. Title 14 / 20 medium `ink`, two lines max, underline on hover; a leading `#508` or `ENG-12` ref splits into 13px mono `ink-faint`. The attachment colour is a 6px dot before the title (data colour, any hex). Text 13 / 20 `ink-faint`. Fields up to 48 characters form one wrapping meta row (`ink-subtle` label, `ink-body` value, `Dot` between); longer or multi-line fields fall back to full-width `FieldGrid size="card"`. Image `h-57`, or a 64px thumb on the right. Pretext stays above the card. Options B (entity row) and C (header strip) were rendered and not taken. |
| Share | `w-140 max-w-full gap-3`, `QuoteBar`; content `py-0.5 gap-1`: 16px `rounded-tile` face + 13 / 18 semibold `ink-menu` author + 12 / 16 `ink-subtle` "in #eng · Monday"; text 15 / 22 `ink-body`; footer `pt-0.5 gap-2.5`: "View message" 12 / 16 medium `ink-muted`, `Dot`, "4 replies" 12 / 16 `ink-subtle` (`preview.replyCount` from the API; hidden when 0 or null). |

## App blocks (58–61)

`get_jsx 24AG-0`, `24D5-0`.

| Element | Value |
|---|---|
| Layout | blocks without fields or buttons render inline in the column, no outer card, `w-160 max-w-full`, `gap-2.5`. Text inside blocks is 14 / 20 `ink-body` so message text stays loudest. |
| App card (Paper "App cards · round 1", A1) | blocks with fields or buttons sit in one `w-140 max-w-full rounded-lg bg-fill-card shadow-frame overflow-hidden` card (`data-app-card`). Body `px-3.5 py-3 gap-2.5` holds text, fields and context together; consecutive button rows form a footer `bg-fill-footer px-3.5 py-2.5` with a top `border`. There is no colour bar: a Slack attachment colour is a 6px dot at the start of the source line (16px icon, shown only when the app sends one, + name), which leads the first section. Labelled links inside the card are plain text that underline on hover, not pills; bare URLs stay pills. Trailing context blocks sit below the card. |
| Header block | 16 / 22 semibold `ink`. |
| Section + accessory | text grows, accessory right, `gap-4`. |
| Divider | 1px `bg-border`, full width. |
| Fields | `FieldGrid size="block"`. |
| Image block | `h-40` card `rounded-md ring-1 ring-inset ring-border bg-raised`. |
| Context | 16px `rounded-tile` images, 12 / 16 `ink-faint`, `gap-1.5`. |
| Table | raised card `w-160 rounded-md ring-1 ring-inset ring-border-subtle bg-raised overflow-hidden`; header `h-8 px-3.5 gap-5 bg-alpha-4` 12 / 16 medium `ink-subtle`; rows `h-9.5 px-3.5 gap-5` top inset `border-subtle`, cells 13 / 18 `ink-body`, first column 12 / 18 `ink-secondary`, numbers right-aligned tabular `ink`, muted columns `ink-muted`; zebra `fill-card` on even rows; footer `h-8.5 px-3.5` "Show 4 more" 12 / 16 medium `ink-muted` grows + "9 rows" 12 / 16 `ink-subtle`. |
| Buttons | `h-6.5 px-2.5 gap-1.5 rounded-control` 12 / 16 medium. Primary `action-primary` + `primary-foreground`. Default `bg-tab ring-1 ring-inset ring-border` `ink-menu`, hover `alpha-8`. Danger: the default quiet button with `destructive` text. URL buttons and buttons that open the provider end in "↗" at 50% opacity; provider buttons show an "Opens in Slack" tooltip. More than four buttons in a row show the first three and fold the rest into a 26px "···" menu, only when every folded control is a plain button. Overflow: 26px square quiet button, 14px glyph. |
| Select / date / time | `h-7 rounded-control` quiet button; select `w-50 pl-2.5 pr-2 gap-1.5`, value 13 / 16 `ink-menu` grows, 10px chevron; date and time `px-2.5 gap-1.5` 13px glyph + value. |
| Checkboxes | rows `gap-2`, list `gap-1.5 pt-0.5`; box 16px `rounded-tile`, checked `brand` + 10px tick, unchecked `ring-[1.5px] ring-inset ring-line-strong`; label 14 / 20 `ink-body`. |
| Resolved line | an app context block; 14px glyph + 13 / 18 `ink-muted` ("Approved by Charlie Lamb · 10:14 AM"). |
| Video block | no card: `w-120 gap-1.5`, title 14 / 20 semibold `ink`, 270px media `rounded-md ring-1 ring-inset ring-border` with the play badge, caption 12 / 16 `ink-subtle` ("YouTube · 3:42"). |
| Call / remote file | `MediaRowCard`. Live: "3 in call · started 2:00 PM" with a 6px `rounded-xs` `success` dot, `ink-muted`; "Join ↗". Ended: "Ended · 32 min · 4 people" `ink-subtle`. Remote file: "Dropbox · 1.8 MB", "Open ↗". |

Supported Avazal app actions [run inline](../../apps/web/src/components/chat/blocks/block-actions.tsx): honor the supplied confirmation, show pending feedback on the active control, and show the inline failure message if the app does not respond. Other apps’ callback actions open the message in the provider when link-out is available, instead of sending callbacks from Avazal. Preserve [fallback text](../../apps/web/src/components/chat/message/layout/message-payload.tsx) unless supported, unframed app blocks cover it; unknown or framed blocks alone must not suppress it.

## System events (64) and sending (65)

`get_jsx 24GQ-0`.

| Element | Value |
|---|---|
| System row | copy comes from `systemParts` (`chat/system-text.ts`) as typed subject / text / value parts; `py-1 px-6 gap-2`, aligned to the message avatar edge; pill `h-6 pl-1.5 pr-2 rounded-sm gap-1.5 bg-alpha-4 ring-1 ring-inset ring-border-subtle`, 14px glyph `icon`, verb text 12 / 16 `ink-faint`, names and quoted values 12 / 16 medium `ink-body`; time outside 11 / 16 `ink-subtle`. Tombstone has only the verb text. |
| Folded joins | pill `pl-1`, face stack of 16px `rounded-tile` faces, 3px overlap, 1.5px `panel` ring; hover / open `bg-chip ring-tab-edge`; popover 260px `p-1`, rows `h-7 px-2 gap-2`, face, 13 / 16 medium `ink-secondary` name grows, "joined 9:02 AM" 11 / 14 `ink-subtle`. |
| Outbox | body `opacity-55`; status line `h-4.5 gap-2`, actions separated by `Dot`. Waiting: 12px clock `ink-faint`, "Waiting for connection" 12 / 16 `ink-faint` · Delete (12 / 16 medium `ink-muted`). Not sent: 12px alert `destructive`, "Not sent" 12 / 16 `destructive` · Retry (medium `ink-menu`) · Delete. |

## Hover bar + More menu (66, 67)

Paper Charlie 2 → "Message hover toolbar": H1 options, H2 states, H3 in the app, dark and light. Charlie picked Option A, "Slack's six", with the inline tooltip, on 5 November 2026. Slack's bar in `avazal.slack.com` measures 200 × 40: 4px padding, no gaps, 32px buttons with 8px corners, 18px glyphs, 12px bar corners, 16px above the row. Ours is the same shape scaled to 14 / 20 text.

| Element | Value |
|---|---|
| Bar | `MESSAGE_BAR` (`packages/ui/src/lib/popup.ts`): `h-9 p-1 rounded-lg`, `menu` fill, `shadow-dropdown`, no gaps, no divider, 176px wide. `absolute -top-3.5`, so 60% of it sits on the hovered row. `right-6` in the stream, in line with the composer; `right-5` in the thread pane. |
| Order | Add reaction, Reply to thread, Forward message, Save for later, Open in Slack, More. Icons only. No quick emoji: the picker's Frequently used row covers them. |
| Slot | `MESSAGE_BAR_BUTTON`: 28px `rounded-control`, 16px glyph `icon`. Open in Slack's solid mark is 14px. |
| States | Hover and focus `menu-selected` + `ink`; focus adds `FOCUS_RING_INSET`. Pressed and open (`aria-expanded`) `alpha-8` + `ink`. Saved is a solid `ink` bookmark with no tile. |
| Tooltip | `MessageBarTooltip`: the shared `TooltipContent` on top, name, then `<Kbd>`. "Add reaction" R, "Reply to thread" T, "Forward message" F, "Save for later" / "Remove from Later" S, "Open in Slack", "More actions". "Only in Avazal" is gone from Save. |
| Keys | `chat-keymap.ts`, on the hovered message: R or E opens the picker, T opens the thread (the newest thread when nothing is hovered), F forwards, A saves or unsaves. R used to open threads; it now matches Slack. |
| Variants | Own and app messages show the same six; Edit and Delete stay in More. Thread pane drops Reply (148px). Archived drops Add reaction and Reply (120px). |
| Narrow | Under 360px of row (`hover-bar-fit.ts`) the bar is Add reaction, Reply, More (92px); Forward and Save move to the top of More. |
| First row | When the bar would clip against the scroller, it drops to 4px below the scroller's top (`use-hover-bar-fit.ts`). |
| More menu | 260px `p-1`, existing menu rows (28px, 14px glyph, 13 / 16 medium `ink-secondary`, kbd chips U / L / P), Remind me without a hint, separator, Open thread in split view, Open in Slack ↗. Remind submenu 220px with right-aligned 11 / 14 `ink-subtle` times. |

## Emoji picker (68)

`get_jsx 24YB-0` (picker at the end of the board).

| Element | Value |
|---|---|
| Surface | 352px, `rounded-lg overflow-hidden bg-raised border-thin border-edge shadow-floating`. |
| Search | `h-11 px-3 gap-2`, bottom inset `border-subtle`; 14px search glyph `ink-subtle`, input 13 / 18, placeholder `ink-subtle`, `Kbd` "esc". |
| Grid | `pt-2 pb-1 px-2 gap-1`; section labels 11 / 14 medium `ink-subtle` (`py-1 px-1.5`, later sections `pt-2 pb-1`); cells 37 × 34 `rounded-sm`, 20 / 24 emoji, highlighted `alpha-8`. Sections: Frequently used, the workspace name (custom emoji), Emoji. |
| Footer | `h-11 px-3 gap-2`, top inset `border-subtle`: highlighted emoji 22 / 26, `:tada:` 12 / 16 `ink-secondary` grows, then the existing "Add emoji · Open in Slack ↗" link. |

## Mention card (69) and cross-link pills (70)

`get_jsx 25BX-0`.

| Element | Value |
|---|---|
| Mention card | hover 400ms on a person mention (click still opens the profile pane): 300px `p-3.5 gap-3 rounded-lg bg-raised border-thin border-edge shadow-floating`. Top row `gap-3`: 48px `rounded-lg` face with a 12px presence square (`presence`, 2.5px `raised` ring) at `-right-0.75 -bottom-0.75`; name 15 / 20 semibold `ink`, title 13 / 18 `ink-muted`, status 12 / 16 `ink-faint`. Local time row `gap-1.5`: 12px clock + "4:40 PM local time" 12 / 16 `ink-muted`. Actions `gap-2`: "Message" quiet block button grows, 28px ⋯ quiet button opening a 200px menu: Email, Copy email, View profile. Hidden fields collapse, nothing reserves space for them. |
| Mail thread pill | the standard pill: 13px envelope glyph, subject label, "3 messages" detail. Opens the thread in the chat side pane. Hover hint below the pill after the tooltip delay: "Open in side pane" 12 / 16 medium `ink` + `Kbd` ↵ on the tooltip surface. |
| Calendar event pill | the standard pill: 13px calendar glyph, event title, "Thu 2:00 PM" detail. Opens the event in the side pane. |
| Link shape | `chat/cross-link.ts` reads Avazal URLs into a `CrossLink` union with one parser; the pane's `?linked=` value is the same app path (`/?thread=…`, `/calendar?date=…&event=…&view=day`), built by `crossLinkPath` from `eventSearch` / the mail thread param, so the pill, the pane and Open in Calendar share one encoding. The calendar route keeps `event` alongside `date`. |

## Verification

`/dev/chat?state=types` (and `design`, `loading`) in dark at 1440 and a 640px split, Chrome DevTools MCP. Per board: one screenshot of the matching fixture, and computed-style checks (`apps/web/e2e/design/compare-styles.ts` function injected with `evaluate_script`) for the values in the tables. Gates: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run --cwd apps/web test`.

## QA corrections · 28 October 2026

Paper Charlie 2 → avazal chat: approved board `2EQO-0` retains native 15 / 22 message typography. Timestamps, edited labels and last-reply metadata use `ink-muted` (dark `#A0A0A1`) for readable contrast. Compact-state reference: `2G1E-0`.

Rich text must shrink within its message column. Code blocks scroll inside that width, keeping Copy reachable. App-link pills are capped at the smaller of 100% and 320px, so adjacent actions remain separate.

## Branded message links (Charlie 2 · avazal chat · 2G2Q-0)

Slack and Avazal conversation links use their existing brand marks and readable conversation/message labels. A standalone Slack permalink is omitted only when a matching shared-message preview is available; surrounding prose and unrelated links remain. Shared previews render mentions and formatting through the existing rich-text renderer. Message targets preserve the message timestamp separately from a thread root, load the surrounding history and highlight the target. Linked history offers an explicit return to latest messages. Unknown Slack destinations retain the native Slack fallback.

## Agent plans and task cards

Charlie 2 · avazal chat · “07 · Agent worklog · structured tasks” adds Slack `plan` and `task_card` rendering. Plans start collapsed, showing the source title, aggregate status and step count in the existing bounded app-content column. Expanding lists ordered task titles and statuses; tasks with details, output or sources have a second keyboard-accessible disclosure. Rich text preserves line breaks and long paths wrap within the column. Titles remain plain text. Supported plans replace their flattened fallback rather than duplicating it; malformed blocks keep the existing fallback. Edited timestamps stay with the message header when only app content is shown.
