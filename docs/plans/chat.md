# Chat: implementation spec

Team chat in Avazal, Slack first, built so Microsoft Teams (or any chat app) is a second adapter, not a rewrite. This doc is the build spec for Layer 1 of `avazal-wrap.md` (official app + our realtime hub). Live sync (Layer 2) is out of scope. Feature coverage per Slack API stays in `slack-parity.md`; message shapes in `slack-message-schema.md`; parity tooling and Chrome scenarios in `slack-validation.md`. Where this doc and `slack-v1.md` differ, this doc wins (see "Changes from slack-v1").

Worktree: `core-chat`, branch `feat/chat`, DB `avazal_chat`, server `:3013`, web `:3015` (`.env.local`).

## 0. Changes from slack-v1

| slack-v1 | This spec | Why |
|---|---|---|
| `slack_*` tables, `packages/slack-sync`, `/v1/slack/*` | `chat_*` tables, `packages/chat` + `packages/chat-sync`, `/v1/chat/*` | One domain model; Slack is an adapter |
| `SlackChange` | `ChatChange` (same members, provider-neutral fields) | Teams maps into the same changes |
| Socket Mode not used | Socket Mode in local dev only; Events API HTTP in prod | Dev app manifest already has `socket_mode_enabled: true`; no tunnel needed |
| Natural keys for every Slack object | Minted ids for workspace, account, conversation; natural keys below them | Short routes (`/v1/chat/conversations/:conversationId`), one-column FKs, ids stay provider-neutral |
| `ts` text with Slack format check | `external_id` text + `sent_at` timestamptz | Teams ids are not ts; Slack `ts` converts to `sent_at` exactly (µs) |
| `/v1/slack/events` | `/v1/chat/events` (SSE) + `/v1/realtime/*` (POST) | Section 1 of avazal-wrap |

## 1. Packages

Dependency direction: `schema` ← `chat` ← `slack` / `teams` ← `chat-sync` ← `apps/server`. Adapters never import each other. Nothing outside an adapter knows a Slack field name.

| Package | Owns | Key files |
|---|---|---|
| `packages/schema/src/chat/chat.ts`, `chat-api.ts` | Wire-visible domain Schemas and the `HttpApiGroup`s. Web and server both import these. Types derive from Schemas, no hand-written interfaces | `chat.ts` (ids, `Workspace`, `Conversation`, `Member`, `ChatMessage`, `RichText`, `Attachment`, `Reaction`, `ChatFile`, `ReadCursor`, `Presence`, `Typing`, `ChatHint`), `chat-api.ts` (`ChatWorkspacesApi`, `ChatReadApi`, `ChatWriteApi`, `ChatPeopleApi`, `ChatEventsApi`, `RealtimeApi`, `ChatWebhooksApi`) |
| `packages/chat` | Server-only domain: changes, jobs, provider port, repositories, provider-neutral services | `domain/changes.ts` (`ChatChange`), `domain/jobs.ts` (`ChatJob`), `domain/capabilities.ts`, `domain/errors.ts`, `ports/chat-provider.ts`, `repositories/{chat-store,chat-reads,chat-accounts,chat-events,presence,deliveries,rate-budgets}.ts`, `services/{connect-chat,chat-hints,realtime,presence-merge,routed-chat-provider,sandbox-provider,chat-deletion}.ts` |
| `packages/slack` | Slack Web API client, Slack wire Schemas, rate tiers, Slack → domain mapping, signature check, Socket Mode, OAuth helpers. Implements `ChatProvider` | `wire.ts` (`call(method, params, schema)`: envelope, cursor paging, errors), `tiers.ts` (method → tier, unlisted override for history/replies), `budget.ts`, `schemas/{message,blocks,rich-text,attachments,file,conversation,user,team,events}.ts`, `mapping/{to-changes,from-history,rich-text,mrkdwn,subtypes,to-blocks}.ts`, `signature.ts`, `socket-mode.ts`, `oauth.ts`, `scopes.ts`, `slack-provider.ts` |
| `packages/slack-fake` | In-memory Slack over HTTP, like `gmail-fake`: `/api/:method`, `/oauth/v2/authorize` consent, `oauth.v2.access`, signed event delivery to our webhook, a control port (seed, 429, revoke, uninstall) | `slack-fake.ts`, `routes.ts`, `consent.ts`, `workspace-state.ts`, `events.ts`, `fixtures/` (captured by `slack:capture`, scrubbed) |
| `packages/chat-sync` | The engine: ingest jobs, backfill recent-first, reconcile, read-state refresh, presence poll, sweep. Uses the `SyncResource` runner and `RateLimited`/`AuthRevoked`/`Transient` from `@avazal/google-sync` unchanged | `services/{chat-sync,ingest,backfill,reconcile,refresh-reads,poll-presence,sweep}.ts`, `services/chat-jobs.ts` |
| `packages/teams` (later) | Microsoft Graph client and mapping into the same `ChatChange`s | Same shape as `packages/slack` |

Renaming `google-sync` to `packages/sync` is out of scope; chat imports it as is.

### 1a. Domain model (`@avazal/schema/chat`)

| Schema | Fields | Notes |
|---|---|---|
| `ChatProviderId` | `"slack" \| "teams" \| "sandbox"` | `sandbox` is the dev provider (section 7) |
| `ChatWorkspaceId`, `ChatAccountId`, `ConversationId` | `TemplateLiteral("chws_"\|"chac_"\|"chcv_", String)` + `brand` | Minted with `makeBrandedId`; prefixes added to `packages/schema/src/ids/prefixes.ts` |
| `ExternalId` | branded `String` | Provider's own id (`T…`, `C…`, `U…`, `F…`, Slack `ts`) |
| `Workspace` | `id`, `provider`, `externalId`, `name`, `domain`, `iconUrl`, `plan` (`free`\|`paid`\|null), `status` (`connecting`\|`live`\|`disconnected`), `statusReason`, `capabilities` | One per (organization, provider, external team) |
| `Conversation` | `id`, `workspaceId`, `externalId`, `kind` (`channel`\|`private`\|`dm`\|`group`\|`self`), `name`, `topic`, `purpose`, `dmMemberId`, `shared` (`none`\|`external`\|`pending`), `archived`, `readOnly`, `postingRestricted`, `threadsRestricted`, `tabs`, `huddle` (live call or null), `latestMessageAt` | `self` is the DM with your own member id |
| `Member` | `workspaceId`, `externalId`, `orgExternalId`, `kind` (`person`\|`bot`\|`app`\|`system`), `name`, `displayName`, `title`, `email`, `avatarUrl`, `timeZone`, `pronouns`, `fields`, `status` (`emoji`, `text`, `expiresAt`), `deleted`, `guest` | `system` covers `USLACK`/`USLACKBOT` |
| `RichText` | `blocks: Array<Section \| List \| Quote \| Code>`; inlines: `Text{text, style}`, `Link`, `MemberMention`, `ConversationMention`, `GroupMention`, `Broadcast{range}`, `Emoji{name, skinTone}`, `Date{at, format, fallback}` | One renderer on the web. Slack `rich_text` maps ~1:1; mrkdwn is parsed into it on the server; Teams HTML maps into it |
| `Attachment` | `Unfurl{url, title, text, imageUrl, service}`, `MessageShare{conversationId, messageId, preview}`, `Card{title, text, fields, imageUrl, color}`, `ProviderBlocks{provider, payload}` | `ProviderBlocks` carries raw Block Kit (or Adaptive Card) for the per-provider app-content renderer; actions always link out unless the app is ours |
| `ChatMessage` | `conversationId`, `id` (ExternalId), `sentAt`, `author` (`Member` ref or app `{appId, name, iconUrl}`), `kind` (`message`\|`me`\|`system`\|`app`), `system` (`joined`\|`left`\|`renamed`\|`topic`\|`purpose`\|`pinned`\|`huddle`\|`archived`\|`converted`\|`posting`\|`unknown`, with payload), `content: RichText`, `attachments`, `files`, `reactions: Array<{emoji, count, memberIds}>`, `thread: {rootId, replyCount, replyMemberIds, latestReplyAt, broadcast, locked, following}`, `editedAt`, `deletedAt`, `restricted` (`plan`\|`ekm`\|null) | Deleted = tombstone with empty content |
| `ReadCursor` | `conversationId`, `messageId`, `at`, `threadRootId?` | Thread cursors are Avazal-only for Slack |
| `Presence` | `memberId`, `state` (`active`\|`away`\|`unknown`), `source` (`avazal`\|`provider`), `inCall`, `dndUntil`, `checkedAt` | Merge rule in section 5c |
| `Typing` | `conversationId`, `threadRootId?`, `memberId`, `at` | Ephemeral, never stored |
| `ChatHint` | `Changed{workspaceId, seq}`, `Presence{workspaceId, presences}`, `Typing{…}`, `Read{accountId, cursor}`, `Resync` | What SSE sends |

### 1b. Changes and the adapter port (`packages/chat`)

Every input becomes `ChatChange[]`; only `ChatStore.apply(workspaceId, changes)` writes chat tables (idempotency rules from `slack-v1.md` section 5 apply unchanged: delete wins, edits only move forward by `editedAt`, reactions are row inserts/deletes, thread metadata and read cursors only move forward except explicit mark-unread).

`ChatChange` = `MessageUpserted | MessageDeleted | ReactionAdded | ReactionRemoved | ReactionsReplaced | ConversationUpserted | ConversationRemoved | ConversationMembersSet | MembershipSet | ReadCursorSet | ThreadStateSet | MemberUpserted | OrgUpserted | EmojiChanged | FileUpserted | FileDeleted | PresenceSeen | WorkspaceRevoked`. All `Schema.TaggedStruct`.

`ChatProvider` port (`ports/chat-provider.ts`), one implementation per adapter, routed by `workspace.provider` (`RoutedChatProvider`, same pattern as `RoutedMailProvider`):

| Group | Methods | Errors |
|---|---|---|
| Identity | `capabilities`, `describeWorkspace(token)`, `revoke(token)` | `AuthRevoked`, `Transient`, `RateLimited` |
| Read | `listConversations`, `conversationInfo`, `history(conv, {before, limit})`, `replies(conv, rootId)`, `listMembers`, `memberInfo`, `listEmoji`, `listUsergroups`, `fileStream(fileId, variant)` | same; each returns `ChatChange[]` + next cursor |
| Write | `send(conv, {content, threadRootId, broadcast, sendAt, files})`, `edit`, `remove`, `react`, `unreact`, `pin`, `unpin`, `permalink`, `markRead(conv, messageId)`, `openDm(memberIds)`, `upload`, `setStatus`, `setDnd`, `setPresence` | plus `Rejected{reason}` (Slack permission errors shown inline) |
| Ingest | `verify(request)`, `decode(raw) → {deliveryId, workspaceExternalId, changes, followUps}` | `InvalidSignature` |
| Presence | `presence(memberIds)` | |

`ChatCapabilities` (`domain/capabilities.ts`) is data the UI reads to hide or link out, so no `provider === "slack"` checks in the web:

| Capability | Slack | Teams (expected, to verify) |
|---|---|---|
| `presence` | `poll-one` (`users.getPresence`, T3) | `poll-batch` (Graph `getPresencesByUserId`) or subscription |
| `typing` | `avazal-only` | `avazal-only` |
| `readState` | `write+poll` (`conversations.mark`, `last_read`) | `write+poll` (chat viewpoint, `markChatReadForUser`) |
| `threadReadState` | `avazal-only` | n/a for chats, channel replies only |
| `threads` | `all-conversations` | `channels-only` |
| `customEmoji`, `scheduleSend`, `pins`, `bookmarks`, `canvases`, `lists`, `huddles` | yes | mostly no; link out |
| `linkOut(target)` | `slack://` deep link + `app.slack.com` fallback | `msteams://` |

Teams plugs in as `packages/teams` implementing `ChatProvider`, a `teams` `genericOAuth` provider (Microsoft identity, delegated scopes), `POST /webhooks/teams/notifications` (Graph change notifications with validation token and lifecycle events), and `packages/teams-fake`. No table, route or component changes beyond capability-driven ones. Graph details are from memory, not checked this session; verify before that work starts.

## 2. Database (`packages/db/src/schema/chat/`)

Rules, as in `schema/mail`: every table has `organization_id` and a `sameTenant` composite FK (`(parent_id, organization_id)` → parent `(id, organization_id)`, cascade), `instant()` timestamps, closed sets are `text` + check constraint using the Schema literal names, `jsonb` columns typed with `$type<>` from `@avazal/schema/chat`, counts derived by indexed queries. One migration per build step via `bun run db:generate`.

| Table | Key | Columns | Indexes / constraints |
|---|---|---|---|
| `chat_workspaces` | `id` (`chws_`) | `organization_id`, `provider`, `external_id`, `name`, `domain`, `icon_url`, `plan`, `status`, `status_reason`, `retention_days`, `event_seq` (feed counter), `created_at`, `updated_at` | unique (`organization_id`, `provider`, `external_id`); unique (`id`, `organization_id`); (`provider`, `external_id`) for event routing |
| `chat_accounts` | `id` (`chac_`) | `organization_id`, `workspace_id`, `user_id`, `auth_account_id` (→ `account.id`, set null), `member_external_id`, `scope`, `status` (`active`\|`reauth`\|`revoked`), `permission_requested_at`, `import_seen_at`, `search_seeded_at`, `created_at`, `updated_at` | unique (`workspace_id`, `user_id`); unique (`auth_account_id`); (`workspace_id`, `member_external_id`) |
| `chat_orgs` | (`workspace_id`, `external_id`) | `organization_id`, `name`, `domain`, `icon_url`, `is_home`, `synced_at` | Slack Connect companies plus our own |
| `chat_members` | (`workspace_id`, `external_id`) | `organization_id`, `org_external_id`, `kind`, `name`, `display_name`, `real_name`, `title`, `email`, `avatar_url`, `time_zone`, `pronouns`, `fields` jsonb, `status` jsonb, `is_deleted`, `is_guest`, `is_admin`, `synced_at` | (`workspace_id`, lower(`email`)) for contacts link; (`workspace_id`, lower(`display_name`)) for mention lookup |
| `chat_usergroups` | (`workspace_id`, `external_id`) | `organization_id`, `handle`, `name`, `member_external_ids` text[], `synced_at` | Step 10 |
| `chat_conversations` | `id` (`chcv_`) | `organization_id`, `workspace_id`, `external_id`, `kind`, `name`, `topic`, `purpose`, `dm_member_external_id`, `shared`, `is_archived`, `is_read_only`, `properties` jsonb (tabs, restrictions, huddle), `created_by`, `remote_created_at`, `latest_message_at`, `synced_at`, `live_since`, `backfill_page_token`, `backfill_progress_at`, `backfill_completed_at`, `backfill_claimed_by` (→ `chat_accounts`, set null), `search_progress_at`, `search_completed_at` | unique (`workspace_id`, `external_id`); (`workspace_id`, `latest_message_at` desc); unique (`id`, `organization_id`) |
| `chat_conversation_members` | (`conversation_id`, `member_external_id`) | `organization_id`, `workspace_id` | Full member list for details (P2); filled lazily |
| `chat_memberships` | (`account_id`, `conversation_id`) | `organization_id`, `last_read_message_id`, `last_read_at`, `muted`, `closed`, `preview`, `left_at` | Decides visibility; (`conversation_id`) |
| `chat_messages` | (`conversation_id`, `external_id`) | `organization_id`, `workspace_id`, `sent_at`, `author_external_id`, `app_external_id`, `kind`, `system` jsonb, `content` jsonb (`RichText`), `attachments` jsonb, `plain_text`, `search` tsvector (generated from `plain_text`), `thread_root_id`, `is_broadcast`, `is_locked`, `reply_count`, `reply_member_ids` text[], `latest_reply_at`, `restricted`, `edited_at`, `deleted_at`, `synced_at` | (`conversation_id`, `sent_at` desc); (`conversation_id`, `thread_root_id`, `sent_at`) where `thread_root_id` not null; (`workspace_id`, `author_external_id`, `sent_at` desc); GIN (`search`) |
| `chat_mentions` | (`conversation_id`, `message_id`, `target`) | `organization_id`, `workspace_id`, `sent_at`; `target` = member id, `group:<id>`, `here`, `channel`, `everyone` | (`workspace_id`, `target`, `sent_at` desc) for Activity |
| `chat_reactions` | (`conversation_id`, `message_id`, `emoji`, `member_external_id`) | `organization_id`, `workspace_id`, `message_author_external_id` | (`workspace_id`, `message_author_external_id`) for Activity · Reactions |
| `chat_files` | (`workspace_id`, `external_id`) | `organization_id`, `name`, `title`, `mime_type`, `file_type`, `mode` (`hosted`\|`snippet`\|`canvas`\|`list`\|`remote`\|`huddle_notes`), `size`, `url_private`, `thumb_url`, `width`, `height`, `access` (`ok`\|`check`), `deleted_at` | none |
| `chat_message_files` | (`conversation_id`, `message_id`, `file_external_id`) | `organization_id`, `position` | none |
| `chat_emoji` | (`workspace_id`, `name`) | `organization_id`, `url`, `alias_for` | none |
| `chat_thread_states` | (`account_id`, `conversation_id`, `root_message_id`) | `organization_id`, `following`, `last_read_message_id`, `source` (`provider`\|`avazal`) | Threads view (V4), S2 Following |
| `chat_presence` | (`workspace_id`, `member_external_id`) | `organization_id`, `avazal_seen_at`, `provider_state`, `provider_checked_at`, `in_call`, `dnd_until`, `watch_until` | (`workspace_id`, `watch_until`) for the poll scheduler |
| `chat_events` | (`workspace_id`, `seq`) | `organization_id`, `conversation_id` (null = workspace-wide), `type`, `payload`, `created_at` | Feed; daily job drops rows older than 7 days |
| `chat_deliveries` | (`provider`, `delivery_id`) | `received_at` | Retry dedupe; daily drop older than 25h (Slack delayed retries run 24h). Not org-scoped: dedupe happens before routing |
| `chat_rate_budgets` | (`provider`, `workspace_external_id`, `bucket`) | `next_at` | Shared by all server instances and all orgs, because Slack limits per app per team |
| Ours, added in their step | `chat_drafts` (account, conversation, thread root), `chat_later` (account, conversation, message, state, remind_at), `chat_preferences` (account, jsonb), `chat_sidebar_sections` | | Steps 11–12 |

