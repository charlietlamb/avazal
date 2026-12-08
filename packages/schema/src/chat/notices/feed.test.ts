import { describe, expect, test } from "bun:test";
import { parseSse } from "@avazal/harnesses/schema/sse";
import {
  Chunk,
  Effect,
  Fiber,
  PubSub,
  Stream,
  TestClock,
  TestContext,
} from "effect";
import { ConversationId } from "../ids";
import { makeNoticeClaim, noticeFeed } from "./feed";
import {
  encodeNoticeFrame,
  NOTICE_EVENT,
  type Notice,
  type NoticeFrame,
} from "./notice";

const notice = (id: string): Notice => ({
  id,
  reason: "dm",
  title: "Bob",
  body: id,
  path: "/w/chat",
  place: { conversationId: ConversationId.make("chcv_dm"), threadRootId: null },
  delivery: "native",
  inApp: false,
  at: new Date("2026-11-05T10:00:00Z"),
});

const frame = (id: string) =>
  `id: cursor-${id}\nevent: ${NOTICE_EVENT}\ndata: ${encodeNoticeFrame(notice(id))}\n\n`;

const body = (chunks: readonly string[], stayOpen: boolean) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      if (!stayOpen) {
        controller.close();
      }
    },
  });

const respond = (chunks: readonly string[], stayOpen = true) =>
  new Response(body(chunks, stayOpen), {
    headers: { "content-type": "text/event-stream" },
  });

const scripted = (responses: readonly (() => Response)[]) => {
  const asked: (string | null)[] = [];
  return {
    asked,
    connect: (lastEventId: string | null) => {
      asked.push(lastEventId);
      const next = responses[asked.length - 1] ?? (() => respond([]));
      return Promise.resolve(next());
    },
  };
};

const ids = (notices: Chunk.Chunk<NoticeFrame>) =>
  Chunk.toReadonlyArray(notices).map((item) => item.id);

describe("notice claims", () => {
  test("retries a server failure but does not retry a rejected claim", async () => {
    const statuses = [503, 200, 409];
    const claims = makeNoticeClaim(() => {
      const status = statuses.shift();
      return Promise.resolve(
        new Response(status === 200 ? "true" : null, { status })
      );
    });

    expect(await Effect.runPromise(claims.claim("a"))).toBe(true);
    expect(await Effect.runPromise(claims.claim("b"))).toBe(false);
    expect(statuses).toEqual([]);
  });
});

