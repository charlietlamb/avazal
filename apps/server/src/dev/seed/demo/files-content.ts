export interface DemoFile {
  readonly markdown: string;
  readonly name: string;
  readonly revised?: string;
}

export interface DemoFolder {
  readonly files: readonly DemoFile[];
  readonly name: string;
}

export const FOLDERS: readonly DemoFolder[] = [
  {
    name: "Northwind pilot",
    files: [
      {
        name: "Success criteria",
        markdown: `# Northwind pilot: success criteria

Agreed with Ana Ruiz and Olive Grant. The pilot succeeds if Northwind's finance team can close October on credit-based invoices without a spreadsheet side-channel.

## Must have

- [x] Credit rate card signed off by Northwind finance
- [x] Invoice layout v3 reviewed on staging
- [ ] Pilot dashboard shows credit balance with a dollar total
- [ ] First credit-based invoice generated in the November run

## Measures

| Measure | Target | Today |
| --- | --- | --- |
| Invoice disputes | 0 | 0 |
| Credit balance mismatch | < 0.5% | 0.2% |
| Finance hours per close | < 4h | 6h |
| Weekly active dashboard users | 5 | 3 |

## Out of scope

Seat-based plans stay as they are until the pilot report is signed.
`,
      },
      {
        name: "Credit rate card",
        markdown: `# Credit rate card

One credit is $0.01. Northwind buys credits in monthly packs and draws them down per API event.

| Event | Credits | Notes |
| --- | --- | --- |
| Model call (standard) | 4 | Per 1k tokens |
| Model call (long context) | 9 | Per 1k tokens |
| Embedding | 1 | Per 1k tokens |
| Storage | 2 | Per GB-day |

## Packs

1. **Starter**: 500,000 credits, $5,000
2. **Growth**: 2,000,000 credits, $18,000 (10% off)
3. **Scale**: 10,000,000 credits, $80,000 (20% off)

Unused credits roll over for one billing period. Overage is billed at the Starter rate.
`,
      },
      {
        name: "Kickoff notes",
        markdown: `# Kickoff notes

**Attendees:** Charlie, Maya, Sarah, Ana Ruiz, Olive Grant

## What we heard

- Olive wants every invoice line traceable to a usage event.
- Ana cares most about the dashboard being something finance, not engineering, opens.
- Seat-based invoices made forecasting impossible for them; they want one number per week.

## Decisions

1. Pilot runs six weeks, starting the first week of October.
2. Weekly check-in on Thursday, owned by Sarah.
3. Maya owns the dashboard, Daniel owns the rate card and proration.

## Follow-ups

- [x] Send Olive the draft rate card
- [x] Book the weekly check-in
- [ ] Share the invoice layout v3 preview
`,
      },
    ],
  },
  {
    name: "Board",
    files: [
      {
        name: "Q4 board memo",
        markdown: `# Q4 board memo

Prepared for the Cedar Ventures board meeting next week.

## Headlines

- Northwind pilot is on track; first credit-based invoice lands in the November run.
- Harbor renewed for two years at a 30% larger commitment.
- Acme is negotiating overage pricing; we expect a decision before the meeting.

## Metrics

| Metric | Q3 | Q4 (to date) | Change |
| --- | --- | --- | --- |
| ARR | $1.42M | $1.88M | +32% |
| Net revenue retention | 118% | 126% | +8 pts |
| Gross margin | 74% | 77% | +3 pts |
| Monthly burn | $210k | $226k | +8% |
| Runway | 21 months | 19 months | -2 months |

## Risks

1. Northwind slips past November, which delays the usage-billing case study.
2. Hiring a staff engineer takes longer than the plan assumes.
3. Acme churns if overage pricing stays punitive.

## Asks of the board

- Intros to two more AI infrastructure companies
- Feedback on the usage-based pricing FAQ before it goes public
`,
        revised: `# Q4 board memo

Prepared for the Cedar Ventures board meeting next week.

## Headlines

- Northwind pilot is on track; first credit-based invoice lands in the November run.
- Harbor renewed for two years at a 30% larger commitment.
- Acme is negotiating overage pricing; we expect a decision before the meeting.
- Proration fix (#482) shipped, closing the last open billing bug from the pilot.

## Metrics

| Metric | Q3 | Q4 (to date) | Change |
| --- | --- | --- | --- |
| ARR | $1.42M | $1.88M | +32% |
| Net revenue retention | 118% | 126% | +8 pts |
| Gross margin | 74% | 77% | +3 pts |
| Monthly burn | $210k | $226k | +8% |
| Runway | 21 months | 19 months | -2 months |

## Risks

1. Northwind slips past November, which delays the usage-billing case study.
2. Hiring a staff engineer takes longer than the plan assumes.
3. Acme churns if overage pricing stays punitive.

## Asks of the board

- Intros to two more AI infrastructure companies
- Feedback on the usage-based pricing FAQ before it goes public
- A reference call with James Wu's other billing portfolio company
`,
      },
      {
        name: "Fundraising notes",
        markdown: `# Fundraising notes

## Where we are

Cedar Ventures led the seed. James Wu has offered to host a Series A pre-read with two partners before the board meeting.

## Pipeline

| Firm | Contact | Stage | Next step |
| --- | --- | --- | --- |
| Cedar Ventures | James Wu | Lead, existing | Board prep call |
| Northwind | Ana Ruiz | Strategic interest | Pilot report |
| Paylark | Lena Fischer | Partnership | Co-marketing call |

## Story for Series A

- Usage-based billing is the default for AI products; seats don't fit.
- Northwind and Harbor are proof that finance teams trust credit invoices.
- Net revenue retention above 120% for three quarters.
`,
      },
    ],
  },
  {
    name: "Product",
    files: [
      {
        name: "Usage-based pricing FAQ",
        markdown: `# Usage-based pricing FAQ

## What is a credit?

A credit is a prepaid unit of usage worth one cent. Every metered event draws credits down.

## Can unused credits roll over?

Yes, for one billing period. After that they expire, and the invoice shows the expired balance.

## What happens when credits run out?

Usage continues and is billed as overage at the Starter rate. Admins get an alert at 80% and 100%.

## How does proration work?

If a customer upgrades mid-cycle, the new pack starts immediately and the unused part of the old pack is credited back as a line on the invoice.

## Who sees the dashboard?

Anyone your admin invites. Finance users get a read-only view with a dollar total.
`,
      },
      {
        name: "Invoice layout v3 spec",
        markdown: `# Invoice layout v3

Tracking PR #491 in brindle/billing-api.

## Goals

- Every line links back to the usage event that produced it.
- Credits and dollars are shown side by side.
- Proration lines are grouped under the plan change that caused them.

## Layout

1. Header: customer, period, invoice number
2. Credit summary: opening balance, purchased, used, closing balance
3. Usage lines grouped by event type
4. Adjustments: proration, expired credits, overage
5. Total in dollars

## Open questions

- [ ] Do we show per-user usage for Northwind?
- [x] Should expired credits be a separate section? Yes.
- [ ] PDF footer wording for credit rollover
`,
      },
    ],
  },
  {
    name: "Hiring",
    files: [
      {
        name: "Staff engineer scorecard",
        markdown: `# Staff engineer scorecard

Role: Staff engineer, billing platform. Hiring manager: Tom Becker.

## Criteria

| Area | What good looks like | Weight |
| --- | --- | --- |
| Systems design | Designs ledgers that stay correct under retries | 30% |
| Product sense | Pushes back on scope with customer evidence | 20% |
| Execution | Ships in small, reviewable steps | 25% |
| Collaboration | Unblocks others without taking over | 15% |
| Communication | Writes decisions down | 10% |

## Process

1. Intro call with Tom
2. Design exercise: usage ledger
3. Pairing session with Daniel
4. Founder conversation with Charlie

## Candidates

- Rosa Lindqvist: design exercise scheduled
`,
      },
    ],
  },
];
