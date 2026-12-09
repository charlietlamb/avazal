# Inbox: what is my next action?

**Status: plan, decisions agreed by Charlie on 2026-12-09. The H1 list (#1761) and auto-resolve on reply (#1765) shipped first. Phase 1 adds the Cleared group, reasons, and Undo. Phases 2 and 3 are not built.**

## 1. The problem

From Charlie's coffee with Michael Ryaboy (Granola, 2026-12-04):

- His biggest problem is saying he'll do something, then forgetting it. He also has open PRs he forgot he had.
- To-dos should update themselves: "If my boss told me to do something, why do I have to update a to-do?"
- It must know when he has already done something. His workaround, an agent that sweeps Slack and email, can't tell.
- Linear matters less now; anything under two hours just gets done. The work lives in Slack.
- What he wants from it: "what is my next action?"
- Some signals are personal, so they stay private.

## 2. What it looks like

- **The list.** The H1 list as shipped: Now, Next and Later, the same two-line rows, plus the Cleared header H1 already draws.
- **Three kinds of row.**
  - **Asked:** someone needs your move. Live today.
  - **You said you would:** "I'll fix that", "will look tomorrow".
  - **Your open work:** your open PRs, and Linear issues assigned to you that are in progress or urgent.
- **One row per piece of work.** A Slack ask, its Linear issue and its PR are one row, joined by their chain.
- **Clears itself.**
  - Certain (you replied in the thread, the PR merged, the issue closed): clears.
  - Judgement call (a teammate answered, the asker withdrew, you said it's done): clears with the reason shown and Undo.
  - Weak evidence: never clears.
- **Moves itself.** The asker says they're blocked, or changes are requested on your PR: Now. No activity for a week: Later.
- **Your actions win.** Done, snooze and Undo hold until something genuinely new happens.
- **Private.** Personal sources only create items for their owner; only you see your list.

## 3. Decisions (agreed 2026-12-09)

| # | Decision | Agreed |
|---|---|---|
| D1 | Judgement-call clears | Clear with the reason shown and Undo |
| D2 | "You said you would" without a ticket | Yes, but only after testing accuracy on real Slack messages |
| D3 | In-progress Linear issues assigned to you | Show in Next |

## 4. Design: everything is an ask

The Inbox already has one pipeline: an **ask cue** turns an event into an ask for a person (`asks/cues/ask-cues.ts`), **resolve cues** close it (`asks/cues/resolve-cues.ts`), and `inbox/stage.ts` derives the row at read time from facts and marks. Every new row kind is one more cue on that pipeline. No new item model, store, table, worker or module.

| Row | Ask cue (new entry in `ASK_CUES`) | Addressed to | Clears through |
|---|---|---|---|
| Changes requested on your PR | `github.review.changes_requested` | PR author | Existing: review re-requested, PR merged or closed (`finish.ts`) |
| Your open PR | `github.pull_request.opened` | PR author | Existing: PR merged or closed |
| Linear issue assigned to you | `linear.issue.assigned` or `linear.issue.moved`, only when in progress or Urgent | Assignee | Existing: chain done or cancelled; new resolve cue when reassigned away |
| You said you would | `slack.message.posted`, judged `commitsSelf` | The poster | New resolve cue: your later post judged `fulfils`; existing: chain ships |

**One row per piece of work.** Items already carry their chain. `inbox/store/inbox-items.ts` keeps one item per chain (the first in `inboxOrder`); items with no chain stay separate.

**Tiers stay in the web rule shipped in #1761** (`inbox-tier.ts`), extended with: a blocked asker, changes requested or an Urgent issue goes to Now; an in-progress issue goes to Next; an open PR with nothing else to do goes to Later. Aging to Later after 7 days is already there.

**Undo.** Judgement clears already land as `stage: "done"` with a `resolved` cause. Undo writes one new mark field, `keptSeq`; a new first-match row in `STAGE_ROWS` keeps the item open while `keptSeq` is at or past the answer's seq. A newer event clears it again normally.

**Cleared.** `INBOX_GROUPS` (`apps/web/src/ledger/queries/inbox-queries.ts`) adds `done`, limited to today, rendered under H1's Cleared header with the cause and Undo.

### New pieces, in full

- Ask reasons `pr`, `issue` and ask kind `promise` in `schema/inbox.ts`. A promise is its own kind because the existing resolve cue clears any `reply` ask the moment its addressee posts in the thread, which would clear a promise on your next message.
- `Addressing.Author` in `ask-cue.ts`; an optional field check on a cue (for "in progress or Urgent").
- Judge questions `blocking`, `commitsSelf`, `fulfils` in `@avazal/asks/ask-questions`, asked in the existing judge call.
- `data.assigneeId` and the priority number in `sources/linear/linear-mappers.ts`, so the assignee resolves to a person.
- Mark field `keptSeq` (one column on the marks table).

## 5. Build phases

Each phase is one PR, docs-first tests in the existing suites, light and dark screenshots for UI.

1. **Clears with reason and Undo.** `keptSeq`, the Cleared group, the reason on cleared rows. Builds on the in-flight PR and issue resolution work (thr_87a98b0e85b84e64a4ca2ca24ae592a3).
2. **Your open work.** The three GitHub and Linear cues, the Linear mapper fields, one-row-per-chain, the tier additions, `blocking`.
3. **You said you would.** `Addressing.Author`, `commitsSelf`, `fulfils`. Label 100 real Slack posts first; ship only at precision ≥ 0.85 (D2).

## 6. Not doing now

| Cut | Why |
|---|---|
| iMessage, Twitter DMs, drafting replies, an hourly sweep agent | Out of scope; the Inbox updates on each event instead |
| A transitions log, an event router, a wake-up worker for time-based moves | Read-time derivation already applies every new event; 7-day aging is a read-time rule |
| Moving tiers to the server | The web rule is enough until Slack or MCP need tiers |
| Deadlines ("by Friday") | Needs date extraction and a timer; add if real data shows deadlines are common |
| "Looks handled?" for weak evidence | Weak evidence simply doesn't clear; that is enough |
| Matching chat to Linear issues by title | Chains already join explicit references; fuzzy matching is a later accuracy problem |
| Idle-PR and approved-but-unmerged rules | Every open PR is already a Later row |
| Slack digest and push changes, MCP fields, a replay evaluation harness, the ten extra ideas | Not needed for "what is my next action?" in the list |
