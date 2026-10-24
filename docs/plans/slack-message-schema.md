# Slack message schema (as received)

Reference for parsing Slack messages we read via `conversations.history` / `conversations.replies` and the Events API `message` event. Source: docs.slack.dev, pulled 2026-10-24 (every page is also served as markdown at `<url>.md`).

Conventions:
- "undocumented" = docs.slack.dev doesn't say. Don't assume.
- "SDK type" = field appears in `@slack/types` / `@slack/web-api` response types (published on docs.slack.dev under `tools/node-slack-sdk/reference`, generated from real API responses) but not in the prose reference. Treat as observed-in-the-wild, optional, not contractual.
- No block or element page is marked beta, preview or limited availability. The docs carry no release-stage markers at all, so newer blocks look GA on paper. Surface lists come from each page's `available_in_surfaces` frontmatter.

---

## 1. Message envelope

Sources:
- https://docs.slack.dev/reference/events/message
- https://docs.slack.dev/reference/methods/conversations.history
- https://docs.slack.dev/reference/methods/conversations.replies
- https://docs.slack.dev/messaging/retrieving-messages
- https://docs.slack.dev/reference/events/message/bot_message
- https://docs.slack.dev/reference/methods/bots.info
- https://docs.slack.dev/reference/methods/chat.postMessage (authorship section)
- https://docs.slack.dev/messaging/message-metadata
- https://docs.slack.dev/apis/slack-connect
- SDK types: https://docs.slack.dev/tools/node-slack-sdk/reference/types/interfaces/genericmessageevent, botmessageevent, messagechangedevent, messagedeletedevent, threadbroadcastmessageevent; `ConversationsHistoryResponse.ts` `MessageElement` in slackapi/node-slack-sdk

### 1a. Events API wrapper (outer)

| Field | Type | Notes |
|---|---|---|
| `token` | string | Deprecated verification token |
| `team_id` | string | Slack Connect: workspace the event came from; equals first `authorizations[]` entry |
| `api_app_id` | string | |
| `event` | object | The message (1b) |
| `type` | `"event_callback"` | |
| `authorizations` | `{team_id, user_id, is_bot, is_enterprise_install}[]` | |
| `event_id` | string | |
| `event_time` | int | |

Subscriptions: `message.channels` (public), `message.groups` (private), `message.im`, `message.mpim`, plus `message.app_home`. They all deliver `type: "message"`. "Not all message subtypes are deliverable in the Events API."

### 1b. Message object fields

Applies to both history items and `event`. Event-only fields are marked.

| Field | Type | When present | Doc status |
|---|---|---|---|
| `type` | `"message"` | always | documented |
| `subtype` | string | non-plain messages (see 1d). Absent on normal user messages | documented |
| `ts` | string | always. Per-channel unique message ID, looks like epoch.micro | documented |
| `channel` | string | event only. History items omit it | documented (event) |
| `channel_type` | `channel` \| `group` \| `im` \| `mpim` \| `app_home` | event only | documented (event example) / SDK type |
| `event_ts` | string | event only | documented |
| `user` | string | human author. Also present on many bot posts (bot user ID). Absent on classic `bot_message` | documented |
| `bot_id` | string | message posted by a bot/app (`B…`) | documented |
| `app_id` | string | app-posted messages (shown in metadata history example) | partially documented (example only) |
| `bot_profile` | object (1c) | modern (GBP) app posts. Docs: "detect if a message was sent by a bot by the presence of `bot_id` and `bot_profile`" | shape undocumented in prose; SDK type |
| `username` | string | `bot_message` / custom-authorship posts. Overrides bot default name | documented |
| `icons` | object (1c) | `bot_message` / custom-authorship posts. Overrides bot default icon | documented as "icons"; shape SDK type |
| `text` | string | usually present. mrkdwn (section 5). With blocks it's the fallback. May be `""` | documented |
| `blocks` | Block[] | Block Kit content. User-composed messages always carry a `rich_text` block | documented |
| `attachments` | Attachment[] | legacy attachments, unfurls, message shares (section 4) | documented |
| `files` | File[] | files shared in message. See https://docs.slack.dev/reference/objects/file-object | documented |
| `upload` | bool | file share happened at upload time | documented (file_share) |
| `display_as_bot` | bool | file messages | documented (file_share example) |
| `x_files` | string[] | file messages | SDK type only |
| `thread_ts` | string | in a thread. `thread_ts == ts` means parent. Parent keeps `thread_ts` even after all replies are deleted | documented |
| `parent_user_id` | string | thread replies | documented (replies example) |
| `reply_count` | int | thread parent | documented |
| `reply_users` | string[] | thread parent, max 5. "sometimes contains bot IDs rather than user IDs" | documented |
| `reply_users_count` | int | thread parent | documented |
| `latest_reply` | string (ts) | thread parent | documented |
| `replies` | `{user, ts}[]` | deprecated (removed Oct 2019 per docs). Still in `message_replied` example | deprecated |
| `subscribed` | bool | thread parent, from `conversations.replies` | documented (example) |
| `last_read` | string (ts) | thread parent, from `conversations.replies` | documented (example) |
| `unread_count` | int | thread parent, from `conversations.replies` | documented (example) |
| `is_locked` | bool | thread parent | documented (thread_broadcast root) |
| `root` | Message | `thread_broadcast` only: modified copy of the thread parent | documented |
| `edited` | `{user: string, ts: string}` | message was edited. Original text not available | documented |
| `reactions` | `{name, count, users[]}[]` | has reactions. `users` may be truncated (limit unspecified), `count` is the true total. The caller is always in `users` if they reacted. SDK adds optional `url` | documented |
| `is_starred` | bool | only when the calling user starred it | documented |
| `pinned_to` | string[] | channel IDs it's pinned in | documented |
| `metadata` | `{event_type: string, event_payload: object}` | history: only with `include_all_metadata=true`. In `message` events: undocumented | documented (history) |
| `team` | string | user's team ID (examples) | documented by example only |
| `user_team` | string | undocumented for messages (only documented on file objects) | undocumented |
| `source_team` | string | undocumented for messages (only documented on file objects) | undocumented |
| `client_msg_id` | string (UUID) | messages sent from Slack clients by humans | documented by example only (thread_broadcast) |
| `hidden` | `true` | hidden subtypes (`message_changed`, `message_deleted`, `message_replied`). Never returned by history | documented |
| `deleted_ts` | string | `message_deleted` | documented |
| `message` / `previous_message` | Message | `message_changed` (both). `message_deleted` has `previous_message` (SDK type) | `message` documented; `previous_message` SDK type + assistant_app_thread example |
| `app_context` | `{entities: [{type, value, team_id?}]}` | event only, if app subscribes to `app_context_changed` | documented |
| `assistant_app_thread` | `{title, title_blocks[], artifacts[]}` | subtype `assistant_app_thread` | documented by example |
| `streaming_state` | `in_progress` \| `completed` \| `errored` | bot messages being streamed (`chat.startStream`) | SDK type only |
| `language` | `{locale, is_reliable}` | auto language detection. Docs: `message_changed` can fire just for this | SDK type; event behavior documented |
| `agent_session` | object | agent messages | SDK type only |
| `inviter` | string | `channel_join` | documented |
| `topic` / `purpose` / `name` / `old_name` | string | `channel_topic` / `channel_purpose` / `channel_name` | documented |

