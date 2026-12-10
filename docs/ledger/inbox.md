# Inbox: plan

The Inbox is the ledger page that lists the places where the next move is yours. This plan covers it end to end: the model, what is stored, the Effect modules, the API, the web page, and the PRs in order with their tests and gates.

Design source: Paper file "Avazal · Ledger", page "Inbox", boards 15 to 15h and the chain aside 02h, specified in [the Inbox spec](../design/inbox-spec.md). They replace 14a′ (`PMO-2`) and sit in the shell of "Chains · dashboard" D1 (`LR7-0`). [The ledger plan](plan.md) stays the source of truth for everything the Inbox builds on. This document adds a phase to it (§16, phase 12).

## 1. Decisions

### 1.1 Made in this plan

| Decision | Why |
|---|---|
| Three objects. An event is what happened, a chain is the work it is about, and an ask is one person's open move. An Inbox item is derived from an ask when it is read, never stored. | No second timeline and no copied chain state. Board state is already derived at read time (`boardOf` in `store/work-headline.ts`). |
| Only two things are stored: the model's answers about a message (ask labels) and each person's private marks. Asks are a projection that rebuilds from events, labels and identities. | The rule work items follow: logs and model answers are kept, and the rest re-derives. |
| A reply answers a question but parks a request. A parked request waits on its chain and comes back as **Tell** when the chain finishes. | This is the Workspace's Owed loop (open, claimed, shipped, told, done) moved onto chains. "Shipped" becomes a chain fact instead of PR columns on a tracking row. |
| One item per person per thread. A later ask in the thread bumps the item. | The thread root comes from `links/jobs/thread-roots.ts`, the linker's own root resolution. |
| Where an ask can come from is data: a seed of ask cues, one row per event type. | A new source adds rows, not branches. The link model treats relations the same way. |
| Wakes are derived, not recorded. A chain that ships changes the item's stage on the next read, and a link that flaps changes it back. Nothing is sent, so nothing can be sent twice. | Notifications are later work, and they use phase 6 triggers with their fire dedupe rather than a second wake system. |
| The Inbox shares contracts with the Workspace through a new `packages/asks` and nothing else: the Jev ask questions, their threshold and the mark schema. | The ledger may not import Workspace packages (plan §14). The Workspace's Owed screen moves onto the ledger Inbox later (§11), and its tracking code is then deleted. |
| The Jev client moves out of `links/judge/jev-judge.ts` into `packages/jev`, which the boundary allowlist already names. Link and ask judgements share it, and one metered reservation covers both. | Plan 5b.1 calls for this package. Today the judge reserves nothing against the spend safeguard (§11), and this closes that gap once. |
| The page lives at `/inbox` on www. The web app stops redirecting `/inbox` to `/w/inbox`, and the desktop keeps the redirect. | No one depends on the old link yet. The desktop shows only the Workspace. |
| Item titles are the ask's own words in the first release, with leading mentions removed. Model-written titles are later work (§11). | Jev answers with numbers, not text. Titles need the same `LanguageModel` layer as drafts. |
| The Inbox is read-only toward its sources. It never posts to Slack, GitHub or Linear. The person answers where the ask was made, and that event resolves the item. | Charlie's answer (§1.2). Replying from the Inbox is later work (§11). |
| What resolves an ask is data, like what makes one: a seed of resolve cues (§2.3). A new way to close an item adds a row. | Related events close items without a branch per source. |
| Needs you is ordered by priority, then by the latest ask. Actionable customer follow-ups come first. | The top row is the thing that needs you most (Granola, 4 and 6 Dec). |
| Marks are private state in a keyed table, not events. Claims, replies and decisions are events, because they happened. | Your triage is yours. The chain's Waiting section never reads marks. |

### 1.2 Answered by Charlie

| Question | Answer |
|---|---|
| How does a reply typed in the Inbox reach Slack? | It doesn't, in the first release. The Inbox is read-only toward Slack: the detail ends in **Open in Slack** (or **Open on GitHub**), and the new event from the person's reply resolves the item. Replying from the Inbox is later work. |
| May an admin choose Slack Connect (shared) channels? | Not in the first release. `slack-targets.ts` keeps refusing them. Customer asks arrive when a teammate relays them, as on 14a′ (Maya in `#support`). |
| Does an assignment with no ask create an item? | No. It is work you own, so it shows on Chains. |
| Sidebar or icon rail on the Inbox page? | Sidebar, as on every other dashboard page. |

The Inbox's own actions stay: marks (done, snooze, not mine, not an ask) are private triage, and **+** links the thread to a chain through `links.decide`. Neither writes to a source.

## 2. The model

### 2.1 Objects

| | Event | Chain | Ask | Inbox item |
|---|---|---|---|---|
| Answers | What happened? | What work is this about, and where is it? | Who was asked to move, by whom, and where does the answer go? | Is it my move now, and why? |
| Made by | A source | The work deriver, from joining links | The ask deriver, from cues, labels and identities | `itemOf`, at read time |
| Stored | Yes | Membership is a projection | A projection with seq ranges | No |
| Seen by | The org | The org | The org, for shared sources | Only its addressee |

