# Granola, personal connections and sharing

**Status: final plan for Charlie to approve. Nothing is built.** Charlie, 2026-12-07: "a granola connector and then taking meeting notes and then adding them as actions in the inbox or just events as well … this should be personal and then maybe we can have a setting to share with other ppl in the org … maybe we can have this with all personal connections and then a way to deduplicate … keep the product easy to understand and simple … a way of linking the granola notes (might have to break this down into many items)". Charlie, 2026-12-08: "api key works fine", so the route is settled: each person pastes a Granola API key. Vendor facts below were read on 2026-12-07 from the pages cited. Code references are to `main` at #1646.

## Recommendation

1. **Granola through its public API, one personal key per person.** Each member pastes a Granola API key scoped to *Personal notes*. We register a Granola webhook with that key, fetch each note when it is generated or edited, and sweep every 15 minutes with `updated_after` to catch anything a webhook missed. Each person who connects needs Granola Business ($14 per user per month). Granola's hosted MCP is not part of this plan.
2. **Personal by default, one sharing switch for every personal connection.** Whatever your Granola, Gmail or Slack DMs bring in is visible to you alone. One setting on Sources, *Share with Autumn*, is off by default. When it's on, anything from your connections that becomes part of a chain is visible to the org, and an action item that names a teammate reaches that teammate's Inbox. Everything else stays yours. A connection can override the default from its row menu. Admins get no special read access.
3. **A meeting becomes one meeting event plus its items.** The note is one event on the meeting's chain timeline and one openable link in the chain's Linked list, pointing at the Granola note. Each action item and decision in the note becomes its own small event, so each can join its own chain. Only action items owned by the viewer reach the Inbox, as a new **Do** item, and only when the Inbox sensitivity lets them through. We never fetch the transcript or the private typed notes.
4. **One fact, many grants.** Every personal source stores a fact once under a canonical key: the calendar event for a meeting, the RFC `Message-ID` for an email, `channel:ts` for a Slack message. Each connected person whose own account contains the fact holds a grant to it. Visibility is the union of the grants. Disconnecting removes your grants, and a fact nobody holds any longer is erased and its key destroyed.
5. **Four small PRs, then Gmail.** Grants and the sharing setting first, then the Granola source, then items and the Inbox, then the UI. Gmail moves onto grants afterwards. Slack DMs wait for a customer to ask.

## End to end

What happens, in order, from the member's first click to an Inbox item. Each step names the service that owns it (see Effect design).

