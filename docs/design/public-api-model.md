# Public API model

> Workspace doc. The ledger's API is in the [ledger plan](../ledger/plan.md) §10.

The public API and the MCP tools are one surface: every operation is `POST /v1/<concept>.<verb>` and the MCP tool `<concept>_<verb>`. Today that surface has 183 operations in 43 groups, many named after a provider (`linear.*`, `canvases.*`, `lists.*`, `todos.*`, `workspaces.*`, `threads.*`) or a single toggle (`pin`/`unpin`, `react`/`unreact`, `done`/`undone`). This redesign names the surface after Avazal's own concepts. Slack, Gmail, Linear, GitHub, Google Calendar and Google Drive become sources behind them.

Result: **72 operations** in 22 concepts (−111). Run outputs (artifacts) were later folded into `documents`, with `documents.save` replacing `artifacts.create`. Measured from `OpenApi.fromApi(PublicApi)` against `main` at the time of merge, the spec shrinks from 534,388 to 286,541 bytes, and the largest MCP tool (input plus output schema) from 40,697 bytes (`messages_threads`) to 37,611 (`conversations_get`).

## Principles

1. **One id per object.** Every object has a single string `id`. Inputs that take an object also accept any link to it (Slack, Linear, Gmail or Avazal URL), parsed by the existing `parseRef`. Ids are the ones the app already uses:

   | Object | Id |
   | --- | --- |
   | Conversation | `chcv_…` (Slack channel or DM), `mthr_…` (mail thread) |
   | Message | `chcv_x@<ts>` (chat message, the `refKey` focus form), `mmsg_…` (email), `mdrf_…` / `mcmp_…` (mail drafts), `mout_…` (scheduled mail), `chcv_x[@<root ts>]:draft` (chat composer draft), `chcv_x:scheduled:<id>` (scheduled chat message) |
   | File, Slack List, canvas | `chcv_x/<file id>`; mail attachments keep `att_…` |
   | List | `chcv_x/<file id>` (Slack List), `linear:team:<id>`, `linear:view:<id>`, `linear:mine` |
   | Task | `chcv_x/<file id>/<item id>` (Slack List item), or a Linear identifier such as `ENG-123` (or its UUID) |
   | Document | `doc_…` (Avazal docs and synced canvases); a canvas can also be named by its `chcv_x/<file id>` |
   | Event | `cevt_…` |
   | Person | `cnt_…` (contact), or `chws_x@<member id>` (Slack member) |
   | Account | `chws_…` (Slack workspace), `macc_…` (mailbox) |
   | Trigger, run, run output, ask | `trg_…`, `arun_…`, `aart_…`, `aask_…` |

   Chat ids carry their conversation, so the run gate can tell where any call reads or writes without a lookup (`placeOf` in `packages/schema/src/public/ids.ts`), and no operation asks for `conversationId` + `fileId` + `itemId` separately. Every item also carries `url`: the Avazal link (`objectUrl`) for conversations, messages, lists, tasks, documents, events and runs, and the provider's link where Avazal has no page (Linear issues, Slack members).

2. **Common shape, typed provider extras.** Each item has `id`, `url`, `title`, `source` (`avazal`, `slack`, `gmail`, `google-calendar`, `google-drive`, `linear`, `github`, `contacts`), the concept's common fields, and an optional `provider` sub-object tagged by `source` that holds what only that source has (Slack List field values, Linear state/team/labels, Gmail labels, Slack channel topic). Filters take `source`, never a provider-named operation.

3. **Uniform verbs.** `list`, `get`, `create`, `update`, `delete`, and a real action only where no CRUD verb fits (`messages.send`, `documents.publish`, `triggers.run`). Toggles are update fields: `pinned`, `read`, `saved`, `done`, `archived`, `joined`, `open`, `enabled`, `sendAt`, `shared`.

4. **Shared sub-resources on any object.** `comments`, `reactions`, `links` and `shares` take a `target` id. Each source says what it supports; an unsupported target fails with `Unsupported` naming what is supported.

5. **Lists are pages.** Every `list` is paginated with `cursor`/`nextCursor` as today.

## Concepts