History response wrapper fields: `ok`, `messages[]`, `has_more`, `pin_count`, `response_metadata.next_cursor`, `latest` (when passed), `is_limited` (free-plan message limit reached).

History facts:
- `limit` max 999, default 100. Docs recommend ≤200.
- Newest first. `conversations.replies` returns oldest first: parent, then replies.
- Hidden subtypes are never returned.
- Tier 3 per the docs.
- Error list mentions `metadata_keys_to_include`, but that's not a documented argument.

### 1c. `bot_profile` and `icons`

`bot_profile` (SDK `common/bot-profile.ts`. Prose docs never define it):

| Field | Type |
|---|---|
| `id` | string (`B…`) |
| `name` | string |
| `app_id` | string |
| `team_id` | string |
| `user_id` | string (response type only) |
| `icons` | `{image_36, image_48, image_72}` (string URLs. Typed as an open map) |
| `updated` | int (epoch) |
| `deleted` | bool |

`bots.info` returns the same object: `{id, deleted, name, updated, app_id, user_id, icons{image_36,image_48,image_72}}`. Requires `users:read`. The `team_id` arg is only needed for org tokens.

`icons` on the message (override): typed as an open map in the SDK. The response type lists `emoji`, `image_36`, `image_48`, `image_64`, `image_72`. Docs only say "if present, these override the default username or icon for this bot". The `bot_message` example shows `"icons": {}`.

Overrides are set at post time:
- `username` sets the name.
- `icon_url` sets the image.
- `icon_emoji` sets the icon as an emoji and overrides `icon_url`.
- These need the `chat:write.customize` scope.
- Messages posted with a custom identity can't be deleted by the posting app via `chat.delete`.

Display precedence we should apply: `username` / `icons` → `bot_profile` → `bots.info`. Docs only say the overrides win. The rest of the order is our choice.

### 1d. Subtypes

Source: https://docs.slack.dev/reference/events/message (table) and `/reference/events/message/<subtype>`. "Events" means listed as compatible with the Events API.

