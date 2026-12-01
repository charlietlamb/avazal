# Slack parity map

What it takes for Avazal's Slack to match the Slack desktop client, screen by screen, and where the public API stops. This replaces `slack-surface.md` as the feature map; routes and the sync engine stay in `slack-surface.md` and `slack-v1.md`. Every method, event, scope and tier below was checked against the docs.slack.dev reference pages (served as `<url>.md`) and the changelog on 2026-10-24. Anything the docs don't settle is marked **To verify in sandbox** and goes into `slack-validation.md` scenarios.

## Legend

- **Full**: the public API reads and writes it, as the user, with a user token (`xoxp`).
- **Partial**: some of it works (read only, or only for items we created, or derived by us). The row says which part.
- **Ours**: Slack has no API. Avazal keeps its own version, which never syncs back. Carries the quiet "Only in Avazal" note.
- **Out**: we show that it exists and link to Slack ("Open in Slack ↗").
- **None**: no API and nothing worth showing. We leave it out.
- **Tier**: Web API rate tier per method, per workspace, per app. T1 1+/min, T2 20+/min, T3 50+/min, T4 100+/min, Sp special (see the method page). `conversations.history` and `conversations.replies` are T3 for Marketplace and internal apps, and **1 request/min with at most 15 messages** for commercially distributed apps outside the Marketplace.
- Scopes are user scopes unless marked (bot).

## What changed from `slack-surface.md`

1. **The Marketplace is not a realistic path.** The Marketplace guidelines list apps that "replicate Slack client functionality, or are third-party Slack clients" and apps that "embed Slack into another site" as unsuitable. The API Terms say commercial distribution needs either the Marketplace or "a partner agreement with Slack or Salesforce". So the only legal way to sell Avazal's Slack is a partner agreement, and without it we stay on the 1/min, 15-message history limits. This is now the first risk, ahead of storage.
2. **Canvases can be read.** `canvases.getContent` returns a whole canvas as markdown or HTML (T3, `canvases:read`, user token). Canvas tabs move from Out to Partial: read, plus section edits through `canvases.sections.lookup` and `canvases.edit`.
3. **Lists have a full API** since 2025-09-02: `slackLists.items.list` (with `include_list` for the column schema), `items.info/create/update/delete`, `download.*`. Paid plans only. List tabs move from Out to Partial.
4. **`search.messages` is now marked legacy.** Slack points to the Real-time Search API (`assistant.search.context`), which is GA since 2026-02-17 but "available for directory-published apps and internal apps only", is limited to about 10 requests per minute per user, and may not be stored or indexed. `search:read` is also on the Marketplace's restricted-scope list.
5. **Muted channels can be read.** `users.conversations` takes `exclude_muted`, so the difference between a call with and without it is the muted set. Writing mute is still impossible.
6. **Thread follow and read state can be read per thread.** The parent message from `conversations.replies` carries `subscribed`, `last_read` and `unread_count` for the calling user. Follow, unfollow and marking a thread read have no method.
7. **Huddle state has an Events API event.** `user_huddle_changed` (`users:read`) carries `huddle_state`, `huddle_state_call_id` and expiry. Conversations carry `properties.huddles` and `huddles_restricted`, huddle messages carry the `room` object, and huddle notes and transcripts are files with `huddle_*` fields (a canvas with `originating_huddle_id`).
8. **Channel tabs, posting rights and thread rights are readable** from `conversations.info` `properties`: `tabs` (ordered, with type `canvas`, `list`, `files`, `bookmarks`, `folder`, `pins`, `workflows`…), `posting_restricted_to`, `threads_restricted_to`, `at_channel_restricted`, `at_here_restricted`, `huddles_restricted`. We can show the same tabs in the same order and disable the composer exactly where Slack does.
9. **Bookmarks have folders** (`bookmarks.add` `parent_id`) and file access levels (`access_level`). **To verify in sandbox** whether `bookmarks.list` returns the folder tree.
10. **System notifications moved from Slackbot to `USLACK`** (2026-06-17). The DM list must show the "Slack" system DM, and filters on `USLACKBOT` need both IDs.
11. **Delayed events retry** (2026-02-05): hourly retries for 24 hours when turned on in app settings. Turn it on; it shrinks the reconcile job.
12. **PKCE is GA** (2026-03-30) and **optional scopes** shipped (2026-03-16). A desktop build could own its OAuth with a custom URI scheme (user scopes only, rotating tokens, refresh tokens expire after 30 days). Optional scopes let a workspace refuse `files:read` or `search:read` without blocking install.
13. **Free workspaces:** the Marketplace guidelines forbid letting people reach message or file data past Slack's 90-day free-plan limit. Our cache must not outlive that window on free workspaces (`team.billing.info`, `team.billing:read`).
14. **The 2026-03-03 date for existing installs** in `slack-surface.md` is not in the docs. The changelog says existing installations of unlisted apps are not affected; new installs are. **To verify** with Slack.
15. **One event per item, not per user.** When several Avazal users can see the same message, Slack sends one event with one `authorizations` entry. Our `slack_memberships` table decides who sees it; `apps.event.authorizations.list` (T5, app-level token) is the fallback.

## Ground rules (unchanged)

- One user token per member; every write goes to Slack first; Slack is the source of truth.
- Live data from the Events API over HTTP (Socket Mode and RTM are not allowed for distributed apps; "New Slack apps may not use any Real Time Messaging API method").
- Anything RTM-only is out of reach: `presence_change`, `user_typing`, `channel_marked`, `im_marked`, `group_marked`, `pref_change`, `manual_presence_change`, `team_pref_change`, `team_profile_change`, `commands_changed`.
- Events cap: 30,000 deliveries per workspace per app per hour; answer within 3 seconds; more than 95% failures in an hour disables subscriptions.

---

## 1. Workspace rail and switcher

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Workspace list and icons | Rail of every signed-in workspace | One install per workspace; `team.info` (`team:read`), `auth.test`; Enterprise: `auth.teams.list` | T3 / Sp | Full | Rail title becomes a switcher once there are two installs |
| Unread dot per workspace | Dot on each workspace icon | Derived from our unread counts | — | Partial | Dot from our counts; drifts if read state drifts (see Sidebar) |
| Add workspace | Sign in to another workspace | OAuth v2 `user_scope` (PKCE for desktop) | — | Full | "Connect workspace" row |
| Org-level switch (Enterprise Grid) | One org, many workspaces, org-wide channels | Org-ready install, `enterprise_id`, `auth.teams.list`, `team_access_granted/revoked` events | T3 | Partial | Group workspaces under the org name. **To verify in sandbox** (needs a Grid sandbox) |
| Workspace name, domain, plan | Shown in the workspace menu | `team.info`; `team.billing.info` (`team.billing:read`); `team_rename`, `team_domain_change` events | T3 | Full | Header title, plan used for retention rules |
| Workspace menu: invite people | Invite by email | `admin.users.invite` (admin, Grid) | T2 | Out | "Invite people ↗" |
| Workspace menu: preferences, admin tools, sign out | Opens settings | No API | — | Out | Link to Slack for admin tools; sign out = disconnect |
| Home / DMs / Activity / Later / More tabs on the rail | Slack's left rail | Our shell | — | Ours | Our rail: Slack, Calendar, Email; Slack sections inside the sidebar |

