# Slack v1 plan

The first version of Slack in Avazal: every channel, private channel, DM and group DM the person is in, including Slack Connect channels shared with other companies, mirrored into Avazal so it loads instantly and live. People read, reply, reply in threads, react and mark read. Everything else links out to Slack. The full feature map is in `docs/plans/slack-surface.md`.

Decisions taken on 2026-10-23:

- **Read and reply.** No edit, delete, pins, bookmarks, file upload or search in v1.
- **All conversations** the person is in, with Slack Connect ones marked.
- **Distribution:** unlisted app first (public distribution switched on, no listing), then Marketplace once 10 workspaces are active.
- **Storage:** full mirror in Postgres, like Gmail.

## Terms risk

Slack's API Terms (effective 2025-10-10) forbid using the APIs "to replicate or compete with the Services" and bulk export of messages, and ask that retention of other organisations' data is kept to the minimum. A full mirror goes against that. We are choosing it knowingly for v1 and must:

- **Ask Slack's partner team** whether the product is acceptable before submitting to the Marketplace.
- **Delete promptly.** Honour every deletion (`message_deleted`, `channel_left`, `tokens_revoked`, `app_uninstalled`, account disconnect).
- **Keep retention configurable.** A per-workspace setting, so we can move to a window without a migration.
- **Never train models on Slack data.** Say so in the privacy policy.

## Scope

**In:**

- **Sidebar:**
  - channels, private channels, DMs and group DMs;
  - unread and mention counts;
  - a Slack Connect marker.
- **Conversation streams.** Text and rich text, @mentions, channel links, emoji including custom ones, images and files (view only), link previews, edited and deleted states, and system messages: joins, renames and huddle notices.
- **Threads.** Reply counts, the thread pane, and replies with "also send to channel".
- **Activity:** mentions of you, replies in threads you're in, and DMs.
- **Writing:** send messages, reply in threads, add and remove reactions, mark read and unread.
- **Profiles:** people from your workspace and from other companies, with presence fetched when a profile is opened.
- **Connection states:** connect, first sync, live, and disconnected.

**Out (link to Slack):**

- **Message actions:** edit, delete, pins, bookmarks, file upload, scheduling and search.
- **Slack features we don't run:**
  - huddles (we show the huddle notice and a Join in Slack button);
  - canvases, lists and workflows;
  - slash commands;
  - buttons in other apps' messages.
- **Slack settings with no API:** saved items, sidebar sections, notification preferences and drafts.

## 1. Slack app

- **App manifest.** Keep it at `infra/slack/manifest.yml` so the app config is reviewed like code. Separate dev and prod apps.
- **OAuth.** OAuth v2 with **user scopes only**:
  - **history:** `channels:history`, `groups:history`, `im:history`, `mpim:history`;
  - **conversation lists:** `channels:read`, `groups:read`, `im:read`, `mpim:read`;
  - **mark read:** `channels:write`, `groups:write`, `im:write`, `mpim:write`;
  - **writing:** `chat:write`, `reactions:read`, `reactions:write`;
  - **people:** `users:read`, `users:read.email`, `users.profile:read`;
  - **workspace and files:** `team:read`, `emoji:read`, `files:read`.

  One app-level bot user is required by Slack but has no scopes beyond the minimum.
- **Events.** Subscribe on behalf of users:
  - **messages:** `message.channels`, `message.groups`, `message.im`, `message.mpim`;
  - **reactions:** `reaction_added`, `reaction_removed`;
  - **channels:**
    - `channel_created`, `channel_rename`, `channel_archive`, `channel_unarchive`, `channel_left`;
    - `group_rename`, `group_archive`, `group_unarchive`, `group_left`;
    - `member_joined_channel`, `member_left_channel`;
  - **people and workspace:** `im_created`, `user_change`, `team_join`, `emoji_changed`;
  - **connection:** `tokens_revoked`, `app_uninstalled`.
- **Endpoints and secrets.**
  - Request URL `https://api.avazal.com/webhooks/slack/events`.
  - Redirect URL on the Better Auth callback.
  - Client id, client secret and signing secret live in Infisical (`avazal` profile) and in App Runner's env.
- **Local dev.** A dev app pointed at a Cloudflare tunnel to `localhost:3003`. Socket Mode is not allowed for Marketplace apps, so we don't build on it.
- **Distribution.** Switch on public distribution and keep the app unlisted until the Marketplace submission.

## 2. Connection (Better Auth owns it)

