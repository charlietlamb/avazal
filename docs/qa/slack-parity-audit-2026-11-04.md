# Slack parity audit, 4 November 2026

Lead QA pass over Avazal's Slack client against real Slack in `avazal.slack.com`, run from a Claude Code cloud session on `origin/main` at `92ec955`. This is an audit only: no product code changed. Evidence images are in [`slack-parity-audit-2026-11-04/`](slack-parity-audit-2026-11-04/). `msg-*.png` files show Slack on the left and Avazal on the right.

## How the audit ran

- **Avazal side.** A real desktop app (Electron, Linux, xvfb) built from `main`, signed in to a private test org on the hermetic stack. It was connected to `avazal.slack.com` through the real Slack OAuth flow as Parity Tester, using the Avazal Dev Slack app and the saved Slack session (`SLACK_PARITY_STATE`). The workspace imported all channels. A new harness spec, `apps/desktop/e2e/specs/90-slack-audit.spec.ts`, keeps that app open. A small `E2E_DESKTOP_DEBUG_PORT` hook in `apps/desktop/e2e/desktop.ts` lets scripts drive it over CDP. To repeat the audit, run `E2E_SLACK_AUDIT=<dir> E2E_DESKTOP_DEBUG_PORT=9333 bun run test:real-slack specs/90-slack-audit.spec.ts`, then wait for `<dir>/ready.json`.
- **Slack side.**
  - The real Slack web client (`app.slack.com`) ran headless as Parity Tester, using the same saved session.
  - Jim Bob posted through his user token. Its scopes are `channels:history, groups:history, channels:read, team:read, users:read, chat:write, reactions:write`, so Jim cannot upload files, open DMs or touch canvases.
  - Parity Tester's web-client token covered the remaining API calls. Canvas and List APIs refuse that token type (`not_allowed_token_type`), so canvases and lists were built in Slack's own editor.
- **Where.** Everything ran in a throwaway channel, `#qa-audit-1104`, plus `#qa-avz-made-1104`, which was created, renamed and archived from Avazal. Charlie's real account and the shared group DM were not used. No CAPTCHA appeared.
- **What "live" means here.** The local stack has no public URL, so Slack's Events API cannot reach it and Socket Mode needs an app-level token we don't have. Slack-to-Avazal changes therefore arrive only through the desktop import, the 5-minute reconcile and the desktop session sync. Inbound latency numbers below are for that path, not for production webhooks. Gaps that would only be fixed by live events are marked as such.
- **Platform.** Linux desktop, so the modifier key is Ctrl. Shortcut findings may not reproduce with ⌘ on macOS. The fake Slack was not needed. Every row below was exercised against real Slack unless the "How tested" column says otherwise.