### 2.2 What makes an ask

An ask comes from an event whose type has a cue. The cue names the kind, the reason, who is addressed and whether the judge must agree.

| Event type | Kind | Reason | Addressed | Judge |
|---|---|---|---|---|
| `slack.message.posted` | Reply | `mention` | `data.mentions`, as `slack:user:{data.teamId}:{id}` | `filter`: an ask unless the label says nothing is asked |
| `slack.message.posted`, as a thread reply | Reply | `thread` | The author of the thread root | `required`: an ask only when the label says so |
| `github.pull_request.review_requested` | Decide | `review` | `data.requestedReviewer`, as `github:user:{login}` | `none` |

Rules that apply to every cue:

- The asker is the event's actor. A person never asks themselves, and bot actors never ask.
- A thread reply asks the root author only when it is not addressed elsewhere: it mentions nobody, and the last message before it from someone else is not a bot's. A reply to an agent in your thread is the agent's to answer, while a mention of you there still asks you.
- Addressed actors stay actor keys. Reads resolve them to people through `personActors`, so an identity confirmed later lights up asks already stored.
- The thread root is the item's key. A second ask in the same thread to the same person moves the ask's `lastEventId` and closes its old seq range.
- `filter` without a judge makes an ask, so mentions work with AI linking off. `required` without a judge makes none.
- Edits never ask again. A deleted or erased message hides its ask, because reads check the ask's last event through `visible(viewer)`.

The judge asks Jev every question the message's cues need, in one call. `asksAction` is the Workspace's question, moved unchanged into `packages/asks`. `requestsWork` is new: the message asks for something to be done, fixed, built, sent or changed, as opposed to information or an opinion. `answers` and `withdraws` belong to resolve cues (§2.3): the message answers the open ask above it, or the asker takes the ask back ("never mind, sorted"). For those two, Jev's input is the open ask's text followed by the message. Every question uses `ASKS_THRESHOLD = 0.75`, the Workspace's value, defined once.

### 2.3 How an item moves

`itemOf(ask, facts, mark, now)` is one pure function. It reads these facts about the ask's thread:

- **S**: the seq of the latest ask.
- **A**: the first resolving event after S, from the resolve cues below, with who resolved it: the addressee, a teammate, or the asker.
- **C**: the chain the thread belongs to now, through a joining link (`JOINING` in `work/store/bridges.ts`).
- **P**: the ask is parked. The ask is a request (`requestsWork` at or over the threshold, or no label and the thread was in a chain at A), and the thread was in a chain at A or later.
- **F**: the chain's latest finish after A: shipped, closed or canceled, with the event that set it. A finish is F only when no `avazal.work.reopened` follows it before T, and, once T exists, only when a reopen sits between that T and the finish. So reopened and not yet told is Waiting, a redeploy after T stays Done, and a new Tell comes only from a reopen: row 10, or a reopen and then a new finish (row 12).
- **T**: the first post by the addressee on the thread after F.
- **R**: an `avazal.work.reopened` on the chain after T.
- **M**: the viewer's mark.

A resolve cue says which event, on the ask's thread, resolves which kind of ask, by whom, and whether the judge must agree. Like ask cues, they are seed rows, and a new way to close an item adds a row.

| Ask kind | Event type | By | Judge | Resolved as |
|---|---|---|---|---|
| Reply | `slack.message.posted` | The addressee | `none` | Answered |
| Reply | `slack.message.posted` | Anyone but the addressee and the asker | `required`: `answers` | Answered by a teammate |
| Reply | `slack.message.posted` | The asker | `required`: `withdraws` | Withdrawn |
| Decide | `github.review.approved`, `github.review.changes_requested`, `github.review.commented` | The addressee | `none` | Answered |
| Decide | `github.pull_request.merged`, `github.pull_request.closed` | Anyone | `none` | Answered |
| Decide | `github.pull_request.review_request_removed` | Anyone, when `data.requestedReviewer` is the addressee | `none` | Withdrawn |

An addressed request that explicitly asks someone to act on a single GitHub PR or Linear issue can also attach to that work without merging chains. The linked PR merging or closing, or the linked Linear issue moving to a completed, closed, or canceled state, counts as a finish after the ask. The Inbox and work timeline use the original provider event. An incidental mention, multiple work references (even if some are unresolved), a Linear URL from another workspace, a rejected link, or activity on another subject does not qualify. A Slack reply after the provider event finished the ask does not move it back to Waiting.

A top-level Slack message can answer or withdraw an ask without using Slack’s thread reply. When someone posts in a connected channel, code gathers the reply asks in that channel that are still in an Inbox (Needs you, including Tell) and that the poster is part of: as addressee, as asker, or as a teammate who replied in the ask’s thread. Up to eight of the newest go to Jev in one `channelAnswer` choice: the post answers ask N, withdraws ask N (only the asker’s own asks), continues the poster’s earlier message (offered only when the poster asked one of them), or none. There is no time limit and no “latest ask” rule. An answer links the post to the ask’s existing chain and resolves it as a thread reply would; a withdrawal resolves it as withdrawn. Editing or deleting the post removes that connection. When a merge or work-request link arrives after the addressee’s post was already scanned, the post is gathered again so it can clear the resulting Tell.