1. **Connect.** On Sources, *Add source → Granola* opens the connect dialog (board 8). The member pastes a key and presses Connect. `GranolaConnect.connect` lists one note to prove the key reads notes, registers a webhook for `note.generated` and `note.edited` pointing at `/webhooks/granola/<connectionId>`, seals the key and the webhook secret, and appends `avazal.source.connected`. A `401` or `403` keeps the dialog open with the field in its error state. The connection starts with `swept_at` 14 days ago, so the first sweep is the backfill.
2. **A meeting ends.** Granola summarises the note and calls our webhook with the note id. `GranolaDoor` verifies the Standard Webhooks signature with that connection's secret, drops a duplicate `webhook-id`, and marks the note due for fetching. It answers `202` before any Granola call.
3. **Fetch.** `GranolaSync` claims due notes under a lease, so only one server fetches each, and calls `GranolaApi.getNote`. If `summary_hash` is unchanged it records the check and stops.
4. **Extract.** For a new or changed summary, `GranolaExtract` splits the summary into sections, classifies each bullet with Jev, and reads owners and due dates deterministically (see Extraction). The result is a typed `GranolaDelivery`: the note's fields plus its classified items.
5. **Store and map.** `GranolaSync` stores the delivery through `IntakeStore.store` with the delivery key `granola:<noteId>:<summaryHash>`, so a repeat is a no-op. `MapJob` claims it and runs the pure `granolaAdapter`, which returns `granola.note.published`, one `granola.action.noted` or `granola.decision.noted` per item, and `granola.item.removed` for bullets that disappeared. The events are sealed under `ledger:<org>:<source>:note:<noteId>`. The person's grant and the scope's `restricted_scopes` row are written in the same transaction, so a note is never readable by anyone else, even for a moment.
6. **Link.** The linker reads the new events like any other. Each item clusters on its own text ("Fix the webhook retry (AUT-412)" joins AUT-412's chain). The meeting joins chains through `touches` only.
7. **Share.** `ScopeProjection` re-runs on every link, unlink, grant and sharing change. When a holder has sharing on and the item is in a chain, it removes the item's `restricted_scopes` row in the same transaction as the link, which opens the item to the org through today's `visible()`.
8. **Inbox.** `AskDeriver` sees `granola.action.noted` through the new **do** cue, addressed to `data.owner`. The item reaches the owner's Inbox if they are in its audience, the meeting is less than 7 days old, and their *meetings* sensitivity lets it through (board 4).
9. **Edit.** `note.edited` takes steps 2 to 8 again. A changed summary appends a new version of the meeting event, new item events, and `granola.item.removed` for dropped bullets, which withdraws their Do items.
10. **Catch up.** Every 15 minutes `GranolaSync` lists `updated_after = swept_at − 1 minute` for each active connection, so a lost webhook costs at most 15 minutes. Once a day it re-reads every note it knows from the last 30 days, and a `deleted_at` or `NOTE_NOT_FOUND` removes that person's grant, erasing the note if nobody else holds it.
11. **Break.** A `401` or `403` on any call marks the connection broken: the row shows *Disconnected* with *Reconnect* (board 10), sync stops, and Reconnect reopens the dialog. After 30 days broken it is erased like a disconnect.
12. **Disconnect.** From the row menu (board 9). The webhook is deleted, then the key. The person's grants are removed. Any note nobody else holds is erased: an erasure row, then its key is destroyed. `avazal.source.disconnected` is appended.

## What exists today

- **Personal sources are private by source, not by item.** A Gmail mailbox is its own source with `sources.private_to = person` (`packages/ledger/src/sources/gmail/gmail-connections.ts`). `visible()` hides a private source's events from everyone else, admins included (`packages/ledger/src/store/visible.ts`). Disconnecting Gmail disables the source but erases nothing.
- **Slack already has the shape we want.** There is one org-level `slack` source per Slack workspace, with personal connections into it (`ledger.slack_connections`). Each message is stored once under `channel:ts`. A private channel's events sit under a restricted key scope whose `viewers` are the connected members of that channel (`ledger.restricted_scopes`, `sources/slack/store/connection-repository.ts`). `visible()` checks that list on every read ([plan §8, Slack](../plan.md)).
- **Polled sources write into the same intake as webhooks.** `GmailSync` stores each kept message with `IntakeStore.store`, and `MapJob` maps it through an adapter registered in its own-adapter table, as Linear's is (`intake/map-job.ts`). Granola follows the same path.
- **Dedupe is per source.** `logicalId = <sourceId>:<eventKey>` (`intake/map-delivery.ts`), so the same email in two people's mailboxes is two events today.
- **Bodies are sealed per key scope** `ledger:<org>:<source>[:<target>]`, and destroying a key shreds its events (`store/event-body.ts`, `packages/crypto`). Erasure rows hide events by message, channel or source (`store/erasure.ts`).
- **The linker and the ask deriver read every source** (the `wholeOrg` audience) and apply `visible(viewer)` when reading. A private item can therefore join a chain without becoming readable to the org, which is what the Inbox plan asks for ([inbox §2.5](../inbox.md)).
- **Migrations** live in `packages/ledger/drizzle-ledger/`. The latest is `0037_inbox_settings.sql`, so the next free number is **0038**.

## Ingestion route

| Route | Connect | Push | Plan | Shape | Verdict |
|---|---|---|---|---|---|
| **Public API, personal key** | Paste a `grn_` key made under Settings → Connectors → API keys, scope *Personal notes* | Webhooks `note.generated`, `note.edited` and `note.access_granted`, signed with Standard Webhooks; the payload carries the note id only | Business or Enterprise | Typed JSON: owner, attendees, `calendar_event`, `folder_membership`, `summary_markdown`, `web_url`, and the transcript only if asked | **Chosen** (Charlie, 2026-12-08) |
| Hosted MCP (`mcp.granola.ai/mcp`) | OAuth 2.1 with dynamic client registration and PKCE, one click | None | Free plan: last 30 days and no transcripts. Paid: everything | Text formatted for an assistant, with instructions inside; no stable schema | Not built. Revisit only if a team without Business asks |
| Workspace API key | An admin makes one key for the whole Granola workspace | Webhooks, scope `workspace` | Business or Enterprise, admin only | Same as the public API | Wrong shape: it belongs to the workspace, not to a person, so personal-by-default breaks |
| Zapier | One Zap per person | Trigger on a new note | Any | Whatever the Zap maps | Too much setup per person |

Why the public API:

- **It is the documented integration surface.** It returns a stable schema we can decode with Effect Schema ([Get note](https://docs.granola.ai/api-reference/get-note)).
- **Webhooks spare us polling.** Deliveries are signed with Standard Webhooks, which our door already verifies (`intake/schemes/standard-webhooks.ts`) ([Webhooks](https://docs.granola.ai/webhooks)).
- **Personal keys follow the person.** The *Personal notes* scope reads notes the person owns, notes shared directly with them, and private folders shared with them ([Granola API](https://docs.granola.ai/introduction)). So the key reads exactly what that person can already read, the same rule as personal Slack.

Constraints to build around:

- **Rate limits.** A burst of 25 requests per 5 seconds and 5 per second sustained, per user for a personal key, answered with `429` beyond that ([Granola API](https://docs.granola.ai/introduction)).
- **Notes appear only once summarised.** A note shows up only after its summary is generated.
- **Webhooks are lossy.** A failing endpoint is retried for four days, then disabled, and missed events are never replayed ([Webhooks](https://docs.granola.ai/webhooks)).
- **No delete or unshare event.** So the daily re-read must catch both.
- **Enterprise admins can switch off member keys or transcript access** ([Granola API help](https://docs.granola.ai/help-center/sharing/integrations/granola-api)).
- **Terms.** Granola's Platform Terms are published only as a PDF that our fetch could not read, so whether server-side sync is allowed must be confirmed before phase 2 (decision 2).

Charlie's own Granola account reports a plan of `plus`, which isn't one of the plans on [the pricing page](https://www.granola.ai/pricing) (Basic, Business at $14, Enterprise from $35). Whether Autumn's accounts can make API keys is therefore unconfirmed (decision 1). Since Charlie says the key works, Charlie's own account probably can.

## Data model

One org-level `granola` source, like Slack, with one personal connection per person. The same Granola note read through two connections therefore has one logical id.

| Piece | Shape |
|---|---|
| `ledger.granola_connections` | `(org_id, source_id, person_id)` key, `connection_id`, `user_id`, `granola_email`, `api_key` (sealed, AAD `ledger.granola_connections:<org>:<source>:<person>`), `webhook_endpoint_id`, `webhook_secret` (sealed), `swept_at`, `rechecked_at`, `state` (`active`, `broken`, `disconnected`), `broken_at`, `connected_at` |
| `ledger.granola_notes` | `(org_id, source_id, note_id)` key, `meeting_key`, `summary_hash`, `seen_by person_id[]`, `due_at` (set by a webhook, cleared on fetch), `checked_at`, `deleted_at`, lease columns. Used to queue fetches, to skip extraction when the summary is unchanged, and to find erasure targets |
| `ledger.grants` | `(org_id, key_scope, person_id)` key, `source_id`, `granted_at`. Who can read a key scope because their own account holds it |
| `ledger.sharing` | `(org_id, person_id, source_id)` key, where a null source is the person's default, `shared boolean`, `updated_at`. Absent means not shared |

**Key scopes.**
- A Granola note is sealed under `ledger:<org>:<source>:note:<noteId>`, so one note can be shredded alone.
- The grants of a key scope are projected into `restricted_scopes.viewers` in the same transaction that appends its first event, so it fails closed.
- When an item is shared and in a chain, its `restricted_scopes` row is removed, which opens it to the org through the existing `scopeOpenTo` check. `ScopeProjection` owns this and re-runs on every grant, sharing, link and unlink change, so an item opens when it joins a chain and closes again when it is unlinked or sharing is turned off.
- So `visible()` and every read path stay as they are.

**Events.** These follow the envelope in `schema/envelope.ts`, and the transcript and the private notes are never fetched.

| Type | Subject | Event key | Title, text, url | Notes |
|---|---|---|---|---|
| `granola.note.published` | `meeting:<meetingKey>` | `note:<noteId>` | Meeting title; `summary_markdown`; `web_url` | `data`: `noteId`, `startsAt`, `endsAt`, attendees (name, email), organiser, section headers. Actor: the note owner (`email:user:<addr>`). A new version replaces the old one when the summary changes |
| `granola.action.noted` | `meeting-item:<meetingKey>:<itemKey>` | `note:<noteId>:item:<itemKey>` | The bullet's bold line; its description; `web_url` | `data`: `owner` (actor key or absent), `due` (date or absent), `section`. Ref `{ to: meeting:<meetingKey>, rel: replies_to }`, the context relation Slack thread replies use. Chain membership falls back to a `replies_to` parent's `part_of` chain (`store/chain-membership.ts`), so an item would inherit the meeting's chain if the meeting were a member. It isn't, because meetings join chains only through `touches` (see Linking), so each item joins chains on its own text |
| `granola.decision.noted` | the same as an action | the same | The decision | Timeline only, never an Inbox item |
| `granola.item.removed` | the item's subject | `…:removed:<summaryHash>` | — | Appended when an edit drops an item. It withdraws the item's ask |

**Meeting key.**
- It is `cal:<calendar_event_id>` when Granola gives one. Google gives every attendee the same event id, so two attendees' notes of one meeting share a subject.
- Otherwise it is `note:<noteId>`, so an ad hoc meeting is never merged on a guess.
- Whether Outlook calendar ids match across attendees is unverified; phase 2 checks it with two accounts.

**Item key.** It is a hash of the bullet's normalised bold line (lower case, punctuation and the owner's name stripped). The same action in two attendees' notes then lands on one subject, and the Log and timeline fold by subject, as they do for Slack deploys ([slack-deploys](../slack-deploys.md)).

**Linking.**
- The meeting event carries the summary text, so the existing extractor finds Linear ids, PR and commit URLs in it (`links/extract/*`).
- A meeting spans several pieces of work, so it joins chains through `touches` and never clusters them, which is the standup rule in [link-model](../link-model.md).
- Each action item is its own event with its own text, so "Fix the webhook retry (AUT-412)" clusters into AUT-412's chain.
- The judge needs a card label for `meeting:` subjects, as `refOf` has for `gmail:` (`links/judge/judge-prompt.ts`).

**Linking back to the note.**
- Every event carries the note's `web_url` (`https://notes.granola.ai/d/<id>`) and the section header it came from.
- Granola documents no per-section anchor, so the link opens the note and the row names the section ("Next Steps").
- If Granola adds anchors, only the `url` changes.

## Effect design

Everything follows the [effect skill](../../../.agents/skills/effect/SKILL.md) and the shape of the Slack, Gmail and Linear sources: one `Context.Tag` per service, a `Layer` for each implementation, Effect Schema at every boundary with types derived from it, `Clock` for all time, Effect schedules instead of loops, one `Effect.withSpan` per exported method, and `Effect.annotateLogs` with ids only. The key and the webhook secret are `Redacted` from the moment they are decoded and are never logged.

**Modules.** New code lives in `packages/ledger/src/sources/granola/` and `packages/ledger/src/personal/`.

| Module | Service | Responsibility |
|---|---|---|
| `granola/api/granola-schemas.ts` | — | `GranolaNote`, `GranolaNotePage`, `GranolaWebhookEndpoint`, the webhook body. Types are `typeof X.Type` |
| `granola/api/granola-api.ts` | `GranolaApi` | Port: `listNotes`, `getNote`, `createWebhook`, `deleteWebhook`. Errors are `Schema.TaggedError`s: `GranolaRevoked` (401, 403), `GranolaNoteGone` (`NOTE_NOT_FOUND`), `GranolaRateLimited { retryAfterSeconds }`, `GranolaUnreachable` |
| `granola/api/granola-api-live.ts` | `GranolaApiLive` | `HttpClient` with a 20-second timeout and the base URL from `Config`. A `RateLimiter` per connection (5 per second, burst 25), held in an `RcMap` keyed by connection id so it is shared across fibres and released when idle. `GranolaRateLimited` retries on `Schedule.exponential` capped at the `retry-after`, three times |
| `granola/api/granola-api-fake.ts` | `GranolaApiFake` | A `Ref`-backed fake with notes, edits, deletions, `401`, `429` and webhook capture. Used by unit tests, integration tests and the hermetic e2e tier |
| `granola/store/granola-connections.ts` | `GranolaConnections` | `bind`, `markBroken`, `disconnect`, `active`, `dueForSweep`. Key and secret go through `SealedTables` |
| `granola/store/granola-notes.ts` | `GranolaNotes` | `markDue`, `claimDue` (lease via `holdLease`), `recordCheck`, `knownSince`, `markGone` |
| `granola/connect/granola-connect.ts` | `GranolaConnect` | `connect` and `disconnect`, the steps in End to end 1 and 12, each a single `Effect.gen` with `Effect.acquireRelease` around the webhook so a failed connect deletes the endpoint it created |
| `granola/door/granola-door.ts` | `GranolaDoor` | Route `/webhooks/granola/:connectionId`. Looks up the connection's secret, verifies with `standardWebhooks`, dedups on `webhook-id` with `makeDeliveryGuard`, calls `GranolaNotes.markDue`, answers `202` |
| `granola/extract/summary-sections.ts` | — | Pure: summary markdown to sections and bullets |
| `granola/extract/item-facts.ts` | — | Pure: owner from an explicit name or "I" (via `identity/match/name-match.ts`), due date from an explicit date or weekday resolved against the meeting date, item key |
| `granola/extract/granola-extract.ts` | `GranolaExtract` | Runs the parsers and one `Jev` call per bullet on the `meetings` meter (`JevMeter`), returning `GranolaDelivery` |
| `granola/sync/granola-sync.ts` | `GranolaSync` | Three loops, each `Effect.repeat(Schedule.spaced(...))`: fetch due notes (every 5 seconds), sweep connections (each due every 15 minutes), re-read known notes (daily). `runOnce` is exported for tests |
| `granola/mapping/granola-adapter.ts` | `granolaAdapter` | A pure `SourceAdapterShape`, registered in `MapJob`'s own-adapter table like `gmailAdapter` and `linearAdapter`. Needs no services, because classification already happened in `GranolaExtract` |
| `granola/granola-live.ts` | `GranolaLive`, `GranolaWorkersLive` | Layer wiring, the same pattern as `SlackLive` and `SlackWorkersLive` (`Layer.scopedDiscard` with `Effect.forkScoped(sync.run)`) |
| `personal/grants.ts` | `Grants` | `grant`, `revoke`, `holders`, written inside the append transaction |
| `personal/sharing.ts` | `Sharing` | `get` and `set` for the person's default and per-connection overrides; appends `avazal.sharing.changed` |
| `personal/scope-projection.ts` | `ScopeProjection` | `project(scope)` inside the same transaction as any grant, sharing, link or unlink change, writing or removing `restricted_scopes` rows |

**Why classification runs before intake.** `SourceAdapterShape.map` returns `Effect<…, MappingFailed>` with no requirements, and every other adapter is pure. Running Jev in `GranolaExtract` and storing its answers in the delivery keeps the adapter pure, makes a replayed delivery map identically without paying for Jev again, and lets the mapping tests use fixed deliveries.

**Errors.** `GranolaRevoked` maps to `GranolaConnections.markBroken` and stops that connection's loops. `GranolaNoteGone` maps to `GranolaNotes.markGone` and the erasure path. `GranolaUnreachable` and an exhausted `GranolaRateLimited` leave the note due for the next pass. Store errors stay `StoreUnavailable`, as elsewhere. Each loop catches per connection, so one broken key never stops the others.

**Time.** `swept_at`, `due_at`, the 7-day Inbox window, the 14-day backfill and the 30-day broken grace are all computed from `Clock.currentTimeMillis`, so tests drive them with `TestClock.adjust`.

**HTTP API.** `granola.connect`, `granola.disconnect`, `sharing.get` and `sharing.set` join the Ledger sources API (`packages/ledger/src/api/sources`), with request and response schemas shared with the web client. Handlers only decode and call `GranolaConnect` or `Sharing`.

**Tests.**
- Unit, with `@effect/vitest` `it.effect`: the section parser and item facts as table tests; `granolaAdapter` over fixed deliveries; `GranolaSync.runOnce` against `GranolaApiFake` with `TestClock`, covering duplicate webhooks, an edit, a deletion, a `401`, a `429` and a lost webhook caught by the sweep.
- Integration (`test:integration packages/ledger`): the visibility matrix of phase 1 against Postgres, and two connections reading one shared note.
- E2E on the hermetic tier: connect with a fake key, see the meeting on Sources, the Do item in the Inbox and the meeting on a chain.

## Sharing model

**One rule, in words a member reads on Sources:**
- *Only me* (the default): what your connections bring in is visible to you.
- *Share with Autumn*: whatever of it joins a chain is visible to everyone at Autumn, and an action that names a teammate reaches their Inbox.
- Nothing else of yours is ever shown.

Formally, for an item `i`:

```
holders(i)  = people whose own connection holds i               (grants)
sharers(i)  = holders(i) with sharing on for that connection
audience(i) = holders(i)
            ∪ (sharers(i) ≠ ∅ ? owners(i) : ∅)
            ∪ (sharers(i) ≠ ∅ and i is in a chain ? org : ∅)
```

| Question | Answer |
|---|---|
| Default | Off for everyone, per principle 1, "quiet beats complete" ([principles](../principles.md)) |
| Where | One switch at the right of the *Personal* group header on Sources. Each personal connection row shows *Only me* or *Shared*, and its menu can override the default. The connect dialog asks only for the key. There is no per-source page and no new screen |
| Slack private channels | Not a personal connection and untouched by the switch. They keep today's restricted scope: visible only to the channel's connected members |
| Per item | Not in the first version. Later, if asked: *Make private* on one meeting from its event pane, which removes it from `sharers` |
| What sharing exposes | Granola: the meeting title, time, attendee names, AI summary, items and Granola link. Gmail: the kept message, which already has quoted text and signatures stripped (`gmail-relevance.ts`). Slack DMs: the message. Never: transcripts, Granola private notes, attachments, or anything outside a chain |
| Admins | No read beyond members'. They see who has connected Granola on Sources and can disconnect a member's connection (which erases it), but can't read it. This matches today's `visible()`, which ignores role |
| Sharing turned off | `sharers` is recomputed and org access ends in the same transaction. Teammates' Inbox items that came from your notes are withdrawn silently. Anything already copied out (a Linear issue made from it) stays |
| Disconnect | The Granola webhook endpoint is deleted, then the key. Your grants are removed. Any item nobody else holds is erased: an erasure row, then the note's key is destroyed. Items other connected people also hold stay for them |
| Member leaves the org | Treated as a disconnect, except that shared items already in a chain stay, as the org's record of the work (decision 4) |
| Key revoked or plan downgraded | A `401` or `403` shows *Disconnected* and *Reconnect* on the row and stops sync. After 30 days of that, it is erased like a disconnect, the same period Slack uses after uninstall |
| Audit | Every change appends `avazal.sharing.changed`, or `avazal.source.connected` and `avazal.source.disconnected`, on `person:<id>` with who and when, the way target changes are logged today |

Why one switch tied to chains:

- **Products that pick a level per source are hard to read.** Attio offers three levels for each mailbox, from metadata only to full access, and warns that full access can expose password-reset emails ([Attio](https://attio.com/help/reference/email-calendar/sharing-emails)). Fireflies has six audiences per meeting ([Fireflies](https://guide.fireflies.ai/articles/2474667467-share-meeting-recaps-with-teammates-participants-specific-people-user-groups-and-non-fireflies-users)).
- **The simplest products use one default plus a per-item exception.** Fathom has a "share all external calls" toggle plus a per-call switch ([Fathom](https://help.fathom.video/en/articles/449920)). Front keeps individual inboxes unshared unless you share a conversation or delegate ([Front](https://help.front.com/en/articles/2054)).
- **Tying "shared" to chains keeps personal mail and 1:1s private without a blocklist.** A password reset or a coffee chat never joins a chain. A customer call that mentions AUT-412 does.

## Dedup model

**One fact is stored once. Each person whose own account contains it holds a grant. Visibility is the union of the grants.** We only add a grant when the viewer's own connection independently returned the fact, so dedup never shows anyone something they couldn't already read.

| Source | Canonical key | Store | Notes |
|---|---|---|---|
| Granola note | `note_id` (one source, so one logical id) | Once | A note shared with a colleague is the same note id, so the colleague gets a grant |
| Granola meeting | `cal:<calendar_event_id>` | Each attendee's note is its own event on one subject | The notes differ, so each keeps its own summary and grants. The timeline folds them into one meeting row, and the viewer sees the summary they can read (their own first) |
| Granola item | `meeting-item:<meetingKey>:<itemKey>` | One subject; one event per note that contains it | The audience of the subject's ask is the union. Ask ids are keyed on the subject for this cue, so two notes never give one person two asks |
| Gmail message | RFC `Message-ID`, hashed | Once, in one org-level `gmail` source | The same mail in the sender's and the recipient's mailboxes. The per-mailbox parts (labels, `addressee`) move to the grant row |
| Gmail thread | Root `Message-ID` from `References` | The subject | Gmail's `threadId` differs between mailboxes, so it can't be the key |
| Slack message or DM | `channel:ts` | Once (already) | DMs reuse restricted scopes, with the connected DM members as viewers |

**Conflicts.** Two summaries of one meeting are never merged; each viewer sees the one they can read. When two notes disagree about an action's owner, it is left unowned and reaches no Inbox.

**Migrations, expand then contract.**

| # | What | Kind |
|---|---|---|
| `0038_personal_grants` | `ledger.grants` and `ledger.sharing`. Nothing reads them yet | Additive |
| `0039_granola` | `ledger.granola_connections` and `ledger.granola_notes` | Additive |
| Later (phase 5) | Gmail onto canonical keys and grants: expand by dual-writing, contract once verified. Planned when it starts | Expand, then contract |

Numbers are as of `main` at #1646. Whoever lands first takes the next free number.

## Extraction and Inbox rules

Granola already wrote the summary, so we parse it rather than summarise again.

1. **Parse the sections.** Split `summary_markdown` on `###` headers. Sections called Next Steps, Action items, To-dos or Follow-ups give action candidates: each top-level bullet, its bold line as the title and its paragraph as the text. Other sections give decision candidates only where a bullet reads as settled.
2. **Classify.** Each candidate gets one Jev call with yes/no questions: `assignsAction`, `isDecision` and `isTentative`, from the same question set the Inbox judge uses (`asks/judge/judge-call.ts`). Jev bills $0.042 per million input tokens (`packages/jev/src/jev.ts`). A note has about 2,000 tokens of summary and about 15 candidates, so classifying it costs about $0.0002. It runs only when `summary_hash` changes, under the org's existing spend safeguard, on a new `meetings` meter.
3. **Find the owner.** An owner is set only from an explicit name or an "I" in the bullet, matched to the meeting's attendees by `identity/match/name-match.ts`, then to their email identity. In a meeting where the note owner was the only attendee, they own every action. Otherwise an unattributed bullet has no owner. This is also Granola's own guidance.
4. **Read the due date.** It is set only from an explicit date or a weekday in the bullet, resolved against the meeting's date. Otherwise there is none.

**What reaches the Inbox.**
- Only `granola.action.noted` events, through a new cue in `asks/cues/ask-cues.ts`: kind **do** (a new `AskKind`), reason `meeting` (a new `AskReason`), `Addressing.Field` on `$.data.owner`, judge `required` as Gmail's is, so the item gets the `important` rating that sensitivity reads.
- The viewer must be the owner and must be in the item's audience.
- Meetings within the last 7 days only, so connecting never floods the Inbox with a backlog.
- Sensitivity applies through a new `meetings` note kind (`inbox/sensitivity.ts`, `note-picks.ts`). The default *quiet* setting shows an owned action only when the judge's `important` score clears the bar, and a person who picks *flag meetings* sees every action they own.

**When a Do item finishes.**
- **Done:** the owner marks it done, or a resolving event by the owner joins its chain (a PR merged, an issue closed).
- **Withdrawn:** an edit removes the bullet (`granola.item.removed`), the note is deleted, or sharing is turned off.
- Meetings, decisions and actions owned by someone else never reach an Inbox.

## Security and privacy

- **Least privilege.** The key is scoped to *Personal notes* only (public workspace notes would pull in other people's notes), with no delete permission. The webhook scope is `personal` only. We never request transcripts.
- **Encryption.** The key and the webhook secret are sealed like Slack tokens and held as `Redacted` in memory. Note bodies and items are sealed under the note's own key scope, so destroying that key shreds them (`packages/crypto`, `store/event-body.ts`).
- **Webhook door.** Each connection has its own secret, so a leaked secret can only forge deliveries for one person, and a forged delivery can only cause a fetch with that person's key, which returns their real note or nothing.
- **Prompt injection.**
  - Note text is data. It reaches Jev only inside a delimited field, and Jev returns only probabilities for fixed questions, so the text can't steer anything.
  - Owners and dates come from deterministic parsing, never from a model.
  - Refs come only from the existing regex extractor.
  - Nothing in a note can cause a fetch, a message or a trigger fire. Meeting events stay out of triggers until a customer asks.
- **Audit.** Connect, disconnect, sharing changes and erasures are appended to the ledger (see the sharing table).
- **What Charlie tells users.** "Avazal reads the AI summary of your Granola notes, never the transcript or your private notes. Only you see them unless you turn on *Share with Autumn*, and then only what joins a chain. Disconnecting deletes what only you brought in. You're still responsible for telling people you're using Granola." Granola puts that consent on the person taking notes ([Granola consent guide](https://docs.granola.ai/help-center/consent-security-privacy/getting-consent.md)).

## Designs

Paper, "Avazal · Ledger" → [Granola · personal sharing](https://app.paper.design/file/01M8Z6DZS7FB74MRE855AEDH5M/p-S-0). Every surface is drawn in light and dark. Boards 2 and 3 are the sharing directions not chosen and stay for the record.

| Board | Surface | What it fixes |
|---|---|---|
| 1 | Sharing direction A | The chosen model: one switch, chain-gated |
| 4 | Inbox · Do item | Row, pane, *Open note*, the meeting card and the chain the item joined; Done, Snooze, Dismiss |
| 5 | Chain · timeline and Linked | One meeting row with the items that joined this chain beneath it; one Linked row that opens the note |
| 6, 7 | Sources · Personal group | *Personal* header with the *Share with Autumn* switch; Granola and Gmail rows with *Shared* or *Only me* |
| 8 | Connect Granola | Dialog over Sources with the key field and *Get a key*, which opens Granola's API keys page. No sharing choice, because the switch already covers it |
| 9 | Row menu | *Share with Autumn* or *Only me* for this connection, *Open Granola*, *Disconnect* |
| 10 | Reconnect | A revoked key: *Disconnected* and *Reconnect*, the same treatment as Slack's row |

| Surface | Change |
|---|---|
| Sources | The *Personal* group and switch (6, 7), the connect dialog (8), the row menu (9) and the broken state (10). A key that fails validation shows the field's error state with the reason from Granola |
| Inbox | A **Do** item (4) |
| Chain timeline | One row per meeting, "<person> met about <meeting title>", folded by subject, expanding to the items that joined this chain (5) |
| Chain sidebar, Linked | One openable row per meeting: Granola icon, meeting title, date, opening the note. This fits #1646's rule that Linked lists only things you'd open (5) |
| Log | `granola.note.published` reads "met about"; items fold under their meeting |

## Phases

Each phase is one PR that can merge on its own, with `bun run check`, `typecheck`, `knip` and `test`, `test:integration packages/ledger` for store changes, and light and dark screenshots for UI.

| # | PR | Modules | Acceptance |
|---|---|---|---|
| 1 | **Grants and sharing** | Migration 0038, `Grants`, `Sharing`, `ScopeProjection`, `sharing.get` and `sharing.set`, audit events. No source uses them yet | Integration matrix over `visible()`: holder, non-holder, admin, unlinked caller, shared item outside a chain, shared item in a chain, owner of an action, sharing turned off, grant revoked. An item is readable by the org in the same transaction that links it to a chain, and unreadable in the same transaction that unlinks it or turns sharing off. Fails closed when the projection row is missing |
| 2 | **Granola source** | Migration 0039, `GranolaApi` with live and fake layers, `GranolaConnections`, `GranolaNotes`, `GranolaConnect`, `GranolaDoor`, `GranolaSync`, `granolaAdapter` (meeting event only), `GranolaLive` | Against the fake with `TestClock`: a duplicate webhook is a no-op, an edit appends a version, a deleted note is erased, a `401` marks the connection broken, a `429` backs off and succeeds, a lost webhook is caught by the next sweep, two people reading one shared note make one event with two grants, two attendees' notes share one subject, disconnecting one keeps the other. One manual run with Charlie's real key confirms the live schemas |
| 3 | **Items and Inbox** | `summary-sections`, `item-facts`, `GranolaExtract` on the `meetings` meter, item events in `granolaAdapter`, the **do** cue, `AskKind` and `AskReason` additions, the `meetings` sensitivity kind | Table tests over summary shapes (with owners, without owners, a solo meeting, an edited note). The Inbox shows only owned actions from the last 7 days; removing a bullet withdraws its item; quiet versus flag; two notes of one meeting with the same action give one Do item; disagreeing owners give none |
| 4 | **UI** | Sources *Personal* group and switch, connect dialog, row menu, broken state, Do item, timeline phrase, Linked row, Log, all pixel-matched to boards 4 to 10 | Playwright on the hermetic tier (`98-ledger-*`) with `GranolaApiFake`, production build, light and dark screenshots compared with the boards |
| 5 | **Gmail onto grants** | After Granola ships: canonical `Message-ID` keys, so sharing and dedup apply to Gmail | The same mail in two mailboxes is one event; disconnecting one keeps it for the other |
| — | **Slack DMs** | Only when a customer asks (principle 3) | — |

Phases 1 to 4 are about two weeks of one engineer's work.

## Risks

- **Granola plan gate.** Everyone who connects needs Business. A teammate on Basic can't connect; there is no fallback in this plan.
- **Granola terms.** Unread, see decision 2. If server-side sync isn't allowed, this stops at research.
- **Calendar ids.** If Outlook ids differ between attendees, meeting dedup degrades to per-note on Outlook. Nothing breaks; the timeline shows two rows.
- **Owner extraction is conservative.** Next Steps bullets often name no owner, so in meetings with several people few actions reach the Inbox. That follows principle 1. If Charlie wants more, the lever is a generative extractor over the summary, at a new model cost.
- **Shared plus chain is a dynamic audience.** If the projection ever missed a link or unlink, an item would be wrongly open or closed. Running it inside the same transaction as the change, with phase 1's timing check, guards it.

## Decisions only Charlie can make

1. **Granola plan.** Does everyone at Autumn who'd connect have Business, or is it worth $14 a person?
2. **Terms.** Should someone read Granola's Platform Terms (a PDF) or ask Granola directly before phase 2?
3. **What sharing exposes.** "Only what joins a chain" (recommended), or "everything my connections capture"?
4. **Leaving the org.** Keep shared chain items when a member leaves (recommended), or erase everything they brought in?
5. **Action owners.** Stay conservative (only explicit owners reach an Inbox, recommended), or add a generative extractor to infer owners?

## Sources

Granola: [API introduction](https://docs.granola.ai/introduction), [List notes](https://docs.granola.ai/api-reference/list-notes), [Get note](https://docs.granola.ai/api-reference/get-note), [Webhooks](https://docs.granola.ai/webhooks), [Create webhook endpoint](https://docs.granola.ai/api-reference/create-webhook-endpoint), [API help](https://docs.granola.ai/help-center/sharing/integrations/granola-api), [MCP](https://docs.granola.ai/help-center/sharing/integrations/mcp), [Sharing controls](https://docs.granola.ai/help-center/consent-security-privacy/sharing-controls.md), [Pricing](https://www.granola.ai/pricing), [Airbyte connector](https://docs.airbyte.com/integrations/sources/granola). Comparable products: [Attio email sharing](https://attio.com/help/reference/email-calendar/sharing-emails), [Attio privacy guide](https://attio.com/help/reference/how-to-guides/manage-email-and-calendar-privacy-across-your-workspace), [Fireflies privacy](https://guide.fireflies.ai/articles/5319481450-how-to-configure-privacy-settings-for-your-meeting-recaps), [Fathom team library](https://help.fathom.video/en/articles/449920), [Front individual inbox](https://help.front.com/en/articles/2054), [Front delegation](https://help.front.com/en/articles/2143). Effect: [RateLimiter](https://effect-ts.github.io/effect/effect/RateLimiter.ts.html), [RcMap](https://effect-ts.github.io/effect/effect/RcMap.ts.html), [Schedule](https://effect.website/docs/scheduling/introduction/).
