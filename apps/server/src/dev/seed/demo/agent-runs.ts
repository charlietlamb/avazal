import { PULLS, pullUrl } from "@avazal/fixtures/story";
import type { StepKind } from "@avazal/harnesses/schema/harness-event";
import {
  RunQuestionId,
  RunStepId,
} from "@avazal/harnesses/schema/harness-event";
import type { RunState } from "@avazal/harnesses/schema/run-state";
import type { RunEvent } from "@avazal/schema/agents/runs/events";

export interface RunScript {
  readonly durationMinutes: number;
  readonly events: readonly RunEvent[];
  readonly slug: string;
  readonly startedMinutesAgo: number;
  readonly threaded: boolean;
  readonly title: string;
}

const AFTER_SPACE = /(?<= )/;

const message = (text: string): RunEvent => ({
  _tag: "UserMessage",
  messageId: "m1",
  text,
  by: "Charlie Lamb",
  via: "avazal",
});

const working: RunEvent = { _tag: "StateChanged", state: "working" };

const step = (
  id: string,
  kind: StepKind,
  title: string,
  output: string,
  options: { readonly failed?: boolean; readonly summary?: string } = {}
): readonly RunEvent[] => [
  { _tag: "StepStarted", stepId: RunStepId.make(id), kind, title },
  { _tag: "StepOutput", stepId: RunStepId.make(id), chunk: output },
  {
    _tag: "StepFinished",
    stepId: RunStepId.make(id),
    outcome: options.failed ? "failed" : "ok",
    ...(options.summary === undefined ? {} : { summary: options.summary }),
  },
];

const text = (id: string, body: string): readonly RunEvent[] => [
  ...body
    .split(AFTER_SPACE)
    .map((delta): RunEvent => ({ _tag: "TextDelta", partId: id, delta })),
  { _tag: "TextDone", partId: id, text: body },
];

const usage = (costUsd: number): RunEvent => ({
  _tag: "Usage",
  model: "claude-sonnet-4-5",
  costUsd,
});

const pull = (
  number: number,
  title: string,
  state: "open" | "merged"
): RunEvent => ({
  _tag: "PullRequest",
  url: pullUrl(number),
  title,
  number,
  state,
});

const state = (next: RunState, detail?: string): RunEvent => ({
  _tag: "StateChanged",
  state: next,
  ...(detail === undefined ? {} : { detail }),
});

const creditDashboard: RunScript = {
  slug: "credit-balance",
  title: "Add credit balance to the pilot dashboard",
  startedMinutesAgo: 6,
  durationMinutes: 5.5,
  threaded: true,
  events: [
    message(
      "Figma is moving its AI add-on to credit-based billing. Add a credit balance card to the pilot dashboard: remaining credits, burn rate and projected runout date. Follow the existing usage card."
    ),
    working,
    ...step(
      "s1",
      "search",
      "Search usage-card",
      "apps/dashboard/src/pilot/usage-card.tsx\napps/dashboard/src/pilot/usage-card.test.tsx\napps/dashboard/src/pilot/index.ts"
    ),
    ...step(
      "s2",
      "read",
      "apps/dashboard/src/pilot/usage-card.tsx",
      "export function UsageCard({ customerId }: { customerId: string }) {\n  const usage = useUsage(customerId);\n  ..."
    ),
    ...step(
      "s3",
      "read",
      "src/credits/balance.ts",
      "export const creditBalance = (ledger: LedgerEntry[]) =>\n  ledger.reduce((total, entry) => total + entry.amount, 0);"
    ),
    ...text(
      "t1",
      "The ledger already exposes a balance, so I only need a burn-rate helper and the card. Starting with the helper."
    ),
    ...step(
      "s4",
      "edit",
      "src/credits/runout.ts",
      "+ export const projectedRunout = (balance: number, dailyBurn: number, now: Date) =>\n+   dailyBurn <= 0 ? null : addDays(now, Math.floor(balance / dailyBurn));"
    ),
    ...step(
      "s5",
      "edit",
      "apps/dashboard/src/pilot/credit-balance-card.tsx",
      "+ export function CreditBalanceCard({ customerId }: { customerId: string }) {\n+   const { balance, dailyBurn } = useCredits(customerId);"
    ),
    {
      _tag: "StepStarted",
      stepId: RunStepId.make("s6"),
      kind: "run",
      title: "bun test src/credits",
    },
    {
      _tag: "StepOutput",
      stepId: RunStepId.make("s6"),
      chunk:
        "bun test v1.3.1\n\nsrc/credits/runout.test.ts:\n✓ projects runout from daily burn [0.8ms]\n✓ returns null when nothing is burning [0.2ms]\n",
    },
  ],
};

