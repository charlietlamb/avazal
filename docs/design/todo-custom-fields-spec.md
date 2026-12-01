# Todo custom fields spec

Source of truth: Paper file "Avazal board" (`01M8467GC75AMRA6EBX6K3PDKH`), page **"Todo · Custom fields"** (`p-6-0`): https://app.paper.design/file/01M8467GC75AMRA6EBX6K3PDKH/p-6-0. When a decision changes, the board changes first, then this spec, then the code. Boards are built from the Todo sheet pieces on "Final · Tasks" (`p-4-2`) and match the app's current values; read them with `get_jsx` / `get_computed_styles`, never from screenshots.

Users want to add columns to a Todo list, choose per column whether it syncs to Slack or stays in Avazal, show a column only in some views, and see which agent picked an item up. This spec covers all four. Slack evidence for column writes is in [`../plans/slack-browser-evidence.md`](../plans/slack-browser-evidence.md) ("List columns on an existing list", 1 December 2026).

## Page layout

Every board is 1440 × 900, 1600px apart; rows are 1500px apart. Each row has a title artboard (1440 wide, `#000`) 200px above it, styled like "Final · Tasks". The page title artboard "Custom fields" (`1F75-0`) sits at y 1500.

| Row | Title | y | Boards, left to right |
|---|---|---|---|
| 01 · Adding a field | `1F6Z-0` | 2100 | `197B-0` 01.1 Add from the header · `19IM-0` 01.2 Name, views and Slack sync · `18W6-0` 01.3 Field added, only in Avazal · `19U2-0` 01.4 Add from Display · `1EJM-0` 01.2 light |
| 02 · Where a field shows | `1F70-0` | 3600 | `1C37-0` 02.1 Show in, pick views |
| 03 · Avazal or Slack | `1F71-0` | 5100 | `1A3K-0` 03.1 The Avazal mark, hovered |
| 04 · Field settings and Slack sync | `1F72-0` | 6600 | `1ARP-0` 04.1 Field menu · `1B17-0` 04.2 Sync to Slack, confirm · `1BAP-0` 04.3 Copying values · `1BK7-0` 04.4 Some values didn't copy · `1BTP-0` 04.5 Delete field · `1FJM-2` 04.6 Change type, not the list owner |
| 05 · Browser and Linear | `1F73-0` | 8100 | `1CCU-0` 05.1 Browser, no desktop session · `1CMH-0` 05.2 Linear list, stored in Avazal |
| 06 · Agent | `1F74-0` | 9600 | `18J7-0` 06.1 Agent column, every state · `1AEG-0` 06.2 Item pane · `1D20-0` 06.3 Board by agent state · `1DD0-0` 06.4 List by agent · `1DO0-0` 06.5 Filter by agent · `1E5K-0` 06.1 light · `1ETN-0` 06.2 light |
| 07 · States | `1FJE-0` | 11100 | `1F9O-0` 07.1 Couldn't add the field |

Rules every board carries:

- A Slack column has no mark. A field Slack can't see carries one 10px mark after its name (header, Display chip, pane label). Hover says "Only in Avazal". No colour, no badge.
- Amber `#E8B862` (light `#B45309`) only for an agent that needs a person. Failed is neutral grey, never red.
- No explainer copy in the UI except where a control is disabled; then one sentence says why (01.2 browser, 05.1, 05.2).

## Decisions

