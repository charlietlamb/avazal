import {
  PULLS,
  type PullKey,
  pullUrl,
  REPOSITORY,
  SENDERS,
  team,
} from "@avazal/fixtures/story";
import type { Duration } from "effect";
import type { SeedThread } from "../../seed-case";
import { type Notice, notification } from "./notify";

type Event = readonly [
  kind: "review" | "merged" | "comment" | "checks",
  actor: keyof typeof team,
  ago: Duration.DurationInput,
  unread?: boolean,
];

const EVENT_TEXT = {
  review: (actor: string, url: string) =>
    `${actor} requested your review on ${url}.`,
  merged: (_actor: string, url: string) =>
    `Merged ${url} into main.\n\nYou are receiving this because you were subscribed to this thread.`,
  comment: (actor: string, url: string) =>
    `${actor} commented on ${url}:\n\n"Pushed a fix for the last round of feedback. Can you take another look?"`,
  checks: (_actor: string, url: string) => `All checks have passed on ${url}.`,
};

const githubNotices = (url: string, events: readonly Event[]): Notice[] =>
  events.map(([kind, actor, ago, unread]) => ({
    ago,
    unread,
    text: EVENT_TEXT[kind](team[actor].name, url),
  }));

const PULL_EVENTS: Record<PullKey, readonly Event[]> = {
  proration: [
    ["review", "daniel", "28 days"],
    ["comment", "daniel", "27 days"],
    ["merged", "daniel", "26 days"],
  ],
  invoiceV3: [
    ["review", "priya", "6 days"],
    ["comment", "priya", "3 days"],
    ["checks", "priya", "2 days"],
    ["review", "tom", "40 minutes", true],
  ],
  creditBalance: [
    ["review", "maya", "5 days"],
    ["checks", "maya", "2 days"],
    ["merged", "maya", "20 hours"],
  ],
  scim: [
    ["review", "daniel", "9 days"],
    ["comment", "daniel", "4 days"],
    ["checks", "daniel", "3 days"],
    ["comment", "tom", "5 hours"],
  ],
  residency: [
    ["review", "tom", "8 days"],
    ["comment", "tom", "1 day"],
  ],
  bulkExport: [
    ["review", "daniel", "6 days"],
    ["checks", "daniel", "1 day"],
    ["review", "daniel", "2 hours"],
  ],
  auditLog: [
    ["review", "tom", "4 days"],
    ["comment", "tom", "10 hours"],
  ],
};

const GITHUB = SENDERS.github;

const PULL_THREADS = (Object.keys(PULLS) as PullKey[]).map((key) =>
  notification(
    GITHUB,
    `[${REPOSITORY.full}] ${PULLS[key].title} (#${PULLS[key].number})`,
    githubNotices(pullUrl(PULLS[key].number), PULL_EVENTS[key])
  )
);

type Other = readonly [
  repo: string,
  number: number,
  title: string,
  event: Event,
];

const OTHER_PULLS: readonly Other[] = [
  [
    "dashboard",
    212,
    "Dark mode for usage charts",
    ["review", "maya", "7 days"],
  ],
  [
    "dashboard",
    219,
    "Credit balance empty state",
    ["merged", "priya", "5 days"],
  ],
  [
    "dashboard",
    224,
    "Cost centre filter on invoices",
    ["review", "maya", "3 hours"],
  ],
  [
    "sdk-node",
    88,
    "Retry with idempotency keys",
    ["merged", "daniel", "12 days"],
  ],
  ["sdk-node", 91, "Batch usage events", ["review", "daniel", "4 days"]],
  ["sdk-node", 93, "Edge runtime support", ["checks", "daniel", "1 day"]],
  ["sdk-python", 41, "Async client", ["review", "tom", "9 days"]],
  ["sdk-python", 44, "Typed webhook payloads", ["merged", "daniel", "6 days"]],
  [
    "infra",
    156,
    "Regional ingestion in eu-west-1",
    ["review", "tom", "10 days"],
  ],
  [
    "infra",
    160,
    "Raise event buffer to ten minutes",
    ["comment", "tom", "2 days"],
  ],
  ["docs", 302, "SCIM provisioning guide", ["review", "sarah", "5 days"]],
  ["docs", 305, "Credit expiry reference", ["merged", "sarah", "3 days"]],
  [
    "docs",
    309,
    "Bulk export manifest format",
    ["comment", "sarah", "6 hours", true],
  ],
  ["webhooks", 73, "Replay failed deliveries", ["merged", "daniel", "14 days"]],
];

