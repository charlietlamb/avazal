import { expect, test } from "bun:test";
import { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { Deferred, Effect, Fiber, Option } from "effect";
import { FetchKey } from "./fetch-key";
import { makeFreshReads } from "./fresh-reads";

const ACCOUNT = ChatAccountId.make("chac_locks");
const FIRST = ExternalId.make("F1");
const SECOND = ExternalId.make("F2");

const stalled = (
  reads: Effect.Effect.Success<ReturnType<typeof makeFreshReads<string, never>>>
) =>
  Effect.gen(function* () {
    const seed = yield* reads.prepareSeed(FIRST);
    const started = yield* Deferred.make<void>();
    const release = yield* Deferred.make<void>();
    const fiber = yield* Effect.fork(
      seed(
        ACCOUNT,
        "first",
        undefined,
        Deferred.succeed(started, undefined).pipe(
          Effect.zipRight(Deferred.await(release))
        )
      )
    );
    yield* Deferred.await(started);
    return { fiber, release };
  });

test("an unrelated file can read, patch and persist while another durable write is stalled", async () => {
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const first = yield* stalled(reads);
      let persisted = false;
      const other = yield* Effect.fork(
        Effect.gen(function* () {
          const value = yield* reads.read(
            new FetchKey(ACCOUNT, SECOND, Effect.succeed("second"))
          );
          yield* reads.patch(SECOND, (row) => `${row}+patch`);
          const seed = yield* reads.prepareSeed(SECOND);
          const accepted = yield* seed(
            ACCOUNT,
            "new second",
            undefined,
            Effect.sync(() => {
              persisted = true;
            })
          );
          return { value, accepted };
        })
      );
      yield* Effect.yieldNow();
      const finished = Option.isSome(
        yield* Fiber.join(other).pipe(Effect.timeoutOption("1 second"))
      );
      yield* Deferred.succeed(first.release, undefined);
      yield* Fiber.join(first.fiber);
      const second = yield* Fiber.join(other);
      return { finished, persisted, ...second };
    })
  );
  expect(result).toEqual({
    finished: true,
    persisted: true,
    value: "second",
    accepted: true,
  });
});

test("forgetAll waits for accepted persistence then rejects older seeds on every file", async () => {
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const old = yield* reads.prepareSeed(SECOND);
      const first = yield* stalled(reads);
      const invalidation = yield* Effect.fork(reads.forgetAll);
      yield* Effect.yieldNow();
      const pending = Option.isNone(yield* Fiber.poll(invalidation));
      const newcomer = yield* Effect.fork(
        reads.prepareSeed(ExternalId.make("F3"))
      );
      yield* Effect.yieldNow();
      const coordinated = Option.isNone(yield* Fiber.poll(newcomer));
      yield* Deferred.succeed(first.release, undefined);
      yield* Fiber.join(first.fiber);
      yield* Fiber.join(invalidation);
      const fresh = yield* Fiber.join(newcomer);
      const rejected = yield* old(ACCOUNT, "old second", undefined);
      const accepted = yield* fresh(ACCOUNT, "third", undefined);
      const value = yield* reads.read(
        new FetchKey(ACCOUNT, FIRST, Effect.succeed("refetched"))
      );
      return { pending, coordinated, rejected, accepted, value };
    })
  );
  expect(result).toEqual({
    pending: true,
    coordinated: true,
    rejected: false,
    accepted: true,
    value: "refetched",
  });
});

test("cancelling forgetAll releases acquired file permits and the coordination gate", async () => {
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const first = yield* stalled(reads);
      yield* reads.prepareSeed(SECOND);
      const invalidation = yield* Effect.fork(reads.forgetAll);
      yield* Effect.yieldNow();
      const exit = yield* Fiber.interrupt(invalidation);
      const second = yield* Effect.fork(reads.prepareSeed(SECOND));
      yield* Effect.yieldNow();
      const progressed = Option.isSome(
        yield* Fiber.join(second).pipe(Effect.timeoutOption("1 second"))
      );
      yield* Deferred.succeed(first.release, undefined);
      yield* Fiber.join(first.fiber);
      const seed = yield* Fiber.join(second);
      const accepted = yield* seed(ACCOUNT, "second", undefined);
      return { interrupted: exit._tag === "Failure", progressed, accepted };
    })
  );
  expect(result).toEqual({
    interrupted: true,
    progressed: true,
    accepted: true,
  });
});
