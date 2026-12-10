---
name: principle-model-judges
description: "Apply when writing or reviewing Inbox, asks, push or trigger code that decides what a message means. Code gathers facts and candidate options, Jev judges, code applies the verdict."
disable-model-invocation: true
---

# Code Gathers, Model Judges

Code collects facts and candidates. Jev (`@avazal/jev/question`, `Question.noul` or `Question.choice`) decides what a message means. Code applies the verdict.

Fixed code may decide:

- Facts: who posted, where, in which thread, the state of a PR or issue, whether an ask is open.
- User settings: sensitivity and note picks (`inbox/sensitivity.ts`).
- Safety, privacy and cost caps: visibility, how many candidates go to Jev, the spend safeguard.
- Applying a verdict: stage rows (`inbox/stage.ts`), push holds (`inbox/push/push-plan.ts`).

Fixed code may not decide what a message means:

- Time windows that stand in for "this is a reply to that" (the old ten-minute Slack answer window).
- Regexes or keyword lists over message text.
- "The latest one" heuristics that pick which ask a message is about.
- Hardcoded ranks that stand in for importance or urgency.

Review checklist:

- Does the change read message text, timing or order to decide meaning? Gather the candidates instead and ask Jev one question.
- With several candidates, use one `Question.choice` with a `none` option, not a noul per candidate.
- Is every candidate list capped, and is the cap a cost limit rather than a relevance rule?
- Is the question, its input and its threshold listed in the Judgements table of `docs/ledger/inbox.md`?
- Does `bun run check:judgements` still pass? Its baseline only goes down.