## 2. Sidebar

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Channels, private channels, DMs, group DMs | Every conversation you're in | `users.conversations` (`channels:read`, `groups:read`, `im:read`, `mpim:read`); `channel_created`, `channel_rename`, `channel_left`, `channel_deleted`, `channel_archive`, `channel_unarchive`, `group_*`, `im_created`, `im_open`, `im_close`, `group_open`, `group_close`, `member_joined_channel`, `member_left_channel` | T3 | Full | Same list |
| Hidden / closed DMs | Closed DMs drop off the sidebar | `conversations.close`; `im_close`, `group_close` events | T2 | Full | "Close" on DM rows |
| Unread bold and counts | Bold channel, badge for DMs and mentions | `conversations.info` `last_read` (all kinds); `unread_count` and `unread_count_display` for DMs only (`conversations.list` note); counts derived from our store | T3 | Partial | Derived counts. Reads in Slack reach us live only over RTM: while the desktop app is signed in, its Slack connection relays `channel/group/im/mpim_marked` and `thread_marked` to `POST /v1/realtime/slack-read-marked`, which runs them through the normal event mapping. Web-only users clear eventually: we refresh `last_read` on sidebar load and every reconcile |
| Mentions badge | Red badge for @you and DMs | Derived from `slack_message_mentions` and user group membership (`subteam_self_added/removed`) | — | Full, derived | Same badge |
| Muted channels | Greyed, no badge | Read: `users.conversations` with and without `exclude_muted`. Write: none | T3 | Partial | Show muted state; "Mute" opens Slack ↗ |
| Custom sections | Named, collapsible, reorderable groups | No API (`users.prefs.*` is undocumented) | — | Ours | Our sections, "Only in Avazal" |
| Starred section | Starred conversations at the top | `stars.*` no longer visible to users; no replacement | — | Ours | Fold into our sections |
| Sort (alphabetical, recent, priority) and "show unreads only" | Per-section sorting and filters | No API | — | Ours | Our sort and filter |
| Unreads view | All unread messages grouped by conversation | Derived from store | — | Full, derived | "Unreads" entry in the sidebar |
| Jump to (⌘K) | Fuzzy find conversations and people | Local index of conversations and users | — | Full | Command menu |
| External connections section | Slack Connect channels and DMs | `is_ext_shared`, `connected_team_ids`, `channel_shared` / `channel_unshared` events | — | Full | Separate group with org labels |
| Apps section | App DMs | `im` with a bot user; `message.app_home` is only for our own app | — | Partial | Show app DMs as DMs; their Home tabs link out |
| Huddles entry | Live huddles in your channels | `user_huddle_changed`, message `room` object, `properties.huddles` | — | Partial | Live row "Huddle in #design · 3", Join opens Slack ↗ |
| Slack system DM | "Slack" (`USLACK`, since 2026-06-17) and Slackbot | DM with `USLACK` / `USLACKBOT` | — | Full | Show both; system messages read only |

## 3. Channel view (messages)

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Message stream | Newest at bottom, day dividers, "new messages" line | `conversations.history` (`*:history`) for backfill; `message.channels/groups/im/mpim` events | T3 (T1×15 unlisted) | Full | Same; "new" line at `last_read` |
| Rich text, mentions, links, emoji | Composer output | `blocks` (`rich_text`), mrkdwn fallback; `users.info`, `usergroups.list`, `emoji.list` | T4 / T2 / T2 | Full | Renderer per `slack-message-schema.md` |
| Edited, deleted | "(edited)", deleted placeholder for thread parents | `message_changed`, `message_deleted` | — | Full | Same |
| Thread summary row | Reply count, avatars, last reply time | `reply_count`, `reply_users`, `latest_reply` | — | Full | Same |
| Reactions | Pills with counts and who reacted | `reactions` on messages; `reaction_added/removed`; `reactions.get` | T3 | Full | Same |
| Files, images, video, audio | Inline previews, players | `files[]`, `url_private` with token proxy; `file_shared`, `file_change`, `file_deleted` | — | Full | Proxy route |
| Link unfurls | Cards under the message | `attachments`, unfurl blocks | — | Full, read | Neutral card |
| Work Object unfurls | Rich entity cards with a flexpane | Entity `metadata` on unfurls; flexpane needs the owning app (`entity_details_requested` only goes to that app) | — | Partial | Render the card; click opens Slack ↗. **To verify in sandbox** which fields reach history |
| App messages (Block Kit) | Buttons, selects, forms | `blocks`; interactions only reach the owning app | — | Partial | Render exactly; actions open Slack ↗ (D1 rules in the fuzz spec) |
| New 2025–2026 blocks | table, data_table, alert, card, carousel, container, data visualization, task_card, plan, markdown | Block reference pages | — | Partial | Render static; unknown blocks fall back to `text` |
| Streaming agent messages | Text arriving live | `chat.startStream/appendStream/stopStream` (bot only); `streaming_state` on the message | T2/T4 | Full, read | Show as it arrives through `message_changed` |
| System messages | Joins, renames, topic, pins, huddles, posting-permission changes, convert to private | Subtypes `channel_join`, `channel_name`, `channel_topic`, `pinned_item`, `channel_posting_permissions`, `channel_convert_to_private` … | — | Full | Compact system rows |
| Canvas or bot mention in canvas | "mentioned you in a canvas" | `document_mention` subtype | — | Full, read | Row with "Open canvas" |
| Me messages | `/me` italic | `me_message` subtype; `chat.meMessage` | T3 | Full | Italic row |
| Message metadata | Hidden app data | `include_all_metadata=true` on history; `message_metadata_*` events (`metadata.message:read`) | — | Full | Not shown; used for Work Objects |
| Ephemeral messages | "Only visible to you" | Not delivered to other apps | — | None | — |
| Typing indicator | "Maya is typing…" | `user_typing` is RTM-only; the desktop live sync reads and sends it on the Slack client connection (`rtm.connect`) | — | Desktop live sync only | Both ways while the desktop app is signed in to Slack; web-only users see Avazal typists only |
| Read receipts | Slack has none | — | — | None | — |
| Free-plan history limit | Older than 90 days hidden | `is_limited` on history; plan from `team.billing.info` | T3 | Full | Show Slack's "hidden by plan" notice; never show older cache |
| EKM redacted message | "Content unavailable" | `ekm_access_denied` subtype | — | Full | Same notice |
| Composer disabled | Read-only, posting restricted, archived | `properties.posting_restricted_to`, `threads_restricted_to`, `is_read_only`, `is_archived` | — | Full | Same disabled composer text |

## 4. Channel header and tabs

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Name, private lock, shared icon | Header title | `conversations.info` | T3 | Full | Same |
| Member avatars and count | Click to open Members | `conversations.members`; `include_num_members` | T4 | Full | Same |
| Topic | Under the name | `conversations.setTopic` (`channels:write.topic` or `*:write`) | T2 | Full | Inline edit |
| Tabs and order | Messages, canvas, list, files, pins, bookmarks, folders, workflows | `conversations.info` `properties.tabs` (read only) | T3 | Partial | Same tabs, same order; adding or reordering tabs opens Slack ↗ |
| Messages tab | Default | History | — | Full | Default |
| Channel canvas tab | Canvas pinned to the channel | `properties.canvas`; `canvases.getContent` (`canvases:read`, markdown or HTML); `conversations.canvases.create`; `canvases.sections.lookup` + `canvases.edit` (`canvases:write`) | T3 / T2 | Partial | Read-only render of the HTML; "Edit in Slack ↗". Section edits later. Live updates via `file_change` **To verify in sandbox** |
| Other canvas tabs | Extra canvases as tabs | Same, by file id from `tabs[].data` | T3 | Partial | Same as above |
| List tab | Slack List in the channel | `slackLists.items.list` (`lists:read`, `include_list` for schema), `items.update/create/delete` (`lists:write`); paid plans | T2 / T3 | Partial | Table view of rows and columns; edit cells we can type; views, filters, comments open Slack ↗. Change events **To verify in sandbox** |
| Bookmarks bar | Links, files, messages | `bookmarks.list/add/edit/remove` (`bookmarks:read/write`), max 100 | T3 / T2 | Full | Same bar |
| Bookmark folders | Folders of bookmarks | `bookmarks.add` `parent_id` | T2 | Partial | Folders if `bookmarks.list` returns `parent_id`. **To verify in sandbox** |
| Files tab | Files shared in the channel | `files.list` `channel` (`files:read`) | T3 | Full | Grid and list |
| Pins tab | Pinned messages | `pins.list` (`pins:read`); `pin_added/removed` | T2 | Full | List of pinned messages |
| Workflows tab | Featured workflows | `workflows.featured.list` (`bookmarks:read`) to read; running needs Slack | T2 | Out | List the featured workflows; Run opens Slack ↗ |
| Huddle button | Start or join huddle | No API to start or join | — | Out | "Huddle ↗" (desktop deep link) |
| Channel notifications menu | All, mentions, nothing, mute | No write API; mute readable (see Sidebar) | — | Ours | Our own per-channel setting, "Only in Avazal"; mute shown from Slack |
| Search in channel | Scoped search | `search.messages` `in:#channel` (`search:read`, legacy) or local | T2 | Full | Local first |
| Summarise | Slack AI recap | Slack AI has no API | — | Ours | Our AI summary |
| Copy link, Leave, Open details | Header menu | `chat.getPermalink`-style URL, `conversations.leave` | Sp / T3 | Full | Same |
| Add template, Add workflow, Move channel | Header menu | No API (move is Grid admin) | — | Out | Link out |

