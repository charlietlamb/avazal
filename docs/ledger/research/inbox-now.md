# Inbox: what is my next action?

**Status: plan, decisions agreed by Charlie on 2026-12-09. Only the H1 list is built (#1761).** No further build without Charlie's go-ahead.

## 1. The problem

From Charlie's coffee with Michael Ryaboy (Granola, 2026-12-04):

- His biggest problem is saying he'll do something, then forgetting it. He also has open PRs he forgot he had.
- To-dos should update themselves: "If my boss told me to do something, why do I have to update a to-do?"
- It must know when he has already done something. His workaround, an agent that sweeps Slack and email, can't tell.
- Linear matters less now; anything under two hours just gets done. The work lives in Slack.
- What he wants from it: "what is my next action?"
- On all the time and fast. Some signals are personal, so they stay private.

## 2. What it looks like

- **The list.** The H1 list as shipped: Now, Next and Later, the same two-line rows. No new visual elements.
- **Three kinds of row.**
  - **Asked:** someone needs your move. Live today.
  - **You said you would:** "I'll fix that", "will look tomorrow". The main new piece.
  - **Your open work:** your PRs that are stuck or forgotten, and Linear issues assigned to you that are in progress or urgent.
- **One row per piece of work.** A Slack ask, its Linear issue and its PR are one row, joined by their chain.
- **Clears itself.**
  - Certain (you replied in the thread, the PR merged, the issue closed): clears.
  - Judgement call (a teammate answered, you posted that it's done): clears with the reason shown and Undo.
  - Weak evidence: never clears.
- **Moves itself.** The asker says they're blocked or a deadline arrives: Now. No activity for a week: Later.
- **Your actions win.** Done and snooze hold until something genuinely new happens.
- **Private.** Personal sources only create items for their owner; only you see your list.

## 3. Decisions (agreed 2026-12-09)

| # | Decision | Agreed |
|---|---|---|
| D1 | Judgement-call clears | Clear with the reason shown and Undo |
| D2 | "You said you would" without a ticket | Yes, but only after testing accuracy on real Slack messages |
| D3 | In-progress Linear issues assigned to you | Show in Next |

## 4. Not doing now

- More sources (iMessage, Twitter DMs).
- Drafting replies.
- An hourly sweep agent; the Inbox updates on each event instead.

## 5. Build sketch

1. **Clears and moves on events.** Each new event re-checks the items it touches with the existing rules (`packages/ledger/src/inbox/stage.ts`); certain clears, judgement clears with reason and Undo; tier rules move to the server, replacing the interim client rule in `inbox-tier.ts`. Builds on the in-flight PR and issue resolution work.
2. **Your open work.** Linear assignee, priority and state, plus your PRs; one row per chain.
3. **"You said you would".** Measure accuracy on real Slack messages first; ship only if it passes.
