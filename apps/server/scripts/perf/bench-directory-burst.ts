import type { ChatChange } from "@avazal/chat/domain/changes";
import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { BOARD_ME } from "@avazal/fixtures/chat-boards";
import type { MemberFields } from "@avazal/schema/chat/chat";
import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { seedChatFor } from "../../src/dev/seed/chat/seed-chat";
import { apiClient } from "../../tests/api-client";
import {
  ChatSandboxHarness,
  conversationNamed,
} from "../../tests/chat/chat-read-harness";
import { API_ORIGIN, signUpAsOwner } from "../../tests/worker/worker-harness";
import { percentile } from "./percentile";

const setting = (name: string, fallback: number) =>
  Number(process.env[name] ?? fallback);

const SCALE = {
  members: setting("MEMBERS", 2000),
  groups: setting("USERGROUPS", 200),
  groupSize: setting("GROUP_SIZE", 50),
  channelMembers: setting("CHANNEL_MEMBERS", 1500),
  conversations: setting("CONVERSATIONS", 24),
  clients: setting("CLIENTS", 3),
  rounds: setting("ROUNDS", 6),
  gapMs: setting("GAP_MS", 500),
  warmConcurrency: setting("WARM_CONCURRENCY", 8),
  cpuRepeats: setting("CPU_REPEATS", 5),
};
const SHAPES = (process.env.SHAPES ?? "storm,patched,warmup").split(",");
const TICK_MS = 5;
const HEALTH_EVERY_MS = 20;
const APPLY_CHUNK = 500;
const MB = 1024 * 1024;

const memberId = (index: number) =>
  ExternalId.make(`U0BURST${String(index).padStart(5, "0")}`);

const avatar = (index: number, width: number) =>
  `https://avatars.slack-edge.com/2026-11-30/${index}_0123456789abcdef0123_${width}.png`;

