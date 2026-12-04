# Composer spec

Source: Paper file "Charlie 2", page "Avazal run", section 7 "Composer", row 7 boards (y=10300): Composer (77); @ menu + mentions (79); Plus menu + attachments (80, 81); Send + schedule, scheduled strip (82, 83); Thread composer + inline edit (84, 86); Snippet dialog (85); Composer notices (87). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values are dark and map to tokens with the hex tables in `shell-nav-spec.md` and `conversation-spec.md`.

Decisions the boards carry:

- Approved typography: Paper "Charlie 2" → "avazal chat" → "03 · Approved · Native system composer · 14 / 20" (`2EME-0`). Composer text inherits the shared native system font (`font-sans`); editor and placeholder are 14 / 20 regular (`text-sm`), matching Codex desktop’s default size and line height. Cursor’s conversation scale also defaults to 14px. File pills and Send retain their 12 / 16 sizing.
- Every composer popover is the ⌘K menu (`MENU_SURFACE`, `MENU_ITEM` 32px, `MENU_LABEL`, `MENU_HINT`, `<Kbd>`): the @ menu, # and : menus, + menu, schedule. `COMPOSER_POPOVER`, `COMPOSER_ROW` (28px), `COMPOSER_ROW_NOTE` and `COMPOSER_HEADING` go away.
- No formatting bar. The composer is the editor plus one row of buttons (+, emoji, More, Send). Bold, italic, lists and code come from the keyboard only, or from Slack markup: typing `*bold*`, `_italic_`, `~strike~`, `` `code` `` or `[label](url)` formats the span as it closes, `- `, `1. `, `> ` and ```` ``` ```` at the start of a line start a list, quote or code block, and pasted text in the same markup (including `**bold**`, `~~strike~~` and fenced blocks) lands formatted. One grammar (`chat/composer/markup*.ts`) serves typing and paste. The Aa button, `FormattingBar`, its link field and `CodeLanguageMenu` go away (board 78 is on the superseded page).
- Mentions follow Slack, the same in the composer and the stream (section 5, board 50): `@Name` and `@group` are `InlineRef` with `tone="mention"` (`mention` on `mention-surface`), no icon, the same height, radius, sides and weight as channel and link references. Channels and links are `InlineRef` references ([shared InlineRef](system-reference.md#actions-inline-content-and-forms)): a quiet `chip` tile with a muted `#` before the name. Anything that includes you (`@you`, a group you're in, `@here`, `@channel`, `@everyone`) uses `tone="attention"` (`attention` on `attention-surface`). The message row itself doesn't change. New tokens: `mention` (dark `#1D9BD1`, light `#1264A3`) and `mention-surface` (`#1D9BD1` at 13% dark, 10% light).
- @ opens one menu for everything: people, groups, channels, mail threads and events (parked), then here / channel.
- Text carets are `ink` (foreground), never `brand`.
- Brand appears once: the send button when there's something to send (and its dialogs' confirm buttons).
- Send waits for uploads and says so ("Waiting for 1 upload").
- One `ComposerNotice` for every "can't post" state, including sending paused (replaces the 44px `ReconnectComposerNotice` line).
- Only what today's API backs is drawn. Group mentions are suggested from `GET …/usergroups`.

## Composition

The composer is the `Composer` compound (`apps/web/src/components/chat/composer/frame/composer.tsx`, one part per file beside it). Parts read one context, `{ state, actions, meta }` (`composer-context.ts`), and never know how state is kept; providers fill it. Variants compose the parts they need.

