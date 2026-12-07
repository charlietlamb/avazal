import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { minutesAgo } from "@/ledger/api/mock/clock";
import { charlie } from "@/ledger/api/mock/seed/people";

type Trigger = ServerOutput<"triggers.get">;
type Run = ServerOutput<"runs.retry">;

export const hashedId = (
  prefix: string,
  name = Array.from(crypto.getRandomValues(new Uint8Array(26)), (byte) =>
    (byte % 36).toString(36)
  ).join("")
) => `${prefix}_${name.padEnd(26, "0")}`;

const ACME = hashedId("trg", "acme");
const PRODUCTION = hashedId("trg", "production");
const PREVIEW = hashedId("trg", "preview");

const trigger = (
  id: string,
  fields: Pick<Trigger, "name" | "prompt" | "when"> & Partial<Trigger>
): Trigger => ({
  id,
  ownerId: charlie.id,
  scope: "personal",
  routes: [{ _tag: "Me" }],
  enabled: true,
  enabledAt: minutesAgo(60 * 24 * 7),
  lastRunAt: null,
  createdAt: minutesAgo(60 * 24 * 7),
  ...fields,
});

const run = (
  id: string,
  triggerId: string,
  minutes: number,
  fields: Pick<Run, "chain" | "reason" | "status">
): Run => ({
  id: hashedId("fir", id),
  triggerId,
  at: minutesAgo(minutes),
  settledAt: fields.status === "pending" ? null : minutesAgo(minutes - 1),
  ...fields,
});

const SSO = {
  id: hashedId("wrk", "eng418"),
  key: "ENG-418",
  title: "Backfill Slack history",
};
const BILLING = {
  id: hashedId("wrk", "eng421"),
  key: "ENG-421",
  title: "Billing export for Acme",
};
const WEBHOOKS = {
  id: hashedId("wrk", "eng409"),
  key: "ENG-409",
  title: "Retry failed webhooks once",
};

export const seedTriggers = (): Trigger[] => [
  trigger(ACME, {
    name: "Tell me when Acme's fix ships",
    when: {
      sources: [
        {
          _tag: "Github",
          pullRequests: { _tag: "Only", values: ["merged"] },
          repositories: { _tag: "Any" },
          branches: { _tag: "Only", values: ["main"] },
          chain: { linearLabels: { _tag: "Only", values: ["acme"] } },
        },
      ],
    },
    prompt: "DM me so I can tell Maya it shipped.",
    lastRunAt: minutesAgo(42),
  }),
  trigger(PRODUCTION, {
    name: "Production deploys",
    when: {
      sources: [
        {
          _tag: "Github",
          deployments: { _tag: "Only", values: ["production"] },
          repositories: { _tag: "Any" },
          branches: { _tag: "Any" },
        },
      ],
    },
    prompt: "Tell me what reached production.",
    lastRunAt: minutesAgo(95),
  }),
  trigger(PREVIEW, {
    name: "Preview deploys",
    when: {
      sources: [
        {
          _tag: "Github",
          deployments: { _tag: "Only", values: ["preview"] },
          repositories: { _tag: "Any" },
          branches: { _tag: "Any" },
        },
      ],
    },
    prompt: "Send me the preview link.",
  }),
];

export const seedRuns = (): Run[] => [
  run("acme3", ACME, 2, { chain: BILLING, status: "pending", reason: null }),
  run("acme2", ACME, 20, {
    chain: BILLING,
    status: "unknown",
    reason: "slack_unreachable",
  }),
  run("acme1", ACME, 42, { chain: SSO, status: "sent", reason: null }),
  run("production1", PRODUCTION, 95, {
    chain: WEBHOOKS,
    status: "not_sent",
    reason: "no_slack_connection",
  }),
];