| Subtype | Key extra fields | Events API | Notes |
|---|---|---|---|
| (none) | normal message | yes | |
| `bot_message` | `bot_id`, `username?`, `icons?`, no `user` (classic) | yes | Docs: classic apps emit this. GBP apps post *without* this subtype but with `bot_id` + `bot_profile`. `chat.postMessage` response example still shows `subtype: bot_message` |
| `me_message` | `user`, `text` | yes | `/me` |
| `message_changed` | `hidden`, `message` (new full message), `previous_message` | yes | Replace by `message.ts` in `channel`. Docs say it's sent "when a message … is edited using `chat.update`". Also fires for language detection |
| `message_deleted` | `hidden`, `deleted_ts`, `previous_message` (SDK) | yes | Remove by `deleted_ts`. Any message type can be deleted. Thread replies survive with a placeholder parent |
| `message_replied` | `hidden`, `message` (parent with `reply_count`, `replies`) | yes | **Bug documented:** Events API omits `subtype` on this. Detect replies by `thread_ts != ts` |
| `thread_broadcast` | `thread_ts`, `root`, `blocks`, `client_msg_id` | yes | "Also send to channel" reply. "The reference cannot contain attachments or message buttons" |
| `reply_broadcast` | | | No longer served, replaced by `thread_broadcast` |
| `file_share` | `files[]`, `upload`, `display_as_bot` | yes | Page says both "This event is no longer served" and "In the Events API, subscriptions and deliveries will continue". Contradictory. Slack Connect files arrive as `{id, mode:"file_access", file_access:"check_file_info"}` and need `files.info` |
| `assistant_app_thread` | `assistant_app_thread{title,title_blocks,artifacts}` | yes | Seen inside `message_changed` |
| `channel_join` / `group_join` | `user`, `inviter?` | yes | Can't be threaded |
| `channel_leave` / `group_leave` | `user` | yes | |
| `channel_topic` / `group_topic` | `topic` | yes | |
| `channel_purpose` / `group_purpose` | `purpose` | yes | |
| `channel_name` / `group_name` | `old_name`, `name` | yes | |
| `channel_archive` | `user` | yes | |
| `group_archive` | `user`, `members` | RTM only | |
| `channel_unarchive` / `group_unarchive` | `user` | RTM only | |
| `channel_convert_to_private` / `_public` | `user` | yes | |
| `channel_posting_permissions` | `user` | yes | |
| `pinned_item` / `unpinned_item` | `item_type`, `item` | yes | |
| `reminder_add` | `user`, `team` | yes | |
| `document_mention` | `document_mention{file_id, section_id, mentioning_user_ids}`, `blocks` | yes | Bot mentioned in a canvas |
| `ekm_access_denied` | `text` (placeholder) | yes | Content redacted by EKM |
| `file_comment`, `file_mention` | | | No longer served |

---

## 2. Blocks

Index: https://docs.slack.dev/reference/block-kit/blocks. Each block is at `/reference/block-kit/blocks/<name>-block`.

Limits: 50 blocks per message, 100 per modal or Home tab.

Every block takes an optional `block_id` (string, max 255). Slack generates one if it's omitted. It should change on each message update.

Surfaces: M = message, Mo = modal, H = Home tab.