## 5. Channel details (About, Members, Integrations, Settings)

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| About: name, topic, description | Edit fields | `conversations.rename`, `setTopic`, `setPurpose` | T2 | Full | Same dialog; Slack's permissions errors shown inline |
| Created by, created on, managed by | Read only | `creator`, `created`; channel managers not in docs | — | Partial | Creator and date; managers **To verify in sandbox** |
| Members list, search, add, remove | Members tab | `conversations.members`, `conversations.invite` (`channels:write.invites` / `*:write`), `conversations.kick` | T4 / T3 | Full | Same |
| Add people from other companies | Invite external | `conversations.inviteShared` is bot-token only (`conversations.connect:write`) | T2 | Out | "Invite external ↗" |
| Integrations: apps in channel | Apps added to channel | No API to list apps in a channel | — | Out | Link out |
| Integrations: workflows | Channel workflows | `properties.channel_workflows`, `workflows.featured.*` | T2 | Partial | Read list; manage in Slack ↗ |
| Settings: posting permissions | Who can post, thread, @channel | Read: `properties.posting_restricted_to`, `threads_restricted_to`, `at_channel_restricted`. Write: `admin.conversations.setConversationPrefs` (Grid admin) | T3 | Partial | Show current rule; change in Slack ↗ |
| Settings: huddles on/off | Channel huddle setting | Read `huddles_restricted`; no write | — | Partial | Read only |
| Settings: archive, unarchive | Archive channel | `conversations.archive/unarchive` (user token, subject to workspace permission) | T2 | Full | Same, with Slack's permission error |
| Settings: convert to private | One-way conversion | `admin.conversations.convertToPrivate` (admin) | T2 | Out | Link out |
| Settings: delete channel | Admin only | `admin.conversations.delete` | — | Out | Link out |
| Settings: retention | Custom channel retention | Read `retention_duration`; write `admin.conversations.setCustomRetention` | T2 | Partial | Show retention; cache honours it |
| Tabs settings | Rename, reorder, hide tabs | No write API | — | Out | Link out |
| Notifications for this channel | Per-channel prefs | None | — | Ours | Our setting |

## 6. DM

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| DM stream and composer | 1:1 conversation | `conversations.open` (`im:write`), history, `message.im` | T3 | Full | Same as channel |
| Header: name, status, local time, presence | Profile summary | `users.info`, `users.profile.get`, `users.getPresence` (poll), `user_status_changed`, `user_huddle_changed` | T4 / T3 | Partial | Presence polled when the DM is open, never live |
| DM canvas tab | Canvas in DM | `conversations.canvases.create`, `canvases.getContent` | T2 / T3 | Partial | Same as channel canvas |
| Huddle with person | Start a huddle | None | — | Out | "Huddle ↗" |
| External DM (Slack Connect) | DM with another org | `is_ext_shared`; invite to start needs Slack | — | Partial | Show existing ones; starting a new external DM opens Slack ↗ |
| App DM | Messages from an app | Bot DM history; App Home tab not readable | — | Partial | Messages only; Home and About open Slack ↗ |

## 7. Group DM

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Start group DM | Pick up to 8 others | `conversations.open` `users` (`mpim:write`, enhanced review) | T3 | Full | New message dialog |
| Rename / topic | Group DM topic | `conversations.setTopic` (`mpim:write.topic`) | T2 | Full | Same |
| Add people | Converts to a new group DM or a channel | `conversations.open` with the new set; convert-to-channel has no API | T3 | Partial | Add opens a new group DM; "Convert to channel ↗" |
| Leave / close | Close the group DM | `conversations.leave` / `conversations.close` | T3 / T2 | Full | Same |

## 8. Self-DM ("You")

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Notes to self | DM with yourself | `conversations.open` with own user id | T3 | Full | Pinned at top of DMs |
| Self-DM notifications | Never notify | — | — | Ours | Same rule in our notifications |

## 9. Thread pane

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Replies | Parent plus replies | `conversations.replies` (T1×15 unlisted); reply `message` events | T3 | Full | Same |
| Reply, also send to channel | Checkbox | `chat.postMessage` `thread_ts`, `reply_broadcast` | Sp | Full | Same |
| Follow / unfollow | "Get notified about new replies" | Read: parent `subscribed` from `conversations.replies`. Write: none | T3 | Partial | Show "Following"; toggling is ours ("Only in Avazal") |
| Thread unread state | Unread replies | Parent `last_read`, `unread_count` from `conversations.replies` | T3 | Partial | Seed from Slack, then ours |
| Mark thread read | Opening marks read | No method (`conversations.mark` takes only `channel`, `ts`) | — | None | Mark read in Avazal only; Slack stays unread |
| Locked thread | Replies off | `is_locked` on parent | — | Full | Disabled composer |
| Thread restrictions | Who can reply | `properties.threads_restricted_to` | — | Full | Disabled composer text |
| Huddle in thread | Start a thread huddle | None | — | Out | — |

## 10. Threads view

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Followed threads with new replies | Every followed thread | No list API; derived from threads we know (posted in, mentioned, `subscribed` seen) | — | Partial | Same view over known threads; threads followed only in Slack appear after a reply event or a reconcile |
| Inline reply | Reply from the list | `chat.postMessage` | Sp | Full | Same |
| Mark all read | Clear the view | Ours only | — | Ours | Clears in Avazal |

## 11. Activity

| Tab | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| All | Everything below | No activity API; derived | — | Partial | Derived feed |
| Mentions | @you, @here, @channel, your user groups | Message events + `subteam_self_added/removed`, `usergroups.users.list` | T2 | Full, derived | Same |
| Threads | Replies in your threads | Message events with `thread_ts` | — | Full, derived | Same |
| Reactions | Reactions to your messages | `reaction_added` with `item_user` = you | — | Full, derived | Same |
| Apps | App notifications | No API | — | None | Leave out; app DMs show in DMs |
| Invitations | Channel and Slack Connect invites | `shared_channel_invite_*` events only reach the invited app; `conversations.listConnectInvites` is bot + admin | T1 | Out | "Invitations ↗" |
| Canvas mentions and comments | Mentioned in a canvas | `document_mention` only when a bot is mentioned; user canvas mentions **To verify in sandbox** | — | Partial | Show if delivered |
| Huddle invites | Someone invited you | None | — | None | — |
| Unread / done state | Per-item read state | Ours | — | Ours | Our done state |

## 12. DMs list view

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| All DMs newest first | Preview of last message | `users.conversations` `types=im,mpim` + store | T3 | Full | Same |
| Unread filter | Only unreads | Derived | — | Full, derived | Same |
| New message | Compose to people | `conversations.open` | T3 | Full | Same dialog |