Only an answer by the addressee can park a request. An answer by a teammate and a withdrawal are always Done, with that event as the cause ("Dan answered", "Maya withdrew").

The first row that matches wins.

| # | When | Stage | Shown as | Cause on the row |
|---|---|---|---|---|
| 1 | M is `not_ask` or `not_mine` | Hidden | | |
| 2 | M is `done`, at or after S | Done | | |
| 3 | M snoozes it past now | Hidden | | |
| 4 | Decide, and A exists | Done | | |
| 5 | Decide | Needs you | Decide | The request |
| 6 | Reply, no A, and C finished after S | Done | | The finish: the chain answered it |
| 7 | Reply, no A | Needs you | Reply | The latest ask |
| 8 | A exists, and not P | Done | | A, when someone other than the addressee resolved it |
| 9 | P, and the thread is in no chain now | Needs you | Reply | "No longer linked to ENG-409" |
| 10 | P, T exists, and R exists | Needs you | Tell | The reopen |
| 11 | P, and T exists | Done | | |
| 12 | P, and F exists | Needs you | Tell | The finish |
| 13 | P | Waiting | | The answer |

An explicit promise to update a customer when a fix goes live follows a stricter path. The addressee’s promise in the original Slack thread survives repeat mentions and later requests that refresh the same ask, waits through merge and becomes Tell only on a successful production deployment whose shipped commit belongs to a linked PR. The addressee’s customer-facing update in that thread closes it; an internal note, acknowledgment, or bot message does not. Jev judges the language, not whether the change is live.

This applies to promises processed by the ask deriver after upgrade. Organizations with an already-advanced cursor keep their existing asks and marks; unlabeled historical promises retain ordinary Inbox behavior. The existing epoch reset rebuilds all asks and may prune marks for any asks not recreated, so this change does not trigger that reset.

Tell is worded by the finish. A successful deploy event on a chain member reads "is live". A merge with no deploy source for its repository reads "fixed, rolling out", as the Workspace says today. A closed or canceled chain reads "won't ship", because the asker is still owed that answer.

Merged chains need no rule: reads follow `merged_into`, and membership moves with the merge. A rejected link removes the thread from the chain, so row 9 applies.

The exit line at the foot of an item comes from the same facts, as data the web phrases:

| Stage | Exit |
|---|---|
| Reply, thread in a chain | Leaves your inbox when you reply in `# support` or ENG-409 ships |
| Reply, no chain | Leaves your inbox when you reply in `# support` |
| Waiting | Comes back when ENG-409 ships |
| Tell | Leaves your inbox when you tell Maya in `# support` |
| Decide | Leaves your inbox when you review #1192 |

### 2.4 Order

Needs you is grouped into tiers, then ordered by `lastAskedAt`, newest first, then by ask id. A customer follow-up (the promised fix is live and the customer is still owed an update) leads its tier. The same key is used for ordering and pagination. Tiers come from Jev's stored scores and from facts, never from a fixed rank per kind:

| Tier | When |
|---|---|
| Now | Jev judged it `blocking`, changes were requested, the Linear issue is urgent, or Jev's `important` score clears the quiet bar (0.6) |
| Next | Everything else under 7 days old |
| Later | 7 days old or more, or your own open PR |

Waiting is ordered by `lastAskedAt`. Board 15's rows follow this order.

### 2.5 Visibility

- Every source the Inbox reads today is visible to the whole org: chosen public Slack channels, GitHub and Linear.
- `inbox.*` reads return only asks addressed to one of the viewer's actors. All content goes through `visible(viewer)`.
- Marks are read and written only for `Viewer.person`.
- The chain's Waiting section derives each row with rows 4 to 13 of §2.3. It never reads marks.
- When private sources arrive (Gmail, calls), an ask from one shows only to its addressee. The chain's Waiting row then shows names and stage, never text.

### 2.6 Judgements

Every judgement about what a message means is a Jev question (principle 7 in [principles](principles.md)). Code gathers the input and applies the answer at the threshold below.

