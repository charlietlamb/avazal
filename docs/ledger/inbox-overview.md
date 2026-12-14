# Inbox: how it works and what to improve

Engineering overview of the Inbox on `main` as of #1817. What users see is in [Inbox today](inbox-today.md); the full model and decision tables are in [the Inbox plan](inbox.md) (§2.2 cues, §2.3 stage rows, §2.6 every Jev question). This page links them together and ranks the next fixes. Paths are under `packages/ledger/src` unless stated.

## 1. How it works

```mermaid
flowchart LR
  E[Events: Slack, Gmail, GitHub, Linear] --> D[Ask deriver: cues]
  D -->|judge none| A[(asks)]
  D -->|filter / required| J[Ask judge: Jev labels]
  J --> A
  E --> L[Link judge: Jev] --> C[(chains)]
  A --> I[itemOf at read time: stage, tier, order]
  C --> I
  I --> W[Web Inbox]
  I --> P[DM pass: holds, then Jev-written DM]
```

| Step | What happens | Code or model | Where |
|---|---|---|---|
| Ask cues | One seed row per event type says who is addressed and whether Jev must agree. Slack @mention: Jev `asksAction` filters. Slack thread reply to the root author and Gmail: Jev required. GitHub review request, changes requested on your PR, Linear issue assigned to you while urgent or in progress: no judge. Your own open PR is no longer a cue (#1817). | Code picks candidates, model judges Slack and Gmail | `asks/cues/ask-cues.ts` |
| Judge | One Jev call per message answers every question its cues need (`asksAction`, `requestsWork`, `blocking`, `important`, `aboutCode`, plus `answers`, `withdraws` and the customer-promise pair on an open ask's thread). Answers are stored as labels and applied at 0.75. | Model | `asks/judge/judge-call.ts`, `asks/store/ask-judge-live.ts` |
| Resolve | Seed rows close asks: the addressee's thread reply, a review, a merge or close, a Linear issue finishing. A teammate's reply or the asker's "never mind" closes only if Jev says `answers` or `withdraws`. | Code for provider events, model for meaning | `asks/cues/resolve-cues.ts` |
| Top-level Slack answers | A top-level post with no mentions gathers up to 8 of the newest reply asks in that channel that are still in someone's Inbox and that the poster is party to (addressee, asker, or replied in the thread). One Jev `channelAnswer` choice picks answers N, withdraws N, continues or none (#1810, replacing #1798's time window and "latest ask" rule). | Code gathers, model chooses | `asks/store/channel-asks.ts`, `asks/judge/channel-answer.ts` |
| Work links | Jev scores candidate pairs (thread to PR or issue, PR to issue). Links at 0.5 or more keep their relation and join the chain. If one source fans out to several targets and Jev's `several` answer clears 0.5, or two targets share a kind (`spread`), the links are demoted to `touches`, which attaches instead of joining. | Model scores, code applies a demotion rule | `links/judge/judged-links.ts`, `work/store/attachments.ts` |
| Stage | `itemOf` runs the §2.3 rows over facts (resolver, chain, finish, reopen, mark) at read time: Needs you (Reply, Decide, Tell), Waiting, Done or hidden. Nothing about the item is stored except marks. | Code over judged facts | `inbox/item-of.ts`, `inbox/stage.ts`, `inbox/facts-of.ts` |
| Tier and order | Now: Jev `blocking` ≥ 0.75, changes requested, urgent Linear issue, or Jev `important` ≥ 0.6. Next: other Needs you under 7 days. Later: Waiting, or 7 days old. Cleared: Done. Within a tier a customer follow-up Tell leads, then newest ask (#1814). One row per chain. Sensitivity and note picks hide Needs you items below the bar and count them. | Code over stored Jev scores | `inbox/inbox-tier.ts`, `inbox/priority.ts`, `inbox/store/inbox-items.ts`, `inbox/sensitivity.ts` |
| Web | Rows group by tier; Cleared shows only items resolved or finished today. The detail merges the thread with the chain's events, hides checks, and highlights the asking message only when someone else asked and it is not a native GitHub or Linear cue. | Code | `apps/web/src/ledger/features/inbox/inbox-tier.ts`, `apps/web/src/ledger/queries/compose-inbox.ts`, `compose-inbox-detail.ts` |
| DMs | On each tail tick, for people who can be DMed: take Needs you items asked since they subscribed (#1775), skip ones already claimed, then hold in order `muted`, `own_work` (asker is you, #1795), `slack_already_notified` (any Slack-origin item, #1794), `too_fresh` (under 1 minute), `awaiting_answer`, `quiet`. Holds are recorded; the rest go out in one DM written by the Slackbot agent. `quiet`, `too_fresh` and `awaiting_answer` holds are passing: each tick re-plans them, so an item held for quiet time is sent when quiet time ends (or on "resume") if it is still Needs you and no earlier hold now applies; Done, snoozed or dismissed items are not. A send that fails transiently (agent unavailable, a retryable Slack error after the in-call retries) is retried after 1, 5 and 30 minutes while the item is still Needs you, then stays `not_sent` with its reason and `attempts`; an `unknown` send (Slack may have delivered it) is never retried. | Code holds, model writes the text | `inbox/push/push-plan.ts`, `inbox/store/inbox-dms-live.ts`, `inbox/store/dms-repository.ts`, `inbox/push/push-message.ts` |

Every read, the deriver and the channel gather look back 30 days (`asks/ask-window.ts`).

## 2. What to improve

Ranked by user impact. Each follows [principle 7](principles.md): code gathers facts, Jev judges meaning.

| # | Problem | Proposed change | Size |
|---|---|---|---|
| 1 | The same work shows twice (ATMN-76): the `spread` rule in `judged-links.ts` demotes a thread's links to `touches` when two targets share a kind, so the thread never joins the chain and its ask shows beside the Linear item. It is a code heuristic deciding meaning. | Let only Jev's `several` answer crowd a source. The change exists on `fix/judge-several-model-judges` (unmerged); land it after a link-judge eval on prod pairs. | S |
| 2 | Cue changes leave stale stored asks: #1817 needed hand-written SQL (`drizzle-ledger/0054_inbox_close_own_open_prs.sql`) to close asks the old cue had made. The next cue or resolve change will need another. | Version the cue seed and let a version change re-derive asks for the affected event types, instead of one-off migrations. | M |
| 3 | "Is this my own?" is decided in four places, and each self-ask bug was fixed in one of them: the cues (`selfTarget` in `ask-plan.ts`, and dropping own-PR cues in #1817), `own` in `item-of.ts` (#1800), the `own_work` DM hold (#1795) and the detail's ask line (#1800). | Decide ownership once when the ask is planned (`asks/ask-plan.ts`) and have the item, the DM pass and the web read that one fact. | S |
| 4 | A top-level Slack reply that @mentions anyone is never offered as an answer: `unaddressedPost` in `channel-asks.ts` requires no mentions, so "@John done, shipped" leaves John's ask to you open (the #1798/#1810 family). | Gather channel candidates for mentioned posts too, and let the `channelAnswer` choice decide; the mention cue still runs for new asks. | S |
| 5 | Wording drifts by surface: assigned issues read "needs a decision" until #1812 patched the row, the heading and the DM copy separately. | One phrase per ask reason shared by `compose-inbox.ts`, `inbox-heading.tsx` and `push-message.ts`. | S |
| 6 | No check runs against the live Inbox. The `98-ledger-inbox-*` Playwright specs run on the local stack, and `bench/answers` and `bench/inbox` replay prod-shaped cases offline, so regressions were found by Charlie reading his own Inbox. | A post-deploy smoke on a test org (mention appears, reply clears, own PR absent, no DM for Slack asks) and the two benches run as evals before deploys that touch asks or links. | M |
