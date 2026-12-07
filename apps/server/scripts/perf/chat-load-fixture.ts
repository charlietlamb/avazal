import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import type { MemberFields } from "@avazal/schema/chat/chat";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import { API_ORIGIN } from "../../tests/worker/worker-harness";

const TICK_MS = 5;
const HEALTH_EVERY_MS = 20;
const CPU_WINDOW_MS = 1000;
const APPLY_CHUNK = 500;
const MB = 1024 * 1024;

export const setting = (name: string, fallback: number) =>
  Number(process.env[name] ?? fallback);

export const memberId = (index: number) =>
  ExternalId.make(`U0BURST${String(index).padStart(5, "0")}`);

const avatar = (index: number, width: number) =>
  `https://avatars.slack-edge.com/2026-11-30/${index}_0123456789abcdef0123_${width}.png`;

export const memberAt = (index: number, revision = 0): MemberFields => ({
  externalId: memberId(index),
  orgExternalId: null,
  kind: "person",
  name: `Burst Person ${index}`,
  displayName: `burst.person.${index}`,
  title: `Senior Staff Engineer, Platform Reliability ${index}`,
  email: `burst.person.${index}@example.com`,
  avatarUrl: avatar(index, 512),
  avatarImages: [24, 32, 48, 72, 192, 512].map((width) => ({
    url: avatar(index, width),
    width,
  })),
  timeZone: "Europe/London",
  pronouns: "they/them",
  fields: [
    { label: "Team", value: "Platform Reliability" },
    { label: "Location", value: "London, United Kingdom" },
    { label: "Manager", value: `Burst Person ${index + 1}` },
  ],
  status: {
    emoji: ":house:",
    text: `Working remotely ${revision}`,
    expiresAt: null,
  },
  deleted: false,
  guest: false,
  admin: false,
});

export const joinedChannel = (
  externalId: ExternalId,
  name: string
): readonly ChatChange[] => [
  {
    _tag: "ConversationUpserted",
    conversation: {
      externalId,
      kind: "channel",
      name,
      topic: null,
      purpose: "Load fixture",
      dmMemberId: null,
      shared: "none",
      archived: false,
      readOnly: false,
      postingRestricted: false,
      threadsRestricted: false,
      tabs: [],
      huddle: null,
    },
  },
  {
    _tag: "MembershipSet",
    conversationId: externalId,
    memberId: BOARD_ME,
    state: "joined",
    at: new Date("2026-11-30T18:14:16.000Z"),
  },
];

export const directoryScale = () => ({
  members: setting("MEMBERS", 2000),
  groups: setting("USERGROUPS", 200),
  groupSize: setting("GROUP_SIZE", 50),
  channelMembers: setting("CHANNEL_MEMBERS", 1500),
  conversations: setting("CONVERSATIONS", 24),
});

type DirectoryScale = ReturnType<typeof directoryScale>;

export const conversationName = (number: number) => `burst-${number}`;

const rosteredChannel = (
  scale: DirectoryScale,
  number: number
): readonly ChatChange[] => {
  const conversationId = ExternalId.make(
    `C0BURST${String(number).padStart(3, "0")}`
  );
  const size =
    number === 0
      ? scale.channelMembers
      : Math.min(scale.channelMembers, 20 + number * 20);
  return [
    ...joinedChannel(conversationId, conversationName(number)),
    {
      _tag: "ConversationMembersSet",
      conversationId,
      memberIds: [
        BOARD_ME,
        ...Array.from({ length: size - 1 }, (_, index) => memberId(index)),
      ],
    },
  ];
};

const usergroups = (scale: DirectoryScale): ChatChange => ({
  _tag: "UsergroupsSet",
  usergroups: Array.from({ length: scale.groups }, (_, group) => ({
    externalId: ExternalId.make(`S0BURST${String(group).padStart(4, "0")}`),
    handle: `burst-group-${group}`,
    name: `Burst group ${group}`,
    description: `Directory burst fixture group ${group}`,
    memberIds: Array.from({ length: scale.groupSize }, (_, slot) =>
      memberId((group * 37 + slot) % scale.members)
    ),
    disabled: false,
  })),
});

export const seedDirectory = (
  workspaceId: ChatWorkspaceId,
  scale: DirectoryScale
) =>
  applyAll(workspaceId, [
    ...Array.from({ length: scale.members }, (_, index) => ({
      _tag: "MemberUpserted" as const,
      member: memberAt(index),
    })),
    usergroups(scale),
    ...Array.from({ length: scale.conversations }, (_, number) =>
      rosteredChannel(scale, number)
    ).flat(),
  ]);

export const applyAll = (
  workspaceId: ChatWorkspaceId,
  changes: readonly ChatChange[]
) =>
  Effect.gen(function* () {
    const store = yield* ChatStore;
    for (let start = 0; start < changes.length; start += APPLY_CHUNK) {
      yield* store.apply(
        workspaceId,
        changes.slice(start, start + APPLY_CHUNK)
      );
    }
  });

export const monitor = (
  fetch: (request: Request) => Promise<Response>,
  healthEveryMs = HEALTH_EVERY_MS
) => {
  let last = performance.now();
  let block = 0;
  let peak = process.memoryUsage.rss();
  let cpuFrom = { at: last, used: process.cpuUsage() };
  let cpuPeak = 0;
  const health: number[] = [];
  let probing = true;
  const timer = setInterval(() => {
    const now = performance.now();
    block = Math.max(block, now - last - TICK_MS);
    last = now;
    peak = Math.max(peak, process.memoryUsage.rss());
  }, TICK_MS);
  const cpuTimer = setInterval(() => {
    const now = { at: performance.now(), used: process.cpuUsage() };
    const usedMicros =
      now.used.user - cpuFrom.used.user + now.used.system - cpuFrom.used.system;
    cpuPeak = Math.max(cpuPeak, usedMicros / 10 / (now.at - cpuFrom.at));
    cpuFrom = now;
  }, CPU_WINDOW_MS);
  const probe = (async () => {
    let due = performance.now();
    while (probing) {
      await Bun.sleep(Math.max(0, due - performance.now()));
      await (await fetch(new Request(`${API_ORIGIN}/healthz`))).arrayBuffer();
      const done = performance.now();
      health.push(done - due);
      due = Math.max(due + healthEveryMs, done);
    }
  })();
  return async () => {
    probing = false;
    clearInterval(timer);
    clearInterval(cpuTimer);
    await probe;
    return {
      maxCpuPercent: Math.round(cpuPeak),
      maxBlockMs: Math.round(block),
      healthMaxMs: Math.round(percentile(health, 1)),
      healthP95Ms: Math.round(percentile(health, 0.95)),
      peakRssMb: Math.round(peak / MB),
    };
  };
};

export const rssMb = () => Math.round(process.memoryUsage.rss() / MB);