| Primitive | Path | API | Used by |
|---|---|---|---|
| `useComposerEngine` | `chat/composer/use-composer-engine.ts` | The one implementation of the interface: the reducer (`composer-state.ts`), the contenteditable editor, uploads, suggestions and keys. Options: `attach`, `mode` (`new`, `thread`, `edit`, `note`), `onSubmit`, `onCancel`, `onEditLast`, `saving`, `seed`. Returns `{ state, actions, meta }` plus `read`, `files`, `reset`, `restore` for its provider. | every provider |
| Interface | `composer-context.ts` | `state`: `empty`, `focused`, `attachments` (upload state each), `waiting` (uploads in flight), `ready` (`canSend`), `saving`, `alsoSend`, `autocomplete`, `suggestions`, `menu`, `dialog`. `actions`: `submit`, `cancel`, `attach`, `browse`, `removeAttachment`, `retryAttachment`, `choose`, `highlight`, `insertTrigger`, `load`, `openMenu`, `openDialog`, `toggleAlsoSend`, `keyDown`. `meta`: `editor` (ref and handlers), `fileInput`, `conversation`, `label`, `placeholder`, `capabilities.attach`. | all parts |
| `ConversationComposerProvider` | `conversation-composer-provider.tsx` | `conversation`, `threadRootId`, `placeholder`, `onEditLast`. Draft sync, typing, outbox send (`use-chat-send`), schedule and snippet; adds `ConversationComposerContext` (`state`: `scheduled`, `scheduling`, `scheduleEnabled`, `picking`, `sharing`, `shareFailed`; `actions`: `schedule`, `cancelScheduled`, `editScheduled`, `sendScheduledNow`, `share`; `meta`: `alsoSendLabel`, `threadRootId`). | channel, thread |
| `EditComposerProvider` | `edit-composer-provider.tsx` | `initial`, `messageId`, `onSave` (a promise), `onDone`. Local state; `saving` while the PATCH runs, done on success. | 86 |
| `ForwardComposerProvider` | `forward-composer-provider.tsx` | `message`, `onForward`, `onClose`. The note is a `note` mode composer; the target is TanStack Form; `ForwardContext` exposes `target`, `submitting`, `pick`, `submit`, `close` to parts outside the frame. | forward dialog |
| Variants | `channel-composer.tsx`, `thread-composer.tsx`, `edit-composer.tsx`, `chat/forward/forward-body.tsx` | `ChannelComposer`, `ThreadComposer` (adds `Composer.AlsoSend` in the card), `EditComposer` (edit card and footer), the forward dialog's note. | stream, thread pane, message edit, forward |
| Frame and card | `Composer.Frame`, `Composer.Card`, `Composer.Body`, `Composer.EditCard` | Frame: the `section`, the drop target (`ComposerDropOverlay`) and hidden file input when `capabilities.attach`. Card: `COMPOSER_CARD` (`composer-card-class.ts`), the C6 outlined card below, shared with the Agents run editor (see agents spec) and the run reply. Body: 12 / 8 / 8 padding, 6px gap. EditCard: `alpha-4`, edge ring. | 77, 84, 86 |
| `Composer.Header`, `Composer.HeaderAction`, `Composer.Scheduled` | `composer-header*.tsx`, `composer-scheduled.tsx` | 36px strip inside the top of the card, `border-subtle` rule; Scheduled renders it only when something is scheduled. | 83 |
| `Composer.Input` | `composer-input.tsx` | 14 / 20 native-system `ink-body` editor, `ink` caret, placeholder (or "Add a message, if you like" with files), 40vh max; forwarding uses the same typography. | all |
| `Composer.Attachments` | [attachments](../../apps/web/src/components/chat/composer/attachments) | One horizontal strip of 48px tiles with removal, progress, retry and preview. See below; the 24px sent-message `FileChip` is not used here. | CA2, supersedes 81 geometry |
| `Composer.Toolbar`, `Plus`, `Emoji`, `More`, `Spacer` | `composer-toolbar.tsx`, `composer-plus.tsx`, … | 28px row; + is the 24px round `chip` opening `PlusMenu` (`DropdownMenuContent`, 280px, `KbdChord`s); tools are `ComposerTool` (24px, `ink-faint`). | 77, 80 |
| `Composer.Waiting`, `Composer.Submit`, `Composer.Schedule` | `composer-waiting.tsx`, `composer-submit.tsx`, `composer-schedule.tsx` | "Waiting for N uploads"; the 24px split button (`Kbd variant="brand-tile"`); the caret and `SendLaterMenu` (renders nothing without `scheduleSend`). | 81, 82 |
| `Composer.Suggestions` | `composer-suggestions.tsx`, `suggestions/*` | `SuggestionMenu` (`packages/ui`): @ is 380px with People, Groups, Channels, then here / channel / everyone; # and : 280px; nothing matches line; ↑↓ ↵ Esc footer. Rows per kind through a registry. | 79 |
| `Composer.AlsoSend` | `composer-also-send.tsx` | 22px row with the shared 14px `Checkbox`, `ink-muted`, `ink-secondary` on. | 84 |
| `Composer.Footer`, `Hint`, `Cancel`, `Save` | `composer-footer.tsx`, … | "Esc to cancel · ↵ to save", 26px Cancel line, Save brand, "Saving…" on `brand/60`. | 86 |
| `Composer.Snippet` | `composer-snippet.tsx`, `snippet-dialog.tsx` | The 520px snippet dialog, open while `dialog` is `snippet`. | 85 |
| Mentions | `packages/ui/src/lib/text/inline-ref.ts`, `rich/*-inline.tsx`, `chat/composer/composer-tokens.ts` | `inlineRefClass(tone)` for the stream inlines and the composer's token spans; `tokenIncludes` picks `attention`; `relabelTokens` fixes labels that load after a draft. | 77, 79, stream |
| `Composer.Typing` | `chat/stream/typing-indicator.tsx` | The typing line: a 20px row absolutely positioned above the card inside `Composer.Frame`, in channel and thread composers. It takes no layout space and paints `panel` only while someone is typing; `StreamFooter` keeps a 20px unmasked spacer before the sticky composer so the newest message never sits under it. | channel, thread |
| `ComposerSlot` | `chat/composer-slot.tsx`, `composer/notices/*` | Wraps a variant; sending paused, archived or admins only swap it for `Notice variant="card"` in a slot as tall as the composer. | 87 |

