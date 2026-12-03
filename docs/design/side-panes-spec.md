# Side panes spec

Source: Paper file "Charlie 2", page "Avazal run", section 6 "Side panes", row 6 boards (y=7600): Side pane frame (73–76); Thread pane open · full app (73); Thread pane · states (73); Profile pane (74); File preview pane (75); Linked object panel (76, parked). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values are dark and map to tokens with the hex tables in `shell-nav-spec.md` and `conversation-spec.md`. Build every pane on the frame in **Composition**; do not hand-roll pane headers or close buttons.

Decisions the boards carry:

- One frame for every pane: 380px initially, resizable from 300px to 640px, a 40px header with a 1px `border` rule under it, a body that scrolls on its own. Thread, profile, file preview and the basic linked pane use this frame.
- The Slack source mark leads the header only where the pane shows provider content (thread). Profile and file preview have no mark.
- Below 1024px, the selected pane replaces its sibling content instead of disappearing. Closing it reveals the retained conversation or file list. This correction is recorded on [Paper board 110](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-H-0) (`2CQG-0`, Runtime behavior corrections).
- One pane at a time. Opening a profile from a thread replaces it; the titlebar pane toggle reopens the last one per conversation.
- Everything drawn is backed by today's API. What isn't is marked "Parked" on the board: agent drafts in threads, Huddle and email history on the profile, the linked object panel.

## Composition

| Primitive | Path | API | Used by |
|---|---|---|---|
| `SidePane` | `packages/ui/src/components/side-pane/side-pane.tsx` | `aria-label`, children; compose `Header` and `Body`; `aside` `w-95 shrink-0 flex-col` with a 1px `border` left inset, `max-lg:w-full` within `SidePane.Layout`; body `no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto` | thread, profile, file preview |
| `SidePane.Header` | `packages/ui/src/components/header-bar/header-bar.tsx` | `size="pane"`; compose mark, `HeaderBar.Title`, context and `IconButton` close; 40px (`h-10`), `pr-2.5`, `pl-2.5` with a mark else `pl-4`, 6px gap; title 13 / 20 semibold `ink` truncating; context "in" `ink-subtle` + 12px `ConversationIcon` `ink-faint` + name 13 / 20 medium `ink-faint`, truncates first; `border-b border-border` | all panes |
| Close | `packages/ui/src/components/buttons/icon-button.tsx` | `variant="toolbar" size="lg"` with a 14px `CloseIcon` | all panes |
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
| Your reply sending | `OutboxMessage` + `OutboxStatusLine`, styled by section 5 board 65 (System pills + outbox, built): 60% row, one 12 / 16 line: "Sending…" `ink-faint`; "Waiting for connection" + Delete; "Not sent" medium `destructive` + Retry (`ink-menu`) + Delete (`ink-muted`). No banner. The pane picks this up when 65 lands; it adds nothing of its own. |
| Composer | `ComposerSlot` `px-5 pt-2 pb-3`, placeholder "Reply…", Also send to #channel (or the DM name) as a 14px checkbox row inside the composer, typing row reserved under it. Like the stream it sits in `StreamFooter` (sticky at the bottom of the scroller, `mt-auto`), so replies scroll under the composer card instead of being cut off above it. |
| Behaviour | Opens at the bottom and sticks while replies arrive (`useStickToBottom`); reading marks the thread read (`useAutoRead`). |

## Todo pane · GitHub preference (00E.5)

