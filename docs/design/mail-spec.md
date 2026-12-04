# Mail spec

Source: Paper file "avazal premium", page "Mail · premium · round 1" (`p-14-0`), artboard `1TA9-0`. Boards: M1 "Mail · thread open" (`1TAM-0`), M2 "Mail · inbox" (`1TUO-0`), M3 "Mail · new email" (`1U3W-0`) and the Rules panel (`1UCM-0`). Approved by Charlie on 1 December 2026. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values are dark; hex maps to tokens with the table below. This replaces the v1 "Avazal layout" mail screens and Premium polish boards 03 and 04 (`premium-polish-spec.md`) for mail.

## Rules (board 04)

- **Read.** Threads read like chat: 32px avatars, day dividers, name and time on one line. Recipients show only when they change.
- **Reply.** One composer, pinned at the bottom. Avazal's draft waits inside it, and any gap left to fill holds Send back.
- **Sort.** Inbox opens on Needs reply. Updates and Other are underline tabs, never filter pills. An old draft says Redraft, not a banner.
- **Send.** Send is the only brand-blue button. Its chevron schedules, and undo works as it does today.

Colour is the design-system neutrals plus `brand` on Send. No category dots, no unread dots, no AI tint (`chip-ai`), no `brand-text` gaps, no warning banners in mail.

## Hex to token

| Board | Token |
|---|---|
| `#F5F5F5` text | `ink` |
| `#E6E6E8`, `#D4D4D6` | `ink-body` (composer and message text) |
| `#C9C9CB` | `ink-secondary` |
| `#A8A8AD`, `#A0A0A1` | `ink-muted` (chip labels, gap count, header glyphs) |
| `#8A8A8F` glyphs | `icon` |
| `#797979` | `ink-faint` (times, counts, day labels, recipients, field labels) |
| `#6A6A6C` | `ink-subtle` (read snippets, file sizes, inactive counts) |
| `#FFFFFF0A` | `alpha-4` (cursor row, Draft ready chip, Reply all chip, ··· pill) |
| `#FFFFFF0F` | `chip` (recipient chips) |
| `#FFFFFF14` | `border` (day rules, card ring) |
| `#FFFFFF1F` | `tab-edge` (attachment chip and Redraft ring) |
| `#FFFFFF17` | `alpha-8` (active sidebar row) |
| `#FFFFFF29`, `#FFFFFF3D` | `edge` (quiet button ring, gap chip dash) |
| `#1C1C1E` | `raised` (menus, popovers) |
| `#FF6369` | `destructive` (lost access, failed send, bad address only) |
| `#1200FF` | `brand` (Send only) |

## M2 · Inbox

