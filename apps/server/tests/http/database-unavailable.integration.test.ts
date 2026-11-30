import { expect, test } from "bun:test";
import { sql } from "drizzle-orm";
import { Effect } from "effect";
import { queryResponse } from "./database-unavailable";

const url =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@127.0.0.1:5433/postgres";

test("a request waiting on an exhausted pool gets a 503 with Retry-After after 5 s", async () => {
  const response = await queryResponse(url, (db, request) =>
    Effect.gen(function* () {
      yield* Effect.forkScoped(
        Effect.promise(() => db.execute(sql`select pg_sleep(8)`))
      );
      yield* Effect.promise(() => Bun.sleep(200));
      const started = performance.now();
      const result = yield* request;
      return { result, waited: performance.now() - started };
    })
  );

  expect(response.result).toEqual([503, "5"]);
  expect(response.waited).toBeGreaterThan(4500);
  expect(response.waited).toBeLessThan(6500);
}, 20_000);
