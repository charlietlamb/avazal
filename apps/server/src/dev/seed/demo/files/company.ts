import { COMPANIES, COMPANY, external } from "@avazal/fixtures/story";
import { METRICS, staffName } from "./shared";
import type { DemoFolder } from "./types";

const pricingDraft = `# ${COMPANY.name} pricing

One credit is ${METRICS.creditPrice}. Customers buy credits in packs and draw them down per metered event. Enterprise customers commit annually and receive a discount against the rate card.

## Credit packs

| Pack | Credits | Price | Effective rate |
| --- | --- | --- | --- |
| Starter | 500,000 | $5,000 | $0.0100 |
| Growth | 2,000,000 | $18,000 | $0.0090 |
| Scale | 10,000,000 | $80,000 | $0.0080 |

Unused credits roll over for one billing period. Packs can be stacked and expire twelve months after purchase.

## Rate card

| Event | Credits | Unit |
| --- | --- | --- |
| Model call, standard | 4 | per 1k tokens |
| Model call, long context | 9 | per 1k tokens |
| Embedding | 1 | per 1k tokens |
| Storage | 2 | per GB-day |
| Export | 1 | per 100k rows |

## Overage

Usage beyond the purchased balance bills at the Starter rate in arrears. Customers can cap overage per workspace. A customer that crosses 80% of their balance receives an alert, and real-time alerts are included on every plan.

## Enterprise commitments

- Annual commitments start at $250k and are billed quarterly in advance.
- Discounts: 20% from $250k, 28% from $500k, 35% above $750k.
- Drawdown can be split by cost centre, each with its own alerts and invoice group.
- SSO, SCIM, audit log API and EU residency are included at no extra cost for commitments of $250k or more.
- Payment terms net 45 with a signed order form; net 60 requires finance approval.

## Seats and hybrid plans

Hybrid plans combine a seat fee with a pooled monthly allowance per seat. ${external.leo.name} at ${COMPANIES.notion.name} is the design partner. Overage on hybrid plans bills at the contracted rate.

## Approval rules

${staffName("sarah")} approves discounts up to 20%. Anything above goes to ${staffName("charlie")}. Custom rate cards need a pricing review.
`;

const pricingRevised = `${pricingDraft}
## Changes from the pricing review

- Export credits are removed from the rate card for enterprise commitments. Bulk export is included.
- Enterprise discount bands are capped at 30% until we see the next two renewals.
- Packs now expire after twelve months instead of rolling over indefinitely.
`;

export const companyFolder: DemoFolder = {
  name: "Company",
  files: [
    {
      name: "Pricing",
      markdown: pricingDraft,
      revised: pricingRevised,
    },
    {
      name: "Board memo",
      markdown: `# Board memo: ${COMPANY.name} update

To the board, including ${external.julia.name} of ${COMPANIES.a16z.name} and ${external.james.name} of ${COMPANIES.sequoia.name}. Prepared by ${staffName("charlie")}.

## Summary

We are at ${METRICS.arr} ARR, ${METRICS.arrGrowth}, with net revenue retention of ${METRICS.nrr}. Gross margin is ${METRICS.grossMargin}. Net burn is ${METRICS.burn} against ${METRICS.cash} in the bank, which gives ${METRICS.runway} of runway. We have ${METRICS.customers} paying customers, ${METRICS.enterprise} of them on enterprise commitments.

## Metrics

| Metric | Value |
| --- | --- |
| ARR | ${METRICS.arr} |
| Net revenue retention | ${METRICS.nrr} |
| Gross margin | ${METRICS.grossMargin} |
| Net burn | ${METRICS.burn} |
| Cash | ${METRICS.cash} |
| Runway | ${METRICS.runway} |
| Paying customers | ${METRICS.customers} |

## What went well

- NVIDIA expanded to forty teams and is preparing a renewal.
- Shopify processes about 400 million events a month through Brindle without incident.
- Hybrid pricing has a design partner in Notion, and four more prospects asked for it.

## What did not

- Enterprise security work slowed new logos. SSO, SCIM, audit log and EU residency are the four items that keep appearing in questionnaires.
- One incident in the usage pipeline caused delayed invoices for six customers. The postmortem is in Engineering.

## Plan for the next quarter

1. Ship SSO and SCIM, the audit log API and EU residency.
2. Land the Apple contract and the NVIDIA renewal.
3. Hire a second backend engineer and a solutions engineer.
4. Open a conversation about a Series A extension with both funds.

## Asks of the board

- Introductions to platform teams at two hyperscalers for Marketplace co-sell.
- Feedback on enterprise pricing discounts.
- Candidates for a head of security role.
`,
      revised: `# Board memo: ${COMPANY.name} update

To the board, including ${external.julia.name} of ${COMPANIES.a16z.name} and ${external.james.name} of ${COMPANIES.sequoia.name}. Prepared by ${staffName("charlie")}.

## Summary

We are at ${METRICS.arr} ARR, ${METRICS.arrGrowth}, with net revenue retention of ${METRICS.nrr}. Gross margin is ${METRICS.grossMargin}. Net burn is ${METRICS.burn} against ${METRICS.cash} in the bank, which gives ${METRICS.runway} of runway. We have ${METRICS.customers} paying customers, ${METRICS.enterprise} of them on enterprise commitments.

## Highlights

- NVIDIA is in forty teams and the SCIM pull request is in review.
- Shopify bulk export is in progress and due within two weeks.
- Apple's supplier questionnaire is nearly done; procurement is waiting on it.

## Risks

Security work dominates the roadmap. A slip in SSO and SCIM would delay the NVIDIA expansion into next fiscal year. Daniel carries two critical projects and we are recruiting to reduce that dependency.

## Asks of the board

- Introductions to platform teams at two hyperscalers.
- Feedback on enterprise pricing discounts.
- Candidates for a head of security role.
`,
    },
    {
      name: "Q4 objectives",
      markdown: `# Q4 objectives

## Company

Reach $6M ARR and hold net revenue retention above ${METRICS.nrr}. Starting point: ${METRICS.arr} ARR across ${METRICS.customers} customers.

## Objective 1: Clear the enterprise security bar

Owner: ${staffName("tom")}

- SSO and SCIM generally available (owner ${staffName("daniel")})
- Audit log API live for NVIDIA (owner ${staffName("tom")})
- EU data residency attested by counsel (owner ${staffName("tom")})
- Supplier security questionnaires answered within five working days (owner ${staffName("charlie")})

## Objective 2: Grow with our largest accounts

Owner: ${staffName("sarah")}

- Renew NVIDIA at a larger commitment
- Ship Shopify bulk export and hold nightly delivery for 30 nights
- Close Apple with an annual commitment above $400k
- Ship Figma's invoice layout and credit balance

## Objective 3: Make pricing a product

Owner: ${staffName("charlie")}

- Hybrid seat plus usage pricing live with Notion
- Real-time spend alerts live with OpenAI
- Pricing simulator available to sales

## Objective 4: Build the team

Owner: ${staffName("maya")}

- Hire a second backend engineer and a solutions engineer
- Run a design review each fortnight with customers
`,
    },
  ],
};
