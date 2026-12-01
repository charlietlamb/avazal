# Slack browser investigation

29 October 2026. Captured through Chrome DevTools while using the signed-in Avazal workspace. These are observed Slack client contracts, not supported public API guarantees. Credentials are omitted. Canvas and calls are excluded.

## Confirmed experiments

| Operation | Observed request | Arguments and result | Remaining proof |
|---|---|---|---|
| Mute channel | `POST /api/users.prefs.setNotifications` | Multipart form: `global=false`, `channel_ids`, `prefs=[{"name":"muted","value":"true"}]`, `sync=false`. Response `ok:true` and `all_notifications_prefs.channels[channel].muted=true`. Restored All new posts afterward. | Independent bridge execution, reload/expiry and unrelated-setting preservation. |
| Historical followed threads | `subscriptions.thread.getTimestamps` | `mode=all_subscriptions`, `limit=8`, `priority_mode=all`, `fetch_threads_state=false`. Response `ok:true`, `subscriptions[]` with `channel_id`, `timestamp`, `latest`, `last_read`, `date_created`, `priority`; `response_metadata.next_cursor`. Two historical threads rendered without a new reply. Follow-up `subscriptions.thread.get` and `conversations.replies` were observed. | Pagination beyond this two-thread account; follow/unfollow/read writes; cross-device reconciliation. |
| Sidebar sections (1 Nov 2026) | `POST /api/users.channelSections.list` on `app.slack.com` | Multipart form with the web session token only (the workspace subdomain is blocked by CORS). Response `ok`, `channel_sections[]`, `count`, `last_updated`, `cursor`, `entities`. Each section has `channel_section_id`, `name`, `type`, `emoji` (`""` when unset), `next_channel_section_id` (`null` on the last), `last_updated`, `is_redacted`, `channel_ids_page { channel_ids, count }`. Types seen: `stars`, `slack_connect`, `channels`, `direct_messages`, `recent_apps`, plus `coding_channels`, `temporary_channels`, `salesforce_records`, `agents`. Built-in sections list no ids. Passing the top-level `cursor` back returned the same nine sections, so it is not a next-page cursor. `users.channelSections.get` (`channel_section_id`) returns one section; `users.channelSections.channels.list` and `listChannels` are `unknown_method`. | A section with more members than the first page, and how its ids continue. Standard sections in a populated workspace. OAuth rejection is assumed from `subscriptions.thread.*`, not tested. |
| Show Files tab | `conversations.addTab` | `type=files`, `channel_id`. Files appeared in self-DM tab editor. | Other tab types, ordering, defaults and concurrent edits. |
| Hide Files tab | `conversations.removeTab` | `id=files`, `channel_id`. Files returned to Hidden. This restored the original self-DM configuration. | Independent replay and permission errors. Do not equate removing a tab with deleting its content. |
| Automatic timezone | `users.prefs.set` | `name=set_tz_automatically`, `value=false`. Checkbox changed, then restored to true. Actual timezone remained London. | Explicit timezone write, DST, notification schedule and other preference keys. |
| Draft durability | No server write established | Created an unsent self-DM draft, found it in Drafts, reloaded and found it again. Cleared its text afterward; draft count disappeared. | Same-browser persistence is not proof of server sync. No draft endpoint was identified in the filtered trace. Test a second independent client before designing synchronization. |
| Create list | `lists.create`, then `lists.open`, `lists.records.list`, `lists.getDefaultView` | Created a disposable list, initially with three placeholder items. Renamed through `lists.update`. | Prefer documented `slackLists.*` for ordinary CRUD; browser route names differ. |
| Add list column | `lists.columns.create` | `list_id`, `view_id`, `name=Probe notes`, `type=text`, `options={"format":"text"}`. New column rendered and remained available in item details after reload. | Other field types, schema updates/deletion, migration of existing cell values and conflicts. |
| Save shared board view | `lists.views.create` | `list_id`, `name=Probe board`, `type=board`, `grouping={"group_by":"todo_completed"}`, `columns[]`, `show_completed_items=true`. Each column includes ID, visibility, position and optional width/wrap settings. Saved view remained selected after reload. UI says saved views are visible to everyone with list access. | View update/delete/default, filters/sorts, second-user visibility and access restrictions. |
| Open list item/comments | `lists.records.open`, `lists.records.subscriptions.get`, `conversations.replies` | Opening the item calls `lists.records.open` with `list_id` and record `id`; response `ok:true`. Comments load through `conversations.replies` with a C-prefixed conversation ID and root timestamp. UI offers Comments and Related threads. | Resolve conversation/root from provider data, never infer IDs by replacing prefixes. Prove ordinary OAuth access to this conversation before choosing transport. Comment posting not exercised. Opening an item may initialize its backing thread; do not assume this is a side-effect-free read. |