## Composer (77)

| Element | Value |
|---|---|
| Card | C6 Outlined (below): `raised` fill, 12px `rounded-panel`, `shadow-composer`; focused `shadow-composer-focus`. Padding 12 / 8 / 8, 6px gap; toolbar 2px from the left. No drop shadow. |
| Editor | 14 / 20 native system, `px-2`; placeholder `ink-subtle`. Grows to 40% of the panel, then scrolls inside. |
| Placeholder | Message #channel · Message Maya Chen · Message Jonas Weber (Northwind) · Message Maya, Daniel, Priya · Jot something down (self) · Reply… (thread). |
| Tokens | As in the stream: Slack mentions (`mention` on `mention-surface` for others, `attention` on `attention-surface` when it includes you) for people and groups; `InlineRef` for channels and link tokens. Inline code `alpha-8` mono. |
| Toolbar | Only buttons: +, emoji, More, then Send. `COMPOSER_TOOL` 24px, 16px glyphs in a 24×24 viewBox with 1.75 stroke, `ink-muted`, hover `alpha-4`, open `alpha-8` + `ink-secondary`. |
| Keys | ↵ or ⌘↵ sends, ⇧↵ new line, ↑ in an empty composer edits your last message, ⌘U upload, ⇧⌘↵ snippet. Formatting: ⌘B, ⌘I, ⇧⌘X, ⇧⌘8, ⇧⌘7, ⇧⌘9, ⇧⌘C, ⌥⇧⌘C. |
| Drop | Whole composer is the target: 1.5px dashed `brand/60` ring over a 92% `panel` wash, "Drop files to attach" 13 / 20 medium `ink-secondary`. |

## Attachment tiles

Paper “Charlie 2” → “Composer attachments” → CA2, Option B “48 slim”. Keep order editor → attachments → toolbar, with the thread broadcast checkbox before the toolbar. A single padded row scrolls sideways, never wraps, and shows a 40px fade only when there is content offscreen. Keep 6px between tiles.

