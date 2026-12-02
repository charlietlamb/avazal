# Todo custom fields spec

Source of truth: Paper file "Avazal board" (`01M8467GC75AMRA6EBX6K3PDKH`), page **"Todo · Custom fields"** (`p-6-0`): https://app.paper.design/file/01M8467GC75AMRA6EBX6K3PDKH/p-6-0. When a decision changes, the board changes first, then this spec, then the code. Boards are built from the Todo sheet pieces on "Final · Tasks" (`p-4-2`) and match the app's current values; read them with `get_jsx` / `get_computed_styles`, never from screenshots. Replaced boards move to "Tasks · superseded" (`p-2-2`).

Users want to add columns to a Todo list, choose per column whether it syncs to Slack or stays in Avazal, show a column only in some views, and see which agent picked an item up. This spec covers all four. Slack evidence for column writes is in [`../plans/slack-browser-evidence.md`](../plans/slack-browser-evidence.md) ("List columns on an existing list", 1 December 2026).

## Summary

**Build: started.** Charlie approved the boards on 1 December 2026; PRs follow the table in "PRs". Start with the overview board "00 · Custom fields: what we're building" (`1KNI-0`, light `1KQA-0`).

**Decided**

- A field belongs to the list; views only choose where it shows. A field limited to picked views stays hidden in views made later.
- Fields live in Avazal by default. Sync to Slack is desktop only and offered per type once that type's live check passes (text today). An Avazal field can move to Slack later, one way.
- Delete and type change: the field's creator or the list owner. Rename and delete of a Slack field ship in the first Slack PR; delete asks first.
- Agent is a field type, one per list. Its value is a claim on a real agent (captain, identity or harness connection) with project, run, the "via" person and a heartbeat. State comes only from activity, including Pending and Stale (30 minutes without activity). A manual pick wins until cleared. Assign records ownership, Inform queues context and only Start launches a run. The assignee stays human.
- An agent sets its own claim through Avazal's MCP or API, with its identity's key or the desktop's local MCP: `tasks_update` with `"me"` in the Agent field. That write is the claim and its heartbeat. It can claim only as itself, capped by its owner.
- Agent mirrors to Slack as a name-only single-select, written only when the agent changes and shown in Slack as the Avazal app; a Slack edit becomes a manual pick. A People column comes after live check 5.
- Hoplite links at project level only.
- No explainer copy in the UI; a disabled control explains itself on hover.
- The six Slack live checks run from a dev-only desktop action on the disposable list; type gates flip only from its report.

**v1 scope**: eleven field types; adding from the header, Display and the pane; Show in; the "Only in Avazal" mark; Avazal → Slack convert; Slack rename and delete; Linear lists stored in Avazal; the Agent field with claims from runs, agent self-claims over MCP and API, bot replies and manual picks, avatars, filter and group by harness, captain, project, state and "Delegated by me"; an agent's picture opens `/agents` filtered to it; the Agent Slack mirror; the live checks action.

**Future work**: linking from a Linear delegate and from a Slack People cell, with the unlinked card for matches that don't map (`1K4I-0`, now on the superseded page); Agent as a Slack People column (after check 5); waking the claimed agent on a field change; agents claiming ready items by filter; item dependencies; Insights by agent; Hoplite swarms once its API has them; moving a field from Slack back to Avazal; column reorder.

**Open questions**: none. Charlie's answers of 1 December 2026 are decisions 14–19.

## Page layout

Every board is 1440 × 900, 1600px apart; rows are 1500px apart. Each row has a title artboard (1440 wide, `#000`) 200px above it, styled like "Final · Tasks". The overview row sits at y 300 and the page title artboard "Custom fields" (`1F75-0`) at y 1500.

| Row | Title | y | Boards, left to right |
|---|---|---|---|
| 00 · Overview | — | 300 | `1KNI-0` 00 Custom fields: what we're building · `1KQA-0` 00 light |
| 01 · Adding a field | `1F6Z-0` | 2100 | `197B-0` 01.1 Add from the header (Agent in the type list) · `19IM-0` 01.2 Name, views and Slack sync · `18W6-0` 01.3 Field added, only in Avazal · `19U2-0` 01.4 Add from Display · `1EJM-0` 01.2 light · `1G54-0` 01.5 Agent field, Sync to Slack · `1GER-0` 01.5 light · `1JHQ-0` 01.1 light |
| 02 · Where a field shows | `1F70-0` | 3600 | `1C37-0` 02.1 Show in, pick views |
| 03 · Avazal or Slack | `1F71-0` | 5100 | `1A3K-0` 03.1 The Avazal mark, hovered |
| 04 · Field settings and Slack sync | `1F72-0` | 6600 | `1ARP-0` 04.1 Field menu · `1B17-0` 04.2 Sync to Slack, confirm · `1BAP-0` 04.3 Copying values · `1BK7-0` 04.4 Some values didn't copy · `1BTP-0` 04.5 Delete field · `1FJM-2` 04.6 Change type, not the list owner · `1H18-0` 04.7 Rename a Slack field · `1HM0-0` 04.8 Delete a Slack field |
| 05 · Browser and Linear | `1F73-0` | 8100 | `1CCU-0` 05.1 Browser, no desktop session · `1CMH-0` 05.2 Linear list, stored in Avazal · `1HBM-0` 05.3 Browser, Slack field menu · `1KSW-3` 05.4 Disabled control explains itself on hover |
| 06 · Agent | `1F74-0` | 9600 | `18J7-0` 06.1 Agent column, every state (incl. Pending, Stale) · `1AEG-0` 06.2 Item pane · `1D20-0` 06.3 Board by agent state · `1DD0-0` 06.4 List by agent · `1DO0-0` 06.5 Filter by agent (harness, captain, project, state) · `1E5K-0` 06.1 light · `1ETN-0` 06.2 light · `1GOS-0` 06.6 Pick an agent, by harness · `1J6Q-0` 06.6 light · `1IMJ-0` 06.7 Agent cell, captain and project · `1IYT-0` 06.8 Group by agent level · `1L2Q-3` 06.9 Agent set its own claim (MCP) · `1KIH-0` 06.10 Agent in Slack, name-only select |
| 07 · States | `1FJE-0` | 11100 | `1F9O-0` 07.1 Couldn't add the field |

