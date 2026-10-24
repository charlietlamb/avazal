# Slack surface map

Every Slack feature we show in Avazal, where its data comes from in the Slack Web API, which Avazal route serves it and which event keeps it live. Built from a walk through the Slack web client on 2026-10-23 and the 17 boards in Paper (Charlie 2, Page 1). Slack stays the source of truth: we cache messages in Postgres for speed and search, and every write goes to Slack first.

Legend: **Full** means the public API covers read and write. **Ours** means Slack has no API, so Avazal keeps its own version that does not sync back. **Out** means we show it and link to Slack.

## Terms risk (read first)

Slack's API Terms (effective 2025-10-10) say apps may not "access our APIs in order to replicate or compete with the Services", may not "bulk export Slack message and file data" or train LLMs on it, and must limit retention of other organisations' data to the minimum necessary, deleting cached data promptly. For the Data Access and Real-Time Search APIs they rule out "persistent copies, archives, indexes or long-term data stores". A full Slack client with a Postgres message cache and a local search index runs into all of these. Confirm with Slack's partner team that the product is acceptable, and design the cache as short-lived before building. <https://slack.com/terms-of-service/api>

## Ground rules

- **Token.** One user token (`xoxp`) per member, from an OAuth install that asks for user scopes. Messages post as the person, not as a bot. A bot token is optional and only used if the agent needs its own identity.
- **Live data comes from the Events API, not polling.** The app subscribes to events on behalf of users and receives them at `POST /webhooks/slack/events`. `conversations.history` and `conversations.replies` are only for backfill and gap repair.
- **Marketplace approval is on the critical path.** Since 2025-05-29, apps distributed outside the Marketplace get 1 request per minute and 15 messages per call on `conversations.history` and `conversations.replies` (existing installs since 2026-03-03). Marketplace and internal apps keep Tier 3. Until approval, backfill is limited to recent history per channel.
- **Shape mirrors mail.** `packages/slack` (Web API client and schemas), `packages/slack-fake` (test double), `packages/slack-sync` (event ingest, backfill, cursors), routes under `apps/server/src/routes/slack`, live updates on `/v1/slack/events` like `/v1/mail/events`.

## Scopes

User scopes: `channels:history`, `groups:history`, `im:history`, `mpim:history`, `channels:read`, `groups:read`, `im:read`, `mpim:read`, `channels:write` (join, leave, mark read, create), `groups:write`, `im:write`, `mpim:write`, `chat:write`, `reactions:read`, `reactions:write`, `pins:read`, `pins:write`, `bookmarks:read`, `bookmarks:write`, `files:read`, `files:write`, `search:read`, `users:read`, `users:read.email`, `users.profile:read`, `users.profile:write` (status), `usergroups:read`, `emoji:read`, `team:read`, `dnd:read`, `dnd:write`.

Events (on behalf of users): `message.channels`, `message.groups`, `message.im`, `message.mpim` (covers new, edited `message_changed`, deleted `message_deleted` and thread broadcasts), `reaction_added`, `reaction_removed`, `pin_added`, `pin_removed`, `channel_created`, `channel_rename`, `channel_archive`, `channel_unarchive`, `channel_left`, `member_joined_channel`, `member_left_channel`, `group_*` equivalents, `im_created`, `file_shared`, `file_deleted`, `user_change`, `team_join`, `emoji_changed`, `dnd_updated_user`, `tokens_revoked`, `app_uninstalled`.

## Routes