| Element | Value |
|---|---|
| Header | `HomeHeader`: 44px, 16 / 12 padding, inbox glyph 16px `ink-muted`, "Inbox" 15 / 20 semibold `ink`. No subtitle, no "N mailboxes". |
| Tabs | `HomeTabBar` (Activity's underline tabs): 32px, 16px sides, 18px gap, a 0.5px `border` rule. Needs reply, Updates, Other; label 13 / 18 medium, active `ink` with the 1.5px `ink` underline, inactive `ink-faint`; count 12 / 16 medium (`ink-faint` active, `ink-subtle` inactive). No filter pills, no All tab. Opens on Needs reply. |
| List | 8px padding, 1px between rows. Day label 28px, 8px sides, 12 / 16 medium `ink-faint`; later labels 36px with 8px top. |
| Row | 40px, 8px sides, 10px gap, `rounded-item` (6px). Cursor and hover `alpha-4`. Lanes: 20px avatar tile (`rounded-item`), sender 150px, subject + snippet (flex), chip lane 104px right-aligned, time 60px right-aligned 12 / 16 `ink-faint`. |
| Unread | Weight only: sender semibold `ink`, subject medium `ink`, snippet `ink-faint`. Read: sender and subject medium `ink-muted`, snippet `ink-subtle`. No dots. |
| Draft ready | 20px chip, 6px sides, 5px gap, `rounded-item`, `alpha-4` fill; 10px sparkle and 12 / 16 medium label in `ink-muted`. |
| Redraft | Same geometry, no fill, a 0.5px `tab-edge` ring; 10px redo glyph and label in `ink-faint`. Shown when the thread's draft is out of date. |
| End of list | Nothing. No caption. |

## M1 · Thread

Plain email follows the app theme. The [simplified HTML iframe](../../apps/web/src/mail/email/email-html.ts) uses the app font at 14px with a 22px line height. The [plain-text message row](../../apps/web/src/components/mail/message/content/message-text-style.ts) uses 14px with a 21px line height. Designed HTML uses the sender's dark styles only when it declares dark support and the app is in dark mode; otherwise it sits on a white paper card, at 92% brightness in dark, never inverted. Offer Show original / Fit to theme when the body has been adapted. See [the surface selector](../../apps/web/src/mail/email/email-surface.ts) and Paper “Charlie 2” → “Email rendering · images + dark”.

Failed images never paint a browser broken-image icon. [Keep a sized box](../../apps/web/src/mail/email/email-missing-images.ts): below 48px in either direction leave it blank, otherwise show a faint fill and one line of alt text. Remove unsized failures except plain email with alt text, which uses a one-line chip. Re-measure the iframe at the new width after a pane or window resize. [EmailFrame](../../apps/web/src/components/mail/message/content/email-frame.tsx) keeps the previous known frame visible while measuring a replacement; an email that has never been measured reserves an estimate. Do not launch an inline script in that document.

Recipient chips retain the anatomy of Paper “Contact chips · 5 iterations”, option 01 “Outline tag”, with the filled M3 treatment below. Read-only people in messages and row labels use option 03 “Inline, no chrome”. Use the [shared compose chip](../../apps/web/src/components/mail/compose/recipients/recipient-chip.tsx) with removal visible on hover, focus or coarse pointers. Accept typed recipients with the same schema the server uses; [recipient parsing](../../apps/web/src/mail/compose/recipients/addresses.ts) preserves single and stray quotes in names. The editable reply To/Cc chips are the actual recipients, not a summary of the prior message. The [invite card](../../apps/web/src/components/mail/scheduling/invite-card.tsx) uses the same chips for the actual guest list, read-only once sent.

The reader's optional [Calendar side pane](../../apps/web/src/components/mail/reader/reader-side-pane.tsx) is 360px wide (400px from `2xl`) and hidden below `xl`. Its own 40px header and close action don't replace the reader's. The day view opens on the draft's offered day, the day mentioned in the message, or today, in that order, so scheduling suggestions stay beside the thread they belong to.

| Element | Value |
|---|---|
| Conversation bar | 44px, 10 / 12 padding, 8px gap, 0.5px `border` rule. 28px back button (chevron, `icon`), subject 15 / 20 semibold `ink` truncating, then 28px Star, Done (check) and More buttons. No subtitle, no counter, no floating back link. |
| Stream | Bottom-anchored, 8px bottom padding. Day divider: `Divider variant="quiet"` (32px, 8px top, 16px sides, 12 / 16 medium `ink-faint` label, 10px gap, hairline rule). |
| Message | Chat's row inset (`STREAM_INSET`, 16 / 6) with an 8px gap: 32px avatar (`rounded-md`, 8px), then a column with a 2px gap. Header 20px, 6px gap, baseline: name 14 / 20 semibold `ink`, then the org (sender's domain) or "to …" when the participants differ from the message before, then the time 12 / 16 `ink-faint`. Plain-text body 14 / 21 `ink-body`, 680px max, paragraphs 10px apart. |
| Attachments | `FileChip`: 32px, `rounded-md`, 0.5px `tab-edge` ring, 16px file glyph `icon`, name 13 / 18 medium `ink`, size 12 / 16 `ink-subtle`. 8px top, 8px gap. |
| Quoted text | A 20px ··· pill (6px sides, `rounded-item`, `alpha-4`, 12 / 16 semibold `ink-faint`, 0.08em tracking) beside the attachments. Opens the quoted text below. |
| Composer | Pinned at the bottom, 16px from the sides and bottom: `COMPOSER_CARD`. |
| Composer top row | 36px, 8 / 12 sides, 4px top, 8px gap: "Reply all" chip (24px, `alpha-4`, `rounded-item`, 14px reply glyph `ink-muted`, 12 / 16 medium `ink`, 10px chevron) opening Reply / Reply all and Edit recipients; recipients "to …" 12 / 16 `ink-faint`; "Drafted by Avazal" (12px sparkle `icon`, 12 / 16 `ink-faint`) when the draft is Avazal's. An out-of-date draft shows the Redraft chip there instead. |
| Composer body | 14px sides, 8 / 6 vertical, 760px max, 14 / 21 `ink-body`, paragraphs 8px apart. |
| Gaps | Plain words in the line: `ink` medium with a 1px dashed underline. No tint, no `brand-text`. |
| Toolbar | 40px, 6px sides and bottom, 2px gap: 28px tools (+ attach, Redraft), spacer, "1 gap to fill" 12 / 16 `ink-muted` while gaps remain ("1 gap left · Tab" while typing in the draft, board 12; none on an out-of-date draft, board 13), then Send. |
| Send | Chat's `SendButton` at `size="md"`: 28px, `rounded-control`, `brand`, "Send" 13 / 18 medium, a 0.5px divider at 30% white, 26px chevron that opens `SendLaterMenu`. Disabled is the same fill at 40%. Undo stays the send toast. |

