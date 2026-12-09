import { GMAIL_RESULT } from "@avazal/ledger/schema/trigger";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { minutesAgo } from "@/ledger/api/mock/clock";
import { readFixture } from "@/ledger/api/mock/fixture";
import { charlie } from "@/ledger/api/mock/seed/people";

type Trigger = ServerOutput<"triggers.get">;
type Run = ServerOutput<"runs.retry">;
type Channel = ServerOutput<"triggers.channels">["items"][number];

export const hashedId = (
  prefix: string,
  name = Array.from(crypto.getRandomValues(new Uint8Array(26)), (byte) =>
    (byte % 36).toString(36)
  ).join("")
) => `${prefix}_${name.padEnd(26, "0")}`;

const ACME = hashedId("trg", "acme");
const PRODUCTION = hashedId("trg", "production");
const PREVIEW = hashedId("trg", "preview");

const SHIPPED: Channel = { id: "C0SHIPPED", name: "shipped" };
const DESIGN: Channel = { id: "C0DESIGN", name: "design" };

export const TRIGGER_CHANNELS: readonly Channel[] = [
  { id: "C0ENG", name: "eng" },
  { id: "C0LEADERSHIP", name: "leadership" },
  SHIPPED,
  { id: "C0TEAM", name: "team" },
];

export const recordedTriggerChannels = () =>
  readFixture().recordedTriggerChannels ??
  TRIGGER_CHANNELS.map((channel) => ({ ...channel, workspace: "Acme" }));

const mentioning = (prompt: string, ...channels: readonly Channel[]) => ({
  prompt,
  refs: channels.map(({ id, name }) => {
    const start = prompt.indexOf(`#${name}`);
    return {
      kind: "channel" as const,
      id,
      label: name,
      start,
      end: start + name.length + 1,
    };
  }),
});

const trigger = (
  id: string,
  fields: Pick<Trigger, "name" | "prompt" | "when"> & Partial<Trigger>
): Trigger => ({
  id,
  ownerId: charlie.id,
  postIn: [],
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
  fields: Pick<Run, "chain" | "reason" | "status"> & Partial<Run>
): Run => ({
  id: hashedId("fir", id),
  triggerId,
  destination: { _tag: "Me" },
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

const legacySlackTrigger = () =>
  trigger(hashedId("trg", "slacklegacy"), {
    name: "Watch new posts in #shipped",
    prompt: "Send me a note when a new post appears in shipped.",
    when: {
      sources: [
        {
          _tag: "Message",
          events: { _tag: "Only", values: ["message"] },
          conditions: [
            { fieldId: "where", op: { _tag: "Is", values: [SHIPPED.id] } },
          ],
        },
      ],
    },
  });

const gmailTrigger = (mailbox: { readonly id: string }): Trigger =>
  trigger(hashedId("trg", "gmail"), {
    name: "Watch my Gmail inbox",
    prompt: GMAIL_RESULT,
    when: { sources: [{ _tag: "GmailReceived", mailboxId: mailbox.id }] },
    routes: [{ _tag: "InAvazal" }],
    lastRunAt: minutesAgo(12),
  });

const gmailTriggers = () => {
  const { savedGmailTrigger } = readFixture();
  return savedGmailTrigger === undefined
    ? []
    : [gmailTrigger(savedGmailTrigger)];
};

export const seedTriggers = (): Trigger[] => [
  ...gmailTriggers(),
  ...(readFixture().slackTriggers ? [legacySlackTrigger()] : []),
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
    ...mentioning("Post what reached production in #shipped.", SHIPPED),
    postIn: [SHIPPED],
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
    ...mentioning("Share the preview link in #design.", DESIGN),
    postIn: [DESIGN],
  }),
];

const gmailRuns = () =>
  gmailTriggers().map(({ id }) =>
    run("gmail1", id, 12, {
      chain: null,
      destination: { _tag: "InAvazal" },
      eventLabel: GMAIL_RESULT,
      reason: null,
      status: "sent",
    })
  );

export const seedRuns = (): Run[] => [
  ...gmailRuns(),
  run("acme3", ACME, 2, { chain: BILLING, status: "pending", reason: null }),
  run("acme2", ACME, 20, {
    chain: BILLING,
    status: "unknown",
    reason: "slack_unreachable",
  }),
  run("acme1", ACME, 42, { chain: SSO, status: "sent", reason: null }),
  run("production2", PRODUCTION, 95, {
    chain: SSO,
    destination: { _tag: "Channel", ...SHIPPED },
    status: "sent",
    reason: null,
  }),
  run("production1", PRODUCTION, 300, {
    chain: WEBHOOKS,
    destination: { _tag: "Channel", ...SHIPPED },
    status: "not_sent",
    reason: "slack_channel_unavailable",
  }),
];