const memberAt = (index: number, revision = 0): MemberFields => ({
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

const conversationName = (number: number) => `burst-${number}`;
const conversationSize = (number: number) =>
  number === 0
    ? SCALE.channelMembers
    : Math.min(SCALE.channelMembers, 20 + number * 20);

const conversationChanges = (number: number): readonly ChatChange[] => {
  const conversationId = ExternalId.make(
    `C0BURST${String(number).padStart(3, "0")}`
  );
  return [
    {
      _tag: "ConversationUpserted",
      conversation: {
        externalId: conversationId,
        kind: "channel",
        name: conversationName(number),
        topic: null,
        purpose: "Directory burst fixture",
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
      _tag: "ConversationMembersSet",
      conversationId,
      memberIds: [
        BOARD_ME,
        ...Array.from({ length: conversationSize(number) - 1 }, (_, index) =>
          memberId(index)
        ),
      ],
    },
    {
      _tag: "MembershipSet",
      conversationId,
      memberId: BOARD_ME,
      state: "joined",
      at: new Date(),
    },
  ];
};

const usergroupChanges = (): ChatChange => ({
  _tag: "UsergroupsSet",
  usergroups: Array.from({ length: SCALE.groups }, (_, group) => ({
    externalId: ExternalId.make(`S0BURST${String(group).padStart(4, "0")}`),
    handle: `burst-group-${group}`,
    name: `Burst group ${group}`,
    description: `Directory burst fixture group ${group}`,
    memberIds: Array.from({ length: SCALE.groupSize }, (_, slot) =>
      memberId((group * 37 + slot) % SCALE.members)
    ),
    disabled: false,
  })),
});

const seed = (workspaceId: ChatWorkspaceId) =>
  Effect.gen(function* () {
    const store = yield* ChatStore;
    const changes: readonly ChatChange[] = [
      ...Array.from({ length: SCALE.members }, (_, index) => ({
        _tag: "MemberUpserted" as const,
        member: memberAt(index),
      })),
      usergroupChanges(),
      ...Array.from({ length: SCALE.conversations }, (_, number) =>
        conversationChanges(number)
      ).flat(),
    ];
    for (let start = 0; start < changes.length; start += APPLY_CHUNK) {
      yield* store.apply(
        workspaceId,
        changes.slice(start, start + APPLY_CHUNK)
      );
    }
  });

const monitor = (fetch: (request: Request) => Promise<Response>) => {
  let last = performance.now();
  let block = 0;
  let peak = process.memoryUsage.rss();
  const health: number[] = [];
  let probing = true;
  const timer = setInterval(() => {
    const now = performance.now();
    block = Math.max(block, now - last - TICK_MS);
    last = now;
    peak = Math.max(peak, process.memoryUsage.rss());
  }, TICK_MS);
  const probe = (async () => {
    let due = performance.now();
    while (probing) {
      await Bun.sleep(Math.max(0, due - performance.now()));
      await (await fetch(new Request(`${API_ORIGIN}/healthz`))).arrayBuffer();
      const done = performance.now();
      health.push(done - due);
      due = Math.max(due + HEALTH_EVERY_MS, done);
    }
  })();
  return async () => {
    probing = false;
    clearInterval(timer);
    await probe;
    return {
      maxBlockMs: Math.round(block),
      healthMaxMs: Math.round(percentile(health, 1)),
      healthP95Ms: Math.round(percentile(health, 0.95)),
      peakRssMb: Math.round(peak / MB),
    };
  };
};

const bench = Effect.gen(function* () {
  const { session, owner } = yield* signUpAsOwner("directory-burst");
  const { workspaceId } = yield* seedChatFor(owner, "canonical");
  yield* seed(workspaceId);
  const call = yield* apiClient(session);
  const conversationIds = yield* Effect.forEach(
    Array.from({ length: SCALE.conversations }, (_, number) => number),
    (number) => conversationNamed(call, workspaceId, conversationName(number))
  );
  const fetch = yield* makeFetch;
  const store = yield* ChatStore;
  const cookie = session.jar.header();
  let shed = 0;
  const get = async (path: string) => {
    const response = await fetch(
      new Request(`${API_ORIGIN}${path}`, { headers: { cookie } })
    );
    const bytes = (await response.arrayBuffer()).byteLength;
    if (response.status === 503) {
      shed += 1;
      return 0;
    }
    if (response.status !== 200) {
      throw new Error(`${path} responded ${response.status}`);
    }
    return bytes;
  };
  const workspace = `/v1/chat/workspaces/${workspaceId}`;
  const [big = conversationIds[0]] = conversationIds;
  const routes = {
    people: () => `${workspace}/members?query=&limit=1000`,
    usergroups: () => `${workspace}/usergroups`,
    conversationMembers: (id = big) => `/v1/chat/conversations/${id}/members`,
    profile: (index = 0) => `${workspace}/members/${memberId(index)}`,
    conversation: (id = big) => `/v1/chat/conversations/${id}`,
    bookmarks: (id = big) => `/v1/chat/conversations/${id}/bookmarks`,
    sidebar: () => `/v1/chat/sidebar?workspaceId=${workspaceId}`,
  };

  const cpu: { route: string; kb: number; cpuMs: number }[] = [];
  for (const [route, path] of Object.entries(routes)) {
    const samples: number[] = [];
    let bytes = 0;
    for (let run = 0; run <= SCALE.cpuRepeats; run += 1) {
      const before = process.cpuUsage();
      bytes = yield* Effect.promise(() => get(path()));
      const used = process.cpuUsage(before);
      if (run > 0) {
        samples.push((used.user + used.system) / 1000);
      }
    }
    cpu.push({
      route,
      kb: Math.round(bytes / 1024),
      cpuMs: Math.round(percentile(samples, 0.5)),
    });
  }
  console.log(JSON.stringify({ scale: SCALE, cpu }));

  const memberChanged = (round: number) =>
    store.apply(workspaceId, [
      {
        _tag: "MemberUpserted",
        member: memberAt(round % SCALE.groupSize, round + 1),
      },
    ]);
  const clients = <A>(reads: readonly (() => Promise<A>)[]) =>
    Array.from({ length: SCALE.clients }, () => reads).flat();
  const rounds = (
    reads: (round: number) => readonly (() => Promise<number>)[]
  ) =>
    Promise.all(
      Array.from({ length: SCALE.rounds }, async (_, round) => {
        await Bun.sleep(round * SCALE.gapMs);
        await Effect.runPromise(memberChanged(round));
        return Promise.all(reads(round).map((read) => read()));
      })
    ).then((results) => results.flat());
  const pooled = async (reads: readonly (() => Promise<number>)[]) => {
    const queue = [...reads];
    const bytes: number[] = [];
    await Promise.all(
      Array.from({ length: SCALE.warmConcurrency }, async () => {
        for (let read = queue.shift(); read; read = queue.shift()) {
          bytes.push(await read());
        }
      })
    );
    return bytes;
  };
  const shapes: Record<string, () => Promise<readonly number[]>> = {
    storm: () =>
      rounds((round) =>
        clients([
          () => get(routes.people()),
          () => get(routes.usergroups()),
          () => get(routes.conversationMembers()),
          () => get(routes.profile(round % SCALE.groupSize)),
        ])
      ),
    patched: () =>
      rounds((round) =>
        clients([() => get(routes.profile(round % SCALE.groupSize))])
      ),
    warmup: () =>
      pooled([
        () => get(routes.sidebar()),
        ...conversationIds.flatMap((id) => [
          () => get(routes.conversation(id)),
          () => get(routes.conversationMembers(id)),
          () => get(routes.bookmarks(id)),
        ]),
      ]),
  };
  for (const shape of SHAPES) {
    const run = shapes[shape];
    if (run === undefined) {
      return yield* Effect.dieMessage(`unknown shape ${shape}`);
    }
    Bun.gc(true);
    shed = 0;
    const baseRssMb = Math.round(process.memoryUsage.rss() / MB);
    const stop = monitor(fetch);
    const began = performance.now();
    const bytes = yield* Effect.promise(run);
    const wallMs = Math.round(performance.now() - began);
    const measured = yield* Effect.promise(stop);
    console.log(
      JSON.stringify({
        shape,
        requests: bytes.length,
        shed,
        mb: Math.round(bytes.reduce((sum, size) => sum + size, 0) / MB),
        wallMs,
        baseRssMb,
        ...measured,
      })
    );
  }
}).pipe(Effect.provide(ChatSandboxHarness), Effect.scoped);

await Effect.runPromise(bench);
process.exit(0);
