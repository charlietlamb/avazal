import { afterEach, describe, expect, test } from "bun:test";
import { Chunk, Effect, Either, Stream } from "effect";
import {
  SlackSocket,
  SlackSocketFailed,
  slackSocketLayer,
} from "./slack-socket";

interface Gateway {
  readonly headers: Headers[];
  readonly received: string[];
  readonly server: ReturnType<typeof Bun.serve>;
}

let gateway: Gateway | null = null;

const startGateway = (): Gateway => {
  const headers: Headers[] = [];
  const received: string[] = [];
  const server = Bun.serve({
    port: 0,
    fetch: (request, bun) => {
      headers.push(request.headers);
      return bun.upgrade(request)
        ? undefined
        : new Response(null, { status: 400 });
    },
    websocket: {
      open: (socket) => {
        socket.send(JSON.stringify({ type: "hello" }));
        socket.send(JSON.stringify({ type: "user_typing", channel: "C1" }));
      },
      message: (socket, text) => {
        received.push(String(text));
        socket.close();
      },
    },
  });
  gateway = { headers, received, server };
  return gateway;
};

afterEach(() => {
  gateway?.server.stop(true);
  gateway = null;
});

describe("slack socket", () => {
  test("connects with the Slack session's cookies and relays frames both ways", async () => {
    const { headers, received, server } = startGateway();
    const layer = slackSocketLayer(async () => ({
      cookie: "d=session",
      origin: "https://app.slack.com",
    }));
    const frames = await Effect.runPromise(
      Effect.gen(function* () {
        const socket = yield* (yield* SlackSocket).open(
          `ws://127.0.0.1:${server.port}/live`
        );
        const seen = yield* socket.frames.pipe(
          Stream.take(2),
          Stream.runCollect
        );
        yield* socket.send('{"type":"ping"}');
        yield* Stream.runDrain(socket.frames);
        return Chunk.toArray(seen);
      }).pipe(Effect.scoped, Effect.provide(layer))
    );
    expect(headers[0]?.get("cookie")).toBe("d=session");
    expect(headers[0]?.get("origin")).toBe("https://app.slack.com");
    expect(frames.map((frame) => JSON.parse(frame).type)).toEqual([
      "hello",
      "user_typing",
    ]);
    expect(received).toEqual(['{"type":"ping"}']);
  });

  test("fails to open when the gateway refuses the connection", async () => {
    const { server } = startGateway();
    const { port } = server;
    server.stop(true);
    const layer = slackSocketLayer(async () => ({}));
    const result = await Effect.runPromise(
      Effect.flatMap(SlackSocket, (opener) =>
        opener.open(`ws://127.0.0.1:${port}/live`)
      ).pipe(Effect.scoped, Effect.provide(layer), Effect.either)
    );
    expect(result).toEqual(
      Either.left(new SlackSocketFailed({ reason: "open" }))
    );
  });

  test("reports an invalid URL as an open failure rather than a defect", async () => {
    const layer = slackSocketLayer(async () => ({}));
    const result = await Effect.runPromise(
      Effect.flatMap(SlackSocket, (opener) => opener.open("invalid")).pipe(
        Effect.scoped,
        Effect.provide(layer),
        Effect.either
      )
    );
    expect(result).toEqual(
      Either.left(new SlackSocketFailed({ reason: "open" }))
    );
  });
});
