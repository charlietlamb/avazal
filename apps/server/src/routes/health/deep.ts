import { Database } from "@avazal/db/client";
import { makeDeepHealthReport } from "@avazal/db-client/deep-health";
import { DeepHealthResponseSchema } from "@avazal/schema/api/api";
import { sql } from "drizzle-orm";
import { Effect, Runtime } from "effect";
import { json } from "../../http/json";

export const makeDeepHealth = <E, R>(keyProbe: Effect.Effect<boolean, E, R>) =>
  Effect.gen(function* () {
    const db = yield* Database;
    const report = yield* makeDeepHealthReport({
      database: Effect.tryPromise(() => db.execute(sql`select 1`)).pipe(
        Effect.as(true)
      ),
      kms: keyProbe,
    });
    const runtime = yield* Effect.runtime<never>();
    return () =>
      Runtime.runPromise(runtime)(
        Effect.map(report, (body) =>
          json(DeepHealthResponseSchema, body, { status: body.ok ? 200 : 503 })
        )
      );
  });
