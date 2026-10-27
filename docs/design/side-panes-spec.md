# Side panes spec

Source: Paper file "Charlie 2", page "Avazal run", section 6 "Side panes", row 6 boards (y=7600): Side pane frame (73–76); Thread pane open · full app (73); Thread pane · states (73); Profile pane (74); File preview pane (75); Linked object panel (76, parked). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values are dark and map to tokens with the hex tables in `shell-nav-spec.md` and `conversation-spec.md`. Build every pane on the frame in **Composition**; do not hand-roll pane headers or close buttons.

Decisions the boards carry:

- One frame for every pane: 380px (`w-95`), a 44px header with a 1px `border` rule under it, a body that scrolls on its own. Today the three panes have three headers (32px thread, 32px profile with other padding, 48px file preview with a text "×"); they all move to the frame.
- The Slack source mark leads the header only where the pane shows provider content (thread). Profile and file preview have no mark.
- One pane at a time. Opening a profile from a thread replaces it; the titlebar pane toggle reopens the last one per conversation.
- Everything drawn is backed by today's API. What isn't is marked "Parked" on the board: agent drafts in threads, Huddle and email history on the profile, the linked object panel.

## Composition

| Primitive | Path | API | Used by |
|---|---|---|---|
| `SidePane` | `chat/side-pane.tsx` (new) | `label`, `header: ReactNode`, children; `aside` `w-95 shrink-0 flex-col` with a 1px `border` left inset, `max-lg:hidden`; body `flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]` | thread, profile, file preview |
| `SidePaneHeader` | `chat/side-pane-header.tsx` (new) | `mark?: ReactNode`, `title`, `context?: ReactNode`, `more?: ReactNode`, `close: ReactNode` (a link or button); 44px (`h-11`), `pr-2.5`, `pl-2.5` with a mark else `pl-4.5`, 6px gap; title 13 / 20 semibold `ink` truncating; context "in" `ink-subtle` + 12px `ConversationIcon` `ink-faint` + name 13 / 20 medium `ink-faint`, truncates first; `border-b border-border` | all panes |
| `SIDE_PANE_CLOSE` | `chat/header-styles.ts` | `CONVERSATION_ICON_BUTTON` with a 14px `CloseIcon` | all panes |
| Source mark | `ThreadSourceMark` (existing, 28px) | | thread |
| Messages | `ThreadRootMessage`, `ThreadReplyMessage`, `DeletedMessage` (`chat/message/`), `OutboxMessage` (existing) | | thread |
| Composer | `ComposerSlot` with `threadRootId` and the Also send row (existing) | | thread |
| Line buttons | `PROFILE_BUTTON` (30px, `rounded-control`, `shadow-line`) and `Button variant="line" size="mail-sm"` | | profile, file preview |
| Loading | `SkeletonScope` over placeholder content (existing) | | all panes |

`ReaderSidePane` (mail) stays as it is; it is not part of this row.

## Frame (73–76)

| Element | Value |
|---|---|
| Pane | 380px, `panel` surface (no fill change), 1px `border` left edge. Shown at `lg` and up. |
| Header | `SidePaneHeader`, see Composition. Trailing: optional More, then Close, both 28px `CONVERSATION_ICON_BUTTON` with 14px glyphs in `icon`. |
| Rule | 1px `border` under the header, always, the same hairline as the conversation tab row. |
| Loading | The header is real at once; the body is `SkeletonScope` over placeholder rows with the real geometry. Nothing moves when data lands. |

## Thread pane (73)

