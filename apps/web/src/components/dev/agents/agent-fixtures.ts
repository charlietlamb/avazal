import type {
  DeviceCli,
  RunAccess,
} from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { Device } from "@avazal/schema/agents/devices/device";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import {
  AgentConnectionId,
  AgentDeviceId,
  AgentRunId,
} from "@avazal/schema/agents/runs/ids";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type Beat,
  DONE_BEATS,
  envelopes,
  FAILED_BEATS,
  INVITE_BEATS,
  REVIEW_BEATS,
  STREAM_BEATS,
  STREAM_LIVE_BEATS,
} from "@/components/dev/agents/agent-beats";

const MINUTE = 60_000;
const NOW = Date.now();

const credential = (
  harness: HarnessId,
  fields: Partial<Connection>
): Connection => ({
  id: AgentConnectionId.make(`acred_${harness}`),
  harness,
  provider: HARNESS_INFO[harness].provider,
  label: "Charlie",
  principal: "charlie@avazal.com",
  access: { _tag: "Key", hint: "••••4f2a" },
  shared: false,
  mine: true,
  status: "ok",
  targets: [],
  createdAt: new Date(NOW - 30 * 24 * 60 * MINUTE),
  ...fields,
});

const MAC = AgentDeviceId.make("adev_macbook");

const plan = (
  harness: DeviceCli,
  online: boolean,
  version: string,
  planName: string
): Connection =>
  credential(harness, {
    id: AgentConnectionId.make(`acred_${harness}_plan`),
    access: {
      _tag: "Device",
      deviceId: MAC,
      deviceName: "Charlie's MacBook",
      cli: harness,
      version,
      plan: planName,
      online,
      lastSeenAt: new Date(NOW),
    },
    targets: [{ id: "avazal/app", label: "avazal/app" }],
  });

const CLOUD_ROUTES: readonly Connection[] = [
  credential("claude", {
    id: AgentConnectionId.make("acred_claude_routine"),
    access: { _tag: "Routine", routineId: "trig_triage" },
    label: "Triage bugs",
  }),
  plan("codex", true, "0.64.0", "Plus"),
  credential("hoplite", {
    access: {
      _tag: "OAuth",
      scopes: ["runs"],
      expiresAt: new Date(NOW + 60 * MINUTE),
    },
  }),
];

export const FIXTURE_CREDENTIALS: readonly Connection[] = [
  credential("devin", {
    targets: [
      { id: "acme/web", label: "acme/web" },
      { id: "acme/api", label: "acme/api" },
    ],
  }),
  credential("capy", {
    access: { _tag: "Key", hint: "••••b7e1" },
    targets: [{ id: "avazal", label: "Avazal" }],
  }),
  credential("claude", {
    access: { _tag: "Key", hint: "••••9d1c" },
    status: "broken",
    targets: [{ id: "default", label: "Default" }],
  }),
  plan("claude", true, "2.1.4", "Max"),
  ...CLOUD_ROUTES,
];

export const OFFLINE_CREDENTIALS: readonly Connection[] = [
  plan("claude", false, "2.1.4", "Max"),
  ...CLOUD_ROUTES,
];

export const FIXTURE_DEVICES: readonly Device[] = [
  {
    id: MAC,
    name: "Charlie's MacBook",
    online: true,
    lastSeenAt: new Date(NOW),
    clis: [
      {
        cli: "claude",
        version: "2.1.4",
        signedIn: true,
        account: "charlie@avazal.com",
        plan: "Max",
        targets: [],
      },
      {
        cli: "codex",
        version: "0.64.0",
        signedIn: true,
        account: "charlie@avazal.com",
        plan: "Plus",
        targets: [],
      },
    ],
  },
];

const ENGINEERING: RunSource = {
  _tag: "ChatThread",
  conversationId: ConversationId.make("chcv_eng"),
  threadRootId: ExternalId.make("1700000000.000100"),
  label: "# eng · Maya's thread",
};

interface FixtureRun {
  readonly events: readonly Envelope[];
  readonly view: RunView;
}

export const fixtureRun = (
  slug: string,
  harness: HarnessId,
  title: string,
  target: string | null,
  startedMinutesAgo: number,
  beats: readonly Beat[],
  source: RunSource = { _tag: "Direct" },
  access: RunAccess = "key"
): FixtureRun => {
  const id = AgentRunId.make(`arun_${slug}`);
  const events = envelopes(
    id,
    new Date(NOW - startedMinutesAgo * MINUTE),
    beats
  );
  const bound = source._tag === "ChatThread";
  return {
    events,
    view: {
      id,
      harness,
      connectionId: AgentConnectionId.make(`acred_${harness}`),
      access,
      title,
      target: target === null ? null : { id: target, label: target },
      state: foldAll(emptyTranscript, events).state,
      externalUrl: `https://agent.test/${slug}`,
      replyId: null,
      source,
      bound,
      requesterId: "usr_charlie",
      lastSeq: events.length,
      createdAt: events[0]?.at ?? new Date(NOW),
      updatedAt: events.at(-1)?.at ?? new Date(NOW),
    },
  };
};

export const STREAM_RUN = fixtureRun(
  "stream",
  "capy",
  "Case-insensitive invite matching",
  "Avazal",
  3,
  STREAM_BEATS
);

export const STREAM_LIVE: readonly Envelope[] = envelopes(
  STREAM_RUN.view.id,
  new Date(NOW - 3 * MINUTE + 23_000),
  STREAM_LIVE_BEATS,
  STREAM_RUN.events.length + 1
);

export const INVITE_RUN = fixtureRun(
  "invite",
  "devin",
  "Fix invite email matching",
  "acme/web",
  6,
  INVITE_BEATS,
  ENGINEERING
);

export const DONE_RUN = fixtureRun(
  "sync",
  "capy",
  "Write a poem using python",
  "Avazal",
  240,
  DONE_BEATS
);

const IDLE_TITLES = [
  "Add dithered custom backgrounds to themes",
  "Redesign the premium empty states",
  "Design instant local-first Slack messages",
  "Notifications sidebar",
  "Search skeleton matches one-line results",
  "Tidy the settings lanes",
] as const;

export const FAILED_RUN = fixtureRun(
  "release",
  "codex",
  "Publish desktop release 0.42 to S3 and CloudFront, invalidate the download cache, then post the changelog to #releases",
  "Avazal",
  300,
  FAILED_BEATS
);

export const REVIEW_RUN = fixtureRun(
  "billing",
  "devin",
  "Rename billing webhook",
  "acme/api",
  45,
  REVIEW_BEATS
);

export const FIXTURE_RUNS: readonly FixtureRun[] = [
  INVITE_RUN,
  STREAM_RUN,
  REVIEW_RUN,
  DONE_RUN,
  FAILED_RUN,
  fixtureRun(
    "audit",
    "capy",
    "Audit unused exports",
    "Avazal",
    1500,
    DONE_BEATS
  ),
  ...IDLE_TITLES.map((title, index) =>
    fixtureRun(
      `idle${index}`,
      index % 2 === 0 ? "capy" : "claude",
      title,
      "Avazal",
      120 * (index + 2),
      REVIEW_BEATS
    )
  ),
];
