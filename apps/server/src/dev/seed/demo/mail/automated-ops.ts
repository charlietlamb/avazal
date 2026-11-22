import { SENDERS } from "@avazal/fixtures/story";
import type { Duration } from "effect";
import type { SeedThread } from "../../seed-case";
import { person } from "../../seed-case";
import { NEWSLETTER, notification } from "./notify";

type Ago = Duration.DurationInput;

type Payout = readonly [
  amount: string,
  charges: number,
  ago: Ago,
  unread?: boolean,
];

const PAYOUTS: readonly Payout[] = [
  ["$42,180.00", 118, "4 hours", true],
  ["$38,905.20", 104, "3 days"],
  ["$44,372.80", 121, "10 days"],
  ["$36,410.00", 97, "17 days"],
  ["$40,118.45", 112, "24 days"],
];

const PAYOUT_THREADS = PAYOUTS.map(([amount, charges, ago, unread]) =>
  notification(SENDERS.stripe, "Your payout is on the way", [
    {
      ago,
      unread,
      text: `A payout of ${amount} is on the way to your bank account ending in 4410. It covers ${charges} charges.`,
    },
  ])
);

type Stripe = readonly [subject: string, text: string, ago: Ago];

const STRIPE_NOTICES: readonly Stripe[] = [
  [
    "Payment failed for invoice INV-2043",
    "A $3,200.00 payment from a customer failed because the card was declined. Stripe will retry in 3 days.",
    "2 days",
  ],
  [
    "A new dispute needs a response",
    "A $890.00 charge was disputed as unrecognised. Submit evidence by December 4.",
    "6 days",
  ],
  [
    "Your Stripe monthly statement is ready",
    "Your October statement is ready. Gross volume was $318,440.20 across 892 charges.",
    "12 days",
  ],
];

const STRIPE_THREADS = STRIPE_NOTICES.map(([subject, text, ago]) =>
  notification(SENDERS.stripe, subject, [{ ago, text }])
);

const DIGESTS: readonly [
  done: number,
  review: number,
  started: number,
  ago: Ago,
][] = [
  [14, 4, 6, "1 day"],
  [12, 3, 5, "8 days"],
  [17, 2, 7, "15 days"],
  [11, 5, 4, "22 days"],
];

const DIGEST_THREADS = DIGESTS.map(([done, review, started, ago]) =>
  notification(
    person("Linear", "digest@linear.app"),
    "Your weekly Linear digest",
    [
      {
        ago,
        text: `Billing team: ${done} issues completed, ${review} in review and ${started} started this week.`,
      },
    ]
  )
);

type Issue = readonly [id: string, title: string, ago: Ago, unread?: boolean];

const ISSUES: readonly Issue[] = [
  ["BIL-312", "Deprovisioning should revoke API keys", "4 days"],
  ["BIL-318", "Audit log: retention setting per account", "3 hours"],
  ["BIL-321", "Bulk export: row counts in manifest", "20 hours"],
  ["BIL-325", "Residency attestation PDF template", "2 days"],
  ["BIL-327", "Webhook payload schema for spend alerts", "5 hours"],
];

const ISSUE_THREADS = ISSUES.map(([id, title, ago, unread]) =>
  notification(SENDERS.linear, `${id} ${title}`, [
    {
      ago,
      unread,
      text: `You were assigned ${id}: ${title}.\n\nPriority: High. Cycle: current.`,
    },
  ])
);

type Receipt = readonly [
  vendor: string,
  amount: string,
  card: string,
  ago: Ago,
];

const RECEIPTS: readonly Receipt[] = [
  ["Amazon Web Services", "$11,284.10", "2291", "1 day"],
  ["Figma", "$612.00", "2291", "3 days"],
  ["Notion", "$384.00", "2291", "5 days"],
  ["Datadog", "$4,730.55", "2291", "6 days"],
  ["Linear", "$216.00", "2291", "9 days"],
  ["Vercel", "$1,940.00", "2291", "11 days"],
  ["Delta Air Lines", "$1,286.40", "7718", "14 days"],
  ["Lisbon Boutique Hotels", "$5,420.00", "7718", "16 days"],
  ["Gusto", "$318.00", "2291", "19 days"],
  ["1Password", "$192.00", "2291", "25 days"],
];

const RECEIPT_THREADS = RECEIPTS.map(([vendor, amount, card, ago]) =>
  notification(SENDERS.ramp, `Receipt: ${vendor}`, [
    {
      ago,
      text: `Your card ending in ${card} was charged ${amount} by ${vendor}.`,
    },
  ])
);

const LETTERS: readonly [
  name: string,
  address: string,
  subject: string,
  text: string,
  ago: Ago,
][] = [
  [
    "The Pricing Letter",
    "editor@pricingletter.test",
    "How the best AI companies price usage",
    "This week: credits, commitments and overage, with lessons from 30 AI startups.",
    "3 days",
  ],
  [
    "The Pricing Letter",
    "editor@pricingletter.test",
    "Seats are dead, long live seats",
    "Why hybrid seat and usage plans are winning in AI products, with three worked examples.",
    "10 days",
  ],
  [
    "Billing Ops Weekly",
    "hello@billingops.test",
    "Revenue recognition for usage-based revenue",
    "A practical guide to recognising revenue when billing depends on metered usage.",
    "5 days",
  ],
  [
    "Billing Ops Weekly",
    "hello@billingops.test",
    "Close faster: month-end checklists",
    "How finance teams cut month-end close from nine days to four.",
    "19 days",
  ],
  [
    "Infra Digest",
    "news@infradigest.test",
    "Event ingestion at 100k per second",
    "Notes on building event ingestion with back-pressure and replay.",
    "7 days",
  ],
  [
    "Founder Notes",
    "notes@foundernotes.test",
    "Enterprise sales: the security review",
    "What to prepare before a Fortune 500 security questionnaire arrives.",
    "13 days",
  ],
];

const LETTER_THREADS = LETTERS.map(([name, address, subject, text, ago]) =>
  notification(person(name, address), subject, [{ ago, text }], NEWSLETTER)
);

export const OPS_NOTIFICATIONS: readonly SeedThread[] = [
  ...PAYOUT_THREADS,
  ...STRIPE_THREADS,
  ...DIGEST_THREADS,
  ...ISSUE_THREADS,
  ...RECEIPT_THREADS,
  ...LETTER_THREADS,
];