## M3 · New email

| Element | Value |
|---|---|
| Header | `HomeHeader`: pencil glyph, "New email", Discard (trash) on the right. |
| Card | `COMPOSER_CARD` filling the pane with 16px padding. |
| From | 40px row, 14px sides, 8px gap, 0.5px `border-subtle` rule. Label 44px 13 / 18 `ink-faint`. Mailbox chip: 24px, 4 / 6 sides, 6px gap, 16px tile avatar (`rounded-tile`), address 13 / 18 medium `ink`, 10px chevron when there is a choice. |
| To | 40px row, 6px gap: recipient chips (24px, `chip`, `rounded-item`, 4 / 8 sides, 16px tile avatar, name 13 / 18 medium `ink`), the input, then Cc and Bcc (12 / 16 medium `ink-faint`, 8px apart) on the right. Cc and Bcc rows open below in the same shape. |
| Subject | One 18 / 24 semibold `ink` line (`text-compose`), 14px sides, 18px top, -0.02em. |
| Body | 14 / 21 `ink-body`, 12px below the subject. |
| Attachments | `FileChip`s, 8px top and gap. |
| Toolbar | The reply toolbar: + attach, spacer, Send with its chevron. |

## Mail sidebar (M1–M3)

| Element | Value |
|---|---|
| Header | 44px, 8px left: "Mail" 13 / 18 semibold `ink`, then the 28px compose (pencil) button. |
| Folders | `SidebarItem` rows, 28px, 1px apart, 4px top: Inbox (Needs reply count), Drafts, Scheduled (counts), Sent (no count). |
| Mailboxes | 12px above. A collapsible group: 28px header, 10px chevron, "Mailboxes" 12 / 16 medium `ink-faint`. One `SidebarItem` per mailbox: 14px tile avatar in a 16px slot, address 13 / 18 (semibold `ink` with needs-reply threads), the needs-reply count. Selecting one scopes the inbox to that mailbox. |
| People | Removed. |

## Edge cases (round 1)

Source: page "Mail · edge cases · round 1" (`p-15-4`), artboard `1UD7-4`, 30 numbered boards. Every state reuses the row, conversation bar and composer card above; states change copy and a control or two, never the layout. Red (`#FF6369`, `destructive`) appears only for a mailbox that lost access, a failed send and a bad address.

### Shared pieces

