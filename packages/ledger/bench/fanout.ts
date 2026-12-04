import type { PgClient } from "@effect/sql-pg";
import { Array as Arr, Clock, Effect } from "effect";
import type { EventInput } from "../src/event";
import { chainStatement } from "../src/postgres/chain";
import { EventStore, Viewer } from "../src/store";
import { measureStatement } from "./measure";

export const fanoutWorkload = (
  sql: PgClient.PgClient,
  org: string,
  runs: number
) =>
  Effect.gen(function* () {
    const store = yield* EventStore;
    const now = yield* Clock.currentTimeMillis;
    const root = `spike:fanout/${now}`;
    const nodes: EventInput[] = Array.from({ length: 551 }, (_, i) => ({
      type: "github.check_run.completed",
      subject: i === 0 ? root : `${root}/${i}`,
      title: i === 0 ? "Integration suite" : "Passed regression case",
      idempotencyKey: `bench-fanout-${now}-${i}`,
      refs: i === 0 ? [] : [{ to: root, rel: "checks" }],
    }));
    yield* Effect.forEach(
      Arr.chunksOf(nodes, 100),
      (events) =>
        store.write({ events, sourceId: "src_bench_fanout" }).pipe(
          Effect.provideService(Viewer, { orgId: org }),
          Effect.flatMap(({ items }) =>
            items.length === events.length &&
            items.every((item) => item.status === "created")
              ? Effect.void
              : Effect.fail("Failed to append fan-out controls")
          )
        ),
      { discard: true }
    );
    return yield* Effect.forEach([50, 500], (limit) =>
      Effect.gen(function* () {
        const statement = chainStatement(sql, org, { ref: root, limit });
        const [result] = yield* statement;
        return {
          ...(yield* measureStatement(
            sql,
            runs,
            `chain-fanout-limit-${limit}`,
            statement
          )),
          expectedNodes: 551,
          returnedNodes: result.items.length,
          truncated: result.truncated,
        };
      })
    );
  });