describe("noticeFeed", () => {
  test("reconnects from the last id it saw, without loss and in order", async () => {
    const server = scripted([
      () => respond([": connected\n\n", frame("a"), frame("b")], false),
      () => respond([frame("c")]),
    ]);
    const seen = await Effect.runPromise(
      noticeFeed({ connect: server.connect, wake: Stream.never }).pipe(
        Stream.take(3),
        Stream.runCollect
      )
    );
    expect(ids(seen)).toEqual(["a", "b", "c"]);
    expect(server.asked).toEqual([null, "cursor-b"]);
  });

  test("a cursor-only frame moves the resume id without a notice", async () => {
    const server = scripted([
      () =>
        respond(
          [frame("a"), "id: cursor-later\nevent: cursor\ndata: {}\n\n"],
          false
        ),
      () => respond([frame("b")]),
    ]);
    const seen = await Effect.runPromise(
      noticeFeed({ connect: server.connect, wake: Stream.never }).pipe(
        Stream.take(2),
        Stream.runCollect
      )
    );
    expect(ids(seen)).toEqual(["a", "b"]);
    expect(server.asked).toEqual([null, "cursor-later"]);
  });

  test("keeps retrying while the endpoint is missing", async () => {
    const server = scripted([
      () => new Response("nope", { status: 404 }),
      () => respond([frame("a")]),
    ]);
    const seen = await Effect.runPromise(
      noticeFeed({ connect: server.connect, wake: Stream.never }).pipe(
        Stream.take(1),
        Stream.runCollect
      )
    );
    expect(ids(seen)).toEqual(["a"]);
    expect(server.asked).toEqual([null, null]);
  });

  test("a wake reconnects straight away from the last id", async () => {
    const program = Effect.gen(function* () {
      const wakes = yield* PubSub.unbounded<void>();
      const server = scripted([
        () => respond([frame("a")]),
        () => respond([frame("b")]),
      ]);
      const feed = yield* noticeFeed({
        connect: server.connect,
        wake: Stream.fromPubSub(wakes),
      }).pipe(Stream.take(2), Stream.runCollect, Effect.fork);
      yield* Effect.sleep("50 millis");
      yield* PubSub.publish(wakes, undefined);
      const seen = yield* Fiber.join(feed);
      return { seen: ids(seen), asked: server.asked };
    });
    expect(await Effect.runPromise(program)).toEqual({
      seen: ["a", "b"],
      asked: [null, "cursor-a"],
    });
  });

  test("wake bursts keep the reopened feed alive until the cooldown passes", async () => {
    const program = Effect.gen(function* () {
      const wakes = yield* PubSub.unbounded<void>();
      const server = scripted([
        () => respond([frame("a")]),
        () => respond([frame("b")]),
        () => respond([frame("c")]),
      ]);
      const seen: string[] = [];
      const feed = yield* noticeFeed({
        connect: server.connect,
        wake: Stream.fromPubSub(wakes),
      }).pipe(
        Stream.runForEach(({ id }) =>
          Effect.sync(() => {
            seen.push(id);
          })
        ),
        Effect.fork
      );
      const advance = Effect.gen(function* () {
        yield* Effect.promise(() => new Promise((done) => setTimeout(done, 0)));
        yield* TestClock.adjust("100 millis");
      });
      yield* advance;
      yield* PubSub.publish(wakes, undefined);
      yield* advance;
      for (let i = 0; i < 15; i += 1) {
        yield* PubSub.publish(wakes, undefined);
        yield* advance;
      }
      expect(seen).toEqual(["a", "b"]);
      expect(server.asked).toEqual([null, "cursor-a"]);

      yield* TestClock.adjust("6 seconds");
      yield* PubSub.publish(wakes, undefined);
      yield* advance;
      yield* Fiber.interrupt(feed);
      expect(seen).toEqual(["a", "b", "c"]);
      expect(server.asked).toEqual([null, "cursor-a", "cursor-b"]);
    }).pipe(Effect.provide(TestContext.TestContext));

    await Effect.runPromise(program);
  });

  test("a stream that keeps opening and closing backs off instead of looping", async () => {
    const program = Effect.gen(function* () {
      const server = scripted([]);
      const closing = (lastEventId: string | null) => {
        server.asked.push(lastEventId);
        return Promise.resolve(
          respond([": connected\nretry: 3000\n\n"], false)
        );
      };
      const feed = yield* noticeFeed({
        connect: closing,
        wake: Stream.never,
      }).pipe(Stream.runDrain, Effect.fork);
      for (let tick = 0; tick < 100; tick += 1) {
        yield* Effect.promise(() => new Promise((done) => setTimeout(done, 0)));
        yield* TestClock.adjust("100 millis");
      }
      yield* Fiber.interrupt(feed);
      return server.asked.length;
    }).pipe(Effect.provide(TestContext.TestContext));
    expect(await Effect.runPromise(program)).toBeLessThanOrEqual(5);
  });

  test("a shed or rate-limited stream waits out Retry-After before reconnecting", async () => {
    const shed = (status: number, seconds: number) => () =>
      new Response(null, {
        status,
        headers: { "retry-after": String(seconds) },
      });
    const program = Effect.gen(function* () {
      const server = scripted([shed(429, 10), shed(503, 5)]);
      const feed = yield* noticeFeed({
        connect: server.connect,
        wake: Stream.never,
      }).pipe(Stream.runDrain, Effect.fork);
      const reconnectsAfter = (seconds: number) =>
        Effect.gen(function* () {
          yield* Effect.promise(
            () => new Promise((done) => setTimeout(done, 0))
          );
          yield* TestClock.adjust(`${seconds} seconds`);
          yield* Effect.promise(
            () => new Promise((done) => setTimeout(done, 0))
          );
          return server.asked.length;
        });
      const counts = [
        yield* reconnectsAfter(9),
        yield* reconnectsAfter(1),
        yield* reconnectsAfter(4),
        yield* reconnectsAfter(1),
      ];
      yield* Fiber.interrupt(feed);
      return counts;
    }).pipe(Effect.provide(TestContext.TestContext));
    expect(await Effect.runPromise(program)).toEqual([1, 2, 2, 3]);
  });

  test("a silent connection is dropped and reopened", async () => {
    const program = Effect.gen(function* () {
      const server = scripted([() => respond([]), () => respond([frame("a")])]);
      const feed = yield* noticeFeed({
        connect: server.connect,
        wake: Stream.never,
      }).pipe(Stream.take(1), Stream.runCollect, Effect.fork);
      yield* TestClock.adjust("16 seconds");
      yield* TestClock.adjust("1 second");
      return ids(yield* Fiber.join(feed));
    }).pipe(Effect.provide(TestContext.TestContext));
    expect(await Effect.runPromise(program)).toEqual(["a"]);
  });
});

describe("parseSse", () => {
  test("reads id, event and multi-line data, and ignores comments", () => {
    expect(parseSse("id: 7\nevent: notice\ndata: a\ndata: b")).toEqual({
      id: "7",
      event: "notice",
      data: "a\nb",
    });
    expect(parseSse(": ping")).toBeNull();
  });
});