- **Provider.** Add Slack as a `genericOAuth` provider in `packages/auth/src/auth.ts`, with user scopes and `encryptOAuthTokens` like Google. The user token (`xoxp`) is stored on the Better Auth `account` row.
- **Workspace link.** A `slack_workspaces` row links that account to the workspace (team id, name, icon, enterprise id, status) and to the organisation and user, in the same shape as `mail_accounts`.
- **Connecting a second workspace** adds another row; the rail title becomes a workspace switcher.
- **Disconnect.** `auth.revoke`, then delete everything for that link (see Deletion).
- **Slack Connect.** Users from other companies are stored with their own team id, and the team name and icon come from `team.info`.

## 3. Data model (`packages/db/src/schema/slack`)

Rules, matching `packages/db/src/schema/mail`:

- **Tenancy.** Every table has `organization_id` and a composite `sameTenant` foreign key to its parent, so a row can never point across organisations. Deletes cascade from `slack_workspaces`.
- **Keys.**
  - Slack's own ids (`T…`, `C…`/`G…`/`D…`, `U…`/`W…`, `F…`) and message `ts` are natural keys under our workspace id. We never mint our own id for a Slack object.
  - `ts` stays `text`, exactly as Slack sends it, because it is also the id we send back. A check constraint enforces `^\d{10}\.\d{6}$`, so string order equals time order.
- **Types and timestamps.** Small closed sets (conversation kind, workspace status) are `text` with check constraints, using the same names as the Effect Schema literals. Timestamps are `instant()` (timestamptz).
- **Normalised data.**
  - Things that change on their own (reactions, files, mentions) get their own rows, so a single event is a single insert or delete and never a read-modify-write of a JSON blob.
  - `blocks` and `attachments` stay `jsonb` because we only ever render them whole. They are typed with `$type<>` from the schema package.
- **Counts are derived.** Unread counts, mention counts and reply counts for our own view are computed by indexed queries, so they can't drift. Only Slack's thread metadata (`reply_count`, `latest_reply`) is stored, because we may not hold every reply.

| Table | Primary key | Columns | Indexes and constraints |
|---|---|---|---|
| `slack_workspaces` | `id` | `organization_id`, `team_id`, `enterprise_id`, `name`, `icon_url`, `domain`, `status` (`connecting`, `live`, `disconnected`), `status_reason`, `created_at`, `updated_at` | unique (`organization_id`, `team_id`) |
| `slack_connections` | `id` | `workspace_id`, `organization_id`, `user_id` (Avazal), `auth_account_id` (Better Auth, holds the token), `slack_user_id`, `scope`, `status`, `created_at`, `updated_at` | unique (`workspace_id`, `user_id`), unique (`auth_account_id`) |
| `slack_teams` | (`workspace_id`, `team_id`) | `name`, `icon_url`, `domain`, `synced_at` | Other companies from Slack Connect, plus our own team |
| `slack_users` | (`workspace_id`, `user_id`) | `team_id`, `name`, `real_name`, `display_name`, `title`, `email`, `avatar_url`, `tz`, `is_bot`, `deleted`, `synced_at` | (`workspace_id`, `email`) for the link to contacts |
| `slack_conversations` | (`workspace_id`, `conversation_id`) | `kind` (`channel`, `private`, `im`, `mpim`), `name`, `topic`, `purpose`, `im_user_id`, `is_ext_shared`, `is_archived`, `created`, `synced_at` | (`workspace_id`, `kind`) |
| `slack_memberships` | (`connection_id`, `conversation_id`) | `workspace_id`, `last_read` (ts), `joined_at`, `left_at` | One row per person per conversation; this is what decides who sees what |
| `slack_messages` | (`workspace_id`, `conversation_id`, `ts`) | `user_id`, `bot_id`, `team_id`, `subtype`, `text`, `blocks`, `attachments`, `thread_ts`, `reply_count`, `reply_users`, `latest_reply`, `edited_ts`, `deleted_at`, `synced_at` | (`workspace_id`, `conversation_id`, `thread_ts`, `ts`) where `thread_ts` is set; `ts` format check |
| `slack_message_mentions` | (`workspace_id`, `conversation_id`, `ts`, `target`) | `target` is a user id or `here` / `channel` / `everyone` | (`workspace_id`, `target`, `ts`) for Activity |
| `slack_reactions` | (`workspace_id`, `conversation_id`, `ts`, `name`, `user_id`) | none | One row per person per emoji; the count is a `count(*)` |
| `slack_files` | (`workspace_id`, `file_id`) | `name`, `title`, `mimetype`, `filetype`, `size`, `url_private`, `thumb_url`, `width`, `height`, `deleted_at` | none |
| `slack_message_files` | (`workspace_id`, `conversation_id`, `ts`, `file_id`) | `position` | none |
| `slack_emoji` | (`workspace_id`, `name`) | `url`, `alias_for` | none |
| `slack_sync_states` | (`workspace_id`, `resource`) | Same shape as `google_sync_states`: `cursor`, `backfill_completed_at`, `last_event_seq`, `token_failures`, … `resource` is `workspace` or `conversation:<id>` | none |
| `slack_events` | (`workspace_id`, `seq`) | `organization_id`, `type`, `payload`, `created_at` | Change feed for the web app, like `mail_events` |
| `slack_deliveries` | `event_id` | `workspace_id`, `received_at` | Slack retry dedupe; a daily job drops rows older than 24h |
| `slack_rate_budgets` | (`team_id`, `method`) | `next_at` | Shared across every server instance; see the Slack client |