- Use 48px image/video thumbnails from the local preview; the uploaded video tile shows a small play and duration badge. Files with no decodable preview (including restored drafts) use a 176 × 48 card, narrowed to 152px at the 352px container breakpoint. Keep the type glyph, truncated filename and metadata visible without reflow.
- Pending tiles show progress and a 2px bar; failed tiles stay put, show Retry and have a destructive ring. Sending is blocked until pending/failed files are resolved or removed. The adjacent live status says “Waiting for N uploads” or “Retry or remove N files”.
- Hover and focus reveal removal without moving the tile. Arrow keys move among attachments, Backspace/Delete removes and Enter opens the preview. Keep removal accessible to keyboard and touch. See [attachment styles](../../apps/web/src/components/chat/composer/attachments/attachment-styles.ts) and [keyboard handling](../../apps/web/src/components/chat/composer/attachments/attachment-cover.tsx).

## @ menu and mentions (79)

| Element | Value |
|---|---|
| Menu | `MENU_SURFACE` 380px, 6px above the card, left-aligned, max 400px tall then scrolls. Footer 36px with a `border-subtle` top rule: `<Kbd>↑↓</Kbd>` move, `<Kbd>↵</Kbd>` insert (Tab too), `<Kbd>Esc</Kbd>` close. |
| Groups | People, Groups, Channels, Mail and calendar, then a `MENU_SEPARATOR` and here ("Active members") / channel ("Everyone in #design"). Empty groups drop. With nothing typed: recent people and places first. Labels `MENU_LABEL`. |
| Row | `MENU_ITEM` 32px: 18px lead (face `rounded-tile`, group glyph, channel glyph, mail or calendar glyph, amber @ tile); name 13 / 20 `ink-menu` with the typed part semibold `ink`; `MENU_HINT` (title, org, "4 people", purpose, sender · count, time); people end with the 7px presence dot. |
| Nothing matches | One 13 / 20 `ink-faint` line "Nobody or nothing called “zq”" above the footer. |
| # and : | Their own short menus (channels only; emoji only, 2+ letters) with the same rows and footer. |
| Inserting | Inserts the token and a space: a Slack mention for people and groups (blue for others, gold when it includes you), an `InlineRef` for channels. Mail and calendar rows are parked: there is no RichText inline for them yet (board 70). |

## Plus menu and attachments (80, 81)

| Element | Value |
|---|---|
| + menu | 280px: Upload from computer (`<Kbd>⌘U</Kbd>`), Text snippet (`<Kbd>⇧⌘↵</Kbd>`), separator, Canvas, List, Workflows, Apps and shortcuts with "Open in Slack ↗" `MENU_HINT` (hidden without a link-out). |
| Chip | The stream's `FileChip`, so a file looks the same before and after sending: 24px, radius 6, `alpha-4`, 1px `border-subtle` ring, `pl-1.5 pr-1.5`, 6px gap, 13px kind glyph (`file-*-foreground`), name 12 / 16 medium `ink-menu`, size 12 / 16 `ink-subtle`, then a 16px remove × (`ink-faint`) while writing. Chips wrap below the text and above the toolbar, 6px apart. |
| Uploading | Percent in place of the size, 2px `brand` bar along the chip's bottom edge. |
| Failed | `destructive` glyph, reason + "Retry" medium in `destructive`, `destructive/5` fill and `destructive/30` ring. |
| Send | Disabled while any file is uploading or failed (`canSend`), with "Waiting for N uploads" 12 / 16 `ink-subtle` beside it. Files alone can send; placeholder "Add a message, if you like". |

## Send, schedule, scheduled strip (82, 83)

| Element | Value |
|---|---|
| Split button | 24px, radius 6: "Send" 12 / 16 medium + keycap; 1×12px divider; 22px caret. Ready `brand` + `brand-key`; empty `disabled` + `disabled-key`; caret open fills `white/12`. |
| Schedule menu | 256px, opening up from the button: `MENU_NOTE` "Schedule message", Later today 6:00 PM (before 5 PM), Tomorrow morning 8:00 AM, Monday morning 8:00 AM (not Sundays), separator, Pick a time… `<Kbd>T</Kbd>`. Mail's `SendLaterMenu`. |
| Pick a time | 304px dialog: "Pick a time", "Times are in Europe/London.", calendar from today (past `ink-ghost`, today ringed, picked `ink` fill), Time field, Cancel and Schedule send (brand, ⌘↵). |
| Strip | 36px card `header`, `border-subtle` rule: clock, "1 message scheduled for Tomorrow at 9:00 AM" / "3 messages scheduled, next Today at 6:00 PM" 12 / 16 `ink-secondary`, Edit, Send now, Cancel 12 / 16 medium `ink-menu`; busy `ink-subtle`, disabled. |

