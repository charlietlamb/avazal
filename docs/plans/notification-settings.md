# Notification settings and todo notices

Status: proposed. Boards are in Paper "Charlie 2", page "Settings · Notifications · sources and Slack overlap" (N1 page, N2 "While Slack is open" menu, N3 "Todo updates" menu, N4 the same settings as a table: one row per notification type with Desktop, In app and With Slack open checkboxes, on the contained `DataTable` look and the shared `Checkbox`). Once approved, `preferences-spec.md` changes next, then code.

## Problem

- Todo (Slack List) changes never notify. Lists only send `file_change`, which we turn into a refetch, and we store no rows, so we can't tell what changed or who changed it.
- People running Slack and Avazal together get every DM and mention twice.
- The only controls are a two-row Notifications dialog. `vipsWhilePaused` and `dndWhileOpen` are stored but nothing reads them.

## Product

The Notifications dialog becomes **Settings → Notifications** (Account group). The header bell and the account menu open it, and `?prefs=notifications` goes away.

| Card | Row | Control | Default |
|---|---|---|---|
| — | Desktop notifications | Switch | on |
| — | Default reminder time | Pill select | 9:00 AM |
| Slack | Direct messages | Switch | on |
| Slack | Mentions | Switch | on |
| Slack | Thread replies | Switch | on |
| Slack | While Slack is open | Let Slack notify / Notify in both | Let Slack notify |
| Todos | Todo updates | Assigned to me / Everything on my lists / Off | Assigned to me |
| Avazal | Urgent asks (`urgent`, SA S4) | Desktop, In app, Slack DM | Desktop on, In app on, Slack DM off |
| Avazal | Reminders | Switch | on |
| Avazal | Agents (`agent`, SA S4: a run asks, finishes or fails) | Desktop, In app, Slack DM | Desktop on, In app on, Slack DM on (SA S4 `slackDm`: on for `agent`) |
| Avazal | Mail needing a reply | Switch | on |

The shipped page is the N4 table (`docs/design/preferences-spec.md`). Board `47Y-2` in Paper `01M8J2HGVJV68BAQQCHM2VS245` (page `p-2-0`) adds a fifth column, "Slack DM", after "With Slack open", and puts "Urgent asks for me" first in the Avazal group. Slack DM is a checkbox on Urgent asks and Agents only, an em dash on every other row, and is read from `NOTICE_CHANNELS`.

Desktop notifications off greys out every row below it. Blocked keeps the existing `DialogFailure` look above the first card.

**While Slack is open.** When a Slack client is connected for you, Avazal skips the Slack-sourced banners (DMs, mentions, replies, keywords) and leaves them to Slack. Once Slack is closed, Avazal notifies as normal, so nothing is lost. The signal is your own `users.getPresence` with `connection_count > 0`, which only Slack returns for the calling user. The schema doesn't decode that field today.

**Todo updates.** Covers Slack Lists only, since Linear already notifies its assignees.

| Change | Assigned to me | Everything on my lists |
|---|---|---|
| You were assigned | ✓ | ✓ |
| A todo you're assigned to or created is completed, changes status or gets a comment | ✓ | ✓ |
| Any other row change on a list you can see | | ✓ |

Your own edits never notify. DND and the master switch apply. Copy: title "Priya assigned you", body "Fix sync retry · Launch checklist", and the notice opens the todo.

## Design (Effect)

One more producer and one settings struct. The rules stay in one pure module.

### Schema (`packages/schema`)

- `chat/notices/notice-settings.ts`: `NoticeSettings = Schema.Struct({ dms, mentions, threadReplies, reminders, agents, mail: Schema.Boolean, slackOverlap: Schema.Literal("slack", "both"), todos: Schema.Literal("assigned", "all", "off") })` plus `DEFAULT_NOTICE_SETTINGS`. The types come from the schema.
- `ChatPreferences` gets `notices: Schema.optionalWith(NoticeSettings, { default })`, so stored rows decode unchanged. Drop `vipsWhilePaused` and `dndWhileOpen`, and fold the existing `threadReplies` in.
- `NoticeReason` gets `"todo"`. A single `noticeSetting(reason)` map says which setting gates each reason. It is exhaustive, so adding a reason fails to compile until it is mapped.
- `ChatFeedEvent` gets `task.changed { fileId, rowId, change: Literal("assigned", "completed", "status", "commented"), actorId, assigneeIds }`.

