# Inbox: an inbox that keeps itself current

**Status: plan for Charlie. Only the H1 list is built (#1761).** Earlier versions of this doc proposed a Focus list with a stats strip; Charlie rejected the strip and picked the sidebar list with Now, Next and Later, H1 headers and one-sentence rows (Paper "Charlie 2" → "Inbox · Sidebar list · round 2"). This version keeps that UI and is about the engine underneath it: how new tasks get in, and how each one moves between tiers or clears itself as new events arrive.

Charlie, 2026-12-09: "create a plan for how we're going to have a more intelligent inbox to have new tasks and then appropriately resolve/move based on new events".

## 1. The answer

1. **The Inbox is a function of events, re-run whenever an event touches an item.** Every ingested event is routed to the items it could affect. Each one is re-derived with the existing pure rule tables, and the difference between the old and new result is recorded as a **transition**: `new`, `moved` (tier change), `waiting`, `cleared`, `reopened`. The list, Slack pushes, Cleared today and the evaluation all read transitions. Nothing else stores task state.
2. **More goes in, from three families.** Asked (someone needs your move, today's asks), Committed (you said you would) and Plate (Linear issues assigned to you, your own PRs). Several signals about one piece of work are one row, keyed by its chain.
3. **Tiers move on facts and on time.** Now, Next and Later are a server-side rule table (replacing the interim client rule shipped in #1761). Events move items immediately; time moves them through a per-item `nextChangeAt`, so a deadline or aging needs no polling.
4. **Clearing is confident or visible, never silent and wrong.** Deterministic causes (PR merged, issue done, you replied in the thread) clear at once. Judged causes clear with the cause on the row and Undo for the day. Weak evidence never clears; it asks "Looks handled?".
5. **The person always wins.** Done, snooze, not mine and Undo are marks, and marks beat derivation until a genuinely new event arrives.

## 2. Where we are

| Piece | State | Where |
|---|---|---|
| Asks from four cues (Slack mention, thread reply to the root author, Gmail to the owner, GitHub review request), judged by Jev | Live | `packages/ledger/src/asks/cues/ask-cues.ts`, `packages/asks/src/ask-questions.ts` |
| Stages Needs you, Waiting, Done from a first-match table | Live | `packages/ledger/src/inbox/stage.ts` |
| Items derived at read time, never stored | Live, a rule in `docs/ledger/inbox.md` §1.1 | `inbox/item-of.ts`, `inbox/store/inbox-items.ts` |
| Clears on a reply in the thread, adjacency 120 s for unthreaded replies, teammate `answers`, withdrawal, chain ships then Tell | Live | `asks/cues/resolve-cues.ts`, `asks/store/slack-adjacency.ts`, `inbox/finish.ts` |
| Clears when an explicitly cited PR merges or closes, or a cited Linear issue completes or is cancelled | In flight (thr_87a98b0e85b84e64a4ca2ca24ae592a3) | `tests/inbox/inbox-work-requests.integration.test.ts` |
| Now, Next, Later in the web list | Live, client-side interim rule | `apps/web/src/ledger/features/inbox/inbox-tier.ts` |
| Slack DMs: realtime for mention or Decide, 09:00 digest, rate limits | Live | `inbox/push/push-plan.ts`, `inbox/store/inbox-dms-live.ts` |
| Linear, own PRs, commitments, Cleared today, time-based moves | Missing | This plan |

The interim tier rule in #1761: a Tell, or a review request under 2 days old, is Now; other Needs-you items are Next; Waiting and anything 7 days old is Later. It is deliberately small and moves to the server in R4.

## 3. The engine

### 3.1 One loop

```
event ingested
  → affected(event): the items this event could change
  → for each item: facts → itemOf(facts, marks, now) → verdict
  → diff(previous verdict, verdict) → transition, or nothing
  → append transition (idempotent on item + event seq)
  → effects: push plan, digest edit, web invalidation
```

- **Derivation stays pure.** `itemOf` and `stageOf` do not change shape; they gain a tier (§5) and return `nextChangeAt`. Read paths keep deriving at read time, so a rule change applies to every item on the next read with no migration.
- **Transitions are an append-only, rebuildable log** (`inbox_transitions`: person, item key, from, to, cause event, seq, at, source `live | replay | backfill`). Replaying events through the loop rebuilds it. It is a record of what the person saw change, not the source of truth. This needs Charlie's sign-off because `inbox.md` §1.1 says items are never stored (decision D1); the log stores changes, not items.

### 3.2 Which items an event touches

The router is the only new hot path, so it must be cheap and exact. An event affects an item when any of these keys match:

| Key | Example event | Items |
|---|---|---|
| Thread root | A Slack reply, an email in the same thread | Asks and commitments on that thread |
| Adjacent post | An unthreaded post in the channel within the adjacency window | Asks to its author just before it |
| Chain | Any event joined to a chain (`work_members`) | Every signal on that chain, for every person with a row on it |
| Subject | `github:pr:…`, `linear:ENG-412` | Plate items for that PR or issue, and asks or commitments citing it |
| Person | Identity merged or a Linear identity added | That person's items (full recompute, rare) |
| Mark | Done, snooze, Undo | That one item |
| Clock | `nextChangeAt` reached | That one item |

Implementation: one function `affectedBy(event)` per key, each a single indexed query, in `inbox/route/`. A test asserts that for every event type in the catalogue at least one key applies or the type is declared inert.

### 3.3 Time without polling

Each verdict carries `nextChangeAt`: the earliest time its tier could change with no new event (snooze end, deadline day start, 2 working days for a review, 7 days for aging, 30 days to drop). A worker keeps a small `inbox_wakes` table (person, item, at) and re-runs the loop for due rows each minute. The table is rewritten whenever a transition is written, so it never drifts.

## 4. New tasks: what gets in

### 4.1 Three families, one row per piece of work

| Family | Source | Kind | Example row |
|---|---|---|---|
| **Asked** | Existing asks, plus Slack DMs to you and approvals (#1708) | `reply`, `review`, `tell`, `approve` | "Maya asked you in # support" |
| **Committed** | Your own post judged `commitsSelf` | `commit` | "You told Cass you would, in # team" |
| **Plate** | Latest Linear state assigned to you; PRs you authored | `issue`, `pr` | "ENG-412 · In progress 3d", "#1187 approved, not merged" |

**Dedup.** If any signal is on a chain, the row key is (person, chain); otherwise thread root for asks and commitments, subject for plate items. The row's tier is the highest of its signals; its sentence is that signal's reason; the others sit under "Also" in the detail. A rejected link splits the row back.

**Primary action** is the first that applies: pending approval or agent input; an open reply or tell from a person; a review request; your PR failing or changes requested; a Linear issue; a commitment with no issue; otherwise your PR.

### 4.2 Gates: what must not get in

Getting in is the easy part; keeping noise out is what makes the list trusted.

- **Asked** keeps today's judge gates (`asksAction`, `requestsWork`, `important` against the person's sensitivity) and Gmail's cold-outreach filter (#1714).
- **Committed** needs `commitsSelf ≥ 0.75` and a specific object ("I'll look at it" in reply to a request is specific through the request; "I'll think about it" is not). Real-data gate in §10 before it goes live.
- **Plate** is deterministic, but only rows that need you: a Linear issue that is in progress, or unstarted with priority High or Urgent; a PR with changes requested, failing checks, approved but unmerged for 24 h, or no activity for 7 days. Everything else is not a row.
- **Bots and self.** No item from a bot's post, from your own post asking yourself, or from an event older than the 30-day window during backfill.

### 4.3 Conversation to a Linear issue

A commitment or ask that names existing work links to it, so it becomes one row with **Open in Linear**:

1. An explicit key or Linear URL links at confidence 1.
2. Otherwise, the judge question `sameWork` over at most 3 of your open issues (pre-ranked by word overlap): link at p ≥ 0.85 with a 0.2 margin; offer "Is this ENG-418?" between 0.6 and 0.85; nothing below.
3. **Not this** rejects through the existing reject path and is never proposed again. The Inbox never writes to Linear.

## 5. Moving: tiers

### 5.1 The rule table (server-side, `inbox/tier.ts`)

Evaluation order: Now rules, then aging, then Next, then Later. Aging sits before Next so it can apply; it sits after Now so an overdue or blocking item never ages out.

| Tier | Rule | Facts it needs | Sentence |
|---|---|---|---|
| Now | N1 a customer is waiting (external asker, or a customer channel with `important ≥ 0.6`) | place, asker identity | "Maya is waiting in # support" |
| Now | N2 a promised customer update is due | existing `customerUpdate` Tell | "#1187 is live, tell Maya" |
| Now | N3 the asker is blocked, or a deadline is today or past | `blocking`, `deadline` | "Dan is blocked on your review" |
| Now | N4 a review request from a person, under 2 working days, not a draft | review cue, PR state | "Ayush asked you to review #1192" |
| Now | N5 your commitment is due today or overdue | `deadline` | "You said by EOD" |
| Now | N6 Linear Urgent assigned to you and not done | Linear priority | "ENG-418 is urgent" |
| Now | N7 your PR or chain failing, or changes requested | board `deploy_failed`, review state | "#1201 deploy failed" |
| Now | N8 an approval or an agent waiting on you | #1708, agent sessions | "Codex needs your approval" |
| Later | L3 an ask or commitment with no event for 7 days | last event time | "9d" |
| Next | X1 any other open ask; X2 an open commitment; X3 Linear in progress; X4 High and unstarted; X5 your PR approved not merged | | |
| Later | L1 your PR with no activity for 7 days; L2 other assigned Linear; Waiting (you answered, it is parked on a chain) | | |

Within a tier: a fixed, explainable weighted sum (customer, blocking, due soon, Linear priority, `important`, hours waiting, people waiting), ties newest first. Weights live in `Config`.

### 5.2 What each kind of event does

This is the heart of "move based on new events". Each line is one table test.

| Event | Item effect | Transition |
|---|---|---|
| The asker posts again in the thread ("any update?") | Last event resets aging; a second nudge from a person promotes Next to Now | `moved` |
| The asker says "blocked", or names a deadline | N3 | `moved` to Now |
| The asker withdraws ("never mind", "sorted") | Cleared, cause "Maya withdrew" | `cleared` |
| You reply in the thread, or adjacent within the window | Asked clears; if the ask requested work and your reply commits, it becomes your commitment in place (same id) | `cleared` or `moved` to Next as `commit` |
| A teammate answers (`answers`) in the thread or another thread of the chain | Asked clears, cause "Ayush answered" | `cleared` |
| You post "done" / a PR link (`fulfills`) | Commitment clears | `cleared` |
| The chain ships | Asks parked on it go Waiting → Tell (Now, N2); your commitments on it clear | `moved` / `cleared` |
| Your linked PR merges or closes; the linked issue completes or is cancelled | Clears with the native cause ("#1201 merged", "ENG-412 cancelled") | `cleared` |
| A Linear issue is assigned to you / moves to In progress / priority set Urgent | Plate row appears / moves to Next / moves to Now | `new` / `moved` |
| Reassigned away, or the PR is closed | Plate row leaves | `cleared` |
| Review requested on your PR, then approved | Leaves Now (your move done), reappears as X5 after 24 h unmerged | `moved` |
| A new ask on a thread you already cleared | Reopens, because its seq is past your `doneSeq` | `reopened` |
| The chain reopens after shipping | Existing reopened Tell | `reopened` |
| `nextChangeAt` reached | Snooze ends, deadline day, review ages to Next, aging to Later, 30 days drops | `moved` / `cleared` |
| An identity merge | Full recompute for that person; transitions marked `replay`, never pushed | as found |

### 5.3 Resolution confidence ladder

| Evidence | Examples | Behaviour |
|---|---|---|
| Deterministic | You replied in the thread; PR merged; issue completed; reassigned | Clear now. Cause on the row in Cleared today |
| Judged, p ≥ 0.9 | Teammate `answers`, your `fulfills` | Clear now, cause shown, Undo until end of day |
| Judged, 0.75 to 0.9 | Same questions, weaker | Clear, but the row stays visible for one beat in place with the cause and Undo, then moves to Cleared today |
| Weak, 0.5 to 0.75, or adjacency outside the window | "sure will do" six minutes later, top-level | Do not clear. The row's sentence becomes "Looks handled? You replied in # team", with **Yes** and **Not yet** |
| None | | Ages through the tier rules |

"Not yet" and Undo are labels: they feed the evaluation and pin the item open until a newer event.

## 6. The person's own state

Precedence, highest first:

1. **Not mine / not an ask** (dismissed): hidden for good on this thread, and a negative label for the cue.
2. **Done**: hidden until an event with a higher seq that would itself create an ask (today's `doneSeq`). Replies that merely continue the thread do not reopen it.
3. **Undo of an auto-clear** (new mark `pinnedSeq`): open until a newer event; the judge's answer for that event is not trusted again.
4. **Snooze** (until a time, or new: **until an event**, such as "until #1201 merges"): hidden; `nextChangeAt` or the router wakes it.
5. **Derived** verdict.

Marks stay `personOnly`. The Slack `done` and `snooze` commands under a push act as the person through the existing DM claim.

## 7. Failure, ordering and replay

- **Idempotent.** A transition is keyed by (item, cause event seq); re-delivery writes nothing.
- **Out of order.** Derivation reads facts by seq, not arrival; a late webhook re-runs the loop and the diff is against the current verdict, so a late "merged" after a later "reopened" cannot clear a reopened item.
- **Backfill and replay never notify.** Transitions carry `source`; only `live` ones reach the push plan, and only when the cause event is under 6 hours old (existing `stale` hold).
- **Judge outage.** A missing label never clears and never creates; the item stays as it was and the job retries (existing lease sweeper). The list never shows a half-judged item as new.
- **Link changes.** A rejected or added chain link re-routes every signal on both chains; rows split or merge with `moved` transitions, not clears.
- **Deleted or edited source messages.** An edited ask is re-judged; a deleted one clears with cause "deleted" (no Undo).

## 8. Privacy and access

- Items, marks, transitions and Cleared today are visible only to their person.
- The router checks the viewer's access per item: an item exists only if the person can see the source event (channel membership, mailbox owner, repo access). Org-visible facts stay org-visible; that something is on your list is not.
- Personal sources (Gmail, Granola, Slack DMs via personal connections) only ever create items for their owner. A chain row fed by someone's personal source shows names and stage, never text.
- No manager or team view of anyone's list or throughput.

## 9. Surfaces

- **Web (H1, live).** Add: the server tier and sentence per row; **Cleared today** under Later (collapsed, with its cause per row and Undo); the in-place "cleared" beat when a visible row resolves; "Looks handled?" in the sentence slot with two buttons on the open row; `1`/`2`/`3` jump to a tier. No counts, no dot, no stats.
- **Slack.** Realtime DMs only for `new` and `moved` into Now from `live` transitions. The 09:00 digest uses the tiers. When a digest item clears, the digest is edited in place (struck through, with the cause) rather than sending a new message.
- **Agent and MCP.** `inbox_list` gains `tier`, `kind`, `sentence`, `openUrl`, and the last transition, so "what should I do next?" in Slack returns the web's answer.

## 10. Evaluation

The engine is only as good as its transitions, so evaluation is replay first.

1. **Replay harness.** Export a week of one pilot person's events (read-only, redacted), replay them through the loop with a `TestClock`, and diff the transitions against a hand-labelled timeline ("this should have cleared at 09:57"). Becomes a regression suite in `packages/ledger/bench/inbox`.
2. **Stale rate** (shown but already handled) ≤ 5%, from a daily still mine / handled / never mine tap for 5 working days.
3. **Wrong-clear rate** (auto-cleared then undone) ≤ 3%.
4. **Now precision** ≥ 80% "needed today"; Later items that should have been Now ≤ 5%.
5. **Commitment extraction** precision lower bound ≥ 0.85 and recall ≥ 0.8 on labelled real posts before the cue goes live.
6. **Recall** against a daily sweep agent ("everything I still owe") with human adjudication of differences only: ≥ 85% for Asked and Committed, 100% for Plate.
7. **Latency** from event to transition p95 < 10 s; `inbox.list` p95 < 150 ms on the 1M fixture.

## 11. Build plan

Each step behind a `Config` switch; every PR runs `bun run check`, `typecheck`, `knip`, `test`, and `test:integration packages/ledger` when the store changes; UI PRs add light and dark screenshots.

| PR | Contents | Acceptance |
|---|---|---|
| R1 · Router and transitions | `affectedBy` keys, `inbox_transitions`, diff, idempotency, `source` | Replaying the inbox integration fixtures twice writes the same transitions once; every event type is routed or declared inert |
| R2 · Resolution ladder | Adjacency to 30 min for the addressee, "Looks handled?" band, `pinnedSeq` Undo, cleared causes with real copy (fix `wontShip` shown as "shipped") | The 12-09 `# team` case shows "Looks handled?"; an in-thread reply clears; Undo pins |
| R3 · Cleared today | `inbox.list` group `cleared` from transitions since local midnight; web section | e2e: E clears with cause, Undo restores |
| R4 · Server tiers and `nextChangeAt` | `tier.ts`, `inbox_wakes` worker, `tier` and `sentence` on `InboxItem`; web drops the interim rule | One table test per rule and per §5.2 line; aging example under `TestClock` |
| R5 · Linear facts | `assigneeId`, priority number, due date, `linear.issue.updated`, snapshot backfill | An issue assigned before connect appears; replay is idempotent |
| R6 · Plate | Issue and PR signals, dedup by chain, primary action | A Slack ask, its issue and its PR are one row; rejecting the link splits it |
| R7 · Commitments | `commitsSelf`, `fulfills`, `deadline`, `blocking`, `sameWork`; ask-to-commitment conversion | Fake-judge scenarios; real-data gate |
| R8 · Slack and MCP | Push on Now transitions, tiered digest edited in place, `done`/`snooze`, `inbox_list` tier | `push-plan` tests, `agent:eval` cases, `sent:report` no noisier than today |
| R9 · Agents | `agent.session.needs_input` asks; "didn't start" | After agent sessions land |

Order: R1 → R2 and R3 → R4 → R5 and R7 → R6 → R8. Replay evaluation after R4 and after R7.

## 12. Ideas beyond the plan

Ranked by value for effort. None are in the build plan until Charlie picks them.

1. **Snooze until something happens.** "Until #1201 merges", "until Maya replies". The router already knows the keys; it is one mark field. Replaces most "remind me" habits.
2. **Waiting on others, with a nudge.** When you asked someone and they have not moved in 2 working days, a Later row "Ayush hasn't reviewed #1192 · 2d" with **Nudge**, which drafts a one-line Slack message for you to send. It mirrors Asked for the other direction and auto-clears when they act.
3. **Other people's commitments to you.** "Dan said he'd fix the export" becomes Waiting on Dan, clears when he ships it. Same `commitsSelf` question, other author.
4. **Draft the reply.** On the open row, **Draft** writes a reply from the thread and the chain (what shipped, which PR), for you to edit and send in Slack. Never sends on its own.
5. **Hand it to an agent.** For a code ask, **Start agent** opens a Codex or Devin run with the thread and chain as context; the item moves to Waiting on the agent and comes back as Tell when the PR merges.
6. **Calendar-aware Now.** A meeting with Globex in 30 minutes lifts Globex items to Now with "before your 14:00 with Globex". Needs Google Calendar read.
7. **Meeting action items.** Granola "Do" lines you own become commitments (personal source, owner only), per the Granola plan.
8. **End-of-day close-out.** At 17:30 local, one DM: "3 still open from today, 2 cleared themselves". One tap to snooze the rest to tomorrow.
9. **Learn from marks.** Not mine and Undo per cue and channel tune that cue's threshold for that person, bounded and visible in the filter popover.
10. **Explain any row.** "Why is this here?" in the detail lists the rule, the facts and the events that moved it, straight from transitions. Cheap once R1 lands and makes the list trustworthy.

## 13. Decisions for Charlie

| # | Decision | Recommended default |
|---|---|---|
| D1 | Store an append-only transitions log (items stay derived) | Yes; it is rebuildable and is what makes Cleared today, pushes and evaluation exact |
| D2 | Auto-clear judged causes at p ≥ 0.75 with cause and Undo | Yes, with "Looks handled?" between 0.5 and 0.75 |
| D3 | Linear in progress issues as rows | Yes, in Next |
| D4 | Standalone commitments ("I'll write the plan tonight") | Yes, after the real-data gate |
| D5 | Which ideas from §12 to schedule | 1, 2 and 10 first |
| D6 | Realtime DMs | Only for items moving into Now |
| D7 | Undo window for auto-clears | Until the end of the day |

## 14. Not verified

- No production data was queried; every target in §10 is a target.
- The thr_87a98b0e85b84e64a4ca2ca24ae592a3 PR/issue resolution work had not merged when this was written; R2 starts from what it merges.
- Whether Slack `reaction_added` is captured (a ✅ reaction could clear an ask) and whether every Slack mapper sets a permalink.
- Linear API rate limits for a nightly snapshot of Autumn's workspace.
