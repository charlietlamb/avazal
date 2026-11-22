import { alertCard } from "../cards";
import type { Entry } from "../script";

const SERVICES = {
  webhooks: "webhook-dispatcher",
  ingest: "usage-ingest",
  invoices: "invoice-renderer",
  api: "billing-api",
  export: "export-worker",
} as const;

export const incidents: readonly Entry[] = [
  [
    14,
    "13:10",
    "datadog",
    "[Triggered] p95 latency on billing-api above 800ms",
    {
      attachments: [
        alertCard(
          "p95 latency above 800ms for 5 minutes",
          "billing-api p95 is 1.1s on /v1/usage. Baseline is 220ms.",
          SERVICES.api,
          "alert"
        ),
      ],
      replies: [
        [3, "tom", "Looking. Probably the slow query we saw last week."],
        [
          9,
          "tom",
          "Confirmed: missing index on `usage_events(tenant_id, created_at)` after the last migration. Adding it concurrently.",
        ],
        [18, "datadog", "[Recovered] p95 latency on billing-api"],
      ],
    },
  ],
  [
    14,
    "13:40",
    "tom",
    "Index is in. p95 is back under 250ms. Postmortem to follow, low impact.",
    {
      rx: [
        ["white_check_mark", "daniel"],
        ["pray", "charlie"],
      ],
    },
  ],
  [
    13,
    "09:20",
    "datadog",
    "[Warn] Disk usage on export-worker above 80%",
    {
      attachments: [
        alertCard(
          "Disk usage above 80%",
          "export-worker-2 at 82% after the overnight bulk export test.",
          SERVICES.export,
          "warn"
        ),
      ],
    },
  ],
  [
    13,
    "09:35",
    "daniel",
    "That's the staging soak test leftovers. Cleaning up and adding a TTL on temp parquet files.",
  ],
  [
    12,
    "02:50",
    "datadog",
    "[Triggered] Webhook delivery failures above 5%",
    {
      attachments: [
        alertCard(
          "Webhook delivery failures above 5%",
          "webhook-dispatcher failing to reach 3 customer endpoints. Retries queued: 4,820.",
          SERVICES.webhooks,
          "alert"
        ),
      ],
      replies: [
        [
          8,
          "daniel",
          "On it. Retry storm from a customer endpoint returning 429.",
        ],
        [17, "daniel", "Applied per-endpoint backoff. Queue draining."],
        [41, "datadog", "[Recovered] Webhook delivery failures above 5%"],
      ],
    },
  ],
  [
    12,
    "08:30",
    "tom",
    "Postmortem draft for last night's webhook alert is up. Customer impact: delayed invoice webhooks for 3 customers, max delay 38 minutes. No data lost.",
    { rx: [["page_facing_up", "daniel", "charlie"]] },
  ],
  [
    12,
    "09:15",
    "sarah",
    "I've emailed the three affected customers with the timeline. Ethan at Shopify asked for the replay IDs.",
  ],
  [
    11,
    "14:05",
    "datadog",
    "[Triggered] Error rate on invoice-renderer above 2%",
    {
      attachments: [
        alertCard(
          "Error rate above 2%",
          "invoice-renderer returning 500 for invoices with more than 40 line items.",
          SERVICES.invoices,
          "alert"
        ),
      ],
      replies: [
        [
          4,
          "priya",
          "That's the page-break bug I found yesterday. Hotfix incoming.",
        ],
        [11, "priya", "Hotfix deployed."],
        [14, "datadog", "[Recovered] Error rate on invoice-renderer"],
      ],
    },
  ],
  [
    10,
    "11:30",
    "tom",
    "Reminder: incident drills this Thursday. We'll simulate an EU region outage with the residency prototype.",
  ],
  [
    10,
    "11:40",
    "daniel",
    "I'll play the on-call who forgets the runbook. It's a very realistic role.",
  ],
  [
    9,
    "10:45",
    "datadog",
    "[Warn] Kafka consumer lag on usage-ingest above 30s",
    {
      attachments: [
        alertCard(
          "Consumer lag above 30s",
          "usage-ingest lag peaked at 41s during the OpenAI load test.",
          SERVICES.ingest,
          "warn"
        ),
      ],
    },
  ],
  [
    9,
    "10:55",
    "daniel",
    "Expected, they're pushing 20k events/sec. Autoscaling kicked in at 10:52.",
  ],
  [9, "11:05", "datadog", "[Recovered] Kafka consumer lag on usage-ingest"],
  [
    8,
    "16:20",
    "datadog",
    "[Triggered] Database connections above 90%",
    {
      attachments: [
        alertCard(
          "Database connections above 90%",
          "primary at 94% connections, bulk export workers holding long transactions.",
          SERVICES.api,
          "alert"
        ),
      ],
      replies: [
        [5, "tom", "Throttling export workers to 4 concurrent."],
        [12, "daniel", "Moving export reads to a replica. PR is quick."],
        [25, "datadog", "[Recovered] Database connections above 90%"],
      ],
    },
  ],
  [
    8,
    "17:10",
    "tom",
    "Follow-up: bulk export now reads from the replica only. Added a guard test.",
  ],
  [
    7,
    "03:15",
    "datadog",
    "[Triggered] Synthetic check failed: /v1/credits/balance",
    {
      attachments: [
        alertCard(
          "Synthetic check failed",
          "/v1/credits/balance returned 502 from the EU probe for 4 minutes.",
          SERVICES.api,
          "alert"
        ),
      ],
      replies: [
        [6, "tom", "Looks like a deploy rollout. Verifying."],
        [15, "tom", "Rollout finished, all probes green. No customer reports."],
        [
          22,
          "datadog",
          "[Recovered] Synthetic check failed: /v1/credits/balance",
        ],
      ],
    },
  ],
  [
    7,
    "08:55",
    "tom",
    "Rollout order issue: new pods started before the config map was updated. Added a readiness probe so pods wait for config.",
    { rx: [["thumbsup", "daniel"]] },
  ],
  [
    6,
    "13:25",
    "datadog",
    "[Warn] Certificate expires in 14 days: api.brindle.test",
    {
      attachments: [
        alertCard(
          "Certificate expiry",
          "api.brindle.test certificate expires in 14 days. Auto-renewal has not run.",
          SERVICES.api,
          "warn"
        ),
      ],
    },
  ],
  [
    6,
    "13:40",
    "daniel",
    "Renewal job was misconfigured after the DNS change. Fixed and forced a renewal.",
  ],
  [
    5,
    "15:05",
    "datadog",
    "[Triggered] Export job failure rate above 10%",
    {
      attachments: [
        alertCard(
          "Export job failure rate above 10%",
          "export-worker failing on a malformed row in a Shopify test tenant.",
          SERVICES.export,
          "alert"
        ),
      ],
      replies: [
        [
          3,
          "daniel",
          "Looking at the failing job. Row has a null currency in an old invoice.",
        ],
        [
          10,
          "daniel",
          "Patched the exporter to skip with a warning and surface it in the job report.",
        ],
        [21, "datadog", "[Recovered] Export job failure rate above 10%"],
      ],
    },
  ],
  [
    4,
    "09:50",
    "tom",
    "Weekly reliability review: 99.97% availability, 2 pages, both resolved within SLO. Webhook circuit breaker deployed.",
    { rx: [["chart_with_upwards_trend", "charlie", "daniel"]] },
  ],
  [
    4,
    "16:30",
    "datadog",
    "[Warn] Queue depth on webhook-dispatcher above 2,000",
    {
      attachments: [
        alertCard(
          "Queue depth above 2,000",
          "webhook-dispatcher queue at 2,340 during Shopify replay test.",
          SERVICES.webhooks,
          "warn"
        ),
      ],
    },
  ],
  [4, "16:45", "datadog", "[Recovered] Queue depth on webhook-dispatcher"],
  [
    3,
    "02:10",
    "datadog",
    "[Triggered] Okta SCIM endpoint latency above 2s",
    {
      attachments: [
        alertCard(
          "SCIM endpoint latency above 2s",
          "/scim/v2/Users p95 is 2.6s during NVIDIA pilot import of 40 users.",
          SERVICES.api,
          "alert"
        ),
      ],
      replies: [
        [9, "daniel", "N+1 on role lookups. I'll batch them in the morning."],
        [600, "daniel", "Batched the role lookups. p95 is now 190ms."],
      ],
    },
  ],
  [
    3,
    "10:40",
    "tom",
    "Good catch by the alert. I'll add a perf regression test for the SCIM user import path.",
    { rx: [["eyes", "daniel"]] },
  ],
  [
    2,
    "12:15",
    "datadog",
    "[Warn] EU event store replication lag above 5s",
    {
      attachments: [
        alertCard(
          "Replication lag above 5s",
          "eu-events replication lag peaked at 7s while backfilling the residency prototype.",
          SERVICES.ingest,
          "warn"
        ),
      ],
    },
  ],
  [
    2,
    "12:30",
    "tom",
    "Expected during the backfill. Will check again once it completes.",
  ],
  [
    1,
    "08:20",
    "datadog",
    "[Triggered] Error rate on billing-api above 1%",
    {
      attachments: [
        alertCard(
          "Error rate above 1%",
          "billing-api 5xx rate 1.4% on /v1/invoices after the v2.18 deploy.",
          SERVICES.api,
          "alert"
        ),
      ],
      replies: [
        [
          5,
          "tom",
          "Rolled forward with a fix for an optional field. Checking.",
        ],
        [
          14,
          "tom",
          "Error rate normal. Postmortem is not needed, adding a regression test.",
        ],
        [20, "datadog", "[Recovered] Error rate on billing-api"],
      ],
    },
  ],
  [
    1,
    "09:00",
    "daniel",
    "Thanks for the quick turnaround. Test for the optional field is merged.",
    { rx: [["white_check_mark", "tom"]] },
  ],
  [
    0,
    "07:45",
    "datadog",
    "[Warn] Memory usage on export-worker above 75%",
    {
      attachments: [
        alertCard(
          "Memory usage above 75%",
          "export-worker-1 at 78% during the nightly export of 400M rows.",
          SERVICES.export,
          "warn"
        ),
      ],
    },
  ],
  [0, "08:05", "datadog", "[Recovered] Memory usage on export-worker"],
];
