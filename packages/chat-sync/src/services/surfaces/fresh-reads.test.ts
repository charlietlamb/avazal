import { expect, test } from "bun:test";
import type { ChatAccountId, ExternalId } from "@avazal/schema/chat/ids";
import { Deferred, Effect, Fiber, TestClock, TestContext } from "effect";
import { FetchKey } from "./fetch-key";
import { makeFreshReads } from "./fresh-reads";

const ACCOUNT = "acct" as ChatAccountId;
const FILE = "F1" as ExternalId;

const run = <A>(effect: Effect.Effect<A>) =>
  Effect.runPromise(effect.pipe(Effect.provide(TestContext.TestContext)));

const counting = () => {
  let reads = 0;
  const key = (value: string) =>
    new FetchKey(
      ACCOUNT,
      FILE,
      Effect.sync(() => {
        reads += 1;
        return value;
      })
    );
  return { key, reads: () => reads };
};

test("concurrent reads share one fetch and later reads hit the cache", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      let fetches = 0;
      const gate = yield* Deferred.make<void>();
      const key = new FetchKey(
        ACCOUNT,
        FILE,
        Effect.zipRight(
          Deferred.await(gate),
          Effect.sync(() => {
            fetches += 1;
            return "rows";
          })
        )
      );
      const both = yield* Effect.fork(
        Effect.all([reads.read(key), reads.read(key)], { concurrency: 2 })
      );
      yield* Effect.yieldNow();
      yield* Deferred.succeed(gate, undefined);
      const values = yield* Fiber.join(both);
      const cached = yield* reads.read(key);
      return { values, cached, fetches };
    })
  );
  expect(outcome.values).toEqual(["rows", "rows"]);
  expect(outcome.cached).toBe("rows");
  expect(outcome.fetches).toBe(1);
});

test("an entry refetches once its time to live has passed", async () => {
  const source = counting();
  const values = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      const first = yield* reads.read(source.key("old"));
      yield* TestClock.adjust("29 seconds");
      const cached = yield* reads.read(source.key("new"));
      yield* TestClock.adjust("2 seconds");
      const refreshed = yield* reads.read(source.key("new"));
      return [first, cached, refreshed];
    })
  );
  expect(values).toEqual(["old", "old", "new"]);
  expect(source.reads()).toBe(2);
});

test("a patch updates the cached value without refetching", async () => {
  const source = counting();
  const value = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      yield* reads.read(source.key("a"));
      yield* reads.patch(FILE, (current) => `${current}+b`);
      return yield* reads.read(source.key("unused"));
    })
  );
  expect(value).toBe("a+b");
  expect(source.reads()).toBe(1);
});

test("a read that started before a write never overwrites it", async () => {
  const value = await run(
    Effect.gen(function* () {
      const reads = yield* makeFreshReads<string, never>("30 seconds");
      yield* reads.read(new FetchKey(ACCOUNT, FILE, Effect.succeed("a")));
      yield* TestClock.adjust("31 seconds");
      const started = yield* Deferred.make<void>();
      const gate = yield* Deferred.make<void>();
      const slow = yield* Effect.fork(
        reads.read(
          new FetchKey(
            ACCOUNT,
            FILE,
            Deferred.succeed(started, undefined).pipe(
              Effect.zipRight(Deferred.await(gate)),
              Effect.as("stale")
            )
          )
        )
      );
      yield* Deferred.await(started);
      yield* reads.forget(FILE);
      yield* Deferred.succeed(gate, undefined);
      yield* Fiber.join(slow);
      return yield* reads.read(
        new FetchKey(ACCOUNT, FILE, Effect.succeed("fresh"))
      );
    })
  );
  expect(value).toBe("fresh");
});

test("forget drops every account's copy of a file", async () => {
  const source = counting();
  const reads = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("a"));
      yield* cache.forget(FILE);
      yield* cache.read(source.key("b"));
      return source.reads();
    })
  );
  expect(reads).toBe(2);
});

test("forgetAll drops every cached file", async () => {
  const source = counting();
  const reads = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("a"));
      yield* cache.forgetAll;
      yield* cache.read(source.key("b"));
      return source.reads();
    })
  );
  expect(reads).toBe(2);
});

test("a fresh read skips the cached copy and replaces it", async () => {
  const source = counting();
  const values = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("a"));
      const fresh = yield* cache.read(source.key("b"), true);
      const cached = yield* cache.read(source.key("c"));
      return [fresh, cached];
    })
  );
  expect(values).toEqual(["b", "b"]);
  expect(source.reads()).toBe(2);
});

const EDITOR = "U1" as ExternalId;

test("the echo of the viewer's own patch keeps the patched copy", async () => {
  const source = counting();
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("a"));
      yield* cache.patch(FILE, (value) => `${value}+b`, EDITOR);
      yield* cache.changed(FILE, EDITOR);
      const echoed = yield* cache.read(source.key("unused"));
      yield* cache.changed(FILE, "U2" as ExternalId);
      const elsewhere = yield* cache.read(source.key("c"));
      return { echoed, elsewhere, reads: source.reads() };
    })
  );
  expect(outcome).toEqual({ echoed: "a+b", elsewhere: "c", reads: 2 });
});