| Question | Type | Asked of | Input | Threshold |
|---|---|---|---|---|
| `asksAction` | noul | A message with a `filter` or `required` ask cue | The message text | `ASKS_THRESHOLD`, 0.75 |
| `asksAction` (Gmail) | noul | A received email | Subject, sender, recipients, Gmail importance, body, and `recipientEngaged`: the mailbox owner already sent mail in the thread | 0.75 |
| `requestsWork` | noul | Same as `asksAction` | The message text | 0.75, parks a request (§2.3, P) |
| `blocking` | noul | Same as `asksAction`, kept only when `asksAction` passes | The message text | 0.75, the `blocking` action |
| `important` | noul | Any message that targets someone | The message text | The sensitivity bar: quiet 0.6, balanced 0.1, all 0 (`inbox/sensitivity.ts`) |
| `aboutCode` | noul | Same as `important` | The message text | 0.5, counts it as code for note picks |
| `answers` | noul | A teammate's message on an open ask's thread | `ask` text and the message | 0.75, resolves as answered by a teammate |
| `withdraws` | noul | The asker's message on their open ask's thread | `ask` text and the message | 0.75, resolves as withdrawn |
| `channelAnswer` | choice: answers N, withdraws N, continues, none | A top-level Slack post by someone party to open Inbox asks in that channel | The post and up to 8 asks: text, how the poster relates to it, when asked | The chosen option at 0.75: `answers` links and resolves the ask, `withdraws` withdraws it |
| `promisesCustomerUpdate` | noul | The addressee's reply on a customer ask's thread | `ask` text and the message | 0.75, waits for a production deploy |
| `deliversCustomerUpdate` | noul | Same as `promisesCustomerUpdate` | `ask` text and the message | 0.75, closes the promise |
| `notePick` | choice: skip, flag, neutral | A person's Inbox note, once per note kind | The note | The chosen option |
| Trigger `match`, `manipulation` | noul | An event a semantic trigger could fire on | The trigger's instruction and the event | `triggers/semantic-trigger.ts` |
| Link judge | noul | A candidate link between two events | Both events | `links/judge/link-judge-live.ts` |

## 3. What exists and what is missing

| Needed | Exists at | Gap |
|---|---|---|
| Thread roots | `links/jobs/thread-roots.ts` | None |
| Chains, membership ranges, board state | `work/*`, `store/work-headline*.ts`, `work_members` | Board state has no deploy flag on the finish. Add it to the headline query |
| People from actors | `store/person-actors.ts`, `appliedIdentity` | None |
| Slack mentions | `data.mentions` in `sources/slack/mapping/message-mapping.ts` | Raw user ids. The cue's actor template adds the team |
| GitHub review requests | `github.pull_request.review_requested` with `data.requestedReviewers` | Only the full list. Add `data.requestedReviewer` from the webhook's `requested_reviewer`, and map `review_request_removed` |
| Jev | `links/judge/jev-judge.ts` | Not shared, and no spend reservation |
| Tail consumer with a cursor row | `links/jobs/store/link-marker-live.ts` | None. The ask deriver copies its shape |
| Leased jobs and the sweeper | `db/columns.ts` `lease()`, `db/lease-sql.ts`, `sweeper/sweep-job.ts` | Add `ask_jobs` to `sweepTables` |
| Link a thread to a chain | `links.decide` with `confirm` | None. The Inbox's **+** uses it |
| Chain timeline | `features/chains/chain-timeline.tsx` and its lines | Tied to `Chain`. Extract it (I4.1) |

## 4. Storage

Every table is in the `ledger` schema, added by one additive migration through the ledger journal.

| Table | Key | Columns | Kind |
|---|---|---|---|
| `ask_labels` | `(org_id, event_id, question, version_hash)` | `p`, `subject_ask_id` (for `answers` and `withdraws`), `model`, `policy_version`, `seq` | Stored model answers, one row per question, insert only. A new question adds rows, not columns |
| `asks` | `(org_id, id, seq)` | `root`, `addressee`, `asker`, `kind`, `reason`, `first_event_id`, `last_event_id`, `last_asked_at`, `seq`, `until_seq` | Projection with seq ranges |
| `ask_jobs` | `(org_id, event_id)` | `lease()` columns, `due_at` | Leased handoff to the judge, swept |
| `ask_cursors` | `org_id` | `seq`, `epoch` | The deriver's cursor, like `link_marks` |
| `inbox_marks` | `(org_id, person_id, ask_id)` | `done_seq`, `snoozed_until`, `dismissed` (`not_mine` or `not_ask`), `seen_seq`, `updated_at` | Private state |

- The ask id is `ask_` plus a hash of the org, the root and the addressee, so a replay rebuilds the same ids.
- The open-asks read uses a partial index on `asks (org_id, addressee, last_asked_at desc) where until_seq is null`.
- `Meter` gains `asks`. Widening the `usage_meter_check` constraint drops and re-adds it, so the migration needs a `breaking.json` entry for Charlie. Earlier revisions never write the new value, so a rollback is safe.
- `store-ports.test.ts` gains the two new store directories.

## 5. Backend

### 5.1 Modules