| Route | Slack calls | Serves |
|---|---|---|
| `GET /v1/slack/workspaces` | `team.info`, `auth.test` | Connection state, workspace name and icon (sidebar title, boards 15–17) |
| `POST /v1/slack/workspaces/:workspaceId/reimport` | `conversations.list`, `conversations.history` | Re-run backfill (same as mail re-import) |
| `DELETE /v1/slack/workspaces/:workspaceId` | `auth.revoke` | Disconnect |
| `GET /v1/slack/sidebar` | store | Channels, DMs, group DMs, unread counts and mentions per conversation |
| `GET /v1/slack/conversations` | `conversations.list` (`types`, `exclude_archived`) | Browse channels (board 12) |
| `POST /v1/slack/conversations` | `conversations.create` | Create channel |
| `GET /v1/slack/conversations/:conversationId` | `conversations.info`, `conversations.members` | Header and details panel: topic, purpose, creator, members, shared-with orgs (boards 10, 14) |
| `PATCH /v1/slack/conversations/:conversationId` | `conversations.rename`, `conversations.setTopic`, `conversations.setPurpose` | Edit details |
| `POST /v1/slack/conversations/:conversationId/join` / `leave` / `archive` | `conversations.join`, `conversations.leave`, `conversations.archive` | Join, Leave |
| `POST /v1/slack/conversations/:conversationId/members` / `DELETE …/members/:userId` | `conversations.invite`, `conversations.kick` | Add and remove people |
| `POST /v1/slack/conversations/:conversationId/read` | `conversations.mark` | Mark read, and Mark unread (an earlier `ts`) |
| `GET /v1/slack/conversations/:conversationId/messages` | store, `conversations.history` on a gap | Channel, DM and group DM streams (boards 1, 3, 4) |
| `GET /v1/slack/conversations/:conversationId/messages/:ts/replies` | store, `conversations.replies` on a gap | Thread pane (board 2) |
| `POST /v1/slack/conversations/:conversationId/messages` | `chat.postMessage` (`thread_ts`, `reply_broadcast`, rich-text `blocks`), `chat.scheduleMessage` when `sendAt` is set | Send, reply in thread, "also send to channel", schedule |
| `PATCH /v1/slack/conversations/:conversationId/messages/:ts` | `chat.update` | Edit own message |
| `DELETE /v1/slack/conversations/:conversationId/messages/:ts` | `chat.delete` | Delete own message |
| `PUT` / `DELETE /v1/slack/conversations/:conversationId/messages/:ts/reactions/:emoji` | `reactions.add`, `reactions.remove` | Reactions |
| `PUT` / `DELETE /v1/slack/conversations/:conversationId/messages/:ts/pin` and `GET …/:conversationId/pins` | `pins.add`, `pins.remove`, `pins.list` | Pin, pinned list |
| `GET /v1/slack/conversations/:conversationId/messages/:ts/link` | `chat.getPermalink` | Copy link, Forward (post the permalink) |
| `POST /v1/slack/conversations/:conversationId/messages/:ts/draft` | ours (AI) | Agent draft in thread (board 8), reuses the mail draft keep/discard flow |
| `GET` / `POST` / `PATCH` / `DELETE /v1/slack/conversations/:conversationId/bookmarks` | `bookmarks.list`, `bookmarks.add`, `bookmarks.edit`, `bookmarks.remove` | Channel tabs that are links |
| `GET /v1/slack/conversations/:conversationId/files` | `files.list` (`channel`) | Files in details panel |
| `POST /v1/slack/dms` | `conversations.open` (`users`) | New message to people, group DMs (board 13) |
| `GET /v1/slack/activity` | store (derived) | Activity home tab (board 5) |
| `GET /v1/slack/threads` | store (derived) | Threads view (board 6) |
| `GET /v1/slack/search` | `search.messages`, `search.files` (user token) with local fallback | Search (board 9) |
| `GET /v1/slack/users` / `GET /v1/slack/users/:userId` | `users.list`, `users.info`, `users.profile.get`, `users.getPresence` | Mentions picker, profile panel (boards 7, 11) |
| `GET /v1/slack/usergroups` | `usergroups.list` | `@team` mentions |
| `GET /v1/slack/emoji` | `emoji.list` | Custom emoji |
| `POST /v1/slack/files` | `files.getUploadURLExternal`, upload, `files.completeUploadExternal` | Attach file, snippet, clip, audio |
| `GET /v1/slack/files/:fileId` | `files.info`, `url_private` with the token | Image and file previews (Slack file URLs need auth, so we proxy) |
| `GET /v1/slack/scheduled` / `DELETE /v1/slack/scheduled/:messageId` | `chat.scheduledMessages.list`, `chat.deleteScheduledMessage` | Scheduled messages |
| `PUT /v1/slack/me/status` / `PUT /v1/slack/me/dnd` | `users.profile.set`, `dnd.setSnooze`, `dnd.endSnooze` | Status and pause notifications from the rail avatar |
| `GET /v1/slack/events` | store | Live stream to the web app |
| `POST /webhooks/slack/events` | Events API | Ingest; verifies the signing secret |

## Feature coverage

### Sidebar and navigation

| Feature | Coverage | Source |
|---|---|---|
| Workspace name and switcher | Full | `team.info`, one install per workspace |
| Channels, private channels, DMs, group DMs | Full | `conversations.list` + `users.conversations`; events keep it live |
| Unread and mention counts | Full, derived | Our read cursor per conversation, set by `conversations.mark` and seeded from `conversations.info` `last_read` |
| Bold unread channels, unread dot on the rail | Full, derived | Same |
| Custom sections, starred channels, sidebar order | Ours | No public API for sidebar sections or stars |
| Find a conversation | Full | Local index of conversations and users |
| Huddles list | Out, partial | No huddle API; huddle messages carry a `room` object (participants, start, end) we can list |
| Drafts & sent | Ours | Slack drafts have no API; we keep our own drafts, and "sent" comes from the store |
| Activity (mentions, thread replies, reactions to you) | Full, derived | Built from message and `reaction_added` events; no Slack activity API |
| Threads view | Full, derived | Threads you started, replied in or were mentioned in |
| Later / saved items | Ours | No Later API; `stars.*` is deprecated |
| Files view | Full | `files.list` |
| Apps, agents, workflows | Out | No API to run other apps' workflows or slash commands |