test("a fresh read right after the viewer's own write reuses the patched copy", async () => {
  const source = counting();
  const values = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("a"));
      yield* cache.patch(FILE, (value) => `${value}+b`, EDITOR);
      const patched = yield* cache.read(source.key("unused"), true);
      yield* TestClock.adjust("4 seconds");
      const refreshed = yield* cache.read(source.key("c"), true);
      return [patched, refreshed];
    })
  );
  expect(values).toEqual(["a+b", "c"]);
  expect(source.reads()).toBe(2);
});

test("a change long after the viewer's patch refetches", async () => {
  const source = counting();
  const value = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("a"));
      yield* cache.patch(FILE, (current) => `${current}+b`, EDITOR);
      yield* TestClock.adjust("11 seconds");
      yield* cache.changed(FILE, EDITOR);
      return yield* cache.read(source.key("c"));
    })
  );
  expect(value).toBe("c");
});

test("a snapshot captured before deletion cannot restore the deleted row", async () => {
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<readonly string[], never>(
        "30 seconds"
      );
      yield* cache.read(
        new FetchKey(ACCOUNT, FILE, Effect.succeed(["a", "b"]))
      );
      const started = yield* Deferred.make<void>();
      const gate = yield* Deferred.make<void>();
      const snapshot = yield* Effect.fork(
        Effect.gen(function* () {
          const seed = yield* cache.prepareSeed(FILE);
          yield* Deferred.succeed(started, undefined);
          const rows = yield* Deferred.await(gate).pipe(Effect.as(["a", "b"]));
          return yield* seed(ACCOUNT, rows, EDITOR);
        })
      );
      yield* Deferred.await(started);
      yield* cache.patch(
        FILE,
        (rows) => rows.filter((id) => id !== "a"),
        EDITOR
      );
      yield* Deferred.succeed(gate, undefined);
      const accepted = yield* Fiber.join(snapshot);
      const rows = yield* cache.read(
        new FetchKey(ACCOUNT, FILE, Effect.dieMessage("unexpected fetch")),
        true
      );
      return { accepted, rows };
    })
  );
  expect(outcome).toEqual({ accepted: false, rows: ["b"] });
});

test("an accepted snapshot warms fresh reads and preserves its own change echo", async () => {
  const source = counting();
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      const seed = yield* cache.prepareSeed(FILE);
      const accepted = yield* seed(ACCOUNT, "snapshot", EDITOR);
      yield* cache.changed(FILE, EDITOR);
      const value = yield* cache.read(source.key("unused"), true);
      return { accepted, value };
    })
  );
  expect(outcome).toEqual({ accepted: true, value: "snapshot" });
  expect(source.reads()).toBe(0);
});

test.each([
  "forget",
  "forgetAll",
] as const)("%s rejects an older prepared snapshot", async (invalidation) => {
  const source = counting();
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      yield* cache.read(source.key("old"));
      const seed = yield* cache.prepareSeed(FILE);
      const invalidate =
        invalidation === "forget" ? cache.forget(FILE) : cache.forgetAll;
      yield* invalidate;
      const accepted = yield* seed(ACCOUNT, "stale snapshot", EDITOR);
      const value = yield* cache.read(source.key("fresh"), true);
      return { accepted, value };
    })
  );
  expect(outcome).toEqual({ accepted: false, value: "fresh" });
  expect(source.reads()).toBe(2);
});

test("a newer accepted snapshot prevents an older snapshot from replacing it", async () => {
  const source = counting();
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      const older = yield* cache.prepareSeed(FILE);
      const newer = yield* cache.prepareSeed(FILE);
      const accepted = yield* newer(ACCOUNT, "newer", EDITOR);
      const stale = yield* older(ACCOUNT, "older", EDITOR);
      const value = yield* cache.read(source.key("unused"), true);
      return { accepted, stale, value };
    })
  );
  expect(outcome).toEqual({ accepted: true, stale: false, value: "newer" });
  expect(source.reads()).toBe(0);
});

test("a mutation to another file does not reject a prepared snapshot", async () => {
  const source = counting();
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      const seed = yield* cache.prepareSeed(FILE);
      yield* cache.patch("F2" as ExternalId, () => "other", EDITOR);
      const accepted = yield* seed(ACCOUNT, "snapshot", EDITOR);
      const value = yield* cache.read(source.key("unused"), true);
      return { accepted, value };
    })
  );
  expect(outcome).toEqual({ accepted: true, value: "snapshot" });
  expect(source.reads()).toBe(0);
});

test("a rejected snapshot does not prevent a post-mutation snapshot from seeding", async () => {
  const source = counting();
  const outcome = await run(
    Effect.gen(function* () {
      const cache = yield* makeFreshReads<string, never>("30 seconds");
      const stale = yield* cache.prepareSeed(FILE);
      yield* cache.patch(FILE, () => "patched", EDITOR);
      const fresh = yield* cache.prepareSeed(FILE);
      const rejected = yield* stale(ACCOUNT, "stale", EDITOR);
      const accepted = yield* fresh(ACCOUNT, "fresh", EDITOR);
      const value = yield* cache.read(source.key("unused"), true);
      return { rejected, accepted, value };
    })
  );
  expect(outcome).toEqual({ rejected: false, accepted: true, value: "fresh" });
  expect(source.reads()).toBe(0);
});