| Block (`type`) | Surfaces | Fields (R = required, O = optional) | Limits / notes |
|---|---|---|---|
| `actions` | M Mo H | `elements` R: button, checkboxes, datepicker, datetimepicker, multi-selects, overflow, radio_buttons, rich_text_input, selects, timepicker, workflow_button | ≤25 elements |
| `alert` | **Mo only** | `text` R (text object, plain or mrkdwn, ≤200). `level` O: `default` \| `info` \| `warning` \| `error` \| `success` | "currently only supported in modals". Should never appear in messages |
| `card` | M Mo H | `hero_image` O (image element, url ≤3000, alt ≤2000). `icon` O (image element). `slack_icon` O (slack icon object, mutually exclusive with `icon`). `title` O (≤150). `subtitle` O (≤150). `body` O (≤200). `subtext` O (≤200). `actions` O (buttons, ≤3) | At least one of `hero_image` / `title` / `actions` / `body`. Docs type `title` / `subtitle` / `body` / `subtext` as "String", but the examples use text objects (`{type:"mrkdwn",text}`). **Unclear: accept both.** `actions` is typed "Actions block" but the example is a raw array of buttons. Danger buttons align left, primary furthest right |
| `carousel` | M H | `elements` R: card blocks, 1–10 | |
| `container` | M H | `child_blocks` R (≤10: actions, context, divider, file, header, image, input, rich_text, section, table, video). `title` (plain_text, ≤150) or `rich_text_title` (rich_text block, wins if both): one required. `subtitle` O (text obj, ≤150). `width` O: `narrow` \| `standard` (default) \| `wide` \| `full`. `icon` O (image element). `is_collapsible` O. `default_collapsed` O. `has_header_divider` O (only when not collapsible) | Nested blocks: we must recurse |
| `context` | M Mo H | `elements` R: image elements + text objects | ≤10 items |
| `context_actions` | M | `elements` R: `feedback_buttons`, `icon_button` | ≤5 items |
| `data_table` | M H | `rows` R (array of row arrays). `caption` R (string). `page_size` O (1–100, default 5). `row_header_column_index` O (default 0) | Cells: `rich_text` \| `raw_text{text}` \| `raw_number{value, text}` \| `action_cell{element: button, fallback?: raw_text\|raw_number}`. Row 0 is the header (no rich_text). 2–201 rows, 1–20 cols, all rows equal length. ≤20,000 chars per table and per message. Numeric sort when a column is all `raw_number`. Copies of shared messages get disabled buttons. Field table lists `caption` as Required, out of order. Not in the SDK `KnownBlock` |
| `data_visualization` | M H | `title` R (≤50). `chart` R: `{type:"pie", segments[{label≤20, value>0}] 1–12}` or `{type:"bar"\|"area"\|"line", series[{name≤20 unique, data[{label≤20, value}] 1–20}] 1–12, axis_config{categories[≤20 chars] R, x_label? ≤50, y_label? ≤50}}` | ≤2 per message. Every series must have one point per category. **Missing from SDK `KnownBlock` union**, so it's newer than the SDK |
| `divider` | M Mo H | none | |
| `file` | M | `external_id` R. `source` R (always `remote`) | Can't be posted. Only appears in retrieved messages with remote files. Doesn't say which file to render. Resolve via `files.remote.info` (our inference) |
| `header` | M Mo H | `text` R (plain_text, ≤150). `level` O (int 1–4 = H1–H4) | `level` is new |
| `image` | M Mo H | `alt_text` R (≤2000). `image_url` (≤3000) or `slack_file`: one required. `title` O (plain_text, ≤2000) | png/jpg/jpeg/gif |
| `input` | M Mo H | `label` R (plain_text, ≤2000). `element` R. `dispatch_action` O. `hint` O (plain_text, ≤2000). `optional` O | Input element list in section 3 |
| `markdown` | M | `text` R (standard Markdown, ≤12,000 cumulative per payload). `block_id` ignored, not retained | **Standard Markdown, not mrkdwn**: `**bold**`, `*italic*`, `~~strike~~`, `[t](url)`, `#` headers (all same size), lists, task lists, tables, `---`, fenced code with language, `![alt](url)` becomes a link. "Passing a single block may result in multiple blocks after translation." Whether history returns the `markdown` block or the translated blocks is **undocumented** |
| `plan` | M | `title` R (plain string). `tasks` R (≤50 task cards, unique `task_id`) | Docs: tasks are "task-like objects without a type". Example tasks omit `type`. Agent streaming (`task_display_mode: plan`) |
| `rich_text` | M Mo H | `elements` R: `rich_text_section` \| `rich_text_list` \| `rich_text_quote` \| `rich_text_preformatted` | Output of the Slack composer: **all human messages carry it**. Can be deeply nested. Sub-elements in section 3b |
| `section` | M Mo H | `text` preferred (text obj, 1–3000). `fields` (text obj[], ≤10, each ≤2000, 2-column): one of `text` / `fields` required. `accessory` O: button, checkboxes, datepicker, image, multi-selects, overflow, radio_buttons, selects, timepicker, workflow_button. `expand` O (bool, suppress "see more") | |
| `table` | M H | `rows` R (≤100 rows × ≤20 cells. Cells `rich_text` \| `raw_text` \| `raw_number`). `column_settings` O (≤20: `{align: left\|center\|right, is_wrapped: bool}` or `null` to skip) | ≤10,000 chars per table and per message. No `action_cell`. Can be in `attachments` too. No header-row rule stated (example uses row 0 as header) |
| `task_card` | M | `task_id` R. `title` R (plain string). `status` R: `in_progress` \| `complete` \| `error`. `details` O (rich_text). `output` O (rich_text). `sources` O (url source elements). `icon` O ("Icon", shape **undocumented**). `hide_title` O | |
| `video` | M Mo H | `alt_text` R. `title` R (plain_text, <200). `thumbnail_url` R. `video_url` R (https, in app unfurl domains, iframe-embeddable). `title_url` preferred (https). `description` preferred (plain_text, <200). `author_name` O (<50). `provider_name` O. `provider_icon_url` O | App-only (`links.embed:write`). Appears in unfurls |

---

## 3. Block elements and composition objects

Index: https://docs.slack.dev/reference/block-kit/block-elements. Each element is at `/block-elements/<name>-element`.

### 3a. Interactive and display elements

`action_id`: string, ≤255, unique within its block. Optional unless stated.