## Thread composer and inline edit (84, 86)

| Element | Value |
|---|---|
| Thread | Composer at pane width, "Reply…", Also send row inside the card above the toolbar: 14px checkbox, "Also send to #design" (DMs: the name), 12 / 16 `ink-muted`, `ink-secondary` on. |
| Edit | The body becomes a card: `alpha-4`, `edge` ring, `rounded-lg`, 14 / 20 native system, no toolbar; row gets `fill-card`. Under it "Esc to cancel · ↵ to save" 12 / 16 `ink-subtle`, Cancel (26px line), Save (26px brand); saving "Saving…" on `brand/60`. Saved shows "(edited)" 12px `ink-subtle`. |

## Snippet dialog (85)

520px, `menu` fill, `rounded-panel`, `border` ring, scrim. "Create a snippet" 15 / 20 semibold, close ×. Title (flex, "invoice-diff.ts") + Type (160px select, `CODE_LANGUAGES`); Content mono 13 / 20, 150px growing to 320px; Message (optional). Field error under Content ("Add some content to share."); a failed share shows `DialogFailure` above the footer ("Couldn't share the snippet" / "The upload didn't finish. Share snippet tries again."). Footer: Cancel (quiet), Share snippet (brand, ⌘↵); "Sharing…" on `brand/60`. Fields 32px, `alpha-4`, `line-strong` ring, `rounded-control`.

## Composer notices (87)

`ComposerNotice`: 56px (`h-14`), `rounded-lg`, `panel`, `border` ring, `pl-4`, 10px gap; 16px glyph `icon`; title 13 / 16 medium `ink-secondary`; detail 12 / 16 `ink-subtle`; at most one 30px line action with `pr-2.5`.

| State | Title | Detail | Action |
|---|---|---|---|
| Sending paused | Reconnect Slack to send | Reading and search still work. | Reconnect |
| Archived | #design-reviews was archived | You can read and search it. Nobody can post. | Unarchive (only if allowed) |
| Admins only / read only | Only admins can post in #announcements | You can still react and reply in threads. | none |

Precedence: sending paused, then archived, then admins only.

## Data

| Surface | Reads | Writes |
|---|---|---|
| 77 composer | Placeholder from `conversation.kind`, name, DM org (sidebar `orgs`). Draft from `GET /v1/chat/drafts`. | Send `POST /v1/chat/conversations/:id/messages { content, threadRootId?, broadcast, fileIds[] }`; draft `PUT` / `DEL /v1/chat/drafts`; typing `POST /v1/realtime/typing`. |
| Formatting (keyboard) | Local editor state. | Serialised into `RichText` on send. |
| 79 @ menu | Members (`GET …/workspaces/:ws/members`), user groups (`GET …/workspaces/:ws/usergroups`), sidebar conversations, emoji (`GET …/workspaces/:ws/emoji`), recent (local); mail threads `GET /v1/mail/threads` and events `GET /v1/calendar/events` (parked). | Inlines `MemberMention`, `GroupMention`, `ConversationMention`, `Broadcast`, `Emoji`. |
| 80, 81 attachments | Client upload progress and reason. | `POST /v1/chat/workspaces/:ws/files` (multipart) → `UploadedFile { fileId, name, mimeType, size }`. |
| 82, 83 schedule | `GET /v1/chat/workspaces/:ws/scheduled` → `ScheduledMessage[]`; `capabilities.scheduleSend`. | `POST …/conversations/:id/scheduled { …, sendAt }`; cancel `DEL …/scheduled/:scheduledId`; send now = send + cancel. |
| 84 thread | Same as 77. | `broadcast` = Also send. |
| 85 snippet | None. | Upload with `title`, `snippetType` (plain → `"text"`), then send with the message. |
| 86 edit | `message.editedAt`. | `PATCH …/messages/:messageId { content }`. |
| 87 notices | `conversation.archived`, `readOnly`, `postingRestricted`; `ChatDirectory.sendingPaused`. | Unarchive `POST …/conversations/:id/unarchive`; Reconnect starts the Slack OAuth link. |