## Further verified contracts

### Archiving list records (client bundle, 30 November 2026)

Read from Slack's own web client, not captured from a live request: `https://a.slack-edge.com/bv1-13/modern.vendor.7640da6dddb37d95.min.js`, loaded by `https://app.slack.com/client`.

- The only archive method is `lists.records.archive` (`listsRecordsArchiveFetcher`). The bundle has no `lists.records.restore` or `unarchive` method.
- Archive calls it with `{listId, ids, reason: "archive-records"}`. Unarchive and undo call the same method with `restore: true` (`reason: "unarchive-records"` or `"update-record-archive-state"`). The confirmation dialog says items "can be unarchived".
- Generated fetchers snake_case their keys (`snakeCaseDeep`) and move `reason` into `_x_reason`. The form encoder appends a string array as is, so `FormData` joins it with commas, and `true` becomes `"true"`. On the wire: `list_id=F…`, `ids=Rec…[,Rec…]`, and `restore=true` only to unarchive.
- Avazal previously sent `id` and `record_ids=["Rec…"]`, with no `ids`, and called `lists.records.restore` to unarchive. Slack refused that with `invalid_arguments`.
- The public API has no archive write. `slackLists.items.list` documents `archived` (boolean) and `limit` (default and maximum 5000), so `archived=true&limit=5000` reads the archive: <https://docs.slack.dev/reference/methods/slackLists.items.list>.
- Not yet observed against real Slack: whether the session token accepts `slackLists.items.list`, and the exact error codes. Refusals now name the method, for example "Slack said invalid_arguments to lists.records.archive".

### Saved items and To-dos

This client exposes To-dos at `/to-dos`, with tab ID `later`, and a separate Saved sidebar entry. Do not assume the old Later screen or one shared saved/completed boolean.

- `saved.add` returned `ok:true` and an item with `item_id`, `item_type=file`, creation/update/due/completion/snooze dates, `is_archived`, `state=in_progress`, and `todo_state=saved`.
- `saved.list` used `limit=15`, `filter=todo_with_completed`, `include_tombstones=true`. It returned no to-do rows while reporting one saved item in counts. Preserve the distinction between totals, saved-only and filtered to-do counts. Pagination uses `response_metadata.next_cursor`.
- Moving the fixture to To-dos used `saved.update` with `item_type=file`, `item_id`, `todo_state=to_do`, and `date_due`. The item appeared in In progress.
- Completing it used `saved.update` with `todo_state=completed`, `date_due=0` and additional completion data. The UI moved it to Completed. Capture the entire completion payload before implementing; the excerpt recorded here is not exhaustive.
- Clearing used `saved.delete`; Slack showed an Undo action and an empty To-dos view. The fixture is no longer saved or scheduled for a reminder.

Reminder creation, snooze, repeating reminders, message-backed items and pagination still require dedicated probes. Do not substitute the deprecated reminders API.

### Drafts and native schedules

The later scheduling experiment established server operations that the initial unsent composer experiment did not expose:

1. `drafts.create` with rich-text `blocks`, `client_msg_id`, `attachments`, `destinations=[{channel_id}]`, `file_ids=[]`, `is_from_composer=false`.
2. `drafts.update` with `draft_id=Dr…`, `client_last_updated_ts` in milliseconds, blocks/attachments/files/destinations, `date_scheduled` in Unix seconds and `is_from_composer=true`. `_x_reason=schedule-draft`.
3. Cancelling into drafts calls `drafts.update` with `date_scheduled=0`. The observed destination changed to `[{user_ids:[self]}]`, so a destination cannot be represented only as a channel string.
4. Reload showed an unscheduled draft and no scheduled item. Clearing its text and leaving the editor triggered `drafts.delete`; Drafts became empty.

The fixture was addressed only to the signed-in user's self-DM, scheduled for 2 November at 09:00 and cancelled immediately. Nothing was delivered. This proves the Slack-client create/schedule/cancel/cleanup lifecycle, not access through Avazal's OAuth token. Do not map `Dr…` IDs onto public `chat.scheduledMessages` IDs. Retrieve server drafts before reconciling local composer drafts. Server listing/bootstrap, edits with attachments, multiple destinations, thread broadcasts, conflict enforcement and eventual delivery remain untested.