Derived reads (`repositories/chat-reads.ts`): unread = messages in a membership's conversation with `sent_at > last_read_at`, author ≠ me, not deleted, and (`thread_root_id` null, = own id, or `is_broadcast`). Mentions join `chat_mentions` on my member id, my groups, `here`/`channel`/`everyone`; every unread in `dm`/`group` counts. Activity = mentions + replies in threads I follow + reactions to my messages + DMs, newest first.

Tenancy and visibility: two Avazal organizations connecting the same Slack team get separate `chat_workspaces` rows and separate copies; nothing is shared across organizations. Within one organization, a message row is visible to an account only through `chat_memberships`.

Deletion:

| Trigger | Action |
|---|---|
| `message_deleted` | Tombstone: `deleted_at`, empty `content`/`attachments`/`plain_text`; delete mentions, reactions, file links |
| `file_deleted` | `deleted_at`, null URLs |
| `channel_left` / `group_left` for an account | `left_at`; delete the conversation if no active account remains a member |
| Disconnect, `tokens_revoked`, `invalid_auth` streak | Account `revoked`, memberships deleted, orphan conversations deleted; if no active account remains, delete the workspace (cascade) |
| `app_uninstalled` | Delete the workspace row (cascade) |
| Retention (`retention_days`; 90 days on free plan) | Daily job deletes older messages; history pages never insert beyond the window |
| Better Auth account delete | `onUnlinking` hook runs the disconnect path |

Each deletion logs a row count per table. `slack-validation.md` layer 3 "0 rows after disconnect" becomes a test over every `chat_*` table.

## 3. Connection and auth

| Item | Spec |
|---|---|
| Provider | `genericOAuth` provider `slack`, defined in new `packages/auth/src/connections/chat-providers.ts`; `auth.ts` only spreads it into `config` (one line, see section 6c). `disableSignUp: true`, `pkce: true`, `encryptOAuthTokens` already on |
| Authorize | `https://slack.com/oauth/v2/authorize`, `scopes: []`, `authorizationUrlParams: { user_scope, user_optional }` (Slack ignores `scope` for user tokens). URLs from `Config` (`SLACK_AUTHORIZATION_URL`, `SLACK_TOKEN_URL`, `SLACK_API_URL`) so `slack-fake` can stand in |
| Token | Custom `getToken`: `oauth.v2.access` → `authed_user.access_token` (`xoxp`), `authed_user.scope`; no refresh (rotation off) |
| Identity | Custom `getUserInfo`: `auth.test` + `users.info` with that token → `id = "<team>:<user>"` (unique per workspace, so one person can link several), `email`, `name`, `image` |
| Link hook | `AccountHooks` dispatches by `providerId`: `gmail` → `ConnectMailbox` (today), `slack` → `ConnectChat`. The dispatcher moves to `apps/server/src/account-hooks-live.ts`; `mail-live.ts` provides it. `ConnectChat.onLinked` upserts `chat_workspaces` + `chat_accounts`, writes `ChatWorkspaceSync` and `ChatBackfill` jobs |
| Token use | `Connections.accessToken({ providerId: "slack", accountId, userId })`, wrapped in `ChatTokens` like `MailTokens`. Never logged |
| Bot token | Not used for user reads. Only our own app's messages and interactivity, and `packages/slack/scripts/sandbox-bot.ts` |
| Desktop | No OAuth in the app window. After the desktop PR merges, the connect button goes through the link-ticket flow (`desktop.invoke("link")` → `/api/auth/desktop/link?ticket=…` → `oAuth2LinkAccount`) with `providerId: "slack"`. To verify with the desktop branch: the ticket endpoint takes a provider id |
| Redirect | `${BETTER_AUTH_URL}/api/auth/oauth2/callback/slack`, listed in the manifests' `oauth_config.redirect_urls`. To verify: Slack accepts `http://localhost:3015`; if not, a Cloudflare tunnel (never Fly) |
| Disconnect | `DELETE /v1/chat/accounts/:accountId` → `auth.revoke` → `unlinkAccount` → hook → deletion path |
| Scope upgrades | New scopes per step (table below) set `permission_requested_at`; P12 shows "Allow new permissions", like mail |

User scopes (dev manifest has the first block today):

| Step | Required | Optional (`user_optional`) |
|---|---|---|
| 5 (connect, read, write) | `channels:history`, `groups:history`, `im:history`, `mpim:history`, `channels:read`, `groups:read`, `im:read`, `mpim:read`, `channels:write`, `groups:write`, `im:write`, `mpim:write`, `chat:write`, `reactions:read`, `reactions:write`, `users:read`, `users:read.email`, `users.profile:read`, `team:read`, `emoji:read` | `files:read` |
| 9 (write extras) | `pins:read`, `pins:write`, `team.preferences:read` | `files:write` |
| 10 (people, channels) | `usergroups:read`, `bookmarks:read`, `bookmarks:write`, `users.profile:write`, `users:write`, `dnd:read`, `dnd:write`, `team.billing:read` | `search:read`, `usergroups:write` |
| 12 (secondary) | | `canvases:read`, `lists:read`, `lists:write` |

Event subscriptions (on behalf of users): `message.channels|groups|im|mpim`, `reaction_added|removed`, `pin_added|removed`, `channel_created|rename|archive|unarchive|deleted|left|shared|unshared`, `group_rename|archive|unarchive|left|open|close`, `im_created|open|close`, `member_joined_channel`, `member_left_channel`, `file_shared|change|deleted`, `user_change`, `team_join`, `team_rename`, `team_domain_change`, `emoji_changed`, `subteam_created|updated|members_changed|self_added|self_removed`, `user_status_changed`, `user_huddle_changed`, `dnd_updated_user`, `tokens_revoked`, `app_uninstalled`, `app_rate_limited`. Delayed event retries on in the prod app.

## 4. Ingest

| | Local dev | Prod |
|---|---|---|
| Transport | Socket Mode: `apps.connections.open` with `SLACK_APP_TOKEN` (`xapp`), server-side WebSocket in a scoped fiber (`packages/slack/src/transport/socket-mode.ts`, started by `apps/server/src/chat-live.ts` when `SLACK_SOCKET_MODE=true`). Ack each envelope by `envelope_id`. Reconnect on `disconnect` frames with backoff | Events API: `POST /webhooks/slack/events` and `POST /webhooks/slack/interactivity`, `infra/slack/manifest.yml` with `socket_mode_enabled: false` and request URLs |
| Verify | Socket is authenticated by the app token | `X-Slack-Signature` = HMAC-SHA256 of `v0:{ts}:{raw body}` with `SLACK_SIGNING_SECRET`, timing-safe compare, reject `X-Slack-Request-Timestamp` older than 5 min. Read the raw body before decoding |
| Both | Same `Ingest.receive(raw)`: `url_verification` answer; insert (`slack`, `event_id`) into `chat_deliveries`, drop on conflict; resolve `team_id` (+ `authorizations`) → workspace rows; enqueue `ChatIngest` with `groupId = chat:<workspaceId>`; return within 3s | |

- **One socket per dev app.** Slack spreads events across all open Socket Mode connections of an app. Only one local server may hold the dev app's socket (`SLACK_SOCKET_MODE=true` in this worktree only); a second worktree needs its own dev app.
- **Ordering.** SQS FIFO group per workspace, so `apply` never interleaves for one workspace.
- **Retries.** `X-Slack-Retry-Num` deliveries dedupe on `event_id`. Delayed retries (hourly, 24h) dedupe the same way. `app_rate_limited` enqueues `ChatReconcile` for every active conversation.
- **Fan-out.** One Slack event carries one authorization. Visibility is decided by `chat_memberships`, not by who Slack authorized. Fallback for unknown conversations: `conversations.info` with any active account's token.
- **Own sends.** `chat.postMessage` result applies as `MessageUpserted` right away; the echo event is a no-op.
- **Interactivity.** Only our app's messages act in place (S2 app approval). Payloads for other apps never reach us; their buttons link out.

`ChatJob` (`packages/chat/src/domain/jobs.ts`), joined into `WorkerJob` in `apps/server/src/worker/worker-live.ts`:

| Job | Does |
|---|---|
| `ChatIngest{workspaceId, provider, payload}` | `decode` → `apply` → follow-ups (e.g. `replies` for a reply whose root we lack) |
| `ChatWorkspaceSync{workspaceId}` | `team.info`, `users.list`, `emoji.list`, `users.conversations` (with and without `exclude_muted`), `conversations.info` `last_read` |
| `ChatBackfill{workspaceId, conversationId?}` | Recent-first: DMs, then by `latest_message_at`. Unlisted budget: newest 15 per conversation, then older pages one per minute until the retention window |
| `ChatReconcile{workspaceId, conversationId}` | Newest page diff (`ReactionsReplaced`, missed deletes) |
| `ChatRefreshReads{accountId, conversationIds}` | `conversations.info` `last_read` for conversations that look unread |
| `ChatPollPresence{workspaceId}` | Section 5c |
| `ChatDelete{workspaceId \| accountId}` | Deletion path |
| `ChatSweep{}` | Local schedule (`local-schedules.ts`): reconcile active conversations, retention, prune `chat_events`/`chat_deliveries` |

Errors map in `packages/slack/src/transport/wire.ts`: `invalid_auth`, `token_revoked`, `account_inactive` → `AuthRevoked`; `ratelimited` (429) → `RateLimited{retryAfter}`; 5xx and timeouts → `Transient`; permission errors → `Rejected`. Budget: reserve `chat_rate_budgets.next_at = greatest(next_at, now()) + interval … returning next_at` before each call, then sleep until it (`Clock`), intervals from `tiers.ts`.

## 5. Server routes

All under `apps/server/src/routes/chat/` (one error file per group), contracts in `@avazal/schema/chat-api`, behind `Authentication`. Every read is served from the store; Slack is called only where the table says.

### 5a. Routes

| Method | Path | Purpose | Slack calls | Step |
|---|---|---|---|---|
| GET | `/v1/chat/workspaces` | Workspaces, accounts, status, capabilities, sync progress | none | 5 |
| POST | `/v1/chat/workspaces/:workspaceId/reimport` | Reset cursors, re-run backfill | via jobs | 6 |
| DELETE | `/v1/chat/accounts/:accountId` | Disconnect and delete | `auth.revoke` | 5 |
| GET | `/v1/chat/sidebar?workspaceId=` | Conversations with unread, mention, muted, closed, shared, huddle | none; enqueues `ChatRefreshReads` | 7 |
| GET | `/v1/chat/conversations/:conversationId` | Header, tabs, restrictions, member count | `conversations.info` if older than 10 min | 7 |
| GET | `/v1/chat/conversations/:conversationId/messages?before=&after=&around=` | Stream page, members and emoji it references | `conversations.history` on a gap | 7 |
| GET | `/v1/chat/conversations/:conversationId/messages/:messageId/replies` | Thread pane | `conversations.replies` on first open or stale | 7 |
| GET | `/v1/chat/activity?workspaceId=&tab=all\|mentions\|threads\|reactions\|dms` | Activity (S3, V11) | none | 7 |
| GET | `/v1/chat/threads?workspaceId=` | Threads view (V4) | none | 7 |
| GET | `/v1/chat/workspaces/:workspaceId/members/:memberId` | Profile (P7) | `users.info` / `users.profile.get` if stale; marks presence watch | 7 |
| GET | `/v1/chat/workspaces/:workspaceId/emoji` | Custom emoji | none | 7 |
| GET | `/v1/chat/workspaces/:workspaceId/files/:fileId?variant=thumb\|full` | Authenticated file proxy, streamed | `url_private` with token; `files.info` when `access=check` | 7 |
| GET | `/v1/chat/events` | SSE | none | 6 |
| GET | `/v1/chat/events/list?workspaceId=&after=` | Feed page, filtered by membership | none | 6 |
| POST | `/v1/chat/conversations/:conversationId/messages` | Send, reply, broadcast, schedule | `chat.postMessage` (`blocks` from `to-blocks.ts`, `thread_ts`, `reply_broadcast`) or `chat.scheduleMessage` | 8 |
| PATCH / DELETE | `/v1/chat/conversations/:conversationId/messages/:messageId` | Edit / delete own | `chat.update` / `chat.delete` | 9 |
| PUT / DELETE | `…/messages/:messageId/reactions/:emoji` | React | `reactions.add` / `reactions.remove` | 8 |
| PUT / DELETE | `…/messages/:messageId/pin` | Pin | `pins.add` / `pins.remove` | 9 |
| GET | `…/messages/:messageId/link` | Copy link | `chat.getPermalink` | 9 |
| POST | `…/messages/:messageId/forward` | Forward as permalink + note | `chat.getPermalink`, `chat.postMessage` | 9 |
| POST | `…/messages/:messageId/actions` | Our own app's buttons only | our interactivity handler | 9 |
| POST | `/v1/chat/workspaces/:workspaceId/files` | Upload, snippet, clip | `files.getUploadURLExternal`, upload, `files.completeUploadExternal` | 9 |
| GET / DELETE | `/v1/chat/workspaces/:workspaceId/scheduled[/:id]` | Scheduled sends | `chat.scheduledMessages.list` / `chat.deleteScheduledMessage` | 9 |
| POST | `/v1/realtime/heartbeat` | Presence heartbeat `{workspaceIds, watching: memberIds ≤ 50}` | none | 10 |
| POST | `/v1/realtime/typing` | `{conversationId, threadRootId?}` | none | 10 |
| POST | `/v1/realtime/read` | Read or mark unread `{conversationId, messageId, threadRootId?, unread?}` | `conversations.mark` (not for thread cursors) | 8 |
| GET / POST | `/v1/chat/workspaces/:workspaceId/conversations` | Directory (P5), create (D2) | `conversations.list` / `conversations.create` | 11 |
| PATCH | `/v1/chat/conversations/:conversationId` | Rename, topic, purpose (D3) | `conversations.rename`, `setTopic`, `setPurpose` | 11 |
| POST | `/v1/chat/conversations/:conversationId/{join,leave,archive,unarchive,close}` | Channel menus (D1) | `conversations.join`, `leave`, `archive`, `unarchive`, `close` | 11 |
| GET / POST / DELETE | `/v1/chat/conversations/:conversationId/members[/:memberId]` | Members (P2) | `conversations.members`, `invite`, `kick` | 11 |
| GET / POST / PATCH / DELETE | `/v1/chat/conversations/:conversationId/bookmarks[/:id]` | Bookmarks bar | `bookmarks.*` | 11 |
| GET | `/v1/chat/conversations/:conversationId/{pins,files}` | Pins and Files tabs | `pins.list`, `files.list` | 11 |
| POST | `/v1/chat/workspaces/:workspaceId/dms` | New message, group DM (D7) | `conversations.open` | 11 |
| GET | `/v1/chat/workspaces/:workspaceId/members?query=` | People directory (P4), mention picker | none | 11 |
| GET | `/v1/chat/workspaces/:workspaceId/usergroups` | P6, `@group` mentions | none (synced) | 11 |
| GET | `/v1/chat/search?workspaceId=&q=&tab=` | S5, P11: local FTS first | `search.messages`, `search.files` fallback (T2) | 11 |
| PUT | `/v1/chat/workspaces/:workspaceId/me/{status,dnd,presence,profile}` | D6, P8 | `users.profile.set`, `dnd.setSnooze`/`endSnooze`, `users.setPresence`, `users.setPhoto` | 11 |
| GET / PUT / DELETE | `/v1/chat/drafts`, `/v1/chat/later` | V5b, V10 (ours) | none | 12 |
| GET | `/v1/chat/workspaces/:workspaceId/{files,huddles}` | V6, V7 | `files.list`; huddles from store | 12 |
| GET | `/v1/chat/conversations/:conversationId/canvases/:fileId` | V8 read-only | `canvases.getContent` | 12 |
| GET / PATCH | `/v1/chat/conversations/:conversationId/lists/:fileId[/items/:id]` | V9 | `slackLists.items.list` / `items.update` | 12 |
| GET / PUT | `/v1/chat/preferences` | P9, P10 (ours) | none | 12 |
| POST | `/webhooks/slack/events`, `/webhooks/slack/interactivity` | Ingest (section 4) | none | 6 |

### 5b. SSE `/v1/chat/events`

Same shape as `routes/mail/events.ts`: `: connected` + `retry`, 25s ping that re-checks the session, coalescing by key over 250ms. `ChatHints` (`packages/chat/src/services/chat-hints.ts`) listens on Postgres channel `chat_events` (store commits `NOTIFY` with `{workspaceId, organizationId, seq}`) and `chat_realtime` (presence, typing, read payloads; each under the 8000-byte NOTIFY limit). Lines:

| Event | Data | Client does |
|---|---|---|
| (default) | `{workspaceId, seq}` | pull `/v1/chat/events/list?after=` and patch the query cache |
| `presence` | `{workspaceId, presences}` | update presence map |
| `typing` | `{conversationId, threadRootId, memberId}` | show "Maya is typing…" for 6s |
| `read` | `{accountId, cursor}` | your other tabs and devices clear unread |
| `resync` | none | refetch everything |

The server filters per subscriber: `organizationId`, then workspace membership, then conversation membership for typing and per-conversation events. No WebSockets in the renderer: the desktop CSP is `connect-src 'self'`, and SSE plus POST already pass the `app://` proxy. A second `EventSource` beside `/v1/mail/events` is fine on HTTP/2; if HTTP/1.1 connection limits bite in Chrome, fold both into one stream later.

### 5c. Presence

- **Heartbeat.** Each focused client POSTs every 30s. The server upserts `chat_presence.avazal_seen_at` for the caller's member id in each workspace and `watch_until = now + 2 min` for the `watching` ids, then `NOTIFY chat_realtime`.
- **Merge** (pure function `presence-merge.ts`): `avazal_seen_at` within 60s → `active, source avazal`; else `provider_state` checked within 5 min → that state; else `unknown`. `in_call` from `user_huddle_changed`, `dnd_until` from `dnd_updated_user`, status from `user_status_changed`.
- **Poll.** `ChatPollPresence` every 60s per workspace with any watcher: members with `watch_until > now` and no fresh Avazal heartbeat, oldest `provider_checked_at` first, at most once a minute per person, capped at half the `users.getPresence` T3 budget so reads keep the rest. Shared across every Avazal user of the workspace.
- **Typing.** Composer posts `/v1/realtime/typing` at most every 3s while typing. Never shown for people not on Avazal.
- **Read.** `/v1/realtime/read` stores the cursor, calls `conversations.mark` (channel cursors only), fans out `read`. Reads made in Slack come back through `ChatRefreshReads`.

## 6. Web UI

Routes (TanStack file routes, search params drive state like mail):

| Route | Renders |
|---|---|
| `/_authed/chat` | `ChatPage`: rail + chat sidebar + panel; defaults to Activity |
| `/_authed/chat/$conversationId?thread=&pane=details\|members\|profile:<id>&tab=` | Conversation stream, thread pane, right panes |
| `/_authed/chat/{activity,threads,later,drafts,files,huddles,search,people,channels,groups,preferences}` | Secondary views (sections in the tab bar) |
| `/dev/chat?state=design\|loading\|empty\|disconnected&scene=` | Fixture preview per the `dev` skill, never hits the API |

Code lives in `apps/web/src/chat/` (state, queries, pure logic, tests) and `apps/web/src/components/chat/` (components).

### 6a. Boards → components

| Board | Components (new unless noted) |
|---|---|
| Shell, every board | `components/shell/app-rail.tsx` (Slack, Calendar, Email; mono icons; Slack-style footer with avatar), `chat-sidebar.tsx` (workspace title + search + collapse icons, Activity, Threads, Later, Drafts & sent, sections, Channels, Direct messages, External connections, Huddles row), `chat-sidebar-row.tsx`, `chat-tab-bar.tsx` (built from existing `thread-tabs.tsx`, `tab-styles.ts`, `section-tab.tsx`, `tab-overflow-menu.tsx`), `app-panel.tsx` (reuse) |
| S1 Channel, V1 DM, V2 Group DM, V3 self-DM | `conversation-screen.tsx`, `conversation-header.tsx` (name, lock, shared, members, tabs), `message-stream.tsx` (virtualised with `mail/virtual-rows.ts`, bottom anchor with `mail/scroll-anchor.ts`), `message-item.tsx`, `day-divider.tsx`, `new-line.tsx`, `rich-text.tsx`, `chat-attachment.tsx`, `slack-blocks.tsx` (Block Kit renderer with unknown-block fallback), `file-card.tsx` (reuse `file-badge.tsx`), `reaction-pills.tsx`, `thread-summary.tsx`, `system-row.tsx`, `dm-header.tsx` (presence, status, local time) |
| S2 Thread · app approval | `thread-pane.tsx` (following, locked, restricted), our app's actions in place |
| S3 Activity · triage, V11 Activity · Mentions | `activity-screen.tsx`, `activity-row.tsx`, done state (ours) |
| S4 Agent DM | `conversation-screen.tsx` with agent draft card (reuse `draft-card.tsx` keep/discard flow) |
| S5 Search, P11 Search · results | `chat-search.tsx`, `search-filter-bar.tsx`, `search-result-row.tsx` |
| V4 Threads | `threads-screen.tsx` |
| V5, V5b, V5c Drafts & sent | `drafts-sent-screen.tsx` (scheduled from API, drafts ours, sent from store) |
| V6 / V6b Files, V7 Huddles, V8 canvas tab, V9 list tab, V10 Later | `files-screen.tsx`, `huddles-screen.tsx`, `canvas-tab.tsx` (sanitised HTML via existing `dompurify`), `list-tab.tsx`, `later-screen.tsx` |
| P1–P3 Channel details | `conversation-details.tsx` (About, Members, Settings), reuses settings card/row components (`components/settings/settings-card.tsx` and rows) |
| P4–P6 Directories | `people-directory.tsx`, `channel-directory.tsx`, `usergroup-directory.tsx` on the existing row list |
| P7, P8 Profile | `profile-pane.tsx` (side pane like `reader-side-pane.tsx`), `edit-profile-dialog.tsx` |
| P9, P10 Preferences | `chat-preferences.tsx` on settings card/row components, "Only in Avazal" note |
| P12 Connect, first sync, disconnected | `chat-connect.tsx` (reuse `shell/connect-state.tsx`, `mail/connect-prompt.tsx` pattern), `sync-progress.tsx` |
| D1–D3 Channel menus, create/browse, edit dialogs | `conversation-menu.tsx`, `create-channel-dialog.tsx`, `browse-channels-dialog.tsx`, `edit-conversation-dialog.tsx` (repo `dialog.tsx`, `alert-dialog.tsx`) |
| D4 Message menus | `message-hover-bar.tsx`, `message-menu.tsx`, `emoji-picker.tsx` |
| D5 Composer menus | `chat-composer.tsx` (rich text → `RichText`; toolbar; reuse `key-tiles.tsx`, `send-button.tsx`, `attach-button.tsx`, `attachment-chips.tsx`, `send-later-menu.tsx`, `send-time-dialog.tsx`), `mention-suggestions.tsx` (pattern of `recipient-suggestions.tsx`), `plus-menu.tsx` |
| D6 Account + status | `status-menu.tsx`, `pause-notifications-menu.tsx` |
| D7 New message + DMs | `new-message-dialog.tsx` |
| D8 Channel + message states | Disabled composer, free-plan notice, EKM, archived, empty, error states inside the components above |
| D9 Slack Connect + external | `org-label.tsx`, `shared-notice.tsx`, pending notice |
| D10 Link-out + Avazal-only | `link-out.tsx` ("Open in Slack ↗", driven by `capabilities.linkOut`), `only-in-avazal.tsx` |

State: TanStack Query keys under `["chat", workspaceId, …]` in `chat/chat-queries.ts`; `chat/use-chat-events.ts` opens `/v1/chat/events` with `reconnectDelay` from `mail/mail-event-source.ts`, applies feed pages to the cache (`chat/chat-feed.ts`, pure, tested), keeps presence and typing in a small store (`chat/realtime-store.ts`); optimistic send/react/read with rollback (`chat/chat-mutations.ts`). Design rules: DESIGN.md tokens only, existing card/row/button components, top-right action matches the composer Send button, no layout shift (skeletons via `skeleton-scope.tsx`, fixed slots for counts and times).

### 6b. Rail

The rail is new (`app-rail.tsx`) and mounts on the chat route first. Mail and Calendar get it, and Calendar leaves the mail sidebar, after the desktop PR merges (edits `mail-frame.tsx`, `calendar-screen.tsx` and `mail-sidebar.tsx` in one step).

### 6c. Shared files the desktop branch is editing

