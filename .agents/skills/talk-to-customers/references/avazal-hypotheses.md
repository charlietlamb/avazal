# Avazal's riskiest hypotheses

Read on 2026-11-23 from `docs/plans`, `docs/demo`, the landing page and the demo story. Every hypothesis here was set by the founder and tested only on our own company. The plans measure whether a label is accurate; none measures whether anyone wants the product. No customer interviews are recorded.

## What we don't know yet

- **The customer model is one company, our own.** The test mailbox, the real Slack and the labelled sets all come from it. The demo company Brindle mirrors it.
- **Two buyers are implied.** The landing page says "The agentic workspace for engineering teams"; the demo hero is a CEO whose inbox is investors, customers and candidates.
- **The target is stated once.** "For a team that adopts Avazal together (our target: small teams)" (`docs/plans/avazal-wrap.md`) justifies live presence and typing. Nothing defines team size, roles, buyer or price.
- **Company value is asserted, not measured, and invisible by design.** Brain v1 promises "a shared, maintained understanding of the company", but the brain never speaks and keeps its documents agent-internal. What ships today (sorted inbox, drafts) is individual value.
- **Slack may not allow it to be sold.** Without a partner agreement Avazal's Slack "can't be sold legally" (`docs/plans/slack-parity.md`), and the partner pitch ("not a Slack client") contradicts the quality bar ("Avazal replaces Slack").

## Hypotheses, ranked

Ranked by how much of the plan breaks if wrong, times how untested. Test H1 and H2 first through founder and boss interviews: they decide who the customer is. H4 and H6 come out of the same conversations. H3, H5 and H7 need shadowing.

| # | Hypothesis | Source | Confirms | Kills |
|---|---|---|---|---|
| H1 | The value is company-level, not personal triage. Most messages a person gets don't need them. | `ambient.md` | Bosses tell a severity 3–4 story about a missed or late message (lost deal, churned customer, slow fix) unprompted, in 4+ of 8 companies | Bosses can't name a cost, people cope fine with mentions-only notifications, every pain is severity 0–2 |
| H2 | Small teams adopt together | `avazal-wrap.md` | The founder or lead picks tools for the whole team; the last switch was team-wide and stuck; a lead commits 3+ teammates to a 2-week pilot | Tool choice is individual; team-wide switches were abandoned within weeks |
| H3 | People will leave the official Slack client | quality-bar skill, `avazal-wrap.md` | Shadowing shows mostly reading, replying, threads and search; "Slack is just where messages are" | Daily use of huddles, workflows, canvases, lists or mobile; admins block unofficial clients |
| H4 | Teams will let a third party read every DM and inbox into a shared brain | `docs/ledger/architecture.md` | They already run apps with history scopes; the admin approves on the call; people connect personal Gmail without hesitation | Security review, a no-third-party-AI policy, people refuse to connect inboxes |
| H5 | Linking messages to work matters: duplicate bugs, "any news on ENG-412?", waiting-on | `ambient.md` | 2+ search, ask or copy-paste events per shadowing session to find the earlier report, issue or thread | One person holds it in their head and it works; existing Slack↔Linear integrations cover it; search succeeds fast |
| H6 | Urgent work arrives as human messages, not alerts | `ambient.md` | Incident stories begin with a customer or teammate message | Incidents start in PagerDuty, Sentry, Datadog or alert channels |
| H7 | People will write rules that hand messages to coding agents | `triggers.md` | People already paste Slack bug reports into Claude Code or Cursor by hand and keep Slack workflows or Gmail filters running | Nobody does it by hand; rule tools they tried were abandoned; no trust in agents with customer bugs |
| H8 | Drafting email in the user's voice matters to small tech teams | `ai-drafting-report.md` | Founders, sales and support spend a meaningful share of reply time in email and mention drafting as a bottleneck unprompted | Under ~10% of reply effort is email, or slow replies are slow because of decisions, not writing |

Also stated without evidence: "remind me unless someone replies" is "the most common reminder people set by hand" (`chat-requests.md`); teams already track asks with 👀/✅ (`chat-requests.md`); users won't install a Chrome extension (`slack-session-sync.md`, contradicted by `slack-unblocking.md`).