| Element (`type`) | Used in | Fields | Notes |
|---|---|---|---|
| `button` | section, actions, data_table, card | `text` R (plain_text, ≤75, truncates ~30). `action_id`. `url` (≤3000). `value` (≤2000). `style`: `primary` \| `danger` (omit = default). `confirm`. `accessibility_label` (≤75). `agent_prompt` (≤4000, sent to Slackbot). `agent_prompt_display`. `visible_to_user_ids` (string[]) | `url` buttons still send a payload that must be acked. `visible_to_user_ids`: render only for listed users. **We must honour it** |
| `checkboxes` | section, actions, input | `options` R (≤10, mrkdwn allowed). `initial_options`. `confirm`. `focus_on_load`. `visible_to_user_ids` | |
| `datepicker` | section, actions, input | `initial_date` (`YYYY-MM-DD`). `confirm`. `focus_on_load`. `placeholder` (plain_text, ≤150) | |
| `datetimepicker` | actions, input (M, Mo) | `initial_date_time` (int epoch s). `confirm`. `focus_on_load` | |
| `timepicker` | section, actions, input | `initial_time` (`HH:mm`). `confirm`. `focus_on_load`. `placeholder` (≤150). `timezone` (IANA) | |
| `static_select` / `multi_static_select` | section, actions, input | `options` (≤100) or `option_groups` (≤100). `initial_option` / `initial_options`. `confirm`. `focus_on_load`. `placeholder` (≤150). multi: `max_selected_items` (≥1) | |
| `external_select` / `multi_external_select` | same | `initial_option(s)`. `min_query_length` (default 3). `confirm`. `focus_on_load`. `placeholder`. multi: `max_selected_items` | Options come from the owning app's Options Load URL. **We can't populate these** |
| `users_select` / `multi_users_select` | same | `initial_user` / `initial_users[]`. `confirm`. `focus_on_load`. `placeholder`. multi: `max_selected_items` | |
| `conversations_select` / `multi_conversations_select` | same | `initial_conversation(s)`. `default_to_current_conversation`. `filter`. `confirm`. `focus_on_load`. `placeholder`. single: `response_url_enabled` (modal input only). multi: `max_selected_items` | |
| `channels_select` / `multi_channels_select` | same | `initial_channel(s)`. `confirm`. `focus_on_load`. `placeholder`. single: `response_url_enabled`. multi: `max_selected_items` | |
| `overflow` | section, actions | `options` R (≤5, may carry `url`). `confirm` | Renders "…" |
| `radio_buttons` | section, actions, input | `options` R (≤10). `initial_option`. `confirm`. `focus_on_load` | |
| `plain_text_input` | input | `initial_value`. `multiline`. `min_length` (0–3000). `max_length` (1–3000). `dispatch_action_config`. `focus_on_load`. `placeholder` | |
| `email_text_input`, `url_text_input` | input (Mo) | `initial_value`. `dispatch_action_config`. `focus_on_load`. `placeholder` | |
| `number_input` | input (Mo) | `is_decimal_allowed` R. `initial_value`, `min_value`, `max_value` (strings). `dispatch_action_config`. `focus_on_load`. `placeholder` | |
| `file_input` | input (Mo) | `filetypes[]`. `max_files` (1–10, default 10) | 100MB limit |
| `rich_text_input` | input, table (Mo H) | `action_id` **R**. `initial_value` (rich_text). `dispatch_action_config`. `focus_on_load`. `placeholder`. `min_lines` / `max_lines` (1–100, default max 8) | |
| `workflow_button` | section, actions (M) | `text` R (plain_text, ≤75). `workflow` R. `action_id` **R**. `style`. `accessibility_label` | Runs a link trigger |
| `feedback_buttons` | context_actions (M) | `positive_button` R, `negative_button` R (each `{text R plain_text ≤75, value R ≤2000, accessibility_label?}`). `action_id` | |
| `icon_button` | context_actions (M) | `icon` R (only `trash` exists). `text` R (plain_text). `action_id`. `value` (≤2000). `confirm`. `accessibility_label`. `visible_to_user_ids` | |
| `image` | section accessory, context, card | `alt_text` R. `image_url` (≤3000) or `slack_file`: one required | |
| `url` (URL source) | task_card `sources` | `url` R. `text` R | |

### 3b. Rich text

Container sub-elements. These are the only children of `rich_text.elements`.

| `type` | Fields |
|---|---|
| `rich_text_section` | `elements` R: inline elements |
| `rich_text_list` | `style` R (`bullet` \| `ordered`). `elements` R (rich_text_section[]). `indent` O (number). `offset` O (number: ordered start = offset+1). `border` O (number) |
| `rich_text_quote` | `elements` R: inline elements. `border` O |
| `rich_text_preformatted` | `elements` R: `text` / `link` only. `border` O. `language` O (syntax highlight, e.g. `python`) |

Nested lists are flat siblings with increasing `indent`. Docs give no tree form.

Inline elements (inside section, list items and quote). `style` = optional object of booleans.

| `type` | Fields | `style` keys |
|---|---|---|
| `text` | `text` R | bold, italic, strike, **code**, highlight, client_highlight, underline, unlink |
| `link` | `url` R. `text` O (default url). `unsafe`, `from_llm`, `is_slack_url`, `truncated` (bool) | bold, italic, strike, highlight, client_highlight, underline, unlink |
| `user` | `user_id` R. `from_llm` | same |
| `usergroup` | `usergroup_id` R | same |
| `channel` | `channel_id` R. `tab_id`. `from_llm` | same |
| `team` | `team_id` R | same |
| `broadcast` | `range` R: `here` \| `channel` \| `everyone` | same |
| `emoji` | `name` R (e.g. `wave` or `wave::skin-tone-2`). `unicode` O (hex codepoint string) | none documented |
| `date` | `timestamp` R (epoch s). `format` R (tokens below). `timezone`, `url`, `fallback` | bold, italic, strike, highlight, client_highlight, underline (no unlink) |
| `color` | `value` R (hex) | no unlink |
| `file` | `file_id` R. `text`, `url`, `is_skill_invocation` | no unlink |
| `canvas` | `file_id` R. `label`, `hide_title`, `section_id`, `text`, `url`, `is_skill_invocation` | with unlink |
| `canvas_user_mention` | `user_id` R. `thread_id` | with unlink |
| `canvas_message_unfurl` | `root_message_ts` R. `root_message_channel` R | no unlink |
| `message_mention` | `channel_id` R. `message_ts` R. `author_id`, `thread_ts`, `text`, `url` | with unlink |
| `list_record` | `file_id` R. `record_id`, `view_id`, `text`, `url` | with unlink |
| `workflow_mention` | `workflow_id` R. `function_trigger_id` R. `text` R. `url`, `channel_id`, `ts` | with unlink |
| `work_object_mention` | `entity_id` R. `app_id` R. `text` R. `url` R. `icon_url`, `full_size_preview_enabled`, `product_name` | with unlink |
| `attachment_mention` | `url` R. `text`, `app_id`, `entity_id`, `icon_url`, `channel_id`, `ts`, `full_size_preview_enabled`, `icon_name`, `reference_object_type`, `product_name` | with unlink |
| `salesforce_data_field` | `salesforce_record_id` R. `salesforce_field_label`, `salesforce_field_api_name`, `salesforce_include_field_label` | with unlink |
| `tag` | `text` R. `color` O: gray, brown, purple, indigo, blue, green, yellow, orange, red | with unlink |
| `citation` | `url` R. `text` R. `index` R (number). `details` R (below). `from_llm`, `is_slack_url` | none |

