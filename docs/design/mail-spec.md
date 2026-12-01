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

| Element | Value |
|---|---|
| Conversation bar | 44px, 10 / 12 padding, 8px gap, 0.5px `border` rule. 28px back button (chevron, `icon`), subject 15 / 20 semibold `ink` truncating, then 28px Star, Done (check) and More buttons. No subtitle, no counter, no floating back link. |
| Stream | Bottom-anchored, 8px bottom padding. Day divider: `Divider variant="quiet"` (32px, 8px top, 16px sides, 12 / 16 medium `ink-faint` label, 10px gap, hairline rule). |
| Message | Chat's row inset (`STREAM_INSET`, 16 / 6) with an 8px gap: 32px avatar (`rounded-md`, 8px), then a column with a 2px gap. Header 20px, 6px gap, baseline: name 14 / 20 semibold `ink`, then the org (sender's domain) or "to …" when the participants differ from the message before, then the time 12 / 16 `ink-faint`. Body 14 / 21 `ink-body`, 680px max, paragraphs 10px apart. |
| Attachments | `FileChip`: 32px, `rounded-md`, 0.5px `tab-edge` ring, 16px file glyph `icon`, name 13 / 18 medium `ink`, size 12 / 16 `ink-subtle`. 8px top, 8px gap. |
| Quoted text | A 20px ··· pill (6px sides, `rounded-item`, `alpha-4`, 12 / 16 semibold `ink-faint`, 0.08em tracking) beside the attachments. Opens the quoted text below. |
| Composer | Pinned at the bottom, 16px from the sides and bottom: `COMPOSER_CARD`. |
| Composer top row | 36px, 8 / 12 sides, 4px top, 8px gap: "Reply all" chip (24px, `alpha-4`, `rounded-item`, 14px reply glyph `ink-muted`, 12 / 16 medium `ink`, 10px chevron) opening Reply / Reply all and Edit recipients; recipients "to …" 12 / 16 `ink-faint`; "Drafted by Avazal" (12px sparkle `icon`, 12 / 16 `ink-faint`) when the draft is Avazal's. An out-of-date draft shows the Redraft chip there instead. |
| Composer body | 14px sides, 8 / 6 vertical, 760px max, 14 / 21 `ink-body`, paragraphs 8px apart. |
| Gaps | Plain words in the line: `ink` medium with a 1px dashed underline. No tint, no `brand-text`. |
| Toolbar | 40px, 6px sides and bottom, 2px gap: 28px tools (+ attach, Redraft), spacer, "1 gap to fill" 12 / 16 `ink-muted` while gaps remain, then Send. |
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