const shopifyExport: RunScript = {
  slug: "shopify-export",
  title: "Migrate the Shopify export to streaming CSV",
  startedMinutesAgo: 41,
  durationMinutes: 9,
  threaded: false,
  events: [
    message(
      "Shopify's monthly export times out above 50k invoices. Switch it to streaming CSV and keep the column order."
    ),
    working,
    ...step(
      "s1",
      "read",
      "src/exports/shopify-export.ts",
      "export async function shopifyExport(orgId: string) {\n  const rows = await db.invoices.findMany({ orgId });\n  return toXlsx(rows);\n}"
    ),
    ...step(
      "s2",
      "search",
      "Search toXlsx",
      "src/exports/shopify-export.ts:3\nsrc/exports/xlsx.ts:12\nsrc/exports/xlsx.test.ts:8"
    ),
    ...step(
      "s3",
      "edit",
      "src/exports/shopify-export.ts",
      "- const rows = await db.invoices.findMany({ orgId });\n- return toXlsx(rows);\n+ return Readable.from(streamInvoices(orgId)).pipe(csvStringify(SHOPIFY_COLUMNS));"
    ),
    ...step(
      "s4",
      "run",
      "bun test src/exports",
      "src/exports/shopify-export.test.ts:\n✓ streams 120k invoices without buffering [212ms]\n✓ keeps the column order [1.1ms]\n\n 2 pass\n 0 fail",
      { summary: "2 passed" }
    ),
    ...text(
      "t1",
      "The CSV stream works and memory stays flat at 120k invoices. One decision before I finish."
    ),
    {
      _tag: "Asked",
      questionId: RunQuestionId.make("q1"),
      text: "The legacy XLSX endpoint has no callers in 90 days. Remove it in this PR?",
      options: [
        { label: "Yes", recommended: true },
        { label: "No", recommended: false },
      ],
    },
    state("needs_input"),
    usage(0.38),
  ],
};

const prorationFix: RunScript = {
  slug: "proration-fix",
  title: "Fix proration on mid-cycle upgrades",
  startedMinutesAgo: 190,
  durationMinutes: 14,
  threaded: true,
  events: [
    message(
      "Customers upgrading mid-cycle are charged for the full new plan. Prorate the difference by remaining days and add a regression test."
    ),
    working,
    ...step(
      "s1",
      "read",
      "src/invoices/proration.ts",
      "export const prorate = (plan: Plan, cycle: Cycle) => plan.price * (cycle.daysLeft / cycle.days);"
    ),
    ...step(
      "s2",
      "search",
      "Search prorate(",
      "src/invoices/proration.ts:1\nsrc/invoices/upgrade.ts:34\nsrc/invoices/proration.test.ts:6"
    ),
    ...step(
      "s3",
      "edit",
      "src/invoices/upgrade.ts",
      "- const charge = prorate(next, cycle);\n+ const charge = prorate(next, cycle) - prorate(current, cycle);"
    ),
    ...step(
      "s4",
      "edit",
      "src/invoices/proration.test.ts",
      "+ test('charges only the price difference on a mid-cycle upgrade', () => {\n+   expect(upgradeCharge(starter, growth, cycle(15, 30))).toBe(24_50);\n+ });"
    ),
    ...step(
      "s5",
      "run",
      "bun test src/invoices",
      "src/invoices/proration.test.ts:\n✓ charges only the price difference on a mid-cycle upgrade [0.9ms]\n✓ rounds half cents up [0.3ms]\n\n 14 pass\n 0 fail",
      { summary: "14 passed" }
    ),
    ...text(
      "t1",
      "Upgrades now bill the price difference for the days left in the cycle. Added a regression test and all 14 invoice tests pass."
    ),
    pull(PULLS.proration.number, PULLS.proration.title, "merged"),
    state("review"),
    usage(0.52),
  ],
};

