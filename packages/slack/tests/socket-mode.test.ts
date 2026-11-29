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

const server = Bun.serve({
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
  websocket: {
    open: (socket) => {
      for (const frame of FRAMES) {
        socket.send(frame);
      }
    },
    message: (_socket, message) => {
      acks.push(JSON.parse(String(message)).envelope_id);
    },
  },
});

afterAll(() => server.stop(true));

const Live = SlackWireLive.pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      Layer.succeed(SlackConfig, {
        apiUrl: `http://127.0.0.1:${server.port}`,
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

test("socket mode acks every envelope and only hands over real payloads", async () => {
  const payloads = await Effect.runPromise(
    Effect.gen(function* () {
      const received = yield* Ref.make<readonly unknown[]>([]);
      const fiber = yield* Effect.fork(
        runSocketMode((payload) =>
          Ref.update(received, (list) => [...list, payload])
        )
      );
      yield* Effect.sleep("300 millis");
      yield* Fiber.interrupt(fiber);
      return yield* Ref.get(received);
    }).pipe(Effect.provide(Live), Logger.withMinimumLogLevel(LogLevel.None))
  );
  expect(acks).toEqual(["e1", "e2", "e3"]);
  expect(payloads).toEqual([{ a: 1 }]);
});
