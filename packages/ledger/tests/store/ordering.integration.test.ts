import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Chunk, Effect, Fiber, Ref, Stream } from "effect";
import { EventStore } from "../../src/store/event-store";
import { live, note } from "../support/notes";
import {
  append,
  asViewer,
  createdIds,
  rows,
  seedSource,
  setSourceEnabled,
  storeLayer,
} from "../support/test-store";

const WRITERS = 4;
const ROUNDS = 25;

const writeAll = (org: string, source: string, tag: string) =>
  Effect.forEach(
    Array.from({ length: WRITERS * ROUNDS }, (_, round) => round),
    (round) =>
      append(
        org,
        live(source, [note(`${tag}-${round}-a`), note(`${tag}-${round}-b`)])
      ).pipe(Effect.map(createdIds)),
    { concurrency: WRITERS }
  ).pipe(Effect.map((ids) => ids.flat()));

const seqRows = (org: string) =>
  sql`select seq from ledger.events where org_id = ${org}
    union all select seq from ledger.version_log where org_id = ${org}`;

const observe = (org: string) =>
  rows<{ watermark: string; below: number }>(sql`
    select w.seq as watermark,
      (select count(*)::int from (${seqRows(org)}) s where s.seq <= w.seq) as below
    from ledger.watermarks w where w.org_id = ${org}`);

it.live(storeLayer())("event store ordering", (test) => {
  test.effect("one seq across tables, in commit order under 4 writers", () =>
    Effect.gen(function* () {
      const org = "org_order";
      yield* seedSource(org, "src_order");
      const seen = yield* Ref.make<
        ReadonlyArray<{ watermark: string; below: number }>
      >([]);
      const watcher = yield* Effect.fork(
        Effect.forever(
          Effect.flatMap(observe(org), (found) =>
            Ref.update(seen, (all) => [...all, ...found])
          )
        )
      );
      const ids = yield* writeAll(org, "src_order", "o");
      yield* Fiber.interrupt(watcher);

      const all = yield* rows<{ seq: string }>(seqRows(org));
      const seqs = all.map((row) => Number(row.seq));
      expect(ids).toHaveLength(WRITERS * ROUNDS * 2);
      expect(new Set(seqs).size).toBe(seqs.length);

      const observed = yield* Ref.get(seen);
      expect(observed.length).toBeGreaterThan(1);
      for (const { watermark, below } of observed) {
        expect(seqs.filter((seq) => seq <= Number(watermark))).toHaveLength(
          below
        );
      }
    })
  );

  test.effect(
    "the live tail loses nothing written around its start, and only this org's visible events",
    () =>
      Effect.gen(function* () {
        const org = "org_tail";
        yield* seedSource(org, "src_tail");
        yield* seedSource(org, "src_off");
        yield* seedSource("org_tail_other", "src_tail");
        yield* append(org, live("src_off", [note("hidden")]));
        yield* setSourceEnabled(org, "src_off", false);
        const store = yield* EventStore;
        const got = yield* Ref.make(Chunk.empty<{ id: string; seq: number }>());

        const before = createdIds(
          yield* append(org, live("src_tail", [note("before")]))
        );
        const writers = yield* Effect.fork(
          Effect.all(
            [
              writeAll(org, "src_tail", "t"),
              writeAll("org_tail_other", "src_tail", "x"),
            ],
            { concurrency: "unbounded" }
          )
        );
        yield* Effect.sleep("5 millis");
        const tail = yield* Effect.fork(
          store.tail(0, "concise").pipe(
            Stream.runForEach((event) =>
              Ref.update(got, Chunk.append({ id: event.id, seq: event.seq }))
            ),
            asViewer(org)
          )
        );
        const [written] = yield* Fiber.join(writers);
        const expected = [...before, ...written];
        yield* eventually(
          Ref.get(got),
          (chunk) => Chunk.size(chunk) >= expected.length
        );
        yield* Fiber.interrupt(tail);

        const delivered = Chunk.toReadonlyArray(yield* Ref.get(got));
        expect(delivered.map(({ id }) => id).toSorted()).toEqual(
          expected.toSorted()
        );
        const order = delivered.map(({ seq }) => seq);
        expect(order).toEqual(order.toSorted((left, right) => left - right));
      })
  );
});
