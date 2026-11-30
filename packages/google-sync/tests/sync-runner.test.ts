import { expect } from "bun:test";
import { AuthRevoked, Transient } from "@avazal/schema/providers/errors";
import { it } from "@avazal/testing/effect-test";
import { Data, Duration, Effect, Fiber, Option, TestClock } from "effect";
import {
  type SyncFleet,
  type SyncResource,
  SyncState,
  TOKEN_REFRESH_FAILED,
  tokenVerdict,
} from "../src/domain/sync-resource";
import {
  SYNC_PAGES_PER_RUN,
  SyncRunner,
  SyncRunnerLive,
} from "../src/services/sync-runner";

class Expired extends Data.TaggedError("Expired") {}

const PAGE = 2;

interface World {
  backfilled: boolean;
  brokenAfterFirstPage: boolean;
  cursor: number | undefined;
  expired: boolean;
  failNextFetch: boolean;
  local: string[];
  log: string[];
  remote: string[];
  revoked: boolean;
  signals: string[];
  streak: { failures: number; since: Date | undefined };
  tokenBroken: boolean;
}

const world = (remote: readonly string[]): World => ({
  backfilled: false,
  brokenAfterFirstPage: false,
  cursor: undefined,
  expired: false,
  failNextFetch: false,
  local: [],
  log: [],
  remote: [...remote],
  revoked: false,
  signals: [],
  streak: { failures: 0, since: undefined },
  tokenBroken: false,
});

const page = (items: readonly string[], token: Option.Option<string>) => {
  const offset = Option.match(token, { onNone: () => 0, onSome: Number });
  const end = offset + PAGE;
  return {
    changes: items.slice(offset, end),
    next: end < items.length ? Option.some(String(end)) : Option.none(),
  };
};

const memoryResource = (
  w: World
): SyncResource<
  number,
  readonly string[],
  Transient | AuthRevoked,
  Expired
> => {
  const fetch = Effect.gen(function* () {
    if (w.failNextFetch) {
      w.failNextFetch = false;
      return yield* new Transient({ reason: "503" });
    }
    if (!w.tokenBroken) {
      return;
    }
    const now = new Date(yield* Effect.clockWith((c) => c.currentTimeMillis));
    w.streak = {
      failures: w.streak.failures + 1,
      since: w.streak.since ?? now,
    };
    return yield* tokenVerdict(
      { failures: w.streak.failures, since: w.streak.since ?? now },
      now
    ) === "Revoked"
      ? new AuthRevoked()
      : new Transient({ reason: TOKEN_REFRESH_FAILED });
  });
  const lastCursor = (next: Option.Option<string>) =>
    Option.isNone(next) ? Option.some(w.log.length) : Option.none();
  return {
    resource: "memory",
    state: Effect.sync(() => {
      if (w.revoked) {
        return Option.none();
      }
      if (w.cursor === undefined) {
        return Option.some(SyncState.NeverSynced());
      }
      return Option.some(SyncState.Live({ cursor: w.cursor }));
    }),
    incremental: (cursor, token) =>
      Effect.gen(function* () {
        yield* fetch;
        if (w.expired) {
          return yield* new Expired();
        }
        if (Option.isSome(token) && w.brokenAfterFirstPage) {
          return yield* new Transient({ reason: "503" });
        }
        const slice = page(w.log.slice(cursor), token);
        return {
          ...slice,
          size: slice.changes.length,
          cursor: Option.orElse(lastCursor(slice.next), () =>
            Option.map(slice.next, (next) => cursor + Number(next))
          ),
        };
      }),
    full: (token) =>
      Effect.gen(function* () {
        yield* fetch;
        w.expired = false;
        const slice = page(w.remote, token);
        return {
          ...slice,
          size: slice.changes.length,
          cursor: lastCursor(slice.next),
        };
      }),
    apply: ({ changes, cursor, reset }) =>
      Effect.sync(() => {
        w.local = reset ? [...changes] : [...w.local, ...changes];
        if (Option.isSome(cursor)) {
          w.cursor = cursor.value;
        }
      }),
    isCursorExpired: (error): error is Expired => error._tag === "Expired",
    watch: Effect.void,
    stopWatch: Effect.void,
    signal: (signal) =>
      Effect.sync(() => {
        w.signals.push(signal._tag);
        if (signal._tag === "Revoked") {
          w.revoked = true;
        }
      }),
  };
};

const stateOf = (w: World) =>
  Effect.map(
    memoryResource(w).state,
    Option.map((state) => state._tag)
  );

const run = it.layer(SyncRunnerLive);