## 13. Later (saved items and reminders)

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Save for later | Save a message or file | "Later APIs are not currently available"; `stars.add` still works but users never see it, `stars.list` no longer reflects new saves, `star_added` no longer emitted | — | Ours | Our Later list, "Only in Avazal" |
| In progress / archived / completed | Later tabs | None | — | Ours | Same tabs over our list |
| Remind me | Reminder on a message | `reminders.*` "degraded or useless" since 2023; `reminder_add` subtype in history | T2 | Ours | Our reminders; Slack-created reminders not visible |
| `/remind` | Slash reminder | No slash API | — | None | — |

## 14. Drafts & sent

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Drafts | Synced across devices | No drafts API. `chat.postMessage` has `current_draft_last_updated_ts`, which hints at server drafts but there is no read method | — | Ours | Our drafts; Slack drafts never appear |
| Scheduled | Messages queued to send | `chat.scheduleMessage`, `chat.scheduledMessages.list`, `chat.deleteScheduledMessage` (`chat:write`). The list "will not return messages scheduled via the UI" | T3 | Partial | Ours plus any scheduled with our token; note that Slack-scheduled ones live in Slack |
| Edit scheduled | Change time or text | Delete and reschedule | T3 | Partial | Same, done as delete + create |
| Sent | Your sent messages | Store; `search.messages from:me` as fallback | T2 | Full, derived | Same |

## 15. Huddles

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Start, join, leave | Audio and video in a channel or DM | None. `calls.*` only registers third-party calls | — | Out | "Join ↗" deep link |
| Live huddle indicator | Headphones on the channel and on people | `user_huddle_changed` (`huddle_state`, `huddle_state_call_id`); `room` on the huddle message (`participants`, `date_start`, `date_end`); `properties.huddles` | — | Partial | Live row and headphone badge on avatars |
| Huddle thread | Chat during the huddle | Message thread on the huddle message (`room.thread_root_ts`) | T3 | Full | Normal thread |
| Huddle notes, transcripts, AI summary | Canvas created by the huddle | File fields `huddle_date_start/end`, `huddle_participant_ids`, `huddle_summary_id`; canvas `originating_huddle_id`; `canvases.getContent` | T3 | Partial | Read-only notes. **To verify in sandbox** that `canvases:read` returns them |
| Huddle history | Past huddles list | Derived from `room` messages | — | Partial | List from store |

## 16. Files

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| All files, filter by type, person, channel | Files browser | `files.list` (`types`, `user`, `channel`, `ts_from/to`) | T3 | Full | Same filters |
| File preview and download | Viewer | `files.info`, `url_private` via proxy | T4 | Full | Same |
| Upload | Attach | `files.getUploadURLExternal` + upload + `files.completeUploadExternal` (`files:write`); `files.upload` sunset 2025-11-12 | T4 | Full | Same |
| Snippets | Code snippet file | Upload with `snippet_type` (mode `snippet`) | T4 | Full | Snippet editor |
| Clips (video, audio) | Record in Slack, with transcript | Upload as file; Slack's own transcript **To verify in sandbox** | T4 | Partial | Record in Avazal and upload; transcript only if Slack makes one |
| Delete own file | Delete | `files.delete` | T3 | Full | Same |
| Share publicly | Public link | `files.sharedPublicURL`, `files.revokePublicURL` (user) | T3 | Full | Same |
| File comments | Legacy | `files.comments.delete` only; files have threads now | T2 | None | Use message threads |
| Remote files (Drive, Dropbox) | External files | `files.remote.*` read with user; write is bot | T2 | Partial | Show cards |
| Canvases and lists in Files | Listed with type | `files.list types=canvas`; lists **To verify in sandbox** | T3 | Partial | Show with icons |

## 17. Canvases (standalone)

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Browse canvases | Canvases view | `files.list types=canvas` | T3 | Full | List |
| Read | Rich document | `canvases.getContent` markdown or HTML, whole document in one string | T3 | Full, read | Render HTML read-only |
| Create | New canvas | `canvases.create` (`canvases:write`, markdown, 1 MiB) | T2 | Full | "New canvas" from markdown |
| Edit | Collaborative editor | `canvases.sections.lookup` + `canvases.edit` (insert, replace, delete by section) | T3 | Partial | Section edits only; full editing opens Slack ↗ |
| Share / access | Who can view or edit | `canvases.access.set/delete` | T3 | Full | Share dialog |
| Comments | Inline comments | None | — | Out | — |
| Templates | Canvas templates | None | — | Out | — |
| Delete | Delete | `canvases.delete` | T3 | Full | Same |
| Live co-editing | Cursors | None | — | None | — |

## 18. Lists (standalone)

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Browse lists | Lists view | **To verify in sandbox** (`files.list` type for lists) | — | Partial | List |
| Read rows and columns | Table, board, calendar views | `slackLists.items.list` + `include_list` (schema, title, row count); `items.info` | T2 | Partial | Table only; board and calendar views ours |
| Edit cells, add, delete rows | Inline edits | `slackLists.items.update/create/delete/deleteMultiple` | T3 / T2 | Full | Same |
| Create list, rename | New list | `slackLists.create`, `slackLists.update` | T2 | Full | Same |
| Export | CSV export | `slackLists.download.start/get` | T2 / T4 | Full | Export |
| Sharing | Access | `slackLists.access.set/delete` | T3 | Full | Share dialog |
| Item comments, saved views, automations | Rich list features | None | — | Out | Link out |

## 19. Directories

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| People directory | Search and filter people | `users.list` (`users:read`), `users.lookupByEmail` (`users:read.email`); `team_join`, `user_change` | T2 / T3 | Full | Local index |
| Filters (title, account type, user group) | Directory filters | Fields from user objects; account type from `is_restricted`, `is_ultra_restricted`, `is_admin`, `is_owner`; `user_guest_status_changed` | — | Full | Same filters |
| Channel directory | Browse all public channels | `conversations.list` (`channels:read`) | T2 | Full | Same |
| Join channel | Join public channel | `conversations.join` (`channels:write`) | T3 | Full | Same |
| Create channel | New channel dialog | `conversations.create` (subject to workspace permission) | T2 | Full | Same; Slack's permission error shown |
| User groups list | Directory of groups | `usergroups.list`, `usergroups.users.list`; `subteam_*` events | T2 | Full | Same |
| Create, edit, disable user group | Manage groups | `usergroups.create/update/disable/enable`, `usergroups.users.update` (`usergroups:write`, subject to permission) | T2 | Full | Same; permission errors inline |
| External people | People from other orgs | `users.info` for external users seen in shared channels; `team.info team=` | T4 / T3 | Partial | Profiles with org labels; fields Slack hides stay hidden |
| Discoverable contacts | Find people on Slack by email | `users.discoverableContacts.lookup` (bot) | T2 | Out | — |

## 20. Search

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Messages | Full-text over all history | `search.messages` (`search:read`, user token, legacy, max 100 per page, 100 pages); RTS `assistant.search.context` (granular `search:read.*`, Marketplace and internal apps only, ~10/min per user) | T2 / Sp | Partial | Local index of our cache first; Slack search for anything older or not cached |
| Files | File search | `search.files` | T2 | Full | Same tab |
| People, channels | Search tabs | Local index; RTS `content_types` users and channels | — | Full | Same tabs |
| Canvases, lists | Search tabs | `search.files` filetypes **To verify in sandbox** | T2 | Partial | — |
| Filters: in, from, with, date, has:, is:thread, is:saved | Search modifiers | Query modifiers for `search.messages`; `is:saved` has no meaning without Later | T2 | Partial | Same filter chips; "Saved" filter uses our Later |
| Sort by relevance or date | Sort | `sort=score|timestamp` | — | Full | Same |
| Recent searches | History | — | — | Ours | Ours |
| Slack AI answers | AI answer on top | None (RTS semantic search exists only for RTS-eligible apps on AI Search plans) | — | Ours | Our AI answer over our cache |
| Respect user's search filters | Slack UI filters affect user-token results | Documented on `search.messages` | — | Full | Note in empty states |