### Channel header

| Feature | Coverage | Source |
|---|---|---|
| Name, topic, member count | Full | `conversations.info`, `conversations.members` |
| Star channel | Ours | No API |
| Tabs: Messages | Full | History |
| Tabs: links and folders | Full | `bookmarks.*` |
| Tabs: canvas | Out, partial | `canvases.create` and `canvases.edit` exist; reading a canvas is limited, so we open it in Slack |
| Tabs: list | Out, partial | `slackLists.items.*` reads rows; full editing stays in Slack |
| Huddle | Out | See the Huddles section |
| Notification settings per channel | Ours | No public API for per-channel notification prefs |
| Search in channel | Full | `search.messages` with `in:#channel` |
| Summarise channel | Ours | Our AI on cached messages |
| Copy link, Leave, Edit settings | Full | `chat.getPermalink`, `conversations.leave`, rename and topic methods |
| Move channel, add template, add workflow | Out | No API |
| Split view | Ours | Our tabs and side pane |

### Channel details (About, Members, Agents & apps, Automations, Tabs, Settings)

| Feature | Coverage | Source |
|---|---|---|
| About: name, topic, description, created by, managed by | Full | `conversations.info` |
| Members, add, remove | Full | `conversations.members`, `conversations.invite`, `conversations.kick` |
| Agents & apps, Automations | Out | No API |
| Tabs (bookmarks) | Full | `bookmarks.*` |
| Settings: posting permissions, archive | Partial | `conversations.archive`; posting permissions have no public API |

### Messages

| Feature | Coverage | Source |
|---|---|---|
| Text with rich formatting, mentions, links, emoji | Full | `blocks` (rich_text) in history; mentions resolved through `users.info` and `usergroups.list` |
| Edited, deleted | Full | `message_changed`, `message_deleted` events |
| Threads, reply count, reply avatars, "also send to channel" | Full | `reply_count`, `reply_users`, `latest_reply`, `reply_broadcast` |
| Reactions, including custom emoji | Full | `reactions` on the message, `emoji.list` |
| Files and images | Full | `files` on the message, previews proxied through `/v1/slack/files/:fileId` |
| Link unfurls | Full, read | `attachments` and unfurl blocks on the message |
| Code blocks, quotes, lists | Full | rich_text blocks |
| App messages with buttons (Block Kit) | Partial | We render the blocks; clicking a button sends an interaction to that app, which we can't do as the user, so it links out |
| System messages (joined, renamed, huddle) | Full | Message `subtype` |
| Shared channel (Slack Connect) and people from other orgs | Full | `is_ext_shared`, `user_team` on messages, `users.info` |
| Typing indicators | Not available | Only on the old RTM API |
| Read receipts | Not available | Slack has none |

### Hover actions and the message menu

| Action | Coverage | Source |
|---|---|---|
| Quick reactions, React | Full | `reactions.add` |
| Reply in thread | Full | `chat.postMessage` with `thread_ts` |
| Forward | Full | Post the permalink to the target conversation |
| Save for later | Ours | No API |
| Mark unread | Full | `conversations.mark` with the previous `ts` |
| Remind me | Ours | `reminders.*` is deprecated since Later replaced it; we remind inside Avazal |
| Copy link | Full | `chat.getPermalink` |
| Pin | Full | `pins.add` |
| Edit, delete (own messages) | Full | `chat.update`, `chat.delete` |
| Turn off notifications for replies | Ours | No API |

### Composer

| Feature | Coverage | Source |
|---|---|---|
| Bold, italic, strikethrough, link, lists, quote, code, code block | Full | Sent as rich_text `blocks` |
| Underline | To check | Slack's toolbar has it; confirm the rich_text style field accepts it before we add the button |
| @mentions of people, groups, @here, @channel | Full | `users.list`, `usergroups.list` |
| Emoji picker | Full | Standard set plus `emoji.list` |
| Attach file, upload, text snippet | Full | `files.getUploadURLExternal` and `files.completeUploadExternal` (snippets go up as files) |
| Video and audio clips | Full | Recorded in our app, uploaded as files |
| GIFs | Out | Giphy is an app with its own slash command |
| Slash commands, workflows from the + menu | Out | No API to run another app's command as the user |
| Schedule send | Full | `chat.scheduleMessage` |
| New message To: (channel, people, email) | Partial | Channels and people through `conversations.open`; inviting by email needs admin scopes, so it links out |

