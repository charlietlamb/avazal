# Workspace schema and API review — handoff for Lavi

Audited against Workspace `main` at `353612b`. This is a source and local migration audit, not a measurement of production traffic or an audit of Ledger storage. **Keep** means there is a live witness, the object is protected, or we do not yet have evidence strong enough to delete it. **Remove now** means the private code is redundant or has no live caller in the checked-in system. **Drop after approval** means a storage candidate, not a finding that the column is empty or a migration ready to run. No public contract, enabled feature, production data, or migration history changes in this PR.

The Workspace stays at `/w` when the Ledger dashboard moves to `/`. [Ledger plan §§12 and 14](../ledger/plan.md) preserve Workspace auth and behavior; §§16–17 specify Ledger phases and launch gates, not a license to delete Workspace features. Protected Ledger and OAuth code and files changed by the active PRs (#1255, #1257, #1260) are off-limits. #1240, #1256, #1258 and #1259 had landed at the audited head.

## Evidence and limits

- Enumerated methods and paths from the Effect HTTP API groups rather than guessing from filenames. Traced web and desktop adapters, raw requests, generated CLI and MCP catalogs, the public API’s in-process Workspace client, OAuth and webhook dispatch, signed links, scheduled jobs, and dev-only registrations. Weak source matches are leads, not proof: a route prefix can match a different method, and identical field names can belong to unrelated tables. For removals below, checked exact method and handler references against those dispatch paths.
- Rehearsed current Drizzle migrations against private PostgreSQL and reconciled the resulting table names with the Drizzle exports. The physical inventory has 1,199 columns, 299 indexes and 419 constraints. This does not prove production history, external readership, row occupancy, or consumers outside the checked-out repo.
- A row may supply a field to provider storage, row codecs, defaults, joins, uniqueness, FKs, deletes, recovery, key rotation or external library adapters without directly selecting that field in application code. The storage inventory includes conservative keeps when evidence is only table-level, not an assertion that every remaining field has a confirmed business reader.
- Layer roots include [HTTP composition](../../apps/server/src/routes/api.ts), the [worker dispatcher](../../apps/server/src/worker/worker-live.ts), [document workers](../../apps/server/src/worker/document-worker.ts), [ambient job dispatch](../../apps/server/src/assistant/ambient-jobs.ts), [object registration](../../apps/server/src/layers/refs.ts) and [scheduled jobs](../../infra/server.sh). Do not interpret test-only construction as runtime reachability, or a missing direct import as evidence against runtime registration. The service review below distinguishes dead methods from reachable layers; it does not claim proof for every leaf of every transitive dependency.

## Remove now

| Domain | Removed | Evidence and preserved behavior |
| --- | --- | --- |
| Linear | `GET/POST /v1/linear/issues`, `PATCH /v1/linear/issues/:key`, `GET/POST /v1/linear/issues/:key/comments`, `GET /v1/linear/sources` | Only private declarations, handlers, tests and [historical plan](../plans/linear.md) referenced these methods. The [public task adapter](../../apps/server/src/public/tasks/linear.ts) uses teams, views, issue detail and task-source CRUD/comments; the assistant calls the provider, not the retired routes. The [integration test](../../apps/server/tests/linear-api.integration.test.ts) still exercises OAuth, unauthorized and missing-source handling, refs, task writes and comments, and webhook settlement/revocation. Provider types used by live methods remain. |
| Work | `GET /v1/work/items/:id/completion` | [Work detail](../../apps/server/src/routes/work-items.ts) already returns the same completion read model; the [web API](../../apps/web/src/tasks/api/work-completion.ts) only uses that URL with PUT. Kept the write, automatic-completion setting and queue/wake path. Shared Effect path and scope schemas across work, completion, documents and development without changing encoded fields. |
| Billing | `GET /v1/billing` | Only a router-dispatch fixture and the endpoint’s own permission test called the read. Web boot uses `GET /v1/access`. Kept runtime access/entitlements, Autumn registration and metering. `Billing.account` is now test-only in the shared package; B is retaining it and its tests. |
| Public schema | `endpointOf` export | No references outside its declaration; no change to the catalog or wire shapes. |

No table, column, whole service, or source file is removed in this PR. No shipping caller needed migration. B owns the removal of `OutboxRepository.{byMessageId,firstCreatedAt,liveSince}` (only interface/implementation/fake) and retains `AccessLog.history` and its tests. `ContactProjection.merge`/`mergeContacts` (only an integration-test caller) is a separate shared-package follow-up. Keep access audit writes and their prune, outbox Message-ID uniqueness, and live contact projection. Keep the no-op `SyncPeople` decoder until old messages are drained; `SweepStale` still invokes `PeopleCleanup` for legacy aliases.

## Server services and layers

| Area | Keep and reachability evidence |
| --- | --- |
| Server composition and auth | [AppLive](../../apps/server/src/layers/app.ts) merges infrastructure, provider connections, feature services and the assistant. [The HTTP root](../../apps/server/src/app.ts) constructs auth discovery, raw dispatch and the API from that environment. Better Auth invokes hook and plugin storage indirectly; workspace erasure and key rotation are retained. |
| Billing and access | The [feature middleware](../../apps/server/src/routes/feature-access.ts), workspace feature flags, account provisioning and metering still require Autumn and access services; only the account read handler was removed. |
| Linear, GitHub and work | [Linear task handlers](../../apps/server/src/routes/linear-tasks.ts) still use provider access for source resolution, scoped mutations and comments. Webhooks and the worker still reach the GitHub/Linear delivery stores, PR refresh, work reconciliation and automated completion. |
| Chat and shipping clients | [Desktop Slack import](../../apps/desktop/src/main/slack/import/import-api.ts), desktop upload, realtime feeds, raw Slack webhooks and Socket Mode reach chat storage/worker layers. Keep shared layers even when a historical web URL has no literal caller. |
| Mail, calendar and contacts | Provider webhooks and the worker reach sync, contact projection, event delivery and the outbox. Public events/people operations reach scheduling and contacts through the in-process Workspace client. |
| Documents and sharing | The document worker reaches sync/recovery and the refs registry resolves document and Linear objects by kind. Public documents and links still call Workspace document/link handlers; signed URLs, preview images and crawler rewrites stay live. |
| Agents, triggers and ambient | Public runs, device reports, the run watcher, trigger tick and ambient job dispatch all reach these layers. Only the isolated asks/undo chain and two ambient endpoints are proposed cuts; keep decision writes, legacy decoders and receipt undo. |

## PROPOSED CUTS — Charlie’s decision, not implemented

| Candidate | Evidence and decision |
| --- | --- |
| Slack workspace reimport | The [sidebar spec](../design/sidebar-spec.md) specifies it, but only server endpoint tests call it; mail reimport is separate. If retired, remove the endpoint, `ChatAccountControl.reimport` and its exclusive `BackfillStore.reset`; preserve history settings, reopen, sync and disconnect. |
| Agent ask inbox and standalone run/step undo | Four private routes are documented in the [task-queue spec](../design/task-queue-spec.md) but have no checked-in product callers. Retirement would orphan `Asks.pending`/`AskView` and the `RunUndo`/`RunEffects` chain; agent layer changes overlap protected work. Keep public `runs.answer` and `Asks.decide`, event-history decoding (including `Undone`), and separate receipt undo. |
| Ambient state batch/unlink | Only the [ambient plan](../plans/ambient.md) names the two HTTP calls. If retired, remove the request schema and handlers; owed/classification/arrival still consume ambient state, shadow labels power the live diagnostic, and receipt undo still reverses links. |
| Work development suggestions | Both suggestion methods lack shipped callers but are documented in the [side-panes spec](../design/side-panes-spec.md). Cut only with approval, then remove their storage and lock branch; retain explicit PR linking, selection, refresh and completion. [TQ-10a](../plans/task-queue.md#removal-ledger) describes replacing Workspace completion, but the current web still writes through it and the worker still acts on it. Don’t infer approval to implement TQ-10a in this cleanup. |
| Linear provisioning and provider breadth | No first-party product caller for connect/disconnect; callback is provider-facing and these routes provision the live public task source. Keep pending a replacement and external-consumer check. Similarly, don’t cut GitHub merge automation or Slack assistant as a consequence of Ledger MVP intake. |
| Other Workspace scope | Desktop column diagnostics, featured workflows, Slack huddle/list/canvas parity, shadow diagnostics, standalone coding-agent orchestration, forwarding, send-as, scheduled send and outbound attachments have live paths. They are separate product decisions, not dead code. The legacy MCP `?tools=operations` shape is documented; retain until external migration is agreed. |
| Organization erasure and legacy grants | Better Auth may return before the organization-deletion hook with current settings. The registered Workspace erasure service implements a documented guarantee; reconcile configuration and the runbook before deleting code. Keep canvas/document grant references and historic audit metadata pending a data review. |

## Drop after approval — draft SQL, not a migration

Verify historical row usage and external readers, relevant FKs/indexes and constraints, raw fixture/copy SQL, key-rotation registries and active writer rollout first. The columns below are unused by current business readers or only populated as metadata, but required writers and implicit full-row projections must stay compatible until the approved rollout. Do not add `CASCADE`, remove legacy sync rows, or touch `public.verification` or Workspace OAuth tables. For the reviewed Drizzle 0.45.2 journal, `0144_notice_delivery_leases` had the last `created_at` watermark (`1796316704010`); re-read the live journal before numbering any approved migration and append in order.

| Storage | Why it is a candidate |
| --- | --- |
| Access grant card fields | Only definition, history and a readable-column test; the live grant response returns `card: null`. Keep that wire shape. |
| Slack account permission timestamp and tracking placeholders | No runtime selection of the permission timestamp; tracking placeholders are initialized to null but not used by the assistant. Keep `closed_at` for its tested state invariant. |
| Agent artifact conversation/thread IDs | Written, not projected by public documents or artifact summaries; verify any historical consumers first. |
| Mail classifications, drafts and Gmail sync | Classifier uses tab/source, not the residual score/model fields; draft and Google-sync timestamps/model are only stamped. Message `from_lookup` is generated/indexed but no lookup predicate uses it; the dynamic object registry does use `rfc822_lookup` and search terms. Outbox delivery stores the provider thread ID but does not use it. |
| Calendar and contacts | RSVP fetches a fresh ETag; remote modification metadata is written but not read. Contacts project internal/thread counts without a runtime reader, and directory cache versioning uses `updated_at`, not `created_at`. Scheduling preference timestamps are write-only. |
| GitHub, Linear, documents and todo metadata | GitHub authorization checks tenant/repo IDs, not owner or binding timestamp (fixtures seed both). Linear webhook settlement reads delivery ID and `handled_at` and otherwise consumes the payload; removing `received_at` also drops the pending index. Keep `linear_connection.connected_by` because its FK cascade matters. Document recovery orders by `updated_at`; todo history reads `todo_activity`, and todo authorization reads the field creator. |
| Legacy profiles | Only tests insert profiles now, but stale cleanup can still remove profile-derived aliases. Defer until legacy rows and pending `ForgetPeople` messages are accounted for. Any cleanup of `people:%` sync state requires a separate decision. |
| Work suggestions | Table and `work_development.linked_by_user_id` are eligible only after the suggestion flow and lock branch are retired. |

```sql
ALTER TABLE public.access_grants
  DROP COLUMN card_workspace_id, DROP COLUMN card_channel_id, DROP COLUMN card_ts;
ALTER TABLE public.chat_accounts DROP COLUMN permission_requested_at;
ALTER TABLE public.chat_tracking
  DROP COLUMN requester_member_id, DROP COLUMN nudge_at, DROP COLUMN work_item_id,
  DROP COLUMN told_message_id;
ALTER TABLE public.agent_artifacts DROP COLUMN conversation_id, DROP COLUMN thread_root_id;
ALTER TABLE public.mail_classifications DROP COLUMN from_person, DROP COLUMN needs_reply, DROP COLUMN model;
ALTER TABLE public.mail_drafts DROP COLUMN model, DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.mail_compose_drafts DROP COLUMN created_at;
ALTER TABLE public.google_sync_states DROP COLUMN updated_at;
ALTER TABLE public.mail_messages DROP COLUMN from_lookup;
ALTER TABLE public.mail_outbox DROP COLUMN provider_thread_id;
ALTER TABLE public.calendar_events DROP COLUMN etag, DROP COLUMN remote_updated_at;
ALTER TABLE public.contacts DROP COLUMN internal, DROP COLUMN thread_count, DROP COLUMN created_at;
ALTER TABLE public.scheduling_preferences DROP COLUMN created_at, DROP COLUMN updated_at;
ALTER TABLE public.github_installation DROP COLUMN github_owner_id, DROP COLUMN bound_at;
ALTER TABLE public.linear_connection DROP COLUMN connected_at;
ALTER TABLE public.linear_delivery
  DROP COLUMN linear_organization_id, DROP COLUMN type, DROP COLUMN action,
  DROP COLUMN entity_id, DROP COLUMN issue_id, DROP COLUMN received_at;
ALTER TABLE public.document_sync_operations DROP COLUMN created_at;
ALTER TABLE public.todo_field DROP COLUMN updated_at;
ALTER TABLE public.todo_field_value DROP COLUMN updated_by_user_id, DROP COLUMN updated_at;

DROP TABLE public.people_profiles;

DROP TABLE public.work_development_suggestion;
ALTER TABLE public.work_development DROP COLUMN linked_by_user_id;
```

**Not proposed for DDL now:** Review the protected `triggers.kind` only with the trigger owners (`0142_trigger_sources` backfilled `sources`). Agent thread/wake created times; ask created/decider/decision times; link policy/actor metadata; feedback link ID; and receipt undo actor are audit/history fields whose retention is undecided. Keep sidebar mutation/import times, task-view `updated_at` and org `synced_at` pending review of required writers and sync/operator use. Keep sealed ask payloads pending key-rotation review.

The draft statements were executed in one transaction on a disposable database after applying the current migration journal and then rolled back. That checks syntax and empty-schema dependency behavior only; it does not establish safe deployment or justify removing any required writer, full-row projection, or checked-in Drizzle definition today.

## Physical storage inventory

Each row accounts for every physical column. Keep is a conservative verdict when the evidence is table-level only. Candidate columns match the SQL above; candidate tables also require the preconditions above.

| Table | Keep columns | Drop after approval | Table-level witness or boundary |
| --- | --- | --- | --- |
| `access_events` | `id`, `organization_id`, `actor_user_id`, `actor_agent_id`, `action`, `object_id`, `grant_id`, `metadata`, `at` | — | [`packages/access/src/access-log.ts`](../../packages/access/src/access-log.ts) |
| `access_grants` | `id`, `organization_id`, `mail_thread_id`, `contact_id`, `calendar_event_id`, `grantee_user_id`, `grantee_conversation_id`, `level`, `granted_by`, `created_at`, `revoked_at`, `document_id`, `chat_workspace_id`, `chat_file_id`, `chat_item_id`, `link_token_hash`, `object_id`, `grantee_key` | `card_workspace_id`, `card_channel_id`, `card_ts` | [`apps/server/src/repositories/canvas-snapshots.ts`](../../apps/server/src/repositories/canvas-snapshots.ts), [`packages/access/src/grant-levels.ts`](../../packages/access/src/grant-levels.ts) |
| `access_requests` | `id`, `organization_id`, `user_id`, `email`, `status`, `referrer_user_id`, `source_object_id`, `created_at`, `reviewed_at` | — | [`apps/server/src/billing/access-request-rows.ts`](../../apps/server/src/billing/access-request-rows.ts), [`packages/auth/src/membership/member-queries.ts`](../../packages/auth/src/membership/member-queries.ts) |
| `account` | `id`, `account_id`, `provider_id`, `user_id`, `access_token`, `refresh_token`, `id_token`, `access_token_expires_at`, `refresh_token_expires_at`, `scope`, `password`, `created_at`, `updated_at` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `agent_artifacts` | `id`, `organization_id`, `run_id`, `kind`, `title`, `items`, `created_at`, `owner_id`, `visibility` | `conversation_id`, `thread_root_id` | [`packages/agents/src/repositories/artifact-rows.ts`](../../packages/agents/src/repositories/artifact-rows.ts), [`packages/agents/src/repositories/sealed-rows.ts`](../../packages/agents/src/repositories/sealed-rows.ts) |
| `agent_asks` | `id`, `organization_id`, `run_id`, `question`, `action`, `action_hash`, `status`, `answer`, `used_at`, `decided_by`, `decided_at`, `expires_at`, `created_at` | — | [`packages/agents/src/repositories/ask-rows.ts`](../../packages/agents/src/repositories/ask-rows.ts), [`packages/agents/src/repositories/sealed-rows.ts`](../../packages/agents/src/repositories/sealed-rows.ts) |
| `agent_connections` | `id`, `organization_id`, `owner_user_id`, `provider`, `label`, `principal`, `hint`, `shared`, `status`, `secret`, `targets`, `created_at`, `updated_at`, `access_kind`, `scopes`, `expires_at`, `device_id` | — | [`packages/agents/src/repositories/connection-rows.ts`](../../packages/agents/src/repositories/connection-rows.ts), [`packages/agents/src/repositories/connection-tokens.ts`](../../packages/agents/src/repositories/connection-tokens.ts) |
| `agent_device_commands` | `id`, `organization_id`, `device_id`, `run_id`, `kind`, `payload`, `created_at`, `claimed_at`, `done_at` | — | [`packages/agents/src/repositories/device-commands.ts`](../../packages/agents/src/repositories/device-commands.ts), [`packages/agents/src/repositories/sealed-rows.ts`](../../packages/agents/src/repositories/sealed-rows.ts) |
| `agent_devices` | `id`, `organization_id`, `owner_user_id`, `name`, `clis`, `last_seen_at`, `created_at` | — | [`packages/agents/src/repositories/connections.ts`](../../packages/agents/src/repositories/connections.ts), [`packages/agents/src/repositories/devices.ts`](../../packages/agents/src/repositories/devices.ts) |
| `agent_identities` | `id`, `organization_id`, `owner_user_id`, `name`, `handle`, `picture`, `photo`, `instructions`, `permissions`, `reach`, `audience`, `enabled`, `created_at`, `updated_at`, `scope`, `fronts`, `posting`, `post_as_owner_fallback`, `transfer` | — | [`packages/auth/src/repositories/agent-identities.ts`](../../packages/auth/src/repositories/agent-identities.ts), [`packages/auth/src/repositories/agent-identity-rows.ts`](../../packages/auth/src/repositories/agent-identity-rows.ts) |
| `agent_oauth_states` | `id`, `organization_id`, `user_id`, `provider`, `client_id`, `redirect_uri`, `shared`, `verifier`, `expires_at` | — | [`packages/agents/src/repositories/oauth-flows.ts`](../../packages/agents/src/repositories/oauth-flows.ts), [`packages/agents/src/repositories/sealed-rows.ts`](../../packages/agents/src/repositories/sealed-rows.ts) |
| `agent_run_events` | `id`, `organization_id`, `run_id`, `seq`, `key`, `at`, `event` | — | [`packages/agents/src/repositories/run-rows.ts`](../../packages/agents/src/repositories/run-rows.ts), [`packages/agents/src/repositories/run-store-append.ts`](../../packages/agents/src/repositories/run-store-append.ts) |
| `agent_runs` | `id`, `organization_id`, `requester_user_id`, `connection_id`, `harness`, `title`, `target`, `state`, `external_id`, `external_url`, `source`, `bound`, `reply`, `cursor`, `last_seq`, `watch`, `lease_owner`, `lease_until`, `created_at`, `updated_at`, `trigger_id`, `access`, `preapproved`, `places`, `reads`, `routes`, `routes_queued_at`, `trigger_cause`, `outcome`, `deliveries`, `match`, `captain`, `thread_key`, `model`, `model_fallback` | — | [`packages/agents/src/repositories/ask-rows.ts`](../../packages/agents/src/repositories/ask-rows.ts), [`packages/agents/src/repositories/devices.ts`](../../packages/agents/src/repositories/devices.ts) |
| `agent_threads` | `identity_id`, `organization_id`, `conversation_id`, `root_message_id`, `created_at`, `spoke_at` | — | [`packages/chat/src/repositories/agents/agent-threads.ts`](../../packages/chat/src/repositories/agents/agent-threads.ts) |
| `agent_wakes` | `conversation_id`, `message_id`, `organization_id`, `created_at` | — | [`packages/chat/src/repositories/agents/agent-threads.ts`](../../packages/chat/src/repositories/agents/agent-threads.ts) |
| `ambient_feedback` | `id`, `organization_id`, `message_source`, `conversation_id`, `message_id`, `user_id`, `trigger_id`, `link_id`, `kind`, `value`, `created_at` | — | [`packages/ambient/src/repositories/assistant/owed-query.ts`](../../packages/ambient/src/repositories/assistant/owed-query.ts), [`packages/ambient/src/repositories/assistant/owed-store.ts`](../../packages/ambient/src/repositories/assistant/owed-store.ts) |
| `ambient_labels` | `message_source`, `conversation_id`, `message_id`, `organization_id`, `thread_id`, `type`, `type_p`, `incident_p`, `asks_action_p`, `source`, `model`, `policy_version`, `created_at`, `answers`, `text_hmac` | — | [`packages/ambient/src/repositories/assistant/owed-query.ts`](../../packages/ambient/src/repositories/assistant/owed-query.ts), [`packages/ambient/src/repositories/label-store.ts`](../../packages/ambient/src/repositories/label-store.ts) |
| `ambient_receipts` | `id`, `organization_id`, `run_id`, `step_key`, `actor_id`, `recipient_id`, `effect`, `subject_key`, `target_ref`, `created_at`, `undone_at`, `undone_by` | — | [`packages/ambient/src/repositories/receipt-store.ts`](../../packages/ambient/src/repositories/receipt-store.ts) |
| `apikey` | `id`, `config_id`, `name`, `start`, `prefix`, `key`, `reference_id`, `refill_interval`, `refill_amount`, `last_refill_at`, `enabled`, `rate_limit_enabled`, `rate_limit_time_window`, `rate_limit_max`, `request_count`, `remaining`, `last_request`, `expires_at`, `created_at`, `updated_at`, `permissions`, `metadata` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `brain_links` | `id`, `organization_id`, `from_key`, `to_key`, `from_ref`, `to_ref`, `kind`, `basis`, `confidence`, `policy_version`, `created_by`, `created_at`, `undone_at`, `undone_by` | — | [`packages/ambient/src/repositories/link-store.ts`](../../packages/ambient/src/repositories/link-store.ts) |
| `calendar_calendars` | `id`, `organization_id`, `account_id`, `google_id`, `summary`, `primary`, `selected`, `color`, `time_zone`, `channel_id`, `channel_resource_id`, `channel_token_hash`, `updated_at`, `watch_expires_at`, `sync_token`, `sync_window_start`, `sync_window_end` | — | [`apps/server/src/dev/seed/demo/calendar.ts`](../../apps/server/src/dev/seed/demo/calendar.ts), [`packages/calendar/src/repositories/calendars.ts`](../../packages/calendar/src/repositories/calendars.ts) |
| `calendar_events` | `id`, `organization_id`, `account_id`, `calendar_id`, `google_id`, `time_kind`, `starts_at`, `ends_at`, `time_zone`, `start_date`, `end_date`, `kind`, `availability`, `status`, `title`, `attendees`, `organizer`, `recurring_event_id`, `meeting_link`, `private`, `description` | `etag`, `remote_updated_at` | [`packages/calendar/src/access/calendar-event-policy.ts`](../../packages/calendar/src/access/calendar-event-policy.ts), [`packages/calendar/src/repositories/event-time-columns.ts`](../../packages/calendar/src/repositories/event-time-columns.ts) |
| `chat_accounts` | `id`, `organization_id`, `workspace_id`, `user_id`, `auth_account_id`, `member_external_id`, `scope`, `status`, `created_at`, `updated_at`, `import_seen_at`, `search_seeded_at`, `home_opened_at` | `permission_requested_at` | [`apps/server/src/agents/identity-router.ts`](../../apps/server/src/agents/identity-router.ts), [`apps/server/src/assistant/reaction-gate.ts`](../../apps/server/src/assistant/reaction-gate.ts) |
| `chat_activity_done` | `account_id`, `conversation_id`, `message_id`, `organization_id`, `done_at` | — | [`packages/ambient/src/repositories/assistant/owed-query.ts`](../../packages/ambient/src/repositories/assistant/owed-query.ts), [`packages/ambient/src/services/assistant/home-model.ts`](../../packages/ambient/src/services/assistant/home-model.ts) |
| `chat_bot_grants` | `workspace_id`, `organization_id`, `installer_account_id`, `auth_account_id`, `updated_at`, `bot_user_id` | — | [`packages/ai/src/repositories/ambient/chat-arrivals.ts`](../../packages/ai/src/repositories/ambient/chat-arrivals.ts), [`packages/chat/src/repositories/accounts/chat-bot-grants.ts`](../../packages/chat/src/repositories/accounts/chat-bot-grants.ts) |
| `chat_conversation_members` | `conversation_id`, `member_external_id`, `organization_id`, `workspace_id` | — | [`apps/server/src/repositories/shared-places/place-queries.ts`](../../apps/server/src/repositories/shared-places/place-queries.ts), [`packages/ambient/src/repositories/trigger-rosters.ts`](../../packages/ambient/src/repositories/trigger-rosters.ts) |
| `chat_conversations` | `id`, `organization_id`, `workspace_id`, `external_id`, `kind`, `name`, `topic`, `purpose`, `dm_member_external_id`, `shared`, `is_archived`, `is_read_only`, `properties`, `created_by`, `remote_created_at`, `latest_message_at`, `synced_at`, `import_enabled`, `live_since`, `backfill_page_token`, `backfill_progress_at`, `backfill_completed_at`, `backfill_claimed_by`, `search_progress_at`, `search_completed_at` | — | [`apps/server/src/agents/identity-router.ts`](../../apps/server/src/agents/identity-router.ts), [`apps/server/src/assistant/dm-describe.ts`](../../apps/server/src/assistant/dm-describe.ts) |
| `chat_deliveries` | `provider`, `delivery_id`, `received_at`, `notice_feed_id`, `notice_mention`, `notice_lease_until`, `notice_organization_id`, `notice_user_id`, `notice_payload` | — | [`packages/chat-sync/src/services/backfill/retention-prune.ts`](../../packages/chat-sync/src/services/backfill/retention-prune.ts), [`packages/chat/src/repositories/chat-deliveries.ts`](../../packages/chat/src/repositories/chat-deliveries.ts) |
| `chat_drafts` | `account_id`, `conversation_id`, `thread_root_id`, `organization_id`, `content`, `updated_at`, `files`, `source` | — | [`apps/server/src/public/messages/shape-slack.ts`](../../apps/server/src/public/messages/shape-slack.ts), [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `chat_emoji` | `workspace_id`, `name`, `organization_id`, `url`, `alias_for` | — | [`packages/chat/src/repositories/apply/apply-workspace.ts`](../../packages/chat/src/repositories/apply/apply-workspace.ts), [`packages/chat/src/repositories/reads/directory-read.ts`](../../packages/chat/src/repositories/reads/directory-read.ts) |
| `chat_events` | `workspace_id`, `seq`, `organization_id`, `conversation_id`, `type`, `payload`, `created_at` | — | [`apps/server/src/repositories/shared-places/place-events.ts`](../../apps/server/src/repositories/shared-places/place-events.ts), [`packages/chat-sync/src/services/backfill/retention-prune.ts`](../../packages/chat-sync/src/services/backfill/retention-prune.ts) |
| `chat_files` | `workspace_id`, `external_id`, `organization_id`, `name`, `title`, `mime_type`, `file_type`, `mode`, `size`, `url_private`, `thumb_url`, `width`, `height`, `access`, `deleted_at`, `search_terms`, `duration_ms`, `preview`, `edited_at`, `tasks_synced_at`, `canvas_html`, `canvas_edited_at`, `canvas_edited_by`, `canvas_synced_at` | — | [`apps/server/src/dev/seed/chat/heavy.ts`](../../apps/server/src/dev/seed/chat/heavy.ts), [`apps/server/src/repositories/canvas-snapshots.ts`](../../apps/server/src/repositories/canvas-snapshots.ts) |
| `chat_later` | `account_id`, `conversation_id`, `message_id`, `organization_id`, `state`, `remind_at`, `saved_at`, `updated_at`, `source` | — | [`apps/server/src/dev/seed/demo/saved-later.ts`](../../apps/server/src/dev/seed/demo/saved-later.ts), [`packages/ambient/src/repositories/assistant/owed-query.ts`](../../packages/ambient/src/repositories/assistant/owed-query.ts) |
| `chat_members` | `workspace_id`, `external_id`, `organization_id`, `org_external_id`, `kind`, `name`, `display_name`, `title`, `email`, `avatar_url`, `time_zone`, `pronouns`, `fields`, `status`, `is_deleted`, `is_guest`, `is_admin`, `synced_at`, `avatar_images`, `app_external_id` | — | [`apps/server/src/repositories/shared-places/place-queries.ts`](../../apps/server/src/repositories/shared-places/place-queries.ts), [`apps/server/src/repositories/shared-places/place-seats.ts`](../../apps/server/src/repositories/shared-places/place-seats.ts) |
| `chat_memberships` | `account_id`, `conversation_id`, `organization_id`, `last_read_message_id`, `last_read_at`, `muted`, `closed`, `left_at`, `preview` | — | [`apps/server/src/routes/access/shared-changed.ts`](../../apps/server/src/routes/access/shared-changed.ts), [`packages/access/src/grant-levels.ts`](../../packages/access/src/grant-levels.ts) |
| `chat_mentions` | `conversation_id`, `message_id`, `target`, `organization_id`, `workspace_id`, `sent_at` | — | [`packages/ambient/src/repositories/assistant/arrival-recipients.ts`](../../packages/ambient/src/repositories/assistant/arrival-recipients.ts), [`packages/ambient/src/repositories/verdict-facts.ts`](../../packages/ambient/src/repositories/verdict-facts.ts) |
| `chat_message_files` | `conversation_id`, `message_id`, `file_external_id`, `organization_id`, `workspace_id`, `position` | — | [`apps/server/src/repositories/shared-places/place-queries.ts`](../../apps/server/src/repositories/shared-places/place-queries.ts), [`packages/ai/src/repositories/ambient/chat-arrivals.ts`](../../packages/ai/src/repositories/ambient/chat-arrivals.ts) |
| `chat_messages` | `conversation_id`, `external_id`, `organization_id`, `workspace_id`, `sent_at`, `author_external_id`, `app_external_id`, `app_profile`, `kind`, `system`, `content`, `attachments`, `thread_root_id`, `is_broadcast`, `is_locked`, `reply_count`, `reply_member_ids`, `latest_reply_at`, `restricted`, `edited_at`, `deleted_at`, `synced_at`, `is_pinned`, `system_kind`, `search_terms` | — | [`apps/server/src/dev/demo-chat.ts`](../../apps/server/src/dev/demo-chat.ts), [`apps/server/src/dev/seed/demo/agents.ts`](../../apps/server/src/dev/seed/demo/agents.ts) |
| `chat_operations` | `account_id`, `operation_id`, `organization_id`, `created_at`, `record` | — | [`packages/chat-sync/src/services/backfill/retention-prune.ts`](../../packages/chat-sync/src/services/backfill/retention-prune.ts), [`packages/chat/src/repositories/accounts/chat-deletion.ts`](../../packages/chat/src/repositories/accounts/chat-deletion.ts) |
| `chat_orgs` | `workspace_id`, `external_id`, `organization_id`, `name`, `domain`, `icon_url`, `is_home`, `synced_at` | — | [`apps/server/src/repositories/shared-places/place-teams.ts`](../../apps/server/src/repositories/shared-places/place-teams.ts), [`packages/ambient/src/repositories/assistant/owed-places.ts`](../../packages/ambient/src/repositories/assistant/owed-places.ts) |
| `chat_presence` | `workspace_id`, `member_external_id`, `organization_id`, `avazal_seen_at`, `provider_state`, `provider_checked_at`, `in_call`, `dnd_until`, `watch_until`, `dnd_schedule_start`, `dnd_schedule_end`, `dnd_schedule_observed_at`, `dnd_snooze_observed_at` | — | [`packages/chat-sync/src/services/reconcile/dnd-refresh.ts`](../../packages/chat-sync/src/services/reconcile/dnd-refresh.ts), [`packages/chat/src/repositories/apply/apply-presence.ts`](../../packages/chat/src/repositories/apply/apply-presence.ts) |
| `chat_rate_budgets` | `provider`, `workspace_external_id`, `bucket`, `next_at` | — | [`packages/chat-sync/src/services/reconcile/sweep-store.ts`](../../packages/chat-sync/src/services/reconcile/sweep-store.ts), [`packages/chat/src/repositories/rate-budgets.ts`](../../packages/chat/src/repositories/rate-budgets.ts) |
| `chat_reaction_removals` | `conversation_id`, `message_id`, `emoji`, `member_external_id`, `organization_id`, `removed_at` | — | [`packages/chat-sync/src/services/backfill/retention-prune.ts`](../../packages/chat-sync/src/services/backfill/retention-prune.ts), [`packages/chat/src/repositories/apply/apply-reactions.ts`](../../packages/chat/src/repositories/apply/apply-reactions.ts) |
| `chat_reactions` | `conversation_id`, `message_id`, `emoji`, `member_external_id`, `organization_id`, `workspace_id`, `message_author_external_id`, `created_at`, `url` | — | [`packages/chat/src/repositories/activity/activity.ts`](../../packages/chat/src/repositories/activity/activity.ts), [`packages/chat/src/repositories/apply/apply-message-lifecycle.ts`](../../packages/chat/src/repositories/apply/apply-message-lifecycle.ts) |
| `chat_scheduled_metadata` | `account_id`, `scheduled_id`, `conversation_id`, `organization_id`, `send_at`, `request` | — | [`packages/chat/src/repositories/accounts/chat-deletion.ts`](../../packages/chat/src/repositories/accounts/chat-deletion.ts), [`packages/chat/src/repositories/messages/chat-scheduled-metadata.ts`](../../packages/chat/src/repositories/messages/chat-scheduled-metadata.ts) |
| `chat_sidebar_imports` | `account_id`, `organization_id`, `workspace_id`, `snapshot`, `received_at` | — | [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts), [`packages/chat/src/repositories/sidebar/chat-sidebar-store.ts`](../../packages/chat/src/repositories/sidebar/chat-sidebar-store.ts) |
| `chat_sidebar_section_items` | `account_id`, `conversation_id`, `section_id`, `organization_id` | — | [`packages/chat/src/repositories/sidebar/sidebar-sections.ts`](../../packages/chat/src/repositories/sidebar/sidebar-sections.ts), [`packages/chat/src/repositories/sidebar/sidebar-writes.ts`](../../packages/chat/src/repositories/sidebar/sidebar-writes.ts) |
| `chat_sidebar_sections` | `id`, `account_id`, `organization_id`, `workspace_id`, `external_id`, `type`, `name`, `emoji`, `position`, `collapsed`, `created_at`, `updated_at` | — | [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts), [`packages/chat/src/repositories/sidebar/chat-sidebar-store.ts`](../../packages/chat/src/repositories/sidebar/chat-sidebar-store.ts) |
| `chat_task_rows` | `workspace_id`, `file_id`, `item_id`, `organization_id`, `title`, `assignee_ids`, `creator_id`, `status`, `done`, `comment_count`, `updated_at` | — | [`apps/server/src/repositories/shared-places/place-tasks.ts`](../../apps/server/src/repositories/shared-places/place-tasks.ts), [`packages/ambient/src/repositories/list-items.ts`](../../packages/ambient/src/repositories/list-items.ts) |
| `chat_task_views` | `user_id`, `organization_id`, `source_key`, `view`, `updated_at` | — | [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts), [`packages/chat/src/repositories/surfaces/task-views.ts`](../../packages/chat/src/repositories/surfaces/task-views.ts) |
| `chat_thread_states` | `account_id`, `conversation_id`, `root_message_id`, `organization_id`, `following`, `last_read_message_id`, `source`, `last_read_at` | — | [`packages/ambient/src/repositories/assistant/arrival-recipients.ts`](../../packages/ambient/src/repositories/assistant/arrival-recipients.ts), [`packages/ambient/src/repositories/verdict-facts.ts`](../../packages/ambient/src/repositories/verdict-facts.ts) |
| `chat_tracking` | `organization_id`, `conversation_id`, `message_id`, `workspace_id`, `state`, `owner_member_id`, `source`, `run_id`, `linear_issue_id`, `pull_request_url`, `pull_request_number`, `repo`, `draft_id`, `shipped_at`, `told_at`, `opened_at`, `closed_at`, `updated_at` | `requester_member_id`, `nudge_at`, `work_item_id`, `told_message_id` | [`apps/server/src/assistant/tracking-facts.ts`](../../apps/server/src/assistant/tracking-facts.ts), [`packages/ambient/src/repositories/assistant/arrival-recipients.ts`](../../packages/ambient/src/repositories/assistant/arrival-recipients.ts) |
| `chat_usergroups` | `workspace_id`, `external_id`, `organization_id`, `handle`, `name`, `member_external_ids`, `synced_at`, `description`, `disabled` | — | [`packages/ai/src/repositories/ambient/chat-arrivals.ts`](../../packages/ai/src/repositories/ambient/chat-arrivals.ts), [`packages/ambient/src/repositories/assistant/arrival-recipients.ts`](../../packages/ambient/src/repositories/assistant/arrival-recipients.ts) |
| `chat_workspaces` | `id`, `organization_id`, `provider`, `external_id`, `name`, `domain`, `icon_url`, `plan`, `status`, `status_reason`, `retention_days`, `created_at`, `updated_at`, `own_app_id`, `history_days`, `import_mode`, `event_seq` | — | [`apps/server/src/dev/demo-chat.ts`](../../apps/server/src/dev/demo-chat.ts), [`apps/server/src/dev/seed/chat/seed-chat.ts`](../../apps/server/src/dev/seed/chat/seed-chat.ts) |
| `contact_emails` | `organization_id`, `user_id`, `address`, `contact_id`, `address_lookup` | — | [`packages/ai/src/repositories/facts/message-facts.ts`](../../packages/ai/src/repositories/facts/message-facts.ts), [`packages/contacts/src/repositories/contacts/contact-directory.ts`](../../packages/contacts/src/repositories/contacts/contact-directory.ts) |
| `contact_interactions` | `organization_id`, `user_id`, `address`, `kind`, `source_id`, `thread_id`, `at`, `latency_minutes`, `display_name`, `bulk`, `address_lookup` | — | [`packages/contacts/src/repositories/contacts/contact-detail.ts`](../../packages/contacts/src/repositories/contacts/contact-detail.ts), [`packages/contacts/src/repositories/history.ts`](../../packages/contacts/src/repositories/history.ts) |
| `contacts` | `id`, `organization_id`, `user_id`, `name`, `company`, `last_emailed_at`, `last_met_at`, `next_meeting_at`, `typical_reply_hours`, `strength`, `pinned`, `hidden`, `name_override`, `updated_at`, `title`, `photo_url` | `internal`, `thread_count`, `created_at` | [`apps/server/src/access-live.ts`](../../apps/server/src/access-live.ts), [`apps/server/src/adapters/calendar-contacts.ts`](../../apps/server/src/adapters/calendar-contacts.ts) |
| `data_keys` | `id`, `scope`, `version`, `wrapped_key`, `kms_key_id`, `seals_reserved`, `created_at`, `retired_at`, `destroyed_at` | — | [`packages/crypto/src/keys/key-material.ts`](../../packages/crypto/src/keys/key-material.ts), [`packages/db/src/keys/data-key-store-live.ts`](../../packages/db/src/keys/data-key-store-live.ts) |
| `document_access_confirmations` | `user_id`, `workspace_id`, `remote_object_id`, `confirmed_at` | — | [`apps/server/src/adapters/document-access-store.ts`](../../apps/server/src/adapters/document-access-store.ts) |
| `document_bindings` | `document_id`, `organization_id`, `provider`, `remote_workspace_id`, `remote_object_id`, `base_revision_id`, `refreshed_at`, `workspace_id`, `conversation_id`, `actor_id`, `unavailable_at` | — | [`apps/server/src/adapters/document-sources.ts`](../../apps/server/src/adapters/document-sources.ts), [`packages/chat/src/repositories/surfaces/surfaces.ts`](../../packages/chat/src/repositories/surfaces/surfaces.ts) |
| `document_drafts` | `document_id`, `organization_id`, `author_id`, `base_revision_id`, `revision_id`, `generation` | — | [`packages/documents/src/operations/operation-repository.ts`](../../packages/documents/src/operations/operation-repository.ts), [`packages/documents/src/operations/operation-settle.ts`](../../packages/documents/src/operations/operation-settle.ts) |
| `document_revisions` | `id`, `document_id`, `organization_id`, `parent_revision_id`, `actor_id`, `origin`, `bytes`, `created_at` | — | [`packages/documents/src/operations/operation-settle.ts`](../../packages/documents/src/operations/operation-settle.ts), [`packages/documents/src/repositories/list-candidates.ts`](../../packages/documents/src/repositories/list-candidates.ts) |
| `document_sync_operations` | `id`, `document_id`, `organization_id`, `actor_id`, `idempotency_key`, `state`, `base_revision_id`, `revision_id`, `draft_generation`, `next_step`, `attempts`, `fence`, `lease_until`, `retry_at`, `updated_at`, `body_write`, `plan_key`, `replaced_revision_id` | `created_at` | [`packages/documents/src/operations/operation-repository.ts`](../../packages/documents/src/operations/operation-repository.ts), [`packages/documents/src/operations/operation-schedule.ts`](../../packages/documents/src/operations/operation-schedule.ts) |
| `file_nodes` | `id`, `organization_id`, `parent_id`, `name`, `kind`, `revision_id`, `version`, `created_at`, `updated_at`, `archived_at` | — | [`packages/documents/src/operations/operation-settle.ts`](../../packages/documents/src/operations/operation-settle.ts), [`packages/documents/src/repositories/document-object-kind.ts`](../../packages/documents/src/repositories/document-object-kind.ts) |
| `github_delivery` | `id`, `event`, `installation_id`, `repository_id`, `facts`, `received_at`, `reconciled_at`, `due_at`, `fence` | — | [`apps/server/src/routes/webhooks/github.ts`](../../apps/server/src/routes/webhooks/github.ts), [`apps/server/src/worker/github-inbox.ts`](../../apps/server/src/worker/github-inbox.ts) |
| `github_install_intent` | `id`, `organization_id`, `user_id`, `session_id`, `github_account_id`, `expires_at` | — | [`apps/server/src/routes/github-install-store.ts`](../../apps/server/src/routes/github-install-store.ts) |
| `github_installation` | `id`, `organization_id`, `repository_ids` | `github_owner_id`, `bound_at` | [`apps/server/src/agents/github-repo-access.ts`](../../apps/server/src/agents/github-repo-access.ts), [`apps/server/src/dev/seed/demo/work.ts`](../../apps/server/src/dev/seed/demo/work.ts) |
| `google_sync_states` | `account_id`, `organization_id`, `cursor`, `backfill_page_token`, `backfill_completed_at`, `watch_expires_at`, `backfill_progress_at`, `resource` | `updated_at` | [`packages/ai/src/repositories/inbox-mailboxes.ts`](../../packages/ai/src/repositories/inbox-mailboxes.ts), [`packages/contacts/src/repositories/people.ts`](../../packages/contacts/src/repositories/people.ts) |
| `invitation` | `id`, `organization_id`, `email`, `role`, `status`, `expires_at`, `inviter_id`, `created_at` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `linear_connect_intent` | `id`, `organization_id`, `user_id`, `session_id`, `expires_at` | — | [`apps/server/src/routes/linear-connect-store.ts`](../../apps/server/src/routes/linear-connect-store.ts) |
| `linear_connection` | `organization_id`, `linear_organization_id`, `name`, `url_key`, `access_token`, `refresh_token`, `expires_at`, `connected_by` | `connected_at` | [`apps/server/src/public/accounts/sources.ts`](../../apps/server/src/public/accounts/sources.ts), [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |
| `linear_delivery` | `id`, `handled_at` | `linear_organization_id`, `type`, `action`, `entity_id`, `issue_id`, `received_at` | [`apps/server/src/routes/webhooks/linear-completion.ts`](../../apps/server/src/routes/webhooks/linear-completion.ts), [`apps/server/src/routes/webhooks/linear.ts`](../../apps/server/src/routes/webhooks/linear.ts) |
| `mail_accounts` | `id`, `organization_id`, `user_id`, `auth_account_id`, `provider`, `email`, `status`, `status_reason`, `created_at`, `updated_at`, `scope`, `permission_requested_at`, `event_seq`, `token_failures`, `token_failing_since` | — | [`apps/server/src/dev/demo-owner.ts`](../../apps/server/src/dev/demo-owner.ts), [`apps/server/src/dev/seed/demo/calendar.ts`](../../apps/server/src/dev/seed/demo/calendar.ts) |
| `mail_classifications` | `message_id`, `organization_id`, `tab`, `source` | `from_person`, `needs_reply`, `model` | [`packages/ai/src/repositories/classifications/classification-writes.ts`](../../packages/ai/src/repositories/classifications/classification-writes.ts), [`packages/ai/src/repositories/classifications/stored-source.ts`](../../packages/ai/src/repositories/classifications/stored-source.ts) |
| `mail_classify_sweeps` | `message_id`, `organization_id`, `swept_at` | — | [`packages/ai/src/repositories/outbox/ready-sweep.ts`](../../packages/ai/src/repositories/outbox/ready-sweep.ts) |
| `mail_compose_drafts` | `id`, `organization_id`, `user_id`, `account_id`, `to_addresses`, `cc_addresses`, `bcc_addresses`, `subject`, `body`, `updated_at`, `outbox_id`, `from_address`, `attachments` | `created_at` | [`packages/ai/src/repositories/compose/compose-outbox.ts`](../../packages/ai/src/repositories/compose/compose-outbox.ts), [`packages/ai/src/repositories/compose/compose-rows.ts`](../../packages/ai/src/repositories/compose/compose-rows.ts) |
| `mail_drafts` | `id`, `organization_id`, `account_id`, `thread_id`, `message_id`, `status`, `status_tag`, `edited_body`, `generated_at`, `regeneration_failed_at`, `outbox_id`, `send_edited`, `attachments`, `proposed_slots`, `acceptance`, `recipients` | `model`, `created_at`, `updated_at` | [`packages/ai/src/repositories/drafts/draft-outbox.ts`](../../packages/ai/src/repositories/drafts/draft-outbox.ts), [`packages/ai/src/repositories/drafts/draft-proposals.ts`](../../packages/ai/src/repositories/drafts/draft-proposals.ts) |
| `mail_events` | `account_id`, `seq`, `organization_id`, `type`, `payload`, `created_at` | — | [`packages/mail/src/repositories/sync/event-feed.ts`](../../packages/mail/src/repositories/sync/event-feed.ts), [`packages/mail/src/repositories/sync/events.ts`](../../packages/mail/src/repositories/sync/events.ts) |
| `mail_message_bodies` | `message_id`, `organization_id`, `sealed_text`, `sealed_html`, `format`, `attachments` | — | [`apps/server/src/dev/seed/test-org.ts`](../../apps/server/src/dev/seed/test-org.ts), [`packages/ai/src/repositories/compose/forward-source.ts`](../../packages/ai/src/repositories/compose/forward-source.ts) |
| `mail_messages` | `id`, `organization_id`, `account_id`, `thread_id`, `provider_message_id`, `from_address`, `to_address`, `subject`, `snippet`, `internal_date`, `synced_at`, `needs_body`, `cc_address`, `headers`, `provider_labels`, `rfc822_lookup`, `search_terms`, `auto_submitted` | `from_lookup` | [`apps/server/src/dev/demo-mail.ts`](../../apps/server/src/dev/demo-mail.ts), [`apps/server/src/dev/seed/test-org.ts`](../../apps/server/src/dev/seed/test-org.ts) |
| `mail_outbox` | `id`, `organization_id`, `user_id`, `account_id`, `source`, `source_id`, `message`, `message_id`, `status`, `send_at`, `attempts`, `claimed_at`, `last_error`, `provider_message_id`, `settled_at`, `created_at`, `updated_at` | `provider_thread_id` | [`packages/ai/src/repositories/outbox/live-send.ts`](../../packages/ai/src/repositories/outbox/live-send.ts), [`packages/ai/src/repositories/outbox/outbox-link.ts`](../../packages/ai/src/repositories/outbox/outbox-link.ts) |
| `mail_pending_changes` | `message_id`, `field`, `action`, `organization_id`, `account_id`, `requested_at`, `pushed_at` | — | [`packages/mail/src/repositories/messages/thread-actions.ts`](../../packages/mail/src/repositories/messages/thread-actions.ts), [`packages/mail/src/repositories/sync/pending-changes.ts`](../../packages/mail/src/repositories/sync/pending-changes.ts) |
| `mail_threads` | `id`, `organization_id`, `account_id`, `provider_thread_id`, `subject`, `snippet`, `last_message_at`, `archived_at`, `in_inbox`, `has_unread`, `message_count`, `latest_message_id`, `latest_inbound_message_id` | — | [`packages/ai/src/repositories/drafts/draft-context.ts`](../../packages/ai/src/repositories/drafts/draft-context.ts), [`packages/contacts/src/repositories/contacts/contact-detail.ts`](../../packages/contacts/src/repositories/contacts/contact-detail.ts) |
| `member` | `id`, `organization_id`, `user_id`, `role`, `created_at` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `member_departures` | `organization_id`, `user_id`, `departed_at` | — | [`packages/auth/src/membership/member-lifecycle.ts`](../../packages/auth/src/membership/member-lifecycle.ts), [`packages/auth/src/membership/member-queries.ts`](../../packages/auth/src/membership/member-queries.ts) |
| `member_settings` | `organization_id`, `user_id`, `ai_drafts_enabled`, `ai_instructions`, `chat_preferences`, `created_at`, `updated_at` | — | [`apps/server/src/dev/seed/test-org.ts`](../../apps/server/src/dev/seed/test-org.ts), [`packages/ai/src/repositories/sealing/sealed-tables.ts`](../../packages/ai/src/repositories/sealing/sealed-tables.ts) |
| `oauth_access_token` | `id`, `token`, `client_id`, `session_id`, `user_id`, `reference_id`, `refresh_id`, `expires_at`, `created_at`, `scopes` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `oauth_client` | `id`, `client_id`, `client_secret`, `disabled`, `skip_consent`, `enable_end_session`, `subject_type`, `scopes`, `user_id`, `created_at`, `updated_at`, `name`, `uri`, `icon`, `contacts`, `tos`, `policy`, `software_id`, `software_version`, `software_statement`, `redirect_uris`, `post_logout_redirect_uris`, `token_endpoint_auth_method`, `grant_types`, `response_types`, `public`, `type`, `require_pkce`, `reference_id`, `metadata` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `oauth_consent` | `id`, `client_id`, `user_id`, `reference_id`, `scopes`, `created_at`, `updated_at` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `oauth_refresh_token` | `id`, `token`, `client_id`, `session_id`, `user_id`, `reference_id`, `expires_at`, `created_at`, `revoked`, `auth_time`, `scopes` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `organization` | `id`, `name`, `slug`, `logo`, `metadata`, `created_at`, `auto_join_domain`, `automatic_work_completion` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `people_profiles` (drop after approval) | — | `account_id`, `resource_name`, `organization_id`, `user_id`, `emails`, `name`, `photo_url`, `company`, `title`, `updated_at`, `search_terms` | [`packages/contacts/src/repositories/people.ts`](../../packages/contacts/src/repositories/people.ts), [`packages/contacts/src/repositories/sealing/sealed-tables.ts`](../../packages/contacts/src/repositories/sealing/sealed-tables.ts); legacy alias cleanup, not a current producer |
| `scheduling_preferences` | `user_id`, `time_zone`, `working_hours`, `focus_blocks`, `meeting_minutes`, `buffer_minutes`, `minimum_notice_minutes` | `created_at`, `updated_at` | [`apps/server/src/dev/seed/demo/calendar.ts`](../../apps/server/src/dev/seed/demo/calendar.ts), [`packages/ai/src/repositories/drafts/draft-context.ts`](../../packages/ai/src/repositories/drafts/draft-context.ts) |
| `session` | `id`, `expires_at`, `token`, `created_at`, `updated_at`, `ip_address`, `user_agent`, `active_organization_id`, `user_id` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `todo_activity` | `id`, `organization_id`, `work_item_id`, `field_id`, `actor_user_id`, `change`, `at` | — | [`apps/server/src/routes/chat/list-fields.ts`](../../apps/server/src/routes/chat/list-fields.ts), [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts) |
| `todo_field` | `id`, `organization_id`, `source_provider`, `source_workspace_id`, `source_list_id`, `definition`, `agent`, `default_visible`, `after_field_id`, `slack_column_id`, `sync`, `created_by_user_id`, `created_at` | `updated_at` | [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts), [`packages/chat/src/repositories/tasks/todo-fields.ts`](../../packages/chat/src/repositories/tasks/todo-fields.ts) |
| `todo_field_value` | `field_id`, `work_item_id`, `organization_id`, `value` | `updated_by_user_id`, `updated_at` | [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts), [`packages/chat/src/repositories/tasks/todo-field-values.ts`](../../packages/chat/src/repositories/tasks/todo-field-values.ts) |
| `todo_view_field` | `field_id`, `view_id`, `organization_id`, `visible` | — | [`packages/chat/src/repositories/tasks/todo-fields.ts`](../../packages/chat/src/repositories/tasks/todo-fields.ts) |
| `trigger_matches` | `trigger_id`, `message_source`, `conversation_id`, `message_id`, `organization_id`, `thread_id`, `created_at`, `queued_at`, `sensitivity`, `type_p`, `about_p` | — | Protected; scheduler and [`apps/server/src/worker/worker-live.ts`](../../apps/server/src/worker/worker-live.ts) |
| `trigger_skips` | `id`, `organization_id`, `trigger_id`, `reason`, `fired`, `at`, `would_fire_at` | — | Protected; scheduler and [`apps/server/src/worker/worker-live.ts`](../../apps/server/src/worker/worker-live.ts) |
| `triggers` | `id`, `organization_id`, `owner_user_id`, `scope`, `name`, `when`, `prompt`, `connection_id`, `target_id`, `enabled`, `enabled_at`, `paused_reason`, `paused_until`, `notified_at`, `created_at`, `updated_at`, `kind`, `schedule`, `next_run_at`, `lease_until`, `agent_kind`, `routes`, `sensitivity`, `refs`, `model`, `sources`, `events`, `github`, `fits_prompt` | — | Protected; scheduler and [`apps/server/src/worker/worker-live.ts`](../../apps/server/src/worker/worker-live.ts) |
| `user` | `id`, `name`, `email`, `email_verified`, `image`, `created_at`, `updated_at`, `time_zone` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `verification` | `id`, `identifier`, `value`, `expires_at`, `created_at`, `updated_at` | — | Protected; dynamic [`packages/auth/src/auth.ts`](../../packages/auth/src/auth.ts) adapter/plugins |
| `viewable_shares` | `token`, `organization_id`, `viewable_id`, `enabled_by`, `enabled_at` | — | [`apps/server/src/viewables/viewable-sharing.ts`](../../apps/server/src/viewables/viewable-sharing.ts) |
| `work_completion` | `id`, `organization_id`, `work_item_id`, `actor_id`, `conversation_id`, `field_id`, `version`, `cause_key`, `origin`, `desired`, `rule_revision`, `link_revision`, `pull_number`, `state`, `changed`, `fence`, `lease_until`, `due_at` | — | [`apps/server/src/dev/seed/demo/work.ts`](../../apps/server/src/dev/seed/demo/work.ts), [`apps/server/src/routes/work-completion-store.ts`](../../apps/server/src/routes/work-completion-store.ts) |
| `work_development` | `work_item_id`, `organization_id`, `installation_id`, `repository_id`, `conversation_id`, `revision`, `observed_at`, `projection`, `linked_at`, `poll_attempted_at` | `linked_by_user_id` | [`apps/server/src/dev/seed/demo/work.ts`](../../apps/server/src/dev/seed/demo/work.ts), [`apps/server/src/public/tasks/slack-work.ts`](../../apps/server/src/public/tasks/slack-work.ts) |
| `work_development_suggestion` (drop after approval) | — | `id`, `organization_id`, `work_item_id`, `generation`, `pull_id`, `repository_id`, `suggested_by_user_id`, `artifact`, `rejected` | [`apps/server/src/routes/work-development-store.ts`](../../apps/server/src/routes/work-development-store.ts), [`apps/server/src/routes/work-development-suggestion-store.ts`](../../apps/server/src/routes/work-development-suggestion-store.ts); conditional on approved suggestion retirement |
| `work_document` | `organization_id`, `work_item_id`, `document_id`, `conversation_id` | — | [`apps/server/src/routes/work-documents-store.ts`](../../apps/server/src/routes/work-documents-store.ts) |
| `work_item` | `id`, `key_number`, `organization_id`, `source_provider`, `source_workspace_id`, `source_list_id`, `source_row_id`, `merge_enabled`, `merge_revision`, `merge_actor_id`, `merge_enabled_at`, `merge_baseline`, `completion_version`, `archived_at` | — | [`apps/server/src/dev/seed/demo/work.ts`](../../apps/server/src/dev/seed/demo/work.ts), [`apps/server/src/routes/work-completion-store.ts`](../../apps/server/src/routes/work-completion-store.ts) |
| `work_item_agent_claim` | `id`, `work_item_id`, `organization_id`, `agent`, `target`, `run_id`, `linked_from`, `via_user_id`, `links`, `heartbeat_at`, `created_at`, `ended_at`, `captain`, `launch_run_id`, `handoff_mode`, `conversation_id`, `informed_at`, `delivery_run_id`, `instructions` | — | [`packages/chat/src/repositories/sealing/sealed-tables.ts`](../../packages/chat/src/repositories/sealing/sealed-tables.ts), [`packages/chat/src/repositories/tasks/agent-claims.ts`](../../packages/chat/src/repositories/tasks/agent-claims.ts) |

## Workspace HTTP contract inventory

Methods and paths are from the [baseline Workspace API](../../packages/schema/src/api/avazal-api.ts); see [server composition](../../apps/server/src/routes/api.ts) for handler/layer registration. Linked source leads include shared prefixes and may cover more than one method. An inconclusive match is a conservative keep, not proof of a caller. Proposed cuts remain registered.

### `access`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/access/grants` | Keep | [`apps/server/src/public/handlers/shares.ts`](../../apps/server/src/public/handlers/shares.ts) |
| `GET /v1/access/grants` | Keep | [`apps/web/src/components/dev/share/share-fixture-backend.ts`](../../apps/web/src/components/dev/share/share-fixture-backend.ts) |
| `DELETE /v1/access/grants/:id` | Keep | [`apps/web/src/components/dev/share/share-fixture-backend.ts`](../../apps/web/src/components/dev/share/share-fixture-backend.ts) |

### `accessRequests`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/access/requests` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/access/requests/mine` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentApps`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/apps` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `DELETE /v1/agents/apps/:appId` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentArtifacts`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/artifacts/:artifactId/items/:index` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentConnections`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/connections` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/connections` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/connections/oauth` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/connections/oauth/callback` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/connections/:connectionId/captains` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/choices` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `DELETE /v1/agents/connections/:connectionId` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentDecisions`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/asks` | Keep — proposed cut | See product decision above |
| `POST /v1/agents/asks/:askId` | Keep — proposed cut | See product decision above |
| `POST /v1/agents/runs/:runId/undo` | Keep — proposed cut | See product decision above |
| `POST /v1/agents/runs/:runId/steps/:stepId/undo` | Keep — proposed cut | See product decision above |

### `agentDevices`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/devices` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PUT /v1/agents/devices/:deviceId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/devices/:deviceId/commands` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/devices/:deviceId/commands/:commandId/done` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/devices/:deviceId/runs/:runId/events` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentIdentities`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/identities` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/identities` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PATCH /v1/agents/identities/:identityId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `DELETE /v1/agents/identities/:identityId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/bot` | Keep | [`apps/web/src/settings/api/agent-identities-api.ts`](../../apps/web/src/settings/api/agent-identities-api.ts) |
| `POST /v1/agents/identities/:identityId/keys` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentKeys`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/keys` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/keys` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `DELETE /v1/agents/keys/:keyId` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentPictures`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/pictures/:picture` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `agentRuns`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/agents/runs` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/runs/:runId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/runs` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/runs/:runId/messages` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/runs/:runId/answers` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/agents/runs/:runId/cancel` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/agents/runs/:runId/events` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `ambient`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/ambient/labels` | Keep | [Live shadow-label diagnostic](../../apps/web/src/components/dev/ambient/shadow-labels-query.ts) |
| `POST /v1/ambient/state` | Keep — proposed cut | See product decision above |
| `POST /v1/ambient/links/:linkId/unlink` | Keep — proposed cut | See product decision above |
| `POST /v1/ambient/receipts/:receiptId/undo` | Keep | [`apps/server/src/public/links/relations.ts`](../../apps/server/src/public/links/relations.ts) |

### `assistant`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/assistant/owed` | Keep | [`apps/server/src/public/automations/owed.ts`](../../apps/server/src/public/automations/owed.ts) |
| `PATCH /v1/assistant/owed/:conversationId/:messageId` | Keep | [`apps/server/src/public/automations/update-ask.ts`](../../apps/server/src/public/automations/update-ask.ts) |
| `POST /v1/assistant/owed/:conversationId/:messageId/claim` | Keep | [`apps/web/src/components/chat/owed/owed-api.ts`](../../apps/web/src/components/chat/owed/owed-api.ts) |
| `GET /v1/assistant/tracking` | Keep | [`apps/web/src/components/chat/message/ambient/tracking-queries.ts`](../../apps/web/src/components/chat/message/ambient/tracking-queries.ts) |

### `attachments`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/mail/attachments` | Keep | [`apps/web/src/mail/api/attachments-api.ts`](../../apps/web/src/mail/api/attachments-api.ts) |
| `PUT /v1/mail/attachments/:attachmentId/content` | Keep | [`apps/web/src/mail/api/attachments-api.ts`](../../apps/web/src/mail/api/attachments-api.ts) |
| `DELETE /v1/mail/attachments/:attachmentId` | Keep | [`apps/server/src/public/files/mail.ts`](../../apps/server/src/public/files/mail.ts) |
| `GET /v1/mail/messages/:messageId/attachments/:index` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `billing`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/billing` | Remove now | See removal evidence above |
| `GET /v1/access` | Keep | [`apps/web/src/lib/auth/get-session.ts`](../../apps/web/src/lib/auth/get-session.ts) |

### `calendar`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/calendar/events` | Keep | [`apps/server/src/public/events/sources.ts`](../../apps/server/src/public/events/sources.ts) |
| `GET /v1/calendar/events/:eventId` | Keep | [`apps/server/src/public/handlers/events.ts`](../../apps/server/src/public/handlers/events.ts) |
| `PUT /v1/calendar/events/:eventId/response` | Keep | [`apps/server/src/public/handlers/events.ts`](../../apps/server/src/public/handlers/events.ts) |
| `GET /v1/calendar/calendars` | Keep | [`apps/server/src/public/accounts/sources.ts`](../../apps/server/src/public/accounts/sources.ts) |
| `PUT /v1/calendar/calendars/selection` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |

### `changeRequests`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/change-requests/access` | Keep | [`apps/web/src/change-requests/change-requests-api.ts`](../../apps/web/src/change-requests/change-requests-api.ts) |
| `POST /v1/change-requests` | Keep | [`apps/web/src/change-requests/change-requests-api.ts`](../../apps/web/src/change-requests/change-requests-api.ts) |

### `chatChannels`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/workspaces/:workspaceId/conversations` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `POST /v1/chat/workspaces/:workspaceId/conversations` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `PATCH /v1/chat/conversations/:conversationId` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `POST /v1/chat/conversations/:conversationId/:action` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `GET /v1/chat/conversations/:conversationId/members` | Keep | [`apps/server/src/public/people/slack.ts`](../../apps/server/src/public/people/slack.ts) |
| `POST /v1/chat/conversations/:conversationId/members` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `DELETE /v1/chat/conversations/:conversationId/members/:memberId` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `POST /v1/chat/workspaces/:workspaceId/dms` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |

### `chatEvents`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/events` | Keep | [`apps/web/src/chat/realtime/use-chat-events.ts`](../../apps/web/src/chat/realtime/use-chat-events.ts) |
| `GET /v1/chat/events/list` | Keep | [`apps/web/src/chat/api/chat-api.ts`](../../apps/web/src/chat/api/chat-api.ts) |

### `chatListFields`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/fields` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PATCH /v1/chat/conversations/:conversationId/lists/:fileId/fields/:fieldId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `DELETE /v1/chat/conversations/:conversationId/lists/:fileId/fields/:fieldId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/fields/:fieldId/slack` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PUT /v1/chat/conversations/:conversationId/lists/:fileId/fields/:fieldId/views` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PUT /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/agent` | Keep | [`apps/server/src/public/tasks/slack.ts`](../../apps/server/src/public/tasks/slack.ts) |
| `GET /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/activity` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/agent/heartbeat` | Keep | [`apps/server/src/public/tasks/slack.ts`](../../apps/server/src/public/tasks/slack.ts) |

### `chatPeople`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/workspaces/:workspaceId/connect-invites` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/connect-invites` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/workspaces/:workspaceId/operations/:operationId` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/me/photo` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/workspaces/:workspaceId/members/:memberId` | Keep | [`apps/server/src/public/people/slack.ts`](../../apps/server/src/public/people/slack.ts) |
| `GET /v1/chat/workspaces/:workspaceId/members` | Keep | [`apps/server/src/public/people/slack.ts`](../../apps/server/src/public/people/slack.ts) |
| `GET /v1/chat/workspaces/:workspaceId/affinity` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/members/resolve` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/workspaces/:workspaceId/usergroups` | Keep | [`apps/server/src/public/people/slack.ts`](../../apps/server/src/public/people/slack.ts) |
| `POST /v1/chat/workspaces/:workspaceId/usergroups` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/me/status` | Keep | [`apps/server/src/public/handlers/me.ts`](../../apps/server/src/public/handlers/me.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/me/dnd` | Keep | [`apps/server/src/public/handlers/me.ts`](../../apps/server/src/public/handlers/me.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/me/presence` | Keep | [`apps/server/src/public/handlers/me.ts`](../../apps/server/src/public/handlers/me.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/me/profile` | Keep | [`apps/server/src/public/handlers/me.ts`](../../apps/server/src/public/handlers/me.ts) |

### `chatRead`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/conversations/:conversationId/featured-workflows` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/chat/sidebar` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `GET /v1/chat/conversations/:conversationId` | Keep | [`apps/server/src/public/files/chat.ts`](../../apps/server/src/public/files/chat.ts) |
| `GET /v1/chat/conversations/:conversationId/messages` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `POST /v1/chat/workspaces/:workspaceId/pages` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/threads` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/conversations/:conversationId/messages/:messageId/replies` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `GET /v1/chat/activity` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `GET /v1/chat/threads` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `GET /v1/chat/workspaces/:workspaceId/emoji` | Keep | [`apps/server/src/public/handlers/emoji.ts`](../../apps/server/src/public/handlers/emoji.ts) |
| `GET /v1/chat/workspaces/:workspaceId/files/:fileId` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/conversations/:conversationId/link` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/chat/workspaces/:workspaceId/link` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |

### `chatSaved`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/drafts` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `PUT /v1/chat/drafts` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `DELETE /v1/chat/drafts` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `GET /v1/chat/later` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `PUT /v1/chat/later` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `DELETE /v1/chat/later` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `GET /v1/chat/activity/done` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `PUT /v1/chat/activity/done` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `DELETE /v1/chat/activity/done` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `GET /v1/chat/preferences` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |
| `PUT /v1/chat/preferences` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |

### `chatSearch`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/search` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `GET /v1/chat/search/message` | Keep | [`apps/web/src/components/tasks/messages/message-search-ref-query.ts`](../../apps/web/src/components/tasks/messages/message-search-ref-query.ts) |

### `chatSlackColumnChecks`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/chat/workspaces/:workspaceId/dev/slack-column-checks` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |

### `chatSurfaces`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/workspaces/:workspaceId/files` | Keep | [`apps/server/src/public/files/chat.ts`](../../apps/server/src/public/files/chat.ts) |
| `GET /v1/chat/workspaces/:workspaceId/canvases` | Keep | [`apps/server/src/public/comments/provider.ts`](../../apps/server/src/public/comments/provider.ts) |
| `GET /v1/chat/workspaces/:workspaceId/huddles` | Keep | [`apps/server/src/public/events/sources.ts`](../../apps/server/src/public/events/sources.ts) |
| `GET /v1/chat/workspaces/:workspaceId/sent` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `GET /v1/chat/workspaces/:workspaceId/todos` | Keep | [`apps/server/src/public/tasks/slack.ts`](../../apps/server/src/public/tasks/slack.ts) |
| `GET /v1/chat/conversations/:conversationId/files` | Keep | [`apps/server/src/public/files/chat.ts`](../../apps/server/src/public/files/chat.ts) |
| `GET /v1/chat/conversations/:conversationId/pins` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `GET /v1/chat/conversations/:conversationId/bookmarks` | Keep | [`apps/server/src/public/links/bookmarks.ts`](../../apps/server/src/public/links/bookmarks.ts) |
| `POST /v1/chat/conversations/:conversationId/bookmarks` | Keep | [`apps/server/src/public/links/bookmarks.ts`](../../apps/server/src/public/links/bookmarks.ts) |
| `PATCH /v1/chat/conversations/:conversationId/bookmarks/:bookmarkId` | Keep | [`apps/server/src/public/links/bookmarks.ts`](../../apps/server/src/public/links/bookmarks.ts) |
| `DELETE /v1/chat/conversations/:conversationId/bookmarks/:bookmarkId` | Keep | [`apps/server/src/public/links/bookmarks.ts`](../../apps/server/src/public/links/bookmarks.ts) |
| `POST /v1/chat/conversations/:conversationId/surfaces` | Keep | [`apps/server/src/public/documents/sources.ts`](../../apps/server/src/public/documents/sources.ts) |
| `GET /v1/chat/conversations/:conversationId/canvases/:fileId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/chat/conversations/:conversationId/canvases/:fileId/comments` | Keep | [`apps/server/src/public/comments/provider.ts`](../../apps/server/src/public/comments/provider.ts) |
| `POST /v1/chat/conversations/:conversationId/canvases/:fileId/comments` | Keep | [`apps/server/src/public/comments/provider.ts`](../../apps/server/src/public/comments/provider.ts) |
| `GET /v1/chat/conversations/:conversationId/tab-titles` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/chat/conversations/:conversationId/lists/:fileId` | Keep | [`apps/server/src/public/tasks/slack.ts`](../../apps/server/src/public/tasks/slack.ts) |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/items` | Keep | [`apps/server/src/public/tasks/slack.ts`](../../apps/server/src/public/tasks/slack.ts) |
| `PATCH /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `DELETE /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId` | Keep | [`apps/server/src/public/tasks/slack.ts`](../../apps/server/src/public/tasks/slack.ts) |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/files` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments` | Keep | [`apps/server/src/public/comments/provider.ts`](../../apps/server/src/public/comments/provider.ts) |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments/thread` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/chat/conversations/:conversationId/lists/:fileId/items/:itemId/comments` | Keep | [`apps/server/src/public/comments/provider.ts`](../../apps/server/src/public/comments/provider.ts) |
| `GET /v1/chat/conversations/:conversationId/lists/:fileId/view` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PUT /v1/chat/conversations/:conversationId/lists/:fileId/view` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `chatWebhooks`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /webhooks/slack/events` | Keep | Provider callback registration and delivery processing |
| `POST /webhooks/slack/interactivity` | Keep | Provider callback registration and delivery processing |

### `chatWorkspaces`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/chat/workspaces` | Keep | [`apps/server/src/public/accounts/sources.ts`](../../apps/server/src/public/accounts/sources.ts) |
| `GET /v1/chat/providers` | Keep | [`apps/web/src/chat/api/chat-api.ts`](../../apps/web/src/chat/api/chat-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/reimport` | Keep — proposed cut | See product decision above |
| `PUT /v1/chat/workspaces/:workspaceId/history` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/workspaces/:workspaceId/import` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/import` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/import/:conversationId` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `DELETE /v1/chat/accounts/:accountId` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `chatWrite`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `PUT /v1/chat/conversations/:conversationId/featured-workflows` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/chat/conversations/:conversationId/messages` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `POST /v1/chat/conversations/:conversationId/messages/sent` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PATCH /v1/chat/conversations/:conversationId/messages/:messageId` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `DELETE /v1/chat/conversations/:conversationId/messages/:messageId` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `PUT /v1/chat/conversations/:conversationId/messages/:messageId/reactions/:emoji` | Keep | [`apps/server/src/public/handlers/reactions.ts`](../../apps/server/src/public/handlers/reactions.ts) |
| `DELETE /v1/chat/conversations/:conversationId/messages/:messageId/reactions/:emoji` | Keep | [`apps/server/src/public/handlers/reactions.ts`](../../apps/server/src/public/handlers/reactions.ts) |
| `PUT /v1/chat/conversations/:conversationId/messages/:messageId/pin` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `DELETE /v1/chat/conversations/:conversationId/messages/:messageId/pin` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `GET /v1/chat/conversations/:conversationId/messages/:messageId/link` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/chat/conversations/:conversationId/messages/:messageId/forward` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `POST /v1/chat/conversations/:conversationId/messages/:messageId/actions` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/chat/conversations/:conversationId/scheduled` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `GET /v1/chat/workspaces/:workspaceId/scheduled` | Keep | [`apps/server/src/public/messages/slack-list.ts`](../../apps/server/src/public/messages/slack-list.ts) |
| `DELETE /v1/chat/conversations/:conversationId/scheduled/:scheduledId` | Keep | [`apps/server/src/public/messages/slack-messages.ts`](../../apps/server/src/public/messages/slack-messages.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/followed-threads` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/slack-saved` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/slack-drafts` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/sidebar-import` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PATCH /v1/chat/workspaces/:workspaceId/sidebar-sections` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/sidebar-import/reset` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `PUT /v1/chat/workspaces/:workspaceId/messages/import` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `GET /v1/chat/workspaces/:workspaceId/messages/import` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/files` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/chat/workspaces/:workspaceId/files/target` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |

### `compose`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/mail/compose` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `POST /v1/mail/compose` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `POST /v1/mail/messages/:messageId/forward` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `GET /v1/mail/compose/:composeId` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `PUT /v1/mail/compose/:composeId` | Keep | [`apps/server/src/public/messages/mail-update.ts`](../../apps/server/src/public/messages/mail-update.ts) |
| `DELETE /v1/mail/compose/:composeId` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `GET /v1/mail/send-as` | Keep | [`apps/server/src/public/accounts/sources.ts`](../../apps/server/src/public/accounts/sources.ts) |
| `POST /v1/mail/compose/:composeId/send` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |

### `contacts`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/contacts/search` | Keep | [`apps/server/src/public/people/contacts.ts`](../../apps/server/src/public/people/contacts.ts) |
| `GET /v1/contacts` | Keep | [`apps/server/src/public/people/contacts.ts`](../../apps/server/src/public/people/contacts.ts) |
| `GET /v1/contacts/:contactId` | Keep | [`apps/server/src/public/people/contacts.ts`](../../apps/server/src/public/people/contacts.ts) |
| `PATCH /v1/contacts/:contactId` | Keep | [`apps/server/src/public/people/contacts.ts`](../../apps/server/src/public/people/contacts.ts) |

### `documents`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/documents` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `GET /v1/documents/:id` | Keep | [`apps/server/src/public/comments/provider.ts`](../../apps/server/src/public/comments/provider.ts) |
| `POST /v1/documents` | Keep | [`apps/server/src/dev/seed/demo/files.ts`](../../apps/server/src/dev/seed/demo/files.ts) |
| `PUT /v1/documents/:id/content` | Keep | [`apps/server/src/dev/seed/demo/files.ts`](../../apps/server/src/dev/seed/demo/files.ts) |
| `PUT /v1/documents/:id/draft` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `PATCH /v1/documents/:id` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `DELETE /v1/documents/:id` | Keep | [`apps/server/src/public/handlers/documents.ts`](../../apps/server/src/public/handlers/documents.ts) |
| `GET /v1/documents/:id/history` | Keep | [`apps/server/src/public/handlers/documents.ts`](../../apps/server/src/public/handlers/documents.ts) |
| `POST /v1/documents/slack/connect` | Keep | [`apps/server/src/public/documents/ref.ts`](../../apps/server/src/public/documents/ref.ts) |
| `POST /v1/documents/:id/refresh` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `POST /v1/documents/:id/publish` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `GET /v1/documents/:id/operations/:operationId` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `POST /v1/documents/:id/draft/resolve` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `GET /v1/documents/:id/revisions/:revisionId` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |
| `POST /v1/documents/:id/restore` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |

### `drafts`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/mail/threads/:threadId/draft` | Keep | [`apps/server/src/dev/demo-mail.ts`](../../apps/server/src/dev/demo-mail.ts) |
| `PUT /v1/mail/drafts/:draftId` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `POST /v1/mail/drafts/:draftId/discard` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `POST /v1/mail/drafts/:draftId/keep` | Keep | [`apps/server/src/public/messages/mail-update.ts`](../../apps/server/src/public/messages/mail-update.ts) |
| `POST /v1/mail/threads/:threadId/reply` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `GET /v1/mail/settings/ai` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |
| `PUT /v1/mail/settings/ai` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |

### `githubWebhooks`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /webhooks/github/events` | Keep | Provider callback registration and delivery processing |

### `githubWork`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/work/connections/github` | Keep | [`apps/server/src/public/accounts/sources.ts`](../../apps/server/src/public/accounts/sources.ts) |
| `GET /v1/work/connections/github/candidates` | Keep | [`apps/server/src/public/handlers/search.ts`](../../apps/server/src/public/handlers/search.ts) |
| `GET /v1/work/connections/github/repositories` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/work/connections/github` | Keep | [`apps/web/src/tasks/api/github-connection.ts`](../../apps/web/src/tasks/api/github-connection.ts) |
| `GET /v1/work/connections/github/install` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/work/connections/github/setup` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/work/connections/github/confirm` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `images`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/mail/image/:signature` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `inbox`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/mail/threads` | Keep | [`apps/server/src/public/messages/mail-conversations.ts`](../../apps/server/src/public/messages/mail-conversations.ts) |
| `GET /v1/mail/thread-details` | Keep | [`apps/web/src/mail/api/mail-api.ts`](../../apps/web/src/mail/api/mail-api.ts) |
| `GET /v1/mail/threads/:threadId` | Keep | [`apps/server/src/public/messages/mail-conversations.ts`](../../apps/server/src/public/messages/mail-conversations.ts) |
| `POST /v1/mail/threads/:threadId/actions` | Keep | [`apps/server/src/public/messages/mail-conversations.ts`](../../apps/server/src/public/messages/mail-conversations.ts) |

### `linear`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/linear/teams` | Keep | [`apps/server/src/ambient/issue-teams.ts`](../../apps/server/src/ambient/issue-teams.ts) |
| `GET /v1/linear/views` | Keep | [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |
| `GET /v1/linear/issues` | Remove now | See removal evidence above |
| `POST /v1/linear/issues` | Remove now | See removal evidence above |
| `GET /v1/linear/issues/:key` | Keep | [`apps/ledger-web/src/api/mock/seed/bulk-events.ts`](../../apps/ledger-web/src/api/mock/seed/bulk-events.ts) |
| `PATCH /v1/linear/issues/:key` | Remove now | See removal evidence above |
| `GET /v1/linear/issues/:key/comments` | Remove now | See removal evidence above |
| `POST /v1/linear/issues/:key/comments` | Remove now | See removal evidence above |

### `linearConnection`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/linear/connection` | Keep | Provider provisioning and callback; required for public tasks |
| `POST /v1/linear/connection` | Keep | Provider provisioning and callback; required for public tasks |
| `GET /v1/linear/connection/callback` | Keep | Provider provisioning and callback; required for public tasks |
| `DELETE /v1/linear/connection` | Keep | Provider provisioning and callback; required for public tasks |

### `linearTasks`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/linear/sources` | Remove now | See removal evidence above |
| `GET /v1/linear/tasks` | Keep | [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |
| `POST /v1/linear/tasks` | Keep | [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |
| `PATCH /v1/linear/tasks/:key` | Keep | [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |
| `GET /v1/linear/tasks/:key/comments` | Keep | [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |
| `POST /v1/linear/tasks/:key/comments` | Keep | [`apps/server/src/public/tasks/linear.ts`](../../apps/server/src/public/tasks/linear.ts) |

### `linearWebhooks`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /webhooks/linear/events` | Keep | Provider callback registration and delivery processing |

### `links`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/links/titles` | Keep | [`apps/web/src/chat/media/links/link-title-queries.ts`](../../apps/web/src/chat/media/links/link-title-queries.ts) |
| `GET /v1/links/icon` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/links/image` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `mailEvents`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/mail/events` | Keep | [`apps/web/src/mail/data/use-mail-events.ts`](../../apps/web/src/mail/data/use-mail-events.ts) |
| `GET /v1/mail/events/heads` | Keep | [`apps/web/src/mail/data/mail-feed.ts`](../../apps/web/src/mail/data/mail-feed.ts) |
| `GET /v1/mail/events/list` | Keep | [`apps/web/src/mail/data/mail-feed.ts`](../../apps/web/src/mail/data/mail-feed.ts) |

### `mailSettings`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/mail/mailboxes` | Keep | [`apps/server/src/public/accounts/sources.ts`](../../apps/server/src/public/accounts/sources.ts) |
| `POST /v1/mail/mailboxes/:mailboxId/reimport` | Keep | [`apps/web/src/settings/api/settings-api.ts`](../../apps/web/src/settings/api/settings-api.ts) |
| `POST /v1/mail/permissions` | Keep | [`apps/web/src/settings/api/settings-api.ts`](../../apps/web/src/settings/api/settings-api.ts) |

### `notices`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/notices/events` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/notices/claim` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/notices/claim/release` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/notices/claim/ack` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `openGraph`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/og/:id` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `organization`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/org/settings` | Keep | [`apps/web/src/settings/api/settings-api.ts`](../../apps/web/src/settings/api/settings-api.ts) |
| `PUT /v1/org/settings/auto-join` | Keep | [`apps/web/src/settings/api/settings-api.ts`](../../apps/web/src/settings/api/settings-api.ts) |
| `POST /v1/org/brand/refresh` | Keep | [`apps/web/src/settings/api/settings-api.ts`](../../apps/web/src/settings/api/settings-api.ts) |

### `outbox`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/mail/outbox/:outboxId/cancel` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `POST /v1/mail/outbox/:outboxId/reschedule` | Keep | [`apps/server/src/public/messages/mail-update.ts`](../../apps/server/src/public/messages/mail-update.ts) |
| `POST /v1/mail/outbox/:outboxId/send-now` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |
| `GET /v1/mail/outbox` | Keep | [`apps/server/src/public/messages/mail-messages.ts`](../../apps/server/src/public/messages/mail-messages.ts) |

### `realtime`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/realtime/heartbeat` | Keep | [`apps/web/src/chat/api/realtime-api.ts`](../../apps/web/src/chat/api/realtime-api.ts) |
| `POST /v1/realtime/typing` | Keep | [`apps/web/src/chat/api/realtime-api.ts`](../../apps/web/src/chat/api/realtime-api.ts) |
| `POST /v1/realtime/slack-typing` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/realtime/slack-agent-status` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/realtime/slack-read-marked` | Keep | [`apps/desktop/src/main/slack/import/import-api.ts`](../../apps/desktop/src/main/slack/import/import-api.ts) |
| `POST /v1/realtime/read` | Keep | [`apps/server/src/public/messages/slack-conversations.ts`](../../apps/server/src/public/messages/slack-conversations.ts) |
| `POST /v1/realtime/read-all` | Keep | [`apps/web/src/chat/api/chat-write-api.ts`](../../apps/web/src/chat/api/chat-write-api.ts) |

### `refs`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /v1/refs/resolve` | Keep | [`apps/server/src/public/handlers/search.ts`](../../apps/server/src/public/handlers/search.ts) |
| `GET /v1/refs/search` | Keep | [`apps/server/src/public/handlers/search.ts`](../../apps/server/src/public/handlers/search.ts) |

### `scheduling`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/scheduling/preferences` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |
| `PUT /v1/scheduling/preferences` | Keep | [`apps/server/src/public/settings/sections.ts`](../../apps/server/src/public/settings/sections.ts) |
| `PUT /v1/scheduling/time-zone` | Keep | [`apps/web/src/settings/api/scheduling-api.ts`](../../apps/web/src/settings/api/scheduling-api.ts) |
| `POST /v1/scheduling/suggest` | Keep | [`apps/server/src/public/handlers/events.ts`](../../apps/server/src/public/handlers/events.ts) |
| `POST /v1/scheduling/confirm` | Keep | [`apps/server/src/public/handlers/events.ts`](../../apps/server/src/public/handlers/events.ts) |
| `GET /v1/scheduling/meeting` | Keep | [`apps/server/src/public/handlers/events.ts`](../../apps/server/src/public/handlers/events.ts) |

### `shared`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/shared/objects/:id` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `GET /v1/shared/objects/:id/events` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `sharedLists`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/shared/lists/:fileId/tasks` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `POST /v1/shared/lists/:fileId/items` | Keep | Registered; caller not conclusive, retain pending confirmation |
| `PATCH /v1/shared/lists/:fileId/items/:itemId` | Keep | Registered; caller not conclusive, retain pending confirmation |

### `sharedViewables`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/shared/:token` | Keep | [`apps/web/src/viewables/shared/shared-queries.ts`](../../apps/web/src/viewables/shared/shared-queries.ts) |
| `GET /v1/shared/:token/items/:index` | Keep | [`apps/web/src/viewables/artifacts/artifact-content.ts`](../../apps/web/src/viewables/artifacts/artifact-content.ts) |
| `GET /v1/shared/:token/images/:fileId` | Keep | [`apps/web/src/viewables/shared/shared-canvas.tsx`](../../apps/web/src/viewables/shared/shared-canvas.tsx) |

### `triggers`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/triggers` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers/describe` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `PUT /v1/triggers/:triggerId` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `PUT /v1/triggers/:triggerId/enabled` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `PUT /v1/triggers/:triggerId/agent` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `DELETE /v1/triggers/:triggerId` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers/matches` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers/matches/levels` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers/:triggerId/misses` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `GET /v1/triggers/runs` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `GET /v1/triggers/skips` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers/:triggerId/run` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |
| `POST /v1/triggers/runs/:runId/retry` | Keep | [`apps/web/src/triggers/triggers-api.ts`](../../apps/web/src/triggers/triggers-api.ts) |

### `viewableAccess`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/viewables/:viewableId/access` | Keep | [`apps/server/src/public/handlers/shares.ts`](../../apps/server/src/public/handlers/shares.ts) |
| `PUT /v1/viewables/:viewableId/access` | Keep | [`apps/server/src/public/handlers/shares.ts`](../../apps/server/src/public/handlers/shares.ts) |
| `POST /v1/viewables/:viewableId/access/reset` | Keep | [`apps/web/src/viewables/share/use-viewable-share.ts`](../../apps/web/src/viewables/share/use-viewable-share.ts) |

### `webhooks`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `POST /webhooks/gmail` | Keep | Provider callback registration and delivery processing |
| `POST /webhooks/calendar` | Keep | Provider callback registration and delivery processing |

### `work`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/work/items/:id` | Keep | [`apps/server/src/public/handlers/tasks.ts`](../../apps/server/src/public/handlers/tasks.ts) |
| `PUT /v1/work/items/:id/merge-rule` | Keep | [`apps/server/src/public/handlers/tasks.ts`](../../apps/server/src/public/handlers/tasks.ts) |
| `PUT /v1/work/items/:id/archive` | Keep | [`apps/server/src/public/handlers/tasks.ts`](../../apps/server/src/public/handlers/tasks.ts) |
| `GET /v1/work/items/:id/completion` | Remove now | See removal evidence above |
| `PUT /v1/work/items/:id/completion` | Keep | [`apps/web/src/tasks/api/work-completion.ts`](../../apps/web/src/tasks/api/work-completion.ts) |
| `PUT /v1/work/completion/automatic` | Keep | Design-only setter; worker consumes the persisted setting. Retain until rollout intent is settled. |

### `workDevelopment`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/work/items/:id/development` | Keep | [`apps/server/src/public/tasks/slack-work.ts`](../../apps/server/src/public/tasks/slack-work.ts) |
| `PUT /v1/work/items/:id/development` | Keep | [`apps/server/src/public/tasks/slack-work.ts`](../../apps/server/src/public/tasks/slack-work.ts) |
| `PUT /v1/work/items/:id/development/pull` | Keep | [`apps/server/src/public/tasks/slack-work.ts`](../../apps/server/src/public/tasks/slack-work.ts) |
| `DELETE /v1/work/items/:id/development` | Keep | [`apps/server/src/public/tasks/slack-work.ts`](../../apps/server/src/public/tasks/slack-work.ts) |
| `POST /v1/work/items/:id/development/suggestion` | Keep — proposed cut | See product decision above |
| `PUT /v1/work/items/:id/development/suggestion` | Keep — proposed cut | See product decision above |

### `workDocuments`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/work/items/:id/documents` | Keep | [`apps/server/src/public/links/attachments.ts`](../../apps/server/src/public/links/attachments.ts) |
| `POST /v1/work/items/:id/documents` | Keep | [`apps/server/src/public/links/attachments.ts`](../../apps/server/src/public/links/attachments.ts) |
| `DELETE /v1/work/items/:id/documents/:documentId` | Keep | [`apps/server/src/public/links/attachments.ts`](../../apps/server/src/public/links/attachments.ts) |
| `GET /v1/documents/:documentId/work-items` | Keep | [`apps/server/src/public/documents/operations.ts`](../../apps/server/src/public/documents/operations.ts) |

### `workspaceFeatures`

| Method and path | Verdict | Evidence |
| --- | --- | --- |
| `GET /v1/features` | Keep | [`apps/server/src/billing/user-entities-autumn.ts`](../../apps/server/src/billing/user-entities-autumn.ts) |

## Public RPC, MCP and other dispatch

**Keep all** methods listed here. The [public catalog](../../packages/schema/src/public/public-api.ts) provides the CLI and MCP operations; MCP exposes the agent-visible subset, while runs.answer is person-only. The async-create response links clients to the status GET.

- `accounts`: `POST /v1/accounts.list`.
- `asks`: `POST /v1/asks.list`, `POST /v1/asks.update`, `POST /v1/asks.reply`.
- `comments`: `POST /v1/comments.list`, `POST /v1/comments.create`.
- `conversations`: `POST /v1/conversations.list`, `POST /v1/conversations.get`, `POST /v1/conversations.create`, `POST /v1/conversations.update`.
- `documents`: `POST /v1/documents.list`, `POST /v1/documents.get`, `POST /v1/documents.create`, `POST /v1/documents.update`, `POST /v1/documents.delete`, `POST /v1/documents.revisions`, `POST /v1/documents.publish`, `POST /v1/documents.save`.
- `emoji`: `POST /v1/emoji.list`.
- `events`: `POST /v1/events.list`, `POST /v1/events.get`, `POST /v1/events.update`, `POST /v1/events.create`, `POST /v1/events.find_time`.
- `files`: `POST /v1/files.list`, `POST /v1/files.get`, `POST /v1/files.create`, `POST /v1/files.delete`.
- `inbox`: `POST /v1/inbox.next`.
- `links`: `POST /v1/links.list`, `POST /v1/links.create`, `POST /v1/links.update`, `POST /v1/links.delete`.
- `lists`: `POST /v1/lists.list`, `POST /v1/lists.get`, `POST /v1/lists.create`.
- `me`: `POST /v1/me.get`, `POST /v1/me.update`.
- `messages`: `POST /v1/messages.list`, `POST /v1/messages.get`, `POST /v1/messages.create`, `POST /v1/messages.update`, `POST /v1/messages.delete`, `POST /v1/messages.send`.
- `notifications`: `POST /v1/notifications.create`.
- `people`: `POST /v1/people.list`, `POST /v1/people.get`, `POST /v1/people.update`.
- `reactions`: `POST /v1/reactions.create`, `POST /v1/reactions.delete`.
- `runs`: `POST /v1/runs.create`, `GET /v1/runs.status`, `POST /v1/runs.update`, `POST /v1/runs.ask`, `POST /v1/runs.answer`.
- `search`: `POST /v1/search.query`, `POST /v1/search.resolve`.
- `settings`: `POST /v1/settings.get`, `POST /v1/settings.update`.
- `shares`: `POST /v1/shares.get`, `POST /v1/shares.update`.
- `tasks`: `POST /v1/tasks.list`, `POST /v1/tasks.get`, `POST /v1/tasks.create`, `POST /v1/tasks.update`, `POST /v1/tasks.delete`.
- `triggers`: `POST /v1/triggers.list`, `POST /v1/triggers.get`, `POST /v1/triggers.describe`, `POST /v1/triggers.create`, `POST /v1/triggers.update`, `POST /v1/triggers.delete`, `POST /v1/triggers.run`.

- /mcp, GET /v1/openapi.json and GET /v1/docs: external MCP, catalog discovery and API reference.
- /api/auth/* (including OAuth register/token/revoke), /.well-known/oauth-protected-resource, /.well-known/oauth-protected-resource/mcp, /.well-known/oauth-authorization-server and /.well-known/oauth-authorization-server/api/auth: dynamic Better Auth dispatch, discovery and client sign-in. See the [raw router](../../apps/server/src/routes/index.ts) and auth plugin configuration.
- GET /healthz, GET /v1/health, GET /healthz/deep and GET /favicon.ico: deploy/monitoring probes, client connectivity and browser convention.
- Loopback-only dev routes: POST /api/dev/sign-in; under /api/dev/demo, GET presets, GET scenarios, GET state, POST scenario, POST next, POST play, POST stop and POST fire. The [server app](../../apps/server/src/app.ts) wires these for local tools and test flows.