#### Session probes on 2026-11-05 (desktop session token, throwaway drafts deleted afterwards)

- `drafts.list` works with the saved session. It returns `drafts`, `files` and `has_more`, but no cursor: `cursor`, `oldest`, `latest` and `before` all returned the same first page. Deleted drafts stay listed with `is_deleted=true`; filter them out. Read with a large `limit` (100 returned everything here).
- Destinations are `[{channel_id}]`, `[{channel_id, thread_ts, broadcast}]` for replies, `[{user_ids:[...]}]` after cancelling a schedule, or `[]` for unattached drafts.
- Slack keeps one attached draft per destination: a second `drafts.create` for the same channel fails with `attached_draft_exists`. A repeated `client_msg_id` updates the same draft instead of duplicating it. This matches Avazal's one draft per conversation and thread.
- `drafts.update` and `drafts.delete` require `client_last_updated_ts` in milliseconds (`invalid_arguments` without it). It is not a strict compare-and-swap: a timestamp a few hundred milliseconds stale was accepted, and only much older values (or a seconds-unit value) got `draft_has_conflict`. Detect conflicts by comparing `last_updated_ts` yourself.
- Deleting twice fails with `draft_delete_invalid`, updating a deleted draft fails with `draft_update_invalid`, and an unknown channel fails with `invalid_channel`.
- The RTM socket sends `draft_create` and `draft_update` (with the full draft) and `draft_delete` (`draft_id`, `client_msg_id`).

#### Drafts sync, implemented 2026-11-05 (commit `e875a6be`)

- Import: the desktop reads `drafts.list` (`limit=1000`, fails on `has_more`) every 15 minutes and on `draft_create`/`draft_update`/`draft_delete`, which refresh only the drafts task. Deleted, sent, scheduled, multi-destination and unattached drafts are skipped. The server takes a Slack draft only when it is newer than the stored one, never touches Avazal-owned drafts, and drops a Slack-owned draft Slack no longer lists only if it was not edited after the read time.
- Writes: the composer, the Drafts list delete and "edit scheduled" go through `SetDraft` when the desktop session is present. The draft becomes Slack-owned only after Slack confirms. Updates keep Slack's destination and `file_ids`; `client_last_updated_ts` is sent as the ceiling of `last_updated_ts` in milliseconds; `attached_draft_exists`, `draft_has_conflict` and `draft_update_invalid` retry once after re-listing; `draft_delete_invalid` counts as already deleted.
- Real Slack, through the desktop code against the saved session: create, update and delete for a channel and a thread draft (bold kept), an update after another client edited the draft, a repeated delete, `invalid_channel` for an unknown channel and refusal for another workspace. No probe drafts remained.
- Known gap: deleting a Slack-owned draft in Avazal without the desktop app leaves it in Slack, so the next read brings it back. Native scheduled drafts (`date_scheduled>0`) are not imported.

### Saved items (session probes on 2026-11-05)

- `saved.update` takes `mark=completed|uncompleted|archived|unarchived` and `date_due` (seconds, `0` clears). Archived sits on top of completed, so leaving archived needs `unarchived` first. Archive sets `date_due=1`; that is not a reminder.
- `saved.list` needs `filter=saved`, `completed` and `archived` separately. Add and delete are idempotent; updating a missing item fails with `saved_not_found`.
- RTM sends `saved_added`, `saved_updated` and `saved_deleted`.

### Realtime

A live `wss-primary.slack.com` connection returned HTTP 101. Its URL contained a browser-session token, routing/build parameters, `batch_presence_aware=1`, `lazy_channels=1` and `no_query_on_subscribe=1`. Never log that URL.

Observed frames:

```json
{"type":"presence_sub","ids":["USER_ID"],"id":16439}
{"type":"presence_change","presence":"away","users":["USER_ID"]}
{"type":"ping","id":16440}
{"type":"pong","reply_to":16440}
{"type":"user_typing","channel":"SELF_DM_ID","id":16448}
```

Typing was exercised in the self-DM and its unsent text was cleared. The client also emits activity `tickle` frames. Receiving these frames does not prove socket bootstrap, multiplexing or reconnect recovery in Avazal. Do not open a second socket blindly or generate activity ticks to manufacture presence.

### Permission and UI findings