```
packages/jev/src/
	question.ts                 Question schema
	jev.ts                      Jev Tag: ask(questions, input)
	jev-live.ts                 HTTP client moved from links/judge/jev-judge.ts
	jev-meter.ts                JevMeter port: reserve and settle
packages/asks/src/
	ask-questions.ts            asksAction, requestsWork, answers, withdraws, ASKS_THRESHOLD
	mark.ts                     Mark, MarkKind, untilIffSnoozed
packages/ledger/src/
	schema/inbox.ts             AskId, AskKind, AskReason, Stage, Exit, InboxItem, WaitingRow
	schema/inbox-list.ts        InboxQuery, InboxPage, InboxCounts
	schema/inbox-get.ts         InboxDetail
	schema/inbox-mark.ts        InboxMarkInput
	db/tables/{asks,ask-labels,ask-jobs,ask-cursors,inbox-marks}.ts
	asks/
		cues/ask-cue.ts         AskCue, Addressing (Mentions | RootAuthor | Field)
		cues/ask-cues.ts        The seed in §2.2
		cues/resolve-cues.ts    The seed in §2.3
		cues/addressees.ts      Event and cue to actor keys, over sources/generic/json-path.ts
		ask-plan.ts             Event, cue, root and label to an ask write, or none
		ask-deriver.ts          AskDeriver Tag
		ask-judge.ts            AskJudge Tag
		ask-label.ts            Jev answers to a label
		store/ask-deriver-live.ts
		store/ask-judge-live.ts
		store/asks-repository.ts
		store/labels-repository.ts
		store/ask-jobs-repository.ts
		store/cursor-repository.ts
	inbox/
		stage.ts                The decision table in §2.3
		priority.ts             The order in §2.4
		finish.ts               Work headline to Finish (state, event, deployed)
		exit.ts                 Item facts to Exit
		item-of.ts              Ask, facts and mark to Option<InboxItem>
		inbox-store.ts          InboxStore Tag
		store/inbox-store-live.ts
		store/viewer-asks-repository.ts
		store/ask-facts-repository.ts    A, C, F, T, R and membership ranges, in one batch
		store/marks-repository.ts
		store/waiting-repository.ts      Rows for work.get
	api/groups/inbox-api.ts
	api/handlers/inbox-handlers.ts
	links/judge/jev-judge.ts    Deleted. LinkJudge keeps its prompts and calls Jev from packages/jev
```

Every pure file is tested beside its use. Every repository runs only inside the two store layers, and every exported method has one `Effect.withSpan("Service.method")` and logs with `orgId`, `askId` and `eventId` only. Time comes from `Clock`, thresholds and batch sizes from `Config`.

### 5.2 Services

```ts
export class AskDeriver extends Context.Tag("@avazal/ledger/AskDeriver")<
	AskDeriver,
	{
		readonly derive: (orgId: OrgId) => Effect.Effect<number, StoreError>;
		readonly catchUp: Effect.Effect<void, StoreError>;
		readonly run: Effect.Effect<never, StoreError>;
	}
>() {}

export class InboxStore extends Context.Tag("@avazal/ledger/InboxStore")<
	InboxStore,
	{
		readonly list: (query: InboxQuery) => Effect.Effect<InboxPage, StoreError | CursorRejected, Viewer>;
		readonly counts: Effect.Effect<InboxCounts, StoreError, Viewer>;
		readonly get: (ask: AskId) => Effect.Effect<InboxDetail, StoreError | AskNotFound, Viewer>;
		readonly mark: (input: InboxMarkInput) => Effect.Effect<void, StoreError | AskNotFound, Viewer>;
		readonly seen: (asks: ReadonlyArray<AskId>) => Effect.Effect<void, StoreError, Viewer>;
	}
>() {}
```

The read is the business flow in one generator, with the cross-cutting parts outside it:

```ts
const list = (query: InboxQuery) =>
	Effect.gen(function* () {
		const viewer = yield* Viewer;
		const now = yield* Clock.currentTimeMillis;
		const asks = yield* viewerAsks.open(viewer, query);
		const facts = yield* askFacts.of(viewer, asks);
		const marks = yield* inboxMarks.of(viewer, asks);
		const items = asks.flatMap((ask) => Option.toArray(itemOf(ask, facts.of(ask), marks.of(ask), now)));
		return pageOf(query, items);
	}).pipe(Effect.withSpan("InboxStore.list"));
```

- **Ask deriver.** It follows the tail like `LinkMarkerLive`: the `ledger_tail` listener, a 30 s drain, and the `ask_cursors` row. For each event with a cue it plans an ask. A `none` cue writes the ask at once in a `seqWrite`. A `filter` or `required` cue upserts an `ask_jobs` row.
- **Ask judge.** It claims `ask_jobs` with the lease helpers. It reserves on the `asks` meter through `JevMeter`, asks both questions, then writes the label and the ask in one `seqWrite` and marks the job done. A job over the safeguard records `skipped: safeguard`. A `filter` cue then still writes its ask, and a `required` cue does not.
- **Workers.** `AskDeriverWorkersLive` and `AskJudgeWorkersLive` join `ledgerApiLayer` in `apps/ledger-api/src/ledger-api-live.ts`. Both stores join `storesLayer` beside `LinkStoreLive`.
- **Errors.** `AskNotFound` is a `Schema.TaggedError` with status 404. An inbox read by a caller with no person fails the same way `people.find` with `me: true` does.

## 6. API

