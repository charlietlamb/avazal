import type { PgClient } from "@effect/sql-pg";
import { Effect } from "effect";
import type { ChainQuery } from "../src/read";
import { liveRefNeighbors } from "../src/postgres/chain-neighbors";
import { chainResult } from "../src/postgres/chain-result";
import { chainBounds, nextWave, seedWave } from "../src/postgres/chain-wave";

export const iterativeWaveStatement = (
  sql: PgClient.PgClient,
  orgId: string,
  visited: readonly string[],
  frontier: readonly string[],
  width: number
) =>
  nextWave(
    {
      sql,
      orgId,
      visited: sql`${visited}::text[]`,
      width: sql`${width}::integer`,
    },
    sql`${frontier}::text[]`,
    liveRefNeighbors
  );

export const makeIterativeChain =
  (sql: PgClient.PgClient) => (orgId: string, query: typeof ChainQuery.Type) =>
    sql.withTransaction(
      Effect.gen(function* () {
        yield* sql`set transaction isolation level repeatable read, read only`;
        const { depth, limit } = chainBounds(query.depth, query.limit);
        const [seed] = yield* seedWave(sql, orgId, query.ref, limit);
        let frontier = seed?.ids.slice(0, limit) ?? [];
        let visited = frontier;
        let truncated = (seed?.ids.length ?? 0) > limit;
        for (let level = 0; !truncated && frontier.length > 0; level += 1) {
          const capacity = level < depth ? limit - visited.length : 0;
          const [next] = yield* iterativeWaveStatement(
            sql,
            orgId,
            visited,
            frontier,
            capacity + 1
          );
          frontier = next?.ids.slice(0, capacity) ?? [];
          visited = [...visited, ...frontier];
          truncated = (next?.ids.length ?? 0) > capacity;
        }
        const [result] = yield* chainResult(
          sql,
          orgId,
          query.format,
          sql`${visited}::text[]`,
          sql`${truncated}::boolean`
        );
        return result;
      })
    );