## 21. Profile

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Others: name, title, photo, pronouns, local time, email, phone | Profile panel | `users.info`, `users.profile.get` (`users.profile:read`) | T4 | Full | Same panel |
| Custom profile fields | Workspace-defined fields | `team.profile.get` for definitions; values in `profile.fields` | T3 | Full, read | Same section |
| Presence | Green dot | `users.getPresence` (T3, one user per call); no events | T3 | Partial | Poll only for people on screen, at most once a minute |
| Huddle state | Headphones | `user_huddle_changed` | — | Full | Badge |
| Status | Emoji, text, expiry | `profile.status_*`; `user_status_changed`, `user_change` | — | Full | Same |
| DND on others | "Notifications paused" | `dnd.info user=`, `dnd.teamInfo` (up to 50 users); `dnd_updated_user` | T3 / T2 | Full | Zzz badge |
| Message, huddle, copy member ID, view files | Profile actions | `conversations.open`; files via `files.list user=` | — | Partial | Huddle opens Slack ↗ |
| Own: edit name, display name, title, pronouns, fields | Edit profile dialog | `users.profile.set` (`users.profile:write`, 10 updates per minute per user); some fields locked when the data source is SCIM or admin-managed | T3 | Partial | Same dialog; locked fields read-only. **To verify in sandbox** which fields a member can set |
| Own: photo | Upload photo | `users.setPhoto`, `users.deletePhoto` | T2 | Full | Same |
| Own: status with expiry | Set status | `users.profile.set` `status_text`, `status_emoji`, `status_expiration` | T3 | Full | Same picker |
| Own: pause notifications | Snooze for a time | `dnd.setSnooze`, `dnd.endSnooze`, `dnd.endDnd`, `dnd.info`; `dnd_updated` | T2 / T3 | Full | Same menu |
| Own: notification schedule | Weekly DND schedule | Read via `dnd.info` (`next_dnd_start_ts`); no write | T3 | Partial | Show; edit in Slack ↗ |
| Own: set away / active | Manual away | `users.setPresence` `auto` or `away` only; `users.setActive` "deprecated and non-functional" | T2 | Partial | "Set yourself away" works; Avazal can never make you active |

## 22. Preferences

| Section | Slack behaviour | API | Status | Avazal UI |
|---|---|---|---|---|
| Notifications (all/mentions/nothing, keywords, schedule, sounds, mobile) | Per-user prefs | None (no `users.prefs` in the public API) | Ours | Our notification settings, "Only in Avazal"; schedule read from `dnd.info` |
| Themes | Colour themes | None | Ours | Our light and dark |
| Sidebar | Show/hide sections, sort | None | Ours | Our sidebar settings |
| Messages & media (density, names, emoji skin tone, inline media) | Display prefs | None | Ours | Our settings |
| Language & region | Language, timezone | `users.info` `tz`, `locale` (with `include_locale`), read only | Partial | Use Slack's tz; edit in Slack ↗ |
| Accessibility | Keyboard, animation | None | Ours | Ours |
| Mark as read | When to mark read, scroll position | None | Ours | Our setting, applied to `conversations.mark` calls |
| Audio & video | Huddle devices | None | None | — |
| Connected accounts | Linked apps | None | Out | Link out |
| Privacy & visibility | Who can DM, contact sharing | None | Out | Link out |
| Advanced (Enter to send, search exclusions) | Misc | None | Ours | Our composer setting; search exclusions affect `search.messages` but are not readable |

## 23. Message hover and menus

| Action | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Quick reactions, emoji picker | React | `reactions.add/remove` (`reactions:write`) | T3 / T2 | Full | Same |
| Reply in thread | Open pane | `chat.postMessage thread_ts` | Sp | Full | Same |
| Forward / share message | Share with a preview | No share API. Posting the permalink unfurls as a message share **To verify in sandbox** | Sp | Partial | Forward posts the permalink with an optional note |
| Save for later | Later | None | — | Ours | Our Later |
| Remind me | Later reminder | None usable | — | Ours | Our reminder |
| Mark unread | From here | `conversations.mark ts=` previous | T3 | Full | Same |
| Copy link | Permalink | `chat.getPermalink` | Sp | Full | Same |
| Copy text | Clipboard | Local | — | Full | Same |
| Pin / unpin | Pin to channel | `pins.add/remove` | T2 | Full | Same |
| Edit own message | Edit in place, within edit window | `chat.update` (user token edits what the user can edit; window from `team.preferences.list` `msg_edit_window_mins`, `team.preferences:read`) | T3 / T3 | Full | Same; hide Edit after the window |
| Delete own message | Delete | `chat.delete` (what the user may delete in Slack) | T3 | Full | Same |
| Turn off notifications for replies | Unfollow thread | None | — | Ours | Ours |
| Add to list, create canvas from message | Hand to Lists or canvases | `slackLists.items.create`, `canvases.create` | T3 / T2 | Partial | Later work |
| Message shortcuts (other apps) | "More message shortcuts" | Shortcuts only fire from the Slack client | — | Out | "More actions ↗" |
| Start huddle in thread | — | None | — | None | — |
| Translate (Slack AI) | Translate message | None | — | Ours | Our AI |

## 24. Composer

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Bold, italic, strike, underline, code, link, lists, quote, code block | Toolbar and markdown shortcuts | `rich_text` styles include `underline`; `markdown_text` param (12,000 chars) | Sp | Full | Same toolbar; send as `rich_text` blocks |
| Syntax-highlighted code, tables, headers, task lists | Newer rich text (2026-03-06) | `rich_text_preformatted language`; markdown block types | Sp | Partial | Code language picker; tables later. **To verify in sandbox** that user-token posts keep them |
| @mentions of people, groups, @here, @channel | Autocomplete | `users.list`, `usergroups.list`; `at_channel_restricted`, `at_here_restricted` | T2 | Full | Same, with restrictions applied |
| #channel links | Autocomplete | `conversations.list` | T2 | Full | Same |
| Emoji picker, custom emoji, skin tone | Picker | `emoji.list`; `emoji_changed` | T2 | Full | Same |
| Add custom emoji | Upload emoji | `admin.emoji.add` (admin) | T2 | Out | "Add emoji ↗" |
| + menu: upload file | Attach | Upload flow | T4 | Full | Same |
| + menu: text snippet | Snippet | Upload as snippet | T4 | Full | Same |
| + menu: canvas, list | Create and attach | `canvases.create`, `slackLists.create` + share link | T2 | Partial | Later |
| + menu: workflows, apps, shortcuts | Run app actions | None | — | Out | "More ↗" |
| Slash commands | `/command` | No API to run another app's command as a user | — | None | Show a hint that slash commands run in Slack ↗ |
| Video / audio clip | Record and send | Record locally, upload | T4 | Full | Same |
| GIF (Giphy) | `/giphy` | App-owned | — | Out | — |
| Schedule send | Pick a time | `chat.scheduleMessage` | T3 | Full | Same |
| Draft persistence | Synced drafts | None | — | Ours | Local drafts |
| Link preview control | Remove preview | `unfurl_links`, `unfurl_media` on post | — | Partial | Toggle before sending; removing after send has no API |
| Paste image | Upload | Upload flow | T4 | Full | Same |
| Message length | Slack truncates text past 40,000 chars; docs advise 4,000; `markdown_text` max 12,000 | `chat.postMessage` docs | — | Full | Counter near the limit |

## 25. App messages, Block Kit, modals

| Feature | Slack behaviour | API | Status | Avazal UI |
|---|---|---|---|---|
| Other apps' buttons, selects, date pickers | Interaction goes to the app | Payloads only reach the owning app | Out | Render exactly; click opens the message in Slack ↗ |
| `visible_to_user_ids` | Per-viewer buttons | Block field | Full | Filter per viewer |
| Other apps' modals | Opened by a trigger | `views.open` needs the app's trigger id | None | — |
| Our own app's messages and modals | Avazal bot | `chat.postMessage` (bot), `views.*`, interactivity URL | Full | Act in place |
| Agent / assistant DMs | AI apps in Slack | `agent_view`, `agents.sessions.*`, `assistant.threads.*` (bot) | Partial | Show as DMs; agent controls (stop, suggested prompts) open Slack ↗ |
| Slack Code channels | Agent code channels (2026-08) | `agents.conversations.*` (bot, `code_channels:manage`) | Partial | Show as channels; views and diffs open Slack ↗ |

