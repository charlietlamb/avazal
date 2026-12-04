import { Database, DatabaseLive } from "@avazal/db/client";
import { DatabaseConfig } from "@avazal/db-client/database-config";
import { HttpApp, HttpServerResponse } from "@effect/platform";
import { sql } from "drizzle-orm";
import { Effect, Layer, Logger, LogLevel, Redacted, type Scope } from "effect";
import { errorEnvelope } from "../../src/http/error-envelope";
import { withRetryAfter } from "../../src/http/retry-after";

type Db = typeof Database.Service;

export const queryResponse = <A>(
  url: string,
  use: (
    db: Db,
    request: Effect.Effect<readonly [number, string | null]>
  ) => Effect.Effect<A, never, Scope.Scope>
) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const serve = withRetryAfter(
      HttpApp.toWebHandler(
        errorEnvelope(
          Effect.promise(() => db.execute(sql`select 1`)).pipe(
            Effect.zipRight(HttpServerResponse.empty())
          )
        )
      )
    );
    return yield* use(
      db,
      Effect.promise(async () => {
        const response = await serve(
          new Request("http://127.0.0.1/v1/chat/sidebar")
        );
        return [response.status, response.headers.get("retry-after")] as const;
      })
    );
  }).pipe(
    Effect.provide(
      DatabaseLive.pipe(
        Layer.provide(
          Layer.succeed(DatabaseConfig, { url: Redacted.make(url), poolMax: 1 })
        )
      )
    ),
    Effect.scoped,
    Logger.withMinimumLogLevel(LogLevel.None),
    Effect.runPromise
  );