| Operation | Scope and risk | Payload | Result |
|---|---|---|---|
| `inbox.list` | `ledger:read`, read, paginated | `{ group: needsYou \| waiting \| done, cursor?, limit? }` | `Page(InboxItem)` |
| `inbox.counts` | `ledger:read`, read | `{}` | `{ needsYou, waiting }` |
| `inbox.get` | `ledger:read`, read | `{ ask }` | `{ item, work?, thread, files }` |
| `inbox.mark` | `ledger:write`, in app, person only | `{ ask, mark }` | `{}` |
| `inbox.unmark` | `ledger:write`, in app, person only | `{ ask }` | `{}` |
| `inbox.seen` | `ledger:write`, in app, person only | `{ asks }`, at most 100 | `{}` |
| `work.get` | Unchanged | Unchanged | Gains `waiting: WaitingRow[]` |

- `InboxItem` carries the ask id, kind, stage, title, the cause event (concise), the place (source, channel or repository), the chain's id, key and title when there is one, the exit, `lastAskedAt` and `unread`.
- `inbox.get` returns the root thread's events (at most 100) and leaves the chain to `work.get`. The web reads both, so the server has one timeline read.
- A group is derived from the viewer's open asks of the last 30 days (at most `INBOX_MAX_ASKS`, 500, from `Config`), ordered as §2.4, and paged by a cursor over that order. Deriving the whole window keeps the order exact; the 150 ms target in §9.4 covers it.
- `InboxItem` carries `openUrl`, the source's link to the thread, for **Open in Slack** and **Open on GitHub**.
- The reads reach MCP through `agentOperations()`, so an agent acting for a person can ask what they owe. The writes are `personOnly`.
- The web contract test (`apps/web/src/ledger/api/contract/server-schemas.ts`) gains every operation above. The web app imports these schemas, and no contract type is written by hand.

## 7. Web

### 7.1 Extract before building

| From | To | Change |
|---|---|---|
| `features/chains/chain-timeline.tsx`, `chain-event-line.tsx`, `chain-rail.tsx`, `chain-event-detail.tsx`, `chain-actor.tsx`, `chain-phrase.tsx`, `chain-event-phrase.ts`, `chain-event-actor.ts`, `chain-time.ts` | `features/timeline/*` with `timeline-` names | Props become `{ events, terminal?, linkEvent? }`. Phrases take events, not a `Chain`. The chain page composes `<Timeline events={chain.items} terminal={chain.state} />`. The old files are deleted |
| The label and count header repeated in `suggested-links.tsx` and `auto-joins.tsx`, and the Linked `h3` in `chain-sidebar.tsx` | `components/aside-section/aside-section.tsx` | One section header for Linked, Waiting, suggestions and auto joins |
| The `onMutate` snapshot and rollback in `features/settings/save/use-settings-save.ts` | `queries/optimistic.ts` | Shared by settings and Inbox marks. Ledger code cannot import the Workspace's `@/data/mutate` |

Timeline additions, drawn on 14a′, land in `features/timeline` so the chain page gets them too: day groups, a collapsed run ("Show 6 more", with a summary such as "3 replies, moved to In progress, 2 commits"), and mention segments in the attention tone. The collapse rule is a pure `collapseEvents(events, { keepFirst, keepAfterSeq })` with a table test.

### 7.2 Files

```
routes/_dashboard/inbox/index.tsx      validateSearch { open?, group? }, loader prefetch
features/inbox/
	inbox-page.tsx                      Panel with the list column and the detail
	inbox-list.tsx                      Needs you, then a quiet Waiting group
	inbox-row.tsx                       Two lines, 64px
	inbox-avatar.tsx                    PersonAvatar 16 with a SourceIcon corner
	inbox-list-skeleton.tsx             SkeletonScope over real rows
	inbox-empty.tsx                     EmptyState art
	inbox-detail.tsx                    Composes the parts below
	inbox-detail-header.tsx             Crumb, snooze, copy link, Done E
	inbox-tabs.tsx                      Activity, Thread, Linked, Files, chain chips, +
	inbox-heading.tsx                   Who asked, the ask, how it started
	inbox-exit-line.tsx
	inbox-open.tsx                      Open in Slack or Open on GitHub, from item.openUrl
	exit-line.ts                        Exit to words, with a test
	inbox-search.ts
	use-inbox-search.ts
	use-inbox-keys.ts                   j, k, arrows, E, mod+Enter, Escape through useKeymap
	use-inbox-marks.ts                  Optimistic mark, unmark and seen
features/chains/chain-waiting.tsx      The Waiting section of the chain aside
queries/inbox-queries.ts               inboxKeys under ["ledger", "inbox"], options, mutations
api/mock/handlers/inbox-handlers.ts
api/mock/seed/asks.ts                  The rows of board 15
```