Superseded (`p-2-2`): `1FUB-0` 01.1 with Agent under "From Avazal", `1HW1-0` and `1I99-0` flat agent pane and picker, `1K4I-0` Agent not linked (future work).

Rules every board carries:

- A Slack column has no mark. A field Slack can't see carries one 10px mark after its name (header, Display chip, pane label). Hover says "Only in Avazal". No colour, no badge.
- Amber `#E8B862` (light `#B45309`) only for an agent that needs a person. Failed and stale are neutral grey, never red.
- No explainer copy in the UI; a disabled control explains itself on hover. It keeps its short inline value ("Desktop app only", "Text only") and its tooltip says why (05.4, 04.6). No muted paragraphs, reason lines or helper sublines.
- Every agent shows its picture, from the one resolver in "Agent avatars".

## Decisions

1. **A field belongs to the list, never to a view.** Everyone with the list sees the same fields. Views decide only visibility and order. Same model as Slack, Linear, Attio list attributes and Notion properties.
2. **Storage is an attribute of the field: `origin: "source" | "avazal" | "derived"`.** The provider is already on `TaskSourceRef`, so naming it per field allows impossible states. `source` = the list's own provider stores it. `avazal` = Avazal stores it on `work_item`. `derived` = computed and read-only.
3. **Show in** chooses views at creation. "All views" (default) means visible in every current and future view. Picking views means visible there and hidden in every other view, **including views created later** (decided). Anyone can change it later from Display.
4. **Sync to Slack is a choice at creation, desktop app only.** `lists.columns.*` is session-only; the public API can't add a column to an existing list. In the browser, or for an unproven type, the toggle is off and disabled with a short inline value and a hover tooltip, and the field is created in Avazal. Browser (05.1, 05.4): "Desktop app only", tooltip "Slack adds columns only in the desktop app". Unproven type (01.2): "Text only", tooltip "Slack sync supports text fields for now".
5. **An Avazal field can later sync to Slack** from its menu (04.1 → 04.2). One way, explicit, idempotent: create the Slack column, copy every value, then flip the field to `source`. Until every value is copied, the field stays in Avazal (04.4). There is no Slack → Avazal move; to take a field out of Slack, delete the column.
6. **Linear lists store every added field in Avazal.** Linear has no custom fields. The form shows "Stored · In Avazal" instead of the toggle (05.2), with no helper line.
7. **Agent is a field type** in the type picker beside Text, Number and the rest (01.1, 01.5). One Agent field per list; once added, Agent is greyed in the picker. Its value is a **claim**: who picked the item up, pointing at a real agent (see "Agent field value"). The agent is the **delegate**, never the assignee: Assignee stays the accountable person, and the pane shows who made the assignment. The claim is filled automatically from the signals below; an agent can set its own claim over MCP or API (06.9, decision 15); anyone who can edit items can pick or clear an agent by hand (06.6), and **a manual pick wins until it is cleared**. State is derived from activity and shown in the pane, not the table cell.
8. **Agent can sync to Slack as a one-way single-select mirror** (01.5, 06.10). Avazal creates a Slack select column, written as the Avazal app (cell writes use the OAuth token; "via <person>" stays in Avazal's activity), with one choice per agent, adds a choice when a new agent appears, and writes a cell **only when the agent changes, never on a state change**. Choices are name-only, because a Slack select can't show a picture. When someone edits the Slack cell directly, Avazal reads it as a manual pick; clearing it clears the manual pick. Never a People column until live check 5 (bot id in a user cell) passes; that is the upgrade path, and it would show the bot's real avatar in Slack. The toggle follows decision 4: until check 1 proves `select`, it shows the 01.2 disabled state.
9. **Field types for Avazal fields**: Text, Number, Select, Multi-select, Person, Date, Checkbox, Link, Email, Rating, Agent (01.1). Sync to Slack is offered per type only once that type's live check passes.
10. **Delete and type change: the field's creator or the list owner** (decided).
11. **Rename and delete of Slack-synced fields ship in PR 5** (desktop only; 04.7, 04.8). Delete confirms with: "Delete Estimate?" / "Removes the Estimate column and its 6 values from the Slack list, for everyone in Slack and Avazal. This can't be undone." / Cancel · Delete field. In the browser the menu keeps Rename, Edit field, Change type and Delete disabled; hovering one shows "Slack fields change only in the desktop app" (05.3). A non-owner's Change type shows "Only the list owner can change types" on hover (04.6). Each Slack call ships only after its live check passes.
12. **The six live checks run from a dev-only desktop action** (see "Live checks"). Type gates flip only from a recorded report.
13. **No new agent surface.** Clicking an agent's picture opens the existing Agents screen (`/agents`, `apps/web/src/routes/_authed/agents.tsx`) filtered to that agent, which lists its runs. The screen gains one `agent` search param.
14. **Linear-delegate and Slack People-cell linking are future work** (decided). Linear lists aren't built, so a delegate has no item to land on, and Slack's people picker can't hold a bot. `Unlinked` and its board (`1K4I-0`) move with them to the superseded page.
15. **An agent setting its own claim is a v1 source** (decided). Fields can already be written over MCP and the API, so an agent claims an item by writing its Agent field like any other field (see "Agent self-claim").
16. **Agent mirror writes show in Slack as the Avazal app** (decided).
17. **One Agent field per list** (decided).
18. **Stale after 30 minutes without activity** (decided).
19. **Manual Agent handoff** follows the [Agent handoff spec](./todo-agent-assignment-spec.md): Assign records ownership, Inform queues context for the requester's next matching Avazal-started session and Start explicitly launches one run. The Agent cell shows identity only; the pane shows claim state. **Hoplite links at project level** until it exposes swarms.

## Agent model before custom Todo fields

| Concept | Where it lives | Stored or live | Meaning |
|---|---|---|---|
| Harness (vendor) | `HarnessId` (`packages/schema/src/agents/runs/harness.ts`), `HARNESS_INFO` (`runs/catalog.ts`) | code | capy, cursor, devin, claude, codex, hoplite, fake. Catalog has name, picture, `targetLabel`, `captains`, `slackApp` |
| Connection | `agent_connections` (`packages/db/src/schema/agents/coding-agents.ts`) | stored | One account link per harness; caches its `targets` jsonb |
| Target | `Target {id, label}` | listed per connection; copied to `agent_runs.target` at start | Capy and Hoplite: Project. Cursor and Devin: Repository. Claude and Codex: Environment. Fake: Script |
| Captain | `Captain {id, name, avatar, crew, status}`; `client.captains(targetId)` via `packages/agents/src/services/run-captains.ts` | **live only, never stored** | Only Capy (and fake) have captains (`HARNESS_INFO.captains`). A Capy captain belongs to one project. `RunDraft.captainId` is passed to `client.start` and then dropped |
| Crew | `Captain.crew` | live | A count, no members |
| Swarm | none | — | **No swarm entity exists.** Hoplite exposes projects as targets and has no captains (`captains: false`; no `captains` in `harness/hoplite/hoplite.ts`) |
| Identity (persona) | `agent_identities` (`packages/db/src/schema/auth/agent-identities.ts`), `Fronts` and `Posting` in `packages/schema/src/agents/identity.ts` | stored | Name, handle, `picture`, `photo`, owner, permissions. Fronts `Keys`, `Connection {connectionId}` (unique per connection) or `Harness {harness}`. Posts as the shared bot or as the owner, who caps its access |
| Agent thread, wakes | `agent_threads`, `agent_wakes` (`schema/agents/agent-threads.ts`) | stored | Identity ↔ Slack thread; wake on reply |
| Slack bot member | chat members (`avatarUrl`, `avatarImages`); `agentMemberId` on a run's `ChatThread` source (`apps/server/src/agents/slack-links.ts`) | stored (synced) | A vendor bot reply that carries a session link adopts or mirrors a run. Only Devin has a known `slackApp.appId`; the others are recognised by the session link in the reply |
| Run | `agent_runs` + `agent_run_events` | stored | harness, connection, target jsonb, `RunState` (queued, working, needs_input, review, done, failed, cancelled, undone), `externalUrl`, requester. Its `lease_until` is the watcher's poll lease, not a claim |

How they relate: a harness has connections; a connection lists targets; a Capy target lists captains with crews; an identity fronts a connection or a harness; a run belongs to a connection and a target, and may be linked to a Slack thread and the vendor's bot member.

Gaps the custom fields work was designed to address:

- **Captain is not persisted.** `agent_runs` has no captain column and `target` holds only `{id, label}`, so a run can't say which captain did the work once Capy's list changes.
- **No link from a run to a Todo item.** Nothing records that a run was started from, or is working on, an item.
- **No claim.** The only durable record is a run; a manual pick, an agent's own claim or a bot reply has nowhere to live.
- **"Claude" can mean two things**: an identity fronting the Claude harness, or the Claude connection. The agent reference must pick one canonical key (below).
- **Swarms don't exist**; Hoplite is project-level only.
- `agent_runs` has no `(id, organization_id)` unique for a tenant FK (#1059).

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

- `FieldType` gains `Schema.TaggedStruct("Agent", {})`; `FieldValue` gains `Schema.TaggedStruct("Agent", { claim: AgentClaim })`. No claim = `Empty`, shown as "No agent" when grouped.
- Agent is `origin: "avazal"`, or `source` once mirrored to Slack. The Slack column holds only the choice; the claim stays in Avazal.
- Avazal field ids are `avz:<uuid>` so they never collide with Slack `Col…` ids.
- `TaskView` (per-user overrides) is unchanged.
- `NewListField` is reused as the create payload plus `showIn: "all" | NonEmptyArray<viewId>` and `sync: boolean`.

### Agent field value

A cell points at a **stable agent reference**, with project and run as context, wrapped in a claim:

```ts
export const AgentRef = Schema.Union(
  Schema.TaggedStruct("Captain", { connectionId, captainId }),
  Schema.TaggedStruct("Identity", { identityId }),
  Schema.TaggedStruct("Harness", { connectionId }),
);

export const AgentClaim = Schema.Struct({
  agent: AgentRef,
  profile: AgentProfile,
  target: Schema.NullOr(Target),
  runId: Schema.NullOr(AgentRunId),
  mode: Schema.optional(AgentHandoffMode),
  informDelivery: Schema.optional(InformDelivery),
  informedAt: Schema.optional(Schema.DateTimeUtc),
  state: AgentState,
  via: Schema.NullOr(ClaimPerson),
  linkedFrom: Schema.Literal("run", "mcp", "api", "slack_thread", "slack_cell", "manual"),
  links: Schema.Array(Schema.Struct({ label: Schema.String, url: Schema.String })),
  heartbeatAt: Schema.NullOr(Schema.DateTimeUtc),
  since: Schema.DateTimeUtc,
  history: Schema.Array(PastClaim),
});
```

- **Canonical key.** A captain wins over everything (most specific). An identity that fronts a connection or a harness is the reference for that agent, so "Claude" is the identity when one exists and the connection otherwise. The harness is always derivable from the connection or the identity's front.
- **State** is never written by clients:

| `AgentState` | From a run | From the agent's own claim | Other |
|---|---|---|---|
| `pending` | `queued` | | manual pick, no activity yet |
| `working` | `working` | claim or heartbeat within 30 min | bot reply in the thread |
| `needs_you` | `needs_input` | from the bound run only | |
| `pr_open` / `merged` | | | linked PR in `work_development` overrides done |
| `done` | `review`, `done` | item marked done | |
| `failed` | `failed`, `cancelled`, `undone` | | |
| `stale` | no event for 30 min while pending or working | no write for 30 min | heartbeat lapsed |

- **Heartbeat.** Every run event, bot reply or write by the claiming identity on the item moves `heartbeatAt`. The claim is the lease; a lapsed heartbeat makes it `stale`, never cleared.
- **Manual pick** writes a claim with `linkedFrom: "manual"` and `via` set to the picker. It wins over derived signals until cleared. Assign and Inform do not start runs. Only an explicit Start links a new run to the claim.
- **Slack choice label**: captain → "Ada · Capy"; identity → its name; harness → the harness name. Clashes get a numeric suffix ("Claude 2"), like Linear. The choice `value` is the reference key, so renames don't break the mapping; Avazal updates the label when the name changes.
- The table cell opens the handoff picker. The pane has a separate link to the run or agent.

### Agent avatars

One resolver, `agentAvatar(ref)`, used by the cell, board card, list row, pane, pick menu, filter and group headers and the type picker row. Most specific first:

1. Captain avatar (`Captain.avatar.picture`, or `emoji` on `background`).
2. Identity `picture` / `photo`.
3. The vendor's Slack bot member avatar (`avatarUrl`, linked via `agentMemberId`).
4. Harness logo (`apps/web/public/agents/`; Hoplite and fake fall back to initials, as `agent-mark.tsx` does today).

Identities, Slack members and logos are stored. Captain avatars are live, so the captain's `{name, avatar}` is **snapshotted** onto `agent_runs.captain` and onto the claim when the link is made, and refreshed whenever the captains list is fetched (pick menu, new run). Cells never fetch live.

### Tables

The custom fields migration is `0130_todo_fields.sql`. The additive `0138_todo_agent_handoff.sql` migration adds the mode, conversation, launch reservation and delivery tracking to `work_item_agent_claim`.

| Table | Columns | Keys |
|---|---|---|
| `todo_field` | `id uuid`, `organization_id`, `source_provider`, `source_workspace_id`, `source_list_id`, `definition sealed` (name, `FieldType`, choices), `default_visible bool`, `after_field_id text null`, `slack_column_id text null`, `sync jsonb null`, `created_by_user_id`, `created_at`, `updated_at` | unique `(id, organization_id)`; index on source columns; one Agent field per list (partial unique) |
| `todo_field_value` | `field_id`, `work_item_id`, `organization_id`, `value sealed`, `updated_by_user_id`, `updated_at` | PK `(field_id, work_item_id)`; `sameTenant` → `todo_field` and → `work_item` |
| `todo_view_field` | `field_id`, `view_id`, `organization_id`, `visible bool` | PK `(field_id, view_id)`; `sameTenant` → `todo_field` |
| `work_item_agent_claim` | `id`, `work_item_id`, `organization_id`, `agent jsonb` (`AgentRef`), `target jsonb null`, `run_id text null`, `linked_from` (`oneOf`), `via_user_id null`, `links jsonb`, `heartbeat_at null`, `created_at`, `ended_at null` | partial unique `(work_item_id) where ended_at is null`; `sameTenant` → `work_item`; FK `(run_id, organization_id)` → `agent_runs_tenant_unique`, `on delete set null (run_id)` |

Also on `agent_runs`: add `agent_runs_tenant_unique (id, organization_id)` and `captain jsonb null` (`{id, name, avatar}`, written in `launch` in `packages/agents/src/services/run-control.ts`).

- Ended claims are the pane's "History · 2 agents".
- Names, choice labels and values are user content, so they are `sealed`. Agent references are ids, not sealed.
- `work_item.source_provider` is hard-coded `"slack"` in `apps/server/src/routes/work-items-store.ts`; it must follow the source so Linear rows get work items.
- No row is dropped or rewritten.

### Services (Effect, `Context.Tag` + `Layer`, one `Effect.withSpan` per method)

| Service | Owns |
|---|---|
| `TodoFields` | create, rename, update type/options, delete, set view visibility, list for a source. Fails with `FieldNotFound`, `FieldNameTaken`, `FieldTypeLocked`. |
| `TodoFieldValues` | read values for a set of work items, write one value, bulk read for sync. |
| `TodoFieldMerge` | pure: merges Avazal fields, shared visibility and values into a `TaskSource`. Called beside `attachWork` in `apps/server/src/routes/chat/surfaces.ts`. |
| `AgentClaims` | claim, clear, heartbeat, end; derives `state`; reads the active claim and history per work item. |
| `AgentLinker` | turns signals into claims (below), including an agent's own claim from `tasks_update`. Pure matching plus thin readers. |
| `AgentMirror` | writes the Slack choice on agent change; reads Slack edits back as manual picks. |
| `SlackFieldSync` | convert job, rename, delete through the desktop bridge. Fails with `SlackSyncUnavailable { reason: "no_desktop_session" \| "type_unproven" \| "linear_source" }` and `SlackColumnNotFound`. |

## Agent signals and linking

Link only on a confident match; never by name. Highest wins; a manual pick beats all of them until cleared.

| Rank | Signal | Links to | Confident when |
|---|---|---|---|
| 1 | Run started from the item | `Captain` or `Harness`, target, run | always; written at start |
| 2 | The agent sets its own claim over MCP or API | the calling identity, plus its run when the call carries `x-avazal-run` | always; the key names the identity |
| 3 | Bot reply in the item's thread with a vendor session link | the run that `slack-links.ts` adopted or mirrored | session link parses (`vendorSessionIn`) |

- The pane shows where the link came from: "linked from run", "Set by Claude via MCP", "Set by Claude via API", "Slack thread" (06.2, 06.7, 06.9).

### Agent self-claim

An agent claims an item by writing its Agent field through the public API, the same path as any field write. No new route or tool.

- **Call.** MCP tool `tasks_update` (RPC `rpc("tasks", "update")` in `packages/schema/src/public/tasks.ts`), or the same RPC over HTTP: `{ id, fields: { "<agent field id>": "me" } }`. `"me"` claims or renews; `null` ends the caller's own claim. The Agent field id comes from `lists_get`; `tasks_get` returns the claim under `fields`.
- **Schema.** `TaskFields.fields` accepts `AgentSelf = Schema.Literal("me", null)` for an Agent field. The payload can't carry an `AgentRef`, so an agent can only claim as itself. Any other value on an Agent field fails `FieldReadOnly`.
- **Keys.** An identity key (`AgentKey.identityId`, `/v1/agents/keys`), a key minted for a run, or the desktop's local MCP (`apps/desktop/src/main/mcp/local-mcp.ts`), which relays with the chosen identity's minted key. `AgentAuthentication` already resolves each to `CurrentMember` with `agent.identityId`, `agent.scopes` and an optional `agent.run`.
- **Who "me" is.** A run grant (`x-avazal-run`) claims as that run's agent (captain or harness) and binds `runId`, so run state drives the claim. Otherwise the reference is `Identity { identityId }`. A personal key with no identity fails `IdentityRequired` (403).
- **Permissions.** Scope `tasks:write`, after `narrowScopes` against the identity's permissions, so the owner caps it. The owner (`CurrentMember.userId`) must be able to edit the item, the same check `tasks_update` makes today. The claim's `via` is the owner.
- **Precedence.** A manual pick, or another agent's claim that is live and not stale, wins: the write fails `ClaimHeld` (409) with the holder's name. A stale or ended claim is replaced and moves to History.
- **Heartbeat and state.** Each `"me"` write, and each later `tasks_update` or comment by the same identity on the item, moves `heartbeatAt`. The claim reads `working` while the heartbeat is under 30 minutes old, then `stale`. It reads `done` when the item is marked done. A bound run's state wins over all of that. PR state comes from `work_development` as for any claim.
- **Attribution.** `linkedFrom` is `mcp` when the call came through the MCP handler (`apps/server/src/public/mcp/`) and `api` otherwise. The pane hint reads "Set by Claude via MCP · for Priya Raman" (06.9).
- The pick menu (06.6) lists only agents from the person's connections and identities, grouped by harness, then project, then captain. Search covers all three. Choose "Automatic" and confirm to clear a manual pick.
- Filter (06.5) and group (06.8) work at each level: harness, captain, project, state. A "Delegated by me" option filters on `via`. Items keep their human assignee, so they stay in "Assignee is me" views.
- Past runs aren't linked retroactively.

## API

All under the existing list routes in `packages/schema/src/api/chat/surfaces.ts` (`/v1/chat/conversations/:conversationId/lists/:fileId…`).

| Method | Path | Body → result | Boards |
|---|---|---|---|
| POST | `…/fields` | `{ name, kind, multi, options, showIn, sync }` → `TaskField` | 01.1–01.5, 05.2 |
| PATCH | `…/fields/:fieldId` | `{ name?, type?, defaultVisible? }` → `TaskField`; renames a Slack column on desktop | 04.1, 04.7 |
| DELETE | `…/fields/:fieldId` | → `204`; deletes the Slack column on desktop | 04.5, 04.8 |
| PUT | `…/fields/:fieldId/views` | `{ views: [{ viewId, visible }] }` → `TaskField` | 02.1, 01.4 |
| POST | `…/fields/:fieldId/slack` | → `FieldSync` (starts or resumes the copy) | 04.2–04.4 |
| PUT | `…/items/:itemId/agent` | `AgentPick` → updated `Task` with the Agent field in `values` (manual handoff or clear) | [Agent handoff](./todo-agent-assignment-spec.md) |

- Other values keep `PATCH …/items/:itemId` with `TaskValueUpdate`. Agent through that path → `400 FieldReadOnly`.
- The picker uses the shared Agent directory with per-choice handoff capabilities. On older APIs it falls back to the active list’s `GET …/agents/choices` route.
- Public API: `lists.get` returns fields with `origin`; `tasks.update.fields` accepts `avz:` ids, and `"me"` or `null` for the Agent field (see "Agent self-claim"). Field create/delete stay app-only in v1.

## Client

Field writes go through the existing `save(taskId, fieldId, value)`; the new mutations use the shared optimistic update and undo helpers from #1052.

### Every `FieldKind` switch or record to touch

Adding `Agent` breaks compilation of every total `Record<FieldKind, …>`. The risk is partial records and `_tag` switches with a default branch; convert each to a total `Record` (or `Match.exhaustive`) in PR 1.

| File | Shape | Change |
|---|---|---|
| `packages/schema/src/tasks/tasks.ts` `VALUE_FOR` | total | `Agent: "Agent"` |
| `apps/web/src/components/tasks/cells/field-view.tsx` `VIEWS` | total | Agent cell: avatar and name |
| `apps/web/src/components/tasks/cells/editors/field-editors.ts` | total | Agent → pick menu |
| `apps/web/src/tasks/views/sheet-lanes.ts` `LANE_WIDTH` | total | Agent 184 |
| `apps/web/src/tasks/filters/field-keys.ts` `KEYS` | total | harness, captain, project, state, via |
| `apps/web/src/tasks/views/group-value.ts` `VALUES` | **partial** | make total; Agent groups by level and by state |
| `apps/web/src/components/tasks/cells/field-cell.tsx` `HINTS` | **partial** | make total |
| `apps/web/src/tasks/cells/value-input.ts`, `tasks/new-item/item-draft.ts`, `tasks/views/view-edits.ts` | `FieldKind` lists | exclude Agent from text input and drafts |
| `apps/web/src/tasks/cells/shown-value.ts`, `tasks/views/{sort-label,board-lanes,lane-key,list-lanes}.ts`, `tasks/filters/{filter-choices,task-filter-fields}.ts`, `components/tasks/board/lane-lead.tsx`, `components/tasks/table/group-lead.tsx` | `_tag` switches | add Agent; remove `default` branches |
| `components/tasks/pane/task-pane-fields.tsx`, `components/tasks/new-item/item-pills.tsx`, `components/tasks/cells/editors/{choice-editor,person-editor,use-cell-edit}.ts(x)` | `_tag` checks | Agent card in pane; never a pill |
| `field-icon.tsx` `LIST_FIELD_ICONS`, `tasks/fields/list-field-types.ts`, `packages/slack/src/mapping/lists/list-schema.ts` `SLACK_TYPE` | `ListFieldKind` | Agent maps to Slack `select` for the mirror |

Guard: a type-level test asserting each field-kind table is `Record<FieldKind, …>`, and every `_tag` switch ends in `satisfies never`.

### New UI

- Header `+` (01.1), "Add field" in Display → Properties (01.4) and in the pane chip row (06.2) open the same `FieldTypeMenu`, then the field form (01.2, 01.5).
- The field form is one popover: name, Type, Show in, Sync to Slack (or Stored on Linear). Enter submits.
- The field menu (04.1): Rename, Edit field, Sort, Hide in <view>, Sync to Slack… (Avazal fields, desktop), Change type, Delete field. Slack fields on desktop rename and delete in Slack (04.7, 04.8); in the browser they're disabled and explain themselves on hover (05.3).
- Agent cell with avatar and name; the pane keeps state and attribution, including "Set by <agent> via MCP" (06.9). The [handoff board](./todo-agent-assignment-spec.md) supersedes the table, hover and picker treatments in 06.1, 06.6 and 06.7.
- Disabled controls use the shared tooltip; no reason lines (05.4).
- Copy progress is a bottom toast with count and bar (04.3); partial failure keeps the toast with Retry (04.4).

## Slack contract and fakes

Column writes on an existing list exist only as session-only web methods, so every column write goes through the desktop bridge. Cell writes use the public `slackLists.items.update`. Arguments are snake_cased and objects are JSON-stringified.

| Method | Arguments | Proof | Use here | Check |
|---|---|---|---|---|
| `lists.columns.create` | `list_id`, `view_id`, `name`, `type`, `options?`, `position?`; returns `{ list }` | live, `text` only (29 Oct) | create-with-sync, convert, Agent mirror | 1 |
| `lists.columns.update` | `list_id`, `key`, `name?`, `type?`, `options`, `backfill_missing_cells_with_default` | client bundle | rename (04.7), new Agent choices | 2 |
| `lists.columns.delete` | `list_id`, `key` | client bundle | delete (04.8) | 2 |
| `lists.columns.revert` | `list_id`, `id` | client bundle | not used | — |
| `lists.views.update` | `column={key, position}` or `{key, visible}`, or `columns[]` | `columns[]` live | order, visibility | 3 |

Default `options` per type (client bundle; only `text` is live): text `{format:"text"}`, number `{precision:0}`, select `{format:"single_select", choices:[{label,value,color}]}`, date `{format:"single", date_format:"default"}`, user/channel `{format:"single_entity", show_member_name:true}`, rating `{emoji:":star:", max:5}`. Each type joins `PROVEN_SLACK_COLUMN_TYPES` only from a recorded report.

Slack's own rules Avazal mirrors: only the list owner can change a column's type, and the primary column's type never changes (04.6). Without the desktop app, Slack field settings are read-only (05.3); cell edits still work.

Convert job, each step safe to repeat:

1. Desktop bridge `CreateListColumn { fileId, viewId, name, type, options }` beside `WriteListView` in `apps/desktop/src/main/slack/bridge/list-handlers.ts`. Snapshot existing column keys first. Reuse only a key already in `todo_field.slack_column_id`, never a same-name column.
2. Reread `list_metadata.schema` and take the new key whose name and type match (last if several). Store it before anything else. If the reread fails, record `sync.step = "created_unread"` and retry only the reread; after three failures the field stays in Avazal with Retry (04.4).
3. Write visibility for each Slack view with `WriteListView` `columns[]`.
4. Backfill with `slackLists.items.update` in chunks (100 proposed, unverified). Record `done/total` and failed row ids.
5. When every value is copied, in one transaction: set origin to `source`, delete the Avazal values and field.

Rename and delete (PR 5): `RenameListColumn { fileId, key, name }` and `DeleteListColumn { fileId, key }` bridge commands; on success Avazal rereads the schema and updates or removes `todo_field`. Delete is confirmed (decision 11).

Agent mirror: create a select column with one choice per agent in use. A new agent adds a choice through `lists.columns.update` (desktop) before its first cell write; without a desktop session the cell write waits and the pane shows nothing extra. Writes happen on agent change only. A Slack edit arrives with the list read; a choice value that maps to a reference becomes a manual claim with `linkedFrom: "slack_cell"`.

Fakes (strict, like #1024): the desktop fake gains `lists.columns.create`, `update` and `delete` that reject a missing `view_id`/`key`, non-JSON or camelCase `options`, unknown `type`, and too many columns; `create` returns `{ list }` without an id. The server fake rejects unknown column ids, a cell type that doesn't match its column, and more cells than the chunk size. Cases: reread fails (no second create), two same-name columns, non-owner type change, delete of an already-deleted column, a select write with an unknown choice value.

### Live checks

Nobody in a sandbox has a Slack session, so the six checks run from Charlie's desktop app. **First step of PR 5.**

- A dev-only menu action, "Run Slack column checks", behind the desktop dev flag. It runs only against the disposable list `F0CD6C1JAF4` and refuses any other id.
- Session checks go through the existing desktop session bridge; OAuth checks (4, 6) go through the server's existing Slack client. It never reads, prints, asks for or stores a session token.
- It deletes every column and cell it created, and lists anything it couldn't remove.
- It writes `slack-column-checks-<date>.json` to the desktop's logs folder: app version, time, and per check the method, argument **names**, `ok`, Slack error code, and observed shape (accepted type, stored `options` keys, `key` vs `id`, visibility per view). No tokens, cell values, message text, or user ids beyond their `U`/`B` prefix.
- Charlie sends the file back; an agent records it in `slack-browser-evidence.md` and flips the proven types in the same PR.

| # | Check | Unblocks |
|---|---|---|
| 1 | `lists.columns.create` for select, number, date, checkbox, user, then `files.info` | Sync per type, Agent mirror |
| 2 | `lists.columns.update` with only `name`, then new `choices`; `lists.columns.delete` | 04.7, 04.8, new Agent choices |
| 3 | New column present and visible in a second saved view | convert step 3 |
| 4 | `slackLists.items.update` with `column_id_to_create` on an OAuth token | browser-side column create (expected to fail) |
| 5 | A `user` cell set to a bot user id | Agent as a People column |
| 6 | `lists.columns.create` with an OAuth token, expecting `not_allowed_token_type` | confirms desktop-only |

## Permissions

- Anyone who can edit items can add, rename, hide and show Avazal fields, and pick or clear an agent.
- An agent can set or end only its own claim, with `tasks:write` capped by its owner (see "Agent self-claim").
- Delete and type change: the field's creator or the list owner (decided). Type change only while the field is empty.
- Slack column settings need the desktop session. Type change on a Slack field: list owner only, never the primary column (04.6).
- The pick menu lists only agents from the person's own connections and the identities they can use. A pick grants the agent nothing: it acts with its identity's permissions, capped by its owner.
- Agent state is read-only for everyone.

## Migration and backfill

Additive only: three field tables, `work_item_agent_claim`, `agent_runs_tenant_unique`, `agent_runs.captain`. Existing lists get no fields; claims start empty; old runs keep `captain: null`.

## Tests

- Unit: field-kind tables are total; `TodoFieldMerge`; `AgentLinker`, one case per signal; self-claim (`"me"` as identity, as run, personal key rejected, `ClaimHeld` against a manual pick, stale replaced, `null` ends only its own claim, `mcp` vs `api`); state table, including `stale`; `agentAvatar` fallback order; choice label clashes; manual pick precedence.
- Integration: create → value write → list read; delete cascades; `sameTenant` rejects cross-org; claim survives run deletion; sync job resumes after each step.
- Desktop: `CreateListColumn`, `RenameListColumn`, `DeleteListColumn` against the strict fake; the checks action refuses another list id and its report contains no token or value.
- e2e: add a field from each entry point; Show in; browser disabled states and their tooltips; an agent claiming over MCP; convert with one injected failure; pick, clear and relink an agent; filter and group at each level.
- Screenshots, light and dark, for each board, compared by eye with Paper.

## PRs

Charlie approved the boards on 1 December 2026; the build has started.

| # | Scope | Done when |
|---|---|---|
| 1 | Schema: `FieldOrigin`, `sync`, Agent type, `AgentRef`, `AgentClaim`, `AgentState`, partial records made total, guard test | typecheck, knip, tests pass; no UI change |
| 2 | Migration (field tables, `work_item_agent_claim`, `agent_runs_tenant_unique`, `agent_runs.captain`), `TodoFields`, `TodoFieldValues`, `TodoFieldMerge`, routes; `source_provider` follows the source | integration tests pass |
| 3 | Web: entry points, field form, mark, field menu, Show in, delete, pane, disabled tooltips, failed add | matches 01.x, 02.1, 03.1, 04.1, 04.5, 04.6, 05.4, 07.1 |
| 4 | Agent: `AgentClaims`, `AgentLinker`, captain snapshot at run start, self-claim through `tasks_update`, avatar resolver, cell, pane, pick menu, filter, group, `/agents?agent=` | matches 06.1–06.9 |
| 5 | Slack: live checks action first; `CreateListColumn`, `RenameListColumn`, `DeleteListColumn`, strict fakes, create-with-sync (text), convert, rename, delete, Agent mirror (after check 1 proves select) | report recorded; contract and e2e pass; matches 01.5, 04.2–04.4, 04.7, 04.8, 05.1, 05.3, 06.10 |
| 6 | Linear lists: Avazal fields, "Stored · In Avazal" | matches 05.2 |
| 7+ | One PR per further Slack type after its check | report recorded |

## References and what we took

- **Vercel Board** ([post](https://vercel.com/blog/introducing-vercel-board), [docs](https://vercel.com/docs/board)): a task is a thread with state, so agent progress lives in the item and its Slack thread. Pickup is an explicit claim with a lease and heartbeat; a lapsed one is `stale`. Actors show as "profile via person" and the profile grants nothing. Fields are the structured labels agents filter on. The item links Slack, GitHub and Linear.
- **Linear** (future work for linking) ([agents](https://linear.app/developers/agents), [interaction](https://linear.app/developers/agent-interaction), [in Linear](https://linear.app/docs/agents-in-linear)): the agent is the delegate, the human keeps ownership; session states come from activity, never set by hand; sessions carry external links; name clashes get a numeric suffix; views filter by delegate.
- **Left out**: dependencies, waking the claimed agent on a field change, Insights, plans, acknowledgement timeouts, Board's message store, CLI/SDK, schemas and grants.

## Gaps

- Mobbin was not available; references are Linear, Vercel Board, Attio, Slack and Notion product docs.
- Only `text` columns are proven live in Slack; everything else waits on the checks report.
- The `slackLists.items.update` cell limit per call is unverified.
- Only Devin has a known Slack app id; other vendor bots link only through a session link in their reply.
- Capy runs adopted from Slack carry no captain unless the vendor session says which.
- No column reorder UI exists; anchors are stored but only creation sets them.
- The server can't see a Slack list's owner yet, so delete and type change are creator-only through one permission check. List-owner rights arrive with PR 5, which surfaces the Slack list creator (Slack type change is list-owner only). No org owner or admin bypass.
- Linear list routes and Linear work items are not built yet (`todo-linear-plan.md`); delegate linking waits on them.
- Light boards exist for 00, 01.1, 01.2, 01.5, 06.1, 06.2 and 06.6. Pending is a dashed grey ring and Stale a grey clock, both neutral like Failed (06.1).
- States (07): a failed create keeps the form open with "Couldn't add <name>" and Try again (07.1). An empty value is a blank cell. A signal that fails to read is skipped, never shown as an error.