## 26. App Home

| Feature | Slack behaviour | API | Status | Avazal UI |
|---|---|---|---|---|
| Other apps' Home tab | Block Kit home | No read API for views | Out | "Open app ↗" |
| Other apps' Messages tab | App DM | DM history | Full | Normal DM |
| Our own app's Home | Avazal in Slack | `views.publish` (bot), `app_home_opened` | Full | Optional |

## 27. Workflows

| Feature | Slack behaviour | API | Status | Avazal UI |
|---|---|---|---|---|
| Run a workflow | Link trigger, shortcut, button | No API to run as user; `workflow_button` interactions go to Slack | Out | Open the trigger link in Slack ↗ |
| Featured workflows in a channel | Workflows tab | `workflows.featured.list` (`bookmarks:read`), `add/remove/set` (`bookmarks:write`) | Partial | Read list, run in Slack |
| Workflow forms and steps | Forms in messages | `functions.*`, `function_executed` only for the app's own functions | None | — |
| Build or edit workflows | Workflow Builder | None | Out | — |

## 28. Slack Connect and external

| Feature | Slack behaviour | API / events / scopes | Tier | Status | Avazal UI |
|---|---|---|---|---|---|
| Shared channels and their messages | Messages from other orgs | History and events as normal; `user_team`, `connected_team_ids` | T3 | Full | Org label after names; shared notice |
| External orgs' names and icons | Org chips | `team.info team=<id>` | T3 | Full | Same |
| Invite external people | Invite by email or link | `conversations.inviteShared` (bot, `conversations.connect:write`) | T2 | Out | "Invite ↗" |
| Accept an invite | Accept and pick a channel name | `conversations.acceptSharedInvite` (bot) | T2 | Out | Invitations link to Slack |
| Approve / decline invites | Admin approval | `conversations.approveSharedInvite/declineSharedInvite` (bot, `conversations.connect:manage`, admin install) | T3 | Out | — |
| Pending shared channel | Waiting for approval | `is_pending_ext_shared`, `pending_connected_team_ids` | — | Full | Pending notice |
| External permissions (post only, post and invite) | Per-org rights | `conversations.externalInvitePermissions.set` (bot) | T2 | Out | — |
| Disconnect org | Admin | `admin.conversations.disconnectShared`, `team.externalTeams.disconnect` | T2 / T1 | Out | — |
| Shared channel retention and privacy | Other org's data | API Terms "minimum necessary" retention for other orgs' data | — | Partial | Shorter cache window for other orgs' messages |

## 29. Notifications

| Feature | Slack behaviour | API | Status | Avazal UI |
|---|---|---|---|---|
| Desktop notifications | From Slack's apps | None; our own from events. Slack desktop now builds notification text from blocks first (2026-07-13) | Ours | Our notifications, same text rule |
| Avoid double notifications | Slack keeps notifying | Only lever is DND: `dnd.setSnooze` while Avazal is focused | Ours | Ask on first run; default off |
| Keyword alerts | "Notify me about these words" | None | Ours | Our keywords |
| Per-channel levels | All / mentions / nothing | None | Ours | Ours; muted state read from Slack |
| Thread notifications | Followed threads | `subscribed` readable per thread | Partial | Seeded from Slack, then ours |
| Badge counts | Dock badge | Derived | Ours | Ours |

## 30. Onboarding, connect, disconnect

| Feature | API | Status | Avazal UI |
|---|---|---|---|
| Install | OAuth v2 with `user_scope`; optional scopes (`user_optional`); PKCE for a desktop build (custom scheme gets rotating tokens, user scopes only) | Full | Connect screen; explain each optional scope |
| Token rotation | `oauth.v2.access` refresh; refresh tokens expire after 30 days for PKCE apps | Full | Silent refresh |
| First sync | Search seed (`search.messages`, T2) for every conversation's newest screen, then history at 15 per minute unlisted for exact structure. See "First sync under the unlisted throttle" | Full | Progress per conversation; newest first |
| Disconnect | `auth.revoke`; delete all data. Developer policy: delete within 14 business days of uninstall | Full | Disconnect in settings |
| Revoked or uninstalled | `tokens_revoked`, `app_uninstalled`, `invalid_auth` | Full | Disconnected state |
| Missed events | Delayed Events retry (24h) + reconcile | Full | Turn on in app settings |
| Free plan | `team.billing.info`; `is_limited` | Full | Cap cache at 90 days |

## 31. Admin-only

All of these need `admin.*` scopes, which in practice means an Enterprise Grid admin installing an admin app. The Marketplace lists `admin.*` as restricted. Avazal links to Slack for all of them.

| Feature | Method |
|---|---|
| Posting permissions | `admin.conversations.setConversationPrefs` (T3), read `getConversationPrefs` |
| Convert to private or public | `admin.conversations.convertToPrivate` / `convertToPublic` (T2) |
| Admin archive, rename, delete, invite | `admin.conversations.archive/rename/delete/invite` (T2) |
| Retention | `admin.conversations.setCustomRetention` (T2) |
| Disconnect shared channel | `admin.conversations.disconnectShared` (T2) |
| Custom emoji | `admin.emoji.add`, `addAlias` (T2) |
| Invite users | `admin.users.invite` (T2) |
| Sessions | `admin.users.session.*` |
| Info barriers, roles, analytics | `admin.barriers.*`, `admin.roles.*`, `admin.analytics.*` |

## First sync under the unlisted throttle

Measured 2026-10-25.

**The facts it rests on**
- `search.messages` is Tier 2 (20+ per minute, bursts of about 30, then 429 with `Retry-After: 30`). The 2025-05-29 throttle names only `conversations.history` and `conversations.replies`.
- Limits are "per API method per workspace/team per app", so history and replies are two separate 1-per-minute budgets. Avazal now budgets them apart (`unlisted:conversations.history`, `unlisted:conversations.replies`).
- A query needs no keyword. `*`, `in:<#C…>`, `-in:<#C…>` and date modifiers work alone. Several `in:` are OR'd. `sort=timestamp` lists newest first, 100 per page, up to 100 pages. Pages can come back short while more remain, so only `paging.pages` ends a query.
- Results cover public and private channels, IMs, MPIMs and Slack Connect channels. Thread replies are included; `channel_join` and `channel_leave` are not.
- A match carries `ts`, `text` (current, after edits), `user`, `username`, `blocks`, `attachments`, `files` and a `permalink` whose `thread_ts` names the thread. It has no `edited`, `subtype`, `bot_id`, reactions, pins, reply counts or broadcast flag.
- The sandbox dev app is internal (installed only in its own workspace), so Slack does not throttle it. The throttle is reproduced by our own budget (`SLACK_APP_LISTED=false`) and by `slack-fake`'s unlisted mode.

**The design**
- Search results become `MessageGlimpsed`, which only inserts missing rows. It never overwrites a stored row or a delete tombstone, and never touches reactions or pins. Edits and deletes from events or history win in any order.
- **Seed (`ChatBackfill`, `chat:<ws>:search` group).** For each newly connected account: query `*` newest first. Once a conversation has 50 messages, or turns out not to be the account's, it is excluded with `-in:` and the query restarts. Conversations another account already seeded start excluded, so shared public channels are fetched once per workspace. The seed stops when results run out or after 30 calls.
- **Opened conversation (`ChatBackfill{conversationId}`, sent by the history nudge).** One search window older than the oldest stored message, up to 3 pages, then one exact history page.
- **History (`ChatHistoryStep`, `chat:<ws>:history` group).** Reconciliation order: unread, then DMs, then most recent. When throttled it takes only the newest page per conversation; deeper pages come only from opened conversations. A listed app keeps walking back to retention.
- Live events stay in `chat:<ws>`, so neither search nor history ever queues ahead of them.

