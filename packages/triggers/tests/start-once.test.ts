import { describe, expect, test } from "bun:test";
import { Data, Effect, HashSet, Option, Ref } from "effect";
import { startOnce } from "../src/runs/start-once";

class InsertFailed extends Data.TaggedError("InsertFailed") {}
class Busy extends Data.TaggedError("Busy") {}

const harness = Effect.gen(function* () {
  const reservations = yield* Ref.make(new Map<string, string>());
  const runs = yield* Ref.make(HashSet.empty<string>());
  const started = yield* Ref.make(0);
  const failNextInsert = yield* Ref.make(false);

  const launch = (request: string) =>
    startOnce({
      holdReservation: true,
      reserve: Ref.modify(reservations, (held) => {
        const id = held.get(request) ?? `run-${held.size + 1}`;
        return [id, new Map(held).set(request, id)];
      }),
      insert: (id: string) =>
        Effect.flatMap(Ref.getAndSet(failNextInsert, false), (fails) =>
          fails
            ? Effect.fail(new InsertFailed())
            : Ref.modify(
                runs,
                (existing): readonly [boolean, HashSet.HashSet<string>] =>
                  HashSet.has(existing, id)
                    ? [false, existing]
                    : [true, HashSet.add(existing, id)]
              )
        ).pipe(
          Effect.map((created) => (created ? Option.some(id) : Option.none()))
        ),
      replay: (id) => Effect.succeed({ id, replayed: true }),
      start: (id) =>
        Ref.update(started, (n) => n + 1).pipe(
          Effect.as({ id, replayed: false })
        ),
    });

  const counts = Effect.all({
    reservations: Effect.map(Ref.get(reservations), (held) => held.size),
    runs: Effect.map(Ref.get(runs), HashSet.size),
    started: Ref.get(started),
  });

  return { counts, failNextInsert, launch };
});

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);

describe("startOnce", () => {
  test("parallel starts of one request make one run and replay it for the rest", () =>
    run(
      Effect.gen(function* () {
        const { counts, launch } = yield* harness;
        const results = yield* Effect.all(
          Array.from({ length: 8 }, () => launch("todo-1")),
          { concurrency: "unbounded" }
        );
        expect(new Set(results.map(({ id }) => id))).toEqual(
          new Set(["run-1"])
        );
        expect(results.filter(({ replayed }) => !replayed)).toHaveLength(1);
        expect(yield* counts).toEqual({ reservations: 1, runs: 1, started: 1 });
      })
    ));

  test("a failure between reserve and insert starts nothing and a retry recovers the same run", () =>
    run(
      Effect.gen(function* () {
        const { counts, failNextInsert, launch } = yield* harness;
        yield* Ref.set(failNextInsert, true);
        const failed = yield* Effect.flip(launch("todo-1"));
        expect(failed).toBeInstanceOf(InsertFailed);
        expect(yield* counts).toEqual({ reservations: 1, runs: 0, started: 0 });
        expect(yield* launch("todo-1")).toEqual({
          id: "run-1",
          replayed: false,
        });
        expect(yield* counts).toEqual({ reservations: 1, runs: 1, started: 1 });
      })
    ));

  test("a refused reservation starts nothing", () =>
    run(
      Effect.gen(function* () {
        const failed = yield* startOnce({
          holdReservation: false,
          reserve: Effect.fail(new Busy()),
          insert: () => Effect.die("inserted"),
          replay: () => Effect.die("replayed"),
          start: () => Effect.die("started"),
        }).pipe(Effect.flip);
        expect(failed).toBeInstanceOf(Busy);
      })
    ));
});