- **Shell.** `BOARDS` in `components/shell/dashboard-pages.ts` gains Inbox first, with a new `inboxGlyph` and the `inbox.counts` number in `ink-subtle`. The command menu reads the same list.
- **Route.** `/inbox` is added to `WEB_KEPT_PATHS` in `packages/schema/src/public/workspace-path.ts`, so www stops redirecting it to `/w/inbox` and the desktop keeps the redirect. `/inbox` stays in `PENDING_BOARDS` until I3 is live on the API, so www hides it and the demo shows it.
- **List.** Rows have a fixed height. The second line phrases the cause event with the timeline's phrase function ("Dan merged #1187"), so the row and the timeline say the same thing. Unread titles are `ink`, and read titles are `ink-secondary`.
- **Detail.** Activity is the chain's timeline from its first event, collapsed in the middle, with the ask and every event since `seen_seq` shown. With no chain it is the thread. Thread is the root thread. Linked reuses `chainLinks` and `ChainLinkRow`. Files lists the thread's `data.files` and hides when there are none. A chain chip opens the chain. **+** opens a chain picker and calls `links.decide` with `confirm`, which parks the item.
- **Marks.** E marks done. The row leaves the list, and the counts drop in the same render. An error restores both. Snooze is a menu on the header's clock. Opening an item marks it seen after it has been shown for a second.
- **Freshness.** The list and the counts refetch every 10 s while the tab is visible. A tail-driven refresh replaces polling when the Log's tail moves to SSE.
- **Rules.** The charlie skill applies to every file: one component per file, logic in typed hooks, TanStack Query and Form, `cn`, no nested ternaries, and no `useEffect` for data. The design-system rules also apply: tokens only, one brand button per view (**Open in Slack**), amber only for mentions, and no layout shift between loading and loaded.

## 8. Design first

Paper changes first, then the spec, then the code (AGENTS.md).

1. Move 14a′ into the D1 shell, with Inbox first in the sidebar and its count.
2. Apply the model to its rows.
	- "Tell Globex the export fix is live" names a deploy as its cause, or reads "fixed, rolling out".
	- The ENG-421 assignment becomes a review request: "Dan asked you to review #1192".
	- Halcyon keeps Ines's own words as its title (§1.1) and waits on the SSO ticket, ENG-415.
	- A quiet "Waiting 4" group closes the list.
3. Draw the states: empty, loading, a Waiting item, a Tell item, a Decide item, "No longer linked", an item answered by a teammate, and the **Open in Slack** footer that stands where a reply box would.
4. Draw the Waiting section in the chain page aside (the D series).
5. Write `docs/design/inbox-spec.md` with a Data table for every board, and export the parity board to `apps/web/e2e/ledger/paper/13-inbox.tsx`.

## 9. Implementation plan

### 9.1 PRs

| PR | Owns | Contents | Tests |
|---|---|---|---|
| I0 | Paper, `docs/design/inbox-spec.md` | §8 | Charlie reviews the boards |
| I1.1 | `packages/jev`, `links/judge/*` | `Jev`, `Question`, `JevMeter`. `LinkJudge` uses them, and the ledger implements `JevMeter` over `ledger.usage` with the safeguard | The judge suite passes unchanged. A reservation over the safeguard records `skipped: safeguard`. The boundary test passes |
| I1.2 | `packages/asks`, Workspace importers | `asksAction`, `requestsWork`, `answers`, `withdraws`, `ASKS_THRESHOLD`, `Mark`. `@avazal/ai` and `packages/schema/src/assistant/owed.ts` import them, and their copies are deleted, including the threshold repeated in `owed-query.ts` | The Owed and labelling suites pass unchanged |
| I1.3 | `packages/ledger/src/schema/inbox*.ts`, `work-get.ts`, the web contract | Every schema in §6. `WorkView.waiting` | Schema bounds. The contract test |
| I2.1 | `db/tables/*`, `drizzle-ledger/` | The tables in §4, the `asks` meter | The journal test. The 9.2 receipt |
| I2.2 | `asks/cues/*`, `asks/ask-plan.ts`, `asks/ask-deriver.ts`, `asks/store/ask-deriver-live.ts`, `sources/github/pull-request.ts` | Ask and resolve cues, the deriver for `none` cues, `data.requestedReviewer`, `review_request_removed` | Pure: cue to addressees. Postgres: a review request makes one ask, a second request in the thread bumps it, a replay rebuilds the same ids, a self-request makes none, and an identity confirmed later shows the ask to that person |
| I2.3 | `asks/ask-judge.ts`, `asks/store/ask-judge-live.ts`, `sweeper/sweep-job.ts` | Jobs, the judge, labels. `filter` and `required`, for ask and resolve cues | Fake judge: a mention judged "nothing asked" makes no ask. A teammate's answer judged `answers` resolves the ask, and the asker's "never mind" judged `withdraws` withdraws it. Judge off: a mention still asks and a thread reply does not. A worker killed mid-job is resumed by the sweeper and writes once. A deleted message hides its ask |
| I3.1 | `inbox/stage.ts`, `finish.ts`, `exit.ts`, `priority.ts`, `item-of.ts` | §2.3 and §2.4 as pure code | One table test row per decision row, per resolve cue, per Tell wording and per priority |
| I3.2 | `inbox/inbox-store.ts`, `inbox/store/*`, `api/groups/inbox-api.ts`, `api/handlers/inbox-handlers.ts` | `inbox.list`, `inbox.counts`, `inbox.get` | Postgres, over the work support builders: each decision row end to end, a chain merge keeps an item waiting, and a rejected link gives "No longer linked". Policy: another member never sees your items. MCP answers equal REST answers |
| I3.3 | `inbox/store/marks-repository.ts`, the inbox handlers | `inbox.mark`, `inbox.unmark`, `inbox.seen` | A bump after done brings the item back. A snooze ends under `TestClock`. Marks never change another member's view or the chain's Waiting rows |
| I3.4 | `inbox/store/waiting-repository.ts`, `store/work.ts` | `work.get` fills `waiting` | The Waiting rows ignore marks and follow a merge |
| I4.1 | `apps/web/src/ledger/features/timeline`, `components/aside-section`, `queries/optimistic.ts` | §7.1 extractions and timeline additions | The moved phrase and links suites. `collapseEvents`. Chain parity boards stay under their gate |
| I4.2 | `features/inbox/*`, `queries/inbox-queries.ts`, the route, the shell entry, the mock, `workspace-path.ts` | The page on the mock | `exit-line.ts`. Row grouping. The legacy redirect test with `/inbox` kept. An e2e on the mock: open, j and k, E with its rollback on error, park through **+**, **Open in Slack** opens the thread. The 13-inbox parity board. Light and dark screenshots |
| I4.3 | `features/chains/chain-waiting.tsx` | The Waiting section | Component test. The chain parity board |
| I4.4 | `lib/pending-boards.ts` | Show `/inbox` on www once I3 is deployed | A staging e2e: a Slack mention in a chosen channel appears, a reply in Slack clears it, a teammate's answer clears it |
| I5 | `packages/ledger/test/scenarios/inbox`, `apps/web/e2e/ledger/inbox*` | End-to-end scenarios over a synthetic org: source payloads through ingest, links, asks, the judge (faked), the Inbox reads, marks and the page | Every decision row, resolve cue and Tell wording reached from raw events, and the page shows each |