Gaps: Canvas, List, Workflows and Apps are Slack link-outs (no write routes). Mail threads and events in the @ menu need a RichText inline (board 70), so they're parked. Recent people and places first with nothing typed needs a local recents store; the @ menu lists in directory order for now. Snippet fields use the board's 32px controls, `DialogFrame.Failure` and the shared footer. Pending blocks repeated submission from Content as well as the primary button.

## Phase B plan (one agent, in order; done)

1. Menus: move `PlusMenu` and `ComposerSuggestions` onto the `MENU_*` look (the @ menu with groups and the keycap footer); delete `COMPOSER_POPOVER`, `COMPOSER_ROW`, `COMPOSER_ROW_NOTE`, `COMPOSER_HEADING`.
2. Card and editor: focused `edge` ring and drop overlay ring. The approved editor size is 14 / 20 (see above). Mentions: add `mention` and `mention-surface` tokens, restyle member, group, channel and broadcast mentions in `rich-inline.tsx` to the Slack look, and use the same component in the composer. Message rows don't change. Update DESIGN.md.
3. Remove the Aa button, `FormattingBar` and `CodeLanguageMenu`; keep the keyboard formatting shortcuts.
4. Attachments: render composer files with `FileChip` (remove ×, uploading and failed states) instead of the 212 × 44 `AttachmentChip`; "Waiting for N uploads" beside a disabled Send.
5. Scheduled strip as the surface `header`; check the schedule menu and dialog against the board.
6. Edit footer copy ("Esc to cancel · ↵ to save"), Saving state.
7. `ComposerNotice` for sending paused with Reconnect; delete `ReconnectComposerNotice`.
8. Group mentions in autocomplete (`GET …/usergroups`).
9. Gate after each step: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`; one commit per step.

## Verification

`/dev/chat?state=design` in light and dark at 1440 and in the thread pane: idle, focused, typing with pills, the @ menu (empty, filtered, nothing matches), # and : menus, + menu, uploads (uploading, ready, failed), schedule menu and Pick a time, scheduled strip, editing, snippet dialog, each notice. The stream must not move when the composer switches to a notice or the formatting row opens.

The [C6 browser spec](../../apps/web/e2e/specs/57-composer-outline.spec.ts) covers the current card. The [October validation](composer-refinement-validation.md) records the native font measurement and the previous 24px file pills; its [focused composer spec](../../apps/web/e2e/design-specs/composer-refinement.spec.ts) is under the separate [design Playwright config](../../apps/web/e2e/design.config.ts) and still asserts superseded pill/card geometry. Its cases are useful as a checklist (removal, send gating, and typed @), not proof of current geometry.

## Approved composer refinement · 28 October

Paper Charlie 2 → avazal chat → “01 · Exact Avazal run · icon cleanup” (`2DXL-0`), file variant `2E3B-0`, was the October refinement. The card and 24px file-pill geometry were later replaced by C6 and CA2 above. Preserve the split send control and editor → attachments → toolbar ordering. Use consistent 16px plus, smile and ellipsis glyphs in the existing 24px buttons. Order channel and thread composers as editor → attachments → toolbar (thread broadcast checkbox remains before the toolbar).

The @ toolbar button is removed. Typing @ still opens mention suggestions.

## Suggestion viewport correction · 28 October 2026

Paper Charlie 2 → avazal chat → `2G1E-0`. Anchor autocomplete to the editor through a portalled positioner: prefer above with a 6px gap, retain 8px viewport clearance, cap height at the smaller of 400px and available space, and cap width to the available viewport. Keep focus in the editor; arrow keys and Enter select without sending the draft. This applies to @, # and emoji suggestions in all composer modes.

## Automatic delivery confirmation

Paper Charlie 2 / avazal chat board `2G4R-0` defines recovery after an unknown send outcome. Show “Confirming delivery…” and check history automatically in the background, including after navigation and reconnect. Offline: “Waiting for connection to confirm delivery”. If checks fail or confirmation takes longer: “Delivery not confirmed. We’ll keep checking.” with a read-only “Check status” action. Never offer resend or silently discard an unknown outcome. Only a definite rejection offers Retry. Confirmation excludes previously visible messages and matches conversation, thread, author, content and attachment IDs. A confirmed server copy replaces the pending row.

### Emoji autocomplete · Slack parity

Paper Charlie 2 → avazal chat → `11 · Slack emoji autocomplete · measured` (`2G5Y-0`). Measured against the live Slack web composer on 2026-10-28: 420px width, 220px maximum height, 6px corners, 8px vertical inset, 32px rows with 16px horizontal padding, 22px emoji, 8px icon/text gap and 15px labels. No section heading or footer; only the selected row shows an Enter hint. Keep Avazal's approved native typeface and semantic menu colors. Arrow keys scroll the selection, Enter inserts, Escape dismisses; selection never sends the message.

Custom workspace emoji already enter through Slack `emoji.list` (`emoji:read`) and `emoji_changed`, then `/v1/chat/workspaces/:workspaceId/emoji`. Images and aliases share the same renderer in suggestions, messages and reactions. Custom names override matching standard names without duplicate suggestions. Show up to 25 search matches in the scrolling list, matching Slack's measured result limit.

### Full emoji picker (2026-10-28)

Paper Charlie 2 / avazal chat: `2LAU-0`. Emoji toolbar opens the full picker; colon typing retains autocomplete. Slack measured reference (re-measured 2026-11-05): 361×468px surface, 42px category strip, 57px search row, 309px virtualized list, nine columns of 36×32px tiles with 22px glyphs, 60px footer. Like Slack, browsing is one continuous list (Frequently used, every category, then workspace emoji) with 13px bold section headings that stick while scrolling; tabs jump to their section and follow the scroll position. Hover or keyboard selection tints the tile in a rotating label colour and the footer previews the 32px glyph, name and `:shortcode:`; otherwise it shows Add emoji. Empty search reads No results with Add custom emoji. Skin tone is a bordered six-swatch popover. Search spans Unicode and workspace emoji. Use Avazal native typography/colors. Preserve composer selection and focus on insertion. Custom images and alias resolution use current workspace data. GIFs remain parked: no GIF API is connected.

### Full-chat file drag-over

Approved in Charlie 2, avazal chat: “03 · File drag-over · full chat overlay · existing pills unchanged” (2LXS-0). File drags cover the destination conversation, including its header and composer, with a muted translucent overlay and centred instruction. Thread panes are separate drop targets. Leaving or cancelling clears the overlay. Dropping attaches to the existing draft without sending; existing file pills remain unchanged. Text and link drags do not activate it.

## Agent mode · premium (21 November 2026)

Paper "avazal premium" → "Agent composer · premium · round 1" (A1–A5). Agent mode lives inside the toolbar, not around it:

- Tab toggles agent mode; there is no toolbar button for it. Turning it on hides Emoji and More and puts the picks after Plus: agent chip (16px mark, 13 / 20 medium `ink`, caret), a `ink-ghost` slash, then the project chip (13 / 20 `ink-secondary`). The agent menu opens above the picks, left-aligned.
- Send becomes "Start ↵" on the same `SendButton` used by Send (brand when ready, `disabled` otherwise); the New run canvas uses the same footer picks and button, labelled “Start run”.
- The hint line under the composer (⇥ agent mode, ⇧⇥ agent) is gone; the composer height does not change between modes.
- Replying to a running agent keeps the "Reply to Capy" header strip, with no key hint.

## C6 · Outlined (shipped, 22 November 2026)

Paper "avazal premium" → "Composer · premium · round 1": C6 dark (`RVC-3`), light (`S5A-3`), caption (`S56-3`), docked in #design (`1E72-3`, `1EGW-3`) and states (`1EZ8-3`). This is the one composer card: channels, DMs, the thread reply pane, the Agents run editor and the run reply all use `COMPOSER_CARD` (`components/chat/composer/frame/composer-card-class.ts`).

| Element | Value |
|---|---|
| Card | `raised` fill, 12px corners (`rounded-panel`), flush with the conversation column: no inset beyond the column's own padding, no float, no drop shadow. |
| Outline | `shadow-composer`. Dark: 0.5px inset ring at 12% `foreground`, a 1px inset top highlight (white 5%) and a 0.5px black (60%) outer edge. Light: a solid 1px inset `edge` ring. |
| Focus | `shadow-composer-focus`: the ring brightens (`edge` in dark, `edge-focused` in light) and a 3px halo at 4% `foreground` appears. The chat card follows `state.focused`; Agents cards use `focus-within`. Only `box-shadow` transitions, so nothing moves. |
| Body | 12 top, 8 sides and bottom, 6px gap; editor 14 / 20 with an 8px inset (text 16px from the card edge); toolbar 28px, 2px from the left. |
| Controls | Unchanged: +, emoji, More, Send (and the thread's Also send row). No formatting row. |
| States | Empty: placeholder, Send `disabled`. Typing: the card grows upward and the stream stays put. File attached: chips between text and toolbar. Thread: Also send row above the toolbar. |

Verification: `apps/web/e2e/specs/57-composer-outline.spec.ts` checks the outline, no drop shadow, the focus halo, disabled Send when empty and that a multi-line draft with a mention doesn't move the stream, in a channel, a DM, a thread and Agents New run, in dark and light.

## Typing line · Quiet line (29 November 2026)

Paper "avazal premium" → "Typing · round 1", direction A · Quiet line: dark `1MJ0-0`, light `1PJW-0`. One quiet line just above the composer card says who is typing. It replaces the dots and label that sat in the toolbar.

| Element | Value |
|---|---|
| Slot | `Composer.Typing` (`chat/stream/typing-indicator.tsx`), the first row inside `Composer.Frame` in channel and thread composers. 20px tall (`h-5`), `panel` fill, always rendered. Showing, hiding or changing typers never moves the stream, the card or any toolbar control. |
| Type | 12 / 16 `ink-faint`, the timestamp style. The names are `font-medium`, the verb is regular. One line, `px-4`, so the text starts where the editor text does; long names truncate and the dots stay. |
| Copy | First names. 1: "Maya is typing". 2: "Maya and Daniel are typing". 3+: "Maya, Daniel and 2 others are typing". No ellipsis: the dots are the ellipsis. |
| Dots | Three 5px circles (`size-1.25`), 4px gap, `ink-faint`, after the text. Fade only (`animate-typing-dot`): see `motion-spec.md`, Typing line. |
| Enter / exit | Fades in on `enter` after `--typing-delay` (300ms). Leaves in the same frame when typing stops or the typer's message lands. |
| Contrast | Measured in `/dev/chat`: dark `#8A8A8F` on `#141415` 5.36:1, light `#74747C` on `#FFFFFF` 4.63:1 (both AA for 12px text). |

Departures from the boards. The boards draw 16px face tiles before the names, a second grey (`ink-secondary` names) and 4px dots with a 3px gap. The build drops the faces and keeps one grey, so the line has the weight of a timestamp. The dots are 5px with a 4px gap, per the round 1 brief. The narrow copy ("Maya and 3 others") is not built: the 3+ copy fits a 360px pane and truncates below that. Agents don't send typing signals. Their activity stays on the existing shimmer status lines (`thread-summary-agents.tsx`, `run-card-line.tsx`), so the line has no agent variant.

Verification: `apps/web/e2e/specs/71-typing-line.spec.ts` drives `/dev/chat?scene=typing-cycle` (1 → 2 → 4 → nobody) at 1280px and 360px. It asserts identical bounding boxes for the card, the last message, the line and Send at every step, that the line sits directly above the card and its text lines up with the editor text, and that with reduced motion the dots hold at 1 / 0.6 / 0.3. `39-slack-typing.spec.ts` covers the real realtime path through the Slack fake. Dev scenes: `typing`, `typing-many`, `typing-cycle`.