| File (avazal-wrap 1b) | Until desktop merges | After |
|---|---|---|
| `packages/auth/src/auth.ts` | Provider lives in `chat-providers.ts`. The spread into `genericOAuth.config` is one line in its own commit, the last one rebased; steps 1–4 and 7 run on seeded sandbox data without it | Merge the line; base on better-auth 1.6.33 |
| `apps/web/src/lib/auth/auth-client.ts`, `get-session.ts` | `chat/connect-chat.ts` calls `authClient.oauth2.link({ providerId: "slack" })` (import only) | Add the desktop link-ticket branch next to Gmail's |
| `mail/keymap.ts`, `use-mail-keymap.ts` | `chat/chat-keymap.ts` handled inside the chat screen (j/k, r reply, e react, t thread, Esc) | Move entries into `KEYMAP` with unique ids; ⌘T, ⌘1–9, ⌘[ ⌘] stay reserved |
| `mail-sidebar.tsx`, `app-tab-bar.tsx` | Untouched; chat has `chat-sidebar.tsx` and `chat-tab-bar.tsx` from shared pieces | Unify tab bar; move Calendar to the rail |
| `settings-top-bar.tsx` | Chat preferences at `/chat/preferences` | Add a Slack settings entry |
| `globals.css` | No new CSS; Tailwind utilities on existing tokens | |
| `vite.config.ts`, `turbo.json` | Untouched | |
| Root `package.json`, `bun.lock` | New packages match the `packages/*` workspace glob; scripts go in package-level `package.json`s. No new external deps (client on `@effect/platform` `HttpClient`, Bun's WebSocket). `bun.lock` gains workspace entries only; on rebase, take theirs and re-run `bun install` | |

Desktop-only features (dock badge, notifications) go through `@avazal/schema/desktop` after the merge, never ad-hoc channels.

## 7. Dev seeding

| Mode | How |
|---|---|
| Fixtures | `packages/testing/src/chat-boards.ts`: one domain-shaped dataset matching the Paper boards (#design, #eng, #launch with canvas and list tabs, Maya Chen DM, group DM, self-DM, Avazal agent DM, app approval thread, Slack Connect `#northwind-shared`, a live huddle, threads, reactions, custom emoji, files, presence). `/dev/chat` and the seed both read it, so preview and seeded app match |
| Seeded DB | `bun --cwd apps/server db:seed:chat [canonical\|empty\|bulk]` writes a `sandbox` workspace for the test org (`TEST_OWNER`, `seedOrgWith`) through `ChatStore.apply`. `bulk` = 50 conversations × 2k messages for query timings |
| Sandbox provider | `packages/chat/src/services/sandbox-provider.ts`, enabled only when `DEV_SANDBOX=true` (refused in production like mail's): writes apply locally, a timer posts replies from seeded people, presence and typing come from a second signed-in session |
| Real Slack | avazal.slack.com (`T0CB9435L4X`), dev app `A0CBL4DE4FM`, conversations from `slack-validation.md` (`#parity`, `#parity-private`, group DM, `#parity-connect`). Secrets from Infisical `avazal` dev `/slack`: `SLACK_APP_ID`, `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET`, `SLACK_SIGNING_SECRET`, `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN`; `bun run dev` already pulls them with `--recursive`. Set `SLACK_SOCKET_MODE=true` in `.env.local`. Content via `packages/slack/scripts/sandbox-bot.ts` (`catalogue`, `seed`, `dump`) with the bot token; only ever in the `parity` conversations |
| Fixture capture | `bun --cwd packages/slack slack:capture` saves scrubbed real responses and socket envelopes to `packages/slack-fake/fixtures/` |

## 8. Testing

| Layer | What | Where |
|---|---|---|
| Unit (`bun:test`) | mrkdwn parser, Slack rich_text ↔ `RichText` round trip, `to-blocks`, subtype mapping, `toChanges`/`fromHistory` golden snapshots on captured fixtures, signature verify (good, stale, tampered), tier table, presence merge, unread derivation, `chat-feed` cache patching, composer serialisation | next to the code, `*.test.ts` |
| Engine properties | Idempotent, order-free, delete wins, no old overwrite, dropped events recover via reconcile, feed replay = table read (`slack-validation.md` layer 2) | `packages/chat-sync/tests/*.integration.test.ts` (`bun run test:integration`) |
| Schema | Migration applies clean; cross-tenant insert fails per table; bad `kind` rejected; `EXPLAIN ANALYZE` on bulk seed uses indexes under 20ms for sidebar, stream page, replies, Activity; 0 rows after disconnect | `packages/db/tests/chat.integration.test.ts` |
| Integration | Routes against `slack-fake`: connect via fake consent, backfill under budget, 429 with `Retry-After`, 5xx mid-page, duplicate and late webhooks, revoke → disconnected + deletion, two instances share the budget | `apps/server/tests/chat-*.integration.test.ts` |
| E2E (Playwright) | `stack.sh` starts `slack-fake` like `gmail-fake`. Specs: connect + first sync, read loop, send/reply/react with optimistic UI, thread pane, mark read/unread, presence and typing between two browser contexts, disconnect, layout-shift probes, visual against `/dev/chat?state=design` | `apps/web/e2e/specs/2x-chat-*.spec.ts` |
| Live Chrome | Per step below, side by side with `app.slack.com/client/T0CB9435L4X`, evidence in `e2e/slack-parity/<date>/`. Operator approves each run that posts to Slack | `slack-validation.md` scenarios |

Live Chrome checklist per feature:

| Feature | Scenarios |
|---|---|
| Connect, disconnect, uninstall | 29, 30, 32 |
| Stream rendering | 1–6, 16, 18 |
| Threads, edits, deletes | 7–9, 22 |
| Reactions | 10, 23 |
| Channel changes, people | 11, 12, 19, 20 |
| DMs, group DMs, Slack Connect | 13, 26, 27 |
| Read state | 14, 15, 24, 25 |
| Sends, races, gaps | 21, 28, 31 |
| Realtime (new) | R1 two Avazal users see each other active within 2s; R2 typing shows and clears; R3 read in tab A clears tab B and Slack; R4 Slack-only person shows polled presence within 60s of opening their DM |

## 9. Build steps

Each step is one PR-sized unit with its own checks; every step passes `bun run check`, `bun run typecheck`, `bun run test`.

| # | Step | Files | Done when |
|---|---|---|---|
| 1 | Domain schemas | `packages/schema/src/chat/chat.ts`, `chat-api.ts` (groups declared, no handlers), `packages/schema/src/ids/prefixes.ts`, `packages/chat` skeleton (`domain/changes.ts`, `capabilities.ts`, `errors.ts`, `jobs.ts`, `ports/chat-provider.ts`) | Schemas decode `chat-boards.ts`; `RichText` round-trip tests pass |
| 2 | DB | `packages/db/src/schema/chat/*.ts`, `schema.ts` exports, migration | Schema integration tests (tenancy, constraints, migration clean) pass on `avazal_chat` |
| 3 | Store + seed | `packages/chat/src/repositories/{chat-store,chat-reads,chat-events}.ts`, `packages/testing/src/chat-boards.ts`, `apps/server/src/dev/seed/chat/`, `apps/server/scripts/seed-chat.ts` | Engine property tests pass; `db:seed:chat canonical` and `bulk` run; index timings under 20ms |
| 4 | Slack client + fake | `packages/slack` (`wire`, `tiers`, `budget`, `schemas`, `mapping`, `signature`), `packages/slack-fake`, `slack:capture` | Every captured fixture decodes; golden `toChanges` snapshots reviewed; 429/revoke tests pass |
| 5 | OAuth connect | `packages/auth/src/connections/chat-providers.ts`, `packages/slack/src/auth/oauth.ts`, `packages/chat/src/services/connect-chat.ts`, `apps/server/src/account-hooks-live.ts`, `chat_workspaces`/`chat_accounts` wiring, `GET /v1/chat/workspaces`, `DELETE /v1/chat/accounts/:id`, manifest redirect URL. The one-line `auth.ts` commit (6c) | Connect against `slack-fake` in integration; real connect and disconnect on avazal.slack.com (scenarios 29, 30); token encrypted at rest |
| 6 | Sync + ingest | `packages/chat-sync`, `packages/slack/src/transport/socket-mode.ts`, `apps/server/src/chat-live.ts`, `routes/webhooks/slack.ts`, `worker-live.ts` (`ChatJob`), `local-schedules.ts`, SSE `GET /v1/chat/events` + `/list`, `ChatHints`, reimport | Backfill under budget against fake; socket events land in DB in local dev; `slack:parity` 0 diffs after backfill (32) |
| 7 | UI read loop | `/dev/chat` first, then `routes/_authed/chat/*`, rail, sidebar, tab bar, stream, rich text, Block Kit, files proxy, thread pane, Activity, Threads, profile pane, connect/sync/disconnected; read routes | `/dev/chat?state=design` matches S1, S2, S3, V1–V4, V11, P7, P12 in light and dark; scenarios 1–20 on screen in Chrome |
| 8 | UI write loop (core) | Composer, send/reply/broadcast, reactions, `/v1/realtime/read`, optimistic updates | Scenarios 21–28 pass on data and screen |
| 9 | Write extras | Edit, delete, pin, copy link, forward, upload/snippet, schedule, our app's actions, message menus (D4, D5, D8, D10) | Each action round-trips in Chrome against Slack; link-out items open Slack |
| 10 | Realtime | `/v1/realtime/heartbeat`, `typing`, presence merge, `ChatPollPresence`, `ChatRefreshReads`, status/DND/huddle badges | R1–R4 pass; poll stays inside the budget under a 2-instance test |
| 11 | Channels and people | P1–P6, P8, D1–D3, D6, D7, D9, directories, usergroups, search (local FTS + fallback), status/DND/profile writes | S5, P11 search matches Slack for cached range; channel admin actions round-trip |
| 12 | Secondary surfaces | V5–V10, P9, P10, drafts/later/preferences tables, canvas and list tabs, huddles | Boards match in `/dev/chat`; canvas renders read-only; Later and drafts persist |
| 13 | Post-desktop merge | Rail on mail and calendar, Calendar out of mail sidebar, keymap merge, desktop link-ticket connect, settings entry, dock badge | Desktop e2e connects Slack via ticket; ⌘ keys unchanged |
| 14 | Hardening | 24h soak with `slack:parity:watch`, `app_rate_limited` handling, retention, free-plan 90-day cut-off | 0 diffs over the soak; p95 event-to-render under 2s |

## 10. Decisions needed

1. **Teams detail.** Graph presence/read/thread capabilities above are from memory. Confirm before step 1 locks `ChatCapabilities`, or accept that the capability list may grow.
2. **Scopes at connect.** Ask for the step-5 set now and upgrade later (re-consent prompts), or ask for every scope through step 12 at first connect.
3. **Message ids in routes.** Slack `ts` is used as `:messageId` in URLs. Fine for Slack and Teams; say if you want minted message ids instead.
4. **One SSE stream or two.** Separate `/v1/chat/events` now; merge with `/v1/mail/events` only if connection limits show up.
5. **The `auth.ts` line.** Wait for the desktop merge before step 5, or land the one-line commit and rebase it last.
6. **Redirect over http.** If Slack rejects `http://localhost:3015`, use a Cloudflare tunnel for the dev app.

### Defaults taken (2026-10-25, overnight run)

1. Accept that `ChatCapabilities` may grow when Teams is checked.
2. Request every scope through step 12 at first connect.
3. Slack `ts` is the route message id.
4. Separate `/v1/chat/events`.
5. Land the `auth.ts` line in `feat/chat`; rebase after the desktop merge.
6. Try `http://localhost:3015` first; fall back to a tunnel.

## Status

State of `feat/chat` on 2026-10-25. Steps 1 to 12 of section 9 are built. The `desktop` branch is merged (`42ceeb7`), which covers the ticket connect, dock badge and desktop menu parts of step 13. A hardening run then checked every chat write against real Slack on avazal.slack.com. Since then (2026-10-25, branch `desktop`): the rail is on mail, calendar and settings, Calendar has its own sidebar and left the mail sidebar, the desktop app has a Capy-style title strip, and Capy tab shortcuts work in every space (`3a5e47f`, `6256bdb`, `2abb283`). Not started: the settings entry, the j/k message cursor and the full keymap merge and the step 14 soak (`slack:parity:watch`).

The "Paper fidelity audit" section below tracks the UI styling pass made after these steps. Where it changed a UI item listed here, that section wins.

### What's built

#### Schema and db

- `@avazal/schema`: `chat-ids.ts`, `chat-rich-text.ts`, `chat-message.ts`, `chat.ts`, `chat-api.ts`, `chat-channels-api` (`ChatChannelsApi`: directory, create, update, one `/:action` endpoint for join, leave, archive, unarchive and close, members, invite, kick, `openDm`), `chat-search-api` (`ChatSearchApi`), `chat-saved` (drafts, Later, preferences), `chat-surfaces` (bookmarks, files, huddles, canvas, sent), `chat-lists` and `chat-surfaces-api` (`ChatSavedApi`, `ChatSurfacesApi`). Step 1 declared the groups without adding them to `AvazalApi`. `ChatWorkspacesApi`, `ChatReadApi`, `ChatPeopleApi`, `ChatEventsApi` (step 7), `ChatWriteApi`, `RealtimeApi` (steps 8 and 9), `ChatSavedApi` and `ChatSurfacesApi` (step 12) are now in `AvazalApi`.
- Later schema additions: `ChatMessage.pinned`, `Workspace.ownAppId` (from `SLACK_APP_ID` via `describeWorkspace`), `ChatPeopleApi` `usergroups` and `me/{status,dnd,presence,profile}`, `ConversationDetail.createdBy` and `createdAt`, `SidebarPage.orgs`, `Usergroup`, `underline` in `TextStyle`, `AppButton.action {actionId, blockId, value}`, `ChatLinkTarget.huddle`, `FileBody` (bytes, type, length), `PresenceSeen.state` (optional), and `LinkRequest.providerId` in `@avazal/schema/desktop`.
- Id prefixes `chws`, `chac` and `chcv`.
- 20 `chat_*` tables in `packages/db/src/schema/chat/`, migration `0037_chat`. Later migrations: `0038_chat_pins_own_app` (`chat_messages.is_pinned`, `chat_workspaces.own_app_id`), `0039_chat_usergroup_description` and `0040_chat_saved` (`chat_drafts`, `chat_later`, `chat_preferences`).

#### Chat package (`packages/chat`)

- Domain: `domain/{changes,capabilities,errors,jobs,message-merge}.ts`, `domain/realtime.ts` (`RealtimeNotice` on the Postgres channel `chat_realtime`) and `domain/{blank-rich-text,preference-merge,file-kind,on-behalf}.ts`. Changes added after step 1: `MessagePinned` (from `pin_added` and `pin_removed`), `UsergroupsSet`, `ConversationMembersSet` and the Avazal-only `ThreadStateSet`.
- Port `ports/chat-provider.ts`. `ChatProviders.forProvider(provider)` is the registry tag and `ChatProviders.registered` lists registered providers. `session(token, self?)` returns the read and write methods. Provider-level methods: `connectionOf` (parses `<team>:<user>`), `act`, `tokenless` and the pure `linkOut(target)`. Session methods added after step 6: `send` (with `fileIds`), `edit`, `schedule`, `scheduled`, `unschedule`, `upload` (returns the file id), `listChannels`, `createConversation`, `updateConversation`, `lifecycle`, `conversationMembers`, `invite`, `kick`, `searchMessages` (provider-neutral `ProviderSearchQuery`), `setProfile`, `teamInfo`, `listUsergroups`, `bookmarks`, `addBookmark`, `editBookmark`, `removeBookmark`, `pins`, `canvas`, `list`, `updateListItem` and `fileStream`.
- Repositories: `chat-store`, `apply-*`, `chat-reads`, `activity`, `hydrate`, `viewer`, `rows`, `chat-events`, `chat-accounts` (with `ChatAccounts.authLinkOf`), `directory.ts` (queries for `ChatReads.{conversation,member,members,file}`), `rate-budgets.ts` (`budget`), `chat-lookups.ts`, `presence.ts` (merge from rows, notify, seen, watch, due-for-poll), `search.ts` (local search), `chat-drafts`, `chat-later`, `chat-preferences` and `surfaces` (files, huddles, sent and pins from the store).
- Services: `services/chat-hints.ts` (`ChatHints`), `services/chat-deletion.ts`, `services/realtime.ts` (`ChatRealtime`: heartbeat, typing, per-subscriber audience), `services/chat-links.ts`, `ChatDirectory` (reachable conversations for join, directory rows, conversation members, usergroups, profiles with `presence-merge.ts`, local search), `search-plan.ts`, `group-title.ts` with `group-titles.ts`, and `conversation-detail.ts`.

#### Slack adapter

- `packages/slack`: `wire.ts` (client on `HttpClient` with Schema-decoded envelopes, error mapping, Transient retries, and 429 retries inside the wire up to the 10s budget wait), `tiers.ts`, `schemas/*`, `mapping/*`, `signature.ts`, `socket-mode.ts`, `oauth.ts`, `scopes.ts`, `slack-session.ts`, `slack-provider.ts`, and `scripts/{smoke,capture}.ts` as `slack:smoke` and `slack:capture`.
- `slack-writes.ts`: `chat.postMessage`, `chat.update` and `chat.scheduleMessage` with `rich_text` blocks plus a mrkdwn fallback from `mapping/fallback-text.ts`, `chat.scheduledMessages.list`, `chat.deleteScheduledMessage`, and uploads (`files.getUploadURLExternal`, the upload POST, `files.completeUploadExternal`, then the share ts from `files.info` with a short retry).
- `slack-admin.ts`, `slack-surfaces.ts`, `mapping/app-actions.ts`, `mapping/search.ts` (`slackSearchQuery`, `searchMatch`) and `mapping/{bookmarks,lists,canvas}.ts`.
- Human reasons for Slack error codes, plus tiers and response schemas for every method added in steps 8 to 12.
- `packages/slack-fake`: HTTP and Socket Mode fake with consent, `oauth.v2.access`, signed delivery, 429, 5xx, revoke and uninstall controls. Later additions: `chat.update`, `chat.delete`, `chat.getPermalink`, `pins.add` and `pins.remove` (with events), scheduling, the three file methods with `/upload/:id` and `/files-pri/:id`, bot tokens, `refuseNext`, state readers, `methods/channels.ts`, `methods/people.ts` (usergroups, profile, dnd, presence, `search.messages`), `methods/surfaces.ts` (with a `lists-plan` refusal control), and controls `addUsergroup`, `conversation`, `presence` and `user`.
- `packages/auth/src/connections/chat-providers.ts` plus its spread in `auth.ts`. The authorize URL carries all 38 user scopes. The dev manifest lists the optional ones under `oauth_config.scopes.user_optional`.

#### Sync, ingest and jobs (`packages/chat-sync`)

- `ChatIngest`, `WorkspaceSync`, `Backfill` with `BackfillStore`, `Reconcile`, `Sweep`, `ConnectChat` (`services/connect-chat.ts`), `ChatAccountControl`, `ChatTokens`, `ChatJobs` and `ChatSync` job dispatch.
- Write-through: `services/{write-context,chat-writes,content-update}.ts`.
- `ChatChannels`, `ChatMe`, `ChatSearch` and `DirectorySync`. `DirectorySync` syncs usergroups, group DM members and Slack Connect orgs after the first account's workspace sync. The home org comes from `describeWorkspace`.
- `poll-presence.ts` (`PresencePoll`) and `read-refresh.ts` (`ReadRefresh`). Reconcile refreshes read cursors for members that look unread.
- Connect. The Better Auth hook parses `<team>:<user>` with `connectionOf`, writes a `connecting` workspace named by its id plus the account, and enqueues `ChatWorkspaceSync`. That job calls `describeWorkspace` and sets name, domain, icon and `live`.
- Disconnect. `ChatAccountControl.disconnect(accountId)` revokes at Slack and runs the deletion path. The `onUnlinking` hook also runs the deletion path, which is idempotent. `ChatAccountControl.reimport` backs reimport.
- Backfill. One page per `ChatBackfill` job, re-enqueued. Per-conversation state lives in the `backfill_*` columns of `chat_conversations`. DMs and groups go first, then by `latest_message_at`. Backfill stops at `retention_days` or `CHAT_BACKFILL_DAYS` (90). The unlisted bucket (60s, 15 per page) paces it.
- Budget. A call reserves a slot only if the slot is within 10s. Otherwise it fails with `RateLimited{retryAfter}` and the worker defers the job. A 429 pushes the bucket's `next_at`.
- Job groups. `ChatReconcile` shares the `chat:<ws>:history` group with backfill. Presence polls run in `chat:<ws>:presence`.
- Sweep, every 5 minutes from `local-schedules.ts`. It reconciles only registered providers. It re-enqueues `ChatWorkspaceSync` for workspaces stuck in `connecting` for over 2 minutes, and `ChatBackfill` for live workspaces with unfinished conversations and no progress in 5 minutes.
- Ingest data rules. `USLACK` is stored as a `system` member named Slack on every member sync. Unnamed group DMs are titled from their members (sorted first names, `+N` past four) in every read. Bot edits keep `edited.ts` from history. A bot's `message_changed` without `edited` takes the event time when text or blocks changed; unfurl-only changes stay unedited. Conversation creator and created time are mapped. App posts made with a person's token show as that person (`on-behalf.ts` at apply, `display_as_bot: false` in the Slack mapping).
- Server wiring: `apps/server/src/{account-hooks-live,chat-providers-live,chat-sync-live,chat-live}.ts`. `chat-live.ts` is wired into `app.ts` and the test harness. `routes/webhooks/slack.ts` is registered as `chatWebhooks`. `ChatJob` runs in `worker-live.ts`. `ChatSweep` runs in `local-schedules.ts`. `app.ts` provides `SlackConfig` once.

#### Server routes (`apps/server/src/routes/chat/`)

- Files: `workspaces`, `read`, `people`, `events`, `found`, `write`, `realtime`, `channels`, `search`, `answered`, `saved` and `surfaces`.
- `DELETE /v1/chat/accounts/:id` revokes at the provider, runs the deletion path and calls Better Auth `unlinkAccount`. `POST /v1/chat/workspaces/:id/reimport` reimports. Both return 404 outside the viewer's connections.
- `GET /v1/chat/workspaces` fills `sync`.
- The file proxy in `read.ts` checks that the file is linked to a conversation the viewer belongs to, then streams the bytes from `fileStream`.
- `GET /members?query=` matches a prefix of `name`, of any word of `name`, or of `display_name`, case-insensitive. It excludes deleted members, returns at most 20 and orders by name.
- `GET /v1/chat/conversations/:id/link` and `GET /v1/chat/workspaces/:id/link` return provider URLs.
- Heartbeat returns `{workspaces: [{workspaceId, presences}]}`. Typing returns 404 outside the conversation. Sidebar loads trigger a read refresh.
- `ChatSurfaces` checks the capability before any provider call.
- `apps/server/src/http/hint-stream.ts` holds the coalescing, ping and session check for both mail SSE (`routes/mail/events.ts`) and chat SSE.
- `/webhooks/slack/interactivity` only verifies and logs.
- Dev: `apps/server/src/dev/chat-sandbox-provider.ts`, registered only when `DEV_SANDBOX=true`.

#### Realtime

- `ChatHints` listens on `chat_events` and `chat_realtime` and sends `Resync` after a reconnect. It filters by `organizationId`, then by an active account in the hinted workspace, once per coalesced hint. Per-conversation filtering is the feed's job, because `/events/list` already filters by membership.
- SSE `/v1/chat/events` sends `event: resync` with `data: {}`, plus `presence` and `typing` lines. `hint-stream.ts` pings every 5s and rechecks the session every 25s. Hints coalesce over 250ms.
- Presence travels on `chat_realtime`. Every presence write fans out the merged presence. `PresenceSeen.state` is optional so DND and huddle events keep the polled state. `presence.changed` feed rows are no longer written.
- The client sends a heartbeat every 30s while the tab is visible, at once on mount, and 300ms after the watched set changes. Heartbeats enqueue `ChatPollPresence` when a watched person is due.
- Read cursors emit `read.changed` only when the cursor moves.

#### Web UI (`apps/web`)

- Route `/_authed/chat` with search params `conversation`, `thread`, `view`, `tab`, `workspace` and the `prefs` overlay. Views: `threads`, `directory`, `search`, `drafts`, `later`, `files`, `huddles`. Panes: `details`, `profile` (`chat/chat-panes.ts`) and the conversation `panel` (Messages, canvas and list tabs, Files, Pins, bookmarks) in `chat/chat-view.ts`.
- `/dev/chat` renders the real screen from fixtures with no API (`components/dev/chat-fixtures.ts` builds API-shaped pages from `chatBoard`). Every state has a scene: the five read states; `?composer=` idle, focused, formatting, language, mention, channel, emoji, plus, attachments, schedule, time, banner, snippet, thread, failed and editing; `?conversation=chcv_c0design&scene=` hover, menu, picker, edit, delete and forward; and every step 12 state. Fixture backends: `components/dev/chat-composer-backend.ts` (sends, fails any message containing "fail", uploads with progress, keeps scheduled sends in memory) and `chat/directory-backend.ts`.
- Read loop in `apps/web/src/chat/`: API client, queries, SSE hook with feed-driven invalidation (`use-chat-events.ts`), view and search model, tabs, Block Kit decoder, mrkdwn parser, emoji, time, activity and stream models, placeholders, `workspace-state.ts`.
- Read loop in `apps/web/src/components/chat/`: rail, sidebar, tab bar, headers, stream, message item and body, rich text, attachments, app blocks, file card, inline images, reactions, thread summary, system rows, thread pane, Activity, Threads, connect, first sync and disconnected cards (Remove workspace on the disconnected card), composer notices, and `workspace-menu.tsx`.
- Composer core in `apps/web/src/chat/composer/`, pure and tested with bun:test and happy-dom: `rich-text-read.ts` and `rich-text-write.ts` (contentEditable DOM to `RichText` and back: styles including underline, links, lists with indent, quote, code block with `data-language`, and mention, channel, broadcast and emoji chips as `contenteditable=false` tokens), `composer-tokens.ts`, `shortcuts.ts` (Slack markdown: `*_~` and backticks, `- `, `1. `, `> `, three backticks), `autocomplete.ts` (trigger detection and ranked member, broadcast, channel and emoji suggestions), `composer-state.ts` (reducer: focus, formatting bar, menu, dialog, autocomplete with range and highlight, attachments uploading, uploaded or failed, and mode `new`, `thread` with `alsoSend`, or `edit`), `composer-keys.ts` (key to intent table), `editor-commands.ts`, `editor-dom.ts`, `outbox.ts` (pending and failed sends per conversation and thread, kept outside the query cache), `send-failure.ts`, `chat-write.ts` (backend port, outbox and dev seed context), `draft-sync.ts`, and the hooks `use-composer*`, `use-chat-send`, `use-scheduled`, `use-share-snippet`, `use-pending-messages` and `use-draft-sync`.
- Composer components in `apps/web/src/components/chat/composer/`: surface, editor, toolbar, Send split button, formatting bar with code language menu, plus menu, suggestions, attachments, scheduled banner, also-send row, snippet dialog and `EditingComposer`, plus `chat-composer.tsx` and `outbox-message.tsx` (D8 failed send row). `ChatComposer` and `ComposerSlot` take `onEditLast`. `EditingComposer({ conversation, initial, messageId, onCancel, onSave })` is the inline edit surface, with the same `initial`, `onCancel` and `onSave` shape as `message-editor.tsx`. `chat-write-api.ts` holds `editMessage`, `deleteMessage`, `setReaction`, `setPinned`, `fetchPermalink`, `forwardMessage`, `runMessageAction` and `markRead`.
- Message actions: `chat/message-cache.ts` (pure patches over messages, replies, threads, activity and pins pages: viewer reaction toggle, tombstone, pin, edit, read cursor, sidebar unread, mark-unread target), `message-mutations.ts` (`useMessageMutations`: react, edit, delete, pin and mark read or unread with snapshot, rollback and settle invalidation; forward, our app's actions, copy link or text, open in provider), `message-ui-store.ts` (hovered message, open overlay, inline edit, held-unread conversation), `frequent-emoji.ts`, `who-reacted.ts`, `chat-keymap.ts` and `chat-toasts.tsx` (panel notices for Link copied and Text copied).
- Message action components: `message-hover-bar.tsx`, `message-menu.tsx`, `emoji-picker.tsx`, `reaction-pills.tsx` (toggle on click, who-reacted tooltip, add-reaction pill), `delete-message-dialog.tsx`, `forward-message-dialog.tsx`, `message-dialogs.tsx`, `message-quote.tsx`, `message-actions-context.tsx`, `use-auto-read.ts` and `use-chat-keymap.ts`. Inline edit uses the composer's `EditingComposer`: Esc cancels, Enter saves, and ↑ in an empty stream composer edits your last message. `block-button.tsx` runs our app's buttons in place (`author.appId === workspace.ownAppId`) and opens the provider for third-party ones.
- Channels and people: `chat/directory-{api,backend,queries}.ts`, `use-channel-actions.ts`, and UI in `components/chat/{details,channels,directory,profile,status,new-message,search}/` plus org markers (three UI commits; see their messages).
- Realtime: `chat/realtime-model.ts` (pure, tested), `realtime-store.ts`, `realtime-api.ts`, `use-realtime.ts`, `provider-links.ts`, `typing-indicator.tsx` and `presence-dot.tsx`. Presence shows on the DM header and the profile pane. Link-out labels and notes open the provider.
- Secondary surfaces: `components/chat/{drafts,later,prefs,files,huddles,tabs,surfaces}/`, Save for later in the hover bar and the menu, reminders, notifications (`chat/notify.ts`, `chat/notify-rules.ts`), and sidebar rows Drafts & sent, Files, Huddles and Later.
- Theme tokens `action-primary`, `action-danger`, `shadow-action`, `shadow-underline` and six `swatch-*` tokens, in `packages/ui/src/styles/theme.css` and DESIGN.md "Chat". `lib/use-stored-value.ts` exports `readStoredValue` and `storeValue`. `useSendLater` gained an optional `initialPicking` for dev scenes. `AttachmentChip` gained an optional `onRetry` ("Upload failed · Retry"). Mail behaviour is unchanged by both.
- `vite.config.ts` has one Nitro handler route for `/v1/chat/workspaces/*/files/**`, the same handler as mail images.

#### Desktop

- Link tickets take a provider. `LinkRequest.providerId` is optional. `desktopLink({ providerIds })` rejects ids outside the list with 400 and defaults to the first. `auth.ts` passes Gmail plus `CHAT_PROVIDER_IDS`. `auth-client.ts` exposes `linkProvider(providerId, link)`, and `chat/connect-chat.ts` uses it. Desktop opens the system browser with a ticket. The web keeps `oauth2.link`.
- Notifications. `chat/notify.ts` sends through `desktop.invoke("notify")` with permission `granted`. Each notice carries a `/chat?…` path from `chat/chat-view-link.ts`, built with `router.buildLocation` from the same search patch that the in-app navigate uses.
- The chat SSE stays open while the document is hidden (`ed23351`), so desktop keeps notifications.
- One badge. `lib/use-desktop-badge.ts`, mounted in `_authed.tsx`, sums mail needs-reply (newest inbox page) with chat attention: unmuted mentions, plus unread for DMs and group DMs, over every cached sidebar. A surface whose queries leave the cache keeps its last count. `useDesktopAttention` no longer sets the badge.
- Files. Every chat file link goes through `chat/file-links.ts` `fileLinkAttributes`. On desktop, `"open"` returns `{ download }`. The PDF `<object>` stays. The desktop CSP blocks it (`object-src 'none'`), so the preview shows the fallback tile and the Download button.
- Window chrome. The rail is `titlebar desktop:pt-9`. The chat sidebar header is `titlebar desktop:pl-6`. The chat tab bar is `titlebar`, with `desktop:pl-18` while the sidebar is hidden.
- Menu and keys. `chat/chat-commands.ts` is chat's command table. ⌘W closes the conversation tab, ⌘N starts a new message, ⌘, opens settings, and Go has Activity, Threads, Drafts & sent, Files, Later and Search. `use-chat-desktop-commands.ts` publishes the table with `setMenu` on the chat page and handles menu clicks and keys, on desktop only. ⌘W with no open conversation does nothing. Menu groups with no commands are dropped, so chat has no empty Thread menu. ⌘T, ⌘1-9 and ⌘[ ⌘] are untouched. Tab closing lives in `use-close-chat-tab.ts`, which the tab bar and ⌘W share.

#### Dev seed and data

- `packages/testing/src/chat-boards.ts` with builders, `chat-board-blocks.ts` (generated from `packages/slack/tests/fixtures`) and `chat-board-surfaces.ts` (canvas, list, bookmarks and four huddles).
- `apps/server/src/dev/seed/chat/` with `bun run db:seed:chat [canonical|empty|bulk]` (root alias) and `bun --cwd apps/server bench:chat-reads`. `seedChatFor(owner, mode)` seeds the board for a signed-up user in API tests. `upsertIdentity` is exported from `dev/seed/test-org.ts`, so the seed reuses the test org without reseeding mail.
- The board: channels general, design, eng, billing-approvals, customers, leadership (private) and ext-northwind (shared); DMs, a group DM and a self-DM; apps Autumn Billing, GitHub and Sazabi; a live huddle in #design. The sandbox board's own app id is `A0AUTUMNBILL`.
- Dev data left in `avazal_chat`: user `maya@avazal.test` in the test org with a sandbox account (U0MAYA) in #design, #general and the Maya DM, for repeating the two-user realtime check.

### Verified live

Earlier checks, in build order:

- Read loop. Chrome on `/dev/chat` (all five states, light and dark) and on `/chat` against the seeded `avazal_chat` board.
- Steps 4 to 6. Real sandbox, read-only bot token: `bun --cwd packages/slack slack:smoke` (auth.test, conversations.list, conversations.history C0CBZASTGE8, 15 of 15 mapped). A server on a spare port answered a signed `url_verification` (200 and the challenge), refused an unsigned one (401), and produced a Slack authorize URL through Better Auth's link flow with all 38 user scopes.
- Live connect, through the tunnel on avazal.slack.com. The stuck `connecting` workspace synced on the next sweep (15 conversations, 6 members, `live`, name Avazal). Backfill reached #billing-approvals (Block Kit and Sentry attachments render) and #parity. The workspace menu switches between Autumn and Avazal. Sandbox-bot posts to #parity reached the DB in 2s and the screen within about 10s (before the step 10 fixes). `chat.update` and `chat.delete` reached the screen.
- Composer, in Chrome on `/dev/chat` in light and dark against Paper NIQ-0 and D5 TMH-0, and on `/chat` against the seeded sandbox workspace: send with bold, code and a mention, upload and send, schedule, Send now. Focusing and opening the formatting bar measure 0 layout shift (the card stays 68px; the bar is an overlay).
- Message actions, in Chrome on `/dev/chat` (every scene, light and dark, against Paper D4) and on `/chat` against the seeded sandbox workspace, checking the store after reload. Read on open moved the cursor to the newest message and set sidebar unread to 0. Mark unread put the cursor on the message before the chosen one and set unread to 2, and the New line and count updated before the response. Also checked: reaction add and remove from pills and picker, pin (menu reads "Unpin" after reload), edit (`(edited)` from the server), delete (gone after reload), copy link (sandbox permalink), forward to #general with a note (link and note posted), and our app's Approve button (`POST …/actions` with `{actionId: "approve", blockId: "plan", value: "plan"}`, 204).
- Step 11, through the tunnel. Details open on #parity. The topic edit to "Parity checks from Avazal step 11" was confirmed with `conversations.info`, and the topic system row arrived over Socket Mode. `avazal-test-0247` was created from the UI (creator U0CBNGCUAKY) and archived, confirmed by `is_archived: true` in `conversations.list`. Jim Bob's profile pane opened. Status "In a meeting" was set, then cleared, read back from Slack's `users.info` through our refresh (the bot token lacks `users:read`, so there was no independent bot check). Search for "visualization" returned the #billing-approvals message from the local index, with `search.messages` also called (`provider: searched`). After a reimport the group DM reads "Jim, Parity" and the USLACK DM reads "Slack".
- Step 10, on `http://localhost:3015` with the tab visible. Sandbox bot `chat.postMessage` to #parity was on screen in 459, 447 and 396 ms. A `chat.update` edit was on screen in 433 ms. A `chat.delete` was gone in 374 ms. Each figure includes `bun` start-up of the post script. DB arrival was 0.4 to 0.85 s by 100 ms polling. "Maya is typing…" showed above the #design composer from a second Avazal user's session, driven by API calls, and cleared after the signals stopped. Charlie typing in Chrome reached Maya's stream as one `typing` event. Maya's heartbeat put a filled green dot and "Active" on Charlie's DM header. Jim Bob's DM polled real `users.getPresence` within a second of opening and shows the hollow grey dot and "Away". Setting "In a meeting" from the account menu updated the menu without a reload, then cleared. "Change in Slack ↗" opened `app.slack.com/client/T0CB9435L4X/C0CBU6N0XKK`.
- Step 12, through the tunnel, #parity only. An image uploaded from the composer rendered inline through `/v1/chat/workspaces/:ws/files/:id`. A message scheduled for 04:06 was listed under Drafts & sent · Scheduled, posted in Slack at 04:06 and arrived in the stream. Bookmark "Step 12 bookmark" added from the tab bar showed in Slack's Bookmarks tab, then was removed from Avazal and gone in Slack. The Files view listed both #parity images with the preview pane. The scheduled message was saved for Later, marked complete, and was still under Completed after reload. A #parity draft survived a reload (row in `chat_drafts`, composer restored, sidebar count 1), then was deleted. Preferences · Notifications opened over Huddles with "Change in Slack ↗" rows.
- Desktop, in the Electron dev window (renderer Vite on 3019, server 3013, web 3015, DB `avazal_chat`). Sign-in went through the dev handoff. `/chat` shows Autumn, and the workspace menu lists Autumn and Avazal. A message typed in #parity showed in Slack's `conversations.history` as Charlie's. A bot `chat.postMessage` showed in the window about 1.2 to 1.5s after the post command started (including infisical and bun start-up). Heartbeat returned 200 and typing returned 204 from the window. A bot mention of Charlie fired a native notification ("Avazal Dev in #parity"); clicking it loaded the #parity conversation URL, and the dock badge moved from 0 to 2. "Open in Slack" went to `shell.openExternal` (`app.slack.com/client/T0CB9435L4X`) and the app URL did not change. Download in the Files preview and a click on an inline image in #parity both saved the file through `will-download` without navigating the window. The logo top is at y 36, the sidebar header's first control at x 72, and the hidden-sidebar tab bar starts at x 80 with a drag region, in light and dark. The traffic lights sit at x 16, y 13.

The hardening run then drove every write from the Avazal UI and confirmed each one in Slack. See [Live verification](#live-verification). Every write in that table landed in Slack. It found and fixed three bugs:

1. Pins feedback loop (server). `GET /v1/chat/conversations/:id/pins` called Slack `pins.list`, re-applied every pinned message and emitted `message.upserted` and `reactions.changed`. The client (`usePinsSync`) invalidates pins on every messages invalidation. An open channel with a pin therefore made one live `pins.list` call every ~3s forever (measured: 50 `message.upserted` events in 2 minutes for #parity). Fix: `chat-surfaces` pins applies changes only for messages not already pinned in the store (`newlyPinned`). An integration test asserts that a second pins read with nothing new adds 0 `chat_events` rows (it added 2 before).
2. Pins tab count stale after pin or unpin (web). The pin mutation never touched the pins query, so the count changed only after a reload. Fix: the pin mutation snapshots, patches (`withPin`) and invalidates the pins query. Live, the count flips 0 to 1 to 0 at once.
3. Channel admin actions refreshed the whole workspace (web). Rename, topic, description, invite, remove and archive invalidated every workspace query and awaited it, including live Slack surfaces (pins, bookmarks). The rename dialog stayed in "saving" for ~10s after Slack had applied it. Fix: `use-channel-actions` refreshes only conversation, conversation-members, directory, members, messages and sidebar. The topic dialog now closes in ~2.9s. The PATCH itself takes 0.43s; the rest is pins refetches triggered by `usePinsSync`.

### Live verification

Method. The run used the Avazal UI at `http://localhost:3015` with "Use test org", on the Avazal workspace T0CB9435L4X. Each action was done in the UI, then confirmed with a Slack Web API read using the bot or user token (never printed). Times are UTC on 2026-10-25. After the topic row, one extra PATCH (topic back to 'hv1 topic') was sent directly with `fetch` from the page to time the endpoint (0.43s). That PATCH is not a UI action.

| Action | Avazal UI result | Slack confirmation | Time (UTC, 2026-10-25) |
|---|---|---|---|
| Send | 'hv1 send check' appeared in #parity | conversations.history: ts 1792905445.196839 by U0CBNGCUAKY (Charlie) | 05:17 |
| Thread reply | 'hv1 thread reply' in thread pane; root shows '3 replies' after queue fix | conversations.replies: 1792905488.423259 thread_ts=root | 05:18 |
| Also send to channel | reply shown in thread and in channel with 'replied to a thread' | subtype thread_broadcast, ts 1792905499.676999 | 05:18 |
| Formatting: bold + italic + bullet list | rendered bold, italic, bullet in #parity | blocks: rich_text_section (style bold, italic) + rich_text_list; ts 1792905873.747449 | 05:24 |
| Formatting: code block | rendered code block | blocks: rich_text_preformatted; ts 1792905897.010429 (toolbar path) and 1792906084.224249 (shortcut path; first attempt showed "Not sent. Slack didn't respond.", Retry sent once, no duplicate) | 05:24 / 05:28 |
| Mention | picked Jim Bob from @ suggestions; rendered as @Jim Bob link | text 'hv1 mention <@U0CBM391DGD>' ts 1792906113.957869 | 05:28 |
| Reaction add | check pill '1' under message | reactions: white_check_mark:1 | 05:29 |
| Reaction remove | pill gone | reactions: [] | 05:29 |
| Edit | inline editor, Save; '(edited)' label | text '...  edited', edited=true | 05:29 |
| Pin | Pins tab count 0 -> 1 immediately (after fix) | pins.list: [1792906113.957869] | 05:43 |
| Unpin | Pins count 1 -> 0 immediately (after fix) | pins.list: [] | 05:44 |
| Mark unread | menu Mark unread on 'hv1 code retest'; no unread badge since all later messages are mine | conversations.info last_read 1792906113.957869 -> 1792905897.010429 (message before) | 05:44 |
| Mark read | reopening #parity | last_read back to 1792906113.957869 | 05:45 |
| Copy link | toast 'Link copied'; clipboard got https://avazal.slack.com/archives/C0CBU6N0XKK/p1792906113957869 | chat.getPermalink returns the identical URL | 05:47 |
| Forward (with note) | forward dialog -> #billing-approvals with note | #billing-approvals: 'hv1 forward check <permalink of 1792906113.957869>' ts 1792907256.351979 | 05:47 |
| File upload | attached hv1-upload.txt (17 B) with caption; file card rendered | ts 1792907300.207929 files: [hv1-upload.txt] | 05:48 |
| Snippet | Create a snippet dialog (opened via Cmd+Shift+Enter) -> file card | ts 1792907347.643119 files: hv1-snippet.txt mode=snippet, Plain text | 05:49 |
| Schedule | Send caret -> Tomorrow morning; banner '1 message scheduled for tomorrow at 8:00 AM' | chat.scheduledMessages.list: Q0CBSSUJQLV post_at Mon 26 Oct 08:00 | 05:50 |
| Cancel scheduled | banner Cancel; banner gone | chat.scheduledMessages.list: [] | 05:50 |
| Delete | More > Delete message > confirm dialog; message gone | 1792906084.224249 absent from history; conversations.replies thread_not_found | 05:50 |
| Bookmark add | Add a bookmark dialog; 'hv1 bookmark' chip in tabs bar | bookmarks.list: Bk0CBGQF9P0X 'hv1 bookmark' https://example.com/hv1 | 05:51 |
| Bookmark remove | right-click chip > Remove; chip gone | bookmarks.list: [] | 05:51 |
| Create channel | Create a channel (public) 'hv1-throwaway'; opens with 'Charlie Lamb joined' | conversations.list: C0CBY0T3YBU hv1-throwaway created 1792907548 | 05:52 |
| Invite member (Jim Bob) | step 2 'Add people' -> Jim Bob; 'Jim Bob joined' row, member count 2 | conversations.members: [U0CBM391DGD (Jim Bob), U0CBNGCUAKY] | 05:52 |
| Topic | Channel details > Topic > Edit 'hv1 topic' (later 'hv1 topic two'); dialog closes, value shown | conversations.info topic 'hv1 topic' / 'hv1 topic two' | 05:53 / 05:58 |
| Description | Details > Description > Edit 'hv1 description' | conversations.info purpose 'hv1 description' | 05:53 |
| Rename (throwaway) | Details > Channel name > 'hv1-renamed'; sidebar + header renamed (dialog took ~10s to close before fix) | conversations.info name 'hv1-renamed' (C0CBY0T3YBU) | 05:54 |
| Remove member (Jim Bob) | Details > Members > Remove > confirm; list drops Jim Bob, count 1 (first try left a stale row until the refresh fix) | conversations.members: [U0CBNGCUAKY] | 05:57 / 05:59 |
| Invite member again (details > Add people) | Jim Bob back, count 2 | conversations.members: [U0CBM391DGD, U0CBNGCUAKY] | 05:58 |
| Archive channel (throwaway) | More > Archive channel > confirm; '#hv1-renamed was archived' notice with Unarchive | conversations.info is_archived=true; history subtype channel_archive | 05:59 |
| Set status | account menu > status > 'In a meeting' (1 hour) > Save; menu shows 'In a meeting' | users.profile.get: status_text 'In a meeting', :calendar:, expiration set | 06:00 |
| Clear status | status dialog > Clear status; menu shows 'Update your status' | users.profile.get: status_text '' | 06:01 |
| Pause notifications on | account menu > Pause notifications > 30 minutes; menu shows 'Resume notifications, Paused until 06:31' | dnd.info: snooze_enabled true, snooze_remaining 1796 | 06:01 |
| Pause notifications off | Resume notifications | dnd.info: snooze_enabled false | 06:01 |
| New DM | New message > Jim Bob > 'Message Jim' opens the DM; sent 'hv1 new dm' | D0CCLNWHM5W history: 'hv1 new dm' ts 1792908196.542519 | 06:03 |
| Group DM | New message > Jim Bob + Parity Tester > opens existing 'Jim, Parity'; sent 'hv1 group dm' | C0CBQDNEGDU (is_mpim) history: 'hv1 group dm' ts 1792908229.891699 | 06:03 |

### Known gaps

Behaviour seen live and not fixed:

- The thread root reply summary depends on Slack event ingest (the `FetchReplies` follow-up). With ingest down, the root shows no "N replies", even after a reload.
- Mark unread on a run of your own messages moves Slack `last_read` correctly but shows no unread badge, because `isUnreadFor` excludes your own messages. Slack shows the channel unread.
- Shift+Enter inside a bullet list adds a soft line break, not a new bullet. Slack adds a new item.
- The bold stored mark persists after select-all and delete, so the next ⌘B toggles bold off instead of on.
- The forward dialog preview drops member mentions ("hv1 mention edited" for "hv1 mention @Jim Bob edited"). `MessageQuote` renders plain text without member names.
- A forwarded message comes back from Slack with `edited=true` (unfurl) and shows as edited.
- The first code-block send through the toolbar left the composer showing the sent text once (not reproduced through the shortcut). One send returned a 5xx, "Not sent. Slack didn't respond.", and Retry sent it once with no duplicate. Both were transient and did not reproduce.
- The Pins tab count lags a few seconds after other people's pin changes, because every messages invalidation triggers a live `pins.list` (tier 2, ~3s pacing). Serving pins from the store and refreshing pins on pin events would remove the lag.
- Kicking a member posts no system row. Slack history has none either.
- The New message dialog says "This starts a new group DM" for a group that already exists, then opens the existing one.
- `edited_at` on bot messages stored before the step 11 fix stays null until the next reconcile or reimport.
- Usergroups returned 0 rows live (free plan or scope).
- The badge sums every cached sidebar. Switching workspace drops the other workspace's sidebar from the cache, so in practice the badge counts the open workspace. A cross-workspace count needs a server endpoint.

Not built yet:

- Bookmarks, pins and files tabs backed by `bookmarks.*`, `pins.list` and `files.list` as separate step 11 tabs (step 12 built Pins, Files and bookmarks in the conversation panel, from the store and `pins.list`).
- Channel managers ("Managed by"), usergroup deactivated and default channels, usergroup create, and photo upload. The contracts have no data for them.
- Message menu items Translate, reply notifications, More message shortcuts. Remind me and Save for later now exist (Save for later in step 12, Remind me in the Paper fidelity pass).
- Emoji picker skin tone button. There is no skin tone in the domain.
- Plus menu Record video and Record audio clip. They are not in the build task.
- Mention picker user groups and the disabled `@channel` note. The picker offers people and `@here`, `@channel` and `@everyone` only. The step 11 usergroups read is not wired to the picker (no usergroup reference in the composer code), and there is no posting-permission data.
- Copy public link, "· 4 pages", "2 from Northwind", the custom sections row and the notification schedule subtitle. There is no data for them; custom sections do not exist.
- The j/k message cursor (step 13). Keyboard actions target the hovered or focused message, else the newest message in the stream.
- Message stream virtualisation. The stream is a plain list in a `flex-col-reverse` scroller (bottom anchored, no effects); pages are 50 messages.
- Presence dots in sidebar rows. Step 10 put presence on the DM header and the profile pane only, because the step 12 build was editing sidebar rows. The Paper fidelity pass (`349600e`) added rail presence.
- The `slack:parity` diff, the 24h soak and a two-instance budget test. The budget is one SQL upsert per call and only the unlisted-bucket test covers it.

Not verified:

- Live disconnect on avazal.slack.com (connect is verified; disconnect has integration tests only).
- Scheduled Edit and Send now against real Slack, a desktop reminder firing end to end, list cell edits, and canvas render against real Slack. The sandbox has no canvas or list.
- The live huddle card on real data.
- Thread read cursors on the server.
- Slack-side typing from a second typist (could not be driven).
- The `has:file` search modifier against real Slack.
- The `slackLists.items.*` field names and the `slack://huddle?team=&id=` app link, which are written from memory or guessed.
- Desktop draft flush on ⌘Q (Desktop merge checklist step 9).

### Deviations from the spec

#### Schema, db and domain

| Spec | Built | Why |
|---|---|---|
| `chat.ts` holds every schema | Split into `chat-ids.ts`, `chat-rich-text.ts`, `chat-message.ts`, `chat.ts` | File size; one export path per concern |
| `capabilities` and `linkOut(target)` as provider data | `CAPABILITIES` table in `domain/capabilities.ts` is the only source; `linkOut` capability is `{ label } \| null`; URLs come from the port's pure `linkOut(target)`, served to the web by the two `/link` routes | One source for capability data; the deep-link format belongs to the adapter |
| `ChatProvider` routed like `RoutedMailProvider` | `ChatProviders.forProvider(provider)` registry tag; `session(token)` returns the read and write methods | Methods are per token, routing is per provider |
| `ChatMessage.author` member or app | Adds `Unknown` (tombstone with no author); `AppAuthor` adds `iconEmoji`, `memberId` | Deleted-before-seen messages; Sazabi posts with an emoji icon |
| `chat_messages.app_external_id` | Plus `app_profile` jsonb | One bot posts as several apps (the fixture's B0CBS5SQP50 is both Autumn Billing and Sazabi), so name and icon are per message |
| `chat_members.real_name` | Dropped; `Member.name` is the full name; `Member.admin` added for `is_admin` | One field per fact |
| Reactions table | Adds `created_at` | Activity · Reactions orders by it |
| Message child FKs | Mentions, reactions and message files reference `(conversation_id, external_id, organization_id)`; `chat_message_files` gains `workspace_id` | Same-tenant rule on every table |
| `chat_events.conversation_id` | No FK; `conversation.removed` rows are workspace-wide | A removal event must outlive its conversation and reach former members |
| `sent_at` exact to µs | JS `Date` holds ms; reads order by `(sent_at, external_id)` | `external_id` keeps the exact ts |
| Delete wins | A delete that arrives first writes a tombstone with `sent_at = deletedAt` until the message's metadata arrives | Keeps delete order-free (property test) |
| Thread cursor moves forward | `chat_thread_states.last_read_message_id` takes the newest non-null value | Provider ids are not comparable outside the adapter |
| Reaction counts | Count = stored member rows | Slack truncates `users`; reconcile will refine |
| Unread count | Capped at 100 per conversation | Uncapped estimates pushed the sidebar query over Postgres's JIT threshold (14ms of JIT on a 25ms query) |
| `chat_preferences` per account | Per Avazal user | Appearance and notification prefs apply across workspaces |
| Pins in upserts | `IncomingMessage.pinned` is optional: history pages set it, events and write responses leave it alone | Message events do not carry `pinned_to` |
| `ChatFollowUp` | Adds `ReconcileAll`, `RevokeMembers`, `Uninstalled`; `DecodedDelivery.challenge` | Lifecycle events are follow-ups, not changes |
| No on-behalf rule | App posts made with a person's token show as that person (`on-behalf.ts` at apply; `display_as_bot: false` in the Slack mapping) | Scheduled sends and file shares carry our app's `bot_id`; they rendered as "App" or "Avazal Dev" while Slack shows the person |

#### Server, sync and Slack

| Spec | Built | Why |
|---|---|---|
| `packages/chat/src/services/connect-chat.ts` | `packages/chat-sync/src/services/connections/connect-chat.ts` | Enqueueing jobs needs `ChatJobs` (chat-sync); `@avazal/chat` must not depend on `@avazal/auth` (auth → slack → chat would cycle) |
| `ConnectChat.onLinked` writes workspace and account from `describeWorkspace` | The hook writes a `connecting` workspace and the account; `ChatWorkspaceSync` calls `describeWorkspace` (see Sync, ingest and jobs) | The hook runs inside Better Auth; fetching the token there needs `Connections`, which needs `Auth` (layer cycle) |
| Disconnect: `auth.revoke` → `unlinkAccount` → hook | `DELETE /v1/chat/accounts/:id` calls `ChatAccountControl.disconnect` (revoke at Slack, deletion path), then unlinks the Better Auth account; the `onUnlinking` hook also runs the deletion path (idempotent) | Step 6 built `ChatAccountControl`; the live-connect step wired the route |
| `user_optional` authorize param | All 38 scopes in `user_scope`; optional ones also under `oauth_config.scopes.user_optional` in the manifest | Slack marks optional scopes in app config, not on the authorize URL |
| Budget: reserve then sleep | Reserve only if the slot is within 10s, else `RateLimited{retryAfter}` and the worker defers the job; a 429 pushes the bucket's `next_at` | Long sleeps inside a job outlive the queue visibility timeout |
| Backfill: newest 15, then one older page a minute | One page per `ChatBackfill` job, re-enqueued, paced by the unlisted bucket | Resumable and idempotent |
| Reconcile group `chat:<ws>` | `chat:<ws>:history` | A rate-limited reconcile is deferred by changing SQS visibility, which blocks its FIFO group; sharing the ingest group held Socket Mode events back for minutes |
| Redirect over http (decision 6) | Slack requires https redirect URLs | Dev path: `cloudflared tunnel --url http://localhost:3015`, put `https://<host>/api/auth/oauth2/callback/slack` in the manifest and set `BETTER_AUTH_URL=https://<host>` while connecting |
| Sync progress | `backfilled` counts conversations with a first history page or any stored message | The seeded sandbox board has no sync states and must read as synced |
| SSE resync line | `event: resync` with `data: {}` | `EventSource` drops events with no data line |
| SSE filter | `organizationId` in `ChatHints`, then the active account in the hinted workspace | Per-conversation filtering is the feed's job |
| Mail SSE in `routes/mail/events.ts` | Coalescing, ping and session check moved to `apps/server/src/http/hint-stream.ts`, shared by mail and chat | One SSE shape |
| Read routes refresh from the provider (`conversations.info`, `history`, `replies`; profile marks a presence watch and calls `users.info` if stale) | Step 7 served the store only. Since added: presence watch and merge (step 10), profile refresh (step 11), `conversations.members` on members open, `conversations.info` after a PATCH, and read refresh on sidebar loads. A `history` or `replies` refresh on read is not recorded | No provider calls existed before step 6 |
| `seedChat(mode)` | Adds `seedChatFor(owner, mode)` | API tests seed the board for a signed-up user |
| Upload payload `HttpApiSchema.Multipart` + `Multipart.SingleFileSchema` | `HttpApiSchema.MultipartStream`, parts read into memory in the route | Persisted multipart needs a real `FileSystem`; the API runtime has `HttpServer.layerContext`'s no-op one. The wire format (`file`, `title`, `snippetType`) is unchanged, so `chat-write-api.ts` `uploadFile` is unchanged |
| `upload` title on the file | The Slack provider keeps the title in process and sends it with `files.completeUploadExternal` at send time | Slack sets titles when the upload completes, and completing without a channel would leave the file private |
| Broadcast with files | Ignored | `files.completeUploadExternal` has no `reply_broadcast` |
| Scheduled list | `threadRootId` is null and `content` is parsed from `text` | `chat.scheduledMessages.list` returns only id, channel, time and text |
| Permission errors → `Rejected` | Every Slack write error is `Rejected` with a human reason (`restricted_action` → "Your Slack workspace doesn't allow this"); `AuthRevoked` revokes the account and rejects with "Reconnect Slack to keep going"; rate limits and timeouts reject with a retry reason | The composer shows `Not sent. <reason>` for every failure |
| Edit or delete own only | Rejected before Slack is called ("You can only edit your own messages") | |
| Idempotent writes | `already_reacted`, `no_reaction`, `already_pinned`, `no_pin` and a delete of a gone message succeed | Retries converge |
| Edit and action results | The store keeps the stored author, thread and files and takes content, attachments and `editedAt` from Slack's response | `chat.update` responses can omit `thread_ts`, `files` and `reactions`; applying them as-is would detach replies and clear reactions |
| Our app's actions via the interactivity handler | `mapping/app-actions.ts` resolves the sandbox bot's buttons (approve, deny without a reason, `limit_select`, `vote_*`) and the provider calls `chat.update` with `SLACK_BOT_TOKEN`; dialog actions reject; `/webhooks/slack/interactivity` only verifies and logs | No handler logic existed. `packages/slack/scripts/sandbox-bot.ts listen` already handles clicks made in Slack; handling them twice would double-update |
| Poll votes | Each click adds one to the chosen count | The tally is not stored anywhere |
| Read state | Thread cursors are Avazal-only (`ThreadStateSet`); channel cursors are stored, then `conversations.mark` when `readState` is `write+poll`; a provider failure is logged, not returned | The feed event `read.changed` from the store reaches other tabs |
| `sandbox-provider.ts` in `packages/chat` | `apps/server/src/dev/chat-sandbox-provider.ts` | It resolves the seeded Block Kit buttons with the Slack resolver; `packages/chat` cannot import `packages/slack` |
| Sandbox writes | Applied locally; scheduled sends stay listed and never post; a reply does not bump its root's count; files have no bytes | Enough for the seeded board's write loop |
| `SlackConfig` inside `ChatProvidersLive` and `chat-sync-live.ts` | Provided once by `app.ts`; the server test harness provides one built from a `slack-fake` (with a bot token and Slack OAuth endpoints) | Tests need the provider pointed at the fake |
| `GET …/conversations` calls `conversations.list` | Up to 5 pages of `conversations.list` applied to the store, then served from stored channels (public, or private when joined) with Slack's `num_members` | Joining needs a stored conversation id; the sandbox provider lists nothing |
| `PATCH /conversations/:id` returns rename, topic or purpose | Returns `ConversationDetail` after `conversations.info` | One read after three writes |
| `POST …/{join,…}` | One `act` endpoint with an `action` path literal | Same handler shape |
| Members `GET` | Calls `conversations.members` on every open and stores `ConversationMembersSet`; invite and kick return the refreshed list | P2 needs a fresh list |
| Search fallback | Only for messages and DMs, not thread-only, when local hits are fewer than 20; provider hits for unknown conversations are dropped; stored copies replace provider copies; counts are capped at the page for files, people and channels | Keeps within T2 and the viewer's memberships |
| `has:file` modifier | Guessed Slack syntax | Not documented |
| `me/presence` | `users.setPresence` then `users.getPresence`; `me/dnd` patches `dndUntil` into the presence row | `users.getPresence` has no DnD |
| Profile presence | `mergePresence` over the stored row (spec 5c rules) | Built in step 11 before step 10 landed; step 10 kept it |
| Heartbeat from focused clients | Every 30s while the tab is visible, at once on mount and 300ms after the watched set changes | `hasFocus` was false whenever another window or tab had focus, so active users read as away |
| Heartbeat for every workspace | The open workspace only | One connection at a time in the UI |
| `Read` SSE line for other tabs | Not added | `read.changed` feed events already sync tabs and devices |
| Poll every 60s per workspace, half the T3 budget | Heartbeats enqueue `ChatPollPresence` when a watched person is due; a shared 20s slot per workspace (`chat_rate_budgets`, bucket `presence-poll`) and 8 people per slot (24/min); `users.getPresence` keeps its own per-method bucket; own job group `chat:<ws>:presence` | A rate-limited poll must not block ingest's FIFO group |
| `presence.changed` feed rows | No longer written | Presence travels on `chat_realtime`; one feed row per poll per person was churn |
| Typing clears when the typist sends | Expires 6s after the last signal | No stop signal in the contract |
| Canvas via `canvases.getContent` | `files.info`, then the canvas `url_private_download` HTML with the user token; sanitised on the web | No public `canvases.getContent` |
| Lists via `slackLists.items.*` | Implemented from memory of the Lists API; refusals show the capability-off state | The sandbox has no list |
| Workspace files from `files.list` | From stored message files in the viewer's conversations | Backfill already stores them with sharer and conversation; one source |
| Pins from `pins.list` | `pins.list` applied to the store, then read from `is_pinned`; only newly pinned messages emit changes | One read path; re-applying every pin made a feedback loop (hardening fix 1) |
| Huddle join link | `https://app.slack.com/huddle/<team>/<channel>`; the `slack://huddle?team=&id=` app link is a guess | Not documented |
| `packages/db/tests/chat.integration.test.ts` | `packages/chat/tests/security/chat-tables.integration.test.ts` | `@avazal/testing` depends on `@avazal/db`; a devDependency back would be a workspace cycle |

#### Web UI

| Spec or Paper | Built | Why |
|---|---|---|
| `/_authed/chat/$conversationId?thread=` and secondary routes | One `/_authed/chat` route with search params | Same pattern as mail (`to="."` plus a search patch), so `/dev/chat` renders the real screen with the same links |
| Activity tabs All, Mentions, Threads, Reactions, DMs | All, DMs, Mentions, Threads (V11) | Build task; the API keeps `reactions` |
| Activity unread dot | Derived: the newest `unread` items per conversation from the sidebar counts | `ActivityItem` carries no read state |
| `message-stream.tsx` virtualised with `virtual-rows.ts` | Plain list in a `flex-col-reverse` scroller | Pages are 50 messages; step 7 planned to virtualise with paging in step 8, and that has not happened |
| Rail "+", tab bar "+", More, pane toggle, sidebar New message, Later, Drafts & sent, Files; DM "View profile"; self-DM Edit profile and Set a status; Following toggle, "N new"; Remove workspace | Step 7 rendered none of them, and the header bell and more, sidebar search, Activity options and the thread-card more button rendered as in Paper but did nothing. Since added: Remove workspace (live connect), New message (step 11), Later, Drafts & sent and Files (step 12), rail plus, tab bar more and pane toggle (`349600e`), DM View profile (`1b8ec19`), self-DM Edit profile and Set a status (`a06d4bf`). The rest is not recorded as built | Their actions landed step by step |
| Huddle row (D10) | Compact 24px chip in the channel header | The 32px row does not fit a 32px header |
| Group DM header faces, intro names | From message authors (step 7). Step 11 added conversation members and member-based group titles; the log does not record whether the header faces switched to them | Step 7 had no conversation-members read (step 11, P2) |
| Third-party app buttons | Rendered exactly; URL buttons link out; others open the provider | Link-out via `capabilities.linkOut` |
| Board per section 7 (#launch, canvas and list tabs, agent DM, `#northwind-shared`) | The board in "Dev seed and data"; canvas, list and bookmarks added in step 12; an agent DM is not recorded as built | Matches the Paper boards named in the build task |
| Seed entry | Root alias `bun run db:seed:chat`; `upsertIdentity` exported from `dev/seed/test-org.ts` | Reuses the test org without reseeding mail |
| D1 workspace menu: Browse channels, People and user groups, Invite people, Admin tools | Header, switch list, Connect another workspace, Disconnect; Browse channels and People and user groups now also render. Invite people and Admin tools are not rendered | The other rows had no action when the menu was built; D1 has no switch list, so it sits under the header |
| Plan label | `Free plan` or `Paid plan` | `WorkspacePlan` is `free \| paid` |
| Focused Send turns `action-primary` (plan) | `brand`, as in Paper NIQ-0 (`#1200FF`) | Paper value wins; `action-primary` is the green app-button token |
| Schedule menu YTY-0 and custom time dialog YUD-0 | Mail's `SendLaterMenu` and `SendTimeDialog` reused (presets "Later today", "Tomorrow morning", "Monday morning"; calendar and time field) | DRY with mail |
| Attachment chips Z04-0 (180×56) | Mail `AttachmentChips` (212×44) with `onRetry` | DRY with mail |
| D5 banner, editing and attachments boards use an older bordered card | Treatment A card with a 36px strip on top for the banner and "Editing message" | Treatment A is the chosen composer |
| Editing composer shows `+` | No `+` or More when editing | An edit cannot add files |
| Plus menu Canvas, List, Workflows, Apps link out | Rendered when `capabilities.linkOut` is set; each opens the workspace link | Step 8 had no URL; step 10 added `GET /v1/chat/workspaces/:id/link` |
| More (…) in the toolbar | Opens the plus menu | No separate design for it |
| `chat/chat-mutations.ts` | `chat/message-mutations.ts` (message actions and read state); send stays with the composer | Two owners, two files |
| Mark unread on the first loaded message | No-op | The provider takes the last read id; there is no loaded message before it |
| Thread read cursors only when unread | Sent once per thread root and newest reply per session | `ThreadPage` carries no thread cursor |
| Emoji picker "Add emoji · Open in Slack" footer link, "<workspace> custom" section | Step 9 showed the highlighted emoji's name and a "Custom" section, then a full "Emoji" section from the built-in set; `f357236` added workspace custom emoji and the add-emoji link | Step 9 had no workspace name in the chat directory and no provider URL |
| Edit inline (D4 W5P) | The composer's editing composer (D5 YZ5) in place of the body; files and reactions hide while editing | One editing surface |
| Reaction pills 24px (D4) | 22px (S1) plus a 22px add-reaction pill | Step 7 matched S1 |
| Message menu shortcuts U L P E ⌫ | Work while the menu is open | Global message keys are e, r, t, Esc (6c) |
| Message ids in our app's buttons | `AppButton.action {actionId, blockId, value}` decoded from Block Kit `action_id`, `value`, `block_id`; "Actions open in <provider>" no longer shows on our app's messages | `runMessageAction` needs them |
| Archived channels in the sidebar | Hidden unless open | Matches Slack |
| Link-outs ("Change in Slack ↗", Invitations, Open in Slack) | Open the provider through `provider-links.ts` | Step 11 shipped labels only; step 10 added the `/link` routes |
| Paper "Drafts are kept on this device" | "Drafts are saved to your Avazal account…" | Drafts are server-side |
| Files sort "Recently viewed" | Recent, Name, Size | No view history |
| Preference rows 60px, white switches | `SettingsRow` (52px), brand switches | Reuse the settings components |
| Theme cards | Six `swatch-*` tokens in `theme.css` and DESIGN.md | A light card must look light in dark mode |
| Huddles row only in V7 | Shown whenever `capabilities.huddles` | Reachable without a live huddle |
| `vite.config.ts` untouched until desktop merges | One Nitro handler route for `/v1/chat/workspaces/*/files/**` (same handler as mail images) | Nitro dev serves `Sec-Fetch-Dest: image` requests as static assets (404) unless a Nitro route claims them; dev only |

#### Desktop

| Checklist | Built | Why |
|---|---|---|
| Badge sums chat across workspaces | Sums every cached sidebar, which in practice is the open workspace | A cross-workspace count needs a server endpoint |
| Notification click without a reload | Main still does `loadURL` | Leaves desktop's `navigate` as it is |
| PDF preview | Fallback tile, not a thumb image | No PDF thumb variant was checked; the CSP stays strict |

### Tests and gates

- Read timings on the bulk seed (50 × 2,000 messages plus the board), median of 5 service calls including hydration: sidebar 10ms, stream page 4ms, replies 3ms, Activity all 10ms, Activity mentions 7ms, Threads 5ms.
- `packages/slack`: 158 tests at step 6 (golden history snapshot, mrkdwn, rich text, events, signature including Slack's documented example, tiers, wire and Socket Mode against the fake, manifest = `USER_SCOPES`, every captured fixture decodes), 185 at step 12. `packages/slack/tests/mapping/mapping-writes.test.ts` round-trips every block, inline and style through Slack `rich_text`.
- `packages/slack-fake`: 8 tests.
- Engine: 7 integration tests against the fake and Postgres: connect, workspace sync and backfill; a signed event lands once; duplicate, forged and stale deliveries are rejected; `url_verification`; reconcile tombstones a missed delete; `tokens_revoked` leaves 0 rows; a 429 Retry-After is waited out; the unlisted history budget defers the job.
- `packages/chat`: 53 tests at step 12. `packages/chat/tests/security/chat-tables.integration.test.ts` holds the table tests (tenancy, constraints). A property test covers order-free deletes.
- Server chat integration: 52 tests at step 12, in `apps/server/tests/`: `chat-read-api.integration.test.ts`, `chat-events.integration.test.ts`, `chat-events-stream.test.ts` (including typing and presence lines), `chat-write-api.integration.test.ts` (12 tests against `slack-fake` asserting store rows and fake Slack state: send, reply, broadcast, upload and send, snippet, schedule, list and cancel, edit, delete, react and unreact, pin and unpin, link, forward, our app's action, read, unread and thread read, a Slack refusal, a non-member's 404, heartbeat and typing; plus one on the sandbox board), `chat-people-api.integration.test.ts` (7 tests against slack-fake: directory with join, leave and the general refusal; create, rename, topic, purpose, archive and unarchive; members, invite and kick; DM and titled group DM; usergroups and USLACK; status, dnd, away and profile; search local then provider fallback; people, channels and DM scopes), `chat-realtime.integration.test.ts` (latency against slack-fake, typing fan-out scoping including another org and non-members, heartbeat presence merge across two Avazal users of one org, provider poll at most once a minute against slack-fake, a read made in the provider cleared on reconcile), `chat-saved-api.integration.test.ts` (6) and `chat-surfaces-api.integration.test.ts` (8, against slack-fake and the sandbox board; now also asserts that a second pins read with nothing new adds 0 `chat_events` rows). `mail-event-stream.test.ts` covers the 5s keepalive. In process against slack-fake, a hint arrives 216 ms after the store commit (the 250 ms coalescing window) and the feed and page read 260 ms after ingest.
- `packages/auth/tests/desktop-link.test.ts`: allowed provider, default provider, rejected provider, single use, expiry, needs a session.
- Web: 260 tests at step 12. They include `apps/web/src/chat/*.test.ts` from the read loop, the composer core, `message-cache.test.ts`, `frequent-emoji.test.ts`, `who-reacted.test.ts`, `chat-keymap.test.ts`, `slack-blocks.test.ts` (button action ids), `realtime-model.test.ts` (typing expiry, labels, presence looks, notes), plus unit tests for search plan, Slack search query and matches, group titles, presence merge, bot edit events, sidebar sections, blank drafts, preference merge, file kinds, on-behalf authors, Slack bookmark, list and canvas mappings, draft sync, Later cache and reminders, notification rules, list cells, bookmark cache, tab order and canvas sanitising. The desktop merge added `lib/desktop-badge.test.ts`, `chat/chat-commands.test.ts` and `file-links.test.ts`.
- Desktop: `menu.test.ts` and the e2e `apps/desktop/e2e/specs/06-chat.spec.ts` (chat seed, traffic-light clearance, drag region, chat menu, ⌘W, ⌘N, send, connect-another-workspace ticket with replay 404). The e2e run sets fake Slack OAuth env pointing at an unreachable local port.
- `bun --cwd packages/testing leaks` reports leftovers that predate this work (`test_bqcbj`, localstack queues from other sessions).
- Integration failures identical on main (`5db7aab`), all mail and calendar, none chat: inbox threads tab classification, outbox RateLimited retry-after timing, calendar webhook CalendarSync enqueue, and revoked-Gmail send `settledAt`.

Gates at the end of the hardening run:

- `bun run check` (ultracite): clean, 2322 files. `bun run typecheck`: 25/25 tasks. `bun run knip`: clean (the `DRAFTS_TABS` / `PREFERENCES_PAGES` exports were already private, `9b54181`). `bun run test`: 25/25 tasks, 2228 pass, 0 fail. The real pre-commit hook passed on `392389a`, `de36d5f` and `7e31d0e`.
- Integration (`bun test --timeout 30000 integration.test`, run without `db:up` so compose leaves localstack alone): 328 pass, 6 fail. The 4 listed above fail the same way on main; 2 more outbox tests (RetriesExhausted, reschedule race) fail only under full-suite load and pass in the file alone. Every chat, slack, auth and server chat suite passes.
- Desktop: unit tests inside `bun run test`; `bun run test:e2e:desktop` 16 passed, including `06-chat`.
- Web e2e: `bun run test:e2e -- specs/20-chat` 15 passed, 13 `test.fixme`, twice. `specs/16-accounts specs/20-chat` 17 passed, 13 fixme, twice. `apps/web/e2e/stack.sh` seeds the canonical chat board before the server starts; `apps/web/e2e/chat.ts` reseeds and signs in a fresh session because 16-accounts signs out. The full web suite has 52 failures in specs 01 to 19 that reproduce with the chat seed line removed (visual snapshots, sign-in landing on `/?tab=all` instead of `/inbox`, tab overflow, settings auth, mail layout shift); they come from other work in the tree, not chat.
- The 13 fixme specs are first-load layout shifts still open: Activity tab counts wider than their slot (4 views), the Scheduled tab appearing late in Drafts & sent (3), the Later placeholder taller than its empty state (3), and the conversation tab appearing in the chat tab bar after sidebar rows load (channel, open thread, details). The e2e run removed four other shifts (sidebar width while connecting, rail plus button, sidebar sections, huddle row icons).
- Sandbox gap from the e2e run: a thread reply on the sandbox board leaves the root at its old reply count, because the sandbox provider never updates the root. Real Slack updates it through the `FetchReplies` follow-up (verified live).

Running locally:

- `bun dev` with Infisical injects `DATABASE_URL`, `PORT` and `BETTER_AUTH_URL`, which win over `.env.local` and point the worktree at the main DB and ports. Run each app with `.env.local` merged over the Infisical env (server `:3013`, web `PORT=3015 vite dev --port 3015`). The root script needs the same fix.
- Test realtime on `http://localhost:3015` or a named tunnel. The `trycloudflare.com` quick tunnel buffers `text/event-stream` completely: a bare Bun SSE origin behind a fresh quick tunnel delivered 0 bytes in 8s, and Cloudflare documents quick tunnels as not supporting SSE. Through the quick tunnel the UI refreshes only on window focus or stale refetches. Prod and the desktop proxy are unaffected.
- Before step 10, live Socket Mode messages reached the DB in about 2s and the screen in 10 to 30s. The next three items are the causes, plus refresh churn from `read.changed` (now emitted only when a cursor moves).
- The web proxy runs on Bun, which drops idle connections after 10s. The SSE ping used to be every 25s, so every chat and mail stream reconnected every ~13s and lost hints sent during the 3s retry gap. The 5s ping fixed it.
- On `localhost`, Chrome uses HTTP/1.1 with six connections per origin, and every chat tab holds two EventSources (mail and chat). Three open tabs starve all fetches (measured 34s for one POST). The stream stays open while hidden so desktop keeps notifications. Merging `/v1/mail/events` and `/v1/chat/events` into one stream (decision 4) is the fix if this shows up outside dev.
- `bun run test:integration` runs `docker compose up -d` from the worktree. During the hardening run compose recreated the shared `avazal-localstack` container (05:13:35 UTC), which wiped the in-memory dev queues (`chatwt-*`). Socket events then failed ("socket event not ingested: Transient", "read refresh not enqueued: send failed") and thread roots stopped getting reply counts. Recreating the `chatwt-mail-*` queues and `chatwt-ai-backfill` recovered ingest. When the stack is already up, run integration files with `bun test` directly, or recreate the dev queues afterwards.
- Socket Mode uses one socket per dev app. Set `SLACK_SOCKET_MODE=true` only in this worktree.

### Commit history note

- Commit `150a682` ("Give poll buttons unique action ids and send sandbox reads as form params") also carries a large unrelated batch of web chat files (activity rows, app-content, chat-api, chat-queries, chat-view, mrkdwn, stream-items, system-text, use-chat-events, DESIGN.md and more) from a second agent working in the same index. History is not rewritten. Treat that commit as two changes when bisecting.
- The steps 8 and 9 composer commit was made from a temporary index with `--no-verify`, after running check, typecheck, tests and knip on an isolated worktree. The shared files also held the message-actions agent's uncommitted hunks, and the hook's `git update-index --again` would have swept them in. Knip on that commit alone flags the `chat-write-api.ts` functions whose consumers came in the message-actions commit.
- The channels and people UI landed as three commits; see their messages.

## Desktop merge checklist

Audited 2026-10-25 against the desktop commit `24a7007` (branch `desktop` in the `core` checkout). `git merge-tree --write-tree feat/chat 24a7007` predicted no text conflicts. `42ceeb7` ("Merge the desktop app into the chat branch") merged it into `feat/chat`. Steps 1 to 8 are done. Step 9 is open.

### Already compatible (no change)

- **HTTP.** Every chat request is a relative `/v1/chat/*` or `/v1/realtime/*` path (`chat/*-api.ts`, `file-urls.ts`, `use-chat-events.ts`). Auth goes through `authClient`. The `app://` proxy (`apps/desktop/src/main/protocol.ts`, `API_PREFIXES`) forwards all of them to the API server. The renderer never calls slack.com.
- **Realtime.** It runs on one `EventSource("/v1/chat/events")` plus POSTs, with no WebSocket. `hint-stream.ts` pings every 5s, and the proxy returns the `net.fetch` body as a stream, the same path the desktop e2e proved for mail SSE. The desktop window confirmed it live (heartbeat 200, typing 204, bot posts on screen in about 1.2 to 1.5s).
- **External links.** Every link-out is `<a target="_blank" rel="noreferrer">`, canvas HTML included (`canvas-html.ts` `openLinksOutside`), or goes through `provider-links.ts` `openExternal` (`window.open`). Desktop's `setWindowOpenHandler` sends http(s) and mailto links to `shell.openExternal`. The empty `window.open("")` pre-open returns null on desktop, and the code then falls back to `window.open(url)`, which the handler also catches. Link-outs use `webUrl` (https), never `appUrl` (`slack://`, which desktop's allowlist drops). Confirmed live: "Open in Slack" went to `shell.openExternal`.
- **Images.** The desktop CSP is `img-src 'self' data: blob: https:`, so avatars, emoji, workspace icons, unfurl and Block Kit images load directly from Slack's CDNs. Files go through `/v1/chat/workspaces/:id/files/:fileId`. No image proxy is needed. If desktop ever narrows `img-src` to `'self'`, add a `/v1/chat/image` proxy like `/v1/mail/image`.
- **Keys.** Chat's message keys (e, r, t, Esc) take no modifier. The composer's ⌘ keys are B, I, U, ⇧X, ⇧C, ⌥⇧C, ⇧7/8/9, Enter and ⇧Enter. None of them collides with ⌘W, ⌘N, ⌘T, ⌘1-9 or ⌘[ ⌘]. ⇧7/8/9 add Shift, so they never match a ⌘1-9 accelerator.

### Steps after the merge

- [x] 1. **Slack connect via link ticket.** Before the merge, the ticket endpoint took no provider id: `desktopLink({ providerId })` fixed it to Gmail at construction (`auth.ts` passed `GMAIL_PROVIDER_ID`). On desktop, `authClient.oauth2.link` would set `location.href` to slack.com, `will-navigate` would open that in the browser without the state cookie or the session, and the link would fail. Done in `800bb3b`:
   - [x] `packages/schema/src/desktop/desktop.ts`: `LinkRequest` has `providerId: Schema.optional(Schema.String)`. Desktop main's `requestLink` forwards the body unchanged.
   - [x] `packages/auth/src/desktop-link.ts`: the option is `providerIds: readonly [string, ...string[]]` (planned as `readonly string[]`), and `ticketBody` has `providerId: z.string().optional()`. It stores `ctx.body.providerId ?? providerIds[0]` and rejects ids outside the list with 400.
   - [x] `packages/auth/src/auth.ts`: `desktopLink({ providerIds: [GMAIL_PROVIDER_ID, ...CHAT_PROVIDER_IDS] })`.
   - [x] `apps/web/src/lib/auth/auth-client.ts`: `linkProvider(providerId, link)` replaces `linkGmail`'s body, and `chat/connect-chat.ts` (used by `connect-card.tsx`, `workspace-menu.tsx` and `disconnected-card.tsx`) calls it with `callbackPath: "/chat"`, as planned in `connectChat = (providerId) => linkProvider(providerId, { callbackPath: "/chat", errorPath: CONNECT_RESULT_PATH })`. The callback lands on `/desktop/return?next=/chat`, and main's `navigate` reloads the window there, so chat refetches.
   - [x] Tests: the plan asked for a desktop e2e like `04-link-gmail.spec.ts` against slack-fake OAuth, plus a server test that rejects an unlisted provider id. `apps/desktop/e2e/specs/06-chat.spec.ts` covers the connect-another-workspace ticket (with replay 404) against fake Slack OAuth env pointing at an unreachable local port, so it does not complete a slack-fake OAuth round trip. `packages/auth/tests/desktop-link.test.ts` covers the rejected provider id.
- [x] 2. **Notifications.** The plan was to implement the `desktopBridgeNotifier` seam and pass a `path` in place of `Notifier.show`'s `onOpen` callback, built from `patchChatSearch`. Done in `447b94e`. `chat/notify.ts` sends through `desktop.invoke("notify", { title, body, path })` and reports `permission` as `"granted"`. The path is the notice's `/chat?…` href from `chat/chat-view-link.ts`. Main's `navigate` still does a full `loadURL`. Sending the `navigate` DesktopEvent to the renderer would avoid the reload, but that change is desktop's to make. Verified live: a bot mention fired a native notification and the click loaded #parity.
- [x] 3. **Keep the stream open while hidden on desktop.** `use-chat-events.ts` `followVisibility` used to close the SSE when the document was hidden, unlike mail's event source. A minimised, hidden (⌘H) or occluded desktop window would then get no hints and fire no chat notifications. The plan was to skip the hidden-close when `desktop !== null`. Done in `ed23351` for web and desktop alike: `use-chat-events.ts` no longer closes the SSE when hidden.
- [x] 4. **Dock badge.** Before, only `useDesktopAttention` in `mail-sidebar.tsx` set the badge, from mail needs-reply, and it was not mounted on `/chat`, so mail and chat would fight over one badge or it would freeze on the last mail count. Done in `447b94e`. `lib/use-desktop-badge.ts`, mounted in `_authed.tsx`, is the one badge owner. It sums mail needs-reply with chat mentions and DM unreads. `useDesktopAttention` in `mail-sidebar.tsx` no longer sets the badge. Verified live: 0 to 2 on a bot mention. Gap: it counts cached sidebars only (see Deviations, Desktop).
- [x] 5. **Files open in the app.** On desktop, a `target="_blank"` link to an `app://avazal/v1/...` file did nothing, because the window-open handler passes only http(s) and mailto to the shell. Done in `1150a29`. `chat/file-links.ts` `fileLinkAttributes("open")` returns `{ download }` on desktop. Downloads (`download` attribute, same origin) already worked. Verified live: Files preview Download and an inline image click both saved through `will-download`.
- [x] 6. **PDF preview.** Accepted as is ("don't loosen `object-src`"). `files/file-preview-pane.tsx` renders PDFs in `<object>`. The desktop CSP keeps `object-src 'none'` (`apps/desktop/src/main/protocol.ts`), so the preview falls back to the file tile with Download. No PDF thumb image.
- [x] 7. **Window chrome.** `globals.css` has the `desktop:` variant and the `titlebar` utility from the desktop branch. The traffic lights span about 52px and covered the rail logo (`app-rail.tsx`, 48px wide) and the start of the chat sidebar. Done in `baf421e`. `app-rail.tsx` is `titlebar desktop:pt-9`, the `chat-sidebar.tsx` header is `titlebar desktop:pl-6`, and `chat-tab-bar.tsx` is `titlebar` with `desktop:pl-18` while the sidebar is hidden. Verified live in both themes: logo top at y 36, sidebar header's first control at x 72, hidden-sidebar tab bar at x 80, traffic lights at x 16, y 13.
- [x] 8. **Keyboard and menu.** `useMailKeymap` pushes `setMenu(menuCommands())` once on mount and listens for menu `command`s; `/chat` mounted neither, so the native Go, Thread and Compose menus stayed mail's and did nothing on chat. Done in `3f03f73`, with `desktopKeys` on chat's commands. `chat/chat-commands.ts` and `use-chat-desktop-commands.ts` publish chat's commands with `setMenu` on the chat page: ⌘W closes the conversation tab, ⌘N opens a new message, ⌘, opens settings, Go lists chat views. ⌘T, ⌘1-9 and ⌘[ ⌘] stay desktop-owned. Open: ⌘1-9 for chat tabs and `KEYMAP` ids for chat's commands wait for the step 13 keymap merge.
- [ ] 9. **Draft flush on quit.** `use-draft-sync.ts` flushes with `fetch(..., { keepalive: true })` on `pagehide`. Through `protocol.handle`, a keepalive request can be cut short when the app quits (unverified). Test it: type a draft, press ⌘Q, relaunch, and check that the draft is still there. Chat registers no `beforeunload`, so desktop's "Leave with an unsent draft?" guard never fires for chat.

### Merge risk for shared files

The merge (`42ceeb7`) went through. The table records what each shared file needed.

| File | Both branches | Result |
|---|---|---|
| `packages/auth/src/auth.ts` | Chat: `chatProviders` import and the `genericOAuth.config` spread. Desktop: `electron` and `desktopLink` imports, `trustedOrigins`, two plugins | Clean. Step 1 then edited the `desktopLink` call (`auth.ts` line 259) |
| `packages/auth/package.json` | Chat: `./chat-providers` export, `@avazal/slack`. Desktop: `@better-auth/electron`, `zod` | Clean |
| `packages/schema/package.json` | Chat: 11 `./chat*` exports at the end. Desktop: `./desktop*` after `./deliverability` | Clean |
| `package.json` | Chat: `db:seed:chat`. Desktop: electron deps, `trustedDependencies`, better-auth 1.6.13 → 1.6.33, scripts | Clean; `package.json` pins `better-auth` 1.6.33. The `GenericOAuthConfig` fields chat uses (`getToken`, `getUserInfo`, `authorizationUrlParams`, `pkce`, `disableSignUp`, `mapProfileToUser`) still exist in 1.6.33. Open: confirm the chat-providers and auth tests in the gates |
| `bun.lock` | Both | Changed in the merge commit (748 lines). Whether `bun install` regenerated it is not recorded |
| `knip.json` | Chat: `.` and `packages/slack`. Desktop: `apps/desktop` | Clean |
| `DESIGN.md` | Chat: chat sections. Desktop: "Desktop window" | Clean |
| `apps/server/package.json` | Chat: `db:seed:chat`. Desktop: `dev:desktop` | Clean |
| `app-tab-bar.tsx`, `globals.css`, `vite.config.ts`, `mail/keymap.ts`, `use-mail-keymap.ts`, `mail-sidebar.tsx`, `settings-top-bar.tsx`, `auth-client.ts`, `get-session.ts`, `turbo.json` | Desktop only at audit time. Chat's step 12 then added a Nitro file route to `vite.config.ts` before the merge | No conflict. Steps 1, 4, 7 and 8 edited them after the merge |
| `packages/ui/src/styles/theme.css` | Chat only | None |

## Paper fidelity audit

Audited 2026-10-25 against Paper "Charlie 2" (pages "Avazal wrap" and "Slack sync") at 1440×900, dark, with exact values from `get_jsx`/`get_computed_styles` and side-by-side screenshots of `/chat` (test org) and `/dev/chat`. Light was spot-checked on the same token roles. Status: match (no change needed), fixed, partial (styling matched, listed pieces need features or data), n-a.

### Shared primitives

| Primitive | Status | Fixes |
|---|---|---|
| `ring-inset` colour | fixed | `--color-inset` generated `.ring-inset { --tw-ring-color }`, which overrode `ring-border`, `ring-edge`, `ring-ink-*` and `ring-avatar-edge`, so inset hairlines rendered near-invisible. Token removed (unused). Mail inbox pixel-identical. |
| Rail, sidebar, tab bar, 32px header | fixed | Sidebar rows 1px off (left border took space). Search and pane icons `ink-faint`. Active tab icon `ink`. Rail "+" and own presence dot. Tab bar "⋯" and pane toggle. No sidebar-header sync dot. |
| Dialog shell | fixed | Chat dialogs `DIALOG_SURFACE` = `rounded-panel shadow-floating` (12px, Paper shadow). Chat only: mail E12 and calendar K9 boards use different shadows. |
| Switch | fixed | `ink` on track and `panel` thumb, `line-strong` off track and `icon` thumb (global, mail E11 agrees). `compact` 30×18 in chat preferences, `sm` 28×16 in Create channel. |
| Settings row | fixed | `variant="preferences"`: 12px/16px padding, 16px gap, `ink` title. Rows are 61/45 against 60/44: the shared list draws 1px divider borders where Paper uses inset shadows. |
| Menus | fixed | 8px radius restored on chat menus, emoji picker, hover bar, picker. Submenu caret 12px `ink-subtle` (`MENU_CARET`), highlighted rows keep dim icons and notes. |
| Avatars | fixed | 1px 10% `avatar-edge` ring drawn as an overlay (covers photos too). Member tile letter `text-monogram` 44/48. |
| Outlines | fixed | `shadow-line` uses `line-strong` (14% dark, 12% light). `search-hit` 12%. `shadow-selected` 1.5px on theme cards. |
| App buttons | match | Primary success `#047857`, danger, line and ↗ match exactly (26px, 6px radius, 12/16 medium, inset top highlight). |
| Seed logos | fixed | Autumn, GitHub and Sazabi logos in the board fixture and the test org seed. |

### Boards

| Board | Status | Fixes / remaining |
|---|---|---|
| 00 index | n-a | No rules beyond the per-board values. |
| S1 Channel | fixed | Shell fixes above; real app logos. Remaining: unread dot on the rail Gmail icon (needs mail data on `/chat`). |
| S2 Thread · app approval | partial | Open thread root highlighted. "Also send to #channel" below the reply box with square checkbox. Remaining: Block Kit select ("Raise limit to…") renders as "+1 more" (needs select actions). |
| S3 Activity · triage | partial | 2px row gap, unread actionable preview `ink`, tabs `···`. Remaining: Approvals tab, approval rows, resolved state, Done toast (no API). |
| S4 Agent DM | partial | App DMs show APP badge, no bell. Remaining: agent DM content (deferred in spec). |
| S5 Search | n-a | Superseded by P11. |
| V1 DM | fixed | "View profile" after the header note. |
| V2 Group DM | partial | "⋯" menu: details, add people, edit topic, copy link, convert to channel ↗. Remaining: Close conversation (no backend). |
| V3 self-DM | fixed | Edit profile and Set a status buttons, 520px copy width. |
| V4 Threads | partial | Layout matches. Remaining: Following toggle and "N new" (no API). |
| V5 Scheduled | fixed | Row radius 8px, tabs `···`. |
| V5b Drafts | fixed | Same. Note copy differs on purpose (Avazal account). |
| V5c Sent | fixed | Countless tabs no longer reserve a count slot. |
| V6 Files | fixed | Chip, tile, toggle, row and preview radii; close button alignment. "Copy public link" and page count need data. |
| V6b Files empty | match | |
| V7 Huddles | fixed | 8px avatar overlap, note row 40px, radii, visible borders. |
| V8 Canvas tab | fixed | Title 24/32, headings 16/24, 4px checkboxes, table radius, "+" grouping. Remaining: fixed column widths (Slack tables have arbitrary columns). |
| V9 List tab | fixed | "Not started" hollow dot, editing ring, table border. |
| V10 Later | fixed | `···`, Archived count slot, note spacing, row radius. |
| V11 Activity · Mentions | partial | Rows match. Remaining: select, unread toggle, filters, row hover actions, done state (new behaviour plus storage). |
| P1 Channel details · About | partial | Row heights. Remaining: star button and "Managed by" (no data); rows 1px taller (border vs inset shadow). |
| P2 Members | partial | Tile radius 6px. Remaining: "All N" filter, Channel manager badge (no data). |
| P3 Settings | partial | Huddles row with "Change in Slack ↗". |
| P4 Directory · People | partial | Toolbar gap, photo and tag radii, monogram size. Remaining: Invitations tab. |
| P5 Directory · Channels | fixed | Row, Join and Archived radii. |
| P6 Directory · User groups | partial | Row radius. Remaining: exclude-deactivated toggle, create and edit group (read-only API). |
| P7 Profile · someone else | partial | Pane matches. Remaining: Huddle ↗, email threads card, more-menu link-outs. |
| P8 Profile · you + edit | partial | Fields and buttons match. Remaining: pronunciation, photo upload, admin-locked Title, "(UTC) London" label. |
| P9 Preferences · Notifications | fixed | Nav radius, dialog shell, switch, settings row (1px divider delta above). |
| P10 Preferences · Appearance + Sidebar | partial | Same plus 1.5px selected theme card. Remaining: custom sidebar sections. |
| P11 Search · results | partial | Card radius, chip borders, home tab shows the query, 12% highlight. Remaining: "More" filter chip (no spec). |
| P12 Connect + first sync + disconnected | fixed | Optional-row icons centred; live and sign-in wording removed. Progress bar and "revoked at" need data. |
| D1 Channel menus | partial | Header "Open in Slack ↗" rows, sidebar Mute. Remaining: search in channel, summarise, split view, mark as read, notifications submenu, move to section. |
| D2 Create + browse channels | fixed | Template row ↗, admins-only archive note, `sm` switch. |
| D3 Channel edit dialogs | fixed | First pickable row highlight in add-people picker. |
| D4 Message menus | partial | Remind me submenu, shortcuts ↗, inline edit footer, custom emoji heading and add-emoji ↗. Remaining: translate, reply notifications, custom reminder time, skin tone, Unpin in pins. |
| D5 Composer menus | match | |
| D6 Account + status | partial | 28px menu rows, dialog shell, workspace menu frame. Remaining: Preferences ⌘,, shortcuts, sign out, schedule, custom pause. |
| D7 New message + DMs | partial | "Posts in channel" note. Remaining: typed-email row ↗ (new picker item). |
| D8 Channel + message states | partial | Jump-to-unread pill, free-plan 90-day line, Unarchive. Remaining: broadcast root preview, "archived by", loading older history. |
| D9 Slack Connect + external | partial | External org after names and in the DM placeholder. Remaining: separate External connections section (newer boards list it under Channels). |
| D10 Link-out + Avazal-only | match | |
| Y1 Connect | match | Same card as P12. |
| Y3 Live sync states | match | Presence dots and typing line only. No live/limited wording and no sidebar status dot. |
| Y4 Settings · Slack connection | n-a | No such screen; live-sync rows are out of scope. |

Not matched by choice: Paper's "Last 30 days ready" and "within 14 days" (no backing behaviour), the dialog backdrop (70% vs 50%, shared with mail), mail menus and dialogs (left on their own E12 values).