Citation `details` by `citation_type`:
- `file{descriptor, file_id}`
- `external{app_name, app_icon_url}`
- `web{display_name, title, snippet}`
- `message{channel, message_ts}`
- `memory{memory_id}`

Date `format` tokens:
- `{day_divider_pretty}`
- `{date_num}`, `{date_slash}`
- `{date_long}`, `{date_long_full}`, `{date_long_pretty}`
- `{date}`, `{date_pretty}`
- `{date_short}`, `{date_short_pretty}`
- `{time}`, `{time_secs}`
- `{ago}`

### 3c. Composition objects

Index: https://docs.slack.dev/reference/block-kit/composition-objects

| Object | Fields | Notes |
|---|---|---|
| text | `type` R (`plain_text` \| `mrkdwn`). `text` R (1–3000). `emoji` O (plain_text only). `verbatim` O (mrkdwn only. Default false = auto-link URLs/channels/mentions) | |
| option | `text` R (text obj ≤75. plain_text except checkboxes/radios allow mrkdwn). `value` R (≤150). `description` O (≤75). `url` O (overflow only, ≤3000. Still sends a payload) | |
| option_group | `label` R (plain_text ≤75). `options` R (≤100) | ≤100 groups |
| confirm | `title` R (plain_text ≤100). `text` R (plain_text ≤300). `confirm` R (plain_text ≤30). `deny` R (plain_text ≤30). `style` O (`primary` default \| `danger`) | |
| conversation filter | `include` O (`im` \| `mpim` \| `private` \| `public`, non-empty). `exclude_external_shared_channels` O. `exclude_bot_users` O | At least one field |
| dispatch_action_config | `trigger_actions_on` O: `on_enter_pressed` \| `on_character_entered` | |
| slack_file | `url` (url_private or permalink) or `id`. **Exactly one: both = rejected** | Images only (png/jpg/jpeg/gif). We'll need an authed fetch to render |
| slack_icon | `type` R (`icon`). `name` R: archive, book, bookmark, bot, bug, calendar, call, caret-left, caret-right, check, clipboard, code, comment, compass, copy, cube, download, edit, email, eye-closed, eye-open, file, flag, folder, gear, globe, heart, help, image, info, key, lightbulb, link, map, mobile, new-window, pin, plus, refine, refresh, rocket, save, screen, share, sparkle, star, star-filled, tag, thumbs-down, thumbs-up, trash, upload, user, warning | Card block only |
| workflow | `trigger` R | |
| trigger | `url` R (link trigger URL). `customizable_input_parameters` O (`{name, value}[]`) | |

Button styles:
- `primary`: docs say green outline + green text.
- `danger`: red outline + red text.
- Omitted: default.
- Confirm dialog `style` describes filled backgrounds on desktop instead.

---

## 4. Legacy attachments

Sources:
- https://docs.slack.dev/legacy/legacy-messaging/legacy-secondary-message-attachments
- https://docs.slack.dev/legacy/legacy-messaging/legacy-interactive-message-field-guide
- https://docs.slack.dev/messaging/unfurling-links-in-messages
- SDK `Attachment` in `ConversationsHistoryResponse.ts`

Documented fields:

| Field | Type | Notes |
|---|---|---|
| `blocks` | Block[] | Block Kit inside an attachment. Recommended path |
| `color` | string | `good` \| `warning` \| `danger` \| hex (`#439FE0`). Left border, default grey |
| `fallback` | string | Plain summary. One of `fallback` / `text` is required if no `blocks` |
| `pretext` | string | Above the attachment. mrkdwn if listed in `mrkdwn_in` |
| `author_name` | string | Small text |
| `author_link` | url | Needs `author_name` |
| `author_icon` | url | 16×16. Needs `author_name` |
| `title` | string | |
| `title_link` | url | |
| `text` | string | mrkdwn if in `mrkdwn_in`. Collapses at 700+ chars or 5+ line breaks ("Show more…") |
| `fields` | `{title: string (no markup), value: string, short: bool (default false)}[]` | `short` = side by side |
| `image_url` | url | GIF/JPEG/PNG/BMP. Max 360w / 500h. Can't combine with `thumb_url` |
| `thumb_url` | url | Right side, scaled to 75px, <500KB |
| `footer` | string | ≤300 chars |
| `footer_icon` | url | 16×16. Needs `footer` |
| `ts` | int (epoch) | Shown in footer. Docs say integer, but history may return a string (SDK types it `string`) |
| `mrkdwn_in` | string[] | Field names to parse as mrkdwn (`pretext`, `text`, `fields`). Otherwise those fields are plain |
| `callback_id` | string | Legacy interactive attachments |
| `attachment_type` | string | `default` |
| `actions` | Action[] | Legacy buttons/menus, ≤5 per attachment |
| `id` | int | Present in retrieved messages (history example. Undocumented as a field) |