1. **A field belongs to the list, never to a view.** Everyone with the list sees the same fields. Views decide only visibility and order. Same model as Slack, Linear, Attio list attributes and Notion properties.
2. **Storage is an attribute of the field: `origin: "source" | "avazal" | "derived"`.** Changed from the proposed `slack | avazal | linear | derived`: the provider is already on `TaskSourceRef`, so naming it again per field allows impossible states (a `linear` field on a Slack list) and makes every future provider touch every switch. `source` = the list's own provider stores it. `avazal` = Avazal stores it on `work_item`. `derived` = computed, read-only (Agent).
3. **Show in** chooses views at creation. "All views" (default) means visible in every current and future view. Picking views means visible there and hidden in every other and future view. Anyone can change it later from Display (02.1 copy: "Hidden in the other views. Anyone can show it there from Display.").
4. **Sync to Slack is a choice at creation, desktop app only.** `lists.columns.*` is session-only; the public API can't add a column to an existing list. In the browser, or for an unproven type, the toggle is off and disabled with one reason line (05.1 browser; 01.2 unproven type: "Text fields only, for now"), and the field is created in Avazal.
5. **An Avazal field can later sync to Slack** from its menu (04.1 → 04.2). One way, explicit, idempotent: create the Slack column, copy every value, then flip the field to `source`. Until every value is copied, the field stays in Avazal (04.4: "Estimate stays in Avazal until they do"). There is no Slack → Avazal move; to take a field out of Slack, delete the column.
6. **Linear lists store every added field in Avazal.** Linear has no custom fields. The form shows "Stored · In Avazal" instead of the toggle (05.2).
7. **Agent is a built-in derived field**, added from the type picker's "From Avazal" group (01.1). Read-only, filterable (Agent, Agent state) and groupable. The assignee stays the accountable person; the agent shows "via <person>" when someone handed it over. Like Linear's delegate beside a human assignee.
8. **Agent never syncs to Slack in v1.** A derived value would need Avazal to rewrite a Slack cell on every state change (edit noise attributed to the app, rate limits), and a Slack People cell can't be relied on: Slack's people picker excludes bots, and whether user cells accept bot ids is unverified. If Agent ever reaches Slack it is a one-way select or text mirror, never a People cell until a live bot-id write passes. See open question 1.
9. **Field types for Avazal fields**: Text, Number, Select, Multi-select, Person, Date, Checkbox, Link, Email, Rating (01.1). Sync to Slack is offered per type only once that type's live probe passes (Slack contract).

## Data model

### Schema (`packages/schema/src/tasks/tasks.ts`)

```ts
export const FieldOrigin = Schema.Literal("source", "avazal", "derived");

export const TaskField = Schema.Struct({
  id, name, type, role, editable, system,
  origin: FieldOrigin,
  sync: Schema.NullOr(FieldSync),
});

export const FieldSync = Schema.Struct({
  state: Schema.Literal("copying", "partial"),
  done: Schema.NonNegativeInt,
  total: Schema.NonNegativeInt,
});
```

- `FieldType` gains `Schema.TaggedStruct("Agent", {})`; `FieldValue` gains `Schema.TaggedStruct("Agent", { pick: AgentPick })`.
- `AgentPick = { agent: { id, name, kind: HarnessId | "linear" | "slack-app", avatar }, via: NullOr(memberId), state: AgentState, link: NullOr({ kind: "run" | "pull" | "session", url }), since: DateTimeUtc }`.
- `AgentState = "working" | "needs_you" | "pr_open" | "merged" | "done" | "failed"`. No pick = `Empty`, shown as "No agent" when grouped.
- Avazal field ids are `avz:<uuid>` so they never collide with Slack `Col…` ids and route by prefix as a cheap check behind `origin`.
- `TaskView` (per-user overrides) is unchanged: `hidden`, `widths` and `frozen` already key by field id and apply on top of shared visibility.
- `NewListField` is reused as the create payload plus `showIn: "all" | NonEmptyArray<viewId>` and `sync: boolean`.

### Tables (one additive migration, `packages/db/drizzle/0129_todo_fields.sql`)

| Table | Columns | Keys |
|---|---|---|
| `todo_field` | `id uuid`, `organization_id`, `source_provider`, `source_workspace_id`, `source_list_id`, `definition sealed` (name, `FieldType`), `default_visible bool`, `after_field_id text null`, `slack_column_id text null`, `sync jsonb null` (`FieldSync` + failed row ids), `created_by_user_id`, `created_at`, `updated_at` | unique `(id, organization_id)`; index on source columns |
| `todo_field_value` | `field_id`, `work_item_id`, `organization_id`, `value sealed` (`FieldValue`), `updated_by_user_id`, `updated_at` | PK `(field_id, work_item_id)`; `sameTenant` → `todo_field(id, organization_id)` and → `work_item(id, organization_id)` (`work_item_tenant_unique`) |
| `todo_view_field` | `field_id`, `view_id`, `organization_id`, `visible bool` | PK `(field_id, view_id)`; `sameTenant` → `todo_field` |
| `work_item_agent_run` | `work_item_id`, `run_id`, `organization_id`, `linked_by` (`oneOf`: `started_from_item`, `accepted_suggestion`, `manual`), `linked_at` | PK `(work_item_id, run_id)`; `sameTenant` → `work_item` and → `agent_runs` |

