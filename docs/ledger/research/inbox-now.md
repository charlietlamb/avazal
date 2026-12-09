# Inbox: Now

**Status: proposal for Charlie. Nothing is built.** Design-only. The Paper boards are in file "Charlie 2", page "Inbox · Now · round 1". Code references are to `main` at #1754 (`d4829d4`).

Charlie, 2026-12-09: "right now the inbox is very direct and it's only surfacing the highest-priority issues, which I think is quite problematic. I want to … show not all the tasks that someone should be doing, but what they should be thinking about right now: stats; any in-progress Linear tasks; any Linear tasks that have been said; any small tasks like 'hey, can you do this?' We should rank it by priorities. We should have three priorities … It should be very to the point, and if I want to see, I just go here and do this straight away."

Later the same morning, Charlie showed an item that stayed after he had replied to it: "here I've replied to this so it needs to know to remove this item from the inbox/mark it as done". That bug is being fixed in code by another thread. This proposal makes "it resolves itself once you or a teammate has responded" a core rule, not just a fix.

## 1. Answer

1. **Keep the Inbox page. Make its list answer "what should I be thinking about right now?"** The list gets three tiers, **Now**, **Next** and **Later**, above a one-line stats strip. There is no new page, because principle 2 in [principles](../principles.md) allows five or six screens.
2. **Widen what an item is.** Today an item is an ask someone addressed to you. Add two families that the ledger already almost has:
   - **Commitments**: you said you would do something ("will do", "I'll fix it tonight").
   - **Your plate**: Linear issues assigned to you, and your own open pull requests.
   This answers Michael's top problem, "something will be claimed that will be done by me and then I forget it", and Charlie's "any in-progress Linear tasks".
3. **Tiers are rules, not a model score.** The model answers narrow questions about text ("is this a commitment?", "is there a deadline?"), as the ask judge does today. A pure function places each item in a tier from those answers and from source facts. Every row can then say why it is where it is: "Customer · 3h", "Due today", "Urgent", "Blocking Dan".
4. **Each item has one primary action, its deep link.** This is Open in Slack (the message permalink), Open PR, or Open in Linear. **E** marks it done, **H** snoozes it. Nothing is ever replied to from Avazal in this phase.
5. **Items leave on their own.** You reply, a teammate answers, the PR merges, the issue moves to done, or the chain ships. When that happens the row clears quietly. It leaves a trace in **Cleared today** ("You replied in #team · 09:57") with Undo. An item that is already handled but still shows counts as a defect, and the evaluation measures it (§12).
6. **Slack is where most people will see it.** The 09:00 digest becomes the same three tiers and the stats line. Only **Now** items DM in real time. The agent's `inbox_list` tool gains `tier`, so "what's next?" in Slack returns the same answer as the page.
7. **Build in nine small PRs, resolution first.** Fix and widen resolution, then Linear facts, then the plate, commitments, tiers and stats, the page, Slack and MCP, staleness, and agent sessions last. Real Autumn data gates each step (§13).

## 2. What Michael and Charlie asked for

Michael Ryaboy, coffee on 2026-12-04 (Granola `not_b75zx3ncty8luu`):

- **The number one problem is losing track.** "something will be claimed that will be done by me and then I forget it … my memory is the bottleneck." He has "1,000 tasks to do", which are "nonlinear" and "sometimes in Slack".
- **Forgotten PRs.** "I have a shit ton of PRs that like I forgot that I had … that I just like need to clean up, right? That's a task."
- **Linear matters less.** "why would you assign yourself something on Linear when you could just do it? … what's a ticket that you can't handle in like 2 hours?"
- **His workaround is a periodic sweep.** He tells agents to "go through all of Slack … and all of my emails … and then figure out what I actually need to do that I haven't done yet". The flaw: "the agents don't know, maybe I have done something and they don't know".
- **What he wants.** An always-on agent updating a list "every hour", "so I'm just like, I know, okay, what is my next action?", and "I know when I could go and cross out things".
- **No manual entry.** "If my boss told me to do something, why do I have to update a to-do? It should be automatic."
- **The new inbox.** "The job of the new inbox is to filter out everything that's like bad." Slashy "only sees email … it doesn't have to keep track of what I've done everywhere else."
- **Human in the loop.** "3 hours of my day is just … pressing buttons … responding to email."
- **Slack is the surface.** "Slack is where all the signals go … if it's not Slack, it doesn't get seen."

Charlie's notes:

- **12-04, debrief (`not_ajnpy1uezouxqt`).** Highest priority at the top; work through and tick off. Every action goes back to the ledger. Classification plus trigger should update the related to-do automatically.
- **12-06 (`not_g3rusbqedyw6el`).** Show the top thing that needs attention now, plus secondary items. Human approval is a constant. "Kick off an agent or easily unblock things."
- **12-08 (`not_h1qqkhuaevkk7d`).**
  - The Inbox feels stale and low-value, especially for engineers, who see 1 to 2 items a day.
  - Items must auto-resolve when a teammate handles them (Ayush replied in a vendor channel).
  - It should flag "prompt sent but agent didn't start".
  - It should surface untouched high-priority Linear tickets.
  - Slack items must deep-link to the original message.
  - Slackbot and MCP are where people live; the web is secondary. Be concise and never annoying.
- **12-09.** The screenshot of an item that stayed after Charlie replied.

What this adds up to, in one sentence: **a short list you trust, because it fills itself and empties itself.** Trust is lost in two ways. A miss means the item never showed. A stale item means it already happened but still shows. Today the Inbox has both, and staleness is the more visible one.

## 3. What the Inbox does today

### 3.1 The pipeline