| Piece | Value |
|---|---|
| Pane state | Centred in the pane below the header (and tabs), 64px bottom padding. 40px tile (`rounded-lg` 10px, `alpha-4` fill, 0.5px `tab-edge` ring) with a 16px `ink` glyph; title 15 / 20 semibold `ink`, -0.011em, 16px below; line 13 / 18 `ink-muted` 6px below; action 16px below. |
| Quiet button | 28px, 10px sides, `rounded-control`, 0.5px `edge` ring, 13 / 18 medium `ink`; optional 12px glyph or 12 / 16 `ink-faint` count, 6px gap. Compact: 24px, 8px sides, 12 / 16. |
| Solid button | Same geometry, `ink` fill (`#ECECEE`), label `raised` (`#141415`). One per state at most. |
| Menu | `rounded-lg` 10px, 4px padding, 0.5px `tab-edge` ring, `raised` fill, `shadow-popover`; 30–32px items, 8px sides, 8px gap, active `chip`. |
| Collapsed composer | 44px `COMPOSER_CARD` row, 14 / 8 sides: "Reply to {name}…" 14 / 21 `ink-subtle`, then a quiet "Draft reply" action (12px sparkle `icon`, 12 / 16 medium `ink-muted`). Shown when there is no draft open. |

### Inbox states (01–04, 10)

| # | State | Board |
|---|---|---|
| 01 | Inbox zero | Tabs stay (Needs reply without a count). Pane state: check glyph, "Nothing needs a reply", quiet button "Open Updates" with the Updates count. No line. |
| 02 | First sync | A 40px row above the list (8px sides, 10px gap, 4px below): 16px progress ring, "Importing the last 30 days" 13 / 18 medium `ink`, a 160 × 3px track (`border`, `ink` fill), spacer, "1,240 of 3,100" 12 / 16 `ink-muted`. Threads land as they import; skeleton rows (100%, 66%, 33% opacity) close the list. |
| 03 | No mailbox | Header shows "Inbox" only (no search, no tabs); the sidebar shows only its header. Pane state: mail glyph, "Connect your email", line "Avazal sorts the last 30 days and drafts the replies.", solid button "Connect Gmail" with the Google glyph (30px tall, 12px sides). |
| 04 | Needs reconnecting | A 44px strip above the list: `rounded-lg`, 0.5px `tab-edge` ring, `tab` fill, 8 / 6 sides, 10px gap: 16px warning glyph `destructive`, "{address} stopped syncing" 13 / 18 medium `ink`, "Google needs you to sign in again." 13 / 18 `ink-muted`, spacer, solid "Reconnect" (28px). The sidebar mailbox row trades its count for a 14px `destructive` warning glyph and drops to medium `ink-muted`. Not drawn: a delayed mailbox (Gmail erroring, token still valid) uses the same strip with an `ink-muted` glyph, "Sync delayed", "{address} is slow to respond. Avazal keeps retrying." and no button. |
| 10 | Couldn't load | Tabs without counts. Pane state: cloud-off glyph, "Couldn't load your inbox", "Gmail didn't respond.", quiet button "Try again" with a 12px retry glyph. |

### Folders, mailboxes and search (05–09)

One row anatomy; only the sender lane prefix and the trailing slot change.

| # | State | Board |
|---|---|---|
| 05 | Drafts | Header: draft glyph, "Drafts". No tabs. Sender lane "To {name}" ("To " `ink-faint`). A draft without recipients shows a 20px outline tile (1px `tab-edge`, 10px pencil) and "No recipient" `ink-faint`. Chip lane: "{n} gap(s)" chip (20px, 6px sides, dashed 1px `edge` border, 12 / 16 medium `ink`) while gaps remain. Snippet is the draft body. |
| 06 | Scheduled | Header: clock glyph, "Scheduled". Grouped by send day (Tomorrow, Next week…). Time lane widens to 88px and shows the send time ("Tue 9:00 AM", 12 / 16 medium; `ink` next, `ink-muted` later). Hover replaces the chip lane with "Send now" (compact quiet button) and 24px edit and cancel icon buttons. |
| 07 | Sent | Header: send glyph, "Sent". "To {name}" / "To {name} +1" / "To Dana, Priya, Jo" with a neutral count tile for groups. No unread weight. Chip lane may show a "{n} files" chip (file glyph). |
| 08 | One mailbox | Header: 16px mailbox tile and the address. Same tabs, counts scoped to the mailbox. |
| 09 | Search | The header becomes the field: search glyph `ink`, the query 15 / 20 semibold, caret, spacer, 28px clear (×). Tabs become scopes: All mail, Inbox, Sent, Drafts with counts. Rows: matches in subject and snippet are semibold white, the rest of the subject `ink-muted` medium, snippet `ink-faint`. Drafts in results read "Draft · {name}". |