- Names, choice labels and values are user content, so they are `sealed`, like `chat_task_views.view`. Filtering and sorting already run on the client over the whole source, so nothing needs server-side indexing on values.
- Position: `after_field_id` anchors the field after another field (null = end). Anchors survive Slack reorders, and there is no column reorder UI yet.
- `work_item_agent_run` is a link table, not a nullable FK on `agent_runs`, because `sameTenant` cascades on delete: deleting a work item must not delete runs. `agent_runs` has a text `id` primary key and no `(id, organization_id)` unique today, so the migration adds `agent_runs_tenant_unique` first for the composite FK to target.
- `work_item.source_provider` is hard-coded `"slack"` in `apps/server/src/routes/work-items-store.ts` (`attach`, line 122, and the read filter, line 28). It must take the source's provider so Linear rows get work items.
- No row is dropped or rewritten, so neither `data-loss.json` nor `breaking.json` needs an entry.

### Services (Effect, `Context.Tag` + `Layer`, one `Effect.withSpan` per method)

| Service | Owns |
|---|---|
| `TodoFields` | create, rename, update type/options, delete, set view visibility, list for a source. Fails with `FieldNotFound`, `FieldNameTaken`, `FieldTypeLocked` (type change on a field with values). |
| `TodoFieldValues` | read values for a set of work items, write one value (`valueFits` checked), bulk read for sync. |
| `TodoFieldMerge` | pure: merges Avazal fields, shared view visibility and values into a `TaskSource`, the way `attach` merges work. Called beside `attachWork` in `apps/server/src/routes/chat/surfaces.ts`. |
| `AgentPicks` | derives `AgentPick` per work item from the signals below. Pure ranking function plus a thin reader. |
| `SlackFieldSync` | the convert job: column create via the desktop bridge, read-back, view visibility, backfill, flip. Fails with `SlackSyncUnavailable { reason: "no_desktop_session" \| "type_unproven" \| "linear_source" }` and `SlackColumnNotFound`. |

## API

All under the existing list routes in `packages/schema/src/api/chat/surfaces.ts` (`/v1/chat/conversations/:conversationId/lists/:fileId…`).

| Method | Path | Body → result | Boards |
|---|---|---|---|
| POST | `…/fields` | `{ name, kind, multi, options, showIn, sync }` → `TaskField` | 01.1–01.4, 05.2 |
| PATCH | `…/fields/:fieldId` | `{ name?, type?, defaultVisible? }` → `TaskField` | 04.1 |
| DELETE | `…/fields/:fieldId` | → `204` | 04.5 |
| PUT | `…/fields/:fieldId/views` | `{ views: [{ viewId, visible }] }` → `TaskField` | 02.1, 01.4 |
| POST | `…/fields/:fieldId/slack` | → `FieldSync` (starts or resumes the copy) | 04.2–04.4 |

- Values keep the existing `PATCH …/items/:itemId` with `TaskValueUpdate { fieldId, value }`. The server routes by `origin`: `source` → provider write as today, `avazal` → `TodoFieldValues`, `derived` → `400 FieldReadOnly`.
- `GET …/lists/:fileId` returns the merged fields with `origin` and `sync`, so the client never stitches sources.
- Public API (`docs/design/public-api-model.md`): `lists.get` returns fields with `origin`; `tasks.update.fields` accepts `avz:` ids. Field create/delete stay app-only in v1.
- Linear lists: the same routes on the Linear list path from `docs/design/todo-linear-plan.md`, with `sync` always rejected (`linear_source`).

## Client

Field writes go through the existing `save(taskId, fieldId, value)`; the new mutations use the shared optimistic update and undo helpers from #1052. "Added Estimate · Undo" (01.3) is undo of create.

### Every `FieldKind` switch or record to touch

Adding `Agent` to `FieldType` breaks compilation of every total `Record<FieldKind, …>`. Those are safe. The risk is the partial records and `_tag` switches with a default branch, which compile and silently render nothing. Convert each partial one to a total `Record` (or `Match.exhaustive`) in PR 1.

