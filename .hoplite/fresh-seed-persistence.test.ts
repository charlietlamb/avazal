import { expect, test } from "bun:test";
import { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { Deferred, Effect, Fiber, Option } from "effect";
import { FetchKey } from "./fetch-key";
import { makeFreshReads } from "./fresh-reads";

const ACCOUNT = ChatAccountId.make("acct");
const FILE = ExternalId.make("F1");

const run = Effect.runPromise;

test("snapshot persistence finishes before a queued deletion patch", async () => {
  const result = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<readonly string[], never>("30 seconds");
      const seed = yield* reads.prepareSeed(FILE);
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const order: string[] = [];
      const persisting = yield* Effect.fork(
        seed(
          ACCOUNT,
          ["a", "b"],
          undefined,
          Effect.gen(function* () {
            yield* Deferred.succeed(started, undefined);
            yield* Deferred.await(release);
            order.push("persisted");
          })
        )
      );
      yield* Deferred.await(started);
      const patch = yield* Effect.fork(
        reads.patch(FILE, (rows) => {
          order.push("deleted");
          return rows.filter((row) => row !== "a");
        })
      );
      yield* Effect.yieldNow();
      const pending = Option.isNone(yield* Fiber.poll(patch));
      yield* Deferred.succeed(release, undefined);
      const accepted = yield* Fiber.join(persisting);
      yield* Fiber.join(patch);
      const rows = yield* reads.read(
        new FetchKey(ACCOUNT, FILE, Effect.succeed(["unexpected"]))
      );
      return { pending, accepted, order, rows };
    })
  );
  expect(result).toEqual({
    pending: true,
    accepted: true,
    order: ["persisted", "deleted"],
    rows: ["b"],
  });
});

test("a rejected snapshot never persists durable rows", async () => {
  const result = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const seed = yield* reads.prepareSeed(FILE);
      yield* reads.patch(FILE, (row) => row);
      let persisted = false;
      const accepted = yield* seed(
        ACCOUNT,
        "stale",
        undefined,
        Effect.sync(() => {
          persisted = true;
        })
      );
      return { accepted, persisted };
    })
  );
  expect(result).toEqual({ accepted: false, persisted: false });
});

test("failed snapshot persistence releases the mutation lock", async () => {
  const result = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const seed = yield* reads.prepareSeed(FILE);
      const persisted = yield* seed(
        ACCOUNT,
        "old",
        undefined,
        Effect.die("store failed")
      ).pipe(Effect.exit);
      yield* reads.patch(FILE, () => "new");
      const rows = yield* reads.read(
        new FetchKey(ACCOUNT, FILE, Effect.succeed("unexpected"))
      );
      return { failed: persisted._tag === "Failure", rows };
    })
  );
  expect(result).toEqual({ failed: true, rows: "new" });
});
