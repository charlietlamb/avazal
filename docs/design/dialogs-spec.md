# Dialogs spec

Source: Paper file "Charlie 2", page "Avazal run", section 8 "Dialogs", row 8 boards (y=12450): Dialog frame + confirms (88, 95, 99); Forward + New message (89, 90); Create channel + Browse channels (91, 92); Rename, topic, description + Add people (93, 94); Channel details (96); Status + Edit profile (97, 98); Share to Slack (100, parked). Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Values are dark and map to tokens with the hex tables in `shell-nav-spec.md` and `conversation-spec.md`.

Decisions the boards carry:

- One dialog frame for every dialog, confirms included: `menu` fill, `rounded-panel`, 1px `border` ring, `shadow-dialog` (0 24px 48px -12px), 20px padding, 16px gap, over `SCRIM_BACKDROP`. Use the [shared width variants](../../packages/ui/src/lib/styles/overlays/dialog-frame-styles.ts): confirm 400px, form 480px, picker 520px, wide 560px (used by the [identity dialog](../../apps/web/src/components/settings/agents/identities/identity-dialog.tsx)), details 600px.
- One footer: right-aligned Cancel (quiet) and one primary (brand or destructive) with the ⌘↵ keycap; the left slot holds step counts or a secondary action. Pending disables both buttons, hides the keycap and blocks Escape and scrim dismissal.
- One failure treatment: a quiet row above the footer (`fill-card`, `border-subtle` ring, `rounded-md`, `px-3 py-2.5`, 8px gap): 14px `destructive` alert glyph, title 13 / 20 medium `ink-secondary` ("Couldn't leave #design"), reason 12 / 16 `ink-muted` ("Slack didn't answer. Leave channel tries again."). No red body text, no red in the footer.
- Text carets are `ink` (foreground), never `brand`.
- Destructive confirms name the result in the button (Delete, Leave channel, Archive channel, Remove, Disconnect) and say what happens in Slack too. Unarchive is not destructive (brand).
- Pickers (Forward, New message, Add people, Create step 2) share one To field with recipient chips and ⌘K-style results under it.
- Anything only Slack can change says "Change in Slack ↗" or "Open in Slack ↗" in place of a control.
- Status clear-after options are the code's six (Don't clear, 30 minutes, 1 hour, 4 hours, Today, This week).

## Composition

| Primitive | Path | API | Used by |
|---|---|---|---|
| `DialogFrame` | `packages/ui/src/components/dialog-frame/dialog-frame.tsx` (parts in `dialog-frame/`) | `open`, `onClose`, `width: DialogFrameWidth`, `pending?`, children; compose `Header`, `Heading`, `Title`, `Description`, `Close` and `Failure` | every dialog |
| `DialogFailure` | `packages/ui/src/components/dialog-frame/dialog-failure.tsx` | `title`, `reason`; the failure row above the footer | every dialog |
| `DialogFooter` | `packages/ui/src/components/dialog-frame/dialog-footer.tsx` | children for the left slot, `cancelLabel = "Cancel"`, `label`, `tone`, `pending?`, `pendingLabel?`, `onCancel`, `onConfirm`; 8px gap, 30px buttons, `<Kbd variant="brand">⌘↵</Kbd>`; pending hides the key and disables both | every dialog |
| `ConfirmDialog` | `packages/ui/src/components/dialog/confirm-dialog.tsx` (existing) | `tone` (`brand` or `destructive`) passed to `DialogFooter`; renders the frame at 400px with no × and `DialogFooter`; failures render `DialogFailure` above the footer | 88, 95, 99 |
| `Field`, `TextField`, `SelectField` | existing form fields | label 12 / 16 medium `ink-secondary`, 6px gap, 32px input (`alpha-4`, `line-strong` ring, `rounded-control`, `edge` when focused, `destructive` ring on error), helper 12 / 16 `ink-faint`, error 12 / 16 `destructive` | all forms |
| `RecipientField` | `packages/ui/src/components/inputs/recipient-field.tsx` | children; min 36px, chips `RecipientChip` 24px (`chip`, `rounded-sm`, 16px face or 13px glyph, 13 / 16 medium, 16px ×) | 89, 90, 91, 94 |
| `PickerResults` | `chat/new-message/picker-results.tsx` (existing, restyled) | `MENU_ITEM` rows with names left-aligned 10px after the avatar or icon, `MENU_LABEL` groups, trailing `MENU_HINT`; disabled rows at 55% with "Already in channel" | 89, 90, 91, 94 |
| `MessageQuote` | `chat/message-quote.tsx` (existing) | 20px avatar, name, time, text on `fill-card` with `border-subtle` ring | 88, 89 |
| `SettingsCard` rows | `chat/details/*` | bordered card, rows 12px 14px with `border-subtle` rules: label 12 / 16 medium `ink-faint`, value 13 / 20 `ink`, trailing action 13 / 16 medium `ink-menu` | 96 |