**Time until every active conversation shows its newest messages** (fake e2e, `first-sync-timing.integration.test.ts`; 12 conversations of 30 messages plus 3 seeded, unlisted throttle on):

| Code | Time |
|---|---|
| History-only backfill (before) | 861 s |
| Search seed (after) | 17 s, 4 search calls |

## Events a user-token install receives

Verified live on 2026-10-25 against the user's running stack, by counting deliveries. Message, edit, reaction add and remove, thread reply, broadcast (two deliveries), `me_message`, pin add and remove, file share (two) and file delete (two) all arrived in 0.4–2.3 s. The table lists how each event maps.

| Event | Handling |
|---|---|
| `message` and subtypes (`bot_message`, `thread_broadcast`, `me_message`, `file_share`, joins, leaves, topic, purpose, name, archive, unarchive, convert, posting) | Upsert. Subtypes that change the conversation also refetch it with `conversations.info` |
| `message_changed`, `message_replied`, `message_deleted` | Upsert or tombstone |
| `reaction_added/removed`, `pin_added/removed` | Applied directly |
| `member_joined_channel`, `member_left_channel` | Membership plus a live roster row for every conversation. Connect also fetches every channel's roster in the `members` group |
| `channel_*`, `group_*` (created, rename, archive, unarchive, shared, unshared, deleted, left, open, close) | Upsert, refetch or remove |
| `channel_history_changed`, `group_history_changed`, `im_history_changed` | Reconcile that conversation, or everything when no channel is named |
| `channel_id_changed` | Remove the old id, fetch and reconcile the new one |
| `im_created`, `im_open`, `im_close`, `mpim_open`, `mpim_close` | Upsert or closed flag |
| `file_shared`, `file_change`, `file_public`, `file_created`, `file_unshared` | `files.info` refetch |
| `file_deleted` | Tombstone the file |
| `user_change`, `team_join`, `user_status_changed`, `user_profile_changed` | Upsert the member |
| `subteam_created`, `subteam_updated`, `subteam_members_changed`, `subteam_self_added`, `subteam_self_removed` | `usergroups.list` refetch |
| `emoji_changed` | Add, remove or rename |
| `dnd_updated`, `dnd_updated_user`, `user_huddle_changed` | Presence |
| `team_rename`, `team_domain_change` | Describe the workspace again |
| `tokens_revoked`, `app_uninstalled` | Revoke or delete |

**Not delivered to a user-token install**
- `channel_marked`, `im_marked`, `group_marked`, `mpim_marked` and the undocumented `thread_marked` are RTM-only, so the Events API never delivers them. The desktop live sync relays them (forward-only cursor moves); without the desktop app, read state stays polled. The relay is tested against the fake only: the saved real Slack session had expired.
- `star_added` and `star_removed` need `stars:read`, which we don't request, and Later has no API.
- `mpim_open` and `mpim_close` are not in the Events API index. They are handled in case they arrive.
- `channel_archive` and `channel_unarchive` are sent for public channels only. Private channels rely on `group_archive` and `group_unarchive`.
- Custom emoji can't be added through the API without `admin.emoji.add` (Enterprise), so `emoji_changed` can't be driven live from the sandbox.
- No presence or typing events exist.

---

## Screens we must design for parity

In order. Screens 1–8 are the daily loop; the rest close gaps people notice in the first week.

1. **Channel view** with Slack's tabs bar in Slack's order (messages, canvas, list, files, pins, bookmarks, workflows), disabled-composer states and free-plan notice.
2. **Thread pane** with Following state and locked or restricted states.
3. **Sidebar** with muted state, External connections, Huddles row, Unreads entry, our custom sections.
4. **Activity** (All, Mentions, Threads, Reactions) with done state; Invitations as a link-out row.
5. **DM and group DM** headers with presence (polled), status, huddle badge, DND badge.
6. **Composer**: full toolbar including underline and code language, mentions with @here/@channel restrictions, + menu with link-outs, schedule, clips.
7. **Message hover and overflow menu** with every action in section 23, link-out items marked.
8. **Profile panel** (others) and **own profile menu**: status, pause notifications, set away, edit profile.
9. **Threads view** over known threads.
10. **Drafts & sent** with Scheduled (ours plus API-scheduled).
11. **Canvas viewer** (read-only HTML render) for channel tabs, DMs and standalone canvases.
12. **List table view** with cell editing.
13. **Search** with tabs (Messages, Files, People, Channels) and filter chips.
14. **Channel details** (About, Members, Integrations, Settings) with read-only posting rules.
15. **Directories**: People, Channels, User groups (with create and edit).
16. **Files browser.**
17. **Later** (ours) with In progress, Archived, Completed.
18. **Huddles**: live row, headphone badges, past huddles with notes.
19. **Preferences**: Avazal-only notification, sidebar, theme and mark-as-read settings, each with the "Only in Avazal" note.
20. **Connect, first sync, disconnected, free-plan** states.

## Out and None items

**Out (show it, link to Slack):** invite people to the workspace; admin tools; Grid org move channel; huddle start and join; channel and DM huddle buttons; tab add, reorder and rename; workflows tab run; Integrations (apps in channel); posting permissions and huddle settings changes; convert to private; delete channel; external invites, accepting, approving and permissions; Activity Invitations; mute and unmute; notification schedule edit; language and timezone edit; connected accounts; privacy and visibility; canvas comments and templates; full canvas editing; list comments, saved views and automations; Work Object flexpanes; other apps' buttons, message shortcuts, + menu apps and workflows; GIFs; app Home tabs; agent session controls; Slack Code views; add custom emoji; convert group DM to channel; starting a new external DM.

**None (no API, leave out):** typing indicators; read receipts; ephemeral messages to the user from other apps; marking a thread read in Slack; Slack drafts; Slack Later items and reminders; Slack-UI scheduled messages; Activity Apps tab; huddle invites; huddle audio and video devices; slash commands; other apps' modals; workflow forms; live canvas co-editing; file comments; making yourself active; Slack AI answers, recaps and translation (we use our own AI).

## Open risks

1. **Terms and Marketplace (blocking).** The Marketplace guidelines exclude "third-party Slack clients", apps that "replicate Slack client functionality" and apps that "embed Slack into another site". The API Terms ban accessing the APIs "to replicate or compete with the Services" and require the Marketplace or a Slack/Salesforce partner agreement for any commercial distribution, including free apps tied to a paid product. The Developer Policy repeats "replicate or compete with core products". Without a partner agreement Avazal's Slack can't be sold legally, and the Marketplace route probably can't be approved. Ask Slack partnerships before building past v1, and frame Avazal as an agent workspace over Slack, not a Slack client.
2. **Storage.** Terms: retention of other organisations' API Data must be "the minimum necessary"; no bulk export; no LLM training; no using one org's data for another. For RTS: no "persistent copies, archives, indexes or long-term data stores". Marketplace AI guidance: "DON'T store any Slack data … zero-copy". A full Postgres mirror plus local search index conflicts with all of these. Free workspaces must not see past 90 days.
3. **Rate limits without the Marketplace.** History and replies at 1 request per minute each with 15 messages per call, per workspace. Exact history for a 50-channel workspace still takes about 50 minutes, one page per channel. The search seed covers the gap for reading: every conversation's newest screen lands in seconds. Reactions, edit marks, reply counts and broadcast flags still wait for history. Any gap longer than the 24h delayed-events window (deploy, outage) is slow to repair exactly. RTS is not available to unlisted apps.
4. **Enhanced review scopes.** `*:history`, `files:read`, `canvases:read`, `search:read.*`, user `groups:write`, `groups:write.invites`, `mpim:write` all trigger enhanced review. `search:read` and `admin.*` are listed as restricted.
5. **Read state drift.** Reads in Slack (phone) send no Events API event; only the desktop app's RTM connection hears them. Otherwise we poll `conversations.info` `last_read` (T3) for conversations that look unread. Thread read state can't be written at all, so Slack mobile keeps showing threads unread that Avazal shows read.
6. **Presence.** No presence events; `users.getPresence` is one user per call at T3. People who only use Avazal look away in Slack.
7. **Slack's own features keep moving.** Agent messaging (`agent_view`), Slack Code channels, new blocks every month, the `USLACK` system user. The renderer needs a safe fallback for unknown blocks and subtypes.
8. **Events volume.** 30,000 events per workspace per hour per app. Large workspaces with many Avazal users could hit it at peak; `app_rate_limited` must trigger a reconcile.
9. **Unverified items** (all marked above): bookmark folders in `bookmarks.list`, canvas and list change events, user canvas mentions, huddle notes readable with `canvases:read`, Work Object fields in history, permalink forward unfurling as a share, profile fields a member can set, 2026 rich-text types on user-token posts, list files in `files.list`, the 2026-03-03 date for existing installs.