| File | Shape | Change |
|---|---|---|
| `packages/schema/src/tasks/tasks.ts` `VALUE_FOR` | total | `Agent: "Agent"` |
| `apps/web/src/components/tasks/cells/field-view.tsx` `VIEWS` | total | Agent chip: avatar, name, state mark |
| `apps/web/src/components/tasks/cells/editors/field-editors.ts` | total | Agent → read-only (no editor) |
| `apps/web/src/tasks/views/sheet-lanes.ts` `LANE_WIDTH` | total | Agent 184 |
| `apps/web/src/tasks/filters/field-keys.ts` `KEYS` | total | Agent → agent id and state keys |
| `apps/web/src/tasks/views/group-value.ts` `VALUES` | **partial** | make total; Agent groups by agent and by state |
| `apps/web/src/components/tasks/cells/field-cell.tsx` `HINTS` | **partial** | make total |
| `apps/web/src/tasks/cells/value-input.ts`, `apps/web/src/tasks/new-item/item-draft.ts`, `apps/web/src/tasks/views/view-edits.ts` | `FieldKind` lists | exclude Agent from inputs and drafts |
| `apps/web/src/tasks/cells/shown-value.ts`, `tasks/views/{sort-label,board-lanes,lane-key,list-lanes}.ts`, `tasks/filters/{filter-choices,task-filter-fields}.ts`, `components/tasks/board/lane-lead.tsx`, `components/tasks/table/group-lead.tsx` | `_tag` switches | add Agent cases; remove `default` branches |
| `components/tasks/pane/task-pane-fields.tsx`, `components/tasks/new-item/item-pills.tsx`, `components/tasks/cells/editors/{choice-editor,person-editor,use-cell-edit}.ts(x)` | `_tag` checks | Agent read-only in pane; never a pill |
| `apps/web/src/components/tasks/cells/field-icon.tsx` `LIST_FIELD_ICONS`, `apps/web/src/tasks/fields/list-field-types.ts`, `packages/slack/src/mapping/lists/list-schema.ts` `SLACK_TYPE` | `ListFieldKind` | unchanged; Agent is not a list field kind, it comes from "From Avazal" |

Guard: a type-level test in `packages/schema` asserting each field-kind table is `Record<FieldKind, …>`, and every `_tag` switch ends in a `satisfies never` branch instead of `default`.

### New UI

- Header `+` after the last column (01.1), "Add field" in Display → Properties (01.4) and in the item pane chip row (06.2). All three open the same `FieldTypeMenu`, extended with the "From Avazal" group and search, then the field form (01.2).
- The field form is one popover: name, Type, Show in, Sync to Slack (or Stored on Linear). Enter submits.
- The field menu (04.1): name and "Number · Only in Avazal" header, Rename, Edit field, Sort, Hide in <view>, Sync to Slack… (Avazal fields on desktop only), Delete field.
- The item pane honours shared visibility for Avazal fields, and lists hidden ones under the chip row's "Add field" menu as "Show <name>". It still ignores per-user `hidden`, as today.
- Copy progress is a bottom toast with count and bar (04.3); partial failure keeps the toast with Retry (04.4). Cells of a copying field are read-only.

## Slack contract and fakes

From `slack-browser-evidence.md`, column writes on an existing list exist only as session-only web methods; the public `slackLists.*` API has no column writes, so every column write goes through the desktop bridge. Arguments are snake_cased and objects are JSON-stringified.

| Method | Arguments | Proof | Use here |
|---|---|---|---|
| `lists.columns.create` | `list_id`, `view_id`, `name`, `type`, `options?`, `position?`; returns `{ list }`, the new column is found in `list_metadata.schema` | live, `text` only (29 Oct) | create-with-sync, convert |
| `lists.columns.update` | `list_id`, `key`, `name?`, `type?`, `options`, `backfill_missing_cells_with_default` | client bundle | rename / edit choices of a Slack field (open question 4) |
| `lists.columns.delete` | `list_id`, `key` | client bundle | delete a Slack field (open question 4) |
| `lists.columns.revert` | `list_id`, `id` | client bundle | not used in v1 |
| `lists.views.update` | `column={key, position}` or `{key, visible}`, or the full `columns[]` Avazal already sends | `columns[]` live; single `column` code | order, visibility, width |

Default `options` per type (client bundle; only `text` is live-proven): text `{format:"text"}`, number `{precision:0}`, select `{format:"single_select", choices:[{label,value,color}]}`, date `{format:"single", date_format:"default"}`, user/channel `{format:"single_entity", show_member_name:true}`, rating `{emoji:":star:", max:5}`. Sync ships by proof level, in this order: text (phase 5), then select/multi-select, number, date, checkbox, people. Each type is added to `PROVEN_SLACK_COLUMN_TYPES` only after one live create, schema reread and delete on the disposable list `F0CD6C1JAF4`.

Slack's own rules Avazal mirrors rather than discovers by error: only the list owner can change a column's type, and the primary column's type never changes. For a Slack field, Change type is disabled with Slack's reason ("Only the list owner can change field types", 04.6; "This field type cannot be changed" for the primary column). Without the desktop app, Slack fields are read-only in their settings (cell edits still go through the public API); the menu keeps Rename, Edit field and Delete disabled with the 05.1 reason.