### 9.2 Order

- **Shared lane.** I1.1 and I1.2 can run at once. I1.3 runs beside them.
- **Backend lane.** I2.1, I2.2, I2.3, then I3.2, I3.3 and I3.4. I3.1 needs only I1.3.
- **Web lane.** I4.1 can start now. I4.2 needs I0 and I1.3, and it runs on the mock until I3 lands. I4.3 needs I3.4's schema only. I4.4 needs I3 deployed.
- **Scenario lane.** I5 builds its synthetic org now and runs once I3 and I4.2 land.

Writers own disjoint files: the backend lane owns `packages/ledger/src/{asks,inbox,db}` and the web lane owns `apps/web/src/ledger`.

### 9.3 Every PR

Run `bun run fix`, `bun run check`, `bun run typecheck`, `bun run knip` and `bun run test`. A PR that touches the ledger store runs `bun run test:integration`. A PR that touches UI adds light and dark screenshots from its own app. A PR that changes the journal records its 9.2 receipt. Files stay under 150 lines, and nothing carries a comment.

### 9.4 Exit gate

- Every test above passes.
- The 13-inbox board matches Paper within the parity gate.
- On staging, five receipts are recorded in the I4.4 PR:
	1. A mention in a chosen channel appears.
	2. A reply in Slack clears it, and so does a teammate's answer.
	3. A request parked on a chain waits.
	4. A deploy of that chain brings it back as Tell, "is live".
	5. A reply in the thread clears it.
- `inbox.list` answers in under 150 ms at p95 for a person with 500 open asks on the 1M fixture of plan 9.5. That number is a target, not a measurement.

## 10. Rollback

- The tables are additive and the asks projection rebuilds from the logs.
- A bad deriver is stopped by its `Config` switch, and its cursor is reset to rebuild.
- The judge stops with the meter switch. `filter` asks keep working without it.
- The page hides again through `PENDING_BOARDS`.
- `inbox_marks` is never dropped without a `data-loss.json` entry.

## 11. Later

| Item | Needs |
|---|---|
| I6.0 Reply from the Inbox, Tell drafts and model-written titles | Per-person Slack connection with the user `chat:write` scope, its token sealed per person, the reply posted in the thread and coming back as an event. Drafts and titles through `LanguageModel`, from the Workspace's reply prompt and check, moved into `packages/asks` |
| I6.1 Customer asks in shared channels, team asks and claims | Charlie's answer in §1.2. A claim from Avazal appends `avazal.ask.claimed` on the ask's thread, and the ask shows to the team until then |
| I6.2 Gmail and calls: Reply and Deliver from private sources | Ledger sources for them. Their asks show only to the addressee |
| I6.3 Sazabi incidents: Resolve | A Sazabi source and a cue row |
| I6.4 Linear comment mentions, GitHub app install requests | Mentions in Linear's comment payload. A source for install requests, which GitHub's webhooks don't send |
| I6.5 "Update Globex: waiting 7 days" | A row before row 13: P, and no chain event for 7 days |
| I6.6 Notifications | Phase 6 triggers on the Inbox's causes, with their fire dedupe |
| I6.7 The Workspace's Owed reads the ledger Inbox | Slack DMs through the personal connection in I6.0. Then the Workspace's owed and tracking services, tables and screens are deleted |