## Sources

Reference (method pages, each also at `<url>.md`):

- Methods index: <https://docs.slack.dev/reference/methods>
- Canvases: <https://docs.slack.dev/reference/methods/canvases.getContent>, <https://docs.slack.dev/reference/methods/canvases.sections.lookup>, <https://docs.slack.dev/reference/methods/canvases.edit>, <https://docs.slack.dev/reference/methods/conversations.canvases.create>, <https://docs.slack.dev/surfaces/canvases>
- Lists: <https://docs.slack.dev/reference/methods/slackLists.items.list>, <https://docs.slack.dev/surfaces/lists>
- Stars and reminders: <https://docs.slack.dev/reference/methods/stars.add>, <https://docs.slack.dev/reference/methods/stars.list>, <https://docs.slack.dev/reference/methods/reminders.add>, <https://docs.slack.dev/changelog/2023-07-its-later-already-for-stars-and-reminders>
- Read state and lists: <https://docs.slack.dev/reference/methods/conversations.mark>, <https://docs.slack.dev/reference/methods/conversations.info>, <https://docs.slack.dev/reference/methods/conversations.list>, <https://docs.slack.dev/reference/methods/users.conversations>, <https://docs.slack.dev/reference/objects/conversation-object>
- Messages: <https://docs.slack.dev/reference/methods/chat.postMessage>, <https://docs.slack.dev/reference/methods/chat.update>, <https://docs.slack.dev/reference/methods/chat.delete>, <https://docs.slack.dev/reference/methods/chat.scheduledMessages.list>
- Search: <https://docs.slack.dev/reference/methods/search.messages>, <https://docs.slack.dev/reference/methods/assistant.search.context>, <https://docs.slack.dev/apis/web-api/real-time-search-api>
- Presence, status, DND: <https://docs.slack.dev/apis/web-api/user-presence-and-status>, <https://docs.slack.dev/reference/methods/users.getPresence>, <https://docs.slack.dev/reference/methods/users.setPresence>, <https://docs.slack.dev/reference/methods/users.profile.set>, <https://docs.slack.dev/reference/methods/dnd.teamInfo>, <https://docs.slack.dev/reference/methods/team.profile.get>, <https://docs.slack.dev/reference/methods/team.preferences.list>
- Files: <https://docs.slack.dev/messaging/working-with-files>, <https://docs.slack.dev/reference/objects/file-object>, <https://docs.slack.dev/reference/methods/files.list>
- Bookmarks and pins: <https://docs.slack.dev/reference/methods/bookmarks.add>, <https://docs.slack.dev/reference/methods/pins.add>
- Slack Connect: <https://docs.slack.dev/apis/slack-connect/using-slack-connect-api-methods>, <https://docs.slack.dev/reference/methods/conversations.inviteShared>, <https://docs.slack.dev/reference/methods/conversations.acceptSharedInvite>
- Admin: <https://docs.slack.dev/reference/methods/admin.conversations.setConversationPrefs>, <https://docs.slack.dev/reference/methods/admin.conversations.convertToPrivate>
- Calls and huddles: <https://docs.slack.dev/apis/web-api/using-the-calls-api>, <https://docs.slack.dev/reference/events/user_huddle_changed>
- Events: <https://docs.slack.dev/apis/events-api>, <https://docs.slack.dev/reference/events> (per event: `presence_change`, `user_typing`, `channel_marked`, `im_marked` are RTM-only), <https://docs.slack.dev/reference/methods/apps.event.authorizations.list>, <https://docs.slack.dev/reference/methods/rtm.connect>
- Work Objects and unfurls: <https://docs.slack.dev/messaging/work-objects-overview>, <https://docs.slack.dev/messaging/unfurling-links-in-messages>
- Shortcuts and slash commands: <https://docs.slack.dev/interactivity/implementing-shortcuts>, <https://docs.slack.dev/interactivity/implementing-slash-commands>
- Workflows: <https://docs.slack.dev/reference/methods/workflows.featured.list>
- Rate limits: <https://docs.slack.dev/apis/web-api/rate-limits>
- Auth: <https://docs.slack.dev/authentication/installing-with-oauth>, <https://docs.slack.dev/authentication/tokens>

Changelog:

- Rate limits for non-Marketplace apps: <https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps>, <https://docs.slack.dev/changelog/2025/06/03/rate-limits-clarity>
- Terms: <https://docs.slack.dev/changelog/2025/05/29/tos-updates>, <https://docs.slack.dev/changelog/2025/10/13/api-terms-update>, <https://docs.slack.dev/changelog/2024/12/10/dev-policy-update>, <https://docs.slack.dev/changelog/2024-04-minor-developer-policy-update>
- Lists API: <https://docs.slack.dev/changelog/2025/09/02/list-api>
- Work Objects: <https://docs.slack.dev/changelog/2025/10/22/work-objects>
- Chat streaming: <https://docs.slack.dev/changelog/2025/10/7/chat-streaming>
- Data Access API and RTS: <https://docs.slack.dev/changelog/2025/01/30/data-access-api>, <https://docs.slack.dev/changelog/2026/02/17/slack-mcp>
- Delayed events: <https://docs.slack.dev/changelog/2026/02/05/retry-events-feature>
- Rich text additions: <https://docs.slack.dev/changelog/2026/03/06/block-kit-rich-text>
- Optional scopes: <https://docs.slack.dev/changelog/2026/03/16/optional-scopes>
- PKCE: <https://docs.slack.dev/changelog/2026/03/30/pkce>
- `USLACK` system user: <https://docs.slack.dev/changelog/2026/06/17/system-notifications>
- Agent messaging: <https://docs.slack.dev/changelog/2026/06/30/agent-messages-tab>, <https://docs.slack.dev/changelog/2026/08/20/agent-updates>, <https://docs.slack.dev/changelog/2026/07/02/app-context>
- Notification text: <https://docs.slack.dev/changelog/2026/07/13/notification-changes>
- Slack Code: <https://docs.slack.dev/changelog/2026/08/20/slack-code>, <https://docs.slack.dev/changelog/2026/10/07/slack-code-for-devs>
- Marketplace installs: <https://docs.slack.dev/changelog/2025/07/08/slack-marketplace>, <https://docs.slack.dev/changelog/2026/09/01/slack-marketplace-install-requirement>
- files.upload sunset: <https://docs.slack.dev/changelog/2024-04-a-better-way-to-upload-files-is-here-to-stay>, <https://docs.slack.dev/changelog/2025/03/17/files-upload-extension>

Policy:

- API Terms (effective 10 October 2025): <https://slack.com/terms-of-service/api>
- Developer Policy: <https://docs.slack.dev/developer-policy>
- Marketplace guidelines: <https://docs.slack.dev/slack-marketplace/slack-marketplace-app-guidelines-and-requirements>
- Marketplace review guide: <https://docs.slack.dev/slack-marketplace/slack-marketplace-review-guide>
