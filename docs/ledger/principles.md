# Ledger: product principles and current priorities

From Charlie's note "Product triggers and inbox setup", 2026-12-07. Every swarm and thread working on the Ledger reads this before starting work. Where a plan or spec disagrees with a principle here, this file wins.

## Principles

1. **Quiet beats complete.** A product that notifies too much is worse than no product. Never send a DM, Inbox ask or trigger fire unless the case is clearly one the user wanted. When in doubt, stay silent.
2. **Five or six screens, no more.** Today's screens are Inbox, Log, Chains, People, Sources and Settings, with Triggers added because a customer (Ayesha) asked for it on 2026-12-07. Add no new page or major surface unless a customer explicitly asks for it.
3. **No feature creep.** Ship deliberately, not because something is easy to build. Each change must serve something a user asked for or a principle here.
4. **Simple to the user.** The complexity stays behind the scenes. The dashboard should stay as plain as it is today.
5. **Quality over speed.** Test end to end, cover the edge cases, and don't cut corners. Ship designs to Paper first, then code, then deploy once it's tested.
6. **One owner per feature.** If another swarm owns a feature, don't build it yourself. Send that swarm the context and point it at this file.
7. **Code gathers, model judges.** Code collects facts and candidate options, Jev decides what a message means, and code applies the verdict. Fixed code may decide facts (who, where, the state of a PR or issue, whether an ask is open), user settings (sensitivity and notes), safety, privacy and cost caps, and how a judged verdict is applied (stage rows, push holds). It may not decide meaning: no time windows standing in for "this answers that", no regexes or keywords over message text, no "the latest open ask" heuristics, and no fixed ranks standing in for importance. The ten-minute Slack answer window broke this: a top-level reply posted eleven minutes after the ask, or to the second of two open asks, never reached the judge, so Charlie's answers left asks open. Every Jev question is listed in the Judgements table of [the Inbox plan](inbox.md#26-judgements), and `bun run check:judgements` only lets time windows and text regexes in `packages/ledger/src/{asks,inbox}` go down.

## Current priorities

| Priority | What | Owner |
|---|---|---|
| 1 | **Slack through personal connections**, so the Inbox sees the channels where most issues come up without admin access to customer channels. Merged and deployed in #1606. What's left is checking it surfaces the right messages once a member connects. | Ledger (CTO swarm) |
| 2 | **Production deploys from Slack.** For Autumn, what matters is when a change is swapped into production, not when it merges. A deploy bot posts in a channel and replies in its thread with updates. Capture both the top-level message and the thread replies, and surface them correctly. | Ledger (CTO swarm) |
| 3 | **Triggers that don't over-fire.** Make it very clear which events fire a trigger, run end-to-end tests over every edge case, and fire only in the cases intended. If a natural-language trigger asks for something unsupported (Discord, booking a flight), say so plainly instead of silently doing nothing. Do this without a hand-maintained feature list. Per-trigger sensitivity stays on the backlog. | Triggers swarm |
| 4 | **Inbox sensitivity.** Add a sensitivity control and a short instruction the user can give, such as "skip code events, flag important emails and Slack". It goes on an existing screen, not a new page, and it needs a Paper design before it's built. The default stays quiet. | Ledger (CTO swarm) |
| 5 | **Email without Google's audit.** Find a hosted Gmail connector that avoids Google's app review and security audit, at roughly a $20/month flat price for 20–30 accounts. Research other worthwhile sources too (X/Twitter DMs and others). This is research only until Charlie picks one. | Ledger (CTO swarm) |