- **An ask is one person's open item per thread.** Four seed cues create asks (`packages/ledger/src/asks/cues/ask-cues.ts`):
  - a Slack mention, judge `filter`;
  - a Slack thread reply, which asks the root author, judge `required`;
  - a Gmail message to the mailbox owner, judge `required`;
  - a GitHub review request, no judge.
- **The ask id.** `askIdOf(org, root, addressee)` makes one ask per person per thread root, and a later ask bumps it (`packages/ledger/src/asks/ask-plan.ts`).
- **The judge** is Jev at `ASKS_THRESHOLD = 0.75` (`packages/asks/src/ask-questions.ts`).
  - Questions: `asksAction`, `requestsWork`, `important`, `aboutCode`, plus `answers` and `withdraws` for resolution, and `promisesCustomerUpdate` (#1697).
  - Code: jobs in `asks/store/ask-judge-live.ts`, labels in `ask_labels`.
- **Stages.** `itemOf` calls `stageOf` (`packages/ledger/src/inbox/stage.ts`), a first-match rule table that yields Needs you, Waiting, Done or hidden. Needs you is shown as Decide, Tell or Reply.
- **Order** (`packages/ledger/src/inbox/priority.ts`):
  - customer follow-up first (0), then Decide (1), Tell (2), Reply (3), then newest first;
  - #1708, open, adds workspace approvals ahead of routine items.
- **Sensitivity** (#1638, `packages/ledger/src/inbox/sensitivity.ts`) defaults to `quiet`. That shows a Needs you item only when the judge's `important` is at least 0.6. A free-text note picks kinds to skip or flag.
- **Slack DMs** (`packages/ledger/src/inbox/store/inbox-dms-live.ts`, `push/push-plan.ts`, `push/push-text.ts`):
  - Real time only for a mention or a Decide.
  - A digest at 09:00 local time, at most 8 lines (`DIGEST_LINES`).
  - Holds for muted, quiet, rate-limited (3 an hour), under a minute old, and older than 6 hours. Every send and hold is logged in `inbox_dms`.
- **Agent access.** `inbox_list` is the only inbox operation exposed to the agent (`packages/ledger/src/api/catalog.ts`). Marks are `personOnly`.
- **The web page** (`apps/web/src/ledger/features/inbox/`):
  - a 340px list with Needs you and Waiting groups (`queries/inbox-queries.ts`, `INBOX_GROUPS`), and a detail pane with Activity, Thread, Linked and Files;
  - the footer reads "Leaves your inbox when you reply in #team", then **Open in Slack**, then **Done E**;
  - Done is never listed.

### 3.2 Why it is narrow

| Cause | Where | Effect |
|---|---|---|
| Only asks addressed to you | `viewer-asks-repository.ts`: `addressee in personActors(...)` | Work you own but nobody asked about is invisible |
| No Linear cue | `ask-cues.ts`; `docs/ledger/inbox.md` §1.2: "an assignment with no ask creates no item" | In-progress and assigned issues never show. For engineers this is most of the signal, hence 1 to 2 items a day |
| No self-commitments | No commitment question. `promisesCustomerUpdate` covers only "I'll update the customer when it's live" | "will do" on an unlinked request resolves the ask as Done (row 8 of the stage table), so the claim is lost exactly when it should start counting |
| Quiet by default | `DEFAULT_TUNING` in `sensitivity.ts` | Drops anything the judge rates under 0.6 `important`. Right for pushes, too strict for a list you open on purpose |
| Order by how it arrived, not how much it matters | `priority.ts` | A review request always beats a customer question about an outage |
| No staleness | No aging anywhere. The sweeper only re-leases jobs | Items sit until resolved or until the 30-day window (`asks/ask-window.ts`) drops them silently |
| Own PRs never appear | GitHub's only cue is `review_requested` | Michael's forgotten PRs, changes requested on your PR, and failed deploys of your work never show |
| Agents never ask | `docs/ledger/agents.md`: "No asks"; no session events | "Prompt sent but agent didn't start" has no data |

### 3.3 Why an answered item stayed (the 12-09 screenshot)

- **The case.** Ayush posted top-level in `#team` at 09:51: "Also @Charlie Lamb u can pause on the invoices / credit grants bit". Charlie answered top-level, not in a thread, at 09:57: "sure will do".
- **Why it stayed.** Resolution looks for a post on the ask's thread. The one exception is the adjacency rule (#1693, `asks/store/slack-adjacency.ts`). It ties an unthreaded post to the message just before it, but only within `ADJACENCY_SECONDS = 120`. Six minutes is outside the window.
- **Status.** This is my reading of the code and is not reproduced. The thr_87a98b0e85b84e64a4ca2ca24ae592a3 thread owns the fix.
- **Why the case matters here.** "sure will do" is also a commitment. Under this proposal the reply resolves the ask, because the ask is a stop instruction and `requestsWork` is low. Had Ayush asked "can you redo the credit grants bit?", the same reply would instead turn the item into **your commitment** in Next (§5.3).

### 3.4 What data already exists

| Needed | Exists | Gap |
|---|---|---|
| Linear issue state | `linear.issue.created`, `.moved`, `.assigned`, `.labeled` with `stateType`, `priority` (label), `assignee` (name), `cycle`, `team`, `project` (`sources/linear/linear-mappers.ts`) | Only the assignee's name is stored, not the id. Priority, due date and title edits emit nothing. No backfill (`backfill_days = 0`, `install/linear-teams.ts`) |
| Linear identity | `assertLinearIdentity` maps `linear:user:<id>` to a person when they connect Linear (`install/linear-identity.ts`) | Joining assignees needs the assignee id in the event |
| Board state per chain | `work-status-repository.ts` (`statusJoin`), board `todo`, `in_progress`, `in_review`, `deploy_failed`, `shipped` (`schema/work.ts`) | None |
| Own PRs | PR events carry `author`, `state`, `draft`, reviewers, and review events (`sources/github/pull-request.ts`) | Nothing derives "your PR needs you" or "your PR is going stale" |
| Commitments | `promisesCustomerUpdate` only | A general commitment question and a fulfilment question |
| Adjacent replies | `slack-adjacency.ts`, 120 s | Window too short; addressee case (being fixed) |
| Deep links | `InboxItem.openUrl` from the event's `url` | Slack mapper permalink coverage unverified |
| Agent sessions | Design in `docs/ledger/agents.md` (phase 2: Capy, Devin) | Not built |
| Approvals | #1708 (open): generic pending Workspace approvals in the Inbox | Lands before this work |
| Eval harness | `packages/ledger/bench/inbox` (93 synthetic cases; at quiet, precision 100% and recall 93%) | No real Autumn data, and no commitment cases |

## 4. The model

### 4.1 One list, three families, the same item

Everything still derives at read time from events, labels, identities and marks, as `docs/ledger/inbox.md` §1.1 requires. No second timeline and no stored task rows.

| Family | Comes from | Stored | Example |
|---|---|---|---|
| **Asked**: someone needs your move | The `asks` projection (existing) | Existing tables | "Maya asked you in #support: is the Globex SSO fix live?" |
| **Committed**: you said you would | The `asks` projection, with a new `reason: commit` whose addressee is the author | Existing tables. New labels in `ask_labels` | "You said you'd look at the Stripe proration bug" |
| **Plate**: you own it | Latest subject state of Linear issues assigned to you and PRs you authored, read at request time | No new table (read model) | "ENG-412 · In progress · 3d", "#1187 · no activity 9d" |

An item gets a **kind**. The UI and the digest phrase a row from its kind:

| Kind | Family | Primary action |
|---|---|---|
| `reply` | Asked | Open in Slack or Email |
| `review` | Asked | Open PR |
| `tell` | Asked | Open in Slack, to the asker |
| `approve` | Asked (#1708) | Open approval |
| `commit` | Committed | Open in Linear when linked to an issue (§4.3), else Open where you said it |
| `issue` | Plate | Open in Linear |
| `pr` | Plate | Open PR |
| `agent` | Asked (phase 9) | Open session |
| `meeting` | Committed (Granola "Do", `research/granola-and-personal-sharing.md`) | Open note |

### 4.2 Dedup: one row per piece of work

Several signals often describe one thing: a Slack ask "can you fix the double-count?", ENG-412 assigned to you, and your PR #1201. These become **one row**, keyed by the chain.

- **The key.** If any signal is a member of a chain (`work_members`, `JOINING` links), the row is `(person, chain)`. Otherwise an ask keys by its thread root, as today, and a plate item keys by its subject (`linear:ENG-412`, `github:pr:...`).
- **The row title** is the chain title when there is one, else the ask's own words, else the issue or PR title.
- **The row's tier** is the highest tier of its signals. Its **why** is that signal's reason. The others are listed in the detail under "Also": "ENG-412 in progress · #1201 open".
- **Resolution is per signal.** The row leaves when every signal in it has left. This uses the existing chain membership. The only new link source is the conversation-to-Linear match in §4.3. When a link is rejected, the signals split back into separate rows, the same as Inbox row 9 ("No longer linked") today.

### 4.3 From conversation to a Linear issue

A commitment or ask often names work that already has an issue: "I'll take ENG-412", "I'll do the onboarding fix". The match turns it into one issue-linked row whose primary action is **Open in Linear**. It runs once per Committed or Asked signal, when the signal is created and again when the post is edited.

**Identity first.** A person matches only issues they can own:
- Slack user to person is the existing `people` identity.
- Person to Linear user is the actor `linear:user:<id>` (N2). It is set by exact email match between the Linear workspace's users and the person's verified Slack or Google email, and can be overridden in Settings → Profile.
- With no Linear identity, only an explicit key (step 1) can link. Semantic matching (step 2) is off for that person, and the stats strip shows no In progress number.

**Matching, first step that links wins:**

| Step | Input | Candidates | Links when | Confidence |
|---|---|---|---|---|
| 1 · Explicit key | A key such as `ENG-412` whose prefix is a connected team in `linear_teams`, or a `linear.app/.../issue/ENG-412` URL, in the post or its thread root | That one issue, in any state | The issue exists in the connected workspace | 1.0 |
| 2 · Title match | The commitment's object ("the onboarding fix") | Open issues (`unstarted`, `started`, `triage`) assigned to the speaker, plus open issues already on the thread's chain. At most 20, ranked by word overlap with the title; the top 3 go to the judge | The judge question `sameWork` (post, issue title and description) | judge p |
| 3 · No match | | | | |

**Thresholds for step 2:**
- **p ≥ 0.85, and the best candidate beats the second by ≥ 0.2:** link. The row shows "Linked to ENG-418 by its title" in the detail's Also list, with **Not this**.
- **0.6 ≤ p < 0.85, or two candidates within 0.2:** no link. The detail offers "Is this ENG-418?" with **Link** and **Not this**. The row keeps the commitment's own action.
- **p < 0.6:** no link, no suggestion.

**Writing the link.** A link writes a `work_members` `JOINING` link between the post's thread and the issue, with source `inbox.match` and the confidence. Step 1 links are accepted. Step 2 links are accepted only at the top threshold, and rejectable. **Not this** rejects the link through the existing reject path, which splits the row (§4.2) and records a negative label for `sameWork`. A rejected pair is never proposed again.

**No match.** The commitment stays a `commit` row titled with your words, with the action **Open where you said it**. The detail offers **Link issue…**, a picker over your open issues. Nothing is created in Linear; this proposal never writes to Linear.

**Worked examples:**
- "I'll take ENG-412" in #eng. Step 1 links ENG-412. The commitment and ENG-412 (In progress) are one row: title "Usage caps double-count on renewals", why "You said you'd take it · In progress 3d", action **Open in Linear**.
- "I'll do the onboarding fix" in #team. No key. Your open issues include ENG-418 "Onboarding: invite step loses the workspace" and ENG-377 "Remove legacy webhook path". `sameWork` returns 0.91 and 0.04. Step 2 links ENG-418, with **Not this** in the detail.
- "I'll look into the flaky test" with your open issues ENG-430 "Flaky billing e2e" (0.72) and ENG-433 "Flaky Slack sync e2e" (0.68). No link. The row is "You said you'd look into the flaky test", action **Open where you said it**, with "Is this ENG-430?" in the detail.

### 4.4 Which action wins

After dedup (§4.2) a row has one primary action, the first that applies in this order. The rest appear under Also in the detail, each with its own link.

| Order | The row contains | Primary action | Why it wins |
|---|---|---|---|
| 1 | A pending approval, or an agent needing input | Open approval / Open session | Something is stopped until you act |
| 2 | An open `reply` or `tell` ask from a person | Open in Slack or Email, at the ask | A person is waiting on your words; the issue does not answer them |
| 3 | A review request | Open PR | The review is the move, not the issue |
| 4 | Your PR failing, with changes requested, or approved and not merged | Open PR | The fix happens on the PR |
| 5 | A Linear issue (on your plate, or linked by §4.3) | Open in Linear | The issue is the durable record of the work |
| 6 | A commitment with no issue | Open where you said it | The conversation is the only record |
| 7 | Your PR, otherwise | Open PR | |
| 8 | A meeting action item | Open note | |

Once the ask at order 2 resolves (you replied), the row keeps its other signals and its action drops to the next order, usually **Open in Linear**. The title follows the same rule as §4.2 and does not change with the action.

## 5. Extraction

### 5.1 Principle: the model labels text, rules decide

Jev already answers yes or no questions about a message with a probability, and that is cheap, metered, cached in `ask_labels` and rebuildable. This proposal adds questions. It never asks a model to rank or to write the list.

The alternative is an hourly model that rewrites a to-do list, Michael's idea. It fails his own complaint: it cannot know what you did, because it is a snapshot. The ledger already sees "what you did" as events. Deterministic tiers over those events keep each row explainable, testable with table tests, and stable between reads.

### 5.2 New judge questions (in `packages/asks/src/ask-questions.ts`)

| Question | Asked of | Yes when | Threshold |
|---|---|---|---|
| `commitsSelf` | Your own Slack post or sent email | You commit to doing a specific thing yourself: "I'll", "will do", "on it", "let me fix", "I'll send it tonight". Not "we should", not reported speech, not a plan without an owner | 0.75 |
| `fulfills` | Your later post in the same thread or DM, with the open commitment's text first | You report the committed thing as done: "done", "shipped", "sent", a link to the PR or doc | 0.75 |
| `deadline` | Any ask or commitment | The text names a time (today, EOD, by Friday, before the call). Returns yes or no. The date itself is parsed deterministically from the text and the event time, never by the model | 0.75 |
| `blocking` | Asks | The asker says they are blocked or waiting to proceed ("blocked on", "can't ship until", "waiting on you") | 0.75 |
| `sameWork` | An ask or commitment, with one candidate Linear issue's title and description | The post is about the work in that issue (§4.3) | 0.85 to link, 0.6 to suggest |

`asksAction`, `requestsWork`, `important`, `answers` and `withdraws` are reused unchanged.

### 5.3 Commitments

- **Cue.** A new seed row in `ask-cues.ts` for `slack.message.posted` and `gmail.message.sent`, reason `commit`. The addressee is the author, `Addressing.Actor`. The judge is `required` on `commitsSelf`. The rule "a person never asks themselves" stays true for asks. A commitment is not an ask; it reuses the projection.
- **When the post answers an open ask to you** (thread reply or adjacent post):
  - **The ask requests work** (`requestsWork ≥ 0.75`) and your reply is `commitsSelf`. The ask becomes your commitment in place: the same id, kind `commit`, and the asker is kept. This replaces stage row 8 ("answered, not parked: Done") for this case only. Parked-on-a-chain behaviour (Waiting, then Tell) is unchanged.
  - **The ask does not request work** (Ayush's "you can pause on…"). The reply answers it, and it is Done as today.
- **A standalone commitment** ("I'll write up the migration plan tonight") is its own item. Its asker is empty: "You said".
- **Resolution**, first match wins:
  1. You post `fulfills` in the thread, or in the DM with the asker.
  2. The chain it belongs to ships, or a PR you authored that links to its thread merges. If someone else is the asker, this goes to Tell (existing rows 10 to 12). If you are the asker, it goes to Done.
  3. The asker withdraws ("never mind").
  4. You mark it done or not mine.
  5. Staleness (§8).

### 5.4 The plate

**Linear.**
- An issue is on your plate when its latest state has `assigneeId` resolving to you, and `stateType` is `unstarted`, `started` or `triage`.
- It leaves when the state becomes `completed` or `canceled`, or it is reassigned.
- **Needs** (N2):
  - store `data.assigneeId` as actor `linear:user:<id>` beside the name;
  - store `data.priority` as Linear's number (1 urgent to 4 low), keeping the label;
  - store `data.dueDate`;
  - emit `linear.issue.updated` when priority, due date or title change. Today the mapper returns nothing for those (`linear-mappers.ts`, `issueKind`).
- **Backfill.** On connect, and nightly, read open issues assigned to connected people through the Linear API. Write `linear.issue.snapshot` events only for issues whose latest stored state differs. No backfill today means an issue that was in progress before connect is invisible until it moves.

**GitHub.** A PR is on your plate when you authored it, it is open, and it is not a draft older than 30 days. It is a row only when it needs you:
- changes requested;
- approved but not merged after 24 hours;
- checks or deploy failed (board `deploy_failed`);
- no activity for 7 days (forgotten).
Otherwise it only counts in the stats.

## 6. Three tiers

Tiers are a pure function `tierOf(signal, facts, now)` in `packages/ledger/src/inbox/tier.ts`, with one table test row per rule. "Working hours" use the person's Slack time zone, already used by `digestDue`.

**Evaluation order.** Rules are checked in this order, and the first that matches wins:

1. **Now**, N1 to N8.
2. **Aging**, L3: an Asked or Committed signal whose last event is 7 or more days old is Later.
3. **Next**, X1 to X6.
4. **Later**, L1 and L2.
5. Anything else is Later.

Aging sits before Next on purpose: X1 and X2 match every open ask and commitment, so if Next were checked first, L3 could never apply. Aging sits after Now: an overdue commitment or a blocked asker stays Now however old it is, because that is the case most likely to be dropped. Plate signals (issues and PRs) never age through L3; they move through their own facts (X3 to X5, L1, L2).

A signal's **last event** is the newest of: the ask or commitment itself, any post in its thread or DM other than a bot's, an edit to it, an Undo or snooze ending, and any event on a signal it is deduplicated with. A row's tier is the highest tier of its signals (§4.2), so a stale commitment linked to an issue that is In progress stays Next through X3.

### 6.1 Now: someone or something is blocked on you, and it gets worse today

| Rule | Example |
|---|---|
| N1 · A customer is waiting: the asker is external (Slack Connect or an email domain outside the org), or a teammate relays a customer ask (`important ≥ 0.6` and the thread is in a customer channel) | "Maya: Globex says SSO is down for all their users" |
| N2 · A promised customer update is due (existing `customerUpdate` Tell) | "ENG-409 is live, tell Maya" |
| N3 · The asker says they are blocked (`blocking`) or names a deadline today or earlier | "Dan: can't cut the release until you approve the migration" |
| N4 · A review request from a person, under 2 working days old, on a non-draft PR | "Ayush asked you to review #1192" |
| N5 · Your commitment is due today or overdue (`deadline`) | "You said you'd send Firecrawl the invoice fix by EOD" |
| N6 · A Linear issue is assigned to you, priority Urgent and not done; or High priority, unstarted and untouched for 2 working days | "ENG-418 Urgent · untouched 2d" |
| N7 · Your PR or chain is failing: `deploy_failed`, or changes requested on your PR | "#1201 deploy failed in production" |
| N8 · An approval is pending for you (#1708), or an agent needs input or did not start (phase 9) | "Codex is waiting for your approval" |

### 6.2 Next: your move, not urgent

| Rule | Example |
|---|---|
| X1 · Any other open ask to you (reply or tell) that passes sensitivity | "John asked you: can you look at the blog draft?" |
| X2 · Your open commitments with no deadline, or a later one | "You said you'd add Nolan to the content channel" |
| X3 · Linear issues assigned to you and in progress (`started`) | "ENG-412 Usage caps double-count on renewals · In progress 3d" |
| X4 · Linear issues assigned to you, unstarted, High, touched within 2 working days | |
| X5 · Your PR is approved but not merged, or a review is older than 2 days | "#1187 approved, not merged" |
| X6 · Meeting action items you own (Granola "Do") | "From standup: send Mintlify the usage export" |

### 6.3 Later: on your plate, not today

| Rule | Example |
|---|---|
| L1 · Your open PR with no activity for 7 days (Michael's forgotten PRs) | "#1144 · no activity 12d" |
| L2 · Linear assigned to you, unstarted, Normal, Low or no priority | "ENG-377 Remove legacy webhook path" |
| L3 · An ask or commitment with no event for 7 days, checked before Next (see evaluation order) | "You said you'd tidy the pricing page copy · 9d" |

**Worked example: aging.** On Monday 1 December at 10:00 you post "I'll add Nolan to #content", with no deadline and no linked issue. Each line is one table test row:

| When | Facts | First rule that matches | Tier |
|---|---|---|---|
| Mon 1 Dec 10:00 | Commitment, last event 0d | X2 (N rules miss, L3 misses at 0d) | Next |
| Mon 8 Dec 09:59 | Last event 6d 23h 59m | X2 | Next |
| Mon 8 Dec 10:00 | Last event 7d | L3, before X2 is reached | Later |
| Tue 9 Dec 11:00 | John posts "any update on Nolan?" in the thread, so the last event is 0d | X2 | Next |
| Fri 12 Dec | On 9 Dec you replied "by Friday", which sets the commitment's deadline, and it is now Friday | N5 | Now |
| Sat 13 Dec | The deadline has passed; still N5 (overdue), regardless of age | N5 | Now |

Had there been no reply from John, the commitment would stay Later and leave the list on 31 December (30 days with no event, §8), counted in "N older". The weekly "still on these?" line asks about it from 15 December (14 days).

### 6.4 Not tiers

- **Waiting** (asks you answered, parked on a chain) is work other people owe you. It is a stat and a quiet group under Later, not a tier.
- **Done**, including auto-resolved, is **Cleared today**.

### 6.5 Order within a tier

Order is a small fixed weighted sum. Each term is a fact, not a model score, so the order can be explained:

```
score = 40·customer + 30·blocking + 25·dueSoon + 15·linearPriority + 10·important + 10·log2(1 + hoursWaiting) + 5·othersWaiting
```

- `dueSoon` is 1 when due within 24h, else 0.
- `linearPriority` maps urgent to 1, high to 0.66, normal to 0.33, and none to 0.
- `important` is the judge's p.
- `othersWaiting` counts distinct people asking in the same row.

Ties go newest first, then by id: the existing `rankOrder` key with `score` in place of `rank`. The weights live in `Config` so the evaluation (§12) can tune them without a deploy.

## 7. Resolution: the core rule

**An item resolves itself once you or a teammate has responded.** The rule covers every family, and each row says which event resolved it.

| Signal | Resolved by | Shown as |
|---|---|---|
| Ask, reply | You post in the thread. You post top-level in the same channel, after the ask, before anyone else posts, within 30 minutes (widen `ADJACENCY_SECONDS` from 120 s, addressee case; owned by thr_87a98b0e85b84e64a4ca2ca24ae592a3). You react ✅ on the ask (needs Slack `reaction_added`, unverified). You reply to the asker by DM or email with `answers` | "You replied in #team · 09:57" |
| Ask, reply | A teammate's post judged `answers`. The post may be in the thread, adjacent, or in another thread of the same chain. The chain case is new; it closes "Ayush replied in the vendor channel" | "Ayush answered in #vendor-stripe" |
| Ask, review | A review, merge, close or removed request (existing) | "You approved #1192" |
| Commitment | `fulfills`, chain shipped, your linked PR merged, the asker withdraws | "#1201 merged" |
| Issue | State completed or canceled, or reassigned | "ENG-412 moved to Done" |
| PR | Merged, closed, or activity that removes the reason | "#1187 merged" |

**What the person sees** (Paper boards "A1 · Cleared because you replied", light and dark):
- A row that resolves while on screen stays in place for one beat, with its why replaced by the cause in `ink-faint` and an **Undo**.
- Then it leaves the list, and the counts drop in the same render.
- **Cleared today** at the foot of the list holds each resolved row with its cause.
- **Undo** writes an `inbox_marks` row that pins the item open until a newer event (`done_seq` semantics reversed).

This motion follows `docs/design/motion-spec.md`: a height collapse on the shared list primitive, never on keyboard actions.

**Never silently wrong.** A judged resolution (`answers`, `fulfills`) under 0.9 resolves the item, but shows the cause with an Undo for the whole day. Charlie's principle 1 ("quiet beats complete") applies to sending, not to clearing: a cleared item you can see and undo is better than a stale item.

## 8. Staleness

- **Plate items never go stale.** They are re-derived from the latest subject state on every read.
- **Asks and commitments:**
  - Next demotes to Later after 7 days with no event on the row. This is rule L3, checked before the Next rules; see the evaluation order and the worked example in §6.
  - Later items older than 30 days leave the list (the existing window), counted as "N older".
- **Still on it?** Once a week the digest asks about commitments older than 14 days in one line: "still on these? <link|3 things>". Opening the link shows them with Keep and Drop. Drop writes `not_mine`. It never asks about the same item twice.
- **Ages show on every row** in the age lane ("3h", "2d"). The stats strip shows the oldest owed age.

## 9. Surfaces

### 9.1 Web, the Inbox page

The recommended direction is **A · Focus list** (boards "A1 · Focus list · dark · recommended" and "A1 · Focus list · light · recommended").

- **Header.** "Inbox", then the stats strip in one line: `2 now · 6 next · 4 in progress · 3 cleared today · oldest 2d`. Every number is a button that filters the list.
- **List column (380px).** Three groups (Now, Next, Later) with counts. A row is two lines:
  - line 1: a 16px kind glyph or asker avatar, the title in `ink`, and the age in the fixed right lane;
  - line 2: the why (the tier reason) in `ink-secondary`, then the place chip.
  Now rows carry the `attention` dot only when a customer is waiting. Nothing else is coloured.
- **Detail pane.** The existing detail (heading, Activity and Thread tabs), plus an **Also** list of the row's other signals. The footer keeps the exit line and the one brand button for the primary action.
- **Keys.** `j` and `k` move, Enter opens the primary action, `E` marks done, `H` snoozes, `1`, `2` and `3` jump to a tier.
- **Cleared today** is a collapsed group at the foot of the list.

Two other directions are drawn for comparison:
- **B · Brief** (board "B · Brief · dark"): a one-column morning brief. A headline ("Two things need you now."), the stats as large numbers, the first Now item as a card with its context and action, then a short Next list. Fastest for one item and closest to the Slack digest, worse for working down a list.
- **C · Three lanes** (board "C · Three lanes · dark"): Now, Next and Later side by side, like a Linear board. Good overview, but it doubles scanning and has no room for the detail pane.

Direction A has every state in light and dark: the focus list, "A1 · Cleared because you replied" (light and dark), and the quiet state. B and C are drawn dark only; a light pass follows only if one of them is picked.

The quiet state is boards "Quiet · nothing needs you" (light and dark): "Nothing needs you right now.", one line of stats ("4 cleared today, 3 of them because someone replied", and when the sources were last checked), and the first Next items still offered.

### 9.2 Slack

**Real time** only for Now items. This replaces `mention || decide` in `push-plan.ts`; rate limits, quiet and mute stay. Copy follows `.agents/skills/bot-voice`:

```
dan's blocked on you: approve the migration before the release <permalink|#eng> · <avazal|open>
```

**The digest at 09:00** has the same tiers, at most 8 lines (`DIGEST_LINES`):

```
morning. 2 now, 6 next, 3 cleared yesterday
*now*
• maya: globex says sso is down for all users <permalink|#support>
• review #1192 for ayush, usage caps rollout <pr|#1192>
*next*
• ENG-412 usage caps double-count · in progress 3d <linear|ENG-412>
• you said you'd add nolan to #content <permalink|#team>
• john asked you to look at the blog draft <permalink|#content>
3 more in avazal <inbox|open>
```

Board "Slack · morning digest DM · light" draws the digest with the two Now items as blocks, each with its one button, and the follow-up when one clears: "cleared ~globex says sso is down~, you replied in #support. 1 left now." with **Undo**. Recommended default: the digest is edited in place (`chat.update`) so a clear never adds a notification; the board draws the cleared line as a separate message only to show its copy.

**Commands** under a push extend `push-commands.ts`:
- `done` marks that item done;
- `snooze` snoozes it until tomorrow;
- `mute`, `quiet` and `resume` stay as they are.

Nothing is sent to a third party.

### 9.3 Agent and MCP

- `inbox_list` gains `tier` (`now`, `next` or `later`) and returns `tier`, `kind`, `why`, `openUrl` and `age` per item, plus `stats`. The same read serves the web, so the agent's "what's next?" equals the page.
- The agent instruction (`apps/ledger-api/agent/instructions.md`) gains one line: for "what should I do?", answer with the Now items, then the top Next item, each with its link.
- `inbox.mark` stays `personOnly`. The Slack `done` command acts as the person through the existing DM claim (decision D9).

## 10. Stats

Stats are personal, shown only to their owner, and computed in the person's time zone.

| Stat | Definition | Why |
|---|---|---|
| **Now** and **Next** | Rows in each tier after dedup and marks | The size of today |
| **In progress** | Linear issues assigned to you with `stateType = started`, plus your open non-draft PRs not on those issues' chains | "Any in-progress Linear tasks" |
| **Cleared today** | Rows that left your list since local midnight: auto-resolved and marked done, excluding not-mine and not-an-ask | The tick-off feeling. Auto-cleared counts too, so the product gets credit for work it noticed |
| **Waiting on others** | Asks you answered that are parked on an unfinished chain, plus your PRs awaiting someone else's review | What you are owed |
| **Oldest owed** | The age of the oldest open Asked row in Now or Next | A single honest number for "am I dropping things?" |

## 11. Privacy

- **Item and marks are private.** The person and their marks, as today (`docs/ledger/inbox.md` §2.5).
- **Org-visible facts stay org-visible.** A commitment made in a public channel is visible to the org as an event and on the chain's timeline. That someone has it on their list is not.
- **Personal sources** (Gmail, Granola, Slack DMs through personal connections) produce items only for their owner. A chain's Waiting row from a personal source shows names and stage, never text (`research/granola-and-personal-sharing.md`).
- **No manager view.** Stats are never shown to anyone else, and no "team throughput" view is part of this proposal (decision D8).
- **The judge sees what it sees today.** Commitment questions run on your own posts in channels the org chose, and on mail the Gmail source already admits.

## 12. Evaluation on real Autumn data

Precedent:
- `packages/ledger/bench/inbox` (#1638): synthetic cases, precision and recall per sensitivity.
- `docs/ledger/linking-research.md`: Clopper–Pearson lower bounds over random real labels before auto-accept.
- `docs/ledger/bot-send-log.md` and `sent:report`: push noise.

The gap is real data, and this plan closes it. All reads are read-only exports from production. Nothing is posted anywhere.

1. **Commitment extraction.**
   - **Sample.** Every Slack post by Charlie, Ayush and John over 14 days in chosen channels, stratified: all posts matching a commitment lexicon ("I'll", "will do", "on it", "let me"), plus 300 random others.
   - **Labelling.** Two labellers mark commitment yes or no. Disagreements go to Charlie.
   - **Report.** Precision and recall at 0.75 with 95% Clopper–Pearson bounds.
   - **Gate.** Precision lower bound ≥ 0.85 and recall ≥ 0.8 before the cue goes live. Redacted cases are added to `bench/inbox/cases.json` (no customer names or secrets).
2. **Resolution accuracy (staleness).**
   - Over 5 working days, each pilot user taps one of three on every open item once a day: still mine, already handled, never mine.
   - **Stale rate** = already handled ÷ shown. Target ≤ 5%; the 12-09 screenshot is one such case.
   - **Wrong-clear rate** = items cleared automatically and then undone ÷ items auto-cleared. Target ≤ 3%.
3. **Tier precision.**
   - Of Now items, the share the person agrees "needed today". Target ≥ 80%.
   - Of Later items, the share they say should have been Now. Target ≤ 5%.
4. **Recall, with Michael's sweep as the oracle.** Once a day, run a sweep agent over the person's Slack, Linear and GitHub: "list everything you think I still owe". A human adjudicates only the differences between that list and the Inbox. Recall = adjudicated true items in the Inbox ÷ all adjudicated true items. Target ≥ 85% for Asked and Committed, and 100% for the Plate (it is deterministic).
5. **Load.** Per person per day: median Now ≤ 3, Next ≤ 10. Engineers see ≥ 4 rows a day, against 1 to 2 today.
6. **Use.**
   - Share of items closed within a day of first showing.
   - Share opened from the Slack digest.
   - Digest mutes per week, from `inbox_dms`.

Free negative labels already exist: `inbox_marks` dismissals (`not_ask`, `not_mine`) and `ask_labels` score distributions.

## 13. Build plan

Every PR follows SWARM rules:
- `bun run fix`, `check`, `typecheck`, `knip` and `test`;
- `test:integration packages/ledger` when the store changes;
- light and dark screenshots for UI;
- files under 150 lines, no comments.

Each step sits behind a `Config` switch so it can be turned off without a revert.

| PR | Owns | Contents | Acceptance |
|---|---|---|---|
| N0 | This doc, Paper | Proposal and boards | Charlie picks a direction and answers §14 |
| N1 · Resolution | `asks/store/slack-adjacency.ts`, `asks/cues/resolve-cues.ts`, `inbox/stage.ts`, `schema/inbox.ts` (Cause) | Addressee adjacency window 30 min (coordinate with thr_87a98b0e85b84e64a4ca2ca24ae592a3). Teammate `answers` across threads of the same chain. `resolved` cause on every item. `inbox.list` group `cleared` (today) | Scenario: the 12-09 `#team` case clears within one drain. Ayush answering in another thread of the chain clears Charlie's item. Undo pins it open |
| N2 · Linear facts | `sources/linear/linear-mappers.ts`, `linear-payloads.ts`, `install/linear-teams.ts` | `assigneeId` actor, priority number, due date, `linear.issue.updated`, snapshot backfill on connect and nightly | Integration: an issue assigned before connect appears after backfill. A priority edit emits one event. Replay is idempotent |
| N3 · Plate read | `inbox/plate/*`, `inbox/store/plate-repository.ts` | Issue and PR signals for the viewer, merged into rows by chain (§4.2) | Postgres: a Slack ask, its Linear issue and its PR on one chain are one row. Rejecting the link splits them. p95 `inbox.list` < 150 ms on the 1M fixture with 500 asks and 200 plate subjects |
| N4 · Commitments | `packages/asks/src/ask-questions.ts`, `asks/cues/*`, `asks/ask-plan.ts`, `inbox/stage.ts`, `bench/inbox` | `commitsSelf`, `fulfills`, `deadline`, `blocking`; the commit cue; ask to commitment conversion | Fake judge: "will do" on a request becomes a commitment; on a stop instruction it is Done. `fulfills` clears. The three §4.3 examples link, link and suggest. Not this splits the row and is never proposed again. Real-data gate §12.1 |
| N5 · Tiers and stats | `inbox/tier.ts`, `inbox/score.ts`, `inbox/stats.ts`, `schema/inbox*.ts`, `api/groups/inbox-api.ts`, web contract | `InboxItem.tier`, `kind`, `why`; groups `now`, `next`, `later`, `cleared`; `inbox.stats` | One table row per rule N1–N8, X1–X6, L1–L3, in the §6 evaluation order, and per stat. One row per primary-action order in §4.4. MCP equals REST |
| N6 · Page | `apps/web/src/ledger/features/inbox/*`, `queries/inbox-queries.ts`, the mock | Direction A, the stats strip, tier groups, Cleared today, keys | e2e on the mock: tiers render, `E` clears with undo, a resolved row clears with its cause, `1`, `2` and `3` jump. Light and dark screenshots. No layout shift |
| N7 · Slack and MCP | `inbox/push/*`, `api/catalog.ts`, `apps/ledger-api/agent/instructions.md` | Real time only for Now, the tiered digest, `done` and `snooze` commands, `inbox_list` tier | `push-plan` tests. `agent:eval` cases for "what should I do next?". `sent:report` noise ≤ today's |
| N8 · Staleness | `inbox/tier.ts`, `inbox/push/*` | Demotion, the 30-day "N older", "still on these?" | `TestClock` tests, including every row of the §6.3 aging example |
| N9 · Agents | After `docs/ledger/agents.md` phase 2 | `agent.session.needs_input` asks; "didn't start": a run or trigger with no `agent.session.started` within 10 min | Scenario over the Devin and Capy fakes |

The order is N1, then N2 and N4 in parallel, then N3 and N5, then N6 and N7, then N8. N9 waits for agent sessions. Run the real-data evaluation after N4 (extraction) and after N6 (tiers, staleness and load) before turning it on for the org.

## 14. Decisions for Charlie

Each has a recommended default.

| # | Decision | Default |
|---|---|---|
| D1 | Tier names | **Now, Next, Later.** Plain words beat P1, P2 and P3, and they read well in Slack |
| D2 | Direction | **A · Focus list** |
| D3 | Linear in-progress issues: rows or only a stat? | **Rows in Next, at most 5 shown, the rest behind the In progress stat.** Charlie asked for them explicitly |
| D4 | Are all review requests Now? | **Only from a person, on a non-draft PR, under 2 working days old.** Older reviews go to Next |
| D5 | Standalone commitments with no ask ("I'll write the plan tonight") | **Yes, at `commitsSelf ≥ 0.75` and with a specific object** |
| D6 | Real-time DMs | **Now items only** |
| D7 | Sensitivity | **Keep quiet as the default for Asked items in DMs. The list shows Next and Later at balanced.** Plate items ignore sensitivity |
| D8 | Who sees stats | **Only you.** No manager view |
| D9 | May the Slack bot mark an item done when you reply `done` under its push? | **Yes, for your own items only** |
| D10 | Linear backfill | **Snapshot open issues assigned to connected people on connect and nightly, read-only** |
| D11 | Undo window for auto-cleared items | **Until the end of the day**, in Cleared today |
| D12 | When a digest item clears, tell the person in Slack? | **Edit the digest in place** (strike it through, with Undo). No new message |

## 15. Not verified

- **The diagnosis of the 12-09 case** (the 120 s adjacency window) is from reading the code, not a reproduction. thr_87a98b0e85b84e64a4ca2ca24ae592a3 owns the fix; at 10:11 UTC it had no PR yet, and its work also clears items when an explicitly cited PR merges or closes or a Linear issue completes or is cancelled. N1 should start from whatever it merges. It also noted that `inbox-phrase.ts` renders every finished cause as "shipped", even `wontShip`; the cleared-row copy in §7 needs the real cause.
- **Whether the Slack mapper always sets a message permalink** in `url`, and whether Slack `reaction_added` events are captured. Both need checking before N1 relies on reactions.
- **The Linear webhook resources** the install subscribes to beyond Issue, Comment, Project and Cycle. Whether Linear's API allows the nightly snapshot within rate limits for Autumn's workspace.
- **No production data was queried.** Every target in §12 is a target, not a measurement. The only measured inbox numbers are the synthetic bench's (#1638).
- **The Mobbin references skill** needs the Mobbin MCP, which is not connected here. The references were taken from my knowledge of the products: Linear's My Issues and Inbox, Attio's tasks, Codex and Cursor's agent queues, and Cognition's Devin session list. They were not re-checked live.