### Reply and AI draft (11–18)

| # | State | Board |
|---|---|---|
| 11 | Drafting | Top row right: compact quiet "Stop" with an 8px `ink` square. Body: 14px spinner and the text written so far, then two shimmer bars (9px, `rounded` 5px, 560 / 420px, 22px indent). Toolbar: "Drafting…" 12 / 16 `ink-muted`; Send at 40%. |
| 12 | Filling gaps | The gap being edited carries a 1.5px `ink` underline and caret; others keep the dashed underline. Label "1 gap left · Tab"; Tab walks the gaps. Send wakes when none remain. |
| 13 | Draft out of date | A newer message arrives below the draft's. Top row right: "{name} wrote again after this draft" 12 / 16 `ink-muted` and a solid compact "Redraft" (11px redo glyph). Body text dims to `icon` (`#8A8A8F`). Send at 40%. |
| 14 | No draft | Top row right: "Couldn't draft this one" 12 / 16 `ink-muted` and a compact quiet "Try again" (11px sparkle). Body is the empty placeholder "Write a reply…" `ink-subtle`. No gap label. |
| 15 | Sent, with undo | The reply joins the stream as the owner's message at 55% body opacity; header "Sending" `ink-faint` then "Undo" 12 / 16 semibold `ink`. Composer collapses. |
| 16 | Scheduled | Owner's message with avatar and body at 55%; header: 12px clock and "Sends Thu 9:00 AM" 12 / 16 medium `ink-muted`. Below (8px): compact quiet "Send now", then text buttons "Edit" and "Cancel" `ink-muted`. Composer collapses. |
| 17 | Didn't send | Header: 12px warning and "Not sent" 12 / 16 medium `destructive`. Body full strength. The offending attachment chip (34px) shows its size in `destructive`. Reason 13 / 18 `ink-muted` ("Gmail caps attachments at 25 MB."). Actions: solid "Send as link", quiet "Retry", text "Edit". |
| 18 | Reply menu | The Reply all chip opens a 232px menu above it: Reply ("{name} only" `ink-faint` on the right), Reply all (check), Forward, a rule, "Add Cc or Bcc". The chip fill rises to `alpha-8` while open. |

### Reading threads (19–24)

| # | State | Board |
|---|---|---|
| 19 | Long thread | First message and the last two stay open. The middle folds into one 36px row (8px sides, 10px gap, 0.5px `tab-edge` ring, `rounded-lg`, 56px left inset, 8px vertical margin): up to three stacked 20px avatars (-4px overlap, 2px pane ring), "{n} more messages" 13 / 18 medium `ink`, the date range 12 / 16 `ink-faint`. |
| 20 | Newsletter | Bar adds a 28px quiet "Unsubscribe" before Star. The message header carries a compact quiet "Show images" (12px image glyph) after the time. The body renders on its own white sheet (640px, `rounded-lg`) with blocked images as `#F1F1F2` placeholders. No composer for no-reply senders. |
| 21 | Attachments | Images as 168 × 120 tiles (`rounded-lg`, 0.5px `border` ring, 6px gap, 10px top); past four the last tile is "+{n}" 18 / 24 semibold `ink` on a 64% black veil. Files as `FileChip`s, then a text "Download all" (14px download glyph, 13 / 18 medium `ink-muted`). |
| 22 | Quoted and crowded | Below the header: "to you, Lena Ortiz and 14 others" 12 / 16 `ink-faint` with names `ink-muted` and "14 others" medium `ink-body`. Expanded quoted text sits under a 2px `tab-edge` left rule (12px indent, 12px top): "{name} · {date}" 12 / 16 `ink-faint`, then 14 / 21 `ink-muted`; a "Hide quoted" pill closes it. |
| 23 | Opening | The subject shows at once in the bar. Two skeleton messages (32px tile, 10px bars at `alpha-8` / `alpha-4`). Collapsed composer reads "Reply…" with "Draft reply" at 40%. |
| 24 | Gone | Bar keeps back and subject only. Centred: "This thread is no longer in Gmail" 15 / 20 semibold, "It was deleted or archived from another device." 13 / 18 `ink-muted`, quiet "Back to inbox" 12px below. |

