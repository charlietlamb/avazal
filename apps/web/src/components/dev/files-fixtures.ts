import { ConversationId } from "@avazal/schema/chat/ids";
import {
  DocumentId,
  DocumentRevisionId,
  type FileNode,
} from "@avazal/schema/documents/documents";
export const PILOT_ID = DocumentId.make("doc_pilot");
const FOLDER_ID = DocumentId.make("doc_customers");
const NOW = "2026-10-28T22:00:00.000Z";

const fixtureNode = (
  id: `doc_${string}`,
  name: string,
  parentId: DocumentId | null,
  kind: FileNode["kind"]
): FileNode => ({
  id: DocumentId.make(id),
  parentId,
  name,
  kind,
  revisionId: kind === "file" ? DocumentRevisionId.make(`drev_${id}`) : null,
  version: 1,
  updatedAt: NOW,
});

const slackCanvas = (
  id: `doc_${string}`,
  name: string,
  channel: string,
  kind: "channel" | "private" = "channel"
): FileNode => ({
  ...fixtureNode(id, name, null, "file"),
  source: {
    provider: "slack",
    conversationId: ConversationId.make(`chcv_${channel}`),
    channel: { name: channel, kind },
  },
});

export const FILES_FIXTURE: readonly FileNode[] = [
  fixtureNode("doc_customers", "customers", null, "folder"),
  fixtureNode("doc_harbor", "harbor-renewal.md", FOLDER_ID, "file"),
  fixtureNode("doc_acme", "acme-onboarding.md", FOLDER_ID, "file"),
  fixtureNode("doc_engineering", "engineering", null, "folder"),
  fixtureNode("doc_handbook", "handbook", null, "folder"),
  fixtureNode("doc_roadmap", "roadmap.md", null, "file"),
  slackCanvas("doc_pilot", "Northwind pilot plan", "team"),
  slackCanvas("doc_upfront", "Bill Upfront PRD", "team"),
  slackCanvas("doc_contracts", "PRD: Contracts", "team"),
  slackCanvas("doc_rates", "Release rate cards and discounts", "billing"),
  slackCanvas("doc_audit", "Audit logs", "billing"),
  slackCanvas("doc_board", "Board prep", "leadership", "private"),
];

export const PILOT_MARKDOWN = `# Northwind pilot plan

Draft by Maya Chen for the Northwind ops team. Builds on the October usage export. Status: in review.

## Goal

Get Northwind live on usage-based billing in two regions by mid-November, with a six-month retention term and an option to extend, so legal can sign this week.

## Where things stand

- **Legal.** Fine with everything except clause 7.2, per [Re: Pilot contract redlines](#redlines).
- **Billing.** Refund policy to be agreed before the renewal call in #billing-approvals.
- **Usage.** Metering reads from \`usage_events\` in both regions.

## Next steps

- [x] Send redlined contract to Northwind
- [ ] Agree retention wording for 7.2 with Ana
- [ ] Book onboarding for the week of 10 November

---

### Open questions

1. Do we bill the EU region in euros from day one, or convert at month end?
2. Who owns dispute triage while the pilot runs?
`;

export const TYPOGRAPHY_MARKDOWN = `# Northwind launch guide

A shared guide for the team preparing the customer launch. Review the [launch checklist](https://example.com/launch) before making changes.

Keep updates concise so the next person can quickly understand what changed.

## Before the launch

Confirm the owner of each task and record any remaining questions.

- Review the customer requirements.
- Check the release plan with engineering.
  - Confirm the deployment window.
  - Keep a rollback plan ready.

### Final checks

1. Run the smoke checks.
2. Share the release summary.

- [x] Confirm the launch owner
- [ ] Review the handover notes and make sure the next person has enough context to continue without needing another meeting

> Keep the customer informed before changing the rollout date.
>
> Record the decision here so everyone can find it.

## Technical handover

Set \`release.ready\` only after the checks pass.

\`\`\`ts
const release = { ready: true };
await publish(release);
\`\`\`

\`\`\`
release status --include version, environment, owner, checks, approvals, and rollback plan
release publish --confirm
\`\`\`

| Owner | Responsibility |
| --- | --- |
| Maya | Customer communication |
| Daniel | Deployment and rollback |

---

Questions go in the launch channel. Keep this document current.
`;

export const SLACK_CANVAS_MARKDOWN = `# Renewals tracker

::: {.callout}
**Updated**: contracts aren't stored in the CRM yet, so <@U0123ABC> keeps this list current.
:::

As of <!date^1792929600^{date_short}|25 Oct>, of the 105 paid accounts, 12 renew this quarter.

<!here> please review the list in <#C024BE91L|renewals> before Friday.

- [ ] <@U0999XYZ> to confirm the Northwind terms
- [x] <!subteam^S0614TZR7|@finance> to send invoices

Context is in [the renewal thread](https://example.slack.com/archives/C024BE91L/p1792929600000100) and the [billing guide](https://example.com/billing).

![Renewal forecast](https://example.slack.com/files/U0123ABC/F07RENEWAL/forecast.png)

\`\`\`sql
select account, renews_on from renewals where renews_on < now() + interval '90 days' order by renews_on, account, owner, region, plan_tier, seats;
\`\`\`

\`\`\`
renewals export --quarter Q4
\`\`\`
`;