Status key: **Works** (matches Slack), **Differs** (works, but not like Slack), **Broken** (does the wrong thing), **Missing** (Slack has it and Avazal doesn't), **Not testable** (reason given).

## 1. Coverage table

### 1.1 Message formats (created in Slack, read in Avazal)

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Bold, italic, strike, code, underline, combined styles | Rendered | Rendered | Works | M01: Jim posted `rich_text`; side by side |
| Code block, long lines, tabs | Wrapped mono block | Mono block with copy button | Works | M02 |
| Block quote with inline bold | Rendered | Rendered | Works | M03, `msg-m03-quote.png` |
| Bullet and ordered lists, three indent levels, `offset` | Rendered | Rendered (•, ◦, ▪; 1., a.) | Works | M04, `msg-m04-lists.png` |
| Labelled, bare, mailto and styled links | Blue inline text | Chip with globe icon and host; query string hidden | Differs | M05, A06, `msg-a06-link.png` |
| User and channel mentions | Highlighted | Highlighted (self mention in accent) | Works | M06, A07 |
| Mention of a deactivated user, archived channel, private channel, bot | Slack resolves names | Not seen: posted after the Avazal window was lost | Not testable | M06 rerun posted; see §4 |
| User group mention (`<!subteam^…\|@qa-team>`) | Unknown group shows as an empty chip | Shows "@group" and drops the label | Differs | M13; groups can't be created on this plan (`permission_denied`) |
| @here, @channel, @everyone | Highlighted | Highlighted | Works | M07 |
| Standard emoji, skin tones, flags | Rendered | Rendered | Works | M08, `msg-m08-emoji.png` |
| Custom emoji (`:shipit:`, `:autumn:`) | Image | Image | Works | M08, M09 |
| Unknown emoji name, ZWJ family name | Literal `:name:` | Literal `:name:` | Works | M08 |
| Emoji-only message (jumbo) | Large | Large | Works | M09, A08 |
| Date element and `<!date^…>` | "Today at 1:46 PM" | "Today at 13:46"; `{date_short}` becomes "Wed 4 Nov" | Differs | M10, M13, `msg-m10-due.png` |
| Colour element | Swatch | Hex text | Differs | M10 |
| CJK, Arabic, Hebrew, zalgo, ZWJ, RTL override | Rendered | Rendered, RTL run respected | Works | M11, M12, `msg-m11-unicode.png` |
| mrkdwn-only text (no blocks) | Parsed | Parsed, including fake "• " and "1." lines | Works | M13 |
| Broken markdown (`*unclosed _mixed`, `[md](link)`, `<not\|a link>`) | Literal; Slack escapes spaced URL | Literal; spaced URL becomes a chip "spaced ex%20ample.com" | Differs | M14, `msg-m14-broken-markdown.png` |
| HTML or script injection text | Escaped literal | Escaped literal | Works | M18 |
| 34k-character message (Slack splits it) | 9 consecutive parts | 9 parts | Works | M15 |
| 41k-character message | Accepted (`chat.postMessage` ok) | Not seen, same reason | Not testable | X01; see §4 |
| Zero-width-space-only message | Empty row | Empty row | Works | M16 |
| 60 short lines | Shown in full | Shown in full, no "show more" | Works | M17 |
| Big, medium and small heading in a message (new composer) | `header` block with `level` | Heading rendered | Works | S01, `msg-s01-big.png` |
| Divider in a message (new composer) | `divider` block | Rule rendered | Works | S01 |
| `/me` message | Italic | Plain, not italic (API `chat.meMessage`); the `/me` slash command shows "Name text" | Broken | ME01 vs ME02, `msg-me01.png` |
| `/shrug` | Appends ¯\\_(ツ)_/¯ | Shown | Works | SH01 |
| Edited marker | "(edited)" | "(edited)" | Works | E01, CC01 |
| Deleted message without replies | Disappears | Disappears | Works | D01 |
| Deleted parent with replies | "This message was deleted." plus "1 reply" | Pill without reply count; reply only reachable from Threads | Broken | D02 |

### 1.2 Messages written in Avazal and read in Slack

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Plain send | — | Optimistic row 233–352 ms; in Slack 94–444 ms later | Works | `outlat.ts`, 3 runs |
| Ctrl+B bold, Ctrl+Shift+X strike | ⌘/Ctrl shortcuts | Applied | Works | A01 |
| Ctrl+I italic | Italic | Moves focus out of the composer; the next keys fire global shortcuts | Broken | A01, `avazal-ctrl-i-focus-lost.png` |
| Ctrl+Shift+C inline code | Inline code | Nothing applied | Broken | A01 (Linux) |
| Inline markdown `*b* _i_ ~s~ \`c\`` | Converted, spaces kept | Converted but the spaces between them are deleted: "bolditalicstrikecode" | Broken | A02, `msg-a02-markdown.png` |
| `- ` and `1. ` lists after Shift+Enter | List | Stays literal text | Differs | A03, `msg-a03-list.png` |
| Tab inside a list | Indents | Leaves the composer and drops what follows | Broken | A03 |
| `> ` quote mid-message | Quote | Literal | Differs | A03/A04 |
| ` ``` ` code block mid-message | Code block | Literal backticks | Differs | A05, `msg-a05-code.png` |
| Links, `[label](url)` | Link | Link (Slack has no markdown links; Avazal adds them) | Works | A06 |
| @mention, #channel and custom emoji autocomplete | Menus | Menus, sent as proper elements | Works | A07 |
| Typed `:thumbsup::skin-tone-5:` | Converted to emoji on send | Sent as literal text | Differs | A07, `msg-a07-mention.png` |
| Unicode and RTL send | — | Sent intact | Works | A07 |
| Reaction from Avazal | Shows in Slack | Shows | Works | 👀 on A06 |
| Edit last message with ↑ | Edits | Slack gets the edit, but Avazal shows "Slack did not confirm this" and keeps the old text | Broken | `avazal-edit-false-error.png` |
| Thread reply | In thread | In thread; pane opened in 102 ms | Works | TR1 |
| Also send to channel | Broadcast row | Broadcast row, both ways | Works | TR2, T01 |
| Delete own message | Gone | Not completed: the window was lost mid-flow | Not testable | §4; code `slack-session.ts:328` |
| DM send | Delivered | Delivered, but a "Something went wrong" toast appeared and the row showed about 10 s later | Broken | DM01, `avazal-dm-false-error.png` |
| Schedule message | In Slack's Scheduled | Scheduled in Slack, but missing from Slack's Drafts & sent → Scheduled | Differs | SCH02, `slack-scheduled-missing-avazal.png` |
| Messages scheduled in Slack | Listed | Not listed ("scheduled outside Avazal don't show up") | Missing | SCH01 |
| Forward | Native share card | Posts note plus permalink (not a native share) | Differs | Code: `chat-writes.ts:308`; Slack→Avazal FW02 renders well |
| Slash commands | 26 commands and app shortcuts | Blocked with a toast | Missing | `slack-shortcuts-menu.png`; code `send-checks.ts` |
| Character limit | 40k counter | No counter; Slack error after send | Differs | Code |
| Offline send | Queued | "Waiting for connection", delivered 1.4 s after reconnect | Works | OFF01, `avazal-offline-send.png` |

### 1.3 Composer and toolbar

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Formatting toolbar | 12 buttons: B, I, U, S, Paragraph/heading, link, ordered list, bullet list, quote, code, code block, divider | No formatting buttons; keyboard only | Missing | `slack-composer-toolbar.png` vs `avazal-channel-first-look.png` |
| Headings in messages | Big, medium and small | Can't create | Missing | Slack Paragraph menu |
| Underline | Ctrl+U | No shortcut (Ctrl+U uploads) | Missing | Code |
| Divider | Button | Can't create | Missing | — |
| "Show formatting" toggle (Aa) | Yes | No | Missing | — |
| Attach menu | File/canvas/list, Text snippet, Workflow, Upload | Upload, snippet; canvas, list and workflow link out | Differs | `slack-plus-menu.png` |
| Record video and audio clip | Buttons | None | Missing | — |
| Emoji picker with custom emoji and skin tones | Yes | Yes | Works | Code; A07 |
| Mention menu button (@) | Yes | Typing only | Differs | — |
| Send options | Send now; Tomorrow 9:00, Monday 9:00, custom | Tomorrow 8:00, Monday 8:00, pick a time | Differs | Menus compared |
| Draft recovery | Slack drafts sync across clients | Avazal drafts are Avazal-only | Differs | Drafts tab copy |
| Paste rich HTML | Keeps formatting | Pasted as plain text | Differs | Code `use-composer-editor.ts:403` |
| Global single-key shortcuts while composer loses focus | — | `c` opens New message, `t` toggles theme | Broken | `avazal-stray-keys-new-message.png` |

### 1.4 Block Kit, attachments, unfurls and app messages

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| header, section (text, fields, accessory button and image), divider, context | Rendered | Rendered | Works | B01, `msg-b01-header.png` |
| Buttons (primary, danger, URL, confirm) | Interactive | Rendered; non-Avazal app actions open Slack | Works | B02, `msg-b02-every.png` |
| static, multi, users and conversations selects, overflow | Rendered | Rendered; multi-select drawn as a full-width select | Differs | B02 |
| datepicker, timepicker, datetimepicker | Shows the time zone | No time zone; checkboxes and radios laid out inline | Differs | B02 |
| image block | Full size, file-size caption | Small image letterboxed in a wide frame | Differs | B03, `msg-b03-image.png` |
| input block | Text area | Text area | Works | B04 |
| markdown block (headings, lists, quote, code, table, link) | Rendered | Rendered, looser spacing | Works | B05, `msg-b05-markdown.png` |
| table block | Compact | Full width, numbers right-aligned | Differs | B06, `msg-b06-table.png` |
| video block (bad thumbnail) | Broken image | "Image unavailable" | Works | B07 |
| card block | Rendered | Rendered | Works | B09 |
| context_actions and feedback buttons | Rendered | Rendered | Works | B10 |
| alert block | Refused by Slack for user posts | — | Not testable | `invalid_blocks` |
| Legacy attachment: colour bar, author icon and link, linked title, mrkdwn text, fields grid, footer, legacy button | All rendered | No colour bar (a dot), no author icon, title not linked, attachment text mrkdwn shown raw, fields inline, legacy button missing | Broken | L01, `msg-l01-legacy.png` |
| Link unfurls (GitHub, YouTube, Wikipedia) | Compact cards | Very large cards with full-width hero image | Differs | U01, `msg-u01-unfurl.png` |
| Image URL in text | No unfurl | No unfurl | Works | U02 |
| Native forward or share of a message | Share card | Share card, "View message" | Works | FW02, `msg-fw02-native.png` |
| Permalink to a message | Unfurled preview | Unfurled preview | Works | FW01 |
| Bot `username` and icon override | Ignored for user tokens | Ignored | Works | BOT01 |
| Slackbot reminder message | "Slackbot" with logo | "App", generic "A" avatar | Broken | REM01, `msg-rem01.png` |
| Canvas updated system message | "Parity Tester made updates to [canvas link]" | "made updates to a canvas tab:" with nothing after | Broken | `avazal-tabs-and-system-rows.png` |
| List shared message | "Shared this list: [Untitled list]" plus a list card | "Shared this List:" pill with no name or card | Broken | Same |
| Polls | No native polls; apps only | — | Not testable | No poll app installed |
| Workflow and app messages with interactivity | Handled by the app | Opens Slack | Differs | By design (parity map §3) |
| Huddle and call messages | Huddle thread rows | Mapped in code (`huddle_thread`) | Not testable | Headless Chromium has no audio devices to start a huddle |

### 1.5 Files

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| PNG, wide and tall | Preview | Preview | Works | F01, F02, `msg-f01-image.png` |
| Animated GIF | Plays | Image shown | Works | F03, `msg-f03-gif.png` |
| 4000×3000 JPEG | Preview | Preview | Works | F04 |
| PDF | Card with PDF icon and type | Chip only; no preview | Differs | F05 |
| Snippet (Python), text file | Collapsible code | Code preview, "Show all N lines" | Works | F06, F07 |
| ZIP, binary, CSV | Cards | Chips with size | Works | F08, F11 |
| Unicode filename | Kept | Kept | Works | F10 |
| MP4 and WebM video | Inline player with duration | Inline player, no duration badge | Works | F12, F15, `msg-f12-mp4.png` |
| M4A and MP3 audio | Player with scrubber, duration and speed | Chip only; no player | Missing | F13, F14, `msg-f13-audio.png` |
| Five-file message | Grid plus cards, "5 attachments · Download all" | Grid plus expanded previews; no "Download all" | Differs | F16, `msg-f16-multi.png` |
| 60 MB file | Card | Chip, 57 MB | Works | F11 |
| Deleted file | "This file was deleted." | Still a downloadable chip, "Preview unavailable, the file still downloads." | Broken | F09, `msg-f09-deleted-file.png` |
| Upload from Avazal | — | Not exercised; this file picker can't be driven over CDP | Not testable | Code: no size or count cap, whole file buffered |
| Files tab | Files and links | Files tab | Works | Tab bar |

### 1.6 Canvases

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Channel canvas tab | Tab | Tab; opened in 388 ms | Works | CV02 |
| Canvas title | Shown as the document title | Only in the tab label | Differs | `avazal-canvas-top.png` |
| H1, H2, H3, bold, italic, strike, code, link | Rendered | Rendered | Works | CV02 |
| Bullet, ordered, nested lists | Rendered | Rendered | Works | CV02 |
| Checklist (checked and unchecked) | Rendered | Rendered, checked struck through | Works | CV02 |
| Quote, code block, divider, table | Rendered | Rendered | Works | CV02 |
| Emoji in canvas | Glyphs | Literal `:tada::shipit:` | Broken | `avazal-canvas-bottom.png` |
| Callout | Tinted box | Box | Works | CV02 |
| Date chip | "Today" | "Today" | Works | CV02 |
| Profile card | Card with avatar and local time | Dropped (empty gap) | Broken | `avazal-canvas-bottom.png` vs `slack-canvas-rich.png` |
| User and channel mentions | Chips | Chips | Works | CV02 |
| Link | Link | Link | Works | CV02 |
| Two-column layout | Supported | Code supports up to 3 columns | Not testable | Slack editor automation didn't insert it |
| Images and files in canvas | Supported | Code renders Slack-hosted images | Not testable | Upload into canvas not automated |
| Per-block comments and reactions | Thread on the block | Not shown, no indicator | Missing | CVC1 |
| Edit in Avazal → Slack | Live | "Saved · couldn't sync" with Retry; the server reason ("Mentions, dates and @here can't be saved…") is never shown | Broken (known: live canvas sync in flight) | `avazal-canvas-couldnt-sync.png`, server log |
| Edit in Slack → Avazal | Live | Not shown after 200 s; Avazal kept its local draft and showed no conflict | Broken (known) | `avazal-canvas-no-remote-update.png` |
| Create canvas (standalone, channel, DM), templates | Yes; 24 insert types | Not possible; links out | Missing | Code: no `canvases.create` |
| Sharing and permissions | Share dialog | None | Missing | Code |
| Canvases in Files view | Files → Canvases | Not listed in Avazal Files | Missing | Code |
| End key in canvas editor | End of line | Cursor stayed mid-line next to a link | Broken | AVZ-EDIT-1 landed mid-line |

### 1.7 Lists and to-dos

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| List tab in channel | Tab | Tab with table, Filter, Sort, Group, New item | Works | `#parity` Bug tracker, `avazal-list-tab.png` |
| Field types (18): Text, Number, Select, Date, People, Files, Tick box, Email, Phone, Channel, Rating, Message, Link, Vote, Canvas, Created time, Last edited time | All | Read: all mapped; edit: text, select, people, date, number, rating, checkbox, link. Email and phone use the text codec; vote, message, reference and canvas are read-only | Differs | LS01 list with every type, `slack-list-field-types.png`; code `mapping/tasks.ts` |
| Relative dates ("3 days ago") | Relative | Absolute ("1 Nov") | Differs | Bug tracker |
| Select colours | Coloured pills | Grey dot pills (design-system rule) | Differs | Bug tracker |
| Wide lists | Horizontal scroll | Columns cut off at the right edge | Broken | `avazal-list-tab.png` (Status and Submitted by off-screen) |
| Views, filters, sort, group | Saved Slack views | Avazal-only views | Differs | Code |
| Item detail, comments | Yes | Pane with comments | Works | Code |
| Subtasks | Yes | None | Missing | Code |
| Create list, templates | Yes | No | Missing | Code |
| List shared as a message | Card | Empty pill | Broken | §1.4 |
| To-dos tab and "Add to-do" on messages | New rail tab; hover action on every message | None | Missing | `slack-todos.png` |
| Saved | Slack "Saved" (replaces Later) | Avazal-only "Later" | Differs | `avazal-later.png` |
| Reminders | `/remind`, "Add a reminder" | "Remind me" stored only in Avazal | Differs | REM01, menu |

### 1.8 Message actions

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Hover bar | React, Reply in thread, Forward, Add to-do, More | 3 quick reactions, add reaction, Reply, Forward, Save, Open in Slack, More | Differs | Live hover |
| More menu | Edit, Mark unread, Add to saved, Add a reminder, Turn off reply notifications, Copy link, Copy message, Organise (Pin, Add to list), Connect to apps, Delete | Mark unread, Remind me, Copy link, Copy text, Pin, Open in Slack, Edit, Delete | Differs | Both menus |
| Reply notifications toggle | Yes | None | Missing | — |
| Add to list | Yes | None | Missing | — |
| Message shortcuts (apps) | Yes | None | Missing | — |
| Pins | Pins tab | Pin from menu; no Pins tab | Missing | PIN01; code `conversation-tabs.ts` |
| Bookmarks | Bookmarks tab and bar, folders | Bookmark bar; add works (BM03 reached Slack); no folder tab | Differs | BM01–BM03 |
| Reactions synced from Slack | Live | Missing on imported history (18 reactions → 0) | Broken | R01, `msg-r01-react.png` |

### 1.9 Navigation, tabs and panes

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Channel tabs and order | Messages, Pins, Bookmarks, Files and links, canvases, lists, + | Messages, Files, canvases, lists, + | Differs | `slack-tabs-and-system-rows.png` |
| Add tab menu | File, canvas or list; Link; Workflow; Folder; template; Edit tabs | Links out | Differs | — |
| Thread pane | Yes | Yes, 102 ms | Works | TR1 |
| Profile pane | Name, title, status, local time, custom fields, DND | Name, title, presence, local time, email; no custom fields, DND or pronouns | Differs | `avazal-profile-jim.png` |
| Channel details | About, Members, Integrations, Settings | About, Members, Settings; Agents and Automations link out | Works | `avazal-channel-details-topic.png` |
| Threads view | Followed threads with root and replies | List; for a broadcast or deleted root it shows the reply as the root | Differs | `avazal-threads-view.png` |
| Activity | All, mentions, threads, reactions, apps, invites | All, DMs, Mentions, Threads; no reactions | Differs | `avazal-activity.png` |
| Drafts & sent | Drafts, Scheduled, Sent across clients | Avazal-only drafts and scheduled; Sent works | Differs | Both |
| Directories (people, channels, user groups) | Sidebar entry | No sidebar entry; not in Ctrl+K | Missing | Ctrl+K "director" found nothing |
| Huddles view | Sidebar entry | Ctrl+K → Huddles, read-only | Differs | `avazal-huddles.png` |
| Search | AI search bar; 865 ms | 322 ms to 2.4 s; input not focused on open | Differs | `avazal-search-unfocused.png` |
| Search for an edited message | New text | Found by new text, but the result shows the old text | Broken | "rapid" search |
| New message dialog | Suggestions before typing | "No people or groups match" before typing | Differs | `avazal-stray-keys-new-message.png` |
| Empty channel intro | Header, "Add people", "Add description", template buttons | Blank above the join row | Missing | `#qa-avz-made-1104` |

### 1.10 Accounts, profiles and preferences

| Feature | Slack | Avazal | Status | How tested |
|---|---|---|---|---|
| Set status from Avazal | Shows in Slack | Shows (`In a meeting`, `:calendar:`) | Works | `users.profile.get` |
| Status set in Slack | Shows | Not shown after refresh and reload | Broken (needs live user events) | "QA auditing 🔍" |
| Pause notifications (DND) | "Notifications paused"; DM banner "has paused their notifications" | Not shown | Missing | `slack-dm-dnd-banner.png` |
| Presence | Live | Active or Away | Works | Profile |
| Custom profile fields (12 in this workspace) | Profile | Not shown | Missing | `team.profile.get` |
| Pronouns | Field | Not shown | Missing | Code |
| Avatars | Photo or initial | Same | Works | — |
| Bots and apps | Separate Apps section; AGENT and APP badges | Mixed into Direct messages | Differs | `slack-sidebar-apps-section.png` |
| Guests, Slack Connect people | Badges | Badges in code | Not testable | No guests; `#parity-connect` invite pending |
| Deactivated user | Greyed | "Deactivated account" badge in code | Not testable | M06 rerun not seen (§4) |
| Notification preferences | Slack's | Avazal-only | Differs | Details → Notifications |
| Sidebar sections from Slack | Custom section | Not reflected after refresh and reload | Broken | "QA Section", 15-minute sync |
| Muted channel | Hidden or greyed | Not shown as muted | Broken | `#social` |
| Create channel | Yes | Yes, slug normalised, Jim added | Works | `#qa-avz-made-1104` |
| Rename, topic | Yes | Yes; topic emoji shown as `:white_check_mark:` in details | Works | `avazal-channel-details-topic.png` |
| Archive | Yes | Yes, read-only banner and Unarchive | Works | `avazal-archived-channel.png` |
| Join, leave | Yes | Menu items | Works | Code; not run, to keep test membership |
| Slack Connect channels | Yes | Code supports | Not testable | Only a pending invite |
| Workflows | Builder, run | Featured list; runs link out | Not testable | No workflows in the workspace |
| Huddles | Start or join | Link out | Not testable | No audio devices |
| Group DMs | Create | Not created | Not testable | A third test user would be Charlie's real account |
| Theme | Light and dark | Light and dark | Works | `avazal-light.png` |
| Narrow window (480 px) | Responsive | Sidebar collapses; scheduled banner truncates | Works | `avazal-narrow-480.png` |
| Keyboard-only and screen reader labels | — | 70 buttons all named, 53 images all with alt, 3 polite live regions, `aria-current` used; the message list has no `role=log` | Differs | DOM audit |
| Offline navigation | Cached history | "Loading messages…" forever; tab names fall back to "Canvas" and "List" | Broken | `avazal-offline-navigate.png` |
| Window stability | — | Window disappeared once (renderer target gone, main process alive) | Broken (unconfirmed cause) | §4 |

## 2. Ranked improvement list

Effort: S (under a day), M (a few days), L (a week or more).

### P0: data loss or wrong content

1. **Inline markdown autoformat deletes the spaces between formatted words.**
   - Repro: in `#qa-audit-1104` type `A02 markdown *bold* _italic_ ~strike~ \`code\` done` and press Enter.
   - Expected: four styled words separated by spaces.
   - Actual: Slack receives "bolditalicstrikecode".
   - Evidence: `msg-a02-markdown.png`; Slack API text `A02 markdown bolditalicstrikecode done`.
   - Area: `apps/web/src/chat/composer/shortcuts.ts`, `use-composer-editor.ts:115-142`.
   - Effort: S.
2. **Composer loses focus on Ctrl+I and Tab, so typed text is dropped or fires app shortcuts, and the half-typed message can be sent.**
   - Repro (Linux desktop): type `x `, press Ctrl+I, type `ital`. Or type `- one`, Shift+Enter, Tab, `nested`.
   - Expected: italic text, or an indented list.
   - Actual: `document.activeElement` becomes `body`. The letters go nowhere or trigger `c` (New message) and `t` (theme toggle). "A01 bold italic…" was sent without "italic", and A03's list text was lost.
   - Evidence: `avazal-ctrl-i-focus-lost.png`, `avazal-stray-keys-new-message.png`.
   - Area: `editor-commands.ts`, `composer-keys.ts`, bare-key `useShortcut` in `components/layout/theme-shortcut.tsx` and the `c` shortcut.
   - Effort: S–M.
3. **Reactions (and the `me_message` subtype) on imported history are lost and never repaired.**
   - Repro: react 18 times to a message in Slack, then connect the workspace.
   - Expected: 18 pills.
   - Actual: `reactions: []` in `/v1/chat/conversations/:id/messages`. It never fills in, because later imports skip stored ids. The `/me` message is stored as `kind: message`.
   - Evidence: `msg-r01-react.png`, `msg-me01.png`, API dumps.
   - Area: whichever loader stores the first copy, then `packages/chat-sync/src/services/imports/chat-message-import.ts:134-139` (the `unseen` filter means stored rows are never refreshed). `from-history.ts` maps both correctly, so the first writer is the suspect.
   - Effort: M.
4. **A deleted file still shows as downloadable.**
   - Repro: upload a CSV in Slack, delete the file, open the channel in Avazal.
   - Expected: "This file was deleted."
   - Actual: chip "f09-data.csv 12 B, the file still downloads".
   - Evidence: `msg-f09-deleted-file.png`.
   - Area: `packages/slack/src/mapping/messages/files.ts` (tombstone only when `mode: tombstone`; history returns `file_access`), `chat/file-kinds.ts:93`.
   - Effort: S.
5. **An edit from Avazal succeeds in Slack but Avazal reports failure and keeps the old text.**
   - Repro: press ↑ in an empty composer, edit the last message, press Enter.
   - Expected: the edited text, no error.
   - Actual: toast "Slack did not confirm this. Check before trying again". The message keeps its old text indefinitely, while Slack has `edited.ts` set.
   - Evidence: `avazal-edit-false-error.png`, `conversations.history`.
   - Area: edit confirmation in `apps/web/src/chat/outbox*.ts` / `use-delivery-confirmation.ts`, `chat-writes.ts` edit path.
   - Effort: M.

### P1: broken

6. **Canvas edits made in Avazal never reach Slack when the canvas has mentions, dates or a profile card. The UI only says "couldn't sync".** The server logs "Mentions, dates and @here can't be saved to Slack from Avazal yet." Slack-side edits don't arrive while an Avazal draft exists, and no conflict is shown. Evidence: `avazal-canvas-couldnt-sync.png`, `avazal-canvas-no-remote-update.png`. Area: `canvas-profile.ts:326-378`, `document-sync-status.tsx`. Known in flight (live canvas sync), so this just records today's behaviour. Effort: M (surface the reason now), L (fix).
7. **First DM send shows "Something went wrong" and the message appears about 10 s later.** Repro: open Jim Bob's DM and send a message. Evidence: `avazal-dm-false-error.png`. Area: DM conversation resolution and outbox (the sidebar row for Jim used a different DM id, `D0CBU4G7TMF`, than `conversations.open`, which returned `D0CBB0T1S07`). Effort: M.
8. **Opening a channel while offline hangs on "Loading messages…" with no offline banner, and tab names degrade to "Canvas" and "List".** Evidence: `avazal-offline-navigate.png`. Area: query cache persistence, `lib/reconnect-watch.ts`, `chat-tab-titles.ts`. Effort: M.
9. **Deleted thread parent loses its reply link.** Expected: "This message was deleted. 1 reply". Actual: a pill with no thread link. The Threads view then shows the reply as if it were the root. Evidence: Slack vs `avazal-threads-view.png`. Area: `deleted-message.tsx`, threads screen root preview. Effort: S.
10. **Legacy attachments are rendered incompletely.** No colour bar, no author icon or link, title not linked, raw `*text*`, fields inline, legacy buttons missing. Evidence: `msg-l01-legacy.png`. Area: `attachments.ts:56-79`, `legacy-card.tsx`. Effort: S–M.
11. **Slackbot messages are attributed to "App".** Evidence: `msg-rem01.png`. Area: `messageAuthor` for `USLACKBOT` and `USLACK`. Effort: S.
12. **Canvas and list system rows are truncated.** "made updates to a canvas tab:" and "Shared this List:" carry no target, and the list card is missing. Evidence: `avazal-tabs-and-system-rows.png`. Area: `system-text.ts` (`tabbed_canvas_updated`, `canvas_sharing_message`). Effort: S.
13. **Profile state from Slack never arrives.** Status, DND and title changes made in Slack don't show after refresh and reload. Area: user and profile refresh (needs `user_change` / `dnd_updated` events or a reconcile). Effort: M. Partly an artefact of no Events API locally; verify on staging.
14. **Sidebar sections and mute from Slack aren't reflected.** Area: `apps/desktop/src/main/slack/views/slack-channel-sections.ts` (15-minute cadence), `use-conversation-muted.ts` (no producer of `muted`). Effort: M.
15. **Canvas emoji show as `:codes:` and profile cards vanish.** Evidence: `avazal-canvas-bottom.png`. Area: `editor-markdown.ts`, canvas nodes. Effort: S–M.
16. **Wide Slack lists are clipped with no horizontal scroll.** Evidence: `avazal-list-tab.png`. Area: `components/tasks/task-table.tsx`. Effort: S.
17. **Ctrl+Shift+C does not apply inline code on Linux.** Area: `editor-commands.ts`; the shortcut may collide with Electron's devtools inspector. Effort: S.
18. **Search opens without focusing its input, and edited messages show stale text in results.** Evidence: `avazal-search-unfocused.png`. Area: `components/chat/search/*`, search index update on edit. Effort: S.
19. **The desktop window disappeared once during the session.** The renderer target was gone while the main process stayed alive. This happened after an add-bookmark and delete-message sequence. Cause not confirmed, not reproduced. Collect crash logs (`Crashpad`) and add a `render-process-gone` handler that reopens the window. Area: `apps/desktop/src/main/window/window.ts`. Effort: M.

### P2: parity gaps

20. **No formatting toolbar.** Slack has 12 controls, including headings, underline and divider, plus a "Show formatting" toggle. Evidence: `slack-composer-toolbar.png`. Area: `channel-composer.tsx`, `thread-composer.tsx`. Effort: M.
21. **Composer markdown only autoformats at the start.** Mid-message `- `, `1. `, `> ` and ` ``` ` stay literal. Evidence: `msg-a03-list.png`, `msg-a05-code.png`. Area: `shortcuts.ts`. Effort: S.
22. **Typed `:emoji::skin-tone-N:` codes are sent as text.** Evidence: `msg-a07-mention.png`. Area: rich-text serialiser `to-rich-text-block.ts`. Effort: S.
23. **To-dos.** Slack's new To-dos rail tab and the "Add to-do" hover action are missing. Saved and Later aren't synced. Evidence: `slack-todos.png`, `avazal-later.png`. Area: new; desktop session (`saved.*`) or the parity plan §13. Effort: L.
24. **Scheduled messages don't round-trip.** Avazal's are invisible in Slack, and Slack's are invisible in Avazal. Evidence: `slack-scheduled-missing-avazal.png`. Area: `slack-writes.ts:303-360`; consider the desktop session for Slack's own list. Effort: M.
25. **Pins tab missing** (mapped, never rendered), along with the Bookmarks and Folder tabs. Area: `conversation-tabs.ts:68-94`, `chat-view.ts`. Effort: S–M.
26. **Audio files have no player.** Evidence: `msg-f13-audio.png`. Effort: S–M.
27. **PDFs have no preview card or type.** Evidence: F05. Effort: S.
28. **Canvas comments, creation, templates, sharing and Files-view listing are all missing.** Effort: L.
29. **Lists: no create, templates, subtasks, relative dates or Slack views.** Effort: L.
30. **Activity has no Reactions tab, and the Threads view mislabels roots.** Effort: M.
31. **No Directories entry.** People, channels and user groups exist in code but can't be reached from the sidebar or Ctrl+K. Effort: S.
32. **Profile is missing custom fields (12 configured here), pronouns and DND, and DMs lack the "paused notifications" banner.** Evidence: `slack-dm-dnd-banner.png`. Area: `mapping/member.ts:47-73` (no `users.profile.get`). Effort: M.
33. **Slash commands are blocked.** At least run `/me`, `/shrug`, `/remind`, `/topic` and `/archive` through `chat.command`, or the closest API. Effort: M.
34. **No Apps section or AGENT/APP badges in the sidebar.** Evidence: `slack-sidebar-apps-section.png`. Effort: S.
35. **More menu is missing reply-notification toggle, Add to list, Copy message (rich) and app message shortcuts.** Effort: M.
36. **No "Download all" for multi-file messages, and the per-file previews make them very tall.** Evidence: `msg-f16-multi.png`. Effort: S.
37. **Forward from Avazal posts a permalink, not a native share.** Effort: M (blocked by API).
38. **Unknown user-group label is replaced by "@group".** Evidence: M13. Effort: S.

### P3: polish

39. **Times in date elements use 24-hour format** while message times use 12-hour (`msg-m10-due.png`). Effort: S.
40. **Unfurl cards are much larger than Slack's** (`msg-u01-unfurl.png`). Effort: S.
41. **Link chips hide query strings and show "example.com/a" instead of the URL.** Effort: S.
42. **Image block renders small and letterboxed** (`msg-b03-image.png`). Effort: S.
43. **Block Kit layout differences:** checkboxes and radios inline, no time zone under datetimepicker, multi-select drawn as a full-width select (`msg-b02-every.png`). Effort: S.
44. **Channel topic emoji show as shortcodes in details.** Effort: S.
45. **Empty-channel intro is missing.** Effort: S.
46. **Rail shortcut hints show ⌘ on Linux** while Send shows "Ctrl ↵". Effort: S.
47. **Schedule presets are 8:00, Slack's are 9:00.** Effort: S.
48. **New-message dialog shows "No people or groups match" before any typing.** Effort: S.
49. **Video has no duration badge.** Effort: S.
50. **"Leave channel" uses red text** (DESIGN.md: no coloured text). Effort: S.
51. **Message list has no `role="log"`, so new messages aren't announced to screen readers.** Effort: S.

## 3. Speed and UX

All Avazal numbers come from the Linux desktop app against the local stack on the same cloud VM. All Slack numbers come from headless `app.slack.com` on the same VM. The same Playwright method was used on both sides, so Playwright polling (about 50–100 ms) is included in both.

| Measure | Slack web | Avazal desktop | Notes |
|---|---|---|---|
| Cold load to first message | 3.5 s (`#parity`) | 6.1 s (reload to first message in `#qa-audit-1104`) | Avazal includes Electron renderer reload and the local API |
| Channel switch, first visit | 0.73 s | 0.33–0.36 s | Avazal is faster |
| Channel switch, warm | — | 0.17–0.21 s | 7 switches |
| Send, optimistic paint | 135–183 ms | 233–352 ms | Avazal is about 1.8× slower to paint its own message |
| Send, visible in Slack API | — | 94–444 ms after Enter | |
| Thread open | — | 102 ms | |
| Search | 865 ms | 322 ms to 2.4 s | Unicode and multi-word queries were slowest |
| Canvas open | — | 388 ms | |
| List tab open | — | under 3 s | Includes a fixed 3 s wait, so this is an upper bound |
| Slack message → Avazal (no Events API) | — | 86 s | Desktop refresh path only; production webhooks should be seconds |
| New message with concurrent edit and two reactions → Avazal | — | Arrived with the edit and 🔥 2 within one refresh cycle (under 5 min) | CC01 |
| Reconnect to delivered | — | 1.4 s | |
| Workspace connect to channels usable | — | Not timed precisely. On the first run all 18 conversations were listed, with "Loading recent messages 17/18" still showing, when first checked a few minutes after connect. The timed rerun was blocked (§4) | |

UX notes:

- **Status toasts can't be trusted yet.** Two false errors (edit, DM) for writes that succeeded. A user who retries will double-post or double-edit.
- **Grouping hides timestamps.** Messages sent 4 minutes apart sit under one header, with no hover time on the continuation rows in screenshots. Slack shows the time on hover; worth confirming Avazal does too.
- **Composer muscle memory.** Slack users expect the toolbar, Ctrl+U underline, Tab-to-indent and mid-message markdown. Today those either do nothing or lose text (P0 #2).
- **Strong points.**
  - Channel switching is faster than Slack's.
  - The canvas reader is close to Slack, and so is Block Kit coverage.
  - The offline outbox is clear ("Waiting for connection · Delete").
  - The thread pane is instant.
  - Create, rename, topic and archive all round-trip.
  - The narrow layout holds at 480 px.
- **Imported history looks sparse.** Reactions are missing from everything imported (P0 #3), which makes busy channels look dead compared with Slack.

## 4. Session events and fresh-import recheck

- **The Avazal window was lost at about 17:25 UTC.**
  - What happened: an add-bookmark step succeeded (BM03 reached Slack), then a delete-message flow started. After that, the renderer target disappeared from CDP (`/json/list` empty) while the Electron main process kept running.
  - Effect: the background poll measuring rapid edits failed with "Target page, context or browser has been closed".
  - Not reproduced, so the cause is unknown. It is listed as P1 #19 for crash-log collection.
- **The fresh-import recheck was blocked by Slack OAuth.**
  - The plan was to restart the harness on a clean database. That would re-verify P0 #3 (reactions and `/me` lost on import) from a cold import and measure connect-to-usable time.
  - Three attempts at 17:33, 17:41 and 17:51 UTC failed, including the repo's own `bun run test:real-slack`. Each time, Slack's consent page accepted the "Allow" POST (200) and rendered the same consent page again, with no redirect to `localhost:3015`.
  - No CAPTCHA appeared, and `bun run test:slack-session` still reports the session valid. The first connect at 16:28 UTC worked. This looks like Slack throttling repeat installs of the Avazal Dev app from one session; I didn't try to work around it.
  - Consequences:
    - P0 #3 rests on the first run only. Slack history showed `reactions: 15` (Slack's count of distinct emoji) and `subtype: me_message` while Avazal stored `reactions: []` and `kind: message` 12 minutes after import.
    - The M06 (deactivated user, archived and private channel, bot mentions) and X01 (41k characters) rows are Not testable.
- **Rapid edits and a delete made in Slack after import (M01 edited 6 times, M18 deleted) had not been observed in Avazal when the window was lost.**
  - The local stack only has the desktop refresh and the 5-minute reconcile, so this measures the fallback path, not production webhooks.
  - Avazal search for "rapid" did match M01, but the result still showed the pre-edit text. So the edit reached at least one store without updating the visible message.
  - CC01, a new message that Jim edited and that both users reacted to within one second, arrived complete: "(edited)" plus 🔥 2.

## 5. Top 20 to fix first

1. Inline markdown autoformat deletes spaces (P0, S).
2. Composer focus loss on Ctrl+I and Tab, and stray global shortcuts (P0, S–M).
3. Reactions and subtypes lost on imported history; stored rows never refreshed (P0, M).
4. Deleted files still downloadable (P0, S).
5. False "Slack did not confirm" on edit, with the old text kept (P0, M).
6. False "Something went wrong" on the first DM send, with the row delayed (P1, M).
7. Canvas sync: show the reason, and stop silent divergence both ways (P1, in flight).
8. Offline channel open hangs, with no offline banner (P1, M).
9. Deleted thread parent loses its replies; Threads view mislabels roots (P1, S).
10. Slackbot attributed to "App" (P1, S).
11. Canvas and list system rows truncated, list card missing (P1, S).
12. Legacy attachments incomplete (P1, S–M).
13. Profile, status and DND from Slack not reflected (P1, M).
14. Sidebar sections and mute not reflected (P1, M).
15. Canvas emoji and profile cards (P1, S–M).
16. Wide lists clipped (P1, S).
17. Search input focus and stale edited text (P1, S).
18. Formatting toolbar, mid-message markdown and emoji-code conversion (P2, M).
19. Pins tab and audio player (P2, S–M).
20. Scheduled messages round-trip and Slack To-dos and Saved (P2, M–L).

## 6. What couldn't be tested, and why

- **Live Events API latency and live sync of edits, deletes, reactions, profiles, sections and mute.** The cloud stack has no public URL and no Socket Mode token. Measured only through the desktop refresh and reconcile path. Recheck on staging with webhooks.
- **Huddles, huddle messages and video or audio clips.** Headless Chromium has no audio devices.
- **Group DM creation.** The only third human in the workspace is Charlie's real account.
- **Slack Connect, external people and guests.** Only a pending invite exists (`#parity-connect`). There are no guest accounts.
- **User groups.** `usergroups.create` returns `permission_denied` on this trial plan.
- **Polls and workflows.** No poll app and no workflows exist in the workspace.
- **Alert block.** Slack refuses it in user-posted messages.
- **Canvas two-column layout and image or file insertion.** Slack editor automation didn't land them. Code paths exist.
- **File upload from Avazal.** The native file picker isn't drivable over CDP in this harness. Code shows no size cap and full in-memory buffering.
- **macOS shortcuts (⌘).** Linux only. The Devbox wasn't used, to keep visible Electron off shared desktops.
- **Jim Bob's Slack client (typing both ways).** `SLACK_JIMBOB_STATE` isn't captured.

## Local follow-ups

- Rerun `bun run test:real-slack` once Slack stops re-rendering the consent page. If it still fails, check the Avazal Dev app's install settings at api.slack.com, then rerun the audit harness to confirm P0 #3 on a cold import.
- Verify the live-event rows (edits, deletes, reactions, profile, sections, mute) on staging, where Slack's Events API reaches the server.
- Capture `SLACK_JIMBOB_STATE` (`bun apps/desktop/e2e/real-slack/capture.ts jimbob`) so typing and Jim-side client checks run too.

## Clean-up

Done in this session:

- Parity Tester's status cleared and the DND snooze ended.
- `#social` unmuted and the "QA Section" sidebar section deleted.
- DM01 deleted.
- `#qa-avz-renamed-1104` archived.
- `#qa-audit-1104` archived after the audit, so the two pending scheduled messages (SCH01 from Slack, SCH02 from Avazal) can't post. It stays readable as evidence.

Left in place:

- The REM02 reminder (`reminders.delete` returned `not_found` for this token).
- The A05 to-do.
- The "Untitled list" Slack list.
- The CV02 canvas inside the archived channel.

Delete these once the PR is reviewed.