Source: [Charlie 2 → Tickets · Minimal detail](https://app.paper.design/file/01M5MVWX9965G95805FF0ZCJZP/p-1Z-0), board 00E.5 (`AW36-1`).

The GitHub section sits between the item fields and comments, independent of the completion checkbox. The switch row has a subtle top rule, a 52px minimum height, a 16px gap, and the shared 32 × 18 switch. Use the 13/20 medium label and 12/16 quiet helper: “Complete when a linked PR merges.” when off and “Waiting for a linked branch.” when on without a link.

| Data | Read | Write |
|---|---|---|
| Work ID and merge preference | The list supplies the work ID; `GET /v1/work/items/:id?conversationId=…` supplies the pane's automation rule | `PUT /v1/work/items/:id/merge-rule` with the current conversation and desired boolean |

### Todo pane · GitHub development (00E–00E.1)

The compact row chip reports linked development without changing the checkbox lane. The pane displays the confirmed branch or PR beside the preference. No open PR keeps the rule waiting; multiple eligible matches require a deliberate choice. Show the PR number and base branch while watching. When GitHub access is unavailable, pause watching and hide the artifact details without unlinking it. A verified branch recreation requires a fresh link.

After a PR is selected and observed open, only GitHub's confirmation of that exact PR merging into the watched base can complete the todo. A waiting link automatically selects the sole eligible PR: it was opened at or after the link's GitHub second, matches the exact live ref head, and descends from the linked head. Contradictory generation or ancestry evidence sticks and sends the pane back to PR choice. Watch explicitly confirms an open PR; later branch deletion does not invalidate that exact selection. Transient errors leave the stored projection unchanged.

| Data | Read | Write |
|---|---|---|
| Verified development link | Development section of `GET /v1/work/items/:id?conversationId=…` | `PUT /v1/work/items/:id/development`, `DELETE /v1/work/items/:id/development` |
| Compact development chip | Authorized list response, alongside the work ID | Opens the todo pane |
| Selected pull request | Development projection | `PUT /v1/work/items/:id/development/pull` |
| Completion pending, completed, needs attention and Undo | Completion section of the work detail returns the Slack checkbox and the latest authorized operation separately | `PUT /v1/work/items/:id/completion` submits an explicit completion, reopen or repair intention |
| Organization automatic dispatch | Completion read includes the current setting | Owners and admins can set it using `PUT /v1/work/completion/automatic`; defaults off and does not block manual repair |
| Jev suggestion | Verified open PR from a relevant run; explicit request | `POST /v1/work/items/:id/development/suggestion`, `PUT /v1/work/items/:id/development/suggestion` to confirm or dismiss |
| Signed GitHub delivery | — | `POST /webhooks/github/events`; refreshes the scoped development projection |

Gaps: review-readiness details and live GitHub App verification.

## Todo pane · Source and comments (00C, 00E)

The source message is shown as a flat message row after development and documents. Its channel button navigates within Avazal. Slack-backed comments scroll with the pane body; the reply composer stays pinned in its own footer. Earlier comments are revealed by Load older. Unavailable comments show an in-pane status rather than a Slack link.

| Data | Read | Write |
|---|---|---|
| Todo identity, source and fields | `GET /v1/work/items/:id?conversationId=…` | Existing Slack list item writes |
| Linked source message | Chat thread read resolves the linked message for the card | — |
| Comment thread | `GET /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments?cursor=…`; the first page contains the newest comments, and `nextCursor` and `hasMore` let the pane load older comments. Desktop reads through its Slack session and maps the page through `POST …/comments/thread`. | `POST …/comments` replies to the record thread; desktop can send through its Slack session. |
| Activity | `GET …/items/:itemId/activity?cursor=…` returns Avazal custom-field changes newest first, 50 a page, keyed by the last entry id. It checks list access through the viewer's Slack session like the item read and answers 404 otherwise. The pane interleaves changes with comments as one-line rows ("Charlie Lamb set Estimate to 5"). | Written in the same transaction as each custom-field value write; unchanged values add nothing. Deleting a field deletes its history. |

Activity sits under a hairline with no heading or count: comments and changes in one timeline, with "Load older" above it only when there is more. The Todo menu's "Open in new tab" opens the Todo's own page (`/<workspace>/v/todo_<list>_<item>`), which keeps the pane's layout in a centred 720px column.

Activity records only custom-field changes made in Avazal. Slack column edits, Agent picks, archive and comments-as-events are not captured yet, so older or Slack-side history is never shown.

Hermetic verification uses signed deliveries from the GitHub fake, real reconciliation, and Slack fake read-back through completion and Undo. The test seeds an installation grant; it does not exercise the live OAuth or App installation UI.

Gaps: The browser shares the unlisted Slack app's reply rate limit. Long threads may need several Slack requests to find the newest comments and may hit that limit.

### Todo pane · Linked documents (00E.2–00E.4)

Use the flat Documents list: three quiet title/location rows before Show more. Search the authorized library in an anchored picker; folders are context, not link targets. Open linked documents in the existing reader, not a second editor. A restricted link keeps no readable title or path.

| Data | Read | Write |
|---|---|---|
| Document candidates | `GET /v1/documents` | — |
| Todo document links | Documents section of the work detail | `POST /v1/work/items/:id/documents`, `DELETE /v1/work/items/:id/documents/:documentId` |
| Reader and related todos | `GET /v1/documents/:id`, `GET /v1/documents/:id/work-items` | — |

### Todo pane · Properties

The pane shows a list's own columns and never adds any. Fields sit in three tiers under the title. Assignee, due date, priority and status (by role) are outlined chips. Any other short column (select, person, date, number, checkbox) gets a labelled row: a 6.5rem faint label and a value tile with the pane's 8px bleed. Long text and links stay as stacked sections. A value counts as empty when it has no ids, when its choice ids aren't among the column's options, or when its kind doesn't match the column. Empty editable values show the column's hint (Add, Assign, Set date). Empty read-only values are hidden. Select values inside a chip drop their own fill so a chip never nests another. A choice menu with no options says "No options", and Clear appears only when a visible option is selected. Unknown ids are kept on save.

Dev boards: `/dev/todo-sheet?board=schema-variation` (also `-narrow`, `-read-only`, `-list`). Gaps: no Paper board yet; it needs drawing in "Charlie 2".

| Data | Read | Write |
|---|---|---|
| Columns and values | `GET /v1/work/items/:id?conversationId=…` (fields come from the Slack list schema) | Existing Slack list item writes |

## Viewable objects (Artifacts · round 1, V0–V5)

Paper Avazal 2, page "Artifacts · round 1". A canvas or a to-do opens in one frame: a shared 44px header (kind tile, title, "in #channel" when the header is wide enough, then one row of equal quiet `header` icon buttons: Copy (menu with Copy link, plus Copy Markdown on canvases), Share (popover: the link, Just me / Org / Public, a one-line note, Reset link when Public and Copy link), Open in new tab in a pane or Open in Avazal on its own page, and More; a canvas puts its sync status, comments and source toggle before them) over the kind's existing body (`CanvasTab`, `TaskItemPane`). `packages/schema/src/refs/viewable.ts` maps a ref to a stable id (`canvas_<file>`, `todo_<list>_<record>`) and `/<workspace>/v/<id>`. `apps/web/src/viewables/viewables.tsx` maps a resolved summary to the header fields and body. Click opens the split pane; ⌘-click opens the web link. A message that links to a canvas or a to-do unfurls each one as a 52px card, the only control that opens it; inline, the link reads as the object's name in plain text.

Stage 1 shares with the workspace only: Workspace is shown as a fixed pill and Public is hidden until public links land. Gaps: the V1 more menu is parked; other artifact kinds (pages, screenshots, reports, files) come in stage 2.

| Data | Read | Write |
|---|---|---|
| Header fields and access | `POST /v1/refs/resolve` with the web link or the Slack URL; only workspace members get a summary. A to-do's own title comes from the stored list snapshot, otherwise the list name. | — |
| Bodies | Existing canvas and list reads | Existing canvas and list writes |

## Profile pane (74)

| Element | Value |
|---|---|
| Header | "Profile", no mark. Close clears `?profile`. |
| Body | `p-5` (20px above the photo), 14px gap (`gap-3.5`). |
| Photo | square, full width (`aspect-square w-full`, 340 × 340 in the 380px pane), `rounded-md`, `avatar-edge`, as in Slack. No photo: the `ContactAvatar` tile with the initial.  |
| Name | 17 / 24 semibold `ink` (`text-lead leading-6`) + pronouns 13 / 20 `ink-faint` on the same line; title 13 / 20 `ink-body`; under it `OrgBadge sm`, "External", "Workspace admin", "Guest" or "Deactivated account" 12 / 16 `ink-faint`. |
| Meta | `ProfileMeta` lines 13 / 20 `ink-body`, 14px glyph slot, `ink-faint` note: status (emoji, text, "until 3:00 PM"), presence (Active, Away, active N min ago; "notifications paused until tomorrow"), local time ("8 hours behind you", or your city for you). |
| Actions | `ProfileActions`: someone else Message + More; you Set a status + Edit profile (`chip` fill) + More. |
| More | Copy member ID, Copy display name (toasts "Member ID copied", "Display name copied"). |
| Contact | `ProfileContact`: top `border` rule, "Contact information" 12 / 16 medium `ink-faint`, 32px rows: glyph, value, "Copy". |

### App profiles (no board yet)

Built without a Paper board; it reuses the profile pane layout. One `?profile=` param and one `ProfilePane` serve people and apps.

| Author | Click opens | Data |
| --- | --- | --- |
| App with a synced bot user (`kind` `bot` or `app`) | `?profile=<bot user id>` | `GET …/members/:id`, as for people |
| App posting through `bot_profile` only, webhooks with a custom username and icon, Slack Connect apps whose bot user we never synced | `?profile=<appId>` | The latest `App` author for that app in the cached messages and replies; no request |
| Unknown author | Not clickable | None |

The pane shows the icon, name, `APP` (same tag as the message header), the org badge for Slack Connect apps and "Removed app" for deleted bot users. Apps get no Message button, and the More menu says "Copy app ID". Mentions of bots and the hover card follow the same rules.

Gaps: app description and "Added by" (Slack exposes neither through `users.info` or `bots.info`); Message, since sending to an app only works when its Messages tab is on, which no public API reports; Add to channel (no invite flow to reuse); deleted state for `bot_profile`-only apps (we don't store `bot_profile.deleted`); the app's own name for webhooks that post under a custom username (the pane shows the latest username); a profile reloaded on an `appId` shows the member error until that conversation's messages load.

Profile metadata reserves three rows (status, presence, local time), each 20px with 4px gaps. The loading fallback uses the known directory member, preserving photo, name and contact geometry.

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

Gaps (parked on the boards): agent draft cards in threads (no schema or route), Huddle link-out and email history on the profile (no member link-out, no mail-by-address query in chat), the full linked-object tabs and Referenced in query. Cross-link pills and a basic mail/event pane with URL state are built.

## Implementation

Thread, profile and file preview use the shared frame. The basic linked mail/event pane uses it too; the full tabbed panel remains parked. Browser checks confirmed 380px panes, 44px headers, 340px square photos, 340 × 300 file previews, long-text truncation, stable profile loading, working close links and hidden panes below `lg`.

## Verification

`/dev/chat?state=design` with `&thread=` and `&profile=` set, and a channel's Files tab with a file selected, in light and dark at 1440; check the pane header sits on the conversation title row with its rule, and nothing moves when the pane loads.

## Resizing

Paper Charlie 2 / avazal chat, board `2G4G-0` (08 · Side panes · resize behavior). The shared shadcn Resizable layout owns the divider for threads, profiles, files and linked content. It starts at 380px, bounds the pane to 300–640px and keeps at least 320px for the main content. A quiet hairline gains contrast on hover, drag and keyboard focus; the hit target is wider than the visible line. Arrow keys resize. Below 1024px the pane fills the content area and the divider is hidden. Opening, closing and dragging retain the main component and its draft.

Profile metadata uses content-sized rows with a 4px gap. Missing status, presence, or time-zone fields reserve no empty rows.

## Triggers detail pane (F6)

Source: [Avazal 2 → Triggers](https://app.paper.design/file/01M8KYQZCW7M72CDXTYBSZT7QS/p-2S-3), F6 light (`BV0X-3`) and dark (`BTED-3`). The 400px pane has 10px light and 12px dark corners, and pane-local previous and next controls in its 44px header. Navigation follows the displayed trigger groups and stops at either end.

The delivery card sits before Sensitivity when the most recent set of recorded channel deliveries contains a failure and the trigger still has a channel destination. It shows the date and reason of the past failure; the visible, unfilled “Post elsewhere” action opens Reports in the existing detailed editor for users allowed to edit the trigger. The pane’s agent Retry is outlined. The per-run Retry (filled) and Open draft controls remain unchanged in Runs.

Gap: the delivery result has a route kind and reason, but not a destination ID, bot membership, or a count of matches missed for that channel. Direct posts do not produce these delivery results. There is no trigger action that adds Avazal to a channel. The pane does not infer the current channel’s health or offer an invitation action.
