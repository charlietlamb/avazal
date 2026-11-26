import { expect, test } from "bun:test";
import { RateLimited, Transient } from "@avazal/schema/providers/errors";
import { TaskComments, TaskCommentThread } from "@avazal/schema/tasks/comments";
import {
  Duration,
  Effect,
  Either,
  Option,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import { makeTaskCommentContinuations } from "../../src/provider/reads/task-comment-continuations";
import { MessagePage } from "../../src/schemas/responses";
import fixture from "../fixtures/list-record-comments.json";

const decode = Schema.decodeUnknownSync(MessagePage);
const first = decode({
  messages: fixture.messages,
  response_metadata: { next_cursor: "slack-next" },
});
const last = decode({ messages: [fixture.messages[1]] });
const root = fixture.messages[0].ts;
const cursorOf = (page: { readonly next: Option.Option<string> }) =>
  Option.getOrThrow(page.next);
const run = (program: Effect.Effect<void, unknown>) =>
  Effect.runPromise(program.pipe(Effect.provide(TestContext.TestContext)));

test("continuations are opaque, scoped, expiring, and reject malformed cursors without a provider call", () =>
  run(
    Effect.gen(function* () {
      const pages = yield* makeTaskCommentContinuations;
      let calls = 0;
      const read = () => {
        calls++;
        return Effect.succeed(first);
      };
      const initial = yield* pages("account/workspace/task", root, read);
      const cursor = cursorOf(initial);
      for (const scope of ["other-account", "other-workspace", "other-task"]) {
        const result = yield* Effect.either(pages(scope, root, read, cursor));
        expect(Either.isLeft(result)).toBe(true);
      }
      expect(
        Either.isLeft(
          yield* Effect.either(
            pages("account/workspace/task", root, read, "invalid")
          )
        )
      ).toBe(true);
      yield* TestClock.adjust("16 minutes");
      expect(
        Either.isLeft(
          yield* Effect.either(
            pages("account/workspace/task", root, read, cursor)
          )
        )
      ).toBe(true);
      expect(calls).toBe(1);
    })
  ));

test("numeric older ranges survive forward hydration; terminal pages retain the actual root", () =>
  run(
    Effect.gen(function* () {
      const pages = yield* makeTaskCommentContinuations;
      const requests: (readonly [string | undefined, string | undefined])[] =
        [];
      const read = (cursor?: string, before?: string) => {
        requests.push([cursor, before]);
        return Effect.succeed(cursor === undefined ? first : last);
      };
      const initial = yield* pages("scope", root, read, "1799999999.000000");
      yield* TestClock.adjust("60 seconds");
      const terminal = yield* pages("scope", root, read, cursorOf(initial));
      expect(requests).toEqual([
        [undefined, "1799999999.000000"],
        ["slack-next", "1799999999.000000"],
      ]);
      expect(terminal.messages.map((message) => message.ts)).toEqual([
        root,
        fixture.messages[1].ts,
      ]);
      expect(Option.isNone(terminal.next)).toBe(true);
      expect(terminal.continuation).toBeUndefined();
    })
  ));

test("a continuation rate limit stays an error, retains loaded data, gates requests by Retry-After and permits retry", () =>
  run(
    Effect.gen(function* () {
      const pages = yield* makeTaskCommentContinuations;
      let calls = 0;
      let limited = true;
      const read = (cursor?: string) => {
        calls++;
        if (cursor === undefined) {
          return Effect.succeed(first);
        }
        return limited
          ? Effect.fail(new RateLimited({ retryAfter: Duration.seconds(90) }))
          : Effect.succeed(last);
      };
      const initial = yield* pages("scope", root, read);
      const cursor = cursorOf(initial);
      yield* TestClock.adjust("60 seconds");
      const failure = yield* Effect.either(pages("scope", root, read, cursor));
      expect(Either.isLeft(failure) ? failure.left._tag : "success").toBe(
        "RateLimited"
      );
      const retained = yield* pages("scope", root, read, cursor);
      expect(retained.messages).toEqual(initial.messages);
      expect(retained.continuation?.availableAt.getTime()).toBe(150_000);
      expect(calls).toBe(2);
      limited = false;
      yield* TestClock.adjust("90 seconds");
      const retried = yield* pages("scope", root, read, cursor);
      expect(Option.isNone(retried.next)).toBe(true);
      expect(calls).toBe(3);
    })
  ));

test("invalid Slack cursors require refresh without repeatedly hitting Slack", () =>
  run(
    Effect.gen(function* () {
      const pages = yield* makeTaskCommentContinuations;
      let calls = 0;
      const read = (cursor?: string) => {
        calls++;
        return cursor === undefined
          ? Effect.succeed(first)
          : Effect.fail(
              new Transient({
                reason: "slack conversations.replies invalid_cursor",
              })
            );
      };
      const initial = yield* pages("scope", root, read);
      yield* TestClock.adjust("60 seconds");
      const cursor = cursorOf(initial);
      expect(
        Either.isLeft(yield* Effect.either(pages("scope", root, read, cursor)))
      ).toBe(true);
      expect(
        Either.isLeft(yield* Effect.either(pages("scope", root, read, cursor)))
      ).toBe(true);
      expect(calls).toBe(2);
    })
  ));

for (const messages of [[], [fixture.messages[0]]]) {
  test(`a terminal ${messages.length === 0 ? "empty" : "root-only"} page has no continuation`, () =>
    run(
      Effect.gen(function* () {
        const pages = yield* makeTaskCommentContinuations;
        const result = yield* pages("scope", root, () =>
          Effect.succeed(decode({ messages }))
        );
        expect(Option.isNone(result.next)).toBe(true);
        expect(result.continuation).toBeUndefined();
      })
    ));
}

test("concurrent cold pages coalesce and transient failures are not cached", () =>
  run(
    Effect.gen(function* () {
      const pages = yield* makeTaskCommentContinuations;
      let calls = 0;
      let failing = true;
      const read = () =>
        Effect.gen(function* () {
          calls++;
          yield* Effect.yieldNow();
          return failing
            ? yield* new Transient({ reason: "network interrupted" })
            : first;
        });
      const failed = yield* Effect.all(
        [
          Effect.either(pages("scope", root, read)),
          Effect.either(pages("scope", root, read)),
        ],
        { concurrency: "unbounded" }
      );
      expect(failed.every(Either.isLeft)).toBe(true);
      expect(calls).toBe(1);
      failing = false;
      const results = yield* Effect.all(
        [pages("scope", root, read), pages("scope", root, read)],
        { concurrency: "unbounded" }
      );
      expect(results[0]).toEqual(results[1]);
      expect(calls).toBe(2);
    })
  ));

const roundTrip = <A, I>(schema: Schema.Schema<A, I>) => {
  test("continuation dates round-trip through the shared wire schema", () => {
    const wire = {
      messages: [],
      members: [],
      hasMore: true,
      nextCursor: "comments:opaque",
      continuation: {
        direction: "newer",
        availableAt: "2026-11-23T14:00:00.000Z",
      },
    };
    const decoded = Schema.decodeUnknownSync(schema)(wire);
    expect(decoded).toMatchObject({
      continuation: { availableAt: new Date(wire.continuation.availableAt) },
    });
    expect(Schema.encodeSync(schema)(decoded)).toMatchObject({
      continuation: wire.continuation,
    });
  });
};

roundTrip(TaskComments);
roundTrip(TaskCommentThread);
