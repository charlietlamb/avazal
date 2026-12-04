import type { PgClient } from "@effect/sql-pg";
import { Data, Effect } from "effect";
import { lockWatermark } from "../src/postgres/append";

class Rollback extends Data.TaggedError("Rollback")<{
  readonly value: unknown;
}> {}

export const rolledBack = <A, E, R>(
  sql: PgClient.PgClient,
  org: string,
  work: Effect.Effect<A, E, R>
) =>
  sql
    .withTransaction(
      Effect.gen(function* () {
        yield* lockWatermark(sql, org);
        const value = yield* work;
        return yield* new Rollback({ value });
      })
    )
    .pipe(
      Effect.catchIf(
        (error): error is Rollback => error instanceof Rollback,
        ({ value }) => Effect.succeed(value as A)
      )
    );