Legacy `actions[]`:

| Field | Type | Notes |
|---|---|---|
| `name` | string | R |
| `text` | string | R |
| `type` | `button` \| `select` | R |
| `value` | string | ≤2000 |
| `style` | `default` \| `primary` \| `danger` | |
| `confirm` | `{title, text, ok_text, dismiss_text}` | |
| `options` | `{text, value, description}[]` | ≤100 |
| `option_groups` | | |
| `data_source` | `static` \| `users` \| `channels` \| `conversations` \| `external` | |
| `selected_options` | | |
| `min_query_length` | | |
| `url` | | SDK type |

Clicks post `type: interactive_message` to the posting app.

Limits: "never ever send more than 20 attachments".

Unfurl and share attachments. These fields appear only in SDK types and examples. The reference docs have **no field table** for them:

| Field | Type | Meaning (inferred from name/SDK) |
|---|---|---|
| `from_url` / `original_url` | string | URL that was unfurled |
| `service_name` / `service_icon` / `service_url` | string | Classic unfurl site (`service_name` in history example) |
| `thumb_width` / `thumb_height` | int | In history example |
| `image_width` / `image_height` / `image_bytes` | int | SDK |
| `video_html` / `video_html_width` / `video_html_height` / `video_url` | | SDK |
| `is_app_unfurl` | bool | App unfurl (documented on interaction payload `container` and `app_unfurl`) |
| `app_unfurl_url` | string | Documented on interaction payload `app_unfurl` |
| `app_id` / `bot_id` / `bot_team_id` | string | SDK |
| `is_msg_unfurl` / `is_reply_unfurl` / `is_thread_root_unfurl` | bool | Slack message permalink unfurls (SDK) |
| `is_share` | bool | Not in SDK either. Undocumented |
| `msg_subtype`, `channel_id`, `channel_name`, `channel_team`, `author_id`, `author_subname`, `message_blocks[]` | | Message-share/permalink unfurl content (SDK) |
| `hide_border`, `hide_color`, `indent` | bool | SDK |
| `preview` | object | SDK |
| `files`, `file_id`, `filename`, `mimetype`, `size`, `is_file_attachment` | | SDK |
| `list`, `list_record`, `list_view` … | | Slack Lists (SDK) |

Unfurl facts (documented):
- App unfurls come from `chat.unfurl` with `unfurls: {url: {blocks}}`.
- Classic unfurls come from OpenGraph/Twitter cards.
- A link whose label equals the URL minus protocol is never unfurled.
- `link_shared` never fires for app-posted messages.
- When unfurls are added after posting, the message is updated. Whether that surfaces as `message_changed` is **undocumented**. Treat attachments as mutable.

---

## 5. mrkdwn we must parse

Source: https://docs.slack.dev/messaging/formatting-message-text

Applies to `text`, mrkdwn text objects, and attachment fields listed in `mrkdwn_in`. **Not** the `markdown` block, which is standard Markdown (section 2).

| Syntax (as retrieved) | Meaning |
|---|---|
| `<@U123>` / `<@W123>` | User mention. Docs' parse rule covers `@U` and `@W`. A `\|label` suffix also appears in practice (e.g. channel_join text `<@U123\|bobby>`) |
| `<#C123>` or `<#C123\|name>` | Channel link. Private channels the viewer can't access show "private channel" |
| `<!subteam^S123>` | User group. Retrieved form may carry `\|@handle`: undocumented, accept it |
| `<!here>` `<!channel>` `<!everyone>` | Special mentions. Optional `\|label` undocumented, accept it |
| `<!date^EPOCH^TOKENS[^LINK]\|fallback>` | Localised date. Tokens: `{date_num}` `{date}` `{date_short}` `{date_long}` `{date_pretty}` `{date_short_pretty}` `{date_long_pretty}` `{time}` `{time_secs}` `{ago}`. Year dropped if within 6 months. Returned verbatim in history |
| `<https://x>` | Auto-linked URL (server rewrites bare URLs to this) |
| `<https://x\|label>` | Labelled link. Bare URLs may come back as `<url\|url>` |
| `<mailto:a@b\|label>` | Email link |
| `*bold*` `_italic_` `~strike~` | Styles |
| `` `code` `` | Inline code. No formatting inside |
| ```` ```pre``` ```` | Code block, multi-line |
| `>` at line start | Block quote, per line |
| `\n` | Line break |
| `- item` | No list syntax. Plain text |
| `:name:` | Emoji. Unicode emoji are converted to colon form on publish. Names come from iamcal/emoji-data. Skin tone in text: undocumented; the rich-text emoji element uses `name::skin-tone-N`, so expect `:wave::skin-tone-2:` |
| `&amp;` `&lt;` `&gt;` | Only these three are escaped. Decode after tokenising `<…>` |

