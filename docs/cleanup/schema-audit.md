# Database schema audit

Every table in the Workspace (core) and Ledger databases, as of the expand step (core migration 0145, Ledger 0021). Better Auth tables are listed but were not changed. "Used by" counts production files that import the table through Drizzle, plus files that reach it through raw SQL; tests, dev seeds and e2e are excluded. Counts are word matches, so generic names such as `member`, `session` or `usage` overcount; every kept table was checked to have at least one production reader. Production row counts were not measured: agents have no production database access.

Verdicts: 126 keep, 19 drop-column, 3 merge, 3 drop. PostgreSQL enums: none (status columns are text with CHECK constraints). Indexes: no redundant ordinary indexes; the two apparent overlaps are partial indexes with different predicates. Two indexes go with their columns (`linear_delivery_pending_idx`, `mail_messages_from_lookup_idx`).

Rollout: the expand step (0145) adds `connect_intent` and the `mail_accounts` sync fields, backfills them, relaxes NOT NULL on columns the new code stops writing, and drops the two unused indexes; Ledger 0021 drops `slack_home_users`, which no deployed revision touches. The contract step (0146) drops the merged and unused tables and columns once the expand revision is healthy.

## Deferred

- Ledger GitHub OAuth tables: out of scope (#1356).
- `ledger.sources.retired_at`: dropped by its own thread (#1371).
- `contacts.thread_count`: looked write-only but feeds message facts; kept.

| DB | Table | Owner | Cols | Idx | Used by | Verdict | Evidence |
| --- | --- | --- | --: | --: | --- | --- | --- |
| core/auth | `account` | accounts | 13 | 1 | auth/crypto library | keep | Better Auth: left untouched by request. |
| core/auth | `invitation` | accounts | 8 | 2 | chat-sync, schema, ai, web, auth, email, slack, desktop (31 files) | keep | Better Auth: left untouched by request. |
| core/auth | `member` | accounts | 5 | 2 | web, chat, agents, access, slack, chat-sync, schema, ai, accounts, db, ambient, harnesses, mail, contacts, auth, crypto, documents, gmail, ledger, testing, fakes, ledger-api, server, desktop (438 files, +28 raw SQL) | keep | Better Auth: left untouched by request. |
| core/auth | `oauth_access_token` | db | 10 | 3 | auth/crypto library | keep | Better Auth: left untouched by request. |
| core/auth | `oauth_client` | db | 30 | 1 | auth/crypto library | keep | Better Auth: left untouched by request. |
| core/auth | `oauth_consent` | db | 7 | 2 | auth/crypto library | keep | Better Auth: left untouched by request. |
| core/auth | `oauth_refresh_token` | db | 11 | 2 | auth/crypto library | keep | Better Auth: left untouched by request. |
| core/auth | `organization` | accounts | 8 | 3 | web, chat, gmail, server, chat-sync, linear, config, access, ledger, mail, accounts, documents, db, contacts, ledger-api, agents, auth, schema, fakes (127 files, +2 raw SQL) | keep | Better Auth: left untouched by request. |
| core/auth | `session` | accounts | 9 | 1 | web, chat, schema, auth, testing, chat-sync, agent-api, slack, accounts, ai, ledger, agents, db-client, db, ledger-api, harnesses, ambient, desktop, server (347 files, +2 raw SQL) | keep | Better Auth: left untouched by request. |
| core/auth | `user` | accounts | 8 | 0 | web, cli, chat, ledger-api, ledger, chat-sync, agent-api, ambient, desktop, accounts, ai, scheduling, auth, gmail, linear, config, slack, contract, mail, agents, schema, server, harnesses, db, fakes (325 files, +19 raw SQL) | keep | Better Auth: left untouched by request. |
| core/auth | `verification` | accounts | 6 | 0 | auth/crypto library | keep | Better Auth: left untouched by request. |
| core | `access_events` | db | 9 | 2 | access (1 files, +1 raw SQL) | keep |  |
| core | `access_grants` | db | 21 | 4 | access, server (3 files, +1 raw SQL) | drop-column | card_workspace_id, card_channel_id, card_ts (never written) |
| core | `access_requests` | db | 9 | 1 | auth, server (2 files, +3 raw SQL) | keep |  |
| core | `agent_artifacts` | db | 11 | 1 | agents (2 files, +2 raw SQL) | drop-column | conversation_id, thread_root_id (never read) |
| core | `agent_asks` | db | 13 | 2 | agents (2 files, +1 raw SQL) | keep |  |
| core | `agent_connections` | db | 17 | 2 | chat, agents (7 files, +2 raw SQL) | keep |  |
| core | `agent_device_commands` | db | 9 | 1 | agents (2 files, +1 raw SQL) | keep |  |
| core | `agent_devices` | db | 7 | 1 | db, agents (4 files, +2 raw SQL) | keep |  |
| core | `agent_identities` | db | 19 | 5 | chat, db, auth (7 files, +3 raw SQL) | keep |  |
| core | `agent_oauth_states` | db | 9 | 1 | agents (2 files, +1 raw SQL) | keep |  |
| core | `agent_run_events` | db | 7 | 2 | agents (4 files, +2 raw SQL) | keep |  |
| core | `agent_runs` | db | 35 | 4 | chat, db, agents, ambient (19 files, +12 raw SQL) | keep |  |
| core | `agent_threads` | db | 6 | 1 | chat (1 files, +1 raw SQL) | keep |  |
| core | `agent_wakes` | db | 4 | 0 | chat (1 files, +1 raw SQL) | keep |  |
| core | `ambient_feedback` | db | 11 | 2 | ai, ambient (5 files, +2 raw SQL) | keep |  |
| core | `ambient_labels` | db | 15 | 1 | ambient (5 files, +5 raw SQL) | keep |  |
| core | `ambient_receipts` | db | 12 | 2 | ambient (1 files, +1 raw SQL) | keep |  |
| core | `apikey` | db | 22 | 3 | auth (1 files) | keep | Better Auth: left untouched by request. |
| core | `brain_links` | db | 14 | 1 | ambient (1 files, +2 raw SQL) | keep |  |
| core | `calendar_calendars` | db | 17 | 1 | db, calendar, scheduling, contacts (8 files, +4 raw SQL) | keep |  |
| core | `calendar_events` | db | 23 | 3 | calendar, contacts, scheduling, db (10 files, +3 raw SQL) | drop-column | etag, remote_updated_at (never read; RSVP fetches a fresh provider ETag) |
| core | `chat_accounts` | db | 14 | 3 | chat, server, db, access, chat-sync, ai, ambient, documents (62 files, +2 raw SQL) | drop-column | permission_requested_at (never read) |
| core | `chat_activity_done` | db | 5 | 2 | chat, ambient (5 files, +2 raw SQL) | keep |  |
| core | `chat_bot_grants` | db | 6 | 0 | chat, ai (3 files, +2 raw SQL) | keep |  |
| core | `chat_conversation_members` | db | 4 | 0 | chat, ambient, server (9 files, +4 raw SQL) | keep |  |
| core | `chat_conversations` | db | 25 | 2 | chat, access, chat-sync, ai, db, ambient, server (82 files, +13 raw SQL) | keep |  |
| core | `chat_deliveries` | db | 9 | 1 | chat, chat-sync, server (6 files, +2 raw SQL) | keep |  |
| core | `chat_drafts` | db | 8 | 1 | chat, server (6 files, +2 raw SQL) | keep |  |
| core | `chat_emoji` | db | 5 | 0 | chat, slack (4 files, +2 raw SQL) | keep |  |
| core | `chat_events` | db | 7 | 1 | chat, chat-sync, server (3 files, +3 raw SQL) | keep |  |
| core | `chat_files` | db | 24 | 1 | chat, fixtures, chat-sync, slack, db, server (17 files, +7 raw SQL) | keep |  |
| core | `chat_later` | db | 9 | 2 | chat, ambient (4 files, +2 raw SQL) | keep |  |
| core | `chat_members` | db | 20 | 0 | chat, ai, ambient, auth, chat-sync, server (28 files, +4 raw SQL) | keep |  |
| core | `chat_memberships` | db | 9 | 1 | chat, access, chat-sync, server, ambient (44 files, +6 raw SQL) | keep |  |
| core | `chat_mentions` | db | 6 | 1 | chat, ambient (10 files, +3 raw SQL) | keep |  |
| core | `chat_message_files` | db | 6 | 0 | chat, ai, server (11 files, +3 raw SQL) | keep |  |
| core | `chat_messages` | db | 25 | 5 | chat, db, ambient, chat-sync, server, ai, web (50 files, +14 raw SQL) | keep |  |
| core | `chat_operations` | db | 5 | 2 | chat, chat-sync (4 files, +2 raw SQL) | keep |  |
| core | `chat_orgs` | db | 8 | 0 | chat, chat-sync, ambient, server (6 files, +2 raw SQL) | keep |  |
| core | `chat_presence` | db | 13 | 1 | chat, chat-sync (6 files, +3 raw SQL) | keep |  |
| core | `chat_rate_budgets` | db | 4 | 0 | chat, chat-sync (2 files, +2 raw SQL) | keep |  |
| core | `chat_reaction_removals` | db | 6 | 0 | chat, chat-sync (2 files, +2 raw SQL) | keep |  |
| core | `chat_reactions` | db | 9 | 1 | chat (6 files, +4 raw SQL) | keep |  |
| core | `chat_scheduled_metadata` | db | 6 | 1 | chat (3 files, +2 raw SQL) | keep |  |
| core | `chat_sidebar_imports` | db | 5 | 0 | chat (3 files, +2 raw SQL) | keep |  |
| core | `chat_sidebar_section_items` | db | 4 | 2 | chat (2 files, +2 raw SQL) | keep |  |
| core | `chat_sidebar_sections` | db | 12 | 2 | chat, server (5 files, +2 raw SQL) | keep |  |
| core | `chat_task_rows` | db | 11 | 0 | chat, ambient, server (6 files, +3 raw SQL) | keep |  |
| core | `chat_task_views` | db | 5 | 0 | chat (2 files, +2 raw SQL) | keep |  |
| core | `chat_thread_states` | db | 8 | 1 | chat, ambient (11 files, +3 raw SQL) | keep |  |
| core | `chat_tracking` | db | 22 | 3 | chat, ambient, server (7 files, +2 raw SQL) | drop-column | requester_member_id, nudge_at, work_item_id, told_message_id (never read) |
| core | `chat_usergroups` | db | 9 | 0 | chat, ai, ambient (8 files, +4 raw SQL) | keep |  |
| core | `chat_workspaces` | db | 17 | 2 | chat, chat-sync, auth, ai, ambient, db, server (57 files, +5 raw SQL) | keep |  |
| core | `connect_intent` | db | 7 | 0 | server (2 files, +1 raw SQL) | keep | New: one short-lived OAuth/App install intent table for GitHub and Linear. |
| core | `contact_emails` | db | 5 | 1 | ai, contacts (4 files, +3 raw SQL) | keep |  |
| core | `contact_interactions` | db | 11 | 1 | contacts (5 files, +3 raw SQL) | keep |  |
| core | `contacts` | db | 19 | 1 | server, fixtures, ai, web, schema, db, contacts (85 files, +51 raw SQL) | drop-column | internal, created_at (never read; `thread_count` kept, it has a live reader) |
| core | `data_keys` | db | 9 | 2 | auth/crypto library | keep |  |
| core | `document_access_confirmations` | db | 4 | 0 | server (1 files, +1 raw SQL) | keep |  |
| core | `document_bindings` | db | 11 | 2 | chat, documents, server (10 files, +1 raw SQL) | keep |  |
| core | `document_drafts` | db | 6 | 0 | documents (5 files, +1 raw SQL) | keep |  |
| core | `document_revisions` | db | 8 | 1 | documents (6 files, +1 raw SQL) | keep |  |
| core | `document_sync_operations` | db | 19 | 1 | documents (5 files, +1 raw SQL) | drop-column | created_at (never read) |
| core | `file_nodes` | db | 10 | 1 | documents, db (10 files, +1 raw SQL) | keep |  |
| core | `github_delivery` | db | 9 | 1 | server, ambient (4 files, +1 raw SQL) | keep |  |
| core | `github_install_intent` | (removed from schema) | 6 | 0 | none | merge | Merge into `connect_intent` (provider = github). Same shape as the Linear intent. |
| core | `github_installation` | db | 5 | 0 | db, ambient, server (9 files, +1 raw SQL) | drop-column | github_owner_id, bound_at (never read) |
| core | `google_sync_states` | (removed from schema) | 9 | 0 | none | merge | Merge into `mail_accounts`. Only Gmail rows were live (one per account); cursor, backfill and watch fields move onto the account row and are backfilled in 0145. People rows were dead. |
| core | `linear_connect_intent` | (removed from schema) | 5 | 0 | none | merge | Merge into `connect_intent` (provider = linear). |
| core | `linear_connection` | db | 9 | 0 | server, schema, linear (6 files, +1 raw SQL) | drop-column | connected_at (never read) |
| core | `linear_delivery` | db | 8 | 0 | server (2 files) | drop-column | linear_organization_id, type, action, entity_id, issue_id, received_at and the pending index (dedupe only needs id + handled_at) |
| core | `mail_accounts` | db | 20 | 4 | gmail, db, ai, calendar, mail, scheduling, server, contacts (37 files, +9 raw SQL) | keep | Gains the Gmail sync cursor, backfill and watch fields from `google_sync_states`. |
| core | `mail_classifications` | db | 7 | 0 | ai (4 files, +5 raw SQL) | drop-column | from_person, needs_reply, model (never read) |
| core | `mail_classify_sweeps` | db | 3 | 0 | ai (1 files, +1 raw SQL) | keep |  |
| core | `mail_compose_drafts` | db | 14 | 3 | ai, mail (3 files, +4 raw SQL) | drop-column | created_at (never read) |
| core | `mail_drafts` | db | 19 | 4 | ai, scheduling, mail (6 files, +5 raw SQL) | drop-column | model, created_at, updated_at (never read) |
| core | `mail_events` | db | 6 | 1 | mail (2 files, +3 raw SQL) | keep |  |
| core | `mail_message_bodies` | db | 6 | 0 | ai, mail (6 files, +4 raw SQL) | keep |  |
| core | `mail_messages` | db | 19 | 7 | ai, mail, db, contacts (20 files, +7 raw SQL) | drop-column | from_lookup and its index (never queried) |
| core | `mail_outbox` | db | 18 | 5 | db, ai, mail (8 files, +3 raw SQL) | drop-column | provider_thread_id (never read) |
| core | `mail_pending_changes` | db | 7 | 1 | mail (2 files, +1 raw SQL) | keep |  |
| core | `mail_threads` | db | 13 | 3 | scheduling, db, ai, mail, contacts (14 files, +5 raw SQL) | keep |  |
| core | `member_departures` | db | 3 | 0 | auth (2 files, +1 raw SQL) | keep |  |
| core | `member_settings` | db | 7 | 0 | chat, ai (4 files, +3 raw SQL) | keep |  |
| core | `people_profiles` | (removed from schema) | 11 | 1 | none | drop | Drop. No writer since Google People sync was removed; only legacy cleanup code read it (removed). |
| core | `scheduling_preferences` | db | 9 | 0 | scheduling, ai (2 files, +1 raw SQL) | drop-column | created_at, updated_at (never read) |
| core | `todo_activity` | db | 7 | 1 | chat, schema, server (5 files, +1 raw SQL) | keep |  |
| core | `todo_field` | db | 14 | 2 | chat (2 files, +1 raw SQL) | drop-column | updated_at (never read) |
| core | `todo_field_value` | db | 6 | 1 | chat (3 files, +1 raw SQL) | drop-column | updated_by_user_id, updated_at (never read) |
| core | `todo_view_field` | db | 4 | 0 | chat (1 files, +1 raw SQL) | keep |  |
| core | `trigger_matches` | db | 11 | 2 | ambient (3 files, +3 raw SQL) | keep |  |
| core | `trigger_skips` | db | 7 | 1 | ambient (1 files, +3 raw SQL) | keep |  |
| core | `triggers` | db | 29 | 3 | web, chat, desktop, ai, ambient, calendar, mail, slack, agents, db, ui, harnesses, schema, google-sync, ledger, fakes, server (299 files, +121 raw SQL) | keep |  |
| core | `viewable_shares` | db | 5 | 1 | server (1 files, +1 raw SQL) | keep |  |
| core | `work_completion` | db | 18 | 1 | server (2 files, +2 raw SQL) | keep |  |
| core | `work_development` | db | 11 | 1 | schema, server (8 files, +2 raw SQL) | drop-column | linked_by_user_id (only read by the removed suggestion flow) |
| core | `work_development_suggestion` | (removed from schema) | 9 | 1 | none | drop | Drop. Suggestion endpoints had no web or desktop caller; the flow and its routes are removed. |
| core | `work_document` | db | 4 | 1 | server (1 files, +1 raw SQL) | keep |  |
| core | `work_item` | db | 14 | 0 | chat, server, db (11 files, +1 raw SQL) | keep |  |
| core | `work_item_agent_claim` | db | 19 | 2 | chat (3 files, +1 raw SQL) | keep |  |
| ledger | `account` | ledger | 13 | 1 | auth/crypto library | keep | Better Auth: left untouched by request. |
| ledger | `batches` | ledger | 9 | 0 | chat, chat-sync, ledger, web, desktop (9 files) | keep |  |
| ledger | `current_versions` | ledger | 5 | 2 | ledger (1 files, +15 raw SQL) | keep |  |
| ledger | `data_keys` | ledger | 9 | 2 | auth/crypto library | keep |  |
| ledger | `dedupe` | ledger | 5 | 1 | linear, triggers, ai, web, schema, ledger, ambient (18 files) | keep |  |
| ledger | `deliveries` | ledger | 16 | 3 | chat, web, schema, chat-sync, db, agents, ledger (44 files, +2 raw SQL) | keep |  |
| ledger | `delivery_events` | ledger | 4 | 0 | raw SQL in 6 files | keep |  |
| ledger | `edges` | ledger | 13 | 6 | ledger, web (25 files, +5 raw SQL) | keep |  |
| ledger | `erasures` | ledger | 7 | 0 | ledger (8 files) | keep |  |
| ledger | `events` | ledger | 15 | 6 | web, chat, agents, access, scheduling, calendar, triggers, schema, ledger, chat-sync, fixtures, slack, ambient, ai, contacts, db, ui, gmail, harnesses, mail, billing, fakes, server, ledger-cli, ledger-api, desktop (508 files, +15 raw SQL) | keep |  |
| ledger | `github_install_intents` | ledger | 7 | 1 | raw SQL in 4 files | keep | Keep: Ledger GitHub OAuth, out of scope (#1356). |
| ledger | `github_install_notices` | ledger | 3 | 1 | raw SQL in 3 files | keep |  |
| ledger | `github_installs` | ledger | 8 | 1 | raw SQL in 5 files | keep |  |
| ledger | `identities` | ledger | 8 | 3 | chat, ledger, slack, schema, auth, db, web, desktop, server (69 files, +3 raw SQL) | keep |  |
| ledger | `identity_log` | ledger | 9 | 1 | ledger (1 files, +5 raw SQL) | keep |  |
| ledger | `keys` | ledger | 12 | 1 | web, chat, testing, contacts, chat-sync, auth, gmail, ledger, agent-api, crypto, fixtures, documents, contract, linear, agents, db, ai, ambient, schema, mail, slack, billing, ui, desktop, ledger-api, server, fakes, cli (454 files, +16 raw SQL) | keep |  |
| ledger | `linear_installs` | ledger | 6 | 1 | raw SQL in 3 files | keep |  |
| ledger | `linear_teams` | ledger | 6 | 1 | ledger, ledger-api (2 files, +4 raw SQL) | keep |  |
| ledger | `link_jobs` | ledger | 10 | 1 | raw SQL in 8 files | keep |  |
| ledger | `link_log` | ledger | 14 | 2 | ledger (1 files, +6 raw SQL) | keep |  |
| ledger | `match_queue` | ledger | 7 | 1 | raw SQL in 6 files | dropped (0027): no consumer ever claimed it |  |
| ledger | `oauth_access_token` | ledger | 10 | 3 | auth/crypto library | keep | Better Auth: left untouched by request. |
| ledger | `oauth_client` | ledger | 30 | 1 | auth/crypto library | keep | Better Auth: left untouched by request. |
| ledger | `oauth_consent` | ledger | 7 | 2 | auth/crypto library | keep | Better Auth: left untouched by request. |
| ledger | `oauth_refresh_token` | ledger | 11 | 2 | auth/crypto library | keep | Better Auth: left untouched by request. |
| ledger | `slack_backfills` | ledger | 15 | 0 | raw SQL in 5 files | keep |  |
| ledger | `slack_channels` | ledger | 8 | 0 | raw SQL in 7 files | keep |  |
| ledger | `slack_home_users` | (removed from schema) | 4 | 0 | none | drop | Drop. Written only by the Ledger Slack App Home, which was removed; no reader or writer remains. |
| ledger | `slack_installs` | ledger | 14 | 0 | raw SQL in 7 files | keep |  |
| ledger | `slack_oauth_states` | ledger | 5 | 2 | raw SQL in 2 files | keep |  |
| ledger | `source_targets` | ledger | 9 | 0 | raw SQL in 21 files | keep |  |
| ledger | `sources` | ledger | 12 | 2 | web, chat, slack, ai, schema, mail, db, crypto, documents, agents, ledger, ambient, server, ledger-api (239 files, +41 raw SQL) | keep | Keep. `retired_at` dropped separately by thr_2a66d939744048f6a87471dcc529e61f (#1371). |
| ledger | `usage` | ledger | 8 | 0 | web, fixtures, slack, ai, schema, ledger, gmail, billing, harnesses, server, ledger-api, desktop (55 files) | keep | Keep: read by the usage repository for metering. |
| ledger | `verification` | ledger | 6 | 0 | auth/crypto library | keep | Better Auth: left untouched by request. |
| ledger | `version_backing` | ledger | 3 | 0 | raw SQL in 7 files | keep |  |
| ledger | `version_log` | ledger | 5 | 1 | ledger (1 files, +5 raw SQL) | keep |  |
| ledger | `watermarks` | ledger | 2 | 0 | ledger (3 files) | keep |  |
| ledger | `wipe_jobs` | ledger | 10 | 1 | raw SQL in 3 files | keep |  |
| ledger | `work_items` | ledger | 8 | 0 | server, ledger, schema (5 files, +13 raw SQL) | keep |  |
| ledger | `work_members` | ledger | 8 | 2 | ledger (3 files, +18 raw SQL) | keep |  |