const OTHER_THREADS = OTHER_PULLS.map(([repo, number, title, event]) =>
  notification(
    GITHUB,
    `[${REPOSITORY.owner}/${repo}] ${title} (#${number})`,
    githubNotices(
      `https://github.com/${REPOSITORY.owner}/${repo}/pull/${number}`,
      [event]
    )
  )
);

type Deploy = readonly [
  project: string,
  outcome: "ready" | "failed",
  ago: Duration.DurationInput,
  unread?: boolean,
];

const DEPLOYS: readonly Deploy[] = [
  ["brindle-dashboard", "ready", "2 hours"],
  ["brindle-dashboard", "ready", "20 hours"],
  ["brindle-dashboard", "failed", "2 days"],
  ["brindle-dashboard", "ready", "2 days"],
  ["brindle-docs", "ready", "3 days"],
  ["brindle-docs", "ready", "6 days"],
  ["brindle-marketing", "ready", "8 days"],
  ["brindle-marketing", "failed", "12 days"],
  ["brindle-dashboard", "ready", "15 days"],
  ["brindle-docs", "ready", "21 days"],
];

const DEPLOY_COPY = {
  ready: {
    subject: "Production deployment ready",
    text: (project: string) =>
      `Production deployment of main for ${project} is ready.`,
  },
  failed: {
    subject: "Deployment failed",
    text: (project: string) =>
      `The build for ${project} failed: type check errors in 2 files. Open the deployment for the full log.`,
  },
};

const DEPLOY_THREADS = DEPLOYS.map(([project, outcome, ago, unread]) =>
  notification(SENDERS.vercel, `${DEPLOY_COPY[outcome].subject}: ${project}`, [
    { ago, unread, text: DEPLOY_COPY[outcome].text(project) },
  ])
);

type Alert = readonly [
  monitor: string,
  state: "Triggered" | "Recovered",
  detail: string,
  ago: Duration.DurationInput,
  unread?: boolean,
];

const ALERTS: readonly Alert[] = [
  [
    "Ingestion lag over 30s",
    "Triggered",
    "p95 lag reached 41s in eu-west-1.",
    "4 hours",
    true,
  ],
  ["Ingestion lag over 30s", "Recovered", "p95 lag back to 6s.", "3 hours"],
  [
    "Invoice generation time",
    "Triggered",
    "Median invoice build took 9.2s.",
    "2 days",
  ],
  [
    "Webhook delivery failures",
    "Triggered",
    "4.1% of deliveries failed over 10 minutes.",
    "5 days",
  ],
  [
    "Webhook delivery failures",
    "Recovered",
    "Failure rate back under 0.2%.",
    "5 days",
  ],
  [
    "API p99 latency",
    "Triggered",
    "p99 reached 1.4s on POST /v1/events.",
    "9 days",
  ],
  [
    "Database connections",
    "Triggered",
    "Connection pool at 92% for 5 minutes.",
    "13 days",
  ],
  ["Database connections", "Recovered", "Pool back under 60%.", "13 days"],
];

const ALERT_THREADS = ALERTS.map(([monitor, state, detail, ago, unread]) =>
  notification(SENDERS.datadog, `[${state}] ${monitor}`, [
    { ago, unread, text: `${detail}\n\nMonitor: ${monitor}` },
  ])
);

export const DEV_NOTIFICATIONS: readonly SeedThread[] = [
  ...PULL_THREADS,
  ...OTHER_THREADS,
  ...DEPLOY_THREADS,
  ...ALERT_THREADS,
];