Docs' parse order: find `<(.*?)>`. Then:
1. `#C` = channel.
2. `@U` / `@W` = user.
3. `!subteam` = group.
4. Other `!` = special.
5. Anything else = URL.

Slack's documented size facts:
- `text` is truncated over 40,000 chars.
- 4,000 recommended.
- `chat.postEphemeral` says ≤4,000 bytes.

---

## 6. Interaction facts for a non-owning client

Sources:
- https://docs.slack.dev/interactivity/handling-user-interaction
- https://docs.slack.dev/reference/interaction-payloads/block_actions-payload
- https://docs.slack.dev/authentication/verifying-requests-from-slack
- https://docs.slack.dev/reference/methods/chat.update
- https://docs.slack.dev/messaging/modifying-messages
- https://docs.slack.dev/reference/methods/chat.postephemeral
- https://docs.slack.dev/messaging (ephemeral section)
- https://docs.slack.dev/messaging/unfurling-links-in-messages

| Topic | Fact |
|---|---|
| Who gets a click | Payload is POSTed (form-encoded, `payload=` JSON) to the **owning app's** Interactivity Request URL, or over its Socket Mode connection. The request is signed with that app's signing secret (`X-Slack-Signature`, `v0:` HMAC-SHA256, 5-min timestamp window). A third-party client can't trigger or forge another app's `block_actions`. We can only render and deep-link to Slack |
| Payload contents | `type` (`block_actions`, or `interactive_message` for legacy attachments), `trigger_id`, `user`, `team`, `container`, `api_app_id`, `actions[{block_id, action_id, …}]`, `response_url` (message source), `message` (absent for unfurls, replaced by `app_unfurl{id, blocks, app_unfurl_url, is_app_unfurl}`) |
| URL buttons / overflow `url` options | Client opens the URL directly, and the owning app **still** gets a payload it must ack in 3s. We can open the URL ourselves but the app won't be notified. The docs don't say whether a missing ack shows an error for url buttons |
| Ack | HTTP 200 within 3s or the user sees an error |
| `response_url` | Per-payload. Up to 5 uses in 30 min. Default posts ephemeral. `response_type: in_channel`, `thread_ts`, `replace_original`, `delete_original`. Bypasses channel posting permissions. Can update or delete ephemeral sources. Only the owning app ever sees it |
| `trigger_id` | Expires in 3s, single use |
| Select data | `external_select` options load from the owning app's Options Load URL. We can't list them |
| `visible_to_user_ids` | Buttons/checkboxes/icon buttons hidden for users not listed. Must filter per viewer |
| `chat.update` | Only the author token (user, or bot as itself) can edit. Others get `cant_update_message`. `text` without `blocks` **removes blocks**. Empty `blocks: []` clears. Omitted `attachments` are retained. Omitted `metadata` retained, `{}` clears. `parse` and `link_names` reset to defaults if omitted. Ephemeral can't be updated |
| `(edited)` label | Renders only on human edits. "Any message with a `bot_id` never shows the `(edited)` label." Updating with `blocks` also suppresses it. Whether the `edited` field is still set on bot edits is undocumented. Docs only describe the label. Mirror the rule: hide `edited` when `bot_id` is present |
| Edit events | `message_changed` (hidden) with `message` + `previous_message`. Also fires for language detection, so not every `message_changed` is a user-visible edit |
| Ephemeral | Never in history ("cannot be retrieved via our APIs"), not in interaction payloads. `chat.postEphemeral` returns a `message_ts` that isn't a real message. Gone on reload. Delivery not guaranteed |
| Unfurl interactivity | Payload has no `message`. `container.type: message_attachment` with `attachment_id`, `is_app_unfurl`, `app_unfurl_url` |
| Data table action cells | Disabled in shared or copied messages |
| Workflow buttons | Start a link trigger inside Slack. Can't be run from outside |
| Metadata | `include_all_metadata=true` on history/replies. Events: `message_metadata_posted` / `_updated` / `_deleted` need a manifest `metadata_subscriptions` entry (`app_id` + `event_type`, one may be `*`). Scope is named `message_metadata:read` on the guide but `metadata.message:read` on the event page. Standard schemas: `notification` (`notification_type`, `title`, `source{ref_id, ref_url}`, `urgency`, `category`, `expires_at`, `context`) and approval (`approval_type`, `title`, `approvers[]`, `options{approve_label, deny_label}` …). Docs call the approval type both `slack_approval` and `approval`. Metadata is visible to any workspace member |

---

## Open questions / verify against live data

1. `user_team` / `source_team` on messages: undocumented. Check in our Slack Connect test channel.
2. `markdown` block: does history return it, or the translated blocks?
3. Does `message_changed` fire when unfurl attachments arrive?
4. `edited` present on bot-edited messages?
5. `file_share` subtype still delivered on Events?
6. `metadata` present in `message` events, or only via metadata events?
7. Card `title` / `body`: string or text object?
