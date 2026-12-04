import { describe, expect, test } from "bun:test";
import { HttpClientRequest, HttpClientResponse } from "@effect/platform";
import { Chunk, Effect, Option, Schedule, Stream, TestContext } from "effect";
import type { Framed } from "../src/harness";
import { harnessError } from "../src/harness-error";
import { sseFrames } from "../src/sse-frames";
import type { VendorHttp } from "../src/vendor-http";

const effect = (name: string, body: () => Effect.Effect<unknown, unknown>) =>
  test(name, () =>
    Effect.runPromise(body().pipe(Effect.provide(TestContext.TestContext)))
  );

const frame = (id: string) => `id: ${id}\nevent: n\ndata: ${id}\n\n`;
const END = "event: end\ndata: {}\n\n";

const vendor = (bodies: readonly string[]) => {
  const cursors: (string | undefined)[] = [];
  const http: VendorHttp = {
    vendor: "Test",
    open: (request) =>
      Effect.suspend(() => {
        cursors.push(request.headers["last-event-id"]);
        const body = bodies[cursors.length - 1];
        return body === undefined
          ? Effect.fail(harnessError("unavailable", "down"))
          : Effect.succeed(
              HttpClientResponse.fromWeb(request, new Response(body))
            );
      }),
    json: () => Effect.die("unused"),
    send: () => Effect.die("unused"),
  };
  return { http, cursors };
};

const decode =
  () => (sse: { event: string; data: string; id: string | null }) =>
    sse.event === "end"
      ? [{ event: null, key: null, cursor: Option.none(), end: true } as Framed]
      : [
          {
            event: { _tag: "TextDelta", partId: "p", delta: sse.data } as const,
            key: sse.data,
            cursor: Option.fromNullable(sse.id),
          },
        ];

const run = (bodies: readonly string[], cursor = Option.none<string>()) => {
  const { http, cursors } = vendor(bodies);
  const stream = sseFrames(http, {
    cursor,
    silence: "5 seconds",
    decode,
    reconnect: Schedule.recurs(3),
    request: (after) =>
      Option.match(after, {
        onNone: () => HttpClientRequest.get("/stream"),
        onSome: (id) =>
          HttpClientRequest.get("/stream").pipe(
            HttpClientRequest.setHeader("last-event-id", id)
          ),
      }),
  });
  return { stream, cursors };
};

const keysOf = (frames: Chunk.Chunk<Framed>) =>
  Chunk.toReadonlyArray(frames).flatMap(({ key }) =>
    key === null ? [] : [key]
  );

describe("sseFrames", () => {
  effect("a dropped connection resumes from the last cursor without loss", () =>
    Effect.gen(function* () {
      const { stream, cursors } = run([
        frame("1") + frame("2"),
        frame("3") + END,
      ]);
      const frames = yield* Stream.runCollect(stream);
      expect(keysOf(frames)).toEqual(["1", "2", "3"]);
      expect(cursors).toEqual([undefined, "2"]);
    })
  );

  effect("a stored cursor is sent on the first connection", () =>
    Effect.gen(function* () {
      const { stream, cursors } = run([END], Option.some("9"));
      yield* Stream.runDrain(stream);
      expect(cursors).toEqual(["9"]);
    })
  );

  effect("gives up once the reconnect schedule is spent", () =>
    Effect.gen(function* () {
      const { stream, cursors } = run([frame("1")]);
      const exit = yield* Effect.exit(Stream.runDrain(stream));
      expect(exit._tag).toBe("Failure");
      expect(cursors.length).toBe(4);
    })
  );

  test("the end frame stops reading even if more bytes follow", async () => {
    const { stream } = run([END + frame("late")]);
    const frames = await Effect.runPromise(Stream.runCollect(stream));
    expect(keysOf(frames)).toEqual([]);
  });
});