- Custom emoji upload is available to this account. The dialog asks for an image and name, recommends square images under 128 KB, and says it can resize larger images. Upload/save/aliases were not exercised. The picker already exposes a Custom category and a workspace emoji. Availability of a button is not a captured upload contract.
- Availability preferences expose weekday working hours and start/end times. Automatic timezone is a separate boolean; changing that boolean is not proof of the explicit timezone or DND schedule write.
- Group DM member management exposes Add people with a maximum of nine including the current user. Settings exposes Change to a private channel. No participant was added, history shared or conversation converted.
- Workspace invitation UI distinguishes Member, Guest and Slack Connect. Guest and Connect are marked Pro features. Suggested channels can include private channels. Implement explicit role and channel selection, never submit those defaults implicitly. No invitation was sent or link created.
- Channel settings expose privacy conversion, archive, delete and a separate permission governing who can change tabs. Posting-rights and cross-workspace moves were not visible in the inspected channel settings. Do not infer availability for every admin operation from workspace-admin status.
- Devin's inspected app DM exposes Messages and About, with no App Home tab. It cannot serve as the complete third-party modal/options/App Home test fixture. Existing approval/deployment/refund cards must not be used to discover side effects by clicking them.
- The disposable list's share dialog confirmed Invitation only, with Charlie as its only listed owner. It remains available for further tests. Deletion was not submitted.
- Workflow inventory explicitly showed no workflows in Avazal. Publishing and creating workflows is marked a paid feature available on trial until 21 November. The template gallery is present, but no workflow was published or run.

## Replay experiment

Used Chrome DevTools' Resend action on the captured `subscriptions.thread.getTimestamps` request. The replay returned `ok:true`, the same two historical subscriptions and an empty next cursor. No UI navigation was needed to generate the replay. This establishes that the captured read can be replayed in the existing authenticated browser context. It does not establish extension-origin requests, an independent Electron session or behaviour after login expires.

## Authentication and capture limits

Observed private requests target `https://avazal.slack.com/api/` from the `https://app.slack.com` client. They carry the browser's cookies and an `xoxc`-style token in multipart form data. Observed client metadata includes `_x_reason`, `_x_mode=online`, `_x_app_name=client`, `_x_sonic=true` and query routing/build fields. Which metadata is required has not been isolated. A successful UI request is not proof that a content script, extension service worker or Electron session can reproduce its authentication context.

No credentials were exported into this repository. DevTools HAR export opened a native save UI that the computer tool could not inspect, so it was cancelled. Evidence was read from individual request payload/response panels instead.

## Fixtures and cleanup

Disposable list: `F0CD6C1JAF4`, named `Avazal capability probe (disposable)`. It contains a text column and a saved board view. No invitation, sharing expansion, message delivery, business action or canvas operation was performed. Temporary mute, timezone-auto and self-DM Files-tab changes were restored. The unsent draft was cleared.

## Core implementation verification, 29 October

Worktree `fix/tab-alignment`, based on `9c8bbd3d`. Implementation is still in progress; these checks do not establish completion of the four-stage plan.

- Isolated browser app on `localhost:3016` and API on `127.0.0.1:3017` load the existing authenticated account. The installed desktop and its processes were left running. Both ordinary background workers and the independent document worker are disabled in this QA API.
- Real `billing-approvals` messages render explicit “Actions open in Slack” handoffs. The production Slack adapter no longer simulates business execution by updating a card. No refund, deployment or customer-reply action was clicked.
- Focused run passed 22 tests with 258 assertions across account capability isolation, scheduled-message pagination, app-action rejection, bridge protocol/lifecycle and document-worker disposal. A failed later pagination page fails the listing; repeated cursors terminate rather than loop.
- The bridge artifact has not been installed or run against Slack. Its native-host synthetic protocol test is not Slack authentication or latency evidence. Installation approval is pending.
- User-group membership preflight detects changes made before its read. Slack exposes no proven conditional write in this implementation; changes between the read and replacement remain a concurrency limitation. Readback is required and does not create compare-and-swap semantics.
- Paper board `2MNF-0` in Charlie 2 / Avazal run records the user-group create/manage flow using the existing dialog and member-picker design. Screenshot reviewed after fixing text contrast.

Remaining live gates include new OAuth grants, real write/readback fixtures, independently authenticated bridge execution, resource-level capability checks, uncertain-write reconciliation, and baseline-versus-change performance measurements. No leak-free or full-parity claim follows from the focused tests alone.

### Resumed live checks

Applied additive schedule-metadata migration `0054` to guarded local `127.0.0.1/avazal`; migration count 54 to 55. Restarted only the isolated QA API on 3017.