### Rules (`packages/chat/src/domain/notices`)

- `notice-rules.ts`: `silent` adds `!allowed(settings, reason)` and the overlap check (`slackOverlap === "slack" && slackOpen && slackSourced(reason)`). The Slack-mirrored `followSlack` levels still apply first, so Avazal settings can only make things quieter, never louder.
- `todo-rules.ts`: `todoReason(facts, settings, me)` is pure, with a table-driven test covering every level and change.

### Todo changes (`packages/chat-sync`)

- New `chat_task_row` table: workspace, file, row, assignee ids, status option, done, comment count and row `updated_at`. It holds the minimum needed to diff, not the row content.
- In the `FetchFile` follow-up for list files, fetch the rows, run `taskChanges(before, after)` (pure domain function) and emit `TaskChanged` changes. `ChatStore.apply` writes the snapshot and appends `task.changed` in the same transaction as the other events. The first time a list is seen, it seeds the snapshot and emits nothing, so imports don't flood anyone.
- The actor is the `file_change` `user_id` (`editorId`, already decoded).

### Producers (`packages/chat/src/services`)

- `notice-steps.ts`: `messageNotices` already pages `eventsAfter`. It splits the page into upserts and `task.changed`, and hands the latter to a new `todoNotices` step. That means no new subscription, and the cursor and `Last-Event-ID` resume work as they do now.
- `NoticeReads.todos(viewer, events)` loads titles, list names and names in one query (same pattern as `notice-messages.ts`).
- New port `SlackClientPresence` (`Context.Tag`) with `isOpen(viewer): Effect<boolean>`. The Slack layer reads own presence through `Cache.make` with a 30-second TTL per viewer, to stay inside tier 3. A failure counts as not open (`Effect.orElseSucceed`), so an error never swallows a notice. It is read only when a Slack-sourced candidate exists, and each method gets one `Effect.withSpan`.
- `reminderNotices` filters on `reminders` and `agents`. The renderer-side mail alert reads `mail` (it moves server-side later, per `notifications.md` follow-ups).

### Web (`apps/web`)

- `/settings/notifications` with `NotificationsSection` on `SettingsSection`, `SettingsCard`, `Switch` and `OptionSelect look="pill"`. It reuses `DesktopNotificationsRow`, `ReminderTimeRow` and `NotificationsBlocked`, and extends `NotificationPrefsProvider` with `notices` and `setNotices` (optimistic `PUT /v1/chat/preferences`).
- Delete `NotificationsDialog` and the `prefs` search param, and point the bell and account-menu entries at the route. Add a `settings-sections.ts` entry.

## Order

1. Settings page and per-source switches, with the schema, rules and tests. This works on its own and immediately lets people turn off the doubles by hand.
2. "While Slack is open": decode `connection_count`, add the presence port and cache, and the rule.
3. Todo notices: the table and migration, the diff, `task.changed`, the producer, the rules and the Todos row.

## Verification

- Unit tests: the rules table (every reason × every setting × overlap), `taskChanges`, and `NoticeSettings` decoding of old preference rows.
- Integration tests against the Slack fake: editing a list row assigns Bob, Bob's `/v1/notices/events` stream gets one `todo` notice, Alice (the editor) gets none, and a second identical fetch emits nothing.
- E2E: the settings page in light and dark with screenshots, changes surviving a reload, and the bell opening the page.
- Real Slack: check that `connection_count` drops to 0 when the Slack desktop app quits and that Avazal's own API calls don't count as a connection. Step 2 ships only if this holds.

## Open questions

- Should "While Slack is open" also cover mobile? Slack's own mobile push already waits for desktop inactivity, so probably not.
- Should reminders respect DND? Unchanged from `notifications.md`.