const invoiceV3: RunScript = {
  slug: "invoice-v3",
  title: "Ship invoice layout v3",
  startedMinutesAgo: 95,
  durationMinutes: 18,
  threaded: false,
  events: [
    message(
      "Implement Priya's invoice layout v3: new header with the customer logo, line items grouped by product, and a credits applied row."
    ),
    working,
    ...step(
      "s1",
      "read",
      "src/invoices/templates/v2.tsx",
      "export const InvoiceV2 = ({ invoice }: Props) => (\n  <Page>\n    <Header invoice={invoice} />"
    ),
    ...step(
      "s2",
      "edit",
      "src/invoices/templates/v3.tsx",
      "+ export const InvoiceV3 = ({ invoice }: Props) => (\n+   <Page>\n+     <LogoHeader invoice={invoice} />\n+     <GroupedLineItems items={invoice.lines} />\n+     <CreditsApplied total={invoice.creditsApplied} />"
    ),
    ...step(
      "s3",
      "edit",
      "src/invoices/templates/index.ts",
      "- export { InvoiceV2 as Invoice } from './v2';\n+ export { InvoiceV3 as Invoice } from './v3';"
    ),
    ...step(
      "s4",
      "run",
      "bun test src/invoices/templates",
      "src/invoices/templates/v3.test.tsx:\n✓ groups line items by product [4ms]\n✓ hides the credits row when none applied [1ms]\n\n 6 pass\n 0 fail",
      { summary: "6 passed" }
    ),
    ...text(
      "t1",
      "Invoice v3 renders with the logo header, grouped line items and a credits applied row. Snapshots updated."
    ),
    pull(PULLS.invoiceV3.number, PULLS.invoiceV3.title, "open"),
    state("review"),
    usage(0.74),
  ],
};

const sdkUpgrade: RunScript = {
  slug: "stripe-v18",
  title: "Upgrade stripe-node to v18",
  startedMinutesAgo: 320,
  durationMinutes: 11,
  threaded: false,
  events: [
    message(
      "Upgrade stripe-node to v18 and fix whatever breaks. Lena at Stripe says v16 webhooks get retired next quarter."
    ),
    working,
    ...step(
      "s1",
      "run",
      "bun add stripe@18",
      "installed stripe@18.2.0\n\n1 package installed [1.42s]"
    ),
    ...step(
      "s2",
      "run",
      "bunx tsc --noEmit",
      "src/webhooks/stripe.ts(41,22): error TS2339: Property 'subscription' does not exist on type 'Invoice'.\nsrc/webhooks/stripe.ts(58,9): error TS2554: Expected 2 arguments, but got 3.\nFound 2 errors.",
      { failed: true, summary: "2 type errors" }
    ),
    ...step(
      "s3",
      "edit",
      "src/webhooks/stripe.ts",
      "- const sub = invoice.subscription;\n+ const sub = invoice.parent?.subscription_details?.subscription;"
    ),
    ...step(
      "s4",
      "run",
      "bun test src/webhooks",
      "src/webhooks/stripe.test.ts:\n✓ verifies the signature [2ms]\n✗ maps invoice.paid to a ledger credit [6ms]\n  error: expected 4900, received undefined\n\n 8 pass\n 3 fail",
      { failed: true, summary: "3 failed" }
    ),
    ...text(
      "t1",
      "Three webhook tests still fail: the invoice.paid payload moved the line amounts under a new key and the fixtures need regenerating from Stripe. I stopped before guessing at the amounts."
    ),
    state("failed", "bun test src/webhooks: 3 tests failed"),
    usage(0.61),
  ],
};

const flakyTest: RunScript = {
  slug: "flaky-ledger",
  title: "Stabilise the flaky ledger reconciliation test",
  startedMinutesAgo: 1500,
  durationMinutes: 7,
  threaded: false,
  events: [
    message(
      "ledger-reconcile.test.ts fails about one run in ten on CI. Find the cause and fix it."
    ),
    working,
    ...step(
      "s1",
      "read",
      "src/ledger/ledger-reconcile.test.ts",
      "test('reconciles entries posted in the same millisecond', async () => {\n  await Promise.all([post(a), post(b)]);"
    ),
    ...step(
      "s2",
      "edit",
      "src/ledger/post.ts",
      "- orderBy: { postedAt: 'asc' }\n+ orderBy: [{ postedAt: 'asc' }, { id: 'asc' }]"
    ),
    ...step(
      "s3",
      "run",
      "bun test src/ledger --rerun-each 50",
      "src/ledger/ledger-reconcile.test.ts:\n✓ reconciles entries posted in the same millisecond (x50)\n\n 50 pass\n 0 fail",
      { summary: "50 passed" }
    ),
    ...text(
      "t1",
      "Entries posted in the same millisecond had no tie-break, so ordering was random. Sorting by id after postedAt makes it deterministic; 50 reruns pass."
    ),
    state("done"),
    usage(0.21),
  ],
};

export const RUN_SCRIPTS: readonly RunScript[] = [
  creditDashboard,
  shopifyExport,
  prorationFix,
  invoiceV3,
  sdkUpgrade,
  flakyTest,
];