Created `Avazal parity QA` / `avazal-parity-qa` in local Avazal, then independently opened Slack's user-group directory in a separate browser tab. Slack showed the group. Updated its description to `Disposable parity verification · café 👋`; Slack showed that exact description after a full page reload. Local browser console reported no errors. Added only the signed-in user to this disposable group; local readback showed one member. Remote membership/cleanup verification continues.

Live review found two UI issues for follow-up: the membership picker remains editable while a save is pending, and the group badge changes from active-only to all-groups after mutation refresh while the deactivated filter remains enabled. These are not accepted as finished behavior.

Slack independently confirmed the QA group's one-member state after reload, then confirmed `Avazal parity QA (Deactivated)` after disabling through Avazal. The fixture remains deactivated and no group mention was sent. The live picker/count issues were corrected by the implementation agent; final retest remains.

Profile photo dialog renders in the local app and removal opens a confirmation. Cancelling returns to the current photo with Save disabled. Actual file-selection testing is blocked by the ChatGPT Chrome extension lacking file-URL access; the native picker fallback could not be inspected and was cancelled. No photo was uploaded or removed. The actual temporary-photo test permission is pending separately.

### Frontend comparison

Detached baseline `9c8bbd3d` runs from `/tmp/avazal-parity-baseline` on 3018; changed build runs on 3016. Both use `/dev/chat?dialogState=idle&state=design` fixtures in the same Chrome session. The baseline authenticated route did not establish a session, so this measurement covers fixture navigation only, not real API loading or production bundles.

Five alternating warm Activity/Threads cycles measured click-to-visible-heading through the browser tool. Times include automation overhead. Baseline Activity samples were 578,104,60,87,62 ms; changed were 128,111,68,106,92 ms. Baseline Threads were 132,81,106,94,80 ms; changed were 118,83,81,146,74 ms. Medians were Activity 87→106 ms and Threads 94→83 ms. This small development-build sample establishes no obvious large regression, not a production performance guarantee.

The changed Threads page retained 490 DOM elements before and after ten additional Activity/Threads cycles, with no captured browser errors. Stable DOM count does not prove absence of retained JavaScript objects, native resources or server leaks. Photo dialog was visually checked in light and dark; original dark theme restored.

### Continued verification, 29 October

- Applied local migration 0055_clever_apocalypse and restarted only isolated API 3017. Installed app and its API were untouched.
- Featured workflow dialog loaded the actual empty placement list in the disposable channel. The existing grant lacks management permission; Add/Save were disabled and an explicit Reconnect Slack button was verified. No new consent was granted.
- Created a clearly labelled QA schedule in Charlie's self-conversation for 30 October at 08:00. Avazal showed exactly one schedule after a full reload. Cancel removed it; a further reload confirmed it stayed removed. Slack's native Scheduled view remained empty, so public app-created schedules must not be described as native schedule-list parity.
- Root repository checks passed 28/28 typecheck tasks and knip. Formatting found five generated/schema files, which were formatted without semantic changes. The full test run completed 24 of 26 tasks successfully. Two AI live tests lacked their external service keys. A retention assertion ran while its implementation was being edited; its focused rerun passed.

- Slack Connect installation-required state rendered in the live app. The fixture review showed the exact recipient, channel and posting-only permission, and submission reported sent with possible further approval. No real invitation or installation consent was submitted.
- Local chat_usergroups contained zero rows while Slack retained both deactivated QA groups. The older installed worker sharing this database is a suspected source of replacement; no claim of a confirmed cause or additional read-time workaround is made.
- Applied local migration 0056, an index supporting receipt expiry in the existing sweep. The bridge probe still passes 9 tests and 231 assertions; it has not been installed or run against the real browser session.

### Final integration review

The direct chat-sync run passed 32 tests with 165 assertions. The server run passed 228 of 229 tests with 1,176 assertions. Its sole failure expected the removed fake refund approval. The corrected HTTP regression passed five assertions, including unchanged provider message and unchanged stored approval blocks after rejection.

The operation-request review found a late duplicate response could remove a newer request's persisted ID. Cleanup now compares the current value with the completed ID before deleting it. A deferred-response regression failed before the fix and passed afterward.

The old adapter requests active groups only and filters deleted groups; the snapshot projector removes any absent group. A real PostgreSQL regression passed four assertions reproducing legacy deletion and verifying the new complete snapshot retains disabled groups. This proves the mechanism, not the identity of the process responsible for the observed live deletion. Updated workers must deploy with the app.

The preview theme was restored to dark. Browser bridge approval remains pending. No extension, native host, new OAuth grant or profile photo replacement was installed or submitted.