Convert job, step by step, each safe to repeat:

1. Desktop bridge command `CreateListColumn { fileId, viewId, name, type, options }` beside `WriteListView` in `apps/desktop/src/main/slack/bridge/list-handlers.ts`. Before creating, read the schema and record the existing column keys. Names aren't unique in Slack, so a same-name column is never reused by name alone: reuse only a key already stored in `todo_field.slack_column_id`.
2. `create` returns the whole list, not the column. Reread `list_metadata.schema` (`files.info`) and take the column whose key wasn't in the step 1 snapshot and whose name and type match; if several match (a concurrent create), take the last, as Slack's client does. Store its key in `todo_field.slack_column_id` before any other step. If create succeeds but the reread fails, record `sync.step = "created_unread"` and retry only the reread; never create again from this state, so a flaky reread can't leave duplicate columns. After three failed rereads the field stays in Avazal and 04.4 shows Retry.
3. For each Slack view, write visibility from `todo_view_field` with the existing `WriteListView` `columns[]`.
4. Backfill with `slackLists.items.update` through the existing item update path, in fixed-size chunks. Today `updateTask` sends one cell per call and the repo has no batch limit; the chunk size (100 proposed) is unverified and the contract test probes it before the job relies on it. Record `done/total` and failed row ids in `todo_field.sync`.
5. When every value is copied, in one transaction: set origin to `source`, delete `todo_field_value` rows and `todo_field`. The next list read returns the Slack column with the same position and visibility.

Create-with-sync runs steps 1–3 with no backfill. If step 1 fails the field is created in Avazal and the toast says so.

