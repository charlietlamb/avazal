import { COMPANIES, external, REQUESTS, team } from "@avazal/fixtures/story";
import { dueText, prLink, staffName } from "./shared";
import type { DemoFolder } from "./types";

const nvidia = COMPANIES.nvidia.name;

export const meetingsFolder: DemoFolder = {
  name: "Meetings",
  files: [
    {
      name: "Weekly product sync",
      markdown: `# Weekly product sync

**Attendees:** ${staffName("charlie")}, ${team.maya.name}, ${team.daniel.name}, ${team.priya.name}, ${team.sarah.name}, ${team.tom.name}

## Status

- SCIM: ${prLink("scim")} is in review. ${team.daniel.name} expects a merge once ${external.keiko.name}'s checklist is answered.
- Audit log API: ${team.tom.name} has the write path in and is starting the read API.
- Residency: EU storage is up in staging; regional keys land this week.
- Figma: credit balance and invoice layout v3 both in review.

## Decisions

1. SCIM tokens expire after 90 days by default.
2. Bulk export ships S3 first; GCS follows once Figma confirms they need it.
3. Merchant-level invoice grouping waits for ${team.priya.name}'s design pass.

## Action items

- ${team.daniel.name}: merge SCIM and post an update in the ${nvidia} channel (${dueText(REQUESTS.nvidiaSso.dueInDays)}).
- ${team.tom.name}: share the audit log schema with ${external.keiko.name}.
- ${team.priya.name}: sketch invoice grouping for ${external.nina.name}.
- ${team.sarah.name}: send the Apple questionnaire status to ${staffName("charlie")}.
`,
    },
    {
      name: `${nvidia} QBR`,
      markdown: `# ${nvidia} quarterly business review

**Brindle:** ${staffName("charlie")}, ${team.sarah.name}, ${team.tom.name}
**${nvidia}:** ${external.ana.name}, ${external.olive.name}, ${external.raj.name}, ${external.keiko.name}

## Usage

Forty teams are live and usage grew 2.4 times over the quarter. ${external.raj.name} reports that invoice reconciliation takes one engineer one day a month, down from four.

## Requests discussed

- SSO and SCIM: ${external.keiko.name} confirmed it gates the remaining teams. Target: ${dueText(REQUESTS.nvidiaSso.dueInDays)}.
- Audit log API: required for SOX evidence at the next audit.
- Cost-centre drawdown: ${external.olive.name} wants one commitment split across cost centres, with alerts per centre.

## Commercial

The commitment renews next quarter. ${external.olive.name} signalled intent to renew at a higher commitment if the security items land.

## Decisions

1. Brindle sends a written delivery plan for SSO, SCIM and audit log within a week.
2. A joint design session on cost centres happens before the renewal.

## Action items

- ${team.sarah.name}: cost-centre drawdown proposal.
- ${team.tom.name}: audit log plan with dates.
- ${staffName("charlie")}: renewal term sheet.
`,
    },
    {
      name: "Shopify bulk export kickoff",
      markdown: `# Shopify bulk export kickoff

**Brindle:** ${staffName("charlie")}, ${team.daniel.name}, ${team.tom.name}
**Shopify:** ${external.ingrid.name}, ${external.ethan.name}, ${external.nina.name}

## Context

Shopify moves about 400 million rows a month between Brindle and their warehouse. ${external.ingrid.name} needs a nightly delivery landing before 6am.

## Decisions

1. Parquet partitioned by date and dataset is the default format.
2. Late events appear in the next run with a revision field.
3. Shopify provides a role-based bucket policy rather than keys.
4. ${external.ethan.name} reviews idempotency behaviour before production.

## Open items

- Retention for failed partial files.
- Checksums in the manifest.

## Action items

- ${team.daniel.name}: S3 destination and manifest (${dueText(REQUESTS.shopifyExport.dueInDays)}). Pull request ${prLink("bulkExport")}.
- ${external.ingrid.name}: bucket policy and a test warehouse table.
- ${team.priya.name}: export settings screen.
`,
    },
    {
      name: "Pricing review",
      markdown: `# Pricing review

**Attendees:** ${staffName("charlie")}, ${team.sarah.name}, ${team.maya.name}, ${team.tom.name}

## Agenda

Enterprise discount bands, export credits, and the shape of hybrid seat plans for ${COMPANIES.notion.name}.

## Decisions

1. Cap enterprise discounts at 30% until two renewals confirm the pattern.
2. Remove export credits from enterprise commitments; bulk export is included.
3. Hybrid plans pool allowance at the workspace level. Rollover stays open.
4. Real-time alerts are included on every plan.

## Action items

- ${staffName("charlie")}: update the pricing doc and share with ${external.leo.name}.
- ${team.sarah.name}: audit existing contracts against the new bands.
- ${team.tom.name}: estimate pooled allowance in the rating engine.
`,
    },
  ],
};
