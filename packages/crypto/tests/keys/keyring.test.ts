import { describe, expect, test } from "bun:test";
import { Duration, Effect, Layer, TestClock, TestContext } from "effect";
import { DataKeyStore } from "../../src/keys/data-keys/data-key-store";
import { MemoryDataKeyStoreLive } from "../../src/keys/data-keys/memory-data-key-store";
import { FLUSH_SEALS_AT, Keyring, KeyringLive } from "../../src/keys/keyring";
import { MemoryKeyProviderLive } from "../../src/keys/memory-key-provider";
import { orgScope } from "../../src/scopes/scope";
import { sealBytes } from "../../src/scopes/scope-keys";
import { ROTATE_AFTER_SEALS } from "../../src/sealing/seal-accounting";

const Live = KeyringLive.pipe(
  Layer.provideMerge(Layer.merge(MemoryDataKeyStoreLive, MemoryKeyProviderLive))
);

const run = <A, E>(effect: Effect.Effect<A, E, Keyring | DataKeyStore>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(Live),
      Effect.scoped,
      Effect.provide(TestContext.TestContext)
    )
  );

const SCOPE = orgScope("org_one");

const ReserveDiesOnce = Layer.effect(
  DataKeyStore,
  Effect.map(DataKeyStore, (store) => {
    let calls = 0;
    return DataKeyStore.of({
      ...store,
      reserveSeals: (id, count) => {
        calls += 1;
        return calls === 1
          ? Effect.die(new Error("connection reset"))
          : store.reserveSeals(id, count);
      },
    });
  })
).pipe(Layer.provide(MemoryDataKeyStoreLive));

const runWithFlakyStore = <A, E>(
  effect: Effect.Effect<A, E, Keyring | DataKeyStore>
) =>
  Effect.runPromise(
    effect.pipe(
      Effect.provide(
        KeyringLive.pipe(
          Layer.provideMerge(
            Layer.merge(ReserveDiesOnce, MemoryKeyProviderLive)
          )
        )
      ),
      Effect.scoped,
      Effect.provide(TestContext.TestContext)
    )
  );