Derived reads:

- **Unread** for a person: `count(*)` of messages in `slack_messages` where `ts > last_read`, `user_id <> me`, `deleted_at is null`, and `thread_ts is null or thread_ts = ts` (thread-only replies don't count). Indexed on (`workspace_id`, `conversation_id`, `ts`).
- **Mentions**: the same, joined to `slack_message_mentions` for my id or `here`, `channel` and `everyone`, plus every unread message in a DM.
- **Activity**: my mentions, plus replies in threads I've posted in, plus DMs, newest first, all from the indexes above.

## 4. Packages

- **`packages/slack`.** The Web API client in Effect.
  - **Wire:** one Effect Schema per response and one `call(method, params, schema)` function that handles the `ok`/`error` envelope, `next_cursor` pagination, timeouts and errors. No per-method plumbing.
  - **Errors:**
    - `invalid_auth`, `token_revoked` and `account_inactive` become `AuthRevoked`;
    - `ratelimited` and 5xx responses become `Transient` with `Retry-After`.

    These are the same two error types `google-sync` uses, so the sync runner handles them unchanged.
  - **Rate budget:** before each call, `slack_rate_budgets` is reserved with `UPDATE … SET next_at = greatest(next_at, now()) + interval WHERE … RETURNING next_at`, and the call sleeps until then. Intervals come from a table of Slack tiers, plus the unlisted-app override for `conversations.history` and `conversations.replies` (60s, limit 15).
- **`packages/slack-fake`.** An in-memory Slack built from the same response schemas. Its fixtures are captured from the real Avazal workspace (see the validation plan), so the fake can't drift from Slack's real shapes.
- **`packages/slack-sync`.** The engine below.

## 5. Sync engine

One idea: **every input becomes a `SlackChange`, and one function applies changes.** Webhook events, backfill pages, reconcile pages, thread fetches and our own sends all produce the same change type. Nothing else writes Slack tables.

```ts
type SlackChange =
  | MessageUpserted   // full message from history, replies, an event or our own send
  | MessageDeleted    // conversation, ts
  | ReactionAdded | ReactionRemoved   // conversation, ts, name, user
  | ReactionsReplaced // conversation, ts, full list (from history)
  | ConversationUpserted | ConversationRemoved
  | MembershipSet     // joined or left
  | ReadCursorSet     // last_read
  | UserUpserted | TeamUpserted | EmojiChanged | FileDeleted
```

- **`toChanges(event)` and `fromHistory(page)`.** Pure functions from Slack payloads to `SlackChange[]`, tested against captured fixtures.
- **`applyChanges(workspaceId, changes)`.** One transaction that upserts and deletes the rows above, then appends one `slack_events` row per change type the UI cares about, using `last_event_seq` from `slack_sync_states`. Every change is idempotent:
  - **Messages** upsert on the primary key. An update only applies if the incoming `edited_ts` (or `ts` when never edited) is at least the stored one, so an old history page can't overwrite a newer edit.
  - **`MessageDeleted`** wins. It sets `deleted_at`, nulls the text, blocks and attachments, and removes mentions, reactions and file links. A later `MessageUpserted` with the same `ts` and no newer `edited_ts` is ignored.
  - **Reactions** are a plain insert or delete on their own primary key, so duplicates and reordering are harmless. History pages send `ReactionsReplaced`, which rewrites that message's set.
  - **Thread metadata** only moves forward: `reply_count` and `latest_reply` take the greater value.
  - **Read cursors** only move forward, except an explicit mark-unread from us.
- **The runner.** Slack is a `SyncResource` on the same runner as Gmail, Calendar and People (`packages/google-sync`), so connect, backfill, live, token-failing and revoked states work the same way, with the same logs and sweep. If the name gets in the way, the runner can move to `packages/sync` in its own PR.
  - **The workspace resource** syncs `team.info`, `users.list`, `emoji.list` and `users.conversations` (with `last_read` from `conversations.info`).
  - **Each conversation is its own resource** with its own cursor (oldest stored `ts`), so a slow channel never blocks the others. Backfill order: DMs first, then by latest activity.
  - **Push:** the webhook enqueues `ingest` jobs. **Sweep:** each sweep reconciles the newest page of every conversation that had activity since the last sweep, plus any conversation opened in the app whose last reconcile is more than 10 minutes old.
- **Our own sends.** `chat.postMessage` returns the stored message. We apply it as `MessageUpserted` straight away, and the echo event arrives later as a no-op.
- **Ordering.** Changes for one workspace go through one job key, so two `applyChanges` calls never interleave for the same workspace. Workspaces run in parallel.

## 6. Ingest and backfill

- **`POST /webhooks/slack/events`:**
  - Verify `X-Slack-Signature` (HMAC-SHA256 of `v0:{timestamp}:{body}`) and reject timestamps older than 5 minutes.
  - Answer `url_verification`.
  - Insert `event_id` into `slack_deliveries`, and drop it on conflict.
  - Enqueue `ingest`, then return 200, all within 3 seconds.
- **Unlisted history budget** (before Marketplace approval): a search seed (`search.messages`, Tier 2) fills each conversation's newest screen within seconds of connecting. History and replies then reconcile at 1 call a minute each, newest page per conversation, unread first. Older pages load only when a conversation is opened. See "First sync under the unlisted throttle" in `slack-parity.md`.
- **After approval:** Tier 3 (about 50 calls a minute, 1,000 messages per call). Backfill runs back to the retention setting.
- **Re-import** resets the conversation cursors and runs backfill again; idempotent apply makes it safe.

## 7. API routes (v1)

| Route | Does |
|---|---|
| `GET /v1/slack/workspaces` | Connections and status |
| `POST /v1/slack/workspaces/:workspaceId/reimport` | Restart backfill |
| `DELETE /v1/slack/workspaces/:workspaceId` | Disconnect and delete |
| `GET /v1/slack/sidebar` | Conversations with unread and mention counts |
| `GET /v1/slack/conversations/:conversationId` | Header and details |
| `GET /v1/slack/conversations/:conversationId/messages?before=` | Stream page from the store |
| `GET /v1/slack/conversations/:conversationId/messages/:ts/replies` | Thread, fetched on first open |
| `POST /v1/slack/conversations/:conversationId/messages` | Send or reply (`threadTs`, `broadcast`) |
| `PUT` / `DELETE /v1/slack/conversations/:conversationId/messages/:ts/reactions/:emoji` | React |
| `POST /v1/slack/conversations/:conversationId/read` | Mark read or unread (`ts`) |
| `GET /v1/slack/activity` | Mentions, thread replies, DMs |
| `GET /v1/slack/users/:userId` | Profile, with presence fetched live |
| `GET /v1/slack/emoji` | Custom emoji |
| `GET /v1/slack/files/:fileId` | Authenticated file and image proxy |
| `GET /v1/slack/events` | Change feed for the web app |
| `POST /webhooks/slack/events` | Ingest |

Errors follow the mail route pattern: one error file per route group in `apps/server/src/routes/slack`.

## 8. Rendering

- **Rich text:**
  - render `blocks` (rich_text sections, lists, quotes, preformatted) when present;
  - otherwise parse `mrkdwn` text: `<@U…>`, `<#C…|name>`, `<!here>`, `<!channel>`, `<url|label>`, `*bold*`, `_italic_`, `~strike~`, and inline and block code.
- **Emoji:** `:shortcode:` from the standard set plus `emoji.list`, including aliases and skin tones.
- **Attachments and other app messages:**
  - legacy `attachments` and link previews render as the neutral card;
  - Block Kit from other apps renders as text and images, with buttons that open Slack;
  - bot messages show the app name and icon.
- **Files:** images inline through the proxy, and other files as file cards that download through the proxy.
- **System messages:** joins, leaves, renames, topic changes, and huddle start and end (from the message's `room` object).
- **Slack Connect:** an organisation label after the names of people from other companies, and the notice at the top of shared channels (board 14).

## 9. Unread model

Counts are derived (section 3), so the only stored state is `last_read`:

- **Seeding:** from `conversations.info` during the workspace sync.
- **Opening a conversation in Avazal:** `POST …/read` calls `conversations.mark`, then applies `ReadCursorSet`.
- **Reads in Slack (desktop or phone):** these don't send events. Each sidebar load refreshes `last_read` for conversations that show unread, within the rate budget.

## 10. Web app

- **Shell.** The rail and section switching from the final Paper boards (Slack, Calendar, Email), with tabs that stay open across sections and the workspace title with search and collapse icons.
- **Slack section:**
  - the sidebar (Activity, Threads, Channels, Direct messages);
  - channel, DM and group DM views;
  - the thread pane and Activity;
  - the composer: plain text with @mentions and emoji (rich formatting comes later);
  - reactions, profiles, and the connect, sync and disconnected states.
- **Data and preview:**
  - **Live data:** `/v1/slack/events` feeds a Slack store like `mail-store`, with optimistic sends and reactions.
  - **Dev route:** `/dev/slack` uses fixtures from the Paper boards, per the `dev` skill, before any real data is wired in.

## 11. Deletion and privacy

- **What triggers deletion:** disconnect, `tokens_revoked`, `app_uninstalled`, an account being deleted, or the workspace being removed from an organisation.
- **What gets deleted:** all of that workspace link's rows, cached files, and AI context built from them.
- **When:** a job runs immediately and logs a count.
- **Deleted messages:** `message_deleted` removes the text and files straight away.
- **Retention setting:** per workspace, unlimited by default for v1, enforced by a daily job.
- **Privacy policy updates:**
  - which Slack data we store and why;
  - how long we keep it;
  - that we never train models on it.
- **LLM notice:** a note that AI drafts can be wrong, shown on the landing page and in the app listing.

## 12. Testing

See `docs/plans/slack-validation.md`. No PR merges without its gates.

## 13. Marketplace path

1. **Unlisted:**
   - run the app on Avazal and Autumn;
   - add design partners until there are 10 active workspaces, which have to stay active for the whole review.
2. **Assets:**
   - a landing page with "Add to Slack" and a privacy policy;
   - 1600×1000 screenshots and a 30–90 second captioned video;
   - an app name and icon that don't use Slack's;
   - a support URL.
3. **Permission reasons.** One line per scope saying how it's used. History scopes will get the enhanced review; the case is "the person reads and replies to their own conversations".
4. **Reviewer access:** a reviewer workspace and an Avazal test login with dummy data.
5. **Timing:** up to 10 business days for the first check, then up to 10 weeks for functional review. Any later change to permissions means going through review again.

## Build order

| PR | Contents |
|---|---|
| SLACK-0 | App manifests (dev and prod), secrets, Better Auth Slack provider, `slack_workspaces`, connect and disconnect |
| SLACK-1 | `packages/slack` client with schemas and rate-limit budgets, and `packages/slack-fake` |
| SLACK-2 | Remaining schema, `packages/slack-sync` store and backfill with the unlisted budget, re-import |
| SLACK-3 | Events webhook: signature check, dedupe, mapping, deletion on revoke and uninstall |
| SLACK-4 | Read routes (`sidebar`, `conversations`, `messages`, `replies`, `activity`, `users`, `emoji`, `files`) and `/v1/slack/events` |
| SLACK-5 | Write routes (send, reply, reactions, read) with optimistic UI support |
| SLACK-6 | Web: rail shell and the `/dev/slack` preview from the Paper boards |
| SLACK-7 | Web: real data, unread model, connect, sync and disconnected states |
| SLACK-8 | Privacy policy, landing page, manifest review, Marketplace submission pack |

## Open questions

1. **Notifications.** Does Avazal send its own Slack notifications? If so, do we pause Slack's with DND while Avazal is open?
2. **Presence.** Avazal can't mark you active in Slack. Is that acceptable for v1?
3. **Who the agent is.** In v1, drafts are sent as the person after they approve. Do we ever want a separate agent bot?
4. **Retention default.** v1 is set to unlimited. Should the Marketplace build ship with a window instead?
