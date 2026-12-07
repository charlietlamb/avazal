# Granola, personal connections and sharing

**Status: plan for Charlie to approve. Nothing is built.** Charlie, 2026-12-07: "a granola connector and then taking meeting notes and then adding them as actions in the inbox or just events as well … this should be personal and then maybe we can have a setting to share with other ppl in the org … maybe we can have this with all personal connections and then a way to deduplicate … keep the product easy to understand and simple … a way of linking the granola notes (might have to break this down into many items)". Vendor facts below were read on 2026-12-07 from the pages cited. Code references are to `main` at #1646.

## Recommendation

1. **Granola through its public API, one personal key per person.** Each member pastes a Granola API key scoped to *Personal notes*. We register a Granola webhook with that key, fetch each note when it is generated or edited, and sweep every 15 minutes with `updated_after` to catch anything a webhook missed. It needs Granola Business ($14 per user per month) for each person who connects. The fallback is Granola's hosted MCP over OAuth, which has a one-click Connect button and works on the free plan, but returns text formatted for an assistant and has no push.
2. **Personal by default, one sharing switch for every personal connection.** Whatever your Granola, Gmail or Slack DMs bring in is visible to you alone. One setting on Sources, *Share with Autumn*, is off by default. When it's on, anything from your connections that becomes part of a chain is visible to the org, and an action item that names a teammate reaches that teammate's Inbox. Everything else stays yours. A connection can override the default from its row. Admins get no special read access.
3. **A meeting becomes one meeting event plus its items.** The note is one event on the meeting's chain timeline and one openable link in the chain's Linked list, pointing at the Granola note. Each action item and decision in the note becomes its own small event, so each can join its own chain. Only action items owned by the viewer reach the Inbox, as a new **Do** item, and only when the Inbox sensitivity lets them through. We never fetch the transcript or the private typed notes.
4. **One fact, many grants.** Every personal source stores a fact once under a canonical key: the calendar event for a meeting, the RFC `Message-ID` for an email, `channel:ts` for a Slack message. Each connected person whose own account contains the fact holds a grant to it. Visibility is the union of the grants. Disconnecting removes your grants, and a fact nobody holds any longer is erased and its key destroyed.
5. **Small PRs, Granola first.** Grants and the sharing setting come first, then the Granola source, then items and the Inbox, then the UI. Gmail moves onto grants afterwards. Slack DMs wait for a customer to ask.

## What exists today

- **Personal sources are private by source, not by item.** A Gmail mailbox is its own source with `sources.private_to = person` (`packages/ledger/src/sources/gmail/gmail-connections.ts`). `visible()` hides a private source's events from everyone else, admins included (`packages/ledger/src/store/visible.ts`). Disconnecting Gmail disables the source but erases nothing.
- **Slack already has the shape we want.** There is one org-level `slack` source per Slack workspace, with personal connections into it (`ledger.slack_connections`). Each message is stored once under `channel:ts`. A private channel's events sit under a restricted key scope whose `viewers` are the connected members of that channel (`ledger.restricted_scopes`, `sources/slack/store/connection-repository.ts`). `visible()` checks that list on every read ([plan §8, Slack](../plan.md)).
- **Dedupe is per source.** `logicalId = <sourceId>:<eventKey>` (`intake/map-delivery.ts`), so the same email in two people's mailboxes is two events today.
- **Bodies are sealed per key scope** `ledger:<org>:<source>[:<target>]`, and destroying a key shreds its events (`store/event-body.ts`, `packages/crypto`). Erasure rows hide events by message, channel or source (`store/erasure.ts`).
- **The linker and the ask deriver read every source** (the `wholeOrg` audience) and apply `visible(viewer)` when reading. A private item can therefore join a chain without becoming readable to the org, which is what the Inbox plan asks for ([inbox §2.5](../inbox.md)).
- **Migrations** live in `packages/ledger/drizzle-ledger/`. The latest is `0037_inbox_settings.sql`, so the next free number is **0038**.

## Ingestion route

