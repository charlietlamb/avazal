import type { Entry } from "../script";

export const billing: readonly Entry[] = [
  [
    14,
    "10:40",
    "billing",
    "Refund request: $1,840.00 for Figma, invoice INV-20418. Reason: duplicate seat charge after workspace merge. Requested by Sarah Kim.",
    {
      replies: [
        [7, "sarah", "Confirmed the duplicate in Stripe. Approving."],
        [9, "billing", "Approved by Sarah Kim. Refund issued."],
      ],
      rx: [["white_check_mark", "sarah"]],
    },
  ],
  [
    14,
    "15:20",
    "billing",
    "Plan change: Notion moves from Growth to Scale effective next cycle. Proration preview: +$2,400.00 credit, +$6,000.00 charge.",
  ],
  [
    13,
    "09:50",
    "sarah",
    "Approving the Notion plan change, Leo confirmed on the call.",
    { rx: [["thumbsup", "charlie"]] },
  ],
  [
    13,
    "13:05",
    "billing",
    "Usage limit override requested: OpenAI, raise rate limit on 3 keys from 10k to 50k requests/min for 14 days. Requested by Daniel Ortiz.",
  ],
  [
    13,
    "13:12",
    "tom",
    "Approved. Please set a calendar reminder to revert on day 14.",
    { rx: [["white_check_mark", "daniel"]] },
  ],
  [
    12,
    "11:30",
    "billing",
    "Refund request: $320.00 for Cursor, invoice INV-20455. Reason: overage billed after credit top-up posted late. Requested by Sarah Kim.",
    {
      replies: [
        [
          12,
          "tom",
          "Top-up timing bug is real. This will be fixed by #482 follow-ups. Approving.",
        ],
        [14, "billing", "Approved by Tom Becker. Refund issued."],
      ],
    },
  ],
  [
    12,
    "16:15",
    "billing",
    "Credit grant: Shopify +$25,000 prepaid credits, PO 88213. Awaiting finance approval.",
  ],
  [
    12,
    "16:40",
    "charlie",
    "Approved. Marcus confirmed the PO is signed.",
    { rx: [["moneybag", "sarah", "tom"]] },
  ],
  [
    11,
    "09:35",
    "billing",
    "Plan change: Perplexity from Starter to Growth, proration +$890.00.",
  ],
  [11, "09:42", "sarah", "Approved."],
  [
    11,
    "14:25",
    "billing",
    "Usage limit override requested: NVIDIA pilot tenant, raise monthly event cap from 2M to 10M until 30 Nov. Requested by Sarah Kim.",
    {
      replies: [
        [3, "tom", "10M is fine for the pilot. Does the cost model hold?"],
        [8, "sarah", "Yes, within the discount Charlie approved."],
        [12, "billing", "Approved by Tom Becker."],
      ],
    },
  ],
  [
    10,
    "10:15",
    "billing",
    "Refund request: $75.00 for Airbnb, invoice INV-20480. Reason: duplicated tax line on EUR invoice. Requested by Sarah Kim.",
  ],
  [
    10,
    "10:30",
    "sarah",
    "Approving. This was the multi-currency tax rounding bug, now fixed.",
    { rx: [["white_check_mark", "tom"]] },
  ],
  [
    9,
    "11:50",
    "billing",
    "Support agent drafted a reply to ethan.ross@shopify.com about the webhook replay window. Review and send.",
    {
      replies: [
        [
          6,
          "sarah",
          "Draft is accurate, adding the idempotency key docs link.",
        ],
        [8, "billing", "Reply sent by Sarah Kim."],
      ],
    },
  ],
  [
    9,
    "16:05",
    "billing",
    "Plan change: Cloudflare from Scale to Enterprise, proration +$11,200.00.",
  ],
  [9, "16:12", "charlie", "Approved, great news from Sam's team."],
  [
    8,
    "10:45",
    "billing",
    "Usage limit override requested: Cursor, raise ingest rate from 5k to 25k events/sec for the product launch. Requested by Daniel Ortiz.",
  ],
  [
    8,
    "10:50",
    "daniel",
    "Launch is on Wednesday. We tested 40k/sec on staging.",
    { rx: [["rocket", "tom"]] },
  ],
  [8, "11:00", "tom", "Approved, with an alert at 80% of the new limit."],
  [
    7,
    "13:20",
    "billing",
    "Refund request: $4,500.00 for Meta, invoice INV-20512. Reason: billing contact error, charged wrong cost centre. Requested by Sarah Kim.",
    {
      replies: [
        [
          4,
          "charlie",
          "Check with Yara first, she may want a credit rather than a refund.",
        ],
        [20, "sarah", "Yara prefers a credit applied to next month."],
        [23, "billing", "Converted to credit. Applied to next invoice."],
      ],
    },
  ],
  [
    6,
    "10:10",
    "billing",
    "Credit grant: OpenAI +$100,000 prepaid credits, PO 88254. Awaiting finance approval.",
  ],
  [
    6,
    "10:35",
    "charlie",
    "Approved, subject to the signed amendment which Hannah returned today.",
    { rx: [["moneybag", "tom"]] },
  ],
  [
    5,
    "09:55",
    "billing",
    "Plan change: Figma adds 2 workspaces, +$1,200.00 recurring.",
  ],
  [5, "10:02", "sarah", "Approved. Matches the renewal order form."],
  [
    4,
    "14:40",
    "billing",
    "Usage limit override requested: Notion, raise AI add-on seat cap from 500 to 1,200. Requested by Charlie Lamb.",
  ],
  [
    4,
    "14:55",
    "tom",
    "Approved. Make sure the pricing doc reflects the new bundle.",
  ],
  [
    3,
    "11:10",
    "billing",
    "Refund request: $130.00 for Linear, invoice INV-20560. Reason: charged for a cancelled seat. Requested by Sarah Kim.",
  ],
  [
    3,
    "11:20",
    "sarah",
    "Approving, the cancel email arrived before the cycle closed.",
    { rx: [["white_check_mark", "tom"]] },
  ],
  [
    2,
    "15:15",
    "billing",
    "Deploy approval needed: billing-api release v2.18 (includes #491 Invoice layout v3). Requested by Tom Becker.",
    {
      replies: [
        [3, "sarah", "Approved, customer comms are scheduled."],
        [5, "billing", "Deploy approved. Rolling out."],
        [22, "billing", "Rollout complete. 0 errors."],
      ],
      rx: [["rocket", "tom", "priya"]],
    },
  ],
  [
    1,
    "09:40",
    "billing",
    "Plan change: Spotify trial converts to Growth, +$1,500.00 recurring.",
  ],
  [1, "09:48", "sarah", "Approved."],
  [
    0,
    "08:40",
    "billing",
    "Refund request: $65.00 for Hugging Face, invoice INV-20592. Reason: duplicate webhook charge. Requested by Sarah Kim.",
  ],
];
