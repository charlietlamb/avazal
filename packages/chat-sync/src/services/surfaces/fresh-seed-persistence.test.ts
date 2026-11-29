import { expect, test } from "bun:test";
import { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { Deferred, Effect, Fiber, Option } from "effect";
import { FetchKey } from "./fetch-key";
import { makeFreshReads } from "./fresh-reads";

const ACCOUNT = ChatAccountId.make("chac_test");
const FILE = ExternalId.make("F1");

const run = Effect.runPromise;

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

test("failed snapshot persistence invalidates its cache and releases the mutation lock", async () => {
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
  expect(result).toEqual({ failed: true, rows: "unexpected" });
});

test("snapshot persistence cannot overwrite a newer durable deletion or its events", async () => {
  const result = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<readonly string[], never>(
        "30 seconds"
      );
      const older = yield* reads.prepareSeed(FILE);
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let durable: readonly string[] = ["b"];
      const events: string[] = [];
      const first = yield* Effect.fork(
        older(
          ACCOUNT,
          ["a", "b"],
          undefined,
          Effect.gen(function* () {
            yield* Deferred.succeed(started, undefined);
            yield* Deferred.await(release);
            if (!durable.includes("a")) {
              events.push("added:a");
            }
            durable = ["a", "b"];
          })
        )
      );
      yield* Deferred.await(started);
      const deletion = yield* Effect.fork(
        Effect.gen(function* () {
          yield* reads.patch(FILE, (rows) => rows.filter((row) => row !== "a"));
          const newer = yield* reads.prepareSeed(FILE);
          return yield* newer(
            ACCOUNT,
            ["b"],
            undefined,
            Effect.sync(() => {
              if (durable.includes("a")) {
                events.push("removed:a");
              }
              durable = ["b"];
            })
          );
        })
      );
      yield* Effect.yieldNow();
      const pending = Option.isNone(yield* Fiber.poll(deletion));
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(first);
      const accepted = yield* Fiber.join(deletion);
      return { pending, accepted, durable, events };
    })
  );
  expect(result).toEqual({
    pending: true,
    accepted: true,
    durable: ["b"],
    events: ["added:a", "removed:a"],
  });
});

test("interruption waits for an outstanding durable transaction before releasing the lock", async () => {
  const result = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const seed = yield* reads.prepareSeed(FILE);
      const started = yield* Deferred.make<void>();
      let settle: () => void = () => undefined;
      const transaction = new Promise<void>((resolve) => {
        settle = resolve;
      });
      const order: string[] = [];
      const snapshot = yield* Effect.fork(
        seed(
          ACCOUNT,
          "a",
          undefined,
          Deferred.succeed(started, undefined).pipe(
            Effect.zipRight(Effect.promise(() => transaction)),
            Effect.tap(() =>
              Effect.sync(() => {
                order.push("persisted");
              })
            )
          )
        )
      );
      yield* Deferred.await(started);
      yield* Fiber.interruptFork(snapshot);
      const patch = yield* Effect.fork(
        reads.patch(FILE, () => {
          order.push("patched");
          return "b";
        })
      );
      yield* Effect.yieldNow();
      const pending = Option.isNone(yield* Fiber.poll(patch));
      yield* Effect.sync(settle);
      const exit = yield* Fiber.await(snapshot);
      yield* Fiber.join(patch);
      return { pending, interrupted: exit._tag === "Failure", order };
    })
  );
  expect(result).toEqual({
    pending: true,
    interrupted: true,
    order: ["persisted", "patched"],
  });
});

test("a failed persistence allows a later snapshot to recover", async () => {
  const result = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const seed = yield* reads.prepareSeed(FILE);
      yield* seed(ACCOUNT, "old", undefined, Effect.die("store failed")).pipe(
        Effect.exit
      );
      const next = yield* reads.prepareSeed(FILE);
      let persisted = false;
      const accepted = yield* next(
        ACCOUNT,
        "new",
        undefined,
        Effect.sync(() => {
          persisted = true;
        })
      );
      const rows = yield* reads.read(
        new FetchKey(ACCOUNT, FILE, Effect.succeed("unexpected"))
      );
      return { accepted, persisted, rows };
    })
  );
  expect(result).toEqual({ accepted: true, persisted: true, rows: "new" });
});