describe("keyring", () => {
  test("concurrent callers share one load and one key", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const all = yield* Effect.all(
          Array.from({ length: 20 }, () => keyring.forScope(SCOPE)),
          { concurrency: "unbounded" }
        );
        const rows = yield* (yield* DataKeyStore).scopeKeys(SCOPE);
        return {
          ids: new Set(all.map((keys) => keys.current.id)).size,
          rows: rows.length,
        };
      })
    );
    expect(result).toEqual({ ids: 1, rows: 1 });
  });

  test("cached keys expire after 15 minutes and are wiped after a grace period", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const first = yield* keyring.forScope(SCOPE);
        const again = yield* keyring.forScope(SCOPE);
        yield* TestClock.adjust(Duration.minutes(16));
        const fresh = yield* keyring.forScope(SCOPE);
        const liveDuringGrace = first.current.state.live;
        yield* TestClock.adjust(Duration.minutes(3));
        return {
          cached: again === first,
          reloaded: fresh !== first,
          sameKey: fresh.current.id === first.current.id,
          liveDuringGrace,
          wipedAfterGrace: first.current.state.live,
          freshLive: fresh.current.state.live,
        };
      })
    );
    expect(result).toEqual({
      cached: true,
      reloaded: true,
      sameKey: true,
      liveDuringGrace: true,
      wipedAfterGrace: false,
      freshLive: true,
    });
  });

  test("a wiped key refuses to seal instead of sealing with zeros", async () => {
    const error = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const keys = yield* keyring.forScope(SCOPE);
        yield* keyring.destroy(SCOPE);
        return Effect.runSync(
          Effect.flip(
            Effect.try({
              try: () => sealBytes(keys, "a", Buffer.from("x")),
              catch: (cause) => cause,
            })
          )
        );
      })
    );
    expect(error).toMatchObject({ _tag: "SealError" });
  });

  test("reads reserve nothing; seals are counted, flushed and rotate the key past the nonce budget", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const store = yield* DataKeyStore;
        let keys = yield* keyring.forScope(SCOPE);
        for (let read = 0; read < 5; read += 1) {
          yield* TestClock.adjust(Duration.minutes(16));
          keys = yield* keyring.forScope(SCOPE);
        }
        const [afterReads] = yield* store.scopeKeys(SCOPE);
        for (let index = 0; index < FLUSH_SEALS_AT; index += 1) {
          sealBytes(keys, "a", Buffer.from("x"));
        }
        const flushed = yield* keyring.forScope(SCOPE);
        const [afterSeals] = yield* store.scopeKeys(SCOPE);
        yield* store.reserveSeals(keys.current.id, ROTATE_AFTER_SEALS);
        sealBytes(flushed, "a", Buffer.from("x"));
        flushed.seals.pending = FLUSH_SEALS_AT;
        const rotated = yield* keyring.forScope(SCOPE);
        const rows = yield* store.scopeKeys(SCOPE);
        return {
          reservedAfterReads: afterReads?.sealsReserved,
          reservedAfterSeals: afterSeals?.sealsReserved,
          pendingAfterFlush:
            flushed.seals.pending === FLUSH_SEALS_AT
              ? 0
              : flushed.seals.pending,
          rotated: rotated.current.id !== keys.current.id,
          versions: rows.map((each) => [each.version, each.retiredAt !== null]),
        };
      })
    );
    expect(result).toEqual({
      reservedAfterReads: 0,
      reservedAfterSeals: FLUSH_SEALS_AT,
      pendingAfterFlush: 0,
      rotated: true,
      versions: [
        [1, true],
        [2, false],
      ],
    });
  });

  test("a destroyed scope refuses a new key until it is created again", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const first = yield* keyring.forScope(SCOPE);
        yield* keyring.destroy(SCOPE);
        const refused = yield* Effect.flip(keyring.forScope(SCOPE));
        const created = yield* keyring.create(SCOPE);
        const again = yield* keyring.forScope(SCOPE);
        return {
          refused: refused._tag,
          fresh: created.current.id !== first.current.id,
          stable: again.current.id === created.current.id,
          remembersDestroyed: again.destroyed.has(first.current.id),
        };
      })
    );
    expect(result).toEqual({
      refused: "KeyDestroyed",
      fresh: true,
      stable: true,
      remembersDestroyed: true,
    });
  });

  test("keyById opens retired keys and reports destroyed ones", async () => {
    const result = await run(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const first = yield* keyring.forScope(SCOPE);
        yield* keyring.rotate(SCOPE);
        const retired = yield* keyring.keyById(first.current.id);
        yield* keyring.destroyKey(first.current.id);
        const error = yield* Effect.flip(keyring.keyById(first.current.id));
        return { retired: retired.id === first.current.id, error: error._tag };
      })
    );
    expect(result).toEqual({ retired: true, error: "KeyDestroyed" });
  });

  test("the sweep keeps flushing and wiping after a seal flush dies", async () => {
    const result = await runWithFlakyStore(
      Effect.gen(function* () {
        const keyring = yield* Keyring;
        const store = yield* DataKeyStore;
        const first = yield* keyring.forScope(SCOPE);
        sealBytes(first, "a", Buffer.from("x"));
        yield* TestClock.adjust(Duration.minutes(1));
        sealBytes(first, "a", Buffer.from("x"));
        yield* TestClock.adjust(Duration.minutes(1));
        const [row] = yield* store.scopeKeys(SCOPE);
        yield* TestClock.adjust(Duration.minutes(20));
        return {
          reservedAfterRetry: row?.sealsReserved,
          wiped: !first.current.state.live,
        };
      })
    );
    expect(result).toEqual({ reservedAfterRetry: 1, wiped: true });
  });
});
