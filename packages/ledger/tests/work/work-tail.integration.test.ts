import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { sql } from "drizzle-orm";
import { Effect, Fiber, Ref } from "effect";
import { WorkDeriver } from "../../src/work/work-deriver";
import { rows } from "../support/test-store";
import {
  derive,
  idOf,
  item,
  link,
  partOf,
  pr,
  stamp,
  ticket,
  workLayer,
} from "./work-support";

const WRITERS = 4;
const ROUNDS = 10;

const seqRows = (org: string) => sql`
  select seq from ledger.events where org_id = ${org}
  union all select seq from ledger.version_log where org_id = ${org}
  union all select seq from ledger.link_log where org_id = ${org}
  union all select seq from ledger.edges where org_id = ${org}
  union all select until_seq from ledger.edges where org_id = ${org} and until_seq is not null
  union all select seq from ledger.work_members where org_id = ${org}
  union all select until_seq from ledger.work_members where org_id = ${org} and until_seq is not null`;

const observe = (org: string) =>
  rows<{ watermark: string; below: number }>(sql`
    select w.seq as watermark,
      (select count(*)::int from (${seqRows(org)}) s where s.seq <= w.seq) as below
    from ledger.watermarks w where w.org_id = ${org}`);

const ingest = (org: string, n: number) =>
  Effect.gen(function* () {
    yield* stamp(org, ticket(n), { state: "open" });
    yield* stamp(org, pr(n), { state: "open" });
    yield* link(org, pr(n), ticket(n));
  });

it.live(workLayer)("work deriver on the tail", (test) => {
  test.effect(
    "ingest, links and the deriver share ledger.seq in commit order",
    () =>
      Effect.gen(function* () {
        const org = "org_work_concurrent";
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
        const cursor = yield* Ref.make(0);
        const deriving = yield* Effect.fork(
          Effect.forever(
            Effect.flatMap(Ref.get(cursor), (after) =>
              Effect.flatMap(derive(org, after), (next) =>
                Ref.set(cursor, next)
              )
            )
          )
        );
        yield* Effect.forEach(
          Array.from({ length: WRITERS * ROUNDS }, (_, n) => n + 1),
          (n) => ingest(org, n),
          { concurrency: WRITERS, discard: true }
        );
        yield* Fiber.interrupt(deriving);
        yield* derive(org, yield* Ref.get(cursor));
        yield* Fiber.interrupt(watcher);

        const seqs = (yield* rows<{ seq: string }>(seqRows(org))).map((row) =>
          Number(row.seq)
        );
        const observed = yield* Ref.get(seen);
        expect(observed.length).toBeGreaterThan(1);
        for (const { watermark, below } of observed) {
          expect(seqs.filter((seq) => seq <= Number(watermark))).toHaveLength(
            below
          );
        }
        const members = yield* partOf(org);
        for (let n = 1; n <= WRITERS * ROUNDS; n += 1) {
          expect(members.get(pr(n))).toBe(idOf(org, ticket(n)));
          expect(members.get(ticket(n))).toBe(idOf(org, ticket(n)));
        }
      })
  );

  test.effect("the deriver follows the tail without being called", () =>
    Effect.gen(function* () {
      const org = "org_work_listener";
      const deriver = yield* WorkDeriver;
      const running = yield* Effect.fork(deriver.run);
      yield* ingest(org, 1);
      yield* eventually(
        partOf(org),
        (members) => members.has(pr(1)) && members.has(ticket(1))
      );
      yield* stamp(org, pr(2), { state: "open" });
      yield* link(org, pr(2), ticket(1));
      yield* eventually(
        partOf(org),
        (members) => members.get(pr(2)) === idOf(org, ticket(1))
      );
      yield* Fiber.interrupt(running);

      yield* stamp(org, pr(3), { state: "merged" });
      expect(yield* item(org, idOf(org, pr(3)))).toBeUndefined();
      yield* deriver.catchUp;
      expect((yield* item(org, idOf(org, pr(3))))?.state).toBe("closed");
    })
  );
});
