import { afterAll, expect, test } from "bun:test";
import { RateBudgets } from "@avazal/chat/repositories/rate-budgets";
import { FetchHttpClient } from "@effect/platform";
import {
  Duration,
  Effect,
  Fiber,
  Layer,
  Logger,
  LogLevel,
  Option,
  Redacted,
  Ref,
} from "effect";
import { SlackConfig } from "../src/config";
import { runSocketMode } from "../src/transport/socket-mode";
import { SlackWireLive } from "../src/transport/wire";

const FRAMES = [
  "not json",
  JSON.stringify({ type: "events_api", envelope_id: "e1" }),
  JSON.stringify({ type: "events_api", envelope_id: "e2", payload: null }),
  JSON.stringify({ type: "events_api", envelope_id: "e3", payload: { a: 1 } }),
];

const acks: string[] = [];
let flaps = 0;

const socketServer = (
  websocket: Bun.WebSocketHandler<undefined>
): Bun.Server<undefined> =>
  Bun.serve({
    port: 0,
    fetch: (request, current) => {
      if (new URL(request.url).pathname !== "/socket") {
        return Response.json({
          ok: true,
          url: `ws://127.0.0.1:${current.port}/socket`,
        });
      }
      return current.upgrade(request)
        ? undefined
        : new Response("upgrade failed", { status: 400 });
    },
    websocket,
  });

const server = socketServer({
  open: (socket) => {
    for (const frame of FRAMES) {
      socket.send(frame);
    }
  },
  message: (_socket, message) => {
    acks.push(JSON.parse(String(message)).envelope_id);
  },
});

const flapping = socketServer({
  open: (socket) => {
    flaps += 1;
    socket.close();
  },
  message: () => undefined,
});

afterAll(() => {
  server.stop(true);
  flapping.stop(true);
});

const liveAt = (slack: Bun.Server<undefined>) =>
  SlackWireLive.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(SlackConfig, {
          apiUrl: `http://127.0.0.1:${slack.port}`,
          appId: Option.none(),
          appListed: false,
          canvasRichWrites: false,
          appToken: Option.some(Redacted.make("xapp-test")),
          signingSecret: Option.none(),
          socketMode: true,
        }),
        Layer.succeed(
          RateBudgets,
          RateBudgets.of({
            reserve: () => Effect.succeed(Duration.zero),
            penalize: () => Effect.void,
          })
        ),
        FetchHttpClient.layer
      )
    )
  );

const runFor = (
  slack: Bun.Server<undefined>,
  duration: Duration.DurationInput,
  handle: Parameters<typeof runSocketMode>[0]
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const fiber = yield* Effect.fork(runSocketMode(handle));
      yield* Effect.sleep(duration);
      yield* Fiber.interrupt(fiber);
    }).pipe(
      Effect.provide(liveAt(slack)),
      Logger.withMinimumLogLevel(LogLevel.None)
    )
  );

test("socket mode acks every envelope and only hands over real payloads", async () => {
  const received = Effect.runSync(Ref.make<readonly unknown[]>([]));
  await runFor(server, "300 millis", (payload) =>
    Ref.update(received, (list) => [...list, payload])
  );
  expect(acks).toEqual(["e1", "e2", "e3"]);
  expect(Effect.runSync(Ref.get(received))).toEqual([{ a: 1 }]);
});

test("socket mode backs off exponentially while sessions keep closing", async () => {
  await runFor(flapping, "4 seconds", () => Effect.void);
  expect(flaps).toBeGreaterThanOrEqual(2);
  expect(flaps).toBeLessThanOrEqual(3);
}, 10_000);
