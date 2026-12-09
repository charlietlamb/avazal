import { ChatStore } from "@avazal/chat/repositories/chat-store";
import { percentile } from "@avazal/testing/percentile";
import { Effect } from "effect";
import { makeFetch } from "../../src/app";
import { seedChatFor } from "../../src/dev/seed/chat/seed-chat";
import { apiClient } from "../../tests/api-client";
import {
  ChatSandboxHarness,
  conversationNamed,
} from "../../tests/chat/chat-read-harness";
import { API_ORIGIN, signUpAsOwner } from "../../tests/worker/worker-harness";
import {
  conversationName,
  directoryScale,
  memberAt,
  memberId,
  monitor,
  rssMb,
  seedDirectory,
  setting,
} from "./chat-load-fixture";

const SCALE = {
  ...directoryScale(),
  clients: setting("CLIENTS", 3),
  rounds: setting("ROUNDS", 6),
  gapMs: setting("GAP_MS", 500),
  warmConcurrency: setting("WARM_CONCURRENCY", 8),
  cpuRepeats: setting("CPU_REPEATS", 5),
};
const SHAPES = (process.env.SHAPES ?? "storm,patched,warmup").split(",");
const MB = 1024 * 1024;

const bench = Effect.gen(function* () {
  const { session, owner } = yield* signUpAsOwner("directory-burst");
  const { workspaceId } = yield* seedChatFor(owner, "canonical");
  yield* seedDirectory(workspaceId, SCALE);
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
    const baseRssMb = rssMb();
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