| Route | Connect | Push | Plan | Shape | Verdict |
|---|---|---|---|---|---|
| **Public API, personal key** | Paste a `grn_` key made under Settings → Connectors → API keys, scope *Personal notes* | Webhooks `note.generated`, `note.edited` and `note.access_granted`, signed with Standard Webhooks; the payload carries the note id only | Business or Enterprise | Typed JSON: owner, attendees, `calendar_event`, `folder_membership`, `summary_markdown`, `web_url`, and the transcript only if asked | **Recommended** |
| Hosted MCP (`mcp.granola.ai/mcp`) | OAuth 2.1 with dynamic client registration and PKCE, one click | None | Free plan: last 30 days and no transcripts. Paid: everything | Text formatted for an assistant, with instructions inside; no stable schema | Fallback for people not on Business |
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
- **No delete or unshare event.** So the sweep must re-read known notes to catch both.
- **Enterprise admins can switch off member keys or transcript access** ([Granola API help](https://docs.granola.ai/help-center/sharing/integrations/granola-api)).

The MCP route is real but second-class. Third parties confirm it uses dynamic client registration and has no API-key option ([C1](https://www.c1.ai/docs/product/admin/mcp-server/granola), [Dtwo](https://docs.dtwo.ai/docs/mcp-server-granola)), and Granola describes it as "built for AI assistants" ([Granola MCP](https://docs.granola.ai/help-center/sharing/integrations/mcp)). Its output carries instructions written for an assistant (for example "unattributed bullets in a multi-attendee meeting do not belong to the note creator"), so we would be parsing prose. Granola's Platform Terms are published only as a PDF that our fetch could not read, so whether server-side sync over either route is allowed must be confirmed before launch (open question 2).

Charlie's own Granola account reports an MCP plan of `plus`, which isn't one of the plans on [the pricing page](https://www.granola.ai/pricing) (Basic, Business at $14, Enterprise from $35). Whether Autumn has API access is therefore unconfirmed (open question 1).

## Data model

One org-level `granola` source, like Slack, with one personal connection per person. The same Granola note read through two connections therefore has one logical id.

| Piece | Shape |
|---|---|
| `ledger.granola_connections` | `(org_id, source_id, person_id)` key, `user_id`, `granola_email`, `api_key` (sealed, AAD `ledger.granola_connections:<org>:<source>:<person>`), `webhook_endpoint_id`, `webhook_secret` (sealed), `swept_at`, `state` (`active`, `broken`, `disconnected`), `connected_at` |
| `ledger.granola_notes` | `(org_id, source_id, note_id)` key, `meeting_key`, `summary_hash`, `seen_by person_id[]`, `checked_at`, `deleted_at`. Used to re-check notes, to skip extraction when the summary is unchanged, and to find erasure targets |
| `ledger.grants` | `(org_id, key_scope, person_id)` key, `source_id`, `granted_at`. Who can read a key scope because their own account holds it |
| `ledger.sharing` | `(org_id, person_id, source_id)` key, where a null source is the person's default, `shared boolean`, `updated_at`. Absent means not shared |

**Key scopes.**
- A Granola note is sealed under `ledger:<org>:<source>:note:<noteId>`, so one note can be shredded alone.
- The grants of a key scope are projected into `restricted_scopes.viewers` in the same transaction that appends its first event, so it fails closed.
- When an item is shared and in a chain, its `restricted_scopes` row is removed, which opens it to the org through the existing `scopeOpenTo` check. A projection job owns this and re-runs on every grant, sharing, link and unlink change, so an item opens when it joins a chain and closes again when it is unlinked or sharing is turned off.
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
| Where | One switch at the top of a *Personal* group on Sources. Each personal connection row (Granola, Gmail, later Slack DMs) shows *Only me* or *Shared* and can override the default from its menu. There is no per-source page and no new screen |
| Slack private channels | Not a personal connection and untouched by the switch. They keep today's restricted scope: visible only to the channel's connected members |
| Per item | Not in the first version. Later, if asked: *Make private* on one meeting from its event pane, which removes it from `sharers` |
| What sharing exposes | Granola: the meeting title, time, attendee names, AI summary, items and Granola link. Gmail: the kept message, which already has quoted text and signatures stripped (`gmail-relevance.ts`). Slack DMs: the message. Never: transcripts, Granola private notes, attachments, or anything outside a chain |
| Admins | No read beyond members'. They see who has connected Granola on Sources and can disconnect a member's connection (which erases it), but can't read it. This matches today's `visible()`, which ignores role |
| Sharing turned off | `sharers` is recomputed and org access ends on the next read. Teammates' Inbox items that came from your notes are withdrawn silently. Anything already copied out (a Linear issue made from it) stays, and the setting says so |
| Disconnect | The Granola webhook endpoint is deleted, then the key. Your grants are removed. Any item nobody else holds is erased: an erasure row, then the note's key is destroyed. Items other connected people also hold stay for them |
| Member leaves the org | Treated as a disconnect, except that shared items already in a chain stay, as the org's record of the work (open question 4) |
| Key revoked or plan downgraded | A `401` or `403` marks the connection *Reconnect* on Sources and stops sync. After 30 days of that, it is erased like a disconnect, the same period Slack uses after uninstall |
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

**Migration, expand then contract.**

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
- Only `granola.action.noted` events, through a new cue: kind **do**, reason `meeting`, addressed to `data.owner`, judge `required` as Gmail's is, so the item gets the `important` rating that sensitivity reads.
- The viewer must be the owner and must be in the item's audience.
- Meetings within the last 7 days only, so connecting never floods the Inbox with a backlog.
- Sensitivity applies through a new `meetings` note kind (`inbox/sensitivity.ts`, `note-picks.ts`). The default *quiet* setting shows an owned action only when the judge's `important` score clears the bar, and a person who picks *flag meetings* sees every action they own.

**When a Do item finishes.**
- **Done:** the owner marks it done, or a resolving event by the owner joins its chain (a PR merged, an issue closed).
- **Withdrawn:** an edit removes the bullet (`granola.item.removed`), the note is deleted, or sharing is turned off.
- Meetings, decisions and actions owned by someone else never reach an Inbox.

**Edits and lifecycle.**
- `note.generated` and `note.edited` webhooks are verified at the door and stored as deliveries keyed on `event_id`, so a retry is a no-op. The note is then fetched.
- The sweep runs every 15 minutes per connection: `GET /v1/notes?updated_after=<swept_at>`, paged with `cursor`.
- Each day the sweep re-reads every note it knows from the last 30 days. A non-null `deleted_at` or a `NOTE_NOT_FOUND` means the note was deleted or unshared, so that person's grant is removed, and the note is erased if nobody else holds it. Both are needed: Granola shows `deleted_at` only to keys that read all workspace notes, so a personal key usually sees `NOTE_NOT_FOUND` ([List notes](https://docs.granola.ai/api-reference/list-notes)).
- A changed `summary_hash` appends a new version of `granola.note.published`, re-runs extraction, appends any new item events and appends `granola.item.removed` for bullets that are gone.
- An unchanged hash appends nothing, so upserts are idempotent.
- Backfill on connect covers the last 14 days. Older notes stay in Granola.

## Security and privacy

- **Least privilege.** The key is scoped to *Personal notes* only (public workspace notes would pull in other people's notes), with no delete permission. The webhook scope is `personal` only. We never request transcripts.
- **Encryption.** The key and the webhook secret are sealed like Slack tokens. Note bodies and items are sealed under the note's own key scope, so destroying that key shreds them (`packages/crypto`, `store/event-body.ts`).
- **Prompt injection.**
  - Note text is data. It reaches Jev only inside a delimited field, and Jev returns only probabilities for fixed questions, so the text can't steer anything.
  - Owners and dates come from deterministic parsing, never from a model.
  - Refs come only from the existing regex extractor.
  - Nothing in a note can cause a fetch, a message or a trigger fire. Meeting events stay out of triggers until a customer asks.
- **Audit.** Connect, disconnect, sharing changes and erasures are appended to the ledger (see the sharing table).
- **What Charlie tells users.** "Avazal reads the AI summary of your Granola notes, never the transcript or your private notes. Only you see them unless you turn on *Share with Autumn*, and then only what joins a chain. Disconnecting deletes what only you brought in. You're still responsible for telling people you're using Granola." Granola puts that consent on the person taking notes ([Granola consent guide](https://docs.granola.ai/help-center/consent-security-privacy/getting-consent.md)).

## UI touchpoints

No new page and no new screen. Designs are in Paper, "Avazal · Ledger" → "Granola · personal sharing".

| Surface | Change |
|---|---|
| Sources | A *Personal* group: the sharing switch, then one row per personal connection (Granola and Gmail; Slack private channels stay in the Slack section) with *Only me* or *Shared*. Connect Granola opens a dialog that asks for the key, with a link to Granola's key page. A broken key shows *Reconnect* |
| Inbox | A **Do** item: the action's title, "from <meeting title>" with the Granola mark, the due date if there is one, and **Open note**. The same Done, Snooze and Dismiss as other items |
| Chain timeline | One row per meeting, "<person> met about <meeting title>", folded by subject. It expands to the items of that meeting that joined this chain |
| Chain sidebar, Linked | One openable row per meeting: Granola icon, meeting title, date as the detail, opening the note. This fits #1646's rule that Linked lists only things you'd open. Items don't get their own rows |
| Log | `granola.note.published` reads "met about"; items fold under their meeting |

## Phases

Each phase is one PR that can merge on its own, with `bun run check`, `typecheck`, `knip` and `test`, `test:integration packages/ledger` for store changes, and light and dark screenshots for UI.

| # | PR | Acceptance |
|---|---|---|
| 1 | **Grants and sharing.** Migration 0038, the projection job (grants, sharing, link and unlink into `restricted_scopes`), `sharing.get` and `sharing.set` (the person's own default and per-connection overrides), audit events. No source uses them yet | Integration matrix over `visible()`: holder, non-holder, admin, unlinked caller, shared item outside a chain, shared item in a chain, owner of an action, sharing turned off, grant revoked. Timing: an item is readable by the org in the same transaction that links it to a chain, and unreadable in the same transaction that unlinks it or turns sharing off. Fails closed when the projection is missing |
| 2 | **Granola source.** Migration 0039, a `GranolaApi` port with a live layer and a hermetic fake, Connect with key validation (list one note), webhook registration, door route with `standardWebhooks`, the 15-minute and daily sweeps, `granola.note.published` keyed on the meeting, disconnect with erasure | Fake-server tests: a duplicate webhook is a no-op, an edit appends a version, a deleted note is erased, a `401` marks *Reconnect*, two people reading one shared note make one event with two grants, two attendees' notes share one subject, disconnecting one keeps the other |
| 3 | **Items and Inbox.** Section parser, Jev classification on a `meetings` meter, `granola.action.noted`, `granola.decision.noted` and `granola.item.removed`, the **do** cue with ask ids keyed on the item subject, the `meetings` sensitivity kind | Table tests over summary shapes (with owners, without owners, a solo meeting, an edited note), Inbox shows only owned actions from the last 7 days, removing a bullet withdraws its item, quiet versus flag, two notes of one meeting with the same action give one Do item, disagreeing owners give none |
| 4 | **UI.** Sources *Personal* group and switch, Granola connect dialog, Do item, timeline phrase, Linked row, Log | Playwright on the hermetic tier (`98-ledger-*`), production build, light and dark screenshots |
| 5 | **Gmail onto grants.** After Granola ships: canonical `Message-ID` keys, so sharing and dedup apply to Gmail | The same mail in two mailboxes is one event; disconnecting one keeps it for the other |
| — | **Slack DMs.** Only when a customer asks (principle 3) | — |

Phases 1 to 4 are about two weeks of one engineer's work.

## Risks

- **Granola plan gate.** Everyone who connects needs Business. A team on the free plan can't connect until the MCP fallback exists.
- **Granola terms.** Unread, see open question 2. If server-side sync isn't allowed, this stops at research.
- **Calendar ids.** If Outlook ids differ between attendees, meeting dedup degrades to per-note on Outlook. Nothing breaks; the timeline shows two rows.
- **Owner extraction is conservative.** Next Steps bullets often name no owner, so in meetings with several people few actions reach the Inbox. That follows principle 1. If Charlie wants more, the lever is a generative extractor over the summary, at a new model cost.
- **Shared plus chain is a dynamic audience.** If the phase 1 projection job ever lags a link or unlink, an unlinked item stays open. Phase 1's timing check guards it.

## Decisions only Charlie can make

1. **Granola plan.** Does Autumn have Business, or is it worth $14 a person? If not, should we build the MCP fallback first?
2. **Terms.** Should someone read Granola's Platform Terms (a PDF) or ask Granola directly before phase 2?
3. **What sharing exposes.** "Only what joins a chain" (recommended), or "everything my connections capture"?
4. **Leaving the org.** Keep shared chain items when a member leaves (recommended), or erase everything they brought in?
5. **Action owners.** Stay conservative (only explicit owners reach an Inbox, recommended), or add a generative extractor to infer owners?

## Sources

Granola: [API introduction](https://docs.granola.ai/introduction), [List notes](https://docs.granola.ai/api-reference/list-notes), [Get note](https://docs.granola.ai/api-reference/get-note), [Webhooks](https://docs.granola.ai/webhooks), [Create webhook endpoint](https://docs.granola.ai/api-reference/create-webhook-endpoint), [API help](https://docs.granola.ai/help-center/sharing/integrations/granola-api), [MCP](https://docs.granola.ai/help-center/sharing/integrations/mcp), [Sharing controls](https://docs.granola.ai/help-center/consent-security-privacy/sharing-controls.md), [Pricing](https://www.granola.ai/pricing), [Airbyte connector](https://docs.airbyte.com/integrations/sources/granola). Comparable products: [Attio email sharing](https://attio.com/help/reference/email-calendar/sharing-emails), [Attio privacy guide](https://attio.com/help/reference/how-to-guides/manage-email-and-calendar-privacy-across-your-workspace), [Fireflies privacy](https://guide.fireflies.ai/articles/5319481450-how-to-configure-privacy-settings-for-your-meeting-recaps), [Fathom team library](https://help.fathom.video/en/articles/449920), [Front individual inbox](https://help.front.com/en/articles/2054), [Front delegation](https://help.front.com/en/articles/2143).