Final focused checks passed: request/outcome tests, five tests and 28 assertions; Connect scope recovery, five tests and 18 assertions; web and Slack typechecks; scoped lint and diff checks. Missing Connect scopes now return the typed reconnect action. Browser storage is not an atomic cross-tab claim; server receipt deduplication applies to matching operation IDs.

### Installed bridge probe

The user explicitly approved installation. The native-host manifest was registered in Chrome's per-user NativeMessagingHosts directory, and the user loaded the extension. Chrome accessibility confirmed extension ID pfjfigfcdbhfdhhdfdeglglepplffjjl enabled. The user's first run displayed host_unavailable.

A direct native-host protocol check emitted a valid identity frame, accepted a controlled failure reply, and exited zero with no stderr. Worker lifecycle review found terminal results could be overwritten when the native host exited. The worker now preserves terminal results and ignores late responses after disconnect. The artifact was rebuilt; the installed service worker still needs reload before a live result can be trusted. No successful Slack authentication is claimed.

Native popup clicking, keyboard control, regular-window recovery and a fresh computer-control session all failed with ScreenCaptureKit error -3812. HTTP browser navigation remained available. Chrome extension-management automation was separately blocked by browser security policy; no alternate installation or reload mechanism was attempted.

### Live helper recovery and authentication result

The helper was bundled into ~/Library/Application Support/Avazal/slack-bridge-probe and Chrome's existing native-host registration updated to its launcher. Extension identity and permissions did not change. Its diagnostic receipt is owner-readable only and contains no credentials or message data. The packaged helper test verifies startup without repository dependencies. Thirteen bridge tests pass with 249 assertions.

Native keyboard activation then successfully ran the installed probe. Chrome's popup displayed failed/auth_required, elapsed119.3ms, pending0. The local diagnostic independently recorded completed/failed/auth_required at1793287239790. Thus native messaging works and the current cookie-only request is rejected by Slack. Relocation fixed the observed launch path; a specific macOS TCC cause was not independently proven.

This is a failed independent-authentication feasibility gate, not successful thread sync. No subscription request follows the failed identity check. Slack's documented auth.test requires a bearer token or token POST argument: https://docs.slack.dev/reference/methods/auth.test/. Existing public OAuth authentication remains separate from the unproven private browser-session transport.

A bounded probe through the existing ChatTokens/Connections/AuthLive services verified the configured workspace/user with auth.test, then made one subscriptions.thread.getTimestamps request with limit8. Slack returned ok:false, error:not_allowed_token_type. No credentials or message bodies were logged or saved. Temporary AppLive export and scratch script were removed, and no server or workers were started. Existing OAuth therefore does not support this observed followed-thread endpoint.

## List columns on an existing list (client bundle, 1 December 2026)

Read from Slack's web client, not captured from a live request: `https://a.slack-edge.com/bv1-13/modern.vendor.3f889463e71fc3e5.min.js`, loaded by `https://app.slack.com/client` on 1 December 2026. No Slack session was used and no list was changed. Labels: **code** is read from that bundle, **docs** is quoted from docs.slack.dev, **live** was observed in a real request (29 October row above), **unverified** is neither.

### Contract

| Operation | Method and arguments (wire names) | Source |
|---|---|---|
| Add a column | `lists.columns.create`: `list_id`, `view_id`, `name`, `type`, `options` (omitted when empty), `position` (omitted unless inserting between columns), `_x_reason=create-column` | code; live for `type=text`, `options={"format":"text"}` |
| Rename, change type, edit choices or settings | `lists.columns.update`: `list_id`, `key`, `name` (only if changed), `type` (only if changed), `options`, `backfill_missing_cells_with_default=true`, `_x_reason=update-column` | code |
| Delete a column | `lists.columns.delete`: `list_id`, `key`, `_x_reason=delete-column` | code |
| Undo a type change | `lists.columns.revert`: `list_id`, `id` (column ID), `_x_reason=revert-column` | code |
| Reorder within a view | `lists.views.update`: `list_id`, `id` (view), `column={"key":…,"position":<index>}` | code |
| Show, hide or resize within a view | `lists.views.update`: `column={"key":…,"visible":bool}` or `{"key":…,"width":…}`; or the full `columns[]` that Avazal already sends | code; `columns[]` live through `WriteListView` |
| Set a cell in a new column | `slackLists.items.update` with the column's `Col…` ID | docs |

There is no `lists.columns.reorder`, `lists.columns.list` or `lists.columns.info`. The bundle's complete `lists.columns.*` set is `create`, `update`, `delete`, `revert`.