If a thread fails to load, use the [thread error alert](../../apps/web/src/components/mail/reader/thread/thread-error-card.tsx) with the action for the error (such as Try again) and a separate **Open in Gmail** link. This is distinct from board 24's gone-thread state.

### New email (25–30)

| # | State | Board |
|---|---|---|
| 25 | Suggestions | Typing in To opens a 340px menu under the caret: 44px items, 24px tile avatar, name 13 / 18 medium with the typed prefix semibold, address 12 / 16 `ink-faint`. First item active. |
| 26 | Bad address | The chip turns `destructive`: 10% fill, 0.5px 40% ring, label `#FF8A8F`, no avatar. A short reason follows, 12 / 16 `destructive` ("Missing the ending, like .co"). Send at 45% until fixed. |
| 27 | Uploading | The chip size reads "1.2 of 3.8 MB"; a 2px progress line sits on the chip's bottom edge (8px inset, `border` track, `ink` fill). |
| 28 | From menu | The mailbox chip opens a 320px menu: every mailbox (16px tile, address, check on the current one); a mailbox that lost access is `ink-faint` with its tile at 50% and a compact quiet "Reconnect". |
| 29 | No subject | Send with an empty subject opens a 340px popover anchored above Send (14px padding, 12px gap): "Send without a subject?" 13 / 18 semibold, a suggested subject on an `alpha-4` row with a 12px sparkle, then "Send anyway" (text) and solid "Use subject and send". The Subject placeholder shows in `ink-subtle`. |
| 30 | Discarded | Discard deletes the draft, returns to the inbox and shows a 284px toast: "Draft deleted" and a compact quiet "Undo". Closing a new email without Discard keeps the draft silently. |

## Data

| Surface | Reads / writes |
|---|---|
| Inbox tabs and rows | `GET /v1/mail/threads?tab=needs_reply|updates|other[&mailbox=<account id>]` (`InboxPage.counts`, `threads`) |
| Sidebar counts | `InboxPage.counts.needs_reply`, `drafts`, `GET /v1/mail/outbox` (scheduled), `InboxMailbox.needsReply` per mailbox |
| Sent | `GET /v1/mail/threads?folder=sent`: threads the owner answered last |
| Thread | `GET /v1/mail/threads/:id`, `POST /v1/mail/threads/:id/actions` (Done = archive) |
| Reply | Draft save, send, keep and regenerate (`drafts-api.ts`), outbox undo and schedule |
| New email | Compose drafts (`compose-api.ts`), send and schedule |

## Gaps

- Star is drawn but mail has no starred state or action yet; the button is Parked (not rendered) until the API carries it.
- The board's Aa (formatting) tool is not built: mail bodies are plain text, and the chat composer dropped Aa too (`composer-spec.md`).
- The board draws the sidebar filter glyph and the inbox search glyph without behaviour; ⌘K stays the search entry, so neither is rendered.
- Sent lists threads whose last message is the owner's; older sent threads that have a reply since live in the inbox tabs.
- `COMPOSER_CARD` (12px radius, `raised` fill) is used for the mail composer as the brief asks; the board draws a 10px radius on a 2% fill.
- Edge board 09 (search) is Parked: mail has no thread search query; ⌘K stays the search entry.
- Edge board 11 draws a "Stop" while drafting; there is no cancel-drafting action, so it is Parked.
- Edge board 17 draws "Send as link" for an oversized attachment; there is no link-upload action, so only Retry and Edit render.
- Edge board 20 draws Unsubscribe and an images-blocked notice; threads carry no List-Unsubscribe header and remote images always load through the proxy, so both are Parked.
- Edge board 23 (reply collapsed while reading a long thread) is built only as the collapsed draft row; the board's scroll-linked collapse is not.
- Edge board 29 asks before sending without a subject, but there is no subject suggestion, so the suggested-subject row and "Use subject and send" are Parked.
