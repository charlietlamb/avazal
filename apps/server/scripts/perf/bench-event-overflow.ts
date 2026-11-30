import type { ChatStore } from "@avazal/chat/repositories/chat-store";
import { ChatEventPage } from "@avazal/schema/chat/api/events";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Runtime, Schema } from "effect";
import { makeFetch } from "../../src/app";
import { seedChatFor } from "../../src/dev/seed/chat/seed-chat";
import { apiClient } from "../../tests/api-client";
import {
  ChatSandboxHarness,
  conversationNamed,
} from "../../tests/chat/chat-read-harness";
import { API_ORIGIN, signUpAsOwner } from "../../tests/worker/worker-harness";
import {
  applyAll,
  conversationName,
  directoryScale,
  joinedChannel,
  monitor,
  rssMb,
  seedDirectory,
} from "./chat-load-fixture";

const SCALE = {
  ...directoryScale(),
  resync: (process.env.RESYNC ?? "165,200").split(",").map(Number),
};
const CLIENT_CPUS = process.env.CLIENT_CPUS ?? "1-3";
const CLIENTS_SCRIPT = `${import.meta.dir}/../../../web/scripts/perf/event-overflow-clients.ts`;

const BENCH_ROUTE = /^\/__bench\/(\w+)$/;

const decodePage = Schema.decodeUnknownSync(ChatEventPage);

const resyncChanges = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) =>
    joinedChannel(
      ExternalId.make(`C0RESYNC${String(from + index).padStart(4, "0")}`),
      `resync-${from + index}`
    )
  ).flat();

const bench = Effect.gen(function* () {
  const { session, owner } = yield* signUpAsOwner("event-overflow");
  const { workspaceId } = yield* seedChatFor(owner, "canonical");
  yield* seedDirectory(workspaceId, SCALE);
  const call = yield* apiClient(session);
  const conversationIds = yield* Effect.forEach(
    Array.from({ length: SCALE.conversations }, (_, number) => number),
    (number) => conversationNamed(call, workspaceId, conversationName(number))
  );
  const fetch = yield* makeFetch;
  const run = Runtime.runPromise(yield* Effect.runtime<ChatStore>());
  const cookie = session.jar.header();
  const head = async () =>
    decodePage(
      await (
        await fetch(
          new Request(
            `${API_ORIGIN}/v1/chat/events/list?${new URLSearchParams({ workspaceId, after: `${Number.MAX_SAFE_INTEGER}` })}`,
            { headers: { cookie } }
          )
        )
      ).json()
    ).through;
  const resync = Effect.forEach(SCALE.resync, (count, page) =>
    applyAll(
      workspaceId,
      resyncChanges(
        SCALE.resync.slice(0, page).reduce((sum, size) => sum + size, 0),
        count
      )
    )
  );
  let measuring:
    | {
        readonly base: number;
        readonly baseRssMb: number;
        readonly stop: ReturnType<typeof monitor>;
      }
    | undefined;
  const control: Record<string, () => Promise<unknown>> = {
    start: async () => {
      Bun.gc(true);
      measuring = {
        base: await head(),
        baseRssMb: rssMb(),
        stop: monitor(fetch),
      };
      return {};
    },
    resync: () => run(resync).then(() => ({})),
    stop: async () => {
      if (measuring === undefined) {
        return {};
      }
      const { base, baseRssMb, stop } = measuring;
      const measured = await stop();
      const emitted = (await head()) - base;
      await run(resync);
      const repeated = (await head()) - base - emitted;
      return { emitted, repeated, baseRssMb, ...measured };
    },
  };
  const server = Bun.serve({
    port: Number(new URL(API_ORIGIN).port),
    idleTimeout: 0,
    fetch: (request) => {
      const action = new URL(request.url).pathname.match(BENCH_ROUTE)?.[1];
      const handle = action === undefined ? undefined : control[action];
      return handle === undefined
        ? fetch(request)
        : handle().then((body) => Response.json(body));
    },
  });
  const busy = Bun.spawn(["bun", "-e", "for (;;) {}"]);
  const clients = Bun.spawn(
    ["taskset", "-c", CLIENT_CPUS, "bun", CLIENTS_SCRIPT],
    {
      env: {
        ...process.env,
        BENCH_ORIGIN: API_ORIGIN,
        BENCH_SETUP: JSON.stringify({ cookie, workspaceId, conversationIds }),
      },
      stdout: "inherit",
      stderr: "inherit",
    }
  );
  const exited = yield* Effect.promise(() => clients.exited);
  busy.kill();
  server.stop(true);
  return exited;
}).pipe(Effect.provide(ChatSandboxHarness), Effect.scoped);

process.exit(await Effect.runPromise(bench));
