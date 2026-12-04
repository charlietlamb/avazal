import type { PgClient } from "@effect/sql-pg";
import { Clock, Effect, Fiber, Ref } from "effect";
import { assertLinks, ingestRows, rolledBackAppend } from "./data-model-links";
import { rolledBack } from "./data-model-rollback";
import type { makeFixtures } from "./fixtures";
import { benchmark, summarize, timed } from "./measure";

type Fixture = ReturnType<typeof makeFixtures>;
type Linker = "none" | "batched" | "per-event";

const rowsPerHundred = 128;
const seconds = 10;

const linkRows = (start: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    from: `slack:dm/throughput/${start + i}`,
    to: `github:pr:dm/throughput#${(start + i) % 50}`,
    rel: "discusses",
    tier: "extracted",
    confidence: 1,
  }));

export const throughputWorkload = (
  sql: PgClient.PgClient,
  fixture: Fixture,
  secret: string
) =>
  Effect.gen(function* () {
    const org = fixture.hotOrgId;
    const rows = yield* ingestRows(fixture, secret);
    const run = (writers: number, linker: Linker) =>
      Effect.gen(function* () {
        const stopped = yield* Ref.make(false);
        const ingested = yield* Ref.make(0);
        const linked = yield* Ref.make(0);
        const linkTxns = yield* Ref.make(0);
        const latencies = yield* Ref.make<readonly number[]>([]);
        const writer = (offset: number) =>
          Effect.gen(function* () {
            for (let i = offset; !(yield* Ref.get(stopped)); i += writers) {
              const { ms } = yield* timed(rolledBackAppend(sql, org, rows(i)));
              yield* Ref.update(latencies, (all) => [...all, ms]);
              yield* Ref.update(ingested, (n) => n + 100);
            }
          });
        const write = (start: number, count: number) =>
          rolledBack(sql, org, assertLinks(sql, org, linkRows(start, count)));
        const linkHundred = (start: number) =>
          linker === "batched"
            ? write(start, rowsPerHundred).pipe(
                Effect.zipRight(Ref.update(linkTxns, (n) => n + 1))
              )
            : Effect.forEach(
                Array.from({ length: 100 }, (_, i) => i),
                (i) =>
                  write(start + i * 2, i < rowsPerHundred - 100 ? 2 : 1).pipe(
                    Effect.zipRight(Ref.update(linkTxns, (n) => n + 1))
                  ),
                { discard: true }
              );
        const linkLoop = Effect.gen(function* () {
          while (!(yield* Ref.get(stopped))) {
            const done = yield* Ref.get(linked);
            if ((yield* Ref.get(ingested)) - done >= 100) {
              yield* linkHundred(done * 2);
              yield* Ref.set(linked, done + 100);
            } else {
              yield* Effect.sleep("5 millis");
            }
          }
        });
        const start = yield* Clock.currentTimeMillis;
        const fibers = yield* Effect.forEach(
          Array.from({ length: writers }, (_, i) => i),
          (i) => Effect.fork(writer(i))
        );
        const linkFiber =
          linker === "none" ? undefined : yield* Effect.fork(linkLoop);
        yield* Effect.sleep(`${seconds} seconds`);
        yield* Ref.set(stopped, true);
        yield* Fiber.joinAll(linkFiber ? [...fibers, linkFiber] : fibers);
        const elapsed = ((yield* Clock.currentTimeMillis) - start) / 1000;
        const events = yield* Ref.get(ingested);
        const linkedEvents = yield* Ref.get(linked);
        return {
          writers,
          linker,
          eventsPerSecond: Math.round(events / elapsed),
          linkRowsPerSecond: Math.round(
            (linkedEvents * rowsPerHundred) / 100 / elapsed
          ),
          linkTransactions: yield* Ref.get(linkTxns),
          linkBacklogEvents: events - linkedEvents,
          append: summarize("append-100", yield* Ref.get(latencies)),
        };
      });
    const variants = [
      [2, "none"],
      [2, "batched"],
      [2, "per-event"],
      [4, "none"],
      [4, "batched"],
      [4, "per-event"],
    ] as const;
    const results = yield* Effect.forEach(variants, ([writers, linker]) =>
      run(writers, linker)
    );
    const commitOrg = "org_dm_commit_probe";
    yield* sql`INSERT INTO ledger.watermarks (org_id) VALUES (${commitOrg}) ON CONFLICT DO NOTHING`;
    const commit = yield* benchmark("commit-watermark-update", 200, () =>
      sql.withTransaction(
        sql`UPDATE ledger.watermarks SET seq = seq WHERE org_id = ${commitOrg}`
      )
    );
    yield* sql`DELETE FROM ledger.watermarks WHERE org_id = ${commitOrg}`;
    return { seconds, rowsPerHundred, results, commit };
  });
