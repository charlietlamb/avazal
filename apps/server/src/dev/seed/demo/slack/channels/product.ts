import { docLink } from "../cards";
import type { Entry } from "../script";

export const product: readonly Entry[] = [
  [
    14,
    "09:20",
    "charlie",
    "Product review notes for the quarter: we say yes to requests that unblock three or more customers, and no to everything else for now. The request list in {ch:customers} is the source of truth.",
    { pin: true, rx: [["white_check_mark", "tom", "sarah", "maya"]] },
  ],
  [
    14,
    "11:00",
    "sarah",
    "Top asks by frequency: SSO + SCIM (NVIDIA, Apple, Microsoft), bulk export (Shopify, Snowflake partnership), spend alerts (OpenAI, Cursor), data residency (Apple, Meta).",
  ],
  [
    13,
    "10:30",
    "charlie",
    "PRD for SSO + SCIM is in review. Goals: zero-ticket seat management for 40 teams, deprovisioning in under a minute, audit trail of every change.",
    {
      attachments: [
        docLink(
          "prd/sso-scim",
          "PRD: SSO + SCIM",
          "Problem, goals, non-goals, user stories and rollout plan for SCIM 2.0 provisioning."
        ),
      ],
      replies: [
        [
          8,
          "daniel",
          "Non-goals: custom attribute mapping and SAML-only logins without SCIM. Agreed?",
        ],
        [
          14,
          "charlie",
          "Agreed. We can add attribute mapping when someone pays for it.",
        ],
        [
          22,
          "sarah",
          "Keiko asked whether group-to-role mapping is in scope. I said yes, it's the core of the request.",
        ],
      ],
    },
  ],
  [
    13,
    "15:20",
    "tom",
    "Spend alerts PRD: proposing thresholds at 50, 80, 100% with a one-minute detection SLA. OpenAI's Owen wants webhooks as well as email.",
  ],
  [
    12,
    "09:40",
    "sarah",
    "Customer call summary from Apple: data residency is gating the security review. They need EU-only storage for events and invoices plus a residency attestation they can attach to their vendor file.",
  ],
  [
    12,
    "09:55",
    "charlie",
    "That's the second biggest deal we have. Tom, can you own the residency PRD and the project plan?",
    { rx: [["raised_hands", "tom"]] },
  ],
  [
    12,
    "16:10",
    "tom",
    "Residency PRD draft is ready. Key decision: EU region only at launch, a second region (APAC) deferred until a customer asks.",
  ],
  [
    11,
    "10:00",
    "maya",
    "UX for residency: tenant setting 'Where is my data stored?', a read-only badge on dashboard pages, and an attestation PDF download.",
  ],
  [
    11,
    "11:30",
    "sarah",
    "Adding Meta's Tomás to the thread. He wants rate limits tied to credits, not residency, but asked the same question about EU storage.",
  ],
  [
    10,
    "09:30",
    "charlie",
    "Pricing: moving from flat plans to hybrid seat + usage. Notion is the first customer to ask for AI add-on seats with overage credits on one invoice.",
    {
      replies: [
        [
          5,
          "sarah",
          "Leo at Notion says finance wants a single invoice and a monthly commitment option.",
        ],
        [
          12,
          "charlie",
          "Good. I'll write up the hybrid pricing doc this week.",
        ],
      ],
    },
  ],
  [
    10,
    "14:00",
    "tom",
    "Prioritisation pass: SCIM and bulk export are in progress, residency in design, spend alerts next. Microsoft marketplace metering waits until Q1.",
  ],
  [
    9,
    "10:20",
    "sarah",
    "Shopify added a new ask: merchant-level invoice grouping. Their Plus partners want one invoice rolling up all merchant sub-accounts.",
  ],
  [
    9,
    "10:50",
    "priya",
    "That's mostly an invoice layout change plus a grouping key. I can scope it after v3 ships.",
  ],
  [
    9,
    "15:00",
    "charlie",
    "Putting it on the list as 'not started', owner Priya, due in about four weeks. Don't promise it to Nina yet.",
  ],
  [
    8,
    "09:15",
    "maya",
    "User research from the pilot accounts: 7 of 9 finance leads open the credit balance first thing in the morning. They want it on the home page, not behind a tab.",
    { rx: [["bulb", "priya", "charlie"]] },
  ],
  [
    8,
    "11:40",
    "tom",
    "Spend alert architecture sketch: stream usage events into a rolling window per tenant and compare against prepaid balance. Alerts fire within a minute of crossing the threshold.",
  ],
  [
    8,
    "11:55",
    "daniel",
    "I'd like to reuse the bulk export cursor design for backfills. Let's pair on it after SCIM ships.",
  ],
  [
    7,
    "10:10",
    "charlie",
    "OKRs for Q4, draft: (1) 3 enterprise logos live on SSO + SCIM, (2) residency GA for Apple, (3) bulk export in production at Shopify, (4) NRR above 135%.",
  ],
  [
    7,
    "10:50",
    "tom",
    "(2) depends on the Apple security review passing. I'd put it as 'residency shipped, GA pending review'.",
  ],
  [7, "11:05", "charlie", "Fair. Updated.", { edited: 2 }],
  [
    6,
    "09:30",
    "sarah",
    "Request: audit log API (NVIDIA). They need CSV export from the UI as well as the API. Is that realistic?",
    {
      replies: [
        [6, "tom", "UI export, yes. We reuse the bulk export machinery."],
        [10, "sarah", "Perfect, I'll tell Keiko."],
      ],
    },
  ],
  [
    6,
    "13:30",
    "maya",
    "Roadmap slide for the board: three horizons. Now (SCIM, audit log, bulk export), Next (residency, spend alerts), Later (marketplaces, multi-region).",
  ],
  [
    5,
    "10:00",
    "priya",
    "Discovery interview with Ingrid at Shopify: peak-season anxiety is real. Every request ends with 'and will it scale to Black Friday?'",
  ],
  [
    5,
    "10:20",
    "daniel",
    "That's why bulk export has load tests at 400M rows. I'll share the numbers on Thursday.",
  ],
  [
    5,
    "15:30",
    "charlie",
    "Pricing doc v1 is in the drive: tiers, overage, committed spend discounts. Comments welcome until Friday.",
    {
      attachments: [
        docLink(
          "pricing",
          "Pricing v3: seats, usage and commitments",
          "Tiers, overage rates and enterprise commit discounts."
        ),
      ],
    },
  ],
  [
    4,
    "09:40",
    "tom",
    "Pricing comment: unit economics at the top tier look good, but the starter tier has negative margin when a customer sends a lot of events. Can we add a soft event cap?",
  ],
  [
    4,
    "10:10",
    "charlie",
    "Good point. Adding a 500k events/month included, then metered at a low rate.",
  ],
  [
    4,
    "14:30",
    "sarah",
    "Feedback from Figma on pricing: they like the credit rollover idea but want it capped at 3 months.",
  ],
  [
    3,
    "10:30",
    "charlie",
    "Decision: rollover capped at 3 months. Recording it in the doc.",
    { rx: [["pushpin", "sarah"]] },
  ],
  [
    3,
    "15:00",
    "maya",
    "Spend alerts UX: threshold slider, channel picker (email, Slack, webhook) and a 'test alert' button. Figma frames are ready for review.",
  ],
  [
    2,
    "09:50",
    "tom",
    "Spend alerts PRD is final. Beta with OpenAI and Cursor in two weeks.",
    {
      attachments: [
        docLink(
          "prd/spend-alerts",
          "PRD: Real-time spend alerts",
          "Thresholds, delivery channels, detection SLA and rollout plan."
        ),
      ],
    },
  ],
  [
    2,
    "13:15",
    "sarah",
    "Airbnb asked about multi-currency credit grants. We shipped invoices but not grants. Backlog?",
  ],
  [
    2,
    "13:40",
    "charlie",
    "Backlog, medium. Multi-currency grants only matter once they prepay.",
  ],
  [
    1,
    "10:25",
    "charlie",
    "Board deck: the request pipeline slide shows 14 asks, 9 customers, 4 shipped. I want one slide that makes the roadmap feel obvious.",
  ],
  [
    1,
    "11:00",
    "maya",
    "I'll mock it as a swim lane per customer. Hover shows the PRD and the PR.",
  ],
  [
    0,
    "09:20",
    "tom",
    "Plan for today: finalise the residency PRD with Nathan's feedback, then update the request list statuses.",
  ],
  [
    0,
    "09:45",
    "sarah",
    "Customer success is updating the list owners and due dates too, so please don't both edit the same rows.",
  ],
];