| Concept | Ops | What it is | Sources |
| --- | --- | --- | --- |
| `me` | get, update | You, and your profile, status, presence and do-not-disturb on each connected account | Avazal, Slack |
| `accounts` | list | Connected accounts: Slack workspaces, mailboxes (with send-as addresses), Google calendars (with which are shown), Linear, GitHub | all |
| `settings` | get, update | Avazal preferences in sections: `drafting`, `availability`, `calendars`, `assistant` | Avazal |
| `search` | query, resolve | Search everything; turn links into object summaries. GitHub branches and pull requests to link are a `types` filter | all |
| `inbox` | next | Long-poll for prompts addressed to the agent | Avazal |
| `conversations` | list, get, create, update | Channels, DMs and email threads. `get` returns the newest page of messages and any pending reply draft | Slack, mail |
| `messages` | list, get, create, update, delete, send | Chat messages and emails, including drafts, scheduled sends, saved-for-later and activity | Slack, mail |
| `reactions` | create, delete | Emoji reactions on any target that supports them | Slack |
| `emoji` | list | Custom emoji in an account | Slack |
| `comments` | list, create | Comments on tasks and documents; canvas comment threads via `thread` and `anchor` | Slack Lists, Linear, Slack canvases |
| `links` | list, create, update, delete | Relations between objects: task↔document, message↔issue, and a conversation's bookmarked URLs | Avazal, Slack |
| `shares` | get, update | Public link on a canvas, task or run output (`shared: true/false`) | Avazal |
| `notifications` | create | Remind someone about a message later (`at`), or send an in-app notice now (`template`). Undoable | Avazal |
| `files` | list, get, create, delete | Files shared in chat, email attachments, uploads to attach | Slack, mail |
| `people` | list, get, update | Contacts, workspace members, user groups and a conversation's members | contacts, Slack |
| `lists` | list, get, create | Task containers and their fields, statuses, labels and members | Slack Lists, Linear teams and views |
| `tasks` | list, get, create, update, delete | Tasks with common `title`, `done`, `status`, `assignees`, `due`, `priority`, `description`, plus Avazal's `work` block (linked branch or pull request, attached documents, complete-on-merge, archived) | Slack Lists, Linear |
| `documents` | list, get, create, update, delete, revisions, publish, save | Documents and folders, revisions, Slack canvas sync, and what runs saved (`kind`: page, images, report, file; `list` filters by `run` and `kind`). `save` is run-only | Avazal, Slack canvases, Drive |
| `events` | list, get, create, update, find_time | Calendar events and Slack huddles; RSVP; booking a meeting from a reply draft; free-time search | Google Calendar, Slack |
| `triggers` | list, get, create, update, delete, run, describe | Automations | Avazal |
| `runs` | create, update, ask, answer | Start an agent on an ask; a run reports, asks its person a question, and the person answers | Avazal |
| `asks` | list, update, reply | Asks addressed to you that nobody answered (owed), with claim, snooze, mark and tracking link; `reply` sends the reply Avazal drafted | Slack |

### Field conventions

- **`conversations.update`** takes `name`, `topic`, `purpose`, `archived`, `joined`, `open` (closing a DM), `read`, `addMembers`, `removeMembers`.
- **`messages.create`** posts to a `conversation`, replies in a `thread`, starts an email (`to`, `cc`, `bcc`, `subject`) or forwards (`forward: <message id>`). `draft: true` saves instead of sending. On a mail thread with no body, Avazal writes the draft. `sendAt` schedules it.
- **`messages.update`** takes `body`, `recipients`, `attachments`, `pinned`, `read` (read up to here, or unread from here), `saved` (`{state, remindAt}` or null), `done` (activity), `sendAt` (reschedule), `stale: false` (keep a stale draft).
- **`messages.delete`** deletes a posted message, discards a draft, or cancels a scheduled send.
- **`messages.send`** sends a draft or a scheduled message now.
- **`messages.list`** filters: `conversation`, `thread`, `state` (`sent`, `draft`, `scheduled`), `mine`, `pinned`, `saved`, `following`, `activity`, `query` with `from`/`after`/`before`/`has`/`sort`.
- **`tasks.update`** takes `title`, `done`, `status`, `assignees`, `due`, `priority`, `description`, `labels`, `fields` (source-native values by field id, for Slack custom columns), `archived`, `development` (url, `{pullId}`, or null), `completeOnMerge`.
- **`tasks.create`** takes `list`, the common fields, `fields`, and `about` (the message it came from, linked and undoable).
- **`documents.get`** takes `revisionId`, `context`, `refresh` (pull a canvas from Slack). It includes canvas publish state.
- **`documents.update`** takes `markdown`, `name`, `parentId`, `restore` (a revision id), with the existing version guards. On a canvas it saves the draft; `resolve: true` resolves a conflict.

## Old → new mapping

All 183 current operations. "field" means a field on the named operation.

