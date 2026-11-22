import { pullCard } from "../cards";
import type { Entry } from "../script";

export const eng: readonly Entry[] = [
  [
    14,
    "09:30",
    "tom",
    "Sprint plan is up. Headline items: SCIM provisioning for NVIDIA, EU residency for Apple, async bulk export for Shopify. Audit log API rides along with SCIM.",
    {
      pin: true,
      rx: [
        ["eyes", "daniel"],
        ["muscle", "daniel", "charlie"],
      ],
    },
  ],
  [
    14,
    "10:05",
    "daniel",
    "I'll take SCIM and bulk export. Residency touches the event pipeline so that's Tom's, agreed?",
  ],
  [14, "10:08", "tom", "Agreed. Residency design doc by Wednesday."],
  [
    13,
    "11:40",
    "github",
    "Pull request merged: #482 Proration fix for mid-cycle upgrades",
    {
      attachments: [
        pullCard(
          "proration",
          "daniel-ortiz",
          "Fixes double charges when a plan changes mid-cycle. Closes BILL-412. Replay tool backfilled 38 affected invoices.",
          "Tom Becker"
        ),
      ],
    },
  ],
  [
    13,
    "11:52",
    "tom",
    "Merged. Thanks for the thorough replay tests, I wish every PR came with a dry-run diff of real invoices.",
    {
      rx: [
        ["pray", "daniel"],
        ["white_check_mark", "daniel", "sarah"],
      ],
    },
  ],
  [
    13,
    "15:10",
    "daniel",
    "Plan for SCIM: `/scim/v2/Users`, `/Groups`, bearer-token auth scoped per tenant, then map IdP groups to billing roles. Okta first, Entra second.",
    {
      replies: [
        [
          4,
          "tom",
          "Do we support PATCH with `replace` ops for group membership? Okta sends those instead of full PUTs.",
        ],
        [
          9,
          "daniel",
          "Yes, I wrote a small op applier. Entra uses `add` and `remove` so it covers both.",
        ],
        [
          15,
          "tom",
          "Perfect. Ship it behind a flag until Keiko's team finishes the pen test.",
        ],
      ],
    },
  ],
  [
    12,
    "09:55",
    "github",
    "Pull request opened: #497 SCIM 2.0 provisioning endpoints",
    {
      attachments: [
        pullCard(
          "scim",
          "daniel-ortiz",
          "Adds Users and Groups endpoints, PATCH support and tenant-scoped bearer tokens. First slice of the NVIDIA SSO + SCIM request.",
          "Tom Becker, Maya Chen"
        ),
      ],
    },
  ],
  [
    12,
    "11:20",
    "tom",
    "Left comments on {pr:scim}. Mostly naming, plus one real concern: deprovisioning a user should revoke API keys they created, or we leave a hole.",
  ],
  [
    12,
    "11:41",
    "daniel",
    "Good catch. Adding a `revokeOwnedKeys` step to the deprovision path with an audit event.",
  ],
  [
    12,
    "14:30",
    "maya",
    "FYI the admin UI for seat management will need a 'managed by SCIM' badge. Do we have a field on the membership row for that?",
    {
      replies: [
        [
          3,
          "daniel",
          "Yes, `source: 'scim' | 'manual'`. It's in the schema already.",
        ],
        [
          6,
          "maya",
          "Great, I'll design the badge and the disabled edit state today.",
        ],
      ],
    },
  ],
  [
    11,
    "10:15",
    "tom",
    "Residency design doc is in the drive: regional write path, EU-only Kafka cluster, and a per-tenant attestation endpoint. Reviews welcome.",
    { attachments: [], rx: [["page_facing_up", "daniel", "charlie"]] },
  ],
  [
    11,
    "10:50",
    "daniel",
    "Read it. My main question is cross-region reads: do dashboards served from the US still see EU events?",
  ],
  [
    11,
    "11:05",
    "tom",
    "Only aggregates, never raw events. Aggregates are tenant-level counters with no PII, which Nathan's team at Apple has already accepted in writing.",
    { edited: 6 },
  ],
  [
    11,
    "16:20",
    "daniel",
    "Bulk export spike: streaming parquet to S3 through a multipart writer holds memory flat at ~300MB even for 400M rows. Prototype numbers in the PR draft soon.",
  ],
  [
    10,
    "09:35",
    "github",
    "Pull request opened: #505 Async bulk export to S3 and GCS",
    {
      attachments: [
        pullCard(
          "bulkExport",
          "daniel-ortiz",
          "Nightly and on-demand exports of usage events and invoice lines. Parquet and CSV, S3 and GCS, resumable by cursor.",
          "Tom Becker"
        ),
      ],
    },
  ],
  [
    10,
    "10:30",
    "tom",
    "Do we encrypt the export bucket credentials with the tenant key? I don't want shared keys on the worker.",
  ],
  [
    10,
    "10:44",
    "daniel",
    "Yes, stored in the tenant vault and decrypted per job. I'll add a test that proves a job for tenant A cannot read tenant B's secrets.",
  ],
  [
    10,
    "15:00",
    "priya",
    "Anyone know why the invoice PDF renderer clips the last line item when there are more than 40? Looks like a page-break bug.",
    {
      replies: [
        [
          8,
          "tom",
          "That's {pr:invoiceV3}'s fault, I think. Table rows are kept together and the final row overflows.",
        ],
        [
          12,
          "priya",
          "Found it. `break-inside: avoid` on the wrapper. Fixing it in the PR.",
        ],
      ],
    },
  ],
  [
    9,
    "09:20",
    "github",
    "Pull request opened: #508 Audit log API",
    {
      attachments: [
        pullCard(
          "auditLog",
          "tom-becker",
          "Append-only audit events for credit grants, rate changes and invoice edits with a cursor-paginated query API.",
          "Daniel Ortiz"
        ),
      ],
    },
  ],
  [
    9,
    "09:45",
    "daniel",
    "Does the audit log hash-chain entries? NVIDIA's SOX auditors will ask how we prove nothing was deleted.",
  ],
  [
    9,
    "10:02",
    "tom",
    "Yes, each row carries the hash of the previous one per tenant and we publish the head hash daily. I'll document the verification script.",
    { rx: [["lock", "daniel", "charlie"]] },
  ],
  [
    9,
    "13:40",
    "charlie",
    "Note for everyone: Apple's security questionnaire references the audit log, SCIM and residency. Please keep PR descriptions in plain language, I copy from them.",
    { rx: [["thumbsup", "tom", "daniel"]] },
  ],
  [
    8,
    "09:05",
    "tom",
    "CI time is creeping up: median 14 minutes now. I'm going to shard the integration suite this week.",
  ],
  [
    8,
    "11:15",
    "daniel",
    "Sharding PR is up. Median down to 6m40s on my branch. The flaky `usage-rollup` test is quarantined with a ticket.",
  ],
  [
    8,
    "11:20",
    "tom",
    "Approved. Quarantine is fine as long as we own the ticket, @daniel can you take it?",
  ],
  [
    8,
    "16:00",
    "github",
    "Pull request merged: #497 SCIM 2.0 provisioning endpoints",
    {
      attachments: [
        pullCard(
          "scim",
          "daniel-ortiz",
          "Merged behind the `scim` flag. Okta sandbox verified; Entra verification is next.",
          "Tom Becker, Maya Chen"
        ),
      ],
    },
  ],
  [
    7,
    "10:10",
    "daniel",
    "SCIM is merged but flagged off. I'll walk Keiko's team through enabling it on their test tenant on Thursday.",
  ],
  [
    7,
    "10:40",
    "charlie",
    "Thank you. Please also write a one-page admin guide, I'll send it with the Okta setup steps.",
    { rx: [["white_check_mark", "daniel"]] },
  ],
  [
    7,
    "14:25",
    "tom",
    "RFC: move usage-event ingestion to the new batch endpoint. Fewer round trips for the AI-native clients that send thousands of events per second.",
    {
      replies: [
        [5, "daniel", "Supportive. Do we keep the single-event endpoint?"],
        [
          9,
          "tom",
          "Yes, as a thin wrapper. We deprecate in six months with a changelog and email.",
        ],
        [
          14,
          "maya",
          "Can docs get a before/after snippet? Customers love a diff.",
        ],
      ],
    },
  ],
  [
    6,
    "09:50",
    "github",
    "Pull request opened: #503 EU data residency for usage events",
    {
      attachments: [
        pullCard(
          "residency",
          "tom-becker",
          "Regional write path, EU-only event store and residency attestation endpoint for Apple's EU workloads.",
          "Daniel Ortiz"
        ),
      ],
    },
  ],
  [
    6,
    "11:30",
    "daniel",
    "Reviewing {pr:residency}. The region router reads the tenant's residency setting once per request, which is fine. Should we cache it?",
  ],
  [
    6,
    "11:36",
    "tom",
    "Cached for 60s with an invalidation hook on settings changes. Cache key includes tenant id and region.",
  ],
  [
    6,
    "15:15",
    "priya",
    "Invoice v3 is ready for eyes: {pr:invoiceV3}. Two reviewers please, one from design and one from billing logic.",
    { rx: [["eyes", "maya", "tom"]] },
  ],
  [
    5,
    "09:30",
    "maya",
    "Reviewed {pr:invoiceV3}. Looks good. One request: the usage chart needs an accessible text alternative for finance teams using screen readers.",
  ],
  [
    5,
    "09:55",
    "priya",
    "Added `aria-label` summaries and a data table fallback. Pushing now.",
    { rx: [["thumbsup", "maya"]] },
  ],
  [
    5,
    "13:10",
    "tom",
    "Heads up: Figma's finance team asked whether invoice v3 can print on A4 and Letter. Both render fine, but margin sizes differ.",
  ],
  [
    5,
    "13:30",
    "daniel",
    "I'll add a snapshot test for both paper sizes so they don't regress.",
  ],
  [
    4,
    "10:00",
    "github",
    "Pull request opened: #494 Credit balance on pilot dashboard",
    {
      attachments: [
        pullCard(
          "creditBalance",
          "maya-chen",
          "Dashboard widget showing remaining AI credits with a dollar total for every workspace.",
          "Tom Becker, Priya Raman"
        ),
      ],
    },
  ],
  [
    4,
    "10:35",
    "tom",
    "Credit math question on {pr:creditBalance}: are rollover credits shown separately from purchased credits?",
  ],
  [
    4,
    "10:50",
    "maya",
    "Yes, two lines in the tooltip. Chloe at Figma asked for exactly that.",
    { rx: [["white_check_mark", "tom"]] },
  ],
  [
    4,
    "14:20",
    "daniel",
    "Benchmarks for bulk export on the staging cluster: 400M rows in 52 minutes with 8 workers. Target is under an hour, so we have headroom.",
    {
      rx: [
        ["fire", "tom", "charlie"],
        ["chart_with_upwards_trend", "tom"],
      ],
    },
  ],
  [
    4,
    "14:45",
    "charlie",
    "That's the number Ingrid needs. Please post it in {ch:shopify}, once you've double-checked the memory profile.",
  ],
  [
    3,
    "09:15",
    "tom",
    "Postmortem for last night's webhook delay is in the drive. The short version: a retry storm filled a queue. We added a circuit breaker and a dead-letter alert.",
  ],
  [
    3,
    "09:40",
    "daniel",
    "I'll link it into the SCIM PR as context. The same circuit breaker applies to IdP callbacks.",
  ],
  [
    3,
    "11:30",
    "daniel",
    "Entra ID provisioning verified on our test tenant. Group-to-role mappings work, and removing a user from a group revokes the seat in about 3 seconds.",
    {
      rx: [
        ["white_check_mark", "tom", "charlie"],
        ["sparkles", "maya"],
      ],
    },
  ],
  [
    3,
    "16:00",
    "tom",
    "Reminder that Friday is a deploy freeze. If {pr:invoiceV3} should be in the Monday customer email, merge today.",
  ],
  [
    2,
    "09:25",
    "github",
    "Pull request merged: #491 Invoice layout v3",
    {
      attachments: [
        pullCard(
          "invoiceV3",
          "priya-raman",
          "Groups lines by product, adds usage charts, A4 and Letter layouts. Merged with accessibility fixes.",
          "Maya Chen, Tom Becker"
        ),
      ],
    },
  ],
  [
    2,
    "09:30",
    "priya",
    "Merged and shipped to a flag for Figma and Notion. Thank you for the patient reviews!",
    { rx: [["tada", "maya", "tom", "daniel", "sarah"]] },
  ],
  [
    2,
    "11:50",
    "daniel",
    "Added retries with idempotency keys on invoice webhooks. Shopify's Ethan confirmed it with a replay of their peak traffic.",
    {
      replies: [
        [
          3,
          "tom",
          "Did we test the 24h replay window? That's the one that bites.",
        ],
        [
          7,
          "daniel",
          "Yes, and the key store expires entries at 25h so clock skew doesn't cause duplicates.",
        ],
      ],
    },
  ],
  [
    2,
    "15:45",
    "tom",
    "Reminder for @daniel and @priya: pairing on the SCIM admin UI at 16:00.",
  ],
  [
    1,
    "09:10",
    "daniel",
    "Okta SCIM went live for NVIDIA's pilot tenant. 40 users provisioned, no errors in the logs.",
    {
      rx: [
        ["rocket", "charlie", "tom", "maya"],
        ["tada", "sarah"],
      ],
    },
  ],
  [
    1,
    "09:50",
    "tom",
    "Dependency bump: moving the worker runtime to the new LTS this week. I'll take a canary deploy first thing tomorrow.",
  ],
  [
    1,
    "11:20",
    "maya",
    "Docs for SCIM setup drafted. I'd like a quick eng review of the Okta steps because I can't test the Azure side.",
  ],
  [
    1,
    "11:45",
    "daniel",
    "Reviewed, fixed two screenshots and a wrong scope name. It's ready.",
  ],
  [
    1,
    "14:35",
    "tom",
    "Anyone using the `legacy-credits` flag? I want to remove it and nothing in the repo references it anymore.",
    {
      replies: [
        [
          5,
          "daniel",
          "Not me. Sarah mentioned one old account in the notes, let me check.",
        ],
        [11, "daniel", "Confirmed: unused. Safe to delete."],
      ],
    },
  ],
  [
    1,
    "17:00",
    "github",
    "Review requested: #508 Audit log API",
    {
      attachments: [
        pullCard(
          "auditLog",
          "tom-becker",
          "Adds the hash-chain backfill for events created before the audit log shipped.",
          "Daniel Ortiz"
        ),
      ],
    },
  ],
  [
    0,
    "08:50",
    "daniel",
    "Heads up: dependency bot opened 9 PRs overnight. I'll batch the safe ones this morning.",
  ],
  [
    0,
    "09:05",
    "tom",
    "Thanks. I'd leave the ORM bump until after the board meeting.",
  ],
];