run("SyncRunner", (test) => {
  test.effect("first sync pulls every item and records the cursor", () =>
    Effect.gen(function* () {
      const w = world(["a", "b", "c"]);
      yield* (yield* SyncRunner).syncNow(memoryResource(w), "push");
      expect(w.local).toEqual(["a", "b", "c"]);
      expect(w.cursor).toBe(0);
      expect(yield* stateOf(w)).toEqual(Option.some("Live"));
    })
  );

  test.effect(
    "incremental sync applies every page and advances the cursor",
    () =>
      Effect.gen(function* () {
        const w = world(["a"]);
        const runner = yield* SyncRunner;
        yield* runner.syncNow(memoryResource(w), "push");
        w.log.push("d", "e", "f");
        yield* runner.syncNow(memoryResource(w), "push");
        expect(w.local).toEqual(["a", "d", "e", "f"]);
        expect(w.cursor).toBe(3);
      })
  );

  test.effect(
    "a later page that keeps failing keeps the progress of earlier pages",
    () =>
      Effect.gen(function* () {
        const w = world(["a"]);
        const runner = yield* SyncRunner;
        yield* runner.syncNow(memoryResource(w), "push");
        w.log.push("d", "e", "f", "g", "h");
        w.brokenAfterFirstPage = true;
        const fiber = yield* Effect.fork(
          Effect.either(runner.syncNow(memoryResource(w), "push"))
        );
        yield* TestClock.adjust(Duration.minutes(1));
        yield* Fiber.join(fiber);
        expect([w.local, w.cursor]).toEqual([["a", "d", "e"], 2]);

        w.brokenAfterFirstPage = false;
        yield* runner.syncNow(memoryResource(w), "push");
        expect([w.local, w.cursor]).toEqual([
          ["a", "d", "e", "f", "g", "h"],
          5,
        ]);
      })
  );

  test.effect(
    "a long incremental sync stops at the page cap and resumes from its cursor",
    () =>
      Effect.gen(function* () {
        const w = world(["a"]);
        const runner = yield* SyncRunner;
        yield* runner.syncNow(memoryResource(w), "push");
        const changes = Array.from(
          { length: PAGE * SYNC_PAGES_PER_RUN + 3 },
          (_, index) => `c${index}`
        );
        w.log.push(...changes);
        yield* runner.syncNow(memoryResource(w), "push");
        expect(w.local).toEqual([
          "a",
          ...changes.slice(0, PAGE * SYNC_PAGES_PER_RUN),
        ]);
        expect(w.cursor).toBe(PAGE * SYNC_PAGES_PER_RUN);
        yield* runner.syncNow(memoryResource(w), "push");
        expect(w.local).toEqual(["a", ...changes]);
        expect(w.cursor).toBe(changes.length);
      })
  );

  test.effect(
    "a sync whose pages carry no cursor runs past the page cap to the end",
    () =>
      Effect.gen(function* () {
        const remote = Array.from(
          { length: PAGE * SYNC_PAGES_PER_RUN + 3 },
          (_, index) => `r${index}`
        );
        const w = world(remote);
        yield* (yield* SyncRunner).syncNow(memoryResource(w), "push");
        expect(w.local).toEqual(remote);
        expect(yield* stateOf(w)).toEqual(Option.some("Live"));
      })
  );

  test.effect("an expired cursor wipes local items and runs a full sync", () =>
    Effect.gen(function* () {
      const w = world(["a", "b"]);
      const runner = yield* SyncRunner;
      yield* runner.syncNow(memoryResource(w), "push");
      w.expired = true;
      w.remote = ["x", "y", "z"];
      yield* runner.syncNow(memoryResource(w), "push");
      expect(w.local).toEqual(["x", "y", "z"]);
      expect(yield* stateOf(w)).toEqual(Option.some("Live"));
    })
  );

  test.effect("a transient fetch failure retries on the schedule", () =>
    Effect.gen(function* () {
      const w = world(["a"]);
      w.failNextFetch = true;
      const fiber = yield* Effect.fork(
        (yield* SyncRunner).syncNow(memoryResource(w), "push")
      );
      yield* TestClock.adjust(Duration.seconds(5));
      yield* Fiber.join(fiber);
      expect(w.local).toEqual(["a"]);
      expect(w.signals).toEqual(["Succeeded"]);
    })
  );

  test.effect("three token failures revoke the resource", () =>
    Effect.gen(function* () {
      const w = world(["a"]);
      const runner = yield* SyncRunner;
      yield* runner.syncNow(memoryResource(w), "push");
      w.tokenBroken = true;
      w.signals = [];
      for (const _ of [1, 2, 3]) {
        yield* Effect.either(runner.syncNow(memoryResource(w), "push"));
        yield* TestClock.adjust(Duration.minutes(8));
      }
      expect(w.signals).toEqual(["Failed", "Failed", "Revoked"]);
      expect(yield* stateOf(w)).toEqual(Option.none());
    })
  );

  test.effect("renewDue renews only watches inside the renewal window", () =>
    Effect.gen(function* () {
      const now = yield* Effect.clockWith((c) => c.currentTimeMillis);
      const expiries = new Map([
        ["soon", now + Duration.toMillis(Duration.minutes(10))],
        ["later", now + Duration.toMillis(Duration.days(3))],
      ]);
      const renewed: string[] = [];
      const fleet: SyncFleet<string, never> = {
        resource: "memory",
        watchesDueBefore: (before) =>
          Effect.succeed(
            [...expiries]
              .filter(([, at]) => at < before.getTime())
              .map(([k]) => k)
          ),
        renew: (key) => Effect.sync(() => renewed.push(key)),
        syncable: () => Effect.succeed([]),
        stalledBackfills: () => Effect.succeed([]),
        sync: () => Effect.void,
        backfill: () => Effect.void,
      };
      expect(yield* (yield* SyncRunner).renewDue(fleet)).toBe(1);
      expect(renewed).toEqual(["soon"]);
    })
  );

  test.effect(
    "sweepStale syncs live resources and restarts stalled backfills",
    () =>
      Effect.gen(function* () {
        const queued: string[] = [];
        const fleet: SyncFleet<string, never> = {
          resource: "memory",
          watchesDueBefore: () => Effect.succeed([]),
          renew: () => Effect.void,
          syncable: () => Effect.succeed(["live"]),
          stalledBackfills: () => Effect.succeed(["stuck"]),
          sync: (key) => Effect.sync(() => queued.push(`sync:${key}`)),
          backfill: (key) => Effect.sync(() => queued.push(`backfill:${key}`)),
        };
        expect(yield* (yield* SyncRunner).sweepStale(fleet)).toBe(2);
        expect(queued).toEqual(["sync:live", "backfill:stuck"]);
      })
  );
});