| Old | New |
| --- | --- |
| me_get | me.get |
| inbox_next | inbox.next |
| search_query | search.query |
| refs_resolve | search.resolve |
| threads_list | conversations.list (`source: mail`, `tab`, `folder`) |
| threads_get | conversations.get (mail thread with messages and reply draft) |
| threads_update | conversations.update (`archived`, `read`) |
| threads_draft_reply | messages.create (`conversation: mthr_`, `draft: true`, no body) |
| threads_save_draft | messages.update (`mdrf_`) |
| threads_discard_draft | messages.delete (`mdrf_`) |
| threads_keep_draft | messages.update (`stale: false`) |
| threads_reply | messages.create (`conversation: mthr_`) or messages.send (`mdrf_`) |
| threads_forward | messages.create (`forward`, `draft: true`) |
| drafts_list | messages.list (`state: draft`) |
| drafts_get | messages.get (`mcmp_`) |
| drafts_create | messages.create (`to`, `subject`, `draft: true`) |
| drafts_update | messages.update (`mcmp_`) |
| drafts_delete | messages.delete (`mcmp_`) |
| drafts_send | messages.send (`mcmp_`, `sendAt`) |
| outbox_list | messages.list (`state: scheduled`) |
| outbox_cancel | messages.delete (scheduled id) |
| outbox_reschedule | messages.update (`sendAt`) |
| outbox_send_now | messages.send (scheduled id) |
| attachments_upload | files.create |
| attachments_get | files.get (`<message id>#<index>`) |
| attachments_delete | files.delete |
| mailboxes_list | accounts.list (`source: mail`) |
| mailboxes_senders | accounts.list (mailbox `provider.sendAs`) |
| drafting_get | settings.get (`drafting`) |
| drafting_update | settings.update (`drafting`) |
| workspaces_list | accounts.list (`source: slack`) |
| workspaces_emoji | emoji.list |
| conversations_list | conversations.list |
| conversations_get | conversations.get |
| conversations_browse | conversations.list (`membership: all`, `query`) |
| conversations_members | people.list (`conversation`) |
| conversations_link | `url` on conversations.get and messages.get |
| conversations_create | conversations.create |
| conversations_update | conversations.update (`name`, `topic`, `purpose`) |
| conversations_join | conversations.update (`joined: true`) |
| conversations_leave | conversations.update (`joined: false`) |
| conversations_archive | conversations.update (`archived: true`) |
| conversations_unarchive | conversations.update (`archived: false`) |
| conversations_close | conversations.update (`open: false`) |
| conversations_invite | conversations.update (`addMembers`) |
| conversations_remove_member | conversations.update (`removeMembers`) |
| conversations_open_dm | conversations.create (`members`) |
| messages_list | messages.list (`conversation`) |
| messages_get | messages.get |
| messages_replies | messages.list (`thread`) |
| messages_search | messages.list (`query` and filters) |
| messages_send | messages.create |
| messages_draft | messages.create (`draft: true`) |
| messages_edit | messages.update (`body`) |
| messages_react | reactions.create |
| messages_unreact | reactions.delete |
| messages_delete | messages.delete |
| messages_pin | messages.update (`pinned: true`) |
| messages_unpin | messages.update (`pinned: false`) |
| messages_forward | messages.create (`forward`) |
| messages_mark_read | messages.update (`read: true`) |
| messages_mark_unread | messages.update (`read: false`) |
| messages_schedule | messages.create (`sendAt`) |
| messages_unschedule | messages.delete (scheduled id) |
| messages_drafts | messages.list (`state: draft`, `source: slack`) |
| messages_discard_draft | messages.delete (draft id) |
| messages_scheduled | messages.list (`state: scheduled`, `source: slack`) |
| messages_sent | messages.list (`state: sent`, `mine: true`) |
| messages_threads | messages.list (`following: true`) |
| later_list | messages.list (`saved`) |
| later_save | messages.update (`saved`) |
| later_remove | messages.update (`saved: null`) |
| activity_list | messages.list (`activity`) |
| activity_done | messages.update (`done: true`) |
| activity_undone | messages.update (`done: false`) |
| files_list | files.list |
| pins_list | messages.list (`conversation`, `pinned: true`) |
| bookmarks_list | links.list (`from: conversation`) |
| bookmarks_add | links.create (`from: conversation`, `url`, `title`, `emoji`) |
| bookmarks_update | links.update |
| bookmarks_remove | links.delete |
| huddles_list | events.list (`source: slack`) |
| people_list | people.list (`account`, `query`) |
| people_get | people.get |
| usergroups_list | people.list (`groups: true`) |
| profile_set_status | me.update (`account`, `status`) |
| profile_set_dnd | me.update (`account`, `dnd`) |
| profile_set_presence | me.update (`account`, `presence`) |
| profile_update | me.update (`account`, `profile`) |
| lists_list | lists.list (`source: slack`) |
| lists_get | lists.get, then tasks.list (`list`) |
| lists_item | tasks.get |
| lists_create | lists.create |
| lists_item_create | tasks.create |
| lists_item_update | tasks.update (`fields` or a common field) |
| lists_item_delete | tasks.delete |
| lists_item_comments | comments.list (`target: tsk_`) |
| lists_item_comment | comments.create (`target: tsk_`) |
| todos_mine | tasks.list (`assignee: me`, `done`) |
| todos_complete | tasks.update (`done`) |
| todos_assign | tasks.update (`assignees`) |
| canvases_list | documents.list (`source: slack`, `conversation`) |
| canvases_get | documents.get (`doc_F…` or canvas link) |
| canvases_create | documents.create (`conversation`) |
| canvases_comments | comments.list (`target: doc_`) |
| canvases_thread | comments.list (`target`, `thread`) |
| canvases_comment | comments.create (`target`, `anchor`) |
| canvases_reply | comments.create (`target`, `thread`) |
| events_list | events.list |
| events_get | events.get |
| events_respond | events.update (`response`) |
| calendars_list | accounts.list (calendars with `shown`) |
| calendars_select | settings.update (`calendars`) |
| availability_get | settings.get (`availability`) |
| availability_update | settings.update (`availability`) |
| availability_find | events.find_time |
| meetings_get | events.get (`mdrf_` reply draft id) |
| meetings_book | events.create (`draft`, `attendees`, `force`) |
| contacts_list | people.list (`source: contacts`) |
| contacts_search | people.list (`source: contacts`, `query`) |
| contacts_get | people.get |
| contacts_update | people.update (`pinned`, `hidden`, `name`) |
| documents_list | documents.list |
| documents_get | documents.get |
| documents_context | documents.get (`context: true`) |
| documents_create | documents.create |
| documents_update | documents.update (`markdown`) |
| documents_move | documents.update (`parentId`, `name`) |
| documents_delete | documents.delete |
| documents_history | documents.revisions |
| documents_revision | documents.get (`revisionId`) |
| documents_restore | documents.update (`restore`) |
| documents_draft | documents.update (canvas) |
| documents_resolve | documents.update (`resolve: true`) |
| documents_publish | documents.publish |
| documents_operation | documents.get (publish state) |
| documents_refresh | documents.get (`refresh: true`) |
| work_get | tasks.get (`work`) |
| work_complete | tasks.update (`done`) |
| work_archive | tasks.update (`archived`) |
| work_merge_rule | tasks.update (`completeOnMerge`) |
| work_candidates | search.query (`types: [branch, pull_request]`) |
| work_link | tasks.update (`development: url`) |
| work_choose_pull | tasks.update (`development: {pullId}`) |
| work_unlink | tasks.update (`development: null`) |
| work_attach | links.create (task → document) |
| work_detach | links.delete |
| linear_status | accounts.list (`source: linear`) |
| linear_teams | lists.list (`source: linear`); lists.get for states, labels, members |
| linear_views | lists.list (`source: linear`) |
| linear_issues | tasks.list (`list`, or `assignee: me`) |
| linear_issue | tasks.get |
| linear_create | tasks.create (`list: lst_linear-team-…`) |
| linear_update | tasks.update |
| linear_comments | comments.list |
| linear_comment | comments.create |
| shares_get | shares.get |
| shares_enable | shares.update (`shared: true`) |
| shares_disable | shares.update (`shared: false`) |
| runs_report | runs.update |
| runs_artifact | documents.save |
| runs_ask | runs.ask |
| asks_decide | runs.answer (person only) |
| tasks_create | tasks.create (`about`) |
| reminders_set | notifications.create (`at`) |
| notices_send | notifications.create (`template`) |
| links_add | links.create |
| owed_list | asks.list |
| owed_mark | asks.update (`mark`, `until`) |
| tracking_claim | asks.update (`claimed`) |
| tracking_start | runs.create (`ask`, `agent`) |
| tracking_link | asks.update (`link`) |
| tracking_send | asks.reply |
| settings_update | settings.update (`assistant`) |
| triggers_list | triggers.list |
| triggers_get | triggers.get |
| triggers_describe | triggers.describe |
| triggers_create | triggers.create |
| triggers_pause | triggers.update (`enabled: false`) |
| triggers_update | triggers.update |
| triggers_remove | triggers.delete |
| triggers_run_now | triggers.run |
| triggers_set_enabled | triggers.update (`enabled`) |