| Element | Value |
|---|---|
| Header | mark (`ThreadSourceMark`), "Thread", context "in #design" (DM: the person's name, no glyph). Close clears `?thread`. |
| Root | `ThreadRootMessage` (no thread summary), `pt-2`. App messages (with blocks and buttons) work as the root. |
| Replies rule | 30px (`h-7.5`), `px-5 pt-2.5 pb-1`, 10px gap: "3 replies" 12 / 16 medium `ink-subtle`, 1px `border-subtle` rule. Hidden at 0 replies. (Exists as `RepliesRule`; rule goes from `border` to `border-subtle`.) |
| Replies | `ThreadReplyMessage` (quiet body), same 36px avatar and 15 / 22 text as the stream. |
| Your reply sending | `OutboxMessage` + `OutboxStatusLine`, styled by section 5 board 65 (System pills + outbox, not built yet): 60% row, one 12 / 16 line: "Sending…" `ink-faint`; "Waiting for connection" + Delete; "Not sent" medium `destructive` + Retry (`ink-menu`) + Delete (`ink-muted`). No banner. The pane picks this up when 65 lands; it adds nothing of its own. |
| Composer | `ComposerSlot` `px-5 pt-2`, placeholder "Reply…", Also send to #channel (or the DM name) as a 14px checkbox row inside the composer, typing row reserved under it. |
| Behaviour | Opens at the bottom and sticks while replies arrive (`useStickToBottom`); reading marks the thread read (`useAutoRead`). |

## Profile pane (74)

| Element | Value |
|---|---|
| Header | "Profile", no mark. Close clears `?profile`. |
| Body | `p-5 pt-1`, 14px gap (`gap-3.5`). |
| Photo | square, full width (`aspect-square w-full`, 340 × 340 in the 380px pane), `rounded-md`, `avatar-edge`, as in Slack. No photo: the `ContactAvatar` tile with the initial. Today it is `h-60` (240px, cropped); change it. |
| Name | 17 / 24 semibold `ink` (`text-lead leading-6`) + pronouns 13 / 20 `ink-faint` on the same line; title 13 / 20 `ink-body`; under it `OrgBadge sm`, "External", "Workspace admin", "Guest" or "Deactivated account" 12 / 16 `ink-faint`. |
| Meta | `ProfileMeta` lines 13 / 20 `ink-body`, 14px glyph slot, `ink-faint` note: status (emoji, text, "until 3:00 PM"), presence (Active, Away, active N min ago; "notifications paused until tomorrow"), local time ("8 hours behind you", or your city for you). |
| Actions | `ProfileActions`: someone else Message + More; you Set a status + Edit profile (`chip` fill) + More. |
| More | Copy member ID, Copy display name (toasts "Member ID copied", "Display name copied"). |
| Contact | `ProfileContact`: top `border` rule, "Contact information" 12 / 16 medium `ink-faint`, 32px rows: glyph, value, "Copy". |

The profile pane already matches the board apart from the header and the square photo; the work is moving it onto `SidePane` and making `MemberPhoto` square.

## File preview pane (75)

| Element | Value |
|---|---|
| Header | the file name as title (truncates), no mark, Close (14px `CloseIcon`, not a text "×"). Close clears `selectedFile`. |
| Preview | `px-5`: 300px (`h-75`), full width, `raised`, 1px `border` inset ring, `rounded-md`. Images `contain`; PDFs embed (`object`), falling back to the type tile; other types the 48px `FileTile` (`rounded-lg`). Image errors use `ImageUnavailable` with Try again. |
| Actions | `px-5 py-4`, 8px gap: Download (when the file has a URL), Go to message (when `messageId` is known). 30px line buttons. |
| Facts | 12 / 18, 96px label column `ink-faint`, value `ink-body`, "—" when unknown: Shared by, Shared in, Added (chat day + 12-hour time), Size. |
| Visibility | joins the other panes at `lg` and up (today it shows at every width). |

## Linked object panel (76) · parked

Designed on the row 6 board, not built: it waits on cross-link pills (section 5, board 70). It is one component, `LinkedObjectPane` = `SidePane` + `PaneTabs` + `ListRow`, with nothing new beyond `PaneTabs`.

| Element | Value |
|---|---|
| Header | `SidePaneHeader` with the object's source mark (Gmail, Calendar, Drive), the object title (truncates), More, Close. |
| Tabs | `PaneTabs` (new, `chat/side-pane-tabs.tsx`): the `ConversationTab` look at pane padding: 36px, `px-5`, 20px gap, 13 / 16 medium, active `ink` + `shadow-underline`, idle `ink-muted`, count `ink-subtle`; 1px `border` rule under. Thread, Referenced in (count), Attachments (count). |
| Thread tab | `px-5 py-4`, 12px gap: subject 15 / 20 semibold `ink`; 16px avatar + sender 13 / 18 medium `ink-menu` + `OrgBadge sm` + "3 messages · 10:31 AM" 12 / 16 `ink-subtle`; latest message 13 / 20 `ink-body`; Reply and "Open in Gmail ↗" line buttons. Then a `ListGroup` "Latest messages" with one row per message. |
| Rows | `ListRow` in `px-2`: 36px, `px-3`, 12px gap, `rounded-lg`, no dividers. 16px avatar or glyph; name 13 / 18 medium `ink-menu` in a 104px lane; text 13 / 18 `ink-muted`, truncating; time 12 / 16 `ink-subtle` in a 64px `RowMeta`. Hover fills `alpha-4` and `RowActions` swaps the time for the action (Jump to, Download) in the same 64px slot, so nothing moves. |
| Referenced in | Rows grouped by place with `ListGroup` labels (#channel, DM name, Calendar). Jump to opens the message. |
| Attachments | Same row: file glyph, name (truncates), size 12 / 16 `ink-subtle`, time; Download on hover. |
| Out of scope | Expanded mode (LO L2, fills the content card, Esc restores) and several objects open at once. One object at a time, like every pane. |

## Data

| Pane | Reads | Writes |
|---|---|---|
| Frame | Open state in the URL: `?thread=<messageId>`, `?profile=<memberId>`; file preview in surfaces UI state (`selectedFile`). | None. |
| Linked object (parked) | Mail thread `GET /v1/mail/threads/:threadId`; event `GET /v1/calendar/events`; attachment `GET /v1/mail/messages/:id/attachments/:index`. | Reply `POST /v1/mail/threads/:threadId/reply`. |
| Thread | `GET /v1/chat/conversations/:id/messages/:root/replies` → `ThreadPage { root, replies[], members[] }`. | Reply `POST …/messages { content, threadRootId, broadcast }` (broadcast = Also send); app buttons `POST …/messages/:id/actions`; read `POST /v1/realtime/read` with `threadRootId`. Pending and failed rows come from the local outbox (`composer/outbox.ts`). |
| Profile | `GET /v1/chat/workspaces/:ws/members/:id` → `MemberProfile { member, presence }` + live `Presence` hints. | Message `POST /v1/chat/workspaces/:ws/dms`; status `PUT …/me/status`; profile `PUT …/me/profile`. |
| File preview | The `FileEntry` from `GET /v1/chat/conversations/:id/files` (`file`, `kind`, `conversationId`, `messageId`, `sharedBy`, `sharedAt`). | Preview and download `GET /v1/chat/workspaces/:ws/files/:fileId?variant=full(&download=1)`. |

Gaps (parked on the boards): agent draft cards in threads (no schema or route), Huddle link-out and email history on the profile (no member link-out, no mail-by-address query in chat), the linked object panel (no pill payload in chat messages, no "referenced in" query, no panel open state).

## Phase B plan (one agent, in order)

1. Frame: add `SidePane`, `SidePaneHeader` (with its bottom rule), `SIDE_PANE_CLOSE`.
2. Thread pane on the frame: header with mark and context, `RepliesRule` to `border-subtle`, verify the Also send row and outbox lines against the board.
3. Profile pane on the frame: header, and `MemberPhoto` square (`aspect-square`, `rounded-md`).
4. File preview pane on the frame: 44px header with `CloseIcon`, `max-lg:hidden`, facts and actions unchanged.
5. Gate after each step: `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`; one commit per step. Update `DESIGN.md` with the `SidePane` primitive in step 1.

## Verification

`/dev/chat?state=design` with `&thread=` and `&profile=` set, and a channel's Files tab with a file selected, in light and dark at 1440; check the pane header sits on the conversation title row with its rule, and nothing moves when the pane loads.