Keep state-driven dialogs mounted through their exit using [DialogPresence](motion-spec.md#which-primitive). For a child dialog, keep the parent mounted in the same dialog tree; don't replace it or open an unrelated modal root. Use the footer's pending and failure slots instead of replacing the frame. Keep a real form submit path so Enter works from the inputs even when the footer action is not itself a submit button.

## Confirms (88, 95, 99)

| Dialog | Title | Description | Primary |
|---|---|---|---|
| Delete message | Delete message? | It's removed for everyone in Slack. This can't be undone. + `MessageQuote` | Delete (destructive) |
| Leave, public | Leave #design? | You can join it again from Browse channels. You also leave it in Slack. | Leave channel (destructive) |
| Leave, private | Leave #leadership? | It's private, so you'll need someone to add you back. You also leave it in Slack. | Leave channel (destructive) |
| Archive | Archive #design-reviews? | Nobody can post in it. Members can still read and search it, and anyone can unarchive it later. | Archive channel (destructive) |
| Unarchive | Unarchive #design-reviews? | Members can post in it again. Slack posts that you unarchived it. | Unarchive channel (brand) |
| Remove someone | Remove Tom Becker from #design? | They won't be able to see it again unless someone adds them back. Slack posts that they were removed. | Remove (destructive) |
| Disconnect | Disconnect Autumn? | Avazal stops syncing Autumn and deletes its messages and files from Avazal. Slack is untouched. | Disconnect (destructive) |

Pending: primary reads "Deleting…" / "Working…" at 60%, both disabled, Esc and scrim ignored. Failure: `DialogFailure` above the footer ("Couldn't leave #design" / "Slack didn't answer. Leave channel tries again."); the dialog stays open and the primary retries. Copy lives in `chat/channel-copy.ts`, `delete-message-dialog.tsx`, `workspace-menu.tsx`.

## Forward and New message (89, 90)

| Element | Value |
|---|---|
| Forward | 520px. `RecipientField` "To" with channels, private channels, people and group DMs; `MessageQuote`; Message field "Add a message, if you'd like"; note "Sends a link. Slack shows the preview."; primary "Forward message". |
| New message | 520px. `RecipientField` "To" with people then User groups ("Adds 6 people"). Note under the field: "Opens your direct messages with Maya." or "This starts a new group DM. Up to 8 people besides you." (`MAX_RECIPIENTS`). Primary names who you'll message ("Message Maya, Daniel, Priya"). Nothing picked: disabled primary, `left` "Pick someone to message". |

## Send to agent (Paper "Agents · orchestration", E2)

| Element | Value |
|---|---|
| Message chip | `new-run-message.tsx`. 24px, sized to its content, `rounded-sm`, `alpha-4` fill with an inset `hairline` ring, 4px left and 8px right padding, 6px gaps. A 16px `rounded-tile` `ChatAvatar`, the first name in 12 / 16 medium `ink-menu`, the message's preview text in `ink-muted` (truncates first), attachments, a 1×12px `hairline` rule and the place (`#channel` or the DM name) in `ink-subtle`. |
| Attachments | `messageMedia` (`agents/message-media.ts`): up to two 16px `rounded-tile` image thumbnails overlapping by 4px with a 1.5px `menu` ring; with no images, the first file's type icon and name; then the remaining count as "+5" in 11px medium tabular `ink-muted`. |

## Create channel and Browse (91, 92)

| Element | Value |
|---|---|
| Step 1 | 480px "Create a channel": Name with a 13px # lead, helper "Lowercase, no spaces or periods.", Make private checkbox ("Only invited people can find it. Can't be made public later."), "Start from a template" row (Slack link-out). `left` "Step 1 of 2"; primary Next. Slack errors under the field ("That name is already taken. Try another."). |
| Step 2 | "Add people to #q4-launch": `RecipientField` (people, emails, user groups) + results, note "They'll see the full history, in Slack too." Cancel reads "Skip for now"; primary counts people. `left` "Step 2 of 2". |
| Browse | The ⌘K panel per `sidebar-spec.md` (560px, `rounded-palette`, Not joined / Joined / Archived, fixed 64px trailing slot, Join chip with `<Kbd>↵</Kbd>`, footer hints and + Create channel). |

## Edit channel and Add people (93, 94)

| Element | Value |
|---|---|
| Modes | Rename channel (Name + # lead, "The new name shows for everyone, in Slack too."), Edit topic (one line + count "46 / 250", "Shown next to the name. Slack posts a short note in the channel."), Edit description (96px area, "Tell people what this channel is for."). Save disabled until changed. |
| Add people | 520px "Add people to #design": `RecipientField` + results; people already in the channel at 55% with "Already in channel"; external people "Northwind · external"; "Invite external people" row (Slack link-out); note "They'll see the full history, in Slack too."; primary "Add 1 person". |

## Channel details (96)

600 × 560, fixed height (body scrolls, nothing resizes between tabs). Header: 16px channel glyph, name 17 / 24 semibold, Huddle ↗ (30px line, Slack), ×. Tabs: About, Members (count), Settings, then Agents and apps ↗ and Automations ↗ as Slack link-outs. Footer: "Channel ID: C07Q1H2KXYZ" mono `ink-subtle` + Copy channel ID.

| Tab | Content |
|---|---|
| About | `SettingsCard`: Channel name, Topic, Description (Edit → 93), Created by (read-only), Notifications ("Only in Avazal", Edit). Then Copy link and Leave channel (`destructive` text → 95). |
| Members | People only (agents and apps live in their own tab). Find people + Add people (→ 94). 40px rows: 24px face, name 13 / 20 medium, "you", hint; hover Remove (→ 95). Invite external people (Slack). |
| Settings | Posting permissions and Huddles ("Change in Slack ↗"), Change to a private channel ("Open in Slack ↗"); danger card: Archive channel for everyone (→ 95), Delete this channel (Slack). |
| Loading | The same card with placeholder bars. |

## Status and Edit profile (97, 98)

| Element | Value |
|---|---|
| Status | 480px "Set a status", label "For Autumn". 36px field: 24px emoji button (`chip`, opens the emoji picker), text, ×. Empty: Suggestions as `MENU_ITEM` rows with the clear-after as `MENU_HINT` (In a meeting 1 hour, Commuting 30 minutes, Out sick Today, Vacationing Don't clear). Set: Clear after select (six options above); `left` "Clear status". |
| Edit profile | 520px "Edit your profile": 64px photo with "Change in Slack ↗"; Full name; Display name (helper "The name people see in messages and mentions."); Title + Pronouns ("they/them") on one row; Time zone picker (32px field: city, "Automatic ·" when Slack sets it, GMT offset and local time) opening a searchable menu: "Set automatically" with the detected zone, then every zone by offset with its local time. Saves to Slack through the desktop session's `users.prefs.set`; without the desktop app it stays read-only with "Change in Slack ↗". Primary Save changes, disabled until changed. Errors under fields ("Add your full name"); Slack failures in `DialogFailure` ("Couldn't save your profile"). |

## Share to Slack (100) · parked

Drawn on the frame (520px): preview of the email, Post to (`RecipientField`), Who can open it (segmented Link only / Full thread), Message. Slack Connect targets add a note and turn Full thread off. Parked with the full linked-object panel (76). Cross-link pills (70) are built.

## Data

| Dialog | Reads | Writes |
|---|---|---|
| 88 Delete | The message. | `DEL /v1/chat/conversations/:id/messages/:messageId` |
| 89 Forward | Sidebar rows. | `POST …/messages/:messageId/forward { conversationId, note }` |
| 90 New message | Members (`GET …/workspaces/:ws/members`), user groups (`GET …/usergroups`). | `POST /v1/chat/workspaces/:ws/dms { memberIds }` |
| 91 Create | Members for step 2. | `POST /v1/chat/workspaces/:ws/conversations`; `POST …/conversations/:id/members` |
| 92 Browse | `GET /v1/chat/workspaces/:ws/conversations`. | `POST …/conversations/:id/join` |
| 93 Edit | `ConversationDetail`. | `PATCH /v1/chat/conversations/:id` |
| 94 Add people | `GET …/conversations/:id/members`. | `POST …/conversations/:id/members` |
| 95 Leave, archive, remove | | `POST …/conversations/:id/:action` (leave, archive, unarchive); `DEL …/members/:memberId` |
| 96 Details | `GET /v1/chat/conversations/:id`, members, link, `GET /v1/chat/preferences`. | As 93–95; notifications `PUT /v1/chat/preferences`. |
| 97 Status | `MemberProfile` for me. | `PUT /v1/chat/workspaces/:ws/me/status { emoji, text, expiresAt }` |
| 98 Edit profile | `MemberProfile` for me. | `PUT /v1/chat/workspaces/:ws/me/profile { name, displayName, title, pronouns }` |
| 99 Disconnect | `GET /v1/chat/workspaces`. | `DEL /v1/chat/accounts/:accountId` |

Gaps: templates, invite external, posting permissions, huddle settings, making a channel private, deleting a channel, agents and apps, automations, photo and time zone are Slack link-outs (no write routes). Share to Slack (100) has no mail-thread inline or copy route (parked).

Gaps (5 November 2026, built without boards): the last shadcn dialogs now use `DialogFrame`, and `BaseDialog` and `FormDialog` are gone. Pick a time (send later, reminders, pause notifications): 304px frame, title and time-zone description, ×, the calendar, a 32px Time field, a failure row for an invalid time ("That time doesn't work" with the reason), Cancel and Schedule send. Invite a teammate: 480px, 32px Email and Role (`SelectField`), field errors under the field, a failed send as `DialogFrame.Failure` ("Couldn't send the invite" with the server's reason or "Try again in a moment."), Cancel and Send invite, pending blocks dismissal. Add link (Files editor): 480px, a 32px Link address field with its error line, Cancel and Add link. New document, New folder and Document properties: 480px, 32px Name and Folder (the shared dropdown, Workspace first, folder paths joined by " / "; the native select is gone), the source note as `DialogFrame.Note`, a failed save or archive as `DialogFrame.Failure` ("Couldn't save this change" / "The file may have changed; close and try again."), Archive as a quiet button in the footer's left slot, Cancel and Save. Version history: 600px with ×; a version preview puts Back to versions and Restore this version in `DialogFooter`, with a failed restore as `DialogFrame.Failure` ("Couldn't restore"). The Files conflict popover's error is the same quiet failure row ("Couldn't choose a version"). Section 8 needs boards drawn for Pick a time, Invite a teammate, Add link (Files), New document / Document properties and Version history (list, preview, loading and failure).

### Report failures once

This rule was implemented on 5 November 2026. A dialog that shows `DialogFailure` raises no toast: its mutations carry `INLINE_ERRORS`, including the hooks it wraps (`useChannelActions`, message delete, sidebar section edits, the profile and status saves, Browse's join). The same hooks used outside a dialog (join from the directory or preview, open a DM from a profile or mention card, status from the account menu) show one `showChatFailure` toast (alert, Retry or dismiss) and never the check-icon notice. Section name dialogs (New section, Rename section) now show `DialogFailure` ("Couldn't create the section" / "Couldn't save the section") instead of a toast. Board 88 needs a section-name failed state drawn. Settings confirms follow the same rule: Delete label, Disconnect mailbox and Remove member show only their `DialogFailure`, and a failed Reset sidebar shows only the row's failure line; none raises a toast or offers a toast Retry that runs outside the dialog. Board 99 already shows the failed confirm.

## Implementation

Built: shared frame, footer, failure row and recipient field; confirms and retry states; Forward and New message; Create channel and Add people; edits, counts and unchanged Save state; fixed-size channel details; Status and Edit profile. Mail and calendar confirms also use the shared frame and footer. Share to Slack remains parked.

## Verification

Every dialog in light and dark at 1440, idle, filled, pending and failed; confirm dialogs keyboard-only (⌘↵ confirms, Esc cancels); pickers with long names wrap chips without moving the results; channel details switches tabs without resizing.

The completion pass covered 90 browser cases and 40 interaction cases in light and dark, plus narrow-layout and pending-submission stress checks. Local evidence is in `apps/web/test-results/paper-finish`. Provider writes were exercised with fixture backends.

## Recipient directory correction · 28 October 2026

Paper Charlie 2 → avazal chat → `2G1E-0`. New message reserves a 216px results area across loading, results and failure. Pending directory requests show “Loading people…”, not an empty-search message. Directory failures expose the shared inline error with a recovery action. Retry retains the query and chosen recipients; successfully loaded results remain available if another directory source fails.

## Compact popovers and menus

Charlie 2 / avazal chat board `2G50-0` follows the Cursor model-menu reference (https://mobbin.com/screens/5086a06b-e76b-49ad-a5e4-c2100759b758). Shared popovers, dropdowns, context menus, selects and suggestion lists use the same menu surface: 8px corners, one inset hairline, soft downward shadow, no extra border or top bevel. Menus have 4px outer padding, 32px action rows, 13px native text and 8px icon gaps. Compact membership lists retain 28px rows and 16px avatars, with 13px medium names and 11px tabular timestamps. Popup motion uses 98% scale over 100ms, disabled under reduced motion. Dialog geometry remains separate.

## Slack user group management

Paper source is Charlie 2, Avazal run, board `2MNF-0`. Reuse the create-channel dialog and member picker. Metadata editing has name, mention handle and description. Membership editing is a separate dialog. Enable and disable are explicit row actions. Preserve entered values after conflicts or permission failures. Missing OAuth scope disables writes with a reconnect explanation.

| Data | Route |
|---|---|
| Groups and members | `GET /v1/chat/workspaces/:workspaceId/usergroups` |
| Create, update, membership, enable, disable | `POST /v1/chat/workspaces/:workspaceId/usergroups` with `UsergroupCommand` |
| Account operation availability | `GET /v1/chat/workspaces` |

Use existing 480px dialog width, menu background, labels, fields, footer and recipient chips. Do not introduce separate colors or spacing.

### Slack profile photo

Source: Charlie 2 / Avazal run, Paper `2MOM-0`, derived from existing profile dialog `2B8N-0`. Keep the existing 480px `ChatDialog`, field and footer tokens. The photo action opens a square preview with crop/zoom controls, an explicit save, and remove action. Keep the name/profile form independent. Use `PUT /v1/chat/workspaces/:workspaceId/me/photo` with the shared Upload/Remove request. Preserve preview after errors; unresolved or accepted-but-unrefreshed writes require refresh instead of another upload. Revoke preview object URLs and dispose decoded image resources when replaced or closed.

### Featured workflows

Source: Charlie 2 / Avazal run, Paper `2MPQ-0`. Use the existing 480px dialog with ordered workflow rows, compact move up/down/remove controls, a Slack workflow-link input and explicit Save order. Preserve edits on failure and disable all editing during save. Empty, loading, missing-permission and unresolved-write states use existing field/failure/footer primitives. GET/PUT `/v1/chat/conversations/:conversationId/featured-workflows` controls channel placement only. It does not discover or execute workflows.