Nothing the app can do through today's API is lost. Two operations disappear without a direct replacement because their data moves onto other results: `conversations_link` (every conversation and message carries `url`) and `documents_operation` (publish state is on `documents.get`).

## Scopes

Scopes name concepts, not providers. `linear:*` folds into `tasks:*`, `chat:*` and `mail:*` into `messages:*`, `calendar:*` into `events:*`, `contacts:*` into `people:*`.

| Scope | Grants |
| --- | --- |
| `messages:read` | conversations, messages, files, emoji, inbox |
| `messages:write` | drafts, read state, pins, saved, activity, channel changes, uploads |
| `messages:send` | anything that sends: posting, replying, sending drafts and scheduled mail |
| `tasks:read` / `tasks:write` | lists, tasks |
| `documents:read` / `documents:write` | documents, revisions, canvas publish |
| `events:read` / `events:write` | events, RSVP, booking, free time |
| `people:read` / `people:write` | people, contacts, your own profile and status |
| `automations:read` / `automations:write` | triggers, asks, starting runs, notifications |
| `settings:read` / `settings:write` | settings |
| `search:read` | search |

- `me.get` and `accounts.list` need only a valid credential. The run tools (`runs.update`, `runs.ask`, `documents.save`) need only a run credential, as today. `runs.answer` stays person-only.
- Shared sub-resources (`comments`, `reactions`, `links`, `shares`) require the target concept's scope: read for `list`/`get`, write for the rest. The catalog annotates them with a `target` scope and the handler checks the resolved concept through one `requireScope` helper.
- `messages.create` is annotated `messages:write`. It also requires `messages:send` unless it only saves a draft. Same `requireScope` helper.
- The scope picker keeps its areas: Messages (Read, Draft, Send), Tasks, Documents, Events, People, Automations, Settings, Search.
- A migration maps stored API-key and agent-identity permissions: `mail:*`→`messages:*`; `chat:read`→`messages:read`, `tasks:read`, `people:read`, `automations:read`; `chat:write`→`messages:write`, `messages:send`, `tasks:write`, `people:write`, `automations:write`, `settings:write`; `calendar:*`→`events:*`; `contacts:*`→`people:*`; `linear:*`→`tasks:*`. `packages/access` maps the new scopes to view, reply and manage levels on the same object types. Slack bot scopes such as `chat:write.customize` are a separate namespace and stay as they are.
- Risk and ask-first stay per operation at the highest level the operation can reach: `messages.create` is outward; `triggers.update` is ask-first, as `set_enabled` was. An operation may name an `inAppWhen` input field: `messages.create` with `draft: true` runs as in-app, so a trigger run can still draft without asking. Likewise an `askFirstWhen` field: `settings.update` asks first only when it changes `assistant`, as the old assistant `settings_update` did, while drafting, availability and calendar changes go straight through as before.
- `tasks.create` and `links.create` are outward, because they can create an issue or a Slack bookmark other people see. A run asks before creating one.
- Email attachments are uploaded with `files.create`, which returns an `att_…` id; `messages.create` and `messages.update` take `attachments: [{ id, name }]` and the server resolves the stored file.

## Implementation shape

- `packages/schema/src/public/<concept>.ts`, one file per concept, each with a `Public<Concept>Api` group built with `rpc` / `rpcList`. Every operation can fail with `InvalidId`, `Unsupported` and `ScopeRequired`. The common item schemas (`PublicTask`, `PublicConversation`, `PublicMessage`, …) carry an `identifier`, so the spec and each MCP tool reference one copy, and start with the shared `ItemFields` (`id`, `url`, `source`).
- `apps/server/src/public/handlers/<concept>.ts` holds the concept's logic once. It parses ids with `expectTarget` / `expectPrefix` and hands each source to a provider adapter in `apps/server/src/public/<concept>/` (for tasks: Slack Lists and Linear behind one `TaskProvider`; for messages: Slack and mail). Adapters call the dashboard API in-process through `delegate`, so the public API keeps every rule, side effect and error the app has. No provider logic moves and no handler branches on provider outside its adapter lookup.
- MCP resource templates come from the concepts' `get` operations: `avazal://<concept>/{id}`.