### Search

| Feature | Coverage | Source |
|---|---|---|
| Messages, files | Full | `search.messages`, `search.files` (user token) |
| People, channels | Full | Local index |
| Filters (in, from, date) | Full | Search modifiers in the query |

### Profile and presence

| Feature | Coverage | Source |
|---|---|---|
| Name, title, photo, local time, email | Full | `users.info`, `users.profile.get` |
| Active / away | Full | `users.getPresence` (no presence events through the Events API, so refresh on open) |
| Status and pause notifications for yourself | Full | `users.profile.set`, `dnd.*` |
| Link to the person's email threads | Ours | Match on `users:read.email` to our contacts |

### Connection states

| State | Source |
|---|---|
| Not connected (board 15) | No install row |
| First sync (board 16) | `slack-sync` backfill progress per conversation, sent over `/v1/slack/events` |
| Disconnected (board 17) | `tokens_revoked` or `app_uninstalled` event, or `invalid_auth` on any call |

## Huddles

Slack has no API to start, join or listen to a huddle, and huddle notes and transcripts are canvases we can't reliably read. What we can do:

- Show a live "Huddle in #design · 3 people" row from the huddle message's `room` object (participants, start, end), and update it from `message_changed` events.
- Join opens Slack at the huddle (desktop deep link, web fallback). Ending a huddle leaves a "14 min · 3 joined" summary in the channel.
- Huddles you were in can appear in Activity.
- The `calls.*` API is for third-party call providers (like Zoom) to post call cards. It doesn't control huddles.

## Not yet considered

- **Notifications.** Slack keeps notifying on phone and desktop while Avazal is open, so people get everything twice. We need our own notifications and a clear answer for Slack's (pause Slack's with DND while Avazal is open, or send none of ours).
- **Presence.** Using Avazal does not mark you active in Slack. `users.setPresence` only takes `auto` or `away`, so teammates see you as away unless the Slack app is also open.
- **Phones.** Avazal has no mobile app, so people still use Slack on their phone. Read state has to sync both ways (`conversations.mark` on our side, `last_read` updates from theirs) or unread counts drift.
- **Drafts.** Slack drafts sync across devices; ours won't. A message half-typed in Slack won't show up in Avazal.
- **Other apps in messages.** Jira, GitHub, approvals, polls and forms post interactive messages. We can show them but can't click their buttons or open their forms as the user.
- **Slash commands and shortcuts.** `/remind`, `/poll`, `/giphy` and message shortcuts belong to Slack or to other apps; there's no API to run them.
- **Canvases and lists in DMs and channel tabs.** Read-only previews at best; editing opens Slack.
- **Following threads.** Follow and unfollow have no public API; we can only track threads you posted in or were mentioned in.
- **Mute and keyword alerts.** Muted channels and "notify me about these words" are Slack preferences with no API. Ours would be separate.
- **Scheduled messages from Slack.** `chat.scheduledMessages.list` only returns messages our app scheduled, not ones scheduled in Slack.
- **Guests and Slack Connect.** Single-channel guests, external DMs and pending Connect invites need admin flows we can't do.
- **Enterprise Grid.** One org has many workspaces with org-wide channels. That needs org-level installs and a workspace switcher that handles it.
- **Retention and deletion.** Customers set message retention; legal holds and deletions must remove our cached copy too, and Marketplace review will check how we store messages.
- **Search limits.** `search.messages` is Tier 2 (about 20 calls a minute per workspace), so typing-ahead search must hit our local index first.

## Gaps to decide

1. **Later, stars, sidebar sections and notification prefs** have no API. We can keep Avazal-only versions, or leave them out so we never disagree with Slack.
2. **Huddles, canvases, lists, workflows and other apps' buttons** link out to Slack.
3. **Backfill depth before Marketplace approval.** At 15 messages per minute per channel, we should backfill only the last few days of the busiest channels and fill the rest as events arrive.
4. **Agent identity.** Agent drafts post as the person after they approve. Posting as a separate agent needs a bot token and a visible "sent by Avazal" label.

## Sources

- Rate limits for non-Marketplace apps: <https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps/>, <https://docs.slack.dev/changelog/2025/06/03/rate-limits-clarity/>, <https://docs.slack.dev/reference/methods/conversations.history/>
- No Later API, stars deprecated: <https://docs.slack.dev/changelog/2023-07-its-later-already-for-stars-and-reminders/>
- Events API: <https://docs.slack.dev/apis/events-api/>