Quoted fetchers and calls (minified names kept):

```js
("listsColumnsCreateFetcher","lists.columns.create")
H(ee({listId:z,viewId:Z,name:eg,type:ev,...!(0,G.isEmpty)(eb)&&{options:eb},...ey&&{position:ey},reason:"create-column"}))
H(G({listId:em,key:eb,...ey&&{name:ey},...eA&&{type:eA},...(0,eo.CN)(eS),backfillMissingCellsWithDefault:!0,reason:"update-column"}))
await H(J({listId:z,key:G,reason:"delete-column"}))
await H(t3({listId:z,id:G,reason:"revert-column"}))
```

Encoding (code): generated fetchers run `snakeCaseDeep` over every argument, including nested `options` keys, so `dateFormat` is sent as `date_format` and `showMemberName` as `show_member_name`. The form encoder sends objects as `JSON.stringify(value)`. The 29 October live capture showed exactly this: `options={"format":"text"}`.

`update` sends options through `transformOutputColumnOptionsToInputColumnOptions`, which drops `emojiUrl` and keeps only `select`, `user` and `channel` in `defaultValueTyped`. Send back the options read from the schema, not a partial patch. Whether Slack merges a partial `options` object is unverified.

### Response and schema (code)

`create` returns `{list}`: the list file with `list_metadata.schema`. The client does not read a column ID from the response. It takes the last schema column, or with `searchForNameMatch` the last column whose `name` matches, then upserts the list. Delete optimistically removes the key from `list_metadata.schema` and from every `list_metadata.views[].columns`. Update optimistically replaces the schema entry with the same `key`. So after a successful write, re-reading `files.info` (or `slackLists.items.list` with `include_list=true`, docs) is how to get the new column's `id`/`key`, matching by name. Avazal's `SlackListColumn` already parses `id`, `key`, `name`, `type`, `is_primary_column` and `options.{choices,format}`. Other option keys would need adding to read them back.

### Position and view visibility (code)

`create` needs `view_id`. The column editor always passes the open view's ID. When the user inserts beside an existing column, it computes `position` from that view's neighbouring `columns[].position` values (`(0,tA.TU)(prev,next)`, a between-key helper). Otherwise it omits `position`. Which other views show the new column, and whether it is visible there by default, is unverified. Use `lists.views.update` `columns[]` for each view after creating.

### Types the add-column picker offers, with default options (code, module `O4bZ`)

| Type | Default `options` sent on create | Notes |
|---|---|---|
| `text` | `{"format":"text"}` | live |
| `number` | `{"precision":0}` | editor offers 0–5 |
| `select` | `{"format":"single_select","choices":[]}` | multi is the same type with `format=multi_select`; new choice is `{label, value:"Opt"+8 [A-Z0-9], color}`; colours `indigo, blue, cyan, pink, yellow, green, gray, red, purple, orange, brown` (code and docs) |
| `date` | `{"format":"single","date_format":"default"}` | `format=range` for an end date; formats per docs: `default, DD/MM/YYYY, MM/DD/YYYY, YYYY/MM/DD, MMMM DD, YYYY, DD MMMM YYYY` |
| `user` (People) | `{"format":"single_entity","show_member_name":true,"default_value":null}` | `multi_entity` allows several |
| `channel` | same as `user` | |
| `canvas` | same as `user` | offered only behind a client gate |
| `rating` | `{"emoji":":star:","max":5}` | `emoji_team_id` for custom emoji |
| `vote` | `{"emoji":":sparkling_heart:"}` | |
| `checkbox` | none | optional `mark_as_done_when_checked` |
| `attachment` (Files), `email`, `phone`, `message`, `link` | none | |
| `created_by`, `last_edited_by`, `created_time`, `last_edited_time` | none | grouped as info fields |

The bundle's full type enum (module `wkJn`) also has `rich_text`, `multi_select`, `currency`, `assignee`, `due_date`, `completed`, `todo_assignee`, `todo_due_date`, `todo_completed` and `reference`. The picker hides `assignee`, `due_date` and `completed`. The picker filters out the three `todo_*` types. Its "Task tracking fields" entry runs `applyTaskTrackingBundleToList`, which sets `todoMode` on the list rather than calling `lists.columns.create`. The public `slackLists.create` docs list option keys matching the above, including `notify_users` for people columns.

Only `type=text` has been created live. Every other type's request shape is from code, and Slack's acceptance of it is unverified.

### Constraints seen in the client (code)

