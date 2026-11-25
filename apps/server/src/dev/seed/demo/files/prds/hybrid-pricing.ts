import { external } from "@avazal/fixtures/story";
import { prdFile } from "../prd";

export const hybridPricingPrd = prdFile({
  slug: "hybrid-pricing",
  request: "notionHybrid",
  alsoRequestedBy: ["sofia"],
  problem: `${external.leo.name} is launching an AI add-on at Notion. It is sold per seat, with included usage and overage credits. Brindle today bills either seats or credits, so Notion would need two invoices and a spreadsheet to show a customer one bill. ${external.sofia.name} wants a single invoice with a seat line, an included-credit allowance and metered overage. The same shape is requested by three other prospects.`,
  goals: [
    "Bill a recurring seat fee and metered usage on one invoice.",
    "Include a monthly credit allowance per seat, pooled across the workspace.",
    "Charge overage at a contracted rate once the pool is exhausted.",
    "Prorate seats added or removed mid-period.",
  ],
  nonGoals: [
    "Tiered volume pricing within overage.",
    "Per-seat usage caps.",
    "Annual prepayment with drawdown. That follows once committed spend ships.",
  ],
  stories: [
    `As ${external.leo.name}, I define a plan of $10 per seat with 1,000 included credits per seat and see it priced correctly in a preview.`,
    "As a finance manager, I read one invoice with seats, allowance used and overage.",
    "As a workspace admin, I add ten seats mid-month and see a prorated charge.",
    "As Charlie, I model a customer's next bill before sending a contract.",
  ],
  functional: [
    "Plans combine a seat price, an included allowance per seat and an overage rate.",
    "The allowance pools at the workspace level and resets each period, with optional rollover.",
    "Seat changes prorate by day and adjust the allowance for the remaining days.",
    "Invoices group lines as seats, included usage and overage.",
    "A pricing simulator shows the invoice for a given seat count and usage volume.",
    "Plans can be changed at renewal without recalculating past invoices.",
  ],
  nonFunctional: [
    "Invoice totals are deterministic and reproducible from stored events.",
    "Simulator results match billing exactly, tested by property tests against the rating engine.",
    "Rating a month of usage for 100,000 seats completes in under ten minutes.",
    "Money uses integer minor units throughout.",
  ],
  metrics: [
    ["Notion launch invoices correct without manual edits", "100%"],
    ["Simulator parity with billed invoices", "Exact match"],
    ["Prospects needing a custom workaround", "Zero"],
    ["Hybrid plans live within a quarter", "Five"],
  ],
  rollout: [
    "Week 1: rating engine supports pooled allowance behind a flag.",
    "Week 2: invoice layout and simulator for the Brindle workspace.",
    "Week 3: Notion sandbox and test invoices reviewed with Sofia.",
    "Week 4: general availability, pricing doc and sales deck updated.",
  ],
  openQuestions: [
    "Should unused allowance roll over, and for how long?",
    "Do we expose the simulator to prospects before they sign?",
    "How does a seat downgrade interact with a rollover balance?",
  ],
});