Fakes (strict, like #1024): `apps/desktop/src/main/slack/slack-fake.ts` gains `lists.columns.create` that rejects a missing `view_id`, non-JSON or camelCase `options`, an unknown `type` (`invalid_column_type`), and a column past a configured maximum (`over_column_maximum`; Slack's real limit is unverified); returns `{ list }` without an id. The server Slack fake (`packages/fakes/src/slack/methods/surfaces.ts`) today checks only `row_id` and that a value key is present; it gains rejection of unknown column ids, a cell type that doesn't match its column, and more cells than the configured chunk size. `packages/contract/src/slack-lists.contract.test.ts` gains the column create/read-back case, live-gated like the others.

Fakes also cover: a create whose reread fails (job resumes at reread, no second create), two same-name columns in the schema (the snapshot diff picks the new key), and a type change from a non-owner (`lists.columns.update` rejected; the UI never sends it).

## Agent signals

Highest wins; the pane's "History · 2 agents" (06.2) lists the rest.

| Rank | Signal | Gives | Freshness |
|---|---|---|---|
| 1 | Avazal agent run linked in `work_item_agent_run` | harness, requester as `via`, run state, run link | server state in the list response; live `agent-status` frames overlay while the tab is open, never stored |
| 2 | Linear delegate + latest `AgentSession` | agent user, assignee as `via`, session state, `externalUrls` | read with the Linear issue; needs `delegate` and `agentSessions` added to the Linear query |
| 3 | Slack People cell holding a `bot` or `app` member | agent identity, no state | list read |
| 4 | Bot/app reply in the item's thread | agent identity, state `working` until the thread goes quiet 24h | comments read; lowest because it's a mention, not a pickup |

State mapping: run `queued`/`working` → working; `needs_input` → needs_you; `review`/`done` → done; `failed`/`cancelled` → failed. Linear `pending`/`active` → working, `awaitingInput` → needs_you, `error`/`stale` → failed, `complete` → done. Then `work_development` overrides done: an open linked PR → pr_open, merged → merged. A run is linked only when started from the item, or when a development suggestion is accepted; no name matching.

## Permissions

- Anyone who can edit items in the list can add, rename, hide and show Avazal fields, matching Slack and Attio members with full access.
- Delete and type change: the field's creator or a Slack list owner, because both drop data for everyone. Type change only while the field is empty.
- Sync to Slack and any Slack column settings: need the desktop session. Type change on a Slack field: Slack list owner only, never the primary column; Avazal shows it disabled with Slack's reason (04.6).
- Agent is read-only for everyone.

## Migration and backfill

Additive only. Existing lists get no fields. Every Slack row already gets a `work_item` on read (`attach`, `onConflictDoNothing`); Linear rows start getting them once `source_provider` follows the source. `work_item_agent_run` starts empty: past runs aren't linked retroactively, because no reliable link exists.

## Tests

- Unit: the field-kind tables are total; `valueFits` for Agent; `TodoFieldMerge` (anchors, shared visibility with per-user `hidden` on top, deleted anchor falls to end); `AgentPicks` ranking table, one case per row and state; Show-in resolution for new views.
- Integration (`bun run test:integration`): routes create → value write → list read; delete cascades values; `sameTenant` rejects a cross-org work item; sync job resume after each step.
- Desktop: `CreateListColumn` against the strict fake, like `list-views.test.ts`.
- Slack Todo e2e (`bun run test:e2e`): add a field from each entry point; edit a cell and reload; Show in hides elsewhere; browser shows the disabled toggle; convert with one injected failure, then Retry; Agent column groups and filters.
- Cloud e2e screenshots, light and dark, for each board above, compared by eye with the Paper board.

## PRs

| # | Scope | Done when |
|---|---|---|
| 1 | Schema: `FieldOrigin`, `sync`, `Agent` type and value, partial records made total, guard test | typecheck, knip and tests pass; no UI change |
| 2 | Tables, migration, `TodoFields`, `TodoFieldValues`, `TodoFieldMerge`, routes; `work_item.source_provider` follows the source | integration tests pass; list read returns Avazal fields |
| 3 | Web: three entry points, field form (Avazal only), mark, field menu without Sync, Show in, delete, pane, failed add | e2e and screenshots match 01.x, 02.1, 03.1, 04.1, 04.5, 07.1 |
| 4 | Agent: link table writes, `AgentPicks`, Linear delegate read, cell, board, list, pane, filter, group | e2e and screenshots match 06.x |
| 5 | Slack: `CreateListColumn`, strict fakes, create-with-sync (text), convert job with progress, failure and Retry, browser state | contract test (live-gated) and e2e pass; matches 04.2–04.4, 05.1 |
| 6 | Linear lists: Avazal fields, "Stored · In Avazal" | e2e on the Linear fake matches 05.2 |
| 7+ | One PR per further Slack type after its probe | probe recorded in the evidence doc |

## Open questions for Charlie

1. Should Agent ever reach Slack? Recommendation: no in v1. Later, an opt-in one-way select or text mirror written by the Avazal app (safe with what's known); never a People column until bot ids are proven in user cells.
2. Delete rights: creator or list owner (proposed), or anyone who can edit?
3. Fields shown in picked views stay hidden in views created later. Confirm, or should new views show every field?
4. Rename and delete of Slack-origin columns from Avazal (desktop, `lists.columns.update`/`delete`, code-level evidence only): in this work or later?

## Gaps

- Mobbin was not available in this session; references are Linear (delegate beside assignee, agent sessions), Attio (list attributes, access rules) and Slack/Notion (field visibility per view), from current product docs.
- Only `text` columns are proven live in Slack; every other type's Sync is gated on a probe. `lists.columns.update`, `delete` and `revert` and the non-text option shapes come from Slack's client bundle only.
- Slack's people picker excludes bots; whether a user cell accepts a bot id is unverified, so signal 3 (bot in a People cell) only fires when Slack already holds one.
- The `slackLists.items.update` cell limit per call is unverified; the backfill chunk size waits on the contract probe.
- Whether a new Slack column appears in other saved views is unverified; step 3 writes every view explicitly.
- No column reorder UI exists; anchors are stored but only creation sets them.
- Linear list routes and Linear work items are not built yet (`todo-linear-plan.md`).
- Light boards exist for 01.2, 06.1 and 06.2 only.
- Live checks still owed on the disposable list `F0CD6C1JAF4` (from `slack-browser-evidence.md`):
  1. `lists.columns.create` for select, number, date, checkbox, user, then `files.info`: accepted types, stored `options`, new column `key` vs `id`.
  2. `lists.columns.update` with only `name`, then with changed `choices`; `lists.columns.delete`; record error codes.
  3. Whether a new column appears, and is visible, in a second saved view.
  4. `slackLists.items.update` with `column_id_to_create` on an OAuth token.
  5. A `user` cell set to a bot user id through `slackLists.items.update`.
  6. `lists.columns.create` with an OAuth token, expecting `not_allowed_token_type`.
- States (07): a failed create keeps the form open with "Couldn't add <name>" and Try again (07.1). An empty value is a blank cell. Agent comes in the list response, so it has no loading state of its own; a signal that fails to read is skipped, never shown as an error. Sheet-level empty, loading and error boards are the Todo sheet's existing ones.