- Changing a column's type is disabled for non-owners ("Only the list owner can change field types") and for the primary column ("This field type cannot be changed"). Changing type on a column with values opens a confirmation, then shows "Field type updated." with Undo, which calls `revert`.
- The add-field button reads a list limit `over_column_maximum` and then shows "Maximum number of fields reached". `over_column_maximum` and `invalid_column_type` are also `lists.create` error codes. Error codes specific to `lists.columns.*` are unverified: the client catches every failure as one "failed saving" banner.
- Rate limits for `lists.columns.*` are undocumented and unverified. The public neighbours are Tier 2 (`slackLists.create`, `slackLists.update`) and Tier 3 (`slackLists.items.update`) (docs).

### Public API and OAuth (docs)

The public Lists methods are `slackLists.create`, `update`, `download.start`, `download.get`, `items.create`, `items.update`, `items.delete`, `items.deleteMultiple`, `items.list`, `items.info`, `access.set` and `access.delete` (changelog, 2 September 2025). `slackLists.create` takes a `schema`, but nothing documents adding, changing or deleting a column on an existing list. `slackLists.update` changes only name, description and `todo_mode`. Turning `todo_mode` on is documented to "unhide or create task tracking fields": the only documented OAuth route to new columns on an existing list, and only those three.

One lead remains unverified. `slackLists.items.update` documents the error `column_id_not_provided`: "The `column_id` or `column_id_to_create` field must be provided", but no sample uses `column_id_to_create`. Slack's client sends `columnIdToCreate` through `lists.cells.update` when pasting into new columns, with toast "Creating columns…". The created column is assumed to be `text` (`{key:Z,name:"Text",type:ee.$.Text,id:Z}`). It might therefore be possible to create a text column with an OAuth token through `slackLists.items.update`. Neither the token type, the column type nor its name has been tested.

Whether the session-only `lists.columns.*` methods accept an OAuth bot or user token is unverified. The only comparable result is `subscriptions.thread.getTimestamps` returning `not_allowed_token_type` with OAuth (above). Assume session-only until probed.

### People cells and bot users

- docs: `slackLists.items.update` takes `user` as an array of IDs, with `U…` and `W…` examples. It does not say whether bot or app user IDs are allowed. `user_not_found` and `invalid_input_type` are listed errors.
- code: Slack's own People-column picker searches members with `{includeSlackbot:false, includeBots:false, includeSelf:true}` (module `Yt+b`, used for `user` and `todo_assignee` columns). The client never offers a bot. Whether the server accepts one is unverified.

### Recommendation for custom columns

1. Create, rename, change and delete columns only through the desktop session (`lists.columns.*`), the same path as `WriteListView`. The public API cannot do it. Without the desktop app, show the columns read-only.
2. Ship `text` (proven), then `select`/multi-select, `number`, `date`, `checkbox` and `user`. Their option shapes match the documented `slackLists.create` schema. Prove each with one live create, read back from `files.info`, and delete on the disposable list before enabling it.
3. After `create`, read back the schema to get `id`/`key` (match by name), then write per-view visibility with `lists.views.update`.
4. Avoid a `user` column for an agent until a live `slackLists.items.update` with a bot user ID succeeds. A select or text column naming the agent is safe with what is known.

### Probes still needed (disposable list `F0CD6C1JAF4`)

These run from the dev-only "Run Slack column checks" desktop action, which writes a redacted report; see "Live checks" in [`../design/todo-custom-fields-spec.md`](../design/todo-custom-fields-spec.md).

To run them: build the branch or main into Avazal Dev (`bun desktop:branch <branch>`, or `bun desktop:update` for the local API), sign in to Slack in it, then choose **Avazal Dev → Run Slack column checks**. Finder opens `~/Library/Logs/Avazal Dev/slack-column-checks-<date>.json`. The action covers checks 1, 2, 3 and 5 through the desktop session; checks 4 and 6 are listed under `notRun` until the server has an OAuth route for them.

- `lists.columns.create` for `select`, `number`, `date`, `checkbox`, `user`, then `files.info`: confirm accepted types, the stored `options`, and the new column's `key` versus `id`.
- `lists.columns.update` with only `name`, then with a changed `choices`; `lists.columns.delete`. Record error codes.
- Whether the new column appears, and is visible, in a second saved view.
- `slackLists.items.update` with `column_id_to_create` on an OAuth token.
- A `user` cell set to a bot user ID through `slackLists.items.update`.
- `lists.columns.create` with an OAuth token, expecting `not_allowed_token_type`.
